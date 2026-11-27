from app.datasets.adapter import source_engine
from sqlalchemy import text
with source_engine().connect() as c:
    print('RUNS', [dict(r) for r in c.execute(text('SELECT run_id,layer_name,status,nli_model_name,total_selected,processed_count FROM public.radar_nli_runs ORDER BY run_id')).mappings()])
    for layer in (3,4):
        table=f'public.radar_nli_layer{layer}_results'
        print('LAYER',layer,'COUNTS',[dict(r) for r in c.execute(text(f'SELECT run_id, content_kind, count(*) AS total FROM {table} GROUP BY 1,2')).mappings()])
        print('VALUES',[dict(r) for r in c.execute(text(f'SELECT primary_dimension, count(*) AS total FROM {table} GROUP BY 1')).mappings()])
        if layer==3: print('TOXICITY',[dict(r) for r in c.execute(text(f'SELECT toxicity_label, count(*) AS total FROM {table} GROUP BY 1')).mappings()])
        print('DUPLICATES',c.execute(text(f'SELECT count(*) FROM (SELECT run_id,platform,content_kind,external_id FROM {table} GROUP BY 1,2,3,4 HAVING count(*)>1) x')).scalar())
