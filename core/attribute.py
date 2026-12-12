"""Measure the evidence read from the leak: `llr[p]` = summed soft evidence that position p was variant B
(positive) or A (negative). Modal only measures; the API holds the codes and decides who leaked
(services/api/verdict.py)."""
import math
from collections import Counter

import numpy as np

LLR_CLIP = 10.0   # one window can never count for more than this (limits the damage of a bad window)


def vote_tag(windows) -> dict:
    """How the windows voted on the video tag: {"tag", "best_tag", "votes", "needed", "valid"}.

    "tag" is the tag they agree on, or None when no tag stands out from chance: no watermark. The other
    fields say why, for the logs: "valid" windows passed the checksum, the most common tag among them
    ("best_tag") got "votes" of them, and a tag needs "needed" votes to count.

    The checksum has only 3 bits, so a recording without a watermark still passes it in about 1 window
    out of 8, each time with a random tag (a 2-minute recording gives about 60 such windows). A tag counts
    only if clearly more windows carry it than chance could give one of the 16 tags (5 sigma, as for the
    clock lock in core/clock.py), and at least 3.
    """
    tags = [w.header.tag for w in windows if w.crc_ok]
    n, p = len(tags), 1 / 16
    needed = max(3, math.ceil(n * p + 5 * np.sqrt(n * p * (1 - p))))
    if not tags:
        return {"tag": None, "best_tag": None, "votes": 0, "needed": needed, "valid": 0}
    tag, votes = Counter(tags).most_common(1)[0]
    return {"tag": int(tag) if votes >= needed else None, "best_tag": int(tag), "votes": votes,
            "needed": needed, "valid": n}


def evidence(windows, clock) -> tuple[np.ndarray, np.ndarray]:
    """Turn detected windows into llr[16] and a mask of the positions that were observed.

    A window counts only if its checksum passed, it lies clearly inside a segment, and the position
    it reports agrees with the fitted clock. Each window adds its variant score at that position.
    """
    llr, seen = np.zeros(16), np.zeros(16, bool)
    if not clock.locked:
        return llr, seen
    for w in windows:
        p = w.header.position
        if w.crc_ok and clock.interior(w.time) and p == clock.position(w.time):
            llr[p] += float(np.clip(w.score, -LLR_CLIP, LLR_CLIP))
            seen[p] = True
    return llr, seen
