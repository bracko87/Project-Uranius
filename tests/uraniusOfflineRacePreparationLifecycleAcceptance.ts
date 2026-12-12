import assert from 'node:assert/strict'
import { carryoverDigest } from '../scripts/uranius-multistage-carryover-review.mjs'
import { createCanonicalHashedValue } from '../src/race-engine/simulation/canonicalSerialization'
import { COMBINED_FULL_SCALE_POLICY, COMBINED_INCIDENT_EQUIPMENT_POLICY, COMBINED_CROSSWIND_ECHELON_POLICY,
  runCombinedFullScalePhysicalStage, readCombinedPhysicalDiagnostics, resetCombinedPhysicalDiagnostics,
  runBK6CanonicalContactRaceForAcceptance, type CombinedFullScaleEvidence } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { DEFAULT_CROSSWIND_REVIEW_POLICY } from '../scripts/uranius-crosswind-separation-review'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { buildFrozenReadinessReview } from '../scripts/uranius-frozen-readiness-review.mjs'
import { createOfflineRacePreparationLifecycle, auditOfflineRaceLifecycleCompletion,
  createOfflineRacePreparationLifecycleForAcceptance,
  OFFLINE_PREPARATION_LIFECYCLE_VERSION, type OfflineRacePreparationPacket } from '../src/race-engine/integration/offlineRacePreparationLifecycle'
import { createOfflineRaceIntegrationBridge } from '../src/race-engine/integration/offlineRaceIntegrationBridge'

assert.deepEqual(process.argv.slice(2), ['--offline-only'])
const uid = (n: number) => `82000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const componentKinds = ['frame','wheelset','tires','groupset','helmet','shoes'] as const
function makePacket(runNumber = 3): OfflineRacePreparationPacket {
  const raceId = uid(1), stageId = uid(2), runId = uid(runNumber), teamIds = [uid(10), uid(11)]
  const riders = Array.from({ length: 24 }, (_, i) => {
    const teamIndex = i < 12 ? 0 : 1, skill = i < 4 ? 94 : i < 9 ? 82 : 64 + i % 4
    return { riderId: uid(100 + i), teamId: teamIds[teamIndex], riderName: `Synthetic BL2 rider ${i + 1}`,
      teamName: `Synthetic BL2 team ${teamIndex + 1}`, role: (i === 0 || i === 12 ? 'captain' : 'domestique') as 'captain'|'domestique',
      attributes: { flat: skill, sprint: skill, climbing: 70 + i % 17, stamina: 70 + i % 15, resistance: 72 + i % 13,
        recovery: 75, acceleration: skill, teamwork: 70, timeTrial: skill, raceIq: skill } }
  })
  const teams = teamIds.map((teamId, index) => {
    const members = riders.filter(r => r.teamId === teamId)
    return { teamId, teamName: `Synthetic BL2 team ${index + 1}`, captainRiderId: members[0].riderId, riderIds: members.map(r => r.riderId) }
  })
  const stage = { raceId, stageId, stageName: '043BL.2 synthetic lifecycle road stage', stageFormat: 'road_race' as const,
    distanceKm: 6, seed: `043BL2-fixed-synthetic-seed-${runNumber}`,
    settings: { tickSeconds: 30, replaySnapshotIntervalSeconds: 30, maximumBreakawaySize: 8, minimumSpeedKmh: 10, maximumSpeedKmh: 60 },
    teams, riders, orders: [], profilePoints: [{ kilometre: 0, elevationMetres: 900 }, { kilometre: 1, elevationMetres: 900 },
      { kilometre: 1.6, elevationMetres: 900 }, { kilometre: 1.89, elevationMetres: 893 }, { kilometre: 3, elevationMetres: 980 },
      { kilometre: 6, elevationMetres: 980 }] }
  const equipment = { provenance: 'synthetic_review_fixture' as const, terrainProfile: 'hilly' as const, rows: riders.map(r => ({ riderId: r.riderId,
    teamId: r.teamId, equipmentStagePerformancePct: 0,
    components: componentKinds.map(category => ({ category, resourceId: `${r.riderId}-${category}`, conditionPercent: 100 })) })) }
  const evidence: CombinedFullScaleEvidence = {
    provenance: 'synthetic_review_fixture', mode: COMBINED_FULL_SCALE_POLICY.id, physicalMode: 'bk4', topologyPolicy: COMBINED_FULL_SCALE_POLICY,
    stage: stage as any,
    openingWeather: { authority: 'stage_weather_snapshot', source: 'synthetic_review_fixture', condition: 'clear', summary: null,
      averageTemperatureC: 18, minimumTemperatureC: 18, maximumTemperatureC: 18, windSpeedKmh: 8, precipitationMm: 0,
      hostCity: null, countryCode: null, directionalWind: { scope: 'synthetic_constant_bearing', courseBearingDegrees: 0, windFromDegrees: 0 },
      courseBearingSegments: [{ fromKm: 0, toKm: 6, courseBearingDegrees: 0 }] },
    weatherIntervals: [{ id: 'dry-start', fromSecond: 0, condition: 'clear', windSpeedKmh: 8, windFromDegrees: 0, averageTemperatureC: 18, precipitationMm: 0 },
      { id: 'rain', fromSecond: 180, condition: 'rain', windSpeedKmh: 18, windFromDegrees: 90, averageTemperatureC: 12, precipitationMm: 5 }],
    materialSegments: [{ fromKm: 0, toKm: 1, surface: 'asphalt' }, { fromKm: 1, toKm: 6, surface: 'severe_cobble' }],
    roadGeometry: [{ fromKm: 0, toKm: 1.6, cornerRadiusMeters: null }, { fromKm: 1.6, toKm: 6, cornerRadiusMeters: 10 }],
    wetnessIntervals: [{ id: 'wet-start', fromSecond: 0, surface: 'wet' }, { id: 'saturated', fromSecond: 190, surface: 'saturated' },
      { id: 'drying', fromSecond: 250, surface: 'dry' }], descendingCapabilities: riders.map(r => ({ riderId: r.riderId, score: 72 })),
    supply: Object.fromEntries(riders.map((r, i) => [r.riderId, .92 + i % 5 * .02])),
    policy: COMBINED_CROSSWIND_ECHELON_POLICY, crosswindPolicy: { ...DEFAULT_CROSSWIND_REVIEW_POLICY, maximumActiveGroups: 8,
      minimumLateralWindKmh: 18, requiredExposureSeconds: 60, minimumCapabilityGap: 8, minimumPaceDeficitKmh: .05, pursuitWindKmh: 8 },
    echelon: { roadWidthSegments: [{ fromKm: 0, toKm: 1.6, widthMeters: 6 }, { fromKm: 1.6, toKm: 6, widthMeters: 8 }],
      policy: { ...DEFAULT_ECHELON_REVIEW_POLICY, rotationDurationSeconds: 60, maximumShelteredRows: 2 } },
    equipment, incident: { provenance: 'synthetic_review_fixture', incidentId: `bl2-repair-${runNumber}`, riderId: riders[0].riderId,
      helperRiderId: riders[1].riderId, onsetSecond: 30, repairSeconds: 120, energyLossPoints: 4 },
  }
  // 043N explicitly derives starting conditions. The StageInput contains no
  // caller-supplied condition or equipment duplicate.
  const participants = riders.map(r => ({ race_id: raceId, stage_id: stageId, rider_id: r.riderId, team_id: r.teamId,
    accepted: true, selected: true, selection_blocked: false }))
  const readinessSource: any = { provenance: 'synthetic_review_fixture', completeSyntheticEvidence: true, raceId, stageId, runId,
    date: '2000-01-03', stageNumber: 1, difficultyCategory: 1, participants,
    riderRows: riders.map((r, i) => ({ race_id: raceId, stage_id: stageId, rider_id: r.riderId, team_id: r.teamId,
      fatigue_before_stage: i % 3, fatigue: i % 3, start_stamina: i < 12 ? 85 - i % 4 : 64 - i % 4, morale: 50,
      recovery: r.attributes.recovery, availability_status: 'fit' })),
    modifierRows: riders.map(r => ({ race_id: raceId, stage_id: stageId, rider_id: r.riderId, team_id: r.teamId,
      preparation_applied: true, equipment_selected: true, in_stage_energy_cost_multiplier: 1, post_stage_fatigue_multiplier: 1,
      equipment_fatigue_reduction_pct: 0, post_stage_recovery_bonus_points: 0, non_neutral_command_capability_bonus: 0,
      equipment_engine_stage_bonus_pct: 0, supply_stage_performance_pct: 0, health_incident_risk_multiplier: 1,
      mechanical_incident_risk_multiplier: 1, mechanical_time_loss_multiplier: 1, equipment_condition_factor: 1 })),
    prior: null, expectedPriorSha256: null, recoveryReceipts: [] }
  const acceptedEntries = teams.map((team, i) => ({ entryId: uid(20 + i), teamId: team.teamId, ownerId: uid(30 + i), status: 'accepted' as const, acceptedAtSeconds: 10 }))
  const selections = riders.map((r, i) => ({ entryId: acceptedEntries[i < 12 ? 0 : 1].entryId, teamId: r.teamId,
    riderId: r.riderId, role: r.role, slot: i < 12 ? i + 1 : i - 11, selected: true as const, blocked: false as const }))
  return { contractVersion: OFFLINE_PREPARATION_LIFECYCLE_VERSION, provenance: 'synthetic_review_fixture', identity: { raceId, stageId, runId },
    schedule: { scheduleId: uid(40 + runNumber), stageNumber: 1, syntheticDate: '2000-01-03', dueAtSeconds: 100, expectedPreparationRevision: 7 },
    clockPolicy: 'explicit_synthetic_monotonic_seconds_v1', claimPolicy: { syntheticWorkerId: uid(900 + runNumber), leaseSeconds: 60 },
    preparation: { revision: 7, locked: true, lockedAtSeconds: 50,
      acceptedEntries, selections }, readiness: { source: readinessSource, sourceSha256: carryoverDigest(readinessSource) }, evidence }
}
function digest(packet: OfflineRacePreparationPacket) { return carryoverDigest(packet) }
function envelopeRehash(value: any) { const { envelopeSha256: _old, ...body } = value; return { ...body, envelopeSha256: carryoverDigest(body) } }
function receiptRehash(value: any) {
  const digestValue = { receiptVersion: value.receiptVersion, evidenceSha256: value.evidenceSha256, physicalMode: value.physicalMode,
    ticks: value.ticks, classification: value.classification, classificationSha256: value.classificationSha256, terminalEnergy: value.terminalEnergy,
    echelonTicks: value.echelonTicks, ...(value.physicalMode === 'bk4' ? { incidentEvents: value.incidentEvents, equipmentAdjustments: value.equipmentAdjustments } : {}),
    official: false, hostedWriteAllowed: false, sportingAllowed: false, accountingAllowed: false }
  return { ...value, hash: createCanonicalHashedValue(digestValue).hash }
}
let groups = 0
const pass = (label: string) => { groups++; console.log(`PASS ${groups}/4 ${label}`) }

// Group A: source-shaped accepted entry, locked selection, explicit readiness,
// and the one canonical StageInput are bound into a frozen BK6 packet.
const packetA = makePacket(), packetADigest = digest(packetA)
const readinessA = buildFrozenReadinessReview({ source: packetA.readiness.source, expectedSourceSha256: packetA.readiness.sourceSha256 })
const controllerA = createOfflineRacePreparationLifecycle(packetA, packetADigest, () => 99)
const derivedA = controllerA.evidence
assert.equal(derivedA.stage.riders.length, 24)
assert.deepEqual(derivedA.stage.riders.map(r => r.condition?.startingEnergy), readinessA.receipt.rows.map((r: any) => r.condition.startingEnergy))
assert.equal(derivedA.stage.teams.length, 2)
assert.equal(controllerA.state, 'ready')
const checkBadPacket = (mutate: (p: any) => void, pattern: RegExp) => {
  const bad: any = structuredClone(makePacket(50 + groups * 10)); mutate(bad)
  assert.throws(() => createOfflineRacePreparationLifecycle(bad, digest(bad), () => 100), pattern)
}
checkBadPacket(p => { p.preparation.selections[0].teamId = p.preparation.acceptedEntries[1].teamId }, /selection|cross-team/)
checkBadPacket(p => { p.readiness.source.riderRows.pop(); p.readiness.sourceSha256 = carryoverDigest(p.readiness.source) }, /coverage|complete unique roster/)
checkBadPacket(p => { p.preparation.acceptedEntries[0].ownerId = 'not-a-uuid' }, /owner identity/)
checkBadPacket(p => { p.preparation.locked = false }, /locked/)
checkBadPacket(p => { p.preparation.revision++ }, /revision/)
checkBadPacket(p => { p.identity.stageId = uid(999) }, /StageInput identity/)
checkBadPacket(p => { p.evidence.stage.orders = [{ kind: 'attack' }] }, /non-neutral tactical orders/)
checkBadPacket(p => { p.preparation.acceptedEntries[0].status = 'withdrawn' }, /unaccepted/)
checkBadPacket(p => { p.readiness.source.participants[0].selected = false; p.readiness.sourceSha256 = carryoverDigest(p.readiness.source) }, /readiness acceptance|eligible frozen readiness/)
checkBadPacket(p => { p.evidence.stage.riders = p.evidence.stage.riders.slice(0, 1) }, /2\.\.200 riders/)
checkBadPacket(p => { p.readiness.source.modifierRows[0].supply_stage_performance_pct = 1; p.readiness.sourceSha256 = carryoverDigest(p.readiness.source) }, /preparation.*neutral/)
checkBadPacket(p => { p.readiness.source.modifierRows[0].preparation_applied = false; p.readiness.sourceSha256 = carryoverDigest(p.readiness.source) }, /preparation must be complete/)
checkBadPacket(p => { p.readiness.source.modifierRows[0].equipment_selected = false; p.readiness.sourceSha256 = carryoverDigest(p.readiness.source) }, /preparation must be complete/)
pass('source-shaped entries, roster, locked selections and 043N readiness derive one frozen BK6 input; invalid/stale/non-neutral packets refuse')

// Group B: explicit synthetic schedule/claim clock, duplicate and stale claim
// refusal, immutable lock, atomic private completion, and safe frozen-input retry.
let nowB = 99
const packetB = makePacket(4), digestB = digest(packetB), workerB = uid(700), claimB = uid(701)
const lifecycleB = createOfflineRacePreparationLifecycle(packetB, digestB, () => nowB)
const requestB = { runId: packetB.identity.runId, claimId: claimB, workerId: packetB.claimPolicy.syntheticWorkerId, inputSha256: digestB }
assert.throws(() => lifecycleB.claim(requestB), /before its synthetic due time/)
assert.equal(lifecycleB.state, 'ready')
nowB = 100
assert.throws(() => lifecycleB.claim({ ...requestB, claimId: uid(703), workerId: workerB }), /wrong run, worker\/claim identity/)
lifecycleB.claim(requestB)
assert.throws(() => lifecycleB.claim(requestB), /already claimed/)
const originalSeed = lifecycleB.evidence.stage.seed
;(packetB.evidence.stage as any).seed = 'mutated-after-freeze'
assert.equal(lifecycleB.evidence.stage.seed, originalSeed)
nowB = 161
assert.throws(() => lifecycleB.execute(requestB), /stale claim expired/)
assert.equal(lifecycleB.state, 'ready'); assert.equal(lifecycleB.readPrivateOutcome(), null)
nowB = 162
const retryRequest = { ...requestB, claimId: uid(702) }
lifecycleB.claim(retryRequest)
const retryOutcome = lifecycleB.execute(retryRequest)
assert.equal(lifecycleB.state, 'completed')
assert.deepEqual(lifecycleB.execute(retryRequest), retryOutcome, 'identical local retry returns the committed private outcome')
assert.throws(() => createOfflineRacePreparationLifecycle(makePacket(4), digest(makePacket(4)), () => 200), /already been claimed/)
assert.throws(() => lifecycleB.execute({ ...retryRequest, inputSha256: 'conflicting' }), /wrong run, worker\/claim identity/)
const packetBFailure = makePacket(6), digestBFailure = digest(packetBFailure), failedLifecycle = createOfflineRacePreparationLifecycleForAcceptance(
  packetBFailure, digestBFailure, () => 100)
const failureRequest = { runId: packetBFailure.identity.runId, claimId: uid(704), workerId: packetBFailure.claimPolicy.syntheticWorkerId,
  inputSha256: digestBFailure }
failedLifecycle.claim(failureRequest)
assert.throws(() => failedLifecycle.execute(failureRequest), /controlled acceptance failure/)
assert.equal(failedLifecycle.state, 'ready'); assert.equal(failedLifecycle.readPrivateOutcome(), null)
const postFailureRetry = { ...failureRequest, claimId: uid(705) }
failedLifecycle.claim(postFailureRetry)
assert.equal(failedLifecycle.execute(postFailureRetry).receipt.classification.length, 24)
pass('synthetic due/claim/stale fencing, mutation isolation, no partial result and deterministic retry are verified in memory only')

// Group C: actual BK6/BK4 run -> complete independent audit and mandatory
// deterministic replay in the accepted BL1 session; exact direct-run parity.
let nowC = 100
const packetC = makePacket(5), digestC = digest(packetC), lifecycleC = createOfflineRacePreparationLifecycle(packetC, digestC, () => nowC)
const evidenceC = lifecycleC.evidence
resetCombinedPhysicalDiagnostics()
const beforeC = readCombinedPhysicalDiagnostics()
const reqC = { runId: packetC.identity.runId, claimId: uid(800), workerId: packetC.claimPolicy.syntheticWorkerId, inputSha256: digestC }
lifecycleC.claim(reqC)
const outcomeC = lifecycleC.execute(reqC)
assert.equal(outcomeC.receipt.physicalMode, 'bk4')
assert.equal(outcomeC.receipt.classification.length, 24)
assert.ok(outcomeC.receipt.incidentEvents!.some((e: any) => e.kind === 'incident_onset'))
assert.ok(outcomeC.receipt.incidentEvents!.some((e: any) => e.kind === 'repair_complete'))
const directC = runCombinedFullScalePhysicalStage(evidenceC)
assert.deepEqual(directC, outcomeC.receipt, 'lifecycle output equals direct engine output on its exact derived frozen evidence')
const afterDirectC = readCombinedPhysicalDiagnostics()
const firstSample = lifecycleC.samplePrivateReplay(0), midpointSample = lifecycleC.samplePrivateReplay(outcomeC.envelope.durationSeconds / 2),
  finishSample = lifecycleC.samplePrivateReplay(outcomeC.envelope.durationSeconds)
assert.equal(firstSample.groups.flatMap(g => g.riderIds).length, 24)
assert.ok(midpointSample.groups.length >= 0)
assert.equal(finishSample.groups.length, 0)
assert.deepEqual(readCombinedPhysicalDiagnostics(), afterDirectC, 'repeated private replay samples cause no physical simulation')
assert.equal(afterDirectC.fullScaleRunnerInvocations - beforeC.fullScaleRunnerInvocations, 3,
  'one lifecycle generation, one mandatory audited replay, and the explicit direct parity run')
pass('ordinary BK4 incident/equipment race completes 24/24; BL1 session independently audits/replays; exact direct output and cached private samples verified')

// Group D: lifecycle bindings, rehashed receipt tampering, projection binding,
// explicit authority and controlled-envelope refusal; legacy bridge stays intact.
assert.equal(auditOfflineRaceLifecycleCompletion(packetC, digestC, outcomeC), true)
const badRun: any = structuredClone(outcomeC); badRun.envelope.identity.runId = uid(999); badRun.envelope = envelopeRehash(badRun.envelope)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, badRun), /identity|frozen input/)
const badRace: any = structuredClone(outcomeC); badRace.envelope.identity.raceId = uid(998); badRace.envelope = envelopeRehash(badRace.envelope)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, badRace), /identity/)
const badStage: any = structuredClone(outcomeC); badStage.envelope.identity.stageId = uid(997); badStage.envelope = envelopeRehash(badStage.envelope)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, badStage), /identity/)
const badInput: any = structuredClone(outcomeC); badInput.envelope.inputSha256 = 'f'.repeat(64); badInput.envelope = envelopeRehash(badInput.envelope)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, badInput), /frozen input/)
const changedRace: any = structuredClone(packetC); changedRace.identity.raceId = uid(996)
assert.throws(() => auditOfflineRaceLifecycleCompletion(changedRace, digest(changedRace), outcomeC), /StageInput identity/)
const changedStage: any = structuredClone(packetC); changedStage.identity.stageId = uid(995)
assert.throws(() => auditOfflineRaceLifecycleCompletion(changedStage, digest(changedStage), outcomeC), /StageInput identity/)
const changedRoster: any = structuredClone(packetC); changedRoster.preparation.selections[0].riderId = uid(994)
assert.throws(() => auditOfflineRaceLifecycleCompletion(changedRoster, digest(changedRoster), outcomeC), /selection|roster/)
const changedEquipment: any = structuredClone(packetC); changedEquipment.evidence.equipment.rows[0].equipmentStagePerformancePct = .1
assert.throws(() => auditOfflineRaceLifecycleCompletion(changedEquipment, digest(changedEquipment), outcomeC), /frozen input/)
const changedReadiness: any = structuredClone(packetC); changedReadiness.readiness.source.riderRows[0].start_stamina++
changedReadiness.readiness.sourceSha256 = carryoverDigest(changedReadiness.readiness.source)
assert.throws(() => auditOfflineRaceLifecycleCompletion(changedReadiness, digest(changedReadiness), outcomeC), /frozen input|readiness/)
const badEntries: any = structuredClone(outcomeC); badEntries.envelope.acceptedEntriesDigest = 'e'.repeat(64); badEntries.envelope = envelopeRehash(badEntries.envelope)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, badEntries), /preparation/)
const badProjection: any = structuredClone(outcomeC); badProjection.envelope.projectionDigest = '0'.repeat(16); badProjection.envelope = envelopeRehash(badProjection.envelope)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, badProjection), /projection/)
const badAuthority: any = structuredClone(outcomeC); badAuthority.envelope.authority.official = true; badAuthority.envelope = envelopeRehash(badAuthority.envelope)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, badAuthority), /authority/)
const forgedReceipt: any = structuredClone(outcomeC)
forgedReceipt.receipt.classification[0].finishTimeSeconds += 1
forgedReceipt.receipt = receiptRehash(forgedReceipt.receipt)
assert.throws(() => auditOfflineRaceLifecycleCompletion(packetC, digestC, forgedReceipt), /classification|receipt|replay|digest/i)

// The controlled contact acceptance envelope is a distinct schema and is
// refused by the ordinary bridge; it cannot be smuggled through BL2 admission.
const { equipment: _equipmentNotInBK3, incident: _incidentNotInBK3, ...bk3Base } = evidenceC
const controlledEvidence = { ...bk3Base, physicalMode: 'bk3' as const, policy: COMBINED_CROSSWIND_ECHELON_POLICY,
  stage: { ...evidenceC.stage, riders: evidenceC.stage.riders.slice(0, 8).map((r, i) => ({ ...r,
    teamName: i < 4 ? 'Synthetic control A' : 'Synthetic control B',
    teamId: i < 4 ? uid(10) : uid(11), role: (i === 0 || i === 4 ? 'captain' : 'domestique') as 'captain'|'domestique',
    attributes: { ...r.attributes, flat: i % 4 < 2 ? 96 : 24, sprint: i % 4 < 2 ? 96 : 24, acceleration: i % 4 < 2 ? 96 : 24,
      timeTrial: i % 4 < 2 ? 96 : 24 } })), teams: [
      { teamId: uid(10), teamName: 'Synthetic control A', captainRiderId: uid(100), riderIds: [uid(100),uid(101),uid(102),uid(103)] },
      { teamId: uid(11), teamName: 'Synthetic control B', captainRiderId: uid(104), riderIds: [uid(104),uid(105),uid(106),uid(107)] }],
    distanceKm: 6, profilePoints: [{ kilometre: 0, elevationMetres: 100 }, { kilometre: 6, elevationMetres: 100 }] },
  crosswindPolicy: { ...evidenceC.crosswindPolicy, maximumActiveGroups: 8 },
  materialSegments: [{ fromKm: 0, toKm: 6, surface: 'asphalt' }], roadGeometry: [{ fromKm: 0, toKm: 6, cornerRadiusMeters: null }],
  wetnessIntervals: [{ id: 'control-dry', fromSecond: 0, surface: 'dry' }], descendingCapabilities: evidenceC.stage.riders.slice(0, 8).map(r => ({ riderId: r.riderId, score: 80 })),
  supply: Object.fromEntries(evidenceC.stage.riders.slice(0, 8).map(r => [r.riderId, 1])),
  echelon: { ...evidenceC.echelon, roadWidthSegments: [{ fromKm: 0, toKm: 6, widthMeters: 8 }] } } as any as CombinedFullScaleEvidence
const controlRoster = controlledEvidence.stage.riders
const controlled = runBK6CanonicalContactRaceForAcceptance(controlledEvidence, [
  { groupId: 'bl2-controlled-a-chaser', riderIds: [uid(100),uid(101)], positionKm: .99, targetGroupId: 'bl2-controlled-a-target' },
  { groupId: 'bl2-controlled-a-target', riderIds: [uid(102),uid(103)], positionKm: 1, targetGroupId: null },
  { groupId: 'bl2-controlled-b-chaser', riderIds: [uid(104),uid(105)], positionKm: 3.98, targetGroupId: 'bl2-controlled-b-target' },
  { groupId: 'bl2-controlled-b-target', riderIds: [uid(106),uid(107)], positionKm: 4, targetGroupId: null },
], 'disjoint')
assert.equal(controlRoster.length, 8)
assert.throws(() => createOfflineRaceIntegrationBridge(controlledEvidence, controlled as any), /ordinary BK6 physical receipt/)
const { equipment: _equipmentForLegacy, incident: _incidentForLegacy, ...legacyBase } = evidenceC
const legacyControl = { ...legacyBase, physicalMode: 'bk3' as const, policy: COMBINED_CROSSWIND_ECHELON_POLICY }
const legacyReceipt = runCombinedFullScalePhysicalStage(legacyControl as CombinedFullScaleEvidence)
assert.equal(createOfflineRaceIntegrationBridge(legacyControl as CombinedFullScaleEvidence, legacyReceipt).authority.official, false)
pass('rehash adversaries, false authority, controlled-envelope isolation and unchanged ordinary BK6/BL1 offline bridge checked')
assert.equal(groups, 4)
console.log('PASS 4/4 offline race preparation/lifecycle acceptance groups; no network, hosted database, deployment, or official result path')
