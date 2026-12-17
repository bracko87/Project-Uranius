# Test report

## 043BL4B multiplayer synchronization (2026-12-13)

Focused offline acceptance `tests/uraniusBL4MultiplayerSyncAcceptance.ts` passed with two synthetic teams/managers observing one BL4A owner. Both snapshots matched. Unknown managers and cross-team rider commands were rejected; a duplicate identical command was idempotent and conflicting id reuse was rejected. Two simultaneous effort commands were ordered deterministically by server-derived manager/rider/command identity and applied by the same BK6 session. A same-rider/tick conflict was rejected by the BK6 session. Rehashed receipt/physics bypass was not introduced: final receipt passed the normal independent audit and mandatory deterministic replay.

The event/replica controls covered contiguous sequence numbers, idempotent duplicate delivery, out-of-order gap requiring snapshot recovery, disconnect rejection, reconnect and missed-event replay, compact changed-group deltas, and exact convergence of both client replicas on the same authoritative snapshot. The final receipt included three applied commands with sequence `[1,2,3]`; the conflicting request did not enter physical receipt evidence. Native focused result: `PASS BL4B two managers converged; commands=3; events=20+3; reconnect, dedupe, reorder, auth, audit and replay verified`.

BL4B is process-local with synthetic managers and an in-memory bounded event journal. It does not claim network transport, server authentication, durable event replay, persistence, distributed ordering, or cross-instance coordination. BL4C panel mounting and BL4D interruption/concurrency end-to-end testing remain pending. See `043BL4B_MULTIPLAYER_SYNC_IMPLEMENTATION_REVIEW.md`.

## 043BL4A authoritative offline execution (2026-12-12)

The isolated BL4 branch wraps the existing BK6 incremental session and BL3 checkpoints in a process-local authoritative owner. Focused test `uraniusBL4AuthoritativeExecutionAcceptance.ts` passed: scheduled-time gate; worker allow-list; duplicate run and competing claim prevention; optimistic state-version conflict rejection; checkpoint at tick 2; interruption at tick 3; lease-expiry takeover with a higher fencing epoch; stale worker rejection; canonical continuation from checkpoint; complete classification; standard independent receipt audit and mandatory deterministic replay. The final ordinary receipt exactly matched uninterrupted `runCombinedFullScalePhysicalStage` for identical frozen inputs. One synthetic rider finished in four ticks. Command race-identity mismatch was rejected.

This verifies one in-process owner and explicit local checkpoint recovery only. Registry uniqueness, lease state, event loop serialization and checkpoint storage are not cross-process or durable guarantees. No production/hosted service was accessed. The focused result and exact CMD command are in `043BL4A_AUTHORITATIVE_RACE_EXECUTION_IMPLEMENTATION_REVIEW.md`. BL4B-D and the full BL4 regression/build/type-diagnostic matrix remain in progress.

## 043BL.3C.1 - Versioned tactical command evidence contract (2026-12-12)

`tests/uraniusBK6TacticalCommandContractAcceptance.ts --offline-only` passed **4/4 groups**. The contract test covers version and transcript integrity; synthetic race/team/rider ownership; request revision, submission/application tick and deterministic ordering; typed pre/post physical state; and accepted/rejected/applied/expired outcome constraints. It rejects unauthorized or cross-race identities, invalid timing/order, unsupported request shapes, no-op effects, missing application state, rejected-command effects and changed transcript digests. This is contract validation only: it does not claim a command affects BK6 movement or energy.

## 043BL.3C.2-3 - BK6 execution and checkpoint extension blocked

Source review found no accepted tactical effect model in the BK6 equations. The frozen policy explicitly prohibits chase speed bonuses. The existing U3.08/.09 effects and attack/chase helpers execute only through the legacy `SimulationState` engine; candidate formulas outside that path are labeled experimental POCs and have not been admitted to BK6. Therefore no BK6 command is submitted, accepted, executed or claimed, and no command-aware receipt/checkpoint schema was added. Extending the core now would alter physical/energy policy or reuse the prohibited legacy engine. The exact model/audit gate and proposed next dependencies are in `BLOCKERS.md` and the BL3 implementation review.

BL3A and BL3B remain committed and pass. Owner acceptance remains `338/338`; master checklist remains `49/60`. This work had no hosted or production access and made no deployment.

## 043BL.3B — BK6 checkpoint and deterministic resume (2026-12-12)

**Focused checkpoint suite:** `tests/uraniusBK6CheckpointAcceptance.ts` passed five acceptance groups. The 24-rider BK3 race produced 38 ticks and three natural splits; checkpoints at race opening, intermediate ticks, accumulated crosswind exposure/split chronology, midpoint and near-finish resumed to exact baseline receipt `c0bf983b1092d20e`. The 24-rider BK4 stage produced 62 ticks and four incident lifecycle events; checkpoints persisted repair/helper/equipment state and resumed to exact baseline receipt `bc9de5800d7388e9`. Both completed receipts passed `auditCombinedFullScaleReceipt`, which performs independent audit and mandatory deterministic replay. Multiple successive restore cycles also preserved complete equality.

The fresh-process test serialized evidence and a checkpoint to a local ignored scratch file, restored it in a new Node process, completed the BK4 race and independently audited/replayed it. Its receipt hash matched exactly. Diagnostics after restoration and before advancing showed zero physical simulation invocations, so the completed tick prefix was not simulated again. This demonstrates local process state transfer only, not durable storage/worker guarantees.

Checkpoint rejection tests passed for a modified checksum, rehashed wrong race/evidence identity, missing group fields, removed rider membership, altered tick count, noncontiguous tick times, forged terminal energy with recomputed checkpoint digest, stale unused group identity and unsupported random-state version. The checkpoint's exact used-ID ledger is reconstructed from finalized tick/group/split/contact/incident history. Historical BK2/BK3/BK4 receipt hashes remain exact: `72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`.

**Adjacent offline regression controls:** BK1 4/4; BK2 4/4; BK3 4/4; BK4 4/4; BK6 focused physical suite passed; BK5/BK6 multistage suite passed its four groups (`--offline-only --bk6-only`); BL1 4/4; BL2 4/4; BL3A 4/4; 043N readiness 6/6; historical receipt hashes 3/3 exact. The multistage script initially failed because its ignored `.bk6-test-build` parent was absent; after creating the expected scratch directory, the same test passed. The first 043N invocation omitted its required `--offline-only` argument; the correct invocation passed.

**Build/translation:** `npm.cmd run build` exited 0. Translation check passed 8 languages, 2 strict namespaces and 8 Premium files. Existing stale Browserslist data notice only.

**TypeScript:** exact base `47fa31e90c1fca6d69f81d34dd43646d52f3c761` versus review, TypeScript 5.9.3, same `tsconfig.json`, same dependency junction and `--max-old-space-size=8192 --noEmit --incremental false --pretty false --noErrorTruncation`: base exit 2 with 2,485 diagnostics; review exit 2 with 2,485; complete normalized diagnostic multiset had 0 additions and 0 removals; changed BL3 source/test files had 0 diagnostics. This is diagnostic parity, not a clean typecheck. The inherited set includes unresolved `vitest` declarations. `git diff --check` passed.

The standalone acceptance additions do not change owner acceptance (`338/338`) or formal checklist progress (`49/60`). No hosted systems, production resources, deployments or official results were accessed.

## 043BL.3A — BK6 incremental session (2026-12-12)

Resolved the previously documented whole-race-only BK6 boundary without using the legacy `SimulationState` engine. The physical core is now an internal tick iterator that yields after each finalized world tick. `createCombinedFullScalePhysicsSession` supports initialization, bounded tick advancement, defensive current-state access, completion detection and final receipt generation. `runCombinedFullScalePhysicalStage` drains the same iterator in 512-tick batches. Receipt construction, physics arithmetic, audit and replay formats are unchanged. The BK6 core contains no random-number calls; seed/input and mutable simulation state remain in the session's suspended execution frame.

The dedicated BL3A suite passed four focused groups: BK3 uninterrupted parity at batch sizes 1, 3 and 128 with independent audit; state-copy isolation and batch guards; BK4 incident/repair/equipment parity across tick boundaries; deterministic fixed-input completion and rider conservation. BL3A fixture receipt hash: `14c9ff6124d607b3`. Historical receipt hashes remain BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`.

Adjacent offline regressions: BK1 4/4, BK2 4/4, BK3 4/4, BK4 4/4, BK6 focused controls passed, BK5/BK6 multistage `--bk6-only` controls passed, BL1 4/4, BL2 4/4, frozen readiness 6/6, historical hashes 3/3 exact. A first multistage invocation stopped because its scratch directory was absent; after creating the expected ignored `.bk6-test-build` directory, the same control passed. This setup failure did not alter fixtures or implementation.

Production build exited 0; translation validation passed (8 languages, 2 strict namespaces, 8 Premium files); only the existing stale Browserslist data notice appeared. `git diff --check` passed. Exact-base TypeScript 5.9.3 comparison used base `47fa31e90c1fca6d69f81d34dd43646d52f3c761`, identical dependencies/config and 8 GiB heap: base/review each 2,485 diagnostics, normalized full message multiset additions 0 and removals 0, touched BL3A files 0 diagnostics. This is diagnostic parity, not a clean typecheck.

Phase A is complete: PR #18 merged at `47fa31e90c1fca6d69f81d34dd43646d52f3c761`. Owner acceptance remains 338/338; formal checklist remains 49/60. BL3B checkpoint/restore has not yet been implemented or accepted. The session's current suspended generator frame is process-local; no serialized or cross-process durability is claimed.

## 043BL.2 conditional owner acceptance and final repository verification (2026-12-12)

The owner conditionally accepted BL2, subject to independent repository verification and merge. The isolated branch is `review/043bl2-race-preparation-lifecycle`, commit `f9875387392dc29ef2570a9a1bc2818bb879cdf2`, based on refreshed `origin/main` `fbe22b9b96facf59e66e7bf2015eb06ba2d5a942`. The repository identity was verified as public `bracko87/Project-Uranius`. The clean committed tree passed `git show --check`.

Independent rerun: BL2 4/4; BL1 4/4; BK6 offline controls; BK3 4/4; BK4 4/4; 043N readiness 6/6; historical receipt hashes 3/3 exact. Production build exited 0 and included translation validation (8 languages, 2 strict namespaces, 8 Premium files); only the existing stale Browserslist data notice appeared. The scoped exact-base TypeScript 5.9.3 rerun used identical base/review dependency closure and `--noEmit --incremental false --pretty false --noErrorTruncation` with an 8 GiB Node heap: base and review each had 107 diagnostics and exit 2, normalized full diagnostic multiset difference 0, touched BL2-file diagnostics 0. This is diagnostic parity, not a clean project TypeScript build. The prior 114 figure in the earlier scoped report is retained as historical run evidence; this rerun's actual count and exact setup are recorded here rather than silently substituted.

No production database, hosted race execution, official publication, original ProPeloton Manager resource, deployment, or production integration was accessed or changed. Conditional acceptance does not clear the documented synthetic-input, schedule/lock, singleton-readiness, process-local claim, or no-durable-lifecycle limitations. Owner baseline remains 338/338 and formal checklist remains 49/60. PR #18 merged after these gates passed.

## 043BL.2 offline race preparation and lifecycle integration (2026-12-12)

Fresh isolated branch `review/043bl2-race-preparation-lifecycle` is based on exact `origin/main` / task base `fbe22b9b96facf59e66e7bf2015eb06ba2d5a942`. The four focused BL2 acceptance groups passed. The ordinary 24-rider BK4 synthetic stage completed 24/24 through the real BK6 runner, BL1 verified replay session and independent audit/mandatory replay. It included the accepted frozen equipment contract and incident onset/repair lifecycle. The generated receipt exactly matched a direct run on the identical derived frozen evidence. Repeated private replay sampling did not increase either physical-simulation or full-scale-runner diagnostics.

Lifecycle checks passed for an early schedule refusal, wrong synthetic worker, duplicate claim, expired claim, frozen-input mutation isolation, injected post-calculation failure with no published outcome, fresh-claim retry, idempotent completed retry and conflicting digest refusal. Source admission rejects singleton readiness, non-neutral preparation effects and tactical orders. Rehashed race/stage/run identity, input, roster, equipment, readiness, preparation, projection and authority changes were rejected. A rehashed physical classification forgery was rejected by the normal BK6/BL1 verifier. An actual controlled-contact acceptance envelope was refused by the ordinary bridge schema. Authority flags remain false.

Relevant adjacent controls passed: BL1 4/4; BK6 offline acceptance groups; BK3 4/4; BK4 4/4; 043N 6/6 including its actual ten-rider legacy engine stage; historical receipt hashes 3/3 exact (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). No full-distance race or Grand Tour was rerun. Startlist SQL/native PG tests were not repeated because no startlist source was changed and no hosted/database path is used by this offline slice.

`npm.cmd run build` exited **0**; translation validation passed (8 languages, 2 strict namespaces, 8 Premium files). A non-blocking stale Browserslist data notice remains. Exact-base scoped TypeScript 5.9.3 comparison used identical compiler flags/dependency closure: current and base each emitted **114 diagnostic lines** and exited **2**; normalized full diagnostic multiset difference **0**; changed BL2 files **0 diagnostics**. This scoped check is not a clean full-project TypeScript build. `git -C <BL2-worktree> -c core.whitespace=cr-at-eol diff --check` passed; `git show --check` is pending the local commit.

This does not change owner acceptance (`338/338`) or formal progress (`49/60`). The source-shaped schedule, entry owners and readiness remain synthetic, not live-authenticated. Production timing/lock semantics remain unknown; singleton admission is refused by the 043N source-shaped readiness contract. See `database/reconstruction/worker/043BL2_RACE_PREPARATION_LIFECYCLE_IMPLEMENTATION_REVIEW.md` for exact boundaries and CMD reproduction.

## BL1 final owner-native acceptance (2026-12-12)

Owner-approved conditional BL1 acceptance (2026-12-12): PR #17 merged final owner-native head `dd64ceda6f798edd8f3c1a952305fd0c026298ee` at `704b3ecf0944cad4910df16deeeb9e407eff1a79`. Native ledger `e85e8cb627c17a5e67e2330735910862891f594a`: 338/338 distinct accepted groups (334 prior + four BL1, no reruns counted). Final native BL1 4/4, focused BK6, historical hashes 3/3 exact, build/translation and whitespace passed. Verified immutable session: 100 repeated samples with no additional physical simulations; no full-distance sampling latency/memory benchmark. Simultaneous same-source split/onset candidate rejected by existing BK4 auditor, not admitted or passed. Scoped TypeScript comparison reports 114 inherited diagnostics each side, zero normalized differences/touched-file errors; not a clean/full repository check. Offline completed projection only; runId null; no live privacy, checkpoints, commands, official or sporting/accounting authority. Prior BK6 limitations unchanged. U5.07 dependency only, not task PASS; master checklist 49/60. No hosted or official activation. This supersedes earlier pending-review acceptance counts below, not historical evidence.

## 043BL.1 offline race integration bridge (2026-12-11)

Fresh isolated worktree based on `e04bcb29f5cebddc997d5c6b27fa6374fce1cf80`, branch `review/043bl1-offline-race-integration-bridge`. Four focused bridge groups passed: ordinary BK6 admission/binding and legacy replay isolation; 24-rider BK3 split/contact timeline (24 classified, 3 splits, 1 contact); ordinary BK4 incident/repair/helper/fractional-finish projection (4 incident events); deterministic reconstruction plus rehashed projection/receipt adversaries and authority/identity/controlled-envelope refusal.

Regression controls passed: BK6 offline acceptance; BK3 acceptance 4/4; BK4 acceptance 4/4; exact legacy receipt hashes BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Full-distance and Grand Tour tests were not repeated.

`npm.cmd run build` exit 0. Translation check passed for 8 languages, 2 strict namespaces, 8 Premium source files; only non-blocking stale Browserslist data notice. Exact-base TypeScript 5.9.3 scoped comparison: identical flags/dependencies, temporary base worktree at the exact task base plus the same two bridge files on both sides; 114 diagnostics each, exit 2 each, normalized full diagnostic multiset difference 0, touched-file diagnostics 0. TypeScript remains non-clean due inherited diagnostics.

No hosted or production access, deployment, remote writes or official activation occurred. The bridge is an offline completed physical timeline and provisional physical classification only; see `database/reconstruction/worker/043BL1_OFFLINE_RACE_INTEGRATION_BRIDGE_IMPLEMENTATION_REVIEW.md` for contract boundaries and remaining limitations.

## BL1 final independent-review refinement (2026-12-12)

The four BL1 groups passed with immediately-before/exactly-at/immediately-after IEEE-754 timestamp triplets around all retained BK3 split/contact boundaries, every BK4 incident onset/repair/pickup/rejoin event, and a fractional finish. Each triplet checked unique rider membership, expected unfinished-rider conservation and positional continuity. Exact contact time selected the merged group; a rider was removed at exact finish time. Timeline boundaries reconcile endpoints within `1e-8` seconds without changing stored receipt timestamps: unique semantic event times take precedence; ambiguous distinct event times fail closed; comparisons remain exact half-open comparisons after endpoint normalization.

The verified replay session audits/reconstructs once and keeps a private frozen defensive projection. Existing physical simulation diagnostics were unchanged across 100 samples after admission; source mutation and event-payload mutation tests passed. Equal-time event sorting is stable using tick and source-array order, then classification order for finishes; hash ordering is no longer used as a tie-breaker.

Same-source split/onset investigation: the existing ordinary BK4 fixture split at 300 seconds and incident onset at 30 seconds. A bounded candidate set onset to its actual observed split timestamp (300 seconds); the generated candidate was rejected by the existing independent BK4 audit with `incident onset must split the independently reconstructed common-start group`. It is therefore not a valid audited ordinary receipt and does not demonstrate a bridge rejection defect on admissible evidence. Ordered combined-removal reconciliation is implemented in the bridge for an admitted receipt if the engine contract supplies one; no engine or audit rules changed.

## U1.01 — Freeze source provenance

Local evidence from 21 November 2026. Scope was read-only Git metadata and tracked source inspection. The four handover documents are at the workspace root.

| Check | Expected | Observed |
|---|---|---|
| `git rev-parse --show-toplevel` | Uranius workspace | `C:/Users/Aleks/Desktop/Project-Uranius` |
| `git rev-parse HEAD` | Owner-recorded source commit | `d12021abbba40aec62b13c5c5184f69a3c676d7d` |
| `git rev-parse HEAD^{tree}` | Resolvable source tree | `9defd3ebee964be4d65f3a0d29b69e58d73ab89c` |
| `git symbolic-ref -q HEAD` | Detached checkout | Exit 1 |
| `git remote` and `git config --local --name-only --list` | No configured original remote | No remote output, only core keys in local config |
| `git ls-tree -r --name-only HEAD` with release path filters | Locate tracked workflow, hosting, worker and database release surfaces | 156 GitHub workflow files, `netlify.toml`, `netlify/functions/`, `supabase/functions/`, `supabase/migrations/`, and eight tracked `supabase/.temp/` files. No tracked `supabase/config.toml`. |
| `git grep -n -i -e raw.githubusercontent.com HEAD -- supabase/functions netlify/functions` with output restricted to path and SHA | Record direct immutable engine references without retrieving content remotely | Seven files and 27 distinct file/pin pairs, enumerated below |

The tracked deployment surfaces are source references. The live release settings and the transitive engine closure remain unverified. No original application, scripts or SQL ran. No network calls or writes to original resources occurred.

| Worker path | Direct source pin |
|---|---|
| `supabase/functions/breakaway-full-engine-canary/index.ts` | `e00c4e694c0629efa5b06497dd514b505b166934` |
| `supabase/functions/road-physics-calibration-canary/index.ts` | `39f20657dd37c44a6b27fb2e5e96e02eb57ad9a4` |
| `supabase/functions/universal-race-stage-pass1-resume/index.ts` | `878aa8ae0db95d97fa5385513d2c1394e3a791a2` |
| `supabase/functions/universal-race-stage-pass2-resume/index.ts` | `38fec7814395d77331ae255d1b9203edba0142c7` |
| `supabase/functions/universal-race-stage-pass2-resume/index.ts` | `726682eaf58385c4d60a9b664d2b9696b8cfc1a0` |
| `supabase/functions/universal-race-stage-pass2-resume/index.ts` | `7bb8cffa1631077d893f60ae0d10bbde3803b751` |
| `supabase/functions/universal-race-stage-pass2-resume/index.ts` | `7e4299371f452e5d1d0a706e48fb083340362d11` |
| `supabase/functions/universal-race-stage-pass2-resume/index.ts` | `878aa8ae0db95d97fa5385513d2c1394e3a791a2` |
| `supabase/functions/universal-race-stage-pass2-resume/index.ts` | `92de26698126e646f6ecc4ae74455bfc831e66c2` |
| `supabase/functions/universal-race-stage-runner/import_map.json` | `c0069963ccd0ba7f896e2566249647ae7d3879ed` |
| `supabase/functions/universal-race-stage-runner/index.ts` | `726682eaf58385c4d60a9b664d2b9696b8cfc1a0` |
| `supabase/functions/universal-race-stage-runner/index.ts` | `7bb8cffa1631077d893f60ae0d10bbde3803b751` |
| `supabase/functions/universal-race-stage-runner/index.ts` | `878aa8ae0db95d97fa5385513d2c1394e3a791a2` |
| `supabase/functions/universal-race-stage-runner/index.ts` | `90fc6ce06197f4537b6088d30252b60025f39253` |
| `supabase/functions/universal-race-stage-runner/index.ts` | `92de26698126e646f6ecc4ae74455bfc831e66c2` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `643039a7e78b814c62499eb3a84ed38b2d138e73` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `70553d2334f057f796d50a2bfa6ad5fec4da3da2` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `726682eaf58385c4d60a9b664d2b9696b8cfc1a0` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `7bb8cffa1631077d893f60ae0d10bbde3803b751` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `878aa8ae0db95d97fa5385513d2c1394e3a791a2` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `8db593c61bfe0193d281a116a0028d47b54dfee7` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `92de26698126e646f6ecc4ae74455bfc831e66c2` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `a9ad36c6f9eb9c5864cec8827f8eb57669bf0d72` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `e00c4e694c0629efa5b06497dd514b505b166934` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `ed919bdf870f3c8a081eba9b5e36806d284b289c` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `ef5f0d4f2a91be80834140fbda977b5da614908b` |
| `supabase/functions/universal-race-stage-safe-resume/index.ts` | `fa93be2b6e4d8aeb4200caa3dcf82a1b4dcb8cf2` |

## U1.02 — Verify the independent GitHub destination

Expected evidence is the exact GitHub owner and repository identity, absence of an upstream push target and absence of original production CI access. The local no-remote check passed. GitHub ownership, visibility, saved Actions setting and isolation remain owner-reported or unverified. No remote check was run because network access is held for review. Status: BLOCKED. See BLOCKERS.md.

### U1.02 follow-up — PASS

With explicit destination-only read authorization, `gh api repos/bracko87/Project-Uranius` returned the exact full name, visibility public, private false and archived false. The repository Actions permissions GET returned enabled false and allowed_actions null. Both GETs succeeded. Local `git remote -v` was empty, and HEAD remained at the recorded inherited source commit. The new destination cannot run copied GitHub Actions while that setting is in effect. External hosting settings were outside this read authorization and remain part of the pre-upload review.

The U1.02 verification was committed to the independent local evidence repository as `47665ee30b76187347295e4fa28a9416b4fca3a6`.

## U1.03 — Copy entire application (in progress)

An initial source-only draft is in `.uranius-export-draft/`. The CSV classifies all 2,568 inherited tracked paths. It records SHA-256 checksums for the 484 included files. Count, uniqueness, and all included checksums matched. The draft excludes Git metadata, GitHub workflows, Netlify configuration, Supabase CLI state and SQL, and inherited script directories. It omits 2,084 paths pending triage, replacement, or documented exclusion. Excluded source remains in the inherited checkout for offline review.

A filename-only tracked-source scan matched known credential formats in `src/lib/supabase.ts`. The working-copy file and draft copy remove the embedded URL and key. A configuration gate now throws before the shared client is constructed. Scoped `git diff --check` passed. The draft filename-only scan had zero matches for the tested JWT, private-key, GitHub, AWS, Supabase, Stripe, Slack, Google API and npm token patterns. A separate Node JSON parse found 344 resolved lockfile entries and zero outside the standard npm registry. Package scripts and the application were not run.

The full-app manifest and scanner acceptance is still pending. The draft excludes required assets and executable surfaces pending review, and static pattern checks do not establish the absence of private or operational data.

### U1.03 follow-up

The candidate now contains 1,240 files from the 2,568-path baseline manifest. The restoration added 333 locale JSON files, 412 inactive SQL reference files and 11 race engine source files without changing their bytes. Node parsed all 333 staged locale files. The hash audit verified all 1,240 included entries and unique export paths. The staged tree contains zero executable .sql files and the tested credential-format scan returned no matches. The SQL text remains unexecuted and requires review before it can serve as a complete, ordered migration set. The initial PowerShell parser rejected a case-distinct key pair in a locale, so JSON syntax validation used Node.

Of the 1,328 omitted paths, 72 are active migration files flagged by the conservative endpoint, credential, data mutation or scheduling screen. Other omissions include flagged app source, assets, runtime workers, release material and generated data. The new ExportPath column records the inert location for each included SQL file.

Offline source completeness check inspected 17 unique original worker commit pins with git cat-file. Fourteen were present and three were absent. Five direct file references rely on those absent objects. Four have same-path versions at the checkout commit with no proof of byte equivalence. The Veneto legacy replay module has no entry in the checkout or reachable local history. No missing source was fetched, substituted or executed. See BLOCKERS.md.

### U1.03 — Authorized pinned source recovery and asset completeness check

The replacement source blocker was resolved with GitHub contents GETs scoped to the three exact authorized commits and necessary relative dependency paths. Git blob SHA-1 and byte size matched GitHub metadata for all 12 files, comprising five direct imports and seven relative dependencies. The inspected closure contained no non-relative static imports and no matches for the tested credential, endpoint, client-construction or network-call patterns. The draft preserves the original bytes under reference/engine-pins and records file, Git blob SHA and SHA-256 in VERIFIED_SOURCES.json. No source was executed, no original remote was configured, and no worker entry point was activated. The remaining pinned worker integration is still task U1.06.

The source manifest includes 1,290 inherited files after targeted screening restored another 50 source and test paths. With the 12 recovered sources, all 1,302 source checksums matched. The staged-file count also matched the two manifests plus their source entries, and the credential-pattern scan passed. The application build and complete database schema remain unverified.

A four-file asset sample found production Storage references with no tracked basename match for 16 infrastructure visuals, 46 gallery assets, 77 notification assets and one login asset. Complete asset parity requires a reviewed source-only asset bundle or a decision to use local replacements. U1.03 is blocked on this decision. No Storage requests were made.

### U1.03 — Placeholder assets and local source closure

The approved image replacements are applied in the draft. ASSET_REPLACEMENT_REGISTER.md records 372 source-file/image mappings. Six PNG variants were decoded, with their inflated raster sizes checked against their headers. Distinct local URL identities preserve gallery keys and kit selection. Existing CSS sizing was retained. The original image pixel sizes cannot be established offline, so placeholder sizes follow the available layout ratios. Local artwork was retained after a metadata marker screen.

The local application draft now contains all tracked src paths. Public HTML has an offline content policy, external script tags were removed, and the inherited analytics component has no side effects. Production Storage references returned zero matches in the draft scan. The shared database client remains disabled. Two race-engine imports were localized to their exact historical Git blobs without modifying mechanics. An additional 43 dependencies were restored from the baseline or its locally available historical source, with provenance and SHA-256 recorded. The last static TypeScript parser pass read 619 JS and TS files with zero syntax diagnostics. Relative import resolution reported one missing historical race fixture. A scoped file manifest audit verified 1,449 inherited checksums, and the credential-format scan returned zero matches. The build and engine runtime were not executed.

The missing fixture contains source-data markers, named-rider fields and identifiers. It was held outside the draft. The owner-approved placeholder scope covers imagery and preserves functional race data. The needed fixture disposition and remaining verification are in BLOCKERS.md.

### U1.03 — Historical fixture disposition and snapshot acceptance

The anonymization attempt consistently remapped 220 identifiers and 232 identifying labels across three fixtures. An AST check confirmed that every numeric literal remained unchanged. The three inherited suites ran offline through cached Vitest 4.1.11. One test passed, seven exceeded the runner's five-second limit, and four failed original identity-dependent hashes. Sporting equivalence remains unverified. The three historical suites, four developer diagnostics, three fixture files, and the fixture generation utility are quarantined outside the export. Searches for the fixture names in the active source returned no matches.

Two tests in uraniusSyntheticStage.test.ts passed on an offline one-kilometre, two-team race. They exercised disabled and repeat shadow modes, replay adaptation and legacy-format classification comparison. They do not cover the historical 96-rider workload. The first synthetic attempt used one rider and one team and was rejected by the engine's existing validation; the fixture was corrected to two of each without changing the engine.

An additional 57 schema files were sanitized and retained as inactive references. The snapshot now includes 469 inactive SQL references, with 15 flagged historical seed files excluded. The full inherited manifest classified 2,568 paths, comprising 1,496 included and 1,072 excluded. All 1,563 payload hashes matched. Scans returned no tested credential or database-dump signatures, non-placeholder contact addresses, original Supabase project ref or original endpoint indicators in the applicable source and reference paths. The independent draft has no Git metadata or workflows. The draft snapshot and exclusions are recorded in SNAPSHOT_SCOPE.md and the two CSV manifests. No production requests or deployment occurred.

## U1.04 — Disable copied execution paths

Expected the independent snapshot to omit GitHub workflow, Netlify hosting and Supabase deployment entry points, cron or active migrations, and the inherited analytics script. Local path assertions passed for .git, .github, netlify, netlify.toml, supabase and public/static-analytics.js. All schema files end in .sql.txt. All 16 public HTML entry points block browser connections, frames and form submission and passed an explicit external script tag check. The client configuration gate is called before Supabase client construction, has no environment fallback, and throws in every configuration. The package exposes only dev, build and i18n scripts. The audited dev server configuration binds to loopback. GitHub destination Actions were independently verified disabled under U1.02. These checks ran locally without starting the application.

## U1.05 — Inventory environment dependencies

ENVIRONMENT_INVENTORY.csv records 633 category/file pairs with a disposition, covering authentication, database and RPC clients, deployment, schedules, required environment variables, outbound calls, worker pins, Storage and telemetry. The inventory was generated with filename-only searches over the pinned tree, and the disposition field was checked for every row. The active application, scripts and static public pages had no matches for the targeted original-service, raw GitHub, payment, analytics or mail endpoints. The package lock uses the standard npm registry for its resolved distributions. Source reference directories remain inactive. Distinct original engine pins and their transitive dependencies are handled in U1.06.

## U1.06 — Isolate pinned engine dependencies

Resolved 45 direct pinned source references and their transitive import graph into 125 source files across 18 exact commits. Recorded source Git blob IDs and original and staged SHA-256 values in PINNED_ENGINE_MANIFEST.json. One pinned module required an import-only rewrite to another exact local pin. All dependency edges resolve inside the staged closure. The test verified each staged SHA-256, transpiled 124 TypeScript files twice using TypeScript 5.9.3 with zero diagnostics and identical output hashes, and ran the pure pinned breakaway-recovery calculation at 20, 50, 100 and 110 km. Expected and observed outputs were 0, 4.5, 18.5 and 23. The staged closure returned no raw GitHub or Supabase endpoint matches. Original deployment entry points remain inactive.

## U1.07 — Verify Codex repository and execution context

The local preflight returned the expected Uranius working directory, HEAD and tree, and zero remotes. The authorized GitHub destination and disabled Actions setting are recorded in U1.02. No blank sandbox endpoint is accepted. A presence-only check found one ambient name matching the service-variable screen. That name was removed from the scoped execution process without reading its value, and a Node child confirmed zero restricted variable names. Scoped removal must be repeated before each later app-related command. Pure engine checks did not access the environment. The authorized workspace and the explicitly authorized GitHub read-only paths are the only project targets.

## U1.08 — Transfer project context

The four authoritative handover documents are installed at the workspace root and were copied into the local draft. All four hashes matched at copy time. The authoritative checklist still contains exactly 60 numbered task rows. Working requirements are a deterministic baseline, resumable and authoritative live commands, immutable elapsed history, private future state, precise multi-group replay, and exactly-once sandbox results. Production isolation, original source audit, and offline synthetic verification remain mandatory. The next task is U1.09, the audited Windows offline build and smoke tests.

## U1.09 — Establish offline Windows build and smoke tests

Audited the retained package scripts and build tools, then used an independent disposable build copy with production service and credential variable names removed from the process. Node 20.20.0 and npm 11.6.4 ran npm ci --offline --ignore-scripts --no-audit --no-fund from the existing cache. Expected a locked offline install with lifecycle scripts disabled, and observed 319 packages installed successfully. npm reported inherited glob deprecation. An isolated npm run build passed. The translation check verified eight languages, two strict namespaces and eight Premium source files, and Browserslist warned that its inherited data is nine months old. No updates were requested. Static build smoke checks passed for index, bundle, favicon, demo entry and placeholder assets. They also checked the browser offline policy, bundle cache stamping and absence of original app endpoints. Cached Vitest 4.1.11 reran both synthetic tests and both passed. No app server, browser session, database or Docker was required.

## U1.10 — Design sandbox infrastructure

PRODUCTION_PROTECTION.md defines separate DB and RPC, Auth, Storage, workers and schedules, private hosting, integrations and logs. The document check found six required resource rows with no approved ID, and verified an incremental infrastructure cap of zero and explicit owner approval for later costs. The hosting and DB allowlist starts empty. No resource discovery or provisioning was performed.

## U1.11 — Fail-closed guards

Added the shared local preflight for deploy, migrate and admin. It denies unknown operations, missing configuration, mismatched origin and unauthorized project or hosting identities. No operations can be authorized while the reviewed allowlist is empty. The browser client remains fail-closed before initialization. Node's built-in runner passed all three suites with a synthetic production-shaped target, missing configuration, invalid origin variants and CLI rejection. CLI exit status was one and no synthetic target values were printed. There were no service calls.

## U1.12 — Milestone verification

Verified the exact inherited checkout commit and tree and zero remotes. The final-source preflight reconciled all 1,496 included inherited hashes, all 125 pinned sources, and all 43 recovered local source hashes. It found no original project ref, tested secret or dump signatures, executable migrations, history, workflows, build output or reparse points in the source draft. Earlier task reports record the passing locked offline build, synthetic engine tests, reproducible pinned transpiles, environment inventory and three rejecting guard tests. No original resource changes, production service connections, provisioning or deployment occurred. The final release check creates and verifies a separate local root commit for review.

## Approved upload and U2.01 lifecycle source verification

Published only d7efe2edfcda15c09bc862f418ed7e3f8feaf189 from the independent checkout. The GitHub main ref returned the exact approved SHA. Final preflight matched the root and tree, passed Git integrity and three guard tests, and confirmed disabled Actions and an empty destination without webhooks, deployments, environments or Pages. Netlify access was addressed by the owner. No production calls were made.

U2.01 map in CURRENT_RACE_ENGINE.md covers scheduling, eligibility, preparation and locks, construction, worker lanes, persistence, live view and finish. Local assertions verified eight relative documentation links and seven key markers in the pinned source. Deployed behavior remains unknown and labeled separately. No worker or SQL ran.

## U2.02 — Compare engine versions

The two Vitest synthetic tests passed on the deterministic starting lane. The V4 assertion script passed after compiling the two reviewed files into a temporary ES module and running it directly in Node. The first combined Vitest invocation ran the assertions successfully but rejected the standalone V4 script because it registers no Vitest suite. Universal worker source routing and U1.06 pin evidence complete the decision matrix. CURRENT_RACE_ENGINE.md records the selected version and reusable adapters.

## U2.03 — Inventory current contracts

CONTRACTS.md records inherited units, schemas, invariants and missing deployed evidence. Verified all ten source links and five exact contract markers. No schema connection was made.

## U2.04 — Timeline and replay consumer audit

CURRENT_RACE_ENGINE.md maps source snapshots, persistence, replay adaptation, classifications, UI gap reconstruction and live gating. All five targeted assertions about event references, chronology, membership, estimated gap layout and replay availability matched. The earlier two-rider offline test exercised replay adaptation. No app or worker ran during the source audit.

## U2.05 — Versioned contracts and offline semantics

Three offline Vitest tests passed. Coverage includes unsupported version and malformed profile rejection, duplicate group membership, temporal ordering, stage identity, command ticks, event time, checkpoint digest and classification rank or status validity. No existing clock policy was changed. Deployed time mapping and owner approval for any material change are documented in ARCHITECTURE.md.

## U2.06 — Synthetic micro-fixtures

Two offline Vitest tests passed on the ten-rider, ten-kilometre profile and the separate hand-computed constant-speed group reference. The reference splits the field 2/8 at km 3, reaches km 5 and 4.5 at second 450, catches at km 6 and second 600, and finishes together at km 10 and second 1,000. All ten riders are accounted for once at every sample. The fixed reference is independent of the engine's observed output.

## U2.07 — Existing no-command baseline

Two executions of the same fictional ten-rider stage yielded identical full output, with all ten riders finished, 32 frames and 12 events. Pinned canonical output hash 98cdb350835b7fde. The regression test was then rerun against the fixed expected hash and passed. The independent arithmetic reference in U2.06 remains separate from this observed engine baseline.

## U2.08 — Single-rider terrain motion

The inherited terrain speed helper was tested at gradients zero, +5 and -5 percent, with base speed 36 km/h. Hand-computed expected speeds and observed speeds agreed at 36, 29.7 and 39.24 km/h. Thirty-second distances were 0.3, 0.2475 and 0.327 km. All three checks passed within 0.000000005 in the tested units. This verifies the isolated terrain adjustment and distance arithmetic. It does not assert that full-stage group pace follows the same isolated model.

## U2.09 — Group and energy mechanics

Nine suites passed, with 86 tests covering group motion, breakaway creation, catch and reabsorption, order effects, fatigue, drafting, energy, and replay boundary invariants. The new caught-group check verifies an 8/2 split, exact restoration of ten unique peloton riders, and no second absorption when applied again. An initial test started with a lead and was protected by the engine's fresh-launch rule. The corrected fixture starts at an equal position. The inherited one-km replay test expected a post-finish frame at 120 seconds. The same suite verifies the completed final snapshot at the actual final state; sampling stops at second 90 in this fixture. The stale 120-second expectation was removed without changing simulation code.

## U2.10 — Time gaps and timeline

Two offline Vitest checks passed. At second 450 the simultaneous distance gap is 0.5 km. At 5 km, the leader crosses at second 450 and the peloton at second 500, a measured gap of 50 seconds. The crossing helper refuses to extrapolate and rejects backwards sample positions. The synthetic timeline passed schema validation and only the split event is elapsed at second 450. This is an offline calculation and is not wired into the legacy UI.

## U2.11 — Representative synthetic fields

Initial descriptive trial established reproducibility. For the conformance run, the offline engineering limits of 20 seconds per stage and 1 MiB serialized output were recorded in ARCHITECTURE.md before rerunning. The conformance run passed six tests including the ten-rider regression, four full-field comparisons and a repeatable puncture check in a 96-rider field. All scheduled riders finished every no-command stage and final IDs exactly matched the roster.

| Scenario | Canonical hash | Run/repeat in ms | Bytes | Frames/events |
|---|---|---:|---:|---|
| Flat, 24 riders | a16eeb4aa3fd0bc6 | 937 / 1042 | 103014 | 86 / 26 |
| Hilly, 48 riders | 7ed8f7c2a7e0d7c6 | 1854 / 2202 | 180860 | 89 / 50 |
| Mountain, 96 riders | c5152197cecfe4d0 | 6520 / 4985 | 359771 | 100 / 98 |
| Flat, 96 riders | 364c8989142147b5 | 5361 / 5205 | 324675 | 86 / 98 |

Each case is a fictional 30 km road stage. The puncture test verifies deterministic incident output, correct actor, no mutation of the original group, and no lost or counted-twice riders. These scenarios replace the privacy-sensitive field-size workload. Historical sporting parity, other formats and deployed performance remain unverified.

## U2.12 — Freeze baseline and verify Milestone 2

RACE_BASELINE.md freezes the benchmark baseline commit a7491a5a59f582605d799ec23adc9f22cf8e1be5, five full-output golden hashes, measured acceptance and continuation gaps. The final offline run passed all 104 selected Vitest checks across 17 files and all three Node protection guard tests. Each full-field stage matched its canonical golden, roster and metrics. The longest stage in the final gate rerun took 5,270 ms and the largest serialized result was 359,771 bytes. The working Git check passed. Gate 2 passed. Historical race parity, non-road formats in the selected lane and deployed runtime behavior remain outside the verified baseline.

## Milestone 2 GitHub synchronization

Reviewed each of the 12 unpublished commits, including metadata and every changed file version. The audit found no new credential, contact, dump, private fixture or production endpoint signatures. Existing approved-root text remained within the prior review. Recreated only the unpublished history to remove Windows line-ending warnings and retained the original local commits under an unpublished backup ref. Both individual and aggregate Git whitespace checks passed. All 104 selected Vitest tests and three guard tests passed from the normalized checkout. GitHub confirmed cfc232015d0b3f34945d5e6d4ed5f83baceb78de on Uranius main after a normal fast-forward push. GitHub Actions remained disabled and hosting checks found no Pages, hooks, environments or deployments.

## U3.01 — Complete resumable state

Two checkpoint tests and the pinned no-command baseline passed. The checkpoint stores a versioned envelope for the existing_v1 tick engine, preserving insertion order and explicit undefined order fields. A progressed stage with a pending attack round-tripped through JSON, produced identical full states for ten further ticks, and executed the scheduled attack in each branch. Unsupported versions and a modified payload were rejected. The current tick path carries its inputs, seed, clocks, rider/group/order state, event history and counters in SimulationState. This checkpoint does not authorize a different engine lane.

## U3.02 — Checkpoint continuation

Six offline tests passed. Continuation from serialized checkpoints at ticks 0, 1, 9, 20 and 40 produced the exact uninterrupted output, including events, frames and final riders. The last checkpoint exercises an already-completed race. The frozen ten-rider hash passed again. Continuation reuses the existing tick, replay boundary, snapshot and output functions.

## U3.03 — Command contract and ordering

Seven offline checks passed. Attack requests carry unique IDs, rider and team identities, a strict payload, the observed tick and expected revision. The ordering function records the trusted owner and assigns the authoritative effective tick and next sequence. Tests cover duplicate, late, future, stale, malformed and closed commands. Authorization against the team roster is staged for the later authority task.

## U3.04 — No-command invariance

Six offline checks passed across the checkpoint and invariance suites. Empty-input continuation, a rejected backdated request and a zero-tick no-op all retained the frozen full output. Canonical timeline/output remained 98cdb350835b7fde, and final rider classifications matched the baseline hash. No engine mechanics or frozen fixtures were changed.

## U3.05 — Single live attack

Two offline checks passed. At tick 5 the accepted attack entered the existing order and tick engine, emitted ATTACK_STARTED, consumed energy and changed future group membership and replay samples. Every elapsed frame and event remained byte-equivalent. Final finish times came from the recomputed completed state. The test rider was caught and classification matched the no-command run. First-tick energy use also matched the no-command comparison in this fixture. No extra energy surcharge was introduced. The no-command golden still passed. The inherited pre-race launch places the new group ahead by an initial five-second gap. U3.06 must verify the causal boundary before the command path can advance.

## U3.06 — Future causality

Eleven offline tests passed, including the frozen no-command output and inherited attack-order regressions. The live attack starts at the rider's exact present position. Legacy pre-race orders retain their existing launch behavior. The controlled scenario verified unchanged seed and physical state at intake, an identical repeated application, unique event sequences and group membership, and nonnegative rider motion within the speed-limit distance at every tick through completion. The tested rider's group change arose during the existing movement step.

## U3.07 — Repeated live commands

Three offline tests passed. The second attack at tick 7 builds on the checkpoint advanced from the first at tick 5. Sequences are exactly 1 and 2. A stale-revision apply and a duplicate apply to the successor were rejected. Applying the same accepted command to the same predecessor reproduced one identical successor. Previously elapsed frames and events remained exact, and the continued output contains each attack exactly once.

## U3.08 — Rule discovery and regression before hold

Source inspection verified that the existing tick invokes the effect executor and that the executor ignores non-attack orders. The existing chase effort helper is limited to eligible chase groups on flat profiles and incorporates average energy. No approved rider-level chase or follow rule has been established. No U3.08 acceptance result is claimed. See BLOCKERS.md.

The pre-hold regression run passed 31 tests across nine Vitest files and all three production protection tests. The full set of five frozen output hashes remained exact, including both 96-rider road fixtures. This regression does not establish historical sporting equivalence.

## U3.08 — Chase and follow

22 offline checks passed in eight files. Flat chase reused the inherited flat-stage bonus and charged the boosted speed against unboosted effort. Tests cover increased speed and energy use, a surviving gap, and a catch only when simulated distances cross. Follow tests show a stronger rider leaving at the same position as the source group and a slower rider remaining with it. The chase pace helper is applied only on flat course profiles. On non-flat stages follow uses normal terrain-adjusted movement without a new pursuit bonus. Earlier replay frames remained exact and the frozen micro-stage hash passed.

## U3.09 — Teammate support and effort

Seven offline checks passed. Same-group teammate support activates the existing capped cooperation pace for one tick. Late-stage peloton effort uses the inherited onset and cap for one tick. Extra pace consumes additional energy through the existing speed-cost calculation. The tests reject a non-teammate target and early effort. The boosted actor does not automatically win. Prior replay output and the frozen no-command golden remained exact.

## U3.10 — Server authority harness

Three offline checks passed. The in-memory authority derives the effective tick from server state, verifies principal ownership and rider eligibility, and uses the expected revision to serialize competing requests. The same authorized request returns its original acknowledgement. A different payload or owner with that ID cannot replay it. The elapsed projection contains only current or prior frames and events, preserves already published frames, and clones output so callers cannot mutate the authority.

## U3.11 — Recovery and finalization

Four offline tests passed. A cancelled advance leaves the durable record byte-identical. After an accepted attack and simulated worker interruption, a new authority restored the published prefix and accepted revision, reproduced the uninterrupted continuation, and finalized one attack exactly once. Premature finalization returned no result. Late submission was rejected. Finalization and restoration of a finished race returned the same sealed output, and corrupt recovery data was rejected. This harness does not issue rewards or persist to a hosted service.

## U3.12 — Hybrid benchmark and milestone gate

The complete offline regression passed 133 tests across 28 files and all three protection guards. All five frozen no-command outputs matched their existing golden hashes. In 30 km flat, hilly and mountain simulations with 24, 48 and 96 riders, two managers submitted successive attacks. Every elapsed frame and event was preserved, and each repeated command sequence gave the same result and complete final roster.

| Case | Canonical hybrid hash | Max wall / CPU ms | Max acknowledgement ms | Max sampled heap growth | Result bytes |
|---|---|---:|---:|---:|---:|
| Flat 24 | 6155132e0e162517 | 289 / 375 | 5 | 6496384 | 147855 |
| Hilly 48 | a0d1f86c8087cf52 | 442 / 578 | 4 | 7945240 | 226030 |
| Mountain 96 | 2c085a4117904c3d | 1106 / 1266 | 7 | 11450128 | 410418 |

All cases met the recorded offline engineering limits. The heap figure is a sampled increase. This gate covers the in-memory authority and synthetic road stages. Historical sporting parity and deployed performance remain unverified.


## U4.01 — Isolated fixture viewer

One Vitest fixture test passed. Headless Chrome opened the local bundle at seconds 0, 300 and 600 and rendered 1, 2 and 1 groups, respectively. The fixture imports no engine runtime or database client.


## U4.02 — Course and axes

Both offline tests passed. Distance and elevation use the authoritative 10 km profile. At km 5 the marker maps to SVG x=372. Headless Chrome passed its corresponding pixel-position check at viewport widths 620 and 1280 px.


## U4.03 — Time-driven positions

Three offline tests passed. At seconds 375 and 525, interpolated group positions matched the independently calculated 4/3.75 km and 5.5/5.25 km. Exact checkpoints, group birth and stopping at the last available sample were verified.


## U4.04 — Terrain-dependent speed

Four offline tests passed. The terrain fixture contains precomputed checkpoint speeds of 36, 29.7 and 39.24 km/h. A test independently recomputed the inherited terrain speeds and matched 30-second position changes to eight decimals. The browser renderer interpolates the fixture distances without calling the engine.


## U4.05 — Separate group markers

Five offline tests passed. The split frame places both independent group markers at the same true x=242.4 and offsets their dots vertically. The chase frame places markers at x=372 and x=339.6, and the catch removes the absorbed marker. Names and counts are associated with stable group IDs on the adjoining list.


## U4.06 — Measured time gaps

Six offline tests passed. At second 450, separation was 0.5 km and the time gap at the trailing group location was 37.5 seconds. The leader had slowed by that checkpoint, so using its current speed to infer the gap would be incorrect. A location before the leader first appeared produces an unavailable time gap.


## U4.07 — Group formation and split

Seven offline tests passed. The split event remains hidden until its recorded second 300. A stable peloton ID retains eight riders while two known identities move to the breakaway, and duplicate membership is rejected. SVG nodes retain identity for continuing groups.


## U4.08 — Merge, finish and withdrawal

Eight offline tests passed. After the catch only the authoritative peloton remains. The separate fixture retains a solo rider as an active group and distinguishes nine finishers and one withdrawal at the end, with no obsolete markers or duplicated riders.


## U4.09 — Responsive local playback controls

Nine offline tests passed. The clock tests verify pause, scaling, clamping and live boundary behavior. The fixture viewer uses animation frames and native keyboard-accessible seek and speed controls. These controls are local presentation controls and never advance simulation state.


## U4.10 — Versioned hybrid timeline

Twelve tests passed. The local loopback demo served the real in-memory authority. A live attack advanced revision zero to one, preserved the entire elapsed frame prefix, and emitted a recorded attack. Stale responses, changed history and future outcomes were rejected. Live state contains authoritative status information only for elapsed frames.


## U4.11 — Live tactics and resync

13 offline checks passed in 12 files. Two real Chrome tabs against one loopback server converged to revision 1 after an attack. The browser showed accepted and rejected responses, manual reconnect restored the authoritative view, and the service denied an unowned rider and a cross-origin clock request. The initially throttled background tab now snaps to elapsed data instead of waiting on animation frames.


## U4.12 — Visual regression gate

The full offline run passed 144 checks across 39 files and all three protection guards. All five frozen no-command hashes and three hybrid benchmark hashes matched. The final 11 viewer checks passed again after visual refinements. The Chrome evidence suite verified two tabs, acceptance and rejection, resync, elapsed history, completion, 16x playback, pause and seek, and a race clock unaffected by replay controls. Six synthetic captures are in demo/race-replay/evidence. Plots were assessed at desktop and narrow widths; no production service or deployment was used.

## Milestone 4 follow-up — Matched live attack acceptance

This is additional evidence for the existing Gate 4, with the checklist unchanged at 48/60. Race A used the deterministic runner with no live command. Race B used the existing live authority with exactly the same synthetic ten-rider input, course, attributes and seed. The authority accepted an attack at tick 5, or second 150. Every already-published frame and event matched Race A byte for byte through the command boundary. The comparison labels an attempt successful after a measured lead of at least 100 m for three consecutive recorded samples. This threshold affects presentation only.

| Scenario | First outcome | Maximum separation | Race A rank / time / energy used | Race B rank / time / energy used |
|---|---|---|---|---|
| Fictional Rider 10 | Successful at 270 s | 1.724768 km | 1 / 1020 s / 2.619366 points | 1 / 870 s / 2.248578 points |
| Fictional Rider 1 | Unsuccessful at 180 s | 0 km at recorded samples | 10 / 1020 s / 3.235494 points | 10 / 1020 s / 3.235494 points |

The strong rider finished 150 s earlier and used fewer total energy points in this simulation. There was no separate attack surcharge added for this demonstration. The weaker rider launched according to the event log and was back in the peloton at the first checkpoint after launch. Each baseline had 12 events. Each attacked run had 16, including the authoritative order and launch events. The browser compares every rider's rank, time and energy, and both event streams.

The combined regression run passed 146 tests across 40 files and all three protection guards. All five frozen no-command hashes and the three hybrid benchmark hashes remained unchanged. Headless Chrome verified the replay navigation, executing/successful/unsuccessful labels, two visibly separated markers only in Race B, and all ten comparison rows. Three synthetic captures are in demo/race-replay/evidence. No simulation mechanics changed.

## U5.01 ? Offline infrastructure preparation

Prepared INFRASTRUCTURE_PLAN.md on sanitized baseline 246a975597ef9fcf189eaea008939800dd20cf96. Supabase public documentation lists Pro at $25/month before tax with one Micro covered by the $10 monthly compute credit. Expected Micro capacity is provisional pending integrated load testing. No project, site or migration was created.

- Inventory expected metadata only with valid path and line pointers. Observed 4,804 rows across 419 of 469 scanned inert SQL references and 834 literal call sites across 126 source files. All pointers passed bounds checks. The catalog is lexical and needs dependency and privilege reconciliation in U5.02.
- Sandbox gate expected to reject missing and unapproved identities. Observed 3/3 Node guard tests pass. The allowlist remains empty.
- Local replay comparison and timeline suite passed 13/13 in 12 files.
- Expanded race-engine selection returned 235/236 in 37 files. The retained multi-group adapter test expects snapshots at 0, 30, 60, 90 and 120 seconds, while the observed output stops at 90. This preparation changes no source or tests.
- Unfiltered Vitest discovery exited 1 with 37 failed files and 19 failed tests. It includes Node test files requiring their own runner, legacy checks for withheld production worker files and existing simulation assertions. Treat these results as baseline triage for scoped integration verification. Keep production-connected workers quarantined.
- Checklist retains 60 tasks and 48 verified passes. The U5.01 provisioning gate remains blocked pending explicit cost approval and independent configuration and access verification.

## U5.01 - Existing Pro organization revision

The revised plan targets one standalone Micro in the existing Pro organization. At $0.01344/hour, 730 hours costs $9.81 before unused credit, tax and shared-quota overages. Owner-side billing confirmation is pending. No provisioning, database connection or migration was performed.

- Target guards passed 5/5 with Node. Verified that a missing or unapproved project fails closed, direct SQL requires the exact project host and role, IPv4 session pooling requires both the pinned host and project-qualified role, and modified TLS, database, port and query options are denied. Deploy is disabled. The approval pin stays empty.
- The synthetic adapter fixture finishes at 90 seconds. The corrected assertion checks the 0, 30, 60 and 90 second source snapshots and verifies the adapter maps every frame number, timestamp and distance. Engine and adapter implementation stayed unchanged.
- Explicit offline race-engine and replay selection passed 249/249 across 49 files, including the frozen no-command and hybrid checks.
- Full Vitest discovery rerun returned 1,124 passed and 18 failed tests across 117 files (81 passed, 36 failed). Before this revision it returned 1,123 passed and 19 failed. The adapter failure cleared. Remaining failures include legacy simulation assertions, production worker/source expectations and test files requiring separate discovery or runners. No pass is claimed for the repository-wide suite.
- U5.01 remains blocked and 48/60 tasks remain verified.

## U5.01 - Final offline preparation and baseline triage

Ran the same local Vitest version/configuration against this checkout and a clean archive of the sanitized root `d7efe2edfcda15c09bc862f418ed7e3f8feaf189`. Neither run used the inherited checkout or accessed a database. Current Vitest reported **1,124 passed, 18 failed** and 81/117 passing files. The sanitized root reported **1,063 passed, 20 failed**. Every current failed assertion reproduces at the sanitized root. Its two additional failures were stale 120-second assertions in the stage and adapter tests, already corrected in `e33feda` and `cc9e7ef`. No sporting rules changed.

| Suite | Failed assertion | Classification and observed evidence |
|---|---|---|
| dnfDnsIncidencePilot | Extreme fatigue incident incidence | Inherited. Expected positive count, observed zero |
| roadRaceDirectorRuntimeV2 | Established break survives a tick | Inherited. Observed 133.2926 versus bound of 18 |
| roadRaceDirectorRuntimeV2 | Coordinated chase overrides early-catch protection | Inherited. Observed gap 115.43125 versus 0.3 |
| roadRaceDirectorRuntimeV2 | Hilly survivor count remains an audit expectation | Inherited. Observed 20 versus below 20 |
| runRaceEngine | Attack launch has extra energy cost | Inherited. Observed 16.101308 versus 13.479514 |
| runRaceEngine | Single backend calculation, never replay-page calculation | Missing test dependency. Quarantined worker file |
| runRaceEngine | Final checkpoint is the only result-visibility gate | Inherited. Legacy JSX source string differs |
| runRaceEngine | Backend ownership, sync rejection and playback speeds | Missing test dependency. Quarantined worker file |
| runRaceEngine | One engine run and downloadable audit | Inherited. Legacy audit heading absent |
| runRaceEngine | Phase 4 bridge stays in canonical corridor | Inherited. Distance differs by 0.0551109 km |
| runRaceEngine | Single backend call receives canonical Phase 9 inputs | Missing test dependency. Quarantined worker file |
| runRaceEngine | Phase 9 inputs stay backend-only | Missing test dependency. Quarantined worker file |
| runRaceEngine | Autonomous incident groups become one chase group | Inherited. Expected positive count, observed zero |
| runRaceEngine | Sprint-zone timing and finish position without injury | Inherited. Expected false, observed true |
| runRaceEngine | Phase 9/10 calculation ownership | Missing test dependency. Quarantined worker file |
| runRaceEngine | Phase 11B worker-only execution and read-only replay | Missing test dependency. Quarantined worker file |
| runRaceEngine | Protect-leader helpers collect classification leader | Inherited. Observed zero helpers versus five |
| runRaceEngine | Steep-climb protect-leader attempt can fail physically | Inherited. Observed zero helpers versus five |

All six missing dependency checks expect `supabase/functions/universal-race-stage-runner/index.ts`. Preserve quarantine. Verify equivalent behavior with a sandbox worker after integration. The other 12 failures are baseline differences. No Uranius-introduced regression was identified in this set. Review applicable current product expectations before touching simulator logic.

Unfiltered Vitest also discovers standalone diagnostics and Node test files as empty suites. Ran tracked `.test.mjs` files separately with Node's native runner. Current checkout reported **25 passed / 15 failed** versus **23 passed / 15 failed** at the sanitized root. Failures concern withheld legacy artifacts and legacy application expectations. Both test scopes remain red overall. Running the Node files with their native runner addresses test discovery without hiding the legacy failures. The explicit Uranius race and replay selection previously passed 249/249.

PGlite 0.3.16 installed from the offline cache with lifecycle scripts disabled. Rehearsed all four ordered migrations in process with a minimal managed Auth shim. Manifest hashes, ledger order, wrong or missing identity denial, route endpoints, fields of 100/150/200, anonymous denial, two distinct owners, cross-team isolation and client write/private-table denial all passed. This verifies PostgreSQL behavior of the preparation tranche locally. Managed Supabase behavior and app integration still require the later gates. Target guard passed 5/5. The initialization command denied missing configuration before invoking any database client. No remote SQL or provisioned resources were used.

## U5.01 - Hosted verification and U5.02 preparation

The exact-project metadata GET confirmed Project Uranius (sdtsivgtcaoaeoihcwzd), eu-central-1, ACTIVE_HEALTHY, and PostgreSQL 17, Supabase build 17.12.0.000. Scoped table/migration reads returned zero application tables in the three checked schemas and zero tracked migrations. The owner reported provisioning and confirmed the $10/month base. No SQL writes or access to any other project were performed.

The guard now pins the verified ref and API origin and rejects all other projects. The direct SQL target requires the exact project hostname, database, TLS mode and operation-specific role. No pooler is pinned. Six guard tests passed. The initializer refused to start without an explicit application argument before any client invocation. It also checks the server major, migration login and fresh schemas before DDL.

Two PGlite rehearsals passed on PostgreSQL 17.5, matching the hosted major. They covered the manifest-ordered synthetic tranche, role and dirty-schema preflight, identity, ledger and RLS. PGlite's template database did not support the CREATE grant needed to rehearse as the migration login. The SQL tranche was applied under the local fixture database owner and the migration-login preflight was tested independently. The exact managed build and grants still need the approved remote rehearsal. No simulator or gameplay files changed.

## U5.02 - Controlled initialization preflight

Confirmed the exact ref, direct host, ACTIVE_HEALTHY status, PostgreSQL 17 and zero checked tables or tracked migrations. Six protection guard tests and both offline PostgreSQL rehearsals passed, including exact matches for all four manifest hashes. The approved minimum-privilege role SQL was reviewed and tested in the offline database. The local secure connection prerequisites were absent. No remote role creation or migration was attempted, so there is no hosted migration ledger or post-write catalog to verify.

## U5.02 - Windows connection setup

EDB PostgreSQL 17.12 extraction succeeded. The installer matched the WinGet SHA-256 and passed the EnterpriseDB Authenticode check. The portable client is outside Git. PowerShell parsing, six sandbox guards and both offline PostgreSQL rehearsals passed. The rehearsal also ran the new verification SQL against the synthetic catalog and compared the four manifest hashes, counts and privilege checks.

The pinned Uranius host accepted a direct IPv6 TCP connection. A passwordless psql probe used only the downloaded CA and verify-full with GSS disabled and password file lookup disabled. It reached PostgreSQL's password challenge, establishing certificate and hostname verification. Authenticated database identity, the migration-role bootstrap, remote migration application and hosted verification are pending private terminal credential entry. No role or migration writes occurred.

### U5.02 - Windows PowerShell 5.1 manifest regression

Reproduced the failure without network access. Windows PowerShell 5.1 returned one outer element containing a four-entry array when the ConvertFrom-Json pipeline was wrapped in @(). The script now assigns the parser result directly and validates its array type, count, order and file hashes before client setup. The offline manifest test passed on Windows PowerShell 5.1 for all four entries and SHA-256 hashes. Six sandbox guard tests and two local PostgreSQL rehearsals passed. The approved manifest and numbered SQL files have no diff. No remote database connection or write was attempted.

### U5.02 - Windows private password prompts

The reported stall occurred during a psql invocation that combined -W login prompting and the interactive password command under PowerShell 5.1. The exact console failure was not reproduced. Replaced both native prompts with labeled, masked PowerShell input and a separate read-only login/TLS/fresh-state check before bootstrap. The revised psql child has no prompts, receives SQL over stdin and the login password through its process environment. A confirmed distinct migration password is converted to SCRAM client-side. Child errors are sanitized and bounded by timeouts. The guarded initializer now has a process timeout too.

Offline PowerShell 5.1 tests passed for SCRAM derivation against an independent implementation, salt freshness, child-environment isolation, no credential arguments, sanitized failures and forced timeout. The manifest regression, six sandbox guards and both PostgreSQL rehearsals also passed. The manifest and four approved SQL files did not change. No database connection, role creation or migration was attempted. The owner reports the hosted database is still fresh.

## U5.02 - Managed Auth permission diagnosis and resume rehearsal

Native disposable PostgreSQL 17.12 with a restricted migration login reproduced SQLSTATE 42501 for old 002 at team_owners REFERENCES auth.users(id). With just that FK removed, old 003 failed at the first auth.uid() policy on the same schema privilege. Both transactions rolled back. Native PostgreSQL then applied all four revised manifest entries and ledger writes as the restricted login without managed Auth permissions. Read-only ledger, synthetic counts, RLS checks and sample authenticated team scope passed. The local fixture server was stopped. The original hosted statement failure was not captured.

The revised manifest SHA-256 is ea319037da44cfeb255e2555043997faa841156ec95c9d54fedc4974b7c39f28. Only numbered migrations 002 and 003 changed. PowerShell manifest/batch tests, six target guards and both PGlite suites passed. PGlite checks included malformed, missing and user-metadata-only claim denial, two distinct owner scopes and client mutation denial. No hosted role, grants, migrations or data were changed.

## U5.02 - Windows PostgreSQL transport repair

A Windows PowerShell 5.1 fixture delayed reading stdin for seven seconds. The old StreamWriter.WriteAsync(...).Wait(5000) timed out after 5,014 ms when the input exceeded the pipe buffer. psql can wait for connection and authentication before reading stdin, so the old input deadline could fail before the configured connection timeout. The exact timing of the reported hosted incident was not independently observed.

PowerShell now passes its bounded batch to the local Node runner through the child environment. The runner supervises psql noninteractively with one deadline for process and pipe I/O, and reports sanitized connection, authentication, SQL and process failures. The numbered initializer uses the same runner. The resume path performs SELECT 1 in a separate read-only transaction before the fresh-state preflight. Exact host, project identity and verify-full remain enforced. The owner reports an existing restricted role and an empty application catalog. No hosted connection or write was attempted.

PowerShell 5.1 regression passed delayed startup, all 16,000 input characters, forced timeout with verified child exit, and sanitized errors including SQLSTATE 28P01 and 42501. A native local psql 17.12 read-only SELECT 1 also passed. All four manifest hashes, six guard tests and two offline PostgreSQL rehearsals passed. The four numbered files and manifest had no diff.

## U5.02 - Hosted foundation verification and U5.03 offline preparation

Scoped read-only queries confirmed stored project identity sdtsivgtcaoaeoihcwzd and the four ledger hashes below. The same hashes were verified against the local manifest and numbered files.

| Migration | Applied SHA-256 |
|---|---|
| 001_identity.sql | 87755f1d12a0b983d016e039d4ceb22aea1e5c165b65c2e6888049805fefbadd |
| 002_reference_schema.sql | 6cad841d012117a02daf7e89555cc870da5f9a5f90b4e4c8b7dfee52b84ed45f |
| 003_access.sql | b42c96b647afd9b62573c75cd922b4f8de3eff9e39c5b1c8dd2ccd2f40afe8ee |
| 004_synthetic_reference.sql | e788bf6cab85f12adce0a9227534cca57e318b15aaa69474ef2e5a950472b317 |

Observed 20 teams, 200 riders, two equipment rows, one season, 17 terrain points and 100/150/200 starters on 120/160/200 km routes. All 28 catalog constraints were validated, including six FKs. Seven orphan checks and rider-range checks returned zero. The eight catalog tables have RLS and one SELECT policy each. The two private tables denied direct client ACL checks. Zero Auth users and zero ownership rows. No application triggers, cron extension, network extension, buckets or application publication tables. Confirmation covers database-visible state. No dashboard configuration was changed.

See reference/DB_DRIFT_AUDIT.md for the full reference index and remaining requirements. The offline synthetic world smoke test loaded the reviewed SQL and advanced all three canonical inputs through 90 seconds using the existing hybrid engine. Catalog memberships, route endpoints and unrevealed final results passed. Hosted game login, full reconstruction and the remaining U5.03 imports are still pending. No remote writes were performed during verification.

## U5.02 - Dependency classification and migration 005 rehearsal

Classified 834 literal caller occurrences by section and deduplicated them into 490 kind/name pairs, with 639 section entries. Audited the exact zero-argument club lookup and the club projection expected by Login, App and clubContext. See reference/DB_RECONSTRUCTION_PLAN.md for unresolved dynamic contracts and feature gates.

Migration 005 ran as the restricted role on disposable native PostgreSQL 17.12 after loading all four unchanged foundation migrations. Wrong identity refused, an injected failure rolled back both DDL and the fifth ledger row, a good apply produced five entries and replay was denied. Offline assertions passed for separate manager reads, missing subject, anonymous exposure denial, private schema denial and no client mutations. The synthetic rows inserted for verification were rolled back. The loopback server was stopped. The synthetic stage fixture and frozen no-command tests passed, including the 20 unique fictional club identifiers.

Manifest SHA-256 8d7e8c514e87c2cd8c9d9b7b19bd4d663b4d53e9b144864e9a46bb69e0a9b6ce. Only package 005 awaits approval. The hosted foundation remains unchanged. U5.02 and U5.03 remain open.

## U5.02 - Approved 005 preflight

The owner approved only 005 with manifest SHA-256 8d7e8c514e87c2cd8c9d9b7b19bd4d663b4d53e9b144864e9a46bb69e0a9b6ce. Local SQL hash 9550e9ef78288f9286387c43595e6649bd8bcea378d29b0db665d0b048a065fc matched. Live read-only preflight confirmed the exact stored identity, restricted login without memberships, database CONNECT/CREATE, all four expected ledger hashes and no standard history or uranius_game schema. Counts are 20 teams, 200 riders, 3 stages, 17 terrain points and 450 starters. Baseline ordered-row fingerprints (MD5 for drift comparison only) are teams d0f67d5c74a1885d2b7156cecfd730d7, riders 0fcfc029bbf6ccd9920068a96cd278ac, stages 820d42dfb431e46dccc5c065fe1bda12, terrain 367c8873d72f6432154523afac099c52 and startlists 7183949cbc56baa038df7948c0e8b367. Both private tables still lack RLS as expected before 005. The project-scoped security advisor returned no lints in this preflight.

The pinned direct-host verify-full probe reached the password challenge. No migration login credential was available to the agent process, so authenticated local validation and the first write remain pending private terminal input. No remote writes or hosted synthetic isolation tests were run. PowerShell branch checks rejected a role bootstrap path and wrong digest before reaching psql. The exact reviewed initializer is unchanged.

## U5.02/U5.03 - 005 confirmed and 006 rehearsed offline

Owner verification confirmed 005 applied with all five approved ledger hashes, club_profiles RLS, an invoker clubs view and RLS on both private tables. Counts remain 20 teams, 200 riders and 450 starters, with zero Auth managers and owner mappings. Owner-reported security advisor results were no security-critical findings and two informational notices. No hosted SQL was executed in this turn.

Migration 006 was rehearsed on disposable PostgreSQL 17.12 after applying the exact five-file foundation under the restricted role. The one-file manifest and SQL checksums matched. A forced failure rolled back 006 and its ledger row. Successful rehearsal produced six ledger records and duplicate application failed. The two synthetic subjects each saw one own club, ten own riders, one own balance and the three shared calendar entries. Repeat bind retained exactly two mappings. Duplicate and conflicting subjects were denied. Fixture writes were rolled back and the loopback server was stopped.

The local headless Chrome smoke used the original Login component and getMyClubContext, with a fixture-only Auth transport and limited club-dashboard projection. Both fictional managers passed login routing and club display. This confirms the local component path only. Hosted Auth and full Overview remain untested. No game or engine logic changed. The 006 approval package and next interface contracts are documented under database/reconstruction/world and reference/DB_RECONSTRUCTION_PLAN.md.

## U5.02/U5.03 - Windows execution path for 006

Added the dedicated SyntheticWorld switch to the private terminal wrapper. Conflicting package switches, missing ResumeExistingRole and a wrong digest were rejected before psql setup. The wrapper dispatches only the existing reviewed 006 runner. Neither the SQL file nor its manifest changed.

The complete Windows PowerShell 5.1 path passed with PostgreSQL 17.12 on a disposable loopback TLS database. The proxy verified the wrapper's exact target host, restricted login and verify-full setting before directing psql to the fixture. The run passed the login probe, rejected a changed 005 ledger hash, rolled back a forced SQL error, applied 006 once and rejected replay. The sixth hash matched, Auth and ownership tables remained empty, and the separate fixture exercised cross-manager club, rider and balance isolation. The loopback server was stopped. No hosted SQL was executed.

## U5.03 - Post-006 hosted verification and manager Auth proposal

Scoped read-only queries verified all six ledger entries and stored project identity. Observed 20 profiles, 20 opening balances, three calendar rows, manager slots Teams 1/2, 200 riders, 450 starters, zero Auth users and zero owners. Client schema USAGE and bind EXECUTE were both denied. No hosted writes or sign-in calls were made.

The private manager wrapper was exercised with mocked Auth and actual disposable PostgreSQL 17.12 over loopback verify-full. Both confirmed identities were verified against the exact Auth endpoints, signed out, and passed the proof-only run with zero writes. Two calls with binding kept exactly two matching owners. The disposable Auth table remained empty. Existing SQL tests passed cross-manager club/rider/balance isolation, anonymous and private binding denial and shared calendar reads. The local Chrome smoke passed login, scoped fixture dashboard and logout for both fictional accounts. It used the original Login and club-context path. Hosted Auth creation, live identity proof/binding and full Overview remain pending.

## U5.03 - Synthetic Auth diagnostics

The owner reported exactly two confirmed synthetic Auth users and an HTTP 555 response from the pinned token endpoint. No hosted request was made during this correction. The wrapper reports only the stage, HTTP status, allowlisted classification and a validated request ID or unavailable marker. Windows PowerShell 5.1 can leave the JSON error in the WebException response stream, which is now read only for bounded JSON 4xx responses. A server or gateway error is classified before any Auth error code and is never treated as invalid credentials.

Offline PowerShell 5.1 cases passed for 400 invalid credentials, 400 unconfirmed/unknown, 429, 500, 555, no-response timeout, successful retry, single-request NoRetry mode and failed logout. A native loopback HTTP fixture verified actual WebException status, header and body extraction for 400 and 555 without emitting raw error bodies. The full disposable TLS rehearsal still verified identities with mocked Auth before binding, and confirmed the proof-only path wrote no ownership rows. No Auth accounts, passwords, hosted data or migration files changed.

## U5.03 - Independent SDK verification and UTF-8 repair

A native Windows PowerShell 5.1 HTTP loopback comparison confirmed the old application/json string-body path replaced non-ASCII password characters. Sending explicit UTF-8 bytes and charset preserved the exact fixture password. The repaired PowerShell request helper and regression tests passed. The official Supabase JS client 2.98.0 verifier passed four offline tests, including exact Unicode/space preservation, pinned phase sequencing, cleanup, HTTP 400/555 sanitization without retries and key-format rejection. A Windows terminal test confirmed hidden input and pre-network rejection of an invalid fixture key.

The owner reported repeated hosted invalid_credentials. Hosted verification requires the owner's private local input. No hosted request, password reset, account recreation, binding change or migration was performed. The independent verification and separately gated existing-UUID password-update procedure are in AUTH_BINDING_REVIEW.md.

## U5.03 - Owner binding confirmation and database-backed frontend smoke

The owner reported both hosted logins and committed mappings A/Team 1 and B/Team 2, ten riders and 10,000 opening credits per team, no ownership orphans, and all six migrations and fictional race data preserved. Hosted mapping evidence is owner-supplied. No hosted change or server credential was used this turn.

The disposable native PostgreSQL 17.12 TLS rehearsal applied the exact six migrations and committed only synthetic test bindings to the fixture. The loopback dashboard then used the existing Login and club-context UI with offline identity transport and native PostgreSQL reads under RLS. Both browser managers passed sign-in, own club, ten riders, own balance 10,000, shared three-entry calendar and logout. Direct HTTP assertions covered anonymous rejection, wrong origin, each manager's distinct club and invalidation of the previous cookie after logout. The database suite separately verified cross-manager club, rider and balance exclusions. The loopback PostgreSQL server was stopped. No original UI or engine files were changed.

The proposed hosted access and leaked-password-protection recommendation are in database/synthetic-world/HOSTED_SMOKE_REVIEW.md. Live browser login against hosted Auth and the full Overview remain pending.

## U5.03 - Dedicated smoke reader and loopback HTTPS preparation

The 007 approval package requires the exact six prior hashes and contains a separately hashed restricted role bootstrap. Native PostgreSQL 17.12 verified the guarded seventh ledger entry, direct verify-full reader query, both bound synthetic managers' own clubs/rider counts/balances, the shared calendar, no Auth-role membership, no private schema access and denial of ungranted rider field and UPDATE privileges. The existing SQL and browser suites continued to pass anonymous, cross-manager and logout checks.

A native HTTPS session test rejected an untrusted certificate, rejected unapproved origins and proved Secure, HttpOnly and SameSite cookies plus server-owned identity and logout revocation. The hosted-capable app started with a local trusted test certificate and served its HTTPS login assets and anonymous dashboard denial. It made no hosted Auth or SQL requests. Auth SDK success/failure tests, the PowerShell Auth diagnostics and manifest tests, sandbox guards and PGlite rehearsals passed. Full hosted login and real Overview remain pending.

The unfiltered Vitest run reported 1125 passed and 18 failed assertions, compared with 1124 passed and 18 failed in the recorded baseline. Its file-level failures also include suites registered with the native Node runner. The unfiltered native Node run reported 30 passed and 15 failed, matching the 15 previously recorded native-runner failures.

## U5.03 - Hosted activation preflight

Verified approved local and GitHub commit 3a3215af4ff0367e3441362a0b7e7faaafd906df, GitHub Actions disabled, and exact approved manifest, bootstrap and 007 file hashes. PostgreSQL 17 client and local CA file paths exist. The project-scoped security advisor returned three informational private RLS notices and the existing leaked-password-protection warning. No hosted database connection, SQL write or browser login was attempted. The hosted TLS, ledger, role and browser acceptance checks remain pending private local credential input. The exact steps and proposed retirement procedure are in database/reconstruction/smoke/HOSTED_ACTIVATION.md.

## U5.03 - 007 management-connection rehearsal

Native PostgreSQL 17.12 and Windows PowerShell 5.1 applied the exact management statement as postgres in the disposable fixture. Wrong project, wrong ledger hash, BYPASSRLS reader and duplicate execution were rejected. A forced ledger insert error after grants verified rollback of those grants and preservation of six ledger entries. Success recorded the canonical seventh hash, preserved fixture rows and RLS predicates, and passed both scoped reader queries over local verify-full TLS. The existing anonymous, isolation and sign-out browser checks also passed against the disposable database. No hosted database connection or write was made.

## U5.03 - Management role ownership and restoration

PostgreSQL 17.12 rehearsed the exact revised SQL with a real non-superuser postgres session, a separate bootstrap administrator and migrator-owned objects. Direct SET ROLE and private ledger reads failed beforehand. The statement applied 007, restored the original grant rows exactly and again denied SET ROLE. Wrong project, checksum drift, a BYPASSRLS reader and duplicate execution were rejected. A forced final ledger failure restored membership and rolled back grants. Both manager-scoped reads passed after the successful run. No hosted SQL was executed.
## U5.03 - Hosted Uranius browser acceptance and independent offline session security regression (2026-11-23)

The owner provided browser screenshots showing the pinned loopback HTTPS smoke at `https://127.0.0.1` with the **hosted** Project Uranius sign-ins: Manager A resolved Fixture Team 1 and Manager B, in a separate InPrivate session, resolved Fixture Team 2. Both displayed 10 scoped riders, 10,000 opening credits and 3 calendar entries. The owner additionally confirmed that Manager B's logout prevented reopening the dashboard, while a refresh of Manager A's independent session still displayed Team 1. Screenshots contain no passwords, cookies or Auth subject IDs. This is limited to the hosted Auth and restricted database dashboard projection, not the complete game Overview.

The previously approved migration 007 was applied once through the project-scoped Supabase integration using the exact reviewed management SQL checksum `03a7dc3e602be318ef957c1761357cf86955c7e7dce19d0bc35d9731168cb8af`. Independent readback verified the canonical seven-entry ledger (six original hashes preserved), the expected two manager mappings, 20 teams, 200 riders, 450 starters, 3 stages, 20 club profiles and 20 opening balances of 10,000 credits. Reader ACL inspection confirmed schema USAGE on `uranius_catalog` and `uranius_game` only, narrow column SELECT grants, two function EXECUTE grants, zero writable relations and no `uranius_private` USAGE. The six SELECT policy role lists now include the reader without changed predicates; original membership rows returned after temporary owner-role restoration.

An additional **offline-only** Node.js regression, `tests/uraniusSessionIsolation.mjs`, ran successfully with a copy of the unchanged reviewed `club-dashboard-adapter.mjs` using localhost and fictional credentials. It verifies anonymous and forged-cookie denial, invalid login, missing/wrong Origin denial, cross-tenant subject/team spoof attempts, simultaneous manager independence, logout and replay rejection, session expiration, and rejection of an old session despite a simulated upstream logout error. This tests the adapter logic, **not** hostile HTTP requests to the owner's running hosted loopback service. Run in the repository with `node tests/uraniusSessionIsolation.mjs`; the existing TLS-specific regression remains `node tests/uraniusHttpsSessions.mjs <cert.pem> <key.pem>`.

U5.03 remains **IN_PROGRESS**, not PASS: the complete cloned game's baseline smoke and hosted adversarial HTTP requests have not been independently recorded. GitHub Actions were not enabled, and no hosted database writes, account changes, production connections or application deployments occurred in this verification step. The original ProPeloton Manager was not modified.

## U5.03 - Credential-free loopback HTTPS denial probe (2026-11-23)

Added `tests/uraniusHostedNegativeProbe.mjs`. The pinned-target script accepts only `https://127.0.0.1:PORT`, loads the local mkcert `rootCA.pem` (or an explicit `--ca` file), and uses Node HTTPS with full certificate verification. It sends no real account names, passwords, publishable keys, database credentials or valid cookies. Its 11 non-mutating negative checks cover anonymous dashboard access (401), forged cookie (401), unauthorized Origin (403), forged Host rejected by TLS name validation, absent Origin and wrong Content-Type for login (403), cross-origin logout (403), unsupported logout method (405), an unrecognized tenant-query route (404) and an unknown private path (404). Login requests deliberately use invalid placeholder values and are denied before reaching Auth.

**Execution evidence:** The new probe was executed in an isolated local HTTPS fixture using the unchanged Uranius session adapter and a temporary certificate signed for loopback. All 11 checks passed. The independent offline session-isolation regression (`tests/uraniusSessionIsolation.mjs`) was also executed and passed, including expiry and replay denial after a simulated upstream logout error. These tests did not reach the owner's actual running localhost server or hosted Supabase, so hosted negative acceptance is still pending.

Safe owner command after pulling latest GitHub main, while the existing reviewed HTTPS runner is active in a *separate* terminal:

```cmd
cd /d "C:\Users\Aleks\Desktop\Project-Uranius\.uranius-upload-review"
git pull origin main
node tests\uraniusHostedNegativeProbe.mjs https://127.0.0.1:64055
```

Use the actual port printed by the locally running runner, which can change after each restart. The script discovers mkcert's trusted local CA using `mkcert -CAROOT` and never disables TLS verification. Never run this against a public host. No other hosted writes or project settings changed. U5.03 is IN_PROGRESS pending owner-executed negative probe and full clone baseline smoke.

## U5.03 - Live loopback HTTPS denial probe: owner-observed PASS (2026-11-23)

The owner ran `node tests\\uraniusHostedNegativeProbe.mjs https://127.0.0.1:59403` from the Project Uranius checkout with the reviewed local HTTPS adapter running against the hosted Uranius Auth/database integration. The owner supplied the terminal output from this live listener. **All 11 checks passed**:

| Check | Observed result |
|---|---|
| Anonymous dashboard | HTTP 401 |
| Forged cookie | HTTP 401 |
| Wrong Origin for dashboard | HTTP 403 |
| Wrong Host | Rejected by TLS certificate identity validation |
| Missing Origin for login | HTTP 403 |
| Wrong Origin for login | HTTP 403 |
| Wrong login Content-Type | HTTP 403 |
| Wrong Origin for logout | HTTP 403 |
| Disallowed logout method | HTTP 405 |
| Unknown tenant query path | HTTP 404 |
| Unknown private path | HTTP 404 |

The script verified loopback TLS identity and sent **no real credentials, sessions or hosted data**. This supplements the prior owner's actual Manager A/Manager B successful browser logins and logout isolation. The negative requests do not prove a complete cross-owner data breach test against arbitrary authenticated endpoints, and do not exercise the full game Overview. No database change, deployment, scheduled job or original ProPeloton Manager action occurred. U5.03 remains **IN_PROGRESS** until the complete game baseline smoke under the sandbox-only integration is verified and recorded.

## U5.02/U5.03 - Authoritative game-clock compatibility first slice (2026-11-23)

After 11/11 live loopback HTTPS negative-access checks, development advanced to the real clone's game clock and Overview schedule prerequisites. Read-only Supabase inspection confirmed three synthetic stages (IDs 1/2/3, season 1 days 7/8/9, distances 120/160/200 km, starters 100/150/200 and participating teams 10/15/20). The live Uranius DB currently lacks an authoritative `game_state` table, accepted team-entry records, and the `get_current_game_date_date()` RPC; only `request_uid()` and `get_my_club_id()` are present in the Uranius application schemas.

Source provenance review found an early `current_date` stub, **superseded** by the sanitized later `get_current_game_date_date()` from `game_state`, with season year `2000 + season_number - 1`; `get_current_game_date_parts()` exposes four read-only fields. The original Overview RPC `get_overview_race_schedule_v1` is called in React but has no definition in the sanitized inventory. Its accepted-race contract is not approved for reconstruction. These findings and file references are recorded in `database/reconstruction/overview/README.md`.

Added offline-only `database/reconstruction/overview/game-clock-contract.mjs` and `tests/uraniusGameClockContract.test.mjs`. **9/9 Node tests passed locally** using the same code slice: authoritative clock required (no browser-current-date fallback), season 1/2, leap day, invalid date rejection, three-stage ordering without invented calendar dates or accepted entries, and fail-closed Overview schedule gating. Command: `node --test tests\\uraniusGameClockContract.test.mjs`.

No original React route was switched to a fixture adapter; no hosted schema, Auth, account, worker, API exposure, payment or scheduling settings were modified. The `game_state`/accepted-entry DB contract reconstruction is still required before a full-game browser baseline. Status remains **U5.02 BLOCKED, U5.03 IN_PROGRESS, 49/60**.

## U5.02 — Clock migration 008 review-only package (2026-11-23)

Prepared (not executed): `database/reconstruction/clock/008_game_clock_v1.sql`, manifest SHA-256 `f3dadf7b7934e1c8677d24af2d0a57b2be19768f0bc2dc6b45729618c28e349b`, `tests/uraniusGameClockMigrationPreflight.test.mjs`, and detailed `database/reconstruction/clock/README.md`.

Based on the original *later* sanitized game-date SQL, the candidate is a **frozen synthetic Season 1/2000-01-01 clock**, with a single `id = true` row, `is_paused = true`, PostgreSQL calendar validation and three `SECURITY INVOKER` RPCs with original return signatures. Owner-backed SELECT RLS is for `authenticated` only. No `anon`/smoke-reader grants, table writers, clock jobs, scheduler, result publication or changes to the restricted reader's existing privileges. This does **not** implement the missing accepted-entry/RPC Overview schedule and is not wired into the real frontend.

The candidate SQL independently passed **eight static source/permission guard checks** against the fetched GitHub file and the exact seven existing migration hashes. The seven additional Node test cases were authored and committed, but **were not executed in the native checkout** during this session. **No disposable PostgreSQL 17 rehearsal or management-connection apply wrapper has been completed**; the source DDL for the complete original `game_state` is absent. These are mandatory approval blockers, not mere documentation gaps.

A final **read-only** Supabase inspection after the commits confirmed `sdtsivgtcaoaeoihcwzd`, seven ledger entries, zero 008 entries, no `uranius_game.game_state`, two owner mappings, 200 riders and three stages. No hosted DDL or write occurred. Progress **49/60**: U5.02 BLOCKED; U5.03 IN_PROGRESS.

## U5.02 — Native clock 008 runner staged and 16 Node tests confirmed (2026-11-23)

A local, non-networked test environment executed the two committed Node test files, with their Git blob SHAs matched to the live GitHub repository: `node --test tests/uraniusGameClockContract.test.mjs tests/uraniusGameClockMigrationPreflight.test.mjs`. **Observed 16 PASS / 0 FAIL:** nine clock/fixture behavior checks plus seven migration/static guard tests. The candidate SQL SHA-256 remains `f3dadf7b7934e1c8677d24af2d0a57b2be19768f0bc2dc6b45729618c28e349b`, exactly matching the committed manifest. The test results prove only JavaScript behavior, pinned SQL bytes and static ACL/guard patterns; they do **not** prove PostgreSQL execution.

Added `tests/uraniusClockNativePg17.mjs`, a purpose-built, credential-free and fail-closed **disposable local PostgreSQL 17** rehearsal. It uses already-installed portable binaries on the owner's Windows machine, starts a fresh temporary PostgreSQL cluster bound only to 127.0.0.1, checks source digests 001–008, replays 001–007, creates two fixture owner mappings, then tests migration 008's forced rollback, wrong project, ledger drift, wrong role, two-manager date RPC shapes, unauthorized subject, anonymous/reader, writes/unpause/invalid date, and duplicate attempt. It stops the temporary cluster in finally. It never connects to hosted Supabase, production, or public internet and does not request real passwords. The runner's committed Git blob SHA is `c1abb01136f23096ece7f413d1cb074b11f397b0`; `node --check` passed. Its missing-argument and invalid-binary-path fail-closed checks were observed.

**Limit:** the assistant environment has no PostgreSQL 17 binaries. Therefore **zero native database runs** of this new runner have been performed. Existing seven-migration disposable PostgreSQL proofs are recorded earlier, but cannot be retroactively treated as execution of 008. The native 008 gate and the management connection/membership restoration procedure remain pending. Candidate 008 remains `REVIEW_ONLY_NOT_AUTHORIZED`, the hosted ledger must remain 7 entries and the real frontend Overview remains unconnected.

Next verification command in the owner's reviewed Windows checkout (no credentials; only isolated local test cluster): `node tests\\uraniusClockNativePg17.mjs --disposable-native-pg17 --postgres-bin "C:\\Users\\Aleks\\Desktop\\Project-Uranius\\.uranius-pin-review\\postgresql-17.12-portable\\bin"`. Record the exact terminal output before advancing status.

## U5.02 - Owner Windows EBUSY diagnostic and native runner repair (2026-11-23)

The owner ran the committed `node tests\\uraniusClockNativePg17.mjs --disposable-native-pg17 --postgres-bin ...` in the Uranius Windows checkout after fast-forwarding to commit `93344bd5`. The command ended with `EBUSY: resource busy or locked, rmdir ...\\Temp\\uranius-008-disposable-mZo9ye\\data` in the runner's `finally` cleanup. **No PG17 PASS lines or original PostgreSQL error were present in the supplied output. Migration 008 has NOT passed its native test.** Because `rmSync` threw while unwinding, the earlier failure was masked; its cause remains unconfirmed. A Windows descendant can also retain inherited stdio pipe handles when `pg_ctl start` is executed via `spawnSync` using default pipes, so a start timeout or dangling process is a possible cause, not an established diagnosis.

The runner was repaired in `tests/uraniusClockNativePg17.mjs`:
- explicit diagnostics around disposable initdb, server startup and each numbered migration;
- `pg_ctl start` and `pg_ctl stop` use ignored stdio, avoiding inherited-pipe blocking; startup failure includes a bounded excerpt of the disposable PostgreSQL log;
- cleanup checks `pg_ctl status` even after an incomplete start, attempts to stop only the fresh temporary cluster, retries Windows `EBUSY`/file locking, and catches cleanup errors so they **do not override** the original SQL/startup error. If the server cannot be proved stopped, its temporary data is deliberately retained rather than deleted.

The final repaired GitHub source passed a V8 JavaScript parse-only check with ESM imports removed for parsing, but the native PostgreSQL rehearsal has **not been rerun** yet. The hosted Uranius ledger stays at 7 entries and 008 is still review-only and unapproved. Owner may use `git pull origin main` and repeat the same local test command; do not enter DB passwords or run the hosted migration.

## U5.02 — Owner-confirmed native PostgreSQL 17 clock 008 rehearsal PASS (2026-11-23)

The owner executed the **updated** GitHub runner (`git pull origin main` fast-forward `93344bd..6e92048`) in their Windows Uranius checkout with the existing, portable PostgreSQL 17 binaries:

```cmd
node tests\uraniusClockNativePg17.mjs --disposable-native-pg17 --postgres-bin "C:\Users\Aleks\Desktop\Project-Uranius\.uranius-pin-review\postgresql-17.12-portable\bin"
```

Owner-supplied console evidence shows successful `initdb`, local loopback PostgreSQL start, all seven canonical migrations 001–007 applied, **12/12 PASS**, and `INFO Disposable PostgreSQL files cleaned up`. The 12 native checks explicitly covered:
1. All seven exact historical migrations replayed.
2. Two synthetic managers, 200 riders and three stages preserved.
3. Forced failure rolled back the 008 DDL.
4. Incorrect project identity rejected.
5. Ledger hash drift rejected and rolled back.
6. Execution under the wrong role rejected.
7. 008 installed in **disposable local database only**, with eighth temporary ledger entry.
8. Both manager subjects received all three original game-date RPC output shapes.
9. Unknown subject denied by RLS.
10. Anonymous and restricted smoke-reader roles denied.
11. Unauthorized UPDATE, attempted unpause, invalid date all rejected.
12. Duplicate 008 rejected with unchanged fixture.

This closes the previously observed Windows `EBUSY` cleanup problem for the provided run. The exact candidate **`008_game_clock_v1.sql` SHA-256 remains `f3dadf7b7934e1c8677d24af2d0a57b2be19768f0bc2dc6b45729618c28e349b`**. Node contract tests previously passed 16/16. The native result is **owner-provided evidence** from the disposable local database, not a live Supabase execution.

**Outstanding gates:** a separately reviewed management-connection wrapper/transaction that preserves existing temporary role memberships and records the canonical ledger SHA; verification of its disposable PostgreSQL behavior; independent hosted-read/permissions acceptance after explicit owner approval; and reconstruction of accepted-race/Overview/Squad/Calendar contracts. No original ProPeloton Manager change or hosted migration is authorized here. U5.02 remains BLOCKED on remaining full DB contracts, U5.03 IN_PROGRESS, **49/60**.

## U5.02 — Atomic management wrapper 008 prepared, NOT executed (2026-11-23)

Prepared `database/reconstruction/clock/008_management_REVIEW_ONLY.sql`, a **single DO-statement** management wrapper for the canonical, owner-tested SQL `008_game_clock_v1.sql`. It embeds all 17 canonical SQL statements without substitutions (byte-exact concatenation except trailing comments), checks PostgreSQL 17/non-superuser `postgres` management context, project pinning, seven-entry ledger integrity, existing fixture and policy snapshots, and transaction/advisory lock. It temporarily grants only `SET ROLE uranius_migrator`, runs the original statements under the expected migrator role, inserts the exact canonical 008 ledger hash, then revokes the temporary grant and verifies the original membership rows were restored. A raised exception anywhere in the outer DO transaction is intended to roll back its changes.

The wrapper has a **separate pinned SHA-256 `a1317dca31d768c6fc73dd2090c58ad3e97498a83b1422ad194e1336b30fc92c`**, distinct from the previously native-tested SQL SHA `f3dadf7b7934e1c8677d24af2d0a57b2be19768f0bc2dc6b45729618c28e349b`. `database/reconstruction/clock/manifest.json` marks it `REVIEW_ONLY_NATIVE_NOT_TESTED` and the parent migration remains `REVIEW_ONLY_NOT_AUTHORIZED`. Authored `tests/uraniusClockManagementWrapper.test.mjs` with five static contract tests (exact source embedding, hash, role restoration, postconditions, and approval gate). Eight independent JS static validations of the GitHub-backed wrapper/source/manifests passed; **the new Node test file has not been independently run as a Node test suite**, and crucially **the management wrapper itself has not been executed in disposable PostgreSQL 17**.

The user's earlier **12/12 PASS** applies only to the *unwrapped* 008 candidate in a disposable native PG17 cluster. It **must not** be extrapolated into approval of the new management wrapper. Next is a new disposable PostgreSQL 17 management-role rehearsal with forced error after the temporary grant/DDL, exact membership and ledger snapshots before/after, and both manager/anon/smoke-reader access tests. No hosted SQL was executed; the hosted database was also independently read back after the owner's test: ledger 7, 008 absent, clock table absent, two managers, 200 riders, three stages.

## U5.02 — Disposable management-wrapper native rehearsal prepared (2026-11-23)

The owner confirmed **12/12 PASS** for the unwrapped candidate 008 in a separate, disposable PostgreSQL 17 test. This is recorded above, and does not authorize hosted execution.

New `tests/uraniusClockManagedPg17.mjs` was committed for the separately SHA-pinned `008_management_REVIEW_ONLY.sql`. The runner's exact target is **a new disposable PostgreSQL 17 cluster only**, bound to `127.0.0.1` on a temporary port. It verifies all seven existing migration file hashes and both new canonical/wrapper hashes before creating or modifying its temporary database. It creates a bootstrap superuser solely inside this disposable cluster, then a **non-superuser `postgres` management login** holding an independently granted `ADMIN TRUE, INHERIT FALSE, SET FALSE` membership in the migrator role. This represents the critical existing management-connection distinction tested during 007.

The runner checks (1) seven original migrations; (2) denied direct `SET ROLE` before the temporary grant; (3) wrong management connection; (4) project mismatch; (5) prior ledger drift; (6) forced failure immediately after temporary grant; (7) forced failure after clock DDL and ledger insert; (8) successful whole-statement execution with exact prior membership restored; (9) owner A/B read shapes and unknown subject denial; (10) anon, smoke-reader and writer denial; (11) duplicate invocation rejection; (12) cleanup. It uses the hardened Windows `pg_ctl` start/stop and filesystem cleanup logic that passed the owner's prior native test.

`tests/uraniusClockManagementWrapper.test.mjs` now contains six offline static tests including a runner-specific isolation/role/rollback test. Independent V8 parse checks of both JS files and **10 source/safety assertions passed** against currently committed GitHub source. The **Node test suite and native wrapper rehearsal have not been executed on PostgreSQL 17** from this assistant environment because PostgreSQL binaries are unavailable. Do **not** mark 008 approved or hosted.

Owner command, from the Uranius Windows checkout after `git pull origin main`, no database credentials:

```cmd
node --test tests\uraniusClockManagementWrapper.test.mjs
node tests\uraniusClockManagedPg17.mjs --disposable-native-pg17 --postgres-bin "C:\Users\Aleks\Desktop\Project-Uranius\.uranius-pin-review\postgresql-17.12-portable\bin"
```

The runner must return all `PASS` messages and `INFO Disposable PostgreSQL files cleaned up`. Record the full output and investigate failures before any hosted approval request. No hosted migration, remote scheduler, client API change, or original production write occurred.

## U5.02 — Owner-confirmed management wrapper 12/12 PASS and hosted preflight (2026-11-23)

Owner pulled main to `2897277` on Windows and supplied direct console evidence of BOTH:
- `node --test tests\uraniusClockManagementWrapper.test.mjs`: **6/6 PASS, 0 fail**, original unmodified source and manifest from that checkout.
- `node tests\uraniusClockManagedPg17.mjs --disposable-native-pg17 --postgres-bin "...\postgresql-17.12-portable\bin"`: **12/12 PASS** under a disposable native PostgreSQL 17 cluster, including exact 001–007 replay, non-superuser admin-only membership, denial of direct SET ROLE, wrong role/project, ledger drift, failure injected after temporary grant and after clock DDL/ledger, exact grant membership restoration, owner A/B reads, unknown subject, anon/reader/writer denial and duplicate protection. The owner log concluded `INFO Disposable PostgreSQL files cleaned up`.

This definitively **closes the native management-wrapper rehearsal blocker for the tested artifact**, not the full-game reconstruction gate. The canonical 008 SQL SHA remains `f3dadf7b7934e1c8677d24af2d0a57b2be19768f0bc2dc6b45729618c28e349b`. The management wrapper SHA remains `a1317dca31d768c6fc73dd2090c58ad3e97498a83b1422ad194e1336b30fc92c`. Neither SQL file was modified for this status update. Repository manifest and metadata-only tests were updated to record the completed native rehearsal, but those updated metadata tests have not independently been re-run on the owner's machine.

**Fresh connected Supabase read-only preflight:** isolated project ref `sdtsivgtcaoaeoihcwzd`; database `postgres`; seven ledger entries with **zero digest mismatches** against the exact expected manifest; 008 clock table absent; 2 manager mappings, 200 riders, 3 stages; management `postgres` non-superuser, cannot SET or inherit `uranius_migrator`, and has exactly one independent ADMIN-only grant. Therefore the hosted substrate matches the tested prerequisite model. No hosted DDL was executed.

The Supabase security advisors returned **INFO** about three internal RLS-enabled `uranius_private` tables without policies (intentional private-only data) and **WARN** that Auth leaked-password protection is disabled. Record the Auth warning separately under security work, not as authorization to change Auth settings under migration 008. Security reference: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

New review document: `database/reconstruction/clock/008_HOSTED_APPROVAL_GATE.md`. **Migration 008 remains REVIEW_ONLY_NOT_AUTHORIZED and hosted ledger remains 7.** Applying the exact wrapper to the isolated hosted sandbox requires an explicit owner decision plus a final just-in-time preflight and rollback-review. Original ProPeloton Manager is unchanged. U5.02 BLOCKED by broader database-contract reconstruction, U5.03 IN_PROGRESS; project 49/60.

## U5.02 — 008 applied to hosted Uranius sandbox and verified (2026-11-23)

The owner replied “ok, what next?” to the exact prior isolated-sandbox 008 approval request. This was treated as authorization for **only** Uranius project `sdtsivgtcaoaeoihcwzd`, not original ProPeloton production. The pinned management wrapper (SHA `a1317dca31d768c6fc73dd2090c58ad3e97498a83b1422ad194e1336b30fc92c`, unchanged Git blob `f53e3f54e3f72c847df3dfe2ca064b1814fe23fd`) was executed via project-scoped Supabase SQL as one atomic DO statement. The custom migration ledger was maintained; no automatic Supabase migration-history entry was introduced. Wrapper execution returned no error.

Independent **read-only hosted postflight** confirmed: exact project ref, ledger 8 with matching 008 candidate SQL SHA `f3dadf7b7934e1c8677d24af2d0a57b2be19768f0bc2dc6b45729618c28e349b`; single paused 2000-01-01 00:00 Season 1 clock; one authenticated owner-backed SELECT RLS policy; three STABLE SECURITY INVOKER clock read functions; authenticated **column-level** SELECT for every clock field with no player write permission; no anon/smoke-reader table or function access; management role remains non-superuser, no SET/INHERIT migrator, independent ADMIN-only membership preserved. Existing 20 teams, 200 riders, 450 starters, 2 owners, 3 stages and 3 calendar fixtures remain. Prior RLS policies still number 11 (plus the new clock policy). Post-install security advisors did not report any new clock-related issue; pre-existing leaked-password protection warning and private RLS INFOs remain.

**Caution:** the full original game's Overview/Squad/Calendar is not connected. No real hosted A/B authenticated clock RPC browser test or after-migration HTTPS negative probe has been performed. The clock does not advance; accepted races and full game contracts are still absent. No simulation, scheduler or public API change was activated. The original ProPeloton Manager remains untouched.

Evidence: `database/reconstruction/clock/008_HOSTED_APPLICATION_REPORT.md` and `database/reconstruction/clock/008_DEPLOYMENT_STATUS.json`. The earlier review-only `clock/manifest.json` is retained as an immutable pre-approval test artifact, not the current deployed status. **Progress 49/60, U5.02 BLOCKED (full contracts), U5.03 IN_PROGRESS.**

## U5.03 — Authenticated clock smoke route, UI projection and unapproved 009 ACL candidate (2026-11-23)

Following the verified installation of hosted migration 008, reviewed the existing login smoke architecture: `scripts/run-uranius-hosted-smoke.mjs` uses `uranius_smoke_reader` with a fixed read-only SQL dashboard query and opaque short-lived server sessions. That intentionally restricted role **cannot SELECT** from the new clock; the new date must therefore not be populated with a fixture constant or a browser-generated date.

Implemented a strictly source-validated `projectManagerClock` projection, `GET /fixture/clock` under the existing session adapter, a visible limited-dashboard clock status panel, a fixed TLS-only read query, and a disabled-by-default server flag `URANIUS_CLOCK_READ_APPROVED=1`. With no approved clock reader grant, an authenticated request returns **503 Clock read not connected**, and the UI clearly says the clock is unavailable. The established login/dashboard is preserved.

New tests: `tests/uraniusClockRouteIsolation.test.mjs` covers own-session clock access, wrong tenant, forged/anonymous, wrong origin/method and logout; `tests/uraniusHostedNegativeProbe.mjs` adds four clock denials to the prior **11 → 15** HTTPS negative checks; `tests/uraniusClockReaderReview.test.mjs` pins the read query, feature flag, 009 SQL checksum and no new anonymous or write permissions. An independent in-process execution of the committed adapter/projection code under synthetic request/response objects passed **14 behavioral assertions**; **5/5 reader/static assertions passed** in a separate JS harness. These are not equivalent to running the Node HTTP test runner or re-running the live hosted HTTPS test.

Prepared a separate **009_clock_smoke_reader_REVIEW_ONLY.sql** and SHA-pinned manifest. Proposed 009 only grants four clock SELECT columns to the existing restricted server role and includes that role in the existing owner-backed RLS policy. The source guards all eight previous ledger digests and the expected clock/role state. Added **tests/uraniusClockReaderNativePg17.mjs**, a disposable native PostgreSQL 17 fixture test for candidate 009; its source parses and synthetic JWT string serialization was verified, but **native 009 execution has not happened**.

A separate connected **read-only Supabase postflight** confirmed 008 remains the last migration: ledger **8**, proposed 009 ledger count **0**, one clock row, two manager mappings, 200 riders, `uranius_smoke_reader` clock SELECT **false**, `anon` SELECT **false**, policy roles **{authenticated}**. No hosted 009 DDL, role grant, policy update, worker, authentication or original ProPeloton Manager action occurred.

Owner action before considering 009 application: run new Node clock route/review tests plus the disposable PG17 009 candidate test, inspect failures, then separately prepare/test a 009 atomic management wrapper and request explicit approval. After authorized 009, enable the loopback-only server clock flag, verify A/B session reads and 15 negative requests. Full legacy Overview/Squad/Calendar/accepted-race contracts remain incomplete. U5.03 IN_PROGRESS, U5.02 BLOCKED, overall 49/60.

## U5.03 — 009 native PG17 21/21 PASS; clock HTTP test helper repaired (2026-11-23)

Owner terminal evidence (Windows checkout advanced to commit `9adea8c`) confirms that `node tests\\uraniusClockReaderNativePg17.mjs --disposable-native-pg17 ...` completed with **21/21 PASS** and `INFO Disposable PostgreSQL files cleaned up`. These checks included 001–008 replay, initial reader denial, wrong role/project/ledger drift rejection, injected rollback of grant/policy changes, four-column-only reader access, two verified manager subjects, unknown subject denial, anon/write/id-column denial and duplicate migration rejection. This is a **disposable local database result only**; hosted 009 remains unapplied.

The separate Node command `node --test tests\\uraniusClockRouteIsolation.test.mjs tests\\uraniusClockReaderReview.test.mjs` reported **7 PASS / 1 FAIL**. All 5 source/reader reviews and the clock projection and fail-closed tests passed. The failing session-isolation test failed at the attempted tenant URL `/fixture/clock?subject=...` because the test helper unconditionally used `response.json()`; the adapter correctly rejected the unmatched URL as HTTP 404 with an empty body. This was a **test helper parsing error**, not evidence of an incorrect HTTP status or database ACL.

Committed correction `070346b1d5e30f9c08eaf98a04851543e76677c8` makes the helper use `await response.text()`, parse JSON only for nonempty bodies, and assert `data === null` and unchanged read-call history after the rejected tenant URL. An independent local Node HTTP reproduction confirmed empty 404 now produces `{status:404,data:null}` rather than an exception. The full patched Node suite is **not yet rerun** against the exact owner checkout; do not mark it 8/8 until that happens.

`009_clock_reader_manifest.json` records the 21/21 owner native proof, pending amended route test, and retains `REVIEW_ONLY_NOT_APPROVED` / `hostedApplied:false`. Still needed: a separately tested non-superuser atomic 009 management wrapper and explicit owner approval before any hosted 009 ACL/RLS change. Existing hosted 008 remains intact, 009 absent. U5.02 BLOCKED, U5.03 IN_PROGRESS, 49/60.

## U5.03 — Owner 8/8 clock Node PASS; 009 management wrapper prepared (2026-11-23)

Owner provided complete Windows terminal output after `git pull origin main` to `320dba0`: `node --test tests\\uraniusClockRouteIsolation.test.mjs tests\\uraniusClockReaderReview.test.mjs` completed **8 tests / 8 pass / 0 fail**, including manager A/B session isolation, the corrected empty-404 denial, strict clock projection, and the fail-closed unconnected state. The previously observed 7/8 result is superseded. Owner's **21/21 native PostgreSQL 17 candidate 009** result remains valid.

Prepared `database/reconstruction/clock/009_management_REVIEW_ONLY.sql`, a new **single-DO-statement, target-pinned, non-superuser management wrapper** that embeds the exact **four canonical candidate 009 SQL statements** in byte-preserving tagged EXECUTE spans. The candidate SQL is unchanged: SHA-256 `1be3ce5418ff8a03a787fae81fe2cbd543ad6002cc592222bc2b011245cc4c37`. The new wrapper is SHA-256 `df7eb7ba0fd39cb4dbb826ecfdb1b80f6101b4fda1f79373b7e1509d967c5bab`.

The wrapper temporarily grants SET ROLE to `uranius_migrator`, executes the reviewed grants/policy extension within the same DO statement, requires exact 001–008 ledger hashes via the original preflight, snapshots fixture rows and the unchanged RLS predicate, checks least-privileged clock columns and anon denial, inserts the candidate SHA under the custom `009_clock_smoke_reader.sql` ledger entry, revokes the temporary role grant and asserts exact membership restoration. No Auth settings, production game or user credentials are changed.

Added `tests/uraniusClockReaderManagementWrapper.test.mjs` (7 static SHA/source/role/RLS/approval assertions) and `tests/uraniusClockReaderManagedPg17.mjs` (new **disposable PostgreSQL 17**, independently granted ADMIN-only/non-superuser role fixture and forced-error rollback test of the *wrapper*, not only the original candidate). An isolated JS assertion harness evaluated **7/7 static assertions PASS** using GitHub source text; the native runner parsed successfully and includes loopback/cleanup and failure-injection safeguards. **The new Node suite has not been run as Node's test runner and the native management-wrapper PostgreSQL test has not run.** Never extrapolate the earlier 21/21 candidate SQL test to wrapper approval.

A fresh **read-only** hosted Uranius inspection confirmed custom ledger **8**, **009 absent**, paused clock singleton **1**, clock reader and `anon` SELECT **false**, owner RLS role `{authenticated}`, and two synthetic managers. The hosted database remains unchanged by this new preparation.

Next gate: owner runs `node --test tests\\uraniusClockReaderManagementWrapper.test.mjs`, then `node tests\\uraniusClockReaderManagedPg17.mjs --disposable-native-pg17 --postgres-bin "C:\\Users\\Aleks\\Desktop\\Project-Uranius\\.uranius-pin-review\\postgresql-17.12-portable\\bin"`. Both must pass before preparing hosted approval; **009 remains REVIEW_ONLY_NOT_APPROVED and unapplied**. See `database/reconstruction/clock/009_MANAGEMENT_REVIEW.md`. Overall **49/60**, U5.02 BLOCKED, U5.03 IN_PROGRESS.

## U5.03 — 009 management wrapper owner 7/7 and 13/13 PASS (2026-11-23)

Owner fast-forwarded GitHub main from `320dba0` to `f906d14` and ran the two verification commands on Windows using their installed portable PostgreSQL 17:

- `node --test tests\\uraniusClockReaderManagementWrapper.test.mjs`: **7 tests passed, 0 failed**, checking candidate and wrapper hashes, exact four source statements, owner/project/ledger/permission gates and disposable test isolation.
- `node tests\\uraniusClockReaderManagedPg17.mjs --disposable-native-pg17 --postgres-bin "...\\postgresql-17.12-portable\\bin"`: **13/13 native checks passed**; prior 001–007 migrations replayed, original 008 management wrapper installed only in local disposable fixture, synthetic owners/riders/stages preserved, independent admin-only non-superuser management role verified. Wrong connection/project/digest were denied; forced failures after temporary membership grant and after 009 ACL/RLS modification rolled back privileges, ledger and membership. Successful wrapper execution granted only four clock fields, retained anonymous and unknown-subject denials, restored the exact original role membership and rejected a duplicate. Console concluded `INFO Disposable PostgreSQL files cleaned up`.

This closes the **native management wrapper test** gate for the exact reviewed SQL bytes: candidate 009 SHA-256 `1be3ce5418ff8a03a787fae81fe2cbd543ad6002cc592222bc2b011245cc4c37` and management-wrapper SHA-256 `df7eb7ba0fd39cb4dbb826ecfdb1b80f6101b4fda1f79373b7e1509d967c5bab`. Previous 21/21 native candidate checks and 8/8 Node clock route tests remain recorded. The new manifest correctly records owner-provided 7/7 and 13/13 proof, but **the updated metadata-status tests have not independently been rerun under Node**.

A fresh **read-only hosted preflight** verified Uranius target `sdtsivgtcaoaeoihcwzd`, PostgreSQL 17, **8** existing custom migrations with **zero checksum mismatches**, **009 absent**, 1 frozen clock row, two manager mappings, 200 riders, reader and anon clock SELECT still denied, owner clock policy roles still only `{authenticated}`, and original independent ADMIN-only management membership intact. Hosted security advisors returned only the earlier three private-RLS INFO findings and Auth leaked-password protection WARN. **No hosted DDL or Auth changes performed**.

Created `database/reconstruction/clock/009_ROLLBACK_REVIEW.md` (non-executable post-commit recovery) and `009_HOSTED_APPROVAL_GATE.md` (exact target and digest authorization request, just-in-time preflight and postflight). **009 remains REVIEW_ONLY_NOT_APPROVED and unapplied**. Do not enable `URANIUS_CLOCK_READ_APPROVED=1` until separately authorized hosted 009 installation and full A/B HTTPS regression. U5.02 BLOCKED on source parity; U5.03 IN_PROGRESS; overall **49/60**.

## U5.03 — verified hosted migration 009 installed; live A/B HTTPS acceptance pending (2026-11-23)

Following the owner's "ok, whta is nect?" response to the explicit sandbox 009 approval question, this was interpreted and disclosed as authorization for the exact **isolated Uranius** reader migration only. Source/wrapper Git blobs and SHA-256s were rechecked and the just-in-time read-only PostgreSQL 17 preflight confirmed all 001–008 custom migration hashes matched, 2 managers/20 teams/200 riders/450 starters intact, the paused clock present, and non-superuser independently granted ADMIN-only management role unchanged.

Executed the single previously approved/tested `009_management_REVIEW_ONLY.sql` wrapper exactly once via the scoped Supabase SQL connection. It returned without SQL error. Independent read-only postflight confirmed **9** custom ledger records, exact `009_clock_smoke_reader.sql` SHA, paused single game-clock row, original mapped-owner RLS predicate and invoker functions intact, only four clock-column SELECT privileges newly available to `uranius_smoke_reader`, no singleton `id`/whole-table SELECT or writes, `anon` still denied, original role membership restored, existing fixtures unchanged.

A first *read-only* postflight checksum comparison showed 2 differences because the query contained one **mistyped expected digest**. Reran comparison using canonical SHA-256s fetched directly from both source manifests: **9 entries, 0 differences, matching 009 entry**. No additional database mutation occurred. Supabase security advisors showed only pre-existing private-RLS INFOs and Auth leaked-password protection WARN; no clock-specific new finding.

Created `009_DEPLOYMENT_STATUS.json`, `009_HOSTED_APPLICATION_REPORT.md`, and private-input localhost HTTPS acceptance harness `tests/uraniusHostedClockAcceptance.mjs`. The harness passed JS syntax and static security guard checks (loopback host-only, verified CA, hidden passwords, two distinct manager sessions, logout replay, ownership, date, cleanup) but **has not run with real HTTPS/manager passwords**. A 15-check HTTPS negative probe must also be rerun after 009. **Do not mark full U5.03 or 49/60 project completion advanced**. Original production game, simulation and Auth settings untouched.

Current deployment status comes from `009_DEPLOYMENT_STATUS.json`, while `009_clock_reader_manifest.json` intentionally preserves the historical review-only state used to reproduce exact test artifacts.

## 043BD controlled exact-wind incident and pursuit review

The isolated review branch ran 50/50 local acceptance groups across the new exact-wind incident runner and 12 regression suites. The full 20 km synthetic stage conserved chronological rider workload and verified physical contact, helper pickup, independent fractional trailing finish and deterministic classification. Local bundle and translation checks passed. Repository TypeScript exited 2 on both base and review with 2,509 identical normalized diagnostics. Details, limitations and Windows CMD commands are in database/reconstruction/worker/043BD_INCIDENT_PURSUIT_IMPLEMENTATION_REVIEW.md. Owner-verified acceptance remains 276/276.

## 043BD.5 exact mountain and severe weather review

Local acceptance passed all 24 offline suites and 94 groups, including 4 new mountain and severe weather groups and 90 existing regression groups. The 80 km hot-rain fixture tested fractional weather fatigue, stationary repair, pursuit and independent trailing finish. The application build passed. TypeScript exited 2 on both clean baseline and review with 2,509 diagnostics and zero normalized differences. The CRLF-aware Git diff check passed. See database/reconstruction/worker/043BD_MOUNTAIN_SEVERE_WEATHER_IMPLEMENTATION_REVIEW.md for scope and Windows CMD reproduction. The owner-verified total remains 280/280.

## 043BD.6 exact post-stage workload and carryover review

Passed 4/4 new synthetic workload groups, 84/84 existing bundled acceptance groups and 30/30 existing Node tests. The two-stage fixture consumed stock from 20 to 8 to 0 and regenerated second-stage stamina from recovered persistent fatigue. Default legacy sporting fixture digests matched the clean base. Application build and Git whitespace checks passed. TypeScript exited 2 on both checkouts with 2,509 diagnostics and zero normalized differences. See database/reconstruction/worker/043BD_POST_STAGE_WORKLOAD_IMPLEMENTATION_REVIEW.md for reproduction and scope. The owner-verified total remains 284/284.

## 043BE dynamic weather physical review

Passed four new dynamic-weather acceptance groups, 87 existing bundled regression groups and 22 native Node tests. The final 80 km, 24-rider case verified exact weather transitions including stationary repair, helper contact, pursuit and two fractional finishes. Static receipts matched the base byte for byte. After the missing-tick guard fix, the prior exact workload suite and the sporting suite passed their targeted reruns. The application build and CRLF-aware whitespace check passed. TypeScript exited 2 on both checkouts with 2,509 diagnostics and zero normalized differences. The owner-verified total remains 288/288. See database/reconstruction/worker/043BE_DYNAMIC_WEATHER_IMPLEMENTATION_REVIEW.md.

## 043BF crosswind-induced physical separation review

Implemented on isolated branch `review/043bf-crosswind-separation`, based on `origin/main` at `4ecd1c381431b8f69555707bc72812da1b0c80ce`. After the owner verified the original four native acceptance groups, the cumulative owner baseline was **296/296**. This refinement passed **4/4 focused local acceptance groups**. Coverage includes nonempty exact-weather contact opt-in, refusal of empty target maps, positive pace deficit at zero configured minimum, and a full synthetic race with a natural physical rejoin after weakening wind.

The existing regression matrix passed **118/118 groups across 30 suites**; the related native Node regressions passed **30/30 tests**. `npm.cmd run build` exited 0, including translation validation. `git -c core.whitespace=cr-at-eol diff --check` passed. The identical-compiler TypeScript baseline comparison exited 2 on both base and review, each with **2,509 diagnostics and zero normalized additions or removals**. This is baseline parity, not a TypeScript-clean result. The owner-verified baseline is **296/296**; these refinements have not yet been owner-rerun.

No archived calibrated crosswind-separation rule was established. The implementation uses bounded, hashed `synthetic_review_fixture` policy values, creates split groups at tick end from a shared position, and lets subsequent movement create the gap. In the revised complete race, existing energy-limited chase effort on a 5% synthetic climb produced contact at **980.152 seconds and 11.700088 km**; the test verified all 12 riders merged and the contact tick's total energy debit matched the riders' total energy decrease (**1.348956**). The terrain and attribute contrast are intentionally synthetic and do not establish calibrated sporting equivalence or typical rejoin likelihood. The isolated report documents details and limitations.

This remains an experimental offline review runner: no official authority, hosted writes, production access, merge, or deployment was performed.

## 043BG physical echelon formations review

Implemented on isolated branch `review/043bg-echelon-formations`, based on latest `origin/main` commit `c1a140c723f4a17e2ca8085175d7c848aee7a540`. The new 043BG acceptance suite passed **4/4 groups**: bounded unique slot geometry and wind-side mirroring; calm/headwind/tailwind/solo controls; shelter and exposure variation by width; front rotation and changing weather/bearing; real exposure-driven separation and subsequent physical gap; per-slice energy and one reserve cap; receipt determinism/tamper rejection; and authority guards. Matched synthetic 12-rider runs show lower accumulated exposed rider-seconds on a 12 m road than on a 0.75 m road. All parameters are synthetic and uncalibrated.

The existing 043BF focused suite passed **4/4**, including the natural pursuit/rejoin regression at **980.152 s / 11.700088 km** with 12 riders merged and contact energy conserved (**1.348956**). The required prior physical-weather/race regression matrix passed **118/118 groups across 30 suites**, and the four related native Node regression files passed **30/30 tests**. `npm.cmd run build` exited 0. The identical-compiler TypeScript comparison against the exact main base exited 2 on each checkout with **2,509 inherited diagnostics each and zero normalized additions/removals**. This is baseline parity, not a clean TypeScript compile. Owner-verified native acceptance remains **296/296**; these local 043BG groups have not been owner-rerun.

No production, hosted database, official race engine, merge, deployment, or push was accessed. See `database/reconstruction/worker/043BG_ECHELON_FORMATIONS_IMPLEMENTATION_REVIEW.md` for the bounded model, evidence, commands and limitations.

### 043BG owner-review refinements — verification addendum (2026-11-30)

Applied the requested source-review refinements to the existing isolated branch, without changing production or owner-native acceptance counts. The focused 043BG and 043BF suites pass **4/4 groups each**. The unchanged-mode canonical 043BF receipt exactly matches the accepted `origin/main` run: SHA-256 `3cce4cc619632ee0e942bfe43f0c3fd6be9ee644d4dd793ee53f892c649c0081`; regression also asserts that legacy exposure slices omit the echelon-only `groupId`.

The 043BG tests now verify energy-rank-independent front selection within rotation ordinals, a complete fair roster cycle, explicit eligibility and membership change witnesses, complete exact per-rider shelter schedules, rejection of missing riders/slices and mixed schedules, strict missing/null/malformed echelon configuration rejection, and signed leeward geometry. The narrow one-column road produces no crosswind shelter; wider-road shelter requires the measured lateral offset and row limit. Shelter schedules reject duplicate rider membership and remain unavailable with unsupported incident episodes.

Regression verification: **30/30** required offline application suites passed (**118 acceptance groups** as enumerated by the existing regression matrix); the four related Node regression files passed **30/30 tests**. `npm.cmd run build` exited **0**. Repository TypeScript exited **2** on both baseline and review with **2,509 diagnostics** each; normalized diagnostic distribution by source file and TypeScript code has **zero additions or removals** against both the prior accepted review baseline and the recorded origin/main baseline. The compile remains non-clean due to inherited diagnostics. CRLF-aware whitespace validation is recorded after the final documentation update.

This addendum does not add owner-native acceptance groups. The cumulative owner-verified baseline remains **300/300**. No merge, push, hosted database access, production change, deployment, or official engine activation occurred.

## 043BH source-review refinements - offline verification (2026-12-01)

Applied the required corrections on the isolated `review/043bh-integrated-multistage-weather` branch. The repair loss remains separately evidenced and is not subtracted a second time from already-net terminal energy; the original technical incident fatigue load is preserved. An independent persistent-fatigue calculation matches the tour result with a fixture retaining more than five energy points. The legacy preparation recovery-bonus fallback is restored when no audited supply allocation exists, and the canonical legacy tour receipt hash matches the exact `origin/main` base (`442d7b2568157efe307ba510f6d94fcac34e8c9da4bf1fff46cc40083ec00713`).

Integrated mode/evidence validation now rejects malformed, mixed, conflicting or unknown modes, replay/result disagreement, unrelated repair evidence, unsupported equipment/durable effects and supply debits beyond independently audited usable allocations. Dynamic and echelon per-slice movement, weather, shelter, energy, runtime fatigue, terminal reserve and persistent fatigue are independently reconciled.

Verification: 19 relevant offline acceptance/regression suites passed; the three-stage integrated tour completed in 4.134 s and the 21-stage synthetic tour in 4.060 s. `npm run build` exited 0. `git diff --check` exited 0. Full normalized TypeScript 5.9.3 comparison used identical lockfile-matched dependencies: exact base 2,509 diagnostics (exit 2), review 2,488 (exit 2), zero new normalized diagnostic blocks and 21 resolved. The earlier 40,425 count was from a dependency-less comparison and is superseded. These local results do not advance owner acceptance; cumulative owner-verified baseline remains 302/302. No hosted service, production system, merge or push was used.

## 043BK.1 combined surface, terrain and dynamic weather — offline implementation review (2026-12-02)

Implemented an explicit synthetic, single-group stage adapter composing the accepted terrain pace, dynamic course weather, chronological course-wind movement, wet-road traction, cobbled surface effects, per-slice energy and weather-fatigue diagnostics. It requires complete independent profile, material, bearing, corner, wetness and dynamic-weather evidence. Boundaries are chronological; per-rider supply and cobbled workload are charged once; wet-road caps do not add energy deductions. The auditor independently reconstructs movement and workload, validates exact weather and wetness witnesses, complete ticks and fractional finish, evidence binding, rider membership, terminal energy/classification and receipt digest, then requires deterministic replay. All authority flags remain false. Unsupported topology and sporting, accounting and multistage use are rejected.

Focused `uraniusCombinedSurfaceTerrainWeatherAcceptance.ts`: **4/4 PASS** on the initial implementation. The complete 24-rider, 24 km mixed mountain stage completed in 125 ticks / 143 slices; initial principal measured runtime **1.72 s**. It covers both cobble severities, explicit wet cobbles, rain/wind changes, dry/wet/saturated road states, climb/descent and corner geometry, exact simultaneous distance/time transition, heterogeneous energy and supply, matched asphalt/traction controls, low reserve, fractional finish, row-order invariance, legacy 043BI receipt digest parity, adversarial audit and replay.

All **19 existing offline regression suites passed**: course-wind energy/group/physical runner/incident-pursuit; exact mountain weather/post-stage workload; dynamic weather; crosswind; echelon; mixed physical weather; weather Grand Tour; wet-road; cobbled terrain; multistage physical tour; mixed-terrain and mixed Grand Tours; sporting; resource energy and mechanical. The existing multi-stage regression completed its three-stage and 21-stage fixtures in **4.230 s** and **3.949 s** respectively. `npm.cmd run build` exited **0** (translation validation passed; only the existing stale Browserslist data notice).

Full TypeScript **5.9.3** comparison used exact base `60dbfe7b3594c411cd569355e15b4c4576a7108b` and identical lockfile-installed dependency trees. Both `tsc --noEmit --incremental false --pretty false --noErrorTruncation` runs exited **2** with **2,488** inherited diagnostics / **4,800** output lines each. After checkout-root normalization, ordered full diagnostic output including messages and context is identical; **0 introduced and 0 resolved**. This confirms existing diagnostic parity, not a clean typecheck.

The focused and regression checks do not advance native acceptance. At initial implementation, owner-verified baseline remained 310/310; the owner subsequently accepted the four 043BK.1 groups, bringing it to **314/314**. The fixed master-plan checklist remains **49/60**. No hosted database, production system, deployment, merge, push or official engine activation was used. Full implementation report and Windows CMD reproduction are in `database/reconstruction/worker/043BK1_COMBINED_SURFACE_TERRAIN_WEATHER_IMPLEMENTATION_REVIEW.md`.

### 043BK.1 targeted audit and validation refinements

The independent receipt audit now recalculates the terrain-applied/reference speeds, group cobbled pace factor and rider-specific surface energy multipliers from the frozen source. It independently computes canonical slice gross cost, efficiency, weather multiplier, local-gradient effects, terrain reference pace, cobble and supply factors, accumulated uncapped workload and terminal reserve instead of calling `calculateCourseWindEnergy`. It also checks each recorded rider supply multiplier and the complete movement summary, including elapsed time, average speed, next distance, finish status and slice coverage.

The shared energy helper rejects malformed option objects, null/unknown/empty shapes, sparse or incomplete arrays, nonfinite/out-of-range factors, wrong lengths and extra array properties. Sporting and tour refusal tests now include the actual combined receipt; the tour fixture has a valid three-stage schedule and synthetic source identities and is rejected specifically because the mode is unsupported. New adversarial receipts alter each corrected witness and recompute the receipt hash. A forged case adjusts movement and rider workload values consistently and recomputes the digest; source-based validation still rejects it.

Final focused acceptance: **4/4 PASS**. All **19 relevant offline regression suites passed** on the refined code. The same 24-rider race remained 125 ticks / 143 slices / 27 wet-cobble slices; final measured principal runtime was **3.10 s**. The three-stage and 21-stage tour regressions took **9.311 s** and **8.583 s**. `npm.cmd run build` exited **0**. Final TypeScript 5.9.3 comparison exited **2** on both exact base and review with 2,488 inherited diagnostics and 4,800 output lines; full ordered normalized output was identical, with zero introduced or resolved diagnostics. Whitespace checks passed. Owner-verified baseline remains **314/314**; the refinements do not add acceptance groups. No production, hosted database, deployment, merge, push or official activation occurred.

### Final numerical precision safeguard (2026-12-02)

Reproduced the reported failure using a valid fractional-slice race and a rider tuned to retain positive energy below 0.01 after 20 consecutive ticks. Before correction, the auditor rejected the legitimate next-tick opening reserve (`per-rider workload opening reserve does not reconcile`). The mismatch came from calculating full-duration gross-cost components instead of matching the simulation's one-second gross calculation followed by exact slice-duration scaling.

The audit formula now independently derives the one-second terms at `1/60` minute, sums and clamps gross cost, then scales by slice seconds. It keeps strict opening and terminal energy equality, existing workload and movement tamper checks, and strict deterministic replay. The 24-rider varied-attribute fixture asserts fractional-duration coverage, a positive near-zero reserve, exact consecutive opening/terminal equality, auditor acceptance and replay acceptance. Existing recomputed-hash tampering tests still reject altered receipts; the legacy digest check remains unchanged.

Final focused acceptance: **4/4 PASS**. The full **19-suite relevant offline regression matrix passed**. The principal race remained 125 ticks / 143 slices / 27 wet-cobble slices and measured **2.275 s**. `npm.cmd run build` exited **0**; CRLF-aware whitespace validation passed. Full TypeScript 5.9.3 exact-base/review runs with explicit per-worktree `tsconfig.json` and identical lockfile dependencies both exited **2**, with **2,488 diagnostics / 4,800 lines** each. Complete ordered diagnostic text matches after normalizing absolute and relative worktree prefixes. This is diagnostic parity, not a clean typecheck. The owner-verified baseline remains **314/314**; no owner-native count is added. No hosted database, production, deployment, merge, push or official engine activation occurred.

## 043BK.2 — Combined physical groups, separation, pursuit and contact (2026-12-02)

Implementation branch: `review/043bk2-combined-group-pursuit`; exact base `origin/main` **33d3554ca6bf78eae32ca465c41a58a8095fa9dd**. The implementation is isolated from main and has not been published or merged. Owner-native acceptance is **318/318** as confirmed by the owner; the fixed checklist remains **49/60**.

`src/race-engine/simulation/combinedSurfacePhysicalStage.ts` now exposes a separately versioned BK2 synthetic-only mode while leaving the BK1 evidence schema, code path and accepted receipt shape unchanged. It starts from the validated common field, uses the accepted tick-end 043BJ cobble exposure/suitability/positive constrained-deficit trigger, moves each resulting group independently with the BK1 terrain, weather, wet-road and course-boundary physics, and targets only the split's parent front group for natural pursuit. No speed bonus or position adjustment is applied. A group can rejoin only when two recorded piecewise-constant movement paths physically intersect before either group finishes; the merged rider roster is used to calculate the remaining tick from the exact fractional contact time.

Energy is calculated through the existing course-wind workload primitive, with per-rider cobble suitability and supply. At contact, prefix and merged-remainder uncapped workload is accumulated before one tick-terminal reserve cap; the resulting reserve becomes the next authoritative group state. Opening state, roster, schedules and mode are validated; group IDs are unique, the admitted topology is explicitly capped at three simultaneous groups, at most one contact is admitted per tick, and unsupported official, hosted-write, sporting and accounting authority remains false.

The focused `tests/uraniusCombinedGroupPursuitAcceptance.ts` passes **4/4 groups**. Its 24-rider heterogeneous mixed-surface mountain fixture completed in 26 world ticks, formed three group identities, recorded one cobble split, and naturally rejoined at **380.245776 seconds / 2.817956724 km**. The latest measured primary race runtime was **537.3 ms**. The complete 34-tick independent-contact race with three active groups measured **402.2 ms**. At the merge tick, the unaffected group is recorded once and moves independently; its target is redirected at the next state transition. The exact wetness transition at 190 seconds is a movement boundary; simultaneous groups occupy different material conditions. The contact receipt confirms matching follower/target positions and times, positive merged remainder, complete rider conservation and aggregate reserve accounting.

Additional controls pass: exact shared spatial/temporal and tick-end contact at **300 seconds**, with no zero-duration merged slice; an incomplete target path and a near miss are refused by the intersection solver; contact strictly before actual finish remains eligible when unmerged movement would finish later in the tick; and a complete race whose finish line equals the physical intersection records no contact. A separate sequential two-split fixture independently audits three moving groups without contact; a matched no-catch scenario has no contact and a **165.593277-second** finish-time spread with fractional independent finishes. Short-sector and asphalt controls do not split; right-sided split-surface semantics and asphalt exposure reset are enforced; a shared binding downhill traction cap suppresses nominal-only separation; a 0.001-energy rider maintains exact reserve continuity across ticks. Sporting and multistage handoffs reject the actual BK2 receipt. Rehashed attacks on duplicate group rows, invalid/stale targets, missing slices, forged individual cobble workload factors, terminal reserves, duplicate contact processing and unsupported topology are independently rejected before replay; strict deterministic replay passes.

All **19 related offline regression suites** passed on the final simulation code: combined BK1, cobbled terrain, wet-road/downhill, dynamic weather, crosswind separation, echelon, course-wind energy/group/physical/pursuit, exact mountain weather, post-stage workload, mixed weather and weather Grand Tours, mixed-terrain tours, sporting classification, and resource energy/mechanics. The existing BK1 suite preserved the accepted 043BI receipt digest and completed its 24-rider stage in 125 ticks / 143 slices / 27 wet-cobble slices. The application production build, `npm.cmd run build`, exited **0**; the existing stale Browserslist data notice remains informational.

TypeScript **5.9.3** full-tree comparison used identical compiler flags/dependencies and settings. Review included the new BK2 acceptance file; the exact-base pass temporarily restored the pinned base source and excluded that new test file, which does not exist in the base. Both runs exited **2** with **2,488 diagnostics / 4,800 output lines**, and the complete ordered diagnostics matched. Earlier comparison caught a strict auditor typing error, which was corrected before this final parity run. This is inherited diagnostic parity, not a clean typecheck.

CRLF-aware whitespace validation passed. The contact-tick implementation and acceptance changes are committed as `bdbb64bad53aaa5221ac08d1fd2d093057e8644f` on the existing isolated branch. Limitations: only accepted cobble-triggered separation is supported; this is not a general attack or crosswind/echelon split model. Pursuit uses natural pace to a valid parent/front target. One physical contact per tick and at most three active groups are admitted; eight-group stress and chained/simultaneous multi-contact topology are outside the supported scope. The tested roster was 24 riders; no production-scale or full-distance race benchmark is claimed. Sporting/tour results, persistence, official engine activation, hosted services and production integrations are excluded. The owner-native count remains 318/318 and the milestone checklist remains 49/60. No hosted database, original game, deployment, purchase, push or merge was used.

See `database/reconstruction/worker/043BK2_COMBINED_GROUP_PURSUIT_IMPLEMENTATION_REVIEW.md` for Windows CMD reproduction commands and detailed acceptance limits.

### Contact-tick finish and terminal-energy follow-up

At the next source review, post-contact movement was extended through the configured world-tick remainder rather than the old groups' projected movement duration. The independent auditor now requires configured tick coverage while any group remains active, removes a finished merged group from active topology, and retains its audited finish time and tick-terminal reserve for classification. It independently verifies prefix reserve, suffix opening reserve and workload, then uses the canonical combined prefix-plus-suffix cost with one tick-terminal cap. This preserves exact reserve continuity despite floating-point differences between sequential and combined arithmetic.

Two complete race fixtures pass with a merged group finishing during its contact tick: one where all riders are finished by the tick end, and one where an unaffected trailing group remains active and finishes later. Rehashed adversarial receipts for shortened ticks, post-finish group continuation and forged terminal energy are rejected. The focused BK2 suite passes **4/4**; the **19-suite regression matrix**, application production build, and whitespace checks pass. The TypeScript 5.9.3 exact-base comparison is identical: both sides exit 2 with **2,488 diagnostics / 4,800 output lines**. The latest measured primary 24-rider contact race completed in **26 ticks / 528.2 ms**; the 34-tick three-active-group contact race measured **302.5 ms**. No owner-native acceptance count is added; the verified baseline remains **318/318** and checklist progress remains **49/60**.

# 043BJ — Cobbled terrain physics review (2026-12-01)

Isolated branch `review/043bj-cobbled-terrain-physics`, based on `origin/main` `ac8082b82f66b0103cf7256ace2234008d20a0e3`. Focused acceptance is 4/4 PASS after source-review refinements. All 19 relevant offline suites, application build and whitespace check passed. The owner-verified cumulative baseline is 310/310 from the original owner-accepted 043BJ groups; these refinements have not received owner-native acceptance. Final TypeScript comparison evidence is recorded in `database/reconstruction/worker/043BJ_COBBLED_TERRAIN_IMPLEMENTATION_REVIEW.md`. No hosted database, production service, deployment, merge or official activation was used.

Recovered rule provenance, synthetic policy values, measured race results, supported/guarded modes, limitations and Windows CMD reproduction are documented in `database/reconstruction/worker/043BJ_COBBLED_TERRAIN_IMPLEMENTATION_REVIEW.md`.

## 043BK.3 — Combined crosswind and echelon physics (2026-12-03)

Implemented the isolated opt-in BK3 physical stage using the accepted BK2 group/contact engine, BK1 combined terrain/weather/workload, BG echelon geometry and BF crosswind exposure rules. Added strict complete road-width/mode admission, exact width and rotation slice boundaries, per-rider shelter energy, independent shelter and crosswind receipt auditing, deterministic cobble-first overlap precedence, and physically evidenced split/pursuit/contact. BK2 and disabled-mode receipt shapes remain unchanged. Actual BK3 receipts are refused by sporting and multistage handoffs.

Final focused acceptance: **4/4 PASS**. The mixed 24-rider 8 km stage completed 40 ticks / 85 chronological slices with one split, no contact, and fractional finishes; runtime **2,693.3 ms**. Width controls recorded 0 sheltered rider-slices at 0.75 m and 182 at 12 m; the same rider used less energy while sheltered. The 24-rider 20 km natural-pursuit fixture produced one crosswind split, then a physical rejoin at **1,100.704 seconds / 12.331708 km** after the wind weakened; finish span **0 seconds**, runtime **5,368.5 ms**. A cobble/crosswind overlap with four candidates each resolved via the documented cobble-first rule. Rehashed formation, weather, rotation and terminal-reserve tampering was rejected independently.

All **37 relevant offline acceptance/regression suites** passed. `npm.cmd run build` passed, including translation validation; the existing stale Browserslist database notice is informational. CRLF-aware whitespace checks passed. TypeScript **5.9.3** exact-base and review runs used identical compiler flags and dependency tree: each exited **2** with **2,488 diagnostics / 4,800 lines**. The complete ordered diagnostics matched after normalizing worktree roots in embedded module paths (zero differences), so this is inherited diagnostic parity rather than a clean typecheck. Detailed reproduction and limitations: `database/reconstruction/worker/043BK3_COMBINED_CROSSWIND_ECHELON_IMPLEMENTATION_REVIEW.md`.

Formal master checklist remains **49/60** and the owner-verified baseline remains **318/318**; BK3 is local review evidence only. No hosted database, production service, deployment, merge, push, purchase or official engine activation was used.

## 043BJ targeted receipt-audit safeguards (2026-12-02)

On `review/043bj-cobbled-terrain-physics`, strengthened the independent cobbled receipt auditor to require full tick coverage for unfinished groups, consistent finish flags, nonempty race movement and no post-finish ticks. It now validates bearing schedule and slice boundaries and recalculates the canonical weather energy multiplier rather than trusting movement/workload witnesses. Separation evidence now binds exact pace-deficit values, canonical generated group IDs, permitted split membership and the shared eight-group cap. The existing 48-rider simultaneous-split adversarial receipt is independently audited.

Focused cobbled acceptance: **4/4 PASS** (final run 45.1 ms). Added negative tests include self-consistently shortened unfinished work, finish-flag tampering, empty and post-finish ticks, bearing-boundary crossing, jointly tampered movement/workload energy multipliers, numerical deficit tampering and group-ID tampering. All **19** relevant offline acceptance/regression suites and `npm.cmd run build` passed. Full normalized TypeScript 5.9.3 comparison exited 2 on both the exact base and review with 2,488 diagnostics each and zero normalized full-text differences; parity is confirmed but TypeScript is not clean. CRLF-aware `git diff --check` passed. The owner-verified baseline remains **310/310**; no new native acceptance groups are claimed. No hosted database, production system, deployment, merge or official activation was used.

## 043BK.3 targeted source-review refinements (2026-12-03)

Owner-verified native acceptance is **322/322**, including the owner's four accepted BK3 native groups. These additional source-review refinements are local acceptance evidence only and do not increase that baseline or formal checklist progress (49/60).

The BK3 runner now records accepted BF pursuit-wind eligibility per active group at each tick opening and distinguishes an eligible pursuit rejoin from incidental physical contact. The policy changes no speed or movement; contact still requires the existing physical trajectory intersection. Crosswind exposure is independently reconstructed across recovery, cooldowns, split resets, membership transitions, cobble overlap precedence and natural rejoining. The auditor rejects both forged witnesses and omitted eligible split events.

Per-rider workload now consistently applies gross cost, efficiency, weather, surface, supply and shelter once, then applies the single tick-terminal reserve cap. Simulator and auditor agree on segment-opening energy and puller-rotation eligibility. Focused controls include non-neutral supplies; rider energy immediately below, equal to and above the puller threshold; fractional slices; simultaneous width/weather/rotation boundaries; and rehashed exposure, cooldown and shelter tampering.

The final focused BK3 acceptance suite passed **4/4**. Its 24-rider mixed stage completed **40 ticks / 85 slices** with one split and fractional finishes; runtime was **2,529.8 ms**. The repeated-exposure 24-rider, 8 km fixture produced **three** crosswind separations under the three-active-group cap. The natural pursuit race retained its contact at **1,100.704 seconds / 12.331708 km**, finish span **0 seconds**, runtime **5,712.0 ms**. Narrow/wide shelter controls remained zero/182 protected rider-slices; crosswind/cobble overlap candidates remained 4/4 with cobble-first selection.

All **37/37** relevant offline acceptance/regression suites passed. `npm.cmd run build` exited **0**, and CRLF-aware `git diff --check` passed. With TypeScript 5.9.3 and identical configuration/dependencies, exact-base and review both exited **2**, each with **2,488 diagnostics / 4,800 output lines**; full ordered diagnostics had **zero normalized differences**. This is diagnostic parity, not a clean typecheck. The first comparison exposed five new diagnostics; the implementation and test types were corrected and the final comparison restored exact parity.

The 043BK3 review document contains Windows CMD reproduction commands and full evidence. No hosted database, production, deployment, merge, push or official engine activation occurred.

## 043BK.3 independent dropped-cohort safeguard (2026-12-03)

Added an explicit comparison in `auditCombinedCrosswindChronology`: for each crosswind event, the receipt's dropped rider IDs must exactly equal the independently recalculated eligible cohort. The check runs before state transitions and before deterministic replay. A rehashed adversarial receipt replaces one eligible dropped rider with a retained rider and is rejected specifically by this independent cohort check. No movement, workload, coefficient, policy or authority behavior changed.

The focused BK3 acceptance suite passed **4/4** with the forged-cohort case. The physical contact and classification remained unchanged; the latest local natural-pursuit runtime measured **20,759.9 ms** (runtime varies locally; earlier comparable focused runs measured 5,712.0 ms).

All **37/37** relevant offline regression suites passed. The application build exited **0** and CRLF-aware whitespace checks passed. TypeScript **5.9.3** exact-base/review comparison used identical configuration and dependencies: both runs exited **2** with **2,488 diagnostics / 4,800 lines** and **zero normalized differences**. The first review comparison reached Node's default heap limit; rerunning the same compiler invocation with an 8 GB Node heap completed and restored the expected full diagnostic parity. This is diagnostic parity, not a clean typecheck.

## 043BK.4 — Combined mechanical incidents and equipment (2026-12-04)

Implemented on isolated branch `review/043bk4-combined-incident-equipment` from exact `origin/main` base `6259a3bb2813f8cd4058a2670c627e82df156b17`. The BK4 opt-in combines the accepted BK3 physical engine with one controlled tick-aligned mechanical repair card, optional same-team helper, and complete frozen six-component equipment setup. It debits incident energy once, holds the affected rider stationary through the scheduled repair without moving-echelon shelter, and permits pickup/rejoin only through actual physical movement and the existing contact solver. Equipment uses the reviewed historical road-suitability capability calculation exactly once; no unverified grip, failure risk, durability, wear or inventory effects were added. Maximum three active groups and one contact per tick remain enforced. The independent audit reconstructs incident, debit, repair, topology, equipment effect, stationary movement, shelter, workload and contact evidence before deterministic replay. Actual BK4 receipts remain rejected by sporting and multistage handoffs.

The focused `tests/uraniusCombinedIncidentEquipmentAcceptance.ts` passed **4/4**. Its 24-rider mixed mountain stage completed in **60 ticks / 147 chronological slices** with **4 incident lifecycle events**; final measured simulation runtime was **5,691.3 ms**. It covered wet cobbles, dynamic rain/wind, road-width transitions, rider equipment, stationary repair, an unaffected peloton and independent finishing. A complete helper scenario verified natural pickup and parent rejoin in separate physical contacts; a depleted-rider control verified that no catch is forced and a trailing rider finishes independently. Rehashed incident-debit, equipment-adjustment, omitted-event and repair-shelter forgeries were rejected by independent checks.

The complete inherited regression matrix passed **37/37** on the final implementation, as did the additional equipment-performance, individual-equipment-wear, original-resource-health and health-catalogue scripts (all exited 0). `npm.cmd run build` exited **0**; translation validation passed for 8 languages, 2 strict namespaces and 8 Premium source files. The stale Browserslist database warning remains informational. CRLF-aware `git -c core.whitespace=cr-at-eol diff --check` passed.

TypeScript **5.9.3** full-tree base/review comparison used identical flags, dependencies and 8 GB heap. Both runs exited **2**, each with **2,488 inherited diagnostics / 4,800 output lines**; complete ordered normalized diagnostic output had **zero differences**. A first comparison identified 11 new implementation/fixture diagnostics; they were corrected, and the final full comparison confirmed parity. This is diagnostic parity, not a clean typecheck. At the original implementation checkpoint the owner-verified baseline was 322/322; the owner subsequently accepted the four BK4 groups, advancing the baseline to **326/326** before this refinement. Formal checklist progress remains **49/60**. No hosted database, production, deployment, merge, push or official engine activation occurred. The detailed implementation review and Windows CMD reproduction commands are in `database/reconstruction/worker/043BK4_COMBINED_INCIDENT_EQUIPMENT_IMPLEMENTATION_REVIEW.md`.

## 043BK.4 independent BK3 chronology-audit integration (2026-12-04)

Owner acceptance of the original BK4 implementation is recorded as **326/326 cumulative native groups**. The requested source-review refinement does not add native groups and does not change formal checklist progress (**49/60**).

`auditCombinedIncidentEquipmentReceipt` now invokes the full independent BK3 crosswind chronology audit before deterministic replay. The audit reconstructs crosswind exposure/recovery, cooldown, overlapping crosswind/cobble candidates, omitted eligible events and exact dropped-rider cohorts while independently tracking BK4 incident onset, the once-only energy debit, stationary repair, helper support, physical pickup/rejoin, group membership and pursuit-target aliases. Unsupported contacts during an active incident/helper transition are rejected instead of losing a target silently.

The focused BK4 acceptance suite passed **4/4**. Its original 24-rider mixed mountain stage remained **60 ticks / 147 chronological slices** with **4 lifecycle events**; measured simulation runtime on the final focused run was **4,627.6 ms**. A separate complete BK4 interaction fixture demonstrated crosswind separation at **90 seconds** and natural physical contact after weakening wind at **1,500.130 seconds / 15.474784 km**. It verifies the incident rider's pursuit target follows the actual parent merge alias. The auditors accepted the valid rehashed receipt and rejected rehashed exposure, cooldown, exact dropped-rider, omitted-separation, stationary incident-rider exposure and stationary waiting-helper exposure forgeries before deterministic replay.

The inherited race-engine regression matrix passed **37/37**. The equipment-performance, individual-equipment-wear, original-resource-health and health-catalogue checks passed. `npm.cmd run build` exited **0**, translation validation passed, and CRLF-aware `git diff --check` passed. The existing stale Browserslist data notice is informational.

Full normalized TypeScript **5.9.3** exact-base/review comparison used identical compiler flags, dependency tree and 8 GB heap. Both runs exited **2** with **2,488 diagnostics / 4,800 output lines**; the complete ordered normalized diagnostic output had **zero differences**. This confirms inherited diagnostic parity, not a clean typecheck. The existing 043AL capability calculation is unchanged: equipment performance percentages are frozen synthetic inputs and component condition establishes usability only, with no dynamic wear, failure, durability or inventory effects.

No hosted database, production service, deployment, merge, push or official engine activation was used. The master checklist remains **49/60** and the fixed 60-task scope is unchanged. Detailed reproduction commands and supported limitations are in `database/reconstruction/worker/043BK4_COMBINED_INCIDENT_EQUIPMENT_IMPLEMENTATION_REVIEW.md`.

## 043BK.5 — combined sporting and multistage accounting (2026-12-05)

Implemented on isolated review branch `review/043bk5-combined-multistage-accounting`, based exactly on `origin/main` `64295547f2cb6de5af54c6f81bf3fbb5121bb4be`. The branch composes accepted BK1–BK4 physical runners and independent auditors with existing fatigue, dated recovery, resource, equipment-wear, sporting classification and GC adapters. No alternative movement engine or hosted/official authority was added. Owner acceptance remains 326/326; formal project progress remains 49/60.

The focused BK5 suite passed **4/4**. Three-stage run: 25 synthetic starters, 24 continuing after a witnessed repair-related OTL, 6 km total, runtime **44,825.8 ms**. It verifies actual BK4 repair energy/fatigue once, dated recovery and subsequent stamina, permanent exclusion of the OTL rider, mixed BK3 terrain/weather/shelter/exposure receipts, supplies and equipment wear, GC, hash chain and independent audit. The mixed stage records crosswind exposure, not a crosswind-induced split. Compact 21-stage run: 25 initial / 24 continuing, 42 km total (2 km per stage), **194 ticks**, four BK4 lifecycle events, runtime **83,131.8 ms**, peak observed Node heap **86.3 MiB**. Full-tour audit and deterministic receipt chain passed. Compact distances do not establish full-length performance.

The focused final legacy tour acceptance passed **4/4** after preserving its inferred output type and rejecting combined evidence on its legacy entry point. The inherited 37-suite race regression matrix passed **37/37** during this implementation session; BK4 incident/equipment, equipment performance, equipment wear, and original resource-health suites passed **4/4**, **4/4**, **4/4**, and **8/8** respectively before the final BK5-only adapter/test refinements. The BK5-specific final suite then passed **4/4**. `npm.cmd run build` exited **0** with translation validation passing; the stale Browserslist data notice is informational. CRLF-aware whitespace checks passed.

Full normalized TypeScript 5.9.3 exact-base/review comparison used identical dependency tree, compiler flags and 8 GB heap. Base and review both exited **2** with **2,488 diagnostics / 4,800 normalized output lines**, zero normalized differences. This is inherited diagnostic parity, not a clean typecheck. No hosted database, production, deployment, merge, push or official engine activation occurred. See the BK5 implementation review for limitations and Windows CMD reproduction.

## 043BK.5 targeted sporting and accounting audit refinements (2026-12-05)

The owner-verified baseline is **330/330**, including the owner's four original BK5 groups and legacy AH/BH compatibility scenarios. This refinement adds no native group and leaves formal checklist progress **49/60**.

The sporting projection now binds BK4 incident protection to the actual tick-level onset record's `kilometre` and independently reconstructs the source group immediately before onset. New physical-receipt scenarios cover incidents inside, outside and exactly on the inclusive sprint-zone boundary, eligible rider membership, preserved physical time/rank, and OTL interaction. The mixed-weather BK3 stage now produces a real crosswind separation; its physical time difference is verified in sporting classification and the affected riders' subsequent-stage preparation.

`auditCombinedAccountingTour` now checks classification independently of tour replay; recovery from dated frozen inputs; fatigue and incident energy application; next-stage starting stamina and readiness digests; resource identity/ownership, quantity and single deductions; equipment assignment and exact wear using actual rider distance; condition continuity; and permanent nonstarter exclusion. Rehashed forgeries covering protected-rider projection, recovery records, detached starting stamina, supply debit, equipment wear, and foreign resource ownership were rejected before final deterministic replay.

Final targeted BK5 acceptance: **4/4 PASS**. Final guarded rerun: three-stage result: 25 starters, 24 survivors, 6 km, actual BK3 crosswind split, **45,165.6 ms**. Compact 21-stage result: 25 initial / 24 continuing, 42 km, **198 ticks**, four incident lifecycle events, **87,150.0 ms**, **119.5 MiB** observed heap. Full independent tour audit and replay passed. Legacy AH/BH compatibility: **4/4 PASS**. Inherited regression matrix: **37/37 PASS**, including incident, equipment and resource suites.

`npm.cmd run build` exited **0**; translation validation passed (8 languages, 2 strict namespaces, 8 Premium files), with the existing stale Browserslist data notice. Final CRLF-aware whitespace validation passed. Full TypeScript 5.9.3 exact-base/review comparison used the same compiler, dependencies, flags and 8 GB heap; both sides exited **2** with **2,488 diagnostics / 4,800 lines** and zero normalized differences. This is inherited diagnostic parity, not a clean typecheck. No hosted database, production system, deployment, merge, push or official engine activation was used.

## 043BK.6 full-scale combined physics review — incomplete (2026-12-06)

Work is isolated on `review/043bk6-full-scale-physics-stress`, based on `origin/main` `da62e83cbe349b6d0416ff096958e08d2c38750f`. No remote writes, production access, merge, push or engine activation occurred. Owner-verified baseline remains 330/330; formal checklist remains 49/60.

Implementation prepared an explicit versioned BK6 opt-in adapter over existing BK3/BK4 simulation and audit code, one-through-200 starter admission, an explicit singleton validation option (default validation remains unchanged), eight-group admission, four disjoint-contact maximum per tick, deterministic earliest-contact ordering, and a per-invocation weak roster index. The engine can process disjoint contact pairs in one tick; contact pairs sharing a group are refused because a sequentially recomputed connected-contact trajectory is not yet implemented. Existing BK1–BK5 default topology remains 24+ riders, three groups and one contact/tick.

**Completed local checks:**

- BK6 quick offline acceptance: explicit singleton race and audit; 2, 8, 23 and 24-rider, 1 km synthetic flat controls each completed and passed audit. The 201-rider rejection assertion also passed in the final quick run.
- Existing BK3 suite: **4/4 PASS** after the roster-index edits. Its 24-rider mixed stage completed in 13,465.8 ms; natural-pursuit receipt retained physical contact at 1100.704 s / 12.331708 km (24,563.3 ms). These are single-run observations under changing host load, not controlled performance comparisons.
- Existing BK4 suite: first three groups passed (mode/guards; mixed 24-rider repair stage; helper pickup and no-catch controls). The fourth adversarial group was stopped after several minutes of CPU work without completion. BK4 suite is **not a pass**.
- `npm.cmd run build`: exit **0**; translation validation passed (8 languages, 2 strict namespaces, 8 Premium files); existing stale Browserslist database notice.
- CRLF-aware `git diff --check` using `core.whitespace=cr-at-eol`: exit **0** before the final two-line policy/test edit; must be repeated at final pre-commit.
- Targeted TypeScript 5.9.3 invocation initially found two BK6 receipt typing errors; those were corrected. A filtered rerun found no remaining BK6-specific diagnostics, but exited 1 because inherited diagnostics exist in imported baseline modules. A full-project `tsc --noEmit` attempt was stopped after memory use rose beyond 2.5 GiB without producing a result. Exact-base/review normalized TypeScript comparison was not completed.

**Stress evidence and gaps:** After roster indexing, short 1 km synthetic flat 100- and 150-rider simulations completed with audits; simulation-only times were 5,123.2 ms and 15,076.9 ms respectively. The 200-rider short-route run/audit did not complete within several minutes and was cancelled; the point of failure was not independently determined. These are uncontrolled short-route checks, not full-distance benchmarks. No 100 km, 150–200 km, 200–250 km or 3,000+ km 21-stage tour was executed. No 8-group natural split, multiple-contact fixture, smaller-field OTL tour, controlled 3-run baseline/review benchmark, receipt-size sample or peak RSS measurement was completed. No full-size persistence/recovery, resource, wear, GC or elimination acceptance is claimed.

The focused BK6 suite only covers groups 1 and 2 at short distance; groups 3 and 4 are not implemented as acceptance fixtures. The 37-suite regression matrix, final BK4 adversarial group, BK5 accounting/legacy AH/BH suites and full normalized TypeScript comparison remain unverified. Therefore BK6 is **incomplete and not accepted**; the isolated code must not be merged or activated. Detailed blocker and reproduction notes are in `database/reconstruction/worker/043BK6_FULL_SCALE_PHYSICS_STRESS_IMPLEMENTATION_REVIEW.md`.

## 043BK.6-A performance investigation and regression restoration (2026-12-06)

Work continued on `review/043bk6-full-scale-physics-stress` at `18783fcd9529da55462c8d0d509ebb35d9f1d262`, parent and exact `origin/main` base `da62e83cbe349b6d0416ff096958e08d2c38750f`. The owner baseline remains **330/330** and the master checklist remains **49/60**.

### BK4 group 4 diagnosis

The exact-base BK4 acceptance command passed **4/4** on Node **v24.23.0** in **375,194.8 ms**. The pre-optimization BK6 branch run, with the same test bundle semantics, Node version and local dependencies, also passed **4/4** in **355,265.2 ms**. Both emitted the same incident-aware control: 15 riders split at 90 seconds and naturally contacted at 1,500.130 seconds / 15.474784 km. The earlier incomplete report came from cancelling/stopping a long CPU-bound test, not a BK6 assertion failure or memory exhaustion.

V8 CPU profiles on the same host and full BK4 suite locate the dominant cost in hashing and receipt processing, not movement or the BK6 roster index. Before the correction, sampled profile time was **311.85 s / 189,154 samples / 2,384,921 bytes**; `hashByte` accounted for 197.81 s, `deterministicHashString` 38.64 s, and canonicalization/hash-object creation another 49.08 s. The per-byte FNV-1a path used BigInt XOR, multiply and mask operations.

The correction replaces only that 64-bit FNV-1a arithmetic with two 32-bit limbs and `Math.imul`; UTF-8 conversion, canonical JSON, hash format, receipt digest passes, independent audits and deterministic replay remain intact. A frozen BigInt reference passed **109/109** strings, including empty/ASCII, accented text, emoji, unpaired surrogates and deterministic generated strings. Existing receipt-hash and legacy compatibility suites also pass. The post-change BK4 profile was **92.09 s / 55,878 samples / 1,110,258 bytes**: sampled suite work fell about **70.5% (3.38x)**. Hashing remains the largest cost (`deterministicHashString` 50.63 s), followed by canonicalization (13.17 s) and hash-object creation (11.18 s). This is a targeted arithmetic improvement; repeated complete receipt hashing is still required by the accepted integrity contract.

The final instrumented BK4 run passed **4/4**. Its 24-rider physical stage remained **60 ticks / 147 slices / four incident lifecycle events**. Measured phases: generation **1,025.6 ms**; independent audit plus its mandatory deterministic replay **6,650.4 ms**. The JSON serialization was **22,114,244 bytes**. Node heap samples were **62.8 MiB after generation** and **180.5 MiB after audit**; an independent 100 ms OS process poll over 60 seconds observed **515.7 MiB maximum Node working set**. This is sampled process RSS/working set, not a heap peak. The test does not expose a clean audit-only/replay-only timer boundary; replay is called inside the independent auditor and is reported as a combined phase.

### BK6 admission and topology checks

Focused BK6 checks passed for singleton admission and 2, 8, 23 and 24 riders; 201 riders are rejected. The optional short 1 km admission run completed and audited **100, 150 and 200** riders (four ticks each); generation times were **1,495.2 ms**, **6,775.7 ms** and **10,981.1 ms**, respectively. These short cases establish roster admission and replay/audit operability only.

The new heterogeneous 24-rider BK6 topology fixture passed its independent audit and rehashed dropped-rider tamper rejection. It produced **three natural split events**, **four maximum simultaneous groups**, and **one natural physical contact** on the 6 km fixture. Extending that fixture to 20 km also produced one contact. Thus natural formation, a real catch and independent adversarial verification are demonstrated, while multiple contacts in one world tick, the eight-group bound and connected/sequential contacts remain **unverified**. The engine still refuses contacts with overlapping participants; no claim of full topology acceptance is made.

The dedicated BK5 accounting acceptance passed **4/4** after the optimization. Its compact 21-stage, 42 km, 25-to-24-rider tour completed in **17,795.4 ms** with 198 ticks and four incident lifecycle events; the observed heap sample was **91.0 MiB**. Legacy AH/BH scenarios passed in the same suite. The inherited regression matrix passed **37/37**. `npm.cmd run build` exited **0**, including translation validation. CRLF-aware whitespace checks are recorded after the final documentation edits below.

TypeScript 5.9.3 exact-base/review runs used the same `tsconfig.json`, compiler flags, shared dependencies and `NODE_OPTIONS=--max-old-space-size=8192`; both exited **2**. The base emitted **2,488 diagnostics / 4,800 lines** and the review emitted **2,485 / 4,797**. Full diagnostic-message multiset comparison after checkout-root normalization found **three removed** TS2737 BigInt-literal errors from the optimized hash constants and no new diagnostic messages. One pre-existing `createInitialState.ts` TeamState diagnostic moved from line 387 to 388 because of the already-present BK6 opt-in change. This is inherited diagnostic parity with three resolved diagnostics, not a clean typecheck.

BK6-A confirms the BK4 cancellation was an execution-duration issue and materially reduces hashing cost. BK6 remains **incomplete**: no 100–250 km stages, 3,000+ km tour, eight naturally formed groups or multiple same-tick contacts have passed. Do not start the full tour benchmark until the missing regression/topology acceptance has been resolved. No production, hosted database, deployment, merge or official engine activation occurred.

## 043BK.6-B topology and realistic-distance progress (2026-12-07)

Work continued on isolated branch `review/043bk6-full-scale-physics-stress`, starting at `777a35ca1783cd18bcfb55811e9f33627baf6903`, exact base `da62e83cbe349b6d0416ff096958e08d2c38750f`. Owner acceptance remains **330/330** and the formal checklist remains **49/60**.

The BK6 offline test now forms eight active groups naturally from 48 heterogeneous fictional riders on severe cobble, records seven physical splits, reaches but never exceeds the eight-group cap, and passes the independent receipt audit and deterministic replay. In the 111-tick race, there were **zero contacts**. The existing 24-rider contact scenario still audits three splits, four maximum active groups and one natural contact. Rehashed receipt tests now reject an omitted contact event, an incorrect contact time, forged membership, duplicated per-rider workload and a forged terminal reserve; the existing dropped-cohort and duplicate-contact attacks still reject.

The exact canonical hash checks passed **109/109** frozen FNV-1a string cases and **110** streaming-value hash/JSON-byte equivalence cases. The BK3, BK4 and BK5 focused suites passed **4/4 each**. The legacy tour suite passed **4/4**, and its existing BH three-stage and compact 21-stage synthetic tour scenarios passed. The application build exited **0**; translation validation audited 8 languages, 2 strict namespaces and 8 Premium files. The existing stale Browserslist database notice is informational. The complete 37-suite matrix was not rerun during this continuation.

A bounded, 100-rider **10 km** heterogeneous mixed-surface profile completed **46 ticks / 89 slices**, one physical split, zero contacts, and a 100-rider classification with a **134.368-second** finish span. Generation took **38,180.3 ms**; independent audit plus deterministic replay took **230,170.3 ms**. Its JSON receipt was **322,352,798 bytes**. Post-generation/post-audit Node samples were **86.6/133.4 MiB heap** and **227.5/259.9 MiB RSS**. These are phase snapshots, not sampled peaks. A V8 profile spanning the focused BK6 command recorded **154,060 samples / 263.147 seconds**; aggregated self time was concentrated in `hashTokenInto` (**132.699 s**) and `hashCanonicalJsonValueInto` (**92.700 s**), followed by object-size traversal (**5.495 s**) and receipt structural equality (`eq`, **5.289 s**). Hash traversal is necessary for the complete receipt contract; it remains the measured cost center.

The required **100-rider / 100 km** attempt completed simulation generation in **204,630.9 ms**, then did not finish its independent audit and replay within a **15-minute total bound** under `--max-old-space-size=2048`; it was stopped. Manual RSS observations during that run reached **355,938,304 bytes (355.9 MB / 339.5 MiB)**, which is not a sampled peak. Since this full-distance acceptance did not pass, the 150-rider and 200-rider full-distance attempts were not started. The 100 km run produced no completed independent receipt report, byte count or audited classification and is **not a pass**.

The 10 km fixture is a profiling control, not the required full-distance matrix; it does not demonstrate all BK4 incident/equipment effects. The 100 km partial run is an incomplete benchmark. There is still no actual same-tick multiple-contact race. The engine schedules disjoint pairs from opening trajectories and explicitly rejects contacts sharing a participant; sequential/chained post-contact trajectory recomputation and its independent audit are unimplemented. Therefore the natural eight-group control and extra tamper cases do not satisfy BK6 acceptance group 2. Groups 3 and 4, 150/200 km stages, reduced-field multistage continuation and the >=3,000 km Grand Tour remain incomplete. No complete 37-suite rerun or actual sampled peak-memory measurement is claimed.

Full normalized TypeScript **5.9.3** exact-base/review checks used the same config, compiler, dependencies and 8 GiB heap. Base: exit **2**, **2,488 diagnostics / 4,800 lines**. Review: exit **2**, **2,485 diagnostics / 4,797 lines**. Three inherited BigInt-literal diagnostics were removed. The remaining line-level differences are source-position shifts in an inherited `TeamState` diagnostic and path-length truncation variants in two inherited breakaway test diagnostics; there are no new BK6 fixture/source diagnostics after correcting the synthetic input typing. This is not a clean typecheck.

The full BK6 package is **incomplete and not accepted**. Keep the 330/330 owner baseline, 49/60 checklist and branch isolation unchanged. No production, hosted database, deployment, merge or remote push occurred. See `database/reconstruction/worker/043BK6_FULL_SCALE_PHYSICS_STRESS_IMPLEMENTATION_REVIEW.md` and `BLOCKERS.md` for the supported topology and exact local commands.

## 043BK.6-B receipt architecture and verification optimization follow-up (2026-12-07)

Work remained on `review/043bk6-full-scale-physics-stress` from owner-tested commit `8b1847e68cdce82109ef788f4bccb40ac1ccd215`; exact base is `da62e83cbe349b6d0416ff096958e08d2c38750f`. Owner acceptance remains **330/330**, checklist **49/60**. No push, merge, hosted access or official activation occurred.

The BK6 receipt now uses version `043BK6_compact_physical_refs_v1`: the legacy-expanded echelon formation/slot/rotation data is stored once in physical movement slices, with ordered per-tick references checked exactly against those slices. Missing, reordered or invalid rehashed references reject. Internal BK6 verification validates one outer digest, runs independent nested BK2/BK3/BK4 assertions with the already validated digest context, and performs one final deterministic full-scale replay. Public standalone BK2/BK3/BK4 audit functions retain their full digest and replay contracts; there is no public audit bypass. Generation and verification counters confirm the stated invocation and hashing counts.

Hash compatibility: **109/109** legacy FNV-1a string cases pass, and **114** streaming canonical-value equivalence cases pass. New cases cover object keys `1`, `2`, `10`, nested numeric keys, mixed keys, `0`, `4294967294`, `4294967295`, leading-zero, negative and decimal-looking keys. The streaming traversal now matches historical `JSON.stringify` integer-index key ordering while retaining lexical insertion order for other keys.

The same heterogeneous 100-rider **10 km** fixture before optimization measured generation **33,744.6 ms**, audit plus mandatory replay **192,093.6 ms**, separate replay **not separately instrumented in that baseline**, receipt JSON **322,352,798 bytes**, sampled peak RSS **312,942,592 bytes**. After receipt compaction, nested replay consolidation and audit traversal optimizations, the corrected/full-audit rerun measured generation **22,955.5 ms**, audit plus mandatory replay **40,742.1 ms**, separate replay **23,546.2 ms**, JSON receipt **317,250,711 bytes**, and sampled peak RSS **319,340,544 bytes** for the whole profile command. The sample is OS process working set polled every 100 ms, not heap. It covered the admission/topology controls plus the profile fixture. At 10 km the legacy-expanded echelon section would be **5,107,098 bytes**, versus **4,960 bytes** of compact references (savings **5,102,138 bytes**; total receipt reduction **5,102,087 bytes** including version-envelope overhead).

The 100-rider **100 km** stage passed full independent audit and deterministic replay: **522 ticks / 3,159 slices / 7 splits / 0 contacts**, 100 classified finishers, finish span **3,465.511678 seconds**. Generation **107,722.5 ms**; audit plus mandatory deterministic replay **181,590.2 ms**; separately measured replay **98,285.7 ms**; serialized JSON **1,725,453,080 bytes**. OS working-set polling every 100 ms sampled a peak of **408,313,856 bytes**; phase heap was **104.7 MiB after generation / 237.3 MiB after audit**. Receipt reference compaction reduced the expanded echelon evidence section from **47,874,021 bytes** to **177,661 bytes** (savings **47,696,360 bytes**). Independent counters: generation **1** physical simulation / **1** full-scale runner / **5** canonical value traversals / **1** BK6 receipt-hash operation; audit **1 / 1 / 8 / 2**; separate replay **1 / 1 / 5** hash traversals. Generation includes receipt construction. Audit time includes its mandatory full deterministic replay; replay-only is a separate additional verification run. The profile metrics also reported one generation and one simulation for each requested phase; no simulation invocation was skipped.

The corrected chronology audit exposed and fixed a brace/scope defect: tick-level incident and separation assertions had fallen outside the chronology loop, so an adversarial crosswind exposure counter was rejected only at final replay. The verifier now independently reconstructs all per-rider exposure over every slice and rejects this rehashed tampering at the exposure assertion. The BK3 suite passes **4/4** after the correction. Other offline suites: BK2 **4/4**, BK4 **4/4**, BK5 **4/4**, legacy AH/BH tour **4/4**; BK6 default admission/topology checks **2/2 implemented groups pass** (no claims for unimplemented groups 3/4). Hash cases pass as above. Production build and translation validation pass; CRLF-aware whitespace checks pass. The stale Browserslist data notice is informational.

Exact-base/review TypeScript 5.9.3 comparison used the same `tsconfig.json`, compiler, dependencies and 8 GiB Node heap. Base: exit **1**, **2,488 diagnostics / 4,800 lines**. Review: exit **2**, **2,485 diagnostics / 4,797 lines**. The normalized comparison has **9 line-level differences** and **3 full-message multiset differences**: three inherited TS2737 BigInt-literal diagnostics disappeared; one existing TeamState diagnostic moved one source line; two existing breakaway test union diagnostics have root-path truncation variants. No new BK6 source/test diagnostics were identified, but exact diagnostic parity is **not** claimed and TypeScript remains non-clean. Detailed diff output is preserved in `.bk6-test-build/`.

No 150-rider, 200-rider full-distance or 21-stage BK6 Grand Tour was attempted. The 100 km threshold has passed, but same-tick multi-contact/sequential recomputation, these larger stages, tour carryover and BK6 acceptance groups 3/4 remain blockers to full-scale acceptance. This task does not change the owner-verified baseline or formal checklist.

Windows CMD reproduction from the BK6 worktree (bundle steps use the existing shared `node_modules`):

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCanonicalHashFastPathAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\hash.mjs
node .bk6-test-build\hash.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedGroupPursuitAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk2.mjs
node .bk6-test-build\bk2.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3.mjs
node .bk6-test-build\bk3.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4.mjs
node .bk6-test-build\bk4.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk5.mjs
node .bk6-test-build\bk5.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusMultistagePhysicalTourAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-tour.mjs
node .bk6-test-build\legacy-tour.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6.mjs
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only --profile-10km
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only --full-distance-100
npm.cmd run build
node .bk6-test-build\compare-ts.mjs
git -c core.whitespace=cr-at-eol diff --check
```

## 043BK.6-B individual workload receipt compaction and full-distance matrix (2026-12-07)

Continued on `review/043bk6-full-scale-physics-stress` from owner-published commit `20ffb80ae9cfbda73a67a34a2d42e3da081385d6`, exact `origin/main` base `da62e83cbe349b6d0416ff096958e08d2c38750f`. Owner-verified acceptance stays **330/330**; the fixed checklist stays **49/60**. Changes are local and unmerged.

### Receipt and audit change

BK6 now emits receipt version `043BK6_compact_physical_workload_refs_v2`. Each individual workload slice stores only `sliceRef` (`raceSecond`, `groupId`, `riderId`, `sliceIndex`, `fromSecond`, `toSecond`), `grossCost`, `efficiencyMultiplier` and `uncappedCost`. Its full movement, group, terrain, weather, shelter, formation and surface witnesses remain once on the canonical physical movement slice. BK1–BK5 and other non-BK6 paths keep the prior expanded records by default.

The BK6 independent audit requires a one-to-one ordered reference for every rider workload slice and verifies rider and group identity, index, chronology, interval boundaries, arithmetic and energy deduction against the referenced canonical movement slice before replay. Rehashed missing, duplicate, reordered, cross-group, cross-rider and forged-value references reject. A bounded fixture also verifies the byte-delta meter against materialized compact and expanded JSON arrays. The final implementation retains one mandatory deterministic full-scale replay; internal nested physical/audit assertions reuse that replay while public legacy audit entry points retain their existing contract. No caller-controlled audit bypass exists.

The BK6-only combined weather/rotation timeline limit is 2,048 to admit the long-stage fixture; earlier modes still default to 512. This does not change weather, movement, energy or physics coefficients.

### Controlled benchmarks

The 100-rider/10 km fixture was restored to its prior 46-tick, 89-slice schedule before comparing it. The prior owner-reported reference was 38,180.3 ms generation, 230,170.3 ms audit plus mandatory replay and 322,352,798 serialized bytes. Current run: **1,241.0 ms** generation; **12,418.4 ms** audit plus mandatory replay; **1,192.5 ms** separately measured replay; **6,162,712 receipt bytes**. The previously duplicated individual-workload arrays are exactly **312,267,575 bytes** in the expanded projection and **1,179,567 bytes** compact, for **311,088,008 duplicated physical-evidence bytes removed**. The projected whole receipt with those workload records expanded is 317,250,720 bytes; earlier echelon compaction explains the remaining difference from the owner reference. Sampled process RSS was **306 MiB** at 100 ms sampling, 187 samples. Full audit and exact replay passed.

The restored 100-rider/100 km fixture matches the prior race geometry and event counts: **522 ticks, 3,159 slices, seven crosswind splits, zero contacts, 100 classified finishers**, 3,465.511678-second finish span. Current run: **10,881.8 ms** generation; **74,623.5 ms** audit plus mandatory replay; **10,726.0 ms** separate replay; **59,213,740 receipt bytes**. Expanded workload arrays project to 1,676,708,502 bytes versus 10,469,153 compact; **1,666,239,349 bytes** of repeated movement evidence are removed. Projected expanded receipt is 1,725,453,089 bytes, within nine bytes of the earlier 1,725,453,080-byte receipt (version-envelope difference). Expanded echelon evidence is 47,874,021 bytes versus 177,661 compact. Sampled RSS peak: **445 MiB**, 1,043 samples at 100 ms. Full independent audit and replay passed.

Full BK4 synthetic stages also passed:

| Field / distance | Ticks / slices | Actual events and coverage | Generation | Audit + mandatory replay | Separate replay | Receipt JSON | Sampled peak RSS |
|---|---:|---|---:|---:|---:|---:|---:|
| 150 riders / 150 km | 781 / 4,713 | 6 crosswind splits, 1 physical contact, incident onset/repair/helper pickup, 150 non-neutral equipment adjustments, 523 wet-cobble slices, 3 weather regimes, all riders classified | 23,602.6 ms | 211,142.6 ms | 23,235.6 ms | 125,148,274 B | 659 MiB |
| 200 riders / 200 km | 1,047 / 6,345 | 6 crosswind splits, 1 physical contact, incident onset/repair/helper pickup, 200 non-neutral equipment adjustments, 694 wet-cobble slices, 3 weather regimes, all riders classified | 40,644.1 ms | 447,008.8 ms | 42,344.3 ms | 219,095,283 B | 944 MiB |

Both full stages passed the independent receipt audit and deterministic replay. The 150 km workload duplication projection is 5,353,530,374 bytes; the 200 km projection is 12,159,818,622 bytes. The 200 km provisional target of generation + independent audit/replay within **120 seconds is not met** (487.7 seconds combined). Its sampled RSS target of **under 2 GiB passes**. Reported audit time includes its mandatory replay; separate replay is one additional run, not part of that acceptance call. Every measured phase records one physical simulation and one full-scale runner. Generation: 5 canonical traversals / 1 BK6 receipt hash; audit: 8 canonical traversals / 2 BK6 receipt-hash operations; separate replay: 1 simulation / runner / 5 canonical traversals. No nested second full simulation occurs inside audit.

### Final verification

- BK6 focused admission/topology and compact-reference acceptance: **2/2 implemented groups pass**; 48-rider cap fixture forms 8 groups with 7 splits and audits under deterministic replay. This adds no owner-verified native groups. No multi-contact tick is demonstrated; sequential/chained same-tick contact remains unsupported and fail-closed.
- Existing offline regression matrix: **37/37 PASS**. Separate BK4 incident/equipment, BK5 accounting and legacy AH/BH tour suites: **4/4 each PASS**. Hash tests: **109/109 legacy FNV cases and 114 streaming equivalence cases PASS**.
- `npm.cmd run build`: **exit 0**; translation check covered 8 languages, 2 strict namespaces and 8 Premium source files. Existing stale Browserslist database notice is informational.
- CRLF-aware `git -c core.whitespace=cr-at-eol diff --check`: **exit 0**.
- Full TypeScript 5.9.3 exact-base/review comparison used the exact `origin/main` worktree, same `tsconfig.json`, compiler, dependency tree and 8 GiB heap: base **exit 1 / 2,488 diagnostics / 4,800 lines**; review **exit 1 / 2,485 diagnostics / 4,797 lines**. There are 9 line-level differences and 3 normalized message multiset differences: the review removed three inherited BigInt-target diagnostics; one existing TeamState error shifted a source line; two inherited union diagnostics differ only in truncated checkout-path variants. No new diagnostic was introduced by this work. TypeScript remains non-clean and this is not exact output parity.

### Remaining BK6 limits

The required individual full-distance stage matrix (100/100, 150/150 and 200/200) now passes locally. The 200-rider provisional runtime target fails, as reported above. Same-tick multiple contact/chained trajectory recomputation remains incomplete. The 3,000+ km 21-stage BK6 Grand Tour, reduced-field BK6 multistage continuation and full tour fatigue/resource/equipment/GC evidence were not run in this assignment. Keep the BK6 package incomplete and the owner baseline/checklist unchanged. No production service, hosted database, deployment, merge or remote push was used.

### Windows CMD reproduction

Run from the BK6 worktree. The shared `node_modules` directory is one level above it.

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=./.bk6-test-build/bk6.mjs
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only --profile-10km
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only --full-distance-100
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only --full-distance-150
node --max-old-space-size=8192 .bk6-test-build\bk6.mjs --offline-only --full-distance-200
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCanonicalHashFastPathAcceptance.ts --bundle --platform=node --format=cjs --outfile=.bk6-test-build\hash.cjs
node .bk6-test-build\hash.cjs --offline-only
npm.cmd run build
node .bk6-test-build\compare-ts.mjs
git -c core.whitespace=cr-at-eol diff --check
```

## BK6-B contact verification step 1 — controlled disjoint-contact component (2026-12-08)

Branch: `review/043bk6-full-scale-physics-stress`; base/head before this focused change: `3563cbe2f95d1afa3fb911e85a9b0f53e0f89607`. This acceptance component uses four controlled opening groups arranged as two spatially separated pursuit pairs. It invokes the existing BK6 `bk2Movement`, `bk2Work`, and piecewise physical contact solver. It emits no race receipt and does not change complete-race semantics.

Observed contacts in a 30-second tick: pair A at **3.7037037037 s / 1.0268930041 km**, pair B at **7.4074074074 s / 4.0537860082 km**. Both pairs merged with four riders, then completed recomputed remaining movement. Independent component audit reconstructed the trajectory intersections, membership, complete 30-second per-rider movement coverage, uncapped workload and terminal reserves. Rejected controls: omitted contact, duplicate contact, and reversed chronological ordering.

Verification: focused native BK6 acceptance bundle compiled with the existing local esbuild binary; `node .bk6-test-build\bk6-disjoint.mjs --offline-only` exited **0**. Existing short controls passed: BK6 admission, compact V2 receipt/reference adversarial checks, the 24-rider natural split/contact fixture, and the 48-rider eight-group cap/audit. This run does **not** establish two contacts in a complete naturally formed race. Sequential/chained contacts, full-distance reruns, build, regression matrix, and TypeScript comparison were intentionally not run under this narrowly scoped assignment.

Windows CMD reproduction from the isolated BK6 worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-disjoint.mjs
node .bk6-test-build\bk6-disjoint.mjs --offline-only
```

This component result is local review evidence only. The owner-verified baseline remains **330/330** and the formal checklist remains **49/60**. Same-tick contacts in a complete naturally formed race remain an acceptance gap.

## BK6-B contact verification step 2A — shared disjoint-contact foundation (2026-12-08)

Continued from `ec176d527e13a041effbff0b6b7049ab0761d168`. The BK6 race runner and controlled opening-state component now call the same internal contact candidate detector (pursuit direction, piecewise physical intersection, finish exclusion, stable chronological ordering) and disjoint pair processor (per-group prefix, workload, merged state, remainder movement, exposure and one tick-terminal reserve cap). Incident phase changes and receipt-row assembly remain runner-owned. The independent component auditor reconstructs candidates and outputs separately and does not invoke the shared scheduler or processor.

The original controlled contacts remain **3.703704 s / 1.026893 km** and **7.407407 s / 4.053786 km**. Prefix duration now uses the actual follower or target path for each rider. An exact 30-second tick-boundary control accepted both disjoint contacts and deferred merged movement until the next tick. A finish-boundary control confirmed that contact at rider finish remains excluded. Independent negative controls rejected forged membership, contact time, energy and movement duration, plus omitted, duplicated and incorrectly ordered contacts.

Only the focused BK6 bundle and short offline controls were run: esbuild succeeded; `node .bk6-test-build\bk6-shared.mjs --offline-only` exited **0**. The suite retained the existing short BK6 natural split/contact control and the 48-rider group-cap audit. No full-distance, Grand Tour, broad regression matrix, or build/TypeScript work was run. The naturally formed full-race two-contact requirement and chained contacts remain open. Owner acceptance remains **330/330**; checklist remains **49/60**.

Windows CMD reproduction from the isolated BK6 worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-shared.mjs
node .bk6-test-build\bk6-shared.mjs --offline-only
```

## BK6-B contact verification step 2B — sequential contact execution foundation (2026-12-08)

Continued on `review/043bk6-full-scale-physics-stress` from owner-tested commit `000a6cf344d26ee5a4320a2b88f1b2ac06fbe02c`. Extracted one chronological scheduler used by the full race runner and controlled components. Each iteration selects the earliest contact from current trajectories, finalizes both source prefixes, creates the merged contact state, aliases consumed pursuit targets, and calculates a provisional remainder trajectory. A later contact recomputes movement from the merged group. Provisional suffix workload/state is not accumulated; only contact prefixes and the final surviving suffix contribute to component energy and duration. Production suffix accounting now runs in a separate finalizer after scheduling. Simultaneous connected contacts fail closed. The complete-race runner also rejects a same-tick contact that reuses a merged participant because the independent receipt auditors still reject that topology; those auditors and their protections were not weakened.

Controlled opening-state fixture: group A physically caught B at **3.5087719298 s / 1.0249512671 km**. The recomputed merged group then physically caught C at **3.5789473684 s / 1.0255502924 km**. The first event is classified as incidental physical contact because B already targeted C; after merge the target alias resolves to C, and the second event is an eligible pursuit rejoin under the existing wind rule. All eight riders appear once in the final merged membership. The suffix begins at the second contact; each rider's finalized movement totals exactly 30 seconds; final distance equals the recomputed suffix distance; and each reported energy is the original tick reserve less the sum of finalized workload intervals, with one terminal floor. This is a controlled component demonstration, not a naturally formed complete-race acceptance fixture and not a receipt accepted by the full-race auditors.

Verification scope was limited as requested. The focused offline bundle compiled with local esbuild and exited **0**. It passed BK6 admission controls, the preserved two-pair disjoint component and its independent negative controls, the new sequential component assertions, compact V2 adversarial checks, the 24-rider natural split/contact short race, and the 48-rider/eight-group independent audit. Final observed short-control timings: 24-rider generation 84.9 ms; 48-rider generation 236.9 ms and audit/replay 1225.2 ms; sampled RSS was 298 MiB (non-benchmark single-run measurements; timings and RSS vary). No full-distance, Grand Tour, broad regression matrix, app build or TypeScript comparison was run.

Windows CMD reproduction from the isolated BK6 worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2b.mjs
node .bk6-test-build\bk6-step2b.mjs --offline-only
```

Owner acceptance remains **330/330** and the formal checklist remains **49/60**. Step 2B provides the shared execution foundation only. Independent chained-contact receipt auditing and complete naturally formed same-tick multi-contact races remain open for later steps.

## BK6-B contact verification step 2C – independent chronological chained-contact audit (2026-12-08)

**Scope.** Continued from task-start commit `97d199c638145fe961a5ac4071916dcd8050cebe` on `review/043bk6-full-scale-physics-stress`. Added an internal acceptance auditor for controlled BK3 chained-contact evidence. The auditor independently reconstructs candidate intersections and event order with its own chronology loop; it does not call `scheduleChronologicalContactPairs`, `detectDisjointContactCandidates`, or `executeDisjointContactPair`. It uses the existing physical movement/contact and canonical energy primitives, and independently calculates event membership/aliases, path intervals, rider workload and energy.

**Controlled chain.** The accepted synthetic A→B then merged-AB→C fixture reported first contact **3.5087719298 seconds / 1.0249512671 km**, then **3.5789473684 seconds / 1.0255502924 km**. The second trajectory starts from the first merged state. All eight riders finish the 30-second tick in one membership; each rider has exactly 30 seconds of finalized movement, and workload is charged once from that rider’s original tick reserve. A second alias fixture confirms an unaffected pursuit edge to a consumed opening group resolves to the new merged identifier, and the next contact references that current identifier.

**Independent/adversarial coverage.** The auditor reconstructs opening roster and directed targets, physically recomputes the earliest contact, resolves aliases after consumed-group transitions, checks exact contact metadata and merged membership, validates recomputed remaining slices, recalculates workload per slice with the canonical factor order, checks chronological interval adjacency and full tick/finish duration, and reconciles each rider’s uncapped cost and terminal reserve. Focused negative controls reject omitted or reversed second contact, incorrect merged membership, stale group/contact target IDs, forged contact position, tampered remaining trajectory, duplicated movement interval/workload, a shortened tick, changed workload and false terminal reserve. Simultaneous connected ambiguous contacts remain rejected; disjoint-contact and finish/tick-boundary tests remain in the focused suite.

**Focused verification.** Offline esbuild bundle compilation succeeded. `node .bk6-test-build\bk6-step2c-current.mjs --offline-only` exited **0**. It passed BK6 admission and roster controls (2, 8, 23 and 24 riders), controlled disjoint-contact tests, the sequential scheduler and independent audit including alias tests, compact V2 adversarial checks, the 24-rider short natural split/contact control and the 48-rider/eight-group independent cap control. The last run measured the 48-rider/111-tick control at 985.1 ms generation and 2717.2 ms audit/replay, sampled peak RSS 263 MiB; these are variable short-control observations, not full-distance benchmarks.

**Legacy receipt parity.** Generated the same synthetic BK2 pursuit/contact race, BK3 baseline race and BK4 incident/contact race from task-start `97d199c638145fe961a5ac4071916dcd8050cebe` and the review tree. Canonical receipt hashes match exactly: BK2 `46cb82be69d27675`, BK3 `759b80c5036471bb`, BK4 `dc5d5ca75cb9ea15`. BK2 and BK4 are eventful fixtures; the BK3 comparison is its existing deterministic fixture. A separate older pre-scheduler commit is not used as the parity baseline.

**Full-race integration review and limitation.** No chained receipt was enabled. The full race scheduler call remains `allowSequential:false` (runner near line 980). BK2 `auditCombinedGroupPursuitCore` requires both contact source IDs to exist in tick-opening `activeState` and each source to be consumed only once (`contactSources`, around lines 1798–1807); a second event whose source is the just-created merged group cannot pass. It also requires a single row per group ID in the tick (`rowByGroup`, around lines 1601–1602), while chained-contact receipts need a time-ordered sequence of prefixes and a final suffix for the merged identity. BK3 `auditCombinedCrosswindChronology` reconstructs exposure/split state from tick-opening groups and treats contact source groups as consumed, so it does not reconstruct exposure/cooldown and dropped cohorts through a newly merged group entering a later event (around lines 1923 and 2023–2040). Deterministic replay alone is not sufficient to replace these independent audit guarantees. The BK4 path composes these BK2/BK3 checks; incident-related chained contacts therefore remain fail-closed. Step 2C closes only the independent controlled-component audit foundation, not complete-race integration or natural-race acceptance.

**Scope exclusions.** No full-race chained receipt, naturally formed chained-race search, full-distance benchmark, performance optimization, Grand Tour work, build, TypeScript comparison or broad regression matrix was attempted. Owner acceptance remains **330/330**; the formal master checklist remains **49/60**.

**Windows CMD reproduction (focused local evidence).**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2c-current.mjs
node .bk6-test-build\bk6-step2c-current.mjs --offline-only
git diff --check
```

## BK6-B contact verification Step 2D – absolute-time audit correction and integration review (2026-12-08)

**Verified improvement.** Corrected the controlled independent sequential auditor’s time model: path offsets remain tick-relative, while weather lookup and emitted `evaluatedAtSecond` values use `tickSecond + offset`. Its opening eligibility evaluation now uses offset zero. This removes the prior error where nonzero ticks looked up weather at local offsets (and treated the absolute tick opening as a path offset).

**Nonzero-time fixture.** A controlled BK3 chain starts at race second 120 and crosses a synthetic weather transition at 122 seconds (wind shifts from calm to 18 km/h crosswind). It physically contacts at **123.5155920942 s** and **123.5860847498 s**. The independent audit accepts the chain, verifies absolute timestamps, checks the second merged-group eligibility at the first contact time (18 km/h crosswind, 15 km/h threshold, ineligible), verifies the changed source weather snapshot in recomputed movement, and rejects slices crossing the weather boundary. The original 0-second controlled chain and alias transition controls still pass.

**Final focused verification.** The offline esbuild bundle compiled; `node .bk6-test-build\bk6-step2d-final.mjs --offline-only` exited **0**. It passed BK6 admission, disjoint and sequential controlled components, nonzero-time/weather boundary audit, alias reconstruction, compact V2 adversarial checks, the 24-rider short natural split/contact control and the 48-rider/eight-group audited control. The final run measured the 48-rider/111-tick control at 4396.8 ms generation, 13712.1 ms audit/replay, and 272 MiB sampled RSS; these are variable short-control measurements, not performance benchmarks. `git diff --check` passed. The first exploratory assertions had assumed unchanged contact offsets under a wind change and incorrectly looked for the source weather ID in the combined-snapshot field; those assertions were corrected to validate the actual absolute timestamps and source snapshot field. No full-distance, broad regression, application build or TypeScript comparison was run.

**Required pre-refactor hash comparison (same synthetic fixtures run at `3563cbe2f95d1afa3fb911e85a9b0f53e0f89607` and the corrected review tree).** All required hashes match exactly: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. The first divergence before correction was the BK2 contact position: historical `2.8179567238616428` km versus `2.817956723861643` km at the same `380.24577643659666` s contact time. Restoring the historical absolute-time-to-relative-offset operation order in `bk2PathAt` eliminated the one-ULP difference and restored the downstream BK2 and BK4 receipt hashes. No rounding, reference receipt edits or assertion weakening was used.

**Full-race sequential integration is not enabled.** The race runner now shares the chronological receipt-row constructor for its currently admitted disjoint-contact mode. The controlled BK3 component also uses it to emit source prefixes and only final surviving suffixes, omitting superseded provisional suffixes and recording lifecycle times. However the full BK2/BK3 auditors still do not accept or independently reconstruct the chained row ledger: BK2 indexes one group row per ID and expects opening-state contact sources; BK3 reconstructs exposure, formation, cooldown and splits from tick-opening groups. `allowSequential:false` remains in the full race runner; deterministic replay is not a substitute for those audits, and BK4 sequential incidents remain fail-closed. Ambiguous connected simultaneous contacts also remain refused.

### BK6-B Step 2D legacy contact arithmetic correction (2026-12-08)

The legacy contact coordinate now follows the exact historical arithmetic for contacts between opening trajectories: `bk2PathAt` receives absolute race time and converts it back to a relative movement offset before interpolation. Sequential contacts with nonzero per-group offsets retain their existing relative-offset path. This restores the one-ULP contact coordinate difference without rounding or changing fixtures.

The exact pre-contact baseline `3563cbe2f95d1afa3fb911e85a9b0f53e0f89607` and corrected review tree produced identical hashes on the same fixtures: BK2 `72635c295073dc23` (contact 380.24577643659666 s / 2.8179567238616428 km), BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. The first pre-fix divergent field was BK2 contact `atKm` (`2.817956723861643` km in the review tree); no first divergent receipt field remains after correction.

**Focused verification:** `node .bk6-test-build\bk6-legacy-contact.mjs --offline-only` exited 0. It passed BK6 admission, disjoint contacts, nonzero-time/weather sequential component, independent chronology adversarial checks, compact workload-reference checks, natural topology and the audited eight-group cap. The three hash harnesses also exited 0 with the values above. `git diff --check` passed before commit. The temporary baseline worktree and hash harness source files were removed. A final fresh esbuild invocation from the nested review worktree was blocked by its ancestor-directory access boundary; the current-source offline bundle built earlier in this task was executed successfully. Full-race sequential contacts remain fail-closed; no full-distance, broad regression, application build or TypeScript comparison was run.

**Windows CMD reproduction.**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2d-current.mjs
node .bk6-test-build\bk6-step2d-current.mjs --offline-only
git diff --check
```

Owner acceptance remains **330/330**; formal checklist remains **49/60**. No full-race chained receipt was accepted.

## BK6-B Step 2D.1 â€“ chronological contact receipt construction (2026-12-08)

Added `constructChronologicalContactReceiptRows`, shared by the full race runner and controlled sequential component. It emits each consumed group's finalized prefix from its actual creation time through consumption, and emits suffix movement only for merge identities that remain in the scheduler's final paths. Provisional merged suffixes used to search for later contacts are never copied. The builder retains compact V2 workload references, movement slices and BK3 pursuit/exposure witnesses; chained component rows also carry the original tick opening reserve, cumulative uncapped cost and actual terminal reserve on each rider's last row. Lifecycle evidence records creation, consumption, end/finish and final-topology membership. The runner still calls the scheduler with `allowSequential:false`.

The independent controlled auditor separately reconstructs each expected chronological row and lifecycle from its own contact solve and workload arithmetic. It checks row membership/timing, compact slice references, per-segment energy continuity, one tick-terminal reserve, no superseded suffix, final topology and full per-rider interval coverage. Tests reject a provisional duplicate suffix, a forged creation time, missing intermediate movement and a mutually adjusted but incorrect cumulative workload/reserve. The alias fixture is included.

**Verification:** rebuilt and ran `tests/uraniusCombinedFullScalePhysicsAcceptance.ts` with `--offline-only`; exit **0**. Disjoint exact tick-boundary contacts, chained contacts at 3.5087719298 s / 1.0249512671 km and 3.5789473684 s / 1.0255502924 km, the nonzero-time weather transition and independent adversarial controls passed. Exact synthetic legacy fixture hash comparison against the pre-contact baseline: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`; all equal the approved values. Full-distance tests, broad regression matrix, app build, TypeScript comparison and full-race sequential receipt acceptance were not run.

**Windows CMD reproduction.**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2d1.mjs
node .bk6-test-build\bk6-step2d1.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd .bk6-test-build\legacy-hashes-current.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\current-legacy-hashes.mjs
node .bk6-test-build\current-legacy-hashes.mjs
git diff --check
```

The prior Step 2D.1 checkpoint kept the hash harness and fixtures as local untracked artifacts under `.bk6-test-build`. Step 2D.2A adds the sanitized synthetic fixtures and executable hash harness under `tests/fixtures/bk6-legacy/` and `tests/`. They are acceptance-test inputs, not application data. Owner acceptance remains **330/330** and formal checklist remains **49/60**.

### BK6-B Step 2D.2A - full-race chronological state integration (2026-12-08)

The full race runner now commits contact state from scheduler-surviving paths only. Processed merge rows are retained as chronological receipt history, while consumed intermediate identities are excluded from next-tick topology. The shared finalization step applies terminal rider energy from finalized contact prefixes plus the surviving suffix only; it carries exposure and finish timestamps from that finalized movement and reconciles every active rider's tick workload against opening energy before advancing state. Unaffected opening groups remain handled by their original finalized movement path, and valid tick-end splits remain represented by their split child groups.

The controlled sequential component now uses the same state-finalization step and returns the declared chronological receipt rows and lifecycle fields. Tests verify intermediate merge creation/consumption, survivor-only topology, roster uniqueness, once-only reserves and adversarial duplicate-membership/terminal-energy rejection. Full-race sequential contacts remain disabled pending the independent full-race BK2/BK3 audit. Focused offline BK6 acceptance passed, including natural topology controls. Committed synthetic legacy fixtures reproduce exact hashes: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. See `tests/uraniusBK6LegacyReceiptHashAcceptance.ts` and `tests/fixtures/bk6-legacy/`.

**Step 2D.2A reproduction (Windows CMD, repository root):**

```cmd
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2d2a.mjs
node .bk6-test-build\bk6-step2d2a.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes.mjs
node .bk6-test-build\legacy-hashes.mjs
git diff --check
```
## BK6-B Step 2D.2B - BK2 independent chronological race audit (2026-12-08)

Implemented the receipt-only `auditBK2ChronologicalContactRows` transition auditor. It reconstructs active identities from frozen tick-opening groups and chronological rows, independently solves each physical intersection, follows target aliases, records creation/consumption, rejects a reused consumed identity, and checks local and cumulative energy. It is called by the full `auditCombinedGroupPursuitCore` and by the controlled BK6 sequential component auditor. The component and alias fixtures therefore exercise the same independent BK2 audit with their actual chronological receipt rows, without calling the production scheduler from the audit.

The full runner still uses `allowSequential:false`. BK3 crosswind/exposure chronology integration remains the required next gate before full-race sequential contacts can be enabled; BK4 chained incidents remain excluded. Focused offline BK6 acceptance passed, including sequential and alias receipts, omission/order/stale-identity/membership/workload/reserve attacks, full short-race audit controls and disjoint/nonzero-time weather tests. The committed legacy harness passed 3/3 with exact hashes: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Whitespace check passed. No full-distance, broad regression, deployment or hosted test was run.

Windows CMD reproduction from the isolated worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2d2b.mjs
node .bk6-test-build\bk6-step2d2b.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes.mjs
node .bk6-test-build\legacy-hashes.mjs
git diff --check
```

## BK6-B Step 2D.2C - independent BK3 crosswind chronology (2026-12-08)

Added the receipt-only `auditBK3ChronologicalExposureRows` reconstruction and wired it into the full BK3 crosswind chronology audit and the existing controlled sequential-component audit. It follows each rider's crosswind recovery/exposure and cobble exposure across source prefixes, merge creation and any later contact; rejects consumed identities; checks absolute weather intervals; and independently derives contact eligibility at the group's actual creation time. For opening groups, eligibility retains the originally evaluated target while the contact target must resolve through current aliases. For intermediate merged rows, creation-time eligibility is recomputed from the then-current target, position and weather. It verifies formation slot wind, complete per-rider shelter factors, and zero cooldown/no split transition on merge rows. The auditor does not call the production scheduler.

Controlled sequential, alias and nonzero-time weather fixtures pass this BK3 audit. A mixed-surface sequential fixture crosses severe cobbles after the chain. Adversarial component receipts are rejected for forged exposure, shelter, stale eligibility, cooldown, absolute weather time, split state and consumed-group lifecycle. Existing BK2 chronology adversaries and the short natural-topology/eight-group controls also pass.

**Verification:** focused `uraniusCombinedFullScalePhysicsAcceptance.ts --offline-only` exited 0. Directly affected `uraniusCombinedCrosswindEchelonAcceptance.ts --offline-only` exited 0 (**4/4** groups). Legacy hash harness exited 0, 3/3 exact values: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Focused control reports 330/330 owner-verified acceptance unchanged; formal checklist remains 49/60. No full-distance, full regression matrix, app build, hosted tests, or full-race chained receipt was attempted.

**Remaining full-race audit gate:** `runCombinedGroupPursuitCore` still passes `allowSequential:false`. An outer BK2 contact check in `auditCombinedGroupPursuitCore` continues to solve contact offsets relative to the tick opening, although a later merged source row starts at its creation time; the independent BK2 chronology helper separately handles this correctly, but the outer check must be adapted before full-race chains can pass. BK3 same-tick split processing remains limited to tick-opening groups; merged-row split transitions are explicitly rejected. Mandatory full-race deterministic replay for a chained receipt has therefore not been demonstrated. BK4 incident-related chains remain fail-closed.

**Windows CMD reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2d3.mjs
node .bk6-test-build\bk6-step2d3.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-step2d3.mjs
node .bk6-test-build\bk3-step2d3.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-step2d3.mjs
node .bk6-test-build\legacy-step2d3.mjs
git diff --check
```

## BK6-B Step 2D.4 — full-race chained contact attempt (2026-12-08; incomplete)

The production scheduler remains fail-closed for chained contacts. The receipt auditors and deterministic replay were not bypassed. A bounded set of 20 deliberately constructed short-route variants (24 riders, fixed 30-second world ticks, 6 km) was tested through the actual BK6 runner. Nine variants passed evidence validation; none formed a physical contact, so none could produce a chained receipt. Eleven variants were rejected by evidence validation during fixture setup. The existing valid 6 km race remains single-contact: three natural splits and one contact at `288.45332321957073` seconds / `2.143899210124686 km`; the required chain was not observed.

The focused BK4 suite exposed two audit compatibility defects on its real helper-pickup/rejoin race. First, the BK3 merged-row validation treated an incident helper-pickup merge's inherited parent target as null. The independent audit now uses the controlled incident parent's identity for that transition. Second, BK2 geometry differed from the physical helper-pickup contact by a floating residual of `-5.551115123125783e-17 km` at the recorded endpoint (`180.46391752577318 s`, `0.38536315994140624 km`); opening gap was `-0.00334830468749997 km`. Both independent contact auditors now permit only an endpoint residual within `1e-12 km`, with the event time at that exact endpoint and both positions rechecked. Interior near misses remain rejected.

**Verification:** BK6 focused offline controls exited 0; BK3 **4/4**; BK4 **4/4**, including natural helper pickup, parent rejoin, and the depleted no-catch case; legacy hash harness **3/3** with exact values BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. No full-race chained receipt was constructed, independently audited, or replayed. Full-distance benchmarks and broader regressions were not run.

**Blocker:** the runner still passes `allowSequential:false` at `combinedSurfacePhysicalStage.ts:1068`. If a contact candidate uses a merge-created group, the scheduler refuses it at `combinedSurfacePhysicalStage.ts:887` with `overlapping connected contacts require sequential independent audit support and remain fail-closed`. Since the bounded fixture attempts did not produce such a candidate, the actual full-race chained BK2/BK3 audit-and-replay path remains unverified. Keep sequential contacts disabled. Owner acceptance remains 330/330; formal checklist remains 49/60.

## BK6-B Step 2D.3 — outer BK2/BK3 chronological integration (2026-12-08)

The outer BK2 receipt audit now checks contacts across the actual overlap of each source row's absolute `[fromSecond,toSecond]` interval. Its independent piecewise intersection solver uses absolute slice weather boundaries, resolves pursuit aliases created by earlier contacts, validates exact memberships and merge identities, and checks the in-tick merged suffix or tick-boundary next-tick continuation. It no longer derives a merged follower's horizon from the original tick opening. The final-tick boundary case accepts a boundary merge without requiring a nonexistent next tick.

The BK3 merged-row audit now checks a later-participating intermediate merge's independently reconstructed eligibility at its creation time; historical one-contact merges continue to require null eligibility. A targeted tamper test rejects clearing an intermediate row's creation eligibility. BK3 state reconstruction removes both contact inputs before adding the new merge, preventing a consumed intermediate identity from surviving into the reconstructed next-tick topology. The existing runner policy only evaluates splits on tick-opening groups; merged rows are required to have no same-tick split witness, and are eligible for a new split decision on the following tick. This preserves current policy without adding split mechanics.

**Verification:** focused BK6 offline acceptance exited 0, including sequential and alias components, nonzero-time weather changes, creation-time merged eligibility and consumed topology controls. BK3 offline acceptance exited 0 (**4/4** groups), including the natural single-contact rejoin fixture. Committed legacy hash harness exited 0 (**3/3**): BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Pre-commit and committed-tree whitespace checks passed. No full-distance test was run.

**Full-race chain gate remains closed:** the actual BK6 runner still passes `allowSequential:false`, so it refuses a connected same-tick contact chain before receipt construction. The BK3 natural-race acceptance exercised one physical contact, not a chain. A complete chained BK6 BK3 race receipt with independent audit and mandatory deterministic replay was therefore not demonstrated, and sequential contacts remain disabled. BK4 incident-related chains remain fail-closed. Owner acceptance remains 330/330 and formal checklist remains 49/60.

**Step 2D.4 reproduction (Windows CMD):**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2d4.mjs
node .bk6-test-build\bk6-step2d4.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-step2d4.mjs
node .bk6-test-build\bk3-step2d4.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-step2d4.mjs
node .bk6-test-build\bk4-step2d4.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-step2d4.mjs
node .bk6-test-build\legacy-step2d4.mjs
git show --check --oneline HEAD
```

## BK6 final acceptance preparation (2026-12-11)

Recorded the owner-native benchmarks and verified the retained Grand Tour evidence. No default-mode full-distance race or Grand Tour was rerun.

### Owner-native full-distance evidence

| Fixture | Generation | Independent audit + mandatory replay | Standalone replay | Peak sampled RSS | Receipt bytes | Physical result |
|---|---:|---:|---:|---:|---:|---|
| 100 riders / 100 km | 4,214.4 ms | 27,609.8 ms | 4,777.1 ms | 403 MiB | 59,213,740 | 522 ticks, 3,159 slices, 7 crosswind splits, exit 0 |
| 150 riders / 150 km (run 1) | 7,170.6 ms | 47,994.6 ms | 4,945.9 ms | 698 MiB | 125,148,274 | 781 ticks, 4,713 slices, 6 splits, 1 contact; incident, repair and helper pickup; exit 0 |
| 150 riders / 150 km (run 2) | 6,477.5 ms | 75,189.4 ms | 8,499.4 ms | 698 MiB | 125,148,274 | Same deterministic physical counters and incident lifecycle; exit 0 |
| 200 riders / 200 km | 11,451.1 ms | 99,539.3 ms | 9,599.5 ms | 954 MiB | 219,095,283 | 1,047 ticks, 6,345 slices, 6 splits, 1 contact; incident, repair and helper pickup; exit 0 |

The 200-rider combined time was **110,990.4 ms**, below the provisional 120,000 ms target; sampled RSS was below 2,048 MiB. Both provisional individual-stage targets passed.

### Retained 21-stage Grand Tour evidence

Inspected `.bk6-test-build/bk6-c3a-grand-tour-1796977652348` without regenerating the tour. The manifest, successful audit marker, all 21 stored stage reports and their canonical report hashes match. The reports are in stage order; each stage receipt hash and next-stage `priorSha256` link reconciles, and the final logical tour digest matches the marker.

- 21 stages / 3,360 km; 100 initial riders, 75 final GC riders and 25 actual OTL exclusions.
- 73 separations, zero contacts; all 21 independent accounting audits and mandatory physical replays passed in both owner runs.
- Deterministic logical tour SHA-256: `ef2370b72841bec400ee18d88e09258590de1c6daa2efd45a679c7b174954368`.
- Packet SHA-256: `7965fc3d7ee2064df71887c3ead04cd30d387609f98acbe524894d0d9beaa747`.
- Marker: `043BK6_C3A_GRAND_TOUR_AUDIT_COMPLETE_V1`, 21 stages, both audit/replay flags true; completion recorded 2026-12-11 08:42:18.695 UTC.
- 1,597,832,198 logical receipt bytes; 1,597,815,975 stored stage-report bytes. All 21 manifest byte lengths and canonical report hashes match.
- Owner-native second run: generation 140,905.5 ms, independent audit + mandatory replay 702,851.6 ms, streaming digest 42,537.1 ms, wrapper 886.8 seconds, sampled peak RSS 1,584.2 MiB; Node and wrapper exit 0. Both provisional tour targets passed.

### Sequential selector full-distance coverage

Added `--full-distance-100-sequential`, accepted only together with `--full-distance-100`. This executes the ordinary validated 100-rider mass-start packet with the explicit frozen BK6/BK3 selector and the normal receipt schema, independent audit, mandatory replay and standalone replay. The full-distance run completed 100/100 classifications, 522 ticks, 3,159 slices, 7 crosswind splits and zero contacts; generation 9,470.7 ms, audit + mandatory replay 59,477.2 ms, standalone replay 9,879.2 ms, 59,213,793 receipt bytes and 454 MiB sampled RSS. No sequential contact was generated.

The paired full-distance comparison added below passed a deep equality check for every receipt field except selector-bound evidence and its dependent digests. Both default and explicit-selector receipts passed independent audit, mandatory replay and standalone replay. The 53-byte serialized difference is selector metadata and its dependent receipt hashes.

### Verification results

- Current-source 37-suite offline regression matrix: **37/37 passed**.
- Current BK6 full-scale acceptance: passed, including explicit mode gating, ordinary mass-start admission, controlled disjoint/sequential canonical races, natural-eight-group cap and adversarial audit controls.
- Current BK4 combined incident/equipment acceptance: **4/4 passed**.
- Current BK5/AH/BH multistage suite: **4/4 passed**, including its existing 21-stage compact 42 km compatibility case. BK6 reduced-field/singleton and three-stage controls passed.
- Historical receipt hashes: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`; **3/3 exact**.
- `npm.cmd run build`: exit **0**. Translation validation passed for 8 languages, 2 strict namespaces and 8 Premium source files. Existing Browserslist data-age notice remains.
- `git diff --check` and post-commit `git show --check` passed.
- Exact original-base TypeScript comparison used merge-base `da62e83cbe349b6d0416ff096958e08d2c38750f` and final review sources; TypeScript **5.9.3**, same `tsconfig.json`, dependency junction and `--max-old-space-size=8192`. Base/current counts are **2,488/2,485**. Comparing complete normalized message multisets yields **0 added, 3 removed** (all inherited TS2737 BigInt-literal diagnostics in `canonicalSerialization.ts`). The earlier **2,560** figure came from a comparison using `be572625970b6464554df99fd0c6e6a3bb34c09f`, not the original BK6 base, and is superseded. The current typecheck is not clean; 2,485 inherited diagnostics remain.

### BK6 requirements-to-evidence matrix — final preparation

| Requirement | Evidence | Status / remaining limit |
|---|---|---|
| Explicit full-scale BK3/BK4 runner for 1–200 riders; actual distances 100/150/200 km | Owner-native full-distance results above; local explicit BK3 selector run for the 100 km fixture | Verified for the listed fixtures and existing admission tests |
| Natural topology up to eight groups | 48-rider race, eight natural groups, seven splits, 111 ticks, audited | Verified; no claim that eight groups contacted |
| Multiple disjoint contacts in one tick | Canonical controlled four-group race; two disjoint contacts, 22 continuation ticks, all 8 riders classified, independent audit/replay and rehashed adversaries | Controlled canonical evidence passed; natural mass-start case remains unproven |
| Sequential chained contacts in one tick | Canonical controlled three-group race; two contacts at 3.508772 s / 1.0249512671 km and 3.578947 s / 1.0255502924 km, 23 continuation ticks, all 8 riders classified, independent audit/replay and rehashed adversaries | Controlled canonical evidence passed; natural mass-start case remains unproven |
| Selector consistency in ordinary mode | Paired default/selector 100-rider mass-start receipts; complete receipt fields equal except selector metadata and dependent digests; independent audit, mandatory replay and standalone replay passed | Verified; 53-byte selector-bound difference |
| Mixed physical events and accounting | Owner 150/200 km incident, repair, helper, contact and crosswind results; multistage OTL, recovery, resource, equipment and GC controls | Verified for reported fixtures; coefficients and policies remain experimental |
| Reduced fields and Grand Tour | BK6 24/23/23 OTL continuation, singleton 2/1/1 and 1/1/1; retained 21-stage 3,360 km two-run evidence | Verified |
| Performance and bounded memory | 200 km combined 110,990.4 ms / 954 MiB; Grand Tour 886.8 s / 1,584.2 MiB | Both provisional targets passed on reported native runs |
| Contact event bounds and ambiguous topology | Runtime/audit guards reject unsupported ambiguity; controlled canonical race reaches four contacts and rejects a rehashed fifth | Controlled saturation verified; natural mass-start saturation is not claimed |
| Historical receipt compatibility | Committed synthetic BK2/BK3/BK4 hash fixtures, exact outputs above | Verified |
| Full natural multiple-contact acceptance | No mass-start race has produced two disjoint contacts or a sequential chain within one tick | **Open; owner review required.** Keep natural disjoint/sequential acceptance unpassed. |

**Acceptance remains 330/330 owner-verified; the fixed checklist remains 49/60.** Controlled canonical same-tick disjoint and sequential contacts are verified, but natural mass-start same-tick multiple contacts are explicitly not demonstrated. BK4 sequential incident chains remain fail-closed. No scope or milestone count changed.

### Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-final.mjs
node .bk6-test-build\bk6-final.mjs --offline-only
node --max-old-space-size=4096 .bk6-test-build\bk6-final.mjs --offline-only --full-distance-100 --full-distance-100-sequential
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\multistage-final.mjs
node .bk6-test-build\multistage-final.mjs --offline-only --bk6-only
node .bk6-test-build\multistage-final.mjs --offline-only --three-stage-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-final.mjs
node .bk6-test-build\bk4-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes.mjs
node .bk6-test-build\legacy-hashes.mjs
npm.cmd run build
git diff --check
git show --check --oneline HEAD
```

For the same current-source 37-suite matrix, the following interactive CMD loop bundles and executes exactly the recorded sources (the 21-stage stress Grand Tour is not in this matrix):

```cmd
if not exist .bk6-test-build\matrix-37-current mkdir .bk6-test-build\matrix-37-current
for %F in (uraniusAutomaticPhysicalIncidentAcceptance uraniusAutomaticTerrainIncidentsAcceptance uraniusChangingCourseBearingAcceptance uraniusCobbledTerrainPhysicsAcceptance uraniusCombinedCrosswindEchelonAcceptance uraniusCombinedGroupPursuitAcceptance uraniusCombinedSurfaceTerrainWeatherAcceptance uraniusCourseWindEnergyAcceptance uraniusCourseWindGroupAcceptance uraniusCourseWindIncidentPursuitAcceptance uraniusCourseWindPhysicalRunnerAcceptance uraniusCourseWindTickAcceptance uraniusCrosswindSeparationAcceptance uraniusDirectionalWindAcceptance uraniusDynamicWeatherAcceptance uraniusEchelonFormationAcceptance uraniusExactMountainWeatherAcceptance uraniusExactPostStageWorkloadAcceptance uraniusHistoricalNaturalTerrainAcceptance uraniusMixedPhysicalWeatherTourAcceptance uraniusMixedTerrainTourAcceptance uraniusMultiRiderIncidentAcceptance uraniusMultistagePhysicalTourAcceptance uraniusNaturalTerrainSeparationAcceptance uraniusOriginalPreparationEffectsAcceptance uraniusOverlappingIncidentAcceptance uraniusPhysicalIncidentFinishAcceptance uraniusPhysicalIncidentMotionAcceptance uraniusPreparedNaturalTerrainAcceptance uraniusPreparedPhysicalWeatherAcceptance uraniusResourceEnergyAcceptance uraniusResourceMechanicalAcceptance uraniusSportingClassificationAcceptance uraniusTerrainPreparationAcceptance uraniusWeatherClothingAcceptance uraniusWeatherGrandTourAcceptance uraniusWetRoadDownhillAcceptance) do (call ..\node_modules\.bin\esbuild.cmd tests\%F.ts --bundle --platform=node --format=cjs --outfile=.bk6-test-build\matrix-37-current\%F.js && node .bk6-test-build\matrix-37-current\%F.js --offline-only || exit /b 1)
```

The TypeScript comparison command from each clean snapshot directory was:

```cmd
node --max-old-space-size=8192 C:\Users\Aleks\AppData\Roaming\npm\node_modules\typescript\bin\tsc --noEmit --pretty false --project tsconfig.json
```

The earlier task-start snapshot used `be572625970b6464554df99fd0c6e6a3bb34c09f`; that comparison is not the original BK6 base check. The final exact-base comparison used merge-base `da62e83cbe349b6d0416ff096958e08d2c38750f`, TypeScript 5.9.3, the same config/dependencies and an 8 GiB heap. It found 2,488 base vs 2,485 review diagnostics, zero added and three removed after normalizing the complete messages and embedded snapshot paths. The current typecheck remains non-clean due inherited diagnostics.

## BK6-B final contact architecture integration (2026-12-10)

At task start the isolated review branch was at `84420072896e9f38777775eb64138ea18dec4f6a`. Implemented the explicit evidence opt-in `contactScheduling: 'bk6_bk3_sequential_contacts_v1'` for offline BK6/BK3 only. The validated setting now reaches canonical generation, independent BK2 and BK3 chronological auditors, and mandatory deterministic replay. The full-scale output receipt schema is unchanged. BK4, BK1–BK5 legacy entry points, unknown mode strings and controlled acceptance envelopes in ordinary full-stage evidence remain excluded. BK4 incident-related sequential contacts remain fail-closed.

The focused ordinary-runner test used the already admitted 24-rider / 6 km validated mass-start packet. With the opt-in it produced one physical contact over 34 ticks; its complete classification passed the ordinary BK6 independent audit and mandatory replay. This verifies mode consistency and ordinary evidence admission. It did **not** produce or establish a sequential contact chain.

| Original BK6 contact requirement | Evidence and result | Scope status |
|---|---|---|
| Shared physical solver, chronological scheduler, receipt construction and next-tick finalization | Controlled canonical runner tests use the shared production functions and standard BK3 receipt; 2 disjoint and 2 sequential contacts, then 22/23 continuation ticks and 8/8 finishers. | Verified for controlled integration |
| Independent BK2/BK3 audit and mandatory deterministic replay | Controlled disjoint/sequential receipts pass independent chronology, workload/exposure checks and replay; rehashed omitted/reordered/forged contacts reject. Ordinary opted-in mass-start receipt also passes. | Verified for tested fixtures |
| Disjoint contacts in one tick | Controlled canonical test demonstrates 2 independent pair contacts and unaffected-rider continuation. | Natural mass-start version not demonstrated |
| Sequential/chained contacts in one tick | Controlled canonical test demonstrates merged-group participation in a second contact, recomputed trajectory and consumed intermediate identity. | Natural mass-start version not demonstrated |
| Ordinary BK6/BK3 opt-in and consistent generation/audit/replay admission | Exact versioned field on frozen synthetic mass-start evidence; unknown selector and BK4 use reject; ordinary schema and full classification preserved. | Verified for explicit offline BK6/BK3 mode |
| Contact time/order, aliases, membership, movement intervals, once-only workload and terminal reserve | Controlled audit adversaries; the accepted boundary suite covers equal-start separation/rejoin, immediate inversion rejection, near miss, exact tick-end contact and omitted event. | Verified within cited fixtures |
| Maximum contacts per tick, group bound, topology and unsupported simultaneous connected contacts | Runtime maximum is four contacts, maximum eight active groups; independent auditor checks chronological identities. Ambiguous connected contacts fail closed. Controlled canonical saturation reaches four and rejects a rehashed fifth. | Controlled saturation verified; natural mass-start saturation is not claimed |
| BK4 incident/helper chained contacts | No selector admitted; all BK4 runner/audit calls retain false/default policy. BK4 4/4 regression suite passes. | Fail-closed by design |

Natural same-tick mass-start disjoint and sequential contacts remain unproven and are not passed. No acceptance ledger count or checklist item changed. Owner baseline remains **330/330** and formal checklist **49/60**. No candidate search, full-distance benchmark, Grand Tour, host access, deployment, merge or official activation was performed.

Focused Windows CMD reproduction (run from the isolated review directory):

```cmd
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-final-contact-architecture.mjs
node .bk6-test-build\bk6-final-contact-architecture.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusCombinedGroupPursuitAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk2-final-contact-architecture.mjs
node .bk6-test-build\bk2-final-contact-architecture.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-final-contact-architecture.mjs
node .bk6-test-build\bk3-final-contact-architecture.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-final-contact-architecture.mjs
node .bk6-test-build\bk4-final-contact-architecture.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-final-contact-architecture.mjs
node .bk6-test-build\legacy-final-contact-architecture.mjs
git diff --check
git show --check --oneline HEAD
```

Observed results: BK6 offline controls passed, including explicit mass-start opt-in, shared controlled disjoint/sequential execution and audit, ordinary receipt schema equality, mode rejection and contact boundary safeguards; BK2 **4/4**, BK3 **4/4**, BK4 **4/4**; legacy receipt hashes exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`.

## BK6-B contact boundary hardening (2026-12-10)

At published task start `92c1a1ae4a4031df5df14b2da7d908c45d639557`, the BK6 equal-opening branch allowed a follower up to `1e-9 km` ahead of its target. Tightened that BK6-only guard to reject every strictly positive opening inversion; exact equal positions still reach the existing strict, positive-time trajectory crossing solver. The legacy guard and the public `allowSequential:false` setting are unchanged. BK4 extension paths remain outside the equal-opening exception.

Focused fixture evidence: the retained natural rejoin still starts level at 0.264160 km, is 0.835 m behind at 31 s, and physically reconnects at 32.683966 s / 0.276845 km. Its full receipt passed independent BK2/BK3 audit and mandatory deterministic replay. The existing equal-opening/no-rejoin fixture starts at 0.264160267 km, separates naturally, and finishes the 30-second tick 87.288 m apart with no contact; its receipt also passed independent audit/replay. Rehashed insertion of a contact at the equal-position opening and a sub-tolerance forged opening-position inversion were both rejected by the independent audit. A rehashed omission of the natural rejoin was rejected by the chronology audit before replay. Direct controls retained exact tick-end intersection and rejected a positive near miss.

Verification on this working tree: focused natural BK6 boundary test PASS; BK6 full-scale acceptance controls PASS; BK2 4/4; BK3 4/4; BK4 4/4; committed legacy receipt hashes PASS 3/3 exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. No full-distance race or Grand Tour was run. The natural-contact fixtures do not demonstrate a same-tick chain, so public sequential contacts remain disabled. Owner acceptance remains 330/330; formal checklist remains 49/60.

**Windows CMD reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6NaturalSequentialCandidateReview.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-contact-boundary.mjs
node .bk6-test-build\bk6-contact-boundary.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-contact-controls.mjs
node .bk6-test-build\bk6-contact-controls.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedGroupPursuitAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk2-contact-controls.mjs
node .bk6-test-build\bk2-contact-controls.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-contact-controls.mjs
node .bk6-test-build\bk3-contact-controls.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-contact-controls.mjs
node .bk6-test-build\bk4-contact-controls.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-contact-hashes.mjs
node .bk6-test-build\legacy-contact-hashes.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-B early gap-compression follow-up (2026-12-10)

Recovered task state before continuing: branch `review/043bk6-full-scale-physics-stress` at `abf977174d04c03a5a421c7fdea783ee3a7cab1c`; the uncommitted runner-gate probe was present and was reverted before verification. The existing base fixture was rerun as the required negative sequential-contact control. It retained 24/24 classified riders, the two natural cobble splits at 30 s / 0.264160 km and 60 s / 0.468576 km, and one A-to-B catch at 112.984467 s / 0.818569 km. No same-tick second contact occurred; the normal independent audit and mandatory replay passed.

Two deliberately derived candidates were executed (within the three-candidate maximum):

1. A wet, 5 m-radius downhill corner from 0.27–0.38 km, followed by a 15% climb, with the original split surface and rider cohorts. The two groups opened the 30–60 s tick together at 0.264160 km. They first separated: at 31 s the target was **0.835 m ahead**. The follower then physically recaught it at **32.683966 s / 0.276845 km**. The receipt contains one contact, 24/24 classified riders and the full independent audit plus mandatory deterministic replay passed. The downstream group topology naturally changed, with three total separations in the full race (the original split, then splits at 90 and 120 s after rejoining).
2. A wet corner at 0.55–0.60 km (25 m radius), followed immediately by a 20% climb, with the original rider roster, 30 s tick and two natural cobble splits. It retained the two splits, produced zero contacts, and passed full independent audit/replay. At 60 s, C was 0.549731 km and B/A were 0.462444 km: an 87.287 m B–C gap and zero A–B gap. At 90 s, C/B/A were 0.669589/0.624346/0.622225 km. B closed 42.044 m on C during the tick (mean relative closure 5.0453 km/h), but 45.243 m remained at tick end; A fell 2.121 m behind B (mean relative pace −0.2545 km/h). During 90–120 s, the B–C gap widened from 45.243 to 66.008 m (−2.4918 km/h relative closure), while A–B widened from 2.121 to 4.790 m (−0.3203 km/h).

The missed-intersection fix changes equal-opening handling only in the explicit BK6/BK3 full-stage path: an already-ahead follower is still skipped, while an equal start is submitted to the existing strict trajectory solver, which emits only a later negative-to-nonnegative crossing. Legacy modes and BK4 extension paths retain the previous guard. Candidate 1 demonstrates no immediate contact and a real separation/rejoin, and its normal receipt passed independent audit/replay. Public sequential chains remain disabled; BK4 incident chains remain fail-closed. The accepted physics and pursuit rules are unchanged. No third variant, full-distance benchmark or Grand Tour was run. Owner acceptance remains 330/330; formal checklist remains 49/60.

Verification exited successfully: BK6 offline controls passed (including the 100-rider/10 km audit/replay, controlled contact fixtures and natural eight-group control); BK3 passed **4/4**; BK4 passed **4/4**; historical receipt hashes passed **3/3 exact** (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). Focused contact-solver near-miss controls also passed. `git diff --check` passed; after commit, `git show --check --oneline HEAD` passed. No application build or full-distance benchmark was requested or run.

**Windows CMD reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6NaturalSequentialCandidateReview.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-early-gap-compression.mjs
node .bk6-test-build\bk6-early-gap-compression.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-offline.mjs
node .bk6-test-build\bk6-offline.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-offline.mjs
node .bk6-test-build\bk3-offline.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-offline.mjs
node .bk6-test-build\bk4-offline.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-legacy-hashes.mjs
node .bk6-test-build\bk6-legacy-hashes.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-B canonical controlled multiple-contact integration (2026-12-10)

This verifies the runner integration path from explicitly validated synthetic opening states. It is **not** a naturally occurring multi-contact full-race fixture and does not close that requirement.

The test-only acceptance entry admits only BK3 controlled starts with exact roster conservation and unique groups: four groups in two independent front-target pursuit pairs, or three groups in one A→B→C chain. Rider energy is taken from the frozen stage start; callers cannot inject energy, workload, contact events or receipt rows. It calls the same `runCombinedGroupPursuitCore` used by the full-scale runner, including canonical movement, scheduler, contact-prefix receipt construction, consumed-group removal, next-tick state, splits and finish classification. The ordinary full-stage entry passes no acceptance state, so sequential scheduling remains fail-closed. BK4 is rejected by this test entry and incident chains remain closed.

The independent test auditor binds the synthetic start into an acceptance envelope, then runs the existing independent BK2/BK3 receipt auditors and their mandatory deterministic replay from that same opening topology. Each complete receipt was also regenerated standalone and compared exactly. The changed-weather schedule begins after the contact tick to exercise subsequent-state continuation, sheltered movement, exposure accumulation, real crosswind splits and cooldowns without changing the calibrated first-tick fixtures.

| Controlled opening | First-tick physical contacts | Subsequent canonical ticks | Classified riders | Later crosswind splits / maximum cooldown timestamp |
|---|---|---:|---:|---:|
| Existing four-group disjoint fixture | 3.703704 s / 1.026893 km; 7.407407 s / 4.053786 km | 22 | 8/8 | 3 / 390 s |
| Existing three-group sequential fixture | 3.508772 s / 1.024951 km; 3.578947 s / 1.025550 km | 23 | 8/8 | 3 / 540 s |

The independent audit verified chronological memberships and aliases, removal of consumed/intermediate identities before the next tick, recomputed movement, complete rider conservation, per-rider workload and energy, post-contact crosswind exposure, echelon shelter, cooldown continuity and finish classification. Rehashed omitted contacts, reversed contact ordering and forged contact position were rejected by independent BK2/BK3 verification. The existing speculative six-variant natural-race fixture loop was removed; no new random search was run.

Focused results: the BK6 offline acceptance suite exited 0, including explicit admission/legacy isolation, both controlled canonical races, independent audit/replay, compact workload and the natural eight-group control; BK3 crosswind suite **4/4 PASS**; BK4 incident/equipment suite **4/4 PASS**; committed legacy receipt hashes **3/3 exact** (`72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`). No full-distance benchmark, Grand Tour, host, deployment or official-engine path was run. Natural full-race sequential contacts remain unverified and disabled; owner acceptance stays **330/330**, checklist **49/60**.

**Windows CMD — focused reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-canonical-contact.mjs
node .bk6-test-build\bk6-canonical-contact.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-crosswind.mjs
node .bk6-test-build\bk3-crosswind.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-incident.mjs
node .bk6-test-build\bk4-incident.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes.mjs
node .bk6-test-build\legacy-hashes.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-C.3A bounded-memory Grand Tour preparation (2026-12-09)

Implemented an explicit BK6-only `stageSink` path in `reviewCombinedAccountingTour`. With the sink enabled, each complete stage report (physical receipt, movement/chronology evidence, sporting/readiness rows, stage receipt and accounting ledger) is written by the caller and the tour retains only ordered stage identity/hash/storage references. Added `auditCombinedAccountingTourFromStageStore`, which loads one report at a time and calls the existing independent accounting and BK6 physical auditors; it does not skip any stage audit or mandatory deterministic physical replay. The ordinary in-memory path and BK1–BK5 receipt shape remain unchanged. The stage-store auditor checks the exact reference schema/order/identity and full report digest before continuing through existing authority, schedule, resource, recovery, OTL, fatigue, GC and physical audit checks.

Added `carryoverMeasureStageSequence`/`carryoverDigestStageSequence` to produce the canonical tour SHA-256 and UTF-8 byte count from a header plus one full stage report at a time. It preserves the existing `carryoverDigest` contract. Numeric-index ordering tests cover keys `1`, `2`, `10`, nested keys, leading-zero strings and the `4294967294`/`4294967295` boundary. The 400 km comparison confirmed the streamed digest **25fb7b5e425928e8a1181fe854a3fac3febe502cf39a768b2ac5290cf8db6183** and canonical size **229,628,179 bytes**, identical to the existing complete in-memory tour representation. All three stage report hashes, physical receipt hashes, classifications, final GC digest and final ledger hash matched. Stored stage reports also passed the same complete independent audit and mandatory per-stage replay. Targeted adversarial tests rejected reordered references, absent reports and altered stored content; a legacy BK5 tour is explicitly refused if passed a stage sink.

The monitored in-memory reference run measured generation **42,340.9 ms**, independent audit plus mandatory replay **366,098.8 ms**, complete-tour digest **6,362.2 ms**, serialization **2,090.1 ms**, and sampled peak RSS **1,950.2 MiB**. The bounded stage-store run measured generation **53,775.4 ms**, independent audit plus mandatory replay **372,818.6 ms**, streamed digest **25,816.8 ms**, and sampled peak RSS **1,135.7 MiB**. The streamed path reduced sampled peak RSS by **814.5 MiB (41.8%)**; its extra file writes and streamed digest increased elapsed time, and no performance improvement is claimed. In-memory heap observations after audit were 462.7 MiB; staged heap after audit was 441.8 MiB. Stage report heap samples during the bounded pass ranged up to 477 MiB. The retained local stage evidence contains three complete report files totaling **229,613,530 raw JSON bytes**, plus a small store manifest; the test does not construct a single JSON string for the whole staged tour. The separately captured in-memory reference was limited to this existing 400 km fixture.

Both runs preserved the accepted results: stage distances 100/150/150 km; actual starters 100/99/89; OTLs 1/10/5; 1,871 ticks and 9,023 slices; 13 crosswind splits; final GC 84 riders. The packet SHA-256 was `9bc8a1cf5c0af0186a95733bf1f67997e57c7da58b1b55351a296230954acd55`. Stage receipt bytes and movement counts matched the pinned C2 acceptance values exactly. Timings are local controlled-run observations; the independent audit time includes its required replay.

Replaced `Start-Process` monitoring with `System.Diagnostics.Process` launched directly against the resolved NVM versioned Node executable. Standard output/error are drained asynchronously, exit code is read from the actual child, working-set samples refresh the child process, and timeout/RSS stops kill and reap that exact Node process. The wrapper self-test passed a deliberate exit code 23, a 2-second bounded hung process termination, and a 64 MiB allocation with a 112.2 MiB sampled RSS. Both 400 km runs exited 0 under the 15-minute/4-GiB guard; the separate 21-stage future command is guarded at 45 minutes/4 GiB.

Prepared and validated—but **did not execute**—the deterministic full Grand Tour packet: 21 synthetic stages, 100 starting riders, distances `140/160/180` km repeated seven times (3,360 km), rest days 2026-02-08 and 2026-02-16, stage-one controlled incident/equipment evidence, BK3 physical stages thereafter, dynamic weather, crosswind/echelon policies, severe/moderate cobbles, equipment assignments/wear inputs, limited team supplies, and dated recovery inputs. No sporting results, OTLs or eliminations are claimed for this unexecuted packet.

**Acceptance results:** `--offline-only --bk6-only` passed, including reduced-field/singleton continuation, independent stage-store verification and stored-evidence adversarial rejection. `--offline-only --three-stage-only` passed with the legacy BK5 path; `--offline-only --audit-only` passed the BK5 audit controls **4/4**; `--offline-only --otl-floor-only` passed. Legacy receipt hashes passed **3/3**: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Numeric-key streaming SHA/byte-equivalence assertions passed in the full 400 km baseline and bounded runs. The wrapper's preparation and self-tests passed. `git diff --check` passed. No 21-stage Grand Tour, deployment, hosted database, merge or official-engine execution occurred. Owner acceptance remains **330/330**; formal checklist remains **49/60**.

**Reproduction (Windows CMD):**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\multistage-c3a.mjs
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes-c3a.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scriptsun-uranius-bk6-c2-stress.ps1 -MonitorSelfTest
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scriptsun-uranius-bk6-c2-stress.ps1 -Baseline
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scriptsun-uranius-bk6-c2-stress.ps1
node .bk6-test-build\multistage-c3a.mjs --offline-only --bk6-only
node .bk6-test-build\multistage-c3a.mjs --offline-only --three-stage-only
node .bk6-test-build\multistage-c3a.mjs --offline-only --otl-floor-only
node .bk6-test-build\legacy-hashes-c3a.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scriptsun-uranius-bk6-c2-stress.ps1 -PrepareGrandTour
```

After the owner elects to perform the separately authorized full Grand Tour benchmark, use `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scriptsun-uranius-bk6-c2-stress.ps1 -GrandTour`. **That command was not run for this assignment.**

## BK6-C.3A targeted storage and completion-reporting correction (2026-12-09)

`runBK6C3AStressPath` now creates its unique destination before invoking the stage generator, so both bounded equivalence and the later Grand Tour path can write their first stage report without a caller-created directory. The explicit `--grand-tour-stress` branch now checks the pinned synthetic packet SHA-256 `7965fc3d7ee2064df71887c3ead04cd30d387609f98acbe524894d0d9beaa747` immediately before invoking the stage-store runner.

The shared path records a compact per-stage summary: distance, starters, finishers, OTLs, ticks, splits, contacts, incident-event count, physical receipt byte count, stored stage-report byte count and stage-receipt hash. Complete report files and the manifest remain in the stage directory. The Grand Tour path writes `audit-complete.json` and prints `PASS BK6-C.3A GRAND TOUR AUDIT COMPLETE` only after `auditCombinedAccountingTourFromStageStore` returns true for the complete 21-stage packet. That audit invokes the existing independent accounting audit and mandatory physical audit/replay for every stage.

A fresh-directory three-stage BK6 control started without its target directory, exercised `runBK6C3AStressPath`, created all stage files and the manifest, reported each stage, and passed independent accounting audit and mandatory replays. The test confirmed the 21-stage completion marker was not created for this small fixture. Observed small-fixture rows were: stage 1 2 km, 24 starters, 23 finishers, 1 OTL, 12 ticks, 0 splits, 0 contacts, 2 incident events; stage 2 2 km, 23 starters/finishers, 0 OTL, 12 ticks, 1 split, 0 contacts, 0 incidents; stage 3 2 km, 23 starters/finishers, 0 OTL, 11 ticks, 1 split, 0 contacts, 0 incidents. Receipt-size reporting matched `Buffer.byteLength(JSON.stringify(physicalReceipt))` in the fixture.

**Verification:** BK6 focused controls passed, including reduced-field continuation, store ordering/content adversaries, and fresh-directory initialization. BK5 three-stage compatibility passed; BK5 independent accounting controls passed **4/4**; legacy receipt hashes passed **3/3** (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). Build used the existing local esbuild binary; `git diff --check` passed. No 400 km benchmark was repeated. The 21-stage Grand Tour was not executed, so no Grand Tour completion marker or sporting outcomes exist. Owner acceptance remains **330/330** and formal checklist remains **49/60**.

**Focused reproduction (Windows CMD):**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\multistage-c3a.mjs
call ..\node_modules\.bin\esbuild.cmd .\tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes-c3a.mjs
node .bk6-test-build\multistage-c3a.mjs --offline-only --bk6-only
node .bk6-test-build\multistage-c3a.mjs --offline-only --three-stage-only
node .bk6-test-build\multistage-c3a.mjs --offline-only --audit-only
node .bk6-test-build\legacy-hashes-c3a.mjs
git diff --check
git show --check --oneline HEAD
```

The future full Grand Tour command remains `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scriptsun-uranius-bk6-c2-stress.ps1 -GrandTour`; it is opt-in and was not run.

## BK6-C.1 independent accounting audit hardening (2026-12-09)

Hardened the tour ledger audit without adding another tour-wide physical replay. The audit now independently admits only the frozen 3–21-stage packet contract, verifies the complete immutable roster and ordered schedule, and validates exact tour, stage-report and receipt schemas. It checks per-stage authority flags, receipt versions/provenance, race/run/stage identities, schedule hashes, evidence and classification digests, prior-receipt chain, and rejects unknown receipt properties. BK6 stage evidence digests now bind the actual versioned physical receipt evidence; the legacy BK5 digest construction is unchanged. Singleton readiness is isolated to the internal BK6 admission path; the public legacy readiness API still enforces its two-rider minimum.

Added rehashed adversarial coverage for forged authority flags, tour and stage schedule metadata, foreign race identity, physical evidence digest, unknown receipt fields and inter-stage rider capability/roster drift. Existing OTL exclusion/re-entry, starter filtering, cumulative GC, workload, resource, equipment, recovery and mandatory per-stage physical replay checks remain in place.

**Verification:** BK6-only multistage acceptance passed, including 24/23/23 OTL continuation and both singleton controls; rehashed metadata and roster attacks were rejected. The BK5 audit-only and below-minimum-roster controls and the committed BK2/BK3/BK4 receipt-hash harness were rerun as compatibility checks (results recorded with this change). No long-distance stage, Grand Tour, contact search, hosted database, deployment or official-engine activation was performed. Owner acceptance remains **330/330** and the formal checklist remains **49/60**; BK6-C.1 realistic-distance work remains pending.

**Reproduction (Windows CMD):**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\multistage-c1-hardening.mjs
node .bk6-test-build\multistage-c1-hardening.mjs --offline-only --bk6-only
node .bk6-test-build\multistage-c1-hardening.mjs --offline-only --audit-only
node .bk6-test-build\multistage-c1-hardening.mjs --offline-only --otl-floor-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes-c1.mjs
node .bk6-test-build\legacy-hashes-c1.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-B Step 2D.5 natural chained-contact fixture (2026-12-09; blocked)

Added diagnostics to the existing valid 24-rider / 6 km topology test and ran six prevalidated variants, each through `runCombinedFullScalePhysicalStage` followed by `auditCombinedFullScaleReceipt` (which includes independent audit and mandatory deterministic replay). No variant generated a contact involving a newly merged group. The first five had two splits and zero contacts; the late-calm weather variant had one ordinary contact at `287.8191747671308 s / 2.1438992101246894 km`. No variant reached the intentional `allowSequential:false` guard. No full-race chained receipt was constructed or enabled.

The baseline tick opens at `270 s` and ends at `300 s`. Its existing contact is `g0:cobble:180 -> g0` at `288.45332321957073 s / 2.143899210124686 km`. The other split group, `g0:cobble:150` (riders 0-3), is at `2.0249486488644033 km` at that contact, **118.950561 m** behind. It moves at `15.317663360603373 km/h`; the post-contact merged suffix averages `19.39086829336176 km/h`. During the remaining `11.546676780429266 s`, the gap grows to **132.015000 m**. The trailing path would need to average **56.477039 km/h** to intersect by tick end, an absolute pace increase of about **41.159375 km/h** over its actual movement. Equivalently, it needs `37.086170 km/h` of relative closing speed while the actual relative gap is increasing at roughly `4.072 km/h`.

The trailing group's pursuit witness is ineligible: its local crosswind is `18 km/h`, above the frozen `15 km/h` threshold (`reason: strong_crosswind`). Incidental physical contact remains governed by actual trajectory intersection, and the paths do not intersect. The exact geometric candidate check, not an audit failure, is the first unmet condition. Six targeted variants are the full exploration budget; no wider search was run.

**Verification:** focused BK6 offline suite exited 0 (short admission/contact controls and eight-group cap passed; full-distance groups were not run); BK3 **4/4**; BK4 **4/4**; committed legacy receipt hash harness **3/3** with exact BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Diff whitespace check passed. The focused BK6 code retains its explicit fail-closed runner gate. No production, hosted database, deployment, merge or official activation occurred. Owner acceptance remains **330/330** and the formal checklist remains **49/60**.

**Reproduction (Windows CMD):**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-step2d5.mjs
node .bk6-test-build\bk6-step2d5.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-step2d5.mjs
node .bk6-test-build\bk3-step2d5.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-step2d5.mjs
node .bk6-test-build\bk4-step2d5.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-step2d5.mjs
node .bk6-test-build\legacy-step2d5.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-C.1 explicit full-scale multistage integration and reduced-field continuation (2026-12-09)

Added the exact versioned opt-in `043BK6_combined_multistage_v1`. Only opted-in tour stages using BK3 or BK4 are converted to `043BK6_full_scale_combined_physics_v1` with the frozen BK6 topology policy. The wrapper binds the BK6 eight-group policy explicitly, keeps each stage's source race roster and scheduled input intact, and passes readiness-filtered physical riders, supply evidence, descending capability rows, and equipment assignments into the physical runner. A stage with no eligible starters is rejected. Legacy BK1-BK5 mode selection and their minimum-field readiness path remain gated behind the unchanged non-BK6 branch.

The BK6 audit validates the native full-scale receipt, including its independent physical audit and mandatory deterministic replay, for each stage. The tour auditor separately reconstructs sporting classification/OTL, dated recovery, next-stage stamina/readiness, persistent fatigue, terminal energy, equipment mileage wear, resource allocation and carryover, and cumulative GC. It does not rerun an extra full physical tour after these checks. BK4 actual incident receipts retain their equipment evidence and flow through the existing incident-to-sporting protection projection.

**Acceptance evidence:** the deterministic synthetic tour comprised three 2 km stages, 6 km total. It began with 24 eligible riders and physically classified 24 / 23 / 23. One rider was actually classified OTL at stage 1 and remained excluded from stages 2-3 and cumulative GC. Stage modes were BK4 / BK3 / BK3. Generation plus adapter work took **593.1 ms**; independent tour audit plus the three mandatory full-scale receipt replays took **1,545.1 ms**. The first BK4 stage had actual incident onset, frozen equipment adjustments, resource supply consumption and mileage wear. The separate singleton continuation fixture classified **2 / 1 / 1** across three stages after one actual OTL; generation was **78.6 ms**, audit/replay **142.9 ms**. A singleton-from-start BK3 control classified **1 / 1 / 1**; generation was **67.8 ms**, audit/replay **122.5 ms**. All three complete receipts passed `auditCombinedAccountingTour`.

Rehashed adversarial checks reject OTL rider re-entry, altered physical starter filtering, forged cumulative GC, forged/duplicated workload, and invalid resource carryover. The BK5 compatibility control passed its existing 25-rider / 24-rider three-stage integration. The committed historical receipt fixtures still hash exactly to BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1` (**3/3**).

**Verification:** focused BK6 multistage acceptance exited 0; BK5 three-stage compatibility and the sub-floor refusal control both exited 0; legacy hash harness exited 0 (3/3). No full 3,000+ km Grand Tour was run, no BK6 full-distance stage matrix was repeated, and no chained-contact search or sequential-contact enablement occurred. The existing BK6-B chained-contact blocker and fail-closed runner gate remain unchanged. Owner acceptance remains **330/330**, the formal checklist remains **49/60**, and this work does not mark a fixed master-plan task or milestone passed.

**Reproduction (Windows CMD):**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\multistage-bk6.mjs
node .bk6-test-build\multistage-bk6.mjs --offline-only --bk6-only
node .bk6-test-build\multistage-bk6.mjs --offline-only --three-stage-only
node .bk6-test-build\multistage-bk6.mjs --offline-only --otl-floor-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes.mjs
node .bk6-test-build\legacy-hashes.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-C.2 realistic-distance three-stage verification (2026-12-09)

Added a separately invoked `--realistic-distance-stress` case for a deterministic 100-rider synthetic tour: 100 km rolling/hilly BK4, 150 km mountainous BK3, and 150 km mixed hilly BK3, for **400 km actually simulated** at the frozen 30-second tick size. The stage dates are 2026-02-01, 2026-02-03 and 2026-02-05, leaving a rest day on February 2 and February 4. Stage 1 has a frozen, controlled mechanical incident with an actual repair completion and non-neutral equipment performance. All three stages use six-component equipment setups, limited per-team energy-gel allocations, dated recovery, and audited equipment wear. Stage 2 has dynamic wind; Stage 3 additionally traverses severe and moderate cobbles under changing rain/wetness, variable-width echelon roads and individually audited shelter.

**Final bounded native run:** generated the full tour in **27,211.6 ms** and completed independent accounting plus the mandatory physical audit/replay of all three stages in **123,421.0 ms**. The PowerShell guard observed **157.4 seconds** wall time and a sampled peak **2,061.7 MiB RSS**, below the 15-minute and 4-GiB safety limits. The all-stage receipt serialized to **229,628,179 bytes**. `carryoverDigest` on the tour took **1,875.9 ms**; full `JSON.stringify`/byte sizing took **5,469.5 ms**. This confirms stable sorted-object serialization has a material but acceptable bounded-time/allocation cost on this fixture; no optimization or digest-format change was made. Heap observations were 401.4 MiB after generation and 1,662.2 MiB after audit; post-serialization samples were 1,714.6 / 1,800.0 / 1,877.1 MiB. These heap samples are observations, not peak heap claims; RSS peak is separately sampled by the wrapper every 500 ms.

| Stage | Distance | Actual starters | Finishers | OTL | Ticks | Slices | Crosswind splits | Contacts | Incident events | Physical receipt bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Rolling/hilly BK4 | 100 km | 100 | 99 | 1 | 499 | 863 | 0 | 0 | 2 (onset, repair complete) | 54,894,802 |
| Mountain BK3 | 150 km | 99 | 89 | 10 | 692 | 4,285 | 7 | 0 | 0 | 89,570,150 |
| Mixed/wet cobbled BK3 | 150 km | 89 | 84 | 5 | 680 | 3,875 | 6 | 0 | 0 | 80,723,389 |

The 16 OTLs were produced by the frozen 5% synthetic sporting time-limit policy and actual race/incident results, not inserted into receipts. The audit verified exact stage starter identities against readiness, permanent exclusion from later starts and GC, all three full physical receipts, dated recovery, resource exhaustion without negative stock, equipment condition continuity, workload/fatigue and cumulative GC (**84** finishers). The race had 13 actual crosswind separation events and no physical contacts; this fixture therefore provides no evidence of a successful pursuit/contact. Generation used the canonical BK6 physical runner, and the accounting audit performed its mandatory physical verification/replay for every stage.

The new public-readiness regression directly exercises `bindTourStageReadiness` with a valid one-starter continuation and a forged `minimumStarters: 1` property; the public function rejects it. Only the internal path called by explicit BK6 admission may allow the singleton. Focused BK6 controls passed, including singleton continuation. BK5 compatibility passed **4/4**, the below-floor legacy readiness control passed, and the committed legacy hashes remain exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1` (**3/3**).

No 21-stage Grand Tour, long-distance BK6 contact search, hosted database, deployment, merge or official-engine activation was attempted. Owner acceptance remains **330/330** and the formal checklist remains **49/60** pending owner review. The BK6-B sequential-contact race path remains fail-closed. At the C2 run the wrapper used `Start-Process` and could not reliably retrieve the NVM Node child's exit code. This was corrected and directly regression-tested in BK6-C.3A; see the following report section. The earlier C2 run observed the terminal acceptance marker, no stderr and wrapper exit code 0.

**Reproduction (Windows CMD):**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\multistage-c2-stress.mjs
node .bk6-test-build\multistage-c2-stress.mjs --offline-only --bk6-only
node .bk6-test-build\multistage-c2-stress.mjs --offline-only --audit-only
node .bk6-test-build\multistage-c2-stress.mjs --offline-only --otl-floor-only
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scriptsun-uranius-bk6-c2-stress.ps1
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes-c2.mjs
node .bk6-test-build\legacy-hashes-c2.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-C.3B native Grand Tour evidence review and BK6-B bounded next step (2026-12-09)

No Grand Tour was regenerated. The two retained evidence directories were parsed read-only, one stage report at a time. Both manifests reference the pinned synthetic packet SHA-256 `7965fc3d7ee2064df71887c3ead04cd30d387609f98acbe524894d0d9beaa747`; both `043BK6_C3A_GRAND_TOUR_AUDIT_COMPLETE_V1` markers record 21 stages, all independent accounting audits passed and mandatory physical replay passed. Each tour SHA-256 is `ef2370b72841bec400ee18d88e09258590de1c6daa2efd45a679c7b174954368`, and every one of the 21 stage-report hashes matches between runs. The receipt-to-receipt prior-hash chain is continuous, and the retained stage roster shows no OTL re-entry.

| Evidence | Run 1 | Run 2 |
|---|---:|---:|
| Stages / total distance | 21 / 3,360 km | 21 / 3,360 km |
| Initial riders / final GC | 100 / 75 | 100 / 75 |
| Actual stage starters / stage finishers | 1,691 / 1,666 | 1,691 / 1,666 |
| Unique actual OTL eliminations | 25 | 25 |
| Physical ticks / splits / contacts | 14,982 / 73 / 0 | 14,982 / 73 / 0 |
| Incident lifecycle events | 2 | 2 |
| Equipment condition-decrease resource rows | 10,146 | 10,146 |
| Supply units consumed / allocations depleted | 40 / 10 | 40 / 10 |
| Dated recovery rows | 2,200 | 2,200 |
| Wet cobble movement slices | 1,950 | 1,950 |
| Tour SHA and 21 stage hashes | identical | identical |

The race evidence contains actual incident onset/repair records on stage 1; stage 2 consumes the remaining ten supply allocations after stage 1's 20-unit use. Rest days are visible as date gaps after stages 7 and 14; their recovery records remain in the dated ledger. Wet cobble slices occur on stages 3, 6, 9, 12, 15, 18 and 21. Equipment condition decreases are recorded throughout the stage chain. These are observations from the saved evidence, not regenerated outcomes.

Runtime and memory measurements were supplied by the owner for the second native run: generation **209,915.4 ms**; independent audit plus mandatory replay **1,167,159.3 ms**; streaming digest **39,283.9 ms**; logical receipt **1,597,832,198 bytes**; OS working-set observation before termination **1,495,535,616 bytes**. Wrapper logs were not present in the retained directories; the owner later supplied their exit codes and sampled RSS below. The working-set observation is not called a sampled peak. No simulation was run for this documentation review; the evidence was parsed locally and read-only.

The owner has since supplied the native monitor result: Node exit code **0**, wrapper exit code **0**, elapsed time **1,416.8 s**, and sampled peak RSS **1,318.2 MiB**. Both provisional Grand Tour performance targets passed. These wrapper measurements are owner-provided and apply to the second of the identical runs. The Grand Tour was not rerun.

## BK6-B one-candidate full-runner sequential-contact attempt (2026-12-09; blocked)

The single frozen candidate in `tests/uraniusBK6SequentialFullScaleRaceAcceptance.ts` uses 24 synthetic riders, the existing six-kilometre shape, three eight-rider capability tiers, severe cobble from 0–0.7 km, a 100→420 m climb, calm weather and the accepted 30-second tick. The normal fail-closed `runCombinedFullScalePhysicalStage` formed two real splits: 16 riders from `g0` at 30 s / 0.226966 km, then 8 riders from that dropped group at 60 s / 0.409708 km. This establishes A→B→C pursuit ancestry. All 24 riders were classified. Generation was **131.9 ms**; `auditCombinedFullScaleReceipt`, including independent audit and mandatory replay, passed in **229.4 ms**. There were **zero contacts** and no chained receipt.

At tick 690–720 s, C (`g0`) traversed 5.442727023–5.674007212 km at 27.753622642 km/h. B (`g0:cobble:30`) traversed 4.324275901–4.509352631 km at 22.209207547 km/h; it began 1.118451122 km behind C. B was pursuit-eligible (`weakening_wind`, local crosswind 0 km/h), but 5.544415095 km/h slower, so the gap increased to 1.164654581 km. A (`g0:cobble:30:cobble:60`) traversed 3.503125557–3.649162664 km at 17.524452830 km/h; it began 0.821150344 km behind B. A was 4.684754717 km/h slower and correctly ineligible because its target B was not the front group (`target_not_front`). During tick 720–750 s, B–C widened from 1.164654581 to 1.210858040 km, and A–B widened from 0.860189967 to 0.899229589 km. B therefore could not contact C, and no subsequent A–BC contact could occur.

No second candidate was attempted. No simulation/audit code changed and the runner still passes `allowSequential:false`; BK4 incident chains remain fail-closed. Since this candidate did not produce a chained contact, chained-receipt adversarial mutations and sequential full-race audit/replay were not claimed. The standard receipt audit/replay passed. The committed historical hash harness passed **3/3** with exact values BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. The broad BK6 matrix was not rerun because it contains additional candidate variants outside this assignment's one-candidate limit. Owner acceptance remains **330/330**; formal checklist remains **49/60**.

The newly supplied native BK6-C.3B wrapper result is recorded above: Node 0, wrapper 0, 1,416.8 s, sampled peak RSS 1,318.2 MiB, both provisional performance targets passed. No Grand Tour rerun occurred.

**Windows CMD reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6SequentialFullScaleRaceAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-sequential-full-race-candidate.mjs
node .bk6-test-build\bk6-sequential-full-race-candidate.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes-bk6-chain.mjs
node .bk6-test-build\legacy-hashes-bk6-chain.mjs
git diff --check
git show --check --oneline HEAD
```

### BK6-B multiple-contact integration status

Source inspection confirms the shared chronological scheduler already recomputes merged suffixes, resolves pursuit aliases, and builds survivor-only tick state. The canonical race runner still passes `allowSequential:false` at `combinedSurfacePhysicalStage.ts:1068`. Therefore no full-race chained contact can currently reach receipt construction. The independent BK2/BK3 auditors contain chronological intermediate-group handling, but no complete chained receipt has yet passed those audits plus the required deterministic replay. BK4 incident chains and ambiguous simultaneous connected contacts stay fail-closed.

The next bounded fixture should use the existing admitted 24-rider / 6 km packet shape and natural split ancestry `A -> B -> C` from rear to front. One frozen, valid course/weather/rider-attribute variant should cause B to physically contact C and then A to physically contact the recomputed BC group later in that same tick. Keep the approved tick size and coefficients; do not synthesize contact events. First validate exactly one frozen candidate and inspect the physical trajectories. If it produces the sequential intersections, run the actual full-scale runner, independent audit, adversarial receipt checks and mandatory replay. Only then consider a private runner predicate scoped to `BK6_TOPOLOGY && BK3 context && no BK4 extension`; do not open a public opt-in. The current fixture is known not to reach this state: its third group trails by 118.950561 m, at 15.317663 km/h against a 19.390868 km/h merged suffix, and the gap grows. No variants or broad search were run in this assignment.

Owner acceptance remains **330/330** and the formal checklist remains **49/60**. This report does not mark a task or milestone passed.

## BK6 final full-scale performance optimization (2026-12-09)

### Owner-native full-distance results recorded

These are owner-provided results from the latest native runs, all of which passed the independent audit, mandatory replay, standalone exact replay and exited 0. I did not repeat any full-distance run.

| Field / distance | Generation | Audit + mandatory replay | Combined | Sampled peak RSS | Receipt bytes |
|---|---:|---:|---:|---:|---:|
| 100 riders / 100 km | 3,652.2 ms | 25,901.9 ms | 29,554.1 ms | 448 MiB | 59,213,740 |
| 150 riders / 150 km | 10,729.6 ms | 74,391.1 ms | 85,120.7 ms | 660 MiB | 125,148,274 |
| 200 riders / 200 km | 19,664.8 ms | 187,910.0 ms | 207,574.8 ms | 915 MiB | 219,095,283 |

The 200-rider combined time remains above the provisional 120,000 ms target; all memory measurements remain below the 2,048 MiB limit. These measurements are retained as owner-native evidence, not reproduced locally.

### Baseline profiling and measured change

The exact task-start baseline was local HEAD `0ead4fe8766114b4e122c24fc3813205909b80e6`, using Node **v24.23.0**. Before source changes, I ran the same `--profile-10km` fixture three times. It produces 100 riders, 10 km, 46 ticks, 89 slices, and a 6,162,712-byte receipt. Three post-change runs used the identical fixture and command on the same machine and Node version. Each profile run executed the focused BK6 controls, independent audit, mandatory replay and standalone exact replay; each exited 0.

| Metric (ms unless noted) | Baseline run 1 | Baseline run 2 | Baseline run 3 | Baseline median | Optimized run 1 | Optimized run 2 | Optimized run 3 | Optimized median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Generation | 1,228.1 | 1,158.5 | 1,243.8 | 1,228.1 | 1,109.3 | 1,094.9 | 1,099.6 | 1,099.6 |
| Audit + mandatory replay | 11,253.7 | 11,385.8 | 11,012.9 | 11,253.7 | 7,210.8 | 7,227.6 | 7,256.6 | 7,227.6 |
| Standalone replay | 1,046.6 | 1,108.9 | 1,060.9 | 1,060.9 | 988.5 | 1,015.3 | 1,006.3 | 1,006.3 |
| Sampled peak RSS (MiB) | 319 | 329 | 330 | 329 | 321 | 312 | 309 | 312 |

Median audit plus mandatory replay decreased **35.8%**; median generation decreased **10.5%**; standalone replay decreased **5.1%**; median sampled RSS decreased **5.2%**. Receipt bytes stayed exactly **6,162,712**. For every run, generation used one physical/full-scale invocation; audit used one mandatory replay invocation and reported 8 hash-value calls, 8 canonical traversals and 2 receipt-hash operations; standalone replay used one invocation and 5 hash-value calls. Per-run generated receipt bytes, workload reference totals, tick/slice counts and classifications matched.

### Profile evidence and implementation

A Node CPU profile of the unoptimized short-fixture test process identified the dominant sampled self-time functions: structural `eq` comparisons **6,373.5 ms**, streaming canonical hashing **4,862.3 ms**, token/UTF-8 hashing **1,908.2 / 1,078.2 ms**, `auditCombinedGroupPursuitCore` **1,375.2 ms**, `buildEchelonFormation` **1,328.8 ms**, `cobbledSuitabilityScore` **834.8 ms**, canonical object key ordering **654.3 ms**, BK3 internal audit **332.1 ms**, and `auditCombinedCrosswindChronology` **110.6 ms**. This CPU profile sampled the entire acceptance process, including preceding short controls and adversarial receipts; its self-time values are not claimed as isolated 10 km phase timings. The 10 km fixture uses BK3 and does not execute BK4 incident/equipment verification, so that portion was not profiled or changed. The prepared rider index already existed; remaining rider lookups were not a measured leading hotspot and were left alone.

One bounded optimization pass changed only demonstrated costs:

- Structural receipt equality now walks own enumerable keys and checks membership/counts without allocating and sorting key arrays. Object-key order remains irrelevant to structural equality; arrays remain ordered.
- Streaming canonical hashing now uses JavaScript's existing `Object.keys` numeric-index prefix (already in ascending integer-index order), and locale-sorts only the remaining string keys. This retains `JSON.stringify` integer-key byte order.
- BK6/BK2 validation now memoizes immutable cobble-suitability scores in a `WeakMap` keyed by the invocation's fresh validated capability map. This avoids repeating rider-attribute mapping and score calculation across movement slices without sharing values between runs or changing per-slice workload calculations.

No audit assertion, replay, physical coefficient, receipt field, arithmetic order or authority restriction was removed. BK6 focused controls passed in all six post-change 10 km runs. The canonical hash suite passed **109/109** legacy FNV cases and **114/114** streaming equivalence cases; BK2/BK3/BK4 receipt hashes remained exactly `72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`.

Independent BK4 incident/equipment timing is still unmeasured on a short BK4 fixture. The latest owner-native 200-rider combined time is still 207,574.8 ms, so the 120-second full-distance target is not established by this short-fixture optimization. The final 200-rider benchmark is prepared for owner-native rerun but was not run locally. No Grand Tour, long-distance benchmark, sequential-contact fixture, hosted service or deployment was run.

**Windows CMD — focused verification:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-profile-10km.mjs
node .bk6-test-build\bk6-profile-10km.mjs --offline-only --profile-10km
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCanonicalHashFastPathAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\canonical-hash-final.mjs
node .bk6-test-build\canonical-hash-final.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes-final.mjs
node .bk6-test-build\legacy-hashes-final.mjs
```

**Windows CMD — prepared 200-rider owner-native benchmark (not executed here):**

```cmd
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-full-distance.mjs
node .bk6-test-build\bk6-full-distance.mjs --offline-only --full-distance-200
```

## BK6 owner-native optimized 200 km result and equality/whitespace correction

The owner supplied the optimized 200-rider / 200 km run from published HEAD `d06658ecc295ac2af6031f15cf2deec14a927b1e`. It passed with exit code 0: generation **10,311.2 ms**, independent audit plus mandatory replay **90,723.3 ms**, combined **101,034.5 ms**, standalone deterministic replay **10,452.2 ms**, sampled peak RSS **951 MiB**, and receipt **219,095,283 bytes**. It covered **1,047 ticks / 6,345 slices**, six crosswind splits and one physical contact. Both provisional targets passed: combined processing below 120,000 ms and RSS below 2,048 MiB. Owner-native evidence is recorded, not rerun here.

Source review found that the optimized structural comparator used `hasOwnProperty` for right-side key membership. That could accept a non-enumerable same-named property while the enumerable key count was balanced by another key. The comparator now requires the right key to be own and enumerable, matching the prior `Object.keys` semantics without sorting or allocating key arrays. New focused cases cover this mismatch, ignored non-enumerable and inherited properties, different key orders, nested objects and nested inherited keys.

The serialization file is intentionally CRLF. Git's default whitespace checker had reported those CR bytes as trailing whitespace on lines 319–329. A narrow `.gitattributes` rule marks CR-at-EOL whitespace for that file; no whole-file line-ending conversion was made. Both standard `git diff --check` and `git show --check --oneline HEAD` pass with the checked-in rule.

**Windows CMD — focused correction verification:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusReceiptStructuralEqualityAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-buildeceipt-equality.mjs
node .bk6-test-buildeceipt-equality.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-focused.mjs
node .bk6-test-build\bk6-focused.mjs --offline-only --profile-10km
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCanonicalHashFastPathAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\canonical-hash.mjs
node .bk6-test-build\canonical-hash.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes.mjs
node .bk6-test-build\legacy-hashes.mjs
git diff --check
git show --check --oneline HEAD
```

The owner-reported hash evidence remains **109/109** legacy FNV cases, **114/114** streaming equivalence cases and **3/3** exact historical BK2/BK3/BK4 receipt hashes. No full-distance benchmark, Grand Tour, new sequential-contact fixture design/search, merge, deployment or hosted access was performed for this correction. Owner acceptance remains **330/330**; formal checklist remains **49/60**.

Local verification on the correction: structural equality acceptance passed, including the non-enumerable replacement regression; the offline BK6 acceptance process exited 0 and its 10 km fixture passed full independent audit/replay (100 riders, 46 ticks, 89 slices, 6,162,712 receipt bytes; generation 1,047.0 ms; audit plus mandatory replay 10,061.8 ms; standalone replay 1,024.4 ms; sampled RSS 328.0 MiB). The run also passed roster, disjoint/sequential component, chronology-adversary, compact-reference and natural eight-group controls. The harness emitted its pre-existing six bounded sequential-contact candidate diagnostics and left the full-race gate closed; no new candidate search or changes to that gate were made. Canonical hashes passed **109/109 + 114/114** and legacy receipt hashes passed **3/3** with exact digests. Both requested whitespace checks passed.

## BK6-B analytical contact feasibility (2026-12-09; stopped before a new candidate)

Inspected the canonical `bk2Physics`, `bk2Movement`, `detectDisjointContactCandidates` and `scheduleChronologicalContactPairs` paths. Physics composes group terrain pace, cobble group factor and local weather speed, then applies maximum/traction caps; movement integrates those values over course/weather boundaries. Candidate discovery resolves target aliases and solves geometric intersections over overlapping physical paths. Pursuit eligibility is not used to suppress physical intersections: `target_not_front` can still yield incidental contact. The full runner remains `allowSequential:false`; BK4 incident chains remain fail-closed.

Re-ran only the existing frozen 24-rider / 6 km candidate from `tests/uraniusBK6SequentialFullScaleRaceAcceptance.ts` to capture the first intervals after its two natural splits. It again produced 24 classified riders, the same splits at 30 s / 0.226966 km and 60 s / 0.409708 km, zero contacts, and a passing full independent receipt audit plus mandatory deterministic replay. No new race candidate or parameter search was run.

| Interval / cohort | Opening km | Ending km | Mean km/h | Target | Opening gap to target | Ending gap |
|---|---:|---:|---:|---|---:|---:|
| 30–60 s C (`g0`, 8 riders) | 0.226966000 | 0.543676000 | 38.005200000 | — | — | — |
| 30–60 s A+B (`g0:cobble:30`, 16 riders) | 0.226966000 | 0.409708000 | 21.929040000 | C | 0 | 0.133968000 km |
| 60–90 s C (`g0`, 8 riders) | 0.543676000 | 0.817123249 | 32.813669937 | — | — | — |
| 60–90 s B (`g0:cobble:30`, 8 riders) | 0.409708000 | 0.614508000 | 24.576000000 | C | 0.133968000 km | 0.202615249 km |
| 60–90 s A (`g0:cobble:30:cobble:60`, 8 riders) | 0.409708000 | 0.570500000 | 19.295040000 | B | 0 | 0.044008000 km |

At the first interval with all three groups, B–C relative speed is **−8.237669937 km/h**. Closing the 0.133968 km opening gap in 30 seconds requires at least **+16.076160000 km/h** relative speed. Instead, the gap grows by 0.068647249 km. A and B start at the same split position; A is **5.280960000 km/h slower**, so their separation grows immediately. The zero-offset co-location at the split is not a later physical catch. B's pursuit witness is eligible (`weakening_wind`, crosswind 0, threshold 15); A's `target_not_front` is an eligibility classification only and has no bearing on the geometric result.

For both contact orders, the recomputed merge also lacks a viable second pursuit in this frozen cohort. Using the same canonical terrain and cobble calculations at gradients 0%, the actual 6.037735849%, 12%, 20% and 30%, and asphalt/moderate/severe cobble, the tested cohort pace order stays A < B < C, A < BC, and AB < C. At the actual climb gradient with severe cobble, speeds are A **16.739357**, B **21.320839**, C **26.976521**, AB **19.024477**, BC **23.829370 km/h**. Thus B cannot contact C and A is slower than the recomputed BC cohort; for the alternate A→B order, A cannot catch B and AB remains slower than C.

The valid energy endpoint check (0 versus 100 energy, using `calculateGroupTerrainPace` and the canonical combined speed composition) also leaves these inequalities unchanged at the same sampled gradients on asphalt and severe cobble. At 6.037735849% / severe cobble: B at 100 energy is **21.320839** versus C at 0 energy **25.320156**; A at 100 is **16.739357** versus B at 0 **19.956639**; AB at 0 is **17.861076** versus C at 100 **26.976521**; and A at 100 is **16.739357** versus BC at 0 **22.302354 km/h**. The frozen course has one constant bearing, calm wind and a severe-cobble-to-asphalt boundary; these inputs provide no group-specific weather advantage. The tested terrain/surface/energy range therefore cannot reverse either required sequence for these riders while close. A different synthetic roster or course/weather packet could change relative pace, but no specific dual-intersection candidate has been analytically established, so no additional fixture was authorized or attempted.

**Result:** stop before constructing a new race candidate, as required. Existing full-runner sequential contacts remain disabled and BK4 incident chains remain fail-closed. This work does not claim sequential receipt auditing/replay acceptance. Owner acceptance remains **330/330** and the formal checklist remains **49/60**.

**Verification:** the same frozen candidate was rerun with the early-interval diagnostics: generation **131.0 ms** and full-scale independent audit plus mandatory deterministic replay **321.2 ms**; all assertions passed. The committed historical hash harness passed **3/3** with exact BK2 `72635c295073dc23`, BK3 `759b80c5036471bb` and BK4 `a2766d3c06125cd1`. Only the focused candidate and hash harness were run; no broad regression suite or long-distance benchmark was repeated.

**Windows CMD reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6SequentialFullScaleRaceAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-sequential-full-race-candidate.mjs
node .bk6-test-build\bk6-sequential-full-race-candidate.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes-bk6-chain.mjs
node .bk6-test-build\legacy-hashes-bk6-chain.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-B natural multiple-contact integration review (2026-12-10)

Added runtime validation that controlled contact mode is exactly `disjoint` or `sequential`; unknown strings are rejected by both the test-only runner and its independent audit. Regression coverage also confirms that an acceptance envelope cannot be passed to the ordinary full-stage auditor. Public BK6/BK3 scheduling remains fail-closed and BK4 sequential incident chains remain closed.

One deterministic mass-start candidate used 24 synthetic riders in three cobble-suitability cohorts (4 A, 4 B, 16 C), severe cobble until 0.8 km, rain/wetness beginning at 90 s, then a constrained wet descent to 1.0 km followed by flat terrain. It naturally formed A -> B -> C through the splits at 30 s / 0.264160 km and 60 s / 0.468576 km. The actual BK6 full-stage runner then produced one contact: A caught B at **112.984467 s / 0.818569 km**. The normal receipt passed `auditCombinedFullScaleReceipt`, including the independent full-stage verification and mandatory deterministic replay, with all **24** riders classified.

The second contact was not physically feasible in this candidate's same tick. At the first contact, C was at **0.921336 km**, **0.102768 km** ahead. AB speed was **17.0317 km/h**, C speed **14.8102 km/h**, giving **2.2215 km/h** instantaneous closure. Only **0.078664 km** remained before the flat boundary at 1.0 km, or **19.121 s** at C's measured speed. At most **0.011800 km** could close before then, leaving **0.090968 km**. After the boundary the canonical wet-road constrained speeds equalized at **18.6951599619 km/h**. The one-candidate budget was honored; no alternate packet, broad search, long-distance run or Grand Tour was attempted.

Consequently this is evidence for one natural catch and natural ancestry, not a natural two-contact tick. The public BK6/BK3 runner still passes `allowSequential:false`; the controlled canonical harness remains test-only, and BK4 incident chains remain fail-closed. Focused BK6 passed, BK3 **4/4**, BK4 **4/4**, and historical BK2/BK3/BK4 hashes **3/3 exact** (`72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`). No full-distance benchmark was repeated. Owner acceptance remains **330/330** and checklist **49/60**.

**Windows CMD — exact fixed-candidate and focused reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6NaturalSequentialCandidateReview.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-natural-review.mjs
node .bk6-test-build\bk6-natural-review.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-natural-mode-guards.mjs
node .bk6-test-build\bk6-natural-mode-guards.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-final.mjs
node .bk6-test-build\bk3-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-final.mjs
node .bk6-test-build\bk4-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-final.mjs
node .bk6-test-build\legacy-final.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-B natural sequential-contact bounded completion attempt (2026-12-10)

At task start `dcb650bbed489b8418738a8b503c7ac3be5317e9`, changed the BK6 `allowEqualOpening` detector from silently skipping an inverted target pair to failing closed with `BK6 contact detector found an unsupported opening position inversion`. This guard is only used for BK6/BK3 (no BK4 extension); the legacy branch and public `allowSequential:false` setting are unchanged. The natural mass-start regression runs the ordinary generator for the preserved contact fixtures and checks each generated overlapping target opening is not inverted and no contact is stamped at a tick opening. Rehashed inverted-opening receipts remain rejected by the independent audit.

The saved equal-start/no-rejoin fixture remained a normal 24-rider mass start: second split at 60 s / 0.462444 km; B and C both opened at 0.462444 km, while A was 87.288 m ahead. At 90 s the canonical paths had A-B = 45.243 m and B-C = 2.122 m. Over the next 30 s B-C widened to 4.790 m. Closing the 90-second B-C gap in 30 s requires C to average at least 0.2546 km/h faster than B. Catching A from its 90-second gap in a full 30 s would require merged BC to average at least 5.4291 km/h faster than A; a later first catch leaves less time and raises that requirement.

Three fixed, analytically selected course transitions were run; no randomized search or additional candidate was used. All preserved the natural 30 s and 60 s splits, formed three groups before the first contact, classified all 24 riders and passed ordinary `auditCombinedFullScaleReceipt` independent verification and mandatory deterministic replay:

- Delayed/extended wet descent: C caught B at **86.111334 s / 0.625349 km** in the 60–90 s tick. The merged BC group was **38.518 m** behind A at contact with **3.889 s** left; it closed at a mean **1.785 km/h**, leaving **36.590 m** at tick end. The merged group later caught A at **163.787277 s / 0.920656 km**, in a separate tick.
- Later long descent: C caught B at **90.509545 s / 0.658418 km** in the 90–120 s tick. The merged group was **57.418 m** behind A with **29.490 s** left; mean suffix closure was **1.780 km/h**, leaving **42.839 m** at tick end. No later contact was recorded.
- Longer, steeper descent: C caught B at **81.363866 s / 0.596735 km** in the 60–90 s tick. The merged group was **40.207 m** behind A with **8.636 s** left; mean suffix closure was **1.780 km/h**, leaving **35.938 m** at tick end. It later caught A at **162.694833 s / 0.907054 km**, in a separate tick.

No variant produced a second physical contact in the first-contact tick, so no naturally occurring sequential-contact receipt was available for a chain-specific audit. The public gate remains fail-closed; no private runner bypass or opening-group injection was used. This bounded attempt does not complete natural sequential-contact acceptance. Natural same-tick disjoint contacts also remain an independent open item: controlled disjoint runner tests pass, but these mass-start fixtures did not produce two independent contacts in one tick. Existing focused BK6 adversarial controls reject rehashed omitted/reordered contacts, stale identities, forged positions, duplicate workload and incorrect terminal energy.

Final focused verification: natural candidate review PASS (preserved rejoin, no-rejoin control and all three variants); BK6 full-scale acceptance controls PASS; BK2 4/4; BK3 4/4; BK4 4/4; historical hashes PASS 3/3 exact (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). No full-distance benchmark or Grand Tour was run. Owner acceptance remains 330/330 and formal checklist remains 49/60.

**Windows CMD reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6NaturalSequentialCandidateReview.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-natural-sequential-completion.mjs
node .bk6-test-build\bk6-natural-sequential-completion.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-contact-final.mjs
node .bk6-test-build\bk6-contact-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedGroupPursuitAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk2-contact-final.mjs
node .bk6-test-build\bk2-contact-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-contact-final.mjs
node .bk6-test-build\bk3-contact-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-contact-final.mjs
node .bk6-test-build\bk4-contact-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-contact-final.mjs
node .bk6-test-build\legacy-contact-final.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6-B natural disjoint-contact bounded verification (2026-12-10)

The BK6 contact detector's equal-opening generator path now rejects unsupported immediate post-opening position inversions instead of allowing an omitted intersection. The direct negative test calls the contact-generation component with equal opening positions and a follower that physically moves ahead before the first canonical movement boundary; generation throws before receipt audit. Equal opening followed by actual separation and later rejoin remains covered by the pre-existing natural full-stage fixture. The public sequential-contact gate and BK4 incident-chain restriction were not changed.

Two fixed mass-start variants were evaluated after the established 48-rider / 8-group cap receipt. Candidate 1 replaced cohort attributes broadly; its actual 48-rider race formed only one natural split, had zero contacts, classified all riders and passed the normal independent receipt audit and mandatory replay (43 ticks, 439.5 ms generation in the final run). It is retained as a negative regression control. Candidate 2 retained the original cobble-scored attributes, changed only climbing/time-trial values by cohort and placed two -20% downhill transitions at 0.325-0.400 km and 0.440-0.800 km. Its pre-simulation canonical speed calculation predicted the wrong relative order for both candidate pairs: C/A were 33.632/43.768 km/h, and D/B were 16.870/21.948 km/h. The race formed five splits, zero contacts, classified 48/48, and passed independent audit plus mandatory replay (76 ticks, 584.9 ms generation; audit/replay 1,927.9 ms). No third full-race variant was justified: the tested downhill transition accelerated each intended target more than its follower, and the natural result supplied no candidate intersection for chronology or contact-forgery testing.

The direct canonical wet-corner bound was also checked without another race run: at a saturated 5 m-radius corner on a -20% grade, the accepted road-cap calculation gives 11.814 km/h for descent capability 0 and 14.768 km/h for capability 100. In the retained natural B/D groups, D's measured canonical pace was only 11.360 km/h versus B's 16.782 km/h before the cap; the follower remains slower even at its higher cap. This rules out the proposed corner as a supported same-tick intersection for that measured pair, not all possible rider/course packets. No further candidate was attempted.

**Verification:** BK6 full-scale offline acceptance exited 0, including the direct generator inversion rejection, the unchanged controlled disjoint/sequential fixtures, the natural eight-group fixture and both audited negative mass-start candidates. BK2 **4/4**, BK3 **4/4**, BK4 **4/4** and legacy receipt hashes **3/3 exact**: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Diff whitespace verification passed before this report update; final checks are listed below. No full-distance race or Grand Tour was run. Natural same-tick disjoint contact remains unverified; sequential full-race contacts remain disabled, and BK4 incident chains remain fail-closed. Owner acceptance remains **330/330**; formal checklist remains **49/60**.

**Windows CMD reproduction:**

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-natural-disjoint.mjs
node .bk6-test-build\bk6-natural-disjoint.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedGroupPursuitAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk2-natural-control.mjs
node .bk6-test-build\bk2-natural-control.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-natural-control.mjs
node .bk6-test-build\bk3-natural-control.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-natural-control.mjs
node .bk6-test-build\bk4-natural-control.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-natural-control.mjs
node .bk6-test-build\legacy-natural-control.mjs
git diff --check
git show --check --oneline HEAD
```

## BK6 final acceptance gap closure — evidence refresh (2026-12-11)

This section supersedes earlier final-preparation statements where they left the 100 km exact paired receipt comparison or four-contact saturation open. It does not change owner acceptance (330/330), formal progress (49/60), or claim natural mass-start multi-contact evidence.

### Latest owner-native sequential-selector benchmark

The owner-provided run used the ordinary 100-rider mass start and explicit sequential selector. Exit code 0; 100 classified riders; 100 km; 522 ticks; 3,159 slices; 7 crosswind splits; zero contacts; 368 wet-cobble slices; finish-time spread 3,465.5116783417852 s. Generation 2,678.1 ms; independent audit plus mandatory replay 13,232.0 ms; standalone replay 2,551.7 ms; sampled peak RSS 426 MiB; receipt 59,213,793 bytes.

### 150-rider mountainous mixed-weather stage

The separate local BK6/BK3 full-distance fixture completed 150 km with 150 starters and 150 classified finishers. Course profile points (km/elevation m): 0/300, 20/1100, 40/300, 60/1550, 80/400, 105/1800, 125/350, 145/900, 150/500. Net elevation returned to 500 m; total ascent was 4,000 m and descent 3,800 m. Dynamic weather had three regimes; wet cobble traversal covered 552 chronological slices. The receipt recorded 845 ticks, 5,003 slices, 6 crosswind splits, 1 physical contact, 4 incident lifecycle events and 150 equipment adjustments. Generation 21,412.8 ms; independent audit plus mandatory replay 182,603.2 ms; standalone replay 20,926.8 ms; receipt 132,963,830 bytes; sampled peak RSS 912 MiB. All 150 classifications passed the independent full-stage audit and mandatory deterministic replay. No sporting rule or physics coefficient changed for this fixture.

### Exact 100 km default-versus-sequential receipt comparison

One paired run used identical frozen race inputs except `contactScheduling`. Both ordinary mass-start receipts independently audited and passed mandatory replay; standalone deterministic replay also matched the explicit-selector receipt. A deep comparison of the complete receipt after excluding only `hash`, `evidenceSha256`, and `evidence.contactScheduling` passed. Thus all physical tick records, classification, terminal energy, echelon, incident/equipment fields and remaining receipt evidence matched exactly. Both had zero contacts, 522 ticks, 3,159 slices and 7 splits. Default receipt: 59,213,740 bytes; sequential-selector receipt: 59,213,793 bytes, a 53-byte selector-bound difference.

This paired local run measured default generation/audit+mandatory replay/standalone replay at 9,088.0/59,552.9/9,968.8 ms and sequential-selector at 9,967.8/62,614.4/9,856.0 ms. The two-run process sampled 874 MiB peak RSS. These local paired timings are separate from the owner-native selector result above.

### Controlled four-contact saturation

The test-only canonical race harness produced four actual scheduler-derived contacts in one tick: three independent contacts at 3.5087719298 s (3.024951, 1.024951 and 2.024951 km respectively), followed by the recomputed AB-to-C contact at 3.5789473684 s / 1.025550 km. Eight riders were conserved, including one unaffected group; the race continued through 23 ticks to complete classification. The shared chronological scheduler, receipt constructor/state finalizer, independent BK2/BK3 audits and mandatory replay were exercised. Tests checked chronological event ordering, movement prefixes/suffixes, group membership, per-rider workload and energy, shelter/exposure/cooldown continuity and subsequent movement. A rehashed fifth-contact envelope was explicitly rejected at the configured event bound. This is controlled opening-state acceptance evidence, not a naturally formed mass-start event.

### Exact original-base TypeScript comparison

Git confirms `merge-base(HEAD, da62e83cbe349b6d0416ff096958e08d2c38750f)` is exactly `da62e83cbe349b6d0416ff096958e08d2c38750f`. The base and final review diagnostics were generated with TypeScript 5.9.3, the same `tsconfig.json`, identical dependency junctions, Node 24.23.0 and `--max-old-space-size=8192`. Full diagnostic messages were compared as multisets after normalizing relative file/position fields and absolute/truncated module import paths. The original base produced 2,488 diagnostics; the final review snapshot produced 2,485. There are zero added message instances and three removed instances, all inherited TS2737 BigInt-literal diagnostics in `canonicalSerialization.ts`. There are 2,485 remaining inherited diagnostics; this is not a clean TypeScript check.

The previously quoted 2,560 count came from the earlier task-start comparison using `be572625970b6464554df99fd0c6e6a3bb34c09f` as its base and checkout-path-sensitive output. It was not the original BK6 merge-base comparison and is superseded by the exact-base full-message multiset above. After fixing the BK6-attributable TypeScript errors, no BK6-added diagnostic remains in the exact-base comparison.

### Exact-base performance comparisons

All measurements used the same Windows host, Node 24.23.0, identical fixture/test bundles and dependency junctions; one warmup preceded three measured runs per revision. CPU model could not be read from the restricted session. Numbers below are medians across the three measured runs; receipts/results were identical per fixture.

| Fixture / revision | Generation ms | Audit + mandatory replay ms | Standalone replay ms | Sampled peak RSS MiB | Receipt bytes |
|---|---:|---:|---:|---:|---:|
| BK3 20 km, original base da62e83 | 12,285.8 | 38,516.0 | 50,808.2 | 550.4 | 31,929,644 |
| BK3 20 km, review | 3,937.0 | 12,736.9 | 16,402.7 | 211.0 | 31,929,644 |
| BK5 compact 21-stage/42 km, original base da62e83 | 48,835.7 | 124,123.9 | 55,930.7 | 438.0 | 42,049,109 |
| BK5 compact 21-stage/42 km, review | 13,619.4 | 46,493.5 | 20,652.4 | 318.6 | 42,049,109 |

BK3 fixture evidence: 24 riders, 72 ticks, 109 slices, one split and one natural contact; classifications and receipt bytes matched. BK5 evidence: 25 initial riders, 24 continuing riders, 198 ticks; logical SHA-256 matched exactly on both revisions: `21c45faaf59756bc68ec4b8cc2233de1b50a3cb52d33d17a0575dbd7970c7831`. The per-run samples are retained under the task-local `.bk6-final-compare` records. These were controlled comparison fixtures, not additional full-distance acceptance runs.

### Grand Tour retained evidence verification

No Grand Tour was regenerated. The retained directory `.bk6-test-build/bk6-c3a-grand-tour-1796977652348` was read stage-by-stage. All 21 report file byte lengths and canonical report digests matched manifest references; all 21 stage receipt digests matched their stored reports; all 21 ordered `priorSha256` links were continuous. Manifest and completion marker agree on packet SHA-256 `7965fc3d7ee2064df71887c3ead04cd30d387609f98acbe524894d0d9beaa747`, logical tour SHA-256 `ef2370b72841bec400ee18d88e09258590de1c6daa2efd45a679c7b174954368`, 21 stages, 1,597,832,198 logical bytes, and completion time 2026-12-11T08:42:18.695Z. The marker records all independent audits and mandatory physical replays passed. The two native 3,360 km runs, results and performance remain as previously recorded; no rerun was performed.

### Final evidence matrix and verification status

| BK6 requirement | Evidence | Status |
|---|---|---|
| Full-distance 100/150/200-rider stages and explicit BK3/BK4 integration | Owner-native rolling 100/150/200 km results; separate audited 150 km mountain stage above; existing BK4 incidents/equipment tests | Listed fixtures verified |
| 150-rider mountainous mixed-weather 150–200 km race | 150 km, +4,000/-3,800 m, three weather regimes, wet cobbles, physical events, 150/150 classified; independent audit and replay | Verified |
| Selector consistency and exact default/sequential output | Paired 100 km receipts; every receipt field except selector and its dependent digests equal; both audits/replays pass | Verified; selector metadata accounts for 53 bytes |
| Up to eight groups and configured four-contact event bound | Natural eight-group 48-rider control; controlled canonical four-contact saturated tick and fifth-contact rejection | Verified only in the cited natural/controlled scopes |
| Same-tick disjoint/sequential physical contacts | Canonical controlled races with continuation, independent audit, replay and adversarial receipts; four-contact saturation above | Controlled evidence passed; natural mass-start same-tick events remain unproven |
| 3,360 km / 21-stage tour | Two owner-native deterministic runs; retained 21 stage report digests, receipt chain, marker, independent audits/replays | Verified; retained evidence rechecked, no rerun |
| Exact-base BK3/BK5 performance comparisons | One warmup plus three timed runs per revision and identical output hashes/bytes above | Comparison documented; no provisional thresholds were changed |
| TypeScript base comparison | Exact base da62e83 vs final review: 2,488 vs 2,485, 0 added, 3 removed | No BK6-introduced diagnostics; 2,485 inherited remain, not clean |
| Natural same-tick mass-start multiple contacts | No qualifying mass-start race found in the bounded prior evidence | Open; explicitly deferred for owner review |
| BK4 sequential incident chains | Existing mode guard and tests | Fail-closed by design |

Focused verification on the final edited tree: BK2 4/4; BK3 4/4; BK4 4/4; BK5/AH/BH 4/4; BK6 offline controls passed, including saturation, cap rejection and exact paired comparison; canonical hash suite 109/109 legacy and 114/114 streaming equivalence; historical receipt harness 3/3 exact (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). The full 37-suite matrix and production build were not rerun for this final test/doc/type-annotation pass; prior recorded results remain historical evidence. `git diff --check` and committed-tree `git show --check` are run below before commit.

Owner acceptance remains 330/330 and the formal checklist remains 49/60. Final BK6 acceptance is still subject to owner approval because natural mass-start same-tick disjoint and sequential contacts have not been demonstrated. No merge, push, deployment, hosted database access or official engine activation occurred.

### Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6-final.mjs
node .bk6-test-build\bk6-final.mjs --offline-only
node --max-old-space-size=4096 .bk6-test-build\bk6-final.mjs --offline-only --paired-full-distance-100
node --max-old-space-size=4096 .bk6-test-build\bk6-final.mjs --offline-only --full-distance-150 --full-distance-150-mountain
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedGroupPursuitAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk2-final.mjs
node .bk6-test-build\bk2-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3-final.mjs
node .bk6-test-build\bk3-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4-final.mjs
node .bk6-test-build\bk4-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk5-final.mjs
node .bk6-test-build\bk5-final.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCanonicalHashFastPathAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\hash-final.mjs
node .bk6-test-build\hash-final.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-final.mjs
node .bk6-test-build\legacy-final.mjs
git diff --check
git show --check --oneline HEAD
```
#### Exact-base comparison run samples

Each value is `generation / audit+mandatory-replay / standalone-replay ms; sampled RSS MiB`. Rows are three measured runs following one warmup, with identical fixtures and runtime/dependency conditions on each revision.

| Fixture | Revision | Run 1 | Run 2 | Run 3 |
|---|---|---|---|---|
| BK3 20 km | Original base | 12,285.8 / 37,151.0 / 51,221.6; 521.3 | 12,420.0 / 39,071.1 / 51,330.9; 550.4 | 12,158.2 / 38,516.0 / 50,808.2; 564.6 |
| BK3 20 km | Review | 3,937.0 / 12,764.5 / 16,402.7; 210.3 | 3,968.6 / 12,736.9 / 16,830.3; 211.0 | 3,928.0 / 12,465.3 / 16,288.6; 211.1 |
| BK5 compact | Original base | 47,890.0 / 121,028.2 / 55,149.5; 419.7 | 49,223.0 / 124,123.9 / 56,385.7; 438.0 | 48,835.7 / 126,205.9 / 55,930.7; 438.3 |
| BK5 compact | Review | 13,619.4 / 43,941.3 / 19,375.1; 285.9 | 15,045.8 / 46,493.5 / 20,652.4; 324.3 | 12,439.6 / 47,313.3 / 27,941.4; 318.6 |

BK3 receipt bytes were 31,929,644 for every run. BK5 receipt bytes and logical SHA-256 were respectively 42,049,109 and `21c45faaf59756bc68ec4b8cc2233de1b50a3cb52d33d17a0575dbd7970c7831` for every run. The earlier 2,560-diagnostic figure was not the original-base comparison: it came from the prior task-start comparison base `be572625970b6464554df99fd0c6e6a3bb34c09f`; final exact-base results above supersede it.

## Final BK6 owner-native regression and conditional acceptance (2026-12-11)

Owner-approved conditional BK6 acceptance, 2026-12-11: PR #16 merged final owner-tested head `47fd955b8e5f9d76a967b62763b385ed8e63cd59` at `04fdc7c8ce199c2634fbb06508a7c1f39e5a2bb8`. Acceptance ledger commit `e1f953f41f59c4c312edae8521d99b8d12f5e088` records 334/334 distinct accepted native groups (four new BK6 groups within the approved scope; no reruns counted). Final owner-native regression matrix 37/37 and production build/translation exit 0. Natural mass-start same-tick disjoint and sequential contacts remain unproven and expressly deferred by owner approval; controlled canonical evidence and four-contact saturation are accepted only in demonstrated scope. Fifth-event rejection used a rehashed receipt. BK4 incident chains remain fail-closed. TypeScript remains non-clean (2,485 inherited diagnostics, no added messages in exact-base comparison). Formal 49/60 and all master-plan gates unchanged. This supersedes earlier pending-review status/counts below, not the historical test observations. No official engine activation, hosted database operation or deployment authorized.

Owner CMD log records all 37 named suites executing through the final wet-road acceptance suite, final exit code 0, and npm.cmd run build exit 0 (8 languages, 2 strict namespaces, 8 Premium source files audited; nonblocking Browserslist age notice). No additional native groups counted for these reruns. See the accepted BK6 implementation review and native ledger for scoped benchmark and test evidence.

## BL3C tactical model authorization and specification (2026-12-12)

The owner authorized development of bounded synthetic tactical physical models. Added database/reconstruction/worker/043BL3C_TACTICAL_PHYSICAL_MODEL_SPECIFICATION.md. The first end-to-end command is one-tick `effort`: 1.15 rider power and workload multipliers, with group speed response through the cube-root of mean power inside the existing canonical speed path, before existing caps. This is a new synthetic coefficient, not inherited production behavior or physiologically calibrated. The lower reserve carries forward; later speed changes are not guaranteed. Implementation and acceptance remain in progress. Historical command-free receipt/checkpoint contracts must remain byte-identical. Owner acceptance 338/338; formal checklist 49/60.

## BL3C offline synthetic commands, audit and resumable replay (2026-12-12)

Worktree/branch: `.uranius-043bl3-review`, `review/043bl3-resumable-race-state-tactical-commands`; exact BL2 base `47fa31e90c1fca6d69f81d34dd43646d52f3c761`. This section supersedes the earlier BL3C “implementation in progress” status; those lines remain historical authorization evidence.

The BK6 incremental runner now admits five effort-bearing intents in explicit synthetic BK6/BK3 evidence only: `effort`, `attack`, `chase`, `follow`, and `support`. Each applies an evidence-bound 1.01–1.15 multiplier for one tick. The default 1.15 is synthetic. It scales that rider's paid canonical workload once and contributes through the cube root of group mean power before existing terrain, speed and traction restrictions. The engine does not assign speed/position, force breakaways or joins, bypass caps, add free energy, or alter command-free behavior. `attack` is an effort attempt; `chase`/`follow` use only a current physical forward target; `support` targets another same-team active rider in the group. All expire at the tick boundary. A cap can suppress the speed effect witness; energy remains charged and independently checked. Legacy commands `join_breakaway`, `protect`, `hold_position`, `leadout`, `sprint`, and legacy plan-following remain unsupported/rejected.

Submission returns accepted/rejected status and a reason. Accepted requests persist as pending checkpoint state and produce an applied transcript record only when executed. The completed physical receipt records applied outcomes, not rejected submissions; there is no durable/global rejected-command log. This is explicitly offline and synthetic, with no production authentication or multiplayer/durable locking claim.

The independent BK2/BK3 path checks synthetic owner/team/rider/race binding, intent eligibility, command sequence and one-rider-per-tick conflict rules, pre-state, ordered canonical group speed response, actual speed witness when not capped, per-rider effort witness, per-slice workload, energy debit, terminal reserve and subsequent reserve continuity. Mandatory deterministic replay resubmits requests rather than trusting claimed outcomes. Rehashed forged effect/workload receipts are rejected. Checkpoint v2 binds model via frozen evidence, pending commands, applied record history, sequence/ID and rider/tick duplicate-prevention state; v1 remains in use for command-free sessions. Tests include pending and applied commands across repeated checkpoint restores and a fresh local Node process.

**Acceptance and regressions observed:** BL3A incremental session passed; BL3B checkpoint/resume passed (including fresh-process exact hash); BL3C.1 contract passed **4/4**; BL3C physical/checkpoint suite passed **8 assertions/groups**. BK1 combined terrain/weather **4/4**; BK2 group pursuit **4/4**; BK3 crosswind/echelon **4/4**; BK4 incident/equipment **4/4**; BK5 multistage **4/4**; BK6 full-scale focused controls passed; BL1 bridge **4/4**; BL2 lifecycle **4/4**; 043N frozen readiness **6/6**. Historical hashes remain exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. All these operations were offline and synthetic. No full-distance benchmark or Grand Tour was repeated.

`npm.cmd run build` exited **0** and translation validation passed (8 languages, 2 strict namespaces, 8 Premium source files); only the existing nonblocking stale Browserslist database notice appeared. Exact-base TypeScript used compiler **5.9.3**, Node **24.23.0**, `tsconfig.json`, identical dependency junctions, `--max-old-space-size=8192 --noEmit --pretty false --incremental false --noErrorTruncation`; base `47fa31e90c1fca6d69f81d34dd43646d52f3c761` and review each had **2,485** diagnostics (exit 2). Complete normalized multiline diagnostic multiset comparison: **0 added, 0 removed**; changed BL3 files: **0 diagnostics**. The project is not TypeScript-clean; all 2,485 are inherited. The earlier **107** count was the scoped BL2 dependency-closure check; it is not comparable to the later full-project count of 2,485. Both are inherited-diagnostic reports at different scopes, not a 2,378-error regression.

Whitespace `git diff --check` passed. No source was pushed or merged; no hosted resource, production database or official race path was contacted. Owner acceptance remains **338/338** and formal master checklist remains **49/60** pending owner review. Remaining limitations: synthetic unauthenticated owner mapping; no durable rejected-command log; no live multiplayer synchronization, durable cross-process storage/locking, production command authentication, official classification or engine activation. Unsupported tactical intents listed above remain closed. Historical command-free receipts and checkpoint schemas/hashes remain exact.

### Windows CMD reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl3-review
if not exist .bl3-build mkdir .bl3-build
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6TacticalCommandContractAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3c1-contract.mjs
node .bl3-build\bl3c1-contract.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6TacticalEffortAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3c-effort.mjs
node .bl3-build\bl3c-effort.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6IncrementalSessionAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3a.mjs
node .bl3-build\bl3a.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6CheckpointAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3b-checkpoint.mjs
node .bl3-build\bl3b-checkpoint.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bk6.mjs
node .bl3-build\bk6.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\legacy-hashes.mjs
node .bl3-build\legacy-hashes.mjs
npm.cmd run build
```

## BL3C command-decision checkpoint hardening (2026-12-12)

Closed the remaining session-history gap found during final review. Tactical sessions now retain an ordered, defensive-copy decision journal with `accepted`, `rejected`, and `applied` states. Rejections store a bounded reason and safe command identity metadata, but never alter physical state or enter the completed physical receipt. Accepted decisions transition to applied only when the canonical BK6 tick records the independently audited command effect. Checkpoint v2 serializes this journal and validates ordinal continuity, accepted submission identity/timing, pending-versus-applied lifecycle state and exact correspondence with the physical command transcript. The journal is capped at 8,192 entries; requests after capacity are rejected as `decision_history_limit`. Command-free checkpoint v1 and command-free receipt hashes are unchanged. This is local checkpoint state, not hosted durable storage.

**Latest verification:** BL3C effort/command acceptance passed **8/8** assertions, including retained rejection outcomes, accepted-to-applied transition, pending and applied history across restoration, fresh Node-process resume, and rehashed decision-journal forgery rejection. BL3A passed 4/4; BL3B checkpoint acceptance passed all groups; BL3C.1 passed 4/4. BK1 terrain/weather 4/4, BK2 pursuit 4/4, BK3 crosswind/echelon 4/4, BK4 incident/equipment 4/4, BK5 multistage 4/4, BK6 focused controls passed, BL1 bridge 4/4, BL2 lifecycle 4/4, and 043N readiness 6/6. Historical receipt hashes remain exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. No full 37-suite matrix or expensive full-distance benchmark was repeated in this final refinement.

`npm.cmd run build` exited **0** and translation validation passed (8 languages, 2 strict namespaces, 8 Premium files); only the existing stale Browserslist data notice appeared. Exact-base full-project TypeScript comparison used base `47fa31e90c1fca6d69f81d34dd43646d52f3c761`, TypeScript **5.9.3**, Node **24.23.0**, identical `tsconfig.json` and dependency junctions, and an 8 GiB heap. Base and review each reported **2,485 diagnostics** (exit 2); normalized full multiline diagnostic multisets had **0 added and 0 removed**, and changed BL3 files had **0 diagnostics**. The project is not TypeScript-clean; these diagnostics are inherited. The earlier 107 count was a scoped BL2 dependency-closure comparison, not the full-project diagnostic scope.

Working tree remains on `review/043bl3-resumable-race-state-tactical-commands`; changes are local and unmerged. Owner acceptance remains **338/338**, formal checklist remains **49/60**. No hosted resources, production systems, original game, deployment, push or merge were used. Remaining limits: synthetic unauthenticated owner mapping; local bounded checkpoint journal only; no distributed durability/locking, production authentication, live multiplayer or official race authority; legacy order names outside the five admitted intents remain unsupported.

For BL3C decision-journal verification, run the focused command bundle above. The full TypeScript comparison was run with the following PowerShell-equivalent commands from the review worktree (the diagnostic exit code 2 is expected because the project inherits diagnostics):

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl3-review
node --max-old-space-size=8192 C:\Users\Aleks\AppData\Roaming\npm\node_modules\typescript\bin\tsc --noEmit --pretty false --incremental false --noErrorTruncation
```

The exact-base side used the same command with the working directory set to `C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl3a-base`; both outputs were compared as normalized complete diagnostic multisets.

## BL3 final acceptance review and full regression matrix (2026-12-12)

On the existing BL3 branch, the final command/session implementation was reviewed against the BL3A/B/C requirements. Supported command scope is explicitly listed in `043BL3_RESUMABLE_STATE_COMMANDS_IMPLEMENTATION_REVIEW.md`: `effort`, `attack`, `chase`, `follow`, and `support` are available only in the synthetic offline BK6/BK3 path through one paid effort model. The inherited `join_breakaway`, `protect`, `hold_position`, `leadout`, `sprint`, and live plan-following commands remain unsupported. All command requests require frozen synthetic ownership, exact race/stage/rider binding, tick-boundary validity, unique sequence and no duplicate actor/tick command. Command outcomes and checkpoint limits are documented; no production authentication or durable hosted command log is claimed.

The requested inherited regression matrix completed **37/37 PASS** on 2026-12-12. Its exact fixed 37 test names are listed in the BK4/BK5 implementation review and reproducible with the matrix command below. BL3A passed 4/4; BL3B checkpoint/resume and fresh-process controls passed; BL3C.1 passed 4/4; BL3C physical/checkpoint suite passed 8/8. Additional focused acceptance results: BK1 4/4, BK2 4/4, BK3 4/4, BK4 4/4, BK5 4/4, BK6 focused controls passed, BL1 4/4, BL2 4/4, 043N 6/6. Historical receipt hash controls passed 3/3 exactly: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`.

### Full-distance command-free and command-driven session sample

The existing 100-rider/100-km BK6 fixture passed its full independent audit and deterministic replay. A separate opt-in session run checkpointed at tick 260 and verified exact command-free receipt equality. The command-driven session submitted one effort command at the checkpoint boundary, restored, applied it once, passed independent full receipt audit plus mandatory replay, and matched a separate deterministic replay. It completed with all 100 classified riders over 522 ticks.

| Measurement | Command-free incremental | One effort command, incremental/resumed |
|---|---:|---:|
| End-to-end generation including checkpoint/restore | 7,305.0 ms | 7,403.5 ms |
| Checkpoint creation | 1,508.7 ms | 1,257.9 ms |
| Restore | 1,222.8 ms | 1,607.0 ms |
| Post-restore suffix and finalization | 4,073.5 ms | 3,814.1 ms |
| Checkpoint JSON bytes | 35,989,970 | 35,991,183 |
| Independent audit plus mandatory replay | baseline receipt already independently audited | 20,501.7 ms |
| Standalone deterministic replay | baseline full-stage replay recorded above | 4,064.0 ms |

The same process reported sampled peak RSS of 1,298 MiB and final heap of 1,087.6 MiB while retaining several full-distance receipts/checkpoints; this aggregate sample is not an isolated per-run peak. The command-free full-stage fixture reported 5,676.4 ms generation, 21,083.1 ms audit plus mandatory replay, 4,726.7 ms standalone replay and a 59,213,740-byte receipt in this run. No 150/200-km command-driven benchmark was repeated; earlier owner-native command-free full-distance benchmarks remain the applicable recorded evidence. No Grand Tour was rerun.

The first performance-harness attempt exposed a fixture timing assertion: it expected a command to remain pending although it had already crossed its application tick. The harness was corrected to submit at the tick-260 checkpoint boundary; the rerun passed, preserving the intended pending-command restoration check. This was a test-harness correction, not an engine failure.

`npm.cmd run build` exited 0; translations passed for 8 languages, 2 strict namespaces, and 8 Premium files. Committed-tree whitespace verification passed. Exact-base TypeScript 5.9.3 comparison remains **2,485 diagnostics on base and review**, with zero normalized additions/removals and zero diagnostics in changed BL3 files. Full-project TypeScript is not clean; the diagnostics are inherited. Owner acceptance remains **338/338** and the formal checklist remains **49/60**. Conditional BL3 owner acceptance is authorized by the owner after these gates. The branch is being prepared for the expressly authorized PR/merge; no deployment or hosted operation occurred.

### Windows CMD: BL3 focused, 37-suite matrix, and optional session benchmark

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl3-review
if not exist .bl3-build mkdir .bl3-build
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6TacticalEffortAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3c-effort.mjs
node .bl3-build\bl3c-effort.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6TacticalCommandContractAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3c1-contract.mjs
node .bl3-build\bl3c1-contract.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6IncrementalSessionAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3a.mjs
node .bl3-build\bl3a.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6CheckpointAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bl3b-checkpoint.mjs
node .bl3-build\bl3b-checkpoint.mjs --offline-only
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\bk6.mjs
node .bl3-build\bk6.mjs --offline-only
node .bl3-build\bk6.mjs --offline-only --full-distance-100 --bl3-session-performance-100
call ..\.uranius-043bl1-review\node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bl3-build\legacy-hashes.mjs
node .bl3-build\legacy-hashes.mjs
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```


## 043BL.4C/D final offline verification (2026-12-13)

BL3 final acceptance was verified on the existing merged base: PR #19, `f78f2546a88c91f29d21d22024b102d2ab1803cc`. The BL3 tactical support matrix in `043BL3_RESUMABLE_STATE_COMMANDS_IMPLEMENTATION_REVIEW.md` was reviewed. Five intents (`effort`, `attack`, `chase`, `follow`, `support`) are supported only in explicit synthetic BK6/BK3 sessions with a paid one-tick effort model, independently audited movement/workload and checkpoint-v2 recovery. `attack` is not a guaranteed breakaway; chase/follow do not force contact; support grants no free energy/shelter. Legacy `join_breakaway`, `protect`, `hold_position`, `leadout`, `sprint`, and live team-plan commands remain unsupported. Synthetic owner maps are not production authentication.

BL4C provides `AuthoritativeLiveRacePanel.tsx`, a browser-safe ordered-delta replica, a local loopback-only HTTP owner over the canonical BL4A/BK6 session, and a synthetic two-manager browser preview. UI values come from the authoritative snapshot. It shows positions, group membership, speed, energy, progress, events, incidents, provisional finishers, command feedback and reconnect status. It reports fatigue and time-gap seconds as unavailable; distance gaps are derived from authoritative group positions. Only a manager's own synthetic team riders can request increased effort, and server-side hub/BK6 checks remain authoritative. The legacy/Supabase race-detail route is intentionally not wired to unauthenticated synthetic state.

BL4D composes the owner, hub and browser replica. Acceptance covers simultaneous managers/commands, deterministic ordering, unauthorized riders, duplicate/conflicting requests, missed/duplicated/reordered events, disconnect/reconnect, bounded event-journal snapshot recovery, interruption/checkpoint restoration, stale worker fencing, command persistence, client convergence, and completed receipt verification. The interrupted/restored command-driven receipt exactly matched the uninterrupted run and passed independent BK6 audit plus mandatory replay.

**Final test evidence:** BL4A, BL4B, BL4C SSR/UI, BL4C loopback HTTP, and BL4D all passed. The full fixed offline regression matrix passed **37/37**. BL3A incremental session, BL3B checkpoint, BL3C.1 contract, BL3C.2/.3 paid effort, BK6 focused controls, BL1 bridge, BL2 lifecycle, 043N readiness and historical receipt hash controls passed. Historical hashes were exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. `npm.cmd run build` exited 0; translations passed (8 languages, 2 strict namespaces, 8 Premium files). The existing stale Browserslist data warning is informational. `git diff --check` passed.

TypeScript 5.9.3 exact-base comparison used base `f78f2546a88c91f29d21d22024b102d2ab1803cc`, Node `v24.23.0`, identical `tsconfig.json`, dependency junction and `--max-old-space-size=8192 --noEmit --incremental false --pretty false --noErrorTruncation`. Base and review each exited 2 with **2,485 diagnostics**; full normalized file/code/message multisets had **0 added and 0 removed**, and changed BL4 files had 0 diagnostics. This is diagnostic parity, not a clean full-project TypeScript build. Inherited diagnostics include unavailable `vitest` declarations.

A previous headless Edge DOM render of the loopback preview passed and is recorded in the BL4C review. The final repeated headless Edge launch returned exit 21 without producing DOM; no claim is made that this repeated browser check passed. The current SSR/UI and real HTTP integration tests did pass. No full-distance race benchmark was repeated because BL4 changed orchestration/synchronization/UI only, not the BK6 physics or receipt path. No hosted database, deployment, production application, official results or financial effects were accessed or changed. Owner acceptance remains **338/338**; formal master checklist remains **49/60**.

### Windows CMD: BL4 focused verification

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bl4-review
if not exist .bl4-build mkdir .bl4-build
call node_modules\.bin\esbuild.cmd tests\uraniusBL4AuthoritativeExecutionAcceptance.ts --bundle --platform=node --format=cjs --target=node24 --outfile=.bl4-build\bl4a.cjs
node .bl4-build\bl4a.cjs
call node_modules\.bin\esbuild.cmd tests\uraniusBL4MultiplayerSyncAcceptance.ts --bundle --platform=node --format=cjs --target=node24 --outfile=.bl4-build\bl4b.cjs
node .bl4-build\bl4b.cjs
call node_modules\.bin\esbuild.cmd tests\uraniusBL4LiveInterfaceAcceptance.tsx --bundle --platform=node --format=cjs --target=node24 --jsx=automatic --outfile=.bl4-build\bl4c-ui.cjs
node .bl4-build\bl4c-ui.cjs
call node_modules\.bin\esbuild.cmd tests\uraniusBL4LocalServerAcceptance.ts --bundle --platform=node --format=cjs --target=node24 --outfile=.bl4-build\bl4c-http.cjs
node .bl4-build\bl4c-http.cjs
call node_modules\.bin\esbuild.cmd tests\uraniusBL4MultiplayerRecoveryAcceptance.ts --bundle --platform=node --format=cjs --target=node24 --outfile=.bl4-build\bl4d.cjs
node .bl4-build\bl4d.cjs
npm.cmd run build
git diff --check
```

The fixed 37-suite matrix is reproduced by the interactive CMD `for %F in (...)` list documented in the BK6 implementation review and above in this report. Exact-base TypeScript reproduction (run from each worktree with the same global TypeScript 5.9.3 path):

```cmd
node --max-old-space-size=8192 "%APPDATA%\npm\node_modules\typescript\bin\tsc" --noEmit --incremental false --pretty false --noErrorTruncation --project tsconfig.json
```


## First local playable sandbox, BL5/BL6 accelerated review (2026-12-13)

Work is on `review/043bl5-bl6-playable-sandbox`, based on exact BL4 main merge `c65fee2eb4ef92174f2d3d8158078834ab437b0e`. BL4 was already merged to main at that base (PR #20); this task has not pushed or merged new work. No hosted database, production service, original game, external credential, deployment or official result path was accessed.

The new Windows startup wrapper builds and serves the local-only app at `http://127.0.0.1:4179/`. It seeds two isolated synthetic managers on a clean local SQLite database. First-run credentials are random and printed once in the local terminal, then stored only as scrypt hashes. Each manager owns ten synthetic riders; the race requires 2–10 riders from both teams. The owner can observe the shared authoritative BK6 state and exercise Effort, Attack, Chase, Follow and Support. The race uses a 4 km mixed rolling/mountain/wet-cobble course. Tick advancement is explicit; it is not wall-clock automated race scheduling. Fatigue and time-gap seconds show unavailable, not fabricated. Distance separation is based on authoritative positions.

New offline tests: **8/8 pass** (`uraniusPlayableSandboxStore`, `uraniusPlayableSandboxResults`, `uraniusPlayableSandboxHttp`). The HTTP integration covers two-manager isolation, anonymous denial, roster selection, shared start, a physical effort command, cross-manager command rejection, persisted checkpoint restore after server restart, queued command application exactly once, stale tick rejection, independent BK6 completion audit/replay, idempotent finalization, balanced synthetic ledger postings and logout/session replay rejection. A separate child-process test kills the actual Node process after a command is queued, waits for bounded worker lease expiry, restores from SQLite in a new Node process, and verifies that the command remains pending and is applied once.

Initial manager identity creation is atomic: a new store test deliberately introduces a second-account balance conflict and verifies rollback leaves no partially created manager or opening balance. The offline three-stage BK6 accounting wrapper was run successfully: 2 km per stage, starters 24/23/23, one actual OTL, finishers 23/23/23, stage modes BK4 then BK3/BK3, independent audits/replays passed, and the stored-stage evidence verifier accepted all three stages. Singleton continuation controls also passed at 2/1/1 and 1/1/1. This CLI scenario is separate from the single-day interactive page.

Verified in this review: BL4A/B/C/D focused suites passed; BL3A/B/C.1/C.2/.3, BL1/BL2 and 043N focused acceptance passed; 043N passed **6/6**. The previously run offline regression matrix passed **37/37**. Historical hashes were exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. `npm.cmd run build` exited **0**; translations passed for 8 languages, 2 strict namespaces, and 8 Premium files. Existing stale Browserslist data warning is informational. `git diff --check` passes after the `.gitignore` line-ending correction.

The local financial ledger uses explicitly synthetic policy `synthetic_local_playtest_financial_v1`, including the playtest opening credit and payout distribution. The exact original prize rules are not established by the available source evidence. Therefore the financial display is a local demonstration only: BL5 is not claimed complete/accepted, the amounts are not production values, and no official financial/result authority is implied. Similarly, the current interactive lifecycle is one single-day race; the existing offline 3-stage BK6 accounting acceptance scenario is available separately through `scripts/run-uranius-multistage-test.cmd`, but there is no interactive multistage owner UI yet.

Full-project TypeScript is not represented as a clean build. Exact-base TypeScript 5.9.3 comparison used base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node `v24.23.0`, identical `tsconfig.json`, shared `node_modules` junction, and `--max-old-space-size=8192 --noEmit --incremental false --pretty false --noErrorTruncation`. Base and review both exited 2 with **2,485 diagnostics**. The complete normalized file/code/message multisets have **0 additions and 0 removals**; changed-file diagnostics for the modified panel, session/hub and playable runtime are **0**. Normalization removes line/column positions and worktree-specific absolute roots while preserving complete diagnostic messages and multiplicity. This is diagnostic parity, not a clean typecheck. Formal checklist remains `49/60`; owner acceptance remains `338/338`. This implementation is unmerged and unpushed pending review.

### Windows CMD quick start and test scenario

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
call scripts\start-uranius-playable-sandbox.cmd
```

Open `http://127.0.0.1:4179/`; use `manager-a` or `manager-b` with the first-run password printed in the startup terminal. Save it privately. Select and lock 2–10 riders; both teams must lock before starting. Advance ticks, try the five command controls, complete the race and inspect results/credits. Stop the foreground server with Ctrl+C. For the existing multistage offline accounting scenario:

```cmd
call scriptsun-uranius-multistage-test.cmd
```

## 2026-12-13 playable sandbox acceleration follow-up

Branch `review/043bl5-bl6-playable-sandbox`, base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, based on acknowledged prior sandbox HEAD `4271c1c9abbc16947bc92e96a9e0a9d2d6abcd0e`. Existing 4 km quick race/account/persistence path remains default and passed full completion, independent audit/replay, and synthetic result/ledger integration in the pre-existing local HTTP test. A root double-click launcher `START_URANIUS_PLAYABLE_SANDBOX.cmd`, realistic-race launcher, and guarded backup-before-reset tool were added.

The BK6 input builder now supports `quick` 4 km, `flat` 100 km default, `mountain` 160 km default, and `mixed` 140 km default mass-start road packets; non-quick distance is bounded 100..250 km. These use the existing BK6/BK3 runner, existing 30-second ticks, physical weather/surface/terrain calculations and same receipt/audit path. For each of the four profiles the new offline config test validated complete profile, terrain, material, road-geometry, road-width and weather schedules and executed one actual physical tick in the incremental runtime. This does **not** claim a full-distance finish, full-receipt audit/replay, long-race performance result or financial reconciliation for any new long profile. A server-owned timer can persist ticks at 250..10,000 ms per physics tick; zero retains manual tick debugging. The HTTP test observed a versioned state/checkpoint advance without a browser `/api/tick` request. Existing abrupt-process restart/queued-command recovery test still passes.

Reset safety: the new reset acceptance refuses while its specified loopback port is listening and rejects a DB with mismatched project/schema identity before prompting. On acceptance it checkpoints WAL, copies and verifies SQLite integrity and project identity of a unique backup under `.uranius-local\backups`, then removes only the pinned local database and its sidecars. Cancel preserves the original store. No current owner database was reset. Test stores were created in unique ignored test directories and removed after verification.

Focused local results after this change: **12/12 pass** across scenario config/first-tick, reset, store, results, full two-manager HTTP race, and abrupt child-process recovery. The existing quick HTTP race completed with independent BK6 audit/replay and idempotent finalization. Local UI/runtime bundle build passed. `npm.cmd run build` exited **0** and translation validation passed (8 languages, 2 strict namespaces, 8 Premium files); stale Browserslist data notice is informational.

Read-only financial/source evidence reconciliation: archived 032/037/038 reviews establish the available original GC/points/team rules, road finish points, one-day bonus suppression, plus an owner-private exact configuration artifact (ten categories, 40 prize buckets, 281 ranking rows, tax configuration, SHA-256 `22be0d2731882aa90f970c30db008a99a9564d32361f2f3e01139a2cb4f64650`). That 13,541-byte private snapshot is not in this checkout, and the archived files inspected here do not contain the ordinary award-generator/payment function bodies or per-race fund data. The copied youth prize SQL applies only to youth competitions. The 038 adapter already refuses to proceed without the exact snapshot. We therefore did not guess or apply a purported original prize/tax policy. Current local opening credits, prize amounts and finance postings remain labeled `synthetic_local_playtest_financial_v1`. BL5 financial acceptance remains blocked pending the pinned policy artifact and complete verified ordinary payout semantics. No production service or database was queried.

Still unsupported and explicitly refused: ITT (no staggered-start physical contract); interactive multistage manager UI/session (existing 3-stage acceptance command is offline accounting only); fatigue and time-gap seconds (UI says unavailable). Supported commands remain Effort, Attack, Chase, Follow and Support. No owner acceptance, checklist, production or official authority status changed: owner **338/338**, formal checklist **49/60**. The complete 37-suite matrix and full exact-base TypeScript comparison have not been rerun for this partial implementation; previous clean parity is not claimed for these new changes. Long-distance races were not completed in this assignment.

### Current Windows CMD handover

Quick, manual 4 km fallback:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
START_URANIUS_PLAYABLE_SANDBOX.cmd
```

Realistic road profile (interactive choice among flat/mountain/mixed/quick):

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
call scripts\start-uranius-realistic-sandbox.cmd
```

Open `http://127.0.0.1:4179/`. Sign in as `manager-a` or `manager-b`; on first initialization the terminal prints that account's random password once, which must be saved privately. Each manager selects 2..10 riders from their own synthetic ten-rider roster; both must lock before the shared race starts. Use the supported command menu and observe authoritative position/speed/energy/group/events. Quick mode advances manually; realistic mode defaults to server-side tick playback at 1000 ms, configurable in the launcher. Ctrl+C stops the foreground service. Restart using the same launch command to recover the existing local SQLite race/checkpoint. To erase/reset all local scenarios and rotate credentials, stop the server, run `call scripts\reset-uranius-playable-sandbox.cmd`, and type `RESET LOCAL PLAYTEST DATA`; verify the printed backup path before restarting.

### Reproduce exact-base TypeScript diagnostic parity

The recorded base worktree was detached at the exact review base, and its `node_modules` directory was a junction to the same dependency tree used by review.

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
git worktree add --detach .uranius-local\typescript-base c65fee2eb4ef92174f2d3d8158078834ab437b0e
mklink /J .uranius-local\typescript-base\node_modules ..\.uranius-043bl1-review\node_modules
pushd .uranius-local\typescript-base
node --max-old-space-size=8192 "%APPDATA%\npm\node_modules\typescript\bin\tsc" --noEmit --incremental false --pretty false --noErrorTruncation > ..\typescript-base-diagnostics.txt 2>&1
popd
node --max-old-space-size=8192 "%APPDATA%\npm\node_modules\typescript\bin\tsc" --noEmit --incremental false --pretty false --noErrorTruncation > .uranius-local\typescript-review-diagnostics.txt 2>&1
node scripts\compare-uranius-diagnostics.mjs .uranius-local\typescript-base-diagnostics.txt .uranius-local\typescript-review-diagnostics.txt .uranius-local\typescript-base .
```

Final verification refresh after hardening the scenario allow-list and waiting for any automatic tick before graceful close: local runtime/UI build and sandbox tests **12/12 pass**; BL4A/B/C UI/C HTTP/D focused acceptance **5/5 pass**; historical BK2/BK3/BK4 hashes **3/3 exact** (`72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`); `npm.cmd run build` exited **0** with translation checks passing. Exact-base TypeScript 5.9.3 comparison at base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node v24.23.0, same config/dependencies and 8 GiB limit: **2,485 base / 2,485 review**, normalized additions **0**, removals **0**, changed-file diagnostics **0**. Both tsc invocations exit 2 due inherited diagnostics; this is parity, not a clean typecheck. The first review pass identified two TS2339 errors in the new UI state contract; those were corrected before the final comparison. The complete 37-suite matrix was not repeated for this partial follow-up, and BL5/BL6 mandatory final acceptance has not passed. Natural/long full-distance benchmarks and the Grand Tour were not run.

Final regression update: after the playable scenario/runtime changes, the complete inherited 37-suite offline physical matrix was rerun and passed **37/37**. This supersedes the earlier sentence above stating that the matrix was not repeated. The new realistic scenarios remain first-tick-only evidence; the update does not establish full-distance completion or acceptance.

## 2026-12-14 - full-distance private playable races

An explicit opt-in test used the real 20-rider playable roster and the canonical BK6/BK3 engine for all requested routes. Each direct full receipt passed `auditCombinedFullScaleReceipt`, which includes deterministic replay. A second incremental path applied an actual one-tick effort command, advanced with the authoritative BL4 owner/hub, interrupted at at least 50% progress, restored from the versioned checkpoint and finished with exact receipt equality against the uninterrupted direct receipt. A batch-16 execution also produced the same receipt as batch-1. All 20 riders were classified on each stage and two manager clients polled the ordered event stream.

| Scenario | Distance | Ticks / splits / contacts / incidents | Classification | Receipt bytes | Direct generation | Independent audit + replay | Checkpoint bytes / restore | Two-client event bytes / poll p50 | Sampled peak RSS / heap |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Flat | 150 km | 716 / 2 / 0 / 0 | 20/20 | 20,160,887 | 1,474.7 ms | 3,971.5 ms | 9,742,097 / 849.4 ms | 4,899,522 / 0.092 ms | 409.2 / 264.4 MiB |
| Mountain | 160 km | 817 / 3 / 0 / 0 | 20/20 | 24,263,347 | 1,671.1 ms | 3,979.1 ms | 12,066,128 / 1,127.1 ms | 5,742,586 / 0.099 ms | 863.2 / 683.3 MiB |
| Mixed | 180 km | 875 / 3 / 0 / 0 | 20/20 | 25,799,421 | 1,945.2 ms | 4,150.4 ms | 12,303,991 / 1,078.8 ms | 6,106,996 / 0.080 ms | 1,004.0 / 717.1 MiB |

Memory figures are maxima sampled at tick boundaries and are not OS-polled peak RSS. Synchronization figures are local hub poll CPU and serialized event bytes, not browser/network throughput. No race produced a contact or incident in these scenarios. The test did not wait for multihour full-distance autoplay at two wall-clock cadences; it proved batch-1/batch-16 physical receipt invariance. The existing HTTP autoplay test observes server-driven progression at 250 ms, and playback scheduling remains outside frozen physics evidence.

Reproduce from Windows CMD:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
node_modules\@esbuild\win32-x64\esbuild.exe .\tests\uraniusPlayableFullDistanceAcceptance.ts --bundle --platform=node --format=esm --outfile=.uranius-local\uraniusPlayableFullDistanceAcceptance.mjs
node --max-old-space-size=4096 .uranius-local\uraniusPlayableFullDistanceAcceptance.mjs --full-distance-opt-in
```

This continuation leaves earlier quick-race and source-policy observations intact. The original financial snapshot is still unavailable, ITT and interactive tours remain unsupported, fatigue and actual seconds gaps remain unavailable, and no BL5/BL6 acceptance or checklist PASS is claimed.

## 2026-12-14 follow-up verification and original-policy source review

The focused local sandbox suite passed **12/12**. Production build and translation validation passed when run with access to the isolated worktree's local dependency junction. Historical receipt hashes passed **3/3**: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. The previously run full-distance opt-in completed for all three profiles, and the complete 37-suite offline physical matrix passed earlier in this continuation. No physics/runtime source changed after those runs; this follow-up added the full-distance acceptance source and documentation. `git diff --check` passes after normalizing only appended line endings.

The original-finance review was refined after locating ordinary award adapter-plan and wrapper definitions in the baseline SQL archive. It now distinguishes those guarded orchestration bodies from missing canonical award/payment dependencies and missing authoritative private configuration/input rows. The archived source does not contain a definition of `generate_race_prize_awards_v1`; repository search found references and ACL statements only. No ordinary payout values or taxes were inferred from youth-specific migrations. See `database/reconstruction/worker/043BL5_ORIGINAL_FINANCIAL_POLICY_EVIDENCE_GAP.md`.

Exact-base TypeScript 5.9.3 diagnostic comparison was rerun after adding the full-distance test source. On base `c65fee2eb4ef92174f2d3d8158078834ab437b0e` and review, under Node `v24.23.0`, identical dependencies/configuration and `--max-old-space-size=8192 --noEmit --incremental false --pretty false --noErrorTruncation`, each side produced **2,485 diagnostics** and exited **2**. Full normalized diagnostic multiset comparison: **0 added, 0 removed**, changed-file diagnostics **0**. This confirms parity only; full-project TypeScript remains non-clean.

The sandbox remains single-day only. Interactive multistage UI, ITT, a verified legacy fatigue metric and original-rule financial settlement remain outstanding. Formal checklist stays **49/60** and owner acceptance stays **338/338**; no BL5/BL6 PASS is claimed.

## 2026-12-14 observed live time gaps

BL4 group `gapSeconds` is now derived from canonical movement history: for the current following group's position, interpolate the recorded physical leader trajectory crossing and report `current race second - crossing second`. The hub does not extrapolate speed; if no matching validated path crossing exists, the value remains `null` and the UI presents it as unavailable. Only compact movement slices are retained, pruned behind the earliest active group; restored sessions seed that history from the validated BK6 checkpoint. Physics receipts and their hashes are unchanged.

Acceptance: a real 20-rider, 4 km quick race generated 23 ticks and 46 separated-group time-gap samples. Each reported value matched an independent interpolation over the final independently audited receipt. The test interrupted after an observed gap, restored from the BK6 checkpoint into a new owner and hub, verified identical group/gap projection, completed the race and passed full independent receipt audit/replay. Separate numeric controls cover endpoint, interpolation, unrelated rider, future crossing and unavailable path. BL4 sync 2-manager, recovery, authoritative execution and BL1 bridge suites passed; playable sandbox suite passed 12/12; production build and translation validation passed.

The 20-rider 150/160/180 km execution was rerun once to sample hub/history cost (one canonical simulation, mandatory audit/replay, checkpoint restore, and two clients). Runs again had 20/20 finishers and 2/3/3 splits, with zero contacts/incidents; receipts remained byte-identical to their prior sizes. Post-change synchronization samples: flat 4,935,770 event bytes, poll p50 0.067 ms, total 48.9 ms, sampled RSS/heap 432.0/264.3 MiB; mountain 5,801,502 bytes, 0.106 ms, 125.3 ms, 889.5/694.6 MiB; mixed 6,163,932 bytes, 0.078 ms, 84.1 ms, 981.8/761.7 MiB. Receipt sizes were 20,160,887 / 24,263,347 / 25,799,421 bytes. Timings vary between runs and remain local process measurements; RSS is sampled at ticks, not OS-polled. Full race generation/audit measurements and all prior metrics are in the full-distance table above. No 100–200 rider full-distance claim is made.

Fatigue is still unavailable. This metric is an observed elapsed split-time from recorded paths and is not the legacy game fatigue metric or a prediction of future time loss. Final exact-base TypeScript 5.9.3 comparison used base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node `v24.23.0`, identical dependencies and configuration, and an 8 GiB heap. Base and review each produced 2,485 diagnostics (exit 2); the complete normalized multiset had 0 additions and 0 removals, and changed-file diagnostics were 0. This is diagnostic parity, not a clean full-project TypeScript build. The focused observed-gap tests passed, historical BK2/BK3/BK4 receipt hashes remained 3/3 exact, production build and translation validation passed, and `git diff --check` passed.

## 2026-12-14 interactive three-stage and single-manager AI prototype

Added selectable `tour3` and `quick-ai` local scenarios to the existing sandbox server and launcher. The three-stage event creates three separate scheduled race identities, uses the existing 4 km BK6 race/runtime and BL4 command path per stage, persists each stage receipt/checkpoint/finalization to the local SQLite store, advances automatically to the adjacent stage, copies preparation transactionally, and renders stage results plus cumulative GC, points, mountain points and team classification projections where source-derived stage rows exist. Completed stages use the existing audited finalization path. A deterministic local AI roster is preselected and submits an actual audited `attack` command at bounded tick intervals; server-side ownership rejects the human manager from preparing or commanding the AI team. The existing two-manager scenario remains available.

Focused HTTP acceptance passed: **13/13** existing local store/results/config/reset/HTTP tests, including a DNF carryover control. New `tests/uraniusPlayableTourAiAcceptance.mjs` passed: all three stages completed with per-stage tactical command, independent receipt audit/finalization, checkpoint recovery after server process restart during stage 2, complete event GC; the single-human quick race completed against AI, observed an applied AI tactical command in the BK6 receipt, and rejected the human's attempted AI-team preparation. After the final server/store/UI edits, the new integration test passed again. The local runtime/UI bundle build, `npm.cmd run build` (including translation validation), and `git diff --check` passed. The full 37-suite matrix and exact-base TypeScript comparison have not been repeated for this latest multistage/AI change.

TypeScript was rerun for review with TypeScript **5.9.3**, Node **24.23.0**, `--max-old-space-size=8192 --noEmit --incremental false --pretty false --noErrorTruncation`; it exited **2** with **2,485 diagnostics**. Compared against the retained exact-base `c65fee2eb4ef92174f2d3d8158078834ab437b0e` diagnostic output generated with the same configuration/dependency closure, the normalized diagnostic multiset had **0 added / 0 removed**; the changed sandbox TSX fixture had **0 diagnostics**. This is diagnostic parity, not a clean typecheck. The complete 37-suite matrix remains unrerun for this partial feature.

Stage carryover now derives eligible riders from persisted `stage_results.status='finished'`; DNF/DNS/OTL statuses are excluded from the following roster and selected list, and the next-stage admission fails closed if either team has fewer than two eligible riders or selected finishers. The short fixture completed all selected riders, so the exclusion branch is code-reviewed but no actual OTL/DNF event was generated in this acceptance run. The playable results projection currently labels absent classified finishers as DNF; it does not calculate sporting time limits or abandonment. Event GC includes riders finishing every completed stage; stage and aggregate points/mountain/team values are displayed only when provided by the source-aligned classification projection.

Important limits: this is a short three-stage interactive prototype, not full BK6-C sporting/recovery integration. Each 4 km stage uses its own single-day prepared evidence; persistent fatigue, overnight recovery, consumables, equipment wear continuity and OTL rules are not carried between stages. The multistage UI does not claim their calculation. Rewards are synthetic local sandbox credits per stage, not original-policy payouts. No automatic wall-clock race scheduling is enabled for the tour test; the owner advances physics ticks in the UI. No ITT, fatigue metric, larger field, hosted service, deployment or production access was added.

Reproduce on Windows CMD:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
node --test tests\uraniusPlayableSandboxHttp.test.mjs tests\uraniusPlayableSandboxStore.test.mjs tests\uraniusPlayableSandboxResults.test.mjs tests\uraniusPlayableSandboxConfig.test.mjs tests\uraniusPlayableSandboxReset.test.mjs
node tests\uraniusPlayableTourAiAcceptance.mjs
node scripts\uranius-build-playable-sandbox.mjs
git diff --check
```

## 2026-12-14 one-manager AI multistage tour

The realistic-sandbox launcher adds option **7** for the three-stage 4 km event against AI. Existing option 6 remains the two-manager tour, and option 5 remains the AI quick race. The selected opponent mode is pinned in each stage schedule and checked when recovering the SQLite campaign. AI stages retain a preselected roster, reselect deterministically from the eligible finishers if fewer than two prior AI selections remain, and submit deterministic tactical commands through the existing BL4/BK6 path. Server-side AI team preparation/command denial remains active.

End-to-end acceptance passed for the AI tour using only `manager-a`: three independently audited/finalized stages completed, AI selection persisted between stages, AI applied commands were recorded on every stage, cumulative event GC completed, and a server restart during stage 2 restored its running checkpoint and one-team prepared state. Existing two-manager 3-stage test and one-day AI test still passed. Sandbox store/HTTP suite and DNF carryover control passed **13/13**.

For owner testing choose menu option 7 and log in only as `manager-a`. First-run password is displayed in the local server terminal. Menu option 6 is unchanged for the two-human tour.
## 2026-12-14 multi-team AI field scaling

Extended the local synthetic roster to 20 teams/200 riders while keeping the legacy two-team race IDs and default 20-rider receipt inputs unchanged. The launcher now offers option 8 for a 4 km AI field-scale race and option 9 for a realistic mixed-distance AI field. The owner selects 20/50/100/150/200; the server freezes 2/5/10/15/20 teams with ten starters per team. AI teams are selected and prepared server-side. The human controls only Manager A's team; all AI team ownership remains server-side and human preparation/commands to those teams are denied. Campaigns pin team roster, human/AI ownership, field size and tour schedule to SQLite, and mismatched restarts fail closed.

The field test exposed and fixed a two-team readiness assumption in the local store and duplicate per-owner notification generation when several AI teams map to the synthetic Manager B identity. AI race decisions now use a deterministic increased-effort command at the documented tick boundary. This command remains subject to BK6 energy, effort and independent receipt audit; AI no longer attempts attacks that the physical group-size rule would reject after a split. The authoritative session lease is renewed at each race tick alongside the fenced SQLite worker lease. The UI displays field size/team count and tells the human to enter all ten riders for a configured field.

`tests/uraniusPlayableFieldScalingAcceptance.mjs` completed actual 4 km loopback races against AI at **20/50/100/150/200 riders**, 2/5/10/15/20 teams, with **23/23/23/22/22 ticks** and complete classification (all starters). Every standard BK6 receipt passed independent audit and mandatory deterministic replay, local finalization and at least one independently recorded applied AI effort command. A separate **50-rider three-stage AI tour** completed 3/3 stages, with stage-2 process restart/checkpoint recovery and **50 cumulative GC riders**. Stage carryover uses persisted classified finishers; all AI teams prepared automatically. This does not yet verify OTL or DNF condition carryover.

| Field | End-to-end local completion | Receipt JSON bytes | Latest checkpoint JSON bytes | Sampled peak RSS / heap | State+tick HTTP JSON bytes / time | AI efforts applied |
|---:|---:|---:|---:|---:|---:|---:|
| 20 | 1,368.9 ms | 796,022 | 775,913 | 153.0 / 44.5 MiB | 137,792 / 1,149.2 ms | 3 |
| 50 | 5,595.5 ms | 1,822,974 | 1,792,095 | 228.4 / 72.5 MiB | 235,632 / 5,318.0 ms | 12 |
| 100 | 14,876.6 ms | 3,349,580 | 3,290,321 | 257.8 / 91.9 MiB | 394,474 / 14,344.8 ms | 18 |
| 150 | 23,449.7 ms | 4,981,225 | 4,902,782 | 381.3 / 193.2 MiB | 531,578 / 22,859.9 ms | 29 |
| 200 | 30,203.3 ms | 6,657,729 | 6,551,554 | 490.2 / 198.5 MiB | 686,332 / 29,621.2 ms | 41 |

Timing is for each complete 4 km HTTP-driven race from server setup through audited receipt/finalization; it is not isolated BK6 generation vs audit/replay time. RSS/heap are sampled at tick boundaries, not OS-polled peak. HTTP bytes/time sum the test's state and tick responses, not an external browser network benchmark. The tests use manual tick advancement. A first 50-rider/100 km run was terminated before completion at tick 371 / state version 1,299 after its SQLite file reached 5,134,565,376 bytes; latest checkpoint JSON was 27,284,357 bytes and sampled RSS 951,152,640 bytes. Root causes were unbounded complete-checkpoint history and a nonrenewed in-memory session lease. The sandbox now keeps the latest two checkpoint history versions in the same transaction and renews the session lease at each accepted tick. A rerun passed the complete ordinary BK6 path: 50 riders / 100 km, **474 ticks**, **50/50 classified**, AI Effort applied, independent receipt audit and mandatory deterministic replay. Elapsed time was **832,307 ms**; complete receipt **31,875,704 bytes**; final checkpoint **31,938,757 bytes**; final SQLite+WAL+SHM footprint **235,772,536 bytes**; sampled peak process RSS/heap **1,177.3 / 932.6 MiB**; incremental event polling used **10,298,578 JSON bytes** over 19 polls with 3,139.5 ms accumulated request time. The successful run respected a 15-minute timeout and 1 GiB SQLite footprint cap. It was a manual progression test and does not establish 100/150/200-rider realistic-distance performance or automatic-playback throughput.

Focused verification after the change: local bundle build passed; playable HTTP/store/results/config/reset **14/14**; existing tour + AI integration passed (3-stage two-manager, AI quick race, one-manager AI tour); new field suite passed all five sizes and the 50-rider three-stage restart scenario; realistic 50-rider/100 km race passed full audit/replay; `npm.cmd run build` and translation validation passed. Exact-base TypeScript 5.9.3 comparison against `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node v24.23.0, same dependencies/configuration and 8 GiB heap: **2,485 base / 2,485 review**, normalized additions **0**, removals **0**, changed-file diagnostics **0**. Both tsc runs exit 2 due inherited diagnostics; this is parity, not a clean typecheck. The full 37-suite matrix and historical BK2/BK3/BK4 hash harness have not been rerun for this follow-up.

Reproduce after building the local bundle:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
node scripts\uranius-build-playable-sandbox.mjs
node tests\uraniusPlayableFieldScalingAcceptance.mjs
node tests\uraniusPlayableFieldScalingAcceptance.mjs --tour-only
node tests\uraniusPlayableRealisticFieldAcceptance.mjs
```

## 2026-12-14 persistent AI-tour condition and restart verification

The local interactive `tour3` path now carries energy and fatigue into the next stage. Each source stage's final condition packet is derived from its frozen BK6 evidence, persisted audited physical receipt and finalized classification. The post-stage fatigue calculation reuses the existing offline review model (`originalPostStageFatigueReview`); dated recovery reuses `reviewOfficialRaceNight`. Both remain explicitly nonofficial. The new synthetic energy recovery coefficient is 0.45 energy per recovered fatigue point, capped at 100. It is not claimed as an original ProPeloton rule. DNF/OTL/DNS result rows are ineligible for the next stage, but the live short-tour path has not yet produced a non-finisher or implemented an OTL rule. BK4 incidents, equipment wear and consumable inventory are not admitted by this BK3 tour path.

The package also added an additive local-store schema v1-to-v2 migration for the condition packet contract. Existing campaign, receipt, checkpoint, event and command rows are retained; reset validation recognizes both sandbox versions and continues rejecting all other project identities.

Verification on Node v24.23.0:

- Local loopback UI/runtime bundle: passed.
- Playable HTTP/store/results/config/reset suite: **15/15 passed**, including v1-to-v2 migration preservation, reset compatibility, stage roster filtering and existing local persistence tests.
- `tests/uraniusPlayableTourAiAcceptance.mjs`: passed for two-manager tour, one-human single-day AI race and one-human three-stage AI tour. The AI tour verifies condition continuity in all stage transitions, restart after stage 1 and during stage 2, and equality of restored frozen conditions.
- Rehashed adversarial transition: **passed**; changing terminal-derived next-stage energy and recomputing the supplied SHA-256 is rejected by independent reconstruction from prior receipt/evidence/results.
- `tests/uraniusPlayableFieldScalingAcceptance.mjs`: **20/50/100/150/200 riders passed** on the 4 km audited BK6 AI path; all starters classified, one or more AI Effort commands applied, receipts independently audited and replayed. Latest complete-run wall times were **1.73/3.39/7.37/11.19/16.11 seconds**. Sampled RSS was **152.5/230.1/259.0/333.1/411.1 MiB**; these quick-race measurements are not realistic-distance field evidence. The 50-rider three-stage AI tour passed with 50 final GC riders, 3/3 stage receipts and **13.94 seconds** total test runtime; it includes restart between stages and during stage 2.
- `npm.cmd run build`: exit 0. Translation validation passed for 8 languages, 2 strict namespaces and 8 Premium source files. Browserslist data warning only.
- `git diff --check`: passed after line-ending/whitespace inspection.
- Exact-base TypeScript 5.9.3 comparison, base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node v24.23.0, same dependencies/configuration and 8 GiB heap: base **2,485**, review **2,485**, normalized additions **0**, removals **0**, changed-file diagnostics **0**. Both tsc processes exit 2 due inherited project diagnostics; this is parity, not a clean typecheck.

Not rerun in this follow-up: full 37-suite matrix, historical BK2/BK3/BK4 receipt hash harness, the 50-rider/100 km full-distance scenario, 150/200 full-distance fields and the Grand Tour. No BK6 physical source changed, but those full regression gates remain outstanding before any final package acceptance. The 50-rider/100 km prior evidence remains as recorded above; it was not regenerated. OTL/abandonment, equipment/resource continuity and ITT remain blockers. Formal checklist **49/60** and owner acceptance **338/338** remain unchanged.

Reproduce the focused changed-path checks:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
node scripts\uranius-build-playable-sandbox.mjs
node --test tests\uraniusPlayableSandboxHttp.test.mjs tests\uraniusPlayableSandboxStore.test.mjs tests\uraniusPlayableSandboxResults.test.mjs tests\uraniusPlayableSandboxConfig.test.mjs tests\uraniusPlayableSandboxReset.test.mjs
node tests\uraniusPlayableTourAiAcceptance.mjs
node tests\uraniusPlayableFieldScalingAcceptance.mjs
npm.cmd run build
node .uranius-local\compare-ts-for-review.mjs
git diff --check
```

## 2026-12-14 OTL continuation, singleton BK6 readiness, and realistic-tour option

The one-manager multistage sandbox now uses the accepted `043BK.5` sporting projection and its separate independent sporting audit at tour-stage finalization. The frozen per-tour policy is included in each SQLite schedule; default is 5%, while an explicit `URANIUS_PLAYABLE_TOUR_TIME_LIMIT_PERCENT`/server option in the accepted 0–100 range supports controlled verification. Sporting OTL does not change the audited physical receipt or physical terminal energy. OTL rows are omitted from stage general/points/team classifications and awards, their condition packet marks them ineligible, and next-stage construction excludes them permanently. The dedicated 0% policy fixture generated **2 actual OTL rows in stage 1**; both were absent from stages 2/3 and cumulative GC. The ordinary 5% 50-rider tour produced stage OTL counts **3 / 2 / 0**, stage starters **50 / 47 / 45**, and **45 final GC riders**. This demonstrates sporting OTL only under an explicitly frozen synthetic policy; it does not assert an original ProPeloton time-limit percentage.

Singleton continuation now uses the explicit `bindBK6TourStageReadiness` path rather than lowering the legacy readiness floor. A direct one-rider BK6 session completed in **23 ticks** and returned an independently audited receipt with mandatory deterministic replay. Store continuation with one prior finisher per team is also covered. This does not claim that a complete three-stage singleton event was run.

Short-race full-field verification after the BK6 readiness-path change passed **20, 50, 100, 150, and 200 riders** against AI, with team counts **2, 5, 10, 15, and 20**. Each complete receipt passed the ordinary BK6 independent audit and replay; each had an applied AI effort command. Latest run measurements:

| Field | Ticks | End-to-end test time | Receipt bytes | Checkpoint bytes | Sampled peak RSS / heap | State+tick HTTP bytes / time |
|---:|---:|---:|---:|---:|---:|---:|
| 20 | 23 | 1,280 ms | 796,022 | 775,913 | 149.9 / 44.7 MiB | 137,792 / 1,072 ms |
| 50 | 23 | 2,432 ms | 1,822,974 | 1,792,095 | 231.6 / 72.7 MiB | 235,632 / 2,261 ms |
| 100 | 23 | 5,272 ms | 3,349,580 | 3,290,321 | 259.3 / 94.8 MiB | 394,474 / 5,068 ms |
| 150 | 22 | 8,197 ms | 4,981,225 | 4,902,782 | 352.2 / 175.5 MiB | 531,578 / 7,933 ms |
| 200 | 22 | 13,313 ms | 6,657,729 | 6,551,554 | 464.2 / 255.4 MiB | 686,332 / 13,037 ms |

The 50-rider quick AI tour completed all three stages in **8,599 ms**, restarted during stage 2 in **63 ms**, restored a **131,743-byte checkpoint**, and produced **45 final GC riders**. Per-stage nonfinishers are listed above. Five AI teams were configured for this 50-rider event; Manager A controlled one team, and all AI efforts used the existing verified BK6 tactical path.

Launcher option **10** now configures a realistic-distance 400 km AI tour: **100 km flat / 160 km mountain / 140 km mixed-weather and cobbles**, with a selectable 20–200 rider field. This profile starts on localhost through the existing launcher and uses the ordinary staged BK6 path. Its full-race acceptance did **not** pass in this turn. An automatic-playback attempt was stopped during the opening 100 km stage at tick 325 after approximately ten minutes because local persisted tick processing was too slow to finish the 400 km tour within this implementation pass. That run is explicitly incomplete; its generated temporary database was removed. The previous accepted realistic single-day 50-rider/100 km result remains recorded above. Realistic-distance interactive 100/150/200-rider fields and a completed realistic multistage tour remain open.

### Latest verification

- Sandbox results/store/HTTP/config/reset tests: **16/16 passed**.
- `uraniusPlayableTourAiAcceptance.mjs`: passed two-human tour, one-human AI race, one-human AI tour, condition restarts, actual OTL exclusion, and rehashed condition-forgery rejection.
- `uraniusPlayableFieldScalingAcceptance.mjs`: all five short AI fields passed; 50-rider three-stage tour passed with actual OTL.
- Singleton continuation: one rider, 23 ticks, audited receipt and mandatory deterministic replay passed.
- Historical BK2/BK3/BK4 receipt hashes: **3/3 exact** (`72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`).
- Sandbox bundle build and `npm.cmd run build`: passed; translations passed for 8 languages, 2 strict namespaces, and 8 Premium source files. Browserslist data warning only.
- Exact-base TypeScript 5.9.3 comparison, base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node 24.23.0, same dependencies/config and 8 GiB: **2,485 / 2,485**, normalized additions/removals **0 / 0**, changed-file diagnostics **0**. Both tsc invocations exit 2 from inherited diagnostics; no clean full-project TypeScript build is claimed.
- `git diff --check`: pending final pre-commit verification. Complete 37-suite matrix was not run in this focused follow-up.

### Reproduction

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
node scripts\uranius-build-playable-sandbox.mjs
node --test tests\uraniusPlayableSandboxHttp.test.mjs tests\uraniusPlayableSandboxStore.test.mjs tests\uraniusPlayableSandboxResults.test.mjs tests\uraniusPlayableSandboxConfig.test.mjs tests\uraniusPlayableSandboxReset.test.mjs
node tests\uraniusPlayableTourAiAcceptance.mjs
node tests\uraniusPlayableFieldScalingAcceptance.mjs
node tests\uraniusPlayableSingletonContinuationAcceptance.mjs
call node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.uranius-local\uraniusBK6LegacyReceiptHashAcceptance.mjs
node .uranius-local\uraniusBK6LegacyReceiptHashAcceptance.mjs
npm.cmd run build
node .uranius-local\compare-ts-for-review.mjs
git diff --check
```

The 400 km tour is opt-in via launcher option **10** and requires a long local run; do not infer acceptance from the short-tour tests.

## 2026-12-14 final accelerated sandbox verification

Final focused verification on `review/043bl5-bl6-playable-sandbox` at base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`:

- The five playable HTTP/store/results/config/reset suites passed **16/16**. One-human AI multistage acceptance passed: all 3 short stages produced audited receipts, stage 2 recovered after server restart, AI preparation and tactical commands continued, and final GC contained 6 riders in the dedicated quick-tour fixture. The separate 50-rider three-stage AI tour passed with 50 initial and 45 final GC riders; it recovered during stage 2. Stage OTL counts were **3 / 2 / 0**, with starters **50 / 47 / 45**. Automatic AI preparation used the deterministic roster policy, and the human manager remained limited to their team.
- A separate synthetic 0% tour time-limit fixture generated **2 actual OTL** results in stage 1. Both remained permanently excluded from later starts and cumulative GC. This verifies the accepted sporting OTL projection in the local synthetic fixture, not an original-game policy value. An actual one-rider BK6 continuation completed **23 ticks** with independent audit and mandatory replay.
- Short complete BK6 AI races passed at **20, 50, 100, 150 and 200 riders**, using **2, 5, 10, 15 and 20 teams**. Latest measured end-to-end times were **1.82 / 6.68 / 14.46 / 14.95 / 13.50 seconds**; ticks **23 / 23 / 23 / 22 / 22**; receipt bytes **796,022 / 1,822,974 / 3,349,580 / 4,981,225 / 6,657,729**; checkpoint bytes **775,913 / 1,792,095 / 3,290,321 / 4,902,782 / 6,551,554**; sampled RSS **151.4 / 231.2 / 262.0 / 371.1 / 493.4 MiB**; state-plus-tick synchronization bytes **137,792 / 235,632 / 394,474 / 531,578 / 686,332**. Each race completed with all riders classified, independent receipt audit and replay, and applied deterministic AI effort commands. These are 4 km quick races, not full-distance scaling evidence.
- The documented offline regression matrix passed **37/37 suites**. The pre-existing BK2/BK3/BK4 receipt hash harness passed **3/3 exact hashes**: `72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`.
- The Project Uranius production build exited **0**; translation validation passed (8 languages, 2 strict namespaces, 8 Premium source files). The local sandbox UI/runtime bundle also built successfully. Both required local builds had to be rerun with permission to follow the already-existing `node_modules` junction into the neighboring worktree; the sandbox initially denied that filesystem traversal. The successful builds were local only.
- Exact-base TypeScript 5.9.3 comparison used base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node v24.23.0, identical dependencies/configuration and 8 GiB heap: base **2,485**, review **2,485**, additions **0**, removals **0**, changed-file diagnostics **0**. Both tsc executions exited 2 on inherited full-project diagnostics. This is diagnostic parity, not a clean typecheck.
- `git diff --check`: passed. Formal checklist **49/60** and owner acceptance **338/338** remain unchanged. No 37-suite results or historical hashes are being counted as new owner acceptance groups.

The 400 km realistic three-stage option (100 km flat, 160 km mountain, 140 km mixed) remains **incomplete**: a 50-rider automatic-playback attempt stopped in stage 1 at tick 325 after approximately ten minutes because local per-tick persistence throughput did not meet the run budget. No full-distance three-stage result is claimed. Previously verified 50-rider/100 km single-day completion remains the only realistic-distance interactive field evidence. Equipment/resource continuity, ITT and original-rule financial settlement remain outstanding.

Reproduce the focused tests and regression/build checks from this worktree using the commands in the preceding section. The 37-suite matrix command is recorded in `database/reconstruction/worker/043BK3_COMBINED_CROSSWIND_ECHELON_IMPLEMENTATION_REVIEW.md`; the realistic 400 km scenario remains opt-in and should not be inferred from quick-race acceptance.

## 2026-12-14 persistence optimization and realistic 400 km playable tour

This section supersedes the earlier incomplete-400-km status above. The existing 50-rider interactive tour was completed through the actual SQLite-backed localhost server, with automatic progression across **100 km flat / 160 km mountain / 140 km mixed weather and cobbles** (400 km total). It was not a direct-engine-only fixture. Stage 2 was restarted after two durable ticks and recovered from the compact archived checkpoint plus verified per-tick journal. All three ordinary BK6 receipts completed independent auditing and mandatory replay; stages, sporting OTL, stage classifications and final GC were finalized. The run stayed within a **20-minute per-stage test deadline** and below **4 GiB sampled RSS**.

### Measured persistence profile, before and after

The profile fixture was a complete 50-rider, 4 km server-driven AI race (23 ticks), run before and after the store/session changes on Node 24.23.0. It records tick endpoint latency and each persistence component. The earlier baseline repeatedly read and cloned the full campaign, including accumulated receipt/checkpoint JSON; it also returned full event history during polling and rebuilt full serialized checkpoints on each tick. The revised path narrows control/summary reads, reads tick-local command/event ranges, persists compact checkpoint state plus one SHA-256-verified finalized tick record per tick in the same SQLite transaction, and writes full checkpoint history periodically. Recovery expands the journal into the standard BK6 checkpoint shape and invokes the ordinary restore/audit path; no evidence or physical verification is skipped.

| Measurement | Before | Optimized run | Change / meaning |
|---|---:|---:|---|
| Tick HTTP latency mean | 516.41 ms | 46.02–46.30 ms | about 11.2× lower across two optimized 23-tick profiles |
| Tick HTTP p50 / p95 | 295.45 / 807.58 ms | 20.56 / 38.61 ms | same fixture/profile; asynchronous local loopback |
| Server BK6 `executeTick` aggregate | 4,208 ms | 714.76–723.86 ms | BK6/hub call time; terminal tick may include completion verification |
| Checkpoint generation aggregate | 3,664 ms | 80.38–80.62 ms | compact archive checkpoints between periodic full snapshots |
| Snapshot projection aggregate | 159 ms | 24.21–24.78 ms | narrowed state projection/read path |
| SQLite transition transaction aggregate | 2,030 ms | 77.83–87.57 ms | about 23–26× lower; journal/checkpoint/events/command writes remain atomic |
| Largest checkpoint JSON observed | 1,792,095 B | 43,780 B | 40.9× smaller compact checkpoint in this profile |
| Serialized checkpoint bytes processed | 21,070,000 B | 680,375 B | historical tick evidence is not copied into every checkpoint |
| Persisted tick journal | not separate | 1,751,335 B | all 23 ticks retained and digest-checked |
| Database file at profile end | 8,100,000 B | 2,957,312 B | receipt and bounded checkpoint-history rows retained |
| Process RSS / heap sample | 243.4 / 37.0 MiB | 142.3–144.1 / 35.1–35.7 MiB | sampled at completion; not OS-polled peak |

The principal bottleneck was repeated full-tour/campaign JSON hydration and full-state checkpoint reconstruction, followed by SQLite transition overhead. The optimization did not remove the complete physical receipt, finalized chronological tick evidence, command journal, hash checks, checkpoint validation, independent audit, or deterministic replay. Abrupt process-loss recovery with a pending command and short-tour restart recovery passed. Current schema migration is additive to v3 and preserves earlier race rows. The optimized short profile output uses the `PERSISTENCE_PROFILE_OPTIMIZED` label.

### 400 km AI tour result

| Stage | Distance | Starters / AI starters | Physical finishers | Sporting OTL / DNF | Ticks | Receipt JSON bytes | Elapsed stage test wall | Sampled peak RSS / heap | Final checkpoint JSON | AI commands applied |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 flat | 100 km | 50 / 40 | 50 | 4 / 0 | 474 | 31,875,704 | 179,382.5 ms | 764.7 / 249.3 MiB | 728,231 B | 225 |
| 2 mountain | 160 km | 46 / 37 | 46 | 2 / 0 | 804 | 49,623,246 | 416,000.1 ms | 1,447.9 / 752.7 MiB | 635,797 B | 185 |
| 3 mixed | 140 km | 44 / 36 | 44 | 0 / 0 | 649 | 35,928,962 | 213,130.4 ms | 1,568.8 / 816.2 MiB | 10,030 B | 0 |

The three stages totaled **1,927 ticks**, **117,427,912 receipt bytes**, and about **808,513 ms** reported stage test wall time. The measured maximum sampled process RSS was **1,568.8 MiB** and heap **816.2 MiB**. Stage 2 restart took **487.9 ms** and resumed at tick 2 from an **11,641-byte** persisted checkpoint. Final tour general classification contained **44 riders**; six actual OTL eliminations from stages 1 and 2 were permanently excluded from later starts and GC. `generationAndPlay` includes server scheduling, polling, restart and wait time; it is not raw engine generation time. `bk6TickCallAverageMs`/`PeakMs` measure the call into the authoritative hub, not movement-only CPU; completion may execute mandatory independent audit/replay in the final call. The event-poll sync sample was 38,443 bytes / 12.94 ms on stage 2; browser/network throughput was not benchmarked. All stages retained a complete independently audited receipt and the mandatory deterministic replay.

## 2026-12-15 recovery and professional-field persistence verification

Recovered from the interrupted run on branch `review/043bl5-bl6-playable-sandbox`, HEAD `fd21d44ca1b1b43fc6c6f1ca5d318f89fda10325`. The prior worktree edits were intact and uncommitted; they were retained. No test process from the interrupted long runs remained. The owner sandbox `.uranius-local/sandbox.sqlite` was left in place; no WAL/SHM sidecars were present. A separate Node process had an inaccessible command line and no visible listener; it was not terminated.

The opt-in professional field acceptance ran the actual HTTP/local-SQLite race lifecycle for all three requested distances. Each race used one human manager and deterministic AI teams, a mid-race process restart, full classification, the canonical BK6 receipt, independent receipt audit and mandatory deterministic replay. Source runs that completed before the persistence optimization are retained as comparison; the final 200-rider run was repeated after the changes below. No expensive Grand Tour or 400 km rerun was performed.

| Field / distance | Result | Ticks; physical events | Receipt / tick journal | Final checkpoint; restart checkpoint | SQLite + WAL | Runtime and sampled memory |
|---|---|---|---:|---:|---:|---|
| 100 / 150 km | 100/100 classified; audit/replay and restart passed | 713; crosswind count not reported because the first harness version read the wrong event field; 0 contacts/incidents | 96,636,601 / 93,010,383 B | 4,103,446 / 51,496,051 B | 624,100,048 B | 531,920 ms; RSS 2,239.2 MiB; heap 1,141 MiB |
| 150 / 160 km | 150/150 classified; audit/replay and restart passed | 762; 7 splits, 0 contacts/incidents | 153,166,237 / 146,391,575 B | 7,664,888 / 4,469,870 B | 997,623,224 B | 925,697.9 ms; RSS 2,881.7 MiB; heap 1,966.2 MiB |
| 200 / 180 km, after optimization | 200/200 classified; audit/replay and restart passed | 865; 7 splits, 0 contacts/incidents | 233,293,770 / 216,731,186 B | 17,951,009 / 10,324,440 B | 878,355,112 B | 2,907,626.2 ms; RSS 2,965.9 MiB; heap 2,078.9 MiB |

The 100-rider run restarted at tick 352 and recovered in 8,134.8 ms. Its tick API peak was 60,425.8 ms, checkpoint generation 124,366.8 ms and transition persistence 177,303 ms. The 150-rider run restarted at tick 376 and recovered in 14,167.7 ms; peak physical tick/API calls were 134,158.6/139,115.8 ms, checkpoint generation 207,063.9 ms and persistence 264,087.4 ms. The optimized 200-rider run restarted at tick 423 and recovered in 45,973.7 ms; maximum physical tick/API calls were 528,983.8/546,252.6 ms, checkpoint generation 738,213.8 ms and persistence 541,988.8 ms. The terminal tick includes full independent audit/replay, so these are request-path maxima rather than isolated movement timings. None of the three runs recorded an OTL, DNF, incident, or physical contact; they verify field-size completion and split behavior, not those event types. Applied AI command counts were 786, 1,290 and 1,863 respectively.

For the identical 200-rider/180-km inputs, the prior pre-optimization run had the same 865 ticks, classification, seven splits, zero contacts/incidents, receipt size and tick-journal size. The revised path stores a compact archive checkpoint referencing the complete contiguous hash-verified tick journal, instead of embedding expanded movement history repeatedly. On startup, the archive is verified and expanded in memory for the normal BK6 restoration/audit, but the expanded copy is not persisted again. The in-flight transition may commit after its lease expires only while its worker ID, fencing epoch and expected state version remain current within the SQLite transaction; a takeover advances the fence and the old worker is rejected. Strict pre-tick worker lease validation remains.

Measured comparison: combined local SQLite+WAL decreased from **1,767,337,040 B to 878,355,112 B** (about 50.3%); final checkpoint from **234,679,979 B to 17,951,009 B** (about 92.3%); sampled peak RSS from **3,516.1 MiB to 2,965.9 MiB** (about 15.7%). The same receipt and journal byte counts confirm evidence was retained. Generation-and-play elapsed increased from **2,737,680.5 ms to 2,907,626.2 ms** (about 6.2% slower); therefore a runtime speedup is not claimed. Maximum observed checkpoint generation was similar (759,043.6 to 738,213.8 ms), while aggregate transition persistence decreased (853,486.9 to 541,988.8 ms). The improved result is bounded storage and lower sampled RSS, with a significant long terminal audit/tick request still present.

Concurrent local execution also passed for two independent 20-rider AI quick races using separate databases: 40/40 classified, 23 ticks each, 46 total, both with audited/replayed receipts and applied AI commands. The paired run took 1,546.5 ms, sampled 116.5 MiB RSS, and each store used 5,459,544 B with a 10,843 B checkpoint and 796,022 B receipt. This is a small local concurrency control, not a capacity claim for concurrent full-distance races.

After the final source edits, the focused playable/config/HTTP/reset/results/store Node suite passed **18/18**. The concurrent-session acceptance passed; both new test scripts passed `node --check`; `git diff --check` passed. The previous task execution recorded the exact historical BK2/BK3/BK4 hashes as `72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1` from the retained legacy hash bundle. A fresh compile of that harness and production build are blocked in this sandbox because `node_modules` resolves through a junction into the sibling `.uranius-043bl1-review` worktree, which is not writable/readable to the current tool sandbox. Translation validation had passed before the production bundler hit this dependency-path access error; no sibling directory was changed. Do not treat this as a fresh build pass. The exact-base TypeScript diagnostic comparison and full 37-suite matrix were not repeated because simulation source and TypeScript inputs were not changed; existing last full-gate evidence remains as recorded above.

Current remaining gameplay work is equipment/durable resource continuity in the playable tour, abandonment distinct from DNF/OTL, ITT, original-rule financial settlement, and practical latency for 200-rider sessions. The full-distance field matrix now has one passing run each at 100/150/200 riders, but the 200-rider run took about 48.5 minutes end-to-end including restart and final verification, and its terminal tick request took over nine minutes. The test's 45-minute assertion is checked before each tick; it did not terminate that in-flight terminal verification, so this run passed the race but exceeded the nominal end-to-end budget. Awards remain explicitly synthetic. No external service, hosted database, deployment, production application, merge, or official result system was used. Formal checklist **49/60** and owner acceptance **338/338** remain unchanged.

AI tactical activity was observed in stages 1 and 2 (225 and 185 applied commands). The stage-3 deterministic AI policy produced no applied command; the implementation does not force actions when its conditions are not met. Human-issued commands remain covered by the short interactive acceptance tests; this long stress run used automatic AI play. The race contains actual OTL, not DNF/abandonment. A separate results fixture verifies DNF exclusion; abandonment is still not implemented as a distinct playable outcome.

### Final verification for this implementation pass

- Offline physical regression matrix: **37/37 passed**.
- Playable sandbox HTTP/store/results/config/reset suites: **16/16 passed**.
- Persistence profile: 50 riders, 4 km, 23 ticks; optimized run above passed with 23/23 durable tick records.
- Three-stage AI tour and 20/50/100/150/200-rider short AI field acceptance passed. The separate 50-rider / 100 km audited race had previously passed after the same persistence changes; this run does not claim full-distance 100/150/200-rider completion.
- Production build exited **0** and translation validation passed (8 languages, 2 strict namespaces, 8 Premium source files). Local runtime/UI build passed. Existing outdated Browserslist data warning is informational.
- Historical BK2/BK3/BK4 hashes exact: `72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1` (**3/3**).
- Exact-base TypeScript 5.9.3/Node 24.23.0 comparison: base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, base/review **2,485 / 2,485**, added/removed normalized diagnostics **0 / 0**, changed-file diagnostics **0**. Both tsc runs exit 2 due inherited project diagnostics; this is parity, not a clean typecheck.
- `git diff --check` and committed-tree check are recorded at commit time. Formal checklist remains **49/60** and owner acceptance remains **338/338**; neither count changes from these test reruns.

### Remaining gameplay limits

This is not final BL5/BL6 acceptance. Realistic-distance interactive 100/150/200-rider races, equipment durability and resource inventory continuity in the playable tour store, actual abandonment separate from DNF/OTL, individual time trials, original financial policy, and full-size realistic field stress remain open. The 400 km scenario is a 50-rider one-human/AI race and does not prove a 100-rider full-distance event. Awards remain explicitly synthetic. No external service, hosted database, deployment, production application, merge, or official result system was used.

### Reproduction (Windows CMD)

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-bl5bl6-review
node scripts\uranius-build-playable-sandbox.mjs
node --test tests\uraniusPlayableSandboxConfig.test.mjs tests\uraniusPlayableSandboxHttp.test.mjs tests\uraniusPlayableSandboxReset.test.mjs tests\uraniusPlayableSandboxResults.test.mjs tests\uraniusPlayableSandboxStore.test.mjs
node tests\uraniusPlayablePersistenceProfile.mjs
node tests\uraniusPlayableTourAiAcceptance.mjs
node tests\uraniusPlayableFieldScalingAcceptance.mjs
node tests\uraniusPlayableRealisticTourAcceptance.mjs
npm.cmd run build
call node_modules\.bin\esbuild.cmd tests\uraniusBK6LegacyReceiptHashAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-hashes.mjs
node .bk6-test-build\legacy-hashes.mjs
node .uranius-local\compare-ts-for-review.mjs
git diff --check
```

## 2026-12-15 post-fix 100-rider acceptance rerun

Because the archive-checkpoint and fenced in-flight transition changes affect the persistent race path, the 100-rider/150-km scenario was rerun on the fixed source with acceptance artifact retention enabled. It completed **713 ticks**, classified **100/100**, recorded **six splits**, and had zero contacts, incidents, OTLs or DNFs. The ordinary receipt passed independent BK6 audit and mandatory deterministic replay. Restart recovery at tick **352** took **8,096.4 ms**. AI tactical commands applied: **786**.

Measured results: end-to-end generation/play **282,781.9 ms**; BK6 tick-call mean/peak **199.8 / 53,174.1 ms**; tick API peak **55,497.7 ms**; checkpoint generation **67,722.1 ms**; transition persistence **48,081.2 ms**; receipt **96,636,601 B**; complete tick journal **93,010,383 B**; final checkpoint **4,103,446 B**; SQLite+WAL **344,774,704 B**; sampled RSS/heap **2,234.5 / 1,603.6 MiB**. The report in the retained directory binds this run to completed receipt SHA-256 `ee443e403f9e220c358fcb9cc6ff3d45adf8578cad59d4aade67aaf89813ee89` and physical receipt hash `afb14bcf436615e0`.

Raw local evidence is retained under `.uranius-local/professional-field-100-dc3a8b03-2af9-4130-bfb3-f53a6edec8d7/`, including SQLite/WAL, and `acceptance-result.json`; it is ignored local test data, not a production or hosted artifact. The prior 100-rider result is superseded for current source. The 150-rider run remains queued for post-fix revalidation; 200-rider evidence was already collected after the source persistence changes and is not being repeated.

## 2026-12-15 post-fix 150-rider acceptance rerun

The 150-rider/160-km scenario was rerun on the current checkpoint/fencing implementation with artifact retention enabled. It completed **762 ticks**, classified **150/150**, recorded **seven splits**, and had zero contacts, incidents, OTLs or DNFs. Independent BK6 receipt audit and mandatory deterministic replay passed. Restart at tick **376** recovered in **12,240.9 ms**. AI tactical commands applied: **1,290**.

Measured results: end-to-end generation/play **591,959.1 ms**; BK6 tick-call mean/peak **432.02 / 126,301.1 ms**; tick API peak **133,286.1 ms**; checkpoint generation **147,307.4 ms**; transition persistence **108,499.8 ms**; receipt **153,166,237 B**; complete tick journal **146,391,575 B**; final checkpoint **7,664,888 B**; SQLite+WAL **560,089,584 B**; sampled RSS/heap **2,833.6 / 1,209 MiB**. Receipt SHA-256 is `4674f56855bf56962117970d8b321488f80942bc067fa45715cf0cf5478d0ad5`; physical receipt hash is `1a5dc39b92cd5522`.

Raw local evidence is retained under `.uranius-local/professional-field-150-7d5f9ee0-a3d1-4239-936f-060dc469e05e/`, including SQLite/WAL and `acceptance-result.json`. The receipt and journal byte counts exactly match the earlier successful run. Compared with that pre-fix run, observed runtime fell from 925,697.9 to 591,959.1 ms and SQLite+WAL from 997,623,224 to 560,089,584 B; the test inputs and outputs/receipt bytes match, but this is an uncontrolled single-run comparison, not a repeated statistical benchmark. The current source now has successful persisted evidence for 100/150 and 150/160; the 200/180 result after source persistence changes remains as recorded in the recovery section.

## 2026-12-15 checkpoint-size measurement and dependency recovery

The worktree dependency junction originally pointed into a sibling review directory and could not be read by the restricted build process. The junction was preserved for recovery at `.uranius-local/node_modules-shared-junction-preserved`; dependencies were installed into this worktree from the existing lockfile with `npm ci --offline --ignore-scripts` (319 packages, no vulnerabilities). No network or original application was used. Fresh current-source checks then passed: production build and translation validation, local sandbox UI/BK6 runtime bundle, and the 18 focused configuration/HTTP/reset/results/store Node tests. A freshly compiled historical hash harness passed exact BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1` (3/3).

The tick handler previously serialized each new checkpoint once to measure its size and then the store serialized it again for durable persistence. It now obtains the byte count from the JSON serialization already required by the store transaction, avoiding one redundant full checkpoint serialization per tick. The focused archive test verifies that the reported latest checkpoint size equals the persisted canonical JSON bytes. This is a targeted allocation reduction; no broad performance gain is claimed. Three 50-rider/4-km local profiles after the change measured mean tick API latency 44.33/48.11/43.83 ms, aggregate physical-call time 694.46/761.92/676.66 ms, checkpoint generation 72.96/83.17/76.43 ms, and transition persistence 80.23/88.37/82.56 ms. Each retained a 43,780-byte maximum checkpoint, 1,822,974-byte receipt, 1,751,335-byte journal and 2,957,312-byte DB; sampled RSS was 133.1/138.7/133.0 MiB. Prior short-profile latency was 46.02 to 46.30 ms and persistence 77.83 to 87.57 ms. These small, noisy samples do not demonstrate a material end-to-end speedup. Full-scale 100/150/200-rider races were not rerun because this change only removes duplicate metric serialization and does not change simulation or persisted evidence.

The 100/150, 150/160 and 200/180 km race evidence remains as reported above, including the 200-rider terminal synchronous audit/replay latency exceeding nine minutes. The complete 37-suite matrix and TypeScript comparison were not repeated during this small JS-only change; the last recorded matrix is 37/37 and the last exact-base TypeScript comparison is 2,485/2,485 with no normalized differences. No full-project clean TypeScript build is claimed. Equipment/resource continuity, abandonment distinct from DNF/OTL, ITT and original financial-policy reconstruction remain open. No acceptance count changed.

## 2026-12-15 playable-tour consumable and equipment-condition carryover

The BK3 interactive tour now freezes a versioned synthetic resource opening for each physical stage. The policy begins with five gel units per rider, allocates `ceil(stage distance / 40 km)` units up to available stock, and applies the resulting bounded multiplier through the existing BK6 supply-energy calculation. The independently audited BK6 receipt binds that opening inventory in the evidence digest and validates that its supply multiplier matches the allocation. A separate stage ledger reconstructs each rider's distance from receipt slices, verifies receipt/evidence digests and physical/sporting completion, calculates actual stock depletion and equipment-condition wear, then carries only classified finishers into the next stage. The ledger and next-stage resource opening are persisted in the same local transaction as stage finalization and survive the existing restart path. The current short three-stage acceptance consumes one gel per stage and carries equipment condition down by the synthetic wear rate of 0.35 condition points per 100 km.

Equipment condition now also affects BK3 tour stage movement through a versioned use of the existing 043AL road-skill capability adjustment. The synthetic performance penalty is `clamp((mean component condition - 100) * 0.2, -20, 0)` percentage points; the accepted 043AL road-skill score maps that percentage to the per-rider capability adjustment, rounded to four decimals in its historical operation order. New condition is neutral. Wear and adjustment policy identity/coefficient are frozen in the stage evidence digest. The independent full-scale audit derives the validated context and independently reconciles movement before mandatory replay. Pristine-condition and zero-condition BK3 receipts both passed audit/replay, had distinct movement, and a forged coefficient was rejected. The BK4 full-scale wrapper strips the BK3 tour-only field before applying its unchanged strict BK4 schema; its incident/equipment suite passed with this combination.

Focused verification: playable tour/AI/OTL integration passed; local store suite passed **8/8**; sandbox configuration/HTTP/reset/results/store matrix passed **18/18** after updating its stage-carryover fixture to include the new required resource ledger. BK6 offline admission/contact/topology/adversarial controls exited successfully; BK4 incident/equipment controls passed **4/4**, including a BK4 full-scale receipt carrying wrapper resource evidence through the unchanged BK4 schema; and freshly compiled legacy receipt hashes remain exact (**3/3**: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). Translation validation, production build and local sandbox UI/BK6 runtime bundle passed. Exact-base TypeScript 5.9.3 comparison remains **2,485/2,485**, with zero normalized additions/removals and no changed-file diagnostics; this is inherited diagnostic parity, not a clean typecheck. `git diff --check` passed. The previous professional-distance races were not rerun; the 400 km playable tour predates this resource/equipment evidence and is not acceptance evidence for the updated tour path.

Limits: gel policy, wear coefficient, condition-based equipment penalty and its parameters are synthetic; none are claimed as original ProPeloton rules or physiologically validated. The previous 400 km playable tour predates this resource/equipment evidence and is not acceptance evidence for the updated tour path. BK4 incidents, BK4 equipment percentages and repair/replacement rules are not yet integrated into playable multistage stages. Distinct abandonment and ITT remain open. The full 37-suite matrix and realistic-distance tour were not rerun for this focused change. Formal progress remains **49/60** and owner acceptance **338/338**.

## 2026-12-15 playable BK4 incident and equipment continuity

Added the opt-in `tour3-incident` local scenario: BK3 / BK4 / BK3, three 4 km stages, one human manager versus the existing deterministic AI roster. Stage 2 carries a frozen BK4 incident card, complete synthetic equipment condition, and one repair kit for the selected rider. Its ordinary BK4 full-scale receipt records actual onset and repair events; after audit and mandatory replay, the tour ledger consumes one repair kit, applies the documented synthetic 10-point wheelset incident loss and 4-point repair restoration, then applies stage wear. That resulting condition and empty kit inventory become the next stage's frozen physical/resource opening. A restart during the incident stage resumes from its durable checkpoint. A rehashed carryover that changes the resulting wheelset condition is rejected.

The selectable launcher entry is `tour3-incident`. During its BK4 stage, tactical commands return an explicit 409 refusal; BK3 tactical contracts are not silently applied to BK4. Repair/kit allocation and condition deltas are versioned synthetic sandbox rules, not recovered ProPeloton Manager rules. Repair is deterministic and automatic under this fixture; manager-selected repair/replacement rules are not implemented.

Focused verification on current source: playable incident tour passed; existing AI/three-stage/OTL tour passed; SQLite store suite **8/8**; BK4 incident/equipment acceptance **4/4**; legacy receipt hash harness **3/3 exact** (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`); production build and translation validation passed; local sandbox runtime/UI bundle passed; `git diff --check` passed. Full-project TypeScript 5.9.3 comparison against exact base `c65fee2eb4ef92174f2d3d8158078834ab437b0e`, Node 24.23.0, identical dependencies/configuration and 8 GiB heap: base **2,485**, review **2,485**, normalized additions/removals **0/0**, changed-file diagnostics **0**. Both tsc commands exit 2 due inherited diagnostics; this is parity, not a clean typecheck.

This focused change does not validate the realistic-distance tour with the new BK4 stage path, does not repeat the 37-suite matrix, and does not complete the entire requested work. Abandonment distinct from DNF/OTL, ITT, AI decision tracing, asynchronous finalization, and original financial settlement remain outstanding. Prior 100/150/200-rider one-day runs and 400 km BK3 tour are not evidence for the new BK4 multistage scenario. Formal checklist remains **49/60** and owner acceptance remains **338/338**.

## 2026-12-15 AB-01 versioned BK6 rider lifecycle

Added `bk6RiderLifecycle.ts`, an opt-in digest-bound state ledger for active, finished, and withdrawn physical riders. Terminal changes are accepted only at the immediately following completed world-tick boundary, with stable rider-identity ordering for simultaneous transitions, unique event IDs, explicit withdrawal reasons (`voluntary`, `medical`, `mechanical`), and no terminal transition or re-entry after finish/withdrawal. The existing BK6 evidence and command-free receipt formats are untouched in AB-01.

Focused `uraniusBK6RiderLifecycleAcceptance.ts` passed: active-to-withdrawn and active-to-finished, same-boundary deterministic ordering, malformed reason/boundary rejection, duplicate transition rejection, prohibited re-entry, altered-state digest/status mismatch rejection. This is the first lifecycle contract milestone only; it is not yet connected to BK6 group membership, physical workload, independent full-stage audit/replay, checkpoint restore, or the playable API. Those integrations are AB-02 onward. No historical receipt hash test was needed for this isolated additive module; no legacy engine source or fixtures were changed. Formal checklist remains **49/60**, owner acceptance **338/338**.

## 2026-12-15 AB-02 canonical physical withdrawal

The BK6/BK3 incremental session now accepts the explicit `043AB01_bk6_rider_lifecycle_v1` selector. A deterministic withdrawal request is queued at the next world-tick opening. The canonical runner records pre-withdrawal movement first, then removes the rider from group membership, per-rider energy/exposure maps, subsequent movement/workload and tactical eligibility. The short two-rider fixture exercised actual movement, medical withdrawal at 30 seconds, frozen terminal energy, rejection of a subsequent tactical command and singleton continuation to a classified finish. The final opt-in receipt carries lifecycle state and a physical withdrawal witness; the existing full-scale auditor rejects the receipt until AB-03 adds independent lifecycle reconstruction. Lifecycle checkpoint creation is also explicitly fail-closed until AB-03.

Focused results: AB-02 physical-withdrawal fixture passed; AB-01 lifecycle contract passed including the zero-second initial boundary; BK6 incremental-session controls passed (BK3 batch sizes 1/3/128 and BK4 incident continuation); exact historical receipt hashes passed 3/3 (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). No full regression matrix, production build, or TypeScript comparison was run for this focused implementation milestone. No production, hosted, deployment, or official-engine activity occurred. Owner acceptance remains 338/338 and formal checklist remains 49/60.

## 2026-12-15 AB-03 independent physical lifecycle verification

AB-03 enables independent full-scale receipt verification and mandatory deterministic replay for opt-in BK6/BK3 withdrawal. Auditors reconstruct withdrawal timing, prior group membership, position, team, energy, physical paths, workload, exposure, final energy and finisher-only classification. The receipt digest binds lifecycle snapshots, physical withdrawal witnesses and terminal finishes; exact wrapper keys reject unknown fields. BK3 chronology independently applies withdrawals before the corresponding movement tick and continues exposure/shelter/cooldown reconstruction for survivors.

Focused acceptance restored a checkpoint before withdrawal, restored again with a pending withdrawal request, applied it at 30 seconds, restored after withdrawal, and completed the race. Independent audit and full replay passed. Rehashed omitted witness, forged reason, false terminal energy, post-withdrawal movement/membership and unknown-field receipts were rejected. A rehashed inconsistent lifecycle checkpoint was rejected. Historical hashes remain exact: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`.

The first replay comparison exposed a reference alias that let a later withdrawal remove a rider from an earlier tick's exposure witness. Tick rows now snapshot that witness on finalization. Focused AB-01, AB-03, BK6 checkpoint/incremental, BK3 4/4, BK4 4/4 and historical hash 3/3 tests passed. Production build and translation validation passed. Full 37-suite matrix and TypeScript exact-base comparison were not rerun. No full-distance race was repeated. AB-04 playable abandonment and sporting distinction from DNF/OTL remain open; BK4 withdrawals remain fail-closed. Checklist 49/60 and owner acceptance 338/338 are unchanged.

## 2026-12-15 AB-04 playable abandonment

The explicit `tour3-abandon` offline scenario completed three 4 km BK6/BK3 stages against deterministic AI. The human manager withdrew one rider voluntarily at tick boundary 1. The pending request was durably journaled with its checkpoint; the local server was stopped and reopened before application, and the same request remained idempotently acknowledged. The physical receipt recorded the withdrawal and removed the rider from subsequent movement and classification. Each completed stage passed the normal independent audit and mandatory replay.

The stage ledger distinguishes `abandoned` from `dnf` and `otl`; the finalization payload retains the reason and event identity. The abandoned rider received no finish award/GC entry and was excluded from later preparation. The other human rider continued alone on the next stage, and the human team completed the tour. A post-withdrawal tactical request was rejected as `rider_not_active_in_physical_state`; foreign manager/team attempts were rejected. A changed reason under the same withdrawal event identity was rejected. The SQLite v3-to-v4 migration test preserved an existing result and verified the new `abandoned` status constraint. BK4 lifecycle remains fail-closed.

Focused current-source verification: playable abandonment integration passed; playable AI tour and OTL controls passed; BK4 incident-tour/restart/equipment control passed; SQLite store suite **8/8**; BK6 lifecycle contract passed; BK6 withdrawal auditor/checkpoint/replay/adversarial suite passed; BK6 incremental-session controls passed; BK6 checkpoint/fresh-process recovery controls passed; historical receipt hashes **3/3 exact** (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`); local sandbox runtime/browser bundle passed. Production build, full 37-suite matrix, and exact-base TypeScript parity were not rerun for AB-04. Formal checklist **49/60** and owner acceptance **338/338** remain unchanged.

The next requested package is an initial ITT contract milestone. No staggered-start physical race, drafting restriction model, ITT audit, or playable ITT is claimed by this AB-04 result.

## 2026-12-15 initial BK6 ITT start-clock contract

Added an additive versioned schedule and elapsed-time classification projection in `bk6IndividualTimeTrialContract.ts`. The focused acceptance passed for deterministic 30-second tick-aligned start release, 60-second rider intervals, elapsed-time ranking independent of absolute start time, DNF projection for missing finish evidence, and malformed/forged schedule and finish rejection. This test exercises the contract only; no physical ITT race or mass-start behavior was changed. A subsequent standalone or tour ITT still requires canonical movement isolation, independent receipt auditing, checkpoint/resume integration and playable wiring.

## 2026-12-15 ITT-02 canonical physical integration

Focused `uraniusBK6ITTPhysicalAcceptance.ts` passed: the actual BK6 incremental runner activated three riders at 0/30/60 seconds, kept each entrant out of movement and workload before release, used separate singleton paths with no physical contacts or splits, applied one eligible effort command through BK6 movement/energy, classified by individual elapsed time, and processed a withdrawal at its tick boundary with no subsequent movement or energy use. A second full run through the canonical entry point produced an identical receipt. The receipt is explicitly versioned as ITT physical evidence but the normal full-scale auditor rejects it pending ITT-03; ITT checkpoints also reject pending the ITT checkpoint validator. ITT-01 contract test passed; short BK6 offline acceptance passed 4/4 groups; historical hashes passed 3/3 exactly; AB-04 abandonment acceptance passed; production build, translations and local sandbox bundle passed. No full regression, exact-base TypeScript comparison, ITT audit/checkpoint recovery or playable ITT is claimed.

## 2026-12-16 ITT-03 independent physical audit and checkpoint recovery

The focused ITT-03 acceptance passed. The auditor independently reconstructs canonical 0/30/60-second starts, singleton movement, workloads, energy, exposure, non-drafting behavior, finishes and lifecycle transitions. Rehashed altered starts, positions and energy/workload rows were rejected. Checkpoint restoration passed with waiting starters, applied and pending commands, a completed starter and a withdrawn starter; restored receipts matched uninterrupted sessions. A rehashed checkpoint with forged starter activation was rejected.

Additional controls passed: ITT-01 schedule contract; `tests/uraniusCombinedFullScalePhysicsAcceptance.ts --offline-only` 4/4 groups; committed historical receipt hash harness 3/3 exact (BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`). `git diff --check` passed. The full 37-suite matrix, production build, translation validation and exact-base TypeScript diagnostic comparison were not run for ITT-03. Owner acceptance remains 338/338 and formal checklist remains 49/60.

## 2026-12-16 ITT-04 playable integration

`tests/uraniusPlayableITTAcceptance.mjs` passed end to end. Standalone 4 km AI ITT ran through local login, rider preparation, tick-aligned staggered BK6 starts, no-drafting singleton movement, human effort execution, process restart, complete audited receipt and elapsed-time result finalization. Checks confirmed no rider had movement before their scheduled start, all scheduled start witnesses matched, the effort command was applied with a lower-energy effect, and every finisher received an elapsed-time rank.

The same acceptance completed a three-stage AI tour with an ITT as stage 2. Inter-stage continuation passed, stage 2 result times matched floored physical elapsed times, the final event completed, and each GC time matched the sum of its finalized stage classifications. The test also verified the middle-stage flag and receipt ITT contract. Additional regressions passed: playable course configuration, results/DNF/OTL projection, BK4 incident-repair tour, AI multistage/OTL tour, abandonment, and HTTP/process-restart behavior. The local sandbox runtime/UI bundle build passed. ITT-01 start contract, ITT-03 independent receipt/checkpoint suite, and historical BK2/BK3/BK4 hashes passed (3/3 exact).

The 37-suite offline matrix, production build, translation validation and exact-base TypeScript diagnostic comparison remain unrun for ITT-04. This focused package does not change owner acceptance (338/338) or formal checklist progress (49/60); full integration acceptance remains open.

## 2026-12-16 deterministic AI decision trace

The focused `uraniusPlayableTourAiAcceptance.mjs`, `uraniusPlayableITTAcceptance.mjs` and `uraniusPlayableSandboxHttp.test.mjs` passed after adding a versioned digest-bound AI trace to each eligible decision tick. Trace writes share the SQLite transaction with the authoritative tick; repeated `(race,tick,team)` traces must match their existing digest. The state API/UI reads only the most recent 20 rows.

The observed short AI tour stage 3 trace contained two decisions: ticks 5 and 13, four selected active riders evaluated each time, four riders above the existing energy threshold of 35, effort commands queued and applied by BK6. This is measured evidence for the short fixture only. It does not explain the separate earlier realistic 400 km tour's stage-three no-command result. No 400 km rerun was performed. No AI policy or physical behavior was changed.

## 2026-12-16 FV-01/FV-02 recoverable asynchronous verification

The playable BK6 path now persists a unique local verification job and candidate receipt in the same SQLite transaction that commits the terminal race tick. The stored candidate is not copied into the campaign's receipt fields, exposed as a verified result, or eligible for stage carryover/settlement until a worker thread runs `auditCombinedFullScaleReceipt` through the bundled canonical auditor (including mandatory deterministic replay) and the store validates the job/evidence/receipt bindings. The additive SQLite schema is `uranius_local_playable_v5`; legacy synchronous runtime callers remain unchanged unless the local playable server explicitly selects deferred completion verification. Job states are `queued`, `running`, `verified`, and `failed`; restart recovery requeues an interrupted `running` job. Finalization remains idempotent and now refuses any race with a non-verified job.

The browser state API and UI distinguish physical completion from independent verification. While the worker audits/replays, the UI shows the persisted phase and no results or synthetic settlement. Failure remains visible and blocks receipt publication and financial finalization. Tour progression/carryover occurs only after verification and finalization. A duplicate tick cannot create another job.

Focused results on current source: asynchronous verification/restart/failure acceptance **2/2**; combined async, sandbox HTTP and local store tests **13/13** on the final v5 schema; playable short three-stage AI/OTL tour passed; BK4 incident/repair multistage tour passed; standalone ITT plus ITT-stage tour passed; abandonment acceptance passed; two concurrent 20-rider AI sessions both passed background verification (40/40 classified, sampled peak RSS 141.4 MiB). A responsiveness assertion passed while an audit worker was held in its running phase. The local sandbox runtime/browser bundle built successfully. Historical physical hashes passed **3/3 exact**: BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. No professional-distance ITT or full 37-suite matrix was run. Exact-base TypeScript comparison and full matrix remain final integration gates; this change does not modify BK6 receipt construction or coefficients. Owner acceptance remains **338/338** and the formal checklist remains **49/60**.

The verification worker and SQLite database are local-process infrastructure only; this does not establish distributed durability, production authentication, or official result authority. Expensive receipt serialization and SQLite insertion still occur synchronously at the terminal tick and may limit responsiveness for very large receipts; full-size profiling remains outstanding. No full-distance race or Grand Tour was repeated.

## 2026-12-16 FV-03 retryable verification failures

SQLite schema v6 records a constrained failure class. Worker startup, runtime loading, and verified-receipt commit failures are classified `technical_retryable`; invalid physical receipts and persisted evidence/digest integrity failures are classified `evidence_rejected`. Unclassified failures migrated from v5 are conservatively non-retryable. An authenticated human team may retry only the same durable job ID and only when its immutable candidate receipt and frozen evidence still match their stored digests. The retry transitions one failed job back to queued; repeated requests while queued/running/verified are idempotent. Every attempt runs the full independent audit and mandatory deterministic replay. Evidence rejection cannot be retried. Receipt publication, finalization and settlement remain gated and idempotent.

Focused acceptance: async, HTTP and store suites **14/14**; the test includes an injected first-attempt runtime-load failure, restart before retry, retry authorization, repeated requests, second full audit/replay, and no duplicate ledger/balance effects. Rehashed altered classification evidence remains permanently rejected and its retry request returns 409. The v5-to-v6 migration preserves legacy race/result rows and classifies old failures conservatively. Playable AI/OTL tour, BK4 incident tour, standalone/multistage ITT, abandonment and concurrent-session tests passed. Sandbox runtime/UI bundle build passed. Full 37-suite matrix, professional-distance ITT and final full-distance benchmark matrix remain outstanding; no full-distance race or Grand Tour was repeated. Owner acceptance remains **338/338**; checklist remains **49/60**.

FV-04 profile, all values from the same serial 4 km quick-AI acceptance on this worktree (20/50/100/150/200 riders; each completed physical race, independent audit and mandatory replay):

| Riders | Final tick HTTP | Terminal SQLite/persist | Receipt JSON serialization | Worker audit + replay | Slowest state poll | Sampled peak RSS | Receipt / DB+WAL |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 20 | 74.59 ms | 9.25 ms | 2.37 ms | 250.11 ms | 6.41 ms | 127.3 MiB | 796,022 / 5,574,328 B |
| 50 | 135.93 ms | 15.26 ms | 4.93 ms | 714.30 ms | 11.04 ms | 185.2 MiB | 1,822,974 / 14,298,488 B |
| 100 | 383.70 ms | 41.33 ms | 9.03 ms | 1,734.55 ms | 100.72 ms | 273.1 MiB | 3,349,580 / 22,675,488 B |
| 150 | 415.98 ms | 69.36 ms | 11.66 ms | 3,863.10 ms | 111.03 ms | 374.4 MiB | 4,981,225 / 28,738,096 B |
| 200 | 423.30 ms | 63.57 ms | 13.04 ms | 6,004.56 ms | 84.61 ms | 430.0 MiB | 6,657,729 / 45,032,192 B |

The audit column is measured inside the worker around `auditCombinedFullScaleReceipt`, which includes deterministic replay; terminal response-to-verified wall time was 6.43 seconds at 200 riders. Terminal receipt serialization, SHA-256 and SQLite commit remain on the tick request thread. The measurements show no material pause for this short fixture, so no speculative storage redesign was made. They do **not** close realistic-distance 100–200 rider responsiveness: the 200-rider/180 km historical run's terminal audit was over nine minutes before offloading, and the new architecture has not yet been profiled on that full receipt. The full 20/50/100/150/200 quick-field matrix and 50-rider three-stage quick tour passed with this version; all 45 continuing GC riders were classified after 5 actual OTL exclusions in this run. Local worker recovery is not a distributed durability claim.

## 2026-12-16 — FV-03/FV-04, professional ITT and current realistic tour

FV-03 safe retry acceptance passed 14/14 async, HTTP and store tests, covering retryable worker failure, restart recovery, authenticated/idempotent retry, evidence-tamper rejection and exactly-once settlement. FV-04 serial short-field measurements remain above; no speculative persistence optimization was made.

The selectable professional ITT accepts 20 or 40 km and fields of 20/50/100/150/200. Each run used canonical BK6, one human versus AI teams, an applied effort command, one actual withdrawal, tick-10 process restart, elapsed classification, independent receipt audit and mandatory deterministic replay. Runs were serial under 45-minute and 4 GiB RSS/database limits.

| Distance | Riders | Ticks | Finished / withdrawn | Physical completion | Audit + replay | Receipt bytes | SQLite+WAL bytes | Peak sampled RSS | Restart |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 20 km | 20 | 106 | 19 / 1 | 3.18 s | 1.03 s | 4,944,128 | 27,763,960 | 245.3 MiB | 71 ms |
| 40 km | 20 | 197 | 19 / 1 | 10.92 s | 2.00 s | 9,960,833 | 55,582,192 | 375.9 MiB | 53 ms |
| 20 km | 50 | 136 | 49 / 1 | 11.46 s | 3.07 s | 12,808,424 | 71,300,336 | 423.9 MiB | 103 ms |
| 20 km | 100 | 187 | 99 / 1 | 35.76 s | 6.95 s | 26,063,128 | 172,542,992 | 596.0 MiB | 113 ms |
| 20 km | 150 | 236 | 149 / 1 | 72.44 s | 12.45 s | 39,336,702 | 262,402,744 | 651.1 MiB | 129 ms |
| 20 km | 200 | 285 | 199 / 1 | 197.72 s | 24.63 s | 52,593,934 | 353,587,424 | 999.7 MiB | 224 ms |
| 40 km | 50 | 227 | 49 / 1 | 35.34 s | 5.32 s | 25,692,888 | 167,513,856 | 592.0 MiB | 59 ms |

Remaining riders started at their scheduled absolute boundary, did not move before starting, used solo movement rows, and had correctly calculated elapsed-time classification. The 20 km progression reached 200 riders; 40 km was verified through 50 riders only. This is not a 40 km/200-rider claim. The 20 km/200-rider terminal request and persistence took 10.93 s and 1.54 s. That run stayed within its memory and storage guards.

The initial 20 km/20-rider run exposed a checkpoint bug: the general eight-active-group cap was incorrectly applied to solo ITT paths. Versioned ITT checkpoints now use the runner's maximum-rider bound; mass-start checkpoints retain the eight-group bound. The failing restart-at-tick-10 case and every subsequent professional ITT restoration passed. No movement coefficients or historical command-free receipt fields changed.

Preserved ITT evidence directories: `.uranius-local/professional-itt-20km-20r-384a2c49-1b4c-40b2-9e87-7e007090950b`, `.uranius-local/professional-itt-40km-20r-725dfce7-fdcf-4482-8b7f-3c6f1e151437`, `.uranius-local/professional-itt-20km-50r-ef6fb4fd-b10f-492c-855f-9cd0365c0a39`, `.uranius-local/professional-itt-20km-100r-d7483cfa-c5d3-4e06-a4f7-16b84f3e5cfa`, `.uranius-local/professional-itt-20km-150r-3384aafc-4de3-43ee-856c-0408dd39c035`, `.uranius-local/professional-itt-20km-200r-0bfe2ac6-cdcb-4ae5-92ef-90ba4fb79839`, and `.uranius-local/professional-itt-40km-50r-5152aacd-d26e-4c23-a87a-f75079bff71d`.

The current 50-rider AI tour completed all three stages through the playable architecture: 100/160/140 km, 1,925 total ticks, stage-2 restart at tick 2, and independent physical audit plus mandatory replay on every stage. Stage results were 50 starters/4 OTL/474 ticks, 46/2/802, and 44/0/649; final GC had 44 riders and six OTL exclusions were permanently absent. Stage receipts were 31,951,228, 49,795,610 and 36,062,821 bytes; audit/replay took 8.82, 15.53 and 11.93 seconds; stage sampled peak RSS was 647.8, 812.7 and 719.3 MiB. Evidence is retained in `.uranius-local/realistic-tour-c031e8f3-14c5-4195-b0dd-edfc1af4fac8` (`sandbox.sqlite`, per-stage `progress.json`, and `result.json`).

Hash-verified stage-three AI tracing resolved the earlier no-command observation. It recorded 324 decisions over 2,916 energy observations. All 324 decisions were withheld because selected active AI riders were below the frozen 35-energy threshold (observed range 0–17.1253); no candidate command existed to reject for timing, authority or application conflict. Stage 1/2/3 applied AI counts were 225/201/0. Stage 2 additionally had 190 threshold and nine no-active-selected-rider decisions. No policy change was warranted.

The complete 37-suite matrix, final production/translation build, exact-base TypeScript diagnostic comparison and consolidated final review remain outstanding. Historical exact-base TypeScript parity is 2,485/2,485 diagnostics with zero normalized delta, not a clean typecheck. Historical professional road-race evidence is not invalidated by the ITT-only group-bound correction, but a full-distance road race has not been rerun with the current asynchronous verifier. Owner acceptance remains 338/338 and formal progress remains 49/60.

## 2026-12-17 — U5.08 local manager acceptance

Starting point b45f3003583e3faee4072ba6b4b72e03f6d31352. Build the private runtime with `node scripts/uranius-build-playable-sandbox.mjs`, then run `node tests/uraniusPlayableManagerParityAcceptance.mjs`. Each scenario uses a fresh loopback SQLite race, four synthetic riders and two authenticated sessions. The empty-command control must match the complete independent offline run from the same frozen inputs by JSON SHA-256. The active run must change the first post-command group view and final physical and published times. Both HTTP clients must agree on each sampled snapshot and all final results.

| 100 km route | Ticks | Empty receipt hash | Concurrent receipt hash | Empty / active elapsed seconds |
|---|---:|---|---|---:|
| Flat | 463 | 91bdf8a7bdd9314f | c67b8b84cb3f57cc | 13862 / 13861 |
| Mountain | 523 | 27da38ee7077941d | 992317fe1884fc25 | 15680 / 15679 |

All four cases passed. In both active races, the two owners submitted increased effort concurrently before tick one. Both commands were applied. Clients agreed at the opening, after the commands, after the first tick, every 50 ticks and at publication. All four riders finished together within each fixture. This establishes command effects on the group and final time, without claiming rank changes or live hosted authority. No original financial policy is inferred.

## 2026-12-17 — Professional ITT, asynchronous verification and reproducibility

The 2026-12-16 table above supplies five 20 km cases and the first two 40 km cases. Three additional serial runs on the uploaded code (b45f300) completed the 40 km progression. Each had one withdrawal, tick-10 restart, solo start and movement checks, an energy-consuming effort, elapsed classification, independent audit and mandatory replay. Physical finish includes the terminal request. Polling measures the HTTP state API during verification. RSS is sampled.

| 40 km riders | Ticks | Finished | Physical ms | Terminal ms | Persistence ms | Audit and replay ms | Max poll ms | Peak MiB | Restart ms |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 279 | 99 | 56051.3 | 4127 | 407.7 | 7700 | 30.32 | 1124.5 | 118.2 |
| 150 | 329 | 149 | 137634.5 | 6433.6 | 688.3 | 13952.7 | 569.17 | 1458.6 | 128.9 |
| 200 | 379 | 199 | 262064.9 | 9567.2 | 872.4 | 19808.1 | 54.76 | 1685.5 | 162.9 |

The original test generated a random effort command ID on each execution. That ID belongs to the receipt. The two earlier 100-rider databases were lost on workspace restart, so their exact differences cannot be reconstructed. This test now uses a stable effort ID in each fresh isolated database and waits for publication after verification.

Two new runs with URANIUS_ITT_DISTANCE_KM=40 and URANIUS_ITT_FIELD_SIZE=100 both produced 52,055,754 bytes and SHA-256 92f998d27a36d6b385007a8267631a32ac0edcd4117f5e6a2d528b918c5854bf. Both completed in 279 ticks with 99 classified and one withdrawn. Physical finish 55942.2 / 54919.9 ms, terminal request 3262.4 / 3826.9 ms, terminal persistence 440.7 / 781.7 ms, audit and replay 9160.4 / 8511.7 ms, peak sampled RSS 981.7 / 1060.9 MiB. The candidate reuses the detached, deeply frozen physical receipt. No durability or audit check was removed. Terminal work still takes seconds. The 200-rider measurement predates removal of redundant copies.

The recorded 37-suite matrix ended with PASS in all 37 logs before the final ITT history guard and type corrections. Short AI scaling 20/50/100/150/200 and 50-rider three-stage quick tour passed. At 200 riders over 4 km the final tick took 488.05 ms, storage 52.33 ms, serialization 17.39 ms, worker audit 4840.16 ms, maximum state poll 56.48 ms and sampled peak RSS 463.9 MiB. The tour finished with 45 in GC and OTL counts 3/2/0. The supplied 400 km report is retained above and the expensive tour was not repeated.

## 2026-12-17 — Asynchronous professional road acceptance

The road harness now waits for the worker and the separate settlement publication before checking the verified receipt. With URANIUS_STRESS_FIELD_SIZE=100 and URANIUS_STRESS_PRESERVE_EVIDENCE=1, the 150 km mixed AI road race passed with 100 classified, 713 ticks, 786 applied AI commands, six splits and no DNF or OTL. Restart at tick 352 took 7487.6 ms. Receipt SHA-256 ee443e403f9e220c358fcb9cc6ff3d45adf8578cad59d4aade67aaf89813ee89 and physical hash afb14bcf436615e0 match the historical 100-rider run. Physical finish 169265.2 ms, terminal request 6410.4 ms, terminal persistence 1020.4 ms, independent audit and replay 44056.6 ms, maximum HTTP state poll 804.1 ms, sampled peak RSS 1408.8 MiB, total harness time 218194 ms. Terminal requests still block for seconds even though the audit is off-thread.

## 2026-12-17 — Integrated review and browser evidence

Final physics regression rerun on b5f28ad5b7d9165ab9b46d773a158542d98e455c engine sources with Node 24.24.0 and esbuild 0.25.4. The fixed 37 names from the CMD loop above were bundled serially for Node CommonJS. Every suite exited successfully with a final PASS line using --offline-only. Fresh legacy hashes BK2 72635c295073dc23, BK3 759b80c5036471bb and BK4 a2766d3c06125cd1 all matched. Separate ITT physics, physical withdrawal and authoritative session checks passed. Live lease takeover retained observed tick 3, a fresh checkpoint owner resumed at tick 2, the stale worker was refused and both owners produced the same verified receipt.

Production build and translation validation passed (eight languages, two strict namespaces, eight Premium files). The build emitted a stale Browserslist data warning. TypeScript 5.9.3 initially reported 2525 diagnostics on the review tree versus 2485 on the exact c65fee2eb4ef92174f2d3d8158078834ab437b0e base. After repairs both runs still exit 2 with 2485 inherited diagnostics. Equal-length checkout paths, identical installed dependencies and --noEmit --pretty false --project tsconfig.json --incremental false produced identical multisets of diagnostic headers after removing checkout roots and source positions (zero added or removed). This is diagnostic parity, not a clean typecheck.

The playable bundle passed. The two-manager parity rerun reproduced all four receipt hashes above. Final serial Node test run covered all five playable sandbox test files plus async verification, ITT, abandonment, AI tour, incident tour, concurrent sessions and singleton continuation. 28/28 passed. Two concurrent 20-rider races classified 40/40 across 46 ticks in 2041.6 ms with 158.3 MiB sampled RSS. No additional parallel capacity is claimed.

Chromium on loopback exercised the bundled quick AI UI with 200 starters and 300 ms automatic ticks. The UI now reads classification.general and displays each synthetic transaction once instead of listing each ledger posting. The browser observed the pending audit with results withheld, then 200 classified riders and five awards. With inline Node ES module launch, the worker originally failed before claim because it used CommonJS require. The worker now imports worker_threads dynamically and uses the global timer. The final inline browser run passed with a maximum 116 ms interval on a 50 ms UI timer and 7175 ms from visible pending state through results checks. No browser errors were observed. Startup faults before claim are now durable technical failures with no settlement. Tests separately inject failure before and after the claim and verify recovery, refusal of unauthorized requests and exactly-once settlement.

Windows CMD execution and private owner sign-off are outstanding. These checks were local on Linux without deployment, external database access or original financial settlement.

## 2026-12-17 — Final asynchronous road runs

Serial isolated tests on 276e3a2. Each completed restart, full audit and deterministic replay before publication. Time is in seconds. Peak RSS is sampled in MiB.

| Riders / km | Classified | Ticks | Restart tick / seconds | Physical finish | Last request | Store | Audit | Max poll | RSS | Total |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 150 / 160 | 150 | 762 | 376 / 14.67 | 363.671 | 10.575 | 1.428 | 102.790 | 0.180 | 2260.1 | 474.49 |
| 200 / 180 | 200 | 865 | 423 / 21.53 | 861.969 | 18.194 | 4.095 | 187.293 | 2.867 | 3353.3 | 1064.20 |

150 riders produced 1290 applied AI commands, 153166237 receipt bytes, physical hash `1a5dc39b92cd5522` and SHA-256 `4674f56855bf56962117970d8b321488f80942bc067fa45715cf0cf5478d0ad5`.
200 riders produced 1863 applied AI commands, 233293770 receipt bytes, physical hash `3efc80bbceb27ac5` and SHA-256 `65ea6b242aace5426edbedd52a63532b60067898b2ae79b5c119e1d85581c196`.

The last 200-rider physical tick peaked at 13.865 seconds. The 18.194-second terminal request includes that computation and 4.095 seconds of persistence. A 2.867-second maximum HTTP poll occurred during verification/publication. No hard UI responsiveness guarantee is supported. Preserve the journal and receipt atomicity during any further work.
