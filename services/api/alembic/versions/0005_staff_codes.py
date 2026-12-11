"""Teachers and admins get their own watermark code per course, so a staff leak names the person."""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade():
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


def downgrade():
    op.drop_table("staff_codes")
