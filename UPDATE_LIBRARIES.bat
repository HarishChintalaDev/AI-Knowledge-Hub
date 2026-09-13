@echo off
setlocal EnableExtensions
title AI Knowledge Hub - Library and Dependency Updater
color 0B

cd /d "%~dp0"

echo ============================================================
echo   AI Knowledge Hub - Dependency Updater and Validator
echo ============================================================
echo.

where powershell.exe >nul 2>&1
if errorlevel 1 (
    color 0C
    echo [ERROR] Windows PowerShell was not found on this computer.
    pause
    exit /b 1
)

set "PS_ARGS="
:parse_args
if "%~1"=="" goto run_updater
if /I "%~1"=="--latest" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="-latest" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="latest" set "PS_ARGS=%PS_ARGS% -Latest"
if /I "%~1"=="--force" set "PS_ARGS=%PS_ARGS% -Force"
if /I "%~1"=="-force" set "PS_ARGS=%PS_ARGS% -Force"
if /I "%~1"=="force" set "PS_ARGS=%PS_ARGS% -Force"
if /I "%~1"=="--validate" set "PS_ARGS=%PS_ARGS% -ValidateOnly"
if /I "%~1"=="-validate" set "PS_ARGS=%PS_ARGS% -ValidateOnly"
if /I "%~1"=="validate" set "PS_ARGS=%PS_ARGS% -ValidateOnly"
shift
goto parse_args

:run_updater
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\update-libraries.ps1" %PS_ARGS%
set "UPDATE_EXIT_CODE=%ERRORLEVEL%"

echo.
if "%UPDATE_EXIT_CODE%"=="0" (
    color 0A
    echo Update and validation finished successfully.
) else (
    color 0C
    echo Update encountered errors. Read the log output above.
)

echo.
echo Press any key to close this window...
pause >nul
exit /b %UPDATE_EXIT_CODE%
