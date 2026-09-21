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
    "ai": ["ai", "artificial", "intelligence"],
    "ml": ["ml", "machine", "learning"],
    "dl": ["dl", "deep", "learning"],
    "rag": ["rag", "retrieval", "augmented", "generation"],
    "llm": ["llm", "llms", "language", "model", "models"],
    "llms": ["llm", "llms", "language", "model", "models"],
    "mlops": ["mlops", "machine", "learning", "operations", "pipeline"],
    "nlp": ["nlp", "natural", "language", "processing"],
}

PROFILE_KEYWORDS = {"resume", "cv", "curriculum", "vitae", "biodata", "profile", "portfolio"}


def is_profile_document(doc_name: str) -> bool:
    clean = re.sub(r"\.[a-zA-Z0-9]+$", "", doc_name).lower()
    tokens = set(re.findall(r"[a-z0-9]+", clean))
    return bool(tokens.intersection(PROFILE_KEYWORDS))


def is_conceptual_query(query: str) -> bool:
    q = query.strip().lower()
    return bool(
        re.match(
            r"^(what\s+is|what\s+are|what\s+does|explain|define|describe|how\s+does|how\s+do|overview\s+of|meaning\s+of|difference\s+between)\b",
            q,
        )
    )


def is_profile_query(query: str, doc_names: list[str] | None = None) -> bool:
    q = query.lower()
    tokens = set(tokenize(q))
    profile_markers = {
        "experience", "experiences", "skills", "skill", "resume", "cv", "candidate",
        "role", "roles", "history", "education", "degree", "certification", "certifications",
        "worked", "achievements", "employment", "career", "salary", "hired", "interview",
    }
    if tokens.intersection(profile_markers):
        return True
    if doc_names:
        for name in doc_names:
            if is_profile_document(name):
                clean = re.sub(r"\.[a-zA-Z0-9]+$", "", name).lower()
                name_tokens = {
                    t for t in re.findall(r"[a-z0-9]+", clean) if t not in PROFILE_KEYWORDS and t not in STOP_WORDS
                }
                if name_tokens and tokens.intersection(name_tokens):
                    return True
    return False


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


def document_title_tokens(document_name: str) -> list[str]:
    clean_name = re.sub(r"\.[a-zA-Z0-9]+$", "", document_name)
    words = re.findall(r"[a-z0-9][a-z0-9+#.-]*", clean_name.lower())
    normalized = [TYPO_MAP.get(w, w) for w in words]
    return [word for word in normalized if word not in STOP_WORDS]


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
    base_query_terms = tokenize(query)
    query_terms = get_query_terms(query)
    tokenized = [tokenize(chunk.content) for chunk, _ in rows]
    lexical_scores = _bm25(query_terms, tokenized)

    raw_results: list[RetrievedChunk] = []
    for (chunk, document_name), lexical in zip(rows, lexical_scores):
        embedding_list = [float(x) for x in chunk.embedding] if chunk.embedding is not None else []
        dense = float(max(0.0, cosine_similarity(query_vector, embedding_list)))
        exact_phrase_bonus = (
            0.15
            if (normalized_query and normalized_query in chunk.content.lower())
            or (query.lower() in chunk.content.lower())
            else 0.0
        )
        score = float(min(1.0, dense * 0.40 + float(lexical) * 0.60 + exact_phrase_bonus))
        raw_results.append(RetrievedChunk(chunk, document_name, score, dense, float(lexical)))

    # Document-Level Relevance & Topic Routing:
    # Evaluate which document(s) this inquiry genuinely belongs to.
    # Group results by document to compute document-level affinity.
    doc_chunks: dict[str, list[RetrievedChunk]] = {}
    doc_names: dict[str, str] = {}
    for item in raw_results:
        doc_chunks.setdefault(item.chunk.document_id, []).append(item)
        doc_names[item.chunk.document_id] = item.document_name

    doc_scores: dict[str, float] = {}
    query_term_set = set(base_query_terms)
    is_conceptual = is_conceptual_query(query)
    is_profile = is_profile_query(query, list(doc_names.values()))

    for doc_id, items in doc_chunks.items():
        doc_name = doc_names[doc_id]
        scores = sorted([it.score for it in items], reverse=True)
        max_chunk_score = scores[0] if scores else 0.0
        sample_size = min(3, len(scores))
        top_mean = sum(scores[:sample_size]) / sample_size if sample_size else 0.0

        title_tokens = set(document_title_tokens(doc_name))
        title_overlap = len(query_term_set.intersection(title_tokens))
        title_bonus = 0.35 * min(1.0, title_overlap / max(1, len(query_term_set))) if query_term_set else 0.0

        doc_score = max_chunk_score * 0.55 + top_mean * 0.25 + title_bonus

        # Intent-Document Validation:
        # If the inquiry is conceptual/technical definition ("what is AI?", "explain ML")
        # and not asking about a candidate/person, profile documents (resumes/CVs) that merely have
        # an incidental mention of an acronym in a certification or job history are excluded.
        if is_profile_document(doc_name):
            if is_conceptual and not is_profile:
                doc_score = 0.0
            elif is_profile:
                doc_score += 0.25

        doc_scores[doc_id] = doc_score

    best_doc_score = max(doc_scores.values(), default=0.0)

    # Dynamic Cross-Document Pruning:
    # If a document has strong affinity, secondary documents must achieve at least 60% of the best
    # document's score to prevent dragging in files that match only a single isolated word.
    doc_relevance_floor = max(0.20, 0.60 * best_doc_score)
    eligible_doc_ids = {
        doc_id
        for doc_id, d_score in doc_scores.items()
        if d_score >= doc_relevance_floor and max([it.score for it in doc_chunks[doc_id]], default=0.0) >= 0.15
    }

    if not eligible_doc_ids and best_doc_score > 0.0:
        # Fallback to the single highest-scoring document if strict threshold filtered everything
        best_doc_id = max(doc_scores, key=lambda k: doc_scores[k])
        eligible_doc_ids = {best_doc_id}

    # Neighbor window propagation on eligible documents:
    # Only strong anchor chunks (>= 0.40) propagate to immediate neighbors,
    # and the neighbor must have non-trivial contextual score.
    for doc_id in eligible_doc_ids:
        items = doc_chunks[doc_id]
        items.sort(key=lambda item: item.chunk.ordinal)
        base_scores = [item.score for item in items]
        for i in range(len(items)):
            boost = 0.0
            if i > 0 and base_scores[i - 1] >= 0.40 and items[i].score >= 0.08:
                boost = max(boost, base_scores[i - 1] * 0.65)
            if i < len(items) - 1 and base_scores[i + 1] >= 0.40 and items[i].score >= 0.08:
                boost = max(boost, base_scores[i + 1] * 0.65)
            if boost > items[i].score:
                items[i].score = min(1.0, float(boost))

    eligible_results = [item for item in raw_results if item.chunk.document_id in eligible_doc_ids]
    eligible_results.sort(
        key=lambda result: (result.score, result.lexical_score, result.dense_score), reverse=True
    )

    top_chunk_score = eligible_results[0].score if eligible_results else 0.0
    chunk_quality_floor = max(0.14, 0.35 * top_chunk_score)
    useful = [result for result in eligible_results if result.score >= chunk_quality_floor]
    selected = (useful or eligible_results[:3])[: settings.retrieval_k]

    # Present retrieved chunks in natural document order (document_id, ordinal)
    # so multi-chunk context flows coherently for the language model.
    selected.sort(key=lambda result: (result.chunk.document_id, result.chunk.ordinal))
    return selected
