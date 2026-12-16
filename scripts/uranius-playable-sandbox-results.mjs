import { createHash } from 'node:crypto'
import { projectOriginalClassifications } from './uranius-original-classification-preview.mjs'
import { reviewPrizeSettlement } from './uranius-prize-settlement-preview.mjs'

export const PLAYABLE_RESULTS_POLICY = Object.freeze({
  version: 'synthetic_local_playtest_financial_v1',
  provenance: 'synthetic_review_fixture',
  initialTeamCredits: 10_000,
  oneDayPrizeCredits: 10_000,
  riderPrizePoolShare: 80_000,
  teamPrizePoolShare: 20_000,
  riderFinishDistribution: Object.freeze([50_000, 25_000, 15_000, 10_000]),
  taxRateBps: 0,
})
const finishPoints = Object.freeze([25, 20, 16, 14, 12, 10, 8, 6, 4, 2])
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
const deterministicUuid = value => {
  const bytes = createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 32).split('')
  bytes[12] = '4'; bytes[16] = '8'
  const hex = bytes.join('')
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`
}
const roundPercent = (amount, milliPercent) => Number((BigInt(amount) * BigInt(milliPercent) + 50_000n) / 100_000n)

export function buildPlayableSandboxResults({ evidence, receipt, managerByTeam, openingDate, sportingProjection = null }) {
  if (!evidence || evidence.provenance !== 'synthetic_review_fixture' || !receipt || !Array.isArray(receipt.classification) ||
      !receipt.classification.length || !managerByTeam || typeof managerByTeam !== 'object') throw new Error('Complete audited synthetic BK6 receipt required')
  const { raceId, stageId, riders } = evidence.stage
  if (!uuid(raceId) || !uuid(stageId) || new Set(riders.map(r => r.riderId)).size !== riders.length) throw new Error('Frozen race identity or roster is invalid')
  const byId = new Map(riders.map(r => [r.riderId, r]))
  const lifecycleEnabled=evidence.riderLifecycleVersion==='043AB01_bk6_rider_lifecycle_v1'
  const withdrawals=receipt.withdrawalEvents??[]
  if(!Array.isArray(withdrawals)||lifecycleEnabled&&(!receipt.riderLifecycle||receipt.riderLifecycle.version!==evidence.riderLifecycleVersion)||
    !lifecycleEnabled&&(withdrawals.length||receipt.riderLifecycle!==undefined))throw new Error('Receipt rider lifecycle does not match the frozen sandbox opt-in')
  const withdrawalByRider=new Map()
  for(const event of withdrawals){
    if(!event||!byId.has(event.riderId)||!['voluntary','medical','mechanical'].includes(event.reason)||withdrawalByRider.has(event.riderId)||
      receipt.riderLifecycle.statusByRider?.[event.riderId]!=='withdrawn')throw new Error('Audited withdrawal history is malformed or inconsistent')
    withdrawalByRider.set(event.riderId,event)
  }
  if(lifecycleEnabled&&riders.some(r=>((receipt.riderLifecycle.statusByRider[r.riderId]==='withdrawn')!==withdrawalByRider.has(r.riderId))))
    throw new Error('Terminal withdrawn riders do not match the receipt withdrawal history')
  const physical = (evidence.individualTimeTrial
    ? receipt.classification.filter(row=>row.status==='finished').map(row=>({...row,finishTimeSeconds:row.elapsedSeconds}))
    : receipt.classification).slice().sort((a,b) => a.rank-b.rank)
  if (new Set(physical.map(x => x.riderId)).size !== physical.length || physical.some((row,index) => !byId.has(row.riderId) || row.rank !== index+1 ||
      !Number.isFinite(row.finishTimeSeconds) || row.finishTimeSeconds < 0)) throw new Error('Physical classification is incomplete, duplicated, or outside the frozen roster')
  let sportingById = null
  if (sportingProjection !== null) {
    if (!Array.isArray(sportingProjection.rows) || sportingProjection.rows.length !== physical.length ||
        sportingProjection.physicalStateUnchanged !== true || new Set(sportingProjection.rows.map(row => row.riderId)).size !== sportingProjection.rows.length)
      throw new Error('Independently audited sporting projection is incomplete')
    sportingById = new Map(sportingProjection.rows.map(row => [row.riderId, row]))
    if (physical.some(row => {
      const projected = sportingById.get(row.riderId)
      return !projected || projected.physicalRank !== row.rank || projected.physicalElapsedSeconds !== row.finishTimeSeconds ||
        !['finished', 'otl'].includes(projected.status) ||
        (projected.status === 'finished' && (!Number.isSafeInteger(projected.sportingRank) || projected.sportingRank < 1 ||
          !Number.isFinite(projected.sportingElapsedSeconds) || projected.sportingElapsedSeconds < 0)) ||
        (projected.status === 'otl' && (projected.sportingRank !== null || projected.sportingElapsedSeconds !== null))
    })) throw new Error('Sporting projection does not reconcile to the audited physical classification')
    const ranks = sportingProjection.rows.filter(row => row.status === 'finished').map(row => row.sportingRank).sort((a,b) => a-b)
    if (ranks.some((rank,index) => rank !== index + 1)) throw new Error('Sporting projection ranks are incomplete or duplicated')
  }
  // The audited physical receipt lists physical finishers only. A frozen
  // starter absent from it is DNF. A physical finisher outside the frozen
  // sporting limit remains physically classified but is recorded as OTL.
  const resultRows = riders.map(rider => {
    const row = physical.find(candidate => candidate.riderId === rider.riderId)
    const sporting = row ? sportingById?.get(row.riderId) : null
    return row && (!sportingById || sporting.status === 'finished')
      ? { raceId, stageId, riderId: row.riderId, teamId: rider.teamId, riderName: rider.riderName, teamName: rider.teamName,
          status: 'finished', rank: sporting?.sportingRank ?? row.rank,
          elapsedSeconds: Math.floor(sporting?.sportingElapsedSeconds ?? row.finishTimeSeconds), penaltySeconds: 0 }
      : row && sportingById
        ? { raceId, stageId, riderId: row.riderId, teamId: rider.teamId, riderName: rider.riderName, teamName: rider.teamName,
            status: 'otl', rank: null, elapsedSeconds: null, penaltySeconds: 0 }
      : { raceId, stageId, riderId: rider.riderId, teamId: rider.teamId, riderName: rider.riderName, teamName: rider.teamName,
          status: withdrawalByRider.has(rider.riderId)?'abandoned':'dnf', rank: null, elapsedSeconds: null, penaltySeconds: 0 }
  })
  // The source-aligned classification preview has no OTL row contract. Map
  // OTL to its non-classified DNF input there, retaining OTL in the sandbox
  // stage ledger and the physical receipt.
  const classificationInputRows = resultRows.map(row => row.status === 'otl'||row.status==='abandoned' ? { ...row, status: 'dnf' } : row)
  const pointId = deterministicUuid(`${raceId}:${stageId}:one-day-road-finish`)
  const pointRows = physical.flatMap(row => {
    const sporting = sportingById?.get(row.riderId)
    if (sportingById && sporting.status !== 'finished') return []
    const pointsAwarded = finishPoints[(sporting?.sportingRank ?? row.rank) - 1] ?? 0
    if (!pointsAwarded) return []
    return [{ raceId, stageId, pointId, riderId: row.riderId, teamId: byId.get(row.riderId).teamId,
      pointsAwarded, bonusSecondsAwarded: 0, pointType: 'FINISH' }]
  })
  const classification = projectOriginalClassifications({ raceId,
    stages: [{ raceId, stageId, stageNumber: 1, weatherCancelled: false }], results: classificationInputRows, pointRows, youngRiderIds: [],
    coverage: { points: 'complete', penalties: 'complete', young: 'complete' } })
  const managerByTeamKeys = Object.keys(managerByTeam)
  if (riders.some(r => !managerByTeamKeys.includes(r.teamId) || !uuid(managerByTeam[r.teamId]))) throw new Error('Every team must map to a local test manager')
  const transactions = []
  const awards = []
  const prizeRule = { code: 'race_prize', isTaxable: false, taxRateBps: PLAYABLE_RESULTS_POLICY.taxRateBps, provenance: 'synthetic_review_fixture' }
  for (const [index,row] of classification.general.slice(0, PLAYABLE_RESULTS_POLICY.riderFinishDistribution.length).entries()) {
    const grossCredits = roundPercent(PLAYABLE_RESULTS_POLICY.oneDayPrizeCredits,
      Math.round(PLAYABLE_RESULTS_POLICY.riderPrizePoolShare * PLAYABLE_RESULTS_POLICY.riderFinishDistribution[index] / 100_000))
    if (grossCredits <= 0) continue
    const sourceKey = `playtest-rider-finish:${raceId}:${stageId}:${row.riderId}:${row.rank}`
    const award = { awardId: deterministicUuid(sourceKey), raceId, stageId, clubId: row.teamId, grossCash: grossCredits,
      provenance: 'synthetic_review_fixture' }
    const posting = reviewPrizeSettlement({ award, policy: prizeRule })
    transactions.push({ sourceKey, accountId: row.teamId, grossCredits: posting.receipt.grossCash,
      taxCredits: posting.receipt.taxCash, netCredits: posting.receipt.netCash, entries: posting.postings[0].entries.map(entry => ({
        account: entry.account === 'TREASURY' ? 'sandbox:treasury' : entry.account === 'TAX_AUTHORITY' ? 'sandbox:tax' : `team:${row.teamId}`,
        amount: entry.amount,
      })) })
    awards.push({ sourceKey, riderId: row.riderId, teamId: row.teamId, rank: row.rank, grossCredits })
  }
  const winningTeam = classification.team[0]
  if (winningTeam) {
    const grossCredits = roundPercent(PLAYABLE_RESULTS_POLICY.oneDayPrizeCredits, PLAYABLE_RESULTS_POLICY.teamPrizePoolShare)
    const sourceKey = `playtest-team-finish:${raceId}:${stageId}:${winningTeam.teamId}:1`
    const award = { awardId: deterministicUuid(sourceKey), raceId, stageId, clubId: winningTeam.teamId, grossCash: grossCredits,
      provenance: 'synthetic_review_fixture' }
    const posting = reviewPrizeSettlement({ award, policy: prizeRule })
    transactions.push({ sourceKey, accountId: winningTeam.teamId, grossCredits: posting.receipt.grossCash,
      taxCredits: posting.receipt.taxCash, netCredits: posting.receipt.netCash, entries: posting.postings[0].entries.map(entry => ({
        account: entry.account === 'TREASURY' ? 'sandbox:treasury' : entry.account === 'TAX_AUTHORITY' ? 'sandbox:tax' : `team:${winningTeam.teamId}`,
        amount: entry.amount,
      })) })
    awards.push({ sourceKey, riderId: null, teamId: winningTeam.teamId, rank: 1, grossCredits })
  }
  const rankings = classification.points.flatMap(row => row.points > 0 ? [{
    sourceKey: `playtest-ranking:${raceId}:${stageId}:${row.riderId}:finish`, managerId: managerByTeam[row.teamId],
    teamId: row.teamId, riderId: row.riderId, points: row.points,
  }] : [])
  const stageResults = resultRows.map(row => ({ raceId,stageId,riderId:row.riderId,teamId:row.teamId,status:row.status,
    rank:row.rank,elapsedSeconds:row.elapsedSeconds,penaltySeconds:row.penaltySeconds }))
  const classifications = []
  for (const kind of ['general','points','mountain','young','team']) {
    const rows = classification[kind]
    if (!Array.isArray(rows)) continue
    for (const row of rows) classifications.push({ classification: kind, rank: row.rank,
      participantId: row.riderId ?? `team:${row.teamId}`, teamId: row.teamId,
      seconds: row.totalTimeSeconds ?? null, points: row.points ?? null })
  }
  const notifications = [...new Set(Object.values(managerByTeam))].map(managerId => ({ managerId, kind: 'sandbox_race_complete',
    payload: { raceId, stageId, receiptHash: receipt.hash ?? null } }))
  return Object.freeze({ version: PLAYABLE_RESULTS_POLICY.version, provenance: PLAYABLE_RESULTS_POLICY.provenance,
    raceId, stageId, openingDate, authority: Object.freeze({ official: false, production: false, hosted: false }),
    sourcePhysicalReceiptHash: receipt.hash ?? null, classification, stageResults, awards, rankings, transactions, classifications, notifications,
    abandonmentHistory:Object.freeze([...withdrawals].map(event=>Object.freeze({eventId:event.eventId,riderId:event.riderId,teamId:byId.get(event.riderId).teamId,
      reason:event.reason,tickIndex:event.tickIndex,raceSecond:event.raceSecond}))),
    policy: PLAYABLE_RESULTS_POLICY })
}
