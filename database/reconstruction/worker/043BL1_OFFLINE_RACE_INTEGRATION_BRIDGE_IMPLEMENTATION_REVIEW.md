# 043BL.1 — Offline Race Integration Bridge

## Review status

Owner-approved conditional BL1 acceptance (2026-12-12): PR #17 merged final owner-native head `dd64ceda6f798edd8f3c1a952305fd0c026298ee` at `704b3ecf0944cad4910df16deeeb9e407eff1a79`. Native ledger `e85e8cb627c17a5e67e2330735910862891f594a`: 338/338 distinct accepted groups (334 prior + four BL1, no reruns counted). Final native BL1 4/4, focused BK6, historical hashes 3/3 exact, build/translation and whitespace passed. Verified immutable session: 100 repeated samples with no additional physical simulations; no full-distance sampling latency/memory benchmark. Simultaneous same-source split/onset candidate rejected by existing BK4 auditor, not admitted or passed. Scoped TypeScript comparison reports 114 inherited diagnostics each side, zero normalized differences/touched-file errors; not a clean/full repository check. Offline completed projection only; runId null; no live privacy, checkpoints, commands, official or sporting/accounting authority. Prior BK6 limitations unchanged. U5.07 dependency only, not task PASS; master checklist 49/60. No hosted or official activation. This supersedes earlier pending-review acceptance counts below, not historical evidence.

- Branch: `review/043bl1-offline-race-integration-bridge`
- Base: `e04bcb29f5cebddc997d5c6b27fa6374fce1cf80`
- Scope: offline versioned bridge from ordinary audited BK6 evidence/receipts into a completed private timeline and provisional physical classification.
- No changes to the physical engine, legacy replay contracts, hosted systems, public routes, workers, or official result paths.
- Master checklist remains **49/60**. Owner acceptance is **338/338** after four BL1 groups; this bounded dependency is not a master-plan PASS.

## Contract map and implementation

Frozen race identity (`raceId`, `stageId`, `seed`) comes from `StageInput` (`src/race-engine/domain/StageInput.ts`). BK6 runner/evidence/receipt types and the ordinary source audit are in `src/race-engine/simulation/combinedSurfacePhysicalStage.ts`. The bridge calls `auditCombinedFullScaleReceipt` before projecting anything, retaining its independent audit and mandatory deterministic replay.

The legacy `SimulationOutput` and generic `ReplayStageModel` (`src/race-engine/domain/SimulationOutput.ts`, `src/race-replay/replayTypes.ts`, `createReplayStageModelFromSimulationOutput.ts`, `validateReplayStageModel.ts`) cannot faithfully encode BK6 receipts: they constrain engine/mode literals, assume the legacy minimum roster, and require lifecycle/group-state fields absent from ordinary BK6 evidence. A separate versioned BK6 timeline is used; the legacy adapter and validator remain unchanged and are exercised as a compatibility control.

No `INTEGRATION_PLAN.md` existed at the selected base. `043BL1_OFFLINE_INTEGRATION_PLAN.md` records only the scoped dependency plan rather than inventing a broad plan.

The bridge admits ordinary synthetic BK6 mass-start evidence in BK3/BK4 mode with the exact receipt version. It rejects controlled acceptance envelopes, unknown selectors/root receipt fields, source identity or roster mismatch, invalid group lifecycle and inconsistent classifications. Reconstruction re-audits and recomputes the projection digest; no trusted mutable cache or caller-provided digest is accepted.

Timeline segments reference finalized source tick/group/slice rows and contain actual members, seconds/km endpoints, speed and stationary status. Adjacent floating-point slice endpoints are clustered within `1e-8` seconds; a unique semantic event/finish timestamp wins, otherwise the most frequently represented exact source timestamp wins (ties choose the earlier value). Distinct semantic timestamps colliding inside that tolerance fail closed. Sampling then uses exact half-open comparisons: the interval ending at the boundary is excluded, the interval starting there is included, and classification finish time removes a rider at that exact instant. Position interpolation is clamped to the original slice duration; it never smooths across a group transition. Source event tie order is stable by tick, then the receipt's separate arrays (splits, contacts, incident lifecycle events), then classification-order finishes. Event payloads are defensively copied. Consumed IDs are checked chronologically. Finish rows preserve source rider ID, rank, finish seconds and terminal energy.

`openOfflineRaceReplaySession` audits/reconstructs once at admission and closes over a private frozen defensive copy. Its repeated `sample` calls use precomputed spans and do not accept caller cache tokens or references to the original receipt. Existing simulation diagnostics were sampled immediately after admission and after 100 repeated reads; the physical simulation invocation count remained unchanged after admission.

Authority is fixed false for official, hosted-write, publication, sporting, accounting, command, source-verification and final-classification authority. `runId` is null because BK6 evidence supplies no run identity. No OTL, DNF/DNS, checkpoint, stamina/fatigue frame, gap, command state or future outcome is fabricated.

## Acceptance evidence

Four groups in `tests/uraniusOfflineRaceIntegrationBridgeAcceptance.ts` passed, including immediately-before/exactly-at/immediately-after IEEE-754 timestamps for every split/contact, each incident lifecycle event, and a fractional finish; each triplet checked unique rider membership, expected unfinished-rider conservation and positional continuity. Exact contact time selects the merged identity; a rider is absent at exact finish time. Repeated session sampling leaves simulation diagnostics unchanged, and mutating source/projected event objects cannot mutate the session or audited source.

1. Admission/source binding, singleton finish, strict authority, unsupported mode/selector rejection, and unchanged legacy replay conversion/validation.
2. Ordinary 24-rider BK3 mass-start split/contact timeline and boundary sampling: 24/24 classified, 3 splits, 1 contact.
3. Ordinary BK4 repair/helper and fractional physical finish projection: four incident lifecycle events retained.
4. Deterministic reconstruction and rehashed projection/receipt adversaries covering missing/duplicate/stale groups, forged timing/position/classification, malformed or omitted contact, identity, authority, unknown root fields and controlled envelope refusal.

The ordinary BK4 fixture has a split at 300 seconds and an incident onset at 30 seconds; they do not overlap. A targeted valid synthetic input aligned incident onset to the actual 300-second split boundary. Its generated receipt is rejected by the existing independent BK4 audit with `incident onset must split the independently reconstructed common-start group`; it is not an audited ordinary receipt. Thus the bridge's ordered combined-transition reconciliation is implemented fail-closed, but a post-split incident onset cannot be accepted or exercised as an admitted receipt until the engine's existing incident admission contract supports it. No engine/audit rules were changed.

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
