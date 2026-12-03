# 043BK.3 Combined crosswind and echelon physics

## Review status

- Isolated branch: `review/043bk3-combined-crosswind-echelon`
- Exact base: `6e7e3f7fc5135a880f00958f071b2f491a4dd63e`
- Owner-verified native baseline is **322/322**, as reported by the owner after verifying the four BK3 native acceptance groups. The additional refinements below are local review evidence and do not add acceptance groups.
- Formal master checklist remains **49/60**. This isolated worker implementation is not a passed master-plan task or official-engine activation.
- Scope was limited to the combined synthetic physical stage, its focused acceptance fixture, and review documentation.

## Implementation

Added the opt-in `043BK3_combined_crosswind_echelon_v1` policy and receipt to `combinedSurfacePhysicalStage.ts`. The BK3 public runner and auditor reuse the accepted BK2 group/contact engine, BK1 combined terrain/weather/workload calculation, BG discrete formation rules, and BF crosswind exposure/separation rules. Existing BK2/BK1 entry points retain their previous policy and evidence shapes when this mode is disabled.

Admission requires the exact frozen synthetic mode, complete validated rider/crosswind evidence, a complete contiguous road-width profile, the accepted bounded echelon policy, and the accepted crosswind policy with at most three active groups. No arbitrary opening locations, reserves, exposure or continuation state are admitted. Actual road-width changes and rotation times partition chronological movement; formation geometry is recomputed at those boundaries and after membership changes, including the remaining interval after contact.

Formation slots use current rider membership, measured local signed wind, road width, rotation ordinal and current energy. Shelter changes each rider's workload once; it is not a pace bonus. Individual surface factor and shelter are applied in the accepted energy operation order with one authoritative tick-terminal reserve cap. Crosswind exposure is measured and recovered independently of cobble exposure. A crosswind split requires qualifying exposure, capability gap and a positive actual constrained speed deficit. The existing cobble split takes deterministic precedence for overlapping candidates; proposals are checked against the global three-group bound. Pursuit and rejoining remain dependent on actual movement and exact physical contact; no position jumps or forced catches were added.

The BK3 auditor independently reconstructs formation slots and shelter, width and rotation boundaries, per-rider shelter energy, crosswind exposure/recovery, split candidates and precedence, and then invokes the shared BK2 independent group/contact/workload audit. Strict deterministic replay remains an additional check. The actual BK3 receipt is refused by the existing sporting and multistage handoffs. BK2 mode rejects BK3-only evidence, preserving disabled-mode contracts.

## Acceptance evidence

The focused suite `tests/uraniusCombinedCrosswindEchelonAcceptance.ts` passes **4/4 groups**:

1. Exact mode and policy admission, complete width coverage, three-group topology, and disabled-mode isolation.
2. A heterogeneous 24-rider, 8 km mixed mountain stage: 40 ticks, 85 chronological slices, one split, no contact, and fractional finishes. The fixture includes asphalt and cobbles, climbing/descending terrain, changing wind and rain, wetness, variable width, rotation and individual workload. Latest measured native runtime: **2,693.3 ms**.
3. Width and exposure controls: the narrow 0.75 m control assigned zero sheltered rider-slices; the 12 m control assigned 182. A matched rider's sheltered workload decreased. Headwind-only and below-threshold exposure controls did not split. Overlapping cobble/crosswind candidate cohorts were resolved cobble-first (4 candidates each).
4. A separate 24-rider, 20 km crosswind race produced one actual crosswind split and one natural contact after wind weakened, at **1,100.704 seconds / 12.331708 km**. The mixed contact group recalculated its own formation and shelter for the tick remainder. Finish span was 0 seconds. Runtime: **5,368.5 ms**. Rehashed forged formation, weather, rotation and terminal-reserve receipts were rejected by the independent auditor. The actual receipt was refused by sporting and multistage handoffs.

The focused suite also asserts shared split position/time, positive recorded constrained pace deficits, the active-group and one-contact-per-tick limits, and deterministic replay. No coefficients were altered to force a catch.

The **37-suite offline acceptance/regression matrix** passed, covering BK1/BK2/BJ/BI/BH/BG/BF/BE/BD mechanics, exact wind and weather, physical pursuit, workload, sporting classification, resources and multistage paths. The final focused suite was rerun after its last test-output-only edit and again passed 4/4.

`npm.cmd run build` passed, including translation validation (8 languages, 2 strict namespaces, 8 source files). The existing stale Browserslist data notice is informational. CRLF-aware `git -c core.whitespace=cr-at-eol diff --check` passed.

Full TypeScript 5.9.3 exact-base/review comparison used identical `tsconfig.json`, compiler flags, lockfile and dependency junctions. Both emitted **2,488 diagnostics across 4,800 lines** and exited **2** because of inherited project diagnostics. After normalizing only each worktree root in embedded import paths, the complete ordered output had **zero differences**. This is diagnostic parity, not a clean typecheck.

## Scope and limitations

- Aerodynamic, crosswind, and combined-workload policy coefficients remain synthetic and uncalibrated; no empirical aerodynamic or historical sporting equivalence is claimed.
- Echelon shelter uses the existing discrete slot geometry. It is not continuous rider-body geometry, CFD, or an additional longitudinal pace effect.
- Topology remains limited to three active groups and one physical contact per tick. Chained/multi-edge contact, simultaneous contact networks, tactical attacks, mechanical incidents/repairs, equipment effects, sporting classification, persistent workload, tours, live commands and hosted persistence remain unsupported.
- This mode is synthetic/review-only and cannot activate or replace the official engine. No hosted database, production service, deployment, purchase, push or merge was used.
- The 49/60 master checklist is unchanged. The owner-verified 322/322 baseline covers the four original BK3 groups; the targeted source-review refinements below have not received a further owner-native rerun.

## Targeted source-review refinements (2026-12-03)

The BK3 runner now uses the accepted BF weakening-wind pursuit threshold as an eligibility witness. Each pursuing group's tick-opening witness records the actual local crosswind and threshold; contacts separately state whether they were eligible pursuit rejoins or incidental physical contacts. This policy changes eligibility evidence only: movement, physical intersection time, final classification and energy receive no pursuit bonus or forced catch. Strong-wind, weakening-wind and threshold-sensitivity controls cover both outcomes.

Crosswind exposure auditing now replays exposure and recovery by rider across movement slices and group transitions. It checks cooldowns, below-threshold recovery, split resets, membership, contact merges, cobble-first overlap precedence, and both emitted and omitted eligible split events. A rehashed receipt with three successive natural crosswind splits is independently accepted; forged exposure, cooldown and shelter witnesses are rejected.

Combined aerodynamic workload uses the canonical per-rider order exactly once: gross cost, efficiency, weather, surface, supply, then shelter, followed by one authoritative tick-terminal reserve cap. The independent auditor recalculates each factor and reconciles segment-opening energy and rotation eligibility against the same cumulative uncapped cost state. Tests cover non-neutral supply, energy immediately below/at/above the puller threshold, fractional slices, contact membership changes, and simultaneous road-width, weather and rotation boundaries.

Final focused BK3 acceptance: **4/4 PASS**. The mixed 24-rider stage completed **40 ticks / 85 slices**, with one split and fractional finishes; measured runtime **2,529.8 ms**. The repeated-exposure 24-rider, 8 km control generated **three** crosswind separations, remaining within the three-active-group maximum and observing cooldown. The 24-rider natural pursuit fixture produced one separation and physical contact at **1,100.704 seconds / 12.331708 km**; finish span remained zero. Final measured runtime was **5,712.0 ms**. The 12 m versus 0.75 m shelter controls remained 182 versus zero sheltered rider-slices; overlapping cobble/crosswind eligibility remained 4/4 candidates with accepted cobble-first precedence.

The full **37/37** relevant offline regression suites passed. `npm.cmd run build` exited **0** and CRLF-aware whitespace checks passed. TypeScript **5.9.3** exact-base/review comparison used the same compiler, configuration and dependency tree: both runs exited **2** with **2,488 diagnostics / 4,800 lines**; full ordered output had **zero normalized differences**. This confirms inherited diagnostic parity, not a clean typecheck. The earlier comparison caught five introduced diagnostics, which were corrected before final verification.

The test receipt binds active pursuit eligibility but physical contacts remain incidental when wind exceeds policy. Maximum topology remains three active groups and one contact per tick. Existing synthetic/uncalibrated coefficient and scope limitations remain unchanged. No hosted database, production, deployment, merge, push or official engine activation occurred.

## Independent dropped-cohort safeguard (2026-12-03)

The chronological audit now compares the event's dropped rider IDs directly to its independently calculated crosswind-eligible cohort before processing group transitions or invoking the shared deterministic replay. A rehashed adversarial receipt substitutes a retained rider into the dropped cohort and is rejected with the independent cohort-mismatch assertion. Focused BK3 acceptance remains **4/4 PASS**; the final run measured the natural pursuit stage at **20,759.9 ms** under the current local execution conditions, with the same physical contact at **1,100.704 seconds / 12.331708 km**. All **37/37** relevant regression suites passed, the application build and whitespace checks passed, and the final TypeScript comparison restored full exact-base parity (**2,488 diagnostics / 4,800 lines each; zero normalized differences**). The added guard changes no movement, workload, coefficients, policy or receipt admission semantics. TypeScript remains diagnostically non-clean; the initial comparison hit the default Node heap limit and the completed comparison used an 8 GB heap. Full output is recorded in `TEST_REPORT.md`.

## Windows CMD reproduction

Run from the isolated review worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk3-review
node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-bk3.cjs"
node "%TEMP%\uranius-bk3.cjs" --offline-only
```

Run the 37 relevant offline suites from CMD:

```cmd
for %T in (uraniusCourseWindTickAcceptance uraniusCourseWindEnergyAcceptance uraniusCourseWindGroupAcceptance uraniusCourseWindPhysicalRunnerAcceptance uraniusCourseWindIncidentPursuitAcceptance uraniusExactMountainWeatherAcceptance uraniusExactPostStageWorkloadAcceptance uraniusChangingCourseBearingAcceptance uraniusDirectionalWindAcceptance uraniusDynamicWeatherAcceptance uraniusMultiRiderIncidentAcceptance uraniusOverlappingIncidentAcceptance uraniusPhysicalIncidentMotionAcceptance uraniusPhysicalIncidentFinishAcceptance uraniusAutomaticTerrainIncidentsAcceptance uraniusHistoricalNaturalTerrainAcceptance uraniusNaturalTerrainSeparationAcceptance uraniusTerrainPreparationAcceptance uraniusPreparedNaturalTerrainAcceptance uraniusPreparedPhysicalWeatherAcceptance uraniusMixedTerrainTourAcceptance uraniusMixedPhysicalWeatherTourAcceptance uraniusWeatherGrandTourAcceptance uraniusWeatherClothingAcceptance uraniusSportingClassificationAcceptance uraniusMultistagePhysicalTourAcceptance uraniusResourceEnergyAcceptance uraniusResourceMechanicalAcceptance uraniusOriginalPreparationEffectsAcceptance uraniusAutomaticPhysicalIncidentAcceptance uraniusCombinedSurfaceTerrainWeatherAcceptance uraniusCombinedGroupPursuitAcceptance uraniusCobbledTerrainPhysicsAcceptance uraniusWetRoadDownhillAcceptance uraniusEchelonFormationAcceptance uraniusCrosswindSeparationAcceptance uraniusCombinedCrosswindEchelonAcceptance) do @node_modules\.bin\esbuild.cmd tests\%T.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\%T.cjs" && node "%TEMP%\%T.cjs" --offline-only || exit /b 1
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

For TypeScript parity, run the same locally installed TypeScript 5.9.3 compiler from both the exact base worktree and this review worktree. The base worktree was detached at the exact base commit and shared the same dependency tree; capture and compare full output after normalizing each root path:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk3-base
tsc --noEmit --incremental false --pretty false --noErrorTruncation > "%TEMP%\uranius-bk3-base-tsc.txt" 2>&1
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk3-review
tsc --noEmit --incremental false --pretty false --noErrorTruncation > "%TEMP%\uranius-bk3-review-tsc.txt" 2>&1
```

Normalize only the respective absolute checkout root in embedded module-import paths, then compare the complete ordered output. Expected result: 2,488 diagnostics and 4,800 lines for each tree, with no normalized differences.
