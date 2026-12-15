$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
    Write-Host 'Created scalemint-backend/.env from the template.'
    Write-Host 'Fill in DB_PASSWORD, JWT_SECRET, RESEND_API_KEY, and RESEND_FROM_EMAIL, then run this script again.'
    exit 1
}

$requiredSettings = @('DB_PASSWORD', 'JWT_SECRET', 'RESEND_API_KEY', 'RESEND_FROM_EMAIL')
$envLines = Get-Content -LiteralPath '.env'
$missingSettings = foreach ($setting in $requiredSettings) {
    $configured = $envLines | Where-Object { $_ -match "^\s*$([regex]::Escape($setting))\s*=\s*.+\s*$" } | Select-Object -First 1
    if (-not $configured) { $setting }
}

if ($missingSettings) {
    Write-Error "Missing values in scalemint-backend/.env: $($missingSettings -join ', '). Secret values were not displayed."
    exit 1
}

# The frontend's local Vite proxy targets port 8083.
$env:SERVER_PORT = '8083'
$mavenRepository = Join-Path $PSScriptRoot '..\.maven-repository'
& mvn -o "-Dmaven.repo.local=$mavenRepository" "-Dmaven.test.skip=true" spring-boot:run
exit $LASTEXITCODE
