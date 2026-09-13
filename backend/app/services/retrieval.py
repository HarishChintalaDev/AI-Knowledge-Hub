import math
import re
from collections import Counter
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import Chunk, Document, DocumentStatus
from .embeddings import cosine_similarity, embed_texts


STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how", "i", "in", "is", "it",
    "of", "on", "or", "that", "the", "this", "to", "was", "what", "when", "where", "which", "who", "with",
}

TYPO_MAP = {
    "skkils": "skills", "skils": "skills", "skiils": "skills", "skil": "skill",
    "experince": "experience", "experinces": "experience", "experiance": "experience", "exp": "experience", "work": "experience",
    "resum": "resume", "cv": "resume",
    "qyuurstion": "question", "qustion": "question", "anser": "answer", "answrs": "answer",
    "prorper": "proper", "propr": "proper", "prefect": "perfect", "perfet": "perfect",
    "acheieve": "achieve", "acheive": "achieve", "eduation": "education", "educaton": "education",
    "certificats": "certifications", "certifcate": "certificate",
    "projct": "projects", "projcts": "projects",
    "teh": "the", "hase": "has", "kigiev": "give", "shpul": "should", "askded": "asked",
}

INTENT_SYNONYMS = {
    "skills": ["skills", "skill", "technologies", "languages", "frontend", "backend", "automation", "testing", "api", "devops", "cloud", "database", "databases", "frameworks", "tools", "technical", "competencies", "programming", "architecture", "libraries"],
    "skill": ["skills", "skill", "technologies", "languages", "frontend", "backend", "automation", "testing", "api", "devops", "cloud", "database", "databases", "frameworks", "tools", "technical", "competencies", "programming", "architecture", "libraries"],
    "experience": ["experience", "experiences", "employment", "company", "role", "roles", "sdet", "engineer", "worked", "career", "history", "responsibilities", "job", "position"],
    "experiences": ["experience", "experiences", "employment", "company", "role", "roles", "sdet", "engineer", "worked", "career", "history", "responsibilities", "job", "position"],
    "education": ["education", "degree", "bachelor", "btech", "university", "college", "school", "academic", "institutions", "engineering"],
    "certifications": ["certifications", "certification", "credential", "credentials", "certified", "license", "licence", "courses"],
    "certification": ["certifications", "certification", "credential", "credentials", "certified", "license"],
    "projects": ["projects", "project", "architecture", "built", "developed", "designed", "implemented", "system"],
    "project": ["projects", "project", "architecture", "built", "developed", "designed", "implemented", "system"],
    "awards": ["awards", "award", "honors", "honor", "achievements", "achievement", "winner", "performer", "recognition"],
    "award": ["awards", "award", "honors", "honor", "achievements", "achievement", "winner", "performer", "recognition"],
}


def normalize_query_text(query: str) -> str:
    words = re.findall(r"[a-z0-9][a-z0-9+#.-]*", query.lower())
    return " ".join(TYPO_MAP.get(w, w) for w in words)


def tokenize(text: str) -> list[str]:
    raw_words = re.findall(r"[a-z0-9][a-z0-9+#.-]*", text.lower())
    normalized = [TYPO_MAP.get(w, w) for w in raw_words]
    return [word for word in normalized if word not in STOP_WORDS]


def get_query_terms(query: str) -> list[str]:
    base_terms = tokenize(query)
    expanded = list(base_terms)
    for term in base_terms:
        if term in INTENT_SYNONYMS:
            for syn in INTENT_SYNONYMS[term]:
                if syn not in expanded:
                    expanded.append(syn)
    return expanded


@dataclass
class RetrievedChunk:
    chunk: Chunk
    document_name: str
    score: float
    dense_score: float
    lexical_score: float


def _bm25(query_terms: list[str], documents: list[list[str]]) -> list[float]:
    if not documents:
        return []
    frequencies = Counter(term for terms in documents for term in set(terms))
    average_length = sum(map(len, documents)) / len(documents) or 1
    scores: list[float] = []
    for terms in documents:
        counts = Counter(terms)
        score = 0.0
        for term in query_terms:
            frequency = counts[term]
            if not frequency:
                continue
            inverse_frequency = math.log(1 + (len(documents) - frequencies[term] + 0.5) / (frequencies[term] + 0.5))
            denominator = frequency + 1.5 * (1 - 0.75 + 0.75 * len(terms) / average_length)
            score += inverse_frequency * frequency * 2.5 / denominator
        scores.append(score)
    peak = max(scores, default=0) or 1
    return [score / peak for score in scores]


async def retrieve(
    db: AsyncSession, workspace_id: str, query: str, document_ids: list[str] | None = None
) -> list[RetrievedChunk]:
    statement = (
        select(Chunk, Document.name)
        .join(Document, Document.id == Chunk.document_id)
        .where(Chunk.workspace_id == workspace_id, Document.status == DocumentStatus.ready)
    )
    if document_ids:
        statement = statement.where(Chunk.document_id.in_(document_ids))
    rows = (await db.execute(statement)).all()
    if not rows:
        return []

    normalized_query = normalize_query_text(query)
    query_vector = (await embed_texts([normalized_query or query]))[0]
    query_terms = get_query_terms(query)
    tokenized = [tokenize(chunk.content) for chunk, _ in rows]
    lexical_scores = _bm25(query_terms, tokenized)

    raw_results: list[RetrievedChunk] = []
    for (chunk, document_name), lexical in zip(rows, lexical_scores):
        embedding_list = [float(x) for x in chunk.embedding] if chunk.embedding is not None else []
        dense = float(max(0.0, cosine_similarity(query_vector, embedding_list)))
        exact_phrase_bonus = 0.15 if (normalized_query and normalized_query in chunk.content.lower()) or (query.lower() in chunk.content.lower()) else 0.0
        score = float(min(1.0, dense * 0.40 + float(lexical) * 0.60 + exact_phrase_bonus))
        raw_results.append(RetrievedChunk(chunk, document_name, score, dense, float(lexical)))

    # Neighbor window propagation:
    # If chunk ordinal N has high relevance (>= 0.22), its immediate neighbors N-1 and N+1
    # within the same document get a context continuity boost so contiguous lists/sections
    # split across chunks (e.g. skills or work history) are never truncated.
    doc_chunks: dict[str, list[RetrievedChunk]] = {}
    for item in raw_results:
        doc_chunks.setdefault(item.chunk.document_id, []).append(item)

    for doc_id, items in doc_chunks.items():
        items.sort(key=lambda item: item.chunk.ordinal)
        base_scores = [item.score for item in items]
        for i in range(len(items)):
            boost = 0.0
            # Preceding neighbor had high score -> this chunk continues the section
            if i > 0 and base_scores[i - 1] >= 0.22:
                boost = max(boost, base_scores[i - 1] * 0.72)
            # Following neighbor had high score -> this chunk starts the section
            if i < len(items) - 1 and base_scores[i + 1] >= 0.22:
                boost = max(boost, base_scores[i + 1] * 0.72)
            if boost > items[i].score:
                items[i].score = min(1.0, float(boost))

    # Sort candidates by overall score descending
    raw_results.sort(key=lambda result: (result.score, result.lexical_score, result.dense_score), reverse=True)

    # Filter out irrelevant noise (minimal floor) and take top k
    useful = [result for result in raw_results if result.score >= 0.008]
    selected = (useful or raw_results)[: settings.retrieval_k]

    # Present retrieved chunks in natural document order (document_id, ordinal)
    # so multi-chunk context flows coherently for the language model.
    selected.sort(key=lambda result: (result.chunk.document_id, result.chunk.ordinal))
    return selected
