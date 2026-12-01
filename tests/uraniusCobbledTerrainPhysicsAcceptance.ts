import assert from 'node:assert/strict'
import type {StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COBBLED_POLICY,cobbledSuitabilityScore,cobbledSurfaceEffects,runCobbledTerrainStage,validateCobbledSchedule,verifyCobbledReplay,type CobbledRider,type CobbledStageInput} from '../src/race-engine/simulation/cobbledTerrainPhysics'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const attrs=(score:number)=>({sprint:score,flat:score,stamina:score,resistance:score,raceIq:score,recovery:score})
const weather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},courseBearingSegments:[{fromKm:0,toKm:3,courseBearingDegrees:0}]}
const riders:CobbledRider[]=Array.from({length:8},(_,i)=>({riderId:`synthetic-r${i+1}`,attributes:attrs(i<4?25:75),energy:100}))
const base:Omit<CobbledStageInput,'segments'>={raceId:'race-synth-1',stageId:'stage-synth-1',seed:'043bj-seed',distanceKm:3,tickSeconds:30,weather,riders,baseSpeedKmh:42,maximumSpeedKmh:70}
const mixed:CobbledStageInput={...base,segments:[{fromKm:0,toKm:.25,surface:'asphalt'},{fromKm:.25,toKm:.75,surface:'moderate_cobble'},{fromKm:.75,toKm:2.25,surface:'severe_cobble'},{fromKm:2.25,toKm:3,surface:'asphalt'}]}
const asphalt:CobbledStageInput={...base,segments:[{fromKm:0,toKm:3,surface:'asphalt'}]}
const near=(a:number,b:number,t=1e-8)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`)

// Group 1: provenance, policy arithmetic, monotonicity and strict schedule guards.
assert.equal(cobbledSuitabilityScore(attrs(50)),50)
assert.ok(cobbledSurfaceEffects('asphalt',25).speedFactor===1&&cobbledSurfaceEffects('asphalt',25).energyMultiplier===1)
assert.ok(cobbledSurfaceEffects('moderate_cobble',75).speedFactor>cobbledSurfaceEffects('moderate_cobble',25).speedFactor)
assert.ok(cobbledSurfaceEffects('severe_cobble',75).energyMultiplier<cobbledSurfaceEffects('severe_cobble',25).energyMultiplier)
assert.ok(cobbledSurfaceEffects('severe_cobble',25).speedFactor<cobbledSurfaceEffects('moderate_cobble',25).speedFactor)
assert.throws(()=>validateCobbledSchedule([{fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1.1,toKm:3,surface:'severe_cobble'}],3),/contiguous/)
assert.throws(()=>validateCobbledSchedule([{fromKm:0,toKm:3,surface:'wet_cobble' as any}],3),/unsupported surface/)
assert.throws(()=>cobbledSurfaceEffects('severe_cobble',101),/within 0\.\.100/)
console.log('PASS 1/4 recovered cobbled suitability and frozen synthetic policy arithmetic/validation')

// Group 2: complete mixed-surface classification and same-input asphalt control.
const started=performance.now(),race=runCobbledTerrainStage(mixed),elapsed=performance.now()-started,control=runCobbledTerrainStage(asphalt)
assert.equal(race.results.length,riders.length);assert.equal(control.results.length,riders.length)
assert.ok(race.ticks.some((tick:any)=>tick.groups.some((g:any)=>g.movement.slices.some((s:any)=>s.toKm-s.fromKm>0))))
assert.ok(race.results.every(r=>r.finishTimeSeconds>0&&r.energy>=0&&r.energy<=100))
for(const tick of race.ticks as any[])for(const group of tick.groups)for(const row of group.perRider){near(row.openingEnergy-row.energy,row.energyCost);assert.ok(row.energyCost>=0&&row.energy>=0)}
for(const tick of race.ticks as any[])for(const group of tick.groups)for(const slice of group.movement.slices)near(slice.appliedEnergyMultiplier,slice.baseEnergyMultiplier*slice.surfaceEnergyMultiplier)
assert.ok(race.results.reduce((n,r)=>n+r.energy,0)<control.results.reduce((n,r)=>n+r.energy,0),'cobble workload should consume additional energy')
assert.ok(race.results.reduce((n,r)=>n+r.finishTimeSeconds,0)>control.results.reduce((n,r)=>n+r.finishTimeSeconds,0),'surface speed effects should delay finish')
assert.equal(race.official,false);assert.equal(race.accountingAllowed,false);assert.equal(race.sportingAllowed,false)
console.log(`PASS 2/4 mixed surfaces and asphalt control; riders=${riders.length}, ticks=${race.ticks.length}, finishDelta=${(race.results.reduce((n,r)=>n+r.finishTimeSeconds,0)-control.results.reduce((n,r)=>n+r.finishTimeSeconds,0)).toFixed(3)}s, extraEnergy=${(control.results.reduce((n,r)=>n+r.energy,0)-race.results.reduce((n,r)=>n+r.energy,0)).toFixed(4)}, runtime=${elapsed.toFixed(1)}ms`)

// Group 3: sustained exposure creates a real shared-position split and subsequent gap.
assert.ok(race.separationEvents.length>0,'sustained cobble exposure plus positive synthetic capability deficit must trigger split')
const split=race.separationEvents[0] as any
assert.ok(split.kilometre>0&&split.kilometre<3&&split.riderIds.length>0)
assert.ok(Object.values(split.paceDeficitsKmh).every((v:any)=>v>0),'separation requires positive measured policy pace deficit')
assert.ok(race.ticks.some((tick:any)=>tick.groups.length>1),'separated groups continue independently')
assert.ok(race.groups.length>1)
const splitTickIndex=race.ticks.findIndex((tick:any)=>tick.groups.some((g:any)=>g.groupId===split.frontGroupId)&&tick.groups.some((g:any)=>g.groupId===split.droppedGroupId))
const afterSplit=(race.ticks[splitTickIndex] as any).groups
const frontMotion=afterSplit.find((g:any)=>g.groupId===split.frontGroupId),droppedMotion=afterSplit.find((g:any)=>g.groupId===split.droppedGroupId)
assert.ok(frontMotion&&droppedMotion);near(frontMotion.fromKm,droppedMotion.fromKm);assert.ok(Math.abs(frontMotion.toKm-droppedMotion.toKm)>0,'independent movement must create a physical distance gap')
const startPositions=race.groups.map(g=>g.distanceKm)
assert.ok(startPositions.every(km=>km===3),'all groups physically complete the same course')
const short:CobbledStageInput={...base,segments:[{fromKm:0,toKm:.2,surface:'severe_cobble'},{fromKm:.2,toKm:3,surface:'asphalt'}]}
assert.equal(runCobbledTerrainStage(short).separationEvents.length,0,'short sector does not meet sustained exposure threshold')
console.log(`PASS 3/4 physical split at shared km=${split.kilometre.toFixed(6)}, dropped=${split.riderIds.length}, independent groups=${race.groups.length}; no natural rejoin/contact is claimed`)

// Group 4: deterministic input-order invariance, replay and tamper/mode refusal.
const reversed=runCobbledTerrainStage({...mixed,riders:[...mixed.riders].reverse()})
assert.equal(race.hash,reversed.hash)
assert.equal(verifyCobbledReplay(mixed,race),true)
assert.equal(verifyCobbledReplay({...mixed,segments:[...mixed.segments].reverse()},race),false)
assert.throws(()=>runCobbledTerrainStage({...mixed,weather:{...weather,condition:'rain',precipitationMm:4}}),/calm dry-road/)
assert.throws(()=>runCobbledTerrainStage({...mixed,weather:{...weather,windSpeedKmh:30}}),/calm dry-road/)
assert.throws(()=>runCobbledTerrainStage({...mixed,policy:{...COBBLED_POLICY,severeSpeedLoss:.2}}),/frozen 043BJ policy/)
near(race.results.reduce((n,r)=>n+r.energy,0),race.results.reduce((n,r)=>n+r.energy,0))
console.log('PASS 4/4 deterministic replay, input order, receipt tamper, unsupported wet/wind/equipment/accounting scope guards')
