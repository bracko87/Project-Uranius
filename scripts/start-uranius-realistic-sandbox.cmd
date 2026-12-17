@echo off
setlocal EnableDelayedExpansion
set "URANIUS_PLAYBACK_CHOICE="
set "URANIUS_SCENARIO_CHOICE="
cd /d "%~dp0.."
set URANIUS_PLAYABLE_SCENARIO=
set URANIUS_PLAYABLE_DISTANCE_KM=
set URANIUS_PLAYABLE_AUTOPLAY_MS=
set URANIUS_PLAYABLE_FIELD_SIZE=

echo Project Uranius local realistic road-race scenarios
echo 1. Flat road race (100 km default)
echo 2. Mountain road race (160 km default)
echo 3. Mixed-terrain road race (140 km default)
echo 4. Quick 4 km fallback
echo 5. Quick 4 km race versus deterministic local AI
echo 6. Three-stage 4 km-per-stage playable tour
echo 7. Three-stage 4 km-per-stage tour versus deterministic AI
echo 8. Quick 4 km AI field-scale race (20/50/100/150/200 riders)
echo 9. Realistic mixed-distance AI field-scale race
echo 10. Realistic 400 km three-stage tour versus deterministic AI (100/160/140 km)
echo 11. Quick three-stage tour versus AI with an audited BK4 incident and repair
echo 12. Quick three-stage tour versus AI with player-controlled audited abandonment
echo 13. Short standalone individual time trial versus AI
echo 14. Three-stage AI tour with a staggered individual time-trial stage
echo 15. Professional-distance individual time trial versus AI (20 or 40 km)
set /p "URANIUS_SCENARIO_CHOICE=Choose 1-15:"

if "!URANIUS_SCENARIO_CHOICE!"=="1" set URANIUS_PLAYABLE_SCENARIO=flat
if "!URANIUS_SCENARIO_CHOICE!"=="2" set URANIUS_PLAYABLE_SCENARIO=mountain
if "!URANIUS_SCENARIO_CHOICE!"=="3" set URANIUS_PLAYABLE_SCENARIO=mixed
if "!URANIUS_SCENARIO_CHOICE!"=="4" set URANIUS_PLAYABLE_SCENARIO=quick
if "!URANIUS_SCENARIO_CHOICE!"=="5" set URANIUS_PLAYABLE_SCENARIO=quick-ai
if "!URANIUS_SCENARIO_CHOICE!"=="6" set URANIUS_PLAYABLE_SCENARIO=tour3
if "!URANIUS_SCENARIO_CHOICE!"=="7" set URANIUS_PLAYABLE_SCENARIO=tour3
if "!URANIUS_SCENARIO_CHOICE!"=="8" set URANIUS_PLAYABLE_SCENARIO=quick-ai
if "!URANIUS_SCENARIO_CHOICE!"=="9" set URANIUS_PLAYABLE_SCENARIO=mixed
if "!URANIUS_SCENARIO_CHOICE!"=="10" set URANIUS_PLAYABLE_SCENARIO=tour3-realistic
if "!URANIUS_SCENARIO_CHOICE!"=="11" set URANIUS_PLAYABLE_SCENARIO=tour3-incident
if "!URANIUS_SCENARIO_CHOICE!"=="12" set URANIUS_PLAYABLE_SCENARIO=tour3-abandon
if "!URANIUS_SCENARIO_CHOICE!"=="13" set URANIUS_PLAYABLE_SCENARIO=itt
if "!URANIUS_SCENARIO_CHOICE!"=="14" set URANIUS_PLAYABLE_SCENARIO=tour3-itt
if "!URANIUS_SCENARIO_CHOICE!"=="15" set URANIUS_PLAYABLE_SCENARIO=itt
set URANIUS_PLAYABLE_OPPONENT_MODE=managers
if "!URANIUS_SCENARIO_CHOICE!"=="5" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="7" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="8" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="9" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="10" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="11" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="12" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="13" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="14" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if "!URANIUS_SCENARIO_CHOICE!"=="15" set URANIUS_PLAYABLE_OPPONENT_MODE=ai
if not defined URANIUS_PLAYABLE_SCENARIO (
  echo Invalid choice. No server started.
  exit /b 2
)

if "!URANIUS_SCENARIO_CHOICE!"=="8" set /p "URANIUS_PLAYABLE_FIELD_SIZE=Field size (20, 50, 100, 150, 200):"
if "!URANIUS_SCENARIO_CHOICE!"=="9" set /p "URANIUS_PLAYABLE_FIELD_SIZE=Field size (20, 50, 100, 150, 200):"
if "!URANIUS_SCENARIO_CHOICE!"=="10" set /p "URANIUS_PLAYABLE_FIELD_SIZE=Field size (20, 50, 100, 150, 200):"
if "!URANIUS_SCENARIO_CHOICE!"=="11" set URANIUS_PLAYABLE_FIELD_SIZE=
if "!URANIUS_SCENARIO_CHOICE!"=="12" set URANIUS_PLAYABLE_FIELD_SIZE=
if "!URANIUS_SCENARIO_CHOICE!"=="15" set /p "URANIUS_PLAYABLE_DISTANCE_KM=Individual time-trial distance (20 or 40 km):"
if "!URANIUS_SCENARIO_CHOICE!"=="15" set /p "URANIUS_PLAYABLE_FIELD_SIZE=Field size (20, 50, 100, 150, 200 riders):"

if "!URANIUS_SCENARIO_CHOICE!"=="15" (
  if not "!URANIUS_PLAYABLE_DISTANCE_KM!"=="20" if not "!URANIUS_PLAYABLE_DISTANCE_KM!"=="40" exit /b 2
  if not defined URANIUS_PLAYABLE_FIELD_SIZE exit /b 2
)
if "%URANIUS_PLAYABLE_SCENARIO%"=="flat" (
  set /p "URANIUS_PLAYABLE_DISTANCE_KM=Distance in km, 100-250, blank for scenario default:"
  set /p "URANIUS_PLAYBACK_CHOICE=Milliseconds between server-owned physics ticks, 250-10000, blank for 1000:"
  if not defined URANIUS_PLAYBACK_CHOICE set URANIUS_PLAYBACK_CHOICE=1000
  set "URANIUS_PLAYABLE_AUTOPLAY_MS=!URANIUS_PLAYBACK_CHOICE!"
 ) else if "%URANIUS_PLAYABLE_SCENARIO%"=="mountain" (
  set /p "URANIUS_PLAYABLE_DISTANCE_KM=Distance in km, 100-250, blank for scenario default:"
  set /p "URANIUS_PLAYBACK_CHOICE=Milliseconds between server-owned physics ticks, 250-10000, blank for 1000:"
  if not defined URANIUS_PLAYBACK_CHOICE set URANIUS_PLAYBACK_CHOICE=1000
  set "URANIUS_PLAYABLE_AUTOPLAY_MS=!URANIUS_PLAYBACK_CHOICE!"
) else if "%URANIUS_PLAYABLE_SCENARIO%"=="mixed" (
  set /p "URANIUS_PLAYABLE_DISTANCE_KM=Distance in km, 100-250, blank for scenario default:"
  set /p "URANIUS_PLAYBACK_CHOICE=Milliseconds between server-owned physics ticks, 250-10000, blank for 1000:"
  if not defined URANIUS_PLAYBACK_CHOICE set URANIUS_PLAYBACK_CHOICE=1000
  set "URANIUS_PLAYABLE_AUTOPLAY_MS=!URANIUS_PLAYBACK_CHOICE!"
) else (
  if not "!URANIUS_SCENARIO_CHOICE!"=="15" set URANIUS_PLAYABLE_DISTANCE_KM=
  set URANIUS_PLAYABLE_AUTOPLAY_MS=1000
)

call scripts\start-uranius-playable-sandbox.cmd
exit /b %errorlevel%
