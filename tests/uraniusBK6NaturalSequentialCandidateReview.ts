import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,
 auditCombinedFullScaleReceipt,runCombinedFullScalePhysicalStage,solveCombinedGroupContactSeconds,type CombinedFullScaleEvidence} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {createCanonicalHashedValue} from '../src/race-engine/simulation/canonicalSerialization'

const uid=(n:number)=>'6b6b6000-0000-4000-8000-'+String(n).padStart(12,'0')
const rehashFullScale=(r:any)=>{
 const digest={receiptVersion:r.receiptVersion,evidenceSha256:r.evidenceSha256,physicalMode:r.physicalMode,ticks:r.ticks,
  classification:r.classification,classificationSha256:r.classificationSha256,terminalEnergy:r.terminalEnergy,echelonTicks:r.echelonTicks,
  ...(r.physicalMode==='bk4'?{incidentEvents:r.incidentEvents,equipmentAdjustments:r.equipmentAdjustments}:{}),
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
 r.hash=createCanonicalHashedValue(digest).hash;return r
}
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
for(const tick of receipt.ticks.filter(row=>row.raceSecond>=30&&row.raceSecond<120)){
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
  const first=contacts[0],tick=receipt.ticks.find((row:any)=>row.raceSecond===first.tickSecond)!,merged=tick.groups.find((row:any)=>row.groupId===first.contact.mergedGroupId)!,
   target=tick.groups.find((row:any)=>row.groupId===merged.pursuitTargetGroupId)!,follower=tick.groups.find((row:any)=>row.groupId===first.contact.followerGroupId)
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
 console.log('The preserved base candidate is the negative sequential-contact control: A caught B, but AB did not reach C in that tick. Derived early-compression variants are reported separately. The public sequential gate remains fail-closed.')
}

// Derived candidate 1/3: preserve the mass-start roster, cobble split inputs,
// normal tick size and race geometry scale. Move a short downhill wet corner
// immediately after the first split, followed by a steep climb, to test whether
// the rear A cohort's higher descending capability can compress the gaps while
// B and C are still within the constrained sector.
const earlyCornerEvidence:CombinedFullScaleEvidence={...evidence,
 stage:{...stage,stageName:'Early wet-corner gap-compression candidate 1',
  profilePoints:[{kilometre:0,elevationMetres:1000},{kilometre:.27,elevationMetres:1000},
   {kilometre:.38,elevationMetres:989},{kilometre:.55,elevationMetres:1014.5},
   {kilometre:distanceKm,elevationMetres:1014.5}]},
 weatherIntervals:[{id:'dry-opening',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'rain-at-early-corner',fromSecond:30,condition:'rain',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:12,precipitationMm:5}],
 materialSegments:[{fromKm:0,toKm:.8,surface:'severe_cobble'},{fromKm:.8,toKm:distanceKm,surface:'asphalt'}],
 roadGeometry:[{fromKm:0,toKm:.27,cornerRadiusMeters:null},{fromKm:.27,toKm:.38,cornerRadiusMeters:5},
  {fromKm:.38,toKm:distanceKm,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry-opening',fromSecond:0,surface:'dry'},{id:'saturated-early-corner',fromSecond:30,surface:'saturated'}],
 descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:cohorts.find((_,c)=>cohortIds[c].includes(r.riderId))!.descending}))}
const candidateStart=performance.now(),candidateReceipt=runCombinedFullScalePhysicalStage(earlyCornerEvidence),candidateGenerationMs=performance.now()-candidateStart
const candidateContacts=candidateReceipt.ticks.flatMap(tick=>tick.contacts.map((contact:any)=>({tickSecond:tick.raceSecond,contact})))
const candidateSplits=candidateReceipt.ticks.flatMap(tick=>tick.separations)
const candidateChain=candidateReceipt.ticks.find(tick=>tick.contacts.length>=2&&tick.contacts.some((contact:any)=>
 tick.contacts.some((later:any)=>later!==contact&&(later.followerGroupId===contact.mergedGroupId||later.targetGroupId===contact.mergedGroupId))))
console.log(`DERIVED CANDIDATE 1/3: generation=${candidateGenerationMs.toFixed(1)}ms riders=${candidateReceipt.classification.length} ticks=${candidateReceipt.ticks.length} splits=${candidateSplits.length} contacts=${candidateContacts.length} sameTickChains=${candidateChain?.contacts.length??0}`)
for(const tick of candidateReceipt.ticks.filter(row=>row.raceSecond>=30&&row.raceSecond<120)){
 console.log(`CANDIDATE TICK ${tick.raceSecond}-${tick.raceSecond+tick.elapsedSeconds}s splits=${tick.separations.map((x:any)=>`${x.sourceGroupId}->${x.droppedGroupId} ${x.trigger} ${x.raceSecond}s/${x.kilometre.toFixed(6)}km`).join(';')} contacts=${tick.contacts.map((x:any)=>`${x.followerGroupId}->${x.targetGroupId} ${x.atSecond.toFixed(6)}s/${x.atKm.toFixed(6)}km`).join(';')}`)
 for(const group of tick.groups){const end=group.slices.at(-1),startSlice=group.slices[0]
  console.log(`CANDIDATE GROUP ${group.groupId} members=${group.riderIds.length} target=${group.pursuitTargetGroupId??'none'} eligibility=${JSON.stringify(group.pursuitEligibility??null)} interval=${group.fromSecond}-${group.toSecond}s km=${group.fromKm.toFixed(6)}-${group.toKm.toFixed(6)} pace=${startSlice?.speedKmh.toFixed(4)}..${end?.speedKmh.toFixed(4)}kmh finish=${group.finished}`)
 }
}
assert.equal(candidateReceipt.classification.length,24,'derived natural candidate must classify the complete mass-start roster')
assert.equal(candidateSplits[0].raceSecond,30,'candidate 1 retains the first natural cobble split at the original 30-second boundary')
assert.equal(candidateContacts.length,1,'candidate 1 must record the real post-separation catch')
assert.equal(candidateContacts[0].tickSecond,30,'the split and rejoin occur during the same physical tick')
assert.ok(candidateContacts[0].contact.atSecond>31,'contact must occur after the opening interval, not immediately at the equal-position split')
assert.equal(candidateChain,undefined,'candidate 1 must not claim a sequential contact chain')
 const reconnectTick=candidateReceipt.ticks.find((tick:any)=>tick.raceSecond===candidateContacts[0].tickSecond)!,reconnectEvent=candidateContacts[0].contact
 const openingFollower=reconnectTick.groups.find((group:any)=>group.groupId===reconnectEvent.followerGroupId)!,openingTarget=reconnectTick.groups.find((group:any)=>group.groupId===reconnectEvent.targetGroupId)!
assert.ok(openingFollower&&openingTarget,'contact participants must retain their pre-merge movement evidence')
assert.ok(Math.abs(openingFollower.fromKm-openingTarget.fromKm)<=1e-9,'both natural split groups start at the same physical position')
const physicalPositionAt=(group:any,second:number)=>{
 if(second<=group.fromSecond)return group.fromKm
 for(const slice of group.slices){const from=slice.weather.fromSecond,to=slice.weather.toSecond
  if(second<=to+1e-10)return slice.fromKm+slice.speedKmh*Math.max(0,Math.min(slice.seconds,second-from))/3600
 }
 return group.toKm
}
const assertGeneratedTargetOrder=(value:any,label:string)=>{
 for(const tick of value.ticks){
  for(const event of tick.contacts)assert.ok(event.atSecond>tick.raceSecond+1e-8,
   `${label} generator emitted an unsupported immediate contact at the tick opening`)
  for(const follower of tick.groups){
   const target=tick.groups.find((row:any)=>row.groupId===follower.pursuitTargetGroupId)
   if(!target)continue
   const overlapStart=Math.max(follower.fromSecond,target.fromSecond),overlapEnd=Math.min(follower.toSecond,target.toSecond)
   if(overlapEnd<=overlapStart)continue
   assert.ok(physicalPositionAt(follower,overlapStart)<=physicalPositionAt(target,overlapStart),
    `${label} generator emitted a receipt with an unsupported follower-ahead opening inversion at ${overlapStart}s`)
  }
 }
}
assertGeneratedTargetOrder(candidateReceipt,'natural rejoin candidate')
const separatedAtSecond=31,separationMetres=(physicalPositionAt(openingTarget,separatedAtSecond)-physicalPositionAt(openingFollower,separatedAtSecond))*1000
assert.ok(separationMetres>0,'the paths must first form a positive physical gap after their equal-position start')
assert.ok(physicalPositionAt(openingFollower,reconnectEvent.atSecond)>=physicalPositionAt(openingTarget,reconnectEvent.atSecond)-1e-9,
 'the follower must close the measured gap at the recorded physical contact')
assert.equal(auditCombinedFullScaleReceipt(earlyCornerEvidence,candidateReceipt),true,'natural rejoin must pass ordinary independent audit and mandatory replay')
const omittedNaturalRejoin=structuredClone(candidateReceipt) as any
const omittedContactTick=omittedNaturalRejoin.ticks.find((tick:any)=>tick.raceSecond===candidateContacts[0].tickSecond)
omittedContactTick.contacts.splice(0,1);rehashFullScale(omittedNaturalRejoin)
assert.throws(()=>auditCombinedFullScaleReceipt(earlyCornerEvidence,omittedNaturalRejoin),
 /contact|intersection|merged|chronology|replay|opening|group/i,
 'the independent audit must reconstruct and reject omission of the physically required natural rejoin after the receipt is rehashed')
console.log(`DERIVED CANDIDATE 1/3: separated=${separationMetres.toFixed(3)}m at ${separatedAtSecond}s; rejoined=${reconnectEvent.atSecond.toFixed(6)}s/${reconnectEvent.atKm.toFixed(6)}km; full independent audit/replay passed; subsequentSplits=${candidateSplits.length}`)
console.log('PASS equal-opening natural rejoin and rehashed omitted-contact rejection')

// Derived candidate 2/3: retain the base flat-to-split approach, but put the
// wet descent/corner and a short steep climb at the front group's observed
// 60-second position. The climb starts sooner than candidate 1, giving a real
// terrain-driven pace differential after the two cohorts have separated.
const transitionEvidence:CombinedFullScaleEvidence={...evidence,
 stage:{...stage,stageName:'Early wet-corner then climb candidate 2',
  profilePoints:[{kilometre:0,elevationMetres:1000},{kilometre:.55,elevationMetres:1000},
   {kilometre:.60,elevationMetres:995},{kilometre:.78,elevationMetres:1031},{kilometre:distanceKm,elevationMetres:1031}]},
 weatherIntervals:[{id:'dry-opening',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'rain-at-transition',fromSecond:30,condition:'rain',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:12,precipitationMm:5}],
 materialSegments:[{fromKm:0,toKm:.8,surface:'severe_cobble'},{fromKm:.8,toKm:distanceKm,surface:'asphalt'}],
 roadGeometry:[{fromKm:0,toKm:.55,cornerRadiusMeters:null},{fromKm:.55,toKm:.60,cornerRadiusMeters:25},
  {fromKm:.60,toKm:distanceKm,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry-opening',fromSecond:0,surface:'dry'},{id:'wet-transition',fromSecond:30,surface:'saturated'}],
 descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:cohorts.find((_,c)=>cohortIds[c].includes(r.riderId))!.descending}))}
const transitionStart=performance.now(),transitionReceipt=runCombinedFullScalePhysicalStage(transitionEvidence),transitionGenerationMs=performance.now()-transitionStart
const transitionContacts=transitionReceipt.ticks.flatMap(tick=>tick.contacts.map((contact:any)=>({tickSecond:tick.raceSecond,contact})))
const transitionSplits=transitionReceipt.ticks.flatMap(tick=>tick.separations)
const transitionChain=transitionReceipt.ticks.find(tick=>tick.contacts.length>=2&&tick.contacts.some((contact:any)=>
 tick.contacts.some((later:any)=>later!==contact&&(later.followerGroupId===contact.mergedGroupId||later.targetGroupId===contact.mergedGroupId))))
console.log(`DERIVED CANDIDATE 2/3: generation=${transitionGenerationMs.toFixed(1)}ms riders=${transitionReceipt.classification.length} ticks=${transitionReceipt.ticks.length} splits=${transitionSplits.length} contacts=${transitionContacts.length} sameTickChains=${transitionChain?.contacts.length??0}`)
for(const tick of transitionReceipt.ticks.filter(row=>row.raceSecond>=30&&row.raceSecond<120)){
 console.log(`CANDIDATE 2 TICK ${tick.raceSecond}-${tick.raceSecond+tick.elapsedSeconds}s splits=${tick.separations.map((x:any)=>`${x.sourceGroupId}->${x.droppedGroupId} ${x.trigger} ${x.raceSecond}s/${x.kilometre.toFixed(6)}km`).join(';')} contacts=${tick.contacts.map((x:any)=>`${x.followerGroupId}->${x.targetGroupId} ${x.atSecond.toFixed(6)}s/${x.atKm.toFixed(6)}km`).join(';')}`)
 for(const group of tick.groups){const end=group.slices.at(-1),startSlice=group.slices[0]
  console.log(`CANDIDATE 2 GROUP ${group.groupId} members=${group.riderIds.length} target=${group.pursuitTargetGroupId??'none'} eligibility=${JSON.stringify(group.pursuitEligibility??null)} interval=${group.fromSecond}-${group.toSecond}s km=${group.fromKm.toFixed(6)}-${group.toKm.toFixed(6)} pace=${startSlice?.speedKmh.toFixed(4)}..${end?.speedKmh.toFixed(4)}kmh finish=${group.finished}`)
 }
}
assert.equal(transitionReceipt.classification.length,24,'candidate 2 must classify the complete mass-start roster')
assert.equal(transitionSplits.length,2,'candidate 2 must preserve the two natural cobble separations')
let candidate2AuditError=''
try{assert.equal(auditCombinedFullScaleReceipt(transitionEvidence,transitionReceipt),true,'ordinary independent audit and mandatory replay')}
catch(error){candidate2AuditError=error instanceof Error?error.message:String(error)}
assert.equal(transitionContacts.length,0,'candidate 2 produced no physical contacts')
assert.equal(transitionChain,undefined,'candidate 2 produced no same-tick chain')
assert.equal(candidate2AuditError,'','candidate 2 must pass ordinary independent audit and mandatory replay')
assertGeneratedTargetOrder(transitionReceipt,'equal-opening no-rejoin candidate')
console.log(`DERIVED CANDIDATE 2/3: ${transitionChain?'same-tick chain observed':''}${candidate2AuditError?` audit/replay rejected: ${candidate2AuditError}`:transitionChain?' full independent audit/replay passed':' no same-tick chain; standard audit/replay passed'}`)

const transitionTick90=transitionReceipt.ticks.find((tick:any)=>tick.raceSecond===90)!,
 transitionA=transitionTick90.groups.find((row:any)=>row.groupId==='g0')!,
 transitionB=transitionTick90.groups.find((row:any)=>row.groupId==='g0:cobble:30')!,
 transitionC=transitionTick90.groups.find((row:any)=>row.groupId==='g0:cobble:30:cobble:60')!
const gapABAt90=(physicalPositionAt(transitionA,90)-physicalPositionAt(transitionB,90))*1000,
 gapBCAt90=(physicalPositionAt(transitionB,90)-physicalPositionAt(transitionC,90))*1000,
 bFrom90=physicalPositionAt(transitionB,120),cFrom90=physicalPositionAt(transitionC,120),
 gapBCAt120=(bFrom90-cFrom90)*1000
assert.ok(gapABAt90>0&&gapBCAt90>0&&gapBCAt120>gapBCAt90,
 'the preserved three-group reference must have ordered, non-contact paths before transition analysis')
console.log(`CANONICAL PRE-VARIANT TRAJECTORY: at 90s A-B=${gapABAt90.toFixed(3)}m; B-C=${gapBCAt90.toFixed(3)}m;`+
 ` over next 30s B-C becomes ${gapBCAt120.toFixed(3)}m. Required C-over-B average speed advantage to close opening gap in 30s=`+
 `${(gapBCAt90*3.6/30).toFixed(4)}km/h; required merged-BC-over-A advantage to close A-B gap in 30s=`+
 `${(gapABAt90*3.6/30).toFixed(4)}km/h before accounting for later first contact.`)
for(const row of [transitionA,transitionB,transitionC])console.log(`CANONICAL SECTOR PATH ${row.groupId}: `+
 row.slices.map((slice:any)=>`${slice.fromKm.toFixed(6)}-${slice.toKm.toFixed(6)}km@${slice.speedKmh.toFixed(4)}km/h`).join(' | '))

// Three fixed transition designs are derived from those measured gaps: keep
// both 30/60-second splits, then extend or delay the wet descent so the
// low-descending-capability lead cohort is constrained after three groups
// exist. No randomization, changed tick length or coefficient change is used.
const transitionVariants=[
 {name:'delayed wet descent after second split',points:[{kilometre:0,elevationMetres:1000},{kilometre:.55,elevationMetres:1000},
   {kilometre:.60,elevationMetres:995},{kilometre:.95,elevationMetres:960},{kilometre:distanceKm,elevationMetres:960}],
  roads:[{fromKm:0,toKm:.55,cornerRadiusMeters:null},{fromKm:.55,toKm:.60,cornerRadiusMeters:25},
   {fromKm:.60,toKm:.95,cornerRadiusMeters:5},{fromKm:.95,toKm:distanceKm,cornerRadiusMeters:null}]},
 {name:'later long descent after third-group opening',points:[{kilometre:0,elevationMetres:1000},{kilometre:.65,elevationMetres:1000},
   {kilometre:.95,elevationMetres:955},{kilometre:distanceKm,elevationMetres:955}],
  roads:[{fromKm:0,toKm:.65,cornerRadiusMeters:null},{fromKm:.65,toKm:.95,cornerRadiusMeters:5},
   {fromKm:.95,toKm:distanceKm,cornerRadiusMeters:null}]},
 {name:'longer steeper descent after natural splits',points:[{kilometre:0,elevationMetres:1000},{kilometre:.55,elevationMetres:1000},
   {kilometre:.58,elevationMetres:997},{kilometre:.95,elevationMetres:941.5},{kilometre:1.05,elevationMetres:961.5},
   {kilometre:distanceKm,elevationMetres:961.5}],
  roads:[{fromKm:0,toKm:.55,cornerRadiusMeters:null},{fromKm:.55,toKm:.58,cornerRadiusMeters:25},
   {fromKm:.58,toKm:.90,cornerRadiusMeters:5},{fromKm:.90,toKm:.95,cornerRadiusMeters:10},
   {fromKm:.95,toKm:distanceKm,cornerRadiusMeters:null}]}
] as const
assert.equal(transitionVariants.length,3,'the bounded route exploration may execute at most three fixed variants')
for(const variant of transitionVariants){
 for(let i=1;i<variant.points.length;i++)assert.ok(variant.points[i].kilometre>variant.points[i-1].kilometre,
  `${variant.name} course stations must be strictly ordered before simulation`)
 const variantEvidence:CombinedFullScaleEvidence={...transitionEvidence,
  stage:{...stage,stageName:`BK6 derived ${variant.name}`,profilePoints:[...variant.points]},
  roadGeometry:[...variant.roads]}
 const began=performance.now();let variantReceipt:any=null,variantFailure=''
 try{variantReceipt=runCombinedFullScalePhysicalStage(variantEvidence)}
 catch(error){variantFailure=error instanceof Error?error.message:String(error)}
 const elapsed=performance.now()-began
 if(variantFailure){
  console.log(`BOUNDED VARIANT ${variant.name}: generator stopped after ${elapsed.toFixed(1)}ms: ${variantFailure}`)
  continue
 }
 const splits=variantReceipt.ticks.flatMap((tick:any)=>tick.separations),contacts=variantReceipt.ticks.flatMap((tick:any)=>
  tick.contacts.map((contact:any)=>({tickSecond:tick.raceSecond,contact})))
 const chained=variantReceipt.ticks.find((tick:any)=>tick.contacts.length>=2&&tick.contacts.some((contact:any)=>
  tick.contacts.some((later:any)=>later!==contact&&(later.followerGroupId===contact.mergedGroupId||later.targetGroupId===contact.mergedGroupId))))
 assert.equal(variantReceipt.classification.length,24,`${variant.name} must classify the entire mass-start roster`)
 assert.equal(auditCombinedFullScaleReceipt(variantEvidence,variantReceipt),true,`${variant.name} must pass ordinary independent audit and replay`)
 assertGeneratedTargetOrder(variantReceipt,variant.name)
 const afterSecondSplit=contacts.filter(({contact}:any)=>contact.atSecond>60+1e-8),
  groupsBeforeContact=afterSecondSplit.length?variantReceipt.ticks.filter((tick:any)=>tick.raceSecond<afterSecondSplit[0].contact.atSecond)
   .flatMap((tick:any)=>tick.groups).some((row:any)=>row.groupId.includes(':cobble:60')):false
 const firstContactTick=contacts.length?variantReceipt.ticks.find((tick:any)=>tick.raceSecond===contacts[0].tickSecond):null,
  openingGroupCount=firstContactTick?.groups.filter((row:any)=>Math.abs(row.fromSecond-firstContactTick.raceSecond)<=1e-8).length??0
 let firstSuffixEvidence=''
 if(firstContactTick&&contacts.length){
  const first=contacts[0].contact,mergedRow=firstContactTick.groups.find((row:any)=>row.groupId===first.mergedGroupId),
   targetId=mergedRow?.pursuitTargetGroupId,targetRow=firstContactTick.groups.find((row:any)=>row.groupId===targetId),
   tickEnd=firstContactTick.raceSecond+firstContactTick.elapsedSeconds
  if(mergedRow&&targetRow&&first.atSecond<tickEnd){
   const gapAtContact=(physicalPositionAt(targetRow,first.atSecond)-first.atKm)*1000,
    gapAtEnd=(physicalPositionAt(targetRow,tickEnd)-physicalPositionAt(mergedRow,tickEnd))*1000,
    remaining=tickEnd-first.atSecond,meanClosureKmh=(gapAtContact-gapAtEnd)*3.6/remaining
   firstSuffixEvidence=`; first-merge-to-target=${targetId} gap=${gapAtContact.toFixed(3)}m at contact, `+
    `${gapAtEnd.toFixed(3)}m at tick end; remaining=${remaining.toFixed(3)}s; suffix mean closing=${meanClosureKmh.toFixed(3)}km/h`
  }
 }
 console.log(`BOUNDED VARIANT ${variant.name}: ${elapsed.toFixed(1)}ms; splits=${splits.map((x:any)=>`${x.raceSecond}s/${x.kilometre.toFixed(6)}km`).join(',')};`+
  ` contacts=${contacts.map(({tickSecond,contact}:any)=>`${tickSecond}s ${contact.followerGroupId}->${contact.targetGroupId} at ${contact.atSecond.toFixed(6)}s/${contact.atKm.toFixed(6)}km`).join(' | ')||'none'};`+
  ` post-second-split-contact=${afterSecondSplit.length>0}; groups-at-first-contact-tick-opening=${openingGroupCount}; chained=${!!chained}; split-group-evidence=${groupsBeforeContact};`+
  ` classification=24; independent-audit/replay=PASS${firstSuffixEvidence}`)
}

// Equal-position opening is valid only as an opening condition. The observed
// paths must first establish a real positive gap, and an event injected at
// that shared opening instant is not a physical intersection.
const equalOpeningTick=transitionReceipt.ticks.find((tick:any)=>{
 const openingRows=tick.groups.filter((row:any)=>Math.abs(row.fromSecond-tick.raceSecond)<=1e-10)
 return openingRows.some((follower:any)=>openingRows.some((target:any)=>target!==follower&&
  follower.pursuitTargetGroupId===target.groupId&&Math.abs(follower.fromKm-target.fromKm)<=1e-12))
})
assert.ok(equalOpeningTick,'candidate 2 must contain a naturally formed equal-position pursuit opening')
const equalOpeningRows=equalOpeningTick.groups.filter((row:any)=>Math.abs(row.fromSecond-equalOpeningTick.raceSecond)<=1e-10),
 equalFollower=equalOpeningRows.find((row:any)=>equalOpeningRows.some((target:any)=>target.groupId===row.pursuitTargetGroupId&&
  Math.abs(row.fromKm-target.fromKm)<=1e-12))!,equalTarget=equalOpeningRows.find((row:any)=>row.groupId===equalFollower.pursuitTargetGroupId)!
const equalOpeningGapAt=(second:number)=>physicalPositionAt(equalTarget,second)-physicalPositionAt(equalFollower,second)
assert.equal(equalFollower.fromKm,equalTarget.fromKm,'the no-rejoin control begins at exactly the same position')
assert.ok(equalOpeningGapAt(equalOpeningTick.raceSecond+1)>0&&
 equalOpeningGapAt(equalOpeningTick.raceSecond+equalOpeningTick.elapsedSeconds)>0,
 'the equal-opening no-rejoin control must physically separate and remain apart through the tick')
assert.equal(equalOpeningTick.contacts.length,0,'separation without intersection must not emit a contact')

const forgedImmediateContact=structuredClone(transitionReceipt) as any
const forgedTick=forgedImmediateContact.ticks.find((tick:any)=>tick.raceSecond===equalOpeningTick.raceSecond)!
const forgedFollower=forgedTick.groups.find((row:any)=>row.groupId===equalFollower.groupId)!,
 forgedTarget=forgedTick.groups.find((row:any)=>row.groupId===equalTarget.groupId)!
const forgedMembers=[...forgedFollower.riderIds,...forgedTarget.riderIds].sort(),forgedMergedId=`merge:${forgedTick.raceSecond}:${
 [forgedFollower.groupId,forgedTarget.groupId].sort().join(':')}`
forgedTick.contacts.push({atSecond:forgedTick.raceSecond,atKm:forgedFollower.fromKm,followerGroupId:forgedFollower.groupId,
 targetGroupId:forgedTarget.groupId,mergedGroupId:forgedMergedId,riderIds:forgedMembers,
 pursuitEligibility:forgedFollower.pursuitEligibility??null,
 contactKind:forgedFollower.pursuitEligibility?.eligible?'eligible_pursuit_rejoin':'incidental_physical_contact'})
rehashFullScale(forgedImmediateContact)
assert.throws(()=>auditCombinedFullScaleReceipt(transitionEvidence,forgedImmediateContact),
 /contact|intersection|merged|chronology|replay/i,
 'independent physical auditing must reject a rehashed contact inserted at the equal-position opening without positive movement')

const forgedOpeningInversion=structuredClone(transitionReceipt) as any
const inversionTick=forgedOpeningInversion.ticks.find((tick:any)=>tick.raceSecond===equalOpeningTick.raceSecond)!
const invertedRow=inversionTick.groups.find((row:any)=>row.groupId===equalFollower.groupId)!
invertedRow.fromKm=equalTarget.fromKm+1e-10;rehashFullScale(forgedOpeningInversion)
assert.throws(()=>auditCombinedFullScaleReceipt(transitionEvidence,forgedOpeningInversion),
 /position|opening|contact|movement|chronology|replay/i,
 'a rehashed sub-tolerance immediate position inversion cannot be accepted as a valid opening state')

const tickEndContact=solveCombinedGroupContactSeconds([{fromKm:0,speedKmh:36,seconds:.5},{fromKm:.005,speedKmh:36,seconds:.5}],
 [{fromKm:.006,speedKmh:14.4,seconds:.5},{fromKm:.008,speedKmh:14.4,seconds:.5}],1)
assert.equal(tickEndContact,1,'an actual intersection at the shared tick-end boundary remains valid')
assert.equal(solveCombinedGroupContactSeconds([{fromKm:0,speedKmh:36,seconds:1}],
 [{fromKm:.010000000001,speedKmh:0,seconds:1}],1),null,
 'a positive near miss at the tick boundary remains a non-contact')
console.log(`PASS equal-opening split without rejoin: tick=${equalOpeningTick.raceSecond}-${equalOpeningTick.raceSecond+equalOpeningTick.elapsedSeconds}s;`+
 `opening=${equalFollower.fromKm.toFixed(9)}km; ending gap=${(equalOpeningGapAt(equalOpeningTick.raceSecond+equalOpeningTick.elapsedSeconds)*1000).toFixed(3)}m;`+
 `immediate inversion/contact forgeries rejected; exact tick-end contact retained; near miss rejected`)
