import logging
from uuid import UUID

from sqlalchemy import func, update

from db import Session
from models import Video

log = logging.getLogger("videos")
# the progress bar is only for a video being watermarked: once it ends, the columns are emptied
NO_PROGRESS = {"progress_stage": None, "progress_done": None, "progress_total": None}


async def handle_video_event(message: dict):
    """Applies the worker's events to the videos table.

    Safe to run twice (RabbitMQ may redeliver): a video that is already ready is left alone.
    """
    kind, data = message["type"], message["data"]
    if kind == "video.progress":
        changes = {
            "status": "processing",
            "progress_stage": data["stage"],
            "progress_done": data["done"],
            "progress_total": data["total"],
        }
    elif kind == "video.ready":
        changes = {"status": "ready", "segments": data["segments"], "report": data["report"],
                   "finished_at": func.now()} | NO_PROGRESS
    elif kind == "video.failed":
        changes = {"status": "failed", "error": data["error"], "finished_at": func.now()} | NO_PROGRESS
    else:
        return

    async with Session() as db:
        not_ready = (Video.id == UUID(data["video_id"])) & (Video.status != "ready")
        result = await db.execute(update(Video).where(not_ready).values(**changes))
        await db.commit()
    if kind == "video.progress":
        return  # several a second: the worker logs each stage once
    fields = {"video_id": data["video_id"], "type": kind}
    if not result.rowcount:  # already ready (a redelivered event) or deleted meanwhile
        log.info("event ignored: video already ready or deleted", extra=fields)
    elif kind == "video.ready":
        log.info("video ready", extra=fields | {"segments": len(data["segments"])})
    else:
        log.warning("video failed", extra=fields | {"error": data["error"]})
