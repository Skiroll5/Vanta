"""ffmpeg helpers and HLS packaging (ARCHITECTURE.md sections 4 and 5). No torch, no network.

Packaging rules that make A/B switching clean: constant frame rate, closed GOP, a forced keyframe
at every segment boundary, and identical timestamps in A and B. Segments are plain MPEG-TS files
named `<k>_A.ts` / `<k>_B.ts`; the playlist is the same for every student.
"""
import math
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from core.config import CODE_LEN, SEGMENT_SEC


def ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def probe(path, entry: str, stream: str = "") -> float:
    """One number from ffprobe, e.g. probe(f, "format=duration") or probe(f, "stream=r_frame_rate", "v:0")."""
    cmd = ["ffprobe", "-v", "error", *(["-select_streams", stream] if stream else []),
           "-show_entries", entry, "-of", "csv=p=0", str(path)]
    return float(subprocess.check_output(cmd, text=True).split()[0])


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


def prefetch(items, depth: int = 2):
    """Iterate `items` in a background thread, `depth` ahead: ffmpeg decodes the next frames while the model works."""
    import queue
    import threading
    q, end = queue.Queue(depth), object()

    def pump():
        try:
            for item in items:
                q.put(item)
            q.put(end)
        except Exception as error:  # handed over and raised in the consuming thread
            q.put(error)

    threading.Thread(target=pump, daemon=True).start()
    while (item := q.get()) is not end:
        if isinstance(item, Exception):
            raise item
        yield item


def extract_audio(src, dst, start: float = 0, length: float | None = None, sr: int = 16000) -> None:
    """Mono wav at the sample rate the audio watermark works at."""
    cut = ["-ss", str(start)] + (["-t", str(length)] if length else [])
    ffmpeg(*cut, "-i", str(src), "-vn", "-ac", "1", "-ar", str(sr), str(dst))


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


def splice(paths, dst) -> None:
    """Join segment files byte for byte: what a player receives is exactly this stream."""
    with open(dst, "wb") as out:
        for p in paths:
            out.write(Path(p).read_bytes())


# --- pure helpers used by the catalog service -------------------------------------------------
def segment_key(video_id: str, rendition: str, k: int, variant: str) -> str:
    return f"{video_id}/{rendition}/{k}_{variant}.ts"


def variant_for(code, k: int) -> str:
    """Variant a student with this code is served for segment k."""
    return "AB"[int(code[k % CODE_LEN])]


def playlist(video_id: str, rendition: str, durations) -> str:
    """The shared VOD playlist. Every student gets these exact URLs; the gateway picks A or B."""
    lines = ["#EXTM3U", "#EXT-X-VERSION:3", f"#EXT-X-TARGETDURATION:{math.ceil(max(durations))}",
             "#EXT-X-MEDIA-SEQUENCE:0", "#EXT-X-PLAYLIST-TYPE:VOD"]
    for k, d in enumerate(durations):
        lines += [f"#EXTINF:{d:.3f},", f"/media/{video_id}/{rendition}/{k}.ts"]
    return "\n".join(lines + ["#EXT-X-ENDLIST", ""])
