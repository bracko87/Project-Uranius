import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {mkdirSync,writeFileSync,readFileSync,statSync,renameSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {reviewCombinedMultistagePhysicalTour,reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'
import {auditCombinedAccountingTour,auditCombinedAccountingTourFromStageStore,reviewCombinedSportingProjection} from '../scripts/uranius-combined-multistage-accounting-review'
import {reviewOfficialRaceNight} from '../scripts/uranius-original-fatigue-review.mjs'
import {buildFrozenReadinessReview,bindTourStageReadiness} from '../scripts/uranius-frozen-readiness-review.mjs'
import {createCanonicalHashedValue} from '../src/race-engine/simulation/canonicalSerialization'
import {carryoverDigest,carryoverDigestStageSequence,carryoverMeasureStageSequence} from '../scripts/uranius-multistage-carryover-review.mjs'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {calculateStageProfileCategory} from '../src/race-engine/simulation/stageProfileCategory'
import type {StageInput} from '../src/race-engine/domain/StageInput'
assert.ok(process.argv.slice(2).includes('--offline-only'))
assert.ok(process.argv.slice(2).every(x=>x==='--offline-only'||x==='--three-stage-only'||x==='--otl-floor-only'||x==='--audit-only'||x==='--bk6-only'||x==='--realistic-distance-stress'||x==='--capture-c2-baseline'||x==='--bounded-memory-equivalence'||x==='--prepare-grand-tour'||x==='--grand-tour-stress'||x==='--performance-benchmark'))
const P='synthetic_review_fixture',id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),raceId=id(1),teams=[id(11),id(12)]
const riders=Array.from({length:25},(_,i)=>({riderId:id(100+i),teamId:teams[i<12?0:1],riderName:`Fictional rider ${i+1}`,teamName:`Fictional team ${i<12?1:2}`,role:i%12?'domestique' as const:'captain' as const,
 attributes:{flat:i===0?35:82,climbing:i===0?98:62,sprint:i===0?34:78,stamina:i===0?55:74,resistance:i===0?58:75,recovery:i===0?76:72,teamwork:i===0?62:78,acceleration:65,timeTrial:68,raceIq:i===0?45:82}}))
const mkInput=(n:number):StageInput=>({raceId,stageId:id(200+n),stageName:`Synthetic combined stage ${n}`,stageFormat:'road_race',distanceKm:2,seed:`bk5-${n}`,settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:60},
 teams:teams.map((teamId,i)=>({teamId,teamName:`Fictional team ${i+1}`,captainRiderId:riders[i*12].riderId,riderIds:riders.filter(x=>x.teamId===teamId).map(x=>x.riderId)})),riders,profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:2,elevationMetres:100}],orders:[]})
Object.assign(riders[1].attributes,{flat:35,climbing:98,sprint:34,stamina:55,resistance:58,recovery:76,teamwork:62,acceleration:40,timeTrial:45,raceIq:45})
const firstInput=mkInput(1),scope=(r:any,stageId:string)=>({race_id:raceId,stage_id:stageId,rider_id:r.riderId,team_id:r.teamId})
const prep=(stageId:string)=>riders.map(r=>({...scope(r,stageId),preparation_applied:false,equipment_selected:false,in_stage_energy_cost_multiplier:1,post_stage_fatigue_multiplier:1,equipment_fatigue_reduction_pct:0,post_stage_recovery_bonus_points:0,non_neutral_command_capability_bonus:0,equipment_engine_stage_bonus_pct:0,supply_stage_performance_pct:0,health_incident_risk_multiplier:1,mechanical_incident_risk_multiplier:1,mechanical_time_loss_multiplier:1,equipment_condition_factor:1}))
const source={provenance:P,completeSyntheticEvidence:true,raceId,stageId:firstInput.stageId,runId:id(301),date:'2026-01-01',stageNumber:1,difficultyCategory:1,
 participants:riders.map(r=>({...scope(r,firstInput.stageId),accepted:true,selected:true,selection_blocked:false})),
 riderRows:riders.map(r=>({...scope(r,firstInput.stageId),fatigue_before_stage:0,fatigue:0,start_stamina:95,morale:50,recovery:r.attributes.recovery,availability_status:'fit'})),modifierRows:prep(firstInput.stageId),prior:null,expectedPriorSha256:null,recoveryReceipts:[]}
const componentKinds=['frame','wheelset','tires','groupset','helmet','shoes'] as const
const resources:any[]=[],setups:any[]=[],requests:any[]=[]
for(const r of riders){const components=componentKinds.map((category,j)=>{const resourceId=`component-${r.riderId}-${category}`;resources.push({resourceType:'equipment',resourceId,teamId:r.teamId,quantity:null,stageUsesRemaining:null,maxStageUses:null,condition:100,lastUsedDate:null});return {category,resourceId}});setups.push({riderId:r.riderId,teamId:r.teamId,components})}
for(const [i,teamId] of teams.entries()){const resourceId=`supply-${i}`;resources.push({resourceType:'supply',resourceId,teamId,quantity:4,stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null})}
for(const r of resources)requests.push({resourceType:r.resourceType,resourceId:r.resourceId,selectedQuantity:r.resourceType==='supply'?2:0,selectedStageUses:0,conditionLossPerRaceDay:r.resourceType==='equipment'?.35:0})
const supplies=teams.map((teamId,i)=>({resourceId:`supply-${i}`,teamId,supplyKey:'energy_gels'}))
const stagePolicy={provenance:P,groupGapSeconds:.001,timeLimitPercent:100,sprintZoneKm:0,flatFinish:false}
function descriptor(n:number,priorDate?:string){
  const input=structuredClone(mkInput(n)) as {-readonly [K in keyof StageInput]:StageInput[K]},stageId=input.stageId,runId=id(300+n),date=`2026-01-${String(n).padStart(2,'0')}`
 const mixedStage=n===2
 if(mixedStage){input.distanceKm=2;input.profilePoints=[{kilometre:0,elevationMetres:100},{kilometre:.25,elevationMetres:100},{kilometre:.75,elevationMetres:125},{kilometre:1.25,elevationMetres:150},{kilometre:1.5,elevationMetres:130},{kilometre:2,elevationMetres:130}]}
 const weather={authority:'stage_weather_snapshot',source:P,condition:'clear',summary:null,averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:mixedStage?30:n%2?7:0,precipitationMm:0,hostCity:null,countryCode:null,
  directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:mixedStage?90:0},courseBearingSegments:mixedStage?[{fromKm:0,toKm:.8,courseBearingDegrees:0},{fromKm:.8,toKm:1.2,courseBearingDegrees:90},{fromKm:1.2,toKm:2,courseBearingDegrees:270}]:[{fromKm:0,toKm:2,courseBearingDegrees:0}]}
 const bk4=n===1||n===10,bk3=mixedStage
 const mixedSurfaces=mixedStage?[{fromKm:0,toKm:.25,surface:'asphalt'},{fromKm:.25,toKm:.75,surface:'severe_cobble'},{fromKm:.75,toKm:1.1,surface:'moderate_cobble'},{fromKm:1.1,toKm:2,surface:'asphalt'}]:[{fromKm:0,toKm:2,surface:'asphalt'}]
 const mixedWeather=mixedStage?[
  {id:'bk5-mixed-start',fromSecond:0,condition:'clear',windSpeedKmh:30,windFromDegrees:90,averageTemperatureC:18,precipitationMm:0},
  {id:'bk5-rain-crosswind',fromSecond:30,condition:'rain',windSpeedKmh:28,windFromDegrees:90,averageTemperatureC:12,precipitationMm:4},
  {id:'bk5-weakening-wind',fromSecond:60,condition:'rain',windSpeedKmh:6,windFromDegrees:90,averageTemperatureC:12,precipitationMm:4},
  {id:'bk5-reversing-wind',fromSecond:90,condition:'rain',windSpeedKmh:22,windFromDegrees:270,averageTemperatureC:11,precipitationMm:2},
  {id:'bk5-calm-finish',fromSecond:120,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:17,precipitationMm:0}]:[{id:`weather-${n}`,fromSecond:0,condition:'clear',windSpeedKmh:n%2?7:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}]
 const base:any={provenance:P,stage:input,openingWeather:weather,weatherIntervals:mixedWeather,materialSegments:mixedSurfaces,
  roadGeometry:mixedStage?[{fromKm:0,toKm:.5,cornerRadiusMeters:null},{fromKm:.5,toKm:1.2,cornerRadiusMeters:22},{fromKm:1.2,toKm:2,cornerRadiusMeters:null}]:[{fromKm:0,toKm:2,cornerRadiusMeters:null}],
  wetnessIntervals:mixedStage?[{id:'bk5-dry-start',fromSecond:0,surface:'dry'},{id:'bk5-wet-rain',fromSecond:30,surface:'wet'},{id:'bk5-saturated',fromSecond:90,surface:'saturated'},{id:'bk5-drying',fromSecond:120,surface:'dry'}]:[{id:`dry-${n}`,fromSecond:0,surface:'dry'}],
  descendingCapabilities:riders.map((r,i)=>({riderId:r.riderId,score:i===0?45:92})),supply:Object.fromEntries(riders.map(r=>[r.riderId,1])),...(bk4||bk3?{crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,minimumLateralWindKmh:mixedStage?18:40,requiredExposureSeconds:mixedStage?60:300,minimumCapabilityGap:mixedStage?8:5,minimumPaceDeficitKmh:mixedStage?.05:0,splitCooldownSeconds:30,maximumActiveGroups:3},echelon:{roadWidthSegments:mixedStage?[{fromKm:0,toKm:.4,widthMeters:.75},{fromKm:.4,toKm:.9,widthMeters:6},{fromKm:.9,toKm:1.4,widthMeters:10},{fromKm:1.4,toKm:2,widthMeters:3}]:[{fromKm:0,toKm:2,widthMeters:2}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY,rotationDurationSeconds:60}}}:{})}
 const physical={mode:bk3?'043BK3_combined_crosswind_echelon_v1':bk4?'043BK4_combined_incident_equipment_v1':'043BK1_combined_surface_terrain_weather_v1',evidence:base}
 if(mixedStage)base.crosswindPolicy.requiredExposureSeconds=30
 const setupsCopy=setups.map(x=>structuredClone(x)), requestsCopy=requests.map(x=>structuredClone(x))
 const modifierRows=prep(stageId)
 const recovery=priorDate? riders.map(r=>({riderId:r.riderId,date,travelDelta:0,activityLoad:0,consecutiveHeavyDays:0,activityBonus:0,doctorBonus:0,clubType:'main',residentialCampusActive:false})):[]
 return {input,runId,date,difficultyCategory:1,weatherCancelled:false,context:{},policy:{...stagePolicy,timeLimitPercent:n===1?5:100},recovery,modifierRows,resourceRequests:requestsCopy,
  combinedPhysical:{...physical,evidence:{...base,stage:input,...(bk4?{incident:{provenance:P,incidentId:`incident-${n}`,riderId:riders[n===1?0:1].riderId,helperRiderId:null,onsetSecond:30,repairSeconds:30,energyLossPoints:.1}}:{})}},energyBinding:{mode:'archived_consumable_fallback_v1',supplies},mechanicalBinding:{setups:setupsCopy,supports:[]},...(bk4?{equipmentTerrainProfile:'flat',equipmentPerformanceRows:riders.map(r=>({riderId:r.riderId,teamId:r.teamId,equipmentStagePerformancePct:2}))}:{}),
 }
}
function packet(count:number):any{
 const stages=Array.from({length:count},(_,i)=>descriptor(i+1,i?`2026-01-${String(i).padStart(2,'0')}`:undefined))
 // BK4 evidence accepts one reviewed card per stage. Keep it small and explicit.
 return {provenance:P,combinedAccounting:true,firstSource:source,initialResources:resources.map(x=>structuredClone(x)),stages}
}
function makeBK6RealisticDistancePacket(grandTour=false){
 const stageCount=grandTour?21:3,p=packet(stageCount),bulkRiders=Array.from({length:100},(_,i)=>({riderId:id(100+i),teamId:id(11+Math.floor(i/10)),riderName:`Fictional distance rider ${i+1}`,teamName:`Fictional distance team ${Math.floor(i/10)+1}`,
  role:i%10===0?'captain':'domestique',attributes:{flat:58+(i*7%38),climbing:52+(i*11%45),sprint:48+(i*13%48),stamina:68+(i*3%30),resistance:62+(i*5%36),recovery:55+(i*9%40),teamwork:58+(i*7%40),acceleration:52+(i*11%43),timeTrial:55+(i*13%41),raceIq:56+(i*17%40)}}))
 const bulkTeams=Array.from({length:10},(_,i)=>({teamId:id(11+i),teamName:`Fictional distance team ${i+1}`,captainRiderId:bulkRiders[i*10].riderId,riderIds:bulkRiders.slice(i*10,(i+1)*10).map(r=>r.riderId)}))
 const scope=(r:any,stageId:string)=>({race_id:raceId,stage_id:stageId,rider_id:r.riderId,team_id:r.teamId})
 const bulkPrep=(stageId:string)=>bulkRiders.map(r=>({...scope(r,stageId),preparation_applied:false,equipment_selected:false,in_stage_energy_cost_multiplier:1,post_stage_fatigue_multiplier:1,
  equipment_fatigue_reduction_pct:0,post_stage_recovery_bonus_points:0,non_neutral_command_capability_bonus:0,equipment_engine_stage_bonus_pct:0,supply_stage_performance_pct:0,
  health_incident_risk_multiplier:1,mechanical_incident_risk_multiplier:1,mechanical_time_loss_multiplier:1,equipment_condition_factor:1}))
 const kinds=['frame','wheelset','tires','groupset','helmet','shoes'] as const
 const bulkResources:any[]=[],bulkSetups:any[]=[],bulkRequests:any[]=[]
 for(const r of bulkRiders){const components=kinds.map(category=>{const resourceId=`distance-${r.riderId}-${category}`;bulkResources.push({resourceType:'equipment',resourceId,teamId:r.teamId,quantity:null,stageUsesRemaining:null,maxStageUses:null,condition:100,lastUsedDate:null});return {category,resourceId}});bulkSetups.push({riderId:r.riderId,teamId:r.teamId,components})}
 const bulkSupplies=bulkTeams.map((t:any,i:number)=>{const resourceId=`distance-supply-${i}`;bulkResources.push({resourceType:'supply',resourceId,teamId:t.teamId,quantity:4,stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null});return {resourceId,teamId:t.teamId,supplyKey:'energy_gels'}})
 for(const r of bulkResources)bulkRequests.push({resourceType:r.resourceType,resourceId:r.resourceId,selectedQuantity:r.resourceType==='supply'?2:0,selectedStageUses:0,conditionLossPerRaceDay:r.resourceType==='equipment'?.35:0})
 p.firstSource=structuredClone(p.firstSource)
 p.firstSource.participants=bulkRiders.map(r=>({...scope(r,p.stages[0].input.stageId),accepted:true,selected:true,selection_blocked:false}))
 p.firstSource.riderRows=bulkRiders.map(r=>({...scope(r,p.stages[0].input.stageId),fatigue_before_stage:0,fatigue:0,start_stamina:95,morale:50,recovery:r.attributes.recovery,availability_status:'fit'}))
 p.firstSource.modifierRows=bulkPrep(p.stages[0].input.stageId)
 p.firstSource.difficultyCategory=2
 p.firstSource.date='2026-02-01'
 p.initialResources=bulkResources.map(x=>structuredClone(x))
 const baseConfigs=[
  {distance:100,profile:[[0,100],[20,600],[40,100],[60,750],[80,180],[100,120]],mode:'043BK4_combined_incident_equipment_v1'},
  {distance:150,profile:[[0,180],[25,900],[50,1900],[75,600],[100,2100],[125,700],[150,260]],mode:'043BK3_combined_crosswind_echelon_v1'},
  {distance:150,profile:[[0,120],[25,820],[50,90],[75,950],[100,160],[125,820],[150,140]],mode:'043BK3_combined_crosswind_echelon_v1'}
 ]
 const configs=grandTour?Array.from({length:stageCount},(_,i)=>{const src=baseConfigs[i%baseConfigs.length],distance=[140,160,180][i%3],scale=distance/src.distance
  return {...src,distance,mode:i===0?'043BK4_combined_incident_equipment_v1':'043BK3_combined_crosswind_echelon_v1',profile:src.profile.map(([km,elevation])=>[km*scale,elevation])}}):baseConfigs
 const dates:string[]=[]
 if(!grandTour)dates.push('2026-02-01','2026-02-03','2026-02-05')
 else {let dateCursor=new Date('2026-02-01T00:00:00Z');for(let i=0;i<stageCount;i++){if(i===7||i===14)dateCursor=new Date(dateCursor.getTime()+86400000);dates.push(dateCursor.toISOString().slice(0,10));dateCursor=new Date(dateCursor.getTime()+86400000)}}
 for(let i=0;i<stageCount;i++){
  const s=p.stages[i],cfg=configs[i],input=s.input,stageId=input.stageId,date=dates[i],number=i+1
  input.distanceKm=cfg.distance;input.seed=`bk6-c${grandTour?'3a-grand-tour':'2-400km'}-stage-${number}`;input.riders=bulkRiders.map(r=>structuredClone(r));input.teams=bulkTeams.map(t=>({...t,riderIds:[...t.riderIds]}))
  input.profilePoints=cfg.profile.map(([kilometre,elevationMetres])=>({kilometre,elevationMetres}))
  input.profilePoints[0].kilometre=0;input.profilePoints.at(-1)!.kilometre=cfg.distance
  const profileCategory=calculateStageProfileCategory(input).category
  s.date=date;s.difficultyCategory=grandTour?(profileCategory==='mountain'?4:profileCategory==='hilly'?3:2):(i===1?4:i===2?3:2);s.policy={...s.policy,timeLimitPercent:5,sprintZoneKm:0,flatFinish:false}
  s.modifierRows=bulkPrep(stageId);s.resourceRequests=bulkRequests.map(x=>structuredClone(x));s.mechanicalBinding={setups:bulkSetups.map(x=>structuredClone(x)),supports:[]}
  s.energyBinding={mode:'archived_consumable_fallback_v1',supplies:bulkSupplies.map(x=>structuredClone(x))}
  if(i===0){const category=calculateStageProfileCategory(input).category;s.equipmentTerrainProfile=category==='mountain'?'mountain':category==='hilly'?'hilly':'flat';s.equipmentPerformanceRows=bulkRiders.map(r=>({riderId:r.riderId,teamId:r.teamId,equipmentStagePerformancePct:1.5}))}
  else {delete s.equipmentTerrainProfile;delete s.equipmentPerformanceRows}
  s.combinedPhysical={mode:cfg.mode,evidence:s.combinedPhysical.evidence}
  const e=s.combinedPhysical.evidence;e.stage=input;e.descendingCapabilities=bulkRiders.map((r,j)=>({riderId:r.riderId,score:62+(j*13%36)}));e.supply=Object.fromEntries(bulkRiders.map(r=>[r.riderId,1]))
  const weather=i%3===0?[
   {id:'c2-rolling-start',fromSecond:0,condition:'clear',windSpeedKmh:8,windFromDegrees:180,averageTemperatureC:16,precipitationMm:0},
   {id:'c2-rolling-breeze',fromSecond:3600,condition:'drizzle',windSpeedKmh:12,windFromDegrees:250,averageTemperatureC:17,precipitationMm:0}
  ]:i%3===1?[
   {id:'c2-mountain-calm',fromSecond:0,condition:'clear',windSpeedKmh:5,windFromDegrees:0,averageTemperatureC:14,precipitationMm:0},
   {id:'c2-mountain-crosswind',fromSecond:3600,condition:'drizzle',windSpeedKmh:24,windFromDegrees:90,averageTemperatureC:12,precipitationMm:0},
   {id:'c2-mountain-calm2',fromSecond:10800,condition:'clear',windSpeedKmh:7,windFromDegrees:180,averageTemperatureC:13,precipitationMm:0}
  ]:[
   {id:'c2-mixed-dry',fromSecond:0,condition:'drizzle',windSpeedKmh:10,windFromDegrees:270,averageTemperatureC:16,precipitationMm:0},
   {id:'c2-mixed-rain',fromSecond:3600,condition:'rain',windSpeedKmh:27,windFromDegrees:90,averageTemperatureC:11,precipitationMm:5},
   {id:'c2-mixed-easing',fromSecond:10800,condition:'rain',windSpeedKmh:8,windFromDegrees:90,averageTemperatureC:12,precipitationMm:3},
   {id:'c2-mixed-finish',fromSecond:18000,condition:'drizzle',windSpeedKmh:14,windFromDegrees:180,averageTemperatureC:14,precipitationMm:0}
  ]
  const bearings=grandTour?[{fromKm:0,toKm:cfg.distance*.33,courseBearingDegrees:0},{fromKm:cfg.distance*.33,toKm:cfg.distance*.66,courseBearingDegrees:90},{fromKm:cfg.distance*.66,toKm:cfg.distance,courseBearingDegrees:270}]:i===0?[{fromKm:0,toKm:100,courseBearingDegrees:85}]:[{fromKm:0,toKm:50,courseBearingDegrees:0},{fromKm:50,toKm:100,courseBearingDegrees:90},{fromKm:100,toKm:150,courseBearingDegrees:270}]
  const surfaces=grandTour&&i%3===2?[{fromKm:0,toKm:cfg.distance*.28,surface:'asphalt'},{fromKm:cfg.distance*.28,toKm:cfg.distance*.32,surface:'severe_cobble'},{fromKm:cfg.distance*.32,toKm:cfg.distance*.58,surface:'asphalt'},{fromKm:cfg.distance*.58,toKm:cfg.distance*.62,surface:'moderate_cobble'},{fromKm:cfg.distance*.62,toKm:cfg.distance,surface:'asphalt'}]:!grandTour&&i===2?[{fromKm:0,toKm:42,surface:'asphalt'},{fromKm:42,toKm:47,surface:'severe_cobble'},{fromKm:47,toKm:88,surface:'asphalt'},{fromKm:88,toKm:94,surface:'moderate_cobble'},{fromKm:94,toKm:150,surface:'asphalt'}]:[{fromKm:0,toKm:cfg.distance,surface:'asphalt'}]
  e.weatherIntervals=weather;e.materialSegments=surfaces;e.roadGeometry=[{fromKm:0,toKm:cfg.distance,cornerRadiusMeters:null}]
  e.wetnessIntervals=grandTour&&i%3===2?[{id:`c3a-stage-${number}-dry-surface`,fromSecond:0,surface:'dry'},{id:`c3a-stage-${number}-wet-surface`,fromSecond:3600,surface:'wet'},{id:`c3a-stage-${number}-saturated-surface`,fromSecond:10800,surface:'saturated'}]:!grandTour&&i===2?[{id:'c2-mixed-dry-surface',fromSecond:0,surface:'dry'},{id:'c2-mixed-wet-surface',fromSecond:3600,surface:'wet'},{id:'c2-mixed-saturated-surface',fromSecond:10800,surface:'saturated'}]:[{id:grandTour?`c3a-stage-${number}-dry`:`c2-stage-${number}-dry`,fromSecond:0,surface:'dry'}]
  const firstWeather=weather[0]
  e.openingWeather={authority:'stage_weather_snapshot',source:P,condition:firstWeather.condition,summary:null,averageTemperatureC:firstWeather.averageTemperatureC,minimumTemperatureC:firstWeather.averageTemperatureC,maximumTemperatureC:firstWeather.averageTemperatureC,windSpeedKmh:firstWeather.windSpeedKmh,precipitationMm:firstWeather.precipitationMm,hostCity:null,countryCode:null,
   directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:bearings[0].courseBearingDegrees,windFromDegrees:firstWeather.windFromDegrees},courseBearingSegments:bearings}
  e.crosswindPolicy={...DEFAULT_CROSSWIND_REVIEW_POLICY,minimumLateralWindKmh:i%3===0?40:20,requiredExposureSeconds:120,minimumCapabilityGap:6,minimumPaceDeficitKmh:.05,splitCooldownSeconds:60,maximumActiveGroups:3}
  e.echelon={roadWidthSegments:grandTour&&i%3===2?[{fromKm:0,toKm:cfg.distance*.28,widthMeters:8},{fromKm:cfg.distance*.28,toKm:cfg.distance*.36,widthMeters:2.5},{fromKm:cfg.distance*.36,toKm:cfg.distance*.67,widthMeters:7},{fromKm:cfg.distance*.67,toKm:cfg.distance,widthMeters:4}]:!grandTour&&i===2?[{fromKm:0,toKm:42,widthMeters:8},{fromKm:42,toKm:50,widthMeters:2.5},{fromKm:50,toKm:100,widthMeters:7},{fromKm:100,toKm:150,widthMeters:4}]:[{fromKm:0,toKm:cfg.distance,widthMeters:7}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY,rotationDurationSeconds:60}}
  if(i===0)e.incident={provenance:P,incidentId:grandTour?'c3a-controlled-technical-repair':'c2-controlled-technical-repair',riderId:bulkRiders[0].riderId,helperRiderId:null,onsetSecond:1800,repairSeconds:600,energyLossPoints:.75}
  else delete e.incident
  if(i){const prev=new Date(Date.parse(dates[i-1]+'T00:00:00Z'));s.recovery=[];for(let d=1;d<=(Date.parse(date+'T00:00:00Z')-prev.getTime())/86400000;d++){
    const recoveryDate=new Date(prev.getTime()+d*86400000).toISOString().slice(0,10)
    for(const r of bulkRiders)s.recovery.push({riderId:r.riderId,date:recoveryDate,travelDelta:0,activityLoad:0,consecutiveHeavyDays:0,activityBonus:0,doctorBonus:0,clubType:'main',residentialCampusActive:false})
   }}else s.recovery=[]
 }
 p.bk6={version:'043BK6_combined_multistage_v1',enabled:true}
 if(grandTour){p.firstSource.date=dates[0];p.firstSource.stageId=p.stages[0].input.stageId;p.firstSource.runId=p.stages[0].runId;p.firstSource.difficultyCategory=p.stages[0].difficultyCategory}
 return p
}
const run=(p:any)=>reviewCombinedMultistagePhysicalTour({packet:p,expectedPacketSha256:carryoverDigest(p)})
if(process.argv.includes('--performance-benchmark')){
 const compact=packet(21),generationStarted=performance.now(),generated=run(compact),generationMs=performance.now()-generationStarted
 const auditStarted=performance.now(),audited=auditCombinedAccountingTour({packet:compact,expectedPacketSha256:carryoverDigest(compact),receipt:generated}),auditMs=performance.now()-auditStarted
 assert.equal(audited,true,'compact BK5 tour passes the complete independent audit and mandatory physical replays')
 const replayStarted=performance.now(),replayed=run(compact),replayMs=performance.now()-replayStarted
 assert.deepEqual(replayed,generated,'compact BK5 full deterministic rerun must equal the measured tour receipt')
 const memory=process.memoryUsage(),receiptBytes=Buffer.byteLength(JSON.stringify(generated),'utf8')
 console.log(`BENCH BK5-compact-21-stage generationMs=${generationMs.toFixed(1)} auditMandatoryReplayMs=${auditMs.toFixed(1)} standaloneDeterministicRerunMs=${replayMs.toFixed(1)} receiptBytes=${receiptBytes} receiptSha256=${carryoverDigest(generated)} stages=${compact.stages.length} distanceKm=${compact.stages.reduce((n:number,s:any)=>n+s.input.distanceKm,0)} ticks=${generated.stages.reduce((n:number,s:any)=>n+s.physicalReceipt.ticks.length,0)} initialRiders=${generated.stages[0].physicalReceipt.classification.length} continuedRiders=${generated.stages[1].physicalReceipt.classification.length} rssMiB=${(memory.rss/1048576).toFixed(1)} heapMiB=${(memory.heapUsed/1048576).toFixed(1)} exit=0`)
 process.exit(0)
}
function runBK6RealisticDistanceStress(){
 const stress=makeBK6RealisticDistancePacket(),distances=stress.stages.map((s:any)=>s.input.distanceKm)
 assert.deepEqual(distances,[100,150,150]);assert.equal(distances.reduce((a:number,b:number)=>a+b,0),400)
 const terrainCategories=stress.stages.map((s:any)=>calculateStageProfileCategory(s.input).category)
 assert.deepEqual(terrainCategories,['hilly','mountain','hilly'],'course profiles cover rolling/hilly, mountainous and mixed terrain')
 assert.ok(stress.stages.every((s:any)=>s.input.riders.length===100&&s.input.settings.tickSeconds===30&&s.input.profilePoints[0].kilometre===0&&s.input.profilePoints.at(-1).kilometre===s.input.distanceKm))
 assert.deepEqual(stress.stages.map((s:any)=>s.date),['2026-02-01','2026-02-03','2026-02-05'],'schedule includes one rest day between each race stage')
 assert.equal(stress.stages[0].combinedPhysical.evidence.incident.riderId,stress.stages[0].input.riders[0].riderId)
 assert.ok(stress.stages[2].combinedPhysical.evidence.materialSegments.some((x:any)=>x.surface==='severe_cobble'))
 const packetBytes=Buffer.byteLength(JSON.stringify(stress),'utf8'),digestStart=performance.now(),packetDigest=carryoverDigest(stress),packetDigestMs=performance.now()-digestStart
 assert.equal(packetDigest,carryoverDigest(stress),'canonical packet digest remains stable')
 console.log(`INFO BK6-C.2 frozen input: riders=100 stages=3 distancesKm=${distances.join('/')} totalKm=400 tickSeconds=30 restDates=2026-02-02,2026-02-04 resources=${stress.initialResources.length} packetBytes=${packetBytes} packetDigestMs=${packetDigestMs.toFixed(1)}`)
 const generationStart=performance.now(),tour=run(stress),generationMs=performance.now()-generationStart
 const heapAfterGeneration=process.memoryUsage().heapUsed/1048576
 assert.equal(tour.stages.length,3);assert.equal(tour.stages[0].physicalReceipt.classification.length,100)
 const eliminatedAcrossTour=new Set<string>()
 for(const [i,s] of tour.stages.entries()){
  const expected=s.ready.rows.filter((r:any)=>r.startStatus==='starter').map((r:any)=>r.riderId).sort()
  const actual=s.physicalReceipt.classification.map((r:any)=>r.riderId).sort()
  assert.deepEqual(actual,expected,`stage ${i+1} physical receipt must cover exactly the complete prepared starter roster`)
  assert.ok(actual.every((id:string)=>!eliminatedAcrossTour.has(id)),`stage ${i+1} cannot re-admit a prior OTL rider`)
  for(const row of s.sportingRows)if(row.status==='otl')eliminatedAcrossTour.add(row.riderId)
  assert.ok([...eliminatedAcrossTour].every((id:string)=>!tour.gc.some((r:any)=>r.riderId===id)),'all actually OTL riders are excluded from cumulative GC')
 }
 const serializedStart=performance.now(),tourJson=JSON.stringify(tour),receiptBytes=Buffer.byteLength(tourJson,'utf8'),receiptDigestStart=performance.now(),receiptDigest=carryoverDigest(tour),receiptDigestMs=performance.now()-receiptDigestStart
 assert.equal(receiptDigest,carryoverDigest(tour),'canonical complete-receipt digest remains stable');const serializationMs=performance.now()-serializedStart
 const auditStart=performance.now(),audited=auditCombinedAccountingTour({packet:stress,expectedPacketSha256:packetDigest,receipt:tour}),auditMs=performance.now()-auditStart
 assert.equal(audited,true,'all three full-scale stages pass independent accounting, physical audit and mandatory deterministic replay')
 const heapAfterAudit=process.memoryUsage().heapUsed/1048576
 const rows=tour.stages.map((s:any,i:number)=>{
  const physical=s.physicalReceipt,ticks=physical.ticks??[],slices=ticks.reduce((n:number,t:any)=>n+(t.groups??[]).reduce((m:number,g:any)=>m+(g.slices?.length??0),0),0)
  const classification=physical.classification??[],otl=s.sportingRows.filter((r:any)=>r.status==='otl').length
  return {stage:i+1,distanceKm:distances[i],starters:classification.length,finishers:s.sportingRows.filter((r:any)=>r.status==='finished').length,otl,ticks:ticks.length,slices,
   contacts:ticks.reduce((n:number,t:any)=>n+(t.contacts?.length??0),0),separations:ticks.reduce((n:number,t:any)=>n+(t.separations?.length??0),0),incidents:physical.incidentEvents?.length??0,
   physicalReceiptBytes:Buffer.byteLength(JSON.stringify(physical),'utf8'),heapMiB:process.memoryUsage().heapUsed/1048576}
 })
 console.log(`INFO BK6-C.2 400km tour: terrain=${terrainCategories.join('/')} generationMs=${generationMs.toFixed(1)} auditAndMandatoryReplayMs=${auditMs.toFixed(1)} auditStages=${tour.stages.length} cumulativeGcFinishers=${tour.gc.length} tourReceiptBytes=${receiptBytes} tourJsonSerializationMs=${serializationMs.toFixed(1)} carryoverDigestMs=${receiptDigestMs.toFixed(1)} heapAfterGenerationMiB=${heapAfterGeneration.toFixed(1)} heapAfterAuditMiB=${heapAfterAudit.toFixed(1)}`)
 for(const r of rows)console.log(`INFO BK6-C.2 stage${r.stage}: distanceKm=${r.distanceKm} starters=${r.starters} finishers=${r.finishers} OTL=${r.otl} ticks=${r.ticks} slices=${r.slices} contacts=${r.contacts} separations=${r.separations} incidents=${r.incidents} physicalReceiptBytes=${r.physicalReceiptBytes} heapSampleMiB=${r.heapMiB.toFixed(1)}`)
 const stage1= tour.stages[0].physicalReceipt
 assert.ok(stage1.incidentEvents.some((e:any)=>e.kind==='incident_onset'),'stage 1 must execute the frozen controlled mechanical incident')
 assert.ok(stage1.incidentEvents.some((e:any)=>e.kind==='repair_complete'),'the controlled incident must complete its physical repair lifecycle')
 assert.ok(Object.values(stage1.equipmentAdjustments??{}).some((v:any)=>typeof v==='number'&&v!==0),'stage 1 must apply non-neutral frozen equipment performance')
 assert.ok(tour.stages.some((s:any)=>s.physicalReceipt.ticks.some((t:any)=>t.separations?.length>0)),'the 400km competition must demonstrate actual physical group separation')
 const wetCobbleSlices=tour.stages[2].physicalReceipt.ticks.flatMap((t:any)=>t.groups.flatMap((g:any)=>g.slices??[]))
 assert.ok(wetCobbleSlices.some((s:any)=>s.materialSurface==='severe_cobble'&&['wet','saturated'].includes(s.roadConstraint?.surface)),
  'stage 3 must physically traverse wet severe cobbles')
 assert.ok(wetCobbleSlices.some((s:any)=>s.sourceWeatherSnapshotId==='c2-mixed-easing'),'stage 3 must physically cross the dynamic weather transition')
 assert.ok(wetCobbleSlices.some((s:any)=>Object.values(s.echelonShelterMultiplierByRider??{}).some((v:any)=>v<1)),
  'stage 3 must exercise individually audited shelter under variable widths')
 assert.ok(tour.stages[0].receipt.resources.some((r:any)=>r.before.resourceType==='equipment'&&r.after.condition<r.before.condition),'equipment wear must carry forward')
 assert.ok(tour.stages[0].receipt.resources.some((r:any)=>r.before.resourceType==='supply'&&r.after.quantity<r.before.quantity),'limited supplies must be consumed')
 assert.ok(tour.stages[2].receipt.resources.filter((r:any)=>r.before.resourceType==='supply').every((r:any)=>r.before.quantity===0&&r.after.quantity===0),
  'limited team supplies must be exhausted without negative carryover')
 assert.ok(tour.stages[1].recoveryReceipts.some((r:any)=>r.date==='2026-02-02')&&tour.stages[2].recoveryReceipts.some((r:any)=>r.date==='2026-02-04'),'dated rest-day recovery must be included')
 const eliminated= tour.stages[0].sportingRows.filter((r:any)=>r.status==='otl').length
 console.log(`PASS BK6-C.2 400km deterministic three-stage synthetic competition; actualOtlStage1=${eliminated}; actualOtlAllStages=${eliminatedAcrossTour.size}; audited=${tour.stages.length}/3 with mandatory physical replay per stage`)
}
function assertStreamingDigestOrdering(){
 const stages=[{payload:{'10':'ten','2':'two','1':'one','4294967294':'max-index','4294967295':'ordinary','01':'leading-zero',nested:{'10':'n10','2':'n2','1':'n1','4294967294':'nested-max','4294967295':'nested-ordinary'}}},{rows:[{a:1,b:2},null]}]
 const header={version:'numeric-key-order-test',metadata:{'10':'ten','2':'two','1':'one','4294967294':'max-index','4294967295':'ordinary','01':'leading-zero',nested:{'10':'n10','2':'n2','1':'n1'}},schedule:[{stageNumber:1},{stageNumber:2}]}
 const expected=carryoverDigest({...header,stages})
 const streamed=carryoverMeasureStageSequence({header,stageCount:stages.length,loadStage:(i:number)=>stages[i]})
 assert.equal(streamed.digest,expected,'streaming canonical order must preserve JSON.stringify integer-index ordering at nested and boundary keys')
 assert.equal(carryoverDigestStageSequence({header,stageCount:stages.length,loadStage:(i:number)=>stages[i]}),expected)
 assert.equal(streamed.byteLength,Buffer.byteLength(JSON.stringify({...header,stages}),'utf8'),'streamed canonical UTF-8 byte length matches legacy serialization')
}
function runBK6C3A(mode:'baseline'|'bounded'|'prepare-grand-tour'|'grand-tour'){
 if(mode==='prepare-grand-tour'){
  const p=makeBK6RealisticDistancePacket(true),distance=p.stages.reduce((n:number,s:any)=>n+s.input.distanceKm,0),restDates:string[]=[]
  for(let i=1;i<p.stages.length;i++){const prior=Date.parse(p.stages[i-1].date+'T00:00:00Z'),current=Date.parse(p.stages[i].date+'T00:00:00Z');if(current-prior>86400000)for(let d=1;d<(current-prior)/86400000;d++)restDates.push(new Date(prior+d*86400000).toISOString().slice(0,10))}
  assert.equal(p.stages.length,21);assert.ok(distance>=3000);assert.equal(p.firstSource.participants.length,100)
  assert.deepEqual(restDates,['2026-02-08','2026-02-16'],'prepared synthetic schedule has exactly two rest days')
  assert.ok(p.stages.every((s:any)=>s.input.distanceKm>=100&&s.input.distanceKm<=250&&s.input.riders.length===100&&s.input.settings.tickSeconds===30))
  assert.equal(p.stages[0].combinedPhysical.mode,'043BK4_combined_incident_equipment_v1')
  assert.ok(p.stages.slice(1).every((s:any)=>s.combinedPhysical.mode==='043BK3_combined_crosswind_echelon_v1'&&!s.combinedPhysical.evidence.incident))
  assert.ok(p.stages.some((s:any)=>s.combinedPhysical.evidence.weatherIntervals.length>1))
  assert.ok(p.stages.some((s:any)=>s.combinedPhysical.evidence.materialSegments.some((x:any)=>x.surface==='severe_cobble')))
  assert.ok(p.stages.every((s:any)=>s.combinedPhysical.evidence.crosswindPolicy&&s.combinedPhysical.evidence.echelon),
   'each prepared stage carries the accepted crosswind and echelon policies')
  const manifest={packetSha256:carryoverDigest(p),stageIds:p.stages.map((s:any)=>s.input.stageId),schedule:p.stages.map((s:any)=>({date:s.date,distanceKm:s.input.distanceKm,mode:s.combinedPhysical.mode})),restDates,totalDistanceKm:distance}
  assert.equal(manifest.packetSha256,'7965fc3d7ee2064df71887c3ead04cd30d387609f98acbe524894d0d9beaa747',
   'the prepared Grand Tour fixture must have its deterministic pinned synthetic packet digest')
  console.log(`INFO BK6-C.3A prepared only: initialRiders=100 stages=21 distancesKm=${manifest.schedule.map((x:any)=>x.distanceKm).join('/')} totalKm=${distance} restDays=${restDates.join(',')} controlledIncidentStage=1 packetSha256=${manifest.packetSha256}`)
  console.log('PASS deterministic 21-stage Grand Tour packet validated; no simulation or audit was executed')
  return
 }
 assertStreamingDigestOrdering()
 const baselinePath=join(process.cwd(),'.bk6-test-build','bk6-c3a-400km-baseline-v2.json')
 const stress=makeBK6RealisticDistancePacket(),packetSha256=carryoverDigest(stress)
 assert.equal(packetSha256,'9bc8a1cf5c0af0186a95733bf1f67997e57c7da58b1b55351a296230954acd55',
  'the equivalence run must use the exact frozen C2 synthetic packet')
 assert.equal(stress.stages.reduce((n:number,s:any)=>n+s.input.distanceKm,0),400)
 assert.deepEqual(stress.stages.map((s:any)=>s.date),['2026-02-01','2026-02-03','2026-02-05'],'C3A equivalence must retain the exact accepted BK6-C.2 frozen dates')
 if(mode==='baseline'){
  const generationStart=performance.now(),tour=run(stress),generationMs=performance.now()-generationStart
  const auditStart=performance.now(),auditOk=auditCombinedAccountingTour({packet:stress,expectedPacketSha256:packetSha256,receipt:tour}),auditMs=performance.now()-auditStart
  assert.equal(auditOk,true,'in-memory 400km C2 control must pass complete independent audit and mandatory physical replay')
  const digestStart=performance.now(),logicalDigest=carryoverDigest(tour),digestMs=performance.now()-digestStart
  const serializedStart=performance.now(),logicalBytes=Buffer.byteLength(JSON.stringify(tour),'utf8'),serializationMs=performance.now()-serializedStart
  const stages=tour.stages.map((s:any)=>({stageId:s.stageId,stageNumber:s.stageNumber,receiptSha256:s.receiptSha256,stageReportSha256:carryoverDigest(s),physicalReceiptSha256:carryoverDigest(s.physicalReceipt),classificationSha256:carryoverDigest(s.physicalClassification),reportBytes:Buffer.byteLength(JSON.stringify(s),'utf8'),receiptBytes:Buffer.byteLength(JSON.stringify(s.physicalReceipt),'utf8'),starters:s.physicalReceipt.classification.length,otl:s.sportingRows.filter((x:any)=>x.status==='otl').length,ticks:s.physicalReceipt.ticks.length,slices:s.physicalReceipt.ticks.reduce((n:number,t:any)=>n+t.groups.reduce((m:number,g:any)=>m+(g.slices?.length??0),0),0)}))
  assert.equal(logicalBytes,229628179,'exact accepted BK6-C.2 tour byte size must be preserved')
  assert.deepEqual(stages.map((x:any)=>[x.starters,x.otl,x.ticks,x.slices,x.receiptBytes]),[[100,1,499,863,54894802],[99,10,692,4285,89570150],[89,5,680,3875,80723389]],
   'exact accepted BK6-C.2 stage classifications, OTLs, movement counts and receipt byte sizes must be preserved')
  const baseline={version:'043BK6_C3A_400KM_IN_MEMORY_BASELINE_V1',packetSha256,logicalTourSha256:logicalDigest,logicalTourBytes:logicalBytes,stages,gcSha256:carryoverDigest(tour.gc),finalReceiptSha256:tour.finalReceiptSha256,classificationCount:tour.gc.length}
  mkdirSync(join(process.cwd(),'.bk6-test-build'),{recursive:true});writeFileSync(baselinePath,JSON.stringify(baseline,null,2)+'\n',{flag:'w'})
  console.log(`INFO BK6-C.3A in-memory baseline: generationMs=${generationMs.toFixed(1)} auditAndMandatoryReplayMs=${auditMs.toFixed(1)} receiptHashMs=${digestMs.toFixed(1)} receiptSerializationMs=${serializationMs.toFixed(1)} logicalReceiptBytes=${logicalBytes} gc=${tour.gc.length} heapAfterAuditMiB=${(process.memoryUsage().heapUsed/1048576).toFixed(1)} stages=${stages.map((x:any)=>`${x.starters}/${x.otl}/${x.ticks}/${x.slices}`).join(';')}`)
  console.log(`PASS BK6-C.3A in-memory 400km reference captured at ${baselinePath}`);return
 }
 if(mode==='grand-tour'){
  const stress21=makeBK6RealisticDistancePacket(true)
  assert.ok(stress21.stages.length===21&&stress21.stages.reduce((n:number,s:any)=>n+s.input.distanceKm,0)>=3000)
  assert.equal(carryoverDigest(stress21),'7965fc3d7ee2064df71887c3ead04cd30d387609f98acbe524894d0d9beaa747',
   'actual Grand Tour execution requires the reviewed deterministic packet identity')
  return runBK6C3AStressPath(stress21,join(process.cwd(),'.bk6-test-build',`bk6-c3a-grand-tour-${Date.now()}`),null)
 }
 const baseline=JSON.parse(readFileSync(baselinePath,'utf8'))
 assert.equal(baseline.packetSha256,packetSha256,'bounded mode must use the exact frozen C2 packet from the in-memory baseline')
 const storeRoot=join(process.cwd(),'.bk6-test-build',`bk6-c3a-stage-store-${Date.now()}`)
 return runBK6C3AStressPath(stress,storeRoot,baseline)
}
function runBK6C3AStressPath(stress:any,storeRoot:string,baseline:any){
 mkdirSync(storeRoot,{recursive:false})
 const packetSha256=carryoverDigest(stress),stageBytes:number[]=[],heapSamples:any[]=[]
 const stageSummaries:any[]=[]
 const generationStart=performance.now(),tour=reviewCombinedMultistagePhysicalTour({packet:stress,expectedPacketSha256:packetSha256,stageSink:(report:any,index:number)=>{
  const key=`stage-${String(index+1).padStart(2,'0')}.json`,finalPath=join(storeRoot,key),temporaryPath=finalPath+'.tmp',json=JSON.stringify(report)
  writeFileSync(temporaryPath,json,{flag:'wx'});renameSync(temporaryPath,finalPath);stageBytes[index]=statSync(finalPath).size
  const physical=report.physicalReceipt,ticks=physical.ticks??[]
  const physicalReceiptBytes=carryoverMeasureStageSequence({header:{},stageCount:1,loadStage:()=>physical}).byteLength-13
  assert.equal(physicalReceiptBytes,Buffer.byteLength(JSON.stringify(physical),'utf8'),'reported physical receipt byte size matches ordinary JSON serialization')
  stageSummaries[index]={stage:index+1,distanceKm:stress.stages[index].input.distanceKm,starters:physical.classification.length,
   finishers:report.sportingRows.filter((x:any)=>x.status==='finished').length,otl:report.sportingRows.filter((x:any)=>x.status==='otl').length,
   ticks:ticks.length,splits:ticks.reduce((n:number,t:any)=>n+(t.separations?.length??0),0),contacts:ticks.reduce((n:number,t:any)=>n+(t.contacts?.length??0),0),
   incidentEvents:physical.incidentEvents?.length??0,receiptBytes:physicalReceiptBytes,stageReportBytes:stageBytes[index],stageReportSha256:report.receiptSha256}
  heapSamples.push({phase:'generation',stage:index+1,heapMiB:process.memoryUsage().heapUsed/1048576})
  return key
 }}),generationMs=performance.now()-generationStart
 assert.equal(tour.stages.length,stress.stages.length)
 if(baseline)assert.equal(tour.stages.length,baseline.stages.length)
 const loadStage=(i:number,reference:any)=>{
  assert.equal(reference.storageKey,`stage-${String(i+1).padStart(2,'0')}.json`,'stage-store key must be canonical, ordered and path traversal free')
  const path=resolve(storeRoot,reference.storageKey);assert.equal(resolve(path),join(storeRoot,reference.storageKey))
  const report=JSON.parse(readFileSync(path,'utf8'));heapSamples.push({phase:'audit-load',stage:i+1,heapMiB:process.memoryUsage().heapUsed/1048576});return report
 }
 const {stages:references,...header}=tour
 const digestStart=performance.now(),logical=carryoverMeasureStageSequence({header,stageCount:references.length,loadStage:(i:number)=>{
  const report=loadStage(i,references[i]);assert.equal(carryoverDigest(report),references[i].stageReportSha256,'stored full stage report hash differs from frozen reference')
  if(baseline){const expected=baseline.stages[i];assert.equal(references[i].stageReportSha256,expected.stageReportSha256);assert.equal(report.receiptSha256,expected.receiptSha256)
   assert.equal(carryoverDigest(report.physicalReceipt),expected.physicalReceiptSha256);assert.equal(carryoverDigest(report.physicalClassification),expected.classificationSha256)}
  return report
 }}),digestMs=performance.now()-digestStart
 if(baseline){assert.equal(logical.digest,baseline.logicalTourSha256,'bounded canonical SHA-256 must equal the existing in-memory tour receipt digest')
  assert.equal(logical.byteLength,baseline.logicalTourBytes,'bounded canonical UTF-8 bytes must equal the existing in-memory tour serialization')
  assert.equal(header.gcSha256,baseline.gcSha256);assert.equal(header.finalReceiptSha256,baseline.finalReceiptSha256)}
 const manifest={version:'043BK6_C3A_STAGE_STORE_V1',packetSha256,logicalTourSha256:logical.digest,logicalTourBytes:logical.byteLength,header,references,stageFiles:stageBytes.map((bytes:number,index:number)=>({stage:index+1,key:references[index].storageKey,bytes,sha256:references[index].stageReportSha256}))}
 writeFileSync(join(storeRoot,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
 const auditStart=performance.now(),ok=auditCombinedAccountingTourFromStageStore({packet:stress,expectedPacketSha256:packetSha256,receipt:tour,loadStageReport:loadStage}),auditMs=performance.now()-auditStart
 assert.equal(ok,true,'stored reports must pass the complete existing independent audit and mandatory physical replay')
 const physicalBytes=stageBytes.reduce((n:number,x:number)=>n+x,0),heap=process.memoryUsage().heapUsed/1048576
 for(const s of stageSummaries)console.log(`INFO BK6-C.3A stage${s.stage}: distanceKm=${s.distanceKm} starters=${s.starters} finishers=${s.finishers} OTL=${s.otl} ticks=${s.ticks} splits=${s.splits} contacts=${s.contacts} incidentEvents=${s.incidentEvents} receiptBytes=${s.receiptBytes} stageReportBytes=${s.stageReportBytes} stageReceiptSha256=${s.stageReportSha256}`)
 console.log(`INFO BK6-C.3A ${stress.stages.length===21?'21-stage Grand Tour':'stage-store verification'}: generationMs=${generationMs.toFixed(1)} independentAuditAndMandatoryReplayMs=${auditMs.toFixed(1)} streamedDigestMs=${digestMs.toFixed(1)} logicalReceiptBytes=${logical.byteLength} stageEvidenceBytes=${physicalBytes} stageReportCount=${references.length} gc=${tour.gc.length} heapAfterAuditMiB=${heap.toFixed(1)} stageHeapSamplesMiB=${heapSamples.map((x:any)=>`${x.phase}${x.stage}:${x.heapMiB.toFixed(0)}`).join(',')}`)
 if(stress.stages.length===21){
  const marker={version:'043BK6_C3A_GRAND_TOUR_AUDIT_COMPLETE_V1',packetSha256,logicalTourSha256:logical.digest,stageCount:21,
   stageReportSha256s:references.map((x:any)=>x.stageReportSha256),allStagesIndependentlyAudited:true,mandatoryPhysicalReplayPassed:true,
   completedAtUtc:new Date().toISOString()}
  writeFileSync(join(storeRoot,'audit-complete.json'),JSON.stringify(marker,null,2)+'\n',{flag:'wx'})
  console.log(`PASS BK6-C.3A GRAND TOUR AUDIT COMPLETE: stages=21 tourSha256=${logical.digest} marker=${join(storeRoot,'audit-complete.json')}`)
 }else if(baseline)console.log(`PASS BK6-C.3A exact 400km in-memory/stage-store equivalence: tourSha256=${logical.digest}; stage reports, physical receipts, classifications, GC and final ledger hashes match; complete audits and mandatory replays passed`)
 else console.log(`PASS BK6-C.3A staged ${references.length}-stage audit path`)
}
if(process.argv.includes('--prepare-grand-tour')){runBK6C3A('prepare-grand-tour');process.exit(0)}
if(process.argv.includes('--capture-c2-baseline')){runBK6C3A('baseline');process.exit(0)}
if(process.argv.includes('--bounded-memory-equivalence')){runBK6C3A('bounded');process.exit(0)}
if(process.argv.includes('--grand-tour-stress')){runBK6C3A('grand-tour');process.exit(0)}
if(process.argv.includes('--realistic-distance-stress')){runBK6RealisticDistanceStress();process.exit(0)}
function rehashTour(tour:any){
 for(let i=0;i<tour.stages.length;i++){
  const stage=tour.stages[i].receipt
  if(i)stage.priorSha256=carryoverDigest(tour.stages[i-1].receipt)
  stage.workloadSha256=carryoverDigest(stage.riders.map((r:any)=>r.workload))
  tour.stages[i].receiptSha256=carryoverDigest(stage)
 }
 const last=tour.stages.at(-1).receipt
 const prior={version:'043AH_tour_stage_receipt_v1',provenance:P,official:false,hostedWriteAllowed:false,accountingAllowed:false,
  raceId:last.raceId,stageId:last.stageId,stageNumber:last.stageNumber,date:last.date,runHistory:last.runHistory,combinedReceiptSha256:carryoverDigest(last),
  riders:last.riders.map((r:any)=>({riderId:r.riderId,teamId:r.teamId,status:r.status,persistedFatigue:r.persistedFatigue,availabilityStatus:r.availabilityStatus,
   selectionBlocked:r.selectionBlocked,withdrawal:r.withdrawal,injuries:r.injuries})),resources:last.resources.map((r:any)=>r.after),gc:last.gc}
 tour.finalReceiptSha256=carryoverDigest(prior);return tour
}
function verifyMinimumFieldRefusal(){
 const belowEngineFloor=packet(3)
 belowEngineFloor.stages[0].input.riders=belowEngineFloor.stages[0].input.riders.slice(0,23)
 assert.throws(()=>run(belowEngineFloor),/combined physical engine minimum|BK6 versioned opt-in/,
  'a sub-floor legacy roster must fail closed instead of entering the BK6 small-field engine without its explicit opt-in')
}

const three=packet(3),t0=performance.now(),threeOut=run(three),threeMs=performance.now()-t0
assert.throws(()=>reviewCombinedMultistagePhysicalTour({packet:three,expectedPacketSha256:carryoverDigest(three),stageSink:()=> 'not-admitted'}),
 /stage-by-stage receipt storage is admitted only by explicit BK6 opt-in/,'bounded stage storage remains unavailable to legacy BK5 tours')
assert.equal(threeOut.stages.length,3);assert.equal(threeOut.stages[0].physicalClassification.length,25)
assert.ok(threeOut.stages.every((s:any)=>s.receipt.riders.length===25&&s.receipt.resources.length===resources.length))
assert.ok(threeOut.stages[0].physicalReceipt.incidentEvents.some((e:any)=>e.kind==='incident_onset'))
const mixedReceipt=threeOut.stages[1].physicalReceipt,mixedSlices=mixedReceipt.ticks.flatMap((t:any)=>t.groups.flatMap((g:any)=>g.slices))
assert.ok(mixedReceipt.echelonTicks?.length===mixedReceipt.ticks.length,'middle stage must execute audited echelon formation each tick')
assert.ok(mixedSlices.some((s:any)=>s.materialSurface==='severe_cobble'&&s.wetnessIntervalId==='bk5-wet-rain'&&s.roadConstraint?.surface==='wet'),
 'mixed middle stage must physically traverse wet severe cobbles in changing rain')
assert.ok(mixedSlices.some((s:any)=>s.sourceWeatherSnapshotId==='bk5-weakening-wind'),'mixed middle stage must use its dynamic weakening-wind transition')
assert.ok(mixedSlices.some((s:any)=>Object.values(s.echelonShelterMultiplierByRider??{}).some((v:any)=>v<1)),
 'variable-width middle stage must apply individually witnessed echelon shelter')
assert.ok(mixedReceipt.ticks.flatMap((t:any)=>t.groups).some((g:any)=>Object.values(g.crosswindExposureAfterByRider??{}).some((v:any)=>v>0)),
 'mixed middle stage must independently record actual crosswind exposure')
const mixedCrosswindSplits=mixedReceipt.ticks.flatMap((t:any)=>t.separations??[]).filter((e:any)=>e.trigger==='crosswind')
assert.ok(mixedCrosswindSplits.some((e:any)=>e.riderIds.includes(riders[1].riderId)),
 'mixed BK3 stage must naturally separate the weak rider under measured crosswind exposure and positive constrained pace deficit')
const splitRider=mixedCrosswindSplits.find((e:any)=>e.riderIds.includes(riders[1].riderId)).riderIds[0]
const splitSporting=threeOut.stages[1].sportingRows.find((r:any)=>r.riderId===splitRider)
assert.equal(splitSporting.physicalElapsedSeconds,mixedReceipt.classification.find((r:any)=>r.riderId===splitRider).finishTimeSeconds,
 'sporting projection preserves the actual crosswind-separated rider finish time')
const splitNextReady=threeOut.stages[2].ready.rows.find((r:any)=>r.riderId===splitRider)
assert.equal(splitNextReady.condition.fatigueBeforeStage,reviewOfficialRaceNight(threeOut.stages[2].recoveryReceipts.find((r:any)=>r.riderId===splitRider)).fatigue,
 'next-stage preparation uses the crosswind-affected prior result and dated recovery')
assert.ok(threeOut.stages[1].recoveryReceipts.length===25)
assert.ok(threeOut.stages[0].receipt.riders.some((r:any)=>r.persistedFatigue>0))
const carryRider=threeOut.stages[0].receipt.riders.find((r:any)=>r.riderId===riders[1].riderId),nextReady=threeOut.stages[1].ready.rows.find((r:any)=>r.riderId===riders[1].riderId)
const recoveryEvidence=threeOut.stages[1].recoveryReceipts.find((r:any)=>r.riderId===riders[1].riderId)
assert.equal(nextReady.priorStatus,'finished');assert.equal(nextReady.condition.fatigueBeforeStage,reviewOfficialRaceNight(recoveryEvidence).fatigue)
assert.notEqual(nextReady.condition.startingEnergy,threeOut.stages[0].receipt.riders.find((r:any)=>r.riderId===riders[1].riderId).workload.startEnergy,
 'the next stage must start from dated recovery and prior-stage fatigue, not copied initial stamina')
assert.ok(threeOut.stages[0].receipt.resources.some((r:any)=>r.before.resourceType==='equipment'&&r.after.condition<r.before.condition))
assert.ok(threeOut.stages[1].receipt.resources.some((r:any)=>r.before.resourceType==='supply'&&r.after.quantity<r.before.quantity))
assert.ok(threeOut.stages[2].receipt.resources.filter((r:any)=>r.before.resourceType==='supply').every((r:any)=>r.before.quantity===0&&r.after.quantity===0),
 'short stock remains depleted and receives no fictional allocation')
const stageOneOtl=threeOut.stages[0].sportingRows.filter((r:any)=>r.status==='otl').map((r:any)=>r.riderId)
assert.ok(stageOneOtl.includes(riders[0].riderId),'controlled repair beyond the five-percent limit produces an actual OTL')
assert.ok(stageOneOtl.every((riderId:string)=>!threeOut.stages[1].physicalClassification.some((r:any)=>r.riderId===riderId)&&
 !threeOut.stages[2].physicalClassification.some((r:any)=>r.riderId===riderId)),'OTL rider remains permanently excluded without re-entry')
assert.ok(threeOut.gc.length>0&&threeOut.stages[2].receipt.runHistory.length===3)
assert.equal(auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:threeOut}),true)
const actualIncidentReceipt=threeOut.stages[0].physicalReceipt,incidentCard=actualIncidentReceipt.evidence.incident
const onset=actualIncidentReceipt.incidentEvents.find((e:any)=>e.kind==='incident_onset'),distanceToFinish=actualIncidentReceipt.evidence.stage.distanceKm-onset.kilometre
const unchangedPhysical=actualIncidentReceipt.classification.find((r:any)=>r.riderId===incidentCard.riderId)
const projected=(sprintZoneKm:number)=>reviewCombinedSportingProjection({receipt:actualIncidentReceipt,incident:incidentCard,
 policy:{...three.stages[0].policy,flatFinish:true,sprintZoneKm}}).rows.find((r:any)=>r.riderId===incidentCard.riderId)
const outsideProtection=projected(Math.max(0,distanceToFinish-.001)),insideProtection=projected(Math.min(5,distanceToFinish+.001)),boundaryProtection=projected(distanceToFinish)
 if(!outsideProtection||!insideProtection||!boundaryProtection||!unchangedPhysical)throw new Error('incident sporting projection omitted an expected rider')
assert.equal(outsideProtection.protectionIncidentId,null);assert.equal(outsideProtection.status,'otl')
assert.equal(insideProtection.protectionIncidentId,incidentCard.incidentId);assert.equal(insideProtection.status,'finished')
assert.equal(boundaryProtection.protectionIncidentId,incidentCard.incidentId,'the exact sprint-zone boundary is eligible under the accepted inclusive rule')
 for(const row of [outsideProtection,insideProtection,boundaryProtection])assert.equal(row.physicalElapsedSeconds,unchangedPhysical.finishTimeSeconds,
 'sporting time protection never changes physical finish time or rank')
console.log('PASS actual BK4 sprint-zone incident protection: inside, outside and inclusive boundary preserve physical result and affect OTL')
console.log(`PASS 1/4 combined physical mode, BK4 incident-to-sporting/fatigue projection, reserve once, equipment wear, supply, permanent OTL and 3-stage GC (${threeMs.toFixed(1)} ms)`)
if(process.argv.includes('--three-stage-only')){console.log('PASS targeted 25-rider initial / 24-rider continuing mixed three-stage integration');process.exit(0)}
if(process.argv.includes('--otl-floor-only')){verifyMinimumFieldRefusal();console.log('PASS sub-floor roster fails closed');process.exit(0)}

function makeBK6Packet(rosterSize:number){
 const p=packet(3),chosen=riders.slice(0,rosterSize),riderIds=new Set(chosen.map(r=>r.riderId)),teamIds=new Set(chosen.map(r=>r.teamId))
 p.firstSource=structuredClone(p.firstSource)
 const keepResources=new Set<string>()
 for(const setup of setups.filter(x=>riderIds.has(x.riderId)))for(const component of setup.components)keepResources.add(component.resourceId)
 for(const [teamIndex,teamId] of teams.entries())if(teamIds.has(teamId))keepResources.add(`supply-${teamIndex}`)
 p.bk6={version:'043BK6_combined_multistage_v1',enabled:true}
 p.firstSource.participants=p.firstSource.participants.filter((x:any)=>riderIds.has(x.rider_id))
 p.firstSource.riderRows=p.firstSource.riderRows.filter((x:any)=>riderIds.has(x.rider_id))
 p.firstSource.modifierRows=p.firstSource.modifierRows.filter((x:any)=>riderIds.has(x.rider_id))
 p.initialResources=p.initialResources.filter((x:any)=>keepResources.has(x.resourceId))
 for(let i=0;i<p.stages.length;i++){
  const s=p.stages[i]
  s.input.riders=s.input.riders.filter((x:any)=>riderIds.has(x.riderId))
  s.input.teams=s.input.teams.map((t:any)=>{const members=t.riderIds.filter((id:string)=>riderIds.has(id));return {...t,riderIds:members,captainRiderId:members.includes(t.captainRiderId)?t.captainRiderId:members[0]}}).filter((t:any)=>t.riderIds.length)
  s.resourceRequests=s.resourceRequests.filter((x:any)=>keepResources.has(x.resourceId))
  s.modifierRows=s.modifierRows.filter((x:any)=>riderIds.has(x.rider_id))
  s.energyBinding.supplies=s.energyBinding.supplies.filter((x:any)=>teamIds.has(x.teamId))
  s.mechanicalBinding.setups=s.mechanicalBinding.setups.filter((x:any)=>riderIds.has(x.riderId))
  if(s.equipmentPerformanceRows)s.equipmentPerformanceRows=s.equipmentPerformanceRows.filter((x:any)=>riderIds.has(x.riderId))
  s.recovery=s.recovery.filter((x:any)=>riderIds.has(x.riderId))
  let evidence=s.combinedPhysical.evidence
  if(i===2){evidence=structuredClone(p.stages[1].combinedPhysical.evidence);s.combinedPhysical={mode:'043BK3_combined_crosswind_echelon_v1',evidence}}
  evidence.stage=s.input
  evidence.descendingCapabilities=evidence.descendingCapabilities.filter((x:any)=>riderIds.has(x.riderId))
  evidence.supply=Object.fromEntries(Object.entries(evidence.supply).filter(([id])=>riderIds.has(id)))
 }
 return p
}
if(process.argv.includes('--bk6-only')){
 const bk6=makeBK6Packet(24),started=performance.now(),bk6Out=run(bk6),bk6Ms=performance.now()-started
 assert.deepEqual(bk6.stages.map((s:any)=>s.input.distanceKm),[2,2,2])
 assert.deepEqual(bk6Out.stages.map((s:any)=>s.physicalReceipt.physicalMode),['bk4','bk3','bk3'])
 assert.equal(bk6Out.stages[0].physicalReceipt.classification.length,24)
 assert.ok(bk6Out.stages[0].physicalReceipt.incidentEvents.some((e:any)=>e.kind==='incident_onset'))
 assert.ok(bk6Out.stages[0].physicalReceipt.equipmentAdjustments&&bk6Out.stages[0].receipt.physicalEvidenceSha256,
  'BK6 BK4 must retain the frozen equipment evidence in the audited physical receipt')
 assert.ok(bk6Out.stages[0].sportingRows.some((x:any)=>x.status==='otl'))
 const eliminated=bk6Out.stages[0].sportingRows.filter((x:any)=>x.status==='otl').map((x:any)=>x.riderId)
 assert.ok(bk6Out.stages[1].physicalReceipt.classification.length<24,'BK6 must continue below the legacy 24-rider floor')
 assert.ok(bk6Out.stages.slice(1).every((s:any)=>eliminated.every((id:string)=>!s.physicalReceipt.classification.some((r:any)=>r.riderId===id))),
  'an actual OTL rider must remain excluded from later physical starts')
 assert.ok(eliminated.every((id:string)=>!bk6Out.gc.some((r:any)=>r.riderId===id)),'permanent OTL riders cannot enter cumulative GC')
 assert.equal(bk6Out.stages[1].recoveryReceipts.length,24,'full-roster dated recovery includes prior OTL records')
 assert.ok(bk6Out.stages[0].receipt.resources.some((r:any)=>r.before.resourceType==='supply'&&r.after.quantity<r.before.quantity),
  'BK6 physical starters consume allocated synthetic supplies once')
 assert.ok(bk6Out.stages[0].receipt.resources.some((r:any)=>r.before.resourceType==='equipment'&&r.after.condition<r.before.condition),
  'BK6 BK4 equipment assignments accrue existing mileage wear')
 const bk6AuditStart=performance.now();assert.equal(auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:bk6Out}),true)
 const bk6AuditMs=performance.now()-bk6AuditStart
 console.log(`INFO BK6 three-stage continuation: distances=${bk6.stages.map((s:any)=>s.input.distanceKm).join('/')}km starters=${bk6Out.stages.map((s:any)=>s.physicalReceipt.classification.length).join('/')} OTL=${eliminated.length} stage1Mode=bk4 laterModes=bk3 generationMs=${bk6Ms.toFixed(1)} auditReplayMs=${bk6AuditMs.toFixed(1)}`)

 const singleton=makeBK6Packet(2),singleStart=performance.now(),singleOut=run(singleton),singletonMs=performance.now()-singleStart
 assert.equal(singleOut.stages[0].physicalReceipt.classification.length,2)
 assert.ok(singleOut.stages[0].sportingRows.some((x:any)=>x.status==='otl'))
 assert.deepEqual(singleOut.stages.slice(1).map((s:any)=>s.physicalReceipt.classification.length),[1,1],
  'actual BK4 sporting OTL must produce singleton BK6 continuation on both subsequent stages')
 const singletonAuditStart=performance.now();assert.equal(auditCombinedAccountingTour({packet:singleton,expectedPacketSha256:carryoverDigest(singleton),receipt:singleOut}),true)
 const singletonAuditMs=performance.now()-singletonAuditStart
 console.log(`INFO BK6 singleton continuation control: starters=${singleOut.stages.map((s:any)=>s.physicalReceipt.classification.length).join('/')} generationMs=${singletonMs.toFixed(1)} auditReplayMs=${singletonAuditMs.toFixed(1)}`)
 const priorStage=singleOut.stages[0].receipt,priorForReadiness={version:'043AH_tour_stage_receipt_v1',provenance:P,official:false,hostedWriteAllowed:false,accountingAllowed:false,
  raceId:priorStage.raceId,stageId:priorStage.stageId,runId:priorStage.runId,stageNumber:priorStage.stageNumber,date:priorStage.date,runHistory:priorStage.runHistory,combinedReceiptSha256:carryoverDigest(priorStage),
  riders:priorStage.riders.map((r:any)=>({riderId:r.riderId,teamId:r.teamId,status:r.status,persistedFatigue:r.persistedFatigue,availabilityStatus:r.availabilityStatus,selectionBlocked:r.selectionBlocked,withdrawal:r.withdrawal,injuries:r.injuries})),resources:priorStage.resources.map((r:any)=>r.after),gc:priorStage.gc}
  const stage2=singleton.stages[1],stage2Source:any=structuredClone(singleton.firstSource),readiness2=singleOut.stages[1].ready
 stage2Source.stageId=stage2.input.stageId;stage2Source.runId=stage2.runId;stage2Source.date=stage2.date;stage2Source.stageNumber=2;stage2Source.difficultyCategory=stage2.difficultyCategory
 stage2Source.prior=priorForReadiness;stage2Source.expectedPriorSha256=carryoverDigest(priorForReadiness);stage2Source.recoveryReceipts=singleOut.stages[1].recoveryReceipts
 stage2Source.participants=stage2Source.participants.map((p:any)=>({...p,stage_id:stage2.input.stageId,selection_blocked:priorForReadiness.riders.find((r:any)=>r.riderId===p.rider_id).selectionBlocked}))
 stage2Source.riderRows=stage2Source.riderRows.map((r:any)=>{const ready=readiness2.rows.find((x:any)=>x.riderId===r.rider_id);return {...r,stage_id:stage2.input.stageId,fatigue_before_stage:ready.condition.fatigueBeforeStage,fatigue:ready.condition.fatigueBeforeStage,start_stamina:null,availability_status:ready.condition.availabilityStatus}})
 stage2Source.modifierRows=stage2.modifierRows
  assert.throws(()=>bindTourStageReadiness({source:stage2Source,expectedSourceSha256:carryoverDigest(stage2Source),input:stage2.input,minimumStarters:1} as any),/unsupported mixed starter readiness/,
  'public later-stage readiness rejects the caller-supplied singleton floor even with a valid one-starter carryover; BK6 uses its private binder')

 const solo=makeBK6Packet(1)
 solo.stages[0].combinedPhysical={mode:'043BK3_combined_crosswind_echelon_v1',evidence:structuredClone(solo.stages[1].combinedPhysical.evidence)}
 solo.stages[0].combinedPhysical.evidence.stage=solo.stages[0].input
  assert.throws(()=>buildFrozenReadinessReview({source:solo.firstSource,expectedSourceSha256:carryoverDigest(solo.firstSource),minimumRosterSize:1} as any),
  /complete unique roster required/,'the public legacy readiness API retains its two-rider minimum')
 const soloStart=performance.now(),soloOut=run(solo),soloMs=performance.now()-soloStart
 assert.deepEqual(soloOut.stages.map((s:any)=>s.physicalReceipt.classification.length),[1,1,1],
  'an explicit BK6 first-stage singleton must remain eligible across the frozen tour schedule')
 const soloAuditStart=performance.now();assert.equal(auditCombinedAccountingTour({packet:solo,expectedPacketSha256:carryoverDigest(solo),receipt:soloOut}),true)
 const soloAuditMs=performance.now()-soloAuditStart
 console.log(`INFO BK6 singleton-from-start control: starters=1/1/1 generationMs=${soloMs.toFixed(1)} auditReplayMs=${soloAuditMs.toFixed(1)}`)

 const zero=makeBK6Packet(2);zero.firstSource.participants=zero.firstSource.participants.map((p:any)=>({...p,selected:false}))
 assert.throws(()=>run(zero),/zero eligible starters/)
 const malformed=structuredClone(bk6);malformed.bk6.version='unrecognized'
 assert.throws(()=>run(malformed),/versioned BK6 full-scale tour opt-in/)
 const legacyOptIn=structuredClone(bk6);delete legacyOptIn.bk6
 assert.throws(()=>run(legacyOptIn),'removing the BK6 opt-in must not authorize the BK6 fixture under legacy BK5 rules')
 const rehashStageChain=(tour:any)=>{
  for(let i=0;i<tour.stages.length;i++){const stage=tour.stages[i].receipt;if(i)stage.priorSha256=carryoverDigest(tour.stages[i-1].receipt)
   stage.workloadSha256=carryoverDigest(stage.riders.map((r:any)=>r.workload));tour.stages[i].receiptSha256=carryoverDigest(stage)}
  tour.gcSha256=carryoverDigest(tour.gc);const last=tour.stages.at(-1).receipt
  const prior={version:'043AH_tour_stage_receipt_v1',provenance:P,official:false,hostedWriteAllowed:false,accountingAllowed:false,raceId:last.raceId,
   stageId:last.stageId,stageNumber:last.stageNumber,date:last.date,runHistory:last.runHistory,combinedReceiptSha256:carryoverDigest(last),
   riders:last.riders.map((r:any)=>({riderId:r.riderId,teamId:r.teamId,status:r.status,persistedFatigue:r.persistedFatigue,availabilityStatus:r.availabilityStatus,
    selectionBlocked:r.selectionBlocked,withdrawal:r.withdrawal,injuries:r.injuries})),resources:last.resources.map((r:any)=>r.after),gc:last.gc}
  tour.finalReceiptSha256=carryoverDigest(prior);return tour
 }
 const reentry=structuredClone(bk6Out),otlId=eliminated[0],lastReport=reentry.stages.at(-1)
 lastReport.physicalClassification.push({...bk6Out.stages[0].physicalClassification.find((x:any)=>x.riderId===otlId)})
 lastReport.receipt.physicalClassificationSha256=carryoverDigest(lastReport.physicalClassification);rehashStageChain(reentry)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:reentry}),/physical receipt checksum|classification copy/,
  'rehashed OTL rider re-entry is refused against the audited physical receipt')
 const wrongFilter=structuredClone(bk6Out),dnsRow=wrongFilter.stages[1].ready.rows.find((x:any)=>x.riderId===otlId);dnsRow.startStatus='starter'
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:rehashStageChain(wrongFilter)}),/readiness or next-stage starting stamina/,
  'a forged starter set cannot re-admit a permanently eliminated rider')
 const forgedGc=structuredClone(bk6Out);forgedGc.gc[0].totalTimeSeconds+=1
 const lastGc=forgedGc.stages.at(-1);lastGc.gc=structuredClone(forgedGc.gc);lastGc.receipt.gc=structuredClone(forgedGc.gc)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:rehashStageChain(forgedGc)}),/independent cumulative classification/,
  'rehashed cumulative GC forgery is independently rejected')
 const duplicateWork=structuredClone(bk6Out);duplicateWork.stages[0].receipt.riders[0].workload.startEnergy+=1
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:rehashStageChain(duplicateWork)}),/workload inputs|persistent fatigue calculation/,
  'duplicated or forged physical workload is independently rejected')
 const invalidResource=structuredClone(bk6Out);invalidResource.stages[1].receipt.resources[0].before.quantity+=1
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:rehashStageChain(invalidResource)}),/resource allocation quantity, consumption, mileage wear, ownership, or condition continuity/,
  'incorrect cross-stage inventory carryover is independently rejected')
 const forgedAuthority=structuredClone(bk6Out);forgedAuthority.stages[0].receipt.official=true;rehashStageChain(forgedAuthority)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:forgedAuthority}),/authority flags/,
  'rehashed stage authority escalation is independently rejected')
 const alteredSchedule=structuredClone(bk6Out);alteredSchedule.schedule[0].date='2026-01-07';alteredSchedule.scheduleSha256=carryoverDigest(alteredSchedule.schedule)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:alteredSchedule}),/frozen stage schedule/,
  'forged and rehashed schedule metadata is independently rejected')
 const wrongStageScheduleHash=structuredClone(bk6Out);wrongStageScheduleHash.stages[0].receipt.scheduleSha256='forged';rehashStageChain(wrongStageScheduleHash)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:wrongStageScheduleHash}),/schedule hash/,
  'rehashed per-stage schedule digest forgery is independently rejected')
 const wrongRaceIdentity=structuredClone(bk6Out);wrongRaceIdentity.stages[0].receipt.raceId=id(77);rehashStageChain(wrongRaceIdentity)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:wrongRaceIdentity}),/race identity/,
  'rehashed foreign race identity is independently rejected')
 const wrongEvidenceDigest=structuredClone(bk6Out);wrongEvidenceDigest.stages[0].receipt.physicalEvidenceSha256='forged';rehashStageChain(wrongEvidenceDigest)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:wrongEvidenceDigest}),/physical evidence digest/,
  'rehashed physical evidence digest forgery is independently rejected')
 const unknownReceiptField=structuredClone(bk6Out);unknownReceiptField.stages[0].receipt.unreviewedField='forged';rehashStageChain(unknownReceiptField)
 assert.throws(()=>auditCombinedAccountingTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:unknownReceiptField}),/missing\/unknown fields/,
  'rehashed unknown stage receipt fields are rejected')
 const rosterDrift=structuredClone(bk6),driftingRider=rosterDrift.stages[1].input.riders[0]
 rosterDrift.stages[1].input.riders[0]={...driftingRider,attributes:{...driftingRider.attributes}}
 rosterDrift.stages[1].input.riders[0].attributes.flat++
 assert.throws(()=>auditCombinedAccountingTour({packet:rosterDrift,expectedPacketSha256:carryoverDigest(rosterDrift),receipt:bk6Out}),/original full tour roster/,
  'a newly hashed packet cannot alter rider capabilities between stages')
 const stageStoreRoot=join(process.cwd(),'.bk6-test-build',`bk6-stage-store-contract-${Date.now()}`);mkdirSync(stageStoreRoot,{recursive:false})
 const storedTour=reviewCombinedMultistagePhysicalTour({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),stageSink:(report:any,index:number)=>{
  const key=`stage-${index+1}.json`;writeFileSync(join(stageStoreRoot,key),JSON.stringify(report),{flag:'wx'});return key
 }})
 assert.ok(storedTour.stages.every((x:any)=>!Object.hasOwn(x,'physicalReceipt')&&typeof x.stageReportSha256==='string'),
  'stage-store tour header retains references and hashes, not the physical receipts in memory')
 const loadStored=(index:number,ref:any)=>{assert.equal(ref.storageKey,`stage-${index+1}.json`);return JSON.parse(readFileSync(join(stageStoreRoot,ref.storageKey),'utf8'))}
 assert.equal(auditCombinedAccountingTourFromStageStore({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:storedTour,loadStageReport:loadStored}),true,
  'the stored receipt path runs the complete existing independent audit and mandatory physical replay')
 const reorderedStore=structuredClone(storedTour);[reorderedStore.stages[0],reorderedStore.stages[1]]=[reorderedStore.stages[1],reorderedStore.stages[0]]
 assert.throws(()=>auditCombinedAccountingTourFromStageStore({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:reorderedStore,loadStageReport:loadStored}),/invalid or reordered/)
 assert.throws(()=>auditCombinedAccountingTourFromStageStore({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:storedTour,loadStageReport:(index:number,ref:any)=>index===1?undefined:loadStored(index,ref)}),/stored stage report hash/)
 assert.throws(()=>auditCombinedAccountingTourFromStageStore({packet:bk6,expectedPacketSha256:carryoverDigest(bk6),receipt:storedTour,loadStageReport:(index:number,ref:any)=>{
  const report=loadStored(index,ref);if(index===1)report.receipt.raceId=id(777);return report
 }}),/stored stage report hash/,'altered stored evidence is rejected before accepted hashes can be reused')
 console.log('PASS BK6-C.3A stage store rejects reordered, absent or altered reports and runs the unchanged audit path')
 const automaticStoreRoot=join(process.cwd(),'.bk6-test-build',`bk6-stage-store-auto-mkdir-${Date.now()}`)
 assert.equal(existsSync(automaticStoreRoot),false,'small fixture starts without a pre-created stage directory')
 runBK6C3AStressPath(makeBK6Packet(24),automaticStoreRoot,null)
 assert.ok(existsSync(join(automaticStoreRoot,'stage-01.json'))&&existsSync(join(automaticStoreRoot,'manifest.json')),
  'shared BK6 stage-store runner initializes its destination before writing the first report')
 assert.equal(existsSync(join(automaticStoreRoot,'audit-complete.json')),false,
  'the 21-stage Grand Tour audit marker is not emitted for a small control fixture')
 console.log('PASS BK6-C.3A shared stage-storage directory initialization with a small three-stage fixture')
 console.log('PASS BK6 adversarial tour checks reject OTL re-entry, wrong starters, forged GC/workload/resources, authority flags, schedule/race/evidence metadata, unknown receipt fields and roster drift')
 console.log('PASS BK6.1 versioned BK3/BK4 full-scale tour integration, sub-24 OTL continuation and singleton continuation')
 process.exit(0)
}

if(!process.argv.includes('--audit-only')){
const grand=packet(21),g0=performance.now(),grandOut=run(grand),grandMs=performance.now()-g0
assert.equal(grandOut.stages.length,21);assert.equal(grandOut.stages[0].physicalReceipt.classification.length,25)
assert.ok(grandOut.stages.every((s:any,i:number)=>s.receipt.runHistory.length===i+1&&
 s.physicalReceipt.classification.length===s.ready.rows.filter((r:any)=>r.startStatus==='starter').length))
const priorOtl=new Set<string>()
for(let i=0;i<grandOut.stages.length;i++){
 if(i)assert.ok(grandOut.stages[i].physicalReceipt.classification.every((r:any)=>!priorOtl.has(r.riderId)),'permanent OTL tracking forbids re-entry')
 for(const row of grandOut.stages[i].sportingRows)if(row.status==='otl')priorOtl.add(row.riderId)
}
assert.ok(grandOut.stages.every((s:any)=>s.receipt.physicalReceiptSha256===carryoverDigest(s.physicalReceipt)))
assert.ok(grandOut.stages.at(-1).receipt.resources.some((r:any)=>r.before.resourceType==='supply'&&r.after.quantity===0))
assert.ok(grandOut.stages.at(-1).receipt.resources.some((r:any)=>r.before.resourceType==='equipment'&&r.after.condition<100))
assert.equal(auditCombinedAccountingTour({packet:grand,expectedPacketSha256:carryoverDigest(grand),receipt:grandOut}),true)
console.log(`INFO 21-stage combined Grand Tour: initialRiders=${grandOut.stages[0].physicalReceipt.classification.length} continuingRiders=${grandOut.stages[1].physicalReceipt.classification.length} stages=${grand.stages.length} distanceKm=${grand.stages.reduce((n:number,s:any)=>n+s.input.distanceKm,0)} ticks=${grandOut.stages.reduce((n:number,s:any)=>n+s.physicalReceipt.ticks.length,0)} incidents=${grandOut.stages.reduce((n:number,s:any)=>n+(s.physicalReceipt.incidentEvents?.length??0),0)} runtimeMs=${grandMs.toFixed(1)} heapMiB=${(process.memoryUsage().heapUsed/1048576).toFixed(1)}`)
console.log('PASS 2/4 21-stage combined BK4 physical tour, condition/resource carryover, fatigue/recovery, GC and hash chain')

const missing=structuredClone(three);delete (missing as any).combinedAccounting
assert.throws(()=>run(missing),/frozen tour packet|combined accounting opt-in/)
const unknown=structuredClone(three);unknown.stages[0].combinedPhysical.mode='043BK9_future'
assert.throws(()=>run(unknown),/unknown or mixed accounting package|recognized exclusive BK1/)
const badOrder=structuredClone(three);badOrder.stages[1].date=badOrder.stages[0].date
assert.throws(()=>run(badOrder),/tour packet|schedule, IDs or run order/)
const badRecovery=structuredClone(three);badRecovery.stages[1].recovery.pop()
assert.throws(()=>run(badRecovery),/frozen tour packet|complete daily recovery/)
verifyMinimumFieldRefusal()
console.log('PASS 3/4 explicit admission, mode, stage-order and complete recovery rejection')
}

const forgedLedger=structuredClone(threeOut)
forgedLedger.stages[0].receipt.riders[0].workload.rawFinishEnergy+=1
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:rehashTour(forgedLedger)}),/persistent fatigue calculation|terminal reserve|workload inputs/,
 'rehashed mutually consistent ledger hash cannot conceal forged workload')
const forgedTour=structuredClone(threeOut),fr=forgedTour.stages[0].physicalReceipt
fr.terminalEnergy[fr.classification[0].riderId]+=.25
fr.hash=createCanonicalHashedValue({evidenceSha256:fr.evidenceSha256,ticks:fr.ticks,classification:fr.classification,classificationSha256:fr.classificationSha256,
 terminalEnergy:fr.terminalEnergy,echelonTicks:fr.echelonTicks,incidentEvents:fr.incidentEvents,equipmentAdjustments:fr.equipmentAdjustments,
 official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}).hash
forgedTour.stages[0].receipt.physicalReceiptSha256=carryoverDigest(fr)
forgedTour.stages[0].receiptSha256=carryoverDigest(forgedTour.stages[0].receipt)
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:forgedTour}),/terminal energy|terminal reserve|incident lifecycle|one-time debit|digest/,
 'rehashed terminal reserve tampering is rejected during independent physical audit')
const authority=structuredClone(three);authority.stages[0].combinedPhysical.evidence.accountingAllowed=true
assert.throws(()=>run(authority),/frozen tour packet|unexpected|combined physical|unknown/)
const legacy=structuredClone(three);delete (legacy as any).combinedAccounting
assert.throws(()=>run(legacy),/frozen tour packet|combined accounting opt-in/)
assert.throws(()=>reviewMultistagePhysicalTour({packet:three,expectedPacketSha256:carryoverDigest(three)}),/frozen tour packet required/,
 'the legacy tour adapter does not silently admit BK5 evidence')
const forgedSport=structuredClone(threeOut),sportRow=forgedSport.stages[0].sportingRows.find((r:any)=>r.riderId===riders[0].riderId)
sportRow.protectionIncidentId=incidentCard.incidentId;sportRow.adjustedTimeBeforeLimit=sportRow.groupedElapsedSeconds
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:rehashTour(forgedSport)}),/sporting result|source-group membership/,
 'rehashed sporting projection cannot forge sprint protection or time-limit status')
const forgedRecovery=structuredClone(threeOut);forgedRecovery.stages[1].recoveryReceipts[0].fatigueAfterStage+=.25
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:rehashTour(forgedRecovery)}),/recovery receipt differs/,
 'forged dated recovery evidence is rejected before readiness replay')
const forgedStartingStamina=structuredClone(threeOut);forgedStartingStamina.stages[1].ready=structuredClone(forgedStartingStamina.stages[1].ready)
const startRow=forgedStartingStamina.stages[1].ready.rows.find((r:any)=>r.riderId===riders[1].riderId)
startRow.condition.startingEnergy=Math.max(0,startRow.condition.startingEnergy-.25)
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:rehashTour(forgedStartingStamina)}),/next-stage starting stamina/)
const forgedSupply=structuredClone(threeOut),supplyLedger=forgedSupply.stages[0].receipt.resources.find((r:any)=>r.before.resourceType==='supply')
supplyLedger.after.quantity+=1;supplyLedger.effect.quantityAfter+=1;supplyLedger.effect.quantityUsed=supplyLedger.before.quantity-supplyLedger.after.quantity
forgedSupply.stages[0].resources=forgedSupply.stages[0].receipt.resources
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:rehashTour(forgedSupply)}),/resource allocation quantity/,
 'rehashed, internally consistent resource arithmetic cannot change the approved allocation')
const forgedWear=structuredClone(threeOut),wearLedger=forgedWear.stages[2].receipt.resources.find((r:any)=>r.before.resourceType==='equipment'&&r.effect!==null)
wearLedger.after.condition+=.1;wearLedger.effect.conditionAfter+=.1;wearLedger.effect.conditionUsed=wearLedger.before.condition-wearLedger.after.condition
forgedWear.stages[2].resources=forgedWear.stages[2].receipt.resources
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:rehashTour(forgedWear)}),/resource allocation quantity/,
 'rehashed equipment condition and wear totals must match actual finisher mileage')
const forgedOwner=structuredClone(threeOut),ownerLedger=forgedOwner.stages[2].receipt.resources.find((r:any)=>r.before.resourceType==='equipment')
ownerLedger.before.teamId=teams[ownerLedger.before.teamId===teams[0]?1:0];ownerLedger.after.teamId=ownerLedger.before.teamId
forgedOwner.stages[2].resources=forgedOwner.stages[2].receipt.resources
assert.throws(()=>auditCombinedAccountingTour({packet:three,expectedPacketSha256:carryoverDigest(three),receipt:rehashTour(forgedOwner)}),/inventory opening state|ownership|resource identity/,
 'rehashed foreign equipment ownership is rejected against carried inventory and rider assignment')
console.log('PASS 4/4 independent sporting, recovery/readiness, resource allocation/wear, hash-chain and authority forgery rejection')
