# 043BL.4D - Multiplayer recovery and integration acceptance review

Status: focused local end-to-end acceptance passed. Branch: `review/043bl4-multiplayer-live-race-interface`; base: BL3 merge `f78f2546a88c91f29d21d22024b102d2ab1803cc`.

## Verified execution

`uraniusBL4MultiplayerRecoveryAcceptance.ts` runs two synthetic managers against one process-local BL4A owner and BL4B hub. Both teams submit at the same tick boundary. Manager B disconnects, reconnects to receive missed ordered events, queues a later command, then disconnects while that command is pending. The owner checkpoints/interruption occurs before execution. The lease expires, a second allow-listed worker claims with a higher fencing token, and the canonical BK6 session restores from the checkpoint. The old worker lease is rejected. The pending hub command is applied once; a post-restoration command also applies. Duplicate command submission returns the original acknowledgement. A bounded journal overflow makes the returning manager receive a full current snapshot.

Manager A consumes ordered deltas to completion; Manager B recovers the latest snapshot. Both view the same terminal state. The resulting two-rider ordinary BK6 receipt passes independent audit and mandatory deterministic replay. A second uninterrupted authoritative run receives the same command sequence and produces byte-equivalent canonical receipt content. The acceptance printed: `PASS BL4D local multiplayer recovery: ticks=4; commands=6; worker fencing, pending-command recovery, bounded-journal snapshot, two-client convergence and deterministic receipt equality verified`.

`uraniusBL4LocalServerAcceptance.ts` adds an actual loopback HTTP boundary for the browser preview: explicit loopback bind, hostile Host and Origin rejection, unknown synthetic-manager rejection, command schema/ownership validation, duplicate idempotency, unsupported intent rejection, ordered-delta application, out-of-order snapshot recovery, client convergence, and completed receipt audit/replay. It passed in four ticks. The HTML/JS/CSS are local assets only.

## Guarantees and non-guarantees

One canonical BK6 session is the only movement authority. The hub applies requests through the accepted BK6 command contract and the resulting receipt uses the normal independent audit/replay path. Version, lease fencing, event sequences, snapshot reset, exact race identity and idempotency are verified within one local Node process. The local browser page is served by that same process on IPv4 loopback; no external resource, database, identity provider or production service is contacted.

This does not prove distributed locking, durability, multi-process leases, cross-instance event ordering, real concurrent network clients, credential authentication, browser-origin identity, durable command storage or restart recovery after process loss. Simulated managers are synthetic principals. Official classification/publication and financial effects remain disabled. Worker recovery is an in-memory BL4A checkpoint within the surviving owner process, not durable cross-process storage.

## Verification state

- BL4A: scheduled admission, exclusivity, stale version/worker rejection, checkpoint recovery and completed receipt audit/replay passed.
- BL4B: two simulated managers, ownership, deterministic command ordering, dedupe, missed/duplicate/reordered updates, reconnection, convergence and receipt audit/replay passed.
- BL4C: React snapshot consumer SSR test, local HTTP adapter test and headless Edge DOM render passed. No screenshot-based visual review or mouse-driven browser acceptance was run.
- BL4D: worker fencing/recovery, pending command, command replay equality, complete race and final verified receipt passed.
- Production build and translations: passed.
- TypeScript 5.9.3 exact-base check: base/review 2,485 diagnostics each; 0 added/0 removed normalized diagnostic messages; no diagnostics in changed BL4 source/tests. This is not a clean typecheck.
- All historical BK2/BK3/BK4 receipt hash cases remain part of the final regression command; their focused run is recorded in `TEST_REPORT.md`.
- No hosted DB, production environment, deployment, remote push or merge occurred.

## Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl4-review
if not exist .bl4-build mkdir .bl4-build
call node_modules\.bin\esbuild.cmd tests\uraniusBL4MultiplayerRecoveryAcceptance.ts --bundle --platform=node --format=cjs --target=node24 --outfile=.bl4-build\bl4d.cjs
node .bl4-build\bl4d.cjs
call node_modules\.bin\esbuild.cmd tests\uraniusBL4LocalServerAcceptance.ts --bundle --platform=node --format=cjs --target=node24 --outfile=.bl4-build\bl4d-http.cjs
node .bl4-build\bl4d-http.cjs
```
