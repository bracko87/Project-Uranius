import assert from 'node:assert/strict'
import { COMBINED_CROSSWIND_ECHELON_POLICY, COMBINED_FULL_SCALE_POLICY,
  type CombinedFullScaleEvidence, auditCombinedFullScaleReceipt } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { BK6_DEFAULT_EFFORT_MODEL } from '../src/race-engine/simulation/bk6TacticalCommandContract'
import { DEFAULT_CROSSWIND_REVIEW_POLICY } from '../scripts/uranius-crosswind-separation-review'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { createAuthoritativeOfflineRaceSession } from '../src/race-engine/integration/authoritativeOfflineRaceSession'
import { applyBL4Event, createBL4Replica, OfflineMultiplayerRaceHub } from '../src/race-engine/integration/offlineMultiplayerRaceHub'

const uid=(n:number)=>`41000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const ids={r1:uid(1),r2:uid(2),t1:uid(3),t2:uid(4),race:uid(5),stage:uid(6),run:uid(7),owner1:uid(8),owner2:uid(9),worker:uid(10)}
const riders=[ids.r1,ids.r2].map((riderId,index)=>({riderId,teamId:index===0?ids.t1:ids.t2,riderName:`Synthetic rider ${index+1}`,
 teamName:`Synthetic team ${index+1}`,role:'captain',condition:{startingEnergy:75,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit'},
 attributes:{flat:70,sprint:65,climbing:70,stamina:70,resistance:70,recovery:70,acceleration:70,teamwork:70,timeTrial:70,raceIq:70}}))
const stage:any={raceId:ids.race,stageId:ids.stage,stageName:'BL4B two-manager local sync acceptance',stageFormat:'road_race',distanceKm:1,
 seed:'bl4b-shared-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:[{teamId:ids.t1,teamName:'Synthetic team 1',captainRiderId:ids.r1,riderIds:[ids.r1]},
  {teamId:ids.t2,teamName:'Synthetic team 2',captainRiderId:ids.r2,riderIds:[ids.r2]}],riders,orders:[],
 profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:1,elevationMetres:100}]}
const evidence:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',topologyPolicy:COMBINED_FULL_SCALE_POLICY,
 stage,openingWeather:{authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,minimumTemperatureC:18,
 maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:1,courseBearingDegrees:0}]},
 weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:1,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:70})),
 supply:{[ids.r1]:1,[ids.r2]:1},policy:COMBINED_CROSSWIND_ECHELON_POLICY,
 crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},echelon:{roadWidthSegments:[{fromKm:0,toKm:1,widthMeters:6}],policy:DEFAULT_ECHELON_REVIEW_POLICY},
 tacticalAuthority:{version:'043BL3C_synthetic_owner_map_v1',ownerByTeam:{[ids.t1]:ids.owner1,[ids.t2]:ids.owner2}},tacticalModel:BK6_DEFAULT_EFFORT_MODEL}
let now=2_000
const execution=createAuthoritativeOfflineRaceSession({evidence,runId:ids.run,scheduledStartMs:1_000,leaseDurationMs:60_000,
 workerIds:[ids.worker],now:()=>now})
const lease=execution.claim(ids.worker,0)
const hub=new OfflineMultiplayerRaceHub(execution,{distanceKm:1,roster:riders.map(r=>({riderId:r.riderId,teamId:r.teamId,displayName:r.riderName})),
 ownerByTeam:{[ids.t1]:ids.owner1,[ids.t2]:ids.owner2},eventCapacity:64})
assert.throws(()=>hub.connect(uid(99)),/not authorized/i)
const a=hub.connect(ids.owner1),b=hub.connect(ids.owner2)
assert.deepEqual(a.snapshot,b.snapshot,'both managers receive the same authoritative race snapshot')
const first={commandId:'effort-a',riderId:ids.r1,kind:'effort' as const,payload:{level:'increased'}}
const second={commandId:'effort-b',riderId:ids.r2,kind:'effort' as const,payload:{level:'increased'}}
assert.equal(hub.submitCommand(a.client.clientId,first).status,'queued')
assert.equal(hub.submitCommand(b.client.clientId,second).status,'queued')
assert.deepEqual(hub.submitCommand(a.client.clientId,first),hub.readAcknowledgement(first.commandId),'duplicate command is idempotent')
assert.equal(hub.submitCommand(b.client.clientId,{...second,riderId:ids.r1,commandId:'foreign'}).status,'rejected',
 'manager cannot command another team rider')
assert.equal(hub.submitCommand(a.client.clientId,{...first,riderId:ids.r2}).reason,'idempotency_key_conflict')
assert.throws(()=>hub.submitCommand(a.client.clientId,{...first,applicationTick:-1} as any),/malformed fields/i)
let expectedVersion=execution.readSnapshot().stateVersion
let live=hub.executeTick(lease,expectedVersion)
assert.equal(hub.readAcknowledgement(first.commandId)?.status,'applied')
assert.equal(hub.readAcknowledgement(second.commandId)?.status,'applied')
assert.equal(hub.readAcknowledgement('foreign')?.reason,'rider_not_owned_or_unknown')
assert.equal(live.completedTicks,1)
assert.ok(live.groups.every(group=>group.riders.every(rider=>rider.energy!==null&&rider.fatigue===null)),
 'unknown fatigue is absent rather than fabricated')
const queued=hub.submitCommand(a.client.clientId,{commandId:'aa-conflict',riderId:ids.r1,kind:'effort',payload:{level:'increased'}})
const queuedDuplicateActor=hub.submitCommand(a.client.clientId,{commandId:'zz-conflict',riderId:ids.r1,kind:'effort',payload:{level:'increased'}})
assert.equal(queued.status,'queued');assert.equal(queuedDuplicateActor.status,'queued')
expectedVersion=execution.readSnapshot().stateVersion
live=hub.executeTick(lease,expectedVersion)
assert.equal(hub.readAcknowledgement('aa-conflict')?.status,'applied')
assert.equal(hub.readAcknowledgement('zz-conflict')?.status,'rejected',
 'same-rider same-tick conflict is resolved in stable command-id order by the BK6 session')
const retained=hub.readEventsAfter(0)
assert.ok(retained.length>0&&retained.every((event,index)=>event.sequence===index+1),'event sequence is contiguous and monotonic')
assert.ok(retained.filter(event=>event.kind==='race_state').every(event=>{
 const delta=event.payload as any;return Array.isArray(delta.upsertGroups)&&!Object.hasOwn(delta,'snapshot')
}), 'tick events are compact deltas, not full snapshots')
const replicaA=createBL4Replica(a.snapshot,a.eventCursor),replicaB=createBL4Replica(b.snapshot,b.eventCursor)
const pollA=hub.poll(a.client.clientId,a.eventCursor,100),pollB=hub.poll(b.client.clientId,b.eventCursor,100)
assert.equal(pollA.requiresSnapshot,false)
let currentA=replicaA,currentB=replicaB
for(const event of pollA.events)currentA=applyBL4Event(currentA,event)
for(const event of pollB.events)currentB=applyBL4Event(currentB,event)
assert.deepEqual(currentA.snapshot,hub.readSnapshot())
assert.deepEqual(currentA.snapshot,currentB.snapshot,'both replicas converge on the same authoritative state')
assert.equal(currentA.commandAcks[first.commandId]?.status,'applied')
assert.equal(applyBL4Event(currentA,pollA.events.at(-1)!),currentA,'duplicate event replay is idempotent')
const reversed=createBL4Replica(a.snapshot,a.eventCursor)
if(pollA.events.length>1){const outOfOrder=applyBL4Event(reversed,pollA.events[1]!);assert.equal(outOfOrder.needsSnapshot,true)}
hub.disconnect(b.client.clientId)
assert.throws(()=>hub.poll(b.client.clientId,b.eventCursor),/disconnected/i)
const resumed=hub.reconnect(b.client.clientId,b.eventCursor)
assert.equal(resumed.requiresSnapshot,false)
assert.ok(resumed.events.length>0,'reconnect recovers missed ordered events')
while(execution.readSnapshot().status!=='completed'&&now<3_000){
 const before=execution.readSnapshot();live=hub.executeTick(lease,before.stateVersion);now+=1
}
assert.equal(execution.readSnapshot().status,'completed')
const receipt=execution.readVerifiedReceipt()!
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true)
assert.equal(receipt.tacticalCommands?.records.length,3,'only physically accepted commands are in the audited receipt')
assert.deepEqual(receipt.tacticalCommands?.records.map(record=>record.sequence),[1,2,3],
 'simultaneous commands receive deterministic server sequence order')
console.log(`PASS BL4B two managers converged; commands=${receipt.tacticalCommands?.records.length}; `+
 `events=${retained.length}+${hub.readEventsAfter(retained.length).length}; reconnect, dedupe, reorder, auth, audit and replay verified`)
