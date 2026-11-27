from fastapi import APIRouter
from app.api.common import *

router = APIRouter()

@router.post('/api/auth/login')
def login(payload: Login,response: Response,db: Session=Depends(get_db)):
    email=payload.email.strip().lower()
    # Failed attempts are persisted, so limits survive worker/process restarts.
    recent=now()-timedelta(minutes=15)
    failures=db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action=='login_failed',AuditLog.resource_id==token_hash(email),AuditLog.created_at>recent))
    if failures >= 10: raise HTTPException(429,'Muitas tentativas. Aguarde 15 minutos.')
    user=db.scalar(select(User).where(User.email==email))
    if not user or not user.is_active or not verify_password(payload.password,user.password_hash):
        audit(db,None,'login_failed',token_hash(email))
        raise HTTPException(401,'E-mail ou senha inválidos.')
    token=secrets.token_urlsafe(48)
    from app.auth.authorization import is_authorized
    if not is_authorized(db,user): raise HTTPException(403,'Acesso pendente de autorização do Comitê Gestor e da Coordenação.')
    user.last_login_at=now()
    db.add(UserSession(token_hash=token_hash(token),user_id=user.id,expires_at=now()+timedelta(hours=settings.session_hours)))
    audit(db,user,'login')
    response.set_cookie('radar_session',token,httponly=True,secure=settings.cookie_secure,samesite='lax',max_age=settings.session_hours*3600,path='/')
    return public_user(user)


@router.get('/api/auth/me')
def me(user: User=Depends(current_user)): return public_user(user)


@router.post('/api/auth/logout')
def logout(request: Request,response: Response,user: User=Depends(current_user),db: Session=Depends(get_db)):
    db.execute(delete(UserSession).where(UserSession.token_hash==token_hash(request.cookies.get('radar_session',''))))
    audit(db,user,'logout'); response.delete_cookie('radar_session',path='/')
    return {'ok':True}


@router.post('/api/auth/change-password')
def change_password(payload: PasswordChange,user: User=Depends(current_user),db: Session=Depends(get_db)):
    if not verify_password(payload.current_password,user.password_hash): raise HTTPException(400,'Senha atual inválida.')
    user.password_hash=hash_password(payload.new_password)
    db.execute(delete(UserSession).where(UserSession.user_id==user.id))
    audit(db,user,'password_changed',user.id)
    return {'ok':True,'message':'Senha alterada. Entre novamente.'}


@router.post('/api/auth/reset-password')
def reset_password(payload: ResetPassword,db: Session=Depends(get_db)):
    reset=db.scalar(select(PasswordReset).where(PasswordReset.token_hash==token_hash(payload.token),PasswordReset.expires_at>now()).with_for_update())
    if not reset: raise HTTPException(400,'Link inválido ou expirado.')
    user=db.get(User,reset.user_id)
    if not user or not user.is_active: raise HTTPException(400,'Link inválido ou expirado.')
    user.password_hash=hash_password(payload.new_password)
    db.execute(delete(UserSession).where(UserSession.user_id==user.id))
    db.delete(reset);audit(db,user,'PASSWORD_RESET_COMPLETED',user.id)
    return {'ok':True}


@router.post('/api/auth/forgot-password')
def forgot_password(payload: ForgotPassword,db: Session=Depends(get_db)):
    # No email provider is configured. Never pretend a message was sent.
    return {'message':'Solicite ao administrador um link de redefinição. O envio de e-mail não está configurado.'}

