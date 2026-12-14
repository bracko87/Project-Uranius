import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { auditCombinedFullScaleReceipt, readCombinedPhysicalDiagnostics, resetCombinedPhysicalDiagnostics,
  createCombinedFullScalePhysicsSession, runCombinedFullScalePhysicalStage } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { buildPlayableEvidence, openPlayableRuntime, PLAYABLE_MANAGERS, PLAYABLE_TEAMS, playableRoster } from
  '../scripts/uraniusPlayableRuntime'

assert.deepEqual(process.argv.slice(2), ['--full-distance-opt-in'])
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const owners = Object.fromEntries(PLAYABLE_TEAMS.map((team, index) => [team, PLAYABLE_MANAGERS[index]]))
const selections = Object.fromEntries(PLAYABLE_TEAMS.map(team => [
  team, playableRoster().filter(row => row.teamId === team).map(row => row.riderId),
]))
const scenarios = [
  { name: 'flat', distanceKm: 150 },
  { name: 'mountain', distanceKm: 160 },
  { name: 'mixed', distanceKm: 180 },
] as const
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

for (const [scenarioIndex, scenario] of scenarios.entries()) {
  const raceId = uuid(9600 + scenarioIndex * 10), stageId = uuid(9601 + scenarioIndex * 10), runId = uuid(9609 + scenarioIndex * 10)
  const evidence = buildPlayableEvidence({ raceId, stageId, runId, ownerByTeam: owners, selections,
    scheduleDate: '2026-12-14', scenario: scenario.name, distanceKm: scenario.distanceKm })
  const actor = evidence.stage.riders.find(row => row.teamId === PLAYABLE_TEAMS[0])!
  const command = {
    commandId: `full-distance-${scenario.name}-effort`, raceId, stageId, ownerId: PLAYABLE_MANAGERS[0], teamId: PLAYABLE_TEAMS[0], riderId: actor.riderId,
    sequence: 1, submittedTick: 0, applicationTick: 0, expectedRevision: 0,
    requested: { expectedRevision: 0, requestedTick: 0, kind: 'effort' as const, payload: { level: 'increased' } },
  }

  resetCombinedPhysicalDiagnostics()
  const generationStart = performance.now()
  const baseline = runCombinedFullScalePhysicalStage(evidence, [command])
  const generationMs = performance.now() - generationStart
  const afterGeneration = readCombinedPhysicalDiagnostics()
  const auditStart = performance.now()
  assert.equal(auditCombinedFullScaleReceipt(evidence, baseline), true)
  const auditAndMandatoryReplayMs = performance.now() - auditStart
  const afterAudit = readCombinedPhysicalDiagnostics()

  const batchedStart = performance.now()
  const batchedSession = createCombinedFullScalePhysicsSession(evidence)
  assert.equal(batchedSession.submitTacticalCommand(command).accepted, true)
  while (!batchedSession.isComplete()) batchedSession.advanceTicks(16)
  const batchedReceipt = batchedSession.finalize()
  const batchedGenerationMs = performance.now() - batchedStart
  assert.deepEqual(batchedReceipt, baseline, `${scenario.name} tick batching must not change its physical receipt`)

  // The actual owner path is advanced one canonical tick at a time. The BL4
  // server timer selects wall-clock cadence; it is not part of physical input.
  const restored = openPlayableRuntime({ evidence, runId, scheduledStartMs: 1, workerId: uuid(9700 + scenarioIndex) })
  let owner = restored.owner, hub = restored.hub, lease = restored.lease
  let clients = PLAYABLE_MANAGERS.map(managerId => {
    const connected = hub.connect(managerId)
    return { clientId: connected.client.clientId, cursor: connected.eventCursor }
  })
  const queued = hub.submitCommand(clients[0].clientId, { commandId: command.commandId, riderId: command.riderId,
    kind: 'effort', payload: { level: 'increased' } })
  assert.equal(queued.status, 'queued')

  let checkpointBytes = 0, restoreMs = 0, interrupted = false
  let syncMs = 0, syncBytes = 0, serverTickMs = 0
  let sampledPeakRss = process.memoryUsage().rss, sampledPeakHeap = process.memoryUsage().heapUsed
  const tickDurations: number[] = []
  const syncDurations: number[] = []
  const firstStartedAt = performance.now()
  while (owner.readSnapshot().status !== 'completed') {
    const before = owner.readSnapshot()
    const tickStart = performance.now()
    const live = hub.executeTick(lease, before.stateVersion)
    const tickMs = performance.now() - tickStart
    serverTickMs += tickMs
    tickDurations.push(tickMs)
    const pollStart = performance.now()
    for (const client of clients) {
      const page = hub.poll(client.clientId, client.cursor, 200)
      assert.equal(page.requiresSnapshot, false)
      client.cursor = page.cursor
      syncBytes += Buffer.byteLength(JSON.stringify(page.events))
    }
    const pollMs = performance.now() - pollStart
    syncMs += pollMs
    syncDurations.push(pollMs)
    const memorySample = process.memoryUsage()
    sampledPeakRss = Math.max(sampledPeakRss, memorySample.rss)
    sampledPeakHeap = Math.max(sampledPeakHeap, memorySample.heapUsed)
    assert.ok(live.raceSecond >= before.currentSecond)

    if (!interrupted && live.progress >= 0.5 && live.status === 'running') {
      const interruption = owner.interrupt(lease, live.stateVersion)
      const checkpoint = owner.readCheckpoint()!
      checkpointBytes = Buffer.byteLength(JSON.stringify(checkpoint))
      const eventRows = hub.readEventsAfter(0)
      const nextEvent = (eventRows.at(-1)?.sequence ?? 0) + 1
      const nextCommand = owner.readTacticalHistory().records.length + 1
      const restoreStart = performance.now()
      const next = openPlayableRuntime({ evidence, runId, scheduledStartMs: 1, workerId: uuid(9800 + scenarioIndex),
        restore: { checkpoint, stateVersion: interruption.stateVersion, fencingToken: 1 },
        initialEventSequence: nextEvent, initialCommandSequence: nextCommand })
      restoreMs = performance.now() - restoreStart
      owner = next.owner; hub = next.hub; lease = next.lease
      clients = PLAYABLE_MANAGERS.map(managerId => {
        const connected = hub.connect(managerId)
        return { clientId: connected.client.clientId, cursor: connected.eventCursor }
      })
      interrupted = true
    }
  }

  const resumedReceipt = owner.readVerifiedReceipt()!
  assert.ok(interrupted, `${scenario.name} must restore from a mid-race checkpoint`)
  assert.deepEqual(resumedReceipt, baseline, `${scenario.name} checkpoint continuation must equal uninterrupted physical output`)
  assert.equal(resumedReceipt.classification.length, 20)
  assert.equal(new Set(resumedReceipt.classification.map(row => row.riderId)).size, 20)
  const tactical = owner.readTacticalHistory().records as readonly any[]
  assert.equal(tactical.length, 1)
  assert.equal(tactical[0].outcome.status, 'applied')
  assert.ok(tactical[0].outcome.effects.length > 0)

  const memory = process.memoryUsage()
  console.log(JSON.stringify({
    scenario: scenario.name, distanceKm: scenario.distanceKm, starters: 20, finishers: resumedReceipt.classification.length,
    ticks: resumedReceipt.ticks.length, splits: resumedReceipt.ticks.reduce((n, tick) => n + tick.separations.length, 0),
    contacts: resumedReceipt.ticks.reduce((n, tick) => n + tick.contacts.length, 0),
    incidents: resumedReceipt.incidentEvents?.length ?? 0, receiptBytes: Buffer.byteLength(JSON.stringify(resumedReceipt)),
    generationMs: Number(generationMs.toFixed(1)), auditAndMandatoryReplayMs: Number(auditAndMandatoryReplayMs.toFixed(1)),
    checkpointRestoreMs: Number(restoreMs.toFixed(1)), checkpointBytes, authoritativeTicksMs: Number(serverTickMs.toFixed(1)),
    tickP50Ms: Number(median(tickDurations).toFixed(3)), syncPollP50Ms: Number(median(syncDurations).toFixed(3)),
    syncTotalMs: Number(syncMs.toFixed(1)), twoClientSyncBytes: syncBytes,
    sampledPeakRssMiB: Number((sampledPeakRss / 1048576).toFixed(1)),
    sampledPeakHeapUsedMiB: Number((sampledPeakHeap / 1048576).toFixed(1)),
    rssAtEndMiB: Number((memory.rss / 1048576).toFixed(1)), heapUsedAtEndMiB: Number((memory.heapUsed / 1048576).toFixed(1)),
    auditSimulationInvocations: afterAudit.physicalSimulationInvocations - afterGeneration.physicalSimulationInvocations,
    auditFullScaleInvocations: afterAudit.fullScaleRunnerInvocations - afterGeneration.fullScaleRunnerInvocations,
    batch16GenerationMs: Number(batchedGenerationMs.toFixed(1)), tickBatchEquivalence: [1, 16],
    totalOwnerRunMs: Number((performance.now() - firstStartedAt).toFixed(1)),
  }))
}

console.log('PASS full-distance flat, mountain and mixed playable races; independent audit, mandatory replay, tactical execution, checkpoint recovery and multiplayer projections verified.')
