# 043BK.5 - Combined sporting and multistage accounting review

Date: 2026-12-04

Branch: `review/043bk5-combined-multistage-accounting`

Exact base: `origin/main` at `64295547f2cb6de5af54c6f81bf3fbb5121bb4be`

Owner-verified baseline remains **326/326**. Formal Project Uranius progress remains **49/60**. This branch is local review work; it is not owner-accepted, merged, published, hosted, or authoritative.

## Implementation

Added `scripts/uranius-combined-multistage-accounting-review.ts` as an explicit offline composition over the accepted BK1, BK2, BK3 and BK4 physical stage runners. It executes each original mode-specific engine and its independent receipt audit; BK4 also retains its accepted deterministic replay verification. There is no second movement engine, fabricated legacy crossing state, official result writer, persistence, or hosted authority.

The physical receipt's validated classification and terminal reserves are projected into separate sporting rows. Existing time grouping, time limit and cumulative GC rules are used. Actual repair onset must match the controlled BK4 incident card. Physical time, rank and energy stay unchanged. Repair energy is already reflected in audited terminal energy; the post-stage calculation records the actual incident for the original fatigue rule without subtracting its energy twice. Persistent weather fatigue uses the accepted `max_observed_canonical_slice_fatigue_gain_multiplier_v1` policy over audited slices.

Tour continuation binds unique ordered stages, run IDs and dates to the prior receipt digest. Each next stage is prepared from the previous audited rider ledger and the existing dated race-night recovery rule. Synthetic resource energy allocation and original Phase 9 inventory effects are applied once; equipment wear uses actual finisher distance and carries each component's condition forward. Equipment performance percentages remain explicit frozen synthetic inputs. Component condition controls usability; this work does not infer performance from condition or model dynamic wear, failure probability, or new durability rules.

Every receipt keeps official, hosted-write, accounting, authoritative-source and final-classification flags false. The legacy tour API keeps its inferred output type and legacy path; the new combined review path has a separate explicit entry point. The legacy adapter rejects packets containing combined-accounting mode evidence.

## Supported mode and accounting order

Modes admitted per stage: BK1 single-group combined surface/terrain/weather; BK2 bounded physical groups/pursuit; BK3 crosswind/echelon; BK4 one controlled mechanical incident with accepted equipment inputs. Each is mode-discriminated and dispatched to the corresponding existing runner and auditor. Unknown, mixed, malformed, missing-opt-in, unsupported, or conflicting evidence is rejected.

Per starter the order is: verified opening energy and prepared modifiers; canonical physical slices with terrain, weather, surface, shelter, supply and incident effects exactly once; audited terminal reserve; existing original post-stage fatigue including the witnessed incident; dated overnight/rest-day recovery; next-stage readiness; source-supported inventory allocation/debit and actual-distance equipment wear; sporting result and cumulative time/rank-sum GC. No runtime fatigue diagnostic is charged again. The auditor independently recalculates the accounting ledger and checks each physical receipt before deterministic replay.

## Verification

- New `tests/uraniusCombinedMultistageAccountingAcceptance.ts`: **4/4 groups PASS** on the final acceptance run.
- Three-stage competition: **25 synthetic starters**, with one actual repair-related OTL and **24 continuing starters**; 6 km total. Stage 1 uses BK4 with the controlled repair; stage 2 uses BK3 over a mountain profile with wet severe/moderate cobbles, corner geometry, dynamic rain and wind, variable road width, individual echelon shelter, and audited crosswind exposure; stage 3 uses BK1. The middle-stage fixture records crosswind exposure but does not claim a crosswind-induced split. Dated recovery was independently recalculated; the survivor's next-stage fatigue and starting energy differ from the original opening value. The OTL rider is absent from both later physical races. Supplies exhaust without negative stock, component condition carries forward, incident energy is not deducted twice, and cumulative GC/receipt hashes audit successfully. The final three-stage end-to-end execution measured **44,825.8 ms**.
- Compact 21-stage synthetic tour: **25 initial riders**, one actual OTL, **24 riders continuing**, 42 km total (21 x 2 km), **194 total physical ticks**, four BK4 lifecycle events, **83,131.8 ms** measured for tour execution/replay assembly and **86.3 MiB** observed Node heap. The independent full-tour auditor then passed, including receipt-chain, recovery, GC, resource and equipment continuity checks. These compact distances and results do not establish full-length Grand Tour throughput.
- Adversarial group: rehashed workload and physical-terminal-reserve forgeries are rejected by independent auditors; missing/unknown modes, stage order, recovery, unsupported API handoff, authority escalation and sub-minimum field are refused.
- Existing inherited **37-suite offline race regression matrix: 37/37 PASS** on the reviewed engine; final legacy multistage tour acceptance rerun **4/4 PASS** after preserving the original API shape.
- Focused BK4 incident/equipment acceptance **4/4 PASS**, 043AL equipment-performance acceptance **4/4 PASS**, 043AM equipment-wear acceptance **4/4 PASS**, original resource-health node tests **8/8 PASS**.
- Application production build and translation validation **PASS / exit 0**. The pre-existing stale Browserslist data warning is informational.
- CRLF-aware `git -c core.whitespace=cr-at-eol diff --check` **PASS**.
- Full TypeScript 5.9.3 exact-base/review comparison used identical local dependencies, flags and 8 GB heap. Base and review both exit **2** with **2,488 diagnostics / 4,800 normalized output lines**, with **zero normalized differences**. This is inherited diagnostic parity, not a clean typecheck.
- No production or hosted database, service, script, deployment, purchase, push, merge, or official-engine activation was used.

The final full BK5 acceptance output recorded 21-stage tour execution at 83,131.8 ms, 86.3 MiB and 194 ticks; the three-stage run took 44,825.8 ms. These timings are local synthetic-run measurements, not calibrated or production-sized benchmarks.

## Limitations

- The accepted physical runners require at least 24 starters. The adapter rejects a stage roster below 24 and rejects an eligible starter count below the same floor. OTL continuation is demonstrated from 25 to 24 riders; it is not claimed for smaller surviving fields.
- BK1-BK4 do not emit DNF outcomes for this package, so DNF is not fabricated. OTL is preserved as permanent ineligibility for later starts.
- The 21-stage fixture is deliberately compact at 2 km per stage. Most stages are small deterministic controls; only selected stages exercise BK3 mixed-weather terrain and BK4 repairs. No full-distance, 100-200 rider, calibration, multiplayer synchronization, or official-results claim is made.
- The compact BK3 middle stage audits crosswind exposure and shelter but did not produce a crosswind split. Standalone BK3 regression fixtures retain the accepted separation, pursuit, contact and rejoining evidence.
- Frozen synthetic equipment percentages are not empirically calibrated. Equipment condition has only the previously accepted usability effect; within-stage wear and condition-derived performance/failure effects remain unsupported.
- This implementation is not owner-verified and is not milestone acceptance. Keep the owner baseline at 326/326 and the master checklist at 49/60 pending review.

## Changed files

- `scripts/uranius-combined-multistage-accounting-review.ts` (new)
- `scripts/uranius-multistage-physical-tour-review.ts`
- `tests/uraniusCombinedMultistageAccountingAcceptance.ts` (new)
- `MASTER_CHECKLIST.md`
- `TEST_REPORT.md`
- `BLOCKERS.md`
- This review file.

## Windows CMD reproduction

Run in the isolated review worktree:

```cmd
cd /d C:\Users\Aleks\Desktop\Project-Uranius\.uranius-043bk4-review\.uranius-043bk5-review
node_modules\.bin\esbuild.cmd tests\uraniusCombinedMultistageAccountingAcceptance.ts --bundle --platform=node --format=cjs --outfile="%TEMP%\uranius-bk5-acceptance.cjs"
node "%TEMP%\uranius-bk5-acceptance.cjs" --offline-only
```

The legacy tour regression, 37-suite matrix, build, whitespace and TypeScript parity commands remain available from the BK4 implementation review. Run all commands from this review worktree and keep any temporary outputs outside source control.
