import re
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import get_current_user, require_membership
from ..config import settings
from ..database import get_db
from ..models import Document, DocumentStatus, Role, User
from ..schemas import DocumentOut
from ..services.ingestion import ingest_document


router = APIRouter(prefix="/documents", tags=["Documents"])
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md", ".csv"}


@router.get("", response_model=list[DocumentOut])
async def list_documents(
    workspace_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[Document]:
    await require_membership(db, user.id, workspace_id)
    return list(
        (
            await db.scalars(
                select(Document).where(Document.workspace_id == workspace_id).order_by(Document.created_at.desc())
            )
        ).all()
    )


@router.post("", response_model=DocumentOut, status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    background_tasks: BackgroundTasks,
    workspace_id: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Document:
    await require_membership(db, user.id, workspace_id)
    original_name = Path(file.filename or "document").name
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Upload a PDF, DOCX, TXT, MD, or CSV file")
    content = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded file is empty")
    if len(content) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Files must be {settings.max_upload_mb} MB or smaller")
    safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "-", Path(original_name).stem)[:80] or "document"
    path = settings.upload_dir / f"{uuid.uuid4().hex}-{safe_stem}{extension}"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    document = Document(
        workspace_id=workspace_id,
        uploaded_by=user.id,
        name=original_name[:255],
        content_type=file.content_type or "application/octet-stream",
        size_bytes=len(content),
        file_path=str(path.resolve()),
        status=DocumentStatus.queued,
    )
    db.add(document)
    await db.commit()
    await db.refresh(document)
    background_tasks.add_task(ingest_document, document.id)
    return document


@router.post("/{document_id}/retry", response_model=DocumentOut, status_code=status.HTTP_202_ACCEPTED)
async def retry_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Document:
    document = await db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    membership = await require_membership(db, user.id, document.workspace_id)
    if document.uploaded_by != user.id and membership.role not in (Role.owner, Role.admin):
        raise HTTPException(status_code=403, detail="Only the uploader or a workspace admin can re-index this document")
    document.status = DocumentStatus.queued
    document.error = None
    await db.commit()
    background_tasks.add_task(ingest_document, document.id)
    return document


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> None:
    document = await db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    membership = await require_membership(db, user.id, document.workspace_id)
    if document.uploaded_by != user.id and membership.role not in (Role.owner, Role.admin):
        raise HTTPException(status_code=403, detail="Only the uploader or a workspace admin can delete this document")
    path = Path(document.file_path)
    await db.delete(document)
    await db.commit()
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass
