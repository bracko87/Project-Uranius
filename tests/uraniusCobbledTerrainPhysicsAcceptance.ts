import assert from 'node:assert/strict'
import type {StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COBBLED_POLICY,auditCobbledPhysicalReceipt,cobbledSuitabilityScore,cobbledSurfaceEffects,runCobbledTerrainStage,validateCobbledSchedule,verifyCobbledReplay,type CobbledRider,type CobbledStageInput} from '../src/race-engine/simulation/cobbledTerrainPhysics'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'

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
assert.equal(auditCobbledPhysicalReceipt(mixed,race),true)
assert.equal(race.results.length,riders.length);assert.equal(control.results.length,riders.length)
assert.ok(race.ticks.some((tick:any)=>tick.groups.some((g:any)=>g.movement.slices.some((s:any)=>s.toKm-s.fromKm>0))))
assert.ok(race.results.every(r=>r.finishTimeSeconds>0&&r.energy>=0&&r.energy<=100))
for(const tick of race.ticks as any[])for(const group of tick.groups)for(const row of group.perRider){near(row.openingEnergy-row.energy,row.energyCost);assert.ok(row.energyCost>=0&&row.energy>=0)}
for(const tick of race.ticks as any[])for(const group of tick.groups)for(const rider of group.perRider)for(const slice of rider.workloadSlices)near(slice.energyMultiplier,slice.baseEnergyMultiplier*slice.surfaceEnergyMultiplier)
const severeSlice=(race.ticks as any[]).flatMap(t=>t.groups).flatMap(g=>g.perRider).map((r:any)=>r.workloadSlices.find((s:any)=>s.surface==='severe_cobble')).filter(Boolean)
assert.ok(severeSlice.some((s:any)=>s.surfaceEnergyMultiplier!==severeSlice[0].surfaceEnergyMultiplier),'individual rider capability must change that rider\'s own cobble workload')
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
assert.ok(race.groups.length<=COBBLED_POLICY.maximumGroups)
assert.equal(new Set(race.groups.map(g=>g.groupId)).size,race.groups.length)
const splitTickIndex=race.ticks.findIndex((tick:any)=>tick.groups.some((g:any)=>g.groupId===split.frontGroupId)&&tick.groups.some((g:any)=>g.groupId===split.droppedGroupId))
const afterSplit=(race.ticks[splitTickIndex] as any).groups
const frontMotion=afterSplit.find((g:any)=>g.groupId===split.frontGroupId),droppedMotion=afterSplit.find((g:any)=>g.groupId===split.droppedGroupId)
assert.ok(frontMotion&&droppedMotion);near(frontMotion.fromKm,droppedMotion.fromKm);assert.ok(Math.abs(frontMotion.toKm-droppedMotion.toKm)>0,'independent movement must create a physical distance gap')
const startPositions=race.groups.map(g=>g.distanceKm)
assert.ok(startPositions.every(km=>km===3),'all groups physically complete the same course')
const short:CobbledStageInput={...base,segments:[{fromKm:0,toKm:.2,surface:'severe_cobble'},{fromKm:.2,toKm:3,surface:'asphalt'}]}
assert.equal(runCobbledTerrainStage(short).separationEvents.length,0,'short sector does not meet sustained exposure threshold')
const speedCapped:CobbledStageInput={...mixed,baseSpeedKmh:100,maximumSpeedKmh:30}
assert.equal(runCobbledTerrainStage(speedCapped).separationEvents.length,0,'a shared binding maximum speed erases the physical pace deficit and blocks separation')
const longer:CobbledStageInput={...base,distanceKm:6,segments:[{fromKm:0,toKm:6,surface:'severe_cobble'}],weather:{...weather,courseBearingSegments:[{fromKm:0,toKm:6,courseBearingDegrees:0}]}}
const diverse:CobbledRider[]=Array.from({length:48},(_,i)=>({riderId:`synthetic-diverse-${String(i).padStart(2,'0')}`,attributes:attrs(5+i*1.9),energy:100}))
const many=runCobbledTerrainStage({...longer,riders:diverse})
assert.equal(auditCobbledPhysicalReceipt({...longer,riders:diverse},many),true,'independent auditor must accept the 48-rider simultaneous-split fixture under the eight-group cap')
assert.ok(many.separationEvents.length>0&&many.groups.length<=COBBLED_POLICY.maximumGroups)
let previousEventCount=0,maxSimultaneousSplits=0
for(const tick of many.ticks as any[]){assert.ok(tick.separations.length>=previousEventCount&&tick.separations.length<=COBBLED_POLICY.maximumGroups-1);const added=tick.separations.length-previousEventCount;maxSimultaneousSplits=Math.max(maxSimultaneousSplits,added);assert.ok(tick.separations.length+1<=COBBLED_POLICY.maximumGroups);previousEventCount=tick.separations.length}
assert.ok(maxSimultaneousSplits>1,'fixture must exercise multiple same-tick split proposals against the shared maximum-group budget')
console.log(`PASS 3/4 physical split at shared km=${split.kilometre.toFixed(6)}, dropped=${split.riderIds.length}, independent groups=${race.groups.length}; adversarial groups=${many.groups.length}, maximum simultaneous proposals=${maxSimultaneousSplits}; no natural rejoin/contact is claimed`)

// Group 4: deterministic input-order invariance, replay and tamper/mode refusal.
const reversed=runCobbledTerrainStage({...mixed,riders:[...mixed.riders].reverse()})
assert.equal(race.hash,reversed.hash)
assert.equal(verifyCobbledReplay(mixed,race),true)
assert.equal(verifyCobbledReplay({...mixed,segments:[...mixed.segments].reverse()},race),false)
assert.throws(()=>runCobbledTerrainStage({...mixed,weather:{...weather,condition:'rain',precipitationMm:4}}),/calm dry-road/)
assert.throws(()=>runCobbledTerrainStage({...mixed,weather:{...weather,windSpeedKmh:30}}),/calm dry-road/)
assert.throws(()=>runCobbledTerrainStage({...mixed,policy:{...COBBLED_POLICY,severeSpeedLoss:.2}}),/frozen 043BJ policy/)
const clone=()=>structuredClone(race) as any
for(const mutate of [
 (r:any)=>{r.results[0].energy+=1},
 (r:any)=>{r.results[0].finishTimeSeconds+=1},
 (r:any)=>{r.ticks[0].groups[0].movement.slices[0].surface='severe_cobble'},
 (r:any)=>{r.ticks[0].groups[0].riderIds.pop()},
 (r:any)=>{r.ticks[0].groups[0].perRider[0].workloadSlices[0].energyMultiplier+=.2},
]){const tampered=clone();mutate(tampered);assert.throws(()=>auditCobbledPhysicalReceipt(mixed,tampered));assert.equal(verifyCobbledReplay(mixed,tampered),false)}
const partialTick=clone(),partialRow=partialTick.ticks[0].groups[0],partialSlice=partialRow.movement.slices.at(-1),partialSeconds=partialSlice.seconds-1
partialSlice.seconds=partialSeconds;partialSlice.toKm=partialSlice.fromKm+partialSlice.speedKmh*partialSeconds/3600
partialRow.elapsedSeconds=partialRow.movement.elapsedSeconds=partialSeconds;partialRow.toKm=partialRow.movement.nextDistanceKm=partialSlice.toKm
assert.throws(()=>auditCobbledPhysicalReceipt(mixed,partialTick),/unfinished group must cover full tick duration/,'internally consistent shortened unfinished tick must be rejected')
const emptyTicks=clone();emptyTicks.ticks=[]
assert.throws(()=>auditCobbledPhysicalReceipt(mixed,emptyTicks),/must contain movement ticks/)
const postFinishTick=clone();postFinishTick.ticks.push({raceSecond:postFinishTick.ticks.length*mixed.tickSeconds,groups:[],separations:postFinishTick.separationEvents})
assert.throws(()=>auditCobbledPhysicalReceipt(mixed,postFinishTick),/after all groups finished|empty post-finish/)
const badFinishFlag=clone(),finishRow=badFinishFlag.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.finished)
assert.ok(finishRow);finishRow.finished=false
assert.throws(()=>auditCobbledPhysicalReceipt(mixed,badFinishFlag),/finish flag/)
const bearingWeather:StageWeatherInput={...weather,courseBearingSegments:[{fromKm:0,toKm:.5,courseBearingDegrees:0},{fromKm:.5,toKm:3,courseBearingDegrees:90}]}
const bearingInput={...mixed,weather:bearingWeather},bearingRace=runCobbledTerrainStage(bearingInput)
assert.equal(auditCobbledPhysicalReceipt(bearingInput,bearingRace),true)
const bearingTamper=structuredClone(bearingRace) as any,boundarySlice=bearingTamper.ticks.flatMap((t:any)=>t.groups).flatMap((g:any)=>g.movement.slices).find((s:any)=>Math.abs(s.toKm-.5)<1e-10)
assert.ok(boundarySlice,'fixture must contain a movement slice ending at the course-bearing boundary');boundarySlice.toKm+=.001
assert.throws(()=>auditCobbledPhysicalReceipt(bearingInput,bearingTamper),/course-bearing boundary/)
const canonicalWeatherTamper=clone(),weatherRow=canonicalWeatherTamper.ticks[0].groups[0],weatherSlice=weatherRow.movement.slices[0]
weatherSlice.energyMultiplier*=1.1
for(const riderWork of weatherRow.perRider){const witness=riderWork.workloadSlices[0];witness.baseEnergyMultiplier=weatherSlice.energyMultiplier;witness.energyMultiplier=witness.baseEnergyMultiplier*witness.surfaceEnergyMultiplier}
assert.throws(()=>auditCobbledPhysicalReceipt(mixed,canonicalWeatherTamper),/canonical weather energy multiplier/,'mutually consistent forged movement and workload multipliers must fail independent weather recalculation')
const badDeficit=clone(),deficitEvent=badDeficit.separationEvents[0]
const forgedDeficit=deficitEvent.paceDeficitsKmh[deficitEvent.riderIds[0]]*2
deficitEvent.paceDeficitsKmh[deficitEvent.riderIds[0]]=forgedDeficit
for(const event of badDeficit.ticks.flatMap((t:any)=>t.separations).filter((e:any)=>e.droppedGroupId===deficitEvent.droppedGroupId))event.paceDeficitsKmh[deficitEvent.riderIds[0]]=forgedDeficit
assert.throws(()=>auditCobbledPhysicalReceipt(mixed,badDeficit),/numerical separation pace deficits/)
const badGroupId=clone();badGroupId.separationEvents[0].droppedGroupId+=':tampered'
badGroupId.ticks.flatMap((t:any)=>t.separations).find((e:any)=>e.sourceGroupId===badGroupId.separationEvents[0].sourceGroupId).droppedGroupId=badGroupId.separationEvents[0].droppedGroupId
assert.throws(()=>auditCobbledPhysicalReceipt(mixed,badGroupId),/group identifier/)
assert.throws(()=>runCobbledTerrainStage({...mixed,openingGroups:[{groupId:'g0',riderIds:riders.map(r=>r.riderId),distanceKm:1,energyByRiderId:Object.fromEntries(riders.map(r=>[r.riderId,r.energy])),exposureSecondsByRiderId:Object.fromEntries(riders.map(r=>[r.riderId,100]))}]}),/continuation or supplied opening group/)
assert.throws(()=>runCobbledTerrainStage({...mixed,riders:mixed.riders.map(r=>({...r,attributes:{...r.attributes,stamina:undefined}} as any))}),/invalid rider attribute stamina/)
assert.throws(()=>runCobbledTerrainStage({...mixed,riders:mixed.riders.map(r=>({...r,attributes:{...r.attributes,climbing:80}} as any))}),/complete rider attributes/)
assert.throws(()=>runCobbledTerrainStage({...mixed,riders:[...mixed.riders,{...mixed.riders[0]}]}),/duplicate or empty rider id/)
assert.throws(()=>runCobbledTerrainStage({...mixed,riders:mixed.riders.map(r=>({...r,equipment:{}} as any))}),/unsupported rider equipment/)
assert.throws(()=>runCobbledTerrainStage({...mixed,sporting:true} as any),/unknown or unsupported stage input/)
assert.throws(()=>runCobbledTerrainStage({...mixed,multistage:true} as any),/unknown or unsupported stage input/)
const policy={provenance:'synthetic_review_fixture' as const,groupGapSeconds:1,timeLimitPercent:10,sprintZoneKm:0,flatFinish:true}
assert.throws(()=>reviewSportingClassification({finish:race as any,policy,incidents:[],expectedPolicySha256:carryoverDigest(policy),expectedIncidentsSha256:carryoverDigest([])} as any))
const tourPacket={...race,provenance:'synthetic_review_fixture'}
assert.throws(()=>reviewMultistagePhysicalTour({packet:tourPacket,expectedPacketSha256:carryoverDigest(tourPacket)}))
console.log('PASS 4/4 deterministic replay, input order, receipt tamper, unsupported wet/wind/equipment/accounting scope guards')
