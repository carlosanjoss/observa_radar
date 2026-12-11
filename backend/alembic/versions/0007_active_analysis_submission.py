"""Prevent identical active submissions for the same researcher."""
from alembic import op
import sqlalchemy as sa

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None

def upgrade():
    inspector = sa.inspect(op.get_bind())
    if 'submission_key' not in {c['name'] for c in inspector.get_columns('analysis_runs', schema='radar_app')}:
        op.add_column('analysis_runs', sa.Column('submission_key', sa.String(64)), schema='radar_app')
    if 'uq_active_analysis_submission' not in {i['name'] for i in inspector.get_indexes('analysis_runs', schema='radar_app')}:
        op.create_index('uq_active_analysis_submission', 'analysis_runs', ['user_id', 'submission_key'],
                        unique=True, schema='radar_app', postgresql_where=sa.text("status IN ('queued', 'running')"))

def downgrade():
    op.drop_index('uq_active_analysis_submission', table_name='analysis_runs', schema='radar_app')
    op.drop_column('analysis_runs', 'submission_key', schema='radar_app')
