import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,
 auditCombinedFullScaleReceipt,runCombinedFullScalePhysicalStage,type CombinedFullScaleEvidence} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'

const uid=(n:number)=>'6b6b6000-0000-4000-8000-'+String(n).padStart(12,'0')
const cohorts=[
 {count:4,name:'A-flat-fast-cobble-weak',attributes:{flat:100,sprint:0,climbing:100,stamina:0,resistance:0,recovery:100,
  acceleration:100,teamwork:70,timeTrial:100,raceIq:0},descending:100},
 {count:4,name:'B-intermediate-cobble',attributes:{flat:50,sprint:50,climbing:50,stamina:50,resistance:50,recovery:70,
  acceleration:70,teamwork:70,timeTrial:50,raceIq:83.33333333333333},descending:60},
 {count:16,name:'C-cobble-strong-descent-limited',attributes:{flat:80,sprint:100,climbing:20,stamina:100,resistance:100,recovery:70,
  acceleration:70,teamwork:70,timeTrial:20,raceIq:100},descending:0},
] as const
const riders:StageInput['riders'][number][]=[]
const cohortIds:string[][]=[]
for(const [cohortIndex,cohort] of cohorts.entries()){
 const ids:string[]=[]
 for(let i=0;i<cohort.count;i++){
  const riderId=uid(100+cohortIndex*100+i);ids.push(riderId)
  riders.push({riderId,teamId:uid(10+cohortIndex),riderName:`Synthetic ${cohort.name} ${i+1}`,teamName:`Synthetic ${cohort.name}`,
   role:'domestique',condition:{startingEnergy:95,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit'},attributes:cohort.attributes})
 }
 cohortIds.push(ids)
}
const teams=cohorts.map((cohort,index)=>({teamId:uid(10+index),teamName:`Synthetic ${cohort.name}`,captainRiderId:cohortIds[index][0],riderIds:cohortIds[index]}))
const distanceKm=6
const stage:StageInput={raceId:uid(1),stageId:uid(2),stageName:'Fixed natural BK6 sequential contact feasibility fixture',stageFormat:'road_race',distanceKm,
 seed:'bk6-natural-sequential-fixed-v1',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,
  minimumSpeedKmh:10,maximumSpeedKmh:70},teams,riders,orders:[],
 profilePoints:[{kilometre:0,elevationMetres:1000},{kilometre:.8,elevationMetres:1000},
  {kilometre:1,elevationMetres:960},{kilometre:distanceKm,elevationMetres:960}]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:distanceKm,courseBearingDegrees:0}]}
const evidence:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',
 topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,openingWeather,
 weatherIntervals:[{id:'dry-cobble-opening',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'rain-at-downhill',fromSecond:90,condition:'rain',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:12,precipitationMm:5}],
 materialSegments:[{fromKm:0,toKm:.8,surface:'severe_cobble'},{fromKm:.8,toKm:distanceKm,surface:'asphalt'}],
 roadGeometry:[{fromKm:0,toKm:.8,cornerRadiusMeters:null},{fromKm:.8,toKm:distanceKm,cornerRadiusMeters:5}],
 wetnessIntervals:[{id:'dry-opening',fromSecond:0,surface:'dry'},{id:'wet-downhill',fromSecond:90,surface:'wet'}],
 descendingCapabilities:riders.map((r,index)=>({riderId:r.riderId,score:cohorts.find((_,c)=>cohortIds[c].includes(r.riderId))!.descending})),
 supply:Object.fromEntries(riders.map(r=>[r.riderId,1])),policy:COMBINED_CROSSWIND_ECHELON_POLICY,
 crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:distanceKm,widthMeters:8}],policy:DEFAULT_ECHELON_REVIEW_POLICY}}

assert.equal(riders.length,24)
const start=performance.now(),receipt=runCombinedFullScalePhysicalStage(evidence),generationMs=performance.now()-start
const contacts=receipt.ticks.flatMap(tick=>tick.contacts.map((contact:any)=>({tickSecond:tick.raceSecond,contact})))
const chainedTick=receipt.ticks.find(tick=>tick.contacts.length>=2&&tick.contacts.some((contact:any)=>
 tick.contacts.some((later:any)=>later!==contact&&(later.followerGroupId===contact.mergedGroupId||later.targetGroupId===contact.mergedGroupId))))
console.log(`NATURAL BK6 fixed candidate: generation=${generationMs.toFixed(1)}ms ticks=${receipt.ticks.length} splits=${receipt.ticks.flatMap(t=>t.separations).length} contacts=${contacts.length} sameTickChains=${chainedTick?.contacts.length??0}`)
for(const tick of receipt.ticks.filter(row=>row.separations.length||row.contacts.length)){
 console.log(`TICK ${tick.raceSecond}-${tick.raceSecond+tick.elapsedSeconds}s splits=${tick.separations.map((x:any)=>`${x.sourceGroupId}->${x.droppedGroupId} ${x.trigger} ${x.raceSecond}s/${x.kilometre.toFixed(6)}km`).join(';')} contacts=${tick.contacts.map((x:any)=>`${x.followerGroupId}->${x.targetGroupId} ${x.atSecond.toFixed(6)}s/${x.atKm.toFixed(6)}km`).join(';')}`)
 for(const group of tick.groups){
  const end=group.slices.at(-1),startSlice=group.slices[0]
  console.log(`GROUP ${group.groupId} members=${group.riderIds.length} ${group.riderIds[0]}..${group.riderIds.at(-1)} target=${group.pursuitTargetGroupId??'none'} eligibility=${JSON.stringify(group.pursuitEligibility??null)} interval=${group.fromSecond}-${group.toSecond}s km=${group.fromKm.toFixed(6)}-${group.toKm.toFixed(6)} pace=${startSlice?.speedKmh.toFixed(4)}..${end?.speedKmh.toFixed(4)}kmh finish=${group.finished}`)
 }
}
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true,'ordinary full-stage independent audit and mandatory replay must pass')
assert.equal(receipt.classification.length,24)
assert.equal(chainedTick,undefined,'the fixed candidate did not establish a natural same-tick chained contact')
if(!chainedTick){
 assert.equal(receipt.classification.length,24)
 assert.equal(contacts.length,1,'fixed candidate evidence should preserve its single real A-to-B physical contact')
 const first=contacts[0],tick=receipt.ticks.find(row=>row.raceSecond===first.tickSecond)!,merged=tick.groups.find(row=>row.groupId===first.contact.mergedGroupId)!,
  target=tick.groups.find(row=>row.groupId===merged.pursuitTargetGroupId)!,follower=tick.groups.find(row=>row.groupId===first.contact.followerGroupId)
 const positionAt=(row:any,second:number)=>{
  if(second<=row.fromSecond)return row.fromKm
  for(const slice of row.slices){const from=slice.weather.fromSecond,to=slice.weather.toSecond
   if(second<=to+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,Math.min(slice.seconds,second-from))/3600}
  return row.toKm
 }
 const speedAt=(row:any,second:number)=>row.slices.find((slice:any)=>second>=slice.weather.fromSecond-1e-9&&second<=slice.weather.toSecond+1e-9)?.speedKmh
 const targetAtContact=positionAt(target,first.contact.atSecond),targetSpeed=speedAt(target,first.contact.atSecond),mergedSpeed=speedAt(merged,first.contact.atSecond+1e-5)
 assert.ok(Number.isFinite(targetAtContact)&&Number.isFinite(targetSpeed)&&Number.isFinite(mergedSpeed))
 const nextProfileBoundary=stage.profilePoints.find(point=>point.kilometre>first.contact.atKm)!.kilometre,
  wetDownhillKm=Math.max(0,nextProfileBoundary-targetAtContact),secondsBeforeTerrainChange=wetDownhillKm/(targetSpeed/3600),
  maximumClosingKm=(mergedSpeed-targetSpeed)*secondsBeforeTerrainChange/3600,
  residualGapAtFlat=Math.max(0,targetAtContact-first.contact.atKm-maximumClosingKm),
  flatSpeeds=[merged.groupId,'g0'].map(groupId=>{const slice=receipt.ticks.flatMap(tick=>tick.groups)
   .filter(group=>group.groupId===groupId).flatMap(group=>group.slices).find((item:any)=>item.fromKm>=nextProfileBoundary-1e-9)
   return {groupId,firstSpeedAfterBoundaryKmh:slice?.speedKmh??null}})
 console.log(`BLOCKED NATURAL SECOND CONTACT: first=${first.contact.atSecond.toFixed(6)}s/${first.contact.atKm.toFixed(6)}km; target=${merged.pursuitTargetGroupId};`+
  ` targetPositionAtContact=${targetAtContact.toFixed(6)}km; gapAfterFirst=${(targetAtContact-first.contact.atKm).toFixed(6)}km;`+
  ` mergedSpeed=${mergedSpeed.toFixed(4)}kmh targetSpeed=${targetSpeed.toFixed(4)}kmh closing=${(mergedSpeed-targetSpeed).toFixed(4)}kmh;`+
  ` nextTerrainBoundary=${nextProfileBoundary.toFixed(3)}km availableDownhill=${wetDownhillKm.toFixed(6)}km/`+
  `${secondsBeforeTerrainChange.toFixed(3)}s maximumGapClosure=${maximumClosingKm.toFixed(6)}km residualAtFlat=${residualGapAtFlat.toFixed(6)}km;`+
  ` laterFlatSpeeds=${JSON.stringify(flatSpeeds)}; followerEligibility=${JSON.stringify(follower?.pursuitEligibility??null)}`)
 console.log('The single fixed natural candidate formed the A→B→C ancestry and A physically caught B, but AB did not reach C in that tick; no additional candidate was attempted. The public sequential gate remains fail-closed.')
}
