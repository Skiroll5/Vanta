from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import delete, func, insert, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from auth import CurrentUser, current_user, require_role
from codebook import CODES_PER_COURSE
from db import DB
from invite_code import generate_invite_code, normalize_invite_code
from logs import audit
from models import Case, Course, Enrollment, User, Video, camel
from schemas import CreateCourseBody, JoinBody, StudentBody, UpdateCourseBody
from storage import delete_in_background, video_prefixes

# Every course route needs a signed-in user.
router = APIRouter(dependencies=[Depends(current_user)])

NOT_FOUND = HTTPException(404, "Course not found")
TEACHERS_AND_ADMINS = require_role("admin", "teacher")

# What a course looks like in the API (the invite code is added only for managers).
# The counts are subqueries: "ready" lectures only, and active (not removed) students only. They use
# aliases so they are not mixed up with the Enrollment the student's course list joins.
Lecture, Member, Person = aliased(Video), aliased(Enrollment), aliased(User)
# Enrollments also hold the watermark codes of staff who streamed the course; these are the students.
STUDENT_IDS = select(Person.id).where(Person.role == "student")
COURSE = (
    Course.id, Course.title, Course.description, Course.teacher_id,
    User.name.label("teacher_name"), User.email.label("teacher_email"), Course.created_at,
    select(func.count()).where(Lecture.course_id == Course.id, Lecture.status == "ready")
    .scalar_subquery().label("lecture_count"),
    select(func.count()).where(Member.course_id == Course.id, Member.removed_at.is_(None),
                               Member.user_id.in_(STUDENT_IDS))
    .scalar_subquery().label("student_count"),
)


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
    """True for an active enrollment (a removed student keeps their row for the leak roster, not access)."""
    row = await db.scalar(
        select(Enrollment.id).where(
            Enrollment.course_id == course_id, Enrollment.user_id == student_id,
            Enrollment.removed_at.is_(None),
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
    if index is None:  # a warning: nobody else can join until a new course is made
        audit.warning("course full", extra={"course_id": course_id, "codes": CODES_PER_COURSE})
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
        query = query.where(Enrollment.user_id == user["id"], Enrollment.removed_at.is_(None))
    rows = await db.execute(query.order_by(Course.created_at.desc()))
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
    audit.info("course created",
               extra={"user_id": user["id"], "course_id": course.id, "teacher_id": owner_id})
    return {"course": camel({c.name: getattr(course, c.name) for c in Course.__table__.columns})}


async def enroll(db: AsyncSession, course_id: UUID, student_id: UUID, by: UUID):
    """Gives the student access: a new enrollment, or a removed one switched back on. `by` did it."""
    row = await db.scalar(select(Enrollment).where(
        Enrollment.course_id == course_id, Enrollment.user_id == student_id))
    if row:
        how, index = ("returned" if row.removed_at else "already enrolled"), row.code_index
        row.removed_at = None
    else:
        how, index = "new", await take_code_index(db, course_id)
        await db.execute(
            pg_insert(Enrollment).values(course_id=course_id, user_id=student_id, code_index=index)
            .on_conflict_do_nothing())
    await db.commit()
    # the code index says which watermark code is this student's in the course
    audit.info("enrolled", extra={"user_id": by, "student_id": student_id, "course_id": course_id,
                                  "how": how, "code_index": index})


@router.post("/join", dependencies=[require_role("student")])
async def join_course(body: JoinBody, user: CurrentUser, db: DB):
    """A student joins a course by entering its invitation code."""
    code = normalize_invite_code(body.code)
    course = (await db.execute(
        select(Course.id, Course.title).where(Course.invite_code == code)
    )).one_or_none()
    if not course:  # a warning: many in a row means someone is guessing codes
        audit.warning("invalid invitation code", extra={"user_id": user["id"]})
        raise HTTPException(404, "Invalid invitation code")

    # Joining twice is not an error, and neither is coming back after a removal:
    # the student keeps the code_index they already have.
    await enroll(db, course.id, user["id"], by=user["id"])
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


@router.patch("/{id}", dependencies=[TEACHERS_AND_ADMINS])
async def update_course(id: str, body: UpdateCourseBody, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    # only the fields that were sent change
    changes = {k: getattr(body, k) for k in body.model_fields_set if getattr(body, k) is not None}
    if "teacher_id" in changes:
        if user["role"] != "admin":
            raise HTTPException(403, "Forbidden")
        teacher = select(User.id).where(User.id == changes["teacher_id"], User.role == "teacher")
        if not await db.scalar(teacher):
            raise HTTPException(400, "teacherId must be a teacher")
    if changes:
        await db.execute(update(Course).where(Course.id == course.id).values(**changes))
        await db.commit()
        audit.info("course updated", extra={"user_id": user["id"], "course_id": course.id,
                                            "fields": sorted(changes),
                                            "teacher_id": changes.get("teacher_id", course.teacher_id)})
    return await get_course(id, user, db)


@router.delete("/{id}", status_code=204, dependencies=[TEACHERS_AND_ADMINS])
async def delete_course(id: str, user: CurrentUser, db: DB):
    """Deletes the course (videos, enrollments and cases cascade), then its files from the bucket."""
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    # the files are found through the rows, so list them before the rows are gone
    video_ids = list(await db.scalars(select(Video.id).where(Video.course_id == course.id)))
    leak_keys = list(await db.scalars(select(Case.leak_key).where(Case.course_id == course.id)))
    prefixes = [p for v in video_ids for p in video_prefixes(v)] + leak_keys
    await db.execute(delete(Course).where(Course.id == course.id))
    await db.commit()
    audit.info("course deleted", extra={"user_id": user["id"], "course_id": course.id,
                                        "videos": len(video_ids), "cases": len(leak_keys)})
    delete_in_background(prefixes)  # after the response: deleting many files can take a while
    return Response(status_code=204)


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
    audit.info("invitation code replaced", extra={"user_id": user["id"], "course_id": course.id})
    return {"inviteCode": code}


@router.get("/{id}/students", dependencies=[TEACHERS_AND_ADMINS])
async def list_students(id: str, user: CurrentUser, db: DB):
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    rows = await db.execute(
        select(User.id, User.name, User.email, Enrollment.enrolled_at)
        .select_from(Enrollment).join(User, Enrollment.user_id == User.id)
        .where(Enrollment.course_id == course.id, Enrollment.removed_at.is_(None), User.role == "student")
        .order_by(Enrollment.enrolled_at)
    )
    return {"students": [camel(r) for r in rows.mappings()]}


@router.post("/{id}/students", status_code=201, dependencies=[TEACHERS_AND_ADMINS])
async def add_student(id: str, body: StudentBody, user: CurrentUser, db: DB):
    """Staff enrol an existing student account by e-mail."""
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    student = (await db.execute(
        select(User.id, User.name, User.email).where(User.email == body.email, User.role == "student")
    )).one_or_none()
    if not student:
        raise HTTPException(404, "No student account with this email")
    await enroll(db, course.id, student.id, by=user["id"])
    enrolled_at = await db.scalar(select(Enrollment.enrolled_at).where(
        Enrollment.course_id == course.id, Enrollment.user_id == student.id))
    return {"student": camel({**student._mapping, "enrolled_at": enrolled_at})}


@router.delete("/{id}/enrollments/{student_id}", status_code=204, dependencies=[TEACHERS_AND_ADMINS])
async def remove_enrollment(id: str, student_id: str, user: CurrentUser, db: DB):
    """Soft removal: the row stays so the student's watermark code is still in the leak roster."""
    course = await find_manageable(db, id, user)
    if not course:
        raise NOT_FOUND
    student_uuid = to_uuid(student_id)
    if not student_uuid:
        raise HTTPException(400, "studentId must be a valid id")
    removed = await db.execute(
        update(Enrollment).where(Enrollment.course_id == course.id, Enrollment.user_id == student_uuid,
                                 Enrollment.removed_at.is_(None), Enrollment.user_id.in_(STUDENT_IDS))
        .values(removed_at=func.now())
    )
    await db.commit()
    if removed.rowcount:  # removing someone who is not enrolled changes nothing, so it is not logged
        audit.info("student removed", extra={"user_id": user["id"], "student_id": student_uuid,
                                             "course_id": course.id})
    return Response(status_code=204)
