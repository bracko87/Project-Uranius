// Offline review; no official result or persistence authority.
import {carryoverDigest} from './uranius-multistage-carryover-review.mjs'
import {bindLegacyReadiness,bindTourStageReadiness} from './uranius-frozen-readiness-review.mjs'
import {reviewOfficialRaceNight} from './uranius-original-fatigue-review.mjs'
import {originalPostStageFatigueReview,originalPhase9ResourceReview} from './uranius-original-engine-effects-review.mjs'
import {captureAutomaticOverlappingFinishPrefix,captureTourStageFinishPrefix} from './uranius-automatic-overlapping-incident-review'
import {finishPhysicalIncidentStage} from './uranius-physical-incident-finish-review'
import {reviewSportingClassification} from './uranius-sporting-classification-review'
import {reviewIndividualEquipmentWear} from './uranius-individual-equipment-wear-review'
import {resolveClothingAllocation,reviewClothingExposure} from './uranius-weather-clothing-review.mjs'
import {reviewHistoricalNaturalTerrain} from './uranius-historical-natural-terrain-review'
import {resolvePreparedPhysicalWeather,combinedPreparedWeatherFatigue} from './uranius-prepared-physical-weather-review'
import {calculateStageProfileCategory} from '../src/race-engine/simulation/stageProfileCategory'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {runFrozenExactStage,exactOpeningIncidents,type ExactStageEvidence} from './uranius-exact-stage-workload-review'
import {reviewDynamicWeatherStage,type DynamicStageEvidence} from './uranius-physical-incident-finish-review'
import {reviewCrosswindSeparationStage,reviewCrosswindEchelonStage,type CrosswindStageEvidence,type CrosswindEchelonStageEvidence} from './uranius-crosswind-separation-review'
import {resolveResourceEnergyReview} from './uranius-resource-energy-review'
import {auditIntegratedPhysicalWorkload} from './uranius-integrated-physical-workload-audit-review'
const P:'synthetic_review_fixture'='synthetic_review_fixture',req=(x:unknown,m:string)=>{if(!x)throw Error('043AH: '+m)}
const flags=()=>({official:false,hostedWriteAllowed:false,accountingAllowed:false,authoritativeSourceVerified:false,finalClassificationVerified:false})
const day=(s:string)=>{req(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s,'invalid date');return Date.parse(s)/86400000}
const uuid=(s:string)=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s)
const key=(x:any)=>x.resourceType+':'+x.resourceId
const uniq=(a:any[],f:(x:any)=>string)=>Array.isArray(a)&&new Set(a.map(f)).size===a.length
const bounded=(v:number)=>Number.isFinite(v)&&v>=0&&v<=100
const resourceState=(x:any)=>{
 req(['equipment','asset','supply'].includes(x.resourceType)&&typeof x.resourceId==='string'&&x.resourceId.length>0&&uuid(x.teamId),'invalid resource identity')
 req(['quantity','stageUsesRemaining','maxStageUses','condition','lastUsedDate'].every(k=>Object.hasOwn(x,k)),'missing resource state')
 req([x.quantity,x.stageUsesRemaining,x.maxStageUses].every(v=>v===null||Number.isFinite(v)&&v>=0)&&(x.condition===null||bounded(x.condition)),'invalid resource counters')
 req((x.stageUsesRemaining===null)===(x.maxStageUses===null)&&(x.stageUsesRemaining===null||x.stageUsesRemaining<=x.maxStageUses),'invalid durable counter')
 if(x.lastUsedDate!==null){day(x.lastUsedDate);req(x.stageUsesRemaining!==null,'non-durable use date')}
 return {resourceType:x.resourceType,resourceId:x.resourceId,teamId:x.teamId,quantity:x.quantity,stageUsesRemaining:x.stageUsesRemaining,maxStageUses:x.maxStageUses,condition:x.condition,lastUsedDate:x.lastUsedDate}
}
export function reviewMultistagePhysicalTour({packet,expectedPacketSha256}:any){
 req(packet?.provenance===P&&carryoverDigest(packet)===expectedPacketSha256&&packet?.combinedAccounting===undefined&&!packet?.stages?.some((s:any)=>s?.combinedPhysical!==undefined),'frozen tour packet required')
 const {firstSource,stages,initialResources}=packet
 const integrated=packet.integratedWeather===true
 req(packet.integratedWeather===undefined||integrated,'explicit integrated weather mode required')
 if(integrated)req(['firstSource,initialResources,integratedWeather,provenance,stages','energyBinding,firstSource,initialResources,integratedWeather,provenance,stages'].includes(Object.keys(packet).sort().join(','))&&
  packet.mixedTerrain===undefined&&packet.individualEquipmentWear===undefined&&packet.mechanicalBinding===undefined&&packet.wearProtectionBinding===undefined&&packet.clothingBinding===undefined,
  'integrated weather tour excludes mixed terrain, equipment, mechanical and clothing packages')
 const mixed=packet.mixedTerrain===true
 req(packet.mixedTerrain===undefined||mixed,'explicit mixed terrain mode required')
 if(mixed)req(packet.individualEquipmentWear===true&&packet.mechanicalBinding&&packet.energyBinding?.mode==='archived_consumable_fallback_v1'&&packet.wearProtectionBinding&&packet.clothingBinding,'complete mixed preparation required')
 req(packet.clothingBinding===undefined||packet.clothingBinding&&Array.isArray(packet.clothingBinding.units)&&Array.isArray(packet.clothingBinding.medicalCenters),'explicit clothing binding required')
 req(packet.wearProtectionBinding===undefined||packet.individualEquipmentWear===true&&packet.mechanicalBinding,'wear protection requires individual equipment wear')
 req(packet.individualEquipmentWear===undefined||packet.individualEquipmentWear===true&&packet.mechanicalBinding,'individual wear requires explicit mechanical binding')
 req(Array.isArray(stages)&&stages.length>=3&&stages.length<=21&&uniq(stages,s=>s.input.stageId)&&uniq(stages,s=>s.runId)&&uniq(stages,s=>s.input.seed),'distinct 3–21 stages required')
 req(firstSource.stageNumber===1&&firstSource.stageId===stages[0].input.stageId&&firstSource.runId===stages[0].runId&&firstSource.date===stages[0].date&&firstSource.difficultyCategory===stages[0].difficultyCategory,'first stage mismatch')
 const original=stages[0].input,raceId=original.raceId
 req(stages.every((s,i)=>uuid(s.runId)&&uuid(s.input.stageId)&&s.input.raceId===raceId&&s.weatherCancelled===false&&s.input.orders.length===0&&s.input.stageFormat==='road_race'&&Number.isInteger(s.difficultyCategory)&&s.difficultyCategory>=1&&s.difficultyCategory<=5&&carryoverDigest(s.input.riders)===carryoverDigest(original.riders)&&carryoverDigest(s.input.teams)===carryoverDigest(original.teams)&&(!i||day(s.date)-day(stages[i-1].date)>=1&&day(s.date)-day(stages[i-1].date)<=7)),'tour scope or schedule mismatch')
 const schedule=stages.map((s,i)=>({stageId:s.input.stageId,stageNumber:i+1,runId:s.runId,date:s.date,weatherCancelled:false}))
 const scheduleSha256=carryoverDigest(schedule)
 req(uniq(initialResources,key)&&initialResources.length>0,'explicit resources required')
 let resources=initialResources.map(resourceState).sort((a,b)=>key(a).localeCompare(key(b)))
 req(resources.every(r=>original.teams.some(t=>t.teamId===r.teamId)),'unknown resource team')
 let prior:any=null,gc:any[]=[],reports:any[]=[]
 const seenIncidents=new Set<string>()
 for(const [index,stage] of stages.entries()){
  const {input,context,policy,runId,date,difficultyCategory}=stage
  req(stage.physicalWeather===undefined||mixed,'physical weather requires mixed tour preparation')
  if(integrated)req(stage.physicalWeather===undefined&&stage.integratedWeather&&['static_exact','dynamic','crosswind','echelon'].includes(stage.integratedWeather.mode)&&
   Object.keys(stage).sort().join(',')==='context,date,difficultyCategory,input,integratedWeather,modifierRows,policy,recovery,resourceRequests,runId,weatherCancelled'&&
   Object.keys(stage.integratedWeather).sort().join(',')===({static_exact:'mode,repairs,weather',dynamic:'fatigueAggregationPolicy,intervals,mode,openingWeather,repairs',
    crosswind:'intervals,mode,openingWeather,policy',echelon:'echelon,intervals,mode,openingWeather,policy'} as any)[stage.integratedWeather.mode],
   'one recognized, exclusive integrated weather mode required per stage')
  else req(stage.integratedWeather===undefined,'integrated weather requires explicit tour opt-in')
  const weather=stage.physicalWeather===undefined?undefined:resolvePreparedPhysicalWeather(input,context,stage.physicalWeather)
  if(weather)req(stage.clothingTemperatureC===weather.weather.averageTemperatureC,'physical and clothing temperature mismatch')
  const natural=mixed&&['hilly','mountain'].includes(context.terrainType)
  if(mixed){req(['flat','hilly','mountain'].includes(context.terrainType)&&calculateStageProfileCategory(input).category===context.terrainType,'mixed stage terrain mismatch');req(!natural||!policy.flatFinish&&!context.flatSprint,'nonflat sprint policy unsupported');req(Array.isArray(stage.equipmentPerformanceRows),'complete mixed equipment rows required')}
  const stageId=input.stageId,scope={race_id:raceId,stage_id:stageId}
  let source=firstSource
  const nights:any[]=[]
  if(index){
   const gap=day(date)-day(prior.date)
   req(uniq(stage.recovery,r=>r.riderId+'|'+r.date)&&stage.recovery.length===gap*prior.riders.length,'complete daily recovery schedule required')
   const riderRows=firstSource.riderRows.map(r=>{
    const old=prior.riders.find(x=>x.riderId===r.rider_id)
    let fatigue=old.persistedFatigue
    for(let j=1;j<=gap;j++){
     const d=new Date(Date.parse(prior.date)+j*86400000).toISOString().slice(0,10)
     const config=stage.recovery.find(n=>n.riderId===r.rider_id&&n.date===d)
     req(config,'missing dated recovery input')
     const rec={...config,provenance:P,raceId,previousStageId:prior.stageId,stageId,date:d,previousStageFatigueApplied:true,dailyRecoveryReceiptVerified:true,fatigueAfterStage:fatigue,recovery:r.recovery,morale:r.morale}
     const effect=reviewOfficialRaceNight(rec)
     nights.push({...rec});fatigue=effect.fatigue
    }
    return {...r,...scope,fatigue_before_stage:fatigue,fatigue,start_stamina:null,availability_status:old.availabilityStatus}
   })
   source={...firstSource,stageId,runId,date,stageNumber:index+1,difficultyCategory,prior,expectedPriorSha256:carryoverDigest(prior),recoveryReceipts:nights,riderRows,
    participants:firstSource.participants.map(p=>({...p,...scope,selection_blocked:prior.riders.find(r=>r.riderId===p.rider_id).selectionBlocked})),modifierRows:stage.modifierRows}
  }else req(Array.isArray(stage.recovery)&&stage.recovery.length===0&&carryoverDigest(stage.modifierRows)===carryoverDigest(firstSource.modifierRows),'unexpected first stage recovery or preparation')
  const expectedSourceSha256=carryoverDigest(source)
  const bound=(index?bindTourStageReadiness:bindLegacyReadiness)({source,expectedSourceSha256,input})
  const ready=bound.receipt,starters=ready.rows.filter(r=>r.startStatus==='starter'),ids=new Set(starters.map(r=>r.riderId))
  req(starters.length>=2,'fewer than two starters outside review scope')
  const clothingEvidence=packet.clothingBinding?{provenance:P,stageId,date,resources,requests:stage.resourceRequests,units:packet.clothingBinding.units,medicalCenters:packet.clothingBinding.medicalCenters,plans:stage.clothingPlans,hashWitnesses:stage.clothingHashWitnesses,weather:{temperatureC:stage.clothingTemperatureC,rainChancePct:context.rainProbabilityPct,precipitationMm:context.precipitationMm,condition:context.weatherCondition}}:null
  const clothingAllocation=clothingEvidence?resolveClothingAllocation({evidence:clothingEvidence,expectedEvidenceSha256:carryoverDigest(clothingEvidence),ready}):null
  const initial=createInitialState(bound.input)
  req(Object.keys(initial.riders).length===ids.size&&starters.every(r=>initial.riders[r.riderId].energy===r.condition.startingEnergy&&carryoverDigest(initial.riders[r.riderId].startingCondition)===carryoverDigest(r.condition)),'initial physical readiness mismatch')
  req(uniq(context.plans,p=>p.riderId)&&context.plans.length===ready.rows.length&&ready.rows.every(r=>context.plans.some(p=>p.riderId===r.riderId)),'complete original plans required')
  const effectiveContext={...context,plans:context.plans.filter(p=>ids.has(p.riderId)),gcStandings:gc.filter(r=>ids.has(r.riderId)).map(r=>({riderId:r.riderId,rank:r.rank}))}
  const mechanicalEvidence=packet.mechanicalBinding?{provenance:P,stageId,date,resources,requests:stage.resourceRequests,setups:packet.mechanicalBinding.setups,supports:packet.mechanicalBinding.supports}:null
  const energyEvidence=packet.energyBinding?{provenance:P,stageId,resources,requests:stage.resourceRequests,supplies:packet.energyBinding.supplies,...(packet.energyBinding.mode===undefined?{}:{mode:packet.energyBinding.mode})}:null
  const performanceEvidence=stage.equipmentPerformanceRows?{provenance:P,stageId,...(natural?{terrainProfile:context.terrainType}:{}),rows:stage.equipmentPerformanceRows}:null
  let prefix:any,finish:any,energyMultipliers:any,naturalReport:any=null,integratedReceipt:any=null,integratedStageEvidence:any=null,integratedWorkloadAudit:any=null,integratedMode:string|undefined
  if(natural){
   const naturalPacket={provenance:P,input,source,context:effectiveContext,preparation:{mechanical:mechanicalEvidence,energy:energyEvidence,performance:performanceEvidence},...(weather?{physicalWeather:weather.weather}:{})}
   const n=reviewHistoricalNaturalTerrain({packet:naturalPacket,expectedPacketSha256:carryoverDigest(naturalPacket)})
   const resolved=n.preparation!
   energyMultipliers=Object.fromEntries(resolved.supply.rows.map(r=>[r.riderId,r.roadEnergyMultiplier]))
   prefix={trace:n.trace,applications:n.applications.map(a=>({...a,kind:n.trace.incidents.find(e=>e.incident.incidentId===a.incidentId).incident.kind})),observations:n.observations,observationSha256:n.observationsSha256,resourceMechanical:resolved.mechanical,resourceEnergy:resolved.supply,equipmentPerformance:resolved.equipment,selectedCheckpoints:n.selectedCheckpoints,energyAudit:[]}
   finish={state:n.finalState,classification:n.classification,classificationSha256:n.classificationSha256,official:false,ticks:n.ticks.map(t=>({state:t.state,crossings:t.finishDetection.candidates,energy:t.appliedEnergy.applications}))}
   naturalReport={naturalTransitions:n.observations.flatMap(o=>o.transitions),contacts:n.observations.flatMap(o=>o.contacts),physicalRunner:'calibrated_historical_natural'}
  }else if(integrated){
   const mode=stage.integratedWeather.mode,iw=stage.integratedWeather
   integratedMode=mode
   const supplyEvidence=energyEvidence
   const supplyReview=supplyEvidence?resolveResourceEnergyReview({evidence:supplyEvidence,expectedEvidenceSha256:carryoverDigest(supplyEvidence),ready}):null
   if(!supplyReview)req(ready.rows.every((r:any)=>{const m=r.preparation.modifiers;return !m||m.inStageEnergyCostMultiplier===1&&m.postStageFatigueMultiplier===1&&m.postStageRecoveryBonusPoints>=0&&m.postStageRecoveryBonusPoints<=8&&m.supplyStagePerformancePct===0}),
    'integrated physical stages require neutral preparation or audited supply-energy evidence')
    energyMultipliers=supplyReview?Object.fromEntries(supplyReview.rows.map((r:any)=>[r.riderId,r.roadEnergyMultiplier])):Object.fromEntries(input.riders.map((r:any)=>[r.riderId,1]))
   const supply=energyMultipliers
   const base={provenance:P,input:bound.input,openingWeather:iw.openingWeather,intervals:iw.intervals,supply}
   if(mode==='static_exact'){
    req(Object.keys(iw).sort().join(',')==='mode,repairs,weather'&&iw.weather&&Array.isArray(iw.repairs),'exact static weather package required')
    const stageEvidence:ExactStageEvidence={provenance:P,input:bound.input,weather:iw.weather,repairs:iw.repairs,supply}
    const sha=carryoverDigest(stageEvidence),run=runFrozenExactStage(stageEvidence,sha)
    integratedReceipt=run.finish;finish=run.finish
    integratedStageEvidence={mode:'exact',stage:stageEvidence,expectedSha256:sha,receipt:finish}
    prefix={trace:{incidents:[]},applications:[],observations:[],observationSha256:carryoverDigest([]),resourceEnergy:supplyReview,energyAudit:[]}
    const exactPrepared=run.prepared
    // Keep the verified prepared weather available to the once-only post-stage policy below.
    prefix.integratedFatigueMultiplier=exactPrepared.effects.fatigueGainMultiplier
    prefix.integratedFatiguePolicy={id:'static_exact_prepared_weather_v1',observedSliceCount:finish.ticks.reduce((n:number,t:any)=>n+t.exactCourseWind.groups.reduce((m:number,g:any)=>m+g.movement.slices.length,0),0),multiplier:exactPrepared.effects.fatigueGainMultiplier}
   }else if(mode==='dynamic'){
    req(Object.keys(iw).sort().join(',')==='fatigueAggregationPolicy,intervals,mode,openingWeather,repairs'&&iw.fatigueAggregationPolicy==='max_observed_canonical_slice_fatigue_gain_multiplier_v1'&&Array.isArray(iw.repairs),'explicit dynamic fatigue aggregation and controlled repairs required')
    const stageEvidence:DynamicStageEvidence={...base,repairs:iw.repairs}
    const sha=carryoverDigest(stageEvidence),receipt=reviewDynamicWeatherStage(stageEvidence,sha)
    integratedReceipt=receipt;finish=receipt;integratedStageEvidence={mode,stage:stageEvidence,expectedSha256:sha,receipt}
    integratedWorkloadAudit=auditIntegratedPhysicalWorkload({mode,evidence:stageEvidence,receipt})
    const observed=receipt.ticks.flatMap((t:any)=>t.exactCourseWind?.groups.flatMap((g:any)=>g.movement.slices.map((s:any)=>s.weather?.fatigueMultiplier).filter((x:any)=>typeof x==='number'))??[])
    req(observed.length>0&&observed.every((x:number)=>Number.isFinite(x)&&x>=0.5&&x<=2),'dynamic stage fatigue observations missing')
    prefix={trace:{incidents:[]},applications:[],observations:[],observationSha256:carryoverDigest([]),resourceEnergy:supplyReview,energyAudit:[],integratedFatigueMultiplier:Math.max(...observed),integratedFatiguePolicy:{id:iw.fatigueAggregationPolicy,observedSliceCount:observed.length,maximumObservedMultiplier:Math.max(...observed)}}
   }else{
    req(Object.keys(iw).sort().join(',')===(mode==='echelon'?'echelon,intervals,mode,openingWeather,policy':'intervals,mode,openingWeather,policy'),'invalid crosswind stage evidence')
    const stageEvidence:CrosswindStageEvidence|CrosswindEchelonStageEvidence={...base,policy:iw.policy,...(mode==='echelon'?{echelon:iw.echelon}:{})} as CrosswindStageEvidence|CrosswindEchelonStageEvidence
    const sha=carryoverDigest(stageEvidence),receipt=mode==='echelon'?reviewCrosswindEchelonStage(stageEvidence as CrosswindEchelonStageEvidence,sha):reviewCrosswindSeparationStage(stageEvidence as CrosswindStageEvidence,sha)
    integratedReceipt=receipt;finish={state:receipt.state,classification:receipt.classification,classificationSha256:receipt.classificationSha256,ticks:receipt.ticks,official:false}
    integratedStageEvidence={mode,stage:stageEvidence,expectedSha256:sha,receipt}
    integratedWorkloadAudit=auditIntegratedPhysicalWorkload({mode,evidence:stageEvidence,receipt})
    prefix={trace:{incidents:[]},applications:[],observations:[],observationSha256:carryoverDigest([]),resourceEnergy:supplyReview,energyAudit:[],integratedFatigueMultiplier:1,integratedFatiguePolicy:{id:'clear_crosswind_stage_neutral_fatigue_v1',observedSliceCount:receipt.ticks.length,maximumObservedMultiplier:1}}
   }
  }else{
   prefix=(index?captureTourStageFinishPrefix:captureAutomaticOverlappingFinishPrefix)({input,source,expectedSourceSha256,context:effectiveContext,expectedContextSha256:carryoverDigest(effectiveContext),...(weather?{physicalWeather:weather.weather,expectedPhysicalWeatherSha256:carryoverDigest(weather.weather)}:{}),...(mechanicalEvidence?{resourceMechanicalEvidence:mechanicalEvidence,expectedResourceMechanicalSha256:carryoverDigest(mechanicalEvidence)}:{}),...(energyEvidence?{resourceEnergyEvidence:energyEvidence,expectedResourceEnergySha256:carryoverDigest(energyEvidence)}:{}),...(performanceEvidence?{equipmentPerformanceEvidence:performanceEvidence,expectedEquipmentPerformanceSha256:carryoverDigest(performanceEvidence)}:{})})
  const p=prefix.finishPrefix!
  req(prefix.trace.stopReason==='pre_finish_boundary'&&p.handled===prefix.trace.incidents.length,'stage must reach fully applied finish prefix: '+(index+1)+' '+prefix.trace.stopReason)
  const targetId=p.targetId??Object.values(prefix.finalState.groups).find((g:any)=>g.active&&g.groupType==='peloton')?.groupId
  req(targetId,'missing physical target')
   energyMultipliers=prefix.resourceEnergy?Object.fromEntries(prefix.resourceEnergy.rows.map(r=>[r.riderId,r.roadEnergyMultiplier])):undefined
   finish=finishPhysicalIncidentStage(prefix.finalState,p.episodes,targetId,1440,energyMultipliers,prefix.equipmentPerformance?.adjustments,false,weather)
  }
  const evidence=integratedStageEvidence?.mode==='exact'?exactOpeningIncidents(integratedStageEvidence.stage):integratedStageEvidence?.mode==='dynamic'?exactOpeningIncidents({
   provenance:P,input:integratedStageEvidence.stage.input,weather:integratedStageEvidence.stage.openingWeather,
   repairs:integratedStageEvidence.stage.repairs,supply:integratedStageEvidence.stage.supply,
  }):prefix.trace.incidents.flatMap(e=>{
   const obs=prefix.observations.find(o=>o.raceSecond===e.raceSecond),group=obs?.tick.groups.find(g=>natural?e.incident.affectedRiderIds.every(id=>g.riderIds.includes(id)):g.displayCode==='P')
   req(group&&!seenIncidents.has(e.incident.incidentId),'missing incident source or previous-stage replay')
   seenIncidents.add(e.incident.incidentId)
   return e.incident.affectedRiderIds.map(riderId=>({incidentId:e.incident.incidentId,riderId,kind:e.incident.kind,km:e.kmFromStart,sourceGroupRiderIds:group.riderIds,affectedRiderIds:e.incident.affectedRiderIds}))
  })
  const sporting=reviewSportingClassification({finish,policy,incidents:evidence,expectedPolicySha256:carryoverDigest(policy),expectedIncidentsSha256:carryoverDigest(evidence),
   ...(integratedStageEvidence?.mode==='exact'?{exactEvidence:{stage:integratedStageEvidence.stage,expectedSha256:integratedStageEvidence.expectedSha256}}:{}),
   ...(integratedStageEvidence&&integratedStageEvidence.mode!=='exact'?{integratedEvidence:{...integratedStageEvidence,workloadAudit:integratedWorkloadAudit}}:{})})
  const rows=[...sporting.rows,...ready.rows.filter(r=>!ids.has(r.riderId)).map(r=>({riderId:r.riderId,teamId:r.teamId,status:'dns',physicalRank:null,physicalElapsedSeconds:null,sportingRank:null,sportingElapsedSeconds:null,sportingGapSeconds:null,protectionIncidentId:null,energy:null}))]
  req(uniq(rows,r=>r.riderId)&&rows.length===ready.rows.length&&Object.keys(finish.state.riders).length===ids.size&&prefix.applications.every(a=>ids.has(a.riderId)),'physical roster coverage mismatch')
  const priorExposures=prior?.clothingExposure?.receipt.history??[]
  const clothingExposure=clothingEvidence?reviewClothingExposure({evidence:clothingEvidence,expectedEvidenceSha256:carryoverDigest(clothingEvidence),ready,finish,priorExposures,expectedPriorExposuresSha256:carryoverDigest(priorExposures)}):null
  if(clothingExposure)req(carryoverDigest(clothingExposure.receipt.allocation)===carryoverDigest(clothingAllocation),'clothing allocation changed after start')
  const riders=ready.rows.map(r=>{
   const row=rows.find(x=>x.riderId===r.riderId)!,old=prior?.riders.find(x=>x.riderId===r.riderId)
   const started=ids.has(r.riderId),actual=finish.state.riders[r.riderId]
   req(started===Boolean(actual)&&(!old||old.status==='finished'||!started),'permanent withdrawal violated')
   const history=prefix.applications.filter(a=>a.riderId===r.riderId).map(a=>{
    const h=prefix.trace.incidents.find(e=>e.incident.incidentId===a.incidentId)?.incident.handoffs.find(h=>h.riderId===r.riderId)
    req(h&&h.teamId===r.teamId&&h.statusImpact===a.statusImpact,'incident handoff mismatch')
    return {incidentId:a.incidentId,kind:a.kind,healthOutcome:h.healthOutcome,appliedLoss:a.beforeEnergy-a.afterEnergy}
   })
   const energy=started?(row.energy?.partialTickEnergy??actual.energy):0
   req(bounded(energy)&&(!started||energy>=actual.energy-1e-8&&energy<=r.condition.startingEnergy+1e-8),'invalid corrected energy')
   const mods=r.preparation.modifiers
   const supply=prefix.resourceEnergy?.rows.find(x=>x.riderId===r.riderId)
   const stageFatigue=integrated?Math.max(.75,Math.min(1.35,(supply?.postStageFatigueMultiplier??1)*(prefix.integratedFatigueMultiplier??1))):weather&&started?combinedPreparedWeatherFatigue(supply?.postStageFatigueMultiplier??1,weather):supply?.postStageFatigueMultiplier??mods?.postStageFatigueMultiplier??1
   const integratedRepair=integratedStageEvidence&&started?integratedStageEvidence.stage.repairs?.find((x:any)=>x.riderId===r.riderId):undefined
   const integratedRepairLoss=integratedRepair?Math.min(r.condition.startingEnergy,integratedRepair.energyLossPoints):0
   const supplyAllocation=prefix.resourceEnergy?.allocations?.some((x:any)=>x.teamId===r.teamId&&x.available===true)??false
   const recoveryBonus=supplyAllocation?supply?.postStageRecoveryBonusPoints??0:mods?.postStageRecoveryBonusPoints??0
   const incidentEvidence=[...history.map(h=>({incidentId:h.incidentId,incidentType:h.kind})),...(integratedRepair?[{incidentId:'opening-mechanical:'+r.riderId,incidentType:'technical_incident'}]:[])]
   // The physical runner already debited repair energy. Feed its net terminal
   // reserve to the historical fatigue formula and retain the debit separately.
   const workload={provenance:P,completeWorkloadEvidence:true,riderId:r.riderId,teamId:r.teamId,status:row.status,eligibleToStart:started,effectiveFatigueBeforeStage:r.condition.fatigueBeforeStage,startEnergy:started?r.condition.startingEnergy:0,rawFinishEnergy:energy,incidentEnergyLoss:0,additionalPointEnergyCost:0,distanceKm:input.distanceKm,difficultyCategory,postStageFatigueMultiplier:stageFatigue,postStageRecoveryBonusPoints:recoveryBonus,recoverySkill:r.recoverySkill,morale:r.condition.morale,preparationIncidentRiskMultiplier:mods?.incidentRiskMultiplier??1,incidents:incidentEvidence,breakawaySegments:[]}
   const effect=originalPostStageFatigueReview(workload)
   req(!started||Math.abs(effect.finishEnergy-energy)<1e-6,'historical workload terminal reserve differs from the physical finish')
   const injuries=history.filter(h=>h.healthOutcome.injuryOccurred).map(h=>({incidentId:h.incidentId,...h.healthOutcome}))
   const selectionBlocked=(old?.selectionBlocked??source.participants.find(p=>p.rider_id===r.riderId).selection_blocked)||history.some(h=>h.healthOutcome.selectionBlockedAfterStage)
   const availabilityStatus=selectionBlocked?'injured':injuries.length?'not_fully_fit':r.condition.availabilityStatus
   return {riderId:r.riderId,teamId:r.teamId,status:row.status,persistedFatigue:started?Math.round(effect.fatigueAfterStage):r.condition.fatigueBeforeStage,availabilityStatus,selectionBlocked,withdrawal:old?.withdrawal??(row.status!=='finished'?{stageId,status:row.status}:null),injuries:[...(old?.injuries??[]),...injuries],workload,effect,energyAudit:{fullTickEnergy:actual?.energy??0,correctedEnergy:energy,alreadyAppliedIncidentLoss:history.reduce((n,h)=>n+h.appliedLoss,0)+integratedRepairLoss,...(integrated?{appliedIncidentEnergyLoss:integratedRepairLoss}:{}),additionalIncidentDeduction:0}}
  })
  req(uniq(stage.resourceRequests,key)&&stage.resourceRequests.length===resources.length,'complete resource requests required')
  const protectionEvidence=packet.wearProtectionBinding?{provenance:P,stageId,date,resources,requests:stage.resourceRequests,assets:packet.wearProtectionBinding.assets}:null
  const individualWear=packet.individualEquipmentWear===true?reviewIndividualEquipmentWear({finish,ready,mechanicalEvidence,expectedMechanicalSha256:carryoverDigest(mechanicalEvidence),sportingRows:rows,...(protectionEvidence?{protectionEvidence,expectedProtectionSha256:carryoverDigest(protectionEvidence)}:{})}):null
  const activeTeams=new Set(starters.map(r=>r.teamId))
  const resourceRows=resources.map(before=>{
   const request=stage.resourceRequests.find(r=>key(r)===key(before))
   req(request&&Object.keys(request).every(k=>['resourceType','resourceId','selectedQuantity','selectedStageUses','conditionLossPerRaceDay'].includes(k)),'invalid resource request')
   for(const k of ['selectedQuantity','selectedStageUses','conditionLossPerRaceDay'])req(typeof request[k]==='number'&&Number.isFinite(request[k])&&request[k]>=0,'explicit resource request values required')
   req(before.quantity!==null||request.selectedQuantity===0,'quantity request without stock')
   req(before.stageUsesRemaining!==null||request.selectedStageUses===0,'durable request without stock')
  if(integrated){
   req(request.conditionLossPerRaceDay===0,'integrated stages do not apply equipment or asset wear')
   if(before.resourceType==='supply'){
    const allocation=prefix.resourceEnergy?.allocations?.find((x:any)=>x.resourceId===before.resourceId&&x.teamId===before.teamId)
    const usable=allocation?(Number.isFinite(allocation.usableQuantity)?allocation.usableQuantity:allocation.available?allocation.requestedQuantity:0):0
    req(request.selectedStageUses===0&&(allocation||request.selectedQuantity===0)&&usable<=request.selectedQuantity,
     'integrated supply request must bind to its audited usable allocation')
   }else req(request.selectedQuantity===0&&request.selectedStageUses===0,
    'integrated equipment and durable assets are continuity-only; their performance and depletion are unsupported')
  }
   req(before.lastUsedDate===null||day(before.lastUsedDate)<=day(date),'future durable use date')
   req(before.lastUsedDate!==date||request.selectedStageUses===0,'duplicate daily durable use')
   if(individualWear&&before.resourceType==='equipment'){
    const w=individualWear.receipt.rows.find(r=>r.resourceId===before.resourceId)
    req(w&&carryoverDigest(w.before)===carryoverDigest(before),'individual wear opening ledger mismatch')
    return {before,after:resourceState(w.after),effect:w.effect}
   }
   const jacket=clothingAllocation?.units.find(u=>u.resourceId===before.resourceId&&before.resourceType==='supply')
   if(jacket&&!jacket.used)return {before,after:before,effect:null}
   if(!activeTeams.has(before.teamId)){req(request.selectedQuantity===0&&request.selectedStageUses===0,'inactive team cannot consume resources');return {before,after:before,effect:null}}
   let quantity=request.selectedQuantity,uses=request.selectedStageUses
   if(integrated&&before.resourceType==='supply'){
    const allocation=prefix.resourceEnergy?.allocations?.find((x:any)=>x.resourceId===before.resourceId&&x.teamId===before.teamId)
    quantity=allocation?(Number.isFinite(allocation.usableQuantity)?allocation.usableQuantity:allocation.available?allocation.requestedQuantity:0):0
    uses=0
   }else if(integrated){quantity=0;uses=0}
   if(mixed){
    if(before.resourceType==='asset'){
     const m=prefix.resourceMechanical.supportRows.find(x=>x.resourceId===before.resourceId),w=individualWear?.receipt.wearProtection?.assets.find(x=>x.resourceId===before.resourceId)
     req(m||w,'unbound mixed asset');if(m&&w)req(m.available===w.available,'shared mixed asset allocation mismatch')
     req(quantity===0,'asset quantity unsupported');uses=m?.available||w?.available?1:0
    }else{
     const a=prefix.resourceEnergy.allocations.find(x=>x.resourceId===before.resourceId)
     req(Boolean(a)!==Boolean(jacket),'mixed supply must have exactly one allocation type')
     quantity=a?.usableQuantity??0;uses=jacket?.used?1:0
    }
    req(quantity<=request.selectedQuantity&&uses<=request.selectedStageUses,'mixed allocation exceeds request')
    if(!quantity&&!uses)return {before,after:before,effect:null}
   }
   const engine={resourceType:before.resourceType,resourceId:before.resourceId,teamId:before.teamId,selectedQuantity:quantity,selectedStageUses:uses,conditionLossPerRaceDay:request.conditionLossPerRaceDay}
   for(const k of ['quantity','stageUsesRemaining','maxStageUses','condition'])if(before[k]!==null)engine[k]=before[k]
   const effect=originalPhase9ResourceReview({provenance:P,completeResourceEvidence:true,distanceKm:input.distanceKm,resources:[engine]}).rows[0]
   if(integrated&&before.resourceType==='supply')req(effect.quantityUsed===quantity,'integrated inventory debit differs from audited usable supply allocation')
   const after=resourceState({...before,quantity:effect.quantityAfter??before.quantity,stageUsesRemaining:effect.stageUsesAfter??before.stageUsesRemaining,condition:effect.conditionAfter??before.condition,lastUsedDate:(effect.stageUsesUsed??0)>0?date:before.lastUsedDate})
   if(jacket)req(after.stageUsesRemaining===jacket.closingUses&&after.lastUsedDate===date,'jacket closing ledger mismatch')
   return {before,after,effect}
  })
  resources=resourceRows.map(r=>r.after)
  const previousGc=new Map(gc.map(r=>[r.riderId,r]))
  gc=rows.filter(r=>r.status==='finished'&&(!index||previousGc.has(r.riderId))).map(r=>{
   const old=previousGc.get(r.riderId)
   return {riderId:r.riderId,teamId:r.teamId,totalTimeSeconds:(old?.totalTimeSeconds??0)+r.sportingElapsedSeconds!,rankSum:(old?.rankSum??0)+r.sportingRank!}
  }).sort((a,b)=>a.totalTimeSeconds-b.totalTimeSeconds||a.rankSum-b.rankSum||a.riderId.localeCompare(b.riderId)).map((r,i,all)=>({...r,rank:i+1,gapSeconds:r.totalTimeSeconds-all[0].totalTimeSeconds}))
  req(gc.length>0,'no cumulative finishers')
  const receipt={version:'043AH_tour_stage_receipt_v1',provenance:P,raceId,stageId,stageNumber:index+1,runId,date,scheduleSha256,priorSha256:prior?carryoverDigest(prior):null,runHistory:[...(prior?.runHistory??[]),runId],riders,resources:resourceRows,gc,...(integrated?{integratedWeatherMode:integratedMode,integratedPhysicalEvidenceSha256:integratedStageEvidence.expectedSha256,integratedPhysicalReceiptSha256:carryoverDigest(integratedReceipt),integratedPhysicalTickCount:finish.ticks.length,integratedFatiguePolicy:prefix.integratedFatiguePolicy,...(integratedWorkloadAudit?{integratedWorkloadAuditSha256:carryoverDigest(integratedWorkloadAudit)}:{})}:{}),...(individualWear?{individualEquipmentWear:individualWear}:{}),...(clothingExposure?{clothingExposure}:{}),...(weather?{physicalWeather:weather,physicalWeatherApplied:!weather.neutral}:{}),...flags()}
  reports.push({stageId,stageNumber:index+1,...(integrated?{integratedWeatherMode:integratedMode,integratedWeatherTimeline:finish.weatherTimeline??[],integratedPhysicalTickCount:finish.ticks.length,integratedEvents:integratedReceipt.events??integratedReceipt.episodes??[],integratedEchelonTickCount:integratedReceipt.echelonTicks?.length??0}:{}),...(weather?{physicalWeather:weather,physicalWeatherApplied:!weather.neutral}:{}),...(mixed?{terrainType:context.terrainType,physicalRunner:natural?'calibrated_historical_natural':'accepted_flat',...(naturalReport??{})}:{}),ready,readinessSha256:bound.readinessSha256,recoveryReceipts:nights,initialRiders:starters.map(r=>({riderId:r.riderId,energy:initial.riders[r.riderId].energy,condition:initial.riders[r.riderId].startingCondition})),initialTeams:initial.input.teams,physicalCompleted:finish.state.completed,physicalClassification:finish.classification,physicalClassificationSha256:finish.classificationSha256,sportingRows:rows,incidentIds:prefix.trace.incidents.map(e=>e.incident.incidentId),applications:prefix.applications,observationSha256:prefix.observationSha256,...(performanceEvidence?{equipmentPerformance:prefix.equipmentPerformance,...(natural?{}:{baselineWinnerTimeSeconds:prefix.baselineWinnerTimeSeconds}),openingPhysicalObservation:prefix.observations[0]}:{}),...(mechanicalEvidence?{resourceMechanical:prefix.resourceMechanical,mechanicalCheckpoints:prefix.selectedCheckpoints}:{}),...(energyEvidence?{resourceEnergy:prefix.resourceEnergy,physicalEnergyAudit:[...prefix.energyAudit,...finish.ticks.flatMap(t=>t.energy.map(a=>({raceSecond:t.state.raceSecond,riderId:a.riderId,previousEnergy:a.previousEnergy,nextEnergy:a.nextEnergy,neutralCost:a.result.grossEnergyCost*a.result.efficiencyMultiplier,multiplier:energyMultipliers[a.riderId],...(weather&&!weather.neutral?{weatherMultiplier:a.experimentalWeatherEnergyMultiplier??weather.energyMultiplier,runtimeFatigueGain:a.runtimeFatigueGain??0,...(a.experimentalWeatherStartKm!==undefined?{weatherStartKm:a.experimentalWeatherStartKm}:{})}:{})})))],finishEnergyWitness:finish.ticks.flatMap(t=>t.crossings.map(c=>({riderId:c.riderId,crossingFraction:c.crossingFraction,energy:t.energy.find(a=>a.riderId===c.riderId)})))}:{}),receipt,receiptSha256:carryoverDigest(receipt)})
  prior=receipt
 }
 return {version:'043AH_multistage_physical_tour_v1',...(mixed?{mixedTerrain:true}:{}),schedule,scheduleSha256,packetSha256:expectedPacketSha256,stages:reports,gc,gcSha256:carryoverDigest(gc),finalReceiptSha256:carryoverDigest(prior),...flags()}
}

import {reviewCombinedAccountingTour} from './uranius-combined-multistage-accounting-review'

export function reviewCombinedMultistagePhysicalTour({packet,expectedPacketSha256,stageSink}:any):ReturnType<typeof reviewCombinedAccountingTour>{
 return reviewCombinedAccountingTour({packet,expectedPacketSha256,stageSink})
}
