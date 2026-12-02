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
import {calculateRiderEnergyCost} from './energyCost'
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
 maximumGroups:COBBLED_POLICY.maximumGroups,
 maximumContactsPerTick:1,
 authority:'offline_only_no_sporting_tour_or_hosted_write',
})
export interface CombinedGroupPursuitEvidence extends Omit<CombinedSurfaceEvidence,'mode'|'policy'>{
 readonly mode:'043BK2_combined_group_pursuit_v1'
 readonly policy:typeof COMBINED_GROUP_PURSUIT_POLICY
}
export interface CombinedGroupPursuitReceipt{
 readonly evidence:CombinedGroupPursuitEvidence;readonly evidenceSha256:string;readonly ticks:readonly any[]
 readonly classification:readonly {riderId:string;finishTimeSeconds:number;rank:number;energy:number}[]
 readonly classificationSha256:string;readonly terminalEnergy:Readonly<Record<string,number>>
 readonly hash:string;readonly official:false;readonly hostedWriteAllowed:false;readonly sportingAllowed:false;readonly accountingAllowed:false
}
type BK2Group={groupId:string;riderIds:string[];position:number;energy:Record<string,number>;exposure:Record<string,number>;targetGroupId:string|null;finished:boolean}
type BK2Slice=CombinedSlice&{groupId:string;riderIds:readonly string[];raceSecond:number}
const bk2Fail:(ok:unknown,message:string)=>asserts ok=(ok,message)=>{if(!ok)throw Error(`043BK.2 ${message}`)}
function bk2AsBK1(e:CombinedGroupPursuitEvidence):CombinedSurfaceEvidence{
 return {...e,mode:'043BK1_combined_surface_terrain_weather_v1',policy:COMBINED_SURFACE_POLICY}
}
function validateBK2(e:CombinedGroupPursuitEvidence){
 bk2Fail(e&&e.provenance==='synthetic_review_fixture'&&e.mode==='043BK2_combined_group_pursuit_v1','explicit 043BK.2 mode is required')
 bk2Fail(eq(e.policy,COMBINED_GROUP_PURSUIT_POLICY),'unsupported group pursuit policy')
 const base=bk2AsBK1(e),validated=validateEvidence(base)
 bk2Fail(Object.keys(e).sort().join(',')==='descendingCapabilities,materialSegments,mode,openingWeather,policy,provenance,roadGeometry,stage,supply,weatherIntervals,wetnessIntervals',
  'unknown or missing group pursuit evidence fields')
 bk2Fail(validated.initial.groups[Object.keys(validated.initial.groups)[0]].riderIds.length>=24,'at least 24 stage riders are required')
 return {...validated,base}
}
function bk2Physics(e:CombinedSurfaceEvidence,caps:ReadonlyMap<string,number>,ids:readonly string[],energies:Readonly<Record<string,number>>,km:number,second:number,weatherFactor:number){
 const riders=ids.map(id=>({...e.stage.riders.find(r=>r.riderId===id)! as RiderState,stageStatus:'racing',energy:energies[id]})) as RiderState[]
 const terrain=terrainAt(e,riders,km),material=surfaceAt(e.materialSegments,km),road=roadWitness(e,caps,ids,km,second)
 const factors=ids.map(id=>cobbledSurfaceEffects(material.surface,cobbledSuitabilityScore(attrForCobble(e.stage.riders.find(r=>r.riderId===id) as RiderState)),COBBLED_POLICY))
 const cobbleSpeed=factors.reduce((a,f)=>a+f.speedFactor,0)/factors.length
 const speed=calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:terrain.appliedSpeedKmh,cobbledSpeedFactor:cobbleSpeed,
  weatherSpeedFactor:weatherFactor,maximumSpeedKmh:e.stage.settings.maximumSpeedKmh,tractionCapKmh:road.groupSpeedCapKmh})
 return {terrain,material,road,factors,cobbleSpeed,speed}
}
function bk2Enrich(e:CombinedSurfaceEvidence,caps:ReadonlyMap<string,number>,ids:readonly string[],energies:Readonly<Record<string,number>>,
 slices:ReturnType<typeof integrateDynamicCourseWindTick>['slices'],weather:DynamicRaceWeather):BK2Slice[]{
 return slices.map(s=>{
  const second=s.weather!.fromSecond,source=sourceWeatherAt(weather,second),material=surfaceAt(e.materialSegments,s.fromKm)
  const physics=bk2Physics(e,caps,ids,energies,s.fromKm,second,s.weather!.speedMultiplier)
  return {...s,groupId:'',riderIds:ids.slice(),raceSecond:second,materialSurface:material.surface,materialFromKm:material.fromKm,materialToKm:material.toKm,
   roadConstraint:physics.road,sourceWeatherSnapshotId:source.id,wetnessIntervalId:wetAt(e.wetnessIntervals,second).id,
   terrainAppliedSpeedKmh:physics.terrain.appliedSpeedKmh,terrainReferenceSpeedKmh:physics.terrain.adjustedBaseSpeedKmh,
   cobbledGroupSpeedFactor:physics.cobbleSpeed,surfaceEnergyMultiplierByRider:Object.fromEntries(ids.map(id=>[id,
    cobbledSurfaceEffects(material.surface,cobbledSuitabilityScore(attrForCobble(e.stage.riders.find(r=>r.riderId===id) as RiderState)),COBBLED_POLICY).energyMultiplier]))}
 })
}
function bk2Work(e:CombinedSurfaceEvidence,ids:readonly string[],opening:Readonly<Record<string,number>>,slices:readonly BK2Slice[]){
 const rows:any[]=[];const after:Record<string,number>={}
 for(const id of ids){
  const rider=e.stage.riders.find(r=>r.riderId===id)! as RiderState
  if(!slices.length)continue
  const work=calculateCourseWindEnergy({currentEnergy:opening[id],baseSpeedKmh:e.stage.settings.maximumSpeedKmh,gradientPercent:0,
   stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,recovery:rider.attributes.recovery},slices,e.supply[id],undefined,e.openingWeather,
   {baseSpeedKmhBySlice:slices.map(s=>s.terrainReferenceSpeedKmh),additionalEnergyMultiplierBySlice:slices.map(s=>s.surfaceEnergyMultiplierByRider[id])})
  after[id]=work.nextEnergy;rows.push({riderId:id,openingEnergy:opening[id],energy:work.nextEnergy,energyCost:work.energyCost,uncappedCost:work.uncappedCost,
   supplyMultiplier:e.supply[id],workloadSlices:work.rows})
 }
 return {rows,after}
}
function bk2Movement(e:CombinedSurfaceEvidence,caps:ReadonlyMap<string,number>,group:BK2Group,weather:DynamicRaceWeather,combined:DynamicRaceWeather,
 second:number,duration:number,boundaries:readonly number[]){
 const roster=group.riderIds.slice().sort(),opening={...group.energy}
 const movement=integrateDynamicCourseWindTick(combined,e.stage.distanceKm,group.position,second,duration,(factor,km,time)=>
  bk2Physics(e,caps,roster,opening,km??group.position,time??second,factor).speed,boundaries)
 const slices=bk2Enrich(e,caps,roster,opening,movement.slices,weather).map(s=>({...s,groupId:group.groupId}))
 const work=bk2Work(e,roster,opening,slices)
 return {movement:{...movement,slices},work,opening}
}
function bk2PositionAt(slices:readonly BK2Slice[],startKm:number,atOffset:number){
 let elapsed=0,position=startKm
 for(const s of slices){if(atOffset<=elapsed+s.seconds+1e-10)return s.fromKm+s.speedKmh*Math.max(0,atOffset-elapsed)/3600
  elapsed+=s.seconds;position=s.toKm}
 return position
}
function bk2PathAt(segments:readonly any[],at:number){
 let position=segments[0]?.fromKm??0
 for(const segment of segments){if(at<=segment.toSecond+1e-10)return bk2PositionAt(segment.slices,segment.fromKm,Math.max(segment.fromSecond,at)-segment.fromSecond)
  position=segment.toKm}
 return position
}
function bk2FindContact(a:any,b:any,tickSecond:number,horizon:number){
 // Piecewise-linear trajectories are compared at every union of slice boundaries.
 const cuts=new Set<number>([0,horizon]);for(const x of [a,b]){let t=0;for(const s of x){cuts.add(t);t+=s.seconds;cuts.add(Math.min(horizon,t))}}
 const sorted=[...cuts].filter(t=>t>=0&&t<=horizon).sort((x,y)=>x-y)
 const position=(slices:readonly BK2Slice[],offset:number)=>bk2PositionAt(slices,slices[0]?.fromKm??0,offset)
 for(let i=1;i<sorted.length;i++){
  const lo=sorted[i-1],hi=sorted[i],gapLo=position(a,lo)-position(b,lo),gapHi=position(a,hi)-position(b,hi)
  if(gapLo< -1e-9&&gapHi>=-1e-9){const fraction=gapLo/(gapLo-gapHi);return lo+(hi-lo)*fraction}
 }
 return null
}
function bk2Truncate(slices:readonly BK2Slice[],seconds:number){
 let left=seconds;const out:BK2Slice[]=[]
 for(const slice of slices){if(left<=1e-10)break;const used=Math.min(left,slice.seconds),distance=slice.speedKmh*used/3600
  out.push({...slice,seconds:used,toKm:slice.fromKm+distance,weather:{...slice.weather!,toSecond:slice.weather!.fromSecond+used}});left-=used}
 return out
}

/** Complete offline synthetic race. Splits happen at tick boundaries; at most
 * one physical contact is admitted per tick. Contact terminates both old
 * paths; merged membership receives a fresh remainder, or starts at the next
 * tick opening when contact is exactly on the world-tick boundary. */
export function runCombinedGroupPursuitPhysicalStage(e:CombinedGroupPursuitEvidence):CombinedGroupPursuitReceipt{
 const {initial,weather,caps,base}=validateBK2(e),combined=combineTimelines(base,weather),ids=initial.groups[Object.keys(initial.groups)[0]].riderIds.slice().sort(),boundaries=allSpatialBoundaries(base)
 let groups:BK2Group[]=[{groupId:'g0',riderIds:ids,position:0,energy:Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])),
  exposure:Object.fromEntries(ids.map(id=>[id,0])),targetGroupId:null,finished:false}]
 const usedIds=new Set(['g0']),finishedAt:Record<string,number>={},terminalEnergy:Record<string,number>=Object.fromEntries(ids.map(id=>[id,initial.riders[id].energy])),ticks:any[]=[],raceSecond=0;let second=raceSecond,guard=0
 while(groups.some(g=>!g.finished)){
  bk2Fail(++guard<100000,'stage exceeded deterministic tick bound')
  const active=groups.filter(g=>!g.finished),pre=active.map(g=>({group:g,...bk2Movement(base,caps,g,weather,combined,second,e.stage.settings.tickSeconds,boundaries)}))
  let contacts:any[]=[]
  for(let i=0;i<pre.length;i++)for(let j=i+1;j<pre.length;j++){
   const x=pre[i],y=pre[j];let follower:any,target:any
   if(x.group.targetGroupId===y.group.groupId){follower=x;target=y}else if(y.group.targetGroupId===x.group.groupId){follower=y;target=x}else continue
   if(follower.group.position>=target.group.position-1e-9)continue
   const at=bk2FindContact(follower.movement.slices,target.movement.slices,second,
    Math.min(follower.movement.elapsedSeconds,target.movement.elapsedSeconds))
   const sharedHorizon=Math.min(follower.movement.elapsedSeconds,target.movement.elapsedSeconds)
   if(at!==null&&at>1e-9&&at<=sharedHorizon&&!follower.movement.finished&&!target.movement.finished){
    const position=bk2PathAt([{fromKm:follower.group.position,toKm:0,fromSecond:second,toSecond:second+at,slices:follower.movement.slices}],second+at)
    contacts.push({follower,target,at,position})
   }
  }
  bk2Fail(contacts.length<=1,'multiple simultaneous contacts in one tick are outside the admitted topology')
  const rows:any[]=[];const next:BK2Group[]=[];let tickElapsed=e.stage.settings.tickSeconds,contact=contacts[0]
  const skipped=new Set<string>()
  if(contact){
   const {follower,target,at,position}=contact;tickElapsed=Math.max(...pre.map(x=>Math.min(x.movement.elapsedSeconds,e.stage.settings.tickSeconds)))
   const fPrefix=bk2Truncate(follower.movement.slices,at),tPrefix=bk2Truncate(target.movement.slices,at)
   const fWork=bk2Work(base,follower.group.riderIds,follower.group.energy,fPrefix),tWork=bk2Work(base,target.group.riderIds,target.group.energy,tPrefix)
   Object.assign(terminalEnergy,fWork.after,tWork.after)
   const joinedIds=[...follower.group.riderIds,...target.group.riderIds].sort(),joinedEnergy={...fWork.after,...tWork.after}
   const mergeId=[follower.group.groupId,target.group.groupId].sort().join('+')
   const joinedExposure:Record<string,number>={}
   for(const id of follower.group.riderIds)joinedExposure[id]=follower.group.exposure[id]??0
   for(const id of target.group.riderIds)joinedExposure[id]=target.group.exposure[id]??0
   for(const [memberIds,path] of [[follower.group.riderIds,fPrefix],[target.group.riderIds,tPrefix]] as const)
    for(const s of path)for(const id of memberIds)joinedExposure[id]=s.materialSurface==='asphalt'?0:(joinedExposure[id]??0)+s.seconds
   const merged:BK2Group={groupId:mergeId,riderIds:joinedIds,position,energy:joinedEnergy,exposure:joinedExposure,targetGroupId:null,finished:false}
   const remainder=tickElapsed-at
   bk2Fail(remainder>=-1e-9,'contact cannot occur after the world tick boundary')
   // Boundary contact changes membership at the next tick opening. Never
   // manufacture a zero-duration movement slice for a just-merged group.
   const mergedMove=remainder>1e-9?bk2Movement(base,caps,merged,weather,combined,second+at,remainder,boundaries):null
   const tickOpeningEnergy={...follower.group.energy,...target.group.energy},totalUncapped:Record<string,number>={}
   for(const id of joinedIds){
    const prefix=(fWork.rows.find(row=>row.riderId===id)?.uncappedCost??0)+(tWork.rows.find(row=>row.riderId===id)?.uncappedCost??0)
    const suffix=mergedMove?.work.rows.find(row=>row.riderId===id)?.uncappedCost??0,total=prefix+suffix
    totalUncapped[id]=total
    const terminal=Math.max(0,tickOpeningEnergy[id]-total)
    terminalEnergy[id]=terminal;if(mergedMove)mergedMove.work.after[id]=terminal
    const row=mergedMove?.work.rows.find(row=>row.riderId===id)
    if(row){row.tickOpeningEnergy=tickOpeningEnergy[id];row.tickUncappedCost=total;row.tickTerminalEnergy=terminal}
   }
   if(mergedMove)for(const s of mergedMove.movement.slices)for(const id of joinedIds)merged.exposure[id]=s.materialSurface==='asphalt'?0:(merged.exposure[id]??0)+s.seconds
   const rowsBefore=[{group:follower.group,fromSecond:second,toSecond:second+at,slices:fPrefix,work:fWork},
    {group:target.group,fromSecond:second,toSecond:second+at,slices:tPrefix,work:tWork}]
   rows.push(...rowsBefore.map(x=>({groupId:x.group.groupId,riderIds:x.group.riderIds,fromSecond:x.fromSecond,toSecond:x.toSecond,
    fromKm:x.slices[0]?.fromKm??x.group.position,toKm:x.slices.at(-1)?.toKm??x.group.position,slices:x.slices,riders:x.work.rows,finished:false})))
   if(mergedMove){rows.push({groupId:mergeId,riderIds:joinedIds,fromSecond:second+at,toSecond:second+at+mergedMove.movement.elapsedSeconds,
    fromKm:position,toKm:mergedMove.movement.nextDistanceKm,slices:mergedMove.movement.slices,riders:mergedMove.work.rows,finished:mergedMove.movement.finished})
    Object.assign(terminalEnergy,mergedMove.work.after)}
   for(const g of pre)if(g.group.groupId!==follower.group.groupId&&g.group.groupId!==target.group.groupId){
    const path=g.movement.slices,work=g.work;rows.push({groupId:g.group.groupId,riderIds:g.group.riderIds,fromSecond:second,toSecond:second+g.movement.elapsedSeconds,
     fromKm:g.group.position,toKm:g.movement.nextDistanceKm,slices:path,riders:work.rows,finished:g.movement.finished})
    Object.assign(terminalEnergy,work.after)
    next.push({...g.group,position:g.movement.nextDistanceKm,energy:work.after,finished:g.movement.finished})
   }
   if(mergedMove?.movement.finished){for(const id of joinedIds)finishedAt[id]=second+at+mergedMove.movement.elapsedSeconds}
   next.push({...merged,position:mergedMove?.movement.nextDistanceKm??position,energy:mergedMove?.work.after??joinedEnergy,exposure:merged.exposure,finished:mergedMove?.movement.finished??false})
   const contactEvent={atSecond:second+at,atKm:position,followerGroupId:follower.group.groupId,targetGroupId:target.group.groupId,mergedGroupId:mergeId,riderIds:joinedIds}
   skipped.add(follower.group.groupId);skipped.add(target.group.groupId)
   ;(contact as any).event=contactEvent
  }
  for(const item of pre){const g=item.group;if(skipped.has(g.groupId))continue
   const m=item.movement,w=item.work,exposure={...g.exposure}
   Object.assign(terminalEnergy,w.after)
   for(const s of m.slices)for(const id of g.riderIds)exposure[id]=s.materialSurface==='asphalt'?0:(exposure[id]??0)+s.seconds
   const current=surfaceAt(base.materialSegments,Math.min(m.nextDistanceKm,e.stage.distanceKm-1e-9)).surface
   const memberScores=g.riderIds.map(id=>({id,score:cobbledSuitabilityScore(attrForCobble(initial.riders[id])),exposure:exposure[id]??0}))
   const avg=memberScores.reduce((n,r)=>n+r.score,0)/memberScores.length
   const activeCount=groups.filter(group=>!group.finished).length
   const eventEligible=!m.finished&&memberScores.length>1&&current!=='asphalt'&&activeCount+rows.filter(row=>row.splitAfter).length<COBBLED_POLICY.maximumGroups
   let split:any=null
   if(eventEligible){
    const candidates=memberScores.filter(r=>avg-r.score>=COBBLED_POLICY.separationMinimumSkillGap&&r.exposure>=COBBLED_POLICY.separationExposureSeconds)
    const candidateFront=g.riderIds.filter(id=>!candidates.some(r=>r.id===id)),atKm=m.nextDistanceKm,atSecond=second+m.elapsedSeconds
    const weatherFactor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,atSecond).weather,atKm).speedMultiplier
    const candidateFrontSpeed=candidateFront.length?bk2Physics(base,caps,candidateFront,w.after,atKm,atSecond,weatherFactor).speed:0
    const weak=candidates.filter(r=>candidateFrontSpeed>bk2Physics(base,caps,[r.id],w.after,atKm,atSecond,weatherFactor).speed+1e-10)
    if(weak.length>0&&weak.length<g.riderIds.length){
     const weakIds=weak.map(r=>r.id).sort(),frontIds=g.riderIds.filter(id=>!weakIds.includes(id))
     const retained=bk2Physics(base,caps,frontIds,w.after,atKm,atSecond,weatherFactor).speed
     const dropped=bk2Physics(base,caps,weakIds,w.after,atKm,atSecond,weatherFactor).speed
     if(retained>dropped+1e-10){
      const newId=`${g.groupId}:cobble:${atSecond}`;bk2Fail(!usedIds.has(newId),'generated group identifier collision');usedIds.add(newId)
      const deficits=Object.fromEntries(weak.map(x=>[x.id,retained-bk2Physics(base,caps,[x.id],w.after,atKm,atSecond,weatherFactor).speed]))
      split={raceSecond:atSecond,kilometre:atKm,sourceGroupId:g.groupId,frontGroupId:g.groupId,droppedGroupId:newId,riderIds:weakIds,
       paceDeficitsKmh:deficits,frontConstrainedSpeedKmh:retained,droppedConstrainedSpeedKmh:dropped}
      next.push({groupId:g.groupId,riderIds:frontIds,position:atKm,energy:Object.fromEntries(frontIds.map(id=>[id,w.after[id]])),
       exposure:Object.fromEntries(frontIds.map(id=>[id,exposure[id]])),targetGroupId:g.targetGroupId,finished:false})
      next.push({groupId:newId,riderIds:weakIds,position:atKm,energy:Object.fromEntries(weakIds.map(id=>[id,w.after[id]])),
       exposure:Object.fromEntries(weakIds.map(id=>[id,exposure[id]])),targetGroupId:g.groupId,finished:false})
     }
    }
   }
   rows.push({groupId:g.groupId,riderIds:g.riderIds,fromSecond:second,toSecond:second+m.elapsedSeconds,fromKm:g.position,toKm:m.nextDistanceKm,
    slices:m.slices,riders:w.rows,finished:m.finished,splitAfter:split})
   if(m.finished){for(const id of g.riderIds)finishedAt[id]=second+m.elapsedSeconds;next.push({...g,position:m.nextDistanceKm,energy:w.after,exposure,finished:true})}
   else if(!split)next.push({...g,position:m.nextDistanceKm,energy:w.after,exposure,finished:false})
  }
  groups=next.sort((a,b)=>a.groupId.localeCompare(b.groupId));bk2Fail(groups.filter(g=>!g.finished).length<=COBBLED_POLICY.maximumGroups,'active group bound exceeded')
  const elapsed=Math.max(...rows.map(r=>r.toSecond-second));bk2Fail(elapsed>0,'world tick did not advance')
  ticks.push({raceSecond:second,elapsedSeconds:elapsed,groups:rows,separations:rows.flatMap(r=>r.splitAfter?[r.splitAfter]:[]),contacts:contact?.event?[contact.event]:[]})
  second+=elapsed
 }
 const classification=ids.map(riderId=>({riderId,finishTimeSeconds:finishedAt[riderId],energy:terminalEnergy[riderId],rank:0}))
  .sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((r,i)=>({...r,rank:i+1}))
 const baseValue={evidenceSha256:createCanonicalHashedValue(e).hash,ticks,classification,classificationSha256:createCanonicalHashedValue(classification).hash,
  terminalEnergy:Object.fromEntries(ids.map(id=>[id,classification.find(r=>r.riderId===id)!.energy])),official:false as const,hostedWriteAllowed:false as const,
  sportingAllowed:false as const,accountingAllowed:false as const}
 return {...baseValue,evidence:e,hash:createCanonicalHashedValue(baseValue).hash}
}
export function auditCombinedGroupPursuitReceipt(e:CombinedGroupPursuitEvidence,receipt:CombinedGroupPursuitReceipt):true{
 const {initial,weather,caps,base}=validateBK2(e);bk2Fail(receipt&&receipt.official===false&&receipt.hostedWriteAllowed===false&&receipt.sportingAllowed===false&&receipt.accountingAllowed===false,'authority flags are invalid')
 bk2Fail(eq(receipt.evidence,e)&&receipt.evidenceSha256===createCanonicalHashedValue(e).hash,'receipt is not bound to exact frozen evidence')
 bk2Fail(Array.isArray(receipt.ticks)&&receipt.ticks.length>0,'empty or malformed race receipt')
 const digest={evidenceSha256:receipt.evidenceSha256,ticks:receipt.ticks,classification:receipt.classification,classificationSha256:receipt.classificationSha256,
  terminalEnergy:receipt.terminalEnergy,official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 bk2Fail(receipt.hash===createCanonicalHashedValue(digest).hash,'canonical race digest mismatch')
 const allRiders=new Set(e.stage.riders.map(r=>r.riderId));let priorSecond=0
 for(const tick of receipt.ticks){
  bk2Fail(tick.raceSecond===priorSecond&&Number.isFinite(tick.elapsedSeconds)&&tick.elapsedSeconds>0&&Array.isArray(tick.groups)&&tick.groups.length>0,'tick chronology is invalid')
  const intervals=new Map<string,Array<[number,number]>>();let contactCount=0
  for(const row of tick.groups){
   bk2Fail(typeof row.groupId==='string'&&Array.isArray(row.riderIds)&&row.riderIds.length>0&&Array.isArray(row.slices)&&row.slices.length>0&&Array.isArray(row.riders),
    'malformed physical group row')
   bk2Fail(Number.isFinite(row.fromSecond)&&Number.isFinite(row.toSecond)&&row.toSecond>row.fromSecond,'group segment has invalid time coverage')
   for(const id of row.riderIds){bk2Fail(allRiders.has(id),'unknown rider membership in a tick');const list=intervals.get(id)??[];list.push([row.fromSecond,row.toSecond]);intervals.set(id,list)}
   for(const s of row.slices)bk2Fail(Number.isFinite(s.seconds)&&s.seconds>0&&s.toKm>=s.fromKm&&
    close(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600)&&eq(s.riderIds,row.riderIds)&&s.groupId===row.groupId,
    'invalid group path slice or membership witness')
   bk2Fail(row.riders.length===row.riderIds.length,'segment workload roster is incomplete')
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
     const cost=gross*canonical.efficiencyMultiplier*s.energyMultiplier*s.surfaceEnergyMultiplierByRider[work.riderId]*e.supply[work.riderId]
     bk2Fail(close(actual.grossCost,gross)&&close(actual.efficiencyMultiplier,canonical.efficiencyMultiplier)&&close(actual.uncappedCost,cost),
      'independent canonical per-slice workload differs from receipt')
     independentCost+=cost
     const sourceWeather=sourceWeatherAt(weather,s.weather!.fromSecond).weather,expectedEffects=calculateWeatherPerformanceEffects(sourceWeather,s.fromKm)
     const physical=bk2Physics(base,caps,row.riderIds,Object.fromEntries(row.riders.map((r:any)=>[r.riderId,r.openingEnergy])),s.fromKm,s.weather!.fromSecond,s.weather!.speedMultiplier)
     bk2Fail(close(s.weather!.speedMultiplier,expectedEffects.speedMultiplier)&&close(s.weather!.fatigueMultiplier,expectedEffects.fatigueGainMultiplier)&&
      s.sourceWeatherSnapshotId===sourceWeatherAt(weather,s.weather!.fromSecond).id&&
      s.materialSurface===surfaceAt(base.materialSegments,s.fromKm).surface&&s.wetnessIntervalId===wetAt(e.wetnessIntervals,s.weather!.fromSecond).id&&
      close(s.speedKmh,physical.speed)&&eq(s.roadConstraint,physical.road)&&
      close(s.terrainAppliedSpeedKmh,physical.terrain.appliedSpeedKmh)&&close(s.terrainReferenceSpeedKmh,physical.terrain.adjustedBaseSpeedKmh)&&
      close(s.cobbledGroupSpeedFactor,physical.cobbleSpeed)&&close(s.energyMultiplier,Math.max(expectedEffects.energyConsumptionMultiplier,expectedEffects.staminaConsumptionMultiplier)),
      'group-local weather, terrain, material, wet-road or membership physics witness differs')
    }
    bk2Fail(close(independentCost,work.uncappedCost)&&close(work.energy,Math.max(0,work.openingEnergy-independentCost)),
     'segment accumulated energy and terminal reserve are inconsistent')
   }
   if(row.groupId.includes('+'))contactCount++
  }
  for(const ranges of intervals.values()){
   ranges.sort((a,b)=>a[0]-b[0]);for(let i=1;i<ranges.length;i++)bk2Fail(close(ranges[i-1][1],ranges[i][0]),'same rider has overlapping or discontinuous paths inside a tick')
  }
  for(const event of tick.contacts){
   const follower=tick.groups.find((g:any)=>g.groupId===event.followerGroupId),target=tick.groups.find((g:any)=>g.groupId===event.targetGroupId)
   const merged=tick.groups.find((g:any)=>g.groupId===event.mergedGroupId)
   const boundaryContact=close(event.atSecond,tick.raceSecond+tick.elapsedSeconds)
   const nextMerged=receipt.ticks.find((candidate:any)=>close(candidate.raceSecond,event.atSecond))?.groups.find((g:any)=>g.groupId===event.mergedGroupId)
   const pathEndsAtContact=follower&&target&&close(follower.toSecond,event.atSecond)&&close(target.toSecond,event.atSecond)&&
    close(follower.toKm,event.atKm)&&close(target.toKm,event.atKm)
   const mergedAtContact=merged&&close(merged.fromSecond,event.atSecond)&&close(merged.fromKm,event.atKm)&&
    eq(merged.riderIds,[...follower.riderIds,...target.riderIds].sort())&&merged.slices[0]?.seconds>0
   const mergedAtNextTick=boundaryContact&&!merged&&nextMerged&&close(nextMerged.fromSecond,event.atSecond)&&close(nextMerged.fromKm,event.atKm)&&
    eq(nextMerged.riderIds,[...follower.riderIds,...target.riderIds].sort())
   bk2Fail(pathEndsAtContact&&(mergedAtContact||mergedAtNextTick),
    'contact must reconcile exact moving paths and continue at the in-tick remainder or next tick opening')
   const pathPosition=(row:any,offset:number)=>{let left=offset;for(const s of row.slices){if(left<=s.seconds+1e-10)return s.fromKm+s.speedKmh*Math.max(0,left)/3600;left-=s.seconds}return row.toKm}
   const horizon=event.atSecond-tick.raceSecond,offsets=new Set<number>([0,horizon])
   for(const row of [follower,target]){let t=0;for(const s of row.slices){t+=s.seconds;offsets.add(t)}}
   const ordered=[...offsets].filter(x=>x>=0&&x<=horizon+1e-8).sort((a,b)=>a-b);let independentlySolved:number|null=null
   for(let i=1;i<ordered.length;i++){
    const lo=ordered[i-1],hi=ordered[i],gap0=pathPosition(follower,lo)-pathPosition(target,lo),gap1=pathPosition(follower,hi)-pathPosition(target,hi)
    if(gap0< -1e-9&&gap1>=-1e-9){independentlySolved=lo+(hi-lo)*gap0/(gap0-gap1);break}
   }
   bk2Fail(independentlySolved!==null&&close(tick.raceSecond+independentlySolved,event.atSecond)&&
    close(pathPosition(follower,independentlySolved),event.atKm)&&close(pathPosition(target,independentlySolved),event.atKm)&&
    follower.finished===false&&target.finished===false,'independent piecewise contact solve or finish-boundary guard failed')
  }
  bk2Fail(close(Math.max(...tick.groups.map((g:any)=>g.toSecond))-tick.raceSecond,tick.elapsedSeconds),'world tick elapsed summary is invalid')
  for(const event of tick.separations){
   const parent=tick.groups.find((g:any)=>g.groupId===event.sourceGroupId),dropped=event.droppedGroupId
   bk2Fail(parent&&event.raceSecond===parent.toSecond&&event.kilometre===parent.toKm&&Array.isArray(event.riderIds)&&
    event.riderIds.every((id:string)=>parent.riderIds.includes(id))&&typeof dropped==='string'&&dropped===`${event.sourceGroupId}:cobble:${event.raceSecond}`,
    'split identity, timing, position or source membership is inconsistent')
   const weakIds=[...event.riderIds].sort(),scores=Object.fromEntries(parent.riderIds.map((id:string)=>[id,cobbledSuitabilityScore(attrForCobble(initial.riders[id]))]))
   const average=parent.riderIds.reduce((sum:number,id:string)=>sum+scores[id],0)/parent.riderIds.length
   const exposure:Record<string,number>=Object.fromEntries(parent.riderIds.map((id:string)=>[id,0]))
   for(const pastTick of receipt.ticks){for(const segment of pastTick.groups){if(segment.toSecond>event.raceSecond+1e-9)continue
    for(const s of segment.slices){if(s.weather!.fromSecond+s.seconds>event.raceSecond+1e-9)continue
     for(const id of segment.riderIds)if(Object.hasOwn(exposure,id))exposure[id]=s.materialSurface==='asphalt'?0:(exposure[id]??0)+s.seconds
    }
   }}
   const weatherFactor=calculateWeatherPerformanceEffects(sourceWeatherAt(weather,event.raceSecond).weather,event.kilometre).speedMultiplier
   const energy=Object.fromEntries(parent.riders.map((r:any)=>[r.riderId,r.energy]))
   const candidates=parent.riderIds.filter((id:string)=>average-scores[id]>=COBBLED_POLICY.separationMinimumSkillGap&&exposure[id]>=COBBLED_POLICY.separationExposureSeconds)
   const candidateFront=parent.riderIds.filter((id:string)=>!candidates.includes(id)).sort()
   const candidateFrontSpeed=candidateFront.length?bk2Physics(base,caps,candidateFront,energy,event.kilometre,event.raceSecond,weatherFactor).speed:0
   const expectedWeak=candidates.filter((id:string)=>candidateFrontSpeed>bk2Physics(base,caps,[id],energy,event.kilometre,event.raceSecond,weatherFactor).speed+1e-10).sort()
   const frontIds=parent.riderIds.filter((id:string)=>!weakIds.includes(id)).sort()
   const frontSpeed=bk2Physics(base,caps,frontIds,energy,event.kilometre,event.raceSecond,weatherFactor).speed
   const droppedSpeed=bk2Physics(base,caps,weakIds,energy,event.kilometre,event.raceSecond,weatherFactor).speed
   const deficits=Object.fromEntries(weakIds.map((id:string)=>[id,frontSpeed-bk2Physics(base,caps,[id],energy,event.kilometre,event.raceSecond,weatherFactor).speed]))
   bk2Fail(eq(weakIds,expectedWeak)&&frontSpeed>droppedSpeed+1e-10&&eq(event.paceDeficitsKmh,deficits)&&
    close(event.frontConstrainedSpeedKmh,frontSpeed)&&close(event.droppedConstrainedSpeedKmh,droppedSpeed)&&
    surfaceAt(base.materialSegments,event.kilometre-1e-9).surface!=='asphalt',
    'independent cobble exposure, constrained cohort speeds or individual deficit evidence failed')
   const following=receipt.ticks.find((candidate:any)=>close(candidate.raceSecond,event.raceSecond))
   const frontOpen=following?.groups.find((g:any)=>g.groupId===event.frontGroupId),dropOpen=following?.groups.find((g:any)=>g.groupId===event.droppedGroupId)
   bk2Fail(frontOpen&&dropOpen&&close(frontOpen.fromKm,event.kilometre)&&close(dropOpen.fromKm,event.kilometre)&&
    eq([...frontOpen.riderIds,...dropOpen.riderIds].sort(),parent.riderIds.slice().sort()),'split must preserve a common physical position and complete membership')
  }
  bk2Fail(contactCount<=1&&tick.contacts.length<=1,'multiple merged topologies in one tick are unsupported')
  for(const id of tick.separations.flatMap((s:any)=>s.riderIds))bk2Fail(allRiders.has(id),'split contains unknown rider')
  priorSecond+=tick.elapsedSeconds
 }
 const replay=runCombinedGroupPursuitPhysicalStage(e)
 bk2Fail(eq(receipt,replay),'independent topology, movement, contact, workload or classification replay differs')
 return true
}
export function verifyCombinedGroupPursuitReplay(e:CombinedGroupPursuitEvidence,receipt:CombinedGroupPursuitReceipt){
 try{auditCombinedGroupPursuitReceipt(e,receipt);return eq(receipt,runCombinedGroupPursuitPhysicalStage(e))}catch{return false}
}
