@echo off
setlocal
cd /d "%~dp0.."

node --version
if errorlevel 1 (
  echo Node.js 24 or newer is required.
  exit /b 1
)

node scripts\uranius-playable-sandbox-reset.mjs
exit /b %errorlevel%
