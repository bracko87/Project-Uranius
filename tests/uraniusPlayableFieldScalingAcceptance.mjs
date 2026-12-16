import assert from 'node:assert/strict'
import { mkdir, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const base=join(root,'.uranius-local',`field-scale-acceptance-${randomUUID()}`)
await mkdir(base,{recursive:true})
const request=async(address,path,{method='GET',cookie,body}={})=>{
  const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})})
  const value=await response.json()
  return {status:response.status,value,cookie:response.headers.get('set-cookie')?.split(';')[0]??null}
}
const databaseFootprint=async path=>{let total=0;for(const suffix of ['','-wal','-shm'])try{total+=(await stat(path+suffix)).size}catch{};return total}
const fields=process.argv.includes('--tour-only')?[]:[20,50,100,150,200]
const measurements=[]
let server
try{
  for(const fieldSize of fields){
    const startedAt=performance.now(),sample={heapUsed:0,rss:0},serverStarted=performance.now(),fieldDb=join(base,String(fieldSize),'sandbox.sqlite')
    server=await startPlayableSandboxServer({port:0,databasePath:fieldDb,webRoot:join(root,'.uranius-local','web'),
      scenarioName:'quick-ai',opponentMode:'ai',fieldSize,playbackIntervalMs:0,log:()=>{}})
    const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
    const login=await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
    assert.equal(login.status,200)
    let state=(await request(server.address,'/api/state',{cookie:login.cookie})).value
    assert.equal(state.race.fieldSize,fieldSize)
    assert.equal(state.race.teamCount,fieldSize/10)
    assert.equal(state.identity.squad.length,10)
    assert.equal((await request(server.address,'/api/prepare',{method:'POST',cookie:login.cookie,body:{riderIds:state.identity.squad.map(row=>row.riderId)}})).status,200)
    assert.equal((await request(server.address,'/api/start',{method:'POST',cookie:login.cookie,body:{}})).status,200)
    let completed=null,ticks=0,apiBytes=0,apiMs=0,terminalTickRequestMs=null,terminalPersistenceMs=null,terminalReceiptSerializationMs=null
    while(ticks<160){
      const readStarted=performance.now(),read=await request(server.address,'/api/state',{cookie:login.cookie})
      apiMs+=performance.now()-readStarted;apiBytes+=Buffer.byteLength(JSON.stringify(read.value));assert.equal(read.status,200)
      state=read.value
      sample.heapUsed=Math.max(sample.heapUsed,process.memoryUsage().heapUsed)
      sample.rss=Math.max(sample.rss,process.memoryUsage().rss)
      const beforeTerminalDiagnostics=server.diagnostics(),tickStarted=performance.now(),tick=await request(server.address,'/api/tick',{method:'POST',cookie:login.cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
      apiMs+=performance.now()-tickStarted;apiBytes+=Buffer.byteLength(JSON.stringify(tick.value));assert.equal(tick.status,200,JSON.stringify(tick.value))
      if(tick.value.completed){terminalTickRequestMs=+(performance.now()-tickStarted).toFixed(2);const after=server.diagnostics()
        terminalPersistenceMs=+(after.execution.transitionPersistenceMs-beforeTerminalDiagnostics.execution.transitionPersistenceMs).toFixed(2)
        terminalReceiptSerializationMs=+(after.persistence.receiptSerializationMs-beforeTerminalDiagnostics.persistence.receiptSerializationMs).toFixed(2)}
      ticks++;completed=tick.value
      if(completed.completed)break
    }
    assert.equal(completed?.completed,true,`${fieldSize}-rider short BK6 race completes within 160 ticks`)
    const physicalCompletionAt=performance.now(),verificationDeadline=Date.now()+60_000;let verificationState=null,maximumStatePollMs=0
    while(Date.now()<verificationDeadline){
      const pollStarted=performance.now(),poll=await request(server.address,'/api/state',{cookie:login.cookie})
      maximumStatePollMs=Math.max(maximumStatePollMs,performance.now()-pollStarted);assert.equal(poll.status,200)
      verificationState=poll.value;sample.heapUsed=Math.max(sample.heapUsed,process.memoryUsage().heapUsed);sample.rss=Math.max(sample.rss,process.memoryUsage().rss)
      if(verificationState.verification?.status==='verified')break
      if(verificationState.verification?.status==='failed')assert.fail(`independent verification failed: ${JSON.stringify(verificationState.verification)}`)
      await new Promise(resolve=>setTimeout(resolve,10))
    }
    assert.equal(verificationState?.verification?.status,'verified',`${fieldSize}-rider results wait for independent audit and replay`)
    const auditMetricDeadline=Date.now()+1_000
    while(!server.diagnostics().verification[verificationState.race.raceId]&&Date.now()<auditMetricDeadline)
      await new Promise(resolve=>setTimeout(resolve,1))
    const auditMetrics=server.diagnostics().verification[verificationState.race.raceId]
    assert.ok(auditMetrics,'worker reports measured independent audit/replay duration')
    const receipt=server.readRuntime().owner.readVerifiedReceipt()
    assert.ok(receipt,`${fieldSize}-rider BK6 receipt is independently audited and replay verified`)
    assert.ok(Array.isArray(receipt.classification))
    assert.equal(receipt.classification.length,fieldSize)
    assert.equal(new Set(receipt.classification.map(row=>row.riderId)).size,fieldSize)
    const tacticalRecords=receipt.tacticalCommands?.records??[]
    assert.ok(tacticalRecords.some(row=>row.ownerId==='00000000-0000-4000-8000-000000009002'&&row.outcome.status==='applied'),
      'at least one deterministic AI tactical action is independently accepted by BK6')
    const campaign=server.readCampaign(),receiptBytes=Buffer.byteLength(JSON.stringify(receipt)),checkpointBytes=Buffer.byteLength(JSON.stringify(campaign.checkpoint))
    measurements.push({fieldSize,teams:fieldSize/10,ticks,generationAndExecutionThroughFinishMs:+(physicalCompletionAt-serverStarted).toFixed(1),
      wallThroughVerificationMs:+(performance.now()-startedAt).toFixed(1),raceToPhysicalFinishMs:+(physicalCompletionAt-startedAt).toFixed(1),receiptBytes,checkpointBytes,sampledPeakRssMiB:+(sample.rss/1024/1024).toFixed(1),
      sampledPeakHeapMiB:+(sample.heapUsed/1024/1024).toFixed(1),stateAndTickSyncBytes:apiBytes,stateAndTickSyncMs:+apiMs.toFixed(1),
      terminalTickRequestMs,terminalPersistenceMs,terminalReceiptSerializationMs,
      terminalReceiptHashMs:+server.diagnostics().persistence.receiptHashMs.toFixed(2),
      auditAndReplayAfterPhysicalFinishMs:+(performance.now()-physicalCompletionAt).toFixed(2),
      auditAndReplayWorkerMs:+auditMetrics.auditAndReplayMs.toFixed(2),
      maximumStatePollMs:+maximumStatePollMs.toFixed(2),verificationAttempts:verificationState.verification.attempts,
      databaseAndWalBytes:await databaseFootprint(fieldDb),
      classifiedRiders:receipt.classification.length,aiCommandsApplied:tacticalRecords.filter(row=>row.ownerId==='00000000-0000-4000-8000-000000009002'&&row.outcome.status==='applied').length})
    console.log(`PASS ${fieldSize}-rider / 4 km audited BK6 AI race: ${ticks} ticks, ${receipt.classification.length} classified`)
    await server.close();server=null
  }
  const tourStarted=performance.now()
  server=await startPlayableSandboxServer({port:0,databasePath:join(base,'tour-50','sandbox.sqlite'),webRoot:join(root,'.uranius-local','web'),
    scenarioName:'tour3',opponentMode:'ai',fieldSize:50,playbackIntervalMs:0,log:()=>{}})
  const tourCredentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
  let tourCookie=(await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:tourCredentials['manager-a']}})).cookie
  let recoveryMeasurements={checkpointBytes:0,restartMs:0}
  for(let stage=1;stage<=3;stage++){
    let state=(await request(server.address,'/api/state',{cookie:tourCookie})).value
    assert.equal(state.race.stageNumber,stage);assert.equal(state.race.fieldSize,50)
    if(stage===1){assert.equal((await request(server.address,'/api/prepare',{method:'POST',cookie:tourCookie,body:{riderIds:state.identity.squad.map(row=>row.riderId)}})).status,200)}
    else assert.equal(state.race.status,'prepared','AI and human selections carry forward from classified stage finishers')
    assert.equal((await request(server.address,'/api/start',{method:'POST',cookie:tourCookie})).status,200)
    if(stage===2){
      for(let index=0;index<2;index++){state=(await request(server.address,'/api/state',{cookie:tourCookie})).value
        assert.equal((await request(server.address,'/api/tick',{method:'POST',cookie:tourCookie,body:{expectedStateVersion:state.snapshot.stateVersion}})).status,200)}
      recoveryMeasurements.checkpointBytes=Buffer.byteLength(JSON.stringify(server.readCampaign().checkpoint))
      await server.close();server=null
      const restartStarted=performance.now()
      server=await startPlayableSandboxServer({port:0,databasePath:join(base,'tour-50','sandbox.sqlite'),webRoot:join(root,'.uranius-local','web'),
        scenarioName:'tour3',opponentMode:'ai',fieldSize:50,playbackIntervalMs:0,log:()=>{}})
      recoveryMeasurements.restartMs=+(performance.now()-restartStarted).toFixed(1)
      tourCookie=(await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:tourCredentials['manager-a']}})).cookie
      state=(await request(server.address,'/api/state',{cookie:tourCookie})).value
      assert.equal(state.race.stageNumber,2);assert.equal(state.race.status,'running');assert.ok(state.snapshot.completedTicks>=2)
    }
    let completed=null
    for(let index=0;index<80;index++){
      state=(await request(server.address,'/api/state',{cookie:tourCookie})).value
      const step=await request(server.address,'/api/tick',{method:'POST',cookie:tourCookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
      assert.equal(step.status,200,JSON.stringify(step.value));completed=step.value;if(completed.completed)break
    }
    assert.equal(completed?.completed,true,`50-rider AI tour stage ${stage} passes audited completion`)
    const progressionDeadline=Date.now()+20_000
    let progressed=(await request(server.address,'/api/state',{cookie:tourCookie})).value
    while(Date.now()<progressionDeadline&&(stage<3?progressed.race.stageNumber===stage:!progressed.tour.complete)){
      await new Promise(resolve=>setTimeout(resolve,20));progressed=(await request(server.address,'/api/state',{cookie:tourCookie})).value
    }
    assert.ok(stage<3?progressed.race.stageNumber===stage+1:progressed.tour.complete,
      `stage ${stage} progression waits for verified finalization before continuing`)
  }
  const tourState=(await request(server.address,'/api/state',{cookie:tourCookie})).value
  assert.equal(tourState.tour.complete,true);assert.equal(tourState.tour.stageResults.length,3);assert.ok(tourState.tour.general.length>=3)
  const stageRows=server.store.campaignsForTour(tourState.tour.tourId)
  assert.ok(stageRows.every(row=>Object.values(row.preparation.selections).filter(selection=>selection.length>0).length===5))
  assert.ok(stageRows.every(row=>server.store.commandHistory(row.raceId).some(command=>command.teamId!=='00000000-0000-4000-8000-000000009101'&&command.status==='applied')))
  const stageNonfinishers=stageRows.map(row=>{const results=server.store.resultSummary(row.raceId).stageResults;return {stage:row.schedule.stageNumber,
    otl:results.filter(result=>result.status==='otl').length,dnf:results.filter(result=>result.status==='dnf').length,
    starters:row.evidence.stage.riders.length,finishers:results.filter(result=>result.status==='finished').length}})
  console.log(`PASS 50-rider one-manager AI tour: 3 audited stages, stage-2 restart recovery, ${tourState.tour.general.length} cumulative GC riders`)
  console.log(`TOUR50_RESULTS ${JSON.stringify({stages:3,fieldSize:50,totalMs:+(performance.now()-tourStarted).toFixed(1),restartMs:recoveryMeasurements.restartMs,
    restoredCheckpointBytes:recoveryMeasurements.checkpointBytes,finalGcRiders:tourState.tour.general.length,stageNonfinishers})}`)
  console.log(`FIELD_SCALE_RESULTS ${JSON.stringify(measurements)}`)
}finally{
  await server?.close()
  await rm(base,{recursive:true,force:true})
}
