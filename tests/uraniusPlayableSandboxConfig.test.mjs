import test from 'node:test'
import assert from 'node:assert/strict'

const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`

test('playable course selection admits quick, flat, mountain and mixed road profiles and refuses unsupported formats',async()=>{
  const runtime=await import('../.uranius-local/runtime.mjs')
  assert.deepEqual(runtime.resolvePlayableScenario(undefined,undefined),{
    scenario:'quick',distanceKm:4,name:'Quick mixed single-day playtest',
  })
  assert.deepEqual(runtime.resolvePlayableScenario('itt',undefined),{
    scenario:'itt',distanceKm:4,name:'Staggered individual time trial',
  })
  assert.throws(()=>runtime.resolvePlayableScenario('multistage',undefined),/multistage races are not admitted/)
  assert.throws(()=>runtime.resolvePlayableScenario('__proto__',undefined),/URANIUS_PLAYABLE_SCENARIO must be/)
  assert.throws(()=>runtime.resolvePlayableScenario('flat','99'),/100\.\.250/)
  for(const km of [5,19,21,30,41])assert.throws(()=>runtime.resolvePlayableScenario('itt',String(km)),/4, 20 or 40/)
  const owners=Object.fromEntries(runtime.PLAYABLE_TEAMS.map((team,index)=>[team,runtime.PLAYABLE_MANAGERS[index]]))
  const selections=Object.fromEntries(runtime.PLAYABLE_TEAMS.map((team,index)=>[
    team,runtime.playableRoster().filter(row=>row.teamId===team).slice(0,2).map(row=>row.riderId),
  ]))
  const cases=[['quick',4],['flat',100],['mountain',160],['mixed',140],['itt',4],['itt',20],['itt',40]]
  for(const [scenario,distanceKm] of cases){
    const evidence=runtime.buildPlayableEvidence({raceId:id(9300),stageId:id(9301),runId:id(9399),ownerByTeam:owners,
      selections,scheduleDate:'2026-12-13',scenario,distanceKm,individualTimeTrial:scenario==='itt',riderLifecycleEnabled:scenario==='itt'})
    const stage=evidence.stage
    assert.equal(stage.stageFormat,'road_race')
    assert.equal(stage.distanceKm,distanceKm)
    assert.equal(stage.profilePoints[0].kilometre,0)
    assert.equal(stage.profilePoints.at(-1).kilometre,distanceKm)
    assert.equal(evidence.materialSegments[0].fromKm,0)
    assert.equal(evidence.materialSegments.at(-1).toKm,distanceKm)
    assert.equal(evidence.roadGeometry[0].fromKm,0)
    assert.equal(evidence.roadGeometry.at(-1).toKm,distanceKm)
    assert.equal(evidence.echelon.roadWidthSegments[0].fromKm,0)
    assert.equal(evidence.echelon.roadWidthSegments.at(-1).toKm,distanceKm)
    assert.ok(evidence.weatherIntervals.length>=2)
    assert.equal(!!evidence.individualTimeTrial,scenario==='itt')
    if(scenario==='itt')assert.equal(evidence.individualTimeTrial.startIntervalSeconds,30)
    if(scenario==='quick') assert.deepEqual(stage.profilePoints.map(point=>point.elevationMetres),[120,120,250,70,70,85])
    if(scenario==='flat') assert.equal(new Set(stage.profilePoints.map(point=>point.elevationMetres)).size,1)
    if(scenario==='mountain') assert.ok(Math.max(...stage.profilePoints.map(point=>point.elevationMetres))-
      Math.min(...stage.profilePoints.map(point=>point.elevationMetres))>=1800)
    if(scenario==='mixed') assert.ok(evidence.materialSegments.some(segment=>segment.surface==='severe_cobble'))
    const workerId=id(9400+cases.findIndex(([name])=>name===scenario))
    const session=runtime.openPlayableRuntime({evidence,runId:id(9399),scheduledStartMs:1,workerId})
    const initial=session.owner.readSnapshot()
    const advanced=session.hub.executeTick(session.lease,initial.stateVersion)
    assert.equal(advanced.status,'running',`${scenario} did not complete its first physical tick`)
    assert.equal(session.owner.readSnapshot().simulationTick,1)
  }
})
