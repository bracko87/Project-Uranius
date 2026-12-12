# 043BL.3C Tactical Physical Model Specification

Status: offline synthetic development specification. This document does not establish production sporting rules or physiological validity.

## Source-shaped commands

The repository names `attack`, `join_breakaway`, `chase`, `protect`, `hold_position`, `leadout`, and `sprint` in `domain/TeamOrder.ts`. The legacy order executor also has `follow_team_plan` and support roles. BK6 has no command application field and BL1/BL2 explicitly admit command-free receipts. The BK6 work therefore uses only the existing BL3C contract names `attack`, `chase`, `follow`, `support`, and `effort`; aliases are not silently inferred from legacy status.

## First supported command: one-tick effort

The first end-to-end command is `effort` with payload `{level:"increased"}`. It applies at the start of the named world tick and expires at that tick's end. It does not force a rider to attack, move independently, change group membership, or exceed the group trajectory. During the active tick it raises the commanded rider's synthetic power multiplier and energy workload multiplier to 1.15. The group speed response uses the cube root of the mean rider power multiplier, multiplied into the existing weather factor before the canonical terrain, maximum-speed and traction constraints. Thus a singleton effort command changes pace by `cuberoot(1.15)` only where existing physical caps permit; a mixed group response is smaller. It never writes a position or speed directly. The energy multiplier is charged through the existing canonical per-rider energy pipeline, before the one authoritative tick-terminal reserve cap, and the lower reserve carries forward. The effect is removed at the next tick boundary. Whether a lower reserve changes later speed depends on the existing capability/fatigue curve and is not guaranteed by this command.

This is a new synthetic gameplay coefficient, not recovered ProPeloton production behavior and not a claim about measured physiology. The versioned `tacticalModel` evidence freezes one `multiplier` from 1.01 through 1.15; the same value applies to rider power and workload, so a power increase cannot be free. `1.15` is the default in `BK6_DEFAULT_EFFORT_MODEL`. The cube-root group power response is an explicitly synthetic bounded model, not an empirically validated cycling equation. A changed model value changes the evidence digest and is independently validated; command-free inputs omit this field. Zero energy cannot be spent below zero; the existing terminal reserve cap remains authoritative. No direct speed bonus or position assignment is made. A command has a genuine state effect only if independent auditing observes the canonical movement response (when it is not neutralized by a cap) and the calculated energy debit, then verifies reserve continuity.

## Admission and ordering

Commands are immutable records bound to race, stage, rider, team, synthetic owner, command ID and increasing sequence. The actor must belong to the frozen team roster, the synthetic owner must match the offline owner map, and the rider must be active and unfinished at the application boundary. Submission cannot be after application. Application is only at the next unprocessed BK6 tick. Commands sort by `(applicationTick, sequence, commandId)`. One effort command per rider per tick is permitted; duplicate IDs, duplicate rider/tick intents, stale revisions, past ticks, finished riders, unsupported kinds/levels and owner/team mismatch are rejected without changing physics.

## Supported command intents and shared physical model

The contract currently supports five one-tick effort-bearing intents. All use the same evidence-bound multiplier and canonical power/workload path; their differences are admission constraints and the tactical intent they bind. They do not alter position or group membership directly.

| Command | Required target / eligibility | Physical effect and boundary |
|---|---|---|
| `effort` | Active actor with reserve above the existing five-point safety floor | Applies the configured power/workload multiplier to that rider for one tick. |
| `attack` | Actor is in a multi-rider group | An attack effort attempt raises the current group's modeled power and paid workload. It does not create a breakaway; only existing physical separation/contact rules can change membership. |
| `chase` | `targetGroupId` is the actor group's current canonical forward target and is physically ahead | The actor contributes increased paid effort to the current group trajectory. The target does not receive a forced contact or speed change. |
| `follow` | `targetRiderId` is active in the actor group's current canonical forward target, which is physically ahead | The actor attempts to follow by increased paid effort. Group joining remains determined only by natural simulated contact. |
| `support` | Target is another active same-team rider in the actor's current group | The actor makes a one-tick paid pull contribution through the group's shared power response. It grants no free energy, direct shelter, or equipment benefit. |

The same rider cannot receive two tactical intents in one world tick. Distinct riders may submit in the same tick; sequence order is deterministic and each next command's power witness includes earlier ordered intents. The effort multiplier applies to actual per-rider energy cost exactly once and cannot spend below zero. Each command expires at the tick end. Tactic-specific legacy orders outside the BL3C contract (including `join_breakaway`, `protect`, `hold_position`, `leadout`, and `sprint`) are not implicitly accepted or translated.

## Scope boundary and command outcomes

No command assigns a position, forces a catch, bypasses road/terrain/weather constraints, or creates a group outside the canonical separation/contact solver. The five intents above are admitted only in the explicitly synthetic offline BK6/BK3 path with the versioned model and owner map in frozen evidence. They are not production authentication or production command rules. `join_breakaway`, `protect`, `hold_position`, `leadout`, `sprint`, and legacy plan-following/status values remain unsupported: no equivalent movement, shelter, sprint-power or authority model has been established here, so they are rejected rather than translated.

`submitTacticalCommand` returns a deterministic accepted/rejected decision and reason for each submission. The session exposes a defensive-copy decision journal with monotonically ordered `accepted`, `rejected`, and `applied` outcomes. Tactical checkpoint v2 retains this journal and validates accepted/applied rows against pending submissions and physical transcript records. The journal is bounded to 8,192 decisions; once full, the session rejects further submissions with `decision_history_limit`. Rejected requests do not enter physical state or the completed physical receipt. The receipt contains only independently audited applied physical outcomes. This local checkpoint journal is not hosted/durable storage and has no production identity provider, multiplayer locking or official outcome authority.

## Verification requirements

Command-aware evidence is separately versioned and hash-bound. The independent audit derives admission from the frozen synthetic authorization map and submitted requests, recalculates intent eligibility and the effort multiplier from the command schedule, independently checks canonical first-slice speed and per-slice workload/reserve transitions, and verifies that following ticks begin from the carried reserve. Deterministic replay receives admitted command requests, not simulator-authored outcomes. Checkpoints bind pending requests, applied IDs, sequence/duplicate-prevention state, command order and applied execution history. A command-free receipt omits command fields and retains the existing receipt and checkpoint formats/hashes exactly.
