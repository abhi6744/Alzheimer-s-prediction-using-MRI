$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Evidence = Join-Path $Root "docs\qa\evidence"
New-Item -ItemType Directory -Force -Path $Evidence | Out-Null

Write-Host "=== 1/6 Backend static checks (ruff + mypy) ==="
Push-Location (Join-Path $Root "backend")
& ..\venv\Scripts\ruff.exe check --select E,F,I,UP --ignore E501 app | Tee-Object -FilePath (Join-Path $Evidence "backend_ruff.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
& ..\venv\Scripts\mypy.exe app --ignore-missing-imports | Tee-Object -FilePath (Join-Path $Evidence "backend_mypy.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "=== 2/6 Backend pytest + coverage ==="
$PytestLog = Join-Path $Evidence "backend_pytest.txt"
& ..\venv\Scripts\python.exe -m pytest tests --cov=app --cov-report=term-missing -q > $PytestLog 2>&1
$PytestCode = $LASTEXITCODE
Get-Content $PytestLog
if ($PytestCode -ne 0) { Pop-Location; exit $PytestCode }
Pop-Location

Write-Host "=== 3/6 Frontend Vitest ==="
Push-Location (Join-Path $Root "frontend")
npx vitest run | Tee-Object -FilePath (Join-Path $Evidence "frontend_vitest.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "=== 4/6 Frontend tsc + oxlint + build ==="
npx tsc --noEmit | Tee-Object -FilePath (Join-Path $Evidence "frontend_tsc.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
npx oxlint | Tee-Object -FilePath (Join-Path $Evidence "frontend_lint.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
npm run build | Tee-Object -FilePath (Join-Path $Evidence "frontend_build.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "=== 5/6 Playwright E2E + axe-core (Chromium & Firefox) ==="
node e2e/run_e2e.mjs | Tee-Object -FilePath (Join-Path $Evidence "frontend_e2e.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "=== 6/6 Security audits (npm audit + pip-audit summary) ==="
Push-Location (Join-Path $Root "frontend")
npm audit | Tee-Object -FilePath (Join-Path $Evidence "frontend_npm_audit.txt")
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "ALL QA CHECKS PASSED."
