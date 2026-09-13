param(
    [ValidateSet("Start", "Stop", "Logs", "Status")]
    [string]$Action = "Start",
    [ValidateSet("Auto", "Docker", "Local")]
    [string]$Mode = "Auto",
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RuntimeRoot = Join-Path $ProjectRoot ".runtime"
$DockerEnvironmentFile = Join-Path $RuntimeRoot "docker-ports.env"
$LocalProcessFile = Join-Path $RuntimeRoot "local-processes.json"
$LocalLauncher = Join-Path $PSScriptRoot "start-local.ps1"
$script:DockerExe = $null

function Write-Heading {
    param([string]$Text)
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "  $Text" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host ""
}

function Resolve-DockerExecutable {
    $command = Get-Command docker.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }

    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\resources\bin\docker.exe"),
        (Join-Path $env:ProgramFiles "Docker\Docker\resources\bin\docker.exe"),
        (Join-Path $env:ProgramFiles "Docker Desktop\resources\bin\docker.exe")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }
    return $null
}

function Resolve-DockerDesktop {
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\frontend\Docker Desktop.exe"),
        (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"),
        (Join-Path $env:ProgramFiles "Docker Desktop\Docker Desktop.exe")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
    }
    return $null
}

function Get-DockerEngineType {
    if (-not $script:DockerExe) { return $null }
    try {
        $engineOutput = @(& $script:DockerExe info --format '{{.OSType}}' 2>$null)
        if ($engineOutput.Count -gt 0) {
            $engineType = $engineOutput[0].ToString().Trim().ToLowerInvariant()
            if ($engineType -in @("linux", "windows")) { return $engineType }
        }
    }
    catch { }
    return $null
}

function Test-DockerCompose {
    if (-not $script:DockerExe) { return $false }
    try {
        & $script:DockerExe compose version *> $null
        return $LASTEXITCODE -eq 0
    }
    catch { return $false }
}

function Enable-LinuxDockerContext {
    if (-not $script:DockerExe) { return $false }
    try {
        & $script:DockerExe context inspect desktop-linux *> $null
        if ($LASTEXITCODE -ne 0) { return $false }
        & $script:DockerExe context use desktop-linux *> $null
        if ($LASTEXITCODE -ne 0) { return $false }
        return (Get-DockerEngineType) -eq "linux"
    }
    catch { return $false }
}

function Wait-ForLinuxDocker {
    $engineType = Get-DockerEngineType
    if ($engineType -eq "linux") { return $true }
    if ($engineType -eq "windows" -and (Enable-LinuxDockerContext)) { return $true }

    $desktop = Resolve-DockerDesktop
    if (-not $desktop) { return $false }

    Write-Host "Docker Desktop is installed but its Linux engine is not ready. Starting it..."
    Start-Process -FilePath $desktop -WindowStyle Hidden | Out-Null
    for ($attempt = 1; $attempt -le 90; $attempt++) {
        Start-Sleep -Seconds 2
        $engineType = Get-DockerEngineType
        if ($engineType -eq "linux") { return $true }
        if ($engineType -eq "windows" -and (Enable-LinuxDockerContext)) { return $true }
        if (($attempt % 10) -eq 0) { Write-Host "  Still waiting for Docker ($($attempt * 2) seconds)..." }
    }
    return $false
}

function Get-ComposeArguments {
    $arguments = @("compose")
    if (Test-Path -LiteralPath $DockerEnvironmentFile) {
        $arguments += @("--env-file", $DockerEnvironmentFile)
    }
    return $arguments
}

function Invoke-Compose {
    param(
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [switch]$IgnoreExitCode
    )
    $allArguments = @(Get-ComposeArguments) + $Arguments
    & $script:DockerExe @allArguments
    $exitCode = $LASTEXITCODE
    if (-not $IgnoreExitCode -and $exitCode -ne 0) {
        throw "Docker Compose command failed (exit code $exitCode): docker $($allArguments -join ' ')"
    }
}

function Get-ComposePort {
    param([string]$Service, [int]$ContainerPort)
    if (-not (Test-DockerCompose)) { return 0 }
    try {
        $arguments = @(Get-ComposeArguments) + @("port", $Service, $ContainerPort.ToString())
        $publishedOutput = @(& $script:DockerExe @arguments 2>$null)
        if ($publishedOutput.Count -gt 0 -and $publishedOutput[0].ToString() -match ':(\d+)$') {
            return [int]$Matches[1]
        }
    }
    catch { }
    return 0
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

function Test-Endpoint {
    param([string]$Url, [int]$TimeoutSeconds = 3)
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec $TimeoutSeconds
        return $response.StatusCode -ge 200 -and $response.StatusCode -lt 400
    }
    catch { return $false }
}

function Save-DockerPorts {
    param([int]$ApiPort, [int]$WebPort)
    New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null
    @(
        "RAG_API_PORT=$ApiPort"
        "RAG_WEB_PORT=$WebPort"
    ) | Set-Content -LiteralPath $DockerEnvironmentFile -Encoding Ascii
}

function Stop-Portable {
    if (Test-Path -LiteralPath $LocalProcessFile) {
        & powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File $LocalLauncher -Action Stop
        if ($LASTEXITCODE -ne 0) { throw "Portable services could not be stopped." }
    }
}

function Stop-DockerProject {
    $script:DockerExe = Resolve-DockerExecutable
    if (-not $script:DockerExe -or (Get-DockerEngineType) -ne "linux" -or -not (Test-DockerCompose)) {
        Write-Host "Docker services are not currently reachable; nothing to stop there."
        return
    }
    Push-Location $ProjectRoot
    try { Invoke-Compose -Arguments @("down", "--remove-orphans") | Out-Null }
    finally { Pop-Location }
    Write-Host "Docker services stopped. PostgreSQL and uploaded files were preserved." -ForegroundColor Green
}

function Start-Portable {
    Write-Heading "PORTABLE LOCAL MODE"
    Write-Host "Docker is not required in this mode."
    Write-Host "Portable Python and Node.js are downloaded automatically if missing."
    Write-Host "The database uses local SQLite; uploads, RAG, citations, and chat remain available."
    Write-Host ""
    & powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File $LocalLauncher -Action Start -NoBrowser:$NoBrowser
    if ($LASTEXITCODE -ne 0) { throw "Portable local startup failed." }
}

function Start-DockerProject {
    Stop-Portable
    Push-Location $ProjectRoot
    try {
        $currentApiPort = Get-ComposePort -Service "backend" -ContainerPort 8000
        $currentWebPort = Get-ComposePort -Service "frontend" -ContainerPort 80
        $apiPort = if ($currentApiPort -gt 0) { $currentApiPort } else { Get-AvailablePort -PreferredPort 8000 }
        $webPort = if ($currentWebPort -gt 0) { $currentWebPort } else { Get-AvailablePort -PreferredPort 5173 -ExcludedPorts @($apiPort) }
        Save-DockerPorts -ApiPort $apiPort -WebPort $webPort

        Write-Heading "DOCKER LINUX MODE"
        Write-Host "Selected ports: web=$webPort, API=$apiPort"
        Write-Host "[1/4] Validating Docker configuration..." -ForegroundColor Cyan
        Invoke-Compose -Arguments @("config", "--quiet") | Out-Null

        Write-Host "[2/4] Building images (the first build can take several minutes)..." -ForegroundColor Cyan
        Invoke-Compose -Arguments @("build") | Out-Null

        Write-Host "[3/4] Starting PostgreSQL/pgvector, backend, and frontend..." -ForegroundColor Cyan
        Invoke-Compose -Arguments @("up", "-d", "--remove-orphans") | Out-Null

        Write-Host "[4/4] Running health checks..." -ForegroundColor Cyan
        $apiReady = $false
        for ($attempt = 1; $attempt -le 60; $attempt++) {
            if (Test-Endpoint "http://127.0.0.1:$apiPort/health") { $apiReady = $true; break }
            Start-Sleep -Seconds 2
        }
        if (-not $apiReady) { throw "The backend did not become healthy on port $apiPort." }

        $webReady = $false
        for ($attempt = 1; $attempt -le 30; $attempt++) {
            if (Test-Endpoint "http://127.0.0.1:$webPort/") { $webReady = $true; break }
            Start-Sleep -Seconds 2
        }
        if (-not $webReady) { throw "The frontend did not become ready on port $webPort." }

        Write-Host ""
        Write-Host "AI Knowledge Hub started successfully in Docker Linux mode." -ForegroundColor Green
        Write-Host "Application:       http://localhost:$webPort"
        Write-Host "API documentation: http://localhost:$apiPort/docs"
        Write-Host "Database:          PostgreSQL with pgvector"
        if (-not $NoBrowser) { Start-Process "http://localhost:$webPort" }
    }
    catch {
        Write-Host ""
        Write-Host "Docker startup failed: $($_.Exception.Message)" -ForegroundColor Red
        try {
            Write-Host "Recent Docker logs:" -ForegroundColor Yellow
            Invoke-Compose -Arguments @("logs", "--tail", "80") -IgnoreExitCode
        }
        catch { }
        throw
    }
    finally { Pop-Location }
}

function Show-Status {
    Write-Heading "SYSTEM STATUS"
    if (Test-Path -LiteralPath $LocalProcessFile) {
        try {
            $localState = Get-Content -LiteralPath $LocalProcessFile -Raw | ConvertFrom-Json
            Write-Host "Portable mode record: present"
            Write-Host "Application: http://localhost:$($localState.frontendPort)"
            Write-Host "API:         http://localhost:$($localState.backendPort)"
        }
        catch { Write-Host "Portable mode record exists but is unreadable." -ForegroundColor Yellow }
    }
    else { Write-Host "Portable mode: stopped" }

    $script:DockerExe = Resolve-DockerExecutable
    if ($script:DockerExe -and (Get-DockerEngineType) -eq "linux" -and (Test-DockerCompose)) {
        Push-Location $ProjectRoot
        try { Invoke-Compose -Arguments @("ps") }
        finally { Pop-Location }
    }
    else { Write-Host "Docker Linux engine: unavailable or stopped" }
}

try {
    New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null

    if ($Action -eq "Stop") {
        Write-Heading "STOPPING AI KNOWLEDGE HUB"
        Stop-Portable
        Stop-DockerProject
        exit 0
    }
    if ($Action -eq "Logs") {
        if (Test-Path -LiteralPath $LocalProcessFile) {
            & powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File $LocalLauncher -Action Logs
            exit $LASTEXITCODE
        }
        $script:DockerExe = Resolve-DockerExecutable
        if (-not $script:DockerExe -or (Get-DockerEngineType) -ne "linux" -or -not (Test-DockerCompose)) {
            throw "No running portable services or reachable Docker Linux engine was found."
        }
        Push-Location $ProjectRoot
        try { Invoke-Compose -Arguments @("logs", "--tail", "200", "-f") }
        finally { Pop-Location }
        exit 0
    }
    if ($Action -eq "Status") {
        Show-Status
        exit 0
    }

    Write-Heading "AI KNOWLEDGE HUB - SMART STARTUP"
    Write-Host "Requested mode: $Mode"
    Write-Host "Computer:       $env:COMPUTERNAME"
    Write-Host "Windows:        $([Environment]::OSVersion.VersionString)"
    Write-Host ""

    if ($Mode -eq "Local") {
        $script:DockerExe = Resolve-DockerExecutable
        if ($script:DockerExe -and (Get-DockerEngineType) -eq "linux" -and (Test-DockerCompose)) {
            Stop-DockerProject
        }
        Start-Portable
        exit 0
    }

    $script:DockerExe = Resolve-DockerExecutable
    if (-not $script:DockerExe) {
        if ($Mode -eq "Docker") { throw "Docker was requested but docker.exe is not installed." }
        Write-Host "Docker was not found. Selecting portable local mode." -ForegroundColor Yellow
        Start-Portable
        exit 0
    }

    Write-Host "Docker CLI:      $script:DockerExe"
    if (-not (Wait-ForLinuxDocker)) {
        if ($Mode -eq "Docker") { throw "Docker's Linux engine could not be started. Check WSL 2 and firmware virtualization." }
        Write-Host "Docker's Linux engine is unavailable. Selecting portable local mode." -ForegroundColor Yellow
        Start-Portable
        exit 0
    }
    if (-not (Test-DockerCompose)) {
        if ($Mode -eq "Docker") { throw "Docker Compose v2 is not available." }
        Write-Host "Docker Compose v2 is unavailable. Selecting portable local mode." -ForegroundColor Yellow
        Start-Portable
        exit 0
    }

    Start-DockerProject
    exit 0
}
catch {
    Write-Host ""
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
