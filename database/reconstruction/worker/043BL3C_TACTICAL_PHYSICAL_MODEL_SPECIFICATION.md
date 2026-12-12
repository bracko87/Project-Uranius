# 043BL.3C Tactical Physical Model Specification

Status: offline synthetic development specification. This document does not establish production sporting rules or physiological validity.

## Source-shaped commands

The repository names `attack`, `join_breakaway`, `chase`, `protect`, `hold_position`, `leadout`, and `sprint` in `domain/TeamOrder.ts`. The legacy order executor also has `follow_team_plan` and support roles. BK6 has no command application field and BL1/BL2 explicitly admit command-free receipts. The BK6 work therefore uses only the existing BL3C contract names `attack`, `chase`, `follow`, `support`, and `effort`; aliases are not silently inferred from legacy status.

## First supported command: one-tick effort

The first end-to-end command is `effort` with payload `{level:"increased"}`. It applies at the start of the named world tick and expires at that tick's end. It does not force a rider to attack, move independently, change group membership, or exceed the group trajectory. During the active tick it increases that rider's modeled workload cost by a bounded 15% while the existing cohort determines physical speed. The increased workload lowers the rider's terminal reserve; the canonical BK6 rider capability/fatigue calculation consumes that reserve on following ticks and can therefore affect later group movement naturally. The cost is charged through the existing canonical energy pipeline, before the one authoritative tick-terminal reserve cap.

This is a new synthetic gameplay coefficient, not recovered ProPeloton production behavior and not a claim about measured physiology. The fixed coefficient is named `effortEnergyMultiplier: 1.15`, has an admitted range of 1.00–1.15, applies for exactly one full world tick, and is versioned independently from frozen command-free BK6 policy. Zero energy cannot be spent below zero; the existing terminal reserve cap remains authoritative. No immediate speed bonus is assigned. A command has a genuine state effect only if independent auditing observes the calculated energy debit and subsequent state uses the resulting reserve.

## Admission and ordering

Commands are immutable records bound to race, stage, rider, team, synthetic owner, command ID and increasing sequence. The actor must belong to the frozen team roster, the synthetic owner must match the offline owner map, and the rider must be active and unfinished at the application boundary. Submission cannot be after application. Application is only at the next unprocessed BK6 tick. Commands sort by `(applicationTick, sequence, commandId)`. One effort command per rider per tick is permitted; duplicate IDs, duplicate rider/tick intents, stale revisions, past ticks, finished riders, unsupported kinds/levels and owner/team mismatch are rejected without changing physics.

## Later commands

`attack`, `chase`, `follow`, and `support` remain unsupported in BK6 until each receives a specific bounded physical transition, energy consequence, expiration rule, independent audit reconstruction and checkpoint/replay coverage. No command may assign position, force a catch, bypass road/terrain/weather constraints, or create a group without the canonical separation/contact solver.

## Verification requirements

Command-aware evidence is separately versioned and hash-bound. The independent audit derives admission from the frozen synthetic authorization map and submitted requests, recalculates the effort multiplier from the command schedule, recalculates workload and reserve transitions, and checks that following ticks begin from that reserve. Deterministic replay receives the admitted command requests, not simulator-authored outcomes. Checkpoints bind pending requests, applied IDs, command order and execution history. A command-free receipt omits command fields and must retain the existing receipt and checkpoint formats/hashes exactly.
