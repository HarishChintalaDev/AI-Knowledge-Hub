import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import get_current_user
from ..config import settings
from ..database import get_db
from ..models import ModelPreference, ProviderCredential, User
from ..schemas import ProviderCatalog, ProviderConfigureRequest, ProviderOut, ProviderSelectRequest
from ..services.model_providers import (
    PROVIDERS,
    discover_ollama_models,
    discover_remote_models,
    provider_catalog,
    resolve_runtime,
    save_credential,
    set_preference,
    user_connection,
)


router = APIRouter(prefix="/providers", tags=["AI providers"])


def _output(provider: str, model: str) -> ProviderOut:
    return ProviderOut(
        provider=provider,
        model=model,
        embedding_provider=settings.embedding_provider,
        embedding_model=settings.embedding_model,
        configured=True,
    )


@router.get("/active", response_model=ProviderOut)
async def active_provider(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> ProviderOut:
    runtime = await resolve_runtime(db, user.id)
    return _output(runtime.provider, runtime.model)


@router.get("/catalog", response_model=ProviderCatalog)
async def catalog(
    refresh: bool = False,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProviderCatalog:
    if refresh:
        await discover_ollama_models(force=True)
    runtime = await resolve_runtime(db, user.id)
    return ProviderCatalog(active=_output(runtime.provider, runtime.model), providers=await provider_catalog(db, user.id))


@router.put("/active", response_model=ProviderOut)
async def select_provider(
    payload: ProviderSelectRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProviderOut:
    if payload.provider == "local":
        model = "extractive-grounded-v1"
    elif payload.provider == "ollama":
        available = await discover_ollama_models(force=True)
        if payload.model not in available:
            raise HTTPException(status_code=400, detail="That local model is not currently available in Ollama")
        model = payload.model
    else:
        if not await user_connection(db, user.id, payload.provider):
            raise HTTPException(status_code=400, detail="Connect this provider before selecting one of its models")
        model = payload.model.strip()
    await set_preference(db, user.id, payload.provider, model)
    return _output(payload.provider, model)


@router.post("/configure", response_model=ProviderCatalog)
async def configure_provider(
    payload: ProviderConfigureRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProviderCatalog:
    provider = payload.provider
    api_key = payload.api_key.strip()
    base_url = (payload.base_url or str(PROVIDERS[provider]["base_url"])).strip().rstrip("/")
    if provider != "custom" and not api_key:
        raise HTTPException(status_code=400, detail="Enter a credential to connect this provider")
    if provider == "custom" and not base_url:
        raise HTTPException(status_code=400, detail="Enter the compatible API base URL")
    if base_url and not base_url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="The provider URL must start with http:// or https://")

    discovered: list[str] = []
    if provider != "custom" or not payload.model:
        try:
            discovered = await discover_remote_models(provider, api_key, base_url)
        except httpx.HTTPStatusError as error:
            code = error.response.status_code
            raise HTTPException(status_code=400, detail=f"Provider connection was rejected (HTTP {code})") from error
        except (httpx.HTTPError, ValueError, KeyError) as error:
            raise HTTPException(status_code=400, detail="The provider could not be reached or returned an invalid response") from error

    model = (payload.model or "").strip() or (discovered[0] if discovered else str(PROVIDERS[provider]["default"]))
    await save_credential(db, user.id, provider, api_key, base_url)
    await set_preference(db, user.id, provider, model)
    runtime = await resolve_runtime(db, user.id)
    return ProviderCatalog(active=_output(runtime.provider, runtime.model), providers=await provider_catalog(db, user.id))


@router.delete("/{provider}", status_code=status.HTTP_204_NO_CONTENT)
async def disconnect_provider(
    provider: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    if provider not in PROVIDERS or provider in {"local", "ollama"}:
        raise HTTPException(status_code=400, detail="Built-in and automatically detected local providers cannot be removed")
    credential = await db.scalar(
        select(ProviderCredential).where(
            ProviderCredential.user_id == user.id, ProviderCredential.provider == provider
        )
    )
    if credential:
        await db.delete(credential)
    preference = await db.scalar(select(ModelPreference).where(ModelPreference.user_id == user.id))
    if preference and preference.provider == provider:
        preference.provider = "local"
        preference.model = "extractive-grounded-v1"
    await db.commit()
