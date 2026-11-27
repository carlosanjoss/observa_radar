from alembic import context
from app.db.session import engine, Base
from app.models import entities

with engine.connect() as connection:
    if connection.dialect.name == 'postgresql':
        connection.exec_driver_sql('CREATE SCHEMA IF NOT EXISTS radar_app')
        connection.commit()
    context.configure(connection=connection,target_metadata=Base.metadata,include_schemas=True,version_table_schema='radar_app' if connection.dialect.name=='postgresql' else None)
    with context.begin_transaction(): context.run_migrations()
