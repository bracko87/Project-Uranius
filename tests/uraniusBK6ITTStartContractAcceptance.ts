import assert from 'node:assert/strict'
import {buildBK6ITTClassification,bk6ITTStartsAtBoundary,createBK6ITTStartSchedule,validateBK6ITTStartSchedule} from
 '../src/race-engine/simulation/bk6IndividualTimeTrialContract'

const schedule=createBK6ITTStartSchedule({riderIds:['itt-a','itt-b','itt-c'],startIntervalSeconds:60,tickSeconds:30})
assert.equal(validateBK6ITTStartSchedule(schedule),true)
assert.deepEqual(schedule.entries.map(row=>row.startRaceSecond),[0,60,120])
assert.deepEqual(bk6ITTStartsAtBoundary(schedule,0).map(row=>row.riderId),['itt-a'])
assert.deepEqual(bk6ITTStartsAtBoundary(schedule,30),[])
assert.deepEqual(bk6ITTStartsAtBoundary(schedule,60).map(row=>row.riderId),['itt-b'])
const classification=buildBK6ITTClassification(schedule,[{riderId:'itt-a',finishRaceSecond:310},{riderId:'itt-b',finishRaceSecond:330}])
assert.deepEqual(classification.map(row=>({riderId:row.riderId,elapsed:row.elapsedSeconds,status:row.status,rank:row.rank})),[
 {riderId:'itt-a',elapsed:310,status:'finished',rank:2},{riderId:'itt-b',elapsed:270,status:'finished',rank:1},
 {riderId:'itt-c',elapsed:null,status:'dnf',rank:null}])
assert.throws(()=>createBK6ITTStartSchedule({riderIds:['a','a'],startIntervalSeconds:60}),/unique/)
assert.throws(()=>createBK6ITTStartSchedule({riderIds:['a','b'],startIntervalSeconds:45}),/tick-aligned/)
assert.throws(()=>bk6ITTStartsAtBoundary(schedule,61),/tick boundary/)
assert.throws(()=>buildBK6ITTClassification(schedule,[{riderId:'itt-b',finishRaceSecond:59}]),/precedes/)
assert.throws(()=>buildBK6ITTClassification(schedule,[{riderId:'itt-a',finishRaceSecond:310},{riderId:'itt-a',finishRaceSecond:311}]),/duplicated/)
const reordered:any=structuredClone(schedule);[reordered.entries[0],reordered.entries[1]]=[reordered.entries[1],reordered.entries[0]]
assert.throws(()=>validateBK6ITTStartSchedule(reordered),/reordered/)
const forged:any=structuredClone(schedule);forged.entries[1].startRaceSecond=30
assert.throws(()=>validateBK6ITTStartSchedule(forged),/reordered/)
console.log('PASS initial BK6 ITT contract: versioned tick-aligned starts, deterministic release and elapsed-time classification projection')
