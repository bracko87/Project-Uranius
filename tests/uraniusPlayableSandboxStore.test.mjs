import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPlayableSandboxStore } from '../scripts/uranius-playable-sandbox-store.mjs'

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const fixture = () => {
  const dir = mkdtempSync(join(tmpdir(), 'uranius-local-store-'))
  const path = join(dir, '.uranius-local', 'sandbox.sqlite')
  return { dir, path }
}

test('local database is positively pinned and manager credentials are one-way hashed', () => {
  const { dir, path } = fixture()
  try {
    assert.throws(() => createPlayableSandboxStore(join(dir, 'wrong.sqlite')), /fixed .uranius-local/)
    const store = createPlayableSandboxStore(path)
    const accounts = [
      { managerId: id(1), username: 'manager-a', password: 'Local-Playtest-A-2026!', teamId: id(11), displayName: 'Manager A' },
      { managerId: id(2), username: 'manager-b', password: 'Local-Playtest-B-2026!', teamId: id(12), displayName: 'Manager B' },
    ]
    store.db.prepare('INSERT INTO account_balances(account_id,credits,ranking_points) VALUES(?,10000,0)').run(id(12))
    assert.throws(() => store.createManagers(accounts), /UNIQUE constraint failed/)
    assert.deepEqual(store.managers(), [], 'failed two-manager bootstrap rolls back both accounts')
    assert.equal(store.managerBalance(id(11)), null, 'failed bootstrap rolls back first-team credits')
    store.db.prepare('DELETE FROM account_balances WHERE account_id=?').run(id(12))
    store.createManagers(accounts)
    assert.equal(store.managers().length, 2)
    assert.equal(store.verifyPassword('manager-a', 'wrong-password'), null)
    assert.deepEqual(store.verifyPassword('manager-b', 'Local-Playtest-B-2026!'), {
      managerId: id(2), username: 'manager-b', teamId: id(12), displayName: 'Manager B',
    })
    const raw = store.db.prepare('SELECT password_salt,password_hash FROM managers WHERE username=?').get('manager-a')
    assert.notEqual(raw.password_hash, 'Local-Playtest-A-2026!')
    assert.equal(store.db.prepare('SELECT project_id FROM project_identity').get().project_id, 'uranius-local-sandbox')
    store.close()
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('lease fencing, state CAS, checkpoint integrity and command idempotency survive a new DB connection', () => {
  const { dir, path } = fixture()
  try {
    let store = createPlayableSandboxStore(path)
    store.createManager({ managerId: id(1), username: 'manager-a', password: 'Local-Playtest-A-2026!', teamId: id(11), displayName: 'Manager A' })
    store.saveCampaign({ raceId: id(21), stageId: id(22), runId: id(23), status: 'prepared', schedule: { stage: 1 }, preparation: {} })
    const worker = store.claimWorker(id(21), 'worker-1', 1000, 60_000)
    const ack = { commandId: 'cmd-1', status: 'queued' }
    const request = { commandId: 'cmd-1', raceId: id(21), managerId: id(1), teamId: id(11), riderId: id(31), kind: 'effort', payload: { level: 'increased' }, tick: 0, acknowledgement: ack }
    assert.equal(store.insertCommand(request).duplicate, false)
    assert.equal(store.insertCommand(request).duplicate, true)
    assert.throws(() => store.insertCommand({ ...request, kind: 'attack', payload: {} }), /idempotency key conflict/)
    const checkpoint = { version: 1, tick: 1, pending: ['cmd-1'] }
    const snapshot = { raceId: id(21), stateVersion: 1, status: 'running' }
    store.persistTransition({ worker, expectedVersion: 0, snapshot, checkpoint, events: [{ sequence: 1, stateVersion: 1, kind: 'race_state', payload: { tick: 1 } }], now: 1100, status: 'running' })
    assert.throws(() => store.persistTransition({ worker, expectedVersion: 0, snapshot: { ...snapshot, stateVersion: 2 }, now: 1200, status: 'running' }), /Stale state version/)
    store.close()
    store = createPlayableSandboxStore(path)
    const restored = store.campaign()
    assert.equal(restored.checkpointSha256.length, 64)
    assert.deepEqual(restored.checkpoint, checkpoint)
    assert.equal(store.pendingCommands(id(21)).length, 1)
    assert.equal(store.readEvents(id(21), 0).length, 1)
    assert.throws(() => store.assertWorker({ ...worker, epoch: worker.epoch - 1 }, 1300), /Stale local worker/)
    store.close()
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('result finalization is receipt-bound, atomic, balanced and exactly once', () => {
  const { dir, path } = fixture()
  let store
  try {
    store = createPlayableSandboxStore(path)
    store.createManager({ managerId: id(1), username: 'manager-a', password: 'Local-Playtest-A-2026!', teamId: id(11), displayName: 'Manager A' })
    store.saveCampaign({ raceId: id(21), stageId: id(22), runId: id(23), status: 'prepared', schedule: { stage: 1 }, preparation: {} })
    const worker = store.claimWorker(id(21), 'worker-1', 1000)
    const receipt = { raceId: id(21), classification: [{ riderId: id(31), rank: 1 }] }
    const snapshot = { raceId: id(21), stateVersion: 1, status: 'completed' }
    store.persistTransition({ worker, expectedVersion: 0, snapshot, receipt, now: 1100, status: 'completed' })
    const receiptSha256 = store.campaign().receiptSha256
    const base = { raceId: id(21), receiptSha256, result: { classification: 'verified' }, policyVersion: 'synthetic_local_playtest_v1',
      classifications: [{ classification: 'general', rank: 1, participantId: id(31), teamId: id(11), seconds: 100, points: 25 }],
      rankings: [{ sourceKey: 'finish:1', managerId: id(1), teamId: id(11), points: 25 }],
      transactions: [{ sourceKey: 'payout:1', accountId: id(11), grossCredits: 100, taxCredits: 0, netCredits: 100,
        entries: [{ account: 'sandbox_treasury', amount: -100 }, { account: `team:${id(11)}`, amount: 100 }] }],
      notifications: [{ managerId: id(1), kind: 'race_complete', payload: { raceId: id(21) } }], now: 1200 }
    assert.equal(store.finalizeRace(base).status, 'finalized')
    assert.equal(store.finalizeRace(base).status, 'already_finalized')
    assert.throws(() => store.finalizeRace({ ...base, receiptSha256: 'b'.repeat(64) }), /persisted completed race receipt/)
    assert.equal(store.resultSummary(id(21)).classifications.length, 1)
    assert.equal(store.resultSummary(id(21)).ledger.reduce((sum, row) => sum + row.amount, 0), 0)
    const before = store.resultSummary(id(21))
    assert.throws(() => store.finalizeRace({ ...base, raceId: id(22), receiptSha256, transactions: [{ ...base.transactions[0], entries: [{ account: 'x', amount: 4 }] }] }))
    assert.deepEqual(store.resultSummary(id(21)), before)
  } finally { store?.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 }) }
})
