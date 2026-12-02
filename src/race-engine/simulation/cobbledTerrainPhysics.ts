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
import {calculateRiderEnergyCost} from './energyCost'
import {calculateWeatherPerformanceEffects} from './weatherPerformanceEffects'
import {validateCourseBearingSegments} from './directionalWindEffects'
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
 validateCourseBearingSegments(i.weather,i.distanceKm)
 let bearingCursor=0
 for(const [index,b] of i.weather.courseBearingSegments.entries()){
  assert(b.fromKm===bearingCursor&&finite(b.toKm)&&b.toKm>b.fromKm&&b.toKm<=i.distanceKm,'course bearing coverage must be complete and contiguous')
  if(index===0)assert(b.courseBearingDegrees===i.weather.directionalWind?.courseBearingDegrees,'opening course bearing mismatch')
  bearingCursor=b.toKm
 }
 assert(bearingCursor===i.distanceKm,'course bearing schedule must cover the complete stage')
 assert(i.weather.precipitationMm===0,'wet or precipitation combinations are not admitted')
 validateCobbledSchedule(i.segments,i.distanceKm)
 assert(Number.isInteger(i.tickSeconds)&&i.tickSeconds>0&&i.tickSeconds<=60,'tickSeconds must be integer 1..60')
 assert(finite(i.baseSpeedKmh)&&i.baseSpeedKmh>0&&finite(i.maximumSpeedKmh)&&i.maximumSpeedKmh>0,'invalid stage speed limits')
 assert(i.riders.length>=2&&i.riders.length<=200,'roster size must be 2..200')
 assert(i.raceId.length>0&&i.stageId.length>0&&i.seed.length>0,'race, stage and seed identifiers are required')
 assert(i.openingGroups===undefined,'continuation or supplied opening group evidence is not supported')
 const ids=new Set<string>()
 for(const r of i.riders){assert(Object.keys(r).sort().join(',')==='attributes,energy,riderId','unsupported rider equipment, tactics or repair effects');assert(typeof r.riderId==='string'&&r.riderId.trim().length>0&&!ids.has(r.riderId),'duplicate or empty rider id');ids.add(r.riderId);assert(r.attributes&&Object.keys(r.attributes).sort().join(',')==='flat,raceIq,recovery,resistance,sprint,stamina','complete rider attributes are required');cobbledSuitabilityScore(r.attributes);assert(finite(r.energy)&&r.energy>=0&&r.energy<=100,'invalid opening energy')}
 const p=i.policy??COBBLED_POLICY
 assert(JSON.stringify(p)===JSON.stringify(COBBLED_POLICY),'policy must match frozen 043BJ policy')
 assert(finite(i.supplyMultiplier??1)&&(i.supplyMultiplier??1)>=.9&&(i.supplyMultiplier??1)<=1,'invalid supply multiplier')
}

/** Deterministic complete synthetic race. Group splits occur only at the actual
 * end-of-tick shared position after sustained cobble exposure and a positive
 * policy-derived capability pace deficit. Contact/rejoining is deliberately
 * not admitted; groups remain independently moving through the finish. */
export function runCobbledTerrainStage(input:CobbledStageInput):CobbledStageResult {
 validateInput(input)
 const policy=input.policy??COBBLED_POLICY,byId=new Map(input.riders.map(r=>[r.riderId,r]))
 let groups:CobbledGroup[]=[{groupId:'g0',riderIds:input.riders.map(r=>r.riderId).sort(),distanceKm:0,energyByRiderId:Object.fromEntries(input.riders.map(r=>[r.riderId,r.energy])),exposureSecondsByRiderId:Object.fromEntries(input.riders.map(r=>[r.riderId,0]))}]
 const usedGroupIds=new Set(groups.map(g=>g.groupId))
 const ticks:any[]=[],separationEvents:any[]=[];let raceSecond=0,guard=0
 const finishByRider=new Map<string,{second:number;energy:number}>()
 while(groups.some(g=>g.distanceKm<input.distanceKm)){
  assert(++guard<100000,'stage exceeded tick bound')
  const active=groups.filter(g=>g.distanceKm<input.distanceKm),next:CobbledGroup[]=groups.filter(g=>g.distanceKm===input.distanceKm),tickGroups:any[]=[]
  let splitsThisTick=0
  for(const [activeIndex,g] of active.entries()){
   const members=g.riderIds.map(id=>byId.get(id)!),skills=members.map(r=>cobbledSuitabilityScore(r.attributes)),skill=skills.reduce((a,b)=>a+b,0)/skills.length
   const boundaries=input.segments.flatMap(s=>[s.fromKm,s.toKm])
   const movement=integrateCourseWindTick(input.weather,input.distanceKm,g.distanceKm,input.tickSeconds,(weatherFactor,km)=>{
    const surface=segmentAt(input.segments,km??g.distanceKm)
    return Math.min(input.maximumSpeedKmh, (members.reduce((sum,r)=>sum+cobbledSurfaceEffects(surface.surface,cobbledSuitabilityScore(r.attributes),policy).speedFactor,0)/members.length)*input.baseSpeedKmh*weatherFactor)
   },boundaries)
   const perRider=members.map(r=>{
    const energy=g.energyByRiderId[r.riderId]
    const skillScore=cobbledSuitabilityScore(r.attributes)
    const riderSlices=movement.slices.map(s=>({...s,energyMultiplier:s.energyMultiplier*cobbledSurfaceEffects(segmentAt(input.segments,s.fromKm).surface,skillScore,policy).energyMultiplier}))
    const workload:RiderEnergyCostInput={currentEnergy:energy,speedKmh:movement.averageSpeedKmh||1,baseSpeedKmh:input.baseSpeedKmh,gradientPercent:0,tickSeconds:1,stamina:r.attributes.stamina,resistance:r.attributes.resistance,recovery:r.attributes.recovery}
    const result=calculateCourseWindEnergy(workload,riderSlices,input.supplyMultiplier??1)
    const workloadSlices=result.rows.map((row,index)=>({...row,surface:segmentAt(input.segments,row.fromKm).surface,baseEnergyMultiplier:movement.slices[index].energyMultiplier,surfaceEnergyMultiplier:cobbledSurfaceEffects(segmentAt(input.segments,row.fromKm).surface,skillScore,policy).energyMultiplier}))
    return {riderId:r.riderId,openingEnergy:energy,energy:result.nextEnergy,energyCost:result.energyCost,uncappedCost:result.uncappedCost,workloadSlices}
   })
   const energyByRiderId={...g.energyByRiderId,...Object.fromEntries(perRider.map(r=>[r.riderId,r.energy]))}
   const exposure={...g.exposureSecondsByRiderId},exposureBefore={...g.exposureSecondsByRiderId}
   for(const slice of movement.slices){const surface=segmentAt(input.segments,slice.fromKm).surface;for(const id of g.riderIds)exposure[id]=surface==='asphalt'?0:(exposure[id]??0)+slice.seconds}
   const updated={...g,distanceKm:movement.nextDistanceKm,energyByRiderId,exposureSecondsByRiderId:exposure}
   const auditedMovement={...movement,slices:movement.slices.map(slice=>({...slice,surface:segmentAt(input.segments,slice.fromKm).surface}))}
   tickGroups.push({groupId:g.groupId,riderIds:g.riderIds.slice(),fromKm:g.distanceKm,toKm:movement.nextDistanceKm,elapsedSeconds:movement.elapsedSeconds,finished:movement.finished,movement:auditedMovement,exposureBefore,exposureAfter:exposure,perRider})
   if(movement.finished){for(const r of perRider)finishByRider.set(r.riderId,{second:raceSecond+movement.elapsedSeconds,energy:r.energy});next.push(updated);continue}
   const cobbleNow=segmentAt(input.segments,Math.min(movement.nextDistanceKm,input.distanceKm-Number.EPSILON)).surface
   if(g.riderIds.length>1&&["moderate_cobble","severe_cobble"].includes(cobbleNow)){
    const ranked=g.riderIds.map(id=>({id,score:cobbledSuitabilityScore(byId.get(id)!.attributes),exposure:exposure[id]??0})).sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id))
    const avg=ranked.reduce((n,r)=>n+r.score,0)/ranked.length
    const weatherFactor=calculateWeatherPerformanceEffects(input.weather,movement.nextDistanceKm).speedMultiplier
    const groupSpeed=Math.min(input.maximumSpeedKmh,input.baseSpeedKmh*weatherFactor*ranked.reduce((n,r)=>n+cobbledSurfaceEffects(cobbleNow,r.score,policy).speedFactor,0)/ranked.length)
    const weak=ranked.map(r=>({...r,paceDeficitKmh:groupSpeed-Math.min(input.maximumSpeedKmh,input.baseSpeedKmh*weatherFactor*cobbledSurfaceEffects(cobbleNow,r.score,policy).speedFactor)}))
     .filter(r=>avg-r.score>=policy.separationMinimumSkillGap&&r.exposure>=policy.separationExposureSeconds&&r.paceDeficitKmh>0)
    if(weak.length>0&&weak.length<g.riderIds.length&&groups.length+splitsThisTick<policy.maximumGroups){
     const weakIds=new Set(weak.map(r=>r.id)),dropped=g.riderIds.filter(id=>weakIds.has(id)),front=g.riderIds.filter(id=>!weakIds.has(id))
     const frontGroup={...updated,riderIds:front,energyByRiderId:Object.fromEntries(front.map(id=>[id,energyByRiderId[id]])),exposureSecondsByRiderId:Object.fromEntries(front.map(id=>[id,exposure[id]]))}
     const droppedGroupId=`${g.groupId}:cobble:${raceSecond}`
     assert(!usedGroupIds.has(droppedGroupId),'generated group identifier collision')
     usedGroupIds.add(droppedGroupId);splitsThisTick++
     const droppedGroup={...updated,groupId:droppedGroupId,riderIds:dropped,energyByRiderId:Object.fromEntries(dropped.map(id=>[id,energyByRiderId[id]])),exposureSecondsByRiderId:Object.fromEntries(dropped.map(id=>[id,exposure[id]]))}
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

const close=(a:number,b:number,tolerance=1e-8)=>finite(a)&&finite(b)&&Math.abs(a-b)<=tolerance
function equalEvidence(a:unknown,b:unknown):boolean {return JSON.stringify(a)===JSON.stringify(b)}

/** Independently checks physics and workload evidence without using the receipt
 * digest or replay equality as the movement/energy acceptance criterion. */
export function auditCobbledPhysicalReceipt(input:CobbledStageInput,receipt:CobbledStageResult):true {
 validateInput(input)
 assert(receipt&&receipt.official===false&&receipt.hostedWriteAllowed===false&&receipt.accountingAllowed===false&&receipt.sportingAllowed===false,'receipt authority flags are invalid')
 assert(Array.isArray(receipt.ticks)&&Array.isArray(receipt.groups)&&Array.isArray(receipt.results)&&Array.isArray(receipt.separationEvents),'malformed race receipt')
 const policy=input.policy??COBBLED_POLICY,byId=new Map(input.riders.map(r=>[r.riderId,r]))
 type State={riderIds:string[];distanceKm:number;energy:Record<string,number>;exposure:Record<string,number>}
 const states=new Map<string,State>([['g0',{riderIds:input.riders.map(r=>r.riderId).sort(),distanceKm:0,energy:Object.fromEntries(input.riders.map(r=>[r.riderId,r.energy])),exposure:Object.fromEntries(input.riders.map(r=>[r.riderId,0]))}]])
 const knownGroupIds=new Set(['g0']),finish=new Map<string,{second:number;energy:number}>(),auditedEvents:any[]=[]
 assert(receipt.ticks.length>0,'race receipt must contain movement ticks')
 for(const [tickIndex,tickUnknown] of receipt.ticks.entries()){
  const tick=tickUnknown as any,raceSecond=tickIndex*input.tickSeconds
  assert(tick.raceSecond===raceSecond&&Array.isArray(tick.groups)&&Array.isArray(tick.separations),'tick chronology or shape is invalid')
  const active=[...states.entries()].filter(([,s])=>s.distanceKm<input.distanceKm).sort((a,b)=>a[0].localeCompare(b[0]))
  assert(active.length>0,'additional tick appears after all groups finished')
  assert(tick.groups.length>0,'empty post-finish movement tick is forbidden')
  assert(tick.groups.length===active.length,'movement group count disagrees with active membership')
  for(const [groupIndex,[groupId,state]] of active.entries()){
   const row=tick.groups[groupIndex]
   assert(row.groupId===groupId&&equalEvidence(row.riderIds,state.riderIds)&&row.fromKm===state.distanceKm,'group identity, membership or movement origin is inconsistent')
   assert(close(row.movement.nextDistanceKm,row.toKm)&&row.movement.finished===(row.toKm===input.distanceKm)&&row.elapsedSeconds===row.movement.elapsedSeconds&&row.finished===row.movement.finished&&close(row.movement.nextDistanceKm-row.fromKm,row.movement.slices.reduce((sum:number,s:any)=>sum+s.speedKmh*s.seconds/3600,0)),'movement distance, finish flag or elapsed witness is inconsistent')
   assert(row.elapsedSeconds>0&&row.elapsedSeconds<=input.tickSeconds&&(!row.finished?row.elapsedSeconds===input.tickSeconds:row.elapsedSeconds<input.tickSeconds+1e-8),'unfinished group must cover full tick duration; finish tick must be fractional')
   assert(Array.isArray(row.movement.slices)&&row.movement.slices.length>0,'movement has no chronological slices')
   let cursor=row.fromKm,seconds=0
   for(const s of row.movement.slices){
    assert(close(s.fromKm,cursor)&&s.toKm>s.fromKm&&s.seconds>0&&s.speedKmh>0,'movement slices are not contiguous and advancing')
    const surface=segmentAt(input.segments,s.fromKm)
    assert(s.surface===surface.surface&&s.toKm<=surface.toKm+1e-9,'movement slice crosses or mislabels a cobbled surface boundary')
    const bearing=input.weather.courseBearingSegments!.find(b=>s.fromKm>=b.fromKm&&s.fromKm<b.toKm)
    assert(bearing&&s.toKm<=bearing.toKm+1e-9,'movement slice crosses a course-bearing boundary')
    assert(close(s.toKm-s.fromKm,s.speedKmh*s.seconds/3600),'movement slice distance does not match speed and duration')
    const effects=calculateWeatherPerformanceEffects(input.weather,s.fromKm),wx=effects.speedMultiplier
    const expectedEnergyMultiplier=Math.max(effects.energyConsumptionMultiplier,effects.staminaConsumptionMultiplier)
    assert(close(s.energyMultiplier,expectedEnergyMultiplier),'canonical weather energy multiplier witness mismatch')
    const expectedSpeed=Math.min(input.maximumSpeedKmh,input.baseSpeedKmh*wx*state.riderIds.reduce((sum,id)=>sum+cobbledSurfaceEffects(surface.surface,cobbledSuitabilityScore(byId.get(id)!.attributes),policy).speedFactor,0)/state.riderIds.length)
    assert(close(s.speedKmh,expectedSpeed),'movement slice speed violates the applicable surface, skill or maximum-speed policy')
    cursor=s.toKm;seconds+=s.seconds
   }
   assert(close(cursor,row.toKm)&&close(seconds,row.elapsedSeconds),'movement slice terminal coverage or time sum is inconsistent')
   assert(equalEvidence(row.exposureBefore,state.exposure),'opening exposure does not match prior chronological state')
   const nextExposure={...state.exposure}
   for(const s of row.movement.slices){const surface=segmentAt(input.segments,s.fromKm).surface;for(const id of state.riderIds)nextExposure[id]=surface==='asphalt'?0:(nextExposure[id]??0)+s.seconds}
   assert(equalEvidence(row.exposureAfter,nextExposure),'terminal exposure does not reconcile with surface slices')
   assert(Array.isArray(row.perRider)&&row.perRider.length===state.riderIds.length&&equalEvidence(row.perRider.map((r:any)=>r.riderId).sort(),state.riderIds.slice().sort()),'workload rider membership is incomplete or duplicated')
   const nextEnergy:Record<string,number>={}
   for(const work of row.perRider){
    const rider=byId.get(work.riderId)!,score=cobbledSuitabilityScore(rider.attributes)
    assert(work.openingEnergy===state.energy[work.riderId]&&Array.isArray(work.workloadSlices)&&work.workloadSlices.length===row.movement.slices.length,'workload opening reserve or slice coverage is inconsistent')
    let uncapped=0
    for(const [sliceIndex,ws] of work.workloadSlices.entries()){
     const ms=row.movement.slices[sliceIndex],surface=segmentAt(input.segments,ms.fromKm).surface,fx=cobbledSurfaceEffects(surface,score,policy)
     const effects=calculateWeatherPerformanceEffects(input.weather,ms.fromKm),canonicalWeatherMultiplier=Math.max(effects.energyConsumptionMultiplier,effects.staminaConsumptionMultiplier)
     assert(ws.fromKm===ms.fromKm&&ws.toKm===ms.toKm&&ws.seconds===ms.seconds&&ws.speedKmh===ms.speedKmh&&ws.surface===surface&&close(ws.baseEnergyMultiplier,canonicalWeatherMultiplier)&&close(ws.surfaceEnergyMultiplier,fx.energyMultiplier)&&close(ws.energyMultiplier,canonicalWeatherMultiplier*fx.energyMultiplier),'individual slice workload witness is inconsistent')
     const canonical=calculateRiderEnergyCost({currentEnergy:work.openingEnergy,speedKmh:ms.speedKmh,baseSpeedKmh:input.baseSpeedKmh,gradientPercent:0,tickSeconds:1,stamina:rider.attributes.stamina,resistance:rider.attributes.resistance,recovery:rider.attributes.recovery})
     const gross=canonical.grossEnergyCost*ms.seconds
     const charge=gross*canonical.efficiencyMultiplier*ws.energyMultiplier*(input.supplyMultiplier??1)
     assert(close(ws.grossCost,gross)&&close(ws.efficiencyMultiplier,canonical.efficiencyMultiplier)&&close(ws.uncappedCost,charge),'individual per-slice energy calculation does not reconcile')
     uncapped+=charge
    }
    const terminal=Math.max(0,work.openingEnergy-uncapped)
    assert(close(work.uncappedCost,uncapped)&&close(work.energy,terminal)&&close(work.energyCost,work.openingEnergy-terminal),'individual energy, supply-once or single-reserve-cap reconciliation failed')
    nextEnergy[work.riderId]=terminal
   }
   state.distanceKm=row.toKm;state.energy=nextEnergy;state.exposure=nextExposure
   if(row.finished)for(const id of state.riderIds)finish.set(id,{second:raceSecond+row.elapsedSeconds,energy:state.energy[id]})
  }
  assert(tick.separations.length>=auditedEvents.length&&tick.separations.length<=policy.maximumGroups-1,'separation history must be monotonic and bounded')
  const newEvents=tick.separations.slice(auditedEvents.length)
  for(const ev of newEvents){
   const source=states.get(ev.sourceGroupId),row=tick.groups.find((x:any)=>x.groupId===ev.sourceGroupId)
   assert(source&&row&&ev.frontGroupId===ev.sourceGroupId&&ev.droppedGroupId===`${ev.sourceGroupId}:cobble:${tick.raceSecond}`&&!knownGroupIds.has(ev.droppedGroupId),'unknown, duplicate or invalid separation group identifier')
   assert(ev.kilometre===row.toKm&&close(ev.raceSecond,tick.raceSecond+row.elapsedSeconds)&&row.toKm<input.distanceKm,'separation did not occur at actual prefinish movement endpoint')
   const probeKm=Math.min(row.toKm,input.distanceKm-Number.EPSILON),current=segmentAt(input.segments,probeKm).surface
   assert(current==='moderate_cobble'||current==='severe_cobble','separation outside a cobbled sector')
   const ranked=source.riderIds.map(id=>({id,score:cobbledSuitabilityScore(byId.get(id)!.attributes),exposure:source.exposure[id]}))
   const mean=ranked.reduce((n,r)=>n+r.score,0)/ranked.length,weather=calculateWeatherPerformanceEffects(input.weather,probeKm).speedMultiplier
   const groupSpeed=Math.min(input.maximumSpeedKmh,input.baseSpeedKmh*weather*ranked.reduce((n,r)=>n+cobbledSurfaceEffects(current,r.score,policy).speedFactor,0)/ranked.length)
   const deficits=Object.fromEntries(ranked.map(r=>[r.id,groupSpeed-Math.min(input.maximumSpeedKmh,input.baseSpeedKmh*weather*cobbledSurfaceEffects(current,r.score,policy).speedFactor)]))
   const eligible=ranked.filter(r=>mean-r.score>=policy.separationMinimumSkillGap&&r.exposure>=policy.separationExposureSeconds&&deficits[r.id]>0).map(r=>r.id)
   assert(eligible.length>0&&eligible.length<source.riderIds.length&&equalEvidence(ev.riderIds,eligible),'separation eligibility does not match measured exposure and physically constrained pace')
   assert(groupSpeed===Math.min(input.maximumSpeedKmh,groupSpeed),'separation group pace is invalid')
   assert(states.size+1<=policy.maximumGroups,'maximum group count exceeded by simultaneous separation events')
   const dropped=new Set(eligible),frontIds=source.riderIds.filter(id=>!dropped.has(id))
   assert(frontIds.length>0&&source.riderIds.every(id=>eligible.includes(id)||frontIds.includes(id)),'separation membership does not partition source group')
   assert(Object.keys(ev.paceDeficitsKmh).sort().join(',')===eligible.slice().sort().join(',')&&equalEvidence(ev.paceDeficitsKmh,Object.fromEntries(eligible.map(id=>[id,deficits[id]]))),'numerical separation pace deficits do not match independently calculated pace')
   const splitEnergy=source.energy,splitExposure=source.exposure
   source.riderIds=frontIds;source.energy=Object.fromEntries(frontIds.map(id=>[id,splitEnergy[id]]));source.exposure=Object.fromEntries(frontIds.map(id=>[id,splitExposure[id]]))
   states.set(ev.droppedGroupId,{riderIds:eligible,distanceKm:source.distanceKm,energy:Object.fromEntries(eligible.map(id=>[id,splitEnergy[id]])),exposure:Object.fromEntries(eligible.map(id=>[id,splitExposure[id]]))})
   knownGroupIds.add(ev.droppedGroupId);auditedEvents.push({...ev,_tick:tickIndex})
  }
  assert(equalEvidence(tick.separations,auditedEvents.map(({_tick,...ev}:any)=>ev)),'tick separation event chain is inconsistent')
 }
 assert(equalEvidence(receipt.separationEvents,auditedEvents.map(({_tick,...ev}:any)=>ev)),'final separation event history is inconsistent')
 const finalGroups=[...states.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([groupId,s])=>({groupId,riderIds:s.riderIds,distanceKm:s.distanceKm,energyByRiderId:s.energy,exposureSecondsByRiderId:s.exposure}))
 assert(equalEvidence(receipt.groups,finalGroups)&&finalGroups.every(g=>g.distanceKm===input.distanceKm),'terminal group state or classification coverage is inconsistent')
 const expectedResults=[...finish].map(([riderId,v])=>({riderId,finishTimeSeconds:v.second,energy:v.energy,rank:0})).sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId)).map((r,index)=>({...r,rank:index+1}))
 assert(equalEvidence(receipt.results,expectedResults)&&expectedResults.length===input.riders.length,'fractional finish time, terminal reserve or final classification witness is inconsistent')
 return true
}

/** Replay receipt verification is fail-closed after independent movement and
 * workload auditing, then additionally checks full deterministic replay. */
export function verifyCobbledReplay(input:CobbledStageInput,receipt:CobbledStageResult):boolean {
 try {auditCobbledPhysicalReceipt(input,receipt);const expected=runCobbledTerrainStage(input);return expected.hash===receipt.hash&&JSON.stringify(expected)===JSON.stringify(receipt)}catch{return false}
}
