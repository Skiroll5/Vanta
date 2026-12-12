import os
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import delete, func, insert, select, update

from auth import CurrentUser, current_user, require_role
from bus import publish
from db import DB
from logs import audit
from models import Course, User, Video, VideoView, camel
from routes.courses import NOT_FOUND, can_manage, find_manageable, is_enrolled, to_uuid
from routes.playback import allowed
from schemas import UpdateVideoBody, VideoForm, parse
from storage import delete_in_background, save_raw, video_prefixes

router = APIRouter(dependencies=[Depends(current_user)])
lecture_router = APIRouter(dependencies=[Depends(current_user)])  # mounted without the /courses prefix

MAX_SIZE = 1024**3  # 1 GB

# What the API shows of a video (not the storage key, the segments or the report).
PUBLIC = ("id", "title", "description", "status", "progress_stage", "progress_done", "progress_total",
          "error", "created_at")


NOT_FOUND_VIDEO = HTTPException(404, "Video not found")

# The students who have streamed a video (staff previews are not counted as viewers).
STUDENT_VIEWS = (select(VideoView.video_id, VideoView.user_id, VideoView.first_seen)
                 .join(User, User.id == VideoView.user_id).where(User.role == "student"))


def video_tag(video_id) -> int:
    """4 bits of the video id, embedded in every segment's watermark so a leak can be matched to its video."""
    return int(str(video_id)[:2], 16) % 16


def public(video, watched=False) -> dict:
    """The video as JSON. duration is the sum of the segment lengths (null until it is processed).

    processing_seconds: from the upload being stored to ready (or failed); timings: seconds per stage.
    """
    duration = sum(length for _start, length in video.segments) if video.segments else None
    took = round((video.finished_at - video.created_at).total_seconds()) if video.finished_at else None
    timings = (video.report or {}).get("timings")
    extra = {"duration": duration, "watched": watched, "processing_seconds": took, "timings": timings}
    return camel({name: getattr(video, name) for name in PUBLIC} | extra)


@router.post("/{id}/videos", status_code=201, dependencies=[require_role("admin", "teacher")])
async def upload_video(
    id: str,
    user: CurrentUser,
    db: DB,
    title: Annotated[str | None, Form()] = None,
    description: Annotated[str | None, Form()] = None,
    file: Annotated[UploadFile | None, File()] = None,
):
    # FastAPI has already spooled the upload to a temp file at this point; we check the
    # course before sending it on to S3, and the temp file is dropped when the request ends.
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    form = parse(VideoForm, title=title, description=description or "")
    if not file or not (file.content_type or "").startswith("video/"):
        raise HTTPException(400, "Upload a video file")
    if file.size > MAX_SIZE:
        raise HTTPException(413, "File too large")

    video_id = uuid.uuid4()
    raw_key = await save_raw(video_id, file.file, os.path.splitext(file.filename or "")[1])
    video = await db.scalar(
        insert(Video).values(id=video_id, course_id=course.id, title=form.title,
                             description=form.description, raw_key=raw_key)
        .returning(Video)
    )
    await db.commit()
    audit.info("video uploaded", extra={"user_id": user["id"], "course_id": course.id, "video_id": video_id,
                                        "file": file.filename, "bytes": file.size,
                                        "tag": video_tag(video_id)})

    await publish("commands", "ingest.video", {
        "video_id": str(video_id), "raw_key": raw_key, "tag": video_tag(video_id),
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
    videos = (await db.scalars(query)).all()
    # one query for everything the caller has streamed in this course
    seen = set(await db.scalars(
        select(VideoView.video_id).join(Video, Video.id == VideoView.video_id)
        .where(Video.course_id == course_id, VideoView.user_id == user["id"])))
    return {"videos": [public(v, v.id in seen) for v in videos]}


@lecture_router.get("/videos/{video_id}")
async def get_video(video_id: str, user: CurrentUser, db: DB):
    """One lecture and its course, for the watch page."""
    vid = to_uuid(video_id)
    row = vid and (await db.execute(
        select(Video, Course.id.label("course_id"), Course.title.label("course_title"), Course.teacher_id)
        .join(Course, Course.id == Video.course_id).where(Video.id == vid)
    )).one_or_none()
    if not row:
        raise NOT_FOUND_VIDEO
    video = row.Video
    # managers see any status, students only finished videos of a course they are in
    manager = can_manage(user, row.teacher_id)
    student = (user["role"] == "student" and video.status == "ready"
               and await is_enrolled(db, row.course_id, user["id"]))
    if not manager and not student:
        raise NOT_FOUND_VIDEO
    watched = await db.scalar(
        select(VideoView.user_id).where(VideoView.video_id == vid, VideoView.user_id == user["id"]))
    views = STUDENT_VIEWS.where(VideoView.video_id == vid).subquery()
    viewers = await db.scalar(select(func.count()).select_from(views))  # everyone may see how many
    course = {"id": row.course_id, "title": row.course_title, "teacherId": row.teacher_id}
    return {"video": public(video, watched is not None) | {"viewers": viewers}, "course": course}


@lecture_router.get("/videos/{video_id}/viewers")
async def list_viewers(video_id: str, user: CurrentUser, db: DB):
    """Who has watched a lecture and when they first did. Only for the people who manage its course."""
    vid = to_uuid(video_id)
    teacher_id = vid and await db.scalar(
        select(Course.teacher_id).join(Video, Video.course_id == Course.id).where(Video.id == vid))
    if not teacher_id or not can_manage(user, teacher_id):
        raise NOT_FOUND_VIDEO
    views = STUDENT_VIEWS.where(VideoView.video_id == vid).subquery()
    rows = await db.execute(
        select(User.id, User.name, User.email, views.c.first_seen)
        .join(views, views.c.user_id == User.id).order_by(views.c.first_seen.desc()))
    return {"viewers": [camel(row._mapping) for row in rows]}


async def find_video(db, id: str, video_id: str, user):
    """A video of a course the user manages, or 404."""
    course = await find_manageable(db, id, user)
    vid = to_uuid(video_id)
    video = course and vid and await db.scalar(
        select(Video).where(Video.id == vid, Video.course_id == course.id))
    if not video:
        raise NOT_FOUND_VIDEO
    return video


@router.patch("/{id}/videos/{video_id}", dependencies=[require_role("admin", "teacher")])
async def update_video(id: str, video_id: str, body: UpdateVideoBody, user: CurrentUser, db: DB):
    video = await find_video(db, id, video_id, user)
    changes = {k: getattr(body, k) for k in body.model_fields_set if getattr(body, k) is not None}
    if changes:
        await db.execute(update(Video).where(Video.id == video.id).values(**changes))
        await db.commit()
        await db.refresh(video)
        audit.info("video updated",
                   extra={"user_id": user["id"], "video_id": video.id, "fields": sorted(changes)})
    return {"video": public(video)}


@router.delete("/{id}/videos/{video_id}", status_code=204, dependencies=[require_role("admin", "teacher")])
async def delete_video(id: str, video_id: str, user: CurrentUser, db: DB):
    video = await find_video(db, id, video_id, user)
    if video.status in ("uploaded", "processing"):  # the worker is still writing its files
        raise HTTPException(409, "Wait until processing finishes")
    await db.execute(delete(Video).where(Video.id == video.id))  # video_views cascade
    await db.commit()
    audit.info("video deleted",
               extra={"user_id": user["id"], "course_id": video.course_id, "video_id": video.id})
    for key in [k for k in allowed if k[1] == str(video.id)]:  # stop streaming right away, not in 60 s
        del allowed[key]
    delete_in_background(video_prefixes(video.id))
    return Response(status_code=204)
