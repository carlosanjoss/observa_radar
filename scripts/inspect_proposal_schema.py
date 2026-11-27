"""Read-only inspection of classification/collection contracts; no text or credentials."""
from app.datasets.adapter import source_engine
from sqlalchemy import inspect,text
engine=source_engine(); inspector=inspect(engine)
names=inspector.get_table_names('public')+inspector.get_view_names('public')
for name in names:
    if any(part in name.lower() for part in ['nli','camada','collect','coleta']) or name in ['analise_bert_full','analise_bert_fonte','posts','comments']:
        print('RELATION',name)
        print('COLUMNS',[(c['name'],str(c['type'])) for c in inspector.get_columns(name,'public')])
        print('FK',inspector.get_foreign_keys(name,'public'))
        if name in inspector.get_view_names('public'):print('VIEW',inspector.get_view_definition(name,'public'))
