"""Explicit first administrator provisioning; no default credentials."""
import argparse
import getpass
import os
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.entities import User, AuditLog
from app.auth.security import hash_password

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--email',required=True)
    parser.add_argument('--name',required=True)
    args=parser.parse_args()
    password=os.environ.get('RADAR_ADMIN_PASSWORD') or getpass.getpass('Senha (mínimo 12 caracteres): ')
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.role=='ADMIN')):
            raise SystemExit('Administrador já existe. Use a área administrativa para criar contas.')
        if '@' not in args.email: raise SystemExit('E-mail inválido.')
        user=User(email=args.email.strip().lower(),name=args.name,role='ADMIN',password_hash=hash_password(password))
        db.add(user); db.flush()
        db.add(AuditLog(user_id=user.id,action='bootstrap_admin',resource_id=user.id))
        db.commit()
        print('Administrador criado.')

if __name__=='__main__': main()
