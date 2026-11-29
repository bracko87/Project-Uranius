# 043BD exact wind incident and pursuit implementation review

Base commit `2cd2c5f`, branch `review/043bd-incident-pursuit`. Owner-verified count remains **276/276**. This is an offline physical review of controlled synthetic mechanical consequences.

## Model and guardrails

- The explicit `reviewControlledExactWindIncident` entry point admits an existing bounded incident card, applies its energy loss once, and runs the physical state through terminal classification. Default physical, historical-candidate and previous incident-free exact-wind callers retain their original wiring.
- The engine samples terrain and neutral pace at each group's tick-start position. Flat pursuit retains the prior choice between target-relative pace and own pace based on the two tick-start wind factors. The chosen neutral pace is then multiplied by the follower's local wind in each distance segment, with the shared stage speed cap. Calibrated terrain uses own neutral pace plus the existing 8 km/h increment scaled by terrain. Coefficients and incident-risk sampling are unchanged.
- Repair stays stationary for the entire scheduled interval. A helper rolls at the existing quarter pace during repair, then waits for pickup. For pursuit, the solver intersects the pre-contact piecewise-linear trajectories against the designated group or helper. At contact the follower uses the contacted path for the remainder of the tick, which models following at the contacted group's pace. The receipt records contact seconds, distance and target. Membership changes at the tick boundary. A helper pickup and a subsequent target pursuit are resolved across different ticks. Neither crossing at the finish line nor ending within a distance tolerance alone causes rejoin.
- The canonical energy primitive evaluates every movement, stationary and post-contact slice. Supply is applied once per uncapped slice cost and the reserve is capped after summation. A terminal group's average speed is derived from its actual crossing duration, so the existing finish detector derives the same duration within its nine-decimal timing precision. There is no terminal workload after the line. The sporting projection explicitly rejects these receipts because its legacy partial-tick adjustment would apply a second fraction.
- Authority remains offline. This slice covers clear synthetic wind, tick-aligned controlled repairs and one tracked peloton. Automatic incident selection is unchanged and never enters the new mode. Natural-group incidents, dynamic terrain recomputation inside a tick, severe weather, crash/DNF incident cards, arbitrary overlapping contact networks and official accounting are outside this review.

## Verification

| Check | Exit | Result |
|---|---:|---|
| New exact-wind incident and pursuit suite | 0 | 4/4. Complete 20 km, 24-rider race, including helper pickup, moving rejoin and a fractional trailing finish after the target finished. Checked moving contact against analytic solutions within one bearing and across a turn. Checked stationary, pursuit and terminal energy against the canonical one-second energy primitive and verified calibrated uphill pursuit. |
| Existing 043BD tick, energy, group and physical runner | 0 each | 16/16. Existing physical runner reported four corner-transition ticks and preserved deterministic replay. |
| 043BC and incident, finish and classification regressions | 0 each | 30/30. 043BC reported 10,260 natural-terrain ticks, 149 candidates and six drops. Automatic overlap retained six selected and admitted incidents. |
| Repository TypeScript | 2 on base and review | 2,509 diagnostics per checkout. No differences after normalizing line and column positions, checkout paths and two path-truncated import strings. Inherited errors include missing Vitest types and a wrong StageResult import in the physical runner. |
| Local npm build | 0 | Translation validation passed across eight languages and the bundle built. Browserslist reported its data age. |
| Git whitespace check | 0 | No whitespace errors. |

## Windows CMD reproduction

From the review checkout with the repository's local bundle dependencies and TypeScript installed, run:

```bat
node_modules\.bin\esbuild.cmd tests\uraniusCourseWindIncidentPursuitAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bd-incident.cjs"
node "%TEMP%\uranius-043bd-incident.cjs" --offline-only
```

Run the regression matrix with this CMD loop. Use `%%G` instead of `%G` inside a batch file.

```bat
for %G in (CourseWindTick CourseWindEnergy CourseWindGroup CourseWindPhysicalRunner ChangingCourseBearing MultiRiderIncident OverlappingIncident PhysicalIncidentFinish PhysicalIncidentMotion AutomaticTerrainIncidents AutomaticPhysicalIncident SportingClassification) do (call node_modules\.bin\esbuild.cmd tests\uranius%GAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-043bd-%G.cjs" && node "%TEMP%\uranius-043bd-%G.cjs" --offline-only)
tsc.cmd --noEmit --incremental false --pretty false
npm.cmd run build
git diff --check
```
