import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runCombinedGroupPursuitPhysicalStage,runCombinedCrosswindEchelonPhysicalStage,
 runCombinedIncidentEquipmentPhysicalStage} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'

const load=(name:'BK2'|'BK3'|'BK4')=>JSON.parse(readFileSync(`tests/fixtures/bk6-legacy/${name}-evidence.json`,'utf8'))
const cases=[
 ['BK2',runCombinedGroupPursuitPhysicalStage(load('BK2')),'72635c295073dc23'],
 ['BK3',runCombinedCrosswindEchelonPhysicalStage(load('BK3')),'759b80c5036471bb'],
 ['BK4',runCombinedIncidentEquipmentPhysicalStage(load('BK4')),'a2766d3c06125cd1'],
] as const
for(const [name,receipt,expected] of cases){
 console.log(`${name}_LEGACY_HASH=${receipt.hash}`)
 assert.equal(receipt.hash,expected,`${name} historical canonical receipt hash`)
}
console.log('PASS 3/3 pre-contact BK2/BK3/BK4 receipt hashes from committed synthetic fixtures')
