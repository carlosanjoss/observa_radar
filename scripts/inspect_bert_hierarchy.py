from app.datasets.adapter import source_engine
from sqlalchemy import inspect,text
engine=source_engine();i=inspect(engine)
for t in ['analise_bert_fonte','analise_bert_full','posts','comments']:
    print('INDEXES',t,[(x['name'],x['column_names'],x['unique']) for x in i.get_indexes(t,'public')])
queries={
 'source_kinds':'SELECT kind,platform,count(*) FROM public.analise_bert_fonte GROUP BY 1,2 ORDER BY 1,2',
 'classification_counts':'SELECT count(*) AS rows,count(DISTINCT original_id) AS documents FROM public.analise_bert_full',
 'hierarchy_coverage':'''SELECT count(*) FILTER (WHERE parent_id IS NOT NULL) AS parent_ids,count(*) FILTER (WHERE parent_external_id IS NOT NULL) AS parent_external_ids,count(*) FILTER (WHERE root_post_id IS NOT NULL) AS root_ids,count(*) FILTER (WHERE author IS NOT NULL AND author<>'') AS authors FROM public.analise_bert_full''',
 'parent_consistency':'''WITH s AS (SELECT original_id,parent_id,parent_external_id,platform FROM public.analise_bert_full WHERE parent_id IS NOT NULL ORDER BY bert_row_id LIMIT 10000) SELECT count(*) AS selected,count(p.id) AS source_parent_found,count(*) FILTER (WHERE p.external_id=s.parent_external_id AND p.platform=s.platform) AS external_match FROM s LEFT JOIN public.analise_bert_fonte p ON p.id=s.parent_id''',
 'source_to_native':'''WITH s AS (SELECT kind,source_id,platform,external_id FROM public.analise_bert_fonte ORDER BY id LIMIT 10000) SELECT s.kind,count(*) AS total,count(*) FILTER (WHERE COALESCE(p.external_id,c.external_id)=s.external_id AND COALESCE(p.platform,c.platform)=s.platform) AS native_match FROM s LEFT JOIN public.posts p ON s.kind='post' AND p.id=s.source_id LEFT JOIN public.comments c ON s.kind='comment' AND c.id=s.source_id GROUP BY s.kind'''
}
for name,sql in queries.items():
    try:
        with engine.connect() as c:print(name,[dict(r) for r in c.execute(text(sql)).mappings()])
    except Exception as e:print(name,type(e).__name__)
