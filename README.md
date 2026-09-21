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
- **Cloud & Custom LLM Architecture**:
  - **Direct Cloud API Integrations**: Connect directly to leading frontier models: **OpenAI** (GPT-4o, GPT-4o-mini), **Anthropic** (Claude 3.5 Sonnet, Claude 3.5 Haiku), **Google Gemini** (Gemini 2.5 Flash, 1.5 Pro), **Groq** (ultra-fast Llama 3.3 70B), **DeepSeek** (V3, R1), **Moonshot Kimi**, **xAI** (Grok), and **OpenRouter**.
  - **Interactive In-App Model Selector & Key Manager**: Securely input and switch API keys per-user in the web UI with live connectivity feedback, free-tier direct links, and graceful unconfigured guidance.
  - **Custom OpenAI-Compatible Endpoints**: Connect any enterprise or hosted inference server (vLLM, LiteLLM, private proxies, Together AI) via custom base URLs and headers.
  - **Zero-Dependency Document Embeddings**: Ingests and vectorizes documents instantly out of the box using high-speed local feature hashing or cloud embeddings.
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

AI Knowledge Hub is built for modern web deployment with a **100% cloud & API-based LLM architecture**. There are **no local LLM runtimes or heavy GPU dependencies** required on your host or server.

### How to Configure AI Models:
1. **Direct In-App Setup (Recommended)**: Click the **Model Selector** dropdown in the chat header or navigate to **Providers** in the menu. Enter your API key for any supported provider and click **Save & Connect**.
   - *Quick Start Tip:* Providers like **Google Gemini** (via Google AI Studio) and **Groq Cloud** offer generous free tiers with instant key generation.
2. **Environment Variables (`.env`)**: Pre-configure default keys on server startup so users can start chatting immediately without entering keys:

| Provider | Required `.env` Variables | Default / Recommended Models | Free Tier Available? |
|---|---|---|---|
| **OpenAI** | `LLM_PROVIDER=openai`<br>`OPENAI_API_KEY=sk-...` | `gpt-4o-mini`, `gpt-4o` | Pay-as-you-go |
| **Anthropic** | `LLM_PROVIDER=anthropic`<br>`ANTHROPIC_API_KEY=sk-ant-...` | `claude-3-5-sonnet-latest`, `claude-3-5-haiku-latest` | Pay-as-you-go |
| **Google Gemini** | `LLM_PROVIDER=gemini`<br>`GEMINI_API_KEY=AIza...` | `gemini-2.5-flash`, `gemini-1.5-pro` | ✅ Yes (Google AI Studio) |
| **Groq (Ultra-Fast Llama)** | `LLM_PROVIDER=groq`<br>`GROQ_API_KEY=gsk_...` | `llama-3.3-70b-versatile`, `llama-3.1-8b-instant` | ✅ Yes (Groq Cloud) |
| **DeepSeek** | `LLM_PROVIDER=deepseek`<br>`DEEPSEEK_API_KEY=sk-...` | `deepseek-chat`, `deepseek-reasoner` | Ultra low-cost API |
| **Moonshot Kimi** | `LLM_PROVIDER=kimi`<br>`KIMI_API_KEY=sk-...` | `moonshot-v1-8k`, `moonshot-v1-32k` | Pay-as-you-go |
| **xAI** | `LLM_PROVIDER=xai`<br>`XAI_API_KEY=xai-...` | `grok-2-latest`, `grok-beta` | Pay-as-you-go |
| **OpenRouter** | `LLM_PROVIDER=openrouter`<br>`OPENROUTER_API_KEY=sk-or-...` | `meta-llama/llama-3.3-70b-instruct`, `anthropic/claude-3.5-sonnet` | Aggregated / Pay-as-you-go |
| **Custom OpenAI API** | `LLM_PROVIDER=custom`<br>`CUSTOM_BASE_URL=...`<br>`CUSTOM_API_KEY=...` | Any model ID (vLLM, LiteLLM, enterprise proxy) | Self-hosted / Custom |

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
