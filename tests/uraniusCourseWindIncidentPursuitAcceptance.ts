import {startMultiRiderIncident} from '../scripts/uranius-multi-rider-incident-motion-review'
import {reviewCourseWindGroupTick} from '../src/race-engine/simulation/reviewCourseWindGroupTick'
import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {calculateMultiGroupMovement} from '../src/race-engine/simulation/multiGroupMovement'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {calculateRiderEnergyCost} from '../src/race-engine/simulation/energyCost'
import {reviewControlledExactWindIncident,physicalFinishTick} from '../scripts/uranius-physical-incident-finish-review'
import {resolvePreparedPhysicalWeather} from '../scripts/uranius-prepared-physical-weather-review'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
assert.deepEqual(process.argv.slice(2),['--offline-only'])
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teams=[id(11),id(12)]
const roster=Array.from({length:24},(_,n)=>({riderId:id(1000+n),teamId:teams[n<12?0:1],riderName:'Review rider '+n,teamName:n<12?'A':'B',role:n%12===0?'captain':'domestique',attributes:{flat:75,climbing:65,sprint:70,acceleration:72,stamina:80,resistance:75,recovery:75,teamwork:75,timeTrial:75,raceIq:75}}))
const input={raceId:id(100),stageId:id(101),stageName:'043BD exact course wind runtime',stageFormat:'road_race',distanceKm:20,seed:'043BD-exact-runner',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:40,maximumSpeedKmh:60},teams:teams.map(t=>{const rr=roster.filter(x=>x.teamId===t);return {teamId:t,teamName:rr[0].teamName,captainRiderId:rr[0].riderId,riderIds:rr.map(x=>x.riderId)}}),riders:roster,profilePoints:[{kilometre:0,elevationMetres:50},{kilometre:20,elevationMetres:50}],orders:[]} as StageInput
const bounds=[0,.1,.2,5,10,19.95,20],bearings=[0,90,180,270,0,180]
const w:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:20,minimumTemperatureC:20,maximumTemperatureC:20,windSpeedKmh:40,precipitationMm:0,hostCity:null,countryCode:null,directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},courseBearingSegments:bearings.map((courseBearingDegrees,i)=>({fromKm:bounds[i],toKm:bounds[i+1],courseBearingDegrees}))}
const weather=resolvePreparedPhysicalWeather(input,{weatherCondition:'clear',precipitationMm:0,weatherMultiplier:Math.min(2.5,Math.max(...bounds.slice(0,-1).map(k=>calculateWeatherPerformanceEffects(w,k).incidentProbabilityMultiplier)))},w)
const opening=createInitialState(input)
const initial={...opening,input:{...opening.input,weather:w},weatherPerformanceEffectsEnabled:true}
const supply=Object.fromEntries(roster.map(r=>[r.riderId,.95]))
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`)
const first=roster[0].riderId, second=roster[12].riderId, helper=roster[1].riderId
const card=[
 {riderId:first,helper,statusImpact:'finished' as const,repairSeconds:30,energyLossPoints:4},
 {riderId:second,helper:null,statusImpact:'finished' as const,repairSeconds:1200,energyLossPoints:7},
]
const run=()=>reviewControlledExactWindIncident(initial,card,supply,weather)
const review=run()
const openingTick=review.ticks[0]
const repaired=openingTick.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===first))!
const peloton=openingTick.exactCourseWind!.groups.find(g=>g.groupId==='peloton_main')!
assert.ok(peloton.movement.slices.length>1)
assert.deepEqual(repaired.movement.slices.map(s=>[s.fromKm,s.toKm,s.speedKmh,s.seconds]),[[0,0,0,30]])
assert.ok(!openingTick.rejoins.length)
console.log('PASS stationary repair retains full tick while peloton crosses wind boundaries')

let previous=startMultiRiderIncident(initial,card).state
for(const tick of review.ticks){
 const exact=tick.exactCourseWind!
 for(const group of exact.groups){
  const proposal=tick.movement.proposals.find(p=>p.groupId===group.groupId)!
  const slices=group.movement.slices
  near(slices[0].fromKm,previous.groups[group.groupId].distanceKm)
  near(slices.at(-1)!.toKm,proposal.nextDistanceKm)
  for(const [i,s] of slices.entries()){
   near(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600)
   if(i)near(slices[i-1].toKm,s.fromKm)
   assert.ok(s.speedKmh<=60)
   near(s.energyMultiplier,calculateWeatherPerformanceEffects(w,(s.fromKm+s.toKm)/2).energyConsumptionMultiplier)
  }
  for(const r of group.riders){
   const rider=previous.riders[r.riderId]
   const uncapped=slices.reduce((sum,s)=>{
    const unit=calculateRiderEnergyCost({currentEnergy:rider.energy,speedKmh:s.speedKmh,baseSpeedKmh:proposal.baseSpeedKmh,
     gradientPercent:proposal.gradientPercent,tickSeconds:1,stamina:rider.attributes.stamina,
     resistance:rider.attributes.resistance,recovery:rider.attributes.recovery})
    return sum+unit.grossEnergyCost*unit.efficiencyMultiplier*s.seconds*s.energyMultiplier*.95
   },0)
   near(r.uncappedCost,uncapped)
   near(tick.state.riders[r.riderId].energy,Math.max(0,rider.energy-uncapped))
  }
  for(const crossing of tick.crossings.filter(c=>c.groupId===group.groupId)){
   near(crossing.finishTimeSeconds!,previous.raceSecond+slices.reduce((sum,s)=>sum+s.seconds,0))
  }
 }
 previous=tick.state
}
assert.ok(review.ticks.some(t=>t.pickups.includes(first)))
assert.ok(review.ticks.some(t=>t.rejoins.includes(first)))
assert.ok(!review.ticks.some(t=>t.rejoins.includes(second)))
const uphillInput={...input,profilePoints:[{kilometre:0,elevationMetres:50},{kilometre:20,elevationMetres:650}]}
const uphillInitial={...createInitialState(uphillInput),input:{...uphillInput,weather:w},weatherPerformanceEffectsEnabled:true}
const uphill=startMultiRiderIncident(uphillInitial,[{...card[0],helper:null}])
const moveUphill=(state:typeof uphill.state,episodes:Parameters<typeof physicalFinishTick>[1])=>
 physicalFinishTick(state,episodes,uphill.targetId,supply,undefined,true,weather,'incident-pursuit')
const uphillRepair=moveUphill(uphill.state,uphill.episodes)
const neutralUphill=calculateMultiGroupMovement(uphillRepair.state,undefined,true).proposals.find(p=>p.groupId===uphill.episodes[0].groupId)!
assert.ok(neutralUphill.gradientPercent>0&&neutralUphill.terrainMultiplier<1)
const uphillPursuit=moveUphill(uphillRepair.state,uphillRepair.episodes)
const climb=uphillPursuit.exactCourseWind!.groups.find(g=>g.groupId===neutralUphill.groupId)!
near(climb.movement.slices[0].speedKmh,Math.min(60,(neutralUphill.appliedSpeedKmh+8*neutralUphill.terrainMultiplier)*
 calculateWeatherPerformanceEffects(w,neutralUphill.previousDistanceKm).speedMultiplier))
console.log('PASS distinct local wind exposure, helper pickup, moving rejoin and slice energy')

const workload={currentEnergy:100,baseSpeedKmh:40,gradientPercent:0,stamina:75,resistance:75,recovery:75}
const group=(groupId:string,startKm:number,neutralSpeedKmh:number,contactTargetId?:string)=>({
 groupId,startKm,neutralSpeedKmh,contactTargetId,maximumSpeedKmh:60,riders:[{riderId:groupId,workload,supplyMultiplier:.95}],
})
// Both groups remain in the same wind segment. Solve gap/relative speed.
const a=group('a',1,45,'b'),b=group('b',1.02,40)
const factor=calculateWeatherPerformanceEffects(w,1).speedMultiplier
const contactSeconds=.02*3600/(5*factor)
const paths=reviewCourseWindGroupTick(w,20,30,0,[b,a]).groups
near(paths[0].movement.slices[0].seconds,contactSeconds)
near(paths[0].movement.slices[1].speedKmh,40*factor)
near(paths[0].movement.nextDistanceKm,1.02+40*factor*30/3600)
const turning=reviewCourseWindGroupTick(w,20,30,0,[group('a',.095,60,'b'),group('b',.105,30)]).groups[0].movement.slices
const headSpeed=Math.min(60,60*calculateWeatherPerformanceEffects(w,.095).speedMultiplier)
const turnFactor=calculateWeatherPerformanceEffects(w,.105).speedMultiplier
const targetSpeed=30*turnFactor
const turnSecond=.005*3600/headSpeed
const pursuitSpeed=Math.min(60,60*turnFactor)
const pursuitSeconds=(.005*3600+targetSpeed*turnSecond)/(pursuitSpeed-targetSpeed)
near(turning[0].seconds,turnSecond)
near(turning[1].seconds,pursuitSeconds)
near(turning[2].speedKmh,targetSpeed)
const tail=review.classification.find(r=>r.riderId===second)!
assert.equal(review.classification.length,24)
assert.ok(tail.elapsedSeconds!>review.classification[0].elapsedSeconds!)
const terminal=review.ticks.find(t=>t.crossings.some(c=>c.riderId===second))!
const tailWork=terminal.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===second))!
assert.ok(tailWork.movement.elapsedSeconds<30&&tailWork.movement.elapsedSeconds>0)
assert.ok(!terminal.state.groups.peloton_main.active)
console.log('PASS analytic moving intersection and fractional trailing finish after target completion')

assert.deepEqual(run().ticks,review.ticks)
assert.equal(review.official,false)
assert.equal(review.hostedWriteAllowed,false)
assert.equal(review.accountingAllowed,false)
assert.throws(()=>reviewSportingClassification({finish:review} as Parameters<typeof reviewSportingClassification>[0]),/exact course wind/)
const incident=startMultiRiderIncident(initial,card)
const legacy=physicalFinishTick(incident.state,incident.episodes,incident.targetId,supply,undefined,false,weather)
assert.deepEqual(legacy,physicalFinishTick(incident.state,incident.episodes,incident.targetId,supply,undefined,false,weather,false))
assert.throws(()=>physicalFinishTick(incident.state,incident.episodes,incident.targetId,supply,undefined,false,weather,true),/explicit incident opt-in/)
assert.throws(()=>reviewControlledExactWindIncident(initial,card,{...supply,[first]:1.1},weather),/supply multiplier/)
const rain:StageWeatherInput={...w,condition:'heavy_rain',precipitationMm:25}
const rainWeather=resolvePreparedPhysicalWeather(input,{weatherCondition:'heavy_rain',precipitationMm:25,
 weatherMultiplier:Math.min(2.5,Math.max(...bounds.slice(0,-1).map(k=>calculateWeatherPerformanceEffects(rain,k).incidentProbabilityMultiplier)))},rain)
assert.throws(()=>reviewControlledExactWindIncident({...initial,input:{...input,weather:rain}},card,supply,rainWeather),/synthetic wind-only/)
assert.throws(()=>physicalFinishTick(incident.state,[{...incident.episodes[0],repairUntil:31},incident.episodes[1]],
 incident.targetId,supply,undefined,false,weather,'incident-pursuit'),/fractional repair deadline/)
assert.throws(()=>reviewCourseWindGroupTick(w,20,30,0,[a]),/unknown wind contact target/)
assert.throws(()=>reviewCourseWindGroupTick(w,20,30,0,[a,{...b,maximumSpeedKmh:50}]),/shared stage speed cap/)
assert.throws(()=>reviewCourseWindGroupTick(w,20,30,0,[a,{...b,contactTargetId:'a'}]),/cyclic wind contact targets/)
assert.throws(()=>reviewCourseWindGroupTick(w,20,30,0,[{...a,startKm:2},b]),/starts behind/)
console.log('PASS determinism, legacy default, invalid input and authority guards')
console.log('PASS 4/4 exact course wind incident and pursuit checks; no hosted connection')
