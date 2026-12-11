import assert from 'node:assert/strict'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_GROUP_PURSUIT_POLICY,COMBINED_SURFACE_POLICY,
 auditCombinedCrosswindEchelonReceipt,runCombinedCrosswindEchelonPhysicalStage,verifyCombinedCrosswindEchelonReplay,
 type CombinedCrosswindEchelonEvidence} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {createCanonicalHashedValue} from '../src/race-engine/simulation/canonicalSerialization'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {reviewSportingClassification} from '../scripts/uranius-sporting-classification-review'
import {reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'

assert.ok(process.argv.slice(2).includes('--offline-only'))
assert.ok(process.argv.slice(2).every(x=>x==='--offline-only'||x==='--performance-benchmark'))
const uid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const teams=[uid(11),uid(12)]
const riders:StageInput['riders']=Array.from({length:24},(_,i)=>({riderId:uid(100+i),teamId:teams[Math.floor(i/12)],riderName:`Synthetic rider ${i+1}`,
 teamName:`Synthetic team ${Math.floor(i/12)+1}`,role:'domestique',condition:{startingEnergy:i<4?85:55,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
 attributes:{flat:i<4?35:82,sprint:i<4?34:78,climbing:i<4?98:38,stamina:i<4?55:74,resistance:i<4?58:75,recovery:i<4?76:72,
  acceleration:65,teamwork:i<4?62:78,timeTrial:68,raceIq:i<4?45:82}}))
const distance=8
const stage:StageInput={raceId:uid(1),stageId:uid(2),stageName:'043BK.3 synthetic crosswind echelon mountain',stageFormat:'road_race',distanceKm:distance,
 seed:'043BK3-crosswind-echelon-fixed-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:teams.map((teamId,index)=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:`Synthetic team ${index+1}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}}),
 riders,profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:1.5,elevationMetres:900},{kilometre:3,elevationMetres:925},
  {kilometre:5,elevationMetres:970},{kilometre:6,elevationMetres:940},{kilometre:distance,elevationMetres:940}],orders:[]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:30,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:90},
 courseBearingSegments:[{fromKm:0,toKm:2,courseBearingDegrees:0},{fromKm:2,toKm:4,courseBearingDegrees:90},{fromKm:4,toKm:distance,courseBearingDegrees:270}]}
const materialSegments:CombinedCrosswindEchelonEvidence['materialSegments']=[{fromKm:0,toKm:1,surface:'asphalt'},
 {fromKm:1,toKm:2,surface:'severe_cobble'},{fromKm:2,toKm:3.2,surface:'moderate_cobble'},{fromKm:3.2,toKm:distance,surface:'asphalt'}]
const roadGeometry:CombinedCrosswindEchelonEvidence['roadGeometry']=[{fromKm:0,toKm:2,cornerRadiusMeters:null},
 {fromKm:2,toKm:4,cornerRadiusMeters:22},{fromKm:4,toKm:distance,cornerRadiusMeters:null}]
const common={provenance:'synthetic_review_fixture' as const,stage,openingWeather,materialSegments,roadGeometry,
 descendingCapabilities:riders.map((r,i)=>({riderId:r.riderId,score:i<4?45:92})),supply:Object.fromEntries(riders.map((r,i)=>[r.riderId,.92+(i%5)*.02])),
 policy:COMBINED_CROSSWIND_ECHELON_POLICY,crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,minimumLateralWindKmh:18,
  requiredExposureSeconds:60,minimumCapabilityGap:8,minimumPaceDeficitKmh:.05,pursuitWindKmh:8,maximumActiveGroups:3},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:1.5,widthMeters:.75},{fromKm:1.5,toKm:3,widthMeters:6},
  {fromKm:3,toKm:5,widthMeters:10},{fromKm:5,toKm:distance,widthMeters:3}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY,
   rotationDurationSeconds:60,maximumShelteredRows:2}}}
const evidence:CombinedCrosswindEchelonEvidence={...common,mode:'043BK3_combined_crosswind_echelon_v1',weatherIntervals:[
 {id:'crosswind-start',fromSecond:0,condition:'clear',windSpeedKmh:30,windFromDegrees:90,averageTemperatureC:18,precipitationMm:0},
 {id:'rain-crosswind',fromSecond:90,condition:'rain',windSpeedKmh:28,windFromDegrees:90,averageTemperatureC:12,precipitationMm:4},
 {id:'weakening-wind',fromSecond:120,condition:'rain',windSpeedKmh:6,windFromDegrees:90,averageTemperatureC:12,precipitationMm:4},
 {id:'reversing-wind',fromSecond:180,condition:'rain',windSpeedKmh:22,windFromDegrees:270,averageTemperatureC:11,precipitationMm:2},
 {id:'calm-finish',fromSecond:240,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:17,precipitationMm:0}],
 wetnessIntervals:[{id:'dry-start',fromSecond:0,surface:'dry'},{id:'wet-rain',fromSecond:90,surface:'wet'},
  {id:'saturated-rain',fromSecond:150,surface:'saturated'},{id:'drying',fromSecond:240,surface:'dry'}]}

assert.equal(COMBINED_GROUP_PURSUIT_POLICY.maximumGroups,3)
assert.equal(COMBINED_SURFACE_POLICY.topology,'single_group_no_split_contact_repair_equipment_tactics_or_echelon',
 'the frozen 043BK.1 policy remains unchanged; BK3 is an explicit separate mode')
assert.throws(()=>runCombinedCrosswindEchelonPhysicalStage({...evidence,mode:'043BK2_combined_group_pursuit_v1'} as any),/043BK.3/)
assert.throws(()=>runCombinedCrosswindEchelonPhysicalStage({...evidence,echelon:null} as any),/echelon evidence/)
assert.throws(()=>runCombinedCrosswindEchelonPhysicalStage({...evidence,echelon:{...evidence.echelon,roadWidthSegments:[{fromKm:0,toKm:4,widthMeters:0.5}]} as any}),/exact road-width/)
assert.throws(()=>runCombinedCrosswindEchelonPhysicalStage({...evidence,crosswindPolicy:{...evidence.crosswindPolicy,maximumActiveGroups:4}} as any),/three-group/)
console.log('PASS 1/4 exact-mode admission, complete width coverage, bounded topology and disabled-mode isolation')

const started=performance.now(),race=runCombinedCrosswindEchelonPhysicalStage(evidence),runtime=performance.now()-started
assert.equal(auditCombinedCrosswindEchelonReceipt(evidence,race),true)
assert.equal(verifyCombinedCrosswindEchelonReplay(evidence,race),true)
assert.equal(race.classification.length,24)
const allSlices=race.ticks.flatMap(t=>t.groups.flatMap((g:any)=>g.slices))
assert.ok(allSlices.every((s:any)=>s.echelonFormation&&s.echelonShelterMultiplierByRider&&Object.keys(s.echelonShelterMultiplierByRider).length===s.riderIds.length))
assert.ok(allSlices.some((s:any)=>s.materialSurface==='severe_cobble'&&s.sourceWeatherSnapshotId==='rain-crosswind'&&s.roadConstraint.surface==='wet'))
assert.ok(new Set(allSlices.map((s:any)=>s.echelonFormation.roadWidthMeters)).size>=3,'changing width is represented at exact movement boundaries')
assert.ok(allSlices.some((s:any)=>s.echelonFormation.windSide==='left')&&allSlices.some((s:any)=>s.echelonFormation.windSide==='right'),
 'direction reversal is represented in signed slot geometry')
assert.ok(allSlices.some((s:any)=>Object.values(s.echelonShelterMultiplierByRider).some((n:any)=>n<1)))
const perRiderEnergy=race.ticks.flatMap(t=>t.groups.flatMap((g:any)=>g.riders))
assert.ok(perRiderEnergy.every((row:any)=>Number.isFinite(row.uncappedCost)&&row.energy>=0&&row.energy<=row.openingEnergy))
assert.ok(race.echelonTicks.some(t=>t.rotations.some((r:any)=>r.reason==='scheduled')),'rotation boundaries create explicit front-change evidence')
assert.ok(new Set(race.echelonTicks.flatMap(t=>t.rotations.filter((r:any)=>r.reason==='scheduled').map((r:any)=>r.frontRiderId))).size>1,
 'the scheduled front rotation gives eligible riders recurring rotation opportunities')
assert.ok(race.ticks.every(t=>t.groups.every((g:any)=>g.riders.every((r:any)=>r.supplyMultiplier===common.supply[r.riderId]))),
 'non-neutral per-rider supply is applied once through the canonical workload path')
console.log(`INFO BK3 mixed 24-rider stage: ticks=${race.ticks.length}, slices=${allSlices.length}, splits=${race.ticks.reduce((n,t)=>n+t.separations.length,0)}, contacts=${race.ticks.reduce((n,t)=>n+t.contacts.length,0)}, runtime=${runtime.toFixed(1)}ms`)
console.log('PASS 2/4 mixed surface, terrain, weather, variable width, rotation, local shelter, workload and fractional finish')

function shortControl(width:number,windFrom:number,windChangeAt?:number):CombinedCrosswindEchelonEvidence{
 const intervals=windChangeAt===undefined?[{...evidence.weatherIntervals[0],id:'short-wind',fromSecond:0,windSpeedKmh:30,windFromDegrees:windFrom}]:[
  {...evidence.weatherIntervals[0],id:'short-wind',fromSecond:0,windSpeedKmh:30,windFromDegrees:windFrom},
  {...evidence.weatherIntervals[0],id:'short-calm',fromSecond:windChangeAt,windSpeedKmh:0,windFromDegrees:0}]
 return {...evidence,stage:{...stage,distanceKm:2,settings:{...stage.settings,maximumSpeedKmh:60},
   profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:2,elevationMetres:100}]},
  openingWeather:{...openingWeather,windSpeedKmh:30,directionalWind:{...openingWeather.directionalWind!,windFromDegrees:windFrom},
   courseBearingSegments:[{fromKm:0,toKm:2,courseBearingDegrees:0}]},
  materialSegments:[{fromKm:0,toKm:2,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:2,cornerRadiusMeters:null}],
  weatherIntervals:intervals,wetnessIntervals:[{id:'short-dry',fromSecond:0,surface:'dry'}],
  echelon:{roadWidthSegments:[{fromKm:0,toKm:2,widthMeters:width}],policy:evidence.echelon.policy},
  crosswindPolicy:{...evidence.crosswindPolicy,requiredExposureSeconds:90}}
}
const narrowControl=runCombinedCrosswindEchelonPhysicalStage(shortControl(.75,90))
const wideControl=runCombinedCrosswindEchelonPhysicalStage(shortControl(12,90))
const shelteredSlots=(r:any)=>r.ticks.flatMap((t:any)=>t.groups.flatMap((g:any)=>g.slices.flatMap((s:any)=>Object.values(s.echelonShelterMultiplierByRider).filter((value:any)=>value<1)))).length
assert.equal(shelteredSlots(narrowControl),0,'one-column roads provide no unsupported diagonal shelter')
assert.ok(shelteredSlots(wideControl)>shelteredSlots(narrowControl),'wide-road geometry increases individually witnessed leeward protection')
const wideProtectedSlice=wideControl.ticks.flatMap(t=>t.groups.flatMap((g:any)=>g.slices.map((s:any)=>({g,s}))))
 .find(({s}:any)=>Object.values(s.echelonShelterMultiplierByRider).some((value:any)=>value<1))!
const protectedRider=Object.entries(wideProtectedSlice.s.echelonShelterMultiplierByRider).find(([,value]:any)=>value<1)![0]
const wideOpeningCost=wideProtectedSlice.g.riders.find((r:any)=>r.riderId===protectedRider).workloadSlices[wideProtectedSlice.g.slices.indexOf(wideProtectedSlice.s)].uncappedCost
const narrowGroup=narrowControl.ticks.flatMap(t=>t.groups).find((g:any)=>g.riderIds.includes(protectedRider))!
const narrowIndex=narrowGroup.slices.findIndex((s:any)=>s.weather.fromSecond===wideProtectedSlice.s.weather.fromSecond&&s.fromKm===wideProtectedSlice.s.fromKm)
const narrowOpeningCost=narrowGroup.riders.find((r:any)=>r.riderId===protectedRider).workloadSlices[narrowIndex].uncappedCost
assert.ok(wideOpeningCost<narrowOpeningCost,'individual shelter lowers that rider\'s actual workload at a matched physical slice')
const headwindControl=runCombinedCrosswindEchelonPhysicalStage(shortControl(12,0))
const shortExposureControl=runCombinedCrosswindEchelonPhysicalStage(shortControl(.75,90,30))
assert.ok(headwindControl.ticks.every(t=>t.separations.every((event:any)=>event.trigger!=='crosswind')),'pure longitudinal wind cannot trigger crosswind separation')
assert.ok(shortExposureControl.ticks.every(t=>t.separations.every((event:any)=>event.trigger!=='crosswind')),
 'wind exposure shorter than the requirement recovers when wind weakens')
const overlapEvidence:CombinedCrosswindEchelonEvidence={...shortControl(.75,90),materialSegments:[{fromKm:0,toKm:2,surface:'severe_cobble'}],
 crosswindPolicy:{...evidence.crosswindPolicy,requiredExposureSeconds:30}}
const overlapRace=runCombinedCrosswindEchelonPhysicalStage(overlapEvidence)
const overlap=overlapRace.ticks.flatMap(t=>t.separations).find((event:any)=>event.overlapResolution?.crosswindCandidates?.length)
assert.ok(overlap,'fixture must make cobble and crosswind split candidates overlap')
assert.equal(overlap.trigger,'cobble','deterministic overlap precedence selects the accepted cobble split')
assert.equal(overlap.overlapResolution.selected,'cobble')
const repeatedEvidence:CombinedCrosswindEchelonEvidence={...shortControl(.75,90),
 stage:{...shortControl(.75,90).stage,distanceKm:8,profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:8,elevationMetres:100}],
  riders:riders.map((r,i)=>({...r,condition:{startingEnergy:85,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},attributes:{...r.attributes,
  flat:i<4?30:i<8?45:i<12?60:100,teamwork:80,climbing:70}}))},
 openingWeather:{...shortControl(.75,90).openingWeather,courseBearingSegments:[{fromKm:0,toKm:8,courseBearingDegrees:0}]},
 materialSegments:[{fromKm:0,toKm:8,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:8,cornerRadiusMeters:null}],
 echelon:{roadWidthSegments:[{fromKm:0,toKm:8,widthMeters:.75}],policy:shortControl(.75,90).echelon.policy},
 crosswindPolicy:{...evidence.crosswindPolicy,requiredExposureSeconds:30,minimumCapabilityGap:1,minimumPaceDeficitKmh:.05,splitCooldownSeconds:30}}
const repeatedRace=runCombinedCrosswindEchelonPhysicalStage(repeatedEvidence)
assert.equal(auditCombinedCrosswindEchelonReceipt(repeatedEvidence,repeatedRace),true)
const repeatedSplits=repeatedRace.ticks.flatMap(t=>t.separations).filter((event:any)=>event.trigger==='crosswind')
assert.ok(repeatedSplits.length>=2,'retained exposure must support a later independent crosswind separation after cooldown')
assert.ok(repeatedSplits[0].crosswindDecision.postSplitExposureByRider[repeatedSplits[0].riderIds[0]]===0,
 'the first dropped crosswind cohort resets exposure at its membership transition')
assert.ok(repeatedSplits[1].crosswindDecision.cooldownUntilSecond<=repeatedSplits[1].crosswindDecision.evaluatedAtSecond,
 'the next separation occurs only after the parent cooldown expires')
console.log(`INFO BK3 controls: narrowShelter=${shelteredSlots(narrowControl)}, wideShelter=${shelteredSlots(wideControl)}, overlap=${overlap.overlapResolution.cobbleCandidates.length}/${overlap.overlapResolution.crosswindCandidates.length}, repeatedCrosswindSplits=${repeatedSplits.length}`)

const crosswindSplits=race.ticks.flatMap(t=>t.separations).filter((event:any)=>event.trigger==='crosswind')
assert.ok(crosswindSplits.length>0,'the exposed low-flat cohort should separate by actual measured crosswind and positive constrained deficit')
const pursuitEvidence:CombinedCrosswindEchelonEvidence={...evidence,
 stage:{...stage,distanceKm:20,settings:{...stage.settings,minimumSpeedKmh:36,maximumSpeedKmh:60},
  riders:riders.map((r,i)=>({...r,condition:{startingEnergy:100,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
   attributes:{...r.attributes,flat:i<8?55:92,climbing:i<8?100:20}})),
  teams:stage.teams.map(team=>({...team,riderIds:team.riderIds})),
  profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:10,elevationMetres:100},{kilometre:20,elevationMetres:1100}]},
 openingWeather:{...openingWeather,courseBearingSegments:[{fromKm:0,toKm:20,courseBearingDegrees:0}]},
 materialSegments:[{fromKm:0,toKm:20,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:20,cornerRadiusMeters:null}],
 weatherIntervals:[{...evidence.weatherIntervals[0],id:'initial-crosswind',condition:'clear',fromSecond:0,windSpeedKmh:30},
  {...evidence.weatherIntervals[0],id:'weakened-wind',condition:'clear',fromSecond:120,windSpeedKmh:0,windFromDegrees:0}],
 wetnessIntervals:[{id:'pursuit-dry',fromSecond:0,surface:'dry'}],
 echelon:{roadWidthSegments:[{fromKm:0,toKm:20,widthMeters:.75}],policy:{...evidence.echelon.policy,maximumShelteredRows:1}},
 crosswindPolicy:{...evidence.crosswindPolicy,requiredExposureSeconds:90,minimumCapabilityGap:1,minimumPaceDeficitKmh:0,pursuitWindKmh:8}}
const pursuitStarted=performance.now(),pursuitRace=runCombinedCrosswindEchelonPhysicalStage(pursuitEvidence),pursuitRuntime=performance.now()-pursuitStarted
const pursuitAuditStarted=performance.now();assert.equal(auditCombinedCrosswindEchelonReceipt(pursuitEvidence,pursuitRace),true)
const pursuitAuditReplayRuntime=performance.now()-pursuitAuditStarted
const pursuitSplits=pursuitRace.ticks.flatMap(t=>t.separations).filter((event:any)=>event.trigger==='crosswind')
const contacts=pursuitRace.ticks.flatMap(t=>t.contacts)
assert.ok(pursuitSplits.length>0,'the exposed low-flat cohort should separate by actual measured crosswind and positive constrained deficit')
assert.ok(contacts.some((contact:any)=>pursuitSplits.some((split:any)=>contact.riderIds.some((id:string)=>split.riderIds.includes(id)))),
 'a crosswind-separated cohort should physically pursue and rejoin after the wind weakens')
const naturalContact=contacts.find((contact:any)=>pursuitSplits.some((split:any)=>contact.riderIds.some((id:string)=>split.riderIds.includes(id))))!
console.log(`INFO BK3 natural pursuit control: splits=${pursuitSplits.length}, contacts=${contacts.length}, contact=${naturalContact.atSecond.toFixed(3)}s/${naturalContact.atKm.toFixed(6)}km, finishSpan=${(Math.max(...pursuitRace.classification.map(r=>r.finishTimeSeconds))-Math.min(...pursuitRace.classification.map(r=>r.finishTimeSeconds))).toFixed(3)}s, runtime=${pursuitRuntime.toFixed(1)}ms`)
assert.ok(naturalContact.atSecond>120,'the catch must follow the weakening-wind boundary')
assert.equal(naturalContact.contactKind,'eligible_pursuit_rejoin')
assert.equal(naturalContact.pursuitEligibility.eligible,true,'weakening wind must activate pursuit eligibility before the physical catch')
const preWeakPursuitRows=pursuitRace.ticks.filter(t=>t.raceSecond<120).flatMap(t=>t.groups).filter((g:any)=>g.pursuitTargetGroupId)
assert.ok(preWeakPursuitRows.length>0&&preWeakPursuitRows.every((g:any)=>!g.pursuitEligibility.eligible),
 'the split group is not marked as actively pursuing while crosswind remains above policy')
if(process.argv.includes('--performance-benchmark')){
 const replayStarted=performance.now(),replayVerified=verifyCombinedCrosswindEchelonReplay(pursuitEvidence,pursuitRace),replayRuntime=performance.now()-replayStarted
 assert.equal(replayVerified,true)
 const bytes=Buffer.byteLength(JSON.stringify(pursuitRace),'utf8'),memory=process.memoryUsage()
 const slices=pursuitRace.ticks.reduce((n:number,t:any)=>n+t.groups.reduce((m:number,g:any)=>m+g.slices.length,0),0)
 console.log(`BENCH BK3-20km generationMs=${pursuitRuntime.toFixed(1)} auditMandatoryReplayMs=${pursuitAuditReplayRuntime.toFixed(1)} standaloneReplayMs=${replayRuntime.toFixed(1)} receiptBytes=${bytes} ticks=${pursuitRace.ticks.length} slices=${slices} splits=${pursuitSplits.length} contacts=${contacts.length} classified=${pursuitRace.classification.length} rssMiB=${(memory.rss/1048576).toFixed(1)} heapMiB=${(memory.heapUsed/1048576).toFixed(1)} exit=0`)
 process.exit(0)
}
const naturalContactTick=pursuitRace.ticks.find(t=>t.contacts.includes(naturalContact))!
const mergedGroup=naturalContactTick.groups.find((g:any)=>g.groupId===naturalContact.mergedGroupId)
assert.ok(mergedGroup&&mergedGroup.slices.length>0&&mergedGroup.slices[0].echelonFormation,
 'the physically merged group recomputes its own formation and shelter for the exact tick remainder')
assert.ok(pursuitRace.ticks.every(t=>t.groups.length<=3&&t.contacts.length<=1))
for(const split of pursuitSplits){
 assert.ok(split.raceSecond>0&&split.kilometre>0)
 assert.ok(Object.values(split.paceDeficitsKmh).every((deficit:any)=>deficit>0))
 const next=pursuitRace.ticks.find(t=>t.raceSecond===split.raceSecond)!
 const front=next.groups.find((g:any)=>g.groupId===split.frontGroupId),drop=next.groups.find((g:any)=>g.groupId===split.droppedGroupId)
 assert.ok(front&&drop&&front.fromKm===drop.fromKm&&front.fromSecond===drop.fromSecond,'split begins at the shared physical point')
}
const sensitivityBase:CombinedCrosswindEchelonEvidence={...pursuitEvidence,
 weatherIntervals:[{...pursuitEvidence.weatherIntervals[0],id:'strong-crosswind',fromSecond:0,windSpeedKmh:30,windFromDegrees:90},
  {...pursuitEvidence.weatherIntervals[0],id:'weak-crosswind',fromSecond:120,windSpeedKmh:6,windFromDegrees:90}]}
const lowPursuitThreshold=runCombinedCrosswindEchelonPhysicalStage({...sensitivityBase,crosswindPolicy:{...sensitivityBase.crosswindPolicy,pursuitWindKmh:4}})
const highPursuitThreshold=runCombinedCrosswindEchelonPhysicalStage({...sensitivityBase,crosswindPolicy:{...sensitivityBase.crosswindPolicy,pursuitWindKmh:8}})
const lowThresholdContact=lowPursuitThreshold.ticks.flatMap(t=>t.contacts)[0],highThresholdContact=highPursuitThreshold.ticks.flatMap(t=>t.contacts)[0]
assert.ok(lowThresholdContact&&highThresholdContact,'early climbing must allow the physically weaker-on-flat group to make actual contact')
assert.equal(lowThresholdContact.contactKind,'incidental_physical_contact','wind above the low pursuit threshold does not authorize active pursuit')
assert.equal(highThresholdContact.contactKind,'eligible_pursuit_rejoin','wind below the high pursuit threshold activates pursuit')
assert.equal(lowThresholdContact.atSecond,highThresholdContact.atSecond,'pursuit policy must not add speed or alter physical contact timing')
assert.deepEqual(lowPursuitThreshold.classification,highPursuitThreshold.classification,'policy sensitivity changes eligibility evidence only')
assert.ok(lowPursuitThreshold.ticks.filter(t=>t.raceSecond<90).flatMap(t=>t.groups).filter((g:any)=>g.pursuitTargetGroupId)
 .every((g:any)=>g.pursuitEligibility.eligible===false&&g.pursuitEligibility.reason==='strong_crosswind'),
 'the initial strong-wind phase is explicitly ineligible for active pursuit')
const thresholdBase=shortControl(.75,90),thresholdEvidence:CombinedCrosswindEchelonEvidence={...thresholdBase,
 stage:{...thresholdBase.stage,riders:thresholdBase.stage.riders.map((r,i)=>({...r,
  condition:{startingEnergy:i===0?25.01:i===1?25:i===2?24.99:80,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
  attributes:{...r.attributes,teamwork:80}}))},
 weatherIntervals:[{...thresholdBase.weatherIntervals[0],id:'threshold-open',fromSecond:0},
  {...thresholdBase.weatherIntervals[0],id:'threshold-fraction',fromSecond:.5}],
 crosswindPolicy:{...thresholdBase.crosswindPolicy,minimumLateralWindKmh:35},
 echelon:{...thresholdBase.echelon,policy:{...thresholdBase.echelon.policy,minimumPullerEnergy:25,minimumPullerTeamwork:40}}}
const thresholdRace=runCombinedCrosswindEchelonPhysicalStage(thresholdEvidence)
const thresholdSlices=thresholdRace.ticks.flatMap(t=>t.groups.flatMap((g:any)=>g.slices))
const thresholdAtOpen=thresholdSlices.find((s:any)=>s.weather.fromSecond===0)!.echelonFormation.eligibleRiderIds
const thresholdAfterFraction=thresholdSlices.find((s:any)=>s.weather.fromSecond===.5)!.echelonFormation.eligibleRiderIds
assert.ok(thresholdAtOpen.includes(uid(100))&&thresholdAtOpen.includes(uid(101))&&!thresholdAtOpen.includes(uid(102)),
 'initial eligibility includes energy immediately above and exactly at the minimum threshold')
assert.ok(thresholdAfterFraction.includes(uid(100))&&!thresholdAfterFraction.includes(uid(101))&&!thresholdAfterFraction.includes(uid(102)),
 'consecutive fractional slices recalculate eligibility from canonical segment-opening energy')
assert.equal(auditCombinedCrosswindEchelonReceipt(thresholdEvidence,thresholdRace),true)
const boundaryBase:CombinedCrosswindEchelonEvidence={...shortControl(.75,90),crosswindPolicy:{...shortControl(.75,90).crosswindPolicy,minimumLateralWindKmh:35},
 weatherIntervals:[{...evidence.weatherIntervals[0],id:'simultaneous-open',fromSecond:0,windSpeedKmh:30,windFromDegrees:90},
  {...evidence.weatherIntervals[0],id:'simultaneous-weather-rotation',fromSecond:60,windSpeedKmh:28,windFromDegrees:90}],
 echelon:{...evidence.echelon,roadWidthSegments:[{fromKm:0,toKm:2,widthMeters:.75}],policy:{...evidence.echelon.policy,rotationDurationSeconds:60}}}
const boundaryBaseline=runCombinedCrosswindEchelonPhysicalStage(boundaryBase)
const sixtySecondSlice=boundaryBaseline.ticks.flatMap(t=>t.groups.flatMap((g:any)=>g.slices)).find((s:any)=>s.weather.toSecond===60)!
const exactBoundaryKm=sixtySecondSlice.toKm
const simultaneousEvidence:CombinedCrosswindEchelonEvidence={...boundaryBase,
 echelon:{...boundaryBase.echelon,roadWidthSegments:[{fromKm:0,toKm:exactBoundaryKm,widthMeters:.75},{fromKm:exactBoundaryKm,toKm:2,widthMeters:12}]}}
const simultaneousRace=runCombinedCrosswindEchelonPhysicalStage(simultaneousEvidence)
const simultaneousSlice=simultaneousRace.ticks.flatMap(t=>t.groups.flatMap((g:any)=>g.slices)).find((s:any)=>s.weather.fromSecond===60&&s.fromKm===exactBoundaryKm)!
assert.ok(simultaneousSlice&&simultaneousSlice.echelonFormation.roadWidthMeters===12&&simultaneousSlice.echelonFormation.rotationOrdinal===1&&
 simultaneousSlice.sourceWeatherSnapshotId==='simultaneous-weather-rotation','width, dynamic weather and rotation share one exact chronological boundary')
assert.equal(auditCombinedCrosswindEchelonReceipt(simultaneousEvidence,simultaneousRace),true)
console.log('PASS 3/4 crosswind split, physical pursuit, exact contact and natural rejoining within the three-group bound')

const forged=structuredClone(race) as any
const victimTick=forged.ticks.find((t:any)=>t.groups.some((g:any)=>g.slices.some((s:any)=>s.echelonFormation)))
const victimGroup=victimTick.groups.find((g:any)=>g.slices.some((s:any)=>s.echelonFormation)),victimSlice=victimGroup.slices.find((s:any)=>s.echelonFormation)
victimSlice.echelonFormation.positions[1].lateralOffsetMeters+=0.25
victimSlice.echelonShelterMultiplierByRider[victimSlice.echelonFormation.positions[1].riderId]=0.90
for(const [i,tick] of forged.ticks.entries()){
 forged.echelonTicks[i].formations=tick.groups.flatMap((g:any)=>g.slices.map((s:any,index:number)=>({raceSecond:s.weather.fromSecond,groupId:g.groupId,
  fromKm:s.fromKm,toKm:s.toKm,roadWidthMeters:s.echelonFormation?.roadWidthMeters??null,rotationOrdinal:s.echelonFormation?.rotationOrdinal??null,
  formation:s.echelonFormation??null,slotWitnesses:s.echelonFormation?.positions??[],sliceIndex:index})))
}
const hashValue={evidenceSha256:forged.evidenceSha256,ticks:forged.ticks,classification:forged.classification,classificationSha256:forged.classificationSha256,
 terminalEnergy:forged.terminalEnergy,echelonTicks:forged.echelonTicks,official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
forged.hash=createCanonicalHashedValue(hashValue).hash
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,forged),/independent exact-width|canonical|shelter factor/,
 'rehashing aligned slot and shelter witnesses cannot bypass the independent physical formation audit')
const forge=(change:(candidate:any)=>void)=>{
 const candidate=structuredClone(race) as any;change(candidate)
 candidate.hash=createCanonicalHashedValue({evidenceSha256:candidate.evidenceSha256,ticks:candidate.ticks,classification:candidate.classification,
  classificationSha256:candidate.classificationSha256,terminalEnergy:candidate.terminalEnergy,echelonTicks:candidate.echelonTicks,
  official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}).hash
 return candidate
}
const rotationForgery=forge((candidate)=>{candidate.ticks[0].groups[0].slices[0].echelonFormation.rotationOrdinal+=1})
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,rotationForgery),/independent exact-width|canonical/)
const weatherForgery=forge((candidate)=>{candidate.ticks[0].groups[0].slices[0].energyMultiplier+=.01})
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,weatherForgery),/witness|canonical|weather/)
const reserveForgery=forge((candidate)=>{const id=Object.keys(candidate.terminalEnergy)[0];candidate.terminalEnergy[id]+=.01})
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,reserveForgery),/classification|terminal|canonical/)
const exposureForgery=forge((candidate)=>{const row=candidate.ticks.flatMap((t:any)=>t.groups).find((g:any)=>g.crosswindExposureAfterByRider);
 const id=Object.keys(row.crosswindExposureAfterByRider)[0];row.crosswindExposureAfterByRider[id]+=.25})
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,exposureForgery),/independent per-rider crosswind exposure|forged per-rider crosswind or cobble exposure/,
 'rehashed exposure counters are independently recalculated from wind and shelter slots')
const cooldownForgery=forge((candidate)=>{const event=candidate.ticks.flatMap((t:any)=>t.separations).find((x:any)=>x.trigger==='crosswind');
 event.crosswindDecision.cooldownUntilSecond+=30})
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,cooldownForgery),/independent exposure\/reset\/cooldown/,
 'rehashed cooldown witnesses cannot bypass the stateful audit')
const omittedSplitForgery=forge((candidate)=>{const tick=candidate.ticks.find((t:any)=>t.separations.some((x:any)=>x.trigger==='crosswind'));
 const row=tick.groups.find((g:any)=>g.splitAfter?.trigger==='crosswind');row.splitAfter=null;tick.separations=[]})
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,omittedSplitForgery),/independent eligible crosswind\/cobble split event was omitted/,
 'an internally rehashed omitted eligible split is detected before replay comparison')
const wrongCohortForgery=forge((candidate)=>{const tick=candidate.ticks.find((t:any)=>t.separations.some((x:any)=>x.trigger==='crosswind'))
 const event=tick.separations.find((x:any)=>x.trigger==='crosswind'),parent=tick.groups.find((g:any)=>g.splitAfter?.trigger==='crosswind')
 const retained=parent.riderIds.find((id:string)=>!event.riderIds.includes(id))
 event.riderIds[0]=retained;parent.splitAfter.riderIds[0]=retained})
assert.throws(()=>auditCombinedCrosswindEchelonReceipt(evidence,wrongCohortForgery),/crosswind dropped-rider cohort differs from independently calculated eligibility/,
 'the independent chronology audit rejects a rehashed incorrect dropped-rider cohort before deterministic replay')
const sportingPolicy={provenance:'synthetic_review_fixture' as const,groupGapSeconds:1,timeLimitPercent:10,sprintZoneKm:0,flatFinish:false},noIncidents:any[]=[]
assert.throws(()=>reviewSportingClassification({finish:{} as any,policy:sportingPolicy,incidents:noIncidents,
 expectedPolicySha256:carryoverDigest(sportingPolicy),expectedIncidentsSha256:carryoverDigest(noIncidents),
 integratedEvidence:{mode:'043BK3_combined_crosswind_echelon_v1',stage:evidence,expectedSha256:carryoverDigest(evidence),receipt:race,workloadAudit:true} as any}),
 /recognized, exclusive integrated mode/)
const tourRunIds=[uid(901),uid(902),uid(903)],tourStageIds=[uid(801),uid(802),uid(803)],tourDates=['2026-03-01','2026-03-02','2026-03-03']
const tourStages=tourStageIds.map((stageId,index)=>({input:{...stage,stageId,seed:`bk3-tour-${index}`},runId:tourRunIds[index],date:tourDates[index],difficultyCategory:1,
 weatherCancelled:false,context:{},policy:sportingPolicy,modifierRows:[],recovery:[],resourceRequests:[],
 integratedWeather:{mode:'043BK3_combined_crosswind_echelon_v1',receipt:race}}))
const firstSource={stageNumber:1,stageId:tourStageIds[0],runId:tourRunIds[0],date:tourDates[0],difficultyCategory:1}
const tourPacket={provenance:'synthetic_review_fixture',integratedWeather:true,firstSource,stages:tourStages,
 initialResources:[{resourceType:'supply',resourceId:'synthetic-bk3-supply',teamId:teams[0],quantity:0,stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null}]}
assert.throws(()=>reviewMultistagePhysicalTour({packet:tourPacket,expectedPacketSha256:carryoverDigest(tourPacket)}),
 /one recognized, exclusive integrated weather mode/)
console.log('PASS 4/4 independently audited receipt tampering and actual unsupported sporting/tour handoff refusals')
