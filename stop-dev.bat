@echo off
title NexEdu Dev Stopper
cd /d "%~dp0" || exit /b 1

echo [1/2] Stopping dev servers and freeing ports...
node scripts/development/kill-dev-ports.mjs --port=3000 --port=3001 --port=3002 --port=3003 --port=3004 --port=3005 --port=3006 --port=3007 --port=3101
if errorlevel 1 exit /b %errorlevel%

echo [2/2] Stopping Docker containers...
call pnpm docker:down
if errorlevel 1 exit /b %errorlevel%

echo Done. All NexEdu services stopped.
pause
