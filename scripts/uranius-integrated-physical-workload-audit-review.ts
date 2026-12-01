// Independent per-slice conservation audit for the explicitly opted-in 043BH
// physical runners. This is review-only and has no result-persistence authority.
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {calculateCourseWindEnergy} from '../src/race-engine/simulation/calculateCourseWindEnergy'
import {calculateWeatherFatigueForSlices} from '../src/race-engine/simulation/runtimeWeatherFatigue'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {DynamicRaceWeather} from '../src/race-engine/simulation/dynamicRaceWeather'
import {startMultiRiderIncident} from './uranius-multi-rider-incident-motion-review'
import {carryoverDigest} from './uranius-multistage-carryover-review.mjs'
import {calculateMultiGroupMovement} from '../src/race-engine/simulation/multiGroupMovement'
import {createWetRoadConstraintAt,validateWetRoadEvidence,wetRoadSegmentAt} from './uranius-wet-road-downhill-review'
import {getStageTerrainSample} from '../src/race-engine/simulation/stageProfile'
import {WET_ROAD_POLICY} from './uranius-wet-road-downhill-review'

const req=(x:unknown,m:string)=>{if(!x)throw Error('043BH workload audit: '+m)}
const near=(a:number,b:number,tolerance=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tolerance

export function auditIntegratedPhysicalWorkload({mode,evidence,receipt}:any){
 req(['dynamic','crosswind','echelon','wet-road-downhill'].includes(mode)&&evidence?.provenance==='synthetic_review_fixture'&&
  receipt?.physicalClassificationComputed===true&&receipt.official===false,'recognized synthetic physical stage required')
 const {input,openingWeather,intervals,supply}=evidence
 const timeline=new DynamicRaceWeather(openingWeather,input.distanceKm,intervals)
 const opening={...createInitialState(input),input:{...input,weather:openingWeather},weatherPerformanceEffectsEnabled:true}
 let previous=mode==='dynamic'&&evidence.repairs.length?startMultiRiderIncident(opening,evidence.repairs).state:opening
 const wetCapabilityByRider=mode==='wet-road-downhill'
  ?validateWetRoadEvidence(input,evidence.roadSegments,evidence.descendingCapabilities):undefined
 const energyRows:any[]=[],fatigueRows:any[]=[],tickRows:any[]=[]
 req(Array.isArray(receipt.ticks)&&receipt.ticks.length>0,'complete physical tick history required')
 for(const [tickIndex,tick] of receipt.ticks.entries()){
  const exact=tick.exactCourseWind
  req(exact&&Array.isArray(exact.groups)&&Array.isArray(tick.energy),'exact per-group slice and energy evidence required')
  const echelon=mode==='echelon'?receipt.echelonTicks?.[tickIndex]:undefined
  if(mode==='echelon')req(echelon&&echelon.raceSecond===previous.raceSecond,'chronological echelon workload receipt required')
  const movementGroups=new Set<string>(),movementRiders=new Set<string>()
  const neutralProposals=mode==='wet-road-downhill'?calculateMultiGroupMovement(previous,undefined,true,false).proposals:undefined
  const positionAt=(movement:any,seconds:number)=>{
   let elapsed=0
   for(const slice of movement.slices){
    if(seconds<=elapsed+slice.seconds+1e-8)return slice.fromKm+slice.speedKmh*Math.max(0,seconds-elapsed)/3600
    elapsed+=slice.seconds
   }
   return movement.nextDistanceKm
  }
  for(const group of exact.groups){
   const before=previous.groups[group.groupId],proposal=tick.movement.proposals.find((p:any)=>p.groupId===group.groupId)
   const movement=group.movement
   req(before?.active&&proposal&&movement&&Array.isArray(movement.slices)&&movement.slices.length>0&&
    near(movement.slices[0].fromKm,before.distanceKm),'physical movement does not start from the preceding authoritative state')
   req(!movementGroups.has(group.groupId),'duplicate physical movement group')
   movementGroups.add(group.groupId)
   let position=before.distanceKm,seconds=0
   const wetRoad=mode==='wet-road-downhill'?createWetRoadConstraintAt(input,evidence.roadSegments,wetCapabilityByRider!,before.riderIds):undefined
   const neutralProposal=neutralProposals?.find((p:any)=>p.groupId===group.groupId)
   if(wetRoad)req(neutralProposal,'wet-road replay lacks independent neutral pace')
   for(const slice of movement.slices){
    const witness=slice.weather,interval=timeline.intervals.find((x:any)=>x.id===witness?.snapshotId)
     if(!interval||!witness)throw Error('043BH workload audit: physical slice lacks a known weather snapshot')
     req(near(witness.toSecond-witness.fromSecond,slice.seconds)&&
      witness.fromSecond>=interval.fromSecond-1e-8&&slice.seconds>0&&near(slice.fromKm,position)&&
     near(slice.toKm-slice.fromKm,slice.speedKmh*slice.seconds/3600)&&slice.speedKmh<=input.settings.maximumSpeedKmh+1e-9,
     'malformed physical slice geometry or weather chronology')
    const next=timeline.intervals.find((x:any)=>x.fromSecond>interval.fromSecond)
    req(!next||witness.toSecond<=next.fromSecond+1e-8,'weather slice crosses an unwitnessed transition')
    const effects=calculateWeatherPerformanceEffects(interval.weather,slice.fromKm)
    req(near(witness.speedMultiplier,effects.speedMultiplier)&&near(witness.fatigueMultiplier,effects.fatigueGainMultiplier)&&
     near(slice.energyMultiplier,Math.max(effects.energyConsumptionMultiplier,effects.staminaConsumptionMultiplier)),
     'slice weather, wind or fatigue multiplier does not reconcile')
    if(wetRoad){
     const segment=wetRoadSegmentAt(evidence.roadSegments,slice.fromKm),road=wetRoad.at(slice.fromKm)
     const gradient=getStageTerrainSample(input,slice.fromKm).gradientPercent
     const capRows=group.riders.map((r:any)=>{
      const score=wetCapabilityByRider!.get(r.riderId)!,friction=WET_ROAD_POLICY.friction[segment.surface]
      const control=gradient<0?WET_ROAD_POLICY.descendingControlMinimum+
       (WET_ROAD_POLICY.descendingControlMaximum-WET_ROAD_POLICY.descendingControlMinimum)*score/100:1
      const cap=segment.cornerRadiusMeters===null?input.settings.maximumSpeedKmh:
       Math.min(input.settings.maximumSpeedKmh,Math.sqrt(friction*WET_ROAD_POLICY.gravityMps2*
        Math.cos(Math.atan(gradient/100))*segment.cornerRadiusMeters)*3.6*control)
      return {riderId:r.riderId,speedCapKmh:cap}
     }).sort((a:any,b:any)=>a.riderId.localeCompare(b.riderId))
     const independentRoad={surface:segment.surface,cornerRadiusMeters:segment.cornerRadiusMeters,gradientPercent:gradient,
      riderCapsKmh:capRows,groupSpeedCapKmh:Math.min(...capRows.map((r:any)=>r.speedCapKmh))}
     const expectedSpeed=Math.min(input.settings.maximumSpeedKmh,neutralProposal!.appliedSpeedKmh*effects.speedMultiplier,independentRoad.groupSpeedCapKmh)
     req((slice as any).roadConstraint&&carryoverDigest((slice as any).roadConstraint)===carryoverDigest(independentRoad)&&
      carryoverDigest(independentRoad)===carryoverDigest(road)&&slice.toKm<=segment.toKm+1e-10&&near(slice.speedKmh,expectedSpeed),
      'road surface, geometry, downhill capability, group cap or speed does not independently reconcile')
    }
    position=slice.toKm;seconds+=slice.seconds
   }
   req(near(position,movement.nextDistanceKm)&&near(seconds,movement.elapsedSeconds)&&
    near(position-before.distanceKm,movement.slices.reduce((n:number,s:any)=>n+s.speedKmh*s.seconds/3600,0)),
    'integrated movement distance and elapsed time do not reconcile')
   if(movement.contact){
    const target=exact.groups.find((x:any)=>x.groupId===group.contactTargetId)
    req(target&&near(positionAt(movement,movement.contact.seconds),movement.contact.distanceKm)&&
     near(positionAt(target.movement,movement.contact.seconds),movement.contact.distanceKm),
     'pursuit contact does not occur at a shared physical position')
   }else req(near(movement.nextDistanceKm,proposal.nextDistanceKm),'course movement differs from physical proposal')
   for(const rider of group.riders){
    const riderId=rider.riderId,priorRider=previous.riders[riderId],nextRider=tick.state.riders[riderId]
    req(priorRider?.stageStatus==='racing'&&nextRider&&Array.isArray(rider.rows)&&rider.rows.length===movement.slices.length&&
     !movementRiders.has(riderId),'incomplete or duplicate slice energy rider')
    movementRiders.add(riderId)
    const multiplier=supply[riderId]
    req(Number.isFinite(multiplier)&&multiplier>=.9&&multiplier<=1,'audited supply multiplier missing')
    let shelter:Record<string,number>|undefined
    let shelterWitness:any
    if(mode==='echelon'){
     shelterWitness=echelon.energyByRider?.find((x:any)=>x.riderId===riderId&&x.groupId===group.groupId)
     req(shelterWitness&&shelterWitness.slices.length===movement.slices.length,'complete per-slice shelter witness required')
     shelter={}
     for(const [sliceIndex,slice] of movement.slices.entries()){
      const bearingIndex=openingWeather.courseBearingSegments!.findIndex((s:any)=>slice.fromKm>=s.fromKm&&slice.fromKm<s.toKm)
      const snapshotId=slice.weather.snapshotId
      const formation=echelon.formations.find((f:any)=>f.groupId===group.groupId&&f.snapshotId===snapshotId&&f.courseSegmentIndex===bearingIndex)
      const position=formation?.formation.positions.find((p:any)=>p.riderId===riderId)
      const witness=shelterWitness.slices[sliceIndex],scheduleKey=`${snapshotId}#${bearingIndex}`
      req(bearingIndex>=0&&position&&witness.snapshotId===snapshotId&&witness.courseSegmentIndex===bearingIndex&&
       near(witness.shelterEnergyMultiplier,position.shelterEnergyMultiplier)&&Number.isFinite(position.shelterEnergyMultiplier),
       'shelter debit differs from the actual formation position')
      shelter[scheduleKey]=position.shelterEnergyMultiplier
     }
    }
    const expected=calculateCourseWindEnergy({currentEnergy:priorRider.energy,baseSpeedKmh:proposal.baseSpeedKmh,
     gradientPercent:proposal.gradientPercent,stamina:priorRider.attributes.stamina,
     resistance:priorRider.attributes.resistance,recovery:priorRider.attributes.recovery},
     movement.slices,multiplier,shelter,openingWeather)
    const application=tick.energy.find((a:any)=>a.riderId===riderId)
    req(application&&near(application.previousEnergy,priorRider.energy)&&
     near(application.nextEnergy,expected.nextEnergy)&&near(application.energyCost,expected.energyCost)&&
     near(nextRider.energy,expected.nextEnergy)&&near(rider.uncappedCost,expected.uncappedCost)&&
     near(rider.nextEnergy,expected.nextEnergy)&&near(rider.energyCost,expected.energyCost),
     'independent canonical per-slice energy or terminal reserve mismatch')
    for(const [sliceIndex,slice] of expected.rows.entries()){
     const recorded=rider.rows[sliceIndex]
     req(near(recorded.fromKm,slice.fromKm)&&near(recorded.toKm,slice.toKm)&&near(recorded.seconds,slice.seconds)&&
      near(recorded.grossCost,slice.grossCost)&&near(recorded.efficiencyMultiplier,slice.efficiencyMultiplier)&&
      near(recorded.uncappedCost,slice.uncappedCost),'serialized rider slice workload differs from independent calculation')
     if(mode==='echelon'){
      const shelterSlice=shelterWitness.slices[sliceIndex]
      req(near(recorded.uncappedCost,shelterSlice.grossCost*shelterSlice.efficiencyMultiplier*
       shelterSlice.weatherAndWindEnergyMultiplier*shelterSlice.supplyMultiplier*shelterSlice.shelterEnergyMultiplier)&&
       near(shelterSlice.uncappedCost,recorded.uncappedCost),'weather, supply and shelter were not each charged once')
     }
    }
    energyRows.push({raceSecond:previous.raceSecond,riderId,groupId:group.groupId,openingEnergy:priorRider.energy,
     uncappedCost:expected.uncappedCost,debit:expected.energyCost,terminalEnergy:expected.nextEnergy,
     supplyMultiplier:multiplier,...(mode==='echelon'?{shelterSliceCount:shelterWitness.slices.length}:{})})
    const weatherSlices=movement.slices.map((s:any)=>({seconds:s.seconds,multiplier:s.weather.fatigueMultiplier}))
    const priorFatigue=priorRider.runtimeFatigue??0
    const fatigue=weatherSlices.some((s:any)=>s.multiplier>1)
     ?calculateWeatherFatigueForSlices({currentRuntimeFatigue:priorFatigue,
      tickSeconds:movement.finished?rider.elapsedSeconds:tick.movement.tickSeconds,
      resistance:priorRider.attributes.resistance,recovery:priorRider.attributes.recovery},weatherSlices).nextRuntimeFatigue
     :priorFatigue
    req(near(nextRider.runtimeFatigue??0,fatigue),'runtime weather fatigue does not reconcile to canonical exposure slices')
    fatigueRows.push({raceSecond:previous.raceSecond,riderId,priorRuntimeFatigue:priorFatigue,nextRuntimeFatigue:fatigue})
   }
  }
  req(movementRiders.size===tick.energy.length&&tick.energy.every((a:any)=>movementRiders.has(a.riderId)),
   'energy applications do not match complete active physical membership')
  tickRows.push({raceSecond:previous.raceSecond,activeGroups:movementGroups.size,activeRiders:movementRiders.size})
  previous=tick.state
 }
 req(receipt.state.completed&&carryoverDigest(receipt.classification)===receipt.classificationSha256&&
  Object.keys(receipt.state.riders).every((id:string)=>near(receipt.state.riders[id].energy,previous.riders[id].energy)),
  'complete terminal classification and rider energy required')
 return {version:'043BH_integrated_slice_workload_audit_v1',mode,evidenceSha256:carryoverDigest(evidence),
  receiptSha256:carryoverDigest(receipt),ticks:tickRows,energy:energyRows,runtimeFatigue:fatigueRows,
  terminalEnergy:Object.values(receipt.state.riders).map((r:any)=>({riderId:r.riderId,energy:r.energy,runtimeFatigue:r.runtimeFatigue??0}))}
}
