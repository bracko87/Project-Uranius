// Offline synthetic weather at absolute elapsed race seconds. The final
// interval persists until the last finisher. Geometry never varies over time.
import type {StageWeatherInput} from '../domain/StageInput'
import {validateCourseBearingSegments,calculateDirectionalWindEffects} from './directionalWindEffects'

export interface WeatherInterval {
 readonly id:string
 readonly fromSecond:number
 readonly condition:string
 readonly windSpeedKmh:number
 readonly windFromDegrees:number
 readonly averageTemperatureC:number
 readonly precipitationMm:number
}
const keys='averageTemperatureC,condition,fromSecond,id,precipitationMm,windFromDegrees,windSpeedKmh'
const bounded=(v:number,a:number,b:number)=>Number.isFinite(v)&&v>=a&&v<=b

export class DynamicRaceWeather {
 readonly intervals:readonly Readonly<{id:string;fromSecond:number;weather:StageWeatherInput}>[]
 readonly opening:StageWeatherInput

 constructor(opening:StageWeatherInput,distanceKm:number,entries:readonly WeatherInterval[],maximumIntervals=512) {
  if(opening.authority!=='stage_weather_snapshot'||opening.source!=='synthetic_review_fixture'||!opening.courseBearingSegments)
   throw Error('dynamic weather requires fixed synthetic course geometry')
  validateCourseBearingSegments(opening,distanceKm)
  calculateDirectionalWindEffects(opening)
  if(!Array.isArray(entries)||!Number.isInteger(maximumIntervals)||maximumIntervals<1||entries.length<1||entries.length>maximumIntervals||entries[0]?.fromSecond!==0)
   throw Error('dynamic weather requires a timeline starting at zero')
  const courseBearingSegments=Object.freeze(opening.courseBearingSegments.map(s=>Object.freeze({...s})))
  this.opening=Object.freeze({...opening,courseBearingSegments,directionalWind:Object.freeze({...opening.directionalWind!})})
  const ids=new Set<string>()
  this.intervals=Object.freeze(entries.map((e,i)=>{
   if(!e||Object.keys(e).sort().join(',')!==keys||typeof e.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(e.id)||ids.has(e.id)||
      !bounded(e.fromSecond,0,86400)||(i>0&&e.fromSecond<=entries[i-1].fromSecond)||
      !['clear','drizzle','rain','heavy_rain'].includes(e.condition)||!bounded(e.windSpeedKmh,0,50)||
      !bounded(e.windFromDegrees,0,360)||e.windFromDegrees===360||
      !bounded(e.averageTemperatureC,-10,45)||!bounded(e.precipitationMm,0,100))
    throw Error('invalid or conflicting dynamic weather interval')
   ids.add(e.id)
   const {condition,windSpeedKmh,averageTemperatureC,precipitationMm,windFromDegrees}=e
   if(i===0&&(opening.condition!==condition||opening.windSpeedKmh!==windSpeedKmh||
      opening.averageTemperatureC!==averageTemperatureC||opening.precipitationMm!==precipitationMm||
      opening.directionalWind!.windFromDegrees!==windFromDegrees))
    throw Error('opening weather conflicts with the first interval')
   const weather=i===0?this.opening:Object.freeze({...this.opening,condition,windSpeedKmh,averageTemperatureC,
    minimumTemperatureC:averageTemperatureC,maximumTemperatureC:averageTemperatureC,precipitationMm,
    directionalWind:Object.freeze({...this.opening.directionalWind!,windFromDegrees})})
   return Object.freeze({id:e.id,fromSecond:e.fromSecond,weather})
  }))
  Object.freeze(this)
 }

 indexAt(second:number):number {
  if(!Number.isFinite(second)||second<0)throw Error('invalid elapsed weather time')
  const next=this.intervals.findIndex(i=>i.fromSecond>second)
  return next<0?this.intervals.length-1:next-1
 }
}
