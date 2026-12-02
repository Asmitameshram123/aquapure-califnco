@echo off
title AquaPure Project Launcher (Mobile App + Admin Panel)
cd /d "%~dp0"

echo ===================================================
echo   Starting AquaPure Mobile App & Admin Panel...
echo ===================================================

if not exist ".env" (
    copy ".env.example" ".env" >nul
    echo Created .env from .env.example
)

echo [1/2] Starting Mobile App (FastAPI) on http://localhost:8000 ...
start "AquaPure Mobile App (Port 8000)" cmd /k "cd /d "%~dp0mobile_app" && python -m uvicorn app.main:app --reload --port 8000"

echo [2/2] Starting Admin Panel on http://localhost:8080 ...
start "AquaPure Admin Panel (Port 8080)" cmd /k "cd /d "%~dp0" && python -m http.server 8080 -d admin_panel"

timeout /t 3 /nobreak >nul
start "" "http://localhost:8000"
start "" "http://localhost:8080"

echo.
echo Both apps are now opening in your browser!
echo Mobile App : http://localhost:8000
echo Admin Panel: http://localhost:8080
echo Keep the two black terminal windows open while testing.
pause
