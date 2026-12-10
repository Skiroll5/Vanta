from uuid import UUID

from sqlalchemy import update

from db import Session
from models import Case


async def handle_case_event(message: dict):
    """Applies the forensic worker's events to the cases table (same idea as video_events.py).

    Safe to run twice: a case that is already done is left alone.
    """
    kind, data = message["type"], message["data"]
    if kind == "case.progress":
        changes = {
            "status": "processing",
            "progress_stage": data["stage"],
            "progress_done": data["done"],
            "progress_total": data["total"],
        }
    elif kind == "case.done":
        changes = {"status": "done", "verdict": data["verdict"]}
    elif kind == "case.failed":
        changes = {"status": "failed", "error": data["error"]}
    else:
        return

    async with Session() as db:
        not_done = (Case.id == UUID(data["case_id"])) & (Case.status != "done")
        await db.execute(update(Case).where(not_done).values(**changes))
        await db.commit()
