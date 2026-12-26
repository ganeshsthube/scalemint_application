$ErrorActionPreference = 'Stop'

$runtimeDirectory = Join-Path $env:TEMP 'ScaleMint\backend-runtime'
if (-not (Test-Path -LiteralPath (Join-Path $runtimeDirectory 'pom.xml'))) {
    throw 'Backend runtime is missing. Start it with .\start-scalemint.ps1 from the ScaleMint folder.'
}
if (-not (Test-Path -LiteralPath (Join-Path $runtimeDirectory '.env'))) {
    throw 'Backend runtime configuration is missing. Check scalemint-backend\.env.'
}

Set-Location -LiteralPath $runtimeDirectory
$env:SERVER_PORT = '8083'
$env:SPRING_DATASOURCE_URL = 'jdbc:postgresql://127.0.0.1:5432/scalemint'
$mavenRepository = Join-Path $PSScriptRoot '.maven-repository'
if (-not (Test-Path -LiteralPath $mavenRepository)) {
    throw "Project Maven repository was not found: $mavenRepository"
}

# Keep each Maven property as one PowerShell argument; unquoted -D options can
# be split at dots and misread by Maven as lifecycle phases.
$mavenArguments = @(
    "-Dmaven.repo.local=$mavenRepository"
    '-Dmaven.test.skip=true'
    '-Dmaven.compiler.fork=false'
    'spring-boot:run'
)

& mvn @mavenArguments
exit $LASTEXITCODE
