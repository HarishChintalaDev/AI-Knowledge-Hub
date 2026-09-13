"""
Validation script for RAG System libraries & environment.
Exits 0 if all imports and components are valid, 1 otherwise.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "backend"
PACKAGES_ROOT = ROOT / ".runtime" / "python-packages"

if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))
if str(PACKAGES_ROOT) not in sys.path:
    sys.path.insert(0, str(PACKAGES_ROOT))

def main():
    print("[VALIDATE] Checking critical third-party libraries...")
    import fastapi
    import sqlalchemy
    import pydantic
    import uvicorn
    import pgvector
    import httpx
    print(f"  - fastapi: {fastapi.__version__}")
    print(f"  - sqlalchemy: {sqlalchemy.__version__}")
    print(f"  - pydantic: {pydantic.__version__}")
    print(f"  - uvicorn: {uvicorn.__version__}")

    print("[VALIDATE] Checking backend application and router modules...")
    import app.main
    import app.routers.admin
    import app.routers.auth
    import app.routers.chats
    import app.routers.documents
    import app.routers.providers
    import app.routers.workspaces
    print(f"  - app title: {app.main.app.title}")
    print("ALL_MODULES_OK")

if __name__ == "__main__":
    try:
        main()
        sys.exit(0)
    except Exception as e:
        print(f"[VALIDATION_FAILED]: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)
