"""Record institutional authorizations without inventing prior approvals."""
from alembic import op
import sqlalchemy as sa
revision='0003'
down_revision='0002'
branch_labels=None
depends_on=None

def upgrade():
    from app.models.entities import AccessAuthorization,AccessPolicy
    AccessAuthorization.__table__.create(op.get_bind(),checkfirst=True)
    AccessPolicy.__table__.create(op.get_bind(),checkfirst=True)

def downgrade():
    raise RuntimeError('Destructive downgrade disabled: preserve institutional audit records.')
