// 043BI bounded synthetic physics only. No official, persistence or hosted authority.
import {getStageTerrainSample} from '../src/race-engine/simulation/stageProfile'
import type {StageInput} from '../src/race-engine/domain/StageInput'

export type RoadSurface='dry'|'wet'|'saturated'
export type RoadSegment={fromKm:number;toKm:number;surface:RoadSurface;cornerRadiusMeters:number|null}
export type DescendingCapability={riderId:string;score:number}
export const WET_ROAD_POLICY=Object.freeze({
 id:'043BI_synthetic_unbanked_traction_v1',gravityMps2:9.80665,
 friction:Object.freeze({dry:.8,wet:.55,saturated:.35}),
 minimumCornerRadiusMeters:5,maximumCornerRadiusMeters:2000,
 descendingControlMinimum:.8,descendingControlMaximum:1,
})
const req=(value:unknown,message:string)=>{if(!value)throw Error('043BI: '+message)}
export function validateWetRoadEvidence(input:StageInput,segments:readonly RoadSegment[],capabilities:readonly DescendingCapability[]){
 req(input.stageFormat==='road_race'&&input.distanceKm>0&&Array.isArray(segments)&&segments.length>0&&segments.length<=512,
  'bounded road race and complete road geometry required')
 let cursor=0
 for(const [index,s] of segments.entries()){
  req(s&&Object.keys(s).sort().join(',')==='cornerRadiusMeters,fromKm,surface,toKm'&&
   Number.isFinite(s.fromKm)&&Number.isFinite(s.toKm)&&s.fromKm===cursor&&s.toKm>s.fromKm&&s.toKm<=input.distanceKm&&
   ['dry','wet','saturated'].includes(s.surface)&&
   (s.cornerRadiusMeters===null||(Number.isFinite(s.cornerRadiusMeters)&&s.cornerRadiusMeters>=WET_ROAD_POLICY.minimumCornerRadiusMeters&&
    s.cornerRadiusMeters<=WET_ROAD_POLICY.maximumCornerRadiusMeters)),
   `invalid, overlapping, gapped or unsupported road segment ${index}`)
  cursor=s.toKm
 }
 req(cursor===input.distanceKm,'road geometry must completely cover the course')
 req(Array.isArray(capabilities)&&capabilities.length===input.riders.length,'one descending capability per stage rider required')
 const byId=new Map<string,number>()
 for(const row of capabilities){
  req(row&&Object.keys(row).sort().join(',')==='riderId,score'&&typeof row.riderId==='string'&&
   Number.isFinite(row.score)&&row.score>=0&&row.score<=100&&!byId.has(row.riderId),'invalid or duplicate descending capability')
  byId.set(row.riderId,row.score)
 }
 req(input.riders.every(r=>byId.has(r.riderId))&&byId.size===input.riders.length,'descending capabilities do not match complete stage roster')
 return byId
}
export function wetRoadSegmentAt(segments:readonly RoadSegment[],km:number){
 const row=segments.find(s=>km>=s.fromKm&&km<s.toKm)
 if(!row)throw Error('043BI: road segment does not cover sampled position')
 return row
}
export function calculateWetRoadSpeedCapKmh(args:{surface:RoadSurface;cornerRadiusMeters:number|null;gradientPercent:number;descendingCapability:number;maximumSpeedKmh:number}){
 const {surface,cornerRadiusMeters,gradientPercent,descendingCapability,maximumSpeedKmh}=args
 req(['dry','wet','saturated'].includes(surface)&&Number.isFinite(gradientPercent)&&gradientPercent>=-30&&gradientPercent<=30&&
  Number.isFinite(descendingCapability)&&descendingCapability>=0&&descendingCapability<=100&&
  Number.isFinite(maximumSpeedKmh)&&maximumSpeedKmh>0&&
  (cornerRadiusMeters===null||(Number.isFinite(cornerRadiusMeters)&&cornerRadiusMeters>=5&&cornerRadiusMeters<=2000)),
  'invalid road-cap arithmetic input')
 if(cornerRadiusMeters===null)return maximumSpeedKmh
 const friction=WET_ROAD_POLICY.friction[surface]
 const gradeRadians=Math.atan(gradientPercent/100)
 const control=gradientPercent<0
  ?WET_ROAD_POLICY.descendingControlMinimum+
   (WET_ROAD_POLICY.descendingControlMaximum-WET_ROAD_POLICY.descendingControlMinimum)*descendingCapability/100
  :1
 const lateral=Math.sqrt(friction*WET_ROAD_POLICY.gravityMps2*Math.cos(gradeRadians)*cornerRadiusMeters)*3.6*control
 return Math.min(maximumSpeedKmh,lateral)
}
export function createWetRoadConstraintAt(input:StageInput,segments:readonly RoadSegment[],capabilityByRider:ReadonlyMap<string,number>,riderIds:readonly string[]){
 const ids=[...riderIds].sort()
 req(ids.length>0&&new Set(ids).size===ids.length,'nonempty unique physical rider group required')
 const constraint=(km:number)=>{
  const segment=wetRoadSegmentAt(segments,km),terrain=getStageTerrainSample(input,km),gradient=terrain.gradientPercent
  const profileBoundaryKm=input.profilePoints.map(p=>p.kilometre).filter(point=>point>km).sort((a,b)=>a-b)[0]??input.distanceKm
  const riderCapsKmh=ids.map(riderId=>({riderId,speedCapKmh:calculateWetRoadSpeedCapKmh({
   surface:segment.surface,cornerRadiusMeters:segment.cornerRadiusMeters,gradientPercent:gradient,
   descendingCapability:capabilityByRider.get(riderId)!,maximumSpeedKmh:input.settings.maximumSpeedKmh,
  })}))
  const groupSpeedCapKmh=Math.min(...riderCapsKmh.map(r=>r.speedCapKmh))
  return {surface:segment.surface,cornerRadiusMeters:segment.cornerRadiusMeters,gradientPercent:gradient,
   segmentFromKm:segment.fromKm,segmentToKm:segment.toKm,profileBoundaryKm,groupSpeedCapKmh,riderCapsKmh}
 }
 const boundaries=[...new Set([...segments.slice(0,-1).map(s=>s.toKm),
  ...input.profilePoints.map(p=>p.kilometre).filter(km=>km>0&&km<input.distanceKm)])].sort((a,b)=>a-b)
 return {boundaries,at:(km:number)=>constraint(km),speedCapAt:(km:number)=>constraint(km).groupSpeedCapKmh}
}
