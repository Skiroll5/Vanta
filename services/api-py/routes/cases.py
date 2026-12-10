import os
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import insert, select

from auth import CurrentUser, current_user, require_role
from bus import publish
from codebook import STAFF_CODE, code_for
from db import DB
from models import Case, Enrollment, User, camel
from routes.courses import NOT_FOUND, find_manageable
from storage import save_leak

router = APIRouter(dependencies=[Depends(current_user), require_role("admin", "teacher")])

STAFF_LABEL = "course staff (teacher or admin)"  # the web page looks for this text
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

    case_id = uuid.uuid4()
    leak_key = await save_leak(case_id, file.file, os.path.splitext(file.filename or "")[1])
    case = await db.scalar(
        insert(Case).values(id=case_id, course_id=course.id, created_by=user["id"], leak_key=leak_key)
        .returning(Case)
    )

    # The roster is this course's students with their secret codes. Only the API can build it (it holds
    # the watermark seed), so it travels in the message and the worker never needs the seed.
    rows = await db.execute(
        select(User.id, User.email, Enrollment.code_index)
        .select_from(Enrollment).join(User, Enrollment.student_id == User.id)
        .where(Enrollment.course_id == course.id)
    )
    roster = [{"user_id": str(r.id), "email": r.email, "code": code_for(course.id, r.code_index)}
              for r in rows]
    # Staff streams carry STAFF_CODE (no student has it), so a staff leak is never pinned on a student.
    roster.append({"user_id": None, "email": STAFF_LABEL, "code": STAFF_CODE})
    await db.commit()
    job = {"case_id": str(case_id), "leak_key": leak_key, "roster": roster}
    await publish("commands", "forensic.case", job)
    return {"case": camel({name: getattr(case, name) for name in PUBLIC})}


@router.get("/{id}/cases")
async def list_cases(id: str, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    cases = await db.scalars(select(Case).where(Case.course_id == course.id).order_by(Case.created_at.desc()))
    return {"cases": [camel({name: getattr(c, name) for name in PUBLIC}) for c in cases]}
