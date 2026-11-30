import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {calculateRiderEnergyCost} from '../src/race-engine/simulation/energyCost'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {originalPostStageFatigueReview} from '../scripts/uranius-original-engine-effects-review.mjs'
import {reviewOfficialRaceNight} from '../scripts/uranius-original-fatigue-review.mjs'
import {runFrozenExactStage,exactOpeningIncidents,type ExactStageEvidence} from '../scripts/uranius-exact-stage-workload-review'
import {reviewExactWorkloadTour} from '../scripts/uranius-exact-workload-tour-review'
assert.deepEqual(process.argv.slice(2),['--offline-only'])
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teams=[id(11),id(12)]
const riders:StageInput['riders']=Array.from({length:24},(_,i)=>({
 riderId:id(1000+i),teamId:teams[i<12?0:1],riderName:'Synthetic rider '+i,teamName:i<12?'A':'B',
 role:i%12===0?'captain':'domestique',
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
const P='synthetic_review_fixture' as const
const first=riders[0].riderId, trailing=riders[12].riderId
const repairs=[
 {riderId:first,helper:riders[1].riderId,statusImpact:'finished' as const,repairSeconds:30,energyLossPoints:5},
 {riderId:trailing,helper:null,statusImpact:'finished' as const,repairSeconds:2400,energyLossPoints:8},
]
const policy={provenance:P,groupGapSeconds:1,timeLimitPercent:100,sprintZoneKm:0,flatFinish:false}
const conditioned={...input,riders:riders.map((r,i)=>({...r,condition:{startingEnergy:i===12?10:99,
 fatigueBeforeStage:2,morale:50,availabilityStatus:'fit'}}))}
const supply=Object.fromEntries(riders.map((r,i)=>[r.riderId,i%2?.9:1]))
const clear:ExactStageEvidence={provenance:P,input:conditioned,weather:dry,repairs:[],supply}
const wet:ExactStageEvidence={...clear,weather:storm,repairs}
const near=(a:number,b:number,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`)
const project=(stage:ExactStageEvidence,finish:ReturnType<typeof runFrozenExactStage>['finish'],limit=100)=>{
 const p={...policy,timeLimitPercent:limit},incidents=exactOpeningIncidents(stage)
 return reviewSportingClassification({finish,policy:p,incidents,expectedPolicySha256:carryoverDigest(p),
  expectedIncidentsSha256:carryoverDigest(incidents),exactEvidence:{stage,expectedSha256:carryoverDigest(stage)}})
}
const clearRun=runFrozenExactStage(clear,carryoverDigest(clear))
const wetRun=runFrozenExactStage(wet,carryoverDigest(wet))
for(const [evidence,run] of [[clear,clearRun],[wet,wetRun]] as const){
 const before=structuredClone(run.finish)
 const projected=project(evidence,run.finish)
 assert.deepEqual(run.finish,before)
 assert.equal(projected.rows.length,24)
 for(const row of projected.rows){
  assert.equal(row.energy.exactWorkload.evidenceSha256,carryoverDigest(evidence))
  const phys=run.finish.classification.find(r=>r.riderId===row.riderId)!
  assert.equal(row.physicalRank,phys.rank)
  assert.equal(row.physicalElapsedSeconds,phys.elapsedSeconds)
  const tick=run.finish.ticks.find(t=>t.crossings.some(c=>c.riderId===row.riderId))!
  const group=tick.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===row.riderId))!
  const energy=tick.energy.find(e=>e.riderId===row.riderId)!
  const old=tick.state.riders[row.riderId]
  const proposal=tick.movement.proposals.find(p=>p.groupId===group.groupId)!
  const cost=group.movement.slices.reduce((total,s)=>{
   const result=calculateRiderEnergyCost({currentEnergy:energy.previousEnergy,speedKmh:s.speedKmh,
    baseSpeedKmh:proposal.baseSpeedKmh,gradientPercent:proposal.gradientPercent,tickSeconds:1,
    stamina:old.attributes.stamina,resistance:old.attributes.resistance,recovery:old.attributes.recovery})
   return total+result.grossEnergyCost*result.efficiencyMultiplier*s.seconds*s.energyMultiplier*supply[row.riderId]
  },0)
  near(row.energy.partialTickEnergy,Math.max(0,energy.previousEnergy-cost))
  near(row.energy.partialTickEnergy,old.energy)
  near(row.energy.partialTickCost,Math.min(energy.previousEnergy,cost))
  assert.ok(group.movement.elapsedSeconds<30)
 }
}
console.log('PASS clear mountain and hot rain fractional energy and immutable classification')
const otl=project(wet,wetRun.finish,0).rows.find(r=>r.riderId===trailing)!
assert.equal(otl.status,'otl')
assert.equal(otl.energy.exactWorkload.incidentLoss,8)
assert.equal(otl.energy.exactWorkload.startEnergy,10)
assert.equal(otl.energy.exactWorkload.terminalEnergy,0)
near(otl.energy.exactWorkload.movementSpent,2)
assert.ok(wetRun.finish.ticks.some(t=>t.pickups.includes(first))&&wetRun.finish.ticks.some(t=>t.rejoins.includes(first)))
const terminalTick=wetRun.finish.ticks.find(t=>t.crossings.some(c=>c.riderId===trailing))!
assert.equal(terminalTick.state.groups.peloton_main.active,false)
const app=terminalTick.energy.find(a=>a.riderId===trailing)!
const duration=terminalTick.exactCourseWind!.groups.find(g=>g.riders.some(r=>r.riderId===trailing))!.movement.elapsedSeconds
const six=(x:number)=>Number(x.toFixed(6))
const protection=1-(((riders[12].attributes.resistance+riders[12].attributes.recovery)/2-50)/50)*.2
near(app.nextRuntimeFatigue!,six(app.previousRuntimeFatigue!+duration/3600*6*.378*protection))
console.log('PASS controlled repair and trailing finish, OTL, exact cap and fractional fatigue')
const stage2={...input,stageId:id(102),seed:'043bd6-stage-two'}
const mods=(stageId:string)=>riders.map(r=>({race_id:input.raceId,stage_id:stageId,rider_id:r.riderId,team_id:r.teamId,
 preparation_applied:true,equipment_selected:false,in_stage_energy_cost_multiplier:1,post_stage_fatigue_multiplier:1,
 equipment_fatigue_reduction_pct:0,post_stage_recovery_bonus_points:0,non_neutral_command_capability_bonus:0,
 equipment_engine_stage_bonus_pct:0,supply_stage_performance_pct:0,health_incident_risk_multiplier:1,
 mechanical_incident_risk_multiplier:1,mechanical_time_loss_multiplier:1,equipment_condition_factor:1,
}))
const scope=(r:typeof riders[number])=>({race_id:input.raceId,stage_id:input.stageId,rider_id:r.riderId,team_id:r.teamId})
const date='2000-01-03',nextDate='2000-01-04'
const source={provenance:P,completeSyntheticEvidence:true,raceId:input.raceId,stageId:input.stageId,runId:id(201),date,
 stageNumber:1,difficultyCategory:4,participants:riders.map(r=>({...scope(r),accepted:true,selected:true,selection_blocked:false})),
 riderRows:riders.map((r,i)=>({...scope(r),fatigue_before_stage:30,fatigue:30,start_stamina:i===12?10:99,
  morale:50,recovery:r.attributes.recovery,availability_status:'fit'})),
 modifierRows:mods(input.stageId),prior:null,expectedPriorSha256:null,recoveryReceipts:[],
}
const packet:Parameters<typeof reviewExactWorkloadTour>[0]={
 provenance:P,firstSource:source,
 initialResources:[{resourceType:'supply',resourceId:'fixture-gels',teamId:teams[0],quantity:20,
  stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null}],
 supplies:[{resourceId:'fixture-gels',teamId:teams[0],supplyKey:'energy_gels'}],
 stages:[
  {input,runId:id(201),date,difficultyCategory:4,weather:storm,repairs,policy,modifierRows:source.modifierRows,
   supplyRequests:[{resourceId:'fixture-gels',selectedQuantity:12}],recovery:[]},
  {input:stage2,runId:id(202),date:nextDate,difficultyCategory:4,weather:dry,repairs:[],policy,modifierRows:mods(stage2.stageId),
   supplyRequests:[{resourceId:'fixture-gels',selectedQuantity:12}],recovery:riders.map(r=>({riderId:r.riderId,travelDelta:2,
    activityLoad:0,consecutiveHeavyDays:0,activityBonus:1,doctorBonus:1,clubType:'main',residentialCampusActive:false}))},
 ],
}
const tour=()=>reviewExactWorkloadTour(packet,carryoverDigest(packet))
const result=tour()
assert.deepEqual(tour(),result)
const [one,two]=result.reports
assert.equal(one.carryover.receipt.resources[0].after.quantity,8)
assert.equal(two.carryover.receipt.resources[0].after.quantity,0)
assert.equal(two.carryover.receipt.priorDigest,one.carryover.sha256)
for(const w of one.workloads){
 const rider=one.carryover.receipt.riders.find((r:{riderId:string})=>r.riderId===w.riderId)!
 const preparation=one.supply.rows.find((r:{riderId:string})=>r.riderId===w.riderId)!
 near(w.postStageFatigueMultiplier,Math.min(1.35,1.378*preparation.postStageFatigueMultiplier))
 assert.equal(w.incidentEnergyLoss,0)
 assert.deepEqual(rider.effect,originalPostStageFatigueReview(w))
 near(rider.effect.adjustedFatigueGain,six(Math.max(0,rider.effect.grossFatigueGain*w.postStageFatigueMultiplier-w.postStageRecoveryBonusPoints)),1.1e-6)
 const night=two.recoveryReceipts.find((r:{riderId:string})=>r.riderId===w.riderId)!
 const recovered=reviewOfficialRaceNight(night)
 assert.equal(recovered.fatigue,Math.min(100,Math.max(0,rider.persistedFatigue-11)+2))
 const ready=two.readiness.rows.find((r:{riderId:string})=>r.riderId===w.riderId)!.condition
 assert.equal(ready.fatigueBeforeStage,recovered.fatigue)
 near(ready.startingEnergy,100-recovered.fatigue*.45)
}
assert.equal(result.accountingAllowed,false)
console.log('PASS original post-stage fatigue, dated recovery, Phase 9 stock and deterministic next-stage preparation')
const bad=(edit:(copy:any)=>void)=>{
 const copy=structuredClone(wetRun.finish);edit(copy)
 assert.throws(()=>project(wet,copy),/exact receipt|exact ticks/)
}
bad(f=>f.ticks.pop())
bad(f=>delete f.ticks)
bad(f=>f.ticks[0].energy.push(f.ticks[0].energy[0]))
bad(f=>delete f.ticks[0].energy[0].exactCourseWindWorkload)
bad(f=>f.ticks[0]=clearRun.finish.ticks[0])
bad(f=>f.ticks[0].exactCourseWind.groups[0].movement.slices[0].seconds+=1)
bad(f=>f.ticks[0].exactCourseWind.groups[0].movement.slices[0].energyMultiplier=1)
bad(f=>f.ticks[0].energy[0].nextEnergy=0)
bad(f=>f.ticks.find((t:any)=>t.crossings.length).crossings[0].finishTimeSeconds+=1)
bad(f=>f.ticks[0].state.raceId=id(777))
bad(f=>f.classification[0].riderId=id(777))
bad(f=>{f.accountingAllowed=true})
assert.throws(()=>project({...wet,provenance:'live' as typeof P},wetRun.finish),/frozen synthetic/)
assert.throws(()=>reviewSportingClassification({finish:wetRun.finish} as Parameters<typeof reviewSportingClassification>[0]),/exact course wind/)
const badPacket=structuredClone(packet)
Object.assign(badPacket,{official:true})
assert.throws(()=>reviewExactWorkloadTour(badPacket,carryoverDigest(badPacket)),/unsupported exact tour/)
const equipment=structuredClone(packet)
equipment.stages[0].modifierRows[0].equipment_selected=true
assert.throws(()=>reviewExactWorkloadTour(equipment,carryoverDigest(equipment)),/equipment selection is outside scope/)
const eliminated={...packet,stages:[{...packet.stages[0],policy:{...policy,timeLimitPercent:0}},packet.stages[1]] as const}
assert.throws(()=>reviewExactWorkloadTour(eliminated,carryoverDigest(eliminated)),/withdrawal carryover/)
assert.throws(()=>runFrozenExactStage(wet,'0'.repeat(64)),/frozen synthetic/)
console.log('PASS tampered, mixed and missing receipts, frozen identity, and authority guards')
console.log('PASS 4/4 exact post-stage workload checks; no hosted connection')
