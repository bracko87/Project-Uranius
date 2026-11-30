# 043BF crosswind-induced physical separation — implementation review

## Provenance and scope

- Isolated branch: `review/043bf-crosswind-separation`.
- Base: `origin/main` at `4ecd1c381431b8f69555707bc72812da1b0c80ce`.
- The implementation's original four groups were owner-verified, bringing the owner baseline to 296/296 before these refinements. The new refinement checks are locally verified but have not been included in a later owner-native count.
- Offline synthetic code only. No hosted database, production service, official race authority, merge to main, deployment, or production game was accessed or changed.
- No calibrated archived crosswind separation rule was found in the examined source. All new thresholds are explicitly labeled synthetic review parameters and are included in frozen evidence hashes; they are not represented as recovered sporting rules.

## Implementation

Added `scripts/uranius-crosswind-separation-review.ts`, an opt-in deterministic whole-stage runner over the verified physical movement/weather path. It measures lateral wind from the directional wind calculation at chronological movement-slice midpoints and the rider group's course position. Only moving, active riders receive exposure; below-threshold periods decay exposure at the configured bounded rate. Strong longitudinal headwind or tailwind alone cannot trigger a split. A susceptible cohort requires the configured capability gap and sustained lateral exposure, plus a positive base-pace deficit. Stable ordering and synthetic IDs prevent input-order dependence.

At the tick-end event boundary, the selected riders form a real dropped group at the parent group's actual position. No initial gap is fabricated; further separation follows later simulated speeds. Canonical movement and energy are applied once before the topology change. Events record measured slices, exposure, capabilities, pace deficit, membership transition and energy witness. Complete replay receipts bind input, timeline and policy hashes and fail on tampering. The runner bounds the stage to 200 riders and active topology to 32 groups and refuses unsupported weather/preparation, equipment, orders or roster states. Output remains explicitly non-authoritative and disallows accounting and hosted writes.

When local crosswind falls below the pursuit threshold, the runner uses existing chase state/effort mechanics. The physical finish review helper gained optional bounded contact-target and tracked-crosswind-group inputs. Supplying contact targets requires a nonempty map, the explicit `mountain-weather` exact mode and a matched dynamic weather timeline; even `{}` is rejected. Tracking non-incident dropped/chase groups also requires a bounded exact-weather opt-in, and IDs must refer to active experimental groups. This keeps them from bypassing the legacy incident group-tracking checks. A merge occurs only if the exact course-wind movement result contains a contact witness for that target and both groups remain active before the finish. Existing callers that omit the options retain the existing behavior and result shape.

The runner also refuses separation unless the computed pace deficit is strictly positive, even when `minimumPaceDeficitKmh` is configured as zero. The zero-deficit acceptance fixture pins min and max speed together while retaining exposure and capability eligibility and verifies that it does not split.

The revised complete-race fixture uses the unchanged physical engine coefficients: a 400 km synthetic race with a 30 km/h crosswind through 120 seconds, followed by calm wind, and a 5% climb between km 10 and km 30. The vulnerable cohort has lower initial flat capability but higher climbing attributes, while the target peloton has the reciprocal profile. Existing energy-limited pursuit activates after the wind weakens; actual course movement records contact at **980.152 seconds / 11.700088 km**, and the 12 riders merge. The test independently matches the event timestamp and distance to the engine contact witness and verifies that the contact-tick total energy debit (**1.348956**) equals the total rider energy decrease for that tick.

## Changed files

- `scripts/uranius-crosswind-separation-review.ts` — isolated synthetic crosswind runner, policy, event and replay contracts.
- `scripts/uranius-physical-incident-finish-review.ts` — opt-in exact physical contact and merge integration for pursuing groups.
- `tests/uraniusCrosswindSeparationAcceptance.ts` — four independent acceptance groups.
- `database/reconstruction/worker/043BF_CROSSWIND_SEPARATION_IMPLEMENTATION_REVIEW.md` — this report.
- `TEST_REPORT.md` — concise evidence summary.

## Verification

| Verification | Result |
|---|---|
| Focused 043BF acceptance, including refinements | 4/4 groups passed; natural rejoin and negative guard cases included |
| Existing physical/weather/race regression matrix | 118/118 groups across 30 suites passed |
| Related native Node regression tests | 30/30 passed |
| Application build and translation validation | `npm.cmd run build`, exit 0 |
| TypeScript base/review comparison | Both exit 2; each has 2,509 diagnostics; zero normalized diagnostic additions/removals |
| CRLF-aware whitespace check | `git -c core.whitespace=cr-at-eol diff --check`, exit 0 |

The TypeScript result is unchanged baseline parity, not a clean compile. The detailed test runners are listed below for reproduction.

## Observed limitations

- The policy is synthetic and uncalibrated. A parameter sensitivity test is evidence about this bounded review policy only, not sporting equivalence.
- Group membership changes at tick end. The runner does not claim an exact intra-tick split point.
- The successful full-race catch depends on a deliberately synthetic terrain/attribute contrast and bounded, uncalibrated crosswind policy. It demonstrates the mechanics end to end, not calibrated sporting equivalence or typical real-world rejoin frequency.
- Only clear synthetic road stages with complete supply, no orders and no equipment are admitted. Repair coexistence, severe weather, wet-road effects, road width/echelons/shelter, geography-based weather cells, automatic incident selection, and post-stage workload changes are outside this runner and must fail closed or remain unsupported.
- Exposure uses each group's movement trajectory samples; it does not model within-group spatial position or rider-specific wind shelter. Existing calibrated capability and movement primitives are reused, but the new separation coefficients are not calibrated.
- This runner and contact integration are experimental and are not wired to the official race engine, authority, result persistence or hosted services.

## Windows CMD reproduction

From the sanitized repository root:

```cmd
node_modules\.bin\esbuild.cmd tests\uraniusCrosswindSeparationAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bf-test.cjs"
node "%TEMP%\uranius-043bf-test.cjs" --offline-only
node --test tests\uraniusStageEffectsReview.test.mjs tests\uraniusOriginalEngineEffectsReview.test.mjs tests\uraniusOriginalResourceHealthReview.test.mjs tests\uraniusMultistageCarryoverReview.test.mjs
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

The 118-group regression matrix was run by bundling and executing each of these 30 offline acceptance files with the same esbuild/node pattern: `uraniusCourseWindTickAcceptance.ts`, `uraniusCourseWindEnergyAcceptance.ts`, `uraniusCourseWindGroupAcceptance.ts`, `uraniusCourseWindPhysicalRunnerAcceptance.ts`, `uraniusCourseWindIncidentPursuitAcceptance.ts`, `uraniusExactMountainWeatherAcceptance.ts`, `uraniusExactPostStageWorkloadAcceptance.ts`, `uraniusChangingCourseBearingAcceptance.ts`, `uraniusDirectionalWindAcceptance.ts`, `uraniusDynamicWeatherAcceptance.ts`, `uraniusMultiRiderIncidentAcceptance.ts`, `uraniusOverlappingIncidentAcceptance.ts`, `uraniusPhysicalIncidentMotionAcceptance.ts`, `uraniusPhysicalIncidentFinishAcceptance.ts`, `uraniusAutomaticTerrainIncidentsAcceptance.ts`, `uraniusHistoricalNaturalTerrainAcceptance.ts`, `uraniusNaturalTerrainSeparationAcceptance.ts`, `uraniusTerrainPreparationAcceptance.ts`, `uraniusPreparedNaturalTerrainAcceptance.ts`, `uraniusPreparedPhysicalWeatherAcceptance.ts`, `uraniusMixedTerrainTourAcceptance.ts`, `uraniusMixedPhysicalWeatherTourAcceptance.ts`, `uraniusWeatherGrandTourAcceptance.ts`, `uraniusWeatherClothingAcceptance.ts`, `uraniusSportingClassificationAcceptance.ts`, `uraniusMultistagePhysicalTourAcceptance.ts`, `uraniusResourceEnergyAcceptance.ts`, `uraniusResourceMechanicalAcceptance.ts`, `uraniusOriginalPreparationEffectsAcceptance.ts`, and `uraniusAutomaticPhysicalIncidentAcceptance.ts`.

For TypeScript parity, check out the base commit in a detached worktree and run the same installed `tsc.cmd --noEmit --incremental false --pretty false --noErrorTruncation` from each checkout. Normalize absolute checkout roots and source positions before comparing diagnostics. Expected for this baseline: exit 2 on both, 2,509 diagnostics each, no normalized difference.
