// 043BD offline workload primitive. Uses canonical one-second gross cost
// scaled by exact slice duration; no intermediate energy cap or rounding.
import {calculateRiderEnergyCost,type RiderEnergyCostInput} from './energyCost'
import type {WeatherAwareWindTickSlice,WindTickSlice} from './integrateCourseWindTick'
import type {StageWeatherInput} from '../domain/StageInput'
type RiderInput=Omit<RiderEnergyCostInput,'speedKmh'|'tickSeconds'>
export function calculateCourseWindEnergy(
 rider:RiderInput,slices:readonly WindTickSlice[],supplyMultiplier:number,
 shelterBySnapshotId?:Readonly<Record<string,number>>,
 courseWeather?:StageWeatherInput,
 options?:Readonly<{baseSpeedKmhBySlice?:readonly number[];additionalEnergyMultiplierBySlice?:readonly number[]}>,
){
 if(!Number.isFinite(supplyMultiplier)||supplyMultiplier<.9||supplyMultiplier>1)
  throw Error('invalid wind energy supply multiplier')
 if(!Number.isFinite(rider.currentEnergy)||rider.currentEnergy<0||rider.currentEnergy>100||!slices.length)
  throw Error('invalid wind energy reserve or empty workload')
 if(options?.baseSpeedKmhBySlice!==undefined&&(!Array.isArray(options.baseSpeedKmhBySlice)||options.baseSpeedKmhBySlice.length!==slices.length||
  options.baseSpeedKmhBySlice.some(v=>!Number.isFinite(v)||v<=0)))throw Error('invalid per-slice energy reference speed')
 if(options?.additionalEnergyMultiplierBySlice!==undefined&&(!Array.isArray(options.additionalEnergyMultiplierBySlice)||
  options.additionalEnergyMultiplierBySlice.length!==slices.length||
  options.additionalEnergyMultiplierBySlice.some(v=>!Number.isFinite(v)||v<.9||v>1.3)))throw Error('invalid per-slice additional energy multiplier')
 const rows=slices.map((s,i)=>{
  if(![s.fromKm,s.toKm,s.seconds,s.speedKmh,s.energyMultiplier].every(Number.isFinite)||
   s.fromKm<0||s.toKm<s.fromKm||s.seconds<=0||s.speedKmh<0||
   s.energyMultiplier<.895||s.energyMultiplier>1.75||
   (i>0&&s.fromKm!==slices[i-1].toKm)||
   Math.abs(s.toKm-s.fromKm-s.speedKmh*s.seconds/3600)>1e-9)
   throw Error('invalid wind workload slice')
  const weatherWitness=(s as WeatherAwareWindTickSlice).weather
  const snapshotId=weatherWitness?.snapshotId
  const bearingIndex=courseWeather?.courseBearingSegments?.findIndex(segment=>s.fromKm>=segment.fromKm&&s.fromKm<segment.toKm)??-1
  const compositeKey=snapshotId===undefined?undefined:`${snapshotId}#${bearingIndex}`
  const scheduleKey=compositeKey&&Object.hasOwn(shelterBySnapshotId??{},compositeKey)?compositeKey:snapshotId
  const shelterMultiplier=shelterBySnapshotId===undefined?1:scheduleKey&&Object.hasOwn(shelterBySnapshotId,scheduleKey)
   ?shelterBySnapshotId[scheduleKey]:NaN
  if(!Number.isFinite(shelterMultiplier)||shelterMultiplier<.9||shelterMultiplier>1)
   throw Error('missing or invalid exact-slice echelon shelter multiplier')
  const roadGradient=(s as WindTickSlice&{roadConstraint?:{gradientPercent:number}}).roadConstraint?.gradientPercent
  const baseSpeedKmh=options?.baseSpeedKmhBySlice?.[i]??rider.baseSpeedKmh
  const additionalEnergyMultiplier=options?.additionalEnergyMultiplierBySlice?.[i]??1
  const canonical=calculateRiderEnergyCost({...rider,baseSpeedKmh,...(roadGradient===undefined?{}:{gradientPercent:roadGradient}),speedKmh:s.speedKmh,tickSeconds:1})
  const grossCost=canonical.grossEnergyCost*s.seconds
  return {...s,grossCost,efficiencyMultiplier:canonical.efficiencyMultiplier,
   uncappedCost:grossCost*canonical.efficiencyMultiplier*s.energyMultiplier*additionalEnergyMultiplier*supplyMultiplier*shelterMultiplier}
 })
 const uncappedCost=rows.reduce((n,s)=>n+s.uncappedCost,0)
 const nextEnergy=Math.max(0,rider.currentEnergy-uncappedCost)
 return {rows,uncappedCost,nextEnergy,energyCost:rider.currentEnergy-nextEnergy,
  elapsedSeconds:rows.reduce((n,s)=>n+s.seconds,0)}
}
