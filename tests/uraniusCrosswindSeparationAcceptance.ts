import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {calculateDirectionalWindEffects} from '../src/race-engine/simulation/directionalWindEffects'
import {calculateRiderEnergyCost} from '../src/race-engine/simulation/energyCost'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {DynamicRaceWeather} from '../src/race-engine/simulation/dynamicRaceWeather'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {resolvePreparedPhysicalWeather} from '../scripts/uranius-prepared-physical-weather-review'
import {physicalFinishTick} from '../scripts/uranius-physical-incident-finish-review'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {DEFAULT_CROSSWIND_REVIEW_POLICY,reviewCrosswindSeparationStage,verifyCrosswindSeparationReceipt,type CrosswindStageEvidence} from '../scripts/uranius-crosswind-separation-review'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const uid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teamIds=[uid(1),uid(2)]
function fixture(distance=20,weakDelta=5,wind=30,windFrom=90,calmAt=Number.POSITIVE_INFINITY,courseTurn=distance,protectedLowReserve=false){
 const riders=Array.from({length:12},(_,i)=>({riderId:uid(100+i),teamId:teamIds[i<6?0:1],riderName:'Synthetic '+i,
  teamName:i<6?'Synthetic North':'Synthetic South',role:i%6===0?'captain' as const:'domestique' as const,
  ...(protectedLowReserve?{condition:{startingEnergy:100,fatigueBeforeStage:0,morale:50,availabilityStatus:'available'}}:{}),
  attributes:{flat:protectedLowReserve?(i<6?55:92):80,climbing:70,sprint:70,acceleration:70,
   stamina:protectedLowReserve?(i<6?55:92):(i<6?80-weakDelta:80),
   resistance:protectedLowReserve?(i<6?100:0):75,recovery:protectedLowReserve?(i<6?100:0):75,
   teamwork:75,timeTrial:70,raceIq:70}}))
 const input:StageInput={raceId:uid(10),stageId:uid(11),stageName:'043BF synthetic crosswind',stageFormat:'road_race',distanceKm:distance,
  seed:'043BF-fixed-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:36,maximumSpeedKmh:60},
  teams:teamIds.map((teamId,i)=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:members[0].teamName,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}}),
  riders,profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:distance,elevationMetres:100}],orders:[]}
 const bounds=[0,courseTurn,distance],bearings=[0,90]
 const opening:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
  averageTemperatureC:20,minimumTemperatureC:20,maximumTemperatureC:20,windSpeedKmh:wind,precipitationMm:0,hostCity:null,countryCode:null,
  directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:windFrom},
  courseBearingSegments:courseTurn>=distance?[{fromKm:0,toKm:distance,courseBearingDegrees:0}]:
   bounds.slice(0,-1).map((fromKm,i)=>({fromKm,toKm:bounds[i+1],courseBearingDegrees:bearings[i]}))}
 const openingInterval={id:'crosswind',fromSecond:0,condition:'clear',windSpeedKmh:wind,windFromDegrees:windFrom,averageTemperatureC:20,precipitationMm:0}
 const intervals=[openingInterval,...(Number.isFinite(calmAt)?[{...openingInterval,id:'weakened',fromSecond:calmAt,windSpeedKmh:0,windFromDegrees:0}]:[])]
 const policy={...DEFAULT_CROSSWIND_REVIEW_POLICY}
 const supply=Object.fromEntries(riders.map((r,i)=>[r.riderId,i<6?.9:1]))
 const evidence:CrosswindStageEvidence={provenance:'synthetic_review_fixture',input,openingWeather:opening,intervals,supply,policy}
 return {evidence,policy}
}
const run=(e:CrosswindStageEvidence)=>reviewCrosswindSeparationStage(e,carryoverDigest(e))
const noSplit=(e:CrosswindStageEvidence)=>assert.equal(run(e).events.filter(x=>x.kind==='crosswind_separation').length,0)

// 1. Independent bearing arithmetic, longitudinal controls, equality and intermittent exposure.
const calm=fixture(3,5,0,90,undefined,3)
const head=fixture(3,5,40,0,undefined,3)
const tail=fixture(3,5,40,180,undefined,3)
for(const evidence of [calm.evidence,head.evidence,tail.evidence])noSplit(evidence)
const noPositiveDeficit=fixture(2,40,30,90,undefined,2)
noPositiveDeficit.evidence.input={...noPositiveDeficit.evidence.input,settings:{...noPositiveDeficit.evidence.input.settings,minimumSpeedKmh:40,maximumSpeedKmh:40}}
noPositiveDeficit.policy.minimumCapabilityGap=1;noPositiveDeficit.policy.minimumPaceDeficitKmh=0
noPositiveDeficit.evidence.policy=noPositiveDeficit.policy
noSplit(noPositiveDeficit.evidence)
assert.equal(calculateDirectionalWindEffects(calm.evidence.openingWeather).crosswindKmh,0)
assert.equal(calculateDirectionalWindEffects(head.evidence.openingWeather).crosswindKmh,0)
assert.equal(calculateDirectionalWindEffects(tail.evidence.openingWeather).crosswindKmh,0)
const turn=fixture(8,5,40,0,undefined,4)
assert.equal(calculateDirectionalWindEffects({...turn.evidence.openingWeather,directionalWind:{...turn.evidence.openingWeather.directionalWind!,courseBearingDegrees:90}}).crosswindKmh,40)
const below=fixture(3,5,24.999,90,undefined,3)
noSplit(below.evidence)
const exact=fixture(3,40,25,90,undefined,3)
exact.policy.requiredExposureSeconds=60
exact.policy.minimumCapabilityGap=1
exact.policy.minimumPaceDeficitKmh=0
exact.evidence.policy=exact.policy
const exactResult=run(exact.evidence)
assert.ok(exactResult.events.some(x=>x.kind==='crosswind_separation'),'threshold equality must be eligible')
const intermittent=fixture(8,40,30,90,60,8)
intermittent.policy.minimumCapabilityGap=1;intermittent.policy.minimumPaceDeficitKmh=0
intermittent.evidence.policy=intermittent.policy
intermittent.evidence.intervals=[intermittent.evidence.intervals[0],intermittent.evidence.intervals[1],
 {...intermittent.evidence.intervals[0],id:'crosswind-return',fromSecond:120}]
const intermittentRace=run(intermittent.evidence)
const intermittentSplit=intermittentRace.events.find(x=>x.kind==='crosswind_separation')
assert.ok(intermittentSplit&&intermittentSplit.raceSecond>=180,'subthreshold interval must decay exposure before sustained accumulation')
const harder=fixture(3,5,30,90,undefined,3)
harder.policy.minimumLateralWindKmh=31;harder.evidence.policy=harder.policy
noSplit(harder.evidence)
console.log('PASS crosswind arithmetic, longitudinal controls, turns, threshold equality, intermittent recovery and policy sensitivity')

// 2. Actual full-stage runner: common-position split, physical subsequent gaps, conservation and exact workload.
const full=fixture(20,40,30,90,150,20)
full.policy.requiredExposureSeconds=90;full.policy.minimumCapabilityGap=1;full.policy.minimumPaceDeficitKmh=0;full.evidence.policy=full.policy
full.evidence.intervals=[full.evidence.intervals[0],full.evidence.intervals[1],{...full.evidence.intervals[0],id:'crosswind-return',fromSecond:270}]
full.evidence.input={...full.evidence.input,riders:full.evidence.input.riders.map((r,i)=>({...r,attributes:{...r.attributes,stamina:i<4?40:i<8?60:80}}))}
const race=run(full.evidence)
assert.equal(carryoverDigest(race),'3cce4cc619632ee0e942bfe43f0c3fd6be9ee644d4dd793ee53f892c649c0081',
 'the canonical disabled-echelon 043BF receipt hash must match accepted origin/main')
assert.ok(race.events.filter(event=>event.kind==='crosswind_separation').every(event=>event.crosswindSlices.every(slice=>!('groupId'in slice))),
 'legacy 043BF exposure slices retain their accepted shape without echelon groupId')
const splits=race.events.filter(x=>x.kind==='crosswind_separation')
assert.ok(splits.length>=8,'two vulnerable cohorts should split in independent cooldown windows')
const splitTimes=[...new Set(splits.map(s=>s.raceSecond))].sort((a,b)=>a-b)
assert.ok(splitTimes.length>=2&&splitTimes[1]-splitTimes[0]>=full.policy.splitCooldownSeconds,'repeat exposure respects parent-group cooldown')
const split=splits[0]
const splitCohort=splits.filter(s=>s.raceSecond===split.raceSecond&&s.newGroupId===split.newGroupId)
assert.ok(splitCohort.length>=1)
assert.deepEqual(split.membershipAfter[split.parentGroupId]!.concat(split.membershipAfter[split.newGroupId]!).sort(),split.membershipBefore)
const splitTick=race.ticks.find(t=>t.state.raceSecond===split.raceSecond)!
assert.equal(splitTick.state.groups[split.parentGroupId].distanceKm,split.distanceKm)
assert.equal(splitTick.state.groups[split.newGroupId].distanceKm,split.distanceKm)
const later=race.ticks.find(t=>t.state.raceSecond>split.raceSecond&&t.state.groups[split.newGroupId]?.active)
assert.ok(later&&later.state.groups[split.parentGroupId].distanceKm>later.state.groups[split.newGroupId].distanceKm,
 'post-separation gap must grow through calculated group movement')
for(const t of race.ticks){
 const membership=Object.values(t.state.groups).filter(g=>g.active).flatMap(g=>g.riderIds)
 assert.equal(new Set(membership).size,membership.length)
 for(const id of membership)assert.equal(t.state.riders[id].currentGroupId,Object.values(t.state.groups).find(g=>g.active&&g.riderIds.includes(id))!.groupId)
 for(const g of t.exactCourseWind!.groups){
  const proposal=t.movement.proposals.find(p=>p.groupId===g.groupId)!
  for(const rider of g.riders){
   const app=t.energy.find(a=>a.riderId===rider.riderId)!,row=t.state.riders[rider.riderId]
   const computed=g.movement.slices.reduce((sum,s)=>{
    const unit=calculateRiderEnergyCost({currentEnergy:app.previousEnergy,baseSpeedKmh:proposal.baseSpeedKmh,speedKmh:s.speedKmh,
     gradientPercent:proposal.gradientPercent,tickSeconds:1,stamina:row.attributes.stamina,resistance:row.attributes.resistance,recovery:row.attributes.recovery})
    return sum+unit.grossEnergyCost*unit.efficiencyMultiplier*s.seconds*s.energyMultiplier*full.evidence.supply[rider.riderId]
   },0)
   assert.ok(Math.abs(computed-rider.uncappedCost)<1e-7,'crosswind must not duplicate or omit canonical slice energy')
   assert.ok(Math.abs(Math.max(0,app.previousEnergy-computed)-app.nextEnergy)<1e-7)
  }
 }
}
assert.equal(race.classification.length,12)
assert.equal(new Set(race.classification.map(r=>r.riderId)).size,12)
console.log('PASS complete physical separation, tick-end common position, subsequent gap, rider conservation and independent energy')

// 3. Weakening wind enters the existing physical chase rule; contact can merge only before the line.
const chase=fixture(400,40,30,90,120,400,true)
chase.evidence.input={...chase.evidence.input,profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:10,elevationMetres:100},{kilometre:30,elevationMetres:1100},{kilometre:400,elevationMetres:1100}],riders:chase.evidence.input.riders.map((r,i)=>({...r,attributes:{...r.attributes,climbing:i<6?100:20}}))}
chase.policy.minimumCapabilityGap=1;chase.policy.minimumPaceDeficitKmh=0;chase.policy.requiredExposureSeconds=90
chase.evidence.policy=chase.policy
const chaseRace=run(chase.evidence)
const chases=chaseRace.events.filter(x=>x.kind==='crosswind_physical_rejoin')
assert.ok(chaseRace.events.some(x=>x.kind==='crosswind_separation'))
assert.ok(chaseRace.ticks.some(t=>t.movement.proposals.some(p=>p.groupType==='chase'&&(p.chaseEffortResult?.chaseBonusPercent??0)>0)),
 'weakened wind should activate the existing energy-limited physical chase rule')
assert.equal(chases.length,1,'the full synthetic race should naturally rejoin once after the wind weakens')
const rejoin=chases[0] as Extract<typeof chaseRace.events[number],{kind:'crosswind_physical_rejoin'}>
const contactTickIndex=chaseRace.ticks.findIndex(t=>t.exactCourseWind?.groups.some(g=>g.groupId===rejoin.sourceGroupId&&
 g.contactTargetId===rejoin.targetGroupId&&g.movement.contact!==null))
assert.ok(contactTickIndex>0,'rejoin must be witnessed inside a simulated tick')
const pursuitContactTick=chaseRace.ticks[contactTickIndex],priorState=chaseRace.ticks[contactTickIndex-1].state
const pursuitContactWitness=pursuitContactTick.exactCourseWind!.groups.find(g=>g.groupId===rejoin.sourceGroupId)!.movement.contact!
const sourceBefore=priorState.groups[rejoin.sourceGroupId],targetBefore=priorState.groups[rejoin.targetGroupId]
assert.ok(sourceBefore.active&&targetBefore.active)
assert.equal(sourceBefore.riderIds.length,6);assert.equal(targetBefore.riderIds.length,6)
assert.ok(Math.abs(rejoin.raceSecond-(priorState.raceSecond+pursuitContactWitness.seconds))<1e-8,'event time must equal physical contact time')
assert.ok(Math.abs(rejoin.contactSecond-pursuitContactWitness.seconds)<1e-8)
assert.ok(Math.abs(rejoin.contactDistanceKm-pursuitContactWitness.distanceKm)<1e-8)
assert.ok(rejoin.contactDistanceKm<chase.evidence.input.distanceKm)
assert.equal(pursuitContactTick.state.groups[rejoin.sourceGroupId].active,false)
assert.deepEqual(pursuitContactTick.state.groups[rejoin.sourceGroupId].riderIds,[])
assert.equal(pursuitContactTick.state.groups[rejoin.targetGroupId].riderIds.length,12)
assert.deepEqual(pursuitContactTick.state.groups[rejoin.targetGroupId].riderIds.slice().sort(),[...sourceBefore.riderIds,...targetBefore.riderIds].sort())
const contactEnergy=pursuitContactTick.energy.reduce((sum,a)=>sum+a.energyCost,0)
const beforeEnergy=Object.values(priorState.riders).reduce((sum,r)=>sum+r.energy,0)
const afterEnergy=Object.values(pursuitContactTick.state.riders).reduce((sum,r)=>sum+r.energy,0)
assert.ok(Math.abs(beforeEnergy-afterEnergy-contactEnergy)<1e-7,'contact tick energy equals canonical once-only rider debits')
assert.ok(chaseRace.ticks.some(t=>Object.values(t.state.riders).some(r=>r.energy<=20)),'fixture should exercise a low-reserve rider')
assert.equal(chaseRace.classification.length,12)
assert.ok(chaseRace.classification.every(r=>Number.isFinite(r.elapsedSeconds)))
assert.equal(new Set(chaseRace.classification.map(r=>r.elapsedSeconds)).size,1,'all riders finish together after the physical rejoin')
assert.equal(chaseRace.ticks.at(-1)!.state.groups[rejoin.targetGroupId].riderIds.length,12)
console.log(`PASS natural full-race rejoin at ${rejoin.raceSecond.toFixed(3)}s / ${rejoin.contactDistanceKm.toFixed(6)}km; 12 riders merged; contact-tick energy debit ${contactEnergy.toFixed(6)}`)
const contact=fixture(20,5,0,0,120,20),baseState=createInitialState(contact.evidence.input)
const weather=contact.evidence.openingWeather
const prepared=resolvePreparedPhysicalWeather(contact.evidence.input,{weatherCondition:'clear',precipitationMm:0,
 weatherMultiplier:Math.max(...weather.courseBearingSegments!.map(s=>calculateWeatherPerformanceEffects(weather,s.fromKm).incidentProbabilityMultiplier))},weather)
const timeline=new DynamicRaceWeather(weather,contact.evidence.input.distanceKm,contact.evidence.intervals)
const targetRiders=contact.evidence.input.riders.slice(0,6).map(r=>r.riderId),chaseRiders=contact.evidence.input.riders.slice(6).map(r=>r.riderId)
const targetGroup={...baseState.groups.peloton_main,riderIds:targetRiders,distanceKm:.2}
const chaseGroup={...baseState.groups.peloton_main,groupId:'crosswind_drop_fixture',groupType:'chase' as const,riderIds:chaseRiders,distanceKm:.1999}
const contactRiders={...baseState.riders}
for(const id of targetRiders)contactRiders[id]={...contactRiders[id],currentGroupId:'peloton_main',distanceKm:.2}
for(const id of chaseRiders)contactRiders[id]={...contactRiders[id],currentGroupId:chaseGroup.groupId,distanceKm:.1999}
const contactState={...baseState,raceSecond:120,input:{...baseState.input,weather},weatherPerformanceEffectsEnabled:true,
 groups:{peloton_main:targetGroup,[chaseGroup.groupId]:chaseGroup},riders:contactRiders,
 livePursuits:Object.fromEntries(chaseRiders.map(id=>[id,'peloton_main']))}
const contactTick=physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',timeline,
 {[chaseGroup.groupId]:'peloton_main'})
const contactWitness=contactTick.exactCourseWind!.groups.find(g=>g.groupId===chaseGroup.groupId)!.movement.contact
assert.ok(contactWitness&&contactWitness.seconds>0&&contactWitness.seconds<30&&contactWitness.distanceKm<20)
assert.equal(contactTick.state.groups[chaseGroup.groupId].active,false)
assert.equal(contactTick.state.groups.peloton_main.riderIds.length,12)
const completeShelterSchedule=Object.fromEntries([...targetRiders,...chaseRiders].map(id=>[id,{'weakened#0':.96}]))
const scheduledContact=physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',timeline,
 {[chaseGroup.groupId]:'peloton_main'},[chaseGroup.groupId],completeShelterSchedule)
assert.equal(scheduledContact.state.groups.peloton_main.riderIds.length,12,'complete shelter schedules preserve the natural physical contact')
const missingRiderSchedule=Object.fromEntries(targetRiders.map(id=>[id,{'weakened#0':.96}]))
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',timeline,
 {[chaseGroup.groupId]:'peloton_main'},[chaseGroup.groupId],missingRiderSchedule),/complete exact-slice schedules/)
const missingSliceSchedule=Object.fromEntries([...targetRiders,...chaseRiders].map(id=>[id,{}]))
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',timeline,
 {[chaseGroup.groupId]:'peloton_main'},[chaseGroup.groupId],missingSliceSchedule),/complete exact-slice schedules/)
const mixedSliceSchedule=Object.fromEntries([...targetRiders,...chaseRiders].map(id=>[id,{'crosswind#0':.96,'weakened#0':.96}]))
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',timeline,
 {[chaseGroup.groupId]:'peloton_main'},[chaseGroup.groupId],mixedSliceSchedule),/complete exact-slice schedules/)
const finishedTargetState={...contactState,groups:{...contactState.groups,
 peloton_main:{...targetGroup,distanceKm:20,createdAtKm:20},[chaseGroup.groupId]:{...chaseGroup,distanceKm:19.999}}}
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared),/untracked group/)
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',timeline,{}),/nonempty targets and explicit matched exact-weather opt-in/)
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,false,undefined,
 {[chaseGroup.groupId]:'peloton_main'}),/nonempty targets and explicit matched exact-weather opt-in/)
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',undefined,
 {[chaseGroup.groupId]:'peloton_main'}),/nonempty targets and explicit matched exact-weather opt-in/)
assert.throws(()=>physicalFinishTick(finishedTargetState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,
 'mountain-weather',timeline,{[chaseGroup.groupId]:'peloton_main'}),/invalid bounded physical contact targets/)
const invalidEchelonSchedule=Object.fromEntries(chaseRiders.map(id=>[id,{'unknown-snapshot#0':.96}]))
assert.throws(()=>physicalFinishTick(contactState,[],'peloton_main',contact.evidence.supply,undefined,true,prepared,'mountain-weather',timeline,
 {[chaseGroup.groupId]:'peloton_main'},[chaseGroup.groupId],invalidEchelonSchedule),/complete exact-slice schedules/)
console.log('PASS weakened-wind pursuit, terrain-enabled natural contact, membership, energy and complete classification')

// 4. Deterministic evidence replay, tamper refusal, topology bounds and downstream authority.
assert.equal(verifyCrosswindSeparationReceipt(chase.evidence,carryoverDigest(chase.evidence),chaseRace),true)
assert.deepEqual(run(chase.evidence),chaseRace)
assert.throws(()=>verifyCrosswindSeparationReceipt(chase.evidence,carryoverDigest(chase.evidence),{...chaseRace,events:[]}),/receipt differs/)
const invalid={...chase.evidence,policy:{...chase.policy,maximumActiveGroups:33}}
assert.throws(()=>run(invalid),/invalid bounded crosswind/)
assert.equal(chaseRace.official,false);assert.equal(chaseRace.hostedWriteAllowed,false);assert.equal(chaseRace.accountingAllowed,false)
const sportingPolicy={provenance:'synthetic_review_fixture' as const,groupGapSeconds:1,timeLimitPercent:100,sprintZoneKm:0,flatFinish:false}
assert.throws(()=>reviewSportingClassification({finish:chaseRace as never,policy:sportingPolicy,incidents:[],
 expectedPolicySha256:carryoverDigest(sportingPolicy),expectedIncidentsSha256:carryoverDigest([])}),/dynamic weather sporting and accounting/)
const reversed={...chase.evidence,input:{...chase.evidence.input,riders:chase.evidence.input.riders.slice().reverse()}}
assert.deepEqual(run(reversed).classification,chaseRace.classification,'input order must not change the physical result')
console.log('PASS deterministic full receipt, input-order stability, tamper refusal, topology bounds and authority guards')
console.log('PASS 4/4 crosswind physical separation acceptance groups; offline synthetic only')
