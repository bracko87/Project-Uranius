import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,
 auditCombinedFullScaleReceipt,runCombinedFullScalePhysicalStage,
 type CombinedFullScaleEvidence} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'

const uid=(n:number)=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
const riderRows:StageInput['riders']=Array.from({length:24},(_,i)=>{
 const tier=Math.floor(i/8),base=[30,50,100][tier],climbing=[95,100,20][tier],riderId=uid(100+i),teamId=uid(20+i%2)
 return {riderId,teamId,riderName:`Chain fixture rider ${i+1}`,teamName:`Chain fixture team ${i%2+1}`,role:'domestique',
  condition:{startingEnergy:85,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
  attributes:{flat:base,sprint:base,climbing,stamina:base,resistance:base,recovery:75,acceleration:70,teamwork:70,timeTrial:70,raceIq:base}}
})
const teams=[0,1].map(index=>{const riders=riderRows.filter(row=>row.teamId===uid(20+index));return {teamId:uid(20+index),teamName:`Chain fixture team ${index+1}`,
 captainRiderId:riders[0].riderId,riderIds:riders.map(row=>row.riderId)}})
const stage:StageInput={raceId:uid(1),stageId:uid(2),stageName:'BK6 one-candidate sequential contact',stageFormat:'road_race',distanceKm:6,
 seed:'bk6-sequential-single-candidate-v1',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams,riders:riderRows,orders:[],profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:.7,elevationMetres:100},
  {kilometre:6,elevationMetres:420}]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:6,courseBearingDegrees:0}]}
const evidence:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',
 topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,openingWeather,
 weatherIntervals:[{id:'calm',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:.7,surface:'severe_cobble'},{fromKm:.7,toKm:6,surface:'asphalt'}],
 roadGeometry:[{fromKm:0,toKm:6,cornerRadiusMeters:null}],wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],
 descendingCapabilities:riderRows.map(row=>({riderId:row.riderId,score:75})),supply:Object.fromEntries(riderRows.map(row=>[row.riderId,1])),
 policy:COMBINED_CROSSWIND_ECHELON_POLICY,crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:6,widthMeters:8}],policy:DEFAULT_ECHELON_REVIEW_POLICY}}

// Freeze and validate the one admitted candidate before invoking the runner.
assert.equal(evidence.stage.riders.length,24)
assert.equal(evidence.stage.distanceKm,6)
assert.deepEqual(evidence.stage.riders.map(r=>r.attributes.climbing).filter((v,i)=>i%8===0),[95,100,20])
assert.deepEqual(evidence.materialSegments.map(s=>[s.fromKm,s.toKm]),[[0,.7],[.7,6]])
assert.deepEqual(evidence.weatherIntervals.map(w=>w.fromSecond),[0])

const started=performance.now(),receipt=runCombinedFullScalePhysicalStage(evidence),generationMs=performance.now()-started
const splitEvents=receipt.ticks.flatMap(tick=>tick.separations),contacts=receipt.ticks.flatMap(tick=>tick.contacts)
const chainTicks=receipt.ticks.filter(tick=>tick.contacts.length===2)
assert.equal(receipt.classification.length,24,'the public runner must return the complete synthetic classification')
console.log(`INFO BK6 one-candidate race: riders=${receipt.classification.length} splits=${splitEvents.length} contacts=${contacts.length} chainedTicks=${chainTicks.length} generation=${generationMs.toFixed(1)}ms`)
for(const tick of receipt.ticks.filter(row=>row.contacts.length)){
 console.log(`INFO BK6 contacts tick=${tick.raceSecond}-${tick.raceSecond+tick.elapsedSeconds}s ${tick.contacts.map(c=>`${c.followerGroupId}->${c.targetGroupId}@${c.atSecond.toFixed(6)}s/${c.atKm.toFixed(6)}km`).join(' ; ')}`)
 for(const row of tick.groups)console.log(`INFO BK6 group ${row.groupId} members=${row.riderIds.length} time=${row.fromSecond}-${row.toSecond}s distance=${row.fromKm.toFixed(6)}-${row.toKm.toFixed(6)}km target=${row.pursuitTargetGroupId??'none'} speed=${row.slices.map(s=>s.speedKmh.toFixed(3)).join(',')}`)
}
if(!chainTicks.length){
 const auditStarted=performance.now();assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true);const auditMs=performance.now()-auditStarted
 for(const split of splitEvents)console.log(`INFO BK6 split ${split.sourceGroupId}->${split.droppedGroupId} at=${split.raceSecond}s/${split.kilometre.toFixed(6)}km riders=${split.riderIds.length}`)
 const lastThreeGroupTicks=receipt.ticks.filter(tick=>tick.groups.filter((row:any)=>Math.abs(row.fromSecond-tick.raceSecond)<1e-8).length>=3).slice(-3)
 for(const tick of lastThreeGroupTicks){
  const openings=tick.groups.filter((row:any)=>Math.abs(row.fromSecond-tick.raceSecond)<1e-8)
  for(const row of openings){
   const target=openings.find((candidate:any)=>candidate.groupId===row.pursuitTargetGroupId),meanSpeed=row.slices.length?
    row.slices.reduce((sum:number,slice:any)=>sum+slice.speedKmh*slice.seconds,0)/row.slices.reduce((sum:number,slice:any)=>sum+slice.seconds,0):0
   const tierCounts=[0,0,0];for(const id of row.riderIds){const index=Number(id.slice(-12))-100;tierCounts[Math.floor(index/8)]++}
   console.log(`INFO BK6 final physical gap tick=${tick.raceSecond}-${tick.raceSecond+tick.elapsedSeconds}s group=${row.groupId} tiers=${tierCounts.join('/')} pos=${row.fromKm.toFixed(9)}-${row.toKm.toFixed(9)}km meanSpeed=${meanSpeed.toFixed(9)}kmh target=${row.pursuitTargetGroupId??'none'} targetStartKm=${target?.fromKm??'n/a'} gapAtOpening=${target?(target.fromKm-row.fromKm).toFixed(9):'n/a'} eligibility=${JSON.stringify(row.pursuitEligibility??null)}`)
  }
 }
 console.log(`BLOCKED: the sole frozen candidate did not produce two contacts in one tick; standard independent audit and replay passed in ${auditMs.toFixed(1)}ms. No additional candidates will be tried.`)
 assert.equal(splitEvents.length,2,'the fixed fixture must naturally form its two nested splits')
 assert.equal(contacts.length,0,'the documented fixture is a negative contact candidate, not a fabricated chain')
}else{
 throw new Error('the single frozen candidate unexpectedly produced a contact chain; sequential integration remains closed pending separate review')
}
