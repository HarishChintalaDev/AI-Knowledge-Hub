param(
    [ValidateSet("Start", "Stop", "Logs")]
    [string]$Action = "Start",
    [switch]$NoBrowser,
    [int]$BackendPort = 0,
    [int]$WebPort = 0
)

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RuntimeRoot = Join-Path $ProjectRoot ".runtime"
$PythonRoot = Join-Path $RuntimeRoot "python"
$PackagesRoot = Join-Path $RuntimeRoot "python-packages"
$LogsRoot = Join-Path $RuntimeRoot "logs"
$ProcessFile = Join-Path $RuntimeRoot "local-processes.json"
$PythonExe = Join-Path $PythonRoot "python.exe"
$NodeRoot = Join-Path $RuntimeRoot "node"
$BackendScript = Join-Path $PSScriptRoot "portable_backend.py"
$FrontendScript = Join-Path $PSScriptRoot "portable_frontend.cmd"

function Test-Endpoint {
    param([string]$Url)
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return $response.StatusCode -ge 200 -and $response.StatusCode -lt 400
    }
    catch {
        return $false
    }
}

function Test-PortAvailable {
    param([int]$Port)
    $listener = $null
    try {
        $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
        $listener.Start()
        return $true
    }
    catch { return $false }
    finally { if ($listener) { $listener.Stop() } }
}

function Get-AvailablePort {
    param([int]$PreferredPort, [int[]]$ExcludedPorts = @())
    for ($port = $PreferredPort; $port -le ($PreferredPort + 100); $port++) {
        if ($ExcludedPorts -contains $port) { continue }
        if (Test-PortAvailable $port) { return $port }
    }
    throw "No available TCP port was found near $PreferredPort."
}

function Get-RuntimeArchitecture {
    $architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    if ($architecture -match "ARM64") { return "arm64" }
    return "amd64"
}

function Invoke-RuntimeDownload {
    param([string]$Uri, [string]$Destination)
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    try { Invoke-WebRequest -Uri $Uri -OutFile $Destination -UseBasicParsing }
    catch { throw "Could not download $Uri. Check the internet connection and retry. $($_.Exception.Message)" }
}

function Resolve-NodeToolchain {
    $systemNode = Get-Command node.exe -ErrorAction SilentlyContinue
    $systemNpm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if ($systemNode -and $systemNpm) {
        try {
            $versionText = (& $systemNode.Source --version).Trim().TrimStart("v")
            if ([version]$versionText -ge [version]"20.0.0") {
                return @{ Node = $systemNode.Source; Npm = $systemNpm.Source; Source = "system" }
            }
        }
        catch { }
    }

    $existingNode = Get-ChildItem -LiteralPath $NodeRoot -Filter node.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $existingNode) {
        $nodeVersion = "22.14.0"
        $nodeArchitecture = if ((Get-RuntimeArchitecture) -eq "arm64") { "arm64" } else { "x64" }
        $nodeArchive = Join-Path $RuntimeRoot "node-v$nodeVersion-win-$nodeArchitecture.zip"
        Write-Host "Node.js 20+ was not found. Downloading portable Node.js (one-time setup)..."
        Invoke-RuntimeDownload -Uri "https://nodejs.org/dist/v$nodeVersion/node-v$nodeVersion-win-$nodeArchitecture.zip" -Destination $nodeArchive
        New-Item -ItemType Directory -Force -Path $NodeRoot | Out-Null
        Expand-Archive -LiteralPath $nodeArchive -DestinationPath $NodeRoot -Force
        $existingNode = Get-ChildItem -LiteralPath $NodeRoot -Filter node.exe -Recurse | Select-Object -First 1
    }
    if (-not $existingNode) { throw "Portable Node.js was downloaded but node.exe could not be found." }

    $npmPath = Join-Path $existingNode.Directory.FullName "npm.cmd"
    if (-not (Test-Path -LiteralPath $npmPath)) { throw "Portable npm.cmd could not be found." }
    return @{ Node = $existingNode.FullName; Npm = $npmPath; Source = "portable" }
}

function Stop-LocalProcesses {
    if (-not (Test-Path -LiteralPath $ProcessFile)) {
        Write-Host "No local AI Knowledge Hub processes were recorded."
        return
    }

    $record = Get-Content -LiteralPath $ProcessFile -Raw | ConvertFrom-Json
    foreach ($processIdValue in @($record.backendProcessId, $record.frontendProcessId)) {
        if (-not $processIdValue) { continue }
        $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $processIdValue" -ErrorAction SilentlyContinue
        if ($processInfo -and $processInfo.CommandLine -like "*$ProjectRoot*") {
            & taskkill.exe /PID $processIdValue /T /F | Out-Null
        }
    }
    Remove-Item -LiteralPath $ProcessFile -Force -ErrorAction SilentlyContinue
}

if ($Action -eq "Stop") {
    Stop-LocalProcesses
    Write-Host "Local AI Knowledge Hub services are stopped. Data was preserved." -ForegroundColor Green
    exit 0
}

if ($Action -eq "Logs") {
    $logFiles = @(
        (Join-Path $LogsRoot "backend.out.log"),
        (Join-Path $LogsRoot "backend.error.log"),
        (Join-Path $LogsRoot "frontend.out.log"),
        (Join-Path $LogsRoot "frontend.error.log")
    ) | Where-Object { Test-Path -LiteralPath $_ }
    if (-not $logFiles) {
        Write-Host "No local logs exist yet. Start the application first."
        exit 0
    }
    Get-Content -LiteralPath $logFiles -Tail 100 -Wait
    exit 0
}

try {
    New-Item -ItemType Directory -Force -Path $RuntimeRoot, $PackagesRoot, $LogsRoot | Out-Null

    if (Test-Path -LiteralPath $ProcessFile) {
        try {
            $runningRecord = Get-Content -LiteralPath $ProcessFile -Raw | ConvertFrom-Json
            $recordedBackendPort = if ($runningRecord.backendPort) { [int]$runningRecord.backendPort } else { 8000 }
            $recordedFrontendPort = if ($runningRecord.frontendPort) { [int]$runningRecord.frontendPort } else { 5173 }
            if ((Test-Endpoint "http://127.0.0.1:$recordedBackendPort/health") -and (Test-Endpoint "http://127.0.0.1:$recordedFrontendPort/")) {
                Write-Host "AI Knowledge Hub is already running in portable mode." -ForegroundColor Green
                Write-Host "Application: http://localhost:$recordedFrontendPort"
                if (-not $NoBrowser) { Start-Process "http://localhost:$recordedFrontendPort" }
                exit 0
            }
        }
        catch { }
    }

    # Remove only previously recorded project processes before restarting them.
    if (Test-Path -LiteralPath $ProcessFile) {
        Stop-LocalProcesses
    }

    $selectedBackendPort = if ($BackendPort -gt 0) {
        if (-not (Test-PortAvailable $BackendPort)) { throw "Requested backend port $BackendPort is already in use." }
        $BackendPort
    }
    else { Get-AvailablePort -PreferredPort 8000 }
    $selectedWebPort = if ($WebPort -gt 0) {
        if ($WebPort -eq $selectedBackendPort -or -not (Test-PortAvailable $WebPort)) { throw "Requested web port $WebPort is already in use." }
        $WebPort
    }
    else { Get-AvailablePort -PreferredPort 5173 -ExcludedPorts @($selectedBackendPort) }

    $env:RAG_API_PORT = $selectedBackendPort.ToString()
    $env:RAG_WEB_PORT = $selectedWebPort.ToString()

    Write-Host "[LOCAL 1/5] Preparing portable Python..." -ForegroundColor Cyan
    if (-not (Test-Path -LiteralPath $PythonExe)) {
        $pythonArchitecture = Get-RuntimeArchitecture
        $pythonZip = Join-Path $RuntimeRoot "python-3.12.10-embed-$pythonArchitecture.zip"
        Write-Host "Downloading the portable Python runtime (one-time setup)..."
        Invoke-RuntimeDownload -Uri "https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-$pythonArchitecture.zip" -Destination $pythonZip
        Expand-Archive -LiteralPath $pythonZip -DestinationPath $PythonRoot -Force
    }

    Write-Host "[LOCAL 2/5] Installing backend dependencies..." -ForegroundColor Cyan
    $requirementsFile = Join-Path $ProjectRoot "backend\requirements.txt"
    $requirementsHash = (Get-FileHash -LiteralPath $requirementsFile -Algorithm SHA256).Hash
    $requirementsMarker = Join-Path $PackagesRoot ".requirements.sha256"
    $installedHash = if (Test-Path -LiteralPath $requirementsMarker) { (Get-Content -LiteralPath $requirementsMarker -Raw).Trim() } else { "" }
    if ($installedHash -ne $requirementsHash) {
        $getPipFile = Join-Path $RuntimeRoot "get-pip.py"
        if (-not (Test-Path -LiteralPath (Join-Path $PackagesRoot "pip"))) {
            Invoke-RuntimeDownload -Uri "https://bootstrap.pypa.io/get-pip.py" -Destination $getPipFile
            & $PythonExe $getPipFile --target $PackagesRoot
            if ($LASTEXITCODE -ne 0) { throw "pip installation failed." }
        }
        $env:RAG_PORTABLE_PACKAGES = $PackagesRoot
        $env:RAG_REQUIREMENTS_FILE = $requirementsFile
        $installCode = "import os,sys; sys.path.insert(0,os.environ['RAG_PORTABLE_PACKAGES']); from pip._internal.cli.main import main; raise SystemExit(main(['install','--upgrade','--target',os.environ['RAG_PORTABLE_PACKAGES'],'-r',os.environ['RAG_REQUIREMENTS_FILE']]))"
        & $PythonExe -c $installCode
        if ($LASTEXITCODE -ne 0) { throw "Backend dependency installation failed." }
        Set-Content -LiteralPath $requirementsMarker -Value $requirementsHash -NoNewline
    }
    else {
        Write-Host "Backend dependencies are already installed."
    }

    Write-Host "[LOCAL 3/5] Installing frontend dependencies..." -ForegroundColor Cyan
    $nodeToolchain = Resolve-NodeToolchain
    $npmCommand = $nodeToolchain.Npm
    $env:PATH = "$([System.IO.Path]::GetDirectoryName($nodeToolchain.Node));$env:PATH"
    $env:RAG_NPM_CMD = $npmCommand
    Write-Host "Using $($nodeToolchain.Source) Node.js: $($nodeToolchain.Node)"
    $lockFile = Join-Path $ProjectRoot "frontend\package-lock.json"
    $frontendHash = (Get-FileHash -LiteralPath $lockFile -Algorithm SHA256).Hash
    $frontendMarker = Join-Path $RuntimeRoot ".frontend-dependencies.sha256"
    $installedFrontendHash = if (Test-Path -LiteralPath $frontendMarker) { (Get-Content -LiteralPath $frontendMarker -Raw).Trim() } else { "" }
    if ($installedFrontendHash -ne $frontendHash -or -not (Test-Path -LiteralPath (Join-Path $ProjectRoot "frontend\node_modules"))) {
        Push-Location (Join-Path $ProjectRoot "frontend")
        try {
            & $npmCommand ci
            if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed." }
        }
        finally { Pop-Location }
        Set-Content -LiteralPath $frontendMarker -Value $frontendHash -NoNewline
    }
    else {
        Write-Host "Frontend dependencies are already installed."
    }

    Write-Host "[LOCAL 4/5] Starting backend and frontend..." -ForegroundColor Cyan
    $backendOutput = Join-Path $LogsRoot "backend.out.log"
    $backendError = Join-Path $LogsRoot "backend.error.log"
    $frontendOutput = Join-Path $LogsRoot "frontend.out.log"
    $frontendError = Join-Path $LogsRoot "frontend.error.log"

    $backendProcess = Start-Process -FilePath $PythonExe -ArgumentList ('"{0}"' -f $BackendScript) -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput $backendOutput -RedirectStandardError $backendError -PassThru
    $frontendArguments = '/d /s /c ""{0}""' -f $FrontendScript
    $frontendProcess = Start-Process -FilePath $env:ComSpec -ArgumentList $frontendArguments -WorkingDirectory $ProjectRoot -WindowStyle Hidden -RedirectStandardOutput $frontendOutput -RedirectStandardError $frontendError -PassThru

    @{
        backendProcessId = $backendProcess.Id
        frontendProcessId = $frontendProcess.Id
        backendPort = $selectedBackendPort
        frontendPort = $selectedWebPort
        startedAt = (Get-Date).ToString("o")
        mode = "local"
    } | ConvertTo-Json | Set-Content -LiteralPath $ProcessFile

    Write-Host "[LOCAL 5/5] Waiting for health checks..." -ForegroundColor Cyan
    $backendReady = $false
    for ($attempt = 1; $attempt -le 60; $attempt++) {
        if (Test-Endpoint "http://127.0.0.1:$selectedBackendPort/health") { $backendReady = $true; break }
        if ($backendProcess.HasExited) { break }
        Start-Sleep -Seconds 2
    }
    if (-not $backendReady) {
        $details = if (Test-Path $backendError) { Get-Content $backendError -Tail 30 | Out-String } else { "No backend log was produced." }
        throw "Backend failed to start.`n$details"
    }

    $frontendReady = $false
    for ($attempt = 1; $attempt -le 30; $attempt++) {
        if (Test-Endpoint "http://127.0.0.1:$selectedWebPort/") { $frontendReady = $true; break }
        if ($frontendProcess.HasExited) { break }
        Start-Sleep -Seconds 2
    }
    if (-not $frontendReady) {
        $details = if (Test-Path $frontendError) { Get-Content $frontendError -Tail 30 | Out-String } else { "No frontend log was produced." }
        throw "Frontend failed to start.`n$details"
    }

    Write-Host ""
    Write-Host "AI Knowledge Hub started successfully without Docker." -ForegroundColor Green
    Write-Host "Application:       http://localhost:$selectedWebPort"
    Write-Host "API documentation: http://localhost:$selectedBackendPort/docs"
    Write-Host "Database:          Local SQLite"
    if (-not $NoBrowser) { Start-Process "http://localhost:$selectedWebPort" }
    exit 0
}
catch {
    Write-Host ""
    Write-Host "Local startup failed: $($_.Exception.Message)" -ForegroundColor Red
    if (Test-Path -LiteralPath $ProcessFile) { Stop-LocalProcesses }
    exit 1
}
