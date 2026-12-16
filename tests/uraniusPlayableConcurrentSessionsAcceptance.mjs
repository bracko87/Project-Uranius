import assert from 'node:assert/strict'
import { mkdir, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const base=join(root,'.uranius-local',`concurrent-races-${randomUUID()}`)
await mkdir(base,{recursive:true})
const make=async(index)=>startPlayableSandboxServer({port:0,databasePath:join(base,`race-${index}`,'sandbox.sqlite'),
  webRoot:join(root,'.uranius-local','web'),scenarioName:'quick-ai',opponentMode:'ai',fieldSize:20,playbackIntervalMs:0,log:()=>{}})
const request=async(server,path,{method='GET',cookie,body}={})=>{
  const response=await fetch(`${server.address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})})
  return {status:response.status,value:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]??null}
}
const footprint=async(path)=>{let total=0;for(const suffix of ['','-wal','-shm'])try{total+=(await stat(path+suffix)).size}catch{};return total}
const sessions=[]
try{
  const started=performance.now()
  sessions.push(...await Promise.all([make(1),make(2)]))
  const clients=await Promise.all(sessions.map(async server=>{
    const passwords=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
    const login=await request(server,'/api/login',{method:'POST',body:{username:'manager-a',password:passwords['manager-a']}})
    assert.equal(login.status,200)
    const cookie=login.cookie
    let state=(await request(server,'/api/state',{cookie})).value
    assert.equal(state.race.fieldSize,20);assert.equal(state.race.opponentMode,'ai')
    assert.equal((await request(server,'/api/prepare',{method:'POST',cookie,body:{riderIds:state.identity.squad.map(row=>row.riderId)}})).status,200)
    assert.equal((await request(server,'/api/start',{method:'POST',cookie,body:{}})).status,200)
    state=(await request(server,'/api/state',{cookie})).value
    return {server,cookie,version:state.snapshot.stateVersion,complete:false,ticks:0}
  }))
  let peakRss=process.memoryUsage().rss
  while(clients.some(client=>!client.complete)){
    await Promise.all(clients.filter(client=>!client.complete).map(async client=>{
      let response=await request(client.server,'/api/tick',{method:'POST',cookie:client.cookie,body:{expectedStateVersion:client.version}})
      if(response.status===409&&response.value.error==='stale_tick_request'){
        const state=(await request(client.server,'/api/state',{cookie:client.cookie})).value
        response=await request(client.server,'/api/tick',{method:'POST',cookie:client.cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
      }
      assert.equal(response.status,200,JSON.stringify(response.value))
      client.version=response.value.stateVersion;client.complete=response.value.completed;client.ticks++
    }))
    peakRss=Math.max(peakRss,process.memoryUsage().rss)
  }
  const verificationDeadline=Date.now()+30_000
  while(clients.some(client=>client.server.readCampaign().verificationJob?.status!=='verified')&&Date.now()<verificationDeadline)
    await new Promise(resolve=>setTimeout(resolve,25))
  assert.ok(clients.every(client=>client.server.readCampaign().verificationJob?.status==='verified'),
    'concurrent races expose their receipts only after each background audit and replay pass')
  const results=clients.map(client=>{
    const receipt=client.server.readRuntime().owner.readVerifiedReceipt()
    assert.ok(receipt&&receipt.classification.length===20)
    const campaign=client.server.readCampaign()
    assert.equal(campaign.status,'completed')
    assert.equal(client.server.store.tickEvidence(campaign.raceId).length,client.ticks)
    assert.ok(client.server.store.commandHistory(campaign.raceId).some(row=>row.status==='applied'),'AI tactics use the audited command path')
    const dbPath=client.server.store.path
    return {ticks:client.ticks,classified:receipt.classification.length,receiptBytes:Buffer.byteLength(JSON.stringify(receipt)),
      checkpointBytes:Buffer.byteLength(JSON.stringify(campaign.checkpoint)),databaseBytes:footprint(dbPath),
      diagnostics:client.server.diagnostics()}
  })
  for(const result of results)result.databaseBytes=await result.databaseBytes
  console.log('CONCURRENT_PLAYABLE_SESSIONS '+JSON.stringify({sessions:results.length,fields:results.map(()=>20),totalClassified:results.reduce((n,row)=>n+row.classified,0),
    totalTicks:results.reduce((n,row)=>n+row.ticks,0),elapsedMs:+(performance.now()-started).toFixed(1),sampledPeakRssMiB:+(peakRss/1048576).toFixed(1),
    perRace:results.map(({diagnostics,...row})=>({...row,physicalTickMs:diagnostics.execution.physicalTickMs,
      checkpointGenerationMs:diagnostics.execution.checkpointGenerationMs,transitionPersistenceMs:diagnostics.execution.transitionPersistenceMs}))}))
}finally{
  await Promise.all(sessions.map(server=>server.close()))
  await rm(base,{recursive:true,force:true})
}
