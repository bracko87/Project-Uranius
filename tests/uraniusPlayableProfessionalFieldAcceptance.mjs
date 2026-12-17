import assert from 'node:assert/strict'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url))),webRoot=join(root,'.uranius-local','web')
const requestedField=Number(process.env.URANIUS_STRESS_FIELD_SIZE??0)
const candidates=new Map([[100,150],[150,160],[200,180]])
assert.ok(candidates.has(requestedField),'set URANIUS_STRESS_FIELD_SIZE to 100, 150, or 200')
const distanceKm=Number(process.env.URANIUS_STRESS_DISTANCE_KM??candidates.get(requestedField))
assert.equal(distanceKm,candidates.get(requestedField),'distance must match the requested progressive field fixture')
const deadlineMs=45*60_000,maxDatabaseBytes=4*1024**3,maxRssBytes=4*1024**3
const base=join(root,'.uranius-local',`professional-field-${requestedField}-${randomUUID()}`),databasePath=join(base,'sandbox.sqlite')
const preserveEvidence=process.env.URANIUS_STRESS_PRESERVE_EVIDENCE==='1'
await mkdir(base,{recursive:true})
if(preserveEvidence)console.log(`PROFESSIONAL_FIELD_EVIDENCE_DIRECTORY ${base}`)
let server
const request=async(address,path,{method='GET',cookie,body}={})=>{
  const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})})
  const value=await response.json()
  return {status:response.status,value,cookie:response.headers.get('set-cookie')?.split(';')[0]??null}
}
const databaseFootprint=async()=>{
  let total=0
  for(const suffix of ['', '-wal', '-shm'])try{total+=(await stat(databasePath+suffix)).size}catch{}
  return total
}
const startServer=()=>startPlayableSandboxServer({port:0,databasePath,webRoot,scenarioName:'mixed',requestedDistance:String(distanceKm),
  opponentMode:'ai',fieldSize:requestedField,playbackIntervalMs:0,workerLeaseMs:300_000,log:()=>{}})
try{
  const raceStarted=performance.now(),memory={rss:process.memoryUsage().rss,heap:process.memoryUsage().heapUsed}
  server=await startServer()
  const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
  let login=await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
  assert.equal(login.status,200)
  let cookie=login.cookie
  let state=(await request(server.address,'/api/state',{cookie})).value
  assert.equal(state.race.fieldSize,requestedField);assert.equal(state.race.distanceKm,distanceKm)
  assert.equal(state.race.opponentMode,'ai')
  assert.equal(state.identity.squad.length,10,'human manager controls only its own ten riders')
  assert.equal((await request(server.address,'/api/prepare',{method:'POST',cookie,body:{riderIds:state.identity.squad.map(row=>row.riderId)}})).status,200)
  assert.equal((await request(server.address,'/api/start',{method:'POST',cookie,body:{}})).status,200)
  state=(await request(server.address,'/api/state',{cookie})).value
  let version=state.snapshot.stateVersion,completed=null,ticks=0,eventCursor=0,eventBytes=0,pollMs=0
  let restart=null,restarted=false
  let terminalTickRequestMs,terminalPersistenceMs,physicalFinishMs,maximumStatePollMs=0
  while(!completed?.completed){
    assert.ok(performance.now()-raceStarted<deadlineMs,`complete ${requestedField}-rider stage within 45 minutes (elapsed ${Math.round(performance.now()-raceStarted)}ms, tick ${ticks})`)
    const tickStart=performance.now(),before=server.diagnostics().execution.transitionPersistenceMs
    let tick=await request(server.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:version}})
    if(tick.status===409&&tick.value.error==='stale_tick_request'){
      state=(await request(server.address,'/api/state',{cookie})).value;version=state.snapshot.stateVersion
      tick=await request(server.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:version}})
    }
    assert.equal(tick.status,200,JSON.stringify(tick.value));completed=tick.value;version=tick.value.stateVersion;ticks++
    if(completed.completed){
      physicalFinishMs=performance.now()-raceStarted
      terminalTickRequestMs=performance.now()-tickStart
      terminalPersistenceMs=server.diagnostics().execution.transitionPersistenceMs-before
    }
    const usage=process.memoryUsage();memory.rss=Math.max(memory.rss,usage.rss);memory.heap=Math.max(memory.heap,usage.heapUsed)
    const dbBytes=await databaseFootprint()
    assert.ok(dbBytes<=maxDatabaseBytes,`local SQLite files exceeded 4 GiB budget (${dbBytes} bytes)`)
    assert.ok(memory.rss<=maxRssBytes,`sampled process RSS exceeded 4 GiB (${memory.rss} bytes)`)
    if(ticks%25===0||completed.completed){
      const beforePoll=performance.now(),poll=await request(server.address,`/api/poll?afterSequence=${eventCursor}`,{cookie})
      pollMs+=performance.now()-beforePoll;assert.equal(poll.status,200)
      eventBytes+=Buffer.byteLength(JSON.stringify(poll.value));eventCursor=poll.value.cursor
      console.log(`PROGRESS field=${requestedField} distance=${distanceKm}km ticks=${ticks} dbMiB=${(dbBytes/1048576).toFixed(1)} rssMiB=${(memory.rss/1048576).toFixed(1)}`)
    }
    assert.ok(ticks<2500,'fixture remains within the normal bounded 30-second BK6 tick progression')
    if(!restarted&&ticks>=Math.floor(distanceKm*2.35)){
      state=(await request(server.address,'/api/state',{cookie})).value
      const beforeRestart=state.snapshot.completedTicks,checkpointBytes=Buffer.byteLength(JSON.stringify(server.readCampaign().checkpoint))
      assert.equal(beforeRestart,ticks,'restart boundary uses the latest server-authoritative tick')
      assert.equal(server.store.tickEvidence(state.race.raceId).length,beforeRestart)
      await server.close();server=null
      const restartStarted=performance.now();server=await startServer()
      login=await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
      assert.equal(login.status,200);cookie=login.cookie
      state=(await request(server.address,'/api/state',{cookie})).value
      assert.equal(state.race.status,'running');assert.equal(state.snapshot.completedTicks,beforeRestart)
      assert.equal(server.store.tickEvidence(state.race.raceId).length,beforeRestart)
      assert.equal(server.readCampaign().checkpoint.storageVersion,'043BL6_tick_archive_checkpoint_v1',
        'restart retains the verified archive reference instead of persisting the expanded audit history')
      assert.equal(server.readCampaign().checkpoint.tickCount,beforeRestart)
      restart={recoveredAtMs:+(performance.now()-restartStarted).toFixed(1),checkpointBytes,restoredTick:beforeRestart};restarted=true
    }
  }
  assert.ok(restarted,'race completed with an actual mid-race process restart')
  const verificationDeadline=performance.now()+3600000
  do{
    const pollStart=performance.now(),poll=await request(server.address,'/api/state',{cookie})
    maximumStatePollMs=Math.max(maximumStatePollMs,performance.now()-pollStart)
    assert.equal(poll.status,200)
    state=poll.value
    assert.notEqual(state.verification?.status,'failed',JSON.stringify(state.verification))
    const usage=process.memoryUsage()
    memory.rss=Math.max(memory.rss,usage.rss);memory.heap=Math.max(memory.heap,usage.heapUsed)
    assert.ok(memory.rss<=maxRssBytes,'audit exceeded memory budget')
    if(state.verification?.status==='verified'&&state.finalResults)break
    await new Promise(resolve=>setTimeout(resolve,100))
  }while(performance.now()<verificationDeadline)
  assert.equal(state.verification?.status,'verified')
  assert.ok(state.finalResults)
  const auditAndReplayMs=server.diagnostics().verification[state.race.raceId]?.auditAndReplayMs
  assert.ok(Number.isFinite(auditAndReplayMs))
  const receipt=server.readRuntime().owner.readVerifiedReceipt()
  assert.ok(receipt,'standard BK6 independent audit and mandatory deterministic replay complete')
  assert.equal(receipt.classification.length,requestedField)
  assert.equal(new Set(receipt.classification.map(row=>row.riderId)).size,requestedField)
  const campaign=server.readCampaign(),result=server.store.resultSummary(campaign.raceId),storedTicks=server.store.tickEvidence(campaign.raceId)
  assert.equal(campaign.checkpoint.storageVersion,'043BL6_tick_archive_checkpoint_v1',
    'playable race checkpoints reference the separately persisted complete tick journal')
  assert.equal(campaign.checkpoint.checkpoint.runtime.ticks.length,0,'checkpoint does not duplicate prior movement history')
  assert.equal(campaign.checkpoint.tickCount,ticks-1,'completed race retains only the last resumable pre-finish checkpoint')
  assert.equal(storedTicks.length,ticks,'all completed physical ticks have durable hash-verified records')
  const applied=server.store.commandHistory(campaign.raceId).filter(row=>row.status==='applied')
  assert.ok(applied.length>0,'AI tactical actions use the accepted command path')
  const footprint=await databaseFootprint(),diagnostics=server.diagnostics(),execution=diagnostics.execution
  const journalBytes=server.store.db.prepare('SELECT COALESCE(SUM(length(tick_json)),0) AS bytes FROM race_tick_evidence WHERE race_id=?').get(campaign.raceId).bytes
  const events=server.store.readEvents(campaign.raceId,0),eventJournalBytes=server.store.db.prepare('SELECT COALESCE(SUM(length(payload_json)),0) AS bytes FROM race_events WHERE race_id=?').get(campaign.raceId).bytes
  const report={physicalFinishMs,terminalTickRequestMs,terminalPersistenceMs,maximumStatePollMs,auditAndReplayMs,fieldSize:requestedField,teamCount:requestedField/10,distanceKm,raceId:campaign.raceId,ticks,classifiedRiders:receipt.classification.length,
    otl:result.stageResults.filter(row=>row.status==='otl').length,dnf:result.stageResults.filter(row=>row.status==='dnf').length,
    splits:receipt.ticks.reduce((n,tick)=>n+(tick.separations?.length??0),0),contacts:receipt.ticks.reduce((n,tick)=>n+(tick.contacts?.length??0),0),
    incidents:receipt.incidentEvents?.length??0,aiCommandsApplied:applied.length,receiptBytes:Buffer.byteLength(JSON.stringify(receipt)),
    journalBytes,eventRows:events.length,eventJournalBytes,eventResponseBytes:eventBytes,pollTotalMs:+pollMs.toFixed(1),
    checkpointBytes:Buffer.byteLength(JSON.stringify(campaign.checkpoint)),restart,
    databaseAndWalBytes:footprint,generationAndPlayMs:+(performance.now()-raceStarted).toFixed(1),
    bk6TickCallAverageMs:+(execution.physicalTickMs/Math.max(1,execution.ticks)).toFixed(2),
    bk6TickCallPeakMs:execution.maximumPhysicalTickMs,tickApiPeakMs:execution.maximumTickApiMs,
    checkpointGenerationMs:+execution.checkpointGenerationMs.toFixed(1),transitionPersistenceMs:+execution.transitionPersistenceMs.toFixed(1),
    sampledPeakRssMiB:+(memory.rss/1048576).toFixed(1),sampledPeakHeapMiB:+(memory.heap/1048576).toFixed(1),
    completedReceiptSha256:campaign.receiptSha256,physicalReceiptHash:receipt.hash,
    evidenceDirectory:preserveEvidence?base:null}
  assert.equal(footprint<=maxDatabaseBytes,true)
  if(preserveEvidence)await writeFile(join(base,'acceptance-result.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.log(`PASS professional-sized playable BK6 race: ${requestedField} riders / ${distanceKm} km, audited and recovered`)
  console.log(`PROFESSIONAL_FIELD_RESULT ${JSON.stringify(report)}`)
}finally{
  await server?.close()
  if(!preserveEvidence)await rm(base,{recursive:true,force:true})
}
