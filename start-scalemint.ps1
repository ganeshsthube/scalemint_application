$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$frontendDirectory = Join-Path $root 'scalemint-frontend'
$backendDirectory = Join-Path $root 'scalemint-backend'
$runtimeDirectory = Join-Path $env:TEMP 'ScaleMint\backend-runtime'
$backendRunner = Join-Path $root 'run-backend-local.ps1'
$frontendLog = Join-Path $frontendDirectory 'frontend-dev.log'
$frontendErrorLog = Join-Path $frontendDirectory 'frontend-dev.err'
$backendLog = Join-Path $backendDirectory 'backend-run.log'
$backendErrorLog = Join-Path $backendDirectory 'backend-run.err'

function Test-ScaleMintEndpoint([string]$uri) {
    try {
        $response = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 3
        return [int]$response.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Get-ListeningProcessId([int]$port) {
    $connection = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($connection) { return [int]$connection.OwningProcess }
    return $null
}

function Remove-VerifiedRuntimePath([string]$path, [string]$runtimeRoot) {
    if (-not (Test-Path -LiteralPath $path)) { return }
    $resolvedPath = (Resolve-Path -LiteralPath $path).Path.TrimEnd('\')
    $resolvedRoot = [System.IO.Path]::GetFullPath($runtimeRoot).TrimEnd('\')
    if (-not $resolvedPath.StartsWith($resolvedRoot + '\', [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to clear a runtime path outside $resolvedRoot"
    }
    Remove-Item -LiteralPath $resolvedPath -Recurse -Force
}

foreach ($directory in @($frontendDirectory, $backendDirectory)) {
    if (-not (Test-Path -LiteralPath $directory)) { throw "Project directory not found: $directory" }
}

$frontendHealthy = Test-ScaleMintEndpoint 'http://localhost:5174'
$backendHealthy = Test-ScaleMintEndpoint 'http://localhost:8083/api/health'

if (-not $frontendHealthy) {
    $frontendPid = Get-ListeningProcessId 5174
    if ($frontendPid) { throw "Port 5174 is occupied by process $frontendPid, but it is not serving the ScaleMint frontend. Close that process and retry." }
}
if (-not $backendHealthy) {
    $backendPid = Get-ListeningProcessId 8083
    if ($backendPid) { throw "Port 8083 is occupied by process $backendPid, but it is not serving the ScaleMint backend. Close that process and retry." }
}

if (-not $backendHealthy) {
    $backendEnv = Join-Path $backendDirectory '.env'
    if (-not (Test-Path -LiteralPath $backendEnv)) { throw 'scalemint-backend\.env is missing.' }

    $envLines = Get-Content -LiteralPath $backendEnv
    $requiredSettings = @('DB_PASSWORD', 'JWT_SECRET', 'RESEND_API_KEY', 'RESEND_FROM_EMAIL')
    $missing = foreach ($setting in $requiredSettings) {
        if (-not ($envLines | Where-Object { $_ -match "^\s*$([regex]::Escape($setting))\s*=\s*.+\s*$" } | Select-Object -First 1)) { $setting }
    }
    if ($missing) { throw "Missing values in scalemint-backend\.env: $($missing -join ', ')" }

    New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null
    Remove-VerifiedRuntimePath (Join-Path $runtimeDirectory 'src') $runtimeDirectory
    Remove-VerifiedRuntimePath (Join-Path $runtimeDirectory 'target') $runtimeDirectory
    Copy-Item -LiteralPath (Join-Path $backendDirectory 'pom.xml') -Destination $runtimeDirectory -Force
    Copy-Item -LiteralPath (Join-Path $backendDirectory 'src') -Destination $runtimeDirectory -Recurse -Force
    Copy-Item -LiteralPath $backendEnv -Destination (Join-Path $runtimeDirectory '.env') -Force

    # The source POM intentionally forks javac by default. In this local runtime,
    # use the command-line override instead of a child javac process, which can
    # be denied by Windows/OneDrive process restrictions.
    $runtimePom = Join-Path $runtimeDirectory 'pom.xml'
    $pomContent = [System.IO.File]::ReadAllText($runtimePom)
    if (-not $pomContent.Contains('<fork>true</fork>')) { throw 'Expected Maven compiler fork setting was not found in the backend POM.' }
    $pomContent = $pomContent.Replace('<fork>true</fork>', '<fork>${maven.compiler.fork}</fork>')
    [System.IO.File]::WriteAllText($runtimePom, $pomContent, [System.Text.UTF8Encoding]::new($false))

    Start-Process -FilePath 'powershell.exe' `
        -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$backendRunner`"" `
        -WorkingDirectory $root -WindowStyle Hidden `
        -RedirectStandardOutput $backendLog -RedirectStandardError $backendErrorLog | Out-Null
    Write-Host 'Starting the backend on its internal port 8083...'
}

if (-not $frontendHealthy) {
    $npmCommand = (Get-Command 'npm.cmd' -ErrorAction Stop).Source
    $oldApiTarget = $env:SCALEMINT_API_TARGET
    try {
        $env:SCALEMINT_API_TARGET = 'http://127.0.0.1:8083'
        Start-Process -FilePath $npmCommand `
            -ArgumentList @('run', 'dev', '--', '--host', '0.0.0.0', '--port', '5174') `
            -WorkingDirectory $frontendDirectory -WindowStyle Hidden `
            -RedirectStandardOutput $frontendLog -RedirectStandardError $frontendErrorLog | Out-Null
    } finally {
        $env:SCALEMINT_API_TARGET = $oldApiTarget
    }
    Write-Host 'Starting the frontend on port 5174; API calls will proxy to port 8083.'
}

$deadline = [DateTime]::UtcNow.AddSeconds(120)
do {
    $frontendHealthy = Test-ScaleMintEndpoint 'http://localhost:5174'
    $backendHealthy = Test-ScaleMintEndpoint 'http://localhost:8083/api/health'
    if ($frontendHealthy -and $backendHealthy) { break }
    Start-Sleep -Seconds 3
} while ([DateTime]::UtcNow -lt $deadline)

if (-not $frontendHealthy) { throw "Frontend did not start. Review $frontendErrorLog" }
if (-not $backendHealthy) { throw "Backend did not start. Review $backendLog and $backendErrorLog" }

Write-Host 'ScaleMint is ready at http://localhost:5174 (frontend and proxied API share this browser origin).'
