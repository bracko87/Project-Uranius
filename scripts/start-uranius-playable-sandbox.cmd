@echo off
setlocal
cd /d "%~dp0.."

node --version
if errorlevel 1 (
  echo Node.js 24 or newer is required.
  exit /b 1
)

node scripts\uranius-build-playable-sandbox.mjs
if errorlevel 1 exit /b 1

echo.
echo Starting the isolated Project Uranius sandbox on http://127.0.0.1:4179
echo First launch prints one-time passwords for manager-a and manager-b below.
echo Keep this terminal open. Press Ctrl+C to stop safely.
node scripts\uranius-playable-sandbox-server.mjs
exit /b %errorlevel%
