"""Each enrollment gets a watermark code_index, unique within its course."""
import sqlalchemy as sa

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.add_column("enrollments", sa.Column("code_index", sa.Integer))
    # existing students: 0, 1, 2, ... per course, in the order they joined
    op.execute("""
        UPDATE enrollments e SET code_index = r.n FROM (
            SELECT id, row_number() OVER (PARTITION BY course_id ORDER BY enrolled_at, id) - 1 AS n
            FROM enrollments) r WHERE e.id = r.id
    """)
    op.alter_column("enrollments", "code_index", nullable=False)
    op.create_unique_constraint("enrollments_course_id_code_index_unique", "enrollments",
                                ["course_id", "code_index"])


def downgrade():
    op.drop_constraint("enrollments_course_id_code_index_unique", "enrollments")
    op.drop_column("enrollments", "code_index")
