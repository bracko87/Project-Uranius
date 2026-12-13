import assert from 'node:assert/strict'
import { request as httpRequest } from 'node:http'
import { auditCombinedFullScaleReceipt } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { applyBL4Event, createBL4Replica } from '../src/race-engine/integration/bl4Replica'
import { startBL4LocalReviewServer } from '../scripts/uraniusBL4LocalRaceServer'

const read = async <T>(response: Response): Promise<T> => response.json() as Promise<T>
const expectOk = (response: Response) => assert.equal(response.status, 200)

async function main() {
  const runtime = await startBL4LocalReviewServer(0)
  try {
    const address = runtime.server.address()
    assert.ok(address && typeof address === 'object')
    const origin = `http://127.0.0.1:${address.port}`
    const page = await fetch(origin)
    expectOk(page)
    assert.match(await page.text(), /Offline authoritative race preview/)
    const externalHostStatus = await new Promise<number>((resolve, reject) => {
      const request = httpRequest({ hostname: '127.0.0.1', port: address.port, path: '/api/initial?manager=0',
        headers: { Host: `untrusted.invalid:${address.port}` } }, (response) => {
        response.resume(); response.on('end', () => resolve(response.statusCode ?? 0))
      })
      request.on('error', reject); request.end()
    })
    assert.equal(externalHostStatus, 403, 'Host-header requests outside the explicit loopback names are rejected')
    const externalOrigin = await fetch(`${origin}/api/initial?manager=0`, { headers: { origin: 'https://untrusted.invalid' } })
    assert.equal(externalOrigin.status, 403, 'cross-origin browser requests are rejected')

    const invalidManager = await fetch(`${origin}/api/initial?manager=2`)
    assert.equal(invalidManager.status, 400)
    const initialAResponse = await fetch(`${origin}/api/initial?manager=0`)
    const initialBResponse = await fetch(`${origin}/api/initial?manager=1`)
    expectOk(initialAResponse); expectOk(initialBResponse)
    const initialA = await read<any>(initialAResponse), initialB = await read<any>(initialBResponse)
    assert.deepEqual(initialA.snapshot, initialB.snapshot, 'both local managers see the same owner state')
    assert.equal(initialA.controlledTeamId, runtime.evidence.stage.teams[0].teamId)
    assert.equal(initialA.snapshot.authority.hosted, false)
    assert.equal(initialA.snapshot.authority.official, false)

    const request = (manager: number, riderId: string, commandId: string) => fetch(`${origin}/api/command`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ manager, commandId, riderId, kind: 'effort', payload: { level: 'increased' } }),
    })
    const valid = await request(0, runtime.evidence.stage.riders[0].riderId, 'http-effort-0')
    expectOk(valid)
    const validResult = await read<any>(valid)
    assert.equal(validResult.accepted, true)
    const duplicate = await request(0, runtime.evidence.stage.riders[0].riderId, 'http-effort-0')
    expectOk(duplicate)
    assert.deepEqual(await read<any>(duplicate), validResult, 'repeated HTTP command is idempotent')
    const foreign = await request(0, runtime.evidence.stage.riders[1].riderId, 'http-effort-foreign')
    expectOk(foreign)
    assert.equal((await read<any>(foreign)).accepted, false, 'manager cannot command the other synthetic team')
    const unsupported = await fetch(`${origin}/api/command`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ manager: 0, commandId: 'impossible', riderId: runtime.evidence.stage.riders[0].riderId,
        kind: 'attack', payload: { freeSpeedBonus: 100 } }) })
    assert.equal(unsupported.status, 400, 'local API admits only the explicit effort preview contract')

    const replicaA = createBL4Replica(initialA.snapshot, initialA.cursor)
    let updatedA = replicaA
    const replicaB = createBL4Replica(initialB.snapshot, initialB.cursor)
    for (let tick = 0; tick < 32 && runtime.readSnapshot().status !== 'completed'; tick += 1) {
      const step = await fetch(`${origin}/api/tick`, { method: 'POST' })
      expectOk(step)
      const pollA = await read<any>(await fetch(`${origin}/api/poll?manager=0&afterSequence=${updatedA.cursor}`))
      assert.equal(pollA.requiresSnapshot, false)
      for (const event of pollA.events) updatedA = applyBL4Event(updatedA, event)
      if (pollA.events.length > 0) {
        assert.equal(applyBL4Event(updatedA, pollA.events[pollA.events.length - 1]), updatedA,
          'duplicate event replay is idempotent')
      }
      if (tick === 0 && pollA.events.length > 1) {
        const outOfOrder = applyBL4Event(replicaA, pollA.events[1])
        assert.equal(outOfOrder.needsSnapshot, true, 'out-of-order event requests a current snapshot')
      }
    }
    assert.equal(runtime.readSnapshot().status, 'completed')
    const finalSnapshotA = await read<any>(await fetch(`${origin}/api/initial?manager=0`))
    const finalSnapshotB = await read<any>(await fetch(`${origin}/api/initial?manager=1`))
    assert.deepEqual(finalSnapshotA.snapshot, finalSnapshotB.snapshot)
    assert.deepEqual(updatedA.snapshot, finalSnapshotA.snapshot, 'delta replica converges with verified owner state')
    const receipt = runtime.readVerifiedReceipt()
    assert.ok(receipt)
    assert.equal(auditCombinedFullScaleReceipt(runtime.evidence, receipt!), true,
      'race completion retains the ordinary independent BK6 audit and mandatory replay')
    assert.equal(receipt!.classification.length, 2)
    assert.equal(receipt!.tacticalCommands?.records.length, 1)
    console.log(`PASS BL4 local HTTP integration: ${receipt!.ticks.length} ticks; `+
      `two manager views converged; commands authenticated synthetically; completion audit/replay passed`)
  } finally {
    await runtime.close()
  }
}

void main().catch((error) => { console.error(error); process.exitCode = 1 })
