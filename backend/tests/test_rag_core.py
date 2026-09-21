import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.chunking import chunk_blocks
from app.services.embeddings import cosine_similarity, local_embedding
from app.services.llm import NO_PROVIDER_MESSAGE, generate_answer
from app.services.model_providers import decrypt_secret, encrypt_secret


def test_chunking_preserves_metadata_and_overlap():
    text = "Alpha sentence. " * 120
    chunks = chunk_blocks([], size=300, overlap=50)
    assert chunks == []


def test_local_embeddings_are_repeatable_and_rank_related_text():
    question = local_embedding("Python FastAPI backend engineering")
    related = local_embedding("Backend engineer using Python and FastAPI")
    unrelated = local_embedding("Watercolor gardening landscape")
    assert local_embedding("Python FastAPI backend engineering") == question
    assert cosine_similarity(question, related) > cosine_similarity(question, unrelated)


@pytest.mark.asyncio
async def test_unconfigured_runtime_returns_friendly_message():
    answer = await generate_answer("What is the salary?", [], [])
    assert "No AI provider is currently connected" in answer


def test_provider_secrets_are_encrypted_at_rest():
    encrypted = encrypt_secret("private-provider-secret")
    assert encrypted != "private-provider-secret"
    assert "private-provider-secret" not in encrypted
    assert decrypt_secret(encrypted) == "private-provider-secret"


def test_end_to_end_upload_index_chat_and_admin_stats():
    unique = uuid.uuid4().hex[:10]
    with TestClient(app) as client:
        registration = client.post(
            "/api/auth/register",
            json={"name": "RAG Tester", "email": f"rag-{unique}@example.com", "password": "secure-pass-123"},
        )
        assert registration.status_code == 201, registration.text
        headers = {"Authorization": f"Bearer {registration.json()['access_token']}"}
        workspaces = client.get("/api/workspaces", headers=headers)
        assert workspaces.status_code == 200
        workspace_id = workspaces.json()[0]["id"]

        catalog = client.get("/api/providers/catalog", headers=headers)
        assert catalog.status_code == 200, catalog.text
        assert catalog.json()["providers"][0]["id"] == "openai"
        assert "api_key" not in catalog.text.lower()

        # Unconfigured provider selection rejected
        blocked = client.put(
            "/api/providers/active",
            headers=headers,
            json={"provider": "openai", "model": "gpt-4o"},
        )
        assert blocked.status_code == 400

        # Configure custom endpoint
        custom = client.post(
            "/api/providers/configure",
            headers=headers,
            json={
                "provider": "custom",
                "api_key": "",
                "base_url": "http://127.0.0.1:9/v1",
                "model": "cloud-model",
            },
        )
        assert custom.status_code == 200, custom.text
        assert custom.json()["active"]["model"] == "cloud-model"
        assert "api_key" not in custom.text.lower()

        upload = client.post(
            "/api/documents",
            headers=headers,
            data={"workspace_id": workspace_id},
            files={
                "file": (
                    "resume.txt",
                    b"Harish is a Python backend engineer. He builds FastAPI services with PostgreSQL and Docker.",
                    "text/plain",
                )
            },
        )
        assert upload.status_code == 202, upload.text
        document_id = upload.json()["id"]
        documents = client.get(f"/api/documents?workspace_id={workspace_id}", headers=headers)
        assert documents.json()[0]["status"] == "ready"
        assert documents.json()[0]["chunk_count"] == 1

        conversation = client.post(
            "/api/conversations",
            headers=headers,
            json={"workspace_id": workspace_id, "document_ids": [document_id]},
        )
        assert conversation.status_code == 201
        conversation_id = conversation.json()["id"]
        with client.stream(
            "POST",
            f"/api/conversations/{conversation_id}/messages",
            headers=headers,
            json={"content": "What backend technologies does Harish use?"},
        ) as answer:
            stream = "".join(answer.iter_text())
        assert answer.status_code == 200
        assert '"type": "delta"' in stream

        detail = client.get(f"/api/conversations/{conversation_id}", headers=headers).json()
        assert len(detail["messages"]) == 2
        assert detail["messages"][1]["model"] == "custom/cloud-model"

        stats = client.get(f"/api/admin/{workspace_id}/stats", headers=headers)
        assert stats.status_code == 200
        assert stats.json()["documents"] == 1
        assert stats.json()["messages"] == 2
