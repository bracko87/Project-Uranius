# 043BJ — Cobbled terrain physics implementation review

Status: isolated offline review branch; not merged or activated. Base: `origin/main` `ac8082b82f66b0103cf7256ace2234008d20a0e3`. Branch: `review/043bj-cobbled-terrain-physics`.

## Recovered game rules versus synthetic physics

The original engine's `roadStageSkillWeights('cobbled')` at `src/universal-race-engine/runRaceEngine.ts:6340–6395` provides a historical stage-suitability score: sprint 0.10, flat 0.30, endurance 0.20, resistance 0.25 and race-IQ 0.15. The isolated adapter maps the existing `stamina` field to historical endurance and `raceIq` to race-IQ. The original engine also applies a 1.2 terrain-stress multiplier in one Phase 10 exhaustion-risk path (`runRaceEngine.ts:33618`); this was not reused as a movement or energy multiplier.

No source-backed per-sector surface, rolling-resistance equation, rider cobble-performance attribute, road-contact model or equipment-performance coefficient was found. Consequently, all asphalt/moderate/severe physical coefficients and split thresholds are explicitly synthetic and uncalibrated. No live schema or historical rider data was changed. Existing original equipment suitability/catalogue values were not treated as physical effects.

## Implemented offline contract

`src/race-engine/simulation/cobbledTerrainPhysics.ts` introduces an opt-in complete immutable course-distance schedule with exactly three supported categories (`asphalt`, `moderate_cobble`, `severe_cobble`), contiguous half-open boundaries and a frozen `043BJ_synthetic_cobbled_v1` policy. Asphalt factors are exactly neutral. The default profile factors are: moderate speed loss 1.5% and workload multiplier 1.06; severe speed loss 4% and workload multiplier 1.14. A bounded rider-specific skill adjustment is derived from the recovered cobbled suitability weighting. These values are test policy inputs, not recovered sporting values.

The runner is intentionally admitted only for synthetic, clear, calm, dry road fixtures with a complete course-bearing schedule, explicit rider attributes and energy, no equipment/repair/tactical extensions and no sporting or accounting authority. It uses the chronological course-wind movement integrator at each surface boundary, applies the surface energy multiplier once to canonical per-slice workload (and supply once), caps reserve through the existing energy primitive, records slice witnesses and keeps official/hosted/accounting/sporting flags false. The feature is not connected to the active application route or official race engine.

Physical split eligibility requires accumulated cobbled exposure of 30 seconds, a rider score at least 10 below its current group mean, and a strictly positive policy-derived pace deficit. Splits are recorded at the actual shared tick-end distance; the resulting groups move independently and gaps are created by those movements. Exposure resets on asphalt. The current bounded contract does **not** admit group contact/rejoining, wet cobbles, wind, echelon, repairs, tactical commands, equipment effects, sporting classification or multistage accounting. These limitations are explicit rather than silently ignored.

## Acceptance and regression evidence

Focused `tests/uraniusCobbledTerrainPhysicsAcceptance.ts`: **4/4 PASS**.

1. Recovered skill arithmetic, synthetic policy monotonicity and malformed/incomplete schedule rejection.
2. Complete eight-rider mixed-surface race against the matched asphalt control: both classify all eight riders; cobbled finish-time sum is 48.120 seconds higher; terminal-energy sum is 0.4458 lower. The mixed race completes in 9 ticks; focused runtime was 24.3 ms on the local Windows environment.
3. Actual split after sustained severe-sector exposure at 0.693250 km; four riders form a separate group at the shared position. Subsequent independent movement creates a real distance gap. The short-sector control produces no split. Both groups complete the course; no successful pursuit/rejoin is claimed.
4. Rider-order determinism, exact replay verification, input tamper refusal and explicit wet/weather/policy-scope rejection. Per-rider opening/terminal energy reconciles to the one recorded cost; every slice's applied workload multiplier reconciles to the base weather multiplier times the cobbled surface multiplier.

The following 19 offline suites passed: 043BJ; 043BI wet-road; 043BD course-wind energy/group/physical-runner/incident-pursuit; 043BF crosswind; 043BG echelon; 043BE dynamic weather; 043BD exact mountain weather/post-stage workload; 043AZ mixed physical weather tour; 043BA weather Grand Tour; 043AT natural terrain separation; 043AV prepared natural terrain; 043AE sporting classification; 043AK resource energy; 043AH multistage physical tour; 043AX mixed Grand Tour. Existing owner-verified native baseline remains **306/306**; no owner-native 043BJ acceptance is claimed.

Application build: `npm run build` **PASS** (translation validation passed; only the existing stale Browserslist-data notice appeared). `git diff --check`: **PASS**.

TypeScript comparison: TypeScript **5.9.3**, exact base and review each installed from their unchanged lockfile. Both return exit code 2 with 2,488 inherited diagnostics. After normalizing both Windows checkout roots (including forward-slash paths), full diagnostic lines matched with zero differences on the comparison immediately preceding final commit. This does not claim the repository typechecks cleanly.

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
