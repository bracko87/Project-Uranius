import assert from 'node:assert/strict'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { startPlayableSandboxServer } from '../scripts/uranius-playable-sandbox-server.mjs'

const root=resolve(fileURLToPath(new URL('..',import.meta.url))),webRoot=join(root,'.uranius-local','web')
const base=join(root,'.uranius-local',`realistic-tour-${randomUUID()}`)
const preserve=process.env.URANIUS_PRESERVE_EVIDENCE==='1'
await mkdir(base,{recursive:true})
if(preserve)console.log(`REALISTIC_TOUR_EVIDENCE_DIRECTORY ${base}`)
const request=async(address,path,{method='GET',cookie,body}={})=>{
  const started=performance.now()
  for(let attempt=0;;attempt++){
    try{
      const response=await fetch(`${address}${path}`,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},
        ...(body?{body:JSON.stringify(body)}:{})})
      const value=await response.json()
      return {status:response.status,value,cookie:response.headers.get('set-cookie')?.split(';')[0]??null,
        responseBytes:Buffer.byteLength(JSON.stringify(value)),durationMs:performance.now()-started}
    }catch(error){
      const code=error?.cause?.code??error?.code
      if(method!=='GET'||attempt>=2||!['ECONNRESET','ECONNREFUSED','UND_ERR_SOCKET'].includes(code))throw error
      await new Promise(resolve=>setTimeout(resolve,150))
    }
  }
}
let server
try{
  server=await startPlayableSandboxServer({port:0,databasePath:join(base,'sandbox.sqlite'),webRoot,scenarioName:'tour3-realistic',
    opponentMode:'ai',fieldSize:50,playbackIntervalMs:250,log:()=>{}})
  const credentials=Object.fromEntries(server.credentials.map(row=>[row.username,row.password]))
  let cookie=(await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})).cookie
  let state=(await request(server.address,'/api/state',{cookie})).value
  const tourId=state.tour.tourId,rows=server.store.campaignsForTour(tourId)
  assert.deepEqual(rows.map(row=>row.schedule.distanceKm),[100,160,140])
  assert.equal(rows.reduce((sum,row)=>sum+row.schedule.distanceKm,0),400)
  const neverReenter=new Set(),reports=[]
  for(let stage=1;stage<=3;stage++){
    state=(await request(server.address,'/api/state',{cookie})).value
    assert.equal(state.race.stageNumber,stage)
    if(state.race.status==='scheduled'&&state.identity.squad.length){
      const count=Math.min(10,state.identity.squad.length),riderIds=state.identity.squad.slice(0,count).map(row=>row.riderId)
      const prepared=await request(server.address,'/api/prepare',{method:'POST',cookie,body:{riderIds}})
      assert.equal(prepared.status,200)
    }
    state=(await request(server.address,'/api/state',{cookie})).value
    assert.equal((await request(server.address,'/api/start',{method:'POST',cookie})).status,200)
    let completed=false,peakRss=process.memoryUsage().rss,peakHeap=process.memoryUsage().heapUsed
    const syncSamples=[],executionBefore=server.diagnostics().execution
    const stageStarted=performance.now()
    if(stage===2){
      const recoveryDeadline=Date.now()+30_000
      do{state=(await request(server.address,'/api/state',{cookie})).value;if(state.snapshot.completedTicks>=2)break;await new Promise(resolve=>setTimeout(resolve,250))}
      while(Date.now()<recoveryDeadline)
      assert.ok(state.snapshot.completedTicks>=2,'realistic stage checkpoint advances before restart')
      const checkpointBytes=Buffer.byteLength(JSON.stringify(server.readCampaign().checkpoint))
      await server.close();server=null
      const restart=performance.now()
      server=await startPlayableSandboxServer({port:0,databasePath:join(base,'sandbox.sqlite'),webRoot,scenarioName:'tour3-realistic',
        opponentMode:'ai',fieldSize:50,playbackIntervalMs:250,log:()=>{}})
      const restartMs=+(performance.now()-restart).toFixed(1)
      cookie=(await request(server.address,'/api/login',{method:'POST',body:{username:'manager-a',password:credentials['manager-a']}})).cookie
      const stateResponse=await request(server.address,'/api/state',{cookie});state=stateResponse.value
      syncSamples.push({durationMs:stateResponse.durationMs,responseBytes:stateResponse.responseBytes})
      assert.equal(state.race.stageNumber,2);assert.equal(state.race.status,'running');assert.ok(state.snapshot.completedTicks>=2)
      reports.push({recovery:{restartMs,checkpointBytes,restoredTick:state.snapshot.completedTicks}})
    }
    const deadline=Date.now()+20*60_000
    while(Date.now()<deadline){
      state=(await request(server.address,'/api/state',{cookie})).value
      peakRss=Math.max(peakRss,process.memoryUsage().rss);peakHeap=Math.max(peakHeap,process.memoryUsage().heapUsed)
      if(state.tour.completedStages>=stage){completed=true;break}
      await new Promise(resolve=>setTimeout(resolve,1000))
    }
    assert.equal(completed,true,`realistic AI tour stage ${stage} completes within twenty minutes`)
    const stored=server.store.campaignsForTour(tourId)[stage-1]
    assert.ok(stored.receipt&&stored.receiptSha256&&stored.evidenceSha256,'complete source evidence and physical receipt are retained per stage')
    assert.equal(stored.receipt.classification.length,stored.evidence.stage.riders.length,'every prepared rider has independently audited physical classification')
    const aiTeamIds=new Set(stored.schedule.aiTeamIds??[])
    const aiStarters=stored.evidence.stage.riders.filter(row=>aiTeamIds.has(row.teamId)).length
    const applied=server.store.commandHistory(stored.raceId).filter(row=>aiTeamIds.has(row.teamId)&&row.status==='applied')
    const traceRows=server.store.db.prepare('SELECT trace_json,trace_sha256 FROM ai_decision_trace WHERE race_id=? ORDER BY simulation_tick,team_id').all(stored.raceId)
    const traces=traceRows.map(row=>{
      assert.equal(createHash('sha256').update(row.trace_json,'utf8').digest('hex'),row.trace_sha256,'AI decision trace digest is intact')
      return JSON.parse(row.trace_json)
    })
    const rejectionReasons=Object.fromEntries([...new Set(traces.flatMap(row=>[row.rejectionReason,row.execution?.status==='rejected'?row.execution.reason:null]).filter(Boolean))]
      .sort().map(reason=>[reason,traces.filter(row=>row.rejectionReason===reason||row.execution?.status==='rejected'&&row.execution.reason===reason).length]))
    const evaluated=traces.flatMap(row=>row.evaluatedRiders),traceSummary={traceRows:traces.length,
      candidateCommands:traces.filter(row=>row.candidateCommand).length,
      candidateQueued:traces.filter(row=>row.decision==='command_queued').length,
      appliedCommandCount:applied.length,rejectedDecisions:traces.filter(row=>row.decision==='rejected').length,
      rejectionReasons,evaluatedRiderObservations:evaluated.length,
      energyEligibilityThresholds:[...new Set(traces.map(row=>row.energyEligibilityThreshold))].sort((a,b)=>a-b),
      evaluatedEnergyMin:evaluated.length?Math.min(...evaluated.map(row=>row.energy)):null,
      evaluatedEnergyMax:evaluated.length?Math.max(...evaluated.map(row=>row.energy)):null}
    if(stage===3)assert.ok(traces.length>0,'the current realistic tour retains hash-verified third-stage AI decisions')
    if(stage===1&&aiStarters>0)assert.ok(applied.length>0,'AI teams perform a verified tactical action when entering the tour with full energy')
    const result=server.store.resultSummary(stored.raceId),nonfinishers=result.stageResults.filter(row=>row.status!=='finished').map(row=>row.rider_id)
    if(stage===1)for(const id of nonfinishers)neverReenter.add(id)
    if(stage>1)for(const id of neverReenter)assert.ok(!stored.evidence.stage.riders.some(row=>row.riderId===id),'stage OTL/DNF exclusion is permanent')
    if(stage<3){
      const carryover=stored.preparation.conditionCarryover
      assert.ok(carryover?.sha256);assert.ok(carryover.rows.filter(row=>row.status==='finished').every(row=>row.eligibleNextStage&&
        Number.isFinite(row.energyAtNextStart)&&Number.isFinite(row.fatigueAtNextStart)))
      assert.ok(carryover.rows.filter(row=>row.status!=='finished').every(row=>!row.eligibleNextStage))
    }
    const executionAfter=server.diagnostics().execution,profilePercentile=p=>{
      const sorted=syncSamples.map(row=>row.durationMs).sort((a,b)=>a-b)
      return sorted.length?+sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))].toFixed(2):0
    }
    const [databaseBytes,walBytes]=await Promise.all([stat(join(base,'sandbox.sqlite')).then(row=>row.size),
      stat(join(base,'sandbox.sqlite-wal')).then(row=>row.size).catch(()=>0)])
    const durableTicks=server.store.tickEvidence(stored.raceId)
    assert.equal(durableTicks.length,stored.snapshot.simulationTick,'all completed physical ticks remain individually hash-verified in the local journal')
    reports.push({stage,distanceKm:stored.schedule.distanceKm,starters:stored.evidence.stage.riders.length,aiStarters,
      physicalFinishers:stored.receipt.classification.length,otl:result.stageResults.filter(row=>row.status==='otl').length,
      dnf:result.stageResults.filter(row=>row.status==='dnf').length,ticks:stored.snapshot.simulationTick,
      receiptBytes:Buffer.byteLength(JSON.stringify(stored.receipt)),generationAndPlayMs:+(performance.now()-stageStarted).toFixed(1),
      sampledPeakRssMiB:+(peakRss/1024/1024).toFixed(1),sampledPeakHeapMiB:+(peakHeap/1024/1024).toFixed(1),
      bk6TickCallAverageMs:+(executionAfter.physicalTickMs/Math.max(1,executionAfter.ticks-executionBefore.ticks)).toFixed(2),
      bk6TickCallPeakMs:executionAfter.maximumPhysicalTickMs,tickApiPeakMs:executionAfter.maximumTickApiMs,
      checkpointBytes:Buffer.byteLength(JSON.stringify(stored.checkpoint)),
      databaseAndWalBytes:databaseBytes+walBytes,tickJournalBytes:server.store.db.prepare('SELECT COALESCE(SUM(length(tick_json)),0) AS bytes FROM race_tick_evidence WHERE race_id=?').get(stored.raceId).bytes,
      sync:{samples:syncSamples.length,meanResponseBytes:syncSamples.length?Math.round(syncSamples.reduce((sum,row)=>sum+row.responseBytes,0)/syncSamples.length):0,
        p95DurationMs:profilePercentile(.95)},auditAndMandatoryReplayMs:server.diagnostics().verification[stored.raceId]?.auditAndReplayMs??null,
      aiCommandsApplied:applied.length,aiDecisionTrace:traceSummary})
    console.log(`REALISTIC_TOUR_STAGE ${JSON.stringify(reports.at(-1))}`)
    if(preserve)await writeFile(join(base,'progress.json'),JSON.stringify({completedStages:stage,reports},null,2)+'\n')
  }
  state=(await request(server.address,'/api/state',{cookie})).value
  assert.equal(state.tour.complete,true);assert.equal(state.tour.completedStages,3)
  assert.ok(state.tour.general.length>0);assert.ok(state.tour.stageResults.every(stage=>stage.classification))
  assert.ok(reports.some(report=>report.aiCommandsApplied>0),'AI tactical execution is retained in the completed tour evidence')
  assert.ok([...neverReenter].every(id=>!state.tour.general.some(row=>row.riderId===id)),'nonfinishers never enter cumulative GC')
  console.log(`PASS realistic one-manager AI tour: ${reports.filter(row=>row.stage).map(row=>row.distanceKm).join('/')} km, ${reports.filter(row=>row.stage).reduce((sum,row)=>sum+row.distanceKm,0)} km total`)
  const result={fieldSize:50,aiTeams:4,stages:reports.filter(row=>row.stage),recovery:reports.find(row=>row.recovery)?.recovery,
    finalGCRiders:state.tour.general.length,permanentlyExcluded:neverReenter.size}
  if(preserve)await writeFile(join(base,'result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'})
  console.log(`REALISTIC_TOUR_RESULTS ${JSON.stringify(result)}`)
}finally{
  await server?.close()
  if(!preserve)await rm(base,{recursive:true,force:true})
}
