import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {calculateMultiGroupMovement} from '../src/race-engine/simulation/multiGroupMovement'
import {calculateRiderEnergyCost} from '../src/race-engine/simulation/energyCost'
import {calculateRuntimeWeatherFatigue,calculateWeatherFatigueForExposure} from '../src/race-engine/simulation/runtimeWeatherFatigue'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {physicalFinishTick,reviewExactMountainWeatherStage} from '../scripts/uranius-physical-incident-finish-review'
import {startMultiRiderIncident} from '../scripts/uranius-multi-rider-incident-motion-review'
import {resolvePreparedPhysicalWeather} from '../scripts/uranius-prepared-physical-weather-review'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'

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
const prepare=(snapshot:StageWeatherInput)=>resolvePreparedPhysicalWeather(input,{
 weatherCondition:snapshot.condition,precipitationMm:snapshot.precipitationMm,
 weatherMultiplier:Math.min(2.5,Math.max(...bounds.slice(0,-1).map(k=>calculateWeatherPerformanceEffects(snapshot,k).incidentProbabilityMultiplier))),
},snapshot)
const opening=(snapshot:StageWeatherInput)=>({
 ...createInitialState(input),input:{...input,weather:snapshot},weatherPerformanceEffectsEnabled:true,
})
const supply=Object.fromEntries(riders.map((r,i)=>[r.riderId,i%2?.9:1]))
const first=riders[0].riderId, helper=riders[1].riderId, trailing=riders[12].riderId
const repairs=[
 {riderId:first,helper,statusImpact:'finished' as const,repairSeconds:30,energyLossPoints:5},
 {riderId:trailing,helper:null,statusImpact:'finished' as const,repairSeconds:2400,energyLossPoints:8},
]
const near=(actual:number,expected:number,epsilon=1e-8)=>assert.ok(Math.abs(actual-expected)<epsilon,`${actual} != ${expected}`)
const six=(n:number)=>Number(n.toFixed(6))
const cap=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
type Race=ReturnType<typeof reviewExactMountainWeatherStage>

function audit(race:Race,snapshot:StageWeatherInput,previous:Race['state'],fatigueMultiplier:number){
 let uphill=0,downhill=0,windTurns=0,fractional=0,distinctTerrain=0,distinctWind=0,exhausted=0
 for(const tick of race.ticks){
  const proposals=calculateMultiGroupMovement(previous,undefined,true,false).proposals
  const exact=tick.exactCourseWind!
  const measured=exact.groups.map(g=>proposals.find(p=>p.groupId===g.groupId)!)
  if(new Set(measured.map(p=>p.gradientPercent)).size>1)distinctTerrain++
  if(new Set(measured.map(p=>calculateWeatherPerformanceEffects(snapshot,p.previousDistanceKm).speedMultiplier)).size>1)distinctWind++
  for(const g of exact.groups){
   const p=measured.find(p=>p.groupId===g.groupId)!
   const slices=g.movement.slices
   const duration=slices.reduce((sum,s)=>sum+s.seconds,0)
   near(duration,g.movement.elapsedSeconds)
   near(slices[0].fromKm,p.previousDistanceKm)
   near(slices.at(-1)!.toKm,g.movement.nextDistanceKm)
   assert.ok(g.movement.nextDistanceKm>=p.previousDistanceKm)
   const line=tick.crossings.filter(c=>c.groupId===g.groupId)
   if(g.movement.finished){
    assert.equal(line.length,g.riders.length)
    for(const crossing of line)near(crossing.finishTimeSeconds!,previous.raceSecond+duration)
    if(duration<29.999)fractional++
   }else near(duration,30)
   if(p.gradientPercent>0)uphill++
   if(p.gradientPercent<0)downhill++
   if(slices.some((s,i)=>i>0&&bounds.includes(s.fromKm)))windTurns++
   for(const [i,s] of slices.entries()){
    const effects=calculateWeatherPerformanceEffects(snapshot,s.fromKm)
    const wind=effects.windContribution
    const weatherSpeed=snapshot===storm?.98*.94:1
    const weatherEnergy=snapshot===storm?1.2*1.09:1
    near(effects.speedMultiplier,six(cap(wind.speedMultiplier*weatherSpeed,.75,1.07)))
    near(s.energyMultiplier,six(cap(wind.energyConsumptionMultiplier*weatherEnergy,.895,1.75)))
    near(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600)
    if(i)near(slices[i-1].toKm,s.fromKm)
    assert.ok(s.speedKmh<=65)
    if(g.groupId==='peloton_main')near(s.speedKmh,Math.min(65,p.appliedSpeedKmh*effects.speedMultiplier))
   }
   for(const r of g.riders){
    const rider=previous.riders[r.riderId]
    const application=tick.energy.find(a=>a.riderId===r.riderId)!
    assert.ok('exactCourseWindWorkload' in application)
    assert.deepEqual(application.exactCourseWindWorkload,r)
    let uncapped=0
    for(const [i,s] of slices.entries()){
     const unit=calculateRiderEnergyCost({currentEnergy:rider.energy,speedKmh:s.speedKmh,baseSpeedKmh:p.baseSpeedKmh,
      gradientPercent:p.gradientPercent,tickSeconds:1,stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,recovery:rider.attributes.recovery})
     const cost=unit.grossEnergyCost*unit.efficiencyMultiplier*s.seconds*s.energyMultiplier*supply[r.riderId]
     near(r.rows[i].uncappedCost,cost);uncapped+=cost
    }
    near(r.uncappedCost,uncapped)
    near(tick.state.riders[r.riderId].energy,Math.max(0,rider.energy-uncapped))
    if(uncapped>rider.energy)exhausted++
    const old=rider.runtimeFatigue??0
    const protection=six(cap(1-(((rider.attributes.resistance+rider.attributes.recovery)/2-50)/50)*.2,.8,1.2))
    const expected=six(Math.min(100,old+duration/3600*6*six(fatigueMultiplier-1)*protection))
    near(tick.state.riders[r.riderId].runtimeFatigue??0,expected)
    if(fatigueMultiplier>1){
     near(application.runtimeFatigueGain!,six(expected-old))
     if(!g.movement.finished)assert.deepEqual(application.runtimeFatigueResult,calculateRuntimeWeatherFatigue({
      currentRuntimeFatigue:old,tickSeconds:30,fatigueGainMultiplier:fatigueMultiplier,
      resistance:rider.attributes.resistance,recovery:rider.attributes.recovery,
     }))
    }
   }
  }
  for(const r of Object.values(previous.riders).filter(r=>r.stageStatus==='finished')){
   assert.equal(tick.state.riders[r.riderId].runtimeFatigue,r.runtimeFatigue)
   assert.ok(!tick.energy.some(a=>a.riderId===r.riderId))
  }
  previous=tick.state
 }
 assert.ok(race.state.completed)
 assert.equal(race.classification.length,24)
 assert.ok(uphill>0&&downhill>0&&windTurns>=5&&fractional>0)
 return {uphill,downhill,windTurns,fractional,distinctTerrain,distinctWind,exhausted}
}
const dryStage=reviewExactMountainWeatherStage(opening(dry),[],supply,prepare(dry))
console.log('PASS mountain complete with independent local speed and energy checks '+JSON.stringify(audit(dryStage,dry,opening(dry),1)))

const runStorm=()=>reviewExactMountainWeatherStage(opening(storm),repairs,supply,prepare(storm))
const severe=runStorm()
const stats=audit(severe,storm,startMultiRiderIncident(opening(storm),repairs).state,1.3*1.06)
assert.ok(stats.exhausted>0)
const finalTrail=severe.ticks.find(t=>t.crossings.some(c=>c.riderId===trailing))!
const trailWork=finalTrail.energy.find(a=>a.riderId===trailing)!
const terminalDuration=finalTrail.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===trailing))!.movement.elapsedSeconds
assert.ok(terminalDuration>0&&terminalDuration<29.999)
assert.ok(trailWork.runtimeFatigueGain!<calculateRuntimeWeatherFatigue({
 currentRuntimeFatigue:trailWork.previousRuntimeFatigue!,tickSeconds:30,fatigueGainMultiplier:1.378,
 resistance:riders[12].attributes.resistance,recovery:riders[12].attributes.recovery,
}).fatigueGain)
console.log('PASS heavy rain and heat energy, supply cap, full and fractional fatigue '+JSON.stringify(stats))

const openingRepair=severe.ticks[0]
const stationary=openingRepair.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===first))!
assert.deepEqual(stationary.movement.slices.map(s=>[s.fromKm,s.toKm,s.speedKmh,s.seconds]),[[0,0,0,30]])
assert.ok(openingRepair.energy.find(a=>a.riderId===first)!.runtimeFatigueGain!>0)
const pickup=severe.ticks.find(t=>t.pickups.includes(first))!,rejoin=severe.ticks.find(t=>t.rejoins.includes(first))!
for(const t of [pickup,rejoin]){
 const g=t.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===first))!
 assert.ok(g.movement.contact&&g.contactTargetId)
 const contact=g.movement.contact
 const target=t.exactCourseWind!.groups.find(row=>row.groupId===g.contactTargetId)!
 near(g.movement.nextDistanceKm,target.movement.nextDistanceKm)
 assert.ok(contact.seconds>=0&&contact.seconds<=30)
 for(const path of [g,target]){
  let remaining=contact.seconds,km=path.movement.slices[0].fromKm
  for(const s of path.movement.slices){
   const spent=Math.min(remaining,s.seconds)
   km+=s.speedKmh*spent/3600
   remaining-=spent
  }
  near(remaining,0)
  near(km,contact.distanceKm)
 }
}
assert.ok(stats.distinctTerrain>0&&stats.distinctWind>0)
assert.equal(finalTrail.state.groups.peloton_main.active,false)
assert.ok(severe.classification.find(r=>r.riderId===trailing)!.elapsedSeconds!>severe.classification[0].elapsedSeconds!)
assert.ok(!severe.ticks.some(t=>t.rejoins.includes(trailing)))
console.log('PASS stationary repair, helper and moving pursuit contact, simultaneous exposure and trailing finish')

const coldStart=opening(cold)
const coldTick=physicalFinishTick(coldStart,[],'peloton_main',supply,undefined,true,prepare(cold),'mountain-weather')
const coldRider=coldStart.riders[first]
const protection=1-(((coldRider.attributes.resistance+coldRider.attributes.recovery)/2-50)/50)*.2
near(coldTick.state.riders[first].runtimeFatigue!,six(30/3600*6*(1.05*1.06-1)*protection))
assert.deepEqual(runStorm().ticks,severe.ticks)
assert.equal(severe.official,false);assert.equal(severe.hostedWriteAllowed,false);assert.equal(severe.accountingAllowed,false)
assert.throws(()=>reviewSportingClassification({finish:severe} as Parameters<typeof reviewSportingClassification>[0]),/exact course wind/)
assert.throws(()=>physicalFinishTick(opening(storm),[],'peloton_main',supply,undefined,false,prepare(storm),'mountain-weather'),/bounded synthetic terrain/)
assert.throws(()=>reviewExactMountainWeatherStage({...coldStart,input:{...coldStart.input,stageFormat:'individual_time_trial'}},[],supply,prepare(cold)),/bounded synthetic terrain/)
assert.throws(()=>physicalFinishTick(opening(storm),[],'peloton_main',supply,undefined,true,prepare(storm),true),/wind-only/)
assert.throws(()=>reviewExactMountainWeatherStage(opening(storm),[{...repairs[0],statusImpact:'dnf'}],supply,prepare(storm)),/mechanical repair/)
assert.throws(()=>reviewExactMountainWeatherStage(opening(storm),[],{...supply,[first]:.8},prepare(storm)),/supply multiplier/)
assert.throws(()=>calculateRuntimeWeatherFatigue({currentRuntimeFatigue:0,tickSeconds:.5,fatigueGainMultiplier:1.378,resistance:48,recovery:66}),/integer/)
assert.throws(()=>calculateWeatherFatigueForExposure({currentRuntimeFatigue:0,tickSeconds:0,fatigueGainMultiplier:1.378,resistance:48,recovery:66}),/positive/)
console.log('PASS cold and rain, deterministic receipts and scope guards')
console.log('PASS 4/4 exact mountain and severe weather groups; no hosted connection')
