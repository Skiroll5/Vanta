"""ffmpeg helpers and HLS packaging. No torch, no network.

Packaging rules that make A/B switching clean: constant frame rate, closed GOP, a forced keyframe
at every segment boundary, and identical timestamps in A and B. Segments are plain MPEG-TS files
named `<k>_A.ts` / `<k>_B.ts`; the API writes the playlist (services/api/routes/playback.py).
"""
import math
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from core.config import AUDIO_SR, SEGMENT_SEC


def ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def probe(path, entry: str) -> float:
    """One number from ffprobe, e.g. probe(f, "format=duration")."""
    cmd = ["ffprobe", "-v", "error", "-show_entries", entry, "-of", "csv=p=0", str(path)]
    return float(subprocess.check_output(cmd, text=True).split()[0])


def has_audio(path) -> bool:
    """True if the file has a sound track (a screen recording may have none)."""
    out = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
                                   "stream=index", "-of", "csv=p=0", str(path)], text=True)
    return bool(out.strip())


def probe_times(path) -> tuple[float, float]:
    """(start_time, duration) of a file from one ffprobe call."""
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=start_time,duration",
                                   "-of", "default=nw=1", str(path)], text=True)
    values = dict(line.split("=", 1) for line in out.split())
    return float(values["start_time"]), float(values["duration"])


def read_frames(path, w: int, h: int, fps: float | None = None, start: float = 0, length: float | None = None,
                batch: int = 30):
    """Yield uint8 RGB arrays (n, h, w, 3), at most `batch` frames each, scaled to w x h."""
    vf = (f"fps={fps}," if fps else "") + f"scale={w}:{h}"
    cut = ["-ss", str(start)] + (["-t", str(length)] if length else [])
    proc = subprocess.Popen(["ffmpeg", "-loglevel", "error", *cut, "-i", str(path), "-an", "-vf", vf,
                             "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    size = w * h * 3
    while len(buf := proc.stdout.read(batch * size)) >= size:
        yield np.frombuffer(buf, np.uint8)[: len(buf) // size * size].reshape(-1, h, w, 3).copy()
    proc.wait()


def prefetch(*sources, depth: int = 2):
    """Iterate one or more iterables, each in its own background thread, at most `depth` items ahead.

    Items come out as they arrive, from whichever source has one. With one source (ffmpeg's frames) the
    next frames are decoded while the model works; with several (one generator per GPU on Modal) their
    progress is read all at once.
    """
    import queue
    import threading
    q, end = queue.Queue(depth), object()

    def pump(items):
        try:
            for item in items:
                q.put(item)
            q.put(end)
        except Exception as error:  # handed over and raised in the consuming thread
            q.put(error)

    for items in sources:
        threading.Thread(target=pump, args=(items,), daemon=True).start()
    running = len(sources)
    while running:
        item = q.get()
        if item is end:
            running -= 1
        elif isinstance(item, Exception):
            raise item
        else:
            yield item


def extract_audio(src, dst, start: float, length: float) -> None:
    """Mono wav at the sample rate the audio watermark works at (AUDIO_SR)."""
    ffmpeg("-ss", str(start), "-t", str(length), "-i", str(src), "-vn", "-ac", "1", "-ar", str(AUDIO_SR), str(dst))


def open_encoder(dst, w: int, h: int, fps: int = 30, seg_sec: int = SEGMENT_SEC):
    """Start ffmpeg reading raw RGB frames on stdin. Closed GOP, keyframe exactly every segment."""
    gop = fps * seg_sec
    return subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}",
         "-r", str(fps), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
         "-pix_fmt", "yuv420p", "-g", str(gop), "-keyint_min", str(gop), "-sc_threshold", "0",
         "-x264-params", "open-gop=0", "-force_key_frames", f"expr:gte(t,n_forced*{seg_sec})", str(dst)],
        stdin=subprocess.PIPE)


def package(video, audio, out_dir, variant: str, seg_sec: int = SEGMENT_SEC) -> list[tuple[float, float]]:
    """Cut one encoded variant into `<k>_<variant>.ts` files. Returns the real (start, duration) of each.

    `audio` is a wav file or None. Segments are cut at the forced keyframes; AAC frame sizes make the
    real boundaries differ slightly from multiples of seg_sec, so we measure them (stored in the DB).
    """
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    src = ["-i", str(video)] + (["-i", str(audio)] if audio else [])
    sound = ["-map", "1:a", "-c:a", "aac", "-b:a", "96k"] if audio else ["-an"]
    codec = ["-map", "0:v", "-c:v", "copy", *sound]
    # cut just before each keyframe (a hair early, so rounding never skips one)
    n = math.ceil(probe(video, "format=duration") / seg_sec)
    cuts = ",".join(f"{seg_sec * i - 0.05}" for i in range(1, n))
    ffmpeg(*src, *codec, "-f", "segment", "-segment_times", cuts, "-segment_format", "mpegts",
           "-reset_timestamps", "0", str(out_dir / f"%d_{variant}.ts"))
    files = sorted(out_dir.glob(f"*_{variant}.ts"), key=lambda p: int(p.stem.split("_")[0]))
    with ThreadPoolExecutor(8) as pool:  # one ffprobe per file, several at a time
        return list(pool.map(probe_times, files))
