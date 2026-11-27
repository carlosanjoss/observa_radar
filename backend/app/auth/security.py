import hashlib
from datetime import datetime, timezone
from fastapi import Depends, HTTPException, Request
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.entities import User, UserSession
from app.auth.authorization import is_authorized

hasher = PasswordHasher()
def hash_password(password):
    if len(password) < 12 or len(password) > 256:
        raise HTTPException(422, 'A senha deve conter de 12 a 256 caracteres.')
    return hasher.hash(password)

def verify_password(password, encoded):
    try: return hasher.verify(encoded, password)
    except (VerificationError, InvalidHashError): return False

def token_hash(token): return hashlib.sha256(token.encode()).hexdigest()

def current_user(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get('radar_session', '')
    session = db.get(UserSession, token_hash(token)) if token else None
    expiry = session.expires_at.replace(tzinfo=timezone.utc) if session else None
    user = db.get(User, session.user_id) if session and expiry > datetime.now(timezone.utc) else None
    if not user or not user.is_active: raise HTTPException(401, 'Faça login para continuar.')
    if not is_authorized(db,user): raise HTTPException(403,'Acesso pendente de autorização do Comitê Gestor e da Coordenação.')
    request.state.user_id=user.id
    return user

def admin_user(user: User = Depends(current_user)):
    if user.role != 'ADMIN': raise HTTPException(403, 'Acesso exclusivo de administradores.')
    return user
