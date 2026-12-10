"""Baseline: the schema as it was when the API moved from Express (Drizzle) to FastAPI.

An existing database already has these tables, so there it is only marked with
`alembic stamp head`; a fresh database gets them from `alembic upgrade head`.
"""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0001"
down_revision = None

NOW = sa.text("now()")
UUID_DEFAULT = sa.text("gen_random_uuid()")

role = pg.ENUM("admin", "teacher", "student", name="role", create_type=False)
video_status = pg.ENUM("uploaded", "processing", "ready", "failed", name="video_status", create_type=False)


def upgrade():
    role.create(op.get_bind())
    video_status.create(op.get_bind())

    op.create_table(
        "users",
        sa.Column("id", pg.UUID, server_default=UUID_DEFAULT, nullable=False),
        sa.Column("email", sa.Text, nullable=False),
        sa.Column("password_hash", sa.Text, nullable=False),
        sa.Column("role", role, server_default="student", nullable=False),
        sa.Column("created_at", sa.TIMESTAMP, server_default=NOW, nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email", name="users_email_unique"),
    )
    op.create_table(
        "courses",
        sa.Column("id", pg.UUID, server_default=UUID_DEFAULT, nullable=False),
        sa.Column("title", sa.Text, nullable=False),
        sa.Column("description", sa.Text, server_default="", nullable=False),
        sa.Column("teacher_id", pg.UUID, nullable=False),
        sa.Column("created_at", sa.TIMESTAMP, server_default=NOW, nullable=False),
        sa.Column("invite_code", sa.Text, nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("invite_code", name="courses_invite_code_unique"),
        sa.ForeignKeyConstraint(["teacher_id"], ["users.id"], name="courses_teacher_id_users_id_fk",
                                ondelete="RESTRICT"),
    )
    op.create_table(
        "enrollments",
        sa.Column("id", pg.UUID, server_default=UUID_DEFAULT, nullable=False),
        sa.Column("course_id", pg.UUID, nullable=False),
        sa.Column("student_id", pg.UUID, nullable=False),
        sa.Column("enrolled_at", sa.TIMESTAMP, server_default=NOW, nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("course_id", "student_id", name="enrollments_course_id_student_id_unique"),
        sa.ForeignKeyConstraint(["course_id"], ["courses.id"], name="enrollments_course_id_courses_id_fk",
                                ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["student_id"], ["users.id"], name="enrollments_student_id_users_id_fk",
                                ondelete="CASCADE"),
    )
    op.create_table(
        "videos",
        sa.Column("id", pg.UUID, server_default=UUID_DEFAULT, nullable=False),
        sa.Column("course_id", pg.UUID, nullable=False),
        sa.Column("title", sa.Text, nullable=False),
        sa.Column("status", video_status, server_default="uploaded", nullable=False),
        sa.Column("raw_key", sa.Text, nullable=False),
        sa.Column("progress_stage", sa.Text),
        sa.Column("progress_done", sa.Integer),
        sa.Column("progress_total", sa.Integer),
        sa.Column("segments", pg.JSONB),
        sa.Column("report", pg.JSONB),
        sa.Column("error", sa.Text),
        sa.Column("created_at", sa.TIMESTAMP, server_default=NOW, nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["course_id"], ["courses.id"], name="videos_course_id_courses_id_fk",
                                ondelete="CASCADE"),
    )


def downgrade():
    for table in ("videos", "enrollments", "courses", "users"):
        op.drop_table(table)
    video_status.drop(op.get_bind())
    role.drop(op.get_bind())
