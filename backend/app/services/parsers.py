import csv
import io
from dataclasses import dataclass
from pathlib import Path

from docx import Document as DocxDocument
from pypdf import PdfReader


@dataclass
class TextBlock:
    text: str
    page: int | None = None
    section: str | None = None


def _clean(value: str) -> str:
    return "\n".join(line.strip() for line in value.replace("\x00", "").splitlines() if line.strip())


def parse_pdf(path: Path) -> list[TextBlock]:
    reader = PdfReader(str(path))
    blocks = []
    for number, page in enumerate(reader.pages, start=1):
        text = _clean(page.extract_text() or "")
        if text:
            blocks.append(TextBlock(text=text, page=number, section=f"Page {number}"))
    return blocks


def parse_docx(path: Path) -> list[TextBlock]:
    document = DocxDocument(str(path))
    blocks: list[TextBlock] = []
    section = "Document"
    buffer: list[str] = []

    def flush() -> None:
        if buffer:
            blocks.append(TextBlock(text=_clean("\n".join(buffer)), section=section))
            buffer.clear()

    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if not text:
            continue
        if paragraph.style and paragraph.style.name.lower().startswith("heading"):
            flush()
            section = text
        else:
            buffer.append(text)
    for table in document.tables:
        rows = [" | ".join(cell.text.strip() for cell in row.cells) for row in table.rows]
        buffer.extend(row for row in rows if row.strip(" |"))
    flush()
    return blocks


def parse_csv(path: Path) -> list[TextBlock]:
    raw = path.read_bytes()
    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    rows: list[str] = []
    for row_number, row in enumerate(reader, start=2):
        values = [f"{key}: {value}" for key, value in row.items() if key and value not in (None, "")]
        if values:
            rows.append(f"Row {row_number}\n" + "\n".join(values))
    return [TextBlock(text="\n\n".join(rows), section="CSV data")] if rows else []


def parse_text(path: Path) -> list[TextBlock]:
    text = _clean(path.read_text(encoding="utf-8-sig", errors="replace"))
    return [TextBlock(text=text, section="Text document")] if text else []


def parse_document(path: Path, extension: str) -> list[TextBlock]:
    extension = extension.lower()
    if extension == ".pdf":
        blocks = parse_pdf(path)
    elif extension == ".docx":
        blocks = parse_docx(path)
    elif extension == ".csv":
        blocks = parse_csv(path)
    elif extension in {".txt", ".md"}:
        blocks = parse_text(path)
    else:
        raise ValueError("Unsupported file type. Upload PDF, DOCX, TXT, MD, or CSV.")
    if not blocks:
        raise ValueError("No readable text was found in this document")
    return blocks

