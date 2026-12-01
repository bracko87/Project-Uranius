# 043BH — Integrated multistage weather and physical workload

## Scope and safeguards

- Branch: `review/043bh-integrated-multistage-weather`.
- Base: latest fetched `origin/main`, `ef471d51df3afa4f07faf0011e0aa38a4e4f8326`.
- This adds a review-only, explicitly opted-in path to the existing offline tour lifecycle. The legacy tour shape and its receipt fields remain unchanged when `integratedWeather` is absent.
- All results keep official, hosted-write, accounting, authoritative-source and final-classification flags false. No hosted database, original game, production service, deployment, merge or push was used.
- The 60-task checklist and owner-verified 300/300 count are not advanced by this branch implementation; owner acceptance is still required.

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

## Deliberate exclusions

This does not admit mixed terrain catalog/equipment wear, clothing exposure, durable equipment allocation, automatic incident selection, arbitrary event prefixes, live commands, stage-format mixtures, severe weather with echelon, repairs with crosswind/echelon, or official result persistence. Crosswind/echelon weather remains clear and synthetic. No new bonus, jersey, team classification, rest-day or time-bonus rule is introduced.

## Acceptance evidence

`tests/uraniusMultistagePhysicalTourAcceptance.ts` retains the four legacy tour groups and adds a synthetic 24-rider, three-stage competition:

1. Static exact-weather stage.
2. Dynamic stage with a clear-to-rain weather transition at 12.5 seconds and one supported repair. The repair's five-point energy debit is independently present once in the workload audit; observed-slice fatigue multiplier, weather timeline, supply energy, dated recovery and GC are checked.
3. Clear crosswind/echelon stage with varied synthetic rider flat capability, complete 8 km road geometry, actual echelon ticks and an actual crosswind separation event. No position or group is scripted by the tour layer.
4. Receipt/hash tampering, missing-mode, unsupported severe-weather/echelon and default-without-opt-in refusals; authority flags remain false.

The same acceptance test runs an additional complete 21-stage synthetic tour. Its opening stages exercise static exact severe weather on a mountain profile, changing dynamic weather, and clear echelon weather; the remaining stages continue with static exact weather. It completes all 21 physical stages, keeps GC ordered, and consumes 42 supply units exactly to zero without negative stock. Final run time was **7.7 s**. This is a compact lifecycle stress fixture, not a representative 100–200 rider production performance claim.

The explicit fatigue policy above is a synthetic review policy, not recovered sporting parity. Existing historical workload rules, race coefficients and official engine activation are unchanged.

## Verification

Verified offline:

- 043BH three-stage mixed competition passed, including a physically calculated crosswind separation, dynamic clear-to-rain transition, one controlled repair, exact repair debit, supply-energy use, recovery, inventory and cumulative GC. Final physical competition runtime: **5.4 s**.
- 043BH 21-stage synthetic tour passed all stages; 42 consumable units reached exactly zero without underflow. Final runtime: **7.7 s**. It is a small-field lifecycle stress test, not a 100–200 rider scale result.
- The adjacent offline matrix passed on the implementation revision: 17 TypeScript acceptance suites plus frozen readiness (18 suites total), covering 043BG/043BF/043BE/043BD exact weather, pursuit, energy, post-stage workload, mixed weather/terrain tours, Grand Tours, resource accounting, sporting classification and readiness. After strengthening the final multistage fixture to mountain terrain and severe weather, all 15 directly relevant acceptance suites (60 component groups) were rerun; the changed multistage suite additionally passed both 043BH competition fixtures. Every command exited 0.
- `npm run build`: **exit 0**. Translation validation passed for 8 languages and production asset bundling completed. A stale Browserslist data notice was non-fatal.
- CRLF-aware `git diff --check`: **exit 0**.
- Full TypeScript compile was run against the exact base and review trees using the same global `tsc` and local environment. The environment emitted 40,425 baseline and 40,409 review diagnostics (both nonzero); after path/source-position normalization, **zero diagnostics were introduced and 16 inherited diagnostics were removed**. The previous handoff's 2,509 count came from a different installed type-dependency context; this worktree did not resolve React declaration files during this comparison. The app production build did pass using the existing local package cache through a temporary junction. The temporary junction and compiler caches were removed after verification.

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

The owner-native baseline remains **300/300** pending owner review. No checklist count or milestone gate is changed here.
