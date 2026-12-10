"""Attribution: score every enrolled student's code against the evidence read from the leak.

`llr[p]` = summed soft evidence that position p was variant B (positive) or A (negative).
A student's score is the agreement between their code and that evidence. The verdict follows
ARCHITECTURE.md section 6: name a student only if the posterior is high AND the evidence could
really tell the best student from the runner-up.
"""
import numpy as np

from core.config import BETA, K_MIN, MIN_MATCH, TAU

LLR_CLIP = 10.0   # one window can never count for more than this (limits the damage of a bad window)


def rank(llr: np.ndarray, codes: np.ndarray):
    """Return (order, scores, margin). `margin` = (best - runner_up) / total evidence, in [0, 1]."""
    sign = 2 * codes - 1                      # code bit 1 -> +1 (variant B), 0 -> -1 (variant A)
    scores = sign @ llr
    order = np.argsort(-scores)
    total = float(np.abs(llr).sum()) or 1.0
    margin = float(scores[order[0]] - scores[order[1]]) / (2 * total)
    return order, scores, margin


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


def posterior(scores: np.ndarray, beta: float = BETA) -> np.ndarray:
    """Softmax of the scores with temperature `beta` (fitted on the benchmark)."""
    p = np.exp(beta * (scores - scores.max()))
    return p / p.sum()


def verdict(llr, observed, codes: np.ndarray, student_ids, top: int = 10) -> dict:
    """Decide. `observed` is a 16-long bool mask (or list of positions); `codes` is (students, 16).

    IDENTIFIED only if posterior >= TAU, the best and runner-up codes differ in at least K_MIN observed
    positions (with a single person on the roster: at least K_MIN positions observed), and the best code
    agrees with the hard A/B reading in at least MIN_MATCH of the observed positions. Otherwise
    INCONCLUSIVE, with the shortlist to show the teacher. The roster must not be empty (the API checks).
    """
    mask = np.zeros(codes.shape[1], bool)
    obs = np.asarray(observed)
    if obs.dtype == bool:
        mask = obs.copy()
    else:
        mask[obs.astype(int)] = True

    scores = (2 * codes - 1) @ np.asarray(llr, float)
    post = posterior(scores)
    order = np.argsort(-post, kind="stable")
    best = int(order[0])
    if len(order) > 1:  # positions that tell the best code apart from the runner-up
        discriminating = np.flatnonzero((codes[best] != codes[int(order[1])]) & mask)
    else:  # only one person on the roster: nobody to compare with, so every observed position is evidence
        discriminating = np.flatnonzero(mask)
    # Open set: the leaker may not be on the roster (e.g. a removed student). The softmax only ranks roster
    # entries against each other, so also require the best code to fit the evidence on its own.
    hard = (np.asarray(llr, float) > 0).astype(int)
    agree = int((codes[best][mask] == hard[mask]).sum())
    observed_n = int(mask.sum())
    identified = (post[best] >= TAU and len(discriminating) >= K_MIN
                  and agree >= MIN_MATCH * observed_n)
    return {
        "verdict": "IDENTIFIED" if identified else "INCONCLUSIVE",
        "student": student_ids[best],
        "posterior": float(post[best]),
        "match": [agree, observed_n],
        "observed_positions": np.flatnonzero(mask).tolist(),
        "discriminating_positions": discriminating.tolist(),
        "shortlist": [(student_ids[i], float(post[i])) for i in order[:top]],
    }
