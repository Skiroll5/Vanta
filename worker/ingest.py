"""Ingest worker: a thin bridge between RabbitMQ and Modal.

Takes `ingest.video` jobs, has Modal watermark the video (Modal reads and writes the S3 bucket itself)
and turns what Modal reports into `video.progress` / `video.ready` / `video.failed` events for the API.
"""
import asyncio
import logging

import bus
import logs
import modal_runner

log = logging.getLogger("ingest")


async def handle(message: dict):
    job = message["data"]
    video_id = job["video_id"]
    loop = asyncio.get_running_loop()
    log.info("job started", extra={"video_id": video_id, "raw_key": job["raw_key"], "tag": job["tag"]})
    stages = set()

    def progress(stage: str, done: int = 0, total: int = 0):
        if stage not in stages:  # one log line per stage (the progress messages themselves are DEBUG)
            stages.add(stage)
            log.info("stage %s", stage, extra={"video_id": video_id, "stage": stage})
        # called from the worker thread below, so hand the publish over to the event loop
        data = {"video_id": video_id, "stage": stage, "done": done, "total": total}
        asyncio.run_coroutine_threadsafe(bus.publish("events", "video.progress", data), loop).result()

    # shown as "starting" while Modal starts a container (awaited here: progress() is for the worker thread)
    await bus.publish("events", "video.progress", {"video_id": video_id, "stage": "start", "done": 0, "total": 1})
    try:
        result = await asyncio.to_thread(modal_runner.run, job, progress)  # off the event loop
    except Exception as error:  # any failure: tell the API, so the page never stays on "processing"
        log.exception("ingest failed", extra={"video_id": video_id})
        await bus.publish("events", "video.failed", {"video_id": video_id, "error": str(error)[:300]})
        return  # returning acks the message: no retry
    report = result["report"] | {"timings": result["timings"]}  # seconds per stage, stored with the report
    # what was made: segments per variant, their total length, the watermark settings, and whether Modal
    # found the job already done (a redelivered message) and only returned the stored result
    segments = result["segments"]
    log.info("video ready", extra={
        "video_id": video_id, "timings": result["timings"], "segments": len(segments),
        "seconds": round(sum(length for _start, length in segments), 1), "report": result["report"],
        "reused": result.get("reused", False),
    })
    ready = {"video_id": video_id, "segments": result["segments"], "report": report}
    await bus.publish("events", "video.ready", ready)


if __name__ == "__main__":
    logs.setup()
    asyncio.run(bus.consume("ingest", handle))
