import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import create_access_token, get_current_user, hash_password, slugify, verify_password
from ..database import get_db
from ..models import Membership, Role, User, Workspace
from ..schemas import AuthResponse, LoginRequest, RegisterRequest, UserOut


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    email = payload.email.lower().strip()
    if await db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(name=payload.name.strip(), email=email, password_hash=hash_password(payload.password))
    db.add(user)
    await db.flush()
    workspace = Workspace(
        name=f"{user.name}'s workspace",
        slug=f"{slugify(user.name)}-{uuid.uuid4().hex[:8]}",
        is_personal=True,
    )
    db.add(workspace)
    await db.flush()
    db.add(Membership(user_id=user.id, workspace_id=workspace.id, role=Role.owner))

    domain = email.rsplit("@", 1)[-1]
    organizations = (
        await db.scalars(
            select(Workspace).where(Workspace.allowed_domain == domain, Workspace.is_personal.is_(False))
        )
    ).all()
    for organization in organizations:
        db.add(Membership(user_id=user.id, workspace_id=organization.id, role=Role.member))
    await db.commit()
    await db.refresh(user)
    return AuthResponse(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    user = await db.scalar(select(User).where(User.email == payload.email.lower().strip()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is inactive")
    return AuthResponse(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> User:
    return user

