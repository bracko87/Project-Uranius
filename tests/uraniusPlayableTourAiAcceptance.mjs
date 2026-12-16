import assert from 'node:assert/strict'
import { mkdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'
import { verifyPlayableTourConditionCarryover } from '../scripts/uranius-playable-tour-condition.mjs'
import { auditPlayableTourResourceCarryover, playableTourSupplyUse } from '../scripts/uranius-playable-tour-resources.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url))),webRoot=join(root,'.uranius-local','web')
const base=join(root,'.uranius-local',`tour-ai-acceptance-${randomUUID()}`)
await mkdir(base,{recursive:true})
const request=async(address,path,{method='GET',cookie,body}={})=>{
 const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})})
 const value=await response.json(),setCookie=response.headers.get('set-cookie')
 return {status:response.status,value,cookie:setCookie?.split(';')[0]??null}
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function waitForState(address,cookie,predicate){const deadline=Date.now()+15_000;let value
 while(Date.now()<deadline){value=(await request(address,'/api/state',{cookie})).value;if(predicate(value))return value;await pause(20)}
 assert.fail(`timed out waiting for authoritative verification/state transition; last race=${JSON.stringify(value?.race)}`)}
const login=async(address,username,password)=>{
 const result=await request(address,'/api/login',{method:'POST',body:{username,password}})
 assert.equal(result.status,200)
 return result.cookie
}
let tourServer,aiServer,aiTourServer,otlTourServer
try{
 tourServer=await startPlayableSandboxServer({port:0,databasePath:join(base,'tour','sandbox.sqlite'),webRoot,scenarioName:'tour3',playbackIntervalMs:0,log:()=>{}})
 const creds=Object.fromEntries(tourServer.credentials.map(row=>[row.username,row.password]))
 let address=tourServer.address,cookieA=await login(address,'manager-a',creds['manager-a']),cookieB=await login(address,'manager-b',creds['manager-b'])
 let state=(await request(address,'/api/state',{cookie:cookieA})).value
 assert.equal(state.tour.totalStages,3);assert.equal(state.tour.completedStages,0);assert.equal(state.race.stageNumber,1)
 for(let stage=1;stage<=3;stage++){
  state=(await request(address,'/api/state',{cookie:cookieA})).value
  assert.equal(state.race.stageNumber,stage)
  assert.equal(state.race.status,stage===1?'scheduled':'prepared')
  if(stage>1)assert.equal(state.identity.squad.length,3,'next stage admits only the three prior-stage selected finishers')
  const a=await request(address,'/api/prepare',{method:'POST',cookie:cookieA,body:{riderIds:state.identity.squad.slice(0,3).map(r=>r.riderId)}})
  const bState=(await request(address,'/api/state',{cookie:cookieB})).value
  const b=await request(address,'/api/prepare',{method:'POST',cookie:cookieB,body:{riderIds:bState.identity.squad.slice(0,3).map(r=>r.riderId)}})
  assert.equal(a.status,200);assert.equal(b.status,200)
  const started=await request(address,'/api/start',{method:'POST',cookie:cookieA,body:{}});assert.equal(started.status,200)
  let running=(await request(address,'/api/state',{cookie:cookieA})).value
  const rider=running.snapshot.groups.flatMap(g=>g.riders).find(x=>x.teamId===running.identity.teamId)
  const command=await request(address,'/api/command',{method:'POST',cookie:cookieA,body:{commandId:`tour-${stage}-${randomUUID()}`,kind:'attack',payload:{},riderId:rider.riderId}})
  assert.equal(command.status,200);assert.equal(command.value.accepted,true)
  if(stage===2){
   for(let n=0;n<2;n++){
    running=(await request(address,'/api/state',{cookie:cookieA})).value
    const stepped=await request(address,'/api/tick',{method:'POST',cookie:cookieA,body:{expectedStateVersion:running.snapshot.stateVersion}})
    assert.equal(stepped.status,200)
   }
   await tourServer.close();tourServer=null
   tourServer=await startPlayableSandboxServer({port:0,databasePath:join(base,'tour','sandbox.sqlite'),webRoot,scenarioName:'tour3',playbackIntervalMs:0,log:()=>{}})
   address=tourServer.address;cookieA=await login(address,'manager-a',creds['manager-a']);cookieB=await login(address,'manager-b',creds['manager-b'])
   running=(await request(address,'/api/state',{cookie:cookieA})).value
   assert.equal(running.race.stageNumber,2);assert.equal(running.race.status,'running');assert.ok(running.snapshot.completedTicks>=2)
  }
  let completed=null
  for(let tickIndex=0;tickIndex<80;tickIndex++){
   running=(await request(address,'/api/state',{cookie:cookieA})).value
   const tick=await request(address,'/api/tick',{method:'POST',cookie:cookieA,body:{expectedStateVersion:running.snapshot.stateVersion}})
   assert.equal(tick.status,200,JSON.stringify(tick.value));completed=tick.value;if(completed.completed)break
  }
  assert.ok(completed?.completed,`stage ${stage} reaches its verified finish within the bounded loop`)
  if(stage<3){const advanced=await waitForState(address,cookieA,value=>value.race.stageNumber===stage+1)
   assert.equal(advanced.race.stageNumber,stage+1)}
  else await waitForState(address,cookieA,value=>value.tour.complete)
 }
 const tourState=(await request(tourServer.address,'/api/state',{cookie:await login(tourServer.address,'manager-a',creds['manager-a'])})).value
 assert.equal(tourState.tour.complete,true);assert.equal(tourState.tour.completedStages,3);assert.ok(tourState.tour.general.length>=4)
 assert.equal(tourState.tour.stageResults.length,3);assert.ok(tourState.tour.stageResults.every(s=>s.classification.general.length>=6))
 assert.ok(tourState.tour.team.length>=2,'team classification accumulates across the three stages')
 assert.ok(tourState.tour.points.length>0,'cumulative points projection is present')
 console.log(`PASS playable three-stage lifecycle: 3 audited stages, checkpoint recovery in stage 2, ${tourState.tour.general.length} cumulative GC riders`)

 aiServer=await startPlayableSandboxServer({port:0,databasePath:join(base,'ai','sandbox.sqlite'),webRoot,scenarioName:'quick-ai',playbackIntervalMs:0,log:()=>{}})
 const aiCreds=Object.fromEntries(aiServer.credentials.map(row=>[row.username,row.password]))
 let aiCookie=await login(aiServer.address,'manager-a',aiCreds['manager-a'])
 let aiState=(await request(aiServer.address,'/api/state',{cookie:aiCookie})).value
 assert.equal(aiState.race.opponentMode,'ai');assert.equal(aiState.race.requiredTeams,1)
 const teamA=aiState.identity.squad.slice(0,2).map(r=>r.riderId)
 assert.equal((await request(aiServer.address,'/api/prepare',{method:'POST',cookie:aiCookie,body:{riderIds:teamA}})).status,200)
 assert.equal((await request(aiServer.address,'/api/start',{method:'POST',cookie:aiCookie,body:{}})).status,200)
 aiState=(await request(aiServer.address,'/api/state',{cookie:aiCookie})).value
 const opponentRider=aiState.snapshot.groups.flatMap(g=>g.riders).find(r=>r.teamId!=='00000000-0000-4000-8000-000000009101')
 assert.ok(opponentRider,'AI team starts riders without a second manager session')
 let complete=null
 for(let i=0;i<80;i++){
  aiState=(await request(aiServer.address,'/api/state',{cookie:aiCookie})).value
  const tick=await request(aiServer.address,'/api/tick',{method:'POST',cookie:aiCookie,body:{expectedStateVersion:aiState.snapshot.stateVersion}})
  assert.equal(tick.status,200);complete=tick.value;if(complete.completed)break
 }
 assert.equal(complete.completed,true)
 const verified=await waitForState(aiServer.address,aiCookie,value=>value.verification?.status==='verified'&&!!value.finalResults)
 const receipt=aiServer.readCampaign().receipt
 assert.equal(verified.verification.status,'verified')
 assert.ok(receipt.tacticalCommands?.records.some(row=>row.ownerId==='00000000-0000-4000-8000-000000009002'&&row.outcome.status==='applied'),
  'deterministic AI submits a tactical command that BK6 records and verifies')
 const aiCookieB=await login(aiServer.address,'manager-b',aiCreds['manager-b'])
 assert.equal((await request(aiServer.address,'/api/prepare',{method:'POST',cookie:aiCookieB,body:{riderIds:opponentRider?[opponentRider.riderId]:[]}})).status,403)
 console.log('PASS single-manager AI race: one human account, automatic AI roster, audited BK6 tactical effect and AI-team control rejection')

 aiTourServer=await startPlayableSandboxServer({port:0,databasePath:join(base,'ai-tour','sandbox.sqlite'),webRoot,scenarioName:'tour3',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
 const aiTourCreds=Object.fromEntries(aiTourServer.credentials.map(row=>[row.username,row.password]))
 let aiTourAddress=aiTourServer.address,aiTourCookie=await login(aiTourAddress,'manager-a',aiTourCreds['manager-a'])
 for(let stage=1;stage<=3;stage++){
  let aiTourState=(await request(aiTourAddress,'/api/state',{cookie:aiTourCookie})).value
  assert.equal(aiTourState.race.stageNumber,stage);assert.equal(aiTourState.race.opponentMode,'ai')
  if(stage===1){assert.equal(aiTourState.race.status,'scheduled');assert.equal((await request(aiTourAddress,'/api/prepare',{method:'POST',cookie:aiTourCookie,
    body:{riderIds:aiTourState.identity.squad.slice(0,3).map(r=>r.riderId)}})).status,200)}
  else {assert.equal(aiTourState.race.status,'prepared');assert.equal(aiTourState.race.preparedTeams,1)}
  assert.equal((await request(aiTourAddress,'/api/start',{method:'POST',cookie:aiTourCookie})).status,200)
  if(stage>1){
   const active=aiTourServer.store.campaign(aiTourState.race.raceId),carryover=active.preparation.conditionCarryover
   assert.equal(carryover.sourceStageNumber,stage-1);assert.ok(/^[a-f0-9]{64}$/.test(carryover.sha256))
   const byRider=new Map(carryover.rows.filter(row=>row.eligibleNextStage).map(row=>[row.riderId,row]))
   for(const rider of active.evidence.stage.riders){
    const prior=byRider.get(rider.riderId)
    assert.ok(prior,'next stage admits only prior-stage finishers with verified condition')
    assert.equal(rider.condition.startingEnergy,prior.energyAtNextStart)
    assert.equal(rider.condition.fatigueBeforeStage,prior.fatigueAtNextStart)
   }
   assert.ok(active.evidence.stage.riders.some(rider=>rider.condition.startingEnergy!==95||rider.condition.fatigueBeforeStage!==10),
    'stage condition is carried instead of reset to the first-stage defaults')
   for(const rider of active.evidence.stage.riders){
    const opening=active.preparation.resourceOpeningByRider[rider.riderId]
    assert.ok(opening,'each eligible next-stage rider has persistent consumable and equipment opening state')
    assert.equal(active.evidence.supply[rider.riderId],playableTourSupplyUse(opening.energyGelUnits,active.schedule.distanceKm).multiplier,
     'next-stage available consumables determine the audited BK6 supply energy multiplier')
   }
   if(stage===2)globalThis.tourStage2Opening=active.evidence.stage.riders.map(rider=>({riderId:rider.riderId,
    energy:rider.condition.startingEnergy,fatigue:rider.condition.fatigueBeforeStage}))
  }
  let done=null
  if(stage===2){
   for(let n=0;n<2;n++){aiTourState=(await request(aiTourAddress,'/api/state',{cookie:aiTourCookie})).value
    done=await request(aiTourAddress,'/api/tick',{method:'POST',cookie:aiTourCookie,body:{expectedStateVersion:aiTourState.snapshot.stateVersion}});assert.equal(done.status,200)}
   await aiTourServer.close();aiTourServer=null
   aiTourServer=await startPlayableSandboxServer({port:0,databasePath:join(base,'ai-tour','sandbox.sqlite'),webRoot,scenarioName:'tour3',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
   aiTourAddress=aiTourServer.address;aiTourCookie=await login(aiTourAddress,'manager-a',aiTourCreds['manager-a'])
   aiTourState=(await request(aiTourAddress,'/api/state',{cookie:aiTourCookie})).value
   assert.equal(aiTourState.race.stageNumber,2);assert.equal(aiTourState.race.status,'running');assert.equal(aiTourState.race.preparedTeams,1)
   const restored=aiTourServer.store.campaign(aiTourState.race.raceId).evidence.stage.riders.map(rider=>({riderId:rider.riderId,
    energy:rider.condition.startingEnergy,fatigue:rider.condition.fatigueBeforeStage}))
   assert.deepEqual(restored,globalThis.tourStage2Opening,'restart retains carried condition without applying overnight recovery twice')
  }
  const completedStageRaceId=aiTourState.race.raceId
  for(let n=0;n<80;n++){
   aiTourState=(await request(aiTourAddress,'/api/state',{cookie:aiTourCookie})).value
   done=await request(aiTourAddress,'/api/tick',{method:'POST',cookie:aiTourCookie,body:{expectedStateVersion:aiTourState.snapshot.stateVersion}})
   assert.equal(done.status,200);if(done.value.completed)break
  }
  assert.equal(done?.value.completed,true,`AI tour stage ${stage} completes`)
  if(stage<3)aiTourState=await waitForState(aiTourAddress,aiTourCookie,value=>value.race.stageNumber===stage+1)
  else aiTourState=await waitForState(aiTourAddress,aiTourCookie,value=>value.tour.complete)
  if(stage<3){
   const completed=aiTourServer.store.campaign(completedStageRaceId),carryover=completed.preparation.conditionCarryover
   assert.equal(carryover.version,'uranius_playable_tour_condition_v1');assert.equal(carryover.sourceStageNumber,stage)
   assert.ok(/^[a-f0-9]{64}$/.test(carryover.sha256))
   assert.equal(carryover.rows.length,completed.evidence.stage.riders.length)
   const nextStageEligible=carryover.rows.filter(row=>row.status==='finished')
   assert.ok(nextStageEligible.length>0&&nextStageEligible.every(row=>row.eligibleNextStage&&Number.isFinite(row.terminalEnergy)&&
    Number.isFinite(row.fatigueAfterStage)&&Number.isFinite(row.recoveryPoints)&&Number.isFinite(row.fatigueAtNextStart)&&Number.isFinite(row.energyAtNextStart)))
   assert.ok(carryover.rows.filter(row=>row.status!=='finished').every(row=>!row.eligibleNextStage),
    'physical DNF and accepted sporting OTL rows are never admitted to the next stage')
   const resources=completed.preparation.resourceCarryover
   assert.equal(resources.version,'uranius_playable_tour_resources_v1')
   assert.equal(resources.rows.length,completed.evidence.stage.riders.length)
   assert.ok(resources.rows.every(row=>row.energyGelUnitsUsed===1&&row.energyGelUnitsAfter===row.energyGelUnitsBefore-1),
    'one consumed synthetic energy gel is deducted once per short stage')
   assert.ok(resources.rows.every(row=>row.equipmentWearApplied>0&&Object.values(row.equipmentConditionAfter).every(value=>value<100)),
    'equipment condition degrades according to recorded rider distance')
   const next=aiTourServer.store.campaignsForTour(aiTourState.tour.tourId)[stage]
   for(const row of resources.rows.filter(row=>row.eligibleNextStage)){
    assert.equal(next.preparation.resourceOpeningByRider[row.riderId].energyGelUnits,row.energyGelUnitsAfter)
    assert.deepEqual(next.preparation.resourceOpeningByRider[row.riderId].equipmentCondition,row.equipmentConditionAfter)
   }
  }
  if(stage===1){
   await aiTourServer.close();aiTourServer=null
   aiTourServer=await startPlayableSandboxServer({port:0,databasePath:join(base,'ai-tour','sandbox.sqlite'),webRoot,scenarioName:'tour3',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
   aiTourAddress=aiTourServer.address;aiTourCookie=await login(aiTourAddress,'manager-a',aiTourCreds['manager-a'])
   const recoveredBetweenStages=(await request(aiTourAddress,'/api/state',{cookie:aiTourCookie})).value
   assert.equal(recoveredBetweenStages.race.stageNumber,2)
   assert.equal(recoveredBetweenStages.race.status,'prepared')
   assert.ok(aiTourServer.store.campaign(recoveredBetweenStages.race.raceId).preparation.conditionCarryover,
    'condition and AI preparation survive a process restart between stages')
  }
 }
 const aiTourState=(await request(aiTourAddress,'/api/state',{cookie:aiTourCookie})).value
 assert.equal(aiTourState.tour.complete,true);assert.ok(aiTourState.tour.general.length>=3)
 const stageRows=aiTourServer.store.campaignsForTour(aiTourState.tour.tourId)
 assert.equal(stageRows.length,3);assert.ok(stageRows.every(row=>row.preparation.selections['00000000-0000-4000-8000-000000009102'].length>=2))
 const thirdStageTrace=aiTourServer.store.aiDecisionTrace(stageRows[2].raceId,200)
 assert.ok(thirdStageTrace.length>0,'the third stage records actual AI decision opportunities')
 assert.ok(thirdStageTrace.every(row=>row.version==='uranius_local_ai_decision_v1'&&row.energyEligibilityThreshold===35&&
  Array.isArray(row.evaluatedRiders)&&typeof row.decision==='string'&&row.execution!==undefined),
  'third-stage AI trace includes evaluations, threshold, decision and executed acknowledgement state')
 console.log('AI_STAGE3_TRACE='+JSON.stringify(thirdStageTrace.map(row=>({tick:row.simulationTick,evaluated:row.evaluatedRiders.length,
  eligible:row.evaluatedRiders.filter(r=>r.energy!==null&&r.energy>row.energyEligibilityThreshold).length,
  decision:row.decision,rejectionReason:row.rejectionReason,execution:row.execution?.status??null}))))
 assert.ok(stageRows.every(row=>aiTourServer.store.commandHistory(row.raceId).some(command=>command.managerId==='00000000-0000-4000-8000-000000009002'&&command.status==='applied')),
  'AI tactical action remains active and audited on every tour stage')
 const firstStage=stageRows[0],secondStage=stageRows[1],firstSummary=aiTourServer.store.resultSummary(firstStage.raceId)
 const firstResourcePacket=firstStage.preparation.resourceCarryover,forgedResources=structuredClone(firstResourcePacket)
 forgedResources.rows[0].energyGelUnitsAfter=Math.max(0,forgedResources.rows[0].energyGelUnitsAfter-1)
 const {sha256:_resourceHash,...resourceBody}=forgedResources
 forgedResources.sha256=createHash('sha256').update(JSON.stringify(resourceBody),'utf8').digest('hex')
 const firstStageResult=firstSummary.stageResults.map(row=>({riderId:row.rider_id,teamId:row.team_id,status:row.status,rank:row.rank,
  elapsedSeconds:row.elapsed_seconds,penaltySeconds:row.penalty_seconds}))
 assert.throws(()=>auditPlayableTourResourceCarryover({carryover:forgedResources,tourId:firstStage.schedule.tourId,
  sourceSchedule:{...firstStage.schedule,raceId:firstStage.raceId,stageId:firstStage.stageId},
  targetSchedule:{...secondStage.schedule,raceId:secondStage.raceId,stageId:secondStage.stageId},
  sourceEvidence:firstStage.evidence,sourceEvidenceSha256:firstStage.evidenceSha256,sourceReceipt:firstStage.receipt,
  sourceReceiptSha256:firstStage.receiptSha256,stageResults:firstStageResult,
  resourceOpening:Object.fromEntries(firstStage.evidence.stage.riders.map(r=>[r.riderId,firstStage.preparation.resourceOpeningByRider[r.riderId]]))}),
  /resource usage, equipment wear or carryover differs/,'a rehashed inventory forgery is independently rejected')
 const forged=structuredClone(firstStage.preparation.conditionCarryover)
 forged.rows[0].energyAtNextStart=Math.min(100,forged.rows[0].energyAtNextStart+0.125)
 const {sha256:_oldHash,...forgedBody}=forged
 forged.sha256=createHash('sha256').update(JSON.stringify(forgedBody),'utf8').digest('hex')
 assert.throws(()=>verifyPlayableTourConditionCarryover({carryover:forged,tourId:firstStage.schedule.tourId,
  sourceSchedule:{...firstStage.schedule,raceId:firstStage.raceId,stageId:firstStage.stageId},
  targetSchedule:{...secondStage.schedule,raceId:secondStage.raceId,stageId:secondStage.stageId},
  sourceEvidence:firstStage.evidence,sourceEvidenceSha256:firstStage.evidenceSha256,sourceReceipt:firstStage.receipt,
  sourceReceiptSha256:firstStage.receiptSha256,stageResults:firstSummary.stageResults.map(row=>({riderId:row.rider_id,teamId:row.team_id,
   status:row.status,rank:row.rank,elapsedSeconds:row.elapsed_seconds,penaltySeconds:row.penalty_seconds}))}),
  /independent physical reconstruction/,'rehashing a forged condition packet does not make it valid')
 console.log('PASS independent tour-condition reconstruction rejects a rehashed energy forgery')
 console.log('PASS one-manager AI multistage tour: 3 audited stages, automatic AI preparation/commands, stage-2 restart recovery')

 otlTourServer=await startPlayableSandboxServer({port:0,databasePath:join(base,'otl-tour','sandbox.sqlite'),webRoot,scenarioName:'tour3',
  opponentMode:'ai',tourTimeLimitPercent:0,playbackIntervalMs:0,log:()=>{}})
 const otlCredentials=Object.fromEntries(otlTourServer.credentials.map(row=>[row.username,row.password]))
 const otlCookie=await login(otlTourServer.address,'manager-a',otlCredentials['manager-a']),permanentlyOtl=new Set()
 const stageIds=otlTourServer.store.campaignsForTour((await request(otlTourServer.address,'/api/state',{cookie:otlCookie})).value.tour.tourId)
 for(let stage=1;stage<=3;stage++){
  let state=(await request(otlTourServer.address,'/api/state',{cookie:otlCookie})).value
  if(state.race.status==='scheduled'&&state.identity.squad.length){
   const chosen=state.identity.squad.slice(0,Math.min(3,state.identity.squad.length)).map(row=>row.riderId)
   assert.equal((await request(otlTourServer.address,'/api/prepare',{method:'POST',cookie:otlCookie,body:{riderIds:chosen}})).status,200)
  }
  state=(await request(otlTourServer.address,'/api/state',{cookie:otlCookie})).value
  assert.equal(state.race.stageNumber,stage)
  assert.equal((await request(otlTourServer.address,'/api/start',{method:'POST',cookie:otlCookie})).status,200)
  let complete=null
  for(let tick=0;tick<100;tick++){
   state=(await request(otlTourServer.address,'/api/state',{cookie:otlCookie})).value
   const advanced=await request(otlTourServer.address,'/api/tick',{method:'POST',cookie:otlCookie,
    body:{expectedStateVersion:state.snapshot.stateVersion}})
   assert.equal(advanced.status,200,JSON.stringify(advanced.value));complete=advanced.value;if(complete.completed)break
  }
  assert.equal(complete?.completed,true,`time-limit scenario stage ${stage} completes`)
  if(stage<3)await waitForState(otlTourServer.address,otlCookie,value=>value.race.stageNumber===stage+1)
  else await waitForState(otlTourServer.address,otlCookie,value=>value.tour.complete)
  const completedStage=otlTourServer.store.campaignsForTour(stageIds[0].schedule.tourId)[stage-1]
  assert.ok(completedStage.receipt,'physical receipt is retained alongside sporting classification')
  const result=otlTourServer.store.resultSummary(completedStage.raceId)
  const otl=result.stageResults.filter(row=>row.status==='otl').map(row=>row.rider_id)
  if(stage===1){assert.ok(otl.length>0,'accepted time-limit policy produces actual OTL from physical finish times');for(const id of otl)permanentlyOtl.add(id)}
  if(stage>1)for(const id of permanentlyOtl)assert.ok(!completedStage.evidence.stage.riders.some(row=>row.riderId===id),'actual OTL riders cannot re-enter later stages')
 }
 const otlTourState=(await request(otlTourServer.address,'/api/state',{cookie:otlCookie})).value
 assert.equal(otlTourState.tour.complete,true);assert.ok(permanentlyOtl.size>0)
 assert.ok([...permanentlyOtl].every(id=>!otlTourState.tour.general.some(row=>row.riderId===id)),'OTL riders are excluded from cumulative GC')
 console.log(`PASS actual sporting OTL tour: ${permanentlyOtl.size} first-stage OTL riders remain excluded through three AI stages`)
}finally{
 await tourServer?.close();await aiServer?.close();await aiTourServer?.close();await otlTourServer?.close();await rm(base,{recursive:true,force:true,maxRetries:8,retryDelay:150})
}
