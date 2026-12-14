# 043BL.5 original financial-policy evidence gap

Read-only review of the archived source available in this checkout, 2026-12-14. No original database was contacted and no original SQL was executed.

## Evidence present

- `reference/database/20260929183608_baseline_03_plpgsql_901_1050.sql.txt` contains the ordinary `race_engine_get_stage_ranking_awards_adapter_plan_v2` and `race_engine_apply_ranking_awards_adapter_v2` definitions. The plan reads versioned adapter configuration, stage process evidence, source/output snapshots, writer identity/hash and effect-ledger state. The apply wrapper is dry-run by default, checks the frozen golden fixture and execution/configuration guards, reserves an idempotent effect, and keeps production execution disabled in the archived B8 configuration. This describes guarded orchestration; it does not supply the missing canonical ranking writer implementation or authoritative complete award tables.
- The same archive contains `race_engine_get_stage_prize_awards_adapter_plan_v2` and `race_engine_apply_prize_awards_adapter_v2`. The plan reads the stage prize source, output snapshot, regeneration guard, writer fingerprint and effect records, and blocks historical/paid/locked cases or disabled configuration. It is not the canonical prize calculation body.
- `reference/database/20260929183617_baseline_03_plpgsql_1051_1200.sql.txt` contains `race_engine_get_prize_payment_ordered_plan_v2` and `race_engine_apply_prize_payment_ordered_adapter_v2`. The wrapper defaults to dry-run, verifies source/output and reserved effects, uses idempotency/effect ledgers and high-risk writer gates, and rejects production cutover in the archived configuration. The underlying payment primitive and all runtime configuration values needed to reproduce an award are not present as a complete authoritative package.
- `reference/database/20260929184654_baseline_04_sql_dump_241_360.sql.txt` provides some ranking, prize and payment snapshot/evidence query definitions. These are evidence interfaces, not proof of the complete original calculation inputs or policy rows.
- Baseline schema fragments define prize bucket and race category/entry rule structures. Constraints show nonnegative prize funds, category minimum/maximum bounds and bucket share/top-N shape. They do not establish the missing per-category values, ordinary race overrides, complete point arrays or actual per-race source rows for a faithful sandbox award.
- `20261009214500_skip_zero_individual_prize_awards.sql.txt` establishes a narrow rule: skip zero-amount individual prize awards. It does not define the complete ordinary prize policy.
- `20261019053000_fix_zero_award_finish_gate_and_youth_withdrawal_monitor.sql.txt` concerns result/finish gating and youth withdrawal behavior. Youth logic is not treated as ordinary professional-race policy.
- The 20260929 team-ranking helper source is a lookup/aggregation helper for season points; it does not establish a complete ordinary race team-award schedule.
- The 20261005 youth prize migrations provide youth-specific fund and payout behavior. Those formulas and constraints are explicitly excluded from professional race policy unless an authoritative source says otherwise.

## Still required before replacing disclosed synthetic awards

1. The exact owner-private 038 policy snapshot (referenced by prior review, absent from this checkout), with provenance and version/date.
2. The complete canonical definitions and dependency closure for `generate_race_prize_awards_v1`, `generate_race_ranking_point_awards_v1`, the ordinary transaction/payment primitive, relevant tax/deduction logic, and any invoked category or eligibility helpers. The archived baseline currently contains references and wrappers but not all required definitions.
3. Authoritative ordinary-race rows for `race_category_rules`, `race_entry_rules`, `race_prize_bucket_rules`, ranking point schemes, transaction types/tax rates, race/stage prize-fund inputs, manual overrides and applicable result/beneficiary eligibility. These must be synthetic or sanitized source evidence; production account/player data is unnecessary.
4. Evidence resolving whether race, stage, GC, secondary and team classifications each award points/prizes, payout timing, split rules, OTL/abandonment treatment, tax/deduction application, and any beneficiary/team share. Do not infer this from adapter names or snapshot schemas.
5. A frozen expected-output fixture that exercises normal finishers, OTL/abandonment, zero awards, nonzero awards, team beneficiaries and exactly-once retries, with ledger reconciliation against the approved source policy.

Until these materials are available, do not claim reconstructed original amounts or tax rules. Existing synthetic sandbox credits/awards remain labeled synthetic and are not represented as the game's original financial policy. The database and sandbox implementation were not changed by this source review.

## Static inspection commands

From the isolated Project Uranius worktree:

```cmd
rg -n "CREATE OR REPLACE FUNCTION public.race_engine_get_stage_ranking_awards_adapter_plan_v2|CREATE OR REPLACE FUNCTION public.race_engine_apply_ranking_awards_adapter_v2|CREATE OR REPLACE FUNCTION public.race_engine_get_stage_prize_awards_adapter_plan_v2|CREATE OR REPLACE FUNCTION public.race_engine_apply_prize_awards_adapter_v2" reference\database\20260929183608_baseline_03_plpgsql_901_1050.sql.txt
rg -n "CREATE OR REPLACE FUNCTION public.race_engine_get_prize_payment_ordered_plan_v2|CREATE OR REPLACE FUNCTION public.race_engine_apply_prize_payment_ordered_adapter_v2" reference\database\20260929183617_baseline_03_plpgsql_1051_1200.sql.txt
rg -n "generate_race_prize_awards_v1" reference\database -g "*.txt"
```
