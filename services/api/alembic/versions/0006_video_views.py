"""Who streamed which video (the leak roster) and which video a case is about."""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade():
    op.create_table(
        "video_views",
        sa.Column("video_id", pg.UUID, nullable=False),
        sa.Column("user_id", pg.UUID, nullable=False),
        sa.Column("first_seen", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("video_id", "user_id"),
        sa.ForeignKeyConstraint(["video_id"], ["videos.id"], ondelete="cascade"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="cascade"),
    )
    # nullable: cases opened before this migration have no video
    op.add_column("cases", sa.Column("video_id", pg.UUID, sa.ForeignKey("videos.id")))


def downgrade():
    op.drop_column("cases", "video_id")
    op.drop_table("video_views")
