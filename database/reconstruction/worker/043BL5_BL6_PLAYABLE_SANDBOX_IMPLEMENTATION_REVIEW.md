# 043BL.5 / BL.6 — Private playable sandbox implementation review

Status: local review implementation; not merged or deployed.

## 2026-12-13 accelerated-playability continuation

The fast 4 km quick race remains available unchanged as the default fallback. This continuation adds startup-selected flat (100 km default), mountain (160 km), and mixed-terrain (140 km) road scenarios on the same BK6/BK3 runner, with an optional 100..250 km distance. The scenario review tests construct and validate all four complete course/evidence packets, then execute a real first authoritative physical tick on each long-course profile. It does not claim that the long stages completed, were fully audited, or received final results. A separate local launcher offers the scenario selection and sets server-owned automatic playback, configurable from 250 to 10,000 ms per 30-second physics tick. `URANIUS_PLAYABLE_AUTOPLAY_MS=0` retains manual tick debugging. The quick launcher explicitly chooses the 4 km manual fallback.

`scripts/reset-uranius-playable-sandbox.cmd` safely checks the configured loopback port and pinned `project_identity`, checkpoints SQLite WAL, makes and integrity-checks a timestamped backup under `.uranius-local\backups`, then removes only the local database and its SQLite sidecars. It refuses to reset while the standard server port is listening, when the database identity differs, or if the owner does not type the explicit reset phrase. All scenario campaigns, managers, saved credentials (hashes), commands, checkpoints and local results in that SQLite file are cleared together; the verified backup remains available for manual recovery.

### Original financial/source rule review

Read-only inspection of the committed 032/037/038 reviews and archived SQL confirms the source-backed parts: original ordinary road finish points are `[25,20,16,14,12,10,8,6,4,2]`, one-day stage bonuses are suppressed, and a private owner-approved configuration snapshot was historically validated as 10 categories, 40 prize buckets, 281 ranking rows, and one race-prize tax configuration. 032 also records the exact GC/points/team eligibility rules. The 038 adapter requires the separate owner-private snapshot with SHA-256 `22be0d2731882aa90f970c30db008a99a9564d32361f2f3e01139a2cb4f64650`; that 13,541-byte artifact is not present in this public checkout. Archived SQL contains a youth-only team-prize formula and trigger normalization/zero-row guards, but those do not establish ordinary race award amounts or payment rules. The archive does not include verified bodies for the original ordinary race award generator and payout orchestration. Accordingly the exact ordinary category buckets, per-race prize fund, ranking-category selection for this local race, applicable taxes/beneficiaries, and full transaction-code mapping cannot be safely instantiated from available files. The playable credit award remains visibly `synthetic_local_playtest_financial_v1`; the original policy was not guessed or substituted. The available original classification preview is used for the confirmed classification portions, with its documented missing-evidence boundaries; it is not an official result.

### Current playable limits

- Supported from the local scenario launcher: quick, flat, mountain, and mixed mass-start road races. The test packet includes dynamic weather, course geometry and surface schedules where relevant. Only their first physical tick was exercised in this continuation; complete long-distance generation, independent audit/replay, performance, and award reconciliation remain unverified.
- Individual time trial is rejected at admission because BK6's current path does not model staggered starts. It is not approximated by a mass-start road race.
- Interactive multistage UI/session progression is not implemented. The verified three-stage accounting test remains available separately through `scriptsun-uranius-multistage-test.cmd`; it does not represent a playable manager-facing tour.
- Live position, speed, distance, energy, groups, events and commands remain from authoritative BL4/BK6 state. Fatigue and time-gap seconds remain explicitly unavailable. Five supported commands remain unchanged.
- Full BL5/BL6 acceptance and conditional acceptance/merge have not occurred. Owner acceptance remains 338/338 and formal project progress remains 49/60.

## Repository and boundaries

- Branch: `review/043bl5-bl6-playable-sandbox`
- Exact base: `c65fee2eb4ef92174f2d3d8158078834ab437b0e` (BL4 merge commit on `origin/main` at task start)
- Production, hosted databases, original ProPeloton Manager, external integrations and deployment were not accessed.
- Owner acceptance remains 338/338. Formal checklist remains 49/60; this work does not advance master-plan task status.

## Delivered local playtest path

`scripts/start-uranius-playable-sandbox.cmd` builds the isolated bundle and starts an HTTP server bound only to `127.0.0.1:4179`. The UI is at `http://127.0.0.1:4179/`. The service positively checks the Uranius checkout, rejects external database/Supabase/Netlify configuration, and stores its SQLite database only in the ignored `.uranius-local` directory. Two local users are created on the first clean launch: `manager-a` owns Sandbox Team 1 and `manager-b` owns Sandbox Team 2. First-run random passwords are printed once in the local terminal and stored only as salted scrypt hashes. Save the passwords locally; they cannot be recovered from the database.

Each team has ten fictional riders (`Playtest rider 1` through `Playtest rider 20`, first ten on Team 1). Managers select 2–10 riders each. Both teams lock a roster before the shared race can start. The race is a 4 km rolling/climb/descent/wet-cobbles single-day BK6/BK3 stage with dynamic weather and crosswind/echelon evidence. Race progress advances one authoritative 30-second simulation tick per UI action. The service persists each state transition and checkpoint transactionally, fences stale workers, deduplicates commands, restores the BK6 incremental session after process restart, and finalizes only a completed independently audited receipt. `scripts/run-uranius-multistage-test.cmd` runs the existing three-stage BK6 accounting acceptance scenario offline; it is not an interactive multistage manager UI.

The live UI offers Effort, Attack, Chase, Follow and Support through the accepted BL3/BK6 command path. All are effort-bearing intents in the previously accepted bounded one-tick model. They remain subject to ownership, eligibility, physical capacity, energy and independent receipt audit. Attack does not force a breakaway; chase/follow do not guarantee contact; support grants no free energy. Commands may be rejected when their rider/target is ineligible. Fatigue and time-gap seconds are explicitly unavailable in this preview; authoritative distance gaps, position, speed, energy, membership and events are shown.

## Local results policy boundary

The completed race produces stage/classification views, general/points/team standings, ranking entries, notifications and balanced idempotent local ledger postings. The exposed `synthetic_local_playtest_financial_v1` policy is expressly synthetic: 10,000 opening credits per team and a bounded playtest payout/distribution. The source available here does not establish the original game's authoritative prize-money configuration or every official classification rule. Consequently these credits are sandbox-only demonstration values; BL5 is not claimed complete or owner-accepted, and no production/official result or financial rule is implied. Do not use the test ledger as a real balance.

## Persistence and security limits

SQLite is local, with WAL, foreign keys, `synchronous=FULL`, transactional compare-and-swap state versions, worker lease fencing, receipt-bound exactly-once finalization and hashed sessions/passwords. Abrupt child-process loss and restoration, including a queued command, passed a real-process recovery test. This is local single-host persistence; it does not demonstrate distributed durability, production authentication, cross-host locking or multiplayer security against a hostile local machine. The cookie is HttpOnly and SameSite=Strict; the preview uses loopback HTTP, so it cannot set `Secure`. Use only fictional credentials on the trusted owner machine and stop the process when finished. Do not expose the port to a LAN or use a tunnel.

The local world contains a single scheduled race row. Preserve `.uranius-local/sandbox.sqlite` as owner test data; removing it resets synthetic users and the race. Credentials are shown only when the two users are initially created. No password-reset/recovery UX is included.

## Verification

- New local store/results/HTTP tests: **8/8 pass**, including two-manager isolation, anonymous rejection, duplicate/stale tick handling, command ownership, logout/session replay denial, audited result finalization, balanced ledger and abrupt process-death recovery with pending command continuation.
- First-run manager/team account and opening-balance seed is a single transaction; a forced second-account conflict proves no partial account remains.
- The separate offline 3-stage accounting control passed with 24/23/23 starters, 23 finishers each stage and one actual OTL; singleton continuations passed 2/1/1 and 1/1/1. This is not an interactive multistage owner UI.
- Existing BL4A, BL4B, BL4C SSR/UI, BL4C HTTP and BL4D acceptance bundles: pass. BL3A, BL3B, BL3C.1, BL3C.2/.3, BL1 and BL2 focused bundles: pass when invoked with their required `--offline-only` argument.
- Existing offline regression matrix: **37/37 pass** on this implementation (rerun after the playable scenario/runtime changes).
- 043N readiness: **6/6 pass**.
- Historical BK2/BK3/BK4 receipt hashes: **3/3 exact** (`72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`).
- `npm.cmd run build`: exit 0. Translation check passed (8 languages, 2 strict namespaces, 8 Premium files); stale Browserslist data warning is informational.
- `git diff --check`: pass after normalizing the small `.gitignore` edit.
- Exact-base TypeScript 5.9.3 comparison: base `c65fee2eb4ef92174f2d3d8158078834ab437b0e` and review each exited 2 with 2,485 diagnostics; normalized full file/code/message multisets had 0 additions and 0 removals; changed TypeScript files have 0 diagnostics. Full-project TypeScript is still not clean.

## Windows CMD owner startup

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
call scripts\start-uranius-playable-sandbox.cmd
```

Open `http://127.0.0.1:4179/`. Use `manager-a` or `manager-b` and that user's one-time first-run password printed in the startup terminal. Select 2–10 own-team riders, lock both teams, start the race, advance ticks, exercise the supported commands, complete the stage and inspect the provisional result/credit ledger. Open two browser profiles for the two synthetic managers if simultaneous observation is desired. Stop with Ctrl+C.

Three-stage offline test scenario:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
call scriptsun-uranius-multistage-test.cmd
```

For a double-clickable quick/manual launcher use `START_URANIUS_PLAYABLE_SANDBOX.cmd` in the worktree root. For flat/mountain/mixed profiles use `call scripts\start-uranius-realistic-sandbox.cmd`; it prompts for profile, distance, and automatic playback interval. To reset and rotate both locally printed passwords, stop the server with Ctrl+C, then run `call scripts\reset-uranius-playable-sandbox.cmd` and type `RESET LOCAL PLAYTEST DATA`. It leaves an integrity-checked backup under `.uranius-local\backups`. Restart with the desired launcher. If passwords are lost, the reset/recreate procedure is the current recovery method.

Exact scenario selection without prompts:

```cmd
set URANIUS_PLAYABLE_SCENARIO=mountain
set URANIUS_PLAYABLE_DISTANCE_KM=160
set URANIUS_PLAYABLE_AUTOPLAY_MS=500
call scripts\start-uranius-playable-sandbox.cmd
```

Use `quick`, `flat`, `mountain`, or `mixed`; set autoplay to `0` for manual ticks, otherwise choose 250..10,000 ms per 30-second physics tick. `itt` and `multistage` fail closed at startup; they are not approximated by a different race type.

## Release status

This branch makes the first genuinely interactive, private, local race test possible. It does not complete BL5 financial-rule reconstruction or the complete BL6 product lifecycle. The 4 km quick race and the documented 20-rider full-distance profiles are single-day scenarios; there is no hosted identity, interactive multistage lifecycle, durable multi-process worker, or verified time-gap/fatigue display. Conditional BL5/BL6 owner acceptance and merge remain separate review gates. No push, pull request, merge or deployment was performed.

## 2026-12-14 full-distance playable verification

The added opt-in acceptance command runs the actual 20-rider roster through the ordinary BK6/BK3 engine for the three requested full distances. For each profile it generates a direct receipt, independently audits it (including mandatory deterministic replay), checks a batch-16 incremental receipt against that exact output, then runs the BL4 owner/hub path with a real effort command, polls two manager event streams, interrupts at at least 50% progress, restores the versioned checkpoint and completes. The restored owner receipt is structurally identical to the direct audited receipt; classification contains all 20 riders, and the command has an applied physical effect. All fixtures completed without a contact or incident, so those lifecycle events are not demonstrated here.

| Scenario | Distance | Ticks / splits / contacts / incidents | Classification | Receipt bytes | Direct generation | Independent audit + replay | Checkpoint bytes / restore | Two-client event bytes / poll p50 | Sampled peak RSS / heap |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Flat | 150 km | 716 / 2 / 0 / 0 | 20/20 | 20,160,887 | 1,474.7 ms | 3,971.5 ms | 9,742,097 / 849.4 ms | 4,899,522 / 0.092 ms | 409.2 / 264.4 MiB |
| Mountain | 160 km | 817 / 3 / 0 / 0 | 20/20 | 24,263,347 | 1,671.1 ms | 3,979.1 ms | 12,066,128 / 1,127.1 ms | 5,742,586 / 0.099 ms | 863.2 / 683.3 MiB |
| Mixed | 180 km | 875 / 3 / 0 / 0 | 20/20 | 25,799,421 | 1,945.2 ms | 4,150.4 ms | 12,303,991 / 1,078.8 ms | 6,106,996 / 0.080 ms | 1,004.0 / 717.1 MiB |

Memory values are maximum `process.memoryUsage()` samples taken at tick boundaries and heap samples in the same interval; they are not OS-polled peak RSS. The full-distance test compared batch sizes 1 and 16 and found exact receipt equality. It did not wait for two different wall-clock autoplay intervals over the complete multihour simulated stages; auto progression itself is covered by the focused HTTP test at 250 ms, and the UI/server cadence remains external to frozen physics inputs. Two-client synchronization measurements are local `hub.poll` processing and JSON event bytes, not browser/network throughput. The direct full-stage auditor invoked one deterministic replay per receipt.

## 2026-12-14 observed time-gap projection

BL4 now reports a group time gap only when canonical recorded physical slices show the leading rider path crossing the following group's current distance. The value is interpolated within that slice and subtracts the crossing timestamp from the current race second. There is no constant-speed extrapolation; no recorded crossing means `null`. Compact path evidence is kept behind the earliest active group and reconstructed from the validated BK6 checkpoint after restoration. The live test fixture produced 46 nonzero split samples in a 23-tick 4 km full race; a second implementation in the acceptance test recomputed every value from the final independently audited receipt. A mid-race interruption/restoration preserved exact group gap values and the race passed full audit/replay.

The focused BL4 sync, recovery, authoritative session and BL1 integration suites passed; playable sandbox passed 12/12; `npm.cmd run build` and translation validation passed. A post-change replay of the three 20-rider full-distance scenarios produced 20/20 finishers and 2/3/3 splits, with zero contacts/incidents. Receipt sizes were unchanged. Synchronization: 150 km flat 4,935,770 event bytes, 0.067 ms poll p50, 48.9 ms total; 160 km mountain 5,801,502 bytes, 0.106 ms, 125.3 ms; 180 km mixed 6,163,932 bytes, 0.078 ms, 84.1 ms. Tick-sampled process RSS/heap were respectively 432.0/264.3, 889.5/694.6, and 981.8/761.7 MiB. These are local 20-rider measurements, not browser/network latency or full-size readiness. Legacy fatigue remains explicitly unavailable; observed split-time is separate and does not claim original fatigue semantics.

### Reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
node_modules\@esbuild\win32-x64\esbuild.exe .\tests\uraniusPlayableFullDistanceAcceptance.ts --bundle --platform=node --format=esm --outfile=.uranius-local\uraniusPlayableFullDistanceAcceptance.mjs
node --max-old-space-size=4096 .uranius-local\uraniusPlayableFullDistanceAcceptance.mjs --full-distance-opt-in
```

## 2026-12-14 interactive three-stage and AI playtest update

The fast local launcher now offers `tour3` (three independently scheduled 4 km stages) and `quick-ai` (one human manager versus a deterministic local AI team), while preserving quick, flat, mountain, mixed and two-manager modes. Each tour stage uses the existing BK6 session/receipt auditor and tactical hub, is stored under its own race identity in local SQLite, and is independently finalized before the next stage is prepared. Stage results and cumulative GC, points, mountain-points and team projections are shown from existing classification outputs. The next-stage roster is restricted to persisted prior-stage finishers; a store acceptance test verifies DNF exclusion. The short live race integration completes the three stages, restarts the server during stage 2 and recovers from its persisted checkpoint. A separate single-manager race verifies an actual AI Attack command in the BK6 receipt and denies human access to the AI team.

Latest focused evidence: playable suite **13/13**, including DNF carryover control; end-to-end tour+AI acceptance passed; local UI/runtime bundle build passed; `npm.cmd run build` exited 0 with translation validation. `git diff --check` passes. TypeScript 5.9.3/Node 24.23.0 review compile exited 2 with 2,485 diagnostics; compared against the retained exact-base `c65fee2eb4ef92174f2d3d8158078834ab437b0e` diagnostic output generated with the same dependencies/configuration/8 GiB heap, normalized additions/removals are 0/0 and the changed sandbox TSX fixture has 0 diagnostics. This is diagnostic parity, not a clean typecheck. The full 37-suite matrix has not been repeated for this latest integration change.

## FV-01/FV-02 — Recoverable asynchronous final verification (2026-12-16)

The playable server now uses an explicit deferred-completion mode for its canonical BK6 session. At the final physical tick, the candidate receipt, frozen evidence binding, completed snapshot, and one uniquely keyed verification job are persisted transactionally. The campaign's verified receipt columns remain empty until the worker thread executes the bundled `auditCombinedFullScaleReceipt` (including mandatory deterministic replay) and the store accepts the matching job, evidence, and receipt hashes. Existing `openPlayableRuntime` callers retain synchronous verification by default; only the local playable server opts into deferred audit.

The additive SQLite v5 schema records `queued`, `running`, `verified`, and `failed` states, phase, attempts, digest bindings, and update time. Startup converts interrupted `running` work back to `queued`. The worker claims a job atomically, obtains full frozen evidence and receipt directly from SQLite, performs independent verification, and commits the verified receipt atomically with the job's `verified` state. Failure is durable and never publishes receipt, classification, award, or progression. Result finalization refuses campaigns with a non-verified job, is still exactly-once, and tour carryover is gated on verified source stages.

The browser shows physical race completion separately from verification progress/failure. A short HTTP acceptance held the worker in its running phase, confirmed state polling remained responsive, and verified that no receipt/results/settlement were visible. It then terminated the worker, restarted the local server, resumed the durable job and completed audit/replay/finalization. A rehashed candidate tamper was rejected by the independent auditor and remained in failed state without settlement. Existing synchronous tick ownership is unchanged for non-playable callers.

Focused current-source acceptance: asynchronous verification and failure/restart tests **2/2**; combined asynchronous, sandbox HTTP and store suites **13/13** on final schema; three-stage AI/OTL tour passed; BK4 incident/repair tour passed; standalone ITT and ITT-stage tour passed; playable abandonment passed; two concurrent 20-rider AI sessions both independently verified and classified **40/40**. Exact historical BK2/BK3/BK4 hashes passed **3/3**. Build of the current sandbox runtime/UI bundle passed. Full 37-suite regression, exact-base TypeScript rerun, professional-distance ITT and final full-distance benchmark matrix remain outstanding. Prior diagnostics are inherited 2,485 per side with zero normalized delta, not a clean TypeScript build. Owner acceptance remains 338/338; formal checklist remains 49/60.

Limitations: the architecture is local-process/SQLite only, not a distributed worker guarantee. Candidate receipt serialization and SQLite persistence remain on the terminal request thread; the expensive independent audit and replay were moved off-thread, but large-receipt persistence may still pause the browser. Failure is terminal for that job and requires an explicit future retry policy; no such API is exposed. No full-distance race or Grand Tour was rerun for this change.

## FV-03 — Failed verification recovery (2026-12-16)

The v6 local schema separates `technical_retryable` failures (worker startup/runtime loading/receipt publication commit) from `evidence_rejected` failures (independent audit rejection or persisted input digest mismatch). Existing v5 failed rows migrate conservatively to `evidence_rejected`. The authenticated loopback retry endpoint accepts the exact job ID, rechecks frozen evidence and candidate-receipt digests and durable race state, then queues that same candidate for a fresh complete independent audit and mandatory replay. Repeated retry requests reuse queued/running/verified state; no request publishes results or settles awards. Terminally rejected evidence is not retryable. The UI presents retry only for technical failures and explicitly identifies non-retryable evidence rejection.

Current-source verification passed: async/HTTP/store **14/14**; migration from v3/v5 data, injected first-attempt technical failure, restart, authorized retry, unauthorized rejection, duplicate retry, tampered-receipt refusal and exactly-once settlement controls all pass. Playable AI/OTL, BK4 incident tour, ITT standalone/tour, abandonment, concurrent 20-rider sessions and sandbox bundle build passed. Full 37-suite regression, exact-base TypeScript rerun, professional-distance ITT and final full-distance rerun remain open. Owner acceptance 338/338 and checklist 49/60 are unchanged.

Failure recovery does not retry audit-rejected or integrity-invalid evidence. A successful retry always reruns the same mandatory auditor/replay. Terminal receipt serialization/persistence still occurs synchronously; large-field responsiveness requires a measured FV-04 profile. Local SQLite and worker-thread recovery do not claim distributed durability.

## FV-04 — Large-field terminal responsiveness profile (2026-12-16)

The server now reports receipt serialization/hash time and the verification worker reports the exact time spent inside the independent BK6 audit (which includes mandatory replay). The existing complete 4 km AI field acceptance was extended to wait for verification and record final tick request, terminal persistence, worker audit/replay, UI state polling and process RSS. Serial 20/50/100/150/200 rider results are recorded in `TEST_REPORT.md`. At 200 riders: 423 ms final tick request, 63.57 ms terminal store transition, 13.04 ms receipt serialization, 5.98 ms receipt hash, 6,004.56 ms independent audit/replay, 84.61 ms maximum state-poll request, 430 MiB peak RSS, and a 45,032,192-byte SQLite+WAL footprint. The 200-rider receipt was 6,657,729 bytes. These short-race measurements show the browser can poll during verification and did not reveal a material terminal-response problem, so no physical/storage optimization was applied. They do not predict or accept the 200-rider/180 km case. Large realistic receipts and full-distance async audit remain unmeasured.

The asynchronous retry UI and worker preserve result gating. No duplicate tick/job or settlement was observed. The complete short field matrix and 50-rider AI quick tour passed with schema v6. No full-distance race or Grand Tour was rerun. Owner acceptance remains 338/338; formal checklist remains 49/60.

## Outstanding formal U5 requirements — evidence and blocker review

These are the **11** requirements not yet marked PASS in `MASTER_CHECKLIST.md`. The FV work does not change their status.

| Requirement | Current state and evidence | Missing implementation/acceptance evidence | External blocker or boundary |
|---|---|---|---|
| U5.02 Reconstruct existing sandbox DB | **BLOCKED**. Isolated local SQLite schema, campaign, result and replay records exist; read-only source/configuration reviews are recorded. | Full original `game_state`/clock and accepted-race schedule/Overview contract parity is absent. Original ordinary payout/award bodies and some configuration evidence are incomplete. | No hosted DB reads/writes authorized in this task; original source/config evidence must be separately supplied/authorized. |
| U5.03 Seed full test world | **IN_PROGRESS**. Synthetic local managers, 20 teams/200 riders, scenarios and schedules are exercised. | A complete source-shaped scheduled-race/test-world dataset with accepted entries and all original required assets is not established. | Depends on U5.02 source contracts; no production data may be copied. |
| U5.04 Implement hybrid DB contracts | **IN_PROGRESS**. Local SQLite has fenced race state, hash-checked checkpoints/journals, commands, verification jobs and exactly-once synthetic finalization. | Full original DB/run/result contract integration and all required cross-store lifecycle effects have not passed acceptance. | Any hosted/production adapter or schema work is outside this authorization. |
| U5.05 Secure sandbox APIs/storage | **IN_PROGRESS**. Loopback-only local HTTP, synthetic scrypt credentials, owner checks, idempotent commands, digest validation and private future evidence pass focused tests. | Hosted Auth/RLS/storage policies, private multi-manager browser acceptance, and the complete 37-suite/current-security matrix are not verified. | No hosting, production access, public exposure or secrets authorized. |
| U5.06 Deploy sandbox workers/schedule | **IN_PROGRESS**. Local authoritative ticks, automatic playback and recoverable SQLite verification worker exist; restart and stale-worker fences are tested locally. | Distributed/hosted scheduling, cross-process ownership guarantees and recovery under the deployed architecture are not demonstrated. | No deployment or hosted provisioning authorized; local proof cannot establish distributed guarantees. |
| U5.07 Integrate complete clone | **IN_PROGRESS**. Owner-playable race preparation, live BK6/BK4 formats, AI, tours, ITT, abandonment and results exist locally. | This is not a full ProPeloton Manager clone: original Overview/Squad/Calendar and all game/accounting workflows are not integrated. | Original application production remains protected; further private source contracts may be needed. |
| U5.08 End-to-end no-command/active-manager races | **IN_PROGRESS**. Mass-start full-distance fields and the 400 km/50-rider tour have historical complete audited evidence; live commands, abandonment, ITT and current async local formats have focused tests. | Re-run the exact required end-to-end gates against current source, including full 37-suite regression and realistic-tour async verification; no-command invariance and multi-client integrated release evidence must be consolidated. | None for offline work; hosted/official result authority is explicitly excluded. |
| U5.09 Multi-stage/game accounting tests | **IN_PROGRESS**. Three-stage AI/ITT and BK4 incident tours, OTL/abandonment, condition/resource carryover and synthetic settlement have focused evidence. | Current realistic 400 km tour has not been rerun with the latest async/retry changes and stage-three AI trace. Original financial policy, complete original secondary-classification/condition rules and final integrated acceptance remain open. | Original prize policy requires missing private config and deployed function evidence; see financial gap file below. |
| U5.10 Performance/recovery/regression | **TODO** as a formal task. Historical 37/37, professional road races, 400 km tour and 2,485/2,485 exact-base TypeScript parity exist; new FV profile and recovery tests passed. | Full 37-suite matrix, exact-base TS comparison on the final tree, 20/40 km ITT at progressive fields, current 400 km tour, large-receipt async profile and final matrix are not complete. | None for local runs, but resource-intensive runs must be serialized and bounded. |
| U5.11 Owner acceptance/evidence | **TODO**. Historical owner acceptance baseline is 338/338; package evidence is documented. | Explicit final owner acceptance of the complete BL5/BL6 private sandbox is absent. | Requires owner review after a complete evidence package; no count may be inferred or increased here. |
| U5.12 Handover/future migration plan | **TODO**. Existing local CMD launcher, test identities and prior instructions are documented. | Final owner manual, complete supported-format limits, evidence links, and a reviewed future migration/deployment plan remain to be consolidated. | Any future migration, hosted service or production integration requires separate authorization. |

Financial-policy evidence remains independently blocked, not a gameplay gate: the public checkout lacks the owner-private exact 13,541-byte category/ranking/tax snapshot (10 categories, 40 prize buckets, 281 ranking rows, race-prize tax configuration), and verified deployed bodies for `generate_race_prize_awards_v1` and `race_engine_pay_prize_awards_v1`. Per-race fund inputs, ordinary-race beneficiary/eligibility and complete transaction-code/tax behavior are not present in the available public evidence. The youth-only prize migrations cannot substitute. Obtain the exact private artifact and separately authorized, bounded, read-only function/config metadata; do not query player, club, account or live finance rows. Synthetic awards must remain labeled synthetic until then.

Scope remains an interactive short prototype. No cross-stage fatigue, overnight recovery, equipment/resource continuity, sporting OTL, or abandonment is claimed. Missing physical finishers are marked DNF, and only classified finishers can continue; if a team falls below two riders, stage advancement fails closed. No actual DNF occurred in the all-finisher three-stage browser fixture. Financial settlement is synthetic and per-stage. Full-size (50–200 riders), realistic-distance interactive tour and ITT remain open. No hosted/production resource, deployment, merge or original ProPeloton system was accessed.

## 2026-12-14 one-manager AI tour

Launcher option 7 runs `tour3` with pinned `opponentMode=ai`; option 6 preserves two-human tour mode and option 5 preserves the one-day AI race. A single `manager-a` can prepare and complete all three stages. AI preparation is automatic at stage start and deterministic across stage carryover: only audited finishers remain eligible, and when fewer than two selected AI riders remain the AI selects the first eligible riders in stable roster order up to five. AI tactical commands continue through the existing verified command path, not a second decision/physics system. On server restart during stage 2, the persisted AI selection and prepared-team state survive. Focused test details are in TEST_REPORT.md. All other multistage limitations in this review remain unchanged.

## Short-field AI expansion (2026-12-14)

The synthetic roster now includes 20 ten-rider teams. Launcher options 8 and 9 select 20/50/100/150/200-rider AI fields for a 4 km quick race or a configurable realistic mixed course. The field size and team/owner roster are frozen into the local campaign; every team selects ten riders and the human controls only Manager A's ten. A deterministic AI Effort command is submitted every eighth tick through the existing tactical hub and verified by the ordinary BK6 receipt path. The sandbox worker and the BK6 session lease are renewed each tick. State/UI show configured team and rider counts. Two-manager modes and historical two-team race IDs remain unchanged when no field option is selected.

`tests/uraniusPlayableFieldScalingAcceptance.mjs` verifies 20, 50, 100, 150 and 200 complete 4 km races, all starters classified, independently audited/replayed receipts, and applied AI commands. It also verifies a 50-rider three-stage AI tour and stage-2 server restart recovery. Measurements and scope are recorded in TEST_REPORT.md. These do not demonstrate realistic-distance full fields or OTL/abandonment.

## Realistic-distance AI field evidence and remaining limits

The initial 50-rider / 100 km HTTP run demonstrated the defect: at tick 371 / state version 1,299 the SQLite store was 5,134,565,376 bytes, latest checkpoint JSON 27,284,357 bytes and sampled RSS 951,152,640 bytes. It was terminated before completion. The local store now deletes old checkpoint-history rows in the same transaction that persists the latest version, keeping the latest two versions. The current campaign checkpoint remains the source for exact resume; the retention change does not add a fallback or weaken checkpoint integrity. The BK6 in-memory session lease now renews on each accepted tick alongside the fenced SQLite worker lease.

The same 50-rider / 100 km flat AI scenario was rerun under a 15-minute timeout and a 1 GiB SQLite+WAL+SHM budget. It completed at tick 474 with 50/50 classified; standard independent BK6 audit and mandatory deterministic replay passed, and the synthetic AI effort was applied. Elapsed 832,307 ms, receipt 31,875,704 bytes, checkpoint 31,938,757 bytes, final store 235,772,536 bytes, sampled peak RSS/heap 1,177.3/932.6 MiB, 10,298,578 incremental-poll response bytes over 19 polls. See TEST_REPORT.md. This confirms realistic single-day 50-rider completion but also shows local per-tick checkpointing is still slow and memory intensive.

Short AI fields 20/50/100/150/200 and the 50-rider three-stage AI tour pass. Realistic-distance 100/150/200 rider interactive races, automatic-playback throughput, and larger-field checkpoint performance remain unverified. Actual OTL/abandonment, equipment/resource continuity, ITT and original-rule financial settlement are separate remaining gameplay requirements. Formal checklist remains 49/60; owner acceptance remains 338/338.

## 2026-12-14 persistent rider condition refinement

Three-stage BK3 tour transitions now persist classified rider energy and fatigue. For each stage finisher the transition is reconstructed from the frozen source evidence, independently audited receipt terminal energy, and finalized stage result. Fatigue uses the existing `originalPostStageFatigueReview` calculation and next-day recovery uses `reviewOfficialRaceNight`; both remain review-only and non-authoritative. The new synthetic energy recovery is `min(100, terminalEnergy + recoveryPoints * 0.45)`. Stage result, receipt hash, evidence hash, identities and the versioned transition hash are linked in local SQLite; the next stage recomputes the transition before freezing physical inputs. Stage DNF/OTL/DNS rows are excluded from next-stage eligibility; this change does not add a sporting OTL decision. An additive v1-to-v2 local store migration preserves existing race/checkpoint/command records. Reset validation accepts both pinned local schema versions.

Acceptance extended the one-manager AI tour to assert persistent condition values on stages 2 and 3, restart between stages and during stage 2, and reject a modified carryover even after its SHA-256 is recomputed. Store v1-to-v2 migration preservation passed. Equipment wear, durable supplies, actual OTL/abandonment and non-finisher workload carryover remain unverified and are not represented as supported. Energy recovery uses a synthetic coefficient, not a recovered original rule.

## 2026-12-14 final accelerated gameplay update

The subsequent OTL refinement adds independently audited sporting classification to tour finalization. A frozen synthetic 0% time-limit fixture generated two actual stage-one OTL riders and proved their exclusion from later physical starts and cumulative GC; the default 5% 50-rider quick AI tour produced OTL counts 3/2/0 and 45 final GC riders. This supersedes the earlier statement that actual OTL was not exercised. Singleton BK6 continuation is verified for one stage, but a full singleton tour is not. Current short AI field acceptance covers complete audited/replayed 4 km races at 20/50/100/150/200 riders; these measurements do not establish realistic-distance scaling. A 50-rider three-stage quick tour is interactive, persists stage lifecycle and AI team participation, and recovers after restart. The 400 km 100/160/140 km three-stage profile was attempted but stopped in stage 1 at tick 325 after approximately ten minutes due to local per-tick persistence throughput; no realistic full-tour pass is claimed. Details and complete regression results are in `TEST_REPORT.md`. The 37-suite offline matrix, sandbox build, production build/translation, historical hashes, TypeScript diagnostic parity, and whitespace checks passed. TypeScript remains non-clean (2,485 inherited diagnostics on both exact-base and review). Master checklist remains 49/60; owner acceptance remains 338/338.

## 2026-12-14 persistence optimization and realistic tour completion

The previous incomplete-tour statement is historical and is superseded by `TEST_REPORT.md`'s completed playable 400 km result. Profiling a 50-rider/4 km race found repeated full campaign reads/clones, accumulated event-history scans and full checkpoint serialization on each tick. The local store now reads tick-scoped command/event data, writes digest-verified per-tick records transactionally with compact archived checkpoints, retains periodic full snapshots and bounds checkpoint history. Restoration expands the verified journal back to the ordinary checkpoint format and uses the ordinary BK6 session restore and full-receipt audit/replay.

Before/after on the same 23-tick profile: mean tick HTTP latency **516.41 → 46.02–46.30 ms**, SQLite transaction aggregate **2,030 → 77.83–87.57 ms**, checkpoint generation **3,664 → 80.38–80.62 ms**, and checkpoint JSON maximum **1,792,095 → 43,780 bytes**. All 23 finalized ticks remain durable and digest-checked; the optimized profile retained **1,751,335 tick-journal bytes**, full **1,822,974-byte receipt**, and **2,957,312-byte DB file**. Full profile details and methodology are in `TEST_REPORT.md`.

The complete 50-rider AI tour passed through the actual interactive store/server: **100/160/140 km**, 1,927 ticks, stages 474/804/649 ticks, 44 final GC riders, six OTL exclusions and stage-2 restart recovery at tick 2. Each stage passed independent physical audit and mandatory replay. Peak sampled RSS was **1,568.8 MiB**. Applied AI commands were 225/185/0 by stage; no action was forced when the deterministic policy yielded none. Stage 1/2 actual OTLs remained excluded from later starts and final GC.

Final verification passed: 37/37 physical regressions; 16/16 playable HTTP/store/results/config/reset tests; 20–200-rider short AI races; one-manager short tour/AI acceptance; production build and translations; and all three legacy receipt hashes. TypeScript 5.9.3 exact-base/review comparison was 2,485/2,485 with no normalized additions/removals and no changed-file diagnostics. Full project typecheck remains non-clean. This is not BL5/BL6 acceptance. Realistic-distance 100/150/200-rider races, equipment/resource continuity in the playable tour, abandonment separate from DNF/OTL, ITT and original prize policy remain unimplemented/unverified. Checklist remains 49/60; owner acceptance 338/338.

## 2026-12-15 recovered full-field run and persistence update

The prior session stopped with five uncommitted changes in this worktree; they were retained and reviewed. Full realistic-distance interactive field runs now pass at 100 riders/150 km, 150 riders/160 km and 200 riders/180 km. Each used the ordinary BK6 path through the local authoritative server, one human manager versus synthetic AI teams, mid-race process restart, full classification, independent physical receipt auditing and mandatory deterministic replay. Detailed per-run timings, event counts, storage measurements and caveats are in `TEST_REPORT.md`.

For 200/180, the complete receipt and tick journal remained byte-identical to the prior run, while final checkpoint size fell from 234,679,979 B to 17,951,009 B, SQLite+WAL from 1,767,337,040 B to 878,355,112 B, and sampled peak RSS from 3,516.1 to 2,965.9 MiB. Runtime was 2,907,626.2 ms, approximately 6.2% slower than the previous 2,737,680.5 ms, so no compute-speed improvement is claimed. A final audit/replay on the terminal synchronous tick can take over nine minutes. Two independent 20-rider quick races concurrently completed and audited in a separate local concurrency control; no larger concurrent capacity claim is made.

Focused recovery verification after the edits passed 18/18 playable/config/HTTP/reset/results/store tests, the concurrent-session acceptance, JavaScript syntax checks and `git diff --check`. The retained legacy-hash bundle reports the exact BK2/BK3/BK4 values, but fresh production build/harness bundling could not be completed because the `node_modules` junction resolves into a sibling review worktree outside this sandbox's accessible paths. Translation validation succeeded before the bundler access error. This is a verification limitation, not a claim of clean build. The 37-suite matrix and TypeScript comparison were not repeated because the modified runtime/persistence code is JavaScript and the BK6/TypeScript source is unchanged.

The full-size single-day race milestone is complete at the tested field/distance pairs. The realistic 400 km three-stage event remains verified only for 50 starters. Equipment and consumables continuity, abandonment distinct from DNF/OTL, ITT, original-rule financial settlement, and practical wall-clock responsiveness at 200 riders remain unresolved. The 200-rider run exceeded the nominal 45-minute pre-tick budget during terminal verification; exact behavior is recorded in the test report. Awards remain synthetic. No checklist status or owner acceptance count changes: 49/60 and 338/338. No hosted or production access, deployment or merge occurred.

## 2026-12-15 checkpoint instrumentation follow-up

Removed the extra checkpoint JSON traversal previously used only for the maximum-size metric. The store now reports the byte size from its required durable serialization, and a store regression asserts equality against the persisted JSON length. Fresh production build and translation validation, sandbox bundle, focused store/server tests (18/18) and freshly compiled historical hashes (3/3) passed. Three short 50-rider profiles show similar noisy request timings; this is allocation removal, not a proven throughput improvement. The full-distance evidence and 200-rider terminal audit latency remain as documented in TEST_REPORT.md. Equipment/resource continuity, abandonment, ITT and original financial policy remain incomplete; no formal checklist or owner acceptance count changes.

## 2026-12-15 synthetic tour resources and equipment condition

The interactive BK3 tour now includes a versioned per-stage resource opening in the full-scale evidence. Initial stock is five gels per rider. For a stage, the synthetic allocation is the smaller of available stock and `ceil(distanceKm / 40)`; the corresponding bounded multiplier is fed through the accepted BK6 supply-energy path, included in the evidence digest, and independently checked against the frozen inventory. An independent carryover builder reconciles actual rider movement slices, stage receipt/evidence hashes and finalized sporting status, then calculates resource depletion and condition wear. The wear coefficient is 0.35 condition points per 100 km on each of six synthetic equipment categories. The frozen condition now feeds the existing 043AL capability mapping in BK3: `performancePct = clamp((mean condition - 100) * 0.2, -20, 0)`, then `round4(historicalRoadSkillScore(attributes, stageProfile) * performancePct / 100)`. The model version and coefficient are part of the evidence digest. A pristine and zero-condition comparison produced different BK3 movement; both receipts passed independent audit and mandatory replay, and a forged coefficient was rejected. The ledger, next-stage openings and condition packet are stored atomically with stage finalization; next-stage preparation admits only riders whose prior sporting status permits continuation. Existing BK6 checkpoints and restart recovery preserve this preparation state. The BK4 full-scale projection strips tour-only resource metadata before validating its strict unchanged BK4 receipt schema.

Focused evidence on current source: tour/AI/OTL acceptance passed; the store suite passed 8/8; sandbox HTTP/config/reset/results/store passed 18/18; BK6 offline admission/contact/topology/adversarial controls exited successfully; BK4 incident/equipment controls passed 4/4, including a full-scale BK4 receipt with tour wrapper state; historical BK2/BK3/BK4 hashes exact 3/3. Production build, translation validation and local sandbox bundle passed. Exact-base TypeScript 5.9.3 diagnostic parity remains 2,485/2,485 with no normalized delta or changed-file diagnostics; this is not a clean typecheck. No realistic-distance tour was rerun because the new condition effect is opt-in to tour evidence and prior expensive run evidence is not treated as validation of the updated tour path.

These policies and the condition-performance coefficient are synthetic and not original ProPeloton rules or physiologically validated. The previous 400 km playable tour predates this resource/equipment evidence and is not acceptance evidence for the updated tour path. No replacement/repair mechanic or BK4 incident integration into multistage BK3 tour has been added. Abandonment distinct from DNF/OTL, ITT and original financial settlement remain open. Formal checklist remains 49/60; owner acceptance remains 338/338.

## 2026-12-15 BK4 incident integration into playable multistage flow

The explicit `tour3-incident` sandbox scenario now exercises a genuine audited BK4 incident/repair stage between BK3 stages. It uses complete condition-bound equipment evidence, an opt-in repair-kit inventory, BK4 physical onset and repair events, and the same independent BK4 audit/mandatory replay path. The ledger applies the synthetic incident damage and partial repair, consumes the repair kit exactly once, then applies stage wear and passes condition and inventory into the following stage's physical evidence. Restart during the incident stage restores its checkpoint. The independent carryover auditor rejects a rehashed altered terminal condition. No historical BK2/BK3/BK4 receipt hash changed.

The repair-kit inventory and wheelset delta are newly designed synthetic sandbox policy, not original rules. The current scenario automatically executes the frozen repair; it does not offer a repair/replacement choice. The BK4 incident stage explicitly refuses tactical commands since only BK3 command-aware physics is supported. Focused incident tour, AI/OTL tour, store (8/8), BK4 incident/equipment acceptance (4/4), hashes (3/3), build/translations, runtime/UI bundle and TypeScript exact-base parity (2,485/2,485; zero normalized delta) passed. This is a focused milestone only: no 37-suite rerun, realistic-distance BK4 tour benchmark, abandonment, ITT or async-finalization acceptance is claimed. Formal progress remains 49/60 and owner acceptance 338/338.

AB-01 progress: a separate opt-in BK6 rider lifecycle module now records digest-bound active, finished and withdrawn states and enforces monotonic completed-tick boundaries, explicit withdrawal reasons, deterministic same-boundary ordering and no terminal re-entry. Its focused acceptance passed. It is not yet wired to runner topology, workload, physical receipt auditors, checkpoints or playable sporting results; those remain the next implementation steps. No existing BK6 receipt schema/hash changed. No checklist PASS or owner count changed.

## 2026-12-16 final private-sandbox evidence review

The FV-03 retry path passed 14/14 async/HTTP/store tests. FV-04 short-field profiling found no material 4 km browser responsiveness issue; large-receipt road-race terminal persistence remains unmeasured with the async worker.

Professional ITT was completed through the playable canonical BK6 service at 20 km with fields of 20, 50, 100, 150 and 200, and at 40 km with fields of 20 and 50. Every run exercised staggered starts, sole-rider paths (no competitor drafting), effort command, one actual withdrawal, tick-10 process restart, individual elapsed classification, complete independent audit and mandatory deterministic replay. Results/resource measurements and preserved database paths are recorded in TEST_REPORT.md. A defect found on the first 20 km/20-rider run incorrectly imposed the mass-start eight-group checkpoint bound on ITT solo groups. The versioned ITT validator now uses the admitted maximum-rider bound; standard mass-start validation is unchanged. The failing restart case and all later ITT matrix runs passed.

The current 50-rider three-stage AI tour (100/160/140 km) completed 1,925 total ticks with stage-2 restart, current local asynchronous finalization, independent physical audit/replay, six permanent OTL exclusions and 44 final GC riders. Stage 3 retained 324 hash-verified AI decision records. All decisions were withheld because active selected riders had energy at or below 35 (observed 0–17.1253); this explains the zero applied commands and no policy was changed to force effort at depleted energy. Stage 1/2/3 applied counts were 225/201/0.

### Outstanding U5.02–U5.12 status after this evidence

| Requirement | Evidence added | Remaining reason for open status |
|---|---|---|
| U5.02 | None; prior source review remains | Exact source-shaped DB/Overview/clock and original payout parity absent; source evidence boundary remains. |
| U5.03 | 20-team/200-rider synthetic roster and playable schedules remain exercised | Full source-shaped original world/asset lifecycle is not established. |
| U5.04 | Current SQLite runs, tick journals, checkpoints, verification jobs and retry exercised | Full original DB/run/result contracts and cross-store acceptance remain absent; no hosted adapter authorized. |
| U5.05 | Current local owner checks, retry security, commands, ITT and loopback service exercised | Hosted Auth/RLS/storage and final current security regression matrix remain unverified. |
| U5.06 | Current worker restart/lease recovery and local async verifier exercised | Distributed/deployed worker ownership and durability are not proven or authorized. |
| U5.07 | Realistic single-day profiles, BK4 incident tour, abandonment and standalone/tour ITT are playable locally | This remains a bounded sandbox, not the complete original application clone. |
| U5.08 | Current 400 km AI tour, commands, recovery, OTL and ITT end-to-end pass | Final 37-suite matrix, no-command invariance and consolidated multi-client release acceptance remain open. |
| U5.09 | Current 400 km sporting/condition lifecycle and stage-three AI trace pass | Original financial and secondary-rule parity remains unavailable; awards stay synthetic. |
| U5.10 | FV-03/04, 20 km fields through 200, 40 km through 50, and current 400 km tour measured | 37-suite final matrix, exact-base compiler parity, full build gate, larger 40 km ITT and long-receipt async profile remain. |
| U5.11 | Historical owner acceptance evidence remains 338/338 | Explicit final owner approval for this complete sandbox has not been given. |
| U5.12 | Updated local launcher and retained result artifacts | Final owner manual/future migration plan still needs consolidated review; no production migration authority. |

Financial-policy blocker is unchanged: the private 13,541-byte prize/ranking/tax snapshot and verified original award-generation/payment function bodies, per-race prize-fund inputs, beneficiary eligibility and complete tax/transaction mapping are still required. Synthetic awards must remain disclosed. No production, hosted database, deployment, push or merge actions were taken. Formal checklist remains 49/60 and owner acceptance remains 338/338.

### Reproduction of the newly completed ITT runs

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
set URANIUS_ITT_DISTANCE_KM=20
set URANIUS_ITT_FIELD_SIZE=200
set URANIUS_ITT_PRESERVE_EVIDENCE=1
node tests\uraniusPlayableProfessionalITTAcceptance.mjs
```

Set `URANIUS_ITT_DISTANCE_KM` to 20 or 40 and `URANIUS_ITT_FIELD_SIZE` to 20, 50, 100, 150 or 200 for bounded runs. The committed acceptance test enforces time and local storage/RSS bounds; 40 km was only completed up through 50 riders here.

## 2026-12-17 — Review of the eleven previously outstanding criteria

This supersedes earlier pending lists. The matching test report contains run details. Changes apply only to the isolated review branch.

| Criterion | Status and current evidence | Missing implementation or tests | External dependency |
|---|---|---|---|
| U5.02 | Blocked. SQLite v6 and partial schema inventory | Full clock, accepted schedule, migrations and source parity | Original schema and function evidence, restricted access |
| U5.03 | In progress. 20 teams, 200 synthetic riders and race profiles | Complete world seed with all original assets and integrity smoke tests | Source contracts for world and calendar |
| U5.04 | In progress. Recovery journal, frozen state, command fencing and exactly-once synthetic credits | Complete target database integration and cross-store rollback | Isolated target schema and approvals |
| U5.05 | In progress. Local credentials, ownership checks, unauthorized and forged input refusals | Hosted RLS, realtime and storage negative tests | Hosting outside current scope |
| U5.06 | In progress. Worker restart, interrupted job, explicit pre-claim and post-claim retries | Distributed scheduling and worker ownership tests | Deployment prohibited |
| U5.07 | In progress. Private live UI, preparation and results tested | Full clone adapters, engine switch and deployed fallback demonstration | Separate sandbox deployment approval |
| U5.08 | PASS. Exact zero-command offline parity, concurrent commands, future snapshots and published results across two courses (d8d5bd0) | None for the stated local criterion | None |
| U5.09 | In progress. Tour condition, inventory, repair, OTL, withdrawal and audited GC | Complete original secondary classifications, injury and settlement parity tests | Private policy evidence in BLOCKERS.md |
| U5.10 | In progress. Serial field tests, regression, recovery and browser evidence | CPU, load and latency budget acceptance, unrelated-game regression and comparable original-engine benchmark | Approved budgets and isolated reference |
| U5.11 | In progress. Launcher, owner cases and local accounts available | Owner review, defect closure and sign-off | Owner decision |
| U5.12 | In progress. Operating guide, limits, rollback and migration outline | Final gated tag, operating costs and release package | U5 gates including owner acceptance |

The 400 km evidence comes from the supplied report, not a second run. Stage three had no eligible energy-qualified AI effort. Every one of 324 decisions was withheld below 35 energy. This behavior needs no forced commands. Short incident, abandonment and OTL scenarios separately cover those events. No claim is made that every scenario occurred during the 400 km run.
