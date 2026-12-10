"""Migrate a disposable app database, then remove only that database."""
import os,subprocess,uuid,json
from sqlalchemy import create_engine,text,inspect
from app.core.config import settings
from sqlalchemy.engine import make_url
from alembic.config import Config
from alembic.script import ScriptDirectory

if __name__=='__main__':
    head = ScriptDirectory.from_config(Config('alembic.ini')).get_current_head()
    name='radar_migration_'+uuid.uuid4().hex
    url=make_url(settings.app_database_url);admin=create_engine(url,isolation_level='AUTOCOMMIT')
    with admin.connect() as c:
        c.execute(text('CREATE DATABASE '+name))
        try:
            process=subprocess.run(['alembic','upgrade','head'],env={**os.environ,'APP_DATABASE_URL':url.set(database=name).render_as_string(hide_password=False)},capture_output=True,text=True)
            assert process.returncode==0,'Fresh migration failed'
            temporary=create_engine(url.set(database=name))
            with temporary.connect() as check:
                assert check.scalar(text('SELECT version_num FROM radar_app.alembic_version'))==head
                assert inspect(check).has_table('concordance_occurrences', schema='radar_app')
                assert 'tags' in {v['name'] for v in inspect(check).get_columns('chart_annotations',schema='radar_app')}
            temporary.dispose()
            print(json.dumps({'fresh_migration':head,'passed':True}))
        finally:c.execute(text('DROP DATABASE '+name+' WITH (FORCE)'))
