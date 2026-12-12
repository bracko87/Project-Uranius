# 043BL4A — Authoritative race execution implementation review

Status: implemented and focused offline acceptance passed. Branch: `review/043bl4-multiplayer-live-race-interface`; base: BL3 merge `f78f2546a88c91f29d21d22024b102d2ab1803cc`.

## Architecture

`authoritativeOfflineRaceSession.ts` wraps the existing `createCombinedFullScalePhysicsSession` and `restoreCombinedFullScalePhysicsSession`; it does not calculate physical movement. A local registry rejects duplicate `(race, stage, run)` identities within one registry instance. A run is admitted only from explicit synthetic ordinary BK6 road-race evidence with a bounded 1–200 rider roster, valid stage/team identities, neutral legacy orders, synthetic ownership map, and bounded BL3 effort model.

Lifecycle is `scheduled → running → interrupted → running → completed`. Workers must be in the frozen local allow-list. A due-time gate, one current lease, monotonically increasing fencing token, lease ID, optimistic `stateVersion`, and race/stage/run binding guard every mutation. Tick progression is one canonical BK6 tick at a time (bounded to 16 per API call), producing monotonic server state versions. A checkpoint is taken explicitly or at interruption. A takeover resumes from that latest checkpoint and invalidates the prior fencing token. Completion stores no result until `auditCombinedFullScaleReceipt` succeeds; this invokes independent receipt verification and mandatory deterministic replay.

The coordinator never exposes a receipt before audited completion. Authority flags are always false for hosted writes, official status, and distributed durability. Synthetic ownership is not authentication.

## Acceptance evidence

`tests/uraniusBL4AuthoritativeExecutionAcceptance.ts` verified scheduled admission, worker allow-list, duplicate run rejection, concurrent claim rejection, stale version rejection, explicit checkpoint at tick 2, subsequent interruption at tick 3, expired owner recovery to the checkpoint under a higher fencing token, stale-owner mutation rejection, final classification, exact equality with uninterrupted ordinary BK6 output, and independent full receipt audit/replay. It also checked command race-identity binding. Native focused result: `PASS BL4A local authoritative execution: 1 classified; ticks=4; checkpoint=2; stale worker fenced at epoch 1->2; audit+mandatory replay passed`.

The test uses one rider/one team and a 1 km synthetic stage. The canonical BK6 engine and ordinary receipt are used. Build/translation and broader cross-package tests are pending in the BL4 final matrix; no TypeScript-clean claim is made.

## Limits

This lease/registry is process-local and single-thread event-loop serialized. It does not provide database transactions, cross-process uniqueness, distributed fencing, durable lease expiry, an external scheduler, crash-proof checkpoint storage, or multi-host guarantees. Expiry recovery can only resume the last explicitly stored checkpoint; newer uncheckpointed ticks are discarded by design. BL4B must bind manager commands to the session’s frozen owner map, while clients remain observers of server-generated state.

## Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl4-review
if not exist .bl4-build mkdir .bl4-build
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBL4AuthoritativeExecutionAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl4-build\bl4a.mjs
node .bl4-build\bl4a.mjs
```
