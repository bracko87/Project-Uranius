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
const roadNear=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8
function validateRoadWitness(g:WindGroupInput,positionKm:number,stageDistanceKm:number):RoadConstraintWitness{
 const witness=g.roadWitnessAt!(positionKm),riderIds=g.riders.map(r=>r.riderId).sort()
 if(!witness||Object.keys(witness).sort().join(',')!==
  'cornerRadiusMeters,gradientPercent,groupSpeedCapKmh,profileBoundaryKm,riderCapsKmh,segmentFromKm,segmentToKm,surface'||
  !['dry','wet','saturated'].includes(witness.surface)||!Number.isFinite(witness.gradientPercent)||
  witness.gradientPercent< -30||witness.gradientPercent>30||
  !(witness.cornerRadiusMeters===null||Number.isFinite(witness.cornerRadiusMeters)&&witness.cornerRadiusMeters>=5&&witness.cornerRadiusMeters<=2000)||
  !Number.isFinite(witness.segmentFromKm)||witness.segmentFromKm<0||witness.segmentFromKm>positionKm||
  !Number.isFinite(witness.segmentToKm)||witness.segmentToKm<=positionKm||witness.segmentToKm>stageDistanceKm||
  !Number.isFinite(witness.profileBoundaryKm)||witness.profileBoundaryKm<=positionKm||witness.profileBoundaryKm>stageDistanceKm||
  !Array.isArray(witness.riderCapsKmh)||witness.riderCapsKmh.length!==riderIds.length||
  !Number.isFinite(witness.groupSpeedCapKmh)||witness.groupSpeedCapKmh<0||witness.groupSpeedCapKmh>g.maximumSpeedKmh)
  throw Error('invalid wet-road witness geometry or scope')
 const caps=witness.riderCapsKmh
 for(let i=0;i<caps.length;i++)if(!caps[i]||Object.keys(caps[i]).sort().join(',')!=='riderId,speedCapKmh'||
  caps[i].riderId!==riderIds[i]||!Number.isFinite(caps[i].speedCapKmh)||caps[i].speedCapKmh<0||
  caps[i].speedCapKmh>g.maximumSpeedKmh)throw Error('invalid or incompatible wet-road rider cap witness')
 const expectedGroupCap=Math.min(...caps.map(r=>r.speedCapKmh)),callbackCap=g.roadSpeedCapKmhAt!(positionKm)
 if(!roadNear(witness.groupSpeedCapKmh,expectedGroupCap)||!Number.isFinite(callbackCap)||callbackCap<0||
  callbackCap>g.maximumSpeedKmh||!roadNear(callbackCap,witness.groupSpeedCapKmh))
  throw Error('wet-road cap callback and complete rider witness disagree')
 return witness
}
function validateRoadBoundaries(g:WindGroupInput,stageDistanceKm:number){
 const boundaries=g.courseBoundariesKm!
 if(!Array.isArray(boundaries)||boundaries.length>4096||boundaries.some((km,i)=>!Number.isFinite(km)||km<=0||
  km>=stageDistanceKm||i>0&&km<=boundaries[i-1]))throw Error('invalid ordered wet-road course boundaries')
 const complete:number[]=[]
 let position=0
 for(let index=0;position<stageDistanceKm&&index<=boundaries.length+2;index++){
  const witness=validateRoadWitness(g,position,stageDistanceKm)
  const next=Math.min(witness.segmentToKm,witness.profileBoundaryKm)
  if(!(next>position))throw Error('wet-road witnesses do not advance across complete course coverage')
  for(const sampleKm of [(position+next)/2,next-Math.min(1e-9,(next-position)/2)]){
   const sample=validateRoadWitness(g,sampleKm,stageDistanceKm)
   if(sample.surface!==witness.surface||sample.cornerRadiusMeters!==witness.cornerRadiusMeters||
    !roadNear(sample.gradientPercent,witness.gradientPercent)||sample.segmentFromKm!==witness.segmentFromKm||
    sample.segmentToKm!==witness.segmentToKm||sample.profileBoundaryKm!==witness.profileBoundaryKm||
    !roadNear(sample.groupSpeedCapKmh,witness.groupSpeedCapKmh)||
    sample.riderCapsKmh.some((r,i)=>r.riderId!==witness.riderCapsKmh[i]?.riderId||
     !roadNear(r.speedCapKmh,witness.riderCapsKmh[i]?.speedCapKmh)))
    throw Error('wet-road witness changes inside its declared boundary interval')
  }
  if(next<stageDistanceKm)complete.push(next)
  position=next
 }
 if(position!==stageDistanceKm||complete.length!==boundaries.length||complete.some((km,i)=>km!==boundaries[i]))
  throw Error('wet-road boundary list is incomplete or inconsistent with geometry witnesses')
 for(const km of boundaries)validateRoadWitness(g,km,stageDistanceKm)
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
 const roadFieldCounts=sorted.map(g=>[g.courseBoundariesKm,g.roadSpeedCapKmhAt,g.roadWitnessAt].filter(x=>x!==undefined).length)
 if(roadFieldCounts.some(count=>count>0)){
  if(roadFieldCounts.some(count=>count!==3)||sorted.length!==1||sorted.some(g=>g.contactTargetId!==undefined||
   g.riders.some(r=>r.shelterBySnapshotId!==undefined)))
   throw Error('wet-road physical movement supports one complete group without contact or echelon shelter')
  validateRoadBoundaries(sorted[0],stageDistanceKm)
 }
 const movements=new Map<string,Movement>()
 for(const g of sorted){
  if(!g.groupId||groupIds.has(g.groupId)||!g.riders.length||
   !Number.isFinite(g.neutralSpeedKmh)||g.neutralSpeedKmh<0||
   !Number.isFinite(g.maximumSpeedKmh)||g.maximumSpeedKmh<=0||
   g.startKm>=stageDistanceKm)
   throw Error('invalid active wind group')
  groupIds.add(g.groupId)
  const speedAt=(factor:number,positionKm?:number)=>{
   const km=positionKm??g.startKm,cap=g.roadSpeedCapKmhAt?.(km)??g.maximumSpeedKmh
   if(g.roadWitnessAt){
    const witness=validateRoadWitness(g,km,stageDistanceKm)
    if(!roadNear(cap,witness.groupSpeedCapKmh))throw Error('wet-road speed cap changed during integration')
   }
   if(!Number.isFinite(cap)||cap<0||cap>g.maximumSpeedKmh)throw Error('invalid wet-road speed cap')
   return Math.min(g.maximumSpeedKmh,g.neutralSpeedKmh*factor,cap)
  }
  const addRoadWitness=(movement:Movement):Movement=>{
   if(!g.roadWitnessAt)return movement
   for(const boundary of g.courseBoundariesKm!)if(boundary>g.startKm&&boundary<movement.nextDistanceKm&&
    !movement.slices.some(s=>roadNear(s.toKm,boundary)))throw Error('wet-road movement skipped a required course boundary')
   return {...movement,slices:movement.slices.map(s=>{
    const roadConstraint=validateRoadWitness(g,s.fromKm,stageDistanceKm)
    if(s.toKm>roadConstraint.segmentToKm+1e-8||s.toKm>roadConstraint.profileBoundaryKm+1e-8||
     s.speedKmh>roadConstraint.groupSpeedCapKmh+1e-8)throw Error('wet-road movement slice violates its local constraint')
    return {...s,roadConstraint} as WeatherAwareWindTickSlice
   })}
  }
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
