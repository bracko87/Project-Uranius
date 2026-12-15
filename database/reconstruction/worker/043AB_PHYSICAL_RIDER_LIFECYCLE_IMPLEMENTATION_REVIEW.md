# 043AB physical rider lifecycle implementation review

Branch: `review/043bl5-bl6-playable-sandbox`
AB-02 base: `b96bce10eda4bcb37ba5da4726de83bc88690d62`
Scope: canonical BK6/BK3 physical withdrawal integration only.

## Implemented

- The versioned lifecycle contract is admitted only by explicit BK6/BK3 evidence. Historical command-free BK1–BK5 and BK6 inputs omit the selector and keep their original receipt shape.
- The incremental runner applies withdrawal requests at a deterministic world-tick opening, before movement and workload generation for that tick.
- A withdrawn rider's final position, energy and group identity are recorded in a physical withdrawal witness. The rider is removed from active membership, per-rider energy/exposure maps and subsequent movement/workload. Existing prior tick evidence remains intact.
- Tactical commands for removed riders fail active-group eligibility. A pending same-tick command and withdrawal conflict is rejected. Final active competitors cannot be withdrawn; simultaneous requests must leave at least one active rider.
- Remaining riders continue in a reduced or singleton group. Terminal energy retains the withdrawn rider's frozen last value while the classification includes only actual finishers.
- BK4 full-scale lifecycle evidence is not admitted.

## Focused evidence

- `tests/uraniusBK6PhysicalWithdrawalAcceptance.ts`: two riders complete an actual first physical tick; one rider withdraws at the next boundary (30 s), ceases movement/workload, consumes no additional energy, cannot receive a tactical command, and the remaining rider finishes alone.
- `tests/uraniusBK6RiderLifecycleAcceptance.ts`: zero and nonzero boundaries, finish and withdrawal states, duplicate/invalid event rejection, ordering, non-reentry and digest validation.
- `tests/uraniusBK6IncrementalSessionAcceptance.ts`: BK3 batch-size parity and BK4 incident session controls.
- `tests/uraniusBK6LegacyReceiptHashAcceptance.ts`: historical BK2/BK3/BK4 hashes exactly preserved.
- `git diff --check` and committed-tree `git show --check` are recorded with the implementation commit.

## Explicitly not complete

This AB-02 milestone does not claim independent lifecycle receipt auditing, checkpoint serialization/restoration, or playable sporting abandonment. Opt-in receipts are refused by the existing independent full-scale audit until AB-03 is implemented. Lifecycle-enabled checkpoint creation is fail-closed. BK4 withdrawals remain unsupported to avoid orphaning incident targets, repair state or helper assignments. AB-03 and AB-04 remain required before the owner can treat abandonment as verified/playable.

Formal master progress remains 49/60 and owner acceptance remains 338/338. No production resource, hosted database, deployment, original application, or official race engine was accessed or changed.

## AB-03 — Independent audit, checkpoints, restoration and replay

AB-03 is implemented on top of AB-02 without changing command-free BK1–BK6 receipt structure. The explicit `043AB01_bk6_rider_lifecycle_v1` selector remains BK6/BK3-only; BK4 lifecycle evidence remains rejected. The canonical BK6 receipt now binds the lifecycle snapshot, physical withdrawal witnesses, and terminal finish transitions in its digest. Exact receipt-key validation rejects unknown lifecycle wrapper fields.

The BK2 audit independently rebuilds each transition from the frozen roster, prior finalized physical group/workload rows and withdrawal witness. It checks ordered per-tick transitions, exact group/position/time/energy, rider conservation, terminal reserves, classification, and uninterrupted movement up to the withdrawal boundary. BK3 chronology independently removes the withdrawn rider at that same boundary and verifies the remaining exposure, shelter, cooldown, topology and movement evidence. The normal full-scale auditor then performs one mandatory deterministic replay, resubmitting each accepted withdrawal at its audited tick boundary. Rehashed omitted witnesses, altered lifecycle reasons, false terminal energy, movement/membership after withdrawal, unknown receipt fields and inconsistent checkpoint transitions are rejected.

Lifecycle checkpoints use versioned envelopes `043AB03_bk6_lifecycle_checkpoint_v3` and `043AB03_bk6_lifecycle_tactical_checkpoint_v4`; earlier command-free checkpoint versions remain unchanged and cannot be reinterpreted as lifecycle checkpoints. Checkpoint admission validates exact envelope/runtime keys, lifecycle digest and roster, replays the finalized transition journal independently, reconciles each withdrawal witness with the preceding tick, and checks active/finished/withdrawn topology. Pending withdrawal requests survive restore. The focused fixture restores before request, with a pending request, and after withdrawal, then completes and matches full independent audit/replay.

Focused results: rider lifecycle contract, physical withdrawal/audit/checkpoint acceptance, BK6 checkpoint acceptance, BK3 crosswind 4/4, BK4 incident/equipment 4/4, BK6 incremental-session controls, and historical receipt hashes 3/3 all passed. Hashes remain BK2 `72635c295073dc23`, BK3 `759b80c5036471bb`, BK4 `a2766d3c06125cd1`. Production build and translation validation passed. The full 37-suite matrix and TypeScript baseline comparison were not rerun for AB-03. No full-distance race was repeated.

AB-02's prior statements that lifecycle receipts/checkpoints fail closed are superseded for the audited BK6/BK3 scope above. AB-04 playable sporting abandonment remains outstanding: the sandbox does not yet distinguish abandonment from DNF/OTL or exclude withdrawn riders from later tour stages. BK4 withdrawal remains unsupported, and the synthetic physical withdrawal API does not claim production authentication. Master checklist remains 49/60 and owner acceptance remains 338/338.

## AB-04 — Playable abandonment (2026-12-15)

The opt-in `tour3-abandon` scenario now connects the audited BK6/BK3 lifecycle to the local playable tour. Withdrawal requests are owner-authorized against the frozen team map and scheduled for the next physical tick boundary. A SQLite request journal, checkpoint, and lifecycle event projection are persisted with the authoritative transition; repeated request identities are idempotent, conflicts are rejected, and an interruption before application restores the pending request. The UI offers voluntary abandonment only for this explicit BK3 lifecycle scenario. BK4 withdrawal remains unsupported.

After the boundary, the canonical race runner removes the rider from physical membership and workload; the full independent audit and mandatory deterministic replay validate the physical receipt. The hub rejects later commands for a rider who is no longer active. The result builder records `abandoned` separately from `dnf` and `otl`, binds reason/tick/race time in finalization, excludes the rider from awards/classifications and next-stage eligibility, and retains the team. A three-stage integration fixture verifies a remaining human teammate continues alone on stage 2 and completes stage 3; the withdrawn rider cannot re-enter. SQLite schema v4 adds the explicit result status while preserving v3 rows.

The fixture uncovered a fractional-finish condition in the independent lifecycle auditor: a physical finisher may finish fractionally within a tick, with its terminal lifecycle transition emitted at the next tick boundary after another group continues. The auditor now checks the exact physical classification finish time and finish position against the prior movement row, while accepting the later boundary timestamp. Command-free historical BK2/BK3/BK4 receipt bytes and hashes remain unchanged.

The narrow BK3 playable abandonment scenario passed focused acceptance. This does not enable BK4 withdrawal or claim full abandonment/ITT or BL5/BL6 acceptance.
