param(
    [switch]$Latest,
    [switch]$Force,
    [switch]$ValidateOnly,
    [switch]$SkipBuild,
    [switch]$NoDockerSync
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$BackendRoot = Join-Path $ProjectRoot "backend"
$FrontendRoot = Join-Path $ProjectRoot "frontend"
$RuntimeRoot = Join-Path $ProjectRoot ".runtime"
$PythonRoot = Join-Path $RuntimeRoot "python"
$PackagesRoot = Join-Path $RuntimeRoot "python-packages"
$LogsRoot = Join-Path $RuntimeRoot "logs"
$VenvRoot = Join-Path $ProjectRoot ".venv"
$PythonExe = Join-Path $PythonRoot "python.exe"
$RequirementsFile = Join-Path $BackendRoot "requirements.txt"
$PackageJsonFile = Join-Path $FrontendRoot "package.json"
$PackageLockFile = Join-Path $FrontendRoot "package-lock.json"
$EnvFile = Join-Path $ProjectRoot ".env"
$EnvExample = Join-Path $ProjectRoot ".env.example"
$ValidateScript = Join-Path $PSScriptRoot "validate_system.py"

function Write-Section {
    param([string]$Title)
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "  $Title" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan
}

function Write-Status {
    param([string]$Tag, [string]$Message, [string]$Color = "White")
    Write-Host ("[{0}] " -f $Tag) -NoNewline -ForegroundColor $Color
    Write-Host $Message
}

function Invoke-Native {
    param([scriptblock]$Command)
    $oldEap = $global:ErrorActionPreference
    $global:ErrorActionPreference = "SilentlyContinue"
    try {
        $out = & $Command 2>&1 | Out-String
        return @{ Output = $out; ExitCode = $LASTEXITCODE }
    }
    finally {
        $global:ErrorActionPreference = $oldEap
    }
}

function Get-RuntimeArchitecture {
    $architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    if ($architecture -match "ARM64") { return "arm64" }
    return "amd64"
}

function Invoke-RuntimeDownload {
    param([string]$Uri, [string]$Destination)
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    try {
        Invoke-WebRequest -Uri $Uri -OutFile $Destination -UseBasicParsing
    }
    catch {
        throw "Could not download $Uri. Please check your internet connection and retry. $($_.Exception.Message)"
    }
}

function Configure-PythonPth {
    param([string]$Directory, [string]$RelativePackages)
    $pthFile = Get-ChildItem -LiteralPath $Directory -Filter "*._pth" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $pthFile) {
        $pthFile = Join-Path $Directory "python312._pth"
    } else {
        $pthFile = $pthFile.FullName
    }
    $pthLines = @(
        "python312.zip",
        ".",
        $RelativePackages,
        "..\..\backend",
        "import site"
    )
    Set-Content -LiteralPath $pthFile -Value $pthLines -Encoding Ascii -Force
}

function Ensure-VenvEnvironment {
    $scriptsDir = Join-Path $VenvRoot "Scripts"
    $libDir = Join-Path $VenvRoot "Lib"
    $sitePackagesDir = Join-Path $libDir "site-packages"

    if (-not (Test-Path -LiteralPath $scriptsDir)) {
        New-Item -ItemType Directory -Path $scriptsDir -Force | Out-Null
    }
    if (-not (Test-Path -LiteralPath $libDir)) {
        New-Item -ItemType Directory -Path $libDir -Force | Out-Null
    }

    # Synchronize python runtime binaries to .venv\Scripts
    Copy-Item -Path (Join-Path $PythonRoot "*") -Destination $scriptsDir -Recurse -Force
    Configure-PythonPth -Directory $scriptsDir -RelativePackages "..\..\.runtime\python-packages"

    # Ensure site-packages junction exists
    New-Item -ItemType Directory -Force -Path $PackagesRoot | Out-Null
    if (-not (Test-Path -LiteralPath $sitePackagesDir)) {
        & cmd /c mklink /J "$sitePackagesDir" "$PackagesRoot" | Out-Null
    }

    $pyvenvCfg = Join-Path $VenvRoot "pyvenv.cfg"
    if (-not (Test-Path -LiteralPath $pyvenvCfg)) {
        $cfgContent = @"
home = $PythonRoot
include-system-site-packages = false
version = 3.12.10
executable = $scriptsDir\python.exe
command = $scriptsDir\python.exe -m venv $VenvRoot
"@
        Set-Content -LiteralPath $pyvenvCfg -Value $cfgContent -Force
    }
}

function Resolve-PythonToolchain {
    if (-not (Test-Path -LiteralPath $PythonExe)) {
        Write-Status "DOWNLOAD" "Downloading portable Python 3.12 runtime..." "Yellow"
        $pythonArch = Get-RuntimeArchitecture
        $pythonZip = Join-Path $RuntimeRoot "python-3.12.10-embed-$pythonArch.zip"
        New-Item -ItemType Directory -Force -Path $RuntimeRoot, $PythonRoot | Out-Null
        Invoke-RuntimeDownload -Uri "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-$pythonArch.zip" -Destination $pythonZip
        Expand-Archive -LiteralPath $pythonZip -DestinationPath $PythonRoot -Force
    }
    Configure-PythonPth -Directory $PythonRoot -RelativePackages "..\python-packages"
    return $PythonExe
}

function Resolve-NodeToolchain {
    # 1. Check NVM Node
    $nvmNode = "C:\nvm4w\nodejs\node.exe"
    $nvmNpm = "C:\nvm4w\nodejs\npm.cmd"
    if ((Test-Path -LiteralPath $nvmNode) -and (Test-Path -LiteralPath $nvmNpm)) {
        return @{ Node = $nvmNode; Npm = $nvmNpm; Source = "nvm" }
    }

    # 2. Check System Node & npm
    $systemNode = Get-Command node.exe -ErrorAction SilentlyContinue
    $systemNpm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if ($systemNode -and $systemNpm) {
        try {
            $versionText = (& $systemNode.Source --version).Trim().TrimStart("v")
            if ([version]$versionText -ge [version]"18.0.0") {
                return @{ Node = $systemNode.Source; Npm = $systemNpm.Source; Source = "system ($versionText)" }
            }
        }
        catch { }
    }

    # 3. Check Portable Node
    $portableNode = Get-ChildItem -LiteralPath (Join-Path $RuntimeRoot "node") -Filter node.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($portableNode) {
        $npmCmd = Join-Path $portableNode.Directory.FullName "npm.cmd"
        if (Test-Path -LiteralPath $npmCmd) {
            return @{ Node = $portableNode.FullName; Npm = $npmCmd; Source = "portable" }
        }
    }

    # 4. Download Portable Node.js 22 LTS
    Write-Status "DOWNLOAD" "Downloading portable Node.js 22 LTS runtime..." "Yellow"
    $nodeVersion = "22.14.0"
    $nodeArch = if ((Get-RuntimeArchitecture) -eq "arm64") { "arm64" } else { "x64" }
    $nodeArchive = Join-Path $RuntimeRoot "node-v$nodeVersion-win-$nodeArch.zip"
    $nodeDir = Join-Path $RuntimeRoot "node"
    New-Item -ItemType Directory -Force -Path $RuntimeRoot, $nodeDir | Out-Null
    Invoke-RuntimeDownload -Uri "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-$nodeArch.zip" -Destination $nodeArchive
    Expand-Archive -LiteralPath $nodeArchive -DestinationPath $nodeDir -Force
    $downloadedNode = Get-ChildItem -LiteralPath $nodeDir -Filter node.exe -Recurse | Select-Object -First 1
    $downloadedNpm = Join-Path $downloadedNode.Directory.FullName "npm.cmd"
    return @{ Node = $downloadedNode.FullName; Npm = $downloadedNpm; Source = "portable" }
}

$startTime = Get-Date
Write-Section "AI Knowledge Hub - One-Click Dependency Installer & Updater"
Write-Host "Started at: $($startTime.ToString('yyyy-MM-dd HH:mm:ss'))"
if ($ValidateOnly) {
    Write-Host "Mode: VALIDATE ONLY" -ForegroundColor Cyan
} elseif ($Latest) {
    Write-Host "Mode: UPGRADE TO LATEST COMPATIBLE VERSIONS" -ForegroundColor Yellow
} elseif ($Force) {
    Write-Host "Mode: FORCE REINSTALL ALL PACKAGES" -ForegroundColor Yellow
} else {
    Write-Host "Mode: SMART INSTALL / UPDATE (FAST)" -ForegroundColor Green
}

$backendAction = "NONE"
$frontendAction = "NONE"
$backendValidation = "PENDING"
$frontendValidation = "PENDING"
$dockerSyncStatus = "N/A"

# -------------------------------------------------------------
# STEP 1: INITIALIZE DIRECTORIES & CONFIGURATION (.env)
# -------------------------------------------------------------
Write-Host ""
Write-Host "[1/4] Preparing directories and configuration..." -ForegroundColor Cyan

New-Item -ItemType Directory -Force -Path (Join-Path $BackendRoot "data\uploads") | Out-Null
New-Item -ItemType Directory -Force -Path $PackagesRoot | Out-Null
New-Item -ItemType Directory -Force -Path $LogsRoot | Out-Null
Write-Status "OK" "Directories initialized (backend/data/uploads, .runtime/logs, .runtime/python-packages)" "Green"

if (-not (Test-Path -LiteralPath $EnvFile)) {
    if (Test-Path -LiteralPath $EnvExample) {
        Copy-Item -Path $EnvExample -Destination $EnvFile
        Write-Status "OK" "Created .env configuration file from .env.example" "Green"
    } else {
        Write-Status "WARN" ".env.example not found; skipping .env creation" "Yellow"
    }
} else {
    Write-Status "OK" ".env configuration file already exists" "Green"
}

# -------------------------------------------------------------
# STEP 2: SETUP PYTHON & BACKEND DEPENDENCIES
# -------------------------------------------------------------
Write-Host ""
Write-Host "[2/4] Setting up Python backend dependencies..." -ForegroundColor Cyan

$resolvedPython = Resolve-PythonToolchain
Write-Status "OK" "Python runtime: $resolvedPython" "Green"

Ensure-VenvEnvironment
Write-Status "OK" "Virtual environment (.venv) linked to site-packages" "Green"

# Bootstrap pip if missing
$getPipFile = Join-Path $RuntimeRoot "get-pip.py"
if (-not (Test-Path -LiteralPath (Join-Path $PackagesRoot "pip"))) {
    Write-Status "BOOTSTRAP" "Bootstrapping pip package manager..." "Cyan"
    Invoke-RuntimeDownload -Uri "https://bootstrap.pypa.io/get-pip.py" -Destination $getPipFile
    & $resolvedPython $getPipFile --target $PackagesRoot
    if ($LASTEXITCODE -ne 0) { throw "Failed to bootstrap pip." }
}

$reqHash = (Get-FileHash -LiteralPath $RequirementsFile -Algorithm SHA256).Hash
$reqMarker = Join-Path $PackagesRoot ".requirements.sha256"
$installedReqHash = if (Test-Path -LiteralPath $reqMarker) { (Get-Content -LiteralPath $reqMarker -Raw).Trim() } else { "" }

if ($ValidateOnly) {
    Write-Status "BYPASS" "Validation-only mode: skipping backend package installation." "DarkYellow"
    $backendAction = "BYPASSED"
}
elseif ($Latest) {
    Write-Status "UPDATE" "Upgrading Python dependencies to latest compatible versions..." "Yellow"
    $env:RAG_PORTABLE_PACKAGES = $PackagesRoot
    $env:RAG_REQUIREMENTS_FILE = $RequirementsFile
    $installCode = "import os,sys; sys.path.insert(0,os.environ['RAG_PORTABLE_PACKAGES']); from pip._internal.cli.main import main; raise SystemExit(main(['install','--upgrade','--target',os.environ['RAG_PORTABLE_PACKAGES'],'-r',os.environ['RAG_REQUIREMENTS_FILE']]))"
    & $resolvedPython -c $installCode
    if ($LASTEXITCODE -ne 0) { throw "Backend package upgrade failed." }
    Set-Content -LiteralPath $reqMarker -Value $reqHash -NoNewline
    $backendAction = "UPGRADED"
    Write-Status "SUCCESS" "Backend dependencies upgraded successfully." "Green"
}
elseif ($Force -or ($installedReqHash -ne $reqHash) -or (-not (Test-Path -LiteralPath (Join-Path $PackagesRoot "fastapi")))) {
    Write-Status "INSTALL" "Installing/updating missing backend dependencies..." "Cyan"
    $env:RAG_PORTABLE_PACKAGES = $PackagesRoot
    $env:RAG_REQUIREMENTS_FILE = $RequirementsFile
    $installCode = "import os,sys; sys.path.insert(0,os.environ['RAG_PORTABLE_PACKAGES']); from pip._internal.cli.main import main; raise SystemExit(main(['install','--upgrade','--target',os.environ['RAG_PORTABLE_PACKAGES'],'-r',os.environ['RAG_REQUIREMENTS_FILE']]))"
    & $resolvedPython -c $installCode
    if ($LASTEXITCODE -ne 0) { throw "Backend package installation failed." }
    Set-Content -LiteralPath $reqMarker -Value $reqHash -NoNewline
    $backendAction = "INSTALLED"
    Write-Status "SUCCESS" "Backend dependencies installed successfully." "Green"
}
else {
    Write-Status "BYPASS" "Backend dependencies already up to date (SHA256: $($reqHash.Substring(0,10))...). Skipping download." "Green"
    $backendAction = "UP-TO-DATE"
}

# Run backend validation
Write-Host "  -> Running backend import and route validation..." -NoNewline
$valResult = Invoke-Native { & $resolvedPython "$ValidateScript" }
if ($valResult.ExitCode -eq 0 -and ($valResult.Output -match "ALL_MODULES_OK")) {
    $backendValidation = "PASS"
    Write-Host " [PASS]" -ForegroundColor Green
} else {
    $backendValidation = "FAIL"
    Write-Host " [FAIL]" -ForegroundColor Red
    Write-Host $valResult.Output -ForegroundColor Red
    throw "Backend validation failed. Please check package dependencies."
}

# -------------------------------------------------------------
# STEP 3: SETUP NODE.JS & FRONTEND DEPENDENCIES
# -------------------------------------------------------------
Write-Host ""
Write-Host "[3/4] Setting up Frontend Node.js dependencies..." -ForegroundColor Cyan

$nodeInfo = Resolve-NodeToolchain
Write-Status "OK" "Node toolchain: $($nodeInfo.Node) ($($nodeInfo.Source))" "Green"
Write-Status "OK" "Package manager: $($nodeInfo.Npm)" "Green"

$lockHash = if (Test-Path -LiteralPath $PackageLockFile) {
    (Get-FileHash -LiteralPath $PackageLockFile -Algorithm SHA256).Hash
} else {
    (Get-FileHash -LiteralPath $PackageJsonFile -Algorithm SHA256).Hash
}
$frontendMarker = Join-Path $RuntimeRoot ".frontend-dependencies.sha256"
$installedLockHash = if (Test-Path -LiteralPath $frontendMarker) { (Get-Content -LiteralPath $frontendMarker -Raw).Trim() } else { "" }
$nodeModulesDir = Join-Path $FrontendRoot "node_modules"

Push-Location $FrontendRoot
try {
    if ($ValidateOnly) {
        Write-Status "BYPASS" "Validation-only mode: skipping frontend installation." "DarkYellow"
        $frontendAction = "BYPASSED"
    }
    elseif ($Latest) {
        Write-Status "UPDATE" "Upgrading frontend dependencies to latest versions..." "Yellow"
        & $nodeInfo.Npm update
        if ($LASTEXITCODE -ne 0) { throw "npm update failed." }
        $newLockHash = (Get-FileHash -LiteralPath $PackageLockFile -Algorithm SHA256).Hash
        Set-Content -LiteralPath $frontendMarker -Value $newLockHash -NoNewline
        $frontendAction = "UPGRADED"
        Write-Status "SUCCESS" "Frontend dependencies upgraded successfully." "Green"
    }
    elseif ($Force -or ($installedLockHash -ne $lockHash) -or (-not (Test-Path -LiteralPath $nodeModulesDir))) {
        Write-Status "INSTALL" "Installing frontend packages (npm install)..." "Cyan"
        & $nodeInfo.Npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed in frontend directory." }
        $newLockHash = (Get-FileHash -LiteralPath $PackageLockFile -Algorithm SHA256).Hash
        Set-Content -LiteralPath $frontendMarker -Value $newLockHash -NoNewline
        $frontendAction = "INSTALLED"
        Write-Status "SUCCESS" "Frontend npm packages installed successfully." "Green"
    }
    else {
        Write-Status "BYPASS" "Frontend packages already up to date (SHA256: $($lockHash.Substring(0,10))...). Skipping npm install." "Green"
        $frontendAction = "UP-TO-DATE"
    }

    if (-not $SkipBuild) {
        Write-Host "  -> Validating frontend build (TypeScript + Vite)..." -NoNewline
        $buildResult = Invoke-Native { & $nodeInfo.Npm run build }
        if ($buildResult.ExitCode -eq 0) {
            $frontendValidation = "PASS"
            Write-Host " [PASS]" -ForegroundColor Green
        } else {
            $frontendValidation = "FAIL"
            Write-Host " [FAIL]" -ForegroundColor Red
            Write-Host $buildResult.Output -ForegroundColor Red
            throw "Frontend build compilation failed."
        }
    } else {
        $frontendValidation = "SKIPPED"
        Write-Status "SKIP" "Skipping frontend production build test as requested." "Yellow"
    }
}
finally {
    Pop-Location
}

# -------------------------------------------------------------
# STEP 4: DOCKER LIVE SYNC (IF RUNNING)
# -------------------------------------------------------------
if (-not $NoDockerSync) {
    $dockerCmd = Get-Command docker.exe -ErrorAction SilentlyContinue
    if ($dockerCmd) {
        $runningContainers = @(& docker ps --format "{{.Names}}" 2>$null)
        $hasBackend = $runningContainers -contains "rag_system-backend-1"
        $hasFrontend = $runningContainers -contains "rag_system-frontend-1"

        if ($hasBackend -or $hasFrontend) {
            Write-Host ""
            Write-Host "  -> Syncing running Docker containers..." -NoNewline
            try {
                if ($hasBackend) {
                    & docker cp "$ProjectRoot\backend\app" "rag_system-backend-1:/app/" | Out-Null
                }
                if ($hasFrontend -and (Test-Path -LiteralPath (Join-Path $FrontendRoot "dist"))) {
                    & docker cp "$FrontendRoot\dist\." "rag_system-frontend-1:/usr/share/nginx/html/" | Out-Null
                }
                $dockerSyncStatus = "SYNCED"
                Write-Host " [SYNCED]" -ForegroundColor Green
            }
            catch {
                $dockerSyncStatus = "WARNING"
                Write-Host " [WARNING: $($_.Exception.Message)]" -ForegroundColor Yellow
            }
        }
    }
}

# -------------------------------------------------------------
# STEP 5: SUMMARY REPORT & INSTRUCTIONS
# -------------------------------------------------------------
$elapsed = (Get-Date) - $startTime
Write-Section "Installation & Update Summary"
Write-Host ("  {0,-28} : {1}" -f "Backend Libraries", $backendAction) -ForegroundColor Green
Write-Host ("  {0,-28} : {1}" -f "Frontend Libraries", $frontendAction) -ForegroundColor Green
Write-Host ("  {0,-28} : {1}" -f "Backend Validation", $backendValidation) -ForegroundColor Green
Write-Host ("  {0,-28} : {1}" -f "Frontend Build Validation", $frontendValidation) -ForegroundColor Green
Write-Host ("  {0,-28} : {1}" -f "Configuration (.env)", "Ready [OK]") -ForegroundColor Green
if ($dockerSyncStatus -ne "N/A") {
    Write-Host ("  {0,-28} : {1}" -f "Docker Live Sync", $dockerSyncStatus) -ForegroundColor $(if ($dockerSyncStatus -eq "SYNCED") { "Green" } else { "Yellow" })
}
Write-Host ("  {0,-28} : {1:N2} seconds" -f "Total Execution Time", $elapsed.TotalSeconds) -ForegroundColor Cyan
Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  ALL DEPENDENCIES ARE INSTALLED AND READY TO RUN!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "How to start AI Knowledge Hub:" -ForegroundColor Cyan
Write-Host "  1. One-Click Launcher (Recommended):" -ForegroundColor White
Write-Host "     Double-click: START_RAG_SYSTEM.bat" -ForegroundColor Yellow
Write-Host "     (Auto-detects Docker or Local mode, runs health checks, and opens browser)" -ForegroundColor Gray
Write-Host ""
Write-Host "  2. Manual Local Development:" -ForegroundColor White
Write-Host "     Backend:  .venv\Scripts\activate ; cd backend ; uvicorn app.main:app --reload" -ForegroundColor Gray
Write-Host "     Frontend: cd frontend ; npm run dev" -ForegroundColor Gray
Write-Host ""
