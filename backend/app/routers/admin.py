from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import get_current_user, require_admin
from ..database import get_db
from ..models import Conversation, Document, DocumentStatus, Membership, Message, User
from ..schemas import StatsOut


router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/{workspace_id}/stats", response_model=StatsOut)
async def stats(
    workspace_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> StatsOut:
    await require_admin(db, user.id, workspace_id)
    users = await db.scalar(select(func.count(Membership.id)).where(Membership.workspace_id == workspace_id)) or 0
    active_users = (
        await db.scalar(
            select(func.count(Membership.id))
            .join(User, User.id == Membership.user_id)
            .where(Membership.workspace_id == workspace_id, User.is_active.is_(True))
        )
        or 0
    )
    documents = await db.scalar(select(func.count(Document.id)).where(Document.workspace_id == workspace_id)) or 0
    failed = (
        await db.scalar(
            select(func.count(Document.id)).where(
                Document.workspace_id == workspace_id, Document.status == DocumentStatus.failed
            )
        )
        or 0
    )
    conversations = (
        await db.scalar(select(func.count(Conversation.id)).where(Conversation.workspace_id == workspace_id)) or 0
    )
    messages = (
        await db.scalar(
            select(func.count(Message.id)).join(Conversation).where(Conversation.workspace_id == workspace_id)
        )
        or 0
    )
    return StatsOut(
        users=users,
        active_users=active_users,
        pending_users=0,
        documents=documents,
        failed_documents=failed,
        conversations=conversations,
        messages=messages,
    )

