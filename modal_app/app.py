"""VANTA on Modal: watermark a video on GPUs. Deploy once with `modal deploy modal_app/app.py`.

The worker only calls `ingest.remote_gen(video_id, raw_key, tag)` and relays the progress it yields.
Modal reads the raw video from, and writes the segments to, the S3 bucket (SeaweedFS) itself:

    S3 raw/<id>.mp4 --> ingest (CPU generator) --> Volume "vanta-jobs" (scratch, shared with the GPUs)
                          | calls Embedder.embed_slice (T4 GPU) once per slice
                          +--> S3 hls/<id>/720p/<k>_A.ts, <k>_B.ts, then hls/<id>/manifest.json (last)

`forensic(case_id, leak_key, tag, roster)` reads a leaked recording from S3 and names the student it came from.
"""
import modal

app = modal.App("vanta")
volume = modal.Volume.from_name("vanta-jobs", create_if_missing=True)
JOBS = "/jobs"
SLICE_SEGMENTS = 10  # segments per GPU call (20 s of video)


def _bake_weights():
    """Runs while the image is built, so the weights are part of the image and containers start fast."""
    import os
    import sys
    os.environ["NO_TORCH_COMPILE"] = "1"
    sys.path.insert(0, "/opt/videoseal")  # videoseal is a cloned repo, not an installed package (core/embed.py does the same)
    os.chdir("/opt/videoseal")
    from audioseal import AudioSeal
    AudioSeal.load_generator("audioseal_wm_16bits")
    AudioSeal.load_detector("audioseal_detector_16bits")
    import videoseal
    videoseal.load("videoseal")


image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg", "git", "libsndfile1", "libgl1", "libglib2.0-0")
    .pip_install("torch", "torchaudio", "torchvision", "numpy", "scipy", "soundfile", "audioseal", "omegaconf",
                 "timm==0.9.16", "einops", "safetensors", "huggingface_hub", "pillow", "pyyaml", "requests", "av",
                 "opencv-python-headless", "pycocotools")
    .run_commands("git clone https://github.com/facebookresearch/videoseal.git /opt/videoseal",
                  "git -C /opt/videoseal checkout -q f12875a")  # the version the benchmark used (core/embed.py)
    .env({"NO_TORCH_COMPILE": "1", "VIDEOSEAL_DIR": "/opt/videoseal"})
    .run_function(_bake_weights)
    .pip_install("boto3")
    .add_local_python_source("core")
)
s3_secret = modal.Secret.from_name("vanta-s3")  # S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, S3_BUCKET


def plan_slices(n_seg: int, size: int = SLICE_SEGMENTS) -> list[tuple[int, int]]:
    """[(first_segment, count)] covering n_seg segments in slices of `size`."""
    return [(first, min(size, n_seg - first)) for first in range(0, n_seg, size)]


@app.cls(image=image, gpu="T4", volumes={JOBS: volume}, scaledown_window=60, max_containers=4, timeout=1800)
class Embedder:
    """One warm GPU container loads VideoSeal and AudioSeal once and embeds A and B for a slice."""

    @modal.enter()
    def load(self):
        from core import embed
        self.models = embed.load_models("cuda")

    @modal.method()
    def embed_slice(self, job: str, index: int, first: int, count: int, tag: int, gain: float, has_audio: bool) -> int:
        import os

        from core import embed, hls
        from core.config import AUDIO_SR, SEGMENT_SEC
        volume.reload()
        work = f"{JOBS}/{job}"
        os.chdir("/opt/videoseal")
        embed.embed_video(self.models, f"{work}/master", f"{work}/A_{index}.mp4", f"{work}/B_{index}.mp4", tag,
                          start=first * SEGMENT_SEC, seconds=count * SEGMENT_SEC, first_segment=first, gain=gain)
        if has_audio:
            hls.extract_audio(f"{work}/master", f"{work}/slice_{index}.wav", first * SEGMENT_SEC,
                              count * SEGMENT_SEC, AUDIO_SR)
            embed.embed_audio(self.models, f"{work}/slice_{index}.wav", f"{work}/A_{index}.wav",
                              f"{work}/B_{index}.wav", tag, count, first_segment=first)
        volume.commit()
        return count


def _join(work: str, slices: list, has_audio: bool):
    """Slices -> one A and one B file. Video slices are joined without re-encoding (each starts on a keyframe)."""
    import numpy as np
    import soundfile as sf

    from core import hls
    for v in "AB":
        listing = f"{work}/{v}_list.txt"
        with open(listing, "w") as f:
            f.writelines(f"file '{work}/{v}_{i}.mp4'\n" for i in range(len(slices)))
        hls.ffmpeg("-f", "concat", "-safe", "0", "-i", listing, "-c", "copy", f"{work}/{v}.mp4")
        if has_audio:
            sf.write(f"{work}/{v}.wav", np.concatenate([sf.read(f"{work}/{v}_{i}.wav")[0] for i in range(len(slices))]),
                     16000)


def _s3():
    """(client, bucket) for the bucket described by the `vanta-s3` secret."""
    import os

    import boto3
    from botocore.config import Config
    client = boto3.client("s3", endpoint_url=os.environ["S3_ENDPOINT"], aws_access_key_id=os.environ["S3_ACCESS_KEY"],
                          aws_secret_access_key=os.environ["S3_SECRET_KEY"], region_name="us-east-1",
                          config=Config(s3={"addressing_style": "path"}))  # host/bucket/key, like the API
    return client, os.environ["S3_BUCKET"]


@app.function(image=image, cpu=4, memory=8192, volumes={JOBS: volume}, secrets=[s3_secret], timeout=3600)
def ingest(video_id: str, raw_key: str, tag: int):
    """Generator: yields progress dicts, then {"stage": "done", "segments": [...], "report": {...}}."""
    import json
    import shutil
    from pathlib import Path

    from botocore.exceptions import ClientError

    from core import embed, pipeline
    from core.config import GATE_GAIN_STEP, GATE_RETRIES, VIDEO_GAIN
    s3, bucket = _s3()
    manifest_key = f"hls/{video_id}/manifest.json"
    try:  # redelivered job: the work is already in the bucket
        stored = json.loads(s3.get_object(Bucket=bucket, Key=manifest_key)["Body"].read())
        yield {"stage": "done", "segments": stored["segments"], "report": stored["report"]}
        return
    except ClientError:
        pass  # no manifest yet: do the work

    volume.reload()
    work = Path(f"{JOBS}/{video_id}")
    work.mkdir(parents=True, exist_ok=True)
    try:
        yield {"stage": "download", "done": 0, "total": 1}
        s3.download_file(bucket, raw_key, str(work / "master"))
        volume.commit()  # the GPU containers read the master from the Volume
        yield {"stage": "probe", "done": 0, "total": 1}
        n_seg, has_audio = pipeline.prepare(work / "master", work)
        volume.commit()
        models = embed.load_models("cpu")  # for the quality gate (reading a few segments back is cheap on CPU)
        gain = VIDEO_GAIN
        for attempt in range(GATE_RETRIES + 1):
            slices = plan_slices(n_seg)
            args = [(video_id, i, first, count, tag, gain, has_audio) for i, (first, count) in enumerate(slices)]
            done = 0
            yield {"stage": "embed", "done": 0, "total": n_seg}
            for count in Embedder().embed_slice.starmap(args):  # slices run in parallel on separate GPUs
                done += count
                yield {"stage": "embed", "done": done, "total": n_seg}
            volume.reload()
            _join(str(work), slices, has_audio)
            yield {"stage": "package", "done": 0, "total": 1}
            timing = pipeline.package(work, has_audio)
            report = pipeline.quality_gate(models, work, n_seg, tag, has_audio)
            report.update(video_gain=gain, attempts=attempt + 1, audio=has_audio)
            if report["passed"]:
                break
            gain += GATE_GAIN_STEP
        else:
            raise RuntimeError(f"quality gate failed after {GATE_RETRIES + 1} attempts: {report['accuracy']}")

        files = sorted((work / "segments").glob("*.ts"))
        for i, path in enumerate(files):
            yield {"stage": "upload", "done": i, "total": len(files)}
            s3.upload_file(str(path), bucket, f"hls/{video_id}/720p/{path.name}")
        ready = {"video_id": video_id, "rendition": "720p", "segments": timing, "report": report}
        s3.put_object(Bucket=bucket, Key=manifest_key, Body=json.dumps(ready).encode())  # last: marks it complete
        yield {"stage": "done", "segments": timing, "report": report}
    finally:
        shutil.rmtree(work, ignore_errors=True)  # scratch is only needed while the job runs
        volume.commit()


@app.function(image=image, gpu="T4", secrets=[s3_secret], timeout=1800)
def forensic(case_id: str, leak_key: str, tag: int, roster: list[dict]):
    """Generator: yields progress dicts, then {"stage": "done", "verdict": {...}}.

    tag = the chosen video's 4-bit tag. roster = [{"email", "code", "first_seen"}]: the people who streamed
    that video and their 16 code bits (built by the API, the only holder of the secret). One T4 container reads the whole leak: VideoSeal on CPU would take many minutes
    for a 2-minute recording, on the GPU it is seconds and costs a few cents.
    """
    import collections
    import tempfile
    from pathlib import Path

    import numpy as np

    from core import attribute, clock, detect, embed
    from core.config import LOCK_FRACTION, SEGMENT_SEC
    s3, bucket = _s3()
    with tempfile.TemporaryDirectory() as tmp:
        leak = Path(tmp) / "leak"
        yield {"stage": "download", "done": 0, "total": 4}
        s3.download_file(bucket, leak_key, str(leak))
        models = embed.load_models("cuda")
        yield {"stage": "video", "done": 1, "total": 4}
        video = detect.video_windows(models, leak, log=lambda *_: None)
        yield {"stage": "audio", "done": 2, "total": 4}
        audio = detect.audio_windows(models, leak)
        yield {"stage": "score", "done": 3, "total": 4}

        # vote the video tag among windows whose checksum passed, then keep only that video's windows
        valid = [w for w in video + audio if w.crc_ok]
        if not valid:
            raise ValueError("no watermark found in this recording")
        voted = collections.Counter(w.header.tag for w in valid).most_common(1)[0][0]
        if voted != tag:  # the roster is only people who streamed the chosen video, so another video can't be scored
            raise ValueError("this recording is from a different video")
        video, audio = ([w for w in ws if w.crc_ok and w.header.tag == tag] for ws in (video, audio))
        # the leak may be sped up or trimmed: find which segment each moment of the leak is from
        fit = clock.fit([w.time for w in video], [w.header.position for w in video], seg=SEGMENT_SEC,
                        min_fraction=LOCK_FRACTION)
        llr_video, seen_video = attribute.evidence(video, fit)
        llr_audio, seen_audio = attribute.evidence(audio, fit)
        codes = np.array([r["code"] for r in roster])
        verdict = attribute.verdict(llr_video + llr_audio, seen_video | seen_audio, codes,
                                    [r["email"] for r in roster])  # students are named by email
        verdict["tag"] = tag
        verdict["first_seen"] = {r["email"]: r["first_seen"] for r in roster}[verdict["student"]]  # when they streamed it
        verdict["clock"] = {"locked": bool(fit.locked), "rate": round(fit.rate, 3), "offset": round(fit.offset, 2),
                            "matches": int(fit.matches), "windows": int(fit.n)}
        yield {"stage": "done", "verdict": verdict}
