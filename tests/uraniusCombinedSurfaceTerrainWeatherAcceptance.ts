import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_SURFACE_POLICY,auditCombinedSurfaceReceipt,calculateCombinedSurfaceSpeedKmh,runCombinedSurfacePhysicalStage,verifyCombinedSurfaceReplay,type CombinedSurfaceEvidence} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {reviewCourseWindGroupTick} from '../src/race-engine/simulation/reviewCourseWindGroupTick'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const near=(a:number,b:number,t=1e-8)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,`${a} != ${b}`)
const uuid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teamIds=[uuid(11),uuid(12)]
const riders:StageInput['riders']=Array.from({length:24},(_,i)=>({riderId:uuid(100+i),teamId:teamIds[i<12?0:1],
 riderName:`Synthetic rider ${i+1}`,teamName:i<12?'Synthetic Alpine A':'Synthetic Alpine B',role:i%12===0?'captain':'domestique',
 ...(i===0?{condition:{startingEnergy:.1,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const}}:{}),
 ...(i===1?{condition:{startingEnergy:25,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const}}:{}),
 attributes:{flat:48+(i*7)%48,climbing:42+(i*11)%56,sprint:45+(i*13)%54,acceleration:40+(i*9)%58,
  stamina:44+(i*5)%55,resistance:38+(i*17)%61,recovery:41+(i*3)%58,teamwork:45+(i*7)%54,timeTrial:44+(i*13)%55,raceIq:42+(i*19)%57}}))
const stage:StageInput={raceId:uuid(1),stageId:uuid(2),stageName:'Synthetic combined alpine cobbles',stageFormat:'road_race',distanceKm:24,seed:'043bk1-combined-seed',
 settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:teamIds.map(teamId=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:members[0].teamName,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}}),
 riders,profilePoints:[{kilometre:0,elevationMetres:1800},{kilometre:4,elevationMetres:2040},{kilometre:9,elevationMetres:1320},
  {kilometre:15,elevationMetres:2160},{kilometre:21,elevationMetres:840},{kilometre:24,elevationMetres:1020}],orders:[]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:15,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:8,courseBearingDegrees:0},{fromKm:8,toKm:14,courseBearingDegrees:90},{fromKm:14,toKm:24,courseBearingDegrees:180}]}
const materialSegments:CombinedSurfaceEvidence['materialSegments']=[
 {fromKm:0,toKm:2,surface:'asphalt'},{fromKm:2,toKm:5,surface:'moderate_cobble'},{fromKm:5,toKm:7,surface:'asphalt'},
 {fromKm:7,toKm:12,surface:'severe_cobble'},{fromKm:12,toKm:16,surface:'moderate_cobble'},
 {fromKm:16,toKm:18,surface:'asphalt'},{fromKm:18,toKm:22,surface:'severe_cobble'},{fromKm:22,toKm:24,surface:'asphalt'}]
const roadGeometry:CombinedSurfaceEvidence['roadGeometry']=[
 {fromKm:0,toKm:1.5,cornerRadiusMeters:null},{fromKm:1.5,toKm:4,cornerRadiusMeters:30},{fromKm:4,toKm:8,cornerRadiusMeters:22},
 {fromKm:8,toKm:12,cornerRadiusMeters:24},{fromKm:12,toKm:17,cornerRadiusMeters:28},{fromKm:17,toKm:21,cornerRadiusMeters:25},
 {fromKm:21,toKm:24,cornerRadiusMeters:null}]
const base:Omit<CombinedSurfaceEvidence,'weatherIntervals'|'wetnessIntervals'>={provenance:'synthetic_review_fixture',mode:'043BK1_combined_surface_terrain_weather_v1',
 stage,openingWeather,materialSegments,roadGeometry,descendingCapabilities:riders.map((r,i)=>({riderId:r.riderId,score:12+(i*23)%89})),
 supply:Object.fromEntries(riders.map((r,i)=>[r.riderId,i%3===0?.9:i%3===1?.95:1])),policy:COMBINED_SURFACE_POLICY}
const staticEvidence:CombinedSurfaceEvidence={...base,weatherIntervals:[{id:'clear',fromSecond:0,condition:'clear',windSpeedKmh:15,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],wetnessIntervals:[{id:'dry-all-stage',fromSecond:0,surface:'dry'}]}

// Group 1: composition precedence, canonical legacy receipt parity and fail-closed admission.
near(calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:60,cobbledSpeedFactor:.95,weatherSpeedFactor:1.05,maximumSpeedKmh:70,tractionCapKmh:42}),42)
near(calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:60,cobbledSpeedFactor:.95,weatherSpeedFactor:1.05,maximumSpeedKmh:70,tractionCapKmh:100}),59.85)
near(calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:90,cobbledSpeedFactor:1.01,weatherSpeedFactor:1.1,maximumSpeedKmh:70,tractionCapKmh:100}),70)
assert.throws(()=>calculateCombinedSurfaceSpeedKmh({terrainSpeedKmh:60,cobbledSpeedFactor:.95,weatherSpeedFactor:1.05,maximumSpeedKmh:70,tractionCapKmh:-1}),/invalid composed/)
assert.throws(()=>runCombinedSurfacePhysicalStage({...staticEvidence,mode:undefined} as any),/explicit combined synthetic mode/)
assert.throws(()=>runCombinedSurfacePhysicalStage({...staticEvidence,mode:'wet-road-downhill'} as any),/explicit combined synthetic mode/)
assert.throws(()=>runCombinedSurfacePhysicalStage({...staticEvidence,stage:{...stage,orders:[{orderId:'x'}]} as any}),/no orders or equipment/)
assert.throws(()=>runCombinedSurfacePhysicalStage({...staticEvidence,wetnessIntervals:[{id:'gap',fromSecond:1,surface:'wet'}]}),/beginning at second zero/)
assert.throws(()=>runCombinedSurfacePhysicalStage({...staticEvidence,roadGeometry:[{fromKm:0,toKm:23,cornerRadiusMeters:20}]}),/complete course/)
// Existing 043BI non-road receipt shape/hash remains byte-for-byte compatible.
const legacyWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,
 windSpeedKmh:8,precipitationMm:0,hostCity:null,countryCode:null,directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:180},courseBearingSegments:[{fromKm:0,toKm:2,courseBearingDegrees:0}]}
const legacy=reviewCourseWindGroupTick(legacyWeather,2,30,0,[{groupId:'legacy_golden',startKm:0,neutralSpeedKmh:42,maximumSpeedKmh:80,
 riders:[{riderId:uuid(999),workload:{currentEnergy:70,baseSpeedKmh:42,gradientPercent:-6,stamina:78,resistance:65,recovery:68},supplyMultiplier:1}]}])
assert.equal(carryoverDigest(legacy),'b6c2360c09d92228ea7e7622fd14f2211e6a8b22c7c1540bb7aaff31ef6dcf8e')
console.log('PASS 1/4 composition arithmetic, strict mode/schedule guards, and unchanged 043BI legacy receipt hash')

// Establish an exact simultaneous material/weather/wetness boundary without altering any physics coefficient.
const probe=runCombinedSurfacePhysicalStage(staticEvidence)
const crossing=probe.ticks.flatMap(t=>t.movement.slices).find((s:any)=>Math.abs(s.toKm-2)<1e-10)
assert.ok(crossing,'synthetic reference race must cross the first material boundary')
const simultaneousSecond=crossing.weather.fromSecond+crossing.seconds
const combinedEvidence:CombinedSurfaceEvidence={...base,
 weatherIntervals:[
  {id:'clear',fromSecond:0,condition:'clear',windSpeedKmh:15,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'rain-crosswind',fromSecond:simultaneousSecond,condition:'rain',windSpeedKmh:32,windFromDegrees:90,averageTemperatureC:9,precipitationMm:6},
  {id:'saturated-gust',fromSecond:simultaneousSecond+450,condition:'heavy_rain',windSpeedKmh:27,windFromDegrees:180,averageTemperatureC:6,precipitationMm:28},
  {id:'drying-wind-turn',fromSecond:simultaneousSecond+1100,condition:'drizzle',windSpeedKmh:23,windFromDegrees:270,averageTemperatureC:14,precipitationMm:1},
 ],wetnessIntervals:[
  {id:'initial-dry',fromSecond:0,surface:'dry'},{id:'explicit-wet',fromSecond:simultaneousSecond,surface:'wet'},
  {id:'explicit-saturated',fromSecond:simultaneousSecond+450,surface:'saturated'},{id:'explicit-drying',fromSecond:simultaneousSecond+950,surface:'dry'},
 ]}
const started=performance.now(),race=runCombinedSurfacePhysicalStage(combinedEvidence),elapsed=performance.now()-started
assert.equal(auditCombinedSurfaceReceipt(combinedEvidence,race),true)
assert.equal(verifyCombinedSurfaceReplay(combinedEvidence,race),true)
assert.equal(race.classification.length,24);assert.equal(race.ticks.at(-1)!.movement.finished,true)
const raceSlices=race.ticks.flatMap(t=>t.movement.slices)
assert.ok(raceSlices.some((s:any)=>s.materialSurface==='moderate_cobble'&&s.roadConstraint.surface==='wet'))
assert.ok(raceSlices.some((s:any)=>s.materialSurface==='severe_cobble'&&s.roadConstraint.surface==='saturated'))
assert.ok(raceSlices.some((s:any)=>s.roadConstraint.surface==='dry'&&s.sourceWeatherSnapshotId==='drying-wind-turn'))
const exactTransition=raceSlices.find((s:any)=>Math.abs(s.toKm-2)<1e-10)
assert.ok(exactTransition);near(exactTransition.weather.toSecond,simultaneousSecond)
const afterTransition=raceSlices.find((s:any)=>Math.abs(s.fromKm-2)<1e-10)
assert.ok(afterTransition&&afterTransition.sourceWeatherSnapshotId==='rain-crosswind'&&afterTransition.wetnessIntervalId==='explicit-wet')
assert.ok(race.ticks.every((t:any)=>t.movement.slices.every((s:any)=>s.speedKmh<=s.roadConstraint.groupSpeedCapKmh+1e-9&&s.speedKmh<=stage.settings.maximumSpeedKmh)))
const allCosts=race.ticks.flatMap(t=>t.riders)
assert.ok(raceSlices.some((s:any)=>Object.values(s.surfaceEnergyMultiplierByRider).some((m:any)=>m>1)))
assert.ok(new Set(allCosts.map((r:any)=>r.energyCost)).size>1,'heterogeneous capabilities and supply should create distinct rider workload')
assert.equal(race.terminalEnergy[riders[0].riderId],0,'low-reserve rider reaches the capped zero reserve without becoming negative')
assert.ok(race.ticks.every((t:any)=>t.riders.length===24&&t.groupId==='g0'))
// Matched controls isolate material and traction from weather, profile and roster.
const asphaltControl=runCombinedSurfacePhysicalStage({...combinedEvidence,materialSegments:[{fromKm:0,toKm:24,surface:'asphalt'}]})
assert.notDeepEqual(race.ticks.map((t:any)=>t.toKm),asphaltControl.ticks.map((t:any)=>t.toKm),'material schedule must affect actual chronological movement')
assert.ok(race.results.reduce((n,r)=>n+r.energy,0)<asphaltControl.results.reduce((n,r)=>n+r.energy,0),'cobbles add per-rider surface workload once')
assert.ok(raceSlices.some((s:any)=>s.materialSurface==='severe_cobble'&&s.roadConstraint.gradientPercent<0),'wet-road descent uses local downhill grade')
assert.equal(race.official,false);assert.equal(race.hostedWriteAllowed,false);assert.equal(race.sportingAllowed,false);assert.equal(race.accountingAllowed,false)
const reorderedEvidence={...combinedEvidence,stage:{...stage,riders:[...stage.riders].reverse(),teams:[...stage.teams].reverse()},
 descendingCapabilities:[...combinedEvidence.descendingCapabilities].reverse(),supply:Object.fromEntries(Object.entries(combinedEvidence.supply).reverse())}
const reorderedRace=runCombinedSurfacePhysicalStage(reorderedEvidence)
assert.deepEqual({ticks:reorderedRace.ticks,classification:reorderedRace.classification,terminalEnergy:reorderedRace.terminalEnergy},
 {ticks:race.ticks,classification:race.classification,terminalEnergy:race.terminalEnergy},'evidence row order must not alter physical results')
const wetControl={...staticEvidence,wetnessIntervals:[{id:'wet-entire-stage',fromSecond:0,surface:'wet' as const}]}
const wetCornerRun=runCombinedSurfacePhysicalStage(wetControl),wetNoCornerRun=runCombinedSurfacePhysicalStage({...wetControl,roadGeometry:roadGeometry.map(r=>({...r,cornerRadiusMeters:null}))})
const constrained=wetCornerRun.ticks.flatMap(t=>t.movement.slices).find((s:any)=>Math.abs(s.fromKm-4)<1e-9)
const unconstrained=wetNoCornerRun.ticks.flatMap(t=>t.movement.slices).find((s:any)=>Math.abs(s.fromKm-4)<1e-9)
assert.ok(constrained&&unconstrained);near(constrained.fromKm,unconstrained.fromKm)
assert.ok(constrained.speedKmh<unconstrained.speedKmh,'matched wet descent with supplied corner geometry must be traction-limited')
console.log(`PASS 2/4 complete 24-rider mixed mountain stage; ticks=${race.ticks.length}, slices=${raceSlices.length}, simultaneousBoundaryKm=2.000000, boundarySecond=${simultaneousSecond.toFixed(3)}, wetCobbles=${raceSlices.filter((s:any)=>s.materialSurface!=='asphalt'&&s.roadConstraint.surface!=='dry').length}, runtime=${elapsed.toFixed(1)}ms`)

// Group 3: one continuous stage composes ascent/descent, cobble, dynamic rain/wind, explicit wetness and workload.
assert.ok(raceSlices.some((s:any)=>s.roadConstraint.gradientPercent>0)&&raceSlices.some((s:any)=>s.roadConstraint.gradientPercent<0))
assert.ok(new Set(raceSlices.map((s:any)=>s.sourceWeatherSnapshotId)).size>=4)
assert.ok(raceSlices.some((s:any)=>s.roadConstraint.surface==='dry')&&raceSlices.some((s:any)=>s.roadConstraint.surface==='wet')&&raceSlices.some((s:any)=>s.roadConstraint.surface==='saturated'))
assert.ok(race.ticks.every((t:any)=>t.movement.finished===false||t===race.ticks.at(-1)))
assert.ok(race.terminalWeatherFatigueDiagnostic[riders[0].riderId]>=0,'weather fatigue remains diagnostic only')
assert.throws(()=>reviewSportingClassification({finish:race as any,policy:{} as any,incidents:[],expectedPolicySha256:'',expectedIncidentsSha256:'',integratedEvidence:{mode:'043BK1_combined_surface_terrain_weather_v1'} as any}),/recognized, exclusive integrated mode/)
const tourPacket={provenance:'synthetic_review_fixture',integratedWeather:true,firstSource:{stageNumber:1,stageId:stage.stageId,runId:uuid(901),date:'2026-03-01',difficultyCategory:1},stages:[],initialResources:[]}
assert.throws(()=>reviewMultistagePhysicalTour({packet:tourPacket,expectedPacketSha256:carryoverDigest(tourPacket)}),
 'the single-stage combined receipt must not be accepted as multistage evidence')
console.log('PASS 3/4 unified dynamic mountain execution, changing wind/rain/wetness, individual workload and explicit sporting/tour refusal')

// Group 4: independent audit/replay reject altered boundaries, physics, workloads, state and chronology.
const clone=()=>structuredClone(race) as any
const rehash=(r:any)=>{r.hash=carryoverDigest({evidenceSha256:r.evidenceSha256,ticks:r.ticks,classification:r.classification,
 classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,terminalWeatherFatigueDiagnostic:r.terminalWeatherFatigueDiagnostic,
 official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false});return r}
const attacks=[
 (r:any)=>{r.ticks[0].movement.slices[0].materialSurface='severe_cobble'},
 (r:any)=>{r.ticks[0].movement.slices[0].roadConstraint.gradientPercent+=1},
 (r:any)=>{r.ticks[0].movement.slices[0].roadConstraint.surface='saturated'},
 (r:any)=>{r.ticks[0].movement.slices[0].roadConstraint.cornerRadiusMeters=2000},
 (r:any)=>{r.ticks[0].movement.slices[0].roadConstraint.groupSpeedCapKmh+=2},
 (r:any)=>{r.ticks[0].movement.slices[0].weather.speedMultiplier+=.01},
 (r:any)=>{r.ticks[0].movement.slices[0].toKm+=.01},
 (r:any)=>{r.ticks[0].riders[0].workloadSlices[0].additionalEnergyMultiplier+=.1},
 (r:any)=>{r.ticks[0].riders[0].workloadSlices[0].uncappedCost+=.1},
 (r:any)=>{r.ticks[0].riders.pop()},
 (r:any)=>{r.terminalEnergy[riders[0].riderId]+=1},
 (r:any)=>{r.classification[0].rank+=1},
 (r:any)=>{r.ticks.push({raceSecond:999999,groupId:'g0',riderIds:[],fromKm:24,toKm:24,elapsedSeconds:0,finished:true,movement:{slices:[],finished:true}})},
]
for(const attack of attacks){const bad=clone();attack(bad);assert.throws(()=>auditCombinedSurfaceReceipt(combinedEvidence,bad));assert.equal(verifyCombinedSurfaceReplay(combinedEvidence,bad),false)}
const forgedWeatherWitness=clone();forgedWeatherWitness.ticks[0].movement.slices[0].weather.speedMultiplier+=.01;rehash(forgedWeatherWitness)
assert.throws(()=>auditCombinedSurfaceReceipt(combinedEvidence,forgedWeatherWitness),/weather, wetness|slice duration/,
 'weather-factor forgery must fail the independent audit even after recomputing the receipt digest')
const forgedEvidence=clone();forgedEvidence.evidence.stage.stageName='tampered synthetic evidence';rehash(forgedEvidence)
assert.throws(()=>auditCombinedSurfaceReceipt(combinedEvidence,forgedEvidence),/evidence payload/)
const selfConsistentSurface=clone(),tampered=selfConsistentSurface.ticks[0].movement.slices[0]
tampered.materialSurface='moderate_cobble';tampered.surfaceEnergyMultiplierByRider=Object.fromEntries(riders.map(r=>[r.riderId,1.1]))
for(const row of selfConsistentSurface.ticks[0].riders){const work=row.workloadSlices[0];work.additionalEnergyMultiplier=1.1;work.uncappedCost*=1.1}
assert.throws(()=>auditCombinedSurfaceReceipt(combinedEvidence,selfConsistentSurface),/material, weather|slice distance|surface/,'mutually consistent forged material and workload evidence must be rejected')
const badSupply={...combinedEvidence,supply:{...combinedEvidence.supply,[riders[0].riderId]:.91}}
assert.throws(()=>auditCombinedSurfaceReceipt(badSupply,race),/evidence payload|bound to the reviewed synthetic evidence/)
const duplicateTicks=clone();duplicateTicks.ticks.splice(1,0,structuredClone(duplicateTicks.ticks[0]))
assert.throws(()=>auditCombinedSurfaceReceipt(combinedEvidence,duplicateTicks))
assert.equal(verifyCombinedSurfaceReplay(combinedEvidence,race),true)
console.log('PASS 4/4 independent audit, internally consistent tamper rejection, chronology and full deterministic replay')
