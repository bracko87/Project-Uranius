/**
 * 043BL.1 private, completed BK6 replay bridge.
 *
 * This deliberately has a separate schema from SimulationOutput and the
 * generic ReplayStageModel. BK6 has a different engine identity and exposes
 * only physical finishers; it does not supply the legacy DNF/DNS lifecycle,
 * generic group gaps, stamina/fatigue frames, or a run/checkpoint identity.
 * The bridge therefore carries actual piecewise physical movement and leaves
 * unsupported fields absent rather than manufacturing legacy state.
 */
import type { CombinedFullScaleEvidence, CombinedFullScaleReceipt } from '../simulation/combinedSurfacePhysicalStage'
import { auditCombinedFullScaleReceipt } from '../simulation/combinedSurfacePhysicalStage'
import { deterministicHashValue } from '../simulation/canonicalSerialization'
import { equalReceiptStructure } from '../simulation/receiptStructuralEquality'

export const OFFLINE_RACE_BRIDGE_VERSION = '043BL1_offline_race_integration_bridge_v1' as const
export const OFFLINE_RACE_TIMELINE_VERSION = '043BL1_piecewise_completed_timeline_v1' as const

export type OfflineRaceBridgeSegment = Readonly<{
  source: Readonly<{ tickIndex: number; groupIndex: number; sliceIndex: number }>
  groupId: string
  riderIds: readonly string[]
  fromSecond: number
  toSecond: number
  fromKm: number
  toKm: number
  speedKmh: number
  stationary: boolean
}>

export type OfflineRaceBridge = Readonly<{
  contractVersion: typeof OFFLINE_RACE_BRIDGE_VERSION
  provenance: 'synthetic_review_fixture'
  identity: Readonly<{ raceId: string; stageId: string; runId: null; seed: string }>
  stage: Readonly<{ name: string; format: 'road_race'; distanceKm: number; profile: readonly { kilometre: number; elevationMetres: number }[] }>
  source: Readonly<{ evidenceHash: string; receiptHash: string }>
  timeline: Readonly<{
    contractVersion: typeof OFFLINE_RACE_TIMELINE_VERSION
    durationSeconds: number
    boundarySemantics: 'half_open_after_boundary'
    segments: readonly OfflineRaceBridgeSegment[]
    events: readonly Readonly<{ kind: 'split' | 'contact' | 'incident' | 'finish'; raceSecond: number; kilometre: number | null; source: unknown }>[]
  }>
  provisionalPhysicalClassification: Readonly<{
    contractVersion: '043BL1_provisional_physical_finish_v1'
    rows: readonly Readonly<{ riderId: string; rank: number; finishTimeSeconds: number; terminalEnergy: number }>[]
  }>
  authority: Readonly<{
    official: false; hostedWriteAllowed: false; publicationAllowed: false
    sportingAllowed: false; accountingAllowed: false; liveCommandsAllowed: false
    authoritativeSourceVerified: false; finalClassificationVerified: false
  }>
  projectionDigest: string
}>

const fail: (condition: unknown, message: string) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(`043BL.1 ${message}`)
}
const close = (a: number, b: number) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-8
const AUTHORITY = Object.freeze({ official: false as const, hostedWriteAllowed: false as const,
  publicationAllowed: false as const, sportingAllowed: false as const, accountingAllowed: false as const,
  liveCommandsAllowed: false as const, authoritativeSourceVerified: false as const, finalClassificationVerified: false as const })

function exactKeys(value: object, keys: readonly string[], label: string): void {
  fail(value && Object.keys(value).sort().join(',') === [...keys].sort().join(','), `${label} has missing or unknown fields`)
}

function projectionWithoutDigest(value: Omit<OfflineRaceBridge, 'projectionDigest'>) { return value }

function assertAdmission(evidence: CombinedFullScaleEvidence, receipt: CombinedFullScaleReceipt): void {
  fail(evidence?.provenance === 'synthetic_review_fixture' && evidence.mode === '043BK6_full_scale_combined_physics_v1',
    'explicit synthetic BK6 evidence is required')
  fail(evidence.physicalMode === 'bk3' || evidence.physicalMode === 'bk4', 'unsupported BK6 physical mode')
  fail(evidence.contactScheduling === undefined || evidence.contactScheduling === 'bk6_bk3_sequential_contacts_v1',
    'unknown contact selector')
  fail(receipt?.receiptVersion === '043BK6_compact_physical_workload_refs_v2', 'ordinary BK6 physical receipt required')
  exactKeys(receipt, receipt.physicalMode === 'bk4'
    ? ['accountingAllowed','classification','classificationSha256','echelonTicks','equipmentAdjustments','evidence','evidenceSha256',
      'hash','hostedWriteAllowed','incidentEvents','official','physicalMode','receiptVersion','sportingAllowed','terminalEnergy','ticks']
    : ['accountingAllowed','classification','classificationSha256','echelonTicks','evidence','evidenceSha256','hash','hostedWriteAllowed',
      'official','physicalMode','receiptVersion','sportingAllowed','terminalEnergy','ticks'], 'physical receipt')
  // The canonical audit validates the frozen evidence, receipt digest, all
  // physical witnesses, independent accounting and mandatory deterministic replay.
  auditCombinedFullScaleReceipt(evidence, receipt)
}

function makeBridge(evidence: CombinedFullScaleEvidence, receipt: CombinedFullScaleReceipt): OfflineRaceBridge {
  const stage = evidence.stage
  fail(stage.stageFormat === 'road_race' && stage.raceId.length > 0 && stage.stageId.length > 0 && stage.seed.length > 0,
    'race, stage and deterministic seed identity are required')
  const roster = stage.riders.map(rider => rider.riderId).sort()
  fail(roster.length > 0 && new Set(roster).size === roster.length, 'stage roster must be nonempty and unique')
  const terminalKeys = Object.keys(receipt.terminalEnergy).sort()
  fail(equalReceiptStructure(roster, terminalKeys), 'terminal energy roster differs from the frozen race roster')
  fail(receipt.classification.length === roster.length, 'physical classification must cover the complete stage roster')
  const ranks = new Set<number>(), classified = new Set<string>()
  const rows = receipt.classification.map((row, index) => {
    fail(row && Object.keys(row).sort().join(',') === 'energy,finishTimeSeconds,rank,riderId' &&
      roster.includes(row.riderId) && !classified.has(row.riderId) && Number.isInteger(row.rank) && row.rank === index + 1 &&
      Number.isFinite(row.finishTimeSeconds) && row.finishTimeSeconds >= 0 && Number.isFinite(row.energy) && row.energy >= 0 &&
      close(row.energy, receipt.terminalEnergy[row.riderId]), 'physical classification is incomplete or inconsistent')
    classified.add(row.riderId); ranks.add(row.rank)
    return { riderId: row.riderId, rank: row.rank, finishTimeSeconds: row.finishTimeSeconds, terminalEnergy: row.energy }
  })
  fail(classified.size === roster.length && ranks.size === roster.length, 'classification has duplicate or missing finishers')

  const segments: OfflineRaceBridgeSegment[] = []
  const riderIntervals = new Map<string, { fromSecond: number; toSecond: number; groupId: string }[]>()
  const groupLast = new Map<string, { toSecond: number; members: string; consumedAt: number | null }>()
  const contactEvents: any[] = [], splitEvents: any[] = [], incidentEvents: any[] = []
  const physicalGroupRows: { groupId: string; riderIds: readonly string[]; fromSecond: number; toSecond: number }[] = []
  const allSplits = receipt.ticks.flatMap((tick: any) => tick.separations ?? [])
  const allIncidents: readonly any[] = receipt.incidentEvents ?? receipt.ticks.flatMap((tick: any) => tick.incidentEvents ?? [])
  for (let tickIndex = 0; tickIndex < receipt.ticks.length; tickIndex++) {
    const tick: any = receipt.ticks[tickIndex]
    fail(tick && Number.isFinite(tick.raceSecond) && Number.isFinite(tick.elapsedSeconds) && tick.elapsedSeconds > 0 && Array.isArray(tick.groups),
      'malformed physical tick chronology')
    for (let groupIndex = 0; groupIndex < tick.groups.length; groupIndex++) {
      const group = tick.groups[groupIndex]
      fail(group && typeof group.groupId === 'string' && group.groupId.length > 0 && Array.isArray(group.riderIds) &&
        group.riderIds.length > 0 && new Set(group.riderIds).size === group.riderIds.length && Array.isArray(group.slices) && group.slices.length > 0,
        'malformed physical group row')
      const members = [...group.riderIds].sort()
      fail(members.every((id: string) => roster.includes(id)), 'group contains a rider outside the frozen roster')
      const previous = groupLast.get(group.groupId)
      if (previous) {
        fail(previous.consumedAt === null && close(previous.toSecond, group.fromSecond), 'stale or discontinuous physical group identity')
        const oldMembers = previous.members.split(',')
        if (!equalReceiptStructure(oldMembers, members)) {
          const validIncidentOnset = allIncidents.some(event => event.kind === 'incident_onset' && event.sourceGroupId === group.groupId &&
            close(event.raceSecond, group.fromSecond) && equalReceiptStructure([...new Set([event.riderId, event.helperRiderId].filter(Boolean))].sort(),
              oldMembers.filter((id: string) => !members.includes(id)).sort()))
          fail(validIncidentOnset || allSplits.some((event: any) => event.sourceGroupId === group.groupId &&
            close(event.raceSecond, group.fromSecond) && equalReceiptStructure([...event.riderIds].sort(), oldMembers.filter((id: string) => !members.includes(id)).sort())),
            'group membership changed without a source split at the exact boundary')
        }
      }
      const groupFrom = group.fromSecond
      let groupTo = group.toSecond
      fail(Number.isFinite(groupFrom) && Number.isFinite(groupTo) && groupTo > groupFrom &&
        Number.isFinite(group.fromKm) && Number.isFinite(group.toKm), 'invalid physical group interval')
      physicalGroupRows.push({ groupId: group.groupId, riderIds: members, fromSecond: groupFrom, toSecond: groupTo })
      for (let sliceIndex = 0; sliceIndex < group.slices.length; sliceIndex++) {
        const slice: any = group.slices[sliceIndex]
        const fromSecond = slice.weather?.fromSecond
        const toSecond = slice.weather?.toSecond
        fail(Number.isFinite(fromSecond) && Number.isFinite(toSecond) && toSecond > fromSecond && Number.isFinite(slice.seconds) &&
          close(toSecond - fromSecond, slice.seconds) && Number.isFinite(slice.fromKm) && Number.isFinite(slice.toKm) &&
          Number.isFinite(slice.speedKmh) && slice.speedKmh >= 0 && close(slice.toKm - slice.fromKm, slice.speedKmh * slice.seconds / 3600),
          'invalid finalized movement slice')
        fail(fromSecond >= groupFrom - 1e-8 && toSecond <= groupTo + 1e-8, 'movement slice escapes its finalized group interval')
        const segment: OfflineRaceBridgeSegment = { source: { tickIndex, groupIndex, sliceIndex }, groupId: group.groupId,
          riderIds: members, fromSecond, toSecond, fromKm: slice.fromKm, toKm: slice.toKm,
          speedKmh: slice.speedKmh, stationary: slice.speedKmh === 0 }
        segments.push(segment)
        for (const riderId of members) {
          const values = riderIntervals.get(riderId) ?? []
          values.push({ fromSecond, toSecond, groupId: group.groupId }); riderIntervals.set(riderId, values)
        }
      }
      groupLast.set(group.groupId, { toSecond: groupTo, members: members.join(','), consumedAt: previous?.consumedAt ?? null })
    }
    for (const event of tick.contacts ?? []) {
      fail(event && Number.isFinite(event.atSecond) && Number.isFinite(event.atKm), 'malformed physical contact event')
      contactEvents.push({ kind: 'contact' as const, raceSecond: event.atSecond, kilometre: event.atKm, source: event })
    }
    for (const event of tick.incidentEvents ?? []) incidentEvents.push({ kind: 'incident' as const,
      raceSecond: Number.isFinite(event.raceSecond) ? event.raceSecond : tick.raceSecond, kilometre: Number.isFinite(event.kilometre) ? event.kilometre : null, source: event })
    // Close contact participants before reading the next tick, so a stale
    // consumed identity cannot be hidden by a later receipt row.
    for (const event of tick.contacts ?? []) {
      const follower = groupLast.get(event.followerGroupId), target = groupLast.get(event.targetGroupId)
      fail(follower && target && follower.consumedAt === null && target.consumedAt === null &&
        close(follower.toSecond, event.atSecond) && close(target.toSecond, event.atSecond),
        'contact consumes a missing, stale or already consumed group identity')
      follower.consumedAt = event.atSecond; target.consumedAt = event.atSecond
    }
  }
  const orderedContacts = receipt.ticks.flatMap((tick: any, tickIndex: number) => (tick.contacts ?? []).map((event: any, contactIndex: number) =>
    ({ event, tickIndex, contactIndex }))).sort((a: any, b: any) => a.event.atSecond - b.event.atSecond ||
      a.tickIndex - b.tickIndex || a.contactIndex - b.contactIndex)
  const consumed = new Set<string>(), created = new Set(physicalGroupRows.filter(row => close(row.fromSecond, 0)).map(row => row.groupId))
  for (const { event } of orderedContacts) {
    const followerId = event.followerGroupId, targetId = event.targetGroupId, mergedId = event.mergedGroupId, at = event.atSecond
    fail(typeof followerId === 'string' && typeof targetId === 'string' && typeof mergedId === 'string' &&
      followerId !== targetId && followerId !== mergedId && targetId !== mergedId && !consumed.has(followerId) && !consumed.has(targetId) &&
      Array.isArray(event.riderIds), 'contact reuses a consumed or malformed group identity')
    const follower = physicalGroupRows.find(row => row.groupId === followerId && close(row.toSecond, at))
    const target = physicalGroupRows.find(row => row.groupId === targetId && close(row.toSecond, at))
    fail(follower && target, 'contact lacks finalized source trajectories ending at the physical boundary')
    const union = [...new Set([...follower.riderIds, ...target.riderIds])].sort()
    fail(equalReceiptStructure([...event.riderIds].sort(), union) && !created.has(mergedId),
      'contact membership or generated group identity is inconsistent')
    const merged = physicalGroupRows.find(row => row.groupId === mergedId && close(row.fromSecond, at))
    fail(merged && equalReceiptStructure([...merged.riderIds].sort(), union), 'contact has no matching recomputed merged trajectory')
    consumed.add(followerId); consumed.add(targetId); created.add(mergedId)
  }
  for (const event of allSplits) splitEvents.push({ kind: 'split' as const, raceSecond: event.raceSecond,
    kilometre: event.kilometre, source: event })
  for (const riderId of roster) {
    const intervals = riderIntervals.get(riderId)?.sort((a, b) => a.fromSecond - b.fromSecond || a.toSecond - b.toSecond) ?? []
    const finish = receipt.classification.find(row => row.riderId === riderId)!
    fail(intervals.length > 0 && close(intervals[0].fromSecond, 0), `rider ${riderId} has no movement from race start`)
    for (let index = 1; index < intervals.length; index++) fail(close(intervals[index - 1].toSecond, intervals[index].fromSecond),
      `rider ${riderId} has a missing or overlapping movement interval`)
    fail(close(intervals.at(-1)!.toSecond, finish.finishTimeSeconds), `rider ${riderId} timeline does not end at physical finish time`)
  }
  const finishes = rows.map(row => ({ kind: 'finish' as const, raceSecond: row.finishTimeSeconds, kilometre: stage.distanceKm,
    source: { riderId: row.riderId, rank: row.rank, finishTimeSeconds: row.finishTimeSeconds, terminalEnergy: row.terminalEnergy } }))
  const events = [...splitEvents, ...contactEvents, ...incidentEvents, ...finishes].sort((a, b) => a.raceSecond - b.raceSecond ||
    a.kind.localeCompare(b.kind) || deterministicHashValue(a.source).localeCompare(deterministicHashValue(b.source)))
  const body = {
    contractVersion: OFFLINE_RACE_BRIDGE_VERSION, provenance: 'synthetic_review_fixture' as const,
    identity: { raceId: stage.raceId, stageId: stage.stageId, runId: null as null, seed: stage.seed },
    stage: { name: stage.stageName, format: 'road_race' as const, distanceKm: stage.distanceKm,
      profile: stage.profilePoints.map(point => ({ kilometre: point.kilometre, elevationMetres: point.elevationMetres })) },
    source: { evidenceHash: receipt.evidenceSha256, receiptHash: receipt.hash },
    timeline: { contractVersion: OFFLINE_RACE_TIMELINE_VERSION, durationSeconds: Math.max(...rows.map(row => row.finishTimeSeconds)),
      boundarySemantics: 'half_open_after_boundary' as const, segments, events },
    provisionalPhysicalClassification: { contractVersion: '043BL1_provisional_physical_finish_v1' as const, rows },
    authority: AUTHORITY,
  }
  return { ...body, projectionDigest: deterministicHashValue(projectionWithoutDigest(body)) }
}

/** Generate a private replay projection only after the normal BK6 independent audit and replay pass. */
export function createOfflineRaceIntegrationBridge(evidence: CombinedFullScaleEvidence, receipt: CombinedFullScaleReceipt): OfflineRaceBridge {
  assertAdmission(evidence, receipt)
  return makeBridge(evidence, receipt)
}

/** Rebuild rather than trust stored projection state; there is no mutable audit cache or caller-supplied digest. */
export function reconstructOfflineRaceIntegrationBridge(evidence: CombinedFullScaleEvidence, receipt: CombinedFullScaleReceipt,
  stored?: OfflineRaceBridge): OfflineRaceBridge {
  assertAdmission(evidence, receipt)
  const rebuilt = makeBridge(evidence, receipt)
  if (stored !== undefined) {
    exactKeys(stored, ['authority','contractVersion','identity','provenance','projectionDigest','provisionalPhysicalClassification','source','stage','timeline'], 'stored bridge')
    fail(stored.projectionDigest === rebuilt.projectionDigest && equalReceiptStructure(stored, rebuilt), 'stored projection differs from reconstructed source projection')
  }
  return rebuilt
}

/** Time-driven completed replay sample. Each point is evaluated only inside one actual source slice. */
export function sampleOfflineRaceIntegrationBridge(evidence: CombinedFullScaleEvidence, receipt: CombinedFullScaleReceipt,
  stored: OfflineRaceBridge, raceSecond: number) {
  const bridge = reconstructOfflineRaceIntegrationBridge(evidence, receipt, stored)
  fail(Number.isFinite(raceSecond) && raceSecond >= 0 && raceSecond <= bridge.timeline.durationSeconds, 'sample time is outside completed race')
  const active = bridge.timeline.segments.filter(segment => raceSecond >= segment.fromSecond && raceSecond < segment.toSecond)
  const groups = new Map<string, { groupId: string; riderIds: readonly string[]; distanceKm: number; speedKmh: number }>()
  for (const segment of active) {
    const position = segment.fromKm + segment.speedKmh * (raceSecond - segment.fromSecond) / 3600
    const current = groups.get(segment.groupId)
    if (current) fail(equalReceiptStructure(current.riderIds, segment.riderIds) && close(current.distanceKm, position), 'ambiguous group sample at a physical boundary')
    else groups.set(segment.groupId, { groupId: segment.groupId, riderIds: segment.riderIds, distanceKm: position, speedKmh: segment.speedKmh })
  }
  return { raceId: bridge.identity.raceId, stageId: bridge.identity.stageId, raceSecond,
    groups: [...groups.values()].sort((a, b) => b.distanceKm - a.distanceKm || a.groupId.localeCompare(b.groupId)),
    authority: AUTHORITY }
}
