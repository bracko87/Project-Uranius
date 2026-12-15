import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {BK6_RIDER_LIFECYCLE_VERSION} from '../src/race-engine/simulation/bk6RiderLifecycle'
import {BK6_DEFAULT_EFFORT_MODEL} from '../src/race-engine/simulation/bk6TacticalCommandContract'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,auditCombinedFullScaleReceipt,createCombinedFullScalePhysicsSession,
 restoreCombinedFullScalePhysicsSession,runCombinedFullScalePhysicalStage,type CombinedFullScaleEvidence} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const id=(n:number)=>`84320000-0000-4000-8000-${String(n).padStart(12,'0')}`
const teamId=id(10),riderIds=[id(100),id(101)]
const riders:StageInput['riders']=riderIds.map((riderId,index)=>({riderId,teamId,riderName:`AB-02 rider ${index+1}`,
 teamName:'AB-02 synthetic team',role:index===0?'captain':'domestique',condition:{startingEnergy:90,fatigueBeforeStage:0,morale:50,
 availabilityStatus:'fit'},attributes:{flat:78,sprint:76,climbing:75,stamina:76,resistance:77,recovery:75,acceleration:76,
 teamwork:74,timeTrial:76,raceIq:75}}))
const distanceKm=1
const stage:StageInput={raceId:id(1),stageId:id(2),stageName:'AB-02 physical withdrawal fixture',stageFormat:'road_race',distanceKm,
 seed:'043AB02-withdrawal-fixed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:60},
 teams:[{teamId,teamName:'AB-02 synthetic team',captainRiderId:riderIds[0],riderIds}],riders,orders:[],
 profilePoints:[{kilometre:0,elevationMetres:120},{kilometre:distanceKm,elevationMetres:120}]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:5,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:distanceKm,courseBearingDegrees:0}]}
const base:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',
 topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,openingWeather,
 weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:5,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:distanceKm,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:distanceKm,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],descendingCapabilities:riders.map(rider=>({riderId:rider.riderId,score:75})),
 supply:Object.fromEntries(riderIds.map(riderId=>[riderId,1])),policy:COMBINED_CROSSWIND_ECHELON_POLICY,
 crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:distanceKm,widthMeters:6}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY}}}

const legacy=runCombinedFullScalePhysicalStage(base)
assert.equal('riderLifecycle' in legacy,false,'command-free historical receipts omit the opt-in lifecycle contract')
const evidence:CombinedFullScaleEvidence={...base,riderLifecycleVersion:BK6_RIDER_LIFECYCLE_VERSION,
 tacticalAuthority:{version:'043BL3C_synthetic_owner_map_v1',ownerByTeam:{[teamId]:id(20)}},tacticalModel:BK6_DEFAULT_EFFORT_MODEL}
assert.throws(()=>runCombinedFullScalePhysicalStage(evidence),/AB-03 independent auditing/,
 'the ordinary full-stage receipt path remains closed until lifecycle auditing is complete')
const legacyCheckpointSession=createCombinedFullScalePhysicsSession(base)
legacyCheckpointSession.advanceTicks(1)
assert.throws(()=>restoreCombinedFullScalePhysicsSession(evidence,legacyCheckpointSession.createCheckpoint()),
 /AB-03 lifecycle checkpoint validation/,'command-free checkpoint state cannot be reinterpreted as a withdrawal-aware checkpoint')
const session=createCombinedFullScalePhysicsSession(evidence)
assert.equal(session.getCurrentState().riderLifecycle?.statusByRider[riderIds[1]],'active')
session.advanceTicks(1)
const openingTick=session.getCurrentState().latestTick as any
assert.ok(openingTick.groups.some((group:any)=>group.riderIds.includes(riderIds[1])),
 'the withdrawing rider participates in real canonical movement before the request')
const accepted=session.submitRiderWithdrawal({eventId:'withdraw-ab02-r2',riderId:riderIds[1],reason:'medical'})
assert.deepEqual(accepted,{accepted:true,reason:null,revision:1})
const afterBoundary=session.advanceTicks(1)
assert.equal(afterBoundary.riderLifecycle?.statusByRider[riderIds[1]],'withdrawn')
assert.equal(afterBoundary.activeGroups.reduce((count,group)=>count+group.riderIds.length,0),1,
 'remaining rider continues in a singleton physical group')
const singleton=afterBoundary.activeGroups[0]
assert.deepEqual(singleton.riderIds,[riderIds[0]])
assert.deepEqual(Object.keys(singleton.energy),[riderIds[0]])
assert.deepEqual(Object.keys(singleton.exposure),[riderIds[0]])
assert.deepEqual(Object.keys(singleton.crosswindExposure??{}),[riderIds[0]])
const withdrawnEvent=(afterBoundary.latestTick as any).withdrawalEvents[0]
assert.deepEqual({eventId:withdrawnEvent.eventId,riderId:withdrawnEvent.riderId,tickIndex:withdrawnEvent.tickIndex,
 raceSecond:withdrawnEvent.raceSecond,groupId:withdrawnEvent.groupId,reason:withdrawnEvent.reason},
 {eventId:'withdraw-ab02-r2',riderId:riderIds[1],tickIndex:2,raceSecond:30,groupId:'g0',reason:'medical'})
assert.equal(afterBoundary.terminalEnergy[riderIds[1]],withdrawnEvent.energy,
 'energy is frozen at the withdrawal boundary')
const rejectedCommand=session.submitTacticalCommand({commandId:'after-withdrawal',raceId:stage.raceId,stageId:stage.stageId,
 ownerId:id(20),teamId,riderId:riderIds[1],sequence:1,submittedTick:2,applicationTick:2,expectedRevision:2,
 requested:{expectedRevision:2,requestedTick:2,kind:'effort',payload:{level:'increased'}}})
assert.equal(rejectedCommand.accepted,false)
assert.equal(rejectedCommand.reason,'rider_not_active_at_boundary')
assert.equal(session.submitRiderWithdrawal({eventId:'withdraw-ab02-r2-again',riderId:riderIds[1],reason:'voluntary'}).accepted,false)
assert.equal(session.submitRiderWithdrawal({eventId:'withdraw-ab02-r1',riderId:riders[0].riderId,reason:'voluntary'}).accepted,false,
 'the last active competitor cannot be withdrawn')
assert.throws(()=>session.createCheckpoint(),/AB-03 lifecycle checkpoint schema/,
 'lifecycle checkpointing remains fail-closed until the independent AB-03 checkpoint auditor is implemented')
while(!session.isComplete())session.advanceTicks(1)
const receipt=session.finalize()
assert.equal(receipt.classification.length,1)
assert.equal(receipt.classification[0].riderId,riderIds[0])
assert.equal(receipt.withdrawalEvents?.length,1)
assert.equal(receipt.terminalEnergy[riderIds[1]],withdrawnEvent.energy)
for(const tick of receipt.ticks){
 if(tick.raceSecond>=withdrawnEvent.raceSecond){
  for(const group of tick.groups){
   assert.equal(group.riderIds.includes(riderIds[1]),false,'withdrawn rider cannot return to movement topology')
   assert.equal(group.riders.some((row:any)=>row.riderId===riderIds[1]),false,'withdrawn rider consumes no later race workload')
  }
 }
}
assert.equal(receipt.riderLifecycle?.statusByRider[riderIds[0]],'finished')
assert.equal(receipt.riderLifecycle?.statusByRider[riderIds[1]],'withdrawn')
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,receipt),/canonical receipt digest/,
 'the ordinary auditor must refuse lifecycle evidence until AB-03 independently verifies it')
console.log('PASS AB-02 canonical physical withdrawal: real pre-withdrawal movement, boundary removal, frozen energy, command rejection, singleton continuation and finish')
