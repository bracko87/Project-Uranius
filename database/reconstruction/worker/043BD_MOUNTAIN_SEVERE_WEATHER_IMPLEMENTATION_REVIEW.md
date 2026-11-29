# 043BD.5 exact mountain and severe-weather review

Base `c92f875` (fetched `origin/main`), branch `review/043bd-mountain-severe-weather`. The owner-verified total remains 280/280.

## Implementation

`reviewExactMountainWeatherStage` explicitly enables exact segmented weather and calibrated terrain for a synthetic physical stage. It accepts an empty card or a bounded controlled mechanical repair card. It uses the existing physical tick, local wind integrator, contact solver and workload receipts. The prior incident-free exact mode, clear-wind incident mode and default runner retain their entry points and behavior.

Terrain and neutral pace are sampled at each group's tick-start position. Canonical combined wind, temperature and rain factors apply once to each chronological movement and workload slice. The common stage speed cap still applies. The inherited contact solver computes the actual moving intersection and follows the target's remaining path. Membership is resolved at the tick boundary. Stationary repairs, helper pickup, pursuit and independent trailing finishes remain supported. There is no new terrain subdivision, wet-road traction or coefficient tuning.

The accepted runtime weather fatigue formula still uses integer ticks for active riders. Only an exact terminal tick uses the measured fractional exposure. Wind carries no fatigue multiplier under the accepted directional model. Rain and temperature are stage-wide, so summing elapsed exposure avoids rounding separately per wind slice. A rider acquires weather fatigue while stopped for repair and ceases exposure at the line. Weather fatigue remains diagnostic state and never feeds post-stage fatigue. The sporting projection still rejects the exact energy receipts because its legacy adjustment would apply a second finish fraction.

This path does not perform automatic incident selection or use its historical incident-risk envelope for motion, energy or fatigue. It excludes time trials, withdrawal states, crash cards, arbitrary group networks, time-varying weather, new road physics, weather fetching and all official accounting. Rain and heat were exercised through a full 80 km, 24-rider stage. Rain and cold were exercised for a single calibrated tick. The complete fixtures cover real engine motion and controlled synthetic incident consequences.

## Local evidence

- The new suite exited 0 with `PASS 4/4 exact mountain and severe weather groups`. The clear stage recorded 179 uphill and 105 downhill group ticks, nine wind-turn ticks and one fractional group finish. The hot storm recorded 302 ticks with different group gradients, 269 with different local weather factors, 19 wind-turn ticks and two fractional group finishes. It exercised stationary repair, actual helper pickup, moving rejoin, and a separate rider finishing after the lead group.
- The test checked canonical per-slice energy using independent duration arithmetic with 0.9 and 1.0 supply multipliers, including 322 storm rider-ticks requiring a reserve cap. It independently checked full and fractional weather fatigue, including no fresh workload on already-finished riders. A first test run found that the fixture did not exhaust a reserve. The final fixture uses the existing starting-condition contract to provide that low-reserve case.
- All 23 regression suites listed below exited 0 with 90/90 groups passing. The five original exact-wind suites contributed 20/20, and the remaining suites covered changing and directional wind, terrain, incident handling, finish, classification and weather. The 21-stage weather Grand Tour reported 33,881 weather rider-ticks and 528 dated recoveries.
- `npm.cmd run build` exited 0. Translation validation passed for eight languages. The build reported an outdated Browserslist dataset.
- TypeScript exited 2 on the detached baseline and the review branch. Both produced 2,509 diagnostics. Comparing the full diagnostic headers after removing source positions and checkout-root paths found zero differences. Missing Vitest types and existing application and review type errors remain inherited.
- The committed diff passed the CRLF-aware Git whitespace check.

## Windows CMD reproduction

Run from the review checkout with its local esbuild and TypeScript tooling.

```bat
node_modules\.bin\esbuild.cmd tests\uraniusExactMountainWeatherAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bd5-test.cjs"
node "%TEMP%\uranius-043bd5-test.cjs" --offline-only
for %G in (CourseWindTick CourseWindEnergy CourseWindGroup CourseWindPhysicalRunner CourseWindIncidentPursuit ChangingCourseBearing DirectionalWind MultiRiderIncident OverlappingIncident PhysicalIncidentMotion PhysicalIncidentFinish AutomaticPhysicalIncident AutomaticTerrainIncidents HistoricalNaturalTerrain NaturalTerrainSeparation TerrainPreparation PreparedNaturalTerrain PreparedPhysicalWeather MixedTerrainTour MixedPhysicalWeatherTour WeatherGrandTour WeatherClothing SportingClassification) do (call node_modules\.bin\esbuild.cmd tests\uranius%GAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bd5-%G.cjs" && node "%TEMP%\uranius-043bd5-%G.cjs" --offline-only)
tsc.cmd --noEmit --incremental false --pretty false --noErrorTruncation
npm.cmd run build
git -c core.whitespace=cr-at-eol diff HEAD^ HEAD --check
```

Use `%%G` in a batch file. For comparison, use the same compiler and command in a detached `c92f875` worktree with the same installed dependencies. Normalize source positions and checkout-root paths before comparing diagnostics. The whitespace check recognizes the existing CRLF in `runtimeWeatherFatigue.ts`.
