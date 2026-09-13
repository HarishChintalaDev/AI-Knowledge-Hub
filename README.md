# AI Knowledge Hub 🚀

A production-ready, multi-workspace **Retrieval-Augmented Generation (RAG)** web application designed for intelligent querying and chatting with **PDF**, **DOCX**, **TXT**, **Markdown**, and **CSV** documents. Every answer is grounded directly in retrieved excerpts and accompanied by expandable page and section citations.

![Stack](https://img.shields.io/badge/Frontend-React%2019%20%7C%20TypeScript%20%7C%20Vite%20%7C%20Tailwind-0f766e)
![API](https://img.shields.io/badge/Backend-FastAPI%20Async%20%7C%20SQLAlchemy-0f766e)
![Database](https://img.shields.io/badge/Database-PostgreSQL%20(pgvector)%20%2F%20SQLite-0f766e)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20Docker%20Linux-0f766e)

---

## ⚡ Quick Start (2-Step Windows Setup)

Getting started takes just two simple clicks:

### Step 1: Install & Set Up Dependencies
Double-click:
```bat
INSTALL_DEPENDENCIES.bat
```
> **What this single script does:**
> - Automatically creates your `.env` configuration file from `.env.example`.
> - Creates local storage directories (`backend/data/uploads` and `.runtime/logs`).
> - Configures the Python runtime and virtual environment (`.venv`), installs all backend requirements (`FastAPI`, `SQLAlchemy`, `pgvector`, `uvicorn`, etc.), and verifies backend routes.
> - Detects Node.js & npm, installs all frontend packages (`npm install`), and validates the React production build.
> - **Smart updates**: Running this script again checks for changes and updates any missing or updated libraries automatically without re-downloading existing packages.

### Step 2: Launch AI Knowledge Hub
Double-click:
```bat
START_RAG_SYSTEM.bat
```
> **What the smart launcher does:**
> - **Auto-detection**: If Docker Desktop is available and running, it launches the full stack with **PostgreSQL + pgvector**. If Docker is absent or stopped, it seamlessly starts in **Portable Local Mode** using **SQLite** with zero configuration.
> - Performs health checks and automatically opens **http://localhost:5173** in your default web browser!

---

## ✨ Key Features

- **Multi-Format Document Chat**: Upload and search across PDF (with page tracking), DOCX (with section tracking), TXT, Markdown, and CSV files.
- **Accurate & Grounded Citations**: Answers cite exact document excerpts with clickable, expandable verification cards. If evidence is absent, the system safely refuses rather than hallucinating.
- **Workspaces & Collaboration**: Private personal workspaces and shared organization workspaces with role-based access (Owner, Admin, Member).
- **Universal Model Compatibility**:
  - **Zero-Key Mode (Default)**: Fully offline local feature hashing and extractive grounded answering without sending data to any external service or needing an API key.
  - **Local Ollama**: Auto-detects locally running Ollama models (e.g., `qwen2.5`, `llama3.2`, `mistral`).
  - **Hosted Cloud Providers**: Connect directly in the UI to OpenAI, Google Gemini, Groq, xAI, OpenRouter, or any OpenAI-compatible custom API endpoint.
- **Enterprise Storage & Portability**: Runs with high-performance PostgreSQL (pgvector) in Docker or zero-dependency SQLite locally.

---

## 📋 Windows Automation Scripts Reference

We provide **two dedicated `.bat` scripts** in the project root to keep maintenance effortless:

| Script | Purpose | Usage / Commands |
|---|---|---|
| **`INSTALL_DEPENDENCIES.bat`** | **One single script** to set up, install, or update all backend and frontend libraries. | Double-click or run: `INSTALL_DEPENDENCIES.bat`<br>• `INSTALL_DEPENDENCIES.bat update` (upgrade to latest versions)<br>• `INSTALL_DEPENDENCIES.bat force` (reinstall all cleanly)<br>• `INSTALL_DEPENDENCIES.bat validate` (quick health check) |
| **`START_RAG_SYSTEM.bat`** | Launches the application stack, manages services, and tracks logs. | Double-click or run: `START_RAG_SYSTEM.bat`<br>• `START_RAG_SYSTEM.bat stop` (stop all services cleanly)<br>• `START_RAG_SYSTEM.bat status` (view active ports & status)<br>• `START_RAG_SYSTEM.bat logs` (stream live logs)<br>• `START_RAG_SYSTEM.bat docker` (force Docker Linux mode)<br>• `START_RAG_SYSTEM.bat local` (force local SQLite mode) |

---

## 🛠️ Manual Development (Optional)

If you prefer running components manually from the terminal:

### Backend Setup (Python 3.11+)

```bash
# From project root:
cd backend

# Create virtual environment (if not using INSTALL_DEPENDENCIES.bat)
python -m venv .venv

# Activate on Windows
.venv\Scripts\activate
# (or macOS/Linux: source .venv/bin/activate)

# Install packages
pip install -r requirements.txt

# Start API server
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
> *Default local SQLite database will be created automatically at `backend/data/rag.db`.*

### Frontend Setup (Node.js 18+)

```bash
# From project root:
cd frontend

# Install packages
npm install

# Start Vite development server
npm run dev
```

### Docker Compose (Manual Launch)

```bash
docker compose up --build
```
- **Web App**: [http://localhost:5173](http://localhost:5173)
- **API Documentation (Swagger)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **API Health Check**: [http://localhost:8000/health](http://localhost:8000/health)

---

## 🤖 AI Provider Configuration

AI Knowledge Hub is **local-first** and functional immediately upon launch:
- **Default zero-key mode**: Uses local deterministic embeddings and an extractive answering pipeline.
- **Ollama**: If Ollama is running on your machine, it is detected and configured automatically.
- **In-App Management**: Click **AI model** in the Chat header to connect providers, enter encrypted API keys, and refresh available model catalogs directly inside the browser.

You can also pre-configure providers via the `.env` file:

| Provider | Required `.env` Variables | Example Model |
|---|---|---|
| **Built-in Local** | `LLM_PROVIDER=local` | `extractive-grounded-v1` |
| **Ollama** | `LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434` | `qwen2.5:7b`, `llama3.2:3b` |
| **OpenAI** | `LLM_PROVIDER=openai`, `OPENAI_API_KEY=sk-...` | `gpt-4.1-mini`, `gpt-4o` |
| **Google Gemini** | `LLM_PROVIDER=gemini`, `GEMINI_API_KEY=AIza...` | `gemini-2.5-flash`, `gemini-1.5-pro` |
| **Groq** | `LLM_PROVIDER=groq`, `GROQ_API_KEY=gsk_...` | `llama-3.3-70b-versatile` |
| **xAI** | `LLM_PROVIDER=xai`, `XAI_API_KEY=xai-...` | `grok-2` |
| **OpenRouter** | `LLM_PROVIDER=openrouter`, `OPENROUTER_API_KEY=sk-or-...` | `anthropic/claude-3.5-sonnet` |
| **Custom OpenAI API** | `LLM_PROVIDER=custom`, `CUSTOM_BASE_URL=...`, `CUSTOM_API_KEY=...` | Any model ID |

---

## 🔄 Retrieval & RAG Pipeline

```text
Document Upload
      │
      ▼
Format-Specific Parsing (PDF / DOCX / TXT / MD / CSV)
      │
      ▼
Structure-Aware Chunking (Preserving page and section boundaries)
      │
      ▼
Embedding Generation + Storage (pgvector in Docker / JSON vectors in SQLite)
      │
      ▼
Query Ingestion ──► Hybrid Search (Dense Similarity + Lexical BM25 Ranking)
      │
      ▼
Context Reranking ──► Grounded System Prompt ──► Answer Generation + Exact Citations
```

---

## 🧪 Testing & Verification

To verify that all components in your environment are compiling and passing tests:

```bash
# 1. Validate frontend TypeScript compilation & bundling:
cd frontend && npm run build

# 2. Run backend test suite:
cd backend && pytest -q

# 3. Validate Docker configuration:
docker compose config
```

---

## 🛡️ Security & Production Notes

- Replace `JWT_SECRET` in `.env` with a strong cryptographic secret before exposing the system.
- Uploaded files are isolated within workspace access boundaries.
- User conversations and documents remain strictly scoped to authorized workspace members.
- Database records and vector embeddings persist across restarts in Docker volumes or local SQLite files.
