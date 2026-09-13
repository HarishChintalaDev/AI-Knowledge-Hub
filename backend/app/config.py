from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "AI Knowledge Hub"
    environment: str = "development"
    database_url: str = "sqlite+aiosqlite:///./data/rag.db"
    jwt_secret: str = "development-only-change-me"
    access_token_minutes: int = 1440
    upload_dir: Path = Path("./data/uploads")
    max_upload_mb: int = 25
    frontend_origin: str = "http://localhost:5173"

    llm_provider: str = "local"
    llm_model: str = "extractive-grounded-v1"
    embedding_provider: str = "local"
    embedding_model: str = "hash-384"
    ollama_base_url: str = "http://localhost:11434"

    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    anthropic_api_key: str = ""
    gemini_api_key: str = ""
    deepseek_api_key: str = ""
    kimi_api_key: str = ""
    groq_api_key: str = ""
    xai_api_key: str = ""
    openrouter_api_key: str = ""
    custom_api_key: str = ""
    custom_base_url: str = ""

    chunk_size: int = Field(default=900, ge=300, le=3000)
    chunk_overlap: int = Field(default=140, ge=0, le=500)
    retrieval_k: int = Field(default=15, ge=2, le=50)

    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore")

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
