"""Forensic worker: a thin bridge between RabbitMQ and Modal, like ingest.py.

Takes `forensic.case` jobs, has Modal read the leaked recording from S3 and measure its watermark, and turns what
Modal reports into `case.progress` / `case.done` / `case.failed` events for the API.
"""
import asyncio
import logging

import bus
import logs
import modal_runner

log = logging.getLogger("forensic")


async def handle(message: dict):
    job = message["data"]
    case_id = job["case_id"]
    loop = asyncio.get_running_loop()
    log.info("job started", extra={"case_id": case_id})
    stages = set()

    def progress(stage: str, done: int = 0, total: int = 0):
        if stage not in stages:  # one log line per stage (the progress messages themselves are DEBUG)
            stages.add(stage)
            log.info("stage %s", stage, extra={"case_id": case_id, "stage": stage})
        # called from the worker thread below, so hand the publish over to the event loop
        data = {"case_id": case_id, "stage": stage, "done": done, "total": total}
        asyncio.run_coroutine_threadsafe(bus.publish("events", "case.progress", data), loop).result()

    # shown as "starting" while Modal starts a container (awaited here: progress() is for the worker thread)
    await bus.publish("events", "case.progress", {"case_id": case_id, "stage": "start", "done": 0, "total": 1})
    try:
        result = await asyncio.to_thread(modal_runner.run_forensic, job, progress)  # off the event loop
    except Exception as error:  # any failure: tell the API, so the case never stays on "processing"
        log.exception("forensic failed", extra={"case_id": case_id})
        await bus.publish("events", "case.failed", {"case_id": case_id, "error": str(error)[:300]})
        return  # returning acks the message: no retry
    log.info("case analysed", extra={"case_id": case_id, "timings": result["timings"]})
    done = {"case_id": case_id, "evidence": result["evidence"], "timings": result["timings"]}
    await bus.publish("events", "case.done", done)


if __name__ == "__main__":
    logs.setup()
    asyncio.run(bus.consume("forensic", handle))
