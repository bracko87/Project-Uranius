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
type ExposureWitness={fromSecond:number;toSecond:number;fromKm:number;toKm:number;snapshotId:string;crosswindKmh:number;creditedSeconds:number}
type SeparationEvent={
 kind:'crosswind_separation';raceSecond:number;distanceKm:number;parentGroupId:string;newGroupId:string;
 riderId:string;exposureSeconds:number;thresholdSeconds:number;minimumLateralWindKmh:number;
 crosswindSlices:readonly ExposureWitness[];capabilityScore:number;groupMeanCapability:number;
 capabilityGap:number;groupBasePaceKmh:number;riderBasePaceKmh:number;paceDeficitKmh:number;
 membershipBefore:readonly string[];membershipAfter:Readonly<Record<string,readonly string[]>>;
 tickEnergyDebit:number;energyAfterTick:number;boundary:'tick_end';
}
type RejoinEvent={kind:'crosswind_physical_rejoin';raceSecond:number;sourceGroupId:string;targetGroupId:string;contactSecond:number;contactDistanceKm:number}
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
 req(evidence?.provenance==='synthetic_review_fixture'&&carryoverDigest(evidence)===expectedSha256&&
  Object.keys(evidence).sort().join(',')==='input,intervals,openingWeather,policy,provenance,supply',
  'frozen synthetic input, supply and policy evidence required')
 const {input,openingWeather,intervals,supply,policy}=structuredClone(evidence)
 validatePolicy(policy)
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
  const movingState={...state,groups,livePursuits:pursuits}
  const tick=physicalFinishTick(movingState,[],'peloton_main',supply,undefined,true,weather,'mountain-weather',timeline,
   Object.keys(targets).length?targets:undefined,trackedPhysicalGroupIds.length?trackedPhysicalGroupIds:undefined)
  const before=state
  state=tick.state
  for(const sourceGroupId of Object.keys(targets).sort()){
   const witness=tick.exactCourseWind?.groups.find(g=>g.groupId===sourceGroupId)?.movement.contact
   const targetGroupId=targets[sourceGroupId]
   if(witness&&targetGroupId&&!tick.state.groups[sourceGroupId]?.active&&tick.state.groups[targetGroupId]?.active)
    events.push({kind:'crosswind_physical_rejoin',raceSecond:before.raceSecond+witness.seconds,
    sourceGroupId,targetGroupId,contactSecond:witness.seconds,contactDistanceKm:witness.distanceKm})
  }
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
      seconds+=slice.seconds
      rows=[...rows,{fromSecond:witness.fromSecond,toSecond:witness.toSecond,fromKm:slice.fromKm,toKm:slice.toKm,
       snapshotId:witness.snapshotId,crosswindKmh:lateral,creditedSeconds:slice.seconds}]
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
 return {version:'043BF_crosswind_separation_review_v1',evidenceSha256:expectedSha256,
  inputSha256:carryoverDigest({input,openingWeather,intervals,supply}),policySha256:carryoverDigest(policy),policy,
  ticks,events,classification,classificationSha256:carryoverDigest(classification),state,
  physicalClassificationComputed:true,official:false,hostedWriteAllowed:false,accountingAllowed:false,
  authoritativeSourceVerified:false,finalClassificationVerified:false}
}
export function verifyCrosswindSeparationReceipt(evidence:CrosswindStageEvidence,expectedSha256:string,receipt:unknown){
 req(isDeepStrictEqual(receipt,reviewCrosswindSeparationStage(evidence,expectedSha256)),
  'crosswind receipt differs from frozen physical replay')
 return true
}
