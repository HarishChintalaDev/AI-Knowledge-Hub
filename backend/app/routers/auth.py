import base64
import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import create_access_token, get_current_user, hash_password, slugify, verify_password
from ..database import get_db
from ..models import Membership, Role, User, Workspace
from ..schemas import (
    AuthResponse,
    GoogleAuthRequest,
    LoginRequest,
    RegisterRequest,
    SSOLoginRequest,
    SSOLookupRequest,
    SSOLookupResponse,
    UserOut,
)


router = APIRouter(prefix="/auth", tags=["Authentication"])


def _decode_google_jwt(credential: str) -> dict:
    try:
        parts = credential.strip().split(".")
        if len(parts) >= 2:
            padded = parts[1] + "=" * ((4 - len(parts[1]) % 4) % 4)
            return json.loads(base64.urlsafe_b64decode(padded.encode()))
    except Exception:
        pass
    return {}


async def _auto_join_domain_organizations(db: AsyncSession, user: User, domain: str) -> None:
    organizations = (
        await db.scalars(
            select(Workspace).where(Workspace.allowed_domain == domain, Workspace.is_personal.is_(False))
        )
    ).all()
    for organization in organizations:
        existing_membership = await db.scalar(
            select(Membership).where(
                Membership.user_id == user.id, Membership.workspace_id == organization.id
            )
        )
        if not existing_membership:
            db.add(Membership(user_id=user.id, workspace_id=organization.id, role=Role.member))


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
    await _auto_join_domain_organizations(db, user, domain)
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


@router.post("/google", response_model=AuthResponse)
async def google_auth(payload: GoogleAuthRequest, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    email = (payload.email or "").strip().lower()
    name = (payload.name or "").strip()

    if payload.credential:
        claims = _decode_google_jwt(payload.credential)
        if claims:
            if not email and claims.get("email"):
                email = str(claims["email"]).strip().lower()
            if not name and claims.get("name"):
                name = str(claims["name"]).strip()

    if not email:
        raise HTTPException(status_code=400, detail="Google email could not be determined")

    if not name:
        name = email.split("@")[0].replace(".", " ").replace("_", " ").title() or "Google User"

    user = await db.scalar(select(User).where(User.email == email))
    if user:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="This account is inactive")
    else:
        user = User(name=name, email=email, password_hash=hash_password(uuid.uuid4().hex))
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
    await _auto_join_domain_organizations(db, user, domain)
    await db.commit()
    await db.refresh(user)
    return AuthResponse(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/sso/lookup", response_model=SSOLookupResponse)
async def sso_lookup(payload: SSOLookupRequest, db: AsyncSession = Depends(get_db)) -> SSOLookupResponse:
    raw = payload.domain_or_email.strip().lower()
    domain = raw.rsplit("@", 1)[-1]

    organization = await db.scalar(
        select(Workspace).where(Workspace.allowed_domain == domain, Workspace.is_personal.is_(False))
    )
    if not organization:
        return SSOLookupResponse(exists=False, domain=domain, organization_name=None, member_count=0)

    count = await db.scalar(
        select(func.count(Membership.id)).where(Membership.workspace_id == organization.id)
    ) or 0

    return SSOLookupResponse(
        exists=True,
        domain=domain,
        organization_name=organization.name,
        member_count=count,
    )


@router.post("/sso/login", response_model=AuthResponse)
async def sso_login(payload: SSOLoginRequest, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    email = payload.email.strip().lower()
    domain = email.rsplit("@", 1)[-1]

    organization = await db.scalar(
        select(Workspace).where(Workspace.allowed_domain == domain, Workspace.is_personal.is_(False))
    )
    if not organization:
        raise HTTPException(
            status_code=404,
            detail=f"No organization workspace is registered for domain '@{domain}'. Please contact your organization administrator.",
        )

    user = await db.scalar(select(User).where(User.email == email))
    if user:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="This account is inactive")
    else:
        name = (payload.name or "").strip()
        if not name:
            name = email.split("@")[0].replace(".", " ").replace("_", " ").title() or "Team Member"
        user = User(name=name, email=email, password_hash=hash_password(uuid.uuid4().hex))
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

    await _auto_join_domain_organizations(db, user, domain)
    await db.commit()
    await db.refresh(user)
    return AuthResponse(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)) -> User:
    return user

