from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from app.core.config import settings

class Base(DeclarativeBase):
    pass

engine = create_engine(settings.app_database_url.replace('postgresql://','postgresql+psycopg://',1), pool_pre_ping=True,
    **({'connect_args': {'check_same_thread': False}, 'execution_options': {'schema_translate_map': {'radar_app': None}}} if settings.app_database_url.startswith('sqlite') else {}))
SessionLocal = sessionmaker(engine, expire_on_commit=False)

def get_db():
    with SessionLocal() as session:
        yield session
