# 043BK.4 — Combined incidents and equipment implementation review

Date: 2026-12-04

Branch: `review/043bk4-combined-incident-equipment`

Exact base (`origin/main`): `6259a3bb2813f8cd4058a2670c627e82df156b17`
Owner-verified baseline before the targeted refinement: **326/326** distinct native acceptance groups. Formal checklist remains **49/60**.

## Scope and implementation

The BK4 extension is an explicit, synthetic-only mode in `src/race-engine/simulation/combinedSurfacePhysicalStage.ts`. It composes the accepted BK3 physical engine and retains its local terrain, surface, wet-road, changing weather, crosswind, formation, shelter, movement, contact and workload calculations. The prior BK1/BK2/BK3 receipts and their default code paths are left unchanged.

The new mode admits one frozen, tick-aligned mechanical incident and repair card, with an optional same-team helper. At onset the selected rider is detached from the moving group and the incident energy loss is debited once. The rider stays stationary until the scheduled repair end and accrues the existing canonical weather workload without movement or moving-echelon shelter. A helper uses the previously accepted quarter-pace support and can reunite only through the physical contact solver. After repair, pursuit and parent rejoining use actual movement and exact physical contact; there are no position jumps, forced catches or speed bonuses. The core retains at most three active groups and one physical contact per tick. Unaffected riders continue through the same chronological world tick.

Equipment uses the existing historical road-suitability calculation (`historicalRoadSkillScore`) at its accepted capability boundary. The frozen per-rider equipment setup binds all six component categories, unique synthetic resource IDs, condition and an explicit stage-performance input. The reviewed modifier adjusts rider capability once; it is not also added as a speed or energy multiplier. No invented tyre grip, failure rate, wear, inventory debit or persistent equipment effect is applied. The stage-performance values in fixtures are synthetic and uncalibrated.

The BK4 independent auditor binds canonical evidence and receipt hashes; reconstructs the incident card, debit, group membership, repair deadline, helper eligibility, movement and contact events; checks equipment adjustment derivation, repair stationarity, shelter exclusion, per-tick topology and rider conservation; and delegates the combined physical movement/workload and strict reserve reconciliation to the independently audited BK2 core before mandatory deterministic replay. Rehashed incident-debit, equipment-adjustment, omitted-event and repair-shelter forgeries are rejected. The actual BK4 receipt is refused by both sporting and multistage accounting handoffs.

## Targeted BK3 chronology-audit integration (2026-12-04)

The BK4 audit now invokes the existing independent BK3 crosswind chronology auditor before the BK2 deterministic replay. That auditor reconstructs the controlled incident onset/debit, detached parent/rider/helper membership, exact repair boundary, helper pickup, parent rejoin, active pursuit targets and target aliases across physical group merges. It continues to independently recalculate local wind exposure, below-threshold recovery, split cooldown, cobble overlap precedence, eligible crosswind cohorts, omitted eligible events, and exact dropped-rider membership. Unsupported contacts that could silently invalidate an active incident/helper target are rejected.

Crosswind exposure follows the canonical recorded per-slice slot rules during all movement states. This includes the stationary repaired rider and a stationary waiting helper. The combined incident/crosswind fixture demonstrates a real separation at 90 seconds and a natural physical rejoin at 1,500.1301349 seconds / 15.474784 km after the wind weakens. The incident rider's pursuit target is reconciled to the actual merged group ID. Rehashed wrong exposure (including during stationary repair/waiting), cooldown, dropped-rider membership and omitted-separation receipts are rejected by the chronology auditor before deterministic replay.

The existing 043AL calculation is unchanged. Per-rider equipment performance percentages remain frozen synthetic inputs. Component condition only decides whether a non-neutral setup is usable; it does not model dynamic wear, deterioration, failure risk, durability or inventory consumption.

Final targeted-refinement verification: focused BK4 suite **4/4 PASS**; inherited offline regression matrix **37/37 PASS**; equipment-performance, individual-equipment-wear, original-resource-health and health-catalogue checks **PASS**; application build **PASS**; CRLF-aware whitespace check **PASS**. Full TypeScript **5.9.3** exact-base/review comparison used identical flags, dependencies and 8 GB heap: both exited **2**, with **2,488 diagnostics / 4,800 output lines** and **zero normalized differences**. This confirms inherited diagnostic parity, not a clean typecheck. The owner-verified baseline remains **326/326**; this refinement adds no owner-native acceptance groups. Formal checklist progress remains **49/60**.

## Verification

- Focused `tests/uraniusCombinedIncidentEquipmentAcceptance.ts`: **4/4 PASS**. The 24-rider mixed mountain fixture completed in **60 ticks / 147 chronological slices**, with a measured simulation runtime of **5,691.3 ms** on the final focused run. It includes wet severe/moderate cobbles, rain and wind transitions, variable road width, a controlled repair, equipment differences, continued peloton movement and separate finishes. The helper scenario demonstrates natural pickup and parent rejoin in separate physical contacts. A depleted-rider control demonstrates no forced catch and an independent trailing finish.
- Inherited BK3 offline regression matrix: **37/37 PASS** on the final code. This includes the BK1/BK2/BK3 composition, all weather/terrain/echelon/crosswind suites, race incidents and repairs, resource mechanics, sporting projection, and multistage tours. Equipment performance, individual wear, original-resource health and health-catalogue review scripts also exited **0** using local dependencies only.
- Production application build: `npm.cmd run build` **PASS / exit 0**. Translation validation passed for 8 languages, 2 strict namespaces and 8 Premium source files. The existing stale Browserslist data notice is informational.
- CRLF-aware `git -c core.whitespace=cr-at-eol diff --check`: **PASS**.
- Full TypeScript comparison used TypeScript **5.9.3**, identical compiler flags, exact-base/review trees sharing the same local dependencies, and an 8 GB Node heap. Both runs exited **2** with **2,488 inherited diagnostics / 4,800 output lines**. The complete ordered normalized diagnostic output has **zero differences**. This is diagnostic parity, not a clean TypeScript check.
- No hosted database, production service, deployment, merge, push or official race activation was used.

At the original BK4 implementation checkpoint, the cumulative owner-verified baseline was **322/322**. The owner subsequently verified the four original BK4 groups, advancing the baseline to **326/326** before this targeted refinement. This refinement adds no owner-native acceptance groups; checklist progress remains **49/60**.

## Changed files

- `src/race-engine/simulation/combinedSurfacePhysicalStage.ts`
- `tests/uraniusCombinedIncidentEquipmentAcceptance.ts`
- `MASTER_CHECKLIST.md`
- `TEST_REPORT.md`
- `database/reconstruction/worker/043BK4_COMBINED_INCIDENT_EQUIPMENT_IMPLEMENTATION_REVIEW.md`

## Supported scope and limitations

Only a single controlled repair episode is admitted in this version. Automatic incident selection, crashes, abandonment/DNF, commands, arbitrary opening state, sporting classification, persistent fatigue, multistage accounting, equipment durability/wear, inventory mutations and official results remain excluded. The optional helper must be a validated same-team teammate; chained or simultaneous contact networks outside the three-active-group/one-contact-per-tick limits are rejected. Physical and equipment coefficients not recovered from accepted source behavior remain synthetic and uncalibrated. No production-scale or full-distance performance claim is made.

The implementation is a review-branch change only. It must not be merged into main or activated as the official race engine without separate review and owner acceptance.

## Windows CMD reproduction

Run from the review worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review
node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-bk4.cjs"
node "%TEMP%\uranius-bk4.cjs" --offline-only
```

Run the inherited 37-suite matrix:

```cmd
for %T in (uraniusCourseWindTickAcceptance uraniusCourseWindEnergyAcceptance uraniusCourseWindGroupAcceptance uraniusCourseWindPhysicalRunnerAcceptance uraniusCourseWindIncidentPursuitAcceptance uraniusExactMountainWeatherAcceptance uraniusExactPostStageWorkloadAcceptance uraniusChangingCourseBearingAcceptance uraniusDirectionalWindAcceptance uraniusDynamicWeatherAcceptance uraniusMultiRiderIncidentAcceptance uraniusOverlappingIncidentAcceptance uraniusPhysicalIncidentMotionAcceptance uraniusPhysicalIncidentFinishAcceptance uraniusAutomaticTerrainIncidentsAcceptance uraniusHistoricalNaturalTerrainAcceptance uraniusNaturalTerrainSeparationAcceptance uraniusTerrainPreparationAcceptance uraniusPreparedNaturalTerrainAcceptance uraniusPreparedPhysicalWeatherAcceptance uraniusMixedTerrainTourAcceptance uraniusMixedPhysicalWeatherTourAcceptance uraniusWeatherGrandTourAcceptance uraniusWeatherClothingAcceptance uraniusSportingClassificationAcceptance uraniusMultistagePhysicalTourAcceptance uraniusResourceEnergyAcceptance uraniusResourceMechanicalAcceptance uraniusOriginalPreparationEffectsAcceptance uraniusAutomaticPhysicalIncidentAcceptance uraniusCombinedSurfaceTerrainWeatherAcceptance uraniusCombinedGroupPursuitAcceptance uraniusCobbledTerrainPhysicsAcceptance uraniusWetRoadDownhillAcceptance uraniusEchelonFormationAcceptance uraniusCrosswindSeparationAcceptance uraniusCombinedCrosswindEchelonAcceptance) do @node_modules\.bin\esbuild.cmd tests\%T.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\%T.bk4.cjs" && node "%TEMP%\%T.bk4.cjs" --offline-only || exit /b 1
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

For TypeScript parity, run `tsc --noEmit --incremental false --pretty false --noErrorTruncation` in the detached exact-base worktree at `6259a3bb2813f8cd4058a2670c627e82df156b17` and in this review worktree, using TypeScript 5.9.3 and the same dependency tree. Normalize only the worktree root in the complete diagnostic output before comparison. Expected result is 2,488 diagnostics / 4,800 lines per tree and no normalized differences.
