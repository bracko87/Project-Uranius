# 043BL.1 — Offline Race Integration Bridge

## Review status

- Branch: `review/043bl1-offline-race-integration-bridge`
- Base: `e04bcb29f5cebddc997d5c6b27fa6374fce1cf80`
- Scope: offline versioned bridge from ordinary audited BK6 evidence/receipts into a completed private timeline and provisional physical classification.
- No changes to the physical engine, legacy replay contracts, hosted systems, public routes, workers, or official result paths.
- Master checklist remains **49/60**. Owner acceptance remains **334/334**; this bounded task adds no owner-accepted groups and is not a master-plan PASS.

## Contract map and implementation

Frozen race identity (`raceId`, `stageId`, `seed`) comes from `StageInput` (`src/race-engine/contracts/StageInput.ts`). BK6 runner/evidence/receipt types and the ordinary source audit are in `src/race-engine/simulation/combinedSurfacePhysicalStage.ts`. The bridge calls `auditCombinedFullScaleReceipt` before projecting anything, retaining its independent audit and mandatory deterministic replay.

The legacy `SimulationOutput` and generic `ReplayStageModel` (`src/race-engine/domain/SimulationOutput.ts`, `src/race-replay/replayTypes.ts`, `createReplayStageModelFromSimulationOutput.ts`, `validateReplayStageModel.ts`) cannot faithfully encode BK6 receipts: they constrain engine/mode literals, assume the legacy minimum roster, and require lifecycle/group-state fields absent from ordinary BK6 evidence. A separate versioned BK6 timeline is used; the legacy adapter and validator remain unchanged and are exercised as a compatibility control.

No `INTEGRATION_PLAN.md` existed at the selected base. `043BL1_OFFLINE_INTEGRATION_PLAN.md` records only the scoped dependency plan rather than inventing a broad plan.

The bridge admits ordinary synthetic BK6 mass-start evidence in BK3/BK4 mode with the exact receipt version. It rejects controlled acceptance envelopes, unknown selectors/root receipt fields, source identity or roster mismatch, invalid group lifecycle and inconsistent classifications. Reconstruction re-audits and recomputes the projection digest; no trusted mutable cache or caller-provided digest is accepted.

Timeline segments reference finalized source tick/group/slice rows and contain actual members, seconds/km endpoints, speed and stationary status. Sampling selects the authoritative half-open segment after a boundary and interpolates only within that slice, never across group transitions. Split/contact/incident/finish events derive from receipt evidence. Consumed IDs are checked chronologically. Finish rows preserve source rider ID, rank, finish seconds and terminal energy.

Authority is fixed false for official, hosted-write, publication, sporting, accounting, command, source-verification and final-classification authority. `runId` is null because BK6 evidence supplies no run identity. No OTL, DNF/DNS, checkpoint, stamina/fatigue frame, gap, command state or future outcome is fabricated.

## Acceptance evidence

Four groups in `tests/uraniusOfflineRaceIntegrationBridgeAcceptance.ts` passed:

1. Admission/source binding, singleton finish, strict authority, unsupported mode/selector rejection, and unchanged legacy replay conversion/validation.
2. Ordinary 24-rider BK3 mass-start split/contact timeline and boundary sampling: 24/24 classified, 3 splits, 1 contact.
3. Ordinary BK4 repair/helper and fractional physical finish projection: four incident lifecycle events retained.
4. Deterministic reconstruction and rehashed projection/receipt adversaries covering missing/duplicate/stale groups, forged timing/position/classification, malformed or omitted contact, identity, authority, unknown root fields and controlled envelope refusal.

Regression controls passed: BK6 offline acceptance; BK3 crosswind/echelon 4/4; BK4 incident/equipment 4/4; historical BK2/BK3/BK4 hashes 3/3 exact: `72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`. Full-distance benchmarks and Grand Tour were not rerun.

`npm.cmd run build` exited 0; translation audit passed (8 languages, 2 strict namespaces, 8 Premium source files). Only a non-blocking Browserslist data-age notice was emitted.

TypeScript 5.9.3 exact-base scoped comparison used identical flags/dependencies, with the two new files copied into a temporary detached base worktree. Both dependency-closure runs emitted 114 diagnostics and exit code 2; normalized full diagnostic multisets differed by 0, and the two changed TS files had 0 diagnostics. These are inherited repository diagnostics; TypeScript is not clean.

## Remaining limitations

- This is a private in-memory completed physical replay projection, not a route/client hookup or resumable authoritative race state.
- Run identity is unavailable (`runId: null`). Elapsed-only client integration, durable checkpoints, command lifecycle, live revision replacement and API privacy enforcement require follow-up work.
- Physical classification is not sporting classification, OTL, GC, accounting or official results.
- No rider states are invented between available physical slices; no generic legacy replay relabeling occurs.
- Natural mass-start same-tick multiple contacts remain unproven under conditional BK6 acceptance; BK4 sequential incident chains remain fail-closed.
- U5.02 remains blocked. No hosted activation/deployment is part of this work.

Final native CMD reproduction commands are included in the task report. Bundles are emitted into ignored `.bl1-build`; no external service is required.
