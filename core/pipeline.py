"""Ingest pipeline steps (ARCHITECTURE.md section 4), shared by the local worker and the Modal app.

prepare -> embed (the only step that differs: one process locally, a fan-out on Modal) -> package ->
quality gate. `run_local` strings them together, with up to GATE_RETRIES re-embeds at a higher gain.
`progress(stage, done, total)` is called as work advances; stages: probe, embed, package, verify.
"""
import math
import subprocess
from pathlib import Path

from core import detect, embed, hls
from core.config import (
    AUDIO_SR,
    GATE_GAIN_STEP,
    GATE_MIN,
    GATE_RETRIES,
    SEGMENT_SEC,
    VIDEO_GAIN,
)

RENDITION = "720p"


def prepare(src, work: Path) -> tuple[int, bool]:
    """Number of whole segments in the master, and whether it has sound (then work/master.wav is written)."""
    n_seg = int(hls.probe(src, "format=duration") // SEGMENT_SEC)
    if n_seg < 1:
        raise ValueError(f"the video is shorter than one {SEGMENT_SEC} s segment")
    sound = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
                                     "stream=index", "-of", "csv=p=0", str(src)], text=True).strip()
    if sound:
        hls.extract_audio(src, work / "master.wav", 0, n_seg * SEGMENT_SEC, AUDIO_SR)
    return n_seg, bool(sound)


def embed_whole(models, src, work: Path, tag: int, gain: float, n_seg: int, has_audio: bool, progress):
    """The local embed step: the whole master in this process. Writes work/{A,B}.mp4 (+ .wav)."""
    embed.embed_video(models, src, work / "A.mp4", work / "B.mp4", tag, seconds=n_seg * SEGMENT_SEC,
                      gain=gain, progress=lambda d: progress("embed", d, n_seg))
    if has_audio:
        embed.embed_audio(models, work / "master.wav", work / "A.wav", work / "B.wav", tag, n_seg)


def package(work: Path, has_audio: bool) -> list[tuple[float, float]]:
    """Cut A and B into <k>_A.ts / <k>_B.ts under work/segments. Returns the real (start, duration)s."""
    out = work / "segments"
    for old in out.glob("*.ts") if out.exists() else []:
        old.unlink()
    timing = {v: hls.package(work / f"{v}.mp4", work / f"{v}.wav" if has_audio else None, out, v)
              for v in "AB"}
    if len(timing["A"]) != len(timing["B"]):
        raise RuntimeError("variants A and B have a different number of segments")
    return timing["A"]


def _attacks(has_audio: bool):
    """name -> ffmpeg arguments of the attack. The `aac` attack keeps only the sound."""
    attacks = {"x264 crf 35": ["-an", "-c:v", "libx264", "-crf", "35"],
               "speed 1.1x": ["-an", "-vf", "setpts=PTS/1.1,fps=30", "-c:v", "libx264", "-crf", "28"]}
    if has_audio:
        attacks["aac 64k"] = ["-vn", "-c:a", "aac", "-b:a", "64k"]
    return attacks


def _right(w, positions: set[int], tag: int, variant: str) -> bool:
    return (w.crc_ok and w.header.position in positions and w.header.tag == tag % 16
            and (w.score > 0) == (variant == "B"))


def quality_gate(models, work: Path, n_seg: int, tag: int, has_audio: bool, progress=None) -> dict:
    """Attack a sample of both variants and read them back (ARCHITECTURE.md section 4).

    Video: about 5 percent of the segments (at least 3), one at a time. Audio: three consecutive segments
    joined, because the audio detector needs a full window and only the windows that line up with a
    segment pass the checksum. A window is right if the checksum passes, position and tag are the ones
    written, and A/B is the variant that was embedded. The accuracy per attack is the reliability report.

    Only the video attacks decide pass or fail. The audio read-back from joined segments was unreliable in
    testing (most windows fail the checksum at the segment joins), so it is reported but does not gate;
    audio is only a second vote in the forensic step anyway.
    """
    count = min(n_seg, max(3, math.ceil(0.05 * n_seg)))
    sample = sorted({i * n_seg // count for i in range(count)})
    attacks = _attacks(has_audio)
    accuracy = {}
    for name, ffmpeg_args in attacks.items():
        right = total = 0
        for variant in "AB":
            first = min(sample[0], max(n_seg - 3, 0))
            runs = [list(range(first, min(first + 3, n_seg)))] if name.startswith("aac") else [[k] for k in sample]
            for ks in runs:
                source = work / "gate_in.ts"
                hls.splice([work / "segments" / f"{k}_{variant}.ts" for k in ks], source)
                attacked = work / "gate.mp4"
                hls.ffmpeg("-i", str(source), *ffmpeg_args, str(attacked))
                windows = (detect.audio_windows(models, attacked) if name.startswith("aac")
                           else detect.video_windows(models, attacked, log=lambda *_: 0))
                positions = {k % 16 for k in ks}
                windows = [w for w in windows if w.crc_ok] if name.startswith("aac") else windows
                total += len(windows)
                right += sum(_right(w, positions, tag, variant) for w in windows)
        accuracy[name] = round(right / total, 3) if total else 0.0
        if progress:
            progress("verify", len(accuracy), len(attacks))
    return {"accuracy": accuracy, "sampled_segments": sample, "threshold": GATE_MIN,
            "passed": all(a >= GATE_MIN for name, a in accuracy.items() if not name.startswith("aac")),
            "informational": ["aac 64k"] if has_audio else []}


def run_local(models, src, work: Path, tag: int, progress) -> dict:
    """The whole pipeline on this machine. Returns {"segments": [(start, duration)], "report": {...}}."""
    work.mkdir(parents=True, exist_ok=True)
    progress("probe", 0, 1)
    n_seg, has_audio = prepare(src, work)
    gain = VIDEO_GAIN
    for attempt in range(GATE_RETRIES + 1):
        embed_whole(models, src, work, tag, gain, n_seg, has_audio, progress)
        progress("package", 0, 1)
        timing = package(work, has_audio)
        report = quality_gate(models, work, n_seg, tag, has_audio, progress)
        report.update(video_gain=gain, attempts=attempt + 1, audio=has_audio)
        if report["passed"]:
            return {"segments": timing, "report": report}
        gain += GATE_GAIN_STEP
    raise RuntimeError(f"quality gate failed after {GATE_RETRIES + 1} attempts: {report['accuracy']}")
