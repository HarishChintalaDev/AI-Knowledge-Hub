import io
import uuid
import zipfile
from fastapi.testclient import TestClient

from app.main import app


def test_upload_zip_extracts_nested_documents():
    unique = uuid.uuid4().hex[:10]
    with TestClient(app) as client:
        reg = client.post(
            "/api/auth/register",
            json={"name": "Zip Tester", "email": f"zip-{unique}@example.com", "password": "secure-pass-123"},
        )
        assert reg.status_code == 201
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        workspaces = client.get("/api/workspaces", headers=headers).json()
        workspace_id = workspaces[0]["id"]

        # Create an in-memory zip archive with nested folders and mixed files
        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("Finance/Q1_Report.txt", "Q1 revenue reached 4.5 million dollars.")
            zf.writestr("HR/Policies/Leave.md", "# Leave Policy\nEmployees receive 20 annual days.")
            # Non-supported files and hidden files that should be ignored
            zf.writestr("Images/logo.png", b"\x89PNG\r\n\x1a\n")
            zf.writestr(".DS_Store", b"junk")
            zf.writestr("__MACOSX/._dummy", b"junk")

        zip_buffer.seek(0)
        upload_res = client.post(
            "/api/documents/zip",
            headers=headers,
            data={"workspace_id": workspace_id},
            files={"file": ("company_docs.zip", zip_buffer.getvalue(), "application/zip")},
        )
        assert upload_res.status_code == 202, upload_res.text
        created = upload_res.json()
        assert len(created) == 2

        doc_names = [d["name"] for d in created]
        assert "Finance/Q1_Report.txt" in doc_names
        assert "HR/Policies/Leave.md" in doc_names

        # Verify docs exist in workspace
        docs_list = client.get(f"/api/documents?workspace_id={workspace_id}", headers=headers).json()
        assert len(docs_list) == 2
        for d in docs_list:
            assert d["status"] in ("queued", "indexing", "ready")
