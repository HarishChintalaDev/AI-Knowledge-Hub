import csv
import io
import re
from dataclasses import dataclass
from pathlib import Path


@dataclass
class TextBlock:
    text: str
    page: int | None = None
    section: str | None = None


def _clean(value: str) -> str:
    """Clean whitespace, remove null bytes (which crash Postgres), and discard empty lines."""
    return "\n".join(line.strip() for line in value.replace("\x00", "").splitlines() if line.strip())


def decode_text(raw: bytes) -> str:
    """Safely decode raw bytes into a string, handling BOMs, UTF-8, UTF-16, Latin-1, and nulls."""
    if not raw:
        return ""
    # Check UTF-8 BOM
    if raw.startswith(b"\xef\xbb\xbf"):
        try:
            return raw[3:].decode("utf-8", errors="replace").replace("\x00", "")
        except Exception:
            pass
    # Check UTF-16 BOMs
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        try:
            return raw.decode("utf-16", errors="replace").replace("\x00", "")
        except Exception:
            pass

    # Try standard UTF-8
    try:
        return raw.decode("utf-8").replace("\x00", "")
    except UnicodeDecodeError:
        pass

    # Check for non-BOM UTF-16 (frequent in Windows exports where null bytes alternate)
    if len(raw) >= 4 and (raw[1] == 0 or raw[0] == 0):
        try:
            return raw.decode("utf-16", errors="replace").replace("\x00", "")
        except Exception:
            pass

    # Fallback to Windows-1252 / Latin-1
    try:
        return raw.decode("cp1252", errors="replace").replace("\x00", "")
    except Exception:
        return raw.decode("latin-1", errors="replace").replace("\x00", "")


def is_text_file(path: Path) -> bool:
    """Heuristic check to determine if a file contains readable text rather than binary data."""
    try:
        sample = path.read_bytes()[:4096]
        if not sample:
            return True
        if b"\x00" in sample:
            # UTF-16 contains null bytes but is valid text
            if sample.startswith((b"\xff\xfe", b"\xfe\xff")):
                return True
            return False
        # Ratio of printable ASCII + standard whitespace characters
        text_chars = bytearray({7, 8, 9, 10, 12, 13, 27} | set(range(0x20, 0x100)) - {0x7F})
        non_text = sum(1 for byte in sample if byte not in text_chars)
        return (non_text / len(sample)) < 0.20
    except Exception:
        return False


def parse_pdf(path: Path) -> list[TextBlock]:
    from pypdf import PdfReader

    reader = PdfReader(str(path))
    blocks = []
    for number, page in enumerate(reader.pages, start=1):
        text = _clean(page.extract_text() or "")
        if text:
            blocks.append(TextBlock(text=text, page=number, section=f"Page {number}"))
    return blocks


def parse_docx(path: Path) -> list[TextBlock]:
    from docx import Document as DocxDocument

    document = DocxDocument(str(path))
    blocks: list[TextBlock] = []
    section = "Document"
    buffer: list[str] = []

    def flush() -> None:
        if buffer:
            cleaned = _clean("\n".join(buffer))
            if cleaned:
                blocks.append(TextBlock(text=cleaned, section=section))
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
    text = decode_text(raw)
    if not text.strip():
        return []

    ext = path.suffix.lower()
    delimiter = "\t" if ext == ".tsv" else None

    # Detect delimiter using sniffer with fallbacks
    first_lines = [line for line in text.splitlines()[:15] if line.strip()]
    sample = "\n".join(first_lines)

    if not delimiter and sample:
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=",\t;|")
            delimiter = dialect.delimiter
        except Exception:
            counts = {d: sample.count(d) for d in [",", ";", "\t", "|"]}
            delimiter = max(counts, key=counts.get) if any(counts.values()) else ","

    delimiter = delimiter or ","

    try:
        reader = csv.reader(io.StringIO(text), delimiter=delimiter)
        all_rows: list[list[str]] = []
        for row in reader:
            cleaned_cells = [cell.strip() for cell in row]
            if any(cleaned_cells):
                all_rows.append(cleaned_cells)
    except Exception:
        # Fallback to simple split if csv.reader encounters formatting issues
        all_rows = [[c.strip() for c in line.split(delimiter)] for line in text.splitlines() if line.strip()]

    if not all_rows:
        return []

    # Detect if first row is a header
    has_header = False
    header = all_rows[0]
    if len(all_rows) > 1 and any(header):
        non_empty = [h for h in header if h]
        if non_empty and not all(h.replace(".", "", 1).isdigit() for h in non_empty):
            has_header = True

    headers = [h or f"Column_{i+1}" for i, h in enumerate(header)] if has_header else [f"Column_{i+1}" for i in range(len(all_rows[0]))]
    data_rows = all_rows[1:] if has_header else all_rows

    blocks: list[TextBlock] = []
    BATCH_SIZE = 40
    header_summary = "Columns: " + ", ".join(headers)

    for batch_idx in range(0, len(data_rows), BATCH_SIZE):
        batch = data_rows[batch_idx : batch_idx + BATCH_SIZE]
        start_row = batch_idx + (2 if has_header else 1)
        end_row = start_row + len(batch) - 1

        row_lines = [header_summary, "---"]
        for idx, row in enumerate(batch, start=start_row):
            entries = []
            for col_idx, cell in enumerate(row):
                if col_idx < len(headers) and cell:
                    entries.append(f"{headers[col_idx]}: {cell}")
                elif cell:
                    entries.append(f"Col_{col_idx+1}: {cell}")
            if entries:
                row_lines.append(f"Row {idx} -> " + " | ".join(entries))

        block_text = _clean("\n".join(row_lines))
        if block_text:
            blocks.append(
                TextBlock(
                    text=block_text,
                    page=(batch_idx // BATCH_SIZE) + 1,
                    section=f"Rows {start_row}-{end_row}",
                )
            )

    return blocks


def parse_excel_xlsx(path: Path) -> list[TextBlock]:
    try:
        import openpyxl
    except ImportError:
        raise ValueError("openpyxl is required to parse Excel (.xlsx/.xlsm) files.")

    wb = openpyxl.load_workbook(str(path), data_only=True, read_only=True)
    blocks: list[TextBlock] = []

    for sheet_idx, sheet_name in enumerate(wb.sheetnames, start=1):
        ws = wb[sheet_name]
        all_rows: list[list[str]] = []
        for row in ws.iter_rows(values_only=True):
            cells = [str(cell).strip() if cell is not None else "" for cell in row]
            if any(cells):
                all_rows.append(cells)

        if not all_rows:
            continue

        header = all_rows[0]
        headers = [h if h else f"Column_{i+1}" for i, h in enumerate(header)]
        data_rows = all_rows[1:] if len(all_rows) > 1 else all_rows

        BATCH_SIZE = 40
        header_summary = f"Sheet: {sheet_name} | Columns: " + ", ".join(headers)

        for batch_idx in range(0, len(data_rows), BATCH_SIZE):
            batch = data_rows[batch_idx : batch_idx + BATCH_SIZE]
            start_row = batch_idx + 2
            end_row = start_row + len(batch) - 1

            row_lines = [header_summary, "---"]
            for idx, row in enumerate(batch, start=start_row):
                entries = []
                for col_idx, cell in enumerate(row):
                    if col_idx < len(headers) and cell:
                        entries.append(f"{headers[col_idx]}: {cell}")
                    elif cell:
                        entries.append(f"Col_{col_idx+1}: {cell}")
                if entries:
                    row_lines.append(f"Row {idx} -> " + " | ".join(entries))

            block_text = _clean("\n".join(row_lines))
            if block_text:
                blocks.append(
                    TextBlock(
                        text=block_text,
                        page=sheet_idx,
                        section=f"Sheet '{sheet_name}' (Rows {start_row}-{end_row})",
                    )
                )

    wb.close()
    return blocks


def parse_excel_xls(path: Path) -> list[TextBlock]:
    try:
        import xlrd
    except ImportError:
        raise ValueError("xlrd is required to parse legacy Excel (.xls) files.")

    wb = xlrd.open_workbook(str(path))
    blocks: list[TextBlock] = []

    for sheet_idx in range(wb.nsheets):
        ws = wb.sheet_by_index(sheet_idx)
        sheet_name = ws.name
        all_rows: list[list[str]] = []
        for row_idx in range(ws.nrows):
            cells = []
            for col_idx in range(ws.ncols):
                val = ws.cell_value(row_idx, col_idx)
                if isinstance(val, float) and val.is_integer():
                    cells.append(str(int(val)))
                elif val is not None:
                    cells.append(str(val).strip())
                else:
                    cells.append("")
            if any(cells):
                all_rows.append(cells)

        if not all_rows:
            continue

        header = all_rows[0]
        headers = [h if h else f"Column_{i+1}" for i, h in enumerate(header)]
        data_rows = all_rows[1:] if len(all_rows) > 1 else all_rows

        BATCH_SIZE = 40
        header_summary = f"Sheet: {sheet_name} | Columns: " + ", ".join(headers)

        for batch_idx in range(0, len(data_rows), BATCH_SIZE):
            batch = data_rows[batch_idx : batch_idx + BATCH_SIZE]
            start_row = batch_idx + 2
            end_row = start_row + len(batch) - 1

            row_lines = [header_summary, "---"]
            for idx, row in enumerate(batch, start=start_row):
                entries = []
                for col_idx, cell in enumerate(row):
                    if col_idx < len(headers) and cell:
                        entries.append(f"{headers[col_idx]}: {cell}")
                    elif cell:
                        entries.append(f"Col_{col_idx+1}: {cell}")
                if entries:
                    row_lines.append(f"Row {idx} -> " + " | ".join(entries))

            block_text = _clean("\n".join(row_lines))
            if block_text:
                blocks.append(
                    TextBlock(
                        text=block_text,
                        page=sheet_idx + 1,
                        section=f"Sheet '{sheet_name}' (Rows {start_row}-{end_row})",
                    )
                )

    return blocks


def parse_pptx(path: Path) -> list[TextBlock]:
    try:
        from pptx import Presentation
    except ImportError:
        raise ValueError("python-pptx is required to parse PowerPoint (.pptx) files.")

    prs = Presentation(str(path))
    blocks: list[TextBlock] = []

    for slide_num, slide in enumerate(prs.slides, start=1):
        slide_title = f"Slide {slide_num}"
        slide_lines: list[str] = []

        if slide.shapes.title and slide.shapes.title.text.strip():
            slide_title = slide.shapes.title.text.strip()
            slide_lines.append(f"# {slide_title}")

        for shape in slide.shapes:
            if shape == slide.shapes.title:
                continue
            if shape.has_text_frame:
                for paragraph in shape.text_frame.paragraphs:
                    p_text = paragraph.text.strip()
                    if p_text:
                        slide_lines.append(p_text)
            if shape.has_table:
                for row in shape.table.rows:
                    row_cells = [cell.text.strip() for cell in row.cells]
                    if any(row_cells):
                        slide_lines.append(" | ".join(row_cells))

        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                slide_lines.append(f"Notes: {notes}")

        content = _clean("\n".join(slide_lines))
        if content:
            blocks.append(TextBlock(text=content, page=slide_num, section=slide_title))

    return blocks


def parse_json(path: Path) -> list[TextBlock]:
    import json

    raw = path.read_bytes()
    text = decode_text(raw).strip()
    if not text:
        return []

    # Handle JSON Lines (.jsonl)
    if path.suffix.lower() == ".jsonl":
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        blocks: list[TextBlock] = []
        BATCH_SIZE = 30
        for batch_idx in range(0, len(lines), BATCH_SIZE):
            batch = lines[batch_idx : batch_idx + BATCH_SIZE]
            parsed_items = []
            for item_idx, raw_line in enumerate(batch, start=batch_idx + 1):
                try:
                    obj = json.loads(raw_line)
                    parsed_items.append(f"Record {item_idx}:\n" + json.dumps(obj, indent=2, ensure_ascii=False))
                except Exception:
                    parsed_items.append(f"Line {item_idx}: {raw_line}")
            content = _clean("\n\n".join(parsed_items))
            if content:
                blocks.append(TextBlock(text=content, section=f"Records {batch_idx + 1}-{batch_idx + len(batch)}"))
        return blocks

    try:
        data = json.loads(text)
    except Exception:
        return [TextBlock(text=_clean(text), section="JSON content")]

    blocks: list[TextBlock] = []
    if isinstance(data, list):
        BATCH_SIZE = 25
        for batch_idx in range(0, len(data), BATCH_SIZE):
            batch = data[batch_idx : batch_idx + BATCH_SIZE]
            formatted_records = []
            for item_idx, item in enumerate(batch, start=batch_idx + 1):
                if isinstance(item, dict):
                    fields = [f"  {k}: {v}" for k, v in item.items() if v not in (None, "")]
                    formatted_records.append(f"Item {item_idx}:\n" + "\n".join(fields))
                else:
                    formatted_records.append(f"Item {item_idx}: {item}")
            content = _clean("\n\n".join(formatted_records))
            if content:
                blocks.append(TextBlock(text=content, section=f"Items {batch_idx + 1}-{batch_idx + len(batch)}"))
    elif isinstance(data, dict):
        sections = []
        for key, value in data.items():
            if isinstance(value, (dict, list)):
                sections.append(f"## {key}\n" + json.dumps(value, indent=2, ensure_ascii=False))
            else:
                sections.append(f"{key}: {value}")
        content = _clean("\n\n".join(sections))
        if content:
            blocks.append(TextBlock(text=content, section="JSON document"))
    else:
        content = _clean(str(data))
        if content:
            blocks.append(TextBlock(text=content, section="JSON document"))

    return blocks


def parse_html_xml(path: Path) -> list[TextBlock]:
    import html

    raw = path.read_bytes()
    text = decode_text(raw)
    if not text.strip():
        return []

    clean_text = re.sub(r"(?is)<(script|style).*?>.*?</\1>", "", text)
    clean_text = re.sub(r"(?i)<(h[1-6]|p|div|tr|li)[^>]*>", "\n", clean_text)
    clean_text = re.sub(r"(?i)<br\s*/?>", "\n", clean_text)
    clean_text = re.sub(r"<[^>]+>", " ", clean_text)
    clean_text = html.unescape(clean_text)
    result = _clean(clean_text)
    return [TextBlock(text=result, section="Markup document")] if result else []


def parse_text(path: Path) -> list[TextBlock]:
    raw = path.read_bytes()
    text = _clean(decode_text(raw))
    if not text:
        return []

    ext = path.suffix.lower()
    if ext in {".md", ".markdown"}:
        sections: list[TextBlock] = []
        current_header = "Introduction"
        buffer: list[str] = []

        def flush():
            if buffer:
                sec_text = _clean("\n".join(buffer))
                if sec_text:
                    sections.append(TextBlock(text=sec_text, section=current_header))
                buffer.clear()

        for line in text.splitlines():
            if line.startswith("#"):
                flush()
                current_header = line.lstrip("#").strip() or "Section"
            buffer.append(line)
        flush()
        if sections:
            return sections

    section_name = f"File {path.name}" if ext in {".py", ".js", ".ts", ".tsx", ".sql", ".yaml", ".yml"} else "Text document"
    return [TextBlock(text=text, section=section_name)]


TEXT_LIKE_EXTENSIONS = {
    ".txt", ".md", ".markdown", ".rst", ".log", ".rtf", ".org",
    ".yaml", ".yml", ".toml", ".ini", ".env", ".sql", ".conf", ".cfg",
    ".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".c", ".cpp", ".h", ".hpp",
    ".cs", ".go", ".rs", ".php", ".rb", ".sh", ".bat", ".ps1", ".cmd", ".r",
    ".swift", ".kt", ".scala", ".css", ".scss", ".less", ".graphql", ".proto",
}


def parse_document(path: Path, extension: str) -> list[TextBlock]:
    ext = (extension or path.suffix).lower()

    if ext == ".pdf":
        blocks = parse_pdf(path)
    elif ext == ".docx":
        blocks = parse_docx(path)
    elif ext in {".xlsx", ".xlsm", ".xltx", ".xltm"}:
        blocks = parse_excel_xlsx(path)
    elif ext == ".xls":
        blocks = parse_excel_xls(path)
    elif ext == ".pptx":
        blocks = parse_pptx(path)
    elif ext in {".csv", ".tsv"}:
        blocks = parse_csv(path)
    elif ext in {".json", ".jsonl"}:
        blocks = parse_json(path)
    elif ext in {".html", ".htm", ".xml"}:
        blocks = parse_html_xml(path)
    elif ext in TEXT_LIKE_EXTENSIONS:
        blocks = parse_text(path)
    elif is_text_file(path):
        blocks = parse_text(path)
    else:
        raise ValueError(
            f"Unsupported file type '{ext}'. Supported formats: PDF, Word (.docx), "
            f"Excel (.xlsx, .xls, .xlsm), CSV, TSV, PowerPoint (.pptx), JSON, XML, HTML, "
            f"Markdown, and readable text/code files."
        )

    if not blocks:
        raise ValueError("No readable text was found in this document")
    return blocks

