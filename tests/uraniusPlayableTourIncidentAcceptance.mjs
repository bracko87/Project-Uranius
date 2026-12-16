import assert from 'node:assert/strict'
import { mkdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'
import { auditPlayableTourResourceCarryover } from '../scripts/uranius-playable-tour-resources.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url))),webRoot=join(root,'.uranius-local','web')
const base=join(root,'.uranius-local',`tour-incident-acceptance-${randomUUID()}`)
await mkdir(base,{recursive:true})
const request=async(address,path,{method='GET',cookie,body}={})=>{
 const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})})
 return {status:response.status,value:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]??null}
}
const login=async(address,username,password)=>{
 const result=await request(address,'/api/login',{method:'POST',body:{username,password}})
 assert.equal(result.status,200);return result.cookie
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function waitForState(address,cookie,predicate){const deadline=Date.now()+15_000;let value
 while(Date.now()<deadline){value=(await request(address,'/api/state',{cookie})).value;if(predicate(value))return value;await pause(20)}
 assert.fail(`timed out waiting for final verification/tour progression: ${JSON.stringify(value?.race)}`)}
let server
try{
 const databasePath=join(base,'sandbox.sqlite')
 server=await startPlayableSandboxServer({port:0,databasePath,webRoot,scenarioName:'tour3-incident',opponentMode:'ai',tourTimeLimitPercent:100,playbackIntervalMs:0,log:()=>{}})
 const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
 let address=server.address,cookie=await login(address,'manager-a',credentials['manager-a'])
 let state=(await request(address,'/api/state',{cookie})).value
 assert.equal(state.tour.totalStages,3)
 const chosen=state.identity.squad.slice(0,3).map(row=>row.riderId)
 assert.equal((await request(address,'/api/prepare',{method:'POST',cookie,body:{riderIds:chosen}})).status,200)
 for(let stage=1;stage<=3;stage++){
  state=(await request(address,'/api/state',{cookie})).value
  assert.equal(state.race.stageNumber,stage)
  const started=await request(address,'/api/start',{method:'POST',cookie,body:{}})
  assert.equal(started.status,200,JSON.stringify(started.value))
  if(stage===2){
   const active=server.store.campaign(state.race.raceId)
   assert.equal(active.schedule.physicalMode,'bk4')
   assert.equal(active.evidence.physicalMode,'bk4')
   const repairId=active.evidence.playableTourState.repairKitRiderId
   assert.equal(active.evidence.incident.riderId,repairId)
   assert.equal(active.evidence.playableTourState.resourceOpeningByRider[repairId].repairKitUnits,1)
   let running
   for(let i=0;i<2;i++){
    running=(await request(address,'/api/state',{cookie})).value
    const stepped=await request(address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:running.snapshot.stateVersion}})
    assert.equal(stepped.status,200)
   }
   const afterOnset=server.store.campaign(state.race.raceId)
   assert.ok(afterOnset.checkpoint,'BK4 incident stage remains checkpointed after tick commit')
   const checkpointIncident=afterOnset.checkpoint.checkpoint?.runtime?.incident
   assert.ok(checkpointIncident?.started,'BK4 onset lifecycle is present in the durable checkpoint')
   await server.close();server=null
   server=await startPlayableSandboxServer({port:0,databasePath,webRoot,scenarioName:'tour3-incident',opponentMode:'ai',tourTimeLimitPercent:100,playbackIntervalMs:0,log:()=>{}})
   address=server.address;cookie=await login(address,'manager-a',credentials['manager-a'])
   state=(await request(address,'/api/state',{cookie})).value
   assert.equal(state.race.stageNumber,2);assert.equal(state.race.status,'running')
   assert.ok(server.store.campaign(state.race.raceId).checkpoint.checkpoint.runtime.incident.started,
    'BK4 incident state survives a local server restart')
   const refusedCommand=await request(address,'/api/command',{method:'POST',cookie,body:{commandId:'bk4-command-control',kind:'attack',payload:{},riderId:chosen[0]}})
   assert.equal(refusedCommand.status,409,'BK4 incident stages do not silently admit BK3 tactical physics')
   assert.equal(refusedCommand.value.error,'tactical_commands_not_admitted_during_controlled_bk4_incident_stage')
  }
  let completed=null
  for(let tick=0;tick<100;tick++){
   state=(await request(address,'/api/state',{cookie})).value
   const advanced=await request(address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
   assert.equal(advanced.status,200,JSON.stringify(advanced.value));completed=advanced.value
   if(completed.completed)break
  }
  assert.ok(completed?.completed,`incident tour stage ${stage} independently verifies and completes`)
  if(stage<3)state=await waitForState(address,cookie,value=>value.race.stageNumber===stage+1)
  else state=await waitForState(address,cookie,value=>value.tour.complete)
 }
 const final=(await request(address,'/api/state',{cookie})).value
 assert.equal(final.tour.complete,true)
 const stages=server.store.campaignsForTour(final.tour.tourId)
 const stage2=stages[1],stage3=stages[2],receipt=stage2.receipt
 assert.equal(stage2.evidence.physicalMode,'bk4')
 assert.equal(receipt.physicalMode,'bk4')
 assert.ok(receipt.incidentEvents.some(row=>row.kind==='incident_onset'))
 assert.ok(receipt.incidentEvents.some(row=>row.kind==='repair_complete'))
 assert.equal(server.readCampaign().verificationJob.status,'verified','terminal stage has passed independent background audit and replay')
 const damageId=stage2.evidence.playableTourState.repairKitRiderId
 const damage=stage2.preparation.resourceCarryover.rows.find(row=>row.riderId===damageId)
 assert.equal(damage.repairKitUnitsBefore,1);assert.equal(damage.repairKitUnitsUsed,1);assert.equal(damage.repairKitUnitsAfter,0)
 assert.ok(Math.abs(damage.equipmentConditionAfterIncidentRepair.wheelset-
  (damage.equipmentConditionBefore.wheelset-6))<1e-6,'the frozen synthetic incident/repair policy is reproduced from the opening component condition')
 assert.ok(damage.equipmentConditionAfter.wheelset<damage.equipmentConditionBefore.wheelset-5,
  'audited incident damage and partial repair produce persistent wheelset condition loss')
 assert.equal(stage3.evidence.physicalMode,'bk3')
 assert.equal(stage3.evidence.playableTourState.resourceOpeningByRider[damageId].repairKitUnits,0)
 assert.deepEqual(stage3.evidence.playableTourState.resourceOpeningByRider[damageId].equipmentCondition,damage.equipmentConditionAfter,
  'the next physical stage receives the independently reconciled damaged equipment')
 const summary=server.store.resultSummary(stage2.raceId),stageResults=summary.stageResults.map(row=>({riderId:row.rider_id,teamId:row.team_id,status:row.status,
  rank:row.rank,elapsedSeconds:row.elapsed_seconds,penaltySeconds:row.penalty_seconds}))
 const sourceSchedule={...stage2.schedule,raceId:stage2.raceId,stageId:stage2.stageId},targetSchedule={...stage3.schedule,raceId:stage3.raceId,stageId:stage3.stageId}
 const resourceOpening=Object.fromEntries(stage2.evidence.stage.riders.map(row=>[row.riderId,stage2.preparation.resourceOpeningByRider[row.riderId]]))
 const forged=structuredClone(stage2.preparation.resourceCarryover)
 forged.rows.find(row=>row.riderId===damageId).equipmentConditionAfter.wheelset+=1
 const {sha256:_prior,...forgedBody}=forged
 forged.sha256=createHash('sha256').update(JSON.stringify(forgedBody),'utf8').digest('hex')
 assert.throws(()=>auditPlayableTourResourceCarryover({carryover:forged,tourId:stage2.schedule.tourId,sourceSchedule,targetSchedule,
  sourceEvidence:stage2.evidence,sourceEvidenceSha256:stage2.evidenceSha256,sourceReceipt:stage2.receipt,sourceReceiptSha256:stage2.receiptSha256,
  stageResults,resourceOpening}),/resource usage, equipment wear or carryover differs/)
 console.log('PASS three-stage playable BK3/BK4/BK3 tour: audited incident, restart during repair, one repair kit consumed, equipment damage carried into next-stage physics, forged carryover rejected')
}finally{
 await server?.close();await rm(base,{recursive:true,force:true,maxRetries:8,retryDelay:150})
}
