"""Page and sort occurrences independently of the display limit."""
from alembic import op
from app.models.entities import ConcordanceOccurrence

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade():
    ConcordanceOccurrence.__table__.create(op.get_bind(), checkfirst=True)


def downgrade():
    raise RuntimeError('Use a verified application backup to roll back this migration.')
