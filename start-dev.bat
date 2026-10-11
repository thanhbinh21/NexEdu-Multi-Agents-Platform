@echo off
title NexEdu Dev Launcher
cd /d "%~dp0"

echo [1/3] Checking Docker infrastructure...
docker compose up -d --remove-orphans

echo [2/3] Launching Backend Services in new window...
start "NexEdu Backend Services" cmd /k "pnpm dev:services"

echo Waiting 5 seconds for services to initialize...
timeout /t 5 /nobreak >nul

echo [3/3] Launching Frontend Web Client in new window...
start "NexEdu Web Client" cmd /k "pnpm dev:web"

echo.
echo ========================================================
echo NexEdu is starting!
echo Web Client: http://localhost:3000
echo Kong Gateway: http://localhost:8000
echo ========================================================
