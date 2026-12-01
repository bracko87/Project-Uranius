# 043BI wet-road and downhill physics — implementation review

Status: isolated offline review implementation; owner-native acceptance remains 302/302 pending owner rerun.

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

The wet-road receipt is replayed and the independent workload audit recomputes each road slice's grade, rider cap, group cap, movement speed, energy, supply debit, terminal reserve and runtime weather fatigue. Sporting classification and multistage accounting continue to reject wet-road receipts explicitly. The output remains offline (`official`, hosted write, accounting, authoritative-source and final-classification flags remain false).

## Tests and verification

- New `uraniusWetRoadDownhillAcceptance.ts`: 4/4 focused groups passed. It covers exact dry/wet/saturated cap arithmetic, skill monotonicity and flat/uphill/straight controls; a complete 24-rider descending race with rain transition at 15.5 seconds and wet/saturated road and profile boundaries inside 30-second ticks; a matched complete-race dry-surface control proving lower actual speed through the rainy corner with identical riders, terrain and weather; speed/distance/time conservation; independent canonical per-slice energy and reserve calculation; fractional finish with no following tick; deterministic receipt replay; malformed geometry/capability/policy and unsupported repair rejection; and explicit sporting-accounting refusal.
- Initial relevant regression matrix: all 33 offline acceptance files passed, including 043BD–043BH weather, crosswind/echelon, repair/pursuit, workload, sporting, resource and tour tests.
- Final affected regression rerun: all 12 files passed (`CourseWindEnergy`, `CourseWindGroup`, `CourseWindPhysicalRunner`, `CourseWindIncidentPursuit`, `ExactMountainWeather`, `ExactPostStageWorkload`, `DynamicWeather`, `CrosswindSeparation`, `EchelonFormation`, `MixedPhysicalWeatherTour`, `WeatherGrandTour`, and the new 043BI suite). The existing 21-stage tour regression reported 25.886 seconds in this rerun; it does not admit 043BI into tour accounting.
- Offline application build: `npm run build` exited 0; translation validation passed. The build printed the repository's existing stale Browserslist-data notice.
- `git diff --check`: passed.
- TypeScript baseline: TypeScript 5.9.3, both exact-base and review used the same compiler and dependencies from unchanged lockfiles. `tsc --noEmit --incremental false --pretty false --noErrorTruncation` exited 2 on both. Each produced 2,488 diagnostics; full diagnostic lines matched exactly after normalizing checkout roots and source positions (zero additions, removals or message changes). The inherited missing test-runner type declarations remain among those diagnostics and were not hidden or edited.
- New race fixture: 24 riders, 2 km, 8 simulation ticks; both wet and matched dry controls complete and replay. The final focused bundled suite took 366 ms locally. This is a small synthetic fixture, not a 100–200 rider performance claim.
- Owner baseline remains 302/302; no new owner-native acceptance count is claimed.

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

The focused and 12-file regression suites can be rebuilt with the same esbuild command, substituting each filename from the test list above. The full type comparison used `tsc --noEmit --pretty false --noErrorTruncation` in separate detached worktrees at the base SHA and review branch, each after `npm ci`.
