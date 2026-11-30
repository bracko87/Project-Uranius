// Offline synthetic 043BF physical separation experiment. Never an authority path.
import {isDeepStrictEqual} from 'node:util'
import type {GroupState} from '../src/race-engine/domain/GroupState'
import type {SimulationState} from '../src/race-engine/domain/SimulationState'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {calculatePelotonBasePace} from '../src/race-engine/simulation/pelotonPace'
import {getStageTerrainSample} from '../src/race-engine/simulation/stageProfile'
import {calculateDirectionalWindEffects,weatherAtCourseKm} from '../src/race-engine/simulation/directionalWindEffects'
import {DynamicRaceWeather,type WeatherInterval} from '../src/race-engine/simulation/dynamicRaceWeather'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {physicalFinishTick} from './uranius-physical-incident-finish-review'
import {resolvePreparedPhysicalWeather} from './uranius-prepared-physical-weather-review'
import {carryoverDigest} from './uranius-multistage-carryover-review.mjs'
import {buildEchelonFormation,roadWidthAtCourseKm,validateEchelonReviewPolicy,validateRoadWidthSegments,type EchelonReviewPolicy,type RoadWidthSegment} from '../src/race-engine/simulation/echelonFormation'

export interface CrosswindReviewPolicy {
 provenance:'synthetic_review_fixture'
 minimumLateralWindKmh:number
 requiredExposureSeconds:number
 belowThresholdRecoverySecondsPerSecond:number
 minimumCapabilityGap:number
 minimumPaceDeficitKmh:number
 splitCooldownSeconds:number
 pursuitWindKmh:number
 maximumActiveGroups:number
}
export const DEFAULT_CROSSWIND_REVIEW_POLICY:Readonly<CrosswindReviewPolicy>=Object.freeze({
 provenance:'synthetic_review_fixture',minimumLateralWindKmh:25,requiredExposureSeconds:90,
 belowThresholdRecoverySecondsPerSecond:1,minimumCapabilityGap:5,minimumPaceDeficitKmh:.25,
 splitCooldownSeconds:120,pursuitWindKmh:15,maximumActiveGroups:32,
})
export type CrosswindStageEvidence={
 provenance:'synthetic_review_fixture';input:StageInput;openingWeather:StageWeatherInput;
 intervals:readonly WeatherInterval[];supply:Readonly<Record<string,number>>;policy:CrosswindReviewPolicy
}
export type CrosswindEchelonStageEvidence=CrosswindStageEvidence&{
 echelon:{roadWidthSegments:readonly RoadWidthSegment[];policy:EchelonReviewPolicy}
}
type ExposureWitness={fromSecond:number;toSecond:number;fromKm:number;toKm:number;snapshotId:string;crosswindKmh:number;creditedSeconds:number;
 positionId?:string;positionKind?:string;exposureRate?:number;shelterEnergyMultiplier?:number;row?:number;lane?:number;roadWidthMeters?:number;
 courseSegmentIndex?:number;lateralFromRightKmh?:number;groupId?:string}
type SeparationEvent={
 kind:'crosswind_separation';raceSecond:number;distanceKm:number;parentGroupId:string;newGroupId:string;
 riderId:string;exposureSeconds:number;thresholdSeconds:number;minimumLateralWindKmh:number;
 crosswindSlices:readonly ExposureWitness[];capabilityScore:number;groupMeanCapability:number;
 capabilityGap:number;groupBasePaceKmh:number;riderBasePaceKmh:number;paceDeficitKmh:number;
 membershipBefore:readonly string[];membershipAfter:Readonly<Record<string,readonly string[]>>;
 tickEnergyDebit:number;energyAfterTick:number;boundary:'tick_end';
}
type RejoinEvent={kind:'crosswind_physical_rejoin';raceSecond:number;sourceGroupId:string;targetGroupId:string;contactSecond:number;contactDistanceKm:number}
type EchelonRotationEvent={kind:'front_rider_rotation';reason:'initial'|'scheduled'|'group_topology'|'eligibility_change';raceSecond:number;groupId:string;
 rotationOrdinal:number;frontRiderId:string|null;eligibleRiderIds:readonly string[];rotationPoolRiderIds:readonly string[];rotationSlot:number;
 scheduledRotation:boolean;membershipChanged:boolean;eligibilityChanged:boolean}
type EchelonEnergyWitness={riderId:string;groupId:string;uncappedCost:number;reserveBefore:number;reserveAfter:number;energyDebit:number;
 slices:readonly {snapshotId:string;courseSegmentIndex:number;shelterEnergyMultiplier:number;grossCost:number;
  efficiencyMultiplier:number;weatherAndWindEnergyMultiplier:number;supplyMultiplier:number;uncappedCost:number}[]}
type EchelonTickReceipt={raceSecond:number;formations:readonly {snapshotId:string;courseSegmentIndex:number;groupId:string;groupStartKm:number;
 formation:ReturnType<typeof buildEchelonFormation>}[];
 rotationEvents:readonly EchelonRotationEvent[];energyByRider?:readonly EchelonEnergyWitness[];
 exposureByRider?:readonly {riderId:string;cumulativeExposureSeconds:number;trail:readonly ExposureWitness[]}[];
 roadWidthBoundary:'tick_start';weatherBoundary:'exact_snapshot'}
export type CrosswindStageReviewReceipt={version:string;evidenceSha256:string;inputSha256:string;policySha256:string;policy:CrosswindReviewPolicy;
 ticks:ReturnType<typeof physicalFinishTick>[];events:(SeparationEvent|RejoinEvent)[];
 classification:ReturnType<typeof physicalFinishTick>['results'][number][];classificationSha256:string;state:SimulationState;
 echelonPolicySha256?:string;roadWidthSha256?:string;echelonTicks?:readonly EchelonTickReceipt[];
 physicalClassificationComputed:boolean;official:boolean;hostedWriteAllowed:boolean;accountingAllowed:boolean;
 authoritativeSourceVerified:boolean;finalClassificationVerified:boolean}
function req(x:unknown,m:string):asserts x{if(!x)throw Error('043BF: '+m)}
const policyKeys='belowThresholdRecoverySecondsPerSecond,maximumActiveGroups,minimumCapabilityGap,minimumLateralWindKmh,minimumPaceDeficitKmh,provenance,pursuitWindKmh,requiredExposureSeconds,splitCooldownSeconds'
function validatePolicy(p:CrosswindReviewPolicy){
 req(p&&Object.keys(p).sort().join(',')===policyKeys&&p.provenance==='synthetic_review_fixture'&&
  Number.isFinite(p.minimumLateralWindKmh)&&p.minimumLateralWindKmh>=10&&p.minimumLateralWindKmh<=40&&
  Number.isFinite(p.requiredExposureSeconds)&&p.requiredExposureSeconds>=30&&p.requiredExposureSeconds<=600&&
  Number.isFinite(p.belowThresholdRecoverySecondsPerSecond)&&p.belowThresholdRecoverySecondsPerSecond>=0&&p.belowThresholdRecoverySecondsPerSecond<=2&&
  Number.isFinite(p.minimumCapabilityGap)&&p.minimumCapabilityGap>=1&&p.minimumCapabilityGap<=30&&
  Number.isFinite(p.minimumPaceDeficitKmh)&&p.minimumPaceDeficitKmh>=0&&p.minimumPaceDeficitKmh<=5&&
  Number.isFinite(p.splitCooldownSeconds)&&p.splitCooldownSeconds>=30&&p.splitCooldownSeconds<=900&&
  Number.isFinite(p.pursuitWindKmh)&&p.pursuitWindKmh>=0&&p.pursuitWindKmh<p.minimumLateralWindKmh&&
  Number.isInteger(p.maximumActiveGroups)&&p.maximumActiveGroups>=2&&p.maximumActiveGroups<=32,'invalid bounded crosswind review policy')
}
function currentLocalCrosswind(weather:StageWeatherInput,km:number){
 return calculateDirectionalWindEffects(weatherAtCourseKm(weather,km)).crosswindKmh
}
function splitRiders(state:SimulationState,group:GroupState,riderIds:readonly string[],newGroupId:string):SimulationState{
 const selected=new Set(riderIds),before=group.riderIds.slice().sort(),after=before.filter(id=>!selected.has(id))
 req(after.length>0&&selected.size===riderIds.length&&riderIds.length>0&&riderIds.every(id=>before.includes(id))&&!state.groups[newGroupId],
  'invalid crosswind membership transition')
 const newGroup:GroupState={groupId:newGroupId,groupType:'dropped',riderIds:[...riderIds].sort(),distanceKm:group.distanceKm,
  speedKmh:group.speedKmh,gapFromLeaderSeconds:group.gapFromLeaderSeconds,createdAtRaceSecond:state.raceSecond,
  createdAtKm:group.distanceKm,active:true}
 const riders={...state.riders}
 for(const riderId of riderIds)riders[riderId]={...riders[riderId],currentGroupId:newGroupId}
 return {...state,groups:{...state.groups,[group.groupId]:{...group,riderIds:after},[newGroupId]:newGroup},
  riders}
}
function paceFor(state:SimulationState,group:GroupState){
 const terrain=getStageTerrainSample(state.input,group.distanceKm)
 const riders=group.riderIds.map(id=>state.riders[id]).filter(r=>r?.stageStatus==='racing')
 return calculatePelotonBasePace({riders,experimentalTerrainGradientPercent:terrain.gradientPercent,
  minimumSpeedKmh:state.input.settings.minimumSpeedKmh,maximumSpeedKmh:state.input.settings.maximumSpeedKmh})
}

export function reviewCrosswindSeparationStage(evidence:CrosswindStageEvidence,expectedSha256:string){
 return runCrosswindStage(evidence,expectedSha256,false)
}
export type CrosswindEchelonStageReceipt=ReturnType<typeof runCrosswindStage>&{
 version:'043BG_echelon_formation_review_v1';echelonPolicySha256:string;roadWidthSha256:string;echelonTicks:readonly EchelonTickReceipt[]
}
export function reviewCrosswindEchelonStage(evidence:CrosswindEchelonStageEvidence,expectedSha256:string):CrosswindEchelonStageReceipt{
 return runCrosswindStage(evidence,expectedSha256,true) as CrosswindEchelonStageReceipt
}
function runCrosswindStage(evidence:CrosswindStageEvidence|CrosswindEchelonStageEvidence,expectedSha256:string,echelonMode:boolean):CrosswindStageReviewReceipt{
 req(evidence!==null&&typeof evidence==='object'&&!Array.isArray(evidence),'frozen synthetic input object required')
 const frozenEvidence=structuredClone(evidence)
 const echelonEvidence=echelonMode?(frozenEvidence as CrosswindEchelonStageEvidence).echelon:undefined
 if(echelonMode)req(echelonEvidence!==null&&typeof echelonEvidence==='object'&&!Array.isArray(echelonEvidence),
  'explicit valid echelon configuration required')
 req(frozenEvidence?.provenance==='synthetic_review_fixture'&&carryoverDigest(frozenEvidence)===expectedSha256&&
  Object.keys(frozenEvidence).sort().join(',')===(echelonMode?'echelon,input,intervals,openingWeather,policy,provenance,supply':'input,intervals,openingWeather,policy,provenance,supply'),
  'frozen synthetic input, supply and policy evidence required')
 const {input,openingWeather,intervals,supply,policy}=frozenEvidence
 validatePolicy(policy)
 if(echelonEvidence){
  req(Object.keys(echelonEvidence).sort().join(',')==='policy,roadWidthSegments'&&echelonEvidence.roadWidthSegments&&Array.isArray(echelonEvidence.roadWidthSegments),
   'frozen individual echelon geometry required')
  validateEchelonReviewPolicy(echelonEvidence.policy)
  validateRoadWidthSegments(echelonEvidence.roadWidthSegments,input.distanceKm)
  req(input.settings.tickSeconds>0,'invalid echelon tick duration')
 }
 req(input.stageFormat==='road_race'&&input.orders.length===0&&input.weather===undefined&&
  input.riders.length>=2&&input.riders.length<=200&&input.riders.every(r=>r.equipment===undefined)&&
  Object.keys(supply).length===input.riders.length&&input.riders.every(r=>Object.hasOwn(supply,r.riderId))&&
  openingWeather.source==='synthetic_review_fixture'&&openingWeather.authority==='stage_weather_snapshot'&&
  openingWeather.courseBearingSegments&&openingWeather.directionalWind,
  'unsupported crosswind review stage, preparation or roster')
 req(Array.isArray(intervals)&&intervals.every(i=>i.condition==='clear'&&i.precipitationMm===0&&i.averageTemperatureC===20),
  'crosswind separation package supports clear synthetic weather only')
 const timeline=new DynamicRaceWeather(openingWeather,input.distanceKm,intervals)
 const weather=resolvePreparedPhysicalWeather(input,{weatherCondition:openingWeather.condition,precipitationMm:0,
  weatherMultiplier:Math.min(2.5,Math.max(...openingWeather.courseBearingSegments.map(s=>
   calculateWeatherPerformanceEffects(openingWeather,s.fromKm).incidentProbabilityMultiplier)))},openingWeather)
 let state:SimulationState={...createInitialState(input),input:{...input,weather:openingWeather},weatherPerformanceEffectsEnabled:true}
 req(Object.values(state.groups).filter(g=>g.active).length===1&&Object.values(state.riders).every(r=>r.stageStatus==='racing'),
  'crosswind stage must start as one complete active peloton')
 const exposure=new Map<string,number>(),trail=new Map<string,ExposureWitness[]>(),cooldown=new Map<string,number>()
 const ticks:ReturnType<typeof physicalFinishTick>[]=[],events:(SeparationEvent|RejoinEvent)[]=[]
 const echelonTicks:EchelonTickReceipt[]=[],lastRotation=new Map<string,{ordinal:number;members:string;eligible:string}>()
 let nextGroupNumber=1
 while(!state.completed){
  req(ticks.length<1440,'crosswind race horizon exceeded')
  const targets:Record<string,string>={},groups={...state.groups},pursuits:Record<string,string>={}
  const trackedPhysicalGroupIds:string[]=[]
  for(const group of Object.values(state.groups).filter(g=>g.active).sort((a,b)=>a.groupId.localeCompare(b.groupId))){
   if(group.groupType!=='dropped'&&group.groupType!=='chase')continue
   trackedPhysicalGroupIds.push(group.groupId)
   const local=currentLocalCrosswind(timeline.intervals[timeline.indexAt(state.raceSecond)].weather,group.distanceKm)
   const target=local<=policy.pursuitWindKmh?Object.values(state.groups).filter(g=>g.active&&g.groupId!==group.groupId&&
    g.groupType!=='dropped'&&g.groupType!=='chase'&&g.distanceKm>group.distanceKm&&g.distanceKm<input.distanceKm)
    .sort((a,b)=>a.distanceKm-b.distanceKm||a.groupId.localeCompare(b.groupId))[0]:undefined
   if(target){
    targets[group.groupId]=target.groupId;groups[group.groupId]={...group,groupType:'chase'}
    for(const id of group.riderIds)pursuits[id]=target.groupId
   }else if(group.groupType==='chase')groups[group.groupId]={...group,groupType:'dropped'}
  }
  req(Object.keys(targets).length<=16,'unsupported crosswind pursuit network exceeds bound')
  const echelonAssignments:Record<string,Record<string,ReturnType<typeof buildEchelonFormation>['positions'][number]>>={}
  const echelonShelterByRider:Record<string,Record<string,number>>={}
  const echelonFormations:EchelonTickReceipt['formations'][number][]=[]
  const echelonRotationEvents:EchelonRotationEvent[]=[]
  if(echelonEvidence){
   const tickEnd=state.raceSecond+input.settings.tickSeconds
   const snapshots=[timeline.indexAt(state.raceSecond),...timeline.intervals.map((interval,index)=>({interval,index}))
    .filter(({interval})=>interval.fromSecond>state.raceSecond&&interval.fromSecond<tickEnd).map(({index})=>index)]
   const rotationOrdinal=Math.floor(state.raceSecond/echelonEvidence.policy.rotationDurationSeconds)
   for(const group of Object.values(state.groups).filter(g=>g.active).sort((a,b)=>a.groupId.localeCompare(b.groupId))){
    const members=group.riderIds.filter(id=>state.riders[id]?.stageStatus==='racing').slice().sort()
    if(!members.length)continue
    const width=roadWidthAtCourseKm(echelonEvidence.roadWidthSegments,group.distanceKm)
    const maximumReach=group.distanceKm+input.settings.maximumSpeedKmh*1.07*input.settings.tickSeconds/3600
    const courseSegmentIndexes:number[]=[]
    const courseSegments=openingWeather.courseBearingSegments!
    for(let bearingSegmentIndex=0;bearingSegmentIndex<courseSegments.length;bearingSegmentIndex++){
     const bearingSegment=courseSegments[bearingSegmentIndex]
     if(bearingSegment.toKm>group.distanceKm&&bearingSegment.fromKm<=maximumReach)courseSegmentIndexes.push(bearingSegmentIndex)
    }
    for(const snapshotIndex of snapshots){
     const snapshot=timeline.intervals[snapshotIndex]
     for(const courseSegmentIndex of courseSegmentIndexes){
      const courseSegment=openingWeather.courseBearingSegments![courseSegmentIndex]
      const localWeather=weatherAtCourseKm(snapshot.weather,Math.max(group.distanceKm,courseSegment.fromKm))
      const wind=calculateDirectionalWindEffects(localWeather)
      const formation=buildEchelonFormation({groupId:group.groupId,roadWidthMeters:width,
       lateralFromRightKmh:wind.lateralFromRightKmh,headwindKmh:wind.headwindKmh,tailwindKmh:wind.tailwindKmh,
       rotationOrdinal,riders:members.map(id=>({riderId:id,energy:state.riders[id].energy,
        flat:state.riders[id].attributes.flat,teamwork:state.riders[id].attributes.teamwork})),policy:echelonEvidence.policy})
      echelonFormations.push({snapshotId:snapshot.id,courseSegmentIndex,groupId:group.groupId,groupStartKm:group.distanceKm,formation})
      const scheduleKey=`${snapshot.id}#${courseSegmentIndex}`
      for(const position of formation.positions){
       echelonAssignments[position.riderId]??={};echelonShelterByRider[position.riderId]??={}
       echelonAssignments[position.riderId][scheduleKey]=position
       echelonShelterByRider[position.riderId][scheduleKey]=position.shelterEnergyMultiplier
      }
     }
    }
    const membership=members.join(',')
    const formationForEvent=echelonFormations.find(x=>x.groupId===group.groupId&&x.snapshotId===timeline.intervals[snapshots[0]].id)
    req(formationForEvent,'missing initial rotation formation witness')
    const frontId=formationForEvent.formation.frontRiderId
    const eligible=formationForEvent.formation.eligibleRiderIds
    const eligibility=eligible.join(',')
    const previous=lastRotation.get(group.groupId)
    const membershipChanged=!!previous&&previous.members!==membership
    const eligibilityChanged=!!previous&&previous.eligible!==eligibility
    const scheduledRotation=!!previous&&previous.ordinal!==rotationOrdinal
    const reason:EchelonRotationEvent['reason']|undefined=!previous?'initial':membershipChanged?'group_topology':
     eligibilityChanged?'eligibility_change':scheduledRotation?'scheduled':undefined
    if(reason){
     echelonRotationEvents.push({kind:'front_rider_rotation',reason,raceSecond:state.raceSecond,groupId:group.groupId,
      rotationOrdinal,frontRiderId:frontId,eligibleRiderIds:eligible,rotationPoolRiderIds:formationForEvent.formation.rotationPoolRiderIds,
      rotationSlot:formationForEvent.formation.rotationSlot,scheduledRotation,membershipChanged,eligibilityChanged})
    }
    lastRotation.set(group.groupId,{ordinal:rotationOrdinal,members:membership,eligible:eligibility})
   }
  }
  const movingState={...state,groups,livePursuits:pursuits}
  const tick=physicalFinishTick(movingState,[],'peloton_main',supply,undefined,true,weather,'mountain-weather',timeline,
   Object.keys(targets).length?targets:undefined,trackedPhysicalGroupIds.length?trackedPhysicalGroupIds:undefined,
   Object.keys(echelonShelterByRider).length?echelonShelterByRider:undefined)
  const before=state
  state=tick.state
  if(echelonEvidence){
   const energyByRider:EchelonEnergyWitness[]=[]
   for(const groupResult of tick.exactCourseWind!.groups)for(const rider of groupResult.riders){
    const slices=rider.rows.map(row=>{
     const snapshotId=(row as typeof row&{weather?:{snapshotId:string}}).weather!.snapshotId
     const courseSegmentIndex=openingWeather.courseBearingSegments!.findIndex(segment=>row.fromKm>=segment.fromKm&&row.fromKm<segment.toKm)
     const position=echelonAssignments[rider.riderId]?.[`${snapshotId}#${courseSegmentIndex}`]
     req(position&&courseSegmentIndex>=0,'missing exact rider position for energy witness')
     return {snapshotId,courseSegmentIndex,shelterEnergyMultiplier:position.shelterEnergyMultiplier,
      grossCost:row.grossCost,efficiencyMultiplier:row.efficiencyMultiplier,weatherAndWindEnergyMultiplier:row.energyMultiplier,
      supplyMultiplier:supply[rider.riderId],uncappedCost:row.uncappedCost}
    })
    const application=tick.energy.find(row=>row.riderId===rider.riderId)
    req(application,'missing canonical echelon reserve application')
    energyByRider.push({riderId:rider.riderId,groupId:groupResult.groupId,slices,uncappedCost:rider.uncappedCost,
     reserveBefore:application.previousEnergy,reserveAfter:application.nextEnergy,energyDebit:application.energyCost})
   }
   echelonTicks.push({raceSecond:before.raceSecond,formations:echelonFormations,rotationEvents:echelonRotationEvents,energyByRider,
    roadWidthBoundary:'tick_start',weatherBoundary:'exact_snapshot'})
  }
  for(const sourceGroupId of Object.keys(targets).sort()){
   const witness=tick.exactCourseWind?.groups.find(g=>g.groupId===sourceGroupId)?.movement.contact
   const targetGroupId=targets[sourceGroupId]
   if(witness&&targetGroupId&&!tick.state.groups[sourceGroupId]?.active&&tick.state.groups[targetGroupId]?.active)
    events.push({kind:'crosswind_physical_rejoin',raceSecond:before.raceSecond+witness.seconds,
    sourceGroupId,targetGroupId,contactSecond:witness.seconds,contactDistanceKm:witness.distanceKm})
  }
  const tickExposureWitness:Record<string,ExposureWitness[]>={}
  for(const groupResult of tick.exactCourseWind!.groups){
   const groupBefore=movingState.groups[groupResult.groupId]
   if(!groupBefore)continue
   for(const riderId of groupBefore.riderIds){
    if(before.riders[riderId]?.stageStatus!=='racing')continue
    let seconds=exposure.get(riderId)??0
    let rows=trail.get(riderId)??[]
    for(const slice of groupResult.movement.slices){
     if(slice.speedKmh<=0)continue
     const witness=slice.weather!
     const snapshot=timeline.intervals.find(i=>i.id===witness.snapshotId)
     req(snapshot&&witness.toSecond>witness.fromSecond,'missing chronological crosswind snapshot')
     const km=(slice.fromKm+slice.toKm)/2
     const lateral=currentLocalCrosswind(snapshot.weather,km)
     if(lateral>=policy.minimumLateralWindKmh){
      const bearingIndex=openingWeather.courseBearingSegments!.findIndex(segment=>slice.fromKm>=segment.fromKm&&slice.fromKm<segment.toKm)
      const position=echelonAssignments[riderId]?.[`${witness.snapshotId}#${bearingIndex}`]
      const exposureRate=position?.exposureRate??1
      const creditedSeconds=slice.seconds*exposureRate
      seconds+=creditedSeconds
      req(!echelonEvidence||position,'missing exact individual exposure position')
      const exposureRow:ExposureWitness={fromSecond:witness.fromSecond,toSecond:witness.toSecond,fromKm:slice.fromKm,toKm:slice.toKm,
       snapshotId:witness.snapshotId,crosswindKmh:lateral,creditedSeconds,...(position?{groupId:groupResult.groupId,positionId:position.positionId,
        positionKind:position.kind,exposureRate,shelterEnergyMultiplier:position.shelterEnergyMultiplier,row:position.row,
        lane:position.lane,roadWidthMeters:position.roadWidthMeters,courseSegmentIndex:bearingIndex,
        lateralFromRightKmh:position.lateralFromRightKmh}:{})}
      rows=[...rows,exposureRow]
      tickExposureWitness[riderId]??=[];tickExposureWitness[riderId].push(exposureRow)
     }else{
      let decay=slice.seconds*policy.belowThresholdRecoverySecondsPerSecond
      while(decay>0&&rows.length){
       const first=rows[0],used=Math.min(first.creditedSeconds,decay)
       decay-=used
       if(used>=first.creditedSeconds-1e-9)rows=rows.slice(1)
       else rows=[{...first,creditedSeconds:first.creditedSeconds-used},...rows.slice(1)]
      }
      seconds=Math.max(0,seconds-slice.seconds*policy.belowThresholdRecoverySecondsPerSecond)
      if(seconds===0)rows=[]
     }
    }
    exposure.set(riderId,seconds);trail.set(riderId,rows)
   }
  }
  if(echelonEvidence){
   const last=echelonTicks[echelonTicks.length-1]
   echelonTicks[echelonTicks.length-1]={...last,exposureByRider:[...exposure.keys()].sort().map(riderId=>({
    riderId,cumulativeExposureSeconds:exposure.get(riderId)!,trail:(tickExposureWitness[riderId]??[]).map(row=>({...row}))
   }))}
  }
  const newSplits:SeparationEvent[]=[]
  if(!state.completed){
   for(const group of Object.values(state.groups).filter(g=>g.active).sort((a,b)=>a.groupId.localeCompare(b.groupId))){
    if(group.riderIds.length<2||before.raceSecond<(cooldown.get(group.groupId)??0))continue
    const pace=paceFor(state,group),mean=pace.averageCapabilityScore
    const candidates=pace.riderContributions.map(r=>({riderId:r.riderId,capabilityScore:r.capabilityScore,
     exposureSeconds:exposure.get(r.riderId)??0}))
     .filter(r=>mean-r.capabilityScore>=policy.minimumCapabilityGap&&r.exposureSeconds>=policy.requiredExposureSeconds)
     .sort((a,b)=>a.capabilityScore-b.capabilityScore||a.riderId.localeCompare(b.riderId))
    if(!candidates.length||candidates.length>=group.riderIds.length)continue
    const cohort=calculatePelotonBasePace({riders:candidates.map(r=>state.riders[r.riderId]),
     experimentalTerrainGradientPercent:getStageTerrainSample(state.input,group.distanceKm).gradientPercent,
     minimumSpeedKmh:state.input.settings.minimumSpeedKmh,maximumSpeedKmh:state.input.settings.maximumSpeedKmh})
    const deficit=pace.baseSpeedKmh-cohort.baseSpeedKmh
    if(deficit<=0||deficit<policy.minimumPaceDeficitKmh)continue
    req(Object.values(state.groups).filter(g=>g.active).length<policy.maximumActiveGroups,
     'crosswind review group limit reached; refusing further topology')
    const newGroupId='crosswind_drop_'+String(nextGroupNumber++).padStart(4,'0')
    const parentBefore=group.riderIds.slice().sort()
    const exposureAtSplit=new Map(candidates.map(c=>[c.riderId,c.exposureSeconds]))
    const exposureWitnessAtSplit=new Map(candidates.map(c=>[c.riderId,(trail.get(c.riderId)??[]).map(row=>({...row}))]))
    const tickEnergyByRider=new Map(candidates.map(c=>[c.riderId,tick.energy.find(a=>a.riderId===c.riderId)]))
    req([...tickEnergyByRider.values()].every(Boolean),'missing canonical energy witness for separated rider')
    state=splitRiders(state,group,candidates.map(c=>c.riderId),newGroupId)
    cooldown.set(group.groupId,state.raceSecond+policy.splitCooldownSeconds)
    const after=state.groups[group.groupId].riderIds.slice().sort()
    for(const candidate of candidates){
     const tickEnergy=tickEnergyByRider.get(candidate.riderId)!
     exposure.set(candidate.riderId,0);trail.set(candidate.riderId,[])
     newSplits.push({kind:'crosswind_separation',raceSecond:state.raceSecond,distanceKm:group.distanceKm,parentGroupId:group.groupId,
      newGroupId,riderId:candidate.riderId,exposureSeconds:exposureAtSplit.get(candidate.riderId)!,
      thresholdSeconds:policy.requiredExposureSeconds,minimumLateralWindKmh:policy.minimumLateralWindKmh,
      crosswindSlices:exposureWitnessAtSplit.get(candidate.riderId)!,capabilityScore:candidate.capabilityScore,groupMeanCapability:mean,
      capabilityGap:mean-candidate.capabilityScore,groupBasePaceKmh:pace.baseSpeedKmh,riderBasePaceKmh:cohort.baseSpeedKmh,
      paceDeficitKmh:deficit,membershipBefore:parentBefore,
      membershipAfter:{[group.groupId]:after,[newGroupId]:state.groups[newGroupId].riderIds.slice()},tickEnergyDebit:tickEnergy!.energyCost,
      energyAfterTick:state.riders[candidate.riderId].energy,boundary:'tick_end'})
    }
   }
  }
  events.push(...newSplits)
  ticks.push({...tick,state})
 }
 const classification=[...ticks.flatMap(t=>t.results)].sort((a,b)=>a.rank-b.rank)
 const finishers=Object.values(state.riders).filter(r=>r.stageStatus==='finished')
 req(state.completed&&classification.length===finishers.length&&classification.length===input.riders.length&&
  new Set(classification.map(r=>r.riderId)).size===input.riders.length,'complete physical classification required')
 for(const event of events.filter((e):e is SeparationEvent=>e.kind==='crosswind_separation')){
  req(event.crosswindSlices.reduce((sum,s)=>sum+s.creditedSeconds,0)+1e-8>=event.thresholdSeconds&&
   event.crosswindSlices.every(s=>s.crosswindKmh>=event.minimumLateralWindKmh&&s.toSecond>s.fromSecond),
   'crosswind event lacks its measured exposure witness')
 }
 const baseReceipt={version:'043BF_crosswind_separation_review_v1',evidenceSha256:expectedSha256,
  inputSha256:carryoverDigest({input,openingWeather,intervals,supply}),policySha256:carryoverDigest(policy),policy,
  ticks,events,classification,classificationSha256:carryoverDigest(classification),state,
  physicalClassificationComputed:true,official:false,hostedWriteAllowed:false,accountingAllowed:false,
  authoritativeSourceVerified:false,finalClassificationVerified:false}
 if(!echelonEvidence)return baseReceipt
 return {...baseReceipt,version:'043BG_echelon_formation_review_v1',
  inputSha256:carryoverDigest({input,openingWeather,intervals,supply,echelon:echelonEvidence}),
  echelonPolicySha256:carryoverDigest(echelonEvidence.policy),roadWidthSha256:carryoverDigest(echelonEvidence.roadWidthSegments),
  echelonTicks,physicalClassificationComputed:true,official:false,hostedWriteAllowed:false,accountingAllowed:false,
  authoritativeSourceVerified:false,finalClassificationVerified:false}
}
export function verifyCrosswindSeparationReceipt(evidence:CrosswindStageEvidence,expectedSha256:string,receipt:unknown){
 req(isDeepStrictEqual(receipt,reviewCrosswindSeparationStage(evidence,expectedSha256)),
  'crosswind receipt differs from frozen physical replay')
 return true
}
export function verifyCrosswindEchelonReceipt(evidence:CrosswindEchelonStageEvidence,expectedSha256:string,receipt:unknown){
 req(isDeepStrictEqual(receipt,reviewCrosswindEchelonStage(evidence,expectedSha256)),
  'echelon receipt differs from frozen physical replay')
 return true
}
