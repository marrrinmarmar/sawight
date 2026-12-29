@echo off
setlocal

set "SERVICE_DIR=%~dp0"
set "VENV=%LOCALAPPDATA%\sawight-ai-venv"
set "MODEL_FILE=%SERVICE_DIR%models\palm_classifier.joblib"

if not exist "%VENV%\Scripts\python.exe" (
    py -3.14 -m venv "%VENV%"
    if errorlevel 1 goto :failed
)

"%VENV%\Scripts\python.exe" -c "import fastapi, uvicorn, pandas, sklearn, joblib, sqlalchemy, psycopg2, dotenv; assert sklearn.__version__ == '1.9.1'; joblib.load(r'%MODEL_FILE%')"
if errorlevel 1 (
    echo Preparing Python dependencies and checking the local model...
    "%VENV%\Scripts\python.exe" -m pip install -r "%SERVICE_DIR%requirements.txt"
    if errorlevel 1 goto :failed
    "%VENV%\Scripts\python.exe" -c "import fastapi, uvicorn, pandas, sklearn, joblib, sqlalchemy, psycopg2, dotenv; assert sklearn.__version__ == '1.9.1'; joblib.load(r'%MODEL_FILE%')"
    if errorlevel 1 goto :failed
)

set "DB_HOST=127.0.0.1"
set "DB_PORT=1"
set "DB_NAME=offline"
set "DB_USER=offline"
set "DB_PASSWORD=offline"
set "DATABASE_URL="

cd /d "%SERVICE_DIR%"
echo Starting the local Sawight AI service at http://127.0.0.1:8000
echo Keep this window open. API docs: http://127.0.0.1:8000/docs
"%VENV%\Scripts\python.exe" -m uvicorn app:app --host 127.0.0.1 --port 8000 --reload
exit /b %errorlevel%

:failed
echo.
echo The local AI service could not be prepared or started. See the error above.
pause
exit /b 1
