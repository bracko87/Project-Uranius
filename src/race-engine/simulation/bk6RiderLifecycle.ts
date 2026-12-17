/**
 * AB-01 opt-in BK6 rider lifecycle ledger.
 *
 * This contract is deliberately separate from historical command-free BK6
 * receipts. It records only transitions at completed world-tick boundaries;
 * AB-02 binds these transitions to physical membership and workload.
 */
import {deterministicHashValue} from './canonicalSerialization'

export const BK6_RIDER_LIFECYCLE_VERSION='043AB01_bk6_rider_lifecycle_v1' as const
export type BK6PhysicalRiderStatus='active'|'finished'|'withdrawn'
export type BK6WithdrawalReason='voluntary'|'medical'|'mechanical'
export type BK6RiderLifecycleTransition=Readonly<{
 eventId:string;riderId:string;toStatus:'finished'|'withdrawn';reason:BK6WithdrawalReason|null
}>
export type BK6RiderLifecycleEvent=Readonly<{
 sequence:number;eventId:string;riderId:string;tickIndex:number;raceSecond:number;fromStatus:'active';
 toStatus:'finished'|'withdrawn';reason:BK6WithdrawalReason|null
}>
export type BK6RiderLifecycleState=Readonly<{
 version:typeof BK6_RIDER_LIFECYCLE_VERSION;tickIndex:number;raceSecond:number;
 statusByRider:Readonly<Record<string,BK6PhysicalRiderStatus>>;events:readonly BK6RiderLifecycleEvent[];sha256:string
}>

function fail(ok:unknown,message:string):asserts ok {if(!ok)throw new Error(`BK6 rider lifecycle: ${message}`)}
const exact=(value:object,keys:readonly string[])=>Object.keys(value).sort().join(',')===keys.slice().sort().join(',')
const validId=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.trim()===value&&value.length<=128
const reasons:readonly BK6WithdrawalReason[]=['voluntary','medical','mechanical']
function bodyOf(state:Omit<BK6RiderLifecycleState,'sha256'>|BK6RiderLifecycleState){
 return {version:state.version,tickIndex:state.tickIndex,raceSecond:state.raceSecond,statusByRider:state.statusByRider,events:state.events}
}
function seal(body:Omit<BK6RiderLifecycleState,'sha256'>):BK6RiderLifecycleState{
 return Object.freeze({...body,statusByRider:Object.freeze({...body.statusByRider}),events:Object.freeze(body.events.map(event=>Object.freeze({...event}))),
  sha256:deterministicHashValue(body)})
}

export function createBK6RiderLifecycle(riderIds:readonly string[]):BK6RiderLifecycleState{
 fail(Array.isArray(riderIds)&&riderIds.length>=1&&riderIds.length<=200&&riderIds.every(validId)&&new Set(riderIds).size===riderIds.length,
  'opening roster must contain 1..200 unique rider identities')
 const body={version:BK6_RIDER_LIFECYCLE_VERSION,tickIndex:0,raceSecond:0,
  statusByRider:Object.fromEntries(riderIds.slice().sort().map(id=>[id,'active' as const])),events:[] as BK6RiderLifecycleEvent[]}
 return seal(body)
}

export function validateBK6RiderLifecycle(state:BK6RiderLifecycleState):true{
 fail(state&&exact(state,['version','tickIndex','raceSecond','statusByRider','events','sha256'])&&state.version===BK6_RIDER_LIFECYCLE_VERSION&&
  Number.isSafeInteger(state.tickIndex)&&state.tickIndex>=0&&Number.isFinite(state.raceSecond)&&state.raceSecond>=0&&
  state.statusByRider&&typeof state.statusByRider==='object'&&!Array.isArray(state.statusByRider)&&
  Object.keys(state.statusByRider).length>=1&&Object.keys(state.statusByRider).length<=200&&
  Object.entries(state.statusByRider).every(([id,status])=>validId(id)&&['active','finished','withdrawn'].includes(status)),
  'snapshot has an unsupported version, shape or rider status')
 fail(Array.isArray(state.events),'transition journal is missing')
 const ids=Object.keys(state.statusByRider).sort(),eventIds=new Set<string>(),sequenceByRider=new Set<string>()
 let priorTick=0,priorSecond=0,priorRider=''
 for(const [index,event] of state.events.entries()){
  fail(event&&exact(event,['sequence','eventId','riderId','tickIndex','raceSecond','fromStatus','toStatus','reason'])&&
   event.sequence===index+1&&validId(event.eventId)&&!eventIds.has(event.eventId)&&validId(event.riderId)&&ids.includes(event.riderId)&&
   Number.isSafeInteger(event.tickIndex)&&event.tickIndex>=priorTick&&Number.isFinite(event.raceSecond)&&
   (event.tickIndex>priorTick?event.raceSecond>=priorSecond:event.raceSecond===priorSecond&&event.riderId.localeCompare(priorRider)>0)&&
   (event.toStatus==='finished'&&event.reason===null||event.toStatus==='withdrawn'&&reasons.includes(event.reason as BK6WithdrawalReason))&&
   event.fromStatus==='active'&&(event.tickIndex<state.tickIndex||event.tickIndex===state.tickIndex&&event.raceSecond<=state.raceSecond),
   `transition ${index} is malformed, duplicated or not at a monotonic tick boundary`)
  const riderTick=`${event.riderId}:${event.tickIndex}`
  fail(!sequenceByRider.has(riderTick),'rider has duplicate terminal transitions at one boundary')
  sequenceByRider.add(riderTick);eventIds.add(event.eventId);priorTick=event.tickIndex;priorSecond=event.raceSecond;priorRider=event.riderId
 }
 const terminal=new Map<string,BK6PhysicalRiderStatus>()
 for(const event of state.events){
  fail(!terminal.has(event.riderId),'terminal rider cannot transition again or re-enter')
  terminal.set(event.riderId,event.toStatus)
 }
 for(const id of ids)fail(state.statusByRider[id]===(terminal.get(id)??'active'),'current status does not follow the immutable transition journal')
 const {sha256,...body}=state
 fail(typeof sha256==='string'&&sha256===deterministicHashValue(bodyOf(body as Omit<BK6RiderLifecycleState,'sha256'>)),
  'lifecycle snapshot digest does not match canonical state')
 return true
}

/** Apply terminal changes once, after a world tick has closed. Requests for a
 * boundary are sorted by rider identity so input order cannot affect evidence. */
export function applyBK6RiderLifecycleBoundary(state:BK6RiderLifecycleState,input:Readonly<{
 tickIndex:number;raceSecond:number;transitions:readonly BK6RiderLifecycleTransition[]
}>):BK6RiderLifecycleState{
 validateBK6RiderLifecycle(state)
 fail(input&&exact(input,['tickIndex','raceSecond','transitions'])&&Number.isSafeInteger(input.tickIndex)&&
  input.tickIndex===state.tickIndex+1&&Number.isFinite(input.raceSecond)&&input.raceSecond>=state.raceSecond&&Array.isArray(input.transitions),
  'transition must occur at the immediately following completed world-tick boundary')
 const transitions=input.transitions
 fail(transitions.every(row=>row&&exact(row,['eventId','riderId','toStatus','reason'])&&validId(row.eventId)&&validId(row.riderId)&&
  (row.toStatus==='finished'&&row.reason===null||row.toStatus==='withdrawn'&&reasons.includes(row.reason as BK6WithdrawalReason))),
  'transition request has an invalid identity, state or reason')
 const sorted=transitions.slice().sort((a,b)=>a.riderId.localeCompare(b.riderId))
 fail(transitions.every((row,index)=>row.riderId===sorted[index].riderId),'simultaneous transitions must be submitted in rider identity order')
 fail(new Set(transitions.map(row=>row.riderId)).size===transitions.length&&new Set(transitions.map(row=>row.eventId)).size===transitions.length&&
  transitions.every(row=>state.statusByRider[row.riderId]==='active'&&!state.events.some(event=>event.eventId===row.eventId)),
  'duplicate transition, unknown rider, reused event identity or terminal-rider re-entry')
 const statusByRider={...state.statusByRider},events=[...state.events]
 for(const row of transitions){
  statusByRider[row.riderId]=row.toStatus
  events.push({sequence:events.length+1,eventId:row.eventId,riderId:row.riderId,tickIndex:input.tickIndex,raceSecond:input.raceSecond,
   fromStatus:'active',toStatus:row.toStatus,reason:row.reason})
 }
 const next=seal({version:BK6_RIDER_LIFECYCLE_VERSION,tickIndex:input.tickIndex,raceSecond:input.raceSecond,statusByRider,events})
 validateBK6RiderLifecycle(next)
 return next
}
