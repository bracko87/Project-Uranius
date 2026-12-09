import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {reviewCombinedMultistagePhysicalTour,reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'
import {auditCombinedAccountingTour,reviewCombinedSportingProjection} from '../scripts/uranius-combined-multistage-accounting-review'
import {reviewOfficialRaceNight} from '../scripts/uranius-original-fatigue-review.mjs'
import {buildFrozenReadinessReview} from '../scripts/uranius-frozen-readiness-review.mjs'
import {createCanonicalHashedValue} from '../src/race-engine/simulation/canonicalSerialization'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
assert.ok(process.argv.slice(2).includes('--offline-only'))
assert.ok(process.argv.slice(2).every(x=>x==='--offline-only'||x==='--three-stage-only'||x==='--otl-floor-only'||x==='--audit-only'||x==='--bk6-only'))
const P='synthetic_review_fixture',id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),raceId=id(1),teams=[id(11),id(12)]
const riders=Array.from({length:25},(_,i)=>({riderId:id(100+i),teamId:teams[i<12?0:1],riderName:`Fictional rider ${i+1}`,teamName:`Fictional team ${i<12?1:2}`,role:i%12?'domestique':'captain',
 attributes:{flat:i===0?35:82,climbing:i===0?98:62,sprint:i===0?34:78,stamina:i===0?55:74,resistance:i===0?58:75,recovery:i===0?76:72,teamwork:i===0?62:78,acceleration:65,timeTrial:68,raceIq:i===0?45:82}}))
const mkInput=(n:number)=>({raceId,stageId:id(200+n),stageName:`Synthetic combined stage ${n}`,stageFormat:'road_race',distanceKm:2,seed:`bk5-${n}`,settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:60},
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
 const input=mkInput(n),stageId=input.stageId,runId=id(300+n),date=`2026-01-${String(n).padStart(2,'0')}`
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
function packet(count:number){
 const stages=Array.from({length:count},(_,i)=>descriptor(i+1,i?`2026-01-${String(i).padStart(2,'0')}`:undefined))
 // BK4 evidence accepts one reviewed card per stage. Keep it small and explicit.
 return {provenance:P,combinedAccounting:true,firstSource:source,initialResources:resources.map(x=>structuredClone(x)),stages}
}
const run=(p:any)=>reviewCombinedMultistagePhysicalTour({packet:p,expectedPacketSha256:carryoverDigest(p)})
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
 assert.throws(()=>run(belowEngineFloor),/combined physical engine minimum/,
  'a sub-floor roster must fail closed instead of entering a smaller-field unsupported engine')
}

const three=packet(3),t0=performance.now(),threeOut=run(three),threeMs=performance.now()-t0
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

 const solo=makeBK6Packet(1)
 solo.stages[0].combinedPhysical={mode:'043BK3_combined_crosswind_echelon_v1',evidence:structuredClone(solo.stages[1].combinedPhysical.evidence)}
 solo.stages[0].combinedPhysical.evidence.stage=solo.stages[0].input
 assert.throws(()=>buildFrozenReadinessReview({source:solo.firstSource,expectedSourceSha256:carryoverDigest(solo.firstSource),minimumRosterSize:1}),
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
