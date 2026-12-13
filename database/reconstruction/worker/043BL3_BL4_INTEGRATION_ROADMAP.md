# BL3 acceptance and BL4 multiplayer integration roadmap

Updated: 2026-12-12

## BL3 disposition

BL3A incremental BK6 sessions, BL3B versioned checkpoint/restore, and BL3C.1–C.3 command-aware contracts, tactical execution, independent verification, and command-aware restoration passed the recorded offline acceptance gates. Final review also recorded the inherited 37/37 regression matrix, focused BK1–BK6/BL1/BL2/043N controls, exact historical receipt hashes, production build, translation validation, whitespace checks, and exact-base TypeScript diagnostic parity. BL3 is authorized for conditional owner acceptance and PR merge after remote verification. Current owner acceptance and formal master checklist remain 338/338 and 49/60.

Supported commands are limited to `effort`, `attack`, `chase`, `follow`, and `support` in explicit synthetic BK6/BK3 sessions. They apply a bounded one-tick paid effort model and cannot set positions or force group outcomes. Other documented legacy command names remain unsupported. The command model is synthetic and is not physiology-calibrated. Synthetic owner maps, a local bounded command-decision journal, and local checkpoint files do not establish production authentication, durable storage, or distributed execution.

## BL4 scope and package gates

BL4 begins only after the BL3 pull request is merged and a fresh fetch confirms the resulting `origin/main` commit. Each package uses a separate isolated review branch/worktree based on that verified commit. No BL4 package may deploy, access hosted databases, publish official results, or activate the official engine.

| Package | Scope | Required evidence before proceeding |
|---|---|---|
| BL4A — Authoritative race execution | **Implemented in isolated BL4 branch**: one process-local owner per race, lifecycle, versioned state, bounded tick scheduling, lease/fencing contracts, duplicate and stale-worker rejection, checkpoint recovery, conflicting-update protection. | Focused offline acceptance passed: scheduled admission, competing claims, stale versions/workers, explicit interruption, checkpoint continuation and exact audited receipt. Local/process-only; distributed durability is not claimed. |
| BL4B — Multiplayer synchronization | **Implemented in isolated BL4 branch**: two simulated managers observe the one BL4A owner; versioned snapshots, bounded deltas, ordered event journal, deterministic command queue, acknowledgements, dedupe, reorder recovery and synthetic team/rider authorization. | Focused two-client acceptance passed, including concurrent commands, authorization failure, duplicate/out-of-order/missed event recovery, replica convergence, completed receipt audit/replay. Event journal and auth fixtures are process-local only. |
| BL4C — Live race interface | Existing interface consumes authoritative state for progress, positions/groups/gaps/speed, supported energy/fatigue, command status, events, incidents, provisional classification and reconnect status. | UI displays only available authoritative values; only eligible owned riders are controllable; bounded update payloads; browser-level tests against the local adapter. |
| BL4D — Recovery and integration acceptance | Cross-package concurrency, interruption, restoration, command ordering, client recovery, receipt completion and consistency. | End-to-end local acceptance of simultaneous clients, worker failure/stale owner rejection, checkpoints, duplicate/missed events and verified completed receipt. No official result or financial effects. |

## Shared security and authority constraints

- Use synthetic identities and local isolated persistence only unless a future explicit authorization changes scope.
- Keep authentication, race ownership, execution ownership and team authorization server-side; reject caller-supplied identity assertions.
- Every event and command is bound to race identity and monotonic version/sequence. Replays and retries are idempotent.
- Preserve BK6 physical constraints, independent receipt audit and mandatory deterministic replay. Synchronization transports verified state; it does not become a second simulator.
- Explicitly state which guarantees are in-memory, local-process, local-storage, or independently demonstrated across processes. Do not infer distributed locking/durability from local tests.
- Retain BL3 limitations: synthetic owner mapping; local bounded command journal; no production authentication, deployed scheduling/locking evidence, hosted multiplayer, official classification, points, prizes or engine activation.

## Verification handover

For each package, commit implementation and docs separately where review benefits. Update `TEST_REPORT.md`, `BLOCKERS.md`, this roadmap, and the package implementation review. Keep `MASTER_CHECKLIST.md` and acceptance counts unchanged unless a formally defined master-plan criterion is demonstrated and authorized. BL4 must remain unmerged until separate owner acceptance.
