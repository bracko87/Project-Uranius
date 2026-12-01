import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import type {SimulationState} from '../src/race-engine/domain/SimulationState'
import {calculateWetRoadSpeedCapKmh,createWetRoadConstraintAt,validateWetRoadEvidence,WET_ROAD_POLICY,type RoadSegment} from '../scripts/uranius-wet-road-downhill-review'
import {reviewWetRoadDownhillStage,verifyWetRoadDownhillStageReceipt,type WetRoadDownhillStageEvidence} from '../scripts/uranius-physical-incident-finish-review'
import {auditIntegratedPhysicalWorkload} from '../scripts/uranius-integrated-physical-workload-audit-review'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {calculateRiderEnergyCost} from '../src/race-engine/simulation/energyCost'
import {integrateCourseWindTick} from '../src/race-engine/simulation/integrateCourseWindTick'
import {reviewCourseWindGroupTick} from '../src/race-engine/simulation/reviewCourseWindGroupTick'
import {reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const near=(a:number,b:number,tolerance=1e-8)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tolerance,`${a} != ${b}`)
const dryCap=calculateWetRoadSpeedCapKmh({surface:'dry',cornerRadiusMeters:20,gradientPercent:-6,descendingCapability:50,maximumSpeedKmh:80})
const wetCap=calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:20,gradientPercent:-6,descendingCapability:50,maximumSpeedKmh:80})
const saturatedCap=calculateWetRoadSpeedCapKmh({surface:'saturated',cornerRadiusMeters:20,gradientPercent:-6,descendingCapability:50,maximumSpeedKmh:80})
const controlAt50=.8+.2*.5,normalLoad=Math.cos(Math.atan(-.06))*WET_ROAD_POLICY.gravityMps2*20
near(dryCap,Math.sqrt(.8*normalLoad)*3.6*controlAt50)
near(wetCap,Math.sqrt(.55*normalLoad)*3.6*controlAt50)
near(saturatedCap,Math.sqrt(.35*normalLoad)*3.6*controlAt50)
assert.ok(dryCap>wetCap&&wetCap>saturatedCap&&saturatedCap>0&&saturatedCap<=80)
const novice=calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:20,gradientPercent:-6,descendingCapability:0,maximumSpeedKmh:80})
const expert=calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:20,gradientPercent:-6,descendingCapability:100,maximumSpeedKmh:80})
assert.ok(expert>novice&&expert<=Math.sqrt(.55*WET_ROAD_POLICY.gravityMps2*Math.cos(Math.atan(-.06))*20)*3.6)
near(calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:20,gradientPercent:0,descendingCapability:0,maximumSpeedKmh:80}),
 calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:20,gradientPercent:0,descendingCapability:100,maximumSpeedKmh:80}))
near(calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:20,gradientPercent:4,descendingCapability:0,maximumSpeedKmh:80}),
 calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:20,gradientPercent:4,descendingCapability:100,maximumSpeedKmh:80}))
assert.equal(calculateWetRoadSpeedCapKmh({surface:'saturated',cornerRadiusMeters:null,gradientPercent:-10,descendingCapability:0,maximumSpeedKmh:80}),80)
assert.throws(()=>calculateWetRoadSpeedCapKmh({surface:'wet',cornerRadiusMeters:4,gradientPercent:0,descendingCapability:50,maximumSpeedKmh:80}),/invalid road-cap/)
assert.throws(()=>calculateWetRoadSpeedCapKmh({surface:'unknown' as any,cornerRadiusMeters:20,gradientPercent:0,descendingCapability:50,maximumSpeedKmh:80}),/invalid road-cap/)

const uuid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teamIds=[uuid(11),uuid(12)]
const riders:StageInput['riders']=Array.from({length:24},(_,i)=>({riderId:uuid(100+i),teamId:teamIds[i<12?0:1],riderName:`Synthetic rider ${i}`,teamName:i<12?'Synthetic A':'Synthetic B',role:i%12===0?'captain':'domestique',...(i===23?{condition:{startingEnergy:.1,fatigueBeforeStage:20,morale:50,availabilityStatus:'fit' as const}}:{}),attributes:{flat:78,climbing:75,sprint:70,acceleration:70,stamina:78,resistance:65,recovery:68,teamwork:75,timeTrial:72,raceIq:74}}))
const input:StageInput={raceId:uuid(1),stageId:uuid(2),stageName:'Synthetic wet descent',stageFormat:'road_race',distanceKm:2,seed:'043bi-wet-road',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:80},teams:teamIds.map(teamId=>{const rr=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:rr[0].teamName,captainRiderId:rr[0].riderId,riderIds:rr.map(r=>r.riderId)}}),riders,profilePoints:[{kilometre:0,elevationMetres:1000},{kilometre:.25,elevationMetres:985},{kilometre:2,elevationMetres:900}],orders:[]}
const weather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:8,precipitationMm:0,hostCity:null,countryCode:null,directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:180},courseBearingSegments:[{fromKm:0,toKm:2,courseBearingDegrees:0}]}
const intervals=[{id:'clear',fromSecond:0,condition:'clear',windSpeedKmh:8,windFromDegrees:180,averageTemperatureC:18,precipitationMm:0},{id:'rain',fromSecond:15.5,condition:'rain',windSpeedKmh:8,windFromDegrees:180,averageTemperatureC:12,precipitationMm:5}]
const legacyReceipt=reviewCourseWindGroupTick(weather,2,30,0,[{groupId:'legacy_golden',startKm:0,neutralSpeedKmh:42,maximumSpeedKmh:80,
 riders:[{riderId:uuid(999),workload:{currentEnergy:70,baseSpeedKmh:42,gradientPercent:-6,stamina:78,resistance:65,recovery:68},supplyMultiplier:1}]}])
assert.ok(legacyReceipt.groups.every((g:any)=>g.movement.slices.every((s:any)=>!Object.hasOwn(s,'roadConstraint'))),
 'legacy no-road receipt must retain its accepted output shape')
assert.equal(carryoverDigest(legacyReceipt),'b6c2360c09d92228ea7e7622fd14f2211e6a8b22c7c1540bb7aaff31ef6dcf8e',
 'legacy no-road receipt must match the 8d2de52 pre-refinement canonical hash')
assert.throws(()=>integrateCourseWindTick(weather,2,0,30,()=>40,[Number.NaN]),/additional course distance boundaries/)
const roadSegments:RoadSegment[]=[{fromKm:0,toKm:.2,surface:'dry',cornerRadiusMeters:null},{fromKm:.2,toKm:.35,surface:'wet',cornerRadiusMeters:20},{fromKm:.35,toKm:.8,surface:'saturated',cornerRadiusMeters:20},{fromKm:.8,toKm:2,surface:'dry',cornerRadiusMeters:null}]
const descendingCapabilities=riders.map((r,i)=>({riderId:r.riderId,score:20+(i%9)*10}))
const supply=Object.fromEntries(riders.map(r=>[r.riderId,.95]))
const evidence:WetRoadDownhillStageEvidence={provenance:'synthetic_review_fixture',input,openingWeather:weather,intervals,repairs:[],supply,roadSegments,descendingCapabilities,policy:WET_ROAD_POLICY}
const capabilityMap=validateWetRoadEvidence(input,roadSegments,descendingCapabilities),probeRiderId=riders[0].riderId
const probeRoad=createWetRoadConstraintAt(input,roadSegments,capabilityMap,[probeRiderId])
const probeGroup=(overrides:any={})=>({groupId:'road_probe',startKm:0,neutralSpeedKmh:40,maximumSpeedKmh:80,
 courseBoundariesKm:probeRoad.boundaries,roadSpeedCapKmhAt:probeRoad.speedCapAt,roadWitnessAt:probeRoad.at,
 riders:[{riderId:probeRiderId,workload:{currentEnergy:100,baseSpeedKmh:40,gradientPercent:-6,stamina:78,resistance:65,recovery:68},supplyMultiplier:1}],...overrides})
const probe=(group:any)=>reviewCourseWindGroupTick(weather,2,30,0,[group])
assert.throws(()=>probe(probeGroup({roadWitnessAt:undefined})),/complete group without contact or echelon/)
assert.throws(()=>probe(probeGroup({courseBoundariesKm:[]})),/boundary list is incomplete/)
assert.throws(()=>probe(probeGroup({roadSpeedCapKmhAt:()=>Number.NaN})),/cap callback/)
assert.throws(()=>probe(probeGroup({roadSpeedCapKmhAt:()=>-1})),/cap callback/)
assert.throws(()=>probe(probeGroup({roadWitnessAt:(km:number)=>({...probeRoad.at(km),groupSpeedCapKmh:probeRoad.at(km).groupSpeedCapKmh+1})})),/invalid wet-road witness|cap callback/)
assert.throws(()=>probe(probeGroup({roadWitnessAt:(km:number)=>({...probeRoad.at(km),surface:km>0&&km<.2?'wet':probeRoad.at(km).surface})})),/changes inside its declared boundary/)
assert.throws(()=>probe(probeGroup({contactTargetId:'other'})),/one complete group without contact/)
assert.throws(()=>probe(probeGroup({riders:[{...probeGroup().riders[0],shelterBySnapshotId:{'clear#0':.9}}]})),/one complete group without contact/)
assert.throws(()=>reviewCourseWindGroupTick(weather,2,30,0,[probeGroup(),{...probeGroup(),groupId:'second',startKm:.1}]),/one complete group without contact/)
assert.throws(()=>reviewCourseWindGroupTick(weather,2,30,0,[probeGroup(),{groupId:'plain',startKm:.1,neutralSpeedKmh:40,maximumSpeedKmh:80,riders:probeGroup().riders}]),/one complete group without contact/)
console.log('PASS 1/4 arithmetic, nonbinding and partial constraints, callback consistency, boundaries, and unsupported pursuit/echelon/group topology')
const digest=carryoverDigest(evidence),run=()=>reviewWetRoadDownhillStage(evidence,digest),race=run()
assert.equal(race.state.completed,true);assert.equal(race.classification.length,24);assert.equal(race.official,false);assert.equal(race.hostedWriteAllowed,false);assert.equal(race.accountingAllowed,false)
verifyWetRoadDownhillStageReceipt(evidence,digest,race)
const audit=auditIntegratedPhysicalWorkload({mode:'wet-road-downhill',evidence,receipt:race})
assert.equal(audit.mode,'wet-road-downhill');assert.equal(audit.terminalEnergy.length,24);assert.equal(audit.energy.length,24*audit.ticks.length);assert.ok(audit.ticks.length>0)
const nonbindingEvidence:WetRoadDownhillStageEvidence={...evidence,roadSegments:roadSegments.map(segment=>({...segment,cornerRadiusMeters:2000}))}
const straightEvidence:WetRoadDownhillStageEvidence={...evidence,roadSegments:roadSegments.map(segment=>({...segment,cornerRadiusMeters:null}))}
const nonbinding=runWith(nonbindingEvidence),straightControl=runWith(straightEvidence)
const movementProjection=(receipt:any)=>receipt.ticks.map((tick:any)=>({raceSecond:tick.state.raceSecond,
 groups:tick.exactCourseWind.groups.map((g:any)=>({groupId:g.groupId,movement:{...g.movement,slices:g.movement.slices.map((s:any)=>({fromKm:s.fromKm,toKm:s.toKm,seconds:s.seconds,speedKmh:s.speedKmh,energyMultiplier:s.energyMultiplier}))},
 riders:g.riders.map((r:any)=>({riderId:r.riderId,uncappedCost:r.uncappedCost,nextEnergy:r.nextEnergy,energyCost:r.energyCost}))}))}))
assert.deepEqual(movementProjection(nonbinding),movementProjection(straightControl),'nonbinding 2000m corner caps must preserve canonical movement and energy')
let energyState:SimulationState={...createInitialState(input),input:{...input,weather},weatherPerformanceEffectsEnabled:true}
let sawWet=false,sawSaturated=false,sawInternalBoundary=false,sawProfileBoundary=false,finishTick:any
for(const tick of race.ticks){
 for(const group of tick.exactCourseWind!.groups){
  const movement=group.movement
  const proposal=tick.movement.proposals.find((p:any)=>p.groupId===group.groupId)!
  for(const s of movement.slices){
   const witness=(s as any).roadConstraint!
   if(witness.surface==='wet')sawWet=true
   if(witness.surface==='saturated')sawSaturated=true
   if(Math.abs(s.toKm-.2)<1e-9||Math.abs(s.toKm-.35)<1e-9)sawInternalBoundary=true
   if(Math.abs(s.toKm-.25)<1e-9)sawProfileBoundary=true
   near(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600)
   assert.ok(s.speedKmh<=input.settings.maximumSpeedKmh&&s.speedKmh>=0)
   assert.equal(s.seconds>0,true)
  }
  for(const riderWork of group.riders){
   const prior=energyState.riders[riderWork.riderId]
   const uncapped=movement.slices.reduce((sum:number,s:any)=>{
    const calc=calculateRiderEnergyCost({currentEnergy:prior.energy,speedKmh:s.speedKmh,baseSpeedKmh:proposal.baseSpeedKmh,
     gradientPercent:s.roadConstraint.gradientPercent,tickSeconds:1,stamina:prior.attributes.stamina,
     resistance:prior.attributes.resistance,recovery:prior.attributes.recovery})
    return sum+calc.grossEnergyCost*calc.efficiencyMultiplier*s.seconds*s.energyMultiplier*supply[riderWork.riderId]
   },0)
   const application=tick.energy.find((a:any)=>a.riderId===riderWork.riderId)!
   near(riderWork.uncappedCost,uncapped);near(application.nextEnergy,Math.max(0,prior.energy-uncapped))
   near(application.energyCost,prior.energy-Math.max(0,prior.energy-uncapped))
  }
  assert.ok(movement.elapsedSeconds<=30)
  if(movement.finished)finishTick=tick
 }
 energyState=tick.state
}
assert.ok(sawWet&&sawSaturated&&sawInternalBoundary&&sawProfileBoundary&&finishTick)
const dryControlEvidence:WetRoadDownhillStageEvidence={...evidence,roadSegments:roadSegments.map(segment=>({...segment,surface:'dry' as const}))}
const dryControl=reviewWetRoadDownhillStage(dryControlEvidence,carryoverDigest(dryControlEvidence))
const cornerSlice=(receipt:any)=>receipt.ticks.flatMap((tick:any)=>tick.exactCourseWind.groups.flatMap((group:any)=>group.movement.slices))
 .find((slice:any)=>Math.abs(slice.fromKm-.2)<1e-9)
const wetMatched=cornerSlice(race),dryMatched=cornerSlice(dryControl)
assert.ok(wetMatched&&dryMatched,'matched runs must both traverse the same corner boundary')
near(wetMatched.fromKm,dryMatched.fromKm);assert.ok(wetMatched.speedKmh<dryMatched.speedKmh,'wet corner must reduce actual movement speed under identical riders, profile and weather')
const terminalTick=race.ticks[race.ticks.length-1]!
assert.equal(terminalTick,finishTick,'race must stop at the actual fractional finish')
assert.ok(terminalTick.exactCourseWind!.groups.every((g:any)=>g.movement.finished&&g.movement.elapsedSeconds<30))
for(const row of audit.terminalEnergy)near(row.energy,race.state.riders[row.riderId].energy)
assert.equal(race.state.riders[riders[23].riderId].energy,0,'exhausted reserve must floor at zero')
console.log(`PASS 2/4 full descending race, dynamic rain, sub-tick surface/corner boundaries, exact energy and fractional finish; ticks=${race.ticks.length}`)

const replay=run();assert.deepEqual(replay,race)
const forged=structuredClone(race) as any;forged.ticks[0].exactCourseWind.groups[0].movement.slices[0].roadConstraint.surface='saturated'
assert.throws(()=>verifyWetRoadDownhillStageReceipt(evidence,digest,forged),/differs from frozen replay/)
const forgedGrade=structuredClone(race) as any;forgedGrade.ticks[0].exactCourseWind.groups[0].movement.slices[0].roadConstraint.gradientPercent+=1
assert.throws(()=>verifyWetRoadDownhillStageReceipt(evidence,digest,forgedGrade),/differs from frozen replay/)
assert.throws(()=>auditIntegratedPhysicalWorkload({mode:'wet-road-downhill',evidence,receipt:forgedGrade}),/road surface, geometry, downhill capability/)
const forgedClock=structuredClone(race) as any;forgedClock.ticks[0].exactCourseWind.groups[0].movement.slices[0].weather.fromSecond+=1
assert.throws(()=>auditIntegratedPhysicalWorkload({mode:'wet-road-downhill',evidence,receipt:forgedClock}),/malformed physical slice geometry or weather chronology/)
const forgedMembership=structuredClone(race) as any;forgedMembership.ticks[0].exactCourseWind.groups[0].riders.pop()
assert.throws(()=>auditIntegratedPhysicalWorkload({mode:'wet-road-downhill',evidence,receipt:forgedMembership}),/changed rider membership/)
const badEvidence=(mutate:(x:any)=>void)=>{const copy=structuredClone(evidence) as any;mutate(copy);copy.policy=WET_ROAD_POLICY;return copy}
for(const segments of [
 [{fromKm:0,toKm:.2,surface:'dry',cornerRadiusMeters:null},{fromKm:.21,toKm:2,surface:'wet',cornerRadiusMeters:20}],
 [{fromKm:0,toKm:.2,surface:'dry',cornerRadiusMeters:null},{fromKm:.2,toKm:.2,surface:'wet',cornerRadiusMeters:20},{fromKm:.2,toKm:2,surface:'wet',cornerRadiusMeters:20}],
 [{fromKm:0,toKm:.2,surface:'dry',cornerRadiusMeters:null},{fromKm:.2,toKm:2,surface:'wet',cornerRadiusMeters:2001}],
]) assert.throws(()=>runWith(badEvidence(x=>x.roadSegments=segments)),/043BI/)
function runWith(e:WetRoadDownhillStageEvidence){return reviewWetRoadDownhillStage(e,carryoverDigest(e))}
assert.throws(()=>runWith(badEvidence(x=>x.descendingCapabilities.pop())),/descending capability/)
assert.throws(()=>runWith(badEvidence(x=>x.descendingCapabilities[0].score=101)),/invalid or duplicate/)
assert.throws(()=>runWith(badEvidence(x=>x.repairs=[{riderId:riders[0].riderId,repairSeconds:30}])),/excludes repairs/)
const fakeEmptyRepairs={...evidence,repairs:{length:0}} as any
assert.throws(()=>runWith(fakeEmptyRepairs),/excludes repairs/)
assert.throws(()=>auditIntegratedPhysicalWorkload({mode:'wet-road-downhill',evidence:fakeEmptyRepairs,receipt:race}),/array repairs/)
assert.throws(()=>reviewSportingClassification({finish:race as any,policy:{} as any,incidents:[],expectedPolicySha256:'',expectedIncidentsSha256:'',integratedEvidence:{mode:'wet-road-downhill'} as any}),/recognized, exclusive integrated mode/)
const tourRunIds=[uuid(801),uuid(802),uuid(803)],tourStageIds=[uuid(811),uuid(812),uuid(813)]
const tourStages=tourStageIds.map((stageId,i)=>({context:{},date:`2026-03-0${i+1}`,difficultyCategory:1,
 input:{...input,stageId,seed:`wet-tour-${i}`},integratedWeather:{mode:'wet-road-downhill'},modifierRows:[],policy:{},recovery:[],resourceRequests:[],runId:tourRunIds[i],weatherCancelled:false}))
const firstSource={stageNumber:1,stageId:tourStageIds[0],runId:tourRunIds[0],date:'2026-03-01',difficultyCategory:1}
const tourPacket={provenance:'synthetic_review_fixture',integratedWeather:true,firstSource,stages:tourStages,
 initialResources:[{resourceType:'supply',resourceId:'synthetic-stock',teamId:teamIds[0],quantity:10,stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null}]}
assert.throws(()=>reviewMultistagePhysicalTour({packet:tourPacket,expectedPacketSha256:carryoverDigest(tourPacket)}),/one recognized, exclusive integrated weather mode required/)
console.log('PASS 3/4 deterministic replay, malformed geometry/capability/repair evidence and explicit sporting-accounting refusal')

const reordered={...evidence,descendingCapabilities:[...descendingCapabilities].reverse()}
assert.deepEqual(runWith(reordered).classification,race.classification)
assert.equal(runWith(reordered).classificationSha256,race.classificationSha256)
assert.throws(()=>runWith({...evidence,policy:{...WET_ROAD_POLICY,id:'unapproved'} as any}),/recognized policy/)
assert.throws(()=>reviewWetRoadDownhillStage(evidence,'0'.repeat(64)),/frozen synthetic/)
console.log('PASS 4/4 input-order stability, policy binding and authority refusal; cumulative owner-native baseline remains 306/306')
