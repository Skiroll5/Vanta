"""Detection: read a leak file into windows of (time, header, crc_ok, variant_score).

Video: frames are sampled at DETECT_FPS and grouped DETECT_GROUP at a time (3 frames at 6 fps = 0.5 s);
the 16 copies of the payload in VideoSeal's 256 bits are folded back by averaging their logits.
Audio: AudioSeal reads sliding windows of one segment length. Audio does not survive speed changes,
so its windows mostly fail the checksum on such leaks and are simply dropped later.
The clock fit (core/clock.py) and the scoring (core/attribute.py) consume these windows.
"""
import subprocess
from typing import NamedTuple

import numpy as np

from core import hls, payload
from core.config import (
    AUDIO_HOP_SEC,
    AUDIO_SR,
    DETECT_FPS,
    DETECT_GROUP,
    DETECT_H,
    DETECT_W,
    SEGMENT_SEC,
)


class Window(NamedTuple):
    time: float               # centre of the window, seconds from the start of the leak
    header: payload.Header    # position, tag, crc_ok as read from the 16 bits
    crc_ok: bool
    score: float              # soft evidence: positive = variant B, negative = variant A


def _window(t: float, probs) -> Window:
    header = payload.decode_header((np.asarray(probs) > 0.5).astype(int).tolist())
    return Window(t, header, header.crc_ok, payload.variant_score(probs))


def iter_video_windows(models, path):
    """Generator: the windows of each model call (8 windows) as they are read, from a leak video.

    Windows of DETECT_GROUP frames at DETECT_FPS. ffmpeg decodes the next frames while the model reads these.
    """
    import torch
    count = 0
    per_call = 8 * DETECT_GROUP                          # 8 windows per model call
    frames_in = hls.read_frames(path, DETECT_W, DETECT_H, fps=DETECT_FPS, batch=per_call)
    for frames in hls.prefetch(frames_in):
        n_win = len(frames) // DETECT_GROUP
        if n_win == 0:
            break
        x = torch.from_numpy(frames[: n_win * DETECT_GROUP]).to(models.device)
        x = x.permute(0, 3, 1, 2).float() / 255
        with torch.no_grad():
            logits = models.video.detect(x, is_video=True)["preds"][:, 1:].float()     # (frames, 256)
        logits = logits.view(n_win, DETECT_GROUP, 256).mean(1).view(n_win, 16, 16).mean(1)  # fold the copies
        batch = []
        for probs in torch.sigmoid(logits).cpu().numpy():
            batch.append(_window((DETECT_GROUP * count + (DETECT_GROUP - 1) / 2) / DETECT_FPS, probs))
            count += 1
        yield batch


def video_windows(models, path) -> list[Window]:
    """All the windows of a leak video (`iter_video_windows` collected)."""
    return [w for batch in iter_video_windows(models, path) for w in batch]


def audio_samples(path) -> np.ndarray:
    """The leak's sound as 16 kHz mono float samples; empty when it has no sound (a silent screen recording)."""
    sound = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
                                     "stream=index", "-of", "csv=p=0", str(path)], text=True).strip()
    if not sound:
        return np.zeros(0, np.float32)
    cmd = ["ffmpeg", "-loglevel", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(AUDIO_SR),
           "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, stdout=subprocess.PIPE, check=True).stdout, np.float32)


def audio_windows(models, sig: np.ndarray) -> list[Window]:
    """Windows of one segment length every AUDIO_HOP_SEC from `audio_samples` of a leak."""
    import torch
    n, hop = SEGMENT_SEC * AUDIO_SR, int(AUDIO_HOP_SEC * AUDIO_SR)
    starts = list(range(0, len(sig) - n + 1, hop))
    out = []
    for i in range(0, len(starts), 16):
        batch = starts[i:i + 16]
        x = torch.from_numpy(np.stack([sig[a:a + n] for a in batch]))[:, None].to(models.device)
        with torch.no_grad():
            _, msg = models.audio_det(x, AUDIO_SR)
        out += [_window((a + n / 2) / AUDIO_SR, p) for a, p in zip(batch, msg.cpu().numpy(), strict=True)]
    return out
