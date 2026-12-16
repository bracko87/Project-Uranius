import { createHash } from 'node:crypto'

const digest = value => createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex')
const fail = (condition, message) => { if (!condition) throw new Error(`Playable tour resources: ${message}`) }
const finite = value => typeof value === 'number' && Number.isFinite(value)
const categories = Object.freeze(['frame','wheelset','tires','groupset','helmet','shoes'])
export const PLAYABLE_TOUR_RESOURCE_POLICY = Object.freeze({
  version:'uranius_playable_tour_resources_v1', provenance:'synthetic_review_fixture',
  initialEnergyGels:5, energyGelsPer40Km:1, energyMultiplierPerGel:0.02, minimumSupplyMultiplier:0.9,
  equipmentWearPer100Km:0.35, equipmentCategories:categories,
  equipmentPerformanceModel:'043AL_condition_scaled_road_skill_v1', equipmentPerformancePenaltyPctPerLostConditionPoint:0.2,
  official:false, production:false,
})
export const PLAYABLE_TOUR_INCIDENT_POLICY=Object.freeze({version:'uranius_playable_tour_incident_repair_v1',provenance:'synthetic_review_fixture',
  repairKitUnitsPerCompletedRepair:1,wheelsetDamageConditionPoints:10,repairConditionRecoveryPoints:4,official:false,production:false})

export function initialPlayableTourResourceOpeningForIds(riderIds,{repairKits=false}={}) {
  fail(Array.isArray(riderIds) && riderIds.length>0 && riderIds.every(id=>typeof id==='string'&&id.length>0) && new Set(riderIds).size===riderIds.length,
    'unique rider identities required')
  return Object.fromEntries(riderIds.map(riderId=>[riderId,{energyGelUnits:PLAYABLE_TOUR_RESOURCE_POLICY.initialEnergyGels,
    ...(repairKits?{repairKitUnits:1}:{}),equipmentCondition:Object.fromEntries(categories.map(category=>[category,100]))}]))
}

export function initialPlayableTourResourceOpening(riders) {
  fail(Array.isArray(riders) && riders.length > 0 && new Set(riders.map(r=>r.riderId)).size===riders.length,
    'unique rider roster required')
  return Object.fromEntries(riders.map(rider=>[rider.riderId,{energyGelUnits:PLAYABLE_TOUR_RESOURCE_POLICY.initialEnergyGels,
    equipmentCondition:Object.fromEntries(categories.map(category=>[category,100]))}]))
}

export function validatePlayableTourResourceOpening(opening, riderIds) {
  fail(opening && typeof opening==='object' && !Array.isArray(opening) &&
    Object.keys(opening).sort().join(',')===riderIds.slice().sort().join(',') && new Set(riderIds).size===riderIds.length,
    'opening inventory must exactly cover the frozen stage roster')
  for(const id of riderIds){
    const row=opening[id]
    fail(row && ['energyGelUnits,equipmentCondition','energyGelUnits,equipmentCondition,repairKitUnits'].includes(Object.keys(row).sort().join(',')) &&
      Number.isInteger(row.energyGelUnits) && row.energyGelUnits>=0 && row.energyGelUnits<=PLAYABLE_TOUR_RESOURCE_POLICY.initialEnergyGels &&
      (row.repairKitUnits===undefined||Number.isInteger(row.repairKitUnits)&&row.repairKitUnits>=0&&row.repairKitUnits<=1) &&
      row.equipmentCondition && Object.keys(row.equipmentCondition).sort().join(',')===categories.slice().sort().join(',') &&
      categories.every(category=>finite(row.equipmentCondition[category])&&row.equipmentCondition[category]>=0&&row.equipmentCondition[category]<=100),
      `invalid inventory or equipment condition for ${id}`)
  }
  return opening
}

export function playableTourSupplyUse(availableUnits, distanceKm) {
  fail(Number.isInteger(availableUnits)&&availableUnits>=0&&availableUnits<=PLAYABLE_TOUR_RESOURCE_POLICY.initialEnergyGels &&
    finite(distanceKm)&&distanceKm>=0,'invalid resource allocation inputs')
  const required=distanceKm===0?0:Math.ceil(distanceKm/40)
  const used=Math.min(availableUnits,required)
  const multiplier=Math.max(PLAYABLE_TOUR_RESOURCE_POLICY.minimumSupplyMultiplier,
    1-used*PLAYABLE_TOUR_RESOURCE_POLICY.energyMultiplierPerGel)
  return {used,multiplier}
}

function traveledKmByRider(receipt, riderIds, stageDistanceKm) {
  const distances=Object.fromEntries(riderIds.map(id=>[id,0])), intervals=new Set()
  for(const tick of receipt.ticks){
    for(const group of tick.groups){
      for(const slice of group.slices){
        const from=slice.weather?.fromSecond, to=slice.weather?.toSecond
        fail(finite(from)&&finite(to)&&to>from&&finite(slice.fromKm)&&finite(slice.toKm)&&slice.toKm>=slice.fromKm,
          'movement slice interval or distance is malformed')
        for(const riderId of group.riderIds){
          const key=`${riderId}:${from}:${to}`
          fail(!intervals.has(key),`overlapping physical movement for rider ${riderId}`)
          intervals.add(key)
          distances[riderId]+=slice.toKm-slice.fromKm
        }
      }
    }
  }
  for(const [id,distance] of Object.entries(distances)){
    fail(distance<=stageDistanceKm+1e-6,`movement exceeds stage distance for ${id}`)
    distances[id]=Math.min(stageDistanceKm,distance)
  }
  return distances
}

export function buildPlayableTourResourceCarryover({tourId,sourceSchedule,targetSchedule,sourceEvidence,sourceEvidenceSha256,
  sourceReceipt,sourceReceiptSha256,stageResults,resourceOpening}) {
  const ids=sourceEvidence?.stage?.riders?.map(r=>r.riderId)??[]
  validatePlayableTourResourceOpening(resourceOpening,ids)
  fail(sourceSchedule?.tourId===tourId&&targetSchedule?.tourId===tourId&&targetSchedule.stageNumber===sourceSchedule.stageNumber+1&&
    targetSchedule.date>sourceSchedule.date,'stages are not adjacent in the same dated tour')
  fail(sourceEvidence?.provenance==='synthetic_review_fixture'&&sourceEvidence.stage.raceId===sourceSchedule.raceId&&
    sourceEvidence.stage.stageId===sourceSchedule.stageId&&digest(sourceEvidence)===sourceEvidenceSha256&&
    JSON.stringify(sourceReceipt?.evidence)===JSON.stringify(sourceEvidence)&&digest(sourceReceipt)===sourceReceiptSha256&&
    sourceEvidence.playableTourState?.version===PLAYABLE_TOUR_RESOURCE_POLICY.version&&
    Object.keys(sourceEvidence.playableTourState.resourceOpeningByRider??{}).sort().join(',')===ids.slice().sort().join(',')&&
    ids.every(id=>JSON.stringify(sourceEvidence.playableTourState.resourceOpeningByRider[id])===JSON.stringify(resourceOpening[id]))&&
    Array.isArray(sourceReceipt.ticks)&&Array.isArray(sourceReceipt.classification),
    'source evidence or completed receipt digest is invalid')
  fail(Array.isArray(stageResults)&&stageResults.length===ids.length&&new Set(stageResults.map(x=>x.riderId)).size===ids.length&&
    stageResults.every(x=>ids.includes(x.riderId)&&['finished','otl','dnf','dns','abandoned'].includes(x.status)),
    'sporting results do not exactly cover the physical starters')
  const resultById=new Map(stageResults.map(row=>[row.riderId,row]))
  if(sourceEvidence.individualTimeTrial){
    const physicalStatus=new Map(sourceReceipt.classification.map(row=>[row.riderId,row.status]))
    fail(physicalStatus.size===ids.length&&ids.every(id=>{
      const status=physicalStatus.get(id),result=resultById.get(id)?.status
      return status==='finished'&&result==='finished'||status==='withdrawn'&&result==='abandoned'||status==='dnf'&&result==='dnf'
    }),'ITT finish, withdrawal and DNF states differ between audited receipt and stage ledger')
  }
  const classifiedPhysical=new Set(sourceReceipt.classification.filter(row=>!sourceEvidence.individualTimeTrial||row.status==='finished').map(row=>row.riderId))
  fail(sourceReceipt.classification.every(row=>ids.includes(row.riderId)),'physical classification contains an unknown rider')
  for(const id of ids) fail(classifiedPhysical.has(id)===(resultById.get(id).status==='finished'||resultById.get(id).status==='otl'),
    `physical and sporting completion differ for ${id}`)
  const traveled=traveledKmByRider(sourceReceipt,ids,sourceEvidence.stage.distanceKm)
  const repairRiderId=sourceEvidence.playableTourState?.repairKitRiderId
  if(repairRiderId!==undefined){
    const card=sourceEvidence.incident,events=sourceReceipt.incidentEvents??[],emitted=sourceReceipt.ticks.flatMap(tick=>tick.incidentEvents??[])
    fail(sourceEvidence.physicalMode==='bk4'&&card?.riderId===repairRiderId&&card.incidentId&&
      JSON.stringify(emitted)===JSON.stringify(events)&&events.length>=2&&
      events.filter(event=>event.kind==='incident_onset').length===1&&events.filter(event=>event.kind==='repair_complete').length===1&&
      events.every(event=>event.incidentId===card.incidentId&&['incident_onset','repair_complete','helper_pickup','parent_rejoin'].includes(event.kind))&&
      events.find(event=>event.kind==='incident_onset').riderId===repairRiderId&&
      events.find(event=>event.kind==='incident_onset').raceSecond===card.onsetSecond&&
      events.find(event=>event.kind==='repair_complete').raceSecond===card.onsetSecond+card.repairSeconds,
      'BK4 incident/repair event chronology differs from the frozen tour repair card')
  }
  const rows=ids.slice().sort().map(riderId=>{
    const result=resultById.get(riderId),opening=resourceOpening[riderId],movedKm=traveled[riderId]
    const allocation=playableTourSupplyUse(opening.energyGelUnits,movedKm)
    const expectedSupply=playableTourSupplyUse(opening.energyGelUnits,sourceEvidence.stage.distanceKm).multiplier
    fail(sourceEvidence.supply?.[riderId]===expectedSupply,
      `frozen workload supply factor ${sourceEvidence.supply?.[riderId]} differs from ${expectedSupply} for ${riderId}`)
    const incidentState=sourceEvidence.playableTourState?.repairKitRiderId===riderId
    const incidentEvents=sourceReceipt.incidentEvents??[]
    const incidentOnset=incidentEvents.filter(event=>event.kind==='incident_onset'&&event.riderId===riderId)
    const repairComplete=incidentEvents.filter(event=>event.kind==='repair_complete'&&event.affectedGroupId===`incident:${sourceEvidence.incident?.incidentId}:rider`)
    const incidentOccurred=incidentState&&incidentOnset.length===1
    let repairKitUnitsUsed=0
    const equipmentConditionBefore={...opening.equipmentCondition}
    if(incidentOccurred){
      fail(sourceEvidence.physicalMode==='bk4'&&sourceEvidence.incident?.riderId===riderId&&repairComplete.length===1&&
        incidentOnset[0].incidentId===sourceEvidence.incident.incidentId&&incidentOnset[0].raceSecond===sourceEvidence.incident.onsetSecond&&
        repairComplete[0].raceSecond===sourceEvidence.incident.onsetSecond+sourceEvidence.incident.repairSeconds,
        'BK4 repair evidence differs from its frozen controlled incident card')
      const emitted=sourceReceipt.ticks.flatMap(tick=>tick.incidentEvents??[])
      fail(JSON.stringify(emitted)===JSON.stringify(incidentEvents),'top-level BK4 events differ from chronological tick events')
      fail(sourceEvidence.playableTourState.repairResourceModel===PLAYABLE_TOUR_INCIDENT_POLICY.version&&
        (opening.repairKitUnits??0)>=PLAYABLE_TOUR_INCIDENT_POLICY.repairKitUnitsPerCompletedRepair,
        'completed mechanical repair lacks its frozen repair-kit allocation')
      repairKitUnitsUsed=PLAYABLE_TOUR_INCIDENT_POLICY.repairKitUnitsPerCompletedRepair
      equipmentConditionBefore.wheelset=Math.min(100,Math.max(0,equipmentConditionBefore.wheelset-
        PLAYABLE_TOUR_INCIDENT_POLICY.wheelsetDamageConditionPoints+PLAYABLE_TOUR_INCIDENT_POLICY.repairConditionRecoveryPoints))
    }else if(incidentState){
      fail(incidentOnset.length===0&&incidentEvents.length===0,'incident rider or lifecycle events differ from the frozen repair card')
    }
    const wear=Math.min(100,Math.max(0,movedKm/100*PLAYABLE_TOUR_RESOURCE_POLICY.equipmentWearPer100Km))
    const equipmentCondition=Object.fromEntries(categories.map(category=>[category,
      Math.round(Math.max(0,opening.equipmentCondition[category]-wear)*1e6)/1e6]))
    if(incidentOccurred)equipmentCondition.wheelset=Math.round(Math.max(0,equipmentConditionBefore.wheelset-wear)*1e6)/1e6
    const eligibleNextStage=result.status==='finished'
    return {riderId,teamId:sourceEvidence.stage.riders.find(r=>r.riderId===riderId).teamId,status:result.status,
      eligibleNextStage,traveledKm:movedKm,energyGelUnitsBefore:opening.energyGelUnits,energyGelUnitsUsed:allocation.used,
      energyGelUnitsAfter:opening.energyGelUnits-allocation.used,
      ...(opening.repairKitUnits!==undefined?{repairKitUnitsBefore:opening.repairKitUnits,repairKitUnitsUsed,
        repairKitUnitsAfter:opening.repairKitUnits-repairKitUnitsUsed}:{}),
      equipmentConditionBefore:{...opening.equipmentCondition},
      ...(incidentState?{equipmentConditionAfterIncidentRepair:{...equipmentConditionBefore}}:{}),
      equipmentWearApplied:wear,equipmentConditionAfter:equipmentCondition}
  })
  const body={version:PLAYABLE_TOUR_RESOURCE_POLICY.version,provenance:PLAYABLE_TOUR_RESOURCE_POLICY.provenance,tourId,
    sourceRaceId:sourceSchedule.raceId,sourceStageId:sourceSchedule.stageId,targetStageId:targetSchedule.stageId,
    sourceStageNumber:sourceSchedule.stageNumber,sourceEvidenceSha256,sourceReceiptSha256,policy:PLAYABLE_TOUR_RESOURCE_POLICY,
    ...(sourceEvidence.playableTourState?.repairKitRiderId?{incidentPolicy:PLAYABLE_TOUR_INCIDENT_POLICY}:{}),rows,
    authority:{official:false,production:false,hosted:false}}
  return {...body,sha256:digest(body)}
}

export function auditPlayableTourResourceCarryover({carryover,...inputs}) {
  fail(carryover&&carryover.version===PLAYABLE_TOUR_RESOURCE_POLICY.version&&typeof carryover.sha256==='string',
    'versioned resource ledger is absent or unsupported')
  const {sha256,...body}=carryover
  fail(digest(body)===sha256,'resource ledger digest mismatch')
  const expected=buildPlayableTourResourceCarryover(inputs)
  fail(JSON.stringify(carryover)===JSON.stringify(expected),'resource usage, equipment wear or carryover differs from independent reconstruction')
  return expected
}
