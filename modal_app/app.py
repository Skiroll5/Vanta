"""VANTA on Modal: watermark a video on GPUs. Deploy once with `modal deploy modal_app/app.py`.

The worker only calls `ingest.remote_gen(video_id, raw_key, tag)` and relays the progress it yields.
Modal reads the raw video from, and writes the segments to, the S3 bucket (SeaweedFS) itself:

    S3 raw/<id>.mp4 --> ingest (CPU generator) --> Volume "vanta-jobs" (scratch, shared with the GPUs)
                          | Embedder.embed_slice (T4 GPU), one slice per GPU, all at once, progress per segment
                          | join + package (CPU)
                          +--> S3 hls/<id>/720p/<k>_A.ts, <k>_B.ts, then hls/<id>/manifest.json (last)

`Forensic().analyse(case_id, leak_key)` reads a leaked recording from S3 and only MEASURES it: the API decides who leaked.
"""
import math

import modal

app = modal.App("vanta")
volume = modal.Volume.from_name("vanta-jobs", create_if_missing=True)
JOBS = "/jobs"
GPUS = 4                       # T4 containers one video is spread over
SLICE_MIN, SLICE_MAX = 5, 150  # segments per GPU call (10 s to 5 min of video)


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
                  "git -C /opt/videoseal checkout -q f12875a")  # the version the benchmark used
    .env({"NO_TORCH_COMPILE": "1", "VIDEOSEAL_DIR": "/opt/videoseal"})
    .run_function(_bake_weights)
    .pip_install("boto3")
    .add_local_python_source("core")
)
s3_secret = modal.Secret.from_name("vanta-s3")  # S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, S3_BUCKET


def plan_slices(n_seg: int, gpus: int = GPUS) -> list[tuple[int, int]]:
    """[(first_segment, count)] covering n_seg segments, one slice per GPU, so they all run in one wave."""
    size = min(SLICE_MAX, max(SLICE_MIN, math.ceil(n_seg / gpus)))
    return [(first, min(size, n_seg - first)) for first in range(0, n_seg, size)]


@app.cls(image=image, gpu="T4", cpu=4, memory=8192, volumes={JOBS: volume}, scaledown_window=60,
         max_containers=GPUS, timeout=1800)
class Embedder:
    """One warm GPU container loads VideoSeal and AudioSeal once and embeds A and B for a slice.
    cpu=4: ffmpeg decodes and the two x264 encoders run in the same container as the model."""

    @modal.enter()
    def load(self):
        from core import embed
        self.models = embed.load_models("cuda")

    @modal.method()
    def warm(self):
        """Does nothing. Calling it early starts containers (and loads the models) while the ingest downloads."""
        import time
        time.sleep(2)  # hold the container briefly, so the other calls go to other containers

    @modal.method()
    def embed_slice(self, job: str, index: int, first: int, count: int, tag: int, gain: float, has_audio: bool):
        """Generator: yields 1 after each video segment. Its files are on the Volume when it ends."""
        from core import embed, hls
        from core.config import SEGMENT_SEC
        volume.reload()
        work = f"{JOBS}/{job}"
        for _ in embed.iter_embed_video(self.models, f"{work}/master", f"{work}/A_{index}.mp4",
                                        f"{work}/B_{index}.mp4", tag, start=first * SEGMENT_SEC,
                                        seconds=count * SEGMENT_SEC, first_segment=first, gain=gain):
            yield 1
        if has_audio:
            hls.extract_audio(f"{work}/master", f"{work}/slice_{index}.wav", first * SEGMENT_SEC,
                              count * SEGMENT_SEC)
            embed.embed_audio(self.models, f"{work}/slice_{index}.wav", f"{work}/A_{index}.wav",
                              f"{work}/B_{index}.wav", tag, count, first_segment=first)
        volume.commit()


def _join(work: str, out: str, n_slices: int, has_audio: bool):
    """Slices on the Volume -> one A and one B file in `out`. Video slices are joined without re-encoding
    (each starts on a keyframe)."""
    import numpy as np
    import soundfile as sf

    from core import hls
    from core.config import AUDIO_SR
    for v in "AB":
        listing = f"{out}/{v}_list.txt"
        with open(listing, "w") as f:
            f.writelines(f"file '{work}/{v}_{i}.mp4'\n" for i in range(n_slices))
        hls.ffmpeg("-f", "concat", "-safe", "0", "-i", listing, "-c", "copy", f"{out}/{v}.mp4")
        if has_audio:
            sf.write(f"{out}/{v}.wav", np.concatenate([sf.read(f"{work}/{v}_{i}.wav")[0] for i in range(n_slices)]),
                     AUDIO_SR)


def _download(s3, bucket: str, key: str, dst: str):
    """Generator: download key to dst, yielding (bytes done, bytes total) about twice a second."""
    import threading
    from concurrent.futures import ThreadPoolExecutor, wait

    total = s3.head_object(Bucket=bucket, Key=key)["ContentLength"]
    done, lock = 0, threading.Lock()

    def count(n):  # boto3 calls this from its download threads
        nonlocal done
        with lock:
            done += n

    yield 0, total
    with ThreadPoolExecutor(1) as pool:
        job = pool.submit(s3.download_file, bucket, key, dst, Callback=count)
        while not wait([job], timeout=0.5).done:
            yield done, total
        job.result()
    yield total, total


def _s3():
    """(client, bucket) for the bucket described by the `vanta-s3` secret."""
    import os

    import boto3
    from botocore.config import Config
    client = boto3.client("s3", endpoint_url=os.environ["S3_ENDPOINT"], aws_access_key_id=os.environ["S3_ACCESS_KEY"],
                          aws_secret_access_key=os.environ["S3_SECRET_KEY"], region_name="us-east-1",
                          config=Config(s3={"addressing_style": "path"},  # host/bucket/key, like the API
                                        max_pool_connections=16))  # ingest uploads 16 files at a time
    return client, os.environ["S3_BUCKET"]


@app.function(image=image, cpu=4, memory=8192, volumes={JOBS: volume}, secrets=[s3_secret], timeout=3600)
def ingest(video_id: str, raw_key: str, tag: int):
    """Generator: yields progress dicts, then {"stage": "done", "segments": [...], "report": {...}}."""
    import json
    import shutil
    import uuid
    from concurrent.futures import ThreadPoolExecutor, as_completed
    from pathlib import Path

    from botocore.exceptions import ClientError

    from core import hls, pipeline
    from core.config import VIDEO_GAIN
    s3, bucket = _s3()
    manifest_key = f"hls/{video_id}/manifest.json"
    try:  # redelivered job: the work is already in the bucket
        stored = json.loads(s3.get_object(Bucket=bucket, Key=manifest_key)["Body"].read())
        yield {"stage": "done", "segments": stored["segments"], "report": stored["report"], "reused": True}
        return
    except ClientError:
        pass  # no manifest yet: do the work

    for _ in range(GPUS):  # the GPU containers start (and load the models) while this one downloads
        Embedder().warm.spawn()
    volume.reload()
    # Each run gets its own folders, so a redelivered job that runs while the first is still going (a worker
    # restarted mid-job) never deletes or overwrites the other's files. Both then upload the same keys.
    run = f"{video_id}-{uuid.uuid4().hex[:8]}"
    work = Path(f"{JOBS}/{run}")  # on the Volume: what the GPUs read and write
    local = Path(f"/tmp/{run}")   # this container only: joined files and segments
    work.mkdir(parents=True, exist_ok=True)
    local.mkdir(parents=True, exist_ok=True)
    try:
        for done, total in _download(s3, bucket, raw_key, str(work / "master")):
            yield {"stage": "download", "done": done, "total": total}
        volume.commit()  # the GPU containers read the master from the Volume
        yield {"stage": "probe", "done": 0, "total": 1}
        n_seg, has_audio = pipeline.prepare(work / "master")
        slices = plan_slices(n_seg)
        yield {"stage": "embed", "done": 0, "total": n_seg}
        calls = [Embedder().embed_slice.remote_gen(run, i, first, count, tag, VIDEO_GAIN, has_audio)
                 for i, (first, count) in enumerate(slices)]
        for done, _ in enumerate(hls.prefetch(*calls), 1):  # one item per segment, from all GPUs at once
            yield {"stage": "embed", "done": done, "total": n_seg}
        volume.reload()
        yield {"stage": "package", "done": 0, "total": 1}
        _join(str(work), str(local), len(slices), has_audio)
        timing = pipeline.package(local, has_audio)

        files = sorted((local / "segments").glob("*.ts"))
        with ThreadPoolExecutor(16) as pool:
            uploads = [pool.submit(s3.upload_file, str(path), bucket, f"hls/{video_id}/720p/{path.name}")
                       for path in files]
            for i, upload in enumerate(as_completed(uploads), 1):
                upload.result()
                yield {"stage": "upload", "done": i, "total": len(files)}
        report = {"video_gain": VIDEO_GAIN, "audio": has_audio}

        ready = {"video_id": video_id, "segments": timing, "report": report}
        s3.put_object(Bucket=bucket, Key=manifest_key, Body=json.dumps(ready).encode())  # last: marks it complete
        yield {"stage": "done", "segments": timing, "report": report}
    finally:
        shutil.rmtree(work, ignore_errors=True)  # scratch is only needed while the job runs
        shutil.rmtree(local, ignore_errors=True)
        volume.commit()


@app.cls(image=image, gpu="T4", cpu=4, memory=8192, secrets=[s3_secret], scaledown_window=60, timeout=1800)
class Forensic:
    """A pure detector: it never sees who is in the course or anyone's secret code. It returns what the
    watermark says (voted video tag, evidence per code position, clock fit); the API, which holds the
    seed, enrollments and viewing records, decides who leaked. One T4 container reads the whole leak:
    VideoSeal on CPU would take many minutes for a 2-minute recording, on the GPU it is seconds.

    The models load once per container, so cases opened close together reuse a warm GPU. cpu=4: ffmpeg
    decodes the leak (often 1080p) while the model reads it.
    """

    @modal.enter()
    def load(self):
        from core import embed
        self.models = embed.load_models("cuda")

    @modal.method()
    def analyse(self, case_id: str, leak_key: str):
        """Generator: yields progress dicts, then {"stage": "done", "evidence": {...}}."""
        import tempfile
        from concurrent.futures import ThreadPoolExecutor
        from pathlib import Path

        from core import attribute, clock, detect, hls
        from core.config import DETECT_FPS, DETECT_GROUP
        s3, bucket = _s3()
        with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(1) as pool:
            leak = Path(tmp) / "leak"
            for done, total in _download(s3, bucket, leak_key, str(leak)):
                yield {"stage": "download", "done": done, "total": total}
            sound = pool.submit(detect.audio_samples, leak)  # ffmpeg pulls the sound out while the GPU reads frames
            try:  # expected windows, for the progress bar; some recordings do not store their duration
                expected = int(hls.probe(leak, "format=duration") * DETECT_FPS) // DETECT_GROUP
            except ValueError:
                expected = 0
            video = []
            yield {"stage": "video", "done": 0, "total": expected}
            for batch in detect.iter_video_windows(self.models, leak):
                video += batch
                yield {"stage": "video", "done": len(video), "total": max(expected, len(video))}
            yield {"stage": "audio", "done": 0, "total": 1}
            audio = detect.audio_windows(self.models, sound.result())
            yield {"stage": "score", "done": 0, "total": 1}

            # vote the video tag among windows whose checksum passed, then keep only that video's windows
            vote = attribute.vote_tag(video + audio)
            # What was read, kept with every result (also "no watermark"), so the logs and the case say why:
            # windows read and how many passed the checksum, per medium, and how the tag vote went.
            detection = {
                "seconds": round(len(video) * DETECT_GROUP / DETECT_FPS, 1),
                "video": {"windows": len(video), "valid": sum(w.crc_ok for w in video)},
                "audio": {"windows": len(audio), "valid": sum(w.crc_ok for w in audio)},
                "vote": vote,
            }
            tag = vote["tag"]
            if tag is None:  # no tag stands out from chance: the recording carries no watermark
                yield {"stage": "done", "evidence": {"watermark": False, "detection": detection}}
                return
            video, audio = ([w for w in ws if w.crc_ok and w.header.tag == tag] for ws in (video, audio))
            detection["video"]["tag"], detection["audio"]["tag"] = len(video), len(audio)  # windows with that tag
            # the leak may be sped up or trimmed: find which segment each moment of the leak is from
            fit = clock.fit([w.time for w in video], [w.header.position for w in video])
            llr_video, seen_video = attribute.evidence(video, fit)
            llr_audio, seen_audio = attribute.evidence(audio, fit)
            yield {"stage": "done", "evidence": {
                "tag": int(tag),
                "llr": (llr_video + llr_audio).tolist(),
                "observed": [int(p) for p in (seen_video | seen_audio).nonzero()[0]],
                "clock": {"locked": bool(fit.locked), "rate": round(fit.rate, 3), "offset": round(fit.offset, 2),
                          "matches": int(fit.matches), "windows": int(fit.n)},
                "detection": detection,
            }}
