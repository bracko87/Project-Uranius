# 043BL.3 — Resumable Race State and Tactical Commands

## Disposition

**BL3A and BL3B PASSED; BL3C IN PROGRESS (2026-12-12).** This isolated branch is based on the verified BL2 merge commit `47fa31e90c1fca6d69f81d34dd43646d52f3c761`. BL3A provides offline incremental execution; BL3B adds a versioned state transfer and resume format. No hosted operation, migration, official publication, or production change is included.

## Architecture and BL3A implementation

| Contract | Implementation / limitation |
|---|---|
| BK6 race execution | In `src/race-engine/simulation/combinedSurfacePhysicalStage.ts`, `iterateCombinedGroupPursuitCore` suspends after complete tick finalization. `createCombinedFullScalePhysicsSession` advances bounded ticks; `runCombinedFullScalePhysicalStage` drains the same iterator. BK6 still admits only `StageInput.orders.length === 0`. |
| Session state | Session snapshots defensively expose active groups, tick chronology, finish timestamps, terminal energy, crosswind cooldown/used IDs, and BK4 incident phase. Complete receipt history and other mutable accumulators remain in the private suspended core frame. BK6 has no runtime RNG calls; seed/input is deterministic. |
| Existing checkpoint/commands | `simulationCheckpoint.ts`, `raceContinuation.ts`, `raceAuthority.ts`, and `orderRaceCommand.ts` advance legacy `SimulationState` using `simulateMultiGroupTick`. They cannot drive BK6. |
| BL1/BL2 | BL1 admits complete audited/replayed BK6 receipts and disallows live commands; BL2 runs a complete frozen BK6 stage and private BL1 projection. Neither is a mid-race continuation API. |

BL3A focused tests and adjacent BK1–BK6, BL1/BL2, readiness, historical hash, build/translation and exact-base TypeScript checks passed. Exact results are in `TEST_REPORT.md`. BL3A fixture receipt hash is `14c9ff6124d607b3`. Historical receipt hashes remain exact. The repository has inherited diagnostics and is not type-clean.

## BL3B checkpoint and restoration requirements

The suspended iterator frame is process-local and cannot itself be serialized. BL3B must add an explicit versioned state transfer/restore seam, not store a generator token or rerun completed ticks. The snapshot must bind the exact evidence and include finalized tick history, next tick time, active/finished topology, per-rider energy/workload/exposure, cooldowns and used group identities, finish timestamps, terminal energy, and BK4 incident/equipment runtime needed to finalize the same receipt. Immutable evidence remains bound by digest.

Restore must initialize a new execution frame directly from the snapshot and continue at the next unprocessed tick. Corrupted, incomplete, incompatible, wrong-race/stage and already-processed tick states must fail closed. Restored runs must pass full independent receipt auditing and mandatory deterministic replay. No database durability or distributed execution guarantee is in scope.

## BL3B implementation and verification (2026-12-12)

`CombinedFullScaleCheckpoint` uses version `043BL3B_bk6_tick_checkpoint_v1`. A checkpoint binds race ID, stage ID and a canonical digest of the complete frozen synthetic evidence. Its runtime stores finalized tick history and count, the next absolute tick second, active physical groups and rider membership, per-rider energy/exposure/crosswind exposure, finished timestamps, terminal energy, cooldowns, used group IDs, BK4 incident phase/events/equipment state, and an explicit `randomState: {algorithm: "none", version: 1}` (the current BK6 core consumes no runtime random stream). BK4 team mappings are serialized as stable entry pairs and restored to a `Map`; undefined optional object fields are omitted for JSON-safe canonical hashing. The checkpoint itself has a canonical SHA-256 integrity digest.

`restoreCombinedFullScalePhysicsSession` verifies exact envelope/runtime fields, version, checksum, race/stage/evidence binding, sequential tick coverage and counters, active/finished rider conservation, group bounds/identities/targets, roster-scoped energy and exposure maps, energy continuity against finalized workload rows, exact used-ID ledger reconstruction, cooldown shape, and BK4 runtime/equipment compatibility. It builds a new generator frame from the checkpoint and resumes at its next unprocessed tick; restoration does not execute prior physics. A modified checkpoint hash, rehashed wrong race/evidence, missing rider/group fields, missing/gapped tick history, forged terminal energy, extra group ID, or unsupported random-state version is rejected.

Focused BL3B acceptance passed. A 24-rider BK3 race with three physical splits completed in 38 ticks; checkpoint cycles at opening/intermediate, accumulated crosswind exposure/split, midpoint and near-finish produced the identical ordinary receipt (`c0bf983b1092d20e`) after independent full audit and mandatory deterministic replay. A 24-rider BK4 mixed-weather equipment/incident race completed in 62 ticks with four incident lifecycle events; repeated restore cycles across onset, repair/helper state and near-finish produced the identical ordinary receipt (`bc9de5800d7388e9`) after audit/replay. A serialized BK4 checkpoint was restored and completed in a fresh Node process with the same receipt hash. The fresh-process fixture proves state transfer across local process boundaries only; it is not durable storage or distributed worker evidence.

BL3B adversarial checkpoint controls reject corruption, wrong identity/evidence, missing fields, roster loss, counter/time gaps, forged energy history, extra group IDs and unsupported random state. Receipt hashes and physical coefficients are unchanged. Test details and adjacent regression results are in `TEST_REPORT.md`.

## BL3C tactical command prerequisite

Do not begin BL3C until BL3B passes. Current BK6 rejects `StageInput.orders`; legacy command processing cannot be applied to a completed BL1 projection. BL3C must introduce commands at canonical future tick boundaries within the BK6 session and prove actual physical effects using existing mechanics. It must bind ordered command history to checkpoint/resume and independent audit/replay, while preserving default no-command receipt compatibility. No command may be reported as applied unless it changes the actual supported BK6 simulation state.

## Verification record

BL3B follow-up (2026-12-12): exact-base TypeScript 5.9.3 comparison used base `47fa31e90c1fca6d69f81d34dd43646d52f3c761`, identical compiler/config/dependencies and an 8 GiB heap. Both exact base and review produced 2,485 diagnostics (exit 2), with zero normalized additions/removals and no changed BL3 source/test diagnostics. This is diagnostic parity, not a clean typecheck; inherited diagnostics include missing `vitest` declarations. Production build exited 0 and translation validation passed (8 languages, 2 strict namespaces, 8 Premium files). The focused BK1–BK6, BL1/BL2, BL3A/BL3B, 043N and historical receipt hash controls passed. Exact command and per-suite outcomes are in `TEST_REPORT.md`.

BL3A passed its four focused acceptance groups and adjacent regression controls. Exact-base TypeScript 5.9.3 comparison: merge/base `47fa31e90c1fca6d69f81d34dd43646d52f3c761`; same dependency junction/config and 8 GiB heap; 2,485 diagnostics on both sides, zero normalized additions/removals, zero changed-file diagnostics. This is diagnostic parity only. Owner acceptance remains `338/338`; formal checklist remains `49/60`.

## Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl3-review
if not exist .bl3-build mkdir .bl3-build
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6IncrementalSessionAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3a.mjs
node .bl3-build\bl3a.mjs --offline-only
```

BL3B checkpoint acceptance (after BL3A command above):

```cmd
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6CheckpointAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3b-checkpoint.mjs
node .bl3-build\bl3b-checkpoint.mjs --offline-only
```
