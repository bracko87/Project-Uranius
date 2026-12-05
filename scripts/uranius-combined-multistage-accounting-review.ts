// 043BK.5: explicitly opted-in offline composition of the audited BK1–BK4
// physical runners with the existing sporting, fatigue, recovery and resource
// rules. This adapter has no official, persistence or hosted-write authority.
import {carryoverDigest} from './uranius-multistage-carryover-review.mjs'
import {bindLegacyReadiness,bindTourStageReadiness} from './uranius-frozen-readiness-review.mjs'
import {reviewOfficialRaceNight} from './uranius-original-fatigue-review.mjs'
import {originalPostStageFatigueReview,originalPhase9ResourceReview} from './uranius-original-engine-effects-review.mjs'
import {resolveResourceEnergyReview} from './uranius-resource-energy-review'
import {resolveResourceMechanicalReview} from './uranius-resource-mechanical-review.mjs'
import {resolveEquipmentPerformanceReview} from './uranius-equipment-performance-review'
import {COMBINED_SURFACE_POLICY,COMBINED_GROUP_PURSUIT_POLICY,COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_INCIDENT_EQUIPMENT_POLICY,
 runCombinedSurfacePhysicalStage,auditCombinedSurfaceReceipt,runCombinedGroupPursuitPhysicalStage,auditCombinedGroupPursuitReceipt,
 runCombinedCrosswindEchelonPhysicalStage,auditCombinedCrosswindEchelonReceipt,runCombinedIncidentEquipmentPhysicalStage,
 auditCombinedIncidentEquipmentReceipt,verifyCombinedIncidentEquipmentReplay} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {isDeepStrictEqual} from 'node:util'
const P='synthetic_review_fixture'
function req(x:unknown,m:string):asserts x{if(!x)throw Error('043BK.5 '+m)}
const flags=()=>({official:false,hostedWriteAllowed:false,accountingAllowed:false,authoritativeSourceVerified:false,finalClassificationVerified:false})
const uuid=(x:any)=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)
const day=(x:string)=>{req(/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString().slice(0,10)===x,'invalid stage date');return Date.parse(x)/86400000}
const uniq=(a:any[],f:(x:any)=>string)=>Array.isArray(a)&&new Set(a.map(f)).size===a.length
const round=(x:number)=>Math.round((x+Number.EPSILON)*1e6)/1e6
const resourceKey=(x:any)=>x.resourceType+':'+x.resourceId
function canonicalPhysical(mode:string,e:any){
 if(mode==='043BK1_combined_surface_terrain_weather_v1')return {...e,mode,policy:COMBINED_SURFACE_POLICY}
 if(mode==='043BK2_combined_group_pursuit_v1')return {...e,mode,policy:COMBINED_GROUP_PURSUIT_POLICY}
 if(mode==='043BK3_combined_crosswind_echelon_v1')return {...e,mode,policy:COMBINED_CROSSWIND_ECHELON_POLICY}
 if(mode==='043BK4_combined_incident_equipment_v1')return {...e,mode,policy:COMBINED_INCIDENT_EQUIPMENT_POLICY}
 throw Error('043BK.5 unknown combined physical mode')
}
function execute(e:any){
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
function sportingProjection(receipt:any,policy:any,incident:any){
 req(policy?.provenance===P&&Number.isFinite(policy.groupGapSeconds)&&policy.groupGapSeconds>=.001&&policy.groupGapSeconds<=10&&Number.isFinite(policy.timeLimitPercent)&&policy.timeLimitPercent>=0&&policy.timeLimitPercent<=100&&Number.isFinite(policy.sprintZoneKm)&&policy.sprintZoneKm>=0&&policy.sprintZoneKm<=5&&typeof policy.flatFinish==='boolean','invalid frozen sporting policy')
 const physical=stageClass(receipt),winner=Math.floor(physical[0].finishTimeSeconds),limit=Math.floor(winner*(1+policy.timeLimitPercent/100)+1e-9)
 let last=physical[0].finishTimeSeconds,groupTime=winner,rank=0
 const groups=new Map<string,number>()
 for(const r of physical){if(round(r.finishTimeSeconds-last)>=policy.groupGapSeconds)groupTime=Math.floor(r.finishTimeSeconds);groups.set(r.riderId,groupTime);last=r.finishTimeSeconds}
 let actualIncident:any=null
 if(incident){
  actualIncident=receipt.incidentEvents?.find((x:any)=>x.kind==='incident_onset')
  req(actualIncident&&actualIncident.incidentId===incident.incidentId&&actualIncident.riderId===incident.riderId&&actualIncident.raceSecond===incident.onsetSecond,'incident protection must bind to actual executed onset')
 }
 const out=physical.map((r:any)=>{
  let time=groups.get(r.riderId)!,protectionIncidentId:string|null=null
  if(actualIncident&&r.riderId===incident.riderId&&policy.flatFinish&&policy.sprintZoneKm>0){
   const distance=receipt.evidence.stage.distanceKm,km=actualIncident.kmFromStart
   if(distance-km<=policy.sprintZoneKm+1e-9){
    const source=receipt.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.riderIds.includes(r.riderId)&&g.incidentEvents?.some((x:any)=>x.kind==='incident_onset'))
    const members=source?.riderIds??[];const refs=members.filter((id:string)=>id!==r.riderId&&groups.has(id))
    if(refs.length){const protectedTime=Math.min(...refs.map((id:string)=>groups.get(id)!));if(protectedTime<time){time=protectedTime;protectionIncidentId=incident.incidentId}}
   }
  }
  const otl=time>limit
  return {riderId:r.riderId,teamId:receipt.evidence.stage.riders.find((x:any)=>x.riderId===r.riderId)?.teamId,status:otl?'otl':'finished',physicalRank:r.rank,physicalElapsedSeconds:r.finishTimeSeconds,sportingRank:otl?null:++rank,sportingElapsedSeconds:otl?null:time,sportingGapSeconds:otl?null:time-winner,groupedElapsedSeconds:groups.get(r.riderId),adjustedTimeBeforeLimit:time,protectionIncidentId,energy:r.energy}
 })
 return {rows:out,winnerSportingSeconds:winner,timeLimitSeconds:limit,physicalClassificationSha256:carryoverDigest(physical),physicalStateUnchanged:true,...flags()}
}
function fatigueMultiplier(receipt:any){
 const slices=receipt.ticks.flatMap((t:any)=>Array.isArray(t.groups)?t.groups.flatMap((g:any)=>g.slices??[]):t.movement?.slices??[])
 const values=slices.map((s:any)=>s.weather?.fatigueMultiplier).filter((x:any)=>typeof x==='number')
 // Clear combined stages have no non-neutral fatigue signal; for weather stages
 // use the accepted BH maximum-observed canonical slice policy.
 return {multiplier:values.length?Math.max(...values):1,observedSliceCount:values.length,policy:'max_observed_canonical_slice_fatigue_gain_multiplier_v1'}
}
function resourceState(r:any){req(r&&['equipment','asset','supply'].includes(r.resourceType)&&typeof r.resourceId==='string'&&uuid(r.teamId),'invalid resource identity');return structuredClone(r)}
export function reviewCombinedAccountingTour({packet,expectedPacketSha256}:{packet:any;expectedPacketSha256:string}):any{
 req(packet?.provenance===P&&packet.combinedAccounting===true&&carryoverDigest(packet)===expectedPacketSha256,'frozen explicit combined accounting opt-in required')
 req(Object.keys(packet).sort().join(',')==='combinedAccounting,firstSource,initialResources,provenance,stages','unknown or mixed accounting package fields')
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
  req(Array.isArray(input?.riders)&&input.riders.length>=24&&input.riders.length<=200,'stage roster outside combined physical engine minimum/maximum')
  req(['043BK1_combined_surface_terrain_weather_v1','043BK2_combined_group_pursuit_v1','043BK3_combined_crosswind_echelon_v1','043BK4_combined_incident_equipment_v1'].includes(mode),'recognized exclusive BK1–BK4 stage mode required')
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
  const bound=(index?bindTourStageReadiness:bindLegacyReadiness)({source,expectedSourceSha256:carryoverDigest(source),input})
  const ready=bound.receipt,starters=ready.rows.filter((r:any)=>r.startStatus==='starter')
  req(starters.length>=24,'eligible starters below combined physical engine minimum of 24')
  const reqs=s.resourceRequests
  req(Array.isArray(reqs)&&uniq(reqs,resourceKey)&&reqs.length===resources.length&&resources.every((r:any)=>reqs.some((q:any)=>resourceKey(q)===resourceKey(r))),'complete resource request ledger required')
  const byCurrent=resources.map((r:any)=>({...r}))
  const energyEvidence=s.energyBinding?{provenance:P,stageId:input.stageId,resources:byCurrent,requests:reqs,supplies:s.energyBinding.supplies,mode:s.energyBinding.mode}:null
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
  const receipt=execute(frozen),physical=stageClass(receipt)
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
  const receiptRow={version:'043BK5_combined_tour_stage_v1',provenance:P,raceId,stageId:input.stageId,stageNumber:index+1,runId,date,scheduleSha256,priorSha256:prior?.combinedReceiptSha256??null,runHistory:[...(prior?.runHistory??[]),runId],riders,resources:resourceRows,gc,
   mode,physicalEvidenceSha256:carryoverDigest(frozen),physicalReceiptSha256:carryoverDigest(receipt),physicalClassificationSha256:carryoverDigest(physical),fatiguePolicy:weather,workloadSha256:carryoverDigest(riders.map((x:any)=>x.workload)),...flags()}
  reports.push({stageId:input.stageId,stageNumber:index+1,ready,readinessSha256:bound.readinessSha256,recoveryReceipts:nights,physicalReceipt:receipt,physicalClassification:physical,sportingRows:rows,resources:resourceRows,gc,fatiguePolicy:weather,receipt:receiptRow,receiptSha256:carryoverDigest(receiptRow)})
  prior={version:'043AH_tour_stage_receipt_v1',provenance:P,official:false,hostedWriteAllowed:false,accountingAllowed:false,raceId,stageId:input.stageId,stageNumber:index+1,date,runHistory:receiptRow.runHistory,combinedReceiptSha256:carryoverDigest(receiptRow),riders:riders.map((x:any)=>({riderId:x.riderId,teamId:x.teamId,status:x.status,persistedFatigue:x.persistedFatigue,availabilityStatus:x.availabilityStatus,selectionBlocked:x.selectionBlocked,withdrawal:x.withdrawal,injuries:x.injuries})),resources,gc}
 }
 return {version:'043BK5_combined_multistage_accounting_v1',schedule,scheduleSha256,stages:reports,gc,gcSha256:carryoverDigest(gc),finalReceiptSha256:carryoverDigest(prior),...flags()}
 }

/** Independent ledger pass: audits each native physical receipt first, then
 * reconciles post-stage fatigue, reserves, resource continuity and GC before
 * the final deterministic tour replay comparison. */
export function auditCombinedAccountingTour({packet,expectedPacketSha256,receipt:tour}:{packet:any;expectedPacketSha256:string;receipt:any}){
 req(packet?.combinedAccounting===true&&carryoverDigest(packet)===expectedPacketSha256,'combined tour packet hash mismatch')
 req(tour?.version==='043BK5_combined_multistage_accounting_v1'&&tour.official===false&&tour.hostedWriteAllowed===false&&tour.accountingAllowed===false&&tour.authoritativeSourceVerified===false&&tour.finalClassificationVerified===false&&tour.stages.length===packet.stages.length,'tour authority or complete stage ledger mismatch')
 let previous:any=null,previousGc:any[]=[]
 for(const [i,s] of tour.stages.entries()){
  const stage=s.receipt,physical=s.physicalReceipt,mode=stage.mode
  req(stage.stageNumber===i+1&&stage.stageId===packet.stages[i].input.stageId&&stage.runId===packet.stages[i].runId&&stage.date===packet.stages[i].date&&stage.priorSha256===(previous?carryoverDigest(previous):null)&&stage.runHistory.length===i+1,'stage order or chained prior receipt mismatch')
  req(carryoverDigest(stage)===s.receiptSha256&&stage.physicalReceiptSha256===carryoverDigest(physical)&&stage.physicalClassificationSha256===carryoverDigest(physical.classification),'stage or physical receipt checksum mismatch')
  const e=physical.evidence
  if(mode==='043BK1_combined_surface_terrain_weather_v1')req(auditCombinedSurfaceReceipt(e,physical),'independent BK1 receipt audit failed')
  else if(mode==='043BK2_combined_group_pursuit_v1')req(auditCombinedGroupPursuitReceipt(e,physical),'independent BK2 receipt audit failed')
  else if(mode==='043BK3_combined_crosswind_echelon_v1')req(auditCombinedCrosswindEchelonReceipt(e,physical),'independent BK3 receipt audit failed')
  else if(mode==='043BK4_combined_incident_equipment_v1')req(auditCombinedIncidentEquipmentReceipt(e,physical)&&verifyCombinedIncidentEquipmentReplay(e,physical),'independent BK4 receipt audit or replay failed')
  else throw Error('043BK.5 unknown audited physical mode')
  if(mode!=='043BK4_combined_incident_equipment_v1')req(isDeepStrictEqual(physical,execute(e)),'audited physical receipt differs from deterministic mode replay')
  req(physical.classification.length===s.sportingRows.filter((r:any)=>r.status!=='dns').length,'physical/sporting coverage mismatch')
  for(const rider of stage.riders){
   req(carryoverDigest(rider.effect)===carryoverDigest(originalPostStageFatigueReview(rider.workload)),'independent persistent fatigue calculation mismatch')
   req(rider.workload.rawFinishEnergy===(physical.terminalEnergy[rider.riderId]??0)&&rider.workload.incidentEnergyLoss===0&&rider.energyAudit.additionalIncidentDeduction===0,'terminal reserve or duplicate incident deduction mismatch')
   req(rider.persistedFatigue===(rider.workload.eligibleToStart?Math.round(rider.effect.fatigueAfterStage):rider.workload.effectiveFatigueBeforeStage),'persistent fatigue carryover mismatch')
  }
  const ledger=stage.resources
  req(Array.isArray(ledger)&&uniq(ledger,x=>resourceKey(x.before)),'duplicate resource ledger row')
  if(previous)req(carryoverDigest(ledger.map((x:any)=>x.before))===carryoverDigest(previous.resources.map((x:any)=>x.after)),'resource inventory was not carried exactly from prior stage')
  for(const r of ledger){
   req(r.after.quantity===null||r.after.quantity>=0,'negative resource quantity')
   if(r.before.resourceType==='equipment'&&r.before.condition!==null)req(r.after.condition!==null&&r.after.condition<=r.before.condition,'equipment condition increased or missing')
  }
  const expectedGc=s.sportingRows.filter((r:any)=>r.status==='finished'&&(!i||previousGc.some((g:any)=>g.riderId===r.riderId))).map((r:any)=>{
   const old=previousGc.find((g:any)=>g.riderId===r.riderId);return {riderId:r.riderId,teamId:r.teamId,totalTimeSeconds:(old?.totalTimeSeconds??0)+r.sportingElapsedSeconds,rankSum:(old?.rankSum??0)+r.sportingRank}
  }).sort((a:any,b:any)=>a.totalTimeSeconds-b.totalTimeSeconds||a.rankSum-b.rankSum||a.riderId.localeCompare(b.riderId)).map((r:any,j:number,a:any[])=>({...r,rank:j+1,gapSeconds:r.totalTimeSeconds-a[0].totalTimeSeconds}))
  req(carryoverDigest(expectedGc)===carryoverDigest(stage.gc),'independent cumulative classification mismatch')
  previousGc=expectedGc;previous=stage
 }
 const replay=reviewCombinedAccountingTour({packet,expectedPacketSha256})
 req(isDeepStrictEqual(replay,tour),'combined tour differs from deterministic replay')
 return true
}
