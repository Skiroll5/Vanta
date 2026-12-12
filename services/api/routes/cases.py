import os
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import insert, select

from auth import CurrentUser, current_user, require_role
from bus import publish
from db import DB
from logs import audit
from models import Case, Course, User, Video, VideoView, camel
from routes.courses import NOT_FOUND, find_manageable
from storage import save_leak

router = APIRouter(dependencies=[Depends(current_user), require_role("admin", "teacher")])
all_router = APIRouter(dependencies=[Depends(current_user), require_role("admin", "teacher")])  # no prefix

MAX_SIZE = 1024**3  # 1 GB

# What the API shows of a case (not the storage key).
PUBLIC = ("id", "filename", "status", "progress_stage", "progress_done", "progress_total", "verdict", "error",
          "created_at", "timings")


def public(case, opener: str) -> dict:
    """The case as JSON. processing_seconds: from the upload being stored to done (or failed)."""
    took = round((case.finished_at - case.created_at).total_seconds()) if case.finished_at else None
    extra = {"opened_by": opener, "processing_seconds": took}
    return camel({name: getattr(case, name) for name in PUBLIC} | extra)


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
        insert(Case).values(id=case_id, course_id=course.id, created_by=user["id"], leak_key=leak_key,
                            filename=file.filename)
        .returning(Case)
    )
    opener = await db.scalar(select(User.name).where(User.id == user["id"]))
    await db.commit()
    audit.info("case opened", extra={"user_id": user["id"], "course_id": course.id, "case_id": case_id,
                                     "file": file.filename, "bytes": file.size})
    # Modal only gets the file: no roster, no codes, no tag.
    await publish("commands", "forensic.case", {"case_id": str(case_id), "leak_key": leak_key})
    return {"case": public(case, opener)}


@router.get("/{id}/cases")
async def list_cases(id: str, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    rows = await db.execute(
        select(Case, User.name).join(User, User.id == Case.created_by)
        .where(Case.course_id == course.id).order_by(Case.created_at.desc()))
    return {"cases": [public(case, opener) for case, opener in rows]}


@all_router.get("/cases")
async def list_all_cases(user: CurrentUser, db: DB):
    """Every case the caller manages (a teacher: the courses they own; an admin: all), newest first."""
    query = (select(Case, User.name, Course.title).join(User, User.id == Case.created_by)
             .join(Course, Course.id == Case.course_id).order_by(Case.created_at.desc()))
    if user["role"] == "teacher":
        query = query.where(Course.teacher_id == user["id"])
    rows = await db.execute(query)
    return {"cases": [public(case, opener) | {"courseId": case.course_id, "courseTitle": title}
                      for case, opener, title in rows]}
