// Offline only. Extend the accepted physical prefix through all terminal states.
import {isDeepStrictEqual} from 'node:util'
import type {SimulationState} from '../src/race-engine/domain/SimulationState'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {DynamicRaceWeather,type WeatherInterval} from '../src/race-engine/simulation/dynamicRaceWeather'
import type {StageResult} from '../src/race-engine/domain/SimulationOutput'
import {calculateMultiGroupMovement} from '../src/race-engine/simulation/multiGroupMovement'
import {applyMultiGroupMovement} from '../src/race-engine/simulation/applyMultiGroupMovement'
import {applyMultiGroupEnergy} from '../src/race-engine/simulation/applyMultiGroupEnergy'
import {detectMultiGroupFinishCandidates} from '../src/race-engine/simulation/multiGroupFinishCandidates'
import {applyMultiGroupFinish} from '../src/race-engine/simulation/applyMultiGroupFinish'
import {validateSimulationState} from '../src/race-engine/validation/validateSimulationState'
import {carryoverDigest} from './uranius-multistage-carryover-review.mjs'
import {captureAutomaticOverlappingFinishPrefix} from './uranius-automatic-overlapping-incident-review'
import {startMultiRiderIncident,type multiRiderIncidentTick} from './uranius-multi-rider-incident-motion-review'
import type {EnergyMultipliers} from './uranius-resource-energy-review'
import {reviewCourseWindGroupTick} from '../src/race-engine/simulation/reviewCourseWindGroupTick'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {calculateWeatherFatigueForExposure,calculateWeatherFatigueForSlices} from '../src/race-engine/simulation/runtimeWeatherFatigue'
import {applyOptionalPreparedWeatherEnergy,resolvePreparedPhysicalWeather,type PreparedWeather} from './uranius-prepared-physical-weather-review'
import {createWetRoadConstraintAt,validateWetRoadEvidence,WET_ROAD_POLICY,type DescendingCapability,type RoadSegment} from './uranius-wet-road-downhill-review'
type Episode=Parameters<typeof multiRiderIncidentTick>[1][number]
type FinalEpisode=Omit<Episode,'phase'>&{phase:Episode['phase']|'finished'}
type ExactWindMode=boolean|'incident-pursuit'|'mountain-weather'
type WetRoadConfig={segments:readonly RoadSegment[];capabilityByRider:ReadonlyMap<string,number>}
const req=(x:unknown,m:string)=>{if(!x)throw Error('043AD: '+m)}
export function physicalFinishTick(state:SimulationState,episodes:readonly FinalEpisode[],targetId:string,multipliers?:EnergyMultipliers,capabilityAdjustments?:Readonly<Record<string,number>>,terrainCapability=false,weather?:PreparedWeather,exactCourseWind:ExactWindMode=false,timeline?:DynamicRaceWeather,physicalContactTargets?:Readonly<Record<string,string>>,trackedPhysicalGroupIds?:readonly string[],echelonShelterByRider?:Readonly<Record<string,Readonly<Record<string,number>>>>,wetRoad?:WetRoadConfig){
 req(!state.completed&&state.input.orders.length===0,'active no-command state required')
 if(physicalContactTargets!==undefined)req(physicalContactTargets!==null&&Object.keys(physicalContactTargets).length>0&&
  Object.keys(physicalContactTargets).length<=16&&exactCourseWind==='mountain-weather'&&timeline instanceof DynamicRaceWeather,
  'physical contact targets require nonempty targets and explicit matched exact-weather opt-in')
 if(trackedPhysicalGroupIds!==undefined)req(exactCourseWind==='mountain-weather'&&timeline instanceof DynamicRaceWeather&&
  trackedPhysicalGroupIds.length>0&&trackedPhysicalGroupIds.length<=16&&new Set(trackedPhysicalGroupIds).size===trackedPhysicalGroupIds.length&&
  trackedPhysicalGroupIds.every(id=>state.groups[id]?.active&&['dropped','chase'].includes(state.groups[id].groupType)),
  'tracked physical groups require a bounded exact-weather opt-in and active experimental groups')
 if(echelonShelterByRider!==undefined){
  const courseSegments=weather?.weather.courseBearingSegments
  const tickEnd=state.raceSecond+state.input.settings.tickSeconds
  const snapshotIndexes=timeline instanceof DynamicRaceWeather?
   [timeline.indexAt(state.raceSecond),...timeline.intervals.map((interval,index)=>({interval,index}))
    .filter(({interval})=>interval.fromSecond>state.raceSecond&&interval.fromSecond<tickEnd).map(({index})=>index)]:[]
  const expectedSchedules=new Map<string,Set<string>>()
  let duplicateScheduleRider=false
  if(courseSegments&&timeline instanceof DynamicRaceWeather&&!episodes.length){
   for(const group of Object.values(state.groups).filter(group=>group.active)){
    const members=group.riderIds.filter(id=>state.riders[id]?.stageStatus==='racing')
    const maximumReach=group.distanceKm+state.input.settings.maximumSpeedKmh*1.07*state.input.settings.tickSeconds/3600
    const applicableSegments=courseSegments.map((segment,index)=>({segment,index}))
     .filter(({segment})=>segment.toKm>group.distanceKm&&segment.fromKm<=maximumReach).map(({index})=>index)
    for(const id of members){
     if(expectedSchedules.has(id)){duplicateScheduleRider=true;continue}
     expectedSchedules.set(id,new Set(snapshotIndexes.flatMap(snapshotIndex=>applicableSegments
      .map(segmentIndex=>`${timeline!.intervals[snapshotIndex].id}#${segmentIndex}`))))
    }
   }
  }
  req(exactCourseWind==='mountain-weather'&&timeline instanceof DynamicRaceWeather&&
   weather?.weather.source==='synthetic_review_fixture'&&Array.isArray(courseSegments)&&courseSegments.length>0&&
   !state.groupShelterEnergyEnabled&&episodes.length===0&&!duplicateScheduleRider&&expectedSchedules.size>0&&expectedSchedules.size<=200&&
   Object.keys(echelonShelterByRider).length===expectedSchedules.size&&
   Object.entries(echelonShelterByRider).every(([id,bySnapshot])=>{
    if(!expectedSchedules.has(id)||!bySnapshot||typeof bySnapshot!=='object'||Array.isArray(bySnapshot))return false
    const entries=Object.entries(bySnapshot)
    return entries.length>0&&entries.length===expectedSchedules.get(id)!.size&&
     entries.every(([key,multiplier])=>expectedSchedules.get(id)!.has(key)&&Number.isFinite(multiplier)&&multiplier>=.9&&multiplier<=1)
   }),
   'individual echelon shelter requires complete exact-slice schedules for every active rider without legacy group shelter')
 }
 const explicitlyTrackedPhysicalGroups=new Set([...(trackedPhysicalGroupIds??[]),...Object.keys(physicalContactTargets??{})])
 const segmented=weather?.weather.courseBearingSegments!==undefined
 const base=calculateMultiGroupMovement(state,capabilityAdjustments,terrainCapability,!exactCourseWind&&!!weather&&!weather.neutral),dt=base.tickSeconds/3600
 const target=base.proposals.find(p=>p.groupId===targetId)
 req(target||(!state.groups[targetId]?.active&&state.currentKm===state.stageDistanceKm),'missing live or finished target')
 const active=episodes.filter(e=>e.phase!=='joined'&&e.phase!=='finished')
 const ids=active.flatMap(e=>[e.groupId,...(e.helperGroupId?[e.helperGroupId]:[])])
 req(new Set(ids).size===ids.length&&active.every(e=>e.targetId===targetId)&&
  base.proposals.every(p=>p.groupId===targetId||ids.includes(p.groupId)||explicitlyTrackedPhysicalGroups.has(p.groupId))&&
  ids.every(id=>base.proposals.some(p=>p.groupId===id)),
  'untracked group')
 const limit=state.stageDistanceKm
 if(physicalContactTargets){
  req(Object.keys(physicalContactTargets).length<=16&&Object.entries(physicalContactTargets).every(([from,to])=>from!==to&&state.groups[from]?.active&&state.groups[to]?.active&&
   state.groups[from].distanceKm<state.groups[to].distanceKm&&state.groups[to].distanceKm<limit),
   'invalid bounded physical contact targets')
 }
 const mountainWeather=exactCourseWind==='mountain-weather'
 const wetRoadDownhill=wetRoad!==undefined
 const weatherExact=mountainWeather||wetRoadDownhill
 if(wetRoadDownhill){
  req(exactCourseWind==='mountain-weather'&&wetRoad&&!capabilityAdjustments&&timeline instanceof DynamicRaceWeather&&
   active.length===0&&!physicalContactTargets&&!trackedPhysicalGroupIds&&!echelonShelterByRider&&
   Object.keys(state.groups).filter(id=>state.groups[id].active).length===1,
   'wet-road mode supports only a complete dynamic-weather, no-incident, no-contact single physical group')
  validateWetRoadEvidence(state.input,wetRoad!.segments,[...wetRoad!.capabilityByRider].map(([riderId,score])=>({riderId,score})))
 }
 else req(wetRoad===undefined,'road constraints require explicit wet-road mode')
 if(timeline)req(timeline instanceof DynamicRaceWeather&&(mountainWeather||wetRoadDownhill)&&!capabilityAdjustments&&
  JSON.stringify(timeline.opening)===JSON.stringify(weather?.weather),'dynamic physical weather requires the matched exact mountain or wet-road opt-in')
 const incidentWind=exactCourseWind==='incident-pursuit'||weatherExact
 if(incidentWind&&!target)req(state.groups[targetId]?.distanceKm===limit,'missing finished target evidence')
 const exactWeather=incidentWind&&weather?calculateWeatherPerformanceEffects(weather.weather):undefined
 if(weatherExact){
  const snapshot=weather?.weather
  req(terrainCapability&&state.input.stageFormat==='road_race'&&snapshot&&exactWeather&&snapshot.authority==='stage_weather_snapshot'&&
   ['clear','drizzle','rain','heavy_rain'].includes(snapshot.condition??'')&&
   snapshot.averageTemperatureC!==null&&Number.isFinite(snapshot.averageTemperatureC)&&snapshot.averageTemperatureC>=-10&&snapshot.averageTemperatureC<=45&&
   snapshot.precipitationMm!==null&&Number.isFinite(snapshot.precipitationMm)&&snapshot.precipitationMm>=0&&snapshot.precipitationMm<=100&&
   exactWeather.windContribution.fatigueGainMultiplier===1,
   'exact mountain or wet-road weather requires bounded synthetic terrain and stage-wide fatigue')
  req(Object.values(state.riders).every(r=>r.stageStatus==='racing'||r.stageStatus==='finished'),
   'exact mountain weather does not support withdrawal states')
 }
 if(incidentWind)req(active.every(e=>Number.isSafeInteger(e.repairUntil)&&e.repairUntil>=0&&
  (e.repairUntil-state.raceSecond)%base.tickSeconds===0&&
  state.riders[e.affected]?.stageStatus==='racing'&&state.riders[e.affected]?.currentGroupId===e.groupId&&
  (!e.helperGroupId||(e.helper&&state.riders[e.helper]?.stageStatus==='racing'&&
   state.riders[e.helper]?.currentGroupId===e.helperGroupId))),
  'invalid exact incident episode or fractional repair deadline')
 if(exactCourseWind)req(segmented&&weather&&weather.weather.source==='synthetic_review_fixture'&&
  state.weatherPerformanceEffectsEnabled===true&&JSON.stringify(state.input.weather)===JSON.stringify(weather.weather)&&
  (weatherExact||weather.effects.fatigueGainMultiplier===1)&&multipliers&&(incidentWind||active.length===0)&&
  (weatherExact||!incidentWind||(weather.weather.condition==='clear'&&weather.weather.precipitationMm===0&&exactWeather&&
   Object.values(exactWeather.temperatureContribution).every(value=>value===1)))&&
  !state.groupShelterEnergyEnabled&&!state.experimentalAbsoluteSpeedEffortEnabled,
  'exact course wind requires supported synthetic wind-only workload and explicit incident opt-in')
 if(wetRoadDownhill)req(weather?.weather.authority==='stage_weather_snapshot'&&terrainCapability&&
  wetRoad!.capabilityByRider.size===Object.keys(state.riders).length&&
  Object.keys(state.riders).every(id=>Number.isFinite(wetRoad!.capabilityByRider.get(id)))&&
  Object.values(state.riders).every(r=>r.stageStatus==='racing'||r.stageStatus==='finished'),
  'wet-road mode requires frozen complete descending capabilities and supported weather')
 const tickWeather=timeline?timeline.intervals[timeline.indexAt(state.raceSecond)].weather:weather?.weather
 const localFactor=(km:number)=>calculateWeatherPerformanceEffects(tickWeather,km).speedMultiplier
 const exactSpeed=(p:typeof base.proposals[number])=>{
  const episode=active.find(e=>e.groupId===p.groupId||e.helperGroupId===p.groupId)
  if(!episode)return {neutralSpeedKmh:p.appliedSpeedKmh}
  const repair=state.raceSecond<episode.repairUntil
  const ownPace=terrainCapability||!target||localFactor(p.previousDistanceKm)!==localFactor(target.previousDistanceKm)
  if(p.groupId===episode.helperGroupId)return {
   neutralSpeedKmh:repair?(ownPace?p.appliedSpeedKmh:target!.appliedSpeedKmh)*.25:0,
   contactTargetId:repair?target?.groupId:undefined,
  }
  if(repair)return {neutralSpeedKmh:0}
  return {
   neutralSpeedKmh:!target?p.appliedSpeedKmh:ownPace?p.appliedSpeedKmh+8*p.terrainMultiplier:
    Math.max(p.appliedSpeedKmh,target.appliedSpeedKmh+8),
   contactTargetId:episode.helperGroupId??target?.groupId,
  }
 }
 const exact=exactCourseWind?reviewCourseWindGroupTick(weather!.weather,limit,base.tickSeconds,state.raceSecond,
  base.proposals.map(p=>{
   const road=wetRoadDownhill?createWetRoadConstraintAt(state.input,wetRoad!.segments,wetRoad!.capabilityByRider,p.riderIds):undefined
   return {groupId:p.groupId,startKm:p.previousDistanceKm,...exactSpeed(p),
   ...(road?{courseBoundariesKm:road.boundaries,roadSpeedCapKmhAt:road.speedCapAt,roadWitnessAt:road.at}:{}),
   ...(!active.some(e=>e.groupId===p.groupId||e.helperGroupId===p.groupId)&&physicalContactTargets?.[p.groupId]
    ?{contactTargetId:physicalContactTargets[p.groupId]}:{}),
   maximumSpeedKmh:state.input.settings.maximumSpeedKmh,riders:p.riderIds.map(riderId=>{
    const r=state.riders[riderId]
    return {riderId,supplyMultiplier:multipliers![riderId],workload:{currentEnergy:r.energy,
     baseSpeedKmh:p.baseSpeedKmh,gradientPercent:p.gradientPercent,stamina:r.attributes.stamina,
     resistance:r.attributes.resistance,recovery:r.attributes.recovery},
     ...(echelonShelterByRider?.[riderId]?{shelterBySnapshotId:echelonShelterByRider[riderId]}:{})}
   })}}),timeline) : undefined
 const preliminary=base.proposals.map(p=>{
  if(exact){
   const m=exact.groups.find(g=>g.groupId===p.groupId)!.movement
   return {...p,nextDistanceKm:m.nextDistanceKm,distanceAdvancedKm:m.nextDistanceKm-p.previousDistanceKm,
    appliedSpeedKmh:m.averageSpeedKmh}
  }
  const ep=active.find(e=>e.groupId===p.groupId||e.helperGroupId===p.groupId)
  const speedFactor=segmented?calculateWeatherPerformanceEffects(weather!.weather,p.previousDistanceKm).speedMultiplier:weather?.effects.speedMultiplier??1
  const differentLocalWind=segmented&&!!target&&speedFactor!==calculateWeatherPerformanceEffects(weather!.weather,target.previousDistanceKm).speedMultiplier
  let speed=p.appliedSpeedKmh,cap=limit
  if(ep){
   const repair=state.raceSecond<ep.repairUntil
   speed=p.groupId===ep.groupId?(repair?0:target?Math.min(state.input.settings.maximumSpeedKmh,(terrainCapability||differentLocalWind?p.appliedSpeedKmh+8*p.terrainMultiplier*speedFactor:Math.max(p.appliedSpeedKmh,target.appliedSpeedKmh+8*speedFactor))):p.appliedSpeedKmh):(repair?(terrainCapability||differentLocalWind?p.appliedSpeedKmh:(target?.appliedSpeedKmh??p.appliedSpeedKmh))*.25:0)
   // Before the finish tick retain target contact cap; never merge into a finished target.
   if(target&&target.nextDistanceKm<limit)cap=target.nextDistanceKm
   if(!repair&&p.groupId===ep.groupId&&ep.helperGroupId)cap=Math.min(cap,state.groups[ep.helperGroupId].distanceKm)
  }
  const next=Math.min(cap,p.previousDistanceKm+speed*dt)
  req(next>=p.previousDistanceKm-1e-10,'backward distance')
  // Keep actual projected speed for sub-tick finish timing. Only non-finish
  // contact caps reduce effective speed; finish-line clamping is not braking.
  const appliedSpeedKmh=next===limit?speed:(next-p.previousDistanceKm)/dt
  return {...p,nextDistanceKm:next,distanceAdvancedKm:next-p.previousDistanceKm,appliedSpeedKmh}
 })
 const leader=preliminary.slice().sort((a,b)=>b.nextDistanceKm-a.nextDistanceKm||a.groupId.localeCompare(b.groupId))[0]
 const leaderDistanceKm=Math.max(state.currentKm,leader.nextDistanceKm)
 const previousWinners=Object.values(state.riders).filter(r=>r.stageStatus==='finished').map(r=>r.finishTimeSeconds!)
 const elapsed=previousWinners.length?Math.max(0,state.raceSecond+base.tickSeconds-Math.min(...previousWinners)):0
 const movement={...base,leaderGroupId:leader.groupId,leaderDistanceKm,proposals:preliminary.map(p=>({...p,gapFromLeaderSeconds:Math.max(0,leaderDistanceKm-p.nextDistanceKm)*3600/Math.max(1,leader.appliedSpeedKmh)+elapsed}))}
 const moved=applyMultiGroupMovement({state,movement}).state
 const baselineEnergy=applyMultiGroupEnergy({state:moved,movement})
 const energy=exact?(()=>{
  const riders={...moved.riders}
  const applications=baselineEnergy.applications.map(a=>{
   const group=exact.groups.find(g=>g.groupId===a.groupId)!
   const workload=group.riders.find(r=>r.riderId===a.riderId)!
   const rider=riders[a.riderId]
   // Wind has no fatigue contribution. Temperature and rain apply for the
   // whole exposure, including stationary repairs, and stop at the line.
   const fatigue=timeline
    ?group.movement.slices.some(s=>s.weather!.fatigueMultiplier>1)
     ?calculateWeatherFatigueForSlices({currentRuntimeFatigue:rider.runtimeFatigue??0,
      tickSeconds:group.movement.finished?workload.elapsedSeconds:base.tickSeconds,
      resistance:rider.attributes.resistance,recovery:rider.attributes.recovery},
     group.movement.slices.map(s=>({seconds:s.seconds,multiplier:s.weather!.fatigueMultiplier})))
     :undefined
    :weatherExact&&group.movement.finished&&exactWeather!.fatigueGainMultiplier>1
    ?calculateWeatherFatigueForExposure({currentRuntimeFatigue:rider.runtimeFatigue??0,
     tickSeconds:workload.elapsedSeconds,
     fatigueGainMultiplier:exactWeather!.fatigueGainMultiplier,
     resistance:rider.attributes.resistance,recovery:rider.attributes.recovery})
    :weatherExact?a.runtimeFatigueResult:undefined
   riders[a.riderId]={...rider,energy:workload.nextEnergy,...(fatigue?{runtimeFatigue:fatigue.nextRuntimeFatigue}:{})}
   // Single-speed gross metadata is not a segmented workload witness.
   // Carry the exact per-slice receipt separately; consumers must use it.
   const {previousRuntimeFatigue,nextRuntimeFatigue,runtimeFatigueGain,runtimeFatigueResult,...withoutFatigue}=a
   return {...(timeline?withoutFatigue:a),nextEnergy:workload.nextEnergy,energyCost:workload.energyCost,
    result:{...a.result,nextEnergy:workload.nextEnergy,energyCost:workload.energyCost},
    exactCourseWindWorkload:workload,...(fatigue?{
     previousRuntimeFatigue:fatigue.previousRuntimeFatigue,nextRuntimeFatigue:fatigue.nextRuntimeFatigue,
     runtimeFatigueGain:fatigue.fatigueGain,runtimeFatigueResult:fatigue,
    }:{})}
  })
  return {state:{...moved,riders},applications}
 })():applyOptionalPreparedWeatherEnergy(baselineEnergy,multipliers,weather)
 let next=energy.state
 const pickups:string[]=[],rejoins:string[]=[]
 const merge=(fromId:string,toId:string)=>{
  const from=next.groups[fromId],to=next.groups[toId]
  req(from.active&&to.active&&to.distanceKm<limit&&Math.abs(from.distanceKm-to.distanceKm)<1e-8,'pre-line physical contact required')
  const riders={...next.riders}
  for(const id of from.riderIds)riders[id]={...riders[id],currentGroupId:toId,distanceKm:to.distanceKm,speedKmh:to.speedKmh}
  next={...next,riders,groups:{...next.groups,[fromId]:{...from,active:false,riderIds:[]},[toId]:{...to,riderIds:[...to.riderIds,...from.riderIds].sort()}}}
 }
 let updated=episodes.map(e=>{
  const ep={...e}
  if(ep.phase==='joined'||ep.phase==='finished'||state.raceSecond<ep.repairUntil)return ep
  ep.phase='chase'
  const witnessedTarget=exact?.groups.find(g=>g.groupId===ep.groupId)?.contactTargetId
  if(ep.helperGroupId&&(!incidentWind||witnessedTarget===ep.helperGroupId)&&next.groups[ep.helperGroupId].distanceKm<limit&&Math.abs(next.groups[ep.groupId].distanceKm-next.groups[ep.helperGroupId].distanceKm)<1e-8){
   merge(ep.helperGroupId,ep.groupId);ep.helperGroupId=null;pickups.push(ep.affected)
  }
  if(!ep.helperGroupId&&(!incidentWind||witnessedTarget===targetId)&&next.groups[targetId].active&&next.groups[targetId].distanceKm<limit&&Math.abs(next.groups[ep.groupId].distanceKm-next.groups[targetId].distanceKm)<1e-8){
   merge(ep.groupId,targetId);ep.phase='joined';rejoins.push(ep.affected)
  }
  return ep
 })
 const detection=detectMultiGroupFinishCandidates(next,{movement,subTickInterpolationEnabled:true})
 const applied=detection.candidates.length?applyMultiGroupFinish({state:next,detection}):null
 if(applied)next=applied.state
 updated=updated.map(e=>{
  const ep={...e}
  if(ep.phase!=='joined'&&next.riders[ep.affected].stageStatus==='finished')ep.phase='finished'
  if(ep.helperGroupId&&!next.groups[ep.helperGroupId].active)ep.helperGroupId=null
  return ep
 })
 if(physicalContactTargets&&exact){
  for(const sourceId of Object.keys(physicalContactTargets).sort()){
   const witness=exact.groups.find(g=>g.groupId===sourceId)
   if(!witness?.movement.contact||witness.contactTargetId!==physicalContactTargets[sourceId])continue
   const target=next.groups[physicalContactTargets[sourceId]]
   if(!target?.active||target.distanceKm>=limit||Math.abs(next.groups[sourceId].distanceKm-target.distanceKm)>=1e-8)continue
   merge(sourceId,target.groupId)
   const livePursuits={...(next.livePursuits??{})}
   for(const riderId of next.groups[target.groupId].riderIds)delete livePursuits[riderId]
   next={...next,livePursuits}
  }
 }
 validateSimulationState(next)
 return {state:next,episodes:updated,pickups,rejoins,movement,energy:energy.applications,results:applied?.newResults??[],crossings:detection.candidates,...(exact?{exactCourseWind:exact}:{}),official:false,hostedWriteAllowed:false}
}
export function finishPhysicalIncidentStage(initial:SimulationState,initialEpisodes:readonly Episode[],targetId:string,maximumTicks=1440,multipliers?:EnergyMultipliers,capabilityAdjustments?:Readonly<Record<string,number>>,terrainCapability=false,weather?:PreparedWeather,exactCourseWind:ExactWindMode=false,timeline?:DynamicRaceWeather,wetRoad?:WetRoadConfig){
 req(!initial.completed&&Number.isSafeInteger(maximumTicks)&&maximumTicks>0&&maximumTicks<=1440,'invalid continuation scope')
 req(Object.values(initial.riders).every(r=>r.stageStatus==='racing'||r.stageStatus==='dnf'),'pre-finish prefix required')
 let state=initial,episodes:readonly FinalEpisode[]=initialEpisodes
 const ticks:ReturnType<typeof physicalFinishTick>[]=[],results:StageResult[]=[]
 while(!state.completed){
  req(ticks.length<maximumTicks,'finish horizon exceeded')
  const t=physicalFinishTick(state,episodes,targetId,multipliers,capabilityAdjustments,terrainCapability,weather,exactCourseWind,timeline,undefined,undefined,undefined,wetRoad);state=t.state;episodes=t.episodes;ticks.push(t);results.push(...t.results)
 }
 const finishers=Object.values(state.riders).filter(r=>r.stageStatus==='finished'),withdrawn=Object.values(state.riders).filter(r=>r.stageStatus==='dnf').sort((a,b)=>a.riderId.localeCompare(b.riderId))
 req(finishers.length>0&&finishers.length+withdrawn.length===Object.keys(state.riders).length&&new Set(results.map(r=>r.riderId)).size===finishers.length&&results.length===finishers.length,'terminal coverage')
 const winner=results[0].elapsedSeconds
 for(const [i,r] of results.entries()){
  req(r.rank===i+1&&r.elapsedSeconds!==null&&r.elapsedSeconds>=winner&&(!i||r.elapsedSeconds>=results[i-1].elapsedSeconds)&&state.riders[r.riderId].finishPosition===r.rank&&state.riders[r.riderId].finishTimeSeconds===r.elapsedSeconds,'classification mismatch')
 }
 const classification=[...results,...withdrawn.map(r=>({riderId:r.riderId,teamId:r.teamId,status:'dnf',rank:null,elapsedSeconds:null,gapSeconds:null}))]
 return {version:'043AD_physical_finish_review_v1',state,episodes,ticks,classification,classificationSha256:carryoverDigest(classification),physicalClassificationComputed:true,official:false,hostedWriteAllowed:false,accountingAllowed:false,authoritativeSourceVerified:false,finalClassificationVerified:false}
}
// The controlled card uses the accepted incident admission and consequences.
// Historical candidate selection and post-stage accounting stay separate.
export function reviewControlledExactWindIncident(initial:SimulationState,rows:Parameters<typeof startMultiRiderIncident>[1],
 multipliers:EnergyMultipliers,weather:PreparedWeather,terrainCapability=false){
 req(rows.every(row=>row.statusImpact==='finished'),'controlled mechanical repair only')
 const incident=startMultiRiderIncident(initial,rows)
 return finishPhysicalIncidentStage(incident.state,incident.episodes,incident.targetId,1440,
  multipliers,undefined,terrainCapability,weather,'incident-pursuit')
}
export function reviewExactMountainWeatherStage(initial:SimulationState,rows:Parameters<typeof startMultiRiderIncident>[1],
 multipliers:EnergyMultipliers,weather:PreparedWeather){
 req(rows.every(row=>row.statusImpact==='finished'),'controlled mechanical repair only')
 const incident=rows.length?startMultiRiderIncident(initial,rows):{state:initial,episodes:[],targetId:'peloton_main'}
 return finishPhysicalIncidentStage(incident.state,incident.episodes,incident.targetId,1440,
  multipliers,undefined,true,weather,'mountain-weather')
}
export type DynamicStageEvidence={
 provenance:'synthetic_review_fixture';input:StageInput;openingWeather:StageWeatherInput;
 intervals:readonly WeatherInterval[];repairs:Parameters<typeof startMultiRiderIncident>[1];supply:EnergyMultipliers
}
export function reviewDynamicWeatherStage(evidence:DynamicStageEvidence,expectedSha256:string){
 req(evidence?.provenance==='synthetic_review_fixture'&&carryoverDigest(evidence)===expectedSha256&&
  Object.keys(evidence).sort().join(',')==='input,intervals,openingWeather,provenance,repairs,supply',
  'frozen synthetic dynamic weather evidence required')
 const {input,openingWeather,intervals,repairs,supply}=structuredClone(evidence)
 req(input.weather===undefined&&input.riders.every(r=>r.equipment===undefined)&&
  Object.keys(supply).length===input.riders.length&&input.riders.every(r=>Object.hasOwn(supply,r.riderId))&&
  repairs.every(row=>row.statusImpact==='finished'),'unsupported dynamic race preparation or incident')
 const timeline=new DynamicRaceWeather(openingWeather,input.distanceKm,intervals)
 const weather=resolvePreparedPhysicalWeather(input,{
  weatherCondition:openingWeather.condition,precipitationMm:openingWeather.precipitationMm,
  weatherMultiplier:Math.min(2.5,Math.max(...openingWeather.courseBearingSegments!.map(s=>
   calculateWeatherPerformanceEffects(openingWeather,s.fromKm).incidentProbabilityMultiplier))),
 },openingWeather)
 const initial={...createInitialState(input),input:{...input,weather:openingWeather},weatherPerformanceEffectsEnabled:true}
 const incident=repairs.length?startMultiRiderIncident(initial,repairs):{state:initial,episodes:[],targetId:'peloton_main'}
 const finish=finishPhysicalIncidentStage(incident.state,incident.episodes,incident.targetId,1440,
  supply,undefined,true,weather,'mountain-weather',timeline)
 return {...finish,dynamicWeatherEvidenceSha256:expectedSha256,weatherTimeline:timeline.intervals}
}
export function verifyDynamicWeatherStageReceipt(evidence:DynamicStageEvidence,expectedSha256:string,receipt:unknown){
 req(isDeepStrictEqual(receipt,reviewDynamicWeatherStage(evidence,expectedSha256)),
  'dynamic weather receipt differs from frozen physical replay')
}
export type WetRoadDownhillStageEvidence={
 provenance:'synthetic_review_fixture';input:StageInput;openingWeather:StageWeatherInput;
 intervals:readonly WeatherInterval[];repairs:readonly [];supply:EnergyMultipliers;
 roadSegments:readonly RoadSegment[];descendingCapabilities:readonly DescendingCapability[];
 policy:typeof WET_ROAD_POLICY
}
export function reviewWetRoadDownhillStage(evidence:WetRoadDownhillStageEvidence,expectedSha256:string){
 req(evidence?.provenance==='synthetic_review_fixture'&&carryoverDigest(evidence)===expectedSha256&&
  Object.keys(evidence).sort().join(',')==='descendingCapabilities,input,intervals,openingWeather,policy,provenance,repairs,roadSegments,supply'&&
  isDeepStrictEqual(evidence.policy,WET_ROAD_POLICY),'frozen synthetic wet-road evidence and recognized policy required')
 const {input,openingWeather,intervals,repairs,supply,roadSegments,descendingCapabilities}=structuredClone(evidence)
 req(input.weather===undefined&&input.orders.length===0&&input.riders.every(r=>r.equipment===undefined)&&
  Array.isArray(repairs)&&repairs.length===0&&Object.keys(supply).length===input.riders.length&&input.riders.every(r=>Object.hasOwn(supply,r.riderId)),
  'wet-road mode excludes repairs, equipment, commands and incomplete energy supply')
 const capabilityByRider=validateWetRoadEvidence(input,roadSegments,descendingCapabilities)
 const timeline=new DynamicRaceWeather(openingWeather,input.distanceKm,intervals)
 const weather=resolvePreparedPhysicalWeather(input,{
  weatherCondition:openingWeather.condition,precipitationMm:openingWeather.precipitationMm,
  weatherMultiplier:Math.min(2.5,Math.max(...openingWeather.courseBearingSegments!.map(s=>
   calculateWeatherPerformanceEffects(openingWeather,s.fromKm).incidentProbabilityMultiplier))),
 },openingWeather)
 const initial={...createInitialState(input),input:{...input,weather:openingWeather},weatherPerformanceEffectsEnabled:true}
 const wetRoad={segments:roadSegments,capabilityByRider}
 const finish=finishPhysicalIncidentStage(initial,[],'peloton_main',1440,supply,undefined,true,weather,'mountain-weather',timeline,wetRoad)
 return {...finish,wetRoadEvidenceSha256:expectedSha256,wetRoadPolicy:WET_ROAD_POLICY,
  roadSegments,descendingCapabilities}
}
export function verifyWetRoadDownhillStageReceipt(evidence:WetRoadDownhillStageEvidence,expectedSha256:string,receipt:unknown){
 req(isDeepStrictEqual(receipt,reviewWetRoadDownhillStage(evidence,expectedSha256)),
  'wet-road physical receipt differs from frozen replay')
}
export function reviewAutomaticPhysicalFinish(args:any){
 const prefix=captureAutomaticOverlappingFinishPrefix(args),p=prefix.finishPrefix!
 req(prefix.trace.stopReason==='pre_finish_boundary'&&p.handled===prefix.trace.incidents.length,'only fully applied pre-finish selection prefix admitted')
 const targetId=p.targetId??Object.values(prefix.finalState.groups).find((g:any)=>g.active&&g.groupType==='peloton')?.groupId
 req(targetId,'missing finish target')
 const multipliers=prefix.resourceEnergy?Object.fromEntries(prefix.resourceEnergy.rows.map(r=>[r.riderId,r.roadEnergyMultiplier])):undefined
 const finish=finishPhysicalIncidentStage(prefix.finalState,p.episodes,targetId,1440,multipliers,prefix.equipmentPerformance?.adjustments,prefix.terrainCapability===true,prefix.physicalWeather)
 return {prefix,finish,official:false,hostedWriteAllowed:false,accountingAllowed:false,authoritativeSourceVerified:false,finalClassificationVerified:false}
}
