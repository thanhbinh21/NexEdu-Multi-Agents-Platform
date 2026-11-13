@echo off
title NexEdu Dev Launcher
cd /d "%~dp0" || exit /b 1

call pnpm dev:services --with-web %*
exit /b %errorlevel%
