import re
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .database import get_db
from .models import Membership, Role, User


password_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return password_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return password_context.verify(password, password_hash)


def create_access_token(user_id: str) -> str:
    expires = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return jwt.encode({"sub": user_id, "exp": expires}, settings.jwt_secret, algorithm="HS256")


def slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return cleaned[:100] or "workspace"


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: AsyncSession = Depends(get_db),
) -> User:
    unauthorized = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
    if not credentials:
        raise unauthorized
    try:
        payload = jwt.decode(credentials.credentials, settings.jwt_secret, algorithms=["HS256"])
        user_id = payload.get("sub")
        if not user_id:
            raise unauthorized
    except JWTError as error:
        raise unauthorized from error
    user = await db.get(User, user_id)
    if not user or not user.is_active:
        raise unauthorized
    return user


async def require_membership(db: AsyncSession, user_id: str, workspace_id: str) -> Membership:
    membership = await db.scalar(
        select(Membership).where(Membership.user_id == user_id, Membership.workspace_id == workspace_id)
    )
    if not membership:
        raise HTTPException(status_code=403, detail="You do not have access to this workspace")
    return membership


async def require_admin(db: AsyncSession, user_id: str, workspace_id: str) -> Membership:
    membership = await require_membership(db, user_id, workspace_id)
    if membership.role not in (Role.owner, Role.admin):
        raise HTTPException(status_code=403, detail="Workspace admin access required")
    return membership


async def require_owner(db: AsyncSession, user_id: str, workspace_id: str) -> Membership:
    membership = await require_membership(db, user_id, workspace_id)
    if membership.role != Role.owner:
        raise HTTPException(status_code=403, detail="Workspace owner access required")
    return membership

