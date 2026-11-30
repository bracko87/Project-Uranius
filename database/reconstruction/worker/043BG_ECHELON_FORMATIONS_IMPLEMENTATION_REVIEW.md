# 043BG — Physical echelon formations implementation review

## Scope and provenance

- Branch: `review/043bg-echelon-formations`.
- Base: `origin/main` commit `c1a140c723f4a17e2ca8085175d7c848aee7a540`.
- Implementation is an offline synthetic review path over the existing exact course-wind, dynamic-weather, physical crosswind separation, pursuit, and once-only energy calculation.
- Source inspection found no recovered or calibrated individual road-echelon/aerodynamic shelter rule. The existing `groupShelter.ts` diagnostic remains unchanged and is not stacked with this individual model. All policy constants below are explicitly synthetic and frozen into the evidence digest; they are not presented as sporting facts or production-ready values.
- No hosted database, original game, production service, official engine authority, deployment, merge, or push was accessed or changed.

## Mechanical contract

`src/race-engine/simulation/echelonFormation.ts` builds a deterministic, discrete slot formation for 1–200 active riders. Inputs require finite rider energy/flat/teamwork values in 0–100, road widths from 0.75 to 12 metres, bounded wind values, a non-negative rotation ordinal, and an exact contiguous road-width profile of at most 512 segments covering the stage. The stage runner retains its existing 200-rider and 32-active-group limits.

The frozen default synthetic policy uses 0.75 m lateral slot spacing, 1.4 m row spacing, a 12 km/h crosswind threshold, at most two protected rows, a 0.96 protected-crosswind energy multiplier, 0.985 headwind and 0.995 tailwind paceline multipliers, 0.35 sheltered exposure rate, and 120-second puller rotation. The tests also use shorter rotation and one protected row to exercise transitions. These values are bounded review-fixture parameters only.

Signed lateral wind sets the exposed/windward side and mirrors the slot lanes when the wind reverses. Calm crosswind creates no crosswind shelter. Longitudinal headwind/tailwind use distinct bounded paceline multipliers. Solo riders receive no shelter. Each active member receives a unique on-road slot; width limits the number of columns, and overflow riders occupy exposed gutter slots. Stable attribute ordering uses teamwork, flat capability, and current energy for puller eligibility/ranking; IDs only break ties. Team identity and role are not treated as aerodynamic ability.

The synthetic formation is frozen at the tick-start group position and current road width. Each formation witness records `groupStartKm`, width, weather snapshot and course-bearing segment. Exact dynamic-weather snapshot boundaries and exact course-bearing segment indices select the appropriate per-slice formation schedule within that tick. A width transition takes effect at the next tick start. A split/rejoin is reflected in subsequent tick formations; no rider or group is moved to make a formation fit, and no longitudinal movement is added by the visual/slot model. The front rider remains unsheltered and rotates by elapsed-time ordinal; a changed group membership produces an explicit topology rotation event.

For each canonical chronological slice, energy remains gross cost × rider efficiency × existing wind/weather multiplier × supply × individual shelter. The single existing reserve cap occurs after the complete slice sum. `groupShelterEnergyEnabled` and an individual echelon schedule cannot be enabled together. The existing energy row type and legacy receipt shape remain unchanged when echelon mode is not supplied; the echelon-only receipt separately records each rider's snapshot, course segment, shelter factor, gross cost, efficiency, wind/weather factor, supply, uncapped sum, and reserve/debit result.

Crosswind exposure credits `slice seconds × assigned exposure rate` for riders in qualifying lateral wind. Sheltered positions accumulate at 0.35 of exposed rider-seconds; gutter/puller positions accumulate at 1.0. Existing below-threshold recovery, capability gap, strictly positive pace deficit, cooldown, real tick-end group split, physical pursuit, and contact logic are reused. Every split exposure witness references its assigned slot, row/lane, road width, weather snapshot, course segment, and signed local crosswind.

The 043BG runner requires an explicit frozen echelon evidence object and preserves the 043BF runner path and serialization when it is absent. It hashes the complete echelon policy and road-width input, records per-tick formations, rotations, exposure and energy witnesses, and verifies receipts by deterministic full replay. Unsupported sporting/accounting/hosted authority remains false. No production activation or persistence path was added.

## Acceptance results

`tests/uraniusEchelonFormationAcceptance.ts` contains four focused groups:

1. Slot uniqueness and lateral bounds, mirrored wind sides, calm/headwind/tailwind and solo controls, narrow-width capacity, invalid width/profile rejection, stable rider input ordering, and rotation order.
2. Exact slice-keyed shelter across dynamic snapshots and course bearings; independently checks shelter × supply multiplication and that legacy energy rows do not gain a new field.
3. Two matched 12-rider complete physical races at 0.75 m and 12 m road width. Exercises changing crosswind side, changing course bearing, weakening wind, gutter versus protected placement, multiple actual front rotations, width-reduced cumulative exposure, per-slice shelter/energy arithmetic and the single reserve cap, a real exposure-driven tick-end separation, later calculated distance gap, next-tick group reassignment, rider conservation, and a natural rejoin or trailing finish.
4. Deterministic order and complete receipt replay, tamper detection, invalid geometry/policy/hash rejection, and non-authoritative/offline guards.

Observed result: **4/4 043BG groups pass**. The fixture demonstrates that the wider road reduces the matched 90-second crosswind exposure total. Narrow-road vulnerable riders separate through the existing pace/exposure rule at a shared tick-end position; subsequent positions and gaps are calculated by the physical engine. No result is forced by the formation layer.

The existing **043BF 4/4** suite was rerun after the final compatibility changes. Its natural catch remains at **980.152 s / 11.700088 km**, with 12 riders physically merged and contact-tick energy conserved at **1.348956**. The default 043BF receipt/authority checks continue to pass. Direct tick integration also rejects a supplied schedule that references an unknown weather snapshot.

Other verification:

- Required 043BF/043BE/course-wind/dynamic-weather/mountain/workload/terrain/incident/pursuit/finish/sporting/multistage matrix: **30/30 suites passed**, **118/118 acceptance groups**. The five course-wind suites most directly affected by the final energy helper typing were rerun along with the final 043BF and 043BG focused suites; all passed. The helper preserves the previous static result row type and only reads its dynamic snapshot witness at runtime.
- Related native Node regression files: **30/30 passed** across `uraniusStageEffectsReview`, `uraniusOriginalEngineEffectsReview`, `uraniusOriginalResourceHealthReview`, and `uraniusMultistageCarryoverReview`.
- `npm.cmd run build`: **exit 0**, including translation validation (8 languages, 2 strict namespaces). Build emitted only the existing stale Browserslist data notice.
- TypeScript comparison used global TypeScript from the same installation and dependencies, with the base worktree at the exact `origin/main` commit outside the review checkout. Base: **exit 2, 2,509 inherited diagnostics**. Review: **exit 2, 2,509 diagnostics**. After normalizing checkout roots and source locations: **0 additions, 0 removals**. This is baseline parity, not a clean TypeScript compile.
- `git -c core.whitespace=cr-at-eol diff --check`: pending the final staged-tree check below.

The owner-verified native acceptance baseline remains **296/296**. These local implementation tests do not add to that owner-verified count.

## Owner source-review refinements (2026-11-30)

These corrections are implemented on the same isolated branch, starting at owner-reviewed commit `765d4aaa687ea5c9fb08d2eb6d3514a291c516aa`. The accepted owner baseline remains **300/300**; the local tests below do not change that count.

- Front selection uses a stable attribute-and-ID roster order that is independent of changing energy ranks. The scheduled slot advances across the complete group roster; ineligible scheduled riders are skipped deterministically. Each witnessed rotation now records the stable roster, eligible set, rotation slot, whether the scheduled ordinal advanced, and whether group membership or eligibility changed. A complete race verifies stable front selection inside an ordinal while membership and eligibility remain unchanged, explicit witnesses for either change, and a complete fair rotation cycle when all 12 riders remain eligible.
- Individual shelter requires a complete exact schedule for every racing rider in every active group, for every weather snapshot and course-bearing segment that can apply during that tick. Missing rider schedules, missing keys, unknown or mixed extra snapshots, duplicate active membership, and unsupported incident episodes fail closed. No legacy group shelter can be stacked with the individual schedule.
- With echelon mode disabled, 043BF exposure receipts retain the pre-043BG shape: no `groupId` on legacy exposure slices. The complete canonical 043BF receipt hash was executed from the detached `origin/main` base `c1a140c723f4a17e2ca8085175d7c848aee7a540` and is `3cce4cc619632ee0e942bfe43f0c3fd6be9ee644d4dd793ee53f892c649c0081`; the revised branch asserts that exact digest.
- Missing, null, array, or otherwise malformed echelon configuration is rejected before the legacy crosswind path can run.
- Crosswind protection now requires a measured leeward lateral offset of at least half the configured slot spacing from the windward front, in addition to the downstream row limit. A 0.75 m one-column road produces no crosswind shelter; a wider road only shelters riders with the witnessed signed geometry. Headwind and tailwind shelter remain same-lane pacelines, and wind-side reversal mirrors the lateral layout.

The focused suites passed **4/4 043BG groups** and **4/4 043BF groups**, including complete/missing/mixed schedule controls, malformed configuration inputs, rotation fairness and event witnesses, narrow/wide and mirrored geometry, exact legacy hash parity, and natural 043BF contact. The updated 30-suite offline matrix passed all suites; related native Node tests and repository-wide TypeScript baseline comparison are recorded in `TEST_REPORT.md`.

### Geometry limits

The model now uses signed lateral offset and bounded longitudinal row distance to decide whether an individual slot is eligible for synthetic protection; slot capacity by itself does not grant shelter. This is still a discrete two-dimensional slot proxy: it does not calculate bicycle width, wheel overlap, road-edge clearance, rider trajectories, local gust turbulence, wind shear, formation deformation, overlap between distinct groups, or aerodynamic wake fields. The slot/row spacings and shelter coefficients remain synthetic and uncalibrated. No realistic aerodynamic performance or sporting equivalence is claimed.

## Changed files

- `src/race-engine/simulation/echelonFormation.ts` — bounded deterministic discrete slot geometry and synthetic policy validation.
- `src/race-engine/simulation/calculateCourseWindEnergy.ts` — optional per-snapshot/per-course-segment shelter multiplier in the existing uncapped slice equation; preserves legacy result row type.
- `src/race-engine/simulation/reviewCourseWindGroupTick.ts` — opt-in per-rider shelter schedule propagation.
- `scripts/uranius-physical-incident-finish-review.ts` — bounded exact-weather-only schedule guard and energy path integration, disallowing stacked legacy group shelter.
- `scripts/uranius-crosswind-separation-review.ts` — opt-in echelon stage path, formation/rotation/exposure/energy receipts and replay hashes; legacy 043BF path remains unchanged.
- `tests/uraniusEchelonFormationAcceptance.ts` — four focused synthetic acceptance groups.
- `tests/uraniusCrosswindSeparationAcceptance.ts` — retains the four 043BF groups and adds an invalid echelon schedule guard assertion.
- `TEST_REPORT.md` — this verification record summarized for the shared project log.
- `database/reconstruction/worker/043BG_ECHELON_FORMATIONS_IMPLEMENTATION_REVIEW.md` — implementation and limitations report.

## Limitations

- The policy is synthetic and uncalibrated; this does not establish historical equivalence, race realism, CFD, or typical real-world outcomes.
- Geometry is a discrete lateral/longitudinal slot description, not continuous rider trajectories. The model does not add aerodynamic speed gains or new puller surcharges; savings are bounded energy/exposure modifiers.
- Road-width changes use explicit tick-start semantics. Group membership changes and resulting formation reassignment occur at tick boundaries. No within-tick rider trajectory or exact split point is claimed.
- The admitted runner remains a clear synthetic road race with supplied synthetic roster/reference data and no player orders, equipment, repairs, severe/wet weather, automatic incidents, static/dynamic post-stage workload, sporting classification, result persistence, or live tactical commands. These paths remain outside the opt-in and must not be inferred as supported.
- The 0.96/0.985/0.995 and 0.35 coefficients need separate owner/game-design and calibration review before any broader use.

## Windows CMD reproduction

From the sanitized repository root:

```cmd
node_modules\.bin\esbuild.cmd tests\uraniusEchelonFormationAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bg-test.cjs"
node "%TEMP%\uranius-043bg-test.cjs" --offline-only
node_modules\.bin\esbuild.cmd tests\uraniusCrosswindSeparationAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bf-test.cjs"
node "%TEMP%\uranius-043bf-test.cjs" --offline-only
node --test tests\uraniusStageEffectsReview.test.mjs tests\uraniusOriginalEngineEffectsReview.test.mjs tests\uraniusOriginalResourceHealthReview.test.mjs tests\uraniusMultistageCarryoverReview.test.mjs
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

The full 30-suite offline matrix consists of the same explicit acceptance file list recorded in `043BF_CROSSWIND_SEPARATION_IMPLEMENTATION_REVIEW.md`; execute each with the esbuild/Node pattern above and `--offline-only`.
