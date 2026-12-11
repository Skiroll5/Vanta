"""Leak investigations: one row per leaked recording a teacher submits."""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0004"
down_revision = "0003"

case_status = pg.ENUM("queued", "processing", "done", "failed", name="case_status", create_type=False)


def upgrade():
    case_status.create(op.get_bind())
    op.create_table(
        "cases",
        sa.Column("id", pg.UUID, server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("course_id", pg.UUID, nullable=False),
        sa.Column("created_by", pg.UUID, nullable=False),
        sa.Column("leak_key", sa.Text, nullable=False),
        sa.Column("status", case_status, server_default="queued", nullable=False),
        sa.Column("progress_stage", sa.Text),
        sa.Column("progress_done", sa.Integer),
        sa.Column("progress_total", sa.Integer),
        sa.Column("verdict", pg.JSONB),
        sa.Column("error", sa.Text),
        sa.Column("created_at", sa.TIMESTAMP, server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["course_id"], ["courses.id"], ondelete="cascade"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
    )


def downgrade():
    op.drop_table("cases")
    case_status.drop(op.get_bind())
