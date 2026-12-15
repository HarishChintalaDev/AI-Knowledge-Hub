import csv
import io
import json
import uuid
import zipfile
from pathlib import Path

import openpyxl
from fastapi.testclient import TestClient

from app.main import app
from app.services.parsers import (
    TextBlock,
    is_text_file,
    parse_csv,
    parse_document,
    parse_excel_xlsx,
    parse_html_xml,
    parse_json,
    parse_text,
)


def test_is_text_file_detection(tmp_path: Path):
    text_file = tmp_path / "custom.config"
    text_file.write_text("server_port=8080\nenv=production\n", encoding="utf-8")
    assert is_text_file(text_file) is True

    binary_file = tmp_path / "sample.bin"
    binary_file.write_bytes(b"\x00\x01\x02\x03\xff\xfe\x00\x00\x89PNG")
    assert is_text_file(binary_file) is False


def test_parse_csv_comma_and_semicolon(tmp_path: Path):
    # Comma-separated CSV
    csv_file = tmp_path / "sales.csv"
    csv_file.write_text("Item,Quantity,Price\nLaptop,5,1200\nMouse,15,25\n", encoding="utf-8")
    blocks = parse_csv(csv_file)
    assert len(blocks) >= 1
    assert "Item: Laptop" in blocks[0].text
    assert "Quantity: 5" in blocks[0].text
    assert "Price: 1200" in blocks[0].text

    # Semicolon-separated CSV (European format)
    semi_csv = tmp_path / "euro_sales.csv"
    semi_csv.write_text("Produkt;Anzahl;Preis\nTastatur;10;50\nMonitor;2;300\n", encoding="utf-8")
    blocks_semi = parse_csv(semi_csv)
    assert len(blocks_semi) >= 1
    assert "Produkt: Tastatur" in blocks_semi[0].text
    assert "Anzahl: 10" in blocks_semi[0].text


def test_parse_tsv(tmp_path: Path):
    tsv_file = tmp_path / "data.tsv"
    tsv_file.write_text("Name\tAge\tCity\nAlice\t30\tParis\nBob\t25\tLondon\n", encoding="utf-8")
    blocks = parse_document(tsv_file, ".tsv")
    assert len(blocks) >= 1
    assert "Name: Alice" in blocks[0].text
    assert "City: Paris" in blocks[0].text


def test_parse_excel_xlsx(tmp_path: Path):
    xlsx_path = tmp_path / "budget.xlsx"
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Q1_Budget"
    ws.append(["Category", "Allocated", "Spent"])
    ws.append(["Marketing", 50000, 32000])
    ws.append(["Engineering", 120000, 95000])

    ws2 = wb.create_sheet("Notes")
    ws2.append(["NoteID", "Detail"])
    ws2.append([1, "All figures in USD"])
    wb.save(str(xlsx_path))
    wb.close()

    blocks = parse_excel_xlsx(xlsx_path)
    assert len(blocks) == 2  # 2 sheets
    assert "Category: Marketing" in blocks[0].text
    assert "Allocated: 50000" in blocks[0].text
    assert "All figures in USD" in blocks[1].text


def test_parse_json_and_jsonl(tmp_path: Path):
    # Standard JSON array
    json_path = tmp_path / "users.json"
    json_path.write_text(
        json.dumps([{"id": 1, "username": "alice", "role": "admin"}, {"id": 2, "username": "bob", "role": "user"}]),
        encoding="utf-8",
    )
    blocks = parse_json(json_path)
    assert len(blocks) >= 1
    assert "username: alice" in blocks[0].text

    # JSON Lines (.jsonl)
    jsonl_path = tmp_path / "events.jsonl"
    jsonl_path.write_text(
        json.dumps({"event": "login", "user": "alice"}) + "\n" + json.dumps({"event": "click", "user": "bob"}) + "\n",
        encoding="utf-8",
    )
    blocks_jsonl = parse_json(jsonl_path)
    assert len(blocks_jsonl) >= 1
    assert "login" in blocks_jsonl[0].text


def test_parse_html_xml(tmp_path: Path):
    html_path = tmp_path / "page.html"
    html_path.write_text(
        "<html><head><title>Test Page</title><script>var x = 1;</script></head><body><h1>Main Title</h1><p>Welcome to AI Knowledge Hub!</p></body></html>",
        encoding="utf-8",
    )
    blocks = parse_html_xml(html_path)
    assert len(blocks) >= 1
    assert "var x = 1;" not in blocks[0].text
    assert "Main Title" in blocks[0].text
    assert "Welcome to AI Knowledge Hub!" in blocks[0].text


def test_parse_dynamic_text_file(tmp_path: Path):
    code_file = tmp_path / "script.py"
    code_file.write_text("def hello_world():\n    print('Hello World')\n", encoding="utf-8")
    blocks = parse_document(code_file, ".py")
    assert len(blocks) >= 1
    assert "def hello_world():" in blocks[0].text

    unknown_file = tmp_path / "custom_ext_file.xyz123"
    unknown_file.write_text("key1=value1\nkey2=value2\n", encoding="utf-8")
    blocks_dyn = parse_document(unknown_file, ".xyz123")
    assert len(blocks_dyn) >= 1
    assert "key1=value1" in blocks_dyn[0].text


def test_upload_excel_csv_and_dynamic_files_via_api():
    unique = uuid.uuid4().hex[:10]
    with TestClient(app) as client:
        reg = client.post(
            "/api/auth/register",
            json={"name": "Multi Doc Tester", "email": f"multi-{unique}@example.com", "password": "secure-pass-123"},
        )
        assert reg.status_code == 201
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        workspaces = client.get("/api/workspaces", headers=headers).json()
        workspace_id = workspaces[0]["id"]

        # 1. Upload CSV
        csv_content = b"Product,Price,Stock\nAlpha,19.99,100\nBeta,29.99,50"
        csv_res = client.post(
            "/api/documents",
            headers=headers,
            data={"workspace_id": workspace_id},
            files={"file": ("inventory.csv", csv_content, "text/csv")},
        )
        assert csv_res.status_code == 202, csv_res.text
        assert csv_res.json()["name"] == "inventory.csv"

        # 2. Upload XLSX
        wb_buf = io.BytesIO()
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Financials"
        ws.append(["Year", "Revenue"])
        ws.append([2025, 1000000])
        wb.save(wb_buf)
        wb.close()

        xlsx_res = client.post(
            "/api/documents",
            headers=headers,
            data={"workspace_id": workspace_id},
            files={"file": ("report.xlsx", wb_buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        )
        assert xlsx_res.status_code == 202, xlsx_res.text
        assert xlsx_res.json()["name"] == "report.xlsx"

        # 3. Upload Dynamic Config File
        cfg_content = b"DATABASE_URL=sqlite:///db.sqlite\nDEBUG=true\n"
        cfg_res = client.post(
            "/api/documents",
            headers=headers,
            data={"workspace_id": workspace_id},
            files={"file": ("system.env", cfg_content, "text/plain")},
        )
        assert cfg_res.status_code == 202, cfg_res.text
        assert cfg_res.json()["name"] == "system.env"

        # 4. Reject binary executable
        exe_res = client.post(
            "/api/documents",
            headers=headers,
            data={"workspace_id": workspace_id},
            files={"file": ("malicious.exe", b"MZ\x90\x00binary", "application/octet-stream")},
        )
        assert exe_res.status_code == 415

        # 5. Upload ZIP archive containing CSV, XLSX, and nested JSON
        zip_buf = io.BytesIO()
        with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("Sheets/data.csv", "ColA,ColB\n1,2\n")
            zf.writestr("Config/settings.json", json.dumps({"active": True}))
            zf.writestr("binary.exe", b"MZbinary")

        zip_res = client.post(
            "/api/documents/zip",
            headers=headers,
            data={"workspace_id": workspace_id},
            files={"file": ("mixed.zip", zip_buf.getvalue(), "application/zip")},
        )
        assert zip_res.status_code == 202, zip_res.text
        created_docs = zip_res.json()
        doc_names = [d["name"] for d in created_docs]
        assert "Sheets/data.csv" in doc_names
        assert "Config/settings.json" in doc_names
        assert "binary.exe" not in doc_names
