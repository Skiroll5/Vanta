"""The tables, mapped to the schema created by the Alembic migrations in alembic/versions/."""
import re
import uuid
from datetime import datetime, timezone

from sqlalchemy import Enum, ForeignKey, Integer, Text, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

ROLES = ("admin", "teacher", "student")
VIDEO_STATUSES = ("uploaded", "processing", "ready", "failed")
CASE_STATUSES = ("queued", "processing", "done", "failed")


class Base(DeclarativeBase):
    pass


def id_column():
    return mapped_column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))


def created_column(name="created_at"):
    return mapped_column(name, server_default=func.now())


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = id_column()
    name: Mapped[str] = mapped_column(Text, server_default="")
    email: Mapped[str] = mapped_column(Text, unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(
        Enum(*ROLES, name="role", create_type=False), server_default="student"
    )
    created_at: Mapped[datetime] = created_column()


class Course(Base):
    __tablename__ = "courses"
    id: Mapped[uuid.UUID] = id_column()
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text, server_default="")
    teacher_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="restrict"))
    created_at: Mapped[datetime] = created_column()
    invite_code: Mapped[str] = mapped_column(Text, unique=True)
    next_code_index: Mapped[int] = mapped_column(Integer, server_default="0")  # next free watermark code


class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (
        UniqueConstraint("course_id", "student_id"),
        UniqueConstraint("course_id", "code_index"),
    )
    id: Mapped[uuid.UUID] = id_column()
    course_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("courses.id", ondelete="cascade"))
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="cascade"))
    enrolled_at: Mapped[datetime] = created_column("enrolled_at")
    code_index: Mapped[int] = mapped_column(Integer)  # which watermark code (see codebook.py); never reused
    removed_at: Mapped[datetime | None]  # soft removal: no access, but the code stays in the leak roster


class StaffCode(Base):
    """A teacher's or admin's watermark code in a course, given when they first stream one of its videos."""
    __tablename__ = "staff_codes"
    __table_args__ = (UniqueConstraint("course_id", "code_index"),)
    course_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("courses.id", ondelete="cascade"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="cascade"), primary_key=True)
    code_index: Mapped[int] = mapped_column(Integer)  # from the same counter as enrollments.code_index


class Video(Base):
    __tablename__ = "videos"
    id: Mapped[uuid.UUID] = id_column()
    course_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("courses.id", ondelete="cascade"))
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text, server_default="")
    status: Mapped[str] = mapped_column(
        Enum(*VIDEO_STATUSES, name="video_status", create_type=False), server_default="uploaded"
    )
    raw_key: Mapped[str] = mapped_column(Text)
    progress_stage: Mapped[str | None] = mapped_column(Text)
    progress_done: Mapped[int | None] = mapped_column(Integer)
    progress_total: Mapped[int | None] = mapped_column(Integer)
    segments: Mapped[dict | None] = mapped_column(JSONB)
    report: Mapped[dict | None] = mapped_column(JSONB)
    error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = created_column()
    finished_at: Mapped[datetime | None] = mapped_column()  # ready or failed


class VideoView(Base):
    """A person who has streamed a video, and when they first did."""
    __tablename__ = "video_views"
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("videos.id", ondelete="cascade"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="cascade"), primary_key=True)
    first_seen: Mapped[datetime] = mapped_column(server_default=func.now())


class ViewingSession(Base):
    """One opening of the player: the random code it shows on screen, so a filmed copy names its viewer."""
    __tablename__ = "viewing_sessions"
    code: Mapped[str] = mapped_column(Text, primary_key=True)  # 7 characters, shown as K7Q-4MXP
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="cascade"))
    video_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("videos.id", ondelete="cascade"))
    started_at: Mapped[datetime] = mapped_column(server_default=func.now())
    tampering: Mapped[int] = mapped_column(Integer, server_default="0")  # times the player reported tampering


class Case(Base):
    __tablename__ = "cases"
    id: Mapped[uuid.UUID] = id_column()
    course_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("courses.id", ondelete="cascade"))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    leak_key: Mapped[str] = mapped_column(Text)
    filename: Mapped[str | None] = mapped_column(Text)  # the uploaded file's original name
    status: Mapped[str] = mapped_column(
        Enum(*CASE_STATUSES, name="case_status", create_type=False), server_default="queued"
    )
    progress_stage: Mapped[str | None] = mapped_column(Text)
    progress_done: Mapped[int | None] = mapped_column(Integer)
    progress_total: Mapped[int | None] = mapped_column(Integer)
    verdict: Mapped[dict | None] = mapped_column(JSONB)
    error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = created_column()
    finished_at: Mapped[datetime | None] = mapped_column()  # done or failed
    timings: Mapped[dict | None] = mapped_column(JSONB)  # seconds per analysis stage


def camel(row) -> dict:
    """A database row as the JSON the web app expects: camelCase keys, ISO dates ending in Z."""
    out = {}
    for key, value in row.items():
        if isinstance(value, datetime):
            if value.tzinfo:  # timestamptz columns (video_views.first_seen) come back with a zone
                value = value.astimezone(timezone.utc).replace(tzinfo=None)
            value = value.isoformat(timespec="milliseconds") + "Z"  # stored as UTC
        out[re.sub(r"_(\w)", lambda m: m[1].upper(), key)] = value
    return out

