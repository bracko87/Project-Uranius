import assert from 'node:assert/strict'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const distanceKm=Number(process.env.URANIUS_ITT_DISTANCE_KM),fieldSize=Number(process.env.URANIUS_ITT_FIELD_SIZE)
assert.ok([20,40].includes(distanceKm),'URANIUS_ITT_DISTANCE_KM must be 20 or 40')
assert.ok([20,50,100,150,200].includes(fieldSize),'URANIUS_ITT_FIELD_SIZE must be 20, 50, 100, 150 or 200')
const deadlineMs=45*60_000,maxRssBytes=4*1024**3,maxDatabaseBytes=4*1024**3
const evidenceDir=join(root,'.uranius-local',`professional-itt-${distanceKm}km-${fieldSize}r-${randomUUID()}`)
const databasePath=join(evidenceDir,'.uranius-local','sandbox.sqlite')
const preserve=process.env.URANIUS_ITT_PRESERVE_EVIDENCE==='1'
await mkdir(join(evidenceDir,'.uranius-local'),{recursive:true})
if(preserve)console.log(`PROFESSIONAL_ITT_EVIDENCE_DIRECTORY ${evidenceDir}`)
const request=async(address,path,{method='GET',cookie,body}={})=>{
  const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})})
  const value=await response.json();return {status:response.status,value,cookie:response.headers.get('set-cookie')?.split(';')[0]??null}
}
const footprint=async()=>{let bytes=0;for(const suffix of ['','-wal','-shm'])try{bytes+=(await stat(databasePath+suffix)).size}catch{};return bytes}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
let server
try{
  const started=performance.now(),memory={rss:process.memoryUsage().rss,heap:process.memoryUsage().heapUsed}
  server=await startPlayableSandboxServer({port:0,databasePath,scenarioName:'itt',requestedDistance:String(distanceKm),opponentMode:'ai',fieldSize,
    playbackIntervalMs:0,log:()=>{}})
  const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
  const login=await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
  assert.equal(login.status,200)
  let cookie=login.cookie,state=(await request(server.address,'/api/state',{cookie})).value
  assert.equal(state.race.individualTimeTrial,true);assert.equal(state.race.distanceKm,distanceKm);assert.equal(state.race.fieldSize,fieldSize)
  assert.equal(state.race.teamCount,fieldSize/10)
  const own=state.identity.squad.map(row=>row.riderId)
  assert.equal((await request(server.address,'/api/prepare',{method:'POST',cookie,body:{riderIds:own}})).status,200)
  assert.equal((await request(server.address,'/api/start',{method:'POST',cookie,body:{}})).status,200)
  const raceId=state.race.raceId,evidence=server.readCampaign().evidence,schedule=evidence.individualTimeTrial
  assert.equal(evidence.stage.distanceKm,distanceKm);assert.equal(evidence.stage.riders.length,fieldSize)
  assert.equal(schedule.entries.length,fieldSize);assert.equal(schedule.draftingPolicy,'no_competitor_drafting_v1')
  assert.deepEqual(schedule.entries.map(row=>row.startRaceSecond),Array.from({length:fieldSize},(_,index)=>index*schedule.startIntervalSeconds))
  let ticks=0,completed=null,restarted=false,restartMs=null,terminalTickRequestMs=null,terminalPersistMs=null
  let eventCursor=0,eventBytes=0,pollMs=0,maxStatePollMs=0,withdrawnRiderId=null,effortCommandId=null
  const runStarted=performance.now(),runDeadline=Date.now()+deadlineMs
  while(!completed?.completed){
    assert.ok(Date.now()<runDeadline,`ITT stayed within the 45-minute run limit at tick ${ticks}`)
    state=(await request(server.address,'/api/state',{cookie})).value
    const before=server.diagnostics(),tickStarted=performance.now()
    const step=await request(server.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
    assert.equal(step.status,200,JSON.stringify(step.value));ticks++;completed=step.value
    memory.rss=Math.max(memory.rss,process.memoryUsage().rss);memory.heap=Math.max(memory.heap,process.memoryUsage().heapUsed)
    const dbBytes=await footprint();assert.ok(dbBytes<=maxDatabaseBytes,`ITT SQLite+WAL exceeds 4 GiB: ${dbBytes}`)
    assert.ok(memory.rss<=maxRssBytes,`ITT sampled RSS exceeds 4 GiB: ${memory.rss}`)
    if(completed.completed){terminalTickRequestMs=performance.now()-tickStarted
      terminalPersistMs=server.diagnostics().execution.transitionPersistenceMs-before.execution.transitionPersistenceMs}
    if(ticks===1||ticks===2)state=(await request(server.address,'/api/state',{cookie})).value
    if(ticks===1){
      const active=state.snapshot.groups.flatMap(group=>group.riders).find(row=>row.teamId===state.identity.teamId)
      assert.ok(active,'first scheduled human ITT rider becomes active')
      effortCommandId='professional-itt-effort'
      const command=await request(server.address,'/api/command',{method:'POST',cookie,body:{commandId:effortCommandId,riderId:active.riderId,
        kind:'effort',payload:{level:'increased'}}})
      assert.equal(command.status,200);assert.ok(command.value.accepted)
    }
    if(ticks===2&&!withdrawnRiderId){
      const active=state.snapshot.groups.flatMap(group=>group.riders).find(row=>row.teamId===state.identity.teamId&&row.riderId!==own[0])
      if(active){withdrawnRiderId=active.riderId
        const withdrawal=await request(server.address,'/api/abandon',{method:'POST',cookie,body:{eventId:'professional-itt-withdrawal',riderId:withdrawnRiderId,reason:'voluntary'}})
        assert.equal(withdrawal.status,200);assert.ok(withdrawal.value.accepted)}
    }
    if(ticks>=10&&!restarted){
      const checkpoint=server.readCampaign().checkpoint
      assert.ok(checkpoint);const checkpointBytes=Buffer.byteLength(JSON.stringify(checkpoint))
      await server.close();server=null
      const restartStarted=performance.now()
      server=await startPlayableSandboxServer({port:0,databasePath,scenarioName:'itt',requestedDistance:String(distanceKm),opponentMode:'ai',fieldSize,playbackIntervalMs:0,log:()=>{}})
      restartMs=performance.now()-restartStarted
      const relog=await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
      assert.equal(relog.status,200);cookie=relog.cookie
      const restored=(await request(server.address,'/api/state',{cookie})).value
      assert.equal(restored.race.raceId,raceId);assert.equal(restored.snapshot.completedTicks,ticks)
      assert.equal(Buffer.byteLength(JSON.stringify(server.readCampaign().checkpoint)),checkpointBytes)
      restarted=true
    }
    if(ticks%25===0||completed.completed){
      const beforePoll=performance.now(),poll=await request(server.address,`/api/poll?afterSequence=${eventCursor}`,{cookie})
      pollMs+=performance.now()-beforePoll;assert.equal(poll.status,200);eventBytes+=Buffer.byteLength(JSON.stringify(poll.value));eventCursor=poll.value.cursor
      if(ticks%100===0)console.log(`PROGRESS itt=${distanceKm}km riders=${fieldSize} ticks=${ticks} dbMiB=${(dbBytes/1048576).toFixed(1)} rssMiB=${(memory.rss/1048576).toFixed(1)}`)
    }
  }
  assert.ok(restarted,'complete ITT includes a process restart and checkpoint restoration')
  const physicalFinishAt=performance.now(),verificationDeadline=Date.now()+60*60_000
  let verifiedState=null
  while(Date.now()<verificationDeadline){
    const pollStarted=performance.now(),poll=await request(server.address,'/api/state',{cookie})
    maxStatePollMs=Math.max(maxStatePollMs,performance.now()-pollStarted);assert.equal(poll.status,200);verifiedState=poll.value
    memory.rss=Math.max(memory.rss,process.memoryUsage().rss);memory.heap=Math.max(memory.heap,process.memoryUsage().heapUsed)
    if(verifiedState.verification?.status==='verified'&&verifiedState.finalResults)break
    if(verifiedState.verification?.status==='failed')assert.fail(`ITT audit rejected: ${JSON.stringify(verifiedState.verification)}`)
    await pause(25)
  }
  assert.equal(verifiedState?.verification?.status,'verified','final BK6 ITT must pass full independent audit/replay')
  const auditMetricDeadline=Date.now()+1000
  while(!server.diagnostics().verification[raceId]&&Date.now()<auditMetricDeadline)await pause(1)
  const auditAndReplayMs=server.diagnostics().verification[raceId]?.auditAndReplayMs
  assert.ok(Number.isFinite(auditAndReplayMs))
  const campaign=server.readCampaign(),receipt=campaign.receipt,result=server.store.resultSummary(raceId)
  assert.equal(receipt.classification.length,fieldSize)
  const starts=receipt.ticks.flatMap(tick=>tick.individualStartEvents??[])
  assert.deepEqual(starts.map(event=>[event.riderId,event.raceSecond]),schedule.entries.map(entry=>[entry.riderId,entry.startRaceSecond]))
  const movement=receipt.ticks.flatMap(tick=>tick.groups)
  for(const entry of schedule.entries){
    const paths=movement.filter(group=>group.riderIds.includes(entry.riderId))
    assert.ok(paths.length>0,`scheduled rider ${entry.riderId} has a physical path`)
    assert.equal(Math.min(...paths.map(row=>row.fromSecond)),entry.startRaceSecond,'rider cannot move before their staggered start')
    assert.ok(paths.every(row=>row.riderIds.length===1),'ITT never drafts competitors in a shared movement row')
  }
  assert.ok(receipt.classification.filter(row=>row.status==='finished').every(row=>row.elapsedSeconds===row.finishRaceSecond-row.startRaceSecond))
  if(withdrawnRiderId){
    assert.equal(receipt.classification.find(row=>row.riderId===withdrawnRiderId)?.status,'withdrawn')
    assert.equal(result.stageResults.find(row=>row.rider_id===withdrawnRiderId)?.status,'abandoned')
  }
  const effort=receipt.tacticalCommands.records.find(row=>row.commandId===effortCommandId)
  assert.ok(effort&&effort.outcome.status==='applied','the effort command executes within the canonical ITT engine')
  assert.ok(effort.outcome.effects.some(effect=>effect.kind==='energy'&&Number(effect.after)<Number(effect.before)))
  const dbBytes=await footprint(),report={distanceKm,fieldSize,teamCount:fieldSize/10,ticks,classified:receipt.classification.filter(row=>row.status==='finished').length,
    withdrawnRiderId,restarted,restartMs:+restartMs.toFixed(1),raceToPhysicalFinishMs:+(physicalFinishAt-runStarted).toFixed(1),
    terminalTickRequestMs:+terminalTickRequestMs.toFixed(1),terminalPersistenceMs:+terminalPersistMs.toFixed(1),auditAndMandatoryReplayMs:+auditAndReplayMs.toFixed(1),
    receiptBytes:Buffer.byteLength(JSON.stringify(receipt)),checkpointBytes:Buffer.byteLength(JSON.stringify(campaign.checkpoint)),
    databaseAndWalBytes:dbBytes,eventPollBytes:eventBytes,eventPollMs:+pollMs.toFixed(1),maximumStatePollMs:+maxStatePollMs.toFixed(2),
    sampledPeakRssMiB:+(memory.rss/1048576).toFixed(1),sampledPeakHeapMiB:+(memory.heap/1048576).toFixed(1),
    attempts:verifiedState.verification.attempts,receiptHash:receipt.hash,receiptSha256:campaign.receiptSha256}
  if(preserve)await writeFile(join(evidenceDir,'result.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.log(`PASS professional playable BK6 ITT: ${distanceKm} km / ${fieldSize} riders, independent audit/replay, withdrawal and restored checkpoint`)
  console.log(`PROFESSIONAL_ITT_RESULT ${JSON.stringify(report)}`)
}finally{
  await server?.close()
  if(!preserve)await rm(evidenceDir,{recursive:true,force:true})
}
