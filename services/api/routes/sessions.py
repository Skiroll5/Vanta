"""On-screen viewer codes. Each time the player opens it asks for a random code and draws it into the
picture; the code is stored with who asked and for which lecture. A filmed copy shows the code, so staff
can look it up even when the invisible watermark did not survive the camera.

The code identifies nobody by itself: only staff of the course can turn it into a person."""
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert

from auth import CurrentUser, current_user, require_role
from db import DB
from invite_code import ALPHABET, normalize_invite_code
from logs import audit
from models import Course, User, Video, ViewingSession, camel
from routes.courses import can_manage, to_uuid
from routes.playback import get_access
from schemas import TamperBody

router = APIRouter(dependencies=[Depends(current_user)])

CODE_LENGTH = 7  # 31^7: about 27 billion codes, so guessing one that exists is hopeless
NO_SESSION = HTTPException(404, "No viewing session with this code")


def new_code() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))


@router.post("/videos/{video_id}/sessions", status_code=201)
async def start_session(video_id: str, user: CurrentUser, db: DB):
    """A new code for this viewer and lecture. Only someone who may watch it gets one (as for playback)."""
    await get_access(db, user, video_id)
    code = None
    while not code:  # a clash with an existing code is next to impossible; then simply draw again
        code = await db.scalar(
            pg_insert(ViewingSession).values(code=new_code(), user_id=user["id"], video_id=to_uuid(video_id))
            .on_conflict_do_nothing().returning(ViewingSession.code))
    await db.commit()
    audit.info("viewing session started", extra={"user_id": user["id"], "video_id": video_id, "code": code})
    return {"code": code}


@router.post("/viewing-sessions/{code}/tampering", status_code=204)
async def report_tampering(code: str, body: TamperBody, user: CurrentUser, db: DB):
    """The player saw its on-screen code hidden or covered. Only the session's own viewer can report it.

    This does not prove anything (the page could have been changed to stop reporting), but when it comes
    it is a strong hint, and it is kept with the session."""
    code = normalize_invite_code(code)
    video_id = await db.scalar(
        update(ViewingSession)
        .where(ViewingSession.code == code, ViewingSession.user_id == user["id"])
        .values(tampering=ViewingSession.tampering + 1).returning(ViewingSession.video_id))
    if not video_id:
        raise NO_SESSION
    await db.commit()
    audit.warning("possible tampering", extra={"user_id": user["id"], "video_id": video_id, "code": code,
                                               "reason": body.reason})
    return Response(status_code=204)


@router.get("/viewing-sessions/{code}", dependencies=[require_role("admin", "teacher")])
async def look_up(code: str, user: CurrentUser, db: DB):
    """Who a code seen in a leaked recording belongs to. Staff only, and only for their own courses."""
    code = normalize_invite_code(code)
    row = (await db.execute(
        select(ViewingSession, User.id.label("viewer_id"), User.name, User.email, User.role,
               Video.title.label("video_title"), Course.id.label("course_id"),
               Course.title.label("course_title"), Course.teacher_id)
        .join(User, User.id == ViewingSession.user_id).join(Video, Video.id == ViewingSession.video_id)
        .join(Course, Course.id == Video.course_id).where(ViewingSession.code == code)
    )).one_or_none()
    found = bool(row) and can_manage(user, row.teacher_id)
    # logged either way: many lookups that find nothing mean someone is guessing
    audit.info("viewing code looked up", extra={"user_id": user["id"], "code": code, "found": found,
                                                "viewer_id": row.viewer_id if found else None})
    if not found:
        raise NO_SESSION
    session = row.ViewingSession
    return {"session": camel({
        "code": session.code, "started_at": session.started_at, "tampering": session.tampering,
        "viewer": {"id": row.viewer_id, "name": row.name, "email": row.email, "role": row.role},
        "video": {"id": session.video_id, "title": row.video_title},
        "course": {"id": row.course_id, "title": row.course_title},
    })}
