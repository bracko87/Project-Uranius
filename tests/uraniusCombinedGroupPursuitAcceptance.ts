import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_GROUP_PURSUIT_POLICY,auditCombinedGroupPursuitReceipt,runCombinedGroupPursuitPhysicalStage,verifyCombinedGroupPursuitReplay,type CombinedGroupPursuitEvidence,type CombinedSurfaceEvidence} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {createCanonicalHashedValue} from '../src/race-engine/simulation/canonicalSerialization'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const uuid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teamIds=[uuid(11),uuid(12)]
const riders:StageInput['riders']=Array.from({length:24},(_,i)=>({riderId:uuid(100+i),teamId:teamIds[i<12?0:1],riderName:`Fictional ${i}`,
 teamName:`Synthetic team ${i<12?'A':'B'}`,role:'domestique',...(i<4?{condition:{startingEnergy:95,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const}}:
  {condition:{startingEnergy:42,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const}}),attributes:{
 flat:i<4?35:82,sprint:i<4?32:78,climbing:i<4?98:38,stamina:i<4?50:74,resistance:i<4?50:75,recovery:i<4?75:72,
 acceleration:65,teamwork:70,timeTrial:68,raceIq:i<4?35:82}}))
const stage:StageInput={raceId:uuid(1),stageId:uuid(2),stageName:'Synthetic group pursuit',stageFormat:'road_race',distanceKm:6,seed:'bk2-group-pursuit',
 settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:teamIds.map(teamId=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:members[0].teamName,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}}),
 riders,profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},{kilometre:1.89,elevationMetres:893},{kilometre:3,elevationMetres:830},{kilometre:6,elevationMetres:830}],orders:[]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,
 minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:8,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},courseBearingSegments:[{fromKm:0,toKm:6,courseBearingDegrees:0}]}
const materialSegments:CombinedSurfaceEvidence['materialSegments']=[{fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1,toKm:1.6,surface:'severe_cobble'},
 {fromKm:1.6,toKm:1.89,surface:'moderate_cobble'},{fromKm:1.89,toKm:6,surface:'asphalt'}]
const roadGeometry:CombinedSurfaceEvidence['roadGeometry']=[{fromKm:0,toKm:1.6,cornerRadiusMeters:null},{fromKm:1.6,toKm:6,cornerRadiusMeters:10}]
const base:Omit<CombinedGroupPursuitEvidence,'weatherIntervals'|'wetnessIntervals'>={provenance:'synthetic_review_fixture',mode:'043BK2_combined_group_pursuit_v1',
 stage,openingWeather,materialSegments,roadGeometry,descendingCapabilities:riders.map((r,i)=>({riderId:r.riderId,score:i===4?0:95})),
 supply:Object.fromEntries(riders.map(r=>[r.riderId,1])),policy:COMBINED_GROUP_PURSUIT_POLICY}
const evidence:CombinedGroupPursuitEvidence={...base,weatherIntervals:[
 {id:'clear-start',fromSecond:0,condition:'clear',windSpeedKmh:8,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
 {id:'rain',fromSecond:180,condition:'rain',windSpeedKmh:18,windFromDegrees:90,averageTemperatureC:12,precipitationMm:5}],
 wetnessIntervals:[{id:'wet-start',fromSecond:0,surface:'wet'},{id:'saturated',fromSecond:190,surface:'saturated'},
  {id:'drying',fromSecond:250,surface:'dry'}]}

// Rejected modes cannot be smuggled in through BK1 evidence or arbitrary opening state.
assert.throws(()=>runCombinedGroupPursuitPhysicalStage({...evidence,mode:'043BK1_combined_surface_terrain_weather_v1'} as any),/043BK.2/)
assert.throws(()=>runCombinedGroupPursuitPhysicalStage({...evidence,policy:{...COMBINED_GROUP_PURSUIT_POLICY,maximumGroups:9}} as any),/policy/)
console.log('PASS 1/4 strict mode, frozen policy, common-start and unsupported-state admission')

const started=performance.now(),race=runCombinedGroupPursuitPhysicalStage(evidence),elapsed=performance.now()-started
assert.equal(auditCombinedGroupPursuitReceipt(evidence,race),true)
assert.equal(verifyCombinedGroupPursuitReplay(evidence,race),true)
assert.equal(race.classification.length,24)
assert.ok(race.ticks.some(t=>t.separations.length>0),'sustained cobble exposure and a positive constrained deficit should split the synthetic field')
assert.ok(race.ticks.some(t=>t.contacts.length>0),'the weaker cobble cohort should naturally pursue and rejoin on the following climb')
const allRows=race.ticks.flatMap(t=>t.groups)
assert.ok(allRows.some((g:any)=>g.groupId!=='g0'),'the dropped cohort must receive an independently simulated group identity')
assert.ok(allRows.every(g=>g.slices.every((s:any)=>s.riderIds.every((id:string)=>g.riderIds.includes(id)))))
assert.ok(race.classification.every(r=>Number.isFinite(r.finishTimeSeconds)&&Number.isFinite(r.energy)&&r.energy>=0))
assert.ok(race.ticks.every((t:any)=>t.groups.length<=8&&t.separations.length<=7&&t.contacts.length<=1))
const contactTick=race.ticks.find(t=>t.contacts.length>0)!,contact=contactTick.contacts[0]
const prefixRows=contactTick.groups.filter((g:any)=>g.groupId===contact.followerGroupId||g.groupId===contact.targetGroupId)
const mergedRow=contactTick.groups.find((g:any)=>g.groupId===contact.mergedGroupId)!
assert.equal(prefixRows.length,2);assert.ok(prefixRows.every((g:any)=>Math.abs(g.toSecond-contact.atSecond)<1e-8&&Math.abs(g.toKm-contact.atKm)<1e-8))
assert.equal(mergedRow.fromSecond,contact.atSecond);assert.equal(mergedRow.fromKm,contact.atKm)
assert.deepEqual(mergedRow.riderIds,contact.riderIds)
assert.ok(mergedRow.slices.length>0&&mergedRow.slices[0].seconds>0,'merged movement must recalculate a positive remainder without a zero-time slice')
assert.ok(mergedRow.riders.every((r:any)=>Number.isFinite(r.tickTerminalEnergy)&&r.tickTerminalEnergy>=0&&r.tickTerminalEnergy<=r.tickOpeningEnergy),
 'contact tick energy is aggregated across both memberships before one terminal reserve cap')
const separatedConditions=race.ticks.find((t:any)=>{const rows=t.groups.filter((g:any)=>g.groupId==='g0'||g.groupId.includes(':cobble:'));return rows.length===2&&
 new Set(rows.map((g:any)=>g.slices.map((s:any)=>s.materialSurface).join(','))).size>1})
assert.ok(separatedConditions,
 'the simultaneous groups must physically occupy different material conditions')
const wetSlices=race.ticks.flatMap((t:any)=>t.groups.flatMap((g:any)=>g.slices))
assert.ok(wetSlices.some((s:any)=>Math.abs(s.weather.toSecond-190)<1e-8)&&wetSlices.some((s:any)=>Math.abs(s.weather.fromSecond-190)<1e-8&&s.wetnessIntervalId==='saturated'),
 'the exact wetness transition inside simulation ticks must create a physical movement boundary')
console.log('PASS 2/4 24-rider mixed-surface/weather race, physical cobble split, independent group movement and fractional conditions')
console.log(`PASS BK2 physical multi-group race: ticks=${race.ticks.length}, groups=${new Set(allRows.map(g=>g.groupId)).size}, splits=${race.ticks.flatMap(t=>t.separations).length}, contacts=${race.ticks.flatMap(t=>t.contacts).length}, contact=${contact.atSecond.toFixed(6)}s/${contact.atKm.toFixed(9)}km, runtime=${elapsed.toFixed(1)}ms`)

// Matched no-catch control removes the restrictive front descender. The split
// remains physical, but the selected front target is never magically joined.
const noCatchEvidence={...evidence,descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:95}))}
const noCatch=runCombinedGroupPursuitPhysicalStage(noCatchEvidence)
assert.ok(noCatch.ticks.some(t=>t.separations.length>0));assert.equal(noCatch.ticks.flatMap(t=>t.contacts).length,0)
assert.ok(Math.max(...noCatch.classification.map(r=>r.finishTimeSeconds))>Math.min(...noCatch.classification.map(r=>r.finishTimeSeconds)))
assert.ok(noCatch.classification.some(r=>!Number.isInteger(r.finishTimeSeconds)),'independent trailing cohort should retain its fractional finish time')
assert.ok(noCatch.ticks.every(t=>t.groups.length<=COMBINED_GROUP_PURSUIT_POLICY.maximumGroups))
const tieredRiders=riders.map((r,i)=>i>=4&&i<8?{...r,attributes:{...r.attributes,flat:61,sprint:61,climbing:61,stamina:61,resistance:61,recovery:61,raceIq:61}}:r)
const multiGroupEvidence={...noCatchEvidence,stage:{...stage,riders:tieredRiders,profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:6,elevationMetres:900}]},
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt' as const},{fromKm:1,toKm:5.8,surface:'severe_cobble' as const},{fromKm:5.8,toKm:6,surface:'asphalt' as const}],
 roadGeometry:[{fromKm:0,toKm:6,cornerRadiusMeters:null}]}
const multiGroups=runCombinedGroupPursuitPhysicalStage(multiGroupEvidence),multiSplits=multiGroups.ticks.flatMap(t=>t.separations)
assert.equal(auditCombinedGroupPursuitReceipt(multiGroupEvidence,multiGroups),true)
assert.equal(multiSplits.length,2,'two independent sustained cobble separations must be witnessed')
assert.ok(new Set(multiSplits.map((s:any)=>s.droppedGroupId)).size===multiSplits.length)
assert.ok(multiGroups.ticks.every(t=>t.groups.length<=COMBINED_GROUP_PURSUIT_POLICY.maximumGroups))
assert.ok(multiGroups.ticks.flatMap(t=>t.contacts).length===0,'natural pursuit must not be forced when physical conditions do not close the gaps')
const noSplit=runCombinedGroupPursuitPhysicalStage({...evidence,materialSegments:[{fromKm:0,toKm:6,surface:'asphalt'}]})
assert.equal(noSplit.ticks.flatMap(t=>t.separations).length,0,'asphalt control must not trigger the cobble separation rule')
const lowReserveId=riders[0].riderId,lowReserveEvidence={...noCatchEvidence,stage:{...stage,riders:riders.map((r,i)=>i===0?
 {...r,condition:{startingEnergy:.001,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const}}:r)}}
const lowReserveRace=runCombinedGroupPursuitPhysicalStage(lowReserveEvidence)
assert.equal(lowReserveRace.terminalEnergy[lowReserveId],0)
const reserveRows=lowReserveRace.ticks.flatMap((t:any)=>t.groups.flatMap((g:any)=>g.riders.filter((r:any)=>r.riderId===lowReserveId)))
assert.ok(reserveRows.every((r:any,i:number)=>i===0||r.openingEnergy===reserveRows[i-1].energy),
 'the low reserve must remain strictly continuous through split and consecutive ticks')
const sportingPolicy={provenance:'synthetic_review_fixture' as const,groupGapSeconds:1,timeLimitPercent:10,sprintZoneKm:0,flatFinish:false},noIncidents:any[]=[]
assert.throws(()=>reviewSportingClassification({finish:{} as any,policy:sportingPolicy,incidents:noIncidents,
 expectedPolicySha256:carryoverDigest(sportingPolicy),expectedIncidentsSha256:carryoverDigest(noIncidents),
 integratedEvidence:{mode:'043BK2_combined_group_pursuit_v1',stage:evidence,expectedSha256:carryoverDigest(evidence),receipt:race,workloadAudit:true} as any}),
 /recognized, exclusive integrated mode/,'the actual BK2 receipt must remain excluded from sporting/accounting authority')
const tourRunIds=[uuid(901),uuid(902),uuid(903)],tourStageIds=[uuid(801),uuid(802),uuid(803)],tourDates=['2026-03-01','2026-03-02','2026-03-03']
const tourStages=tourStageIds.map((stageId,i)=>({input:{...stage,stageId,seed:`bk2-tour-${i}`},runId:tourRunIds[i],date:tourDates[i],difficultyCategory:1,
 weatherCancelled:false,context:{},policy:sportingPolicy,modifierRows:[],recovery:[],resourceRequests:[],
 integratedWeather:{mode:'043BK2_combined_group_pursuit_v1',receipt:race}}))
const firstSource={stageNumber:1,stageId:tourStageIds[0],runId:tourRunIds[0],date:tourDates[0],difficultyCategory:1}
const tourPacket={provenance:'synthetic_review_fixture',integratedWeather:true,firstSource,stages:tourStages,
 initialResources:[{resourceType:'supply',resourceId:'synthetic-bk2-supply',teamId:teamIds[0],quantity:0,stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null}]}
assert.throws(()=>reviewMultistagePhysicalTour({packet:tourPacket,expectedPacketSha256:carryoverDigest(tourPacket)}),
 /one recognized, exclusive integrated weather mode/,'the actual BK2 receipt must remain excluded from multistage/tour authority')
console.log(`INFO BK2 bounded multi-group control: groups=${new Set(multiGroups.ticks.flatMap(t=>t.groups.map((g:any)=>g.groupId))).size}, sequentialSplits=${multiSplits.length}, noCatchFinishSpan=${(Math.max(...noCatch.classification.map(r=>r.finishTimeSeconds))-Math.min(...noCatch.classification.map(r=>r.finishTimeSeconds))).toFixed(6)}s`)
console.log('PASS 3/4 exact natural catch/contact/remainder, no-catch control, asphalt no-split control and strict low-reserve carryover')

const altered=structuredClone(race) as any
altered.ticks[0].groups[0].slices[0].speedKmh+=.1
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,altered))
const rehash=(r:any)=>{r.hash=createCanonicalHashedValue({evidenceSha256:r.evidenceSha256,ticks:r.ticks,classification:r.classification,
 classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}).hash;return r}
const forgedWork=structuredClone(race) as any;forgedWork.ticks[0].groups[0].riders[0].workloadSlices[0].uncappedCost+=.25;rehash(forgedWork)
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,forgedWork),'rehashing must not authenticate altered workload')
const forgedMembership=structuredClone(race) as any,contactIndex=race.ticks.indexOf(contactTick)
forgedMembership.ticks[contactIndex].groups.find((g:any)=>g.groupId===contact.mergedGroupId).riderIds.pop();rehash(forgedMembership)
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,forgedMembership),'rehashing must not authenticate missing merged riders')
const forgedSplit=structuredClone(race) as any;forgedSplit.ticks.flatMap((t:any)=>t.separations)[0].paceDeficitsKmh[riders[0].riderId]+=1;rehash(forgedSplit)
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,forgedSplit),'rehashing must not authenticate forged individual pace deficits')
const forgedWeather=structuredClone(race) as any;forgedWeather.ticks[0].groups[0].slices[0].weather.speedMultiplier+=.01;rehash(forgedWeather)
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,forgedWeather),'rehashing must not authenticate a forged dynamic weather witness')
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,{...race,official:true} as any),/authority/)
const forgedContact=structuredClone(race) as any
forgedContact.ticks[contactIndex].contacts[0].atKm+=.01;rehash(forgedContact)
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,forgedContact),'rehashing must not authenticate a forged contact witness')
assert.equal(verifyCombinedGroupPursuitReplay(evidence,race),true)
console.log('PASS 4/4 independent source physics/workload audit, rehashed adversarial receipt rejection and strict deterministic replay')
