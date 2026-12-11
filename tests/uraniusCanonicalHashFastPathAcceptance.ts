import assert from 'node:assert/strict'
import { canonicalStringify, deterministicHashString, deterministicHashValue, serializedJsonUtf8ByteLength } from '../src/race-engine/simulation/canonicalSerialization'

const OFFSET = BigInt('14695981039346656037')
const PRIME = BigInt('1099511628211')
const MASK = BigInt('0xffffffffffffffff')

function legacyBigIntHash(input: string): string {
  let hash = OFFSET
  for (const byte of Buffer.from(input, 'utf8')) {
    hash = ((hash ^ BigInt(byte)) * PRIME) & MASK
  }
  return hash.toString(16).padStart(16, '0')
}

const cases = [
  '',
  'a',
  'Project Uranius deterministic receipt',
  'café, Düsseldorf, Łódź',
  '🚴‍♀️🏔️🌧️',
  '\ud800',
  '\udfff',
  '\ud800A\udfff',
  JSON.stringify({ riders: [1, 2, 3], energy: 0.000001 }),
]

for (let seed = 0; seed < 100; seed += 1) {
  let value = seed
  let generated = ''
  for (let index = 0; index < 64; index += 1) {
    value = (value * 1664525 + 1013904223) >>> 0
    generated += String.fromCharCode(value & 0xffff)
  }
  cases.push(generated)
}

for (const input of cases) {
  assert.equal(
    deterministicHashString(input),
    legacyBigIntHash(input),
    `FNV-1a compatibility mismatch for input length ${input.length}`,
  )
}

const values:unknown[]=[null,true,false,0,-0,1e-8,'quote " slash \\ newline\n astral ðŸš´',
  [1,'two',null,{z:3,a:2}],{unicode:'ÅÃ³dÅº',nested:{enabled:true,count:4.5}},
  JSON.parse('{"__proto__":{"ignored":true},"a":1}')]
// JSON.stringify emits canonical integer-index keys numerically even though
// canonicalizeInternal first inserts all keys lexically.
values.push(
 JSON.parse('{"10":"ten","2":"two","1":"one","alpha":"a"}'),
 JSON.parse('{"outer":{"10":"ten","2":"two","1":"one","x":"x"},"1":"root-one","0":"root-zero"}'),
 JSON.parse('{"2":"two","10":"ten","01":"leading","4294967295":"not-index","4294967294":"last-index","-1":"negative","1.0":"decimal","1":"one"}'),
 Object.fromEntries([['z',1],['10','ten'],['b',2],['2','two'],['1','one'],['4294967294','max-index'],['4294967295','not-index']]),
)
for(let seed=0;seed<100;seed+=1){values.push({seed,rows:Array.from({length:seed%13},(_,i)=>({id:i,score:(seed*17+i*31)%101,active:i%2===0}))})}
for(const value of values){
 assert.equal(deterministicHashValue(value),deterministicHashString(canonicalStringify(value)),
  'incremental canonical value hashing must exactly match the frozen canonical JSON digest')
 assert.equal(serializedJsonUtf8ByteLength(value),Buffer.byteLength(JSON.stringify(value),'utf8'),
  'incremental ordinary JSON byte count must match JSON.stringify')
}
const cyclic:any={};cyclic.self=cyclic
assert.throws(()=>deterministicHashValue(cyclic),/Circular reference/)
assert.throws(()=>deterministicHashValue({invalid:undefined}),/Undefined object properties/)

console.log(`PASS ${cases.length}/${cases.length} exact legacy FNV-1a string hashes and ${values.length} streaming canonical-value hash equivalence cases`)
