import os
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import insert, select

from auth import CurrentUser, current_user, require_role
from bus import publish
from codebook import code_for
from db import DB
from models import Case, Enrollment, StaffCode, User, camel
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

    # The roster is everyone with a code in this course: enrolled students and staff who streamed it.
    # Only the API can build it (it holds the watermark seed), so it travels in the message and the
    # worker never needs the seed.
    students = select(User.id, User.email, User.role, Enrollment.code_index) \
        .join(User, Enrollment.student_id == User.id).where(Enrollment.course_id == course.id)
    staff = select(User.id, User.email, User.role, StaffCode.code_index) \
        .join(User, StaffCode.user_id == User.id).where(StaffCode.course_id == course.id)
    rows = [*await db.execute(students), *await db.execute(staff)]
    if not rows:  # checked before saving anything: with nobody to compare, the case can't name anyone
        raise HTTPException(400, "Nobody in this course has a code yet, so a leak can't be traced")
    # The verdict names people by "email", so the role goes into that text: "a@b.c (teacher)".
    roster = [{"user_id": str(r.id), "email": f"{r.email} ({r.role})",
               "code": code_for(course.id, r.code_index)} for r in rows]

    case_id = uuid.uuid4()
    leak_key = await save_leak(case_id, file.file, os.path.splitext(file.filename or "")[1])
    case = await db.scalar(
        insert(Case).values(id=case_id, course_id=course.id, created_by=user["id"], leak_key=leak_key)
        .returning(Case)
    )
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
