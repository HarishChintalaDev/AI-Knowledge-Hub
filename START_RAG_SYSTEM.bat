@echo off
setlocal EnableExtensions
title AI Knowledge Hub - Smart Launcher
color 0A

rem This BAT intentionally contains only Windows-compatible bootstrap logic.
rem PowerShell performs all environment detection and startup work.
cd /d "%~dp0"

set "RAG_ACTION=Start"
set "RAG_MODE=Auto"

if /I "%~1"=="stop" set "RAG_ACTION=Stop"
if /I "%~1"=="logs" set "RAG_ACTION=Logs"
if /I "%~1"=="status" set "RAG_ACTION=Status"
if /I "%~1"=="local" set "RAG_MODE=Local"
if /I "%~1"=="docker" set "RAG_MODE=Docker"

where powershell.exe >nul 2>&1
if errorlevel 1 (
    color 0C
    echo [ERROR] Windows PowerShell was not found on this computer.
    echo This launcher supports Windows 10 and Windows 11.
    pause
    exit /b 1
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launcher.ps1" -Action "%RAG_ACTION%" -Mode "%RAG_MODE%"
set "RAG_EXIT_CODE=%ERRORLEVEL%"

if /I not "%RAG_ACTION%"=="Logs" (
    echo.
    if "%RAG_EXIT_CODE%"=="0" (
        echo You can close this window.
    ) else (
        color 0C
        echo Startup was not completed. Read the message above and try again.
    )
    pause
)

exit /b %RAG_EXIT_CODE%
