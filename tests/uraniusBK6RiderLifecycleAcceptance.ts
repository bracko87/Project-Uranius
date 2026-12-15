import assert from 'node:assert/strict'
import {applyBK6RiderLifecycleBoundary,createBK6RiderLifecycle,validateBK6RiderLifecycle} from '../src/race-engine/simulation/bk6RiderLifecycle'

const opening=createBK6RiderLifecycle(['rider-a','rider-b'])
const withdrawn=applyBK6RiderLifecycleBoundary(opening,{tickIndex:1,raceSecond:30,transitions:[
 {eventId:'withdraw-a-1',riderId:'rider-a',toStatus:'withdrawn',reason:'medical'}]})
assert.equal(validateBK6RiderLifecycle(withdrawn),true)
assert.equal(withdrawn.statusByRider['rider-a'],'withdrawn')
assert.equal(withdrawn.statusByRider['rider-b'],'active')
assert.deepEqual(withdrawn.events[0],{sequence:1,eventId:'withdraw-a-1',riderId:'rider-a',tickIndex:1,raceSecond:30,
 fromStatus:'active',toStatus:'withdrawn',reason:'medical'})
assert.throws(()=>applyBK6RiderLifecycleBoundary(withdrawn,{tickIndex:2,raceSecond:60,transitions:[
 {eventId:'withdraw-a-again',riderId:'rider-a',toStatus:'withdrawn',reason:'voluntary'}]}),/terminal-rider re-entry/)
assert.throws(()=>applyBK6RiderLifecycleBoundary(withdrawn,{tickIndex:2,raceSecond:60,transitions:[
 {eventId:'finish-a-later',riderId:'rider-a',toStatus:'finished',reason:null}]}),/terminal-rider re-entry/)
assert.throws(()=>applyBK6RiderLifecycleBoundary(opening,{tickIndex:2,raceSecond:60,transitions:[]}),/immediately following/)
assert.throws(()=>applyBK6RiderLifecycleBoundary(opening,{tickIndex:1,raceSecond:30,transitions:[
 {eventId:'duplicate',riderId:'rider-a',toStatus:'withdrawn',reason:'medical'},
 {eventId:'duplicate-2',riderId:'rider-a',toStatus:'finished',reason:null}]}),/duplicate transition/)
assert.throws(()=>applyBK6RiderLifecycleBoundary(opening,{tickIndex:1,raceSecond:30,transitions:[
 {eventId:'bad-reason',riderId:'rider-a',toStatus:'withdrawn',reason:'other' as any}]}),/invalid identity/)
const finished=applyBK6RiderLifecycleBoundary(opening,{tickIndex:1,raceSecond:30,transitions:[
 {eventId:'finish-b-1',riderId:'rider-b',toStatus:'finished',reason:null}]})
assert.equal(finished.statusByRider['rider-b'],'finished')
const atInitialBoundary=applyBK6RiderLifecycleBoundary(opening,{tickIndex:1,raceSecond:0,transitions:[
 {eventId:'withdraw-at-opening',riderId:'rider-a',toStatus:'withdrawn',reason:'voluntary'}]})
assert.equal(validateBK6RiderLifecycle(atInitialBoundary),true,'the first deterministic boundary may be at race second zero')
const simultaneous=applyBK6RiderLifecycleBoundary(opening,{tickIndex:1,raceSecond:30,transitions:[
 {eventId:'finish-a-sim',riderId:'rider-a',toStatus:'finished',reason:null},
 {eventId:'withdraw-b-sim',riderId:'rider-b',toStatus:'withdrawn',reason:'mechanical'}]})
assert.equal(validateBK6RiderLifecycle(simultaneous),true,'same-boundary events remain ordered by rider identity')
assert.throws(()=>applyBK6RiderLifecycleBoundary(opening,{tickIndex:1,raceSecond:30,transitions:[
 {eventId:'withdraw-b-first',riderId:'rider-b',toStatus:'withdrawn',reason:'mechanical'},
 {eventId:'finish-a-second',riderId:'rider-a',toStatus:'finished',reason:null}]}),/rider identity order/)
const forged=structuredClone(withdrawn) as any;forged.statusByRider['rider-a']='active'
assert.throws(()=>validateBK6RiderLifecycle(forged),/current status does not follow/)
console.log('PASS AB-01 rider lifecycle: versioned zero/nonzero boundary transitions, withdrawal reasons, finish, duplicate/invalid transitions, re-entry and digest validation')
