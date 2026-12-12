"""Viewing sessions: the code the player shows on screen while someone watches, and whose it is."""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade():
    op.create_table(
        "viewing_sessions",
        sa.Column("code", sa.Text, primary_key=True),
        sa.Column("user_id", pg.UUID, sa.ForeignKey("users.id", ondelete="cascade"), nullable=False),
        sa.Column("video_id", pg.UUID, sa.ForeignKey("videos.id", ondelete="cascade"), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("tampering", sa.Integer, server_default="0", nullable=False),
    )


def downgrade():
    op.drop_table("viewing_sessions")
