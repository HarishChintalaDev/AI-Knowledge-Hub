@echo off
setlocal EnableExtensions
title AI Knowledge Hub - Dependency Installer ^& Updater
color 0B

rem Ensure execution in the project directory
cd /d "%~dp0"

echo ============================================================
echo   AI Knowledge Hub - One-Click Dependency Installer ^& Setup
echo ============================================================
echo.
echo This script will:
echo   1. Initialize .env configuration and data folders
echo   2. Set up Python runtime, virtual environment, and backend packages
echo   3. Install Frontend Node.js and React packages (npm install)
echo   4. Validate backend routes and test the frontend build
echo.

where powershell.exe >nul 2>&1
if errorlevel 1 (
    color 0C
    echo [ERROR] Windows PowerShell was not found on this computer.
    echo PowerShell is required for automated installation and verification.
    pause
    exit /b 1
)

set "PS_ARGS="
:parse_args
if "%~1"=="" goto run_installer
if /I "%~1"=="--update" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="-update" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="update" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="--latest" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="-latest" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="latest" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="--force" set "PS_ARGS=%PS_ARGS% -Force"
if /I "%~1"=="-force" set "PS_ARGS=%PS_ARGS% -Force"
if /I "%~1"=="force" set "PS_ARGS=%PS_ARGS% -Force"
if /I "%~1"=="--validate" set "PS_ARGS=%PS_ARGS% -ValidateOnly"
if /I "%~1"=="-validate" set "PS_ARGS=%PS_ARGS% -ValidateOnly"
if /I "%~1"=="validate" set "PS_ARGS=%PS_ARGS% -ValidateOnly"
if /I "%~1"=="--skip-build" set "PS_ARGS=%PS_ARGS% -SkipBuild"
if /I "%~1"=="-skip-build" set "PS_ARGS=%PS_ARGS% -SkipBuild"
if /I "%~1"=="skip-build" set "PS_ARGS=%PS_ARGS% -SkipBuild"
shift
goto parse_args

:run_installer
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-dependencies.ps1" %PS_ARGS%
set "INSTALL_EXIT_CODE=%ERRORLEVEL%"

echo.
if "%INSTALL_EXIT_CODE%"=="0" (
    color 0A
    echo ============================================================
    echo   SETUP COMPLETE! AI Knowledge Hub is ready to run.
    echo ============================================================
    echo.
    echo Next step - To start the application, double-click:
    echo   START_RAG_SYSTEM.bat
    echo.
) else (
    color 0C
    echo ============================================================
    echo   [ERROR] Installation encountered errors.
    echo   Please review the log output above for details.
    echo ============================================================
    echo.
)

echo Press any key to close this window...
pause >nul
exit /b %INSTALL_EXIT_CODE%
