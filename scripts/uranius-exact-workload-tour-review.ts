// 043BD.6 synthetic two-stage review with exact physical workload and Phase 9 supply.
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {bindLegacyReadiness,bindMixedStageReadiness} from './uranius-frozen-readiness-review.mjs'
import {reviewOfficialRaceNight} from './uranius-original-fatigue-review.mjs'
import {buildStageCarryover,carryoverDigest} from './uranius-multistage-carryover-review.mjs'
import {combinedPreparedWeatherFatigue} from './uranius-prepared-physical-weather-review'
import {resolveResourceEnergyReview} from './uranius-resource-energy-review'
import {reviewSportingClassification} from './uranius-sporting-classification-review'
import {exactOpeningIncidents,runFrozenExactStage,type ExactStageEvidence} from './uranius-exact-stage-workload-review'

const P='synthetic_review_fixture' as const
const req=(ok:unknown,message:string)=>{if(!ok)throw Error('043BD.6 tour: '+message)}
const uuid=(id:string)=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
type Stock={resourceType:'supply';resourceId:string;teamId:string;quantity:number;stageUsesRemaining:null;maxStageUses:null;condition:null;lastUsedDate:null}
type Supply={resourceId:string;teamId:string;supplyKey:'bidons_water_bottles'|'energy_gels'|'nutrition_packs'}
type RecoveryInputs={riderId:string;travelDelta:number;activityLoad:number;consecutiveHeavyDays:number;activityBonus:number;doctorBonus:number;clubType:'main'|'developing';residentialCampusActive:boolean}
type RiderScope={race_id:string;stage_id:string;rider_id:string;team_id:string}
type Modifier=RiderScope&{
 preparation_applied:boolean; equipment_selected:boolean; in_stage_energy_cost_multiplier:number;
 post_stage_fatigue_multiplier:number; equipment_fatigue_reduction_pct:number; post_stage_recovery_bonus_points:number;
 non_neutral_command_capability_bonus:number; equipment_engine_stage_bonus_pct:number; supply_stage_performance_pct:number;
 health_incident_risk_multiplier:number; mechanical_incident_risk_multiplier:number; mechanical_time_loss_multiplier:number;
 equipment_condition_factor:number
}
type Night=RecoveryInputs&{
 provenance:typeof P; raceId:string; previousStageId:string; stageId:string; date:string;
 previousStageFatigueApplied:true; dailyRecoveryReceiptVerified:true; fatigueAfterStage:number; recovery:number; morale:number
}
type ReadinessSource={
 provenance:typeof P; completeSyntheticEvidence:boolean; raceId:string; stageId:string; runId:string; date:string;
 stageNumber:number; difficultyCategory:number;
 participants:readonly (RiderScope&{accepted:boolean;selected:boolean;selection_blocked:boolean})[];
 riderRows:readonly (RiderScope&{fatigue_before_stage:number;fatigue:number;start_stamina:number|null;morale:number;recovery:number;availability_status:string})[];
 modifierRows:readonly Modifier[];
 prior:ReturnType<typeof buildStageCarryover>['receipt']|null; expectedPriorSha256:string|null; recoveryReceipts:readonly Night[]
}
type PriorRider={riderId:string;status:string;persistedFatigue:number}
type Stage={
 input:StageInput
 runId:string
 date:string
 difficultyCategory:number
 weather:StageWeatherInput
 repairs:ExactStageEvidence['repairs']
 policy:Parameters<typeof reviewSportingClassification>[0]['policy']
 modifierRows:readonly Modifier[]
 supplyRequests:readonly {resourceId:string;selectedQuantity:number}[]
 recovery:readonly RecoveryInputs[]
}
type Packet={
 provenance:typeof P
 firstSource:ReadinessSource
 stages:readonly [Stage,Stage]
 initialResources:readonly Stock[]
 supplies:readonly Supply[]
}

export function reviewExactWorkloadTour(packet:Packet,expectedPacketSha256:string){
 req(packet?.provenance===P&&carryoverDigest(packet)===expectedPacketSha256,'frozen synthetic tour required')
 req(Object.keys(packet).sort().join(',')==='firstSource,initialResources,provenance,stages,supplies','unsupported exact tour inputs')
 req(packet.stages.length===2,'exactly two stages required')
 req(packet.stages.every(stage=>!('intervals' in stage)&&!('dynamicWeatherEvidenceSha256' in stage)&&!('weatherTimeline' in stage)),
  'dynamic weather carryover is outside scope')
 const [first,second]=packet.stages
 const raceId=first.input.raceId
 req(uuid(first.runId)&&uuid(second.runId)&&first.runId!==second.runId&&first.input.stageId!==second.input.stageId&&
  second.input.raceId===raceId&&carryoverDigest(first.input.riders)===carryoverDigest(second.input.riders)&&
  carryoverDigest(first.input.teams)===carryoverDigest(second.input.teams),'tour identity or roster mismatch')
 req(Date.parse(second.date)-Date.parse(first.date)===86400000,'one dated recovery night required')
 const schedule=packet.stages.map((stage,index)=>({stageId:stage.input.stageId,stageNumber:index+1,date:stage.date,weatherCancelled:false}))
 let resources=packet.initialResources
 req(resources.length>0&&resources.length===packet.supplies.length&&resources.every(r=>r.resourceType==='supply'&&
  r.stageUsesRemaining===null&&r.maxStageUses===null&&r.condition===null&&r.lastUsedDate===null&&
  packet.supplies.some(s=>s.resourceId===r.resourceId&&s.teamId===r.teamId)),'only fully bound consumable stock is supported')
 let prior:ReturnType<typeof buildStageCarryover>|null=null
 const reports=[]
 for(const [index,stage] of packet.stages.entries()){
  req(Object.keys(stage).sort().join(',')==='date,difficultyCategory,input,modifierRows,policy,recovery,repairs,runId,supplyRequests,weather',
   'unsupported exact stage configuration')
  req(Array.isArray(stage.modifierRows)&&stage.modifierRows.every((r:{equipment_selected:boolean})=>r.equipment_selected===false),
   'exact tour equipment selection is outside scope')
  const stageId=stage.input.stageId
  const scope={stage_id:stageId,race_id:raceId}
  const firstSource=packet.firstSource
  let source=firstSource
  if(!prior){
   req(firstSource.runId===stage.runId&&firstSource.date===stage.date&&firstSource.difficultyCategory===stage.difficultyCategory&&
    firstSource.stageNumber===1&&stage.recovery.length===0&&carryoverDigest(stage.modifierRows)===carryoverDigest(firstSource.modifierRows),
    'first-stage readiness mismatch')
  }else{
   const previous=prior.receipt
   req(previous.riders.every((r:PriorRider)=>r.status==='finished'),'withdrawal carryover is outside exact tour scope')
   req(stage.recovery.length===firstSource.riderRows.length&&new Set(stage.recovery.map(r=>r.riderId)).size===stage.recovery.length,
    'one recovery configuration per rider required')
   const recoveryReceipts:Night[]=previous.riders.map((r:PriorRider)=>{
    const config=stage.recovery.find(row=>row.riderId===r.riderId)
    const seed=firstSource.riderRows.find((row:{rider_id:string})=>row.rider_id===r.riderId)!
    if(!config)throw Error('043BD.6 tour: missing rider recovery configuration')
    return {...config,riderId:r.riderId,provenance:P,raceId,previousStageId:previous.stageId,stageId,date:stage.date,
     previousStageFatigueApplied:true,dailyRecoveryReceiptVerified:true,fatigueAfterStage:r.persistedFatigue,
     recovery:seed.recovery,morale:seed.morale}
   })
   source={...firstSource,stageId,runId:stage.runId,date:stage.date,stageNumber:2,difficultyCategory:stage.difficultyCategory,
    prior:previous,expectedPriorSha256:prior.sha256,recoveryReceipts,modifierRows:stage.modifierRows,
    participants:firstSource.participants.map(row=>({...row,...scope})),
    riderRows:firstSource.riderRows.map(row=>{
     const fatigue=reviewOfficialRaceNight(recoveryReceipts.find(r=>r.riderId===row.rider_id)).fatigue
     return {...row,...scope,fatigue_before_stage:fatigue,fatigue,start_stamina:null}
    }),
   }
  }
  const bound=(index?bindMixedStageReadiness:bindLegacyReadiness)({source,expectedSourceSha256:carryoverDigest(source),input:stage.input})
  req(bound.receipt.rows.every((r:{startStatus:string})=>r.startStatus==='starter'),'excluded starters outside exact tour scope')
  req(stage.supplyRequests.length===resources.length&&new Set(stage.supplyRequests.map(r=>r.resourceId)).size===resources.length&&
   stage.supplyRequests.every(r=>resources.some(s=>s.resourceId===r.resourceId)),'complete stock request coverage required')
  const supplyEvidence={provenance:P,stageId,mode:'archived_consumable_fallback_v1',resources,supplies:packet.supplies,
   requests:stage.supplyRequests.map(r=>({resourceId:r.resourceId,selectedQuantity:r.selectedQuantity,resourceType:'supply',selectedStageUses:0}))}
  const supply=resolveResourceEnergyReview({evidence:supplyEvidence,expectedEvidenceSha256:carryoverDigest(supplyEvidence),ready:bound.receipt})
  const evidence:ExactStageEvidence={provenance:P,input:bound.input,weather:stage.weather,repairs:stage.repairs,
   supply:Object.fromEntries(supply.rows.map((r:{riderId:string;roadEnergyMultiplier:number})=>[r.riderId,r.roadEnergyMultiplier]))}
  const stageSha256=carryoverDigest(evidence)
  const {finish,prepared}=runFrozenExactStage(evidence,stageSha256)
  const incidents=exactOpeningIncidents(evidence)
  const sporting=reviewSportingClassification({finish,policy:stage.policy,incidents,expectedPolicySha256:carryoverDigest(stage.policy),
   expectedIncidentsSha256:carryoverDigest(incidents),exactEvidence:{stage:evidence,expectedSha256:stageSha256}})
  const workloads=sporting.rows.map(r=>{
   const ready=bound.receipt.rows.find((row:{riderId:string})=>row.riderId===r.riderId)!
   const allocation=supply.rows.find((row:{riderId:string})=>row.riderId===r.riderId)!
   return {provenance:P,completeWorkloadEvidence:true,riderId:r.riderId,teamId:r.teamId,status:r.status,eligibleToStart:true,
    effectiveFatigueBeforeStage:ready.condition.fatigueBeforeStage,startEnergy:ready.condition.startingEnergy,
    rawFinishEnergy:r.energy.exactWorkload.terminalEnergy,incidentEnergyLoss:0,additionalPointEnergyCost:0,
    distanceKm:stage.input.distanceKm,difficultyCategory:stage.difficultyCategory,
    postStageFatigueMultiplier:combinedPreparedWeatherFatigue(allocation.postStageFatigueMultiplier,prepared),
    postStageRecoveryBonusPoints:allocation.postStageRecoveryBonusPoints,recoverySkill:ready.recoverySkill,morale:ready.condition.morale,
    preparationIncidentRiskMultiplier:ready.preparation.modifiers?.incidentRiskMultiplier??1,
    incidents:incidents.filter(i=>i.riderId===r.riderId).map(i=>({incidentId:i.incidentId,incidentType:i.kind})),breakawaySegments:[],
   }
  })
  prior=buildStageCarryover({provenance:P,completeSyntheticEvidence:true,raceId,stageId,runId:stage.runId,
   distanceKm:stage.input.distanceKm,schedule,workloads,recoveryReceipts:source.recoveryReceipts,
   previousReceipt:prior?.receipt??null,expectedPreviousDigest:prior?.sha256??null,
   resources:resources.map(r=>({...r,usage:supply.allocations.find((a:{resourceId:string})=>a.resourceId===r.resourceId)!.usableQuantity})),
  })
  resources=prior.receipt.resources.map((r:{after:Stock})=>r.after)
  reports.push({stageSha256,readiness:bound.receipt,recoveryReceipts:source.recoveryReceipts,sporting,workloads,supply,carryover:prior})
 }
 return {packetSha256:expectedPacketSha256,reports,official:false,hostedWriteAllowed:false,accountingAllowed:false}
}
