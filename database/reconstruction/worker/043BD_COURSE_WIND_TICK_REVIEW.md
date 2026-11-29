# 043BD — exact course wind tick integration (offline review)

Owner Windows native acceptance at 584af21: 4/4 isolated helper checks passed; cumulative 264/264 distinct native groups. Initial zero-speed boundary defect corrected at 584af21 and original tests rerun unchanged. No hosted connection.

Helper returns ordered local duration, distance, speed and energy witnesses, including fractional finish and stationary slices. Runtime not connected. Remaining: movement integration, uncapped per-slice energy accounting, fractional finish and replay evidence, full regressions and TypeScript verification. Official activation blocked.

Owner Windows native energy acceptance at 90ad6de: 4/4 passed (local workload, single reserve cap, fractional and stationary parity, malformed evidence). Cumulative 268/268 distinct native groups. Both helpers remain isolated; no hosted connection.

Owner Windows native combined group acceptance at 127b2a3: 4/4 passed (simultaneous wind, fractional finish, conserved workload, deterministic ordering and guards). Cumulative 272/272 distinct native groups. No hosted connection.

Owner Windows native exact physical runner acceptance at 63b03eb: 4/4 passed, complete 20 km synthetic stage with 24 riders and 4 corner-transition ticks, conserved rider energy, fractional finish/classification, deterministic replay, and legacy default/authority guards. Cumulative 276/276 distinct native groups. Exact path is opt-in, incident-free, wind-only; incident/pursuit, severe weather, downstream workload and TypeScript/full regression remain pending. No hosted connection. Official activation blocked.

Owner Windows native controlled incident/pursuit acceptance at 95762c4: 4/4 passed, cumulative 280/280 distinct groups. Codex reported 46/46 regression groups, build exit 0, identical 2,509 normalized TypeScript diagnostics on baseline/review (exit 2). Independent source inspection and owner-approved PR #2 merged at 0dcb6a9. Existing default behavior unchanged. Exact path remains opt-in controlled synthetic clear-wind and tick-aligned repairs; terrain/pace sampled at tick start, membership updated at tick end; severe weather, automatic incidents, downstream workload accounting and official activation remain blocked.
