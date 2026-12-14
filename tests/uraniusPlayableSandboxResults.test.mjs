import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPlayableSandboxResults, PLAYABLE_RESULTS_POLICY } from '../scripts/uranius-playable-sandbox-results.mjs'

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const teamA = id(9101), teamB = id(9102), raceId = id(9300), stageId = id(9301)
const evidence = { provenance:'synthetic_review_fixture', stage:{ raceId,stageId,riders:[
  { riderId:id(9200),teamId:teamA,riderName:'A1',teamName:'Team A' },
  { riderId:id(9201),teamId:teamA,riderName:'A2',teamName:'Team A' },
  { riderId:id(9210),teamId:teamB,riderName:'B1',teamName:'Team B' },
  { riderId:id(9211),teamId:teamB,riderName:'B2',teamName:'Team B' },
] } }
const receipt = { hash:'a'.repeat(64),classification:[
  {riderId:id(9200),rank:1,finishTimeSeconds:100}, {riderId:id(9210),rank:2,finishTimeSeconds:102},
  {riderId:id(9201),rank:3,finishTimeSeconds:104}, {riderId:id(9211),rank:4,finishTimeSeconds:106},
] }

test('playtest classification, ranking and explicitly synthetic balanced credits reconcile', () => {
  const result=buildPlayableSandboxResults({evidence,receipt,managerByTeam:{[teamA]:id(9001),[teamB]:id(9002)},openingDate:'2026-12-13'})
  assert.equal(result.policy.version,'synthetic_local_playtest_financial_v1')
  assert.deepEqual(result.authority,{official:false,production:false,hosted:false})
  assert.deepEqual(result.classification.general.map(row=>row.riderId),receipt.classification.map(row=>row.riderId))
  assert.equal(result.stageResults.length,4)
  assert.deepEqual(result.rankings.map(row=>row.points),[25,20,16,14])
  assert.equal(result.transactions.reduce((sum,row)=>sum+row.grossCredits,0),
    PLAYABLE_RESULTS_POLICY.oneDayPrizeCredits*PLAYABLE_RESULTS_POLICY.riderPrizePoolShare/100_000)
  for (const transaction of result.transactions) {
    assert.equal(transaction.netCredits+transaction.taxCredits,transaction.grossCredits)
    assert.equal(transaction.entries.reduce((sum,entry)=>sum+entry.amount,0),0)
  }
  assert.equal(result.notifications.length,2)
})

test('result finalization rejects missing roster membership and incomplete ownership', () => {
  assert.throws(()=>buildPlayableSandboxResults({evidence,receipt:{...receipt,classification:[...receipt.classification,
    {riderId:id(9999),rank:5,finishTimeSeconds:105}]},managerByTeam:{[teamA]:id(9001),[teamB]:id(9002)}}),/incomplete, duplicated, or outside/)
  assert.throws(()=>buildPlayableSandboxResults({evidence,receipt,managerByTeam:{[teamA]:id(9001)}}),/Every team must map/)
})

test('a started rider omitted from the audited finisher set remains an unranked DNF', () => {
  const partial={...receipt,classification:receipt.classification.slice(0,3)}
  const result=buildPlayableSandboxResults({evidence,receipt:partial,managerByTeam:{[teamA]:id(9001),[teamB]:id(9002)}})
  const dnf=result.stageResults.find(row=>row.riderId===id(9211))
  assert.equal(dnf.status,'dnf');assert.equal(dnf.rank,null);assert.equal(dnf.elapsedSeconds,null)
  assert.equal(result.classification.general.some(row=>row.riderId===id(9211)),false,'DNF riders do not enter GC')
})

test('accepted sporting OTL keeps physical finish evidence while excluding riders from awards and GC', () => {
  const sportingProjection={physicalStateUnchanged:true,rows:receipt.classification.map((row,index)=>({riderId:row.riderId,
    status:index===0||index===2?'finished':'otl',physicalRank:row.rank,physicalElapsedSeconds:row.finishTimeSeconds,
    sportingRank:index===0?1:index===2?2:null,sportingElapsedSeconds:index===0?100:index===2?101:null}))}
  const result=buildPlayableSandboxResults({evidence,receipt,sportingProjection,
    managerByTeam:{[teamA]:id(9001),[teamB]:id(9002)},openingDate:'2026-12-13'})
  assert.deepEqual(result.stageResults.map(row=>row.status),['finished','finished','otl','otl'])
  assert.deepEqual(result.classification.general.map(row=>row.riderId),[id(9200),id(9201)])
  assert.deepEqual(result.rankings.map(row=>row.riderId),[id(9200),id(9201)])
  assert.equal(result.sourcePhysicalReceiptHash,receipt.hash,'OTL projection does not rewrite physical source evidence')
  assert.throws(()=>buildPlayableSandboxResults({evidence,receipt,sportingProjection:{...sportingProjection,
    rows:sportingProjection.rows.map((row,index)=>index===0?{...row,physicalElapsedSeconds:row.physicalElapsedSeconds+1}:row)},
    managerByTeam:{[teamA]:id(9001),[teamB]:id(9002)}}),/does not reconcile/)
})
