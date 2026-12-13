import { buildFrozenReadinessReview } from './uranius-frozen-readiness-review.mjs'
import { carryoverDigest } from './uranius-multistage-carryover-review.mjs'
import { validateStageInput } from '../src/race-engine/validation/validateStageInput'
import { COMBINED_FULL_SCALE_POLICY, COMBINED_CROSSWIND_ECHELON_POLICY,
  type CombinedFullScaleEvidence, type CombinedFullScaleCheckpoint } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { BK6_DEFAULT_EFFORT_MODEL } from '../src/race-engine/simulation/bk6TacticalCommandContract'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { createAuthoritativeOfflineRaceSession, type AuthoritativeOfflineRaceSession } from '../src/race-engine/integration/authoritativeOfflineRaceSession'
import { OfflineMultiplayerRaceHub } from '../src/race-engine/integration/offlineMultiplayerRaceHub'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const fail: (ok: unknown, message: string) => asserts ok = (ok, message) => { if (!ok) throw new Error(`Playable sandbox: ${message}`) }
const provenance = 'synthetic_review_fixture' as const

export const PLAYABLE_TEAMS = Object.freeze([id(9101), id(9102)])
export const PLAYABLE_MANAGERS = Object.freeze([id(9001), id(9002)])
export function playableRoster() {
  return PLAYABLE_TEAMS.flatMap((teamId, teamIndex) => Array.from({ length: 10 }, (_, index) => {
    const number = 9200 + teamIndex * 10 + index
    const strength = 62 + ((index * 7 + teamIndex * 3) % 31)
    return { riderId: id(number), teamId, riderName: `Playtest rider ${teamIndex * 10 + index + 1}`,
      teamName: `Sandbox team ${teamIndex + 1}`, role: index === 0 ? 'captain' : 'domestique',
      attributes: { flat: strength, sprint: 58 + index * 3, climbing: 60 + ((index * 11) % 34), stamina: 68 + index * 2,
        resistance: 70 + index, recovery: 60 + ((index * 5) % 35), acceleration: 60 + ((index * 4) % 34),
        teamwork: 65 + index, timeTrial: 62 + index * 2, raceIq: 65 + ((index * 3) % 30) } }
  }))
}

export function buildPlayableEvidence(input: Readonly<{ raceId: string; stageId: string; runId: string; ownerByTeam: Record<string,string>;
  selections: Record<string,readonly string[]>; scheduleDate: string }>): CombinedFullScaleEvidence {
  const all = playableRoster(), riderById = new Map(all.map(r => [r.riderId, r]))
  const selectedIds = PLAYABLE_TEAMS.flatMap(teamId => input.selections[teamId] ?? [])
  fail(selectedIds.length >= 4 && selectedIds.length <= 20 && new Set(selectedIds).size === selectedIds.length &&
    selectedIds.every(riderId => riderById.has(riderId)), 'every team must select 2..10 unique synthetic riders')
  const selected = selectedIds.map(riderId => riderById.get(riderId)!)
  const teams = PLAYABLE_TEAMS.map((teamId, index) => {
    const members = selected.filter(rider => rider.teamId === teamId)
    fail(members.length >= 2 && members.length <= 10, 'each team must enter 2..10 riders')
    return { teamId, teamName: `Sandbox team ${index + 1}`, captainRiderId: members.find(r => r.role === 'captain')?.riderId ?? members[0].riderId,
      riderIds: members.map(r => r.riderId).sort() }
  })
  const raceId = input.raceId, stageId = input.stageId, runId = input.runId
  const stage: any = { raceId, stageId, stageName: 'Sandbox hills and wet-cobbles single-day race', stageFormat: 'road_race', distanceKm: 4,
    seed: 'uranius-playable-single-day-v1', settings: { tickSeconds: 30, replaySnapshotIntervalSeconds: 30,
      maximumBreakawaySize: 8, minimumSpeedKmh: 10, maximumSpeedKmh: 60 }, teams, riders: selected, orders: [],
    profilePoints: [{ kilometre: 0, elevationMetres: 120 }, { kilometre: 0.8, elevationMetres: 120 },
      { kilometre: 1.8, elevationMetres: 250 }, { kilometre: 2.8, elevationMetres: 70 },
      { kilometre: 3.2, elevationMetres: 70 }, { kilometre: 4, elevationMetres: 85 }] }
  const scope = (rider: typeof selected[number]) => ({ race_id: raceId, stage_id: stageId, rider_id: rider.riderId, team_id: rider.teamId })
  const source: any = { provenance, completeSyntheticEvidence: true, raceId, stageId, runId, date: input.scheduleDate,
    stageNumber: 1, difficultyCategory: 2,
    participants: selected.map(rider => ({ ...scope(rider), accepted: true, selected: true, selection_blocked: false })),
    riderRows: selected.map(rider => ({ ...scope(rider), fatigue_before_stage: 10, fatigue: 10, start_stamina: 95,
      morale: 55, recovery: rider.attributes.recovery, availability_status: 'fit' })),
    modifierRows: selected.map(rider => ({ ...scope(rider), preparation_applied: false, equipment_selected: false,
      in_stage_energy_cost_multiplier: 1, post_stage_fatigue_multiplier: 1, equipment_fatigue_reduction_pct: 0,
      post_stage_recovery_bonus_points: 0, non_neutral_command_capability_bonus: 0, equipment_engine_stage_bonus_pct: 0,
      supply_stage_performance_pct: 0, health_incident_risk_multiplier: 1, mechanical_incident_risk_multiplier: 1,
      mechanical_time_loss_multiplier: 1, equipment_condition_factor: 1 })), prior: null, expectedPriorSha256: null, recoveryReceipts: [] }
  const readiness = buildFrozenReadinessReview({ source, expectedSourceSha256: carryoverDigest(source) })
  stage.riders = selected.map(rider => ({ ...rider, condition: readiness.receipt.rows.find((row: any) => row.riderId === rider.riderId)!.condition }))
  validateStageInput(stage)
  const owners = input.ownerByTeam
  fail(PLAYABLE_TEAMS.every(teamId => typeof owners[teamId] === 'string'), 'server-owned synthetic owner map is incomplete')
  return {
    provenance, mode: COMBINED_FULL_SCALE_POLICY.id, physicalMode: 'bk3', topologyPolicy: COMBINED_FULL_SCALE_POLICY,
    stage,
    openingWeather: { authority: 'stage_weather_snapshot', source: provenance, condition: 'clear', summary: null,
      averageTemperatureC: 14, minimumTemperatureC: 13, maximumTemperatureC: 15, windSpeedKmh: 18, precipitationMm: 0,
      hostCity: null, countryCode: null, directionalWind: { scope: 'synthetic_constant_bearing', courseBearingDegrees: 0, windFromDegrees: 90 },
      courseBearingSegments: [{ fromKm: 0, toKm: 4, courseBearingDegrees: 0 }] },
    weatherIntervals: [{ id: 'playable-dry', fromSecond: 0, condition: 'clear', windSpeedKmh: 18, windFromDegrees: 90,
      averageTemperatureC: 14, precipitationMm: 0 }, { id: 'playable-rain', fromSecond: 60, condition: 'rain', windSpeedKmh: 24,
      windFromDegrees: 100, averageTemperatureC: 11, precipitationMm: 3 }],
    materialSegments: [{ fromKm: 0, toKm: 2.8, surface: 'asphalt' }, { fromKm: 2.8, toKm: 4, surface: 'severe_cobble' }],
    roadGeometry: [{ fromKm: 0, toKm: 2.8, cornerRadiusMeters: null }, { fromKm: 2.8, toKm: 3.2, cornerRadiusMeters: 14 },
      { fromKm: 3.2, toKm: 4, cornerRadiusMeters: null }],
    wetnessIntervals: [{ id: 'playable-dry-road', fromSecond: 0, surface: 'dry' }, { id: 'playable-wet-road', fromSecond: 60, surface: 'wet' }],
    descendingCapabilities: selected.map(rider => ({ riderId: rider.riderId, score: rider.attributes.climbing })),
    supply: Object.fromEntries(selected.map(rider => [rider.riderId, 1])), policy: COMBINED_CROSSWIND_ECHELON_POLICY,
    crosswindPolicy: { provenance, minimumLateralWindKmh: 18, requiredExposureSeconds: 60, belowThresholdRecoverySecondsPerSecond: 1,
      minimumCapabilityGap: 8, minimumPaceDeficitKmh: .05, splitCooldownSeconds: 60, pursuitWindKmh: 8, maximumActiveGroups: 8 },
    echelon: { roadWidthSegments: [{ fromKm: 0, toKm: 2.8, widthMeters: 7 }, { fromKm: 2.8, toKm: 3.2, widthMeters: 5 },
      { fromKm: 3.2, toKm: 4, widthMeters: 7 }], policy: { ...DEFAULT_ECHELON_REVIEW_POLICY, rotationDurationSeconds: 60 } },
    tacticalAuthority: { version: '043BL3C_synthetic_owner_map_v1', ownerByTeam: owners }, tacticalModel: BK6_DEFAULT_EFFORT_MODEL,
  } as CombinedFullScaleEvidence
}

export function openPlayableRuntime(args: Readonly<{ evidence: CombinedFullScaleEvidence; runId: string; scheduledStartMs: number;
  workerId: string; restore?: { checkpoint: CombinedFullScaleCheckpoint; stateVersion: number; fencingToken: number };
  initialEventSequence?: number; initialCommandSequence?: number; pending?: readonly any[] }>) {
  const owner: AuthoritativeOfflineRaceSession = createAuthoritativeOfflineRaceSession({ evidence: args.evidence, runId: args.runId,
    scheduledStartMs: args.scheduledStartMs, leaseDurationMs: 120_000, workerIds: [args.workerId], now: () => Date.now(),
    ...(args.restore ? { restoreCheckpoint: args.restore } : {}) })
  const lease = owner.claim(args.workerId, owner.readSnapshot().stateVersion)
  const owners = args.evidence.tacticalAuthority!.ownerByTeam
  const hub = new OfflineMultiplayerRaceHub(owner, { distanceKm: args.evidence.stage.distanceKm,
    roster: args.evidence.stage.riders.map(rider => ({ riderId: rider.riderId, teamId: rider.teamId, displayName: rider.riderName })),
    ownerByTeam: owners, eventCapacity: 10_000, initialEventSequence: args.initialEventSequence, initialCommandSequence: args.initialCommandSequence })
  const clientByManager = new Map<string, string>()
  for (const ownerId of Object.values(owners)) if (!clientByManager.has(ownerId)) clientByManager.set(ownerId, hub.connect(ownerId).client.clientId)
  for (const row of args.pending ?? []) {
    const clientId = clientByManager.get(row.managerId)
    fail(clientId, 'persisted pending command has no synthetic owner client')
    const ack = hub.submitCommand(clientId, { commandId: row.commandId, riderId: row.riderId, kind: row.kind, payload: row.payload })
    fail(ack.status === 'queued' || ack.status === 'applied', 'persisted pending command failed deterministic restoration')
  }
  return Object.freeze({ owner, lease, hub, clientByManager })
}
