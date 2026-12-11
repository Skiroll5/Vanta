"""When a video finished processing (ready or failed), to show how long it took from upload."""
import sqlalchemy as sa

from alembic import op

revision = "0008"
down_revision = "0007"


def upgrade():
    op.add_column("videos", sa.Column("finished_at", sa.TIMESTAMP))  # same type as created_at


def downgrade():
    op.drop_column("videos", "finished_at")
