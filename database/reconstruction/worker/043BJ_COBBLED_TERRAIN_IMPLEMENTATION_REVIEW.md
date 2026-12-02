# 043BJ — Cobbled terrain physics implementation review

Status: isolated offline review branch; not merged or activated. Base: `origin/main` `ac8082b82f66b0103cf7256ace2234008d20a0e3`. Branch: `review/043bj-cobbled-terrain-physics`.

## Recovered game rules versus synthetic physics

The original engine's `roadStageSkillWeights('cobbled')` at `src/universal-race-engine/runRaceEngine.ts:6340–6395` provides a historical stage-suitability score: sprint 0.10, flat 0.30, endurance 0.20, resistance 0.25 and race-IQ 0.15. The exact source blob at the pinned base is `606e698eebe12f935b6e28923e41ea7389315fe8`. The isolated adapter maps existing `stamina` to historical endurance and `raceIq` to race-IQ. Validation requires all six adapter attributes (`sprint`, `flat`, `stamina`, `resistance`, `raceIq`, `recovery`) exactly once and bounded to 0..100. The original engine also applies a 1.2 terrain-stress multiplier in one Phase 10 exhaustion-risk path (`runRaceEngine.ts:33618`); this was not reused as a movement or energy multiplier.

No source-backed per-sector surface, rolling-resistance equation, rider cobble-performance attribute, road-contact model or equipment-performance coefficient was found. Consequently, all asphalt/moderate/severe physical coefficients and split thresholds are explicitly synthetic and uncalibrated. No live schema or historical rider data was changed. Existing original equipment suitability/catalogue values were not treated as physical effects.

## Implemented offline contract

`src/race-engine/simulation/cobbledTerrainPhysics.ts` introduces an opt-in complete immutable course-distance schedule with exactly three supported categories (`asphalt`, `moderate_cobble`, `severe_cobble`), contiguous half-open boundaries and a frozen `043BJ_synthetic_cobbled_v1` policy. Asphalt factors are exactly neutral. The default profile factors are: moderate speed loss 1.5% and workload multiplier 1.06; severe speed loss 4% and workload multiplier 1.14. A bounded rider-specific skill adjustment is derived from the recovered cobbled suitability weighting. These values are test policy inputs, not recovered sporting values.

The runner is intentionally admitted only for synthetic, clear, calm, dry road fixtures with a complete course-bearing schedule, explicit rider attributes and energy, no caller-supplied opening groups/continuations, no equipment/repair/tactical extensions and no sporting or accounting authority. It reuses the accepted chronological course-wind movement integrator and canonical course-wind energy primitive at every surface boundary. Each rider receives their own surface workload multiplier; supply is applied once and the reserve is capped once after all per-slice costs. Independent receipt auditing recomputes chronological distance, speed limits, duration, surface witnesses, individual per-slice energy, exposure, membership, fractional finishes and terminal reserve. Replay equality is an additional guard, not the physics audit. Integration review found the existing `runIntegratedTerrainSeparationStage` carries broader gradient, fatigue, incident and resource state that this adapter does not provide; routing through it would require new per-rider per-slice workload/state contracts and risks weakening 043BI/contact restrictions. This branch therefore shares the verified low-level movement and workload primitives but remains a separate opt-in review adapter, not connected to the active application route or official race engine.

Physical split eligibility requires accumulated cobbled exposure of 30 seconds, a rider score at least 10 below its current group mean, and a strictly positive pace deficit after each cohort's applicable speed limit and current surface are applied. A common binding maximum speed therefore prevents a false split. The global eight-group limit is enforced across all active split proposals in a tick. Generated identifiers and memberships are unique and bounded. Splits are recorded at the actual shared tick-end distance; the resulting groups move independently and gaps are created by those movements. Exposure resets on asphalt. Supplied opening states and continuation evidence are rejected. The current bounded contract does **not** admit group contact/rejoining, wet cobbles, wind, echelon, repairs, tactical commands, equipment effects, sporting classification or multistage accounting. These limitations are explicit rather than silently ignored.

## Acceptance and regression evidence

Focused `tests/uraniusCobbledTerrainPhysicsAcceptance.ts`: **4/4 PASS** after refinements.

1. Recovered skill arithmetic, synthetic policy monotonicity and malformed/incomplete schedule rejection.
2. Complete eight-rider mixed-surface race against matched asphalt: all riders classify; cobbled finish-time sum is 48.120 seconds higher; terminal-energy sum is 0.4466 lower. The mixed race completes in 9 ticks; focused runtime was 36.4 ms in the final reported run.
3. Actual split after sustained severe-sector exposure at 0.693250 km; four riders form a separate group at the shared position. Subsequent independent movement creates a real distance gap. The short-sector and shared binding-speed-cap controls do not split. A 48-rider adversarial fixture reached the eight-group cap and exercised two simultaneous split proposals in one tick. Both primary-fixture groups complete the course; no successful pursuit/rejoin is claimed.
4. Rider-order determinism; independent receipt audit; tampering of energy, finishing time, surface, membership and individual slice energy is rejected. Unsupported opening position/exposure/continuation, malformed or duplicate riders, equipment fields and sporting/multistage handoffs are rejected. The auditor reconciles individual per-slice cost, supply once and one terminal reserve cap.

All 19 offline acceptance/regression suites passed on the refined code: 043BJ; 043BI wet-road; 043BD course-wind energy/group/physical-runner/incident-pursuit; 043BF crosswind; 043BG echelon; 043BE dynamic weather; 043BD exact mountain weather/post-stage workload; 043AZ mixed physical weather tour; 043BA weather Grand Tour; 043AT natural terrain separation; 043AV prepared natural terrain; 043AE sporting classification; 043AK resource energy; 043AH multistage physical tour; 043AX mixed Grand Tour. The 043BA 21-stage run took 36.742 s, 043AX 21-stage run 32.842 s, and 043BH mixed 21-stage regression 7.054 s in this environment. The owner has accepted the original four 043BJ native groups, bringing the cumulative owner-verified baseline to **310/310**. No additional owner-native acceptance is claimed for this refinement commit.

Application build: `npm run build` **PASS** (translation validation passed; only the existing stale Browserslist-data notice appeared). `git diff --check`: **PASS**.

TypeScript comparison: TypeScript **5.9.3**, exact base `ac8082b82f66b0103cf7256ace2234008d20a0e3` and review each installed from their unchanged lockfile. Both exited 2 with 2,488 diagnostics; after normalizing both checkout roots and slash variants, full diagnostic lines matched with zero differences. No diagnostics were added or resolved. This does not claim the repository typechecks cleanly.

## Reproduction (Windows CMD)

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bj-review
npm ci
node_modules\.bin\esbuild.cmd tests\uraniusCobbledTerrainPhysicsAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bj.cjs"
node "%TEMP%\uranius-043bj.cjs" --offline-only
npm run build
git diff --check
```

The regression suite command pattern is `node_modules\.bin\esbuild.cmd tests\<suite>.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\<suite>.cjs"` followed by `node "%TEMP%\<suite>.cjs" --offline-only` for each suite listed above.

## Remaining limitations

- Synthetic surface coefficients and skill adjustments are not calibrated and cannot support historical sporting-equivalence claims.
- Separation is a deterministic synthetic eligibility rule plus physical independent movement; tire vibration, wheel traction, punctures, crashes and mechanical effects are not simulated.
- Natural catch/rejoining, group contact, wind/weather coupling, gradients inside ticks, wet cobbles, echelon, repairs, equipment, fatigue carryover, stage accounting, official classification and production integration remain unimplemented or explicitly refused.
- The feature remains isolated review code only; do not activate or merge based on these tests.

## Final targeted receipt-audit safeguards (2026-12-02)

The requested audit hardening is implemented on the existing isolated branch. Every unfinished group must now account for the complete configured tick; finish flags must agree with the movement result; an empty receipt and any extra tick after all groups finish are rejected. Bearing coverage is validated as a complete valid course schedule, every movement slice is bounded by both surface and bearing boundaries, and the auditor independently recalculates the weather energy multiplier used by each workload slice. This also rejects internally consistent forged receipts that alter both movement and per-rider multiplier witnesses together.

Separation auditing now independently calculates and compares every exact eligible rider pace deficit, validates the canonical generated group identifier and checks split membership against the current source group and global eight-group limit. The 48-rider adversarial simultaneous-split fixture is run through the independent receipt auditor, not just inspected for final group count.

The focused suite remains 4/4 PASS (final run 45.1 ms), including negative cases for shortened but internally reconciled unfinished ticks, finish-flag tampering, empty/post-finish ticks, a slice crossing a verified changing-bearing boundary, mutually consistent tampered movement/workload weather multipliers, numerical pace-deficit tampering and generated group-ID tampering. All 19 relevant offline acceptance/regression suites passed, including full three-stage (4.298 s) and 21-stage (3.661 s) integrated regressions. The application build passed, with only the pre-existing stale Browserslist data notice. Full normalized TypeScript 5.9.3 comparison exited 2 on both exact base and review; each reported 2,488 diagnostics, with zero normalized full-text differences. This confirms parity, not a clean TypeScript check. CRLF-aware Git whitespace validation passed. Owner-native acceptance remains 310/310; this refinement set does not add owner-verified groups.

No surface coefficients, race mechanics, receipt authority, production code, hosted database, deployment, merge or official activation were changed.
