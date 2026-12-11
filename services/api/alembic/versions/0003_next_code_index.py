"""Courses count the code_index values handed out, so an index is never given out twice."""
import sqlalchemy as sa

from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade():
    op.add_column("courses", sa.Column("next_code_index", sa.Integer, server_default="0", nullable=False))
    op.execute("""
        UPDATE courses c SET next_code_index = 1 + (
            SELECT max(code_index) FROM enrollments e WHERE e.course_id = c.id)
        WHERE EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id)
    """)


def downgrade():
    op.drop_column("courses", "next_code_index")
