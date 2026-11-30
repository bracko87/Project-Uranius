// 043BD.6 offline audit. Bind a complete run to its synthetic opening evidence.
import {isDeepStrictEqual} from 'node:util'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {createInitialState} from '../src/race-engine/simulation/createInitialState'
import {calculateCourseWindEnergy} from '../src/race-engine/simulation/calculateCourseWindEnergy'
import {calculateWeatherPerformanceEffects} from '../src/race-engine/simulation/weatherPerformanceEffects'
import {calculateWeatherFatigueForExposure} from '../src/race-engine/simulation/runtimeWeatherFatigue'
import {startMultiRiderIncident} from './uranius-multi-rider-incident-motion-review'
import {reviewExactMountainWeatherStage} from './uranius-physical-incident-finish-review'
import {resolvePreparedPhysicalWeather} from './uranius-prepared-physical-weather-review'
import type {EnergyMultipliers} from './uranius-resource-energy-review'
import {carryoverDigest} from './uranius-multistage-carryover-review.mjs'

export type ExactStageEvidence={
 provenance:'synthetic_review_fixture'
 input:StageInput
 weather:StageWeatherInput
 repairs:Parameters<typeof startMultiRiderIncident>[1]
 supply:EnergyMultipliers
}
const req=(x:unknown,m:string)=>{if(!x)throw Error('043BD.6: '+m)}
const near=(a:number,b:number)=>Math.abs(a-b)<1e-8

export function runFrozenExactStage(evidence:ExactStageEvidence,expectedSha256:string){
 req(evidence?.provenance==='synthetic_review_fixture'&&carryoverDigest(evidence)===expectedSha256,
  'frozen synthetic exact stage evidence required')
 req(Object.keys(evidence).sort().join(',')==='input,provenance,repairs,supply,weather','unsupported exact stage inputs')
 const {input,weather,repairs,supply}=evidence
 req(input.weather===undefined&&input.riders.every(r=>r.condition&&r.equipment===undefined)&&
  Object.keys(supply).length===input.riders.length&&input.riders.every(r=>Object.hasOwn(supply,r.riderId)),
  'complete rider readiness and supply with no equipment required')
 req(weather.courseBearingSegments?.length,'exact course coverage required')
 const effectAt=(km:number)=>calculateWeatherPerformanceEffects(weather,km)
 const prepared=resolvePreparedPhysicalWeather(input,{
  weatherCondition:weather.condition,precipitationMm:weather.precipitationMm,
  weatherMultiplier:Math.min(2.5,Math.max(...weather.courseBearingSegments!.map(s=>effectAt(s.fromKm).incidentProbabilityMultiplier))),
 },weather)
 const initial={...createInitialState(input),input:{...input,weather},weatherPerformanceEffectsEnabled:true}
 return {initial,prepared,finish:reviewExactMountainWeatherStage(initial,repairs,supply,prepared)}
}

export function exactOpeningIncidents(evidence:ExactStageEvidence){
 const affectedRiderIds=evidence.repairs.map(r=>r.riderId).sort()
 return affectedRiderIds.map(riderId=>({
  riderId,incidentId:'opening-mechanical:'+riderId,kind:'technical_incident' as const,km:0,
  sourceGroupRiderIds:evidence.input.riders.map(r=>r.riderId).sort(),affectedRiderIds,
 }))
}

export function auditExactStage(finish:ReturnType<typeof reviewExactMountainWeatherStage>,evidence:ExactStageEvidence,expectedSha256:string){
 req(Array.isArray(finish?.ticks)&&finish.ticks.length>0,'missing exact ticks')
 req(!hasDynamicWeatherReceipts(finish),'dynamic weather post-stage workload is outside scope')
 const {initial,prepared,finish:replay}=runFrozenExactStage(evidence,expectedSha256)
 req(finish.ticks.length===replay.ticks.length,'missing or extra exact ticks')
 // Replay the only admitted prefix from the hash-bound synthetic inputs.
 // This checks complete movement, group contacts, membership, identities and
 // chronology, including fields outside the separately audited workload.
 req(isDeepStrictEqual(finish,replay),'exact receipt differs from frozen replay')
 let previous=evidence.repairs.length?startMultiRiderIncident(initial,evidence.repairs).state:initial
 const movementSpent=new Map<string,number>()
 const terminal=new Map<string,{energy:number;runtimeFatigue:number;seconds:number}>()
 for(const tick of finish.ticks){
  for(const group of tick.exactCourseWind!.groups){
   const proposal=tick.movement.proposals.find(p=>p.groupId===group.groupId)!
   const {slices,elapsedSeconds,finished,nextDistanceKm}=group.movement
   req(previous.groups[group.groupId].distanceKm===slices[0].fromKm&&proposal.nextDistanceKm===nextDistanceKm&&
    near(slices.reduce((sum,s)=>sum+s.seconds,0),elapsedSeconds)&&
    (finished?elapsedSeconds>0&&elapsedSeconds<=tick.movement.tickSeconds:near(elapsedSeconds,tick.movement.tickSeconds)),
    'invalid exact group coverage')
   for(const slice of slices){
    const w=calculateWeatherPerformanceEffects(evidence.weather,slice.fromKm)
    req(slice.energyMultiplier===Math.max(w.energyConsumptionMultiplier,w.staminaConsumptionMultiplier)&&
     slice.speedKmh<=evidence.input.settings.maximumSpeedKmh,'invalid local weather or speed cap')
   }
   for(const {riderId,...receipt} of group.riders){
    const r=previous.riders[riderId]
    const expected=calculateCourseWindEnergy({currentEnergy:r.energy,baseSpeedKmh:proposal.baseSpeedKmh,
     gradientPercent:proposal.gradientPercent,stamina:r.attributes.stamina,resistance:r.attributes.resistance,recovery:r.attributes.recovery},
     slices,evidence.supply[riderId])
    const application=tick.energy.find(a=>a.riderId===riderId)!
    const current=tick.state.riders[riderId]
    req(isDeepStrictEqual(receipt,expected)&&application.previousEnergy===r.energy&&application.nextEnergy===current.energy&&
     current.energy===expected.nextEnergy,'exact energy debit does not reconcile')
    const factor=prepared.effects.fatigueGainMultiplier
    const fatigue=factor===1?(r.runtimeFatigue??0):calculateWeatherFatigueForExposure({
     currentRuntimeFatigue:r.runtimeFatigue??0,tickSeconds:finished?elapsedSeconds:tick.movement.tickSeconds,
     fatigueGainMultiplier:factor,resistance:r.attributes.resistance,recovery:r.attributes.recovery,
    }).nextRuntimeFatigue
    req((current.runtimeFatigue??0)===fatigue,'exact fatigue exposure does not reconcile')
    movementSpent.set(riderId,(movementSpent.get(riderId)??0)+expected.energyCost)
    if(finished){
     const crossing=tick.crossings.find(c=>c.riderId===riderId)
     req(crossing&&!terminal.has(riderId)&&near(crossing.finishTimeSeconds!,previous.raceSecond+elapsedSeconds),'exact crossing mismatch')
     terminal.set(riderId,{energy:current.energy,runtimeFatigue:fatigue,seconds:crossing!.finishTimeSeconds!})
    }
   }
  }
  previous=tick.state
 }
 req(terminal.size===evidence.input.riders.length,'incomplete terminal workload')
 return evidence.input.riders.map(({riderId,teamId})=>{
  const startEnergy=initial.riders[riderId].energy
  const incidentLoss=Math.min(startEnergy,evidence.repairs.find(r=>r.riderId===riderId)?.energyLossPoints??0)
  const spent=movementSpent.get(riderId)!
  const end=terminal.get(riderId)!
  req(near(startEnergy-incidentLoss-spent,end.energy),'stage energy does not conserve')
  return {riderId,teamId,startEnergy,incidentLoss,movementSpent:spent,terminalEnergy:end.energy,
   runtimeWeatherFatigue:end.runtimeFatigue,finishTimeSeconds:end.seconds}
 })
}

export function hasDynamicWeatherReceipts(finish:ReturnType<typeof reviewExactMountainWeatherStage>):boolean{
 return 'dynamicWeatherEvidenceSha256' in finish||'weatherTimeline' in finish||
  (Array.isArray(finish.ticks)&&finish.ticks.some(t=>
   t.exactCourseWind?.groups?.some(g=>g.movement?.slices?.some(s=>s.weather!==undefined)||
    g.riders?.some(r=>r.rows?.some(s=>'weather' in s)))))
}
