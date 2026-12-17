import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=process.cwd(),dbPath=join(root,'.uranius-local','async-verification-tests',randomUUID(),'.uranius-local','sandbox.sqlite')
const cookieOf=response=>response.headers.get('set-cookie').split(';',1)[0]
async function request(base,path,{method='GET',cookie,body}={}){
  const response=await fetch(`${base}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})})
  const data=await response.json();return {response,data}
}
const pause=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds))

test('completed race verification is durable, backgrounded, restartable and gates results and settlement',async t=>{
  let app=await startPlayableSandboxServer({port:0,databasePath:dbPath,scenarioName:'quick-ai',opponentMode:'ai',verificationWorkerTestDelayMs:1_500,log:()=>{}})
  t.after(async()=>{if(app)await app.close()})
  const credentials=Object.fromEntries(app.credentials.map(row=>[row.username,row.password]))
  const login=async base=>{const {response}=await request(base,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
    assert.equal(response.status,200);return cookieOf(response)}
  let cookie=await login(app.address),state=(await request(app.address,'/api/state',{cookie})).data
  await request(app.address,'/api/prepare',{method:'POST',cookie,body:{riderIds:state.identity.squad.slice(0,2).map(row=>row.riderId)}})
  assert.equal((await request(app.address,'/api/start',{method:'POST',cookie,body:{}})).response.status,200)
  let tick=0
  while(tick<100){
    state=(await request(app.address,'/api/state',{cookie})).data
    const result=await request(app.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
    assert.equal(result.response.status,200,JSON.stringify(result.data));tick++
    if(result.data.completed)break
  }
  const completed=app.readCampaign()
  assert.equal(completed.status,'completed');assert.equal(completed.receipt,null)
  const claimDeadline=Date.now()+5_000
  while(app.store.verificationJob(completed.raceId)?.status==='queued'&&Date.now()<claimDeadline)await pause(10)
  assert.equal(app.store.verificationJob(completed.raceId).status,'running')
  assert.equal(app.store.resultSummary(completed.raceId),null,'unverified race must have no result or settlement rows')
  const responsiveStarted=Date.now()
  const pendingState=await request(app.address,'/api/state',{cookie})
  assert.equal(pendingState.response.status,200);assert.equal(pendingState.data.verification.status,'running')
  assert.ok(Date.now()-responsiveStarted<500,'browser state request should remain responsive while the audit worker is busy')
  const duplicateTick=await request(app.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:pendingState.data.snapshot.stateVersion}})
  assert.equal(duplicateTick.response.status,409,'completed race cannot enqueue a second verification job')
  assert.equal(app.store.verificationJob(completed.raceId).jobId,completed.verificationJob.jobId)
  assert.throws(()=>app.store.finalizeRace({raceId:completed.raceId,receiptSha256:'0'.repeat(64),result:{},policyVersion:'synthetic_test_v1',
    stageResults:[],classifications:[],rankings:[],transactions:[],notifications:[]}),/persisted completed race receipt/)

  const abandonedAddress=app.address
  await app.close();app=null
  app=await startPlayableSandboxServer({port:0,databasePath:dbPath,scenarioName:'quick-ai',opponentMode:'ai',log:()=>{}})
  cookie=await login(app.address)
  const deadline=Date.now()+15_000
  let recovered=(await request(app.address,'/api/state',{cookie})).data
  while((recovered.verification?.status!=='verified'||!recovered.finalResults)&&Date.now()<deadline){await pause(25);recovered=(await request(app.address,'/api/state',{cookie})).data}
  assert.equal(recovered.race.status,'completed')
  assert.equal(recovered.verification.status,'verified')
  assert.ok(recovered.finalResults,'verified result should be finalized after resumed audit succeeds')
  assert.equal(recovered.finalResults.result.authority.official,false)
  assert.equal(app.readCampaign().receiptSha256,app.readCampaign().verificationJob.receiptSha256)
  assert.equal(app.store.resultSummary(completed.raceId).receiptSha256,app.readCampaign().receiptSha256)
  assert.notEqual(abandonedAddress,app.address)
})

test('failed independent verification remains visible and blocks result publication and settlement',async t=>{
  const failedDb=join(root,'.uranius-local','async-verification-failure-tests',randomUUID(),'.uranius-local','sandbox.sqlite')
  let app=await startPlayableSandboxServer({port:0,databasePath:failedDb,scenarioName:'quick-ai',opponentMode:'ai',verificationWorkerTestDelayMs:2_000,log:()=>{}})
  t.after(async()=>{if(app)await app.close()})
  const credentials=Object.fromEntries(app.credentials.map(row=>[row.username,row.password]))
  const login=async base=>{const {response}=await request(base,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
    assert.equal(response.status,200);return cookieOf(response)}
  let cookie=await login(app.address),state=(await request(app.address,'/api/state',{cookie})).data
  await request(app.address,'/api/prepare',{method:'POST',cookie,body:{riderIds:state.identity.squad.slice(0,2).map(row=>row.riderId)}})
  await request(app.address,'/api/start',{method:'POST',cookie,body:{}})
  for(let tick=0;tick<100;tick++){
    state=(await request(app.address,'/api/state',{cookie})).data
    const result=await request(app.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
    assert.equal(result.response.status,200,JSON.stringify(result.data));if(result.data.completed)break
  }
  const raceId=app.readCampaign().raceId,claimDeadline=Date.now()+5_000
  while(app.store.verificationJob(raceId)?.status==='queued'&&Date.now()<claimDeadline)await pause(10)
  assert.equal(app.store.verificationJob(raceId).status,'running')
  await app.close();app=null
  const database=new DatabaseSync(failedDb)
  try{
    const row=database.prepare('SELECT candidate_receipt_json FROM verification_jobs WHERE race_id=?').get(raceId)
    const forged=JSON.parse(row.candidate_receipt_json);forged.classification[0].rank=999
    const receiptJson=JSON.stringify(forged),receiptSha256=createHash('sha256').update(receiptJson,'utf8').digest('hex')
    database.prepare('UPDATE verification_jobs SET candidate_receipt_json=?,candidate_receipt_sha256=? WHERE race_id=?').run(receiptJson,receiptSha256,raceId)
  }finally{database.close()}
  app=await startPlayableSandboxServer({port:0,databasePath:failedDb,scenarioName:'quick-ai',opponentMode:'ai',log:()=>{}})
  cookie=await login(app.address)
  const deadline=Date.now()+15_000
  state=(await request(app.address,'/api/state',{cookie})).data
  while(state.verification?.status!=='failed'&&Date.now()<deadline){await pause(20);state=(await request(app.address,'/api/state',{cookie})).data}
  assert.equal(state.verification.status,'failed')
  assert.equal(state.verification.failureClass,'evidence_rejected','a failed physical audit is permanent and cannot enter the retry path')
  assert.equal(state.race.status,'completed')
  assert.equal(state.finalResults,null)
  assert.equal(app.readCampaign().receipt,null)
  assert.equal(app.store.resultSummary(raceId),null)
  const retry=await request(app.address,'/api/verification/retry',{method:'POST',cookie,body:{expectedJobId:state.verification.jobId}})
  assert.equal(retry.response.status,409,'tampered physical evidence is explicitly non-retryable')
  assert.equal(retry.data.error,'evidence_rejected')
})

for(const beforeClaim of [false,true])test(`technical failure ${beforeClaim?'before':'after'} claim retries after restart without duplicate settlement`,async t=>{
  const retryDb=join(root,'.uranius-local','async-verification-retry-tests',randomUUID(),'.uranius-local','sandbox.sqlite')
  let app=await startPlayableSandboxServer({port:0,databasePath:retryDb,scenarioName:'quick-ai',opponentMode:'ai',
    verificationWorkerFailFirstAttemptForAcceptance:!beforeClaim,verificationWorkerFailBeforeClaimForAcceptance:beforeClaim,log:()=>{}})
  t.after(async()=>{if(app)await app.close()})
  const credentials=Object.fromEntries(app.credentials.map(row=>[row.username,row.password]))
  const login=async(base,username='manager-a')=>{const {response}=await request(base,'/api/login',{method:'POST',body:{username,password:credentials[username]}})
    assert.equal(response.status,200);return cookieOf(response)}
  let cookie=await login(app.address),state=(await request(app.address,'/api/state',{cookie})).data
  await request(app.address,'/api/prepare',{method:'POST',cookie,body:{riderIds:state.identity.squad.slice(0,2).map(row=>row.riderId)}})
  assert.equal((await request(app.address,'/api/start',{method:'POST',cookie,body:{}})).response.status,200)
  for(let tick=0;tick<100;tick++){
    state=(await request(app.address,'/api/state',{cookie})).data
    const result=await request(app.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
    assert.equal(result.response.status,200,JSON.stringify(result.data));if(result.data.completed)break
  }
  const raceId=app.readCampaign().raceId,failedBy=Date.now()+10_000
  state=(await request(app.address,'/api/state',{cookie})).data
  while(state.verification?.status!=='failed'&&Date.now()<failedBy){await pause(20);state=(await request(app.address,'/api/state',{cookie})).data}
  assert.equal(state.verification.status,'failed')
  assert.equal(state.verification.failureClass,'technical_retryable')
  assert.equal(app.store.resultSummary(raceId),null,'technical failure still blocks all result publication')
  assert.equal(state.verification.attempts,beforeClaim?0:1)
  const jobId=state.verification.jobId
  await app.close();app=null
  app=await startPlayableSandboxServer({port:0,databasePath:retryDb,scenarioName:'quick-ai',opponentMode:'ai',log:()=>{}})
  cookie=await login(app.address)
  const unauthorizedCookie=await login(app.address,'manager-b')
  const unauthorized=await request(app.address,'/api/verification/retry',{method:'POST',cookie:unauthorizedCookie,body:{expectedJobId:jobId}})
  assert.equal(unauthorized.response.status,403,'AI-owned team manager cannot retry another team race finalization')
  const deadline=Date.now()+10_000
  let queued=await request(app.address,'/api/verification/retry',{method:'POST',cookie,body:{expectedJobId:jobId}})
  assert.equal(queued.response.status,200,JSON.stringify(queued.data));assert.equal(queued.data.accepted,true)
  const repeated=await request(app.address,'/api/verification/retry',{method:'POST',cookie,body:{expectedJobId:jobId}})
  assert.equal(repeated.response.status,200);assert.equal(repeated.data.duplicate,true,'repeated requests reuse the same job')
  assert.equal(repeated.data.verification.jobId,jobId)
  state=(await request(app.address,'/api/state',{cookie})).data
  // The verifier commits before the server publishes the settlement. Wait for both.
  while((state.verification?.status!=='verified'||!state.finalResults)&&Date.now()<deadline){await pause(20);state=(await request(app.address,'/api/state',{cookie})).data}
  assert.equal(state.verification.status,'verified')
  assert.equal(state.verification.attempts,beforeClaim?1:2,'retry reran the mandatory verifier once after the first technical attempt')
  assert.ok(state.finalResults)
  const settlement=app.store.resultSummary(raceId),ledgerRows=settlement.ledger.length,balance=app.store.managerBalance(state.identity.teamId)
  const afterVerified=await request(app.address,'/api/verification/retry',{method:'POST',cookie,body:{expectedJobId:jobId}})
  assert.equal(afterVerified.response.status,200);assert.equal(afterVerified.data.duplicate,true)
  assert.equal(app.store.resultSummary(raceId).ledger.length,ledgerRows,'retry after verification cannot duplicate settlement')
  assert.deepEqual(app.store.managerBalance(state.identity.teamId),balance)
})
