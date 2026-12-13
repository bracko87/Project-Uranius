# 043BL4B — Multiplayer synchronization implementation review

Status: implemented and focused offline acceptance passed. Branch: `review/043bl4-multiplayer-live-race-interface`; base: BL3 merge `f78f2546a88c91f29d21d22024b102d2ab1803cc`.

## Architecture

`offlineMultiplayerRaceHub.ts` is a local fan-out adapter over the single BL4A owner. Manager connections derive team scopes from a synthetic owner map; command requests contain no caller-provided team or owner IDs. The hub maps the authenticated synthetic manager to the canonical team and lets BK6 independently revalidate the command. Simultaneous queued requests are ordered by manager ID, rider ID, then command ID; server sequence numbers are assigned after sorting. Duplicate command IDs are idempotent for identical payloads and rejected for conflicting payloads.

Clients receive a full snapshot on connect/reconnect when the event cursor has fallen outside the bounded journal. Normal tick events contain only changed group upserts, removed groups, new finishers, elapsed time, progress and current events. Event sequence is strictly monotonic; replica application is idempotent, rejects malformed/foreign payloads, and requests a snapshot on a gap. Reconnection replays retained events. Manager/rider authorization is checked before queueing and again by BK6 command submission.

The renderer consumes this snapshot and never calculates movement. It does not expose fatigue because that field is absent from the verified BK6 state contract. Only effort is exposed by the UI; the underlying BL3 session accepts the other documented supported efforts through the typed hub command API. The server remains the sole movement/result calculator.

## Acceptance evidence

`tests/uraniusBL4MultiplayerSyncAcceptance.ts` passed with two synthetic managers/teams: same authoritative initial state; unknown manager rejected; cross-team command rejected; duplicate request idempotent; conflicting id reuse rejected; spoofed timing schema rejected; two concurrent effort commands applied in deterministic sequence; same-rider/tick conflict deterministically rejected by BK6; duplicate event ignored; reordered event causes snapshot recovery; disconnected poll rejected; reconnect returns missed events; both replicas converge exactly with the authoritative snapshot; compact state deltas contain no complete snapshot; full race classification passes independent BK6 audit and mandatory replay. Three physical commands were recorded with sequences `[1,2,3]`; one conflicting request was not entered into physical receipt evidence.

Native focused result: `PASS BL4B two managers converged; commands=3; events=20+3; reconnect, dedupe, reorder, auth, audit and replay verified`.

## Limits

The event journal and manager connections are in-memory and process-local. No network transport, server authentication, database transaction, persistence, distributed ordering, deployed reconnect, durable event replay or cross-instance coordination has been tested. Synthetic manager IDs are not credentials. The per-tick update is delta-shaped, but no production bandwidth or large-field scaling claim is made. BL4C browser mounting and BL4D interruption/concurrency acceptance remain open.

## Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl4-review
if not exist .bl4-build mkdir .bl4-build
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBL4MultiplayerSyncAcceptance.ts --bundle --platform=node --format=cjs --jsx=automatic --outfile=.bl4-build\bl4b.cjs
node .bl4-build\bl4b.cjs
```
