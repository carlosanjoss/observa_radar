"""Research tags and run telemetry (application database only)."""
from alembic import op
import sqlalchemy as sa
revision='0005'
down_revision='0004'
branch_labels=None
depends_on=None
def upgrade():
    for table, column in [('research_projects',sa.Column('tags',sa.JSON(),nullable=False,server_default='[]')),('chart_annotations',sa.Column('tags',sa.JSON(),nullable=False,server_default='[]')),('chart_annotations',sa.Column('updated_at',sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now()))]:
        existing={c['name'] for c in sa.inspect(op.get_bind()).get_columns(table,schema='radar_app')}
        if column.name not in existing:
            op.add_column(table,column,schema='radar_app')
    from app.models.entities import RunTelemetry
    RunTelemetry.__table__.create(op.get_bind(),checkfirst=True)
def downgrade():raise RuntimeError('Use a verified application backup to roll back this migration.')
