/**
 * 043BK.1: one offline synthetic physical stage composing the accepted
 * terrain, cobble, weather, wet-road and chronological workload primitives.
 * This adapter is deliberately single-group and has no race/accounting authority.
 */
import type {StageInput,StageWeatherInput} from '../domain/StageInput'
import type {RiderState} from '../domain/RiderState'
import {createInitialState} from './createInitialState'
import {getStageTerrainSample} from './stageProfile'
import {calculateGroupTerrainPace} from './groupTerrainPace'
import {integrateDynamicCourseWindTick} from './integrateCourseWindTick'
import {calculateWeatherPerformanceEffects} from './weatherPerformanceEffects'
import {calculateCourseWindEnergy} from './calculateCourseWindEnergy'
import {calculateWeatherFatigueForSlices} from './runtimeWeatherFatigue'
import {DynamicRaceWeather,type WeatherInterval} from './dynamicRaceWeather'
import {deterministicHashValue} from './canonicalSerialization'
import {equalReceiptStructure as eq} from './receiptStructuralEquality'
import {COBBLED_POLICY,cobbledSuitabilityScore,cobbledSurfaceEffects,validateCobbledSchedule,type CobbledRiderAttributes,type CobbledSegment,type CobbledSurface} from './cobbledTerrainPhysics'
import {calculateWetRoadSpeedCapKmh,WET_ROAD_POLICY,type RoadSurface} from '../../../scripts/uranius-wet-road-downhill-review'
import {buildEchelonFormation,roadWidthAtCourseKm,validateEchelonReviewPolicy,validateRoadWidthSegments,
 type EchelonReviewPolicy,type RoadWidthSegment} from './echelonFormation'
import {calculateDirectionalWindEffects,weatherAtCourseKm} from './directionalWindEffects'
import type {CrosswindReviewPolicy} from '../../../scripts/uranius-crosswind-separation-review'
import {calculateRiderEnergyCost} from './energyCost'
import {calculatePelotonBasePace} from './pelotonPace'
import {historicalRoadSkillScore} from '../../../scripts/uranius-equipment-performance-review'
import {calculateStageProfileCategory} from './stageProfileCategory'
import {BK6_DEFAULT_EFFORT_MODEL,BK6_EFFORT_POLICY,createBK6TacticalCommandTranscript,validateBK6TacticalCommandTranscript,
 type BK6EffortModel,
 type BK6TacticalCommandRecord,type BK6TacticalCommandSubmission} from './bk6TacticalCommandContract'
import {BK6_ITT_START_SCHEDULE_VERSION,buildBK6ITTClassification,validateBK6ITTStartSchedule,
 type BK6ITTStartSchedule} from './bk6IndividualTimeTrialContract'
import {BK6_RIDER_LIFECYCLE_VERSION,applyBK6RiderLifecycleBoundary,createBK6RiderLifecycle,validateBK6RiderLifecycle,
 type BK6RiderLifecycleState,type BK6WithdrawalReason} from './bk6RiderLifecycle'

export type CombinedRoadGeometry=Readonly<{fromKm:number;toKm:number;cornerRadiusMeters:number|null}>
export type CombinedWetnessInterval=Readonly<{id:string;fromSecond:number;surface:RoadSurface}>
export type CombinedDescendingCapability=Readonly<{riderId:string;score:number}>
export const COMBINED_SURFACE_POLICY=Object.freeze({
 id:'043BK1_combined_surface_terrain_weather_v1',terrainCapabilityInfluence:.5,
 terrainPace:'groupTerrainPace_v1',surfacePolicy:COBBLED_POLICY,wetRoadPolicy:WET_ROAD_POLICY,
 energy:'calculateCourseWindEnergy_per_slice_supply_once_terminal_cap_once',
 dynamicWeather:'DynamicRaceWeather_absolute_half_open',roadWetness:'explicit_time_stepwise_final_interval_persists',
 topology:'single_group_no_split_contact_repair_equipment_tactics_or_echelon',
})
export interface CombinedSurfaceEvidence{
 readonly provenance:'synthetic_review_fixture';readonly mode:'043BK1_combined_surface_terrain_weather_v1'
 readonly stage:StageInput;readonly openingWeather:StageWeatherInput;readonly weatherIntervals:readonly WeatherInterval[]
 readonly materialSegments:readonly CobbledSegment[];readonly roadGeometry:readonly CombinedRoadGeometry[]
 readonly wetnessIntervals:readonly CombinedWetnessInterval[];readonly descendingCapabilities:readonly CombinedDescendingCapability[]
 readonly supply:Readonly<Record<string,number>>;readonly policy:typeof COMBINED_SURFACE_POLICY
}
/** Shared physical inputs used by BK2–BK6 movement helpers. Keeping this
 * structural type separate from BK1's frozen mode tag lets later modes reuse
 * the same primitives without unsafe mode casts. */
type CombinedMovementEvidence=Pick<CombinedSurfaceEvidence,'stage'|'openingWeather'|'weatherIntervals'|'materialSegments'|
 'roadGeometry'|'wetnessIntervals'|'descendingCapabilities'|'supply'>
type RoadWitness={surface:RoadSurface;cornerRadiusMeters:number|null;gradientPercent:number;segmentFromKm:number;segmentToKm:number;
 profileBoundaryKm:number;groupSpeedCapKmh:number;riderCapsKmh:readonly {riderId:string;speedCapKmh:number}[]}
type CombinedSlice=ReturnType<typeof integrateDynamicCourseWindTick>['slices'][number]&{
 materialSurface:CobbledSurface;materialFromKm:number;materialToKm:number;roadConstraint:RoadWitness;
 sourceWeatherSnapshotId:string;wetnessIntervalId:string;terrainAppliedSpeedKmh:number;terrainReferenceSpeedKmh:number;
 cobbledGroupSpeedFactor:number;surfaceEnergyMultiplierByRider:Readonly<Record<string,number>>
 echelonShelterMultiplierByRider?:Readonly<Record<string,number>>
 effortMultiplierByRider?:Readonly<Record<string,number>>
 echelonFormation?:ReturnType<typeof buildEchelonFormation>
}
export interface CombinedPhysicalReceipt{
 readonly evidence:CombinedSurfaceEvidence;readonly evidenceSha256:string;readonly ticks:readonly any[]
 readonly classification:readonly {riderId:string;finishTimeSeconds:number;rank:number;energy:number}[]
 readonly classificationSha256:string;readonly results:readonly {riderId:string;finishTimeSeconds:number;rank:number;energy:number}[]
 readonly terminalEnergy:Readonly<Record<string,number>>;readonly terminalWeatherFatigueDiagnostic:Readonly<Record<string,number>>
 readonly hash:string;readonly official:false;readonly hostedWriteAllowed:false;readonly sportingAllowed:false;readonly accountingAllowed:false
}
const fail:(ok:unknown,message:string)=>asserts ok=(ok,message)=>{if(!ok)throw Error(`043BK.1 ${message}`)}
const close=(a:number,b:number,t=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t
function attrForCobble(r:RiderState):CobbledRiderAttributes{
 const a=r.attributes
 fail(Number.isFinite(a.raceIq),'raceIq is required by the recovered cobble suitability adapter')
 return {sprint:a.sprint,flat:a.flat,stamina:a.stamina,resistance:a.resistance,raceIq:a.raceIq!,recovery:a.recovery}
}
function validateSchedule<T extends {fromKm:number;toKm:number}>(rows:readonly T[],distanceKm:number,valid:(row:T)=>boolean,label:string){
 fail(Array.isArray(rows)&&rows.length>0&&rows.length<=4096,`${label} schedule is missing or oversized`)
 let cursor=0
 for(const row of rows){fail(row&&row.fromKm===cursor&&Number.isFinite(row.toKm)&&row.toKm>row.fromKm&&row.toKm<=distanceKm&&valid(row),`${label} schedule has invalid, gapped or overlapping geometry`);cursor=row.toKm}
 fail(cursor===distanceKm,`${label} schedule must cover the complete course`)
}
function validateWetness(rows:readonly CombinedWetnessInterval[]){
 fail(Array.isArray(rows)&&rows.length>0&&rows.length<=512&&rows[0]?.fromSecond===0,'complete wetness timeline beginning at second zero is required')
 const ids=new Set<string>()
 for(let i=0;i<rows.length;i++){
  const row=rows[i]
  fail(row&&Object.keys(row).sort().join(',')==='fromSecond,id,surface'&&typeof row.id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(row.id)&&!ids.has(row.id)&&
   Number.isFinite(row.fromSecond)&&row.fromSecond>=0&&row.fromSecond<=86400&&(i===0||row.fromSecond>rows[i-1].fromSecond)&&['dry','wet','saturated'].includes(row.surface),
   'wetness intervals must be ordered, unique, finite and nonoverlapping')
  ids.add(row.id)
 }
}
function surfaceAt(rows:readonly CobbledSegment[],km:number){const r=rows.find(x=>km>=x.fromKm&&km<x.toKm);fail(r,'material schedule does not cover queried position');return r!}
function roadAt(rows:readonly CombinedRoadGeometry[],km:number){const r=rows.find(x=>km>=x.fromKm&&km<x.toKm);fail(r,'road geometry does not cover queried position');return r!}
function wetAt(rows:readonly CombinedWetnessInterval[],second:number){let result=rows[0];for(const row of rows){if(row.fromSecond>second)break;result=row}return result}
function sourceWeatherAt(timeline:DynamicRaceWeather,second:number){return timeline.intervals[timeline.indexAt(second)]}
function combineTimelines(e:CombinedMovementEvidence,weather:DynamicRaceWeather,rotationDurationSeconds?:number,maximumBoundaries=512){
 const rotationStarts:number[]=[]
 const maximumStageSeconds=e.stage.distanceKm*3600/e.stage.settings.minimumSpeedKmh+e.stage.settings.tickSeconds
 if(rotationDurationSeconds)for(let second=rotationDurationSeconds;second<maximumStageSeconds;second+=rotationDurationSeconds)rotationStarts.push(second)
 const starts=[...new Set([...weather.intervals.map(x=>x.fromSecond),...e.wetnessIntervals.map(x=>x.fromSecond),...rotationStarts])].sort((a,b)=>a-b)
 fail(starts.length<=maximumBoundaries,`combined weather and wetness timeline exceeds ${maximumBoundaries} boundaries`)
 const entries:WeatherInterval[]=starts.map((fromSecond,index)=>{
  const source=sourceWeatherAt(weather,fromSecond).weather
  return {id:`bk1-${String(index).padStart(3,'0')}`,fromSecond,condition:source.condition,
   windSpeedKmh:source.windSpeedKmh??0,windFromDegrees:source.directionalWind!.windFromDegrees,
   averageTemperatureC:source.averageTemperatureC??18,precipitationMm:source.precipitationMm??0}
 })
 return new DynamicRaceWeather(e.openingWeather,e.stage.distanceKm,entries,maximumBoundaries)
}
function validateEvidence(e:CombinedSurfaceEvidence,minimumRiders=24,maximumTimelineBoundaries=512){
 fail(e&&e.provenance==='synthetic_review_fixture'&&e.mode==='043BK1_combined_surface_terrain_weather_v1','explicit combined synthetic mode is required')
 fail(Object.keys(e).sort().join(',')==='descendingCapabilities,materialSegments,mode,openingWeather,policy,provenance,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals','unknown or missing combined evidence fields')
 fail(eq(e.policy,COMBINED_SURFACE_POLICY),'unsupported combined policy')
 const input=e.stage
  fail(input.stageFormat==='road_race'&&input.orders.length===0&&input.riders.length>=minimumRiders&&input.riders.length<=200&&input.riders.every(r=>r.equipment===undefined),
   `combined mode requires a ${minimumRiders}..200 rider road stage with no orders or equipment`)
  const initial=createInitialState({...input,weather:e.openingWeather},{allowSingletonField:minimumRiders===1})
 fail(Object.values(initial.groups).filter(g=>g.active).length===1,'combined 043BK.1 mode accepts one opening group only')
 fail(e.openingWeather.source==='synthetic_review_fixture'&&Array.isArray(e.openingWeather.courseBearingSegments),'synthetic weather and full course bearings are required')
 const weather=new DynamicRaceWeather(e.openingWeather,input.distanceKm,e.weatherIntervals)
 validateCobbledSchedule(e.materialSegments,input.distanceKm)
 validateSchedule(e.roadGeometry,input.distanceKm,r=>Object.keys(r).sort().join(',')==='cornerRadiusMeters,fromKm,toKm'&&
  (r.cornerRadiusMeters===null||Number.isFinite(r.cornerRadiusMeters)&&r.cornerRadiusMeters>=5&&r.cornerRadiusMeters<=2000),'road geometry')
 validateWetness(e.wetnessIntervals)
 fail(input.profilePoints.length>=2&&input.profilePoints[0].kilometre===0&&input.profilePoints.at(-1)!.kilometre===input.distanceKm,'complete terrain profile is required')
 for(let i=1;i<input.profilePoints.length;i++)fail(input.profilePoints[i].kilometre>input.profilePoints[i-1].kilometre,'terrain profile points must be strictly ordered')
 const caps=new Map<string,number>()
  preparedRidersByCaps.set(caps,new Map(Object.values(initial.riders).map(r=>[r.riderId,r])))
  preparedCobbleScoresByCaps.set(caps,new Map())
 fail(Array.isArray(e.descendingCapabilities)&&e.descendingCapabilities.length===input.riders.length,'one descending capability per stage rider is required')
 for(const c of e.descendingCapabilities){fail(c&&Object.keys(c).sort().join(',')==='riderId,score'&&typeof c.riderId==='string'&&Number.isFinite(c.score)&&c.score>=0&&c.score<=100&&!caps.has(c.riderId)&&input.riders.some(r=>r.riderId===c.riderId),
  'invalid or duplicate descending capability');caps.set(c.riderId,c.score)}
 fail(caps.size===0||caps.size===input.riders.length,'descending capabilities do not match stage roster')
  for(const r of input.riders){const attributes=attrForCobble(initial.riders[r.riderId]);
   preparedCobbleScoresByCaps.get(caps)!.set(r.riderId,cobbledSuitabilityScore(attributes))
   fail(Object.hasOwn(e.supply,r.riderId)&&Number.isFinite(e.supply[r.riderId])&&e.supply[r.riderId]>=.9&&e.supply[r.riderId]<=1,'one bounded supply multiplier per rider is required')}
 fail(Object.keys(e.supply).length===input.riders.length,'extra supply rows are not permitted')
  combineTimelines(e,weather,undefined,maximumTimelineBoundaries)
 return {initial,weather,caps}
}
function allSpatialBoundaries(e:CombinedMovementEvidence,roadWidthSegments?:readonly RoadWidthSegment[]){return [...new Set([
  ...e.stage.profilePoints.slice(1,-1).map(p=>p.kilometre),...e.materialSegments.slice(0,-1).map(s=>s.toKm),
  ...e.roadGeometry.slice(0,-1).map(s=>s.toKm),...(e.openingWeather.courseBearingSegments??[]).slice(0,-1).map(s=>s.toKm),
  ...(roadWidthSegments??[]).slice(0,-1).map(s=>s.toKm),
 ])].sort((a,b)=>a-b)}
// Invocation-scoped prepared roster index. The WeakMap key is the freshly
// validated capability map, so values cannot leak between evidence runs.
const preparedRidersByCaps=new WeakMap<object,ReadonlyMap<string,RiderState>>()
const preparedCobbleScoresByCaps=new WeakMap<object,Map<string,number>>()
function bk2Rider(e:CombinedMovementEvidence,caps:ReadonlyMap<string,number>,id:string){
 return preparedRidersByCaps.get(caps as object)?.get(id)??e.stage.riders.find(r=>r.riderId===id)! as RiderState
}
function bk2CobbleScore(e:CombinedMovementEvidence,caps:ReadonlyMap<string,number>,id:string){
 const cached=preparedCobbleScoresByCaps.get(caps as object)
 if(cached?.has(id))return cached.get(id)!
 const score=cobbledSuitabilityScore(attrForCobble(bk2Rider(e,caps,id)))
 cached?.set(id,score)
 return score
}
function roadWitness(e:CombinedMovementEvidence,caps:ReadonlyMap<string,number>,riderIds:readonly string[],km:number,second:number):RoadWitness{
 const geometry=roadAt(e.roadGeometry,km),wet=wetAt(e.wetnessIntervals,second),gradient=getStageTerrainSample(e.stage,km).gradientPercent
 const profileBoundaryKm=e.stage.profilePoints.find(p=>p.kilometre>km)?.kilometre??e.stage.distanceKm
 const riderCapsKmh=riderIds.slice().sort().map(riderId=>({riderId,speedCapKmh:calculateWetRoadSpeedCapKmh({surface:wet.surface,
  cornerRadiusMeters:geometry.cornerRadiusMeters,gradientPercent:gradient,descendingCapability:caps.get(riderId)!,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh})}))
 return {surface:wet.surface,cornerRadiusMeters:geometry.cornerRadiusMeters,gradientPercent:gradient,segmentFromKm:geometry.fromKm,segmentToKm:geometry.toKm,
  profileBoundaryKm,groupSpeedCapKmh:Math.min(...riderCapsKmh.map(c=>c.speedCapKmh)),riderCapsKmh}
}
function terrainAt(e:CombinedMovementEvidence,stateRiders:readonly RiderState[],km:number,adjustments?:Readonly<Record<string,number>>){
 return calculateGroupTerrainPace({riders:stateRiders,gradientPercent:getStageTerrainSample(e.stage,km).gradientPercent,
  minimumSpeedKmh:e.stage.settings.minimumSpeedKmh,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh,
  terrainCapabilityInfluence:COMBINED_SURFACE_POLICY.terrainCapabilityInfluence,groupType:'peloton',
  ...(adjustments?{experimentalEquipmentCapabilityAdjustments:adjustments}:{})})
}
export function calculateCombinedSurfaceSpeedKmh(args:{terrainSpeedKmh:number;cobbledSpeedFactor:number;weatherSpeedFactor:number;maximumSpeedKmh:number;tractionCapKmh:number}){
 const {terrainSpeedKmh,cobbledSpeedFactor,weatherSpeedFactor,maximumSpeedKmh,tractionCapKmh}=args
 fail([terrainSpeedKmh,cobbledSpeedFactor,weatherSpeedFactor,maximumSpeedKmh,tractionCapKmh].every(Number.isFinite)&&terrainSpeedKmh>0&&
  cobbledSpeedFactor>0&&cobbledSpeedFactor<=1.05&&weatherSpeedFactor>0&&maximumSpeedKmh>0&&tractionCapKmh>=0,'invalid composed movement factors')
 return Math.min(maximumSpeedKmh,terrainSpeedKmh*cobbledSpeedFactor*weatherSpeedFactor,tractionCapKmh)
}
export function runCombinedSurfacePhysicalStage(e:CombinedSurfaceEvidence):CombinedPhysicalReceipt{
 const {initial,weather,caps}=validateEvidence(e),combined=combineTimelines(e,weather),ids=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort()
 const energy=Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])) as Record<string,number>
 const weatherFatigue=Object.fromEntries(ids.map(id=>[id,0])) as Record<string,number>
 const boundaries=allSpatialBoundaries(e),ticks:any[]=[];let position=0,raceSecond=0,guard=0
 while(position<e.stage.distanceKm){
  fail(++guard<100000,'stage exceeded deterministic tick bound')
  const riders=ids.map(id=>({...initial.riders[id],energy:energy[id]}))
  const movement=integrateDynamicCourseWindTick(combined,e.stage.distanceKm,position,raceSecond,e.stage.settings.tickSeconds,
   (weatherFactor,km,second)=>{
    const terrain=terrainAt(e,riders,km??position),material=surfaceAt(e.materialSegments,km??position)
    const scoreFactors=ids.map(id=>cobbledSurfaceEffects(material.surface,cobbledSuitabilityScore(attrForCobble(initial.riders[id])),COBBLED_POLICY).speedFactor)
    const cobbleFactor=scoreFactors.reduce((a,b)=>a+b,0)/scoreFactors.length
    const road=roadWitness(e,caps,ids,km??position,second??raceSecond)
    return calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:terrain.appliedSpeedKmh,cobbledSpeedFactor:cobbleFactor,
     weatherSpeedFactor:weatherFactor,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh,tractionCapKmh:road.groupSpeedCapKmh})
   },boundaries)
  fail(movement.slices.length>0&&movement.elapsedSeconds>0,'movement tick produced no advancing slices')
  const slices:CombinedSlice[]=movement.slices.map(s=>{
   const time=s.weather!.fromSecond,weatherInterval=sourceWeatherAt(weather,time),wet=wetAt(e.wetnessIntervals,time),material=surfaceAt(e.materialSegments,s.fromKm)
   const terrain=terrainAt(e,riders,s.fromKm),road=roadWitness(e,caps,ids,s.fromKm,time)
   const cobbleFactors=Object.fromEntries(ids.map(id=>[id,cobbledSurfaceEffects(material.surface,cobbledSuitabilityScore(attrForCobble(initial.riders[id])),COBBLED_POLICY).energyMultiplier]))
   const groupFactor=ids.map(id=>cobbledSurfaceEffects(material.surface,cobbledSuitabilityScore(attrForCobble(initial.riders[id])),COBBLED_POLICY).speedFactor).reduce((a,b)=>a+b,0)/ids.length
   return {...s,materialSurface:material.surface,materialFromKm:material.fromKm,materialToKm:material.toKm,roadConstraint:road,
    sourceWeatherSnapshotId:weatherInterval.id,wetnessIntervalId:wet.id,terrainAppliedSpeedKmh:terrain.appliedSpeedKmh,
    terrainReferenceSpeedKmh:terrain.adjustedBaseSpeedKmh,cobbledGroupSpeedFactor:groupFactor,surfaceEnergyMultiplierByRider:cobbleFactors}
  })
  // Integrator weather slices preserve weather-only multipliers. Cobbled
  // workload modifiers remain a separate per-rider factor, applied exactly once.
  const riderRows=ids.map(id=>{
   const rider=initial.riders[id],baseSpeeds=slices.map(s=>s.terrainReferenceSpeedKmh),extra=slices.map(s=>s.surfaceEnergyMultiplierByRider[id])
   const work=calculateCourseWindEnergy({currentEnergy:energy[id],baseSpeedKmh:e.stage.settings.maximumSpeedKmh,gradientPercent:0,
    stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,recovery:rider.attributes.recovery},
    slices,e.supply[id],undefined,e.openingWeather,{baseSpeedKmhBySlice:baseSpeeds,additionalEnergyMultiplierBySlice:extra})
   const fatigue=calculateWeatherFatigueForSlices({currentRuntimeFatigue:weatherFatigue[id],tickSeconds:movement.elapsedSeconds,
    resistance:rider.attributes.resistance,recovery:rider.attributes.recovery},slices.map(s=>({seconds:s.seconds,multiplier:s.weather!.fatigueMultiplier})))
   return {riderId:id,openingEnergy:energy[id],energy:work.nextEnergy,energyCost:work.energyCost,uncappedCost:work.uncappedCost,
    supplyMultiplier:e.supply[id],workloadSlices:work.rows,weatherFatigueDiagnostic:fatigue}
  })
  const finished=movement.finished
  ticks.push({raceSecond,groupId:'g0',riderIds:ids.slice(),fromKm:position,toKm:movement.nextDistanceKm,elapsedSeconds:movement.elapsedSeconds,
   finished,movement:{...movement,slices},riders:riderRows})
  for(const row of riderRows){energy[row.riderId]=row.energy;weatherFatigue[row.riderId]=row.weatherFatigueDiagnostic.nextRuntimeFatigue}
  position=movement.nextDistanceKm;raceSecond+=movement.elapsedSeconds
  fail(finished||close(movement.elapsedSeconds,e.stage.settings.tickSeconds),'unfinished movement must cover the full tick')
  fail(finished||position<e.stage.distanceKm,'stage may not advance beyond finish')
 }
 const results=ids.map(riderId=>({riderId,finishTimeSeconds:raceSecond,energy:energy[riderId],rank:0})).sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((r,i)=>({...r,rank:i+1}))
 const classificationSha256=deterministicHashValue(results)
 const evidenceSha256=deterministicHashValue(e)
 const value={evidenceSha256,ticks,classification:results,classificationSha256,terminalEnergy:energy,terminalWeatherFatigueDiagnostic:weatherFatigue,
  official:false as const,hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const}
 return {...value,evidence:e,results,hash:deterministicHashValue(value)}
}
export function auditCombinedSurfaceReceipt(e:CombinedSurfaceEvidence,receipt:CombinedPhysicalReceipt):true{
 const {initial,weather,caps}=validateEvidence(e)
 fail(receipt&&receipt.official===false&&receipt.hostedWriteAllowed===false&&receipt.sportingAllowed===false&&receipt.accountingAllowed===false,'receipt authority flags are invalid')
 fail(Array.isArray(receipt.ticks)&&receipt.ticks.length>0&&Array.isArray(receipt.results)&&Array.isArray(receipt.classification),'malformed or empty combined receipt')
 fail(eq(receipt.evidence,e),'receipt evidence payload differs from the independently pinned input')
 const ids=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort(),energy=Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])) as Record<string,number>
 const fatigue=Object.fromEntries(ids.map(id=>[id,0])) as Record<string,number>,combined=combineTimelines(e,weather),boundaries=allSpatialBoundaries(e)
 fail(receipt.evidenceSha256===deterministicHashValue(e),'receipt is not bound to the reviewed synthetic evidence')
 let position=0,raceSecond=0,finished=false
 for(const [tickIndex,tick] of receipt.ticks.entries()){
  fail(!finished&&tick.raceSecond===raceSecond&&tick.groupId==='g0'&&eq(tick.riderIds,ids)&&tick.fromKm===position&&Array.isArray(tick.movement?.slices)&&tick.movement.slices.length>0,
   'tick chronology, group identity, membership or opening position is invalid')
  fail(tick.finished===tick.movement.finished&&tick.toKm===tick.movement.nextDistanceKm&&tick.movement.finished===(tick.toKm===e.stage.distanceKm),
   'finish status or terminal movement distance is inconsistent')
  let cursor=position,elapsed=0
  const slicePhysics:Array<{terrain:ReturnType<typeof terrainAt>;effects:ReturnType<typeof calculateWeatherPerformanceEffects>;surface:CobbledSurface}> = []
  for(const [sliceIndex,s] of tick.movement.slices.entries()){
   const time=raceSecond+elapsed,weatherInterval=sourceWeatherAt(weather,time),combinedInterval=sourceWeatherAt(combined,time),wet=wetAt(e.wetnessIntervals,time),material=surfaceAt(e.materialSegments,cursor),geometry=roadAt(e.roadGeometry,cursor)
   const terrain=terrainAt(e,ids.map(id=>({...initial.riders[id],energy:energy[id]})),cursor),road=roadWitness(e,caps,ids,cursor,time)
   const effects=calculateWeatherPerformanceEffects(weatherInterval.weather,cursor)
   const scoreFactors=ids.map(id=>cobbledSurfaceEffects(material.surface,cobbledSuitabilityScore(attrForCobble(initial.riders[id])),COBBLED_POLICY))
   const cobbleSpeed=scoreFactors.reduce((sum,f)=>sum+f.speedFactor,0)/ids.length
  const expectedSurfaceEnergy=Object.fromEntries(ids.map(id=>[id,cobbledSurfaceEffects(material.surface,
   cobbledSuitabilityScore(attrForCobble(initial.riders[id])),COBBLED_POLICY).energyMultiplier]))
  fail(close(tick.movement.slices[sliceIndex].terrainAppliedSpeedKmh,terrain.appliedSpeedKmh)&&
   close(tick.movement.slices[sliceIndex].terrainReferenceSpeedKmh,terrain.adjustedBaseSpeedKmh)&&
   close(tick.movement.slices[sliceIndex].cobbledGroupSpeedFactor,cobbleSpeed)&&
   eq(tick.movement.slices[sliceIndex].surfaceEnergyMultiplierByRider,expectedSurfaceEnergy),
   'terrain, cobbled group or per-rider surface workload witness differs from independent source calculations')
   fail(close(s.fromKm,cursor)&&s.seconds>0&&s.speedKmh>0&&close(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600)&&
    close(s.speedKmh,calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:terrain.appliedSpeedKmh,cobbledSpeedFactor:cobbleSpeed,
     weatherSpeedFactor:effects.speedMultiplier,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh,tractionCapKmh:road.groupSpeedCapKmh})),
    'slice distance or independently recalculated combined physical speed is invalid')
   const materialEnd=material.toKm,roadEnd=geometry.toKm,profileEnd=e.stage.profilePoints.find(p=>p.kilometre>cursor)?.kilometre??e.stage.distanceKm
   const bearingEnd=e.openingWeather.courseBearingSegments!.find(b=>cursor>=b.fromKm&&cursor<b.toKm)!.toKm
   const nextSpatial=Math.min(materialEnd,roadEnd,profileEnd,bearingEnd,...boundaries.filter(b=>b>cursor))
   const nextWeather=weather.intervals.find(i=>i.fromSecond>weatherInterval.fromSecond)?.fromSecond??Infinity
   const nextCombinedWeather=combined.intervals.find(i=>i.fromSecond>combinedInterval.fromSecond)?.fromSecond??Infinity
   const nextWet=e.wetnessIntervals.find(i=>i.fromSecond>wet.fromSecond)?.fromSecond??Infinity
   const boundaryTime=Math.min(raceSecond+e.stage.settings.tickSeconds,nextWeather,nextWet)
   const expectedSeconds=Math.min(boundaryTime-time,s.speedKmh>0?(nextSpatial-cursor)*3600/s.speedKmh:Infinity)
   const witnessedWeather=calculateWeatherPerformanceEffects(combinedInterval.weather,cursor)
   const expectedWeatherWitness={snapshotId:combinedInterval.id,fromSecond:time,toSecond:Math.min(time+s.seconds,nextCombinedWeather),
    speedMultiplier:witnessedWeather.speedMultiplier,fatigueMultiplier:witnessedWeather.fatigueGainMultiplier}
   fail(s.sourceWeatherSnapshotId===weatherInterval.id&&s.wetnessIntervalId===wet.id&&s.materialSurface===material.surface&&
    s.materialFromKm===material.fromKm&&s.materialToKm===material.toKm&&eq(s.roadConstraint,road)&&
    eq(s.weather,expectedWeatherWitness)&&
    close(s.energyMultiplier,Math.max(effects.energyConsumptionMultiplier,effects.staminaConsumptionMultiplier))&&
    s.toKm<=nextSpatial+1e-9&&close(s.seconds,expectedSeconds),
    'surface, weather, wetness, corner, terrain/profile/bearing boundary or slice duration witness is inconsistent')
  slicePhysics.push({terrain,effects,surface:material.surface})
   cursor=s.toKm;elapsed+=s.seconds
  }
  const movementKeys='averageSpeedKmh,elapsedSeconds,finished,nextDistanceKm,slices'
  const independentlyCalculatedAverage=elapsed>0?(cursor-position)*3600/elapsed:0
  fail(Object.keys(tick.movement).sort().join(',')===movementKeys&&close(cursor,tick.toKm)&&close(cursor,tick.movement.nextDistanceKm)&&
   close(elapsed,tick.elapsedSeconds)&&close(elapsed,tick.movement.elapsedSeconds)&&close(tick.movement.averageSpeedKmh,independentlyCalculatedAverage)&&
   (tick.finished?tick.elapsedSeconds<e.stage.settings.tickSeconds+1e-8:close(tick.elapsedSeconds,e.stage.settings.tickSeconds)),
   'tick movement summary, spatial coverage, complete duration or fractional finish is invalid')
  fail(Array.isArray(tick.riders)&&tick.riders.length===ids.length&&eq(tick.riders.map((r:any)=>r.riderId).sort(),ids),'tick workload roster is incomplete')
  const tickOpeningEnergy={...energy},tickOpeningFatigue={...fatigue},nextEnergy:Record<string,number>={},nextFatigue:Record<string,number>={}
  for(const work of tick.riders){
   const rider=initial.riders[work.riderId]
   fail(Object.keys(work).sort().join(',')==='energy,energyCost,openingEnergy,riderId,supplyMultiplier,uncappedCost,weatherFatigueDiagnostic,workloadSlices'&&
    work.supplyMultiplier===e.supply[work.riderId]&&Array.isArray(work.workloadSlices)&&work.workloadSlices.length===tick.movement.slices.length,
    'per-rider supply or complete workload receipt is malformed')
   fail(work.openingEnergy===tickOpeningEnergy[work.riderId],'per-rider workload opening reserve does not reconcile')
   let independentUncappedCost=0
   for(const [index,s] of tick.movement.slices.entries()){
    const physics=slicePhysics[index],terrain=physics.terrain
    const cobble=cobbledSurfaceEffects(physics.surface,cobbledSuitabilityScore(attrForCobble(rider)),COBBLED_POLICY).energyMultiplier
    // Keep the canonical floating-point operation order while independently
    // deriving the primitive: the simulator calculates one second of gross
    // workload, then scales that value by the exact slice duration. Computing
    // each component over the full duration is algebraically equivalent but
    // can round differently and corrupt the next strict opening reserve.
    const oneSecondMinutes=1/60,speedRatio=s.speedKmh/terrain.adjustedBaseSpeedKmh
    const baseCost=oneSecondMinutes*.1,speedCost=oneSecondMinutes*Math.max(0,speedRatio-.5)*.2
    const uphillCost=oneSecondMinutes*Math.max(0,s.roadConstraint.gradientPercent)*.03
    const downhillRelief=oneSecondMinutes*Math.min(Math.max(0,-s.roadConstraint.gradientPercent),10)*.01
    const attributeScore=rider.attributes.stamina*.5+rider.attributes.resistance*.3+rider.attributes.recovery*.2
    const efficiencyMultiplier=1-(attributeScore/100)*.4
    const grossCost=Math.max(0,baseCost+speedCost+uphillCost-downhillRelief)*s.seconds
    const uncappedCost=grossCost*efficiencyMultiplier*s.energyMultiplier*cobble*e.supply[work.riderId]
    const actual=work.workloadSlices[index],expected={...s,grossCost,efficiencyMultiplier,uncappedCost}
    fail(Object.keys(actual).sort().join(',')===Object.keys(expected).sort().join(',')&&
     eq({...actual,grossCost:0,efficiencyMultiplier:0,uncappedCost:0},{...expected,grossCost:0,efficiencyMultiplier:0,uncappedCost:0})&&
     close(actual.grossCost,grossCost)&&close(actual.efficiencyMultiplier,efficiencyMultiplier)&&close(actual.uncappedCost,uncappedCost),
     'independent per-slice gross, canonical efficiency, weather, local-grade, terrain, cobble or supply workload differs')
    independentUncappedCost+=uncappedCost
   }
   const independentNextEnergy=Math.max(0,tickOpeningEnergy[work.riderId]-independentUncappedCost)
   fail(close(work.uncappedCost,independentUncappedCost)&&close(work.energyCost,tickOpeningEnergy[work.riderId]-independentNextEnergy)&&
    close(work.energy,independentNextEnergy),'per-rider accumulated workload or terminal reserve does not reconcile')
   const fatigueExpected=calculateWeatherFatigueForSlices({currentRuntimeFatigue:tickOpeningFatigue[work.riderId],tickSeconds:tick.elapsedSeconds,
    resistance:rider.attributes.resistance,recovery:rider.attributes.recovery},tick.movement.slices.map((s:any)=>({seconds:s.seconds,multiplier:s.weather.fatigueMultiplier})))
   fail(eq(work.weatherFatigueDiagnostic,fatigueExpected),'canonical weather-fatigue diagnostic differs from chronological exposure')
   nextEnergy[work.riderId]=independentNextEnergy;nextFatigue[work.riderId]=fatigueExpected.nextRuntimeFatigue
  }
  Object.assign(energy,nextEnergy);Object.assign(fatigue,nextFatigue)
  // Match the movement integrator's canonical elapsedSeconds accumulation
  // exactly; summing the already validated slice durations can differ by an
  // ulp and then change the frozen terminal classification timestamp.
  position=cursor;raceSecond+=tick.movement.elapsedSeconds;finished=tick.finished
  fail(finished===(position===e.stage.distanceKm),'finish flags do not match the physical line')
  fail(finished||tickIndex<receipt.ticks.length-1,'receipt contains empty or extra post-finish ticks')
 }
 fail(finished&&receipt.ticks.at(-1)!.movement.finished,'combined receipt did not finish exactly once')
 const expectedResults=ids.map(riderId=>({riderId,finishTimeSeconds:raceSecond,energy:energy[riderId],rank:0})).sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((r,i)=>({...r,rank:i+1}))
 fail(eq(receipt.results,expectedResults)&&eq(receipt.classification,expectedResults)&&eq(receipt.terminalEnergy,energy)&&
  eq(receipt.terminalWeatherFatigueDiagnostic,fatigue)&&receipt.classificationSha256===deterministicHashValue(expectedResults),
  'terminal energy, fatigue diagnostic or classification does not reconcile')
 const hashValue={evidenceSha256:receipt.evidenceSha256,ticks:receipt.ticks,classification:receipt.classification,
  classificationSha256:receipt.classificationSha256,terminalEnergy:receipt.terminalEnergy,
  terminalWeatherFatigueDiagnostic:receipt.terminalWeatherFatigueDiagnostic,official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 fail(receipt.hash===deterministicHashValue(hashValue),'canonical combined receipt digest mismatch')
 return true
}
export function verifyCombinedSurfaceReplay(e:CombinedSurfaceEvidence,receipt:CombinedPhysicalReceipt){
 try{auditCombinedSurfaceReceipt(e,receipt);const expected=runCombinedSurfacePhysicalStage(e);return eq(receipt,expected)}catch{return false}
}

/**
 * 043BK.2 is an explicitly separate offline mode.  The 043BK.1 evidence,
 * simulation and receipt formats above remain frozen so its accepted hashes
 * and single-group behavior cannot drift as group pursuit is developed.
 */
export const COMBINED_GROUP_PURSUIT_POLICY=Object.freeze({
 id:'043BK2_combined_physical_groups_v1',
 separation:'043BJ_sustained_cobble_exposure_positive_constrained_deficit_at_tick_end',
 pursuit:'natural_group_pace_only_target_front_parent_no_speed_bonus',
 contact:'piecewise_constant_physical_intersection_recompute_merged_remainder',
 // BK2 deliberately bounds the admitted topology to three simultaneous
 // groups until broader simultaneous-contact stress evidence is available.
 maximumGroups:3,
 maximumContactsPerTick:1,
 authority:'offline_only_no_sporting_tour_or_hosted_write',
})
export const COMBINED_FULL_SCALE_POLICY=Object.freeze({
 id:'043BK6_full_scale_combined_physics_v1',minimumRiders:1,maximumRiders:200,maximumActiveGroups:8,
 maximumContactsPerTick:4,contactOrder:'earliest_absolute_second_then_sorted_group_ids',
 ambiguousConnectedContacts:'fail_closed',fullTickEnergyCap:'one_authoritative_tick_terminal_cap',
 authority:'offline_only_no_sporting_tour_or_hosted_write',
})
export type CombinedFullScaleEvidence=Readonly<{
 provenance:'synthetic_review_fixture';mode:'043BK6_full_scale_combined_physics_v1';physicalMode:'bk3'|'bk4'
 riderLifecycleVersion?:typeof BK6_RIDER_LIFECYCLE_VERSION
  /** Explicit offline-only BK6/BK3 chronological-contact admission. */
  contactScheduling?:'bk6_bk3_sequential_contacts_v1'
 /** Explicit staggered-start BK6/BK3 individual time trial. Receipt auditing is a separate ITT milestone. */
 individualTimeTrial?:BK6ITTStartSchedule
 topologyPolicy:typeof COMBINED_FULL_SCALE_POLICY
 stage:StageInput;openingWeather:StageWeatherInput;weatherIntervals:readonly WeatherInterval[]
 materialSegments:readonly CobbledSegment[];roadGeometry:readonly CombinedRoadGeometry[]
 wetnessIntervals:readonly CombinedWetnessInterval[];descendingCapabilities:readonly CombinedDescendingCapability[]
 supply:Readonly<Record<string,number>>;policy:typeof COMBINED_CROSSWIND_ECHELON_POLICY
 crosswindPolicy:CrosswindReviewPolicy;echelon:Readonly<{roadWidthSegments:readonly RoadWidthSegment[];policy:EchelonReviewPolicy}>
 equipment?:CombinedIncidentEquipmentEvidence['equipment'];incident?:CombinedIncidentEquipmentEvidence['incident']
 /** Frozen synthetic tour stock and equipment condition. The versioned model routes condition through the accepted 043AL capability adjustment. */
 playableTourState?:Readonly<{version:'uranius_playable_tour_resources_v1';provenance:'synthetic_review_fixture';
  equipmentPerformanceModel:'043AL_condition_scaled_road_skill_v1';equipmentPerformancePenaltyPctPerLostConditionPoint:0.2;
  repairKitRiderId?:string;repairResourceModel?:'uranius_playable_tour_incident_repair_v1';
  resourceOpeningByRider:Readonly<Record<string,Readonly<{energyGelUnits:number;repairKitUnits?:number;equipmentCondition:Readonly<Record<string,number>>}>>>}>
 /** Synthetic offline ownership map required only when BL3 tactical commands are enabled. */
 tacticalAuthority?:Readonly<{version:'043BL3C_synthetic_owner_map_v1';ownerByTeam:Readonly<Record<string,string>>}>
 /** Versioned bounded effort response; it is required with synthetic command authority. */
 tacticalModel?:BK6EffortModel
}>
export type CombinedFullScaleReceipt=Readonly<{
 receiptVersion:'043BK6_compact_physical_workload_refs_v2'|'043BK6_ITT_physical_receipt_v1';evidence:CombinedFullScaleEvidence;evidenceSha256:string;ticks:readonly any[];classification:readonly any[]
 classificationSha256:string;terminalEnergy:Readonly<Record<string,number>>;echelonTicks:readonly {tickIndex:number;raceSecond:number;groups:readonly {groupId:string;sliceCount:number}[]}[];incidentEvents?:readonly any[]
 equipmentAdjustments?:Readonly<Record<string,number>>;physicalMode:'bk3'|'bk4'
 tacticalCommands?:Readonly<ReturnType<typeof createBK6TacticalCommandTranscript>>
 riderLifecycle?:BK6RiderLifecycleState;withdrawalEvents?:readonly any[];terminalLifecycleEvents?:readonly any[]
 hash:string;official:false;hostedWriteAllowed:false;sportingAllowed:false;accountingAllowed:false
}>
export type CombinedFullScaleSessionState=Readonly<{
 raceId:string;stageId:string;completedTicks:number;currentSecond:number;complete:boolean
 activeGroups:readonly Readonly<{groupId:string;riderIds:readonly string[];positionKm:number;targetGroupId:string|null;
  energy:Readonly<Record<string,number>>;exposure:Readonly<Record<string,number>>;crosswindExposure?:Readonly<Record<string,number>>}>[]
 finishedAt:Readonly<Record<string,number>>;terminalEnergy:Readonly<Record<string,number>>;latestTick:Readonly<any>|null
  crosswindCooldown:readonly Readonly<{groupId:string;untilSecond:number}>[];usedGroupIds:readonly string[]
  incident:Readonly<{phase:string;started:boolean;repairUntil?:number;helperReleased?:boolean}>|null
 riderLifecycle?:BK6RiderLifecycleState
 individualTimeTrial?:Readonly<{version:typeof BK6_ITT_START_SCHEDULE_VERSION;scheduleSha256:string;startedRiderIds:readonly string[];
  waitingRiderIds:readonly string[];finishedRiderIds:readonly string[];withdrawnRiderIds:readonly string[]}>
}>
export type CombinedFullScaleCheckpoint=Readonly<{
 checkpointVersion:'043BL3B_bk6_tick_checkpoint_v1'|'043BL3C_bk6_tactical_checkpoint_v2'|'043AB03_bk6_lifecycle_checkpoint_v3'|'043AB03_bk6_lifecycle_tactical_checkpoint_v4'|'043ITT03_bk6_itt_checkpoint_v1'|'043ITT03_bk6_itt_tactical_checkpoint_v1';raceId:string;stageId:string;evidenceSha256:string
 completedTicks:number;nextTickSecond:number;runtime:Readonly<any>;checkpointSha256:string
}>
/** Local-store checkpoint envelope. Finalized tick evidence is held in the
 * transactionally appended race tick journal and expanded before restore. */
export type CombinedFullScaleArchivedCheckpoint=Readonly<{
 storageVersion:'043BL6_tick_archive_checkpoint_v1';checkpoint:Readonly<Omit<CombinedFullScaleCheckpoint,'checkpointSha256'|'runtime'> & {runtime:Readonly<any>}>;
 tickCount:number;storageSha256:string
}>
export type CombinedFullScaleTacticalCheckpoint=Readonly<Omit<CombinedFullScaleCheckpoint,'checkpointVersion'|'runtime'> & {
 checkpointVersion:'043BL3C_bk6_tactical_checkpoint_v2';runtime:Readonly<any>
}>
export type BK6TacticalCommandDecision=Readonly<{ordinal:number;commandId:string|null;sequence:number|null;requestedTick:number|null;
 observedRevision:number;status:'rejected'|'accepted'|'applied';reason:string|null}>
export interface CombinedFullScalePhysicsSession{
 advanceTicks(maxTicks?:number):CombinedFullScaleSessionState
 getCurrentState():CombinedFullScaleSessionState
 isComplete():boolean
 createCheckpoint():CombinedFullScaleCheckpoint
 createArchivedCheckpoint():CombinedFullScaleArchivedCheckpoint
 submitTacticalCommand(command:BK6TacticalCommandSubmission):Readonly<{accepted:boolean;reason:string|null;revision:number}>
 submitRiderWithdrawal(request:Readonly<{eventId:string;riderId:string;reason:BK6WithdrawalReason}>):Readonly<{accepted:boolean;reason:string|null;revision:number}>
 getTacticalCommandHistory():readonly BK6TacticalCommandRecord[]
 getTacticalCommandDecisions():readonly BK6TacticalCommandDecision[]
 finalize():CombinedFullScaleReceipt
}
export type BK2Topology=Readonly<{minimumRiders:number;maximumGroups:number;maximumContactsPerTick:number}>
const BK2_LEGACY_TOPOLOGY:BK2Topology={minimumRiders:24,maximumGroups:3,maximumContactsPerTick:1}
const BK6_TOPOLOGY:BK2Topology={minimumRiders:1,maximumGroups:COMBINED_FULL_SCALE_POLICY.maximumActiveGroups,
 maximumContactsPerTick:COMBINED_FULL_SCALE_POLICY.maximumContactsPerTick}
const combinedDiagnostics={physicalSimulationInvocations:0,fullScaleRunnerInvocations:0}
export function resetCombinedPhysicalDiagnostics():void{combinedDiagnostics.physicalSimulationInvocations=0;combinedDiagnostics.fullScaleRunnerInvocations=0}
export function readCombinedPhysicalDiagnostics(){return {...combinedDiagnostics}}
export interface CombinedGroupPursuitEvidence extends Omit<CombinedSurfaceEvidence,'mode'|'policy'>{
 readonly mode:'043BK2_combined_group_pursuit_v1'
 readonly policy:typeof COMBINED_GROUP_PURSUIT_POLICY
 readonly riderLifecycleVersion?:typeof BK6_RIDER_LIFECYCLE_VERSION
}
export interface CombinedGroupPursuitReceipt{
 readonly evidence:CombinedGroupPursuitEvidence;readonly evidenceSha256:string;readonly ticks:readonly any[]
 readonly classification:readonly {riderId:string;finishTimeSeconds:number;rank:number;energy:number}[]
 readonly classificationSha256:string;readonly terminalEnergy:Readonly<Record<string,number>>
 readonly tacticalCommands?:Readonly<ReturnType<typeof createBK6TacticalCommandTranscript>>
 readonly riderLifecycle?:BK6RiderLifecycleState;readonly withdrawalEvents?:readonly any[];readonly terminalLifecycleEvents?:readonly any[]
 readonly hash:string;readonly official:false;readonly hostedWriteAllowed:false;readonly sportingAllowed:false;readonly accountingAllowed:false
}
export const COMBINED_CROSSWIND_ECHELON_POLICY=Object.freeze({
 id:'043BK3_combined_crosswind_echelon_v1',
 formation:'043BG_discrete_individual_shelter_rotation_v1',
 separation:'043BF_lateral_exposure_positive_constrained_deficit_v1',
 overlapPrecedence:'cobble_then_crosswind_single_split_per_group_tick',
 topology:'BK2_three_active_groups_one_contact_per_tick',
 energy:'canonical_gross_efficiency_weather_surface_supply_shelter_once_terminal_cap_once',
 roadWidthBoundary:'exact_spatial_boundary',rotationBoundary:'exact_world_time_boundary',
})
export interface CombinedCrosswindEchelonEvidence extends Omit<CombinedGroupPursuitEvidence,'mode'|'policy'> {
 readonly mode:'043BK3_combined_crosswind_echelon_v1'
 readonly policy:typeof COMBINED_CROSSWIND_ECHELON_POLICY
 readonly crosswindPolicy:CrosswindReviewPolicy
 readonly echelon:{readonly roadWidthSegments:readonly RoadWidthSegment[];readonly policy:EchelonReviewPolicy}
}
export interface CombinedCrosswindEchelonReceipt extends Omit<CombinedGroupPursuitReceipt,'evidence'|'hash'> {
 readonly evidence:CombinedCrosswindEchelonEvidence;readonly hash:string;readonly echelonTicks:readonly any[]
}
export const COMBINED_INCIDENT_EQUIPMENT_POLICY=Object.freeze({
 id:'043BK4_combined_incident_equipment_v1',base:'043BK3_combined_crosswind_echelon_v1',
 incident:'one_frozen_tick_aligned_controlled_mechanical_repair_once_only_energy_loss',
 helper:'same_team_quarter_pace_during_repair_wait_pickup_then_physical_parent_pursuit',
 equipment:'043AL_historical_road_skill_score_normalized_capability_adjustment_once',
 wear:'frozen_condition_only_no_dynamic_wear_or_durable_resource_mutation',
 topology:'BK2_three_active_groups_one_contact_per_tick_no_chained_contacts',
 authority:'offline_synthetic_no_sporting_no_multistage_no_hosted_write',
})
const BK4_COMPONENTS=['frame','wheelset','tires','groupset','helmet','shoes'] as const
export interface CombinedIncidentEquipmentEvidence extends Omit<CombinedCrosswindEchelonEvidence,'mode'|'policy'> {
 readonly mode:'043BK4_combined_incident_equipment_v1';readonly policy:typeof COMBINED_INCIDENT_EQUIPMENT_POLICY
 readonly equipment:{readonly provenance:'synthetic_review_fixture';readonly terrainProfile:'flat'|'hilly'|'mountain'|'cobbled';readonly rows:readonly {
  readonly riderId:string;readonly teamId:string;readonly equipmentStagePerformancePct:number
  readonly components:readonly {readonly category:typeof BK4_COMPONENTS[number];readonly resourceId:string;readonly conditionPercent:number}[]
 }[]}
 readonly incident:{readonly provenance:'synthetic_review_fixture';readonly incidentId:string;readonly riderId:string;readonly helperRiderId:string|null;
  readonly onsetSecond:number;readonly repairSeconds:number;readonly energyLossPoints:number}
}
export interface CombinedIncidentEquipmentReceipt extends Omit<CombinedCrosswindEchelonReceipt,'evidence'|'hash'> {
 readonly evidence:CombinedIncidentEquipmentEvidence;readonly hash:string;readonly incidentEvents:readonly any[]
 readonly equipmentAdjustments:Readonly<Record<string,number>>
}
type BK2PursuitEligibility={evaluatedAtSecond:number;targetGroupId:string|null;localCrosswindKmh:number|null;thresholdKmh:number;
 eligible:boolean;reason:'no_target'|'target_missing'|'target_not_ahead'|'target_not_front'|'strong_crosswind'|'weakening_wind'}
type BK2Group={groupId:string;riderIds:string[];position:number;energy:Record<string,number>;exposure:Record<string,number>;
 crosswindExposure?:Record<string,number>;targetGroupId:string|null;pursuitEligibility?:BK2PursuitEligibility;finished:boolean}
type BK6CoreResumeState={groups:BK2Group[];crosswindCooldown:[string,number][];finishedAt:Record<string,number>;
 terminalEnergy:Record<string,number>;usedIds:string[];ticks:any[];second:number;guard:number;incident:BK4Runtime|null;
 tacticalRuntime?:BK6TacticalRuntime;lifecycleRuntime?:BK6LifecycleRuntime;startedRiderIds?:string[]}
type BK2Slice=CombinedSlice&{groupId:string;riderIds:readonly string[];raceSecond:number}
type BK3Context={readonly roadWidths:readonly RoadWidthSegment[];readonly echelonPolicy:EchelonReviewPolicy;readonly crosswindPolicy:CrosswindReviewPolicy;
 readonly equipmentAdjustments?:Readonly<Record<string,number>>;readonly tacticalRuntime?:BK6TacticalRuntime}
type BK6TacticalRuntime={authority:Readonly<Record<string,string>>;model:BK6EffortModel;submissions:BK6TacticalCommandSubmission[];pending:BK6TacticalCommandSubmission[];
 records:BK6TacticalCommandRecord[];decisions:BK6TacticalCommandDecision[];appliedIds:Set<string>;sequenceIds:Set<number>;riderTickKeys:Set<string>;
 activeEffortByRider:Record<string,number>;scheduledForReplay?:readonly BK6TacticalCommandRecord[]}
type BK6LifecycleRuntime={state:BK6RiderLifecycleState;pending:Readonly<{eventId:string;riderId:string;reason:BK6WithdrawalReason;applicationTick:number}>[];events:any[];terminalEvents:any[]}
type BK4Runtime={readonly card:CombinedIncidentEquipmentEvidence['incident'];readonly teams:ReadonlyMap<string,string>;
 readonly adjustments:Readonly<Record<string,number>>;started:boolean;phase:'pending'|'repair'|'pickup'|'pursuit'|'complete';
 affectedGroupId?:string;helperGroupId?:string|null;parentGroupId?:string;repairUntil?:number;helperReleased?:boolean;events:any[]}
const bk2Fail:(ok:unknown,message:string)=>asserts ok=(ok,message)=>{if(!ok)throw Error(`043BK.2 ${message}`)}
function bk2AsBK1(e:CombinedGroupPursuitEvidence):CombinedSurfaceEvidence{
 const {riderLifecycleVersion:_,...base}=e
 return {...base,mode:'043BK1_combined_surface_terrain_weather_v1',policy:COMBINED_SURFACE_POLICY}
}
function validateBK2(e:CombinedGroupPursuitEvidence,topology:BK2Topology=BK2_LEGACY_TOPOLOGY){
 bk2Fail(e&&e.provenance==='synthetic_review_fixture'&&e.mode==='043BK2_combined_group_pursuit_v1','explicit 043BK.2 mode is required')
 bk2Fail(eq(e.policy,COMBINED_GROUP_PURSUIT_POLICY),'unsupported group pursuit policy')
  const base=bk2AsBK1(e),validated=validateEvidence(base,topology.minimumRiders,topology===BK6_TOPOLOGY?2048:512)
 bk2Fail(['descendingCapabilities,materialSegments,mode,openingWeather,policy,provenance,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals',
  'descendingCapabilities,materialSegments,mode,openingWeather,policy,provenance,riderLifecycleVersion,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals'].includes(Object.keys(e).sort().join(','))&&
  (e.riderLifecycleVersion===undefined||e.riderLifecycleVersion===BK6_RIDER_LIFECYCLE_VERSION&&topology===BK6_TOPOLOGY),
  'unknown or missing group pursuit evidence fields')
  bk2Fail(validated.initial.groups[Object.keys(validated.initial.groups)[0]].riderIds.length>=topology.minimumRiders,
   `at least ${topology.minimumRiders} stage riders are required`)
 return {...validated,base}
}
function bk3AsBK2(e:CombinedCrosswindEchelonEvidence):CombinedGroupPursuitEvidence{
 const {crosswindPolicy:_,echelon:__,...base}=e
 return {...base,mode:'043BK2_combined_group_pursuit_v1',policy:COMBINED_GROUP_PURSUIT_POLICY}
}
function validateBK3(e:CombinedCrosswindEchelonEvidence,topology:BK2Topology=BK2_LEGACY_TOPOLOGY){
 bk2Fail(e&&e.provenance==='synthetic_review_fixture'&&e.mode==='043BK3_combined_crosswind_echelon_v1','explicit 043BK.3 mode is required')
 bk2Fail(['crosswindPolicy,descendingCapabilities,echelon,materialSegments,mode,openingWeather,policy,provenance,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals',
  'crosswindPolicy,descendingCapabilities,echelon,materialSegments,mode,openingWeather,policy,provenance,riderLifecycleVersion,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals'].includes(Object.keys(e).sort().join(','))&&
  (e.riderLifecycleVersion===undefined||e.riderLifecycleVersion===BK6_RIDER_LIFECYCLE_VERSION&&topology===BK6_TOPOLOGY),
  'unknown or missing combined crosswind/echelon evidence fields')
 bk2Fail(eq(e.policy,COMBINED_CROSSWIND_ECHELON_POLICY),'unsupported combined crosswind/echelon policy')
 bk2Fail(e.echelon&&Object.keys(e.echelon).sort().join(',')==='policy,roadWidthSegments','complete frozen echelon evidence is required')
 validateEchelonReviewPolicy(e.echelon.policy);validateRoadWidthSegments(e.echelon.roadWidthSegments,e.stage.distanceKm)
 const p=e.crosswindPolicy
 bk2Fail(p&&Object.keys(p).sort().join(',')==='belowThresholdRecoverySecondsPerSecond,maximumActiveGroups,minimumCapabilityGap,minimumLateralWindKmh,minimumPaceDeficitKmh,provenance,pursuitWindKmh,requiredExposureSeconds,splitCooldownSeconds'&&
  p.provenance==='synthetic_review_fixture'&&Number.isFinite(p.minimumLateralWindKmh)&&p.minimumLateralWindKmh>=10&&p.minimumLateralWindKmh<=40&&
  Number.isFinite(p.requiredExposureSeconds)&&p.requiredExposureSeconds>=30&&p.requiredExposureSeconds<=600&&
  Number.isFinite(p.belowThresholdRecoverySecondsPerSecond)&&p.belowThresholdRecoverySecondsPerSecond>=0&&p.belowThresholdRecoverySecondsPerSecond<=2&&
  Number.isFinite(p.minimumCapabilityGap)&&p.minimumCapabilityGap>=1&&p.minimumCapabilityGap<=30&&
  Number.isFinite(p.minimumPaceDeficitKmh)&&p.minimumPaceDeficitKmh>=0&&p.minimumPaceDeficitKmh<=5&&
  Number.isFinite(p.splitCooldownSeconds)&&p.splitCooldownSeconds>=30&&p.splitCooldownSeconds<=900&&
   Number.isFinite(p.pursuitWindKmh)&&p.pursuitWindKmh>=0&&p.pursuitWindKmh<p.minimumLateralWindKmh&&p.maximumActiveGroups===topology.maximumGroups,
   topology.maximumGroups===BK2_LEGACY_TOPOLOGY.maximumGroups
    ?'crosswind policy must be bounded and obey the BK2 three-group topology'
    :'crosswind policy must match its explicitly admitted group topology')
  const base=validateBK2(bk3AsBK2(e),topology)
 return {...base,context:{roadWidths:e.echelon.roadWidthSegments,echelonPolicy:e.echelon.policy,crosswindPolicy:e.crosswindPolicy}}
}
function bk4AsBK3(e:CombinedIncidentEquipmentEvidence):CombinedCrosswindEchelonEvidence{
 const {mode:_,policy:__,equipment:___,incident:____,...base}=e
 return {...base,mode:'043BK3_combined_crosswind_echelon_v1',policy:COMBINED_CROSSWIND_ECHELON_POLICY}
}
function validateBK4(e:CombinedIncidentEquipmentEvidence,topology:BK2Topology=BK2_LEGACY_TOPOLOGY){
 bk2Fail(e&&e.provenance==='synthetic_review_fixture'&&e.mode==='043BK4_combined_incident_equipment_v1',
  'explicit 043BK.4 mode is required')
 bk2Fail(Object.keys(e).sort().join(',')==='crosswindPolicy,descendingCapabilities,echelon,equipment,incident,materialSegments,mode,openingWeather,policy,provenance,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals',
  'unknown or missing incident/equipment evidence fields')
 bk2Fail(eq(e.policy,COMBINED_INCIDENT_EQUIPMENT_POLICY),'unsupported incident/equipment policy')
  const base=bk4AsBK3(e),validated=validateBK3(base,topology),input=e.stage,card=e.incident
 bk2Fail(e.equipment&&Object.keys(e.equipment).sort().join(',')==='provenance,rows,terrainProfile'&&e.equipment.provenance==='synthetic_review_fixture'&&
  ['flat','hilly','mountain','cobbled'].includes(e.equipment.terrainProfile)&&Array.isArray(e.equipment.rows)&&
  e.equipment.rows.length===input.riders.length,'complete frozen equipment setup and performance rows are required')
 const category=calculateStageProfileCategory(input).category
 bk2Fail(category===(e.equipment.terrainProfile==='cobbled'?'flat':e.equipment.terrainProfile),
  'equipment profile does not match the reviewed stage terrain')
 const teamByRider=new Map(input.riders.map(r=>[r.riderId,r.teamId])),equipmentIds=new Set<string>(),resourceIds=new Set<string>(),adjustments:Record<string,number>={}
 const equipmentByRider=new Set<string>()
 for(const row of e.equipment.rows){
  bk2Fail(row&&Object.keys(row).sort().join(',')==='components,equipmentStagePerformancePct,riderId,teamId'&&
   typeof row.riderId==='string'&&teamByRider.get(row.riderId)===row.teamId&&!equipmentByRider.has(row.riderId)&&
   Number.isFinite(row.equipmentStagePerformancePct)&&row.equipmentStagePerformancePct>=-20&&row.equipmentStagePerformancePct<=20&&
   Array.isArray(row.components)&&row.components.length===BK4_COMPONENTS.length,'invalid or duplicate complete equipment row')
  equipmentByRider.add(row.riderId);const components=new Set<string>()
  for(const component of row.components){
   bk2Fail(component&&Object.keys(component).sort().join(',')==='category,conditionPercent,resourceId'&&
    (BK4_COMPONENTS as readonly string[]).includes(component.category)&&!components.has(component.category)&&
    typeof component.resourceId==='string'&&/^[a-zA-Z0-9:_-]{1,96}$/.test(component.resourceId)&&!resourceIds.has(component.resourceId)&&
    Number.isFinite(component.conditionPercent)&&component.conditionPercent>=0&&component.conditionPercent<=100,
    'equipment identity, category or starting condition is invalid')
   components.add(component.category);resourceIds.add(component.resourceId)
  }
  bk2Fail(components.size===BK4_COMPONENTS.length,'six distinct equipment components are required for every rider')
  const rider=input.riders.find(r=>r.riderId===row.riderId) as RiderState
  bk2Fail(row.equipmentStagePerformancePct===0||Math.min(...row.components.map((c:{conditionPercent:number})=>c.conditionPercent))>0,
   'non-neutral equipment effect requires a usable frozen component setup')
  const raw=historicalRoadSkillScore(rider.attributes,e.equipment.terrainProfile)
  const adjustment=Math.round((raw*Math.max(-20,Math.min(20,row.equipmentStagePerformancePct))/100+Number.EPSILON)*10000)/10000
  adjustments[row.riderId]=adjustment
 }
 bk2Fail(equipmentByRider.size===input.riders.length,'equipment rows do not cover the roster exactly')
 bk2Fail(card&&Object.keys(card).sort().join(',')==='energyLossPoints,helperRiderId,incidentId,onsetSecond,provenance,repairSeconds,riderId'&&
  card.provenance==='synthetic_review_fixture'&&/^[A-Za-z0-9_-]{1,64}$/.test(card.incidentId)&&
  Number.isSafeInteger(card.onsetSecond)&&card.onsetSecond>=input.settings.tickSeconds&&card.onsetSecond%input.settings.tickSeconds===0&&
  Number.isSafeInteger(card.repairSeconds)&&card.repairSeconds>0&&card.repairSeconds<=3600&&card.repairSeconds%input.settings.tickSeconds===0&&
  card.onsetSecond+card.repairSeconds<=input.distanceKm*3600/input.settings.minimumSpeedKmh+input.settings.tickSeconds&&
  Number.isFinite(card.energyLossPoints)&&card.energyLossPoints>=0&&card.energyLossPoints<=100&&
  teamByRider.has(card.riderId)&&(card.helperRiderId===null||typeof card.helperRiderId==='string'&&
   card.helperRiderId!==card.riderId&&teamByRider.has(card.helperRiderId)&&teamByRider.get(card.helperRiderId)===teamByRider.get(card.riderId)),
  'one tick-aligned controlled repair card with an eligible same-team optional helper is required')
 bk2Fail(!input.riders.some(r=>r.equipment!==undefined),'equipment effects must be bound by the reviewed complete setup, not duplicated on rider attributes')
 const teams=new Map(teamByRider)
 return {...validated,base,context:{...validated.context,equipmentAdjustments:adjustments},runtime:{card,teams,adjustments,started:false,phase:'pending' as const,events:[] as any[]}}
}
function bk2Physics(e:CombinedMovementEvidence,caps:ReadonlyMap<string,number>,ids:readonly string[],energies:Readonly<Record<string,number>>,km:number,second:number,
 weatherFactor:number,adjustments?:Readonly<Record<string,number>>,effortMultipliers?:Readonly<Record<string,number>>){
 const riders=ids.map(id=>({...bk2Rider(e,caps,id),stageStatus:'racing',energy:energies[id]})) as RiderState[]
 const terrain=terrainAt(e,riders,km,adjustments),material=surfaceAt(e.materialSegments,km),road=roadWitness(e,caps,ids,km,second)
 const factors=ids.map(id=>cobbledSurfaceEffects(material.surface,bk2CobbleScore(e,caps,id),COBBLED_POLICY))
 const cobbleSpeed=factors.reduce((a,f)=>a+f.speedFactor,0)/factors.length
 const effortPower=ids.reduce((sum,id)=>sum+(effortMultipliers?.[id]??1),0)/ids.length
 const effortSpeedFactor=Math.cbrt(effortPower)
 const speed=calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:terrain.appliedSpeedKmh,cobbledSpeedFactor:cobbleSpeed,
  weatherSpeedFactor:weatherFactor*effortSpeedFactor,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh,tractionCapKmh:road.groupSpeedCapKmh})
 return {terrain,material,road,factors,cobbleSpeed,speed}
}
function bk2Enrich(e:CombinedMovementEvidence,caps:ReadonlyMap<string,number>,ids:readonly string[],energies:Readonly<Record<string,number>>,
slices:ReturnType<typeof integrateDynamicCourseWindTick>['slices'],weather:DynamicRaceWeather,context?:BK3Context,groupId='g0',disableShelter=false):BK2Slice[]{
 const accumulatedCost:Record<string,number>=Object.fromEntries(ids.map(id=>[id,0]))
 return slices.map(s=>{
  const second=s.weather!.fromSecond,source=sourceWeatherAt(weather,second),material=surfaceAt(e.materialSegments,s.fromKm)
  const physics=bk2Physics(e,caps,ids,energies,s.fromKm,second,s.weather!.speedMultiplier,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider)
  const enriched:BK2Slice={...s,groupId,riderIds:ids.slice(),raceSecond:second,materialSurface:material.surface,materialFromKm:material.fromKm,materialToKm:material.toKm,
   roadConstraint:physics.road,sourceWeatherSnapshotId:source.id,wetnessIntervalId:wetAt(e.wetnessIntervals,second).id,
   terrainAppliedSpeedKmh:physics.terrain.appliedSpeedKmh,terrainReferenceSpeedKmh:physics.terrain.adjustedBaseSpeedKmh,
   cobbledGroupSpeedFactor:physics.cobbleSpeed,surfaceEnergyMultiplierByRider:Object.fromEntries(ids.map(id=>[id,
    cobbledSurfaceEffects(material.surface,bk2CobbleScore(e,caps,id),COBBLED_POLICY).energyMultiplier]))}
  const effortByRider=context?.tacticalRuntime?.activeEffortByRider
  if(effortByRider){
   const active=Object.fromEntries(ids.filter(id=>(effortByRider[id]??1)>1).map(id=>[id,effortByRider[id]]))
   if(Object.keys(active).length)enriched.effortMultiplierByRider=active
  }
  if(context){
   const localWeather=weatherAtCourseKm(source.weather,s.fromKm),wind=calculateDirectionalWindEffects(localWeather)
   const built=buildEchelonFormation({groupId,roadWidthMeters:roadWidthAtCourseKm(context.roadWidths,s.fromKm),
    lateralFromRightKmh:wind.lateralFromRightKmh,headwindKmh:wind.headwindKmh,tailwindKmh:wind.tailwindKmh,
    rotationOrdinal:Math.floor(second/context.echelonPolicy.rotationDurationSeconds),policy:context.echelonPolicy,
    riders:ids.map(id=>({riderId:id,energy:Math.max(0,energies[id]-accumulatedCost[id]),flat:bk2Rider(e,caps,id).attributes.flat,
     teamwork:bk2Rider(e,caps,id).attributes.teamwork}))})
   const formation=disableShelter?{...built,positions:built.positions.map(p=>({...p,shelterEnergyMultiplier:1}))}:built
   const shelter=Object.fromEntries(formation.positions.map(p=>[p.riderId,p.shelterEnergyMultiplier]))
   enriched.echelonFormation=formation;enriched.echelonShelterMultiplierByRider=shelter
   for(const id of ids){
    const rider=bk2Rider(e,caps,id)
     const currentEnergy=Math.max(0,energies[id]-accumulatedCost[id])
     const canonical=calculateRiderEnergyCost({currentEnergy,baseSpeedKmh:physics.terrain.adjustedBaseSpeedKmh,
     gradientPercent:physics.road.gradientPercent,stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,
     recovery:rider.attributes.recovery,speedKmh:s.speedKmh,tickSeconds:1})
    const gross=canonical.grossEnergyCost*s.seconds
    const cost=gross*canonical.efficiencyMultiplier*s.energyMultiplier*enriched.surfaceEnergyMultiplierByRider[id]*e.supply[id]*shelter[id]*
     (enriched.effortMultiplierByRider?.[id]??1)
    accumulatedCost[id]+=cost
   }
  }
  return enriched
 })
}
function bk2Work(e:CombinedMovementEvidence,caps:ReadonlyMap<string,number>,ids:readonly string[],opening:Readonly<Record<string,number>>,slices:readonly BK2Slice[],compactWorkloadRefs=false){
 const workloadRef=(slice:BK2Slice,sliceIndex:number,riderId:string)=>{
  if(!slice.weather)throw Error('compact workload reference requires a canonical weather interval')
  return {raceSecond:slice.raceSecond,groupId:slice.groupId,riderId,sliceIndex,fromSecond:slice.weather.fromSecond,toSecond:slice.weather.toSecond}
 }
 const rows:any[]=[];const after:Record<string,number>={}
 for(const id of ids){
   const rider=bk2Rider(e,caps,id)
  if(!slices.length)continue
  if(slices.some(s=>s.echelonShelterMultiplierByRider!==undefined)){
   let uncappedCost=0
    const workloadSlices=slices.map((s,sliceIndex)=>{
    const canonical=calculateRiderEnergyCost({currentEnergy:Math.max(0,opening[id]-uncappedCost),baseSpeedKmh:s.terrainReferenceSpeedKmh,
     gradientPercent:s.roadConstraint.gradientPercent,stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,
     recovery:rider.attributes.recovery,speedKmh:s.speedKmh,tickSeconds:1})
    const grossCost=canonical.grossEnergyCost*s.seconds
    const shelter=s.echelonShelterMultiplierByRider?.[id]??NaN
    const effort=s.effortMultiplierByRider?.[id]??1
    const cost=grossCost*canonical.efficiencyMultiplier*s.energyMultiplier*s.surfaceEnergyMultiplierByRider[id]*e.supply[id]*shelter*effort
     const row=compactWorkloadRefs?{sliceRef:workloadRef(s,sliceIndex,id),grossCost,efficiencyMultiplier:canonical.efficiencyMultiplier,uncappedCost:cost}:
      {...s,grossCost,efficiencyMultiplier:canonical.efficiencyMultiplier,uncappedCost:cost}
    uncappedCost+=cost;return row
   })
   const nextEnergy=Math.max(0,opening[id]-uncappedCost);after[id]=nextEnergy
   rows.push({riderId:id,openingEnergy:opening[id],energy:nextEnergy,energyCost:opening[id]-nextEnergy,uncappedCost,
    supplyMultiplier:e.supply[id],workloadSlices});continue
  }
  const work=calculateCourseWindEnergy({currentEnergy:opening[id],baseSpeedKmh:e.stage.settings.maximumSpeedKmh,gradientPercent:0,
   stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,recovery:rider.attributes.recovery},slices,e.supply[id],undefined,e.openingWeather,
   {baseSpeedKmhBySlice:slices.map(s=>s.terrainReferenceSpeedKmh),additionalEnergyMultiplierBySlice:slices.map(s=>s.surfaceEnergyMultiplierByRider[id]*
    (s.echelonShelterMultiplierByRider?.[id]??1)*(s.effortMultiplierByRider?.[id]??1))})
   const workloadSlices=compactWorkloadRefs?work.rows.map((row:any,index:number)=>({sliceRef:workloadRef(slices[index],index,id),
    grossCost:row.grossCost,efficiencyMultiplier:row.efficiencyMultiplier,uncappedCost:row.uncappedCost})):work.rows
   after[id]=work.nextEnergy;rows.push({riderId:id,openingEnergy:opening[id],energy:work.nextEnergy,energyCost:work.energyCost,uncappedCost:work.uncappedCost,
    supplyMultiplier:e.supply[id],workloadSlices})
 }
 return {rows,after}
}
function crosswindExposureStep(context:BK3Context,slice:BK2Slice,riderId:string,current:number){
 const position=slice.echelonFormation?.positions.find(p=>p.riderId===riderId)
 bk2Fail(position,'crosswind exposure requires a witnessed individual formation slot')
 const policy=context.crosswindPolicy
 return Math.abs(position.lateralFromRightKmh)>=policy.minimumLateralWindKmh?
  current+slice.seconds*position.exposureRate:Math.max(0,current-slice.seconds*policy.belowThresholdRecoverySecondsPerSecond)
}
function pursuitEligibilityAt(e:CombinedMovementEvidence,weather:DynamicRaceWeather,groups:readonly BK2Group[],group:BK2Group,second:number,context:BK3Context):BK2PursuitEligibility{
 const targetId=group.targetGroupId,threshold=context.crosswindPolicy.pursuitWindKmh
 if(!targetId)return {evaluatedAtSecond:second,targetGroupId:null,localCrosswindKmh:null,thresholdKmh:threshold,eligible:false,reason:'no_target'}
 const target=groups.find(candidate=>!candidate.finished&&candidate.groupId===targetId)
 if(!target)return {evaluatedAtSecond:second,targetGroupId:targetId,localCrosswindKmh:null,thresholdKmh:threshold,eligible:false,reason:'target_missing'}
 const local=calculateDirectionalWindEffects(weatherAtCourseKm(sourceWeatherAt(weather,second).weather,group.position)).crosswindKmh
 if(target.position<=group.position+1e-9)return {evaluatedAtSecond:second,targetGroupId:targetId,localCrosswindKmh:local,thresholdKmh:threshold,eligible:false,reason:'target_not_ahead'}
 if(target.targetGroupId!==null)return {evaluatedAtSecond:second,targetGroupId:targetId,localCrosswindKmh:local,thresholdKmh:threshold,eligible:false,reason:'target_not_front'}
 return {evaluatedAtSecond:second,targetGroupId:targetId,localCrosswindKmh:local,thresholdKmh:threshold,
  eligible:local<=threshold,reason:local<=threshold?'weakening_wind':'strong_crosswind'}
}
function crosswindCapabilityScores(e:CombinedMovementEvidence,ids:readonly string[],energies:Readonly<Record<string,number>>,km:number){
 const riders=ids.map(id=>({...e.stage.riders.find(r=>r.riderId===id)! as RiderState,stageStatus:'racing' as const,energy:energies[id]}))
 const pace=calculatePelotonBasePace({riders,experimentalTerrainGradientPercent:getStageTerrainSample(e.stage,km).gradientPercent,
  minimumSpeedKmh:e.stage.settings.minimumSpeedKmh,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh})
 return Object.fromEntries(pace.riderContributions.map(row=>[row.riderId,row.capabilityScore]))
}
function bk2Movement(e:CombinedMovementEvidence,caps:ReadonlyMap<string,number>,group:BK2Group,weather:DynamicRaceWeather,combined:DynamicRaceWeather,
second:number,duration:number,boundaries:readonly number[],context?:BK3Context,extension?:BK4Runtime,compactWorkloadRefs=false,disableShelter=false){
 const roster=group.riderIds.slice().sort(),opening={...group.energy}
 const role=extension?.started&&extension.phase!=='complete'&&group.groupId===extension.affectedGroupId?'affected':
  extension?.started&&extension.phase!=='complete'&&group.groupId===extension.helperGroupId?'helper':undefined
 let movement:any=integrateDynamicCourseWindTick(combined,e.stage.distanceKm,group.position,second,duration,(factor,km,time)=>{
  const now=time??second,base=bk2Physics(e,caps,roster,opening,km??group.position,now,factor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
  if(role==='affected'&&now<(extension!.repairUntil??-1))return 0
  if(role==='helper')return now<(extension!.repairUntil??-1)?base*.25:extension!.helperReleased?base:0
  return base
 },boundaries)
 if(!movement.slices.length&&(role==='affected'&&second<(extension?.repairUntil??-1)||role==='helper'&&second>=(extension?.repairUntil??-1))){
  const parked:any[]=[];let cursor=second,until=second+duration
  while(cursor<until-1e-10){
   const interval=combined.intervals[combined.indexAt(cursor)],end=Math.min(until,combined.intervals[combined.indexAt(cursor)+1]?.fromSecond??until)
   const fx=calculateWeatherPerformanceEffects(interval.weather,group.position)
   parked.push({fromKm:group.position,toKm:group.position,seconds:end-cursor,speedKmh:0,
    energyMultiplier:Math.max(fx.energyConsumptionMultiplier,fx.staminaConsumptionMultiplier),
    weather:{snapshotId:interval.id,fromSecond:cursor,toSecond:end,speedMultiplier:fx.speedMultiplier,fatigueMultiplier:fx.fatigueGainMultiplier}})
   cursor=end
  }
  movement={slices:parked as any,nextDistanceKm:group.position,elapsedSeconds:duration,finished:false,averageSpeedKmh:0}
 }
 const slices=bk2Enrich(e,caps,roster,opening,movement.slices,weather,context,group.groupId,disableShelter||!!role&&group.riderIds.length===1)
  const work=bk2Work(e,caps,roster,opening,slices,compactWorkloadRefs)
 return {movement:{...movement,slices},work,opening}
}
function bk2PositionAt(slices:readonly BK2Slice[],startKm:number,atOffset:number){
 let elapsed=0,position=startKm
 for(const s of slices){if(atOffset<=elapsed+s.seconds)return s.fromKm+s.speedKmh*Math.max(0,Math.min(s.seconds,atOffset-elapsed))/3600
  elapsed+=s.seconds;position=s.toKm}
 return position
}
function bk2PathAt(segments:readonly any[],at:number){
 let position=segments[0]?.fromKm??0
 for(const segment of segments){if(at<=segment.toSecond+1e-10)return bk2PositionAt(segment.slices,segment.fromKm,Math.max(segment.fromSecond,at)-segment.fromSecond)
  position=segment.toKm}
 return position
}
export type CombinedGroupContactPathSlice=Readonly<{fromKm:number;speedKmh:number;seconds:number}>
export function solveCombinedGroupContactSeconds(a:readonly CombinedGroupContactPathSlice[],b:readonly CombinedGroupContactPathSlice[],horizon:number):number|null{
 // Piecewise-linear trajectories are compared at every union of slice boundaries.
 const duration=(slices:readonly CombinedGroupContactPathSlice[])=>slices.reduce((sum,s)=>sum+s.seconds,0)
 if(!Number.isFinite(horizon)||horizon<=0||[...a,...b].some(s=>!Number.isFinite(s.fromKm)||!Number.isFinite(s.speedKmh)||s.speedKmh<0||!Number.isFinite(s.seconds)||s.seconds<=0))return null
 const sharedHorizon=Math.min(horizon,duration(a),duration(b));if(sharedHorizon<=0)return null
 const cuts=new Set<number>([0,sharedHorizon]);for(const x of [a,b]){let t=0;for(const s of x){cuts.add(t);t+=s.seconds;cuts.add(Math.min(sharedHorizon,t))}}
 const sorted=[...cuts].filter(t=>Number.isFinite(t)&&t>=0&&t<=sharedHorizon).sort((x,y)=>x-y)
 const position=(slices:readonly CombinedGroupContactPathSlice[],offset:number)=>{
  let elapsed=0
  for(const s of slices){if(offset<=elapsed+s.seconds)return s.fromKm+s.speedKmh*Math.max(0,Math.min(s.seconds,offset-elapsed))/3600;elapsed+=s.seconds}
  return slices.at(-1)!.fromKm+slices.at(-1)!.speedKmh*slices.at(-1)!.seconds/3600
 }
 for(let i=1;i<sorted.length;i++){
  const lo=sorted[i-1],hi=sorted[i],gapLo=position(a,lo)-position(b,lo),gapHi=position(a,hi)-position(b,hi)
  // Strict sign crossing is essential: a tiny negative gap at the right
  // boundary is still a near miss, not physical contact.
  if(gapLo<0&&gapHi>=0){
   const denominator=gapLo-gapHi
   if(!(denominator<0))continue
   const fraction=gapLo/denominator,at=lo+(hi-lo)*fraction
   if(Number.isFinite(at)&&fraction>=0&&fraction<=1&&at>=lo&&at<=hi)return at
  }
 }
 return null
}
function bk2FindContact(a:readonly BK2Slice[],b:readonly BK2Slice[],_tickSecond:number,horizon:number){
 return solveCombinedGroupContactSeconds(a,b,horizon)
}
type BK2ContactPath=Readonly<{group:BK2Group;movement:any;work:any;opening?:Readonly<Record<string,number>>;startOffset?:number}>
type BK2DisjointContact=Readonly<{follower:BK2ContactPath;target:BK2ContactPath;at:number;position:number}>
function bk2SlicesAtOrAfter(slices:readonly BK2Slice[],absoluteSecond:number):BK2Slice[]{
 const out:BK2Slice[]=[]
 for(const slice of slices){const start=slice.weather!.fromSecond,end=slice.weather!.toSecond
  if(end<=absoluteSecond+1e-10)continue
  const skipped=Math.max(0,absoluteSecond-start),seconds=slice.seconds-skipped
  if(seconds<=1e-10)continue
  const fromKm=slice.fromKm+slice.speedKmh*skipped/3600
  out.push({...slice,fromKm,toKm:fromKm+slice.speedKmh*seconds/3600,seconds,
   weather:{...slice.weather!,fromSecond:Math.max(start,absoluteSecond)}})
 }
 return out
}
/** Shared candidate detector for production race ticks and controlled BK6 acceptance components. */
function detectDisjointContactCandidates(paths:readonly BK2ContactPath[],tickSecond:number,tickSeconds:number,aliases:ReadonlyMap<string,string>=new Map(),allowEqualOpening=false):BK2DisjointContact[]{
 const contacts:BK2DisjointContact[]=[]
 const resolve=(id:string|null)=>{let cursor=id;const seen=new Set<string>();while(cursor&&aliases.has(cursor)){bk2Fail(!seen.has(cursor),'pursuit alias cycle in chronological scheduler');seen.add(cursor);cursor=aliases.get(cursor)??null}return cursor}
 for(let i=0;i<paths.length;i++)for(let j=i+1;j<paths.length;j++){
  const x=paths[i],y=paths[j];let follower:BK2ContactPath|null=null,target:BK2ContactPath|null=null
  if(resolve(x.group.targetGroupId)===y.group.groupId){follower=x;target=y}
  else if(resolve(y.group.targetGroupId)===x.group.groupId){follower=y;target=x}else continue
  const fStart=follower.startOffset??0,tStart=target.startOffset??0,overlapStart=Math.max(fStart,tStart),
   overlapEnd=Math.min(fStart+follower.movement.elapsedSeconds,tStart+target.movement.elapsedSeconds),
   horizon=overlapEnd-overlapStart
  if(horizon<=1e-9)continue
  const fOpening=bk2PositionAt(follower.movement.slices,follower.group.position,overlapStart-fStart),
   tOpening=bk2PositionAt(target.movement.slices,target.group.position,overlapStart-tStart)
  // In the explicitly admitted BK6 topology, equal-position starts can result
  // from natural splits. Let the strict solver determine whether the follower
  // drops behind and later recatches. Preserve the legacy guard in other modes.
  // Equal openings are admitted only when they are actually equal or the
  // pursuit group is behind. A positive inversion is an unsupported topology;
  // fail closed instead of silently omitting its contact candidate.
  if(allowEqualOpening)bk2Fail(fOpening<=tOpening,'BK6 contact detector found an unsupported opening position inversion')
  else if(fOpening>=tOpening-1e-9)continue
  if(allowEqualOpening&&Math.abs(fOpening-tOpening)<=1e-12){
   // A natural split can leave both groups at the same line at a tick opening,
   // but the follower must first physically fall behind before a later catch
   // can be valid. Inspect the first canonical movement boundary so an
   // immediate post-opening position reversal cannot be silently omitted by
   // the strict intersection solver.
   const boundaries=[...new Set([...follower.movement.slices,...target.movement.slices]
    .map(slice=>slice.weather!.toSecond-tickSecond).filter(value=>value>overlapStart+1e-12&&value<=overlapEnd+1e-12))].sort((a,b)=>a-b)
   for(const boundary of boundaries){
    const followerPosition=bk2PositionAt(follower.movement.slices,follower.group.position,boundary-fStart),
     targetPosition=bk2PositionAt(target.movement.slices,target.group.position,boundary-tStart),difference=followerPosition-targetPosition
    if(difference<-1e-12)break
    if(difference>1e-12)bk2Fail(false,'BK6 contact detector found an immediate post-opening position inversion')
   }
  }
  // Keep the accepted opening-path arithmetic byte-for-byte when a path is
  // already positioned at the common interval start. Only crop trajectories
  // that are being resumed after an earlier same-tick contact.
  const fPath=overlapStart===fStart?follower.movement.slices:bk2SlicesAtOrAfter(follower.movement.slices,tickSecond+overlapStart),
   tPath=overlapStart===tStart?target.movement.slices:bk2SlicesAtOrAfter(target.movement.slices,tickSecond+overlapStart)
  const offset=bk2FindContact(fPath,tPath,tickSecond+overlapStart,horizon),at=offset===null?null:overlapStart+offset
  const followerFinishesAtContact=at!==null&&follower.movement.finished&&close(at,fStart+follower.movement.elapsedSeconds)
  const targetFinishesAtContact=at!==null&&target.movement.finished&&close(at,tStart+target.movement.elapsedSeconds)
  if(at!==null&&offset!==null&&offset>1e-9&&at<=tickSeconds+1e-9&&!followerFinishesAtContact&&!targetFinishesAtContact){
   const openingTrajectory=fStart===0&&tStart===0&&overlapStart===0
   const position=openingTrajectory?
    // Preserve the pre-refactor floating-point operation order: absolute
    // race time is converted back to a relative movement offset by bk2PathAt.
    bk2PathAt([{fromKm:follower.group.position,toKm:0,fromSecond:tickSecond,
     toSecond:tickSecond+at,slices:fPath}],tickSecond+at):
    bk2PositionAt(fPath,overlapStart===fStart?follower.group.position:fPath[0].fromKm,offset)
   contacts.push({follower,target,at,position})
  }
 }
 return contacts.sort((a,b)=>a.at-b.at||a.follower.group.groupId.localeCompare(b.follower.group.groupId)||
  a.target.group.groupId.localeCompare(b.target.group.groupId))
}
/** Shared disjoint contact processor. Runner-specific row/audit wiring stays at the call site. */
function executeDisjointContactPair(candidate:BK2DisjointContact,options:{base:CombinedMovementEvidence;caps:ReadonlyMap<string,number>;
 weather:DynamicRaceWeather;combined:DynamicRaceWeather;tickSecond:number;tickSeconds:number;boundaries:readonly number[];
 context?:BK3Context;extension?:BK4Runtime;compactWorkloadRefs:boolean;usedIds:Set<string>;terminalEnergy:Record<string,number>;
 finishedAt:Record<string,number>;tickIncidentEvents:any[];deferSuffixFinalization?:boolean}):any{
 const {base,caps,weather,combined,tickSecond,tickSeconds,boundaries,context,extension,compactWorkloadRefs,usedIds,terminalEnergy,finishedAt,tickIncidentEvents}=options
 const {follower,target,at,position}=candidate
 const fPrefix=bk2Truncate(follower.movement.slices,at-(follower.startOffset??0)),
  tPrefix=bk2Truncate(target.movement.slices,at-(target.startOffset??0))
 const fWork=bk2Work(base,caps,follower.group.riderIds,follower.group.energy,fPrefix,compactWorkloadRefs)
 const tWork=bk2Work(base,caps,target.group.riderIds,target.group.energy,tPrefix,compactWorkloadRefs)
 Object.assign(terminalEnergy,fWork.after,tWork.after)
 const joinedIds=[...follower.group.riderIds,...target.group.riderIds].sort(),joinedEnergy={...fWork.after,...tWork.after}
 const mergeId=`merge:${tickSecond+at}:${[follower.group.groupId,target.group.groupId].sort().join(':')}`
 bk2Fail(!usedIds.has(mergeId),'generated merge identifier collision');usedIds.add(mergeId)
 const joinedExposure:Record<string,number>={}
 const followerCrosswindAfter:Record<string,number>={},targetCrosswindAfter:Record<string,number>={},joinedCrosswindExposure:Record<string,number>={}
 for(const id of follower.group.riderIds)joinedExposure[id]=follower.group.exposure[id]??0
 for(const id of target.group.riderIds)joinedExposure[id]=target.group.exposure[id]??0
 for(const [memberIds,path,crosswindState] of [[follower.group.riderIds,fPrefix,followerCrosswindAfter],[target.group.riderIds,tPrefix,targetCrosswindAfter]] as const){
  const openingCrosswind=memberIds===follower.group.riderIds?follower.group.crosswindExposure:target.group.crosswindExposure
  for(const id of memberIds)crosswindState[id]=openingCrosswind?.[id]??0
  for(const s of path)for(const id of memberIds){
   joinedExposure[id]=s.materialSurface==='asphalt'?0:(joinedExposure[id]??0)+s.seconds
   if(context)crosswindState[id]=crosswindExposureStep(context,s,id,crosswindState[id]??0)
  }
  Object.assign(joinedCrosswindExposure,crosswindState)
 }
 let mergedTarget:string|null=null
 const isHelperPickup=extension?.phase==='pickup'&&follower.group.groupId===extension.affectedGroupId&&target.group.groupId===extension.helperGroupId
 const isParentRejoin=extension?.phase==='pursuit'&&follower.group.groupId===extension.affectedGroupId&&target.group.groupId===extension.parentGroupId
 if(isHelperPickup)mergedTarget=extension!.parentGroupId??null
 const merged:BK2Group={groupId:mergeId,riderIds:joinedIds,position,energy:joinedEnergy,exposure:joinedExposure,
  crosswindExposure:context?joinedCrosswindExposure:undefined,targetGroupId:mergedTarget,finished:false}
 if(extension&&isHelperPickup){extension.phase='pursuit';extension.affectedGroupId=mergeId
  tickIncidentEvents.push({kind:'helper_pickup',incidentId:extension.card.incidentId,raceSecond:tickSecond+at,kilometre:position,
   affectedGroupId:follower.group.groupId,helperGroupId:target.group.groupId,mergedGroupId:mergeId,riderIds:joinedIds})}
 else if(extension&&isParentRejoin){extension.phase='complete';extension.affectedGroupId=mergeId
  tickIncidentEvents.push({kind:'parent_rejoin',incidentId:extension.card.incidentId,raceSecond:tickSecond+at,kilometre:position,
   affectedGroupId:follower.group.groupId,parentGroupId:target.group.groupId,mergedGroupId:mergeId,riderIds:joinedIds})}
 const remainder=tickSeconds-at
 bk2Fail(remainder>=-1e-9,'contact cannot occur after the world tick boundary')
 const mergedMove=remainder>1e-9?bk2Movement(base,caps,merged,weather,combined,tickSecond+at,remainder,boundaries,context,extension,compactWorkloadRefs):null
 const totalUncapped:Record<string,number>={}
 for(const id of joinedIds)totalUncapped[id]=(fWork.rows.find(row=>row.riderId===id)?.uncappedCost??0)+
  (tWork.rows.find(row=>row.riderId===id)?.uncappedCost??0)+(mergedMove?.work.rows.find(row=>row.riderId===id)?.uncappedCost??0)
 if(!options.deferSuffixFinalization){
  finalizeDisjointContactSuffix({follower,target,at,joinedIds,merged,mergedMove,fWork,tWork},
   {tickSecond,terminalEnergy,finishedAt,context})
 }
 return {follower,target,at,position,fPrefix,tPrefix,fWork,tWork,joinedIds,joinedEnergy,mergeId,merged,mergedMove,
  followerCrosswindAfter,targetCrosswindAfter,totalUncapped,isHelperPickup,isParentRejoin,
  contactEvent:{atSecond:tickSecond+at,atKm:position,followerGroupId:follower.group.groupId,targetGroupId:target.group.groupId,
   mergedGroupId:mergeId,riderIds:joinedIds,...(context?{pursuitEligibility:follower.group.pursuitEligibility??null,
    contactKind:follower.group.pursuitEligibility?.eligible?'eligible_pursuit_rejoin':'incidental_physical_contact'}:{})}}
}
function finalizeDisjointContactSuffix(processed:any,options:{tickSecond:number;terminalEnergy:Record<string,number>;finishedAt:Record<string,number>;context?:BK3Context}){
 const {follower,target,at,joinedIds,merged,mergedMove,fWork,tWork}=processed,{tickSecond,terminalEnergy,finishedAt,context}=options
 const tickOpeningEnergy={...follower.group.energy,...target.group.energy}
 for(const id of joinedIds){
  const prefix=(fWork.rows.find((row:any)=>row.riderId===id)?.uncappedCost??0)+(tWork.rows.find((row:any)=>row.riderId===id)?.uncappedCost??0)
  const suffix=mergedMove?.work.rows.find((row:any)=>row.riderId===id)?.uncappedCost??0,total=prefix+suffix
  const terminal=Math.max(0,tickOpeningEnergy[id]-total)
  terminalEnergy[id]=terminal;merged.energy[id]=terminal
  if(mergedMove)mergedMove.work.after[id]=terminal
  const row=mergedMove?.work.rows.find((entry:any)=>entry.riderId===id)
  if(row){row.tickOpeningEnergy=tickOpeningEnergy[id];row.tickUncappedCost=total;row.tickTerminalEnergy=terminal}
 }
 for(const slice of mergedMove?.movement.slices??[])for(const id of joinedIds){
  merged.exposure[id]=slice.materialSurface==='asphalt'?0:(merged.exposure[id]??0)+slice.seconds
  if(context)merged.crosswindExposure![id]=crosswindExposureStep(context,slice,id,merged.crosswindExposure![id]??0)
 }
 if(mergedMove?.movement.finished)for(const id of joinedIds)finishedAt[id]=tickSecond+at+mergedMove.movement.elapsedSeconds
}
/** Commits only scheduler-surviving contact paths. Processed merge rows remain
 * receipt history; consumed intermediate group identities never become state. */
function finalizeChronologicalContactState(schedule:BK2ChronologicalSchedule,options:{tickSecond:number;
 terminalEnergy:Record<string,number>;finishedAt:Record<string,number>;context?:BK3Context}){
 const mergeIds=new Set(schedule.processed.map(item=>item.mergeId)),finalIds=new Set(schedule.finalPaths.map(path=>path.group.groupId))
 for(const processed of schedule.processed)if(finalIds.has(processed.mergeId))finalizeDisjointContactSuffix(processed,options)
 const consumedByContact=new Set<string>(),targetAliases=new Map<string,string>()
 for(const processed of schedule.processed){
  consumedByContact.add(processed.follower.group.groupId);consumedByContact.add(processed.target.group.groupId)
  targetAliases.set(processed.follower.group.groupId,processed.mergeId);targetAliases.set(processed.target.group.groupId,processed.mergeId)
 }
 const groups=schedule.finalPaths.filter(path=>mergeIds.has(path.group.groupId)).map(path=>{
  const movement=path.movement,group=path.group
  return {...group,position:movement.nextDistanceKm,
   energy:{...group.energy,...Object.fromEntries(group.riderIds.map(id=>[id,options.terminalEnergy[id]??group.energy[id]]))},
   exposure:{...group.exposure},crosswindExposure:options.context?{...(group.crosswindExposure??{})}:undefined,finished:movement.finished}
 })
 return {groups,consumedByContact,targetAliases}
}
type BK2ChronologicalSchedule=Readonly<{processed:readonly any[];finalPaths:readonly BK2ContactPath[];aliases:ReadonlyMap<string,string>;chained:boolean}>
/** Shared chronological contact scheduler. Provisional suffixes only search for later contacts; callers commit only the final suffix. */
function scheduleChronologicalContactPairs(paths:readonly BK2ContactPath[],options:{base:CombinedMovementEvidence;caps:ReadonlyMap<string,number>;
 weather:DynamicRaceWeather;combined:DynamicRaceWeather;tickSecond:number;tickSeconds:number;boundaries:readonly number[];
 context?:BK3Context;extension?:BK4Runtime;compactWorkloadRefs:boolean;allowEqualOpening?:boolean;usedIds:Set<string>;terminalEnergy:Record<string,number>;
 finishedAt:Record<string,number>;tickIncidentEvents:any[];maximumContacts:number;allowSequential:boolean}):BK2ChronologicalSchedule{
 const active=paths.slice(),processed:any[]=[],aliases=new Map<string,string>(),mergedIds=new Set<string>();let chained=false
 const resolveAlias=(value:string|null)=>{let id=value;const seen=new Set<string>();while(id&&aliases.has(id)){bk2Fail(!seen.has(id),'pursuit alias cycle in chronological scheduler');seen.add(id);id=aliases.get(id)??null}return id}
 while(true){
  const candidates=detectDisjointContactCandidates(active,options.tickSecond,options.tickSeconds,aliases,!!options.allowEqualOpening)
  if(!candidates.length)break
  bk2Fail(processed.length<options.maximumContacts,'contact count exceeds the explicitly admitted per-tick topology')
  const candidate=candidates[0],participantWasMerged=mergedIds.has(candidate.follower.group.groupId)||mergedIds.has(candidate.target.group.groupId)
  for(const simultaneous of candidates.slice(1))if(close(simultaneous.at,candidate.at)){
   const firstIds=[candidate.follower.group.groupId,candidate.target.group.groupId],nextIds=[simultaneous.follower.group.groupId,simultaneous.target.group.groupId]
   bk2Fail(!nextIds.some(id=>firstIds.includes(id)),'simultaneous connected contacts are ambiguous and remain fail-closed')
  }
  if(participantWasMerged){chained=true;bk2Fail(options.allowSequential,'overlapping connected contacts require sequential independent audit support and remain fail-closed')}
  const result=executeDisjointContactPair(candidate,{...options,deferSuffixFinalization:true})
  const followerTarget=candidate.follower.group.targetGroupId,targetTarget=candidate.target.group.targetGroupId
  // Carry the frontmost target across a merge. Incident-specific targets set by
  // the existing processor take precedence; cycles and stale aliases fail closed.
  if(result.merged.targetGroupId===null){
   const inherited=targetTarget&&targetTarget!==candidate.follower.group.groupId?targetTarget:
    followerTarget&&followerTarget!==candidate.target.group.groupId?followerTarget:null
   const resolved=inherited?(()=>{let id:string|null=inherited;const seen=new Set<string>();while(id&&aliases.has(id)){bk2Fail(!seen.has(id),'pursuit alias cycle in chronological scheduler');seen.add(id);id=aliases.get(id)??null}return id})():null
   bk2Fail(resolved!==result.mergeId,'merged pursuit target cannot resolve to its own group')
   result.merged.targetGroupId=resolved
  }
  const followerId=candidate.follower.group.groupId,targetId=candidate.target.group.groupId
  const fi=active.findIndex(path=>path.group.groupId===followerId),ti=active.findIndex(path=>path.group.groupId===targetId)
  bk2Fail(fi>=0&&ti>=0&&fi!==ti,'chronological contact participants are absent or duplicated')
  for(const index of [fi,ti].sort((a,b)=>b-a))active.splice(index,1)
  if(result.merged.targetGroupId){
   const resolved=resolveAlias(result.merged.targetGroupId),targetPath=active.find(path=>path.group.groupId===resolved)
   const targetPosition=targetPath?bk2PositionAt(targetPath.movement.slices,targetPath.group.position,Math.max(0,result.at-(targetPath.startOffset??0))):null
   result.merged.targetGroupId=targetPath&&targetPosition!>result.position+1e-9?resolved:null
  }
  const movement=result.mergedMove?.movement??{slices:[],elapsedSeconds:0,finished:false,nextDistanceKm:result.position,averageSpeedKmh:0}
  const work=result.mergedMove?.work??{rows:[],after:{...result.joinedEnergy}}
  if(options.context){
   const atSecond=options.tickSecond+result.at
   const current=active.map(path=>({...path.group,position:bk2PositionAt(path.movement.slices,path.group.position,
    Math.max(0,result.at-(path.startOffset??0)))}))
   const mergedState={...result.merged,position:result.position}
   result.merged.pursuitEligibility=pursuitEligibilityAt(options.base,options.weather,[...current,mergedState],mergedState,atSecond,options.context)
  }
  const mergedPath={group:result.merged,movement,work,opening:result.joinedEnergy,startOffset:result.at}
  active.push(mergedPath);aliases.set(followerId,result.mergeId);aliases.set(targetId,result.mergeId);mergedIds.add(result.mergeId)
  for(const other of active){if(other===mergedPath)continue
   const mergedTargets=resolveAlias(mergedPath.group.targetGroupId)===other.group.groupId,
    otherTargets=resolveAlias(other.group.targetGroupId)===mergedPath.group.groupId
   if(!mergedTargets&&!otherTargets)continue
   const mergedKm=mergedPath.group.position,otherKm=bk2PositionAt(other.movement.slices,other.group.position,
    Math.max(0,result.at-(other.startOffset??0)))
   bk2Fail(!close(mergedKm,otherKm),'simultaneous connected contact at the merge boundary is ambiguous and remains fail-closed')
  }
  processed.push(result)
 }
 return {processed,finalPaths:active,aliases,chained}
}
type BK2ChronologicalReceiptRows=Readonly<{contactRows:readonly any[];groupLifecycle:readonly any[];finalGroupIds:readonly string[]}>
/** Construct receipt rows only from finalized contact prefixes and the scheduler's surviving paths.
 * Provisional merged suffixes are deliberately never copied from processed contacts. */
function constructChronologicalContactReceiptRows(schedule:BK2ChronologicalSchedule,tickSecond:number,context?:BK3Context,
 cooldownAtOpening:ReadonlyMap<string,number>=new Map()):BK2ChronologicalReceiptRows{
 const rows:any[]=[],lifecycle=new Map<string,{groupId:string;createdAtSecond:number;consumedAtSecond:number|null;
  endedAtSecond:number|null;finished:boolean;final:boolean}>(),mergedIds=new Set(schedule.processed.map(item=>item.mergeId))
 const ensure=(path:BK2ContactPath)=>{
  const groupId=path.group.groupId,createdAtSecond=tickSecond+(path.startOffset??0)
  let state=lifecycle.get(groupId)
  if(!state){state={groupId,createdAtSecond,consumedAtSecond:null,endedAtSecond:null,finished:false,final:false};lifecycle.set(groupId,state)}
  else bk2Fail(close(state.createdAtSecond,createdAtSecond),'chronological receipt group creation time changed')
  return state
 }
 for(const item of schedule.processed){
  const contactSecond=tickSecond+item.at
  for(const [path,slices,work,crosswindAfter] of [
   [item.follower,item.fPrefix,item.fWork,item.followerCrosswindAfter],
   [item.target,item.tPrefix,item.tWork,item.targetCrosswindAfter]
  ] as const){
   const state=ensure(path)
   bk2Fail(state.consumedAtSecond===null,'chronological receipt consumes a group more than once')
   state.consumedAtSecond=contactSecond;state.endedAtSecond=contactSecond
   rows.push({groupId:path.group.groupId,riderIds:path.group.riderIds,pursuitTargetGroupId:path.group.targetGroupId,
    fromSecond:tickSecond+(path.startOffset??0),toSecond:contactSecond,
    fromKm:slices[0]?.fromKm??path.group.position,toKm:slices.at(-1)?.toKm??path.group.position,
    slices,riders:work.rows,finished:false,...(context?{pursuitEligibility:path.group.pursuitEligibility??null,
     crosswindCooldownUntilSecond:cooldownAtOpening.get(path.group.groupId)??0,
     crosswindExposureAfterByRider:{...crosswindAfter}}:{})})
  }
  const mergedState=ensure({group:item.merged, movement:item.mergedMove?.movement,work:item.mergedMove?.work,
   startOffset:item.at,opening:item.joinedEnergy} as BK2ContactPath)
  bk2Fail(mergedState.createdAtSecond===contactSecond,'merged receipt group must begin at its physical creation time')
 }
 for(const path of schedule.finalPaths){
  const state=ensure(path)
  bk2Fail(state.consumedAtSecond===null,'consumed intermediate group leaked into final receipt topology')
  state.final=true;state.finished=!!path.movement.finished
  state.endedAtSecond=tickSecond+(path.startOffset??0)+path.movement.elapsedSeconds
  if(mergedIds.has(path.group.groupId)&&path.movement.elapsedSeconds>1e-9){
   rows.push({groupId:path.group.groupId,riderIds:path.group.riderIds,pursuitTargetGroupId:path.group.targetGroupId,
    fromSecond:tickSecond+(path.startOffset??0),toSecond:tickSecond+(path.startOffset??0)+path.movement.elapsedSeconds,
    fromKm:path.group.position,toKm:path.movement.nextDistanceKm,slices:path.movement.slices,riders:path.work.rows,
    finished:path.movement.finished,...(context?{pursuitEligibility:null,crosswindCooldownUntilSecond:0,
     crosswindExposureAfterByRider:{...(path.group.crosswindExposure??{})}}:{})})
  }
 }
 if(schedule.chained){
  const lastWorkByRider=new Map<string,any>()
  for(const row of rows)for(const work of row.riders)lastWorkByRider.set(work.riderId,work)
  const openingByRider=new Map<string,number>(),costByRider=new Map<string,number>()
  for(const item of schedule.processed)for(const [work,path] of [[item.fWork,item.follower],[item.tWork,item.target]] as const)
   for(const row of work.rows){if(!openingByRider.has(row.riderId))openingByRider.set(row.riderId,row.openingEnergy)
    costByRider.set(row.riderId,(costByRider.get(row.riderId)??0)+row.uncappedCost)}
  for(const path of schedule.finalPaths)for(const row of path.work.rows){if(!openingByRider.has(row.riderId))openingByRider.set(row.riderId,row.openingEnergy)
   costByRider.set(row.riderId,(costByRider.get(row.riderId)??0)+row.uncappedCost)}
  for(const [riderId,row] of lastWorkByRider){const opening=openingByRider.get(riderId),cost=costByRider.get(riderId)
   bk2Fail(opening!==undefined&&cost!==undefined,'chronological receipt is missing cumulative rider workload')
   row.tickOpeningEnergy=opening;row.tickUncappedCost=cost;row.tickTerminalEnergy=row.energy
  }
 }
 return {contactRows:rows,groupLifecycle:[...lifecycle.values()].sort((a,b)=>a.createdAtSecond-b.createdAtSecond||a.groupId.localeCompare(b.groupId)),
  finalGroupIds:schedule.finalPaths.map(path=>path.group.groupId).sort()}
}
function bk2Truncate(slices:readonly BK2Slice[],seconds:number){
 let left=seconds;const out:BK2Slice[]=[]
 for(const slice of slices){if(left<=1e-10)break;const used=Math.min(left,slice.seconds),distance=slice.speedKmh*used/3600
  out.push({...slice,seconds:used,toKm:slice.fromKm+distance,weather:{...slice.weather!,toSecond:slice.weather!.fromSecond+used}});left-=used}
 return out
}

type BK6AcceptanceContactMode='disjoint'|'sequential'|'saturated'
type BK6AcceptanceRun=Readonly<{contactMode:BK6AcceptanceContactMode;openingGroups:readonly BK6ContactComponentOpeningGroup[]}>
function validateBK6AcceptanceGroups(openingGroups:readonly BK6ContactComponentOpeningGroup[],mode:BK6AcceptanceContactMode,
 ids:readonly string[],initialRiders:Readonly<Record<string,RiderState>>,distanceKm:number):BK2Group[]{
 bk2Fail(mode==='disjoint'||mode==='sequential'||mode==='saturated',
  'controlled contact mode must be exactly disjoint, sequential or saturated')
 const expectedCount=mode==='disjoint'?4:mode==='sequential'?3:8
 bk2Fail(Array.isArray(openingGroups)&&openingGroups.length===expectedCount,
  `controlled ${mode} acceptance requires exactly ${expectedCount} explicitly supplied opening groups`)
 const groupIds=new Set(openingGroups.map(group=>group.groupId)),members=openingGroups.flatMap(group=>group.riderIds)
 bk2Fail(openingGroups.every(group=>typeof group.groupId==='string'&&group.groupId.length>0&&group.groupId!=='g0'&&
  Number.isFinite(group.positionKm)&&group.positionKm>=0&&group.positionKm<distanceKm&&Array.isArray(group.riderIds)&&
  group.riderIds.length>0&&new Set(group.riderIds).size===group.riderIds.length&&group.riderIds.every((id:string)=>initialRiders[id])&&
  (group.targetGroupId===null||typeof group.targetGroupId==='string'))&&groupIds.size===expectedCount&&
  new Set(members).size===ids.length&&eq(members.slice().sort(),ids.slice().sort()),
  'controlled contact opening state must have unique groups, exact rider conservation and bounded positions')
 const groups:BK2Group[]=openingGroups.map(group=>({groupId:group.groupId,riderIds:[...group.riderIds].sort(),position:group.positionKm,
   energy:Object.fromEntries(group.riderIds.map((id:string)=>[id,initialRiders[id].energy])),exposure:Object.fromEntries(group.riderIds.map((id:string)=>[id,0])),
   crosswindExposure:Object.fromEntries(group.riderIds.map((id:string)=>[id,0])),targetGroupId:group.targetGroupId,finished:false}))
 const byId=new Map(groups.map(group=>[group.groupId,group]))
 bk2Fail(groups.every(group=>group.targetGroupId===null||byId.has(group.targetGroupId)&&group.targetGroupId!==group.groupId&&
  byId.get(group.targetGroupId)!.position>group.position),'controlled pursuit edges must point to a unique group physically ahead')
 for(const group of groups){const seen=new Set<string>();let cursor:BK2Group|undefined=group
  while(cursor?.targetGroupId){bk2Fail(!seen.has(cursor.groupId),'controlled opening pursuit topology contains a cycle');seen.add(cursor.groupId);cursor=byId.get(cursor.targetGroupId)}
 }
 const edges=groups.filter(group=>group.targetGroupId!==null)
 if(mode==='disjoint')bk2Fail(edges.length===2&&edges.every(group=>byId.get(group.targetGroupId!)?.targetGroupId===null)&&
  new Set(edges.map(group=>group.targetGroupId)).size===2,
  'disjoint opening state must contain exactly two independent front-target pursuit pairs')
 else if(mode==='sequential')bk2Fail(edges.length===2&&new Set(edges.map(group=>group.targetGroupId)).size===2&&
  groups.some(group=>edges.some(edge=>edge.targetGroupId===group.groupId)&&group.targetGroupId!==null),
  'sequential opening state must contain one A-to-B-to-C pursuit chain')
 else {
  const chainRoots=groups.filter(group=>group.targetGroupId&&byId.get(group.targetGroupId)?.targetGroupId!==null),chainNodes=new Set<string>()
  for(const root of chainRoots){let cursor:BK2Group|undefined=root;while(cursor){chainNodes.add(cursor.groupId);cursor=cursor.targetGroupId?byId.get(cursor.targetGroupId):undefined}}
  if(mode==='saturated'){
   const pairs=edges.filter(group=>!chainNodes.has(group.groupId)),pairNodes=pairs.flatMap(group=>[group.groupId,group.targetGroupId!]),allActive=new Set([...chainNodes,...pairNodes])
   bk2Fail(chainRoots.length===1&&chainNodes.size===3&&pairs.length===2&&pairs.every(group=>byId.get(group.targetGroupId!)?.targetGroupId===null)&&
    new Set(pairNodes).size===4&&allActive.size===7&&groups.filter(group=>!allActive.has(group.groupId)).length===1,
    'saturated opening state must contain one three-group chain, two disjoint target pairs and one unaffected group')
  }
 }
 return groups
}

/** Complete offline synthetic race. Splits happen at tick boundaries; at most
 * one physical contact is admitted per tick. Contact terminates both old
 * paths; merged membership receives a fresh remainder, or starts at the next
 * tick opening when contact is exactly on the world-tick boundary. */
function* iterateCombinedGroupPursuitCore(e:CombinedGroupPursuitEvidence,context?:BK3Context,extension?:BK4Runtime,topology:BK2Topology=BK2_LEGACY_TOPOLOGY,
 compactWorkloadRefs=false,acceptanceRun?:BK6AcceptanceRun,allowSequentialContacts=false,resume?:BK6CoreResumeState,
 tacticalRuntime?:BK6TacticalRuntime,lifecycleRuntime?:BK6LifecycleRuntime,individualTimeTrial?:BK6ITTStartSchedule):Generator<any,CombinedGroupPursuitReceipt,void>{
 combinedDiagnostics.physicalSimulationInvocations+=1
  const {initial,weather,caps,base}=validateBK2(e,topology),combined=combineTimelines(base,weather,context?.echelonPolicy.rotationDurationSeconds,
  topology===BK6_TOPOLOGY?2048:512),ids=individualTimeTrial?e.stage.riders.map(rider=>rider.riderId).sort():initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort(),
  boundaries=allSpatialBoundaries(base,context?.roadWidths),activeGroupLimit=individualTimeTrial?COMBINED_FULL_SCALE_POLICY.maximumRiders:topology.maximumGroups
 bk2Fail(!acceptanceRun||topology===BK6_TOPOLOGY&&!!context&&!extension&&compactWorkloadRefs,
  'controlled opening groups are restricted to the test-only BK6 BK3 canonical path')
  bk2Fail(!allowSequentialContacts||topology===BK6_TOPOLOGY&&!!context&&!extension,
   'sequential contact admission is restricted to explicit offline BK6 BK3 execution')
  bk2Fail(!resume||!acceptanceRun,'controlled acceptance opening states cannot be resumed as ordinary races')
  const controlledGroups=acceptanceRun?validateBK6AcceptanceGroups(acceptanceRun.openingGroups,acceptanceRun.contactMode,ids,initial.riders,e.stage.distanceKm):null
  const firstITTEntries=individualTimeTrial?.entries.filter(entry=>entry.startRaceSecond===0)??[]
  let groups:BK2Group[]=resume?structuredClone(resume.groups):controlledGroups??(individualTimeTrial?firstITTEntries.map(entry=>({
   groupId:`itt:${entry.riderId}`,riderIds:[entry.riderId],position:0,energy:{[entry.riderId]:initial.riders[entry.riderId].energy},
   exposure:{[entry.riderId]:0},crosswindExposure:context?{[entry.riderId]:0}:undefined,targetGroupId:null,finished:false})): [{groupId:'g0',riderIds:ids,position:0,energy:Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])),
  exposure:Object.fromEntries(ids.map(id=>[id,0])),crosswindExposure:context?Object.fromEntries(ids.map(id=>[id,0])):undefined,targetGroupId:null,finished:false}])
 tacticalRuntime=tacticalRuntime??resume?.tacticalRuntime
 const crosswindCooldown=new Map<string,number>(resume?.crosswindCooldown??[])
  const usedIds=new Set<string>(resume?.usedIds??groups.map(group=>group.groupId)),finishedAt:Record<string,number>=resume?{...resume.finishedAt}:{},
   terminalEnergy:Record<string,number>=resume?{...resume.terminalEnergy}:Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])),
   ticks:any[]=resume?structuredClone(resume.ticks):[];let second=resume?.second??0,guard=resume?.guard??0
 const startedRiderIds=new Set<string>(resume?resume.startedRiderIds??groups.flatMap(group=>group.riderIds):firstITTEntries.map(entry=>entry.riderId))
 const hasUnstartedITTEntrants=()=>!!individualTimeTrial&&startedRiderIds.size<individualTimeTrial.entries.length
 const maximumTicks=extension?Math.ceil(e.stage.distanceKm*3600/e.stage.settings.minimumSpeedKmh/e.stage.settings.tickSeconds)+
  Math.ceil((extension.card.onsetSecond+extension.card.repairSeconds)/e.stage.settings.tickSeconds)+100:
   individualTimeTrial?Math.ceil((e.stage.distanceKm*3600/e.stage.settings.minimumSpeedKmh+individualTimeTrial.entries.at(-1)!.startRaceSecond)/e.stage.settings.tickSeconds)+100:100000
 while(groups.some(g=>!g.finished)||hasUnstartedITTEntrants()){
  bk2Fail(++guard<maximumTicks,'stage exceeded the bounded course/repair tick horizon')
  const tickIncidentEvents:any[]=[],physicalWithdrawalsThisTick:any[]=[],individualStartEvents:any[]=[]
  const tickIndex=ticks.length, lifecycleEventStart=lifecycleRuntime?.state.events.length??0
  if(individualTimeTrial){
   if(second===0)for(const entry of firstITTEntries)individualStartEvents.push({version:BK6_ITT_START_SCHEDULE_VERSION,
    riderId:entry.riderId,startOrder:entry.startOrder,raceSecond:0,positionKm:0,groupId:`itt:${entry.riderId}`})
   for(const entry of individualTimeTrial.entries.filter(row=>row.startRaceSecond===second&&!startedRiderIds.has(row.riderId))){
    const groupId=`itt:${entry.riderId}`
    bk2Fail(!usedIds.has(groupId),'individual time-trial start reused a physical group identity')
    const energy=initial.riders[entry.riderId].energy
    groups.push({groupId,riderIds:[entry.riderId],position:0,energy:{[entry.riderId]:energy},exposure:{[entry.riderId]:0},
     crosswindExposure:context?{[entry.riderId]:0}:undefined,targetGroupId:null,finished:false})
    usedIds.add(groupId);startedRiderIds.add(entry.riderId)
    individualStartEvents.push({version:BK6_ITT_START_SCHEDULE_VERSION,riderId:entry.riderId,startOrder:entry.startOrder,
     raceSecond:second,positionKm:0,groupId})
   }
  }
  if(lifecycleRuntime){
   const boundaryTick=tickIndex+1,pending=lifecycleRuntime.pending.filter(request=>request.applicationTick===boundaryTick).slice().sort((a,b)=>a.riderId.localeCompare(b.riderId))
   bk2Fail(!lifecycleRuntime.pending.some(request=>request.applicationTick<boundaryTick),'withdrawal request missed its deterministic application tick')
   const newlyFinished=Object.keys(finishedAt).filter(id=>lifecycleRuntime.state.statusByRider[id]==='active')
   const activeBefore=groups.filter(row=>!row.finished).reduce((sum,row)=>sum+row.riderIds.length,0)
   bk2Fail(new Set(pending.map(request=>request.riderId)).size===pending.length&&
    (activeBefore>pending.length||!!individualTimeTrial&&hasUnstartedITTEntrants()),
    'simultaneous withdrawals must preserve at least one active physical rider')
   for(const request of pending){
    const group=groups.find(row=>!row.finished&&row.riderIds.includes(request.riderId))
    bk2Fail(group&&lifecycleRuntime.state.statusByRider[request.riderId]==='active'&&
     (activeBefore>1||!!individualTimeTrial&&hasUnstartedITTEntrants()),'withdrawal rider must still be active and cannot remove the final active competitor')
    bk2Fail(!lifecycleRuntime.events.some(event=>event.eventId===request.eventId)&&
     !lifecycleRuntime.pending.some(prior=>prior!==request&&prior.eventId===request.eventId),
     'withdrawal event identity was already consumed')
    if(extension&&(extension.parentGroupId===group.groupId||extension.affectedGroupId===group.groupId||extension.helperGroupId===group.groupId))
     bk2Fail(false,'withdrawal would invalidate an active BK4 incident identity')
   }
   const transitions=[...newlyFinished.map(riderId=>({eventId:`finish-${e.stage.raceId}-${riderId}-${boundaryTick}`,riderId,toStatus:'finished' as const,reason:null})),
    ...pending.map(request=>({eventId:request.eventId,riderId:request.riderId,toStatus:'withdrawn' as const,reason:request.reason}))]
    .sort((a,b)=>a.riderId.localeCompare(b.riderId))
   bk2Fail(new Set(transitions.map(row=>row.riderId)).size===transitions.length,'one rider cannot finish and withdraw at the same tick boundary')
   lifecycleRuntime.state=applyBK6RiderLifecycleBoundary(lifecycleRuntime.state,{tickIndex:boundaryTick,raceSecond:second,transitions})
   lifecycleRuntime.pending=lifecycleRuntime.pending.filter(request=>request.applicationTick!==boundaryTick)
   for(const request of pending){
    const group=groups.find(row=>!row.finished&&row.riderIds.includes(request.riderId))
    bk2Fail(group&&lifecycleRuntime.state.statusByRider[request.riderId]==='withdrawn','withdrawal rider is not a member of an active physical group')
    const rider=e.stage.riders.find(row=>row.riderId===request.riderId)!
    const withdrawalEvent={eventId:request.eventId,riderId:request.riderId,teamId:rider.teamId,tickIndex:boundaryTick,
     raceSecond:second,groupId:group.groupId,positionKm:group.position,energy:group.energy[request.riderId],reason:request.reason}
    lifecycleRuntime.events.push(withdrawalEvent);physicalWithdrawalsThisTick.push(withdrawalEvent)
    group.riderIds=group.riderIds.filter(id=>id!==request.riderId)
    delete group.energy[request.riderId];delete group.exposure[request.riderId]
    if(group.crosswindExposure)delete group.crosswindExposure[request.riderId]
    if(group.riderIds.length===0){
     groups=groups.filter(row=>row!==group)
     for(const other of groups)if(other.targetGroupId===group.groupId)other.targetGroupId=null
     crosswindCooldown.delete(group.groupId)
    }
    if(tacticalRuntime)delete tacticalRuntime.activeEffortByRider[request.riderId]
   }
   bk2Fail(groups.filter(group=>!group.finished).reduce((sum,group)=>sum+group.riderIds.length,0)>0,
    'lifecycle transition removed every active rider')
  }
  const lifecycleEventsThisTick=lifecycleRuntime?lifecycleRuntime.state.events.slice(lifecycleEventStart):[]
  const commandsThisTick=(tacticalRuntime?.pending??[]).filter(command=>command.applicationTick===tickIndex)
  const commandPreState=new Map<string,{command:BK6TacticalCommandSubmission;group:BK2Group;energy:number;speedBefore:number;speedAfter:number}>()
  if(tacticalRuntime){
   tacticalRuntime.activeEffortByRider={}
   for(const command of commandsThisTick.slice().sort((a,b)=>a.sequence-b.sequence||a.commandId.localeCompare(b.commandId))){
    const group=groups.find(row=>!row.finished&&row.riderIds.includes(command.riderId))
    bk2Fail(group&&group.energy[command.riderId]>5,'accepted effort command is no longer eligible or lacks its minimum reserve at application')
    bk2Fail(!tacticalRuntime.riderTickKeys.has(`${tickIndex}:${command.riderId}`)&&!tacticalRuntime.appliedIds.has(command.commandId),
     'duplicate effort command reached the physical application boundary')
    const weatherFactor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,second).weather,group.position).speedMultiplier
    const speedBefore=bk2Physics(base,caps,group.riderIds,group.energy,group.position,second,weatherFactor,context?.equipmentAdjustments,
     tacticalRuntime.activeEffortByRider).speed
    const nextEffort={...tacticalRuntime.activeEffortByRider,[command.riderId]:tacticalRuntime.model.multiplier}
    const speedAfter=bk2Physics(base,caps,group.riderIds,group.energy,group.position,second,weatherFactor,context?.equipmentAdjustments,nextEffort).speed
    tacticalRuntime.activeEffortByRider[command.riderId]=tacticalRuntime.model.multiplier
    commandPreState.set(command.commandId,{command,group,energy:group.energy[command.riderId],speedBefore,speedAfter})
    tacticalRuntime.riderTickKeys.add(`${tickIndex}:${command.riderId}`);tacticalRuntime.appliedIds.add(command.commandId)
   }
   tacticalRuntime.pending=tacticalRuntime.pending.filter(command=>command.applicationTick!==tickIndex)
  }
  if(extension?.phase==='pending'&&second===extension.card.onsetSecond){
   const activeNow=groups.filter(g=>!g.finished),source=activeNow.find(g=>g.riderIds.includes(extension.card.riderId)&&
    (!extension.card.helperRiderId||g.riderIds.includes(extension.card.helperRiderId)))
    const minimumSourceSize=topology===BK2_LEGACY_TOPOLOGY?3:(extension.card.helperRiderId?3:2)
    bk2Fail((topology===BK2_LEGACY_TOPOLOGY?activeNow.length===1:activeNow.length<=topology.maximumGroups)&&
     source&&source.riderIds.length>=minimumSourceSize,'incident onset must detach from an eligible live source group within the admitted group bound')
   const affected=extension.card.riderId,helper=extension.card.helperRiderId,parentId=source!.groupId
   extension.affectedGroupId=`incident:${extension.card.incidentId}:rider`;extension.helperGroupId=helper?`incident:${extension.card.incidentId}:helper`:null
   extension.parentGroupId=parentId;extension.repairUntil=second+extension.card.repairSeconds
   bk2Fail(!groups.some(g=>g.groupId===extension!.affectedGroupId||g.groupId===extension!.helperGroupId),'incident group identity collision')
   bk2Fail(!usedIds.has(extension.affectedGroupId)&&(!extension.helperGroupId||!usedIds.has(extension.helperGroupId)),
    'incident group identity collides with a prior lifecycle identifier')
   usedIds.add(extension.affectedGroupId);if(extension.helperGroupId)usedIds.add(extension.helperGroupId)
   const remaining=source!.riderIds.filter(id=>id!==affected&&id!==helper)
   const affectedEnergy=Math.max(0,source!.energy[affected]-extension.card.energyLossPoints)
   terminalEnergy[affected]=affectedEnergy
   const subset=(key:'exposure'|'crosswindExposure',id:string)=>source![key]?.[id]??0
   groups=groups.filter(g=>g!==source)
   groups.push({...source!,riderIds:remaining,energy:Object.fromEntries(remaining.map(id=>[id,source!.energy[id]])),
    exposure:Object.fromEntries(remaining.map(id=>[id,subset('exposure',id)])),
    crosswindExposure:context?Object.fromEntries(remaining.map(id=>[id,subset('crosswindExposure',id)])):undefined})
   groups.push({...source!,groupId:extension.affectedGroupId,riderIds:[affected],energy:{[affected]:affectedEnergy},
    exposure:{[affected]:subset('exposure',affected)},crosswindExposure:context?{[affected]:subset('crosswindExposure',affected)}:undefined,
    targetGroupId:null,finished:false})
   if(helper)groups.push({...source!,groupId:extension.helperGroupId!,riderIds:[helper],energy:{[helper]:source!.energy[helper]},
    exposure:{[helper]:subset('exposure',helper)},crosswindExposure:context?{[helper]:subset('crosswindExposure',helper)}:undefined,
    targetGroupId:null,finished:false})
    bk2Fail(groups.filter(g=>!g.finished).length<=topology.maximumGroups,'incident onset exceeds the selected active-group bound')
   extension.started=true;extension.phase='repair'
   tickIncidentEvents.push({kind:'incident_onset',incidentId:extension.card.incidentId,raceSecond:second,kilometre:source!.position,
    sourceGroupId:parentId,affectedGroupId:extension.affectedGroupId,helperGroupId:extension.helperGroupId,
    riderId:affected,helperRiderId:helper,energyBefore:source!.energy[affected],energyLossPoints:extension.card.energyLossPoints,
    energyAfter:affectedEnergy,repairUntilSecond:extension.repairUntil})
  }
  if(extension?.phase==='repair'&&second>=extension.repairUntil!){
   extension.phase=extension.helperGroupId?'pickup':'pursuit'
   const affected=groups.find(g=>g.groupId===extension.affectedGroupId)
   if(affected)affected.targetGroupId=extension.helperGroupId??extension.parentGroupId??null
   tickIncidentEvents.push({kind:'repair_complete',incidentId:extension.card.incidentId,raceSecond:second,
    kilometre:affected?.position??null,affectedGroupId:extension.affectedGroupId,helperGroupId:extension.helperGroupId??null,
    targetGroupId:affected?.targetGroupId??null})
  }
  if(extension?.phase==='pickup'&&groups.some(g=>g.groupId===extension!.parentGroupId&&g.finished))extension.helperReleased=true
  const active=groups.filter(g=>!g.finished)
  const cooldownAtOpening=new Map(active.map(group=>[group.groupId,crosswindCooldown.get(group.groupId)??0]))
  if(context)for(const group of active)group.pursuitEligibility=pursuitEligibilityAt(base,weather,active,group,second,context)
   const pre=active.map(g=>({group:g,...bk2Movement(base,caps,g,weather,combined,second,e.stage.settings.tickSeconds,boundaries,context,extension,compactWorkloadRefs,
    !!individualTimeTrial)}))
   const schedule=individualTimeTrial?{processed:[],finalPaths:[],aliases:new Map<string,string>(),chained:false}:
    scheduleChronologicalContactPairs(pre,{base,caps,weather,combined,tickSecond:second,tickSeconds:e.stage.settings.tickSeconds,boundaries,
    context,extension,compactWorkloadRefs,usedIds,terminalEnergy,finishedAt,tickIncidentEvents,maximumContacts:topology.maximumContactsPerTick,
     allowSequential:acceptanceRun?.contactMode==='sequential'||acceptanceRun?.contactMode==='saturated'||allowSequentialContacts,
     allowEqualOpening:topology===BK6_TOPOLOGY&&!!context&&!extension})
   const contacts=schedule.processed
   const rows:any[]=[];const next:BK2Group[]=individualTimeTrial?groups.filter(group=>group.finished).map(group=>structuredClone(group)):[];const tickElapsed=e.stage.settings.tickSeconds
    const contactMergeIds=new Set(contacts.map((processed:any)=>processed.mergeId))
    const contactState=finalizeChronologicalContactState(schedule,{tickSecond:second,terminalEnergy,finishedAt,context})
    const consumedByContact=contactState.consumedByContact,targetAliases=contactState.targetAliases
   const chronologicalRows=constructChronologicalContactReceiptRows(schedule,second,context,cooldownAtOpening)
   rows.push(...chronologicalRows.contactRows)
   for(const processed of contacts){
     const {contactEvent}=processed
   ;(processed as any).event=contactEvent
  }
   // Only scheduler survivors become next-tick groups. Intermediate merge
   // identities are receipt history, never live topology. Energy and finish
   // state are read from the finalized path after contact-prefix reconciliation.
   next.push(...contactState.groups)
  for(const item of pre){const g=item.group;if(consumedByContact.has(g.groupId))continue
   const m=item.movement,w=item.work,exposure={...g.exposure},crosswindExposure={...(g.crosswindExposure??{})}
   Object.assign(terminalEnergy,w.after)
   for(const s of m.slices)for(const id of g.riderIds){
    exposure[id]=s.materialSurface==='asphalt'?0:(exposure[id]??0)+s.seconds
    if(context)crosswindExposure[id]=crosswindExposureStep(context,s,id,crosswindExposure[id]??0)
   }
   const current=surfaceAt(base.materialSegments,Math.min(m.nextDistanceKm,e.stage.distanceKm-1e-9)).surface
    const memberScores=g.riderIds.map(id=>({id,score:bk2CobbleScore(base,caps,id),exposure:exposure[id]??0}))
   const avg=memberScores.reduce((n,r)=>n+r.score,0)/memberScores.length
   const activeCount=groups.filter(group=>!group.finished).length
    const eventEligible=!m.finished&&memberScores.length>1&&activeCount+rows.filter(row=>row.splitAfter).length<topology.maximumGroups
   let split:any=null
   if(eventEligible){
    const candidates=memberScores.filter(r=>current!=='asphalt'&&avg-r.score>=COBBLED_POLICY.separationMinimumSkillGap&&r.exposure>=COBBLED_POLICY.separationExposureSeconds)
    const candidateFront=g.riderIds.filter(id=>!candidates.some(r=>r.id===id)),atKm=m.nextDistanceKm,atSecond=second+m.elapsedSeconds
    const weatherFactor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,atSecond).weather,atKm).speedMultiplier
    const candidateFrontSpeed=candidateFront.length?bk2Physics(base,caps,candidateFront,w.after,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed:0
    const cobbleWeakIds=candidates.filter(r=>candidateFrontSpeed>bk2Physics(base,caps,[r.id],w.after,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed+1e-10).map(r=>r.id).sort()
    let weakIds=cobbleWeakIds.slice()
    let trigger:'cobble'|'crosswind'|undefined=weakIds.length?'cobble':undefined
    let crosswindCandidateIds:string[]=[],crosswindWeakIds:string[]=[]
    if(context&&second>=((crosswindCooldown.get(g.groupId)??0))){
     const capability=crosswindCapabilityScores(base,g.riderIds,w.after,atKm)
     const scores=g.riderIds.map(id=>({id,score:capability[id],exposure:crosswindExposure[id]??0}))
     const mean=scores.reduce((sum,row)=>sum+row.score,0)/scores.length
     const crosswindCandidates=scores.filter(row=>mean-row.score>=context.crosswindPolicy.minimumCapabilityGap&&
      row.exposure>=context.crosswindPolicy.requiredExposureSeconds)
     crosswindCandidateIds=crosswindCandidates.map(row=>row.id).sort()
     const retainedIds=g.riderIds.filter(id=>!crosswindCandidates.some(row=>row.id===id)).sort()
     const retainedSpeed=retainedIds.length?bk2Physics(base,caps,retainedIds,w.after,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed:0
     crosswindWeakIds=crosswindCandidates.filter(row=>{
      const individual=bk2Physics(base,caps,[row.id],w.after,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
      return retainedSpeed>individual+1e-10&&retainedSpeed-individual>=context.crosswindPolicy.minimumPaceDeficitKmh
     }).map(row=>row.id).sort()
     if(!weakIds.length&&crosswindWeakIds.length&&crosswindWeakIds.length<g.riderIds.length){weakIds=crosswindWeakIds;trigger='crosswind'}
    }
    if(weakIds.length>0&&weakIds.length<g.riderIds.length){
     const frontIds=g.riderIds.filter(id=>!weakIds.includes(id)),retained=bk2Physics(base,caps,frontIds,w.after,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
     const dropped=bk2Physics(base,caps,weakIds,w.after,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
     if(retained>dropped+1e-10){
      const newId=`${g.groupId}:${trigger}:${atSecond}`
      bk2Fail(!usedIds.has(newId),'generated group identifier collision');usedIds.add(newId)
      const deficits=Object.fromEntries(weakIds.map(id=>[id,retained-bk2Physics(base,caps,[id],w.after,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed]))
      split={raceSecond:atSecond,kilometre:atKm,sourceGroupId:g.groupId,frontGroupId:g.groupId,droppedGroupId:newId,riderIds:weakIds,
       paceDeficitsKmh:deficits,frontConstrainedSpeedKmh:retained,droppedConstrainedSpeedKmh:dropped,
       ...(context?{trigger:trigger??'cobble',crosswindExposureByRider:Object.fromEntries(weakIds.map(id=>[id,crosswindExposure[id]??0])),
        crosswindDecision:{evaluatedAtSecond:second,cooldownUntilSecond:crosswindCooldown.get(g.groupId)??0,
         cooldownActive:second<(crosswindCooldown.get(g.groupId)??0),exposureByRider:Object.fromEntries(g.riderIds.map(id=>[id,crosswindExposure[id]??0])),
         candidates:crosswindCandidateIds,eligibleRiders:crosswindWeakIds,
         postSplitExposureByRider:Object.fromEntries([...frontIds.map(id=>[id,crosswindExposure[id]??0] as const),
          ...weakIds.map(id=>[id,trigger==='crosswind'?0:(crosswindExposure[id]??0)] as const)]),
         cooldownUntilAfterSecond:trigger==='crosswind'?atSecond+context.crosswindPolicy.splitCooldownSeconds:(crosswindCooldown.get(g.groupId)??0)},
        overlapResolution:{cobbleCandidates:cobbleWeakIds,
         crosswindCandidates:crosswindWeakIds,selected:trigger??'cobble',precedence:'cobble_then_crosswind_single_split_per_group_tick'}}:{})}
      const frontExposure=Object.fromEntries(frontIds.map(id=>[id,exposure[id]])),dropExposure=Object.fromEntries(weakIds.map(id=>[id,exposure[id]]))
      const frontCrosswind=context?Object.fromEntries(frontIds.map(id=>[id,crosswindExposure[id]??0])):undefined
      const dropCrosswind=context?Object.fromEntries(weakIds.map(id=>[id,trigger==='crosswind'?0:(crosswindExposure[id]??0)])):undefined
      next.push({groupId:g.groupId,riderIds:frontIds,position:atKm,energy:Object.fromEntries(frontIds.map(id=>[id,w.after[id]])),
       exposure:frontExposure,crosswindExposure:frontCrosswind,targetGroupId:g.targetGroupId,finished:false})
      next.push({groupId:newId,riderIds:weakIds,position:atKm,energy:Object.fromEntries(weakIds.map(id=>[id,w.after[id]])),
       exposure:dropExposure,crosswindExposure:dropCrosswind,targetGroupId:g.groupId,pursuitEligibility:undefined,finished:false})
      if(trigger==='crosswind')crosswindCooldown.set(g.groupId,atSecond+context!.crosswindPolicy.splitCooldownSeconds)
     }
    }
   }
  rows.push({groupId:g.groupId,riderIds:g.riderIds.slice(),pursuitTargetGroupId:g.targetGroupId,fromSecond:second,toSecond:second+m.elapsedSeconds,fromKm:g.position,toKm:m.nextDistanceKm,
   slices:m.slices,riders:w.rows,finished:m.finished,splitAfter:split,...(context?{pursuitEligibility:g.pursuitEligibility??null,
    crosswindCooldownUntilSecond:cooldownAtOpening.get(g.groupId)??0,crosswindExposureAfterByRider:{...crosswindExposure}}:{})})
   if(m.finished){for(const id of g.riderIds)finishedAt[id]=second+m.elapsedSeconds;next.push({...g,position:m.nextDistanceKm,energy:w.after,exposure,finished:true})}
   else if(!split)next.push({...g,position:m.nextDistanceKm,energy:w.after,exposure,crosswindExposure:context?crosswindExposure:undefined,finished:false})
  }
  for(const g of next){
   if(g.finished){g.targetGroupId=null;continue}
   let target=g.targetGroupId
   while(target&&targetAliases.has(target))target=targetAliases.get(target)??null
   if(target===g.groupId||!next.some(candidate=>candidate.groupId===target&&!candidate.finished))target=null
   g.targetGroupId=target
  }
   const openingRiders=active.flatMap(group=>group.riderIds).sort(),allNextRiders=next.flatMap(group=>group.riderIds).sort(),
    openingSet=new Set(openingRiders),nextRiders=allNextRiders.filter(riderId=>openingSet.has(riderId))
   bk2Fail(new Set(allNextRiders).size===allNextRiders.length&&eq(nextRiders,openingRiders),
    `final tick topology must conserve each active rider exactly once across surviving paths and valid splits (time=${second}; opening=${openingRiders.join(',')}; next=${nextRiders.join(',')})`)
   for(const riderId of openingRiders){
    const opening=active.find(group=>group.riderIds.includes(riderId))!.energy[riderId]
    let uncapped=0
    for(const row of rows)for(const work of row.riders??[])if(work.riderId===riderId)uncapped+=work.uncappedCost
    const expected=Math.max(0,opening-uncapped),owner=next.find(group=>group.riderIds.includes(riderId))
    bk2Fail(!!owner&&close(owner.energy[riderId],expected)&&close(terminalEnergy[riderId],expected),
     'finalized tick workload does not reconcile with rider opening and terminal energy')
   }
  if(extension?.parentGroupId){
   let parent:string|null=extension.parentGroupId
   while(parent&&targetAliases.has(parent))parent=targetAliases.get(parent)??null
   if(parent)extension.parentGroupId=parent
  }
   groups=next.sort((a,b)=>a.groupId.localeCompare(b.groupId));bk2Fail(groups.filter(g=>!g.finished).length<=activeGroupLimit,'active group bound exceeded')
  const elapsed=individualTimeTrial&&hasUnstartedITTEntrants()?tickElapsed:rows.length?Math.max(...rows.map(r=>r.toSecond-second)):tickElapsed
  bk2Fail(elapsed>0,'world tick did not advance')
    const appliedCommands:BK6TacticalCommandRecord[]=[]
     if(tacticalRuntime)for(const {command,group,energy,speedBefore,speedAfter} of commandPreState.values()){
     const owner=next.find(candidate=>candidate.riderIds.includes(command.riderId))
     bk2Fail(owner,'effort command actor was lost from finalized tick topology')
     const afterEnergy=owner.energy[command.riderId]
     bk2Fail(Number.isFinite(afterEnergy)&&afterEnergy>=0&&afterEnergy<energy,
      'effort command did not produce a positive, reserve-bounded workload effect')
     const before={tick:tickIndex,groupId:group.groupId,riderIds:group.riderIds.slice().sort(),positionKm:group.position,
      energy,targetGroupId:group.targetGroupId}
     const after={tick:tickIndex,groupId:owner.groupId,riderIds:owner.riderIds.slice().sort(),positionKm:owner.position,
      energy:afterEnergy,targetGroupId:owner.targetGroupId}
     const {expectedRevision:_,...contractCommand}=command
     const record:BK6TacticalCommandRecord={...contractCommand,outcome:{status:'applied',reason:null,
      effectiveBehavior:`${BK6_EFFORT_POLICY.id}:${command.requested.kind}:${BK6_EFFORT_POLICY.level}:${tacticalRuntime.model.multiplier}:${tacticalRuntime.model.speedResponse}`,before,after,
       effects:[{kind:'energy',riderIds:[command.riderId],before:energy,after:afterEnergy,unit:'energy_points'},
        ...(speedAfter>speedBefore?[{kind:'movement_speed' as const,riderIds:[command.riderId],before:speedBefore,after:speedAfter,unit:'km/h' as const}]:[])]}}
     appliedCommands.push(record);tacticalRuntime.records.push(record)
     markTacticalDecisionApplied(tacticalRuntime,command.commandId)
    }
    const completedTick={raceSecond:second,elapsedSeconds:elapsed,groups:rows,separations:rows.flatMap(r=>r.splitAfter?[r.splitAfter]:[]),
   contacts:contacts.filter((item:any)=>item.event).map((item:any)=>item.event),
     ...(appliedCommands.length?{tacticalCommandIds:appliedCommands.map(command=>command.commandId)}:{}),
    ...(individualTimeTrial?{individualStartEvents}:{}),...(extension?{incidentEvents:tickIncidentEvents}:{}),...(lifecycleRuntime?{lifecycleEvents:lifecycleEventsThisTick,
     withdrawalEvents:physicalWithdrawalsThisTick}:{})}
    if(tacticalRuntime)tacticalRuntime.activeEffortByRider={}
   ticks.push(completedTick)
   second+=elapsed
   yield {tick:completedTick,captureState:(includeHistory=false)=>({second,groups:structuredClone(groups),startedRiderIds:[...startedRiderIds].sort(),crosswindCooldown:[...crosswindCooldown.entries()],
    finishedAt:{...finishedAt},terminalEnergy:{...terminalEnergy},usedIds:[...usedIds],ticks:includeHistory?structuredClone(ticks):undefined,guard,
    incident:extension?structuredClone(extension):null,...(lifecycleRuntime?{lifecycleRuntime:structuredClone(lifecycleRuntime)}:{})})}
 }
 if(lifecycleRuntime){
  const boundaryTick=lifecycleRuntime.state.tickIndex+1
  const newlyFinished=Object.keys(finishedAt).filter(id=>lifecycleRuntime!.state.statusByRider[id]==='active').sort()
  if(newlyFinished.length){const priorEvents=lifecycleRuntime.state.events.length
   lifecycleRuntime.state=applyBK6RiderLifecycleBoundary(lifecycleRuntime.state,{tickIndex:boundaryTick,raceSecond:second,
    transitions:newlyFinished.map(riderId=>({eventId:`finish-${e.stage.raceId}-${riderId}-${boundaryTick}`,riderId,toStatus:'finished' as const,reason:null}))})
   lifecycleRuntime.terminalEvents=lifecycleRuntime.state.events.slice(priorEvents)}
 }
 const classification=individualTimeTrial?buildBK6ITTClassification(individualTimeTrial,ids.filter(riderId=>finishedAt[riderId]!==undefined)
  .map(riderId=>({riderId,finishRaceSecond:finishedAt[riderId]}))).map(row=>({...row,
   status:lifecycleRuntime?.state.statusByRider[row.riderId]==='withdrawn'?'withdrawn':row.status,
   energy:terminalEnergy[row.riderId]})):
  ids.filter(riderId=>!lifecycleRuntime||lifecycleRuntime.state.statusByRider[riderId]==='finished')
   .map(riderId=>({riderId,finishTimeSeconds:finishedAt[riderId],energy:terminalEnergy[riderId],rank:0}))
   .sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((r,i)=>({...r,rank:i+1}))
  const commandContext=tacticalRuntime?.records.length?{raceId:e.stage.raceId,stageId:e.stage.stageId,tickCount:ticks.length,
   roster:new Map(e.stage.riders.map(r=>[r.riderId,r.teamId])),owners:tacticalRuntime.authority}:undefined
  const tacticalCommands=commandContext?createBK6TacticalCommandTranscript(tacticalRuntime!.records,commandContext):undefined
 const baseValue={evidenceSha256:deterministicHashValue(e),ticks,classification,classificationSha256:deterministicHashValue(classification),
  terminalEnergy:Object.fromEntries(ids.map(id=>[id,terminalEnergy[id]])),official:false as const,hostedWriteAllowed:false as const,
   sportingAllowed:false as const,accountingAllowed:false as const,...(tacticalCommands?{tacticalCommands}:{})}
 return {...baseValue,...(lifecycleRuntime?{riderLifecycle:lifecycleRuntime.state,withdrawalEvents:lifecycleRuntime.events,
  terminalLifecycleEvents:lifecycleRuntime.terminalEvents}:{}),evidence:e,
  hash:deterministicHashValue({...baseValue,...(lifecycleRuntime?{riderLifecycle:lifecycleRuntime.state,withdrawalEvents:lifecycleRuntime.events,
   terminalLifecycleEvents:lifecycleRuntime.terminalEvents}:{})})} as CombinedGroupPursuitReceipt
}
function runCombinedGroupPursuitCore(e:CombinedGroupPursuitEvidence,context?:BK3Context,extension?:BK4Runtime,topology:BK2Topology=BK2_LEGACY_TOPOLOGY,
 compactWorkloadRefs=false,acceptanceRun?:BK6AcceptanceRun,allowSequentialContacts=false,tacticalRuntime?:BK6TacticalRuntime):CombinedGroupPursuitReceipt{
 const iterator=iterateCombinedGroupPursuitCore(e,context,extension,topology,compactWorkloadRefs,acceptanceRun,allowSequentialContacts,undefined,tacticalRuntime)
 let completed=iterator.next();while(!completed.done)completed=iterator.next()
 bk2Fail(completed.done,'physical race iterator did not finalize after its last tick')
 return completed.value
}
export function runCombinedGroupPursuitPhysicalStage(e:CombinedGroupPursuitEvidence):CombinedGroupPursuitReceipt{
 return runCombinedGroupPursuitCore(e)
}
function runCombinedCrosswindEchelonCore(e:CombinedCrosswindEchelonEvidence,topology:BK2Topology=BK2_LEGACY_TOPOLOGY,
 acceptanceRun?:BK6AcceptanceRun,allowSequentialContacts=false,tacticalRuntime?:BK6TacticalRuntime,contextOverride?:BK3Context):CombinedCrosswindEchelonReceipt{
  const {context:baseContext}=validateBK3(e,topology),baseContextWithWrapper=contextOverride??baseContext,
   context=baseContextWithWrapper&&tacticalRuntime?{...baseContextWithWrapper,tacticalRuntime}:baseContextWithWrapper,
   baseReceipt=runCombinedGroupPursuitCore(bk3AsBK2(e),context,undefined,topology,!!acceptanceRun,acceptanceRun,allowSequentialContacts,tacticalRuntime)
 const ticks=baseReceipt.ticks.map((tick:any)=>tick)
 const rotationHistory=new Map<string,{ordinal:number;members:string;eligible:string;front:string}>()
 const echelonTicks=baseReceipt.ticks.map((tick:any)=>{
  const formations=tick.groups.flatMap((group:any)=>group.slices.map((slice:any,index:number)=>({
   raceSecond:slice.weather.fromSecond,groupId:group.groupId,fromKm:slice.fromKm,toKm:slice.toKm,
   roadWidthMeters:slice.echelonFormation?.roadWidthMeters??null,rotationOrdinal:slice.echelonFormation?.rotationOrdinal??null,
   formation:slice.echelonFormation??null,slotWitnesses:slice.echelonFormation?.positions??[],sliceIndex:index})))
  const rotations:any[]=[]
  for(const group of tick.groups)for(const slice of group.slices){
   const formation=slice.echelonFormation;if(!formation)continue
   const members=group.riderIds.slice().sort().join(','),eligible=formation.eligibleRiderIds.slice().sort().join(','),previous=rotationHistory.get(group.groupId)
   const membershipChanged=!!previous&&previous.members!==members,eligibilityChanged=!!previous&&previous.eligible!==eligible
   const scheduled=!!previous&&previous.ordinal!==formation.rotationOrdinal
   const reason=!previous?'initial':membershipChanged?'group_topology':eligibilityChanged?'eligibility_change':scheduled?'scheduled':undefined
   if(reason)rotations.push({groupId:group.groupId,raceSecond:slice.weather.fromSecond,rotationOrdinal:formation.rotationOrdinal,
    frontRiderId:formation.frontRiderId,eligibleRiderIds:formation.eligibleRiderIds,rotationPoolRiderIds:formation.rotationPoolRiderIds,
    membership:group.riderIds.slice().sort(),reason})
   rotationHistory.set(group.groupId,{ordinal:formation.rotationOrdinal,members,eligible,front:formation.frontRiderId})
  }
  return {raceSecond:tick.raceSecond,formations,rotations,
   pursuitStates:tick.groups.map((group:any)=>({groupId:group.groupId,fromSecond:group.fromSecond,fromKm:group.fromKm,
    targetGroupId:group.pursuitTargetGroupId,eligibility:group.pursuitEligibility??null,
    crosswindCooldownUntilSecond:group.crosswindCooldownUntilSecond??null,
    crosswindExposureAfterByRider:group.crosswindExposureAfterByRider??null})),
   splitReasons:tick.separations.map((event:any)=>({sourceGroupId:event.sourceGroupId,trigger:event.trigger??'cobble',atSecond:event.raceSecond,atKm:event.kilometre,
    riderIds:event.riderIds,exposureByRider:event.crosswindExposureByRider??{},overlapResolution:event.overlapResolution??null}))}
 })
 const value={evidenceSha256:deterministicHashValue(e),ticks,classification:baseReceipt.classification,
  classificationSha256:baseReceipt.classificationSha256,terminalEnergy:baseReceipt.terminalEnergy,
  echelonTicks,...(baseReceipt.tacticalCommands?{tacticalCommands:baseReceipt.tacticalCommands}:{}),
  official:false as const,hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const}
 return {...value,evidence:e,echelonTicks,hash:deterministicHashValue(value)}
}
export function runCombinedCrosswindEchelonPhysicalStage(e:CombinedCrosswindEchelonEvidence,topology:BK2Topology=BK2_LEGACY_TOPOLOGY):CombinedCrosswindEchelonReceipt{
 return runCombinedCrosswindEchelonCore(e,topology)
}
function bk4EchelonChronology(ticks:readonly any[]){
 const history=new Map<string,{ordinal:number;members:string;eligible:string}>()
 return ticks.map(tick=>{
  const formations=tick.groups.flatMap((group:any)=>group.slices.map((slice:any,index:number)=>({raceSecond:slice.weather.fromSecond,groupId:group.groupId,
   fromKm:slice.fromKm,toKm:slice.toKm,roadWidthMeters:slice.echelonFormation?.roadWidthMeters??null,
   rotationOrdinal:slice.echelonFormation?.rotationOrdinal??null,formation:slice.echelonFormation??null,
   slotWitnesses:slice.echelonFormation?.positions??[],sliceIndex:index})))
  const rotations:any[]=[]
  for(const group of tick.groups)for(const slice of group.slices){
   const f=slice.echelonFormation;if(!f)continue
   const members=group.riderIds.slice().sort().join(','),eligible=f.eligibleRiderIds.slice().sort().join(','),prev=history.get(group.groupId)
   const membership=!!prev&&prev.members!==members,eligibility=!!prev&&prev.eligible!==eligible,scheduled=!!prev&&prev.ordinal!==f.rotationOrdinal
   const reason=!prev?'initial':membership?'group_topology':eligibility?'eligibility_change':scheduled?'scheduled':undefined
   if(reason)rotations.push({groupId:group.groupId,raceSecond:slice.weather.fromSecond,rotationOrdinal:f.rotationOrdinal,frontRiderId:f.frontRiderId,
    eligibleRiderIds:f.eligibleRiderIds,rotationPoolRiderIds:f.rotationPoolRiderIds,membership:group.riderIds.slice().sort(),reason})
   history.set(group.groupId,{ordinal:f.rotationOrdinal,members,eligible})
  }
  return {raceSecond:tick.raceSecond,formations,rotations,
   pursuitStates:tick.groups.map((group:any)=>({groupId:group.groupId,fromSecond:group.fromSecond,fromKm:group.fromKm,
    targetGroupId:group.pursuitTargetGroupId,eligibility:group.pursuitEligibility??null,
    crosswindCooldownUntilSecond:group.crosswindCooldownUntilSecond??null,crosswindExposureAfterByRider:group.crosswindExposureAfterByRider??null})),
   splitReasons:tick.separations.map((event:any)=>({sourceGroupId:event.sourceGroupId,trigger:event.trigger??'cobble',atSecond:event.raceSecond,atKm:event.kilometre,
    riderIds:event.riderIds,exposureByRider:event.crosswindExposureByRider??{},overlapResolution:event.overlapResolution??null}))}
 })
}
function bk6EchelonReferences(ticks:readonly any[]){
 return ticks.map((tick:any,tickIndex:number)=>({tickIndex,raceSecond:tick.raceSecond,
  groups:tick.groups.map((group:any)=>({groupId:group.groupId,sliceCount:group.slices.length}))}))
}
function checkpointJsonValue(value:any):any{
 if(Array.isArray(value))return value.map(checkpointJsonValue)
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([,entry])=>entry!==undefined)
  .map(([key,entry])=>[key,checkpointJsonValue(entry)]))
 return value
}
function createTacticalRuntime(authority:Readonly<Record<string,string>>,model:BK6EffortModel,resume?:BK6TacticalRuntime):BK6TacticalRuntime{
 if(resume)return structuredClone({...resume,authority,model}) as BK6TacticalRuntime
 return {authority,model,submissions:[],pending:[],records:[],decisions:[],appliedIds:new Set(),sequenceIds:new Set(),riderTickKeys:new Set(),activeEffortByRider:{}}
}
const BK6_TACTICAL_DECISION_LIMIT=8192
function recordTacticalDecision(runtime:BK6TacticalRuntime,command:BK6TacticalCommandSubmission,revision:number,
 status:BK6TacticalCommandDecision['status'],reason:string|null){
 bk2Fail(runtime.decisions.length<BK6_TACTICAL_DECISION_LIMIT,'tactical decision history reached its bounded capacity')
 runtime.decisions.push({ordinal:runtime.decisions.length+1,commandId:typeof command?.commandId==='string'?command.commandId:null,
  sequence:Number.isSafeInteger(command?.sequence)?command.sequence:null,
  requestedTick:Number.isSafeInteger(command?.applicationTick)?command.applicationTick:null,
  observedRevision:revision,status,reason})
}
function markTacticalDecisionApplied(runtime:BK6TacticalRuntime,commandId:string){
 let index=-1;for(let i=runtime.decisions.length-1;i>=0;i--)if(runtime.decisions[i].commandId===commandId&&runtime.decisions[i].status==='accepted'){index=i;break}
 bk2Fail(index>=0,'accepted tactical command has no pending decision record')
 runtime.decisions[index]={...runtime.decisions[index],status:'applied'}
}
function validateTacticalSubmission(e:CombinedFullScaleEvidence,authority:Readonly<Record<string,string>>,command:BK6TacticalCommandSubmission,
 revision:number,groups:readonly BK2Group[],runtime:BK6TacticalRuntime):string|null{
 const rider=e.stage.riders.find(row=>row.riderId===command?.riderId)
 if(!command||Object.keys(command).sort().join(',')!=='applicationTick,commandId,expectedRevision,ownerId,raceId,requested,riderId,sequence,stageId,submittedTick,teamId')return 'malformed_command'
 if(!rider||command.teamId!==rider.teamId||authority[rider.teamId]!==command.ownerId)return 'unauthorized_owner_or_team'
 if(command.raceId!==e.stage.raceId||command.stageId!==e.stage.stageId)return 'race_identity_mismatch'
 if(!/^[A-Za-z0-9:_-]{1,128}$/.test(command.commandId)||runtime.appliedIds.has(command.commandId)||runtime.submissions.some(row=>row.commandId===command.commandId))return 'duplicate_or_invalid_command_id'
 if(!Number.isSafeInteger(command.sequence)||command.sequence<1||runtime.sequenceIds.has(command.sequence))return 'duplicate_or_invalid_sequence'
 if(!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision!==revision||command.submittedTick!==revision||command.applicationTick!==revision||
  command.requested?.expectedRevision!==revision||command.requested?.requestedTick!==revision)return 'stale_or_invalid_tick_boundary'
  if(!command.requested||Object.keys(command.requested).sort().join(',')!=='expectedRevision,kind,payload,requestedTick'||
   !Number.isSafeInteger(command.requested.expectedRevision)||command.requested.expectedRevision!==revision||
   !Number.isSafeInteger(command.requested.requestedTick)||command.requested.requestedTick!==revision||
   !['attack','chase','follow','support','effort'].includes(command.requested.kind)||!command.requested.payload||
   Array.isArray(command.requested.payload))return 'unsupported_tactical_behavior'
  const kind=command.requested.kind,payload=command.requested.payload,keys=Object.keys(payload).sort().join(',')
  if(kind==='effort'&&(keys!=='level'||payload.level!=='increased')||kind==='attack'&&keys!==''||
   kind==='chase'&&(keys!=='targetGroupId'||typeof payload.targetGroupId!=='string')||
   (kind==='follow'||kind==='support')&&(keys!=='targetRiderId'||typeof payload.targetRiderId!=='string'))return 'unsupported_tactical_behavior'
  if(runtime.riderTickKeys.has(`${revision}:${command.riderId}`)||runtime.pending.some(row=>row.applicationTick===revision&&row.riderId===command.riderId))
   return 'conflicting_same_tick_command'
 const group=groups.find(row=>!row.finished&&row.riderIds.includes(command.riderId))
 if(!group)return 'rider_not_active_at_boundary'
  if(kind==='attack'&&group.riderIds.length<2)return 'attack_requires_a_multi_rider_group'
  if(kind==='chase'){
   const target=groups.find(row=>!row.finished&&row.groupId===payload.targetGroupId)
   if(!target||target.groupId===group.groupId||group.targetGroupId!==target.groupId||target.position<=group.position)return 'chase_target_not_current_forward_group'
  }
  if(kind==='follow'){
   const targetRider=e.stage.riders.find(row=>row.riderId===payload.targetRiderId)
   const target=targetRider&&groups.find(row=>!row.finished&&row.riderIds.includes(targetRider.riderId))
   if(!target||target.groupId===group.groupId||group.targetGroupId!==target.groupId||target.position<=group.position)return 'follow_target_not_current_forward_group'
  }
  if(kind==='support'){
   const targetRider=e.stage.riders.find(row=>row.riderId===payload.targetRiderId)
   if(!targetRider||targetRider.teamId!==rider.teamId||targetRider.riderId===rider.riderId||!group.riderIds.includes(targetRider.riderId))
    return 'support_target_not_active_same_team_mate'
  }
 if(!(group.energy[command.riderId]>5))return 'insufficient_effort_reserve'
 if(runtime.submissions.length){const prior=runtime.submissions.at(-1)!;if(command.sequence<=prior.sequence)return 'command_sequence_not_increasing'}
 return null
}
function tacticalContractContext(e:CombinedFullScaleEvidence,tickCount:number,authority=e.tacticalAuthority?.ownerByTeam){
 bk2Fail(!!authority,'command transcript requires a frozen synthetic owner mapping')
 return {raceId:e.stage.raceId,stageId:e.stage.stageId,tickCount,roster:new Map(e.stage.riders.map(r=>[r.riderId,r.teamId])),owners:authority!}
}
function auditTacticalRecords(e:CombinedFullScaleEvidence,records:readonly BK6TacticalCommandRecord[]|undefined,tickCount:number){
 if(!records?.length){bk2Fail(records===undefined,'empty command transcript must be omitted');return undefined}
 bk2Fail(!!e.tacticalAuthority,'command-bearing receipt requires frozen synthetic command authority')
 const transcript=createBK6TacticalCommandTranscript(records,tacticalContractContext(e,tickCount))
 validateBK6TacticalCommandTranscript(transcript,tacticalContractContext(e,tickCount))
 bk2Fail(records.every(record=>['attack','chase','follow','support','effort'].includes(record.requested.kind)&&
  (record.requested.kind!=='effort'||record.requested.payload.level==='increased')&&record.outcome.status==='applied'&&
  record.outcome.effectiveBehavior===`${BK6_EFFORT_POLICY.id}:${record.requested.kind}:${BK6_EFFORT_POLICY.level}:${e.tacticalModel!.multiplier}:${e.tacticalModel!.speedResponse}`),
  'command record does not use a documented one-tick physical-effort intent')
 const submissions=records.map(record=>({...record,expectedRevision:record.requested.expectedRevision})) as BK6TacticalCommandSubmission[]
 return {authority:e.tacticalAuthority!.ownerByTeam,model:e.tacticalModel!,submissions,pending:[],records:structuredClone(records),
  decisions:[],
  appliedIds:new Set(records.map(record=>record.commandId)),sequenceIds:new Set(records.map(record=>record.sequence)),
  riderTickKeys:new Set(records.map(record=>`${record.applicationTick}:${record.riderId}`)),activeEffortByRider:{},scheduledForReplay:records}
}
export function runCombinedIncidentEquipmentPhysicalStage(e:CombinedIncidentEquipmentEvidence,topology:BK2Topology=BK2_LEGACY_TOPOLOGY):CombinedIncidentEquipmentReceipt{
  const {base,context,runtime}=validateBK4(e,topology),core=runCombinedGroupPursuitCore(bk3AsBK2(base),context,runtime,topology)
 const incidentEvents=core.ticks.flatMap((tick:any)=>tick.incidentEvents??[]),echelonTicks=bk4EchelonChronology(core.ticks)
 bk2Fail(incidentEvents.filter((x:any)=>x.kind==='incident_onset').length===1&&incidentEvents.some((x:any)=>x.kind==='repair_complete'),
  'frozen incident did not reach its onset and scheduled repair completion')
  const value={evidenceSha256:deterministicHashValue(e),ticks:core.ticks,classification:core.classification,
  classificationSha256:core.classificationSha256,terminalEnergy:core.terminalEnergy,echelonTicks,incidentEvents,
  equipmentAdjustments:runtime.adjustments,official:false as const,hostedWriteAllowed:false as const,
  sportingAllowed:false as const,accountingAllowed:false as const}
  return {...value,evidence:e,hash:deterministicHashValue(value)}
}
function fullScaleAsBK3(e:CombinedFullScaleEvidence):CombinedCrosswindEchelonEvidence{
  const {mode:_,physicalMode:__,contactScheduling:___,individualTimeTrial:__________,topologyPolicy:____,equipment:_____,incident:______,tacticalAuthority:_______,
   tacticalModel:________,playableTourState:_________,...base}=e
 return {...base,mode:'043BK3_combined_crosswind_echelon_v1',policy:COMBINED_CROSSWIND_ECHELON_POLICY}
}
function fullScaleAsBK4(e:CombinedFullScaleEvidence):CombinedIncidentEquipmentEvidence{
 const {mode:_,physicalMode:__,topologyPolicy:___,playableTourState:____,tacticalAuthority:_____,tacticalModel:______,riderLifecycleVersion:_______,...base}=e
 return {...base,mode:'043BK4_combined_incident_equipment_v1',policy:COMBINED_INCIDENT_EQUIPMENT_POLICY,
  equipment:e.equipment!,incident:e.incident!}
}
function validateFullScale(e:CombinedFullScaleEvidence){
 bk2Fail(e&&e.provenance==='synthetic_review_fixture'&&e.mode===COMBINED_FULL_SCALE_POLICY.id&&
  eq(e.topologyPolicy,COMBINED_FULL_SCALE_POLICY)&&['bk3','bk4'].includes(e.physicalMode),
  'explicit frozen 043BK.6 full-scale mode and topology policy are required')
   const fullScaleFields=['contactScheduling','crosswindPolicy','descendingCapabilities','echelon','equipment','incident','individualTimeTrial','materialSegments','mode','playableTourState','riderLifecycleVersion','tacticalAuthority','tacticalModel',
   'openingWeather','physicalMode','policy','provenance','roadGeometry','stage','supply','topologyPolicy','weatherIntervals','wetnessIntervals']
  bk2Fail(Object.keys(e).every(key=>fullScaleFields.includes(key))&&
   (e.contactScheduling===undefined||e.contactScheduling==='bk6_bk3_sequential_contacts_v1'&&e.physicalMode==='bk3')&&
   (e.individualTimeTrial===undefined||e.physicalMode==='bk3'&&e.riderLifecycleVersion===BK6_RIDER_LIFECYCLE_VERSION&&e.contactScheduling===undefined)&&
   (e.riderLifecycleVersion===undefined||e.riderLifecycleVersion===BK6_RIDER_LIFECYCLE_VERSION&&e.physicalMode==='bk3'),
   'unknown full-scale fields or incompatible offline BK6/BK3 contact, lifecycle or ITT mode')
 if(e.individualTimeTrial){
  validateBK6ITTStartSchedule(e.individualTimeTrial)
  const roster=e.stage.riders.map(rider=>rider.riderId).sort(),scheduled=e.individualTimeTrial.entries.map(row=>row.riderId).sort()
  bk2Fail(e.individualTimeTrial.tickSeconds===e.stage.settings.tickSeconds&&eq(roster,scheduled),
   'ITT schedule tick duration and exact physical starter roster must match the frozen stage')
 }
 if(e.physicalMode==='bk3')bk2Fail(e.equipment===undefined&&e.incident===undefined,
  'BK3 full-scale mode cannot carry incident or equipment evidence')
 if(e.physicalMode==='bk4')bk2Fail(e.equipment!==undefined&&e.incident!==undefined,
  'BK4 full-scale mode requires complete equipment and incident evidence')
 if(e.playableTourState!==undefined){
  const state=e.playableTourState,riders=e.stage.riders.map(r=>r.riderId).sort(),categories=['frame','wheelset','tires','groupset','helmet','shoes']
  bk2Fail(state&&['equipmentPerformanceModel,equipmentPerformancePenaltyPctPerLostConditionPoint,provenance,resourceOpeningByRider,version',
   'equipmentPerformanceModel,equipmentPerformancePenaltyPctPerLostConditionPoint,provenance,repairKitRiderId,repairResourceModel,resourceOpeningByRider,version'].includes(Object.keys(state).sort().join(','))&&
   state.version==='uranius_playable_tour_resources_v1'&&state.provenance==='synthetic_review_fixture'&&
   state.equipmentPerformanceModel==='043AL_condition_scaled_road_skill_v1'&&state.equipmentPerformancePenaltyPctPerLostConditionPoint===.2&&state.resourceOpeningByRider&&
   Object.keys(state.resourceOpeningByRider).sort().join(',')===riders.join(','),
   'frozen playable-tour resource state must exactly cover the physical stage roster')
  bk2Fail(state.repairKitRiderId===undefined&&state.repairResourceModel===undefined||e.physicalMode==='bk4'&&
   state.repairKitRiderId===e.incident?.riderId&&state.repairResourceModel==='uranius_playable_tour_incident_repair_v1'&&
   typeof state.repairKitRiderId==='string'&&riders.includes(state.repairKitRiderId),
   'repair-kit allocation must identify the frozen BK4 incident rider')
  const distance=e.stage.distanceKm,requiredUnits=distance===0?0:Math.ceil(distance/40)
  for(const id of riders){
   const row=state.resourceOpeningByRider[id],condition=row?.equipmentCondition
   bk2Fail(row&&['energyGelUnits,equipmentCondition','energyGelUnits,equipmentCondition,repairKitUnits'].includes(Object.keys(row).sort().join(','))&&Number.isInteger(row.energyGelUnits)&&
    row.energyGelUnits>=0&&row.energyGelUnits<=5&&condition&&Object.keys(condition).sort().join(',')===categories.slice().sort().join(',')&&
    (row.repairKitUnits===undefined||Number.isInteger(row.repairKitUnits)&&row.repairKitUnits>=0&&row.repairKitUnits<=1)&&
    (!state.repairKitRiderId||id!==state.repairKitRiderId||row.repairKitUnits===1)&&
    categories.every(category=>Number.isFinite(condition[category])&&condition[category]>=0&&condition[category]<=100),
    'frozen per-rider consumables or equipment-condition opening is malformed')
   const used=Math.min(row.energyGelUnits,requiredUnits),expected=Math.max(.9,1-used*.02)
   bk2Fail(e.supply[id]===expected,'frozen supply energy factor does not match the hashed consumable allocation')
  }
 }
 if(e.tacticalAuthority!==undefined){
  const teams=[...new Set(e.stage.riders.map(r=>r.teamId))].sort(),auth=e.tacticalAuthority
   bk2Fail(auth&&Object.keys(auth).sort().join(',')==='ownerByTeam,version'&&
   auth.version==='043BL3C_synthetic_owner_map_v1'&&auth.ownerByTeam&&Object.keys(auth.ownerByTeam).sort().join(',')===teams.join(',')&&
   teams.every(team=>typeof auth.ownerByTeam[team]==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(auth.ownerByTeam[team])),
    'race-control authority must be an exact synthetic owner mapping for every team')
   if(e.physicalMode==='bk3'){
    const model=e.tacticalModel
    bk2Fail(model&&Object.keys(model).sort().join(',')==='durationTicks,multiplier,speedResponse,version'&&
     model.version==='043BL3C_effort_model_v1'&&Number.isFinite(model.multiplier)&&model.multiplier>=1.01&&model.multiplier<=1.15&&
     model.speedResponse==='cube_root_group_mean_power'&&model.durationTicks===1,
     'synthetic effort model must use the exact versioned schema and bounded paid-power multiplier')
   }else bk2Fail(e.tacticalModel===undefined,'BK4 owner metadata cannot enable the BK3 tactical physical model')
  }
  if(e.physicalMode==='bk3'){
   const base=fullScaleAsBK3(e),v=validateBK3(base,BK6_TOPOLOGY)
   let context:BK3Context=v.context
   if(e.playableTourState){
    const equipmentAdjustments:Record<string,number>={},profile=calculateStageProfileCategory(e.stage).category
    for(const rider of e.stage.riders){
     const components=Object.values(e.playableTourState.resourceOpeningByRider[rider.riderId].equipmentCondition)
     const meanCondition=components.reduce((sum,value)=>sum+value,0)/components.length
     const performancePct=Math.max(-20,Math.min(0,(meanCondition-100)*e.playableTourState!.equipmentPerformancePenaltyPctPerLostConditionPoint))
     const raw=historicalRoadSkillScore(rider.attributes,profile)
     equipmentAdjustments[rider.riderId]=Math.round((raw*performancePct/100+Number.EPSILON)*10000)/10000
    }
    context={...context,equipmentAdjustments}
   }
   return {base,context,initial:v.initial,runtime:undefined as BK4Runtime|undefined,individualTimeTrial:e.individualTimeTrial,
      allowSequentialContacts:e.contactScheduling==='bk6_bk3_sequential_contacts_v1',
      tacticalAuthority:e.tacticalAuthority?.ownerByTeam,tacticalModel:e.tacticalModel}
  }
  const v=validateBK4(fullScaleAsBK4(e),BK6_TOPOLOGY)
  if(e.playableTourState){
   const state=e.playableTourState
   for(const rider of e.stage.riders){
    const components=Object.values(state.resourceOpeningByRider[rider.riderId].equipmentCondition)
    const mean=components.reduce((sum,value)=>sum+value,0)/components.length
    const pct=Math.max(-20,Math.min(0,(mean-100)*state.equipmentPerformancePenaltyPctPerLostConditionPoint))
    const row=e.equipment!.rows.find(value=>value.riderId===rider.riderId)!
    const categories=['frame','wheelset','tires','groupset','helmet','shoes'] as const
    bk2Fail(row.equipmentStagePerformancePct===pct&&categories.every(category=>
     row.components.find(component=>component.category===category)?.conditionPercent===state.resourceOpeningByRider[rider.riderId].equipmentCondition[category]),
     'BK4 equipment rows differ from the independently frozen playable-tour condition state')
   }
  }
   return {base:v.base,context:v.context,initial:v.initial,runtime:v.runtime,individualTimeTrial:undefined,allowSequentialContacts:false,
    tacticalAuthority:e.tacticalAuthority?.ownerByTeam,tacticalModel:undefined}
}
/** Create an offline incremental BK6 session. The iterator suspends only after a
 * canonical world tick has been fully finalized; no physics work is duplicated. */
function createCombinedFullScalePhysicsSessionInternal(input:CombinedFullScaleEvidence,resume?:BK6CoreResumeState):CombinedFullScalePhysicsSession{
 combinedDiagnostics.fullScaleRunnerInvocations+=1
 const e=structuredClone(input),validated=validateFullScale(e),base=validated.base
 const lifecycleRuntime:BK6LifecycleRuntime|undefined=e.riderLifecycleVersion?resume?.lifecycleRuntime?structuredClone(resume.lifecycleRuntime):
  {state:createBK6RiderLifecycle(e.stage.riders.map(rider=>rider.riderId)),pending:[],events:[],terminalEvents:[]}:undefined
 if(lifecycleRuntime){
  validateBK6RiderLifecycle(lifecycleRuntime.state)
  bk2Fail(Object.keys(lifecycleRuntime.state.statusByRider).sort().join(',')===e.stage.riders.map(r=>r.riderId).sort().join(',')&&
   lifecycleRuntime.pending.every(row=>row.applicationTick>lifecycleRuntime.state.tickIndex&&
    lifecycleRuntime.state.statusByRider[row.riderId]==='active'),'withdrawal lifecycle state differs from the frozen BK6 roster or contains stale requests')
 }
 let runtime=resume?.incident?structuredClone(resume.incident):validated.runtime
 if(resume){
  if(e.physicalMode==='bk3')bk2Fail(resume.incident===null,'BK3 checkpoint cannot contain BK4 incident runtime')
  else bk2Fail(!!resume.incident&&!!validated.runtime&&eq(resume.incident.card,validated.runtime.card)&&
   eq(resume.incident.adjustments,validated.runtime.adjustments)&&
   eq([...resume.incident.teams.entries()].sort(),[...validated.runtime.teams.entries()].sort()),
   'BK4 checkpoint incident identity/equipment runtime differs from frozen evidence')
  if(e.physicalMode==='bk4')bk2Fail(!!runtime&&['pending','repair','pickup','pursuit','complete'].includes(runtime.phase)&&Array.isArray(runtime.events)&&
   typeof runtime.started==='boolean','checkpoint contains malformed BK4 lifecycle state')
 }
  const tacticalRuntime=validated.tacticalModel?createTacticalRuntime(validated.tacticalAuthority!,validated.tacticalModel,resume?.tacticalRuntime):undefined
  if(resume&&validated.tacticalModel)bk2Fail(!!resume.tacticalRuntime||resume.ticks.every((tick:any)=>!tick.tacticalCommandIds?.length),
   'command-aware checkpoint is missing tactical execution history')
  if(resume&&!validated.tacticalModel)bk2Fail(resume.tacticalRuntime===undefined,
   'BK4 incident checkpoint cannot contain BK3 tactical runtime state')
 const context=validated.context&&tacticalRuntime?{...validated.context,tacticalRuntime}:validated.context
 const coreResume=resume?{...resume,lifecycleRuntime}:undefined
 const iterator=iterateCombinedGroupPursuitCore(bk3AsBK2(base),context,runtime,BK6_TOPOLOGY,true,undefined,
  validated.allowSequentialContacts,coreResume,tacticalRuntime,lifecycleRuntime,validated.individualTimeTrial)
 let completedTicks=resume?.ticks.length??0,latestTick:any=resume?.ticks.at(-1)??null,core:CombinedGroupPursuitReceipt|null=null
 let captured:any=resume?structuredClone(resume):null,finalReceipt:CombinedFullScaleReceipt|null=null
 let currentCapture:((includeHistory?:boolean)=>any)|null=null
 const openingGroup=validated.initial.groups[Object.keys(validated.initial.groups)[0]]
 const openingEnergy=Object.fromEntries(e.stage.riders.map(rider=>[rider.riderId,validated.initial.riders[rider.riderId].energy]))
 const initialITTEntries=validated.individualTimeTrial?.entries.filter(entry=>entry.startRaceSecond===0)??[]
 const openingGroups:BK2Group[]=validated.individualTimeTrial?initialITTEntries.map(entry=>({groupId:`itt:${entry.riderId}`,riderIds:[entry.riderId],
  position:0,energy:{[entry.riderId]:openingEnergy[entry.riderId]},exposure:{[entry.riderId]:0},
  crosswindExposure:validated.context?{[entry.riderId]:0}:undefined,targetGroupId:null,finished:false})):
  [{groupId:'g0',riderIds:openingGroup.riderIds.slice().sort(),position:0,energy:openingEnergy,
   exposure:Object.fromEntries(openingGroup.riderIds.map(id=>[id,0])),crosswindExposure:validated.context?
    Object.fromEntries(openingGroup.riderIds.map(id=>[id,0])):undefined,targetGroupId:null,finished:false}]
 const openingState={second:0,groups:openingGroups,startedRiderIds:initialITTEntries.map(entry=>entry.riderId).sort(),
   finishedAt:{},terminalEnergy:openingEnergy,crosswindCooldown:[],usedIds:openingGroups.map(group=>group.groupId),incident:runtime??null,ticks:[],guard:0,
   ...(lifecycleRuntime?{lifecycleRuntime}: {})}
 const captureOneTick=()=>{
  const step=iterator.next()
  if(step.done){core=step.value;return false}
  latestTick=step.value.tick;currentCapture=step.value.captureState;completedTicks++
  return true
 }
 const state=():CombinedFullScaleSessionState=>{
  const snap=captured??openingState
  const started=new Set<string>(snap.startedRiderIds??snap.groups.flatMap((group:any)=>group.riderIds)),finishedIds=Object.keys(snap.finishedAt??{}).sort(),
   withdrawnIds=Object.entries(snap.lifecycleRuntime?.state.statusByRider??{}).filter(([,status])=>status==='withdrawn').map(([id])=>id).sort()
  return structuredClone({raceId:e.stage.raceId,stageId:e.stage.stageId,completedTicks,currentSecond:snap.second,complete:core!==null,
   activeGroups:snap.groups.filter((group:any)=>!group.finished).map((group:any)=>({groupId:group.groupId,riderIds:group.riderIds,
    positionKm:group.position,targetGroupId:group.targetGroupId,energy:group.energy,exposure:group.exposure,
    ...(group.crosswindExposure?{crosswindExposure:group.crosswindExposure}:{})})),
   finishedAt:snap.finishedAt,terminalEnergy:snap.terminalEnergy,latestTick,
   crosswindCooldown:snap.crosswindCooldown.map(([groupId,untilSecond]:[string,number])=>({groupId,untilSecond})),usedGroupIds:snap.usedIds,
   incident:snap.incident,...(snap.lifecycleRuntime?{riderLifecycle:snap.lifecycleRuntime.state}: {}),
   ...(validated.individualTimeTrial?{individualTimeTrial:{version:BK6_ITT_START_SCHEDULE_VERSION,
    scheduleSha256:validated.individualTimeTrial.sha256,startedRiderIds:[...started].sort(),
    waitingRiderIds:validated.individualTimeTrial.entries.filter(entry=>!started.has(entry.riderId)).map(entry=>entry.riderId).sort(),
    finishedRiderIds:finishedIds,withdrawnRiderIds:withdrawnIds}}:{})})
 }
 const snapshotWaitingCount=()=>validated.individualTimeTrial?
  validated.individualTimeTrial.entries.filter(entry=>!new Set<string>((captured??openingState).startedRiderIds??[]).has(entry.riderId)).length:0
 const finalize=():CombinedFullScaleReceipt=>{
  bk2Fail(core!==null,'cannot finalize an incomplete BK6 physical session')
  if(finalReceipt)return structuredClone(finalReceipt)
  const incidentEvents=core.ticks.flatMap((tick:any)=>tick.incidentEvents??[])
   const echelonTicks=bk6EchelonReferences(core.ticks),equipmentAdjustments=runtime?.adjustments
  const lifecycleFields=core.riderLifecycle?{riderLifecycle:core.riderLifecycle,withdrawalEvents:core.withdrawalEvents,
   terminalLifecycleEvents:core.terminalLifecycleEvents}:{}
  const value={receiptVersion:(validated.individualTimeTrial?'043BK6_ITT_physical_receipt_v1':'043BK6_compact_physical_workload_refs_v2') as CombinedFullScaleReceipt['receiptVersion'],
   evidenceSha256:deterministicHashValue(e),physicalMode:e.physicalMode,ticks:core.ticks,
   classification:core.classification,classificationSha256:core.classificationSha256,terminalEnergy:core.terminalEnergy,
     echelonTicks,...(runtime?{incidentEvents,equipmentAdjustments}:{}),...(core.tacticalCommands?{tacticalCommands:core.tacticalCommands}:{}),...lifecycleFields,official:false as const,
   hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const}
  finalReceipt={...value,evidence:e,hash:deterministicHashValue(value)}
  return structuredClone(finalReceipt)
 }
   const checkpointValue=(includeHistory:boolean):CombinedFullScaleCheckpoint=>{
   bk2Fail(core===null,'a completed race does not need a resumable checkpoint')
   const snap=currentCapture?currentCapture(includeHistory):captured??openingState
   const incident=snap.incident?{...snap.incident,teams:[...snap.incident.teams.entries()]}:null
    const hasTacticalHistory=!!tacticalRuntime&&(tacticalRuntime.submissions.length>0||tacticalRuntime.records.length>0||tacticalRuntime.decisions.length>0)
    const commandState=hasTacticalHistory?{submissions:tacticalRuntime!.submissions,pending:tacticalRuntime!.pending,records:tacticalRuntime!.records,
     decisions:tacticalRuntime!.decisions,appliedIds:[...tacticalRuntime!.appliedIds],sequenceIds:[...tacticalRuntime!.sequenceIds],riderTickKeys:[...tacticalRuntime!.riderTickKeys]}:undefined
    if(validated.individualTimeTrial)bk2Fail(Array.isArray(snap.startedRiderIds),'ITT checkpoint lacks start history')
    const runtimeState=checkpointJsonValue({groups:snap.groups,crosswindCooldown:snap.crosswindCooldown,finishedAt:snap.finishedAt,terminalEnergy:snap.terminalEnergy,
     usedIds:snap.usedIds,ticks:includeHistory?(snap.ticks??[]):[],guard:snap.guard??completedTicks,incident,randomState:{algorithm:'none' as const,version:1 as const},
     ...(commandState?{tacticalCommands:commandState}:{}),...(lifecycleRuntime?{lifecycleRuntime}: {}),
     ...(validated.individualTimeTrial?{individualTimeTrial:{startedRiderIds:[...snap.startedRiderIds].sort()}}:{})})
    const checkpointVersion:CombinedFullScaleCheckpoint['checkpointVersion']=validated.individualTimeTrial?
     hasTacticalHistory?'043ITT03_bk6_itt_tactical_checkpoint_v1':'043ITT03_bk6_itt_checkpoint_v1':lifecycleRuntime?
     hasTacticalHistory?'043AB03_bk6_lifecycle_tactical_checkpoint_v4':'043AB03_bk6_lifecycle_checkpoint_v3':
     hasTacticalHistory?'043BL3C_bk6_tactical_checkpoint_v2':'043BL3B_bk6_tick_checkpoint_v1'
    const body={checkpointVersion,
     raceId:e.stage.raceId,stageId:e.stage.stageId,
    evidenceSha256:deterministicHashValue(e),completedTicks:completedTicks,nextTickSecond:snap.second,runtime:runtimeState}
   return structuredClone({...body,checkpointSha256:deterministicHashValue(body)})
  }
  const createCheckpoint=():CombinedFullScaleCheckpoint=>checkpointValue(true)
  const createArchivedCheckpoint=():CombinedFullScaleArchivedCheckpoint=>{
   const checkpoint=checkpointValue(false),{checkpointSha256:_compactDigest,...body}=checkpoint
   const archive={storageVersion:'043BL6_tick_archive_checkpoint_v1' as const,checkpoint:body,tickCount:completedTicks}
   return structuredClone({...archive,storageSha256:deterministicHashValue(archive)})
  }
 return {
  advanceTicks(maxTicks=1){bk2Fail(Number.isSafeInteger(maxTicks)&&maxTicks>0&&maxTicks<=100000,'BK6 tick batch must be a positive bounded integer')
   let processed=0;for(;processed<maxTicks&&core===null;processed++)if(!captureOneTick())break
    if(currentCapture)captured=currentCapture(false)
   if(core===null&&captured&&!captured.groups.some((group:any)=>!group.finished)&&snapshotWaitingCount()===0){
    const end=iterator.next();bk2Fail(end.done,'completed BK6 topology yielded another simulation tick');core=end.value
   }
   return state()},
  getCurrentState:state,
   submitTacticalCommand(command){
    if(!tacticalRuntime||!validated.tacticalAuthority)return {accepted:false,reason:'tactical_authority_not_enabled',revision:completedTicks}
    if(tacticalRuntime.decisions.length>=BK6_TACTICAL_DECISION_LIMIT)return {accepted:false,reason:'decision_history_limit',revision:completedTicks}
    if(core!==null){recordTacticalDecision(tacticalRuntime,command,completedTicks,'rejected','race_already_complete');return {accepted:false,reason:'race_already_complete',revision:completedTicks}}
    const snapshot=captured??openingState
    const reason=validateTacticalSubmission(e,validated.tacticalAuthority,command,completedTicks,snapshot.groups,tacticalRuntime)
    if(reason){recordTacticalDecision(tacticalRuntime,command,completedTicks,'rejected',reason);return {accepted:false,reason,revision:completedTicks}}
    const frozen=structuredClone(command)
    recordTacticalDecision(tacticalRuntime,frozen,completedTicks,'accepted',null)
    tacticalRuntime.submissions.push(frozen);tacticalRuntime.pending.push(frozen);tacticalRuntime.sequenceIds.add(command.sequence)
    return {accepted:true,reason:null,revision:completedTicks}
   },
   submitRiderWithdrawal(request){
    if(!lifecycleRuntime)return {accepted:false,reason:'rider_lifecycle_not_enabled',revision:completedTicks}
    if(core!==null)return {accepted:false,reason:'race_already_complete',revision:completedTicks}
    if(!request||typeof request.eventId!=='string'||!/^[A-Za-z0-9:_-]{1,128}$/.test(request.eventId)||
     !['voluntary','medical','mechanical'].includes(request.reason))return {accepted:false,reason:'invalid_withdrawal_request',revision:completedTicks}
    if(lifecycleRuntime.events.some(row=>row.eventId===request.eventId)||lifecycleRuntime.state.events.some(row=>row.eventId===request.eventId)||
     lifecycleRuntime.pending.some(row=>row.eventId===request.eventId))
     return {accepted:false,reason:'duplicate_withdrawal_event',revision:completedTicks}
    if(lifecycleRuntime.state.statusByRider[request.riderId]!=='active')return {accepted:false,reason:'rider_not_active',revision:completedTicks}
    if(lifecycleRuntime.pending.some(row=>row.riderId===request.riderId))return {accepted:false,reason:'withdrawal_already_pending',revision:completedTicks}
    const snapshot=captured??openingState,active=snapshot.groups.filter((group:any)=>!group.finished),activeCount=active.reduce((sum:number,row:any)=>sum+row.riderIds.length,0)
    if(!active.some((group:any)=>group.riderIds.includes(request.riderId)))return {accepted:false,reason:'rider_not_active_in_physical_topology',revision:completedTicks}
    const queuedCount=lifecycleRuntime.pending.filter(row=>row.applicationTick===completedTicks+1).length
    if(activeCount<=queuedCount+1&&snapshotWaitingCount()===0)return {accepted:false,reason:'cannot_withdraw_final_active_rider',revision:completedTicks}
    if(tacticalRuntime?.pending.some(command=>command.applicationTick===completedTicks&&command.riderId===request.riderId))
     return {accepted:false,reason:'conflicting_pending_tactical_command',revision:completedTicks}
    const frozen=structuredClone({eventId:request.eventId,riderId:request.riderId,reason:request.reason,applicationTick:completedTicks+1})
    lifecycleRuntime.pending=[...lifecycleRuntime.pending,frozen]
    return {accepted:true,reason:null,revision:completedTicks}
   },
   getTacticalCommandHistory(){return structuredClone(tacticalRuntime?.records??[])},
   getTacticalCommandDecisions(){return structuredClone(tacticalRuntime?.decisions??[])},
  isComplete(){return core!==null},
   createCheckpoint,createArchivedCheckpoint,
  finalize,
 }
}
export function createCombinedFullScalePhysicsSession(input:CombinedFullScaleEvidence):CombinedFullScalePhysicsSession{
 return createCombinedFullScalePhysicsSessionInternal(input)
}
type BK6ITTAuditState=Readonly<{groups:BK2Group[];startedRiderIds:string[];finishedAt:Record<string,number>;
 terminalEnergy:Record<string,number>;usedIds:string[];nextSecond:number;lifecycle?:BK6RiderLifecycleState;
 terminalLifecycleEvents:readonly any[];withdrawalEvents:readonly any[]}>
/** Independently rebuilds every staggered singleton path from frozen BK6 inputs.
 * It does not invoke the race iterator or contact scheduler. */
function auditBK6ITTChronology(e:CombinedFullScaleEvidence,ticks:readonly any[],withdrawalEvents:readonly any[],
 terminalLifecycleEvents?:readonly any[],tacticalRecords:readonly BK6TacticalCommandRecord[]=[]):BK6ITTAuditState{
 const validated=validateFullScale(e),schedule=validated.individualTimeTrial
 bk2Fail(!!schedule&&e.physicalMode==='bk3'&&validated.context,'ITT chronology requires the frozen BK3 start schedule')
 const v=validateBK2(bk3AsBK2(validated.base),BK6_TOPOLOGY),base=v.base,weather=v.weather,caps=v.caps,initial=v.initial,
  context=validated.context!,combined=combineTimelines(base,weather,context.echelonPolicy.rotationDurationSeconds,2048),
  ids=schedule!.entries.map(row=>row.riderId),started=new Set<string>(),finishedAt:Record<string,number>={},
  terminalEnergy:Record<string,number>=Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])),positions:Record<string,number>={},
  exposure:Record<string,number>={},crosswindExposure:Record<string,number>={},groups:BK2Group[]=[],usedIds=new Set<string>()
 let lifecycle:BK6RiderLifecycleState|undefined=e.riderLifecycleVersion?createBK6RiderLifecycle(ids):undefined
 let second=0
 for(let index=0;index<ticks.length;index++){
  const tick=ticks[index],tickStart=schedule!.entries.filter(row=>row.startRaceSecond===second&&!started.has(row.riderId)).map(row=>({
   version:BK6_ITT_START_SCHEDULE_VERSION,riderId:row.riderId,startOrder:row.startOrder,raceSecond:second,positionKm:0,groupId:`itt:${row.riderId}`}))
  const tickKeys=['contacts','elapsedSeconds','groups','individualStartEvents','raceSecond','separations',
   ...(tick?.tacticalCommandIds?['tacticalCommandIds']:[]),...(tick?.lifecycleEvents?['lifecycleEvents']:[]),...(tick?.withdrawalEvents?['withdrawalEvents']:[])].sort()
  bk2Fail(tick&&Object.keys(tick).sort().join(',')===tickKeys.join(',')&&tick.raceSecond===second&&Array.isArray(tick.groups)&&Array.isArray(tick.separations)&&tick.separations.length===0&&
   Array.isArray(tick.contacts)&&tick.contacts.length===0&&eq(tick.individualStartEvents,tickStart),
   `ITT tick ${index} has a missing, reordered or fabricated scheduled start/contact event`)
  for(const entry of schedule!.entries.filter(row=>row.startRaceSecond===second&&!started.has(row.riderId))){
   started.add(entry.riderId);const groupId=`itt:${entry.riderId}`;usedIds.add(groupId);positions[entry.riderId]=0;exposure[entry.riderId]=0;
   crosswindExposure[entry.riderId]=0;groups.push({groupId,riderIds:[entry.riderId],position:0,energy:{[entry.riderId]:terminalEnergy[entry.riderId]},
    exposure:{[entry.riderId]:0},crosswindExposure:{[entry.riderId]:0},targetGroupId:null,finished:false})
  }
  const withdrawals=(tick.withdrawalEvents??[]).slice()
  bk2Fail(Array.isArray(tick.withdrawalEvents??[])&&withdrawals.every((event:any)=>event&&Object.keys(event).sort().join(',')===
   'energy,eventId,groupId,positionKm,raceSecond,reason,riderId,teamId,tickIndex'&&event.tickIndex===index+1&&event.raceSecond===second&&
   started.has(event.riderId)&&['voluntary','medical','mechanical'].includes(event.reason))&&
   new Set(withdrawals.map((row:any)=>row.riderId)).size===withdrawals.length,'ITT withdrawal evidence is malformed or duplicated')
  const lifecycleEvents=tick.lifecycleEvents??[]
  if(lifecycle){
   const expectedFinish=Object.keys(finishedAt).filter(id=>lifecycle!.statusByRider[id]==='active').sort(),expectedTransitions=[
    ...expectedFinish.map(riderId=>({eventId:`finish-${e.stage.raceId}-${riderId}-${index+1}`,riderId,toStatus:'finished' as const,reason:null})),
    ...withdrawals.map((row:any)=>({eventId:row.eventId,riderId:row.riderId,toStatus:'withdrawn' as const,reason:row.reason}))]
    .sort((a,b)=>a.riderId.localeCompare(b.riderId))
   const priorLength=lifecycle.events.length
   lifecycle=applyBK6RiderLifecycleBoundary(lifecycle,{tickIndex:index+1,raceSecond:second,transitions:expectedTransitions})
   const emitted=lifecycle.events.slice(priorLength)
   bk2Fail(eq(lifecycleEvents,emitted),`ITT lifecycle boundary ${index+1} differs from independently reconstructed finish/withdrawal state`)
  }else bk2Fail(!lifecycleEvents.length&&!withdrawals.length,'ITT withdrawal requires the versioned rider lifecycle contract')
  for(const event of withdrawals){
   const rider=e.stage.riders.find(row=>row.riderId===event.riderId),group=groups.find(row=>row.groupId===`itt:${event.riderId}`&&!row.finished)
   bk2Fail(group&&event.groupId===group.groupId&&event.teamId===rider?.teamId&&event.positionKm===positions[event.riderId]&&
    event.energy===terminalEnergy[event.riderId]&&event.eventId.length>0,
    `ITT withdrawal ${event.riderId} is not supported by its physical opening state`)
   groups.splice(groups.indexOf(group),1);delete positions[event.riderId];delete exposure[event.riderId];delete crosswindExposure[event.riderId]
  }
  const active=groups.filter(group=>!group.finished).slice().sort((a,b)=>a.groupId.localeCompare(b.groupId)),expectedRows:any[]=[]
  bk2Fail(Array.isArray(tick.tacticalCommandIds??[])&&new Set(tick.tacticalCommandIds??[]).size===(tick.tacticalCommandIds??[]).length,
   'ITT tick tactical command references are duplicated')
  const effortByRider:Record<string,number>={}
  const expectedCommandIds=tacticalRecords.filter(row=>row.applicationTick===index&&row.outcome.status==='applied').map(row=>row.commandId)
  bk2Fail(eq(tick.tacticalCommandIds??[],expectedCommandIds),'ITT tick command references do not match independently validated applied commands')
  for(const record of tacticalRecords.filter(row=>row.applicationTick===index&&row.outcome.status==='applied')){
   effortByRider[record.riderId]=e.tacticalModel!.multiplier
  }
  for(const group of active){
   const id=group.riderIds[0],opening={...group.energy},movementInput={...group,position:positions[id],energy:{[id]:terminalEnergy[id]},
    exposure:{[id]:exposure[id]},crosswindExposure:{[id]:crosswindExposure[id]},targetGroupId:null,finished:false}
   const localContext={...context,tacticalRuntime:{activeEffortByRider:effortByRider} as BK6TacticalRuntime}
   movementInput.pursuitEligibility=pursuitEligibilityAt(base,weather,active,movementInput,second,localContext)
   group.pursuitEligibility=movementInput.pursuitEligibility
   const m=bk2Movement(base,caps,movementInput,weather,combined,second,e.stage.settings.tickSeconds,allSpatialBoundaries(base,context.roadWidths),localContext,
    undefined,true,true),w=m.work,updatedExposure={...exposure},updatedCrosswind={...crosswindExposure}
   for(const slice of m.movement.slices){updatedExposure[id]=slice.materialSurface==='asphalt'?0:(updatedExposure[id]??0)+slice.seconds
    updatedCrosswind[id]=crosswindExposureStep(localContext,slice as BK2Slice,id,updatedCrosswind[id]??0)}
   const toSecond=second+m.movement.elapsedSeconds,expected={groupId:group.groupId,riderIds:[id],pursuitTargetGroupId:null,fromSecond:second,toSecond,
    fromKm:positions[id],toKm:m.movement.nextDistanceKm,slices:m.movement.slices,riders:w.rows,finished:m.movement.finished,splitAfter:null,
    pursuitEligibility:movementInput.pursuitEligibility,crosswindCooldownUntilSecond:0,crosswindExposureAfterByRider:{[id]:updatedCrosswind[id]}}
   expectedRows.push(expected)
   const observed=tick.groups.find((row:any)=>row.groupId===group.groupId)
   bk2Fail(observed&&eq(observed,expected),`ITT movement/workload row differs from independent BK6 movement reconstruction (${id}, tick ${index})`)
   positions[id]=m.movement.nextDistanceKm;terminalEnergy[id]=w.after[id];group.position=positions[id];group.energy={[id]:terminalEnergy[id]};
   group.exposure={[id]:updatedExposure[id]};group.crosswindExposure={[id]:updatedCrosswind[id]}
   exposure[id]=updatedExposure[id];crosswindExposure[id]=updatedCrosswind[id]
   if(m.movement.finished){group.finished=true;finishedAt[id]=toSecond}
  }
  bk2Fail(tick.groups.length===expectedRows.length,'ITT tick has missing, duplicated, merged or unknown rider movement rows')
  const waiting=schedule!.entries.some(row=>!started.has(row.riderId)),elapsed=waiting?e.stage.settings.tickSeconds:
   expectedRows.length?Math.max(...expectedRows.map(row=>row.toSecond-second)):e.stage.settings.tickSeconds
  bk2Fail(tick.elapsedSeconds===elapsed&&elapsed>0,'ITT world tick elapsed time does not match scheduled starters and physical paths')
  second+=elapsed
 }
 const actualWithdrawalEvents=ticks.flatMap((tick:any)=>tick.withdrawalEvents??[])
 bk2Fail(eq(actualWithdrawalEvents,withdrawalEvents),'ITT withdrawal wrapper transcript differs from ordered tick evidence')
 if(lifecycle&&terminalLifecycleEvents!==undefined){
  const pendingFinish=Object.keys(finishedAt).filter(id=>lifecycle!.statusByRider[id]==='active').sort(),transitions=pendingFinish.map(riderId=>({
   eventId:`finish-${e.stage.raceId}-${riderId}-${lifecycle!.tickIndex+1}`,riderId,toStatus:'finished' as const,reason:null}))
  if(transitions.length)lifecycle=applyBK6RiderLifecycleBoundary(lifecycle,{tickIndex:lifecycle.tickIndex+1,raceSecond:second,transitions})
  const expectedTerminal=lifecycle.events.filter(event=>event.tickIndex>ticks.length)
  bk2Fail(eq(expectedTerminal,terminalLifecycleEvents),'ITT terminal lifecycle finish evidence is incorrect')
 }
 return {groups,startedRiderIds:[...started].sort(),finishedAt,terminalEnergy,usedIds:[...usedIds].sort(),nextSecond:second,lifecycle,
  terminalLifecycleEvents:lifecycle?.events.filter(event=>event.tickIndex>ticks.length)??[],withdrawalEvents:actualWithdrawalEvents}
}
function validateCombinedFullScaleCheckpoint(e:CombinedFullScaleEvidence,checkpoint:CombinedFullScaleCheckpoint):BK6CoreResumeState{
 const rootKeys='checkpointSha256,checkpointVersion,completedTicks,evidenceSha256,nextTickSecond,raceId,runtime,stageId'
  bk2Fail(checkpoint&&Object.keys(checkpoint).sort().join(',')===rootKeys&&
   ['043BL3B_bk6_tick_checkpoint_v1','043BL3C_bk6_tactical_checkpoint_v2','043AB03_bk6_lifecycle_checkpoint_v3',
    '043AB03_bk6_lifecycle_tactical_checkpoint_v4','043ITT03_bk6_itt_checkpoint_v1','043ITT03_bk6_itt_tactical_checkpoint_v1'].includes(checkpoint.checkpointVersion)&&
   (!!e.riderLifecycleVersion===['043AB03_bk6_lifecycle_checkpoint_v3','043AB03_bk6_lifecycle_tactical_checkpoint_v4',
    '043ITT03_bk6_itt_checkpoint_v1','043ITT03_bk6_itt_tactical_checkpoint_v1'].includes(checkpoint.checkpointVersion))&&
   (checkpoint.checkpointVersion!=='043BL3C_bk6_tactical_checkpoint_v2'&&checkpoint.checkpointVersion!=='043AB03_bk6_lifecycle_tactical_checkpoint_v4'&&
    checkpoint.checkpointVersion!=='043ITT03_bk6_itt_tactical_checkpoint_v1'||!!e.tacticalAuthority)&&
   (!!e.individualTimeTrial===['043ITT03_bk6_itt_checkpoint_v1','043ITT03_bk6_itt_tactical_checkpoint_v1'].includes(checkpoint.checkpointVersion)),
  'unsupported, incomplete or incompatible BK6 checkpoint envelope')
 const {checkpointSha256,...body}=checkpoint as any
 bk2Fail(checkpointSha256===deterministicHashValue(body),'BK6 checkpoint integrity digest does not match its contents')
 bk2Fail(checkpoint.raceId===e.stage.raceId&&checkpoint.stageId===e.stage.stageId&&
  checkpoint.evidenceSha256===deterministicHashValue(e),'BK6 checkpoint race/stage/input identity is incompatible')
  const runtime=checkpoint.runtime as any,baseRuntimeKeys=['crosswindCooldown','finishedAt','groups','guard','incident','randomState','terminalEnergy','ticks','usedIds'],
  hasLifecycleCheckpoint=['043AB03_bk6_lifecycle_checkpoint_v3','043AB03_bk6_lifecycle_tactical_checkpoint_v4',
   '043ITT03_bk6_itt_checkpoint_v1','043ITT03_bk6_itt_tactical_checkpoint_v1'].includes(checkpoint.checkpointVersion),
  hasTacticalCheckpoint=['043BL3C_bk6_tactical_checkpoint_v2','043AB03_bk6_lifecycle_tactical_checkpoint_v4','043ITT03_bk6_itt_tactical_checkpoint_v1'].includes(checkpoint.checkpointVersion),
  isITTCheckpoint=['043ITT03_bk6_itt_checkpoint_v1','043ITT03_bk6_itt_tactical_checkpoint_v1'].includes(checkpoint.checkpointVersion),
  expectedRuntimeKeys=([...baseRuntimeKeys,...(hasTacticalCheckpoint?['tacticalCommands']:[]),...(hasLifecycleCheckpoint?['lifecycleRuntime']:[]),
   ...(isITTCheckpoint?['individualTimeTrial']:[])]).sort().join(',')
 bk2Fail(runtime&&Object.keys(runtime).sort().join(',')===expectedRuntimeKeys&&runtime.randomState?.algorithm==='none'&&
  runtime.randomState?.version===1,'BK6 checkpoint runtime state is incomplete or has unsupported random state')
 const ids=e.stage.riders.map(r=>r.riderId).sort(),idSet=new Set(ids)
 bk2Fail(Array.isArray(runtime.ticks)&&runtime.ticks.length===checkpoint.completedTicks&&
  Number.isSafeInteger(checkpoint.completedTicks)&&checkpoint.completedTicks>=0&&
  Number.isSafeInteger(runtime.guard)&&runtime.guard===checkpoint.completedTicks,'BK6 checkpoint tick counters/history are inconsistent')
 let nextSecond=0
 for(const tick of runtime.ticks){bk2Fail(tick&&tick.raceSecond===nextSecond&&Number.isFinite(tick.elapsedSeconds)&&tick.elapsedSeconds>0&&
   Array.isArray(tick.groups)&&Array.isArray(tick.separations)&&Array.isArray(tick.contacts),
   'BK6 checkpoint tick history has a gap, overlap or malformed receipt row');nextSecond+=tick.elapsedSeconds}
 bk2Fail(checkpoint.nextTickSecond===nextSecond&&Number.isFinite(nextSecond),'BK6 checkpoint next-tick boundary does not follow finalized history')
 let checkpointLifecycle:BK6LifecycleRuntime|undefined
 if(hasLifecycleCheckpoint){
  const saved=runtime.lifecycleRuntime
  bk2Fail(saved&&Object.keys(saved).sort().join(',')==='events,pending,state,terminalEvents'&&Array.isArray(saved.events)&&
   Array.isArray(saved.pending)&&Array.isArray(saved.terminalEvents),'BK6 lifecycle checkpoint transcript is incomplete')
  validateBK6RiderLifecycle(saved.state)
  bk2Fail(saved.state.tickIndex===checkpoint.completedTicks&&saved.state.raceSecond<=checkpoint.nextTickSecond&&
   Object.keys(saved.state.statusByRider).sort().join(',')===ids.join(',')&&saved.terminalEvents.length===0,
   'BK6 lifecycle checkpoint identity or boundary counters are inconsistent')
  bk2Fail(saved.pending.every((row:any)=>row&&Object.keys(row).sort().join(',')==='applicationTick,eventId,reason,riderId'&&
   row.applicationTick===checkpoint.completedTicks+1&&typeof row.eventId==='string'&&typeof row.riderId==='string'&&idSet.has(row.riderId)&&
   ['voluntary','medical','mechanical'].includes(row.reason)&&saved.state.statusByRider[row.riderId]==='active')&&
   new Set(saved.pending.map((row:any)=>row.eventId)).size===saved.pending.length&&new Set(saved.pending.map((row:any)=>row.riderId)).size===saved.pending.length,
   'BK6 lifecycle checkpoint has an invalid or duplicate pending withdrawal')
  const physicalWithdrawals=saved.events.slice().sort((a:any,b:any)=>a.tickIndex-b.tickIndex||a.riderId.localeCompare(b.riderId))
  const ledgerWithdrawals=saved.state.events.filter((row:any)=>row.toStatus==='withdrawn')
  bk2Fail(physicalWithdrawals.length===ledgerWithdrawals.length&&physicalWithdrawals.every((row:any,index:number)=>{
   const event=ledgerWithdrawals[index]
   return !!event&&Object.keys(row).sort().join(',')==='energy,eventId,groupId,positionKm,raceSecond,reason,riderId,teamId,tickIndex'&&
    row.eventId===event.eventId&&row.riderId===event.riderId&&row.tickIndex===event.tickIndex&&row.raceSecond===event.raceSecond&&row.reason===event.reason&&
    row.teamId===e.stage.riders.find(rider=>rider.riderId===row.riderId)?.teamId&&Number.isFinite(row.energy)&&row.energy>=0&&row.energy<=100&&
    Number.isFinite(row.positionKm)&&row.positionKm>=0&&row.positionKm<=e.stage.distanceKm&&
    runtime.ticks[row.tickIndex-1]?.withdrawalEvents?.some((w:any)=>eq(w,row))
  }), 'BK6 lifecycle checkpoint withdrawal witnesses differ from the immutable state and tick journal')
  let rebuilt=createBK6RiderLifecycle(ids)
  for(const [index,tick] of runtime.ticks.entries()){
   const boundaryTick=index+1,events=saved.state.events.filter((event:any)=>event.tickIndex===boundaryTick),withdrawals=events.filter((event:any)=>event.toStatus==='withdrawn')
   bk2Fail(eq(tick.lifecycleEvents,events)&&eq(tick.withdrawalEvents,saved.events.filter((row:any)=>row.tickIndex===boundaryTick)),
    'BK6 checkpoint transition journal does not match finalized per-tick lifecycle and physical evidence')
   for(const event of withdrawals){
    const witness=saved.events.find((row:any)=>row.eventId===event.eventId),prior=index===0?null:runtime.ticks[index-1],previous=prior?.groups
     .flatMap((row:any)=>row.riders.filter((work:any)=>work.riderId===event.riderId).map((work:any)=>({row,work})))
     .sort((a:any,b:any)=>b.row.toSecond-a.row.toSecond)[0]
    const expectedPosition=index===0?0:previous?.row.toKm,expectedEnergy=index===0?
     e.stage.riders.find(rider=>rider.riderId===event.riderId)?.condition?.startingEnergy:previous?.work.tickTerminalEnergy??previous?.work.energy
    bk2Fail(witness&&witness.groupId===(e.individualTimeTrial?`itt:${event.riderId}`:index===0?'g0':previous?.row.groupId)&&witness.raceSecond===tick.raceSecond&&
     close(witness.positionKm,expectedPosition)&&close(witness.energy,expectedEnergy)&&(!previous||close(previous.row.toSecond,tick.raceSecond)),
     'BK6 checkpoint withdrawal is not supported by the preceding finalized physical boundary')
   }
   rebuilt=applyBK6RiderLifecycleBoundary(rebuilt,{tickIndex:boundaryTick,raceSecond:tick.raceSecond,
    transitions:events.map((event:any)=>({eventId:event.eventId,riderId:event.riderId,toStatus:event.toStatus,reason:event.reason}))})
  }
  bk2Fail(eq(rebuilt,saved.state),'BK6 checkpoint lifecycle snapshot is not independently reconstructed from its finalized transition journal')
  checkpointLifecycle=structuredClone(saved)
 }
 bk2Fail(Array.isArray(runtime.groups)&&(runtime.groups.length>0||isITTCheckpoint&&runtime.individualTimeTrial?.startedRiderIds?.length>0),
  'BK6 checkpoint has no authoritative topology')
 const groupIds=new Set<string>(),members:string[]=[],groupFinished:string[]=[]
 for(const group of runtime.groups){
  const groupKeys=Object.keys(group??{}).sort(),requiredGroupKeys='energy,exposure,finished,groupId,position,riderIds,targetGroupId'
  bk2Fail(group&&groupKeys.every((key:string)=>['groupId','riderIds','position','energy','exposure','crosswindExposure','targetGroupId',
   'pursuitEligibility','finished'].includes(key))&&requiredGroupKeys.split(',').every((key:string)=>groupKeys.includes(key))&&
   typeof group.groupId==='string'&&group.groupId.length>0&&!groupIds.has(group.groupId)&&
   Array.isArray(group.riderIds)&&group.riderIds.length>0&&new Set(group.riderIds).size===group.riderIds.length&&
   group.riderIds.every((id:string)=>idSet.has(id))&&Number.isFinite(group.position)&&group.position>=0&&group.position<=e.stage.distanceKm&&
   typeof group.finished==='boolean','BK6 checkpoint contains an invalid group state')
  groupIds.add(group.groupId);members.push(...group.riderIds);if(group.finished)groupFinished.push(...group.riderIds)
  bk2Fail(group.targetGroupId===null||typeof group.targetGroupId==='string'&&group.targetGroupId!==group.groupId&&runtime.groups.some((target:any)=>
   target.groupId===group.targetGroupId&&!target.finished&&target.position>=group.position),
   `BK6 checkpoint contains a stale or non-forward pursuit target (${group.groupId}->${group.targetGroupId}, at ${group.position})`)
  for(const field of ['energy','exposure'] as const){const record=group[field]
   bk2Fail(record&&Object.keys(record).sort().join(',')===group.riderIds.slice().sort().join(',')&&
    group.riderIds.every((id:string)=>Number.isFinite(record[id])&&(field==='energy'?record[id]>=0&&record[id]<=100:record[id]>=0)),
    `BK6 checkpoint ${field} does not match group membership`)}
  bk2Fail(group.crosswindExposure&&Object.keys(group.crosswindExposure).sort().join(',')===group.riderIds.slice().sort().join(',')&&
   group.riderIds.every((id:string)=>Number.isFinite(group.crosswindExposure[id])&&group.crosswindExposure[id]>=0),
   'BK6 checkpoint crosswind exposure does not match group membership')
 }
 const finishedIds=runtime.finishedAt&&Object.keys(runtime.finishedAt),finishedSet=new Set<string>(finishedIds??[])
 const activeMembers=runtime.groups.filter((group:any)=>!group.finished).flatMap((group:any)=>group.riderIds)
 const withdrawnSet=new Set<string>(checkpointLifecycle?.state.events.filter(row=>row.toStatus==='withdrawn').map(row=>row.riderId)??[])
 const expectedActive=ids.filter((id:string)=>!finishedSet.has(id)&&!withdrawnSet.has(id)&&
  (!isITTCheckpoint||runtime.individualTimeTrial.startedRiderIds.includes(id)))
 if(checkpointLifecycle){const pendingFinish=finishedIds.filter((id:string)=>checkpointLifecycle!.state.statusByRider[id]==='active'&&
   (isITTCheckpoint?runtime.finishedAt[id]<=checkpoint.nextTickSecond:close(runtime.finishedAt[id],checkpoint.nextTickSecond)))
  bk2Fail(eq(finishedIds.filter((id:string)=>!pendingFinish.includes(id)).sort(),Object.keys(checkpointLifecycle.state.statusByRider).filter(id=>
  checkpointLifecycle!.state.statusByRider[id]==='finished').sort())&&
  eq([...withdrawnSet].sort(),Object.keys(checkpointLifecycle.state.statusByRider).filter(id=>checkpointLifecycle!.state.statusByRider[id]==='withdrawn').sort()),
  'BK6 lifecycle checkpoint terminal status does not match the physical finish/withdrawal ledgers')}
 bk2Fail(finishedIds&&finishedIds.every((id:string)=>idSet.has(id))&&groupFinished.every((id:string)=>finishedSet.has(id))&&
  eq(activeMembers.slice().sort(),expectedActive)&&new Set(members).size===members.length,
  `BK6 checkpoint active/finished topology does not conserve the frozen rider roster (active=${activeMembers.length}, expected=${expectedActive.length})`)
 const checkpointActiveGroupLimit=isITTCheckpoint?COMBINED_FULL_SCALE_POLICY.maximumRiders:COMBINED_FULL_SCALE_POLICY.maximumActiveGroups
 bk2Fail(runtime.groups.filter((group:any)=>!group.finished).length<=checkpointActiveGroupLimit&&
  (runtime.groups.some((group:any)=>!group.finished)||isITTCheckpoint&&runtime.individualTimeTrial.startedRiderIds.length<ids.length),
  'BK6 checkpoint active topology is complete or exceeds its bound')
 bk2Fail(runtime.finishedAt&&finishedIds.every((id:string)=>Number.isFinite(runtime.finishedAt[id])&&runtime.finishedAt[id]>0&&runtime.finishedAt[id]<=nextSecond),
  'BK6 checkpoint finish timestamps do not match finished group membership')
  bk2Fail(runtime.terminalEnergy&&Object.keys(runtime.terminalEnergy).sort().join(',')===ids.join(',')&&
   ids.every((id:string)=>Number.isFinite(runtime.terminalEnergy[id])&&runtime.terminalEnergy[id]>=0&&runtime.terminalEnergy[id]<=100)&&
  runtime.groups.every((group:any)=>group.riderIds.every((id:string)=>runtime.terminalEnergy[id]===group.energy[id])),
  'BK6 checkpoint terminal energy does not match its surviving/finished groups')
  const auditedLastEnergy=new Map<string,number>()
  for(const tick of runtime.ticks)for(const row of tick.groups)for(const work of row.riders??[]){
   bk2Fail(work&&typeof work.riderId==='string'&&idSet.has(work.riderId)&&Number.isFinite(work.energy)&&work.energy>=0&&work.energy<=100,
    'BK6 checkpoint history contains invalid rider energy evidence')
   auditedLastEnergy.set(work.riderId,work.energy)
  }
  for(const id of ids){
   const opening=e.stage.riders.find(rider=>rider.riderId===id)?.condition?.startingEnergy
   bk2Fail(Number.isFinite(opening),'BK6 checkpoint frozen roster is missing a validated rider opening energy')
   const expected=auditedLastEnergy.get(id)??opening!
   bk2Fail(runtime.terminalEnergy[id]===expected,'BK6 checkpoint terminal energy differs from finalized physical workload history')
  }
 bk2Fail(Array.isArray(runtime.usedIds)&&runtime.usedIds.every((id:any)=>typeof id==='string'&&id.length>0)&&
  new Set(runtime.usedIds).size===runtime.usedIds.length&&runtime.groups.every((group:any)=>runtime.usedIds.includes(group.groupId)),
  'BK6 checkpoint used-group identity ledger is invalid')
 for(const tick of runtime.ticks){
  for(const row of tick.groups??[])bk2Fail(runtime.usedIds.includes(row.groupId),'BK6 checkpoint history names an unknown group identity')
  for(const event of tick.separations??[])bk2Fail(runtime.usedIds.includes(event.sourceGroupId)&&runtime.usedIds.includes(event.droppedGroupId),
   'BK6 checkpoint split history names an unknown group identity')
  for(const event of tick.contacts??[])bk2Fail(runtime.usedIds.includes(event.followerGroupId)&&runtime.usedIds.includes(event.targetGroupId)&&
   runtime.usedIds.includes(event.mergedGroupId),'BK6 checkpoint contact history names an unknown group identity')
 }
  const reconstructedUsedIds=new Set<string>(isITTCheckpoint?[]:['g0'])
  for(const tick of runtime.ticks){
   for(const event of tick.individualStartEvents??[])reconstructedUsedIds.add(event.groupId)
   for(const row of tick.groups??[]){reconstructedUsedIds.add(row.groupId);if(row.pursuitTargetGroupId)reconstructedUsedIds.add(row.pursuitTargetGroupId)}
   for(const event of tick.separations??[]){reconstructedUsedIds.add(event.sourceGroupId);reconstructedUsedIds.add(event.droppedGroupId)}
   for(const event of tick.contacts??[]){reconstructedUsedIds.add(event.followerGroupId);reconstructedUsedIds.add(event.targetGroupId);reconstructedUsedIds.add(event.mergedGroupId)}
   for(const event of tick.incidentEvents??[])for(const field of ['sourceGroupId','affectedGroupId','helperGroupId','parentGroupId','mergedGroupId'] as const){
    const identity=event[field];if(typeof identity==='string'&&identity.length>0)reconstructedUsedIds.add(identity)
   }
  }
  bk2Fail(eq([...reconstructedUsedIds].sort(),runtime.usedIds.slice().sort()),'BK6 checkpoint group identity ledger differs from finalized history')
 bk2Fail(Array.isArray(runtime.crosswindCooldown)&&runtime.crosswindCooldown.every((entry:any)=>Array.isArray(entry)&&entry.length===2&&
  typeof entry[0]==='string'&&runtime.usedIds.includes(entry[0])&&Number.isFinite(entry[1])&&entry[1]>=0)&&
  new Set(runtime.crosswindCooldown.map((entry:any)=>entry[0])).size===runtime.crosswindCooldown.length,
  'BK6 checkpoint crosswind cooldown ledger is malformed')
 const validated=validateFullScale(e)
 let startedRiderIds:string[]|undefined
 if(isITTCheckpoint){
  const savedITT=runtime.individualTimeTrial
  bk2Fail(savedITT&&Object.keys(savedITT).sort().join(',')==='startedRiderIds'&&Array.isArray(savedITT.startedRiderIds)&&
   new Set(savedITT.startedRiderIds).size===savedITT.startedRiderIds.length&&savedITT.startedRiderIds.every((id:string)=>idSet.has(id)),
   'ITT checkpoint starter activation ledger is malformed')
  const audit=auditBK6ITTChronology(e,runtime.ticks,runtime.lifecycleRuntime?.events??[],undefined,runtime.tacticalCommands?.records??[])
  bk2Fail(audit.nextSecond===checkpoint.nextTickSecond&&eq(audit.startedRiderIds,savedITT.startedRiderIds.slice().sort())&&
   eq(audit.finishedAt,runtime.finishedAt)&&eq(audit.terminalEnergy,runtime.terminalEnergy)&&eq(audit.usedIds,runtime.usedIds.slice().sort())&&
   eq(audit.groups.slice().sort((a,b)=>a.groupId.localeCompare(b.groupId)),runtime.groups.slice().sort((a:any,b:any)=>a.groupId.localeCompare(b.groupId)))&&
   eq(audit.lifecycle,checkpointLifecycle?.state)&&runtime.crosswindCooldown.length===0,
   'ITT checkpoint runtime state differs from independently reconstructed start, movement, lifecycle or energy history')
  startedRiderIds=audit.startedRiderIds
 }
 if(e.physicalMode==='bk3')bk2Fail(runtime.incident===null,'BK3 checkpoint cannot contain BK4 incident runtime')
 else bk2Fail(runtime.incident&&validated.runtime&&Array.isArray(runtime.incident.teams)&&eq(runtime.incident.card,validated.runtime.card)&&
  eq(runtime.incident.adjustments,validated.runtime.adjustments)&&
  eq(runtime.incident.teams.slice().sort(),[...validated.runtime.teams.entries()].sort())&&
  ['pending','repair','pickup','pursuit','complete'].includes(runtime.incident.phase)&&Array.isArray(runtime.incident.events)&&
  typeof runtime.incident.started==='boolean','BK4 checkpoint incident state is incompatible with frozen evidence')
 const incident=runtime.incident===null?null:{...runtime.incident,teams:new Map(runtime.incident.teams)}
 let tacticalRuntime:BK6TacticalRuntime|undefined
 if(hasTacticalCheckpoint){
  const saved=runtime.tacticalCommands,authority=e.tacticalAuthority?.ownerByTeam
  bk2Fail(saved&&Object.keys(saved).sort().join(',')==='appliedIds,decisions,pending,records,riderTickKeys,sequenceIds,submissions'&&authority&&
   Array.isArray(saved.pending)&&Array.isArray(saved.records)&&Array.isArray(saved.submissions)&&Array.isArray(saved.decisions)&&Array.isArray(saved.appliedIds)&&
   Array.isArray(saved.sequenceIds)&&Array.isArray(saved.riderTickKeys),'tactical checkpoint command ledger is incomplete')
  const contract=tacticalContractContext(e,Math.max(1,checkpoint.completedTicks+1),authority)
  if(saved.records.length){
   const lastTick=Math.max(...saved.records.map((record:any)=>record.applicationTick))+1
   validateBK6TacticalCommandTranscript(createBK6TacticalCommandTranscript(saved.records,{
    ...contract,tickCount:Math.max(contract.tickCount,lastTick+1)}),{...contract,tickCount:Math.max(contract.tickCount,lastTick+1)})
  }
  const allIds=saved.submissions.map((row:any)=>row.commandId)
  const submissionById=new Map(saved.submissions.map((row:any)=>[row.commandId,row]))
  const pendingIds=saved.pending.map((row:any)=>row.commandId),recordIds=saved.records.map((row:any)=>row.commandId)
  const decisions=saved.decisions as BK6TacticalCommandDecision[]
  bk2Fail(decisions.length<=BK6_TACTICAL_DECISION_LIMIT&&decisions.every((row:any,index:number)=>row&&Object.keys(row).sort().join(',')===
   'commandId,observedRevision,ordinal,reason,requestedTick,sequence,status'&&row.ordinal===index+1&&
   Number.isSafeInteger(row.observedRevision)&&row.observedRevision>=0&&['rejected','accepted','applied'].includes(row.status)&&
   (row.commandId===null||typeof row.commandId==='string')&&(row.sequence===null||Number.isSafeInteger(row.sequence))&&
   (row.requestedTick===null||Number.isSafeInteger(row.requestedTick))&&
   (row.status==='rejected'?typeof row.reason==='string'&&row.reason.length>0:row.reason===null)),
   'tactical checkpoint decision history is malformed')
  const acceptedDecisionIds=decisions.filter(row=>row.status==='accepted').map(row=>row.commandId)
  const appliedDecisionIds=decisions.filter(row=>row.status==='applied').map(row=>row.commandId)
  const commandDecisionRows=decisions.filter(row=>row.status!=='rejected')
  const acceptedCommandIds=commandDecisionRows.map(row=>row.commandId)
  const decisionSubmissionById=new Map(saved.submissions.map((row:any)=>[row.commandId,row]))
  const decisionsMatchAcceptedSubmissions=commandDecisionRows.every(row=>{
   const submission:any=decisionSubmissionById.get(row.commandId)
   return !!submission&&row.sequence===submission.sequence&&row.requestedTick===submission.applicationTick&&
    row.observedRevision===submission.submittedTick&&row.reason===null
  })
  const sameSubmission=(record:any,submission:any)=>record&&submission&&record.commandId===submission.commandId&&record.raceId===submission.raceId&&
   record.stageId===submission.stageId&&record.ownerId===submission.ownerId&&record.teamId===submission.teamId&&record.riderId===submission.riderId&&
   record.sequence===submission.sequence&&record.submittedTick===submission.submittedTick&&record.applicationTick===submission.applicationTick&&
   eq(record.requested,submission.requested)&&submission.expectedRevision===record.requested.expectedRevision
  bk2Fail(new Set(allIds).size===allIds.length&&new Set(pendingIds).size===pendingIds.length&&new Set(recordIds).size===recordIds.length&&
   saved.pending.every((row:any)=>submissionById.has(row.commandId)&&sameSubmission(row,submissionById.get(row.commandId))&&
    row.applicationTick===checkpoint.completedTicks&&row.submittedTick<=row.applicationTick)&&
   saved.records.every((row:any)=>submissionById.has(row.commandId)&&sameSubmission(row,submissionById.get(row.commandId))&&
    row.applicationTick<checkpoint.completedTicks&&row.outcome.status==='applied')&&
   pendingIds.every((id:string)=>!recordIds.includes(id))&&pendingIds.length+recordIds.length===allIds.length&&
   acceptedCommandIds.length===allIds.length&&new Set(acceptedCommandIds).size===acceptedCommandIds.length&&
   decisionsMatchAcceptedSubmissions&&
   eq(acceptedDecisionIds.slice().sort(),pendingIds.slice().sort())&&eq(appliedDecisionIds.slice().sort(),recordIds.slice().sort())&&
   eq(saved.appliedIds.slice().sort(),saved.records.map((row:any)=>row.commandId).sort())&&
   eq(saved.sequenceIds.slice().sort((a:number,b:number)=>a-b),saved.submissions.map((row:any)=>row.sequence).sort((a:number,b:number)=>a-b))&&
   new Set(saved.sequenceIds).size===saved.sequenceIds.length&&saved.sequenceIds.every((n:any)=>Number.isSafeInteger(n)&&n>0)&&
   eq(saved.riderTickKeys.slice().sort(),saved.records.map((row:any)=>`${row.applicationTick}:${row.riderId}`).sort())&&
   new Set(saved.riderTickKeys).size===saved.riderTickKeys.length&&saved.riderTickKeys.every((key:any)=>typeof key==='string'),
   'tactical checkpoint contains duplicated, missing or unsupported command lifecycle state')
   tacticalRuntime={authority,model:e.tacticalModel!,submissions:structuredClone(saved.submissions),pending:structuredClone(saved.pending),records:structuredClone(saved.records),
   decisions:structuredClone(saved.decisions),appliedIds:new Set(saved.appliedIds),sequenceIds:new Set(saved.sequenceIds),riderTickKeys:new Set(saved.riderTickKeys),activeEffortByRider:{}}
    const pendingRuntime:BK6TacticalRuntime={authority,model:e.tacticalModel!,submissions:saved.records.map((record:any)=>({...record,expectedRevision:record.requested.expectedRevision})),pending:[],
    records:structuredClone(saved.records),decisions:[],appliedIds:new Set(saved.appliedIds),sequenceIds:new Set(saved.records.map((row:any)=>row.sequence)),
     riderTickKeys:new Set(saved.riderTickKeys),activeEffortByRider:{}}
   for(const command of saved.pending.slice().sort((a:any,b:any)=>a.sequence-b.sequence||a.commandId.localeCompare(b.commandId))){
    const reason=validateTacticalSubmission(e,authority!,command,checkpoint.completedTicks,runtime.groups,pendingRuntime)
    bk2Fail(reason===null,`pending tactical checkpoint command fails independent admission (${reason})`)
    pendingRuntime.submissions.push(command);pendingRuntime.pending.push(command);pendingRuntime.sequenceIds.add(command.sequence)
   }
  }else if(e.tacticalAuthority){
   bk2Fail(runtime.ticks.every((tick:any)=>!tick.tacticalCommandIds?.length),
    'legacy-format checkpoint cannot omit accepted tactical history')
 }
 return structuredClone({groups:runtime.groups,crosswindCooldown:runtime.crosswindCooldown,finishedAt:runtime.finishedAt,
  terminalEnergy:runtime.terminalEnergy,usedIds:runtime.usedIds,ticks:runtime.ticks,second:checkpoint.nextTickSecond,guard:runtime.guard,
  incident,...(tacticalRuntime?{tacticalRuntime}:{}),...(checkpointLifecycle?{lifecycleRuntime:checkpointLifecycle}:{}),
  ...(startedRiderIds?{startedRiderIds}:{})})
}
export function restoreCombinedFullScalePhysicsSession(evidence:CombinedFullScaleEvidence,checkpoint:CombinedFullScaleCheckpoint):CombinedFullScalePhysicsSession{
 const frozen=structuredClone(evidence),resume=validateCombinedFullScaleCheckpoint(frozen,checkpoint)
 return createCombinedFullScalePhysicsSessionInternal(frozen,resume)
}
/** Rebuilds the ordinary, fully validated BK6 checkpoint from its compact local
 * state envelope and contiguous, separately hash-checked finalized tick rows. */
export function expandCombinedFullScaleArchivedCheckpoint(archive:CombinedFullScaleArchivedCheckpoint,
 ticks:readonly unknown[]):CombinedFullScaleCheckpoint{
 function failArchive(condition:unknown,message:string):asserts condition{if(!condition)throw new Error(`BK6 tick archive ${message}`)}
 failArchive(archive!==null&&typeof archive==='object','is missing or malformed')
 const {storageSha256,...archiveBody}=archive as any
 failArchive(archive?.storageVersion==='043BL6_tick_archive_checkpoint_v1'&&Number.isSafeInteger(archive.tickCount)&&archive.tickCount>=0&&
  Array.isArray(ticks)&&ticks.length===archive.tickCount,'is missing, malformed or unsupported')
 failArchive(storageSha256===deterministicHashValue(archiveBody),'storage digest mismatch')
 const compact=archive.checkpoint as any
 failArchive(compact&&compact.completedTicks===archive.tickCount&&compact.runtime?.ticks?.length===0&&
  Number.isFinite(compact.nextTickSecond),'state counters do not match the journal')
 const body={...compact,runtime:{...compact.runtime,ticks:structuredClone(ticks)}}
 const checkpoint={...body,checkpointSha256:deterministicHashValue(body)} as CombinedFullScaleCheckpoint
 failArchive(checkpoint.runtime.ticks.length===checkpoint.completedTicks,'expanded tick count is inconsistent')
 return structuredClone(checkpoint)
}
/** Full-scale compatibility entry point drains the incremental session through
 * the same tick path used by offline resume and tactical-command packages. */
export function runCombinedFullScalePhysicalStage(e:CombinedFullScaleEvidence,commands:readonly BK6TacticalCommandSubmission[]=[]):CombinedFullScaleReceipt{
 const session=createCombinedFullScalePhysicsSession(e)
 bk2Fail(Array.isArray(commands)&&commands.length<=4096,'tactical request list is missing or oversized')
 const ordered=commands.slice().sort((a,b)=>a.applicationTick-b.applicationTick||a.sequence-b.sequence||a.commandId.localeCompare(b.commandId))
 bk2Fail(eq(commands,ordered),'tactical request list must use deterministic application-tick/sequence order')
 while(!session.isComplete()){
  const revision=session.getCurrentState().completedTicks
  for(const command of commands.filter(row=>row.applicationTick===revision)){
   const result=session.submitTacticalCommand(command)
   bk2Fail(result.accepted,`tactical replay submission rejected: ${result.reason}`)
  }
  session.advanceTicks(1)
 }
 bk2Fail(session.getTacticalCommandHistory().length===commands.length,'tactical replay left commands unapplied')
 return session.finalize()
}
function replayCombinedFullScaleSession(e:CombinedFullScaleEvidence,commands:readonly BK6TacticalCommandSubmission[] = [],withdrawals:readonly any[]=[]){
 const session=createCombinedFullScalePhysicsSession(e),orderedWithdrawals=withdrawals.slice().sort((a,b)=>a.tickIndex-b.tickIndex||a.riderId.localeCompare(b.riderId))
 while(!session.isComplete()){
  const revision=session.getCurrentState().completedTicks,boundary=revision+1
  for(const command of commands.filter(row=>row.applicationTick===revision)){
   const result=session.submitTacticalCommand(command);bk2Fail(result.accepted,`tactical replay submission rejected: ${result.reason}`)
  }
  for(const event of orderedWithdrawals.filter(row=>row.tickIndex===boundary)){
   const result=session.submitRiderWithdrawal({eventId:event.eventId,riderId:event.riderId,reason:event.reason})
   bk2Fail(result.accepted,`withdrawal replay submission rejected: ${result.reason}`)
  }
  session.advanceTicks(1)
 }
 bk2Fail(session.getTacticalCommandHistory().length===commands.length,'tactical replay left commands unapplied')
 return session.finalize()
}
export type BK6ContactComponentOpeningGroup=Readonly<{groupId:string;riderIds:readonly string[];positionKm:number;targetGroupId:string|null}>
type BK6ControlledContactRaceReceipt=Readonly<{receiptVersion:'043BK6_controlled_contact_race_acceptance_v1';physicalMode:'bk3';
 evidenceSha256:string;contactMode:BK6AcceptanceContactMode;openingGroups:readonly BK6ContactComponentOpeningGroup[];
 race:CombinedCrosswindEchelonReceipt;hash:string}>
function controlledContactEnvelopeValue(value:Omit<BK6ControlledContactRaceReceipt,'hash'>){return {...value}}
/** @internal Test-only entry into the canonical BK6 race core with an explicitly validated BK3 opening topology. */
export function runBK6CanonicalContactRaceForAcceptance(e:CombinedFullScaleEvidence,openingGroups:readonly BK6ContactComponentOpeningGroup[],
 contactMode:BK6AcceptanceContactMode):BK6ControlledContactRaceReceipt{
 const validated=validateFullScale(e)
 bk2Fail(e.physicalMode==='bk3'&&!!validated.context,'controlled contact race accepts BK3 only; BK4 incident chains remain closed')
 const {initial}=validateBK2(bk3AsBK2(validated.base),BK6_TOPOLOGY),ids=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort()
 const checked=validateBK6AcceptanceGroups(openingGroups,contactMode,ids,initial.riders,e.stage.distanceKm),config:BK6AcceptanceRun={contactMode,
  openingGroups:checked.map(group=>({groupId:group.groupId,riderIds:group.riderIds.slice(),positionKm:group.position,targetGroupId:group.targetGroupId}))}
 const race=runCombinedCrosswindEchelonCore(validated.base,BK6_TOPOLOGY,config,false,undefined,validated.context),value={receiptVersion:'043BK6_controlled_contact_race_acceptance_v1' as const,
  physicalMode:'bk3' as const,evidenceSha256:deterministicHashValue(e),contactMode,openingGroups:config.openingGroups,race}
 return {...value,hash:deterministicHashValue(controlledContactEnvelopeValue(value))}
}
/** @internal Independent BK2/BK3 audit plus mandatory canonical replay for the test-only controlled opening-state race. */
export function auditBK6CanonicalContactRaceForAcceptance(e:CombinedFullScaleEvidence,openingGroups:readonly BK6ContactComponentOpeningGroup[],
 observed:BK6ControlledContactRaceReceipt):true{
 const validated=validateFullScale(e)
 bk2Fail(e.physicalMode==='bk3'&&!!validated.context,'controlled contact race audit accepts BK3 only')
 const {initial}=validateBK2(bk3AsBK2(validated.base),BK6_TOPOLOGY),ids=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort()
 const checked=validateBK6AcceptanceGroups(openingGroups,observed?.contactMode,ids,initial.riders,e.stage.distanceKm),config:BK6AcceptanceRun={
  contactMode:observed.contactMode,openingGroups:checked.map(group=>({groupId:group.groupId,riderIds:group.riderIds.slice(),positionKm:group.position,targetGroupId:group.targetGroupId}))}
 bk2Fail(observed&&Object.keys(observed).sort().join(',')==='contactMode,evidenceSha256,openingGroups,physicalMode,race,receiptVersion,hash'.split(',').sort().join(',')&&
  observed.receiptVersion==='043BK6_controlled_contact_race_acceptance_v1'&&observed.physicalMode==='bk3'&&
  observed.evidenceSha256===deterministicHashValue(e)&&eq(observed.openingGroups,config.openingGroups)&&
  observed.contactMode===config.contactMode&&observed.hash===deterministicHashValue(controlledContactEnvelopeValue({receiptVersion:observed.receiptVersion,
   physicalMode:observed.physicalMode,evidenceSha256:observed.evidenceSha256,contactMode:observed.contactMode,openingGroups:observed.openingGroups,race:observed.race})),
  'controlled contact envelope is not bound to the exact validated start, mode and race receipt')
 const raceValue=observed.race,base=validated.base
 bk2Fail(raceValue&&raceValue.evidenceSha256===deterministicHashValue(base)&&eq(raceValue.evidence,base),
  'controlled BK3 receipt is not bound to complete canonical stage evidence')
 auditCombinedCrosswindEchelonReceiptInternal(base,raceValue,BK6_TOPOLOGY,false,true,config,false,undefined,undefined,undefined,validated.context)
 const firstTick=raceValue.ticks[0],expectedContactCount=observed.contactMode==='saturated'?4:2
 bk2Fail(firstTick?.contacts?.length===expectedContactCount&&raceValue.ticks.length>1&&raceValue.classification.length===ids.length&&
  raceValue.classification.every((row:any)=>Number.isFinite(row.finishTimeSeconds)&&Number.isFinite(row.energy)),
  'controlled full-runner contact race did not preserve the expected first-tick contacts and subsequent complete classification')
 return true
}
export type BK6ContactComponentResult=Readonly<{contacts:readonly any[];memberships:readonly {groupId:string;riderIds:readonly string[];finishPositionKm:number;remainingSlices:readonly BK2Slice[]}[];
 chronologicalGroups:readonly any[];groupLifecycle:readonly any[];energyByRider:Readonly<Record<string,number>>;
 uncappedEnergyCostByRider:Readonly<Record<string,number>>;movementSecondsByRider:Readonly<Record<string,number>>}>
/** @internal Controlled three-group chronology fixture. Reuses the same scheduler as the race runner; chained outputs are component evidence only. */
export function runBK6SequentialContactComponentForAcceptance(e:CombinedFullScaleEvidence,openingGroups:readonly BK6ContactComponentOpeningGroup[],tickSecond=0,tickSeconds=30):BK6ContactComponentResult{
 const validated=validateFullScale(e),base=validated.base,{context}=validated
 bk2Fail(e.physicalMode==='bk3'&&openingGroups.length===3&&Number.isFinite(tickSecond)&&tickSecond>=0&&
  Number.isFinite(tickSeconds)&&tickSeconds>0,'sequential component requires three groups and a bounded positive tick')
 const {initial,weather,caps}=validateBK2(bk3AsBK2(base),BK6_TOPOLOGY),ids=e.stage.riders.map(r=>r.riderId).sort()
  bk2Fail(openingGroups.every(g=>typeof g.groupId==='string'&&g.groupId.length>0&&Number.isFinite(g.positionKm)&&g.positionKm>=0&&
   g.positionKm<e.stage.distanceKm&&Array.isArray(g.riderIds)&&g.riderIds.length>0&&g.riderIds.every((id:string)=>initial.riders[id]))&&
  new Set(openingGroups.map(g=>g.groupId)).size===3&&new Set(openingGroups.flatMap(g=>g.riderIds)).size===ids.length&&
  eq(openingGroups.flatMap(g=>g.riderIds).sort(),ids),'sequential opening groups must conserve the exact stage roster and use unique valid state')
 const groups:BK2Group[]=openingGroups.map(g=>({groupId:g.groupId,riderIds:[...g.riderIds].sort(),position:g.positionKm,
  energy:Object.fromEntries(g.riderIds.map(id=>[id,initial.riders[id].energy])),exposure:Object.fromEntries(g.riderIds.map(id=>[id,0])),
  crosswindExposure:Object.fromEntries(g.riderIds.map(id=>[id,0])),targetGroupId:g.targetGroupId,finished:false}))
 const byId=new Map(groups.map(g=>[g.groupId,g]))
 bk2Fail(groups.every(g=>g.targetGroupId===null||byId.has(g.targetGroupId)&&g.targetGroupId!==g.groupId&&byId.get(g.targetGroupId)!.position>g.position),
  'sequential pursuit targets must be directed and ahead')
 for(const group of groups){const seen=new Set<string>();let cursor:BK2Group|undefined=group
  while(cursor?.targetGroupId){bk2Fail(!seen.has(cursor.groupId),'sequential fixture pursuit target cycle');seen.add(cursor.groupId);cursor=byId.get(cursor.targetGroupId)}
 }
 bk2Fail(groups.filter(g=>g.targetGroupId!==null).length>=2,'sequential fixture must include a chained pursuit target')
 for(const group of groups)group.pursuitEligibility=pursuitEligibilityAt(base,weather,groups,group,tickSecond,context)
 const combined=combineTimelines(base,weather,context?.echelonPolicy.rotationDurationSeconds,2048),boundaries=allSpatialBoundaries(base,context?.roadWidths)
 const paths=groups.map(group=>({group,...bk2Movement(base,caps,group,weather,combined,tickSecond,tickSeconds,boundaries,context,undefined,true)}))
 const originalEnergy=Object.fromEntries(groups.flatMap(g=>g.riderIds.map(id=>[id,g.energy[id]]))) as Record<string,number>
  const componentTerminalEnergy:Record<string,number>={},componentFinishedAt:Record<string,number>={}
  const schedule=scheduleChronologicalContactPairs(paths,{base,caps,weather,combined,tickSecond,tickSeconds,boundaries,context,compactWorkloadRefs:true,
   usedIds:new Set(groups.map(g=>g.groupId)),terminalEnergy:componentTerminalEnergy,finishedAt:componentFinishedAt,tickIncidentEvents:[],maximumContacts:BK6_TOPOLOGY.maximumContactsPerTick,allowSequential:true,allowEqualOpening:true})
 bk2Fail(schedule.processed.length>=2&&schedule.chained,'controlled scheduler must recompute a merged trajectory for a subsequent contact')
   const committedState=finalizeChronologicalContactState(schedule,{tickSecond,terminalEnergy:componentTerminalEnergy,finishedAt:componentFinishedAt,context})
  const chronological=constructChronologicalContactReceiptRows(schedule,tickSecond,context)
 const costs:Record<string,number>={},durations:Record<string,number>={}
 const addWork=(rows:readonly any[])=>{for(const row of rows){costs[row.riderId]=(costs[row.riderId]??0)+row.uncappedCost
  const seconds=row.workloadSlices?.length?row.workloadSlices.reduce((sum:number,slice:any)=>{
   const span=slice.sliceRef?slice.sliceRef.toSecond-slice.sliceRef.fromSecond:slice.seconds
   bk2Fail(Number.isFinite(span)&&span>0,'chronological component workload interval is malformed');return sum+span
  },0):row.seconds
  bk2Fail(Number.isFinite(seconds)&&seconds>0,'chronological component workload interval is malformed')
  durations[row.riderId]=(durations[row.riderId]??0)+seconds}}
 for(const contact of schedule.processed){
  addWork(contact.fWork.rows);addWork(contact.tWork.rows)
 }
 for(const path of schedule.finalPaths)addWork(path.work.rows)
 const energy=Object.fromEntries(ids.map(id=>[id,Math.max(0,originalEnergy[id]-(costs[id]??0))])) as Record<string,number>
 const memberships=schedule.finalPaths.map(path=>({groupId:path.group.groupId,riderIds:path.group.riderIds.slice().sort(),
  finishPositionKm:path.movement.nextDistanceKm,remainingSlices:path.movement.slices}))
  bk2Fail(eq(committedState.groups.map(group=>group.groupId).sort(),memberships.map(group=>group.groupId).sort()),
   'sequential component commit retained a consumed intermediate merge group')
 const movementSecondsByRider=Object.fromEntries(ids.map(id=>[id,durations[id]??0]))
 const contacts=schedule.processed.map(result=>result.contactEvent)
  return {contacts,memberships,chronologicalGroups:chronological.contactRows,groupLifecycle:chronological.groupLifecycle,
   energyByRider:energy,uncappedEnergyCostByRider:costs,movementSecondsByRider}
}
/** @internal Independent event-by-event auditor. It does not call the chronological scheduler or pair processor. */
export function auditBK6SequentialContactComponentForAcceptance(e:CombinedFullScaleEvidence,openingGroups:readonly BK6ContactComponentOpeningGroup[],
 observed:BK6ContactComponentResult,tickSecond=0,tickSeconds=30):true{
 const validated=validateFullScale(e),base=validated.base,{context}=validated
 bk2Fail(e.physicalMode==='bk3'&&Array.isArray(openingGroups)&&openingGroups.length===3&&Number.isFinite(tickSecond)&&tickSecond>=0&&
  Number.isFinite(tickSeconds)&&tickSeconds>0,'independent sequential audit requires a bounded three-group BK3 component')
 const {initial,weather,caps}=validateBK2(bk3AsBK2(base),BK6_TOPOLOGY),ids=e.stage.riders.map(r=>r.riderId).sort()
 bk2Fail(openingGroups.every(g=>typeof g.groupId==='string'&&g.groupId.length>0&&Number.isFinite(g.positionKm)&&g.positionKm>=0&&
   g.positionKm<e.stage.distanceKm&&Array.isArray(g.riderIds)&&g.riderIds.length>0&&g.riderIds.every((id:string)=>initial.riders[id]))&&
  new Set(openingGroups.map(g=>g.groupId)).size===3&&new Set(openingGroups.flatMap(g=>g.riderIds)).size===ids.length&&
  eq(openingGroups.flatMap(g=>g.riderIds).sort(),ids),'independent sequential audit opening roster is incomplete or duplicated')
  const originals:Record<string,number>=Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])),energyState:Record<string,number>={...originals},costs:Record<string,number>={},
   ranges:Record<string,Array<[number,number]>>=Object.fromEntries(ids.map(id=>[id,[]]))
 const groupById=new Map<string,BK2Group>()
 for(const opening of openingGroups){
  const group:BK2Group={groupId:opening.groupId,riderIds:[...opening.riderIds].sort(),position:opening.positionKm,
    energy:Object.fromEntries(opening.riderIds.map((id:string)=>[id,originals[id]])),exposure:Object.fromEntries(opening.riderIds.map((id:string)=>[id,0])),
    crosswindExposure:Object.fromEntries(opening.riderIds.map((id:string)=>[id,0])),targetGroupId:opening.targetGroupId,finished:false}
  groupById.set(group.groupId,group)
 }
 bk2Fail([...groupById.values()].every(group=>group.targetGroupId===null||groupById.has(group.targetGroupId)&&
  groupById.get(group.targetGroupId)!.position>group.position&&group.groupId!==group.targetGroupId),
  'independent sequential audit found a pursuit target that is missing, cyclic or not ahead')
 for(const group of groupById.values()){
  const seen=new Set<string>();let cursor:BK2Group|undefined=group
  while(cursor?.targetGroupId){bk2Fail(!seen.has(cursor.groupId),'independent sequential audit found a pursuit cycle');seen.add(cursor.groupId);cursor=groupById.get(cursor.targetGroupId)}
 }
  const bk2Chronology=auditBK2ChronologicalContactRows(groupById as unknown as ReadonlyMap<string,BK2AuditGroup>,observed.chronologicalGroups,observed.contacts,
   tickSecond,tickSecond+tickSeconds)
  bk2Fail(eq([...bk2Chronology.active].map(([groupId,state])=>({groupId,riderIds:state.riderIds.slice().sort(),position:state.position})).sort((a,b)=>a.groupId.localeCompare(b.groupId)),
   observed.memberships.map(group=>({groupId:group.groupId,riderIds:group.riderIds.slice().sort(),position:group.finishPositionKm})).sort((a,b)=>a.groupId.localeCompare(b.groupId))),
   'independent BK2 chronological topology does not match the controlled final membership and position')
  auditBK2ReceiptContactIntersections(observed.chronologicalGroups,observed.contacts,tickSecond,tickSecond+tickSeconds,e.stage.distanceKm)
  auditBK3ChronologicalExposureRows(groupById as unknown as ReadonlyMap<string,BK3ChronologyState>,observed.chronologicalGroups,
   observed.contacts,weather,context,tickSecond,tickSecond+tickSeconds,base.stage.distanceKm,BK6_TOPOLOGY.maximumGroups)
 const combined=combineTimelines(base,weather,context?.echelonPolicy.rotationDurationSeconds,2048),boundaries=allSpatialBoundaries(base,context?.roadWidths)
 type AuditPath={group:BK2Group;movement:any;start:number}
 let active:AuditPath[]=[...groupById.values()].map(group=>({group,movement:bk2Movement(base,caps,group,weather,combined,tickSecond,tickSeconds,boundaries,context,undefined,true).movement,start:0}))
  const aliases=new Map<string,string>(),usedIds=new Set(groupById.keys()),expectedContacts:any[]=[],expectedReceiptRows:any[]=[],
   expectedLifecycle=new Map<string,{groupId:string;createdAtSecond:number;consumedAtSecond:number|null;endedAtSecond:number|null;finished:boolean;final:boolean}>(),
   contactMergedIds=new Set<string>()
  for(const group of groupById.values())expectedLifecycle.set(group.groupId,{groupId:group.groupId,createdAtSecond:tickSecond,
   consumedAtSecond:null,endedAtSecond:null,finished:false,final:false})
 const resolve=(value:string|null)=>{let id=value;const seen=new Set<string>();while(id&&aliases.has(id)){bk2Fail(!seen.has(id),'independent sequential audit found a pursuit alias cycle');seen.add(id);id=aliases.get(id)??null}return id}
 const pathPosition=(path:AuditPath,offset:number)=>{
  const local=Math.max(0,offset-path.start);let elapsed=0
  for(const slice of path.movement.slices){if(local<=elapsed+slice.seconds+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,Math.min(slice.seconds,local-elapsed))/3600;elapsed+=slice.seconds}
  return path.movement.slices.at(-1)?.toKm??path.group.position
 }
 const clipPath=(path:AuditPath,from:number,to:number)=>{
  const begin=Math.max(0,from-path.start),end=Math.max(begin,to-path.start),out:BK2Slice[]=[];let elapsed=0
  for(const slice of path.movement.slices){const sliceStart=elapsed,sliceEnd=elapsed+slice.seconds;elapsed=sliceEnd
   const left=Math.max(begin,sliceStart),right=Math.min(end,sliceEnd);if(right-left<=1e-10)continue
   const skipped=left-sliceStart,seconds=right-left,fromKm=slice.fromKm+slice.speedKmh*skipped/3600
   const weatherWitness=slice.weather&&{...slice.weather,fromSecond:slice.weather.fromSecond+skipped,toSecond:slice.weather.fromSecond+skipped+seconds}
   out.push({...slice,fromKm,toKm:fromKm+slice.speedKmh*seconds/3600,seconds,...(weatherWitness?{weather:weatherWitness}:{})})
  }
  return out
 }
 const contactPosition=(slices:readonly BK2Slice[],seconds:number)=>{
  let left=seconds
  for(const slice of slices){if(left<=slice.seconds+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,Math.min(slice.seconds,left))/3600;left-=slice.seconds}
  return slices.at(-1)?.toKm??NaN
 }
 const eligibilityAt=(group:BK2Group,states:readonly AuditPath[],at:number):BK2PursuitEligibility=>{
  // at is a tick-relative offset. Weather and emitted eligibility witnesses
  // use absolute race time; trajectory lookup remains relative to this tick.
  const absoluteSecond=tickSecond+at,threshold=context?.crosswindPolicy.pursuitWindKmh??0,targetId=group.targetGroupId
  if(!targetId)return {evaluatedAtSecond:absoluteSecond,targetGroupId:null,localCrosswindKmh:null,thresholdKmh:threshold,eligible:false,reason:'no_target'}
  const target=states.find(path=>path.group.groupId===targetId)?.group
  const groupPath=states.find(path=>path.group.groupId===group.groupId),position=groupPath?pathPosition(groupPath,at):group.position
  const local=calculateDirectionalWindEffects(weatherAtCourseKm(sourceWeatherAt(weather,absoluteSecond).weather,position)).crosswindKmh
  if(!target)return {evaluatedAtSecond:absoluteSecond,targetGroupId:targetId,localCrosswindKmh:null,thresholdKmh:threshold,eligible:false,reason:'target_missing'}
  const targetPath=states.find(path=>path.group.groupId===targetId)!,targetPosition=pathPosition(targetPath,at)
  if(targetPosition<=position+1e-9)return {evaluatedAtSecond:absoluteSecond,targetGroupId:targetId,localCrosswindKmh:local,thresholdKmh:threshold,eligible:false,reason:'target_not_ahead'}
  if(target.targetGroupId!==null)return {evaluatedAtSecond:absoluteSecond,targetGroupId:targetId,localCrosswindKmh:local,thresholdKmh:threshold,eligible:false,reason:'target_not_front'}
  return {evaluatedAtSecond:absoluteSecond,targetGroupId:targetId,localCrosswindKmh:local,thresholdKmh:threshold,
   eligible:local<=threshold,reason:local<=threshold?'weakening_wind':'strong_crosswind'}
 }
 const independentCandidates=(at:number)=>{
  const found:any[]=[]
  for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
   const left=active[i],right=active[j];let follower:AuditPath|undefined,target:AuditPath|undefined
   if(resolve(left.group.targetGroupId)===right.group.groupId){follower=left;target=right}
   else if(resolve(right.group.targetGroupId)===left.group.groupId){follower=right;target=left}else continue
   const start=Math.max(follower.start,target.start),end=Math.min(follower.start+follower.movement.elapsedSeconds,target.start+target.movement.elapsedSeconds),horizon=end-start
   if(horizon<=1e-9||pathPosition(follower,start)>=pathPosition(target,start)-1e-9)continue
   const fSlices=clipPath(follower,start,end),tSlices=clipPath(target,start,end)
   const local=solveCombinedGroupContactSeconds(fSlices,tSlices,horizon)
   if(local===null||local<=1e-9)continue
   const absolute=start+local
   if(absolute>tickSeconds+1e-9||follower.movement.finished&&close(absolute,follower.start+follower.movement.elapsedSeconds)||
    target.movement.finished&&close(absolute,target.start+target.movement.elapsedSeconds))continue
   const km=contactPosition(fSlices,local)
   bk2Fail(close(km,contactPosition(tSlices,local)),'independent sequential trajectories do not share a physical contact point')
   found.push({follower,target,at:absolute,position:km})
  }
  return found.sort((a,b)=>a.at-b.at||a.follower.group.groupId.localeCompare(b.follower.group.groupId)||a.target.group.groupId.localeCompare(b.target.group.groupId))
 }
 for(const path of active)path.group.pursuitEligibility=eligibilityAt(path.group,active,0)
 while(true){
  const candidates=independentCandidates(tickSecond)
  if(!candidates.length)break
  const next=candidates[0]
  for(const contender of candidates.slice(1))if(close(contender.at,next.at))
   bk2Fail(![contender.follower.group.groupId,contender.target.group.groupId].some((id:string)=>
    id===next.follower.group.groupId||id===next.target.group.groupId),
    'independent sequential audit refuses ambiguous simultaneous connected contacts')
  const {follower,target,at,position}=next
  const followerEligibility=follower.group.pursuitEligibility??eligibilityAt(follower.group,active,at)
  const followerPrefix=clipPath(follower,follower.start,at),targetPrefix=clipPath(target,target.start,at)
  const mergedIds=[...follower.group.riderIds,...target.group.riderIds].sort()
  bk2Fail(new Set(mergedIds).size===mergedIds.length&&mergedIds.every(id=>ids.includes(id)),
   'independent sequential contact has duplicate or unknown membership')
  const mergedId=`merge:${tickSecond+at}:${[follower.group.groupId,target.group.groupId].sort().join(':')}`
  bk2Fail(!usedIds.has(mergedId),'independent sequential contact reuses a stale group identifier');usedIds.add(mergedId)
  let inherited=target.group.targetGroupId&&target.group.targetGroupId!==follower.group.groupId?target.group.targetGroupId:
   follower.group.targetGroupId&&follower.group.targetGroupId!==target.group.groupId?follower.group.targetGroupId:null
  inherited=resolve(inherited)
  const rest=active.filter(path=>path!==follower&&path!==target)
  if(inherited){const inheritedPath=rest.find(path=>path.group.groupId===inherited)
   if(!inheritedPath||pathPosition(inheritedPath,at)<=position+1e-9)inherited=null
  }
  const event={atSecond:tickSecond+at,atKm:position,followerGroupId:follower.group.groupId,targetGroupId:target.group.groupId,
   mergedGroupId:mergedId,riderIds:mergedIds,pursuitEligibility:followerEligibility,
   contactKind:followerEligibility.eligible?'eligible_pursuit_rejoin':'incidental_physical_contact'}
  expectedContacts.push(event)
   for(const path of [follower,target]){
    const life=expectedLifecycle.get(path.group.groupId)
    bk2Fail(!!life&&life.consumedAtSecond===null,'independent receipt lifecycle found a duplicate or unknown consumed group')
    life!.consumedAtSecond=event.atSecond;life!.endedAtSecond=event.atSecond
   }
   expectedLifecycle.set(mergedId,{groupId:mergedId,createdAtSecond:event.atSecond,consumedAtSecond:null,endedAtSecond:null,finished:false,final:false})
   contactMergedIds.add(mergedId)
  const mergedExposure:Record<string,number>={...follower.group.exposure,...target.group.exposure},
   mergedCross:Record<string,number>={...follower.group.crosswindExposure,...target.group.crosswindExposure}
  const addPrefixWork=(path:AuditPath,slices:readonly BK2Slice[])=>{
    const workloadRows:any[]=[]
    for(const id of path.group.riderIds){
     const openingEnergy=path.group.energy[id],workloadSlices:any[]=[];let intervalCost=0
    for(const slice of slices){
      const rider=bk2Rider(base,caps,id),canonical=calculateRiderEnergyCost({currentEnergy:Math.max(0,openingEnergy-intervalCost),
      baseSpeedKmh:slice.terrainReferenceSpeedKmh,gradientPercent:slice.roadConstraint.gradientPercent,
      stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,recovery:rider.attributes.recovery,
      speedKmh:slice.speedKmh,tickSeconds:1})
     const gross=canonical.grossEnergyCost*slice.seconds,shelter=slice.echelonShelterMultiplierByRider?.[id]??1
     const amount=gross*canonical.efficiencyMultiplier*slice.energyMultiplier*slice.surfaceEnergyMultiplierByRider[id]*base.supply[id]*shelter
      bk2Fail(Number.isFinite(amount)&&amount>=0,'independent contact workload calculation is invalid');intervalCost+=amount
      workloadSlices.push({sliceRef:{raceSecond:slice.raceSecond,groupId:slice.groupId,riderId:id,sliceIndex:workloadSlices.length,
       fromSecond:slice.weather!.fromSecond,toSecond:slice.weather!.toSecond},grossCost:gross,
       efficiencyMultiplier:canonical.efficiencyMultiplier,uncappedCost:amount})
     mergedExposure[id]=slice.materialSurface==='asphalt'?0:(mergedExposure[id]??0)+slice.seconds
     if(context)mergedCross[id]=crosswindExposureStep(context,slice,id,mergedCross[id]??0)
    }
     costs[id]=(costs[id]??0)+intervalCost;ranges[id].push([path.start,at])
     const energy=Math.max(0,openingEnergy-intervalCost)
     energyState[id]=energy
     workloadRows.push({riderId:id,openingEnergy,energy,energyCost:openingEnergy-energy,uncappedCost:intervalCost,
      supplyMultiplier:base.supply[id],workloadSlices})
   }
    return workloadRows
  }
   const followerWorkRows=addPrefixWork(follower,followerPrefix),targetWorkRows=addPrefixWork(target,targetPrefix)
   const crosswindAfter=(path:AuditPath,slices:readonly BK2Slice[])=>{
    const after={...(path.group.crosswindExposure??{})}
    if(context)for(const slice of slices)for(const id of path.group.riderIds)
     after[id]=crosswindExposureStep(context,slice,id,after[id]??0)
    return after
   }
   const receiptRow=(path:AuditPath,slices:readonly BK2Slice[],riders:readonly any[],crossAfter:Readonly<Record<string,number>>)=>({
    groupId:path.group.groupId,riderIds:path.group.riderIds,pursuitTargetGroupId:path.group.targetGroupId,
    fromSecond:tickSecond+path.start,toSecond:event.atSecond,fromKm:slices[0]?.fromKm??path.group.position,
    toKm:slices.at(-1)?.toKm??path.group.position,slices,riders,finished:false,
    pursuitEligibility:path.group.pursuitEligibility??null,crosswindCooldownUntilSecond:0,crosswindExposureAfterByRider:{...crossAfter}})
   expectedReceiptRows.push(receiptRow(follower,followerPrefix,followerWorkRows,crosswindAfter(follower,followerPrefix)),
    receiptRow(target,targetPrefix,targetWorkRows,crosswindAfter(target,targetPrefix)))
   const energy=Object.fromEntries(mergedIds.map(id=>[id,energyState[id]]))
  const merge:BK2Group={groupId:mergedId,riderIds:mergedIds,position,energy,exposure:mergedExposure,crosswindExposure:mergedCross,
   targetGroupId:inherited,finished:false}
  const projected=[...rest, {group:merge,movement:{slices:[],elapsedSeconds:0,finished:false,nextDistanceKm:position},start:at} as AuditPath]
  if(context)merge.pursuitEligibility=eligibilityAt(merge,projected,at)
  const remaining=Math.max(0,tickSeconds-at),movement=remaining>1e-9?
   bk2Movement(base,caps,merge,weather,combined,tickSecond+at,remaining,boundaries,context,undefined,true).movement:
   {slices:[],elapsedSeconds:0,finished:false,nextDistanceKm:position,averageSpeedKmh:0}
  // Preserve the runner's alias lifecycle independently: subsequent pursuit
  // edges may still name either consumed opening group, but resolve to this
  // newly created group after the contact.
  aliases.set(follower.group.groupId,mergedId);aliases.set(target.group.groupId,mergedId)
  active=[...rest,{group:merge,movement,start:at}]
 }
 const memberships:any[]=[]
 for(const path of active){
  memberships.push({groupId:path.group.groupId,riderIds:path.group.riderIds.slice().sort(),finishPositionKm:path.movement.nextDistanceKm,
   remainingSlices:path.movement.slices})
   const end=path.start+path.movement.elapsedSeconds,suffixSlices=clipPath(path,path.start,end),suffixRows:any[]=[]
   for(const id of path.group.riderIds){
    const openingEnergy=path.group.energy[id],workloadSlices:any[]=[];let intervalCost=0
    for(const slice of suffixSlices){
     const rider=bk2Rider(base,caps,id),canonical=calculateRiderEnergyCost({currentEnergy:Math.max(0,openingEnergy-intervalCost),
     baseSpeedKmh:slice.terrainReferenceSpeedKmh,gradientPercent:slice.roadConstraint.gradientPercent,
     stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,recovery:rider.attributes.recovery,
     speedKmh:slice.speedKmh,tickSeconds:1})
    const gross=canonical.grossEnergyCost*slice.seconds,shelter=slice.echelonShelterMultiplierByRider?.[id]??1
     const amount=gross*canonical.efficiencyMultiplier*slice.energyMultiplier*slice.surfaceEnergyMultiplierByRider[id]*base.supply[id]*shelter
     intervalCost+=amount
     workloadSlices.push({sliceRef:{raceSecond:slice.raceSecond,groupId:slice.groupId,riderId:id,sliceIndex:workloadSlices.length,
      fromSecond:slice.weather!.fromSecond,toSecond:slice.weather!.toSecond},grossCost:gross,
      efficiencyMultiplier:canonical.efficiencyMultiplier,uncappedCost:amount})
   }
    costs[id]=(costs[id]??0)+intervalCost;ranges[id].push([path.start,end])
    const energy=Math.max(0,openingEnergy-intervalCost)
    energyState[id]=energy
    suffixRows.push({riderId:id,openingEnergy,energy,energyCost:openingEnergy-energy,uncappedCost:intervalCost,
     supplyMultiplier:base.supply[id],workloadSlices})
  }
   const life=expectedLifecycle.get(path.group.groupId)
   bk2Fail(!!life&&life.consumedAtSecond===null,'independent receipt final topology contains an already-consumed group')
   life!.final=true;life!.finished=!!path.movement.finished;life!.endedAtSecond=tickSecond+end
   if(contactMergedIds.has(path.group.groupId)&&path.movement.elapsedSeconds>1e-9){
    const crossAfter={...(path.group.crosswindExposure??{})}
    if(context)for(const slice of suffixSlices)for(const id of path.group.riderIds)
     crossAfter[id]=crosswindExposureStep(context,slice,id,crossAfter[id]??0)
    expectedReceiptRows.push({groupId:path.group.groupId,riderIds:path.group.riderIds,pursuitTargetGroupId:path.group.targetGroupId,
     fromSecond:tickSecond+path.start,toSecond:tickSecond+end,fromKm:path.group.position,toKm:path.movement.nextDistanceKm,
     slices:suffixSlices,riders:suffixRows,finished:path.movement.finished,pursuitEligibility:null,crosswindCooldownUntilSecond:0,
     crosswindExposureAfterByRider:crossAfter})
   }
 }
 const durations:Record<string,number>={},expectedDurations:Record<string,number>={}
 for(const id of ids){const ordered=ranges[id].slice().sort((a,b)=>a[0]-b[0]);
  bk2Fail(ordered.length>0&&close(ordered[0][0],0),'independent sequential audit found a missing opening interval')
  for(let i=1;i<ordered.length;i++)bk2Fail(close(ordered[i-1][1],ordered[i][0]),
   'independent sequential audit found overlapping, duplicated or missing rider movement intervals')
  durations[id]=ordered.reduce((sum,range)=>sum+range[1]-range[0],0)
  const finalPath=active.find(path=>path.group.riderIds.includes(id))
  bk2Fail(!!finalPath,'independent sequential audit lost a rider from the final active/finished topology')
  expectedDurations[id]=Math.min(tickSeconds,finalPath!.start+finalPath!.movement.elapsedSeconds)
 }
  const expectedEnergy=Object.fromEntries(ids.map(id=>[id,Math.max(0,originals[id]-(costs[id]??0))]))
  const lastWorkByRider=new Map<string,any>()
  for(const row of expectedReceiptRows)for(const work of row.riders)lastWorkByRider.set(work.riderId,work)
  const receiptCosts=new Map<string,number>()
  for(const row of expectedReceiptRows)for(const work of row.riders)
   receiptCosts.set(work.riderId,(receiptCosts.get(work.riderId)??0)+work.uncappedCost)
  for(const [id,row] of lastWorkByRider){row.tickOpeningEnergy=originals[id];row.tickUncappedCost=receiptCosts.get(id);row.tickTerminalEnergy=row.energy}
  const expectedLifecycleRows=[...expectedLifecycle.values()].sort((a,b)=>a.createdAtSecond-b.createdAtSecond||a.groupId.localeCompare(b.groupId))
  const finalIds=[...active].map(path=>path.group.groupId).sort()
  const receiptRowMismatch=(observed.chronologicalGroups??[]).findIndex((row:any,index:number)=>!eq(row,expectedReceiptRows[index]))
  bk2Fail(eq(observed.chronologicalGroups,expectedReceiptRows),
   `independent chronological receipt rows have provisional suffixes, missing movement, stale creation times or forged workload (actual=${observed.chronologicalGroups?.length}; expected=${expectedReceiptRows.length}; firstMismatch=${receiptRowMismatch})`)
  bk2Fail(eq(observed.groupLifecycle,expectedLifecycleRows)&&eq(observed.memberships.map(group=>group.groupId).sort(),finalIds)&&
   expectedLifecycleRows.every(group=>group.final==finalIds.includes(group.groupId)&&
    (group.consumedAtSecond===null?group.final:!group.final)),
   'independent chronological receipt lifecycle does not match final active group topology')
 const durationMatches=eq(Object.keys(observed.movementSecondsByRider??{}).sort(),ids)&&
  ids.every(id=>close(observed.movementSecondsByRider[id],durations[id])&&close(durations[id],expectedDurations[id]))
 bk2Fail(observed&&eq(observed.contacts,expectedContacts),'independent sequential contact chronology, order, membership, position, alias or eligibility mismatch')
 bk2Fail(eq(observed.memberships,memberships),'independent sequential merged membership or recomputed trajectory mismatch')
 bk2Fail(eq(observed.uncappedEnergyCostByRider,costs)&&eq(observed.energyByRider,expectedEnergy)&&durationMatches,
    `independent sequential workload, once-only reserve or movement-duration mismatch (costs=${eq(observed.uncappedEnergyCostByRider,costs)}; energy=${eq(observed.energyByRider,expectedEnergy)}; duration=${durationMatches})`)
 return true
}
/** @internal Controlled-opening-state acceptance component. Uses the production movement, workload and piecewise contact primitives; it does not mint a race receipt or bypass a receipt audit. */
export function runBK6DisjointContactComponentForAcceptance(e:CombinedFullScaleEvidence,openingGroups:readonly BK6ContactComponentOpeningGroup[],tickSecond=0,tickSeconds=30):BK6ContactComponentResult{
 const validated=validateFullScale(e),base=validated.base,{context}=validated
 bk2Fail(e.physicalMode==='bk3'&&openingGroups.length===4&&Number.isFinite(tickSecond)&&tickSecond>=0&&
  Number.isFinite(tickSeconds)&&tickSeconds>0,'controlled component requires four groups and a bounded positive tick')
 const {initial,weather,caps}=validateBK2(bk3AsBK2(validated.base),BK6_TOPOLOGY),ids=e.stage.riders.map(r=>r.riderId).sort()
 bk2Fail(openingGroups.every(g=>typeof g.groupId==='string'&&g.groupId.length>0&&Number.isFinite(g.positionKm)&&g.positionKm>=0&&
  g.positionKm<e.stage.distanceKm&&Array.isArray(g.riderIds)&&g.riderIds.length>0&&g.riderIds.every((id:string)=>initial.riders[id]))&&
  new Set(openingGroups.map(g=>g.groupId)).size===4&&new Set(openingGroups.flatMap(g=>g.riderIds)).size===ids.length&&
  eq(openingGroups.flatMap(g=>g.riderIds).sort(),ids),'controlled opening groups must conserve the exact stage roster and use unique valid state')
 const groups:BK2Group[]=openingGroups.map(g=>({groupId:g.groupId,riderIds:[...g.riderIds].sort(),position:g.positionKm,
  energy:Object.fromEntries(g.riderIds.map(id=>[id,initial.riders[id].energy])),exposure:Object.fromEntries(g.riderIds.map(id=>[id,0])),
  crosswindExposure:Object.fromEntries(g.riderIds.map(id=>[id,0])),targetGroupId:g.targetGroupId,finished:false}))
  bk2Fail(groups.every(g=>g.targetGroupId===null||groups.some(t=>t.groupId===g.targetGroupId&&t.groupId!==g.groupId&&t.position>=g.position))&&
  groups.every(g=>g.targetGroupId===null||groups.find(t=>t.groupId===g.targetGroupId)?.targetGroupId===null),
  'controlled pursuit targets must be directed, ahead and frontmost')
 for(const group of groups)group.pursuitEligibility=pursuitEligibilityAt(base,weather,groups,group,tickSecond,context)
 const combined=combineTimelines(base,weather,context?.echelonPolicy.rotationDurationSeconds,2048),boundaries=allSpatialBoundaries(base,context?.roadWidths)
 const paths=groups.map(group=>({group,...bk2Movement(base,caps,group,weather,combined,tickSecond,tickSeconds,boundaries,context,undefined,true)}))
 const candidates=detectDisjointContactCandidates(paths,tickSecond,tickSeconds,new Map(),true)
 bk2Fail(candidates.length===2&&new Set(candidates.flatMap(c=>[c.follower.group.groupId,c.target.group.groupId])).size===4,
  'controlled fixture must produce exactly two disjoint physical contacts in the tick')
 const energyByRider:Record<string,number>={},uncappedEnergyCostByRider:Record<string,number>={},movementSecondsByRider:Record<string,number>={},memberships:any[]=[],contacts:any[]=[]
  const usedIds=new Set<string>(),terminalEnergy:Record<string,number>={},finishedAt:Record<string,number>={},tickIncidentEvents:any[]=[],processedContacts:any[]=[]
 for(const candidate of candidates){
  const processed=executeDisjointContactPair(candidate,{base,caps,weather,combined,tickSecond,tickSeconds,boundaries,context,
    compactWorkloadRefs:true,usedIds,terminalEnergy,finishedAt,tickIncidentEvents,deferSuffixFinalization:true})
   processedContacts.push(processed)
  const {follower,target,at,position,merged,mergedMove,fPrefix,tPrefix,totalUncapped,contactEvent}=processed
  const riderIds=merged.riderIds,tail=mergedMove
  contacts.push(contactEvent)
  for(const id of riderIds){
   const prefixPath=follower.group.riderIds.includes(id)?fPrefix:tPrefix
   uncappedEnergyCostByRider[id]=totalUncapped[id];energyByRider[id]=terminalEnergy[id]
   movementSecondsByRider[id]=prefixPath.reduce((sum:number,s:BK2Slice)=>sum+s.seconds,0)+(tail?.movement.slices.reduce((sum:number,s:BK2Slice)=>sum+s.seconds,0)??0)
  }
  memberships.push({groupId:merged.groupId,riderIds,finishPositionKm:tail?.movement.nextDistanceKm??position,
   remainingSlices:tail?.movement.slices??[]})
 }
  const componentSchedule:any={processed:processedContacts,finalPaths:processedContacts.map(processed=>({group:processed.merged,
   movement:processed.mergedMove?.movement??{slices:[],elapsedSeconds:0,finished:false,nextDistanceKm:processed.position,averageSpeedKmh:0},
   work:processed.mergedMove?.work??{rows:[],after:{...processed.joinedEnergy}},opening:{...processed.joinedEnergy},startOffset:processed.at})),
   aliases:new Map(),chained:false}
  const committedState=finalizeChronologicalContactState(componentSchedule,{tickSecond,terminalEnergy,finishedAt,context})
  const chronological=constructChronologicalContactReceiptRows(componentSchedule,tickSecond,context)
  bk2Fail(eq(committedState.groups.map(group=>group.groupId).sort(),memberships.map(group=>group.groupId).sort()),
   'disjoint component commit differs from surviving scheduler paths')
  for(const id of ids)energyByRider[id]=terminalEnergy[id]
  return {contacts,memberships,chronologicalGroups:chronological.contactRows,groupLifecycle:chronological.groupLifecycle,
   energyByRider,uncappedEnergyCostByRider,movementSecondsByRider}
}
/** @internal Independently reconstructs physical contacts and rejects missing, duplicate or reordered event evidence. */
export function auditBK6DisjointContactComponentForAcceptance(e:CombinedFullScaleEvidence,openingGroups:readonly BK6ContactComponentOpeningGroup[],
 observed:BK6ContactComponentResult,tickSecond=0,tickSeconds=30):true{
 const validated=validateFullScale(e),base=validated.base,{context}=validated
 const {initial,weather,caps}=validateBK2(bk3AsBK2(base),BK6_TOPOLOGY),ids=e.stage.riders.map(r=>r.riderId).sort()
 bk2Fail(Array.isArray(openingGroups)&&openingGroups.length===4&&new Set(openingGroups.flatMap(g=>g.riderIds)).size===ids.length&&
  eq(openingGroups.flatMap(g=>g.riderIds).sort(),ids),'independent component audit opening roster is incomplete or duplicated')
  const states=openingGroups.map(g=>({group:{groupId:g.groupId,riderIds:[...g.riderIds].sort(),position:g.positionKm,
    energy:Object.fromEntries(g.riderIds.map((id:string)=>[id,initial.riders[id].energy])),exposure:Object.fromEntries(g.riderIds.map((id:string)=>[id,0])),
    crosswindExposure:Object.fromEntries(g.riderIds.map((id:string)=>[id,0])),targetGroupId:g.targetGroupId,finished:false} as BK2Group,
   movement:bk2Movement(base,caps,{groupId:g.groupId,riderIds:[...g.riderIds],position:g.positionKm,
     energy:Object.fromEntries(g.riderIds.map((id:string)=>[id,initial.riders[id].energy])),exposure:Object.fromEntries(g.riderIds.map((id:string)=>[id,0])),
     crosswindExposure:Object.fromEntries(g.riderIds.map((id:string)=>[id,0])),targetGroupId:g.targetGroupId,finished:false},weather,
    combineTimelines(base,weather,context?.echelonPolicy.rotationDurationSeconds,2048),tickSecond,tickSeconds,
     allSpatialBoundaries(base,context?.roadWidths),context,undefined,true).movement}))
 for(const state of states)state.group.pursuitEligibility=pursuitEligibilityAt(base,weather,states.map(x=>x.group),state.group,tickSecond,context)
 const expectedContacts:any[]=[]
 for(let i=0;i<states.length;i++)for(let j=i+1;j<states.length;j++){
  const a=states[i],b=states[j],f=a.group.targetGroupId===b.group.groupId?a:b.group.targetGroupId===a.group.groupId?b:null
  if(!f)continue
  const t=f===a?b:a,offset=solveCombinedGroupContactSeconds(f.movement.slices,t.movement.slices,
   Math.min(f.movement.elapsedSeconds,t.movement.elapsedSeconds))
  if(offset===null||offset<=1e-9||f.movement.finished&&close(offset,f.movement.elapsedSeconds)||t.movement.finished&&close(offset,t.movement.elapsedSeconds))continue
  const km=bk2PositionAt(f.movement.slices,f.group.position,offset)
  bk2Fail(close(km,bk2PositionAt(t.movement.slices,t.group.position,offset)),'independent contact trajectories do not intersect')
  const riderIds=[...f.group.riderIds,...t.group.riderIds].sort()
  expectedContacts.push({atSecond:tickSecond+offset,atKm:km,followerGroupId:f.group.groupId,targetGroupId:t.group.groupId,
   mergedGroupId:`merge:${tickSecond+offset}:${[f.group.groupId,t.group.groupId].sort().join(':')}`,riderIds,
   pursuitEligibility:f.group.pursuitEligibility??null,
   contactKind:f.group.pursuitEligibility?.eligible?'eligible_pursuit_rejoin':'incidental_physical_contact'})
 }
 expectedContacts.sort((a,b)=>a.atSecond-b.atSecond||a.followerGroupId.localeCompare(b.followerGroupId)||a.targetGroupId.localeCompare(b.targetGroupId))
 bk2Fail(observed&&Array.isArray(observed.contacts)&&eq(observed.contacts,expectedContacts),
  'independent component contact chronology detected omitted, duplicated, reordered or forged contacts')
  const expectedMemberships:any[]=[],expectedEnergy:Record<string,number>={},expectedCosts:Record<string,number>={},expectedSeconds:Record<string,number>={}
 for(const contact of expectedContacts){const f=states.find(x=>x.group.groupId===contact.followerGroupId)!,t=states.find(x=>x.group.groupId===contact.targetGroupId)!,
   offset=contact.atSecond-tickSecond,fp=bk2Truncate(f.movement.slices,offset),tp=bk2Truncate(t.movement.slices,offset),
   fw=bk2Work(base,caps,f.group.riderIds,f.group.energy,fp,true),tw=bk2Work(base,caps,t.group.riderIds,t.group.energy,tp,true),
   idsForGroup=[...f.group.riderIds,...t.group.riderIds].sort(),energy={...fw.after,...tw.after},merged:BK2Group={groupId:contact.mergedGroupId,
    riderIds:idsForGroup,position:contact.atKm,energy,exposure:{...f.group.exposure,...t.group.exposure},
    crosswindExposure:{...f.group.crosswindExposure,...t.group.crosswindExposure},targetGroupId:null,finished:false},
    combined=combineTimelines(base,weather,context?.echelonPolicy.rotationDurationSeconds,2048),remainder=tickSeconds-offset,
    tail=remainder>1e-9?bk2Movement(base,caps,merged,weather,combined,contact.atSecond,remainder,
     allSpatialBoundaries(base,context?.roadWidths),context,undefined,true):null
  expectedMemberships.push({groupId:merged.groupId,riderIds:idsForGroup,finishPositionKm:tail?.movement.nextDistanceKm??contact.atKm,remainingSlices:tail?.movement.slices??[]})
  for(const id of idsForGroup){const prefix=fw.rows.find(x=>x.riderId===id)?.uncappedCost??tw.rows.find(x=>x.riderId===id)!.uncappedCost,
    suffix=tail?.work.rows.find(x=>x.riderId===id)?.uncappedCost??0,total=prefix+suffix
    expectedCosts[id]=total;expectedEnergy[id]=Math.max(0,initial.riders[id].energy-total)
    const riderPrefix=f.group.riderIds.includes(id)?fp:tp
   expectedSeconds[id]=riderPrefix.reduce((sum:number,s:BK2Slice)=>sum+s.seconds,0)+(tail?.movement.slices.reduce((sum:number,s:BK2Slice)=>sum+s.seconds,0)??0)}
 }
 bk2Fail(eq(observed.memberships,expectedMemberships),'independent component membership or remaining movement audit failed')
  bk2Fail(eq(observed.energyByRider,expectedEnergy)&&eq(observed.uncappedEnergyCostByRider,expectedCosts)&&eq(observed.movementSecondsByRider,expectedSeconds)&&
   Object.values(expectedSeconds).every(seconds=>close(seconds,tickSeconds)),
  'independent component once-only energy audit failed')
 return true
}
type BK2AuditGroup={riderIds:string[];position:number;energy:Record<string,number>;targetGroupId:string|null;finished:boolean}
/** Receipt-only chronological topology audit. It is intentionally independent
 * of the scheduler and shared by the full receipt audit and controlled tests. */
function auditBK2ChronologicalContactRows(opening:ReadonlyMap<string,BK2AuditGroup>,rows:readonly any[],contacts:readonly any[],
 tickSecond:number,tickEnd:number,allowIncidentTargetOverride=false){
 const byId=new Map<string,any>(),active=new Map([...opening].map(([id,state])=>[id,{...state,riderIds:state.riderIds.slice(),energy:{...state.energy}}])),
  aliases=new Map<string,string>(),consumed=new Set<string>(),created=new Map<string,number>(),consumedAt=new Map<string,number>(),
  finished=new Set<string>(),openingEnergy:Record<string,number>={},costs:Record<string,number>={}
 for(const [id,state] of opening){void id;for(const riderId of state.riderIds)openingEnergy[riderId]=state.energy[riderId]}
 for(const row of rows){bk2Fail(!byId.has(row.groupId),'BK2 contact chronology audit found duplicate receipt rows movement identity');byId.set(row.groupId,row)
  for(const work of row.riders??[])costs[work.riderId]=(costs[work.riderId]??0)+work.uncappedCost}
 const resolve=(value:string|null)=>{let id=value;const seen=new Set<string>();while(id&&aliases.has(id)){
  bk2Fail(!seen.has(id),'BK2 contact chronology audit found a pursuit alias cycle');seen.add(id);id=aliases.get(id)??null}return id}
 const positionAt=(row:any,second:number)=>{if(second<=row.fromSecond)return row.fromKm;let left=Math.min(second,row.toSecond)-row.fromSecond
  for(const slice of row.slices){if(left<=slice.seconds+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,left)/3600;left-=slice.seconds}return row.toKm}
 const ordered=contacts.slice().sort((a:any,b:any)=>a.atSecond-b.atSecond||a.followerGroupId.localeCompare(b.followerGroupId)||a.targetGroupId.localeCompare(b.targetGroupId))
 bk2Fail(eq(contacts,ordered),'BK2 contact chronology audit found reordered contact events')
 let prior=tickSecond-1e-8
 for(const event of contacts){
  bk2Fail(Number.isFinite(event.atSecond)&&event.atSecond>=prior&&event.atSecond<=tickEnd+1e-8,'BK2 contact chronology audit found invalid contact time')
  prior=event.atSecond
  bk2Fail(active.has(event.followerGroupId)&&active.has(event.targetGroupId)&&event.followerGroupId!==event.targetGroupId&&
   !consumed.has(event.followerGroupId)&&!consumed.has(event.targetGroupId),'BK2 contact chronology audit found a stale or reused source identity')
  const follower=active.get(event.followerGroupId)!,target=active.get(event.targetGroupId)!,f=byId.get(event.followerGroupId),t=byId.get(event.targetGroupId)
  bk2Fail(f&&t&&eq(f.riderIds,follower.riderIds)&&eq(t.riderIds,target.riderIds)&&
   close(f.fromSecond,created.get(event.followerGroupId)??tickSecond)&&close(t.fromSecond,created.get(event.targetGroupId)??tickSecond)&&
   resolve(follower.targetGroupId)===event.targetGroupId&&close(f.toSecond,event.atSecond)&&close(t.toSecond,event.atSecond)&&
   close(f.toKm,event.atKm)&&close(t.toKm,event.atKm)&&eq(event.riderIds,[...follower.riderIds,...target.riderIds].sort()),
   'BK2 contact chronology audit found invalid source creation, target alias, position or membership')
  const start=Math.max(f.fromSecond,t.fromSecond),bounds=new Set<number>([start,event.atSecond])
  for(const row of [f,t])for(const slice of row.slices){if(slice.weather.fromSecond>start+1e-9&&slice.weather.fromSecond<event.atSecond-1e-9)bounds.add(slice.weather.fromSecond)
   if(slice.weather.toSecond>start+1e-9&&slice.weather.toSecond<event.atSecond-1e-9)bounds.add(slice.weather.toSecond)}
  const times=[...bounds].sort((a,b)=>a-b);let intersects=false
  for(let i=1;i<times.length;i++){const lo=times[i-1],hi=times[i],g0=positionAt(f,lo)-positionAt(t,lo),g1=positionAt(f,hi)-positionAt(t,hi)
    if(g0<0&&g1>=0){const fraction=g0/(g0-g1),at=lo+(hi-lo)*fraction
     intersects=fraction>=0&&fraction<=1&&close(at,event.atSecond)&&close(positionAt(f,at),event.atKm)&&close(positionAt(t,at),event.atKm)
     if(intersects)break
    }else if(g0<0&&g1>=-1e-12&&close(hi,event.atSecond)){
     // Endpoint-only ULP accommodation: keep a sub-nanometre spatial residual
     // at the exact recorded slice boundary, but never turn an interior near miss into contact.
     intersects=close(positionAt(f,hi),event.atKm)&&close(positionAt(t,hi),event.atKm);if(intersects)break
    }
   }
   bk2Fail(intersects,'BK2 contact chronology audit could not independently solve the contact intersection')
  bk2Fail(event.mergedGroupId===`merge:${event.atSecond}:${[event.followerGroupId,event.targetGroupId].sort().join(':')}`,
   'BK2 contact chronology audit found a forged generated group identity')
  const merged=byId.get(event.mergedGroupId),prefixEnergy:Record<string,number>={}
  for(const riderId of event.riderIds){const work=[...f.riders,...t.riders].find((entry:any)=>entry.riderId===riderId),openingEnergy=follower.energy[riderId]??target.energy[riderId]
   bk2Fail(work&&close(work.openingEnergy,openingEnergy)&&close(work.energy,Math.max(0,openingEnergy-work.uncappedCost)),
    'BK2 contact chronology audit found an invalid prefix energy transition');prefixEnergy[riderId]=work.energy}
  const oldTarget=target.targetGroupId&&target.targetGroupId!==event.followerGroupId?target.targetGroupId:
   follower.targetGroupId&&follower.targetGroupId!==event.targetGroupId?follower.targetGroupId:null
  const resolved=resolve(oldTarget),remaining=new Map(active);remaining.delete(event.followerGroupId);remaining.delete(event.targetGroupId)
  const targetRow=resolved?byId.get(resolved):null
  const expectedTarget=resolved&&remaining.has(resolved)&&targetRow&&positionAt(targetRow,event.atSecond)>event.atKm+1e-9?resolved:null
  bk2Fail(!merged||allowIncidentTargetOverride||merged.pursuitTargetGroupId===expectedTarget,
   'BK2 contact chronology audit found an invalid inherited pursuit target')
  active.delete(event.followerGroupId);active.delete(event.targetGroupId);consumed.add(event.followerGroupId);consumed.add(event.targetGroupId)
  consumedAt.set(event.followerGroupId,event.atSecond);consumedAt.set(event.targetGroupId,event.atSecond)
  if(merged){bk2Fail(close(merged.fromSecond,event.atSecond)&&close(merged.fromKm,event.atKm)&&eq(merged.riderIds,event.riderIds),
    'BK2 contact chronology audit found an invalid merged-group creation boundary')
   for(const work of merged.riders)bk2Fail(close(work.openingEnergy,prefixEnergy[work.riderId])&&
    close(work.energy,Math.max(0,work.openingEnergy-work.uncappedCost)),
    'BK2 contact chronology audit found merged-prefix reserve discontinuity')
   const consumedLater=contacts.find((later:any)=>later!==event&&(later.followerGroupId===event.mergedGroupId||later.targetGroupId===event.mergedGroupId))
   if(consumedLater)bk2Fail(close(merged.toSecond,consumedLater.atSecond),'intermediate merged path does not end at its consuming event')
   else if(!merged.finished)bk2Fail(close(merged.toSecond,tickEnd),'BK2 contact chronology: surviving merged path does not cover the tick suffix')
   if(merged.finished)finished.add(event.mergedGroupId)
   else active.set(event.mergedGroupId,{riderIds:event.riderIds.slice().sort(),position:event.atKm,
    energy:Object.fromEntries(merged.riders.map((work:any)=>[work.riderId,work.openingEnergy])),
    targetGroupId:merged.pursuitTargetGroupId,finished:false})
  }else{
   bk2Fail(close(event.atSecond,tickEnd),'BK2 contact chronology: missing merged movement is allowed only at the exact tick boundary')
   active.set(event.mergedGroupId,{riderIds:event.riderIds.slice().sort(),position:event.atKm,energy:prefixEnergy,
    targetGroupId:expectedTarget,finished:false})
  }
  created.set(event.mergedGroupId,event.atSecond);aliases.set(event.followerGroupId,event.mergedGroupId);aliases.set(event.targetGroupId,event.mergedGroupId)
 }
 for(const [groupId,createdAt] of created){const row=byId.get(groupId),at=consumedAt.get(groupId)
  if(at!==undefined)bk2Fail(row&&close(row.fromSecond,createdAt)&&close(row.toSecond,at)&&!active.has(groupId),
   'consumed intermediate group leaked or has an invalid lifecycle interval')
  else if(row&&!row.finished)bk2Fail(active.has(groupId),'surviving merged group is absent from final topology')
  else if(!row)bk2Fail(close(createdAt,tickEnd)&&active.has(groupId),'tick-end merged group is not preserved for the next tick')
 }
 for(const groupId of created.keys())if(active.has(groupId)){
  const row=byId.get(groupId),state=active.get(groupId)!
  if(row){state.position=row.toKm;state.targetGroupId=row.pursuitTargetGroupId
   state.energy=Object.fromEntries(row.riders.map((work:any)=>[work.riderId,work.tickTerminalEnergy??work.energy]))}
 }
 for(const [riderId,opening] of Object.entries(openingEnergy)){
  const cost=costs[riderId]??0,terminal=Math.max(0,opening-cost),riderRows=rows.filter(row=>row.riderIds.includes(riderId)).sort((a:any,b:any)=>a.toSecond-b.toSecond)
  const finalWork=riderRows.at(-1)?.riders.find((work:any)=>work.riderId===riderId)
  bk2Fail(finalWork&&close(finalWork.energy,Math.max(0,finalWork.openingEnergy-finalWork.uncappedCost)),
   'BK2 contact chronology audit found inconsistent final movement energy')
  if(finalWork&&('tickOpeningEnergy'in finalWork||'tickUncappedCost'in finalWork||'tickTerminalEnergy'in finalWork))
   bk2Fail(close(finalWork.tickOpeningEnergy,opening)&&close(finalWork.tickUncappedCost,cost)&&close(finalWork.tickTerminalEnergy,terminal),
    'BK2 contact chronology audit found duplicated cumulative workload or incorrect terminal reserve')
 }
 return {active,created,consumedAt,finished}
}
 /** Independent absolute-time contact geometry shared by full receipts and receipt-shaped acceptance components. */
 function auditBK2ReceiptContactIntersections(rows:readonly any[],contacts:readonly any[],tickStart:number,tickEnd:number,
  stageDistance:number,nextTickRows?:readonly any[]){
  const byId=new Map<string,any>(),aliases=new Map<string,string>()
  for(const row of rows){bk2Fail(!byId.has(row.groupId),'outer BK2 contact audit found duplicate movement identity');byId.set(row.groupId,row)}
  const resolve=(value:string|null)=>{let id=value;const seen=new Set<string>();while(id&&aliases.has(id)){
   bk2Fail(!seen.has(id),'outer BK2 contact audit found an alias cycle');seen.add(id);id=aliases.get(id)??null}return id}
  const positionAt=(row:any,second:number)=>{
   if(second<=row.fromSecond)return row.fromKm
   if(second>=row.toSecond)return row.toKm
   for(const slice of row.slices){const start=slice.weather.fromSecond,end=slice.weather.toSecond
    if(second<=end+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,Math.min(slice.seconds,second-start))/3600}
   return row.toKm
  }
  let prior=tickStart-1e-8
  for(const event of contacts){
   bk2Fail(Number.isFinite(event.atSecond)&&event.atSecond>=prior&&event.atSecond<=tickEnd+1e-8,
    'outer BK2 contact timestamp is outside chronological tick bounds');prior=event.atSecond
   const follower=byId.get(event.followerGroupId),target=byId.get(event.targetGroupId),merged=byId.get(event.mergedGroupId),
    overlapStart=follower&&target?Math.max(follower.fromSecond,target.fromSecond):NaN,
    overlapEnd=follower&&target?Math.min(follower.toSecond,target.toSecond):NaN,
    boundaryContact=close(event.atSecond,tickEnd),nextMerged=nextTickRows?.find(row=>row.groupId===event.mergedGroupId)
   const pathsEndAtContact=follower&&target&&resolve(follower.pursuitTargetGroupId)===target.groupId&&
    close(follower.toSecond,event.atSecond)&&close(target.toSecond,event.atSecond)&&close(follower.toKm,event.atKm)&&
    close(target.toKm,event.atKm)&&eq(event.riderIds,[...follower.riderIds,...target.riderIds].sort())&&
    event.atSecond>=overlapStart-1e-8&&event.atSecond<=overlapEnd+1e-8&&event.atKm<stageDistance-1e-9
   const mergedInTick=merged&&close(merged.fromSecond,event.atSecond)&&close(merged.fromKm,event.atKm)&&
    eq(merged.riderIds,event.riderIds)&&merged.slices[0]?.seconds>0
   const mergedAtNextTick=boundaryContact&&!merged&&(!nextTickRows||nextMerged)&&(!nextMerged||
    close(nextMerged.fromSecond,event.atSecond)&&close(nextMerged.fromKm,event.atKm)&&eq(nextMerged.riderIds,event.riderIds))
   const expectedId=`merge:${event.atSecond}:${[event.followerGroupId,event.targetGroupId].sort().join(':')}`
   bk2Fail(event.mergedGroupId===expectedId&&pathsEndAtContact&&(mergedInTick||mergedAtNextTick),
    'outer BK2 contact source rows or merged continuation do not match exact absolute-time boundaries')
   bk2Fail(overlapEnd>overlapStart,'outer BK2 contact trajectories have no positive absolute-time overlap')
   const times=new Set<number>([overlapStart,overlapEnd,event.atSecond])
   for(const row of [follower,target])for(const slice of row.slices)
    for(const boundary of [slice.weather.fromSecond,slice.weather.toSecond])
     if(boundary>overlapStart+1e-9&&boundary<overlapEnd-1e-9)times.add(boundary)
   const ordered=[...times].sort((a,b)=>a-b);let solved:number|null=null
   for(let index=1;index<ordered.length;index++){
    const lo=ordered[index-1],hi=ordered[index],gap0=positionAt(follower,lo)-positionAt(target,lo),gap1=positionAt(follower,hi)-positionAt(target,hi)
    if(gap0<0&&gap1>=0){const denominator=gap0-gap1,fraction=gap0/denominator,candidate=lo+(hi-lo)*fraction
     if(denominator<0&&fraction>=0&&fraction<=1&&candidate>=lo&&candidate<=hi)solved=candidate
     break
    }else if(gap0<0&&gap1>=-1e-12&&close(hi,event.atSecond)){
     // Match the exact endpoint operation order with a strictly bounded ULP allowance.
     if(close(positionAt(follower,hi),event.atKm)&&close(positionAt(target,hi),event.atKm))solved=hi
     break
    }
   }
   bk2Fail(solved!==null&&close(solved,event.atSecond)&&close(positionAt(follower,solved),event.atKm)&&
    close(positionAt(target,solved),event.atKm)&&follower.finished===false&&target.finished===false,
    'outer BK2 independent absolute-time intersection or fractional-finish guard failed')
   aliases.set(event.followerGroupId,event.mergedGroupId);aliases.set(event.targetGroupId,event.mergedGroupId)
  }
  return true
 }
function auditBK6LifecycleEvidence(e:CombinedGroupPursuitEvidence,receipt:CombinedGroupPursuitReceipt,ticks:readonly any[]){
 const enabled=e.riderLifecycleVersion===BK6_RIDER_LIFECYCLE_VERSION
 if(!enabled){bk2Fail(receipt.riderLifecycle===undefined&&receipt.withdrawalEvents===undefined&&receipt.terminalLifecycleEvents===undefined&&
   ticks.every(tick=>tick.lifecycleEvents===undefined&&tick.withdrawalEvents===undefined),'command-free receipt contains lifecycle evidence');return null}
 const finalState=receipt.riderLifecycle
 bk2Fail(!!finalState&&receipt.withdrawalEvents!==undefined&&receipt.terminalLifecycleEvents!==undefined,
  'lifecycle-enabled receipt omits its versioned transition ledger or physical witnesses')
 validateBK6RiderLifecycle(finalState!)
 const ids=e.stage.riders.map(rider=>rider.riderId).sort(),last=ticks.at(-1),terminalSecond=last.raceSecond+last.elapsedSeconds
 bk2Fail(Object.keys(finalState!.statusByRider).sort().join(',')===ids.join(',')&&finalState!.tickIndex===ticks.length+1&&
  close(finalState!.raceSecond,terminalSecond),'lifecycle terminal snapshot does not match the physical race horizon or original roster')
 const withdrawals:any[]=[],status=createBK6RiderLifecycle(ids)
 let independently= status
 for(const [index,tick] of ticks.entries()){
  const boundaryTick=index+1,events=finalState!.events.filter(event=>event.tickIndex===boundaryTick),withdrawEvents=events.filter(event=>event.toStatus==='withdrawn')
  bk2Fail(eq(tick.lifecycleEvents,events),'tick lifecycle transitions are omitted, duplicated, reordered or assigned to the wrong boundary')
  bk2Fail(eq(tick.withdrawalEvents,receipt.withdrawalEvents!.filter((event:any)=>event.tickIndex===boundaryTick)),
   'tick physical withdrawal witnesses are omitted or reordered')
  bk2Fail(events.every(event=>close(event.raceSecond,tick.raceSecond)),
   'lifecycle transition timestamp does not match the absolute movement tick opening')
  const transitions=events.map(event=>({eventId:event.eventId,riderId:event.riderId,toStatus:event.toStatus,reason:event.reason}))
  for(const event of events){
   bk2Fail(independently.statusByRider[event.riderId]==='active','lifecycle audit detected duplicate terminal state or rider re-entry')
   if(event.toStatus==='finished'){
    const prior=ticks[index-1],finish=prior?.groups.flatMap((row:any)=>row.finished?row.riders.filter((work:any)=>work.riderId===event.riderId).map((work:any)=>({row,work})):[])[0]
    const classified=receipt.classification.find((row:any)=>row.riderId===event.riderId)
    bk2Fail(!!finish&&finish.row.riderIds.includes(event.riderId)&&close(finish.row.toKm,e.stage.distanceKm)&&
     finish.row.toSecond<=event.raceSecond+1e-9&&classified&&close(finish.row.toSecond,classified.finishTimeSeconds),
     'finished lifecycle transition has no matching prior fractional physical finish before its tick-boundary transition')
   }else{
    const witness=receipt.withdrawalEvents!.find((row:any)=>row.eventId===event.eventId)
    const prior=index===0?null:ticks[index-1]
    const previous=prior?.groups.flatMap((row:any)=>row.riderIds.includes(event.riderId)?row.riders.filter((work:any)=>work.riderId===event.riderId).map((work:any)=>({row,work})):[])
     .sort((a:any,b:any)=>b.row.toSecond-a.row.toSecond)[0]
    const openingPosition=index===0?0:previous?.row.toKm,openingEnergy=index===0?
     e.stage.riders.find(rider=>rider.riderId===event.riderId)?.condition?.startingEnergy:previous?.work.tickTerminalEnergy??previous?.work.energy
    const openingGroup=index===0?'g0':previous?.row.groupId
    bk2Fail(witness&&Object.keys(witness).sort().join(',')==='energy,eventId,groupId,positionKm,raceSecond,reason,riderId,teamId,tickIndex'&&
     witness.riderId===event.riderId&&witness.tickIndex===event.tickIndex&&witness.raceSecond===event.raceSecond&&witness.reason===event.reason&&
     witness.teamId===e.stage.riders.find(rider=>rider.riderId===event.riderId)?.teamId&&witness.groupId===openingGroup&&
     close(witness.positionKm,openingPosition)&&close(witness.energy,openingEnergy)&&
     (!previous||close(previous.row.toSecond,event.raceSecond)),
     `withdrawal witness does not match prior physical membership, position and energy at its absolute boundary (witness=${JSON.stringify(witness)}; prior=${JSON.stringify(previous?.row&&{toSecond:previous.row.toSecond,toKm:previous.row.toKm,groupId:previous.row.groupId,energy:previous.work.energy,tickTerminalEnergy:previous.work.tickTerminalEnergy})}; expected=${openingPosition}/${openingEnergy}/${openingGroup})`)
    withdrawals.push(witness)
   }
  }
  independently=applyBK6RiderLifecycleBoundary(independently,{tickIndex:boundaryTick,raceSecond:tick.raceSecond,transitions})
 }
 const terminalEvents=finalState!.events.filter(event=>event.tickIndex===ticks.length+1)
 bk2Fail(eq(receipt.terminalLifecycleEvents,terminalEvents)&&terminalEvents.every(event=>event.toStatus==='finished'&&
  close(event.raceSecond,terminalSecond)&&ticks.at(-1).groups.some((row:any)=>row.finished&&row.riderIds.includes(event.riderId))),
  'terminal lifecycle finish transitions do not reconcile with the final physical tick')
 if(terminalEvents.length)independently=applyBK6RiderLifecycleBoundary(independently,{tickIndex:ticks.length+1,raceSecond:terminalSecond,
  transitions:terminalEvents.map(event=>({eventId:event.eventId,riderId:event.riderId,toStatus:event.toStatus,reason:event.reason}))})
 bk2Fail(eq(independently,finalState)&&eq(receipt.withdrawalEvents,withdrawals),
  'lifecycle state, withdrawal witnesses and independently applied transition history disagree')
 return {statusByRider:independently.statusByRider,withdrawalsByRider:Object.fromEntries(withdrawals.map(row=>[row.riderId,row]))}
}
function auditCombinedGroupPursuitCore(e:CombinedGroupPursuitEvidence,receipt:CombinedGroupPursuitReceipt,context?:BK3Context,extension?:BK4Runtime,
 topology:BK2Topology=BK2_LEGACY_TOPOLOGY,outerDigestBound=false,compactWorkloadRefs=false,acceptanceRun?:BK6AcceptanceRun,
 allowSequentialContacts=false,tacticalTranscript?:ReturnType<typeof createBK6TacticalCommandTranscript>,tacticalAuthority?:Readonly<Record<string,string>>,
 tacticalRaceId?:string,tacticalStageId?:string):true{
 const {initial,weather,caps,base}=validateBK2(e,topology);bk2Fail(receipt&&receipt.official===false&&receipt.hostedWriteAllowed===false&&receipt.sportingAllowed===false&&receipt.accountingAllowed===false,'authority flags are invalid')
 if(!outerDigestBound)bk2Fail(eq(receipt.evidence,e)&&receipt.evidenceSha256===deterministicHashValue(e),'receipt is not bound to exact frozen evidence')
 bk2Fail(Array.isArray(receipt.ticks)&&receipt.ticks.length>0,'empty or malformed race receipt')
 const digest={evidenceSha256:receipt.evidenceSha256,ticks:receipt.ticks,classification:receipt.classification,classificationSha256:receipt.classificationSha256,
  terminalEnergy:receipt.terminalEnergy,...((receipt as any).tacticalCommands?{tacticalCommands:(receipt as any).tacticalCommands}:{}),
  ...(receipt.riderLifecycle?{riderLifecycle:receipt.riderLifecycle,withdrawalEvents:receipt.withdrawalEvents,
   terminalLifecycleEvents:receipt.terminalLifecycleEvents}:{}),
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 if(!outerDigestBound)bk2Fail(receipt.hash===deterministicHashValue(digest),'canonical race digest mismatch')
  const allRiders=new Set(e.stage.riders.map(r=>r.riderId)),allIds=[...allRiders].sort(),spatialBoundaries=allSpatialBoundaries(base,context?.roadWidths)
 const lifecycleAudit=auditBK6LifecycleEvidence(e,receipt,receipt.ticks),withdrawnIds=new Set<string>(),
   withdrawnEnergyByRider:Record<string,number>=Object.fromEntries(Object.entries(lifecycleAudit?.withdrawalsByRider??{}).map(([id,row]:[string,any])=>[id,row.energy]))
  const commandRecords=tacticalTranscript?.records??(receipt as any).tacticalCommands?.records??[]
  if(commandRecords.length){
   bk2Fail(!!tacticalAuthority&&!!tacticalRaceId&&!!tacticalStageId,'independent tactical audit lacks its frozen authority identity')
   validateBK6TacticalCommandTranscript(tacticalTranscript??(receipt as any).tacticalCommands,
    {raceId:tacticalRaceId!,stageId:tacticalStageId!,tickCount:receipt.ticks.length,
     roster:new Map(e.stage.riders.map(r=>[r.riderId,r.teamId])),owners:tacticalAuthority!})
    bk2Fail(commandRecords.every((record:BK6TacticalCommandRecord)=>['attack','chase','follow','support','effort'].includes(record.requested.kind)&&
     (record.requested.kind!=='effort'||record.requested.payload.level==='increased')&&record.outcome.status==='applied'&&
    record.outcome.effectiveBehavior===`${BK6_EFFORT_POLICY.id}:${record.requested.kind}:${BK6_EFFORT_POLICY.level}:${context?.tacticalRuntime?.model.multiplier}:${context?.tacticalRuntime?.model.speedResponse}`),
    'independent audit received a tactical command without an admitted physical model')
  }else bk2Fail(tacticalTranscript===undefined&&(receipt as any).tacticalCommands===undefined,
   'empty or contradictory tactical transcript must be omitted')
  const commandsByTick=new Map<number,BK6TacticalCommandRecord[]>()
  for(const record of commandRecords){const rows=commandsByTick.get(record.applicationTick)??[];rows.push(record);commandsByTick.set(record.applicationTick,rows)}
   const cobbleScoreById=Object.fromEntries(allIds.map(id=>[id,bk2CobbleScore(base,caps,id)]))
  const combined=combineTimelines(base,weather,context?.echelonPolicy.rotationDurationSeconds,topology===BK6_TOPOLOGY?2048:512)
  bk2Fail(!acceptanceRun||topology===BK6_TOPOLOGY&&!!context&&!extension&&compactWorkloadRefs,
   'independent controlled-state audit is restricted to the test-only BK6 BK3 canonical path')
  bk2Fail(!allowSequentialContacts||topology===BK6_TOPOLOGY&&!!context&&!extension,
   'independent sequential audit admission is restricted to explicit offline BK6 BK3 execution')
  const openingIds=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort(),controlledGroups=acceptanceRun?
   validateBK6AcceptanceGroups(acceptanceRun.openingGroups,acceptanceRun.contactMode,openingIds,initial.riders,e.stage.distanceKm):null
 type AuditGroup={riderIds:string[];position:number;energy:Record<string,number>;targetGroupId:string|null;finished:boolean}
  const openingAuditGroups:BK2Group[]=controlledGroups??[{groupId:'g0',riderIds:openingIds,position:0,
   energy:Object.fromEntries(openingIds.map(id=>[id,initial.riders[id].energy])),exposure:Object.fromEntries(openingIds.map(id=>[id,0])),
   targetGroupId:null,finished:false}]
  let activeState=new Map<string,AuditGroup>(openingAuditGroups.map(group=>[group.groupId,{riderIds:group.riderIds.slice(),position:group.position,
   energy:{...group.energy},targetGroupId:group.targetGroupId,finished:false}]))
   const usedGroupIds=new Set(openingAuditGroups.map(group=>group.groupId)),fullPaths=new Map<string,Array<[number,number]>>(),finishTimes:Record<string,number>={},finishEnergy:Record<string,number>={}
  const cobbleExposureByRider=new Map(allIds.map(id=>[id,0] as const))
 const auditExtension:BK4Runtime|undefined=extension?{...extension,started:false,phase:'pending',events:[]}:undefined
 let auditedLifecycle=lifecycleAudit?createBK6RiderLifecycle(allIds):undefined
 let priorSecond=0
 for(const [tickIndex,tick] of receipt.ticks.entries()){
  bk2Fail(tick.raceSecond===priorSecond&&Number.isFinite(tick.elapsedSeconds)&&tick.elapsedSeconds>0&&Array.isArray(tick.groups)&&tick.groups.length>0,'tick chronology is invalid')
  if(auditedLifecycle){
   const boundaryTick=tickIndex+1,events=(receipt.riderLifecycle!.events as readonly any[]).filter(event=>event.tickIndex===boundaryTick)
   for(const event of events.filter((row:any)=>row.toStatus==='withdrawn')){
    const owner=[...activeState.entries()].find(([,state])=>state.riderIds.includes(event.riderId))
    bk2Fail(owner&&owner[0]===lifecycleAudit!.withdrawalsByRider[event.riderId].groupId,
     'independent BK2 state does not contain the rider/group claimed by the withdrawal boundary')
    const [groupId,state]=owner
    withdrawnEnergyByRider[event.riderId]=state.energy[event.riderId]
    withdrawnIds.add(event.riderId)
    state.riderIds=state.riderIds.filter(id=>id!==event.riderId);delete state.energy[event.riderId]
    if(state.riderIds.length===0){activeState.delete(groupId);for(const other of activeState.values())if(other.targetGroupId===groupId)other.targetGroupId=null}
   }
   auditedLifecycle=applyBK6RiderLifecycleBoundary(auditedLifecycle,{tickIndex:boundaryTick,raceSecond:tick.raceSecond,
    transitions:events.map(event=>({eventId:event.eventId,riderId:event.riderId,toStatus:event.toStatus,reason:event.reason}))})
  }
  if(auditExtension?.phase==='pending'&&tick.raceSecond===auditExtension.card.onsetSecond){
   const card=auditExtension.card,parents=[...activeState.entries()].filter(([,state])=>state.riderIds.includes(card.riderId)&&
    (!card.helperRiderId||state.riderIds.includes(card.helperRiderId)))
    bk2Fail((topology===BK2_LEGACY_TOPOLOGY?activeState.size===1:activeState.size<=topology.maximumGroups)&&parents.length===1,
     'incident source does not independently resolve to one active physical group')
   const [parentId,parent]=parents[0],helper=card.helperRiderId,affectedGroupId=`incident:${card.incidentId}:rider`,helperGroupId=helper?`incident:${card.incidentId}:helper`:null
    const minimumSourceSize=topology===BK2_LEGACY_TOPOLOGY?3:(helper?3:2)
    bk2Fail(!usedGroupIds.has(affectedGroupId)&&(!helperGroupId||!usedGroupIds.has(helperGroupId))&&parent.riderIds.length>=minimumSourceSize,
    'incident group identities collide or would empty the parent')
   const parentEnergy={...parent.energy},energyBefore=parentEnergy[card.riderId],energyAfter=Math.max(0,energyBefore-card.energyLossPoints)
   parent.riderIds=parent.riderIds.filter(id=>id!==card.riderId&&id!==helper)
   parent.energy=Object.fromEntries(parent.riderIds.map(id=>[id,parentEnergy[id]]))
   activeState.set(parentId,parent);usedGroupIds.add(affectedGroupId);if(helperGroupId)usedGroupIds.add(helperGroupId)
   activeState.set(affectedGroupId,{riderIds:[card.riderId],position:parent.position,energy:{[card.riderId]:energyAfter},targetGroupId:null,finished:false})
   if(helper)activeState.set(helperGroupId!,{riderIds:[helper],position:parent.position,energy:{[helper]:parentEnergy[helper]},targetGroupId:null,finished:false})
   auditExtension.started=true;auditExtension.phase='repair';auditExtension.affectedGroupId=affectedGroupId
   auditExtension.helperGroupId=helperGroupId;auditExtension.parentGroupId=parentId;auditExtension.repairUntil=tick.raceSecond+card.repairSeconds
   const expected={kind:'incident_onset',incidentId:card.incidentId,raceSecond:tick.raceSecond,kilometre:parent.position,
    sourceGroupId:parentId,affectedGroupId,helperGroupId,riderId:card.riderId,helperRiderId:helper,
    energyBefore,energyLossPoints:card.energyLossPoints,energyAfter,repairUntilSecond:auditExtension.repairUntil}
   bk2Fail(eq(tick.incidentEvents?.filter((x:any)=>x.kind==='incident_onset'),[expected]),'independent audit did not reconcile the exact controlled incident onset and one-time debit')
  }
  if(auditExtension?.phase==='repair'&&tick.raceSecond>=auditExtension.repairUntil!){
   const affected=activeState.get(auditExtension.affectedGroupId!)
   bk2Fail(affected,'repaired rider group disappeared before the exact scheduled release')
   auditExtension.phase=auditExtension.helperGroupId?'pickup':'pursuit'
   affected.targetGroupId=auditExtension.helperGroupId??auditExtension.parentGroupId??null
   const expected={kind:'repair_complete',incidentId:auditExtension.card.incidentId,raceSecond:tick.raceSecond,
    kilometre:affected.position,affectedGroupId:auditExtension.affectedGroupId,helperGroupId:auditExtension.helperGroupId??null,
    targetGroupId:affected.targetGroupId}
   bk2Fail(eq(tick.incidentEvents?.filter((x:any)=>x.kind==='repair_complete'),[expected]),'independent audit found early, late or omitted repair release')
  }
  if(auditExtension?.phase==='pickup'&&finishTimes[auditExtension.parentGroupId!])auditExtension.helperReleased=true
   bk2Fail(Array.isArray(tick.contacts)&&Array.isArray(tick.separations)&&tick.contacts.length<=topology.maximumContactsPerTick,
   'contact or separation event list is malformed or exceeds the supported per-tick topology')
   const tickCommands=(commandsByTick.get(tickIndex)??[]).slice().sort((a,b)=>a.sequence-b.sequence||a.commandId.localeCompare(b.commandId))
   const commandRuntime=context?.tacticalRuntime
   if(commandRuntime)commandRuntime.activeEffortByRider=Object.fromEntries(tickCommands.map(record=>
    [record.riderId,commandRuntime.model.multiplier]))
  bk2Fail(eq(tick.tacticalCommandIds??[],tickCommands.map(record=>record.commandId)),
   'tick tactical command references are missing, duplicated or out of deterministic order')
    const auditedEffortByRider:Record<string,number>={},auditedSpeedByGroup=new Map<string,number>(),expectedMovementByCommand=new Map<string,any>()
  for(const record of tickCommands){
   const state=[...activeState.entries()].find(([,candidate])=>candidate.riderIds.includes(record.riderId))
   bk2Fail(state,'command actor was not active at its independently audited application boundary')
   const [groupId,group]=state
    const request=record.requested,payload=request.payload
    if(request.kind==='attack')bk2Fail(group.riderIds.length>=2,'attack command was applied to a singleton with no separation opportunity')
    if(request.kind==='chase'){
     const target=activeState.get(payload.targetGroupId)
     bk2Fail(!!target&&group.targetGroupId===payload.targetGroupId&&target.position>group.position,
      'chase command target is not the independently reconstructed current forward group')
    }
    if(request.kind==='follow'){
     const targetRider=e.stage.riders.find((rider:any)=>rider.riderId===payload.targetRiderId)
     const target=targetRider&&[...activeState.values()].find(candidate=>candidate.riderIds.includes(targetRider.riderId))
     bk2Fail(!!target&&target!==group&&group.targetGroupId===[...activeState.entries()].find(([,candidate])=>candidate===target)?.[0]&&
      target.position>group.position,'follow command target is not an active rider in the current forward target group')
    }
    if(request.kind==='support'){
     const targetRider=e.stage.riders.find((rider:any)=>rider.riderId===payload.targetRiderId)
     bk2Fail(!!targetRider&&targetRider.teamId===e.stage.riders.find((rider:any)=>rider.riderId===record.riderId)?.teamId&&
      targetRider.riderId!==record.riderId&&group.riderIds.includes(targetRider.riderId),
      'support command does not bind an active same-team rider in the actor group')
    }
   const before={tick:tickIndex,groupId,riderIds:group.riderIds.slice().sort(),positionKm:group.position,
    energy:group.energy[record.riderId],targetGroupId:group.targetGroupId}
   bk2Fail(eq(record.outcome.before,before),'command pre-state witness differs from the independently reconstructed tick opening')
   const factor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,tick.raceSecond).weather,group.position).speedMultiplier
    const speedBefore=bk2Physics(base,caps,group.riderIds,group.energy,group.position,tick.raceSecond,factor,context?.equipmentAdjustments,
     auditedEffortByRider).speed
     const nextEffort={...auditedEffortByRider,[record.riderId]:context!.tacticalRuntime!.model.multiplier}
    const speedAfter=bk2Physics(base,caps,group.riderIds,group.energy,group.position,tick.raceSecond,factor,context?.equipmentAdjustments,nextEffort).speed
    const energyEffect=record.outcome.effects[0],movementEffect=record.outcome.effects[1]
    const expectedMovement=speedAfter>speedBefore?{kind:'movement_speed',riderIds:[record.riderId],before:speedBefore,after:speedAfter,unit:'km/h'}:undefined
     expectedMovementByCommand.set(record.commandId,expectedMovement)
    bk2Fail(energyEffect?.kind==='energy'&&eq(energyEffect,{kind:'energy',riderIds:[record.riderId],before:group.energy[record.riderId],
     after:record.outcome.after?.energy,unit:'energy_points'})&&
     (expectedMovement?eq(movementEffect,expectedMovement):movementEffect===undefined)&&
     record.outcome.effects.length===(expectedMovement?2:1),
     'effort physical effect witnesses differ from independently reconstructed energy and capped movement response')
     auditedEffortByRider[record.riderId]=context!.tacticalRuntime!.model.multiplier
    auditedSpeedByGroup.set(groupId,speedAfter)
  }
   for(const [groupId,expectedSpeed] of auditedSpeedByGroup){
    const startRow=tick.groups.find((row:any)=>close(row.fromSecond,tick.raceSecond)&&row.groupId===groupId)
    const startGroup=activeState.get(groupId)!
    const groupEffort=Object.fromEntries(startGroup.riderIds.filter(id=>auditedEffortByRider[id]!==undefined)
     .map(id=>[id,auditedEffortByRider[id]]))
    const weatherFactor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,tick.raceSecond).weather,startGroup.position).speedMultiplier
    const fullSpeed=bk2Physics(base,caps,startGroup.riderIds,startGroup.energy,startGroup.position,tick.raceSecond,weatherFactor,
     context?.equipmentAdjustments,groupEffort).speed
    bk2Fail(startRow&&close(startRow.slices[0]?.speedKmh??NaN,fullSpeed)&&close(expectedSpeed,fullSpeed),
     'command-aware first movement slice differs from the fully ordered canonical intent set')
   }
  const intervals=new Map<string,Array<[number,number]>>(),rowByGroup=new Map<string,any>()
  for(const row of tick.groups){bk2Fail(!rowByGroup.has(row.groupId),'a group was processed more than once in one world tick');rowByGroup.set(row.groupId,row)}
   const orderedContacts=tick.contacts.slice().sort((a:any,b:any)=>a.atSecond-b.atSecond||
    a.followerGroupId.localeCompare(b.followerGroupId)||a.targetGroupId.localeCompare(b.targetGroupId))
   bk2Fail(eq(tick.contacts,orderedContacts),
    'contact events are not in deterministic chronological order with stable group-id tie handling')
  const openingRows=tick.groups.filter((row:any)=>close(row.fromSecond,tick.raceSecond))
  const inTickMergedIds=new Set(tick.contacts.map((event:any)=>event.mergedGroupId))
   bk2Fail(openingRows.length===activeState.size&&activeState.size<=topology.maximumGroups,
   'world tick does not process every active opening group exactly once within the supported group limit')
  for(const [groupId,state] of activeState){
   const row=rowByGroup.get(groupId)
   bk2Fail(row&&close(row.fromSecond,tick.raceSecond)&&close(row.fromKm,state.position)&&eq(row.riderIds,state.riderIds)&&
    row.pursuitTargetGroupId===state.targetGroupId,
    `active group identity, opening position, membership or pursuit target does not continue from prior state (${groupId}; position=${row?.fromKm}/${state.position}; members=${eq(row?.riderIds,state.riderIds)}; target=${row?.pursuitTargetGroupId}/${state.targetGroupId})`)
   for(const work of row.riders??[])bk2Fail(close(work.openingEnergy,state.energy[work.riderId]),'opening group reserve differs from the prior authoritative group state')
  }
  for(const row of tick.groups){
   bk2Fail(typeof row.groupId==='string'&&Array.isArray(row.riderIds)&&row.riderIds.length>0&&new Set(row.riderIds).size===row.riderIds.length&&
    (row.pursuitTargetGroupId===null||typeof row.pursuitTargetGroupId==='string')&&Array.isArray(row.slices)&&row.slices.length>0&&Array.isArray(row.riders),
    'malformed physical group row')
   const isOpening=activeState.has(row.groupId)&&close(row.fromSecond,tick.raceSecond)
   bk2Fail(isOpening||inTickMergedIds.has(row.groupId),'unexpected group segment or unsupported in-tick topology transition')
   const segmentSeconds=row.slices.reduce((sum:number,s:any)=>sum+s.seconds,0)
   bk2Fail(Number.isFinite(row.fromSecond)&&Number.isFinite(row.toSecond)&&row.toSecond>row.fromSecond&&
    row.fromSecond>=tick.raceSecond-1e-8&&row.toSecond<=tick.raceSecond+tick.elapsedSeconds+1e-8&&close(row.toSecond-row.fromSecond,segmentSeconds)&&
    close(row.fromKm,row.slices[0].fromKm)&&close(row.toKm,row.slices.at(-1).toKm),'group segment has invalid or incomplete time/distance coverage')
   for(const id of row.riderIds){bk2Fail(allRiders.has(id),'unknown rider membership in a tick');const list=intervals.get(id)??[];list.push([row.fromSecond,row.toSecond]);intervals.set(id,list)
    const complete=fullPaths.get(id)??[];complete.push([row.fromSecond,row.toSecond]);fullPaths.set(id,complete)}
   let sliceTime=row.fromSecond,sliceKm=row.fromKm
   for(const s of row.slices){
    bk2Fail(Number.isFinite(s.seconds)&&s.seconds>0&&s.toKm>=s.fromKm&&close(s.fromKm,sliceKm)&&close(s.weather?.fromSecond,sliceTime)&&
     close(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600)&&close(s.weather.toSecond-s.weather.fromSecond,s.seconds)&&
     eq(s.riderIds,row.riderIds)&&s.groupId===row.groupId,
     'invalid, discontinuous or duplicate group path slice')
    bk2Fail(!spatialBoundaries.some(boundary=>boundary>s.fromKm+1e-9&&boundary<s.toKm-1e-9)&&
     !weather.intervals.some((interval:any)=>interval.fromSecond>s.weather.fromSecond+1e-9&&interval.fromSecond<s.weather.toSecond-1e-9)&&
     !combined.intervals.some((interval:any)=>interval.fromSecond>s.weather.fromSecond+1e-9&&interval.fromSecond<s.weather.toSecond-1e-9)&&
     !e.wetnessIntervals.some(interval=>interval.fromSecond>s.weather.fromSecond+1e-9&&interval.fromSecond<s.weather.toSecond-1e-9),
     'movement slice crossed an unrepresented spatial, weather or wetness boundary')
    sliceTime=s.weather.toSecond;sliceKm=s.toKm
   }
   bk2Fail(row.riders.length===row.riderIds.length&&eq(row.riders.map((r:any)=>r.riderId).sort(),row.riderIds.slice().sort()),'segment workload roster is incomplete or duplicated')
   bk2Fail(row.finished===true?close(row.toKm,e.stage.distanceKm):row.toKm<e.stage.distanceKm-1e-9,'finish flag does not match the physical course boundary')
   if(row.finished)for(const id of row.riderIds){bk2Fail(finishTimes[id]===undefined,'rider has more than one finish event');finishTimes[id]=row.toSecond}
   for(const work of row.riders){
    const rider=initial.riders[work.riderId]
    bk2Fail(row.riderIds.includes(work.riderId)&&Array.isArray(work.workloadSlices)&&work.workloadSlices.length===row.slices.length&&
     Number.isFinite(work.openingEnergy)&&Number.isFinite(work.energy)&&work.energy>=0&&work.energy<=work.openingEnergy&&work.supplyMultiplier===e.supply[work.riderId],
     'malformed segment energy receipt')
    let independentCost=0
    for(let i=0;i<row.slices.length;i++){
     const s=row.slices[i],actual=work.workloadSlices[i]
     const canonical=calculateRiderEnergyCost({currentEnergy:work.openingEnergy,baseSpeedKmh:s.terrainReferenceSpeedKmh,
      gradientPercent:s.roadConstraint.gradientPercent,stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,
      recovery:rider.attributes.recovery,speedKmh:s.speedKmh,tickSeconds:1})
     const gross=canonical.grossEnergyCost*s.seconds
     const shelter=context?(s.echelonShelterMultiplierByRider?.[work.riderId]??NaN):1
     const tickEffortRiders=commandRecords.filter((record:BK6TacticalCommandRecord)=>record.applicationTick===tickIndex&&row.riderIds.includes(record.riderId))
     const effort=tickEffortRiders.some((record:BK6TacticalCommandRecord)=>record.riderId===work.riderId)?context?.tacticalRuntime?.model.multiplier??1:1
     const expectedEffortWitness=tickEffortRiders.length?Object.fromEntries(tickEffortRiders.map((record:BK6TacticalCommandRecord)=>
      [record.riderId,context?.tacticalRuntime?.model.multiplier??BK6_DEFAULT_EFFORT_MODEL.multiplier])):undefined
     bk2Fail(eq(s.effortMultiplierByRider,expectedEffortWitness),'effort witness differs from the authorized one-tick command schedule')
     const cost=gross*canonical.efficiencyMultiplier*s.energyMultiplier*s.surfaceEnergyMultiplierByRider[work.riderId]*e.supply[work.riderId]*shelter*effort
       const expectedSurfaceMultiplier=cobbledSurfaceEffects(s.materialSurface,cobbleScoreById[work.riderId],COBBLED_POLICY).energyMultiplier
      if(compactWorkloadRefs){
       const expectedRef={raceSecond:s.raceSecond,groupId:row.groupId,riderId:work.riderId,sliceIndex:i,
        fromSecond:s.weather.fromSecond,toSecond:s.weather.toSecond}
       bk2Fail(Object.keys(actual).sort().join(',')==='efficiencyMultiplier,grossCost,sliceRef,uncappedCost'.split(',').sort().join(',')&&
        eq(actual.sliceRef,expectedRef)&&close(actual.grossCost,gross)&&close(actual.efficiencyMultiplier,canonical.efficiencyMultiplier)&&close(actual.uncappedCost,cost),
        `compact workload reference or independent value differs (tick=${tickIndex}, group=${row.groupId}, rider=${work.riderId}, slice=${i})`)
      }else bk2Fail(close(actual.grossCost,gross)&&close(actual.efficiencyMultiplier,canonical.efficiencyMultiplier)&&close(actual.uncappedCost,cost),
       'independent canonical per-slice workload differs from receipt')
     bk2Fail(Object.keys(s.surfaceEnergyMultiplierByRider).sort().join(',')===row.riderIds.slice().sort().join(',')&&
      close(s.surfaceEnergyMultiplierByRider[work.riderId],expectedSurfaceMultiplier),
      'per-rider surface workload multiplier is missing or incorrect')
     bk2Fail(context?Number.isFinite(shelter)&&shelter>0&&shelter<=1:
      s.echelonFormation===undefined&&s.echelonShelterMultiplierByRider===undefined,
      'echelon shelter must be present only in the explicit combined mode')
     independentCost+=cost
     const sourceWeather=sourceWeatherAt(weather,s.weather!.fromSecond).weather,expectedEffects=calculateWeatherPerformanceEffects(sourceWeather,s.fromKm)
     const physical=bk2Physics(base,caps,row.riderIds,Object.fromEntries(row.riders.map((r:any)=>[r.riderId,r.openingEnergy])),s.fromKm,s.weather!.fromSecond,s.weather!.speedMultiplier,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider)
     let expectedMovementSpeed=physical.speed
     if(auditExtension?.started&&s.groupId===auditExtension.affectedGroupId&&s.weather!.fromSecond<auditExtension.repairUntil!)expectedMovementSpeed=0
     if(auditExtension?.started&&s.groupId===auditExtension.helperGroupId){
      expectedMovementSpeed=s.weather!.fromSecond<auditExtension.repairUntil!?physical.speed*.25:auditExtension.helperReleased?physical.speed:0
     }
     bk2Fail(close(s.weather!.speedMultiplier,expectedEffects.speedMultiplier)&&close(s.weather!.fatigueMultiplier,expectedEffects.fatigueGainMultiplier)&&
      s.sourceWeatherSnapshotId===sourceWeatherAt(weather,s.weather!.fromSecond).id&&
      s.materialSurface===surfaceAt(base.materialSegments,s.fromKm).surface&&s.wetnessIntervalId===wetAt(e.wetnessIntervals,s.weather!.fromSecond).id&&
      close(s.speedKmh,expectedMovementSpeed)&&eq(s.roadConstraint,physical.road)&&
      close(s.terrainAppliedSpeedKmh,physical.terrain.appliedSpeedKmh)&&close(s.terrainReferenceSpeedKmh,physical.terrain.adjustedBaseSpeedKmh)&&
      close(s.cobbledGroupSpeedFactor,physical.cobbleSpeed)&&close(s.energyMultiplier,Math.max(expectedEffects.energyConsumptionMultiplier,expectedEffects.staminaConsumptionMultiplier)),
      'group-local weather, terrain, material, wet-road or membership physics witness differs')
     if(context){
      const local=weatherAtCourseKm(sourceWeather,s.fromKm),wind=calculateDirectionalWindEffects(local)
      const energyByRider=Object.fromEntries(row.riders.map((r:any)=>[r.riderId,Math.max(0,r.openingEnergy-r.workloadSlices.slice(0,i).reduce((sum:number,w:any)=>sum+w.uncappedCost,0))]))
      const builtFormation=buildEchelonFormation({groupId:row.groupId,roadWidthMeters:roadWidthAtCourseKm(context.roadWidths,s.fromKm),
       lateralFromRightKmh:wind.lateralFromRightKmh,headwindKmh:wind.headwindKmh,tailwindKmh:wind.tailwindKmh,
       rotationOrdinal:Math.floor(s.weather.fromSecond/context.echelonPolicy.rotationDurationSeconds),policy:context.echelonPolicy,
       riders:row.riderIds.map((id:string)=>({riderId:id,energy:energyByRider[id],flat:initial.riders[id].attributes.flat,teamwork:initial.riders[id].attributes.teamwork}))})
      const incidentSingleton=!!auditExtension?.started&&row.riderIds.length===1&&
       (row.groupId===auditExtension.affectedGroupId||row.groupId===auditExtension.helperGroupId)
      const expectedFormation=incidentSingleton?{...builtFormation,positions:builtFormation.positions.map(p=>({...p,shelterEnergyMultiplier:1}))}:builtFormation
      const expectedShelter=Object.fromEntries(expectedFormation.positions.map(position=>[position.riderId,position.shelterEnergyMultiplier]))
      bk2Fail(eq(s.echelonFormation,expectedFormation)&&eq(s.echelonShelterMultiplierByRider,expectedShelter),
       'independent exact-width, wind-side, membership, slot or rotation formation audit failed')
     }
    }
    bk2Fail(close(independentCost,work.uncappedCost)&&close(work.energy,Math.max(0,work.openingEnergy-independentCost)),
     'segment accumulated energy and terminal reserve are inconsistent')
   }
  }
   const exposureAtRowEnd=new Map<any,Record<string,number>>()
   const exposureRows=tick.groups.slice().sort((a:any,b:any)=>a.fromSecond-b.fromSecond||a.toSecond-b.toSecond||a.groupId.localeCompare(b.groupId))
   for(const row of exposureRows){
    const atEnd:Record<string,number>={}
    for(const id of row.riderIds){let exposure=cobbleExposureByRider.get(id)??0
     for(const slice of row.slices)exposure=slice.materialSurface==='asphalt'?0:exposure+slice.seconds
     atEnd[id]=exposure;cobbleExposureByRider.set(id,exposure)
    }
    exposureAtRowEnd.set(row,atEnd)
   }
   for(const [riderId,ranges] of intervals){
   ranges.sort((a,b)=>a[0]-b[0]);bk2Fail(close(ranges[0][0],tick.raceSecond),'rider path does not begin at the world-tick opening')
   for(let i=1;i<ranges.length;i++)bk2Fail(close(ranges[i-1][1],ranges[i][0]),'same rider has overlapping or discontinuous paths inside a tick')
    const finish=finishTimes[riderId]
   bk2Fail(close(ranges.at(-1)![1],finish===undefined?tick.raceSecond+tick.elapsedSeconds:finish),
    'rider chronological movement does not cover the complete tick or exact finish')
  }
  const openingRiderIds=openingRows.flatMap((row:any)=>row.riderIds) as string[]
  for(const id of new Set(openingRiderIds))bk2Fail(intervals.has(id),'active rider has no chronological movement row')
   const nextTickRows=receipt.ticks.find((candidate:any)=>close(candidate.raceSecond,tick.raceSecond+tick.elapsedSeconds))?.groups
   auditBK2ReceiptContactIntersections(tick.groups,tick.contacts,tick.raceSecond,tick.raceSecond+tick.elapsedSeconds,
    e.stage.distanceKm,nextTickRows)
  bk2Fail(close(Math.max(...tick.groups.map((g:any)=>g.toSecond))-tick.raceSecond,tick.elapsedSeconds),'world tick elapsed summary is invalid')
  for(const event of tick.separations){
   const parent=tick.groups.find((g:any)=>g.groupId===event.sourceGroupId),dropped=event.droppedGroupId
   bk2Fail(parent&&event.raceSecond===parent.toSecond&&event.kilometre===parent.toKm&&Array.isArray(event.riderIds)&&
    event.riderIds.every((id:string)=>parent.riderIds.includes(id))&&typeof dropped==='string'&&
    dropped===`${event.sourceGroupId}:${context?(event.trigger==='crosswind'?'crosswind':'cobble'):'cobble'}:${event.raceSecond}`&&
    (!context||['crosswind','cobble'].includes(event.trigger)),
    'split identity, timing, position or source membership is inconsistent')
    const weakIds=[...event.riderIds].sort(),scores=Object.fromEntries(parent.riderIds.map((id:string)=>[id,bk2CobbleScore(base,caps,id)]))
   const average=parent.riderIds.reduce((sum:number,id:string)=>sum+scores[id],0)/parent.riderIds.length
    const exposure=exposureAtRowEnd.get(parent)??{}
   const weatherFactor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,event.raceSecond).weather,event.kilometre).speedMultiplier
   const energy=Object.fromEntries(parent.riders.map((r:any)=>[r.riderId,r.energy]))
    const candidates=parent.riderIds.filter((id:string)=>average-scores[id]>=COBBLED_POLICY.separationMinimumSkillGap&&exposure[id]>=COBBLED_POLICY.separationExposureSeconds)
   const candidateFront=parent.riderIds.filter((id:string)=>!candidates.includes(id)).sort()
   const candidateFrontSpeed=candidateFront.length?bk2Physics(base,caps,candidateFront,energy,event.kilometre,event.raceSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed:0
   const cobbleWeak=candidates.filter((id:string)=>candidateFrontSpeed>bk2Physics(base,caps,[id],energy,event.kilometre,event.raceSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed+1e-10).sort()
   let expectedWeak=cobbleWeak
   if(context){
    expectedWeak=event.trigger==='crosswind'?weakIds:cobbleWeak
    bk2Fail(['crosswind','cobble'].includes(event.trigger),'unknown combined crosswind event type')
    // Stateful crosswind exposure, reset, cooldown, omitted-event and overlap
    // decisions are checked by auditCombinedCrosswindChronology below.
   }
   const frontIds=parent.riderIds.filter((id:string)=>!weakIds.includes(id)).sort()
   const frontSpeed=bk2Physics(base,caps,frontIds,energy,event.kilometre,event.raceSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
   const droppedSpeed=bk2Physics(base,caps,weakIds,energy,event.kilometre,event.raceSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
   const deficits=Object.fromEntries(weakIds.map((id:string)=>[id,frontSpeed-bk2Physics(base,caps,[id],energy,event.kilometre,event.raceSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed]))
   bk2Fail(eq(weakIds,expectedWeak)&&frontSpeed>droppedSpeed+1e-10&&eq(event.paceDeficitsKmh,deficits)&&
    close(event.frontConstrainedSpeedKmh,frontSpeed)&&close(event.droppedConstrainedSpeedKmh,droppedSpeed)&&
    (event.trigger==='crosswind'||surfaceAt(base.materialSegments,event.kilometre).surface!=='asphalt'),
    'independent cobble exposure, constrained cohort speeds or individual deficit evidence failed')
   const following=receipt.ticks.find((candidate:any)=>close(candidate.raceSecond,event.raceSecond))
   const frontOpen=following?.groups.find((g:any)=>g.groupId===event.frontGroupId),dropOpen=following?.groups.find((g:any)=>g.groupId===event.droppedGroupId)
   bk2Fail(frontOpen&&dropOpen&&close(frontOpen.fromKm,event.kilometre)&&close(dropOpen.fromKm,event.kilometre)&&
    eq([...frontOpen.riderIds,...dropOpen.riderIds].sort(),parent.riderIds.slice().sort()),'split must preserve a common physical position and complete membership')
  }
  bk2Fail(eq(tick.separations.slice().sort((a:any,b:any)=>a.raceSecond-b.raceSecond||a.sourceGroupId.localeCompare(b.sourceGroupId)),
   tick.groups.flatMap((row:any)=>row.splitAfter?[row.splitAfter]:[]).sort((a:any,b:any)=>a.raceSecond-b.raceSecond||a.sourceGroupId.localeCompare(b.sourceGroupId))),
   'separation event list does not exactly match the per-group split decisions')
   const independentChronology=auditBK2ChronologicalContactRows(activeState,tick.groups,tick.contacts,tick.raceSecond,
    tick.raceSecond+tick.elapsedSeconds,!!auditExtension)
    const contactSources=new Set<string>(),targetAliases=new Map<string,string>(),nextState=new Map<string,AuditGroup>(),
    chronologicalState=new Map(activeState),splitBySource=new Map<string,any>(),mergeLifecycle=new Map<string,{createdAt:number;consumedAt:number|null}>()
   const rowPositionAt=(row:any,absoluteSecond:number)=>{
    if(absoluteSecond<=row.fromSecond)return row.fromKm
    let remaining=Math.min(absoluteSecond,row.toSecond)-row.fromSecond
    for(const slice of row.slices){if(remaining<=slice.seconds+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,remaining)/3600;remaining-=slice.seconds}
    return row.toKm
   }
   const tickOpeningEnergy=Object.fromEntries([...activeState].flatMap(([,state])=>Object.entries(state.energy))) as Record<string,number>
   const tickCostByRider:Record<string,number>={}
   for(const row of tick.groups)for(const work of row.riders)tickCostByRider[work.riderId]=(tickCostByRider[work.riderId]??0)+work.uncappedCost
  for(const event of tick.separations){bk2Fail(!splitBySource.has(event.sourceGroupId),'multiple splits from one source group in a tick are unsupported');splitBySource.set(event.sourceGroupId,event)}
    const createdThisTick=new Set<string>()
    for(const event of tick.contacts){
     bk2Fail(allowSequentialContacts||acceptanceRun?.contactMode==='sequential'||acceptanceRun?.contactMode==='saturated'||
      !createdThisTick.has(event.followerGroupId)&&!createdThisTick.has(event.targetGroupId),
      'BK6/BK3 chronological contact reuse requires explicit sequential-contact admission')
    bk2Fail(chronologicalState.has(event.followerGroupId)&&chronologicalState.has(event.targetGroupId)&&event.followerGroupId!==event.targetGroupId&&
     !contactSources.has(event.followerGroupId)&&!contactSources.has(event.targetGroupId),
     'contact topology reuses an absent or already consumed chronological group')
    contactSources.add(event.followerGroupId);contactSources.add(event.targetGroupId)
    const followerState=chronologicalState.get(event.followerGroupId)!,targetState=chronologicalState.get(event.targetGroupId)!
   const followerRow=rowByGroup.get(event.followerGroupId),targetRow=rowByGroup.get(event.targetGroupId)
   const mergedRow=rowByGroup.get(event.mergedGroupId)
   const mergedRiders=mergedRow?.riders
    const resolveTarget=(value:string|null)=>{let id=value;const seen=new Set<string>();while(id&&targetAliases.has(id)){
     bk2Fail(!seen.has(id),'contact target alias graph contains a cycle');seen.add(id);id=targetAliases.get(id)??null}return id}
    bk2Fail(followerRow&&targetRow&&eq(followerRow.riderIds,followerState.riderIds)&&eq(targetRow.riderIds,targetState.riderIds)&&
     close(followerRow.fromSecond,mergeLifecycle.get(event.followerGroupId)?.createdAt??tick.raceSecond)&&
     close(targetRow.fromSecond,mergeLifecycle.get(event.targetGroupId)?.createdAt??tick.raceSecond)&&
     resolveTarget(followerState.targetGroupId)===event.targetGroupId,
     'contact source identity, creation time, membership or aliased pursuit target is stale')
    bk2Fail(close(followerRow.toSecond,event.atSecond)&&close(targetRow.toSecond,event.atSecond)&&
     close(followerRow.toKm,event.atKm)&&close(targetRow.toKm,event.atKm)&&
     eq(event.riderIds,[...followerState.riderIds,...targetState.riderIds].sort()),
     'contact sources do not terminate at the exact chronological contact state')
    for(const [row,state] of [[followerRow,followerState],[targetRow,targetState]] as const){
     bk2Fail(row.pursuitTargetGroupId===state.targetGroupId||resolveTarget(state.targetGroupId)===row.pursuitTargetGroupId,
      'contact source receipt has a stale target alias')
    }
   for(const id of event.riderIds){
    const prefixWork=[...followerRow.riders,...targetRow.riders].find((work:any)=>work.riderId===id)
    const suffixWork=mergedRow?.riders.find((work:any)=>work.riderId===id)
    const openingEnergy=followerState.energy[id]??targetState.energy[id]
    const prefixCost=prefixWork?.uncappedCost??NaN,suffixCost=suffixWork?.uncappedCost??0,totalUncapped=prefixCost+suffixCost
     const prefixTerminal=Math.max(0,openingEnergy-prefixCost),localTerminal=Math.max(0,prefixTerminal-suffixCost)
    bk2Fail(prefixWork&&close(prefixWork.openingEnergy,openingEnergy)&&close(prefixWork.energy,prefixTerminal),
     'contact prefix workload or capped intermediate reserve is not independently reconciled')
     if(suffixWork){
      bk2Fail(close(suffixWork.openingEnergy,prefixTerminal)&&close(suffixWork.energy,localTerminal),
       'merged suffix local energy does not continue from the contact-prefix reserve')
       const mergedConsumedLater=tick.contacts.some((later:any)=>later.followerGroupId===event.mergedGroupId||later.targetGroupId===event.mergedGroupId)
      if(!mergedConsumedLater){const tickTerminal=Math.max(0,(tickOpeningEnergy[id]??openingEnergy)-(tickCostByRider[id]??0))
       bk2Fail(close(suffixWork.tickOpeningEnergy,tickOpeningEnergy[id])&&close(suffixWork.tickUncappedCost,tickCostByRider[id])&&
        close(suffixWork.tickTerminalEnergy,tickTerminal)&&close(suffixWork.energy,tickTerminal),
        'finalized contact-tick workload, authoritative reserve or terminal energy is inconsistent')
      }
     }else bk2Fail(close(prefixTerminal,Math.max(0,openingEnergy-prefixCost)),
      'tick-boundary contact changed its prefix-only terminal reserve')
   }
   let targetAfterMerge:string|null=null
   const incidentPickup=!!auditExtension&&auditExtension.phase==='pickup'&&
    event.followerGroupId===auditExtension.affectedGroupId&&event.targetGroupId===auditExtension.helperGroupId
   const incidentRejoin=!!auditExtension&&auditExtension.phase==='pursuit'&&
    event.followerGroupId===auditExtension.affectedGroupId&&event.targetGroupId===auditExtension.parentGroupId
   if(incidentPickup)targetAfterMerge=auditExtension!.parentGroupId??null
   const fEnergy=Object.fromEntries(followerRow.riders.map((w:any)=>[w.riderId,w.energy]))
   const tEnergy=Object.fromEntries(targetRow.riders.map((w:any)=>[w.riderId,w.energy]))
      let position=event.atKm,energy={...fEnergy,...tEnergy},targetGroupId:string|null=targetAfterMerge
    const inherited=targetState.targetGroupId&&targetState.targetGroupId!==event.followerGroupId?targetState.targetGroupId:
     followerState.targetGroupId&&followerState.targetGroupId!==event.targetGroupId?followerState.targetGroupId:null
    if(!targetGroupId&&inherited){const resolved=resolveTarget(inherited),activeTarget=resolved?chronologicalState.get(resolved):undefined
     if(resolved&&activeTarget&&resolved!==event.mergedGroupId){const targetPath=rowByGroup.get(resolved)
      if(targetPath&&rowPositionAt(targetPath,event.atSecond)>event.atKm+1e-9)targetGroupId=resolved
     }
    }
   if(mergedRow){
     bk2Fail(close(mergedRow.fromSecond,event.atSecond)&&close(mergedRow.fromKm,event.atKm)&&
      eq(mergedRow.riderIds,event.riderIds)&&mergedRow.pursuitTargetGroupId===targetGroupId,
     'in-tick merged group has invalid opening membership, position or target '+JSON.stringify({event:event.mergedGroupId,
       target:mergedRow.pursuitTargetGroupId,expectedTarget:targetGroupId,phase:auditExtension?.phase,
      affected:auditExtension?.affectedGroupId,helper:auditExtension?.helperGroupId,parent:auditExtension?.parentGroupId}))
    for(const work of mergedRiders)bk2Fail(close(work.openingEnergy,energy[work.riderId]),'merged movement opening reserve differs from contact-prefix terminal reserve')
     energy=Object.fromEntries(mergedRiders.map((w:any)=>[w.riderId,w.openingEnergy]))
   }
   bk2Fail(!usedGroupIds.has(event.mergedGroupId),'merge reuses an existing group identifier');usedGroupIds.add(event.mergedGroupId)
   targetAliases.set(event.followerGroupId,event.mergedGroupId);targetAliases.set(event.targetGroupId,event.mergedGroupId)
    chronologicalState.delete(event.followerGroupId);chronologicalState.delete(event.targetGroupId)
    nextState.delete(event.followerGroupId);nextState.delete(event.targetGroupId)
    const consumedFollower=mergeLifecycle.get(event.followerGroupId),consumedTarget=mergeLifecycle.get(event.targetGroupId)
    if(consumedFollower)consumedFollower.consumedAt=event.atSecond
    if(consumedTarget)consumedTarget.consumedAt=event.atSecond
    mergeLifecycle.set(event.mergedGroupId,{createdAt:event.atSecond,consumedAt:null})
     createdThisTick.add(event.mergedGroupId)
    if(mergedRow?.finished){
     for(const id of event.riderIds){finishTimes[id]=mergedRow.toSecond;finishEnergy[id]=mergedRow.riders.find((work:any)=>work.riderId===id)?.tickTerminalEnergy??
      mergedRow.riders.find((work:any)=>work.riderId===id)?.energy}
    }else{
     const nextPosition=mergedRow?.toKm??position
     const nextEnergy=mergedRow?Object.fromEntries(mergedRiders.map((w:any)=>[w.riderId,w.tickTerminalEnergy??w.energy])):energy
     const state={riderIds:event.riderIds.slice().sort(),position:nextPosition,energy:nextEnergy,targetGroupId,finished:false}
     nextState.set(event.mergedGroupId,state)
     chronologicalState.set(event.mergedGroupId,{riderIds:event.riderIds.slice().sort(),position,energy,targetGroupId,finished:false})
    }
   if(incidentPickup){
    const expected={kind:'helper_pickup',incidentId:auditExtension!.card.incidentId,raceSecond:event.atSecond,kilometre:event.atKm,
     affectedGroupId:event.followerGroupId,helperGroupId:event.targetGroupId,mergedGroupId:event.mergedGroupId,riderIds:event.riderIds}
    bk2Fail(eq(tick.incidentEvents?.filter((x:any)=>x.kind==='helper_pickup'),[expected]),'helper pickup event does not match the independently solved contact')
    auditExtension!.phase='pursuit';auditExtension!.affectedGroupId=event.mergedGroupId
   }else if(incidentRejoin){
    const expected={kind:'parent_rejoin',incidentId:auditExtension!.card.incidentId,raceSecond:event.atSecond,kilometre:event.atKm,
     affectedGroupId:event.followerGroupId,parentGroupId:event.targetGroupId,mergedGroupId:event.mergedGroupId,riderIds:event.riderIds}
    bk2Fail(eq(tick.incidentEvents?.filter((x:any)=>x.kind==='parent_rejoin'),[expected]),'parent rejoin event does not match the independently solved contact')
    auditExtension!.phase='complete';auditExtension!.affectedGroupId=event.mergedGroupId
   }
  }
   for(const [groupId,lifecycle] of mergeLifecycle){
    const row=rowByGroup.get(groupId),createdEvent=tick.contacts.find((event:any)=>event.mergedGroupId===groupId)
    bk2Fail(!!createdEvent&&close(createdEvent.atSecond,lifecycle.createdAt),'merged identity has no exact chronological creation event')
    if(lifecycle.consumedAt!==null){
     bk2Fail(row&&close(row.fromSecond,lifecycle.createdAt)&&close(row.toSecond,lifecycle.consumedAt)&&
      !nextState.has(groupId)&&contactSources.has(groupId),
      'consumed intermediate merge has incorrect movement end or leaked into the next-tick topology')
    }else if(row){
     bk2Fail(close(row.fromSecond,lifecycle.createdAt)&&(row.finished?
      row.riderIds.every((id:string)=>close(finishTimes[id],row.toSecond)):nextState.has(groupId)),
      'surviving merged path has incorrect creation or terminal topology state')
    }else{
     bk2Fail(close(lifecycle.createdAt,tick.raceSecond+tick.elapsedSeconds)&&nextState.has(groupId),
      'a merge without an in-tick suffix must occur exactly at tick end and survive next tick')
    }
   }
  for(const [groupId,state] of activeState){
   if(contactSources.has(groupId))continue
   const row=rowByGroup.get(groupId),split=splitBySource.get(groupId),energy=Object.fromEntries(row.riders.map((w:any)=>[w.riderId,w.energy]))
   if(split){
    bk2Fail(row.splitAfter&&eq(row.splitAfter,split),'source row split witness differs from the event summary')
    const droppedId=split.droppedGroupId,frontId=split.frontGroupId,frontMembers=row.riderIds.filter((id:string)=>!split.riderIds.includes(id)).sort(),dropMembers=split.riderIds.slice().sort()
    bk2Fail(frontId===groupId&&frontMembers.length>0&&dropMembers.length>0&&new Set(dropMembers).size===dropMembers.length&&
     dropMembers.every((id:string)=>row.riderIds.includes(id))&&!usedGroupIds.has(droppedId),
     'split front/dropped membership or generated group identifier is invalid')
    usedGroupIds.add(droppedId)
    nextState.set(frontId,{riderIds:frontMembers,position:row.toKm,energy:Object.fromEntries(frontMembers.map((id:string)=>[id,energy[id]])),
     targetGroupId:row.pursuitTargetGroupId,finished:false})
    nextState.set(droppedId,{riderIds:dropMembers,position:row.toKm,energy:Object.fromEntries(dropMembers.map((id:string)=>[id,energy[id]])),
     targetGroupId:frontId,finished:false})
   }else{
    bk2Fail(!row.splitAfter,'unlisted split is present in a group row')
    if(row.finished){for(const id of row.riderIds){finishTimes[id]=row.toSecond;finishEnergy[id]=energy[id]}}
    else nextState.set(groupId,{riderIds:row.riderIds.slice(),position:row.toKm,energy,targetGroupId:row.pursuitTargetGroupId,finished:false})
   }
  }
  for(const [groupId,state] of nextState){
   let target=state.targetGroupId
   while(target&&targetAliases.has(target))target=targetAliases.get(target)??null
   if(target===groupId||!nextState.has(target??''))target=null
   state.targetGroupId=target
  }
  const nextMembers=[...nextState.values()].flatMap(state=>state.riderIds)
  bk2Fail(new Set(nextMembers).size===nextMembers.length&&new Set([...nextMembers,...Object.keys(finishTimes),...withdrawnIds]).size===allRiders.size&&
   new Set([...nextMembers,...Object.keys(finishTimes),...withdrawnIds]).size===nextMembers.length+Object.keys(finishTimes).length+withdrawnIds.size&&
    nextState.size<=topology.maximumGroups,
    `post-event active topology does not conserve each unfinished rider exactly once within the supported group limit (next=${JSON.stringify(nextMembers)}; finishes=${JSON.stringify(Object.keys(finishTimes))}; withdrawals=${JSON.stringify([...withdrawnIds])}; all=${allRiders.size})`)
   for(const riderId of new Set(openingRiderIds)){
    const expected=Math.max(0,(tickOpeningEnergy[riderId]??0)-(tickCostByRider[riderId]??0))
    const owner=[...nextState.values()].find(state=>state.riderIds.includes(riderId))
    const actual=owner?owner.energy[riderId]:finishEnergy[riderId]
    bk2Fail(Number.isFinite(actual)&&close(actual,expected),
     'chronological tick workload does not reconcile with its opening reserve and finalized active or finished state')
    const riderRows=tick.groups.filter((row:any)=>row.riderIds.includes(riderId)).sort((a:any,b:any)=>a.toSecond-b.toSecond)
    const finalWork=riderRows.at(-1)?.riders.find((work:any)=>work.riderId===riderId)
    if(contactSources.has(riderRows.at(-1)?.groupId)&&!close(riderRows.at(-1)?.toSecond,tick.raceSecond+tick.elapsedSeconds)){
     bk2Fail(finalWork&&close(finalWork.tickOpeningEnergy,tickOpeningEnergy[riderId])&&
      close(finalWork.tickUncappedCost,tickCostByRider[riderId]??0)&&close(finalWork.tickTerminalEnergy,expected),
      'final chronological contact suffix omits the cumulative rider workload or authoritative terminal reserve')
    }
   }
    for(const record of tickCommands){
    const owner=[...nextState.entries()].find(([,state])=>state.riderIds.includes(record.riderId))
    const terminalRow=tick.groups.filter((row:any)=>row.riderIds.includes(record.riderId)).sort((a:any,b:any)=>a.toSecond-b.toSecond).at(-1)
    const groupId=owner?.[0]??terminalRow?.groupId,groupState=owner?.[1]
    const after={tick:tickIndex,groupId,riderIds:(groupState?.riderIds??terminalRow?.riderIds??[]).slice().sort(),
     positionKm:groupState?.position??e.stage.distanceKm,energy:groupState?.energy[record.riderId]??finishEnergy[record.riderId],
     targetGroupId:groupState?.targetGroupId??null}
      const commandBefore=record.outcome.before,energyEffect=record.outcome.effects.find(effect=>effect.kind==='energy'),movementEffect=record.outcome.effects.find(effect=>effect.kind==='movement_speed'),expectedMovement=expectedMovementByCommand.get(record.commandId)
      bk2Fail(!!groupId&&eq(record.outcome.after,after)&&record.outcome.effects.length===(expectedMovement?2:1)&&energyEffect&&
      (expectedMovement?eq(movementEffect,expectedMovement):movementEffect===undefined)&&
      !!commandBefore&&eq(energyEffect.riderIds,[record.riderId])&&energyEffect.before===commandBefore.energy&&energyEffect.after===after.energy&&
      after.energy<commandBefore.energy,
     'command post-state or energy effect differs from the independently reconstructed tick terminal')
   }
   const observedTickEnd=Math.max(...tick.groups.map((row:any)=>row.toSecond))
  bk2Fail(close(tick.elapsedSeconds,observedTickEnd-tick.raceSecond),'world tick duration does not match the latest actual movement boundary')
  if(nextState.size>0)bk2Fail(close(tick.elapsedSeconds,e.stage.settings.tickSeconds),
   'world tick ended prematurely while an unfinished group remained active')
  for(const [groupId,state] of nextState){
   if(state.targetGroupId){const target=nextState.get(state.targetGroupId)!
    bk2Fail(target.position>=state.position-1e-9,'pursuit target is behind its active group')
    const seen=new Set<string>([groupId]);let cursor:AuditGroup|undefined=state
    while(cursor?.targetGroupId){bk2Fail(!seen.has(cursor.targetGroupId),'pursuit target graph contains a cycle');seen.add(cursor.targetGroupId);cursor=nextState.get(cursor.targetGroupId)}
   }
  }
   for(const groupId of independentChronology.created.keys()){
    if(independentChronology.consumedAt.has(groupId))bk2Fail(!nextState.has(groupId),
     'independent BK2 chronology found a consumed intermediate identity in final topology')
    else if(!independentChronology.finished.has(groupId)){
     const independentlyFinal=independentChronology.active.get(groupId),runnerFinal=nextState.get(groupId)
     bk2Fail(!!independentlyFinal&&!!runnerFinal&&eq(independentlyFinal.riderIds,runnerFinal.riderIds)&&
      close(independentlyFinal.position,runnerFinal.position)&&eq(independentlyFinal.energy,runnerFinal.energy)&&
      independentlyFinal.targetGroupId===runnerFinal.targetGroupId,
      'runner next-tick merge state differs from independent chronological receipt reconstruction')
    }
   }
  activeState=nextState
  bk2Fail(tick.contacts.length<=topology.maximumContactsPerTick,'contact chronology exceeds the supported per-tick topology')
  for(const id of tick.separations.flatMap((s:any)=>s.riderIds))bk2Fail(allRiders.has(id),'split contains unknown rider')
  priorSecond+=tick.elapsedSeconds
 }
 if(auditedLifecycle){const terminalEvents=(receipt.riderLifecycle!.events as readonly any[]).filter(event=>event.tickIndex===receipt.ticks.length+1)
  if(terminalEvents.length)auditedLifecycle=applyBK6RiderLifecycleBoundary(auditedLifecycle,{tickIndex:receipt.ticks.length+1,
   raceSecond:receipt.ticks.at(-1)!.raceSecond+receipt.ticks.at(-1)!.elapsedSeconds,
   transitions:terminalEvents.map(event=>({eventId:event.eventId,riderId:event.riderId,toStatus:event.toStatus,reason:event.reason}))})
  bk2Fail(eq(auditedLifecycle,receipt.riderLifecycle),'BK2 audit independently reconstructed a different final lifecycle ledger')}
 bk2Fail(activeState.size===0&&Object.keys(finishTimes).length+withdrawnIds.size===allRiders.size,
  'race ended with active groups or missing finish/withdrawal terminal states')
 for(const id of allIds){
  const ranges=fullPaths.get(id)?.slice().sort((a,b)=>a[0]-b[0])??[]
  const withdrawn=lifecycleAudit?.withdrawalsByRider[id]
  bk2Fail((ranges.length>0&&close(ranges[0][0],0)||!!withdrawn&&withdrawn.tickIndex===1&&ranges.length===0),
   'rider history is absent or does not begin at the common start')
  for(let i=1;i<ranges.length;i++)bk2Fail(close(ranges[i-1][1],ranges[i][0]),'rider history has a gap or duplicate chronological workload')
  if(withdrawn)bk2Fail(!finishTimes[id]&&(!ranges.length||close(ranges.at(-1)![1],withdrawn.raceSecond)),
   'withdrawn rider movement continues after the independently verified withdrawal boundary')
  else bk2Fail(close(ranges.at(-1)![1],finishTimes[id]),'rider history does not terminate at the recorded physical finish')
 }
 const finishIds=allIds.filter(riderId=>!withdrawnIds.has(riderId))
 const auditedClassification=finishIds.map(riderId=>({riderId,finishTimeSeconds:finishTimes[riderId],energy:finishEnergy[riderId],rank:0}))
  .sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((row,index)=>({...row,rank:index+1}))
  const classificationMatches=eq(receipt.classification,auditedClassification),classificationHashMatches=receipt.classificationSha256===deterministicHashValue(auditedClassification)
 const auditedTerminal=Object.fromEntries(allIds.map(id=>[id,withdrawnEnergyByRider[id]??finishEnergy[id]]))
 const terminalMatches=eq(receipt.terminalEnergy,auditedTerminal)
 const classificationMismatch=receipt.classification.findIndex((row,index)=>!eq(row,auditedClassification[index]))
 bk2Fail(classificationMatches&&classificationHashMatches&&terminalMatches,
  `final classification or terminal reserve does not follow audited rider paths (rows=${classificationMatches}; hash=${classificationHashMatches}; terminal=${terminalMatches}; mismatch=${classificationMismatch}; actual=${JSON.stringify(receipt.classification[classificationMismatch])}; expected=${JSON.stringify(auditedClassification[classificationMismatch])})`)
    if(!outerDigestBound){const replay=runCombinedGroupPursuitCore(e,context,extension?{...extension,started:false,phase:'pending',affectedGroupId:undefined,
     helperGroupId:undefined,parentGroupId:undefined,repairUntil:undefined,helperReleased:false,events:[]}:undefined,topology,
      compactWorkloadRefs,acceptanceRun,allowSequentialContacts)
   bk2Fail(eq(receipt,replay),'independent topology, movement, contact, workload or classification replay differs')}
 return true
}
 type BK3ChronologyState={riderIds:string[];position:number;energy:Record<string,number>;targetGroupId:string|null;
  crosswindExposure:Record<string,number>;cobbleExposure:Record<string,number>}
 /** Independent receipt-only reconstruction of exposure and pursuit state through chronological group creation.
  * This deliberately consumes receipt rows and events; it never invokes the production contact scheduler. */
 function auditBK3ChronologicalExposureRows(opening:ReadonlyMap<string,BK3ChronologyState>,rows:readonly any[],contacts:readonly any[],
  weather:DynamicRaceWeather,context:BK3Context,tickStart:number,tickEnd:number,stageDistance:number,maximumGroups:number){
  const rowById=new Map<string,any>(),active=new Map([...opening].map(([id,state])=>[id,{...state,riderIds:[...state.riderIds],
   energy:{...state.energy},crosswindExposure:{...state.crosswindExposure},cobbleExposure:{...state.cobbleExposure}}])),
   history=new Map([...opening].map(([id,state])=>[id,{...state,riderIds:[...state.riderIds],targetGroupId:state.targetGroupId}])),
   aliases=new Map<string,string>(),createdAt=new Map([...opening.keys()].map(id=>[id,tickStart])),
   endById=new Map<string,{crosswindExposure:Record<string,number>;cobbleExposure:Record<string,number>}>(),
   expectedEligibility=new Map<any,BK2PursuitEligibility>(),expectedMergedTarget=new Map<any,string|null>(),
   expectedMergedEligibility=new Map<any,BK2PursuitEligibility|null>(),consumed=new Set<string>()
  for(const row of rows){bk2Fail(!rowById.has(row.groupId),'BK3 chronology audit found duplicate group-segment identity');rowById.set(row.groupId,row)}
  const advance=(row:any,start:BK3ChronologyState)=>{
   const cross={...start.crosswindExposure},cobble={...start.cobbleExposure};let second=row.fromSecond
   for(const slice of row.slices){
    bk2Fail(close(slice.weather?.fromSecond,second)&&close(slice.weather?.toSecond,second+slice.seconds),
     'BK3 chronology audit found a malformed absolute weather interval')
    const positions=slice.echelonFormation?.positions
    const positionByRider=new Map<string,any>(positions?.map((position:any)=>[position.riderId,position])??[])
    bk2Fail(positionByRider.size===row.riderIds.length&&row.riderIds.every((id:string)=>positionByRider.has(id)),
     'BK3 chronology audit requires complete formation and shelter witnesses for each active rider')
    const shelter=Object.fromEntries(row.riderIds.map((id:string)=>[id,positionByRider.get(id)?.shelterEnergyMultiplier]))
    bk2Fail(eq(slice.echelonShelterMultiplierByRider,shelter)&&Object.values(shelter).every((factor:any)=>Number.isFinite(factor)&&factor>0&&factor<=1),
     'BK3 chronology audit found an incorrect per-rider aerodynamic shelter factor')
    const source=sourceWeatherAt(weather,slice.weather.fromSecond).weather
    for(const id of row.riderIds){
     const position=positionByRider.get(id),independentWind=calculateDirectionalWindEffects(weatherAtCourseKm(source,slice.fromKm))
     bk2Fail(close(position.lateralFromRightKmh,independentWind.lateralFromRightKmh),
      'BK3 chronology audit found a forged local wind or shelter-position witness')
     const exposed=Math.abs(independentWind.lateralFromRightKmh)>=context.crosswindPolicy.minimumLateralWindKmh
     cross[id]=exposed?cross[id]+slice.seconds*position.exposureRate:
      Math.max(0,cross[id]-slice.seconds*context.crosswindPolicy.belowThresholdRecoverySecondsPerSecond)
     cobble[id]=slice.materialSurface==='asphalt'?0:cobble[id]+slice.seconds
    }
    second=slice.weather.toSecond
   }
   bk2Fail(close(second,row.toSecond)&&eq(row.crosswindExposureAfterByRider,cross),
    'BK3 chronology audit found forged per-rider crosswind or cobble exposure')
   return {crosswindExposure:cross,cobbleExposure:cobble}
  }
  const resolve=(value:string|null)=>{let id=value;const seen=new Set<string>();while(id&&aliases.has(id)){
   bk2Fail(!seen.has(id),'BK3 chronology audit found a pursuit-alias cycle');seen.add(id);id=aliases.get(id)??null}return id}
  const positionAt=(id:string,second:number)=>{const row=rowById.get(id);if(!row)return active.get(id)?.position??NaN
   if(second<=row.fromSecond)return row.fromKm
   let left=Math.min(second,row.toSecond)-row.fromSecond
   for(const slice of row.slices){if(left<=slice.seconds+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,left)/3600;left-=slice.seconds}
   return row.toKm
  }
  for(const [id,state] of active){const row=rowById.get(id)
   bk2Fail(row&&close(row.fromSecond,tickStart)&&close(row.fromKm,state.position)&&eq(row.riderIds,state.riderIds),
    'BK3 chronology opening group does not match reconstructed state')
   endById.set(id,advance(row,state))
  }
  const ordered=contacts.slice().sort((a:any,b:any)=>a.atSecond-b.atSecond||a.followerGroupId.localeCompare(b.followerGroupId)||a.targetGroupId.localeCompare(b.targetGroupId))
  bk2Fail(eq(contacts,ordered),'BK3 chronology audit found reordered contacts')
  let prior=tickStart-1e-8
  for(const contact of contacts){
   bk2Fail(Number.isFinite(contact.atSecond)&&contact.atSecond>=prior&&contact.atSecond<=tickEnd+1e-8&&contact.atKm<stageDistance-1e-9,
    'BK3 chronology audit found an invalid absolute contact timestamp');prior=contact.atSecond
   const follower=active.get(contact.followerGroupId),target=active.get(contact.targetGroupId),followerRow=rowById.get(contact.followerGroupId),
    targetRow=rowById.get(contact.targetGroupId)
   bk2Fail(follower&&target&&followerRow&&targetRow&&!consumed.has(contact.followerGroupId)&&!consumed.has(contact.targetGroupId)&&
    eq(follower.riderIds,followerRow.riderIds)&&eq(target.riderIds,targetRow.riderIds)&&
    followerRow.splitAfter==null&&targetRow.splitAfter==null,
    'BK3 chronology contact uses a missing, consumed or stale group identity')
   const evaluatedAt=createdAt.get(contact.followerGroupId)??tickStart,eligibilityTarget=follower.targetGroupId,
    followerTarget=resolve(eligibilityTarget),targetAtCreation=eligibilityTarget?history.get(eligibilityTarget):undefined
   bk2Fail(followerTarget===contact.targetGroupId,'BK3 chronology pursuit target does not resolve through current aliases')
   const local=calculateDirectionalWindEffects(weatherAtCourseKm(sourceWeatherAt(weather,evaluatedAt).weather,
    positionAt(contact.followerGroupId,evaluatedAt))).crosswindKmh
   const targetPosition=eligibilityTarget?positionAt(eligibilityTarget,evaluatedAt):NaN,
    targetHasTarget=targetAtCreation?.targetGroupId!==null&&targetAtCreation?.targetGroupId!==undefined
   const reason:BK2PursuitEligibility['reason']=!eligibilityTarget?'no_target':!targetAtCreation?'target_missing':
    targetPosition<=positionAt(contact.followerGroupId,evaluatedAt)+1e-9?'target_not_ahead':
    targetHasTarget?'target_not_front':local<=context.crosswindPolicy.pursuitWindKmh?'weakening_wind':'strong_crosswind'
   const eligibility:BK2PursuitEligibility={evaluatedAtSecond:evaluatedAt,targetGroupId:eligibilityTarget,localCrosswindKmh:eligibilityTarget?local:null,
    thresholdKmh:context.crosswindPolicy.pursuitWindKmh,eligible:reason==='weakening_wind',reason}
   bk2Fail(eq(contact.pursuitEligibility,eligibility)&&contact.contactKind===
    (eligibility.eligible?'eligible_pursuit_rejoin':'incidental_physical_contact'),
    'BK3 chronology pursuit eligibility differs at the group creation time and absolute weather snapshot')
   expectedEligibility.set(contact,eligibility)
   const aliasesAtMerge=new Map(aliases);aliasesAtMerge.set(contact.followerGroupId,contact.mergedGroupId);aliasesAtMerge.set(contact.targetGroupId,contact.mergedGroupId)
   const resolveAtMerge=(value:string|null)=>{let id=value;const seen=new Set<string>();while(id&&aliasesAtMerge.has(id)){
    bk2Fail(!seen.has(id),'BK3 chronology merge target aliases contain a cycle');seen.add(id);id=aliasesAtMerge.get(id)??null}return id}
   let inherited=target.targetGroupId&&target.targetGroupId!==contact.followerGroupId?target.targetGroupId:
    follower.targetGroupId&&follower.targetGroupId!==contact.targetGroupId?follower.targetGroupId:null
   inherited=resolveAtMerge(inherited)
   const targetPositionAfter=inherited?positionAt(inherited,contact.atSecond):NaN
   if(!inherited||consumed.has(inherited)||inherited===contact.followerGroupId||inherited===contact.targetGroupId||
    targetPositionAfter<=contact.atKm+1e-9)inherited=null
   expectedMergedTarget.set(contact,inherited)
   const joinedCross={...endById.get(contact.followerGroupId)!.crosswindExposure,...endById.get(contact.targetGroupId)!.crosswindExposure}
   const joinedCobble={...endById.get(contact.followerGroupId)!.cobbleExposure,...endById.get(contact.targetGroupId)!.cobbleExposure}
   const mergedRow=rowById.get(contact.mergedGroupId)
   if(mergedRow){
    const laterContact=contacts.find((candidate:any)=>candidate.followerGroupId===contact.mergedGroupId||candidate.targetGroupId===contact.mergedGroupId)
    let mergedEligibility:BK2PursuitEligibility|null=null
    if(laterContact){
     if(!inherited)mergedEligibility={evaluatedAtSecond:contact.atSecond,targetGroupId:null,localCrosswindKmh:null,
      thresholdKmh:context.crosswindPolicy.pursuitWindKmh,eligible:false,reason:'no_target'}
     else{
      const mergedLocal=calculateDirectionalWindEffects(weatherAtCourseKm(sourceWeatherAt(weather,contact.atSecond).weather,contact.atKm)).crosswindKmh,
       inheritedTarget=active.get(inherited),targetInFront=resolve(inheritedTarget?.targetGroupId??null)===null,
       targetAhead=positionAt(inherited,contact.atSecond)>contact.atKm+1e-9,
       mergedReason:BK2PursuitEligibility['reason']=!targetAhead?'target_not_ahead':!targetInFront?'target_not_front':
        mergedLocal<=context.crosswindPolicy.pursuitWindKmh?'weakening_wind':'strong_crosswind'
      mergedEligibility={evaluatedAtSecond:contact.atSecond,targetGroupId:inherited,localCrosswindKmh:mergedLocal,
       thresholdKmh:context.crosswindPolicy.pursuitWindKmh,eligible:mergedReason==='weakening_wind',reason:mergedReason}
     }
    }
    expectedMergedEligibility.set(contact,mergedEligibility)
    bk2Fail(close(mergedRow.fromSecond,contact.atSecond)&&close(mergedRow.fromKm,contact.atKm)&&
     eq(mergedRow.pursuitEligibility,mergedEligibility)&&mergedRow.crosswindCooldownUntilSecond===0&&
     mergedRow.pursuitTargetGroupId===inherited&&eq(mergedRow.riderIds,contact.riderIds)&&mergedRow.splitAfter==null,
     'BK3 chronology merged row has invalid creation-time eligibility, target, membership or cooldown state')
   }else bk2Fail(close(contact.atSecond,tickEnd),'BK3 chronology missing merged movement before tick end')
   active.delete(contact.followerGroupId);active.delete(contact.targetGroupId);consumed.add(contact.followerGroupId);consumed.add(contact.targetGroupId)
   aliases.set(contact.followerGroupId,contact.mergedGroupId);aliases.set(contact.targetGroupId,contact.mergedGroupId)
   createdAt.set(contact.mergedGroupId,contact.atSecond)
   if(mergedRow){
    const mergedStart:BK3ChronologyState={riderIds:[...contact.riderIds],position:contact.atKm,
     energy:Object.fromEntries(mergedRow.riders.map((work:any)=>[work.riderId,work.openingEnergy])),targetGroupId:inherited,
     crosswindExposure:joinedCross,cobbleExposure:joinedCobble}
    history.set(contact.mergedGroupId,{...mergedStart,riderIds:[...mergedStart.riderIds],targetGroupId:inherited})
    active.set(contact.mergedGroupId,mergedStart)
    endById.set(contact.mergedGroupId,advance(mergedRow,mergedStart))
   }
  }
  bk2Fail(active.size<=maximumGroups,'BK3 chronology active topology exceeds the supported bound')
  return {endById,expectedEligibility,expectedMergedTarget,expectedMergedEligibility,active,aliases,createdAt}
 }
  function auditCombinedCrosswindChronology(e:CombinedCrosswindEchelonEvidence,r:CombinedCrosswindEchelonReceipt,context:BK3Context,extension?:BK4Runtime,
   topology:BK2Topology=BK2_LEGACY_TOPOLOGY,acceptanceRun?:BK6AcceptanceRun,allowSequentialContacts=false){
 const {initial,weather,caps,base}=validateBK2(bk3AsBK2(e),topology),ids=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort()
  type State=BK3ChronologyState
  bk2Fail(!acceptanceRun||topology===BK6_TOPOLOGY&&!extension,'BK3 controlled opening state is restricted to the test-only BK6 race path')
  bk2Fail(!allowSequentialContacts||topology===BK6_TOPOLOGY&&!extension,
   'BK3 sequential chronology is restricted to explicit offline BK6 execution')
  const controlledGroups=acceptanceRun?validateBK6AcceptanceGroups(acceptanceRun.openingGroups,acceptanceRun.contactMode,ids,initial.riders,e.stage.distanceKm):null
  const openingGroups:BK2Group[]=controlledGroups??[{groupId:'g0',riderIds:ids,position:0,energy:Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])),
   exposure:Object.fromEntries(ids.map(id=>[id,0])),crosswindExposure:Object.fromEntries(ids.map(id=>[id,0])),targetGroupId:null,finished:false}]
  let states=new Map<string,State>(openingGroups.map(group=>[group.groupId,{riderIds:group.riderIds.slice(),position:group.position,energy:{...group.energy},
   targetGroupId:group.targetGroupId,crosswindExposure:{...(group.crosswindExposure??Object.fromEntries(group.riderIds.map(id=>[id,0])))},
   cobbleExposure:{...group.exposure}}]))
 const cooldowns=new Map<string,number>()
 const same=(a:unknown,b:unknown)=>eq(a,b)
 const advance=(row:any,start:State)=>{
  const cross={...start.crosswindExposure},cobble={...start.cobbleExposure}
   for(const slice of row.slices){
    const positions=slice.echelonFormation?.positions
    const positionByRider=new Map<string,any>(positions?.map((position:any)=>[position.riderId,position])??[])
    for(const id of row.riderIds){
    const position=positionByRider.get(id)
   bk2Fail(position,'crosswind exposure audit requires every rider slot at every movement slice')
   const source=sourceWeatherAt(weather,slice.weather.fromSecond).weather
   const independentWind=calculateDirectionalWindEffects(weatherAtCourseKm(source,slice.fromKm))
   bk2Fail(close(position.lateralFromRightKmh,independentWind.lateralFromRightKmh),'slot exposure wind was not independently reconstructed')
   const exposed=Math.abs(independentWind.lateralFromRightKmh)>=context.crosswindPolicy.minimumLateralWindKmh
   cross[id]=exposed?cross[id]+slice.seconds*position.exposureRate:
    Math.max(0,cross[id]-slice.seconds*context.crosswindPolicy.belowThresholdRecoverySecondsPerSecond)
   cobble[id]=slice.materialSurface==='asphalt'?0:cobble[id]+slice.seconds
   }
   }
   bk2Fail(same(row.crosswindExposureAfterByRider,cross),'independent per-rider crosswind exposure/recovery/reset witness differs')
  return {crosswindExposure:cross,cobbleExposure:cobble}
 }
  for(const [tickIndex,tick] of r.ticks.entries()){
   if(context.tacticalRuntime)context.tacticalRuntime.activeEffortByRider=Object.fromEntries(
    (context.tacticalRuntime.scheduledForReplay??[]).filter(record=>record.applicationTick===tickIndex)
     .map(record=>[record.riderId,context.tacticalRuntime!.model.multiplier]))
  if(e.riderLifecycleVersion){
   const boundaryEvents=r.riderLifecycle?.events.filter(event=>event.tickIndex===tickIndex+1&&event.toStatus==='withdrawn')??[]
   const witnesses=r.withdrawalEvents??[]
   for(const event of boundaryEvents){
    const witness=witnesses.find((row:any)=>row.eventId===event.eventId),owner=[...states.entries()].find(([,state])=>state.riderIds.includes(event.riderId))
    bk2Fail(!!witness&&!!owner&&owner[0]===witness.groupId&&witness.tickIndex===event.tickIndex&&
     witness.riderId===event.riderId&&witness.raceSecond===tick.raceSecond&&witness.reason===event.reason&&
     witness.positionKm===owner[1].position&&witness.energy===owner[1].energy[event.riderId],
     'independent BK3 chronology cannot reconcile withdrawal membership, position, energy or timestamp')
    const [groupId,state]=owner
    state.riderIds=state.riderIds.filter(id=>id!==event.riderId);delete state.energy[event.riderId]
    delete state.crosswindExposure[event.riderId];delete state.cobbleExposure[event.riderId]
    if(state.riderIds.length===0){states.delete(groupId);cooldowns.delete(groupId);for(const survivor of states.values())
     if(survivor.targetGroupId===groupId)survivor.targetGroupId=null}
   }
  }
  const expectedIncidentEvents:any[]=[]
  if(extension?.phase==='pending'&&tick.raceSecond>extension.card.onsetSecond)
   bk2Fail(false,'independent crosswind chronology did not observe the scheduled incident onset')
  if(extension?.phase==='pending'&&tick.raceSecond===extension.card.onsetSecond){
   bk2Fail(states.size===1,'incident onset must split the independently reconstructed common-start group')
   const [sourceId,source]=[...states.entries()][0],card=extension.card,helper=card.helperRiderId
   const minimumSourceSize=topology===BK2_LEGACY_TOPOLOGY?3:(helper?3:2)
   bk2Fail(source.riderIds.includes(card.riderId)&&(!helper||source.riderIds.includes(helper))&&source.riderIds.length>=minimumSourceSize,
    'incident source or helper is absent from the independently reconstructed active group')
   const affectedGroupId=`incident:${card.incidentId}:rider`,helperGroupId=helper?`incident:${card.incidentId}:helper`:null
   const energyBefore=source.energy[card.riderId],energyAfter=Math.max(0,energyBefore-card.energyLossPoints)
   const parentIds=source.riderIds.filter(id=>id!==card.riderId&&id!==helper)
   bk2Fail(parentIds.length>0&&!states.has(affectedGroupId)&&(!helperGroupId||!states.has(helperGroupId)),
    'incident transition would empty the parent or reuse an incident group identity')
   const parentCross=Object.fromEntries(parentIds.map(id=>[id,source.crosswindExposure[id]]))
   const parentCobble=Object.fromEntries(parentIds.map(id=>[id,source.cobbleExposure[id]]))
   states.set(sourceId,{...source,riderIds:parentIds,energy:Object.fromEntries(parentIds.map(id=>[id,source.energy[id]])),
    crosswindExposure:parentCross,cobbleExposure:parentCobble})
   states.set(affectedGroupId,{riderIds:[card.riderId],position:source.position,energy:{[card.riderId]:energyAfter},targetGroupId:null,
    crosswindExposure:{[card.riderId]:source.crosswindExposure[card.riderId]},cobbleExposure:{[card.riderId]:source.cobbleExposure[card.riderId]}})
   if(helper)states.set(helperGroupId!,{riderIds:[helper],position:source.position,energy:{[helper]:source.energy[helper]},targetGroupId:null,
    crosswindExposure:{[helper]:source.crosswindExposure[helper]},cobbleExposure:{[helper]:source.cobbleExposure[helper]}})
   extension.started=true;extension.phase='repair';extension.affectedGroupId=affectedGroupId;extension.helperGroupId=helperGroupId
   extension.parentGroupId=sourceId;extension.repairUntil=card.onsetSecond+card.repairSeconds
   expectedIncidentEvents.push({kind:'incident_onset',incidentId:card.incidentId,raceSecond:tick.raceSecond,kilometre:source.position,
    sourceGroupId:sourceId,affectedGroupId,helperGroupId,riderId:card.riderId,helperRiderId:helper,
    energyBefore,energyLossPoints:card.energyLossPoints,energyAfter,repairUntilSecond:extension.repairUntil})
   }
  if(extension?.phase==='repair'&&tick.raceSecond>extension.repairUntil!)
   bk2Fail(false,'independent crosswind chronology skipped the exact scheduled repair boundary')
  if(extension?.phase==='repair'&&tick.raceSecond===extension.repairUntil){
   const affected=states.get(extension.affectedGroupId!)
   bk2Fail(affected,'repaired rider disappeared from the independently reconstructed incident state')
   extension.phase=extension.helperGroupId?'pickup':'pursuit'
   affected.targetGroupId=extension.helperGroupId??extension.parentGroupId??null
   expectedIncidentEvents.push({kind:'repair_complete',incidentId:extension.card.incidentId,raceSecond:tick.raceSecond,
    kilometre:affected.position,affectedGroupId:extension.affectedGroupId,helperGroupId:extension.helperGroupId??null,
    targetGroupId:affected.targetGroupId})
  }
   bk2Fail(states.size<=topology.maximumGroups,'crosswind audit state exceeds the admitted group bound')
  bk2Fail(same(tick.separations,tick.groups.flatMap((row:any)=>row.splitAfter?[row.splitAfter]:[])),
   'independent crosswind chronology detected an omitted or duplicated split event')
  const openingRows=tick.groups.filter((row:any)=>close(row.fromSecond,tick.raceSecond))
  const rowById=new Map<string,any>(tick.groups.map((row:any)=>[row.groupId,row]))
  bk2Fail(openingRows.length===states.size,'crosswind audit does not observe every opening group exactly once')
  for(const [groupId,state] of states){
   const row=rowById.get(groupId),target=state.targetGroupId?states.get(state.targetGroupId):undefined
   bk2Fail(row&&close(row.fromSecond,tick.raceSecond)&&close(row.fromKm,state.position)&&same(row.riderIds,state.riderIds)&&
    row.pursuitTargetGroupId===state.targetGroupId,
    'independent crosswind chronology found an incident or peloton membership/target transition mismatch')
   const cooldown=cooldowns.get(groupId)??0
   let expectedPursuit:BK2PursuitEligibility
   if(!state.targetGroupId)expectedPursuit={evaluatedAtSecond:tick.raceSecond,targetGroupId:null,localCrosswindKmh:null,
    thresholdKmh:context.crosswindPolicy.pursuitWindKmh,eligible:false,reason:'no_target'}
   else if(!target)expectedPursuit={evaluatedAtSecond:tick.raceSecond,targetGroupId:state.targetGroupId,localCrosswindKmh:null,
    thresholdKmh:context.crosswindPolicy.pursuitWindKmh,eligible:false,reason:'target_missing'}
   else{
    const local=calculateDirectionalWindEffects(weatherAtCourseKm(sourceWeatherAt(weather,tick.raceSecond).weather,state.position)).crosswindKmh
    const reason=target.position<=state.position+1e-9?'target_not_ahead':target.targetGroupId!==null?'target_not_front':
     local<=context.crosswindPolicy.pursuitWindKmh?'weakening_wind':'strong_crosswind'
    expectedPursuit={evaluatedAtSecond:tick.raceSecond,targetGroupId:state.targetGroupId,localCrosswindKmh:local,
     thresholdKmh:context.crosswindPolicy.pursuitWindKmh,eligible:reason==='weakening_wind',reason}
   }
   bk2Fail(row&&same(row.pursuitEligibility,expectedPursuit),'pursuit eligibility does not follow BF weakening-wind semantics at the tick opening')
   bk2Fail(row.crosswindCooldownUntilSecond===cooldown,'per-group split cooldown opening witness is incorrect')
  }
   const bk3Chronology=extension?undefined:auditBK3ChronologicalExposureRows(states,tick.groups,tick.contacts,weather,context,
    tick.raceSecond,tick.raceSecond+tick.elapsedSeconds,e.stage.distanceKm,topology.maximumGroups)
   const endById=bk3Chronology?.endById??new Map<string,{crosswindExposure:Record<string,number>;cobbleExposure:Record<string,number>}>()
   if(extension){for(const [groupId,state] of states){const row=rowById.get(groupId);endById.set(groupId,advance(row,state))}}
   const contactSources=new Set<string>(),createdThisTick=new Set<string>()
   for(const contact of tick.contacts){
    bk2Fail(allowSequentialContacts||acceptanceRun?.contactMode==='sequential'||acceptanceRun?.contactMode==='saturated'||
     !createdThisTick.has(contact.followerGroupId)&&!createdThisTick.has(contact.targetGroupId),
     'BK3 chronological contact reuse requires explicit sequential-contact admission')
    contactSources.add(contact.followerGroupId);contactSources.add(contact.targetGroupId)
    createdThisTick.add(contact.mergedGroupId)
   }
  for(const row of tick.groups.filter((candidate:any)=>!states.has(candidate.groupId))){
   const contact=tick.contacts.find((event:any)=>event.mergedGroupId===row.groupId)
   if(!contact)continue
   const follower=rowById.get(contact.followerGroupId),target=rowById.get(contact.targetGroupId)
   const joinedCross={...endById.get(contact.followerGroupId)!.crosswindExposure,...endById.get(contact.targetGroupId)!.crosswindExposure}
   const joinedCobble={...endById.get(contact.followerGroupId)!.cobbleExposure,...endById.get(contact.targetGroupId)!.cobbleExposure}
    const incidentPickup=!!extension&&extension.phase==='pickup'&&contact.followerGroupId===extension.affectedGroupId&&
     contact.targetGroupId===extension.helperGroupId,
     inheritedTarget=bk3Chronology?.expectedMergedTarget.get(contact)??(incidentPickup?extension!.parentGroupId??null:null),
     creationEligibility=bk3Chronology?.expectedMergedEligibility.get(contact)??null
   const mergedStart:State={riderIds:row.riderIds,position:contact.atKm,energy:Object.fromEntries([...follower.riders,...target.riders].map((w:any)=>[w.riderId,w.energy])),
     targetGroupId:inheritedTarget,crosswindExposure:joinedCross,cobbleExposure:joinedCobble}
    bk2Fail(same(row.pursuitEligibility,creationEligibility)&&row.crosswindCooldownUntilSecond===0&&
     row.pursuitTargetGroupId===inheritedTarget&&row.splitAfter==null,
     'newly merged row has invalid creation-time pursuit eligibility, target, cooldown or split state')
   endById.set(row.groupId,advance(row,mergedStart))
  }
  const splitCountBefore=new Map<string,number>()
  let acceptedSplits=0
  for(const row of tick.groups){
   if(!states.has(row.groupId)||contactSources.has(row.groupId)||row.finished)continue
   const state=states.get(row.groupId)!,end=endById.get(row.groupId)!,event=row.splitAfter??null
   const cooldown=cooldowns.get(row.groupId)??0,insideCooldown=tick.raceSecond<cooldown
   const energy=Object.fromEntries(row.riders.map((work:any)=>[work.riderId,work.energy]))
   const atKm=Math.min(row.toKm,e.stage.distanceKm-1e-9),atSecond=row.toSecond
   const weatherFactor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,atSecond).weather,atKm).speedMultiplier
   const material=surfaceAt(base.materialSegments,atKm).surface
   const cobbleScores=Object.fromEntries(state.riderIds.map(id=>[id,bk2CobbleScore(base,caps,id)]))
   const averageCobble=state.riderIds.reduce((sum,id)=>sum+cobbleScores[id],0)/state.riderIds.length
   const cobbleCandidates=state.riderIds.filter(id=>material!=='asphalt'&&averageCobble-cobbleScores[id]>=COBBLED_POLICY.separationMinimumSkillGap&&
    end.cobbleExposure[id]>=COBBLED_POLICY.separationExposureSeconds)
   const cobbleFront=state.riderIds.filter(id=>!cobbleCandidates.includes(id)).sort()
   const cobbleFrontSpeed=cobbleFront.length?bk2Physics(base,caps,cobbleFront,energy,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed:0
   const cobbleWeak=cobbleCandidates.filter(id=>cobbleFrontSpeed>bk2Physics(base,caps,[id],energy,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed+1e-10).sort()
   let crosswindCandidates:string[]=[],crosswindWeak:string[]=[]
   if(!insideCooldown){
    const capability=crosswindCapabilityScores(base,state.riderIds,energy,atKm)
    const mean=state.riderIds.reduce((sum,id)=>sum+capability[id],0)/state.riderIds.length
    crosswindCandidates=state.riderIds.filter(id=>mean-capability[id]>=context.crosswindPolicy.minimumCapabilityGap&&
     end.crosswindExposure[id]>=context.crosswindPolicy.requiredExposureSeconds)
    const retained=state.riderIds.filter(id=>!crosswindCandidates.includes(id)).sort()
    const retainedSpeed=retained.length?bk2Physics(base,caps,retained,energy,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed:0
    crosswindWeak=crosswindCandidates.filter(id=>{
     const individual=bk2Physics(base,caps,[id],energy,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
     return retainedSpeed>individual+1e-10&&retainedSpeed-individual>=context.crosswindPolicy.minimumPaceDeficitKmh
    }).sort()
   }
   const trigger=cobbleWeak.length?'cobble':crosswindWeak.length?'crosswind':null
   const weak=trigger==='cobble'?cobbleWeak:trigger==='crosswind'?crosswindWeak:[]
   let decisionCanSplit=weak.length>0&&weak.length<state.riderIds.length
   if(decisionCanSplit){
    const front=state.riderIds.filter(id=>!weak.includes(id)),frontSpeed=bk2Physics(base,caps,front,energy,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
    const droppedSpeed=bk2Physics(base,caps,weak,energy,atKm,atSecond,weatherFactor,context?.equipmentAdjustments,context?.tacticalRuntime?.activeEffortByRider).speed
    decisionCanSplit=frontSpeed>droppedSpeed+1e-10
   }
    const capAllows=states.size+acceptedSplits<topology.maximumGroups
   const expected=capAllows&&decisionCanSplit?trigger:null
   bk2Fail((event?.trigger??null)===expected,
    expected?'independent eligible crosswind/cobble split event was omitted':event?'split event was emitted without independently eligible exposure, cooldown, precedence or topology':'')
   if(event){
    bk2Fail(event.trigger!=='crosswind'||same(event.riderIds,crosswindWeak),
     'crosswind dropped-rider cohort differs from independently calculated eligibility')
    acceptedSplits++
    const frontForDecision=state.riderIds.filter(id=>!weak.includes(id))
    const postSplitExposure=Object.fromEntries([...frontForDecision.map(id=>[id,end.crosswindExposure[id]] as const),
     ...weak.map(id=>[id,event.trigger==='crosswind'?0:end.crosswindExposure[id]] as const)])
    const expectedDecision={evaluatedAtSecond:tick.raceSecond,cooldownUntilSecond:cooldown,cooldownActive:insideCooldown,
     exposureByRider:Object.fromEntries(state.riderIds.map(id=>[id,end.crosswindExposure[id]])),candidates:crosswindCandidates,eligibleRiders:crosswindWeak,
     postSplitExposureByRider:postSplitExposure,
     cooldownUntilAfterSecond:event.trigger==='crosswind'?event.raceSecond+context.crosswindPolicy.splitCooldownSeconds:cooldown}
    bk2Fail(same(event.crosswindDecision,expectedDecision)&&
     same(event.crosswindExposureByRider,Object.fromEntries(event.riderIds.map((id:string)=>[id,end.crosswindExposure[id]])))&&
     same(event.overlapResolution,{cobbleCandidates:cobbleWeak,crosswindCandidates:crosswindWeak,selected:expected,
      precedence:'cobble_then_crosswind_single_split_per_group_tick'}),
     'independent exposure/reset/cooldown or overlapping-candidate witness differs')
    if(event.trigger==='crosswind')cooldowns.set(row.groupId,event.raceSecond+context.crosswindPolicy.splitCooldownSeconds)
   }
   splitCountBefore.set(row.groupId,acceptedSplits)
  }
   const next=new Map<string,State>(),aliases=new Map<string,string>(),chronologicalContactState=new Map(states)
   for(const contact of tick.contacts){
    const follower=chronologicalContactState.get(contact.followerGroupId)!,target=chronologicalContactState.get(contact.targetGroupId)!,
     followerRow=rowById.get(contact.followerGroupId),contactEligibility=bk3Chronology?.expectedEligibility.get(contact)??followerRow.pursuitEligibility,
     contactMergedTarget=bk3Chronology?.expectedMergedTarget.get(contact)
    bk2Fail(follower&&target&&followerRow,'crosswind chronology contact has a consumed or missing source identity')
    const expectedKind=contactEligibility?.eligible?'eligible_pursuit_rejoin':'incidental_physical_contact'
    bk2Fail(contact.contactKind===expectedKind&&same(contact.pursuitEligibility,contactEligibility),
    'physical contact was not distinguished from weakening-wind pursuit eligibility')
   const incidentPickup=!!extension&&extension.phase==='pickup'&&contact.followerGroupId===extension.affectedGroupId&&
    contact.targetGroupId===extension.helperGroupId
   const incidentRejoin=!!extension&&extension.phase==='pursuit'&&contact.followerGroupId===extension.affectedGroupId&&
    contact.targetGroupId===extension.parentGroupId
   if(extension&&extension.phase!=='complete'){
    const touchesIncident=[contact.followerGroupId,contact.targetGroupId].some(id=>
     id===extension.affectedGroupId||id===extension.helperGroupId)
    bk2Fail(!touchesIncident||incidentPickup||incidentRejoin,
     'unsupported physical contact would change an active incident/helper target lifecycle')
   }
    aliases.set(contact.followerGroupId,contact.mergedGroupId);aliases.set(contact.targetGroupId,contact.mergedGroupId)
   const mergedRow=rowById.get(contact.mergedGroupId)
    let mergedTarget:string|null=contactMergedTarget??null
   if(incidentPickup){
    mergedTarget=extension!.parentGroupId??null
    expectedIncidentEvents.push({kind:'helper_pickup',incidentId:extension!.card.incidentId,raceSecond:contact.atSecond,kilometre:contact.atKm,
     affectedGroupId:contact.followerGroupId,helperGroupId:contact.targetGroupId,mergedGroupId:contact.mergedGroupId,riderIds:contact.riderIds})
    extension!.phase='pursuit';extension!.affectedGroupId=contact.mergedGroupId
   }else if(incidentRejoin){
    expectedIncidentEvents.push({kind:'parent_rejoin',incidentId:extension!.card.incidentId,raceSecond:contact.atSecond,kilometre:contact.atKm,
     affectedGroupId:contact.followerGroupId,parentGroupId:contact.targetGroupId,mergedGroupId:contact.mergedGroupId,riderIds:contact.riderIds})
    extension!.phase='complete';extension!.affectedGroupId=contact.mergedGroupId
   }
    next.delete(contact.followerGroupId);next.delete(contact.targetGroupId)
    chronologicalContactState.delete(contact.followerGroupId);chronologicalContactState.delete(contact.targetGroupId)
    if(mergedRow?.finished)continue
   const exposure=mergedRow?endById.get(contact.mergedGroupId)!:{crosswindExposure:{...endById.get(contact.followerGroupId)!.crosswindExposure,...endById.get(contact.targetGroupId)!.crosswindExposure},
    cobbleExposure:{...endById.get(contact.followerGroupId)!.cobbleExposure,...endById.get(contact.targetGroupId)!.cobbleExposure}}
   next.set(contact.mergedGroupId,{riderIds:contact.riderIds.slice(),position:mergedRow?.toKm??contact.atKm,
    energy:mergedRow?Object.fromEntries(mergedRow.riders.map((w:any)=>[w.riderId,w.tickTerminalEnergy??w.energy])):
     Object.fromEntries([...rowById.get(contact.followerGroupId).riders,...rowById.get(contact.targetGroupId).riders].map((w:any)=>[w.riderId,w.energy])),
    targetGroupId:mergedTarget,crosswindExposure:exposure.crosswindExposure,cobbleExposure:exposure.cobbleExposure})
    chronologicalContactState.set(contact.mergedGroupId,{riderIds:contact.riderIds.slice(),position:mergedRow?.toKm??contact.atKm,
     energy:mergedRow?Object.fromEntries(mergedRow.riders.map((w:any)=>[w.riderId,w.tickTerminalEnergy??w.energy])):
      Object.fromEntries([...rowById.get(contact.followerGroupId).riders,...rowById.get(contact.targetGroupId).riders].map((w:any)=>[w.riderId,w.energy])),
     targetGroupId:mergedTarget,crosswindExposure:exposure.crosswindExposure,cobbleExposure:exposure.cobbleExposure})
  }
  for(const [groupId,state] of states){
   if(contactSources.has(groupId))continue
   const row=rowById.get(groupId),event=row.splitAfter??null
   if(row.finished)continue
   if(event){
    const frontIds=state.riderIds.filter((id:string)=>!event.riderIds.includes(id)),dropIds=event.riderIds.slice()
    const cross=endById.get(groupId)!.crosswindExposure,cob=endById.get(groupId)!.cobbleExposure
    const frontCross=Object.fromEntries(frontIds.map((id:string)=>[id,cross[id]])),dropCross=Object.fromEntries(dropIds.map((id:string)=>[id,event.trigger==='crosswind'?0:cross[id]]))
    bk2Fail(same(event.crosswindDecision.postSplitExposureByRider,{...frontCross,...dropCross}),'crosswind split did not apply exactly one reset to the dropped cohort')
    next.set(groupId,{riderIds:frontIds,position:row.toKm,energy:Object.fromEntries(frontIds.map((id:string)=>[id,stateEnergy(row,id)])),
      targetGroupId:row.pursuitTargetGroupId,crosswindExposure:frontCross,cobbleExposure:Object.fromEntries(frontIds.map((id:string)=>[id,cob[id]]))})
     next.set(event.droppedGroupId,{riderIds:dropIds,position:row.toKm,energy:Object.fromEntries(dropIds.map((id:string)=>[id,stateEnergy(row,id)])),
      targetGroupId:groupId,crosswindExposure:dropCross,cobbleExposure:Object.fromEntries(dropIds.map((id:string)=>[id,cob[id]]))})
   }else{
    const end=endById.get(groupId)!
    next.set(groupId,{riderIds:state.riderIds.slice(),position:row.toKm,energy:Object.fromEntries(row.riders.map((w:any)=>[w.riderId,w.energy])),
     targetGroupId:row.pursuitTargetGroupId,crosswindExposure:end.crosswindExposure,cobbleExposure:end.cobbleExposure})
   }
  }
  for(const [groupId,state] of next){let target=state.targetGroupId;while(target&&aliases.has(target))target=aliases.get(target)??null
   if(target===groupId||!next.has(target??''))target=null;state.targetGroupId=target}
  if(extension?.parentGroupId){let parent:string|null=extension.parentGroupId;while(parent&&aliases.has(parent))parent=aliases.get(parent)??null
   if(parent)extension.parentGroupId=parent}
  if(extension)bk2Fail(same(tick.incidentEvents??[],expectedIncidentEvents),
   'independent crosswind chronology found missing, duplicated or invalid incident lifecycle events')
  states=next
 }
 }
function stateEnergy(row:any,id:string){return row.riders.find((work:any)=>work.riderId===id)?.energy}
export function auditCombinedGroupPursuitReceipt(e:CombinedGroupPursuitEvidence,receipt:CombinedGroupPursuitReceipt):true{
 return auditCombinedGroupPursuitCore(e,receipt)
}
function bk3ReceiptAsBK2(e:CombinedCrosswindEchelonEvidence,r:CombinedCrosswindEchelonReceipt):CombinedGroupPursuitReceipt{
 const baseEvidence=bk3AsBK2(e),baseValue={evidenceSha256:deterministicHashValue(baseEvidence),ticks:r.ticks,
  classification:r.classification,classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,
  ...(r.tacticalCommands?{tacticalCommands:r.tacticalCommands}:{}),official:false as const,hostedWriteAllowed:false as const,
  sportingAllowed:false as const,accountingAllowed:false as const}
 return {...baseValue,evidence:baseEvidence,hash:deterministicHashValue(baseValue)}
}
function bk4ReceiptAsBK3(e:CombinedCrosswindEchelonEvidence,r:CombinedIncidentEquipmentReceipt):CombinedCrosswindEchelonReceipt{
 const evidence=e,baseValue={evidenceSha256:deterministicHashValue(evidence),ticks:r.ticks,
  classification:r.classification,classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,
  official:false as const,hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const}
 return {...baseValue,evidence,hash:deterministicHashValue(baseValue)}
}
// The BK6 composition path may reuse its already-validated outer digest and
// final replay. This private option is never exposed by the public audit APIs;
// the standalone BK3/BK4 contracts always perform their own replay.
function auditCombinedCrosswindEchelonReceiptInternal(e:CombinedCrosswindEchelonEvidence,r:CombinedCrosswindEchelonReceipt,topology:BK2Topology,
 outerDigestBound=false,compactWorkloadRefs=false,acceptanceRun?:BK6AcceptanceRun,allowSequentialContacts=false,
 tacticalTranscript?:ReturnType<typeof createBK6TacticalCommandTranscript>,tacticalAuthority?:Readonly<Record<string,string>>,
tacticalModel?:BK6EffortModel,contextOverride?:BK3Context):true{
  const {context:baseContext}=validateBK3(e,topology),commandRecords=tacticalTranscript?.records
  if(contextOverride)bk2Fail(eq(contextOverride.roadWidths,baseContext.roadWidths)&&eq(contextOverride.echelonPolicy,baseContext.echelonPolicy)&&
   eq(contextOverride.crosswindPolicy,baseContext.crosswindPolicy)&&(!contextOverride.equipmentAdjustments||
    Object.keys(contextOverride.equipmentAdjustments).sort().join(',')===e.stage.riders.map(r=>r.riderId).sort().join(',')&&
    Object.values(contextOverride.equipmentAdjustments).every(value=>Number.isFinite(value)&&value>=-20&&value<=20)),
   'independent wrapper physical context differs from validated BK3 boundaries')
  let context:BK3Context=contextOverride??baseContext
  if(commandRecords){
   const authority=tacticalAuthority
    bk2Fail(!!authority&&!!tacticalModel,'command-aware BK3 audit requires frozen synthetic ownership and physical model')
     const runtime:BK6TacticalRuntime={authority:authority!,model:tacticalModel!,
    submissions:commandRecords.map(record=>({...record,expectedRevision:record.requested.expectedRevision}) as BK6TacticalCommandSubmission),
     pending:[] as BK6TacticalCommandSubmission[],records:structuredClone(commandRecords) as BK6TacticalCommandRecord[],decisions:[],appliedIds:new Set(commandRecords.map(record=>record.commandId)),
    sequenceIds:new Set(commandRecords.map(record=>record.sequence)),riderTickKeys:new Set(commandRecords.map(record=>`${record.applicationTick}:${record.riderId}`)),
    activeEffortByRider:{},scheduledForReplay:commandRecords}
   context={...context,tacticalRuntime:runtime}
  }
 bk2Fail(r&&r.official===false&&r.hostedWriteAllowed===false&&r.sportingAllowed===false&&r.accountingAllowed===false,
  '043BK.3 remains non-authoritative and offline-only')
 bk2Fail((outerDigestBound||eq(r.evidence,e)&&r.evidenceSha256===deterministicHashValue(e))&&Array.isArray(r.echelonTicks)&&r.echelonTicks.length===r.ticks.length,
  '043BK.3 receipt is not bound to complete frozen evidence and echelon chronology')
 const wrapperValue={evidenceSha256:r.evidenceSha256,ticks:r.ticks,classification:r.classification,classificationSha256:r.classificationSha256,
  terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,...(r.tacticalCommands?{tacticalCommands:r.tacticalCommands}:{}),
  ...(r.riderLifecycle?{riderLifecycle:r.riderLifecycle,withdrawalEvents:r.withdrawalEvents,terminalLifecycleEvents:r.terminalLifecycleEvents}:{}),
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 if(!outerDigestBound)bk2Fail(r.hash===deterministicHashValue(wrapperValue),'043BK.3 canonical receipt digest mismatch')
 const baseReceipt=outerDigestBound?{evidence:bk3AsBK2(e),evidenceSha256:'',ticks:r.ticks,classification:r.classification,
  classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,...(r.tacticalCommands?{tacticalCommands:r.tacticalCommands}:{}),
  ...(r.riderLifecycle?{riderLifecycle:r.riderLifecycle,withdrawalEvents:r.withdrawalEvents,terminalLifecycleEvents:r.terminalLifecycleEvents}:{}),hash:'',official:false as const,
  hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const} as CombinedGroupPursuitReceipt:bk3ReceiptAsBK2(e,r)
    auditCombinedCrosswindChronology(e,r,context,undefined,topology,acceptanceRun,allowSequentialContacts)
  if(!outerDigestBound){const rotationHistory=new Map<string,{ordinal:number;members:string;eligible:string}>()
 for(let i=0;i<r.ticks.length;i++){
  const tick=r.ticks[i],audit=r.echelonTicks[i]
  const expectedFormations=tick.groups.flatMap((group:any)=>group.slices.map((slice:any)=>({raceSecond:slice.weather.fromSecond,groupId:group.groupId,
   fromKm:slice.fromKm,toKm:slice.toKm,roadWidthMeters:slice.echelonFormation?.roadWidthMeters??null,
   rotationOrdinal:slice.echelonFormation?.rotationOrdinal??null,formation:slice.echelonFormation??null,
   slotWitnesses:slice.echelonFormation?.positions??[],sliceIndex:group.slices.indexOf(slice)})))
  const expectedRotations:any[]=[]
  for(const group of tick.groups)for(const slice of group.slices){
   const formation=slice.echelonFormation,members=group.riderIds.slice().sort().join(','),eligible=formation.eligibleRiderIds.slice().sort().join(','),previous=rotationHistory.get(group.groupId)
   const membershipChanged=!!previous&&previous.members!==members,eligibilityChanged=!!previous&&previous.eligible!==eligible
   const scheduled=!!previous&&previous.ordinal!==formation.rotationOrdinal
   const reason=!previous?'initial':membershipChanged?'group_topology':eligibilityChanged?'eligibility_change':scheduled?'scheduled':undefined
   if(reason)expectedRotations.push({groupId:group.groupId,raceSecond:slice.weather.fromSecond,rotationOrdinal:formation.rotationOrdinal,
    frontRiderId:formation.frontRiderId,eligibleRiderIds:formation.eligibleRiderIds,rotationPoolRiderIds:formation.rotationPoolRiderIds,
    membership:group.riderIds.slice().sort(),reason})
    rotationHistory.set(group.groupId,{ordinal:formation.rotationOrdinal,members,eligible})
   }
   bk2Fail(eq(audit.formations,expectedFormations)&&eq(audit.rotations,expectedRotations)&&audit.raceSecond===tick.raceSecond,
    'independent exact-width canonical echelon formation/rotation timeline differs from chronological physical slices')
   bk2Fail(eq(audit.pursuitStates,tick.groups.map((group:any)=>({groupId:group.groupId,fromSecond:group.fromSecond,fromKm:group.fromKm,
    targetGroupId:group.pursuitTargetGroupId,eligibility:group.pursuitEligibility??null,
    crosswindCooldownUntilSecond:group.crosswindCooldownUntilSecond??null,
     crosswindExposureAfterByRider:group.crosswindExposureAfterByRider??null}))),
    'independent per-rider crosswind exposure/pursuit-state mirror differs from physical movement')
   bk2Fail(eq(audit.splitReasons,tick.separations.map((event:any)=>({sourceGroupId:event.sourceGroupId,trigger:event.trigger??'cobble',atSecond:event.raceSecond,
    atKm:event.kilometre,riderIds:event.riderIds,exposureByRider:event.crosswindExposureByRider??{},overlapResolution:event.overlapResolution??null}))),
    'independent split reason evidence differs from physical separation events')
  }}
    auditCombinedGroupPursuitCore(baseReceipt.evidence,baseReceipt,context,undefined,topology,outerDigestBound,compactWorkloadRefs,acceptanceRun,
     allowSequentialContacts,tacticalTranscript,tacticalAuthority,e.stage.raceId,e.stage.stageId)
   if(!outerDigestBound){const replay=runCombinedCrosswindEchelonCore(e,topology,acceptanceRun,allowSequentialContacts)
    bk2Fail(eq(r,replay),'independent BK3 replay differs from the frozen physical simulation')}
 return true
}
export function auditCombinedCrosswindEchelonReceipt(e:CombinedCrosswindEchelonEvidence,r:CombinedCrosswindEchelonReceipt,topology:BK2Topology=BK2_LEGACY_TOPOLOGY):true{
 return auditCombinedCrosswindEchelonReceiptInternal(e,r,topology,false)
}
export function verifyCombinedCrosswindEchelonReplay(e:CombinedCrosswindEchelonEvidence,r:CombinedCrosswindEchelonReceipt){
 try{auditCombinedCrosswindEchelonReceipt(e,r);return eq(r,runCombinedCrosswindEchelonPhysicalStage(e))}catch{return false}
}
function auditCombinedIncidentEquipmentReceiptInternal(e:CombinedIncidentEquipmentEvidence,r:CombinedIncidentEquipmentReceipt,topology:BK2Topology,
 outerDigestBound=false,compactWorkloadRefs=false):true{
  const {base,context,runtime,caps,weather}=validateBK4(e,topology),ids=e.stage.riders.map(x=>x.riderId).sort()
 bk2Fail(r&&r.official===false&&r.hostedWriteAllowed===false&&r.sportingAllowed===false&&r.accountingAllowed===false,
  '043BK.4 remains offline and non-authoritative')
  bk2Fail((outerDigestBound||eq(r.evidence,e)&&r.evidenceSha256===deterministicHashValue(e))&&
  eq(r.equipmentAdjustments,runtime.adjustments),'receipt is not bound to complete frozen equipment and incident evidence')
 const digest={evidenceSha256:r.evidenceSha256,ticks:r.ticks,classification:r.classification,classificationSha256:r.classificationSha256,
  terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,incidentEvents:r.incidentEvents,equipmentAdjustments:r.equipmentAdjustments,
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
  if(!outerDigestBound)bk2Fail(r.hash===deterministicHashValue(digest),'canonical BK4 receipt digest mismatch')
  const baseEvidence=bk3AsBK2(base),baseValue={evidenceSha256:outerDigestBound?'':deterministicHashValue(baseEvidence),ticks:r.ticks,
  classification:r.classification,classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,
  official:false as const,hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const}
  const baseReceipt:CombinedGroupPursuitReceipt={...baseValue,evidence:baseEvidence,hash:outerDigestBound?'':deterministicHashValue(baseValue)}
  const crosswindReceipt=outerDigestBound?{evidence:base,evidenceSha256:'',ticks:r.ticks,classification:r.classification,
   classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,hash:'',official:false as const,
   hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const} as CombinedCrosswindEchelonReceipt:bk4ReceiptAsBK3(base,r)
   auditCombinedCrosswindChronology(base,crosswindReceipt,context,{...runtime,started:false,phase:'pending',affectedGroupId:undefined,
     helperGroupId:undefined,parentGroupId:undefined,repairUntil:undefined,helperReleased:false,events:[]},topology)
   auditCombinedGroupPursuitCore(baseEvidence,baseReceipt,context,{...runtime,started:false,phase:'pending',affectedGroupId:undefined,
     helperGroupId:undefined,parentGroupId:undefined,repairUntil:undefined,helperReleased:false,events:[]},topology,outerDigestBound,compactWorkloadRefs)
 bk2Fail(Array.isArray(r.ticks)&&r.ticks.length>0&&Array.isArray(r.incidentEvents)&&Array.isArray(r.echelonTicks)&&
  r.echelonTicks.length===r.ticks.length,'incomplete incident, race or formation chronology')
 const emitted=r.ticks.flatMap((tick:any)=>tick.incidentEvents??[])
 bk2Fail(eq(emitted,r.incidentEvents),'top-level incident ledger differs from chronological tick events')
 const onset=r.incidentEvents.filter((x:any)=>x.kind==='incident_onset'),repairs=r.incidentEvents.filter((x:any)=>x.kind==='repair_complete')
 const pickups=r.incidentEvents.filter((x:any)=>x.kind==='helper_pickup'),rejoins=r.incidentEvents.filter((x:any)=>x.kind==='parent_rejoin')
 bk2Fail(onset.length===1&&repairs.length===1&&pickups.length===(e.incident.helperRiderId?1:0)&&
  rejoins.length<=1&&r.incidentEvents.every((x:any)=>['incident_onset','repair_complete','helper_pickup','parent_rejoin'].includes(x.kind)),
  'independent incident lifecycle must contain one onset, one repair completion and only physical optional contacts')
 const start=onset[0],repair=repairs[0],card=e.incident,tickSeconds=e.stage.settings.tickSeconds
 bk2Fail(start.incidentId===card.incidentId&&start.raceSecond===card.onsetSecond&&start.raceSecond%tickSeconds===0&&
  start.riderId===card.riderId&&start.helperRiderId===card.helperRiderId&&start.energyLossPoints===card.energyLossPoints&&
  start.repairUntilSecond===card.onsetSecond+card.repairSeconds&&repair.raceSecond===start.repairUntilSecond&&
  repair.incidentId===card.incidentId&&repair.affectedGroupId===start.affectedGroupId&&repair.helperGroupId===(start.helperGroupId??null),
  'independently reconstructed incident card, once-only debit or exact repair deadline differs')
 const inputRider=e.stage.riders.find(x=>x.riderId===card.riderId) as RiderState
 const priorTick=r.ticks.filter((tick:any)=>close(tick.raceSecond+tick.elapsedSeconds,card.onsetSecond)).at(-1)
 const priorWork=priorTick?.groups.flatMap((row:any)=>row.riders).find((row:any)=>row.riderId===card.riderId)
 const initialEnergy=priorWork?.energy??inputRider.energy,expectedAfter=Math.max(0,initialEnergy-card.energyLossPoints)
 bk2Fail(start.energyBefore===initialEnergy&&start.energyAfter===expectedAfter,'incident debit does not match the prior rider reserve and approved card')
 const eventTick=r.ticks.find((tick:any)=>tick.raceSecond===card.onsetSecond)
 bk2Fail(eventTick,'incident onset is not attached to its authoritative tick boundary')
 const sourceRow=eventTick.groups.find((row:any)=>row.groupId===start.sourceGroupId)
 const affectedRow=eventTick.groups.find((row:any)=>row.groupId===start.affectedGroupId)
 const helperRow=card.helperRiderId?eventTick.groups.find((row:any)=>row.groupId===start.helperGroupId):undefined
 bk2Fail(sourceRow&&affectedRow&&sourceRow.fromKm===start.kilometre&&affectedRow.fromKm===start.kilometre&&
  affectedRow.riderIds.length===1&&affectedRow.riderIds[0]===card.riderId&&
  affectedRow.riders.length===1&&affectedRow.riders[0].openingEnergy===expectedAfter&&
  (!card.helperRiderId||helperRow&&helperRow.riderIds.length===1&&helperRow.riderIds[0]===card.helperRiderId&&helperRow.fromKm===start.kilometre),
  'affected rider/helper were not physically detached at the witnessed incident position')
 bk2Fail(eventTick.raceSecond<repair.raceSecond&&eventTick.elapsedSeconds===tickSeconds,
  'repair interval must begin on a full world-tick boundary')
 const teamMap=new Map(e.stage.riders.map(x=>[x.riderId,x.teamId]))
 bk2Fail(!card.helperRiderId||teamMap.get(card.helperRiderId)===teamMap.get(card.riderId),
  'helper does not share the affected rider team')
 const finishedBefore=new Set<string>()
 for(const tick of r.ticks){
   const openingActiveGroups=tick.groups.filter((row:any)=>close(row.fromSecond,tick.raceSecond)&&!row.finished).length
   bk2Fail(openingActiveGroups<=topology.maximumGroups&&(tick.contacts?.length??0)<=topology.maximumContactsPerTick,
    'receipt exceeds the selected active-group or per-tick contact bound')
  const members=tick.groups.flatMap((row:any)=>row.riderIds)
  const activeIds=ids.filter(id=>!finishedBefore.has(id))
  bk2Fail(members.every((id:string)=>activeIds.includes(id))&&new Set(members).size===activeIds.length&&activeIds.every(id=>members.includes(id)),
   'rider conservation failed during incident chronology')
  for(const row of tick.groups)bk2Fail(new Set(row.riderIds).size===row.riderIds.length,'a group row contains duplicate rider membership')
  for(const row of tick.groups){
   const hasAffected=row.groupId===start.affectedGroupId,hasHelper=!!card.helperRiderId&&row.groupId===start.helperGroupId
   if(hasAffected&&row.fromSecond>=card.onsetSecond&&row.fromSecond<repair.raceSecond){
    for(const slice of row.slices)if(slice.weather.fromSecond<repair.raceSecond-1e-10){
     const stationaryBad=slice.speedKmh!==0||slice.fromKm!==slice.toKm||
      !Object.values(slice.echelonShelterMultiplierByRider??{}).every((factor:any)=>factor===1)
     bk2Fail(!stationaryBad,'stationary repair moved or received moving-echelon shelter '+JSON.stringify({speed:slice.speedKmh,
      fromKm:slice.fromKm,toKm:slice.toKm,shelter:slice.echelonShelterMultiplierByRider,second:slice.weather.fromSecond,group:row.groupId}))
    }
   }
   if(hasHelper&&row.fromSecond>=card.onsetSecond&&row.fromSecond<repair.raceSecond){
    for(const slice of row.slices)if(slice.weather.fromSecond<repair.raceSecond-1e-10){
     const factor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,slice.weather.fromSecond).weather,slice.fromKm).speedMultiplier
     const baseSpeed=bk2Physics(bk2AsBK1(bk3AsBK2(base)),caps,[card.helperRiderId!],{[card.helperRiderId!]:row.riders.find((x:any)=>x.riderId===card.helperRiderId)?.openingEnergy??0},slice.fromKm,slice.weather.fromSecond,factor,runtime.adjustments).speed
     bk2Fail(close(slice.speedKmh,baseSpeed*.25,1e-8),'helper did not follow accepted quarter-pace repair movement')
    }
   }
  }
  for(const row of tick.groups)if(row.finished)for(const id of row.riderIds)finishedBefore.add(id)
 }
 const matchContact=(event:any)=>r.ticks.flatMap((t:any)=>t.contacts.map((c:any)=>({tick:t,contact:c}))).find(x=>
  x.contact.followerGroupId===event.affectedGroupId&&x.contact.targetGroupId===(event.helperGroupId??event.parentGroupId)&&
  x.contact.atSecond===event.raceSecond&&x.contact.atKm===event.kilometre)
 if(card.helperRiderId){
  const pickup=pickups[0]
  bk2Fail(pickup&&pickup.affectedGroupId===start.affectedGroupId&&pickup.helperGroupId===start.helperGroupId&&
   pickup.raceSecond>=repair.raceSecond&&matchContact(pickup),'helper pickup is not an exact natural physical contact after repair')
  if(rejoins.length)bk2Fail(rejoins[0].raceSecond>pickup.raceSecond&&matchContact(rejoins[0]),
   'parent rejoin must follow pickup in a later physical contact')
 }
 if(rejoins.length){
  const rejoin=rejoins[0]
  bk2Fail(rejoin.raceSecond>=repair.raceSecond&&rejoin.parentGroupId===start.sourceGroupId&&matchContact(rejoin),
   'parent rejoin is not a witnessed physical contact with the incident parent')
 }
  if(!outerDigestBound){const expectedEchelon=bk4EchelonChronology(r.ticks)
   bk2Fail(eq(r.echelonTicks,expectedEchelon),'echelon chronology does not bind to recorded physical movement')}
  if(!outerDigestBound){const replay=runCombinedGroupPursuitCore(bk3AsBK2(base),context,{...runtime,started:false,phase:'pending',events:[]},topology)
 const incidentEvents=replay.ticks.flatMap((tick:any)=>tick.incidentEvents??[])
 const value={evidenceSha256:deterministicHashValue(e),ticks:replay.ticks,classification:replay.classification,
  classificationSha256:replay.classificationSha256,terminalEnergy:replay.terminalEnergy,echelonTicks:bk4EchelonChronology(replay.ticks),
  incidentEvents,equipmentAdjustments:runtime.adjustments,official:false as const,hostedWriteAllowed:false as const,
  sportingAllowed:false as const,accountingAllowed:false as const}
 bk2Fail(eq(r,{...value,evidence:e,hash:deterministicHashValue(value)}),
  'independent receipt audit or deterministic BK4 replay differs')
  }
 return true
}
export function auditCombinedIncidentEquipmentReceipt(e:CombinedIncidentEquipmentEvidence,r:CombinedIncidentEquipmentReceipt,topology:BK2Topology=BK2_LEGACY_TOPOLOGY):true{
 return auditCombinedIncidentEquipmentReceiptInternal(e,r,topology,false)
}
export function verifyCombinedIncidentEquipmentReplay(e:CombinedIncidentEquipmentEvidence,r:CombinedIncidentEquipmentReceipt){
  try{auditCombinedIncidentEquipmentReceipt(e,r);return eq(r,runCombinedIncidentEquipmentPhysicalStage(e))}catch{return false}
}
function auditCombinedFullScaleITTReceipt(e:CombinedFullScaleEvidence,r:CombinedFullScaleReceipt):true{
 const validated=validateFullScale(e),base=validated.base
 bk2Fail(e.individualTimeTrial&&e.physicalMode==='bk3'&&r&&r.receiptVersion==='043BK6_ITT_physical_receipt_v1',
  'versioned BK6 ITT evidence and receipt are required')
 const receiptKeys=['accountingAllowed','classification','classificationSha256','echelonTicks','evidence','evidenceSha256','hash','hostedWriteAllowed',
  'official','physicalMode','receiptVersion','sportingAllowed','terminalEnergy','ticks','riderLifecycle','terminalLifecycleEvents','withdrawalEvents',
  ...(r?.tacticalCommands?['tacticalCommands']:[])].sort()
 bk2Fail(Object.keys(r).sort().join(',')===receiptKeys.join(',')&&r.physicalMode==='bk3'&&r.official===false&&r.hostedWriteAllowed===false&&
  r.sportingAllowed===false&&r.accountingAllowed===false&&eq(r.evidence,e)&&r.evidenceSha256===deterministicHashValue(e)&&
  r.hash===deterministicHashValue({receiptVersion:r.receiptVersion,evidenceSha256:r.evidenceSha256,physicalMode:r.physicalMode,ticks:r.ticks,
   classification:r.classification,classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,
   ...(r.tacticalCommands?{tacticalCommands:r.tacticalCommands}:{}),riderLifecycle:r.riderLifecycle,
   withdrawalEvents:r.withdrawalEvents,terminalLifecycleEvents:r.terminalLifecycleEvents,official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}),
  'BK6 ITT receipt envelope, evidence binding, authority or digest is invalid')
 bk2Fail(Array.isArray(r.ticks)&&r.ticks.length>0&&eq(r.echelonTicks,bk6EchelonReferences(r.ticks)),
  'BK6 ITT receipt omits physical ticks or has invalid compact formation references')
 if(r.tacticalCommands)auditTacticalRecords(e,r.tacticalCommands.records,r.ticks.length)
 else bk2Fail(r.ticks.every((tick:any)=>!(tick.tacticalCommandIds?.length)),
  'ITT tick refers to tactical commands but the receipt omits its command transcript')
 const audit=auditBK6ITTChronology(e,r.ticks,r.withdrawalEvents??[],r.terminalLifecycleEvents??[],r.tacticalCommands?.records??[])
 bk2Fail(eq(r.terminalEnergy,audit.terminalEnergy)&&eq(r.riderLifecycle,audit.lifecycle)&&
  eq(r.withdrawalEvents,audit.withdrawalEvents)&&eq(r.terminalLifecycleEvents,audit.terminalLifecycleEvents),
  'BK6 ITT receipt terminal energy or lifecycle ledger differs from independent reconstruction')
 const finishes=Object.keys(audit.finishedAt).map(riderId=>({riderId,finishRaceSecond:audit.finishedAt[riderId]}))
 const classification=buildBK6ITTClassification(e.individualTimeTrial!,finishes).map(row=>({...row,
  status:audit.lifecycle?.statusByRider[row.riderId]==='withdrawn'?'withdrawn':row.status,energy:audit.terminalEnergy[row.riderId]}))
 bk2Fail(eq(r.classification,classification)&&r.classificationSha256===deterministicHashValue(classification),
  'BK6 ITT elapsed-time classification differs from audited physical finishes and scheduled starts')
 const commands=r.tacticalCommands?.records.map(({outcome:_,...command}:any)=>({...command,expectedRevision:command.requested.expectedRevision}))??[]
 const replay=replayCombinedFullScaleSession(e,commands,r.withdrawalEvents??[])
 bk2Fail(eq(r,replay),'independent BK6 ITT audit passed but mandatory deterministic replay differs')
 return true
}
export function auditCombinedFullScaleReceipt(e:CombinedFullScaleEvidence,r:CombinedFullScaleReceipt):true{
 if(e?.individualTimeTrial)return auditCombinedFullScaleITTReceipt(e,r)
 const validated=validateFullScale(e)
 const receiptKeys=['accountingAllowed','classification','classificationSha256','echelonTicks','evidence','evidenceSha256','hash','hostedWriteAllowed',
  'official','physicalMode','receiptVersion','sportingAllowed','terminalEnergy','ticks',...(e.physicalMode==='bk4'?['equipmentAdjustments','incidentEvents']:[]),
  ...(r?.tacticalCommands?['tacticalCommands']:[]),...(e.riderLifecycleVersion?['riderLifecycle','terminalLifecycleEvents','withdrawalEvents']:[])].sort()
  bk2Fail(r&&r.receiptVersion==='043BK6_compact_physical_workload_refs_v2'&&r.official===false&&r.hostedWriteAllowed===false&&r.sportingAllowed===false&&r.accountingAllowed===false&&
  Object.keys(r).sort().join(',')===receiptKeys.join(',')&&r.physicalMode===e.physicalMode&&eq(r.evidence,e)&&r.evidenceSha256===deterministicHashValue(e),
  'BK6 receipt is not bound to exact offline evidence and authority flags')
  const digest={receiptVersion:r.receiptVersion,evidenceSha256:r.evidenceSha256,physicalMode:r.physicalMode,ticks:r.ticks,classification:r.classification,
  classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,
  ...(e.physicalMode==='bk4'?{incidentEvents:r.incidentEvents,equipmentAdjustments:r.equipmentAdjustments}:{}),
  ...(r.tacticalCommands?{tacticalCommands:r.tacticalCommands}:{}),
  ...(r.riderLifecycle?{riderLifecycle:r.riderLifecycle,withdrawalEvents:r.withdrawalEvents,terminalLifecycleEvents:r.terminalLifecycleEvents}:{}),
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
  bk2Fail(r.hash===deterministicHashValue(digest)&&Array.isArray(r.ticks)&&r.ticks.length>0&&Array.isArray(r.echelonTicks)&&
   eq(r.echelonTicks,bk6EchelonReferences(r.ticks)),'BK6 canonical receipt digest or compact physical references are invalid')
  if(r.tacticalCommands)auditTacticalRecords(e,r.tacticalCommands.records,r.ticks.length)
  else bk2Fail(!e.tacticalAuthority||r.tacticalCommands===undefined,'invalid command authority/transcript envelope')
 const base=validated.base
  const fullEchelon=bk4EchelonChronology(r.ticks)
 if(e.physicalMode==='bk3'){
  const receipt={evidence:base,evidenceSha256:'',ticks:r.ticks,classification:r.classification,
     classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:fullEchelon,
     ...(r.tacticalCommands?{tacticalCommands:r.tacticalCommands}:{}),
     ...(r.riderLifecycle?{riderLifecycle:r.riderLifecycle,withdrawalEvents:r.withdrawalEvents,terminalLifecycleEvents:r.terminalLifecycleEvents}:{}),hash:'',
    official:false as const,hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const} as CombinedCrosswindEchelonReceipt
      auditCombinedCrosswindEchelonReceiptInternal(base,receipt,BK6_TOPOLOGY,true,true,undefined,validated.allowSequentialContacts,
       r.tacticalCommands,e.tacticalAuthority?.ownerByTeam,e.tacticalModel,validated.context)
 }else{
   const full=fullScaleAsBK4(e)
   const receipt={evidence:full,evidenceSha256:'',ticks:r.ticks,classification:r.classification,
    classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:fullEchelon,
    incidentEvents:r.incidentEvents!,equipmentAdjustments:r.equipmentAdjustments!,hash:'',
    official:false as const,hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const} as CombinedIncidentEquipmentReceipt
    auditCombinedIncidentEquipmentReceiptInternal(full,receipt,BK6_TOPOLOGY,true,true)
 }
   const replayCommands=r.tacticalCommands?.records.map(({outcome:_,...command}:any)=>({...command,expectedRevision:command.requested.expectedRevision}))
   const replay=replayCombinedFullScaleSession(e,replayCommands,r.withdrawalEvents??[])
  bk2Fail(eq(r,replay),`independent deterministic BK6 replay differs (hash=${r.hash}/${replay.hash}; ticks=${r.ticks.length}/${replay.ticks.length}; classification=${eq(r.classification,replay.classification)}; lifecycle=${eq(r.riderLifecycle,replay.riderLifecycle)}; withdrawals=${eq(r.withdrawalEvents,replay.withdrawalEvents)}; terminal=${eq(r.terminalLifecycleEvents,replay.terminalLifecycleEvents)}; firstTick=${eq(r.ticks[0],replay.ticks[0])}; firstTickFields=${Object.keys(r.ticks[0]).filter(key=>!eq(r.ticks[0][key],replay.ticks[0][key])).join(',')}; firstTickGroupFields=${Object.keys(r.ticks[0].groups[0]??{}).filter(key=>!eq(r.ticks[0].groups[0]?.[key],replay.ticks[0].groups[0]?.[key])).join(',')}; exposure=${JSON.stringify({receipt:r.ticks[0].groups[0]?.crosswindExposureAfterByRider,replay:replay.ticks[0].groups[0]?.crosswindExposureAfterByRider})}; lastTick=${eq(r.ticks.at(-1),replay.ticks.at(-1))})`)
 return true
}
export function verifyCombinedFullScaleReplay(e:CombinedFullScaleEvidence,r:CombinedFullScaleReceipt){
 try{auditCombinedFullScaleReceipt(e,r);const commands=r.tacticalCommands?.records.map(({outcome:_,...command}:any)=>({...command,
  expectedRevision:command.requested.expectedRevision}));return eq(r,replayCombinedFullScaleSession(e,commands??[],r.withdrawalEvents??[]))}catch{return false}
}
export function verifyCombinedGroupPursuitReplay(e:CombinedGroupPursuitEvidence,receipt:CombinedGroupPursuitReceipt){
 try{auditCombinedGroupPursuitReceipt(e,receipt);return eq(receipt,runCombinedGroupPursuitPhysicalStage(e))}catch{return false}
}
