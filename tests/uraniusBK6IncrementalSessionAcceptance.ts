import assert from 'node:assert/strict'
import { DEFAULT_CROSSWIND_REVIEW_POLICY } from '../scripts/uranius-crosswind-separation-review'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { COMBINED_CROSSWIND_ECHELON_POLICY, COMBINED_FULL_SCALE_POLICY, COMBINED_INCIDENT_EQUIPMENT_POLICY,
 auditCombinedFullScaleReceipt, createCombinedFullScalePhysicsSession, readCombinedPhysicalDiagnostics,
 resetCombinedPhysicalDiagnostics, runCombinedFullScalePhysicalStage, type CombinedFullScaleEvidence } from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const id=(n:number)=>`84300000-0000-4000-8000-${String(n).padStart(12,'0')}`
const categories=['frame','wheelset','tires','groupset','helmet','shoes'] as const
function evidence(physicalMode:'bk3'|'bk4'='bk3'):CombinedFullScaleEvidence{
 const teamA=id(10),teamB=id(11)
 const riders=Array.from({length:4},(_,i)=>({riderId:id(100+i),teamId:i<2?teamA:teamB,riderName:`BL3A synthetic rider ${i+1}`,
  teamName:i<2?'BL3A synthetic team A':'BL3A synthetic team B',role:(i===0||i===2?'captain':'domestique') as 'captain'|'domestique',
  condition:{startingEnergy:88-i,fatigueBeforeStage:i,morale:50,availabilityStatus:'fit' as const},
  attributes:{flat:76+i,sprint:75+i,climbing:70+i,stamina:74+i,resistance:77+i,recovery:72+i,acceleration:73+i,
   teamwork:70+i,timeTrial:75+i,raceIq:72+i}}))
 const teams=[teamA,teamB].map((teamId,index)=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,
  teamName:`BL3A synthetic team ${index?'B':'A'}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}})
 const distanceKm=1
 const stage={raceId:id(1),stageId:id(2),stageName:'043BL.3A incremental synthetic stage',stageFormat:'road_race' as const,distanceKm,
  seed:'043BL3A-incremental-fixed-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,
   minimumSpeedKmh:10,maximumSpeedKmh:60},teams,riders,orders:[],profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:distanceKm,elevationMetres:100}]}
 const base:any={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode,topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,
  openingWeather:{authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,
   minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:4,precipitationMm:0,hostCity:null,countryCode:null,
   directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
   courseBearingSegments:[{fromKm:0,toKm:distanceKm,courseBearingDegrees:0}]},
  weatherIntervals:[{id:'dry-opening',fromSecond:0,condition:'clear',windSpeedKmh:4,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
   {id:'rain-transition',fromSecond:45,condition:'rain',windSpeedKmh:16,windFromDegrees:90,averageTemperatureC:14,precipitationMm:3}],
  materialSegments:[{fromKm:0,toKm:distanceKm,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:distanceKm,cornerRadiusMeters:null}],
  wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'},{id:'wet-rain',fromSecond:45,surface:'wet'}],
  descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:72})),supply:Object.fromEntries(riders.map(r=>[r.riderId,1])),
  crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
  echelon:{roadWidthSegments:[{fromKm:0,toKm:distanceKm,widthMeters:6}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY}}
 }
 if(physicalMode==='bk3')return {...base,policy:COMBINED_CROSSWIND_ECHELON_POLICY}
 const equipment={provenance:'synthetic_review_fixture',terrainProfile:'flat',rows:riders.map(r=>({riderId:r.riderId,teamId:r.teamId,
  equipmentStagePerformancePct:0,components:categories.map(category=>({category,resourceId:`${r.riderId}-${category}`,conditionPercent:100}))}))}
 return {...base,policy:COMBINED_INCIDENT_EQUIPMENT_POLICY,equipment,incident:{provenance:'synthetic_review_fixture',incidentId:'bl3a-fixed-repair',
  riderId:riders[0].riderId,helperRiderId:riders[1].riderId,onsetSecond:30,repairSeconds:30,energyLossPoints:2}}
}
const pass=(label:string)=>console.log(`PASS ${label}`)

// Group A: canonical uninterrupted and incremental BK3 outputs are byte-for-byte equivalent.
const bk3=evidence('bk3')
resetCombinedPhysicalDiagnostics();const uninterrupted=runCombinedFullScalePhysicalStage(bk3),diagnosticsFull=readCombinedPhysicalDiagnostics()
auditCombinedFullScaleReceipt(bk3,uninterrupted)
for(const batch of [1,3,128]){
 resetCombinedPhysicalDiagnostics();const session=createCombinedFullScalePhysicsSession(bk3)
 assert.equal(session.isComplete(),false);assert.throws(()=>session.finalize(),/incomplete/)
 let state=session.getCurrentState();assert.equal(state.completedTicks,0);assert.equal(state.activeGroups.length,1)
 while(!session.isComplete())state=session.advanceTicks(batch)
 const resumed=session.finalize()
 assert.deepEqual(resumed,uninterrupted,`tick batch size ${batch} must preserve the complete receipt`)
 assert.deepEqual(readCombinedPhysicalDiagnostics(),diagnosticsFull,'incremental and whole-run entry points invoke the same single physical run')
 auditCombinedFullScaleReceipt(bk3,resumed)
 const repeated=session.finalize();assert.deepEqual(repeated,resumed)
}
pass('BK3 uninterrupted and 1/3/128-tick incremental runs produce identical audited receipts')

// Group B: bounded session state is defensive and an observer cannot mutate the live race.
const sessionB=createCombinedFullScalePhysicsSession(bk3);const returned=sessionB.advanceTicks(1) as any
assert.equal(returned.completedTicks,1);assert.equal(returned.latestTick.raceSecond,0)
const genuine=sessionB.getCurrentState() as any;returned.activeGroups[0].positionKm=999;returned.latestTick.groups[0].riderIds.splice(0)
assert.notEqual(sessionB.getCurrentState().activeGroups[0].positionKm,999)
assert.ok(sessionB.getCurrentState().latestTick!.groups[0].riderIds.length>0)
assert.equal(genuine.currentSecond,genuine.latestTick.elapsedSeconds)
assert.throws(()=>sessionB.advanceTicks(0),/positive bounded integer/)
assert.throws(()=>sessionB.advanceTicks(100001),/positive bounded integer/)
pass('tick-boundary state exposes finalized progress and defensive copies; invalid batches fail closed')

// Group C: BK4 incident/equipment runtime advances only through the same session and survives batches.
const bk4=evidence('bk4'),full4=runCombinedFullScalePhysicalStage(bk4)
auditCombinedFullScaleReceipt(bk4,full4)
const session4=createCombinedFullScalePhysicsSession(bk4)
const afterFirst=session4.advanceTicks(1);assert.equal(afterFirst.incident?.phase,'pending')
const afterOnset=session4.advanceTicks(1);assert.equal(afterOnset.incident?.phase,'repair')
assert.equal(afterOnset.incident?.started,true)
while(!session4.isComplete())session4.advanceTicks(2)
const incremental4=session4.finalize()
assert.deepEqual(incremental4,full4,'incident and equipment evidence must be identical across incremental batch boundaries')
assert.ok(incremental4.incidentEvents?.some(event=>event.kind==='incident_onset'))
assert.ok(incremental4.incidentEvents?.some(event=>event.kind==='repair_complete'))
assert.deepEqual(incremental4.equipmentAdjustments,full4.equipmentAdjustments)
pass('BK4 incident phase and equipment evidence persist across bounded tick advances with exact receipt parity')

// Group D: no hidden random stream exists in BK6; fixed seed/input plus session state gives the same transcript.
const secondRun=runCombinedFullScalePhysicalStage(bk3)
assert.deepEqual(secondRun,uninterrupted)
assert.equal(uninterrupted.classification.length,bk3.stage.riders.length)
assert.equal(new Set(uninterrupted.classification.map(row=>row.riderId)).size,bk3.stage.riders.length)
pass('fixed-input BK6 session is deterministic and conserves the complete classification')
console.log(`BL3A ACCEPTANCE COMPLETE: ticks=${uninterrupted.ticks.length}, riders=${uninterrupted.classification.length}, receiptHash=${uninterrupted.hash}`)
