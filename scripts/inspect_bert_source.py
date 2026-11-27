"""Read-only schema and hierarchy inspection; does not print document text or credentials."""
from app.datasets.adapter import source_engine
from sqlalchemy import inspect,text
engine=source_engine(); inspector=inspect(engine)
for name in ['analise_bert_fonte','analise_bert','analise_bert_full','posts','comments']:
    print('\nRELATION',name)
    for c in inspector.get_columns(name,'public'):print(c['name'],str(c['type']))
    print('PK',inspector.get_pk_constraint(name,'public'))
    print('FK',inspector.get_foreign_keys(name,'public'))
    if name in inspector.get_view_names('public'):print('VIEW SQL',inspector.get_view_definition(name,'public'))
with engine.connect() as c:
    print('Source count',c.execute(text('SELECT count(*) FROM public.analise_bert_fonte')).scalar())
