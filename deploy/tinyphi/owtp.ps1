# Run docker compose for the TinyPhi stack with secrets from Doppler.
# Examples:
#   .\deploy\tinyphi\owtp.ps1 up -d
#   .\deploy\tinyphi\owtp.ps1 --profile bootstrap run --rm bootstrap
#   .\deploy\tinyphi\owtp.ps1 ps
#   .\deploy\tinyphi\owtp.ps1 down        (keeps data; never add -v unless you mean to wipe it)
# Needs .env.tinyphi-instance.local (ZITADEL_URL, ZITADEL_EXTERNAL_DOMAIN) and
# DOPPLER_TOKEN_TINYPHI in .env.doppler.local (both git-ignored). The token is used only
# for this command and never printed.
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$ComposeArgs)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$tokenFile = Join-Path $root '.env.doppler.local'
$line = Get-Content $tokenFile | Where-Object { $_ -match '^DOPPLER_TOKEN_TINYPHI=' } | Select-Object -First 1
if (-not $line) { throw "DOPPLER_TOKEN_TINYPHI missing in $tokenFile" }

$previous = $env:DOPPLER_TOKEN
# docker writes progress to stderr; with 'Stop' Windows PowerShell would abort on it.
$ErrorActionPreference = 'Continue'
try {
  $env:DOPPLER_TOKEN = ($line -split '=', 2)[1].Trim()
  doppler run --project openwind-tinyphi --config dev -- `
    docker compose --project-directory $root `
      -f (Join-Path $root 'docker-compose.yml') `
      -f (Join-Path $root 'deploy\tinyphi\docker-compose.tinyphi.yml') `
      --env-file (Join-Path $root 'deploy\tinyphi\compose.env') `
      --env-file (Join-Path $root '.env.tinyphi-instance.local') `
      @ComposeArgs
  $code = $LASTEXITCODE
}
finally {
  $env:DOPPLER_TOKEN = $previous
}
exit $code
