# 043BL.3 — Resumable Race State and Tactical Commands

## Disposition

**BL3A, BL3B, BL3C.1 and the offline BL3C.2/3 implementation are locally verified on this isolated branch; owner acceptance is pending.** Base: verified BL2 merge commit `47fa31e90c1fca6d69f81d34dd43646d52f3c761`. BL3A provides incremental BK6 execution; BL3B adds versioned restoration; BL3C adds versioned command evidence and paid tactical effort within the same BK6 engine. No hosted operation, migration, official publication or production change is included.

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

## BL3C.1 command-aware evidence contract (2026-12-12)

`src/race-engine/simulation/bk6TacticalCommandContract.ts` defines the versioned `043BL3C_command_evidence_v1` transcript. It binds race/stage, synthetic owner/team/rider, command identity and sequence, submission/application tick, request revision/tick, requested command and typed pre/post physical witnesses. The strict validator supports accepted, rejected, applied and expired outcomes; rejection cannot claim effects, accepted commands cannot claim post-application state, and applied commands require non-no-op movement, energy, pursuit-target or membership effects. It imposes stable effective-tick/sequence ordering and frozen synthetic roster ownership. The contract is standalone and does not change BK6 evidence, receipt or BL3B checkpoint schemas, so command-free hashes remain untouched. This package validates evidence shape and authority claims only; it does not assert an applied effect is physically correct.

The focused BL3C.1 contract acceptance passed **4/4 groups**: valid versioned identity/effect evidence; explicit accepted/rejected/expired outcome separation; owner/race/team/rider/timing/order rejection; and malformed, no-op, missing-state, fabricated rejected-effect and digest-tamper rejection.

## BL3C.2 tactical execution boundary (authorization superseded)

BL3C.1 contracts do not authorize execution. BL3C.2 remains blocked before engine changes because the accepted BK6 physical contract has no admitted tactical state transition/effect model:

- `validateEvidence` in `combinedSurfacePhysicalStage.ts` requires `StageInput.orders.length === 0`; `validateFullScale` admits only fixed BK3/BK4 evidence and has no command-aware receipt/replay field.
- `iterateCombinedGroupPursuitCore` computes movement and state exclusively from that frozen command-free evidence. No accepted command boundary or per-rider tactical effect exists in the BK6 core.
- `auditCombinedGroupPursuitCore` and `auditCombinedCrosswindChronology` independently reconstruct group membership, target aliases, pursuit eligibility, movement and energy from the command-free evidence. A changed target/effort command would be rejected by those audits unless both independent reconstructions learned the command state transitions.
- `auditCombinedFullScaleReceipt` then requires those independent audits plus deterministic replay. Adding a post-run projection or skipping either audit would be an unsafe bypass.
- Existing `orderRaceCommand.ts` defines request admission, while `simulateMultiGroupTick.ts` applies effects through `applyEligibleTeamOrders` / `applyExecutedTeamOrderEffects` to the prohibited legacy `SimulationState`. The existing attack, pursuit, follow, support and effort implementations all resolve through that state model. Existing BK6 has no rider/group tactical runtime field, command application boundary, effect witness or command-aware independent energy/movement reconstruction.
- The repository's `pelotonChaseEffort.ts` and related speed/attack candidates are explicitly labeled offline POC/experimental models; the accepted BK6 policy `pursuit:'natural_group_pace_only_target_front_parent_no_speed_bonus'` forbids a pursuit speed bonus. The 043BL authorization permits extending the architecture, but does not itself accept new or previously experimental physical coefficients. Applying one of those models to BK6 would alter the frozen physical policy and its audited energy semantics. A physical model must first be established from already accepted behavior or explicitly designed and calibrated under the existing project change-control rules; this task cannot infer the effect from command names.

Once a BK6-compatible command effect model is established, BL3C.2 must add command-aware BK2/BK3 independent reconstruction and mandatory transcript replay. BL3C.3 must then extend the checkpoint version compatibly, preserve pending/applied/rejected history and prove command-driven restore equivalence. The v2 no-command receipt and BL3B checkpoint hashes/schemas remain unchanged. No tactical command is currently connected to BK6; no applied command is claimed.

The owner explicitly authorized development of missing command-aware BK6 models on 2026-12-12. The earlier conclusion that unaccepted synthetic models were a blocker is superseded. The implementation must still preserve command-free hashes, use the canonical BK6 runner, extend independent audit reconstruction, and keep BK4/legacy behavior isolated.

## BL3C offline synthetic tactical models (2026-12-12)

The model specification is `043BL3C_TACTICAL_PHYSICAL_MODEL_SPECIFICATION.md`. An evidence-bound model multiplier in [1.01, 1.15] is applied for one world tick. It scales that rider's canonical energy workload once and contributes to the existing group's cube-root-of-mean-power movement response before terrain, maximum-speed and traction constraints. It never directly sets speed, position, membership or a successful catch. A binding physical cap may suppress the speed witness, but the energy cost remains and is audited. The default 1.15 coefficient and response curve are new synthetic balancing parameters, not inherited rules or physiological claims.

The admitted effort-bearing intents are `effort`, `attack`, `chase`, `follow`, and `support`. Each shares the paid effort effect but has its own eligibility: multi-rider actor, canonical forward group, rider in that forward group, or same-team rider in the actor's current group. `attack` is an effort attempt only; `chase` and `follow` cannot force contact; `support` grants no free energy/shelter. All effects expire at the tick boundary. Legacy orders `join_breakaway`, `protect`, `hold_position`, `leadout`, `sprint`, and plan-following remain unsupported and rejected. The offline submit result reports accepted/rejected status; accepted requests are checkpointed pending and completed receipts record applied outcomes. A durable rejected-command log is not claimed.

Independent BK2/BK3 audit reconstructs authority and intent eligibility at the tick boundary, recalculates the ordered canonical group speed response, checks the speed/energy effect witnesses, recalculates per-slice workload and reserve carryover, and requires mandatory deterministic replay from admitted requests. Checkpoint v2 binds pending submissions, applied records, ids, sequences and rider/tick duplicate-prevention state; v1 remains unchanged for command-free sessions. Fresh-process restore tests include pending and already-applied commands.

Focused BL3C.1 contract groups and BL3C.2/3 physical/checkpoint acceptance passed. This is local synthetic input only: no production authentication, durable command log, live multiplayer synchronization, official classification or hosted execution is provided.

## TypeScript discrepancy clarification

The previously reported `107` and `2,485` diagnostic counts are not competing runs of the same scope. The 107 result is the BL2-scoped dependency-closure comparison; 2,485 is the complete-project comparison. Both were exit 2 with TypeScript 5.9.3, same flags and exact task base in their respective comparisons. The final BL3 full-project comparison is rerun and recorded in the latest `TEST_REPORT.md` section; changed-file errors found during that run were corrected before final verification. Neither count describes a clean project typecheck.

## Verification record

BL3B follow-up (2026-12-12): exact-base TypeScript 5.9.3 comparison used base `47fa31e90c1fca6d69f81d34dd43646d52f3c761`, identical compiler/config/dependencies and an 8 GiB heap. Both exact base and review produced 2,485 diagnostics (exit 2), with zero normalized additions/removals and no changed BL3 source/test diagnostics. This is diagnostic parity, not a clean typecheck; inherited diagnostics include missing `vitest` declarations. Production build exited 0 and translation validation passed (8 languages, 2 strict namespaces, 8 Premium files). The focused BK1–BK6, BL1/BL2, BL3A/BL3B, 043N and historical receipt hash controls passed. Exact command and per-suite outcomes are in `TEST_REPORT.md`.

BL3A passed its four focused acceptance groups and adjacent regression controls. Exact-base TypeScript 5.9.3 comparison: merge/base `47fa31e90c1fca6d69f81d34dd43646d52f3c761`; same dependency junction/config and 8 GiB heap; 2,485 diagnostics on both sides, zero normalized additions/removals, zero changed-file diagnostics. This is diagnostic parity only. Owner acceptance remains `338/338`; formal checklist remains `49/60`.

## Final BL3C decision journal and verification update (2026-12-12)

The session now records accepted, rejected and applied command decisions in a bounded defensive-copy journal. The 8,192-entry cap fails closed for additional submissions. Checkpoint v2 carries the journal; restore independently validates contiguous ordinals, command/submission identity and boundary binding, and the accepted/pending/applied transcript correspondence. Rejected decisions remain local session/checkpoint evidence and never claim physical effects or enter a completed race receipt. Command-free checkpoint v1 and historical command-free receipt hashes are unchanged.

BL3C physical/checkpoint acceptance passed 8/8; BL3C.1 passed 4/4; BL3A and BL3B passed. The focused BK1-BK6 controls, BL1/BL2, 043N and historical BK2/BK3/BK4 hash tests passed; the exact per-suite counts and no-full-matrix qualification are recorded in `TEST_REPORT.md`. Build and translations passed. Exact-base full-project TypeScript 5.9.3: 2,485 diagnostics on base and review, 0 normalized additions/removals, 0 diagnostics in changed BL3 files. Full-project typecheck is not clean. The 107 prior count is from a narrower BL2 dependency-closure scope. Owner acceptance remains 338/338; formal checklist 49/60; review remains isolated pending owner acceptance.

## Final BL3 acceptance gate and tactical support matrix (2026-12-12)

Exact branch base is `47fa31e90c1fca6d69f81d34dd43646d52f3c761`; current implementation is on `review/043bl3-resumable-race-state-tactical-commands`. BL3A and BL3B commits remain `07eb9ecfc490f582e30b16b18c09fb28017bcccc` and `3c4b6f70a91b93a1fc67144e1ab8afa2b9065535`; BL3C.1 contract commits are `d37e44f1a5e130651dac6314fc0f8a8c0e98ad66`, `fafd1a0`, and `7a10e4e`. The integrated C2/C3 implementation and acceptance results are detailed in `TEST_REPORT.md`.

| Documented intent/order | BL3 status | Canonical physical effect | Independent verification and recovery |
|---|---|---|---|
| `effort` | Supported, explicit synthetic BK6/BK3 only | Bounded one-tick rider power/workload increase; group speed responds only through the existing canonical group-mean power calculation and all existing terrain, weather, traction and speed caps. | Eligibility, per-slice workload, terminal reserve and replay are independently checked; pending/applied state survives checkpoint v2. |
| `attack` | Supported as an effort attempt, not a forced attack result | Same paid effort effect; no direct split, position or group assignment. | Same independent physical checks; transcript records the actual result, including no guaranteed breakaway. |
| `chase` | Supported only for current physically forward target | Actor contributes paid effort to the existing group trajectory; no guaranteed catch or pursuit speed exemption. | Target eligibility and physical result are independently reconstructed; pending/applied state is checkpointed. |
| `follow` | Supported only when the target rider is in the current forward target group | Actor makes a paid effort to follow; joining remains a natural contact result. | Target/group eligibility, movement and energy are audited; pending/applied state is checkpointed. |
| `support` | Supported for another active same-team rider in the actor's current group | Actor contributes paid effort through shared group power. No free energy, direct shelter, or equipment benefit is granted to the target. | Same independent movement/workload checks; pending/applied state is checkpointed. |
| `join_breakaway` | Unsupported | No forced group joining model. | Rejected by the BL3 command contract. |
| `protect` | Unsupported | No leader-protection/position-shelter command model. | Rejected; existing passive echelon mechanics remain engine-derived. |
| `hold_position` | Unsupported | No direct position control is admitted. | Rejected; positions remain physical outputs. |
| `leadout` | Unsupported | No lead-out sequencing or rider-targeted shelter model is admitted. | Rejected. |
| `sprint` | Unsupported | No sprint-zone acceleration or finish-power model is admitted. | Rejected; no direct finish rank effect. |
| legacy `follow_team_plan` / pre-race plan status | Unsupported as a live BL3 command | No live translation from legacy plan statuses is inferred. | Rejected or absent from the BL3 request schema. |

All admitted commands use the synthetic frozen owner/team/rider map. The model multiplier is a configurable synthetic balancing parameter, not inherited or physiologically calibrated. One rider cannot receive two commands in a tick. The local bounded decision journal retains accepted/rejected/applied outcomes through checkpoint restoration. Rejections do not enter physical receipts. A session with no tactical authority rejects tactical calls as disabled and does not create a tactical checkpoint journal. The journal caps at 8,192 records. These boundaries are explicit; production identity, hosted durability, real multiplayer and official result authority are not implemented.

### Full-distance incremental/checkpoint performance sample

On the existing synthetic 100-rider/100-km fixture (522 ticks, checkpoint at tick 260), command-free checkpoint/resume matched the complete baseline receipt exactly. Command-driven BK6/BK3 execution accepted one effort at tick 260, checkpointed it pending, restored it, applied it once, and passed full independent audit and mandatory replay; separate deterministic replay matched exactly. Results: command-free incremental/checkpoint total 7,305.0 ms, checkpoint creation 1,508.7 ms, restore 1,222.8 ms, suffix/finalize 4,073.5 ms, checkpoint 35,989,970 bytes. Command-driven total 7,403.5 ms, checkpoint 1,257.9 ms, restore 1,607.0 ms, suffix/finalize 3,814.1 ms, checkpoint 35,991,183 bytes, audit+mandatory replay 20,501.7 ms, standalone replay 4,064.0 ms. The combined-process sampled peak RSS was 1,298 MiB; this process retained multiple 100-km receipts and checkpoint data, so it is not an isolated per-run peak measurement. The test is an offline performance sample, not a production latency guarantee.

Final acceptance review reran the inherited **37/37** offline regression matrix, all BL3 suites, the additional BK1-BK6 / BL1 / BL2 / 043N controls, exact legacy hashes, build, translations and exact-base TypeScript comparison. Detailed output and limitations are in `TEST_REPORT.md`. No full Grand Tour was rerun. BL3 remains isolated pending the authorized PR/merge completion; no deployment is in scope.

## Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl3-review
if not exist .bl3-build mkdir .bl3-build
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6IncrementalSessionAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3a.mjs
node .bl3-build\bl3a.mjs --offline-only
```

BL3B checkpoint acceptance (after BL3A command above):

```cmd
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6CheckpointAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3b-checkpoint.mjs
node .bl3-build\bl3b-checkpoint.mjs --offline-only
```

BL3C.1 command-contract acceptance:

```cmd
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6TacticalCommandContractAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3c1-contract.mjs
node .bl3-build\bl3c1-contract.mjs --offline-only
```
