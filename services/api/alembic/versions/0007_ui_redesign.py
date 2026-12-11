"""Names, lecture descriptions, soft-removed enrollments and the filename of a case."""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0007"
down_revision = "0006"


def upgrade():
    # add with a default, backfill from the e-mail ("ada@x.io" -> "Ada"), then require it
    op.add_column("users", sa.Column("name", sa.Text, server_default="", nullable=True))
    op.execute("UPDATE users SET name = initcap(split_part(email, '@', 1))")
    op.alter_column("users", "name", nullable=False)

    op.add_column("videos", sa.Column("description", sa.Text, server_default="", nullable=False))

    # a removed student keeps their row (and code_index), so a leak can still be traced to them
    op.add_column("enrollments", sa.Column("removed_at", sa.TIMESTAMP))

    op.add_column("cases", sa.Column("filename", sa.Text))
    op.drop_column("cases", "video_id")  # unused: the tag in the leak says which video it is


def downgrade():
    op.add_column("cases", sa.Column("video_id", pg.UUID, sa.ForeignKey("videos.id")))
    op.drop_column("cases", "filename")
    op.drop_column("enrollments", "removed_at")
    op.drop_column("videos", "description")
    op.drop_column("users", "name")
