import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {buildEchelonFormation,DEFAULT_ECHELON_REVIEW_POLICY,validateRoadWidthSegments} from '../src/race-engine/simulation/echelonFormation'
import {calculateCourseWindEnergy} from '../src/race-engine/simulation/calculateCourseWindEnergy'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {DEFAULT_CROSSWIND_REVIEW_POLICY,reviewCrosswindEchelonStage,verifyCrosswindEchelonReceipt,type CrosswindEchelonStageEvidence} from '../scripts/uranius-crosswind-separation-review'
import type {WeatherAwareWindTickSlice} from '../src/race-engine/simulation/integrateCourseWindTick'

assert.deepEqual(process.argv.slice(2),['--offline-only'])
const uid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const policy={...DEFAULT_ECHELON_REVIEW_POLICY}
const riders=Array.from({length:12},(_,i)=>({riderId:uid(100+i),energy:100,flat:45+i*4,teamwork:50+i*3}))

// Group 1: bounded, unique slots; signed wind mirrors the echelon; head/tail/calm and solo controls.
const right=buildEchelonFormation({groupId:'g',riders,roadWidthMeters:6,lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy})
const left=buildEchelonFormation({groupId:'g',riders,roadWidthMeters:6,lateralFromRightKmh:-30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy})
assert.equal(right.windSide,'right');assert.equal(left.windSide,'left')
assert.deepEqual(right.positions.map(p=>[p.riderId,p.row,7-p.lane,p.shelterEnergyMultiplier]),
 left.positions.map(p=>[p.riderId,p.row,p.lane,p.shelterEnergyMultiplier]))
for(const form of [right,left]){
 assert.equal(new Set(form.positions.map(p=>p.positionId)).size,riders.length)
 assert.deepEqual(new Set(form.positions.map(p=>p.riderId)),new Set(riders.map(r=>r.riderId)))
 assert.ok(form.positions.every(p=>Math.abs(p.lateralOffsetMeters)<=form.roadWidthMeters/2&&p.longitudinalOffsetMeters>=0))
}
assert.ok(buildEchelonFormation({groupId:'g',riders,roadWidthMeters:6,lateralFromRightKmh:0,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy}).positions.every(p=>p.shelterEnergyMultiplier===1))
const head=buildEchelonFormation({groupId:'g',riders,roadWidthMeters:6,lateralFromRightKmh:0,headwindKmh:30,tailwindKmh:0,rotationOrdinal:0,policy})
const tail=buildEchelonFormation({groupId:'g',riders,roadWidthMeters:6,lateralFromRightKmh:0,headwindKmh:0,tailwindKmh:30,rotationOrdinal:0,policy})
assert.ok(head.positions.some(p=>p.kind==='paceline_sheltered'&&p.shelterEnergyMultiplier===policy.headwindEnergyMultiplier))
assert.ok(tail.positions.some(p=>p.kind==='paceline_sheltered'&&p.shelterEnergyMultiplier===policy.tailwindEnergyMultiplier))
assert.equal(buildEchelonFormation({groupId:'solo',riders:riders.slice(0,1),roadWidthMeters:3,lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy}).positions[0].shelterEnergyMultiplier,1)
assert.throws(()=>validateRoadWidthSegments([{fromKm:0,toKm:2,widthMeters:3},{fromKm:3,toKm:4,widthMeters:3}],4),/road-width/)
assert.throws(()=>buildEchelonFormation({groupId:'g',riders,roadWidthMeters:.5,lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy}),/invalid echelon/)
assert.equal(right.frontRiderId,buildEchelonFormation({groupId:'g',riders:riders.slice().reverse(),roadWidthMeters:6,lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy}).frontRiderId,
 'stable attribute and id ordering must ignore input order')
assert.notEqual(right.frontRiderId,buildEchelonFormation({groupId:'g',riders,roadWidthMeters:6,lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:1,policy}).frontRiderId)
const sameOrdinalEnergyReorder=buildEchelonFormation({groupId:'g',riders:riders.map((r,i)=>({...r,energy:i+50})),roadWidthMeters:6,
 lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:4,policy})
const sameOrdinalEnergyReversed=buildEchelonFormation({groupId:'g',riders:riders.map((r,i)=>({...r,energy:100-i})),roadWidthMeters:6,
 lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:4,policy})
assert.equal(sameOrdinalEnergyReorder.frontRiderId,sameOrdinalEnergyReversed.frontRiderId,
 'recalculated energy rankings cannot change front rider inside one scheduled rotation ordinal')
const boundedRotation=Array.from({length:riders.length},(_,ordinal)=>buildEchelonFormation({groupId:'g',riders,roadWidthMeters:6,
 lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:ordinal,policy}).frontRiderId)
assert.equal(new Set(boundedRotation).size,riders.length,'all continuously eligible riders receive one front opportunity per roster cycle')
const eligibilityChange=buildEchelonFormation({groupId:'g',riders:riders.map((r,i)=>({...r,energy:i===11?0:100})),roadWidthMeters:6,
 lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy})
assert.notEqual(eligibilityChange.frontRiderId,right.frontRiderId,
 'eligibility changes may alter the candidate but are explicit in the formation witness')
assert.equal(eligibilityChange.rotationPoolRiderIds.length,riders.length)
const narrowGeometry=buildEchelonFormation({groupId:'narrow',riders,roadWidthMeters:.75,lateralFromRightKmh:30,headwindKmh:0,tailwindKmh:0,rotationOrdinal:0,policy})
assert.equal(narrowGeometry.positions.filter(p=>p.kind==='echelon_sheltered').length,0,
 'nominal row capacity cannot create shelter without a leeward geometric offset')
assert.ok(right.positions.filter(p=>p.kind==='echelon_sheltered').every(p=>p.crosswindShelterLateralOffsetMeters>=policy.slotSpacingMeters*.5&&
 p.row<=policy.maximumShelteredRows),'crosswind shelter requires measured leeward separation and bounded downstream row')
assert.ok(head.positions.filter(p=>p.kind==='paceline_sheltered').every(p=>p.lane===Math.floor((head.columnCount-1)/2)),
 'headwind shelter follows the same-lane paceline geometry')
console.log('PASS 1/4 echelon slots, mirrored wind sides, road bounds, longitudinal controls, solo protection and rotation determinism')

// Group 2: shelter is multiplied once into canonical uncapped slice energy.
const slices:WeatherAwareWindTickSlice[]=[
 {fromKm:0,toKm:.1,seconds:10,speedKmh:36,energyMultiplier:1.1,weather:{snapshotId:'w0',fromSecond:0,toSecond:10,speedMultiplier:1,fatigueMultiplier:1}},
 {fromKm:.1,toKm:.2,seconds:10,speedKmh:36,energyMultiplier:1,weather:{snapshotId:'w1',fromSecond:10,toSecond:20,speedMultiplier:1,fatigueMultiplier:1}},
]
const weather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:20,minimumTemperatureC:20,maximumTemperatureC:20,windSpeedKmh:30,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:90},
 courseBearingSegments:[{fromKm:0,toKm:.1,courseBearingDegrees:0},{fromKm:.1,toKm:1,courseBearingDegrees:90}]}
const schedule={'w0#0':.96,'w1#1':1}
const workload={currentEnergy:50,baseSpeedKmh:36,gradientPercent:0,stamina:70,resistance:70,recovery:50}
const charged=calculateCourseWindEnergy(workload,slices,.9,schedule,weather)
const unsheltered=calculateCourseWindEnergy(workload,slices,.9,undefined,weather)
assert.ok(Math.abs(charged.rows[0].uncappedCost-unsheltered.rows[0].uncappedCost*.96)<1e-12)
assert.ok(Math.abs(charged.rows[1].uncappedCost-unsheltered.rows[1].uncappedCost)<1e-12)
assert.equal('shelterMultiplier'in charged.rows[0],false,'canonical legacy row contract stays unchanged; echelon factors live in the opt-in receipt')
assert.throws(()=>calculateCourseWindEnergy(workload,slices,.9,{'w0#0':.96},weather),/missing or invalid exact-slice/)
const uncapped=calculateCourseWindEnergy(workload,slices,.9,undefined,weather)
assert.equal(uncapped.rows.some(row=>'shelterMultiplier'in row),false,'legacy energy row shape remains unchanged without echelon opt-in')
console.log('PASS 2/4 chronological shelter debit, dynamic snapshot and bearing keys, supply-once, missing-schedule refusal and legacy shape')

function stage(width:number):CrosswindEchelonStageEvidence{
 const teamIds=[uid(1),uid(2)]
 const stageRiders=Array.from({length:12},(_,i)=>({riderId:uid(200+i),teamId:teamIds[i<6?0:1],riderName:`Synthetic ${i}`,
  teamName:i<6?'Synthetic North':'Synthetic South',role:i%6===0?'captain' as const:'domestique' as const,
  attributes:{flat:80,climbing:70,sprint:70,acceleration:70,stamina:i<4?40:i<8?60:80,resistance:75,recovery:75,
   teamwork:75,timeTrial:70,raceIq:70}}))
 const distance=8
 const input:StageInput={raceId:uid(10),stageId:uid(11),stageName:'043BG synthetic physical echelon',stageFormat:'road_race',distanceKm:distance,
  seed:'043BG-fixed-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:36,maximumSpeedKmh:60},
  teams:teamIds.map(teamId=>{const members=stageRiders.filter(r=>r.teamId===teamId);return {teamId,teamName:members[0].teamName,
   captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}}),riders:stageRiders,
  profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:distance,elevationMetres:100}],orders:[]}
 const opening:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
  averageTemperatureC:20,minimumTemperatureC:20,maximumTemperatureC:20,windSpeedKmh:35,precipitationMm:0,hostCity:null,countryCode:null,
  directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:90},
  courseBearingSegments:[{fromKm:0,toKm:4,courseBearingDegrees:0},{fromKm:4,toKm:distance,courseBearingDegrees:45}]}
 const interval={id:'sidewind-right',fromSecond:0,condition:'clear' as const,windSpeedKmh:35,windFromDegrees:90,averageTemperatureC:20,precipitationMm:0}
 const intervals=[interval,{...interval,id:'sidewind-left',fromSecond:120,windFromDegrees:270},{...interval,id:'calm',fromSecond:240,windSpeedKmh:0,windFromDegrees:0}]
 const crosswind={...DEFAULT_CROSSWIND_REVIEW_POLICY,requiredExposureSeconds:90,minimumCapabilityGap:1,minimumPaceDeficitKmh:0}
 return {provenance:'synthetic_review_fixture',input,openingWeather:opening,intervals,supply:Object.fromEntries(stageRiders.map(r=>[r.riderId,1])),
  policy:crosswind,echelon:{roadWidthSegments:[{fromKm:0,toKm:distance,widthMeters:width}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY,
   rotationDurationSeconds:60,maximumShelteredRows:1}}}
}
const narrow=stage(.75),wide=stage(12)
const run=(e:CrosswindEchelonStageEvidence)=>reviewCrosswindEchelonStage(e,carryoverDigest(e))
assert.throws(()=>reviewCrosswindEchelonStage({...narrow,echelon:null} as never,carryoverDigest(narrow)),/explicit valid echelon configuration/)
assert.throws(()=>reviewCrosswindEchelonStage({...narrow,echelon:undefined} as never,carryoverDigest(narrow)),/explicit valid echelon configuration/)
assert.throws(()=>reviewCrosswindEchelonStage({...narrow,echelon:[]} as never,carryoverDigest(narrow)),/explicit valid echelon configuration/)
const narrowRace=run(narrow),wideRace=run(wide)
assert.equal(narrowRace.classification.length,12);assert.equal(wideRace.classification.length,12)
const echelonSplits=narrowRace.events.filter(event=>event.kind==='crosswind_separation')
assert.ok(echelonSplits.length>0,'width-limited exposed riders should separate through the accepted physical crosswind rule')
assert.ok(narrowRace.ticks.some(t=>t.state.groups.peloton_main.distanceKm>
 (t.state.groups.crosswind_drop_0001?.distanceKm??t.state.groups.peloton_main.distanceKm)),
 'separated riders must develop an actual movement gap after split')
assert.ok(narrowRace.echelonTicks.length>3&&narrowRace.echelonTicks.some(t=>t.rotationEvents.some(e=>e.reason==='scheduled')))
assert.ok(narrowRace.echelonTicks.some(t=>t.rotationEvents.some(e=>e.eligibilityChanged)),
 'energy-driven eligibility changes must be explicitly witnessed as rotation events')
assert.ok(narrowRace.echelonTicks.every(t=>t.rotationEvents.every(e=>e.reason!=='scheduled'||e.scheduledRotation)),
 'scheduled rotation events must be marked at an actual rotation boundary')
const priorFronts=new Map<string,{ordinal:number;front:string;members:string;eligible:string}>()
for(const tick of narrowRace.echelonTicks){
 for(const [groupId,first] of [...new Map(tick.formations.map(row=>[row.groupId,row])).entries()]){
  const current={ordinal:first.formation.rotationOrdinal,front:first.formation.frontRiderId,
   members:first.formation.positions.map(p=>p.riderId).sort().join(','),eligible:first.formation.eligibleRiderIds.join(',')}
  const previous=priorFronts.get(groupId)
  if(previous&&previous.ordinal===current.ordinal){
   const event=tick.rotationEvents.find(candidate=>candidate.groupId===groupId)
   if(previous.members===current.members&&previous.eligible===current.eligible)
    assert.equal(current.front,previous.front,'front selection cannot change between boundaries while membership and eligibility remain stable')
   if(previous.members!==current.members)assert.ok(event?.membershipChanged,'membership-driven front reassignment must be witnessed')
   if(previous.eligible!==current.eligible)assert.ok(event?.eligibilityChanged,'eligibility-driven front reassignment must be witnessed')
  }
  priorFronts.set(groupId,current)
 }
}
const rotationFronts=narrowRace.echelonTicks.flatMap(t=>t.rotationEvents.filter(e=>e.reason==='scheduled').map(e=>e.frontRiderId))
assert.ok(new Set(rotationFronts).size>1,'eligible front duty must rotate instead of remaining fixed')
assert.ok(narrowRace.echelonTicks.some(t=>t.formations.some(f=>f.formation.windSide==='right')))
assert.ok(narrowRace.echelonTicks.some(t=>t.formations.some(f=>f.formation.windSide==='left')))
assert.ok(narrowRace.echelonTicks.some(t=>t.formations.some(f=>f.formation.positions.some(p=>p.kind==='echelon_gutter'))))
assert.ok(wideRace.echelonTicks.some(t=>t.formations.some(f=>f.formation.positions.some(p=>p.kind==='echelon_sheltered'))),
 'wide-road crosswind geometry must produce actual leeward shelter assignments')
assert.ok(narrowRace.echelonTicks.every(t=>t.formations.every(f=>new Set(f.formation.positions.map(p=>p.riderId)).size===f.formation.positions.length)))
assert.ok(narrowRace.echelonTicks.some(t=>t.exposureByRider?.some(r=>r.trail.some(w=>w.positionKind==='echelon_gutter'&&w.exposureRate===1))))
assert.ok(wideRace.echelonTicks.some(t=>t.exposureByRider?.some(r=>r.trail.some(w=>w.positionKind==='echelon_sheltered'&&w.exposureRate!==undefined&&w.exposureRate<1))))
const narrowAt90=narrowRace.echelonTicks.find(t=>t.raceSecond===90)!,wideAt90=wideRace.echelonTicks.find(t=>t.raceSecond===90)!
const totalExposure=(tick:typeof narrowAt90)=>tick.exposureByRider!.reduce((sum,row)=>sum+row.cumulativeExposureSeconds,0)
assert.ok(totalExposure(wideAt90)<totalExposure(narrowAt90),'wider road should reduce accumulated exposed rider-seconds under matched inputs')
assert.ok(echelonSplits.every(event=>event.kind!=='crosswind_separation'||event.crosswindSlices.every(w=>w.positionKind&&w.courseSegmentIndex!==undefined&&w.lateralFromRightKmh!==undefined)))
assert.ok(narrowRace.echelonTicks.some(t=>t.formations.some(f=>f.groupId==='crosswind_drop_0001')),
 'newly separated riders must be reassigned into an independently witnessed group formation')
assert.ok(narrowRace.events.some(event=>event.kind==='crosswind_physical_rejoin')||
 new Set(narrowRace.classification.map(r=>r.elapsedSeconds)).size>1,'race must show an actual rejoin or trailing finish after separation')
assert.ok(wideRace.ticks.every(t=>t.energy.every(row=>row.energyCost>=0)))
for(const [tickIndex,tick] of narrowRace.ticks.entries()){
 const previous=tickIndex?narrowRace.ticks[tickIndex-1].state:undefined
 for(const group of tick.exactCourseWind!.groups)for(const rider of group.riders){
  const witness=narrowRace.echelonTicks[tickIndex].energyByRider!.find(row=>row.riderId===rider.riderId)!
  assert.equal(witness.slices.length,rider.rows.length,'each actual course-weather slice must have one shelter witness')
  const independentlySummed=witness.slices.reduce((sum,row)=>sum+row.grossCost*row.efficiencyMultiplier*row.weatherAndWindEnergyMultiplier*
   row.supplyMultiplier*row.shelterEnergyMultiplier,0)
  assert.ok(Math.abs(independentlySummed-witness.uncappedCost)<1e-8&&Math.abs(witness.uncappedCost-rider.uncappedCost)<1e-8,
   'shelter and supply must enter the canonical uncapped slice sum exactly once')
  const application=tick.energy.find(row=>row.riderId===rider.riderId)!
  const beforeEnergy=previous?.riders[rider.riderId].energy??100
  assert.equal(witness.reserveBefore,beforeEnergy)
  assert.equal(witness.energyDebit,application.energyCost)
  assert.equal(witness.reserveAfter,application.nextEnergy)
  assert.ok(Math.abs(application.energyCost-Math.min(beforeEnergy,independentlySummed))<1e-8,
   'reserve cap must be applied once after the full tick slice sum')
 }
}
assert.equal(verifyCrosswindEchelonReceipt(narrow,carryoverDigest(narrow),narrowRace),true)
assert.deepEqual(run(narrow),narrowRace)
assert.throws(()=>verifyCrosswindEchelonReceipt(narrow,carryoverDigest(narrow),{...narrowRace,echelonTicks:[]}),/receipt differs/)
const reordered={...narrow,input:{...narrow.input,riders:narrow.input.riders.slice().reverse()}}
assert.deepEqual(run(reordered).classification,narrowRace.classification)
assert.equal(narrowRace.official,false);assert.equal(narrowRace.hostedWriteAllowed,false);assert.equal(narrowRace.accountingAllowed,false)
assert.ok(narrowRace.echelonTicks.every(t=>t.roadWidthBoundary==='tick_start'&&t.weatherBoundary==='exact_snapshot'))
const changingWidth=stage(3)
changingWidth.echelon.roadWidthSegments=[{fromKm:0,toKm:4,widthMeters:.75},{fromKm:4,toKm:8,widthMeters:12}]
const changingWidthRace=run(changingWidth)
const witnessedWidths=new Set<number>()
for(const tick of changingWidthRace.echelonTicks)for(const row of tick.formations){
 const expected=changingWidth.echelon.roadWidthSegments.find(segment=>row.groupStartKm>=segment.fromKm&&row.groupStartKm<segment.toKm)!
 assert.equal(row.formation.roadWidthMeters,expected.widthMeters,'road width changes only at a documented tick-start course position')
 witnessedWidths.add(row.formation.roadWidthMeters)
}
assert.ok(witnessedWidths.has(.75)&&witnessedWidths.has(12),'complete stage must witness both sides of a road-width transition')
console.log('PASS 3/4 physical stage weather-side transition, changing bearing, width-limited exposure, rotation, energy and rider conservation')

// Group 4: strict evidence and authority-boundary rejection.
assert.throws(()=>run({...narrow,echelon:{...narrow.echelon,roadWidthSegments:[{fromKm:0,toKm:7,widthMeters:3}]}}),/road-width/)
assert.throws(()=>run({...narrow,echelon:{...narrow.echelon,policy:{...narrow.echelon.policy,protectedCrosswindEnergyMultiplier:1.2}}}),/policy/)
assert.throws(()=>reviewCrosswindEchelonStage(narrow,'0'.repeat(64)),/frozen synthetic/)
console.log('PASS 4/4 replay integrity, deterministic order, tamper detection, invalid evidence and offline authority guards')
console.log('PASS 4/4 043BG physical echelon acceptance groups; policy is synthetic and uncalibrated')
