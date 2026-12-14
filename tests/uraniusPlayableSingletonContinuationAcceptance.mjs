import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const runtime=await import(new URL('../.uranius-local/runtime.mjs',import.meta.url))
const teamId='00000000-0000-4000-8000-000000009101',managerId='00000000-0000-4000-8000-000000009001'
const rider=runtime.playableRoster([teamId])[0],raceId=randomUUID(),stageId=randomUUID(),runId=randomUUID()
const evidence=runtime.buildPlayableEvidence({raceId,stageId,runId,ownerByTeam:{[teamId]:managerId},selections:{[teamId]:[rider.riderId]},
  scheduleDate:'2026-12-14',scenario:'quick',distanceKm:4,teamIds:[teamId]})
const session=runtime.openPlayableRuntime({evidence,runId,scheduledStartMs:Date.now(),workerId:randomUUID()})
let ticks=0,result
while(ticks<100){
  const state=session.owner.readSnapshot()
  result=session.hub.executeTick(session.lease,state.stateVersion)
  ticks++
  if(result.status==='completed')break
}
assert.equal(result?.status,'completed','one eligible rider continues and completes through the actual BK6 session')
const receipt=session.owner.readVerifiedReceipt()
assert.ok(receipt,'singleton completion retains an audited receipt and mandatory deterministic replay')
assert.equal(receipt.classification.length,1);assert.equal(receipt.classification[0].riderId,rider.riderId)
console.log(`PASS actual one-rider BK6 continuation: ${ticks} ticks, independently audited receipt and replay`)
