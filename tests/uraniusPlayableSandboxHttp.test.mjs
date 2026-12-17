import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { rmSync } from 'node:fs'
import { once } from 'node:events'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=process.cwd(),dbPath=join(root,'.uranius-local','sandbox-tests',randomUUID(),'.uranius-local','sandbox.sqlite')
const takeCookie=response=>{
  const value=response.headers.get('set-cookie')
  assert.ok(value,'expected session Set-Cookie')
  return value.split(';',1)[0]
}
async function request(base,path,{method='GET',cookie,body}={}){
  let response
  try { response=await fetch(`${base}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})}) }
  catch(error) { throw new Error(`request ${method} ${path} failed: ${error instanceof Error?error.message:String(error)}`,{cause:error}) }
  const text=await response.text();let data=null
  try{data=JSON.parse(text)}catch{ }
  return {response,data}
}

test('two-manager race is private, resumable, audited and transactionally finalized',async t=>{
  const log=[]
  let running=await startPlayableSandboxServer({port:0,databasePath:dbPath,log:message=>log.push(message)})
  t.after(async()=>{if(running)await running.close()})
  const creds=Object.fromEntries(running.credentials.map(row=>[row.username,row.password]))
  assert.deepEqual(Object.keys(creds).sort(),['manager-a','manager-b'])
  const base=running.address
  const login=async (username,loginBase=base)=>{
    const {response,data}=await request(loginBase,'/api/login',{method:'POST',body:{username,password:creds[username]}})
    assert.equal(response.status,200);return takeCookie(response)
  }
  let cookieA=await login('manager-a'),cookieB=await login('manager-b')
  let stateA=(await request(base,'/api/state',{cookie:cookieA})).data
  let stateB=(await request(base,'/api/state',{cookie:cookieB})).data
  assert.equal(stateA.identity.squad.length,10);assert.equal(stateB.identity.squad.length,10)
  assert.notEqual(stateA.identity.teamId,stateB.identity.teamId)
  assert.equal(stateA.identity.credits,10_000);assert.equal(stateB.identity.credits,10_000)
  assert.equal((await request(base,'/api/state')).response.status,401)
  const idsA=stateA.identity.squad.slice(0,2).map(row=>row.riderId),idsB=stateB.identity.squad.slice(0,2).map(row=>row.riderId)
  assert.equal((await request(base,'/api/prepare',{method:'POST',cookie:cookieA,body:{riderIds:idsB}})).response.status,400)
  assert.equal((await request(base,'/api/prepare',{method:'POST',cookie:cookieA,body:{riderIds:idsA}})).response.status,200)
  assert.equal((await request(base,'/api/prepare',{method:'POST',cookie:cookieB,body:{riderIds:idsB}})).response.status,200)
  const started=await request(base,'/api/start',{method:'POST',cookie:cookieA,body:{}})
  assert.equal(started.response.status,200,JSON.stringify(started.data))
  const commandId='playtest-resume-effort-once'
  const queued=await request(base,'/api/command',{method:'POST',cookie:cookieA,body:{commandId,kind:'effort',payload:{level:'increased'},riderId:idsA[0]}})
  assert.equal(queued.response.status,200);assert.equal(queued.data.acknowledgement.status,'queued')
  assert.equal((await request(base,'/api/command',{method:'POST',cookie:cookieB,body:{commandId:'foreign-rider-command',kind:'effort',payload:{level:'increased'},riderId:idsA[0]}})).data.accepted,false)
  const preRestart=running.readCampaign();assert.ok(preRestart.checkpoint);assert.equal(preRestart.stateVersion>0,true)
  await running.close();running=null

  running=await startPlayableSandboxServer({port:0,databasePath:dbPath,webRoot:join(root,'.uranius-local','web'),log:message=>log.push(message)})
  const resumedBase=running.address
  cookieA=await login('manager-a',resumedBase);cookieB=await login('manager-b',resumedBase)
  stateA=(await request(resumedBase,'/api/state',{cookie:cookieA})).data
  stateB=(await request(resumedBase,'/api/state',{cookie:cookieB})).data
  assert.equal(stateA.race.status,'running');assert.equal(stateA.snapshot.completedTicks,0)
  assert.deepEqual(stateA.snapshot,stateB.snapshot)
  const restoredVersion=stateA.snapshot.stateVersion
  const firstTick=await request(resumedBase,'/api/tick',{method:'POST',cookie:cookieA,body:{expectedStateVersion:restoredVersion}})
  assert.equal(firstTick.response.status,200,JSON.stringify(firstTick.data))
  const duplicateTick=await request(resumedBase,'/api/tick',{method:'POST',cookie:cookieA,body:{expectedStateVersion:restoredVersion}})
  assert.equal(duplicateTick.response.status,409);assert.equal(duplicateTick.data.error,'stale_tick_request')
  stateA=(await request(resumedBase,'/api/state',{cookie:cookieA})).data
  assert.ok(stateA.acknowledgements.some(row=>row.commandId===commandId&&row.status==='applied'),JSON.stringify(stateA.acknowledgements))
  const duplicate=await request(resumedBase,'/api/command',{method:'POST',cookie:cookieA,body:{commandId,kind:'effort',payload:{level:'increased'},riderId:idsA[0]}})
  assert.equal(duplicate.response.status,200);assert.equal(duplicate.data.acknowledgement.status,'applied')
  let ticks=1,last=firstTick
  while(!last.data.completed&&ticks<400){stateA=(await request(resumedBase,'/api/state',{cookie:cookieA})).data
    last=await request(resumedBase,'/api/tick',{method:'POST',cookie:cookieA,body:{expectedStateVersion:stateA.snapshot.stateVersion}})
    assert.equal(last.response.status,200,JSON.stringify({error:last.data,receiptRows:running.readCampaign().receipt?.classification?.length,
      frozenRiders:running.readCampaign().evidence?.stage?.riders?.length,
      classification:running.readCampaign().receipt?.classification}));ticks++}
  assert.equal(last.data.completed,true,`race did not finish in ${ticks} ticks`)
  assert.equal(last.data.finalResults,false,'physical completion must not publish classification before asynchronous verification')
  stateA=(await request(resumedBase,'/api/state',{cookie:cookieA})).data
  const verificationDeadline=Date.now()+15_000
  while(!stateA.finalResults&&Date.now()<verificationDeadline){await new Promise(resolve=>setTimeout(resolve,25));stateA=(await request(resumedBase,'/api/state',{cookie:cookieA})).data}
  stateB=(await request(resumedBase,'/api/state',{cookie:cookieB})).data
  assert.equal(stateA.race.status,'completed');assert.ok(stateA.finalResults)
  assert.equal(stateA.verification.status,'verified')
  assert.deepEqual(stateA.finalResults,stateB.finalResults)
  assert.equal(stateA.finalResults.result.classification.general.length,4)
  assert.equal(stateA.finalResults.stageResults.length,4)
  assert.equal(stateA.finalResults.result.authority.official,false)
  assert.equal(running.store.managerBalance(stateA.identity.teamId).credits>10_000,true)
  const summary=running.store.resultSummary(stateA.race.raceId)
  assert.ok(summary);assert.equal(summary.ledger.reduce((sum,row)=>sum+row.amount,0),0)
  const events=running.store.readEvents(stateA.race.raceId,0)
  assert.ok(events.some(event=>event.kind==='race_state'))
  const oldCookie=cookieA
  await request(resumedBase,'/api/logout',{method:'POST',cookie:cookieA,body:{}})
  assert.equal((await request(resumedBase,'/api/state',{cookie:oldCookie})).response.status,401)
  assert.ok(log.some(line=>line.includes('Recovered a checkpointed local race')))
})

test('abrupt Node process loss recovers after lease expiry without losing a pending command',async t=>{
  const dbPath=join(root,'.uranius-local','sandbox-process-tests',randomUUID(),'.uranius-local','sandbox.sqlite')
  const entryUrl=new URL('../scripts/uranius-playable-sandbox-server.mjs',import.meta.url).href
  // Only the killed worker needs a short lease. Recovery includes password hashing
  // and multiple HTTP requests before the first tick, so use the server default there.
  async function launch(options={}){
    const source=`import {startPlayableSandboxServer} from ${JSON.stringify(entryUrl)}; const app=await startPlayableSandboxServer({port:0,databasePath:${JSON.stringify(dbPath)},...${JSON.stringify(options)}}); console.log('READY_JSON='+JSON.stringify({address:app.address,credentials:app.credentials}));`
    const child=spawn(process.execPath,['--input-type=module','-e',source],{cwd:root,stdio:['ignore','pipe','pipe']})
    const lines=[];let stderr=''
    child.stderr.setEncoding('utf8');child.stderr.on('data',chunk=>{stderr+=chunk})
    child.stdout.setEncoding('utf8')
    const ready=new Promise((resolve,reject)=>{
      let buffer=''
      child.stdout.on('data',chunk=>{buffer+=chunk;for(;;){const at=buffer.indexOf('\n');if(at<0)break;const line=buffer.slice(0,at).trim();buffer=buffer.slice(at+1);lines.push(line)
        if(line.startsWith('READY_JSON=')){try{resolve(JSON.parse(line.slice(11)))}catch(error){reject(error)}}}})
      child.once('error',reject);child.once('exit',(code,signal)=>reject(new Error(`sandbox process exited before ready (${code??signal}): ${stderr}`)))
    })
    const value=await ready;return {child,value,lines,stderr:()=>stderr}
  }
  let first=await launch({workerLeaseMs:100}),second=null
  try{
    const creds=Object.fromEntries(first.value.credentials.map(row=>[row.username,row.password]))
    const login=async(base,name)=>{const {response}=await request(base,'/api/login',{method:'POST',body:{username:name,password:creds[name]}});assert.equal(response.status,200);return takeCookie(response)}
    const cookieA=await login(first.value.address,'manager-a'),cookieB=await login(first.value.address,'manager-b')
    const stateA=(await request(first.value.address,'/api/state',{cookie:cookieA})).data
    const stateB=(await request(first.value.address,'/api/state',{cookie:cookieB})).data
    const ridersA=stateA.identity.squad.slice(0,2).map(row=>row.riderId),ridersB=stateB.identity.squad.slice(0,2).map(row=>row.riderId)
    await request(first.value.address,'/api/prepare',{method:'POST',cookie:cookieA,body:{riderIds:ridersA}})
    await request(first.value.address,'/api/prepare',{method:'POST',cookie:cookieB,body:{riderIds:ridersB}})
    assert.equal((await request(first.value.address,'/api/start',{method:'POST',cookie:cookieA,body:{}})).response.status,200)
    const commandId='pending-across-abrupt-process-loss'
    assert.equal((await request(first.value.address,'/api/command',{method:'POST',cookie:cookieA,body:{commandId,kind:'effort',payload:{level:'increased'},riderId:ridersA[0]}})).data.acknowledgement.status,'queued')
    first.child.kill('SIGKILL');await once(first.child,'exit');first=null
    await new Promise(resolve=>setTimeout(resolve,150))
    second=await launch()
    assert.deepEqual(second.value.credentials,[],'existing local identities are reused, not recreated')
    assert.ok(second.lines.some(line=>line.includes('Recovered a checkpointed local race')))
    const cookie=await login(second.value.address,'manager-a')
    const restored=(await request(second.value.address,'/api/state',{cookie})).data
    assert.equal(restored.race.status,'running');assert.equal(restored.snapshot.completedTicks,0)
    const step=await request(second.value.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:restored.snapshot.stateVersion}})
    assert.equal(step.response.status,200,JSON.stringify(step.data))
    const after=(await request(second.value.address,'/api/state',{cookie})).data
    assert.ok(after.acknowledgements.some(row=>row.commandId===commandId&&row.status==='applied'))
    assert.equal(after.snapshot.completedTicks,1)
  }finally{
    if(first?.child.exitCode===null){first.child.kill('SIGKILL');await once(first.child,'exit')}
    if(second?.child.exitCode===null){second.child.kill('SIGKILL');await once(second.child,'exit')}
  }
})

test('server-owned automatic playback commits authoritative ticks without a browser tick request',async t=>{
  const directory=join(root,'.uranius-local','sandbox-autoplay-tests',randomUUID())
  const localDatabase=join(directory,'.uranius-local','sandbox.sqlite')
  let running=await startPlayableSandboxServer({port:0,databasePath:localDatabase,playbackIntervalMs:250,log:()=>{}})
  t.after(async()=>{if(running)await running.close();rmSync(directory,{recursive:true,force:true})})
  assert.equal(running.scenario.playbackIntervalMs,250)
  const credentials=Object.fromEntries(running.credentials.map(row=>[row.username,row.password]))
  const login=async username=>{
    const {response}=await request(running.address,'/api/login',{method:'POST',body:{username,password:credentials[username]}})
    assert.equal(response.status,200);return takeCookie(response)
  }
  const cookieA=await login('manager-a'),cookieB=await login('manager-b')
  const stateA=(await request(running.address,'/api/state',{cookie:cookieA})).data
  const stateB=(await request(running.address,'/api/state',{cookie:cookieB})).data
  const ridersA=stateA.identity.squad.slice(0,2).map(row=>row.riderId)
  const ridersB=stateB.identity.squad.slice(0,2).map(row=>row.riderId)
  assert.equal((await request(running.address,'/api/prepare',{method:'POST',cookie:cookieA,body:{riderIds:ridersA}})).response.status,200)
  assert.equal((await request(running.address,'/api/prepare',{method:'POST',cookie:cookieB,body:{riderIds:ridersB}})).response.status,200)
  assert.equal((await request(running.address,'/api/start',{method:'POST',cookie:cookieA,body:{}})).response.status,200)
  const opening=running.readCampaign().stateVersion
  const limit=Date.now()+10_000
  while(Date.now()<limit&&running.readCampaign().stateVersion<=opening) await new Promise(resolve=>setTimeout(resolve,25))
  assert.ok(running.readCampaign().stateVersion>opening,'server playback did not advance an authoritative state version')
  const persisted=running.readCampaign()
  assert.ok(persisted.snapshot.simulationTick>0,JSON.stringify({opening,version:persisted.stateVersion,snapshot:persisted.snapshot}))
  assert.ok(persisted.checkpoint)
  assert.equal((await request(running.address,'/api/state',{cookie:cookieA})).data.race.playbackIntervalMs,250)
})
