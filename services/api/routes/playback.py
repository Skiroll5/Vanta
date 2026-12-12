"""Playback. Everyone gets the same playlist and the same segment URLs; the server decides, per
student and per segment, whether the bytes are variant A or B (the watermark). The client never
sees which one it got."""
import asyncio
import math
import time

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from auth import CurrentUser, current_user
from codebook import code_for, variant
from config import DEMO_HUD
from db import DB
from logs import audit
from models import Course, Enrollment, StaffCode, Video, VideoView
from routes.courses import NOT_FOUND, can_manage, take_code_index, to_uuid
from storage import stream

router = APIRouter(dependencies=[Depends(current_user)])

CACHE_SECONDS = 60
# (user id, video id) -> (expiry time, segment list, the user's code). A player asks for hundreds of
# segments, so the access check and the code are remembered for 60 s instead of hitting the database
# every time. The cost: a student removed from the course can still fetch segments for up to 60 s.
allowed: dict[tuple, tuple[float, list, list]] = {}


async def get_access(db, user, video_id: str) -> tuple[list, list]:
    """(segments, this user's code) if the user may watch the video; otherwise 404."""
    hit = allowed.get((user["id"], video_id))
    if hit and hit[0] > time.monotonic():
        return hit[1], hit[2]

    vid = to_uuid(video_id)
    row = vid and (await db.execute(
        select(Video.status, Video.segments, Course.id, Course.teacher_id)
        .join(Course, Course.id == Video.course_id).where(Video.id == vid)
    )).one_or_none()
    if not row or row.status != "ready":
        raise NOT_FOUND
    if can_manage(user, row.teacher_id):
        # Staff get their own code the first time they stream the course: only someone who streamed
        # it can have leaked a copy, so this keeps the roster small.
        index = await db.scalar(select(StaffCode.code_index).where(
            StaffCode.course_id == row.id, StaffCode.user_id == user["id"]))
        if index is None:
            new = await take_code_index(db, row.id)
            # Two first requests at once: the second insert does nothing and re-reads the winner's row.
            await db.execute(pg_insert(StaffCode).values(course_id=row.id, user_id=user["id"], code_index=new)
                             .on_conflict_do_nothing(index_elements=["course_id", "user_id"]))
            await db.commit()
            index = await db.scalar(select(StaffCode.code_index).where(
                StaffCode.course_id == row.id, StaffCode.user_id == user["id"]))
            audit.info("staff code given",
                       extra={"user_id": user["id"], "course_id": row.id, "code_index": index})
    else:  # an enrolled student
        index = await db.scalar(select(Enrollment.code_index).where(
            Enrollment.course_id == row.id, Enrollment.student_id == user["id"],
            Enrollment.removed_at.is_(None)))  # a removed student has no access
        if index is None:  # a warning: e.g. a removed student still trying to watch
            audit.warning("playback refused", extra={"user_id": user["id"], "video_id": vid,
                                                     "reason": "not enrolled in the course"})
            raise NOT_FOUND
    # Remember who streamed this video: only they can be the source of a leak (see cases.py). The cache
    # means this runs about once a minute per viewer, not per segment; first_seen keeps the first time.
    first = await db.execute(
        pg_insert(VideoView).values(video_id=vid, user_id=user["id"]).on_conflict_do_nothing())
    await db.commit()
    if first.rowcount:  # this person streams this video for the first time: now a possible source of a leak
        audit.info("first view", extra={"user_id": user["id"], "role": user["role"], "video_id": vid,
                                        "course_id": row.id, "code_index": index})
    code = code_for(row.id, index)
    allowed[(user["id"], video_id)] = (time.monotonic() + CACHE_SECONDS, row.segments, code)
    return row.segments, code


@router.get("/videos/{video_id}/720p.m3u8")
async def playlist(video_id: str, user: CurrentUser, db: DB):
    segments, _ = await get_access(db, user, video_id)
    durations = [duration for _start, duration in segments]
    lines = ["#EXTM3U", "#EXT-X-VERSION:3", f"#EXT-X-TARGETDURATION:{math.ceil(max(durations))}",
             "#EXT-X-MEDIA-SEQUENCE:0", "#EXT-X-PLAYLIST-TYPE:VOD"]
    for k, d in enumerate(durations):
        lines += [f"#EXTINF:{d:.3f},", f"/api/media/{video_id}/720p/{k}.ts"]  # same URLs for everyone
    body = "\n".join(lines + ["#EXT-X-ENDLIST", ""])
    return Response(body, media_type="application/vnd.apple.mpegurl")


@router.get("/media/{video_id}/720p/{k}.ts")
async def segment(video_id: str, k: int, user: CurrentUser, db: DB):
    segments, code = await get_access(db, user, video_id)
    if not 0 <= k < len(segments):
        raise NOT_FOUND
    key = f"hls/{video_id}/720p/{k}_{variant(code, k)}.ts"
    try:
        chunks, size = await asyncio.to_thread(stream, key)  # boto3 blocks, so not on the event loop
    except KeyError:
        raise NOT_FOUND from None
    # "private": the same URL returns different bytes per student, so no shared cache may keep it.
    return StreamingResponse(chunks, media_type="video/mp2t",
                             headers={"Cache-Control": "private", "Content-Length": str(size)})


@router.get("/videos/{video_id}/my-code")
async def my_code(video_id: str, user: CurrentUser, db: DB):
    """Demo only: lets the HUD show which variant each segment is. Off unless DEMO_HUD=true."""
    if not DEMO_HUD:
        raise HTTPException(404, "Not found")
    _, code = await get_access(db, user, video_id)
    return {"code": code}
