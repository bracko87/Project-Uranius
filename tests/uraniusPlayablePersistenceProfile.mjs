import assert from 'node:assert/strict'
import { mkdir, rm, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const base=join(root,'.uranius-local',`persistence-profile-${randomUUID()}`)
await mkdir(base,{recursive:true})
const request=async(address,path,{method='GET',cookie,body}={})=>{
  const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})})
  return {status:response.status,value:await response.json(),bytes:Number(response.headers.get('content-length')??0)}
}
const server=await startPlayableSandboxServer({port:0,databasePath:join(base,'sandbox.sqlite'),webRoot:join(root,'.uranius-local','web'),
  scenarioName:'quick-ai',opponentMode:'ai',fieldSize:50,playbackIntervalMs:0,log:()=>{}})
try{
  const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
  const loginResponse=await fetch(`${server.address}/api/login`,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({username:'manager-a',password:credentials['manager-a']})})
  assert.equal(loginResponse.status,200)
  const cookie=loginResponse.headers.get('set-cookie')?.split(';')[0]
  assert.ok(cookie)
  let state=(await request(server.address,'/api/state',{cookie})).value
  assert.equal(state.race.fieldSize,50)
  assert.equal((await request(server.address,'/api/prepare',{method:'POST',cookie,body:{riderIds:state.identity.squad.map(row=>row.riderId)}})).status,200)
  assert.equal((await request(server.address,'/api/start',{method:'POST',cookie,body:{}})).status,200)
  const before=server.diagnostics(),durations=[],sizes=[]
  let completed=null,ticks=0
  while(ticks<160){
    state=(await request(server.address,'/api/state',{cookie})).value
    const started=performance.now(),response=await request(server.address,'/api/tick',{method:'POST',cookie,body:{expectedStateVersion:state.snapshot.stateVersion}})
    durations.push(performance.now()-started);sizes.push(Buffer.byteLength(JSON.stringify(response.value)))
    assert.equal(response.status,200,JSON.stringify(response.value));completed=response.value;ticks++
    if(completed.completed)break
  }
  assert.equal(completed?.completed,true)
  const after=server.diagnostics(),delta=(name)=>after.execution[name]-before.execution[name]
  const values=durations.slice().sort((a,b)=>a-b),percentile=p=>values[Math.min(values.length-1,Math.floor(values.length*p))]
  const stats=server.store.persistenceDiagnostics()
  const persistenceDelta=Object.fromEntries(Object.keys(stats).map(key=>[key,typeof stats[key]==='number'?+(stats[key]-before.persistence[key]).toFixed(3):stats[key]]))
  const receipt=server.readRuntime().owner.readVerifiedReceipt()
  assert.ok(receipt&&receipt.classification.length===50)
  const persistedTicks=server.store.tickEvidence(state.race.raceId)
  assert.equal(persistedTicks.length,ticks,'every completed tick has one durable journal entry')
  assert.equal(server.readCampaign().checkpoint.storageVersion,'043BL6_tick_archive_checkpoint_v1',
    'the latest resumable checkpoint stores bounded state and references the durable tick journal')
  const file=server.store.path
  console.log('PERSISTENCE_PROFILE_OPTIMIZED '+JSON.stringify({fieldSize:50,distanceKm:4,ticks,tickApiMs:{mean:+(durations.reduce((a,b)=>a+b,0)/durations.length).toFixed(2),p50:+percentile(.5).toFixed(2),p95:+percentile(.95).toFixed(2),max:+Math.max(...durations).toFixed(2)},
    tickResponseBytes:{mean:Math.round(sizes.reduce((a,b)=>a+b,0)/sizes.length),max:Math.max(...sizes)},execution:{physicalTickMs:+delta('physicalTickMs').toFixed(2),checkpointGenerationMs:+delta('checkpointGenerationMs').toFixed(2),
      snapshotProjectionMs:+delta('snapshotProjectionMs').toFixed(2),transitionPersistenceMs:+delta('transitionPersistenceMs').toFixed(2),maximumCheckpointBytes:after.execution.maximumCheckpointBytes},
    persistence:persistenceDelta,databaseFileBytes:(await stat(file)).size,receiptBytes:Buffer.byteLength(JSON.stringify(receipt)),checkpointBytes:Buffer.byteLength(JSON.stringify(server.readCampaign().checkpoint)),
    persistedTickEvidenceBytes:server.store.db.prepare('SELECT COALESCE(SUM(length(tick_json)),0) AS bytes FROM race_tick_evidence WHERE race_id=?').get(state.race.raceId).bytes,
    rssMiB:+(process.memoryUsage().rss/1048576).toFixed(1),heapMiB:+(process.memoryUsage().heapUsed/1048576).toFixed(1)}))
}finally{
  await server.close()
  await rm(base,{recursive:true,force:true})
}
