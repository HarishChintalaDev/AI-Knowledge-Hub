param(
    [switch]$Latest,
    [switch]$Force,
    [switch]$ValidateOnly,
    [switch]$NoDockerSync
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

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

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RuntimeRoot = Join-Path $ProjectRoot ".runtime"
$PythonExe = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
$PortablePythonExe = Join-Path $RuntimeRoot "python\python.exe"
$PackagesRoot = Join-Path $RuntimeRoot "python-packages"
$RequirementsFile = Join-Path $ProjectRoot "backend\requirements.txt"
$FrontendRoot = Join-Path $ProjectRoot "frontend"
$PackageJsonFile = Join-Path $FrontendRoot "package.json"
$PackageLockFile = Join-Path $FrontendRoot "package-lock.json"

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

function Resolve-PythonToolchain {
    if (Test-Path -LiteralPath $PythonExe) {
        return $PythonExe
    }
    if (Test-Path -LiteralPath $PortablePythonExe) {
        return $PortablePythonExe
    }
    $systemPython = Get-Command python.exe -ErrorAction SilentlyContinue
    if ($systemPython) {
        return $systemPython.Source
    }
    throw "Python executable not found in .venv, .runtime, or system PATH."
}

function Resolve-NodeToolchain {
    $nvmNode = "C:\nvm4w\nodejs\node.exe"
    $nvmNpm = "C:\nvm4w\nodejs\npm.cmd"
    if ((Test-Path -LiteralPath $nvmNode) -and (Test-Path -LiteralPath $nvmNpm)) {
        return @{ Node = $nvmNode; Npm = $nvmNpm; Source = "nvm" }
    }

    $systemNode = Get-Command node.exe -ErrorAction SilentlyContinue
    $systemNpm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if ($systemNode -and $systemNpm) {
        return @{ Node = $systemNode.Source; Npm = $systemNpm.Source; Source = "system" }
    }

    $portableNode = Get-ChildItem -LiteralPath (Join-Path $RuntimeRoot "node") -Filter node.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($portableNode) {
        $npmCmd = Join-Path $portableNode.Directory.FullName "npm.cmd"
        if (Test-Path -LiteralPath $npmCmd) {
            return @{ Node = $portableNode.FullName; Npm = $npmCmd; Source = "portable" }
        }
    }

    throw "Node.js / npm not found. Please verify Node.js installation."
}

function Ensure-VenvJunction {
    $venvDir = Join-Path $ProjectRoot ".venv"
    $scriptsDir = Join-Path $venvDir "Scripts"
    $libDir = Join-Path $venvDir "Lib"
    $sitePackagesDir = Join-Path $libDir "site-packages"

    if (-not (Test-Path -LiteralPath $scriptsDir)) {
        New-Item -ItemType Directory -Path $scriptsDir -Force | Out-Null
    }
    if (-not (Test-Path -LiteralPath $libDir)) {
        New-Item -ItemType Directory -Path $libDir -Force | Out-Null
    }

    if (-not (Test-Path -LiteralPath (Join-Path $scriptsDir "python.exe")) -and (Test-Path -LiteralPath $PortablePythonExe)) {
        Copy-Item -Path (Join-Path $RuntimeRoot "python\*") -Destination $scriptsDir -Recurse -Force
    }

    $pyvenvCfg = Join-Path $venvDir "pyvenv.cfg"
    if (-not (Test-Path -LiteralPath $pyvenvCfg)) {
        $cfgContent = @"
home = $RuntimeRoot\python
include-system-site-packages = false
version = 3.12.10
executable = $scriptsDir\python.exe
command = $scriptsDir\python.exe -m venv $venvDir
"@
        Set-Content -LiteralPath $pyvenvCfg -Value $cfgContent -Force
    }

    if (-not (Test-Path -LiteralPath $sitePackagesDir)) {
        & cmd /c mklink /J "$sitePackagesDir" "$PackagesRoot" | Out-Null
    }
}

$startTime = Get-Date
Write-Section "AI Knowledge Hub - Smart Library & Dependency Updater"
Write-Host "Started at: $($startTime.ToString('yyyy-MM-dd HH:mm:ss'))"
if ($Latest) { Write-Host "Mode: UPGRADE TO LATEST COMPATIBLE VERSIONS" -ForegroundColor Yellow }
elseif ($Force) { Write-Host "Mode: FORCE REINSTALL ALL LIBRARIES" -ForegroundColor Yellow }
elseif ($ValidateOnly) { Write-Host "Mode: VALIDATION ONLY (NO INSTALL)" -ForegroundColor Cyan }
else { Write-Host "Mode: SMART UPDATE (BYPASS REDUNDANT DOWNLOADS)" -ForegroundColor Green }

$backendAction = "NONE"
$frontendAction = "NONE"
$backendValidation = "PENDING"
$frontendValidation = "PENDING"
$dockerSyncStatus = "N/A"

# -------------------------------------------------------------
# 1. RESOLVE TOOLCHAINS
# -------------------------------------------------------------
Write-Host ""
Write-Host "[1/4] Detecting Runtime Toolchains..." -ForegroundColor Cyan

Ensure-VenvJunction
$resolvedPython = Resolve-PythonToolchain
Write-Status "OK" "Python runtime: $resolvedPython" "Green"

$resolvedNode = Resolve-NodeToolchain
Write-Status "OK" "Node toolchain: $($resolvedNode.Node) ($($resolvedNode.Source))" "Green"
Write-Status "OK" "Package manager: $($resolvedNode.Npm)" "Green"

# -------------------------------------------------------------
# 2. BACKEND DEPENDENCIES (PYTHON)
# -------------------------------------------------------------
Write-Host ""
Write-Host "[2/4] Checking Backend Python Libraries..." -ForegroundColor Cyan

$reqHash = (Get-FileHash -LiteralPath $RequirementsFile -Algorithm SHA256).Hash
$reqMarker = Join-Path $PackagesRoot ".requirements.sha256"
$installedReqHash = if (Test-Path -LiteralPath $reqMarker) { (Get-Content -LiteralPath $reqMarker -Raw).Trim() } else { "" }

if ($ValidateOnly) {
    Write-Status "BYPASS" "Validation-only mode: skipping backend installation." "DarkYellow"
    $backendAction = "BYPASSED"
}
elseif ($Latest) {
    Write-Status "UPDATE" "Upgrading Python dependencies to latest compatible versions..." "Yellow"
    $env:PYTHONPATH = "$PackagesRoot;$ProjectRoot\backend"
    & $resolvedPython -m pip install --upgrade --target "$PackagesRoot" -r "$RequirementsFile"
    if ($LASTEXITCODE -ne 0) { throw "Backend package upgrade failed." }
    Set-Content -LiteralPath $reqMarker -Value $reqHash -NoNewline
    $backendAction = "UPGRADED"
    Write-Status "SUCCESS" "Backend dependencies upgraded successfully." "Green"
}
elseif ($Force -or ($installedReqHash -ne $reqHash) -or (-not (Test-Path -LiteralPath (Join-Path $PackagesRoot "fastapi")))) {
    Write-Status "INSTALL" "Installing/updating missing backend dependencies..." "Cyan"
    $env:PYTHONPATH = "$PackagesRoot;$ProjectRoot\backend"
    & $resolvedPython -m pip install --target "$PackagesRoot" -r "$RequirementsFile"
    if ($LASTEXITCODE -ne 0) { throw "Backend package installation failed." }
    Set-Content -LiteralPath $reqMarker -Value $reqHash -NoNewline
    $backendAction = "INSTALLED"
    Write-Status "SUCCESS" "Backend dependencies installed successfully." "Green"
}
else {
    Write-Status "BYPASS" "Backend dependencies are up-to-date (SHA256: $($reqHash.Substring(0,12))...). Skipping download." "Green"
    $backendAction = "BYPASSED"
}

# -------------------------------------------------------------
# 3. FRONTEND DEPENDENCIES (NPM)
# -------------------------------------------------------------
Write-Host ""
Write-Host "[3/4] Checking Frontend Node.js Libraries..." -ForegroundColor Cyan

$lockHash = if (Test-Path -LiteralPath $PackageLockFile) {
    (Get-FileHash -LiteralPath $PackageLockFile -Algorithm SHA256).Hash
} else {
    (Get-FileHash -LiteralPath $PackageJsonFile -Algorithm SHA256).Hash
}
$frontendMarker = Join-Path $RuntimeRoot ".frontend-dependencies.sha256"
$installedLockHash = if (Test-Path -LiteralPath $frontendMarker) { (Get-Content -LiteralPath $frontendMarker -Raw).Trim() } else { "" }
$nodeModulesDir = Join-Path $FrontendRoot "node_modules"

if ($ValidateOnly) {
    Write-Status "BYPASS" "Validation-only mode: skipping frontend installation." "DarkYellow"
    $frontendAction = "BYPASSED"
}
elseif ($Latest) {
    Write-Status "UPDATE" "Upgrading frontend dependencies to latest versions..." "Yellow"
    Push-Location $FrontendRoot
    try {
        & $resolvedNode.Npm update
        if ($LASTEXITCODE -ne 0) { throw "npm update failed." }
        $newLockHash = (Get-FileHash -LiteralPath $PackageLockFile -Algorithm SHA256).Hash
        Set-Content -LiteralPath $frontendMarker -Value $newLockHash -NoNewline
        $frontendAction = "UPGRADED"
        Write-Status "SUCCESS" "Frontend dependencies upgraded successfully." "Green"
    }
    finally { Pop-Location }
}
elseif ($Force -or ($installedLockHash -ne $lockHash) -or (-not (Test-Path -LiteralPath $nodeModulesDir))) {
    Write-Status "INSTALL" "Installing frontend packages (npm install)..." "Cyan"
    Push-Location $FrontendRoot
    try {
        & $resolvedNode.Npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
        $newLockHash = (Get-FileHash -LiteralPath $PackageLockFile -Algorithm SHA256).Hash
        Set-Content -LiteralPath $frontendMarker -Value $newLockHash -NoNewline
        $frontendAction = "INSTALLED"
        Write-Status "SUCCESS" "Frontend dependencies installed successfully." "Green"
    }
    finally { Pop-Location }
}
else {
    Write-Status "BYPASS" "Frontend dependencies are up-to-date (SHA256: $($lockHash.Substring(0,12))...). Skipping download." "Green"
    $frontendAction = "BYPASSED"
}

# -------------------------------------------------------------
# 4. SYSTEM VALIDATION
# -------------------------------------------------------------
Write-Host ""
Write-Host "[4/4] Validating Installation & Compatibility..." -ForegroundColor Cyan

# A. Backend Validation
Write-Host "  -> Running Python import and router validation test..." -NoNewline
$validateScriptPath = Join-Path $PSScriptRoot "validate_system.py"
$valResult = Invoke-Native { & $resolvedPython "$validateScriptPath" }
if ($valResult.ExitCode -eq 0 -and ($valResult.Output -match "ALL_MODULES_OK")) {
    $backendValidation = "PASS"
    Write-Host " [PASS]" -ForegroundColor Green
}
else {
    $backendValidation = "FAIL"
    Write-Host " [FAIL]" -ForegroundColor Red
    Write-Host "Backend validation error: $($valResult.Output)" -ForegroundColor Red
    throw "Backend validation failed. Check package compatibility."
}

# B. Frontend Validation
Write-Host "  -> Running Frontend TypeScript check and production build..." -NoNewline
Push-Location $FrontendRoot
try {
    $npmExecutable = $resolvedNode.Npm
    $buildResult = Invoke-Native { & $npmExecutable run build }
    if ($buildResult.ExitCode -eq 0) {
        $frontendValidation = "PASS"
        Write-Host " [PASS]" -ForegroundColor Green
    }
    else {
        $frontendValidation = "FAIL"
        Write-Host " [FAIL]" -ForegroundColor Red
        Write-Host "Frontend build error: $($buildResult.Output)" -ForegroundColor Red
        throw "Frontend compilation failed."
    }
}
finally { Pop-Location }

# C. Docker Sync (if running)
if (-not $NoDockerSync) {
    $dockerCmd = Get-Command docker.exe -ErrorAction SilentlyContinue
    if ($dockerCmd) {
        $runningContainers = @(& docker ps --format "{{.Names}}" 2>$null)
        $hasBackend = $runningContainers -contains "rag_system-backend-1"
        $hasFrontend = $runningContainers -contains "rag_system-frontend-1"

        if ($hasBackend -or $hasFrontend) {
            Write-Host "  -> Syncing running Docker containers..." -NoNewline
            try {
                if ($hasBackend) {
                    & docker cp "$ProjectRoot\backend\app" "rag_system-backend-1:/app/" | Out-Null
                }
                if ($hasFrontend) {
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
# SUMMARY REPORT
# -------------------------------------------------------------
$elapsed = (Get-Date) - $startTime
Write-Section "Update & Validation Summary"
Write-Host ("  {0,-26} : {1}" -f "Backend Libraries", $backendAction) -ForegroundColor $(if ($backendAction -eq "BYPASSED") { "Green" } else { "Yellow" })
Write-Host ("  {0,-26} : {1}" -f "Frontend Libraries", $frontendAction) -ForegroundColor $(if ($frontendAction -eq "BYPASSED") { "Green" } else { "Yellow" })
Write-Host ("  {0,-26} : {1}" -f "Backend Validation", $backendValidation) -ForegroundColor Green
Write-Host ("  {0,-26} : {1}" -f "Frontend Build Validation", $frontendValidation) -ForegroundColor Green
Write-Host ("  {0,-26} : {1}" -f "Docker Live Sync", $dockerSyncStatus) -ForegroundColor $(if ($dockerSyncStatus -eq "SYNCED") { "Green" } else { "Gray" })
Write-Host ("  {0,-26} : {1:N2} seconds" -f "Total Execution Time", $elapsed.TotalSeconds) -ForegroundColor Cyan
Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  ALL LIBRARIES ARE UP-TO-DATE AND VERIFIED PROPERLY!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
