"""Call the deployed Modal app "vanta", function "ingest", and relay its progress.

Modal reads the raw video from S3 and writes the segments back itself, so the worker moves no files.
Credentials come from ~/.modal.toml or MODAL_TOKEN_ID / MODAL_TOKEN_SECRET.
"""
import time

import modal


def run(job: dict, progress) -> dict:
    """Blocking. `progress(stage, done, total)` is called for every update; returns the final result.

    The result also has `timings`: seconds per stage as seen from here, so "startup" is the Modal
    container start, and "gpu_first_segment" is how long the first embedded segment took to arrive
    (mostly GPU container start and model loading).
    """
    started = time.monotonic()
    marks = {}  # stage -> seconds after the call when it was first reported
    result = None
    for update in modal.Function.from_name("vanta", "ingest").remote_gen(job["video_id"], job["raw_key"], job["tag"]):
        now = round(time.monotonic() - started, 1)
        marks.setdefault(update["stage"], now)
        if update["stage"] == "embed" and update.get("done"):
            marks.setdefault("gpu_first_segment", now)
        if update["stage"] == "done":
            result = update
        else:
            progress(update["stage"], update["done"], update["total"])
    if result is None:
        raise RuntimeError("the Modal job ended without a result")
    result["timings"] = _timings(marks, round(time.monotonic() - started, 1))
    return result


def _timings(marks: dict, total: float) -> dict:
    """{stage: seconds}: a stage lasts from its first update until the next stage's first update."""
    first_segment = marks.pop("gpu_first_segment", None)
    marks.pop("done", None)
    order = sorted(marks.items(), key=lambda kv: kv[1])
    out = {"startup": order[0][1]} if order else {}
    for (stage, at), (_, until) in zip(order, order[1:] + [("end", total)]):
        out[stage] = round(until - at, 1)
    if first_segment is not None and "embed" in marks:
        out["gpu_first_segment"] = round(first_segment - marks["embed"], 1)
    out["total"] = total
    return out


def run_forensic(job: dict, progress) -> dict:
    """Same for the Modal function `forensic`; returns the evidence (no roster, no codes go to Modal)."""
    evidence = None
    for update in modal.Function.from_name("vanta", "forensic").remote_gen(job["case_id"], job["leak_key"]):
        if update["stage"] == "done":
            evidence = update["evidence"]
        else:
            progress(update["stage"], update["done"], update["total"])
    if evidence is None:
        raise RuntimeError("the Modal job ended without evidence")
    return evidence
