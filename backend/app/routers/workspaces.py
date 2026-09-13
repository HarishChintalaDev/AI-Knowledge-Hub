import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import get_current_user, require_admin, require_membership, slugify
from ..database import get_db
from ..models import Membership, Role, User, Workspace
from ..schemas import MemberAdd, MemberOut, RoleChange, WorkspaceCreate, WorkspaceOut


router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.get("", response_model=list[WorkspaceOut])
async def list_workspaces(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> list[WorkspaceOut]:
    rows = (
        await db.execute(
            select(Workspace, Membership.role)
            .join(Membership, Membership.workspace_id == Workspace.id)
            .where(Membership.user_id == user.id)
            .order_by(Workspace.is_personal.desc(), Workspace.name)
        )
    ).all()
    result = []
    for workspace, role in rows:
        count = await db.scalar(select(func.count(Membership.id)).where(Membership.workspace_id == workspace.id))
        result.append(
            WorkspaceOut(
                id=workspace.id,
                name=workspace.name,
                slug=workspace.slug,
                allowed_domain=workspace.allowed_domain,
                is_personal=workspace.is_personal,
                role=role,
                member_count=count or 0,
            )
        )
    return result


@router.post("", response_model=WorkspaceOut, status_code=status.HTTP_201_CREATED)
async def create_workspace(
    payload: WorkspaceCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> WorkspaceOut:
    domain = payload.allowed_domain.lower().strip().lstrip("@") if payload.allowed_domain else None
    workspace = Workspace(
        name=payload.name.strip(),
        slug=f"{slugify(payload.name)}-{uuid.uuid4().hex[:8]}",
        allowed_domain=domain or None,
        is_personal=False,
    )
    db.add(workspace)
    await db.flush()
    db.add(Membership(user_id=user.id, workspace_id=workspace.id, role=Role.owner))
    await db.commit()
    return WorkspaceOut(
        id=workspace.id,
        name=workspace.name,
        slug=workspace.slug,
        allowed_domain=workspace.allowed_domain,
        is_personal=workspace.is_personal,
        role=Role.owner,
        member_count=1,
    )


@router.get("/{workspace_id}/members", response_model=list[MemberOut])
async def list_members(
    workspace_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[MemberOut]:
    await require_membership(db, user.id, workspace_id)
    rows = (
        await db.execute(
            select(Membership, User).join(User, User.id == Membership.user_id).where(Membership.workspace_id == workspace_id)
        )
    ).all()
    return [
        MemberOut(id=membership.id, user_id=member.id, name=member.name, email=member.email, role=membership.role)
        for membership, member in rows
    ]


@router.post("/{workspace_id}/members", response_model=MemberOut, status_code=status.HTTP_201_CREATED)
async def add_member(
    workspace_id: str,
    payload: MemberAdd,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MemberOut:
    await require_admin(db, current_user.id, workspace_id)
    if payload.role == Role.owner:
        raise HTTPException(status_code=400, detail="Use an explicit ownership-transfer workflow to assign the owner role")
    workspace = await db.get(Workspace, workspace_id)
    member = await db.scalar(select(User).where(User.email == payload.email.lower().strip()))
    if not member:
        raise HTTPException(status_code=404, detail="The user must register before being added")
    if workspace and workspace.allowed_domain and not member.email.endswith(f"@{workspace.allowed_domain}"):
        raise HTTPException(status_code=400, detail=f"Only @{workspace.allowed_domain} accounts may join")
    existing = await db.scalar(
        select(Membership).where(Membership.workspace_id == workspace_id, Membership.user_id == member.id)
    )
    if existing:
        raise HTTPException(status_code=409, detail="This user is already a member")
    membership = Membership(workspace_id=workspace_id, user_id=member.id, role=payload.role)
    db.add(membership)
    await db.commit()
    return MemberOut(id=membership.id, user_id=member.id, name=member.name, email=member.email, role=membership.role)


@router.patch("/{workspace_id}/members/{membership_id}", response_model=MemberOut)
async def change_member_role(
    workspace_id: str,
    membership_id: str,
    payload: RoleChange,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MemberOut:
    current_membership = await require_admin(db, current_user.id, workspace_id)
    membership = await db.get(Membership, membership_id)
    if not membership or membership.workspace_id != workspace_id:
        raise HTTPException(status_code=404, detail="Membership not found")
    if membership.role == Role.owner or payload.role == Role.owner:
        raise HTTPException(status_code=400, detail="The workspace owner role cannot be changed here")
    member = await db.get(User, membership.user_id)
    membership.role = payload.role
    await db.commit()
    return MemberOut(id=membership.id, user_id=member.id, name=member.name, email=member.email, role=membership.role)
