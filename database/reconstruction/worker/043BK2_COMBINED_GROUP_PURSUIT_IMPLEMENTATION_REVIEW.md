# 043BK.2 — Combined physical groups, separation, pursuit and contact

## Review status

- Branch: `review/043bk2-combined-group-pursuit`
- Base: latest `origin/main`, `33d3554ca6bf78eae32ca465c41a58a8095fa9dd`
- Implementation commit: recorded below after commit
- Owner-verified native baseline: **314/314** (unchanged)
- Master checklist: **49/60** (unchanged)
- Scope: local synthetic review only; not merged, published, hosted, official, sporting or accounting authority

## Implementation

043BK.2 adds a distinct evidence mode, `043BK2_combined_group_pursuit_v1`, and frozen topology policy to `combinedSurfacePhysicalStage.ts`. BK1 mode, validation, runner and receipt remain unchanged. The new mode uses the same validated synthetic `StageInput`, complete terrain/material/road/wetness/weather/bearing schedules, rider attributes, supplies, `calculateGroupTerrainPace`, `calculateWetRoadSpeedCapKmh`, `calculateCombinedSurfaceSpeedKmh`, `integrateDynamicCourseWindTick`, `calculateCourseWindEnergy`, and canonical receipt hashing. It does not create a second fixed-speed simulator.

### Topology and split

The stage opens as one validated group at kilometre zero with the accepted initialized reserves. Arbitrary opening gaps, preloaded energy/exposure, custom membership, equipment and tactical orders are rejected by reusing the strict BK1 source validation and checking the BK2 mode/policy independently.

The only split trigger is the accepted 043BJ cobbled rule: sustained moderate/severe cobble exposure, the frozen suitability gap, and a genuinely positive rider-specific pace deficit after group composition, cobble pace, weather, maximum speed and individual wet-road caps are applied. Each split is recorded at the actual shared tick-end position and time. Its generated group ID, retained/dropped memberships, cohort speeds and per-rider deficits are recorded and audited. Subsequent gaps arise only from each group's calculated physical movement. Exposure resets on asphalt. The current policy permits at most eight active groups and never recycles a group ID.

### Pursuit, contact and membership changes

A split group targets its retained parent group. The target is metadata only; it creates no catch-up bonus. Each group advances independently through the canonical absolute-time weather and wetness timeline and complete spatial course boundaries. Group-local terrain pace, average cobbled speed factor, each rider's cap and the most restrictive group cap are recalculated from that group's membership.

At a tick, the simulator compares the two eligible piecewise-constant paths at the union of their slice boundaries. Contact is admitted only when a follower starts behind, the actual gap reaches zero inside both unfinished paths, and contact occurs before either group finishes. Both old paths terminate at the same calculated second and kilometre. The merged roster receives a fresh terrain/cobble/weather/traction calculation for the exact remaining time. No target trajectory is copied. At most one contact per tick is supported; multiple contacts, chaining and networks are rejected by the topology guard.

An exact world-tick-end contact is represented as an event at that boundary, with no zero-duration merged movement row; the merged membership begins at the next tick opening. The independent auditor checks that next-tick group position and roster. The tested full-race catch occurred inside a tick; the synthetic sweep did not find a natural exact-tick-end catch fixture, so this boundary handoff remains code-reviewed but without a dedicated naturally reached acceptance fixture.

### Workload and reserve timing

Each group segment uses the accepted energy primitive with each rider's surface workload factor and supply multiplier. For contact, the pre-contact workload is charged once to obtain a bounded reserve for recalculated movement; the receipt also aggregates prefix and merged-remainder uncapped cost from the original tick opening reserve and applies one tick-terminal reserve cap. That exact terminal reserve is carried forward. The auditor independently derives canonical one-second gross workload before exact-duration scaling, and checks efficiency, weather, road gradient, terrain pace, cobble, supply and energy. Runtime fatigue remains diagnostic-only as in the admitted BK1 physical-stage scope; no persistent post-stage fatigue is created here.

## Acceptance evidence

Focused command: `tests/uraniusCombinedGroupPursuitAcceptance.ts --offline-only`.

All **4/4 focused acceptance groups passed**:

1. Strict BK2 mode, frozen policy, common-start and unsupported-state admission.
2. Complete 24-rider heterogeneous mixed mountain stage, dynamic weather and exact wetness transition, tick-end split, simultaneous movement on different material conditions, fractional workloads and rider conservation.
3. Natural physical catch and exact merged remainder; matched no-catch control with independent fractional finishes; asphalt no-split control; low-reserve carryover and actual sporting/tour-mode refusal of the BK2 receipt.
4. Independent source physics/workload, contact and split audit; forged/rehashed receipt rejection; strict replay.

Measured primary contact race: **26 ticks**, 24 riders, three group identities, one split and one contact. Contact was **380.245776 seconds at 2.817956724 km**. The mixed race runner measured **527.9 ms** in the final focused invocation. A separate tiered-rider stage generated and independently audited two sequential splits, leaving three simultaneously moving groups, with no contact. A matched no-catch test remained separated through independently fractional finishes, with a **165.593277-second** finish-time spread.

Contact-path checks verify both pre-contact rows terminate at the same recorded time and distance, the merged roster is the complete union, and the merged group has a positive nonduplicated remainder. The auditor recomputes contact independently from the recorded piecewise paths, verifies no finish boundary was crossed, and recalculates group-local witnesses and energy rows. Split audit reconstructs preceding cobble exposure, suitability, positive individual deficits, constrained cohort speeds, generated ID, common split position and following group rosters.

Adversarial receipts with recomputed canonical hashes were tested for changed per-slice workload, missing merged membership, forged individual split deficits, modified weather witnesses and contact position. Authority-flag tampering is refused. Unsupported actual BK2 receipts are refused by the existing sporting and multistage handoffs. BK1's 043BI legacy receipt hash remains covered by the complete BK1 regression suite.

### Regression, build and diagnostics

The final **19-suite offline regression matrix passed**. It covers BK1 combined surface, BJ cobbled, BI wet-road, BE dynamic weather, BF crosswind, BG echelon, BD course-wind energy/group/physical/pursuit, mountain and post-stage workload, mixed weather and weather Grand Tours, mixed-terrain tours, sporting classification, and resource energy/mechanics.

`npm.cmd run build`: **PASS**, exit 0. Translation check passed; the build prints the existing stale Browserslist database notice.

Full normalized TypeScript comparison used TypeScript **5.9.3**, identical `tsconfig.json`, compiler flags and dependency tree, with `origin/main`'s exact combined-stage source restored temporarily for the base run. Both base and review exited **2** with **2,488 diagnostics / 4,800 output lines**. The complete ordered text, including messages, was identical: zero introduced and zero resolved diagnostics. This is diagnostic parity with an inherited non-clean tree, not a clean typecheck.

`git -c core.whitespace=cr-at-eol diff --cached --check`: **PASS** after staging all task files.

## Limitations and gates

- Only cobble-triggered separation is admitted. General attacks, crosswind separation, echelon movement, equipment, repair, live commands and official engine paths remain excluded.
- Pursuit targets the parent front group using calculated physical pace only. No guarantee of catch exists.
- One contact maximum per tick is supported. Chained, simultaneous and multi-edge contact networks are not supported.
- The exact tick-end contact handoff is implemented and audited but lacks a dedicated naturally reached full-race acceptance fixture; ordinary in-tick contact and the next-tick split boundary are covered.
- A 24-rider stage and a three-group sequential-split fixture were measured. No production-scale roster, eight-group stress or full-distance race benchmark is claimed.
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
