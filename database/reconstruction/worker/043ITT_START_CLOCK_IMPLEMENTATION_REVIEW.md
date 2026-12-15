# 043BK6 ITT start-clock foundation

Branch: `review/043bl5-bl6-playable-sandbox`

This is the first concrete, additive ITT architecture milestone following AB-04. It adds `bk6IndividualTimeTrialContract.ts` with a versioned start schedule (`043BK6_ITT_staggered_start_v1`), unique and ordered rider identities, bounded tick-aligned start intervals, deterministic start-boundary release, a frozen no-drafting policy identifier, integrity validation, and elapsed-time classification projection from absolute physical finish timestamps.

Focused acceptance verifies exact staggered offsets, boundary releases, elapsed rather than absolute-time rank ordering, DNF for absent physical finish evidence, and rejection of duplicate riders, non-tick-aligned intervals, off-boundary release, reordered/forged schedules, duplicate finishes, unknown finishers, and finish times before an individual start.

The contract is not yet admitted by `runCombinedFullScalePhysicalStage`. It does not yet isolate rider movement from other competitors, change group/drafting calculations, create an ITT physical receipt, independently audit an ITT, add an ITT checkpoint, or provide playable standalone/tour ITT selection. Current BK6 stage validation remains road-race/mass-start only. Do not describe this foundation as completed individual time-trial functionality.
