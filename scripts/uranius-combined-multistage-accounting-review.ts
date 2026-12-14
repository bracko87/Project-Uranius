// 043BK.5: explicitly opted-in offline composition of the audited BK1–BK4
// physical runners with the existing sporting, fatigue, recovery and resource
// rules. This adapter has no official, persistence or hosted-write authority.
import {carryoverDigest} from './uranius-multistage-carryover-review.mjs'
import {bindLegacyReadiness,bindTourStageReadiness,bindBK6TourStageReadiness} from './uranius-frozen-readiness-review.mjs'
import {reviewOfficialRaceNight} from './uranius-original-fatigue-review.mjs'
import {originalPostStageFatigueReview,originalPhase9ResourceReview} from './uranius-original-engine-effects-review.mjs'
import {resolveResourceEnergyReview} from './uranius-resource-energy-review'
import {resolveResourceMechanicalReview} from './uranius-resource-mechanical-review.mjs'
import {resolveEquipmentPerformanceReview} from './uranius-equipment-performance-review'
import {COMBINED_SURFACE_POLICY,COMBINED_GROUP_PURSUIT_POLICY,COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_INCIDENT_EQUIPMENT_POLICY,COMBINED_FULL_SCALE_POLICY,
 runCombinedSurfacePhysicalStage,auditCombinedSurfaceReceipt,runCombinedGroupPursuitPhysicalStage,auditCombinedGroupPursuitReceipt,
 runCombinedCrosswindEchelonPhysicalStage,auditCombinedCrosswindEchelonReceipt,runCombinedIncidentEquipmentPhysicalStage,
 auditCombinedIncidentEquipmentReceipt,verifyCombinedIncidentEquipmentReplay,runCombinedFullScalePhysicalStage,auditCombinedFullScaleReceipt} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {isDeepStrictEqual} from 'node:util'
const P='synthetic_review_fixture'
function req(x:unknown,m:string):asserts x{if(!x)throw Error('043BK.5 '+m)}
const flags=()=>({official:false,hostedWriteAllowed:false,accountingAllowed:false,authoritativeSourceVerified:false,finalClassificationVerified:false})
const BK6_OPT_IN=Object.freeze({version:'043BK6_combined_multistage_v1',enabled:true})
const uuid=(x:any)=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)
const day=(x:string)=>{req(/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString().slice(0,10)===x,'invalid stage date');return Date.parse(x)/86400000}
const uniq=(a:any[],f:(x:any)=>string)=>Array.isArray(a)&&new Set(a.map(f)).size===a.length
const exactKeys=(x:any,keys:readonly string[])=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',')
const allowedKeys=(x:any,keys:readonly string[])=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k))
const round=(x:number)=>Math.round((x+Number.EPSILON)*1e6)/1e6
const resourceKey=(x:any)=>x.resourceType+':'+x.resourceId
function canonicalPhysical(mode:string,e:any){
 if(mode==='043BK1_combined_surface_terrain_weather_v1')return {...e,mode,policy:COMBINED_SURFACE_POLICY}
 if(mode==='043BK2_combined_group_pursuit_v1')return {...e,mode,policy:COMBINED_GROUP_PURSUIT_POLICY}
 if(mode==='043BK3_combined_crosswind_echelon_v1')return {...e,mode,policy:COMBINED_CROSSWIND_ECHELON_POLICY}
 if(mode==='043BK4_combined_incident_equipment_v1')return {...e,mode,policy:COMBINED_INCIDENT_EQUIPMENT_POLICY}
 throw Error('043BK.5 unknown combined physical mode')
}
function fullScaleEvidence(mode:string,e:any){
 req(mode==='043BK3_combined_crosswind_echelon_v1'||mode==='043BK4_combined_incident_equipment_v1',
  'BK6 opt-in supports only full-scale BK3 and BK4 physical modes')
 const canonical=canonicalPhysical(mode,e),{mode:_,policy:__,...base}=canonical
 return {...base,provenance:P,mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:mode==='043BK3_combined_crosswind_echelon_v1'?'bk3':'bk4',
  crosswindPolicy:{...base.crosswindPolicy,maximumActiveGroups:COMBINED_FULL_SCALE_POLICY.maximumActiveGroups},
  topologyPolicy:COMBINED_FULL_SCALE_POLICY,policy:COMBINED_CROSSWIND_ECHELON_POLICY}
}
function execute(e:any,bk6=false){
 if(bk6){const full=fullScaleEvidence(e.mode,e)
  req(full.provenance===P&&full.mode===COMBINED_FULL_SCALE_POLICY.id&&isDeepStrictEqual(full.topologyPolicy,COMBINED_FULL_SCALE_POLICY)&&
   (full.physicalMode==='bk3'||full.physicalMode==='bk4')&&(full.physicalMode!=='bk4'||!!full.equipment&&!!full.incident),
   `constructed BK6 physical evidence lost its frozen identity (${String(full.provenance)},${String(full.mode)},${String(full.physicalMode)},${isDeepStrictEqual(full.topologyPolicy,COMBINED_FULL_SCALE_POLICY)},equipment=${!!full.equipment},incident=${!!full.incident})`)
  // The enclosing BK6 tour audit invokes auditCombinedFullScaleReceipt once;
  // do not run a generation-time audit that would cause another full replay.
  return runCombinedFullScalePhysicalStage(full)}
 if(e.mode==='043BK1_combined_surface_terrain_weather_v1'){const r=runCombinedSurfacePhysicalStage(e);auditCombinedSurfaceReceipt(e,r);return r}
 if(e.mode==='043BK2_combined_group_pursuit_v1'){const r=runCombinedGroupPursuitPhysicalStage(e);auditCombinedGroupPursuitReceipt(e,r);return r}
 if(e.mode==='043BK3_combined_crosswind_echelon_v1'){const r=runCombinedCrosswindEchelonPhysicalStage(e);auditCombinedCrosswindEchelonReceipt(e,r);return r}
 const r=runCombinedIncidentEquipmentPhysicalStage(e);auditCombinedIncidentEquipmentReceipt(e,r);req(verifyCombinedIncidentEquipmentReplay(e,r),'BK4 independent replay failed');return r
}
function stageClass(receipt:any){
 const rows=receipt.classification
 req(Array.isArray(rows)&&rows.length>0&&uniq(rows,x=>x.riderId)&&rows.every((r:any,i:number)=>uuid(r.riderId)&&Number.isFinite(r.finishTimeSeconds)&&r.finishTimeSeconds>=0&&Number.isInteger(r.rank)&&r.rank===i+1),'invalid audited physical classification')
 return rows
}
function verifiedIncidentWitness(receipt:any,card:any){
 const matches=(receipt.incidentEvents??[]).filter((x:any)=>x.kind==='incident_onset'&&x.incidentId===card?.incidentId)
 req(matches.length===1,'sporting protection requires one actual incident onset')
 const onset=matches[0],tick=receipt.ticks.find((t:any)=>t.raceSecond===onset.raceSecond&&
  (t.incidentEvents??[]).some((x:any)=>carryoverDigest(x)===carryoverDigest(onset)))
 req(tick&&onset.riderId===card.riderId&&onset.raceSecond===card.onsetSecond&&
  Number.isFinite(onset.kilometre)&&onset.kilometre>=0&&onset.kilometre<=receipt.evidence.stage.distanceKm,
  'incident onset does not match the controlled card or race location')
 const priorTick=receipt.ticks.filter((t:any)=>Math.abs(t.raceSecond+t.elapsedSeconds-onset.raceSecond)<=1e-8).at(-1)
 const before=priorTick?.groups?.find((g:any)=>g.groupId===onset.sourceGroupId&&Math.abs(g.toSecond-onset.raceSecond)<=1e-8)
 const sourceNow=tick.groups.find((g:any)=>g.groupId===onset.sourceGroupId)
 const affected=tick.groups.find((g:any)=>g.groupId===onset.affectedGroupId)
 const helper=onset.helperRiderId?tick.groups.find((g:any)=>g.groupId===onset.helperGroupId):null
 req(before&&sourceNow&&affected&&before.riderIds.includes(card.riderId)&&
  (!card.helperRiderId||before.riderIds.includes(card.helperRiderId))&&
  before.toKm===onset.kilometre&&affected.riderIds.length===1&&affected.riderIds[0]===card.riderId&&
  (!card.helperRiderId||helper?.riderIds?.length===1&&helper.riderIds[0]===card.helperRiderId),
  'pre-incident source group membership cannot be reconstructed from adjacent physical ticks')
 const expectedSource=before.riderIds.filter((id:string)=>id!==card.riderId&&id!==card.helperRiderId).sort()
 req(JSON.stringify(sourceNow.riderIds.slice().sort())===JSON.stringify(expectedSource),
  'incident source-group split does not match the reconstructed pre-incident membership')
 return {incidentId:card.incidentId,riderId:card.riderId,kind:'technical_incident',km:onset.kilometre,
  sourceGroupRiderIds:before.riderIds.slice().sort(),affectedRiderIds:[card.riderId]}
}
function sportingProjection(receipt:any,policy:any,incident:any){
 req(policy?.provenance===P&&Number.isFinite(policy.groupGapSeconds)&&policy.groupGapSeconds>=.001&&policy.groupGapSeconds<=10&&Number.isFinite(policy.timeLimitPercent)&&policy.timeLimitPercent>=0&&policy.timeLimitPercent<=100&&Number.isFinite(policy.sprintZoneKm)&&policy.sprintZoneKm>=0&&policy.sprintZoneKm<=5&&typeof policy.flatFinish==='boolean','invalid frozen sporting policy')
 const physical=stageClass(receipt),winner=Math.floor(physical[0].finishTimeSeconds),limit=Math.floor(winner*(1+policy.timeLimitPercent/100)+1e-9)
 let last=physical[0].finishTimeSeconds,groupTime=winner,rank=0
 const groups=new Map<string,number>()
 for(const r of physical){if(round(r.finishTimeSeconds-last)>=policy.groupGapSeconds)groupTime=Math.floor(r.finishTimeSeconds);groups.set(r.riderId,groupTime);last=r.finishTimeSeconds}
 const actualIncident=incident?verifiedIncidentWitness(receipt,incident):null
 const out=physical.map((r:any)=>{
  let time=groups.get(r.riderId)!,protectionIncidentId:string|null=null
  if(actualIncident&&r.riderId===incident.riderId&&policy.flatFinish&&policy.sprintZoneKm>0){
   const distance=receipt.evidence.stage.distanceKm
   if(distance-actualIncident.km<=policy.sprintZoneKm+1e-9&&actualIncident.kind!=='exhaustion'){
    const refs=actualIncident.sourceGroupRiderIds.filter((id:string)=>!actualIncident.affectedRiderIds.includes(id)&&groups.has(id))
    if(refs.length){const protectedTime=Math.min(...refs.map((id:string)=>groups.get(id)!));if(protectedTime<time){time=protectedTime;protectionIncidentId=incident.incidentId}}
   }
  }
  const otl=time>limit
  return {riderId:r.riderId,teamId:receipt.evidence.stage.riders.find((x:any)=>x.riderId===r.riderId)?.teamId,status:otl?'otl':'finished',physicalRank:r.rank,physicalElapsedSeconds:r.finishTimeSeconds,sportingRank:otl?null:++rank,sportingElapsedSeconds:otl?null:time,sportingGapSeconds:otl?null:time-winner,groupedElapsedSeconds:groups.get(r.riderId),adjustedTimeBeforeLimit:time,protectionIncidentId,energy:r.energy}
 })
 return {rows:out,winnerSportingSeconds:winner,timeLimitSeconds:limit,physicalClassificationSha256:carryoverDigest(physical),physicalStateUnchanged:true,...flags()}
}
export function reviewCombinedSportingProjection({receipt,policy,incident}:{receipt:any;policy:any;incident:any}){
 return sportingProjection(receipt,policy,incident)
}
/** Independent result-side reconstruction for offline callers. It deliberately
 * recalculates from the audited physical receipt and frozen sporting policy. */
export function auditCombinedSportingProjection({receipt,policy,incident}:{receipt:any;policy:any;incident:any}){
 return auditSportingProjection(receipt,policy,incident)
}
function auditSportingProjection(receipt:any,policy:any,card:any){
 const physical=stageClass(receipt),winner=Math.floor(physical[0].finishTimeSeconds)
 req(policy?.provenance===P&&Number.isFinite(policy.groupGapSeconds)&&Number.isFinite(policy.timeLimitPercent)&&
  Number.isFinite(policy.sprintZoneKm)&&typeof policy.flatFinish==='boolean','frozen sporting policy missing during independent audit')
 const limit=Math.floor(winner*(1+policy.timeLimitPercent/100)+1e-9),groupTimes=new Map<string,number>()
 let last=physical[0].finishTimeSeconds,group=winner
 for(const row of physical){if(round(row.finishTimeSeconds-last)>=policy.groupGapSeconds)group=Math.floor(row.finishTimeSeconds);groupTimes.set(row.riderId,group);last=row.finishTimeSeconds}
 let incident:any=null
 if(card){
  const onset=(receipt.incidentEvents??[]).filter((x:any)=>x.kind==='incident_onset'&&x.incidentId===card.incidentId)
  req(onset.length===1&&onset[0].riderId===card.riderId&&onset[0].raceSecond===card.onsetSecond&&
   Number.isFinite(onset[0].kilometre),'audit requires the actual controlled incident onset')
  const event=onset[0],eventTick=receipt.ticks.find((t:any)=>t.raceSecond===event.raceSecond&&
   (t.incidentEvents??[]).some((x:any)=>carryoverDigest(x)===carryoverDigest(event)))
  const priorTick=receipt.ticks.filter((t:any)=>Math.abs(t.raceSecond+t.elapsedSeconds-event.raceSecond)<=1e-8).at(-1)
  const prior=priorTick?.groups?.find((g:any)=>g.groupId===event.sourceGroupId&&g.toSecond===event.raceSecond)
  const source=eventTick?.groups?.find((g:any)=>g.groupId===event.sourceGroupId)
  const affected=eventTick?.groups?.find((g:any)=>g.groupId===event.affectedGroupId)
  const helper=event.helperRiderId?eventTick?.groups?.find((g:any)=>g.groupId===event.helperGroupId):null
  req(prior&&prior.toKm===event.kilometre&&prior.riderIds.includes(card.riderId)&&
   (!card.helperRiderId||prior.riderIds.includes(card.helperRiderId))&&affected?.riderIds?.length===1&&
   affected.riderIds[0]===card.riderId&&(!card.helperRiderId||helper?.riderIds?.length===1&&helper.riderIds[0]===card.helperRiderId)&&
   JSON.stringify(source?.riderIds?.slice().sort())===JSON.stringify(prior.riderIds.filter((id:string)=>id!==card.riderId&&id!==card.helperRiderId).sort()),
   'independent sporting audit could not reconstruct pre-incident source-group membership')
  incident={incidentId:card.incidentId,riderId:card.riderId,kind:'technical_incident',km:event.kilometre,
   sourceGroupRiderIds:prior.riderIds.slice().sort(),affectedRiderIds:[card.riderId]}
 }
 let rank=0
 return physical.map((r:any)=>{
  let time=groupTimes.get(r.riderId)!,protectionIncidentId:string|null=null
  if(incident&&r.riderId===card.riderId&&policy.flatFinish&&policy.sprintZoneKm>0&&
   receipt.evidence.stage.distanceKm-incident.km<=policy.sprintZoneKm+1e-9&&incident.kind!=='exhaustion'){
   const refs=incident.sourceGroupRiderIds.filter((id:string)=>!incident.affectedRiderIds.includes(id)&&groupTimes.has(id))
   if(refs.length){const protectedTime=Math.min(...refs.map((id:string)=>groupTimes.get(id)!));if(protectedTime<time){time=protectedTime;protectionIncidentId=card.incidentId}}
  }
  const otl=time>limit
  return {riderId:r.riderId,teamId:receipt.evidence.stage.riders.find((x:any)=>x.riderId===r.riderId)?.teamId,status:otl?'otl':'finished',
   physicalRank:r.rank,physicalElapsedSeconds:r.finishTimeSeconds,sportingRank:otl?null:++rank,sportingElapsedSeconds:otl?null:time,
   sportingGapSeconds:otl?null:time-winner,groupedElapsedSeconds:groupTimes.get(r.riderId),adjustedTimeBeforeLimit:time,protectionIncidentId,energy:r.energy}
 })
}
function fatigueMultiplier(receipt:any){
 const slices=receipt.ticks.flatMap((t:any)=>Array.isArray(t.groups)?t.groups.flatMap((g:any)=>g.slices??[]):t.movement?.slices??[])
 const values=slices.map((s:any)=>s.weather?.fatigueMultiplier).filter((x:any)=>typeof x==='number')
 // Clear combined stages have no non-neutral fatigue signal; for weather stages
 // use the accepted BH maximum-observed canonical slice policy.
 return {multiplier:values.length?Math.max(...values):1,observedSliceCount:values.length,policy:'max_observed_canonical_slice_fatigue_gain_multiplier_v1'}
}
function resourceState(r:any){req(r&&['equipment','asset','supply'].includes(r.resourceType)&&typeof r.resourceId==='string'&&uuid(r.teamId),'invalid resource identity');return structuredClone(r)}
export function reviewCombinedAccountingTour({packet,expectedPacketSha256,stageSink}:{packet:any;expectedPacketSha256:string;stageSink?:(stageReport:any,index:number)=>string}):any{
 req(packet?.provenance===P&&packet.combinedAccounting===true&&carryoverDigest(packet)===expectedPacketSha256,'frozen explicit combined accounting opt-in required')
 const bk6=packet.bk6!==undefined
 req(stageSink===undefined||bk6&&typeof stageSink==='function','stage-by-stage receipt storage is admitted only by explicit BK6 opt-in')
 req(Object.keys(packet).sort().join(',')===(bk6?'bk6,combinedAccounting,firstSource,initialResources,provenance,stages':'combinedAccounting,firstSource,initialResources,provenance,stages'),
  'unknown or mixed accounting package fields')
 if(bk6)req(carryoverDigest(packet.bk6)===carryoverDigest(BK6_OPT_IN),'explicit versioned BK6 full-scale tour opt-in required')
 const stages=packet.stages,first=packet.firstSource
 req(Array.isArray(stages)&&stages.length>=3&&stages.length<=21&&first?.stageNumber===1&&first.stageId===stages[0].input.stageId&&first.runId===stages[0].runId,'ordered 3–21 combined stages required')
 const raceId=stages[0].input.raceId
 req(uniq(stages,s=>s.input.stageId)&&uniq(stages,s=>s.runId)&&uniq(stages,s=>s.input.seed)&&stages.every((s:any,i:number)=>uuid(s.runId)&&uuid(s.input.stageId)&&s.input.raceId===raceId&&s.weatherCancelled===false&&s.input.stageFormat==='road_race'&&s.input.orders.length===0&&(!i||day(s.date)-day(stages[i-1].date)>=1&&day(s.date)-day(stages[i-1].date)<=7)),'combined stage schedule, IDs or run order mismatch')
 req(Array.isArray(packet.initialResources)&&uniq(packet.initialResources,resourceKey),'complete unique initial resource ledger required')
 let resources=packet.initialResources.map(resourceState),prior:any=null,gc:any[]=[],reports:any[]=[]
 const schedule=stages.map((s:any,i:number)=>({stageId:s.input.stageId,stageNumber:i+1,runId:s.runId,date:s.date,weatherCancelled:false})),scheduleSha256=carryoverDigest(schedule)
 for(const [index,s] of stages.entries()){
  const allowedStageKeys=['combinedPhysical','context','date','difficultyCategory','equipmentPerformanceRows','equipmentTerrainProfile','input','mechanicalBinding','energyBinding','modifierRows','policy','recovery','resourceRequests','runId','weatherCancelled']
  req(Object.keys(s).every((k:string)=>allowedStageKeys.includes(k))&&['combinedPhysical','context','date','difficultyCategory','input','modifierRows','policy','recovery','resourceRequests','runId','weatherCancelled'].every((k:string)=>Object.hasOwn(s,k)),'exact combined stage descriptor required')
  const {input,runId,date,difficultyCategory}=s,mode=s.combinedPhysical?.mode
  req(Array.isArray(input?.riders)&&input.riders.length>=(bk6?1:24)&&input.riders.length<=200,'stage roster outside combined physical engine minimum/maximum')
  req(['043BK1_combined_surface_terrain_weather_v1','043BK2_combined_group_pursuit_v1','043BK3_combined_crosswind_echelon_v1','043BK4_combined_incident_equipment_v1'].includes(mode),'recognized exclusive BK1–BK4 stage mode required')
  if(bk6)req(mode==='043BK3_combined_crosswind_echelon_v1'||mode==='043BK4_combined_incident_equipment_v1',
   'BK6 tour physical mode must be BK3 or BK4')
  let source:any=first
  const nights:any[]=[]
  if(index){
   const gap=day(date)-day(prior.date)
   req(Array.isArray(s.recovery)&&uniq(s.recovery,(x:any)=>x.riderId+'|'+x.date)&&s.recovery.length===gap*prior.riders.length,'complete daily recovery schedule required')
   const riderRows=first.riderRows.map((r:any)=>{
    const old=prior.riders.find((x:any)=>x.riderId===r.rider_id);req(old,'prior rider omitted')
    let fatigue=old.persistedFatigue
    for(let d=1;d<=gap;d++){
     const recDate=new Date(Date.parse(prior.date)+d*86400000).toISOString().slice(0,10),cfg=s.recovery.find((x:any)=>x.riderId===r.rider_id&&x.date===recDate)
     req(cfg,'missing dated recovery input')
     const rec={...cfg,provenance:P,raceId,previousStageId:prior.stageId,stageId:input.stageId,date:recDate,previousStageFatigueApplied:true,dailyRecoveryReceiptVerified:true,fatigueAfterStage:fatigue,recovery:r.recovery,morale:r.morale}
     nights.push(rec);fatigue=reviewOfficialRaceNight(rec).fatigue
    }
    return {...r,race_id:raceId,stage_id:input.stageId,fatigue_before_stage:fatigue,fatigue,start_stamina:null,availability_status:old.availabilityStatus}
   })
   source={...first,stageId:input.stageId,runId,date,stageNumber:index+1,difficultyCategory,prior,expectedPriorSha256:carryoverDigest(prior),recoveryReceipts:nights,riderRows,
    participants:first.participants.map((p:any)=>({...p,stage_id:input.stageId,selection_blocked:prior.riders.find((r:any)=>r.riderId===p.rider_id).selectionBlocked})),modifierRows:s.modifierRows}
  }else req(Array.isArray(s.recovery)&&s.recovery.length===0&&carryoverDigest(s.modifierRows)===carryoverDigest(first.modifierRows),'unexpected first-stage recovery or preparation')
  const bound=bk6?bindBK6TourStageReadiness({source,expectedSourceSha256:carryoverDigest(source),input}):
   (index?bindTourStageReadiness:bindLegacyReadiness)({source,expectedSourceSha256:carryoverDigest(source),input})
  const ready=bound.receipt,starters=ready.rows.filter((r:any)=>r.startStatus==='starter')
  req(starters.length>=(bk6?1:24),bk6?'BK6 stage has zero eligible starters':'eligible starters below combined physical engine minimum of 24')
  const reqs=s.resourceRequests
  req(Array.isArray(reqs)&&uniq(reqs,resourceKey)&&reqs.length===resources.length&&resources.every((r:any)=>reqs.some((q:any)=>resourceKey(q)===resourceKey(r))),'complete resource request ledger required')
  const byCurrent=resources.map((r:any)=>({...r}))
  const activeTeams=new Set(starters.map((r:any)=>r.teamId))
  const energyEvidence=s.energyBinding?{provenance:P,stageId:input.stageId,resources:byCurrent,requests:reqs,
   supplies:bk6?s.energyBinding.supplies.filter((x:any)=>activeTeams.has(x.teamId)):s.energyBinding.supplies,mode:s.energyBinding.mode}:null
  const supplyReview=energyEvidence?resolveResourceEnergyReview({evidence:energyEvidence,expectedEvidenceSha256:carryoverDigest(energyEvidence),ready}):null
  const supply=supplyReview?Object.fromEntries(supplyReview.rows.map((r:any)=>[r.riderId,r.roadEnergyMultiplier])):Object.fromEntries(bound.input.riders.map((r:any)=>[r.riderId,1]))
  const mechanicalEvidence=s.mechanicalBinding?{provenance:P,stageId:input.stageId,date,resources:byCurrent,requests:reqs,setups:s.mechanicalBinding.setups,supports:s.mechanicalBinding.supports}:null
  const mechanical=mechanicalEvidence?resolveResourceMechanicalReview({evidence:mechanicalEvidence,expectedEvidenceSha256:carryoverDigest(mechanicalEvidence),ready}):null
  const performanceEvidence=s.equipmentPerformanceRows?{provenance:P,stageId:input.stageId,terrainProfile:s.equipmentTerrainProfile,rows:s.equipmentPerformanceRows}:null
  const performance=performanceEvidence?resolveEquipmentPerformanceReview({evidence:performanceEvidence,expectedEvidenceSha256:carryoverDigest(performanceEvidence),ready,input:bound.input,mechanical}):null
  req(mode!=='043BK4_combined_incident_equipment_v1'||mechanical&&performance,'BK4 requires audited component assignment and frozen performance setup')
  let frozen:any=canonicalPhysical(mode,s.combinedPhysical.evidence)
  req(frozen.provenance===P&&frozen.stage.raceId===raceId&&frozen.stage.stageId===input.stageId&&frozen.stage.distanceKm===input.distanceKm&&
   carryoverDigest(frozen.stage.teams)===carryoverDigest(input.teams)&&carryoverDigest(frozen.stage.riders)===carryoverDigest(input.riders),
   'combined physical evidence differs from the frozen tour roster and stage')
  frozen.stage=bound.input
  const active=new Set(bound.input.riders.map((r:any)=>r.riderId))
  frozen.supply=Object.fromEntries(Object.entries(supply).filter(([riderId])=>active.has(riderId)))
  if(Array.isArray(frozen.descendingCapabilities)){
   frozen.descendingCapabilities=frozen.descendingCapabilities.filter((x:any)=>active.has(x.riderId))
  }
  if(mode==='043BK4_combined_incident_equipment_v1'){
   req(mechanical!==null&&performance!==null,'BK4 frozen equipment adapters did not produce validated rows')
   const mechanicalRows=mechanical!.rows,performanceRows=performance!.rows
   frozen.equipment={provenance:P,terrainProfile:performanceEvidence?.terrainProfile??'flat',rows:bound.input.riders.map((r:any)=>{
    const m=mechanicalRows.find((x:any)=>x.riderId===r.riderId),p=performanceRows.find((x:any)=>x.riderId===r.riderId)
    return {riderId:r.riderId,teamId:r.teamId,equipmentStagePerformancePct:p.equipmentStagePerformancePct,
     components:m.components.map((c:any)=>({category:c.category,resourceId:c.resourceId,conditionPercent:c.condition}))}
   })}
  }
  const receipt=execute(frozen,bk6),physical=stageClass(receipt)
  req(physical.length===starters.length&&physical.every((r:any)=>starters.some((x:any)=>x.riderId===r.riderId)),'physical result does not cover exactly the eligible starters')
  const sporting=sportingProjection(receipt,s.policy,mode==='043BK4_combined_incident_equipment_v1'?frozen.incident:null)
  const rows=[...sporting.rows,...ready.rows.filter((r:any)=>r.startStatus!=='starter').map((r:any)=>({riderId:r.riderId,teamId:r.teamId,status:'dns',physicalRank:null,physicalElapsedSeconds:null,sportingRank:null,sportingElapsedSeconds:null,sportingGapSeconds:null,protectionIncidentId:null,energy:null}))]
  const weather=fatigueMultiplier(receipt)
  const riders=ready.rows.map((r:any)=>{
   const row=rows.find((x:any)=>x.riderId===r.riderId),terminal=receipt.terminalEnergy?.[r.riderId]??0,started=r.startStatus==='starter'
   const incidentEvents=(receipt as any).incidentEvents??[]
   const repaired=started&&mode==='043BK4_combined_incident_equipment_v1'&&incidentEvents.some((e:any)=>e.kind==='incident_onset'&&e.riderId===r.riderId)
   const incidentEvidence=repaired?[{incidentId:frozen.incident.incidentId,incidentType:'technical_incident'}]:[]
   const allocated=supplyReview?.allocations.some((a:any)=>a.teamId===r.teamId&&a.available)??false
   const supplyRow=supplyReview?.rows.find((x:any)=>x.riderId===r.riderId)
   const workload={provenance:P,completeWorkloadEvidence:true,riderId:r.riderId,teamId:r.teamId,status:row.status,eligibleToStart:started,effectiveFatigueBeforeStage:r.condition.fatigueBeforeStage,
    startEnergy:started?r.condition.startingEnergy:0,rawFinishEnergy:started?terminal:0,incidentEnergyLoss:0,additionalPointEnergyCost:0,distanceKm:input.distanceKm,difficultyCategory,
    postStageFatigueMultiplier:Math.max(.75,Math.min(1.35,(supplyRow?.postStageFatigueMultiplier??1)*weather.multiplier)),
    postStageRecoveryBonusPoints:allocated?supplyRow?.postStageRecoveryBonusPoints??0:r.preparation.modifiers?.postStageRecoveryBonusPoints??0,
    recoverySkill:r.recoverySkill,morale:r.condition.morale,preparationIncidentRiskMultiplier:r.preparation.modifiers?.incidentRiskMultiplier??1,incidents:incidentEvidence,breakawaySegments:[]}
   const effect=originalPostStageFatigueReview(workload)
   req(!started||Math.abs(effect.finishEnergy-terminal)<1e-6,'post-stage reserve differs from audited terminal energy')
   return {riderId:r.riderId,teamId:r.teamId,status:row.status,persistedFatigue:started?Math.round(effect.fatigueAfterStage):r.condition.fatigueBeforeStage,
    availabilityStatus:r.condition.availabilityStatus,selectionBlocked:r.priorStatus==='finished'?false:r.startStatus!=='starter',withdrawal:row.status==='otl'?{stageId:input.stageId,status:'otl'}:null,injuries:[],workload,effect,
    energyAudit:{startEnergy:workload.startEnergy,terminalEnergy:workload.rawFinishEnergy,alreadyAppliedIncidentEnergyLoss:repaired?frozen.incident.energyLossPoints:0,additionalIncidentDeduction:0}}
  })
  const resourceRows=resources.map((before:any)=>{
   const q=reqs.find((x:any)=>resourceKey(x)===resourceKey(before)),allocation=supplyReview?.allocations.find((a:any)=>a.resourceId===before.resourceId&&a.teamId===before.teamId)
   let quantity=q.selectedQuantity,uses=q.selectedStageUses
   if(before.resourceType==='supply'&&supplyReview){quantity=allocation?.usableQuantity??(allocation?.available?allocation.requestedQuantity:0);uses=0}
   if(before.resourceType==='equipment'){
    const assignment=mechanical?.rows.flatMap((x:any)=>x.components.map((c:any)=>({riderId:x.riderId,...c}))).find((x:any)=>x.resourceId===before.resourceId)
    const sport=assignment?rows.find((x:any)=>x.riderId===assignment.riderId):null
    const distance=sport?.physicalElapsedSeconds!==null&&sport?.physicalElapsedSeconds!==undefined?input.distanceKm:0
    const effect=distance?originalPhase9ResourceReview({provenance:P,completeResourceEvidence:true,distanceKm:distance,resources:[{resourceType:'equipment',resourceId:before.resourceId,teamId:before.teamId,condition:before.condition,selectedQuantity:0,selectedStageUses:0,conditionLossPerRaceDay:q.conditionLossPerRaceDay}]}).rows[0]:null
    return {before,after:{...before,condition:effect?.conditionAfter??before.condition},effect}
   }
   const engine={resourceType:before.resourceType,resourceId:before.resourceId,teamId:before.teamId,selectedQuantity:quantity,selectedStageUses:uses,conditionLossPerRaceDay:q.conditionLossPerRaceDay,...(before.quantity===null?{}:{quantity:before.quantity}),...(before.stageUsesRemaining===null?{}:{stageUsesRemaining:before.stageUsesRemaining}),...(before.maxStageUses===null?{}:{maxStageUses:before.maxStageUses}),...(before.condition===null?{}:{condition:before.condition})}
   const effect=originalPhase9ResourceReview({provenance:P,completeResourceEvidence:true,distanceKm:input.distanceKm,resources:[engine]}).rows[0]
   return {before,after:{...before,quantity:effect.quantityAfter??before.quantity,stageUsesRemaining:effect.stageUsesAfter??before.stageUsesRemaining,condition:effect.conditionAfter??before.condition,lastUsedDate:(effect.stageUsesUsed??0)>0?date:before.lastUsedDate},effect}
  })
  resources=resourceRows.map((x:any)=>x.after)
  const oldGc=new Map(gc.map((x:any)=>[x.riderId,x]))
  gc=rows.filter((x:any)=>x.status==='finished'&&(!index||oldGc.has(x.riderId))).map((x:any)=>{const old:any=oldGc.get(x.riderId);return {riderId:x.riderId,teamId:x.teamId,totalTimeSeconds:(old?.totalTimeSeconds??0)+x.sportingElapsedSeconds,rankSum:(old?.rankSum??0)+x.sportingRank}})
   .sort((a:any,b:any)=>a.totalTimeSeconds-b.totalTimeSeconds||a.rankSum-b.rankSum||a.riderId.localeCompare(b.riderId)).map((x:any,i:number,all:any[])=>({...x,rank:i+1,gapSeconds:x.totalTimeSeconds-all[0].totalTimeSeconds}))
  req(gc.length>0,'no cumulative finishers')
  const receiptRow={version:bk6?'043BK6_full_scale_tour_stage_v1':'043BK5_combined_tour_stage_v1',provenance:P,raceId,stageId:input.stageId,stageNumber:index+1,runId,date,scheduleSha256,priorSha256:prior?.combinedReceiptSha256??null,runHistory:[...(prior?.runHistory??[]),runId],riders,resources:resourceRows,gc,
   mode,physicalEvidenceSha256:carryoverDigest(bk6?receipt.evidence:frozen),physicalReceiptSha256:carryoverDigest(receipt),physicalClassificationSha256:carryoverDigest(physical),fatiguePolicy:weather,workloadSha256:carryoverDigest(riders.map((x:any)=>x.workload)),...flags()}
  const stageReport={stageId:input.stageId,stageNumber:index+1,ready,readinessSha256:bound.readinessSha256,recoveryReceipts:nights,physicalReceipt:receipt,physicalClassification:physical,sportingRows:rows,resources:resourceRows,gc,fatiguePolicy:weather,receipt:receiptRow,receiptSha256:carryoverDigest(receiptRow)}
  if(stageSink){
   const storageKey=stageSink(stageReport,index)
   req(typeof storageKey==='string'&&storageKey.length>0&&storageKey.length<=512,'stage store must return a bounded stable storage key')
   reports.push({stageId:stageReport.stageId,stageNumber:stageReport.stageNumber,receiptSha256:stageReport.receiptSha256,stageReportSha256:carryoverDigest(stageReport),storageKey})
  }else reports.push(stageReport)
  prior={version:'043AH_tour_stage_receipt_v1',provenance:P,official:false,hostedWriteAllowed:false,accountingAllowed:false,raceId,stageId:input.stageId,stageNumber:index+1,date,runHistory:receiptRow.runHistory,combinedReceiptSha256:carryoverDigest(receiptRow),riders:riders.map((x:any)=>({riderId:x.riderId,teamId:x.teamId,status:x.status,persistedFatigue:x.persistedFatigue,availabilityStatus:x.availabilityStatus,selectionBlocked:x.selectionBlocked,withdrawal:x.withdrawal,injuries:x.injuries})),resources,gc}
 }
 return {version:bk6?'043BK6_full_scale_combined_multistage_v1':'043BK5_combined_multistage_accounting_v1',schedule,scheduleSha256,stages:reports,gc,gcSha256:carryoverDigest(gc),finalReceiptSha256:carryoverDigest(prior),...flags()}
 }

/** Independent ledger pass: audits each native physical receipt first, then
 * reconciles post-stage fatigue, reserves, resource continuity and GC before
 * the final deterministic tour replay comparison. */
function auditCombinedAccountingTourInternal({packet,expectedPacketSha256,receipt:tour}:{packet:any;expectedPacketSha256:string;receipt:any},stageReader?:(index:number,reference:any)=>any){
 req(packet?.provenance===P&&packet.combinedAccounting===true&&carryoverDigest(packet)===expectedPacketSha256,'combined tour packet hash mismatch')
 const bk6=packet.bk6!==undefined
 req(Object.keys(packet).sort().join(',')===(bk6?'bk6,combinedAccounting,firstSource,initialResources,provenance,stages':'combinedAccounting,firstSource,initialResources,provenance,stages')&&
  (bk6?carryoverDigest(packet.bk6)===carryoverDigest(BK6_OPT_IN):packet.bk6===undefined),
  'unknown or malformed accounting packet fields')
 req(Array.isArray(packet.stages)&&packet.stages.length>=3&&packet.stages.length<=21&&Array.isArray(packet.initialResources)&&
  uniq(packet.initialResources,resourceKey)&&packet.firstSource?.stageNumber===1&&packet.firstSource.provenance===P&&
  packet.firstSource.completeSyntheticEvidence===true&&packet.firstSource.raceId===packet.stages[0]?.input?.raceId&&
  packet.firstSource.stageId===packet.stages[0]?.input?.stageId&&packet.firstSource.runId===packet.stages[0]?.runId&&
  packet.firstSource.date===packet.stages[0]?.date&&packet.firstSource.difficultyCategory===packet.stages[0]?.difficultyCategory&&
  day(packet.firstSource.date),'frozen 3-21 stage packet and first-stage source contract is invalid')
 const auditRaceId=packet.firstSource.raceId,seenStageIds=new Set<string>(),seenRunIds=new Set<string>(),seenSeeds=new Set<any>()
 const stageDescriptorKeys=['combinedPhysical','context','date','difficultyCategory','equipmentPerformanceRows','equipmentTerrainProfile','input','mechanicalBinding','energyBinding','modifierRows','policy','recovery','resourceRequests','runId','weatherCancelled']
 const requiredStageDescriptorKeys=['combinedPhysical','context','date','difficultyCategory','input','modifierRows','policy','recovery','resourceRequests','runId','weatherCancelled']
 const rosterIdentity=(input:any)=>carryoverDigest({
  riders:input.riders.map((r:any)=>({riderId:r.riderId,teamId:r.teamId,riderName:r.riderName??null,teamName:r.teamName??null,role:r.role??null,attributes:r.attributes})).sort((a:any,b:any)=>a.riderId.localeCompare(b.riderId)),
  teams:input.teams.map((t:any)=>({teamId:t.teamId,teamName:t.teamName,captainRiderId:t.captainRiderId,riderIds:[...t.riderIds].sort()})).sort((a:any,b:any)=>a.teamId.localeCompare(b.teamId))
 })
 let originalRosterDigest:string|null=null,previousPacketDate:string|null=null
 for(const [index,descriptor] of packet.stages.entries()){
  const input=descriptor?.input
  req(allowedKeys(descriptor,stageDescriptorKeys)&&requiredStageDescriptorKeys.every((k:string)=>Object.hasOwn(descriptor,k)),
   'frozen stage descriptor schema is invalid')
  req(Array.isArray(input?.riders)&&Array.isArray(input?.teams)&&input.riders.length>=(bk6?1:24)&&input.riders.length<=200&&
   uniq(input.riders,(r:any)=>r.riderId)&&uniq(input.teams,(t:any)=>t.teamId)&&uuid(input.stageId)&&uuid(descriptor.runId)&&
   typeof input.seed==='string'&&input.seed.length>0&&input.raceId===auditRaceId&&input.stageFormat==='road_race'&&Array.isArray(input.orders)&&input.orders.length===0&&
   descriptor.weatherCancelled===false&&day(descriptor.date)&&input.settings?.tickSeconds>0&&
   !seenStageIds.has(input.stageId)&&!seenRunIds.has(descriptor.runId)&&!seenSeeds.has(input.seed)&&
   (!previousPacketDate||(day(descriptor.date)-day(previousPacketDate)>=1&&day(descriptor.date)-day(previousPacketDate)<=7)),
   'frozen stage identities, exclusive modes, or schedule order are invalid')
  const mode=descriptor.combinedPhysical?.mode
  req(['043BK1_combined_surface_terrain_weather_v1','043BK2_combined_group_pursuit_v1','043BK3_combined_crosswind_echelon_v1','043BK4_combined_incident_equipment_v1'].includes(mode)&&
   (!bk6||mode==='043BK3_combined_crosswind_echelon_v1'||mode==='043BK4_combined_incident_equipment_v1'),
   'frozen stage mode is outside the admitted BK6/BK5 matrix')
  const identity=rosterIdentity(input)
  req(originalRosterDigest===null||identity===originalRosterDigest,`original full tour roster or rider/team identity changed between stages (stage ${index+1})`)
  originalRosterDigest??=identity;seenStageIds.add(input.stageId);seenRunIds.add(descriptor.runId);seenSeeds.add(input.seed);previousPacketDate=descriptor.date
 }
 const tourKeys=['accountingAllowed','authoritativeSourceVerified','finalClassificationVerified','finalReceiptSha256','gc','gcSha256','hostedWriteAllowed','official','schedule','scheduleSha256','stages','version']
 req(exactKeys(tour,tourKeys)&&tour.version===(bk6?'043BK6_full_scale_combined_multistage_v1':'043BK5_combined_multistage_accounting_v1')&&
  tour.official===false&&tour.hostedWriteAllowed===false&&tour.accountingAllowed===false&&tour.authoritativeSourceVerified===false&&
  tour.finalClassificationVerified===false&&Array.isArray(tour.stages)&&tour.stages.length===packet.stages.length,
  'tour receipt schema, authority flags, version, or complete stage ledger mismatch')
 req(stageReader===undefined||bk6,'stage-store audit loading is BK6-only')
 const expectedSchedule=packet.stages.map((s:any,i:number)=>({stageId:s.input.stageId,stageNumber:i+1,runId:s.runId,date:s.date,weatherCancelled:false}))
 const expectedScheduleSha256=carryoverDigest(expectedSchedule)
 req(carryoverDigest(tour.schedule)===expectedScheduleSha256&&tour.scheduleSha256===expectedScheduleSha256,'frozen stage schedule differs from the tour header')
 let previous:any=null,previousGc:any[]=[],previousResources=packet.initialResources.map(resourceState),previousDate:string|null=null,previousStageId:string|null=null
  for(const [i,reference] of tour.stages.entries()){
   if(stageReader)req(exactKeys(reference,['receiptSha256','stageId','stageNumber','stageReportSha256','storageKey'])&&
    reference.stageId===packet.stages[i].input.stageId&&reference.stageNumber===i+1&&typeof reference.storageKey==='string'&&
    typeof reference.receiptSha256==='string'&&typeof reference.stageReportSha256==='string',
    'invalid or reordered BK6 stage-store reference')
   let s=stageReader?stageReader(i,reference):reference
   if(stageReader)req(exactKeys(s,['fatiguePolicy','gc','physicalClassification','physicalReceipt','readinessSha256','ready','receipt','receiptSha256','recoveryReceipts','resources','sportingRows','stageId','stageNumber'])&&
    s.stageId===reference.stageId&&s.stageNumber===reference.stageNumber&&s.receiptSha256===reference.receiptSha256&&
    carryoverDigest(s)===reference.stageReportSha256,'stored stage report hash, order or identity mismatch')
  const descriptor=packet.stages[i],stage=s.receipt,physical=s.physicalReceipt,mode=stage.mode,input=descriptor.input
  const stageReportKeys=['fatiguePolicy','gc','physicalClassification','physicalReceipt','readinessSha256','ready','receipt','receiptSha256','recoveryReceipts','resources','sportingRows','stageId','stageNumber']
  const stageReceiptKeys=['accountingAllowed','authoritativeSourceVerified','date','fatiguePolicy','finalClassificationVerified','gc','hostedWriteAllowed','mode','official',
   'physicalClassificationSha256','physicalEvidenceSha256','physicalReceiptSha256','priorSha256','provenance','raceId','riders','resources','runHistory','runId',
   'scheduleSha256','stageId','stageNumber','version','workloadSha256']
  req(exactKeys(s,stageReportKeys)&&exactKeys(stage,stageReceiptKeys)&&s.stageId===input.stageId&&s.stageNumber===i+1,
   'stage report or receipt contains missing/unknown fields or incorrect stage identity')
  if(bk6)req(mode==='043BK3_combined_crosswind_echelon_v1'||mode==='043BK4_combined_incident_equipment_v1',
   'BK6 audit found a stage outside its admitted BK3/BK4 runner matrix')
  req(stage.provenance===P&&stage.raceId===auditRaceId&&stage.stageNumber===i+1&&stage.stageId===input.stageId&&stage.runId===descriptor.runId&&
   stage.date===descriptor.date&&stage.scheduleSha256===expectedScheduleSha256&&stage.official===false&&stage.hostedWriteAllowed===false&&
   stage.accountingAllowed===false&&stage.authoritativeSourceVerified===false&&stage.finalClassificationVerified===false&&
   stage.priorSha256===(previous?carryoverDigest(previous):null)&&
    carryoverDigest(stage.runHistory)===carryoverDigest([...(previous?.runHistory??[]),descriptor.runId]),
   'stage provenance, race identity, schedule hash, authority flags, or chained prior receipt mismatch')
  req(stage.version===(bk6?'043BK6_full_scale_tour_stage_v1':'043BK5_combined_tour_stage_v1')&&carryoverDigest(stage)===s.receiptSha256&&stage.physicalReceiptSha256===carryoverDigest(physical)&&stage.physicalClassificationSha256===carryoverDigest(physical.classification),'stage or physical receipt checksum mismatch')
  const e=physical.evidence
  if(bk6){
   req(mode==='043BK3_combined_crosswind_echelon_v1'||mode==='043BK4_combined_incident_equipment_v1','BK6 audit found a non-BK3/BK4 physical mode')
   req(auditCombinedFullScaleReceipt(e,physical),'independent mandatory BK6 physical audit and replay failed')
  }else if(mode==='043BK1_combined_surface_terrain_weather_v1')req(auditCombinedSurfaceReceipt(e,physical),'independent BK1 receipt audit failed')
  else if(mode==='043BK2_combined_group_pursuit_v1')req(auditCombinedGroupPursuitReceipt(e,physical),'independent BK2 receipt audit failed')
  else if(mode==='043BK3_combined_crosswind_echelon_v1')req(auditCombinedCrosswindEchelonReceipt(e,physical),'independent BK3 receipt audit failed')
  else if(mode==='043BK4_combined_incident_equipment_v1')req(auditCombinedIncidentEquipmentReceipt(e,physical)&&verifyCombinedIncidentEquipmentReplay(e,physical),'independent BK4 receipt audit or replay failed')
  else throw Error('043BK.5 unknown audited physical mode')
  if(!bk6&&mode!=='043BK4_combined_incident_equipment_v1')req(isDeepStrictEqual(physical,execute(e)),'audited physical receipt differs from deterministic mode replay')
  req(mode===descriptor.combinedPhysical?.mode&&physical.classification?.length>0&&carryoverDigest(s.physicalClassification)===carryoverDigest(physical.classification),
   'physical result identity or classification copy differs from its audited receipt')

  // Rebuild dated recovery and readiness from the frozen source plus the
  // independently accepted prior-stage ledger, then compare every ready row.
  let source:any,expectedNights:any[]=[]
  if(i===0){
   req(carryoverDigest(descriptor.modifierRows)===carryoverDigest(packet.firstSource.modifierRows)&&
    Array.isArray(descriptor.recovery)&&descriptor.recovery.length===0&&Array.isArray(s.recoveryReceipts)&&s.recoveryReceipts.length===0,
    'first stage preparation or recovery differs from the frozen source')
   source=packet.firstSource
  }else{
   const gap=day(descriptor.date)-day(previousDate!),priorRiders=previous.riders
   req(Array.isArray(descriptor.recovery)&&uniq(descriptor.recovery,(x:any)=>x.riderId+'|'+x.date)&&descriptor.recovery.length===gap*priorRiders.length,
    'frozen daily recovery inputs are incomplete or duplicated')
   const riderRows=packet.firstSource.riderRows.map((r:any)=>{
    const old=priorRiders.find((x:any)=>x.riderId===r.rider_id);req(old,'prior rider omitted from the audited carryover')
    let fatigue=old.persistedFatigue
    for(let d=1;d<=gap;d++){
     const recDate=new Date(Date.parse(previousDate!+'T00:00:00Z')+d*86400000).toISOString().slice(0,10)
     const cfg=descriptor.recovery.find((x:any)=>x.riderId===r.rider_id&&x.date===recDate);req(cfg,'missing dated recovery row')
     const rec={...cfg,provenance:P,raceId:packet.firstSource.raceId,previousStageId:previousStageId,stageId:input.stageId,date:recDate,
      previousStageFatigueApplied:true,dailyRecoveryReceiptVerified:true,fatigueAfterStage:fatigue,recovery:r.recovery,morale:r.morale}
     expectedNights.push(rec);fatigue=reviewOfficialRaceNight(rec).fatigue
    }
    return {...r,race_id:packet.firstSource.raceId,stage_id:input.stageId,fatigue_before_stage:fatigue,fatigue,start_stamina:null,availability_status:old.availabilityStatus}
   })
   const prior={version:'043AH_tour_stage_receipt_v1',provenance:P,official:false,hostedWriteAllowed:false,accountingAllowed:false,raceId:packet.firstSource.raceId,
    stageId:previousStageId,stageNumber:i,date:previousDate,runHistory:previous.runHistory,combinedReceiptSha256:carryoverDigest(previous),
    riders:previous.riders.map((r:any)=>({riderId:r.riderId,teamId:r.teamId,status:r.status,persistedFatigue:r.persistedFatigue,availabilityStatus:r.availabilityStatus,
     selectionBlocked:r.selectionBlocked,withdrawal:r.withdrawal,injuries:r.injuries})),resources:previousResources,gc:previousGc}
   source={...packet.firstSource,stageId:input.stageId,runId:descriptor.runId,date:descriptor.date,stageNumber:i+1,difficultyCategory:descriptor.difficultyCategory,
    prior,expectedPriorSha256:carryoverDigest(prior),recoveryReceipts:expectedNights,riderRows,
    participants:packet.firstSource.participants.map((p:any)=>({...p,stage_id:input.stageId,
     selection_blocked:priorRiders.find((r:any)=>r.riderId===p.rider_id).selectionBlocked})),modifierRows:descriptor.modifierRows}
   req(carryoverDigest(s.recoveryReceipts)===carryoverDigest(expectedNights),'recovery receipt differs from independently calculated dated fatigue recovery')
  }
  const bound=bk6?bindBK6TourStageReadiness({source,expectedSourceSha256:carryoverDigest(source),input}):
   (i?bindTourStageReadiness:bindLegacyReadiness)({source,expectedSourceSha256:carryoverDigest(source),input})
  req(s.readinessSha256===bound.readinessSha256&&carryoverDigest(s.ready)===carryoverDigest(bound.receipt),
   'readiness or next-stage starting stamina differs from reconstructed prior status and recovery')
  const ready=bound.receipt,starters=ready.rows.filter((r:any)=>r.startStatus==='starter'),starterIds=starters.map((r:any)=>r.riderId).sort()
  req(starters.length>=(bk6?1:24)&&physical.classification.length===starters.length&&
   carryoverDigest(physical.classification.map((r:any)=>r.riderId).sort())===carryoverDigest(starterIds),
   'physical starter set differs from independently audited readiness or permanently eliminated riders re-entered')
  const activeTeams=new Set(starters.map((r:any)=>r.teamId))

  // Independently recalculate the sporting projection from the physical
  // classification, accepted time-limit policy, and onset/source-group ticks.
  const incident=mode==='043BK4_combined_incident_equipment_v1'?physical.evidence.incident:null
  const projected=auditSportingProjection(physical,descriptor.policy,incident)
  const dnsRows=ready.rows.filter((r:any)=>r.startStatus!=='starter').map((r:any)=>({riderId:r.riderId,teamId:r.teamId,status:'dns',physicalRank:null,
   physicalElapsedSeconds:null,sportingRank:null,sportingElapsedSeconds:null,sportingGapSeconds:null,protectionIncidentId:null,energy:null}))
  const expectedSporting=[...projected,...dnsRows]
  req(carryoverDigest(s.sportingRows)===carryoverDigest(expectedSporting),'sporting result, incident protection, source-group membership, or time-limit status differs from independent calculation')
  const sportingById=new Map(expectedSporting.map((r:any)=>[r.riderId,r]))
  req(sportingById.size===ready.rows.length&&new Set(s.sportingRows.map((r:any)=>r.riderId)).size===s.sportingRows.length,
   'sporting classifications have missing or duplicate rider rows')

  // Validate inventory identity and ownership before recomputing any allocation.
  const teamIds=input.teams.map((t:any)=>t.teamId)
  req(previousResources.every((r:any)=>teamIds.includes(r.teamId)),'initial/carried resource is owned by a team outside this race')
  const requests=descriptor.resourceRequests
  req(Array.isArray(requests)&&uniq(requests,resourceKey)&&requests.length===previousResources.length&&
   previousResources.every((r:any)=>requests.some((q:any)=>resourceKey(q)===resourceKey(r)&&(!q.teamId||q.teamId===r.teamId))),
   'resource request identities or ownership differ from the carried inventory')
  const ledger=stage.resources
  req(Array.isArray(ledger)&&uniq(ledger,(x:any)=>resourceKey(x.before))&&carryoverDigest(ledger.map((x:any)=>x.before))===carryoverDigest(previousResources)&&
   carryoverDigest(s.resources)===carryoverDigest(ledger),'stage inventory opening state or resource ledger copy differs from audited prior stock')
  const energyEvidence=descriptor.energyBinding?{provenance:P,stageId:input.stageId,resources:previousResources,requests,
   supplies:bk6?descriptor.energyBinding.supplies.filter((x:any)=>activeTeams.has(x.teamId)):descriptor.energyBinding.supplies,
   mode:descriptor.energyBinding.mode}:null
  const supplyReview=energyEvidence?resolveResourceEnergyReview({evidence:energyEvidence,expectedEvidenceSha256:carryoverDigest(energyEvidence),ready}):null
  const mechanicalEvidence=descriptor.mechanicalBinding?{provenance:P,stageId:input.stageId,date:descriptor.date,resources:previousResources,requests,
   setups:descriptor.mechanicalBinding.setups,supports:descriptor.mechanicalBinding.supports}:null
  const mechanical=mechanicalEvidence?resolveResourceMechanicalReview({evidence:mechanicalEvidence,expectedEvidenceSha256:carryoverDigest(mechanicalEvidence),ready}):null
  const performanceEvidence=descriptor.equipmentPerformanceRows?{provenance:P,stageId:input.stageId,terrainProfile:descriptor.equipmentTerrainProfile,
   rows:descriptor.equipmentPerformanceRows}:null
  const performance=performanceEvidence?resolveEquipmentPerformanceReview({evidence:performanceEvidence,expectedEvidenceSha256:carryoverDigest(performanceEvidence),ready,input:bound.input,mechanical}):null
  const active=new Set(bound.input.riders.map((r:any)=>r.riderId)),supply=Object.fromEntries((supplyReview?.rows??bound.input.riders.map((r:any)=>({riderId:r.riderId,roadEnergyMultiplier:1})))
   .filter((r:any)=>active.has(r.riderId)).map((r:any)=>[r.riderId,r.roadEnergyMultiplier]))
  let expectedEvidence:any=canonicalPhysical(mode,descriptor.combinedPhysical.evidence)
  req(carryoverDigest(expectedEvidence.stage.teams)===carryoverDigest(input.teams)&&
   carryoverDigest(expectedEvidence.stage.riders)===carryoverDigest(input.riders),'frozen stage identity differs from tour input')
  expectedEvidence.stage=bound.input;expectedEvidence.supply=supply
  if(Array.isArray(expectedEvidence.descendingCapabilities))expectedEvidence.descendingCapabilities=expectedEvidence.descendingCapabilities.filter((x:any)=>active.has(x.riderId))
  if(mode==='043BK4_combined_incident_equipment_v1'){
    if(!mechanical||!performance||!performanceEvidence)throw new Error('BK4 independent resource/equipment bindings are incomplete')
   expectedEvidence.equipment={provenance:P,terrainProfile:performanceEvidence.terrainProfile,rows:bound.input.riders.map((r:any)=>{
    const m=mechanical.rows.find((x:any)=>x.riderId===r.riderId),p=performance.rows.find((x:any)=>x.riderId===r.riderId)
    req(m&&p,'equipment row missing for frozen rider')
    return {riderId:r.riderId,teamId:r.teamId,equipmentStagePerformancePct:p.equipmentStagePerformancePct,
     components:m.components.map((c:any)=>({category:c.category,resourceId:c.resourceId,conditionPercent:c.condition}))}
   })}
  }
  if(bk6)expectedEvidence=fullScaleEvidence(mode,expectedEvidence)
  req(stage.physicalEvidenceSha256===carryoverDigest(expectedEvidence),
   'stage physical evidence digest differs from the independently reconstructed frozen physical input')
  req(carryoverDigest(physical.evidence)===carryoverDigest(expectedEvidence),'physical engine evidence does not use audited readiness, supply, equipment, and carried resource state')

  const slices=physical.ticks.flatMap((t:any)=>Array.isArray(t.groups)?t.groups.flatMap((g:any)=>g.slices??[]):t.movement?.slices??[])
  const fatigueValues=slices.map((x:any)=>x.weather?.fatigueMultiplier).filter((x:any)=>typeof x==='number'&&Number.isFinite(x))
  const weatherPolicy={multiplier:fatigueValues.length?Math.max(...fatigueValues):1,observedSliceCount:fatigueValues.length,
   policy:'max_observed_canonical_slice_fatigue_gain_multiplier_v1'}
  req(carryoverDigest(s.fatiguePolicy)===carryoverDigest(weatherPolicy)&&carryoverDigest(stage.fatiguePolicy)===carryoverDigest(weatherPolicy),
   'persistent fatigue weather multiplier differs from audited chronological slices')
  const repairedIds=new Set((physical.incidentEvents??[]).filter((x:any)=>x.kind==='incident_onset').map((x:any)=>x.riderId))
  const expectedRiders=ready.rows.map((r:any)=>{
   const result=sportingById.get(r.riderId),started=r.startStatus==='starter',terminal=started?physical.terminalEnergy[r.riderId]:0
   const supplyRow=supplyReview?.rows.find((x:any)=>x.riderId===r.riderId)
   const allocated=supplyReview?.allocations.some((a:any)=>a.teamId===r.teamId&&a.available)??false
   const incidentEvidence=started&&repairedIds.has(r.riderId)?[{incidentId:incident.incidentId,incidentType:'technical_incident'}]:[]
   const workload={provenance:P,completeWorkloadEvidence:true,riderId:r.riderId,teamId:r.teamId,status:result.status,eligibleToStart:started,
    effectiveFatigueBeforeStage:r.condition.fatigueBeforeStage,startEnergy:started?r.condition.startingEnergy:0,rawFinishEnergy:terminal,incidentEnergyLoss:0,
    additionalPointEnergyCost:0,distanceKm:input.distanceKm,difficultyCategory:descriptor.difficultyCategory,
    postStageFatigueMultiplier:Math.max(.75,Math.min(1.35,(supplyRow?.postStageFatigueMultiplier??1)*weatherPolicy.multiplier)),
    postStageRecoveryBonusPoints:allocated?supplyRow?.postStageRecoveryBonusPoints??0:r.preparation.modifiers?.postStageRecoveryBonusPoints??0,
    recoverySkill:r.recoverySkill,morale:r.condition.morale,preparationIncidentRiskMultiplier:r.preparation.modifiers?.incidentRiskMultiplier??1,
    incidents:incidentEvidence,breakawaySegments:[]}
   const effect=originalPostStageFatigueReview(workload)
   req(!started||Math.abs(effect.finishEnergy-terminal)<1e-6,'independent fatigue rule did not preserve the authoritative physical reserve')
   return {riderId:r.riderId,teamId:r.teamId,status:result.status,persistedFatigue:started?Math.round(effect.fatigueAfterStage):r.condition.fatigueBeforeStage,
    availabilityStatus:r.condition.availabilityStatus,selectionBlocked:r.priorStatus==='finished'?false:r.startStatus!=='starter',
    withdrawal:result.status==='otl'?{stageId:input.stageId,status:'otl'}:null,injuries:[],workload,effect,
    energyAudit:{startEnergy:workload.startEnergy,terminalEnergy:workload.rawFinishEnergy,
     alreadyAppliedIncidentEnergyLoss:started&&repairedIds.has(r.riderId)?incident.energyLossPoints:0,additionalIncidentDeduction:0}}
  })
  req(carryoverDigest(stage.riders)===carryoverDigest(expectedRiders)&&stage.workloadSha256===carryoverDigest(expectedRiders.map((r:any)=>r.workload)),
   'workload inputs, incident/fatigue factors, terminal energy, or persistent fatigue differ from independent evidence')

  const expectedResources=previousResources.map((before:any)=>{
   const q=requests.find((x:any)=>resourceKey(x)===resourceKey(before)),allocation=supplyReview?.allocations.find((x:any)=>x.resourceId===before.resourceId&&x.teamId===before.teamId)
   let quantity=q.selectedQuantity,uses=q.selectedStageUses
   if(before.resourceType==='supply'&&supplyReview){quantity=allocation?.usableQuantity??(allocation?.available?allocation.requestedQuantity:0);uses=0}
   if(before.resourceType==='equipment'){
    const assignment=mechanical?.rows.flatMap((x:any)=>x.components.map((c:any)=>({riderId:x.riderId,...c}))).find((x:any)=>x.resourceId===before.resourceId)
    const owner=mechanical?.rows.find((x:any)=>x.riderId===assignment?.riderId)
    req(assignment&&owner?.teamId===before.teamId,'equipment identity or ownership is not bound to a rider assignment')
    const mileage=physical.classification.some((r:any)=>r.riderId===assignment.riderId)?input.distanceKm:0
    const effect=mileage?originalPhase9ResourceReview({provenance:P,completeResourceEvidence:true,distanceKm:mileage,resources:[{resourceType:'equipment',resourceId:before.resourceId,
     teamId:before.teamId,condition:before.condition,selectedQuantity:0,selectedStageUses:0,conditionLossPerRaceDay:q.conditionLossPerRaceDay}]}).rows[0]:null
    return {before,after:{...before,condition:effect?.conditionAfter??before.condition},effect}
   }
   const engine={resourceType:before.resourceType,resourceId:before.resourceId,teamId:before.teamId,selectedQuantity:quantity,selectedStageUses:uses,
    conditionLossPerRaceDay:q.conditionLossPerRaceDay,...(before.quantity===null?{}:{quantity:before.quantity}),
    ...(before.stageUsesRemaining===null?{}:{stageUsesRemaining:before.stageUsesRemaining}),...(before.maxStageUses===null?{}:{maxStageUses:before.maxStageUses}),
    ...(before.condition===null?{}:{condition:before.condition})}
   const effect=originalPhase9ResourceReview({provenance:P,completeResourceEvidence:true,distanceKm:input.distanceKm,resources:[engine]}).rows[0]
   return {before,after:{...before,quantity:effect.quantityAfter??before.quantity,stageUsesRemaining:effect.stageUsesAfter??before.stageUsesRemaining,
    condition:effect.conditionAfter??before.condition,lastUsedDate:(effect.stageUsesUsed??0)>0?descriptor.date:before.lastUsedDate},effect}
  })
  req(carryoverDigest(ledger)===carryoverDigest(expectedResources),'resource allocation quantity, consumption, mileage wear, ownership, or condition continuity differs from frozen inputs')
  req(expectedResources.every((r:any)=>r.after.quantity===null||r.after.quantity>=0),'negative resource quantity in independent ledger')
  const expectedGc=expectedSporting.filter((r:any)=>r.status==='finished'&&(!i||previousGc.some((g:any)=>g.riderId===r.riderId))).map((r:any)=>{
   const old=previousGc.find((g:any)=>g.riderId===r.riderId);return {riderId:r.riderId,teamId:r.teamId,totalTimeSeconds:(old?.totalTimeSeconds??0)+r.sportingElapsedSeconds,rankSum:(old?.rankSum??0)+r.sportingRank}
  }).sort((a:any,b:any)=>a.totalTimeSeconds-b.totalTimeSeconds||a.rankSum-b.rankSum||a.riderId.localeCompare(b.riderId))
   .map((r:any,j:number,a:any[])=>({...r,rank:j+1,gapSeconds:r.totalTimeSeconds-a[0].totalTimeSeconds}))
  req(carryoverDigest(expectedGc)===carryoverDigest(stage.gc)&&carryoverDigest(expectedGc)===carryoverDigest(s.gc),
   'independent cumulative classification differs from audited sporting results')
  previousGc=expectedGc;previousResources=expectedResources.map((r:any)=>r.after);previousDate=descriptor.date;previousStageId=input.stageId;previous=stage
 }
 req(carryoverDigest(tour.gc)===carryoverDigest(previousGc)&&tour.gcSha256===carryoverDigest(previousGc),'final tour classification digest mismatch')
 const last=previous,priorFinal={version:'043AH_tour_stage_receipt_v1',provenance:P,official:false,hostedWriteAllowed:false,accountingAllowed:false,
  raceId:last.raceId,stageId:last.stageId,stageNumber:last.stageNumber,date:last.date,runHistory:last.runHistory,combinedReceiptSha256:carryoverDigest(last),
  riders:last.riders.map((r:any)=>({riderId:r.riderId,teamId:r.teamId,status:r.status,persistedFatigue:r.persistedFatigue,availabilityStatus:r.availabilityStatus,
   selectionBlocked:r.selectionBlocked,withdrawal:r.withdrawal,injuries:r.injuries})),resources:last.resources.map((r:any)=>r.after),gc:last.gc}
 req(tour.finalReceiptSha256===carryoverDigest(priorFinal),'final chained tour receipt digest mismatch')
 // BK6 already received one independent full-scale audit and mandatory replay
 // per stage above; replaying the complete tour here would duplicate those races.
 if(!bk6){const replay=reviewCombinedAccountingTour({packet,expectedPacketSha256})
  req(isDeepStrictEqual(replay,tour),'combined tour differs from deterministic replay')}
 return true
}

export function auditCombinedAccountingTour({packet,expectedPacketSha256,receipt}:{packet:any;expectedPacketSha256:string;receipt:any}){
 return auditCombinedAccountingTourInternal({packet,expectedPacketSha256,receipt})
}
/** Load one stored report at a time and run the same complete independent
 * ledger/physical audits. The loader only supplies bytes; it cannot bypass any
 * receipt, authority, replay, accounting, or chronology check. */
export function auditCombinedAccountingTourFromStageStore({packet,expectedPacketSha256,receipt,loadStageReport}:any){
 req(typeof loadStageReport==='function','BK6 stage-store reader is required')
 return auditCombinedAccountingTourInternal({packet,expectedPacketSha256,receipt},loadStageReport)
}
