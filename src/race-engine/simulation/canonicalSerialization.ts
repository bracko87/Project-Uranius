/**
 * canonicalSerialization.ts
 *
 * Phase 2 canonical JSON serialization and deterministic hashing utilities
 * for the isolated TypeScript race engine.
 *
 * Goals:
 * - Provide a stable, portable canonical JSON representation.
 * - Provide a deterministic 64-bit hash over that representation.
 * - Stay dependency-free and environment-agnostic (browser, server, tests).
 * - Hash large canonical strings without allocating a second byte array.
 *
 * Constraints:
 * - No Math.random, crypto, TextEncoder, Date, or timers.
 * - No mutation of caller-provided objects.
 */

/**
 * CanonicalJsonPrimitive
 * Valid primitive types in canonical JSON.
 */
export type CanonicalJsonPrimitive =
  | string
  | number
  | boolean
  | null

/**
 * CanonicalJsonValue
 * Recursive union type describing the canonical JSON representation.
 */
export type CanonicalJsonValue =
  | CanonicalJsonPrimitive
  | readonly CanonicalJsonValue[]
  | Readonly<
      Record<
        string,
        CanonicalJsonValue
      >
    >

/**
 * isPlainObject
 * Checks whether a value is a plain object with prototype Object.prototype
 * or null.
 */
function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (
    value === null ||
    typeof value !== 'object'
  ) {
    return false
  }

  const prototype =
    Object.getPrototypeOf(value)

  return (
    prototype ===
      Object.prototype ||
    prototype === null
  )
}

/**
 * canonicalizeInternal
 * Internal recursive implementation that tracks visited objects to detect
 * cycles.
 *
 * @param value - input value to canonicalize
 * @param seen - active objects/arrays currently being traversed
 * @returns CanonicalJsonValue
 */
function canonicalizeInternal(
  value: unknown,
  seen: Set<object>,
): CanonicalJsonValue {
  if (value === null) {
    return null
  }

  const valueType =
    typeof value

  if (
    valueType === 'string' ||
    valueType === 'boolean'
  ) {
    return value as
      CanonicalJsonPrimitive
  }

  if (valueType === 'number') {
    const numericValue =
      value as number

    if (
      !Number.isFinite(
        numericValue,
      )
    ) {
      throw new Error(
        'Non-finite numbers are not allowed in canonical JSON',
      )
    }

    return numericValue
  }

  if (
    valueType === 'undefined' ||
    valueType === 'function' ||
    valueType === 'symbol' ||
    valueType === 'bigint'
  ) {
    throw new Error(
      `Unsupported value type for canonical JSON: ${valueType}`,
    )
  }

  if (value instanceof Date) {
    throw new Error(
      'Date instances are not allowed in canonical JSON',
    )
  }

  if (value instanceof Map) {
    throw new Error(
      'Map instances are not allowed in canonical JSON',
    )
  }

  if (value instanceof Set) {
    throw new Error(
      'Set instances are not allowed in canonical JSON',
    )
  }

  if (Array.isArray(value)) {
    const array =
      value as readonly unknown[]

    if (seen.has(array)) {
      throw new Error(
        'Circular reference detected during canonicalization',
      )
    }

    seen.add(array)

    try {
      const result:
        CanonicalJsonValue[] = []

      for (
        let index = 0;
        index < array.length;
        index += 1
      ) {
        const element =
          array[index]

        if (
          typeof element ===
          'undefined'
        ) {
          throw new Error(
            'Undefined array elements are not allowed in canonical JSON',
          )
        }

        result.push(
          canonicalizeInternal(
            element,
            seen,
          ),
        )
      }

      return result
    } finally {
      seen.delete(array)
    }
  }

  if (!isPlainObject(value)) {
    throw new Error(
      'Only plain objects are allowed in canonical JSON',
    )
  }

  const object =
    value as Record<
      string,
      unknown
    >

  if (seen.has(object)) {
    throw new Error(
      'Circular reference detected during canonicalization',
    )
  }

  seen.add(object)

  try {
    const keys =
      Object.keys(object)
        .sort(
          (left, right) =>
            left.localeCompare(
              right,
            ),
        )

    const result:
      Record<
        string,
        CanonicalJsonValue
      > = {}

    for (const key of keys) {
      const propertyValue =
        object[key]

      if (
        typeof propertyValue ===
        'undefined'
      ) {
        throw new Error(
          'Undefined object properties are not allowed in canonical JSON',
        )
      }

      result[key] =
        canonicalizeInternal(
          propertyValue,
          seen,
        )
    }

    return result
  } finally {
    seen.delete(object)
  }
}

/**
 * canonicalizeValue
 * Public entry point that converts an unknown value into a
 * CanonicalJsonValue.
 *
 * Behaviour:
 * - Preserves array order.
 * - Sorts object keys lexicographically.
 * - Rejects unsupported or unsafe types.
 * - Rejects circular references.
 * - Does not mutate input structures.
 */
export function canonicalizeValue(
  value: unknown,
): CanonicalJsonValue {
  return canonicalizeInternal(
    value,
    new Set(),
  )
}

/**
 * canonicalStringify
 * Returns the JSON.stringify representation of the canonicalized value.
 *
 * No pretty-print spacing is used.
 */
export function canonicalStringify(
  value: unknown,
): string {
  const canonical =
    canonicalizeValue(value)

  return JSON.stringify(
    canonical,
  )
}

/**
 * 64-bit FNV-1a hashing constants.
 */
type Fnv64State = {
  high: number
  low: number
}

const FNV_OFFSET_HIGH = 0xcbf29ce4
const FNV_OFFSET_LOW = 0x84222325
const FNV_PRIME_LOW = 0x1b3
const FNV_PRIME_HIGH = 0x100

const REPLACEMENT_CHARACTER_CODE_POINT =
  0xfffd

/** Observational counters used by the bounded BK6 profiling harness. */
const canonicalDiagnostics={hashValueCalls:0,canonicalTraversalPasses:0,fullScaleReceiptHashOperations:0}
export function resetCanonicalSerializationDiagnostics():void{
  canonicalDiagnostics.hashValueCalls=0
  canonicalDiagnostics.canonicalTraversalPasses=0
  canonicalDiagnostics.fullScaleReceiptHashOperations=0
}
export function readCanonicalSerializationDiagnostics(){return {...canonicalDiagnostics}}

function canonicalObjectKeyOrder(keys:string[]):string[]{
  const index=(key:string):number|null=>{
    if(!/^(0|[1-9][0-9]*)$/.test(key))return null
    const value=Number(key)
    return Number.isInteger(value)&&value>=0&&value<0xffffffff&&String(value)===key?value:null
  }
  // Object.keys already emits ECMAScript array-index keys first in ascending
  // numeric order. Preserve that JSON.stringify order and sort only the
  // remaining string keys, avoiding repeated regex/Number/locale comparisons
  // in the comparator for every entry of large receipts.
  let numericCount=0
  while(numericCount<keys.length&&index(keys[numericCount])!==null)numericCount+=1
  if(numericCount===0)return keys.sort((left,right)=>left.localeCompare(right))
  if(numericCount===keys.length)return keys
  const numericKeys=keys.slice(0,numericCount),stringKeys=keys.slice(numericCount)
  stringKeys.sort((left,right)=>left.localeCompare(right))
  return numericKeys.concat(stringKeys)
}

/**
 * hashByte
 * Applies one byte to the active FNV-1a hash.
 */
function hashByte(
  state: Fnv64State,
  byte: number,
): void {
  const low = (state.low ^ byte) >>> 0
  // FNV prime is 0x00000100_000001b3. The low-word product remains an
  // exactly represented integer (<2^53); carry plus the cross products gives
  // the identical modulo-2^64 result without per-byte BigInt allocation.
  const carry = Math.floor(
    (low * FNV_PRIME_LOW) / 0x100000000,
  )
  state.high = (
    Math.imul(state.high, FNV_PRIME_LOW) +
    Math.imul(low, FNV_PRIME_HIGH) +
    carry
  ) >>> 0
  state.low = Math.imul(low, FNV_PRIME_LOW) >>> 0
}

/**
 * hashCodePointAsUtf8
 * Applies one Unicode code point to the active hash using the same UTF-8 byte
 * representation previously produced by utf8Encode().
 *
 * Returning the updated hash avoids creating a potentially huge number[] for
 * the complete canonical string.
 */
function hashCodePointAsUtf8(
  state: Fnv64State,
  codePoint: number,
): void {
  if (codePoint <= 0x7f) {
    hashByte(state, codePoint)
    return
  }

  if (codePoint <= 0x7ff) {
    hashByte(state, 0xc0 | (codePoint >> 6))
    hashByte(state, 0x80 | (codePoint & 0x3f))
    return
  }

  if (codePoint <= 0xffff) {
    hashByte(state, 0xe0 | (codePoint >> 12))
    hashByte(state, 0x80 | ((codePoint >> 6) & 0x3f))
    hashByte(state, 0x80 | (codePoint & 0x3f))
    return
  }

  hashByte(state, 0xf0 | (codePoint >> 18))
  hashByte(state, 0x80 | ((codePoint >> 12) & 0x3f))
  hashByte(state, 0x80 | ((codePoint >> 6) & 0x3f))
  hashByte(state, 0x80 | (codePoint & 0x3f))
}

/**
 * deterministicHashString
 * Computes a deterministic 64-bit FNV-1a hash of a UTF-8 string.
 *
 * Important:
 * - UTF-8 bytes are hashed incrementally.
 * - No byte array proportional to input length is allocated.
 * - Valid surrogate pairs are encoded as four-byte UTF-8 sequences.
 * - Unpaired surrogates use U+FFFD, matching the previous implementation.
 * - Existing hashes remain unchanged because the byte sequence and FNV-1a
 *   operations are identical.
 */
export function deterministicHashString(
  input: string,
): string {
  const hash: Fnv64State = {
    high: FNV_OFFSET_HIGH,
    low: FNV_OFFSET_LOW,
  }

  hashUtf8TextInto(hash, input)

  return formatFnv64(hash)
}

function hashUtf8TextInto(hash: Fnv64State, input: string): void {

  let index = 0

  while (
    index <
    input.length
  ) {
    const codeUnit =
      input.charCodeAt(
        index,
      )

    // Canonical race receipts are dominated by ASCII keys, punctuation and
    // numeric text. Hash those bytes directly and reserve surrogate handling
    // for the non-ASCII path without changing the UTF-8 byte stream.
    if (codeUnit <= 0x7f) {
      hashByte(hash, codeUnit)
      index += 1
      continue
    }

    if (
      codeUnit >= 0xd800 &&
      codeUnit <= 0xdbff
    ) {
      if (
        index + 1 <
        input.length
      ) {
        const nextCodeUnit =
          input.charCodeAt(
            index + 1,
          )

        if (
          nextCodeUnit >=
            0xdc00 &&
          nextCodeUnit <=
            0xdfff
        ) {
          const codePoint =
            (
              (
                codeUnit -
                0xd800
              ) <<
              10
            ) +
            (
              nextCodeUnit -
              0xdc00
            ) +
            0x10000

          hashCodePointAsUtf8(hash, codePoint)

          index += 2
          continue
        }
      }

      hashCodePointAsUtf8(hash, REPLACEMENT_CHARACTER_CODE_POINT)

      index += 1
      continue
    }

    if (
      codeUnit >= 0xdc00 &&
      codeUnit <= 0xdfff
    ) {
      hashCodePointAsUtf8(hash, REPLACEMENT_CHARACTER_CODE_POINT)

      index += 1
      continue
    }

    hashCodePointAsUtf8(hash, codeUnit)

    index += 1
  }

}

function formatFnv64(hash: Fnv64State): string {
  return hash.high.toString(16).padStart(8, '0') +
    hash.low.toString(16).padStart(8, '0')
}

/**
 * deterministicHashValue
 * Hashes an arbitrary value by first canonicalizing it and then hashing its
 * canonical JSON string.
 */
export function deterministicHashValue(
  value: unknown,
): string {
  canonicalDiagnostics.hashValueCalls+=1
  canonicalDiagnostics.canonicalTraversalPasses+=1
  if(value!==null&&typeof value==='object'&&'physicalMode' in value&&'ticks' in value&&'classification' in value)
    canonicalDiagnostics.fullScaleReceiptHashOperations+=1
  const hash: Fnv64State = {high:FNV_OFFSET_HIGH,low:FNV_OFFSET_LOW}
  hashCanonicalJsonValueInto(hash,value,new Set<object>())
  return formatFnv64(hash)
}

/** Count the UTF-8 bytes of ordinary JSON without materializing the full
 * serialization string. Intended for very large deterministic race receipts. */
export function serializedJsonUtf8ByteLength(value:unknown):number {
  const seen=new Set<object>()
  const stringBytes=(text:string)=>{
    let bytes=0
    for(let i=0;i<text.length;i+=1){
      const code=text.charCodeAt(i)
      if(code<=0x7f)bytes+=1
      else if(code<=0x7ff)bytes+=2
      else if(code>=0xd800&&code<=0xdbff&&i+1<text.length&&text.charCodeAt(i+1)>=0xdc00&&text.charCodeAt(i+1)<=0xdfff){bytes+=4;i+=1}
      else bytes+=3
    }
    return bytes
  }
  const visit=(item:unknown):number=>{
    if(item===null)return 4
    const kind=typeof item
    if(kind==='string')return stringBytes(JSON.stringify(item) as string)
    if(kind==='boolean')return item?4:5
    if(kind==='number'){
      if(!Number.isFinite(item as number))return 4
      return (JSON.stringify(item) as string).length
    }
    if(kind==='undefined'||kind==='function'||kind==='symbol')return 0
    if(kind==='bigint')throw new Error('Do not know how to serialize a BigInt')
    if(item instanceof Date){const serialized=JSON.stringify(item);return serialized===undefined?0:stringBytes(serialized)}
    if(item instanceof Map||item instanceof Set)return 2
    if(Array.isArray(item)){
      if(seen.has(item))throw new Error('Converting circular structure to JSON')
      seen.add(item)
      try{
        let bytes=2
        for(let i=0;i<item.length;i+=1){if(i>0)bytes+=1;const child=item[i];bytes+=child===undefined||typeof child==='function'||typeof child==='symbol'?4:visit(child)}
        return bytes
      }finally{seen.delete(item)}
    }
    if(typeof item==='object'){
      const object=item as Record<string,unknown>
      if(seen.has(object))throw new Error('Converting circular structure to JSON')
      seen.add(object)
      try{
        let bytes=2,emitted=0
        for(const key of Object.keys(object)){
          const child=object[key]
          if(child===undefined||typeof child==='function'||typeof child==='symbol')continue
          if(emitted>0)bytes+=1
          bytes+=stringBytes(JSON.stringify(key))+1+visit(child);emitted+=1
        }
        return bytes
      }finally{seen.delete(object)}
    }
    return 0
  }
  return visit(value)
}

function hashTokenInto(hash:Fnv64State,value:string):void {
  hashUtf8TextInto(hash,value)
}

function hashCanonicalJsonValueInto(hash:Fnv64State,value:unknown,seen:Set<object>):void {
  if(value===null){hashTokenInto(hash,'null');return}
  const kind=typeof value
  if(kind==='string'){hashTokenInto(hash,JSON.stringify(value) as string);return}
  if(kind==='boolean'){hashTokenInto(hash,value?'true':'false');return}
  if(kind==='number'){
    if(!Number.isFinite(value as number))throw new Error('Non-finite numbers are not allowed in canonical JSON')
    hashTokenInto(hash,JSON.stringify(value) as string);return
  }
  if(kind==='undefined'||kind==='function'||kind==='symbol'||kind==='bigint')
    throw new Error(`Unsupported value type for canonical JSON: ${kind}`)
  if(value instanceof Date)throw new Error('Date instances are not allowed in canonical JSON')
  if(value instanceof Map)throw new Error('Map instances are not allowed in canonical JSON')
  if(value instanceof Set)throw new Error('Set instances are not allowed in canonical JSON')
  if(Array.isArray(value)){
    if(seen.has(value))throw new Error('Circular reference detected during canonicalization')
    seen.add(value)
    try{
      hashByte(hash,0x5b)
      for(let index=0;index<value.length;index+=1){
        if(index>0)hashByte(hash,0x2c)
        const element=value[index]
        if(typeof element==='undefined')throw new Error('Undefined array elements are not allowed in canonical JSON')
        hashCanonicalJsonValueInto(hash,element,seen)
      }
      hashByte(hash,0x5d)
    }finally{seen.delete(value)}
    return
  }
  if(!isPlainObject(value))throw new Error('Only plain objects are allowed in canonical JSON')
  const object=value as Record<string,unknown>
  if(seen.has(object))throw new Error('Circular reference detected during canonicalization')
  seen.add(object)
  try{
    // canonicalizeInternal assigns lexical keys into a normal object. JSON.stringify
    // then emits integer-index keys first in ascending numeric order, followed by
    // the remaining lexical keys. Match that historical byte order exactly.
    const keys=canonicalObjectKeyOrder(Object.keys(object))
    hashByte(hash,0x7b)
    let emitted=0
    for(const key of keys){
      const propertyValue=object[key]
      if(typeof propertyValue==='undefined')throw new Error('Undefined object properties are not allowed in canonical JSON')
      // canonicalizeInternal assigns into `{}`; JavaScript treats an own
      // `__proto__` key as a prototype setter instead of an enumerable member.
      // Validate its value and preserve that exact historical hash behavior.
      if(key==='__proto__'){
        canonicalizeInternal(propertyValue,seen)
        continue
      }
      if(emitted>0)hashByte(hash,0x2c)
      hashTokenInto(hash,JSON.stringify(key))
      hashByte(hash,0x3a)
      hashCanonicalJsonValueInto(hash,propertyValue,seen)
      emitted+=1
    }
    hashByte(hash,0x7d)
  }finally{seen.delete(object)}
}

/**
 * CanonicalHashedValue
 * Convenience structure bundling canonical JSON with its deterministic hash.
 */
export interface CanonicalHashedValue {
  readonly canonicalJson: string
  readonly hash: string
}

/**
 * createCanonicalHashedValue
 * Produces both the canonical JSON string and deterministic hash in a single
 * canonicalization/stringification pass.
 */
export function createCanonicalHashedValue(
  value: unknown,
): CanonicalHashedValue {
  const canonical =
    canonicalizeValue(value)

  const canonicalJson =
    JSON.stringify(canonical)

  const hash =
    deterministicHashString(
      canonicalJson,
    )

  return {
    canonicalJson,
    hash,
  }
}
