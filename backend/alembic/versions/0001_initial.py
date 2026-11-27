"""Application-owned objects only. Never reflects or alters scientific sources."""
from alembic import op
from app.db.session import Base
from app.models import entities

revision='0001'
down_revision=None
branch_labels=None
depends_on=None

def upgrade():
    Base.metadata.create_all(op.get_bind())

def downgrade():
    raise RuntimeError('Destructive downgrade disabled: retain scientific history.')
