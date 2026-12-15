from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import update

from .config import settings
from .database import SessionLocal, initialize_database
from .models import Document, DocumentStatus
from .routers import admin, auth, chats, documents, providers, workspaces


async def _recover_interrupted_documents() -> None:
    """Mark any documents left mid-indexing from an interrupted process so users can retry."""
    async with SessionLocal() as db:
        await db.execute(
            update(Document)
            .where(Document.status.in_([DocumentStatus.queued, DocumentStatus.indexing]))
            .values(
                status=DocumentStatus.failed,
                error="Indexing was interrupted by a server restart. Click retry to re-index.",
            )
        )
        await db.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    await initialize_database()
    await _recover_interrupted_documents()
    yield


app = FastAPI(
    title=settings.app_name,
    description="Secure multi-workspace document intelligence and grounded RAG API",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.frontend_origin.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(workspaces.router, prefix="/api")
app.include_router(documents.router, prefix="/api")
app.include_router(chats.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(providers.router, prefix="/api")


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "service": settings.app_name, "version": "1.0.0"}
