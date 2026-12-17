import { bindBK6TourStageReadiness } from './uranius-frozen-readiness-review.mjs'
import { carryoverDigest } from './uranius-multistage-carryover-review.mjs'
import { PLAYABLE_TOUR_INCIDENT_POLICY, PLAYABLE_TOUR_RESOURCE_POLICY, playableTourSupplyUse, validatePlayableTourResourceOpening } from './uranius-playable-tour-resources.mjs'
import { validateStageInput } from '../src/race-engine/validation/validateStageInput'
import { auditCombinedFullScaleReceipt, COMBINED_FULL_SCALE_POLICY, COMBINED_CROSSWIND_ECHELON_POLICY, expandCombinedFullScaleArchivedCheckpoint,
  type CombinedFullScaleEvidence, type CombinedFullScaleCheckpoint, type CombinedFullScaleArchivedCheckpoint } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { BK6_DEFAULT_EFFORT_MODEL } from '../src/race-engine/simulation/bk6TacticalCommandContract'
import { createBK6ITTStartSchedule } from '../src/race-engine/simulation/bk6IndividualTimeTrialContract'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { calculateStageProfileCategory } from '../src/race-engine/simulation/stageProfileCategory'
import { createAuthoritativeOfflineRaceSession, type AuthoritativeOfflineRaceSession } from '../src/race-engine/integration/authoritativeOfflineRaceSession'
import { OfflineMultiplayerRaceHub } from '../src/race-engine/integration/offlineMultiplayerRaceHub'
import { reviewCombinedSportingProjection, auditCombinedSportingProjection } from './uranius-combined-multistage-accounting-review'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const fail: (ok: unknown, message: string) => asserts ok = (ok, message) => { if (!ok) throw new Error(`Playable sandbox: ${message}`) }
const provenance = 'synthetic_review_fixture' as const

export const PLAYABLE_TEAMS = Object.freeze([id(9101), id(9102)])
export const PLAYABLE_TEAM_POOL = Object.freeze(Array.from({ length: 20 }, (_, index) => id(9101 + index)))
export const PLAYABLE_MANAGERS = Object.freeze([id(9001), id(9002)])
export const PLAYABLE_SCENARIOS = Object.freeze({
  quick: Object.freeze({ name: 'Quick mixed single-day playtest', distanceKm: 4, minimumDistanceKm: 4, maximumDistanceKm: 4 }),
  itt: Object.freeze({ name: 'Staggered individual time trial', distanceKm: 4, minimumDistanceKm: 4, maximumDistanceKm: 40 }),
  flat: Object.freeze({ name: 'Flat road race', distanceKm: 100, minimumDistanceKm: 100, maximumDistanceKm: 250 }),
  mountain: Object.freeze({ name: 'Mountain road race', distanceKm: 160, minimumDistanceKm: 100, maximumDistanceKm: 250 }),
  mixed: Object.freeze({ name: 'Mixed-terrain road race', distanceKm: 140, minimumDistanceKm: 100, maximumDistanceKm: 250 }),
})

/** Projects the accepted BK6 time-limit rules over a complete, already audited
 * physical receipt. The independent sporting auditor must agree before these
 * results can be persisted by the local sandbox. */
export function projectAndAuditPlayableTourSporting(receipt: unknown, policy: unknown) {
  const projection = reviewCombinedSportingProjection({ receipt, policy, incident: null })
  const auditedRows = auditCombinedSportingProjection({ receipt, policy, incident: null })
  fail(JSON.stringify(projection.rows) === JSON.stringify(auditedRows), 'independent tour sporting audit disagreed')
  return projection
}
export type PlayableScenario = keyof typeof PLAYABLE_SCENARIOS

export function resolvePlayableScenario(value: string | undefined, requestedDistance: string | undefined) {
  const scenario = (value ?? 'quick') as PlayableScenario
  if (!Object.hasOwn(PLAYABLE_SCENARIOS, scenario)) {
    if (value === 'multistage') throw new Error('Interactive multistage races are not admitted yet; use the verified offline three-stage accounting command.')
    throw new Error('URANIUS_PLAYABLE_SCENARIO must be quick, itt, flat, mountain, or mixed')
  }
  const policy = PLAYABLE_SCENARIOS[scenario]
  const distanceKm = requestedDistance === undefined || requestedDistance === '' ? policy.distanceKm : Number(requestedDistance)
  if (scenario === 'itt' && ![4,20,40].includes(distanceKm))
    throw new Error('itt distance must be 4, 20 or 40 km')
  if (!Number.isFinite(distanceKm) || distanceKm < policy.minimumDistanceKm || distanceKm > policy.maximumDistanceKm)
    throw new Error(`${scenario} distance must be ${policy.minimumDistanceKm}..${policy.maximumDistanceKm} km`)
  return Object.freeze({ scenario, distanceKm, name: policy.name })
}

function courseForScenario(scenario: PlayableScenario, distanceKm: number) {
  if (scenario === 'itt') return {
    profilePoints: [{ kilometre: 0, elevationMetres: 95 }, { kilometre: distanceKm, elevationMetres: 95 }],
    materialSegments: [{ fromKm: 0, toKm: distanceKm, surface: 'asphalt' }], corners: [], wetFromSecond: 1800,
  }
  if (scenario === 'quick') return {
    profilePoints: [{ kilometre: 0, elevationMetres: 120 }, { kilometre: 0.8, elevationMetres: 120 },
      { kilometre: 1.8, elevationMetres: 250 }, { kilometre: 2.8, elevationMetres: 70 },
      { kilometre: 3.2, elevationMetres: 70 }, { kilometre: 4, elevationMetres: 85 }],
    materialSegments: [{ fromKm: 0, toKm: 2.8, surface: 'asphalt' }, { fromKm: 2.8, toKm: 4, surface: 'severe_cobble' }],
    corners: [{ fromKm: 2.8, toKm: 3.2, radius: 14 }], wetFromSecond: 60,
  }
  if (scenario === 'flat') return {
    profilePoints: [{ kilometre: 0, elevationMetres: 80 }, { kilometre: distanceKm, elevationMetres: 80 }],
    materialSegments: [{ fromKm: 0, toKm: distanceKm, surface: 'asphalt' }], corners: [], wetFromSecond: 1800,
  }
  if (scenario === 'mountain') {
    const points = [0, .12, .2, .28, .42, .55, .7, .82, 1].map((fraction, index) => ({
      kilometre: fraction * distanceKm, elevationMetres: [220, 520, 1580, 2280, 1060, 2150, 980, 380, 610][index],
    }))
    const cobbleStart = distanceKm * .43, cobbleEnd = distanceKm * .46
    return { profilePoints: points,
      materialSegments: [{ fromKm: 0, toKm: cobbleStart, surface: 'asphalt' }, { fromKm: cobbleStart, toKm: cobbleEnd, surface: 'moderate_cobble' },
        { fromKm: cobbleEnd, toKm: distanceKm, surface: 'asphalt' }],
      corners: [{ fromKm: distanceKm * .7, toKm: distanceKm * .705, radius: 28 }], wetFromSecond: 5400,
    }
  }
  const points = [0, .12, .27, .39, .54, .69, .81, .9, 1].map((fraction, index) => ({
    kilometre: fraction * distanceKm, elevationMetres: [120, 185, 460, 220, 820, 390, 95, 190, 130][index],
  }))
  const cobbleStart = distanceKm * .42, cobbleEnd = distanceKm * .48
  return { profilePoints: points,
    materialSegments: [{ fromKm: 0, toKm: cobbleStart, surface: 'asphalt' }, { fromKm: cobbleStart, toKm: cobbleEnd, surface: 'severe_cobble' },
      { fromKm: cobbleEnd, toKm: distanceKm, surface: 'asphalt' }],
    corners: [{ fromKm: distanceKm * .45, toKm: distanceKm * .455, radius: 16 }], wetFromSecond: 3600,
  }
}
export function playableRoster(teamIds: readonly string[] = PLAYABLE_TEAM_POOL) {
  fail(Array.isArray(teamIds) && teamIds.length > 0 && teamIds.every(teamId => PLAYABLE_TEAM_POOL.includes(teamId)) &&
    new Set(teamIds).size === teamIds.length, 'synthetic roster team selection is invalid')
  return teamIds.flatMap(teamId => {
    const teamIndex = PLAYABLE_TEAM_POOL.indexOf(teamId)
    return Array.from({ length: 10 }, (_, index) => {
    const number = 9200 + teamIndex * 10 + index
    const strength = 62 + ((index * 7 + teamIndex * 3) % 31)
    return { riderId: id(number), teamId, riderName: `Playtest rider ${teamIndex * 10 + index + 1}`,
      teamName: `Sandbox team ${teamIndex + 1}`, role: index === 0 ? 'captain' : 'domestique',
      attributes: { flat: strength, sprint: 58 + index * 3, climbing: 60 + ((index * 11) % 34), stamina: 68 + index * 2,
        resistance: 70 + index, recovery: 60 + ((index * 5) % 35), acceleration: 60 + ((index * 4) % 34),
        teamwork: 65 + index, timeTrial: 62 + index * 2, raceIq: 65 + ((index * 3) % 30) } }
  })
  })
}

export function buildPlayableEvidence(input: Readonly<{ raceId: string; stageId: string; runId: string; ownerByTeam: Record<string,string>;
  selections: Record<string,readonly string[]>; scheduleDate: string; scenario?: string; distanceKm?: number; teamIds?: readonly string[];
  physicalMode?:'bk3'|'bk4'; riderLifecycleEnabled?:boolean; repairKitRiderId?:string;
  individualTimeTrial?:boolean;
  incident?:Readonly<{incidentId:string;riderId:string;helperRiderId:string|null;onsetSecond:number;repairSeconds:number;energyLossPoints:number}>;
  conditionByRider?: Readonly<Record<string, Readonly<{ fatigueAtNextStart: number; energyAtNextStart: number }>>>;
  resourceOpeningByRider?: Readonly<Record<string, Readonly<{energyGelUnits:number;repairKitUnits?:number;equipmentCondition:Readonly<Record<string,number>>}>>> }>): CombinedFullScaleEvidence {
  const teamsInRace = input.teamIds ?? PLAYABLE_TEAMS
  fail(Array.isArray(teamsInRace) && teamsInRace.length >= 1 && teamsInRace.length <= PLAYABLE_TEAM_POOL.length &&
    teamsInRace.every(teamId => PLAYABLE_TEAM_POOL.includes(teamId)) && new Set(teamsInRace).size === teamsInRace.length,
    'race team identities are invalid')
  const all = playableRoster(), riderById = new Map(all.map(r => [r.riderId, r]))
  const selectedIds = teamsInRace.flatMap(teamId => input.selections[teamId] ?? [])
  fail(selectedIds.length >= teamsInRace.length && selectedIds.length <= teamsInRace.length * 10 && new Set(selectedIds).size === selectedIds.length &&
    selectedIds.every(riderId => riderById.has(riderId)), 'every active team must select 1..10 unique synthetic riders')
  const selected = selectedIds.map(riderId => riderById.get(riderId)!)
  const teams = teamsInRace.map((teamId, index) => {
    const members = selected.filter(rider => rider.teamId === teamId)
    fail(members.length >= 1 && members.length <= 10, 'each active team must enter 1..10 riders')
    return { teamId, teamName: `Sandbox team ${index + 1}`, captainRiderId: members.find(r => r.role === 'captain')?.riderId ?? members[0].riderId,
      riderIds: members.map(r => r.riderId).sort() }
  })
  const raceId = input.raceId, stageId = input.stageId, runId = input.runId
  const scenarioInfo = resolvePlayableScenario(input.scenario, input.distanceKm === undefined ? undefined : String(input.distanceKm))
  const course = courseForScenario(scenarioInfo.scenario, scenarioInfo.distanceKm)
  const stage: any = { raceId, stageId,
    stageName: scenarioInfo.scenario === 'quick' ? 'Sandbox hills and wet-cobbles single-day race' : `${scenarioInfo.name} · synthetic`,
    stageFormat: 'road_race', distanceKm: scenarioInfo.distanceKm,
    seed: scenarioInfo.scenario === 'quick' ? 'uranius-playable-single-day-v1' : `uranius-playable-${scenarioInfo.scenario}-v1`,
    settings: { tickSeconds: 30, replaySnapshotIntervalSeconds: 30,
      maximumBreakawaySize: 8, minimumSpeedKmh: 10, maximumSpeedKmh: 60 }, teams, riders: selected, orders: [],
    profilePoints: course.profilePoints }
  const scope = (rider: typeof selected[number]) => ({ race_id: raceId, stage_id: stageId, rider_id: rider.riderId, team_id: rider.teamId })
  const carriedCondition = input.conditionByRider ?? {}
  fail(carriedCondition && typeof carriedCondition === 'object' && !Array.isArray(carriedCondition) &&
    Object.keys(carriedCondition).every(riderId => selectedIds.includes(riderId)) &&
    selected.every(rider => {
      const state = carriedCondition[rider.riderId]
      return input.conditionByRider === undefined || (state !== undefined && Number.isFinite(state.fatigueAtNextStart) && state.fatigueAtNextStart >= 0 && state.fatigueAtNextStart <= 100 &&
        Number.isFinite(state.energyAtNextStart) && state.energyAtNextStart >= 1 && state.energyAtNextStart <= 100)
    }), 'persisted tour rider condition is invalid or outside the selected roster')
  const source: any = { provenance, completeSyntheticEvidence: true, raceId, stageId, runId, date: input.scheduleDate,
    stageNumber: 1, difficultyCategory: 2,
    participants: selected.map(rider => ({ ...scope(rider), accepted: true, selected: true, selection_blocked: false })),
    riderRows: selected.map(rider => { const carried = carriedCondition[rider.riderId]; const fatigue = carried?.fatigueAtNextStart ?? 10
      return { ...scope(rider), fatigue_before_stage: fatigue, fatigue, start_stamina: carried?.energyAtNextStart ?? 95,
        morale: 55, recovery: rider.attributes.recovery, availability_status: 'fit' } }),
    modifierRows: selected.map(rider => ({ ...scope(rider), preparation_applied: false, equipment_selected: false,
      in_stage_energy_cost_multiplier: 1, post_stage_fatigue_multiplier: 1, equipment_fatigue_reduction_pct: 0,
      post_stage_recovery_bonus_points: 0, non_neutral_command_capability_bonus: 0, equipment_engine_stage_bonus_pct: 0,
      supply_stage_performance_pct: 0, health_incident_risk_multiplier: 1, mechanical_incident_risk_multiplier: 1,
      mechanical_time_loss_multiplier: 1, equipment_condition_factor: 1 })), prior: null, expectedPriorSha256: null, recoveryReceipts: [] }
  const readiness = bindBK6TourStageReadiness({ source, expectedSourceSha256: carryoverDigest(source), input: stage })
  stage.teams = readiness.input.teams
  stage.riders = readiness.input.riders
  validateStageInput(stage)
  const owners = input.ownerByTeam
  fail(teamsInRace.every(teamId => typeof owners[teamId] === 'string'), 'server-owned synthetic owner map is incomplete')
  const resourceOpening=input.resourceOpeningByRider===undefined?undefined:validatePlayableTourResourceOpening(input.resourceOpeningByRider,selectedIds)
  const physicalMode=input.physicalMode??'bk3'
  fail(input.riderLifecycleEnabled===undefined||input.riderLifecycleEnabled===false||input.riderLifecycleEnabled===true&&physicalMode==='bk3',
    'playable rider lifecycle is opt-in and supported only for BK3 stages')
  fail(physicalMode==='bk3'&&input.incident===undefined&&input.repairKitRiderId===undefined||
    physicalMode==='bk4'&&!!resourceOpening&&!!input.incident&&input.repairKitRiderId===input.incident.riderId&&
    Number.isInteger(resourceOpening[input.repairKitRiderId]?.repairKitUnits)&&resourceOpening[input.repairKitRiderId].repairKitUnits!>0,
    'BK4 playable-tour stage requires an incident card and an available rider repair kit')
  const supply=Object.fromEntries(selected.map(rider=>[rider.riderId,resourceOpening?playableTourSupplyUse(resourceOpening[rider.riderId].energyGelUnits,scenarioInfo.distanceKm).multiplier:1]))
  const equipmentCategories=['frame','wheelset','tires','groupset','helmet','shoes'] as const
  const equipmentProfile=calculateStageProfileCategory(stage).category
  const equipment=physicalMode==='bk4'?{provenance:'synthetic_review_fixture' as const,terrainProfile:equipmentProfile,
    rows:selected.map(rider=>{const condition=resourceOpening![rider.riderId].equipmentCondition,values=equipmentCategories.map(category=>condition[category]),mean=values.reduce((a,b)=>a+b,0)/values.length
      return {riderId:rider.riderId,teamId:rider.teamId,equipmentStagePerformancePct:Math.max(-20,Math.min(0,(mean-100)*.2)),
        components:equipmentCategories.map(category=>({category,resourceId:`${rider.riderId}-${category}`,conditionPercent:condition[category]}))}})}:undefined
  return {
    provenance, mode: COMBINED_FULL_SCALE_POLICY.id, physicalMode, topologyPolicy: COMBINED_FULL_SCALE_POLICY,
    ...(input.riderLifecycleEnabled?{riderLifecycleVersion:'043AB01_bk6_rider_lifecycle_v1' as const}:{}),
    ...(resourceOpening?{playableTourState:{version:PLAYABLE_TOUR_RESOURCE_POLICY.version,provenance,
      equipmentPerformanceModel:PLAYABLE_TOUR_RESOURCE_POLICY.equipmentPerformanceModel,
      equipmentPerformancePenaltyPctPerLostConditionPoint:PLAYABLE_TOUR_RESOURCE_POLICY.equipmentPerformancePenaltyPctPerLostConditionPoint,
      ...(input.repairKitRiderId?{repairKitRiderId:input.repairKitRiderId,repairResourceModel:PLAYABLE_TOUR_INCIDENT_POLICY.version}:{}),
      resourceOpeningByRider:resourceOpening}}:{}),
    ...(physicalMode==='bk4'?{equipment,incident:{provenance,incidentId:input.incident!.incidentId,riderId:input.incident!.riderId,
      helperRiderId:input.incident!.helperRiderId,onsetSecond:input.incident!.onsetSecond,repairSeconds:input.incident!.repairSeconds,
      energyLossPoints:input.incident!.energyLossPoints}}:{}),
    stage,
    ...(input.individualTimeTrial ? { individualTimeTrial:createBK6ITTStartSchedule({riderIds:selected.map(rider=>rider.riderId),
      startIntervalSeconds:30,tickSeconds:stage.settings.tickSeconds}) } : {}),
    openingWeather: { authority: 'stage_weather_snapshot', source: provenance, condition: 'clear', summary: null,
      averageTemperatureC: 14, minimumTemperatureC: 13, maximumTemperatureC: 15, windSpeedKmh: 18, precipitationMm: 0,
      hostCity: null, countryCode: null, directionalWind: { scope: 'synthetic_constant_bearing', courseBearingDegrees: 0, windFromDegrees: 90 },
      courseBearingSegments: [{ fromKm: 0, toKm: scenarioInfo.distanceKm, courseBearingDegrees: 0 }] },
    weatherIntervals: [{ id: 'playable-dry', fromSecond: 0, condition: 'clear', windSpeedKmh: 18, windFromDegrees: 90,
      averageTemperatureC: 14, precipitationMm: 0 }, { id: 'playable-rain', fromSecond: course.wetFromSecond, condition: 'rain', windSpeedKmh: 24,
      windFromDegrees: 100, averageTemperatureC: 11, precipitationMm: 3 }],
    materialSegments: course.materialSegments,
    roadGeometry: buildSegments(scenarioInfo.distanceKm, course.corners, false),
    wetnessIntervals: [{ id: 'playable-dry-road', fromSecond: 0, surface: 'dry' }, { id: 'playable-wet-road', fromSecond: course.wetFromSecond, surface: 'wet' }],
    descendingCapabilities: selected.map(rider => ({ riderId: rider.riderId, score: rider.attributes.climbing })),
    supply, policy: COMBINED_CROSSWIND_ECHELON_POLICY,
    crosswindPolicy: { provenance, minimumLateralWindKmh: 18, requiredExposureSeconds: 60, belowThresholdRecoverySecondsPerSecond: 1,
      minimumCapabilityGap: 8, minimumPaceDeficitKmh: .05, splitCooldownSeconds: 60, pursuitWindKmh: 8, maximumActiveGroups: 8 },
    echelon: { roadWidthSegments: buildSegments(scenarioInfo.distanceKm, course.corners, true), policy: { ...DEFAULT_ECHELON_REVIEW_POLICY, rotationDurationSeconds: 60 } },
    tacticalAuthority:{version:'043BL3C_synthetic_owner_map_v1',ownerByTeam:owners},
    ...(physicalMode==='bk3'?{tacticalModel:BK6_DEFAULT_EFFORT_MODEL}:{}),
  } as CombinedFullScaleEvidence
}

function buildSegments(distanceKm: number, corners: readonly { fromKm: number; toKm: number; radius: number }[], width: boolean) {
  const rows: { fromKm: number; toKm: number; cornerRadiusMeters?: number | null; widthMeters?: number }[] = []
  let cursor = 0
  for (const corner of corners) {
    if (corner.fromKm > cursor) rows.push({ fromKm: cursor, toKm: corner.fromKm, ...(width ? { widthMeters: 7 } : { cornerRadiusMeters: null }) })
    rows.push({ fromKm: corner.fromKm, toKm: corner.toKm, ...(width ? { widthMeters: 5 } : { cornerRadiusMeters: corner.radius }) })
    cursor = corner.toKm
  }
  if (cursor < distanceKm) rows.push({ fromKm: cursor, toKm: distanceKm, ...(width ? { widthMeters: 7 } : { cornerRadiusMeters: null }) })
  return rows
}

export function openPlayableRuntime(args: Readonly<{ evidence: CombinedFullScaleEvidence; runId: string; scheduledStartMs: number;
  workerId: string; restore?: { checkpoint: CombinedFullScaleCheckpoint; stateVersion: number; fencingToken: number };
  initialEventSequence?: number; initialCommandSequence?: number; pending?: readonly any[]; deferCompletionAudit?: boolean }>) {
  const owner: AuthoritativeOfflineRaceSession = createAuthoritativeOfflineRaceSession({ evidence: args.evidence, runId: args.runId,
    scheduledStartMs: args.scheduledStartMs, leaseDurationMs: 120_000, workerIds: [args.workerId], now: () => Date.now(),
    deferCompletionAudit: args.deferCompletionAudit===true,
    ...(args.restore ? { restoreCheckpoint: args.restore } : {}) })
  let lease = owner.claim(args.workerId, owner.readSnapshot().stateVersion)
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
  return Object.freeze({ owner, get lease() { return lease }, renew(expectedStateVersion: number) {
    lease = owner.renew(lease, expectedStateVersion)
    return lease
  }, hub, clientByManager })
}

/** Invoked only by the durable local verification worker after it loads the persisted candidate. */
export function auditPlayablePhysicalReceipt(evidence: CombinedFullScaleEvidence, receipt: unknown): true {
  return auditCombinedFullScaleReceipt(evidence, receipt as any)
}

/** Local SQLite recovery expands its compact checkpoint only after the store
 * verifies every contiguous finalized tick row. */
export function expandPlayableArchivedCheckpoint(archive: CombinedFullScaleArchivedCheckpoint, ticks: readonly unknown[]) {
  return expandCombinedFullScaleArchivedCheckpoint(archive, ticks)
}
