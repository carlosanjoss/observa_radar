"""Read authorized pipeline settings without printing secrets or changing source data."""
from pathlib import Path
from dotenv import dotenv_values
from sqlalchemy.engine import make_url
import psycopg
root=Path.cwd()
source=root.parent/'Trabalho Radar Ódio'/'social_data_pipeline'/'.env'
config=dotenv_values(source)
raw=config.get('POSTGRES_URI')
if not raw: raise SystemExit('POSTGRES_URI is missing in the pipeline configuration.')
url=make_url(raw).set(drivername='postgresql')
try:
    with psycopg.connect(url.render_as_string(hide_password=False),connect_timeout=8,options='-c default_transaction_read_only=on -c statement_timeout=30000') as connection:
        with connection.cursor() as cur:
            cur.execute('SHOW transaction_read_only')
            print('Scientific connection read-only:',cur.fetchone()[0])
            cur.execute('SELECT rolsuper FROM pg_roles WHERE rolname=current_user')
            print('Source credential is superuser:',cur.fetchone()[0])
            cur.execute("SELECT table_schema,table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1,2")
            tables=cur.fetchall()
            print('Discovered relations:',len(tables))
            for schema,table in tables: print(schema+'.'+table)
            cur.execute("SELECT table_schema,table_name,column_name,data_type FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_schema,table_name,ordinal_position")
            columns=cur.fetchall()
    docker_url=url.set(host='host.docker.internal') if url.host in ('localhost','127.0.0.1','::1') else url
    target=root/'.env'
    lines=target.read_text(encoding='utf-8').splitlines()
    lines=[('SOURCE_DATABASE_URL='+docker_url.render_as_string(hide_password=False)) if line.startswith('SOURCE_DATABASE_URL=') else line for line in lines]
    target.write_text('\n'.join(lines)+'\n',encoding='utf-8')
    import json
    (root/'docs'/'source-schema.json').write_text(json.dumps([dict(zip(['schema','table','column','type'],r)) for r in columns],ensure_ascii=False,indent=2),encoding='utf-8')
    print('Source configuration saved locally. Schema metadata saved; source untouched.')
except Exception as exc:
    print('Source connection unavailable:',type(exc).__name__)
    raise SystemExit(1)
