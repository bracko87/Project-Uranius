# 043BL.5 / BL.6 — Private playable sandbox implementation review

Status: local review implementation; not merged or deployed.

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
- Existing offline regression matrix: **37/37 pass** on this branch before the latest doc-only changes.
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
call scripts\run-uranius-multistage-test.cmd
```

## Release status

This branch makes the first genuinely interactive, private, local race test possible. It does not complete BL5 financial-rule reconstruction or the complete BL6 product lifecycle. Current preview is one short single-day race; it has no hosted identity, no interactive multistage lifecycle, no durable multi-process worker, and no verified time-gap/fatigue display. Conditional BL5/BL6 owner acceptance and merge remain separate review gates. No push, pull request, merge or deployment was performed.
