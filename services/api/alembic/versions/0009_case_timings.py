"""When a case finished (done or failed) and how long each analysis stage took."""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision = "0009"
down_revision = "0008"


def upgrade():
    op.add_column("cases", sa.Column("finished_at", sa.TIMESTAMP))  # same type as created_at
    op.add_column("cases", sa.Column("timings", pg.JSONB))


def downgrade():
    op.drop_column("cases", "timings")
    op.drop_column("cases", "finished_at")
