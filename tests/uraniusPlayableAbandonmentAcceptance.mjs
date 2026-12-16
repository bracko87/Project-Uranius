import assert from 'node:assert/strict'
import { mkdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url))),webRoot=join(root,'.uranius-local','web')
const base=join(root,'.uranius-local',`abandon-acceptance-${randomUUID()}`)
await mkdir(base,{recursive:true})
const request=async(address,path,{method='GET',cookie,body}={})=>{
 const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})})
 return {status:response.status,value:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]??null}
}
const login=async(address,username,password)=>{const row=await request(address,'/api/login',{method:'POST',body:{username,password}});assert.equal(row.status,200);return row.cookie}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function waitForState(address,cookie,predicate){const deadline=Date.now()+15_000;let value
 while(Date.now()<deadline){value=(await request(address,'/api/state',{cookie})).value;if(predicate(value))return value;await pause(20)}
 assert.fail(`timed out waiting for completed verification/stage transition: ${JSON.stringify(value?.race)}`)}
let server
try{
 server=await startPlayableSandboxServer({port:0,databasePath:join(base,'sandbox.sqlite'),webRoot,scenarioName:'tour3-abandon',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
 const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
 let address=server.address,cookie=await login(address,'manager-a',credentials['manager-a'])
 let state=(await request(address,'/api/state',{cookie})).value
 assert.equal(state.race.riderLifecycleEnabled,true);assert.equal(state.tour.totalStages,3)
 const starters=state.identity.squad.slice(0,2).map(row=>row.riderId)
 assert.equal((await request(address,'/api/prepare',{method:'POST',cookie,body:{riderIds:starters}})).status,200)
 assert.equal((await request(address,'/api/start',{method:'POST',cookie})).status,200)
 state=(await request(address,'/api/state',{cookie})).value
 const abandoned=starters[0],eventId=`owner-abandon-${randomUUID()}`
  assert.equal((await request(address,'/api/abandon',{method:'POST',cookie,body:{eventId,reason:'voluntary',riderId:abandoned}})).status,200)
 const accepted=await request(address,'/api/abandon',{method:'POST',cookie,body:{eventId,reason:'voluntary',riderId:abandoned}})
  assert.equal(accepted.status,200,JSON.stringify(accepted.value));assert.equal(accepted.value.accepted,true);assert.equal(accepted.value.applicationTick,1)
 const conflict=await request(address,'/api/abandon',{method:'POST',cookie,body:{eventId,reason:'medical',riderId:abandoned}})
 assert.equal(conflict.status,409,'idempotency key cannot be reused with a different reason')
 const otherManager=await login(address,'manager-b',credentials['manager-b'])
 assert.equal((await request(address,'/api/abandon',{method:'POST',cookie:otherManager,body:{eventId:'foreign',reason:'voluntary',riderId:abandoned}})).status,403)
 const foreignRider=state.snapshot.groups.flatMap(g=>g.riders).find(r=>r.teamId!==state.identity.teamId).riderId
 assert.equal((await request(address,'/api/abandon',{method:'POST',cookie,body:{eventId:'foreign-rider',reason:'voluntary',riderId:foreignRider}})).status,403)
  const pending=server.store.withdrawalRequest(state.race.raceId,eventId)
  assert.equal(pending.status,'pending');assert.equal(pending.applicationTick,1)
 await server.close();server=null
 server=await startPlayableSandboxServer({port:0,databasePath:join(base,'sandbox.sqlite'),webRoot,scenarioName:'tour3-abandon',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
 address=server.address;cookie=await login(address,'manager-a',credentials['manager-a'])
 const recoveredDuplicate=await request(address,'/api/abandon',{method:'POST',cookie,body:{eventId,reason:'voluntary',riderId:abandoned}})
 assert.equal(recoveredDuplicate.status,200);assert.equal(recoveredDuplicate.value.duplicate,true,'checkpoint restoration preserves idempotency')
 let done=null
 for(let tick=0;tick<100;tick++){
  state=(await request(address,'/api/state',{cookie})).value
  done=await request(address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
  assert.equal(done.status,200,`tick ${tick} at ${state.snapshot.currentSecond}: ${JSON.stringify(done.value)}`);if(done.value.completed)break
  if(tick===0){
   const command=await request(address,'/api/command',{method:'POST',cookie,body:{commandId:'after-withdrawal-command',kind:'effort',payload:{level:'increased'},riderId:abandoned}})
   assert.equal(command.status,200);assert.equal(command.value.accepted,false);assert.equal(command.value.acknowledgement.reason,'rider_not_active_in_physical_state')
  }
 }
 assert.equal(done?.value.completed,true,'the remaining riders continue and finish the stage')
 state=await waitForState(address,cookie,value=>value.race.stageNumber===2&&value.race.status==='prepared')
 const first=server.store.campaignsForTour(state.tour.tourId)[0],firstResult=server.store.resultSummary(first.raceId)
 assert.equal(firstResult.stageResults.find(row=>row.rider_id===abandoned).status,'abandoned')
 assert.equal(firstResult.result.abandonmentHistory.length,1);assert.equal(firstResult.result.abandonmentHistory[0].reason,'voluntary')
 assert.equal(server.store.withdrawalRequest(first.raceId,eventId).status,'applied')
 assert.ok(!first.receipt.classification.some(row=>row.riderId===abandoned),'withdrawn rider is excluded from physical finish classification')
 assert.equal(first.receipt.withdrawalEvents.length,1)
 assert.equal(first.receipt.withdrawalEvents[0].tickIndex,1)
 assert.ok(first.receipt.ticks.slice(0,1).some(tick=>tick.withdrawalEvents?.some(event=>event.riderId===abandoned)))
 assert.equal(first.preparation.conditionCarryover.rows.find(row=>row.riderId===abandoned).eligibleNextStage,false)
 assert.equal(first.preparation.resourceCarryover.rows.find(row=>row.riderId===abandoned).eligibleNextStage,false)
 state=(await request(address,'/api/state',{cookie})).value
 assert.equal(state.race.stageNumber,2);assert.equal(state.race.status,'prepared')
 assert.deepEqual(state.identity.squad.map(row=>row.riderId),[starters[1]],'one eligible human rider continues as a singleton; abandoned rider cannot re-enter')
 assert.equal((await request(address,'/api/prepare',{method:'POST',cookie,body:{riderIds:[abandoned]}})).status,400)
 for(let stage=2;stage<=3;stage++){
  state=(await request(address,'/api/state',{cookie})).value;assert.equal(state.race.stageNumber,stage)
  if(stage===2)assert.equal(state.identity.squad.length,1)
  assert.equal((await request(address,'/api/start',{method:'POST',cookie})).status,200)
  for(let tick=0;tick<100;tick++){
   state=(await request(address,'/api/state',{cookie})).value
   done=await request(address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
   assert.equal(done.status,200,JSON.stringify(done.value));if(done.value.completed)break
  }
  assert.equal(done?.value.completed,true,`tour stage ${stage} completes with the remaining team`)
  if(stage<3)state=await waitForState(address,cookie,value=>value.race.stageNumber===stage+1)
  else state=await waitForState(address,cookie,value=>value.tour.complete)
 }
 const summary=(await request(address,'/api/state',{cookie})).value
 assert.equal(summary.tour.complete,true);assert.equal(summary.tour.stageResults[0].nonFinishers.find(row=>row.riderId===abandoned).status,'abandoned')
 assert.equal(summary.tour.stageResults[0].abandonmentHistory[0].reason,'voluntary')
 assert.ok(summary.tour.general.some(row=>row.riderId===starters[1]),'remaining teammate is included in final event classification')
 assert.ok(!summary.tour.general.some(row=>row.riderId===abandoned),'abandoned rider remains excluded from cumulative GC')
 console.log('PASS playable abandonment: audited BK6 withdrawal, durable request and restart, stage exclusion, singleton/team continuation, final GC')
}finally{await server?.close();await rm(base,{recursive:true,force:true})}
