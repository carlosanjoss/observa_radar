"""Independent consistency checks on the retained technical suite; no source queries."""
import json
from pathlib import Path
from app.db.session import SessionLocal
from app.models.entities import AnalysisRun
from app.analyses import snapshots
path=Path('/tmp/radar-evaluation-suite.json');report=json.loads(path.read_text())
checks=[]
with SessionLocal() as db:
    original=db.get(AnalysisRun,report['runs'][0]['id'])
    corpus=[r for batch in snapshots.batches(db,original.id) for r in batch]
    for entry in report['runs']:
        run=db.get(AnalysisRun,entry['id'])
        if run.status!='completed':continue
        result=run.result
        if run.filters.get('layer2'):
            selected=set(run.filters['layer2'])
            expected=sum(bool(selected.intersection(r.get('layer2') or [])) for r in corpus)
            checks.append({'analysis_id':run.id,'check':'layer2_OR_against_preserved_corpus','passed':expected==run.document_count==result['total']})
        if run.analysis_type in ('lda','bertopic'):
            assignments=result['assignments'];counts=sum(t['count'] for t in result['topics'])
            checks.append({'analysis_id':run.id,'check':'all_documents_assigned_once','passed':len(assignments)==len({a['document_id'] for a in assignments})==counts==run.document_count})
        if run.analysis_type=='network':
            coverage=result['coverage'];total=result['interaction_count']
            checks.append({'analysis_id':run.id,'check':'network_weights_and_coverage','passed':sum(e['weight'] for e in result['edges'])==sum(result['interaction_types'].values())==total and coverage['excluded_documents']+total==run.document_count})
        if run.analysis_type in ('wordfish','wordscores'):
            import math
            checks.append({'analysis_id':run.id,'check':'scaling_finite_positions','passed':all(isinstance(r['position'],(int,float)) and math.isfinite(r['position']) for r in result['positions']) and len(result['positions'])==run.document_count})
report['checks'].extend(checks);path.write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(json.dumps({'consistency_checks':len(checks),'passed':sum(c['passed'] for c in checks)}))
if not all(c['passed'] for c in checks):raise SystemExit(1)
