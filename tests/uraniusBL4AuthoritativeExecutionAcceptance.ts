import assert from 'node:assert/strict'
import { COMBINED_CROSSWIND_ECHELON_POLICY, COMBINED_FULL_SCALE_POLICY,
  auditCombinedFullScaleReceipt, runCombinedFullScalePhysicalStage, type CombinedFullScaleEvidence } from
  '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { DEFAULT_CROSSWIND_REVIEW_POLICY } from '../scripts/uranius-crosswind-separation-review'
import { deterministicHashValue } from '../src/race-engine/simulation/canonicalSerialization'
import { BK6_DEFAULT_EFFORT_MODEL } from '../src/race-engine/simulation/bk6TacticalCommandContract'
import { createAuthoritativeOfflineRaceSession, LocalAuthoritativeRaceRegistry } from
  '../src/race-engine/integration/authoritativeOfflineRaceSession'

const uid=(n:number)=>`40000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const riderId=uid(1),teamId=uid(2),raceId=uid(3),stageId=uid(4),runId=uid(5),ownerId=uid(6)
const workerA=uid(7),workerB=uid(8)
const stage:any={raceId,stageId,stageName:'BL4A local authority acceptance',stageFormat:'road_race',distanceKm:1,
 seed:'bl4a-fixed-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:[{teamId,teamName:'Synthetic Team',captainRiderId:riderId,riderIds:[riderId]}],
 riders:[{riderId,teamId,riderName:'Synthetic Rider',teamName:'Synthetic Team',role:'captain',
  condition:{startingEnergy:75,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit'},attributes:{flat:70,sprint:65,climbing:70,stamina:70,
   resistance:70,recovery:70,acceleration:70,teamwork:70,timeTrial:70,raceIq:70}}],orders:[],
 profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:1,elevationMetres:100}]}
const evidence:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',
 topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,openingWeather:{authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
  averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,
  directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},courseBearingSegments:[{fromKm:0,toKm:1,courseBearingDegrees:0}]},
 weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:1,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],descendingCapabilities:[{riderId,score:70}],supply:{[riderId]:1},
 policy:COMBINED_CROSSWIND_ECHELON_POLICY,crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:1,widthMeters:6}],policy:DEFAULT_ECHELON_REVIEW_POLICY},
 tacticalAuthority:{version:'043BL3C_synthetic_owner_map_v1',ownerByTeam:{[teamId]:ownerId}},tacticalModel:BK6_DEFAULT_EFFORT_MODEL}
const nowValue={value:1_000}
const now=()=>nowValue.value
const registry=new LocalAuthoritativeRaceRegistry()
const config={evidence,runId,scheduledStartMs:2_000,leaseDurationMs:1_000,workerIds:[workerA,workerB],now}
const baseHash=deterministicHashValue(evidence)
const owner=registry.create(config)
assert.equal(owner.inputSha256,deterministicHashValue({evidence,runId,scheduledStartMs:2_000}))
assert.equal(owner.readSnapshot().status,'scheduled')
assert.equal(owner.readSnapshot().authority.distributedDurability,false)
assert.throws(()=>owner.claim(workerA,0),/not yet due/i)
assert.throws(()=>registry.create(config),/duplicate race run identity/i)
assert.equal(registry.get(raceId,stageId,runId),owner)
assert.throws(()=>owner.claim(uid(99),0),/allow-list/i)
nowValue.value=2_000
const leaseA=owner.claim(workerA,0)
assert.equal(owner.readSnapshot().stateVersion,1)
assert.equal(owner.readSnapshot().status,'running')
assert.throws(()=>owner.claim(workerB,1),/another worker owns/i)
assert.throws(()=>owner.advance(leaseA,0,1),/stale state version/i)
let state=owner.advance(leaseA,1,2)
assert.equal(state.tickSnapshots.length,2)
assert.equal(state.snapshot.simulationTick,2)
const cp=owner.checkpoint(leaseA,state.snapshot.stateVersion)
assert.equal(cp.completedTicks,2)
const savedVersion=owner.readSnapshot().stateVersion
state=owner.advance(leaseA,owner.readSnapshot().stateVersion,1)
assert.equal(state.snapshot.simulationTick,3)
const staleLease=leaseA
nowValue.value=leaseA.expiresAtMs+1
const leaseB=owner.claim(workerB,state.snapshot.stateVersion)
assert.ok(leaseB.fencingToken>staleLease.fencingToken)
assert.equal(owner.readSnapshot().simulationTick,3,'replacing a lease must not roll back an already observed live tick')
assert.equal(owner.readCheckpoint()?.completedTicks,2)
const restored=createAuthoritativeOfflineRaceSession({...config,restoreCheckpoint:{
 checkpoint:cp,stateVersion:savedVersion,fencingToken:staleLease.fencingToken}})
const recoveryLease=restored.claim(workerB,savedVersion)
assert.equal(restored.readSnapshot().simulationTick,2,'fresh owner resumes last committed checkpoint')
assert.ok(recoveryLease.fencingToken>staleLease.fencingToken)
assert.throws(()=>restored.advance(staleLease,restored.readSnapshot().stateVersion,1),/stale, expired|lease/i)
for(let i=0;i<100&&restored.readSnapshot().status!=='completed';i++)
 restored.advance(recoveryLease,restored.readSnapshot().stateVersion,1)
assert.throws(()=>owner.advance(staleLease,owner.readSnapshot().stateVersion,1),/stale, expired|lease/i)
let safety=0
while(owner.readSnapshot().status!=='completed'&&safety++<100){
 const snapshot=owner.readSnapshot()
 state=owner.advance(leaseB,snapshot.stateVersion,1)
}
assert.ok(safety<100,'race reaches completion within the bounded fixture')
const completed=owner.readSnapshot()
assert.equal(completed.status,'completed')
assert.equal(completed.receiptHash,owner.readVerifiedReceipt()?.hash)
const receipt=owner.readVerifiedReceipt()!
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true)
assert.deepEqual(restored.readVerifiedReceipt(),receipt,'fresh restart and live lease replacement must converge')
assert.equal(deterministicHashValue(evidence),baseHash)
assert.deepEqual(receipt,runCombinedFullScalePhysicalStage(evidence),
 'recovery from the explicit checkpoint produces the canonical uninterrupted receipt')
assert.throws(()=>owner.claim(workerB,completed.stateVersion),/completed race/i)
assert.throws(()=>owner.checkpoint(leaseB,completed.stateVersion),/stale, expired|lease/i)

const isolated=createAuthoritativeOfflineRaceSession({...config,runId:uid(9)})
nowValue.value=2_000
const isolatedLease=isolated.claim(workerA,0)
assert.throws(()=>isolated.submitCommand(isolatedLease,isolated.readSnapshot().stateVersion,{
 commandId:'foreign-run',raceId:uid(80),stageId,ownerId,teamId,riderId,sequence:1,submittedTick:0,applicationTick:0,expectedRevision:0,
 requested:{expectedRevision:0,requestedTick:0,kind:'effort',payload:{level:'increased'}},
}),/command race identity/i)

console.log(`PASS BL4A local authoritative execution: ${receipt.classification.length} classified; ticks=${receipt.ticks.length}; checkpoint=${cp.completedTicks}; `+
 `stale worker fenced at epoch ${staleLease.fencingToken}->${leaseB.fencingToken}; audit+mandatory replay passed`)
