"""Daily application-only backup, isolated restore drill and conservative retention."""
import os,subprocess,time,json,uuid,hashlib
from pathlib import Path
from datetime import datetime,timezone

ROOT=Path('/backups');INTERVAL=max(3600,int(os.getenv('BACKUP_INTERVAL_SECONDS','86400')))
KEEP=max(2,int(os.getenv('BACKUP_KEEP','7')))
def command(args):
    result=subprocess.run(args,capture_output=True,text=True,timeout=7200)
    if result.returncode:raise RuntimeError('Backup/restore command failed; details withheld.')
    return result.stdout.strip()
def save(value):
    temporary=ROOT/'status.tmp';temporary.write_text(json.dumps(value),encoding='utf8');temporary.replace(ROOT/'status.json')
def once():
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ');path=ROOT/f'radar-app-{stamp}.dump';partial=path.with_suffix('.partial')
    restore='radar_restore_'+uuid.uuid4().hex;created=False
    try:
        command(['pg_dump','--format=custom','--no-owner','--file',str(partial),'--dbname',os.getenv('PGDATABASE','radar_app')])
        command(['createdb',restore]);created=True
        command(['pg_restore','--exit-on-error','--no-owner','--dbname',restore,str(partial)])
        count=command(['psql','-XAt','-v','ON_ERROR_STOP=1','--dbname',restore,'-c','SELECT count(*) FROM radar_app.analysis_runs'])
        command(['psql','-XAt','-v','ON_ERROR_STOP=1','--dbname',restore,'-c','SELECT count(*) FROM radar_app.users'])
        command(['dropdb',restore]);created=False
        partial.replace(path)
        digest=hashlib.sha256()
        with path.open('rb') as f:
            for chunk in iter(lambda:f.read(1048576),b''):digest.update(chunk)
        success={'ok':True,'completed_at':datetime.now(timezone.utc).isoformat(),'file':path.name,'bytes':path.stat().st_size,'sha256':digest.hexdigest(),'restore_verified':True,'restored_analysis_count':int(count),'next_run_epoch':time.time()+INTERVAL,'retention':KEEP}
        save(success)
        for old in sorted(ROOT.glob('radar-app-*.dump'),reverse=True)[KEEP:]:
            if old.resolve().parent==ROOT.resolve() and old.is_file():old.unlink()
        print(json.dumps(success),flush=True)
    except Exception as exc:
        previous={}
        try:previous=json.loads((ROOT/'status.json').read_text())
        except (OSError,ValueError):pass
        save({'ok':False,'error_type':type(exc).__name__,'failed_at':datetime.now(timezone.utc).isoformat(),'last_success':previous if previous.get('ok') else previous.get('last_success'),'next_run_epoch':time.time()+INTERVAL})
        print('Application backup failed; inspect service configuration.',flush=True)
    finally:
        if created:
            try:command(['dropdb',restore])
            except Exception:print('Temporary restore database requires cleanup: '+restore,flush=True)
        if partial.exists():partial.unlink()

if __name__=='__main__':
    while True:
        once()
        if '--once' in __import__('sys').argv:break
        time.sleep(INTERVAL)
