# Project Uranius private playtest

This guide covers the committed c9580329 menu. Local edits to the launcher, physics and professional time trials still need reconciliation. Keep the game on the same PC. Use Node 24, installed project dependencies and a terminal without hosted service credentials.

## Windows CMD

From the review checkout run the following for a short two-manager race.

```cmd
START_URANIUS_PLAYABLE_SANDBOX.cmd
```

For the scenario menu use a fresh CMD window in that folder.

```cmd
call scripts\start-uranius-realistic-sandbox.cmd
```

Wait for the build and server to finish starting. Save the first-run passwords privately. Open http://127.0.0.1:4179/ and sign in as manager-a. For two players use a separate browser profile for manager-b. Never forward the port. Leave CMD open until you stop the server with Ctrl+C.

| Menu | Race | Suggested check |
|---|---|---|
| 1–3 | Flat, mountain, mixed road. Defaults 100, 160, 140 km | Choose 100–250 km. The menu offers tick intervals of 250–10000 ms. Confirm actual playback before long tests. |
| 4–5 | 4 km quick race with two managers or AI | Use 5 for a first solo test |
| 6–7 | Three 4 km stages with two managers or AI | Check energy, fatigue, supplies, equipment and GC at each transition |
| 8–9 | AI field on 4 km or realistic mixed route | Start at 20 riders |
| 10 | AI tour over 100, 160 and 140 km | Historical run used 50 riders. Updated architecture awaits validation |
| 11 | Incident tour | Check repair kit and equipment carryover. The incident stage does not accept tactics |
| 12 | Withdrawal tour | Withdraw an active rider. Check exclusion from future starts and GC |
| 13–14 | Short solo ITT or ITT within an AI tour | Check staggered starts and elapsed-time order |

Options 8–10 offer 20, 50, 100, 150 and 200 riders. Only the short AI race has reported asynchronous coverage across all five sizes. Run large events one at a time. Professional ITT and updated full-distance performance remain open.

## Owner checks

1. Select the required starters and lock each human team. Start when ready. First run without commands. Keep the classification and replay for comparison.
2. On a fresh race issue an effort or attack. Check acknowledgement and actual movement. Record any catch or group merge with tick number and replay position.
3. Refresh during play. Stop and restart with the same scenario, field and distance. Confirm progress and pending commands survive. Different settings may require a separate campaign. Preserve the stopped local data before any reset.
4. Watch verification through publication. A verified receipt can precede the results. Only retry a technical failure using the displayed control. Never edit evidence. Confirm one settlement and no extra credits after reload.
5. Record the commit, menu choice, field, stage, tick, action and expected versus actual result for each defect. Omit passwords and cookies.

## Release limits

SQLite and worker threads provide local recovery only. Credits and equipment coefficients are synthetic. No distributed durability, hosted security, original payouts or production readiness is established. This run needs local CPU, RAM and disk. No hosting cost estimate has been validated.

Keep a stopped copy of the complete .uranius-local folder with its matching source revision for rollback. Restore them together in isolation. Never open upgraded data with an older server. Future migration requires evidence for the original schema, payout contracts, access controls, worker fencing and recovery, followed by isolated parity tests, a rollback rehearsal and separate approval. No release tag or owner acceptance is implied.
