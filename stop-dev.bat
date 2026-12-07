@echo off
title NexEdu Dev Stopper
cd /d "%~dp0" || exit /b 1

echo [1/3] Stopping dev servers and freeing ports...
node scripts/development/kill-dev-ports.mjs --port=3000 --port=3001 --port=3002 --port=3003 --port=3004 --port=3005 --port=3006 --port=3007 --port=3101
if errorlevel 1 exit /b %errorlevel%

echo [2/3] Stopping Docker observability containers...
call pnpm docker:down:observability
if errorlevel 1 exit /b %errorlevel%

echo [3/3] Stopping Docker business containers...
call pnpm docker:down
if errorlevel 1 exit /b %errorlevel%

echo Done. All NexEdu services and observability containers stopped.
pause
