import csv
import io
import json
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal
from fastapi import FastAPI, Depends, HTTPException, Request, Response, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ConfigDict
from sqlalchemy import select, func, delete
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError
from app.core.config import settings
from app.db.session import get_db
from app.models.entities import User, UserSession, DatasetRegistry, DatasetPermission, AnalysisRun, TopicValidation, AuditLog, PasswordReset, now
from app.auth.security import current_user, admin_user, hash_password, verify_password, token_hash
from app.datasets.adapter import DatasetAdapter, discover


def public_user(user): return {k: getattr(user,k) for k in ('id','name','email','role','is_active','created_at','last_login_at','updated_at')}


def obj(row):
    values = {c.name:getattr(row,c.name) for c in row.__table__.columns}
    if isinstance(row,AnalysisRun):
        values.pop('submission_key', None)
    if isinstance(row,AnalysisRun) and row.analysis_type in ('wordscores','wordfish'):
        from app.analyses.units import public_parameters, public_result
        values['parameters']=public_parameters(row.parameters)
        values['result']=public_result(row.result)
    if isinstance(row,AnalysisRun) and row.analysis_type=='network':
        from app.analyses.units import public_network
        values['result']=public_network(row.result)
    return values


def audit(db, user, action, resource=None, details=None):
    db.add(AuditLog(user_id=user.id if user else None, action=action, resource_id=resource, details=details or {}))
    db.commit()


def dataset_access(db, user, dataset_id):
    dataset = db.get(DatasetRegistry, dataset_id)
    if not dataset or not dataset.is_active: raise HTTPException(404, 'Dataset indisponível.')
    if user.role != 'ADMIN' and not db.get(DatasetPermission,(user.id,dataset_id)):
        raise HTTPException(403, 'Você não possui acesso a este dataset.')
    return dataset


def analysis_access(db, user, analysis_id):
    analysis = db.get(AnalysisRun, analysis_id)
    if not analysis or (user.role != 'ADMIN' and analysis.user_id != user.id): raise HTTPException(404, 'Análise não encontrada.')
    dataset_access(db,user,analysis.dataset_id)
    return analysis


class Input(BaseModel):
    model_config = ConfigDict(extra='forbid')


class Login(Input):
    email: str = Field(max_length=254)
    password: str = Field(max_length=256)


class NewUser(Login):
    name: str = Field(min_length=1,max_length=150)
    role: Literal['ADMIN','RESEARCHER'] = 'RESEARCHER'


class UserUpdate(Input):
    name: str | None = Field(None,min_length=1,max_length=150)
    role: Literal['ADMIN','RESEARCHER'] | None = None
    is_active: bool | None = None
    password: str | None = Field(None,min_length=12,max_length=256)


class Corpus(Input):
    dataset_id: str
    filters: dict = Field(default_factory=dict)
    page: int = Field(1,ge=1,le=100000)
    page_size: int = Field(20,ge=1,le=100)


class NewAnalysis(Input):
    name: str = Field(min_length=1,max_length=200)
    dataset_id: str
    source_analysis_id: str | None = None
    analysis_type: Literal['descriptive','lexical','lda','bertopic','wordscores','wordfish','sentiment','network','ner','concordance','dictionary','contrast']
    filters: dict = Field(default_factory=dict)
    parameters: dict = Field(default_factory=dict)
    stopwords: list[str] | None = None


class DatasetUpdate(Input):
    display_name: str = Field(min_length=1,max_length=200)
    adapter_config: dict
    is_active: bool


class Permission(Input):
    user_id: str
    dataset_id: str
    allowed: bool = True


class Validation(Input):
    topic_id: str
    human_label: str = Field(min_length=1,max_length=300)
    human_interpretation: str = Field(max_length=20000)


class PasswordChange(Input):
    current_password: str
    new_password: str = Field(min_length=12,max_length=256)


class TopicInterpretation(Input):
    human_label: str = Field(min_length=1,max_length=300)
    human_interpretation: str = Field(max_length=20000)


class ResetPassword(Input):
    token: str = Field(min_length=32,max_length=256)
    new_password: str = Field(min_length=12,max_length=256)


class ForgotPassword(Input):
    email: str = Field(max_length=254)

