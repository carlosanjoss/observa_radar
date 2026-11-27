"""Provision a dedicated source reader and pin model settings without printing secrets.
Run from repository root while the existing backend is running.
"""
import json,subprocess,pathlib,urllib.request,re
root=pathlib.Path(__file__).resolve().parents[1]
env=root/'.env'
source_code='''
import json,secrets
from sqlalchemy import create_engine,text,select
from app.core.config import settings
from app.db.session import SessionLocal
from app.models.entities import DatasetRegistry
from sqlalchemy.engine import make_url
url=make_url(settings.source_database_url)
role='radar_research_reader'
if url.username==role:
 print(json.dumps({'url':settings.source_database_url,'changed':False}))
else:
 engine=create_engine(url)
 password=secrets.token_urlsafe(40)
 with SessionLocal() as db:
  datasets=db.scalars(select(DatasetRegistry).where(DatasetRegistry.is_active==True)).all()
  tables=set()
  for dataset in datasets:
   tables.add((dataset.source_schema,dataset.source_table))
   join=dataset.adapter_config.get('classification_join')
   if join:tables.add((join.get('schema') or dataset.source_schema,join['table']))
   network=dataset.adapter_config.get('network',{})
   if network.get('resolver')=='source_hierarchy':
    for key,default in [('posts_table','posts'),('comments_table','comments')]:tables.add((network.get('schema') or dataset.source_schema,network.get(key,default)))
 with engine.begin() as c:
  if c.scalar(text('SELECT 1 FROM pg_roles WHERE rolname=:role'),{'role':role}):raise RuntimeError('Reserved reader role already exists; do not rotate unrelated credentials.')
  quote=engine.dialect.identifier_preparer.quote
  c.exec_driver_sql('CREATE ROLE '+quote(role)+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '"+password+"'")
  c.exec_driver_sql('GRANT CONNECT ON DATABASE '+quote(url.database)+' TO '+quote(role))
  for schema,table in sorted(tables):
   c.exec_driver_sql('GRANT USAGE ON SCHEMA '+quote(schema)+' TO '+quote(role))
   c.exec_driver_sql('GRANT SELECT ON TABLE '+quote(schema)+'.'+quote(table)+' TO '+quote(role))
  c.exec_driver_sql('ALTER ROLE '+quote(role)+' SET default_transaction_read_only=on')
  c.exec_driver_sql('ALTER ROLE '+quote(role)+" SET statement_timeout='30000'")
 reader=url.set(username=role,password=password).render_as_string(hide_password=False)
 with create_engine(reader).connect() as c:
  assert c.scalar(text('SELECT rolsuper FROM pg_roles WHERE rolname=current_user')) is False
 print(json.dumps({'url':reader,'changed':True}))
'''
# No shell interpolation; subprocess receives code as a literal argument.
result=subprocess.run(['docker','compose','exec','-T','backend','python','-c',source_code],cwd=root,capture_output=True,text=True)
if result.returncode:raise SystemExit('Reader provisioning failed; sensitive output withheld. Existing application credentials unchanged.')
configured=json.loads(result.stdout)
content=env.read_text(encoding='utf8')
if configured['changed']:
    old=next((line for line in content.splitlines() if line.startswith('SOURCE_DATABASE_URL=')),None)
    backup=root/'.source-admin.env'
    if old and not backup.exists():backup.write_text(old+'\n',encoding='utf8');backup.chmod(0o600)
def set_value(key,value):
    global content
    line=key+'='+value
    content=re.sub(r'^'+re.escape(key)+r'=.*$',lambda _:line,content,flags=re.M) if re.search(r'^'+re.escape(key)+r'=',content,re.M) else content.rstrip()+'\n'+line+'\n'
set_value('SOURCE_DATABASE_URL',configured['url'])
# Persist the validated account change before optional remote discovery.
env.write_text(content,encoding='utf8')
model='sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'
with urllib.request.urlopen('https://huggingface.co/api/models/'+model,timeout=30) as response:revision=json.load(response)['sha']
if not re.fullmatch('[a-f0-9]{40}',revision):raise SystemExit('Invalid model revision; reader role saved, model not changed.')
set_value('BERTOPIC_EMBEDDING_MODEL',model);set_value('BERTOPIC_EMBEDDING_REVISION',revision);set_value('INSTALL_NLP','true')
env.write_text(content,encoding='utf8')
(root/'docs'/'embedding-model.json').write_text(json.dumps({'model':model,'revision':revision,'selection':'Multilingual baseline chosen with user authorization; quality requires researcher validation.','source':'https://huggingface.co/'+model},indent=2)+'\n',encoding='utf8')
print('Dedicated reader configured; embedding model pinned; no credentials printed.')
