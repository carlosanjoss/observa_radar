"""Read-only verification of the strict Camada 2 filter on the configured source."""
import json
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.entities import DatasetRegistry
from app.datasets.adapter import DatasetAdapter

with SessionLocal() as db:
    dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_table=='analise_bert_fonte',DatasetRegistry.is_active==True))
    assert dataset is not None
    adapter=DatasetAdapter(dataset)
    category=None;candidates=[]
    for choice in ('racism','sexism','aporophobia','political'):
        candidates=adapter.records({'layer2':[choice]},limit=50,fields=['id','layer2'])
        if candidates:category=choice;break
    assert category is not None,'No classified category among the configured source values'
    ids=[row['id'] for row in candidates]
    strict=adapter.records({'id':ids,'layer2':[category],'layer2_exclusive':True},limit=50,fields=['id','layer2'])
    expected={row['id'] for row in candidates if set(row.get('layer2') or []) <= {category}}
    assert {row['id'] for row in strict}==expected
    assert all(set(row.get('layer2') or [])<={category} for row in strict)
    print(json.dumps({'passed':True,'category':category,'sample':len(candidates),'strict':len(strict),'excluded_multilabel':len(candidates)-len(strict),'source_read_only':True}))
