import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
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

test('checkpoint history keeps only the two latest committed recovery versions', () => {
  const { dir, path } = fixture()
  try {
    const store=createPlayableSandboxStore(path)
    store.createManager({managerId:id(1),username:'manager-a',password:'Local-Playtest-A-2026!',teamId:id(11),displayName:'Manager A'})
    store.saveCampaign({raceId:id(21),stageId:id(22),runId:id(23),status:'prepared',schedule:{stage:1},preparation:{}})
    const worker=store.claimWorker(id(21),'worker-1',1000,60_000)
    for(let version=1;version<=5;version++)store.persistTransition({worker,expectedVersion:version-1,
      snapshot:{raceId:id(21),stateVersion:version,status:'running'},checkpoint:{version,timeline:Array(version).fill(version)},
      now:1000+version,status:'running'})
    const retained=store.db.prepare('SELECT state_version,checkpoint_sha256 FROM checkpoints WHERE race_id=? ORDER BY state_version').all(id(21))
    assert.deepEqual(retained.map(row=>row.state_version),[4,5])
    const current=store.campaign(id(21))
    assert.deepEqual(current.checkpoint,{version:5,timeline:[5,5,5,5,5]})
    assert.equal(current.checkpointSha256,retained.at(-1).checkpoint_sha256)
    store.close()
  } finally { rmSync(dir,{recursive:true,force:true}) }
})

test('a long in-flight transition may commit after lease expiry only while its fence and state version remain current', () => {
  const { dir, path } = fixture()
  try {
    const store=createPlayableSandboxStore(path)
    store.createManager({managerId:id(1),username:'manager-a',password:'Local-Playtest-A-2026!',teamId:id(11),displayName:'Manager A'})
    store.saveCampaign({raceId:id(21),stageId:id(22),runId:id(23),status:'prepared',schedule:{stage:1},preparation:{}})
    const first=store.claimWorker(id(21),'worker-1',1000,100)
    store.persistTransition({worker:first,expectedVersion:0,snapshot:{raceId:id(21),stateVersion:1,status:'running'},
      checkpoint:{tick:1},now:1200,workerLeaseMs:100,status:'running'})
    assert.equal(store.campaign(id(21)).stateVersion,1)
    const successor=store.claimWorker(id(21),'worker-2',1301,100)
    assert.equal(successor.epoch,first.epoch+1)
    assert.throws(()=>store.persistTransition({worker:first,expectedVersion:1,
      snapshot:{raceId:id(21),stateVersion:2,status:'running'},checkpoint:{tick:2},now:1302,workerLeaseMs:100,status:'running'}),
    /Stale local worker or fencing token/)
    assert.equal(store.campaign(id(21)).stateVersion,1,'fenced old worker cannot overwrite the successor state')
    store.close()
  } finally { rmSync(dir,{recursive:true,force:true}) }
})

test('playable archive checkpoints retain complete tick evidence once in the ordered journal', () => {
  const { dir, path } = fixture()
  try {
    const store=createPlayableSandboxStore(path)
    store.createManager({managerId:id(1),username:'manager-a',password:'Local-Playtest-A-2026!',teamId:id(11),displayName:'Manager A'})
    store.saveCampaign({raceId:id(21),stageId:id(22),runId:id(23),status:'prepared',schedule:{stage:1},preparation:{}})
    const worker=store.claimWorker(id(21),'worker-1',1000,60_000)
    let finalCheckpointBytes=0
    for(let version=1;version<=40;version++){
      const tick={raceSecond:(version-1)*30,elapsedSeconds:30,groups:[],separations:[],contacts:[]}
      const checkpoint={storageVersion:'043BL6_tick_archive_checkpoint_v1',tickCount:version,
        checkpoint:{checkpointVersion:'043BL3B_bk6_tick_checkpoint_v1',runtime:{ticks:[]}}}
      finalCheckpointBytes=Buffer.byteLength(JSON.stringify(checkpoint))
      store.persistTransition({worker,expectedVersion:version-1,
        snapshot:{raceId:id(21),stateVersion:version,status:'running',simulationTick:version,state:{latestTick:tick}},
        checkpoint,now:1000+version,status:'running'})
    }
    const campaign=store.campaign(id(21))
    assert.equal(campaign.checkpoint.storageVersion,'043BL6_tick_archive_checkpoint_v1')
    assert.equal(campaign.checkpoint.tickCount,40)
    assert.deepEqual(campaign.checkpoint.checkpoint.runtime.ticks,[])
    assert.equal(store.persistenceDiagnostics().lastCheckpointBytes,finalCheckpointBytes,
      'the exact durable JSON size is exposed from the serialization already required for persistence')
    assert.equal(store.tickEvidence(id(21)).length,40)
    assert.deepEqual(store.db.prepare('SELECT state_version FROM checkpoints WHERE race_id=? ORDER BY state_version').all(id(21)).map(row=>row.state_version),[40])
    store.close()
  } finally { rmSync(dir,{recursive:true,force:true}) }
})

test('playable store v3 to v6 verification-job migration preserves existing race state and extends result statuses', () => {
  const { dir, path } = fixture()
  let store
  try {
    store=createPlayableSandboxStore(path)
    store.createManager({managerId:id(1),username:'manager-a',password:'Local-Playtest-A-2026!',teamId:id(11),displayName:'Manager A'})
    store.saveCampaign({raceId:id(21),stageId:id(22),runId:id(23),status:'prepared',schedule:{stage:1},preparation:{selections:{keep:[id(31)]}}})
    store.db.exec(`ALTER TABLE stage_results RENAME TO stage_results_new;
      CREATE TABLE stage_results (race_id TEXT NOT NULL REFERENCES campaign(race_id),stage_id TEXT NOT NULL,rider_id TEXT NOT NULL,team_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('finished','dnf','dns','otl')),rank INTEGER,elapsed_seconds INTEGER,penalty_seconds INTEGER NOT NULL,
        PRIMARY KEY(race_id,stage_id,rider_id),UNIQUE(race_id,stage_id,rank));
      INSERT INTO stage_results SELECT race_id,stage_id,rider_id,team_id,status,rank,elapsed_seconds,penalty_seconds FROM stage_results_new;
      DROP TABLE stage_results_new;`)
    store.db.prepare('INSERT INTO stage_results VALUES(?,?,?,?,?,?,?,?)').run(id(21),id(22),id(31),id(11),'finished',1,100,0)
    store.db.prepare("UPDATE project_identity SET schema_version='uranius_local_playable_v3' WHERE singleton=1").run()
    store.close();store=createPlayableSandboxStore(path)
    assert.equal(store.db.prepare('SELECT schema_version FROM project_identity WHERE singleton=1').get().schema_version,'uranius_local_playable_v6')
    assert.deepEqual(store.campaign(id(21)).preparation,{selections:{keep:[id(31)]}})
    assert.equal(store.managers().length,1)
    assert.equal(store.db.prepare('SELECT status FROM stage_results WHERE race_id=?').get(id(21)).status,'finished')
    store.db.prepare('INSERT INTO stage_results VALUES(?,?,?,?,?,?,?,?)').run(id(21),id(22),id(32),id(11),'abandoned',null,null,0)
    store.db.exec('ALTER TABLE verification_jobs DROP COLUMN failure_class')
    const oldReceipt='{}',oldReceiptHash=createHash('sha256').update(oldReceipt,'utf8').digest('hex')
    store.db.prepare(`INSERT INTO verification_jobs(race_id,job_id,status,candidate_receipt_json,candidate_receipt_sha256,
      expected_receipt_hash,evidence_sha256,attempts,phase,error_code,updated_at) VALUES(?,?,'failed',?,?,?,?,1,'failed','independent_audit_rejected',1000)`)
      .run(id(21),'legacy-v5-job',oldReceipt,oldReceiptHash,'1234567890abcdef','a'.repeat(64))
    store.db.prepare("UPDATE project_identity SET schema_version='uranius_local_playable_v5' WHERE singleton=1").run()
    store.close();store=createPlayableSandboxStore(path)
    assert.equal(store.db.prepare('SELECT schema_version FROM project_identity WHERE singleton=1').get().schema_version,'uranius_local_playable_v6')
    assert.equal(store.verificationJob(id(21)).failureClass,'evidence_rejected',
      'unclassified legacy failures migrate conservatively and cannot become retryable')
  } finally { store?.close();rmSync(dir,{recursive:true,force:true,maxRetries:6,retryDelay:100}) }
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

test('tour carryover admits only prior-stage finishers and supports verified singleton continuation', () => {
  const { dir, path } = fixture()
  let store
  try {
    store = createPlayableSandboxStore(path)
    const teamA=id(11),teamB=id(12),tourId=id(40),race1=id(41),race2=id(42),stage1=id(43),stage2=id(44)
    store.createManagers([
      { managerId:id(1),username:'manager-a',password:'Local-Playtest-A-2026!',teamId:teamA,displayName:'Manager A' },
      { managerId:id(2),username:'manager-b',password:'Local-Playtest-B-2026!',teamId:teamB,displayName:'Manager B' },
    ])
    const ridersA=[id(51),id(52),id(53)],ridersB=[id(61),id(62),id(63)]
    const preparation={teamRiders:{[teamA]:ridersA,[teamB]:ridersB},selections:{[teamA]:ridersA,[teamB]:ridersB}}
    store.saveCampaign({raceId:race1,stageId:stage1,runId:id(45),status:'scheduled',schedule:{tourId,stageNumber:1,totalStages:3,stageId:stage1,date:'2026-12-14',teamIds:[teamA,teamB]},preparation})
    store.saveCampaign({raceId:race2,stageId:stage2,runId:id(46),status:'scheduled',schedule:{tourId,stageNumber:2,totalStages:3,stageId:stage2,date:'2026-12-15',teamIds:[teamA,teamB]},preparation})
    store.db.prepare("UPDATE campaign SET status='completed' WHERE race_id=?").run(race1)
    let rank=0
    for(const [teamId,riders] of [[teamA,ridersA],[teamB,ridersB]])for(const [index,riderId] of riders.entries()){
      const status=index<2?'finished':'dnf',stageRank=status==='finished'?++rank:null
      store.db.prepare('INSERT INTO stage_results(race_id,stage_id,rider_id,team_id,status,rank,elapsed_seconds,penalty_seconds) VALUES(?,?,?,?,?,?,?,0)')
        .run(race1,stage1,riderId,teamId,status,stageRank,status==='finished'?100+rank:null)
    }
    const carryoverBody={version:'uranius_playable_tour_condition_v1',provenance:'synthetic_review_fixture',tourId,
      sourceRaceId:race1,sourceStageId:stage1,targetStageId:stage2,sourceStageNumber:1,sourceReceiptSha256:'a'.repeat(64),
      sourceEvidenceSha256:'b'.repeat(64),sourceDate:'2026-12-14',targetDate:'2026-12-15',energyPerRecoveryPoint:.45,
      rows:[],authority:{official:false,production:false,hosted:false}}
    const carryover={...carryoverBody,sha256:createHash('sha256').update(JSON.stringify(carryoverBody),'utf8').digest('hex')}
    const sourcePreparation=store.campaign(race1).preparation
    sourcePreparation.conditionCarryover=carryover
    const resourceBody={version:'uranius_playable_tour_resources_v1',provenance:'synthetic_review_fixture',tourId,
      sourceRaceId:race1,sourceStageId:stage1,targetStageId:stage2,sourceStageNumber:1,
      rows:[...ridersA,...ridersB].map((riderId,index)=>({riderId,status:index%3===2?'dnf':'finished',eligibleNextStage:index%3!==2,
        energyGelUnitsAfter:4,equipmentConditionAfter:{frame:99.986, wheelset:99.986, tires:99.986, groupset:99.986, helmet:99.986, shoes:99.986}}))}
    sourcePreparation.resourceCarryover={...resourceBody,
      sha256:createHash('sha256').update(JSON.stringify(resourceBody),'utf8').digest('hex')}
    store.db.prepare('UPDATE campaign SET preparation_json=? WHERE race_id=?').run(JSON.stringify(sourcePreparation),race1)
    const advanced=store.copyTourPreparation(race1,race2)
    assert.deepEqual(advanced.preparation.teamRiders[teamA],ridersA.slice(0,2))
    assert.deepEqual(advanced.preparation.selections[teamB],ridersB.slice(0,2))
    assert.equal(advanced.status,'prepared')
    const race3=id(47),stage3=id(48)
    store.saveCampaign({raceId:race3,stageId:stage3,runId:id(49),status:'scheduled',schedule:{tourId,stageNumber:3,totalStages:3,stageId:stage3,date:'2026-12-16',teamIds:[teamA,teamB]},preparation:advanced.preparation})
    store.db.prepare("UPDATE campaign SET status='completed' WHERE race_id=?").run(race2)
    let remainingRank=0
    for(const [teamId,riders] of [[teamA,ridersA.slice(0,2)],[teamB,ridersB.slice(0,2)]])for(const [index,riderId] of riders.entries()){
      const status=index===0?'finished':'dnf',stageRank=status==='finished'?++remainingRank:null
      store.db.prepare('INSERT INTO stage_results(race_id,stage_id,rider_id,team_id,status,rank,elapsed_seconds,penalty_seconds) VALUES(?,?,?,?,?,?,?,0)')
        .run(race2,stage2,riderId,teamId,status,stageRank,status==='finished'?200+remainingRank:null)
    }
    const stageTwoBody={...carryoverBody,sourceRaceId:race2,sourceStageId:stage2,targetStageId:stage3,sourceStageNumber:2,
      sourceDate:'2026-12-15',targetDate:'2026-12-16'}
    const stageTwoCarryover={...stageTwoBody,sha256:createHash('sha256').update(JSON.stringify(stageTwoBody),'utf8').digest('hex')}
    const stageTwoPreparation=store.campaign(race2).preparation
    stageTwoPreparation.conditionCarryover=stageTwoCarryover
    const stageTwoResources={...resourceBody,sourceRaceId:race2,sourceStageId:stage2,targetStageId:stage3,sourceStageNumber:2,
      rows:resourceBody.rows.filter(row=>row.eligibleNextStage).map(row=>({...row,energyGelUnitsAfter:3}))}
    stageTwoPreparation.resourceCarryover={...stageTwoResources,
      sha256:createHash('sha256').update(JSON.stringify(stageTwoResources),'utf8').digest('hex')}
    store.db.prepare('UPDATE campaign SET preparation_json=? WHERE race_id=?').run(JSON.stringify(stageTwoPreparation),race2)
    const singleton=store.copyTourPreparation(race2,race3)
    assert.equal(singleton.status,'prepared','one audited finisher per team is a valid BK6 continuation field')
    assert.equal(singleton.preparation.teamRiders[teamA].length,1,'nonfinishers remain permanently excluded')
    assert.deepEqual(singleton.preparation.selections[teamA],ridersA.slice(0,1))
    assert.equal(store.updatePreparation(id(1),teamA,singleton.preparation.teamRiders[teamA],race3).prepared,true)
  } finally { store?.close(); rmSync(dir,{recursive:true,force:true,maxRetries:6,retryDelay:100}) }
})
