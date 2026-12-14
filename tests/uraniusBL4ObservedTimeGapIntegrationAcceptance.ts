import assert from 'node:assert/strict'
import { buildPlayableEvidence, PLAYABLE_MANAGERS, PLAYABLE_TEAMS, playableRoster } from '../scripts/uraniusPlayableRuntime'
import { auditCombinedFullScaleReceipt } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { createAuthoritativeOfflineRaceSession } from '../src/race-engine/integration/authoritativeOfflineRaceSession'
import { OfflineMultiplayerRaceHub } from '../src/race-engine/integration/offlineMultiplayerRaceHub'

const uuid=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
const owners=Object.fromEntries(PLAYABLE_TEAMS.map((team,index)=>[team,PLAYABLE_MANAGERS[index]]))
const selections=Object.fromEntries(PLAYABLE_TEAMS.map(team=>[team,playableRoster().filter(row=>row.teamId===team).map(row=>row.riderId)]))
const evidence=buildPlayableEvidence({raceId:uuid(9880),stageId:uuid(9881),runId:uuid(9882),ownerByTeam:owners,selections,
 scheduleDate:'2026-12-14',scenario:'quick',distanceKm:4})
let now=2_000
let owner=createAuthoritativeOfflineRaceSession({evidence,runId:uuid(9882),scheduledStartMs:1_000,
 leaseDurationMs:120_000,workerIds:[uuid(9883)],now:()=>now})
let lease=owner.claim(uuid(9883),0)
const hubConfig={distanceKm:4,roster:evidence.stage.riders.map(r=>({riderId:r.riderId,teamId:r.teamId,displayName:r.riderName})),
 ownerByTeam:owners,eventCapacity:10000}
let hub=new OfflineMultiplayerRaceHub(owner,hubConfig)
const gapSamples:{raceSecond:number;distanceKm:number;gapSeconds:number;leaderRiders:readonly string[]}[]=[]
let ticks=0,recoveredGap=false
while(owner.readSnapshot().status!=='completed'&&ticks<300){
 const snapshot=hub.executeTick(lease,owner.readSnapshot().stateVersion)
 for(let index=1;index<snapshot.groups.length;index++){
  const following=snapshot.groups[index]
  if(following.gapSeconds!==null&&following.gapDistanceKm!==null&&following.gapDistanceKm>0&&following.gapSeconds>0)
   gapSamples.push({raceSecond:snapshot.raceSecond,distanceKm:following.distanceKm,gapSeconds:following.gapSeconds,
   leaderRiders:snapshot.groups[index-1].riders.map(r=>r.riderId)})
 }
 if(!recoveredGap&&gapSamples.length){
  const expectedGroups=snapshot.groups.map(group=>({groupId:group.groupId,gapSeconds:group.gapSeconds}))
  const checkpoint=owner.checkpoint(lease,owner.readSnapshot().stateVersion)
  const interruption=owner.interrupt(lease,owner.readSnapshot().stateVersion)
  const workerId=uuid(9884)
  owner=createAuthoritativeOfflineRaceSession({evidence,runId:uuid(9882),scheduledStartMs:1_000,leaseDurationMs:120_000,workerIds:[workerId],now:()=>now,
   restoreCheckpoint:{checkpoint,stateVersion:interruption.stateVersion,fencingToken:1}})
  lease=owner.claim(workerId,owner.readSnapshot().stateVersion)
  hub=new OfflineMultiplayerRaceHub(owner,hubConfig)
  assert.deepEqual(hub.readSnapshot().groups.map(group=>({groupId:group.groupId,gapSeconds:group.gapSeconds})),expectedGroups,
   'checkpoint restoration reconstructs observed gaps from its validated BK6 movement history')
  recoveredGap=true
 }
 ticks++;now++
}
assert.equal(owner.readSnapshot().status,'completed','short full race completed')
assert.equal(recoveredGap,true,'a live observed gap survived checkpoint interruption and restoration')
const receipt=owner.readVerifiedReceipt()!
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true,'live metric source uses independently audited physical receipt paths')
assert.ok(gapSamples.length>0,'the physical fixture records a split-time observation while groups are separated')
const independentlyMeasured=(sample:typeof gapSamples[number])=>{
 const leaders=new Set(sample.leaderRiders),crossings:number[]=[]
 for(const tick of receipt.ticks){
  for(const group of tick.groups)if(group.riderIds.some((id:string)=>leaders.has(id)))for(const slice of group.slices){
   const from=slice.weather.fromSecond,to=slice.weather.toSecond
   if(to>sample.raceSecond||slice.fromKm>sample.distanceKm||slice.toKm<sample.distanceKm||slice.toKm<=slice.fromKm)continue
   crossings.push(from+(sample.distanceKm-slice.fromKm)/(slice.toKm-slice.fromKm)*(to-from))
  }
 }
 assert.ok(crossings.length>0,'an observed gap has a matching leader trajectory crossing')
 return sample.raceSecond-Math.min(...crossings)
}
for(const sample of gapSamples)assert.ok(Math.abs(sample.gapSeconds-independentlyMeasured(sample))<1e-8,
 'projected time gap matches an independent interpolation over audited receipt slices')
console.log(`PASS BL4 trajectory time-gap integration: ${ticks} ticks; ${gapSamples.length} observed group samples; audited receipt interpolation matched`)
