import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest

from app.services import model_providers


@pytest.fixture
def mock_provider_http(monkeypatch):
    client_class = httpx.AsyncClient

    def install(handler):
        monkeypatch.setattr(
            model_providers.httpx,
            "AsyncClient",
            lambda **kwargs: client_class(transport=httpx.MockTransport(handler), **kwargs),
        )

    return install


@pytest.mark.asyncio
async def test_discovery_keeps_the_entire_catalog(mock_provider_http):
    expected = [f"vendor/model-{index:04d}" for index in range(450)]

    def respond(request):
        assert not request.url.params
        assert request.headers["Authorization"] == "Bearer test-secret"
        return httpx.Response(200, json={"data": [{"id": model} for model in reversed(expected)]})

    mock_provider_http(respond)
    models = await model_providers.discover_remote_models("openrouter", "test-secret", "https://provider.test/v1")

    assert models == expected


@pytest.mark.asyncio
async def test_gemini_discovery_follows_pages_and_filters_generation_methods(mock_provider_http):
    requests = []

    def respond(request):
        requests.append(request)
        assert request.url.params["key"] == "test-secret"
        assert request.url.params["pageSize"] == "1000"
        if request.url.params.get("pageToken") is None:
            return httpx.Response(200, json={
                "models": [
                    {"name": "models/chat-z", "supportedGenerationMethods": ["generateContent"]},
                    {"name": "models/embedding", "supportedGenerationMethods": ["embedContent"]},
                    {"name": "models/invalid", "supportedGenerationMethods": 1},
                ],
                "nextPageToken": "second-page",
            })
        assert request.url.params["pageToken"] == "second-page"
        return httpx.Response(200, json={
            "models": [
                {"name": "models/chat-a", "supportedGenerationMethods": ["generateContent"]},
                {"name": "models/chat-z", "supportedGenerationMethods": ["generateContent"]},
            ],
        })

    mock_provider_http(respond)
    models = await model_providers.discover_remote_models("gemini", "test-secret", "https://provider.test/v1beta")

    assert models == ["chat-a", "chat-z"]
    assert len(requests) == 2


@pytest.mark.asyncio
async def test_compatible_discovery_follows_explicit_cursors(mock_provider_http):
    def respond(request):
        if request.url.params.get("after") is None:
            return httpx.Response(200, json={
                "data": [{"id": "chat-a"}], "has_more": True, "last_id": "chat-a",
            })
        assert request.url.params["after"] == "chat-a"
        return httpx.Response(200, json={"data": [{"id": "chat-b"}], "has_more": False})

    mock_provider_http(respond)
    models = await model_providers.discover_remote_models("custom", "", "https://provider.test/v1")

    assert models == ["chat-a", "chat-b"]


@pytest.mark.asyncio
@pytest.mark.parametrize("provider", ["gemini", "custom"])
async def test_discovery_rejects_repeated_pagination_tokens(mock_provider_http, provider):
    requests = []

    def respond(request):
        requests.append(request)
        if provider == "gemini":
            return httpx.Response(200, json={"models": [], "nextPageToken": "repeated"})
        return httpx.Response(200, json={"data": [], "has_more": True, "last_id": "repeated"})

    mock_provider_http(respond)
    with pytest.raises(ValueError, match="pagination"):
        await model_providers.discover_remote_models(provider, "test-secret", "https://provider.test/v1")

    assert len(requests) == 2


@pytest.mark.asyncio
async def test_openrouter_excludes_models_that_cannot_receive_and_return_text(mock_provider_http):
    mock_provider_http(lambda request: httpx.Response(200, json={"data": [
        {"id": "chat", "architecture": {"input_modalities": ["text"], "output_modalities": ["text"]}},
        {"id": "vision-chat", "architecture": {"input_modalities": ["text", "image"], "output_modalities": ["text"]}},
        {"id": "image", "architecture": {"input_modalities": ["text"], "output_modalities": ["image"]}},
        {"id": "transcription", "architecture": {"input_modalities": ["audio"], "output_modalities": ["text"]}},
        {"id": "unknown-capabilities"},
        {"id": ""},
        {"id": None},
        None,
    ]}))

    models = await model_providers.discover_remote_models("openrouter", "test-secret", "https://provider.test/v1")

    assert models == ["chat", "unknown-capabilities", "vision-chat"]


@pytest.mark.asyncio
@pytest.mark.parametrize("payload", [[], {"data": None}, {"data": {"id": "invalid"}}])
async def test_discovery_handles_invalid_response_shapes(mock_provider_http, payload):
    mock_provider_http(lambda request: httpx.Response(200, json=payload))

    with pytest.raises(ValueError, match="model list"):
        await model_providers.discover_remote_models("custom", "", "https://provider.test/v1")


@pytest.mark.asyncio
@pytest.mark.parametrize("discovery_fails", [False, True])
async def test_catalog_lists_every_provider_and_preserves_configured_selection(monkeypatch, discovery_fails):
    db = AsyncMock()
    db.scalar.return_value = SimpleNamespace(provider="openai", model="selected-private-model")
    monkeypatch.setattr(model_providers, "discover_ollama_models", AsyncMock(return_value=[]))

    async def connection(db, user_id, provider):
        if provider == "openai":
            return "test-secret", "https://provider.test/v1", "environment"
        return None

    discover = AsyncMock(return_value=["discovered-model"])
    if discovery_fails:
        discover.side_effect = httpx.ConnectError("unavailable")
    monkeypatch.setattr(model_providers, "user_connection", connection)
    monkeypatch.setattr(model_providers, "discover_remote_models", discover)

    catalog = await model_providers.provider_catalog(db, "test-user")

    assert {provider.id for provider in catalog} == set(model_providers.PROVIDERS)
    configured = next(provider for provider in catalog if provider.id == "openai")
    assert configured.configured is True
    assert configured.connected_by == "environment"
    assert configured.models[0].id == "selected-private-model"
    assert len(configured.models) == (1 if discovery_fails else 2)
    assert all(provider.models == [] for provider in catalog if not provider.configured)
    assert "test-secret" not in str([provider.model_dump() for provider in catalog])
    discover.assert_awaited_once()


@pytest.mark.asyncio
async def test_catalog_overlaps_http_discovery_but_reads_connections_sequentially(monkeypatch):
    db = AsyncMock()
    db.scalar.return_value = None
    monkeypatch.setattr(model_providers, "discover_ollama_models", AsyncMock(return_value=[]))
    connection_read_active = False
    connection_reads = []

    async def connection(db, user_id, provider):
        nonlocal connection_read_active
        assert connection_read_active is False
        connection_read_active = True
        await asyncio.sleep(0)
        connection_reads.append(provider)
        connection_read_active = False
        if provider in {"openai", "gemini"}:
            return "test-secret", "https://provider.test/v1", "environment"
        return None

    started = set()
    both_started = asyncio.Event()

    async def discover(provider, api_key, base_url):
        assert connection_reads == [
            "openai",
            "anthropic",
            "gemini",
            "groq",
            "xai",
            "deepseek",
            "kimi",
            "openrouter",
            "custom",
        ]
        started.add(provider)
        if len(started) == 2:
            both_started.set()
        # This barrier can only open when both discoveries run concurrently.
        # The timeout bounds a failed test; no duration is used as an assertion.
        await asyncio.wait_for(both_started.wait(), timeout=5)
        return [f"{provider}-chat"]

    monkeypatch.setattr(model_providers, "user_connection", connection)
    monkeypatch.setattr(model_providers, "discover_remote_models", discover)

    catalog = await model_providers.provider_catalog(db, "test-user")

    assert started == {"openai", "gemini"}
    assert [provider.id for provider in catalog] == list(model_providers.PROVIDERS)
    assert catalog[2].models[0].id == "openai-chat"
    assert catalog[4].models[0].id == "gemini-chat"


@pytest.mark.asyncio
async def test_openai_discovery_filters_non_chat_and_prioritizes_latest(mock_provider_http):
    mock_provider_http(lambda request: httpx.Response(200, json={"data": [
        {"id": "text-embedding-3-small"},
        {"id": "whisper-1"},
        {"id": "dall-e-3"},
        {"id": "babbage-002"},
        {"id": "davinci-002"},
        {"id": "gpt-3.5-turbo-0301"},
        {"id": "gpt-4-0314"},
        {"id": "gpt-3.5-turbo"},
        {"id": "gpt-4-turbo"},
        {"id": "gpt-4o-mini"},
        {"id": "gpt-4o"},
        {"id": "o3-mini"},
        {"id": "o1"},
    ]}))

    models = await model_providers.discover_remote_models("openai", "test-secret", "https://api.openai.com/v1")

    # Non-chat models (embeddings, whisper, dall-e, legacy base) and dated snapshots are filtered out
    # Modern reasoning and flagship models (o3-mini, o1, gpt-4o, gpt-4o-mini) are prioritized first
    assert models == [
        "gpt-4o",
        "gpt-4o-mini",
        "o1",
        "o3-mini",
        "gpt-4-turbo",
        "gpt-3.5-turbo",
    ]
