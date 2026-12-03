import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_GROUP_PURSUIT_POLICY,auditCombinedGroupPursuitReceipt,runCombinedGroupPursuitPhysicalStage,solveCombinedGroupContactSeconds,verifyCombinedGroupPursuitReplay,type CombinedGroupPursuitEvidence,type CombinedSurfaceEvidence} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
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
function finishAtDistance(input:any,distanceKm:number){
 const points=input.stage.profilePoints as Array<{kilometre:number;elevationMetres:number}>
 let left=points[0],right=points.at(-1)!
 for(let i=1;i<points.length;i++)if(points[i].kilometre>=distanceKm){left=points[i-1];right=points[i];break}
 const fraction=(distanceKm-left.kilometre)/(right.kilometre-left.kilometre)
 const elevation=left.elevationMetres+(right.elevationMetres-left.elevationMetres)*fraction
 const clip=(segments:any[])=>segments.map(s=>({...s,toKm:Math.min(s.toKm,distanceKm)})).filter(s=>s.toKm>s.fromKm)
 return {...input,stage:{...input.stage,distanceKm,profilePoints:[...points.filter(p=>p.kilometre<distanceKm),{kilometre:distanceKm,elevationMetres:elevation}]},
  materialSegments:clip(input.materialSegments),roadGeometry:clip(input.roadGeometry),
  openingWeather:{...input.openingWeather,courseBearingSegments:clip(input.openingWeather.courseBearingSegments)}}
}

// Rejected modes cannot be smuggled in through BK1 evidence or arbitrary opening state.
assert.throws(()=>runCombinedGroupPursuitPhysicalStage({...evidence,mode:'043BK1_combined_surface_terrain_weather_v1'} as any),/043BK.2/)
assert.throws(()=>runCombinedGroupPursuitPhysicalStage({...evidence,policy:{...COMBINED_GROUP_PURSUIT_POLICY,maximumGroups:9}} as any),/policy/)
assert.equal(COMBINED_GROUP_PURSUIT_POLICY.maximumGroups,3,'the current BK2 admission bound is explicitly narrowed to three active groups')
const exactBoundaryA=[{fromKm:0,speedKmh:36,seconds:.5},{fromKm:.005,speedKmh:36,seconds:.5}]
const exactBoundaryB=[{fromKm:.006,speedKmh:14.4,seconds:.5},{fromKm:.008,speedKmh:14.4,seconds:.5}]
assert.equal(solveCombinedGroupContactSeconds(exactBoundaryA,exactBoundaryB,1),1,'contact exactly at a shared temporal/spatial and tick-end boundary is retained')
assert.equal(solveCombinedGroupContactSeconds(exactBoundaryA,exactBoundaryB,.75),null,'fractional horizon before intersection rejects the unfinished near contact')
assert.equal(solveCombinedGroupContactSeconds(exactBoundaryA,[{fromKm:.006,speedKmh:14.4,seconds:.8}],1),null,
 'intersection after the shorter target trajectory finishes is outside the actual shared path interval')
assert.equal(solveCombinedGroupContactSeconds(exactBoundaryA,[{fromKm:.010000000001,speedKmh:0,seconds:1}],1),null,
 'a positive near-contact gap is not promoted to a physical intersection by tolerance')
assert.ok(Math.abs(solveCombinedGroupContactSeconds([{fromKm:0,speedKmh:36,seconds:1}],
 [{fromKm:.009,speedKmh:0,seconds:1}],1)!-.9)<1e-12,'fractional contact within the actual overlapping interval is solved exactly')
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
assert.ok(race.ticks.every((t:any)=>t.groups.length<=COMBINED_GROUP_PURSUIT_POLICY.maximumGroups&&t.separations.length<=2&&t.contacts.length<=1))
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
const nearFinishEvidence={...evidence,stage:{...stage,distanceKm:2.82,
 profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},
  {kilometre:1.89,elevationMetres:893},{kilometre:2.82,elevationMetres:830}]},
 openingWeather:{...openingWeather,courseBearingSegments:[{fromKm:0,toKm:2.82,courseBearingDegrees:0}]},
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt' as const},{fromKm:1,toKm:1.6,surface:'severe_cobble' as const},
  {fromKm:1.6,toKm:1.89,surface:'moderate_cobble' as const},{fromKm:1.89,toKm:2.82,surface:'asphalt' as const}],
 roadGeometry:[{fromKm:0,toKm:1.6,cornerRadiusMeters:null},{fromKm:1.6,toKm:2.82,cornerRadiusMeters:10}]}
const nearFinishRace=runCombinedGroupPursuitPhysicalStage(nearFinishEvidence),nearFinishContact=nearFinishRace.ticks.flatMap(t=>t.contacts)[0]
assert.ok(nearFinishContact&&nearFinishContact.atKm<nearFinishEvidence.stage.distanceKm,
 'contact before the actual finish remains eligible even when the groups’ unrevised movement would finish later in that tick')
assert.equal(auditCombinedGroupPursuitReceipt(nearFinishEvidence,nearFinishRace),true)
const nearFinishMerged=nearFinishRace.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.groupId===nearFinishContact.mergedGroupId)
assert.ok(nearFinishMerged&&nearFinishMerged.toKm>nearFinishContact.atKm,'the merged roster has positive physical movement after the catch')
const mergedFinishEvidence=finishAtDistance(nearFinishEvidence,(nearFinishMerged.toKm+nearFinishContact.atKm)/2)
const mergedFinishRace=runCombinedGroupPursuitPhysicalStage(mergedFinishEvidence)
const mergedFinishContact=mergedFinishRace.ticks.flatMap((t:any)=>t.contacts)[0]
assert.ok(mergedFinishContact,'the same physical groups still contact before the shorter finish line')
const mergedFinishRow=mergedFinishRace.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.groupId===mergedFinishContact.mergedGroupId)
assert.ok(mergedFinishRow?.finished,"a valid pre-finish contact can complete the merged group's race within that same world tick")
assert.equal(auditCombinedGroupPursuitReceipt(mergedFinishEvidence,mergedFinishRace),true)
const finishAtContactKm=nearFinishContact.atKm
const finishElevation=nearFinishEvidence.stage.profilePoints[3].elevationMetres+
 (nearFinishEvidence.stage.profilePoints[4].elevationMetres-nearFinishEvidence.stage.profilePoints[3].elevationMetres)*
 ((finishAtContactKm-nearFinishEvidence.stage.profilePoints[3].kilometre)/
  (nearFinishEvidence.stage.profilePoints[4].kilometre-nearFinishEvidence.stage.profilePoints[3].kilometre))
const finishBoundaryEvidence={...nearFinishEvidence,stage:{...nearFinishEvidence.stage,distanceKm:finishAtContactKm,
 profilePoints:[...nearFinishEvidence.stage.profilePoints.filter(p=>p.kilometre<finishAtContactKm),{kilometre:finishAtContactKm,elevationMetres:finishElevation}]},
 materialSegments:nearFinishEvidence.materialSegments.map(s=>({...s,toKm:Math.min(s.toKm,finishAtContactKm)})).filter(s=>s.toKm>s.fromKm),
 roadGeometry:nearFinishEvidence.roadGeometry.map(s=>({...s,toKm:Math.min(s.toKm,finishAtContactKm)})).filter(s=>s.toKm>s.fromKm),
 openingWeather:{...nearFinishEvidence.openingWeather,courseBearingSegments:nearFinishEvidence.openingWeather.courseBearingSegments.map(s=>({...s,toKm:Math.min(s.toKm,finishAtContactKm)})).filter(s=>s.toKm>s.fromKm)}}
const finishBoundaryRace=runCombinedGroupPursuitPhysicalStage(finishBoundaryEvidence)
assert.equal(finishBoundaryRace.ticks.flatMap(t=>t.contacts).length,0,'a path intersection exactly at the physical finish is not a group contact')
assert.equal(auditCombinedGroupPursuitReceipt(finishBoundaryEvidence,finishBoundaryRace),true)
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
const threeGroupRiders=tieredRiders.map((r,i)=>({...r,attributes:{...r.attributes,climbing:i<4?35:i<8?95:38}}))
const threeGroupEvidence={...multiGroupEvidence,stage:{...stage,riders:threeGroupRiders,
 profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},
  {kilometre:1.89,elevationMetres:893},{kilometre:3,elevationMetres:980},{kilometre:6,elevationMetres:980}]},
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt' as const},{fromKm:1,toKm:5.8,surface:'severe_cobble' as const},{fromKm:5.8,toKm:6,surface:'asphalt' as const}],
 roadGeometry:[{fromKm:0,toKm:1.6,cornerRadiusMeters:null},{fromKm:1.6,toKm:6,cornerRadiusMeters:10}],
 descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:95}))}
const threeStarted=performance.now(),threeGroupRace=runCombinedGroupPursuitPhysicalStage(threeGroupEvidence),threeElapsed=performance.now()-threeStarted
assert.equal(auditCombinedGroupPursuitReceipt(threeGroupEvidence,threeGroupRace),true)
const threeContactTick=threeGroupRace.ticks.find((t:any)=>t.contacts.length>0)!,threeContact=threeContactTick.contacts[0]
const contactOpeningRows=threeContactTick.groups.filter((g:any)=>Math.abs(g.fromSecond-threeContactTick.raceSecond)<1e-8)
assert.equal(contactOpeningRows.length,3,'two merging groups and one unaffected group are simultaneously active')
assert.equal(new Set(threeContactTick.groups.map((g:any)=>g.groupId)).size,threeContactTick.groups.length,'one group must have one row per chronological processing interval')
const unaffectedRow=threeContactTick.groups.find((g:any)=>![threeContact.followerGroupId,threeContact.targetGroupId,threeContact.mergedGroupId].includes(g.groupId))
assert.ok(unaffectedRow&&Math.abs(unaffectedRow.toSecond-(threeContactTick.raceSecond+threeContactTick.elapsedSeconds))<1e-8&&unaffectedRow.slices.length>0,
 'the third group continues independently through the contact tick exactly once')
const afterContactTick=threeGroupRace.ticks.find((t:any)=>Math.abs(t.raceSecond-(threeContactTick.raceSecond+threeContactTick.elapsedSeconds))<1e-8)!
const continuingThird=afterContactTick.groups.find((g:any)=>g.groupId===unaffectedRow.groupId)
assert.ok(continuingThird&&continuingThird.pursuitTargetGroupId===threeContact.mergedGroupId,
 'a surviving group target is deterministically redirected to the merged front group')
assert.ok(threeGroupRace.ticks.every((t:any)=>t.groups.filter((g:any)=>Math.abs(g.fromSecond-t.raceSecond)<1e-8).length<=3),
 'the narrowed three-active-group admission bound holds throughout the complete race')
const threeMergedRow=threeContactTick.groups.find((g:any)=>g.groupId===threeContact.mergedGroupId)!
assert.ok(threeMergedRow.toKm>Math.max(unaffectedRow.toKm,threeContact.atKm),'the unaffected cohort trails the merged group and the contact point')
const trailingFinishEvidence=finishAtDistance(threeGroupEvidence,(threeMergedRow.toKm+Math.max(unaffectedRow.toKm,threeContact.atKm))/2)
const trailingFinishRace=runCombinedGroupPursuitPhysicalStage(trailingFinishEvidence)
const trailingContactTick=trailingFinishRace.ticks.find((t:any)=>t.contacts.length>0)
assert.ok(trailingContactTick,'shortening the finish after the contact and before the trailing cohort preserves physical pursuit')
const trailingContact=trailingContactTick.contacts[0]
const finishedMerged=trailingContactTick.groups.find((g:any)=>g.groupId===trailingContact.mergedGroupId)!
const stillTrailing=trailingContactTick.groups.find((g:any)=>g.groupId===unaffectedRow.groupId)
assert.ok(finishedMerged.finished&&stillTrailing&&!stillTrailing.finished,
 'the merged group finishes during the contact tick while the unaffected trailing group continues to the next tick')
assert.equal(auditCombinedGroupPursuitReceipt(trailingFinishEvidence,trailingFinishRace),true)
const exactBoundaryEvidence={...threeGroupEvidence,weatherIntervals:[{...threeGroupEvidence.weatherIntervals[0]},
 {...threeGroupEvidence.weatherIntervals[1],fromSecond:109.28813460018637}]}
const exactBoundaryRace=runCombinedGroupPursuitPhysicalStage(exactBoundaryEvidence)
const exactBoundaryTick=exactBoundaryRace.ticks.find((t:any)=>t.contacts.length>0)!,exactBoundaryContact=exactBoundaryTick.contacts[0]
assert.equal(exactBoundaryContact.atSecond,300,'natural physical paths meet exactly at the 300-second tick boundary')
assert.equal(exactBoundaryTick.raceSecond+exactBoundaryTick.elapsedSeconds,300)
assert.equal(exactBoundaryTick.groups.some((g:any)=>g.groupId===exactBoundaryContact.mergedGroupId),false,
 'tick-end contact has no zero-duration merged row')
const boundaryContinuation=exactBoundaryRace.ticks.find((t:any)=>t.raceSecond===300)!.groups.find((g:any)=>g.groupId===exactBoundaryContact.mergedGroupId)
assert.ok(boundaryContinuation&&boundaryContinuation.fromSecond===300&&boundaryContinuation.fromKm===exactBoundaryContact.atKm&&
 boundaryContinuation.slices.length>0&&boundaryContinuation.slices[0].seconds>0&&boundaryContinuation.pursuitTargetGroupId===null,
 'the physically merged group starts with positive movement at the next tick opening')
assert.equal(auditCombinedGroupPursuitReceipt(exactBoundaryEvidence,exactBoundaryRace),true)
console.log(`INFO BK2 unaffected-group contact fixture: ticks=${threeGroupRace.ticks.length}, splits=${threeGroupRace.ticks.flatMap((t:any)=>t.separations).length}, activeAtContact=${contactOpeningRows.length}, runtime=${threeElapsed.toFixed(1)}ms`)
assert.equal(auditCombinedGroupPursuitReceipt(multiGroupEvidence,multiGroups),true)
assert.equal(multiSplits.length,2,'two independent sustained cobble separations must be witnessed')
assert.ok(new Set(multiSplits.map((s:any)=>s.droppedGroupId)).size===multiSplits.length)
assert.ok(multiGroups.ticks.every(t=>t.groups.length<=COMBINED_GROUP_PURSUIT_POLICY.maximumGroups))
assert.ok(multiGroups.ticks.flatMap(t=>t.contacts).length===0,'natural pursuit must not be forced when physical conditions do not close the gaps')
const noSplit=runCombinedGroupPursuitPhysicalStage({...evidence,materialSegments:[{fromKm:0,toKm:6,surface:'asphalt'}]})
assert.equal(noSplit.ticks.flatMap(t=>t.separations).length,0,'asphalt control must not trigger the cobble separation rule')
const resetExposure=runCombinedGroupPursuitPhysicalStage({...evidence,materialSegments:[
 {fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1,toKm:1.1,surface:'severe_cobble'},
 {fromKm:1.1,toKm:1.2,surface:'asphalt'},{fromKm:1.2,toKm:1.3,surface:'severe_cobble'},
 {fromKm:1.3,toKm:6,surface:'asphalt'}]})
assert.equal(resetExposure.ticks.flatMap(t=>t.separations).length,0,'asphalt must reset separated sub-threshold cobble exposure sectors')
const shortSector=runCombinedGroupPursuitPhysicalStage({...evidence,materialSegments:[
 {fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1,toKm:1.03,surface:'severe_cobble'},{fromKm:1.03,toKm:6,surface:'asphalt'}]})
assert.equal(shortSector.ticks.flatMap(t=>t.separations).length,0,'a cobble sector shorter than the exposure threshold must not split')
const bindingCapEvidence={...evidence,
 stage:{...stage,profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},
  {kilometre:1.89,elevationMetres:893},{kilometre:3,elevationMetres:830},{kilometre:6,elevationMetres:830}]},
 materialSegments:[{fromKm:0,toKm:1.89,surface:'asphalt' as const},{fromKm:1.89,toKm:3,surface:'moderate_cobble' as const},{fromKm:3,toKm:6,surface:'asphalt' as const}],
 roadGeometry:[{fromKm:0,toKm:1.89,cornerRadiusMeters:null},{fromKm:1.89,toKm:3,cornerRadiusMeters:5},{fromKm:3,toKm:6,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'saturated-all-course',fromSecond:0,surface:'saturated' as const}]}
const bindingCap=runCombinedGroupPursuitPhysicalStage(bindingCapEvidence)
assert.equal(bindingCap.ticks.flatMap(t=>t.separations).length,0,'identical binding maximum-speed constraints prevent nominal suitability deficits from creating a split')
assert.ok(bindingCap.ticks.flatMap((t:any)=>t.groups.flatMap((g:any)=>g.slices)).some((s:any)=>
 s.roadConstraint.groupSpeedCapKmh<s.terrainAppliedSpeedKmh*s.cobbledGroupSpeedFactor*s.weather.speedMultiplier&&
 Math.abs(s.speedKmh-s.roadConstraint.groupSpeedCapKmh)<1e-8),
 'the cap control must demonstrate that shared wet-road traction, rather than a nonbinding nominal cap, limits both cohorts')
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
const duplicateUnaffected=structuredClone(threeGroupRace) as any
const duplicateTick=duplicateUnaffected.ticks.find((t:any)=>t.contacts.length>0),duplicateEvent=duplicateTick.contacts[0]
const unaffected=duplicateTick.groups.find((g:any)=>![duplicateEvent.followerGroupId,duplicateEvent.targetGroupId,duplicateEvent.mergedGroupId].includes(g.groupId))
duplicateTick.groups.push(structuredClone(unaffected));rehash(duplicateUnaffected)
assert.throws(()=>auditCombinedGroupPursuitReceipt(threeGroupEvidence,duplicateUnaffected),/processed more than once/,
 'the independent audit rejects duplicate processing of the third active group even after outer receipt rehash')
const forgedTarget=structuredClone(threeGroupRace) as any;forgedTarget.ticks[0].groups[0].pursuitTargetGroupId='ghost-target';rehash(forgedTarget)
assert.throws(()=>auditCombinedGroupPursuitReceipt(threeGroupEvidence,forgedTarget),/pursuit target/,'unknown pursuit target is independently rejected')
const missingChronology=structuredClone(threeGroupRace) as any,coverageTick=missingChronology.ticks.find((t:any)=>t.groups.some((g:any)=>g.slices.length>1))
const coverageRow=coverageTick.groups.find((g:any)=>g.slices.length>1)
const removedSlice=coverageRow.slices.pop();coverageRow.riders.forEach((w:any)=>w.workloadSlices.pop())
void removedSlice;rehash(missingChronology)
assert.throws(()=>auditCombinedGroupPursuitReceipt(threeGroupEvidence,missingChronology),/coverage|chronological|complete tick/,
 'missing slice coverage is rejected independently after recomputing the receipt hash')
const forgedSurfaceWork=structuredClone(threeGroupRace) as any
const surfaceRow=forgedSurfaceWork.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.slices.some((s:any)=>Object.keys(s.surfaceEnergyMultiplierByRider).length>1))
const surfaceSlice=surfaceRow.slices[0],surfaceRider=surfaceRow.riderIds[0]
const previousMultiplier=surfaceSlice.surfaceEnergyMultiplierByRider[surfaceRider],surfaceWork=surfaceRow.riders.find((w:any)=>w.riderId===surfaceRider)
surfaceSlice.surfaceEnergyMultiplierByRider[surfaceRider]+=.01
surfaceWork.workloadSlices[0].uncappedCost*=surfaceSlice.surfaceEnergyMultiplierByRider[surfaceRider]/previousMultiplier
rehash(forgedSurfaceWork)
assert.throws(()=>auditCombinedGroupPursuitReceipt(threeGroupEvidence,forgedSurfaceWork),/surface workload multiplier/,
 'forged individual cobble workload factors are rejected by independent coefficient reconstruction')
const forgedReserve=structuredClone(threeGroupRace) as any,firstClassified=forgedReserve.classification[0]
firstClassified.energy+=1;forgedReserve.classificationSha256=createCanonicalHashedValue(forgedReserve.classification).hash
forgedReserve.terminalEnergy[firstClassified.riderId]=firstClassified.energy;rehash(forgedReserve)
assert.throws(()=>auditCombinedGroupPursuitReceipt(threeGroupEvidence,forgedReserve),/classification|terminal reserve/,
 'mutually updated classification and terminal reserve cannot bypass path-energy reconciliation')
const prematureTick=structuredClone(race) as any
prematureTick.ticks[0].elapsedSeconds-=1;rehash(prematureTick)
assert.throws(()=>auditCombinedGroupPursuitReceipt(evidence,prematureTick),/duration|prematurely|coverage/,
 'rehashed premature tick termination is rejected even when later receipt data remains intact')
const finishedContinuation=structuredClone(trailingFinishRace) as any
const finishedContactIndex=finishedContinuation.ticks.findIndex((t:any)=>t.contacts.length>0)
const finishedMergedId=finishedContinuation.ticks[finishedContactIndex].contacts[0].mergedGroupId
const finishedMergedRow=finishedContinuation.ticks[finishedContactIndex].groups.find((g:any)=>g.groupId===finishedMergedId)
const nextTrailingTick=finishedContinuation.ticks[finishedContactIndex+1]
assert.ok(finishedMergedRow?.finished&&nextTrailingTick,'finish-during-contact fixture has a later tick for the independent trailing group')
nextTrailingTick.groups.push(structuredClone(finishedMergedRow));rehash(finishedContinuation)
assert.throws(()=>auditCombinedGroupPursuitReceipt(trailingFinishEvidence,finishedContinuation),/active opening group|unexpected group|chronological/,
 'a rehashed continuation of a rider group that already finished is rejected')
const forgedContactTerminal=structuredClone(mergedFinishRace) as any
forgedContactTerminal.classification[0].energy+=1
forgedContactTerminal.terminalEnergy[forgedContactTerminal.classification[0].riderId]=forgedContactTerminal.classification[0].energy
forgedContactTerminal.classificationSha256=createCanonicalHashedValue(forgedContactTerminal.classification).hash;rehash(forgedContactTerminal)
assert.throws(()=>auditCombinedGroupPursuitReceipt(mergedFinishEvidence,forgedContactTerminal),/classification|terminal reserve|energy/,
 'a rehashed forged terminal energy after a finish-during-contact cannot alter classification')
const unsupportedContactTopology=structuredClone(threeGroupRace) as any
const unsupportedContactTick=unsupportedContactTopology.ticks.find((t:any)=>t.contacts.length>0)
unsupportedContactTick.contacts.push(structuredClone(unsupportedContactTick.contacts[0]));rehash(unsupportedContactTopology)
assert.throws(()=>auditCombinedGroupPursuitReceipt(threeGroupEvidence,unsupportedContactTopology),/topology/,
 'unsupported duplicate contact topology is refused before deterministic replay')
assert.equal(verifyCombinedGroupPursuitReplay(evidence,race),true)
console.log('PASS 4/4 independent source physics/workload audit, rehashed adversarial receipt rejection and strict deterministic replay')
