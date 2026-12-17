# Project Uranius private playtest

This guide covers the private BL5/BL6 review branch on 2026-12-17. Keep the game on the same PC. Use Node 24, installed project dependencies and a terminal without hosted service credentials.

## Windows CMD

From the review checkout run the following for a short two-manager race.

```cmd
START_URANIUS_PLAYABLE_SANDBOX.cmd
```

For the 15-option menu, use a fresh CMD window in the review folder. The launcher checks Node and the local build dependency. On a fresh checkout install dependencies once with `npm ci`. Never reinstall over a shared dependency junction.

```cmd
START_URANIUS_PRIVATE.cmd
```

Wait for the build and server to finish starting. Save the first-run passwords privately. Open http://127.0.0.1:4179/ and sign in as manager-a. For two players use a separate browser profile for manager-b. Never forward the port. Leave CMD open until you stop the server with Ctrl+C.

| Menu | Race | Suggested check |
|---|---|---|
| 1–3 | Flat, mountain, mixed road. Defaults 100, 160, 140 km | Choose 100–250 km. The menu offers tick intervals of 250–10000 ms. Confirm actual playback before long tests. |
| 4–5 | 4 km quick race with two managers or AI | Use 5 for a first solo test |
| 6–7 | Three 4 km stages with two managers or AI | Check energy, fatigue, supplies, equipment and GC at each transition |
| 8–9 | AI field on 4 km or realistic mixed route | Start at 20 riders |
| 10 | AI tour over 100, 160 and 140 km | The supplied 50-rider run finished with 44 riders in GC and six OTL exclusions |
| 11 | Incident tour | Check repair kit and equipment carryover. The incident stage does not accept tactics |
| 12 | Withdrawal tour | Withdraw an active rider. Check exclusion from future starts and GC |
| 13–14 | Short solo ITT or ITT within an AI tour | Check staggered starts and elapsed-time order |
| 15 | Professional AI time trial, 20 or 40 km | Select ten riders. Check 30-second start spacing, no drafting, elapsed-time results and withdrawal |

Options 8–10 and 15 offer 20, 50, 100, 150 and 200 riders. The 4 km AI race and the 20 and 40 km ITTs have evidence at each size. The 400 km tour has evidence at 50 starters only. Run large events one at a time. A selectable size does not establish performance at that distance. The default tour time limit is 5%. Automatic playback is a target interval. A slow physical tick delays progression.

For your first solo run, select 5, sign in as manager-a, select two riders, lock the selection and press Start race. Use a second browser profile for manager-b only in two-manager modes. If credentials are lost or a completed scenario needs a new campaign, first stop the server. Run `scripts\reset-uranius-playable-sandbox.cmd` only if you intend to archive and reset all local sandbox races. Check the printed backup location before restarting.

## Owner checks

1. Select the required starters and lock each human team. Start when ready. First run without commands. Keep the classification and replay for comparison.
2. On a fresh race issue an effort or attack. Check acknowledgement and actual movement. Record any catch or group merge with tick number and replay position.
3. Refresh during play. Stop and restart with the same scenario, field and distance. Confirm progress and pending commands survive. Different settings may require a separate campaign. Preserve the stopped local data before any reset.
4. Watch verification through publication. A verified receipt can precede the results. Only retry a technical failure using the displayed control. Never edit evidence. Confirm one settlement and no extra credits after reload.
5. Record the commit, menu choice, field, stage, tick, action and expected versus actual result for each defect. Omit passwords and cookies.

## Release limits

SQLite and worker threads provide local recovery only. Credits and equipment coefficients are synthetic. No distributed durability, hosted security, original payouts or production readiness is established. This run needs local CPU, RAM and disk. No hosting cost estimate has been validated.

Keep a stopped copy of the complete .uranius-local folder with its matching source revision for rollback. Restore them together in isolation. Never open upgraded data with an older server. Future migration requires evidence for the original schema, payout contracts, access controls, worker fencing and recovery, followed by isolated parity tests, a rollback rehearsal and separate approval. No release tag or owner acceptance is implied.

## Long race expectations

The three mixed AI road fixtures passed with 100 riders at 150 km, 150 at 160 km and 200 at 180 km. The largest took about 17 minutes 44 seconds in the Linux harness without a playback delay. Its last request took 18 seconds and independent audit took another 187 seconds. Windows hardware and playback settings will change these times. Leave the terminal open and allow verification to finish. A slow finish alone does not mean you should reset the database.
