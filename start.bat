@echo off
setlocal
set "ROOT=%~dp0"
set "PYTHON=%ROOT%venv\Scripts\python.exe"

if not exist "%PYTHON%" (
    echo Python virtual environment not found at venv\.
    echo Create it first:
    echo   py -3.11 -m venv venv
    echo   .\venv\Scripts\python.exe -m pip install -r backend\requirements.txt
    exit /b 1
)

if not exist "%ROOT%venv\Lib\site-packages\fastapi" goto install
if not exist "%ROOT%venv\Lib\site-packages\tensorflow" goto install
goto deps_ok

:install
echo Installing backend dependencies ^(needs internet this once^)...
"%PYTHON%" -m pip install -r "%ROOT%backend\requirements.txt"
if errorlevel 1 exit /b 1

:deps_ok
if not exist "%ROOT%frontend\dist\index.html" (
    echo frontend\dist is missing, so only the API will be served.
    echo Build it with: cd frontend ^&^& npm install ^&^& npm run build
)

cd /d "%ROOT%backend"
echo Starting at http://127.0.0.1:8000 (model warmup can take a few minutes)...
"%PYTHON%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
