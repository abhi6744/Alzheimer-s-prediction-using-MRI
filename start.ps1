$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $root 'venv\Scripts\python.exe'

if (-not (Test-Path $python)) {
    Write-Host 'Python virtual environment not found at venv\.' -ForegroundColor Red
    Write-Host 'Create it first:' -ForegroundColor Yellow
    Write-Host '  py -3.11 -m venv venv'
    Write-Host '  .\venv\Scripts\python.exe -m pip install -r backend\requirements.txt'
    exit 1
}

# Only touch the network when a core package is missing, so normal launches are offline.
$sitePackages = Join-Path $root 'venv\Lib\site-packages'
foreach ($package in @('fastapi', 'uvicorn', 'tensorflow', 'nibabel', 'ants')) {
    if (-not (Test-Path (Join-Path $sitePackages $package))) {
        Write-Host "Installing backend dependencies (needs internet this once)..." -ForegroundColor Yellow
        & $python -m pip install -r (Join-Path $root 'backend\requirements.txt')
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        break
    }
}

if (-not (Test-Path (Join-Path $root 'frontend\dist\index.html'))) {
    Write-Host 'frontend\dist is missing, so only the API will be served.' -ForegroundColor Yellow
    Write-Host 'Build it with: cd frontend; npm install; npm run build' -ForegroundColor Yellow
}

Set-Location (Join-Path $root 'backend')
Write-Host 'Starting at http://127.0.0.1:8000 (model warmup can take a few minutes)...' -ForegroundColor Green
& $python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
