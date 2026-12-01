// Offline 043BD adapter: shared movement and energy witnesses.
import type {StageWeatherInput} from '../domain/StageInput'
import {integrateCourseWindTick,integrateDynamicCourseWindTick,type WeatherAwareWindTickSlice,type RoadConstraintWitness} from './integrateCourseWindTick'
import type {DynamicRaceWeather} from './dynamicRaceWeather'
import {calculateCourseWindEnergy} from './calculateCourseWindEnergy'
type RiderWorkload=Parameters<typeof calculateCourseWindEnergy>[0]
export interface WindGroupInput {
 readonly groupId:string
 readonly startKm:number
 readonly neutralSpeedKmh:number
 readonly maximumSpeedKmh:number
 readonly contactTargetId?:string
 readonly courseBoundariesKm?:readonly number[]
 readonly roadSpeedCapKmhAt?: (positionKm:number)=>number
 readonly roadWitnessAt?: (positionKm:number)=>RoadConstraintWitness
 readonly riders:readonly {riderId:string;workload:RiderWorkload;supplyMultiplier:number;shelterBySnapshotId?:Readonly<Record<string,number>>}[]
}
type Movement=Omit<ReturnType<typeof integrateCourseWindTick>,'slices'>&{
 slices:WeatherAwareWindTickSlice[]
 contact?:{seconds:number;distanceKm:number}
}

// Intersect two chronological piecewise-linear paths. After physical
// contact, the following group travels at the contacted group's pace.
function followOnContact(follower:Movement,target:Movement):Movement {
 let i=0,j=0,time=0,startA=0,startB=0
 const firstA=follower.slices[0],firstB=target.slices[0]
 if(firstA.fromKm>firstB.fromKm+1e-10)throw Error('wind contact target starts behind follower')
 if(follower.slices.every(s=>s.speedKmh===0))return follower
 while(i<follower.slices.length&&j<target.slices.length){
  const a=follower.slices[i],b=target.slices[j]
  const endA=startA+a.seconds,endB=startB+b.seconds,end=Math.min(endA,endB)
  const positionA=a.fromKm+a.speedKmh*(time-startA)/3600
  const positionB=b.fromKm+b.speedKmh*(time-startB)/3600
  const closing=(a.speedKmh-b.speedKmh)/3600
  const gap=positionB-positionA
  const delay=Math.abs(gap)<=1e-12&&closing>=0?0:closing>0?gap/closing:Infinity
  if(delay>=0&&delay<=end-time){
   const contactTime=time+delay
   // At the line the paths end independently, with no pre-line pickup.
   if(target.finished&&contactTime>=target.elapsedSeconds)return follower
   const contactKm=contactTime===startA?a.fromKm:contactTime===endB?b.toKm:
    b.fromKm+b.speedKmh*(contactTime-startB)/3600
   const slices:WeatherAwareWindTickSlice[]=follower.slices.slice(0,i)
   const absoluteContact=firstA.weather?firstA.weather.fromSecond+contactTime:0
   if(contactTime>startA)slices.push({...a,toKm:contactKm,seconds:contactTime-startA,
    ...(a.weather?{weather:{...a.weather,toSecond:absoluteContact}}:{})})
   if(contactTime<endB)slices.push({...b,fromKm:contactKm,seconds:endB-contactTime,
    ...(b.weather?{weather:{...b.weather,fromSecond:absoluteContact}}:{})})
   const suffix=target.slices.slice(j+1)
   if(contactTime===endB&&suffix.length)suffix[0]={...suffix[0],fromKm:contactKm}
   slices.push(...suffix)
   return {...target,slices,contact:{seconds:contactTime,distanceKm:contactKm},
    averageSpeedKmh:(target.nextDistanceKm-firstA.fromKm)*3600/target.elapsedSeconds}
  }
  time=end
  if(endA===end){i++;startA=endA}
  if(endB===end){j++;startB=endB}
 }
 return follower
}
export function reviewCourseWindGroupTick(
 weather:StageWeatherInput,stageDistanceKm:number,tickSeconds:number,raceSecond:number,
 groups:readonly WindGroupInput[],
 timeline?:DynamicRaceWeather,
){
 if(weather.source!=='synthetic_review_fixture'||!weather.courseBearingSegments||
 !Number.isFinite(raceSecond)||raceSecond<0||!groups.length)
 throw Error('explicit synthetic group wind review required')
 if(timeline&&JSON.stringify(timeline.opening)!==JSON.stringify(weather))throw Error('dynamic weather opening snapshot mismatch')
 const groupIds=new Set<string>(),riderIds=new Set<string>()
 const sorted=groups.slice().sort((a,b)=>a.groupId.localeCompare(b.groupId))
 const movements=new Map<string,Movement>()
 for(const g of sorted){
  if(!g.groupId||groupIds.has(g.groupId)||!g.riders.length||
   !Number.isFinite(g.neutralSpeedKmh)||g.neutralSpeedKmh<0||
   !Number.isFinite(g.maximumSpeedKmh)||g.maximumSpeedKmh<=0||
   g.startKm>=stageDistanceKm)
   throw Error('invalid active wind group')
  groupIds.add(g.groupId)
  const speedAt=(factor:number,positionKm?:number)=>Math.min(g.maximumSpeedKmh,g.neutralSpeedKmh*factor,
   g.roadSpeedCapKmhAt?.(positionKm??g.startKm)??g.maximumSpeedKmh)
  const addRoadWitness=(movement:Movement):Movement=>g.roadWitnessAt?{...movement,slices:movement.slices.map(s=>({...s,roadConstraint:g.roadWitnessAt!(s.fromKm)} as WeatherAwareWindTickSlice))}:movement
  movements.set(g.groupId,timeline
   ?addRoadWitness(integrateDynamicCourseWindTick(timeline,stageDistanceKm,g.startKm,raceSecond,tickSeconds,speedAt,g.courseBoundariesKm))
   :addRoadWitness(integrateCourseWindTick(weather,stageDistanceKm,g.startKm,tickSeconds,speedAt,g.courseBoundariesKm)))
 }
 const resolved=new Map<string,Movement>()
 function resolve(g:WindGroupInput,visiting:ReadonlySet<string>):Movement {
  const existing=resolved.get(g.groupId)
  if(existing)return existing
  if(visiting.has(g.groupId))throw Error('cyclic wind contact targets')
  const free=movements.get(g.groupId)!
  const target=g.contactTargetId===undefined?undefined:sorted.find(row=>row.groupId===g.contactTargetId)
  if(g.contactTargetId!==undefined&&!target)throw Error('unknown wind contact target')
  if(target&&g.maximumSpeedKmh!==target.maximumSpeedKmh)throw Error('wind contact requires a shared stage speed cap')
  const movement=target?followOnContact(free,resolve(target,new Set([...visiting,g.groupId]))):free
  resolved.set(g.groupId,movement)
  return movement
 }
 const results=sorted.map(g=>{
  const movement=resolve(g,new Set())
  const riders=g.riders.slice().sort((a,b)=>a.riderId.localeCompare(b.riderId)).map(r=>{
   if(!r.riderId||riderIds.has(r.riderId))throw Error('duplicate wind rider')
   riderIds.add(r.riderId)
   return {riderId:r.riderId,...calculateCourseWindEnergy(r.workload,movement.slices,r.supplyMultiplier,r.shelterBySnapshotId,weather)}
  })
  return {groupId:g.groupId,movement,riders,finishTimeSeconds:movement.finished?raceSecond+movement.elapsedSeconds:null,
   ...(movement.contact?{contactTargetId:g.contactTargetId}:{})}
 })
 return {groups:results,official:false,hostedWriteAllowed:false}
}
