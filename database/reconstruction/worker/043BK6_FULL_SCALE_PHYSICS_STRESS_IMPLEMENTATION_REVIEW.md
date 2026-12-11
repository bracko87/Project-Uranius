# 043BK.6 full-scale physics stress — implementation review

Status: **conditionally owner-accepted and merged into main (2026-12-11)**
Branch: `review/043bk6-full-scale-physics-stress`
Base: `da62e83cbe349b6d0416ff096958e08d2c38750f` (`origin/main`)
Owner baseline: 334/334 accepted within approved scope; formal checklist: 49/60 (unchanged)

Owner-approved conditional BK6 acceptance, 2026-12-11: PR #16 merged final owner-tested head `47fd955b8e5f9d76a967b62763b385ed8e63cd59` at `04fdc7c8ce199c2634fbb06508a7c1f39e5a2bb8`. Acceptance ledger commit `e1f953f41f59c4c312edae8521d99b8d12f5e088` records 334/334 distinct accepted native groups (four new BK6 groups within the approved scope; no reruns counted). Final owner-native regression matrix 37/37 and production build/translation exit 0. Natural mass-start same-tick disjoint and sequential contacts remain unproven and expressly deferred by owner approval; controlled canonical evidence and four-contact saturation are accepted only in demonstrated scope. Fifth-event rejection used a rehashed receipt. BK4 incident chains remain fail-closed. TypeScript remains non-clean (2,485 inherited diagnostics, no added messages in exact-base comparison). Formal 49/60 and all master-plan gates unchanged. This supersedes earlier pending-review status/counts below, not the historical test observations. No official engine activation, hosted database operation or deployment authorized.

The sections below preserve historical implementation snapshots; later evidence supersedes earlier mode/status tables.

## Implemented locally

- Added opt-in `043BK6_full_scale_combined_physics_v1` evidence/receipt contracts and BK3/BK4 adapters. BK1–BK5 callers retain their default topology settings and receipt schema.
- Added BK6 admission floor 1, upper limit 200, active group cap 8 and maximum four pairwise-disjoint contacts per tick. Contact candidates use earliest elapsed contact then sorted group identifiers. Groups participating in overlapping contacts are refused because their post-contact trajectories have not been independently recomputed as a connected sequence.
- Reused BK3/BK4 movement and audit paths; BK6 does not create another movement engine. The existing independent chronology and final replay are called with the selected topology.
- Added an opt-in singleton validation argument to `createInitialState` / `validateSimulationState`; all existing callers default to the prior minimum two riders and teams.
- Added a per-validation `WeakMap` roster index keyed by the newly constructed capability map to reduce repeated rider searches in shared physical movement and workload helpers. No benchmark or immutable receipt cache is introduced.
- Added an offline BK6 acceptance script with a singleton fixture, negative mode/policy checks, and short flat roster fixtures.

## Mode matrix currently wired

| Mode | Riders | Active groups | Contacts/tick | Incident/equipment | Sporting or accounting authority |
|---|---:|---:|---:|---|---|
| BK1–BK5 default | 24–200 where existing adapters require | 3 | 1 | Existing BK4 path only | Refused |
| BK6 BK3 | 1–200 | 8 | Up to 4 pairwise-disjoint | No | Refused |
| BK6 BK4 | 1–200 | 8 | Up to 4 pairwise-disjoint | Existing frozen BK4 card/setup | Refused |

Connected multi-contact sequences, contacts sharing a participant, simultaneous connected components, eight-group natural stress, and BK5 tour/accounting use of BK6 are not accepted by evidence. Overlapping contacts fail closed. No smaller-field multistage adapter is implemented.

## Verification actually performed

- BK6 quick acceptance after changes: **2/4 implemented groups passed**. One-rider singleton race and audit passed. Short 1 km synthetic flat races and audits passed for 2, 8, 23 and 24 riders; the 201-rider rejection assertion passed.
- BK3 acceptance after roster indexing: **4/4 PASS**. Natural contact remained at 1100.704 seconds / 12.331708 km. This was one run, not a controlled benchmark.
- BK4 acceptance: **3/4 groups passed**. The final adversarial group was cancelled after several minutes of CPU work. Do not report the BK4 suite as passing.
- App build: `npm.cmd run build`, exit 0. Translation check passed (8 languages, 2 strict namespaces, 8 Premium files); stale Browserslist data warning only.
- Whitespace: `git -c core.whitespace=cr-at-eol diff --check` passed before the final policy/negative-test edits; rerun before commit.
- Targeted TypeScript 5.9.3 check returned inherited diagnostics from imported modules. Two new BK6 receipt typing errors were fixed; the subsequent diagnostic filter returned no BK6-file matches but command status remained 1 due inherited failures. Full-project typecheck was interrupted above 2.5 GiB RSS without a result. Exact-base/review normalized TypeScript comparison is unrun.
- Existing 37-suite matrix, BK5, legacy AH/BH and final BK4 adversarial group were not fully rerun.

## Stress/performance coverage not completed

After roster-index changes, 1 km/100- and 150-rider flat races completed with audits; simulation-only times were 5,123.2 ms and 15,076.9 ms. A 200-rider short-route run/audit did not complete within several minutes and was cancelled; the exact phase of failure was not independently determined. These are short-distance, uncontrolled observations; they do not establish full-scale performance or an optimization.

No 100 km/100-rider, 150–200 km/150-rider, 200–250 km/200-rider, or 21-stage >=3,000 km tour was simulated. No actual 8-group topology, multi-contact race, smaller-than-24 OTL tour, persistent fatigue/recovery/equipment/resource/GC continuity, full independent tour ledger audit, receipt byte count, controlled three-run baseline, process peak RSS or GC sample was obtained. Those are acceptance blockers.

## Reproduction (Windows CMD)

From the BK6 worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
if not exist .bk6-test-build mkdir .bk6-test-build
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6.mjs
node .bk6-test-build\bk6.mjs --offline-only
```

The longer optional `node .bk6-test-build\bk6.mjs --offline-only --full-scale-admission` adds 100/150/200-rider short 1 km cases; it is not the required full-distance matrix and did not complete through 200 riders. Existing regression commands:

```cmd
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3.mjs
node .bk6-test-build\bk3.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4.mjs
node .bk6-test-build\bk4.mjs --offline-only
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

These commands must be rerun after final edits; the recorded BK4 invocation did not complete all groups. No remote, production, hosted database, deployment, merge or official activation was used.

## BK6-A performance investigation and regression restoration (2026-12-06)

The BK4 suite was rerun on exact base `da62e83cbe349b6d0416ff096958e08d2c38750f` and the BK6 branch, same Node **v24.23.0**, dependency tree and acceptance bundle semantics. Base passed **4/4 in 375,194.8 ms**; pre-optimization BK6 passed **4/4 in 355,265.2 ms**. Both retained the 90-second / 15-rider split and natural contact at 1,500.130 s / 15.474784 km. The earlier stop was a manual cancellation of a long synchronous audit, not a regression or test assertion failure.

V8 profiling measured **311.85 s / 189,154 samples** before and **92.09 s / 55,878 samples** after the exact-hash optimization. The original `hashByte` BigInt arithmetic consumed 197.81 s of the first profile. The replacement uses exact unsigned 32-bit limbs for the same FNV-1a state; the 64-bit hash representation, UTF-8 bytes and receipt digest pass count are unchanged. Independent BigInt-reference checks passed 109/109 cases. The optimized profile's largest samples are deterministicHashString 50.63 s, canonicalizeInternal 13.17 s, createCanonicalHashedValue 11.18 s and garbage collection 2.60 s. Receipt hash generation remains significant and necessary.

Final BK4 acceptance passed **4/4**. Its 24-rider stage measured **1,025.6 ms generation** and **6,650.4 ms for independent audit plus deterministic replay**, with 60 ticks, 147 slices, four lifecycle events and a 22,114,244-byte JSON receipt. Heap usage sampled after generation/audit was 62.8/180.5 MiB. A separate 100 ms OS poll sampled maximum Node working set at 515.7 MiB over 60 seconds. It is not a heap peak. The auditor owns the mandatory replay boundary, so this report does not pretend that the combined audit/replay time is an audit-only timing.

The full inherited regression matrix passed **37/37**. Dedicated BK5 passed **4/4** including the compact 21-stage (42 km, 198 ticks, 25 initial / 24 continuing) case at 17,795.4 ms and 91.0 MiB observed heap; AH/BH cases passed as part of this suite. The application build passed. Exact-base/review TypeScript 5.9.3 runs with the same config, dependencies and 8 GB heap both exited 2; 2,488 base diagnostics reduced to 2,485 review diagnostics. Full normalized diagnostic multiset comparison found three removed BigInt-literal errors and one unchanged TeamState diagnostic shifted from line 387 to 388 due the BK6 state-validation addition; there were no newly added diagnostic messages.

BK6 roster admission passed at 1, 2, 8, 23, 24, 100, 150 and 200 riders, including audit/replay for the 100/150/200 four-tick flat controls; 201 is rejected. The natural 24-rider topology control independently audited three splits, four maximum active groups and one physical contact. Rehashed dropped-rider tampering was rejected. A 20 km extension also yielded one contact. Multiple contacts within one tick, a natural eight-group field and connected sequential contact remain unverified. No full-distance stages or 3,000+ km tour were attempted. BK6 remains incomplete; the owner baseline is 330/330, checklist 49/60.

## BK6-B continuation (2026-12-07)

Starting point: branch `review/043bk6-full-scale-physics-stress`, commit `777a35ca1783cd18bcfb55811e9f33627baf6903`; exact base `da62e83cbe349b6d0416ff096958e08d2c38750f`. The worktree contains a user-owned untracked `.bk6-test-build/bk6.mjs`; it was preserved and the temporary profiling artifacts were not added to Git.

### Implemented and locally verified

- Natural eight-group fixture: 48 fictional heterogeneous riders, 8 active groups, 7 actual splits, 111 ticks, zero contacts; independent receipt audit and deterministic replay passed. The cap was reached exactly and was not exceeded.
- Existing 24-rider BK6 scenario: three actual splits, one natural contact and four maximum active groups; independent audit passed. It is not a multi-contact fixture.
- Additional rehashed attacks on the 24-rider receipt cover omitted contact, wrong contact time, forged group membership, duplicated rider workload, terminal reserve, duplicate contact and dropped cohort. The independent BK6 audit rejected each.
- Streaming deterministic value hashing and a streaming JSON UTF-8 byte counter avoid allocating one monolithic JSON receipt string; the canonical value hash remains byte-compatible with the historical FNV implementation. The complete combined receipt comparison now uses recursive structural equality instead of materializing two large JSON strings. Explicit contact list chronology remains deterministic and verified.
- FNV compatibility: **109/109** exact frozen strings; streaming canonical-value hash and JSON byte count: **110 equivalence cases**.
- Focused BK3, BK4, BK5 and legacy-tour suites passed **4/4** each. The BK5 tour suite also completed existing BH three-stage and compact 21-stage controls. App build exited 0; CRLF-aware whitespace passed after documentation changes. Full exact-base TypeScript 5.9.3 comparison completed as recorded in TEST_REPORT.md.

### Realistic-distance and profile evidence

The 100-rider 10 km synthetic mixed-surface control completed **46 ticks / 89 slices**, one split, zero contacts, all 100 classification entries and a 134.368 s finish span. Generation **38,180.3 ms**; independent audit plus deterministic replay **230,170.3 ms**; serialized JSON size **322,352,798 bytes**. Node phase snapshots: after generation **86.6 MiB heap / 227.5 MiB RSS**, after audit **133.4 MiB heap / 259.9 MiB RSS**. These are phase snapshots, not peak samples.

The bounded 100-rider 100 km attempt generated in **204,630.9 ms**, but independent audit/replay did not finish within a 15-minute total bound and was stopped. Manual RSS observations reached **355,938,304 bytes (355.9 MB / 339.5 MiB)**; no sampled peak or completed receipt digest/size is available. The 150-rider and 200-rider full-distance cases were not attempted because the 100 km audit gate failed.

CPU profiling the focused BK6 command recorded **154,060 samples / 263.147 seconds** across all fixtures. The measured self-time hotspots were canonical hash-token traversal (**132.699 s**), canonical JSON value traversal (**92.700 s**), JSON-byte counting (**5.495 s**) and structural receipt equality (**5.289 s**). These are complete receipt integrity checks and must remain; this evidence does not justify removing hash/audit/replay passes. The later ASCII-byte fast path preserves exact hashes, but no controlled before/after speedup is claimed for it.

### Outstanding blockers (BK6 remains incomplete)

- The eight-group race naturally split but produced no contact; no two disjoint contacts in one tick have been demonstrated.
- Same-participant sequential/chained contact remains fail-closed. The runner computes opening trajectories and rejects overlapping contacts; it does not recompute the remaining-time trajectories after each contact. The independent auditor also does not support this topology.
- No full-distance stage has passed independent audit. The 100 km generation alone is not acceptance. There is no 150–200 km 150-rider event matrix or 200-rider 200–250 km matrix, including all required incident/helper/equipment interactions.
- The >=3,000 km tour, reduced-field BK6 multistage carryover, and BK6 acceptance groups 3/4 remain unimplemented/unverified.
- A true sampled peak process RSS measurement and complete 37-suite rerun remain outstanding for this continuation.
- Exact-base TypeScript 5.9.3 comparison: both exits **2**; base **2,488/4,800**, review **2,485/4,797**. Three inherited BigInt-literal errors were removed. Source-position/path-truncation differences remain in inherited diagnostics; no BK6 code/test diagnostics remain. This is not a clean compile.

Owner baseline remains **330/330**, checklist **49/60**. No production/hosted DB access, merge, deployment, remote push or official engine activation occurred.

### Windows CMD reproduction for this continuation

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk6-review
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCanonicalHashFastPathAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\hash.mjs
node .bk6-test-build\hash.mjs
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedFullScalePhysicsAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk6.mjs
node .bk6-test-build\bk6.mjs --offline-only
node --max-old-space-size=2048 .bk6-test-build\bk6.mjs --offline-only --profile-10km
node --max-old-space-size=2048 .bk6-test-build\bk6.mjs --offline-only --full-distance-100
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedCrosswindEchelonAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk3.mjs
node .bk6-test-build\bk3.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedIncidentEquipmentAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk4.mjs
node .bk6-test-build\bk4.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\bk5.mjs
node .bk6-test-build\bk5.mjs --offline-only
call ..\node_modules\.bin\esbuild.cmd tests\uraniusMultistagePhysicalTourAcceptance.ts --bundle --platform=node --format=esm --outfile=.bk6-test-build\legacy-tour.mjs
node .bk6-test-build\legacy-tour.mjs --offline-only
npm.cmd run build
git -c core.whitespace=cr-at-eol diff --check
```

## BK6-B receipt architecture and corrected full-distance audit follow-up (2026-12-07)

The BK6 receipt now uses version `043BK6_compact_physical_refs_v1`. Echelon formation, rider-slot and rotation evidence is represented once in physical movement slices; ordered per-tick references are validated exactly against the slices before the independent audit. Missing, reordered or rehashed invalid references reject. Internal BK6 verification validates one outer digest, runs the complete nested BK2/BK3/BK4 independent assertions on the same receipt, and performs one final deterministic full-scale replay. Public standalone audit APIs still perform their own digest and replay; there is no public bypass.

Hash compatibility remains **109/109** legacy FNV cases. Streaming value/hash equivalence is **114** cases including numeric-index keys (`1`, `2`, `10`), nested/mixed keys and ECMAScript index boundaries (`0`, `4294967294`, `4294967295`, leading-zero, negative and decimal-looking keys). The streaming canonical traversal now reproduces historical `JSON.stringify` integer-index ordering.

The owner-supplied earlier 10 km reference was 38,180.3 ms generation, 230,170.3 ms audit plus replay and 322,352,798 serialized bytes. A separate local pre-change run of the same fixture measured 33,744.6 ms, 192,093.6 ms and the same 322,352,798 bytes. After the refactor and the corrected full crosswind chronology audit, the 10 km rerun measured **22,955.5 ms generation**, **40,742.1 ms audit plus mandatory replay**, **23,546.2 ms standalone replay**, and **317,250,711 receipt bytes**. The full profile command's 100 ms OS working-set sample peaked at **319,340,544 bytes**. The legacy-expanded echelon section would be 5,107,098 bytes; the compact reference is 4,960 bytes.

The requested 100-rider **100 km** stage passed full independent audit and deterministic replay: **522 ticks, 3,159 slices, seven splits, zero contacts, 100 classified finishers**, 3,465.511678-second finish span. Generation was **107,722.5 ms**; audit plus its mandatory replay **181,590.2 ms**; a separate exact replay **98,285.7 ms**; JSON receipt **1,725,453,080 bytes**. A 100 ms OS working-set sampler observed **408,313,856 bytes** peak; phase heap readings were 104.7 MiB after generation and 237.3 MiB after audit. Expanded echelon evidence would be 47,874,021 bytes; the compact references use 177,661 bytes. The separately reported replay is an additional run, so generation + audit + replay is not the acceptance call's combined time.

Counters for the 100 km phases: generation invoked the physical simulation once and the full-scale runner once, with five canonical value hash traversals and one full-scale receipt-hash operation; audit did the same one simulation/runner with eight traversals and two receipt-hash operations; standalone replay did one simulation/runner and five traversals. Therefore the audited composition does not perform nested duplicate full simulations. Independent assertions still verify topology, movement, exposure/cooldown, formation, incident, equipment, workload, classification and compact references before/around replay.

The regression run exposed a real chronology auditor control-flow defect: an extra closing brace ended the per-tick loop during incident-onset processing. The crosswind exposure witness was therefore caught only by final deterministic replay. The loop scope is corrected and the rehashed per-rider exposure case now rejects with the independent exposure/recovery assertion. BK2, BK3, BK4 and BK5 focused suites pass **4/4 each**; the legacy AH/BH tour suite passes **4/4**; BK6's implemented admission/topology groups pass; hash tests pass as stated. Production build and CRLF-aware whitespace checks pass.

TypeScript 5.9.3 exact-base/review comparison used identical compiler, configuration, dependencies and 8 GiB heap. Base: exit 1 with 2,488 diagnostics / 4,800 lines. Review: exit 2 with 2,485 diagnostics / 4,797 lines. The normalized comparison reports nine line-level differences and three full-message multiset differences: three inherited BigInt-literal diagnostics were removed, the existing TeamState error moved one line, and two inherited breakaway test union messages have truncation variants from the distinct checkout path lengths. No BK6 source/test diagnostic was observed, but exact parity is not claimed and typecheck remains non-clean.

The 100 km stage gate now passes. No 150-rider, 200-rider full-distance stage or 21-stage BK6 Grand Tour was attempted. Same-tick multi-contact/sequential trajectory recomputation remains fail-closed and unverified, as do the larger fields and BK6 acceptance groups 3/4. The owner-verified baseline remains 330/330, checklist 49/60; these local source-review refinements do not add owner acceptance groups. Reproduction commands are in the latest `TEST_REPORT.md` BK6 section.

## BK6-B compact individual workload evidence and full-distance matrix (2026-12-07)

Work continued on `review/043bk6-full-scale-physics-stress` from owner-published head `20ffb80ae9cfbda73a67a34a2d42e3da081385d6`, exact base `da62e83cbe349b6d0416ff096958e08d2c38750f`. The owner baseline remains 330/330 and formal checklist remains 49/60.

### Implementation

`bk2Work` now accepts an internal BK6-only compact workload option. In BK6, each workload row carries `sliceRef:{raceSecond,groupId,riderId,sliceIndex,fromSecond,toSecond}`, `grossCost`, `efficiencyMultiplier` and `uncappedCost`; it no longer spreads the whole physical slice. Each canonical movement slice retains all movement, road, weather, surface, shelter and echelon data once. The receipt is explicitly versioned `043BK6_compact_physical_workload_refs_v2`. The option is passed only by the BK6 runner and internal replay/audit path; legacy BK1–BK5 formats remain expanded.

The BK6 audit independently checks each reference against the exact tick, group, rider, slice order and chronological endpoints. It recomputes workload values using the accepted operation order and checks energy accounting before the final deterministic replay. Rehashed missing, duplicate, reordered, cross-group, cross-rider and forged-value records reject. A 24-rider bounded control verifies that the optimized legacy-expansion byte calculation exactly matches a materialized JSON projection. The new compact-weather reference path fails closed if a canonical weather slice is absent. The BK6 timeline may include up to 2,048 combined weather/rotation boundaries; other modes retain the previous 512 default.

No public audit bypass, mechanics/coefficient change or suppression of movement evidence was introduced. Internal BK2/BK3/BK4 independent assertions still run once, and one mandatory complete deterministic replay is performed. Public legacy audit functions retain their own prior replay contracts.

### Evidence and performance

The 100-rider/10 km fixture's 46 ticks and 89 slices were restored to the earlier weather timetable before comparison. The owner-reported earlier measurement was 38,180.3 ms generation, 230,170.3 ms audit plus mandatory replay and 322,352,798 serialized bytes. Current: 1,241.0 ms generation, 12,418.4 ms audit plus mandatory replay, 1,192.5 ms standalone replay, 6,162,712 receipt bytes and 306 MiB sampled RSS. Compact workload arrays use 1,179,567 bytes; their prior expanded form would use 312,267,575 bytes, an exact 311,088,008-byte duplicate-evidence reduction. The whole receipt with just these workload records expanded projects to 317,250,720 bytes; earlier echelon compaction accounts for the remaining size reduction.

The restored 100-rider/100 km fixture matches the prior 522 ticks, 3,159 slices and seven crosswind splits. All 100 riders were classified; the stage finish span is 3,465.511678 s. Generation was 10,881.8 ms, audit plus mandatory replay 74,623.5 ms, separate replay 10,726.0 ms, receipt 59,213,740 bytes, sampled RSS peak 445 MiB. Compact workload arrays removed 1,666,239,349 bytes of repeated physical evidence (projected expanded workload arrays 1,676,708,502 bytes; compact 10,469,153 bytes). Projected whole expanded receipt 1,725,453,089 bytes differs from the earlier 1,725,453,080-byte receipt by nine version-envelope bytes.

| Stage | Ticks / slices | Verified actual events | Generation | Audit + mandatory replay | Separate replay | Receipt size | 100 ms sampled peak RSS |
|---|---:|---|---:|---:|---:|---:|---:|
| 150 riders / 150 km | 781 / 4,713 | 6 crosswind splits; 1 contact; incident, repair, helper pickup; 150 non-neutral equipment adjustments; 523 wet cobble slices; 3 weather regimes | 23,602.6 ms | 211,142.6 ms | 23,235.6 ms | 125,148,274 B | 659 MiB |
| 200 riders / 200 km | 1,047 / 6,345 | 6 crosswind splits; 1 contact; incident, repair, helper pickup; 200 non-neutral equipment adjustments; 694 wet cobble slices; 3 weather regimes | 40,644.1 ms | 447,008.8 ms | 42,344.3 ms | 219,095,283 B | 944 MiB |

Both stages passed full independent receipt audit and deterministic replay, with all riders classified. The compact workload rows avoid 5,353,530,374 bytes at 150 riders and 12,159,818,622 bytes at 200 riders. The BK6 full-scale handoff's provisional 200-rider generation-plus-audit/replay target of 120 s is missed at 487.7 s; sampled peak RSS is under the 2 GiB target. Audit times include the mandatory deterministic replay. Separate replay is additional measurement. Each generation, audit, and standalone replay phase invokes one physical simulation/full-scale runner; the audit does not invoke nested full simulations. Generation uses five canonical traversals and one full-scale receipt hash; audit uses eight traversals and two receipt hashes; standalone replay uses five traversals. Hash diagnostic tests pass 109/109 frozen FNV cases and 114 streaming equivalence cases.

### Final local checks

The BK6 focused admission/topology checks pass 2/2 implemented groups, including the natural eight-group, seven-split audit fixture. The 37-suite inherited regression matrix passes 37/37. Separate BK4, BK5 and legacy AH/BH suites pass 4/4 each. The app production build and CRLF-aware whitespace checks exit 0. TypeScript 5.9.3 exact-base/review: base exit 1 with 2,488 diagnostics / 4,800 lines; review exit 1 with 2,485 / 4,797. There are nine line-level differences and three normalized message differences, all from three removed inherited BigInt errors, one inherited TeamState line shift and path-truncated variants of two inherited breakaway errors; no new diagnostics were introduced. The typecheck remains non-clean.

### Remaining limitations

The individual full-distance matrix 100/100, 150/150 and 200/200 passes. The provisional 200-rider runtime target does not. Same-tick multiple contact and sequential/chained post-contact trajectory recomputation remain unsupported and unverified. The >=3,000 km BK6 Grand Tour and reduced-field BK6 multistage continuation were not attempted. The 330/330 owner baseline and 49/60 checklist remain unchanged; no BK6 milestone/task is newly owner-accepted. No remote push, merge, hosted database, deployment or official-engine activation occurred. The complete CMD reproduction commands are recorded in the corresponding latest `TEST_REPORT.md` section.

## BK6-C.3B native Grand Tour evidence review and BK6-B next-step design (2026-12-09)

The owner supplied native results for two completed runs of the pinned synthetic 21-stage packet. I did not regenerate either tour. I inspected the retained stage files under `.bk6-test-build/bk6-c3a-grand-tour-1796832840894` and `.bk6-test-build/bk6-c3a-grand-tour-1796834212668` using a local read-only Node evidence inspector. Each store contains 21 stage reports, a manifest and an audit-complete marker. Both manifests bind packet SHA-256 `7965fc3d7ee2064df71887c3ead04cd30d387609f98acbe524894d0d9beaa747`; both markers state that all 21 independent accounting audits and mandatory physical replays passed. The two tour SHA-256 values match exactly at `ef2370b72841bec400ee18d88e09258590de1c6daa2efd45a679c7b174954368`; all 21 stage-report hashes also match pairwise. The sequential stage ledger links each receipt's prior hash to the preceding stage receipt hash. No OTL rider re-entered a later physical start. Both reports total 3,360 km, 1,691 actual stage starts, 1,666 stage finishers and 25 unique OTL exclusions; the final GC has 75 riders. Each tour records 14,982 ticks, 73 physical separation events, zero contacts and two controlled incident lifecycle events.

The retained receipts show 10,146 equipment resource rows with condition decreases, 40 supply units consumed and 10 depleted supply allocations (no negative stock), and 2,200 dated recovery rows. Recovery dates include the two scheduled rest-day transitions. Wet cobblestone traversal is recorded on stages 3, 6, 9, 12, 15, 18 and 21, totaling 1,950 wet/severe-or-moderate cobble movement slices. Both runs' stage-by-stage counts and identities match. These are counts from stored stage evidence, not inferred from the packet alone.

Native timing and memory values are owner-provided, not independently remeasured: second-run generation 209,915.4 ms; independent audit plus mandatory replay 1,167,159.3 ms; streaming digest 39,283.9 ms; logical receipt size 1,597,832,198 bytes. The owner reported an OS working-set observation of 1,495,535,616 bytes before termination. The two evidence directories do not contain wrapper stdout/stderr or process-monitor records. The owner subsequently confirmed Node exit 0, wrapper exit 0, elapsed time 1,416.8 seconds and sampled peak RSS 1,318.2 MiB; both provisional Grand Tour performance targets passed. No Grand Tour was rerun for this review.

### BK6-B analytical contact feasibility update (2026-12-09)

For the frozen nested-split candidate, the first post-split tick (30–60 s) moves the 16-rider A+B cohort from 0.226966000 to 0.409708000 km at 21.929040 km/h while C moves to 0.543676000 km at 38.005200 km/h; the gap grows from zero to 0.133968000 km. Immediately after the second split (60–90 s), B trails C by 0.133968000 km at 24.576000 versus 32.813669937 km/h, widening the gap to 0.202615249 km. A starts co-located with B but moves at 19.295040 versus 24.576000 km/h, ending 0.044008000 km behind. B is pursuit-eligible at the configured zero local crosswind; A's `target_not_front` is an eligibility classification, not a physical-contact guard.

The engine's canonical terrain/cobble pace calculations for this exact frozen roster preserve A<B<C and A<BC/AB<C at sampled gradients 0%, 6.037735849% (the actual climb), 12%, 20%, 30% and asphalt/moderate/severe cobble. Energy endpoint evaluations at 0 and 100 preserve these relevant orderings as well. At the actual climb and severe cobble, A/B/C/AB/BC are 16.739357/21.320839/26.976521/19.024477/23.829370 km/h. Therefore B→C cannot be the first contact and A cannot first contact B; neither resulting merged cohort is faster enough for the required next contact. The actual course is severe cobble through 0.7 km then asphalt, calm and constant-bearing. No one-candidate full-runner execution was justified by these results; no general claim is made about other admitted rosters or route/weather packets.

The existing candidate was rerun for early-interval diagnostics and its ordinary independent receipt audit/replay passed. The scheduler, physics, runner gate and authority rules are unchanged. The full-race gate remains `allowSequential:false`; BK4 chains remain fail-closed. See `TEST_REPORT.md` for the measured gaps, relative speeds, energy-endpoint values, compatibility hashes and CMD reproduction.

### BK6-B sequential full-race contact gate and bounded fixture

The shared scheduler already orders real candidates chronologically, recomputes trajectories after a contact and accepts a private `allowSequential` switch. The complete runner calls it at `combinedSurfacePhysicalStage.ts:1067-1068` with `allowSequential:false` for all modes. The full-scale BK3 and BK4 wrappers both use this core at `:1296-1310`; the full-scale receipt auditor verifies BK2 topology/workload, BK3 exposure chronology, wrapper authority/digests and then performs its mandatory replay. The controlled chronological component and receipt-row auditor are not a substitute for this end-to-end path.

The smallest candidate runner change, after an end-to-end fixture passes, is to scope the switch to `topology===BK6_TOPOLOGY && context!==undefined && extension===undefined` (BK6 BK3 only). Legacy topology, every BK4 incident extension and all ambiguous connected simultaneous contacts must continue to pass `false`/fail closed. Do not make this change yet: no full-runner receipt with a chained contact has passed both independent audits and replay, and enabling it now would expose an unverified path.

Bounded fixture design (no search executed): start from the already admitted synthetic 24-rider / 6 km race and its existing crosswind/cobble split mechanics. Construct the required three groups in ancestry order: front group C, middle dropped cohort B targeting C, and rear dropped cohort A targeting B. Preserve the accepted tick size, group limit, road/course validations and all physical coefficients. Use one prevalidated fixed course/weather packet to place both contacts inside a single world tick after the three groups exist. Tune only fictional rider attributes already admitted by the schema and/or a valid existing weather interval. Choose relative paces so B catches C first; after that merge, the aliased target makes A pursue the newly created BC identity, and A must naturally catch BC later in the same tick. The second intersection must be solved from the recomputed BC suffix, not the superseded B path. Freeze one fixture after validation; do not loop over ticks or randomized variants.

Acceptance for that fixture is the actual `runCombinedFullScalePhysicalStage` followed by `auditCombinedFullScaleReceipt`, with exactly two ordered contacts, non-identical contact times strictly inside the same tick, three-to-two-to-one membership transitions, removal of consumed B/C and intermediate BC identities at the next tick, and a complete classification. Rehashed attacks must independently reject an omitted or reordered contact, stale alias, altered membership/position, duplicated or gapped workload, incorrect exposure and forged terminal energy before final replay. The mandatory deterministic replay must then match the complete full-scale receipt. A narrowly scoped internal runner test seam may exercise the BK6 BK3 runner only if it calls the same canonical core and leaves audit behavior unchanged; no public audit bypass or caller-controlled production toggle is acceptable.

One bounded 24-rider / 6 km candidate was constructed with three eight-rider capability bands, severe cobble from 0 to 0.7 km, a climb to 420 m, calm wind, and the frozen 30-second tick. The canonical public full-scale runner naturally formed the required ancestry: `g0` split 16 riders at 30 s / 0.226966 km; that dropped group split 8 riders at 60 s / 0.409708 km, producing rear A → middle B → front C. All 24 riders were classified; the ordinary receipt passed the complete independent BK2/BK3 audit and mandatory deterministic replay. It contained **zero contacts**, so no chained receipt, adversarial chain mutation or sequential audit/replay was possible.

Exact late-stage physical blocker: during tick 690–720 s, C (`g0`) moved 5.442727023→5.674007212 km at 27.753622642 km/h; B (`g0:cobble:30`) moved 4.324275901→4.509352631 km at 22.209207547 km/h, starting 1.118451122 km behind C. B's local crosswind was 0 km/h and its pursuit eligibility was true (`weakening_wind`), but its relative pace deficit was **5.544415095 km/h**, so the gap widened to 1.164654581 km by tick end. A (`g0:cobble:30:cobble:60`) moved 3.503125557→3.649162664 km at 17.524452830 km/h, starting 0.821150344 km behind B. A was 4.684754717 km/h slower than B and its active pursuit witness was ineligible (`target_not_front`) because B still targeted C. In tick 720–750 s the gaps widened again: B–C from 1.164654581 to 1.210858040 km, A–B from 0.860189967 to 0.899229589 km. Thus B never contacts C and A cannot then contact a recomputed BC group. This is the single candidate result; no second variant was attempted.

The BK6 production runner and audit were not changed; `allowSequential:false` remains in force and BK4 incident chains remain fail-closed. The new frozen negative candidate control is `tests/uraniusBK6SequentialFullScaleRaceAcceptance.ts`. A chained receipt and its omission/reordering/alias/movement/workload adversaries remain unverified. Next work requires a separately authorized fixture-design assignment; do not broaden this failed candidate or tune its inputs in place. Owner acceptance remains 330/330 and formal checklist remains 49/60.

## BK6 final full-scale performance optimization (2026-12-09)

The owner supplied the latest completed full-distance measurements. All three stages passed independent audit, mandatory replay and standalone exact replay with exit code 0: 100 riders/100 km 29,554.1 ms combined, 448 MiB RSS, 59,213,740 receipt bytes; 150/150 km 85,120.7 ms combined, 660 MiB, 125,148,274 bytes; 200/200 km 207,574.8 ms combined, 915 MiB, 219,095,283 bytes. The provisional 200-rider target is 120,000 ms and remains unmet; the Grand Tour was not rerun.

On task-start commit `0ead4fe8766114b4e122c24fc3813205909b80e6`, the 100-rider/10 km profiling fixture was run three times on Node v24.23.0. Its baseline median was 11,253.7 ms audit-plus-mandatory-replay, 1,228.1 ms generation, 1,060.9 ms standalone replay, 329 MiB sampled RSS, and 6,162,712 receipt bytes. A Node CPU profile sampled the full short-acceptance process; major self-time contributors included structural equality, canonical hashing/order, BK2 core audit, echelon build and cobble suitability. BK4 incident/equipment logic is not covered by this BK3 fixture and was not optimized.

One bounded optimization pass removed object-key sort allocations from receipt equality, retained canonical numeric-key byte order while sorting only non-index keys for streaming hashes, and memoized immutable cobble-suitability scores per freshly validated invocation. Three repeated optimized runs had median 7,227.6 ms audit-plus-mandatory-replay (-35.8%), 1,099.6 ms generation (-10.5%), 1,006.3 ms standalone replay (-5.1%), and 312 MiB sampled RSS (-5.2%). Receipt bytes remained 6,162,712, and simulation/hash invocation counts and full audit/replay evidence remained unchanged. Hash checks passed 109/109 legacy FNV cases, 114/114 streaming equivalence cases, and exact legacy BK2/BK3/BK4 receipt digests. See `TEST_REPORT.md` for the individual repeated measurements and exact commands.

The 200-rider benchmark is prepared for the owner to rerun after this optimization using `--offline-only --full-distance-200`; it was not run locally. No sequential-contact fixture, Grand Tour, host, deployment or official-engine path was touched. Owner acceptance remains 330/330; formal checklist remains 49/60.

## Owner-native optimized 200 km result and equality correction

Owner-native run from `d06658ecc295ac2af6031f15cf2deec14a927b1e` passed independent audit, mandatory replay, standalone exact replay and Node exit code 0: 200 riders / 200 km, generation 10,311.2 ms, audit plus mandatory replay 90,723.3 ms, combined 101,034.5 ms, standalone replay 10,452.2 ms, sampled peak RSS 951 MiB and 219,095,283 receipt bytes. It completed 1,047 ticks / 6,345 slices with six crosswind splits and one physical contact. Both provisional targets (120,000 ms combined and 2,048 MiB RSS) passed. This native benchmark was owner-supplied and was not repeated for the correction.

The receipt comparator was tightened to require own enumerable right-side keys, preserving exact `Object.keys` semantics while retaining allocation-light traversal. Focused tests cover non-enumerable key substitution, inherited keys, reordered keys and nested values. For `canonicalSerialization.ts`, the lines reported by default Git whitespace checking contain CRLF terminators, not trailing spaces. A path-specific `whitespace=cr-at-eol` attribute resolves `git diff --check` and `git show --check` without changing the file's line endings. Owner acceptance remains 330/330 and formal checklist remains 49/60.

## BK6-B canonical controlled contact runner integration (2026-12-10)

The focused acceptance suite's earlier six-variant speculative natural-race block was removed. Its established four-group disjoint and three-group chained fixtures now use an explicitly validated `@internal` opening-state option on the shared canonical BK2/BK3 race core. The public `runCombinedFullScalePhysicalStage` call does not receive this option and still has `allowSequential:false`; BK4 incident chains remain rejected. The acceptance path reuses full race movement, the shared contact scheduler, receipt rows, next-tick topology/finalization, classification, independent BK2/BK3 receipt audits and mandatory deterministic replay. The opening state binds group identities, exact rider partition, positions and forward acyclic pursuit graph; starting energy comes only from the frozen synthetic rider evidence.

Both controlled races had exactly two first-tick physical contacts, continued under the canonical stage loop through changing post-contact crosswind, and classified all eight riders. The disjoint sequence completed 22 subsequent ticks and the chain 23; both showed three later crosswind splits and cooldown evidence (max timestamps 390 s / 540 s). Independent audit accepted complete movement/workload and rejected rehashed omitted/reordered events and a forged contact position. Exact owner-verified historical BK2/BK3/BK4 hashes remain unchanged. This verifies controlled runner integration only; a naturally occurring full-race chained contact remains an open acceptance limitation. Owner acceptance is 330/330; formal checklist is 49/60.

## BK6-B natural candidate and controlled-mode validation (2026-12-10)

`validateBK6AcceptanceGroups` now enforces the runtime mode set (`disjoint` or `sequential`) rather than relying on TypeScript union types. The BK6 acceptance test checks unknown mode rejection for both controlled generation and audit, and verifies that the normal `auditCombinedFullScaleReceipt` rejects a controlled envelope. The full public race runner remains on `allowSequential:false`; BK4 incident extension paths remain fail-closed.

One fixed 24-rider / 6 km synthetic mass-start candidate was run through the ordinary full-stage generator and `auditCombinedFullScaleReceipt`. Two legitimate cobble splits at 30 s / 0.264160 km and 60 s / 0.468576 km produced target ancestry A -> B -> C. A physically caught B at 112.984467 s / 0.818569 km; the full 24-rider classification, independent audit and mandatory replay passed. At that event C was 0.102768 km ahead. AB closed at 2.2215 km/h, while only 0.078664 km / 19.121 s remained to the 1.0 km profile boundary; maximum downhill closure was 0.011800 km and a 0.090968 km residual remained. The flat segment then constrained both groups to 18.6951599619 km/h. The one-candidate budget was honored; no alternate configuration was attempted. This demonstrates one natural catch, not a second same-tick intersection. No sequential runner enablement was committed.

Verification on this task's working tree: focused BK6 offline suite PASS; BK3 4/4; BK4 4/4; historical BK2/BK3/BK4 hash harness 3/3 exact. No long-distance benchmarks or Grand Tour were run. Owner acceptance remains 330/330, formal checklist 49/60. See `TEST_REPORT.md` and `BLOCKERS.md` for reproduction commands and full measurements.

### Early gap-compression follow-up (2026-12-10)

Recovered task state at published HEAD `abf977174d04c03a5a421c7fdea783ee3a7cab1c`. Preserved the original 24-rider / 6 km mass-start candidate as the negative control: its two natural splits and one A→B contact remain, while the second contact is still physically absent.

Two analytically derived packets were run, with no randomized search. Candidate 1 put a saturated wet 5 m-radius downhill immediately after the first split, followed by a steep climb. The eight-rider follower and 16-rider target began level at 0.264160 km, separated by 0.835 m at 31 s and naturally rejoined at **32.683966 s / 0.276845 km**. The race recorded one real contact, classified all 24 riders and passed ordinary independent audit plus mandatory deterministic replay. The full-race state then evolved into three total cobble separation events (including the original split and later 90 s / 120 s splits). Candidate 2 placed a wet corner at 0.55–0.60 km and a 20% climb after it. It preserved two splits and passed ordinary independent audit/replay, but had no contact: B–C gap narrowed from 87.287 m at 60 s to 45.243 m at 90 s, while A–B separated by 2.121 m. B's mean relative closure was 5.0453 km/h but 45.243 m remained at tick end; A was 0.2545 km/h slower than B on average. In the following tick the B–C gap widened by 20.765 m and A–B by 2.669 m.

The detector now lets equal-opening trajectories reach the existing strict crossing solver only in the explicit BK6/BK3 full-stage path, while still skipping a follower that is already ahead. Legacy modes and BK4 extension paths retain the old guard. The solver's positive-time and strict-crossing rules prevent time-zero contacts and near-miss acceptance. The public sequential-chain gate remains fail-closed; BK4 incident-chain restrictions remain unchanged. No third candidate or long-distance test was run. Owner acceptance remains 330/330 and formal checklist remains 49/60. Focused test details and reproduction commands are in `TEST_REPORT.md`.

### Contact boundary hardening (2026-12-10)

The BK6 `allowEqualOpening` detector condition was tightened: a follower must be at or behind its target at the overlap opening; even a sub-tolerance positive position inversion is skipped. Equal openings still proceed to the existing strict, positive-time physical intersection solver. The legacy branch is byte-for-byte unchanged, and the runner still passes `allowSequential:false`; BK4 incident chains remain fail-closed.

The retained early-corner receipt still starts with equal group positions, separates by 0.835 m at 31 s, rejoins at 32.683966 s / 0.276845 km, and passes independent audit plus mandatory replay. The retained transition receipt begins level, naturally opens an 87.288 m gap by the tick end, has no contact and passes independent audit/replay. Rehashed immediate-contact injection, opening inversion and omitted natural-contact adversaries were independently rejected. Exact tick-end contact remained accepted; a positive near miss remained rejected. BK6 full-scale controls, BK2/BK3/BK4 suites and historical hash harness passed; no longer-distance testing was performed. No natural same-tick chain was demonstrated. Owner baseline remains 330/330; formal checklist remains 49/60. See `TEST_REPORT.md`.

### Natural same-tick disjoint-contact attempt (2026-12-10)

Added a generator-side regression: the controlled BK6 contact generator receives equal opening positions and canonical movement in which the follower is ahead at the first movement boundary; it rejects the unsupported immediate inversion before any receipt audit. The normal BK6/BK3 equal-opening branch is isolated from legacy and BK4 code. Existing natural rejoin and no-rejoin boundary cases remain in the focused suite.

Two deterministic 48-rider mass-start candidates were evaluated; both had complete classifications and passed the ordinary full-scale independent audit plus mandatory replay. The broad rider rewrite in candidate 1 preserved only one natural split and no contact. Candidate 2 preserved the cobble suitability values, altered climbing/time-trial values by cohort and introduced two -20% downhill sections at 0.325-0.400 km and 0.440-0.800 km. It formed five splits and zero contacts. Canonical speeds on the candidate downhill were C/A 33.632/43.768 km/h and D/B 16.870/21.948 km/h; both followers remained slower. A bounded saturated wet-corner check at the minimum 5 m radius yielded caps 11.814 km/h (target descending capability 0) and 14.768 km/h (follower 100), while measured D/B base speeds were 11.360/16.782 km/h. Thus that corner does not create closure for the second pair. No third full-race candidate was run because no same-tick intersection condition was established for both pairs.

The final BK6 focused suite passed (exit 0); BK2, BK3 and BK4 regression suites each passed 4/4; the committed legacy hash harness passed 3/3 exact: `72635c295073dc23`, `759b80c5036471bb`, `a2766d3c06125cd1`. The independent auditor and mandatory replay accepted both negative controls; no natural dual-contact receipt existed, so natural dual-contact omission/order/position attacks cannot be claimed from this attempt. Natural same-tick disjoint contacts remain unverified. Keep sequential full-race contacts disabled and BK4 incident chains fail-closed. Owner baseline remains 330/330; checklist 49/60. Full-distance and Grand Tour execution were not performed.

### Natural sequential-contact bounded attempt (2026-12-10)

The BK6 equal-opening detector now fails closed if a target pair opens with the follower ahead. Ordinary mass-start receipts are also checked in the focused acceptance script for correct target ordering at every overlapping opening and absence of tick-opening contact events.

Three analytically derived profile transitions from the accepted 24-rider / 6 km shapes were run. All retained the 30 s and 60 s cobble splits, established three groups before first contact, produced complete 24-rider classifications, and passed the normal full-scale independent audit plus mandatory replay. The delayed wet descent had C catch B at 86.111334 s / 0.625349 km; merged BC was 38.518 m behind A with 3.889 s left and remained 36.590 m behind at tick end, then caught A only at 163.787277 s. The later descent caught C into B at 90.509545 s / 0.658418 km but left a 42.839 m lead gap at tick end. The longer steeper descent caught C into B at 81.363866 s / 0.596735 km but left 35.938 m at tick end; A was caught later at 162.694833 s. No same-tick chained contacts were generated, so the public runner gate remains fail-closed and no private mass-start sequential bypass was added. Natural same-tick disjoint contact acceptance is a separate remaining item; controlled disjoint acceptance remains verified. BK4 incident chains remain closed. BK6, BK2, BK3, BK4 and legacy hash tests passed; the three historical receipt hashes are exact. No long-distance or Grand Tour run. Owner acceptance remains 330/330; formal checklist remains 49/60. See `TEST_REPORT.md` and `BLOCKERS.md`.

## BK6-B final contact architecture integration and evidence matrix (2026-12-10)

The ordinary BK6 runner now accepts the exact optional evidence selector `contactScheduling: 'bk6_bk3_sequential_contacts_v1'` only with the explicit full-scale BK6 mode and `physicalMode: 'bk3'`. The selector flows through canonical generation, independent BK2 contact chronology, independent BK3 exposure/formation chronology and mandatory deterministic replay. It is included in the frozen evidence digest. The outer BK6 receipt fields/version remain identical. The BK4 extension, ordinary BK1–BK5 interfaces and public legacy contracts receive no sequential admission. Controlled opening-state envelopes remain isolated to the acceptance entry points and are rejected by the ordinary full-stage auditor.

The opt-in ran once on the frozen ordinary 24-rider / 6 km mass-start packet: one actual contact, 34 ticks, complete 24-rider classification, standard BK6 receipt schema, independent audit and mandatory replay passed. This checks consistent mode admission, not natural sequential acceptance.

| Original scheduler requirement | Verified evidence | Status / scope limit |
|---|---|---|
| Earliest physical intersection on canonical overlapping paths; recompute merge movement and remaining tick | Shared chronological scheduler is used by ordinary runner and controlled canonical runner; controlled sequential contact times are 3.508772 s / 1.0249512671 km then 3.578947 s / 1.0255502924 km. | Controlled canonical path verified |
| Disjoint contacts in one tick; unaffected groups move/work once | Controlled canonical runner demonstrates two disjoint contacts, 22 continuation ticks, eight finishers, subsequent crosswind splits and independent audit/replay. | Natural mass-start dual contact not demonstrated |
| Sequential merge contacts in one tick; aliases, consumed IDs and suffix recomputation | Controlled canonical runner demonstrates two contacts with the first merge as second-contact participant, 23 continuation ticks, eight finishers, later splits and independent audit/replay. | Natural mass-start chain not demonstrated |
| Complete independent auditing and deterministic replay | BK2/BK3 auditors independently check ordered event identities, positions, workload, exposure, shelter/cooldown and topology; controlled rehashed omissions/reorders/forgeries reject. Ordinary opted-in race also audited/replayed. | Verified for cited packets |
| Opening-state and inversion protections | Controlled state is accepted only through test-only harness; ordinary start remains validated mass start. Generator rejects unsupported positive inversion; exact tick-end, near-miss, equal-start separation/rejoin and omitted-contact controls remain. | Verified in focused controls |
| Event/topology bounds and unsupported ambiguity | Maximum four contacts per tick, maximum eight active groups; independent auditor checks chronological identities. Ambiguous simultaneous connected contacts fail closed. | Controlled canonical saturation reaches four contacts and rejects a rehashed fifth |
| Mode boundary | Exact BK6/BK3 selector is required for public sequential scheduling; unknown selectors, BK4 and controlled envelopes in ordinary audit reject. Legacy hash harness is exact. | Verified |
| BK4 incident/helper chained contacts | No admission selector; BK4 default/frozen policy remains non-sequential. | Fail-closed |

Natural same-tick mass-start disjoint and sequential contacts remain undemonstrated and are not passed. No owner acceptance groups were added; baseline remains 330/330 and formal checklist 49/60. BK6 final acceptance is still subject to owner review. The latest `TEST_REPORT.md` entry records exact Windows CMD commands and test results. No candidate search, full-distance test, Grand Tour, hosted access, merge, deployment or official-engine activation was performed.

## BK6 final acceptance preparation (2026-12-11)

Recorded the owner-native 100/150/200 km and 3,360 km Grand Tour results in `TEST_REPORT.md`; the retained Grand Tour manifest, completion marker, canonical stage hashes, ordering, receipt chain and final logical digest were independently checked without rerunning the tour. The explicit BK6/BK3 selector completed the existing 100-rider/100 km ordinary mass-start fixture through generation, independent audit, mandatory replay and standalone replay. A paired full-distance run compared the complete receipt field-for-field, excluding only selector metadata and its dependent digests; both receipts audited and replayed, and the 53-byte difference is selector-bound evidence. The 150-rider mountain stage and controlled four-contact saturation are detailed in the final evidence refresh below.

The current-source 37-suite matrix passed 37/37. Focused BK6, BK4 incident/equipment (4/4), BK5/AH/BH multistage (4/4), reduced-field/singleton, historical receipt hash (3/3), build/translation and whitespace checks passed. Historical hashes remain BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`.

TypeScript 5.9.3 final exact-base comparison used merge-base `da62e83cbe349b6d0416ff096958e08d2c38750f` with identical config, dependency junction and 8 GiB heap. Base/review produced 2,488/2,485 diagnostics; complete normalized message multisets have zero additions and three removed inherited TS2737 BigInt-literal diagnostics. The earlier 2,560 figure used an intermediate base/comparison and is superseded. There are still 2,485 inherited diagnostics, so this is not a clean typecheck.

Final evidence gaps remain: natural mass-start same-tick disjoint contacts and natural mass-start sequential contacts are unproven. Controlled canonical same-tick disjoint and sequential contacts, including a four-contact saturated tick, passed with continuation, independent audit, replay and rehashed adversaries. Keep these controlled and natural requirements distinct. Preserve owner acceptance 330/330 and formal checklist 49/60; final BK6 acceptance remains subject to explicit owner review. No default-only full-distance race or Grand Tour was rerun, and no authority boundary changed.

## Final acceptance evidence refresh — 2026-12-11

This update supersedes the prior final-preparation notes where they described default-versus-selector receipt equality and four-contact saturation as open. Full measurements, exact normalized TypeScript comparison, retained Grand Tour verification, reproduction commands and detailed BK6 requirements matrix are recorded in TEST_REPORT.md.

- Owner-native explicit sequential-selector 100 km: generation 2,678.1 ms, audit+mandatory replay 13,232.0 ms, standalone replay 2,551.7 ms, 426 MiB RSS, 59,213,793 bytes, 522 ticks/3,159 slices/7 splits/368 wet-cobble slices/zero contacts, exit 0.
- Separate 150-rider 150 km mountain/wet-weather/cobble stage: +4,000/-3,800 m, 150 classified, 845 ticks/5,003 slices, 6 splits, 1 contact, 4 incident events, 150 equipment adjustments, 552 wet-cobble slices; independent audit and replay passed.
- Paired default/selector 100 km receipts match in every field except selector metadata and its dependent hashes. Both were independently audited and replayed; 100 riders, zero contacts, 522 ticks, 3,159 slices, 7 splits. Receipt sizes 59,213,740 vs 59,213,793 bytes.
- Controlled canonical saturation reached four actual same-tick contacts (three disjoint and one recomputed sequential), continued 23 ticks to complete classification, and rejected a rehashed fifth event. This is controlled evidence only.
- Grand Tour retained evidence was validated without rerun: 21 canonical report hashes, byte lengths and receipt ledger links; matching packet/logical digests and complete-audit marker.
- Exact original base is da62e83cbe349b6d0416ff096958e08d2c38750f. TypeScript 5.9.3 normalized full-message comparison: 2,488 base, 2,485 review, zero added and three inherited TS2737 diagnostics removed. This is not a clean typecheck.
- Exact-base BK3 20 km and BK5 compact 21-stage performance comparisons each used one warmup and three measured runs; medians and receipt compatibility are tabulated in TEST_REPORT.md.

Natural mass-start same-tick disjoint contacts and natural mass-start sequential contacts remain unproven and deferred for owner review. The evidence matrix does not mark them passed. BK4 incident-related sequential chains remain fail-closed. No BK6 task or formal checklist status changed: owner acceptance 330/330, checklist 49/60.
