import assert from 'node:assert/strict'
import { mkdir, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const base=join(root,'.uranius-local',`realistic-field-${randomUUID()}`)
const databasePath=join(base,'sandbox.sqlite')
const maxDatabaseBytes=1024**3,deadlineMs=15*60*1000
await mkdir(base,{recursive:true})
const request=async(address,path,{method='GET',cookie,body}={})=>{
  const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})})
  return {status:response.status,value:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]??null}
}
const databaseFootprint=async()=>{
  let total=0
  for(const suffix of ['', '-wal', '-shm'])try{total+=(await stat(databasePath+suffix)).size}catch{}
  return total
}
let server
try{
  const started=performance.now(),memory={rss:0,heap:0}
  server=await startPlayableSandboxServer({port:0,databasePath,webRoot:join(root,'.uranius-local','web'),
    scenarioName:'flat',requestedDistance:'100',opponentMode:'ai',fieldSize:50,playbackIntervalMs:0,log:()=>{}})
  const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
  const login=await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})
  assert.equal(login.status,200)
  let state=(await request(server.address,'/api/state',{cookie:login.cookie})).value
  assert.equal(state.race.fieldSize,50);assert.equal(state.race.distanceKm,100)
  assert.equal((await request(server.address,'/api/prepare',{method:'POST',cookie:login.cookie,body:{riderIds:state.identity.squad.map(row=>row.riderId)}})).status,200)
  assert.equal((await request(server.address,'/api/start',{method:'POST',cookie:login.cookie,body:{}})).status,200)
  state=(await request(server.address,'/api/state',{cookie:login.cookie})).value
  let version=state.snapshot.stateVersion,completed=null,ticks=0,eventCursor=0,eventBytes=0,pollMs=0
  while(!completed?.completed){
    assert.ok(performance.now()-started<deadlineMs,'bounded 15-minute realistic stage deadline')
    const tick=await request(server.address,'/api/tick',{method:'POST',cookie:login.cookie,body:{expectedStateVersion:version}})
    assert.equal(tick.status,200,JSON.stringify(tick.value));completed=tick.value;version=tick.value.stateVersion;ticks++
    const usage=process.memoryUsage();memory.rss=Math.max(memory.rss,usage.rss);memory.heap=Math.max(memory.heap,usage.heapUsed)
    const dbBytes=await databaseFootprint()
    assert.ok(dbBytes<=maxDatabaseBytes,`local SQLite store exceeded the 1 GiB bounded test budget (${dbBytes} bytes)`)
    if(ticks%25===0||completed.completed){
      const before=performance.now(),poll=await request(server.address,`/api/poll?afterSequence=${eventCursor}`,{cookie:login.cookie})
      pollMs+=performance.now()-before;assert.equal(poll.status,200)
      eventBytes+=Buffer.byteLength(JSON.stringify(poll.value));eventCursor=poll.value.cursor
      console.log(`PROGRESS 50-rider 100-km race: ${ticks} ticks, SQLite=${(dbBytes/1024/1024).toFixed(1)} MiB, RSS=${(memory.rss/1024/1024).toFixed(1)} MiB`)
    }
    assert.ok(ticks<2000,'normal 30-second BK6 tick progression stays within the bounded acceptance loop')
  }
  const receipt=server.readRuntime().owner.readVerifiedReceipt()
  assert.ok(receipt,'standard BK6 independent audit and mandatory deterministic replay complete')
  assert.equal(receipt.classification.length,50)
  assert.equal(new Set(receipt.classification.map(row=>row.riderId)).size,50)
  assert.ok(receipt.tacticalCommands?.records.some(row=>row.ownerId==='00000000-0000-4000-8000-000000009002'&&row.outcome.status==='applied'))
  const campaign=server.readCampaign(),finalDbBytes=await databaseFootprint()
  console.log(`PASS realistic AI field race: 50 riders / 100 km, ${ticks} ticks, ${receipt.classification.length}/50 classified`)
  console.log(`REALISTIC_FIELD_RESULT ${JSON.stringify({distanceKm:100,riders:50,ticks,completedInMs:+(performance.now()-started).toFixed(1),receiptBytes:Buffer.byteLength(JSON.stringify(receipt)),checkpointBytes:Buffer.byteLength(JSON.stringify(campaign.checkpoint)),databaseBytes:finalDbBytes,sampledPeakRssMiB:+(memory.rss/1024/1024).toFixed(1),sampledPeakHeapMiB:+(memory.heap/1024/1024).toFixed(1),incrementalPollBytes:eventBytes,incrementalPollCount:Math.ceil(ticks/25),incrementalPollTotalMs:+pollMs.toFixed(1)})}`)
}finally{
  await server?.close()
  await rm(base,{recursive:true,force:true})
}
