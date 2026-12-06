import assert from 'node:assert/strict'
import { createCanonicalHashedValue } from '../src/race-engine/simulation/canonicalSerialization'
import type {StageInput,StageWeatherInput} from '../src/race-engine/domain/StageInput'
import {COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,
 auditCombinedFullScaleReceipt,runCombinedFullScalePhysicalStage,type CombinedFullScaleEvidence} from
 '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'

const args=process.argv.slice(2)
assert.ok(args.includes('--offline-only')&&args.every(x=>x==='--offline-only'||x==='--full-scale-admission'))
const uid=(n:number)=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0')
const rider:StageInput['riders'][number]={riderId:uid(1),teamId:uid(2),riderName:'Synthetic singleton',teamName:'Synthetic team',role:'domestique',
 condition:{startingEnergy:75,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit'},attributes:{flat:70,sprint:65,climbing:70,stamina:70,
 resistance:70,recovery:70,acceleration:70,teamwork:70,timeTrial:70,raceIq:70}}
const stage:StageInput={raceId:uid(3),stageId:uid(4),stageName:'BK6 singleton neutral control',stageFormat:'road_race',distanceKm:1,
 seed:'bk6-singleton-fixed-seed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:70},
 teams:[{teamId:rider.teamId,teamName:rider.teamName,captainRiderId:rider.riderId,riderIds:[rider.riderId]}],riders:[rider],orders:[],
 profilePoints:[{kilometre:0,elevationMetres:100},{kilometre:1,elevationMetres:100}]}
const openingWeather:StageWeatherInput={authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,
 averageTemperatureC:18,minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:0,precipitationMm:0,hostCity:null,countryCode:null,
 directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
 courseBearingSegments:[{fromKm:0,toKm:1,courseBearingDegrees:0}]}
const evidence:CombinedFullScaleEvidence={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,
 physicalMode:'bk3',topologyPolicy:COMBINED_FULL_SCALE_POLICY,stage,openingWeather,
 weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:0,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:1,cornerRadiusMeters:null}],
 wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],descendingCapabilities:[{riderId:rider.riderId,score:70}],
 supply:{[rider.riderId]:1},policy:COMBINED_CROSSWIND_ECHELON_POLICY,
 crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:1,widthMeters:6}],policy:DEFAULT_ECHELON_REVIEW_POLICY}}
const receipt=runCombinedFullScalePhysicalStage(evidence)
assert.equal(receipt.classification.length,1)
assert.equal(receipt.ticks.every(t=>t.groups.length>0),true)
assert.equal(auditCombinedFullScaleReceipt(evidence,receipt),true)
assert.throws(()=>runCombinedFullScalePhysicalStage({...evidence,mode:'043BK3_combined_crosswind_echelon_v1'} as any),/043BK.6/)
assert.throws(()=>runCombinedFullScalePhysicalStage({...evidence,topologyPolicy:{...COMBINED_FULL_SCALE_POLICY,maximumActiveGroups:3}} as any),/043BK.6/)
console.log('PASS 1/4 explicit BK6 opt-in, singleton no-drafting race, independent audit and legacy-mode isolation')
function rosterEvidence(count:number):CombinedFullScaleEvidence{
 const teamIds=count===1?[uid(2)]:[uid(20),uid(21)]
 const riders:StageInput['riders']=Array.from({length:count},(_,i)=>({riderId:uid(100+i),teamId:teamIds[count===1?0:i%2],
  riderName:`BK6 synthetic rider ${i+1}`,teamName:`BK6 team ${count===1?1:(i%2)+1}`,role:'domestique',
  condition:{startingEnergy:75,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
  attributes:{flat:70,sprint:65,climbing:70,stamina:70,resistance:70,recovery:70,acceleration:70,teamwork:70,timeTrial:70,raceIq:70}}))
 const teams=teamIds.map((teamId,index)=>{const members=riders.filter(r=>r.teamId===teamId);return {teamId,teamName:`BK6 team ${index+1}`,
  captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}})
 const stage:StageInput={...evidence.stage,raceId:uid(300),stageId:uid(301),teams,riders}
 return {...evidence,stage,descendingCapabilities:riders.map(r=>({riderId:r.riderId,score:70})),
  supply:Object.fromEntries(riders.map(r=>[r.riderId,1])),wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],
  materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:1,cornerRadiusMeters:null}],
  openingWeather:{...openingWeather,courseBearingSegments:[{fromKm:0,toKm:1,courseBearingDegrees:0}]},
  echelon:{...evidence.echelon,roadWidthSegments:[{fromKm:0,toKm:1,widthMeters:6}]}}
}
const admissionSizes=args.includes('--full-scale-admission')?[100,150,200]:[2,8,23,24]
for(const count of admissionSizes){
 const input=rosterEvidence(count),start=performance.now(),result=runCombinedFullScalePhysicalStage(input),elapsed=performance.now()-start
 assert.equal(result.classification.length,count);assert.equal(auditCombinedFullScaleReceipt(input,result),true)
 console.log(`INFO BK6 roster admission: riders=${count}, ticks=${result.ticks.length}, runtime=${elapsed.toFixed(1)}ms`)
}
assert.throws(()=>runCombinedFullScalePhysicalStage({...rosterEvidence(2),stage:{...rosterEvidence(2).stage,riders:[],teams:[]}} as any),/1\.\.200 rider/)
assert.throws(()=>runCombinedFullScalePhysicalStage(rosterEvidence(201)),/1\.\.200 rider/)
console.log(`PASS 2/4 explicit roster admission with deterministic audit (${admissionSizes.join(',')} riders)${args.includes('--full-scale-admission')?' full-size mode':''}`)

const topologyRiders:StageInput['riders']=Array.from({length:24},(_,i)=>({
 riderId:uid(400+i),teamId:uid(i<12?410:411),riderName:`BK6 topology rider ${i+1}`,
 teamName:`BK6 topology team ${i<12?1:2}`,role:'domestique',
 condition:{startingEnergy:i<4?95:42,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
 attributes:{flat:i<4?35:i<8?61:82,sprint:i<4?32:i<8?61:78,climbing:i<4?35:i<8?95:38,
  stamina:i<4?50:i<8?61:74,resistance:i<4?50:i<8?61:75,recovery:i<4?75:i<8?61:72,
  acceleration:65,teamwork:70,timeTrial:68,raceIq:i<4?35:i<8?61:82}}))
const topologyTeams=[uid(410),uid(411)].map((teamId,index)=>{
 const members=topologyRiders.filter(r=>r.teamId===teamId)
 return {teamId,teamName:`BK6 topology team ${index+1}`,captainRiderId:members[0].riderId,riderIds:members.map(r=>r.riderId)}
})
const topologyStage:StageInput={...stage,raceId:uid(420),stageId:uid(421),stageName:'BK6 natural split and contact',distanceKm:6,
 settings:{...stage.settings,tickSeconds:30},teams:topologyTeams,riders:topologyRiders,
 profilePoints:[{kilometre:0,elevationMetres:900},{kilometre:1,elevationMetres:900},{kilometre:1.6,elevationMetres:900},
  {kilometre:1.89,elevationMetres:893},{kilometre:3,elevationMetres:980},{kilometre:6,elevationMetres:980}]}
const topologyWeather:StageWeatherInput={...openingWeather,windSpeedKmh:8,
 courseBearingSegments:[{fromKm:0,toKm:6,courseBearingDegrees:0}]}
const topologyEvidence:CombinedFullScaleEvidence={...rosterEvidence(24),stage:topologyStage,openingWeather:topologyWeather,
 physicalMode:'bk3',weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:8,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0},
  {id:'rain',fromSecond:180,condition:'rain',windSpeedKmh:18,windFromDegrees:90,averageTemperatureC:12,precipitationMm:5}],
 materialSegments:[{fromKm:0,toKm:1,surface:'asphalt'},{fromKm:1,toKm:5.8,surface:'severe_cobble'},{fromKm:5.8,toKm:6,surface:'asphalt'}],
 roadGeometry:[{fromKm:0,toKm:1.6,cornerRadiusMeters:null},{fromKm:1.6,toKm:6,cornerRadiusMeters:10}],
 wetnessIntervals:[{id:'wet-start',fromSecond:0,surface:'wet'},{id:'saturated',fromSecond:190,surface:'saturated'},
  {id:'drying',fromSecond:250,surface:'dry'}],descendingCapabilities:topologyRiders.map(r=>({riderId:r.riderId,score:95})),
 supply:Object.fromEntries(topologyRiders.map(r=>[r.riderId,1])),
 echelon:{...evidence.echelon,roadWidthSegments:[{fromKm:0,toKm:1.6,widthMeters:6},{fromKm:1.6,toKm:6,widthMeters:8}]}}
const topologyStart=performance.now(),topologyReceipt=runCombinedFullScalePhysicalStage(topologyEvidence),topologyElapsed=performance.now()-topologyStart
assert.equal(auditCombinedFullScaleReceipt(topologyEvidence,topologyReceipt),true)
const topologySplitEvents=topologyReceipt.ticks.flatMap((t:any)=>t.separations)
const topologyContacts=topologyReceipt.ticks.flatMap((t:any)=>t.contacts)
assert.ok(topologySplitEvents.length>0,'BK6 admission must preserve natural physical group formation')
assert.ok(topologyContacts.length>0,'BK6 physical groups must pursue and contact through the accepted movement solver')
assert.ok(topologyReceipt.ticks.some((t:any)=>t.groups.length>=3),'the full-scale topology must retain multiple active physical groups')
assert.ok(topologyReceipt.ticks.every((t:any)=>t.groups.filter((g:any)=>!g.finished).length<=COMBINED_FULL_SCALE_POLICY.maximumActiveGroups))
const forgedTopology=structuredClone(topologyReceipt) as any
const splitTick=forgedTopology.ticks.find((t:any)=>t.separations.length>0)
splitTick.separations[0].riderIds[0]=topologyRiders[23].riderId
const topologyDigest={evidenceSha256:forgedTopology.evidenceSha256,physicalMode:forgedTopology.physicalMode,
 ticks:forgedTopology.ticks,classification:forgedTopology.classification,classificationSha256:forgedTopology.classificationSha256,
 terminalEnergy:forgedTopology.terminalEnergy,echelonTicks:forgedTopology.echelonTicks,
 official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false}
forgedTopology.hash=createCanonicalHashedValue(topologyDigest).hash
assert.throws(()=>auditCombinedFullScaleReceipt(topologyEvidence,forgedTopology),/cohort|rider|separation|split|crosswind|exposure/i,
 'rehashed dropped-rider tampering must be rejected by the independent physical audit')
console.log(`INFO BK6 physical topology: splits=${topologySplitEvents.length}, contacts=${topologyContacts.length}, activeGroups=${Math.max(...topologyReceipt.ticks.map((t:any)=>t.groups.filter((g:any)=>!g.finished).length))}, runtime=${topologyElapsed.toFixed(1)}ms`)
console.log('PASS 2 topology extension: natural group formation, natural pursuit and rehashed adversarial audit; multiple same-tick contacts remain unverified')
