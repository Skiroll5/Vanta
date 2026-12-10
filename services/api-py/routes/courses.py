from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import delete, insert, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from auth import CurrentUser, current_user, require_role
from codebook import CODES_PER_COURSE
from db import DB
from invite_code import generate_invite_code, normalize_invite_code
from models import Course, Enrollment, User, camel
from schemas import CreateCourseBody, JoinBody

# Every course route needs a signed-in user.
router = APIRouter(dependencies=[Depends(current_user)])

NOT_FOUND = HTTPException(404, "Course not found")
TEACHERS_AND_ADMINS = require_role("admin", "teacher")

# What a course looks like in the API (the invite code is added only for managers).
COURSE = (Course.id, Course.title, Course.description, Course.teacher_id,
          User.email.label("teacher_email"), Course.created_at)


def to_uuid(value: str) -> UUID | None:
    """The UUID, or None if the text is not one (the path is untrusted input)."""
    try:
        uuid = UUID(value)
    except ValueError:
        return None
    return uuid if str(uuid) == value.lower() else None


def can_manage(user: dict, teacher_id: UUID) -> bool:
    """Admins manage every course; a teacher manages the courses they own."""
    return user["role"] == "admin" or (user["role"] == "teacher" and teacher_id == user["id"])


async def is_enrolled(db: AsyncSession, course_id: UUID, student_id: UUID) -> bool:
    row = await db.scalar(
        select(Enrollment.id).where(
            Enrollment.course_id == course_id, Enrollment.student_id == student_id
        )
    )
    return row is not None


async def take_code_index(db: AsyncSession, course_id: UUID) -> int:
    """The next free code_index of the course, or 400 if all are taken. One UPDATE takes it, so two
    simultaneous requests can't get the same one, and the counter only goes up: an index is never reused."""
    index = await db.scalar(
        update(Course).where(Course.id == course_id, Course.next_code_index < CODES_PER_COURSE)
        .values(next_code_index=Course.next_code_index + 1)
        .returning(Course.next_code_index - 1)
    )
    if index is None:
        raise HTTPException(400, "This course is full")
    return index


async def find_manageable(db: AsyncSession, id: str, user: dict):
    """The course (id, teacher_id), if it exists and this user may manage it."""
    course_id = to_uuid(id)
    if not course_id:
        return None
    course = (await db.execute(
        select(Course.id, Course.teacher_id).where(Course.id == course_id)
    )).one_or_none()
    return course if course and can_manage(user, course.teacher_id) else None


@router.get("")
async def list_courses(user: CurrentUser, db: DB):
    query = select(*COURSE).select_from(Course).join(User, Course.teacher_id == User.id)
    if user["role"] == "teacher":
        query = query.where(Course.teacher_id == user["id"])
    elif user["role"] == "student":  # a student sees only the courses they joined
        query = query.join(Enrollment, Enrollment.course_id == Course.id)
        query = query.where(Enrollment.student_id == user["id"])
    rows = await db.execute(query)
    return {"courses": [camel(r) for r in rows.mappings()]}


@router.post("", status_code=201, dependencies=[TEACHERS_AND_ADMINS])
async def create_course(body: CreateCourseBody, user: CurrentUser, db: DB):
    owner_id = user["id"]
    if user["role"] == "admin":  # an admin creates the course on behalf of a teacher
        if not body.teacher_id:
            raise HTTPException(400, "teacherId is required")
        owner_id = await db.scalar(
            select(User.id).where(User.id == body.teacher_id, User.role == "teacher")
        )
        if not owner_id:
            raise HTTPException(400, "teacherId must be a teacher")

    course = await db.scalar(
        insert(Course)
        .values(title=body.title, description=body.description, teacher_id=owner_id,
                invite_code=generate_invite_code())
        .returning(Course)
    )
    await db.commit()
    return {"course": camel({c.name: getattr(course, c.name) for c in Course.__table__.columns})}


@router.post("/join", dependencies=[require_role("student")])
async def join_course(body: JoinBody, user: CurrentUser, db: DB):
    """A student joins a course by entering its invitation code."""
    code = normalize_invite_code(body.code)
    course = (await db.execute(
        select(Course.id, Course.title).where(Course.invite_code == code)
    )).one_or_none()
    if not course:
        raise HTTPException(404, "Invalid invitation code")

    # Joining twice is not an error: the student keeps the code_index they already have.
    if not await is_enrolled(db, course.id, user["id"]):
        index = await take_code_index(db, course.id)
        await db.execute(
            pg_insert(Enrollment).values(course_id=course.id, student_id=user["id"], code_index=index)
            .on_conflict_do_nothing()
        )
        await db.commit()
    return {"course": {"id": course.id, "title": course.title}}


@router.get("/{id}")
async def get_course(id: str, user: CurrentUser, db: DB):
    course_id = to_uuid(id)
    if not course_id:
        raise NOT_FOUND
    row = (await db.execute(
        select(*COURSE, Course.invite_code)
        .select_from(Course).join(User, Course.teacher_id == User.id)
        .where(Course.id == course_id)
    )).mappings().one_or_none()

    # 404, not 403, so outsiders cannot tell which course ids exist.
    manager = bool(row) and can_manage(user, row["teacher_id"])
    allowed = manager or (user["role"] == "student" and await is_enrolled(db, course_id, user["id"]))
    if not row or not allowed:
        raise NOT_FOUND

    course = camel(row)
    if not manager:  # only the owner or an admin may see the invitation code
        del course["inviteCode"]
    return {"course": course}


@router.post("/{id}/invite-code", dependencies=[TEACHERS_AND_ADMINS])
async def regenerate_invite_code(id: str, user: CurrentUser, db: DB):
    """Replaces the invitation code. The old one stops working immediately."""
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    code = await db.scalar(
        update(Course).where(Course.id == course.id)
        .values(invite_code=generate_invite_code()).returning(Course.invite_code)
    )
    await db.commit()
    return {"inviteCode": code}


@router.get("/{id}/students", dependencies=[TEACHERS_AND_ADMINS])
async def list_students(id: str, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    rows = await db.execute(
        select(User.id, User.email, Enrollment.enrolled_at)
        .select_from(Enrollment).join(User, Enrollment.student_id == User.id)
        .where(Enrollment.course_id == course.id)
    )
    return {"students": [camel(r) for r in rows.mappings()]}


@router.delete("/{id}/enrollments/{student_id}", status_code=204, dependencies=[TEACHERS_AND_ADMINS])
async def remove_enrollment(id: str, student_id: str, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    student_uuid = to_uuid(student_id)
    if not student_uuid:
        raise HTTPException(400, "studentId must be a valid id")
    await db.execute(
        delete(Enrollment).where(Enrollment.course_id == course.id, Enrollment.student_id == student_uuid)
    )
    await db.commit()
    return Response(status_code=204)
