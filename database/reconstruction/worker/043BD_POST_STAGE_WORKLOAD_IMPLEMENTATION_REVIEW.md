# 043BD.6 exact post-stage workload review

Base `872239d` from `origin/main`. Local branch `review/043bd-post-stage-workload`. Owner-verified acceptance remains 284/284.

## Evidence and consumers

- The sporting adapter requires an explicit exact-stage opt-in with a SHA-256 of the complete synthetic stage input, weather snapshot, declared supply multipliers and opening mechanical card. It reconstructs the opening state and replays the full exact mountain-weather runner. It compares the entire supplied finish envelope to the replay, including every tick, group, contact, crossing and physical classification. It also recomputes the canonical slice workload, local factors, fatigue exposure and energy conservation independently of the serialized workload fields. The exact sporting projection records the evidence digest.
- The default sporting path still refuses exact receipts. The opted-in path projects the existing sporting times, grouping and time limits without mutating physical results. It copies the audited terminal reserve and terminal debit. The fractional crossing time was already charged by the physical runner, so this adapter applies no additional fraction. Opening incident witnesses come from the controlled card and the frozen starting roster.
- The two-stage adapter uses the existing frozen readiness and resource adapters, the recovered post-stage rule, the race-night recovery rule and the canonical carryover receipt. Only the net terminal reserve enters the post-stage formula, with an extra incident-energy debit of zero. The recorded incident is still passed to the original incident fatigue-load rule. The existing bounded stage-wide weather and supply fatigue modifier is applied once with the supply recovery bonus. Runtime weather fatigue is diagnostic and is never added to persistent fatigue.
- The second stage is simulated with stamina recalculated from recovered persistent fatigue using the existing missing-stamina fallback. It receives the prior stage's canonical receipt and dated recovery rows. Consumables use the existing archived supply allocation and Phase 9 carryover, including shortages. The fixture runs two 80 km stages with 24 riders and carries stock from 20 to 8 to 0.
- The new tour API accepts two consecutive synthetic road stages with a complete starter roster, one recovery night and explicitly bound consumables. Standalone exact sporting projection supports OTL. Carryover after a first-stage withdrawal or OTL is outside this review and fails closed. Equipment, durable stock, clothing and arbitrary prefixes remain with their existing consumers. This package does not admit them in the exact path. Automatic incident selection, crashes, real inputs and official accounting are outside scope.

## Local verification

- The new acceptance suite passed 4/4 groups. It compared fractional terminal energy against the canonical one-second gross workload and checked that assigning OTL leaves the physical classification unchanged. The trailing test rider started with 10 energy, lost 8 in the controlled incident and spent the remaining 2 in motion. The test independently verified fractional weather fatigue and the next stage's recovered fatigue and stamina.
- The bundled offline matrix passed 88/88 groups across 22 suites, including 84 existing groups. Each suite exited 0. The separate native Node regression command passed 30/30 tests and exited 0.
- The local application build exited 0 and passed translation validation across eight languages. Git whitespace checks passed.
- Repository TypeScript exited 2 on both the detached baseline and the final review. Each had 2,509 diagnostics with zero differences after normalizing source positions and checkout paths.
- The baseline and final review returned the same canonical digest for the two complete legacy sporting projections, `59bda41df04d2cc58c7f5b0c4439784aca661d2e2e0d80889add8169225d0095`. This was checked by appending `console.log(carryoverDigest([out,projected]))` to the sporting test source in memory and bundling from each checkout's tests directory.

## Windows CMD reproduction

Run from the review checkout with its local dependencies. Use `%%G` in a batch file.

```bat
node_modules\.bin\esbuild.cmd tests\uraniusExactPostStageWorkloadAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bd6-test.cjs"
node "%TEMP%\uranius-043bd6-test.cjs" --offline-only
for %G in (CourseWindTick CourseWindEnergy CourseWindGroup CourseWindPhysicalRunner CourseWindIncidentPursuit ExactMountainWeather ChangingCourseBearing DirectionalWind MultiRiderIncident PhysicalIncidentFinish SportingClassification AutomaticTerrainIncidents PreparedPhysicalWeather MixedPhysicalWeatherTour WeatherGrandTour WeatherClothing ResourceEnergy ResourceMechanical OriginalPreparationEffects MultistagePhysicalTour MixedTerrainTour) do (call node_modules\.bin\esbuild.cmd tests\uranius%GAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bd6-%G.cjs" && node "%TEMP%\uranius-043bd6-%G.cjs" --offline-only)
node --test tests/uraniusStageEffectsReview.test.mjs tests/uraniusOriginalEngineEffectsReview.test.mjs tests/uraniusOriginalResourceHealthReview.test.mjs tests/uraniusMultistageCarryoverReview.test.mjs
tsc.cmd --noEmit --incremental false --pretty false --noErrorTruncation
npm.cmd run build
git diff HEAD^ HEAD --check
```

Compare TypeScript with a detached `872239d` worktree using the same compiler, command and dependencies. Normalize only source positions and checkout-root paths.
