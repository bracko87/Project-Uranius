# 043BK.1 — Combined surface, terrain and dynamic weather review

Status: offline experimental implementation on `review/043bk1-combined-surface-terrain-weather`; not owner-accepted, merged or activated. Base: latest `origin/main` `60dbfe7b3594c411cd569355e15b4c4576a7108b`. Owner-verified baseline remains 310/310.

## Shared execution architecture

`src/race-engine/simulation/combinedSurfacePhysicalStage.ts` adds an explicit synthetic combined-mode adapter. It composes existing verified primitives in one chronological stage: `calculateGroupTerrainPace`, `DynamicRaceWeather`, `integrateDynamicCourseWindTick`, `calculateWetRoadSpeedCapKmh`, `cobbledSurfaceEffects`, `calculateCourseWindEnergy`, and `calculateWeatherFatigueForSlices`. The adapter does not use a separate constant-speed loop or a chain of independent races. Static and dynamic wind integration callbacks now receive an optional absolute race-second argument so the combined callback can evaluate weather and local road state at the actual slice time; existing two-argument callbacks remain valid.

The physical shared group speed is:

```text
min(stage maximum, terrain-applied pace × group-mean cobbled pace factor × canonical weather speed factor,
    the most restrictive individual wet-road traction cap)
```

Each slice is cut at the next profile/grade, surface, road-geometry, course-bearing, weather or explicit wetness boundary, as well as the tick or finish. Simultaneous time and distance transitions use half-open interval semantics: the old state applies up to the exact boundary and the new state applies from it. Fractional finish duration is retained.

Energy uses actual slice speed, duration and local road gradient through the accepted course-wind energy primitive. Terrain reference pace, rider-specific cobbled energy suitability and the per-rider supply multiplier are each applied once. The existing reserve is capped once after accumulated costs. The energy helper’s default output row shape remains unchanged; optional per-slice base-speed and additional workload inputs affect calculation but are not added to legacy receipt rows. Wet-road traction limits movement only and adds no second energy penalty. Weather fatigue is retained as a canonical diagnostic; this adapter does not persist fatigue or produce sporting/accounting results.

## Evidence contract and independent audit

Inputs require an explicit `043BK1_combined_surface_terrain_weather_v1` policy and synthetic provenance, complete StageInput/profile and bearing schedules, contiguous asphalt/moderate/severe cobble schedule, complete road-geometry schedule, explicit dry/wet/saturated wetness intervals, validated dynamic-weather intervals, one descending capability and one bounded supply multiplier per rider. Roster size is 24–200. Races with unsupported continuation state, multiple groups, tactical orders, equipment or incomplete/ambiguous schedules fail closed.

The independent receipt auditor reconstructs opening state and checks each slice’s local pace and weather factors, material/road/bearing/profile boundaries, exact wetness and atmospheric-weather witnesses, speed cap, time/distance arithmetic, complete unfinished ticks, fractional terminal finish, per-rider workload rows, once-only supply, energy reserve, weather-fatigue diagnostic, membership, terminal classification, evidence payload and digest. A separate complete deterministic replay comparison is also required. The feature receipt explicitly denies official, hosted-write, sporting and accounting authority.

The exact historical cobbled suitability weights are reused from the recovered 043BJ source, including the mapping of current `stamina` to the historical endurance input and `raceIq` to race-IQ. The existing asphalt/cobble and wet-road policy coefficients remain synthetic and uncalibrated. Their separable composition on wet cobbles is a synthetic assumption, not recovered rolling resistance, empirical wet-cobble calibration or a claim of original-game sporting equivalence.

## Acceptance and regression evidence

Focused `tests/uraniusCombinedSurfaceTerrainWeatherAcceptance.ts`: **4/4 groups PASS**. The principal stage is a complete 24-rider, 24 km heterogeneous mountain race with climbs and descents, asphalt and both cobble severities, dynamically changing rain/wind, explicit dry/wet/saturated transitions, corners, individual descending capabilities, exact sub-tick boundaries, fractional finish and low reserve. It completed in 125 ticks and 143 chronological slices; the measured principal-run runtime was 1.72 seconds in this environment. A change to a cobble segment altered actual movement and workload versus a matched asphalt control; a matched wet-road corner control confirmed a binding traction effect. Input row order preserved physical output. The focused suite also checks legacy 043BI receipt digest `b6c2360c09d92228ea7e7622fd14f2211e6a8b22c7c1540bb7aaff31ef6dcf8e`, malformed-mode/schedule refusal, exact weather/wetness transition semantics, evidence and weather-witness forgery after digest recomputation, workload and reserve tampering, duplicate/post-finish ticks, deterministic replay, and sporting/multistage refusal.

All **19 existing offline regression suites** passed: course-wind energy, group, physical runner and incident/pursuit; exact mountain weather and post-stage workload; dynamic weather; crosswind separation; echelon; mixed physical weather tour; weather Grand Tour; wet-road/downhill; cobbled terrain; multistage physical tour; mixed-terrain tour; mixed Grand Tour; sporting classification; resource energy; resource mechanical. In the existing multistage regression, the three-stage run completed in 4.230 seconds and 21-stage run in 3.949 seconds. No hosted database, production service, or network-dependent test was used.

`npm.cmd run build`: **PASS**, exit 0. Translation validation passed; the build printed the existing stale Browserslist database notice.

TypeScript 5.9.3 exact-base and review commands both exited 2 with 2,488 inherited diagnostics (4,800 complete output lines). After normalizing only each checkout root, the entire ordered diagnostic text, including messages and context, is identical. This change introduced or resolved zero diagnostics; this is parity with an existing non-clean repository, not a clean typecheck.

CRLF-aware whitespace checks are recorded in the final commit. Focused acceptance groups and local regressions do not increase owner-native acceptance: the baseline remains **310/310**.

## Windows CMD reproduction

Run from the isolated review worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk1-review
npm ci
node_modules\.bin\esbuild.cmd tests\uraniusCombinedSurfaceTerrainWeatherAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bk1.cjs"
node "%TEMP%\uranius-043bk1.cjs" --offline-only
```

The 19-suite regression set can be reproduced in interactive CMD with this loop:

```cmd
for %T in (uraniusCourseWindEnergyAcceptance uraniusCourseWindGroupAcceptance uraniusCourseWindPhysicalRunnerAcceptance uraniusCourseWindIncidentPursuitAcceptance uraniusExactMountainWeatherAcceptance uraniusExactPostStageWorkloadAcceptance uraniusDynamicWeatherAcceptance uraniusCrosswindSeparationAcceptance uraniusEchelonFormationAcceptance uraniusMixedPhysicalWeatherTourAcceptance uraniusWeatherGrandTourAcceptance uraniusWetRoadDownhillAcceptance uraniusCobbledTerrainPhysicsAcceptance uraniusMultistagePhysicalTourAcceptance uraniusMixedTerrainTourAcceptance uraniusMixedGrandTourAcceptance uraniusSportingClassificationAcceptance uraniusResourceEnergyAcceptance uraniusResourceMechanicalAcceptance) do @node_modules\.bin\esbuild.cmd tests\%T.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\%T.cjs" && node "%TEMP%\%T.cjs" --offline-only || exit /b 1
npm.cmd run build
git diff --check
```

For TypeScript parity, install dependencies from the unchanged lockfile in both the exact base and review worktrees. Run the same global TypeScript 5.9.3 compiler command in each; redirect output to separate files, normalize only the absolute worktree root in both files, and compare the complete ordered text:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk1-base
C:\Users\Aleks\AppData\Roaming\npm\tsc.cmd --noEmit --incremental false --pretty false --noErrorTruncation > base-tsc.txt 2>&1
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk1-review
C:\Users\Aleks\AppData\Roaming\npm\tsc.cmd --noEmit --incremental false --pretty false --noErrorTruncation > review-tsc.txt 2>&1
```

## Explicit limitations and next gates

This mode supports a single shared group only. It rejects split/contact/pursuit, repair, equipment, echelon, tactical commands, sporting classification and multistage accounting. It does not infer wetness from rain, model water accumulation or drying, simulate continuous braking, crashes, equipment effects or wind-driven separation. One group uses the most restrictive member traction cap; this is an explicit shared-speed synthetic constraint. No production runtime route consumes this adapter. Proposed 043BK.2–.6 remain separate future gates; this review does not pre-approve or implement them.
