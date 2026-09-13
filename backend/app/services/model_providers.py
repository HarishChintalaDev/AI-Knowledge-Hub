import asyncio
import base64
import hashlib
import re
import time
from dataclasses import dataclass
from typing import Literal, TypedDict

import httpx
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import ModelPreference, ProviderCredential
from ..schemas import ModelOption, ProviderOption

ProviderKind = Literal["built-in", "local", "cloud", "custom"]
ConnectedBy = Literal["automatic", "environment", "user", "none"]


class ProviderInfo(TypedDict):
    name: str
    kind: ProviderKind
    base_url: str
    default: str


PROVIDERS: dict[str, ProviderInfo] = {
    "local": {"name": "Built-in grounded", "kind": "built-in", "base_url": "", "default": "extractive-grounded-v1"},
    "ollama": {"name": "Ollama (Meta Llama & Local)", "kind": "local", "base_url": settings.ollama_base_url, "default": ""},
    "openai": {"name": "OpenAI", "kind": "cloud", "base_url": settings.openai_base_url, "default": "gpt-4o"},
    "anthropic": {"name": "Anthropic Claude", "kind": "cloud", "base_url": "https://api.anthropic.com/v1", "default": "claude-3-7-sonnet-20250219"},
    "gemini": {"name": "Google Gemini", "kind": "cloud", "base_url": "https://generativelanguage.googleapis.com/v1beta", "default": "gemini-2.5-flash"},
    "groq": {"name": "Groq", "kind": "cloud", "base_url": "https://api.groq.com/openai/v1", "default": "llama-3.3-70b-versatile"},
    "xai": {"name": "xAI Grok", "kind": "cloud", "base_url": "https://api.x.ai/v1", "default": "grok-3-mini"},
    "deepseek": {"name": "DeepSeek", "kind": "cloud", "base_url": "https://api.deepseek.com", "default": "deepseek-chat"},
    "kimi": {"name": "Moonshot Kimi", "kind": "cloud", "base_url": "https://api.moonshot.cn/v1", "default": "kimi-k1.5"},
    "openrouter": {"name": "OpenRouter", "kind": "cloud", "base_url": "https://openrouter.ai/api/v1", "default": "openai/gpt-4o"},
    "custom": {"name": "Custom compatible API", "kind": "custom", "base_url": "", "default": "default"},
}


@dataclass(frozen=True)
class ModelRuntime:
    provider: str
    model: str
    api_key: str = ""
    base_url: str = ""

    @property
    def label(self) -> str:
        return f"{self.provider}/{self.model}"


_ollama_cache: tuple[float, list[str]] = (0.0, [])


def _fernet() -> Fernet:
    digest = hashlib.sha256(settings.jwt_secret.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode("utf-8")).decode("ascii") if value else ""


def decrypt_secret(value: str) -> str:
    if not value:
        return ""
    try:
        return _fernet().decrypt(value.encode("ascii")).decode("utf-8")
    except InvalidToken:
        return ""


def environment_connection(provider: str) -> tuple[str, str] | None:
    values = {
        "openai": (settings.openai_api_key, settings.openai_base_url),
        "anthropic": (settings.anthropic_api_key, PROVIDERS["anthropic"]["base_url"]),
        "gemini": (settings.gemini_api_key, PROVIDERS["gemini"]["base_url"]),
        "groq": (settings.groq_api_key, PROVIDERS["groq"]["base_url"]),
        "xai": (settings.xai_api_key, PROVIDERS["xai"]["base_url"]),
        "deepseek": (settings.deepseek_api_key, PROVIDERS["deepseek"]["base_url"]),
        "kimi": (settings.kimi_api_key, PROVIDERS["kimi"]["base_url"]),
        "openrouter": (settings.openrouter_api_key, PROVIDERS["openrouter"]["base_url"]),
        "custom": (settings.custom_api_key, settings.custom_base_url),
    }
    key, base_url = values.get(provider, ("", ""))
    if provider == "custom":
        return (key, base_url) if base_url else None
    return (key, base_url) if key else None


async def user_connection(
    db: AsyncSession, user_id: str, provider: str
) -> tuple[str, str, Literal["environment", "user"]] | None:
    credential = await db.scalar(
        select(ProviderCredential).where(
            ProviderCredential.user_id == user_id, ProviderCredential.provider == provider
        )
    )
    if credential:
        key = decrypt_secret(credential.encrypted_api_key)
        if key or provider == "custom":
            return key, credential.base_url or PROVIDERS[provider]["base_url"], "user"
    environment = environment_connection(provider)
    if environment:
        return environment[0], environment[1], "environment"
    return None


async def discover_ollama_models(force: bool = False) -> list[str]:
    global _ollama_cache
    if not force and time.monotonic() - _ollama_cache[0] < 15:
        return _ollama_cache[1]
    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            response = await client.get(f"{settings.ollama_base_url.rstrip('/')}/api/tags")
            response.raise_for_status()
            models = sorted(
                {item.get("name", "").strip() for item in response.json().get("models", []) if item.get("name")}
            )
    except (httpx.HTTPError, ValueError, KeyError):
        models = []
    _ollama_cache = (time.monotonic(), models)
    return models


def is_supported_chat_model(provider: str, model_id: str) -> bool:
    """Filter out non-conversational endpoints (embeddings, tts, whisper, dall-e, legacy base)
    and dated obsolete snapshots so the catalog stays clean and focuses on modern models."""
    lowered = model_id.lower()

    # Non-conversational modalities
    if any(k in lowered for k in ("embedding", "similarity", "dall-e", "whisper", "tts-", "moderation")):
        return False

    # OpenAI specific obsolete / legacy models
    if provider == "openai":
        if lowered in {"babbage-002", "davinci-002", "gpt-3.5-turbo-instruct"}:
            return False
        # Filter dated frozen snapshots (e.g. gpt-4-0314, gpt-4-0613, gpt-3.5-turbo-0301)
        # to keep the primary flagship model pointers clean
        if re.search(r"-(0301|0613|0314|1106|0125)$", lowered):
            return False
        if "canary" in lowered:
            return False

    # Gemini specific legacy / non-chat models
    if provider == "gemini":
        if lowered.startswith(("embedding", "aqa", "imagen")):
            return False
        if lowered in {"gemini-1.0-pro-001", "gemini-pro-vision"}:
            return False

    return True


def model_priority_rank(model_id: str) -> int:
    """Prioritizes latest, modern flagship models over older/generic ones."""
    lowered = model_id.lower()
    # Tier 0: Cutting-edge reasoning & modern flagships
    if any(k in lowered for k in ("gpt-4.5", "o3-mini", "o1-mini", "o1", "gpt-4o", "chatgpt-4o")):
        return 0
    if any(k in lowered for k in ("gemini-2.5", "gemini-2.0", "gemini-1.5-pro", "gemini-1.5-flash")):
        return 0
    if any(k in lowered for k in ("llama-3.3", "deepseek-r1", "deepseek-chat", "deepseek-reasoner", "claude-3-7", "claude-3-5", "claude-3.5", "kimi-k1.5", "qwen-2.5-coder", "grok-3", "grok-2")):
        return 0
    # Tier 1: Strong recent models
    if any(k in lowered for k in ("gpt-4-turbo", "gpt-4", "llama-3.1", "qwen-2.5", "mistral-large", "moonshot-v1", "claude-3")):
        return 1
    # Tier 9: Older legacy generations
    if any(k in lowered for k in ("gpt-3.5", "legacy")):
        return 9
    return 5


async def discover_remote_models(provider: str, api_key: str, base_url: str) -> list[str]:
    if provider == "anthropic":
        headers = {"x-api-key": api_key, "anthropic-version": "2023-06-01"}
    elif provider != "gemini":
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    else:
        headers = {}
    params = {"key": api_key, "pageSize": "1000"} if provider == "gemini" else {}
    models: set[str] = set()
    seen_cursors: set[str] = set()
    async with httpx.AsyncClient(timeout=12) as client:
        while True:
            response = await client.get(
                f"{base_url.rstrip('/')}/models",
                headers={} if provider == "gemini" else headers,
                params=params,
            )
            response.raise_for_status()
            payload = response.json()
            collection = "models" if provider == "gemini" else "data"
            if not isinstance(payload, dict) or not isinstance(payload.get(collection, []), list):
                raise ValueError("The provider returned an invalid model list")

            for item in payload.get(collection, []):
                if not isinstance(item, dict):
                    continue
                if provider == "gemini":
                    methods = item.get("supportedGenerationMethods")
                    if not isinstance(methods, list) or "generateContent" not in methods:
                        continue
                    model = item.get("name")
                else:
                    model = item.get("id")
                    # Use reported capabilities rather than a model-name allowlist,
                    # so newly released and custom models remain discoverable.
                    architecture = item.get("architecture")
                    if provider == "openrouter" and isinstance(architecture, dict):
                        if any(
                            isinstance(architecture.get(field), list) and "text" not in architecture[field]
                            for field in ("input_modalities", "output_modalities")
                        ):
                            continue
                if isinstance(model, str) and model.strip():
                    model = model.strip()
                    if provider == "gemini":
                        model = model.removeprefix("models/")
                    if model and is_supported_chat_model(provider, model):
                        models.add(model)

            if provider == "gemini":
                cursor = payload.get("nextPageToken")
                cursor_param = "pageToken"
                if not cursor:
                    break
            elif payload.get("has_more") is True:
                # Some compatible APIs opt into cursor pagination. Do not send
                # pagination parameters to APIs that return their full list.
                cursor = payload.get("last_id")
                cursor_param = "after"
            else:
                break
            if not isinstance(cursor, str) or not cursor or cursor in seen_cursors:
                raise ValueError("The provider returned invalid model pagination")
            seen_cursors.add(cursor)
            params[cursor_param] = cursor
    return sorted(models, key=lambda m: (model_priority_rank(m), m.lower()))


async def resolve_runtime(db: AsyncSession, user_id: str) -> ModelRuntime:
    preference = await db.scalar(select(ModelPreference).where(ModelPreference.user_id == user_id))
    if preference:
        if preference.provider == "local":
            return ModelRuntime("local", "extractive-grounded-v1")
        if preference.provider == "ollama":
            return ModelRuntime("ollama", preference.model, base_url=settings.ollama_base_url)
        connection = await user_connection(db, user_id, preference.provider)
        if connection:
            return ModelRuntime(preference.provider, preference.model, connection[0], connection[1])

    # A detected on-device generative model wins by default; otherwise the built-in
    # grounded extractive model is always available and never requires a secret.
    ollama_models = await discover_ollama_models()
    if ollama_models:
        return ModelRuntime("ollama", ollama_models[0], base_url=settings.ollama_base_url)
    return ModelRuntime("local", "extractive-grounded-v1")


async def set_preference(db: AsyncSession, user_id: str, provider: str, model: str) -> ModelPreference:
    preference = await db.scalar(select(ModelPreference).where(ModelPreference.user_id == user_id))
    if not preference:
        preference = ModelPreference(user_id=user_id, provider=provider, model=model)
        db.add(preference)
    else:
        preference.provider = provider
        preference.model = model
    await db.commit()
    return preference


async def save_credential(
    db: AsyncSession, user_id: str, provider: str, api_key: str, base_url: str | None
) -> None:
    credential = await db.scalar(
        select(ProviderCredential).where(
            ProviderCredential.user_id == user_id, ProviderCredential.provider == provider
        )
    )
    if not credential:
        credential = ProviderCredential(user_id=user_id, provider=provider)
        db.add(credential)
    credential.encrypted_api_key = encrypt_secret(api_key)
    credential.base_url = base_url or PROVIDERS[provider]["base_url"]
    await db.commit()


async def provider_catalog(db: AsyncSession, user_id: str) -> list[ProviderOption]:
    preference = await db.scalar(select(ModelPreference).where(ModelPreference.user_id == user_id))
    options = [
        ProviderOption(
            id="local",
            name=PROVIDERS["local"]["name"],
            kind="built-in",
            configured=True,
            connected_by="automatic",
            models=[ModelOption(id="extractive-grounded-v1", name="Grounded Local (no key)")],
            supports_discovery=False,
        )
    ]
    ollama_models = await discover_ollama_models()
    options.append(
        ProviderOption(
            id="ollama",
            name="Ollama",
            kind="local",
            configured=bool(ollama_models),
            connected_by="automatic" if ollama_models else "none",
            models=[ModelOption(id=model, name=model) for model in ollama_models],
            base_url=settings.ollama_base_url,
        )
    )
    remote_providers = (
        "openai",
        "anthropic",
        "gemini",
        "groq",
        "xai",
        "deepseek",
        "kimi",
        "openrouter",
        "custom",
    )
    # Read the shared database session sequentially, then overlap independent
    # HTTP requests so one slow provider does not delay starting the others.
    connections = {provider: await user_connection(db, user_id, provider) for provider in remote_providers}

    async def remote_option(provider: str) -> ProviderOption:
        connection = connections[provider]
        models: list[str] = []
        source: ConnectedBy = "none"
        base_url = PROVIDERS[provider]["base_url"]
        if connection:
            api_key, base_url, source = connection
            try:
                models = await discover_remote_models(provider, api_key, base_url)
            except (httpx.HTTPError, ValueError, KeyError):
                models = []
            if not models:
                models = [
                    preference.model
                    if preference and preference.provider == provider
                    else PROVIDERS[provider]["default"]
                ]
            elif preference and preference.provider == provider and preference.model not in models:
                models.insert(0, preference.model)
        return ProviderOption(
            id=provider,
            name=PROVIDERS[provider]["name"],
            kind=PROVIDERS[provider]["kind"],
            configured=connection is not None,
            connected_by=source,
            models=[ModelOption(id=model, name=model) for model in models],
            base_url=base_url or None,
        )

    options.extend(await asyncio.gather(*(remote_option(provider) for provider in remote_providers)))
    return options
