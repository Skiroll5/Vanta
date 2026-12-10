"""Clock fit: recover playback rate and start offset of a leak from per-window positions.

Each valid window of the leak gives (leak_time, position) where position = segment_index mod 16.
For a hypothesis (rate r, offset o) the master time of a window is o + r * leak_time, so its
predicted position is floor(master_time / SEG) mod 16. We pick the hypothesis that explains the
most windows. No unwrapping and no reference to the original video is needed.
"""
from dataclasses import dataclass

import numpy as np

from core.config import CODE_LEN

SEG = 2.0   # default segment length; callers pass config.SEGMENT_SEC


@dataclass
class Clock:
    rate: float        # master seconds per leak second (1.1 = leak was sped up 1.1x)
    offset: float      # master time (mod CODE_LEN * SEG) at leak time 0
    matches: int       # windows explained by the best hypothesis
    n: int             # windows used
    locked: bool       # confident enough to use
    seg: float = SEG   # segment length the clock was fitted for

    def position(self, t: float) -> int:
        return int(np.floor((self.offset + self.rate * t) / self.seg)) % CODE_LEN

    def interior(self, t: float, margin: float = 0.19) -> bool:
        """True if the window is clearly inside a segment (margin is a fraction of the segment)."""
        m = (self.offset + self.rate * t) % self.seg
        return min(m, self.seg - m) > margin * self.seg


def _scores(t, p, rates, offs, seg):
    out = np.empty((len(rates), len(offs)), dtype=np.int16)
    for i, r in enumerate(rates):
        pred = np.floor((offs[:, None] + r * t[None, :]) / seg).astype(int) % CODE_LEN
        out[i] = (pred == p[None, :]).sum(1)
    return out


def fit(times, positions, seg: float = SEG, rate_range=(0.7, 1.4), min_fraction: float = 0.7) -> Clock:
    t = np.asarray(times, float)
    p = np.asarray(positions, int)
    n = len(t)
    period = CODE_LEN * seg
    if n < 3:
        return Clock(1.0, 0.0, 0, n, False, seg)

    rates = np.arange(rate_range[0], rate_range[1], 0.0025)
    offs = np.arange(0.0, period, 0.1)
    sc = _scores(t, p, rates, offs, seg)
    i, j = np.unravel_index(sc.argmax(), sc.shape)

    # refine on a fine grid around the best, averaging every hypothesis that ties for the max
    rates_f = np.arange(rates[i] - 0.005, rates[i] + 0.0051, 0.0005)
    offs_f = (offs[j] + np.arange(-0.3, 0.3001, 0.02)) % period
    sf = _scores(t, p, rates_f, offs_f, seg)
    best = sf.max()
    ri, oj = np.nonzero(sf == best)
    rate = float(rates_f[ri].mean())
    ang = offs_f[oj] / period * 2 * np.pi                       # circular mean (offset wraps)
    offset = float((np.arctan2(np.sin(ang).mean(), np.cos(ang).mean()) % (2 * np.pi)) / (2 * np.pi) * period)

    # Lock when the fit explains clearly more windows than the best chance fit could. A chance
    # window matches with probability 1/16; the search tries many hypotheses, so allow 5 sigma.
    best = int(best)
    chance = n / CODE_LEN + 5 * np.sqrt(n * (1 / CODE_LEN) * (1 - 1 / CODE_LEN))
    locked = best >= min_fraction * n and best >= chance + 2
    return Clock(rate, offset, best, n, locked, seg)
