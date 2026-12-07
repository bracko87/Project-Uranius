import assert from 'node:assert/strict'
import { createCanonicalHashedValue, serializedJsonUtf8ByteLength } from '../src/race-engine/simulation/canonicalSerialization'
import {readCanonicalSerializationDiagnostics,resetCanonicalSerializationDiagnostics} from '../src/race-engine/simulation/canonicalSerialization'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,
 auditCombinedFullScaleReceipt,runCombinedFullScalePhysicalStage,type CombinedFullScaleEvidence} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {readCombinedPhysicalDiagnostics,resetCombinedPhysicalDiagnostics} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'

const args=process.argv.slice(2)
assert.ok(args.includes('--offline-only')&&args.every(x=>x==='--offline-only'||x==='--full-scale-admission'||x==='--full-distance-100'||x==='--profile-10km'))
const uid=(n:number)=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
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
const topologyStart=performance.now(),topologyReceipt=runCombinedFullScalePhysicalStage(topologyEvidence),topologyElapsed=performance.now()-topologyStart
assert.equal(auditCombinedFullScaleReceipt(topologyEvidence,topologyReceipt),true)
const rehashTopology=(r:any)=>{
 const digest={evidenceSha256:r.evidenceSha256,physicalMode:r.physicalMode,ticks:r.ticks,classification:r.classification,
  receiptVersion:r.receiptVersion,classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,
  ...(r.physicalMode==='bk4'?{incidentEvents:r.incidentEvents,equipmentAdjustments:r.equipmentAdjustments}:{}),
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 r.hash=createCanonicalHashedValue(digest).hash;return r
}
const topologySplitEvents=topologyReceipt.ticks.flatMap((t:any)=>t.separations)
const topologyContacts=topologyReceipt.ticks.flatMap((t:any)=>t.contacts)
assert.ok(topologySplitEvents.length>0,'BK6 admission must preserve natural physical group formation')
assert.ok(topologyContacts.length>0,'BK6 physical groups must pursue and contact through the accepted movement solver')
assert.ok(topologyReceipt.ticks.some((t:any)=>t.groups.length>=3),'the full-scale topology must retain multiple active physical groups')
assert.ok(topologyReceipt.ticks.every((t:any)=>t.groups.filter((g:any)=>!g.finished).length<=COMBINED_FULL_SCALE_POLICY.maximumActiveGroups))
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
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedContactReuse),/contact topology reuses|contact count/i,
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
const forgedReserve=rehashTopology(structuredClone(topologyReceipt) as any)
const reserveId=forgedReserve.classification[0].riderId
forgedReserve.classification[0].energy+=1;forgedReserve.terminalEnergy[reserveId]+=1
forgedReserve.classificationSha256=createCanonicalHashedValue(forgedReserve.classification).hash;rehashTopology(forgedReserve)
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedReserve),/terminal|energy|reserve|classification/i,
 'the independent audit must reject a rehashed internally consistent terminal-reserve forgery')
console.log(`INFO BK6 physical topology: splits=${topologySplitEvents.length}, contacts=${topologyContacts.length}, splitEdges=${topologySplitEvents.map((e:any)=>`${e.sourceGroupId}->${e.droppedGroupId}@${e.raceSecond}`).join('|')}, contactEdges=${topologyContacts.map((e:any)=>`${e.followerGroupId}->${e.targetGroupId}@${e.atSecond}`).join('|')}, activeGroups=${Math.max(...topologyReceipt.ticks.map((t:any)=>t.groups.filter((g:any)=>!g.finished).length))}, runtime=${topologyElapsed.toFixed(1)}ms`)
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
assert.ok(capSplitEvents.length>=7,'eight groups must be formed by at least seven witnessed physical separations')
assert.ok(capReceipt.ticks.every((t:any)=>t.groups.filter((g:any)=>!g.finished).length<=8),'the group cap must never be exceeded')
console.log(`INFO BK6 natural eight-group cap: riders=48, groups=${capMaxGroups}, splits=${capSplitEvents.length}, contacts=${capContacts.length}, multiContactTicks=${simultaneousContactTicks.length}, ticks=${capReceipt.ticks.length}, generation=${capGeneratedMs.toFixed(1)}ms, auditReplay=${capAuditedMs.toFixed(1)}ms`)
console.log('PASS 2/4 natural eight-group formation and deterministic cap under independent audit')

if(args.includes('--full-distance-100')||args.includes('--profile-10km')){
 const longBase=rosterEvidence(100),distanceKm=args.includes('--profile-10km')?10:100,scale=distanceKm/100
 const km=(value:number)=>value*scale,elevation=(value:number)=>250+(value-250)*scale,seconds=(value:number)=>value*scale
 const longRiders:StageInput['riders']=longBase.stage.riders.map((r,i)=>({...r,condition:{startingEnergy:62+(i%7)*5,
  fatigueBeforeStage:r.condition?.fatigueBeforeStage??0,morale:r.condition?.morale??50,availabilityStatus:r.condition?.availabilityStatus??'fit'},attributes:{
  flat:45+(i*17%51),sprint:40+(i*23%56),climbing:38+(i*19%58),stamina:48+(i*13%48),resistance:44+(i*29%53),
  recovery:42+(i*11%55),acceleration:40+(i*31%57),teamwork:45+(i*7%50),timeTrial:43+(i*37%54),raceIq:41+(i*41%58)}}))
 const longStage:StageInput={...longBase.stage,raceId:uid(940),stageId:uid(941),stageName:`BK6 synthetic ${distanceKm} km rolling mixed-surface profile`,distanceKm,riders:longRiders,
  settings:{...longBase.stage.settings,tickSeconds:30},profilePoints:[{kilometre:0,elevationMetres:elevation(250)},{kilometre:km(20),elevationMetres:elevation(450)},
   {kilometre:km(24),elevationMetres:elevation(430)},{kilometre:km(45),elevationMetres:elevation(180)},
   {kilometre:km(70),elevationMetres:elevation(560)},{kilometre:km(100),elevationMetres:elevation(300)}]}
 const longWeather:StageWeatherInput={...openingWeather,windSpeedKmh:12,
  directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
  courseBearingSegments:[{fromKm:0,toKm:km(20),courseBearingDegrees:0},{fromKm:km(20),toKm:km(45),courseBearingDegrees:90},
   {fromKm:km(45),toKm:km(70),courseBearingDegrees:180},{fromKm:km(70),toKm:distanceKm,courseBearingDegrees:270}]}
 const longEvidence:CombinedFullScaleEvidence={...longBase,stage:longStage,openingWeather:longWeather,
  weatherIntervals:[{id:'100km-calm',fromSecond:0,condition:'clear',windSpeedKmh:12,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
   {id:'100km-rain-crosswind',fromSecond:seconds(1800),condition:'rain',windSpeedKmh:28,windFromDegrees:90,averageTemperatureC:12,precipitationMm:5},
   {id:'100km-clearing',fromSecond:seconds(5400),condition:'clear',windSpeedKmh:8,windFromDegrees:180,averageTemperatureC:15,precipitationMm:0}],
  materialSegments:[{fromKm:0,toKm:km(20),surface:'asphalt'},{fromKm:km(20),toKm:km(24),surface:'moderate_cobble'},
   {fromKm:km(24),toKm:km(60),surface:'asphalt'},{fromKm:km(60),toKm:km(65),surface:'severe_cobble'},
   {fromKm:km(65),toKm:distanceKm,surface:'asphalt'}],
  roadGeometry:[{fromKm:0,toKm:km(20),cornerRadiusMeters:null},{fromKm:km(20),toKm:km(24),cornerRadiusMeters:22},
   {fromKm:km(24),toKm:km(60),cornerRadiusMeters:null},{fromKm:km(60),toKm:km(65),cornerRadiusMeters:16},
   {fromKm:km(65),toKm:distanceKm,cornerRadiusMeters:null}],
  wetnessIntervals:[{id:'100km-dry',fromSecond:0,surface:'dry'},{id:'100km-wet',fromSecond:seconds(1800),surface:'wet'},
   {id:'100km-saturated',fromSecond:seconds(2100),surface:'saturated'},{id:'100km-drying',fromSecond:seconds(5400),surface:'dry'}],
  descendingCapabilities:longStage.riders.map(r=>({riderId:r.riderId,score:r.attributes.climbing??r.attributes.stamina})),
  supply:Object.fromEntries(longStage.riders.map(r=>[r.riderId,1])),
  echelon:{...longBase.echelon,roadWidthSegments:[{fromKm:0,toKm:km(20),widthMeters:7},{fromKm:km(20),toKm:km(24),widthMeters:5},
   {fromKm:km(24),toKm:km(60),widthMeters:8},{fromKm:km(60),toKm:km(65),widthMeters:4.5},
   {fromKm:km(65),toKm:distanceKm,widthMeters:7}]}}
 resetCanonicalSerializationDiagnostics();resetCombinedPhysicalDiagnostics()
 const genStart=performance.now(),longReceipt=runCombinedFullScalePhysicalStage(longEvidence),generationMs=performance.now()-genStart
 const generationHashMetrics=readCanonicalSerializationDiagnostics()
 const generationSimulationMetrics=readCombinedPhysicalDiagnostics()
 console.log(`INFO BK6 ${distanceKm}km generation completed: ${generationMs.toFixed(1)}ms; receipt construction and independent audit pending`)
 const receiptBytes=serializedJsonUtf8ByteLength(longReceipt),afterGeneration=process.memoryUsage()
 const expandedEchelonBytes=serializedJsonUtf8ByteLength(expandedLegacyEchelonTimeline(longReceipt.ticks))
 resetCanonicalSerializationDiagnostics();resetCombinedPhysicalDiagnostics()
 const auditStart=performance.now();assert.equal(auditCombinedFullScaleReceipt(longEvidence,longReceipt),true);const auditReplayMs=performance.now()-auditStart
 const auditHashMetrics=readCanonicalSerializationDiagnostics()
 const auditSimulationMetrics=readCombinedPhysicalDiagnostics()
 const afterAudit=process.memoryUsage()
 resetCanonicalSerializationDiagnostics();resetCombinedPhysicalDiagnostics()
 const replayStart=performance.now(),replayOnly=runCombinedFullScalePhysicalStage(longEvidence),replayOnlyMs=performance.now()-replayStart
 const replayHashMetrics=readCanonicalSerializationDiagnostics(),replaySimulationMetrics=readCombinedPhysicalDiagnostics()
 assert.deepEqual(replayOnly,longReceipt,'standalone deterministic replay must exactly match the audited receipt')
 assert.equal(longReceipt.classification.length,100);assert.deepEqual(longReceipt.classification.map((r:any)=>r.rank),Array.from({length:100},(_,i)=>i+1))
 const splits=longReceipt.ticks.flatMap((t:any)=>t.separations),contacts=longReceipt.ticks.flatMap((t:any)=>t.contacts)
 console.log(`INFO BK6 ${distanceKm}km benchmark: riders=100 ticks=${longReceipt.ticks.length} slices=${longReceipt.ticks.reduce((n:number,t:any)=>n+t.groups.reduce((m:number,g:any)=>m+g.slices.length,0),0)} splits=${splits.length} contacts=${contacts.length} finishSpanSeconds=${longReceipt.classification.at(-1)!.finishTimeSeconds-longReceipt.classification[0].finishTimeSeconds}`)
 console.log(`INFO BK6 ${distanceKm}km metrics: generationMs=${generationMs.toFixed(1)} auditPlusMandatoryReplayMs=${auditReplayMs.toFixed(1)} replayOnlyMs=${replayOnlyMs.toFixed(1)} receiptJsonBytes=${receiptBytes} heapAfterGenerationMiB=${(afterGeneration.heapUsed/1048576).toFixed(1)} heapAfterAuditMiB=${(afterAudit.heapUsed/1048576).toFixed(1)} rssAfterGenerationMiB=${(afterGeneration.rss/1048576).toFixed(1)} rssAfterAuditMiB=${(afterAudit.rss/1048576).toFixed(1)} expandedLegacyEchelonSectionBytes=${expandedEchelonBytes} compactReferenceSectionBytes=${serializedJsonUtf8ByteLength(longReceipt.echelonTicks)}`)
 console.log(`INFO BK6 ${distanceKm}km work counters: generationSimulations=${generationSimulationMetrics.physicalSimulationInvocations} generationFullScaleRuns=${generationSimulationMetrics.fullScaleRunnerInvocations} generationHashValues=${generationHashMetrics.hashValueCalls} generationCanonicalPasses=${generationHashMetrics.canonicalTraversalPasses} generationReceiptHashes=${generationHashMetrics.fullScaleReceiptHashOperations} auditSimulations=${auditSimulationMetrics.physicalSimulationInvocations} auditFullScaleRuns=${auditSimulationMetrics.fullScaleRunnerInvocations} auditHashValues=${auditHashMetrics.hashValueCalls} auditCanonicalPasses=${auditHashMetrics.canonicalTraversalPasses} auditReceiptHashes=${auditHashMetrics.fullScaleReceiptHashOperations} replaySimulations=${replaySimulationMetrics.physicalSimulationInvocations} replayFullScaleRuns=${replaySimulationMetrics.fullScaleRunnerInvocations} replayHashValues=${replayHashMetrics.hashValueCalls}`)
 console.log(`PASS ${distanceKm===100?'3/4 100 km':'profile'} synthetic stage complete with full independent audit and deterministic replay`)
}
