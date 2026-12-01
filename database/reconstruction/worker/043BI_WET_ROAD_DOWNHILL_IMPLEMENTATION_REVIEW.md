# 043BI wet-road and downhill physics — implementation review

Status: isolated offline review implementation; owner-verified acceptance baseline is 306/306 after the original 043BI four-group acceptance run. This refinement adds regression evidence without claiming additional owner-native groups.

Base: `origin/main` at `d4f816771f7d444110a4124cc8c6ffb3112c0c37`.
Branch: `review/043bi-wet-road-downhill-physics`.

## Scope and provenance

The original experimental race sources were searched for descending skill, braking, tire traction, road-surface and corner-radius rules. No supported rider descending attribute, physical surface coefficient, braking model or corner geometry rule was found. Existing downhill relief in `calculateRiderEnergyCost` and the existing rain/weather factors are reused. The new descent scores and traction policy below are explicitly synthetic frozen review inputs; they are not historical rules or calibrated coefficients. No live rider schema was changed.

Road surface is supplied as a complete immutable spatial schedule (`dry`, `wet` or `saturated`) independent of the weather timeline. Rain does not silently wet or dry the road. Corner geometry is an explicit radius in metres, or `null` for a straight. Bearing changes are never used to infer corners. Coverage uses exact contiguous half-open kilometre intervals. Radii are bounded to 5–2000 m.

## Synthetic cap and movement contract

The frozen policy is `043BI_synthetic_unbanked_traction_v1`:

| Surface | Synthetic friction coefficient |
|---|---:|
| dry | 0.80 |
| wet | 0.55 |
| saturated | 0.35 |

For a supplied corner radius `r`, slope angle `theta = atan(gradientPercent / 100)`, and gravity `g = 9.80665 m/s²`, the unbanked lateral-speed cap is:

`sqrt(mu * g * cos(theta) * r) * 3.6 * descendingControl`

The synthetic descending control is `0.80 + 0.20 * score / 100` on downhill slices (`gradientPercent < 0`) and `1.0` on flat or uphill slices. Scores are frozen per rider in `[0,100]`. A straight has no corner cap. Every rider's cap is calculated; the physical group uses the lowest member cap, so this mode cannot silently split or overtake riders. The final speed is the minimum of the existing group pace with canonical weather speed, the course maximum and that group cap. The existing minimum-speed floor is not reapplied over the cap, and movement remains nonnegative.

This is an instantaneous conservative speed cap, not finite braking. No braking delay, deceleration state, crash probability or incident event is invented. Each wind tick splits chronologically at weather transitions, course-bearing boundaries, explicit road-segment boundaries and terrain-profile points. Road-cap grade and energy grade use the half-open profile segment at each slice start. Existing base terrain pace remains sampled at the engine's tick start.

The canonical energy calculator reads the per-slice road-grade witness only for this opted-in mode. It continues to charge the accepted one-second rider cost scaled by exact slice duration, canonical weather/wind multiplier and supply once, then caps terminal reserve once. With no road witness, all existing behavior and output shapes use the prior tick-level gradient path.

## Admission and authority

`reviewWetRoadDownhillStage` freezes the evidence digest, policy, road schedule, exact roster capability scores, synthetic opening weather, dynamic weather intervals and supply. It requires a complete roster and supply map, road-race input, no equipment or tactical orders, and no repair cards. The current bounded runner accepts one active group only, so it makes no individual split, contact, repair/pursuit or echelon claim. The existing weather timeline remains authoritative for weather speed, workload and fatigue; road surface contributes only the additional speed cap and local-gradient energy input.

The shared movement helper now requires the road boundaries, cap callback and witness callback together. It reconstructs the complete road/profile boundary list from witness interval bounds, checks witnesses through each interval, and verifies cap-to-rider witness consistency and speed limits at slice starts. With road constraints enabled, it permits only one group and rejects pursuit contacts and shelter schedules before the contact solver can copy another group's path. The independent workload audit validates the frozen policy and exact input shape, rejects malformed repair containers, and checks chronological weather slices, every spatial boundary, rider membership, speed caps, energy and terminal state. Sporting classification and multistage accounting continue to reject wet-road receipts explicitly. The output remains offline (`official`, hosted write, accounting, authoritative-source and final-classification flags remain false).

## Tests and verification

- Updated `uraniusWetRoadDownhillAcceptance.ts`: all 4/4 focused groups passed. It now also checks partial and inconsistent shared-helper configuration, incomplete boundaries, negative/nonfinite caps, hidden witness transitions, pursuit/echelon/mixed-group rejection, nonbinding-cap compatibility, exhausted-reserve behavior, forged grade/clock/membership receipts, malformed non-array repair evidence, and explicit sporting plus multistage refusal. The no-road helper receipt retains its output shape and matches the pre-refinement `8d2de52` canonical SHA-256 `b6c2360c09d92228ea7e7622fd14f2211e6a8b22c7c1540bb7aaff31ef6dcf8e`.
- Initial relevant regression matrix: all 33 offline acceptance files passed, including 043BD–043BH weather, crosswind/echelon, repair/pursuit, workload, sporting, resource and tour tests.
- Final affected regression rerun: all 12 files passed (`CourseWindEnergy`, `CourseWindGroup`, `CourseWindPhysicalRunner`, `CourseWindIncidentPursuit`, `ExactMountainWeather`, `ExactPostStageWorkload`, `DynamicWeather`, `CrosswindSeparation`, `EchelonFormation`, `MixedPhysicalWeatherTour`, `WeatherGrandTour`, and the updated 043BI suite). The existing 21-stage tour regression reported 31.531 seconds in this rerun; it does not admit 043BI into tour accounting.
- Offline application build: `npm run build` exited 0; translation validation passed. The build printed the repository's existing stale Browserslist-data notice.
- `git diff --check`: passed.
- TypeScript baseline: TypeScript 5.9.3, exact base `d4f816771f7d444110a4124cc8c6ffb3112c0c37` and review each used clean `npm ci` installs from their unchanged lockfiles. `tsc --noEmit --incremental false --pretty false --noErrorTruncation` exited 2 on both; each had 2,488 diagnostics. Full diagnostic lines matched exactly after normalizing checkout roots and source positions (zero additions, removals or message changes). The inherited missing test-runner declarations remain. The prior handoff's 2,509/2,488 count difference was not reproducible with this clean, identical setup.
- New race fixture: 24 riders, 2 km, 8 simulation ticks; both wet and matched dry controls complete and replay. The final focused bundled suite took 433.2 ms locally. This remains a small synthetic fixture, not a 100–200 rider performance claim.
- Owner baseline remains 306/306; no additional owner-native acceptance count is claimed.

## Remaining limitations and gates

- Surface schedule and coefficients are synthetic, frozen and uncalibrated; no historical sports-equivalence claim is made.
- The model is unbanked and does not model camber, tire compound, road width, transient water, drainage, accumulated rainfall, temperature-dependent rubber, finite braking, rider reaction, incidents or crash probabilities.
- Base terrain pace is still the accepted tick-start pace. Profile points split the wet-road path so cap and canonical per-slice energy grade are updated, but this package does not recompute the base terrain pace at every intra-tick profile boundary.
- Wet-road repairs, helpers, pursuit contact, multiple independently moving groups, echelon formations, tactical commands, equipment effects, sporting scoring and multistage accounting are rejected or remain outside this package. The mixed and 21-stage legacy tour tests were rerun only as regressions; neither is evidence of wet-road tour admission.
- The feature remains isolated review code and is not connected to the active game engine, hosted services or official results.

## Windows CMD reproduction

From the isolated review worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bi-review
npm ci
node_modules\.bin\esbuild.cmd tests\uraniusWetRoadDownhillAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bi.cjs"
node "%TEMP%\uranius-043bi.cjs" --offline-only
npm run build
```

Run the affected offline regression matrix from the review worktree with this interactive CMD loop:

```cmd
for %T in (uraniusCourseWindEnergyAcceptance uraniusCourseWindGroupAcceptance uraniusCourseWindPhysicalRunnerAcceptance uraniusCourseWindIncidentPursuitAcceptance uraniusExactMountainWeatherAcceptance uraniusExactPostStageWorkloadAcceptance uraniusDynamicWeatherAcceptance uraniusCrosswindSeparationAcceptance uraniusEchelonFormationAcceptance uraniusMixedPhysicalWeatherTourAcceptance uraniusWeatherGrandTourAcceptance uraniusWetRoadDownhillAcceptance) do @node_modules\.bin\esbuild.cmd tests\%T.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\%T.cjs" && node "%TEMP%\%T.cjs" --offline-only || exit /b 1
```

The TypeScript comparison used `tsc --noEmit --incremental false --pretty false --noErrorTruncation` in separate exact-base and review worktrees after `npm ci` in each.
