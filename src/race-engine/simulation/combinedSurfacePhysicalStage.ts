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
import {createCanonicalHashedValue} from './canonicalSerialization'
import {COBBLED_POLICY,cobbledSuitabilityScore,cobbledSurfaceEffects,validateCobbledSchedule,type CobbledRiderAttributes,type CobbledSegment,type CobbledSurface} from './cobbledTerrainPhysics'
import {calculateWetRoadSpeedCapKmh,WET_ROAD_POLICY,type RoadSurface} from '../../../scripts/uranius-wet-road-downhill-review'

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
type RoadWitness={surface:RoadSurface;cornerRadiusMeters:number|null;gradientPercent:number;segmentFromKm:number;segmentToKm:number;
 profileBoundaryKm:number;groupSpeedCapKmh:number;riderCapsKmh:readonly {riderId:string;speedCapKmh:number}[]}
type CombinedSlice=ReturnType<typeof integrateDynamicCourseWindTick>['slices'][number]&{
 materialSurface:CobbledSurface;materialFromKm:number;materialToKm:number;roadConstraint:RoadWitness;
 sourceWeatherSnapshotId:string;wetnessIntervalId:string;terrainAppliedSpeedKmh:number;terrainReferenceSpeedKmh:number;
 cobbledGroupSpeedFactor:number;surfaceEnergyMultiplierByRider:Readonly<Record<string,number>>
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
const eq=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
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
function combineTimelines(e:CombinedSurfaceEvidence,weather:DynamicRaceWeather){
 const starts=[...new Set([...weather.intervals.map(x=>x.fromSecond),...e.wetnessIntervals.map(x=>x.fromSecond)])].sort((a,b)=>a-b)
 fail(starts.length<=512,'combined weather and wetness timeline exceeds 512 boundaries')
 const entries:WeatherInterval[]=starts.map((fromSecond,index)=>{
  const source=sourceWeatherAt(weather,fromSecond).weather
  return {id:`bk1-${String(index).padStart(3,'0')}`,fromSecond,condition:source.condition,
   windSpeedKmh:source.windSpeedKmh??0,windFromDegrees:source.directionalWind!.windFromDegrees,
   averageTemperatureC:source.averageTemperatureC??18,precipitationMm:source.precipitationMm??0}
 })
 return new DynamicRaceWeather(e.openingWeather,e.stage.distanceKm,entries)
}
function validateEvidence(e:CombinedSurfaceEvidence){
 fail(e&&e.provenance==='synthetic_review_fixture'&&e.mode==='043BK1_combined_surface_terrain_weather_v1','explicit combined synthetic mode is required')
 fail(Object.keys(e).sort().join(',')==='descendingCapabilities,materialSegments,mode,openingWeather,policy,provenance,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals','unknown or missing combined evidence fields')
 fail(eq(e.policy,COMBINED_SURFACE_POLICY),'unsupported combined policy')
 const input=e.stage
 fail(input.stageFormat==='road_race'&&input.orders.length===0&&input.riders.length>=24&&input.riders.length<=200&&input.riders.every(r=>r.equipment===undefined),
  'combined mode requires a 24..200 rider road stage with no orders or equipment')
 const initial=createInitialState({...input,weather:e.openingWeather})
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
 fail(Array.isArray(e.descendingCapabilities)&&e.descendingCapabilities.length===input.riders.length,'one descending capability per stage rider is required')
 for(const c of e.descendingCapabilities){fail(c&&Object.keys(c).sort().join(',')==='riderId,score'&&typeof c.riderId==='string'&&Number.isFinite(c.score)&&c.score>=0&&c.score<=100&&!caps.has(c.riderId)&&input.riders.some(r=>r.riderId===c.riderId),
  'invalid or duplicate descending capability');caps.set(c.riderId,c.score)}
 fail(caps.size===0||caps.size===input.riders.length,'descending capabilities do not match stage roster')
 for(const r of input.riders){attrForCobble(initial.riders[r.riderId]);cobbledSuitabilityScore(attrForCobble(initial.riders[r.riderId]));fail(Object.hasOwn(e.supply,r.riderId)&&Number.isFinite(e.supply[r.riderId])&&e.supply[r.riderId]>=.9&&e.supply[r.riderId]<=1,'one bounded supply multiplier per rider is required')}
 fail(Object.keys(e.supply).length===input.riders.length,'extra supply rows are not permitted')
 combineTimelines(e,weather)
 return {initial,weather,caps}
}
function allSpatialBoundaries(e:CombinedSurfaceEvidence){return [...new Set([
  ...e.stage.profilePoints.slice(1,-1).map(p=>p.kilometre),...e.materialSegments.slice(0,-1).map(s=>s.toKm),
  ...e.roadGeometry.slice(0,-1).map(s=>s.toKm),...(e.openingWeather.courseBearingSegments??[]).slice(0,-1).map(s=>s.toKm),
 ])].sort((a,b)=>a-b)}
function roadWitness(e:CombinedSurfaceEvidence,caps:ReadonlyMap<string,number>,riderIds:readonly string[],km:number,second:number):RoadWitness{
 const geometry=roadAt(e.roadGeometry,km),wet=wetAt(e.wetnessIntervals,second),gradient=getStageTerrainSample(e.stage,km).gradientPercent
 const profileBoundaryKm=e.stage.profilePoints.find(p=>p.kilometre>km)?.kilometre??e.stage.distanceKm
 const riderCapsKmh=riderIds.slice().sort().map(riderId=>({riderId,speedCapKmh:calculateWetRoadSpeedCapKmh({surface:wet.surface,
  cornerRadiusMeters:geometry.cornerRadiusMeters,gradientPercent:gradient,descendingCapability:caps.get(riderId)!,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh})}))
 return {surface:wet.surface,cornerRadiusMeters:geometry.cornerRadiusMeters,gradientPercent:gradient,segmentFromKm:geometry.fromKm,segmentToKm:geometry.toKm,
  profileBoundaryKm,groupSpeedCapKmh:Math.min(...riderCapsKmh.map(c=>c.speedCapKmh)),riderCapsKmh}
}
function terrainAt(e:CombinedSurfaceEvidence,stateRiders:readonly RiderState[],km:number){
 return calculateGroupTerrainPace({riders:stateRiders,gradientPercent:getStageTerrainSample(e.stage,km).gradientPercent,
  minimumSpeedKmh:e.stage.settings.minimumSpeedKmh,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh,
  terrainCapabilityInfluence:COMBINED_SURFACE_POLICY.terrainCapabilityInfluence,groupType:'peloton'})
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
 const classificationSha256=createCanonicalHashedValue(results).hash
 const evidenceSha256=createCanonicalHashedValue(e).hash
 const value={evidenceSha256,ticks,classification:results,classificationSha256,terminalEnergy:energy,terminalWeatherFatigueDiagnostic:weatherFatigue,
  official:false as const,hostedWriteAllowed:false as const,sportingAllowed:false as const,accountingAllowed:false as const}
 return {...value,evidence:e,results,hash:createCanonicalHashedValue(value).hash}
}
export function auditCombinedSurfaceReceipt(e:CombinedSurfaceEvidence,receipt:CombinedPhysicalReceipt):true{
 const {initial,weather,caps}=validateEvidence(e)
 fail(receipt&&receipt.official===false&&receipt.hostedWriteAllowed===false&&receipt.sportingAllowed===false&&receipt.accountingAllowed===false,'receipt authority flags are invalid')
 fail(Array.isArray(receipt.ticks)&&receipt.ticks.length>0&&Array.isArray(receipt.results)&&Array.isArray(receipt.classification),'malformed or empty combined receipt')
 fail(eq(receipt.evidence,e),'receipt evidence payload differs from the independently pinned input')
 const ids=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort(),energy=Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])) as Record<string,number>
 const fatigue=Object.fromEntries(ids.map(id=>[id,0])) as Record<string,number>,combined=combineTimelines(e,weather),boundaries=allSpatialBoundaries(e)
 fail(receipt.evidenceSha256===createCanonicalHashedValue(e).hash,'receipt is not bound to the reviewed synthetic evidence')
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
  position=cursor;raceSecond+=elapsed;finished=tick.finished
  fail(finished===(position===e.stage.distanceKm),'finish flags do not match the physical line')
  fail(finished||tickIndex<receipt.ticks.length-1,'receipt contains empty or extra post-finish ticks')
 }
 fail(finished&&receipt.ticks.at(-1)!.movement.finished,'combined receipt did not finish exactly once')
 const expectedResults=ids.map(riderId=>({riderId,finishTimeSeconds:raceSecond,energy:energy[riderId],rank:0})).sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((r,i)=>({...r,rank:i+1}))
 fail(eq(receipt.results,expectedResults)&&eq(receipt.classification,expectedResults)&&eq(receipt.terminalEnergy,energy)&&
  eq(receipt.terminalWeatherFatigueDiagnostic,fatigue)&&receipt.classificationSha256===createCanonicalHashedValue(expectedResults).hash,
  'terminal energy, fatigue diagnostic or classification does not reconcile')
 const hashValue={evidenceSha256:receipt.evidenceSha256,ticks:receipt.ticks,classification:receipt.classification,
  classificationSha256:receipt.classificationSha256,terminalEnergy:receipt.terminalEnergy,
  terminalWeatherFatigueDiagnostic:receipt.terminalWeatherFatigueDiagnostic,official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 fail(receipt.hash===createCanonicalHashedValue(hashValue).hash,'canonical combined receipt digest mismatch')
 return true
}
export function verifyCombinedSurfaceReplay(e:CombinedSurfaceEvidence,receipt:CombinedPhysicalReceipt){
 try{auditCombinedSurfaceReceipt(e,receipt);const expected=runCombinedSurfacePhysicalStage(e);return eq(receipt,expected)}catch{return false}
}
