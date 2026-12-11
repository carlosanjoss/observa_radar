from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')
    app_database_url: str = 'sqlite:///./radar-dev.db'
    source_database_url: str = ''
    redis_url: str = 'redis://localhost:6379/0'
    app_version: str = '0.1.0'
    cookie_secure: bool = True
    session_hours: int = 12
    allowed_origin: str = 'http://localhost:3000'
    allowed_origins: list[str] = []
    # Zero disables the document-count cap; positive values remain optional.
    max_corpus_documents: int = 0
    wordfish_sparse_r_library: str = ''
    max_descriptive_documents: int = 0
    corpus_batch_size: int = 2000
    sentiment_provider: str = ''
    sentiment_model: str = ''
    sentiment_revision: str = ''
    ner_provider: str = ''
    ner_model: str = ''
    ner_revision: str = ''
    bertopic_embedding_model: str = ''
    bertopic_embedding_revision: str = ''

settings = Settings()

def effective_allowed_origins() -> list[str]:
    origins = {settings.allowed_origin}
    origins.update(settings.allowed_origins)
    return [o for o in origins if o]
