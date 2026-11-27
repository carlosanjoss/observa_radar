"""Read-only check of the supplied 2026 electoral date window."""
import json
from datetime import datetime
from sqlalchemy import select,func
from app.db.session import SessionLocal
from app.models.entities import DatasetRegistry
from app.datasets.adapter import DatasetAdapter

with SessionLocal() as db:
    dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_table=='analise_bert_fonte',DatasetRegistry.is_active==True))
    assert dataset is not None
    adapter=DatasetAdapter(dataset)
    periods=dataset.adapter_config['study_periods']
    period=next(item for item in periods if item['id']=='eleitoral_2026')
    assert (period['start_date'],period['end_date'])==('2026-09-30','2026-10-31')
    rows=adapter.records({'start_date':period['start_date'],'end_date':period['end_date']},limit=20,fields=['id','created_at'])
    assert all('2026-09-30'<=str(row['created_at'])[:10]<='2026-10-31' for row in rows)
    scored=adapter.records({'start_date':period['start_date'],'end_date':period['end_date'],'layer2':['political']},limit=20,fields=['id','hate_probability'])
    probabilities=[row['hate_probability'] for row in scored if row.get('hate_probability') is not None]
    assert probabilities and all(0<=float(value)<=1 for value in probabilities)
    column=adapter.columns['created_at']
    with adapter.engine.connect() as connection:
        total=connection.scalar(select(func.count()).select_from(adapter.table).where(column>=datetime(2026,9,30),column<datetime(2026,11,1)))
    print(json.dumps({'passed':True,'start':'2026-09-30','end_inclusive':'2026-10-31','source_documents_with_date':total,'sample_checked':len(rows),'model_probabilities_checked':len(probabilities),'source_read_only':True}))
