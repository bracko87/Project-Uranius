# BL3 acceptance and BL4 multiplayer integration roadmap

Updated: 2026-12-13

## BL3 disposition

BL3A incremental BK6 sessions, BL3B versioned checkpoint/restore, and BL3C.1–C.3 command-aware contracts, tactical execution, independent verification, and command-aware restoration passed their offline acceptance gates. BL3 was conditionally owner-accepted and merged by PR #19 at `f78f2546a88c91f29d21d22024b102d2ab1803cc`. The final BL4 verification reran the inherited 37/37 regression matrix, focused BK1–BK6/BL1/BL2/043N controls, exact historical receipt hashes, production build and translation validation. Exact-base TypeScript diagnostic parity is 2,485 on each side with no normalized additions/removals; the project typecheck remains non-clean. Owner acceptance and formal master checklist remain 338/338 and 49/60.

Supported commands are limited to `effort`, `attack`, `chase`, `follow`, and `support` in explicit synthetic BK6/BK3 sessions. They apply a bounded one-tick paid effort model and cannot set positions or force group outcomes. Other documented legacy command names remain unsupported. The command model is synthetic and is not physiology-calibrated. Synthetic owner maps, a local bounded command-decision journal, and local checkpoint files do not establish production authentication, durable storage, or distributed execution.

## BL4 scope and package gates

BL4 was conditionally owner-accepted and merged by PR #20 at c65fee2eb4ef92174f2d3d8158078834ab437b0e. No BL4 package deployed, accessed hosted databases, published official results, or activated the official engine.

| Package | Scope | Required evidence before proceeding |
|---|---|---|
| BL4A — Authoritative race execution | Implemented and committed `6aa76f197bf2217c919940f7e93a208e9df44464`: one process-local owner per race, lifecycle, versioned state, bounded tick scheduling, lease/fencing contracts, duplicate and stale-worker rejection, checkpoint recovery, conflicting-update protection. | Focused offline acceptance passed, including competing claims, stale versions/workers, interruption, checkpoint continuation and exact audited receipt. Local/process-only; no distributed durability claim. |
| BL4B — Multiplayer synchronization | Implemented and committed `a4baebdcaed2f8a7cdca7c7d5ac46ecc32b22f38`: two simulated managers observe one BL4A owner; snapshots, deltas, ordered event journal, deterministic command queue, acknowledgements, dedupe, reorder recovery and synthetic authorization. | Focused two-client acceptance passed, including concurrent commands, authorization failure, duplicate/out-of-order/missed event recovery, replica convergence, completed receipt audit/replay. Event journal and auth fixtures are process-local only. |
| BL4C — Live race interface | Implemented locally: React client for authoritative snapshots, loopback-only local HTTP owner, manager switching, owned-rider effort control, progress/groups/positions/measured distance gaps/speed/energy/events/incidents/provisional finishers and reconnect status. | SSR UI acceptance and actual loopback HTTP integration passed; an earlier headless Edge DOM render passed. A final repeated Edge launch returned exit 21 without DOM. Fatigue/time-gap are explicitly unavailable; legacy race-detail route is not wired to this local interface. |
| BL4D — Recovery and integration acceptance | Implemented locally: two managers, concurrent commands, worker interruption/fencing, checkpoint resume, pending commands, bounded-journal snapshot recovery, convergence and terminal receipt. | End-to-end offline acceptance passed; interrupted/restored receipt exactly equals uninterrupted command-driven receipt and passes independent audit/replay. No official result or financial effects. |

## Shared security and authority constraints

- Use synthetic identities and local isolated persistence only unless a future explicit authorization changes scope.
- Keep authentication, race ownership, execution ownership and team authorization server-side; reject caller-supplied identity assertions.
- Every event and command is bound to race identity and monotonic version/sequence. Replays and retries are idempotent.
- Preserve BK6 physical constraints, independent receipt audit and mandatory deterministic replay. Synchronization transports verified state; it does not become a second simulator.
- Explicitly state which guarantees are in-memory, local-process, local-storage, or independently demonstrated across processes. Do not infer distributed locking/durability from local tests.
- Retain BL3 limitations: synthetic owner mapping; local bounded command journal; no production authentication, deployed scheduling/locking evidence, hosted multiplayer, official classification, points, prizes or engine activation.

## Verification handover

For each package, commit implementation and docs separately where review benefits. Update `TEST_REPORT.md`, `BLOCKERS.md`, this roadmap, and the package implementation review. Keep `MASTER_CHECKLIST.md` and acceptance counts unchanged unless a formally defined master-plan criterion is demonstrated and authorized.

## First local playable private test preparation (2026-12-13)

BL4 was conditionally owner-accepted and merged by PR #20 at `c65fee2eb4ef92174f2d3d8158078834ab437b0e`. The following isolated review branch, `review/043bl5-bl6-playable-sandbox`, adds a standalone localhost UI backed by the accepted BK6/BL3/BL4 path and a transactional local SQLite adapter. It provides two synthetic local managers, roster preparation, a 4 km single-day race, five supported tactical intent controls, restart recovery, verified completion and a clearly synthetic result/credit display. Startup instructions are in `043BL5_BL6_PLAYABLE_SANDBOX_IMPLEMENTATION_REVIEW.md`.

BL5 remains unaccepted because the exact original payout/financial policy has not been established. The synthetic credit policy is only a playtest aid. BL6 is not complete: no interactive multistage owner lifecycle, hosted authentication, cross-host durability or official result authority is claimed. Preserve checklist 49/60 and owner acceptance 338/338. See `BLOCKERS.md` and `TEST_REPORT.md`.
# 2026-12-13 private playable test update

The BL5/BL6 review branch retains the 4 km local fallback and adds startup-selected flat/mountain/mixed mass-start packets using BK6/BK3, a loopback-only automatic tick option, and verified-backup reset. Per-profile packet admission plus a real first tick passed; the long races were not completed or audited in this follow-up. The existing standalone three-stage accounting test is not a manager-facing multistage lifecycle. ITT is refused because there is no staggered-start BK6 contract. Original award policy remains synthetic until the pinned private 038 policy snapshot and complete ordinary payout source are available. See `043BL5_BL6_PLAYABLE_SANDBOX_IMPLEMENTATION_REVIEW.md`, `TEST_REPORT.md` and `BLOCKERS.md`. Checklist 49/60, owner acceptance 338/338; no merge/deployment/hosted access.
