/**
 * 043BL.2 offline-only scheduled preparation and race lifecycle.
 *
 * This module consumes explicit synthetic source-shaped data. It is not a
 * database adapter, scheduler, lease system, public route, or official result
 * writer. The StageInput embedded in the BK6 evidence is the single canonical
 * stage description; readiness is bound to it and overlaid once at freeze.
 */
import type { CombinedFullScaleEvidence, CombinedFullScaleReceipt } from '../simulation/combinedSurfacePhysicalStage'
import { runCombinedFullScalePhysicalStage, readCombinedPhysicalDiagnostics } from '../simulation/combinedSurfacePhysicalStage'
import { openOfflineRaceReplaySession, createOfflineRaceIntegrationBridge, type OfflineRaceBridgeSample } from './offlineRaceIntegrationBridge'
import { validateStageInput } from '../validation/validateStageInput'
import { buildFrozenReadinessReview } from '../../../scripts/uranius-frozen-readiness-review.mjs'
import { carryoverDigest } from '../../../scripts/uranius-multistage-carryover-review.mjs'

export const OFFLINE_PREPARATION_LIFECYCLE_VERSION = '043BL2_offline_preparation_lifecycle_v1' as const
const PROVENANCE = 'synthetic_review_fixture' as const
const CLOCK_POLICY = 'explicit_synthetic_monotonic_seconds_v1' as const
const CLAIM_LEASE_SECONDS = 60
const fail: (ok: unknown, message: string) => asserts ok = (ok, message) => {
  if (!ok) throw new Error(`043BL.2 ${message}`)
}
const uuid = (x: unknown): x is string => typeof x === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)
const own = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype
function exact(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, any> {
  fail(own(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(','), `${label} has missing or unsupported fields`)
}
function freezeTree<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) freezeTree(child)
    Object.freeze(value)
  }
  return value
}
function clone<T>(value: T): T { return structuredClone(value) }
const authority = Object.freeze({ official: false as const, hostedWriteAllowed: false as const,
  publicationAllowed: false as const, sportingAllowed: false as const, accountingAllowed: false as const,
  liveCommandsAllowed: false as const, authoritativeSourceVerified: false as const, finalClassificationVerified: false as const })

export type OfflineRacePreparationPacket = Readonly<{
  contractVersion: typeof OFFLINE_PREPARATION_LIFECYCLE_VERSION
  provenance: typeof PROVENANCE
  identity: Readonly<{ raceId: string; stageId: string; runId: string }>
  schedule: Readonly<{ scheduleId: string; stageNumber: number; syntheticDate: string; dueAtSeconds: number; expectedPreparationRevision: number }>
  clockPolicy: typeof CLOCK_POLICY
  claimPolicy: Readonly<{ syntheticWorkerId: string; leaseSeconds: 60 }>
  preparation: Readonly<{
    revision: number; locked: true; lockedAtSeconds: number
    acceptedEntries: readonly Readonly<{ entryId: string; teamId: string; ownerId: string; status: 'accepted'; acceptedAtSeconds: number }>[]
    selections: readonly Readonly<{ entryId: string; teamId: string; riderId: string; role: string; slot: number; selected: true; blocked: false }>[]
  }>
  readiness: Readonly<{ source: Readonly<Record<string, any>>; sourceSha256: string }>
  evidence: CombinedFullScaleEvidence
}>

type Frozen = Readonly<{ packet: OfflineRacePreparationPacket; digest: string; evidence: CombinedFullScaleEvidence;
  readinessSha256: string; entriesDigest: string; selectedRiders: readonly string[] }>

function deriveFrozen(packetValue: OfflineRacePreparationPacket, expectedPacketSha256: string): Frozen {
  exact(packetValue, ['claimPolicy','clockPolicy','contractVersion','evidence','identity','preparation','provenance','readiness','schedule'], 'packet')
  fail(packetValue.contractVersion === OFFLINE_PREPARATION_LIFECYCLE_VERSION && packetValue.provenance === PROVENANCE &&
    packetValue.clockPolicy === CLOCK_POLICY, 'unsupported packet version, provenance, or clock authority')
  const digest = carryoverDigest(packetValue)
  fail(typeof expectedPacketSha256 === 'string' && digest === expectedPacketSha256, 'frozen packet digest mismatch')
  const packet = clone(packetValue)
  const { identity, schedule, preparation, readiness } = packet
  exact(packet.claimPolicy, ['leaseSeconds','syntheticWorkerId'], 'claim policy')
  fail(uuid(packet.claimPolicy.syntheticWorkerId) && packet.claimPolicy.leaseSeconds === CLAIM_LEASE_SECONDS,
    'claim policy must pin the synthetic executor and bounded lease')
  exact(identity, ['raceId','runId','stageId'], 'race identity')
  fail(uuid(identity.raceId) && uuid(identity.stageId) && uuid(identity.runId), 'race, stage, and run identities must be synthetic UUIDs')
  exact(schedule, ['dueAtSeconds','expectedPreparationRevision','scheduleId','stageNumber','syntheticDate'], 'schedule')
  fail(uuid(schedule.scheduleId) && Number.isInteger(schedule.stageNumber) && schedule.stageNumber === 1 &&
    typeof schedule.syntheticDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(schedule.syntheticDate) &&
    Number.isFinite(Date.parse(schedule.syntheticDate)) && new Date(schedule.syntheticDate).toISOString().slice(0,10) === schedule.syntheticDate &&
    Number.isSafeInteger(schedule.dueAtSeconds) && schedule.dueAtSeconds >= 0 &&
    Number.isInteger(schedule.expectedPreparationRevision) && schedule.expectedPreparationRevision > 0,
  'synthetic schedule/date/revision is invalid or outside the explicitly admitted first-stage scope')
  exact(preparation, ['acceptedEntries','locked','lockedAtSeconds','revision','selections'], 'preparation')
  fail(preparation.locked === true && Number.isInteger(preparation.revision) && preparation.revision === schedule.expectedPreparationRevision &&
    Number.isSafeInteger(preparation.lockedAtSeconds) && preparation.lockedAtSeconds >= 0 && preparation.lockedAtSeconds < schedule.dueAtSeconds &&
    Array.isArray(preparation.acceptedEntries) && Array.isArray(preparation.selections), 'preparation must be explicitly locked before schedule time at the required revision')
  exact(readiness, ['source','sourceSha256'], 'readiness evidence')
  fail(typeof readiness.sourceSha256 === 'string' && readiness.sourceSha256 === carryoverDigest(readiness.source), 'readiness source digest mismatch')

  const evidence = packet.evidence
  fail(evidence?.provenance === PROVENANCE && evidence.mode === '043BK6_full_scale_combined_physics_v1' &&
    (evidence.physicalMode === 'bk3' || evidence.physicalMode === 'bk4') && evidence.stage?.stageFormat === 'road_race',
  'ordinary synthetic BK6 road-stage evidence is required')
  const stage = evidence.stage
  fail(stage.raceId === identity.raceId && stage.stageId === identity.stageId && stage.seed.length > 0 &&
    stage.orders.length === 0, 'StageInput identity differs or non-neutral tactical orders are unsupported')
  fail(stage.riders.length >= 2 && stage.riders.length <= 200, 'source-shaped readiness requires 2..200 riders; singleton source eligibility is not established by 043N')
  fail(stage.riders.every(r => !Object.hasOwn(r, 'condition') && !Object.hasOwn(r, 'equipment')),
    'StageInput must not duplicate frozen readiness or equipment state')

  const riders = stage.riders
  const riderById = new Map(riders.map(r => [r.riderId, r]))
  const teams = stage.teams
  const teamById = new Map(teams.map(t => [t.teamId, t]))
  fail(riderById.size === riders.length && teamById.size === teams.length && teams.length >= 2,
    'unique riders and at least two accepted teams are required')
  fail(Array.isArray(preparation.acceptedEntries) && preparation.acceptedEntries.length === teams.length,
    'accepted-entry count must exactly match the canonical StageInput teams')
  const entries = new Map<string, any>()
  const entryTeams = new Set<string>()
  for (const entry of preparation.acceptedEntries) {
    exact(entry, ['acceptedAtSeconds','entryId','ownerId','status','teamId'], 'accepted entry')
    fail(uuid(entry.entryId) && uuid(entry.teamId) && uuid(entry.ownerId) && entry.status === 'accepted' &&
      Number.isSafeInteger(entry.acceptedAtSeconds) && entry.acceptedAtSeconds >= 0 &&
      entry.acceptedAtSeconds <= preparation.lockedAtSeconds && !entries.has(entry.entryId) && !entryTeams.has(entry.teamId) && teamById.has(entry.teamId),
    'entry is unaccepted, stale, duplicated, foreign, or has invalid owner identity')
    entries.set(entry.entryId, entry); entryTeams.add(entry.teamId)
  }
  fail(teams.every(t => entryTeams.has(t.teamId)), 'every StageInput team must have exactly one accepted entry')
  const selections = preparation.selections
  fail(Array.isArray(selections) && selections.length === riders.length, 'selection roster must exactly cover the canonical riders')
  const selectedIds = new Set<string>(), slots = new Set<string>()
  const captainCounts = new Map<string, number>()
  for (const selection of selections) {
    exact(selection, ['blocked','entryId','role','riderId','selected','slot','teamId'], 'rider selection')
    const rider = riderById.get(selection.riderId), team = teamById.get(selection.teamId), entry = entries.get(selection.entryId)
    const slotKey = `${selection.teamId}:${selection.slot}`
    fail(uuid(selection.riderId) && rider && team && entry && entry.teamId === selection.teamId && rider.teamId === selection.teamId &&
      team.riderIds.includes(selection.riderId) && selection.role === rider.role && Number.isInteger(selection.slot) && selection.slot > 0 &&
      selection.selected === true && selection.blocked === false && !selectedIds.has(selection.riderId) && !slots.has(slotKey),
    'selection is missing, unaccepted, blocked, duplicate, stale, or cross-team')
    selectedIds.add(selection.riderId); slots.add(slotKey)
    if (selection.riderId === team.captainRiderId) {
      fail(selection.role === 'captain', 'stage captain must have captain selection role')
      captainCounts.set(team.teamId, (captainCounts.get(team.teamId) ?? 0) + 1)
    } else fail(selection.role !== 'captain', 'selection assigns an unsupported additional captain')
  }
  fail(teams.every(team => captainCounts.get(team.teamId) === 1 && team.riderIds.length > 0 &&
    new Set(team.riderIds).size === team.riderIds.length && team.riderIds.every(id => riderById.get(id)?.teamId === team.teamId)),
  'team roster or captain assignment is inconsistent')

  const source = readiness.source
  fail(source?.raceId === identity.raceId && source.stageId === identity.stageId && source.runId === identity.runId &&
    source.date === schedule.syntheticDate && source.stageNumber === schedule.stageNumber &&
    Array.isArray(source.participants) && source.participants.length === selections.length,
  'readiness identity, schedule date, or roster differs from frozen preparation')
  const review = buildFrozenReadinessReview({ source, expectedSourceSha256: readiness.sourceSha256 })
  fail(review.receipt.rows.length === riders.length && review.receipt.rows.every((row: any) => row.startStatus === 'starter'),
    'all selected riders must have explicit eligible frozen readiness')
  for (const selection of selections) {
    const row = review.receipt.rows.find((candidate: any) => candidate.riderId === selection.riderId)
    const rider = riderById.get(selection.riderId)!
    const modifier = source.modifierRows.find((candidate: any) => candidate.rider_id === selection.riderId)
    fail(row && row.teamId === selection.teamId && row.condition.availabilityStatus === 'fit' &&
      rider.attributes.recovery === row.recoverySkill, 'readiness or starting attributes are missing or inconsistent')
    fail(modifier?.preparation_applied === true && modifier.equipment_selected === (evidence.physicalMode === 'bk4') &&
      modifier.in_stage_energy_cost_multiplier === 1 && modifier.post_stage_fatigue_multiplier === 1 &&
      modifier.equipment_fatigue_reduction_pct === 0 && modifier.post_stage_recovery_bonus_points === 0 &&
      modifier.non_neutral_command_capability_bonus === 0 && modifier.equipment_engine_stage_bonus_pct === 0 &&
      modifier.supply_stage_performance_pct === 0 && modifier.health_incident_risk_multiplier === 1 &&
      modifier.mechanical_incident_risk_multiplier === 1 && modifier.mechanical_time_loss_multiplier === 1 &&
      modifier.equipment_condition_factor === 1,
    'explicit preparation must be complete, locked, and neutral for the selected BK6 mode')
    const mods = row.preparation.modifiers
    fail(row.preparation.legacyCompatible && row.preparation.workloadCompatible && (mods === null ||
      mods.inStageEnergyCostMultiplier === 1 && mods.postStageFatigueMultiplier === 1 && mods.postStageRecoveryBonusPoints === 0 &&
      mods.performanceBonusPoints === 0 && mods.equipmentStagePerformancePct === 0 && mods.supplyStagePerformancePct === 0 &&
      mods.incidentRiskMultiplier === 1 && mods.healthIncidentRiskMultiplier === 1 && mods.mechanicalIncidentRiskMultiplier === 1 &&
      mods.mechanicalTimeLossMultiplier === 1 && mods.equipmentConditionPercent === 100),
    'non-neutral preparation effects are unsupported by this BK6 lifecycle lane')
  }
  const sourceParticipants = new Map(source.participants.map((p: any) => [p.rider_id, p]))
  fail(sourceParticipants.size === selections.length && selections.every(s => {
    const p: any = sourceParticipants.get(s.riderId)
    return p && p.team_id === s.teamId && p.accepted === true && p.selected === true && p.selection_blocked === false
  }), 'readiness acceptance and selected roster differ from locked rider selections')

  const derivedStage = {
    ...stage,
    riders: riders.map(r => {
      const row = review.receipt.rows.find((x: any) => x.riderId === r.riderId)!
      return { ...r, condition: clone(row.condition) }
    }),
  }
  validateStageInput(derivedStage)
  const derivedEvidence = freezeTree({ ...evidence, stage: derivedStage }) as CombinedFullScaleEvidence
  const entriesDigest = carryoverDigest(preparation.acceptedEntries)
  return { packet: freezeTree(packet), digest, evidence: derivedEvidence,
    readinessSha256: review.sha256, entriesDigest, selectedRiders: Object.freeze([...selectedIds].sort()) }
}

export type OfflineRaceLifecycleEnvelope = Readonly<{
  contractVersion: typeof OFFLINE_PREPARATION_LIFECYCLE_VERSION
  provenance: typeof PROVENANCE
  identity: Readonly<{ raceId: string; stageId: string; runId: string; claimId: string; workerId: string }>
  inputSha256: string; readinessSha256: string; acceptedEntriesDigest: string
  evidenceHash: string; receiptHash: string; projectionDigest: string; durationSeconds: number
  classification: readonly Readonly<{ riderId: string; rank: number; finishTimeSeconds: number; energy: number }>[]
  execution: Readonly<{ generationRunnerInvocations: 1; independentAuditAndMandatoryReplay: true; replayRunnerInvocations: 1; samplesAddedSimulationInvocations: 0 }>
  authority: typeof authority
  envelopeSha256: string
}>

export type OfflineRaceLifecyclePrivateOutcome = Readonly<{ envelope: OfflineRaceLifecycleEnvelope; receipt: CombinedFullScaleReceipt }>
const claimedRunIds = new Map<string, string>()

function createLifecycle(packetValue: OfflineRacePreparationPacket, expectedPacketSha256: string,
  syntheticClock: () => number, failOnceAfterGeneration = false) {
  fail(typeof syntheticClock === 'function', 'an injected synthetic clock is required')
  const frozen = deriveFrozen(packetValue, expectedPacketSha256)
  const priorRunDigest = claimedRunIds.get(frozen.packet.identity.runId)
  fail(priorRunDigest === undefined, 'run identity has already been claimed in this local process')
  claimedRunIds.set(frozen.packet.identity.runId, frozen.digest)
  let state: 'ready' | 'claimed' | 'calculated' | 'audited' | 'completed' = 'ready'
  let claim: { claimId: string; workerId: string; claimedAt: number; expiresAt: number } | null = null
  let privateOutcome: OfflineRaceLifecyclePrivateOutcome | null = null
  let privateSession: ReturnType<typeof openOfflineRaceReplaySession> | null = null
  let injectFailure = failOnceAfterGeneration
  const now = () => { const t = syntheticClock(); fail(Number.isSafeInteger(t) && t >= 0, 'synthetic clock returned an invalid second'); return t }
  const claimIdentity = (value: any) => {
    exact(value, ['claimId','inputSha256','runId','workerId'], 'claim request')
    fail(uuid(value.runId) && uuid(value.claimId) && uuid(value.workerId) && value.runId === frozen.packet.identity.runId &&
      value.workerId === frozen.packet.claimPolicy.syntheticWorkerId && value.inputSha256 === frozen.digest,
    'wrong run, worker/claim identity, or stale frozen input digest')
  }
  return Object.freeze({
    get state() { return state },
    get inputSha256() { return frozen.digest },
    get evidence() { return clone(frozen.evidence) },
    claim(request: { runId: string; claimId: string; workerId: string; inputSha256: string }) {
      claimIdentity(request)
      fail(state === 'ready', 'stage is already claimed or completed')
      const current = now()
      fail(current >= frozen.packet.schedule.dueAtSeconds, 'scheduled stage cannot be claimed before its synthetic due time')
      claim = { claimId: request.claimId, workerId: request.workerId, claimedAt: current, expiresAt: current + CLAIM_LEASE_SECONDS }
      state = 'claimed'
      return Object.freeze({ ...claim, runId: request.runId, inputSha256: frozen.digest })
    },
    execute(request: { runId: string; claimId: string; workerId: string; inputSha256: string }): OfflineRaceLifecyclePrivateOutcome {
      claimIdentity(request)
      if (state === 'completed' && privateOutcome && claim?.claimId === request.claimId && claim.workerId === request.workerId)
        return clone(privateOutcome)
      fail(state === 'claimed' && claim && claim.claimId === request.claimId && claim.workerId === request.workerId,
        'execution requires the current unique claim')
      const current = now()
      if (current > claim.expiresAt) {
        state = 'ready'; claim = null
        throw new Error('043BL.2 stale claim expired before execution; no result was published')
      }
      try {
        const diagnosticsBefore = readCombinedPhysicalDiagnostics()
        const receipt = runCombinedFullScalePhysicalStage(frozen.evidence)
        state = 'calculated'
        if (injectFailure) {
          injectFailure = false
          throw new Error('043BL.2 controlled acceptance failure after calculation; no private result was published')
        }
        // Session admission performs the standard BK6 independent audit and its
        // mandatory deterministic replay exactly once; repeated samples below
        // use the private immutable BL1 projection only.
        const session = openOfflineRaceReplaySession(frozen.evidence, receipt)
        state = 'audited'
        const diagnosticsAfterAdmission = readCombinedPhysicalDiagnostics()
        const generatedRuns = diagnosticsAfterAdmission.fullScaleRunnerInvocations - diagnosticsBefore.fullScaleRunnerInvocations
        fail(generatedRuns === 2, 'expected one generation and one audited deterministic replay')
        const initial = session.sample(0)
        const final = session.sample(session.durationSeconds)
        const afterSamples = readCombinedPhysicalDiagnostics()
        fail(afterSamples.physicalSimulationInvocations === diagnosticsAfterAdmission.physicalSimulationInvocations &&
          afterSamples.fullScaleRunnerInvocations === diagnosticsAfterAdmission.fullScaleRunnerInvocations,
        'private replay sampling unexpectedly invoked the physical simulation')
        const body: Omit<OfflineRaceLifecycleEnvelope, 'envelopeSha256'> = {
          contractVersion: OFFLINE_PREPARATION_LIFECYCLE_VERSION, provenance: PROVENANCE,
          identity: { raceId: frozen.packet.identity.raceId, stageId: frozen.packet.identity.stageId,
            runId: frozen.packet.identity.runId, claimId: request.claimId, workerId: request.workerId },
          inputSha256: frozen.digest, readinessSha256: frozen.readinessSha256, acceptedEntriesDigest: frozen.entriesDigest,
          evidenceHash: receipt.evidenceSha256, receiptHash: receipt.hash,
          projectionDigest: session.projectionDigest, durationSeconds: session.durationSeconds,
          classification: clone(receipt.classification),
          execution: { generationRunnerInvocations: 1, independentAuditAndMandatoryReplay: true,
            replayRunnerInvocations: 1, samplesAddedSimulationInvocations: 0 }, authority,
        }
        fail(initial.raceId === body.identity.raceId && initial.stageId === body.identity.stageId &&
          initial.authority.official === false && final.groups.length === 0 &&
          body.classification.length === frozen.selectedRiders.length &&
          body.classification.every((row, i) => row.rank === i + 1 && frozen.selectedRiders.includes(row.riderId)),
        'private replay projection or complete physical classification does not match frozen run')
        const envelope = freezeTree({ ...body, envelopeSha256: carryoverDigest(body) })
        privateOutcome = freezeTree({ envelope, receipt: clone(receipt) })
        privateSession = session
        state = 'completed'
        return clone(privateOutcome)
      } catch (error) {
        // No partial result escapes; retry is permitted only from the same
        // locked frozen packet and requires a fresh local claim.
        state = 'ready'; claim = null; privateOutcome = null; privateSession = null
        throw error
      }
    },
    samplePrivateReplay(raceSecond: number): OfflineRaceBridgeSample {
      fail(state === 'completed' && privateSession !== null, 'private replay is available only after verified completion')
      return privateSession.sample(raceSecond)
    },
    readPrivateOutcome(): OfflineRaceLifecyclePrivateOutcome | null {
      return privateOutcome ? clone(privateOutcome) : null
    },
  })
}

/** Local, in-memory lifecycle. It intentionally makes no durable concurrency or official-time claim. */
export function createOfflineRacePreparationLifecycle(packetValue: OfflineRacePreparationPacket, expectedPacketSha256: string,
  syntheticClock: () => number) {
  return createLifecycle(packetValue, expectedPacketSha256, syntheticClock)
}

/** Test-only one-shot fault seam; it cannot bypass generation, audit, replay, or completion validation. */
export function createOfflineRacePreparationLifecycleForAcceptance(packetValue: OfflineRacePreparationPacket,
  expectedPacketSha256: string, syntheticClock: () => number) {
  return createLifecycle(packetValue, expectedPacketSha256, syntheticClock, true)
}

/** Revalidates lifecycle bindings and the ordinary BL1/BK6 receipt from source. */
export function auditOfflineRaceLifecycleCompletion(packet: OfflineRacePreparationPacket, expectedPacketSha256: string,
  outcome: OfflineRaceLifecyclePrivateOutcome): true {
  const frozen = deriveFrozen(packet, expectedPacketSha256)
  exact(outcome, ['envelope','receipt'], 'private outcome')
  const envelope = outcome.envelope
  exact(envelope, ['acceptedEntriesDigest','authority','classification','contractVersion','durationSeconds','envelopeSha256','evidenceHash',
    'execution','identity','inputSha256','projectionDigest','provenance','readinessSha256','receiptHash'], 'lifecycle envelope')
  const { envelopeSha256, ...body } = envelope
  exact(envelope.identity, ['claimId','raceId','runId','stageId','workerId'], 'completion identity')
  exact(envelope.authority, ['accountingAllowed','authoritativeSourceVerified','finalClassificationVerified','hostedWriteAllowed',
    'liveCommandsAllowed','official','publicationAllowed','sportingAllowed'], 'completion authority')
  exact(envelope.execution, ['generationRunnerInvocations','independentAuditAndMandatoryReplay','replayRunnerInvocations',
    'samplesAddedSimulationInvocations'], 'completion execution witness')
  fail(envelope.contractVersion === OFFLINE_PREPARATION_LIFECYCLE_VERSION && envelope.provenance === PROVENANCE &&
    carryoverDigest(body) === envelopeSha256 && envelope.identity.raceId === frozen.packet.identity.raceId &&
    envelope.identity.stageId === frozen.packet.identity.stageId && envelope.identity.runId === frozen.packet.identity.runId &&
    uuid(envelope.identity.claimId) && envelope.identity.workerId === frozen.packet.claimPolicy.syntheticWorkerId &&
    envelope.inputSha256 === frozen.digest && envelope.readinessSha256 === frozen.readinessSha256 &&
    envelope.acceptedEntriesDigest === frozen.entriesDigest && envelope.authority?.official === false &&
    envelope.authority?.hostedWriteAllowed === false && envelope.authority?.publicationAllowed === false &&
    envelope.authority?.sportingAllowed === false && envelope.authority?.accountingAllowed === false &&
    envelope.authority?.liveCommandsAllowed === false && envelope.authority?.authoritativeSourceVerified === false &&
    envelope.authority?.finalClassificationVerified === false && envelope.execution?.independentAuditAndMandatoryReplay === true &&
    envelope.execution?.generationRunnerInvocations === 1 && envelope.execution?.replayRunnerInvocations === 1 &&
    envelope.execution?.samplesAddedSimulationInvocations === 0,
  'lifecycle identity, frozen input, preparation, authority, or execution witness is invalid')
  const bridge = createOfflineRaceIntegrationBridge(frozen.evidence, outcome.receipt)
  fail(envelope.receiptHash === outcome.receipt.hash && envelope.evidenceHash === outcome.receipt.evidenceSha256 &&
    envelope.projectionDigest === bridge.projectionDigest && envelope.durationSeconds === bridge.timeline.durationSeconds &&
    JSON.stringify(envelope.classification) === JSON.stringify(outcome.receipt.classification),
  'receipt, bridge projection, duration, or classification is not bound to the verified offline race')
  return true
}
