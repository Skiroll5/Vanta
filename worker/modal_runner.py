"""Call the deployed Modal app "vanta" and relay its progress: `ingest` for uploads, `Forensic.analyse` for leaks.

Modal reads its input from S3 and writes the segments back itself, so the worker moves no files.
Credentials come from ~/.modal.toml or MODAL_TOKEN_ID / MODAL_TOKEN_SECRET.
"""
import time

import modal


def run(job: dict, progress) -> dict:
    """Blocking. `progress(stage, done, total)` is called for every update.

    Returns Modal's final update ({"segments", "report"}) plus "timings" (see _relay).
    """
    ingest = modal.Function.from_name("vanta", "ingest")
    return _relay(ingest.remote_gen(job["video_id"], job["raw_key"], job["tag"]), progress)


def run_forensic(job: dict, progress) -> dict:
    """Same for a leak: returns {"evidence", "timings"} (no roster, no codes go to Modal)."""
    analyse = modal.Cls.from_name("vanta", "Forensic")().analyse
    result = _relay(analyse.remote_gen(job["case_id"], job["leak_key"]), progress)
    return {"evidence": result["evidence"], "timings": result["timings"]}


def _relay(updates, progress) -> dict:
    """Pass every progress update on; return the final "done" update with "timings" added.

    Timings are seconds per stage as seen from here, so "startup" is the Modal container start (for a leak
    also the GPU start and model loading), and "gpu_first_segment" is how long the first embedded segment
    took to arrive (mostly GPU container start and model loading).
    """
    started = time.monotonic()
    marks = {}  # stage -> seconds after the call when it was first reported
    result = None
    for update in updates:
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
    return result | {"timings": _timings(marks, round(time.monotonic() - started, 1))}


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
