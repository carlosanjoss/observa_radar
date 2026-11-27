"""Snapshots and personal research workspace, exclusively in the app database."""
from alembic import op
revision='0004'
down_revision='0003'
branch_labels=None
depends_on=None
def upgrade():
    from app.models.entities import ResearchState,CorpusSnapshot,CorpusChunk,RunLifecycle,ResearchProject,ProjectAnalysis,ChartAnnotation
    for model in (ResearchState,CorpusSnapshot,CorpusChunk,RunLifecycle,ResearchProject,ProjectAnalysis,ChartAnnotation):
        model.__table__.create(op.get_bind(),checkfirst=True)
def downgrade():
    raise RuntimeError('Destructive downgrade disabled: snapshots and research notes must be preserved.')
