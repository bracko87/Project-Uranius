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

export function buildPlayableSandboxResults({ evidence, receipt, managerByTeam, openingDate }) {
  if (!evidence || evidence.provenance !== 'synthetic_review_fixture' || !receipt || !Array.isArray(receipt.classification) ||
      !receipt.classification.length || !managerByTeam || typeof managerByTeam !== 'object') throw new Error('Complete audited synthetic BK6 receipt required')
  const { raceId, stageId, riders } = evidence.stage
  if (!uuid(raceId) || !uuid(stageId) || new Set(riders.map(r => r.riderId)).size !== riders.length) throw new Error('Frozen race identity or roster is invalid')
  const byId = new Map(riders.map(r => [r.riderId, r]))
  const physical = [...receipt.classification].sort((a,b) => a.rank-b.rank)
  if (new Set(physical.map(x => x.riderId)).size !== physical.length || physical.some((row,index) => !byId.has(row.riderId) || row.rank !== index+1 ||
      !Number.isFinite(row.finishTimeSeconds) || row.finishTimeSeconds < 0)) throw new Error('Physical classification is incomplete, duplicated, or outside the frozen roster')
  // The audited physical receipt lists finishers only. A frozen starter absent
  // from that complete receipt is recorded as DNF, never assigned a time/rank.
  const resultRows = riders.map(rider => {
    const row = physical.find(candidate => candidate.riderId === rider.riderId)
    return row
      ? { raceId, stageId, riderId: row.riderId, teamId: rider.teamId, riderName: rider.riderName, teamName: rider.teamName,
          status: 'finished', rank: row.rank, elapsedSeconds: Math.floor(row.finishTimeSeconds), penaltySeconds: 0 }
      : { raceId, stageId, riderId: rider.riderId, teamId: rider.teamId, riderName: rider.riderName, teamName: rider.teamName,
          status: 'dnf', rank: null, elapsedSeconds: null, penaltySeconds: 0 }
  })
  const pointId = deterministicUuid(`${raceId}:${stageId}:one-day-road-finish`)
  const pointRows = physical.flatMap(row => {
    const pointsAwarded = finishPoints[row.rank - 1] ?? 0
    if (!pointsAwarded) return []
    return [{ raceId, stageId, pointId, riderId: row.riderId, teamId: byId.get(row.riderId).teamId,
      pointsAwarded, bonusSecondsAwarded: 0, pointType: 'FINISH' }]
  })
  const classification = projectOriginalClassifications({ raceId,
    stages: [{ raceId, stageId, stageNumber: 1, weatherCancelled: false }], results: resultRows, pointRows, youngRiderIds: [],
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
    policy: PLAYABLE_RESULTS_POLICY })
}
