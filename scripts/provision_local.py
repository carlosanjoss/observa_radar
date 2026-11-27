"""Provision the requested first admin and confirmed BERT mapping in app DB only."""
from pathlib import Path
import subprocess
import secrets
import json
import sys
root=Path.cwd()
access=root/'.admin-first-access.txt'
password=secrets.token_urlsafe(24)
script='''
import json,sys,secrets
from datetime import timedelta
from sqlalchemy import select,delete
from app.db.session import SessionLocal
from app.models.entities import User,DatasetRegistry,AuditLog,PasswordReset,now
from app.auth.security import hash_password,token_hash
from app.datasets.radar_source import register
config=json.loads(sys.stdin.readline())
with SessionLocal() as db:
    user=db.scalar(select(User).where(User.email=='admin@admin.com.br'))
    created=False
    if not user:
        user=User(name='Admin',email='admin@admin.com.br',role='ADMIN',password_hash=hash_password(config['password']))
        db.add(user);db.flush();created=True
        db.add(AuditLog(user_id=user.id,action='BOOTSTRAP_ADMIN',resource_id=user.id))
    dataset=register(db,user.id)
    invitation=None
    if created or config['renew_invite']:
        invitation=secrets.token_urlsafe(48)
        db.execute(delete(PasswordReset).where(PasswordReset.user_id==user.id))
        db.add(PasswordReset(token_hash=token_hash(invitation),user_id=user.id,expires_at=now()+timedelta(minutes=30)))
        db.add(AuditLog(user_id=user.id,action='LOCAL_FIRST_ACCESS_LINK',resource_id=user.id))
    db.commit()
    print(json.dumps({'admin_created':created,'dataset_id':dataset.id,'invitation':invitation}))
'''
# Feed source and credentials through stdin; no credential appears in process arguments.
payload=json.dumps({'password':password,'renew_invite':'--renew-invite' in sys.argv})
wrapper='exec('+repr(script)+')'
result=subprocess.run(['docker','compose','exec','-T','backend','python','-c',wrapper],input=payload+'\n',text=True,encoding='utf-8',capture_output=True)
if result.returncode:
    print('Provisioning failed. Check service readiness without exposing credentials.')
    raise SystemExit(1)
state=json.loads(result.stdout)
if state['invitation']:
    access.write_text('Radar — primeiro acesso local\nE-mail: admin@admin.com.br\n\nDefina sua senha pelo link de uso único, válido por 30 minutos:\nhttp://localhost:3000/reset-password?token='+state['invitation']+'\n\nSe expirar, execute na pasta do projeto: python scripts/provision_local.py --renew-invite\nNão compartilhe este arquivo. Nenhuma senha em texto puro é mantida aqui.\n',encoding='utf-8')
print('Requested administrator:', 'created' if state['admin_created'] else 'already exists; credentials unchanged')
if state['invitation']:print('One-time setup link saved in .admin-first-access.txt; no plaintext password stored.')
print('Confirmed BERT dataset registered in radar_app. Scientific source unchanged.')
