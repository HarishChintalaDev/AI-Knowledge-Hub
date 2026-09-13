"""Entry point used by the Windows no-Docker launcher."""

import os
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
PACKAGES = ROOT / ".runtime" / "python-packages"

sys.path.insert(0, str(PACKAGES))
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)

# Docker-specific database hostnames must never leak into portable mode.
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./data/rag.db"
os.environ["UPLOAD_DIR"] = str((BACKEND / "data" / "uploads").resolve())
api_port = int(os.environ.get("RAG_API_PORT", "8000"))
web_port = int(os.environ.get("RAG_WEB_PORT", "5173"))
os.environ["FRONTEND_ORIGIN"] = (
    f"http://localhost:{web_port},http://127.0.0.1:{web_port}"
)

import uvicorn  # noqa: E402


if __name__ == "__main__":
    uvicorn.run("app.main:app", host="127.0.0.1", port=api_port, log_level="info")
