# 043BL.3 — Resumable Race State and Tactical Commands

## Disposition

**BLOCKED before implementation (2026-12-12).** This review branch is based on the verified BL2 merge commit `47fa31e90c1fca6d69f81d34dd43646d52f3c761`. No BL3 implementation, acceptance test claim, hosted operation, migration, official publication, or production change is included.

## Source review

| Contract | Existing implementation | BL3 gap |
|---|---|---|
| BK6 race execution | `src/race-engine/simulation/combinedSurfacePhysicalStage.ts`: `runCombinedGroupPursuitCore` owns physical group/tick state through a full race; `runCombinedFullScalePhysicalStage` validates a full `CombinedFullScaleEvidence` packet and returns a completed receipt. Its accepted input requires `StageInput.orders` to be empty. | No tick-boundary state export, checkpoint encoding, restore, or continuation API. |
| Existing checkpoint/commands | `src/race-engine/hybrid/simulationCheckpoint.ts`, `raceContinuation.ts`, `raceAuthority.ts`, and `orderRaceCommand.ts` checkpoint and advance legacy `SimulationState` using `simulateMultiGroupTick`. | State omits BK6 physical groups, per-rider workload and energy chronology, weather/surface/echelon/exposure, incidents, equipment evidence, and receipt state. |
| BL1 replay bridge | `src/race-engine/integration/offlineRaceIntegrationBridge.ts` accepts a complete ordinary BK6 receipt and performs full receipt admission, audit, replay, and timeline projection. It uses `runId: null` and `liveCommandsAllowed: false`. | It is a completed replay projection, not a mutable or resumable simulation session. |
| BL2 lifecycle | `src/race-engine/integration/offlineRacePreparationLifecycle.ts` freezes source-shaped synthetic preparation evidence, invokes the full-stage BK6 runner, then admits the completed receipt through BL1. | It does not expose a mid-race state or command boundary. |

## Why implementation stopped

Restoring the existing legacy `SimulationState` checkpoint during a BK6 race would switch engines and cannot preserve uninterrupted/resumed equivalence. Applying a command to the completed BL1 projection would not recalculate future physical movement. Wrapping either path in a new checkpoint would falsely represent tactical execution and would fail the requirements to reuse BK6, preserve its audit/replay, and apply commands only to future development.

No parallel simulator, trusted audit bypass, altered physics, unsupported command behavior, or fabricated state was added.

## Smallest safe prerequisite

Create an internal BK6 tick-session contract that:

1. Captures every authoritative BK6 runtime field, deterministic random state, and the next unprocessed tick at a canonical boundary.
2. Restores and advances the same BK6 core without rerunning completed segments.
3. Accepts validated ordered commands only at that boundary, using explicitly supported BK6 physical effects.
4. Extends independent BK6 receipt audit/replay and BL1 projection to bind the frozen original input, checkpoint chain, and command log.
5. Proves uninterrupted versus resumed equivalence and exact no-command compatibility before BL3 acceptance tests are claimed.

This is a material engine integration prerequisite. Until implemented, BL3 remains blocked.

## Verification record

Phase A BL2 was independently verified and PR #18 merged to main at `47fa31e90c1fca6d69f81d34dd43646d52f3c761`. The scoped checks and exact outcomes are in `TEST_REPORT.md`. BL3-specific acceptance tests, build, and TypeScript checks were not run because no BL3 code was eligible for testing after the source contract gate failed. No full-project TypeScript-clean claim is made. Owner acceptance remains `338/338`; formal checklist remains `49/60`.

## Windows CMD source audit

From this worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl3-review
git status -sb
git rev-parse HEAD
rg -n "orders\.length|runCombinedGroupPursuitCore|runCombinedFullScalePhysicalStage|simulateMultiGroupTick|liveCommandsAllowed|runId" src\race-engine\simulation\combinedSurfacePhysicalStage.ts src\race-engine\hybrid\simulationCheckpoint.ts src\race-engine\hybrid\raceContinuation.ts src\race-engine\hybrid\raceAuthority.ts src\race-engine\integration\offlineRaceIntegrationBridge.ts src\race-engine\integration\offlineRacePreparationLifecycle.ts
```
