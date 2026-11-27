import json
from pathlib import Path
from app.db.session import SessionLocal
from app.models.entities import AnalysisRun
suite=json.loads(Path('/tmp/radar-evaluation-suite.json').read_text())
with SessionLocal() as db:
    for entry in suite['runs']:
        if entry['method'] not in ('wordscores','wordfish'):continue
        run=db.get(AnalysisRun,entry['id']);result=run.result
        print(json.dumps({'method':entry['method'],'positions':len(result['positions']),'null_positions':sum(r.get('position') is None for r in result['positions']),'keys':list(result),'notes':result.get('notes'),'model':result.get('model')},ensure_ascii=False))
