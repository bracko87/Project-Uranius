# 043BK.2 — Combined physical groups, separation, pursuit and contact

## Review status

- Branch: `review/043bk2-combined-group-pursuit`
- Base: latest `origin/main`, `33d3554ca6bf78eae32ca465c41a58a8095fa9dd`
- Contact-tick finish correction commit: `bdbb64bad53aaa5221ac08d1fd2d093057e8644f`
- Owner-verified native baseline before this refinement: **318/318** (unchanged by local refinements)
- Master checklist: **49/60** (unchanged)
- Scope: local synthetic review only; not merged, published, hosted, official, sporting or accounting authority

## Implementation

043BK.2 adds a distinct evidence mode, `043BK2_combined_group_pursuit_v1`, and frozen topology policy to `combinedSurfacePhysicalStage.ts`. BK1 mode, validation, runner and receipt remain unchanged. The new mode uses the same validated synthetic `StageInput`, complete terrain/material/road/wetness/weather/bearing schedules, rider attributes, supplies, `calculateGroupTerrainPace`, `calculateWetRoadSpeedCapKmh`, `calculateCombinedSurfaceSpeedKmh`, `integrateDynamicCourseWindTick`, `calculateCourseWindEnergy`, and canonical receipt hashing. It does not create a second fixed-speed simulator.

### Topology and split

The stage opens as one validated group at kilometre zero with the accepted initialized reserves. Arbitrary opening gaps, preloaded energy/exposure, custom membership, equipment and tactical orders are rejected by reusing the strict BK1 source validation and checking the BK2 mode/policy independently.

The only split trigger is the accepted 043BJ cobbled rule: sustained moderate/severe cobble exposure, the frozen suitability gap, and a genuinely positive rider-specific pace deficit after group composition, cobble pace, weather, maximum speed and individual wet-road caps are applied. Both simulator and auditor use the surface active at the split timestamp (right-sided schedule semantics); rider exposure accumulated on the preceding interval resets when the surface becomes asphalt. Each split is recorded at the actual shared tick-end position and time. Its generated group ID, retained/dropped memberships, cohort speeds and per-rider deficits are recorded and audited. Subsequent gaps arise only from each group's calculated physical movement. BK2 is explicitly narrowed to at most **three active groups** pending separate evidence for larger topologies; group identifiers are unique and never recycled.

### Pursuit, contact and membership changes

A split group targets its retained parent group. The target is metadata only; it creates no catch-up bonus. Each group advances independently through the canonical absolute-time weather and wetness timeline and complete spatial course boundaries. Group-local terrain pace, average cobbled speed factor, each rider's cap and the most restrictive group cap are recalculated from that group's membership.

At a tick, the simulator compares the two eligible piecewise-constant paths at the union of their slice boundaries. The solver requires a strict signed gap crossing within the actual overlapping slice interval; a near miss stays a miss. Contact is admitted only when a follower starts behind, the gap reaches zero before either group's actual finish, and the course finish is not crossed. Both old paths terminate at the same calculated second and kilometre. The merged roster receives a fresh terrain/cobble/weather/traction calculation for the exact remaining time. No target trajectory is copied. Unaffected groups pass through the ordinary movement loop once. When a parent merges, surviving target references are redirected to the merged ID; references with no active forward target are cleared. At most one contact per tick is supported; multiple contacts, chaining and networks are rejected by the topology guard.

An exact world-tick-end contact is represented as an event at that boundary, with no zero-duration merged movement row; the merged membership begins at the next tick opening. Post-contact movement always receives the configured remaining portion of that world tick, rather than a duration inferred from the old unmerged projections. The audit requires a full configured tick whenever any group remains active and checks the next-tick position, roster and reserve. A controlled dynamic-weather timing fixture produced a fully simulated contact at exactly **300 seconds**; no rider position or movement was scripted and no coefficient was changed. A separate 24-rider complete race had three groups active at contact: two rejoined and the third completed its tick independently. Its surviving target was deterministically redirected to the merged group at the next tick. Finish-adjacent fixtures confirm contact before the finish remains eligible when unmerged movement would finish later in that tick, while contact exactly at the finish is rejected.

### Workload and reserve timing

Each group segment uses the accepted energy primitive with each rider's surface workload factor and supply multiplier. For contact, the pre-contact workload is charged once to obtain a bounded reserve for recalculated movement; the receipt also aggregates prefix and merged-remainder uncapped cost from the original tick opening reserve and applies one tick-terminal reserve cap in the frozen operation order. The auditor separately reconciles the prefix reserve, suffix opening, suffix workload and authoritative combined terminal reserve; that combined reserve drives the next tick and final classification even where independent segment arithmetic differs at floating-point precision. Finished merged groups leave the auditor's active topology while retaining their verified finishing times and terminal energy. Runtime fatigue remains diagnostic-only as in the admitted BK1 physical-stage scope; no persistent post-stage fatigue is created here.

## Acceptance evidence

Focused command: `tests/uraniusCombinedGroupPursuitAcceptance.ts --offline-only`.

All **4/4 focused acceptance groups passed**:

1. Strict BK2 mode, frozen policy, common-start and unsupported-state admission.
2. Complete 24-rider heterogeneous mixed mountain stage, dynamic weather and exact wetness transition, tick-end split, simultaneous movement on different material conditions, fractional workloads and rider conservation.
3. Natural physical catch and exact merged remainder; matched no-catch control with independent fractional finishes; asphalt no-split control; low-reserve carryover and actual sporting/tour-mode refusal of the BK2 receipt.
4. Independent source physics/workload, contact and split audit; forged/rehashed receipt rejection; strict replay.

Measured primary contact race: **26 ticks**, 24 riders, three group identities, one split and one contact. Contact was **380.245776 seconds at 2.817956724 km**. The latest focused invocation measured the primary race at **537.3 ms** and the 34-tick three-active-group contact race at **402.2 ms**. In the latter, two groups merge while a third moves independently exactly once during the same contact tick, then its pursuit target is redirected to the merged group. A separate tiered-rider stage generated and independently audited two sequential splits, leaving three simultaneously moving groups, with no contact. A matched no-catch test remained separated through independently fractional finishes, with a **165.593277-second** finish-time spread.

Contact-path checks verify both pre-contact rows terminate at the same recorded time and distance, the merged roster is the complete union, and the merged group has a positive nonduplicated remainder. The solver intersects piecewise trajectories only within their actual shared slice interval: exact shared spatial/temporal and tick-end contact is retained, a target path that ends before contact is rejected, and positive near-contact gaps are not promoted to contact. A short-finish fixture accepts contact strictly before either rider group's actual finish even when the unmerged projection would finish later in that tick; a second complete race places the finish at the independently calculated contact point and verifies that no contact is recorded. Split audit reconstructs the right-sided material surface, preceding cobble exposure/reset, suitability, positive individual deficits under actual constrained cohort speeds, generated ID, common split position and following group rosters. A short-sector control does not split, a saturated wet-road/low-radius downhill binding cap suppresses nominal-only separation, and simultaneous split proposals stay within the explicitly supported three-group bound.

Adversarial receipts with recomputed canonical hashes were tested for duplicate processing of the unaffected group, invalid/stale pursuit targets, missing chronological slice coverage, forged individual surface workload factors, incorrect terminal reserves/classification, duplicate contact topology, changed workload, missing merged membership, forged split deficits, modified weather and contact witnesses. These are rejected by the independent receipt auditor, before strict replay. Contact count is derived from contact events, never from identifier text. Authority-flag tampering is refused. Unsupported actual BK2 receipts are refused by the existing sporting and multistage handoffs. BK1's 043BI legacy receipt hash remains covered by the complete BK1 regression suite.

### Regression, build and diagnostics

The final **19-suite offline regression matrix passed**. It covers BK1 combined surface, BJ cobbled, BI wet-road, BE dynamic weather, BF crosswind, BG echelon, BD course-wind energy/group/physical/pursuit, mountain and post-stage workload, mixed weather and weather Grand Tours, mixed-terrain tours, sporting classification, and resource energy/mechanics.

`npm.cmd run build`: **PASS**, exit 0. Translation check passed; the build prints the existing stale Browserslist database notice.

Full normalized TypeScript comparison used TypeScript **5.9.3**, identical `tsconfig.json`, compiler flags and dependency tree. Review ran with the new BK2 acceptance file; the exact-base pass temporarily restored `origin/main`'s combined-stage source and excluded that new test file, which does not exist in the base. Both exited **2** with **2,488 diagnostics / 4,800 output lines**. The complete ordered text, including messages, was identical: zero introduced or resolved diagnostics. Earlier comparisons caught a new strict auditor typing error; it was corrected before this final parity run. This is diagnostic parity with an inherited non-clean tree, not a clean typecheck.

`git -c core.whitespace=cr-at-eol diff --cached --check`: **PASS** after staging all task files. The contact-tick implementation and acceptance changes are committed as `bdbb64bad53aaa5221ac08d1fd2d093057e8644f` on the existing isolated branch.

Latest final focused rerun after the typing fix and finish-boundary case: **4/4 PASS**. The complete **19-suite offline regression matrix**, application production build, and CRLF-aware whitespace checks passed. The build's only notice is the repository's existing stale Browserslist data warning.

### Contact-tick finish accounting follow-up

Two additional complete-race fixtures verify that a merged group can reach the finish during the contact tick: one where it is the last active group, and one where an unaffected trailing group remains active and finishes on a later tick. The auditor removes the finished merged group from active state, preserves its independently verified classification and exact tick-terminal reserves, and rejects a rehashed receipt that continues that finished group. Other rehashed adversarial controls shorten a tick and alter terminal energy; both are rejected. The duration audit reconciles the latest actual movement boundary and requires the configured tick length while unfinished groups remain. Prefix/suffix energy checks retain strict reserve continuity and canonical one-cap operation order.

Final focused acceptance is **4/4 PASS**. Primary 24-rider contact race: 26 ticks, contact at **380.245776 seconds / 2.817956724 km**, measured **528.2 ms**. Three-active-group contact race: 34 ticks, measured **302.5 ms**. All **19 regression suites**, application build, whitespace validation, and exact-base TypeScript 5.9.3 diagnostic comparison passed. Base and review each emitted 2,488 diagnostics across 4,800 lines with identical ordered messages; both runs exit 2 due to inherited diagnostics.

## Limitations and gates

- Only cobble-triggered separation is admitted. General attacks, crosswind separation, echelon movement, equipment, repair, live commands and official engine paths remain excluded.
- Pursuit targets the parent front group using calculated physical pace only. No guarantee of catch exists.
- One contact maximum per tick is supported. Chained, simultaneous and multi-edge contact networks are not supported.
- The admitted active topology is intentionally capped at three simultaneous groups. Eight-group stress is outside this package; the 24-rider fixture exercised two splits, three active groups, a two-group merge and independent continuation of the third group.
- No production-scale roster or full-distance race benchmark is claimed.
- The mode is synthetic and review-only. It has no persistence, sporting result, multistage accounting, hosted database, deployment or official-engine authority.
- No production, original game, hosted database, push, merge, deployment or purchase was touched.

## Windows CMD reproduction

Run from the isolated review worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk2-review
npm ci
node_modules\.bin\esbuild.cmd tests\uraniusCombinedGroupPursuitAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-bk2.cjs"
node "%TEMP%\uranius-bk2.cjs" --offline-only
```

Run the relevant regression matrix:

```cmd
for %T in (uraniusCombinedSurfaceTerrainWeatherAcceptance uraniusCobbledTerrainPhysicsAcceptance uraniusWetRoadDownhillAcceptance uraniusDynamicWeatherAcceptance uraniusCrosswindSeparationAcceptance uraniusEchelonFormationAcceptance uraniusCourseWindEnergyAcceptance uraniusCourseWindGroupAcceptance uraniusCourseWindPhysicalRunnerAcceptance uraniusCourseWindIncidentPursuitAcceptance uraniusExactMountainWeatherAcceptance uraniusExactPostStageWorkloadAcceptance uraniusMixedPhysicalWeatherTourAcceptance uraniusWeatherGrandTourAcceptance uraniusMixedTerrainTourAcceptance uraniusMixedGrandTourAcceptance uraniusSportingClassificationAcceptance uraniusResourceEnergyAcceptance uraniusResourceMechanicalAcceptance) do @node_modules\.bin\esbuild.cmd tests\%T.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\%T.cjs" && node "%TEMP%\%T.cjs" --offline-only || exit /b 1
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

TypeScript diagnostics were compared on the same base and review worktree with the locally installed global TypeScript 5.9.3 compiler:

```cmd
tsc --noEmit --pretty false --incremental false > "%TEMP%\uranius-bk2-review-tsc.txt" 2>&1
```

The base run uses the same command after replacing only this branch's combined-stage source with `git show 33d3554ca6bf78eae32ca465c41a58a8095fa9dd:src/race-engine/simulation/combinedSurfacePhysicalStage.ts` and excluding the new test file. The temporary source is restored in a `finally` block. Compare all ordered lines; both observed outputs had 4,800 lines / 2,488 diagnostics and matched exactly.
