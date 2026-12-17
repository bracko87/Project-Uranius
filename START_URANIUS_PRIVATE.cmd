@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist "PROJECT_URANIUS_MASTER_PLAN.md" exit /b 2
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
  echo Install Node.js 24 or newer before launching.
  exit /b 1
)
if not exist "node_modules\esbuild\package.json" (
  echo In a fresh private checkout run npm ci first.
  exit /b 1
)
set "URANIUS_PLAYABLE_PORT=4179"
set "URANIUS_PLAYABLE_WORKER_LEASE_MS=120000"
set "URANIUS_PLAYABLE_TOUR_TIME_LIMIT_PERCENT=5"
call scripts\start-uranius-realistic-sandbox.cmd
exit /b %errorlevel%
