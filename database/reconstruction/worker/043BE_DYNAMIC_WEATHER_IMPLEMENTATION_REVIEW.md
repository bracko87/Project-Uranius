# 043BE dynamic physical weather review

Base `1e51732` from `origin/main`. Local branch `review/043be-dynamic-weather`. The owner-verified total remains 288/288.

## Receipt and physical contract

- The explicit offline dynamic runner accepts the complete synthetic stage, opening weather, timeline, opening mechanical repair card and per-rider supply evidence under one canonical SHA-256. It clones the inputs and freezes the weather intervals and course geometry. The opening weather must match time zero. Intervals are half-open and use absolute elapsed race seconds. There are at most 512 unique entries and the last interval persists through all finishers. Precipitation is the bounded input to the existing canonical weather effects, with no rainfall-rate or accumulation model.
- The exact physical loop applies the existing bearing integrator within each temporal window. Each group uses its own position and local bearing. Temperature, precipitation, and the wind vector are shared at a given race time. Independent geographic weather cells are outside scope. Terrain and neutral pace still come from the tick-start position. The existing shared speed cap and contact solver apply. The contact solver cuts the two paths at the physical intersection, then the follower uses the target's remaining path. Membership is updated at tick end. Finishing groups stop at the line and remain separate at a line-only contact.
- The receipt retains absolute slice times, distances, snapshot IDs, local speed/energy/fatigue factors, exact supply-adjusted rider workload and final classification. A stationary group still has timed slices. The workload uses canonical uncapped cost on each slice, applies supply once and caps the rider reserve once. For fatigue, sum duration times the canonical six-decimal excess for each slice, apply the existing attribute protection, then clamp and round the fatigue reserve once per rider per tick. Uniform exposure uses the accepted static formula directly. Single-snapshot clear and hot-rain runs are numerically identical to the static mode for full states, movements and classification. Dynamic receipts add timing witnesses.
- The receipt verifier regenerates the run from the pinned evidence and compares the entire output. The static exact workload audit, sporting projection and exact carryover reject dynamic receipts. Runtime fatigue is diagnostic. A dynamic persistent fatigue or historical incident-risk rule was deliberately left outside this package.
- Scope remains synthetic road stages, tick-aligned controlled opening repairs and existing group tracking. No automatic incident selection, crashes or DNF cards, live weather retrieval, geographic cells, wet-road physics, crosswind separation, echelon tactics, dynamic terrain subdivision or official accounting.

## Local evidence

- The focused suite exited 0 with four passing groups. Independent arithmetic covered a simultaneous weather and course-bearing boundary, zero wind, a moving intersection, the persistent final interval and an exactly coincident finish. The full 80 km, 24-rider stage recorded 13 group-ticks with weather changes, six stationary group-ticks with changes, two fractional group finishes, 217 ticks with distinct local group exposure and 296 exhausted-reserve observations.
- Single-snapshot clear and hot-rain runs matched the accepted static states, movement and classifications at every tick. An independent comparison of the original static test's full clear and storm receipts, serialized together, produced SHA-256 `13320569aa2d2cf4455f2a787a8b2b73c469ee74efcc46b6fb515d4cacc0d922` in both checkouts. The check added a JSON digest print to the static test source in memory before bundling from each tests directory.
- The offline matrix and targeted rerun passed 91/91 groups across 23 suites, including 87 existing groups. The first matrix exited 1 because the dynamic guard read an absent tick list before the existing workload validator could reject it. After correcting validation order, the dynamic, exact post-stage workload and sporting suites each exited 0. The other suites exited 0 on the matrix run. Native Node regression tests passed 22/22 and exited 0.
- The application build exited 0 and translation validation passed for eight languages. Git whitespace checks use the CRLF-aware option below.
- Repository TypeScript exited 2 on the clean base and final review. Each produced 2,509 diagnostics with zero differences after normalizing source positions and checkout paths.

## Windows CMD reproduction

Run from the review checkout with its local dependencies. Use `%%G` in a batch file.

```bat
node_modules\.bin\esbuild.cmd tests\uraniusDynamicWeatherAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043be-test.cjs"
node "%TEMP%\uranius-043be-test.cjs" --offline-only
for %G in (CourseWindTick CourseWindEnergy CourseWindGroup CourseWindPhysicalRunner CourseWindIncidentPursuit ExactMountainWeather ExactPostStageWorkload ChangingCourseBearing DirectionalWind MultiRiderIncident OverlappingIncident PhysicalIncidentMotion PhysicalIncidentFinish AutomaticTerrainIncidents HistoricalNaturalTerrain PreparedPhysicalWeather MixedPhysicalWeatherTour WeatherGrandTour WeatherClothing SportingClassification MultistagePhysicalTour ResourceEnergy) do (call node_modules\.bin\esbuild.cmd tests\uranius%GAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043be-%G.cjs" && node "%TEMP%\uranius-043be-%G.cjs" --offline-only)
node --test tests/uraniusStageEffectsReview.test.mjs tests/uraniusOriginalEngineEffectsReview.test.mjs tests/uraniusMultistageCarryoverReview.test.mjs
tsc.cmd --noEmit --incremental false --pretty false --noErrorTruncation
npm.cmd run build
git -c core.whitespace=cr-at-eol diff HEAD^ HEAD --check
```

Run the same TypeScript command from a detached `1e51732` worktree with the same compiler and dependencies. Normalize source positions and checkout paths before comparing. The Git check recognizes the inherited CRLF in `runtimeWeatherFatigue.ts`.
