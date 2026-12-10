import os
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import insert, select

from auth import CurrentUser, current_user, require_role
from bus import publish
from db import DB
from models import Video, camel
from routes.courses import NOT_FOUND, find_manageable, is_enrolled, to_uuid
from schemas import VideoForm, parse
from storage import save_raw

router = APIRouter(dependencies=[Depends(current_user)])

MAX_SIZE = 1024**3  # 1 GB

# What the API shows of a video (not the storage key, the segments or the report).
PUBLIC = ("id", "title", "status", "progress_stage", "progress_done", "progress_total",
          "error", "created_at")


def video_tag(video_id) -> int:
    """4 bits of the video id, embedded in every segment's watermark so a leak can be matched to its video."""
    return int(str(video_id)[:2], 16) % 16


def public(video) -> dict:
    return camel({name: getattr(video, name) for name in PUBLIC})


@router.post("/{id}/videos", status_code=201, dependencies=[require_role("admin", "teacher")])
async def upload_video(
    id: str,
    user: CurrentUser,
    db: DB,
    title: Annotated[str | None, Form()] = None,
    file: Annotated[UploadFile | None, File()] = None,
):
    # FastAPI has already spooled the upload to a temp file at this point; we check the
    # course before sending it on to S3, and the temp file is dropped when the request ends.
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    form = parse(VideoForm, title=title)
    if not file or not (file.content_type or "").startswith("video/"):
        raise HTTPException(400, "Upload a video file")
    if file.size > MAX_SIZE:
        raise HTTPException(413, "File too large")

    video_id = uuid.uuid4()
    raw_key = await save_raw(video_id, file.file, os.path.splitext(file.filename or "")[1])
    video = await db.scalar(
        insert(Video).values(id=video_id, course_id=course.id, title=form.title, raw_key=raw_key)
        .returning(Video)
    )
    await db.commit()

    await publish("commands", "ingest.video", {
        "video_id": str(video_id), "raw_key": raw_key, "tag": video_tag(video_id), "user_id": str(user["id"]),
    })
    return {"video": public(video)}


@router.get("/{id}/videos")
async def list_videos(id: str, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    course_id = to_uuid(id)

    # Managers see everything, enrolled students only finished videos.
    is_student = course_id and user["role"] == "student" and await is_enrolled(db, course_id, user["id"])
    if not course and not is_student:
        raise NOT_FOUND

    query = select(Video).where(Video.course_id == course_id).order_by(Video.created_at)
    if not course:
        query = query.where(Video.status == "ready")
    videos = await db.scalars(query)
    return {"videos": [public(v) for v in videos]}
