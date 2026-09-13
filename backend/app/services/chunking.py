import re
from dataclasses import dataclass

from .parsers import TextBlock


@dataclass
class TextChunk:
    content: str
    page: int | None
    section: str | None
    ordinal: int
    token_count: int


def _split_text(text: str, size: int, overlap: int) -> list[str]:
    if len(text) <= size:
        return [text.strip()]
    pieces: list[str] = []
    start = 0
    separators = ("\n\n", "\n", ". ", "; ", ", ", " ")
    while start < len(text):
        target = min(start + size, len(text))
        end = target
        if target < len(text):
            floor = start + max(size // 2, 1)
            best = -1
            for separator in separators:
                candidate = text.rfind(separator, floor, target)
                best = max(best, candidate + (len(separator) if candidate >= 0 else 0))
            if best > start:
                end = best
        value = text[start:end].strip()
        if value:
            pieces.append(value)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return pieces


def chunk_blocks(blocks: list[TextBlock], size: int = 900, overlap: int = 140) -> list[TextChunk]:
    chunks: list[TextChunk] = []
    for block in blocks:
        for content in _split_text(block.text, size, min(overlap, size // 3)):
            chunks.append(
                TextChunk(
                    content=content,
                    page=block.page,
                    section=block.section,
                    ordinal=len(chunks),
                    token_count=len(re.findall(r"\w+", content)),
                )
            )
    return chunks

