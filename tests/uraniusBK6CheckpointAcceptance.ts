import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {deterministicHashValue} from '../src/race-engine/simulation/canonicalSerialization'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {auditCombinedFullScaleReceipt,COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,
 COMBINED_INCIDENT_EQUIPMENT_POLICY,createCombinedFullScalePhysicsSession,readCombinedPhysicalDiagnostics,
 resetCombinedPhysicalDiagnostics,restoreCombinedFullScalePhysicsSession,runCombinedFullScalePhysicalStage,
 type CombinedFullScaleCheckpoint,type CombinedFullScaleEvidence} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'

const child=process.argv[2]==='--resume-child'
if(child){
 const path=process.argv[3];assert.ok(path,'child requires checkpoint file path')
 const packet=JSON.parse(readFileSync(path,'utf8')) as {evidence:CombinedFullScaleEvidence;checkpoint:CombinedFullScaleCheckpoint}
 resetCombinedPhysicalDiagnostics()
 const session=restoreCombinedFullScalePhysicsSession(packet.evidence,packet.checkpoint)
 assert.equal(session.getCurrentState().completedTicks,packet.checkpoint.completedTicks)
 assert.equal(readCombinedPhysicalDiagnostics().physicalSimulationInvocations,0,'restore must not execute completed physical ticks')
 while(!session.isComplete())session.advanceTicks(7)
 const receipt=session.finalize();auditCombinedFullScaleReceipt(packet.evidence,receipt)
 console.log(`CHILD_RESUME_HASH=${receipt.hash}`)
}else{
 assert.deepEqual(process.argv.slice(2),['--offline-only'])
 const uid=(value:number)=>`84300000-0000-4000-8000-${String(value).padStart(12,'0')}`
 const components=['frame','wheelset','tires','groupset','helmet','shoes'] as const
 function evidence(physicalMode:'bk3'|'bk4'):CombinedFullScaleEvidence{
  const count=24,bk4=physicalMode==='bk4',distanceKm=bk4?8:6
  const riders=Array.from({length:count},(_,i)=>{
   const cohort=i<4?0:i<8?1:2,flat=bk4?(i<2?94:i<9?82:44+(i%4)):cohort===0?35:cohort===1?61:82
   const climbing=bk4?flat:cohort===0?35:cohort===1?95:38,teamId=uid(i<12?10:11)
   return {riderId:uid(1000+i),teamId,riderName:`BL3B synthetic rider ${i+1}`,teamName:`BL3B synthetic team ${i<12?1:2}`,
    role:(i===0||i===12?'captain':'domestique') as 'captain'|'domestique',condition:{startingEnergy:bk4?(i<4?85:64):cohort===0?95:cohort===1?42:68,
     fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},attributes:{flat,sprint:flat,climbing,stamina:bk4?flat:cohort===0?50:cohort===1?61:74,
      resistance:bk4?flat:cohort===0?50:cohort===1?61:75,recovery:bk4?flat:cohort===0?75:cohort===1?61:72,acceleration:bk4?flat:65,
      teamwork:bk4?flat:70,timeTrial:bk4?flat:68,raceIq:bk4?flat:cohort===0?35:cohort===1?61:82}}
  })
  const teamIds=[uid(10),uid(11)],stage={raceId:uid(1),stageId:uid(2),stageName:'043BL.3B checkpoint mixed stage',stageFormat:'road_race' as const,
   distanceKm,seed:`043BL3B-${physicalMode}-24-6`,settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,
    minimumSpeedKmh:10,maximumSpeedKmh:60},teams:teamIds.map((teamId,index)=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,
     teamName:`BL3B synthetic team ${index+1}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}}),riders,orders:[],
   profilePoints:bk4?[{kilometre:0,elevationMetres:300},{kilometre:2,elevationMetres:430},{kilometre:3.5,elevationMetres:690},
    {kilometre:5,elevationMetres:620},{kilometre:6.5,elevationMetres:510},{kilometre:8,elevationMetres:530}]:
    [{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},
     {kilometre:1.89,elevationMetres:893},{kilometre:3,elevationMetres:980},{kilometre:6,elevationMetres:980}]}
  const common:any={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode,topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,
   openingWeather:{authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,
    minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:bk4?0:8,precipitationMm:0,hostCity:null,countryCode:null,
    directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},courseBearingSegments:bk4?
     [{fromKm:0,toKm:2,courseBearingDegrees:0},{fromKm:2,toKm:4,courseBearingDegrees:90},{fromKm:4,toKm:6,courseBearingDegrees:180},
      {fromKm:6,toKm:8,courseBearingDegrees:270}]:[{fromKm:0,toKm:6,courseBearingDegrees:0}]},
   weatherIntervals:bk4?[{id:'dry-start',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
    {id:'rain',fromSecond:90,condition:'rain',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:12,precipitationMm:4},
    {id:'clearing',fromSecond:240,condition:'clear',windSpeedKmh:25,windFromDegrees:90,averageTemperatureC:16,precipitationMm:0}]:
    [{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:8,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
     {id:'rain',fromSecond:180,condition:'rain',windSpeedKmh:18,windFromDegrees:90,averageTemperatureC:12,precipitationMm:5}],
   materialSegments:bk4?[{fromKm:0,toKm:2,surface:'asphalt'},{fromKm:2,toKm:3.5,surface:'severe_cobble'},
    {fromKm:3.5,toKm:5,surface:'moderate_cobble'},{fromKm:5,toKm:8,surface:'asphalt'}]:
    [{fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1,toKm:6,surface:'severe_cobble'}],
   roadGeometry:bk4?[{fromKm:0,toKm:2,cornerRadiusMeters:null},{fromKm:2,toKm:4,cornerRadiusMeters:24},{fromKm:4,toKm:8,cornerRadiusMeters:null}]:
    [{fromKm:0,toKm:1.6,cornerRadiusMeters:null},{fromKm:1.6,toKm:6,cornerRadiusMeters:10}],
   wetnessIntervals:bk4?[{id:'dry',fromSecond:0,surface:'dry'},{id:'wet',fromSecond:90,surface:'wet'},{id:'drying',fromSecond:300,surface:'dry'}]:
    [{id:'wet-start',fromSecond:0,surface:'wet'},{id:'saturated',fromSecond:190,surface:'saturated'},{id:'drying',fromSecond:250,surface:'dry'}],
   descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:72})),supply:Object.fromEntries(riders.map(r=>[r.riderId,.92+(Number(r.riderId.slice(-2))%5)*.02])),
   crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8,minimumLateralWindKmh:18,requiredExposureSeconds:60,
    minimumCapabilityGap:8,minimumPaceDeficitKmh:.05,pursuitWindKmh:8},
   echelon:{roadWidthSegments:bk4?[{fromKm:0,toKm:1.5,widthMeters:.75},{fromKm:1.5,toKm:3,widthMeters:1},
    {fromKm:3,toKm:5.5,widthMeters:.75},{fromKm:5.5,toKm:8,widthMeters:1}]:[{fromKm:0,toKm:1.6,widthMeters:6},{fromKm:1.6,toKm:6,widthMeters:8}],
    policy:{...DEFAULT_ECHELON_REVIEW_POLICY,rotationDurationSeconds:60,maximumShelteredRows:2}}}
  if(!bk4)return {...common,policy:COMBINED_CROSSWIND_ECHELON_POLICY} as CombinedFullScaleEvidence
  const equipment={provenance:'synthetic_review_fixture',terrainProfile:'mountain',rows:riders.map(r=>({riderId:r.riderId,teamId:r.teamId,
   equipmentStagePerformancePct:0,components:components.map(category=>({category,resourceId:`${r.riderId}-${category}`,conditionPercent:100}))}))}
  return {...common,policy:COMBINED_INCIDENT_EQUIPMENT_POLICY,equipment,incident:{provenance:'synthetic_review_fixture',incidentId:'bl3b-checkpoint-repair',
   riderId:riders[0].riderId,helperRiderId:riders[1].riderId,onsetSecond:30,repairSeconds:120,energyLossPoints:4}} as CombinedFullScaleEvidence
 }
 const pass=(label:string)=>console.log(`PASS ${label}`)
 const receiptFor=(item:CombinedFullScaleEvidence)=>runCombinedFullScalePhysicalStage(item)
 const rehash=(checkpoint:any)=>{const {checkpointSha256:_,...body}=checkpoint;return {...body,checkpointSha256:deterministicHashValue(body)}}
 function runCycles(item:CombinedFullScaleEvidence,baseline:ReturnType<typeof receiptFor>,targets:number[],label:string){
  let session=createCombinedFullScalePhysicsSession(item)
  for(const target of targets){assert.ok(target>=session.getCurrentState().completedTicks&&target<baseline.ticks.length-1,
    `${label}: checkpoint ${target} must be forward from ${session.getCurrentState().completedTicks} and before ${baseline.ticks.length-1}`)
   while(session.getCurrentState().completedTicks<target)session.advanceTicks(1)
   const checkpoint=session.createCheckpoint();assert.equal(checkpoint.completedTicks,target)
   resetCombinedPhysicalDiagnostics();const restored=restoreCombinedFullScalePhysicsSession(item,checkpoint)
   assert.equal(readCombinedPhysicalDiagnostics().physicalSimulationInvocations,0,'restoration must not simulate its completed prefix')
   const restoredState=restored.getCurrentState();assert.equal(restoredState.completedTicks,target)
   if(target>0)assert.equal(restoredState.latestTick?.raceSecond,checkpoint.runtime.ticks.at(-1).raceSecond)
   restored.advanceTicks(1);assert.equal(restored.getCurrentState().completedTicks,target+1,'resume starts at the next unprocessed tick')
   session=restored
  }
  while(!session.isComplete())session.advanceTicks(11)
  const resumed=session.finalize();assert.deepEqual(resumed,baseline,`${label}: repeated restored receipt`)
  auditCombinedFullScaleReceipt(item,resumed)
 }

 const bk3=evidence('bk3'),base3=receiptFor(bk3)
 assert.ok(base3.ticks.length>8)
 auditCombinedFullScaleReceipt(bk3,base3)
 const bk3Splits=base3.ticks.flatMap(tick=>tick.separations)
 assert.ok(bk3Splits.length>0,'fixture must exercise natural split state')
 const exposureTicks=base3.ticks.map((tick,index)=>({tick,index})).filter(({tick})=>tick.groups.some((group:any)=>
  Object.values(group.crosswindExposureAfterByRider??{}).some((seconds:any)=>seconds>0)))
 assert.ok(exposureTicks.length>0,'fixture must accumulate physical crosswind exposure')
 const checkpoints=[...new Set([0,3,exposureTicks[0].index+1,Math.floor(base3.ticks.length/2),base3.ticks.length-2])].sort((a,b)=>a-b)
 runCycles(bk3,base3,checkpoints,'BK3 split/crosswind resume')
 pass(`versioned checkpoint restores at opening, intermediate, crosswind exposure/split and near-finish points; ticks=${base3.ticks.length}; splits=${bk3Splits.length}`)

 const bk4=evidence('bk4'),base4=receiptFor(bk4);auditCombinedFullScaleReceipt(bk4,base4)
 assert.ok(base4.incidentEvents?.some(event=>event.kind==='incident_onset')&&base4.incidentEvents.some(event=>event.kind==='repair_complete'))
 const incidentTicks=base4.ticks.map((tick,index)=>({tick,index})).filter(({tick})=>(tick.incidentEvents??[]).length)
 assert.ok(incidentTicks.length>=2,'BK4 fixture must persist incident state through multiple events')
 const resumableIncidentTicks=incidentTicks.filter(({index})=>index<base4.ticks.length-2)
 assert.ok(resumableIncidentTicks.length>=2,'incident and repair lifecycle must leave nonterminal checkpoint boundaries')
 runCycles(bk4,base4,[...new Set([1,resumableIncidentTicks[0].index+1,resumableIncidentTicks[1].index+1,base4.ticks.length-2])].sort((a,b)=>a-b),
  'BK4 incident/equipment resume')
 pass(`BK4 incident phase, helper/equipment runtime and repeated restore cycles preserve receipt; ticks=${base4.ticks.length}; incidentEvents=${base4.incidentEvents!.length}`)

 // Repeated checkpoint restore cycles must retain pending physical state and never replay a completed prefix.
 const cycleStart=createCombinedFullScalePhysicsSession(bk4);cycleStart.advanceTicks(4)
 const cycleCheckpoint=cycleStart.createCheckpoint();let cycle=restoreCombinedFullScalePhysicsSession(bk4,cycleCheckpoint)
 cycle.advanceTicks(2);cycle=restoreCombinedFullScalePhysicsSession(bk4,cycle.createCheckpoint())
 cycle.advanceTicks(2);cycle=restoreCombinedFullScalePhysicsSession(bk4,cycle.createCheckpoint())
 while(!cycle.isComplete())cycle.advanceTicks(9)
 assert.deepEqual(cycle.finalize(),base4)
 pass('multiple interruption and restoration cycles preserve complete incident/equipment receipt deterministically')

 // Integrity, identity, version and structural corruption must fail closed, including rehashed malformed states.
 const source=createCombinedFullScalePhysicsSession(bk4);source.advanceTicks(3);const checkpoint=source.createCheckpoint()
 const badHash=structuredClone(checkpoint) as any;badHash.runtime.groups[0].position+=.01
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,badHash),/integrity digest/)
 const wrongRace=rehash({...checkpoint,raceId:uid(99)})
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,wrongRace),/identity is incompatible/)
 const wrongEvidence=rehash({...checkpoint,evidenceSha256:'0'.repeat(64)})
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,wrongEvidence),/identity is incompatible/)
 const missingMember=structuredClone(checkpoint) as any;const removed=missingMember.runtime.groups[0].riderIds.pop()
 delete missingMember.runtime.groups[0].energy[removed];delete missingMember.runtime.groups[0].exposure[removed]
 delete missingMember.runtime.groups[0].crosswindExposure[removed]
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,rehash(missingMember)),/topology does not conserve/)
 const missingField=structuredClone(checkpoint) as any;delete missingField.runtime.groups[0].finished
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,rehash(missingField)),/invalid group state/)
 const wrongCounter=structuredClone(checkpoint) as any;wrongCounter.completedTicks++
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,rehash(wrongCounter)),/tick counters\/history/)
 const wrongEnergy=structuredClone(checkpoint) as any;const rider=wrongEnergy.runtime.groups[0].riderIds[0]
 wrongEnergy.runtime.groups[0].energy[rider]+=.5;wrongEnergy.runtime.terminalEnergy[rider]+=.5
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,rehash(wrongEnergy)),/terminal energy differs from finalized physical workload history/)
 const unsupportedRandom=structuredClone(checkpoint) as any;unsupportedRandom.runtime.randomState={algorithm:'external',version:1}
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,rehash(unsupportedRandom)),/unsupported random state/)
 const staleIdentity=structuredClone(checkpoint) as any;staleIdentity.runtime.usedIds.push('forged-unused-group')
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,rehash(staleIdentity)),/identity ledger differs from finalized history/)
 const changedTicks=structuredClone(checkpoint) as any;changedTicks.runtime.ticks[1].raceSecond+=.5
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(bk4,rehash(changedTicks)),/history has a gap/)
 pass('corrupted, wrong-race/input, incomplete, gap, forged-energy and unsupported-state checkpoints are rejected')

 // A separate node process resumes from serialized local evidence/checkpoint; it has no generator-frame access.
 const scratch='.bl3-build';mkdirSync(scratch,{recursive:true});const packetPath=join(scratch,'bl3b-child-checkpoint.json')
 const session=createCombinedFullScalePhysicsSession(bk4);session.advanceTicks(5)
 writeFileSync(packetPath,JSON.stringify({evidence:bk4,checkpoint:session.createCheckpoint()}),'utf8')
 const childRun=spawnSync(process.execPath,[process.argv[1],'--resume-child',packetPath],{encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024})
 rmSync(packetPath,{force:true})
 assert.equal(childRun.status,0,`fresh-process resume failed: ${childRun.stderr}`)
 assert.ok(childRun.stdout.includes(`CHILD_RESUME_HASH=${base4.hash}`),`fresh-process receipt differs: ${childRun.stdout}`)
 pass('serialized checkpoint restores and completes in a fresh Node process with exact receipt hash')
 console.log(`BL3B ACCEPTANCE COMPLETE: BK3=${base3.hash}; BK4=${base4.hash}; riders=24; freshProcess=exact`)
}
