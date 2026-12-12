# 043BL.2 — Offline race preparation and lifecycle integration

Status: local offline implementation complete; isolated review branch pending owner-native review. This is a bounded U5.07 dependency slice, not a U5.07 or master-plan PASS.

- Branch: `review/043bl2-race-preparation-lifecycle`
- Exact base / `origin/main`: `fbe22b9b96facf59e66e7bf2015eb06ba2d5a942`
- Owner acceptance remains `338/338`; formal checklist remains `49/60`.
- No hosted database, network service, production race, official result, deployment or write path was used.

## Source and contract map

| Concern | Existing source and evidence | BL2 treatment | Boundary / unknown |
|---|---|---|---|
| Canonical stage shape | `src/race-engine/domain/StageInput.ts`, `src/race-engine/integration/createStageInputFromSourceRows.ts`, `src/race-engine/validation/validateStageInput.ts` | The single `evidence.stage` object is validated as the canonical road StageInput. Packet identity, team entries, selections and readiness are bound to that object. Frozen 043N conditions are overlaid once; a second caller-supplied StageInput is not accepted. | Route, attributes and profile in this fixture are synthetic, not a database extraction. Other stage formats and non-neutral team orders are refused. |
| Accepted entries and roster | 021 startlist review and accepted synthetic entry/read model; `database/reconstruction/overview/021_STARTLIST_ENGINE_REVIEW.md` | Exactly two or more StageInput teams, one distinct accepted entry per team, unique selected riders/slots, same-team membership, one captain per team, and complete frozen selection/readiness coverage. | The fixture packet is source-shaped synthetic input. No current hosted rows were read. Accepted-entry status and owner IDs are not independently authenticated against a live authority. |
| Scheduled admission | `database/reconstruction/worker/027_CALENDAR_JOB_REVIEW.md`, 028 execution review | A versioned schedule supplies an explicit synthetic date and monotonic due second. Preparation revision must equal the schedule revision; it must be locked before due time. | Actual production clock speed, calendar lock deadline, and deployed status-transition rules are unknown and intentionally not inferred. |
| Preparation/readiness | Pinned readiness source described by `043N_FROZEN_READINESS_REVIEW.md`; `scripts/uranius-frozen-readiness-review.mjs` | `buildFrozenReadinessReview` verifies the digest, race/stage/run/date, accepted/selected rows, condition, availability and exact team mapping. All selected riders must be eligible. Only neutral preparation modifiers are admitted. | Singleton admission is refused because the accepted source-shaped 043N builder requires at least two rows. This does not remove BK6's separate singleton engine support. |
| Equipment, supplies and incidents | BK4/BK6 contracts in `src/race-engine/simulation/combinedSurfacePhysicalStage.ts` | The test uses complete BK4 synthetic equipment rows with zero performance percentage and 100% component condition, explicit per-rider supply multipliers, and one controlled incident card. The normal BK6 validator and audit check these fields. | No stock ownership, purchasing, costs, dynamic wear, non-neutral preparation benefit, or original resource durability is established by this packet. BK4 incident behavior remains the accepted frozen-card behavior. |
| Run identity and claims | 025–028 queue/worker source reviews and BK6/BL1 identity contracts | A separate lifecycle envelope binds a unique run UUID, frozen packet SHA-256, source-readiness digest, entry digest, explicit synthetic worker UUID, claim UUID, BK6 receipt hash and BL1 projection digest. Wrong worker, early, duplicate, stale and conflicting requests fail closed. | BK6 input has no official run ID; BL1's `identity.runId` remains `null`. The run ID exists only in this offline envelope. Local memory does not provide durable atomic claims or cross-process idempotency. |
| Physical calculation and private replay | `runCombinedFullScalePhysicalStage`, `auditCombinedFullScaleReceipt`, and `openOfflineRaceReplaySession` | Generate once from the derived frozen input. BL1 session admission independently audits the receipt and performs mandatory deterministic replay once. Repeated private samples use the immutable verified projection without further physical simulations. | Output remains physical-only and private to this local harness; no public route, archive write, sporting result, OTL, GC, accounting or official result is produced. |
| Completion/retry | In-memory lifecycle in `offlineRacePreparationLifecycle.ts` | Internal sequence is ready → claimed → calculated → independently audited/replayed → privately completed. Failure clears claim/result and returns to the same frozen input. Exact retry after completion returns a defensive copy of the committed private outcome. A test-only one-shot post-calculation failure cannot bypass audit/replay. | No checkpoint restore, mutation of a claimed race, durable recovery, DB transaction, worker lease or official publication guarantee is claimed. |

## Implemented files

- `src/race-engine/integration/offlineRacePreparationLifecycle.ts` — strict versioned preparation packet, readiness binding, synthetic schedule/clock and worker claim, private calculation, audit/replay, retry and completion audit.
- `src/race-engine/integration/offlineRaceIntegrationBridge.ts` — adds read-only `projectionDigest` and `durationSeconds` to the verified replay-session handle. These values come from the session's own audit and are not accepted as a cache bypass.
- `tests/uraniusOfflineRacePreparationLifecycleAcceptance.ts` — four focused offline acceptance groups.
- `TEST_REPORT.md`, `BLOCKERS.md`, `MASTER_CHECKLIST.md` — scoped evidence and limitations.

## Acceptance evidence

The focused BL2 suite passed 4/4 groups on Node 24.23.0. Its 24-rider BK4 fixture completed 24/24 and included audited incident onset and repair completion, frozen neutral equipment, dynamic weather, wet cobbles, physical classification, and a private BL1 replay projection. A direct run on the identical derived evidence exactly matched the lifecycle receipt. Generation and mandatory audit/replay runner invocation counts were each one; repeated position samples added zero simulations. A controlled calculation failure published nothing; the same locked input succeeded after a fresh claim. Duplicate local execution returned the same completed outcome.

Group A rejected wrong/cross-team selection, incomplete readiness, invalid owner identity, unlocked/stale revision, identity mismatch, non-neutral orders and preparation modifiers, singleton source packet, withdrawn entry and inconsistent accepted selections. Group B rejected early, wrong-worker, duplicate and expired claims and verified post-lock mutation isolation and retry. Group D rejected rehashed race/stage/run identity, frozen input, selected roster, equipment, readiness, entry, projection, authority and receipt forgeries and refused an actual controlled-contact envelope at the ordinary BL1 boundary.

Relevant adjacent offline regressions passed:

- BL1 bridge: 4/4.
- BK6 full-scale: all offline acceptance groups passed, including controlled topology/cap, audit/replay and negative receipt checks.
- BK3 crosswind/echelon: 4/4.
- BK4 incident/equipment: 4/4.
- 043N frozen readiness: 6/6, including the actual ten-rider legacy engine stage.
- Historical BK2/BK3/BK4 receipt hashes: 3/3 exact (`72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`).
- Application production build and translation validation: exit 0; 8 languages, 2 strict namespaces, 8 Premium files. Only the existing stale Browserslist data notice appeared.
- Scoped exact-base TypeScript 5.9.3 comparison: 161 diagnostic lines on each side before final annotation correction; final current/base each 114 diagnostics, both exit 2, normalized message multiset difference 0, touched BL2 files 0 diagnostics. This is scoped parity, not a clean repository TypeScript build.
- Whitespace check passed; committed-tree check is to be recorded after commit.

The BL1, BK6, BK3, BK4 and historical hash bundles were executed from the same local worktree. The 043N harness created and removed its temporary local bundle. No full-distance stage or Grand Tour was rerun.

## Remaining limitations

This verifies an offline source-shaped first-stage lane only. Original deployed schedule/clock and preparation-lock semantics remain unknown. Synthetic ownership and readiness are digest-bound but not live-authenticated. All selected riders must be fit and the source builder's minimum roster is two. Preparation modifiers must be neutral; no manager tactics or non-neutral equipment/supply benefits are admitted. Team entries are limited to the exact selected stage teams. No DNS/withdrawal lifecycle, sporting/OTL/GC result, resource purchase, race persistence, durable retry, commands, resumable state, multiplayer, public replay or official execution is implemented. Full-distance/Grand Tour results remain the owner-verified prior baseline and were not repeated.

Next safe dependency: reconcile the actual server-owned schedule/entry/preparation evidence contract and complete resumable physical state before any live lifecycle or result publication is proposed. Do not treat this branch as hosted-ready or as U5.07 complete.

## Windows CMD reproduction

From the isolated BL2 worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl1-review\.uranius-043bl2-review
if not exist .bl2-build mkdir .bl2-build
call ..\node_modules\.bin\esbuild.cmd tests\uraniusOfflineRacePreparationLifecycleAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl2-build\bl2.mjs
node .bl2-build\bl2.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusOfflineRaceIntegrationBridgeAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl2-build\bl1.mjs
node .bl2-build\bl1.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl2-build\bk6.mjs
node .bl2-build\bk6.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl2-build\bk3.mjs
node .bl2-build\bk3.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl2-build\bk4.mjs
node .bl2-build\bk4.mjs --offline-only
node tests\uraniusFrozenReadinessAcceptance.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl2-build\legacy.mjs
node .bl2-build\legacy.mjs
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

The scoped TypeScript comparison used TypeScript 5.9.3 at `C:\Users\Aleks\AppData\Roaming\npm\node_modules\typescript\bin\tsc`, `--noEmit --incremental false --pretty false --noErrorTruncation`, and a temporary files-only project config containing the two BL2 acceptance files plus both integration modules. The exact-base worktree was `fbe22b9b96facf59e66e7bf2015eb06ba2d5a942`; the same two newly added BL2 files and updated BL1 bridge file were copied into that temporary base solely to compare an identical dependency closure. Temporary comparison artifacts were not retained.
