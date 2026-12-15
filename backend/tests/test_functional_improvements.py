import json
import uuid

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import llm
from app.services.model_providers import ModelRuntime


def test_conversation_rename_and_scope_preservation():
    unique = uuid.uuid4().hex[:8]
    with TestClient(app) as client:
        reg = client.post(
            "/api/auth/register",
            json={"name": "Rename User", "email": f"rename-{unique}@example.com", "password": "Password123!"},
        )
        assert reg.status_code == 201
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        ws_id = client.get("/api/workspaces", headers=headers).json()[0]["id"]

        upload = client.post(
            "/api/documents",
            headers=headers,
            data={"workspace_id": ws_id},
            files={"file": ("notes.txt", b"Enterprise RAG architecture notes.", "text/plain")},
        )
        assert upload.status_code == 202
        doc_id = upload.json()["id"]

        conv = client.post(
            "/api/conversations",
            headers=headers,
            json={"workspace_id": ws_id, "title": "New chat", "document_ids": [doc_id]},
        )
        assert conv.status_code == 201
        conv_id = conv.json()["id"]

        # Rename without wiping document_ids
        renamed = client.patch(
            f"/api/conversations/{conv_id}",
            headers=headers,
            json={"title": "Architecture Review"},
        )
        assert renamed.status_code == 200
        assert renamed.json()["title"] == "Architecture Review"
        assert renamed.json()["document_ids"] == [doc_id]

        # Blank title is rejected
        blank = client.patch(
            f"/api/conversations/{conv_id}",
            headers=headers,
            json={"title": "   "},
        )
        assert blank.status_code == 400


def test_reasoning_models_omit_temperature():
    assert llm._supports_temperature("o1") is False
    assert llm._supports_temperature("o3-mini") is False
    assert llm._supports_temperature("openai/o3-mini") is False
    assert llm._supports_temperature("gpt-4o") is True
    assert llm._supports_temperature("llama-3.3-70b-versatile") is True


@pytest.mark.asyncio
async def test_stream_answer_handles_empty_choices_and_native_gemini_anthropic(monkeypatch):
    client_class = httpx.AsyncClient

    # 1. OpenAI-compatible with usage chunk (empty choices) and o3-mini without temperature
    def openai_handler(request):
        body = json.loads(request.content.decode())
        assert "temperature" not in body
        sse = (
            'data: {"choices": []}\n\n'
            'data: {"choices": [{"delta": {"content": "Hello "}}]}\n\n'
            'data: {"choices": [{"delta": {"content": "world"}}]}\n\n'
            "data: [DONE]\n\n"
        )
        return httpx.Response(200, text=sse, headers={"content-type": "text/event-stream"})

    monkeypatch.setattr(
        llm.httpx,
        "AsyncClient",
        lambda **kwargs: client_class(transport=httpx.MockTransport(openai_handler), **kwargs),
    )
    tokens = [t async for t in llm.stream_answer("hi", [], [], ModelRuntime("openai", "o3-mini", "sk-test", "https://api.test/v1"))]
    assert "".join(tokens) == "Hello world"

    # 2. Gemini native SSE streaming
    def gemini_handler(request):
        assert request.url.params.get("alt") == "sse"
        sse = (
            'data: {"candidates": [{"content": {"parts": [{"text": "Gemini "}]}}]}\n\n'
            'data: {"candidates": [{"content": {"parts": [{"text": "stream"}]}}]}\n\n'
        )
        return httpx.Response(200, text=sse, headers={"content-type": "text/event-stream"})

    monkeypatch.setattr(
        llm.httpx,
        "AsyncClient",
        lambda **kwargs: client_class(transport=httpx.MockTransport(gemini_handler), **kwargs),
    )
    tokens = [t async for t in llm.stream_answer("hi", [], [], ModelRuntime("gemini", "gemini-2.5-flash", "g-key", "https://gem.test/v1beta"))]
    assert "".join(tokens) == "Gemini stream"

    # 3. Anthropic native SSE streaming
    def anthropic_handler(request):
        body = json.loads(request.content.decode())
        assert body["stream"] is True
        sse = (
            'event: content_block_delta\n'
            'data: {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Claude "}}\n\n'
            'data: {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "stream"}}\n\n'
        )
        return httpx.Response(200, text=sse, headers={"content-type": "text/event-stream"})

    monkeypatch.setattr(
        llm.httpx,
        "AsyncClient",
        lambda **kwargs: client_class(transport=httpx.MockTransport(anthropic_handler), **kwargs),
    )
    tokens = [t async for t in llm.stream_answer("hi", [], [], ModelRuntime("anthropic", "claude-3-7-sonnet-20250219", "a-key", "https://ant.test/v1"))]
    assert "".join(tokens) == "Claude stream"
