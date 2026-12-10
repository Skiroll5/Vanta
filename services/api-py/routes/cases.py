import os
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import insert, select

from auth import CurrentUser, current_user, require_role
from bus import publish
from db import DB
from models import Case, Video, VideoView, camel
from routes.courses import NOT_FOUND, find_manageable
from storage import save_leak

router = APIRouter(dependencies=[Depends(current_user), require_role("admin", "teacher")])

MAX_SIZE = 1024**3  # 1 GB

# What the API shows of a case (not the storage key).
PUBLIC = ("id", "status", "progress_stage", "progress_done", "progress_total", "verdict", "error",
          "created_at")


@router.post("/{id}/cases", status_code=201)
async def open_case(id: str, user: CurrentUser, db: DB, file: Annotated[UploadFile | None, File()] = None):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    if not file or not (file.content_type or "").startswith("video/"):
        raise HTTPException(400, "Upload a video file")
    if file.size > MAX_SIZE:
        raise HTTPException(413, "File too large")

    # Cheap check before saving anything: with no viewing record in the course nobody can be named.
    # The real decision (which video, which people, which codes) is made when Modal's evidence arrives
    # (case_events.py), because the leak itself says which video it is from (the tag).
    viewed = select(VideoView.user_id).join(Video, Video.id == VideoView.video_id) \
        .where(Video.course_id == course.id).limit(1)
    if not await db.scalar(viewed):
        raise HTTPException(400, "Nobody has streamed a video of this course yet, so a leak can't be traced")

    case_id = uuid.uuid4()
    leak_key = await save_leak(case_id, file.file, os.path.splitext(file.filename or "")[1])
    case = await db.scalar(
        insert(Case).values(id=case_id, course_id=course.id, created_by=user["id"], leak_key=leak_key)
        .returning(Case)
    )
    await db.commit()
    # Modal only gets the file: no roster, no codes, no tag.
    await publish("commands", "forensic.case", {"case_id": str(case_id), "leak_key": leak_key})
    return {"case": camel({name: getattr(case, name) for name in PUBLIC})}


@router.get("/{id}/cases")
async def list_cases(id: str, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    cases = await db.scalars(select(Case).where(Case.course_id == course.id).order_by(Case.created_at.desc()))
    return {"cases": [camel({name: getattr(c, name) for name in PUBLIC}) for c in cases]}
