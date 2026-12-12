"""Staff watermark codes move into enrollments: one table holds everyone's code in a course.

Schema only: existing staff codes are dropped, and staff get a new one the next time they stream.
"""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0011"
down_revision = "0010"


def upgrade():
    op.drop_table("staff_codes")
    op.alter_column("enrollments", "student_id", new_column_name="user_id")
    op.execute("ALTER TABLE enrollments RENAME CONSTRAINT enrollments_course_id_student_id_unique "
               "TO enrollments_course_id_user_id_unique")
    op.execute("ALTER TABLE enrollments RENAME CONSTRAINT enrollments_student_id_users_id_fk "
               "TO enrollments_user_id_users_id_fk")


def downgrade():
    op.execute("ALTER TABLE enrollments RENAME CONSTRAINT enrollments_user_id_users_id_fk "
               "TO enrollments_student_id_users_id_fk")
    op.execute("ALTER TABLE enrollments RENAME CONSTRAINT enrollments_course_id_user_id_unique "
               "TO enrollments_course_id_student_id_unique")
    op.alter_column("enrollments", "user_id", new_column_name="student_id")
    op.create_table(
        "staff_codes",
        sa.Column("course_id", pg.UUID, nullable=False),
        sa.Column("user_id", pg.UUID, nullable=False),
        sa.Column("code_index", sa.Integer, nullable=False),
        sa.PrimaryKeyConstraint("course_id", "user_id"),
        sa.UniqueConstraint("course_id", "code_index"),
        sa.ForeignKeyConstraint(["course_id"], ["courses.id"], ondelete="cascade"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="cascade"),
    )
