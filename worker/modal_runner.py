"""Call the deployed Modal app "vanta", function "ingest", and relay its progress.

Modal reads the raw video from S3 and writes the segments back itself, so the worker moves no files.
Credentials come from ~/.modal.toml or MODAL_TOKEN_ID / MODAL_TOKEN_SECRET.
"""
import modal


def run(job: dict, progress) -> dict:
    """Blocking. `progress(stage, done, total)` is called for every update; returns the final result."""
    result = None
    for update in modal.Function.from_name("vanta", "ingest").remote_gen(job["video_id"], job["raw_key"], job["tag"]):
        if update["stage"] == "done":
            result = update
        else:
            progress(update["stage"], update["done"], update["total"])
    if result is None:
        raise RuntimeError("the Modal job ended without a result")
    return result


def run_forensic(job: dict, progress) -> dict:
    """Same for the Modal function `forensic`; returns the verdict."""
    verdict = None
    for update in modal.Function.from_name("vanta", "forensic").remote_gen(
            job["case_id"], job["leak_key"], job["tag"], job["roster"]):
        if update["stage"] == "done":
            verdict = update["verdict"]
        else:
            progress(update["stage"], update["done"], update["total"])
    if verdict is None:
        raise RuntimeError("the Modal job ended without a verdict")
    return verdict
