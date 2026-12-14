"""Correct the electoral NLI mapping without changing historical runs."""
from alembic import op
import sqlalchemy as sa

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade():
    db = op.get_bind()
    registry = sa.table('dataset_registry', sa.column('id'), sa.column('source_schema'),
                        sa.column('source_table'), sa.column('adapter_config', sa.JSON),
                        schema='radar_app')
    query = sa.select(registry.c.id, registry.c.adapter_config).where(
        registry.c.source_schema == 'public',
        registry.c.source_table == 'periodo_eleicoes_1_turno_bert').with_for_update()
    for identifier, config in db.execute(query):
        changed = False
        for join in [config.get('classification_join'), *(config.get('classification_joins') or [])]:
            if (join and join.get('schema', 'public') == 'public'
                    and join.get('table') == 'periodo_eleicoes_1_turno_nli'
                    and join.get('source_key') == join.get('target_key') == 'source_id'):
                join['source_key'] = 'original_id'
                changed = True
        if changed:
            db.execute(registry.update().where(registry.c.id == identifier).values(adapter_config=config))


def downgrade():
    # Older application versions also support the correct mapping.
    # Keep the data repair to avoid assigning labels to unrelated documents.
    pass
