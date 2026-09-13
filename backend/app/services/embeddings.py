import hashlib
import math
import re

import httpx

from ..config import settings


DIMENSIONS = 384


def _terms(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9][a-z0-9+#.-]*", text.lower())
    normalized = []
    for word in words:
        if len(word) > 5:
            for suffix in ("ing", "ed", "es", "s"):
                if word.endswith(suffix) and len(word) - len(suffix) >= 4:
                    word = word[: -len(suffix)]
                    break
        normalized.append(word)
    return normalized + [f"{a}_{b}" for a, b in zip(normalized, normalized[1:])]


def local_embedding(text: str) -> list[float]:
    vector = [0.0] * DIMENSIONS
    for term in _terms(text):
        digest = hashlib.blake2b(term.encode("utf-8"), digest_size=8).digest()
        index = int.from_bytes(digest[:4], "little") % DIMENSIONS
        sign = 1.0 if digest[4] & 1 else -1.0
        vector[index] += sign * (1.0 + min(len(term), 12) / 24)
    norm = math.sqrt(sum(value * value for value in vector)) or 1.0
    return [value / norm for value in vector]


async def embed_texts(texts: list[str]) -> list[list[float]]:
    provider = settings.embedding_provider.lower()
    if provider == "local":
        return [local_embedding(text) for text in texts]
    async with httpx.AsyncClient(timeout=90) as client:
        if provider == "ollama":
            results = []
            for text in texts:
                response = await client.post(
                    f"{settings.ollama_base_url.rstrip('/')}/api/embed",
                    json={"model": settings.embedding_model, "input": text},
                )
                response.raise_for_status()
                results.append(response.json()["embeddings"][0])
            return results
        base_url, api_key = _openai_embedding_credentials(provider)
        response = await client.post(
            f"{base_url.rstrip('/')}/embeddings",
            headers={"Authorization": f"Bearer {api_key}"},
            json={"model": settings.embedding_model, "input": texts},
        )
        response.raise_for_status()
        data = sorted(response.json()["data"], key=lambda item: item["index"])
        return [item["embedding"] for item in data]


def _openai_embedding_credentials(provider: str) -> tuple[str, str]:
    if provider == "openai":
        return settings.openai_base_url, settings.openai_api_key
    if provider == "openrouter":
        return "https://openrouter.ai/api/v1", settings.openrouter_api_key
    if provider == "custom":
        return settings.custom_base_url, settings.custom_api_key
    raise ValueError(f"Embedding provider '{provider}' is not supported")


def cosine_similarity(left: list[float], right: list[float]) -> float:
    if not left or not right or len(left) != len(right):
        return 0.0
    return sum(a * b for a, b in zip(left, right)) / (
        (math.sqrt(sum(a * a for a in left)) or 1.0) * (math.sqrt(sum(b * b for b in right)) or 1.0)
    )

