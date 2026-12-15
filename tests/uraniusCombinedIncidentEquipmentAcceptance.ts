import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_INCIDENT_EQUIPMENT_POLICY,COMBINED_CROSSWIND_ECHELON_POLICY,
 auditCombinedIncidentEquipmentReceipt,runCombinedIncidentEquipmentPhysicalStage,
 COMBINED_FULL_SCALE_POLICY,auditCombinedFullScaleReceipt,runCombinedFullScalePhysicalStage,
 type CombinedIncidentEquipmentEvidence} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {calculateStageProfileCategory} from '../src/race-engine/simulation/stageProfileCategory'
import {createCanonicalHashedValue} from '../src/race-engine/simulation/canonicalSerialization'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const uid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),teams=[uid(11),uid(12)],distance=8
const riders:StageInput['riders']=Array.from({length:24},(_,i)=>{
 const strong=i===0||i===1
 const level=strong?94:i<9?82:44+(i%4)
 return {riderId:uid(100+i),teamId:teams[Math.floor(i/12)],riderName:`Synthetic rider ${i+1}`,
  teamName:`Synthetic team ${Math.floor(i/12)+1}`,role:i%12===0?'captain':'domestique',
  condition:{startingEnergy:i<4?85:64,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
  attributes:{flat:level,sprint:level,climbing:level,stamina:level,resistance:level,recovery:level,
   acceleration:level,teamwork:level,timeTrial:level,raceIq:level}}
})
const stage:StageInput={raceId:uid(1),stageId:uid(2),stageName:'043BK.4 synthetic mixed repair and pursuit',stageFormat:'road_race',distanceKm:distance,
 seed:'043BK4-fixed-synthetic-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:60},
 teams:teams.map((teamId,index)=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:`Synthetic team ${index+1}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}}),
 riders,profilePoints:[{kilometre:0,elevationMetres:300},{kilometre:2,elevationMetres:430},{kilometre:3.5,elevationMetres:690},
  {kilometre:5,elevationMetres:620},{kilometre:6.5,elevationMetres:510},{kilometre:distance,elevationMetres:530}],orders:[]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:2,courseBearingDegrees:0},{fromKm:2,toKm:4,courseBearingDegrees:90},
  {fromKm:4,toKm:6,courseBearingDegrees:180},{fromKm:6,toKm:distance,courseBearingDegrees:270}]}
const materialSegments:CombinedIncidentEquipmentEvidence['materialSegments']=[{fromKm:0,toKm:2,surface:'asphalt'},
 {fromKm:2,toKm:3.5,surface:'severe_cobble'},{fromKm:3.5,toKm:5,surface:'moderate_cobble'},{fromKm:5,toKm:distance,surface:'asphalt'}]
const roadGeometry:CombinedIncidentEquipmentEvidence['roadGeometry']=[{fromKm:0,toKm:2,cornerRadiusMeters:null},
 {fromKm:2,toKm:4,cornerRadiusMeters:24},{fromKm:4,toKm:distance,cornerRadiusMeters:null}]
const base={provenance:'synthetic_review_fixture' as const,stage,openingWeather,materialSegments,roadGeometry,
 weatherIntervals:[{id:'dry-start',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'rain',fromSecond:90,condition:'rain',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:12,precipitationMm:4},
 {id:'crosswind-clearing',fromSecond:240,condition:'clear',windSpeedKmh:25,windFromDegrees:90,averageTemperatureC:16,precipitationMm:0}],
 wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry' as const},{id:'wet',fromSecond:90,surface:'wet' as const},
  {id:'drying',fromSecond:300,surface:'dry' as const}],
 descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:72})),supply:Object.fromEntries(riders.map((r,i)=>[r.riderId,.92+(i%5)*.02])),
 crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,minimumLateralWindKmh:18,requiredExposureSeconds:60,
  minimumCapabilityGap:8,minimumPaceDeficitKmh:.05,pursuitWindKmh:8,maximumActiveGroups:3},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:1.5,widthMeters:.75},{fromKm:1.5,toKm:3,widthMeters:1},
  {fromKm:3,toKm:5.5,widthMeters:.75},{fromKm:5.5,toKm:distance,widthMeters:1}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY,
   rotationDurationSeconds:60,maximumShelteredRows:2}}}
const componentKinds=['frame','wheelset','tires','groupset','helmet','shoes'] as const
const equipment=(pct:number)=>({provenance:'synthetic_review_fixture' as const,
 terrainProfile:(calculateStageProfileCategory(stage).category==='flat'?'hilly':calculateStageProfileCategory(stage).category) as 'hilly'|'mountain'|'flat'|'cobbled',
 rows:riders.map(r=>({riderId:r.riderId,teamId:r.teamId,equipmentStagePerformancePct:pct,
  components:componentKinds.map(category=>({category,resourceId:`${r.riderId}-${category}`,conditionPercent:category==='tires'?90.1:100}))}))})
const evidence=(helper:boolean,pct=0):CombinedIncidentEquipmentEvidence=>({
 ...base,mode:'043BK4_combined_incident_equipment_v1',policy:COMBINED_INCIDENT_EQUIPMENT_POLICY,
 equipment:equipment(pct),incident:{provenance:'synthetic_review_fixture',incidentId:helper?'controlled-helped':'controlled-solo',
  riderId:riders[0].riderId,helperRiderId:helper?riders[1].riderId:null,onsetSecond:30,repairSeconds:120,energyLossPoints:4}})
function forge(receipt:any,mutate:(value:any)=>void){
 const candidate=structuredClone(receipt);mutate(candidate);const {evidence:_e,hash:_h,...value}=candidate
 candidate.hash=createCanonicalHashedValue(value).hash;return candidate
}

assert.equal(COMBINED_CROSSWIND_ECHELON_POLICY.id,'043BK3_combined_crosswind_echelon_v1')
assert.throws(()=>runCombinedIncidentEquipmentPhysicalStage({...evidence(true),mode:'043BK3_combined_crosswind_echelon_v1'} as any),/043BK.4/)
assert.throws(()=>runCombinedIncidentEquipmentPhysicalStage({...evidence(true),equipment:{...equipment(5),rows:equipment(5).rows.slice(1)}}),/complete frozen equipment/)
assert.throws(()=>runCombinedIncidentEquipmentPhysicalStage({...evidence(true),equipment:{...equipment(5),rows:equipment(5).rows.map((r,i)=>i? r:{...r,components:r.components.slice(1)})}}),/complete equipment row|six distinct equipment/)
assert.throws(()=>runCombinedIncidentEquipmentPhysicalStage({...evidence(true),equipment:{...equipment(5),rows:equipment(5).rows.map((r,i)=>i? r:{...r,equipmentStagePerformancePct:21})}}),/complete equipment row/)
assert.throws(()=>runCombinedIncidentEquipmentPhysicalStage({...evidence(true),incident:{...evidence(true).incident,repairSeconds:31}}),/tick-aligned controlled repair/)
assert.throws(()=>runCombinedIncidentEquipmentPhysicalStage({...evidence(true),incident:{...evidence(true).incident,helperRiderId:riders[12].riderId}}),/same-team optional helper/)
const playableBK4={...evidence(true),mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk4',topologyPolicy:COMBINED_FULL_SCALE_POLICY,
 crosswindPolicy:{...evidence(true).crosswindPolicy,maximumActiveGroups:COMBINED_FULL_SCALE_POLICY.maximumActiveGroups},
 equipment:{...equipment(0),rows:riders.map(r=>({riderId:r.riderId,teamId:r.teamId,equipmentStagePerformancePct:0,
  components:componentKinds.map(category=>({category,resourceId:`${r.riderId}-${category}`,conditionPercent:100}))}))},
 supply:Object.fromEntries(riders.map(r=>[r.riderId,.98])),playableTourState:{version:'uranius_playable_tour_resources_v1',
  provenance:'synthetic_review_fixture',equipmentPerformanceModel:'043AL_condition_scaled_road_skill_v1',
  equipmentPerformancePenaltyPctPerLostConditionPoint:.2,
  resourceOpeningByRider:Object.fromEntries(riders.map(r=>[r.riderId,{energyGelUnits:5,
   equipmentCondition:Object.fromEntries(componentKinds.map(category=>[category,100]))}]))}} as any
const playableBK4Receipt=runCombinedFullScalePhysicalStage(playableBK4)
assert.equal(auditCombinedFullScaleReceipt(playableBK4,playableBK4Receipt),true,
 'BK4 incident/equipment verification accepts BK6 tour wrapper inventory without leaking it into the strict BK4 schema')
const playableBK3=(conditionPercent:number)=>{
 const {equipment:_equipment,incident:_incident,mode:_mode,policy:_policy,...common}=evidence(true,0)
 return {...common,mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',topologyPolicy:COMBINED_FULL_SCALE_POLICY,
  policy:COMBINED_CROSSWIND_ECHELON_POLICY,
  crosswindPolicy:{...common.crosswindPolicy,maximumActiveGroups:COMBINED_FULL_SCALE_POLICY.maximumActiveGroups},
  supply:Object.fromEntries(riders.map(r=>[r.riderId,.98])),playableTourState:{version:'uranius_playable_tour_resources_v1',
   provenance:'synthetic_review_fixture',equipmentPerformanceModel:'043AL_condition_scaled_road_skill_v1',
   equipmentPerformancePenaltyPctPerLostConditionPoint:.2,
   resourceOpeningByRider:Object.fromEntries(riders.map(r=>[r.riderId,{energyGelUnits:5,
    equipmentCondition:Object.fromEntries(componentKinds.map(category=>[category,conditionPercent]))}]))}}
}
const pristineEquipment=playableBK3(100),wornEquipment=playableBK3(0)
const forgedEquipmentModel=playableBK3(100);forgedEquipmentModel.playableTourState.equipmentPerformancePenaltyPctPerLostConditionPoint=.3
assert.throws(()=>runCombinedFullScalePhysicalStage(forgedEquipmentModel as any),/frozen playable-tour resource state must exactly cover/)
const pristineEquipmentReceipt=runCombinedFullScalePhysicalStage(pristineEquipment as any)
const wornEquipmentReceipt=runCombinedFullScalePhysicalStage(wornEquipment as any)
assert.equal(auditCombinedFullScaleReceipt(pristineEquipment as any,pristineEquipmentReceipt),true)
assert.equal(auditCombinedFullScaleReceipt(wornEquipment as any,wornEquipmentReceipt),true)
assert.notDeepEqual(pristineEquipmentReceipt.ticks,wornEquipmentReceipt.ticks,
 'synthetic component wear changes canonical BK3 movement through the independently rederived 043AL capability adjustment')
console.log('PASS 1/4 explicit BK4 admission, complete 043AL equipment setup, bounded incident and same-team helper guards')

const started=performance.now(),race=runCombinedIncidentEquipmentPhysicalStage(evidence(true,5)),runtimeMs=performance.now()-started
const receiptBytes=Buffer.byteLength(JSON.stringify(race),'utf8')
const generatedHeapBytes=process.memoryUsage().heapUsed
const auditStarted=performance.now()
assert.equal(auditCombinedIncidentEquipmentReceipt(evidence(true,5),race),true)
const auditRuntimeMs=performance.now()-auditStarted
console.log(`INFO BK4 phase profile: generationMs=${runtimeMs.toFixed(1)} auditAndReplayMs=${auditRuntimeMs.toFixed(1)} receiptJsonBytes=${receiptBytes} heapAfterAuditMiB=${(process.memoryUsage().heapUsed/1048576).toFixed(1)} heapAfterGenerationMiB=${(generatedHeapBytes/1048576).toFixed(1)}`)
assert.equal(race.classification.length,24)
assert.ok(race.ticks.some(t=>t.incidentEvents?.some((x:any)=>x.kind==='incident_onset')))
assert.ok(race.ticks.some(t=>t.incidentEvents?.some((x:any)=>x.kind==='repair_complete')))
const onset=race.incidentEvents.find((x:any)=>x.kind==='incident_onset')
assert.equal(onset.energyBefore-onset.energyAfter,4)
assert.ok(race.ticks.some((t:any)=>t.groups.some((g:any)=>g.riderIds.includes(riders[0].riderId)&&g.slices.some((s:any)=>s.speedKmh===0&&s.fromKm===s.toKm))),
 'the affected rider is stationary for repair while other groups continue')
assert.ok(race.ticks.every(t=>t.groups.length<=4&&t.contacts.length<=1))
assert.ok(race.ticks.every(t=>t.groups.filter((g:any)=>g.fromSecond===t.raceSecond).length<=3),
 'the opening topology never exceeds three active groups, even with an unaffected third group')
assert.ok(race.classification.some((r:any)=>r.finishTimeSeconds>race.classification[0].finishTimeSeconds))
assert.ok(Object.values(race.equipmentAdjustments).some((n:any)=>n!==0))
assert.equal(race.equipmentAdjustments[riders[0].riderId],race.equipmentAdjustments[riders[1].riderId])
console.log(`INFO BK4 24-rider mixed mountain stage: ticks=${race.ticks.length}, slices=${race.ticks.reduce((n:number,t:any)=>n+t.groups.reduce((m:number,g:any)=>m+g.slices.length,0),0)}, incidentEvents=${race.incidentEvents.length}, runtime=${runtimeMs.toFixed(1)}ms`)
console.log('PASS 2/4 mixed terrain, wet cobbles, dynamic weather, stationary repair, equipment, continuing peloton and independent finishes')
const neutralEvidence=evidence(true,0),neutral=runCombinedIncidentEquipmentPhysicalStage(neutralEvidence)
assert.equal(auditCombinedIncidentEquipmentReceipt(neutralEvidence,neutral),true)
assert.ok(Object.values(neutral.equipmentAdjustments).every((n:any)=>n===0))
assert.notEqual(neutral.ticks[0].groups[0].slices[0].speedKmh,race.ticks[0].groups[0].slices[0].speedKmh,
 'the reviewed normalized road-skill adjustment affects pace once, while the neutral control remains unmodified')

const helperPickup=race.incidentEvents.find((x:any)=>x.kind==='helper_pickup')
const parentRejoin=race.incidentEvents.find((x:any)=>x.kind==='parent_rejoin')
assert.ok(helperPickup&&parentRejoin&&parentRejoin.raceSecond>helperPickup.raceSecond,
 'the helper pickup and parent rejoin occur in separate physical contacts')
assert.ok(race.ticks.some(t=>t.contacts.some((c:any)=>c.followerGroupId===helperPickup.affectedGroupId&&c.targetGroupId===helperPickup.helperGroupId)))
assert.ok(race.ticks.some(t=>t.contacts.some((c:any)=>c.followerGroupId===parentRejoin.affectedGroupId&&c.targetGroupId===parentRejoin.parentGroupId)))
assert.ok(race.ticks.some(t=>t.groups.some((g:any)=>g.riderIds.includes(riders[23].riderId)&&g.fromSecond>parentRejoin.raceSecond)),
 'unaffected riders continue after the incident group rejoins')
const noCatchEvidence={...evidence(false,0),incident:{...evidence(false,0).incident,riderId:riders[2].riderId,energyLossPoints:50}}
const noCatch=runCombinedIncidentEquipmentPhysicalStage(noCatchEvidence)
assert.equal(auditCombinedIncidentEquipmentReceipt(noCatchEvidence,noCatch),true)
assert.ok(!noCatch.incidentEvents.some((x:any)=>x.kind==='parent_rejoin')&&
 !noCatch.ticks.some(t=>t.contacts.some((c:any)=>c.riderIds.includes(riders[2].riderId))),
 'the depleted rider receives no forced contact and finishes independently')
assert.ok(noCatch.classification.find((r:any)=>r.riderId===riders[2].riderId)!.finishTimeSeconds>
 noCatch.classification.filter((r:any)=>r.riderId!==riders[2].riderId)[0].finishTimeSeconds)
console.log('PASS 3/4 natural helper pickup/rejoin and depleted no-catch control with independent trailing finish')

const forgedDebit=forge(race,(c)=>{const ev=c.incidentEvents.find((x:any)=>x.kind==='incident_onset');ev.energyLossPoints+=1;
 const t=c.ticks.find((x:any)=>x.raceSecond===ev.raceSecond);t.incidentEvents[0].energyLossPoints+=1})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(evidence(true,5),forgedDebit),/incident lifecycle|one-time debit|approved card/)
const forgedEquipment=forge(race,(c)=>{c.equipmentAdjustments[riders[0].riderId]+=.25})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(evidence(true,5),forgedEquipment),/frozen equipment/)
const omitted=forge(race,(c)=>{c.incidentEvents=c.incidentEvents.filter((x:any)=>x.kind!=='repair_complete')})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(evidence(true,5),omitted),/top-level incident ledger|incident lifecycle/)
const shelteredRepair=forge(race,(c)=>{const row=c.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.riderIds.includes(riders[0].riderId)&&g.slices.some((s:any)=>s.speedKmh===0));
 row.slices[0].echelonShelterMultiplierByRider[riders[0].riderId]=.9})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(evidence(true,5),shelteredRepair),/moving-echelon shelter|per-slice workload/)
const crosswindBase=evidence(false,5)
const crosswindEvidence:CombinedIncidentEquipmentEvidence={...crosswindBase,
 stage:{...crosswindBase.stage,distanceKm:20,settings:{...crosswindBase.stage.settings,minimumSpeedKmh:36,maximumSpeedKmh:60},
  riders:riders.map((r,i)=>({...r,condition:{startingEnergy:100,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
   attributes:{...r.attributes,flat:i<9?92:55,climbing:i<9?20:100,
    stamina:i<9?82:45,resistance:i<9?82:45,recovery:i<9?82:45,teamwork:i<9?82:45,timeTrial:i<9?82:45,raceIq:i<9?82:45}})),
  profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:10,elevationMetres:100},{kilometre:20,elevationMetres:1100}]},
 openingWeather:{...crosswindBase.openingWeather,windSpeedKmh:30,averageTemperatureC:20,minimumTemperatureC:20,maximumTemperatureC:20,
  directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:90},
  courseBearingSegments:[{fromKm:0,toKm:20,courseBearingDegrees:0}]},
 materialSegments:[{fromKm:0,toKm:20,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:20,cornerRadiusMeters:null}],
 weatherIntervals:[{id:'incident-crosswind',fromSecond:0,condition:'clear',windSpeedKmh:30,windFromDegrees:90,averageTemperatureC:20,precipitationMm:0},
  {id:'incident-wind-weakens',fromSecond:120,condition:'clear',windSpeedKmh:0,windFromDegrees:90,averageTemperatureC:20,precipitationMm:0}],
 wetnessIntervals:[{id:'crosswind-dry',fromSecond:0,surface:'dry'}],
 echelon:{roadWidthSegments:[{fromKm:0,toKm:20,widthMeters:.75}],policy:{...crosswindBase.echelon.policy,maximumShelteredRows:1}},
 equipment:{...crosswindBase.equipment,terrainProfile:calculateStageProfileCategory({
  ...crosswindBase.stage,distanceKm:20,profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:10,elevationMetres:100},{kilometre:20,elevationMetres:1100}]}).category},
 crosswindPolicy:{...crosswindBase.crosswindPolicy,minimumCapabilityGap:1,minimumPaceDeficitKmh:0,requiredExposureSeconds:90,pursuitWindKmh:8},
 incident:{...crosswindBase.incident,riderId:riders[0].riderId,onsetSecond:30,repairSeconds:60,energyLossPoints:4}}
const crosswindRace=runCombinedIncidentEquipmentPhysicalStage(crosswindEvidence)
assert.equal(auditCombinedIncidentEquipmentReceipt(crosswindEvidence,crosswindRace),true)
const incidentCrosswindSplit=crosswindRace.ticks.flatMap((t:any)=>t.separations.map((event:any)=>({tick:t,event})))
 .find((entry:any)=>entry.event.trigger==='crosswind')
assert.ok(incidentCrosswindSplit,'the controlled repair fixture must also produce a real crosswind separation')
const stationaryIncidentRows=crosswindRace.ticks.flatMap((t:any)=>t.groups).filter((g:any)=>g.riderIds.includes(crosswindEvidence.incident.riderId)&&
 g.slices.some((s:any)=>s.speedKmh===0&&s.weather.fromSecond>=30&&s.weather.fromSecond<120))
assert.ok(stationaryIncidentRows.some((g:any)=>g.crosswindExposureAfterByRider[crosswindEvidence.incident.riderId]>0),
 'the stationary incident rider continues accumulating crosswind exposure under the recorded local wind')
assert.ok(incidentCrosswindSplit.event.raceSecond>crosswindEvidence.incident.onsetSecond&&
 incidentCrosswindSplit.tick.groups.filter((g:any)=>g.fromSecond===incidentCrosswindSplit.tick.raceSecond).length<=3,
 'the incident/crosswind interaction stays chronological and within three active groups')
const affectedAfterSplit=crosswindRace.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.riderIds.includes(crosswindEvidence.incident.riderId)&&
 g.fromSecond>=incidentCrosswindSplit.event.raceSecond&&g.pursuitTargetGroupId!==null)
assert.ok(affectedAfterSplit&&affectedAfterSplit.pursuitTargetGroupId===incidentCrosswindSplit.event.sourceGroupId,
 'the incident rider keeps the retained front group as the authoritative pursuit target after its crosswind split')
const crosswindCatch=crosswindRace.ticks.flatMap((t:any)=>t.contacts).find((contact:any)=>
 contact.followerGroupId===incidentCrosswindSplit.event.droppedGroupId&&contact.targetGroupId===incidentCrosswindSplit.event.sourceGroupId)
assert.ok(crosswindCatch&&crosswindCatch.atSecond>120,
 'the other crosswind-separated group naturally rejoins its parent after weakening wind')
const targetAfterCrosswindMerge=crosswindRace.ticks.find((t:any)=>t.raceSecond>crosswindCatch.atSecond)?.groups
 .find((g:any)=>g.riderIds.includes(crosswindEvidence.incident.riderId))
assert.ok(targetAfterCrosswindMerge&&targetAfterCrosswindMerge.pursuitTargetGroupId===crosswindCatch.mergedGroupId,
 'the active incident rider target follows the physical parent-group merge alias')
const forgedExposure=forge(crosswindRace,(c)=>{const entry=c.ticks.flatMap((t:any)=>t.separations.map((event:any)=>({tick:t,event})))
 .find((x:any)=>x.event.trigger==='crosswind');const row=entry.tick.groups.find((g:any)=>g.groupId===entry.event.sourceGroupId)
 row.crosswindExposureAfterByRider[entry.event.riderIds[0]]+=1})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(crosswindEvidence,forgedExposure),/independent per-rider crosswind exposure/)
const forgedStationaryExposure=forge(crosswindRace,(c)=>{const row=c.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.riderIds.includes(crosswindEvidence.incident.riderId)&&
  g.slices.some((s:any)=>s.speedKmh===0&&s.weather.fromSecond>=30&&s.weather.fromSecond<120));row.crosswindExposureAfterByRider[crosswindEvidence.incident.riderId]+=.5})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(crosswindEvidence,forgedStationaryExposure),/independent per-rider crosswind exposure/)
const forgedCooldown=forge(crosswindRace,(c)=>{const entry=c.ticks.flatMap((t:any)=>t.separations.map((event:any)=>({tick:t,event})))
 .find((x:any)=>x.event.trigger==='crosswind');const next=c.ticks.find((t:any)=>t.raceSecond>entry.tick.raceSecond&&
  t.groups.some((g:any)=>g.groupId===entry.event.sourceGroupId&&g.fromSecond===t.raceSecond));
 const row=next.groups.find((g:any)=>g.groupId===entry.event.sourceGroupId&&g.fromSecond===next.raceSecond);row.crosswindCooldownUntilSecond+=30})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(crosswindEvidence,forgedCooldown),/split cooldown opening witness/)
const forgedDroppedRider=forge(crosswindRace,(c)=>{const ti=c.ticks.findIndex((t:any)=>t.separations.some((event:any)=>event.trigger==='crosswind'))
 const tick=c.ticks[ti],event=tick.separations.find((x:any)=>x.trigger==='crosswind'),row=tick.groups.find((g:any)=>g.groupId===event.sourceGroupId)
 const replacement=row.riderIds.find((id:string)=>!event.riderIds.includes(id));event.riderIds=[...event.riderIds.slice(1),replacement]
 const groupEvent=row.splitAfter;groupEvent.riderIds=[...event.riderIds]})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(crosswindEvidence,forgedDroppedRider),/dropped-rider cohort differs/)
const omittedCrosswind=forge(crosswindRace,(c)=>{const tick=c.ticks.find((t:any)=>t.separations.some((event:any)=>event.trigger==='crosswind'))
 tick.separations=tick.separations.filter((event:any)=>event.trigger!=='crosswind');
 for(const row of tick.groups)if(row.splitAfter?.trigger==='crosswind')row.splitAfter=null})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(crosswindEvidence,omittedCrosswind),/eligible crosswind\/cobble split event was omitted/)
const waitingHelperEvidence={...evidence(true,5),incident:{...evidence(true,5).incident,repairSeconds:300}}
const waitingHelperRace=runCombinedIncidentEquipmentPhysicalStage(waitingHelperEvidence)
assert.equal(auditCombinedIncidentEquipmentReceipt(waitingHelperEvidence,waitingHelperRace),true)
const helperId=waitingHelperEvidence.incident.helperRiderId
if(!helperId)throw Error('helper fixture unexpectedly has no helper rider')
const waitingHelperRows=waitingHelperRace.ticks.flatMap((t:any)=>t.groups).filter((g:any)=>g.riderIds.includes(helperId)&&
 g.slices.some((s:any)=>s.speedKmh===0&&s.weather.fromSecond>=240))
assert.ok(waitingHelperRows.some((g:any)=>g.crosswindExposureAfterByRider[helperId]>0),
 'a stationary waiting helper continues accumulating crosswind exposure under its recorded local wind')
const forgedWaitingHelperExposure=forge(waitingHelperRace,(c)=>{const row=c.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.riderIds.includes(helperId)&&
  g.slices.some((s:any)=>s.speedKmh===0&&s.weather.fromSecond>=240));row.crosswindExposureAfterByRider[helperId]+=.5})
assert.throws(()=>auditCombinedIncidentEquipmentReceipt(waitingHelperEvidence,forgedWaitingHelperExposure),/independent per-rider crosswind exposure/)
console.log(`INFO BK4 crosswind incident control: split=${incidentCrosswindSplit.event.raceSecond}s riders=${incidentCrosswindSplit.event.riderIds.length} naturalContact=${crosswindCatch.atSecond.toFixed(3)}s / ${crosswindCatch.atKm.toFixed(6)}km ticks=${crosswindRace.ticks.length}`)
console.log('PASS independent incident-aware crosswind exposure, cooldown, dropped-cohort, omitted-event and target-lifecycle audit')
const policy={provenance:'synthetic_review_fixture' as const,groupGapSeconds:1,timeLimitPercent:10,sprintZoneKm:0,flatFinish:false},noIncidents:any[]=[]
assert.throws(()=>reviewSportingClassification({finish:{} as any,policy,incidents:noIncidents,expectedPolicySha256:carryoverDigest(policy),
 expectedIncidentsSha256:carryoverDigest(noIncidents),integratedEvidence:{mode:'043BK4_combined_incident_equipment_v1',stage:evidence(true,5),
 expectedSha256:carryoverDigest(evidence(true,5)),receipt:race,workloadAudit:true} as any}),/recognized, exclusive integrated mode/)
const tourPacket={provenance:'synthetic_review_fixture',integratedWeather:true,firstSource:{stageNumber:1,stageId:stage.stageId,runId:uid(501),date:'2026-03-01',difficultyCategory:1},
 stages:[{input:stage,runId:uid(501),date:'2026-03-01',difficultyCategory:1,weatherCancelled:false,context:{},policy,modifierRows:[],recovery:[],resourceRequests:[],
  integratedWeather:{mode:'043BK4_combined_incident_equipment_v1',receipt:race}},
  {input:{...stage,stageId:uid(502),seed:'second'},runId:uid(502),date:'2026-03-02',difficultyCategory:1,weatherCancelled:false,context:{},policy,modifierRows:[],recovery:[],resourceRequests:[],integratedWeather:{mode:'043BK4_combined_incident_equipment_v1',receipt:race}},
  {input:{...stage,stageId:uid(503),seed:'third'},runId:uid(503),date:'2026-03-03',difficultyCategory:1,weatherCancelled:false,context:{},policy,modifierRows:[],recovery:[],resourceRequests:[],integratedWeather:{mode:'043BK4_combined_incident_equipment_v1',receipt:race}}],
 initialResources:[{resourceType:'supply',resourceId:'synthetic-bk4-supply',teamId:teams[0],quantity:0,stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null}]}
assert.throws(()=>reviewMultistagePhysicalTour({packet:tourPacket,expectedPacketSha256:carryoverDigest(tourPacket)}),/one recognized, exclusive integrated weather mode/)
console.log('PASS 4/4 rehashed incident/equipment/shelter tampering and actual unsupported sporting/tour handoff refusals')
