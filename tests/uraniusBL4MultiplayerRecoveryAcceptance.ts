import assert from 'node:assert/strict'
import { COMBINED_CROSSWIND_ECHELON_POLICY, COMBINED_FULL_SCALE_POLICY,
  type CombinedFullScaleEvidence, auditCombinedFullScaleReceipt } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { BK6_DEFAULT_EFFORT_MODEL, type BK6TacticalCommandSubmission } from '../src/race-engine/simulation/bk6TacticalCommandContract'
import { DEFAULT_CROSSWIND_REVIEW_POLICY } from '../scripts/uranius-crosswind-separation-review'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { createAuthoritativeOfflineRaceSession, LocalAuthoritativeRaceRegistry } from '../src/race-engine/integration/authoritativeOfflineRaceSession'
import { applyBL4Event, createBL4Replica, OfflineMultiplayerRaceHub, type BL4Client } from '../src/race-engine/integration/offlineMultiplayerRaceHub'

const uid = (n: number) => `43000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ids = { r1: uid(1), r2: uid(2), t1: uid(3), t2: uid(4), race: uid(5), stage: uid(6), run: uid(7),
  owner1: uid(8), owner2: uid(9), worker1: uid(10), worker2: uid(11) }
const riders = [ids.r1, ids.r2].map((riderId, index) => ({
  riderId, teamId: index === 0 ? ids.t1 : ids.t2, riderName: `Synthetic rider ${index + 1}`,
  teamName: `Synthetic team ${index + 1}`, role: 'captain',
  condition: { startingEnergy: 75, fatigueBeforeStage: 0, morale: 50, availabilityStatus: 'fit' },
  attributes: { flat: 70, sprint: 65, climbing: 70, stamina: 70, resistance: 70, recovery: 70,
    acceleration: 70, teamwork: 70, timeTrial: 70, raceIq: 70 },
}))
const stage: any = { raceId: ids.race, stageId: ids.stage, stageName: 'BL4D offline multiplayer recovery acceptance',
  stageFormat: 'road_race', distanceKm: 1, seed: 'bl4d-recovery-seed',
  settings: { tickSeconds: 30, replaySnapshotIntervalSeconds: 30, maximumBreakawaySize: 8, minimumSpeedKmh: 10, maximumSpeedKmh: 70 },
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
const clock = () => now
const registry = new LocalAuthoritativeRaceRegistry()
const owner = registry.create({ evidence, runId: ids.run, scheduledStartMs: 1_000, leaseDurationMs: 1_000,
  workerIds: [ids.worker1, ids.worker2], now: clock })
assert.equal(registry.get(ids.race, ids.stage, ids.run), owner)
assert.throws(() => registry.create({ evidence, runId: ids.run, scheduledStartMs: 1_000,
  leaseDurationMs: 1_000, workerIds: [ids.worker1], now: clock }), /duplicate race run identity/i)
const firstLease = owner.claim(ids.worker1, 0)
const hub = new OfflineMultiplayerRaceHub(owner, { distanceKm: 1,
  roster: riders.map((rider) => ({ riderId: rider.riderId, teamId: rider.teamId, displayName: rider.riderName })),
  ownerByTeam: { [ids.t1]: ids.owner1, [ids.t2]: ids.owner2 }, eventCapacity: 16 })
const clientA = hub.connect(ids.owner1)
const clientB = hub.connect(ids.owner2)
let replicaA = createBL4Replica(clientA.snapshot, clientA.eventCursor)
let replicaB = createBL4Replica(clientB.snapshot, clientB.eventCursor)

function request(client: BL4Client, commandId: string, riderId: string) {
  return hub.submitCommand(client.clientId, { commandId, riderId, kind: 'effort', payload: { level: 'increased' } })
}
function execute(lease: ReturnType<typeof owner.claim>) {
  return hub.executeTick(lease, owner.readSnapshot().stateVersion)
}
function syncA() {
  const poll = hub.poll(clientA.client.clientId, replicaA.cursor, 100)
  if (poll.requiresSnapshot) {
    replicaA = createBL4Replica(poll.snapshot!, poll.cursor)
    return
  }
  for (const event of poll.events) replicaA = applyBL4Event(replicaA, event)
}

// First tick includes simultaneous requests from both managers.
assert.equal(request(clientA.client, 'a-0', ids.r1).status, 'queued')
assert.equal(request(clientB.client, 'b-0', ids.r2).status, 'queued')
hub.disconnect(clientB.client.clientId)
let live = execute(firstLease)
syncA()
assert.equal(hub.readAcknowledgement('a-0')?.status, 'applied')
assert.equal(hub.readAcknowledgement('b-0')?.status, 'applied')

// A request is pending at the next deterministic boundary when the worker is interrupted.
const firstReconnect = hub.reconnect(clientB.client.clientId, replicaB.cursor)
assert.equal(firstReconnect.requiresSnapshot, false)
for (const event of firstReconnect.events) replicaB = applyBL4Event(replicaB, event)
assert.deepEqual(replicaB.snapshot, hub.readSnapshot(), 'manager reconnects and catches up before queueing its next command')
assert.equal(request(clientB.client, 'b-1-pending', ids.r2).status, 'queued')
hub.disconnect(clientB.client.clientId)
const interrupted = owner.interrupt(firstLease, owner.readSnapshot().stateVersion)
assert.equal(interrupted.status, 'interrupted')
hub.readSnapshot()
const checkpoint = owner.readCheckpoint()!
assert.equal(checkpoint.completedTicks, live.completedTicks)
now = firstLease.expiresAtMs + 1
const secondLease = owner.claim(ids.worker2, owner.readSnapshot().stateVersion)
assert.ok(secondLease.fencingToken > firstLease.fencingToken)
assert.equal(owner.readSnapshot().simulationTick, checkpoint.completedTicks)
assert.throws(() => owner.advance(firstLease, owner.readSnapshot().stateVersion, 1), /stale, expired|lease/i)
hub.readSnapshot()

// Same command ID/payload remains idempotent after the worker lease changes.
assert.equal(request(clientA.client, 'a-0', ids.r1).status, 'applied')
assert.equal(request(clientA.client, 'a-1', ids.r1).status, 'queued')
live = execute(secondLease)
syncA()
assert.equal(hub.readAcknowledgement('b-1-pending')?.status, 'applied', 'the pending hub command survives worker checkpoint recovery')
assert.equal(hub.readAcknowledgement('a-1')?.status, 'applied', 'a command submitted after restoration applies at the same next tick')

let commandNumber = 2
while (owner.readSnapshot().status !== 'completed' && commandNumber < 100) {
  const before = owner.readSnapshot()
  assert.equal(request(clientA.client, `a-${commandNumber}`, ids.r1).status, 'queued')
  live = execute(secondLease)
  syncA()
  commandNumber += 1
  assert.ok(live.completedTicks > before.simulationTick, 'authoritative session progresses monotonically')
}
assert.equal(owner.readSnapshot().status, 'completed', 'race completed within a bounded local run')
const receipt = owner.readVerifiedReceipt()!
assert.equal(auditCombinedFullScaleReceipt(evidence, receipt), true)
assert.deepEqual(replicaA.snapshot, hub.readSnapshot(), 'connected client converges on verified completion state')
assert.equal(replicaA.snapshot.status, 'completed')
assert.equal(replicaA.snapshot.authority.official, false)
assert.equal(replicaA.snapshot.authority.clientCalculatedResults, false)

const bReconnect = hub.reconnect(clientB.client.clientId, replicaB.cursor)
assert.equal(bReconnect.requiresSnapshot, true, 'bounded event eviction forces a fresh authoritative snapshot')
assert.equal(bReconnect.snapshot?.status, 'completed')
assert.deepEqual(bReconnect.snapshot, hub.readSnapshot())
assert.ok(receipt.tacticalCommands?.records.some((record) => record.commandId === 'b-1-pending'))
assert.ok(receipt.tacticalCommands?.records.some((record) => record.commandId === 'a-1'))
assert.equal(receipt.classification.length, 2)

// Re-execute the exact command stream without interruption and compare physical authority end to end.
const uninterrupted = createAuthoritativeOfflineRaceSession({ evidence, runId: ids.run, scheduledStartMs: 1_000,
  leaseDurationMs: 1_000, workerIds: [ids.worker1], now: clock })
const uninterruptedLease = uninterrupted.claim(ids.worker1, 0)
let directSequence = 1
let directTick = 0
while (uninterrupted.readSnapshot().status !== 'completed' && directTick < 100) {
  const commands = directTick === 0
    ? [{ commandId: 'a-0', riderId: ids.r1, ownerId: ids.owner1, teamId: ids.t1 },
      { commandId: 'b-0', riderId: ids.r2, ownerId: ids.owner2, teamId: ids.t2 }]
    : directTick === 1
      ? [{ commandId: 'a-1', riderId: ids.r1, ownerId: ids.owner1, teamId: ids.t1 },
        { commandId: 'b-1-pending', riderId: ids.r2, ownerId: ids.owner2, teamId: ids.t2 }]
      : [{ commandId: `a-${directTick}`, riderId: ids.r1, ownerId: ids.owner1, teamId: ids.t1 }]
  for (const command of commands.sort((left, right) => left.ownerId.localeCompare(right.ownerId))) {
    const submission: BK6TacticalCommandSubmission = { commandId: command.commandId, raceId: ids.race, stageId: ids.stage,
      ownerId: command.ownerId, teamId: command.teamId, riderId: command.riderId, sequence: directSequence++,
      submittedTick: directTick, applicationTick: directTick, expectedRevision: directTick,
      requested: { expectedRevision: directTick, requestedTick: directTick, kind: 'effort', payload: { level: 'increased' } } }
    assert.equal(uninterrupted.submitCommand(uninterruptedLease, uninterrupted.readSnapshot().stateVersion, submission).accepted, true)
  }
  uninterrupted.advance(uninterruptedLease, uninterrupted.readSnapshot().stateVersion, 1)
  directTick += 1
}
assert.equal(uninterrupted.readSnapshot().status, 'completed')
assert.deepEqual(receipt, uninterrupted.readVerifiedReceipt(),
  'recovered multiplayer execution and the identical uninterrupted command stream produce the same audited receipt')

console.log(`PASS BL4D local multiplayer recovery: ticks=${receipt.ticks.length}; commands=${receipt.tacticalCommands?.records.length}; `+
  `worker fencing, pending-command recovery, bounded-journal snapshot, two-client convergence and deterministic receipt equality verified`)
