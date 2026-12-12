import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import { createCanonicalHashedValue, serializedJsonUtf8ByteLength } from '../src/race-engine/simulation/canonicalSerialization'
import {readCanonicalSerializationDiagnostics,resetCanonicalSerializationDiagnostics} from '../src/race-engine/simulation/canonicalSerialization'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import type {RiderState} from '../src/race-engine/domain/RiderState'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,COMBINED_SURFACE_POLICY,
 auditCombinedFullScaleReceipt,createCombinedFullScalePhysicsSession,restoreCombinedFullScalePhysicsSession,runCombinedFullScalePhysicalStage,
 type CombinedFullScaleEvidence} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {BK6_DEFAULT_EFFORT_MODEL,type BK6TacticalCommandSubmission} from '../src/race-engine/simulation/bk6TacticalCommandContract'
import {runBK6DisjointContactComponentForAcceptance,runBK6SequentialContactComponentForAcceptance,
 auditBK6SequentialContactComponentForAcceptance,auditBK6DisjointContactComponentForAcceptance,
 runBK6CanonicalContactRaceForAcceptance,auditBK6CanonicalContactRaceForAcceptance} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {readCombinedPhysicalDiagnostics,resetCombinedPhysicalDiagnostics} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {calculateStageProfileCategory} from '../src/race-engine/simulation/stageProfileCategory'
import {calculateGroupTerrainPace} from '../src/race-engine/simulation/groupTerrainPace'
import {cobbledSuitabilityScore,cobbledSurfaceEffects} from '../src/race-engine/simulation/cobbledTerrainPhysics'
import {calculateCombinedSurfaceSpeedKmh} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'

const args=process.argv.slice(2)
assert.ok(args.includes('--offline-only')&&args.every(x=>['--offline-only','--full-scale-admission','--full-distance-100',
 '--full-distance-100-sequential','--paired-full-distance-100','--full-distance-150','--full-distance-150-mountain','--full-distance-200','--profile-10km',
 '--bl3-session-performance-100'].includes(x)))
assert.ok(!args.includes('--bl3-session-performance-100')||args.includes('--full-distance-100'),
 '--bl3-session-performance-100 requires the existing 100-rider/100-km fixture')
assert.ok(!args.includes('--full-distance-100-sequential')||args.includes('--full-distance-100'),
 '--full-distance-100-sequential is a dedicated selector for the existing 100 rider / 100 km fixture')
const uid=(n:number)=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
const rssSamplerState=new Int32Array(new SharedArrayBuffer(8))
const rssSampler=new Worker('const {workerData}=require("node:worker_threads");const state=new Int32Array(workerData);const sample=()=>{const value=Math.ceil(process.memoryUsage().rss/1048576);let old=Atomics.load(state,0);while(value>old){const seen=Atomics.compareExchange(state,0,old,value);if(seen===old)break;old=seen}Atomics.add(state,1,1)};sample();setInterval(sample,100)',
 {eval:true,workerData:rssSamplerState.buffer})
const rider:StageInput['riders'][number]={riderId:uid(1),teamId:uid(2),riderName:'Synthetic singleton',teamName:'Synthetic team',role:'domestique',
 condition:{startingEnergy:75,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit'},attributes:{flat:70,sprint:65,climbing:70,stamina:70,
 resistance:70,recovery:70,acceleration:70,teamwork:70,timeTrial:70,raceIq:70}}
const stage:StageInput={raceId:uid(3),stageId:uid(4),stageName:'BK6 singleton neutral control',stageFormat:'road_race',distanceKm:1,
 seed:'bk6-singleton-fixed-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:[{teamId:rider.teamId,teamName:rider.teamName,captainRiderId:rider.riderId,riderIds:[rider.riderId]}],riders:[rider],orders:[],
 profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:1,elevationMetres:100}]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:1,courseBearingDegrees:0}]}
const evidence:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,
 physicalMode:'bk3',topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,openingWeather,
 weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:1,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],descendingCapabilities:[{riderId:rider.riderId,score:70}],
 supply:{[rider.riderId]:1},policy:COMBINED_CROSSWIND_ECHELON_POLICY,
 crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:1,widthMeters:6}],policy:DEFAULT_ECHELON_REVIEW_POLICY}}
function expandedLegacyEchelonTimeline(ticks:readonly any[]){
 const history=new Map<string,{ordinal:number;members:string;eligible:string}>()
 return ticks.map(tick=>{
  const formations=tick.groups.flatMap((group:any)=>group.slices.map((slice:any,index:number)=>({raceSecond:slice.weather.fromSecond,groupId:group.groupId,
   fromKm:slice.fromKm,toKm:slice.toKm,roadWidthMeters:slice.echelonFormation?.roadWidthMeters??null,
   rotationOrdinal:slice.echelonFormation?.rotationOrdinal??null,formation:slice.echelonFormation??null,
   slotWitnesses:slice.echelonFormation?.positions??[],sliceIndex:index})))
  const rotations:any[]=[]
  for(const group of tick.groups)for(const slice of group.slices){
   const f=slice.echelonFormation;if(!f)continue
   const members=group.riderIds.slice().sort().join(','),eligible=f.eligibleRiderIds.slice().sort().join(','),prev=history.get(group.groupId)
   const membership=!!prev&&prev.members!==members,eligibility=!!prev&&prev.eligible!==eligible,scheduled=!!prev&&prev.ordinal!==f.rotationOrdinal
   const reason=!prev?'initial':membership?'group_topology':eligibility?'eligibility_change':scheduled?'scheduled':undefined
   if(reason)rotations.push({groupId:group.groupId,raceSecond:slice.weather.fromSecond,rotationOrdinal:f.rotationOrdinal,frontRiderId:f.frontRiderId,
    eligibleRiderIds:f.eligibleRiderIds,rotationPoolRiderIds:f.rotationPoolRiderIds,membership:group.riderIds.slice().sort(),reason})
   history.set(group.groupId,{ordinal:f.rotationOrdinal,members,eligible})
  }
  return {raceSecond:tick.raceSecond,formations,rotations,
   pursuitStates:tick.groups.map((group:any)=>({groupId:group.groupId,fromSecond:group.fromSecond,fromKm:group.fromKm,
    targetGroupId:group.pursuitTargetGroupId,eligibility:group.pursuitEligibility??null,
    crosswindCooldownUntilSecond:group.crosswindCooldownUntilSecond??null,
    crosswindExposureAfterByRider:group.crosswindExposureAfterByRider??null})),
   splitReasons:tick.separations.map((event:any)=>({sourceGroupId:event.sourceGroupId,trigger:event.trigger??'cobble',atSecond:event.raceSecond,
    atKm:event.kilometre,riderIds:event.riderIds,exposureByRider:event.crosswindExposureByRider??{},overlapResolution:event.overlapResolution??null}))}
 })
}
function workloadExpansionByteMetrics(receipt:any){
 let compactBytes=0,expandedBytes=0,recordCount=0
 const movementBytes=new WeakMap<object,number>(),extraKeys=',"grossCost":,"efficiencyMultiplier":,"uncappedCost":'
 for(const tick of receipt.ticks)for(const group of tick.groups)for(const work of group.riders){
  const rows=work.workloadSlices
  compactBytes+=serializedJsonUtf8ByteLength(rows)
  expandedBytes+=2+Math.max(0,rows.length-1)
  for(let index=0;index<rows.length;index++){
   const row=rows[index],movement=group.slices[index]
   assert.ok(movement&&row.sliceRef,'compact workload record must reference a canonical movement slice')
   let movementSize=movementBytes.get(movement)
   if(movementSize===undefined){
    assert.ok(!Object.hasOwn(movement,'grossCost')&&!Object.hasOwn(movement,'efficiencyMultiplier')&&!Object.hasOwn(movement,'uncappedCost'),
     'movement evidence cannot collide with expanded workload fields')
    movementSize=serializedJsonUtf8ByteLength(movement);movementBytes.set(movement,movementSize)
   }
   const gross=JSON.stringify(row.grossCost),efficiency=JSON.stringify(row.efficiencyMultiplier),uncapped=JSON.stringify(row.uncappedCost)
   assert.ok(gross&&efficiency&&uncapped,'workload values must be finite JSON numbers')
   expandedBytes+=movementSize-1+extraKeys.length+gross.length+efficiency.length+uncapped.length+1
   recordCount++
  }
 }
 return {compactBytes,expandedBytes,recordCount}
}
const receipt=runCombinedFullScalePhysicalStage(evidence)
assert.equal(receipt.classification.length,1)
assert.equal(receipt.ticks.every(t=>t.groups.length>0),true)
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true)
assert.throws(()=>runCombinedFullScalePhysicalStage({...evidence,mode:'043BK3_combined_crosswind_echelon_v1'} as any),/043BK.6/)
assert.throws(()=>runCombinedFullScalePhysicalStage({...evidence,topologyPolicy:{...COMBINED_FULL_SCALE_POLICY,maximumActiveGroups:3}} as any),/043BK.6/)
console.log('PASS 1/4 explicit BK6 opt-in, singleton no-drafting race, independent audit and legacy-mode isolation')
function rosterEvidence(count:number):CombinedFullScaleEvidence{
 const teamIds=count===1?[uid(2)]:[uid(20),uid(21)]
 const riders:StageInput['riders']=Array.from({length:count},(_,i)=>({riderId:uid(100+i),teamId:teamIds[count===1?0:i%2],
  riderName:`BK6 synthetic rider ${i+1}`,teamName:`BK6 team ${count===1?1:(i%2)+1}`,role:'domestique',
  condition:{startingEnergy:75,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
  attributes:{flat:70,sprint:65,climbing:70,stamina:70,resistance:70,recovery:70,acceleration:70,teamwork:70,timeTrial:70,raceIq:70}}))
 const teams=teamIds.map((teamId,index)=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:`BK6 team ${index+1}`,
  captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}})
 const stage:StageInput={...evidence.stage,raceId:uid(300),stageId:uid(301),teams,riders}
 return {...evidence,stage,descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:70})),
  supply:Object.fromEntries(riders.map(r=>[r.riderId,1])),wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],
  materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:1,cornerRadiusMeters:null}],
  openingWeather:{...openingWeather,courseBearingSegments:[{fromKm:0,toKm:1,courseBearingDegrees:0}]},
  echelon:{...evidence.echelon,roadWidthSegments:[{fromKm:0,toKm:1,widthMeters:6}]}}
}
const admissionSizes=args.includes('--full-scale-admission')?[100,150,200]:[2,8,23,24]
for(const count of admissionSizes){
 const input=rosterEvidence(count),start=performance.now(),result=runCombinedFullScalePhysicalStage(input),elapsed=performance.now()-start
 assert.equal(result.classification.length,count);assert.equal(auditCombinedFullScaleReceipt(input,result),true)
 console.log(`INFO BK6 roster admission: riders=${count}, ticks=${result.ticks.length}, runtime=${elapsed.toFixed(1)}ms`)
}
assert.throws(()=>runCombinedFullScalePhysicalStage({...rosterEvidence(2),stage:{...rosterEvidence(2).stage,riders:[],teams:[]}} as any),/1\.\.200 rider/)
assert.throws(()=>runCombinedFullScalePhysicalStage(rosterEvidence(201)),/1\.\.200 rider/)
console.log(`PASS 2/4 explicit roster admission with deterministic audit (${admissionSizes.join(',')} riders)${args.includes('--full-scale-admission')?' full-size mode':''}`)

const topologyRiders:StageInput['riders']=Array.from({length:24},(_,i)=>({
 riderId:uid(400+i),teamId:uid(i<12?410:411),riderName:`BK6 topology rider ${i+1}`,
 teamName:`BK6 topology team ${i<12?1:2}`,role:'domestique',
 condition:{startingEnergy:i<4?95:42,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
 attributes:{flat:i<4?35:i<8?61:82,sprint:i<4?32:i<8?61:78,climbing:i<4?35:i<8?95:38,
  stamina:i<4?50:i<8?61:74,resistance:i<4?50:i<8?61:75,recovery:i<4?75:i<8?61:72,
  acceleration:65,teamwork:70,timeTrial:68,raceIq:i<4?35:i<8?61:82}}))
const topologyTeams=[uid(410),uid(411)].map((teamId,index)=>{
 const members=topologyRiders.filter(r=>r.teamId===teamId)
 return {teamId,teamName:`BK6 topology team ${index+1}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}
})
const topologyStage:StageInput={...stage,raceId:uid(420),stageId:uid(421),stageName:'BK6 natural split and contact',distanceKm:6,
 settings:{...stage.settings,tickSeconds:30},teams:topologyTeams,riders:topologyRiders,
 profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},
  {kilometre:1.89,elevationMetres:893},{kilometre:3,elevationMetres:980},{kilometre:6,elevationMetres:980}]}
const topologyWeather:StageWeatherInput={...openingWeather,windSpeedKmh:8,
 courseBearingSegments:[{fromKm:0,toKm:6,courseBearingDegrees:0}]}
const topologyEvidence:CombinedFullScaleEvidence={...rosterEvidence(24),stage:topologyStage,openingWeather:topologyWeather,
 physicalMode:'bk3',weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:8,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'rain',fromSecond:180,condition:'rain',windSpeedKmh:18,windFromDegrees:90,averageTemperatureC:12,precipitationMm:5}],
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1,toKm:5.8,surface:'severe_cobble'},{fromKm:5.8,toKm:6,surface:'asphalt'}],
 roadGeometry:[{fromKm:0,toKm:1.6,cornerRadiusMeters:null},{fromKm:1.6,toKm:6,cornerRadiusMeters:10}],
 wetnessIntervals:[{id:'wet-start',fromSecond:0,surface:'wet'},{id:'saturated',fromSecond:190,surface:'saturated'},
  {id:'drying',fromSecond:250,surface:'dry'}],descendingCapabilities:topologyRiders.map(r=>({riderId:r.riderId,score:95})),
 supply:Object.fromEntries(topologyRiders.map(r=>[r.riderId,1])),
 echelon:{...evidence.echelon,roadWidthSegments:[{fromKm:0,toKm:1.6,widthMeters:6},{fromKm:1.6,toKm:6,widthMeters:8}]}}
// Controlled opening-state component: four physically separated groups form
// two independent pursuits. Movement and contact are calculated by BK6's
// production movement integrator and piecewise intersection solver. This is
// not the complete naturally formed race acceptance fixture.
const componentBase=rosterEvidence(8),componentRiders=componentBase.stage.riders.map((r,i)=>{
 const fast=i<2||i>=4&&i<6,skill=fast?96:24
 return {...r,attributes:{flat:skill,sprint:skill,climbing:70,stamina:80,resistance:80,recovery:80,acceleration:skill,
  teamwork:70,timeTrial:skill,raceIq:70}}
})
const componentStage:StageInput={...componentBase.stage,distanceKm:6,riders:componentRiders,
 profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:6,elevationMetres:100}]}
const componentEvidence:CombinedFullScaleEvidence={...componentBase,stage:componentStage,
 openingWeather:{...openingWeather,courseBearingSegments:[{fromKm:0,toKm:6,courseBearingDegrees:0}]},
 weatherIntervals:[{id:'component-steady',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:6,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:6,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'component-dry',fromSecond:0,surface:'dry'}],descendingCapabilities:componentRiders.map(r=>({riderId:r.riderId,score:80})),
 supply:Object.fromEntries(componentRiders.map(r=>[r.riderId,1])),
 echelon:{...componentBase.echelon,roadWidthSegments:[{fromKm:0,toKm:6,widthMeters:8}]}}
const openingGroups=[
 {groupId:'component-a-chaser',riderIds:[uid(100),uid(101)],positionKm:.99,targetGroupId:'component-a-target'},
 {groupId:'component-a-target',riderIds:[uid(102),uid(103)],positionKm:1,targetGroupId:null},
 {groupId:'component-b-chaser',riderIds:[uid(104),uid(105)],positionKm:3.98,targetGroupId:'component-b-target'},
 {groupId:'component-b-target',riderIds:[uid(106),uid(107)],positionKm:4,targetGroupId:null},
] as const
const component=runBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,0,30)
assert.equal(component.contacts.length,2,'controlled component must calculate two independent physical contacts in one tick')
assert.ok(component.contacts[0].atSecond<component.contacts[1].atSecond,'contact events must use chronological ordering')
assert.ok(Math.abs(component.contacts[0].atSecond-3.7037037037)<1e-8&&Math.abs(component.contacts[0].atKm-1.0268930041)<1e-8)
assert.ok(Math.abs(component.contacts[1].atSecond-7.4074074074)<1e-8&&Math.abs(component.contacts[1].atKm-4.0537860082)<1e-8)
assert.ok(component.contacts[0].riderIds.every((id:string)=>[uid(100),uid(101),uid(102),uid(103)].includes(id)))
assert.ok(component.contacts[1].riderIds.every((id:string)=>[uid(104),uid(105),uid(106),uid(107)].includes(id)))
assert.deepEqual(component.memberships.map(group=>group.riderIds.length),[4,4])
assert.equal(component.chronologicalGroups.length,6,'disjoint component returns finalized chronological contact rows')
assert.equal(component.groupLifecycle.length,6,'disjoint component returns source and survivor lifecycle records')
assert.deepEqual(component.groupLifecycle.filter((group:any)=>group.final).map((group:any)=>group.groupId).sort(),
 component.memberships.map(group=>group.groupId).sort(),'only surviving scheduler paths appear in final topology')
assert.ok(component.memberships.every(group=>group.remainingSlices.length>0),'both merged groups must move during their recomputed tick remainders')
assert.ok(Object.values(component.movementSecondsByRider).every(seconds=>Math.abs(seconds-30)<1e-8),'prefix and recomputed suffix must cover the tick once per rider')
assert.ok(Object.values(component.uncappedEnergyCostByRider).every(cost=>cost>0)&&Object.values(component.energyByRider).every(energy=>energy>=0))
assert.equal(auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,component,0,30),true)
const immediateGeneratorInversion=openingGroups.map((group,index)=>index<2?{...group,positionKm:1}:group)
assert.throws(()=>runBK6DisjointContactComponentForAcceptance(componentEvidence,immediateGeneratorInversion,0,30),
 /immediate post-opening position inversion/i,'the generator itself must reject an equal-opening pair whose follower immediately moves ahead')
console.log('PASS BK6 contact generator rejects an unsupported immediate post-opening inversion before receipt auditing')
const forgedOmission=structuredClone(component) as any;forgedOmission.contacts.splice(0,1)
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedOmission,0,30),/chronology/i)
const forgedDuplicate=structuredClone(component) as any;forgedDuplicate.contacts.push(structuredClone(forgedDuplicate.contacts[0]))
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedDuplicate,0,30),/chronology/i)
const forgedOrder=structuredClone(component) as any;forgedOrder.contacts.reverse()
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedOrder,0,30),/chronology/i)
const forgedMember=structuredClone(component) as any;forgedMember.contacts[0].riderIds[0]=uid(107)
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedMember,0,30),/chronology/i)
const forgedTime=structuredClone(component) as any;forgedTime.contacts[0].atSecond+=0.1
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedTime,0,30),/chronology/i)
const forgedEnergy=structuredClone(component) as any;forgedEnergy.energyByRider[uid(100)]-=0.01
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedEnergy,0,30),/energy/i)
const forgedDuplicateFinalMember=structuredClone(component) as any
forgedDuplicateFinalMember.memberships[0].riderIds[0]=forgedDuplicateFinalMember.memberships[0].riderIds[1]
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedDuplicateFinalMember,0,30),/membership|chronology/i,
 'the independent disjoint audit rejects duplicate final membership')
const forgedDuration=structuredClone(component) as any;forgedDuration.movementSecondsByRider[uid(100)]+=0.01
assert.throws(()=>auditBK6DisjointContactComponentForAcceptance(componentEvidence,openingGroups,forgedDuration,0,30),/energy/i)
const boundaryGroups=openingGroups.map(group=>({...group,positionKm:group.groupId.includes('chaser')?0.919:1}))
const boundaryComponent=runBK6DisjointContactComponentForAcceptance(componentEvidence,boundaryGroups,0,30)
assert.equal(boundaryComponent.contacts.length,2)
assert.ok(boundaryComponent.contacts.every(contact=>Math.abs(contact.atSecond-30)<1e-8),'an exact world-tick-boundary contact must be accepted')
assert.ok(boundaryComponent.memberships.every(group=>group.remainingSlices.length===0),'boundary contact must defer merged movement until the next tick')
assert.ok(Object.values(boundaryComponent.movementSecondsByRider).every(seconds=>Math.abs(seconds-30)<1e-8))
assert.equal(auditBK6DisjointContactComponentForAcceptance(componentEvidence,boundaryGroups,boundaryComponent,0,30),true)
const finishDistance=component.contacts[0].atKm
const finishEvidence:CombinedFullScaleEvidence={...componentEvidence,stage:{...componentStage,distanceKm:finishDistance,
 profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:finishDistance,elevationMetres:100}]},
 openingWeather:{...componentEvidence.openingWeather,courseBearingSegments:[{fromKm:0,toKm:finishDistance,courseBearingDegrees:0}]},
 materialSegments:[{fromKm:0,toKm:finishDistance,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:finishDistance,cornerRadiusMeters:null}],
 echelon:{...componentEvidence.echelon,roadWidthSegments:[{fromKm:0,toKm:finishDistance,widthMeters:8}]}}
const finishGroups=[
 {groupId:'finish-a-chaser',riderIds:[uid(100),uid(101)],positionKm:.99,targetGroupId:'finish-a-target'},
 {groupId:'finish-a-target',riderIds:[uid(102),uid(103)],positionKm:1,targetGroupId:null},
 {groupId:'finish-b-chaser',riderIds:[uid(104),uid(105)],positionKm:.99,targetGroupId:'finish-b-target'},
 {groupId:'finish-b-target',riderIds:[uid(106),uid(107)],positionKm:1,targetGroupId:null},
] as const
assert.throws(()=>runBK6DisjointContactComponentForAcceptance(finishEvidence,finishGroups,0,30),/exactly two disjoint physical contacts/,
 'contact at the fractional finish must remain excluded')
console.log(`PASS BK6 controlled disjoint-contact component: contacts=${component.contacts.map(c=>`${c.atSecond.toFixed(6)}s/${c.atKm.toFixed(6)}km`).join(',')}; two independent pairs, remaining movement and once-only energy audited`)
// Controlled sequential-contact foundation: A catches B, then the scheduler
// recomputes AB's actual remaining trajectory and AB catches C. This is not a
// full-race chained-contact acceptance receipt; production auditing stays shut.
const sequentialRiders=componentRiders.map((r,i)=>{
 const skill=i<2?96:20
 return {...r,attributes:{flat:skill,sprint:skill,climbing:70,stamina:80,resistance:80,recovery:80,acceleration:skill,
  teamwork:70,timeTrial:skill,raceIq:70}}
})
const sequentialEvidence:CombinedFullScaleEvidence={...componentEvidence,stage:{...componentStage,riders:sequentialRiders}}
const sequentialGroups=[
 {groupId:'sequence-a',riderIds:[uid(100),uid(101)],positionKm:.99,targetGroupId:'sequence-b'},
 {groupId:'sequence-b',riderIds:[uid(102),uid(103)],positionKm:1,targetGroupId:'sequence-c'},
 {groupId:'sequence-c',riderIds:[uid(104),uid(105),uid(106),uid(107)],positionKm:1.0001,targetGroupId:null},
] as const
const sequential=runBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,0,30)
assert.equal(sequential.contacts.length,2,'shared scheduler must produce two sequential contacts')
assert.ok(sequential.contacts[0].atSecond<sequential.contacts[1].atSecond)
assert.equal(sequential.contacts[0].followerGroupId,'sequence-a');assert.equal(sequential.contacts[0].targetGroupId,'sequence-b')
assert.equal(sequential.contacts[1].followerGroupId,sequential.contacts[0].mergedGroupId)
assert.equal(sequential.contacts[1].targetGroupId,'sequence-c')
assert.equal(sequential.contacts[0].contactKind,'incidental_physical_contact')
assert.equal(sequential.contacts[1].contactKind,'eligible_pursuit_rejoin')
assert.ok(Math.abs(sequential.contacts[0].atSecond-3.5087719298)<1e-8&&Math.abs(sequential.contacts[0].atKm-1.0249512671)<1e-8,
 `unexpected first contact ${sequential.contacts[0].atSecond}/${sequential.contacts[0].atKm}`)
assert.ok(Math.abs(sequential.contacts[1].atSecond-3.5789473684)<1e-8&&Math.abs(sequential.contacts[1].atKm-1.0255502924)<1e-8,
 `unexpected second contact ${sequential.contacts[1].atSecond}/${sequential.contacts[1].atKm}`)
assert.ok(sequential.contacts[1].atKm>sequential.contacts[0].atKm,'second contact must use recomputed post-contact movement')
const sequentialIntermediateRow=sequential.chronologicalGroups.find((row:any)=>row.groupId===sequential.contacts[0].mergedGroupId)
assert.deepEqual(sequentialIntermediateRow.pursuitEligibility,sequential.contacts[1].pursuitEligibility,
 'the intermediate merged row must retain independently reconstructed creation-time eligibility for its later pursuit')
assert.deepEqual(sequential.memberships.map(group=>group.riderIds.length),[8])
assert.deepEqual(sequential.memberships[0].riderIds,[...sequentialRiders.map(r=>r.riderId)].sort())
assert.ok(sequential.memberships[0].remainingSlices.length>0&&
 Math.abs(sequential.memberships[0].remainingSlices.reduce((sum:number,slice:any)=>sum+slice.seconds,0)-(30-sequential.contacts[1].atSecond))<1e-8,
 'the final suffix must start at the second contact and cover only the remaining tick')
assert.ok(Math.abs(sequential.memberships[0].finishPositionKm-
 sequential.memberships[0].remainingSlices.at(-1)!.toKm)<1e-10&&
 Math.abs(sequential.memberships[0].finishPositionKm-sequential.contacts[1].atKm-
 sequential.memberships[0].remainingSlices.reduce((sum:number,slice:any)=>sum+(slice.toKm-slice.fromKm),0))<1e-8,
 'the final membership position must match the recomputed remaining physical movement')
assert.ok(Object.values(sequential.movementSecondsByRider).every(seconds=>Math.abs(seconds-30)<1e-8),
 'finalized prefixes and only the final suffix must cover exactly one tick per rider')
assert.ok(sequentialRiders.every(r=>sequential.energyByRider[r.riderId]>=0&&
 Math.abs(sequential.energyByRider[r.riderId]-((r.condition?.startingEnergy??100)-sequential.uncappedEnergyCostByRider[r.riderId]))<1e-8),
 'each rider energy must deduct finalized intervals once from original tick opening')
assert.ok(Object.values(sequential.uncappedEnergyCostByRider).every(cost=>cost>0))
 assert.deepEqual(sequential.memberships.map(group=>group.groupId).sort(),[sequential.contacts[1].mergedGroupId],
  'consumed intermediate group identities must not appear in the final topology')
 const intermediateLifecycle=sequential.groupLifecycle.find((group:any)=>group.groupId===sequential.contacts[0].mergedGroupId)
 assert.deepEqual(intermediateLifecycle,{groupId:sequential.contacts[0].mergedGroupId,createdAtSecond:sequential.contacts[0].atSecond,
  consumedAtSecond:sequential.contacts[1].atSecond,endedAtSecond:sequential.contacts[1].atSecond,finished:false,final:false},
  'the intermediate merge must record its physical creation and subsequent consumption times')
 const finalLifecycle=sequential.groupLifecycle.find((group:any)=>group.groupId===sequential.contacts[1].mergedGroupId)
 assert.equal(finalLifecycle.createdAtSecond,sequential.contacts[1].atSecond)
 assert.equal(finalLifecycle.consumedAtSecond,null);assert.equal(finalLifecycle.final,true)
 assert.ok(sequential.chronologicalGroups.some((row:any)=>row.groupId===sequential.contacts[0].mergedGroupId&&
  row.fromSecond===sequential.contacts[0].atSecond&&row.toSecond===sequential.contacts[1].atSecond),
  'the actual receipt-shaped intermediate movement row must span merge creation to later contact')
 assert.ok(!sequential.chronologicalGroups.some((row:any)=>row.groupId===sequential.contacts[0].mergedGroupId&&
  row.fromSecond===sequential.contacts[0].atSecond&&row.toSecond===30),
  'the provisional suffix superseded by the second contact must be excluded')
 for(const rider of sequentialRiders){
  const rows=sequential.chronologicalGroups.filter((row:any)=>row.riderIds.includes(rider.riderId)).sort((a:any,b:any)=>a.fromSecond-b.fromSecond)
  assert.ok(rows.length>=2&&Math.abs(rows[0].fromSecond)<1e-10&&Math.abs(rows.at(-1).toSecond-30)<1e-8,
   `receipt rows must cover the tick for ${rider.riderId}`)
  for(let i=1;i<rows.length;i++)assert.ok(Math.abs(rows[i-1].toSecond-rows[i].fromSecond)<1e-8,
   `receipt rows must be continuous and non-overlapping for ${rider.riderId}`)
  for(let i=1;i<rows.length;i++){
   const before=rows[i-1].riders.find((entry:any)=>entry.riderId===rider.riderId),after=rows[i].riders.find((entry:any)=>entry.riderId===rider.riderId)
   assert.ok(before&&after&&Math.abs(before.energy-after.openingEnergy)<1e-8,
    `receipt workload energy must continue exactly across group transitions for ${rider.riderId}`)
  }
  const finalWork=rows.at(-1).riders.find((entry:any)=>entry.riderId===rider.riderId)
  assert.equal(finalWork.tickOpeningEnergy,rider.condition?.startingEnergy??100)
  assert.ok(Math.abs(finalWork.tickTerminalEnergy-sequential.energyByRider[rider.riderId])<1e-8&&
   Math.abs(finalWork.tickUncappedCost-sequential.uncappedEnergyCostByRider[rider.riderId])<1e-8,
   `receipt must carry cumulative tick workload and terminal energy for ${rider.riderId}`)
 }
assert.equal(auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,sequential,0,30),true,
 'the independent event-by-event auditor must accept the controlled chain without calling the scheduler')
const timeBoundaryEvidence:CombinedFullScaleEvidence={...sequentialEvidence,weatherIntervals:[
 {id:'time-boundary-calm',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
 {id:'time-boundary-crosswind',fromSecond:122,condition:'clear',windSpeedKmh:18,windFromDegrees:90,averageTemperatureC:14,precipitationMm:0}]}
const timeBoundaryChain=runBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,120,30)
assert.equal(auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,timeBoundaryChain,120,30),true,
 'nonzero race-time contact chronology and weather must be audited using absolute timestamps')
const timeBoundaryIntermediateRow=timeBoundaryChain.chronologicalGroups.find((row:any)=>row.groupId===timeBoundaryChain.contacts[0].mergedGroupId)
assert.deepEqual(timeBoundaryIntermediateRow.pursuitEligibility,timeBoundaryChain.contacts[1].pursuitEligibility,
 'the absolute-time merged-row eligibility must match the independent creation-time weather evaluation')
const forgedMergedCreationEligibility=structuredClone(timeBoundaryChain) as any
forgedMergedCreationEligibility.chronologicalGroups.find((row:any)=>row.groupId===timeBoundaryChain.contacts[0].mergedGroupId).pursuitEligibility=null
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedMergedCreationEligibility,120,30),
 /eligibility|chronology/i,'the independent audit must reject null eligibility on an intermediate group that later pursues')
const sequentialCobbleEvidence:CombinedFullScaleEvidence={...sequentialEvidence,materialSegments:[
 {fromKm:0,toKm:1.02,surface:'asphalt'},{fromKm:1.02,toKm:6,surface:'severe_cobble'}]}
const sequentialCobble=runBK6SequentialContactComponentForAcceptance(sequentialCobbleEvidence,sequentialGroups,0,30)
assert.equal(sequentialCobble.contacts.length,2,'mixed-surface sequential fixture must retain both physical contacts')
assert.ok(sequentialCobble.chronologicalGroups.some((row:any)=>row.slices.some((slice:any)=>slice.materialSurface==='severe_cobble')),
 'recomputed post-contact movement must cross the severe-cobble boundary')
assert.equal(auditBK6SequentialContactComponentForAcceptance(sequentialCobbleEvidence,sequentialGroups,sequentialCobble,0,30),true,
 'the independent BK3 audit must carry reconstructed surface exposure through the sequential merge')
assert.ok(timeBoundaryChain.contacts[0].atSecond>122&&timeBoundaryChain.contacts[1].atSecond>timeBoundaryChain.contacts[0].atSecond&&
 timeBoundaryChain.contacts[1].atSecond<150,
 'weather-adjusted contact event timestamps must be chronological absolute race times within the nonzero tick')
assert.equal(timeBoundaryChain.contacts[0].pursuitEligibility.evaluatedAtSecond,120)
assert.ok(Math.abs(timeBoundaryChain.contacts[1].pursuitEligibility.evaluatedAtSecond-timeBoundaryChain.contacts[0].atSecond)<1e-8&&
 timeBoundaryChain.contacts[1].pursuitEligibility.localCrosswindKmh>8&&!timeBoundaryChain.contacts[1].pursuitEligibility.eligible,
 'merged-group eligibility must use its absolute contact time and crosswind snapshot')
assert.ok(timeBoundaryChain.memberships.flatMap(group=>group.remainingSlices).some(slice=>slice.sourceWeatherSnapshotId==='time-boundary-crosswind'&&
 slice.weather!.fromSecond>=122-1e-9),'recomputed remaining movement must use the changed absolute-time weather snapshot')
assert.ok(timeBoundaryChain.memberships.flatMap(group=>group.remainingSlices).every(slice=>
 !(slice.weather!.fromSecond<122-1e-9&&slice.weather!.toSecond>122+1e-9)),
 'movement must split exactly at the changing-weather boundary')
console.log('PASS BK6 nonzero-time sequential contacts use absolute weather snapshots, eligibility timestamps and exact boundary movement')
const forgedBK3Exposure=structuredClone(timeBoundaryChain) as any
const exposureRow=forgedBK3Exposure.chronologicalGroups.find((row:any)=>row.groupId===timeBoundaryChain.contacts[0].followerGroupId)
exposureRow.crosswindExposureAfterByRider[exposureRow.riderIds[0]]+=0.25
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedBK3Exposure,120,30),/exposure/i,
 'the independent BK3 auditor must reject forged exposure carried through a contact prefix')
const forgedBK3Shelter=structuredClone(timeBoundaryChain) as any
const shelterSlice=forgedBK3Shelter.chronologicalGroups.flatMap((row:any)=>row.slices).find((slice:any)=>slice.echelonShelterMultiplierByRider)
assert.ok(shelterSlice,'controlled echelon receipt must contain shelter evidence')
const shelterId=Object.keys(shelterSlice.echelonShelterMultiplierByRider)[0]
shelterSlice.echelonShelterMultiplierByRider[shelterId]=shelterSlice.echelonShelterMultiplierByRider[shelterId]===1 ? .9 : 1
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedBK3Shelter,120,30),/formation|shelter|receipt rows/i,
 'the independent receipt path must reject incorrect shelter factors')
const forgedBK3Eligibility=structuredClone(timeBoundaryChain) as any
forgedBK3Eligibility.contacts[1].pursuitEligibility.evaluatedAtSecond=120
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedBK3Eligibility,120,30),/eligibility|chronology/i,
 'the independent BK3 auditor must reject stale creation-time pursuit eligibility')
const forgedBK3Cooldown=structuredClone(timeBoundaryChain) as any
forgedBK3Cooldown.chronologicalGroups.find((row:any)=>row.groupId===timeBoundaryChain.contacts[0].mergedGroupId).crosswindCooldownUntilSecond=1
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedBK3Cooldown,120,30),/cooldown|chronology|receipt rows/i,
 'the independent BK3 auditor must reject an invalid merged-group cooldown')
const forgedBK3Split=structuredClone(timeBoundaryChain) as any
forgedBK3Split.chronologicalGroups.find((row:any)=>row.groupId===timeBoundaryChain.contacts[0].mergedGroupId).splitAfter={kind:'split',riderIds:[uid(100)]}
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedBK3Split,120,30),/creation|split|chronology|receipt rows/i,
 'the independent BK3 auditor must refuse an unverified split transition on a consumed intermediate merge')
const forgedBK3Weather=structuredClone(timeBoundaryChain) as any
const changedWeatherSlice=forgedBK3Weather.chronologicalGroups.flatMap((row:any)=>row.slices).find((slice:any)=>slice.weather.fromSecond>=122)
changedWeatherSlice.weather.fromSecond+=.01
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedBK3Weather,120,30),/weather|chronology|receipt rows/i,
 'the independent BK3 auditor must reject incorrect absolute weather timestamps')
const forgedConsumedLeak=structuredClone(timeBoundaryChain) as any
forgedConsumedLeak.groupLifecycle.find((group:any)=>group.groupId===timeBoundaryChain.contacts[0].mergedGroupId).consumedAtSecond=null
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(timeBoundaryEvidence,sequentialGroups,forgedConsumedLeak,120,30),/lifecycle|consumed|chronology/i,
 'a consumed intermediate group must not leak into the final topology')
console.log('PASS BK6 BK3 chronology adversaries reject forged exposure, shelter, eligibility, cooldown, weather timestamps and consumed-group state')
const forgedSequentialOmission=structuredClone(sequential) as any;forgedSequentialOmission.contacts.splice(1,1)
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialOmission,0,30),/chronology|membership/i)
const forgedSequentialOrder=structuredClone(sequential) as any;forgedSequentialOrder.contacts.reverse()
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialOrder,0,30),/chronology/i)
const forgedSequentialMembership=structuredClone(sequential) as any;forgedSequentialMembership.contacts[1].riderIds.pop()
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialMembership,0,30),/receipt rows|chronology|membership/i)
const forgedSequentialStale=structuredClone(sequential) as any;forgedSequentialStale.contacts[1].followerGroupId='sequence-b'
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialStale,0,30),/chronology|membership/i)
const forgedSequentialPosition=structuredClone(sequential) as any;forgedSequentialPosition.contacts[1].atKm+=.00001
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialPosition,0,30),/chronology|position/i)
const forgedSequentialTrajectory=structuredClone(sequential) as any
forgedSequentialTrajectory.memberships[0].remainingSlices[0].toKm+=.00001
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialTrajectory,0,30),/receipt rows|trajectory/i)
const forgedSequentialDuplicateInterval=structuredClone(sequential) as any
forgedSequentialDuplicateInterval.memberships[0].remainingSlices.push(structuredClone(forgedSequentialDuplicateInterval.memberships[0].remainingSlices[0]))
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialDuplicateInterval,0,30),/receipt rows|trajectory|chronology/i)
const forgedSequentialShortTick=structuredClone(sequential) as any;forgedSequentialShortTick.movementSecondsByRider[uid(100)]-=.5
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialShortTick,0,30),/duration|workload|movement/i)
const forgedSequentialWork=structuredClone(sequential) as any;forgedSequentialWork.uncappedEnergyCostByRider[uid(100)]*=2
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialWork,0,30),/workload|reserve/i)
const forgedSequentialReserve=structuredClone(sequential) as any;forgedSequentialReserve.energyByRider[uid(100)]-=.01
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedSequentialReserve,0,30),/workload|reserve/i)
 const forgedProvisionalSuffix=structuredClone(sequential) as any
 const intermediateReceiptPrefix=forgedProvisionalSuffix.chronologicalGroups.find((row:any)=>row.groupId===sequential.contacts[0].mergedGroupId)
 forgedProvisionalSuffix.chronologicalGroups.push({...structuredClone(intermediateReceiptPrefix),toSecond:30})
 assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedProvisionalSuffix,0,30),/receipt rows|lifecycle/i,
  'a duplicated provisional merge suffix must be rejected')
 const forgedCreationTime=structuredClone(sequential) as any
 forgedCreationTime.groupLifecycle.find((group:any)=>group.groupId===sequential.contacts[0].mergedGroupId).createdAtSecond-=.1
 assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedCreationTime,0,30),/lifecycle|chronology/i,
  'a forged group creation time must be rejected')
 const missingIntermediate=structuredClone(sequential) as any
 missingIntermediate.chronologicalGroups=missingIntermediate.chronologicalGroups.filter((row:any)=>row.groupId!==sequential.contacts[0].mergedGroupId)
 assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,missingIntermediate,0,30),/receipt rows|chronology/i,
  'missing movement between sequential contacts must be rejected')
 const forgedCumulative=structuredClone(sequential) as any
 const lastReceiptRow=forgedCumulative.chronologicalGroups.at(-1),lastReceiptWork=lastReceiptRow.riders[0]
 lastReceiptWork.tickUncappedCost+=.25;lastReceiptWork.tickTerminalEnergy=Math.max(0,lastReceiptWork.tickOpeningEnergy-lastReceiptWork.tickUncappedCost)
 assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(sequentialEvidence,sequentialGroups,forgedCumulative,0,30),/receipt rows|chronology|workload/i,
  'an internally adjusted but incorrect cumulative workload and reserve must be rejected')
console.log('PASS BK6 independent sequential chronology audit rejects omitted/reordered contacts, forged membership/identity/position/trajectory, duplicated workload and false terminal reserves')
const aliasEvidence:CombinedFullScaleEvidence={...sequentialEvidence,stage:{...sequentialEvidence.stage,riders:sequentialEvidence.stage.riders.map((r,i)=>i>=4?{...r,
 attributes:{...r.attributes,flat:96,sprint:96,climbing:96,stamina:96,resistance:96,recovery:96,acceleration:96,timeTrial:96}}:r)}}
const aliasGroups=[{groupId:'alias-a',riderIds:[uid(100),uid(101)],positionKm:.998,targetGroupId:'alias-b'},
 {groupId:'alias-b',riderIds:[uid(102),uid(103)],positionKm:1,targetGroupId:null},
 {groupId:'alias-c',riderIds:[uid(104),uid(105),uid(106),uid(107)],positionKm:.999,targetGroupId:'alias-b'}] as const
const aliasChain=runBK6SequentialContactComponentForAcceptance(aliasEvidence,aliasGroups,0,30)
assert.equal(aliasChain.contacts.length,2,'a remaining pursuit edge to a consumed target must resolve through the contact alias')
assert.equal(aliasChain.contacts[0].followerGroupId,'alias-c')
assert.equal(aliasChain.contacts[1].followerGroupId,'alias-a')
assert.equal(aliasChain.contacts[1].targetGroupId,aliasChain.contacts[0].mergedGroupId,
 'the second contact must target the current merged identity instead of a stale opening group')
assert.equal(auditBK6SequentialContactComponentForAcceptance(aliasEvidence,aliasGroups,aliasChain,0,30),true,
 'the independent audit must reconstruct aliases for an unaffected pursuit group after the first merge')
const forgedAlias=structuredClone(aliasChain) as any;forgedAlias.contacts[1].targetGroupId='alias-b'
assert.throws(()=>auditBK6SequentialContactComponentForAcceptance(aliasEvidence,aliasGroups,forgedAlias,0,30),/chronology|alias|membership/i)
console.log('PASS BK6 independent sequential audit reconstructs target aliases after consumed-group merges')
console.log(`PASS BK6 controlled sequential-contact scheduler: contacts=${sequential.contacts.map(c=>`${c.atSecond.toFixed(6)}s/${c.atKm.toFixed(6)}km`).join(',')}; recomputed merged trajectory, 8-rider membership and once-only tick workload verified`)

// Test-only canonical runner integration: these reuse the successful controlled
// openings above, then exercise the actual full-race loop, receipt construction,
// next-tick topology and independent BK2/BK3 audit/replay.
const continuedWeather=(base:CombinedFullScaleEvidence)=>({...base,weatherIntervals:[
 base.weatherIntervals[0],{id:'controlled-post-contact-crosswind',fromSecond:30,condition:'clear' as const,windSpeedKmh:28,
  windFromDegrees:90,averageTemperatureC:16,precipitationMm:0}]})
const controlledEnvelopeDigest=(race:any)=>({evidenceSha256:race.evidenceSha256,ticks:race.ticks,classification:race.classification,
 classificationSha256:race.classificationSha256,terminalEnergy:race.terminalEnergy,echelonTicks:race.echelonTicks,
 official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false})
const rehashControlledEnvelope=(envelope:any)=>{
 envelope.race.hash=createCanonicalHashedValue(controlledEnvelopeDigest(envelope.race)).hash
 const {hash:_,...body}=envelope;envelope.hash=createCanonicalHashedValue(body).hash;return envelope
}
const disjointRaceEvidence=continuedWeather(componentEvidence)
const disjointRace=runBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,'disjoint')
assert.throws(()=>runBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,'unknown' as any),/contact mode/i,
 'controlled harness must reject unknown runtime contact modes')
const forgedModeEnvelope=structuredClone(disjointRace) as any;forgedModeEnvelope.contactMode='unknown'
assert.throws(()=>auditBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,forgedModeEnvelope),/contact mode/i,
 'independent harness audit must reject unknown runtime contact modes before processing receipt evidence')
assert.throws(()=>auditCombinedFullScaleReceipt(disjointRaceEvidence,disjointRace as any),/receiptVersion|BK6 receipt/i,
 'controlled acceptance envelopes must not be admitted by the ordinary BK6 full-stage auditor')
assert.equal(disjointRace.race.ticks[0].contacts.length,2,'canonical runner must process both independent opening contacts in one tick')
assert.ok(disjointRace.race.ticks.length>1&&disjointRace.race.classification.length===8&&
 disjointRace.race.classification.every((row:any)=>Number.isFinite(row.finishTimeSeconds)),'disjoint merged groups must continue and finish the actual course')
assert.ok(disjointRace.race.ticks[1].groups.every((row:any)=>!openingGroups.some(group=>group.groupId===row.groupId)),
 'the canonical next-tick state must remove all consumed opening identities')
assert.ok(disjointRace.race.ticks.some((tick:any)=>tick.groups.some((row:any)=>row.slices.some((slice:any)=>
 slice.echelonShelterMultiplierByRider&&Object.values(slice.echelonShelterMultiplierByRider).some((factor:any)=>factor<1)))),
 'continued physical rows must retain canonical shelter evidence')
assert.ok(disjointRace.race.ticks.some((tick:any)=>tick.groups.some((row:any)=>Object.values(row.crosswindExposureAfterByRider??{}).some((value:any)=>value>0))),
 'continued groups must carry exposure through the exact post-contact weather transition')
const disjointCrosswindSplits=disjointRace.race.ticks.flatMap((tick:any)=>tick.separations).filter((event:any)=>event.trigger==='crosswind')
const disjointCooldowns=disjointRace.race.ticks.flatMap((tick:any)=>tick.groups.map((row:any)=>row.crosswindCooldownUntilSecond??0))
assert.ok(disjointCrosswindSplits.length>0&&Math.max(...disjointCooldowns)>0,
 'the continued canonical disjoint race must preserve actual crosswind split cooldown state across later ticks')
console.log(`INFO BK6 controlled disjoint continuation: crosswindSplits=${disjointCrosswindSplits.length} maxCooldownUntil=${Math.max(0,...disjointCooldowns)}s`)
assert.equal(auditBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,disjointRace),true,
 'independent BK2/BK3 chronology audit and mandatory deterministic replay must accept the canonical disjoint race')
assert.deepEqual(runBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,'disjoint'),disjointRace,
 'controlled disjoint full-runner receipt must replay exactly from the same validated opening topology')
const omittedCanonicalContact=structuredClone(disjointRace) as any;omittedCanonicalContact.race.ticks[0].contacts.splice(0,1);rehashControlledEnvelope(omittedCanonicalContact)
assert.throws(()=>auditBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,omittedCanonicalContact),/contact|topology|chronology|replay|opening group/i,
 'independent full-race audit must reject a rehashed omitted disjoint contact')
const reorderedCanonicalContact=structuredClone(disjointRace) as any;reorderedCanonicalContact.race.ticks[0].contacts.reverse();rehashControlledEnvelope(reorderedCanonicalContact)
assert.throws(()=>auditBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,reorderedCanonicalContact),/contact|chronology|order|replay|opening group/i,
 'independent full-race audit must reject rehashed reordered disjoint contacts')
const forgedCanonicalContact=structuredClone(disjointRace) as any;forgedCanonicalContact.race.ticks[0].contacts[0].atKm+=.001;rehashControlledEnvelope(forgedCanonicalContact)
assert.throws(()=>auditBK6CanonicalContactRaceForAcceptance(disjointRaceEvidence,openingGroups,forgedCanonicalContact),/contact|position|intersection|chronology|replay|opening group/i,
 'independent full-race audit must reject a rehashed forged physical contact position')
console.log(`PASS BK6 canonical full-runner disjoint contacts: firstTick=2; subsequentTicks=${disjointRace.race.ticks.length-1}; finishers=${disjointRace.race.classification.length}; exposure/shelter continued; rehashed event forgeries rejected`)

const sequentialRaceEvidence=continuedWeather(sequentialEvidence)
const sequentialRace=runBK6CanonicalContactRaceForAcceptance(sequentialRaceEvidence,sequentialGroups,'sequential')
assert.equal(sequentialRace.race.ticks[0].contacts.length,2,'canonical runner must process both chained contacts in chronological order in one tick')
assert.ok(sequentialRace.race.ticks[0].contacts[1].followerGroupId===sequentialRace.race.ticks[0].contacts[0].mergedGroupId,
 'the first canonical merged group must physically participate in the second contact')
assert.ok(sequentialRace.race.ticks.length>1&&sequentialRace.race.classification.length===8&&
 sequentialRace.race.classification.every((row:any)=>Number.isFinite(row.finishTimeSeconds)),'the final chained group must continue to the real course finish')
const sequentialIntermediate=sequentialRace.race.ticks[0].contacts[0].mergedGroupId
assert.ok(!sequentialRace.race.ticks[1].groups.some((row:any)=>row.groupId===sequentialIntermediate),
 'consumed intermediate merge identity must be absent from canonical next-tick topology')
assert.ok(!sequentialRace.race.ticks[1].groups.some((row:any)=>row.groupId.startsWith('sequence-')),
 'all consumed opening sequential identities must be absent after the canonical tick transition')
const sequentialCrosswindSplits=sequentialRace.race.ticks.flatMap((tick:any)=>tick.separations).filter((event:any)=>event.trigger==='crosswind')
const sequentialCooldowns=sequentialRace.race.ticks.flatMap((tick:any)=>tick.groups.map((row:any)=>row.crosswindCooldownUntilSecond??0))
assert.ok(sequentialRace.race.ticks.some((tick:any)=>tick.groups.some((row:any)=>Object.values(row.crosswindExposureAfterByRider??{}).some((value:any)=>value>0)))&&
 sequentialRace.race.ticks.some((tick:any)=>tick.groups.some((row:any)=>row.slices.some((slice:any)=>slice.echelonShelterMultiplierByRider&&
  Object.values(slice.echelonShelterMultiplierByRider).some((factor:any)=>factor<1))))&&
 sequentialCrosswindSplits.length>0&&Math.max(...sequentialCooldowns)>0,
 'the chained race must continue per-rider crosswind exposure, shelter and split cooldown state after its two contacts')
assert.equal(auditBK6CanonicalContactRaceForAcceptance(sequentialRaceEvidence,sequentialGroups,sequentialRace),true,
 'independent full-race BK2/BK3 audits and mandatory deterministic replay must accept the canonical chain')
assert.deepEqual(runBK6CanonicalContactRaceForAcceptance(sequentialRaceEvidence,sequentialGroups,'sequential'),sequentialRace,
 'controlled chained full-runner receipt must replay exactly from the same validated opening topology')
const omittedCanonicalChain=structuredClone(sequentialRace) as any;omittedCanonicalChain.race.ticks[0].contacts.splice(1,1);rehashControlledEnvelope(omittedCanonicalChain)
assert.throws(()=>auditBK6CanonicalContactRaceForAcceptance(sequentialRaceEvidence,sequentialGroups,omittedCanonicalChain),/contact|topology|chronology|replay|opening group/i,
 'independent full-race audit must reject a rehashed omitted chained contact')
const reorderedCanonicalChain=structuredClone(sequentialRace) as any;reorderedCanonicalChain.race.ticks[0].contacts.reverse();rehashControlledEnvelope(reorderedCanonicalChain)
assert.throws(()=>auditBK6CanonicalContactRaceForAcceptance(sequentialRaceEvidence,sequentialGroups,reorderedCanonicalChain),/contact|chronology|order|replay|opening group/i,
 'independent full-race audit must reject rehashed reordered chained contacts')
console.log(`PASS BK6 canonical full-runner sequential chain: contacts=${sequentialRace.race.ticks[0].contacts.map((contact:any)=>`${contact.atSecond.toFixed(6)}s/${contact.atKm.toFixed(6)}km`).join(',')}; subsequentTicks=${sequentialRace.race.ticks.length-1}; finishers=${sequentialRace.race.classification.length}; crosswindSplits=${sequentialCrosswindSplits.length}; maxCooldownUntil=${Math.max(0,...sequentialCooldowns)}s; intermediate identity consumed; rehashed omissions/order rejected`)
// Four-contact saturation: one recomputed three-group chain, two disjoint
// pursuit pairs and one unaffected trajectory; all eight opening groups are
// validated by the acceptance-only canonical runner before simulation.
const saturatedSkills=[96,20,20,96,20,96,20,70]
const saturatedRiders:StageInput['riders']=componentStage.riders.map((r,index)=>{const skill=saturatedSkills[index];return {...r,condition:{startingEnergy:85,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
 attributes:{flat:skill,sprint:skill,climbing:70,stamina:80,resistance:80,recovery:80,acceleration:skill,teamwork:70,timeTrial:skill,raceIq:70}}})
const saturatedEvidence=continuedWeather({...componentEvidence,stage:{...componentStage,riders:saturatedRiders}})
const saturatedGroups=[
 {groupId:'saturation-a',riderIds:[uid(100)],positionKm:.99,targetGroupId:'saturation-b'},
 {groupId:'saturation-b',riderIds:[uid(101)],positionKm:1,targetGroupId:'saturation-c'},
 {groupId:'saturation-c',riderIds:[uid(102)],positionKm:1.0001,targetGroupId:null},
 {groupId:'saturation-d',riderIds:[uid(103)],positionKm:1.99,targetGroupId:'saturation-e'},
 {groupId:'saturation-e',riderIds:[uid(104)],positionKm:2,targetGroupId:null},
 {groupId:'saturation-f',riderIds:[uid(105)],positionKm:2.99,targetGroupId:'saturation-g'},
 {groupId:'saturation-g',riderIds:[uid(106)],positionKm:3,targetGroupId:null},
 {groupId:'saturation-h',riderIds:[uid(107)],positionKm:4.5,targetGroupId:null},
] as const
const saturatedRace=runBK6CanonicalContactRaceForAcceptance(saturatedEvidence,saturatedGroups,'saturated')
const saturatedFirstTick=saturatedRace.race.ticks[0],saturatedEvents=saturatedFirstTick.contacts
assert.equal(saturatedEvents.length,4,'canonical scheduler must process the configured maximum of four real contacts in one tick')
assert.ok(saturatedEvents.every((event:any,index:number)=>index===0||event.atSecond>=saturatedEvents[index-1].atSecond),
 'the four accepted contact events must be ordered by actual absolute intersection time')
const chainFirst=saturatedEvents.find((event:any)=>event.followerGroupId==='saturation-a'&&event.targetGroupId==='saturation-b')
assert.ok(chainFirst,'the first sequential contact must join A and B')
const chainSecond=saturatedEvents.find((event:any)=>event.followerGroupId===chainFirst.mergedGroupId&&event.targetGroupId==='saturation-c')
assert.ok(chainSecond&&chainSecond.atSecond>chainFirst.atSecond,'the recomputed AB group must physically catch C later in the same tick')
assert.ok(saturatedEvents.some((event:any)=>event.followerGroupId==='saturation-d'&&event.targetGroupId==='saturation-e')&&
 saturatedEvents.some((event:any)=>event.followerGroupId==='saturation-f'&&event.targetGroupId==='saturation-g'),
 'the same tick must also contain two physically independent contact pairs')
assert.ok(saturatedRace.race.ticks.length>1&&saturatedRace.race.classification.length===8&&
 saturatedRace.race.classification.every((row:any)=>Number.isFinite(row.finishTimeSeconds)),
 'all eight riders must continue after contact and finish through the canonical race runner')
assert.ok(saturatedFirstTick.groups.some((row:any)=>row.groupId==='saturation-h'&&row.riderIds.length===1),
 'the unaffected eighth group must preserve its independent tick movement')
for(const riderId of saturatedRiders.map(r=>r.riderId)){
 const rows=saturatedFirstTick.groups.filter((row:any)=>row.riderIds.includes(riderId)).sort((a:any,b:any)=>a.fromSecond-b.fromSecond)
 assert.ok(rows.length>0&&Math.abs(rows[0].fromSecond)<1e-8&&Math.abs(rows.at(-1).toSecond-30)<1e-8)
 assert.ok(Math.abs(rows.reduce((sum:number,row:any)=>sum+row.toSecond-row.fromSecond,0)-30)<1e-7,
  `rider ${riderId} must receive exactly one complete tick of finalized movement/workload`)
 const terminalWork=rows.at(-1).riders.find((work:any)=>work.riderId===riderId)
 assert.ok(terminalWork&&Number.isFinite(terminalWork.energy)&&terminalWork.energy>=0,
  `final finalized interval must carry a valid rider energy receipt: ${riderId} ${JSON.stringify(terminalWork)}`)
}
assert.ok(saturatedRace.race.ticks.some((tick:any)=>tick.groups.some((row:any)=>row.slices.some((slice:any)=>(slice.echelonFormation?.positions?.length??0)>0))))
assert.equal(auditBK6CanonicalContactRaceForAcceptance(saturatedEvidence,saturatedGroups,saturatedRace),true,
 'independent BK2/BK3 auditing and mandatory replay must independently verify all four contacts and continuation')
const forgedFifth=structuredClone(saturatedRace) as any
forgedFifth.race.ticks[0].contacts.push(structuredClone(forgedFifth.race.ticks[0].contacts[0]));rehashControlledEnvelope(forgedFifth)
assert.throws(()=>auditBK6CanonicalContactRaceForAcceptance(saturatedEvidence,saturatedGroups,forgedFifth),/contact|limit|chronology|reuse|replay/i,
 'the independent audit must refuse a rehashed fifth contact beyond the configured event limit')
console.log(`PASS BK6 canonical four-contact saturation: contacts=${saturatedEvents.map((event:any)=>`${event.followerGroupId}->${event.targetGroupId}@${event.atSecond.toFixed(6)}s/${event.atKm.toFixed(6)}km`).join(';')}; subsequentTicks=${saturatedRace.race.ticks.length-1}; finishers=8; unaffected=1; rehashed fifth-contact refusal verified`)
const topologyStart=performance.now(),topologyReceipt=runCombinedFullScalePhysicalStage(topologyEvidence),topologyElapsed=performance.now()-topologyStart
assert.equal(auditCombinedFullScaleReceipt(topologyEvidence,topologyReceipt),true)
// The explicitly versioned BK6/BK3 mode uses the ordinary validated mass-start
// packet and receipt. It enables the shared chronological scheduler in both
// generation and independent audit/replay; it does not admit controlled starts.
const sequentialModeEvidence={...topologyEvidence,contactScheduling:'bk6_bk3_sequential_contacts_v1'} as const
assert.throws(()=>runCombinedFullScalePhysicalStage({...topologyEvidence,contactScheduling:'unknown'} as any),/sequential-contact|unknown full-scale/i,
 'the ordinary runner must fail closed on unknown contact scheduling modes')
assert.throws(()=>runCombinedFullScalePhysicalStage({...sequentialModeEvidence,physicalMode:'bk4'} as any),/BK6\/BK3|sequential-contact/i,
 'the sequential scheduling opt-in must remain unavailable to BK4 incident/equipment races')
const sequentialModeStart=performance.now(),sequentialModeReceipt=runCombinedFullScalePhysicalStage(sequentialModeEvidence),
 sequentialModeElapsed=performance.now()-sequentialModeStart
assert.equal(sequentialModeReceipt.receiptVersion,topologyReceipt.receiptVersion,'sequential mode retains the canonical BK6 receipt version')
assert.deepEqual(Object.keys(sequentialModeReceipt).sort(),Object.keys(topologyReceipt).sort(),
 'the opt-in must not change the ordinary full-scale receipt schema')
assert.deepEqual(sequentialModeReceipt.ticks,topologyReceipt.ticks,'on a race with no sequential contact, explicit mode preserves exact physical tick output')
assert.deepEqual(sequentialModeReceipt.classification,topologyReceipt.classification,'explicit mode preserves exact sporting-time classification when no chain occurs')
assert.deepEqual(sequentialModeReceipt.terminalEnergy,topologyReceipt.terminalEnergy,'explicit mode preserves exact rider terminal energy when no chain occurs')
assert.deepEqual(sequentialModeReceipt.echelonTicks,topologyReceipt.echelonTicks,'explicit mode preserves exact formation/exposure references when no chain occurs')
assert.equal(sequentialModeReceipt.classification.length,24,'ordinary mass-start admission and complete classification remain intact')
assert.ok(sequentialModeReceipt.ticks.every((tick:any)=>tick.contacts.length<=4),'ordinary mode enforces the fixed per-tick contact bound')
assert.equal(auditCombinedFullScaleReceipt(sequentialModeEvidence,sequentialModeReceipt),true,
 'independent BK2/BK3 chronology, contact admission and mandatory replay must use the same explicit BK6/BK3 mode')
console.log(`PASS BK6 explicit offline sequential mode on ordinary mass start: contacts=${sequentialModeReceipt.ticks.reduce((n:number,t:any)=>n+t.contacts.length,0)}; ticks=${sequentialModeReceipt.ticks.length}; generation=${sequentialModeElapsed.toFixed(1)}ms; independent audit+replay passed; ordinary receipt schema unchanged; natural same-tick chain not asserted`)
const rehashTopology=(r:any)=>{
 const digest={evidenceSha256:r.evidenceSha256,physicalMode:r.physicalMode,ticks:r.ticks,classification:r.classification,
  receiptVersion:r.receiptVersion,classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,
  ...(r.physicalMode==='bk4'?{incidentEvents:r.incidentEvents,equipmentAdjustments:r.equipmentAdjustments}:{}),
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 r.hash=createCanonicalHashedValue(digest).hash;return r
}
const topologySplitEvents=topologyReceipt.ticks.flatMap((t:any)=>t.separations)
const topologyContacts=topologyReceipt.ticks.flatMap((t:any)=>t.contacts)
const topologyPositionAt=(group:any,second:number)=>{
 if(second<=group.fromSecond)return group.fromKm;if(second>=group.toSecond)return group.toKm
 for(const slice of group.slices){const start=slice.weather.fromSecond,end=slice.weather.toSecond
  if(second<=end+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,Math.min(slice.seconds,second-start))/3600}
 return group.toKm
}
const topologySpeedAt=(group:any,second:number)=>group.slices.find((slice:any)=>second>=slice.weather.fromSecond-1e-9&&second<=slice.weather.toSecond+1e-9)?.speedKmh??null
const topologyLabels=(ids:string[])=>ids.map(id=>Number(id.slice(-12))-400).sort((a,b)=>a-b).join(',')
const topologyContactTickIndex=topologyReceipt.ticks.findIndex((t:any)=>t.contacts.length>0),topologyContactTick=topologyReceipt.ticks[topologyContactTickIndex]
if(topologyContactTick){
 const event=topologyContactTick.contacts[0],rows=topologyContactTick.groups
 console.log(`INFO BK6 baseline contact tick: start=${topologyContactTick.raceSecond}s finish=${topologyContactTick.raceSecond+topologyContactTick.elapsedSeconds}s contact=${event.atSecond}s/${event.atKm}km`)
 for(const group of rows){const atPosition=topologyPositionAt(group,event.atSecond),target=rows.find((candidate:any)=>candidate.groupId===group.pursuitTargetGroupId),targetPosition=target?topologyPositionAt(target,event.atSecond):null,
   energy=group.riders.map((work:any)=>work.energy)
  const resolvedTarget=group.groupId===event.followerGroupId||group.pursuitTargetGroupId===event.targetGroupId?
   rows.find((candidate:any)=>candidate.groupId===event.mergedGroupId):target
  const endGap=resolvedTarget?topologyPositionAt(resolvedTarget,topologyContactTick.raceSecond+topologyContactTick.elapsedSeconds)-
   topologyPositionAt(group,topologyContactTick.raceSecond+topologyContactTick.elapsedSeconds):null
  console.log(`INFO BK6 contact-tick group: id=${group.groupId} members=[${topologyLabels(group.riderIds)}] interval=${group.fromSecond}-${group.toSecond}s km=${group.fromKm}-${group.toKm} atContactKm=${atPosition} speedAtContactKmh=${topologySpeedAt(group,event.atSecond)} avgEnergyOpening=${(group.riders.reduce((sum:number,work:any)=>sum+work.openingEnergy,0)/group.riders.length).toFixed(6)} avgEnergyEnd=${(energy.reduce((sum:number,value:number)=>sum+value,0)/energy.length).toFixed(6)} pursuitTarget=${group.pursuitTargetGroupId??'none'} pursuitEligibility=${JSON.stringify(group.pursuitEligibility??null)} targetGapKm=${targetPosition===null?null:targetPosition-atPosition} endGapKm=${endGap}`)
 }
}
assert.ok(topologySplitEvents.length>0,'BK6 admission must preserve natural physical group formation')
assert.ok(topologyContacts.length>0,'BK6 physical groups must pursue and contact through the accepted movement solver')
assert.ok(topologyReceipt.ticks.some((t:any)=>t.groups.length>=3),'the full-scale topology must retain multiple active physical groups')
assert.ok(topologyReceipt.ticks.every((t:any)=>t.groups.filter((g:any)=>!g.finished).length<=COMBINED_FULL_SCALE_POLICY.maximumActiveGroups))
const firstContactTickIndex=topologyReceipt.ticks.findIndex((tick:any)=>tick.contacts.length>0),firstContactTick=topologyReceipt.ticks[firstContactTickIndex]
const firstContact=firstContactTick.contacts[0],sourceIds=[firstContact.followerGroupId,firstContact.targetGroupId]
const followingTick=topologyReceipt.ticks[firstContactTickIndex+1]
assert.ok(followingTick,'the contact fixture continues after the merge tick')
assert.ok(followingTick.groups.some((group:any)=>group.groupId===firstContact.mergedGroupId),
 'the surviving merged scheduler path becomes next-tick topology')
assert.ok(!followingTick.groups.some((group:any)=>sourceIds.includes(group.groupId)),
 'consumed source identities do not leak into next-tick topology')
const unaffectedRows=firstContactTick.groups.filter((group:any)=>!sourceIds.includes(group.groupId))
assert.ok(unaffectedRows.length>0&&unaffectedRows.every((group:any)=>group.toKm>=group.fromKm),
 'unaffected groups retain their finalized contact-tick movement')
for(const riderId of unaffectedRows.flatMap((group:any)=>group.riderIds))
 assert.equal(followingTick.groups.filter((group:any)=>group.riderIds.includes(riderId)).length,1,
  `unaffected rider ${riderId} remains represented exactly once after contact`)
const forgedTopology=structuredClone(topologyReceipt) as any
const splitTick=forgedTopology.ticks.find((t:any)=>t.separations.length>0)
splitTick.separations[0].riderIds[0]=topologyRiders[23].riderId
const topologyDigest={evidenceSha256:forgedTopology.evidenceSha256,physicalMode:forgedTopology.physicalMode,
 receiptVersion:forgedTopology.receiptVersion,
 ticks:forgedTopology.ticks,classification:forgedTopology.classification,classificationSha256:forgedTopology.classificationSha256,
 terminalEnergy:forgedTopology.terminalEnergy,echelonTicks:forgedTopology.echelonTicks,
 official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
forgedTopology.hash=createCanonicalHashedValue(topologyDigest).hash
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedTopology),/cohort|rider|separation|split|crosswind|exposure/i,
 'rehashed dropped-rider tampering must be rejected by the independent physical audit')
const forgedContactReuse=structuredClone(topologyReceipt) as any
const contactTick=forgedContactReuse.ticks.find((t:any)=>t.contacts.length>0)
contactTick.contacts.push(structuredClone(contactTick.contacts[0]))
const contactDigest={evidenceSha256:forgedContactReuse.evidenceSha256,physicalMode:forgedContactReuse.physicalMode,
 receiptVersion:forgedContactReuse.receiptVersion,
 ticks:forgedContactReuse.ticks,classification:forgedContactReuse.classification,classificationSha256:forgedContactReuse.classificationSha256,
 terminalEnergy:forgedContactReuse.terminalEnergy,echelonTicks:forgedContactReuse.echelonTicks,
 official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
forgedContactReuse.hash=createCanonicalHashedValue(contactDigest).hash
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedContactReuse),/contact topology reuses|contact count|chronology|reused source/i,
 'the independent audit must reject a rehashed duplicate contact before replay')
const omittedContact=rehashTopology(structuredClone(topologyReceipt) as any)
omittedContact.ticks.find((t:any)=>t.contacts.length>0).contacts.splice(0,1);rehashTopology(omittedContact)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,omittedContact),/contact|target|group|event/i,
 'the independent audit must reject a rehashed omitted physical-contact event')
const missingEchelonReference=rehashTopology(structuredClone(topologyReceipt) as any)
missingEchelonReference.echelonTicks.splice(1,1);rehashTopology(missingEchelonReference)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,missingEchelonReference),/compact physical references/,
 'the independent audit must reject a missing compact tick reference')
const reorderedEchelonReference=rehashTopology(structuredClone(topologyReceipt) as any)
;[reorderedEchelonReference.echelonTicks[0],reorderedEchelonReference.echelonTicks[1]]=[reorderedEchelonReference.echelonTicks[1],reorderedEchelonReference.echelonTicks[0]]
rehashTopology(reorderedEchelonReference)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,reorderedEchelonReference),/compact physical references/,
 'the independent audit must reject reordered compact tick references')
const invalidEchelonReference=rehashTopology(structuredClone(topologyReceipt) as any)
invalidEchelonReference.echelonTicks[0].tickIndex=999;rehashTopology(invalidEchelonReference)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,invalidEchelonReference),/compact physical references/,
 'the independent audit must reject a rehashed invalid tick reference')
const alteredEchelonReference=rehashTopology(structuredClone(topologyReceipt) as any)
alteredEchelonReference.echelonTicks[0].groups[0].sliceCount+=1;rehashTopology(alteredEchelonReference)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,alteredEchelonReference),/compact physical references/,
 'the independent audit must reject an altered rehashed group/slice reference')
const duplicatedEchelonReference=rehashTopology(structuredClone(topologyReceipt) as any)
duplicatedEchelonReference.echelonTicks[0].groups.push(structuredClone(duplicatedEchelonReference.echelonTicks[0].groups[0]))
rehashTopology(duplicatedEchelonReference)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,duplicatedEchelonReference),/compact physical references/,
 'the independent audit must reject a duplicated rehashed group reference')
const forgedContactTime=rehashTopology(structuredClone(topologyReceipt) as any)
forgedContactTime.ticks.find((t:any)=>t.contacts.length>0).contacts[0].atSecond+=1;rehashTopology(forgedContactTime)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedContactTime),/contact|time|position|trajectory/i,
 'the independent audit must reject a rehashed contact at an incorrect chronological boundary')
const forgedMembers=rehashTopology(structuredClone(topologyReceipt) as any)
forgedMembers.ticks[0].groups[0].riderIds[0]=topologyRiders[23].riderId;rehashTopology(forgedMembers)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedMembers),/member|rider|group|roster/i,
 'the independent audit must reject a rehashed forged physical membership')
const duplicateWork=rehashTopology(structuredClone(topologyReceipt) as any)
duplicateWork.ticks[0].groups[0].riders.push(structuredClone(duplicateWork.ticks[0].groups[0].riders[0]));rehashTopology(duplicateWork)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,duplicateWork),/workload|roster|rider|energy/i,
 'the independent audit must reject duplicated per-rider workload')
assert.equal(topologyReceipt.receiptVersion,'043BK6_compact_physical_workload_refs_v2')
const compactSample=topologyReceipt.ticks.flatMap((tick:any)=>tick.groups.flatMap((group:any)=>group.riders.flatMap((work:any)=>work.workloadSlices)))
 .find((slice:any)=>slice.sliceRef)
assert.deepEqual(Object.keys(compactSample).sort(),['efficiencyMultiplier','grossCost','sliceRef','uncappedCost'])
assert.deepEqual(Object.keys(compactSample.sliceRef).sort(),['fromSecond','groupId','raceSecond','riderId','sliceIndex','toSecond'])
const compactWorkTree=topologyReceipt.ticks.map((tick:any)=>tick.groups.map((group:any)=>group.riders.map((work:any)=>work.workloadSlices)))
const expandedWorkTree=topologyReceipt.ticks.map((tick:any)=>tick.groups.map((group:any)=>group.riders.map((work:any)=>
 work.workloadSlices.map((row:any,index:number)=>({...group.slices[index],grossCost:row.grossCost,
  efficiencyMultiplier:row.efficiencyMultiplier,uncappedCost:row.uncappedCost})))))
const shortWorkloadMetric=workloadExpansionByteMetrics(topologyReceipt)
assert.equal(shortWorkloadMetric.expandedBytes-shortWorkloadMetric.compactBytes,
 serializedJsonUtf8ByteLength(expandedWorkTree)-serializedJsonUtf8ByteLength(compactWorkTree),
 'cached per-record byte-delta accounting must match materialized JSON arrays on the bounded control')
const compactWorkOwner=topologyReceipt.ticks.flatMap((tick:any)=>tick.groups.map((group:any)=>({tick,group})))
 .find(({tick,group}:any)=>group.slices.length>=2&&group.riders.some((work:any)=>work.workloadSlices.length>=2)&&
  tick.groups.some((candidate:any)=>candidate.groupId!==group.groupId))!
const refWork=(receipt:any,mutate:(owner:any,work:any)=>void)=>{
 const owner=receipt.ticks.flatMap((tick:any)=>tick.groups.map((group:any)=>({tick,group})))
  .find(({tick,group}:any)=>tick.raceSecond===compactWorkOwner.tick.raceSecond&&group.groupId===compactWorkOwner.group.groupId&&group.slices.length>=2)!
 const work=owner.group.riders[0];mutate(owner,work);rehashTopology(receipt);return receipt
}
const missingWorkRef=refWork(structuredClone(topologyReceipt) as any,(_owner:any,work:any)=>{delete work.workloadSlices[0].sliceRef})
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,missingWorkRef),/compact workload reference/i,
 'the independent audit must reject a missing rehashed canonical movement-slice reference')
const duplicatedWorkRef=refWork(structuredClone(topologyReceipt) as any,(_owner:any,work:any)=>{
 work.workloadSlices[1].sliceRef=structuredClone(work.workloadSlices[0].sliceRef)})
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,duplicatedWorkRef),/compact workload reference/i,
 'the independent audit must reject a duplicated rehashed canonical movement-slice reference')
const reorderedWorkRef=refWork(structuredClone(topologyReceipt) as any,(_owner:any,work:any)=>{
 ;[work.workloadSlices[0].sliceRef,work.workloadSlices[1].sliceRef]=[work.workloadSlices[1].sliceRef,work.workloadSlices[0].sliceRef]})
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,reorderedWorkRef),/compact workload reference/i,
 'the independent audit must reject reordered rehashed movement-slice references')
const crossGroupWorkRef=refWork(structuredClone(topologyReceipt) as any,(owner:any,work:any)=>{
 const other=owner.tick.groups.find((group:any)=>group.groupId!==owner.group.groupId)
 assert.ok(other,'topology fixture must provide a second group for cross-group reference rejection')
 work.workloadSlices[0].sliceRef.groupId=other.groupId})
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,crossGroupWorkRef),/compact workload reference/i,
 'the independent audit must reject a rehashed reference into another physical group')
const crossRiderWorkRef=refWork(structuredClone(topologyReceipt) as any,(_owner:any,work:any)=>{
 work.workloadSlices[0].sliceRef.riderId=topologyRiders.find(r=>r.riderId!==work.riderId)!.riderId})
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,crossRiderWorkRef),/compact workload reference/i,
 'the independent audit must reject a rehashed reference to another rider identity')
const forgedWorkValue=refWork(structuredClone(topologyReceipt) as any,(_owner:any,work:any)=>{work.workloadSlices[0].uncappedCost+=0.01})
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedWorkValue),/compact workload reference|per-slice workload/i,
 'the independent audit must reject a rehashed forged individual workload value')
console.log('PASS BK6 compact workload references reject missing, duplicate, reordered, cross-group and forged-value evidence before replay')
const forgedReserve=rehashTopology(structuredClone(topologyReceipt) as any)
const reserveId=forgedReserve.classification[0].riderId
forgedReserve.classification[0].energy+=1;forgedReserve.terminalEnergy[reserveId]+=1
forgedReserve.classificationSha256=createCanonicalHashedValue(forgedReserve.classification).hash;rehashTopology(forgedReserve)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedReserve),/terminal|energy|reserve|classification/i,
 'the independent audit must reject a rehashed internally consistent terminal-reserve forgery')
console.log(`INFO BK6 physical topology: splits=${topologySplitEvents.length}, contacts=${topologyContacts.length}, splitEdges=${topologySplitEvents.map((e:any)=>`${e.sourceGroupId}->${e.droppedGroupId}@${e.raceSecond}`).join('|')}, contactEdges=${topologyContacts.map((e:any)=>`${e.followerGroupId}->${e.targetGroupId}@${e.atSecond}/${e.atKm}km`).join('|')}, activeGroups=${Math.max(...topologyReceipt.ticks.map((t:any)=>t.groups.filter((g:any)=>!g.finished).length))}, runtime=${topologyElapsed.toFixed(1)}ms`)
console.log('PASS BK6 natural eight-group cap with independent audit; no multiple-contact tick has yet been demonstrated')

// Exercise the actual eight-group cap with a heterogeneous full-size field.
// Eight capability bands enter one continuous severe-cobble sector; no group
// state, position, exposure or split event is injected by the fixture.
const capScores=[1,15,30,45,60,75,90,100]
const capRiders:StageInput['riders']=Array.from({length:48},(_,i)=>{
 const band=Math.floor(i/6),score=capScores[band],teamIndex=i%2,teamId=uid(600+teamIndex)
 return {riderId:uid(700+i),teamId,riderName:`BK6 cap rider ${i+1}`,teamName:`BK6 cap team ${teamIndex+1}`,role:'domestique',
  condition:{startingEnergy:score>=75?1:100,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
  attributes:{flat:score,sprint:score,climbing:101-score,stamina:score,resistance:score,recovery:score,acceleration:score,teamwork:70,timeTrial:score,raceIq:score}}
})
const capTeams=Array.from({length:2},(_,i)=>{
 const teamId=uid(600+i),members=capRiders.filter(r=>r.teamId===teamId)
 return {teamId,teamName:`BK6 cap team ${i+1}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}
})
const capStage:StageInput={...stage,raceId:uid(920),stageId:uid(921),stageName:'BK6 natural eight-group cap',distanceKm:8,teams:capTeams,riders:capRiders,
 settings:{...stage.settings,tickSeconds:30},profilePoints:[{kilometre:0,elevationMetres:200},{kilometre:2,elevationMetres:200},{kilometre:8,elevationMetres:920}]}
const capEvidence:CombinedFullScaleEvidence={...rosterEvidence(200),stage:capStage,
 materialSegments:[{fromKm:0,toKm:2,surface:'severe_cobble'},{fromKm:2,toKm:8,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:8,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry-cap',fromSecond:0,surface:'dry'}],descendingCapabilities:capRiders.map(r=>({riderId:r.riderId,score:70})),
 supply:Object.fromEntries(capRiders.map(r=>[r.riderId,1])),
 openingWeather:{...openingWeather,windSpeedKmh:36,directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:90,windFromDegrees:0},
  courseBearingSegments:[{fromKm:0,toKm:8,courseBearingDegrees:90}]},
 weatherIntervals:[{id:'crosswind-cap',fromSecond:0,condition:'clear',windSpeedKmh:36,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'weakening-wind',fromSecond:240,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 echelon:{...evidence.echelon,roadWidthSegments:[{fromKm:0,toKm:8,widthMeters:8}]}}
const capStarted=performance.now(),capReceipt=runCombinedFullScalePhysicalStage(capEvidence),capGeneratedMs=performance.now()-capStarted
const capSplitEvents=capReceipt.ticks.flatMap((t:any)=>t.separations)
const capMaxGroups=Math.max(...capReceipt.ticks.map((t:any)=>t.groups.filter((g:any)=>!g.finished).length))
const capContacts=capReceipt.ticks.flatMap((t:any)=>t.contacts),simultaneousContactTicks=capReceipt.ticks.filter((t:any)=>t.contacts.length>=2)
console.log(`INFO BK6 cap attempt: groups=${capMaxGroups}, splits=${capSplitEvents.length}, contacts=${capContacts.length}, multiContactTicks=${simultaneousContactTicks.length}, bands=${capSplitEvents.map((event:any)=>event.riderIds.map((id:string)=>Math.floor((Number(id.slice(-12))-700)/3)).join('.')).join(',')}, ticks=${capReceipt.ticks.length}, generation=${capGeneratedMs.toFixed(1)}ms`)
assert.equal(capMaxGroups,8,'synthetic physical race must reach the admitted eight-active-group cap naturally')
const capAuditStarted=performance.now();assert.equal(auditCombinedFullScaleReceipt(capEvidence,capReceipt),true);const capAuditedMs=performance.now()-capAuditStarted
 const naturalPairRiders:StageInput['riders']=capRiders.map(r=>{const index=Number(r.riderId.slice(-12))-700
  const attributes=index>=36?{flat:100,sprint:100,climbing:0,stamina:75,resistance:100,recovery:80,acceleration:70,teamwork:0,timeTrial:0,raceIq:100}:
   index>=30?{flat:100,sprint:100,climbing:10,stamina:100,resistance:70,recovery:80,acceleration:70,teamwork:0,timeTrial:0,raceIq:100}:
   index>=18?{flat:100,sprint:0,climbing:100,stamina:100,resistance:40,recovery:80,acceleration:70,teamwork:0,timeTrial:100,raceIq:0}:
   index>=6?{flat:85,sprint:100,climbing:0,stamina:30,resistance:0,recovery:70,acceleration:70,teamwork:0,timeTrial:0,raceIq:100}:
   {flat:70,sprint:0,climbing:100,stamina:50,resistance:0,recovery:70,acceleration:70,teamwork:0,timeTrial:100,raceIq:0}
 return {...r,condition:{...r.condition,startingEnergy:100,fatigueBeforeStage:r.condition?.fatigueBeforeStage??0,
   morale:r.condition?.morale??50,availabilityStatus:r.condition?.availabilityStatus??'fit'},attributes}})
  // Bounded negative control: this first broad rider-profile change failed to
  // preserve the natural split tree.
  // Keep the result as an audited regression control; do not treat it as a
  // successful natural-contact candidate.
 const disjointStage:StageInput={...capStage,raceId:uid(930),stageId:uid(931),stageName:'BK6 natural disjoint contacts',riders:naturalPairRiders,
  profilePoints:[{kilometre:0,elevationMetres:200},{kilometre:.35,elevationMetres:200},{kilometre:.43,elevationMetres:206.4},
   {kilometre:.48,elevationMetres:206.4},{kilometre:.9,elevationMetres:240},{kilometre:8,elevationMetres:240}]}
 const naturalDisjointEvidence:CombinedFullScaleEvidence={...capEvidence,stage:disjointStage,
  materialSegments:[{fromKm:0,toKm:.44,surface:'severe_cobble'},{fromKm:.44,toKm:8,surface:'asphalt'}]}
 const naturalDisjointStarted=performance.now(),naturalDisjointReceipt=runCombinedFullScalePhysicalStage(naturalDisjointEvidence),naturalDisjointGenerationMs=performance.now()-naturalDisjointStarted,
  naturalDisjointTicks=naturalDisjointReceipt.ticks.filter((t:any)=>t.contacts.length>=2)
 console.log(`BK6 natural disjoint candidate 1 result: classified=${naturalDisjointReceipt.classification.length} ticks=${naturalDisjointReceipt.ticks.length} splits=${naturalDisjointReceipt.ticks.flatMap((t:any)=>t.separations).length} `+
  `contactTicks=${naturalDisjointTicks.map((t:any)=>t.raceSecond).join(',')||'none'} totalContacts=${naturalDisjointReceipt.ticks.flatMap((t:any)=>t.contacts).length} generation=${naturalDisjointGenerationMs.toFixed(1)}ms`)
 assert.equal(naturalDisjointReceipt.classification.length,48,'natural disjoint mass-start candidate must classify all 48 riders')
 assert.equal(auditCombinedFullScaleReceipt(naturalDisjointEvidence,naturalDisjointReceipt),true,'candidate 1 negative control still receives independent audit and mandatory replay')
 assert.equal(naturalDisjointTicks.length,0,'candidate 1 is retained as a negative control: this custom rider profile does not create independent contacts')
 console.log('CONTROL candidate 1 preserved: custom broad rider profile produced only one natural split and no same-tick disjoint contact; complete classification and audit/replay passed')

  // Candidate 2 preserves the original cobble-scored attributes. It changes
  // only climbing/time-trial capability and adds a downhill transition. The
  // measured downhill speeds below test the proposed closing mechanism before
  // running this single deterministic variant.
  const naturalGroups=capReceipt.ticks.find((t:any)=>t.raceSecond===90)!.groups
  const groupA=naturalGroups.find((g:any)=>g.groupId==='g0')!,groupB=naturalGroups.find((g:any)=>g.groupId==='g0:cobble:30')!,
   groupC=naturalGroups.find((g:any)=>g.groupId==='g0:cobble:60')!,groupD=naturalGroups.find((g:any)=>g.groupId==='g0:cobble:30:cobble:60')!
  const weatherMultiplier=groupA.slices[0].weather.speedMultiplier
 const terrainPairRiders:StageInput['riders']=capRiders.map(r=>{const index=Number(r.riderId.slice(-12))-700,
   target=index>=36||index>=6&&index<18,follower=index>=18&&index<30||index<6
  return {...r,attributes:{...r.attributes,climbing:target?0:follower?100:r.attributes.climbing,timeTrial:target?0:follower?100:r.attributes.timeTrial}}})
 const terrainStage:StageInput={...capStage,raceId:uid(932),stageId:uid(933),stageName:'BK6 natural disjoint downhill transitions',riders:terrainPairRiders,
  profilePoints:[{kilometre:0,elevationMetres:200},{kilometre:.325,elevationMetres:200},{kilometre:.4,elevationMetres:185},
   {kilometre:.44,elevationMetres:185},{kilometre:.8,elevationMetres:113},{kilometre:8,elevationMetres:113}]}
 const terrainCapabilities=terrainPairRiders.map(r=>({riderId:r.riderId,score:
   (Number(r.riderId.slice(-12))-700>=36||Number(r.riderId.slice(-12))-700>=6&&Number(r.riderId.slice(-12))-700<18)?0:
    (Number(r.riderId.slice(-12))-700>=18&&Number(r.riderId.slice(-12))-700<30||Number(r.riderId.slice(-12))-700<6)?100:70}))
 const terrainDisjointEvidence:CombinedFullScaleEvidence={...capEvidence,stage:terrainStage,descendingCapabilities:terrainCapabilities,
  materialSegments:[{fromKm:0,toKm:.44,surface:'severe_cobble'},{fromKm:.44,toKm:8,surface:'asphalt'}]}
 const analyticalTerrainSpeed=(group:any,gradientPercent:number,surface:'severe_cobble'|'asphalt')=>{
  const states=group.riderIds.map((id:string)=>{const source=terrainPairRiders.find(r=>r.riderId===id)!,work=group.riders.find((w:any)=>w.riderId===id)!;return {...source,stageStatus:'racing' as const,energy:work.openingEnergy}}) as RiderState[],
   pace=calculateGroupTerrainPace({riders:states,gradientPercent,minimumSpeedKmh:terrainStage.settings.minimumSpeedKmh,maximumSpeedKmh:terrainStage.settings.maximumSpeedKmh,
    terrainCapabilityInfluence:COMBINED_SURFACE_POLICY.terrainCapabilityInfluence,groupType:'peloton'}),
    factor=states.map((r:RiderState)=>cobbledSurfaceEffects(surface,cobbledSuitabilityScore({...r.attributes,raceIq:r.attributes.raceIq!}),COMBINED_SURFACE_POLICY.surfacePolicy).speedFactor)
      .reduce((a:number,b:number)=>a+b,0)/states.length
  return calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:pace.appliedSpeedKmh,cobbledSpeedFactor:factor,weatherSpeedFactor:weatherMultiplier,
   maximumSpeedKmh:terrainStage.settings.maximumSpeedKmh,tractionCapKmh:terrainStage.settings.maximumSpeedKmh})
 }
 const candidate2Opening={A:analyticalTerrainSpeed(groupA,0,'severe_cobble'),C:analyticalTerrainSpeed(groupC,0,'severe_cobble'),
  B:analyticalTerrainSpeed(groupB,0,'severe_cobble'),D:analyticalTerrainSpeed(groupD,0,'severe_cobble')},
  candidate2Downhill={A:analyticalTerrainSpeed(groupA,-20,'severe_cobble'),C:analyticalTerrainSpeed(groupC,-20,'severe_cobble'),
  B:analyticalTerrainSpeed(groupB,-20,'severe_cobble'),D:analyticalTerrainSpeed(groupD,-20,'severe_cobble')}
  const splitRoot=capSplitEvents.find((e:any)=>e.raceSecond===60&&e.sourceGroupId==='g0')!,
   splitB=capSplitEvents.find((e:any)=>e.raceSecond===60&&e.sourceGroupId==='g0:cobble:30')!
 console.log(`ANALYTICAL candidate 2 flat C/A=${candidate2Opening.C.toFixed(3)}/${candidate2Opening.A.toFixed(3)} D/B=${candidate2Opening.D.toFixed(3)}/${candidate2Opening.B.toFixed(3)}km/h; `+
  `downhill -20% C/A=${candidate2Downhill.C.toFixed(3)}/${candidate2Downhill.A.toFixed(3)} D/B=${candidate2Downhill.D.toFixed(3)}/${candidate2Downhill.B.toFixed(3)}km/h; `+
  `existing equal-opening splits at ${splitRoot.kilometre.toFixed(6)}km and ${splitB.kilometre.toFixed(6)}km; downhill boundaries are offset to follow those two pairs`)
 const terrainCandidateStarted=performance.now(),terrainCandidateReceipt=runCombinedFullScalePhysicalStage(terrainDisjointEvidence),terrainCandidateGenerationMs=performance.now()-terrainCandidateStarted,
  terrainCandidateMultiTicks=terrainCandidateReceipt.ticks.filter((t:any)=>t.contacts.length>=2)
 console.log(`BK6 natural disjoint candidate 2 result: classified=${terrainCandidateReceipt.classification.length} ticks=${terrainCandidateReceipt.ticks.length} splits=${terrainCandidateReceipt.ticks.flatMap((t:any)=>t.separations).length} `+
  `multiContactTicks=${terrainCandidateMultiTicks.map((t:any)=>t.raceSecond).join(',')||'none'} contacts=${terrainCandidateReceipt.ticks.flatMap((t:any)=>t.contacts).length} generation=${terrainCandidateGenerationMs.toFixed(1)}ms`)
 for(const tick of terrainCandidateMultiTicks)console.log(`BK6 NATURAL DISJOINT tick=${tick.raceSecond}-${tick.raceSecond+tick.elapsedSeconds}s contacts=${tick.contacts.map((c:any)=>`${c.followerGroupId}->${c.targetGroupId}@${c.atSecond.toFixed(6)}s/${c.atKm.toFixed(6)}km`).join(';')}`)
 assert.equal(terrainCandidateReceipt.classification.length,48,'candidate 2 must preserve complete mass-start classification')
  assert.equal(terrainCandidateReceipt.ticks.flatMap((t:any)=>t.contacts).length,0,'candidate 2 has no physical intersection; it remains a negative contact control')
  const terrainCandidateAuditStarted=performance.now();assert.equal(auditCombinedFullScaleReceipt(terrainDisjointEvidence,terrainCandidateReceipt),true)
  const terrainCandidateAuditMs=performance.now()-terrainCandidateAuditStarted
  console.log(`CONTROL candidate 2 preserved: ${terrainCandidateReceipt.classification.length}/48 classified; five natural splits; zero contact events; independent audit/replay passed in ${terrainCandidateAuditMs.toFixed(1)}ms`)
  console.log('BK6 natural disjoint blocker: downhill speeds remain follower-behind (C/A 33.632/43.768 km/h; D/B 16.870/21.948 km/h); no feasible same-tick contact follows from this route transition')
assert.ok(capSplitEvents.length>=7,'eight groups must be formed by at least seven witnessed physical separations')
assert.ok(capReceipt.ticks.every((t:any)=>t.groups.filter((g:any)=>!g.finished).length<=8),'the group cap must never be exceeded')
console.log(`INFO BK6 natural eight-group cap: riders=48, groups=${capMaxGroups}, splits=${capSplitEvents.length}, contacts=${capContacts.length}, multiContactTicks=${simultaneousContactTicks.length}, ticks=${capReceipt.ticks.length}, generation=${capGeneratedMs.toFixed(1)}ms, auditReplay=${capAuditedMs.toFixed(1)}ms`)
console.log('PASS 2/4 natural eight-group formation and deterministic cap under independent audit')

if(args.some(x=>['--full-distance-100','--full-distance-100-sequential','--paired-full-distance-100','--full-distance-150','--full-distance-150-mountain','--full-distance-200','--profile-10km'].includes(x))){
  const sequentialContacts=args.includes('--full-distance-100-sequential')
 const mountainDistance=args.includes('--full-distance-150-mountain'),pairedFullDistance=args.includes('--paired-full-distance-100')
 const distanceKm=args.includes('--profile-10km')?10:args.includes('--full-distance-150')||mountainDistance?150:args.includes('--full-distance-200')?200:100
 const riderCount=distanceKm>=150?distanceKm:100,extendedMode=distanceKm>=150
 const longBase=rosterEvidence(riderCount),scale=distanceKm/100
 const km=(value:number)=>value*scale,elevation=(value:number)=>250+(value-250)*scale,seconds=(value:number)=>value*scale
 const longRiders:StageInput['riders']=longBase.stage.riders.map((r,i)=>({...r,condition:{startingEnergy:62+(i%7)*5,
  fatigueBeforeStage:r.condition?.fatigueBeforeStage??0,morale:r.condition?.morale??50,availabilityStatus:(r.condition?.availabilityStatus??'fit') as 'fit'},attributes:{
  flat:45+(i*17%51),sprint:40+(i*23%56),climbing:38+(i*19%58),stamina:48+(i*13%48),resistance:44+(i*29%53),
  recovery:42+(i*11%55),acceleration:40+(i*31%57),teamwork:45+(i*7%50),timeTrial:43+(i*37%54),raceIq:41+(i*41%58)}}))
 const mountainProfile=[{kilometre:0,elevationMetres:300},{kilometre:20,elevationMetres:1100},{kilometre:40,elevationMetres:300},
  {kilometre:60,elevationMetres:1550},{kilometre:80,elevationMetres:400},{kilometre:105,elevationMetres:1800},
  {kilometre:125,elevationMetres:350},{kilometre:145,elevationMetres:900},{kilometre:150,elevationMetres:500}]
 const longStage:StageInput={...longBase.stage,raceId:uid(940),stageId:uid(941),stageName:`BK6 synthetic ${distanceKm} km ${mountainDistance?'mountainous':'rolling'} mixed-surface profile`,distanceKm,riders:longRiders,
  settings:{...longBase.stage.settings,tickSeconds:30},profilePoints:mountainDistance?mountainProfile:[{kilometre:0,elevationMetres:elevation(250)},{kilometre:km(20),elevationMetres:elevation(450)},
   {kilometre:km(24),elevationMetres:elevation(430)},{kilometre:km(45),elevationMetres:elevation(180)},
   {kilometre:km(70),elevationMetres:elevation(560)},{kilometre:km(100),elevationMetres:elevation(300)}]}
 const longWeather:StageWeatherInput={...openingWeather,windSpeedKmh:12,
  directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
  courseBearingSegments:[{fromKm:0,toKm:km(20),courseBearingDegrees:0},{fromKm:km(20),toKm:km(45),courseBearingDegrees:90},
   {fromKm:km(45),toKm:km(70),courseBearingDegrees:180},{fromKm:km(70),toKm:distanceKm,courseBearingDegrees:270}]}
  const weatherId=extendedMode?'full-distance':'100km',clearingAt=seconds(extendedMode?3000:5400),clearingWind=extendedMode?4:8
 const longEvidence:CombinedFullScaleEvidence={...longBase,stage:longStage,openingWeather:longWeather,
   weatherIntervals:[{id:`${weatherId}-calm`,fromSecond:0,condition:'clear',windSpeedKmh:12,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
    {id:`${weatherId}-rain-crosswind`,fromSecond:seconds(1800),condition:'rain',windSpeedKmh:28,windFromDegrees:90,averageTemperatureC:12,precipitationMm:5},
    {id:extendedMode?'full-distance-weakening-wind':'100km-clearing',fromSecond:clearingAt,condition:'clear',windSpeedKmh:clearingWind,windFromDegrees:180,averageTemperatureC:15,precipitationMm:0}],
  materialSegments:[{fromKm:0,toKm:km(20),surface:'asphalt'},{fromKm:km(20),toKm:km(24),surface:'moderate_cobble'},
   {fromKm:km(24),toKm:km(60),surface:'asphalt'},{fromKm:km(60),toKm:km(65),surface:'severe_cobble'},
   {fromKm:km(65),toKm:distanceKm,surface:'asphalt'}],
  roadGeometry:[{fromKm:0,toKm:km(20),cornerRadiusMeters:null},{fromKm:km(20),toKm:km(24),cornerRadiusMeters:22},
   {fromKm:km(24),toKm:km(60),cornerRadiusMeters:null},{fromKm:km(60),toKm:km(65),cornerRadiusMeters:16},
   {fromKm:km(65),toKm:distanceKm,cornerRadiusMeters:null}],
    wetnessIntervals:[{id:`${weatherId}-dry`,fromSecond:0,surface:'dry'},{id:`${weatherId}-wet`,fromSecond:seconds(1800),surface:'wet'},
     {id:`${weatherId}-saturated`,fromSecond:seconds(2100),surface:'saturated'},{id:`${weatherId}-drying`,fromSecond:clearingAt,surface:'dry'}],
  descendingCapabilities:longStage.riders.map(r=>({riderId:r.riderId,score:r.attributes.climbing??r.attributes.stamina})),
  supply:Object.fromEntries(longStage.riders.map(r=>[r.riderId,1])),
  echelon:{...longBase.echelon,roadWidthSegments:[{fromKm:0,toKm:km(20),widthMeters:7},{fromKm:km(20),toKm:km(24),widthMeters:5},
   {fromKm:km(24),toKm:km(60),widthMeters:8},{fromKm:km(60),toKm:km(65),widthMeters:4.5},
    {fromKm:km(65),toKm:distanceKm,widthMeters:7}]},
   physicalMode:extendedMode?'bk4':'bk3',
    ...(sequentialContacts?{contactScheduling:'bk6_bk3_sequential_contacts_v1' as const}:{}),
   ...(extendedMode?{
    equipment:{provenance:'synthetic_review_fixture' as const,terrainProfile:calculateStageProfileCategory(longStage).category,
     rows:longRiders.map(r=>({riderId:r.riderId,teamId:r.teamId,equipmentStagePerformancePct:5,
      components:(['frame','wheelset','tires','groupset','helmet','shoes'] as const).map(category=>({category,
       resourceId:`${r.riderId}-${category}`,conditionPercent:category==='tires'?92:100}))}))},
    incident:{provenance:'synthetic_review_fixture' as const,incidentId:`bk6-${distanceKm}km-controlled-repair`,
     riderId:longRiders[0].riderId,helperRiderId:longRiders.find((r,i)=>i>0&&r.teamId===longRiders[0].teamId)!.riderId,
     onsetSecond:30,repairSeconds:120,energyLossPoints:4}
   }: {})}
 resetCanonicalSerializationDiagnostics();resetCombinedPhysicalDiagnostics()
 const genStart=performance.now(),longReceipt=runCombinedFullScalePhysicalStage(longEvidence),generationMs=performance.now()-genStart
 const generationHashMetrics=readCanonicalSerializationDiagnostics()
 const generationSimulationMetrics=readCombinedPhysicalDiagnostics()
 console.log(`INFO BK6 ${distanceKm}km generation completed: ${generationMs.toFixed(1)}ms; receipt construction and independent audit pending`)
 const receiptBytes=serializedJsonUtf8ByteLength(longReceipt),afterGeneration=process.memoryUsage()
  const workloadBytes=serializedJsonUtf8ByteLength(longReceipt.ticks.map((tick:any)=>tick.groups.map((group:any)=>group.riders.map((work:any)=>work.workloadSlices))))
  const workloadExpansion=workloadExpansionByteMetrics(longReceipt)
  const expandedWorkloadBytes=workloadExpansion.expandedBytes
  const legacyExpandedReceiptBytes=receiptBytes+expandedWorkloadBytes-workloadExpansion.compactBytes
 const expandedEchelonBytes=serializedJsonUtf8ByteLength(expandedLegacyEchelonTimeline(longReceipt.ticks))
 resetCanonicalSerializationDiagnostics();resetCombinedPhysicalDiagnostics()
 const auditStart=performance.now();assert.equal(auditCombinedFullScaleReceipt(longEvidence,longReceipt),true);const auditReplayMs=performance.now()-auditStart
 const auditHashMetrics=readCanonicalSerializationDiagnostics()
 const auditSimulationMetrics=readCombinedPhysicalDiagnostics()
 const afterAudit=process.memoryUsage()
  if(pairedFullDistance){
   assert.equal(distanceKm,100);assert.equal(riderCount,100)
   const pairedEvidence={...longEvidence,contactScheduling:'bk6_bk3_sequential_contacts_v1' as const}
   const pairedStart=performance.now(),pairedReceipt=runCombinedFullScalePhysicalStage(pairedEvidence),pairedGenerationMs=performance.now()-pairedStart
   const pairedAuditStart=performance.now();assert.equal(auditCombinedFullScaleReceipt(pairedEvidence,pairedReceipt),true);const pairedAuditReplayMs=performance.now()-pairedAuditStart
   const physicalProjection=(receipt:any)=>{const copy=structuredClone(receipt);delete copy.hash;delete copy.evidenceSha256;delete copy.evidence.contactScheduling;return copy}
   assert.deepEqual(physicalProjection(pairedReceipt),physicalProjection(longReceipt),
    'every receipt field other than selector-bound evidence and its dependent digests must match exactly')
   assert.equal(pairedReceipt.evidenceSha256===longReceipt.evidenceSha256,false,'selector must bind distinct frozen evidence')
   assert.equal(pairedReceipt.hash===longReceipt.hash,false,'receipt hashes must bind the selector metadata')
   assert.equal(pairedReceipt.ticks.flatMap((tick:any)=>tick.contacts).length,0)
   const pairedReplayStart=performance.now(),pairedReplay=runCombinedFullScalePhysicalStage(pairedEvidence),pairedReplayMs=performance.now()-pairedReplayStart
   assert.deepEqual(pairedReplay,pairedReceipt,'standalone sequential replay must match its audited receipt exactly')
   console.log(`INFO BK6 paired default/sequential 100km: everyReceiptFieldEqualExceptSelectorAndDependentHashes=true contacts=0 defaultGenerationMs=${generationMs.toFixed(1)} sequentialGenerationMs=${pairedGenerationMs.toFixed(1)} defaultAuditReplayMs=${auditReplayMs.toFixed(1)} sequentialAuditReplayMs=${pairedAuditReplayMs.toFixed(1)} sequentialStandaloneReplayMs=${pairedReplayMs.toFixed(1)} defaultReceiptBytes=${Buffer.byteLength(JSON.stringify(longReceipt))} sequentialReceiptBytes=${Buffer.byteLength(JSON.stringify(pairedReceipt))} selectorEvidenceOnlyHashDifference=true`)
  }
 resetCanonicalSerializationDiagnostics();resetCombinedPhysicalDiagnostics()
 const replayStart=performance.now(),replayOnly=runCombinedFullScalePhysicalStage(longEvidence),replayOnlyMs=performance.now()-replayStart
 const replayHashMetrics=readCanonicalSerializationDiagnostics(),replaySimulationMetrics=readCombinedPhysicalDiagnostics()
 assert.deepEqual(replayOnly,longReceipt,'standalone deterministic replay must exactly match the audited receipt')
  assert.equal(longReceipt.classification.length,riderCount);assert.deepEqual(longReceipt.classification.map((r:any)=>r.rank),Array.from({length:riderCount},(_,i)=>i+1))
 const splits=longReceipt.ticks.flatMap((t:any)=>t.separations),contacts=longReceipt.ticks.flatMap((t:any)=>t.contacts)
  const crosswindSplits=splits.filter((event:any)=>event.trigger==='crosswind'),incidents=longReceipt.incidentEvents??[]
  const allSlices=longReceipt.ticks.flatMap((tick:any)=>tick.groups.flatMap((group:any)=>group.slices))
  const wetCobbleSlices=allSlices.filter((slice:any)=>slice.materialSurface!=='asphalt'&&slice.wetnessIntervalId!==`${weatherId}-dry`).length
  const nonzeroEquipment=Object.values(longReceipt.equipmentAdjustments??{}).filter((value:any)=>value!==0).length
   if(sequentialContacts){
    assert.equal(distanceKm,100);assert.equal(riderCount,100);assert.equal(longReceipt.ticks.length,522)
    assert.equal(allSlices.length,3159);assert.equal(crosswindSplits.length,7);assert.equal(contacts.length,0)
    assert.equal(longReceipt.classification.length,100)
    console.log('PASS explicit sequential selector matches owner-verified default 100 km no-chain physics counters; same-tick natural multi-contact remains unproven')
   }
  if(extendedMode){
   const incidentKinds=new Set(incidents.map((event:any)=>event.kind))
   assert.ok(contacts.length>0,'extended full-distance BK4 stage must exhibit actual physical pursuit and contact')
   assert.ok(crosswindSplits.length>0,'extended full-distance BK4 stage must exhibit actual crosswind-induced separation')
   assert.ok(wetCobbleSlices>0,'extended full-distance BK4 stage must cross wet cobbled sectors')
   assert.ok(new Set(allSlices.map((slice:any)=>slice.sourceWeatherSnapshotId)).size>=3,'extended stage must use all three chronological weather regimes')
   assert.equal(nonzeroEquipment,riderCount,'every extended-stage rider must have a non-neutral validated equipment adjustment')
   for(const kind of ['incident_onset','repair_complete','helper_pickup'])assert.ok(incidentKinds.has(kind),
    `extended stage must exercise controlled incident, repair and teammate assistance (${kind})`)
  }
  console.log(`INFO BK6 ${distanceKm}km benchmark: riders=${riderCount} ticks=${longReceipt.ticks.length} slices=${allSlices.length} splits=${splits.length} crosswindSplits=${crosswindSplits.length} contacts=${contacts.length} incidentKinds=${incidents.map((event:any)=>event.kind).join(',')} nonzeroEquipmentRiders=${nonzeroEquipment} wetCobbleSlices=${wetCobbleSlices} weatherSnapshots=${new Set(allSlices.map((slice:any)=>slice.sourceWeatherSnapshotId)).size} finishSpanSeconds=${longReceipt.classification.at(-1)!.finishTimeSeconds-longReceipt.classification[0].finishTimeSeconds}`)
  if(mountainDistance){
   const ascent=longStage.profilePoints.slice(1).reduce((sum,point,index)=>sum+Math.max(0,point.elevationMetres-longStage.profilePoints[index].elevationMetres),0)
   const descent=longStage.profilePoints.slice(1).reduce((sum,point,index)=>sum+Math.max(0,longStage.profilePoints[index].elevationMetres-point.elevationMetres),0)
   assert.equal(calculateStageProfileCategory(longStage).category,'mountain');assert.ok(ascent>=3500&&descent>=3000)
   assert.ok(wetCobbleSlices>0&&new Set(allSlices.map((slice:any)=>slice.sourceWeatherSnapshotId)).size>=3)
   assert.equal(longReceipt.classification.length,150);assert.equal(auditCombinedFullScaleReceipt(longEvidence,longReceipt),true)
   console.log(`INFO BK6 mountain profile points=${longStage.profilePoints.map(point=>`${point.kilometre}km:${point.elevationMetres}m`).join(',')} ascent=${ascent}m descent=${descent}m`)
  }
  console.log(`INFO BK6 ${distanceKm}km metrics: generationMs=${generationMs.toFixed(1)} auditPlusMandatoryReplayMs=${auditReplayMs.toFixed(1)} replayOnlyMs=${replayOnlyMs.toFixed(1)} receiptJsonBytes=${receiptBytes} projectedLegacyExpandedReceiptBytes=${legacyExpandedReceiptBytes} expandedWorkloadArraysBytes=${expandedWorkloadBytes} compactWorkloadArraysBytes=${workloadExpansion.compactBytes} duplicatedPhysicalEvidenceBytes=${expandedWorkloadBytes-workloadExpansion.compactBytes} workloadArrayTreeBytes=${workloadBytes} receiptBytesSavedByCompactWorkloadRefs=${legacyExpandedReceiptBytes-receiptBytes} heapAfterGenerationMiB=${(afterGeneration.heapUsed/1048576).toFixed(1)} heapAfterAuditMiB=${(afterAudit.heapUsed/1048576).toFixed(1)} rssAfterGenerationMiB=${(afterGeneration.rss/1048576).toFixed(1)} rssAfterAuditMiB=${(afterAudit.rss/1048576).toFixed(1)} expandedLegacyEchelonSectionBytes=${expandedEchelonBytes} compactReferenceSectionBytes=${serializedJsonUtf8ByteLength(longReceipt.echelonTicks)}`)
 console.log(`INFO BK6 ${distanceKm}km work counters: generationSimulations=${generationSimulationMetrics.physicalSimulationInvocations} generationFullScaleRuns=${generationSimulationMetrics.fullScaleRunnerInvocations} generationHashValues=${generationHashMetrics.hashValueCalls} generationCanonicalPasses=${generationHashMetrics.canonicalTraversalPasses} generationReceiptHashes=${generationHashMetrics.fullScaleReceiptHashOperations} auditSimulations=${auditSimulationMetrics.physicalSimulationInvocations} auditFullScaleRuns=${auditSimulationMetrics.fullScaleRunnerInvocations} auditHashValues=${auditHashMetrics.hashValueCalls} auditCanonicalPasses=${auditHashMetrics.canonicalTraversalPasses} auditReceiptHashes=${auditHashMetrics.fullScaleReceiptHashOperations} replaySimulations=${replaySimulationMetrics.physicalSimulationInvocations} replayFullScaleRuns=${replaySimulationMetrics.fullScaleRunnerInvocations} replayHashValues=${replayHashMetrics.hashValueCalls}`)
  console.log(`PASS ${distanceKm>=150?`full-distance ${riderCount} riders/${distanceKm} km`:distanceKm===100?'3/4 100 km':'profile'} synthetic stage complete with full independent audit and deterministic replay`)
  if(args.includes('--bl3-session-performance-100')){
   assert.equal(distanceKm,100);assert.equal(riderCount,100)
   const runToCheckpoint=(session:any,targetTicks:number)=>{
    while(session.getCurrentState().completedTicks<targetTicks){const done=session.getCurrentState().completedTicks
     session.advanceTicks(Math.min(16,targetTicks-done))}
   }
   const drain=(session:any)=>{while(!session.isComplete())session.advanceTicks(16);return session.finalize()}
   const checkpointTick=260,plainStart=performance.now(),plainSession=createCombinedFullScalePhysicsSession(longEvidence)
   runToCheckpoint(plainSession,checkpointTick)
   const plainCheckpointStart=performance.now(),plainCheckpoint=plainSession.createCheckpoint(),plainCheckpointMs=performance.now()-plainCheckpointStart
   const plainCheckpointBytes=Buffer.byteLength(JSON.stringify(plainCheckpoint)),plainRestoreStart=performance.now()
   const plainRestored=restoreCombinedFullScalePhysicsSession(longEvidence,plainCheckpoint),plainRestoreMs=performance.now()-plainRestoreStart
   const plainSuffixStart=performance.now(),plainIncrementalReceipt=drain(plainRestored),plainSuffixMs=performance.now()-plainSuffixStart
   const plainIncrementalTotalMs=performance.now()-plainStart
   assert.deepEqual(plainIncrementalReceipt,longReceipt,'command-free incremental checkpoint continuation must preserve the complete ordinary receipt')
   const ownerByTeam=Object.fromEntries(longStage.teams.map((team,index)=>[team.teamId,uid(9500+index)]))
   const commandEvidence:CombinedFullScaleEvidence={...longEvidence,
    tacticalAuthority:{version:'043BL3C_synthetic_owner_map_v1',ownerByTeam},tacticalModel:BK6_DEFAULT_EFFORT_MODEL}
   const actor=longRiders[0],applicationTick=checkpointTick,command:BK6TacticalCommandSubmission={commandId:'bl3-session-perf-effort-0',
    raceId:longStage.raceId,stageId:longStage.stageId,ownerId:ownerByTeam[actor.teamId]!,teamId:actor.teamId!,riderId:actor.riderId,
    sequence:1,submittedTick:applicationTick,applicationTick,expectedRevision:applicationTick,
    requested:{expectedRevision:applicationTick,requestedTick:applicationTick,kind:'effort',payload:{level:'increased'}}}
   const commandStart=performance.now(),commandSession=createCombinedFullScalePhysicsSession(commandEvidence)
   runToCheckpoint(commandSession,applicationTick)
   assert.deepEqual(commandSession.submitTacticalCommand(command),{accepted:true,reason:null,revision:applicationTick})
   const commandCheckpointStart=performance.now(),commandCheckpoint=commandSession.createCheckpoint(),commandCheckpointMs=performance.now()-commandCheckpointStart
   const commandCheckpointBytes=Buffer.byteLength(JSON.stringify(commandCheckpoint)),commandRestoreStart=performance.now()
   const commandRestored=restoreCombinedFullScalePhysicsSession(commandEvidence,commandCheckpoint),commandRestoreMs=performance.now()-commandRestoreStart
   assert.ok(commandRestored.getTacticalCommandDecisions().some(row=>row.commandId===command.commandId&&row.status==='accepted'),
    'pending accepted command decision survives the checkpoint')
   const commandSuffixStart=performance.now(),commandReceipt=drain(commandRestored),commandSuffixMs=performance.now()-commandSuffixStart
   const commandGenerationTotalMs=performance.now()-commandStart
   assert.equal(commandReceipt.classification.length,100)
   assert.equal(commandReceipt.tacticalCommands?.records.length,1)
   assert.equal(commandRestored.getTacticalCommandDecisions().find(row=>row.commandId===command.commandId)?.status,'applied')
   const commandAuditStart=performance.now();assert.equal(auditCombinedFullScaleReceipt(commandEvidence,commandReceipt),true)
   const commandAuditAndMandatoryReplayMs=performance.now()-commandAuditStart
   const commandReplayStart=performance.now(),commandReplay=runCombinedFullScalePhysicalStage(commandEvidence,[command]),commandStandaloneReplayMs=performance.now()-commandReplayStart
   assert.deepEqual(commandReplay,commandReceipt,'command-driven deterministic replay must match the checkpoint-restored receipt exactly')
   console.log(`INFO BL3 100km incremental performance: riders=100 ticks=${commandReceipt.ticks.length} checkpointTick=${checkpointTick} `+
    `commandFreeTotalMs=${plainIncrementalTotalMs.toFixed(1)} commandFreeCheckpointMs=${plainCheckpointMs.toFixed(1)} `+
    `commandFreeRestoreMs=${plainRestoreMs.toFixed(1)} commandFreeSuffixFinalizeMs=${plainSuffixMs.toFixed(1)} commandFreeCheckpointBytes=${plainCheckpointBytes} `+
    `commandDrivenTotalMs=${commandGenerationTotalMs.toFixed(1)} commandDrivenCheckpointMs=${commandCheckpointMs.toFixed(1)} `+
    `commandDrivenRestoreMs=${commandRestoreMs.toFixed(1)} commandDrivenSuffixFinalizeMs=${commandSuffixMs.toFixed(1)} `+
    `commandDrivenCheckpointBytes=${commandCheckpointBytes} commandAuditAndMandatoryReplayMs=${commandAuditAndMandatoryReplayMs.toFixed(1)} `+
    `commandStandaloneReplayMs=${commandStandaloneReplayMs.toFixed(1)} commandRecords=${commandReceipt.tacticalCommands?.records.length} `+
    `decisionJournalEntries=${commandRestored.getTacticalCommandDecisions().length} rssMiB=${(process.memoryUsage().rss/1048576).toFixed(1)} `+
    `heapMiB=${(process.memoryUsage().heapUsed/1048576).toFixed(1)}`)
   console.log('PASS BL3 command-free and tactical 100 km incremental/checkpoint runs preserve baseline, independent audit and deterministic replay')
  }
}
await new Promise(resolve=>setTimeout(resolve,150));await rssSampler.terminate()
console.log(`INFO BK6 sampledPeakRssMiB=${Atomics.load(rssSamplerState,0).toFixed(1)} rssSampleIntervalMs=100 samples=${Atomics.load(rssSamplerState,1)}`)
