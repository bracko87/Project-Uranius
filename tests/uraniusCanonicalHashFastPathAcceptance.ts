import assert from 'node:assert/strict'
import { deterministicHashString } from '../src/race-engine/simulation/canonicalSerialization'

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

console.log(`PASS ${cases.length}/${cases.length} exact legacy FNV-1a hash cases`)
