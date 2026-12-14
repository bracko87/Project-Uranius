@echo off
setlocal
cd /d "%~dp0"
set URANIUS_PLAYABLE_SCENARIO=quick
set URANIUS_PLAYABLE_DISTANCE_KM=4
set URANIUS_PLAYABLE_AUTOPLAY_MS=0
call scripts\start-uranius-playable-sandbox.cmd
exit /b %errorlevel%
