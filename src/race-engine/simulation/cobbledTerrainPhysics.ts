/**
 * 043BJ offline cobbled-surface physics review lane.
 *
 * Original-game evidence supplies the stage suitability weights (including
 * stamina->endurance and raceIq->raceIQ mappings) and a 1.2 cobbled terrain
 * stress factor in one exhaustion-risk path. It does not supply rolling
 * resistance, surface speed or surface workload equations. Those are therefore
 * explicit synthetic policy values below, never presented as recovered rules.
 */
import {createCanonicalHashedValue} from './canonicalSerialization'
import {calculateCourseWindEnergy} from './calculateCourseWindEnergy'
import {integrateCourseWindTick} from './integrateCourseWindTick'
import type {StageWeatherInput} from '../domain/StageInput'
import type {RiderEnergyCostInput} from './energyCost'

export type CobbledSurface = 'asphalt'|'moderate_cobble'|'severe_cobble'
export type CobbledRiderAttributes = Readonly<{sprint:number;flat:number;stamina:number;resistance:number;raceIq:number;recovery:number}>
export type CobbledSegment = Readonly<{fromKm:number;toKm:number;surface:CobbledSurface}>
export type CobbledRider = Readonly<{riderId:string;attributes:CobbledRiderAttributes;energy:number}>
export type CobbledGroup = Readonly<{groupId:string;riderIds:readonly string[];distanceKm:number;energyByRiderId:Readonly<Record<string,number>>;exposureSecondsByRiderId:Readonly<Record<string,number>>}>
export type CobbledPolicy = Readonly<{id:'043BJ_synthetic_cobbled_v1';moderateSpeedLoss:number;severeSpeedLoss:number;moderateEnergyMultiplier:number;severeEnergyMultiplier:number;skillSpeedRange:number;skillEnergyRange:number;separationExposureSeconds:number;separationMinimumSkillGap:number;maximumGroups:number}>
export const COBBLED_POLICY:CobbledPolicy=Object.freeze({id:'043BJ_synthetic_cobbled_v1',moderateSpeedLoss:.015,severeSpeedLoss:.04,moderateEnergyMultiplier:1.06,severeEnergyMultiplier:1.14,skillSpeedRange:.012,skillEnergyRange:.04,separationExposureSeconds:30,separationMinimumSkillGap:10,maximumGroups:8})
const finite=(x:number)=>Number.isFinite(x)
function assert(ok:unknown,message:string):asserts ok {if(!ok)throw Error(`043BJ ${message}`)}

export function cobbledSuitabilityScore(a:CobbledRiderAttributes):number {
 for(const [k,v] of Object.entries(a))assert(finite(v)&&v>=0&&v<=100,`invalid rider attribute ${k}`)
 // Recovered roadStageSkillWeights(cobbled), lines 6340-6395 of the pinned
 // original engine. New engine maps stamina to historical endurance.
 return a.sprint*.10+a.flat*.30+a.stamina*.20+a.resistance*.25+a.raceIq*.15
}
function segmentAt(schedule:readonly CobbledSegment[],km:number):CobbledSegment {
 const row=schedule.find(s=>km>=s.fromKm&&km<s.toKm)
 assert(row,'surface schedule does not cover queried distance')
 return row
}
export function validateCobbledSchedule(schedule:readonly CobbledSegment[],distanceKm:number):void {
 assert(Array.isArray(schedule)&&schedule.length>0&&schedule.length<=4096,'invalid surface schedule')
 assert(finite(distanceKm)&&distanceKm>0,'invalid stage distance')
 let cursor=0
 for(const s of schedule){
  assert(s&&Object.keys(s).sort().join(',')==='fromKm,surface,toKm','malformed surface segment')
  assert(s.fromKm===cursor&&finite(s.toKm)&&s.toKm>s.fromKm&&s.toKm<=distanceKm,'surface schedule must be contiguous, ordered and bounded')
  assert(['asphalt','moderate_cobble','severe_cobble'].includes(s.surface),'unsupported surface')
  cursor=s.toKm
 }
 assert(cursor===distanceKm,'surface schedule must cover the complete stage')
}
export function cobbledSurfaceEffects(surface:CobbledSurface,skill:number,policy:CobbledPolicy=COBBLED_POLICY){
 assert(['asphalt','moderate_cobble','severe_cobble'].includes(surface),'unsupported surface')
 assert(finite(skill)&&skill>=0&&skill<=100,'skill score must be within 0..100')
 assert(policy.id==='043BJ_synthetic_cobbled_v1','unsupported policy')
 const severity=surface==='asphalt'?0:surface==='moderate_cobble'?.375:1
 const baseLoss=surface==='moderate_cobble'?policy.moderateSpeedLoss:surface==='severe_cobble'?policy.severeSpeedLoss:0
 const speedFactor=1-baseLoss+severity*((skill-50)/50)*policy.skillSpeedRange
 const energyBase=surface==='moderate_cobble'?policy.moderateEnergyMultiplier:surface==='severe_cobble'?policy.severeEnergyMultiplier:1
 const energyMultiplier=energyBase+severity*((50-skill)/50)*policy.skillEnergyRange
 assert(speedFactor>0&&speedFactor<=1.05&&energyMultiplier>=.9&&energyMultiplier<=1.3,'policy output outside physical bounds')
 return {speedFactor,energyMultiplier}
}
export interface CobbledStageInput {
 readonly raceId:string;readonly stageId:string;readonly seed:string;readonly distanceKm:number;readonly tickSeconds:number
 readonly weather:StageWeatherInput;readonly segments:readonly CobbledSegment[];readonly riders:readonly CobbledRider[]
 readonly openingGroups?:readonly CobbledGroup[];readonly baseSpeedKmh:number;readonly maximumSpeedKmh:number;readonly supplyMultiplier?:number;readonly policy?:CobbledPolicy
}
export interface CobbledStageResult {readonly groups:readonly CobbledGroup[];readonly ticks:readonly unknown[];readonly results:readonly {riderId:string;finishTimeSeconds:number;rank:number;energy:number}[];readonly separationEvents:readonly unknown[];readonly hash:string;readonly official:false;readonly hostedWriteAllowed:false;readonly accountingAllowed:false;readonly sportingAllowed:false}

function validateInput(i:CobbledStageInput):void {
 const allowed=['baseSpeedKmh','distanceKm','maximumSpeedKmh','openingGroups','policy','raceId','riders','seed','segments','stageId','supplyMultiplier','tickSeconds','weather']
 assert(Object.keys(i).every(k=>allowed.includes(k)),'unknown or unsupported stage input field')
 assert(i&&typeof i==='object'&&i.weather?.source==='synthetic_review_fixture'&&i.weather.condition==='clear'&&i.weather.windSpeedKmh===0,'explicit synthetic calm dry-road input required')
 assert(i.weather.courseBearingSegments&&Array.isArray(i.weather.courseBearingSegments),'complete course bearing input required')
 assert(i.weather.precipitationMm===0,'wet or precipitation combinations are not admitted')
 validateCobbledSchedule(i.segments,i.distanceKm)
 assert(Number.isInteger(i.tickSeconds)&&i.tickSeconds>0&&i.tickSeconds<=60,'tickSeconds must be integer 1..60')
 assert(finite(i.baseSpeedKmh)&&i.baseSpeedKmh>0&&finite(i.maximumSpeedKmh)&&i.maximumSpeedKmh>0,'invalid stage speed limits')
 assert(i.riders.length>=2&&i.riders.length<=200,'roster size must be 2..200')
 const ids=new Set<string>()
 for(const r of i.riders){assert(Object.keys(r).sort().join(',')==='attributes,energy,riderId','unsupported rider equipment, tactics or repair effects');assert(r.riderId&&!ids.has(r.riderId),'duplicate or empty rider id');ids.add(r.riderId);cobbledSuitabilityScore(r.attributes);assert(finite(r.energy)&&r.energy>=0&&r.energy<=100,'invalid opening energy')}
 const p=i.policy??COBBLED_POLICY
 assert(JSON.stringify(p)===JSON.stringify(COBBLED_POLICY),'policy must match frozen 043BJ policy')
 assert((i.supplyMultiplier??1)>=.9&&(i.supplyMultiplier??1)<=1,'invalid supply multiplier')
}

/** Deterministic complete synthetic race. Group splits occur only at the actual
 * end-of-tick shared position after sustained cobble exposure and a positive
 * policy-derived capability pace deficit. Contact/rejoining is deliberately
 * not admitted; groups remain independently moving through the finish. */
export function runCobbledTerrainStage(input:CobbledStageInput):CobbledStageResult {
 validateInput(input)
 const policy=input.policy??COBBLED_POLICY,byId=new Map(input.riders.map(r=>[r.riderId,r]))
 let groups:CobbledGroup[]=(input.openingGroups??[{groupId:'g0',riderIds:input.riders.map(r=>r.riderId).sort(),distanceKm:0,energyByRiderId:Object.fromEntries(input.riders.map(r=>[r.riderId,r.energy])),exposureSecondsByRiderId:Object.fromEntries(input.riders.map(r=>[r.riderId,0]))}]).map(g=>({...g,riderIds:[...g.riderIds].sort(),energyByRiderId:{...g.energyByRiderId},exposureSecondsByRiderId:{...g.exposureSecondsByRiderId}}))
 const all=new Set(input.riders.map(r=>r.riderId)),seen=new Set<string>()
 for(const g of groups){assert(Object.keys(g).sort().join(',')==='distanceKm,energyByRiderId,exposureSecondsByRiderId,groupId,riderIds','malformed opening group');assert(g.groupId&&!seen.has(g.groupId),'duplicate group');seen.add(g.groupId);assert(g.riderIds.length>0&&g.distanceKm>=0&&g.distanceKm<=input.distanceKm,'invalid opening group');for(const id of g.riderIds){assert(all.has(id)&&!groups.some(other=>other!==g&&other.riderIds.includes(id)),'invalid or duplicate group membership');assert(finite(g.energyByRiderId[id])&&g.energyByRiderId[id]>=0&&g.energyByRiderId[id]<=100,'invalid opening group energy');assert(finite(g.exposureSecondsByRiderId[id]??0)&&(g.exposureSecondsByRiderId[id]??0)>=0,'invalid opening exposure')}assert(Object.keys(g.energyByRiderId).sort().join(',')===g.riderIds.slice().sort().join(',')&&Object.keys(g.exposureSecondsByRiderId).every(id=>g.riderIds.includes(id)),'opening group maps do not match membership') }
 assert(groups.flatMap(g=>g.riderIds).length===input.riders.length,'all riders must be represented exactly once')
 const ticks:any[]=[],separationEvents:any[]=[];let raceSecond=0,guard=0
 const finishByRider=new Map<string,{second:number;energy:number}>()
 while(groups.some(g=>g.distanceKm<input.distanceKm)){
  assert(++guard<100000,'stage exceeded tick bound')
  const active=groups.filter(g=>g.distanceKm<input.distanceKm),next:CobbledGroup[]=groups.filter(g=>g.distanceKm===input.distanceKm),tickGroups:any[]=[]
  for(const g of active){
   const members=g.riderIds.map(id=>byId.get(id)!),skills=members.map(r=>cobbledSuitabilityScore(r.attributes)),skill=skills.reduce((a,b)=>a+b,0)/skills.length
   const startSurface=segmentAt(input.segments,g.distanceKm),effects=cobbledSurfaceEffects(startSurface.surface,skill,policy)
   const boundaries=input.segments.flatMap(s=>[s.fromKm,s.toKm])
   const movement=integrateCourseWindTick(input.weather,input.distanceKm,g.distanceKm,input.tickSeconds,(weatherFactor,km)=>{
    const surface=segmentAt(input.segments,km??g.distanceKm)
    return Math.min(input.maximumSpeedKmh, (members.reduce((sum,r)=>sum+cobbledSurfaceEffects(surface.surface,cobbledSuitabilityScore(r.attributes),policy).speedFactor,0)/members.length)*input.baseSpeedKmh*weatherFactor)
   },boundaries)
   const slices=movement.slices.map(s=>({...s,energyMultiplier:s.energyMultiplier*cobbledSurfaceEffects(segmentAt(input.segments,s.fromKm).surface,skill,policy).energyMultiplier}))
   const perRider=members.map(r=>{
    const energy=g.energyByRiderId[r.riderId]
    const workload:RiderEnergyCostInput={currentEnergy:energy,speedKmh:movement.averageSpeedKmh||1,baseSpeedKmh:input.baseSpeedKmh,gradientPercent:0,tickSeconds:1,stamina:r.attributes.stamina,resistance:r.attributes.resistance,recovery:r.attributes.recovery}
    const result=calculateCourseWindEnergy(workload,slices,input.supplyMultiplier??1)
    return {riderId:r.riderId,openingEnergy:energy,energy:result.nextEnergy,energyCost:result.energyCost,uncappedCost:result.uncappedCost}
   })
   const energyByRiderId={...g.energyByRiderId,...Object.fromEntries(perRider.map(r=>[r.riderId,r.energy]))}
   const exposure={...g.exposureSecondsByRiderId}
   for(const slice of slices){const surface=segmentAt(input.segments,slice.fromKm).surface;for(const id of g.riderIds)exposure[id]=surface==='asphalt'?0:(exposure[id]??0)+slice.seconds}
   const updated={...g,distanceKm:movement.nextDistanceKm,energyByRiderId,exposureSecondsByRiderId:exposure}
   const auditedMovement={...movement,slices:movement.slices.map((slice,index)=>({...slice,surface:segmentAt(input.segments,slice.fromKm).surface,baseEnergyMultiplier:movement.slices[index].energyMultiplier,surfaceEnergyMultiplier:cobbledSurfaceEffects(segmentAt(input.segments,slice.fromKm).surface,skill,policy).energyMultiplier,appliedEnergyMultiplier:slices[index].energyMultiplier}))}
   tickGroups.push({groupId:g.groupId,fromKm:g.distanceKm,toKm:movement.nextDistanceKm,movement:auditedMovement,perRider})
   if(movement.finished){for(const r of perRider)finishByRider.set(r.riderId,{second:raceSecond+movement.elapsedSeconds,energy:r.energy});next.push(updated);continue}
   const cobbleNow=segmentAt(input.segments,Math.min(movement.nextDistanceKm,input.distanceKm-Number.EPSILON)).surface
   if(g.riderIds.length>1&&["moderate_cobble","severe_cobble"].includes(cobbleNow)){
    const ranked=g.riderIds.map(id=>({id,score:cobbledSuitabilityScore(byId.get(id)!.attributes),exposure:exposure[id]??0})).sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id))
    const avg=ranked.reduce((n,r)=>n+r.score,0)/ranked.length
    const groupPaceFactor=ranked.reduce((n,r)=>n+cobbledSurfaceEffects(cobbleNow,r.score,policy).speedFactor,0)/ranked.length
    const weak=ranked.map(r=>({...r,paceDeficitKmh:input.baseSpeedKmh*(groupPaceFactor-cobbledSurfaceEffects(cobbleNow,r.score,policy).speedFactor)}))
     .filter(r=>avg-r.score>=policy.separationMinimumSkillGap&&r.exposure>=policy.separationExposureSeconds&&r.paceDeficitKmh>0)
    if(weak.length>0&&weak.length<g.riderIds.length&&groups.length<policy.maximumGroups){
     const weakIds=new Set(weak.map(r=>r.id)),dropped=g.riderIds.filter(id=>weakIds.has(id)),front=g.riderIds.filter(id=>!weakIds.has(id))
     const frontGroup={...updated,riderIds:front,energyByRiderId:Object.fromEntries(front.map(id=>[id,energyByRiderId[id]])),exposureSecondsByRiderId:Object.fromEntries(front.map(id=>[id,exposure[id]]))}
     const droppedGroup={...updated,groupId:`${g.groupId}:cobble:${raceSecond}`,riderIds:dropped,energyByRiderId:Object.fromEntries(dropped.map(id=>[id,energyByRiderId[id]])),exposureSecondsByRiderId:Object.fromEntries(dropped.map(id=>[id,exposure[id]]))}
     // Distinct movement speeds next tick create real distance gaps; both
     // memberships begin at exactly this shared movement endpoint.
     next.push(frontGroup,droppedGroup);separationEvents.push({raceSecond:raceSecond+movement.elapsedSeconds,kilometre:movement.nextDistanceKm,sourceGroupId:g.groupId,frontGroupId:frontGroup.groupId,droppedGroupId:droppedGroup.groupId,riderIds:dropped,paceDeficitsKmh:Object.fromEntries(weak.map(r=>[r.id,r.paceDeficitKmh]))})
     continue
    }
   }
   next.push(updated)
  }
  groups=next.sort((a,b)=>a.groupId.localeCompare(b.groupId));ticks.push({raceSecond,groups:tickGroups,separations:separationEvents.slice()});raceSecond+=input.tickSeconds
 }
 const results=[...finishByRider].map(([riderId,v])=>({riderId,finishTimeSeconds:v.second,energy:v.energy,rank:0})).sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((r,i)=>({...r,rank:i+1}))
 assert(results.length===input.riders.length,'classification incomplete')
 const canonicalInput={...input,riders:input.riders.slice().sort((a,b)=>a.riderId.localeCompare(b.riderId))}
 const hash=createCanonicalHashedValue({input:canonicalInput,groups,ticks,separationEvents,results}).hash
 return {groups,ticks,separationEvents,results,hash,official:false,hostedWriteAllowed:false,accountingAllowed:false,sportingAllowed:false}
}

/** Replay receipt verification is fail-closed and recomputes from frozen inputs. */
export function verifyCobbledReplay(input:CobbledStageInput,receipt:CobbledStageResult):boolean {
 try {const expected=runCobbledTerrainStage(input);return expected.hash===receipt.hash&&JSON.stringify(expected)===JSON.stringify(receipt)}catch{return false}
}
