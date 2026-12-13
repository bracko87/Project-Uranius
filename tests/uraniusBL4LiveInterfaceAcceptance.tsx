import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { COMBINED_CROSSWIND_ECHELON_POLICY, COMBINED_FULL_SCALE_POLICY,
  type CombinedFullScaleEvidence } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { BK6_DEFAULT_EFFORT_MODEL } from '../src/race-engine/simulation/bk6TacticalCommandContract'
import { DEFAULT_CROSSWIND_REVIEW_POLICY } from '../scripts/uranius-crosswind-separation-review'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { createAuthoritativeOfflineRaceSession } from '../src/race-engine/integration/authoritativeOfflineRaceSession'
import { OfflineMultiplayerRaceHub } from '../src/race-engine/integration/offlineMultiplayerRaceHub'
import AuthoritativeLiveRacePanel from '../src/components/race/AuthoritativeLiveRacePanel'

const uid = (n: number) => `42000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ids = { r1: uid(1), r2: uid(2), t1: uid(3), t2: uid(4), race: uid(5), stage: uid(6), run: uid(7),
  owner1: uid(8), owner2: uid(9), worker: uid(10) }
const riders = [ids.r1, ids.r2].map((riderId, index) => ({
  riderId, teamId: index === 0 ? ids.t1 : ids.t2, riderName: `Synthetic rider ${index + 1}`,
  teamName: `Synthetic team ${index + 1}`, role: 'captain',
  condition: { startingEnergy: 75, fatigueBeforeStage: 0, morale: 50, availabilityStatus: 'fit' },
  attributes: { flat: 70, sprint: 65, climbing: 70, stamina: 70, resistance: 70, recovery: 70,
    acceleration: 70, teamwork: 70, timeTrial: 70, raceIq: 70 },
}))
const stage: any = { raceId: ids.race, stageId: ids.stage, stageName: 'BL4C live interface review', stageFormat: 'road_race', distanceKm: 1,
  seed: 'bl4c-live-view-seed', settings: { tickSeconds: 30, replaySnapshotIntervalSeconds: 30, maximumBreakawaySize: 8,
    minimumSpeedKmh: 10, maximumSpeedKmh: 70 },
  teams: [{ teamId: ids.t1, teamName: 'Synthetic team 1', captainRiderId: ids.r1, riderIds: [ids.r1] },
    { teamId: ids.t2, teamName: 'Synthetic team 2', captainRiderId: ids.r2, riderIds: [ids.r2] }], riders, orders: [],
  profilePoints: [{ kilometre: 0, elevationMetres: 100 }, { kilometre: 1, elevationMetres: 100 }] }
const evidence: CombinedFullScaleEvidence = { provenance: 'synthetic_review_fixture', mode: COMBINED_FULL_SCALE_POLICY.id,
  physicalMode: 'bk3', topologyPolicy: COMBINED_FULL_SCALE_POLICY, stage,
  openingWeather: { authority: 'stage_weather_snapshot', source: 'synthetic_review_fixture', condition: 'clear', summary: null,
    averageTemperatureC: 18, minimumTemperatureC: 18, maximumTemperatureC: 18, windSpeedKmh: 0, precipitationMm: 0,
    hostCity: null, countryCode: null, directionalWind: { scope: 'synthetic_constant_bearing', courseBearingDegrees: 0, windFromDegrees: 0 },
    courseBearingSegments: [{ fromKm: 0, toKm: 1, courseBearingDegrees: 0 }] },
  weatherIntervals: [{ id: 'steady', fromSecond: 0, condition: 'clear', windSpeedKmh: 0, windFromDegrees: 0,
    averageTemperatureC: 18, precipitationMm: 0 }],
  materialSegments: [{ fromKm: 0, toKm: 1, surface: 'asphalt' }], roadGeometry: [{ fromKm: 0, toKm: 1, cornerRadiusMeters: null }],
  wetnessIntervals: [{ id: 'dry', fromSecond: 0, surface: 'dry' }], descendingCapabilities: riders.map((rider) => ({ riderId: rider.riderId, score: 70 })),
  supply: { [ids.r1]: 1, [ids.r2]: 1 }, policy: COMBINED_CROSSWIND_ECHELON_POLICY,
  crosswindPolicy: { ...DEFAULT_CROSSWIND_REVIEW_POLICY, maximumActiveGroups: 8 },
  echelon: { roadWidthSegments: [{ fromKm: 0, toKm: 1, widthMeters: 6 }], policy: DEFAULT_ECHELON_REVIEW_POLICY },
  tacticalAuthority: { version: '043BL3C_synthetic_owner_map_v1', ownerByTeam: { [ids.t1]: ids.owner1, [ids.t2]: ids.owner2 } },
  tacticalModel: BK6_DEFAULT_EFFORT_MODEL }
let now = 2_000
const execution = createAuthoritativeOfflineRaceSession({ evidence, runId: ids.run, scheduledStartMs: 1_000,
  leaseDurationMs: 60_000, workerIds: [ids.worker], now: () => now })
const lease = execution.claim(ids.worker, 0)
const hub = new OfflineMultiplayerRaceHub(execution, { distanceKm: 1,
  roster: riders.map((rider) => ({ riderId: rider.riderId, teamId: rider.teamId, displayName: rider.riderName })),
  ownerByTeam: { [ids.t1]: ids.owner1, [ids.t2]: ids.owner2 } })
const manager = hub.connect(ids.owner1)
assert.equal(manager.snapshot.authority.clientCalculatedResults, false)
assert.equal(manager.snapshot.authority.official, false)
assert.equal(manager.snapshot.status, 'running')
const tick = hub.executeTick(lease, execution.readSnapshot().stateVersion)
assert.equal(tick.completedTicks, 1)
assert.ok(tick.groups.some((group) => group.riders.some((rider) => rider.riderId === ids.r1)))
assert.equal(tick.groups.flatMap((group) => group.riders).find((rider) => rider.riderId === ids.r1)?.energy !== null, true)
assert.equal(tick.groups.flatMap((group) => group.riders).find((rider) => rider.riderId === ids.r1)?.fatigue, null)

const connectedMarkup = renderToStaticMarkup(createElement(AuthoritativeLiveRacePanel, {
  snapshot: tick, connectionStatus: 'connected', controlledTeamId: ids.t1,
  onRequestEffort: async (riderId: string) => { assert.equal(riderId, ids.r1) },
}))
assert.match(connectedMarkup, /aria-label="Authoritative live race"/)
assert.match(connectedMarkup, /Race distance progress/)
assert.match(connectedMarkup, /Rider groups/)
assert.match(connectedMarkup, /Request increased effort for 42000000-0000-4000-8000-000000000001/)
assert.doesNotMatch(connectedMarkup, /Request increased effort for 42000000-0000-4000-8000-000000000002/,
  'only riders owned by the synthetic viewer team have a command control')
assert.match(connectedMarkup, /Fatigue is unavailable/)
assert.match(connectedMarkup, /Time gap/)
assert.match(connectedMarkup, /Distance gap/)
assert.match(connectedMarkup, /provisional classification only/)
assert.match(connectedMarkup, /Connected/)

const disconnectedMarkup = renderToStaticMarkup(createElement(AuthoritativeLiveRacePanel, {
  snapshot: tick, connectionStatus: 'disconnected', controlledTeamId: ids.t1,
  onRequestEffort: () => { throw new Error('disconnected clients cannot submit') },
}))
assert.match(disconnectedMarkup, /Disconnected/)
assert.match(disconnectedMarkup, /disabled=""/)
assert.match(disconnectedMarkup, /Commands are disabled until synchronization resumes/)

const noControlMarkup = renderToStaticMarkup(createElement(AuthoritativeLiveRacePanel, {
  snapshot: tick, connectionStatus: 'connected', controlledTeamId: null,
}))
assert.match(noControlMarkup, /No team control is assigned/)
assert.doesNotMatch(noControlMarkup, /Request increased effort/)
console.log('PASS BL4C authoritative snapshot UI: live state, ownership gating, connection state and unsupported fatigue disclosure verified')
