# 043BL.4C - Live race interface implementation review

Status: offline local interface and headless browser render verified. Branch: `review/043bl4-multiplayer-live-race-interface`. Base: BL3 merge `f78f2546a88c91f29d21d22024b102d2ab1803cc`.

## Architecture and authority

`AuthoritativeLiveRacePanel.tsx` is a responsive React view over the versioned BL4 snapshot. It does not calculate movement or classify riders. `tests/fixtures/uraniusBL4OfflineRacePreview.tsx` is a client of a loopback-only local HTTP owner; the Node server owns one `AuthoritativeOfflineRaceSession` and one `OfflineMultiplayerRaceHub` over the real BK6 engine. Two synthetic manager views switch teams against the same owner state. The browser receives ordered event deltas, applies them through the browser-safe `bl4Replica.ts` reducer, and can request only increased effort for a visible rider in its synthetic team. The local server validates the owner-to-team mapping again. BK6 independently checks the command.

The legacy `RaceDetailPage` remains untouched. It reads legacy/Supabase race contracts and has no accepted BL4 owner feed; binding it directly would falsely present unaudited legacy data as authoritative BK6 state. The new isolated preview runs without Supabase, databases or external network access and uses Tailwind styling consistent with the existing interface. The browser bundle does not include the BK6 runner; physics and receipt generation remain on the Node owner process.

Displayed state: race/stage identity, authoritative tick and state version, elapsed time, progress/distance, current groups and memberships, movement speed, rider energy, latest split/contact/incident events, supported command acknowledgements and provisional finishers. The BK6 snapshot does not contain fatigue or validated time-gap seconds; both are explicitly shown as unavailable. Distance gaps are calculated from the exact authoritative group positions. No unofficial field is inferred as a result.

The local server binds exclusively to `127.0.0.1`, rejects non-loopback remote addresses, unknown Host headers and cross-origin requests, caps JSON request bodies, limits command shapes to the preview's effort request and serves only its local HTML/JS/CSS assets. It uses synthetic manager IDs without credentials; this is a development boundary, not authentication. The preview resets on reload and is not a production app route.

## Verification

- `uraniusBL4LiveInterfaceAcceptance.tsx`: snapshot fields, owner-only command control, disconnection-disabled control, unknown fatigue/time-gap disclosure and provisional-result labeling.
- `uraniusBL4LocalServerAcceptance.ts`: loopback HTTP page, Host/Origin checks, invalid manager and command rejection, duplicate request idempotency, cross-team refusal, event deltas, out-of-order recovery, manager convergence, completed receipt, independent BK6 audit and mandatory replay.
- An earlier headless Edge render of the loopback preview returned exit 0 and showed live race, groups, measured energy, progress and an owner-scoped effort control. A final rerun after reconnect-loop refinement returned exit 21 without producing DOM; current React-render and real loopback HTTP integration tests pass, but the latest headless render was not verified.
- Production build and translations: passed.
- Exact-base TypeScript 5.9.3 diagnostic comparison: base/review each 2,485; normalized full diagnostic multiset 0 added/0 removed; changed BL4 files 0 diagnostics. TypeScript remains non-clean due inherited errors.
- `git diff --check` and committed-tree whitespace checks passed.

The headless render confirms the application DOM and control visibility; no interactive mouse-run or screenshot-based style review was performed. The browser preview is loopback-only and synthetic.

## Limits

No live transport, websocket, Supabase/Auth, account credentials, hosted state, external identity, durable process restart, cross-process event ordering, official result, sporting result, or deployment is included. The effort button posts a request to one local server process and execution happens only when the local operator advances an authoritative tick. The legacy race detail route is not yet a consumer of a real authenticated BL4 service. These are intentional environment and authority boundaries, not claims of deployed multiplayer.

## Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl4-review
if not exist .bl4-build mkdir .bl4-build
call node_modules\.bin\esbuild.cmd tests\fixtures\uraniusBL4OfflineRacePreview.tsx --bundle --platform=browser --format=iife --jsx=automatic --outfile=.bl4-build\offline-preview.js
call node_modules\.bin\tailwindcss.cmd -i src\shadcn.css -o .bl4-build\offline-preview.css --content src\components\race\AuthoritativeLiveRacePanel.tsx --content tests\fixtures\uraniusBL4OfflineRacePreview.tsx
copy tests\fixtures\uraniusBL4OfflineRacePreview.html .bl4-build\index.html
call node_modules\.bin\esbuild.cmd scripts\uraniusBL4LocalRaceServer.ts --bundle --platform=node --format=cjs --target=node24 --outfile=.bl4-build\uraniusBL4LocalRaceServer.cjs
node .bl4-build\uraniusBL4LocalRaceServer.cjs
```

Open `http://127.0.0.1:4179/` in a browser. Stop the local server with Ctrl+C. To run automated controls, bundle and execute `tests\uraniusBL4LiveInterfaceAcceptance.tsx` and `tests\uraniusBL4LocalServerAcceptance.ts` with the existing esbuild binary.
