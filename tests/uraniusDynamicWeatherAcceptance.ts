import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {calculateMultiGroupMovement} from '../src/race-engine/simulation/multiGroupMovement'
import {integrateDynamicCourseWindTick} from '../src/race-engine/simulation/integrateCourseWindTick'
import {reviewCourseWindGroupTick} from '../src/race-engine/simulation/reviewCourseWindGroupTick'
import {DynamicRaceWeather,type WeatherInterval} from '../src/race-engine/simulation/dynamicRaceWeather'
import {calculateRiderEnergyCost} from '../src/race-engine/simulation/energyCost'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {reviewExactMountainWeatherStage,reviewDynamicWeatherStage,verifyDynamicWeatherStageReceipt,type DynamicStageEvidence} from '../scripts/uranius-physical-incident-finish-review'
import {resolvePreparedPhysicalWeather} from '../scripts/uranius-prepared-physical-weather-review'
import {startMultiRiderIncident} from '../scripts/uranius-multi-rider-incident-motion-review'
import {auditExactStage,exactOpeningIncidents} from '../scripts/uranius-exact-stage-workload-review'
import {auditIntegratedPhysicalWorkload} from '../scripts/uranius-integrated-physical-workload-audit-review'
import {reviewExactWorkloadTour} from '../scripts/uranius-exact-workload-tour-review'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
assert.deepEqual(process.argv.slice(2),['--offline-only'])
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teams=[id(11),id(12)]
const riders:StageInput['riders']=Array.from({length:24},(_,i)=>({
 riderId:id(1000+i),teamId:teams[i<12?0:1],riderName:'Synthetic rider '+i,teamName:i<12?'A':'B',
 role:i%12===0?'captain':'domestique',
 ...(i===12?{condition:{startingEnergy:10,fatigueBeforeStage:50,morale:50,availabilityStatus:'fit'}}:{}),
 attributes:{flat:78,climbing:76,sprint:70,acceleration:72,stamina:80,resistance:48+i*2,recovery:66,teamwork:75,timeTrial:75,raceIq:75},
}))
const profile=[[0,100],[3,100],[15,980],[26,135],[38,1150],[52,220],[64,1070],[75,250],[80,640]]
const input:StageInput={
 raceId:id(100),stageId:id(101),stageName:'043BD.5 mountain weather review',stageFormat:'road_race',distanceKm:80,seed:'043bd5',
 riders,teams:teams.map(teamId=>{
  const members=riders.filter(r=>r.teamId===teamId)
  return {teamId,teamName:members[0].teamName,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}
 }),settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:22,maximumSpeedKmh:65},
 profilePoints:profile.map(([kilometre,elevationMetres])=>({kilometre,elevationMetres})),orders:[],
}
const bounds=[0,.08,.19,9,18,29,41,53,66,73,79.95,80]
const bearings=[0,90,180,270,0,180,270,90,180,0,180]
const dry:StageWeatherInput={
 authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:20,minimumTemperatureC:20,maximumTemperatureC:20,windSpeedKmh:45,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:bearings.map((courseBearingDegrees,i)=>({courseBearingDegrees,fromKm:bounds[i],toKm:bounds[i+1]})),
}
const storm:StageWeatherInput={...dry,condition:'heavy_rain',precipitationMm:28,averageTemperatureC:40,minimumTemperatureC:40,maximumTemperatureC:40}
const cold:StageWeatherInput={...storm,averageTemperatureC:0,minimumTemperatureC:0,maximumTemperatureC:0}
const near=(a:number,b:number,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`)
const round=(n:number)=>Number(n.toFixed(6))
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b))
const clear:WeatherInterval={id:'clear',fromSecond:0,condition:'clear',windSpeedKmh:45,windFromDegrees:0,averageTemperatureC:20,precipitationMm:0}
const zero={...clear,id:'calm',windSpeedKmh:0}
const analyticWeather:StageWeatherInput={...dry,windSpeedKmh:0,courseBearingSegments:[
 {fromKm:0,toKm:.1,courseBearingDegrees:0},{fromKm:.1,toKm:1,courseBearingDegrees:180},
]}
const timeline=new DynamicRaceWeather(analyticWeather,1,[zero,{...clear,id:'tail',fromSecond:10}])
assert.throws(()=>integrateDynamicCourseWindTick(timeline,NaN,0,0,30,f=>36*f),/bounds/)
assert.throws(()=>integrateDynamicCourseWindTick(timeline,2,0,0,30,f=>36*f),/coverage/)
const analytic=integrateDynamicCourseWindTick(timeline,1,0,0,30,f=>36*f)
assert.equal(timeline.indexAt(9.99),0);assert.equal(timeline.indexAt(10),1)
assert.deepEqual(analytic.slices.map(s=>s.weather!.snapshotId),['calm','tail'])
near(analytic.slices[0].toKm,.1);near(analytic.slices[0].seconds,10)
near(analytic.slices[1].speedKmh,36*1.06);near(analytic.nextDistanceKm,.1+36*1.06*20/3600)
const last=integrateDynamicCourseWindTick(timeline,1,.95,1000,30,f=>36*f)
assert.ok(last.finished);near(last.elapsedSeconds,.05*3600/(36*1.06))
assert.equal(last.slices[0].weather!.snapshotId,'tail')
const sameLine=integrateDynamicCourseWindTick(timeline,1,.9,0,30,f=>36*f)
assert.ok(sameLine.finished);near(sameLine.elapsedSeconds,10)
assert.deepEqual(sameLine.slices.map(s=>s.weather!.snapshotId),['calm'])
const workload={currentEnergy:100,baseSpeedKmh:36,gradientPercent:0,stamina:80,resistance:70,recovery:75}
const group=(groupId:string,startKm:number,neutralSpeedKmh:number,contactTargetId?:string)=>({
 groupId,startKm,neutralSpeedKmh,contactTargetId,maximumSpeedKmh:65,riders:[{riderId:groupId,workload,supplyMultiplier:.95}],
})
const [follower,target]=reviewCourseWindGroupTick(analyticWeather,1,30,0,[
 group('follower',0,36,'target'),group('target',.08,18),
],timeline).groups
const contactSecond=10+.03*3600/(18*1.06)
near(follower.movement.contact!.seconds,contactSecond)
near(follower.movement.slices[2].weather!.fromSecond,contactSecond)
near(follower.movement.nextDistanceKm,target.movement.nextDistanceKm)
const perSecond=(speedKmh:number)=>{const r=calculateRiderEnergyCost({...workload,speedKmh,tickSeconds:1});return r.grossEnergyCost*r.efficiencyMultiplier}
const independentCost=.95*(perSecond(36)*10+.91*(perSecond(36*1.06)*(contactSecond-10)+perSecond(18*1.06)*(30-contactSecond)))
near(follower.riders[0].uncappedCost,independentCost)
console.log('PASS analytic simultaneous boundaries, zero wind, moving contact and terminal energy')

const P='synthetic_review_fixture' as const
const first=riders[0].riderId, helper=riders[1].riderId, trailing=riders[12].riderId
const supply=Object.fromEntries(riders.map((r,i)=>[r.riderId,i%2?.9:1]))
const repairs=[
 {riderId:first,helper,statusImpact:'finished' as const,repairSeconds:30,energyLossPoints:5},
 {riderId:trailing,helper:null,statusImpact:'finished' as const,repairSeconds:2400,energyLossPoints:8},
]
const intervals:WeatherInterval[]=[clear,
 {...clear,id:'first-rain',fromSecond:12.5,condition:'rain',precipitationMm:5,averageTemperatureC:7,windSpeedKmh:35,windFromDegrees:90},
 {...clear,id:'hot-rain',fromSecond:35.5,condition:'heavy_rain',precipitationMm:28,averageTemperatureC:40,windFromDegrees:180},
 {...clear,id:'wind-turn',fromSecond:168.25,condition:'heavy_rain',precipitationMm:28,averageTemperatureC:40,windFromDegrees:270},
 {...clear,id:'dry-heat',fromSecond:1200.75,averageTemperatureC:35,windSpeedKmh:22,windFromDegrees:180},
]
const evidence:DynamicStageEvidence={provenance:P,input,openingWeather:dry,intervals,repairs,supply}
const run=(e:DynamicStageEvidence)=>reviewDynamicWeatherStage(e,carryoverDigest(e))
const race=run(evidence)
const opening={...createInitialState(input),input:{...input,weather:dry},weatherPerformanceEffectsEnabled:true}
let previous=startMultiRiderIncident(opening,repairs).state
let transitions=0,stationaryTransitions=0,fractional=0,exhausted=0,distinct=0
for(const tick of race.ticks){
 const groups=tick.exactCourseWind!.groups
 const neutral=calculateMultiGroupMovement(previous,undefined,true,false).proposals
 if(new Set(groups.map(g=>g.movement.slices[0].weather!.speedMultiplier)).size>1)distinct++
 for(const g of groups){
  const p=neutral.find(p=>p.groupId===g.groupId)!
  const slices=g.movement.slices
  const duration=slices.reduce((sum,s)=>sum+s.seconds,0)
  const snapshotIds=new Set(slices.map(s=>s.weather!.snapshotId))
  if(snapshotIds.size>1){transitions++;if(slices.every(s=>s.speedKmh===0))stationaryTransitions++}
  let elapsed=previous.raceSecond,excess=0,position=p.previousDistanceKm
  for(const s of slices){
   const witness=s.weather!
   near(witness.fromSecond,elapsed)
   near(s.fromKm,position)
   position=s.toKm
   elapsed+=s.seconds
   near(witness.toSecond,elapsed)
   near(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600)
   const snapshot=race.weatherTimeline.find(w=>w.id===witness.snapshotId)!
   assert.ok(witness.fromSecond>=snapshot.fromSecond-1e-8)
   const after=race.weatherTimeline.find(w=>w.fromSecond>snapshot.fromSecond)
   assert.ok(!after||witness.toSecond<=after.fromSecond+1e-8)
   const effects=calculateWeatherPerformanceEffects(snapshot.weather,(s.fromKm+s.toKm)/2)
   near(witness.speedMultiplier,effects.speedMultiplier)
   near(witness.fatigueMultiplier,effects.fatigueGainMultiplier)
   near(s.energyMultiplier,Math.max(effects.energyConsumptionMultiplier,effects.staminaConsumptionMultiplier))
   assert.ok(s.speedKmh<=65)
   if(g.groupId==='peloton_main')near(s.speedKmh,Math.min(65,p.appliedSpeedKmh*effects.speedMultiplier))
   excess+=s.seconds*round(effects.fatigueGainMultiplier-1)
  }
  for(const receipt of g.riders){
   const r=previous.riders[receipt.riderId],actual=tick.state.riders[receipt.riderId]
   const cost=slices.reduce((sum,s)=>{
    const c=calculateRiderEnergyCost({currentEnergy:r.energy,baseSpeedKmh:p.baseSpeedKmh,
     speedKmh:s.speedKmh,gradientPercent:p.gradientPercent,tickSeconds:1,stamina:r.attributes.stamina,
     resistance:r.attributes.resistance,recovery:r.attributes.recovery})
    return sum+c.grossEnergyCost*c.efficiencyMultiplier*s.seconds*s.energyMultiplier*supply[r.riderId]
   },0)
   const protection=round(clamp(1-((r.attributes.resistance+r.attributes.recovery)/2-50)/50*.2,.8,1.2))
   near(actual.runtimeFatigue??0,round(Math.min(100,(r.runtimeFatigue??0)+6*excess/3600*protection)))
   near(receipt.uncappedCost,cost);near(actual.energy,Math.max(0,r.energy-cost))
   if(cost>r.energy)exhausted++
  }
  if(g.movement.finished){
   assert.equal(tick.crossings.filter(c=>c.groupId===g.groupId).length,g.riders.length)
   for(const c of tick.crossings.filter(c=>c.groupId===g.groupId))near(c.finishTimeSeconds!,previous.raceSecond+duration)
   if(duration<29.999)fractional++
  }else near(duration,30)
 }
 for(const r of Object.values(previous.riders).filter(r=>r.stageStatus==='finished')){
  assert.ok(!tick.energy.some(a=>a.riderId===r.riderId))
  assert.equal(tick.state.riders[r.riderId].runtimeFatigue,r.runtimeFatigue)
 }
 previous=tick.state
}
assert.ok(race.state.completed)
assert.equal(race.classification.length,24)
assert.ok(transitions>0&&stationaryTransitions>0&&fractional>0)
console.log('PASS full mountain dry/rain/dry and fractional fatigue '+JSON.stringify({transitions,stationaryTransitions,fractional}))

const pickup=race.ticks.find(t=>t.pickups.includes(first))!,rejoin=race.ticks.find(t=>t.rejoins.includes(first))!
for(const t of [pickup,rejoin]){
 const g=t.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===first))!
 assert.ok(g.contactTargetId&&g.movement.contact)
 const target=t.exactCourseWind!.groups.find(r=>r.groupId===g.contactTargetId)!
 near(g.movement.nextDistanceKm,target.movement.nextDistanceKm)
}
assert.ok(new Set(pickup.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===first))!.movement.slices.map(s=>s.weather!.snapshotId)).size>1)
const trailingTick=race.ticks.find(t=>t.crossings.some(c=>c.riderId===trailing))!
assert.equal(trailingTick.state.groups.peloton_main.active,false)
assert.ok(!race.ticks.some(t=>t.rejoins.includes(trailing)))
assert.ok(exhausted>0&&distinct>0)
console.log('PASS witnessed helper pickup, moving rejoin and independent exhausted trailing finish '+JSON.stringify({exhausted,distinct}))

for(const [snapshot,interval] of [[dry,clear],[storm,{...clear,condition:'heavy_rain',precipitationMm:28,averageTemperatureC:40}]] as const){
 const prepared=resolvePreparedPhysicalWeather(input,{weatherCondition:snapshot.condition,precipitationMm:snapshot.precipitationMm,
  weatherMultiplier:Math.min(2.5,Math.max(...bounds.slice(0,-1).map(k=>calculateWeatherPerformanceEffects(snapshot,k).incidentProbabilityMultiplier)))},snapshot)
 const stable=run({...evidence,openingWeather:snapshot,intervals:[interval]})
 const legacy=reviewExactMountainWeatherStage({...opening,input:{...input,weather:snapshot}},repairs,supply,prepared)
 assert.deepEqual(stable.ticks.map(t=>t.state),legacy.ticks.map(t=>t.state))
 assert.deepEqual(stable.classification,legacy.classification)
 assert.deepEqual(stable.ticks.map(t=>t.movement),legacy.ticks.map(t=>t.movement))
}
assert.deepEqual(run(evidence),race)
assert.ok(Object.isFrozen(race.weatherTimeline)&&Object.isFrozen(race.weatherTimeline[0].weather.courseBearingSegments))
assert.equal(race.dynamicWeatherEvidenceSha256,carryoverDigest(evidence))
verifyDynamicWeatherStageReceipt(evidence,carryoverDigest(evidence),race)
assert.equal(race.official,false);assert.equal(race.hostedWriteAllowed,false);assert.equal(race.accountingAllowed,false)
for(const bad of [
 [{...clear,fromSecond:1}], [clear,{...clear,fromSecond:10}], [clear,{...zero,fromSecond:0}],
 [clear,{...zero,fromSecond:1,windFromDegrees:360}], [clear,{...zero,fromSecond:1,averageTemperatureC:46}],
 [clear,{...zero,fromSecond:1,precipitationMm:-1}], [clear,{...zero,fromSecond:1,condition:'fog'}],
])assert.throws(()=>run({...evidence,intervals:bad}),/dynamic weather/)
assert.throws(()=>new DynamicRaceWeather(dry,80,[clear,{...zero,fromSecond:Infinity}]),/invalid/)
assert.throws(()=>reviewDynamicWeatherStage(evidence,'0'.repeat(64)),/frozen/)
const forged=structuredClone(race)
forged.ticks[0].exactCourseWind!.groups[0].movement.slices[0]={...forged.ticks[0].exactCourseWind!.groups[0].movement.slices[0],energyMultiplier:0}
assert.throws(()=>verifyDynamicWeatherStageReceipt(evidence,carryoverDigest(evidence),forged),/differs from frozen/)
Reflect.deleteProperty(forged,'dynamicWeatherEvidenceSha256')
Reflect.deleteProperty(forged,'weatherTimeline')
const sportingArgs={finish:forged,policy:{provenance:P,groupGapSeconds:1,timeLimitPercent:100,sprintZoneKm:0,flatFinish:false},
 incidents:[],expectedPolicySha256:'',expectedIncidentsSha256:''}
assert.throws(()=>reviewSportingClassification(sportingArgs),/dynamic weather/)
assert.throws(()=>reviewSportingClassification({...sportingArgs,exactEvidence:{stage:{provenance:P,input,weather:dry,repairs,supply},expectedSha256:''}}),/dynamic weather/)
const integratedPolicy={provenance:P,groupGapSeconds:1,timeLimitPercent:100,sprintZoneKm:0,flatFinish:false}
const integratedIncidents=exactOpeningIncidents(evidence as any)
const integratedWorkloadAudit=auditIntegratedPhysicalWorkload({mode:'dynamic',evidence,receipt:race})
const integratedSportingArgs={finish:race,policy:integratedPolicy,incidents:integratedIncidents,
 expectedPolicySha256:carryoverDigest(integratedPolicy),expectedIncidentsSha256:carryoverDigest(integratedIncidents),
  integratedEvidence:{mode:'dynamic' as const,stage:evidence,expectedSha256:carryoverDigest(evidence),receipt:race,workloadAudit:integratedWorkloadAudit}}
const integratedProjection=reviewSportingClassification(integratedSportingArgs)
assert.equal(integratedProjection.integratedWorkloadAuditSha256,carryoverDigest(integratedWorkloadAudit))
assert.throws(()=>reviewSportingClassification({...integratedSportingArgs,finish:{...race,classification:[]}}),/supplied physical result conflicts/)
assert.throws(()=>reviewSportingClassification({...integratedSportingArgs,incidents:[]}),/incident evidence differs from the controlled repair cards/)
assert.throws(()=>reviewSportingClassification({...integratedSportingArgs,integratedEvidence:{...integratedSportingArgs.integratedEvidence,mode:'unknown'}} as any),/recognized, exclusive integrated mode/)
assert.throws(()=>reviewSportingClassification({...integratedSportingArgs,exactEvidence:{stage:{provenance:P,input,weather:dry,repairs,supply},expectedSha256:''}} as any),/recognized, exclusive integrated mode/)
assert.throws(()=>reviewSportingClassification({...integratedSportingArgs,integratedEvidence:{...integratedSportingArgs.integratedEvidence,workloadAudit:{...integratedWorkloadAudit,energy:[]}}}),/independent integrated slice workload audit differs/)
console.log('PASS integrated dynamic per-slice audit, controlled repair binding and sporting evidence conflict rejection')
assert.throws(()=>auditExactStage(race,{} as Parameters<typeof auditExactStage>[1],''),/dynamic weather/)
const tour={provenance:P,firstSource:{},initialResources:[],supplies:[],stages:[{input,runId:'00000000-0000-4000-8000-000000000801',date:'2000-01-01',intervals},
 {input:{...input,stageId:'00000000-0000-4000-8000-000000000802'},runId:'00000000-0000-4000-8000-000000000803',date:'2000-01-02'}]}
assert.throws(()=>reviewExactWorkloadTour(tour as unknown as Parameters<typeof reviewExactWorkloadTour>[0],carryoverDigest(tour)),/dynamic weather carryover/)
console.log('PASS constant-timeline exact parity, deterministic replay, frozen identity and accounting refusal')
console.log('PASS 4/4 dynamic weather physical groups; no hosted connection')
