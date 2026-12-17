import assert from 'node:assert/strict'
import {deterministicHashValue} from '../src/race-engine/simulation/canonicalSerialization'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {BK6_RIDER_LIFECYCLE_VERSION} from '../src/race-engine/simulation/bk6RiderLifecycle'
import {BK6_DEFAULT_EFFORT_MODEL} from '../src/race-engine/simulation/bk6TacticalCommandContract'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,auditCombinedFullScaleReceipt,createCombinedFullScalePhysicsSession,
 restoreCombinedFullScalePhysicsSession,runCombinedFullScalePhysicalStage,verifyCombinedFullScaleReplay,type CombinedFullScaleEvidence} from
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
const legacyCheckpointSession=createCombinedFullScalePhysicsSession(base)
legacyCheckpointSession.advanceTicks(1)
assert.throws(()=>restoreCombinedFullScalePhysicsSession(evidence,legacyCheckpointSession.createCheckpoint()),
 /checkpoint envelope/,'command-free checkpoint state cannot be reinterpreted as a withdrawal-aware checkpoint')
const session=createCombinedFullScalePhysicsSession(evidence)
assert.equal(session.getCurrentState().riderLifecycle?.statusByRider[riderIds[1]],'active')
session.advanceTicks(1)
const preWithdrawalCheckpoint=session.createCheckpoint()
const preWithdrawalRestore=restoreCombinedFullScalePhysicsSession(evidence,preWithdrawalCheckpoint)
const openingTick=preWithdrawalRestore.getCurrentState().latestTick as any
assert.ok(openingTick.groups.some((group:any)=>group.riderIds.includes(riderIds[1])),
 'the withdrawing rider participates in real canonical movement before the request')
const accepted=preWithdrawalRestore.submitRiderWithdrawal({eventId:'withdraw-ab02-r2',riderId:riderIds[1],reason:'medical'})
assert.deepEqual(accepted,{accepted:true,reason:null,revision:1})
const pendingCheckpoint=preWithdrawalRestore.createCheckpoint()
assert.equal(pendingCheckpoint.checkpointVersion,'043AB03_bk6_lifecycle_checkpoint_v3')
const pendingRestore=restoreCombinedFullScalePhysicsSession(evidence,pendingCheckpoint)
assert.equal(pendingRestore.getCurrentState().completedTicks,1)
assert.equal(pendingRestore.getCurrentState().riderLifecycle?.statusByRider[riderIds[1]],'active')
const afterBoundary=pendingRestore.advanceTicks(1)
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
const rejectedCommand=pendingRestore.submitTacticalCommand({commandId:'after-withdrawal',raceId:stage.raceId,stageId:stage.stageId,
 ownerId:id(20),teamId,riderId:riderIds[1],sequence:1,submittedTick:2,applicationTick:2,expectedRevision:2,
 requested:{expectedRevision:2,requestedTick:2,kind:'effort',payload:{level:'increased'}}})
assert.equal(rejectedCommand.accepted,false)
assert.equal(rejectedCommand.reason,'rider_not_active_at_boundary')
assert.equal(pendingRestore.submitRiderWithdrawal({eventId:'withdraw-ab02-r2-again',riderId:riderIds[1],reason:'voluntary'}).accepted,false)
assert.equal(pendingRestore.submitRiderWithdrawal({eventId:'withdraw-ab02-r1',riderId:riders[0].riderId,reason:'voluntary'}).accepted,false,
 'the last active competitor cannot be withdrawn')
const afterWithdrawalCheckpoint=pendingRestore.createCheckpoint()
const afterWithdrawalRestore=restoreCombinedFullScalePhysicsSession(evidence,afterWithdrawalCheckpoint)
while(!afterWithdrawalRestore.isComplete())afterWithdrawalRestore.advanceTicks(1)
const receipt=afterWithdrawalRestore.finalize()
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
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true)
assert.equal(verifyCombinedFullScaleReplay(evidence,receipt),true,'independent lifecycle audit and mandatory deterministic replay pass after fresh checkpoint restores')
const rehash=(copy:any)=>{const digest={receiptVersion:copy.receiptVersion,evidenceSha256:copy.evidenceSha256,physicalMode:copy.physicalMode,ticks:copy.ticks,
 classification:copy.classification,classificationSha256:copy.classificationSha256,terminalEnergy:copy.terminalEnergy,echelonTicks:copy.echelonTicks,
 ...(copy.tacticalCommands?{tacticalCommands:copy.tacticalCommands}:{}),...(copy.riderLifecycle?{riderLifecycle:copy.riderLifecycle,
 withdrawalEvents:copy.withdrawalEvents,terminalLifecycleEvents:copy.terminalLifecycleEvents}:{}),official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 return {...copy,hash:deterministicHashValue(digest)}}
const omitted={...receipt,withdrawalEvents:[]}
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(omitted)),/lifecycle|withdrawal/i,'rehashed omitted withdrawal is independently rejected')
assert.ok(receipt.riderLifecycle)
const forgedLifecycle={...receipt,riderLifecycle:{...receipt.riderLifecycle,
 events:receipt.riderLifecycle.events.map((e,i)=>i===0?{...e,reason:'voluntary'}:e)}}
forgedLifecycle.riderLifecycle.sha256=deterministicHashValue({version:forgedLifecycle.riderLifecycle.version,tickIndex:forgedLifecycle.riderLifecycle.tickIndex,
 raceSecond:forgedLifecycle.riderLifecycle.raceSecond,statusByRider:forgedLifecycle.riderLifecycle.statusByRider,events:forgedLifecycle.riderLifecycle.events})
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(forgedLifecycle)),/withdrawal|lifecycle/i,'rehashed false withdrawal reason is rejected')
const falseReserve={...receipt,terminalEnergy:{...receipt.terminalEnergy}};falseReserve.terminalEnergy[riderIds[1]]-=1
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(falseReserve)),/terminal reserve|classification|receipt/i,
 'rehashed incorrect frozen withdrawal energy is rejected')
const moved=structuredClone(receipt),lastWithdrawalTick=moved.ticks.find((tick:any)=>tick.withdrawalEvents?.length)
const badRow=lastWithdrawalTick.groups[0]
badRow.riderIds.push(riderIds[1]);assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(moved)),/lifecycle|membership|group/i,
 'post-withdrawal movement/membership cannot be introduced by rehashing')
const unknownField=structuredClone(receipt) as any;unknownField.unverified=true
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(unknownField)),/authority flags|offline evidence/i,
 'unknown full-scale lifecycle receipt fields are rejected even with a recomputed known-field digest')
const badCheckpoint=structuredClone(afterWithdrawalCheckpoint) as any;badCheckpoint.runtime.lifecycleRuntime.events[0].reason='voluntary'
const {checkpointSha256:_,...checkpointBody}=badCheckpoint;badCheckpoint.checkpointSha256=deterministicHashValue(checkpointBody)
assert.throws(()=>restoreCombinedFullScalePhysicsSession(evidence,badCheckpoint),/withdrawal witness|state|checkpoint/i,
 'rehashed inconsistent checkpoint lifecycle is rejected')
console.log('PASS AB-03 independent withdrawal audit, checkpoint restore, deterministic replay and rehashed lifecycle forgery rejection')
