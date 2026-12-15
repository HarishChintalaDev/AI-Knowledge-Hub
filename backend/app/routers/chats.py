import json
import logging
import re
import sys
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

# Ensure backend root is in sys.path for direct execution or IDE resolution
_backend_root = str(Path(__file__).resolve().parents[2])
if _backend_root not in sys.path:
    sys.path.insert(0, _backend_root)

try:
    from ..auth import get_current_user, require_membership
    from ..database import SessionLocal, get_db
    from ..models import Conversation, Document, Message, User
    from ..schemas import ChatRequest, ConversationCreate, ConversationDetail, ConversationOut, ConversationUpdate
    from ..services.llm import normalize_citations, stream_answer
    from ..services.model_providers import ModelRuntime, resolve_runtime
    from ..services.retrieval import retrieve
except (ImportError, ValueError):
    from app.auth import get_current_user, require_membership
    from app.database import SessionLocal, get_db
    from app.models import Conversation, Document, Message, User
    from app.schemas import ChatRequest, ConversationCreate, ConversationDetail, ConversationOut, ConversationUpdate
    from app.services.llm import normalize_citations, stream_answer
    from app.services.model_providers import ModelRuntime, resolve_runtime
    from app.services.retrieval import retrieve

logger = logging.getLogger(__name__)


router = APIRouter(prefix="/conversations", tags=["Chat"])


async def _owned_conversation(db: AsyncSession, conversation_id: str, user_id: str) -> Conversation:
    conversation = await db.scalar(
        select(Conversation).options(selectinload(Conversation.messages)).where(Conversation.id == conversation_id)
    )
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await require_membership(db, user_id, conversation.workspace_id)
    if conversation.user_id != user_id:
        raise HTTPException(status_code=403, detail="This conversation is private to its creator")
    return conversation


@router.get("", response_model=list[ConversationOut])
async def list_conversations(
    workspace_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[Conversation]:
    await require_membership(db, user.id, workspace_id)
    return list(
        (
            await db.scalars(
                select(Conversation)
                .where(Conversation.workspace_id == workspace_id, Conversation.user_id == user.id)
                .order_by(Conversation.updated_at.desc())
            )
        ).all()
    )


@router.post("", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
async def create_conversation(
    payload: ConversationCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> Conversation:
    await require_membership(db, user.id, payload.workspace_id)
    if payload.document_ids:
        count = len(
            (
                await db.scalars(
                    select(Document.id).where(
                        Document.workspace_id == payload.workspace_id, Document.id.in_(payload.document_ids)
                    )
                )
            ).all()
        )
        if count != len(set(payload.document_ids)):
            raise HTTPException(status_code=400, detail="One or more selected documents are unavailable")
    conversation = Conversation(
        workspace_id=payload.workspace_id,
        user_id=user.id,
        title=payload.title.strip()[:180] or "New chat",
        document_ids=list(dict.fromkeys(payload.document_ids or [])),
    )
    db.add(conversation)
    await db.commit()
    await db.refresh(conversation)
    return conversation


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(
    conversation_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> Conversation:
    return await _owned_conversation(db, conversation_id, user.id)


@router.patch("/{conversation_id}", response_model=ConversationDetail)
async def update_conversation_scope(
    conversation_id: str,
    payload: ConversationUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Conversation:
    conversation = await _owned_conversation(db, conversation_id, user.id)
    if payload.document_ids is not None:
        if payload.document_ids:
            count = len(
                (
                    await db.scalars(
                        select(Document.id).where(
                            Document.workspace_id == conversation.workspace_id, Document.id.in_(payload.document_ids)
                        )
                    )
                ).all()
            )
            if count != len(set(payload.document_ids)):
                raise HTTPException(status_code=400, detail="One or more selected documents are unavailable")
        conversation.document_ids = list(dict.fromkeys(payload.document_ids))
    if payload.title is not None:
        clean_title = re.sub(r"\s+", " ", payload.title).strip()[:180]
        if not clean_title:
            raise HTTPException(status_code=400, detail="Conversation title cannot be empty")
        conversation.title = clean_title
    await db.commit()
    await db.refresh(conversation)
    return conversation


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def delete_all_conversations(
    workspace_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> None:
    await require_membership(db, user.id, workspace_id)
    conversations = (
        await db.scalars(
            select(Conversation).where(
                Conversation.workspace_id == workspace_id, Conversation.user_id == user.id
            )
        )
    ).all()
    for conversation in conversations:
        await db.delete(conversation)
    await db.commit()


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> None:
    conversation = await _owned_conversation(db, conversation_id, user.id)
    await db.delete(conversation)
    await db.commit()


@router.post("/{conversation_id}/messages")
async def send_message(
    conversation_id: str,
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    conversation = await _owned_conversation(db, conversation_id, user.id)
    history = [{"role": message.role, "content": message.content} for message in conversation.messages[-6:]]
    user_message = Message(conversation_id=conversation.id, role="user", content=payload.content.strip(), citations=[])
    db.add(user_message)
    if conversation.title == "New chat":
        conversation.title = re.sub(r"\s+", " ", payload.content).strip()[:64]
    runtime = await resolve_runtime(db, user.id)
    await db.commit()

    assistant_message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content="",
        citations=[],
        model=runtime.label,
    )
    db.add(assistant_message)
    await db.commit()
    await db.refresh(assistant_message)

    async def events():
        parts: list[str] = []
        citations: list[dict] = []
        results = []
        used_runtime = runtime
        async with SessionLocal() as stream_db:
            try:
                results = await retrieve(
                    stream_db, conversation.workspace_id, payload.content, conversation.document_ids
                )
                citations = [
                    {
                        "index": index,
                        "chunk_id": result.chunk.id,
                        "document_id": result.chunk.document_id,
                        "document_name": result.document_name,
                        "page": result.chunk.page,
                        "section": result.chunk.section,
                        "excerpt": result.chunk.content[:420],
                        "score": round(float(result.score), 4),
                    }
                    for index, result in enumerate(results, start=1)
                ]
                metadata = {
                    "type": "metadata",
                    "message_id": assistant_message.id,
                    "citations": citations,
                    "model": runtime.label,
                }
                yield f"data: {json.dumps(metadata)}\n\n"
                async for token in stream_answer(payload.content, results, history, runtime):
                    parts.append(token)
                    yield f"data: {json.dumps({'type': 'delta', 'content': token})}\n\n"
            except Exception as exc:
                logger.exception("Chat generation failed: %s", exc)
                if not parts:
                    failure = "The AI provider could not complete this response. Please check your API key, rate limits, or quota in Model Settings."
                    parts.append(failure)
                    yield f"data: {json.dumps({'type': 'delta', 'content': failure})}\n\n"
            finally:
                stored_message = await stream_db.get(Message, assistant_message.id)
                if stored_message:
                    final_content = normalize_citations("".join(parts)).strip()
                    stored_message.content = final_content

                    # Parse citations actually referenced in the answer (e.g. [1], [2], [1, 2])
                    cited_indices: set[int] = set()
                    for block in re.findall(r"\[([0-9,\s–-]+)\]", final_content):
                        for part in re.split(r"[,–\s-]+", block):
                            if part.isdigit():
                                cited_indices.add(int(part))

                    if cited_indices:
                        verified_citations = [c for c in citations if c["index"] in cited_indices]
                    else:
                        # Fallback to top-scoring citations if model answered descriptively without numbers
                        verified_citations = [c for c in citations if c.get("score", 0) >= 0.20][:5] or citations[:2]

                    stored_message.citations = verified_citations
                    stored_message.model = used_runtime.label
                    await stream_db.commit()

                    # Emit citations event to notify frontend of verified source pruning
                    yield f"data: {json.dumps({'type': 'citations', 'citations': verified_citations})}\n\n"
        yield f"data: {json.dumps({'type': 'done'})}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
