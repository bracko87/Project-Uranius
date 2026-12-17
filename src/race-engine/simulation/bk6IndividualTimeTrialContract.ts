import {deterministicHashValue} from './canonicalSerialization'

/**
 * First additive BK6 individual-time-trial contract milestone.
 *
 * This freezes staggered starts and derives per-rider elapsed classification
 * from audited absolute finish timestamps. It is not yet admitted by the BK6
 * physical runner; movement isolation and independent receipt auditing remain
 * a later integration gate.
 */
export const BK6_ITT_START_SCHEDULE_VERSION='043BK6_ITT_staggered_start_v1' as const
export const BK6_ITT_DRAFTING_POLICY='no_competitor_drafting_v1' as const

export type BK6ITTStartEntry=Readonly<{riderId:string;startOrder:number;startRaceSecond:number}>
export type BK6ITTStartSchedule=Readonly<{
 version:typeof BK6_ITT_START_SCHEDULE_VERSION
 tickSeconds:number
 startIntervalSeconds:number
 draftingPolicy:typeof BK6_ITT_DRAFTING_POLICY
 entries:readonly BK6ITTStartEntry[]
 sha256:string
}>
export type BK6ITTFinish=Readonly<{riderId:string;finishRaceSecond:number}>
export type BK6ITTClassificationRow=Readonly<{riderId:string;startOrder:number;startRaceSecond:number;finishRaceSecond:number|null;
 elapsedSeconds:number|null;status:'finished'|'dnf';rank:number|null}>

function fail(ok:unknown,message:string):asserts ok {if(!ok)throw new Error(`BK6 ITT contract: ${message}`)}
const exact=(value:object,keys:readonly string[])=>Object.keys(value).sort().join(',')===keys.slice().sort().join(',')
const validId=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.trim()===value&&value.length<=128
const body=(schedule:Omit<BK6ITTStartSchedule,'sha256'>|BK6ITTStartSchedule)=>({version:schedule.version,tickSeconds:schedule.tickSeconds,
 startIntervalSeconds:schedule.startIntervalSeconds,draftingPolicy:schedule.draftingPolicy,entries:schedule.entries})

export function createBK6ITTStartSchedule(input:Readonly<{riderIds:readonly string[];startIntervalSeconds:number;tickSeconds?:number}>):BK6ITTStartSchedule{
 const tickSeconds=input.tickSeconds??30
 fail(Array.isArray(input.riderIds)&&input.riderIds.length>=1&&input.riderIds.length<=200&&input.riderIds.every(validId)&&
  new Set(input.riderIds).size===input.riderIds.length,'start roster must contain 1..200 unique rider IDs')
 fail(Number.isSafeInteger(tickSeconds)&&tickSeconds>=1&&tickSeconds<=300,'tick interval is invalid')
 fail(Number.isSafeInteger(input.startIntervalSeconds)&&input.startIntervalSeconds>=tickSeconds&&input.startIntervalSeconds<=600&&
  input.startIntervalSeconds%tickSeconds===0,'start interval must be a tick-aligned integer from one tick through 600 seconds')
 const entries=input.riderIds.map((riderId,startOrder)=>Object.freeze({riderId,startOrder,startRaceSecond:startOrder*input.startIntervalSeconds}))
 const value={version:BK6_ITT_START_SCHEDULE_VERSION,tickSeconds,startIntervalSeconds:input.startIntervalSeconds,
  draftingPolicy:BK6_ITT_DRAFTING_POLICY,entries}
 return Object.freeze({...value,entries:Object.freeze(entries),sha256:deterministicHashValue(value)})
}

export function validateBK6ITTStartSchedule(schedule:BK6ITTStartSchedule):true{
 fail(schedule&&exact(schedule,['version','tickSeconds','startIntervalSeconds','draftingPolicy','entries','sha256'])&&
  schedule.version===BK6_ITT_START_SCHEDULE_VERSION&&schedule.draftingPolicy===BK6_ITT_DRAFTING_POLICY&&
  Number.isSafeInteger(schedule.tickSeconds)&&schedule.tickSeconds>=1&&schedule.tickSeconds<=300&&
  Number.isSafeInteger(schedule.startIntervalSeconds)&&schedule.startIntervalSeconds>=schedule.tickSeconds&&schedule.startIntervalSeconds<=600&&
  schedule.startIntervalSeconds%schedule.tickSeconds===0&&Array.isArray(schedule.entries)&&schedule.entries.length>=1&&schedule.entries.length<=200,
  'unsupported schedule version, shape, tick interval, start interval or drafting policy')
 const ids=new Set<string>()
 schedule.entries.forEach((entry,index)=>{
  fail(entry&&exact(entry,['riderId','startOrder','startRaceSecond'])&&validId(entry.riderId)&&!ids.has(entry.riderId)&&
   entry.startOrder===index&&entry.startRaceSecond===index*schedule.startIntervalSeconds,
   `start entry ${index} is duplicated, reordered or has an invalid timestamp`)
  ids.add(entry.riderId)
 })
 const {sha256,...value}=schedule
 fail(typeof sha256==='string'&&sha256===deterministicHashValue(body(value as Omit<BK6ITTStartSchedule,'sha256'>)),
  'canonical schedule digest does not match the frozen start sequence')
 return true
}

/** Returns the riders released at one canonical tick opening. The initial
 * contract requires tick-aligned intervals so no rider is activated midway
 * through a physical movement slice. */
export function bk6ITTStartsAtBoundary(schedule:BK6ITTStartSchedule,raceSecond:number):readonly BK6ITTStartEntry[]{
 validateBK6ITTStartSchedule(schedule)
 fail(Number.isSafeInteger(raceSecond)&&raceSecond>=0&&raceSecond%schedule.tickSeconds===0,'start release must be evaluated at a tick boundary')
 return Object.freeze(schedule.entries.filter(entry=>entry.startRaceSecond===raceSecond))
}

/** Reconciles an independently audited absolute physical classification to
 * individual elapsed times. Entrants absent from physical finish evidence are
 * reported as DNF; this helper does not fabricate a finish timestamp. */
export function buildBK6ITTClassification(schedule:BK6ITTStartSchedule,finishes:readonly BK6ITTFinish[]):readonly BK6ITTClassificationRow[]{
 validateBK6ITTStartSchedule(schedule)
 fail(Array.isArray(finishes)&&finishes.every(row=>row&&exact(row,['riderId','finishRaceSecond'])&&validId(row.riderId)&&
  Number.isFinite(row.finishRaceSecond)&&row.finishRaceSecond>=0),'physical finish evidence has invalid shape or time')
 const entryById=new Map(schedule.entries.map(entry=>[entry.riderId,entry])),finishById=new Map<string,BK6ITTFinish>()
 for(const finish of finishes){
  const entry=entryById.get(finish.riderId)
  fail(entry&&finish.finishRaceSecond>=entry.startRaceSecond&&!finishById.has(finish.riderId),
   `finish is unknown, duplicated or precedes the rider's scheduled start (${finish.riderId})`)
  finishById.set(finish.riderId,finish)
 }
 const complete=[...finishById.values()].map(finish=>({finish,entry:entryById.get(finish.riderId)!}))
  .sort((a,b)=>(a.finish.finishRaceSecond-a.entry.startRaceSecond)-(b.finish.finishRaceSecond-b.entry.startRaceSecond)||
   a.finish.riderId.localeCompare(b.finish.riderId))
 const rankById=new Map(complete.map((row,index)=>[row.finish.riderId,index+1]))
 return Object.freeze(schedule.entries.map(entry=>{
  const finish=finishById.get(entry.riderId),elapsedSeconds=finish?finish.finishRaceSecond-entry.startRaceSecond:null
  return Object.freeze({riderId:entry.riderId,startOrder:entry.startOrder,startRaceSecond:entry.startRaceSecond,
   finishRaceSecond:finish?.finishRaceSecond??null,elapsedSeconds,status:finish?'finished' as const:'dnf' as const,
   rank:finish?rankById.get(entry.riderId)!:null})
 }))
}
