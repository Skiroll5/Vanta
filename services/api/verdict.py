"""Who leaked? Modal only measures the watermark; the API decides, because only the API knows the codes.

`llr[p]` = evidence that position p of the leak was variant B (positive) or A (negative). Each person's
16-bit code is scored against it, and a person is named only if the evidence is strong AND could really
tell the best person from the runner-up.
"""
import numpy as np

TAU = 0.95        # accuse only if the best person's posterior is at least this
MIN_MATCH = 0.8   # ... and the best code agrees with the leak in this share of the observed positions
K_MIN = 3         # ... and best and runner-up differ in this many observed positions
# Posterior temperature: posterior = softmax(BETA * score). Fitted once, in the benchmark run before this
# app was built, on simulated leaks of 2 s segments; here it is a fixed constant.
BETA = 0.2121


def posterior(scores: np.ndarray) -> np.ndarray:
    """Softmax of the scores with temperature BETA."""
    p = np.exp(BETA * (scores - scores.max()))
    return p / p.sum()


def verdict(llr, observed, codes: np.ndarray, student_ids) -> dict:
    """Decide. `observed` lists the code positions seen in the leak; `codes` is (people, 16).

    IDENTIFIED only if posterior >= TAU, the best and runner-up codes differ in at least K_MIN observed
    positions (with a single person: at least K_MIN positions observed), and the best code
    agrees with the hard A/B reading in at least MIN_MATCH of the observed positions. Otherwise
    INCONCLUSIVE, with the shortlist to show the teacher. The list must not be empty (the caller checks).
    """
    mask = np.zeros(codes.shape[1], bool)
    mask[list(observed)] = True

    scores = (2 * codes - 1) @ np.asarray(llr, float)
    post = posterior(scores)
    order = np.argsort(-post, kind="stable")
    best = int(order[0])
    if len(order) > 1:  # positions that tell the best code apart from the runner-up
        discriminating = np.flatnonzero((codes[best] != codes[int(order[1])]) & mask)
    else:  # only one person: nobody to compare with, so every observed position is evidence
        discriminating = np.flatnonzero(mask)
    # Open set: the leaker may not be on the list (e.g. a recording of another course's lecture with the same
    # tag). The softmax only ranks the listed people against each other, so also require the best code to fit
    # the evidence on its own.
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
        "distinct": len(discriminating),  # observed positions where best and runner-up differ (K_MIN)
        "shortlist": [(student_ids[i], float(post[i])) for i in order[:10]],  # the 10 most likely
    }
