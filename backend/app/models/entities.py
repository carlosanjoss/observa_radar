import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Boolean, DateTime, Integer, JSON, Text, UniqueConstraint, LargeBinary, Index, text
from sqlalchemy.orm import Mapped, mapped_column
from app.db.session import Base

def uid(): return str(uuid.uuid4())
def now(): return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = 'users'
    __table_args__ = {'schema': 'radar_app'}
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(150))
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(20), default='RESEARCHER')
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now,onupdate=now)

class PasswordReset(Base):
    __tablename__='password_resets'
    __table_args__={'schema':'radar_app'}
    token_hash: Mapped[str] = mapped_column(String(64),primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36),index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

class UserSession(Base):
    __tablename__ = 'user_sessions'
    __table_args__ = {'schema': 'radar_app'}
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

class AccessAuthorization(Base):
    __tablename__ = 'access_authorizations'
    __table_args__ = {'schema': 'radar_app'}
    user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    committee_reference: Mapped[str] = mapped_column(Text)
    coordination_reference: Mapped[str] = mapped_column(Text)
    registered_by: Mapped[str] = mapped_column(String(36))
    registered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    policy_url: Mapped[str] = mapped_column(Text, default='')
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

class AccessPolicy(Base):
    __tablename__ = 'access_policy'
    __table_args__ = {'schema': 'radar_app'}
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    url: Mapped[str] = mapped_column(Text, default='')

class DatasetRegistry(Base):
    __tablename__ = 'dataset_registry'
    __table_args__ = (UniqueConstraint('source_schema','source_table'), {'schema': 'radar_app'})
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    display_name: Mapped[str] = mapped_column(String(200))
    source_schema: Mapped[str] = mapped_column(String(200))
    source_table: Mapped[str] = mapped_column(String(200))
    adapter_config: Mapped[dict] = mapped_column(JSON, default=dict)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class DatasetPermission(Base):
    __tablename__ = 'dataset_permissions'
    __table_args__ = {'schema': 'radar_app'}
    user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    dataset_id: Mapped[str] = mapped_column(String(36), primary_key=True)

class AnalysisRun(Base):
    __tablename__ = 'analysis_runs'
    __table_args__ = (
        Index('uq_active_analysis_submission', 'user_id', 'submission_key', unique=True,
              postgresql_where=text("status IN ('queued', 'running')"),
              sqlite_where=text("status IN ('queued', 'running')")),
        {'schema': 'radar_app'},
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    dataset_id: Mapped[str] = mapped_column(String(36), index=True)
    source_analysis_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    submission_key: Mapped[str | None] = mapped_column(String(64))
    analysis_type: Mapped[str] = mapped_column(String(40))
    filters: Mapped[dict] = mapped_column(JSON, default=dict)
    parameters: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(30), default='queued', index=True)
    document_count: Mapped[int] = mapped_column(Integer, default=0)
    result: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    progress: Mapped[int] = mapped_column(Integer, default=0)
    task_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

class TopicValidation(Base):
    __tablename__ = 'topic_validations'
    __table_args__ = {'schema': 'radar_app'}
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    analysis_id: Mapped[str] = mapped_column(String(36), index=True)
    topic_id: Mapped[str] = mapped_column(String(50))
    user_id: Mapped[str] = mapped_column(String(36))
    human_label: Mapped[str] = mapped_column(String(300))
    human_interpretation: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class AuditLog(Base):
    __tablename__ = 'audit_logs'
    __table_args__ = {'schema': 'radar_app'}
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    action: Mapped[str] = mapped_column(String(100), index=True)
    resource_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class ResearchState(Base):
    __tablename__='research_state'
    __table_args__={'schema':'radar_app'}
    user_id: Mapped[str]=mapped_column(String(36),primary_key=True)
    key: Mapped[str]=mapped_column(String(200),primary_key=True)
    value: Mapped[dict]=mapped_column(JSON,default=dict)
    updated_at: Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now,onupdate=now)

class CorpusSnapshot(Base):
    __tablename__='corpus_snapshots'
    __table_args__={'schema':'radar_app'}
    analysis_id: Mapped[str]=mapped_column(String(36),primary_key=True)
    ready: Mapped[bool]=mapped_column(Boolean,default=False)
    document_count: Mapped[int]=mapped_column(Integer,default=0)
    sha256: Mapped[str]=mapped_column(String(64),default='')
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)

class CorpusChunk(Base):
    __tablename__='corpus_chunks'
    __table_args__={'schema':'radar_app'}
    analysis_id: Mapped[str]=mapped_column(String(36),primary_key=True)
    position: Mapped[int]=mapped_column(Integer,primary_key=True)
    payload: Mapped[bytes]=mapped_column(LargeBinary)

class ConcordanceOccurrence(Base):
    __tablename__ = 'concordance_occurrences'
    __table_args__ = {'schema': 'radar_app'}
    analysis_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    position: Mapped[int] = mapped_column(Integer, primary_key=True)
    platform: Mapped[str | None] = mapped_column(Text, nullable=True)
    occurred_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    left_neighbor: Mapped[str] = mapped_column(Text)
    right_neighbor: Mapped[str] = mapped_column(Text)
    example: Mapped[dict] = mapped_column(JSON)

class RunLifecycle(Base):
    __tablename__='run_lifecycle'
    __table_args__={'schema':'radar_app'}
    analysis_id: Mapped[str]=mapped_column(String(36),primary_key=True)
    stage: Mapped[str]=mapped_column(String(100),default='Na fila')
    heartbeat_at: Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)
    snapshot_id: Mapped[str|None]=mapped_column(String(36),nullable=True)

class ResearchProject(Base):
    __tablename__='research_projects'
    __table_args__={'schema':'radar_app'}
    id: Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    user_id: Mapped[str]=mapped_column(String(36),index=True)
    name: Mapped[str]=mapped_column(String(150))
    description: Mapped[str]=mapped_column(Text,default='')
    tags: Mapped[list]=mapped_column(JSON,default=list)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)

class ProjectAnalysis(Base):
    __tablename__='project_analyses'
    __table_args__={'schema':'radar_app'}
    project_id: Mapped[str]=mapped_column(String(36),primary_key=True)
    analysis_id: Mapped[str]=mapped_column(String(36),primary_key=True)

class ChartAnnotation(Base):
    __tablename__='chart_annotations'
    __table_args__={'schema':'radar_app'}
    id: Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    user_id: Mapped[str]=mapped_column(String(36),index=True)
    analysis_id: Mapped[str]=mapped_column(String(36),index=True)
    chart_id: Mapped[str]=mapped_column(String(100))
    text: Mapped[str]=mapped_column(Text)
    tags: Mapped[list]=mapped_column(JSON,default=list)
    updated_at: Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now,onupdate=now)
    created_at: Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)

class RunTelemetry(Base):
    __tablename__='run_telemetry'
    __table_args__={'schema':'radar_app'}
    analysis_id: Mapped[str]=mapped_column(String(36),primary_key=True)
    metrics: Mapped[dict]=mapped_column(JSON,default=dict)
    updated_at: Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now,onupdate=now)
