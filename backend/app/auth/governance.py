from fastapi import APIRouter
from pydantic import HttpUrl,field_validator
from app.api.common import *
from app.models.entities import AccessAuthorization,AccessPolicy

router=APIRouter()

class AuthorizationInput(Input):
    committee_reference: str = Field(min_length=1,max_length=2000)
    coordination_reference: str = Field(min_length=1,max_length=2000)
    @field_validator('committee_reference','coordination_reference')
    @classmethod
    def not_blank(cls,value):
        if not value.strip():raise ValueError('Informe a referência da autorização institucional.')
        return value.strip()

class PolicyInput(Input):
    url: HttpUrl | None = None

@router.get('/api/access-policy')
def policy(db:Session=Depends(get_db)):
    row=db.get(AccessPolicy,1)
    return {'url':row.url if row else '', 'requirement':'Acesso de pesquisadores mediante autorização do Comitê Gestor e da Coordenação do Radar.'}

@router.put('/api/admin/access-policy')
def set_policy(payload:PolicyInput,user:User=Depends(admin_user),db:Session=Depends(get_db)):
    row=db.get(AccessPolicy,1)
    if not row:row=AccessPolicy(id=1);db.add(row)
    row.url=str(payload.url) if payload.url else ''
    audit(db,user,'access_policy_updated',details={'url':row.url})
    return {'url':row.url}

@router.get('/api/admin/users/{user_id}/authorization')
def get_authorization(user_id:str,user:User=Depends(admin_user),db:Session=Depends(get_db)):
    if not db.get(User,user_id):raise HTTPException(404,'Usuário não encontrado.')
    row=db.get(AccessAuthorization,user_id)
    return obj(row) if row else None

@router.put('/api/admin/users/{user_id}/authorization')
def authorize(user_id:str,payload:AuthorizationInput,user:User=Depends(admin_user),db:Session=Depends(get_db)):
    target=db.get(User,user_id)
    if not target:raise HTTPException(404,'Usuário não encontrado.')
    row=db.get(AccessAuthorization,user_id)
    if not row:row=AccessAuthorization(user_id=user_id);db.add(row)
    row.committee_reference=payload.committee_reference
    row.coordination_reference=payload.coordination_reference
    row.registered_by=user.id;row.registered_at=now();row.revoked_at=None
    policy=db.get(AccessPolicy,1);row.policy_url=policy.url if policy else ''
    audit(db,user,'institutional_access_authorized',user_id,{'committee_reference':row.committee_reference,'coordination_reference':row.coordination_reference,'policy_url':row.policy_url})
    return obj(row)

@router.delete('/api/admin/users/{user_id}/authorization')
def revoke(user_id:str,user:User=Depends(admin_user),db:Session=Depends(get_db)):
    target=db.get(User,user_id)
    if not target:raise HTTPException(404,'Usuário não encontrado.')
    if target.role=='ADMIN':raise HTTPException(422,'Para remover acesso administrativo, altere o papel ou desative a conta.')
    row=db.get(AccessAuthorization,user_id)
    if row:row.revoked_at=now()
    db.execute(delete(UserSession).where(UserSession.user_id==user_id))
    audit(db,user,'institutional_access_revoked',user_id)
    return {'ok':True}
