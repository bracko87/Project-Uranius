# 043BL.1 offline integration plan (bounded U5.07 dependency)

## Scope and contract map

This is a local, in-memory bridge only. It consumes an ordinary versioned BK6 full-scale receipt and emits a separately versioned completed timeline and provisional physical classification. It does not update the 60-task checklist or make U5.07, U5.02, a deployment, or a race-result task pass.

| Contract / call site | Existing source | Relevant constraint | Bridge treatment |
|---|---|---|---|
| Frozen race identity and input | `src/race-engine/contracts/StageInput.ts` | Provides `raceId`, `stageId`, `seed`, stage metadata, roster and course. No execution `runId` exists. | Copy race/stage/seed; set `runId: null` explicitly. |
| Versioned public race contracts | `src/race-engine/contracts/versionedRaceContracts.ts:17-27,30-37,64-80` | v1 race input requires at least 2 riders; result statuses are finished/DNF/DNS; checkpoint carries only tick/version/digest and is not complete resumable state. | No translation of BK6 fields into these schemas. Singleton BK6 remains supported only in this offline schema. |
| Legacy simulation output | `src/race-engine/domain/SimulationOutput.ts:1-23` | Frozen `race_engine_ts_v1` / `deterministic_road_race_v1` literals and legacy snapshots/final rider state. | No BK6 cast or relabeling. A legacy two-rider control continues to pass the legacy converter and validator. |
| BK6 evidence and receipt | `src/race-engine/simulation/combinedSurfacePhysicalStage.ts:377-394` | Frozen evidence identity, BK3/BK4 selector, compact V2 receipt, full tick rows, physical classification, energy and authority flags. | Exact root receipt keys checked; input and receipt are passed to the existing full independent auditor before derivation. Controlled acceptance envelopes are not admitted. |
| BK6 generation / audit | `combinedSurfacePhysicalStage.ts:1383-1398,3077-3105` | Canonical runner; independent BK2/BK3 or BK4 auditing and mandatory deterministic replay. | Bridge admission audits/reconstructs once. A verified private replay session samples the defensively copied projection without another source audit or simulation. Stateless reconstruction still audits when explicitly requested. |
| Existing replay conversion | `src/race-replay/createReplayStageModelFromSimulationOutput.ts:705-735` | Accepts only `StageInput + SimulationOutput`, and maps established generic replay groups/events. | Kept unchanged and reserved for legacy output. |
| Existing generic replay validation | `src/race-replay/replayTypes.ts:31-135,233-280`; `src/race-replay/validateReplayStageModel.ts:777-800` | Requires generic group/type/labels, rider lifecycle, previous/leader gaps and legacy frame state. BK6 does not provide several of these facts authoritatively. | A separate `043BL1_piecewise_completed_timeline_v1` stores actual trajectory slices and events, with no fabricated gaps, DNF/OTL, fatigue, stamina, or group type. |
| Private completed archive / preview | `database/reconstruction/overview/022_COMPLETED_RACE_ARCHIVE_REVIEW.md`; `database/reconstruction/overview/024_PARTICIPANT_REPLAY_PREVIEW.md` | Existing private hosted archive and preview are for a narrow `existing_v1` synthetic run; this work has no hosted access or archive write. | Bridge remains memory-only. No SQL, route, auth, worker or client hook. |
| BK5 sporting projection | `scripts/uranius-sporting-classification-review.ts:1-25,42-59` | Consumes other accepted physical finish receipts and applies explicitly frozen sporting policy; does not establish a BK6 sporting adapter. | Physical ranks/times/terminal energy remain separately labelled provisional; no OTL, GC, points, prizes or settlement. |

`INTEGRATION_PLAN.md` was absent at the task base. This scoped file records only this dependency slice and its direct follow-up; it does not claim that a general integration plan or complete game integration exists.

## 043BL.1 bridge

Implementation: `src/race-engine/integration/offlineRaceIntegrationBridge.ts`.

- Schema versions are `043BL1_offline_race_integration_bridge_v1` and `043BL1_piecewise_completed_timeline_v1`.
- Admission requires exact BK6 evidence mode, BK3 or BK4 physical mode, a recognized optional BK3 sequential selector, the canonical compact receipt version, an exact receipt root shape and a successful `auditCombinedFullScaleReceipt` call. BK6 receipts bind to their own frozen evidence; a changed race/stage identity fails that audit. No caller-supplied digest is accepted.
- Existing `evidenceSha256`/`hash` properties are copied as the canonical values produced by the pre-existing receipt contract; `projectionDigest` is also canonical FNV-1a 64-bit. These names and values are integrity/replay identifiers, not claims of cryptographic SHA-256. A stored projection is never trusted: read reconstruction re-audits the physical source and compares the rebuilt exact structure and digest.
- Trajectories are exact finalized slice intervals, each with its source tick/group/slice reference, group/rider membership, time/distance endpoints, speed and stationary marker. Slices are not joined across topology changes. Boundary semantics are half-open: at a transition instant, the new interval is active; a finish instant has no active group. `sampleOfflineRaceIntegrationBridge` derives positions only within a source slice.
- Rider coverage must be continuous from zero to the physical finish timestamp. Group identities cannot reappear after consumption; roster changes require an independently present split or BK4 incident-onset boundary. Contacts require terminal source trajectories, exact membership union and a matching new merged trajectory, including sequentially created identities where supported by audited receipts.
- Events are copied from physical split/contact/incident evidence and classification finish witnesses. Classification rows are exactly `riderId`, physical rank, physical finish seconds and terminal energy from the receipt.
- Authority fields are all false: official, hosted write, publication, sporting, accounting, live commands, authoritative-source verification and final-classification verification.

## Limits and next dependency

This is a completed replay projection, not resumable simulation state. It has no command sequence/effective-tick state, no checkpoint restore, no live/private future projection policy, no source `runId`, no official/sporting result, and no integration with the existing hosted archive. The existing generic replay validator is intentionally not invoked for BK6 because its required `ReplayStageModel` fields would force unsupported semantics. It remains unchanged and is exercised against an actual legacy engine output. No BK6 receipt hash or existing default behavior is changed.

Natural same-tick mass-start disjoint and sequential contacts remain unproven as recorded in BK6 review evidence. BK4 chained incidents remain fail-closed. U5.02 remains blocked, formal checklist remains 49/60, and owner acceptance baseline remains 334/334.
