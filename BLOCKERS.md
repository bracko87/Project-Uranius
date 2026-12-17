# Blockers

## BL5/BL6 accelerated playable-sandbox follow-up (2026-12-13)

The 4 km quick race remains usable from `START_URANIUS_PLAYABLE_SANDBOX.cmd` at `http://127.0.0.1:4179/`. In addition, the 20-rider 150 km flat, 160 km mountain and 180 km mixed profiles completed with full audit/replay, command application, checkpoint restore and two-client local event polling (details in TEST_REPORT.md). Automatic server-side playback is configurable; the quick fallback remains manual. Local reset archives and verifies a backup before clearing the database. Test IDs are `manager-a` and `manager-b`; first-run passwords are printed once in the local terminal. Owner acceptance remains 338/338; checklist 49/60.

**Still blocking BL5/BL6 completion:**

- Original finance reconstruction is incomplete. The checked-in archive contains ordinary ranking/prize adapter plans and ordered payment guard/adapter bodies, but not the canonical `generate_race_prize_awards_v1` body, complete ordinary prize/ranking writer definitions, the private 038 policy snapshot, or authoritative per-race fund and configuration rows. The synthetic credits and ledger remain explicitly test-only; see `database/reconstruction/worker/043BL5_ORIGINAL_FINANCIAL_POLICY_EVIDENCE_GAP.md`.
- Interactive multistage manager-facing progression, OTL/abandonment carryover in the live UI, stage-to-stage recovery and final tour settlement remain unimplemented. The existing three-stage offline accounting acceptance is not a playable tour.
- ITT is explicitly rejected; the BK6 mode used here does not have staggered starts.
- The completed full-distance evidence uses the current 20-rider playable roster. Flat 150 km, mountain 160 km and mixed 180 km each classified 20/20 and passed independent audit/replay and checkpointed execution; none produced an incident or contact, so those event cases are not demonstrated by these fixtures. Full-size 100-rider full-distance acceptance and the wider BL6 matrix remain outstanding.
- Legacy fatigue remains unavailable and is visibly disclosed. Live group time gaps are computed only when stored BK6 movement records a leader trajectory crossing the following group's current distance; otherwise the UI says unavailable. Exact-base TypeScript 5.9.3 comparison at `c65fee2eb4ef92174f2d3d8158078834ab437b0e` has 2,485 diagnostics on both base and review, with zero normalized additions/removals and zero changed-file diagnostics. The project has inherited diagnostics and is not clean. The full inherited 37-suite offline physical matrix passed 37/37 before this hub-only addition; focused gap, BL4 synchronization/recovery/audit and hash tests pass after it. Playback interval selection is server-owned; the full-race test proves physical equivalence for one-tick and 16-tick advancement, while it did not wait for multi-hour real-time autoplay at the slowest setting.

No production, hosted resource, public endpoint, deployment, merge or official activation was accessed. The reset script targets only the pinned local SQLite store and preserves an integrity-checked backup. Full BL5/BL6 conditional acceptance remains unclaimed.

## Current BL3 and BL4 disposition (2026-12-13)

BL3 was conditionally owner-accepted and merged by PR #19 at f78f2546a88c91f29d21d22024b102d2ab1803cc; BL4 was then conditionally owner-accepted and merged by PR #20 at c65fee2eb4ef92174f2d3d8158078834ab437b0e. Current local BL5/BL6 preview work is on an isolated review branch. The inherited 37-suite matrix passed 37/37; BL3A-C, BK6, BL1, BL2, 043N, historical hashes, production build and translation validation also passed. Exact-base TypeScript 5.9.3 comparison for this review found 2,485 diagnostics on both sides, zero normalized additions/removals, and zero diagnostics in changed TypeScript files. This is parity, not a clean typecheck.

BL4 guarantees remain process-local and synthetic. No real authentication, hosted persistence, multi-process lease/locking, distributed event ordering or durable recovery was tested. The browser preview is loopback-only and is not wired into the legacy/Supabase race-detail route. It presents current energy but explicitly reports unsupported fatigue and time-gap values as unavailable. One final headless Edge rerun exited 21 without a DOM result; an earlier headless DOM render is recorded in the BL4C review, and current React-render plus live loopback HTTP integration tests pass. No hosted/production access, deployment or official result publication occurred. Owner acceptance remains 338/338 and formal master checklist remains 49/60.

## 043BL.5 / first playable BL6 sandbox review (2026-12-13)

The local interactive two-manager BK6 race preview is implemented and its offline HTTP, child-process recovery, result ledger, build and focused regression evidence is recorded in `TEST_REPORT.md` and `database/reconstruction/worker/043BL5_BL6_PLAYABLE_SANDBOX_IMPLEMENTATION_REVIEW.md`. This is not a BL5/BL6 acceptance or deployment claim.

Material remaining blockers for complete BL5/BL6 acceptance:

- Available source evidence does not establish authoritative original prize-money policy (amounts, splits, taxes, beneficiary accounts, ranking-point mapping and transaction semantics). The current `synthetic_local_playtest_financial_v1` policy is explicitly a local demo and must not be used as official economics. Recover and independently verify original policy before claiming BL5 financial acceptance.
- The interactive preview currently contains one 4 km single-day race. A three-stage BK6 accounting test scenario runs offline by a separate CMD script, but there is no manager-facing multistage lifecycle in this preview.
- The local loopback SQLite adapter and abrupt single-process recovery are tested, but distributed durability, multi-host worker fencing, authenticated multiplayer and cross-process guarantees beyond this single local adapter are not established. After process death, wait for the bounded worker lease (default 120 seconds) to expire before restarting.
- The HTTP preview sets HttpOnly/SameSite=Strict session cookies but cannot mark them Secure over loopback HTTP. It is for the owner's trusted local machine only; do not expose the port to a network/tunnel.
- Fatigue and time-gap seconds are unavailable in the preview and are disclosed as such; they are not fabricated.
- Repository-wide TypeScript contains inherited diagnostics. Exact-base TypeScript 5.9.3 comparison at `c65fee2eb4ef92174f2d3d8158078834ab437b0e` found 2,485 diagnostics on both sides, zero added/removed normalized file-code-message entries, and zero diagnostics in changed TypeScript files. The check is not clean; do not describe it as such.

These do not prevent an owner from trying the local single-day race, but they prevent declaring the complete BL5/BL6 sandbox release accepted. Do not increment formal checklist or owner acceptance counts. No hosted/production resource was contacted.

## Historical BL3 disposition — conditional acceptance review before PR #19 merge (2026-12-12; superseded)

The earlier BL3C.2 physical-model blocker and its statement that no BK6 command implementation exists are superseded by the BL3C work recorded later in this branch and in the current implementation review. Five effort-bearing intents (`effort`, `attack`, `chase`, `follow`, `support`) now operate only in explicit synthetic BK6/BK3 mode through a bounded one-tick paid effort model. The same BK6 iterator, workload, independent audit, deterministic replay and versioned checkpoint session are used; command-free schemas and historical hashes remain unchanged. Unsupported legacy orders remain rejected.

Offline acceptance and regression evidence is recorded in `TEST_REPORT.md`. The 37-suite matrix, focused BL3/BK1–BK6/BL1/BL2/043N tests, exact hashes, production build, translations, whitespace, and exact-base TypeScript parity passed before PR #19 merged BL3 to main at `f78f2546a88c91f29d21d22024b102d2ab1803cc`. A bounded local decision journal records accepted, rejected and applied submission outcomes in tactical checkpoints; it is not hosted/durable storage. Synthetic owner maps are not production authentication. BL4 adds local multiplayer but still does not establish distributed locking, hosted live multiplayer, official classification or engine activation. Full-project TypeScript remains non-clean with 2,485 inherited diagnostics; exact-base comparison has zero added or removed normalized messages and zero diagnostics in changed BL3 files. Owner acceptance remains 338/338 and formal checklist remains 49/60.

## 043BL.3B checkpoint/resume package (2026-12-12)

BL3B passed focused BK3/BK4 checkpoint, repeated-restore, corruption and fresh-local-process acceptance on the isolated BL3 review branch. Restored complete receipts passed the existing independent BK6 audit and mandatory deterministic replay. Exact evidence is in `TEST_REPORT.md` and the BL3 implementation review. Owner acceptance remains `338/338`; master checklist remains `49/60`.

Checkpoint hashes detect accidental/ordinary corruption and input mismatch; they are not authenticated signatures. Checkpoints remain synthetic local artifacts. A fresh-process test does not establish durable cross-process storage, transactionality, worker leasing, network trust, or distributed execution. BK6 still runs synthetic `StageInput.orders=[]`; tactical commands have not been integrated.

## 043BL.3C.1–.2 tactical command integration (2026-12-12)

BL3C.1 added `bk6TacticalCommandContract.ts` and four focused offline acceptance groups. The versioned contract binds synthetic owner/team/rider/race/stage identities, request revision and timing, stable ordering, and before/after physical witnesses. It distinguishes accepted, rejected, applied and expired outcomes and disallows claiming a physical effect for no-op or rejected commands. This validates evidence structure only; it is not an engine command API.

BL3C.2 remains blocked at physical-model admission. BK6 requires `StageInput.orders=[]`; its movement and independent BK2/BK3 audit/replay chain have no tactical transitions. The existing legacy `SimulationState` command path is prohibited for BL3. More specifically, the BK6 policy freezes pursuit as `natural_group_pace_only_target_front_parent_no_speed_bonus`. The prior `pelotonChaseEffort.ts` and launch-speed candidates are explicitly experimental/offline POCs and are not part of the accepted BK6 physical equations. U3.08/.09 acceptance verifies those command effects only in the legacy hybrid state engine, not their equivalence in the BK6 physics model. Applying them to BK6 would add or reinterpret physics and energy policy without a defined approved BK6 contract. Other commands likewise have no accepted BK6 effect model.

No commands have been accepted, applied or tested in a BK6 race. BL3C.2/3 are not implemented. To proceed safely, a BK6-compatible command effect model must be established and admitted, then audited independently at BK2/BK3 movement, group, workload and replay levels before checkpoint persistence can follow. No hosted or production access occurred. Owner acceptance remains `338/338`; checklist `49/60`.

## 043BL.2 offline preparation/lifecycle boundary (2026-12-12)

The scoped offline implementation is conditionally owner-accepted after final repository verification and merged by PR #18 at `47fa31e90c1fca6d69f81d34dd43646d52f3c761`; four focused acceptance groups and adjacent offline regressions passed. No hosted execution, official result, or U5.07/master task PASS is recorded. Owner acceptance remains `338/338`, formal checklist `49/60`.

Remaining integration blockers are source/authority boundaries, not local test failures:

- Actual deployed schedule/game-clock and preparation lock/status semantics have not been independently established. The implementation uses explicit synthetic seconds/date and refuses to infer production timing.
- Accepted entries, owner IDs and readiness rows are synthetic and digest-bound but not live-authenticated. No hosted database was queried.
- The admitted first-stage slice supports only fit starters and neutral preparation modifiers. Original non-neutral tactical, supply, equipment, finance or staff effects are not silently discarded; they are refused. Equipment evidence uses the existing BK4 contract only.
- The accepted 043N readiness builder requires at least two rows, so this source-shaped lifecycle refuses singleton packets even though BK6 itself supports a singleton. No DNS/withdrawal, OTL, GC or sporting classification is inferred.
- The controller is process-local and in-memory. It does not provide durable claim atomicity, database transactions, worker leases, persisted result/replay, checkpoints/resume, live privacy enforcement, command execution or official publication.
- BL1 physical replay has `runId: null`; run identity is kept in a separate false-authority envelope. No official identity is injected into the receipt.

## 043BL.3A — BK6 incremental session (2026-12-12)

The previously recorded architecture blocker is resolved for the BL3A scope. The BK6 core now yields only after a fully finalized world tick. `createCombinedFullScalePhysicsSession` advances one or a bounded number of ticks, exposes defensive current-state snapshots, reports completion, and finalizes the ordinary BK6 receipt. The existing `runCombinedFullScalePhysicalStage` drains the same iterator; no alternate engine or legacy `SimulationState` path was introduced. BK6 has no runtime random-number calls; deterministic input seed and all physical mutable state remain in the session's suspended core frame.

BL3A focused tests and adjacent regressions passed, including BK1–BK6 controls, BL1/BL2, frozen readiness, legacy hashes, build/translations, whitespace and scoped exact-base TypeScript parity. Exact outcomes are in `TEST_REPORT.md`. Exact historical hashes remain unchanged. Owner acceptance remains `338/338`; checklist remains `49/60`.

BL3B is now the next package. Its remaining work is a serialized versioned snapshot and restore path that resumes from the next unprocessed tick, with integrity/input identity validation and multi-cycle equivalence. The current generator frame is process-local and is not itself a durable checkpoint. No persistence or cross-process guarantee is claimed.

Next safe dependency is review of server-owned source extraction and authoritative schedule/preparation contracts, followed by resumable canonical state and a separately authorized lifecycle persistence proposal. U5.02 remains blocked. No external service, paid resource, hosted or production system was contacted.

## Current BL1 disposition — accepted with limitations

Owner-approved conditional BL1 acceptance (2026-12-12): PR #17 merged final owner-native head `dd64ceda6f798edd8f3c1a952305fd0c026298ee` at `704b3ecf0944cad4910df16deeeb9e407eff1a79`. Native ledger `e85e8cb627c17a5e67e2330735910862891f594a`: 338/338 distinct accepted groups (334 prior + four BL1, no reruns counted). Final native BL1 4/4, focused BK6, historical hashes 3/3 exact, build/translation and whitespace passed. Verified immutable session: 100 repeated samples with no additional physical simulations; no full-distance sampling latency/memory benchmark. Simultaneous same-source split/onset candidate rejected by existing BK4 auditor, not admitted or passed. Scoped TypeScript comparison reports 114 inherited diagnostics each side, zero normalized differences/touched-file errors; not a clean/full repository check. Offline completed projection only; runId null; no live privacy, checkpoints, commands, official or sporting/accounting authority. Prior BK6 limitations unchanged. U5.07 dependency only, not task PASS; master checklist 49/60. No hosted or official activation. This supersedes earlier pending-review acceptance counts below, not historical evidence.

The simultaneous split/onset restriction remains a verification blocker for that scenario, not for the accepted offline bridge.

## 043BL.1 simultaneous split/onset admission boundary (2026-12-12)

A single targeted synthetic BK4 case aligned incident onset to the existing fixture's real 300-second same-source split. The ordinary full-scale independent audit rejected that generated candidate before bridge admission: `incident onset must split the independently reconstructed common-start group`. No valid audited receipt currently exercises combined split-plus-incident removal at one boundary. The bridge reconciles ordered, disjoint removal sets without weakening admission; the BK4 incident/common-start invariant is the precise blocker. No race-engine changes are authorized by this task.

## 043BL.1 offline integration bridge — scope limitations (2026-12-11)

- The completed physical bridge is not a resumable authoritative race run. Ordinary BK6 evidence does not carry a run ID, so the projection records `runId: null`.
- No elapsed-only client/API integration, persistent checkpoint/state, tactical command lifecycle, privacy boundary implementation or live timeline revision replacement is included. These require follow-up contracts and must not be inferred from this offline projection.
- The bridge emits only provisional physical finish classification. Sporting results, OTL, GC, accounting, official status and settlement are unsupported and explicitly denied by fixed authority flags.
- Generic legacy replay contracts cannot represent BK6 fields without falsifying engine/mode identity or inventing lifecycle/frame data; a separate versioned BK6 physical timeline is used, while the legacy replay path remains unchanged.
- BK6 conditionally accepted limitations remain: natural mass-start same-tick disjoint/sequential contacts are unproven; BK4 sequential incident chains remain fail-closed.
- U5.02 remains blocked. No hosted database, deployment, production integration or official engine activation was attempted or authorized by this task.
- The exact-base TypeScript check remains non-clean with 114 inherited diagnostics in the scoped dependency closure; the complete normalized multiset is identical between base and review and the new files contribute no diagnostics.

## Current BK6 disposition — owner accepted with limitations

Owner-approved conditional BK6 acceptance, 2026-12-11: PR #16 merged final owner-tested head `47fd955b8e5f9d76a967b62763b385ed8e63cd59` at `04fdc7c8ce199c2634fbb06508a7c1f39e5a2bb8`. Acceptance ledger commit `e1f953f41f59c4c312edae8521d99b8d12f5e088` records 334/334 distinct accepted native groups (four new BK6 groups within the approved scope; no reruns counted). Final owner-native regression matrix 37/37 and production build/translation exit 0. Natural mass-start same-tick disjoint and sequential contacts remain unproven and expressly deferred by owner approval; controlled canonical evidence and four-contact saturation are accepted only in demonstrated scope. Fifth-event rejection used a rehashed receipt. BK4 incident chains remain fail-closed. TypeScript remains non-clean (2,485 inherited diagnostics, no added messages in exact-base comparison). Formal 49/60 and all master-plan gates unchanged. This supersedes earlier pending-review status/counts below, not the historical test observations. No official engine activation, hosted database operation or deployment authorized.

The deferred natural-contact scenarios remain open verification risks, not blockers to the approved offline BK6 merge. All unrelated blockers remain unchanged.

## U1.02 resolved

The authorized GitHub checks confirmed the public destination and disabled Actions. See TEST_REPORT.md.

## Proposed upload review

1. Verify the destination owner and repository identity, its public visibility, saved Actions setting and deployment integration settings during the authorized review.
2. Build a separate export from a reviewed file manifest. Preserve lockfiles and required assets. Exclude inherited Git metadata, credentials, CLI state, production data and private fixtures. Preserve necessary schema logic for review while excluding executable production schedules and callbacks.
3. Scan the exact export for secret formats, personal data, dumps, device and configuration metadata, and outbound targets. Reconcile all exclusions and changes with the pinned source manifest. Verify that production execution paths are disabled, workers use isolated dependencies and missing or wrong sandbox configuration fails closed.
4. Initialize a new repository from that reviewed export. Verify that its root commit has no parents and its tree matches the reviewed manifest. Keep the local evidence repository outside that export.
5. Present the manifest, scan results, destination checks and root commit for owner review. Add the verified destination and publish only after explicit approval.

## Missing pinned worker source — resolved

The five direct files and seven relative dependencies at the three authorized pins were recovered. The draft contains content and blob provenance under reference/engine-pins. See TEST_REPORT.md.

## U1.03 — Missing visual assets resolved

The owner authorized local placeholders. ASSET_REPLACEMENT_REGISTER.md records each replacement. Existing tracked artwork was retained where available.

## U1.03 — Historical fixture disposition resolved

The owner authorized anonymization or quarantine. Numerical inputs were preserved in the attempted transform, but historical sporting equivalence remains unverified after the dependent test run. The affected historic files remain outside the export, with two verified synthetic replacement tests in the staged source. See TEST_REPORT.md.

## Upload preflight resolved

The owner confirmed the Netlify repository access configuration and authorized upload of the exact approved root. GitHub independently confirmed disabled Actions, no Pages, zero webhooks, deployments and environments, and zero refs before the push. Installed App inventory was unavailable to the token. No Netlify access or deployment was used. The published main initially matched the approved root exactly. This checkout is the sole development workspace. The inherited checkout is read-only provenance.

## U3.08 — Chase and follow rule approval

R03 requires approval for live controls beyond attack. The selected existing_v1 effect executor ignores every non-attack TeamOrder. The available flat-stage chase effort function is a group-level bonus and supplies neither a rider's target or eligibility rules nor a follow lifecycle. Reusing it for a live order requires a sporting decision about who can initiate or join the pursuit, how long the order lasts, and which actions can affect group pace.

Proposed scope for approval: a manager may tell an eligible owned rider already in a chase group to pursue a designated group ahead, using the existing flat-stage pace and energy calculations. Follow may target a rider in the same group and attempts that rider's next eligible move through existing movement and energy rules. Use no position jump or guaranteed catch. Existing terrain restrictions apply. U3.09 through U3.12 remain pending in order.

U3.08 was resolved by the owner approving pursuit and follow rules. Flat-stage chase uses the existing chase pace cap and energy formula. Follow attempts the target's next supported tactical movement, currently an attack, and uses simulated pace before choosing whether to leave the source group.

## U5.01 ? Paid sandbox authorization pending

Approve one standalone Supabase Micro project in the existing paid Pro organization in Frankfurt at approximately $10/month incremental before tax. See INFRASTRUCTURE_PLAN.md for the exact hourly rate, shared quota headroom and isolation safeguards. The owner must confirm the dashboard billing estimate and available shared quota before any charge. After provisioning is authorized, independently verify the organization, project ref, origin, region, owner access and separate credentials before enabling the target guard. U5.02 remains pending.

## U5.01 - Final offline review pending

The owner confirmed the $10/month Micro base charge before tax and usage overages and explicitly withheld provisioning authorization. The initial migration and synthetic reference tranche is rehearsed locally. Hosted project identity, owner access, exact aggregate quota headroom and platform security checks remain pending until approval. The 18 Vitest failures reproduce at the sanitized root. Preserve the quarantined production worker dependency and track the remaining legacy coverage in TEST_REPORT.md. Further schema reconciliation and hosted application remain U5.02 onward.

## U5.02 - First sandbox write needs authorization

The owner-provisioned target sdtsivgtcaoaeoihcwzd passed scoped read-only identity and empty-catalog verification. This resolves the U5.01 provisioning blocker. Approval is required to create the dedicated migration role and apply the exact four-file manifest to this project. The local Windows environment also needs a trusted psql client and the project's CA and dedicated migration credential supplied via local secure settings. Never send these credentials in chat or commit them. U5.02 remains blocked at the first write.

## U5.02 - First-write scope approved, connection prerequisites pending

The owner authorized the dedicated role and four reviewed files for sdtsivgtcaoaeoihcwzd. Read-only metadata and catalog verification passed. The local session has no Uranius DBA or migration DSN, no project CA configured and no psql found on PATH or in the standard installation directory. The hosted TLS certificate and login could therefore not be verified. Provide project-only access through secure local settings. Do not share secret values in chat or Git.

## U5.02 - Local password entry pending

The portable client and verify-full connection to the exact Uranius host now work. The owner must enter the Uranius-only database password and choose the distinct migration-role password in the private Windows terminal. See the Windows interactive connection section in INFRASTRUCTURE_PLAN.md. No credentials are needed in chat. If the connection script reports a failure, inspect role and ledger state before any retry.

## U5.02 - Revised manifest awaiting approval

The existing restricted hosted role is retained. The owner reports no application tables and no committed migrations. The original numbered files fail the restricted-role rehearsal at the managed Auth dependency. The replacement manifest is rehearsed offline and requires explicit approval before any remote write. See INFRASTRUCTURE_PLAN.md for the exact digest and resume procedure.

## U5.02 - Foundation applied, remaining reconstruction requires review

The owner completed initialization and live read-only verification passed for the four-file foundation. U5.02 remains blocked on reconciliation of the retained app contracts, review of missing source dependencies and approval of any additional pinned migrations. See reference/DB_DRIFT_AUDIT.md. U5.03 synthetic world preparation is available offline. Hosted seed/login work follows the U5.02 gate.

## U5.02 - Reviewed club identity package pending approval

Migration 005 is ready for owner review. The package adds the initial read-only game club contract and private-table RLS hardening. No remote writes or API exposure were performed. Approve only the exact manifest and target in database/reconstruction/README.md. Remaining reconstruction work is tracked in reference/DB_RECONSTRUCTION_PLAN.md. U5.03 requires separately authorized account creation and seed import after the dependent contracts are ready.

## U5.02 - 005 approved, existing login requires private entry

The owner approved the exact 005 checksum for sdtsivgtcaoaeoihcwzd and scoped read-only verification passed. The agent session has no migration credential. Run the private terminal command in database/reconstruction/README.md, using the existing migration-role password at the masked prompt. Any failure requires read-only ledger inspection before attempting a retry.

## U5.02/U5.03 - Migration 006 review pending

Migration 005 is complete per the owner's independent verification. U5.02 stays open pending further clone dependencies. 006 was tested offline and awaits approval of the exact manifest in database/reconstruction/world/README.md. Hosted Auth users, ownership binding and login are separate actions and remain pending. The fixture-only browser smoke passed for both fictional managers.

## U5.02/U5.03 - 006 Windows path ready for private execution

The owner accepted 006 in principle and requested an offline-only Windows workflow correction. Full loopback TLS rehearsal passed. Hosted application remains pending owner execution with the unchanged manifest. Auth account setup, binding and live login are separate gates.

## U5.03 - Two-manager Auth and ownership approval pending

The hosted six-entry foundation and empty Auth and ownership state were verified read-only. The exact two-account and binding procedure is ready in database/synthetic-world/AUTH_BINDING_REVIEW.md. Hosted account creation, temporary Auth sessions and two ownership writes require approval. Data API exposure and full dashboard integration remain separate work.

## U5.03 - Owner verification-only Auth retry pending

The owner confirmed both intended accounts exist and reported a gateway HTTP 555 during Manager A sign-in. Offline diagnostics and retry handling are verified. One private verification-only attempt with NoRetry is ready. Hosted identity proof and ownership binding remain pending.

## U5.03 - Independent Auth verification pending

Confirmed and repaired a Windows PowerShell 5.1 UTF-8 serialization fault offline. Run the project-pinned official SDK verifier once in the private terminal. Do not recreate accounts or update passwords. The next hosted step depends on the sanitized result. Ownership remains gated.

## U5.03 - Owner-bound managers, hosted UI access review pending

The owner confirmed successful hosted Auth and ownership binding. Local authenticated login/dashboard/logout and native RLS checks passed. Hosted UI smoke requires review of the minimal dedicated server-side reader and pinned Auth connection in database/synthetic-world/HOSTED_SMOKE_REVIEW.md. The Auth security setting recommendation is a separate owner decision.

## U5.03 - 007 approved; private DBA session pending

Prepared the dedicated restricted reader bootstrap, 007 manifest and hosted-capable loopback HTTPS adapter. Native offline TLS database and session tests passed. The owner approved the operations on sdtsivgtcaoaeoihcwzd. The private DBA bootstrap is the first pending operation. See database/reconstruction/smoke/HOSTED_ACTIVATION.md. No hosted writes, Auth calls or exposure changes occurred.

## U5.03 - 007 management execution review

The owner reports reader creation succeeded and 007 was not applied after direct authentication failures. The password-based migration route is paused. The alternative in database/reconstruction/smoke/MANAGEMENT_REVIEW.md passed native offline rehearsal and awaits approval for the exact management SQL. The hosted dashboard and remaining game contracts stay open.

The owner confirmed the live management role has ADMIN OPTION with SET and INHERIT disabled and that all application objects are migrator-owned. The reviewed owner-context replacement uses an atomic temporary self-grant and awaits approval. No hosted SQL ran.

## U5.02/U5.03 - Full-game Overview clock and accepted-schedule contract missing

Read-only live inspection on 2026-11-23: the isolated Uranius database has stage fixtures for season 1 days 7, 8 and 9 (100/150/200 starters) and both synthetic owners, but **no** `uranius_game.game_state`, `race_team_entries` or `get_current_game_date_date`. Source inspection confirms that the original Overview's authoritative date comes from one `game_state` row, not `current_date`. The original `get_overview_race_schedule_v1(p_club_id)` consumer exists, but no verified definition is available in the sanitized inventory.

Prepared a test-only `database/reconstruction/overview/game-clock-contract.mjs` and deterministic `tests/uraniusGameClockContract.test.mjs` (9/9 passed locally); these cannot substitute for missing backend contracts. In particular, shared fixture stages must not be represented as an individual manager's accepted schedule or as published results.

**Next action:** reconcile original `game_state` table, clock initialization/pause/speed/advance rules and exact accepted-entry schedule response from reviewed source. Prepare a target-scoped versioned migration with RLS, consumer shape tests, digest and rollback for **separate owner approval**. Until then, no real Overview switch, hosted DDL, API exposure, jobs or simulation writes. U5.02 remains BLOCKED; U5.03 IN_PROGRESS, progress 49/60. See `database/reconstruction/overview/README.md`.

## U5.02 - Clock 008 prepared but not yet eligible for hosted approval

A minimal RLS-protected, paused synthetic clock and the three original game-date read signatures are prepared in `database/reconstruction/clock/008_game_clock_v1.sql` and SHA-pinned in the review-only manifest. The exact candidate hash is `f3dadf7b7934e1c8677d24af2d0a57b2be19768f0bc2dc6b45729618c28e349b`. Eight static safety checks passed; authored Node tests are not yet locally executed.

**Blockers before submitting 008 for approval:** (1) native disposable PostgreSQL 17 migration/RLS and rollback rehearsal; (2) exact owner-context management wrapper restoring temporary role membership; (3) test both verified manager subjects versus anonymous/reader denial, and confirm the frozen singleton cannot be updated; (4) verify the full original game clock table source is unavailable and clearly treat this as a sandbox fixture, not as production parity; (5) separate owner approval for an exact hashed atomic package. The actual Overview race schedule still lacks accepted-entry relations and a verified response contract.

A final live read-only inspection confirmed 007 is still the last migration and the two manager mappings and synthetic stages remain unchanged. **Do not apply 008, expose new schema APIs or change any worker/scheduler now.** See `database/reconstruction/clock/README.md`.

## U5.02 - 008 native test runner ready; PostgreSQL execution still unverified

The exact candidate 008 SQL and the GitHub-backed tests were executed through Node locally: **16/16 PASS**, with candidate SQL hash and test Git blobs verified. Added `tests/uraniusClockNativePg17.mjs` for isolated, disposable PostgreSQL 17 rehearsal using the owner's existing portable binaries. The runner passes JavaScript syntax and fail-closed CLI/binary-path checks, but no PostgreSQL 17 server binaries are available to the agent session, so its full native execution remains pending.

**Remaining acceptance blockers:** native runner output must confirm exact 001–007 source replay, 008 transaction rollback and wrong-target/drift rejection, both verified manager read shapes, anon/reader/writer denial, invalid date, duplicate and cleanup. Then inspect result and prepare a reviewed, project-pinned atomic management wrapper that restores temporary role membership and records the actual SQL SHA. Owner must separately approve **any** hosted migration; neither 008 nor the original game Overview are deployed. Progress 49/60, U5.02 BLOCKED and U5.03 IN_PROGRESS.

## U5.02 - 008 native 12/12 PASS, next blocker narrowed to managed atomic wrapper

Owner-provided output on 2026-11-23 conclusively closes the prior Windows `EBUSY` and native PostgreSQL 17 rehearsal blockers: all seven migrations replayed, 008 passed **12 of 12** local PostgreSQL checks, and temporary files were cleaned up. The SQL candidate and its SHA are unchanged. The tested fixture did not connect to hosted Supabase; any pre-existing native-runner warnings in this file are superseded by this later evidence.

Remaining blockers **before hosted 008 consideration**: (1) create and test a single-statement management connection wrapper replicating the validated 007 approach with exact role grant/restoration and the eighth ledger insertion; (2) read-only privileges/advisor review and independent rollback for wrapper failure; (3) explicit owner approval for the exact scoped wrapper and SQL hash. Broader U5.02 remains blocked by missing `game_state` parity and accepted race/calendar/Overview contracts; U5.03 remains in progress. No hosted DDL, changes to project settings, original ProPeloton or AI jobs are authorized.

## U5.02 - 008 management wrapper staged but native management-role execution outstanding

After owner's successful **12/12** disposable PG17 SQL test, a separate `database/reconstruction/clock/008_management_REVIEW_ONLY.sql` wrapper was prepared and SHA-pinned (`a1317dca31d768c6fc73dd2090c58ad3e97498a83b1422ad194e1336b30fc92c`). Eight source-level static checks passed; it embeds the exact 17 statements from the 12/12-passed canonical candidate, guards the management connection, and attempts atomic role grant/restoration and ledger insertion.

**Still blocked:** the wrapper has not been executed under the realistic non-superuser management role. Native failure-injection must verify the exact temporary privilege membership state and rollback before approval. The newly added wrapper-specific five-case Node tests are authored but not yet independently run. Also the full-game accepted-race/Overview contracts remain missing. No hosted DDL or settings change and no original game modification is authorized.

## U5.02 - Management 008 disposable runner authored, pending owner native output

`tests/uraniusClockManagedPg17.mjs` now provides a **credential-free, locally disposable native PostgreSQL 17** verification of the separately SHA-pinned 008 management wrapper. Unlike the earlier successful 12/12 test of the original SQL, it creates a deliberately non-superuser `postgres` management account with independently granted ADMIN-only, no SET/INHERIT privileges. It tests temporary role grant, wrong role/project/ledger, forced rollback before and after DDL, exact grant membership restoration, RLS, reader denial, duplicate apply and cleanup. Its source parsed successfully and 10 structural guards passed, but it has not been executed with actual PostgreSQL yet. Static wrapper tests are committed (six cases) but a complete Node test run of those new cases is still pending.

Next owner action is one run of the static suite and native disposable management test from the existing Windows checkout, with the installed portable PostgreSQL 17 binaries. If it fails, repair the isolated runner or the wrapper while keeping all hosted assets unchanged. **Do not approve or apply 008 based on the earlier 12/12 unwrapped SQL result.** U5.02 remains BLOCKED; U5.03 IN_PROGRESS; 49/60 verified.

## U5.02 — native management wrapper blocker closed; hosted approval still outstanding (2026-11-23)

The owner has now run the review-only management wrapper in a **disposable PostgreSQL 17 cluster** with **12/12 PASS**, after **6/6 PASS** for the wrapper static tests. The previous “native wrapper not executed” blocker in earlier dated entries is resolved. Test coverage includes independent ADMIN-only permission, failed direct SET ROLE, protected transaction/ledger/membership rollback, successful role restoration, RLS and write denial, duplicate rejection and cleanup. Candidate and wrapper SQL SHA-256s remain unchanged.

A fresh hosted **read-only** check found seven exact migration hashes with no drift, no 008 clock, two managers, 200 riders, three stages and the expected management role state. Outstanding items: (1) explicit owner approval of target `sdtsivgtcaoaeoihcwzd` and exact pinned wrapper/SQL digests before hosted application, (2) separately reviewed post-commit rollback/retirement steps, (3) original full-game schema and accepted-entry race schedule/Overview integration. The Auth leaked-password protection warning is a separate security-setting issue, not permission to change the Auth configuration during clock migration. See `database/reconstruction/clock/008_HOSTED_APPROVAL_GATE.md`. Overall 49/60, U5.02 BLOCKED and U5.03 IN_PROGRESS.

## U5.02 — 008 hosted deployment complete; full-game contracts still blocked (2026-11-23)

Migration 008 has now been **applied and independently read back** in the isolated Uranius sandbox: ledger 8 with exact SQL SHA, frozen Season 1 singleton, 3 invoker functions, owner RLS, no anon/reader/player write grants, original management permissions restored, and all 2 manager mappings, 20 teams, 200 riders, 450 starters and 3 stage fixtures present. The earlier dated “008 unapproved/not installed” entries in this file are historical and superseded. Current authoritative status: `database/reconstruction/clock/008_DEPLOYMENT_STATUS.json`.

**Remaining blockers:** (1) post-install hosted A/B authenticated clock read and HTTPS negative-access smoke (localhost owner browser required), (2) `get_overview_race_schedule_v1` and accepted team-entry contract still missing, (3) complete original time progression, squad/calendar/Overview contract reconstruction and frontend wiring, and (4) the separate leaked-password-protection Auth security warning, which was not changed. U5.02 remains BLOCKED on full game contracts, U5.03 IN_PROGRESS, overall 49/60. No original production game changes or simulation/scheduler activation.

## U5.03 — live clock screen awaits narrowly scoped 009 reader permission and verified browser smoke (2026-11-23)

The isolated Uranius hosted clock 008 exists and is paused, but its deliberate ACL denies `uranius_smoke_reader` direct reads. The HTTPS adapter now has a new server-session-bound `GET /fixture/clock` and a minimal Game clock panel, using a validated read-only projection rather than browser-generated or fixture calendar dates. Without a separately approved read provider the endpoint returns HTTP 503 for verified managers, and the UI displays an accurate unavailable message; dashboard login and logout remain supported.

Proposed `009_clock_smoke_reader_REVIEW_ONLY.sql` would grant only `SELECT (season_number, month_number, day_number, is_paused)` to the existing restricted reader and extend the existing *owner predicate* clock SELECT policy to that role. It is **not deployed**. A candidate digest, 5 passing static reader contract assertions and a disposable PG17 test runner are in `database/reconstruction/clock/009_clock_reader_manifest.json` and `tests/uraniusClockReaderNativePg17.mjs`. The native test source parsed and its synthetic JWT serialization was checked, but a real PostgreSQL 17 rehearsal remains outstanding; there is no reviewed 009 management wrapper or owner authorization.

Current hosted read-only evidence: custom ledger 8, proposed 009 absent, clock singleton 1, two owners and 200 riders, smoke reader has no clock SELECT, `anon` has no clock SELECT, policy roles only `authenticated`. Do not set `URANIUS_CLOCK_READ_APPROVED=1` or run 009 on Supabase until a disposable native rehearsal, reviewed atomic wrapper/rollback and **separate explicit owner approval**. When allowed, verify the real A/B HTTPS clock access, logout replay and newly expanded 15 negative checks. The actual original Overview/Squad/Calendar and accepted-race schedule remain larger outstanding work.

Source and commands: `reference/U503_CLOCK_FRONTEND_READ_SLICE.md`. Overall progress 49/60; U5.03 IN_PROGRESS; U5.02 BLOCKED on broader source contracts.

## U5.03 — 009 native rehearsal completed; Node route 404 parsing regression pending rerun (2026-11-23)

Owner executed the prepared native clock-reader test in disposable PostgreSQL 17 and confirmed **21/21 PASS** and clean cleanup. This closes the native candidate 009 rehearsal blocker (not hosted approval). The companion Node tests returned **7/8**; the lone failure was the test helper attempting to `JSON.parse` an intentionally empty 404 response on an unauthorized `/fixture/clock?subject=...` URL. Patch `070346b1d5e30f9c08eaf98a04851543e76677c8` fixes the empty-body parser and asserts no reader call for the blocked query; isolated HTTP reproduction passed. Owner needs only rerun the updated Node suite, not the 21 native checks.

**Remaining:** corrected 8-case Node result; separate 009 atomic wrapper/rehearsal and approval; hosted A/B clock read/browser checks after 009; full Overview/Squad/Calendar source contracts. 009 remains review-only and absent from Supabase.

## U5.03 — 009 Node suite confirmed; management wrapper pending native rehearsal (2026-11-23)

Owner reran the repaired clock route and review Node suite and confirmed **8/8 PASS**; earlier empty-404 JSON parsing issue is resolved. The separate candidate 009 ACL/RLS disposable PG17 run remains **21/21 PASS**. Those two local test gates are now closed.

A new, SHA-pinned atomic `009_management_REVIEW_ONLY.sql` wrapper is committed, preserving all **four exact candidate SQL statements**, original non-superuser ADMIN-only membership, exact prior ledger/fixture inputs, owner-bound RLS predicate and restricted SELECT columns. Seven static checks passed in an isolated JavaScript harness, and `tests/uraniusClockReaderManagedPg17.mjs` parses successfully. **The wrapper-specific native PostgreSQL 17 rehearsal has NOT yet run**, and the new Node static suite needs its own test-runner execution. New native test must prove grant/policy rollback after injected failures, role membership restoration, owned/unknown reader behavior and clean temporary database deletion before approval.

Host remains unchanged (ledger **8**, no 009, reader and `anon` denied clock SELECT). No public Data API, authentication settings, original game, scheduler, or UI host settings changed. **Do not apply 009 or enable the clock read feature flag until owner gives explicit scoped approval after native wrapper verification**. See `database/reconstruction/clock/009_MANAGEMENT_REVIEW.md`. 49/60 verified; U5.03 IN_PROGRESS.

## U5.03 — 009 local native verification complete, only hosted approval and client acceptance remain (2026-11-23)

The owner confirmed the **009 management wrapper itself** passed **7/7 Node and 13/13 disposable native PostgreSQL 17 tests**. Earlier 21/21 native candidate and 8/8 session-route test gates also passed. In particular, forced transaction failures restored all temporary permissions, ledger and RLS policy; anonymous and unrelated managers remained denied. The previous "wrapper not native-tested" blocker is **closed** for the pinned candidate/wrapper hashes.

A fresh hosted **read-only** check independently found **8** migration entries, **009 absent**, no ledger drift, the one paused clock and intact original reader restrictions and independent ADMIN-only grant. Remaining **before hosted 009**: explicit owner authorization identifying the isolated project `sdtsivgtcaoaeoihcwzd` and the exact two SHA-256s, followed by just-in-time preflight and audited postflight. No simulation, clock progression, Auth setting or original-game change is part of the approval request.

Current documents: `database/reconstruction/clock/009_HOSTED_APPROVAL_GATE.md`, `009_ROLLBACK_REVIEW.md`, `009_clock_reader_manifest.json`. After a separately approved 009 installation, enable only the local optional clock read path and verify real A/B HTTPS session clock reads, logout and all 15 negative-access probes. The full original Overview, Squad, Calendar, accepted-race entry and engine contracts remain larger blockers; **49/60**, U5.02 BLOCKED, U5.03 IN_PROGRESS.

## U5.03 — hosted 009 reader permission installed; live two-manager HTTPS verification outstanding (2026-11-23)

The exact tested 009 atomic wrapper is **now installed in the isolated Uranius sandbox**, with read-only postflight confirming **9/9 exact migration ledger digests**, frozen game clock, four-column-only restricted server reader SELECT, mapped-owner RLS, no anonymous access or reader writes, original management role restored and synthetic team/rider/starter counts unchanged. The previous “not applied/approval pending” blockers are superseded for this specific installed migration. See `database/reconstruction/clock/009_DEPLOYMENT_STATUS.json` and `009_HOSTED_APPLICATION_REPORT.md`.

Remaining before announcing a working live dashboard: restart existing `run-uranius-hosted-smoke.mjs` on its validated local HTTPS listener with `URANIUS_CLOCK_READ_APPROVED=1`, then verify Manager A/B own-club dashboard and paused Season 1 clock, two independent sessions, logout replay and the full **15 negative loopback HTTPS** tests. A new protected test harness `tests/uraniusHostedClockAcceptance.mjs` accepts private terminal passwords and an exact loopback HTTPS target only; source passes syntax/static checks but no real session has yet been tested.

The rest of Project Uranius (real Overview, Squad, Calendar, accepted races, engine clock advancement, simulation) is not complete. U5.02 BLOCKED, U5.03 IN_PROGRESS, overall 49/60.

## 043BK.5 isolated review limitations (2026-12-05)

BK5 work is local and is not an owner-accepted or official engine release. Supported physical adapters require at least 24 starters, so smaller fields fail closed; the fixture demonstrates OTL carryover only from 25 to 24. BK1–BK4 do not emit DNF for this integration, so no DNF is synthesized. The 21-stage test is compact (2 km per stage), uses selected BK3/BK4 interactions, and does not establish full-length, production-sized, 100–200 rider, calibration, multiplayer synchronization, or official-results readiness. The refined BK5 stage-2 fixture produces an actual BK3 crosswind split and audits its sporting and readiness consequences, but does not establish full-size peloton behavior. Equipment performance percentages remain frozen synthetic inputs and component condition gates usability only; no dynamic performance decay, failure probability, or new durability rule is included. These are explicit scope limits, not permission to widen this package. The owner-verified baseline is 330/330 and formal checklist progress remains 49/60; the targeted refinements still need owner review/native verification.

## 043BK.6 full-scale acceptance blockers (2026-12-06)

### BK6-A investigation update (2026-12-06)

The BK4 base/review suites now pass 4/4. The earlier halt was caused by the suite's long CPU-bound runtime. A receipt hash optimization reduced the profiled suite from 311.85 s to 92.09 s with exact FNV-1a output compatibility; see `TEST_REPORT.md`. The 37-suite matrix, BK5 accounting and AH/BH checks, build, and exact-base TypeScript comparison have now completed. The 1 km 200-rider roster run and audit also pass after the optimization.

The BK6 topology gap remains real: the new 24-rider run naturally formed four active groups through three split events and audited one natural contact; a longer 20 km control also produced one contact only. No multiple-contact-in-one-tick, connected sequential contact, or natural eight-group acceptance is demonstrated. Full-distance stages, the >=3,000 km tour and BK6 acceptance groups 3/4 remain unrun/unimplemented. Keep the 330/330 owner baseline and 49/60 master checklist unchanged; do not claim BK6 acceptance or merge.

### BK6-B progress (2026-12-07)

The 48-rider cap fixture now naturally reaches eight active groups through seven audited splits. It has no contacts, so it does not close multi-contact acceptance. Rehashed omissions and forged contact time, membership, duplicated workload and terminal reserve are rejected. BK3/BK4/BK5 focused suites and the legacy tour suite pass 4/4 each; the complete 37-suite matrix was not rerun during this continuation.

A 100-rider 10 km mixed-surface profiling race passed audit/replay but produced a 322,352,798-byte receipt and took 230.2 seconds to independently audit and replay after 38.2 seconds of generation. The 100-rider full 100 km race generated in 204.6 seconds but its independent audit/replay exceeded a 15-minute total bound and was stopped. Manual working-set observations reached 355,938,304 bytes (339.5 MiB), not a sampled peak. No 150/200 km full-distance runs or Grand Tour were attempted. The exact-base TypeScript comparison has three fewer inherited diagnostics on review (2485 versus 2488); source-position/path-truncation changes remain and the compile is not clean. Sampled peak RSS is still unavailable; only phase snapshots/manual observations exist.

Still blocking BK6 acceptance: real same-tick disjoint contacts, sequential/chained physical contacts with recomputed trajectories and independent chronology audit, the 150/200-rider full-distance race matrix, a full audit-passing 100 km control, the full 37-suite rerun, valid peak process-memory measurement, reduced-field tour acceptance and the >=3,000 km 21-stage competition. Keep BK6 incomplete; owner baseline **330/330**, checklist **49/60**.

### Earlier investigation snapshot (superseded by BK6-A update above)

BK6 is incomplete. Explicit BK6 admission and short-distance roster checks exist, but required 100–250 km stages, 21-stage >=3,000 km tour, 8-group emergence, multiple-contact fixtures and full fatigue/recovery/equipment/resource/GC audits have not passed. The runner supports disjoint contact pairs only and fails closed on contacts sharing any group; it does not yet support independently recalculated sequential connected contacts. A 200-rider, 1 km synthetic flat run/audit did not complete within several minutes; 100- and 150-rider versions did pass audit. The full-size audit/performance target is therefore a technical blocker. A full BK4 suite stopped at group 3/4, full 37-suite and BK5/AH/BH regressions remain unrun, and full normalized TypeScript base/review comparison is missing. Full-project `tsc --noEmit` exceeded 2.5 GiB while running and was stopped; targeted TypeScript still reports inherited diagnostics. Peak process RSS, three-run controlled baselines, receipt size, and tour memory/performance were not measured. Keep branch isolated; do not merge or claim BK6 acceptance until these gaps are closed. Evidence: `TEST_REPORT.md` and `database/reconstruction/worker/043BK6_FULL_SCALE_PHYSICS_STRESS_IMPLEMENTATION_REVIEW.md`.


## BK6-B receipt architecture and 100 km audit gate (2026-12-07; supersedes the earlier 15-minute 100 km blocker)

Compact versioned echelon references, nested replay consolidation, numeric-key hash compatibility and corrected independent chronology are implemented and locally verified. The 100-rider/100 km synthetic stage now passes independent audit and deterministic replay. BK2, BK3, BK4 and BK5 focused acceptance each pass 4/4; legacy AH/BH tour passes 4/4; application production build, hash cases and whitespace pass. Exact-base TypeScript 5.9.3 diagnostic output differs slightly (base exit 1 / 2,488, review exit 2 / 2,485); it is not clean or exact parity. Detailed findings and measurements are in TEST_REPORT.md and the BK6 implementation review.

The 100 km audit gate is closed. No 150-rider or 200-rider full-distance stage or 21-stage BK6 Grand Tour was attempted. Same-tick multi-contact/sequential trajectory recomputation remains fail-closed and unverified, as do the larger-stage acceptance matrix and tour integration. The full 37-suite matrix was not rerun in this continuation. Keep owner baseline 330/330, checklist 49/60; do not merge or activate.

## BK6-B individual workload references and full-distance matrix (2026-12-07; supersedes prior full-distance blockers)

The BK6 receipt now uses `043BK6_compact_physical_workload_refs_v2`. Individual workload rows point to their canonical movement slices, which retain the full movement/weather/formation/surface witnesses once. The independent audit checks complete ordered references, rider/group/interval identity, workload arithmetic and energy deductions. Rehashed missing, duplicate, reordered, cross-group, cross-rider and forged-value attacks reject. Legacy expanded BK1–BK5 receipt paths remain the default outside BK6.

The 100-rider/10 km comparison and the full 100/100, 150/150 and 200/200 km stages all passed independent audit and deterministic replay. The 200-rider fixture also records a physical contact, crosswind splits, incident repair/helper pickup, non-neutral equipment adjustments, wet cobbles and three weather regimes. Its 503.6-second generation-plus-audit/replay time misses the handoff's provisional 120-second target; 945 MiB sampled peak RSS passes the 2 GiB target. The precise benchmark table and repeat commands are in `TEST_REPORT.md`.

Still blocking full BK6 package acceptance: multiple contacts in one tick and sequential/chained same-tick trajectory recomputation remain unsupported and unverified; the >=3,000 km 21-stage BK6 tour and reduced-field BK6 multistage continuation were not run. Do not mark the overall BK6 package or master-plan task passed. Owner acceptance remains 330/330 and formal checklist progress remains 49/60. No hosted/production system, merge, deployment or remote push was used.

### BK6-B contact verification step 1 (2026-12-08)

A controlled opening-state component now demonstrates two disjoint physical contacts in one tick using the real movement and contact solver. Independent component verification rejects omitted, duplicated, and reordered contacts and reconciles pair membership, remaining movement and energy. This is not a complete naturally formed race fixture and does not close the BK6 same-tick multi-contact acceptance requirement. Chained contacts remain unimplemented and out of scope for this step. Owner baseline remains 330/330; checklist remains 49/60.

### BK6-B contact verification step 2A (2026-12-08)

The production runner and controlled component now share candidate detection and disjoint-contact pair execution. The controlled two-contact result, exact tick-boundary behavior, finish exclusion, and forged membership/time/energy/duration/omission/duplicate/order controls pass the focused acceptance bundle and short BK6 controls. Independent auditing remains separately implemented. No full-race multiple-contact fixture is claimed; chained contacts remain out of scope. Owner baseline stays 330/330; formal checklist stays 49/60.

### BK6-B contact verification step 2B (2026-12-08)

The shared chronological scheduler now demonstrates a controlled A→B then merged-AB→C contact in one tick. Component contact events and movement/workload evidence pass local focused assertions. This does not resolve the full-race acceptance gap: chained receipt topologies are still rejected by the scheduler before receipt construction because the independent receipt auditors do not yet audit reused contact participants. Step 2C must add independent chronology and workload verification before complete-race chained receipts can be admitted. No natural full-race chain, full-distance benchmark, or tour was attempted. Owner acceptance remains 330/330 and formal checklist remains 49/60.

## BK6-B chained-contact integration blocker after Step 2C (2026-12-08)

The controlled BK3 sequential-contact component now has an independent chronology/workload audit, but complete-race sequential receipts remain intentionally fail-closed. The runner passes `allowSequential:false`. BK2’s full receipt audit expects all contact source IDs in the tick-opening topology, forbids consuming any source twice, and indexes only one movement row for each group identity. It cannot represent a merged group’s contact prefix followed by another contact and one final suffix. BK3’s independent chronology audit also reconstructs group exposure, splits and dropped cohorts from tick-opening state and does not transition those states through a merged group into the next contact. BK4 depends on both audit layers and remains fail-closed for chained incident contacts.

Next step to remove this blocker: implement an independently reconstructed per-tick transition ledger for BK2 (opening→contact prefix→merge identity→later contact prefix→final suffix), and adapt BK3’s exposure/cooldown/split cohort reconstruction to that ledger. Each transition must have nonoverlapping per-rider intervals and one tick-terminal reserve cap; then add rehashed omitted/reordered/forged-event receipts and mandatory deterministic replay before relaxing the fail-closed runner flag. Until then, only the controlled component audit is accepted. No full-race chained event or naturally formed chain is verified. Owner acceptance remains 330/330; formal checklist remains 49/60.

## BK6-B Step 2D remains blocked at full-race receipt integration (2026-12-08)

The controlled component’s absolute race-time/weather bug is fixed and covered by a nonzero-time chained contact across a changing weather boundary. A shared chronological receipt-row constructor now emits finalized contact prefixes and only surviving final suffixes, records group lifecycle times, and is used by both the runner and controlled component. The component auditor independently verifies those rows and cumulative workload. Full-race sequential receipts remain fail-closed because BK2's full receipt audit still expects tick-opening contact identities and BK3's full chronology audit does not transition exposure/cooldown/formation/split state through chained merges. BK4 remains excluded until its incident target lifecycle is separately admitted. Ambiguous simultaneous connected contacts stay rejected.

Legacy receipt parity against the required pre-refactor baseline `3563cbe2f95d1afa3fb911e85a9b0f53e0f89607` is restored and reverified after receipt-row refactoring: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. The one-ULP BK2 contact-position discrepancy was fixed by restoring the historical path arithmetic order. Step 2D.1 component receipt construction and independent audit pass; complete-race chained contacts remain fail-closed pending full BK2/BK3 audit integration. BK4 incident-related sequential contacts remain unsupported. No audit bypass or runner flag relaxation was introduced. Owner acceptance remains 330/330; formal checklist remains 49/60.

### BK6-B Step 2D.2A verification (2026-12-08)

The full race state transition now derives contact-created next-tick groups from `schedule.finalPaths`; processed intermediate merge identities are kept only in the chronological ledger. The finalizer reconciles each participating rider's opening reserve against contact-prefix plus surviving-suffix workload, applies exposure and finish state only through finalized movement, and handles exact tick-end contacts without a provisional suffix. The runner asserts no duplicate/lost rider membership and verifies terminal energy before advancing. Unaffected groups and valid split results continue through their finalized opening trajectory. The controlled sequential and disjoint components share this state committer and both return chronological group/lifecycle fields. Focused tests verify the intermediate merge is consumed, only the last merge survives, memberships are unique and terminal energy is consistent. The independent full-race BK2/BK3 auditors are not yet enabled for sequential contacts; production runner remains `allowSequential:false`. BK4 incident-chain contacts stay unsupported. Full-distance and Grand Tour work was not run. Exact pre-refactor hashes are reproduced by committed synthetic fixture tests: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. No owner acceptance or master task status changed; 330/330 and 49/60 remain.


## BK6-B Step 2D.2B audit status (2026-12-08)

The independent BK2 receipt audit now reconstructs creation, consumption, pursuit aliases, contact intersections and cumulative per-rider energy from chronological rows. Controlled sequential and alias tests use these actual rows and reject stale/consumed IDs, omitted/reordered events, false membership, duplicate workload and incorrect terminal reserves. BK3 crosswind exposure/formation/cooldown chronology still needs sequential-transition support, so complete-race sequential contacts remain fail-closed. BK4 incident chains remain out of scope. Owner acceptance remains 330/330 and formal checklist remains 49/60.

## BK6-B Step 2D.2C remaining full-race gate (2026-12-08)

The BK3 auditor now independently reconstructs crosswind recovery/exposure and cobble exposure across controlled chronological prefixes and merges, verifies alias-aware pursuit eligibility at actual group creation timestamps, checks local weather and formation/shelter evidence, and removes consumed intermediates from its active state. The controlled sequential, alias and nonzero-time weather fixtures plus adversarial checks pass. This does not authorize full-race chained contacts.

Remaining blockers before full-race sequential receipts: `auditCombinedGroupPursuitCore` still contains an earlier contact-position loop that measures merged-source slices from the tick opening instead of the source row's creation time. The later receipt-only BK2 chronology audit has correct row-relative solving, but the outer check must be corrected and validated first. BK3 split classification currently scans opening groups; the chronology path explicitly rejects split transitions on newly merged rows rather than accepting an unaudited split/cooldown transition. The race runner continues to pass `allowSequential:false`, and complete chained-receipt mandatory replay has not been demonstrated. BK4 incident-target chains remain fail-closed. Do not mark the BK6 package complete. Owner acceptance remains 330/330; formal checklist remains 49/60.

## BK6-B Step 2D.3 residual blocker (2026-12-08)

The two cited audit assumptions are corrected: outer BK2 contact geometry now uses each source trajectory's absolute overlapping interval and alias-resolved target; BK3 independently validates intermediate merge eligibility at creation time and removes consumed identities before forming next state. The runner's existing split policy is explicitly preserved: only opening groups are evaluated for splitting in a tick, while a newly merged group has no split witness until it becomes an opening group on the next tick.

Full-race sequential contacts remain disabled (`allowSequential:false`). No complete naturally chained BK6 BK3 race receipt has passed independent auditing plus mandatory replay; the exercised natural BK3 race contains one contact. Do not change the runner gate until a complete chained race receipt, adversarial independent audit, and deterministic replay all pass. BK4 incident-related chains remain unsupported and fail-closed. No full-distance benchmark was run. Owner acceptance remains 330/330; formal checklist remains 49/60.

## BK6-B Step 2D.4 blocker (2026-12-08)

The requested first complete BK6 BK3 chained race is not yet demonstrated. Twenty deliberately constructed 24-rider, 6 km, 30-second-tick variants were tried through the actual runner; nine were valid and produced zero physical contacts, and eleven failed fixture evidence validation. The existing valid 6 km stage still has three splits and one contact, at `288.45332321957073 s`; there is no second same-tick contact or chained participant.

Thus no full-race chained receipt reached `auditCombinedFullScaleReceipt`, and mandatory replay of such a receipt was not exercised. Leave `allowSequential:false` at `combinedSurfacePhysicalStage.ts:1068`. The exact guard is `participantWasMerged` with `!options.allowSequential` in `scheduleChronologicalContactPairs` at `combinedSurfacePhysicalStage.ts:887`; it raises `overlapping connected contacts require sequential independent audit support and remain fail-closed`. This is a deliberate safety gate, not evidence that the sequential full-race auditor passed.


## BK6-B Step 2D.5 blocker (2026-12-09)

The requested six-variant natural chained-contact attempt did not produce a same-tick contact involving a newly merged group. The existing 24-rider / 6 km receipt remains three splits and one contact at `288.45332321957073 s / 2.143899210124686 km`. In the contact tick, riders 0-3 (`g0:cobble:150`) were at `2.0249486488644033 km`, **118.950561 m** behind the target at contact. Their actual speed was `15.317663360603373 km/h`; the surviving merged path averaged `19.39086829336176 km/h` over the remaining `11.546676780429266 s`. The gap grew to **132.015000 m** by tick end, so the trajectories did not intersect and no sequential candidate reached the scheduler.

This group also has `pursuitEligibility.eligible=false`, reason `strong_crosswind`: local crosswind `18 km/h` exceeds the accepted `15 km/h` threshold. This denies active pursuit eligibility but does not prohibit incidental contact; the actual paths still miss. To catch by the tick boundary from the measured positions, the trailing group would need an average **56.477039 km/h** against its actual **15.317663 km/h** (a **37.086170 km/h** relative closing rate, versus an actual gap-increasing relative rate of about **-4.072 km/h**). That is not a small or defensible adjustment to this synthetic fixture.

Six valid variants were run, each through the actual race runner and its independent audit plus deterministic replay: cobble onset at 1.50, 1.75 and 2.00 km; a weak-cobble / stronger-climbing trailing cohort with a valid revised profile; reduced opening energy in the front group; and a late calm-weather interval. The first five had two splits and no contacts. The late-calm case had one ordinary contact at `287.8191747671308 s / 2.1438992101246894 km`, but no merge-participating contact. None reached the chained-contact fail-closed gate.

## BK6-B chained-contact full-runner gate — current status 2026-12-09

The shared scheduler and independent BK2/BK3 chronological audit foundations are present, but the actual canonical runner still supplies `allowSequential:false` (`src/race-engine/simulation/combinedSurfacePhysicalStage.ts:1068`). No complete full-scale BK3 receipt containing a sequential same-tick contact has passed both independent audit and mandatory deterministic replay. Keep the gate closed; BK4 incident chains also remain fail-closed.

The previous six-variant 24-rider / 6 km attempt established why the current fixture is not a candidate: the third group was 118.950561 m behind at the known contact, moving 15.317663 km/h versus the merged suffix's 19.390868 km/h, with the gap widening; its 18 km/h crosswind also exceeds the 15 km/h pursuit threshold. Do not repeat that search. A single replacement candidate has now formed the intended nested split ancestry but did not produce contacts: at 690–720 s, B was 1.118451122 km behind C and 5.544415095 km/h slower despite eligible weakening-wind pursuit; A was 0.821150344 km behind B and 4.684754717 km/h slower, with `target_not_front` eligibility. Both gaps widened during the measured tick. Exact positions, pace and test evidence are in `TEST_REPORT.md`. No second candidate will be tried in this assignment.

The bounded next step is to design a separately reviewed single A→B→C packet that yields genuine intersections within one tick, then run it through `runCombinedFullScalePhysicalStage`, independent full-scale audit, rehashed adversarial rejection and mandatory replay. Do not change the runner gate until that passes. No sequential integration or audit bypass was enabled; BK4 incident chains remain fail-closed. The Grand Tour wrapper results are recorded in `TEST_REPORT.md` and do not alter this blocker. Owner acceptance remains 330/330; formal checklist remains 49/60.

BK6-C.3B owner-provided Grand Tour evidence has been recorded separately. It does not alter this contact blocker or any acceptance count. Owner acceptance remains 330/330; formal checklist remains 49/60.

Keep `allowSequential:false` at `combinedSurfacePhysicalStage.ts:1068`. The specific scheduler safeguard at `:887` remains unexercised by these natural races; no chained receipt was constructed, independently audited, or replayed. Full-race sequential BK6 BK3 contacts therefore remain disabled, and BK4 incident-related chains remain fail-closed. Owner acceptance remains 330/330; formal checklist remains 49/60.

## BK6-B natural disjoint contacts — bounded blocker (2026-12-10)

Two fixed 48-rider mass-start variants preserved as audited negative controls produced no same-tick disjoint contacts. Candidate 1 formed one split; candidate 2 formed five. Candidate 2's canonical downhill speeds had both intended followers slower than their targets: C/A 33.632/43.768 km/h and D/B 16.870/21.948 km/h. A separate cap calculation for a saturated 5 m wet corner on a -20% grade gives 11.814/14.768 km/h for descending capability 0/100, but the measured D group's base pace remains 11.360 km/h against B's 16.782 km/h, so that candidate's follower cannot close. No third race variant was supported analytically, and no contact receipt was available for same-tick disjoint-event forgery tests. The direct generator regression rejects a same-opening immediate inversion; the existing equal-start rejoin, near-miss, tick-end and audited contact-boundary controls remain intact. Natural same-tick disjoint acceptance remains open. Sequential full-race contacts and BK4 incident chains remain fail-closed. Owner acceptance remains 330/330; checklist remains 49/60.

## BK6 full-scale performance target (2026-12-09)

The latest owner-native 200-rider / 200 km result passed independent audit, mandatory and standalone replay with 915 MiB peak RSS, but combined generation+verification time is **207,574.8 ms**, above the provisional **120,000 ms** target. A local bounded optimization reduced median 100-rider / 10 km audit+replay time by 35.8% with unchanged receipt size and audit invocation counts. This short profile does not establish that the 200-rider time target is now met. The exact owner-native rerun command is in `TEST_REPORT.md`; no 100–200 km run was repeated here. No Grand Tour was rerun. Owner acceptance remains 330/330 and formal checklist remains 49/60.

Owner-native optimized rerun subsequently passed the provisional performance targets: 200 riders / 200 km combined processing **101,034.5 ms**, sampled RSS **951 MiB**, with independent audit, mandatory and standalone replay all successful. The owner supplied exit code 0 and unchanged 219,095,283-byte receipt. The time/RSS blocker is closed; see the latest correction section in `TEST_REPORT.md`. Equality key-enumerability and CRLF-aware whitespace checks were corrected locally. No full-distance rerun was performed for those corrections.

## BK6-B analytical contact feasibility update (2026-12-09)

The frozen 24-rider / 6 km candidate was measured from the first movement intervals following both natural splits. At 30–60 s the first dropped 16-rider cohort starts level with C and ends 0.133968 km behind (21.929040 versus 38.005200 km/h). At 60–90 s, B starts 0.133968 km behind C and is 8.237669937 km/h slower; the gap grows to 0.202615249 km. A starts level with B, is 5.280960 km/h slower, and ends 0.044008 km behind. Thus neither B→C nor A→B can be the first contact in this state. For the hypothetical second step, canonical combined speeds also have A slower than BC and AB slower than C across the documented terrain/surface samples and energy endpoints. `target_not_front` remains only an active-eligibility reason; no contact restriction was attributed to it.

No additional full-race candidate was run because the analytical prerequisites failed. The ordinary candidate receipt still passes independent audit and mandatory replay. This does not prove that all admitted rosters/courses are infeasible; a specifically calculated positive relative-speed condition on a close gap is required before authorizing another candidate. The BK6 sequential runner remains fail-closed and BK4 incident chains remain disabled. Owner acceptance remains 330/330; formal checklist remains 49/60. See `TEST_REPORT.md` for calculations and exact reproduction commands.

## BK6-B controlled canonical contact integration (2026-12-10)

The existing successful four-group disjoint and three-group chained fixtures now run through the canonical BK3 full-race loop from strictly validated test-only opening groups. Both produce the expected two contacts in the first tick, continue to full course classifications, pass independent BK2/BK3 audit and mandatory replay, and reject rehashed omitted/reordered/forged contacts. The test process also verifies crosswind exposure, shelter, later splits and cooldown state. This is controlled runner-integration evidence; it does **not** satisfy natural full-race chained-contact acceptance. `runCombinedFullScalePhysicalStage` continues to use the fail-closed sequential policy, and BK4 incident chains remain closed. No speculative natural-race fixture loop remains in the focused BK6 acceptance test. Owner acceptance remains 330/330 and formal checklist remains 49/60; see TEST_REPORT.md.

## BK6-B one fixed natural candidate review (2026-12-10)

The focused BK6 offline suite now rejects unknown controlled contact modes at runtime and rejects controlled acceptance envelopes in the ordinary full-stage audit. One deterministic 24-rider / 6 km mass-start candidate passed the normal independent full-stage audit and mandatory replay. Two legitimate severe-cobble splits formed A -> B -> C pursuit ancestry. A then naturally caught B at **112.984467 s / 0.818569 km**. The second intersection did not occur: C was at **0.921336 km** when AB formed, a **0.102768 km** gap. AB closed at **2.2215 km/h**, but just **0.078664 km / 19.121 s** remained before the profile became flat; the maximum closure was **0.011800 km**, leaving **0.090968 km**. On the flat, the canonical wet-road constrained speeds equalized at **18.6952 km/h**. No second candidate was attempted. The sequential BK6/BK3 runner remains fail-closed, and BK4 incident chains remain closed. Legacy receipt hashes and authority rules are unchanged; owner acceptance 330/330, checklist 49/60.

## BK6-B early gap-compression follow-up (2026-12-10)

The equal-opening detector correction was verified on the existing early-corner packet. Groups began level at 0.264160 km, separated by 0.835 m, then physically rejoined at 32.683966 s / 0.276845 km; the normal independent audit and mandatory replay passed. Candidate 2 preserved its two splits and passed audit/replay but produced no contact; B–C still had 45.243 m at tick end, while A–B had a 2.121 m gap and was slower on average. No third candidate was attempted. This demonstrates missed single-contact correction, not a sequential-contact chain. The BK6/BK3 sequential-chain gate remains fail-closed; BK4 chains remain fail-closed. See `TEST_REPORT.md`. Owner acceptance remains 330/330; formal checklist remains 49/60.

## BK6-B contact boundary hardening (2026-12-10)

The BK6 equal-opening branch now rejects any positive opening-position inversion, however small, while retaining exact equal-start physical separation and later intersection. The existing rejoin and no-rejoin full-stage fixtures pass independent audit and mandatory replay. Rehashed immediate-contact and position-inversion forgeries and omission of the corrected natural contact are rejected independently; exact tick-end contact and near-miss controls pass. BK2/BK3/BK4 suites pass 4/4 each and the legacy BK2/BK3/BK4 hashes remain exact. This does not resolve the natural sequential-chain blocker: no full-race same-tick chain was demonstrated, so public sequential contacts stay disabled and BK4 incident chains remain closed. Owner acceptance remains 330/330; formal checklist remains 49/60. See TEST_REPORT.md.

## BK6-B natural sequential-contact bounded completion attempt (2026-12-10)

The BK6 equal-opening detector now fails closed instead of silently skipping a positive opening inversion. Three analytically selected mass-start course transitions preserved the 30 s and 60 s cobble splits, formed three groups, classified all 24 riders and passed ordinary independent receipt audit plus mandatory replay. The best case caught C-to-B at 86.111334 s / 0.625349 km, then merged BC remained 36.590 m behind A at tick end with only 3.889 s left; it caught A later at 163.787277 s in a separate tick. The other cases retained 42.839 m and 35.938 m at their first-contact tick ends. No same-tick natural contact chain was demonstrated; public sequential support remains disabled. Natural same-tick disjoint contacts are a separate remaining acceptance gap; only the controlled disjoint runner fixture is verified. BK2/BK3/BK4 remain 4/4 and legacy hashes are exact. No full-distance or Grand Tour run. Owner acceptance remains 330/330; formal checklist remains 49/60. See TEST_REPORT.md.

## BK6-B final contact architecture status (2026-12-10)

The ordinary full-scale runner now supports sequential scheduling only when frozen evidence explicitly selects `bk6_bk3_sequential_contacts_v1` and `physicalMode` is `bk3`. The same setting is used by generation, independent BK2/BK3 chronology auditing and mandatory replay; it is bound by the evidence digest. Unknown selectors and BK4 use are rejected. Controlled opening groups remain available only through the dedicated test acceptance envelope, which the ordinary full-stage auditor rejects. The normal BK6 receipt schema is unchanged. BK4 incident/helper sequential chains remain closed.

The mode was exercised on an ordinary validated 24-rider mass-start packet and passed complete classification, independent audit and replay. That race produced one contact across separate ticks, not a chained same-tick contact. Controlled canonical fixtures continue to verify two disjoint contacts and a two-contact sequential chain, each with subsequent ticks, complete classification, independent audits/replay and adversarial tamper rejection.

**Remaining original acceptance gaps:** natural mass-start two-disjoint-contacts-in-one-tick and natural mass-start sequential chain have not been demonstrated. These are not claimed as passed. Ambiguous simultaneous connected events remain fail-closed. Controlled canonical four-contact saturation and rehashed fifth-contact rejection are now verified; see the latest `TEST_REPORT.md` section. No BK6 acceptance count or checklist status changes: owner acceptance remains **330/330**, checklist **49/60**. BK4 chained incidents remain fail-closed.

## BK6 final acceptance preparation gaps (2026-12-11)

Full-distance and Grand Tour owner-native results are recorded in `TEST_REPORT.md`. The retained Grand Tour evidence directory, manifest, successful completion marker, 21 canonical stage report hashes, ordered ledger links and logical SHA-256 were verified without rerunning the tour. The explicit BK6/BK3 selector also passed the ordinary 100-rider/100 km mass-start generation, audit and mandatory replay path.

The paired full-distance 100 km comparison is complete: default and explicit-selector receipts match in all fields except the selector and dependent digests; both passed independent audit, mandatory replay and standalone replay. See the latest `TEST_REPORT.md` evidence.

Natural mass-start same-tick disjoint contacts and natural mass-start sequential contacts remain unproven. Controlled canonical races demonstrate both, including four-contact saturation, but do not close the natural-race requirement. A rehashed fifth event is rejected at the configured bound. BK4 sequential incident chains remain fail-closed. Do not mark BK6 fully accepted or change 330/330 owner acceptance or 49/60 checklist progress; final acceptance is for owner review.

## BK6 final acceptance evidence refresh (2026-12-11)

Final targeted BK6 controls passed, including ordinary 100 km selector parity, the 150 km mountain stage, controlled four-contact saturation and explicit fifth-contact rejection. The latest owner-native sequential-selector benchmark and retained Grand Tour evidence are recorded in TEST_REPORT.md. Exact-base TypeScript diagnostics: 2,488 at original merge-base da62e83cbe349b6d0416ff096958e08d2c38750f, 2,485 current; full normalized multiset has zero additions and three inherited BigInt-literal diagnostics removed. The previous 2,560 figure used an earlier base/comparison and is superseded. The TypeScript build remains non-clean due 2,485 inherited messages.

Still open for owner review: natural mass-start same-tick disjoint contacts and natural mass-start sequential contacts. Controlled canonical same-tick contact evidence is not substituted for those natural race requirements. BK4 sequential incident chains remain fail-closed. No scope or acceptance-count change: owner 330/330, formal checklist 49/60.
## BL3C tactical model authorization update (2026-12-12)

Owner authorization now permits new bounded synthetic BK6 tactical models. The prior BL3C.2 blocker is superseded as an authorization barrier. Implementation remains gated on a complete audited model. The first proposed model is the one-tick `effort` command documented in `database/reconstruction/worker/043BL3C_TACTICAL_PHYSICAL_MODEL_SPECIFICATION.md`; attack/chase/follow/support remain unsupported until their own models and audits pass. No tactical command is yet claimed as accepted by BK6. Owner acceptance remains 338/338; checklist remains 49/60.

## Interactive tour/AI prototype boundary (2026-12-14)

The new local `tour3` prototype is playable through three separate, independently audited 4 km stage receipts with local persistence, stage selection/carryover, tactical commands and cumulative classifications. `quick-ai` lets one human manager race a deterministic synthetic opponent. Focused integration and local app bundle checks pass; no overall BL5/BL6 acceptance is claimed.

Remaining gameplay blockers: no sporting OTL calculation or abandonment lifecycle (a non-finisher is recorded as DNF and excluded from subsequent rider selection); no actual non-finisher was produced in the short tour acceptance. The tour fails closed if a team has fewer than two selected finishers. Multi-stage equipment/resource continuity and original-rule financial settlement are not implemented. Rewards remain explicitly synthetic. Realistic-distance interactive 100/150/200-rider fields and genuine ITT remain unverified. Formal progress stays 49/60 and owner acceptance stays 338/338.

## 2026-12-14 condition carryover refinement

The one-manager AI tour now carries energy and fatigue between its tested BK3 stages and recovers across the overnight date boundary. It uses existing offline review fatigue/night calculations plus one explicitly synthetic energy-recovery coefficient (0.45 energy per recovery point, capped at 100). A versioned receipt/evidence-bound condition packet is transactionally stored with result finalization, independently re-derived before the next stage starts, and restored across a process restart between stages. A rehashed energy forgery is rejected. This supersedes the earlier statement that fatigue/recovery carryover is absent for the tested tour. Remaining: actual OTL/abandonment fixture, non-finisher workload carryover, equipment/resource continuity, realistic-distance multi-stage competition, ITT and original financial-policy settlement. No completion or acceptance count was raised; formal checklist remains 49/60 and owner acceptance remains 338/338.

Follow-up: launcher option 7 and the end-to-end single-manager AI tour pass, including deterministic AI selection/commands and restart recovery. Option 6 remains two-human tour. Short-distance audited BK6 AI races pass at 20, 50, 100, 150 and 200 riders; a 50-rider three-stage AI tour passes with stage-2 restart recovery. A pre-fix 50-rider/100 km attempt exposed unbounded checkpoint-history storage (5.13 GB SQLite at tick 371) and a nonrenewed session lease. The lease now renews each tick; checkpoint history is pruned transactionally to the latest two versions. After that fix, a 50-rider/100 km flat AI race completed 474 ticks, classified 50/50, and passed independent audit, mandatory replay and one applied AI effort command in 832.3 seconds. It used a 31.9 MB checkpoint, 235.8 MB SQLite store, and sampled peak RSS 1,177.3 MiB. This is a demonstrated realistic distance but is slow; realistic-distance interactive runs at 100/150/200 riders are not yet verified. Persistent fatigue/recovery, OTL/abandonment, cross-stage condition and equipment/resource carryover, ITT and original-policy finance remain open.

## 2026-12-14 persistence optimization and realistic tour completion

The preceding incomplete-tour claim is historical and is superseded by current test evidence. A measured 50-rider, 4 km profile isolated repeated full campaign reads, accumulated event-history scans, and full checkpoint reconstruction as the main persistence costs. The updated path uses compact archived checkpoints, a transactionally written/digest-verified per-tick journal, periodic full checkpoints, indexed tick-local command/event queries, and bounded checkpoint-history retention. Across repeated 23-tick profiles, mean tick HTTP latency fell from **516.41 ms to 46.02–46.30 ms**, SQLite transition time from **2,030 ms to 77.83–87.57 ms**, and max checkpoint JSON from **1,792,095 to 43,780 bytes**. Abrupt process-loss recovery and stage restart recovery passed without bypassing BK6 restore, audit, or replay.

The actual 50-rider playable 400 km AI tour passed: 100/160/140 km, 1,927 ticks, stage tick counts 474/804/649, independent receipt audit and mandatory replay on all stages, stage-2 restart recovery at tick 2, and 44 final GC riders after six actual OTL exclusions. Peak sampled process RSS was 1,568.8 MiB. Full per-stage times, database/journal/receipt sizes, AI command counts, and qualifications are in `TEST_REPORT.md`. Offline 37-suite matrix passed 37/37; playable local suites 16/16; quick AI fields 20–200 riders; historical hashes 3/3; build/translations passed; exact-base TypeScript was 2,485/2,485 with zero normalized additions/removals and no changed-file diagnostics. TypeScript remains non-clean. Formal checklist **49/60** and owner acceptance **338/338** are unchanged.

Remaining: full-distance 100/150/200-rider races, playable-tour equipment/resource continuity and mechanical incident carryover, abandonment distinguished from DNF/OTL, ITT, original financial policy, and final BL5/BL6 acceptance. The 400 km scenario was 50 riders, not a full-scale 100–200 rider stress tour. No merge or owner acceptance was performed.

## Historical 2026-12-14 OTL/singleton status (superseded by persistence/tour result below)

The subsequent OTL refinement supersedes the stale statements above that no sporting OTL fixture exists and that every team requires two eligible riders. A frozen synthetic 0% tour time-limit test produced two actual OTL results, and both riders remained excluded from stages 2/3 and cumulative GC; the default 5% 50-rider AI tour also had stage OTL counts 3/2/0 and finished with 45 GC riders. A genuine one-rider BK6 continuation passed independent audit and replay. These results do not verify original time-limit policy, equipment/resource continuity, or a full-event singleton tour. The realistic 400 km, 100/160/140 km three-stage launcher profile was attempted with 50 riders but stopped during stage 1 at tick 325 after approximately ten minutes due to local per-tick persistence throughput; the full realistic tour is not accepted. Short 20–200 rider races and a 50-rider 4 km three-stage AI tour do pass. ITT, original financial settlement, and realistic-distance large-field/multistage execution remain open. No completion count changes: 49/60 and 338/338.

## 2026-12-14 playable-persistence and realistic-tour result

The earlier reported persistence failure and incomplete 400 km attempt are superseded by the completed run and optimized profile in `TEST_REPORT.md`. The 50-rider/4 km profile reduced tick endpoint mean from 516.41 ms to 46.02 ms, transition transaction aggregate from 2,030 ms to 77.83 ms, and largest compact checkpoint from 1,792,095 to 43,780 bytes. Every completed tick remains in the transactional digest-verified journal; resume re-expands and validates it through standard BK6 restoration/auditing.

The 50-rider one-human/AI 400 km event (100/160/140 km) completed in 1,927 ticks with 44 final GC riders, six actual OTL exclusions, stage-2 restart recovery at tick 2, and independent receipt audit plus mandatory replay for each stage. Maximum sampled RSS was 1,568.8 MiB. The current offline matrix passed 37/37, playable store/HTTP/results/config/reset suites 16/16, historical receipt hashes 3/3, production build and translation validation, and exact-base TypeScript diagnostic parity (2,485/2,485, no normalized changes). Full TypeScript remains non-clean; checklist 49/60 and owner acceptance 338/338 are unchanged.

Outstanding: realistic full-distance 100/150/200-rider races; equipment and durable resource carryover within the playable tour; abandonment distinct from DNF/OTL; ITT; original financial policy; final BL5/BL6 acceptance. The 400 km result is a 50-rider event and does not close full-size realistic-field testing. No merge or owner acceptance occurred.

## 2026-12-15 recovery and field-scale status

The outstanding 100/150/200-rider full-distance field blocker above is superseded by `TEST_REPORT.md`'s completed playable race evidence: 100 riders/150 km, 150 riders/160 km and 200 riders/180 km each classified the full field through the local HTTP/SQLite path, mid-race restart, independent BK6 audit and mandatory replay. The 200-rider checkpoint/journal persistence change retained the same receipt and journal bytes while reducing SQLite+WAL, persisted checkpoint size and sampled peak RSS. It did not improve total run time, and the final 200-rider verification request took over nine minutes. Concurrent testing covers two separate 20-rider quick races only; full-distance concurrent capacity remains unknown.

Still blocked/open: persistent equipment condition and consumable/resource continuity in the playable tour; abandonment as a distinct result; individual time trials; recovered original professional financial policy; responsive large-field live playback; and final BL5/BL6 acceptance. Existing energy/fatigue carryover uses a disclosed synthetic recovery coefficient and reviewed non-authoritative fatigue/recovery adapters. No production or hosted service was used. Formal checklist remains 49/60; owner acceptance remains 338/338. No package acceptance or checklist PASS is implied by these stress tests.

Post-fix 100-rider/150-km verification (2026-12-15): revalidated after checkpoint/fencing changes; 100/100 classified in 713 ticks, six splits, zero contacts/incidents, independent audit/replay and restart recovery passed. Runtime 282.8 s, SQLite+WAL 344,774,704 B, sampled peak RSS 2,234.5 MiB. Receipt-bound local database and result manifest retained under `.uranius-local/professional-field-100-dc3a8b03-2af9-4130-bfb3-f53a6edec8d7`. Details and hashes in TEST_REPORT.md.

Post-fix 150-rider/160-km verification (2026-12-15): revalidated after checkpoint/fencing changes; 150/150 classified in 762 ticks, seven splits, zero contacts/incidents, independent audit/replay and restart recovery passed. Runtime 591.96 s, SQLite+WAL 560,089,584 B, sampled peak RSS 2,833.6 MiB. Receipt-bound local database and result manifest retained under `.uranius-local/professional-field-150-7d5f9ee0-a3d1-4239-936f-060dc469e05e`. Details and hashes in TEST_REPORT.md.

## 2026-12-15 BK4 playable-tour continuity correction

The prior open statement that BK4 incidents were not integrated into a multistage playable path is superseded for the narrowly tested `tour3-incident` scenario. A three-stage BK3/BK4/BK3 local tour passes actual BK4 onset/repair, checkpoint restart during stage 2, one repair-kit consumption, condition damage/repair carryover into stage 3, independent receipt audit/replay, and rehashed carryover rejection. The synthetic incident policy is frozen and clearly disclosed. The BK4 stage refuses tactics; BK4 tactical execution is not supported. The fixture does not establish realistic-distance BK4 multistage performance, manager-selectable repair/replacement, broad equipment replacement policies, or full BL5/BL6 acceptance.

Still open: abandonment as a distinct outcome from DNF/OTL, standalone and multistage ITT, AI decision instrumentation and the stage-3 no-command diagnosis, asynchronous/recoverable terminal verification, original financial policy, complete mandatory regression matrix, and full acceptance. Exact-base TypeScript remains non-clean but this task comparison has 2,485 diagnostics on both sides with no normalized delta. Formal checklist remains 49/60; owner acceptance remains 338/338.

## 2026-12-15 AB-01 lifecycle contract milestone

AB-01 adds and tests a versioned digest-bound active/finished/withdrawn lifecycle state with boundary monotonicity, deterministic simultaneous ordering, reason validation, duplicate prevention and terminal-state non-reentry. The full BK6 group/workload/audit/checkpoint/replay integration and playable abandonment flow are still pending AB-02 through AB-04; do not describe abandonment as playable or physically integrated yet. ITT is also not implemented. Formal checklist remains 49/60 and owner acceptance remains 338/338.

## 2026-12-15 AB-02 boundary of completion

Canonical BK6/BK3 withdrawal now affects physical group membership, movement, workload, energy, crosswind exposure and tactical eligibility. BK4 withdrawal remains rejected because incident target/helper lifecycle interactions are not yet independently specified in the receipt auditor. Opt-in receipts are emitted, but the normal full-scale auditor intentionally refuses them until AB-03 implements independent event/membership/workload reconstruction and deterministic replay. Creating an ordinary or archived checkpoint from a lifecycle-enabled session also fails closed; the checkpoint schema and restoration validator are not yet lifecycle-aware. Playable sporting differentiation (abandonment vs DNF/OTL), multistage exclusion and restart recovery remain AB-04 work.

The dependency-junction access issue is resolved locally without changing the preserved sibling junction: lockfile dependencies are installed inside this worktree using offline npm. Fresh production/local sandbox builds, 18 focused store/server tests and exact legacy receipt hashes 3/3 passed. A duplicate per-tick checkpoint-size serialization was removed; profile samples are recorded in TEST_REPORT.md and show no material speedup. Professional-distance 100/150/200-rider races have completed with audit/replay, but the 200-rider terminal verification still causes a long synchronous request. Equipment/resource continuity, distinct abandonment, ITT and original financial policy remain open. No full matrix rerun or TypeScript comparison was performed for this JS-only instrumentation change. Formal progress remains 49/60; owner acceptance 338/338.

## 2026-12-15 playable tour continuity update

Short-tour consumable inventory and equipment-condition wear now carry between BK3 stages through a versioned, receipt/evidence-bound synthetic ledger, independently reconstructed from physical movement and transactionally persisted with stage completion. Consumable multipliers affect canonical BK6 energy. Equipment condition now affects BK3 tour capability through the existing 043AL score mapping: `clamp((mean condition - 100) * 0.2, -20, 0)` percentage points, with the coefficient/version frozen in evidence. Both pristine and worn short BK3 receipts independently audited/replayed and differed physically; the BK4 wrapper compatibility control also passed. All these inventory/wear/performance parameters are synthetic. No repair/replacement or BK4 incident-to-multistage lifecycle is implemented. Distinct abandonment, ITT, original financial policy, and 200-rider terminal audit responsiveness remain open. Full regression matrix, professional-distance benchmarks and Grand Tour were not rerun. Exact-base TypeScript remains inherited/non-clean; latest rerun is 2,485 diagnostics on both base and review with zero normalized delta. Progress stays 49/60 and owner acceptance 338/338.

## AB-03 status (2026-12-15)

The AB-02 statement above that lifecycle receipts and checkpoints remain fail-closed is superseded for the versioned BK6/BK3 path: independent receipt auditing, checkpoint validation/restoration and mandatory full deterministic replay now pass the focused AB-03 evidence. Lifecycle remains unsupported for BK4 because incident/helper transitions are not independently reconciled. AB-04's narrow playable BK3 abandonment flow has since passed focused end-to-end acceptance; see the update below. No broad regression matrix or TS parity comparison was run for AB-03; do not infer those gates passed. No checklist status or owner acceptance count changes (49/60; 338/338).

## AB-04 status (2026-12-15)

The opt-in `tour3-abandon` BK6/BK3 playable scenario passed focused acceptance: request/checkpoint recovery across a server restart, idempotency and authorization, physical audit and replay, distinct `abandoned` status, permanent later-stage exclusion, singleton/team continuation, and final GC exclusion. This closes only the narrow playable BK3 path. BK4 lifecycle remains fail-closed; complete standalone/multistage ITT, broad regression and exact-base TypeScript gates remain open. Counts remain 49/60 and 338/338.

ITT status (2026-12-16): the versioned ITT schedule contract, canonical BK6/BK3 staggered physical paths, independent ITT receipt audit, deterministic replay, and checkpoint restoration now pass focused acceptance. Standalone playable ITT and ITT-stage tour integration remain open under ITT-04. This does not change acceptance counts.

ITT-03 update: the normal full-scale auditor now independently reconstructs ITT physical rows and lifecycle transitions, validates command and receipt evidence, and performs mandatory deterministic replay. Versioned ITT checkpoints retain start progress, physical histories, waiting/finished/withdrawn states and tactical history; restoration independently validates the prefix. Playable ITT selection and tour-stage integration remain ITT-04 work.

ITT-04 update (2026-12-16): the standalone short ITT and three-stage AI tour with an ITT middle stage now pass focused playable acceptance, including restart recovery, applied effort, elapsed-time stage results and cumulative GC. The two older statements above that standalone and tour ITT are still outstanding are superseded for these short BK3 scenarios. Professional-distance ITT, 37-suite/final integration gates, production/translation build validation and exact-base TypeScript parity are still outstanding. Owner acceptance remains 338/338; formal checklist remains 49/60.

AI trace update (2026-12-16): short-tour stage 3 produced two applied effort decisions with four of four evaluated AI riders above the frozen local threshold. The prior 400 km stage-three no-command observation remains unexplained; its decision trace was not retained, and this work did not rerun that tour. The 200-rider terminal verification still runs synchronously, so recoverable asynchronous final verification remains outstanding. These focused results do not change owner acceptance or checklist progress.

FV-01/FV-02 update (2026-12-16): the local playable BK6 server now stores a unique digest-bound verification job/candidate receipt transactionally at physical completion, runs independent audit plus mandatory deterministic replay in a worker thread, and exposes persisted queued/running/verified/failed status. Campaign receipt publication, sporting finalization, settlement and tour progression wait for `verified`. Restart requeues interrupted jobs; failures remain visible and block results. Focused asynchronous pass/recovery/failure, final-schema HTTP/store (13/13), short AI/OTL tour, BK4 incident tour, standalone/tour ITT, abandonment, concurrent 20-rider, local bundle build, and historical hash (3/3 exact) controls passed on this version. This supersedes the older note that the playable terminal audit is synchronous. Large-receipt terminal serialization/persistence still happens synchronously and needs measurement; full-size asynchronous responsiveness, professional-distance ITT, 37-suite matrix, exact-base TypeScript parity and final integrated acceptance remain open. No full-distance race or Grand Tour was rerun. Counts remain 49/60 and 338/338.

FV-03 update (2026-12-16): schema v6 distinguishes retryable worker/runtime/commit failures from terminal audit or evidence-integrity rejection. Same-job retry is authenticated, digest-checked, idempotent, and reruns the complete auditor/replay; v5 unclassified failed jobs migrate conservatively to evidence-rejected. The injected technical-failure/restart/retry control, tampered-evidence refusal, repeated retry, authorization and exactly-once settlement tests passed within **14/14** async/HTTP/store tests. Playable AI/OTL, incident, ITT, abandonment, concurrent-session controls and sandbox bundle build passed again. Old FV-01/FV-02 “no retry API” limitation is superseded. FV-04 terminal persistence profiling, professional-distance ITT, full 37-suite matrix, exact-base TypeScript comparison and final integrated acceptance remain open. No Grand Tour or full-distance race was rerun. Counts remain 49/60 and 338/338.

FV-04 profile update (2026-12-16): a serial complete 4 km BK6 AI field run at 20/50/100/150/200 riders measured physical finish, final HTTP request, terminal persistence/serialization, worker audit+mandatory replay, state-poll latency, receipt/DB bytes and RSS. At 200 riders: final request 423 ms, transaction/persistence 64 ms, receipt serialization 13 ms, worker audit+replay 6.0 s, slowest state poll 85 ms, sampled RSS 430 MiB. No material responsiveness fault was observed in this short fixture and no speculative optimization was made. Realistic-distance 200-rider async verification remains unmeasured; historical pre-FV terminal audit exceeded nine minutes. ITT-05 (20/40 km), updated realistic tour with stage-three AI trace, the complete 37-suite matrix, exact-base TypeScript rerun, and the final 11-requirement evidence review remain open.

## 2026-12-16 final-gate status after ITT and realistic tour verification

Professional BK6 ITT passed at 20 km with fields 20/50/100/150/200, and at 40 km with fields 20/50. Each race passed staggered-start, no-drafting, withdrawal, command, process-restart, independent audit and mandatory replay checks; per-run resource metrics and retained evidence paths are in TEST_REPORT.md. The initial test found and corrected the ITT checkpoint group-cap mismatch; ordinary mass-start cap behavior remains unchanged.

The updated 50-rider 400 km AI tour passed current async final verification with six permanent OTL exclusions and stage-2 restart. The stage-3 trace contains 324 energy-threshold decisions (all observed energy <=17.1253 against threshold 35), explaining zero applied stage-3 commands without indicating a scheduling or authorization failure. Do not force tactical actions at depleted energy.

Still outstanding: current full 37-suite regression matrix, final exact-base TypeScript diagnostic comparison, final production/translation gate, and full 40 km ITT at 100–200 riders. 200-rider/180 km async final-audit responsiveness was not rerun. TypeScript remains inherited/non-clean; latest historical parity is 2,485/2,485 with zero normalized delta. Financial policies remain synthetic pending the private award configuration and original function-body evidence. No owner/checklist count changes (338/338; 49/60).

## 2026-12-17 — Private sandbox disposition

U5.08 passed local end-to-end testing. Formal acceptance is 50/60. Ten requirements remain. See the latest review table in the BL5/BL6 implementation review. The professional ITT distance progression, 37 physics suites, build, translations, 28 local gameplay checks and normalized base diagnostics no longer block local review.

The final physical request still occupies the server for seconds before asynchronous verification takes over. The observed time includes physical finalization, receipt creation and the durable transition. The worker does not make that request asynchronous. A reliable unattended multi-host service and approved latency and resource limits remain unproven.

Original finance is independent of playtesting. Required evidence includes the exact owner-private 13,541-byte snapshot covering 10 categories, 40 prize buckets, 281 ranking rows and prize tax configuration, deployed definitions of generate_race_prize_awards_v1 and race_engine_pay_prize_awards_v1, race-specific fund inputs, ordinary beneficiary and eligibility rules, transaction codes and tax semantics. Supply redacted schema/configuration evidence privately. No live account, player or transaction data is needed. No hosted database was queried. Sandbox credits and equipment coefficients remain synthetic.
