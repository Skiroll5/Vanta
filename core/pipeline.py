"""Ingest pipeline steps (ARCHITECTURE.md section 4) that run on Modal: prepare, then (after the GPUs
have embedded the slices) package.
"""
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from core import hls
from core.config import AUDIO_SR, SEGMENT_SEC

RENDITION = "720p"


def prepare(src, work: Path, write_wav: bool = True) -> tuple[int, bool]:
    """Number of whole segments in the master, and whether it has sound (then work/master.wav is written).

    Modal passes write_wav=False: there every GPU cuts the audio of its own slice from the master.
    """
    n_seg = int(hls.probe(src, "format=duration") // SEGMENT_SEC)
    if n_seg < 1:
        raise ValueError(f"the video is shorter than one {SEGMENT_SEC} s segment")
    sound = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
                                     "stream=index", "-of", "csv=p=0", str(src)], text=True).strip()
    if sound and write_wav:
        hls.extract_audio(src, work / "master.wav", 0, n_seg * SEGMENT_SEC, AUDIO_SR)
    return n_seg, bool(sound)


def package(work: Path, has_audio: bool) -> list[tuple[float, float]]:
    """Cut A and B into <k>_A.ts / <k>_B.ts under work/segments. Returns the real (start, duration)s."""
    out = work / "segments"
    for old in out.glob("*.ts") if out.exists() else []:
        old.unlink()
    with ThreadPoolExecutor(2) as pool:  # A and B at the same time
        jobs = {v: pool.submit(hls.package, work / f"{v}.mp4", work / f"{v}.wav" if has_audio else None, out, v)
                for v in "AB"}
        timing = {v: job.result() for v, job in jobs.items()}
    if len(timing["A"]) != len(timing["B"]):
        raise RuntimeError("variants A and B have a different number of segments")
    return timing["A"]
