# 043BH — Integrated multistage weather and physical workload

## Scope and safeguards

- Branch: `review/043bh-integrated-multistage-weather`.
- Base: latest fetched `origin/main`, `ef471d51df3afa4f07faf0011e0aa38a4e4f8326`.
- This adds a review-only, explicitly opted-in path to the existing offline tour lifecycle. The legacy tour shape and its receipt fields remain unchanged when `integratedWeather` is absent.
- All results keep official, hosted-write, accounting, authoritative-source and final-classification flags false. No hosted database, original game, production service, deployment, merge or push was used.
- The owner-verified baseline before these refinements is **302/302 distinct acceptance groups**. This branch adds review evidence only; it does not claim owner acceptance or advance that cumulative count.

## Integrated contract

Set `packet.integratedWeather: true` and bind exactly one stage mode in every tour stage:

- `static_exact`: exact weather, repair cards and supply map are bound to `runFrozenExactStage` and independently replayed by `auditExactStage`.
- `dynamic`: opening snapshot, ordered weather intervals, controlled repair cards, supply map and the explicit policy id `max_observed_canonical_slice_fatigue_gain_multiplier_v1` are bound to `reviewDynamicWeatherStage`. Weather and bearing slices remain the race runner's authoritative calculations.
- `crosswind` / `echelon`: clear-weather intervals, crosswind policy, supply map and, for echelon, the complete road-width schedule and echelon policy are passed to their existing physical runners. Echelon and crosswind remain unsupported with severe weather or repair cards.

The new sporting adapter accepts these receipts only through a mode-discriminated, exact evidence object. It reruns the selected physical engine and compares the complete receipt before projecting the existing group-gap and time-limit rules. Default calls still reject dynamic/crosswind/echelon receipts. Static exact receipts continue to use the prior `exactEvidence` audit path.

Tour receipts bind the physical evidence digest, physical receipt digest, tick count, mode and fatigue policy. Stage order, frozen race and roster identity, readiness, dates, recovery inputs, resource requests, prior receipt digest and cumulative GC remain covered by the outer tour digest and existing lifecycle checks.

## Workload and recovery

- Static exact weather uses the existing prepared-weather fatigue multiplier, combined once with the existing supply post-stage multiplier and the original 0.75–1.35 clamp.
- No recovered original persistent-fatigue aggregation rule was found for time-varying weather. Dynamic stages therefore require the explicitly synthetic `max_observed_canonical_slice_fatigue_gain_multiplier_v1`: the maximum fatigue gain multiplier among actual canonical movement slices is recorded and applied once with supply through the existing clamp. It does not use opening weather or unused future intervals. Runtime fatigue remains diagnostic and is not added again to persisted stage fatigue.
- Clear crosswind/echelon stages use a neutral weather fatigue multiplier of 1, combined once with supply. The runner's energy calculation continues to apply actual wind, shelter and supply once per canonical slice and caps energy at the existing boundary.
- Controlled repair energy loss is reported in `incidentEnergyLoss` and `alreadyAppliedIncidentLoss`; it is not deducted again. No repair, weather, shelter or consumable debit is applied a second time by the tour adapter.
- Existing dated recovery, next-stage stamina preparation, withdrawal tracking, finite inventory and cumulative sporting-time/rank-sum GC are reused. The new acceptance competition contains eligible finishers; existing legacy tests continue to exercise OTL/DNF handling.
- The legacy `postStageRecoveryBonusPoints` preparation fallback is restored only when no audited supply allocation exists. Where audited supply allocation exists, the supply-derived recovery bonus remains authoritative and cannot be duplicated through preparation modifiers. The unchanged legacy tour fixture is pinned to the `origin/main` receipt SHA-256 `442d7b2568157efe307ba510f6d94fcac34e8c9da4bf1fff46cc40083ec00713`.
- Dynamic, crosswind and echelon receipts include an independent per-slice workload audit. It reconciles chronological weather, movement geometry and transition boundaries, group/rider continuity, canonical energy calculations, supply multipliers, shelter, terminal energy and runtime/persistent fatigue. Tour inventory decrement must equal the audited usable allocation. Equipment and durable assets can be carried as continuity rows only; integrated wear, performance effects and depletion are rejected as unsupported.
- Sporting projection requires a recognized exclusive mode, replays the selected engine, rejects conflicting or malformed evidence, checks any supplied physical result against replay, and binds dynamic incident rows to the exact controlled repair cards.

## Deliberate exclusions

This does not admit mixed terrain catalog/equipment wear, clothing exposure, durable equipment allocation, automatic incident selection, arbitrary event prefixes, live commands, stage-format mixtures, severe weather with echelon, repairs with crosswind/echelon, or official result persistence. Crosswind/echelon weather remains clear and synthetic. No new bonus, jersey, team classification, rest-day or time-bonus rule is introduced.

## Acceptance evidence

`tests/uraniusMultistagePhysicalTourAcceptance.ts` retains the four legacy tour groups and adds a synthetic 24-rider, three-stage competition:

1. Static exact-weather stage.
2. Dynamic stage with a clear-to-rain weather transition at 12.5 seconds and one supported repair. The repair's five-point energy debit is independently present once in the workload audit; observed-slice fatigue multiplier, weather timeline, supply energy, dated recovery and GC are checked.
3. Clear crosswind/echelon stage with varied synthetic rider flat capability, complete 8 km road geometry, actual echelon ticks and an actual crosswind separation event. No position or group is scripted by the tour layer.
4. Receipt/hash tampering, missing/unknown/malformed mode, unsupported severe-weather/echelon, equipment/durable resource requests, non-neutral preparation and default-without-opt-in refusals; authority flags remain false.
5. A repair rider retains more than five energy points after racing. Independent calculations prove that the five-point repair debit is already included once in terminal energy, the original technical-incident fatigue load remains 0.75, and independently recalculated persistent fatigue equals the recorded value.

The same acceptance test runs an additional complete 21-stage synthetic tour. Its opening stages exercise static exact severe weather on a mountain profile, changing dynamic weather, and clear echelon weather; the remaining stages continue with static exact weather. It completes all 21 physical stages, keeps GC ordered, and consumes 42 supply units exactly to zero without negative stock. Latest repeated runtime was **4.060 s**. This is a compact lifecycle stress fixture, not a representative 100–200 rider production performance claim.

The explicit fatigue policy above is a synthetic review policy, not recovered sporting parity. Existing historical workload rules, race coefficients and official engine activation are unchanged.

## Verification

Verified offline:

- The unchanged legacy three-stage tour receipt hash matches the exact `origin/main` base: `442d7b2568157efe307ba510f6d94fcac34e8c9da4bf1fff46cc40083ec00713`. A legacy preparation recovery bonus of 2 points remains effective when no audited supply allocation exists.
- The 043BH repair fixture retains more than five energy points after racing. The physical terminal reserve already reflects the five-point repair debit; the workload does not subtract it again. The original technical-incident fatigue load remains 0.75. An independent calculation of gross energy workload, fatigue multiplier, recovery bonus, clamp and rounding matches the persisted fatigue.
- The independent physical audit reconciles weather boundaries, movement slices, shelter, supply multipliers, rider/group continuity, energy and fatigue for dynamic and echelon modes. Resource depletion equals audited usable supply allocation. Adversarial mode, incident, supplied classification, equipment and durable-resource cases reject.
- All 19 relevant offline suites passed: echelon, crosswind separation, dynamic weather, exact mountain/severe weather, exact post-stage workload, weather Grand Tour, mixed physical weather tour, mixed Grand Tour, mixed terrain tour, sporting classification, resource energy, resource mechanical, prepared physical weather, course-wind physical runner, multistage physical tour, weather clothing, two-stage physical, physical stage continuity and Grand Tour endurance. Every suite exited 0; no hosted connection was used.
- Three-stage mixed static/dynamic/echelon competition: **4.134 s**. Complete 21-stage synthetic tour: **4.060 s**. These are compact lifecycle fixtures, not a 100-200 rider scale result.
- `npm run build`: **exit 0**. Translation validation passed for 8 languages; production asset bundling completed. Browserslist reported stale local metadata, non-fatal.
- `git diff --check`: **exit 0**.
- Full TypeScript compile used global TypeScript **5.9.3** on exact base `ef471d51df3afa4f07faf0011e0aa38a4e4f8326` and the review tree with the same lockfile-matched dependencies. Both exits were 2 due inherited repository diagnostics: base **2,509**, review **2,488**. Normalized full diagnostic blocks, including messages and with only checkout paths/source positions normalized, show **0 introduced** and **21 resolved**. This supersedes the earlier 40,425 comparison, which used an invalid dependency-less context.
- The owner-verified cumulative baseline remains **302/302 distinct acceptance groups**; this implementation branch does not claim additional owner acceptance.
Reproduction from this Windows worktree (Node 20):

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bh-review
node ..\.uranius-upload-review\node_modules\esbuild\bin\esbuild tests\uraniusMultistagePhysicalTourAcceptance.ts --bundle --platform=node --format=esm --outfile=%TEMP%\uranius-043bh-tour.mjs
node %TEMP%\uranius-043bh-tour.mjs --offline-only
```

The production build in this workspace used the existing local package cache without installing packages:

```cmd
mklink /J node_modules ..\.uranius-upload-review\node_modules
npm run build
rmdir node_modules
```

The owner-verified cumulative baseline remains **302/302**. No checklist count or milestone gate is changed here.
