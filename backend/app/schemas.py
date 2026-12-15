from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from .models import DocumentStatus, Role


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(ORMModel):
    id: str
    name: str
    email: EmailStr
    is_active: bool


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class GoogleAuthRequest(BaseModel):
    credential: str | None = None
    email: EmailStr | None = None
    name: str | None = None
    picture: str | None = None


class SSOLookupRequest(BaseModel):
    domain_or_email: str = Field(min_length=3, max_length=255)


class SSOLookupResponse(BaseModel):
    exists: bool
    domain: str
    organization_name: str | None = None
    member_count: int = 0


class SSOLoginRequest(BaseModel):
    email: EmailStr
    name: str | None = None


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    allowed_domain: str | None = None


class WorkspaceOut(ORMModel):
    id: str
    name: str
    slug: str
    allowed_domain: str | None
    is_personal: bool
    role: Role | None = None
    member_count: int = 0


class MemberAdd(BaseModel):
    email: EmailStr
    role: Role = Role.member


class RoleChange(BaseModel):
    role: Role


class MemberOut(BaseModel):
    id: str
    user_id: str
    name: str
    email: EmailStr
    role: Role


class DocumentOut(ORMModel):
    id: str
    name: str
    content_type: str
    size_bytes: int
    status: DocumentStatus
    chunk_count: int
    error: str | None
    created_at: datetime


class Citation(BaseModel):
    index: int
    chunk_id: str
    document_id: str
    document_name: str
    page: int | None = None
    section: str | None = None
    excerpt: str
    score: float


class MessageOut(ORMModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    citations: list[Citation] = Field(default_factory=list)
    model: str | None = None
    created_at: datetime


class ConversationCreate(BaseModel):
    workspace_id: str
    title: str = "New chat"
    document_ids: list[str] = Field(default_factory=list)


class ConversationUpdate(BaseModel):
    document_ids: list[str] | None = None
    title: str | None = Field(default=None, min_length=1, max_length=180)


class ConversationOut(ORMModel):
    id: str
    workspace_id: str
    title: str
    document_ids: list[str]
    created_at: datetime
    updated_at: datetime


class ConversationDetail(ConversationOut):
    messages: list[MessageOut]


class ChatRequest(BaseModel):
    content: str = Field(min_length=1, max_length=12000)


class StatsOut(BaseModel):
    users: int
    active_users: int
    pending_users: int
    documents: int
    failed_documents: int
    conversations: int
    messages: int
    pending_members: list[dict] = Field(default_factory=list)


class ProviderOut(BaseModel):
    provider: str
    model: str
    embedding_provider: str
    embedding_model: str
    configured: bool


class ModelOption(BaseModel):
    id: str
    name: str


class ProviderOption(BaseModel):
    id: str
    name: str
    kind: Literal["cloud", "custom"]
    configured: bool
    connected_by: Literal["automatic", "environment", "user", "none"]
    models: list[ModelOption] = Field(default_factory=list)
    supports_discovery: bool = True
    base_url: str | None = None


class ProviderCatalog(BaseModel):
    active: ProviderOut
    providers: list[ProviderOption]


class ProviderConfigureRequest(BaseModel):
    provider: Literal["openai", "gemini", "anthropic", "deepseek", "kimi", "groq", "xai", "openrouter", "custom"]
    api_key: str = Field(default="", max_length=1000)
    base_url: str | None = Field(default=None, max_length=500)
    model: str | None = Field(default=None, max_length=180)


class ProviderSelectRequest(BaseModel):
    provider: Literal["openai", "gemini", "anthropic", "deepseek", "kimi", "groq", "xai", "openrouter", "custom"]
    model: str = Field(min_length=1, max_length=180)
