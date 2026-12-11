from uuid import UUID

from sqlalchemy import func, update

from db import Session
from models import Video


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
                   "finished_at": func.now()}
    elif kind == "video.failed":
        changes = {"status": "failed", "error": data["error"], "finished_at": func.now()}
    else:
        return

    async with Session() as db:
        not_ready = (Video.id == UUID(data["video_id"])) & (Video.status != "ready")
        await db.execute(update(Video).where(not_ready).values(**changes))
        await db.commit()
