import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const PLAYABLE_STORE_VERSION = 'uranius_local_playable_v6'
const PREVIOUS_PLAYABLE_STORE_VERSIONS = ['uranius_local_playable_v1','uranius_local_playable_v2','uranius_local_playable_v3','uranius_local_playable_v4','uranius_local_playable_v5']
export const LOCAL_PROJECT_ID = 'uranius-local-sandbox'
const digest = value => createHash('sha256').update(value, 'utf8').digest('hex')
const json = value => JSON.stringify(value)
const clone = value => value == null ? null : JSON.parse(value)
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)

function safeLocalPath(path) {
  const absolute = resolve(path)
  const marker = `${sep}.uranius-local${sep}`
  if (!absolute.includes(marker) || !absolute.endsWith(`${sep}sandbox.sqlite`)) {
    throw new Error('Playable persistence must use the fixed .uranius-local/sandbox.sqlite path')
  }
  return absolute
}

export function createPlayableSandboxStore(path) {
  const databasePath = safeLocalPath(path)
  mkdirSync(dirname(databasePath), { recursive: true })
  const db = new DatabaseSync(databasePath)
  const persistenceMetrics = { transitions: 0, snapshotSerializationMs: 0, snapshotBytes: 0, checkpointSerializationMs: 0,
    checkpointHashMs: 0, checkpointBytes: 0, lastCheckpointBytes: 0, receiptSerializationMs: 0, receiptHashMs:0, receiptBytes: 0, eventSerializationMs: 0,
    eventBytes: 0, sqliteTransactionMs: 0, campaignReads: 0, campaignReadMs: 0, campaignJsonBytesCloned: 0,
    tourReads: 0, tourReadMs: 0, tourJsonBytesCloned: 0 }
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
  db.exec(`
    CREATE TABLE IF NOT EXISTS project_identity (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), project_id TEXT NOT NULL, schema_version TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS managers (
      manager_id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, team_id TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_sha256 TEXT PRIMARY KEY, manager_id TEXT NOT NULL REFERENCES managers(manager_id),
      expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS campaign (
      race_id TEXT PRIMARY KEY, stage_id TEXT NOT NULL UNIQUE, run_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('scheduled','prepared','running','interrupted','completed')),
      schedule_json TEXT NOT NULL, preparation_json TEXT NOT NULL DEFAULT '{}', evidence_json TEXT,
      evidence_sha256 TEXT, state_version INTEGER NOT NULL DEFAULT 0, snapshot_json TEXT,
      checkpoint_json TEXT, checkpoint_sha256 TEXT, receipt_json TEXT, receipt_sha256 TEXT,
      classification_json TEXT, finalization_json TEXT, worker_id TEXT, worker_epoch INTEGER NOT NULL DEFAULT 0,
      worker_lease_until INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS commands (
      command_id TEXT PRIMARY KEY, race_id TEXT NOT NULL REFERENCES campaign(race_id), manager_id TEXT NOT NULL REFERENCES managers(manager_id),
      team_id TEXT NOT NULL, rider_id TEXT NOT NULL, kind TEXT NOT NULL, payload_json TEXT NOT NULL,
      request_sha256 TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('queued','applied','rejected')),
      acknowledgement_json TEXT NOT NULL, submitted_tick INTEGER NOT NULL, applied_tick INTEGER
    );
    CREATE TABLE IF NOT EXISTS race_events (
      race_id TEXT NOT NULL REFERENCES campaign(race_id), sequence INTEGER NOT NULL, state_version INTEGER NOT NULL,
      kind TEXT NOT NULL, payload_json TEXT NOT NULL, event_sha256 TEXT NOT NULL,
      PRIMARY KEY(race_id,sequence)
    );
    CREATE TABLE IF NOT EXISTS rider_withdrawal_requests (
      race_id TEXT NOT NULL REFERENCES campaign(race_id), event_id TEXT NOT NULL, manager_id TEXT NOT NULL REFERENCES managers(manager_id),
      team_id TEXT NOT NULL, rider_id TEXT NOT NULL, reason TEXT NOT NULL CHECK(reason IN ('voluntary','medical','mechanical')),
      request_sha256 TEXT NOT NULL, application_tick INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','applied')),
      applied_tick INTEGER, PRIMARY KEY(race_id,event_id), UNIQUE(race_id,rider_id,application_tick)
    );
    CREATE TABLE IF NOT EXISTS checkpoints (
      race_id TEXT NOT NULL REFERENCES campaign(race_id), state_version INTEGER NOT NULL,
      checkpoint_sha256 TEXT NOT NULL, checkpoint_json TEXT NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY(race_id,state_version)
    );
    CREATE TABLE IF NOT EXISTS race_tick_evidence (
      race_id TEXT NOT NULL REFERENCES campaign(race_id), simulation_tick INTEGER NOT NULL,
      tick_sha256 TEXT NOT NULL, tick_json TEXT NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY(race_id,simulation_tick)
    );
    CREATE TABLE IF NOT EXISTS ai_decision_trace (
      race_id TEXT NOT NULL REFERENCES campaign(race_id), simulation_tick INTEGER NOT NULL, team_id TEXT NOT NULL,
      trace_json TEXT NOT NULL, trace_sha256 TEXT NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY(race_id,simulation_tick,team_id)
    );
    CREATE TABLE IF NOT EXISTS verification_jobs (
      race_id TEXT PRIMARY KEY REFERENCES campaign(race_id), job_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('queued','running','verified','failed')),
      candidate_receipt_json TEXT NOT NULL, candidate_receipt_sha256 TEXT NOT NULL,
      expected_receipt_hash TEXT NOT NULL, evidence_sha256 TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0, phase TEXT NOT NULL, error_code TEXT,
      failure_class TEXT CHECK(failure_class IS NULL OR failure_class IN ('technical_retryable','evidence_rejected')),
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS commands_race_tick_idx ON commands(race_id,submitted_tick);
    CREATE TABLE IF NOT EXISTS result_finalizations (
      race_id TEXT PRIMARY KEY REFERENCES campaign(race_id), receipt_sha256 TEXT NOT NULL,
      result_json TEXT NOT NULL, policy_version TEXT NOT NULL, finalized_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS classifications (
      race_id TEXT NOT NULL REFERENCES campaign(race_id), classification TEXT NOT NULL,
      rank INTEGER NOT NULL, participant_id TEXT NOT NULL, team_id TEXT NOT NULL, seconds INTEGER,
      points INTEGER, PRIMARY KEY(race_id,classification,rank), UNIQUE(race_id,classification,participant_id)
    );
    CREATE TABLE IF NOT EXISTS stage_results (
      race_id TEXT NOT NULL REFERENCES campaign(race_id), stage_id TEXT NOT NULL, rider_id TEXT NOT NULL, team_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('finished','dnf','dns','otl','abandoned')), rank INTEGER, elapsed_seconds INTEGER, penalty_seconds INTEGER NOT NULL,
      PRIMARY KEY(race_id,stage_id,rider_id), UNIQUE(race_id,stage_id,rank)
    );
    CREATE TABLE IF NOT EXISTS ranking_awards (
      source_key TEXT PRIMARY KEY, race_id TEXT NOT NULL REFERENCES campaign(race_id),
      manager_id TEXT NOT NULL REFERENCES managers(manager_id), team_id TEXT NOT NULL,
      points INTEGER NOT NULL CHECK(points>0)
    );
    CREATE TABLE IF NOT EXISTS finance_transactions (
      transaction_id TEXT PRIMARY KEY, race_id TEXT NOT NULL REFERENCES campaign(race_id),
      source_key TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL, gross_credits INTEGER NOT NULL CHECK(gross_credits>0),
      tax_credits INTEGER NOT NULL CHECK(tax_credits>=0), net_credits INTEGER NOT NULL CHECK(net_credits>=0),
      policy_version TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ledger_entries (
      transaction_id TEXT NOT NULL REFERENCES finance_transactions(transaction_id), account TEXT NOT NULL,
      amount INTEGER NOT NULL, PRIMARY KEY(transaction_id,account)
    );
    CREATE TABLE IF NOT EXISTS notifications (
      notification_id TEXT PRIMARY KEY, race_id TEXT NOT NULL REFERENCES campaign(race_id),
      manager_id TEXT NOT NULL REFERENCES managers(manager_id), kind TEXT NOT NULL, payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL, UNIQUE(race_id,manager_id,kind)
    );
    CREATE TABLE IF NOT EXISTS account_balances (
      account_id TEXT PRIMARY KEY, credits INTEGER NOT NULL, ranking_points INTEGER NOT NULL DEFAULT 0
    );
  `)
  const prior = db.prepare('SELECT project_id,schema_version FROM project_identity WHERE singleton=1').get()
  if (!prior) db.prepare('INSERT INTO project_identity(singleton,project_id,schema_version) VALUES(1,?,?)').run(LOCAL_PROJECT_ID, PLAYABLE_STORE_VERSION)
  else if (prior.project_id !== LOCAL_PROJECT_ID || ![PLAYABLE_STORE_VERSION,...PREVIOUS_PLAYABLE_STORE_VERSIONS].includes(prior.schema_version)) {
    db.close(); throw new Error('Local database project identity or schema version mismatch; refusing to continue')
  }
  else if (prior.schema_version !== PLAYABLE_STORE_VERSION) {
    // Additive lifecycle migration. Retain every existing ledger row while
    // extending the stage-result status constraint for explicit abandonment.
    const stageSql=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='stage_results'").get()?.sql??''
    if(!stageSql.includes("'abandoned'")){
      db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE;')
      try{
        db.exec(`ALTER TABLE stage_results RENAME TO stage_results_before_abandonment;
          CREATE TABLE stage_results (
            race_id TEXT NOT NULL REFERENCES campaign(race_id), stage_id TEXT NOT NULL, rider_id TEXT NOT NULL, team_id TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('finished','dnf','dns','otl','abandoned')), rank INTEGER, elapsed_seconds INTEGER, penalty_seconds INTEGER NOT NULL,
            PRIMARY KEY(race_id,stage_id,rider_id), UNIQUE(race_id,stage_id,rank)
          );
          INSERT INTO stage_results SELECT race_id,stage_id,rider_id,team_id,status,rank,elapsed_seconds,penalty_seconds FROM stage_results_before_abandonment;
          DROP TABLE stage_results_before_abandonment; COMMIT; PRAGMA foreign_keys=ON;`)
      }catch(error){try{db.exec('ROLLBACK; PRAGMA foreign_keys=ON;')}catch{};db.close();throw error}
    }
    const verificationColumns=db.prepare('PRAGMA table_info(verification_jobs)').all().map(row=>row.name)
    if(!verificationColumns.includes('failure_class')){
      db.exec("ALTER TABLE verification_jobs ADD COLUMN failure_class TEXT CHECK(failure_class IS NULL OR failure_class IN ('technical_retryable','evidence_rejected'))")
      // Old failures were not classified. Treat them conservatively as evidence
      // failures so a schema upgrade never makes previously rejected evidence retryable.
      db.exec("UPDATE verification_jobs SET failure_class='evidence_rejected' WHERE status='failed'")
    }
    // Campaign, receipt, command and checkpoint rows are retained byte-for-byte.
    db.prepare('UPDATE project_identity SET schema_version=? WHERE singleton=1 AND project_id=? AND schema_version=?')
      .run(PLAYABLE_STORE_VERSION, LOCAL_PROJECT_ID, prior.schema_version)
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try { const result = fn(); db.exec('COMMIT'); return result }
    catch (error) { try { db.exec('ROLLBACK') } catch {} throw error }
  }

  function createManager({ managerId, username, password, teamId, displayName, now = Date.now() }) {
    createManagers([{ managerId, username, password, teamId, displayName }], now)
  }
  function createManagers(entries, now = Date.now()) {
    if (!Array.isArray(entries) || entries.length < 1 || entries.length > 2 || !Number.isSafeInteger(now))
      throw new Error('One or two synthetic local manager accounts are required')
    const prepared = entries.map(({ managerId, username, password, teamId, displayName }) => {
      if (![managerId, teamId].every(uuid) || !/^[a-z0-9-]{3,32}$/i.test(username) || typeof password !== 'string' || password.length < 12 ||
          typeof displayName !== 'string' || !displayName.trim()) throw new Error('Synthetic local manager identity or password is invalid')
      const salt = randomBytes(16), key = scryptSync(password, salt, 64)
      return { managerId, username, passwordSalt: salt.toString('hex'), passwordHash: key.toString('hex'), teamId, displayName }
    })
    if (new Set(prepared.map(row => row.managerId)).size !== prepared.length ||
        new Set(prepared.map(row => row.teamId)).size !== prepared.length ||
        new Set(prepared.map(row => row.username.toLowerCase())).size !== prepared.length)
      throw new Error('Synthetic managers must have distinct identities, teams and usernames')
    transaction(() => {
      for (const row of prepared) {
        db.prepare(`INSERT INTO managers(manager_id,username,password_salt,password_hash,team_id,display_name,created_at)
          VALUES(?,?,?,?,?,?,?)`).run(row.managerId,row.username,row.passwordSalt,row.passwordHash,row.teamId,row.displayName,new Date(now).toISOString())
        db.prepare('INSERT INTO account_balances(account_id,credits,ranking_points) VALUES(?,10000,0)').run(row.teamId)
      }
    })
  }

  function managerByUsername(username) {
    return db.prepare('SELECT manager_id,username,password_salt,password_hash,team_id,display_name FROM managers WHERE username=? COLLATE NOCASE').get(username) ?? null
  }
  function managerById(managerId) {
    const row = db.prepare('SELECT manager_id,username,team_id,display_name FROM managers WHERE manager_id=?').get(managerId)
    return row ? { managerId: row.manager_id, username: row.username, teamId: row.team_id, displayName: row.display_name } : null
  }
  function managers() {
    return db.prepare('SELECT manager_id,username,team_id,display_name FROM managers ORDER BY username').all()
      .map(row => ({ managerId: row.manager_id, username: row.username, teamId: row.team_id, displayName: row.display_name }))
  }
  function managerBalance(teamId) {
    const row = db.prepare('SELECT credits,ranking_points FROM account_balances WHERE account_id=?').get(teamId)
    return row ? { credits: row.credits, rankingPoints: row.ranking_points } : null
  }
  function verifyPassword(username, password) {
    if (typeof username !== 'string' || typeof password !== 'string') return null
    const row = managerByUsername(username)
    if (!row) { scryptSync(password, Buffer.alloc(16), 64); return null }
    const candidate = scryptSync(password, Buffer.from(row.password_salt, 'hex'), 64)
    if (!timingSafeEqual(candidate, Buffer.from(row.password_hash, 'hex'))) return null
    return managerById(row.manager_id)
  }
  function createSession(managerId, token, now, ttlMs) {
    if (!managerById(managerId) || typeof token !== 'string' || !Number.isSafeInteger(now) || !Number.isSafeInteger(ttlMs) || ttlMs < 60_000 || ttlMs > 86_400_000) throw new Error('Invalid local session request')
    transaction(() => db.prepare('INSERT INTO sessions(token_sha256,manager_id,expires_at,created_at) VALUES(?,?,?,?)').run(digest(token), managerId, now + ttlMs, now))
  }
  function sessionManager(token, now) {
    if (typeof token !== 'string') return null
    const row = db.prepare(`SELECT m.manager_id,m.username,m.team_id,m.display_name FROM sessions s JOIN managers m USING(manager_id)
      WHERE s.token_sha256=? AND s.expires_at>?`).get(digest(token), now)
    return row ? { managerId: row.manager_id, username: row.username, teamId: row.team_id, displayName: row.display_name } : null
  }
  function deleteSession(token) { if (typeof token === 'string') transaction(() => db.prepare('DELETE FROM sessions WHERE token_sha256=?').run(digest(token))) }

  function saveCampaign({ raceId, stageId, runId, status, schedule, preparation = {}, evidence = null, evidenceSha256 = null, now = Date.now() }) {
    if (![raceId, stageId, runId].every(uuid) || !['scheduled','prepared'].includes(status)) throw new Error('Invalid initial campaign record')
    transaction(() => db.prepare(`INSERT INTO campaign(race_id,stage_id,run_id,status,schedule_json,preparation_json,evidence_json,evidence_sha256,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?)`).run(raceId, stageId, runId, status, json(schedule), json(preparation), evidence === null ? null : json(evidence), evidenceSha256, now))
  }
  function freezeCampaignEvidence(raceId, evidence, evidenceSha256, now = Date.now()) {
    const text = json(evidence)
    if (digest(text) !== evidenceSha256) throw new Error('Frozen race evidence checksum mismatch')
    transaction(() => {
      const result = db.prepare("UPDATE campaign SET evidence_json=?,evidence_sha256=?,updated_at=? WHERE race_id=? AND status='prepared'")
        .run(text, evidenceSha256, now, raceId)
      if (result.changes !== 1) throw new Error('Race is not in the prepared state')
    })
  }
  function verificationJob(raceId) {
    const row=db.prepare('SELECT job_id,status,candidate_receipt_sha256,evidence_sha256,attempts,phase,error_code,failure_class,updated_at FROM verification_jobs WHERE race_id=?').get(raceId)
    return row?{jobId:row.job_id,status:row.status,receiptSha256:row.candidate_receipt_sha256,evidenceSha256:row.evidence_sha256,
      attempts:row.attempts,phase:row.phase,errorCode:row.error_code,failureClass:row.failure_class,updatedAt:row.updated_at}:null
  }
  function campaign(raceId = null) {
    const started = performance.now()
    const row = raceId ? db.prepare('SELECT * FROM campaign WHERE race_id=?').get(raceId)
      : db.prepare('SELECT * FROM campaign ORDER BY updated_at DESC LIMIT 1').get()
    if (!row) return null
    persistenceMetrics.campaignReads += 1
    for (const key of ['schedule_json','preparation_json','evidence_json','snapshot_json','checkpoint_json','receipt_json','classification_json','finalization_json'])
      persistenceMetrics.campaignJsonBytesCloned += typeof row[key] === 'string' ? Buffer.byteLength(row[key], 'utf8') : 0
    const value = { raceId: row.race_id, stageId: row.stage_id, runId: row.run_id, status: row.status, schedule: clone(row.schedule_json),
      preparation: clone(row.preparation_json), evidence: clone(row.evidence_json), evidenceSha256: row.evidence_sha256,
      stateVersion: row.state_version, snapshot: clone(row.snapshot_json), checkpoint: clone(row.checkpoint_json), checkpointSha256: row.checkpoint_sha256,
      receipt: clone(row.receipt_json), receiptSha256: row.receipt_sha256, classification: clone(row.classification_json),
      finalization: clone(row.finalization_json), verificationJob: verificationJob(row.race_id),
      workerId: row.worker_id, workerEpoch: row.worker_epoch, workerLeaseUntil: row.worker_lease_until }
    persistenceMetrics.campaignReadMs += performance.now() - started
    return value
  }
  function campaignControl(raceId) {
    const row = db.prepare('SELECT race_id,stage_id,run_id,status,schedule_json,preparation_json,state_version,snapshot_json,worker_id,worker_epoch,worker_lease_until FROM campaign WHERE race_id=?').get(raceId)
    if (!row) return null
    return { raceId:row.race_id,stageId:row.stage_id,runId:row.run_id,status:row.status,schedule:clone(row.schedule_json),
      preparation:clone(row.preparation_json),stateVersion:row.state_version,snapshot:clone(row.snapshot_json),verificationJob:verificationJob(row.race_id),
      workerId:row.worker_id,workerEpoch:row.worker_epoch,workerLeaseUntil:row.worker_lease_until }
  }
  function tourCampaignsForSummary(tourId) {
    const started=performance.now()
    const rows=db.prepare('SELECT race_id,stage_id,run_id,status,schedule_json,preparation_json FROM campaign WHERE json_extract(schedule_json,\'$.tourId\')=? ORDER BY CAST(json_extract(schedule_json,\'$.stageNumber\') AS INTEGER)').all(tourId)
    persistenceMetrics.tourReads+=1
    for(const row of rows)persistenceMetrics.tourJsonBytesCloned+=Buffer.byteLength(row.schedule_json,'utf8')+Buffer.byteLength(row.preparation_json,'utf8')
    const value=rows.map(row=>({raceId:row.race_id,stageId:row.stage_id,runId:row.run_id,status:row.status,schedule:clone(row.schedule_json),
      preparation:clone(row.preparation_json),verificationJob:verificationJob(row.race_id)}))
    persistenceMetrics.tourReadMs+=performance.now()-started
    return value
  }
  function eventBounds(raceId) {
    const row=db.prepare('SELECT MIN(sequence) AS first_sequence,MAX(sequence) AS latest_sequence FROM race_events WHERE race_id=?').get(raceId)
    return {first:row.first_sequence??1,latest:row.latest_sequence??0}
  }
  function campaignsForTour(tourId) {
    if (!uuid(tourId)) throw new Error('Invalid local tour identity')
    return db.prepare('SELECT * FROM campaign ORDER BY updated_at,race_id').all().map(row => ({
      raceId: row.race_id, stageId: row.stage_id, runId: row.run_id, status: row.status, schedule: clone(row.schedule_json),
      preparation: clone(row.preparation_json), evidence: clone(row.evidence_json), evidenceSha256: row.evidence_sha256,
      stateVersion: row.state_version, snapshot: clone(row.snapshot_json), checkpoint: clone(row.checkpoint_json), checkpointSha256: row.checkpoint_sha256,
      receipt: clone(row.receipt_json), receiptSha256: row.receipt_sha256, classification: clone(row.classification_json),
      finalization: clone(row.finalization_json), workerId: row.worker_id, workerEpoch: row.worker_epoch, workerLeaseUntil: row.worker_lease_until,
    })).filter(row => row.schedule?.tourId === tourId).sort((a,b) => a.schedule.stageNumber - b.schedule.stageNumber)
  }
  function copyTourPreparation(sourceRaceId, targetRaceId) {
    return transaction(() => {
      const source = db.prepare('SELECT schedule_json,preparation_json,status FROM campaign WHERE race_id=?').get(sourceRaceId)
      const target = db.prepare('SELECT schedule_json,preparation_json,status FROM campaign WHERE race_id=?').get(targetRaceId)
      const sourceSchedule=source?clone(source.schedule_json):null,targetSchedule=target?clone(target.schedule_json):null
      if (!source || !target || sourceSchedule.tourId !== targetSchedule.tourId ||
          targetSchedule.stageNumber !== sourceSchedule.stageNumber + 1 || target.status !== 'scheduled' ||
          !['completed'].includes(source.status)) throw new Error('Tour preparation carryover is not an adjacent completed stage')
      const sourceVerification=db.prepare('SELECT status FROM verification_jobs WHERE race_id=?').get(sourceRaceId)
      if(sourceVerification&&sourceVerification.status!=='verified')throw new Error('Tour progression is blocked until the source stage passes independent verification')
      const prior = clone(source.preparation_json), next = clone(target.preparation_json)
      const condition = prior.conditionCarryover
      if (!condition || condition.version !== 'uranius_playable_tour_condition_v1' || condition.provenance !== 'synthetic_review_fixture' ||
          condition.tourId !== sourceSchedule.tourId || condition.sourceRaceId !== sourceRaceId || condition.sourceStageId !== sourceSchedule.stageId ||
          condition.targetStageId !== targetSchedule.stageId || condition.sourceStageNumber !== sourceSchedule.stageNumber ||
          !/^[a-f0-9]{64}$/.test(condition.sha256) || !Array.isArray(condition.rows))
        throw new Error('Adjacent completed stage lacks the versioned rider-condition carryover')
      const resources = prior.resourceCarryover
      if (!resources || resources.version !== 'uranius_playable_tour_resources_v1' || resources.provenance !== 'synthetic_review_fixture' ||
          resources.tourId !== sourceSchedule.tourId || resources.sourceRaceId !== sourceRaceId || resources.sourceStageId !== sourceSchedule.stageId ||
          resources.targetStageId !== targetSchedule.stageId || resources.sourceStageNumber !== sourceSchedule.stageNumber ||
          !/^[a-f0-9]{64}$/.test(resources.sha256) || digest(json(Object.fromEntries(Object.entries(resources).filter(([key])=>key!=='sha256')))) !== resources.sha256 ||
          !Array.isArray(resources.rows))
        throw new Error('Adjacent completed stage lacks the versioned resource/equipment carryover')
      const requiredTeamIds=targetSchedule.teamIds
      if(!Array.isArray(requiredTeamIds)||requiredTeamIds.length<1||requiredTeamIds.length>20||new Set(requiredTeamIds).size!==requiredTeamIds.length)
        throw new Error('Tour stage is missing valid frozen team identities')
      // Only riders classified as finishers may start the next stage. Use persisted
      // stage results, not client selections or the prior roster, as the authority.
      const finishers = new Set(db.prepare("SELECT rider_id FROM stage_results WHERE race_id=? AND status='finished'").all(sourceRaceId).map(row=>row.rider_id))
      next.teamRiders ??= {}
      next.selections = {}
      next.conditionCarryover = condition
      next.resourceCarryover = resources
      next.resourceOpeningByRider = Object.fromEntries(resources.rows.filter(row=>row.eligibleNextStage).map(row=>[row.riderId,{
        energyGelUnits:row.energyGelUnitsAfter,...(row.repairKitUnitsAfter!==undefined?{repairKitUnits:row.repairKitUnitsAfter}:{}),
        equipmentCondition:row.equipmentConditionAfter,
      }]))
      for (const teamId of requiredTeamIds) {
        const priorRoster = prior.teamRiders?.[teamId] ?? []
        const eligible = priorRoster.filter(riderId => finishers.has(riderId))
        next.teamRiders[teamId] = eligible
        const priorSelection = prior.selections?.[teamId] ?? []
        let selected = priorSelection.filter(riderId => eligible.includes(riderId))
        if (targetSchedule.opponentMode === 'ai' && selected.length < Math.min(2,eligible.length))
          selected = eligible.slice(0, Math.min(5, eligible.length))
        next.selections[teamId] = selected
      }
      const activeTeamIds=requiredTeamIds.filter(teamId=>(next.teamRiders[teamId]??[]).length>0)
      const ready = activeTeamIds.length>=1&&activeTeamIds.length<=20&&new Set(requiredTeamIds).size===requiredTeamIds.length&&
        activeTeamIds.every(teamId=>Array.isArray(next.selections[teamId])&&next.selections[teamId].length>=Math.min(2,next.teamRiders[teamId].length))
      db.prepare('UPDATE campaign SET preparation_json=?,status=?,updated_at=? WHERE race_id=? AND status=\'scheduled\'')
        .run(json(next), ready ? 'prepared' : 'scheduled', Date.now(), targetRaceId)
      return campaign(targetRaceId)
    })
  }
  function updatePreparation(managerId, teamId, riderIds, raceId = null) {
    if (!Array.isArray(riderIds) || riderIds.length < 1 || riderIds.length > 10 || new Set(riderIds).size !== riderIds.length || riderIds.some(x => !uuid(x))) throw new Error('Choose 1 to 10 distinct riders from your team')
    return transaction(() => {
      const owner = db.prepare('SELECT manager_id FROM managers WHERE manager_id=? AND team_id=?').get(managerId, teamId)
      if (!owner) throw new Error('Manager does not own this team')
      const row = raceId ? db.prepare('SELECT race_id,preparation_json,schedule_json,status FROM campaign WHERE race_id=?').get(raceId)
        : db.prepare('SELECT race_id,preparation_json,schedule_json,status FROM campaign ORDER BY updated_at DESC LIMIT 1').get()
      if (!row || !['scheduled','prepared'].includes(row.status)) throw new Error('Race is no longer accepting preparation')
      const all = clone(row.preparation_json), expected = all.teamRiders?.[teamId] ?? []
      const minSelection=clone(row.schedule_json).tourId?Math.min(2,expected.length):2
      if(riderIds.length<minSelection)throw new Error(`Choose at least ${minSelection} eligible rider${minSelection===1?'':'s'} from your team`)
      if (riderIds.some(id => !expected.includes(id))) throw new Error('Selection includes a rider outside your roster')
      all.selections ??= {}; all.selections[teamId] = [...riderIds].sort()
      const schedule=clone(row.schedule_json),requiredTeamIds=schedule.tourId?schedule.teamIds:Object.keys(all.teamRiders??{})
      const activeTeamIds=Array.isArray(requiredTeamIds)?requiredTeamIds.filter(id=>(all.teamRiders?.[id]??[]).length>0):[]
      const ready = activeTeamIds.length>=1&&activeTeamIds.length<=20&&
        activeTeamIds.every(id=>Array.isArray(all.selections[id])&&all.selections[id].length>=Math.min(2,all.teamRiders[id].length))
      db.prepare('UPDATE campaign SET preparation_json=?,status=?,updated_at=? WHERE race_id=?')
        .run(json(all), ready ? 'prepared' : 'scheduled', Date.now(), row.race_id)
      return { prepared: ready, selections: all.selections[teamId] }
    })
  }

  function claimWorker(raceId, workerId, now = Date.now(), leaseMs = 60_000) {
    return transaction(() => {
      const row = db.prepare('SELECT race_id,status,worker_id,worker_epoch,worker_lease_until FROM campaign WHERE race_id=?').get(raceId)
      if (!row) throw new Error('No scheduled race exists')
      if (row.status === 'completed') throw new Error('Completed race cannot be claimed')
      if (row.worker_id && row.worker_id !== workerId && row.worker_lease_until > now) throw new Error('Another local worker holds the active lease')
      const epoch = row.worker_id === workerId && row.worker_lease_until > now ? row.worker_epoch : row.worker_epoch + 1
      const until = now + leaseMs
      db.prepare('UPDATE campaign SET worker_id=?,worker_epoch=?,worker_lease_until=?,updated_at=? WHERE race_id=?')
        .run(workerId, epoch, until, now, row.race_id)
      return { raceId: row.race_id, workerId, epoch, expiresAt: until }
    })
  }
  function renewWorkerFence(worker, now, renewMs, requireUnexpired) {
    const row = db.prepare('SELECT worker_id,worker_epoch,worker_lease_until FROM campaign WHERE race_id=?').get(worker.raceId)
    if (!row || row.worker_id !== worker.workerId || row.worker_epoch !== worker.epoch ||
        (requireUnexpired && row.worker_lease_until <= now)) throw new Error('Stale local worker or fencing token')
    const until = now + renewMs
    db.prepare('UPDATE campaign SET worker_lease_until=?,updated_at=? WHERE race_id=? AND worker_id=? AND worker_epoch=?').run(until, now, worker.raceId, worker.workerId, worker.epoch)
    return until
  }
  function assertWorker(worker, now = Date.now(), renewMs = 60_000) {
    return renewWorkerFence(worker,now,renewMs,true)
  }
  function releaseWorker(worker, now = Date.now()) {
    transaction(() => {
      const result = db.prepare('UPDATE campaign SET worker_lease_until=0,updated_at=? WHERE race_id=? AND worker_id=? AND worker_epoch=?')
        .run(now, worker.raceId, worker.workerId, worker.epoch)
      if (result.changes !== 1) throw new Error('Stale local worker cannot release its lease')
    })
  }
  function persistTransition({ worker, expectedVersion, snapshot, checkpoint = null, receipt = null, verificationCandidate = null, events = [], commandUpdates = [], aiDecisionTraces = [], withdrawalRequests = [], withdrawalUpdates = [], status,
    now = Date.now(), workerLeaseMs = 60_000 }) {
    const transactionStarted = performance.now()
    const result = transaction(() => {
      // Tick execution and terminal BK6 audit/replay are synchronous and can
      // outlive the lease while blocking this process's event loop. Permit the
      // already-running transition to commit only if its worker id, fencing
      // epoch and expected state version are still current under this write
      // transaction. Any takeover increments the epoch and rejects this write.
      renewWorkerFence(worker,now,workerLeaseMs,false)
      const current = db.prepare('SELECT state_version,race_id,stage_id,checkpoint_json,checkpoint_sha256 FROM campaign WHERE race_id=?').get(worker.raceId)
      if (!current || current.state_version !== expectedVersion) throw new Error(`Stale state version; stored=${current?.state_version}`)
      const next = snapshot.stateVersion
      if (!Number.isSafeInteger(next) || next <= expectedVersion || snapshot.raceId !== current.race_id) throw new Error('Non-monotonic or foreign authoritative transition')
      const snapshotStarted = performance.now(), snapshotJson = json(snapshot)
      persistenceMetrics.snapshotSerializationMs += performance.now() - snapshotStarted
      persistenceMetrics.snapshotBytes += Buffer.byteLength(snapshotJson, 'utf8')
      let cpJson = null, cpHash = null
      if (checkpoint !== null) {
        const checkpointStarted = performance.now()
        cpJson = json(checkpoint)
        persistenceMetrics.checkpointSerializationMs += performance.now() - checkpointStarted
        const checkpointBytes=Buffer.byteLength(cpJson, 'utf8')
        persistenceMetrics.checkpointBytes += checkpointBytes
        persistenceMetrics.lastCheckpointBytes = checkpointBytes
        const hashStarted = performance.now()
        cpHash = digest(cpJson)
        persistenceMetrics.checkpointHashMs += performance.now() - hashStarted
      }
      let receiptJson = null, receiptHash = null
      if (receipt !== null) {
        const receiptStarted = performance.now()
        receiptJson = json(receipt)
        persistenceMetrics.receiptSerializationMs += performance.now() - receiptStarted
        persistenceMetrics.receiptBytes += Buffer.byteLength(receiptJson, 'utf8')
        const receiptHashStarted=performance.now()
        receiptHash = digest(receiptJson)
        persistenceMetrics.receiptHashMs+=performance.now()-receiptHashStarted
      }
      db.prepare(`UPDATE campaign SET status=?,state_version=?,snapshot_json=?,checkpoint_json=COALESCE(?,checkpoint_json),
        checkpoint_sha256=COALESCE(?,checkpoint_sha256),receipt_json=COALESCE(?,receipt_json),receipt_sha256=COALESCE(?,receipt_sha256),updated_at=? WHERE race_id=?`)
        .run(status, next, snapshotJson, cpJson, cpHash, receiptJson, receiptHash, now, current.race_id)
      if (verificationCandidate !== null) {
        const invalid=[]
        if(status!=='completed')invalid.push('terminal_status');if(receipt!==null)invalid.push('premature_receipt')
        if(!verificationCandidate.evidence||!verificationCandidate.receipt)invalid.push('missing_payload')
        if(verificationCandidate.evidence?.stage?.raceId!==current.race_id)invalid.push('race_identity')
        if(verificationCandidate.evidence?.stage?.stageId!==current.stage_id)invalid.push('stage_identity')
        if(playableStoreDigest(verificationCandidate.evidence)!==verificationCandidate.evidenceSha256)invalid.push('frozen_evidence_digest')
        if(JSON.stringify(verificationCandidate.receipt?.evidence)!==JSON.stringify(verificationCandidate.evidence))invalid.push('receipt_evidence_binding')
        if(typeof verificationCandidate.receipt?.evidenceSha256!=='string')invalid.push('physical_evidence_digest')
        if(!/^[0-9a-f]{16}$/.test(verificationCandidate.receipt?.hash??''))invalid.push('physical_receipt_hash')
        if(invalid.length)throw new Error(`Deferred verification candidate is not bound to the completed frozen race (${invalid.join(',')})`)
        const receiptStarted=performance.now(),receiptText=json(verificationCandidate.receipt)
        persistenceMetrics.receiptSerializationMs+=performance.now()-receiptStarted
        persistenceMetrics.receiptBytes+=Buffer.byteLength(receiptText,'utf8')
        const receiptHashStarted=performance.now(),receiptSha256=digest(receiptText)
        persistenceMetrics.receiptHashMs+=performance.now()-receiptHashStarted
        const jobId=`${current.race_id}:${receiptSha256}`
        const priorJob=db.prepare('SELECT job_id,candidate_receipt_sha256 FROM verification_jobs WHERE race_id=?').get(current.race_id)
        if(priorJob&&(priorJob.job_id!==jobId||priorJob.candidate_receipt_sha256!==receiptSha256))
          throw new Error('Conflicting final verification job already exists')
        db.prepare(`INSERT OR IGNORE INTO verification_jobs(race_id,job_id,status,candidate_receipt_json,candidate_receipt_sha256,
          expected_receipt_hash,evidence_sha256,attempts,phase,error_code,updated_at) VALUES(?,?,'queued',?,?,?,?,0,'physical_audit_and_replay',NULL,?)`)
          .run(current.race_id,jobId,receiptText,receiptSha256,verificationCandidate.receipt.hash,verificationCandidate.evidenceSha256,now)
      }
      const persistTickEvidence=(tickIndex,tick)=>{
        const tickJson=json(tick),tickHash=digest(tickJson)
        const priorTick=db.prepare('SELECT tick_sha256 FROM race_tick_evidence WHERE race_id=? AND simulation_tick=?').get(current.race_id,tickIndex)
        if(priorTick&&priorTick.tick_sha256!==tickHash)throw new Error('Persisted BK6 tick evidence conflicts with its already committed identity')
        db.prepare('INSERT OR IGNORE INTO race_tick_evidence(race_id,simulation_tick,tick_sha256,tick_json,created_at) VALUES(?,?,?,?,?)')
          .run(current.race_id,tickIndex,tickHash,tickJson,now)
      }
      if(checkpoint?.storageVersion==='043BL6_tick_archive_checkpoint_v1'&&snapshot.simulationTick>0){
        const count=db.prepare('SELECT COUNT(*) AS count FROM race_tick_evidence WHERE race_id=?').get(current.race_id).count
        if(count<snapshot.simulationTick-1&&current.checkpoint_json){
          if(digest(current.checkpoint_json)!==current.checkpoint_sha256)throw new Error('Prior BK6 checkpoint digest failed before tick-journal migration')
          const previous=JSON.parse(current.checkpoint_json)
          if(!previous.storageVersion&&Array.isArray(previous.runtime?.ticks))
            previous.runtime.ticks.forEach((tick,index)=>persistTickEvidence(index+1,tick))
        }
        if(!snapshot.state?.latestTick)throw new Error('Committed BK6 tick is missing its finalized movement evidence')
        persistTickEvidence(snapshot.simulationTick,snapshot.state?.latestTick)
        const total=db.prepare('SELECT COUNT(*) AS count FROM race_tick_evidence WHERE race_id=?').get(current.race_id).count
        if(total!==snapshot.simulationTick)throw new Error('BK6 tick journal is not contiguous through the committed state')
      }else if(snapshot.simulationTick>0&&snapshot.state?.latestTick){
        persistTickEvidence(snapshot.simulationTick,snapshot.state.latestTick)
      }
      if (checkpoint !== null) db.prepare('INSERT OR IGNORE INTO checkpoints(race_id,state_version,checkpoint_sha256,checkpoint_json,created_at) VALUES(?,?,?,?,?)')
        .run(current.race_id, next, cpHash, cpJson, now)
      // Checkpoints are complete recovery points, not an unbounded history log.
      // Keep the newest two per race in the same transaction as the campaign's
      // latest checkpoint pointer. The campaign row remains the restore source;
      // this bounded history preserves the last adjacent version for diagnosis.
      if (checkpoint !== null && checkpoint.storageVersion==='043BL6_tick_archive_checkpoint_v1') {
        const previousFull=db.prepare("SELECT state_version FROM checkpoints WHERE race_id=? AND json_extract(checkpoint_json,'$.storageVersion') IS NULL ORDER BY state_version DESC LIMIT 1")
          .get(current.race_id)
        if(previousFull)db.prepare('DELETE FROM checkpoints WHERE race_id=? AND state_version NOT IN (?,?)')
          .run(current.race_id,next,previousFull.state_version)
        else db.prepare('DELETE FROM checkpoints WHERE race_id=? AND state_version<>?').run(current.race_id,next)
      } else if (checkpoint !== null) db.prepare(`DELETE FROM checkpoints WHERE race_id=? AND state_version NOT IN
        (SELECT state_version FROM checkpoints WHERE race_id=? ORDER BY state_version DESC LIMIT 2)`).run(current.race_id,current.race_id)
      for (const event of events) {
        const eventStarted = performance.now()
        const payloadJson = json(event.payload)
        persistenceMetrics.eventSerializationMs += performance.now() - eventStarted
        persistenceMetrics.eventBytes += Buffer.byteLength(payloadJson, 'utf8')
        db.prepare('INSERT OR IGNORE INTO race_events(race_id,sequence,state_version,kind,payload_json,event_sha256) VALUES(?,?,?,?,?,?)')
          .run(current.race_id, event.sequence, event.stateVersion, event.kind, payloadJson, digest(payloadJson))
      }
      for (const update of commandUpdates) db.prepare('UPDATE commands SET status=?,acknowledgement_json=?,applied_tick=? WHERE command_id=? AND race_id=?')
        .run(update.status, json(update.acknowledgement), update.appliedTick, update.commandId, current.race_id)
      for(const trace of aiDecisionTraces){
        if(trace.raceId!==current.race_id||!uuid(trace.teamId)||!Number.isSafeInteger(trace.simulationTick)||trace.simulationTick!==snapshot.simulationTick-1||
          trace.version!=='uranius_local_ai_decision_v1'||!Array.isArray(trace.evaluatedRiders)||typeof trace.decision!=='string')
          throw new Error('Malformed deterministic AI decision trace')
        const traceJson=json(trace),traceHash=digest(traceJson),priorTrace=db.prepare('SELECT trace_sha256 FROM ai_decision_trace WHERE race_id=? AND simulation_tick=? AND team_id=?')
          .get(current.race_id,trace.simulationTick,trace.teamId)
        if(priorTrace&&priorTrace.trace_sha256!==traceHash)throw new Error('AI decision trace identity conflicts with an already committed tick')
        db.prepare('INSERT OR IGNORE INTO ai_decision_trace(race_id,simulation_tick,team_id,trace_json,trace_sha256,created_at) VALUES(?,?,?,?,?,?)')
          .run(current.race_id,trace.simulationTick,trace.teamId,traceJson,traceHash,now)
      }
      for(const row of withdrawalRequests){
        if(row.raceId!==current.race_id||!uuid(row.managerId)||!uuid(row.teamId)||!uuid(row.riderId)||!['voluntary','medical','mechanical'].includes(row.reason)||
          !/^[A-Za-z0-9:_-]{1,128}$/.test(row.eventId)||!/^[a-f0-9]{64}$/.test(row.requestSha256)||!Number.isSafeInteger(row.applicationTick)||row.applicationTick<1)
          throw new Error('Malformed persisted rider withdrawal request')
        db.prepare(`INSERT INTO rider_withdrawal_requests(race_id,event_id,manager_id,team_id,rider_id,reason,request_sha256,application_tick,status)
          VALUES(?,?,?,?,?,?,?,?, 'pending')`).run(current.race_id,row.eventId,row.managerId,row.teamId,row.riderId,row.reason,row.requestSha256,row.applicationTick)
      }
      for(const row of withdrawalUpdates){
        if(!/^[A-Za-z0-9:_-]{1,128}$/.test(row.eventId)||!Number.isSafeInteger(row.appliedTick)||row.appliedTick<1)throw new Error('Malformed withdrawal application update')
        const changed=db.prepare("UPDATE rider_withdrawal_requests SET status='applied',applied_tick=? WHERE race_id=? AND event_id=? AND status='pending'")
          .run(row.appliedTick,current.race_id,row.eventId)
        if(changed.changes!==1)throw new Error('Applied withdrawal lacks one durable pending request')
      }
      return next
    })
    persistenceMetrics.transitions += 1
    persistenceMetrics.sqliteTransactionMs += performance.now() - transactionStarted
    return result
  }
  function insertCommand({ commandId, raceId, managerId, teamId, riderId, kind, payload, tick, acknowledgement }) {
    const payloadJson = json(payload), request = json({ commandId, raceId, managerId, teamId, riderId, kind, payload })
    const requestSha256 = digest(request)
    return transaction(() => {
      const prior = db.prepare('SELECT request_sha256,acknowledgement_json,status FROM commands WHERE command_id=?').get(commandId)
      if (prior) {
        if (prior.request_sha256 !== requestSha256) throw new Error('Command idempotency key conflict')
        return { duplicate: true, requestSha256, status: prior.status, acknowledgement: clone(prior.acknowledgement_json) }
      }
      db.prepare(`INSERT INTO commands(command_id,race_id,manager_id,team_id,rider_id,kind,payload_json,request_sha256,status,acknowledgement_json,submitted_tick)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(commandId,raceId,managerId,teamId,riderId,kind,payloadJson,requestSha256,'queued',json(acknowledgement),tick)
      return { duplicate: false, requestSha256, status: 'queued', acknowledgement }
    })
  }
  function pendingCommands(raceId) {
    return db.prepare("SELECT command_id,manager_id,team_id,rider_id,kind,payload_json,submitted_tick,acknowledgement_json FROM commands WHERE race_id=? AND status='queued' ORDER BY submitted_tick,command_id")
      .all(raceId).map(row => ({ commandId: row.command_id, managerId: row.manager_id, teamId: row.team_id, riderId: row.rider_id,
        kind: row.kind, payload: clone(row.payload_json), submittedTick: row.submitted_tick, acknowledgement: clone(row.acknowledgement_json) }))
  }
  function commandHistory(raceId) {
    return db.prepare('SELECT command_id,manager_id,team_id,rider_id,kind,payload_json,status,acknowledgement_json,submitted_tick,applied_tick FROM commands WHERE race_id=? ORDER BY submitted_tick,command_id')
      .all(raceId).map(row => ({ commandId: row.command_id, managerId: row.manager_id, teamId: row.team_id, riderId: row.rider_id,
        kind: row.kind, payload: clone(row.payload_json), status: row.status, acknowledgement: clone(row.acknowledgement_json),
        submittedTick: row.submitted_tick, appliedTick: row.applied_tick }))
  }
  function commandsAtTick(raceId,tick) {
    return db.prepare('SELECT command_id,manager_id,team_id,rider_id,kind,payload_json,status,acknowledgement_json,submitted_tick,applied_tick FROM commands WHERE race_id=? AND submitted_tick=? ORDER BY rowid')
      .all(raceId,tick).map(row=>({commandId:row.command_id,managerId:row.manager_id,teamId:row.team_id,riderId:row.rider_id,kind:row.kind,
        payload:clone(row.payload_json),status:row.status,acknowledgement:clone(row.acknowledgement_json),submittedTick:row.submitted_tick,appliedTick:row.applied_tick}))
  }
  function commandsForManager(raceId,managerId) {
    return db.prepare('SELECT command_id,manager_id,team_id,rider_id,kind,payload_json,status,acknowledgement_json,submitted_tick,applied_tick FROM commands WHERE race_id=? AND manager_id=? ORDER BY submitted_tick,rowid')
      .all(raceId,managerId).map(row=>({commandId:row.command_id,managerId:row.manager_id,teamId:row.team_id,riderId:row.rider_id,kind:row.kind,
        payload:clone(row.payload_json),status:row.status,acknowledgement:clone(row.acknowledgement_json),submittedTick:row.submitted_tick,appliedTick:row.applied_tick}))
  }
  function readEvents(raceId, afterSequence) {
    return db.prepare('SELECT sequence,state_version,kind,payload_json,event_sha256 FROM race_events WHERE race_id=? AND sequence>? ORDER BY sequence')
      .all(raceId, afterSequence).map(row => ({ eventId: `${raceId}:${row.sequence}`, sequence: row.sequence,
        stateVersion: row.state_version, kind: row.kind, payload: clone(row.payload_json), sha256: row.event_sha256 }))
  }
  function aiDecisionTrace(raceId,limit=30){
    if(!Number.isSafeInteger(limit)||limit<1||limit>200)throw new Error('AI trace page size must be 1..200')
    return db.prepare('SELECT trace_json,trace_sha256 FROM ai_decision_trace WHERE race_id=? ORDER BY simulation_tick DESC,team_id LIMIT ?')
      .all(raceId,limit).reverse().map(row=>{if(digest(row.trace_json)!==row.trace_sha256)throw new Error('Persisted AI decision trace digest mismatch');return clone(row.trace_json)})
  }
  function tickEvidence(raceId, throughTick = Number.MAX_SAFE_INTEGER) {
    const rows=db.prepare('SELECT simulation_tick,tick_sha256,tick_json FROM race_tick_evidence WHERE race_id=? AND simulation_tick<=? ORDER BY simulation_tick')
      .all(raceId,throughTick)
    return rows.map((row,index)=>{
      if(row.simulation_tick!==index+1||digest(row.tick_json)!==row.tick_sha256)throw new Error('Persisted BK6 tick journal has a gap or digest mismatch')
      return clone(row.tick_json)
    })
  }
  function recordEvents(raceId, events) {
    if (!Array.isArray(events)) throw new Error('Race events must be an array')
    transaction(() => {
      for (const event of events) {
        const payloadJson = json(event.payload)
        db.prepare('INSERT OR IGNORE INTO race_events(race_id,sequence,state_version,kind,payload_json,event_sha256) VALUES(?,?,?,?,?,?)')
          .run(raceId, event.sequence, event.stateVersion, event.kind, payloadJson, digest(payloadJson))
      }
    })
  }
  function commandSequenceState(raceId) {
    const row = db.prepare(`SELECT MAX(CAST(json_extract(acknowledgement_json,'$.sequence') AS INTEGER)) AS max_sequence,
      COUNT(*) AS count FROM commands WHERE race_id=?`).get(raceId)
    const event = db.prepare('SELECT MAX(sequence) AS max_sequence FROM race_events WHERE race_id=?').get(raceId)
    return { command: Math.max(1, (row.max_sequence ?? 0) + 1), event: Math.max(1, (event.max_sequence ?? 0) + 1) }
  }
  function updateCommandAck(commandId, acknowledgement, status = acknowledgement?.status === 'applied' ? 'applied' : acknowledgement?.status === 'rejected' ? 'rejected' : 'queued', appliedTick = null) {
    if (!['queued','applied','rejected'].includes(status)) throw new Error('Invalid command journal status')
    transaction(() => db.prepare('UPDATE commands SET status=?,acknowledgement_json=?,applied_tick=? WHERE command_id=?')
      .run(status, json(acknowledgement), appliedTick, commandId))
  }

  function finalizeRace({ raceId, receiptSha256, result, policyVersion, stageResults = [], classifications, rankings, transactions, notifications,
    tourConditionCarryover = null, tourResourceCarryover = null, now = Date.now() }) {
    if (!uuid(raceId) || !/^[0-9a-f]{64}$/.test(receiptSha256) || typeof policyVersion !== 'string' || !policyVersion.startsWith('synthetic_')) throw new Error('Only a digest-bound synthetic sandbox finalization is admitted')
    return transaction(() => {
      const row = db.prepare('SELECT status,receipt_sha256,finalization_json,schedule_json,preparation_json FROM campaign WHERE race_id=?').get(raceId)
      if (!row || row.status !== 'completed' || row.receipt_sha256 !== receiptSha256) throw new Error('Finalization requires the persisted completed race receipt')
      const verification=db.prepare('SELECT status FROM verification_jobs WHERE race_id=?').get(raceId)
      if(verification&&verification.status!=='verified')throw new Error('Finalization is blocked until independent physical verification succeeds')
      const schedule = clone(row.schedule_json)
      if (tourConditionCarryover !== null) {
        const { sha256, ...body } = tourConditionCarryover
        if (!schedule.tourId || tourConditionCarryover.tourId !== schedule.tourId || tourConditionCarryover.sourceRaceId !== raceId ||
            tourConditionCarryover.sourceStageId !== schedule.stageId || tourConditionCarryover.sourceStageNumber !== schedule.stageNumber ||
            typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) || digest(json(body)) !== sha256)
          throw new Error('Tour condition carryover does not match the finalized source receipt lifecycle')
      } else if (schedule.tourId && schedule.stageNumber < schedule.totalStages) {
        throw new Error('Non-final tour stage finalization requires rider-condition carryover evidence')
      }
      if (tourResourceCarryover !== null) {
        const { sha256, ...body } = tourResourceCarryover
        if (!schedule.tourId || tourResourceCarryover.tourId !== schedule.tourId || tourResourceCarryover.sourceRaceId !== raceId ||
            tourResourceCarryover.sourceStageId !== schedule.stageId || tourResourceCarryover.sourceStageNumber !== schedule.stageNumber ||
            typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) || digest(json(body)) !== sha256)
          throw new Error('Tour resource/equipment carryover does not match the finalized source receipt lifecycle')
      } else if (schedule.tourId && schedule.stageNumber < schedule.totalStages) {
        throw new Error('Non-final tour stage finalization requires resource/equipment carryover evidence')
      }
      const prior = db.prepare('SELECT receipt_sha256,result_json FROM result_finalizations WHERE race_id=?').get(raceId)
      if (prior) {
        if (prior.receipt_sha256 !== receiptSha256 || prior.result_json !== json(result)) throw new Error('Conflicting finalized receipt refused')
        if (tourConditionCarryover !== null) {
          const preparation = clone(row.preparation_json)
          if (preparation.conditionCarryover && preparation.conditionCarryover.sha256 !== tourConditionCarryover.sha256)
            throw new Error('Conflicting tour condition carryover refused')
          if (!preparation.conditionCarryover) {
            preparation.conditionCarryover = tourConditionCarryover
            preparation.resourceCarryover = tourResourceCarryover
            db.prepare('UPDATE campaign SET preparation_json=? WHERE race_id=?').run(json(preparation), raceId)
          }
        }
        return { status: 'already_finalized', result: clone(prior.result_json) }
      }
      const unique = (rows, key) => new Set(rows.map(key)).size === rows.length
      if (!Array.isArray(stageResults) || !unique(stageResults, x => `${x.stageId}:${x.riderId}`) ||
          stageResults.some(x=>!uuid(x.stageId)||!uuid(x.riderId)||!uuid(x.teamId)||!['finished','dnf','dns','otl','abandoned'].includes(x.status)||
            !Number.isSafeInteger(x.penaltySeconds)||x.penaltySeconds<0||x.status==='finished'&&(!Number.isSafeInteger(x.rank)||x.rank<1||!Number.isSafeInteger(x.elapsedSeconds)||x.elapsedSeconds<0)||
            x.status!=='finished'&&(x.rank!==null||x.elapsedSeconds!==null)) ||
          !Array.isArray(classifications) || !unique(classifications, x => `${x.classification}:${x.participantId}`) ||
          !Array.isArray(rankings) || !unique(rankings, x => x.sourceKey) || !Array.isArray(transactions) || !unique(transactions, x => x.sourceKey) ||
          !Array.isArray(notifications) || !unique(notifications, x => `${x.managerId}:${x.kind}`)) throw new Error('Finalization has duplicate or malformed records')
      for (const record of transactions) {
        if (!Number.isSafeInteger(record.grossCredits) || record.grossCredits <= 0 || !Number.isSafeInteger(record.taxCredits) || record.taxCredits < 0 ||
            !Number.isSafeInteger(record.netCredits) || record.netCredits !== record.grossCredits - record.taxCredits ||
            !Array.isArray(record.entries) || record.entries.reduce((sum, entry) => sum + entry.amount, 0) !== 0) throw new Error('Unbalanced or invalid synthetic credit transaction')
      }
      db.prepare('INSERT INTO result_finalizations(race_id,receipt_sha256,result_json,policy_version,finalized_at) VALUES(?,?,?,?,?)')
        .run(raceId, receiptSha256, json(result), policyVersion, now)
      if (tourConditionCarryover !== null) {
        const preparation = clone(row.preparation_json)
        preparation.conditionCarryover = tourConditionCarryover
        preparation.resourceCarryover = tourResourceCarryover
        db.prepare('UPDATE campaign SET preparation_json=? WHERE race_id=?').run(json(preparation), raceId)
      }
      for (const value of classifications) db.prepare(`INSERT INTO classifications(race_id,classification,rank,participant_id,team_id,seconds,points)
        VALUES(?,?,?,?,?,?,?)`).run(raceId,value.classification,value.rank,value.participantId,value.teamId,value.seconds,value.points)
      for (const value of stageResults) db.prepare(`INSERT INTO stage_results(race_id,stage_id,rider_id,team_id,status,rank,elapsed_seconds,penalty_seconds)
        VALUES(?,?,?,?,?,?,?,?)`).run(raceId,value.stageId,value.riderId,value.teamId,value.status,value.rank,value.elapsedSeconds,value.penaltySeconds)
      for (const value of rankings) {
        db.prepare('INSERT INTO ranking_awards(source_key,race_id,manager_id,team_id,points) VALUES(?,?,?,?,?)')
          .run(value.sourceKey,raceId,value.managerId,value.teamId,value.points)
        db.prepare('UPDATE account_balances SET ranking_points=ranking_points+? WHERE account_id=?').run(value.points,value.teamId)
      }
      for (const [index, value] of transactions.entries()) {
        const transactionId = `${raceId}:credit:${index + 1}`
        db.prepare(`INSERT INTO finance_transactions(transaction_id,race_id,source_key,account_id,gross_credits,tax_credits,net_credits,policy_version)
          VALUES(?,?,?,?,?,?,?,?)`).run(transactionId,raceId,value.sourceKey,value.accountId,value.grossCredits,value.taxCredits,value.netCredits,policyVersion)
        for (const entry of value.entries) db.prepare('INSERT INTO ledger_entries(transaction_id,account,amount) VALUES(?,?,?)').run(transactionId,entry.account,entry.amount)
        db.prepare('UPDATE account_balances SET credits=credits+? WHERE account_id=?').run(value.netCredits,value.accountId)
      }
      for (const notice of notifications) db.prepare(`INSERT INTO notifications(notification_id,race_id,manager_id,kind,payload_json,created_at)
        VALUES(?,?,?,?,?,?)`).run(`${raceId}:${notice.managerId}:${notice.kind}`,raceId,notice.managerId,notice.kind,json(notice.payload),now)
      return { status: 'finalized', result }
    })
  }
  function resultSummary(raceId) {
    const row = db.prepare('SELECT receipt_sha256,result_json,policy_version,finalized_at FROM result_finalizations WHERE race_id=?').get(raceId)
    if (!row) return null
    const classifications = db.prepare('SELECT classification,rank,participant_id,team_id,seconds,points FROM classifications WHERE race_id=? ORDER BY classification,rank').all(raceId)
    const stageResults = db.prepare('SELECT stage_id,rider_id,team_id,status,rank,elapsed_seconds,penalty_seconds FROM stage_results WHERE race_id=? ORDER BY stage_id,rank,rider_id').all(raceId)
    const balances = db.prepare('SELECT account_id,credits,ranking_points FROM account_balances ORDER BY account_id').all()
    const ledger = db.prepare(`SELECT t.source_key,t.account_id,t.gross_credits,t.tax_credits,t.net_credits,l.account,l.amount
      FROM finance_transactions t JOIN ledger_entries l USING(transaction_id) WHERE t.race_id=? ORDER BY t.source_key,l.account`).all(raceId)
    return { receiptSha256: row.receipt_sha256, result: clone(row.result_json), policyVersion: row.policy_version,
      finalizedAt: row.finalized_at, stageResults, classifications, balances, ledger }
  }
  function recoverVerificationJobs() {
    transaction(()=>db.prepare("UPDATE verification_jobs SET status='queued',phase='recovered_after_restart',updated_at=? WHERE status='running'").run(Date.now()))
    return db.prepare("SELECT race_id FROM verification_jobs WHERE status='queued' ORDER BY updated_at,race_id").all().map(row=>row.race_id)
  }
  function claimVerificationJob(raceId, now=Date.now()) {
    return transaction(()=>{
      const job=db.prepare("SELECT * FROM verification_jobs WHERE race_id=? AND status='queued'").get(raceId)
      if(!job)return null
      const campaignRow=db.prepare('SELECT status,evidence_json,evidence_sha256 FROM campaign WHERE race_id=?').get(raceId)
      if(!campaignRow||campaignRow.status!=='completed'||!campaignRow.evidence_json||digest(campaignRow.evidence_json)!==campaignRow.evidence_sha256||
        digest(job.candidate_receipt_json)!==job.candidate_receipt_sha256)throw new Error('Persisted verification inputs failed integrity checks')
      const changed=db.prepare("UPDATE verification_jobs SET status='running',phase='independent_audit_and_replay',attempts=attempts+1,error_code=NULL,failure_class=NULL,updated_at=? WHERE race_id=? AND status='queued'").run(now,raceId)
      if(changed.changes!==1)return null
      return {jobId:job.job_id,raceId,attempts:job.attempts+1,receiptSha256:job.candidate_receipt_sha256,expectedReceiptHash:job.expected_receipt_hash,
        evidenceSha256:job.evidence_sha256,evidence:clone(campaignRow.evidence_json),receipt:clone(job.candidate_receipt_json)}
    })
  }
  function completeVerificationJob({raceId,jobId,receiptSha256,evidenceSha256,receiptHash,now=Date.now()}) {
    return transaction(()=>{
      const job=db.prepare("SELECT status,candidate_receipt_json,candidate_receipt_sha256,expected_receipt_hash,evidence_sha256 FROM verification_jobs WHERE race_id=? AND job_id=?").get(raceId,jobId)
      const campaignRow=db.prepare('SELECT status,evidence_sha256,receipt_json FROM campaign WHERE race_id=?').get(raceId)
      if(!job||job.status!=='running'||!campaignRow||campaignRow.status!=='completed'||campaignRow.receipt_json!==null||
        job.candidate_receipt_sha256!==receiptSha256||job.evidence_sha256!==evidenceSha256||campaignRow.evidence_sha256!==evidenceSha256||
        job.expected_receipt_hash!==receiptHash||digest(job.candidate_receipt_json)!==receiptSha256)
        throw new Error('Independent verification attestation does not match the durable job inputs')
      const updated=db.prepare("UPDATE verification_jobs SET status='verified',phase='complete',error_code=NULL,failure_class=NULL,updated_at=? WHERE race_id=? AND job_id=? AND status='running'").run(now,raceId,jobId)
      if(updated.changes!==1)throw new Error('Verification job completion lost its durable claim')
      const saved=db.prepare('UPDATE campaign SET receipt_json=?,receipt_sha256=?,updated_at=? WHERE race_id=? AND receipt_json IS NULL')
        .run(job.candidate_receipt_json,receiptSha256,now,raceId)
      if(saved.changes!==1)throw new Error('Verified receipt could not be published atomically to the completed campaign')
      return verificationJob(raceId)
    })
  }
  function failVerificationJob({raceId,jobId,errorCode='verification_worker_failed',failureClass='technical_retryable',now=Date.now()}) {
    if(!/^[a-z0-9_]{1,64}$/.test(errorCode))errorCode='independent_verification_failed'
    if(!['technical_retryable','evidence_rejected'].includes(failureClass))throw new Error('Verification failure class is invalid')
    return transaction(()=>{
      const changed=db.prepare("UPDATE verification_jobs SET status='failed',phase='failed',error_code=?,failure_class=?,updated_at=? WHERE race_id=? AND job_id=? AND status='running'")
        .run(errorCode,failureClass,now,raceId,jobId)
      if(changed.changes!==1)throw new Error('Only the active durable verification job may fail')
      return verificationJob(raceId)
    })
  }
  function failQueuedVerificationJob({raceId,errorCode='verification_worker_failed',failureClass='technical_retryable',now=Date.now()}) {
    if(!/^[a-z0-9_]{1,64}$/.test(errorCode))errorCode='verification_worker_failed'
    if(!['technical_retryable','evidence_rejected'].includes(failureClass))throw new Error('Verification failure class is invalid')
    return transaction(()=>{
      const changed=db.prepare("UPDATE verification_jobs SET status='failed',phase='failed',error_code=?,failure_class=?,updated_at=? WHERE race_id=? AND status='queued'")
        .run(errorCode,failureClass,now,raceId)
      if(changed.changes!==1)throw new Error('Only a queued durable verification job may be failed before claim')
      return verificationJob(raceId)
    })
  }
  function retryVerificationJob({raceId,expectedJobId,now=Date.now()}) {
    return transaction(()=>{
      const row=db.prepare('SELECT job_id,status,candidate_receipt_json,candidate_receipt_sha256,expected_receipt_hash,evidence_sha256,failure_class FROM verification_jobs WHERE race_id=?').get(raceId)
      if(!row)throw new Error('Race has no durable verification job')
      if(expectedJobId!==row.job_id)throw new Error('Verification retry references a stale job identity')
      if(['queued','running','verified'].includes(row.status))return {...verificationJob(raceId),duplicate:true}
      if(row.status!=='failed'||row.failure_class!=='technical_retryable')throw new Error('Evidence-rejected verification cannot be retried')
      if(digest(row.candidate_receipt_json)!==row.candidate_receipt_sha256)
        throw new Error('Failed verification candidate receipt digest is invalid')
      const campaignRow=db.prepare('SELECT status,evidence_json,evidence_sha256,receipt_json FROM campaign WHERE race_id=?').get(raceId)
      if(!campaignRow||campaignRow.status!=='completed'||campaignRow.receipt_json!==null||!campaignRow.evidence_json||
        digest(campaignRow.evidence_json)!==campaignRow.evidence_sha256||campaignRow.evidence_sha256!==row.evidence_sha256)
        throw new Error('Failed verification frozen evidence is invalid or already published')
      const changed=db.prepare("UPDATE verification_jobs SET status='queued',phase='retry_queued',error_code=NULL,failure_class=NULL,updated_at=? WHERE race_id=? AND job_id=? AND status='failed' AND failure_class='technical_retryable'")
        .run(now,raceId,row.job_id)
      if(changed.changes!==1)throw new Error('Verification retry lost its durable state transition')
      return {...verificationJob(raceId),duplicate:false}
    })
  }
  function queuedVerificationJobs(){return db.prepare("SELECT race_id FROM verification_jobs WHERE status='queued' ORDER BY updated_at,race_id").all().map(row=>row.race_id)}
  function withdrawalRequest(raceId,eventId){
    const row=db.prepare('SELECT * FROM rider_withdrawal_requests WHERE race_id=? AND event_id=?').get(raceId,eventId)
    return row?{raceId:row.race_id,eventId:row.event_id,managerId:row.manager_id,teamId:row.team_id,riderId:row.rider_id,reason:row.reason,
      requestSha256:row.request_sha256,applicationTick:row.application_tick,status:row.status,appliedTick:row.applied_tick}:null
  }

  return Object.freeze({ db, path: databasePath, close: () => db.close(), transaction,
    createManager, createManagers, managerByUsername, managerById, managers, managerBalance, verifyPassword, createSession, sessionManager, deleteSession,
    saveCampaign, freezeCampaignEvidence, campaign, campaignsForTour, copyTourPreparation, updatePreparation, claimWorker, assertWorker, releaseWorker, persistTransition,
    campaignControl, tourCampaignsForSummary, eventBounds, insertCommand, pendingCommands, commandsAtTick, commandsForManager, commandHistory, readEvents, tickEvidence, recordEvents, commandSequenceState, updateCommandAck, aiDecisionTrace,
    verificationJob, recoverVerificationJobs, claimVerificationJob, completeVerificationJob, failVerificationJob, failQueuedVerificationJob, retryVerificationJob,
    queuedVerificationJobs, finalizeRace, resultSummary,withdrawalRequest,
    persistenceDiagnostics: () => ({ ...persistenceMetrics }) })
}

export const playableStoreDigest = value => digest(json(value))
