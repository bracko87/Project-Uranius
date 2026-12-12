import assert from 'node:assert/strict'
import { createCanonicalHashedValue } from '../src/race-engine/simulation/canonicalSerialization'
import { COMBINED_CROSSWIND_ECHELON_POLICY, COMBINED_FULL_SCALE_POLICY,
  COMBINED_INCIDENT_EQUIPMENT_POLICY, auditCombinedFullScaleReceipt, runCombinedFullScalePhysicalStage,
  readCombinedPhysicalDiagnostics, resetCombinedPhysicalDiagnostics,
  type CombinedFullScaleEvidence } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { DEFAULT_CROSSWIND_REVIEW_POLICY } from '../scripts/uranius-crosswind-separation-review'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { runDeterministicRoadRace } from '../src/race-engine/simulation/runDeterministicRoadRace'
import { createReplayStageModelFromSimulationOutput } from '../src/race-replay/createReplayStageModelFromSimulationOutput'
import { validateReplayStageModel } from '../src/race-replay/validateReplayStageModel'
import { createOfflineRaceIntegrationBridge, reconstructOfflineRaceIntegrationBridge,
  openOfflineRaceReplaySession, sampleOfflineRaceIntegrationBridge } from '../src/race-engine/integration/offlineRaceIntegrationBridge'

assert.deepEqual(process.argv.slice(2), ['--offline-only'])
const uid=(n:number)=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0')
function adjacentFloat(value:number,direction:-1|1){
 const bytes=new ArrayBuffer(8),view=new DataView(bytes);view.setFloat64(0,value,false)
 const bits=view.getBigUint64(0,false);view.setBigUint64(0,bits+BigInt(direction),false);return view.getFloat64(0,false)
}
function samplePositions(sample:any):Map<string,{groupId:string;km:number}>{
 const result=new Map<string,{groupId:string;km:number}>()
 for(const group of sample.groups as any[])for(const riderId of group.riderIds as string[])
  result.set(riderId,{groupId:group.groupId,km:group.distanceKm})
 return result
}
function assertExactBoundaryTriplet(session:{sample:(second:number)=>any},receipt:any,second:number,label:string){
 const before=session.sample(adjacentFloat(second,-1)),exact=session.sample(second),after=session.sample(adjacentFloat(second,1))
 for(const [sample,time] of [[before,adjacentFloat(second,-1)],[exact,second],[after,adjacentFloat(second,1)]] as const){
  const riderIds=sample.groups.flatMap((group:any)=>group.riderIds)
  assert.equal(new Set(riderIds).size,riderIds.length,`${label}: a rider must occur in only one group`)
  assert.equal(riderIds.length,receipt.classification.filter((row:any)=>row.finishTimeSeconds>time).length,
   `${label}: active timeline must conserve every unfinished rider at ${time}`)
 }
 const prior=samplePositions(before),at=samplePositions(exact),next=samplePositions(after)
 for(const [riderId,previous] of prior){const current=at.get(riderId);if(current)
  assert.ok(Math.abs(current.km-previous.km)<1e-8,`${label}: position continuity before/at for ${riderId}`)}
 for(const [riderId,current] of at){const following=next.get(riderId);if(following)
  assert.ok(Math.abs(following.km-current.km)<1e-8,`${label}: position continuity at/after for ${riderId}`)}
 return {before,exact,after}
}
const componentKinds=['frame','wheelset','tires','groupset','helmet','shoes'] as const
function makeEvidence(count:number,distanceKm:number,physicalMode:'bk3'|'bk4'='bk3'):CombinedFullScaleEvidence{
 const bk4=physicalMode==='bk4'
 const riders=Array.from({length:count},(_,i)=>{
  const cohort=i<4?0:i<8?1:2,flat=bk4?(i<2?94:i<9?82:44+(i%4)):cohort===0?35:cohort===1?61:82,
   climb=bk4?flat:cohort===0?35:cohort===1?95:38
  return {riderId:uid(1000+i),teamId:uid(i<Math.ceil(count/2)?10:11),riderName:`Synthetic rider ${i+1}`,
   teamName:`Synthetic team ${i<Math.ceil(count/2)?1:2}`,role:(i===0||i===Math.ceil(count/2)?'captain':'domestique') as 'captain'|'domestique',
   condition:{startingEnergy:bk4?(i<4?85:64):cohort===0?95:42,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
   attributes:{flat,sprint:flat,climbing:climb,stamina:bk4?flat:cohort===0?50:cohort===1?61:74,resistance:bk4?flat:cohort===0?50:cohort===1?61:75,
    recovery:bk4?flat:cohort===0?75:cohort===1?61:72,acceleration:bk4?flat:65,teamwork:bk4?flat:70,timeTrial:bk4?flat:68,raceIq:bk4?flat:cohort===0?35:cohort===1?61:82}}
 })
 const teamIds=[...new Set(riders.map(r=>r.teamId))]
 const stage={raceId:uid(1),stageId:uid(2),stageName:`043BL.1 synthetic ${physicalMode} fixture`,stageFormat:'road_race' as const,
  distanceKm,seed:`043BL1-${physicalMode}-${count}-${distanceKm}`,settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,
   maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:60},teams:teamIds.map((teamId,index)=>{
    const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:`Synthetic team ${index+1}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}
   }),riders,orders:[],profilePoints:distanceKm===1?[{kilometre:0,elevationMetres:100},{kilometre:distanceKm,elevationMetres:100}]:distanceKm===6?
   [{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},
    {kilometre:1.89,elevationMetres:893},{kilometre:3,elevationMetres:980},{kilometre:distanceKm,elevationMetres:980}]:
   [{kilometre:0,elevationMetres:300},{kilometre:2,elevationMetres:430},{kilometre:3.5,elevationMetres:690},
    {kilometre:5,elevationMetres:620},{kilometre:6.5,elevationMetres:510},{kilometre:distanceKm,elevationMetres:530}]}
 const windSegments=distanceKm===1?[{fromKm:0,toKm:distanceKm,courseBearingDegrees:0}]:distanceKm===6?[{fromKm:0,toKm:6,courseBearingDegrees:0}]:[
  {fromKm:0,toKm:2,courseBearingDegrees:0},{fromKm:2,toKm:4,courseBearingDegrees:90},
  {fromKm:4,toKm:6,courseBearingDegrees:180},{fromKm:6,toKm:distanceKm,courseBearingDegrees:270}]
 const common:any={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode,
  topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,openingWeather:{authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
   averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:distanceKm===6?8:0,precipitationMm:0,hostCity:null,countryCode:null,
   directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},courseBearingSegments:windSegments},
  weatherIntervals:distanceKm===6?[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:8,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
   {id:'rain',fromSecond:180,condition:'rain',windSpeedKmh:18,windFromDegrees:90,averageTemperatureC:12,precipitationMm:5}]:[
   {id:'dry-start',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
   {id:'rain',fromSecond:90,condition:'rain',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:12,precipitationMm:4},
   {id:'clearing',fromSecond:240,condition:'clear',windSpeedKmh:25,windFromDegrees:90,averageTemperatureC:16,precipitationMm:0}],
  materialSegments:distanceKm===1?[{fromKm:0,toKm:distanceKm,surface:'asphalt'}]:distanceKm===6?[{fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1,toKm:distanceKm,surface:'severe_cobble'}]:[
   {fromKm:0,toKm:2,surface:'asphalt'},{fromKm:2,toKm:3.5,surface:'severe_cobble'},{fromKm:3.5,toKm:5,surface:'moderate_cobble'},{fromKm:5,toKm:distanceKm,surface:'asphalt'}],
  roadGeometry:distanceKm===1?[{fromKm:0,toKm:distanceKm,cornerRadiusMeters:null}]:distanceKm===6?[{fromKm:0,toKm:1.6,cornerRadiusMeters:null},{fromKm:1.6,toKm:distanceKm,cornerRadiusMeters:10}]:[
   {fromKm:0,toKm:2,cornerRadiusMeters:null},{fromKm:2,toKm:4,cornerRadiusMeters:24},{fromKm:4,toKm:distanceKm,cornerRadiusMeters:null}],
  wetnessIntervals:distanceKm===6?[{id:'wet-start',fromSecond:0,surface:'wet'},{id:'saturated',fromSecond:190,surface:'saturated'},
   {id:'drying',fromSecond:250,surface:'dry'}]:[{id:'dry',fromSecond:0,surface:'dry'},{id:'wet',fromSecond:90,surface:'wet'},
   {id:'drying',fromSecond:300,surface:'dry'}],
  descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:72})),supply:Object.fromEntries(riders.map((r,i)=>[r.riderId,.92+(i%5)*.02])),
  crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8,minimumLateralWindKmh:18,requiredExposureSeconds:60,
   minimumCapabilityGap:8,minimumPaceDeficitKmh:.05,pursuitWindKmh:8},
  echelon:{roadWidthSegments:distanceKm===1?[{fromKm:0,toKm:distanceKm,widthMeters:6}]:distanceKm===6?[{fromKm:0,toKm:1.6,widthMeters:6},{fromKm:1.6,toKm:distanceKm,widthMeters:8}]:[
   {fromKm:0,toKm:1.5,widthMeters:.75},{fromKm:1.5,toKm:3,widthMeters:1},{fromKm:3,toKm:5.5,widthMeters:.75},{fromKm:5.5,toKm:distanceKm,widthMeters:1}],
   policy:{...DEFAULT_ECHELON_REVIEW_POLICY,rotationDurationSeconds:60,maximumShelteredRows:2}},
 }
 if(physicalMode==='bk3')return {...common,policy:COMBINED_CROSSWIND_ECHELON_POLICY} as CombinedFullScaleEvidence
 const equipment={provenance:'synthetic_review_fixture',terrainProfile:'mountain',rows:riders.map(r=>({riderId:r.riderId,teamId:r.teamId,
  equipmentStagePerformancePct:0,components:componentKinds.map(category=>({category,resourceId:`${r.riderId}-${category}`,conditionPercent:100}))}))}
 return {...common,policy:COMBINED_INCIDENT_EQUIPMENT_POLICY,equipment,incident:{provenance:'synthetic_review_fixture',incidentId:'bl1-controlled-repair',
  riderId:riders[0].riderId,helperRiderId:riders[1].teamId===riders[0].teamId?riders[1].riderId:riders.find(r=>r.teamId===riders[0].teamId&&r.riderId!==riders[0].riderId)!.riderId,
  onsetSecond:30,repairSeconds:120,energyLossPoints:4}} as CombinedFullScaleEvidence
}
function rehashReceipt(candidate:any){
 const digest={receiptVersion:candidate.receiptVersion,evidenceSha256:candidate.evidenceSha256,physicalMode:candidate.physicalMode,
  ticks:candidate.ticks,classification:candidate.classification,classificationSha256:candidate.classificationSha256,
  terminalEnergy:candidate.terminalEnergy,echelonTicks:candidate.echelonTicks,
  ...(candidate.physicalMode==='bk4'?{incidentEvents:candidate.incidentEvents,equipmentAdjustments:candidate.equipmentAdjustments}:{}),
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 candidate.hash=createCanonicalHashedValue(digest).hash;return candidate
}
function rehashProjection(candidate:any){const {projectionDigest:_digest,...body}=candidate;candidate.projectionDigest=createCanonicalHashedValue(body).hash;return candidate}

// A: exact source binding, offline authority and no legacy engine relabelling.
const singletonEvidence=makeEvidence(1,1),singletonReceipt=runCombinedFullScalePhysicalStage(singletonEvidence)
const singletonBridge=createOfflineRaceIntegrationBridge(singletonEvidence,singletonReceipt)
assert.equal(singletonBridge.identity.runId,null);assert.equal(singletonBridge.provisionalPhysicalClassification.rows.length,1)
assert.equal(singletonBridge.authority.liveCommandsAllowed,false);assert.equal(singletonBridge.identity.raceId,singletonEvidence.stage.raceId)
assert.equal(reconstructOfflineRaceIntegrationBridge(singletonEvidence,singletonReceipt,singletonBridge).projectionDigest,singletonBridge.projectionDigest)
assert.equal(sampleOfflineRaceIntegrationBridge(singletonEvidence,singletonReceipt,singletonBridge,.1).groups.length,1,
 'the versioned completed timeline supports a true singleton physical field without fabricating a second rider')
const legacyRider=singletonEvidence.stage.riders[0],legacyRiderB={...legacyRider,riderId:uid(9),teamId:uid(8),riderName:'Legacy synthetic rider B',teamName:'Legacy synthetic team B'}
const legacyStage={...singletonEvidence.stage,raceId:'043BL1-legacy-race',stageId:'043BL1-legacy-stage',seed:'043BL1-legacy-seed',
 riders:[legacyRider,legacyRiderB],teams:[{teamId:legacyRider.teamId,teamName:legacyRider.teamName,captainRiderId:legacyRider.riderId,riderIds:[legacyRider.riderId]},
  {teamId:legacyRiderB.teamId,teamName:legacyRiderB.teamName,captainRiderId:legacyRiderB.riderId,riderIds:[legacyRiderB.riderId]}]}
const legacyOutput=runDeterministicRoadRace(legacyStage),legacyReplay=createReplayStageModelFromSimulationOutput({stageInput:legacyStage,simulationOutput:legacyOutput})
assert.equal(legacyOutput.engineVersion,'race_engine_ts_v1');assert.equal(legacyReplay.contractVersion,'race_replay_view_model_v1')
assert.equal(validateReplayStageModel(legacyReplay).valid,true,'legacy replay adapter and frozen validator remain accepted')
assert.throws(()=>createOfflineRaceIntegrationBridge({...singletonEvidence,mode:'043BK3_combined_crosswind_echelon_v1'} as any,singletonReceipt),/synthetic BK6 evidence/)
assert.throws(()=>createOfflineRaceIntegrationBridge({...singletonEvidence,contactScheduling:'unknown'} as any,singletonReceipt),/unknown contact selector|BK6/)
console.log('PASS 1/4 bridge admission, exact source binding, singleton finish, legacy replay isolation and strict offline authority')

// B: previously accepted ordinary mass-start natural separation/contact shape.
const topologyEvidence=makeEvidence(24,6),topologyReceipt=runCombinedFullScalePhysicalStage(topologyEvidence)
assert.ok(topologyReceipt.ticks.some(t=>t.separations.length>0)&&topologyReceipt.ticks.some(t=>t.contacts.length>0),
 'the retained natural fixture must contain real separation and contact events')
const topologyBridge=createOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt)
const topologyReceiptBeforeProjectionMutation=JSON.stringify(topologyReceipt)
const isolatedEventProjection=createOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt) as any
const projectedSplit=isolatedEventProjection.timeline.events.find((event:any)=>event.kind==='split')
assert.ok(projectedSplit,'natural fixture has split event evidence')
projectedSplit.source.riderIds[0]='mutated-projection-only'
assert.equal(JSON.stringify(topologyReceipt),topologyReceiptBeforeProjectionMutation,'projected event source must not alias receipt objects')
const topologyContact=topologyReceipt.ticks.flatMap(t=>t.contacts)[0]
assert.ok(topologyBridge.timeline.events.some(event=>event.kind==='contact'&&event.raceSecond===topologyContact.atSecond&&event.kilometre===topologyContact.atKm))
assert.equal(topologyBridge.provisionalPhysicalClassification.rows.length,24)
assert.ok(topologyBridge.timeline.segments.some(segment=>segment.groupId===topologyContact.mergedGroupId))
const contactSample=sampleOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,topologyBridge,topologyContact.atSecond+0.001)
assert.ok(contactSample.groups.some(group=>group.groupId===topologyContact.mergedGroupId),'post-contact timeline samples use the surviving merged identity')
for(const row of topologyBridge.provisionalPhysicalClassification.rows)
 assert.equal(row.terminalEnergy,topologyReceipt.terminalEnergy[row.riderId])
resetCombinedPhysicalDiagnostics()
const topologySession=openOfflineRaceReplaySession(topologyEvidence,topologyReceipt,topologyBridge)
const diagnosticsAfterAdmission=readCombinedPhysicalDiagnostics()
assert.ok(diagnosticsAfterAdmission.physicalSimulationInvocations>0,'session admission runs the existing independently audited physical replay')
const topologyBoundaryTimes=[...topologyReceipt.ticks.flatMap(t=>t.separations.map((event:any)=>event.raceSecond)),
 ...topologyReceipt.ticks.flatMap(t=>t.contacts.map((event:any)=>event.atSecond))]
for(const boundary of topologyBoundaryTimes)assertExactBoundaryTriplet(topologySession,topologyReceipt,boundary,'BK3 split/contact')
for(let index=0;index<100;index++)topologySession.sample(index%2?topologyBridge.timeline.durationSeconds/3:topologyBridge.timeline.durationSeconds/2)
assert.deepEqual(readCombinedPhysicalDiagnostics(),diagnosticsAfterAdmission,
 'repeated session samples must not invoke audit or physical simulation after verified admission')
assert.equal(topologySession.sample(topologyContact.atSecond).groups.some((group:any)=>group.groupId===topologyContact.mergedGroupId),true,
 'the exact contact timestamp belongs to the post-contact merged group')
const mutableSourceCopy=structuredClone(topologyReceipt)
const isolatedSession=openOfflineRaceReplaySession(topologyEvidence,mutableSourceCopy,topologyBridge)
const isolatedSample=isolatedSession.sample(topologyBridge.timeline.durationSeconds/2)
const diagnosticsBeforeRepeatedPrivateSamples=readCombinedPhysicalDiagnostics()
mutableSourceCopy.ticks[0].groups[0].slices[0].fromKm+=.5
assert.deepEqual(isolatedSession.sample(topologyBridge.timeline.durationSeconds/2),isolatedSample,
 'session samples use a defensive private copy after verification admission')
assert.equal(Object.isFrozen(isolatedSample.groups),true)
assert.deepEqual(readCombinedPhysicalDiagnostics(),diagnosticsBeforeRepeatedPrivateSamples,
 'caller source mutation and repeated session sampling do not re-enter audit or simulation')
console.log(`PASS 2/4 natural mass-start group timeline and physical contact: riders=24 splits=${topologyReceipt.ticks.flatMap(t=>t.separations).length} contacts=${topologyReceipt.ticks.flatMap(t=>t.contacts).length}`)

// C: ordinary BK4 full-scale receipt with its real repair/helper lifecycle and fractional finish timing.
const bk4Evidence=makeEvidence(24,8,'bk4'),bk4Receipt=runCombinedFullScalePhysicalStage(bk4Evidence)
assert.equal(auditCombinedFullScaleReceipt(bk4Evidence,bk4Receipt),true)
const bk4Bridge=createOfflineRaceIntegrationBridge(bk4Evidence,bk4Receipt)
assert.ok(bk4Receipt.incidentEvents?.some(event=>event.kind==='helper_pickup')&&bk4Receipt.incidentEvents?.some(event=>event.kind==='parent_rejoin'))
assert.ok(bk4Receipt.classification.some(row=>!Number.isInteger(row.finishTimeSeconds)),'the repair fixture exercises fractional finish times')
assert.ok(bk4Bridge.timeline.events.some(event=>event.kind==='incident')&&bk4Bridge.timeline.events.some(event=>event.kind==='finish'))
const repair=bk4Receipt.incidentEvents!.find(event=>event.kind==='incident_onset')!
assert.ok(bk4Bridge.timeline.segments.some(segment=>segment.stationary&&segment.fromSecond<=repair.raceSecond&&segment.toSecond>repair.raceSecond))
assert.equal(bk4Bridge.provisionalPhysicalClassification.rows.length,24)
const bk4Session=openOfflineRaceReplaySession(bk4Evidence,bk4Receipt,bk4Bridge)
const incidentBoundaryEvents=bk4Receipt.incidentEvents!.filter(event=>['incident_onset','repair_complete','helper_pickup','parent_rejoin'].includes(event.kind))
for(const event of incidentBoundaryEvents)assertExactBoundaryTriplet(bk4Session,bk4Receipt,event.raceSecond,event.kind)
const fractionalFinish=bk4Receipt.classification.find(row=>!Number.isInteger(row.finishTimeSeconds))!
assertExactBoundaryTriplet(bk4Session,bk4Receipt,fractionalFinish.finishTimeSeconds,'fractional finish')
assert.equal(bk4Session.sample(fractionalFinish.finishTimeSeconds).groups.flatMap((group:any)=>group.riderIds).includes(fractionalFinish.riderId),false,
 'finished riders leave the active timeline at the exact fractional finish boundary')
const coincidentEvidence={...bk4Evidence,incident:{...bk4Evidence.incident!,onsetSecond:300}}
const coincidentReceipt=runCombinedFullScalePhysicalStage(coincidentEvidence)
const coincidentOnset=coincidentReceipt.incidentEvents!.find(event=>event.kind==='incident_onset')!
const coincidentSplit=coincidentReceipt.ticks.flatMap(tick=>tick.separations).find(event=>event.sourceGroupId===coincidentOnset.sourceGroupId&&
 Math.abs(event.raceSecond-coincidentOnset.raceSecond)<=1e-8)
assert.ok(coincidentSplit,'candidate overlaps the real synthetic BK4 split boundary')
assert.throws(()=>auditCombinedFullScaleReceipt(coincidentEvidence,coincidentReceipt),
 /incident onset must split the independently reconstructed common-start group/,
 'the engine audit currently refuses the coincident split/onset candidate, so it is not admitted as an ordinary audited receipt')
const tiedFinishTimes=new Set(bk4Bridge.timeline.events.filter(event=>event.kind==='finish').map(event=>event.raceSecond))
const tiedFinishTime=[...tiedFinishTimes].find(time=>bk4Bridge.timeline.events.filter(event=>event.kind==='finish'&&event.raceSecond===time).length>1)
assert.notEqual(tiedFinishTime,undefined,'the deterministic BK4 fixture must exercise equal-time event source ordering')
if(tiedFinishTime!==undefined){
 const timelineOrder=bk4Bridge.timeline.events.filter(event=>event.kind==='finish'&&event.raceSecond===tiedFinishTime).map((event:any)=>event.source.riderId)
 const classificationOrder=bk4Bridge.provisionalPhysicalClassification.rows.filter(row=>row.finishTimeSeconds===tiedFinishTime).map(row=>row.riderId)
 assert.deepEqual(timelineOrder,classificationOrder,'equal-time finish events retain source classification order')
}
console.log(`PASS 3/4 BK4 ordinary receipt repair/helper replay and fractional physical classification: incidents=${bk4Receipt.incidentEvents!.length}`)

// D: deterministic projection reconstruction and rehashed source/projection attacks.
assert.deepEqual(createOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt),topologyBridge)
const forgedProjection=structuredClone(topologyBridge) as any;forgedProjection.timeline.segments[0].fromKm+=.01;rehashProjection(forgedProjection)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,forgedProjection),/stored projection differs/)
const forgedTime=structuredClone(topologyBridge) as any;forgedTime.timeline.segments[0].fromSecond+=.01;rehashProjection(forgedTime)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,forgedTime),/stored projection differs/)
const missingGroup=structuredClone(topologyBridge) as any;missingGroup.timeline.segments.splice(0,1);rehashProjection(missingGroup)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,missingGroup),/stored projection differs/)
const duplicateGroup=structuredClone(topologyBridge) as any;duplicateGroup.timeline.segments.push(structuredClone(duplicateGroup.timeline.segments[0]));rehashProjection(duplicateGroup)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,duplicateGroup),/stored projection differs/)
const staleGroup=structuredClone(topologyBridge) as any;staleGroup.timeline.segments.at(-1).groupId='consumed-source-group';rehashProjection(staleGroup)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,staleGroup),/stored projection differs/)
const forgedClassification=structuredClone(topologyBridge) as any;forgedClassification.provisionalPhysicalClassification.rows[0].rank+=1;rehashProjection(forgedClassification)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,forgedClassification),/stored projection differs/)
const forgedFinish=structuredClone(topologyBridge) as any;forgedFinish.provisionalPhysicalClassification.rows[0].finishTimeSeconds+=1;rehashProjection(forgedFinish)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,forgedFinish),/stored projection differs/)
const forgedAuthority=structuredClone(topologyBridge) as any;forgedAuthority.authority.official=true;rehashProjection(forgedAuthority)
assert.throws(()=>reconstructOfflineRaceIntegrationBridge(topologyEvidence,topologyReceipt,forgedAuthority),/stored projection differs/)
const omittedContact=rehashReceipt(structuredClone(topologyReceipt) as any)
omittedContact.ticks.find((tick:any)=>tick.contacts.length).contacts=[];rehashReceipt(omittedContact)
assert.throws(()=>createOfflineRaceIntegrationBridge(topologyEvidence,omittedContact),/contact|chronology|replay|opening group/i)
const forgedReceipt=rehashReceipt(structuredClone(topologyReceipt) as any)
forgedReceipt.ticks.find((tick:any)=>tick.contacts.length).contacts[0].atKm+=.001;rehashReceipt(forgedReceipt)
assert.throws(()=>createOfflineRaceIntegrationBridge(topologyEvidence,forgedReceipt),/contact|digest|replay|chronology/i)
assert.throws(()=>createOfflineRaceIntegrationBridge(topologyEvidence,{...topologyReceipt,fabricatedLegacyState:{}} as any),/physical receipt has missing or unknown fields/)
const alteredIdentity={...topologyEvidence,stage:{...topologyEvidence.stage,raceId:uid(99)}}
assert.throws(()=>createOfflineRaceIntegrationBridge(alteredIdentity,topologyReceipt),/bound|evidence|receipt/i)
const controlledEnvelope:any={receiptVersion:'043BK6_controlled_contact_race_acceptance_v1',race:topologyReceipt}
assert.throws(()=>createOfflineRaceIntegrationBridge(topologyEvidence,controlledEnvelope),/ordinary BK6 physical receipt/)
console.log('PASS 4/4 deterministic projection reconstruction, rehashed projection/receipt forgery, identity and controlled-envelope refusal')
