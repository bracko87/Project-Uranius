import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { test } from 'node:test'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=process.cwd()
const cookieOf=response=>{const value=response.headers.get('set-cookie');assert.ok(value);return value.split(';',1)[0]}
async function request(base,path,{method='GET',cookie,body}={}){
 const response=await fetch(`${base}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})})
 const text=await response.text();let value=null;try{value=JSON.parse(text)}catch{}
 return {status:response.status,value,text}
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function waitForState(base,cookie,predicate){const deadline=Date.now()+15_000;let value
 while(Date.now()<deadline){value=(await request(base,'/api/state',{cookie})).value;if(predicate(value))return value;await pause(20)}
 assert.fail(`timed out waiting for verification state transition: ${JSON.stringify(value?.race)}`)}
async function startRace(server,base,cookie,credentials,alreadyPrepared=false){
 let state=(await request(base,'/api/state',{cookie})).value
 if(!alreadyPrepared){const own=state.identity.squad.slice(0,3).map(row=>row.riderId)
  assert.equal((await request(base,'/api/prepare',{method:'POST',cookie,body:{riderIds:own}})).status,200)}
 const start=await request(base,'/api/start',{method:'POST',cookie,body:{}})
 assert.equal(start.status,200,JSON.stringify(start.value))
 return server.readCampaign()
}

test('playable standalone ITT and multistage ITT use audited BK6 starts, recovery, elapsed GC and AI teams',async t=>{
 const scratch=join(root,'.uranius-local','sandbox-tests',randomUUID())
 const standaloneDb=join(scratch,'itt','.uranius-local','sandbox.sqlite')
 let server=null,tour=null
 t.after(async()=>{if(server)await server.close();if(tour)await tour.close()})
 server=await startPlayableSandboxServer({port:0,databasePath:standaloneDb,scenarioName:'itt',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
 const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
 let base=server.address
 const loginResponse=await fetch(`${base}/api/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'manager-a',password:credentials['manager-a']})})
 assert.equal(loginResponse.status,200);let cookie=cookieOf(loginResponse)
 let state=(await request(base,'/api/state',{cookie})).value
 assert.equal(state.race.individualTimeTrial,true);assert.equal(state.race.opponentMode,'ai')
 let campaign=await startRace(server,base,cookie,credentials)
 const schedule=campaign.evidence.individualTimeTrial
 assert.ok(schedule);assert.equal(schedule.startIntervalSeconds,30);assert.equal(schedule.draftingPolicy,'no_competitor_drafting_v1')
 assert.equal(schedule.entries.length,campaign.evidence.stage.riders.length)
   const stateReply=await request(base,'/api/state',{cookie});state=stateReply.value
   assert.ok(state?.race,`state request ${stateReply.status} failed: ${stateReply.text}`)
 assert.equal(state.itt.standings.length,schedule.entries.length)
 assert.equal(state.itt.standings.filter(row=>row.status==='racing').length,1,'only the scheduled first starter is active at race opening')
 let firstTick=await request(base,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
 assert.equal(firstTick.status,200)
 state=(await request(base,'/api/state',{cookie})).value
 assert.equal(state.itt.standings.filter(row=>row.status==='racing').length,1,'riders without a movement path remain queued until their scheduled start tick is processed')
 const firstActive=state.snapshot.groups.flatMap(group=>group.riders).find(row=>row.teamId===state.identity.teamId)
 if(firstActive){const command=await request(base,'/api/command',{method:'POST',cookie,body:{commandId:'playable-itt-effort',riderId:firstActive.riderId,
   kind:'effort',payload:{level:'increased'}}});assert.equal(command.status,200);assert.equal(command.value.acknowledgement.status,'queued')}
 await server.close();server=null
 server=await startPlayableSandboxServer({port:0,databasePath:standaloneDb,scenarioName:'itt',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
 base=server.address
 const relog=await fetch(`${base}/api/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'manager-a',password:credentials['manager-a']})})
 assert.equal(relog.status,200);cookie=cookieOf(relog)
 state=(await request(base,'/api/state',{cookie})).value
 assert.equal(state.race.status,'running');assert.equal(state.snapshot.completedTicks,1)
 assert.equal(state.itt.standings.filter(row=>row.status==='racing').length,1,'checkpoint restart preserves the active rider and pending start queue')
 let completed=null
 for(let count=0;count<80;count++){
   const stateReply=await request(base,'/api/state',{cookie});state=stateReply.value
   assert.ok(state?.race,`state request ${stateReply.status} failed: ${stateReply.text}`)
   if(state.race.status==='completed')break
   assert.ok(state.snapshot,`running ITT exposes an authoritative snapshot at tick ${count}: ${JSON.stringify(state.race)}`)
  completed=await request(base,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
  assert.equal(completed.status,200,JSON.stringify(completed.value));if(completed.value.completed)break
 }
 assert.equal(completed?.value.completed,true,'standalone staggered race reaches audited finalization')
 await waitForState(base,cookie,value=>value.verification?.status==='verified'&&!!value.finalResults)
 campaign=server.readCampaign();const receipt=campaign.receipt
 assert.equal(receipt.receiptVersion,'043BK6_ITT_physical_receipt_v1')
 const starts=receipt.ticks.flatMap(tick=>tick.individualStartEvents??[])
 assert.deepEqual(starts.map(event=>[event.riderId,event.raceSecond]),schedule.entries.map(entry=>[entry.riderId,entry.startRaceSecond]))
 const movement=receipt.ticks.flatMap(tick=>tick.groups)
 for(const entry of schedule.entries){const riderRows=movement.filter(row=>row.riderIds.includes(entry.riderId))
  assert.ok(riderRows.length>0);assert.equal(Math.min(...riderRows.map(row=>row.fromSecond)),entry.startRaceSecond,
   'no rider moves or spends physical energy before their scheduled release')
  assert.ok(riderRows.every(row=>row.riderIds.length===1),'ITT physical paths remain isolated from competitor drafting')}
 assert.equal(receipt.classification.every(row=>row.status==='finished'&&row.elapsedSeconds===row.finishRaceSecond-row.startRaceSecond),true)
 assert.equal(new Set(receipt.classification.map(row=>row.rank)).size,receipt.classification.length)
 const effort=receipt.tacticalCommands?.records.find(row=>row.commandId==='playable-itt-effort')
 assert.ok(effort&&effort.outcome.status==='applied','human effort command executes inside the restarted ITT session')
 assert.ok(effort.outcome.effects.some(effect=>effect.kind==='energy'&&Number(effect.after)<Number(effect.before)),
  'playable ITT effort has an audited physical energy consequence')
 const persisted=server.store.resultSummary(campaign.raceId)
 assert.ok(persisted);assert.equal(persisted.stageResults.length,schedule.entries.length)
 assert.ok(persisted.stageResults.every(row=>row.status==='finished'&&Number.isFinite(row.elapsed_seconds)))
 assert.equal(server.readCampaign().verificationJob.status,'verified','durable job completed mandatory audit and replay')
 console.log('PASS playable standalone ITT: staggered BK6 movement, no drafting, elapsed classification, AI opposition and restart recovery')

 const tourDb=join(scratch,'tour','.uranius-local','sandbox.sqlite')
 tour=await startPlayableSandboxServer({port:0,databasePath:tourDb,scenarioName:'tour3-itt',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
 const tourCredentials=Object.fromEntries(tour.credentials.map(row=>[row.username,row.password]))
 let tourBase=tour.address
 const tourLogin=await fetch(`${tourBase}/api/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'manager-a',password:tourCredentials['manager-a']})})
 assert.equal(tourLogin.status,200);const tourCookie=cookieOf(tourLogin)
 const scheduleRows=tour.store.campaignsForTour((await request(tourBase,'/api/state',{cookie:tourCookie})).value.tour.tourId)
 assert.equal(scheduleRows.length,3);assert.equal(scheduleRows[1].schedule.individualTimeTrial,true)
 let stage2Receipt=null,stage2WithdrawnId=null
 for(let stage=1;stage<=3;stage++){
  let tourState=(await request(tourBase,'/api/state',{cookie:tourCookie})).value
  assert.equal(tourState.race.stageNumber,stage)
  if(stage===1){const chosen=tourState.identity.squad.slice(0,3).map(row=>row.riderId)
   assert.equal((await request(tourBase,'/api/prepare',{method:'POST',cookie:tourCookie,body:{riderIds:chosen}})).status,200)}
  assert.equal((await request(tourBase,'/api/start',{method:'POST',cookie:tourCookie})).status,200)
  const active=tour.store.campaign(tourState.race.raceId)
  if(stage===3)assert.ok(!active.evidence.stage.riders.some(row=>row.riderId===stage2WithdrawnId),
   'withdrawn ITT rider cannot re-enter the subsequent physical stage')
  if(stage===2){assert.ok(active.evidence.individualTimeTrial,'tour ITT stage uses the BK6 start-clock evidence contract')
   assert.equal(active.evidence.riderLifecycleVersion,'043AB01_bk6_rider_lifecycle_v1')
   for(let tick=0;tick<2;tick++){tourState=(await request(tourBase,'/api/state',{cookie:tourCookie})).value
    const advanced=await request(tourBase,'/api/tick',{method:'POST',cookie:tourCookie,body:{expectedStateVersion:tourState.snapshot.stateVersion}})
    assert.equal(advanced.status,200,JSON.stringify(advanced.value))}
   tourState=(await request(tourBase,'/api/state',{cookie:tourCookie})).value
   const withdrawing=tourState.snapshot.groups.flatMap(group=>group.riders).find(row=>row.teamId===tourState.identity.teamId)
   assert.ok(withdrawing)
   const abandonment=await request(tourBase,'/api/abandon',{method:'POST',cookie:tourCookie,body:{eventId:'playable-itt-stage-withdrawal',riderId:withdrawing.riderId,reason:'voluntary'}})
   assert.equal(abandonment.status,200);assert.equal(abandonment.value.accepted,true,'a started ITT entrant can withdraw through the canonical lifecycle')
  }
  let result=null
  for(let count=0;count<80;count++){
   tourState=(await request(tourBase,'/api/state',{cookie:tourCookie})).value
   result=await request(tourBase,'/api/tick',{method:'POST',cookie:tourCookie,body:{expectedStateVersion:tourState.snapshot.stateVersion}})
   assert.equal(result.status,200,JSON.stringify(result.value));if(result.value.completed)break
  }
  assert.equal(result?.value.completed,true,`tour stage ${stage} is audited and advanced`)
  if(stage<3)tourState=await waitForState(tourBase,tourCookie,value=>value.race.stageNumber===stage+1)
  else tourState=await waitForState(tourBase,tourCookie,value=>value.tour.complete)
  if(stage===2){stage2Receipt=tour.store.campaign(active.raceId).receipt
   const results=tour.store.resultSummary(active.raceId)
   assert.ok(results.stageResults.filter(row=>row.status==='finished').every(row=>Number.isFinite(row.elapsed_seconds)))
   const abandoned=results.stageResults.find(row=>row.status==='abandoned')
   assert.ok(abandoned&&stage2Receipt.classification.find(row=>row.riderId===abandoned.rider_id)?.status==='withdrawn',
    'ITT withdrawal remains distinct from DNF and is carried into stage eligibility')
   stage2WithdrawnId=abandoned.rider_id
   for(const row of results.stageResults.filter(row=>row.status==='finished')){const physical=stage2Receipt.classification.find(entry=>entry.riderId===row.rider_id)
    assert.equal(row.elapsed_seconds,Math.floor(physical.elapsedSeconds),'tour result row uses each ITT rider elapsed time')}
   assert.ok(stage2Receipt.classification.some(row=>row.elapsedSeconds!==row.finishRaceSecond),
    'tour classification uses each rider elapsed time, not absolute race clock')}
  if(stage<3){tourState=(await request(tourBase,'/api/state',{cookie:tourCookie})).value;assert.equal(tourState.race.stageNumber,stage+1)
   if(stage===2){assert.equal(tourState.race.individualTimeTrial,false)
    const next=tour.store.campaign(tourState.race.raceId)
    assert.ok(!Object.values(next.preparation.selections).flat().includes(stage2WithdrawnId),
     'withdrawn ITT rider is excluded from subsequent stage preparation')}
 }
 }
 const final=(await request(tourBase,'/api/state',{cookie:tourCookie})).value
 assert.equal(final.tour.complete,true);assert.equal(final.tour.completedStages,3)
 assert.ok(final.tour.general.length>=2,'GC includes all three audited stages including the ITT elapsed time')
 assert.equal(final.tour.stageSchedule[1].individualTimeTrial,true)
 for(const gc of final.tour.general){const stageTotal=scheduleRows.reduce((total,row)=>{
   const result=tour.store.resultSummary(row.raceId),stageTime=result?.result?.classification?.general?.find(entry=>entry.riderId===gc.riderId)
   return total+(stageTime?.totalTimeSeconds??0)
  },0);assert.equal(gc.totalTimeSeconds,stageTotal,'final GC equals the sum of independently finalized stage elapsed times')}
 await tour.close();tour=null
  tour=await startPlayableSandboxServer({port:0,databasePath:tourDb,scenarioName:'tour3',opponentMode:'ai',playbackIntervalMs:0,log:()=>{}})
  const normalTourRows=tour.store.campaignsForTour('00000000-0000-4000-8000-000000009340')
  assert.equal(normalTourRows.length,3);assert.equal(new Set([...normalTourRows.map(row=>row.raceId),...scheduleRows.map(row=>row.raceId)]).size,6,
   'ITT tour stage identities do not collide with existing quick-tour identities in the persistent sandbox')
  await tour.close();tour=null
 console.log('PASS playable three-stage AI tour: integrated ITT stage, elapsed-time stage results, cumulative GC and stage continuation')
})
