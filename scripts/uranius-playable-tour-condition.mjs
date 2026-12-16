import { createHash } from 'node:crypto'
import { originalPostStageFatigueReview } from './uranius-original-engine-effects-review.mjs'
import { reviewOfficialRaceNight } from './uranius-original-fatigue-review.mjs'

const PROVENANCE = 'synthetic_review_fixture'
const MODEL = 'uranius_playable_tour_condition_v1'
const fail = (ok, message) => { if (!ok) throw new Error(`Playable tour condition: ${message}`) }
const digest = value => createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex')
const bounded = value => Number.isFinite(value) && value >= 0 && value <= 100
const round = value => Math.round((value + Number.EPSILON) * 1e6) / 1e6
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export const PLAYABLE_TOUR_CONDITION_POLICY = Object.freeze({
  version: MODEL,
  provenance: PROVENANCE,
  energyPerRecoveryPoint: 0.45,
  energyCap: 100,
  fatigueModel: 'universal_post_stage_rider_update_v2_review',
  recoveryModel: 'reviewOfficialRaceNight',
  official: false,
  production: false,
})

function conditionBody({ tourId, sourceRaceId, sourceStageId, targetStageId, sourceStageNumber, sourceReceiptSha256,
  sourceEvidenceSha256, sourceDate, targetDate, rows }) {
  const body = { version: MODEL, provenance: PROVENANCE, tourId, sourceRaceId, sourceStageId, targetStageId,
    sourceStageNumber, sourceReceiptSha256, sourceEvidenceSha256, sourceDate, targetDate,
    energyPerRecoveryPoint: PLAYABLE_TOUR_CONDITION_POLICY.energyPerRecoveryPoint, rows,
    authority: { official: false, production: false, hosted: false } }
  return { ...body, sha256: digest(body) }
}

export function buildPlayableTourConditionCarryover({ tourId, sourceSchedule, targetSchedule, sourceEvidence,
  sourceEvidenceSha256, sourceReceipt, sourceReceiptSha256, stageResults }) {
  fail(sourceSchedule?.tourId === tourId && targetSchedule?.tourId === tourId &&
    targetSchedule.stageNumber === sourceSchedule.stageNumber + 1, 'source and target are not adjacent tour stages')
  fail(sourceSchedule.stageNumber >= 1 && sourceSchedule.stageNumber < sourceSchedule.totalStages &&
    targetSchedule.date > sourceSchedule.date, 'tour stage dates or order are invalid')
  fail(sourceEvidence?.provenance === PROVENANCE && sourceEvidence.stage?.raceId === sourceSchedule.raceId &&
    sourceEvidence.stage?.stageId === sourceSchedule.stageId && /^[a-f0-9]{64}$/.test(sourceEvidenceSha256) &&
    digest(sourceEvidence) === sourceEvidenceSha256, 'source frozen physical evidence is invalid')
  fail(sourceReceipt && Array.isArray(sourceReceipt.classification) && sourceReceipt.terminalEnergy &&
    /^[a-f0-9]{64}$/.test(sourceReceiptSha256) && digest(sourceReceipt) === sourceReceiptSha256,
    'source receipt digest or physical results are invalid')
  const riders = sourceEvidence.stage.riders
  fail(Array.isArray(riders) && riders.length >= 1 && Array.isArray(stageResults) &&
    stageResults.length === riders.length && new Set(stageResults.map(row => row.riderId)).size === riders.length,
    'stage result roster does not exactly match the frozen starters')
  const individualTimeTrial=!!sourceEvidence.individualTimeTrial
  // ITT receipt rows retain their native elapsed-time schema. Normalize only
  // the local lookup used by this shared accounting formula; the bound source
  // receipt and its digest remain untouched.
  const physical = new Map(sourceReceipt.classification.filter(row=>!individualTimeTrial||row.status==='finished')
    .map(row => [row.riderId, individualTimeTrial?{...row,finishTimeSeconds:row.elapsedSeconds}:row]))
  if(individualTimeTrial){
    const recorded=new Map(sourceReceipt.classification.map(row=>[row.riderId,row.status]))
    fail(recorded.size===sourceReceipt.classification.length&&recorded.size===riders.length&&riders.every(r=>{
      const status=recorded.get(r.riderId),result=stageResults.find(row=>row.riderId===r.riderId)?.status
      return status==='finished'&&result==='finished'||status==='withdrawn'&&result==='abandoned'||status==='dnf'&&result==='dnf'
    }),'ITT finish, withdrawal and DNF states differ between audited receipt and stage ledger')
  }
  const results = new Map(stageResults.map(row => [row.riderId, row]))
  fail(physical.size === (individualTimeTrial?sourceReceipt.classification.filter(row=>row.status==='finished').length:sourceReceipt.classification.length) && physical.size === riders.filter(r =>
    ['finished', 'otl'].includes(results.get(r.riderId)?.status)).length,
    'physical finishers disagree with finalized finished/OTL stage results')
  const rows = riders.map(rider => {
    const result = results.get(rider.riderId)
    fail(result && result.teamId === rider.teamId && ['finished', 'dnf', 'otl', 'dns', 'abandoned'].includes(result.status),
      'stage result identity or status is invalid')
    const physicalFinish = physical.get(rider.riderId)
    fail((result.status === 'finished' || result.status === 'otl') === !!physicalFinish,
      'physical finish/OTL status differs from the audited receipt classification')
    if (result.status !== 'finished') return { riderId: rider.riderId, teamId: rider.teamId, status: result.status,
      eligibleNextStage: false, terminalEnergy: bounded(sourceReceipt.terminalEnergy[rider.riderId]) ? round(sourceReceipt.terminalEnergy[rider.riderId]) : null,
      fatigueAfterStage: null, recoveryPoints: null, fatigueAtNextStart: null, energyAtNextStart: null }
    const finish = physical.get(rider.riderId), terminalEnergy = sourceReceipt.terminalEnergy[rider.riderId]
    fail(finish && finish.rank === result.rank && Math.floor(finish.finishTimeSeconds) === result.elapsedSeconds && result.penaltySeconds === 0 &&
      bounded(terminalEnergy) && rider.condition &&
      bounded(rider.condition.startingEnergy) && bounded(rider.condition.fatigueBeforeStage),
      'finisher lacks reconciled physical and opening condition evidence')
    // BK3 currently has no incident or sporting bonus deductions. Those are
    // explicitly zero here; this does not admit BK4 incident receipts.
    const fatigue = originalPostStageFatigueReview({ provenance: PROVENANCE, completeWorkloadEvidence: true,
      riderId: rider.riderId, status: 'finished', eligibleToStart: true,
      effectiveFatigueBeforeStage: rider.condition.fatigueBeforeStage,
      startEnergy: rider.condition.startingEnergy, rawFinishEnergy: terminalEnergy,
      incidentEnergyLoss: 0, additionalPointEnergyCost: 0, distanceKm: sourceEvidence.stage.distanceKm,
      difficultyCategory: 2, postStageFatigueMultiplier: 1, postStageRecoveryBonusPoints: 0,
      recoverySkill: rider.attributes.recovery, morale: rider.condition.morale,
      preparationIncidentRiskMultiplier: 1, incidents: [], breakawaySegments: [] })
    const night = reviewOfficialRaceNight({ provenance: PROVENANCE, previousStageFatigueApplied: true,
      dailyRecoveryReceiptVerified: true, fatigueAfterStage: fatigue.fatigueAfterStage,
      travelDelta: 0, activityLoad: 0, consecutiveHeavyDays: 0, recovery: rider.attributes.recovery,
      morale: rider.condition.morale, activityBonus: 0, doctorBonus: 0, clubType: 'main', residentialCampusActive: false })
    return { riderId: rider.riderId, teamId: rider.teamId, status: 'finished', eligibleNextStage: true,
      terminalEnergy: round(terminalEnergy), fatigueAfterStage: fatigue.fatigueAfterStage,
      recoveryPoints: night.recovery, fatigueAtNextStart: night.fatigue,
      // Synthetic, bounded energy recovery. The coefficient is a sandbox
      // balancing parameter; it is not claimed as a recovered production rule.
      energyAtNextStart: round(clamp(terminalEnergy + night.recovery * PLAYABLE_TOUR_CONDITION_POLICY.energyPerRecoveryPoint, 1, 100)) }
  }).sort((a, b) => a.riderId.localeCompare(b.riderId))
  return conditionBody({ tourId, sourceRaceId: sourceSchedule.raceId, sourceStageId: sourceSchedule.stageId,
    targetStageId: targetSchedule.stageId, sourceStageNumber: sourceSchedule.stageNumber,
    sourceReceiptSha256, sourceEvidenceSha256, sourceDate: sourceSchedule.date, targetDate: targetSchedule.date, rows })
}

export function verifyPlayableTourConditionCarryover({ carryover, tourId, sourceSchedule, targetSchedule,
  sourceEvidence, sourceEvidenceSha256, sourceReceipt, sourceReceiptSha256, stageResults }) {
  fail(carryover && typeof carryover.sha256 === 'string', 'condition carryover is absent')
  const { sha256, ...body } = carryover
  fail(digest(body) === sha256, 'condition carryover hash mismatch')
  const expected = buildPlayableTourConditionCarryover({ tourId, sourceSchedule, targetSchedule, sourceEvidence,
    sourceEvidenceSha256, sourceReceipt, sourceReceiptSha256, stageResults })
  fail(JSON.stringify(carryover) === JSON.stringify(expected), 'condition carryover differs from independent physical reconstruction')
  return expected
}
