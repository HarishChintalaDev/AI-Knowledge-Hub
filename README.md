# AI Knowledge Hub

A production-oriented, multi-workspace RAG application for chatting with PDF, DOCX, TXT, Markdown, and CSV files. Answers are grounded in retrieved document chunks and include expandable page/section citations.

![Stack](https://img.shields.io/badge/React-TypeScript-0f766e) ![API](https://img.shields.io/badge/FastAPI-async-0f766e) ![Vector DB](https://img.shields.io/badge/PostgreSQL-pgvector-0f766e)

## What is included

- Private personal workspaces and shared organization workspaces
- JWT authentication, owner/admin/member roles, and optional email-domain controls
- Secure file validation and background indexing for PDF, DOCX, TXT, MD, and CSV
- Structure-aware overlapping chunks with PDF page and DOCX section metadata
- Hybrid retrieval: deterministic dense embeddings plus BM25-style lexical reranking
- Document-scoped or full-workspace multi-document chat
- Grounded prompt controls, low-temperature generation, refusal when evidence is absent, and numbered citations
- Persistent conversations and messages with streamed SSE responses
- Local zero-key mode, Ollama, OpenAI, Gemini, Groq, xAI, OpenRouter, and custom OpenAI-compatible APIs
- Async SQLAlchemy, PostgreSQL with pgvector, Docker Compose, responsive React UI, and admin metrics

The zero-key default intentionally uses local feature-hashed embeddings and an extractive grounded answerer. This makes the complete workflow testable without sending documents to a third party. For higher-quality synthesized answers, configure Ollama or a hosted model.

## Run with Docker

Docker Desktop (or another running Docker engine) is required.

### One-click Windows launcher

Double-click `START_RAG_SYSTEM.bat` in the project folder. The smart launcher detects the computer automatically, opens Docker Desktop when available, selects Linux containers, builds all images, starts PostgreSQL/backend/frontend in dependency order, performs health checks, and opens the application in the default browser.

The launcher prefers Docker whenever the `desktop-linux` engine is healthy. If portable local mode was previously running, it stops those processes automatically before starting the Linux containers so ports and data services do not conflict.

If hardware virtualization is disabled, Docker is missing, or the Linux engine cannot start, the same launcher automatically switches to portable local mode. It downloads isolated Python and Node.js runtimes when required, installs dependencies, uses SQLite instead of PostgreSQL, starts the backend and frontend invisibly, verifies them, and opens the application. No global Python, Node.js, Docker, or BIOS change is required for this fallback. Internet access is needed only for dependencies that are not already cached.

The launcher also detects occupied ports. It starts with web port `5173` and API port `8000`, finds nearby free ports when necessary, passes them through the complete stack, and prints/opens the actual URL. PostgreSQL remains private inside Docker and therefore does not conflict with an existing database on port `5432`.

Optional commands:

```bat
START_RAG_SYSTEM.bat stop
START_RAG_SYSTEM.bat logs
START_RAG_SYSTEM.bat status
START_RAG_SYSTEM.bat docker
START_RAG_SYSTEM.bat local
```

- No argument: automatically prefer Docker Linux mode and fall back to portable mode.
- `docker`: require Docker mode and show an actionable error instead of falling back.
- `local`: require portable SQLite mode, even when Docker is available.
- `status`: show which services and ports are active.
- `logs`: follow logs for the currently selected runtime.
- `stop`: stop both modes while preserving uploaded documents and database data.

### Manual Docker command

```bash
docker compose up --build
```

Then open:

- App: http://localhost:5173
- API docs: http://localhost:8000/docs
- Health: http://localhost:8000/health

`.env.example` provides safe runnable defaults and is loaded automatically. To override it, copy it to `.env`, change `JWT_SECRET`, and configure the desired AI provider.

## Run for local development

Backend (Python 3.11+):

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Without environment variables the backend uses SQLite at `backend/data/rag.db`, so PostgreSQL is not required for local UI development.

Frontend (Node 20+):

```bash
cd frontend
npm install
npm run dev
```

## Configure an AI provider

The application is local-first. It automatically selects an installed Ollama model when Ollama is reachable; otherwise it uses `Grounded Local (no key)`. Both options keep working without an external account.

In **Chat**, open **AI model** to search models and browse every supported provider. Configured cloud providers are marked **API key configured**, and the selected model is highlighted as **Active**. Choose **Connect** on an unconfigured provider or **Manage** to edit connections. Models are discovered from connected accounts, including paginated results, and **Refresh models** updates the catalog. Credentials are encrypted at rest and never returned to the browser. Model selection is saved per user and stays synchronized between desktop and mobile layouts.

Environment variables remain available for centrally managed deployments:

| Provider | Required configuration | Example model |
|---|---|---|
| Built-in local | `LLM_PROVIDER=local` | `extractive-grounded-v1` |
| Ollama | `LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL` | `qwen2.5:7b` |
| OpenAI | `LLM_PROVIDER=openai`, `OPENAI_API_KEY` | `gpt-4.1-mini` |
| Gemini | `LLM_PROVIDER=gemini`, `GEMINI_API_KEY` | `gemini-2.5-flash` |
| Groq | `LLM_PROVIDER=groq`, `GROQ_API_KEY` | a supported Groq model |
| xAI | `LLM_PROVIDER=xai`, `XAI_API_KEY` | a supported Grok model |
| OpenRouter | `LLM_PROVIDER=openrouter`, `OPENROUTER_API_KEY` | provider/model identifier |
| Custom | `LLM_PROVIDER=custom`, `CUSTOM_BASE_URL`, `CUSTOM_API_KEY` | server model identifier |

Embeddings can be independently configured with `EMBEDDING_PROVIDER` and `EMBEDDING_MODEL`. Supported embedding paths are `local`, `ollama`, `openai`, `openrouter`, and `custom`. If changing embedding models after files have already been indexed, retry/re-index those documents so query and stored vector dimensions match.

## Retrieval flow

```text
upload → parse by format → structure-aware chunks → embeddings → pgvector/JSON storage
query  → dense similarity + lexical BM25 → weighted rerank → grounded prompt → answer + citations
```

The local embedding vector is 384-dimensional and is stored in a native pgvector column under the default Docker configuration. External embedding dimensions are stored as PostgreSQL JSON for provider portability; retrieval remains provider-agnostic.

## Security and production notes

- Replace `JWT_SECRET` before exposing the service.
- Put the API behind TLS and use managed secret storage in production.
- Organization auto-membership uses the configured email domain. Add email verification/SSO before relying on this for public self-registration.
- Uploaded source files live in a named Docker volume; database records and vector indexes live in the PostgreSQL volume.
- Conversations are private to their creator. Documents are shared within their authorized workspace and chats may be scoped to selected document IDs.
- `create_all` is suitable for this greenfield version. Introduce Alembic migrations before evolving a production database schema.

## Verification

```bash
cd frontend && npm run build
cd backend && pytest -q
docker compose config
```

The core tests cover metadata-preserving chunking, repeatable local embeddings, related-text ranking, citation output, and safe refusal without evidence.
