from pathlib import Path

from sqlalchemy import delete

from ..config import settings
from ..database import SessionLocal
from ..models import Chunk, Document, DocumentStatus
from .chunking import chunk_blocks
from .embeddings import embed_texts
from .parsers import parse_document


async def ingest_document(document_id: str) -> None:
    async with SessionLocal() as db:
        document = await db.get(Document, document_id)
        if not document:
            return
        try:
            document.status = DocumentStatus.indexing
            document.error = None
            await db.commit()
            blocks = parse_document(Path(document.file_path), Path(document.name).suffix)
            chunks = chunk_blocks(blocks, settings.chunk_size, settings.chunk_overlap)
            if not chunks:
                raise ValueError("No indexable content was found")
            embeddings: list[list[float]] = []
            for start in range(0, len(chunks), 32):
                embeddings.extend(await embed_texts([chunk.content for chunk in chunks[start : start + 32]]))
            await db.execute(delete(Chunk).where(Chunk.document_id == document.id))
            db.add_all(
                [
                    Chunk(
                        document_id=document.id,
                        workspace_id=document.workspace_id,
                        ordinal=chunk.ordinal,
                        page=chunk.page,
                        section=chunk.section,
                        content=chunk.content,
                        token_count=chunk.token_count,
                        embedding=embedding,
                    )
                    for chunk, embedding in zip(chunks, embeddings)
                ]
            )
            document.status = DocumentStatus.ready
            document.chunk_count = len(chunks)
            await db.commit()
        except Exception as error:
            await db.rollback()
            document = await db.get(Document, document_id)
            if document:
                document.status = DocumentStatus.failed
                document.error = str(error)[:1000]
                await db.commit()
