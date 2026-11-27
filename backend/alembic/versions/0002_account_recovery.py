"""Account recovery and user timestamps, only in radar_app."""
from alembic import op
import sqlalchemy as sa
from app.models.entities import PasswordReset
revision='0002'
down_revision='0001'
branch_labels=None
depends_on=None
def upgrade():
    bind=op.get_bind()
    columns={c['name'] for c in sa.inspect(bind).get_columns('users',schema='radar_app')}
    if 'last_login_at' not in columns: op.add_column('users',sa.Column('last_login_at',sa.DateTime(timezone=True),nullable=True),schema='radar_app')
    if 'updated_at' not in columns: op.add_column('users',sa.Column('updated_at',sa.DateTime(timezone=True),server_default=sa.func.now(),nullable=False),schema='radar_app')
    PasswordReset.__table__.create(bind,checkfirst=True)
def downgrade(): raise RuntimeError('Destructive downgrade disabled.')
