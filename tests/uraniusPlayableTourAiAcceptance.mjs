import assert from 'node:assert/strict'
import { mkdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url))),webRoot=join(root,'.uranius-local','web')
const base=join(root,'.uranius-local',`tour-ai-acceptance-${randomUUID()}`)
await mkdir(base,{recursive:true})
const request=async(address,path,{method='GET',cookie,body}={})=>{
 const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})})
 const value=await response.json(),setCookie=response.headers.get('set-cookie')
 return {status:response.status,value,cookie:setCookie?.split(';')[0]??null}
}
const login=async(address,username,password)=>{
 const result=await request(address,'/api/login',{method:'POST',body:{username,password}})
 assert.equal(result.status,200)
 return result.cookie
}
let tourServer,aiServer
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
   assert.equal(tick.status,200);completed=tick.value;if(completed.completed)break
  }
  assert.ok(completed?.completed,`stage ${stage} reaches its verified finish within the bounded loop`)
  if(stage<3)assert.equal(completed.nextStage.stageNumber,stage+1)
  else assert.equal(completed.tourComplete,true)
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
 const receipt=aiServer.readRuntime().owner.readVerifiedReceipt()
 assert.ok(receipt.tacticalCommands?.records.some(row=>row.ownerId==='00000000-0000-4000-8000-000000009002'&&row.outcome.status==='applied'),
  'deterministic AI submits a tactical command that BK6 records and verifies')
 const aiCookieB=await login(aiServer.address,'manager-b',aiCreds['manager-b'])
 assert.equal((await request(aiServer.address,'/api/prepare',{method:'POST',cookie:aiCookieB,body:{riderIds:opponentRider?[opponentRider.riderId]:[]}})).status,403)
 console.log('PASS single-manager AI race: one human account, automatic AI roster, audited BK6 tactical effect and AI-team control rejection')
}finally{
 await tourServer?.close();await aiServer?.close();await rm(base,{recursive:true,force:true})
}
