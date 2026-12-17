import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {BK6_DEFAULT_EFFORT_MODEL,type BK6TacticalCommandSubmission} from '../src/race-engine/simulation/bk6TacticalCommandContract'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,auditCombinedFullScaleReceipt,
 createCombinedFullScalePhysicsSession,restoreCombinedFullScalePhysicsSession,runCombinedFullScalePhysicalStage,type CombinedFullScaleEvidence} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {deterministicHashValue} from '../src/race-engine/simulation/canonicalSerialization'
import {createBK6ITTStartSchedule} from '../src/race-engine/simulation/bk6IndividualTimeTrialContract'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'

const uid=(n:number)=>`80000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const teamId=uid(1)
const riders=Array.from({length:3},(_,index)=>({riderId:uid(index+2),teamId,riderName:`ITT rider ${index+1}`,
 teamName:'ITT synthetic team',role:'domestique' as const,condition:{startingEnergy:80,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
 attributes:{flat:70,sprint:65,climbing:70,stamina:75,resistance:70,recovery:70,acceleration:70,teamwork:70,timeTrial:80,raceIq:70}}))
const distanceKm=2
const stage:StageInput={raceId:uid(10),stageId:uid(11),stageName:'BK6 staggered physical start acceptance',stageFormat:'road_race',distanceKm,
 seed:'itt-02-physical-starts',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:[{teamId,teamName:'ITT synthetic team',captainRiderId:riders[0].riderId,riderIds:riders.map(row=>row.riderId)}],riders,orders:[],
 profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:distanceKm,elevationMetres:100}]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:distanceKm,courseBearingDegrees:0}]}
const owners={ [teamId]:uid(12) }
const evidence:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',
 topologyPolicy:COMBINED_FULL_SCALE_POLICY,riderLifecycleVersion:'043AB01_bk6_rider_lifecycle_v1',stage,openingWeather,
 weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:distanceKm,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:distanceKm,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],descendingCapabilities:riders.map(row=>({riderId:row.riderId,score:75})),
 supply:Object.fromEntries(riders.map(row=>[row.riderId,1])),policy:COMBINED_CROSSWIND_ECHELON_POLICY,
 crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:distanceKm,widthMeters:6}],policy:DEFAULT_ECHELON_REVIEW_POLICY},
 tacticalAuthority:{version:'043BL3C_synthetic_owner_map_v1',ownerByTeam:owners},tacticalModel:BK6_DEFAULT_EFFORT_MODEL,
 individualTimeTrial:createBK6ITTStartSchedule({riderIds:riders.map(row=>row.riderId),startIntervalSeconds:30,tickSeconds:30})}
assert.throws(()=>createCombinedFullScalePhysicsSession({...evidence,riderLifecycleVersion:undefined} as any),/lifecycle/)
assert.throws(()=>createCombinedFullScalePhysicsSession({...evidence,contactScheduling:'bk6_bk3_sequential_contacts_v1'}),/incompatible/)
assert.throws(()=>createCombinedFullScalePhysicsSession({...evidence,individualTimeTrial:createBK6ITTStartSchedule({
 riderIds:riders.slice(0,2).map(row=>row.riderId),startIntervalSeconds:30,tickSeconds:30})}),/exact physical starter roster/)
assert.throws(()=>createCombinedFullScalePhysicsSession({...evidence,individualTimeTrial:createBK6ITTStartSchedule({
 riderIds:riders.map(row=>row.riderId),startIntervalSeconds:30,tickSeconds:15})}),/tick duration/)
assert.throws(()=>createCombinedFullScalePhysicsSession({...evidence,physicalMode:'bk4'} as any),/incompatible/)

const session=createCombinedFullScalePhysicsSession(evidence)
const initial=session.getCurrentState()
assert.deepEqual(initial.individualTimeTrial?.startedRiderIds,[riders[0].riderId])
assert.deepEqual(initial.individualTimeTrial?.waitingRiderIds,riders.slice(1).map(row=>row.riderId).sort())
assert.deepEqual(initial.activeGroups.map(group=>group.riderIds),[[riders[0].riderId]])
assert.equal(initial.terminalEnergy[riders[1].riderId],riders[1].condition.startingEnergy)
assert.deepEqual(session.submitRiderWithdrawal({eventId:'itt-withdraw-before-start',riderId:riders[1].riderId,reason:'voluntary'}),
 {accepted:false,reason:'rider_not_active_in_physical_topology',revision:0})

const command:BK6TacticalCommandSubmission={commandId:'itt-effort-0',raceId:stage.raceId,stageId:stage.stageId,ownerId:owners[teamId],teamId,
 riderId:riders[0].riderId,sequence:1,submittedTick:0,applicationTick:0,expectedRevision:0,
 requested:{expectedRevision:0,requestedTick:0,kind:'effort',payload:{level:'increased'}}}
const waitingCommandSession=createCombinedFullScalePhysicsSession(evidence)
assert.equal(waitingCommandSession.submitTacticalCommand({...command,riderId:riders[1].riderId}).reason,'rider_not_active_at_boundary')
assert.deepEqual(session.submitTacticalCommand(command),{accepted:true,reason:null,revision:0})
session.advanceTicks(1)
let state=session.getCurrentState()
assert.deepEqual(state.latestTick?.individualStartEvents.map((event:any)=>[event.riderId,event.raceSecond]),[[riders[0].riderId,0]])
assert.ok(state.latestTick.groups.every((row:any)=>row.riderIds.length===1))
assert.equal(state.latestTick.contacts.length,0)
assert.equal(state.latestTick.separations.length,0)
assert.equal(state.terminalEnergy[riders[1].riderId],riders[1].condition.startingEnergy)
assert.equal(state.terminalEnergy[riders[2].riderId],riders[2].condition.startingEnergy)
session.advanceTicks(1);state=session.getCurrentState()
assert.deepEqual(state.latestTick?.individualStartEvents.map((event:any)=>[event.riderId,event.raceSecond]),[[riders[1].riderId,30]])
assert.equal(state.terminalEnergy[riders[2].riderId],riders[2].condition.startingEnergy)
session.advanceTicks(1);state=session.getCurrentState()
assert.deepEqual(state.latestTick?.individualStartEvents.map((event:any)=>[event.riderId,event.raceSecond]),[[riders[2].riderId,60]])
assert.deepEqual(state.individualTimeTrial?.startedRiderIds,riders.map(row=>row.riderId).sort())
const effortRecord=session.getTacticalCommandHistory()[0]
assert.equal(effortRecord.riderId,riders[0].riderId)
assert.equal(effortRecord.outcome.status,'applied')
assert.ok(effortRecord.outcome.effects.some(effect=>effect.kind==='energy'&&Number(effect.after)<Number(effect.before)))
while(!session.isComplete())session.advanceTicks(8)
const receipt=session.finalize()
assert.equal(receipt.receiptVersion,'043BK6_ITT_physical_receipt_v1')
assert.equal(receipt.ticks.flatMap((tick:any)=>tick.contacts).length,0)
assert.equal(receipt.ticks.flatMap((tick:any)=>tick.separations).length,0)
assert.ok(receipt.ticks.flatMap((tick:any)=>tick.groups).every((row:any)=>row.riderIds.length===1))
assert.deepEqual(receipt.classification.map((row:any)=>row.riderId),riders.map(row=>row.riderId))
assert.ok(receipt.classification.every((row:any)=>row.status==='finished'&&row.elapsedSeconds===row.finishRaceSecond-row.startRaceSecond))
assert.deepEqual(receipt.classification.map((row:any)=>row.rank),[1,2,3])
for(const rider of riders){
 const firstRow=receipt.ticks.flatMap((tick:any)=>tick.groups).find((row:any)=>row.riderIds.includes(rider.riderId))
 const scheduled=evidence.individualTimeTrial!.entries.find(row=>row.riderId===rider.riderId)!
 assert.equal(firstRow.fromSecond,scheduled.startRaceSecond)
 assert.equal(firstRow.fromKm,0)
 assert.ok(receipt.ticks.flatMap((tick:any)=>tick.groups).filter((row:any)=>row.riderIds.includes(rider.riderId))
  .every((row:any)=>row.riderIds.length===1))
}
const deterministicReceipt=runCombinedFullScalePhysicalStage(evidence,[command])
assert.deepEqual(receipt,deterministicReceipt)
assert.equal(receipt.ticks[0].tacticalCommandIds.length,1)
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true)
const checkpointSession=createCombinedFullScalePhysicsSession(evidence)
assert.deepEqual(checkpointSession.submitTacticalCommand(command),{accepted:true,reason:null,revision:0})
checkpointSession.advanceTicks(2)
const midITTCheckpoint=checkpointSession.createCheckpoint()
assert.equal(midITTCheckpoint.checkpointVersion,'043ITT03_bk6_itt_tactical_checkpoint_v1')
assert.deepEqual(midITTCheckpoint.runtime.individualTimeTrial.startedRiderIds,[riders[0].riderId,riders[1].riderId].sort())
const restoredITT=restoreCombinedFullScalePhysicsSession(evidence,midITTCheckpoint)
while(!restoredITT.isComplete())restoredITT.advanceTicks(4)
assert.deepEqual(restoredITT.finalize(),deterministicReceipt)
const plainCheckpointSession=createCombinedFullScalePhysicsSession(evidence)
plainCheckpointSession.advanceTicks(1)
const plainCheckpoint=plainCheckpointSession.createCheckpoint()
assert.equal(plainCheckpoint.checkpointVersion,'043ITT03_bk6_itt_checkpoint_v1')
assert.throws(()=>restoreCombinedFullScalePhysicsSession(evidence,{...plainCheckpoint,nextTickSecond:plainCheckpoint.nextTickSecond+30}),/integrity digest/)
const finishedCheckpointSession=createCombinedFullScalePhysicsSession(evidence)
finishedCheckpointSession.advanceTicks(8)
assert.ok(finishedCheckpointSession.createCheckpoint().runtime.groups.some((group:any)=>group.finished))
const finishedCheckpoint=finishedCheckpointSession.createCheckpoint(),finishedRestored=restoreCombinedFullScalePhysicsSession(evidence,finishedCheckpoint)
while(!finishedRestored.isComplete())finishedRestored.advanceTicks(5)
while(!finishedCheckpointSession.isComplete())finishedCheckpointSession.advanceTicks(5)
assert.deepEqual(finishedRestored.finalize(),finishedCheckpointSession.finalize())
const forgedCheckpointBody=structuredClone(plainCheckpoint) as any
forgedCheckpointBody.runtime.individualTimeTrial.startedRiderIds.push(riders[2].riderId)
const {checkpointSha256:_oldCheckpointDigest,...forgedCheckpointUnsigned}=forgedCheckpointBody
const forgedCheckpoint={...forgedCheckpointUnsigned,checkpointSha256:deterministicHashValue(forgedCheckpointUnsigned)}
assert.throws(()=>restoreCombinedFullScalePhysicsSession(evidence,forgedCheckpoint),/independently reconstructed|start|starter|topology/i)
const pendingBeforeRestore=createCombinedFullScalePhysicsSession(evidence)
pendingBeforeRestore.advanceTicks(1)
const nextBoundaryCommand={...command,commandId:'itt-effort-after-checkpoint',sequence:2,submittedTick:1,applicationTick:1,expectedRevision:1,
 requested:{...command.requested,expectedRevision:1,requestedTick:1}}
assert.deepEqual(pendingBeforeRestore.submitTacticalCommand(nextBoundaryCommand),{accepted:true,reason:null,revision:1})
const pendingITTCheckpoint=pendingBeforeRestore.createCheckpoint()
const pendingRestored=restoreCombinedFullScalePhysicsSession(evidence,pendingITTCheckpoint)
while(!pendingRestored.isComplete())pendingRestored.advanceTicks(3)
while(!pendingBeforeRestore.isComplete())pendingBeforeRestore.advanceTicks(3)
assert.deepEqual(pendingRestored.finalize(),pendingBeforeRestore.finalize())
const rehash=(value:any)=>{
 const {hash:_hash,evidence:_evidence,...receiptBody}=value
 const digest={receiptVersion:receiptBody.receiptVersion,evidenceSha256:receiptBody.evidenceSha256,physicalMode:receiptBody.physicalMode,
  ticks:receiptBody.ticks,classification:receiptBody.classification,classificationSha256:receiptBody.classificationSha256,
  terminalEnergy:receiptBody.terminalEnergy,echelonTicks:receiptBody.echelonTicks,
  ...(receiptBody.tacticalCommands?{tacticalCommands:receiptBody.tacticalCommands}:{}),riderLifecycle:receiptBody.riderLifecycle,
  withdrawalEvents:receiptBody.withdrawalEvents,terminalLifecycleEvents:receiptBody.terminalLifecycleEvents,
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 return {...receiptBody,evidence:_evidence,hash:deterministicHashValue(digest)}
}
const badStart=structuredClone(receipt) as any
badStart.ticks[1].individualStartEvents[0].raceSecond=29
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(badStart)),/scheduled start|receipt|start event/i)
const badMovement=structuredClone(receipt) as any
badMovement.ticks[1].groups[0].toKm+=.01
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(badMovement)),/movement\/workload row|receipt|replay/i)
const badEnergy=structuredClone(receipt) as any
badEnergy.ticks[1].groups[0].riders[0].energy+=1
assert.throws(()=>auditCombinedFullScaleReceipt(evidence,rehash(badEnergy)),/movement\/workload row|receipt|replay/i)

const withdrawalSession=createCombinedFullScalePhysicsSession(evidence)
withdrawalSession.advanceTicks(1)
const withdrawal=withdrawalSession.submitRiderWithdrawal({eventId:'itt-withdraw-a',riderId:riders[0].riderId,reason:'voluntary'})
assert.equal(withdrawal.accepted,true)
withdrawalSession.advanceTicks(1)
const withdrawnCheckpoint=withdrawalSession.createCheckpoint(),withdrawnRestored=restoreCombinedFullScalePhysicsSession(evidence,withdrawnCheckpoint)
let withdrawalState=withdrawalSession.getCurrentState()
while(!withdrawalSession.isComplete()){withdrawalSession.advanceTicks(8);withdrawnRestored.advanceTicks(8);withdrawalState=withdrawalSession.getCurrentState()}
const withdrawalReceipt=withdrawalSession.finalize(),restoredWithdrawalReceipt=withdrawnRestored.finalize(),withdrawnRow=withdrawalReceipt.classification.find((row:any)=>row.riderId===riders[0].riderId)
assert.deepEqual(restoredWithdrawalReceipt,withdrawalReceipt)
assert.equal(withdrawnRow.status,'withdrawn')
assert.ok(withdrawalReceipt.ticks.slice(1).every((tick:any)=>tick.groups.every((row:any)=>!row.riderIds.includes(riders[0].riderId))))
assert.equal(withdrawalReceipt.terminalEnergy[riders[0].riderId],withdrawalReceipt.withdrawalEvents?.[0]?.energy)
assert.deepEqual(withdrawalReceipt.classification.filter((r:any)=>r.status==='finished').map((r:any)=>r.riderId).sort(),
 riders.slice(1).map(r=>r.riderId).sort())
assert.equal(auditCombinedFullScaleReceipt(evidence,withdrawalReceipt),true)
console.log('PASS ITT-03 independent ITT audit, adversarial receipts, checkpoint restoration, tactical continuity and withdrawal recovery')
