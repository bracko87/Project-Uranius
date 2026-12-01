import assert from 'node:assert/strict'
import {carryoverDigest} from '../scripts/uranius-multistage-carryover-review.mjs'
import {reviewOfficialRaceNight} from '../scripts/uranius-original-fatigue-review.mjs'
import {originalPostStageFatigueReview} from '../scripts/uranius-original-engine-effects-review.mjs'
import {reviewMultistagePhysicalTour} from '../scripts/uranius-multistage-physical-tour-review'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
assert.deepEqual(process.argv.slice(2),['--offline-only'])
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),P='synthetic_review_fixture',raceId=id(100),stageId=id(101),runId=id(201),teams=[id(11),id(12)],distanceKm=90
const roster=Array.from({length:24},(_,n)=>({riderId:id(1000+n),teamId:teams[n<12?0:1],riderName:'Review rider '+n,teamName:n<12?'A':'B',role:n%12===0?'captain':'domestique',attributes:{flat:65,climbing:65,sprint:70,acceleration:72,stamina:80,resistance:30,recovery:75,teamwork:75,timeTrial:75,raceIq:30}}))
const scope=r=>({race_id:raceId,stage_id:stageId,rider_id:r.riderId,team_id:r.teamId})
const source={provenance:P,completeSyntheticEvidence:true,raceId,stageId,runId,date:'2000-01-03',stageNumber:1,difficultyCategory:1,participants:roster.map(r=>({...scope(r),accepted:true,selected:true,selection_blocked:false})),riderRows:roster.map(r=>({...scope(r),fatigue_before_stage:70,fatigue:70,start_stamina:68.5,morale:50,recovery:r.attributes.recovery,availability_status:'fit'})),modifierRows:roster.map(r=>({...scope(r),preparation_applied:true,equipment_selected:false,in_stage_energy_cost_multiplier:1,post_stage_fatigue_multiplier:1,equipment_fatigue_reduction_pct:0,post_stage_recovery_bonus_points:0,non_neutral_command_capability_bonus:0,equipment_engine_stage_bonus_pct:0,supply_stage_performance_pct:0,health_incident_risk_multiplier:1.4,mechanical_incident_risk_multiplier:1,mechanical_time_loss_multiplier:1,equipment_condition_factor:1})),prior:null,expectedPriorSha256:null,recoveryReceipts:[]}
const input={raceId,stageId,stageName:'043U actual engine incident review',stageFormat:'road_race',distanceKm,seed:'043U-engine-0',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:24,maximumSpeedKmh:72},teams:teams.map(t=>{const rr=roster.filter(x=>x.teamId===t);return {teamId:t,teamName:rr[0].teamName,captainRiderId:rr[0].riderId,riderIds:rr.map(x=>x.riderId)}}),riders:roster,profilePoints:[{kilometre:0,elevationMetres:50},{kilometre:distanceKm,elevationMetres:50}],orders:[]}
const context={terrainType:'flat',weatherCondition:'rain',precipitationMm:1,rainProbabilityPct:90,weatherMultiplier:2.5,severeWeather:true,flatSprint:true,plans:roster.map(r=>({riderId:r.riderId,stageRole:'domestique',commands:{phase1:'hold',phase2:'hold',phase3:'hold',phase4:'hold'}})),gcStandings:[]}

for(const p of context.plans){
 const n=roster.findIndex(r=>r.riderId===p.riderId)
 p.stageRole=n%12===0?'team_leader_gc':'domestique'
 p.commands=Object.fromEntries(['phase1','phase2','phase3','phase4'].map(k=>[k,n%12===0?'hold':'protect_leader']))
}
const argsFor=seed=>({input:{...input,seed},source,context,expectedSourceSha256:carryoverDigest(source),expectedContextSha256:carryoverDigest(context)})




const base=argsFor('043Y-engine-4')
const args={...base,input:{...base.input,stageName:'043AC long-wet',distanceKm:200,profilePoints:[{kilometre:0,elevationMetres:50},{kilometre:200,elevationMetres:50}],settings:{...base.input.settings,minimumSpeedKmh:40,maximumSpeedKmh:40}}}
const nextStage=id(102)
const continuity={provenance:P,schedule:[{stageId,stageNumber:1,date:source.date,weatherCancelled:false},{stageId:nextStage,stageNumber:2,date:'2000-01-04',weatherCancelled:false}],nextRunId:id(202),
 resources:[{resourceType:'equipment',resourceId:'review-equipment',teamId:teams[0],quantity:null,stageUsesRemaining:null,maxStageUses:null,condition:100,lastUsedDate:null}],
 recovery:roster.map((r,i)=>({riderId:r.riderId,travelDelta:i%2,activityLoad:0,consecutiveHeavyDays:0,activityBonus:i%3,doctorBonus:1,clubType:'main',residentialCampusActive:false})),
 nextModifierRows:source.modifierRows.map(m=>({...m,stage_id:nextStage,preparation_applied:false,health_incident_risk_multiplier:1}))}
const policy={provenance:P,groupGapSeconds:0.001,timeLimitPercent:0,sprintZoneKm:0,flatFinish:true}
const packet={args,policy,continuity,expectedContinuitySha256:carryoverDigest(continuity)}


const thirdStage=id(103)
const resourceRequests=[
 {resourceType:'equipment',resourceId:'review-equipment',selectedQuantity:0,selectedStageUses:1,conditionLossPerRaceDay:.35},
 {resourceType:'supply',resourceId:'review-supply',selectedQuantity:2,selectedStageUses:0,conditionLossPerRaceDay:0}
]
const initialResources=[
 {resourceType:'equipment',resourceId:'review-equipment',teamId:teams[0],quantity:null,stageUsesRemaining:5,maxStageUses:5,condition:100,lastUsedDate:null},
 {resourceType:'supply',resourceId:'review-supply',teamId:teams[0],quantity:10,stageUsesRemaining:null,maxStageUses:null,condition:null,lastUsedDate:null}
]
const days=ds=>ds.flatMap(date=>continuity.recovery.map(r=>({...r,date})))
const prep=stage=>continuity.nextModifierRows.map(m=>({...m,stage_id:stage}))
const tourPacket={provenance:P,firstSource:source,initialResources,stages:[
 {input:args.input,runId,date:source.date,difficultyCategory:1,weatherCancelled:false,context,policy,recovery:[],modifierRows:source.modifierRows,resourceRequests},
 {input:{...input,stageId:nextStage,stageName:'043AG stage two',seed:'043AG-stage-two-4'},runId:id(202),date:'2000-01-04',difficultyCategory:1,weatherCancelled:false,context,policy:{...policy,timeLimitPercent:100},recovery:days(['2000-01-04']),modifierRows:prep(nextStage),resourceRequests},
 {input:{...input,stageId:thirdStage,stageName:'043AH stage three',seed:'043AH-stage-three-4',distanceKm:20,profilePoints:[{kilometre:0,elevationMetres:50},{kilometre:20,elevationMetres:50}]},runId:id(203),date:'2000-01-06',difficultyCategory:1,weatherCancelled:false,context,policy:{...policy,timeLimitPercent:100},recovery:days(['2000-01-05','2000-01-06']),modifierRows:prep(thirdStage),resourceRequests}
]}
const request={packet:tourPacket,expectedPacketSha256:carryoverDigest(tourPacket)}
const out=reviewMultistagePhysicalTour(request)
assert.equal(carryoverDigest(out),'442d7b2568157efe307ba510f6d94fcac34e8c9da4bf1fff46cc40083ec00713',
 'legacy tour receipt must remain byte-canonically equivalent to origin/main')
const bonusPacket:any=structuredClone(tourPacket)
const setBonus=(rows:any[])=>rows.map(r=>r.rider_id===roster[0].riderId?{...r,preparation_applied:true,post_stage_recovery_bonus_points:2}:r)
bonusPacket.firstSource.modifierRows=setBonus(bonusPacket.firstSource.modifierRows)
bonusPacket.stages=bonusPacket.stages.map((s:any)=>({...s,modifierRows:setBonus(s.modifierRows)}))
const bonusOut=reviewMultistagePhysicalTour({packet:bonusPacket,expectedPacketSha256:carryoverDigest(bonusPacket)})
assert.ok(bonusOut.stages.every((s:any)=>s.receipt.riders.find((r:any)=>r.riderId===roster[0].riderId).workload.postStageRecoveryBonusPoints===2),
 'legacy recovery bonus must fall back to preparation modifiers when no supply allocation exists')
assert.equal(out.stages.length,3)
const [one,two,three]=out.stages
assert.equal(one.physicalClassification.length,24)
assert.equal(one.sportingRows.filter(r=>r.status==='otl').length,8)
assert.equal(two.initialRiders.length,16)
assert.ok(two.applications.length>0)
const withdrawn=one.sportingRows.filter(r=>r.status==='otl').map(r=>r.riderId)
for(const s of [two,three]){
 assert.ok(s.physicalCompleted)
 assert.equal(s.sportingRows.length,roster.length)
 assert.equal(new Set(s.sportingRows.map(r=>r.riderId)).size,roster.length)
 for(const id of withdrawn){
  assert.ok(!s.initialRiders.some(r=>r.riderId===id)&&!s.physicalClassification.some(r=>r.riderId===id)&&!s.applications.some(r=>r.riderId===id))
  assert.equal(s.sportingRows.find(r=>r.riderId===id).status,'dns')
  assert.deepEqual(s.receipt.riders.find(r=>r.riderId===id).withdrawal,{stageId,status:'otl'})
  assert.equal(s.receipt.riders.find(r=>r.riderId===id).effect.totalEnergySpent,0)
 }
}
console.log('PASS 043AH three actual physical stages and permanent withdrawal history')
assert.equal(two.recoveryReceipts.length,24)
assert.equal(three.recoveryReceipts.length,48)
for(const [i,s] of out.stages.entries()){
 for(const row of s.receipt.riders){
  assert.deepEqual(row.effect,originalPostStageFatigueReview(row.workload))
  assert.equal(row.workload.incidentEnergyLoss,0)
  assert.equal(row.energyAudit.additionalIncidentDeduction,0)
  if(i){
   const prev=out.stages[i-1].receipt.riders.find(r=>r.riderId===row.riderId)
   let fatigue=prev.persistedFatigue
   for(const n of s.recoveryReceipts.filter(n=>n.riderId===row.riderId)){
    assert.equal(n.fatigueAfterStage,fatigue);fatigue=reviewOfficialRaceNight(n).fatigue
   }
   assert.equal(row.workload.effectiveFatigueBeforeStage,fatigue)
   const started=s.initialRiders.find(r=>r.riderId===row.riderId)
   if(started)assert.equal(started.energy,Math.max(1,100-fatigue*.45))
  }
 }
}
console.log('PASS 043AH sequential overnight and rest-day recovery, actual starting energy and no duplicate incident loss')
for(const [i,s] of out.stages.entries()){
 const eq=s.receipt.resources.find(r=>r.before.resourceType==='equipment'),supply=s.receipt.resources.find(r=>r.before.resourceType==='supply')
 assert.equal(eq.after.stageUsesRemaining,4-i)
 assert.equal(eq.after.lastUsedDate,tourPacket.stages[i].date)
 assert.equal(supply.after.quantity,8-i*2)
 assert.ok(eq.after.condition<eq.before.condition)
 if(i)for(const row of s.receipt.resources)assert.deepEqual(row.before,out.stages[i-1].receipt.resources.find(r=>r.after.resourceId===row.before.resourceId).after)
 const expected=roster.filter(r=>out.stages.slice(0,i+1).every(t=>t.sportingRows.find(x=>x.riderId===r.riderId).status==='finished')).map(r=>r.riderId).sort()
 assert.deepEqual(s.receipt.gc.map(r=>r.riderId).sort(),expected)
 for(const [j,r] of s.receipt.gc.entries()){
  const rows=out.stages.slice(0,i+1).map(t=>t.sportingRows.find(x=>x.riderId===r.riderId))
  assert.equal(r.totalTimeSeconds,rows.reduce((n,x)=>n+x.sportingElapsedSeconds,0));assert.equal(r.rankSum,rows.reduce((n,x)=>n+x.sportingRank,0))
  assert.equal(r.rank,j+1);assert.equal(r.gapSeconds,r.totalTimeSeconds-s.receipt.gc[0].totalTimeSeconds)
 }
}
console.log('PASS 043AH equipment/supply continuity and cumulative general classification after every stage')
for(const [i,s] of out.stages.entries()){
 assert.equal(s.receiptSha256,carryoverDigest(s.receipt));assert.equal(s.receipt.priorSha256,i?out.stages[i-1].receiptSha256:null)
 assert.equal(s.receipt.scheduleSha256,out.scheduleSha256)
}
const incidents=out.stages.flatMap(s=>s.incidentIds)
assert.equal(new Set(incidents).size,incidents.length)
assert.equal(out.finalReceiptSha256,three.receiptSha256)
assert.equal(out.gcSha256,carryoverDigest(out.gc))
assert.deepEqual(reviewMultistagePhysicalTour(request),out)
assert.throws(()=>reviewMultistagePhysicalTour({...request,expectedPacketSha256:'0'.repeat(64)}),/frozen tour/)
const bad=structuredClone(tourPacket);bad.stages[2].recovery.pop()
assert.throws(()=>reviewMultistagePhysicalTour({packet:bad,expectedPacketSha256:carryoverDigest(bad)}),/complete daily recovery/)
for(const k of ['official','hostedWriteAllowed','accountingAllowed','authoritativeSourceVerified','finalClassificationVerified'])assert.equal(out[k],false)
console.log('PASS 043AH deterministic tour receipt chain, missing recovery rejection and authority guards')
console.log('PASS 4/4 multi-stage physical tour checks; no hosted connection')

// 043BH: the same dated carryover lifecycle now admits only explicitly bound
// physical modes, and replays each physical receipt before classification.
const integratedPacket:any=structuredClone(tourPacket)
integratedPacket.integratedWeather=true
integratedPacket.initialResources=integratedPacket.initialResources.filter((r:any)=>r.resourceType==='supply')
integratedPacket.stages=integratedPacket.stages.map((s:any)=>({...s,resourceRequests:s.resourceRequests.filter((r:any)=>r.resourceType==='supply')}))
integratedPacket.energyBinding={mode:'archived_consumable_fallback_v1',supplies:[{resourceId:'review-supply',teamId:teams[0],supplyKey:'energy_gels'}]}
const integratedRoster=roster.map((r:any,i:number)=>({...r,attributes:{...r.attributes,flat:50+(i%12)*4}}))
for(const [i,s] of integratedPacket.stages.entries())s.input={...s.input,riders:integratedRoster,distanceKm:i===2?8:3,profilePoints:[{kilometre:0,elevationMetres:50},{kilometre:i===2?8:3,elevationMetres:50}]}
// Stage 1 is an actual mountain profile with exact severe-weather inputs; the
// integration must carry the runner's resulting movement into tour workload.
integratedPacket.stages[0].input.profilePoints=[{kilometre:0,elevationMetres:1450},{kilometre:.75,elevationMetres:1250},{kilometre:1.5,elevationMetres:1050},{kilometre:2.25,elevationMetres:850},{kilometre:3,elevationMetres:650}]
const raceWeatherFor=(distance:number)=>({authority:'stage_weather_snapshot',source:P,condition:'clear',summary:null,averageTemperatureC:20,minimumTemperatureC:20,maximumTemperatureC:20,
 windSpeedKmh:35,precipitationMm:0,hostCity:null,countryCode:null,directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:90},
 courseBearingSegments:[{fromKm:0,toKm:distance,courseBearingDegrees:0}]})
const weatherInterval={id:'clear',fromSecond:0,condition:'clear',windSpeedKmh:35,windFromDegrees:90,averageTemperatureC:20,precipitationMm:0}
const changedWeatherInterval={id:'wet-front',fromSecond:12.5,condition:'rain',windSpeedKmh:25,windFromDegrees:180,averageTemperatureC:7,precipitationMm:4}
integratedPacket.stages[0].integratedWeather={mode:'static_exact',weather:{...raceWeatherFor(integratedPacket.stages[0].input.distanceKm),condition:'heavy_rain',averageTemperatureC:5,minimumTemperatureC:5,maximumTemperatureC:5,windSpeedKmh:45,precipitationMm:28},repairs:[]}
integratedPacket.stages[1].integratedWeather={mode:'dynamic',openingWeather:raceWeatherFor(integratedPacket.stages[1].input.distanceKm),intervals:[weatherInterval,changedWeatherInterval],
 repairs:[{riderId:roster[0].riderId,helper:roster[1].riderId,statusImpact:'finished',repairSeconds:30,energyLossPoints:5}],fatigueAggregationPolicy:'max_observed_canonical_slice_fatigue_gain_multiplier_v1'}
integratedPacket.stages[2].integratedWeather={mode:'echelon',openingWeather:raceWeatherFor(integratedPacket.stages[2].input.distanceKm),intervals:[weatherInterval],policy:{...DEFAULT_CROSSWIND_REVIEW_POLICY},
 echelon:{roadWidthSegments:[{fromKm:0,toKm:8,widthMeters:6}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY}}}
const integratedStart=performance.now(),integratedTour=reviewMultistagePhysicalTour({packet:integratedPacket,expectedPacketSha256:carryoverDigest(integratedPacket)})
assert.equal(integratedTour.stages.length,3)
assert.deepEqual(integratedTour.stages.map((s:any)=>s.integratedWeatherMode),['static_exact','dynamic','echelon'])
assert.ok(integratedTour.stages.every((s:any)=>s.physicalCompleted&&s.receipt.riders.length===roster.length))
assert.equal(integratedTour.stages[0].integratedWeatherMode,'static_exact')
assert.equal(integratedPacket.stages[0].input.profilePoints.at(-1).elevationMetres,650)
assert.deepEqual(integratedTour.stages[1].integratedWeatherTimeline.map((w:any)=>w.id),['clear','wet-front'])
assert.equal(integratedTour.stages[1].receipt.integratedFatiguePolicy.id,'max_observed_canonical_slice_fatigue_gain_multiplier_v1')
const repairedRider=integratedTour.stages[1].receipt.riders.find((r:any)=>r.riderId===roster[0].riderId)
assert.equal(repairedRider.workload.incidentEnergyLoss,0,'repair energy is already reflected in physical terminal reserve')
assert.equal(repairedRider.energyAudit.appliedIncidentEnergyLoss,5)
assert.ok(repairedRider.workload.startEnergy>5&&repairedRider.effect.finishEnergy>5,
 'the repair fixture must retain reserve sufficient to reveal a second deduction')
assert.deepEqual(repairedRider.workload.incidents,[{incidentId:'opening-mechanical:'+roster[0].riderId,incidentType:'technical_incident'}])
assert.equal(repairedRider.effect.incidentFatigueLoad,.75,'already-applied repair still contributes the original technical-incident fatigue load')
const r6=(x:number)=>Math.round((x+Number.EPSILON)*1e6)/1e6,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
const independentSpent=r6(Math.max(0,repairedRider.workload.startEnergy-repairedRider.workload.rawFinishEnergy))
assert.equal(repairedRider.effect.totalEnergySpent,independentSpent,'net reserve loss is charged once as workload energy')
const independentSpentPct=repairedRider.workload.startEnergy>0?independentSpent/repairedRider.workload.startEnergy*100:0
const independentGross=r6(independentSpent*.16+r6(clamp(integratedPacket.stages[1].input.distanceKm/100,0,3)*1.5)+
 integratedPacket.stages[1].difficultyCategory*1.2+.75+(repairedRider.effect.finishEnergy<5?
 (5-repairedRider.effect.finishEnergy)*1.4+Math.max(0,independentSpentPct-92)*.08:0))
const independentFatigue=Math.round(clamp(repairedRider.workload.effectiveFatigueBeforeStage+
 Math.max(0,r6(independentGross*repairedRider.workload.postStageFatigueMultiplier-repairedRider.workload.postStageRecoveryBonusPoints)),0,100))
assert.equal(repairedRider.persistedFatigue,independentFatigue,'persistent fatigue independently includes the single energy debit and actual technical incident')
assert.ok(integratedTour.stages[1].receipt.riders.every((r:any)=>r.energyAudit&&Number.isFinite(r.energyAudit.fullTickEnergy)&&r.energyAudit.additionalIncidentDeduction===0),
 'dynamic sporting projection must carry replayed terminal energy without charging the incident twice')
assert.ok(integratedTour.stages[1].integratedEvents.length>0,
 'the dynamic controlled repair must retain its physical incident episode in tour evidence')
assert.ok(integratedTour.stages[1].finishEnergyWitness.some((x:any)=>x.crossingFraction<1),
 'dynamic mixed-stage finish must preserve a physically calculated fractional crossing')
assert.ok(integratedTour.stages[1].receipt.riders.some((r:any)=>r.workload.rawFinishEnergy<r.workload.startEnergy-r.workload.incidentEnergyLoss))
assert.ok(integratedTour.stages[2].integratedEchelonTickCount>0)
assert.ok(integratedTour.stages[2].integratedEvents.some((e:any)=>e.kind==='crosswind_separation'),
 'the tour echelon stage must establish a physically calculated separation')
const dynamicMax=integratedTour.stages[1].receipt.integratedFatiguePolicy.maximumObservedMultiplier
assert.ok(integratedTour.stages[1].receipt.riders.filter((r:any)=>r.workload.eligibleToStart).every((r:any)=>{
 const supplyRow=integratedTour.stages[1].resourceEnergy.rows.find((x:any)=>x.riderId===r.riderId)
 return Math.abs(r.workload.postStageFatigueMultiplier-Math.max(.75,Math.min(1.35,(supplyRow?.postStageFatigueMultiplier??1)*dynamicMax)))<1e-9
}))
assert.equal(integratedTour.stages[2].receipt.resources.find((r:any)=>r.before.resourceType==='supply').after.quantity,4)
for(const stage of integratedTour.stages){
 const stock=stage.receipt.resources.find((r:any)=>r.before.resourceType==='supply')
 const allocation=stage.resourceEnergy.allocations.find((a:any)=>a.resourceId===stock.before.resourceId)
 const usable=allocation?(allocation.usableQuantity??(allocation.available?allocation.requestedQuantity:0)):0
 assert.equal(stock.effect.quantityUsed,usable,'inventory decrement must equal the audited usable supply allocation')
}
assert.ok(integratedTour.gc.length>0&&integratedTour.gc.every((r:any,i:number)=>r.rank===i+1))
assert.ok(integratedTour.stages.every((s:any)=>s.integratedPhysicalTickCount>0&&/^[a-f0-9]{64}$/.test(s.receipt.integratedPhysicalReceiptSha256)))
assert.equal(integratedTour.stages[0].receipt.priorSha256,null)
assert.deepEqual(integratedTour.stages.slice(1).map(s=>s.receipt.priorSha256),integratedTour.stages.slice(0,-1).map(s=>s.receiptSha256))
const tamperedTour=structuredClone(integratedPacket);tamperedTour.stages[1].integratedWeather.intervals[0].windSpeedKmh=1
assert.throws(()=>reviewMultistagePhysicalTour({packet:tamperedTour,expectedPacketSha256:carryoverDigest(integratedPacket)}),/frozen tour/)
const missingMode=structuredClone(integratedPacket);delete missingMode.stages[2].integratedWeather
assert.throws(()=>reviewMultistagePhysicalTour({packet:missingMode,expectedPacketSha256:carryoverDigest(missingMode)}),/recognized, exclusive integrated weather mode/)
const defaultWithoutOptIn=structuredClone(integratedPacket);delete defaultWithoutOptIn.integratedWeather
assert.throws(()=>reviewMultistagePhysicalTour({packet:defaultWithoutOptIn,expectedPacketSha256:carryoverDigest(defaultWithoutOptIn)}),/integrated weather requires explicit tour opt-in/)
const unsupportedTour=structuredClone(integratedPacket);unsupportedTour.stages[2].integratedWeather.mode='echelon';unsupportedTour.stages[2].integratedWeather.intervals[0].condition='heavy_rain'
assert.throws(()=>reviewMultistagePhysicalTour({packet:unsupportedTour,expectedPacketSha256:carryoverDigest(unsupportedTour)}),/opening weather conflicts|clear synthetic weather/)
const unknownMode=structuredClone(integratedPacket);unknownMode.stages[2].integratedWeather.mode='unknown'
assert.throws(()=>reviewMultistagePhysicalTour({packet:unknownMode,expectedPacketSha256:carryoverDigest(unknownMode)}),/recognized, exclusive integrated weather mode/)
const malformedMode=structuredClone(integratedPacket);malformedMode.stages[2].integratedWeather.unreviewedField=true
assert.throws(()=>reviewMultistagePhysicalTour({packet:malformedMode,expectedPacketSha256:carryoverDigest(malformedMode)}),/recognized, exclusive integrated weather mode/)
const equipmentMode=structuredClone(integratedPacket);equipmentMode.initialResources.push(tourPacket.initialResources.find((r:any)=>r.resourceType==='equipment'))
equipmentMode.stages=equipmentMode.stages.map((s:any)=>({...s,resourceRequests:[...s.resourceRequests,tourPacket.stages[0].resourceRequests.find((r:any)=>r.resourceType==='equipment')]}))
assert.throws(()=>reviewMultistagePhysicalTour({packet:equipmentMode,expectedPacketSha256:carryoverDigest(equipmentMode)}),/equipment and durable assets are continuity-only|do not apply equipment or asset wear/)
const durableMode=structuredClone(equipmentMode);durableMode.stages=durableMode.stages.map((s:any)=>({...s,resourceRequests:s.resourceRequests.map((r:any)=>r.resourceType==='equipment'?{...r,conditionLossPerRaceDay:0}:r)}))
assert.throws(()=>reviewMultistagePhysicalTour({packet:durableMode,expectedPacketSha256:carryoverDigest(durableMode)}),/equipment and durable assets are continuity-only/)
const modifiedPreparation=structuredClone(integratedPacket);modifiedPreparation.firstSource.modifierRows[0].in_stage_energy_cost_multiplier=1.1
modifiedPreparation.stages[0].modifierRows=modifiedPreparation.firstSource.modifierRows
assert.throws(()=>reviewMultistagePhysicalTour({packet:modifiedPreparation,expectedPacketSha256:carryoverDigest(modifiedPreparation)}),/duplicate or unsupported preparation energy\/fatigue source|neutral preparation|unsupported legacy eligibility or preparation/)
for(const k of ['official','hostedWriteAllowed','accountingAllowed','authoritativeSourceVerified','finalClassificationVerified'])assert.equal((integratedTour as any)[k],false)
console.log(`PASS 043BH three-stage static exact, dynamic and echelon competition; dated recovery, finite stock, GC, deterministic replay; elapsedMs=${(performance.now()-integratedStart).toFixed(0)}`)

const grandTour:any=structuredClone(integratedPacket)
grandTour.initialResources.find((r:any)=>r.resourceType==='supply').quantity=42
for(let n=4;n<=21;n++){
 const prev=grandTour.stages[n-2],date=new Date(Date.parse(prev.date)+86400000).toISOString().slice(0,10),nextId=id(300+n)
 const input={...prev.input,stageId:nextId,stageName:'043BH synthetic stage '+n,seed:'043bh-stage-'+n}
 grandTour.stages.push({...prev,input,runId:id(400+n),date,difficultyCategory:1,weatherCancelled:false,
  context:{...prev.context},policy:{...prev.policy},recovery:days([date]),modifierRows:prep(nextId),
  resourceRequests:prev.resourceRequests.map((r:any)=>r.resourceType==='equipment'?{...r,selectedStageUses:n<=5?1:0}:{...r}),
  integratedWeather:{mode:'static_exact',weather:raceWeatherFor(input.distanceKm),repairs:[]}})
}
const grandTourStarted=performance.now(),grandTourOut=reviewMultistagePhysicalTour({packet:grandTour,expectedPacketSha256:carryoverDigest(grandTour)})
assert.equal(grandTourOut.stages.length,21)
assert.ok(grandTourOut.stages.every((s:any)=>s.physicalCompleted))
assert.equal(grandTourOut.stages.at(-1).receipt.resources.find((r:any)=>r.before.resourceType==='supply').after.quantity,0)
assert.ok(grandTourOut.stages.every((s:any)=>s.receipt.resources.every((r:any)=>r.after.quantity===null||r.after.quantity>=0)))
assert.ok(grandTourOut.gc.length>0&&grandTourOut.gc.every((r:any,i:number)=>r.rank===i+1))
console.log(`PASS 043BH complete 21-stage physical synthetic tour; inventory exhausted exactly once with no negative stock; elapsedMs=${(performance.now()-grandTourStarted).toFixed(0)}`)
