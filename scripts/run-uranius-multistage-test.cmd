@echo off
setlocal
cd /d "%~dp0.."
if not exist .uranius-local mkdir .uranius-local
call node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.uranius-local\multistage-acceptance.mjs
if errorlevel 1 exit /b 1
node .uranius-local\multistage-acceptance.mjs --offline-only --bk6-only
exit /b %errorlevel%
