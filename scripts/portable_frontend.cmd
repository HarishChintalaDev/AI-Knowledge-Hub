@echo off
cd /d "%~dp0..\frontend"
if not defined RAG_NPM_CMD set "RAG_NPM_CMD=npm.cmd"
if not defined RAG_WEB_PORT set "RAG_WEB_PORT=5173"
call "%RAG_NPM_CMD%" run dev -- --host 127.0.0.1 --port "%RAG_WEB_PORT%" --strictPort
