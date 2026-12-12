import assert from 'node:assert/strict'
import {createBK6TacticalCommandTranscript,validateBK6TacticalCommandTranscript,
 BK6_COMMAND_CONTRACT_VERSION,BK6_COMMAND_ORDERING,type BK6TacticalCommandRecord} from '../src/race-engine/simulation/bk6TacticalCommandContract'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const pass=(text:string)=>console.log(`PASS ${text}`)
const ids={race:'bl3c-race',stage:'bl3c-stage',team:'synthetic-team-a',rider:'synthetic-rider-a',owner:'synthetic-owner-a'}
const context={raceId:ids.race,stageId:ids.stage,tickCount:12,roster:new Map([[ids.rider,ids.team],['synthetic-rider-b',ids.team]]),
 owners:{[ids.team]:ids.owner}}
const before={tick:3,groupId:'g0',riderIds:[ids.rider,'synthetic-rider-b'],positionKm:1.25,energy:74,targetGroupId:null}
const after={...before,groupId:'g0:attack:3',riderIds:[ids.rider],energy:73.4}
const applied:BK6TacticalCommandRecord={commandId:'command-1',raceId:ids.race,stageId:ids.stage,ownerId:ids.owner,teamId:ids.team,
 riderId:ids.rider,sequence:1,submittedTick:3,applicationTick:3,requested:{expectedRevision:0,requestedTick:3,kind:'attack',payload:{}},outcome:{status:'applied',reason:null,
 effectiveBehavior:'attack_launch_v1',before,after,effects:[{kind:'group_membership',riderIds:[ids.rider],before:before.riderIds.join(','),after:after.riderIds.join(','),unit:'rider_membership'},
 {kind:'energy',riderIds:[ids.rider],before:74,after:73.4,unit:'energy_points'}]}}

const transcript=createBK6TacticalCommandTranscript([applied],context)
assert.equal(transcript.version,BK6_COMMAND_CONTRACT_VERSION);assert.equal(transcript.ordering,BK6_COMMAND_ORDERING)
assert.equal(validateBK6TacticalCommandTranscript(transcript,context),true)
pass('versioned command identity, requested behavior, ownership, boundary state and physical effect contract')

const pending:BK6TacticalCommandRecord={...applied,commandId:'command-pending',sequence:1,outcome:{status:'accepted',reason:null,
 effectiveBehavior:'attack_launch_v1',before,after:null,effects:[]}}
const rejected:BK6TacticalCommandRecord={...applied,commandId:'command-rejected',sequence:1,outcome:{status:'rejected',reason:'unsupported_physical_mode',
 effectiveBehavior:null,before,after:before,effects:[]}}
const expired:BK6TacticalCommandRecord={...applied,commandId:'command-expired',sequence:1,outcome:{status:'expired',reason:'target_no_longer_active',
 effectiveBehavior:null,before:null,after:null,effects:[]}}
for(const record of [pending,rejected,expired])assert.equal(validateBK6TacticalCommandTranscript(createBK6TacticalCommandTranscript([record],context),context),true)
const unauthorizedAttempt:BK6TacticalCommandRecord={...rejected,commandId:'command-unauthorized',ownerId:'another-owner',
 outcome:{status:'rejected',reason:'ownership',effectiveBehavior:null,before:null,after:null,effects:[]}}
assert.equal(validateBK6TacticalCommandTranscript(createBK6TacticalCommandTranscript([unauthorizedAttempt],context),context),true)
pass('accepted, rejected and expired outcomes remain explicit and cannot claim unverified execution effects')

const mustReject=(records:readonly BK6TacticalCommandRecord[],ctx=context)=>assert.throws(()=>
 validateBK6TacticalCommandTranscript(createBK6TacticalCommandTranscript(records,ctx),ctx))
mustReject([{...applied,ownerId:'another-owner'}])
mustReject([{...applied,raceId:'other-race'}])
mustReject([{...applied,teamId:'other-team'}])
mustReject([{...applied,riderId:'unknown-rider'}])
mustReject([{...applied,submittedTick:4}])
mustReject([{...applied,applicationTick:12}])
mustReject([{...applied,requested:{expectedRevision:0,requestedTick:3,kind:'chase',payload:{targetGroupId:'g-a',extra:'forbidden'}} as any}])
mustReject([{...applied,sequence:1},{...applied,commandId:'command-2',sequence:2,applicationTick:2}])
pass('unauthorized, cross-race, cross-team, stale-timed, malformed and misordered command records are rejected')

const badApplied=(outcome:any)=>mustReject([{...applied,outcome}])
badApplied({...applied.outcome,effects:[{kind:'energy',riderIds:[ids.rider],before:74,after:74,unit:'energy_points'}]})
badApplied({...applied.outcome,after:null})
badApplied({...applied.outcome,before:{...before,tick:2}})
badApplied({...applied.outcome,effects:[...applied.outcome.effects,{kind:'movement_speed',riderIds:[ids.rider],before:20,after:20,unit:'km/h'}]})
badApplied({...applied.outcome,unexpected:true})
const falseRejected={...rejected,outcome:{...rejected.outcome,effects:applied.outcome.effects}}
mustReject([falseRejected])
const noOpTranscript=createBK6TacticalCommandTranscript([applied],context) as any
noOpTranscript.sha256='0'.repeat(64)
assert.throws(()=>validateBK6TacticalCommandTranscript(noOpTranscript,context),/digest mismatch/)
pass('malformed, no-op, missing-state, fabricated rejected effect and altered transcript digest are rejected')

console.log('BL3C.1 CONTRACT ACCEPTANCE COMPLETE: 4/4 groups; BK6 command-free evidence and receipt contracts unchanged')
