// Isolated 043BD integration primitive. Not connected to runtime authority.
import type {StageWeatherInput} from '../domain/StageInput'
import {validateCourseBearingSegments} from './directionalWindEffects'
import {calculateWeatherPerformanceEffects} from './weatherPerformanceEffects'
import type {DynamicRaceWeather} from './dynamicRaceWeather'

export interface WindTickSlice {
 readonly fromKm:number
 readonly toKm:number
 readonly seconds:number
 readonly speedKmh:number
 readonly energyMultiplier:number
}
export type RoadConstraintWitness=Readonly<{surface:'dry'|'wet'|'saturated';cornerRadiusMeters:number|null;gradientPercent:number;segmentFromKm:number;segmentToKm:number;profileBoundaryKm:number;groupSpeedCapKmh:number;riderCapsKmh:readonly {riderId:string;speedCapKmh:number}[]}>
export type WeatherAwareWindTickSlice=WindTickSlice&{
 readonly weather?:Readonly<{snapshotId:string;fromSecond:number;toSecond:number;speedMultiplier:number;fatigueMultiplier:number}>
}

/** Split elapsed time first, using the accepted distance integrator in each window. */
export function integrateDynamicCourseWindTick(
 timeline:DynamicRaceWeather,stageDistanceKm:number,startKm:number,raceSecond:number,
 tickSeconds:number,speedAt:(speedMultiplier:number,positionKm?:number,raceSecond?:number)=>number,
 additionalBoundariesKm?:readonly number[],
):Omit<ReturnType<typeof integrateCourseWindTick>,'slices'>&{slices:WeatherAwareWindTickSlice[]}{
 if(!Number.isFinite(stageDistanceKm)||stageDistanceKm<=0||!Number.isFinite(raceSecond)||raceSecond<0||!Number.isFinite(tickSeconds)||tickSeconds<=0||
  !Number.isFinite(startKm)||startKm<0||startKm>stageDistanceKm)throw Error('invalid dynamic wind bounds')
 validateCourseBearingSegments(timeline.opening,stageDistanceKm)
 const end=raceSecond+tickSeconds,slices:WeatherAwareWindTickSlice[]=[]
 if(!Number.isFinite(end)||end<=raceSecond)throw Error('invalid dynamic tick horizon')
 let position=startKm,second=raceSecond,elapsed=0
 for(let i=timeline.indexAt(raceSecond);second<end&&position<stageDistanceKm;i++){
  const interval=timeline.intervals[i]
  const until=Math.min(end,timeline.intervals[i+1]?.fromSecond??end)
  const part=integrateCourseWindTick(interval.weather,stageDistanceKm,position,until-second,
   (factor,km,elapsed)=>speedAt(factor,km,second+(elapsed??0)),additionalBoundariesKm)
  let at=second
  for(const [index,s] of part.slices.entries()){
   const effects=calculateWeatherPerformanceEffects(interval.weather,s.fromKm)
   const toSecond=!part.finished&&index===part.slices.length-1?until:at+s.seconds
   slices.push({...s,weather:{snapshotId:interval.id,fromSecond:at,toSecond,
    speedMultiplier:effects.speedMultiplier,fatigueMultiplier:effects.fatigueGainMultiplier}})
   at=toSecond
  }
  position=part.nextDistanceKm
  elapsed=part.finished?second-raceSecond+part.elapsedSeconds:until-raceSecond
  second=until
 }
 return {slices,nextDistanceKm:position,elapsedSeconds:elapsed,finished:position===stageDistanceKm,
  averageSpeedKmh:elapsed>0?(position-startKm)*3600/elapsed:0}
}
export function integrateCourseWindTick(
 weather:StageWeatherInput, stageDistanceKm:number, startKm:number,
 tickSeconds:number, speedAt:(speedMultiplier:number,positionKm?:number,elapsedSeconds?:number)=>number,
 additionalBoundariesKm?:readonly number[],
){
 if(![stageDistanceKm,startKm,tickSeconds].every(Number.isFinite)||
 stageDistanceKm<=0||startKm<0||startKm>stageDistanceKm||tickSeconds<=0)
 throw Error('invalid wind integration bounds')
 if(additionalBoundariesKm!==undefined&&(!Array.isArray(additionalBoundariesKm)||additionalBoundariesKm.length>4096||
  additionalBoundariesKm.some(km=>!Number.isFinite(km)||km<0||km>stageDistanceKm)))
  throw Error('invalid additional course distance boundaries')
 validateCourseBearingSegments(weather,stageDistanceKm)
 const slices:WindTickSlice[]=[]
 let position=startKm, remaining=tickSeconds
 const boundaries=additionalBoundariesKm===undefined
  ?(weather.courseBearingSegments?.map(s=>s.toKm)??[stageDistanceKm])
  :[...new Set([...(weather.courseBearingSegments?.map(s=>s.toKm)??[]),...additionalBoundariesKm,stageDistanceKm])].sort((a,b)=>a-b)
 for(const boundary of boundaries){
  if(remaining<=0||position>=stageDistanceKm)break
  if(boundary<=position)continue
  const effects=calculateWeatherPerformanceEffects(weather,position)
  const speed=speedAt(effects.speedMultiplier,position,tickSeconds-remaining)
  if(!Number.isFinite(speed)||speed<0)throw Error('invalid wind integration speed')
  // A stationary group cannot reach a positive-distance boundary.
  const duration=speed===0?Infinity:(boundary-position)*3600/speed
  const reachesBoundary=duration<=remaining
  const seconds=reachesBoundary?duration:remaining
  const end=reachesBoundary?boundary:Math.min(boundary,position+speed*seconds/3600)
  slices.push({fromKm:position,toKm:end,seconds,speedKmh:speed,
   energyMultiplier:Math.max(effects.energyConsumptionMultiplier,effects.staminaConsumptionMultiplier)})
  position=end
  remaining=Math.max(0,remaining-seconds)
 }
 const elapsedSeconds=tickSeconds-remaining
 return {slices,nextDistanceKm:position,elapsedSeconds,
  finished:position===stageDistanceKm,
  averageSpeedKmh:elapsedSeconds>0?(position-startKm)*3600/elapsedSeconds:0}
}
