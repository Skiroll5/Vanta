"""Embedding: write the 16-bit header into every segment as variant A and variant B.

VideoSeal (video) and AudioSeal (audio) are loaded once into a `Models` object. torch and the
models are imported lazily, so importing `core` never needs them. The same functions run on the
local CPU and inside Modal. Method (measured in the Milestone 0 benchmark, ARCHITECTURE.md section 16):
the video model sees 540p frames, the residual it adds is upscaled and applied at full size.
"""
import os
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from core import hls, payload
from core.config import AUDIO_GAIN, AUDIO_SR, SEGMENT_SEC, VIDEO_EMBED_H, VIDEO_GAIN

os.environ.setdefault("NO_TORCH_COMPILE", "1")   # AudioSeal's torch.compile needs a C++ compiler

VIDEOSEAL_GIT = "https://github.com/facebookresearch/videoseal.git"
VIDEOSEAL_COMMIT = "f12875a"                      # the version the benchmark was measured with


@dataclass
class Models:
    device: str = "cpu"
    video: object = None
    audio_gen: object = None
    audio_det: object = None


def _load_videoseal(device: str):
    """Load VideoSeal from a git clone (it is not a normal pip package).

    The model card refers to `configs/attenuation.yaml` relative to the repo root, and the checkpoint
    is downloaded into `ckpts/` of the working directory. So we clone once into third_party/ (or use
    $VIDEOSEAL_DIR, e.g. /opt/videoseal on Modal) and chdir there only while loading.
    """
    default = Path(__file__).resolve().parent.parent / "third_party" / "videoseal"
    root = Path(os.environ.get("VIDEOSEAL_DIR") or default)
    if not root.exists():
        subprocess.run(["git", "clone", "-q", VIDEOSEAL_GIT, str(root)], check=True)
        subprocess.run(["git", "-C", str(root), "checkout", "-q", VIDEOSEAL_COMMIT], check=True)
    sys.path.insert(0, str(root))
    here = os.getcwd()
    os.chdir(root)
    try:
        import videoseal
        return videoseal.load("videoseal").to(device).eval()
    finally:
        os.chdir(here)


def load_models(device: str = "cpu", video: bool = True, audio: bool = True) -> Models:
    """Load the models once; keep the returned object and pass it to every call."""
    m = Models(device)
    if video:
        m.video = _load_videoseal(device)
    if audio:
        from audioseal import AudioSeal
        m.audio_gen = AudioSeal.load_generator("audioseal_wm_16bits").to(device).eval()
        m.audio_det = AudioSeal.load_detector("audioseal_detector_16bits").to(device).eval()
    return m


def _add_residual(frames, delta, gain: float) -> np.ndarray:
    """frames (n, 3, H, W) uint8 + gain * delta (n, 3, h, w) upscaled to H x W -> (n, H, W, 3) uint8 numpy.

    Runs where the tensors are (the GPU on Modal), so only the finished frames are copied to the CPU.
    """
    import torch.nn.functional as F
    n, _, h, w = frames.shape
    out = []
    for a in range(0, n, 15):                         # chunks keep memory small
        fr = frames[a:a + 15].float() / 255
        d = F.interpolate(delta[a:a + 15], size=(h, w), mode="bilinear", align_corners=False)
        out.append((fr + gain * d).clamp(0, 1).mul(255).round().byte().permute(0, 2, 3, 1).cpu().numpy())
    return np.concatenate(out)


def embed_video_segment(models: Models, frames: np.ndarray, k: int, tag: int, gain: float = VIDEO_GAIN):
    """One segment of RGB frames (n, H, W, 3) uint8 -> (frames_A, frames_B), same shape."""
    import torch
    import torch.nn.functional as F
    n, h, w, _ = frames.shape
    low_w = round(VIDEO_EMBED_H * w / h / 2) * 2
    results = []
    with torch.no_grad():
        x = torch.from_numpy(frames).to(models.device).permute(0, 3, 1, 2)   # uint8, stays on the device
        low = F.interpolate(x.float() / 255, size=(VIDEO_EMBED_H, low_w), mode="bilinear", align_corners=False)
        for is_b in (False, True):
            # VideoSeal takes one message per call; the 16 header bits are tiled over its 256 bits
            bits = payload.encode(k, tag, is_b) * 16
            msg = torch.tensor([bits], dtype=torch.float32, device=models.device)
            marked = models.video.embed(low, msgs=msg, is_video=True)["imgs_w"]
            results.append(_add_residual(x, (marked - low).float(), gain))
    return tuple(results)


def embed_audio_segment(models: Models, wav: np.ndarray, k: int, tag: int, gain: float = AUDIO_GAIN):
    """One segment of 16 kHz mono float audio -> (audio_A, audio_B). A and B go through in one batch."""
    import torch
    x = torch.from_numpy(wav.astype(np.float32))[None, None].repeat(2, 1, 1).to(models.device)
    msgs = torch.tensor([payload.encode(k, tag, False), payload.encode(k, tag, True)], dtype=torch.int32,
                        device=models.device)
    with torch.no_grad():
        wm = models.audio_gen.get_watermark(x, AUDIO_SR, message=msgs)[:, 0].cpu().numpy()
    a, b = np.clip(wav + gain * wm, -1, 1)
    return a, b


def _prefetch(items, depth: int = 2):
    """Iterate `items` in a background thread, `depth` ahead: ffmpeg decodes the next segment while the model works."""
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


def iter_embed_video(models: Models, src, out_a, out_b, tag: int, start: float = 0, seconds: float | None = None,
                     size=(1280, 720), fps: int = 30, first_segment: int = 0, gain: float = VIDEO_GAIN):
    """Embed every whole segment of `src`, encode the A and B versions (video only). Yields the count so far.

    `first_segment` is the index of the first segment in the whole video (a slice cut out in the middle
    must still write the right position into its headers). Three things overlap: ffmpeg decodes the next
    segment, the model embeds this one, and the two encoders compress the previous one.
    """
    from concurrent.futures import ThreadPoolExecutor
    w, h = size
    seg_frames = fps * SEGMENT_SEC
    enc = [hls.open_encoder(p, w, h, fps) for p in (out_a, out_b)]
    done, writing = 0, []
    try:
        with ThreadPoolExecutor(2) as pool:
            frames_in = hls.read_frames(src, w, h, fps=fps, start=start, length=seconds, batch=seg_frames)
            for frames in _prefetch(frames_in):
                if len(frames) < seg_frames:
                    break                             # drop the incomplete last segment
                variants = embed_video_segment(models, frames, first_segment + done, tag, gain)
                for job in writing:                   # the encoders have taken the previous segment
                    job.result()
                writing = [pool.submit(e.stdin.write, v.tobytes()) for e, v in zip(enc, variants, strict=True)]
                done += 1
                yield done
            for job in writing:
                job.result()
    finally:
        for e in enc:
            e.stdin.close()
            e.wait()


def embed_audio(models: Models, wav_path, out_a, out_b, tag: int, n_segments: int | None = None,
                first_segment: int = 0, progress=None) -> int:
    """Embed A and B into a 16 kHz mono wav, segment by segment. Returns the segment count."""
    import soundfile as sf
    wav, sr = sf.read(wav_path, dtype="float32")
    assert sr == AUDIO_SR, "audio must be 16 kHz mono"
    n = SEGMENT_SEC * AUDIO_SR
    count = len(wav) // n if n_segments is None else n_segments
    a, b = np.empty(count * n, np.float32), np.empty(count * n, np.float32)
    for i in range(count):
        seg = slice(i * n, (i + 1) * n)
        a[seg], b[seg] = embed_audio_segment(models, wav[seg], first_segment + i, tag)
        if progress:
            progress(i + 1)
    sf.write(out_a, a, AUDIO_SR)
    sf.write(out_b, b, AUDIO_SR)
    return count
