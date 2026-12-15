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
