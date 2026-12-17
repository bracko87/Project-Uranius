import assert from 'node:assert/strict'
import {randomUUID, createHash} from 'node:crypto'
import {join} from 'node:path'
import {startPlayableSandboxServer} from '../scripts/uranius-playable-sandbox-server.mjs'
import {openPlayableRuntime} from '../.uranius-local/runtime.mjs'

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
async function race(scenarioName,active,baseline){
  const databasePath=join(process.cwd(),'.uranius-local','manager-parity',randomUUID(),'.uranius-local','sandbox.sqlite')
  const server=await startPlayableSandboxServer({databasePath,port:0,scenarioName,requestedDistance:'100',
    opponentMode:'managers',playbackIntervalMs:0,log:()=>{}})
  try{
    async function request(path,cookie,body){
      const response=await fetch(server.address+'/api/'+path,{method:body?'POST':'GET',
        headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
        body:body?JSON.stringify(body):undefined})
      const data=await response.json()
      assert.equal(response.status,200,path+' '+(data.error??''))
      return path==='login'?response.headers.get('set-cookie').split(';')[0]:data
    }
    const clients=[]
    for(const credential of server.credentials){
      const cookie=await request('login',null,credential)
      const state=await request('state',cookie)
      const riderIds=state.identity.squad.slice(0,2).map(row=>row.riderId)
      await request('prepare',cookie,{riderIds})
      clients.push({cookie,riderId:riderIds[0]})
    }
    assert.equal(clients.length,2)
    const cookie=clients[0].cookie
    await request('start',cookie,{})
    const {evidence,runId,schedule}=server.readCampaign()
    assert.equal(evidence.stage.distanceKm,100)
    const elevations=evidence.stage.profilePoints.map(p=>p.elevationMetres)
    assert.equal(new Set(elevations).size>1,scenarioName==='mountain')
    const pair=async()=>{
      const [a,b]=await Promise.all(clients.map(c=>request('state',c.cookie)))
      assert.deepEqual(a.snapshot,b.snapshot)
      return [a,b]
    }
    const [opening]=await pair()
    let version=opening.snapshot.stateVersion,completed=false,first
    if(active){
      assert.equal(digest(evidence),baseline.input)
      const replies=await Promise.all(clients.map(({cookie,riderId},i)=>request('command',cookie,
        {commandId:'parity-effort-'+i,kind:'effort',riderId,payload:{level:'increased'}})))
      assert.ok(replies.every(row=>row.acknowledgement.status==='queued'))
      const [queued]=await pair()
      assert.equal(queued.snapshot.completedTicks,0)
      version=queued.snapshot.stateVersion
    }
    for(let i=1;i<=1500&&!completed;i++){
      const tick=await request('tick',cookie,{expectedStateVersion:version})
      version=tick.stateVersion
      completed=tick.completed
      if(i===1||i%50===0){
        const states=await pair()
        if(i===1){
          first=states[0].snapshot
          if(active)states.forEach((s,j)=>assert.ok(s.acknowledgements.some(a=>a.commandId==='parity-effort-'+j&&a.status==='applied')))
        }
      }
    }
    assert.ok(completed)
    const deadline=Date.now()+120000
    let final
    do{
      final=await request('state',cookie)
      assert.notEqual(final.verification?.status,'failed')
      if(final.finalResults)break
      await new Promise(resolve=>setTimeout(resolve,50))
    }while(Date.now()<deadline)
    assert.ok(final.finalResults)
    assert.equal(final.verification.status,'verified')
    const [a,b]=await pair()
    assert.deepEqual(a.finalResults,b.finalResults)
    assert.equal(a.finalResults.stageResults.length,4)
    const {receipt}=server.readCampaign()
    if(!active){
      const offline=openPlayableRuntime({evidence,runId,workerId:randomUUID(),scheduledStartMs:schedule.scheduledStartMs})
      for(let i=0;i<1500;i++){
        const step=offline.hub.executeTick(offline.lease,offline.owner.readSnapshot().stateVersion)
        if(step.status==='completed')break
      }
      const reference=offline.owner.readVerifiedReceipt()
      assert.ok(reference)
      assert.equal(digest(receipt),digest(reference),'empty log must reproduce the complete offline receipt')
    }else{
      assert.equal(receipt.tacticalCommands.records.length,2)
      assert.ok(receipt.tacticalCommands.records.every(r=>r.outcome.status==='applied'))
      assert.notDeepEqual(first.groups,baseline.first.groups)
      assert.notDeepEqual(receipt.classification,baseline.classification)
      assert.notDeepEqual(a.finalResults.stageResults.map(r=>r.elapsed_seconds),
        baseline.times)
    }
    console.log(JSON.stringify({scenarioName,active,ticks:receipt.ticks.length,hash:receipt.hash,times:a.finalResults.stageResults.map(r=>r.elapsed_seconds)}))
    return {input:digest(evidence),first,classification:receipt.classification,
      times:a.finalResults.stageResults.map(r=>r.elapsed_seconds)}
  }finally{await server.close()}
}
for(const course of ['flat','mountain']){
  const baseline=await race(course,false)
  await race(course,true,baseline)
}
