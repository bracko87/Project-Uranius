/**
 * BL3C.1 versioned command evidence envelope for offline BK6 sessions.
 *
 * This module validates transcript structure and synthetic ownership. It does
 * not claim that a command has a physical effect; execution evidence is only
 * meaningful once the BK6 runner and its independent auditors admit it.
 */
import {deterministicHashValue} from './canonicalSerialization'

export const BK6_COMMAND_CONTRACT_VERSION='043BL3C_command_evidence_v1' as const
export const BK6_COMMAND_ORDERING='effective_tick_then_sequence' as const
export const BK6_EFFORT_MODEL_VERSION='043BL3C_effort_model_v1' as const
export type BK6EffortModel=Readonly<{version:typeof BK6_EFFORT_MODEL_VERSION;multiplier:number;
 speedResponse:'cube_root_group_mean_power';durationTicks:1}>
export const BK6_DEFAULT_EFFORT_MODEL:BK6EffortModel=Object.freeze({version:BK6_EFFORT_MODEL_VERSION,multiplier:1.15,
 speedResponse:'cube_root_group_mean_power',durationTicks:1})
export const BK6_EFFORT_POLICY=Object.freeze({id:'043BL3C_one_tick_effort_v1',command:'effort',level:'increased',
 energyMultiplier:1.15,powerMultiplier:1.15,speedResponse:'cube_root_of_group_mean_power',duration:'one_world_tick'})

export type BK6TacticalRequest=Readonly<{
 expectedRevision:number;requestedTick:number;
 kind:'attack'|'chase'|'follow'|'support'|'effort'
 payload:Readonly<Record<string,string>>
}>
export type BK6CommandStateWitness=Readonly<{
 tick:number;groupId:string;riderIds:readonly string[];positionKm:number;energy:number;targetGroupId:string|null
}>
export type BK6CommandPhysicalEffect=Readonly<{
 kind:'movement_speed'|'energy'|'pursuit_target'|'group_membership';
 riderIds:readonly string[];before:number|string|null;after:number|string|null;unit:'km/h'|'energy_points'|'group_id'|'rider_membership'
}>
export type BK6CommandOutcome=Readonly<{
 status:'rejected'|'accepted'|'applied'|'expired';reason:string|null;effectiveBehavior:string|null;
 before:BK6CommandStateWitness|null;after:BK6CommandStateWitness|null;effects:readonly BK6CommandPhysicalEffect[]
}>
export type BK6TacticalCommandRecord=Readonly<{
 commandId:string;raceId:string;stageId:string;ownerId:string;teamId:string;riderId:string;sequence:number;
 submittedTick:number;applicationTick:number;requested:BK6TacticalRequest;outcome:BK6CommandOutcome
}>
/** Local request accepted by an incremental BK6 session at its next tick boundary. */
export type BK6TacticalCommandSubmission=Readonly<{
 commandId:string;raceId:string;stageId:string;ownerId:string;teamId:string;riderId:string;sequence:number;
 submittedTick:number;applicationTick:number;expectedRevision:number;requested:BK6TacticalRequest
}>
export type BK6TacticalCommandTranscript=Readonly<{
 version:typeof BK6_COMMAND_CONTRACT_VERSION;ordering:typeof BK6_COMMAND_ORDERING;records:readonly BK6TacticalCommandRecord[];sha256:string
}>

export type BK6CommandContractContext=Readonly<{
 raceId:string;stageId:string;tickCount:number;roster:ReadonlyMap<string,string>;owners:Readonly<Record<string,string>>
}>

const fail:(ok:unknown,message:string)=>asserts ok=(ok,message)=>{if(!ok)throw new Error(`BL3C.1 ${message}`)}
const exact=(value:object,keys:string[])=>Object.keys(value).sort().join(',')===keys.slice().sort().join(',')
const validId=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.trim()===value&&value.length<=128
const validTick=(value:unknown)=>Number.isSafeInteger(value)&&Number(value)>=0

function validateRequest(value:any){
 fail(value&&exact(value,['expectedRevision','requestedTick','kind','payload'])&&validTick(value.expectedRevision)&&validTick(value.requestedTick)&&
  ['attack','chase','follow','support','effort'].includes(value.kind)&&value.payload&&typeof value.payload==='object'&&
  !Array.isArray(value.payload),'requested behavior is not a documented tactical command')
 const keys=Object.keys(value.payload).sort().join(',')
 fail(value.kind==='attack'?keys==='':value.kind==='effort'?keys==='level':value.kind==='chase'?keys==='targetGroupId':keys==='targetRiderId',
  'requested command payload has missing or unsupported fields')
 if(value.kind==='effort')fail(value.payload.level===BK6_EFFORT_POLICY.level,'effort command level is unsupported')
 if(value.kind==='chase')fail(validId(value.payload.targetGroupId),'chase target identity is invalid')
 if(value.kind==='follow'||value.kind==='support')fail(validId(value.payload.targetRiderId),'rider target identity is invalid')
}
function validateState(value:any,label:string){
 fail(value&&exact(value,['tick','groupId','riderIds','positionKm','energy','targetGroupId'])&&validTick(value.tick)&&validId(value.groupId)&&
  Array.isArray(value.riderIds)&&value.riderIds.length>0&&value.riderIds.every(validId)&&new Set(value.riderIds).size===value.riderIds.length&&
  Number.isFinite(value.positionKm)&&value.positionKm>=0&&Number.isFinite(value.energy)&&value.energy>=0&&value.energy<=100&&
  (value.targetGroupId===null||validId(value.targetGroupId)),`${label} physical state witness is malformed`)
}
function validateOutcome(value:any,applicationTick:number){
 fail(value&&exact(value,['status','reason','effectiveBehavior','before','after','effects'])&&
  ['rejected','accepted','applied','expired'].includes(value.status)&&Array.isArray(value.effects),
  'command outcome has unsupported or missing fields')
 fail(value.reason===null||typeof value.reason==='string'&&value.reason.length>0,'command outcome reason is invalid')
 fail(value.effectiveBehavior===null||typeof value.effectiveBehavior==='string'&&value.effectiveBehavior.length>0,
  'effective tactical behavior is invalid')
 if(value.before!==null)validateState(value.before,'pre-command')
 if(value.after!==null)validateState(value.after,'post-command')
 if(value.status==='rejected')fail(value.reason!==null&&value.effectiveBehavior===null&&value.effects.length===0&&
  (value.before===null||value.after!==null&&JSON.stringify(value.before)===JSON.stringify(value.after)),
  'rejected commands cannot claim a physical effect')
 if(value.status==='accepted')fail(value.reason===null&&value.effectiveBehavior!==null&&value.effects.length===0&&value.after===null&&
  value.before!==null&&value.before.tick===applicationTick,
  'accepted commands require a validated application boundary and cannot claim post-application effects')
 if(value.status==='applied')fail(value.reason===null&&value.effectiveBehavior!==null&&value.before!==null&&value.after!==null&&
  value.before.tick===applicationTick&&value.after.tick===applicationTick&&value.effects.length>0,
  'applied command requires same-boundary before/after state and witnessed physical effects')
 if(value.status==='expired')fail(value.reason!==null&&value.effectiveBehavior===null&&value.effects.length===0,
  'expired command cannot claim a physical effect')
 for(const effect of value.effects){
  fail(effect&&exact(effect,['kind','riderIds','before','after','unit'])&&
   ['movement_speed','energy','pursuit_target','group_membership'].includes(effect.kind)&&
   Array.isArray(effect.riderIds)&&effect.riderIds.length>0&&effect.riderIds.every(validId)&&new Set(effect.riderIds).size===effect.riderIds.length&&
   (effect.before===null||typeof effect.before==='string'||Number.isFinite(effect.before))&&
   (effect.after===null||typeof effect.after==='string'||Number.isFinite(effect.after))&&
   ['km/h','energy_points','group_id','rider_membership'].includes(effect.unit),
   'physical effect witness is malformed')
  const expectedUnit=effect.kind==='movement_speed'?'km/h':effect.kind==='energy'?'energy_points':
   effect.kind==='pursuit_target'?'group_id':'rider_membership'
  fail(effect.unit===expectedUnit&&
   (effect.kind==='movement_speed'||effect.kind==='energy'?Number.isFinite(effect.before)&&Number.isFinite(effect.after):
    effect.kind==='pursuit_target'?(effect.before===null||validId(effect.before))&&(effect.after===null||validId(effect.after)):
     typeof effect.before==='string'&&typeof effect.after==='string'),
   'physical effect value type does not match its declared unit')
  fail(effect.before!==effect.after,'no-op physical effects cannot be recorded as executed')
 }
}

export function createBK6TacticalCommandTranscript(records:readonly BK6TacticalCommandRecord[],context:BK6CommandContractContext):BK6TacticalCommandTranscript{
 validateBK6TacticalCommandRecords(records,context)
 const body={version:BK6_COMMAND_CONTRACT_VERSION,ordering:BK6_COMMAND_ORDERING,records}
 return {...body,sha256:deterministicHashValue(body)}
}

export function validateBK6TacticalCommandRecords(records:readonly BK6TacticalCommandRecord[],context:BK6CommandContractContext):true{
 fail(Array.isArray(records)&&records.length<=4096,'command transcript is missing or exceeds its bound')
 fail(validId(context.raceId)&&validId(context.stageId)&&validTick(context.tickCount)&&context.tickCount>0&&
  context.roster instanceof Map&&context.owners&&typeof context.owners==='object','command contract context is incomplete')
 const ids=new Set<string>(),sequences=new Set<number>();let previousTick=-1,previousSequence=0
 for(const [index,record] of records.entries()){
  fail(record&&exact(record,['commandId','raceId','stageId','ownerId','teamId','riderId','sequence','submittedTick','applicationTick','requested','outcome']),
   `command record ${index} has unknown or missing fields`)
  fail(validId(record.commandId)&&!ids.has(record.commandId)&&record.raceId===context.raceId&&record.stageId===context.stageId&&
   validId(record.ownerId)&&validId(record.teamId)&&validId(record.riderId)&&
   (record.outcome.status==='rejected'||context.roster.get(record.riderId)===record.teamId&&context.owners[record.teamId]===record.ownerId),
   'command identity or synthetic team ownership is invalid')
  fail(validTick(record.sequence)&&record.sequence>0&&!sequences.has(record.sequence)&&validTick(record.submittedTick)&&
   validTick(record.applicationTick)&&record.submittedTick<=record.applicationTick&&record.requested.requestedTick===record.applicationTick&&
   record.applicationTick<context.tickCount,
   'command sequence or timing is invalid')
  fail(record.applicationTick>previousTick||record.applicationTick===previousTick&&record.sequence>previousSequence,
   'commands must be ordered by effective tick and then sequence')
  validateRequest(record.requested);validateOutcome(record.outcome,record.applicationTick)
  if(record.outcome.before){
   fail(record.outcome.before.tick===record.applicationTick&&record.outcome.before.riderIds.includes(record.riderId),
    'pre-command physical witness is outside the command boundary or omits its actor')
   fail(record.outcome.before.riderIds.every((id:string)=>context.roster.has(id)),'pre-command witness contains a rider outside the frozen roster')
  }
  if(record.outcome.after){
   fail(record.outcome.after.tick===record.applicationTick&&record.outcome.after.riderIds.every((id:string)=>context.roster.has(id)),
    'post-command physical witness is outside the command boundary or frozen roster')
  }
  ids.add(record.commandId);sequences.add(record.sequence);previousTick=record.applicationTick;previousSequence=record.sequence
 }
 return true
}

export function validateBK6TacticalCommandTranscript(value:BK6TacticalCommandTranscript,context:BK6CommandContractContext):true{
 fail(value&&exact(value,['version','ordering','records','sha256'])&&value.version===BK6_COMMAND_CONTRACT_VERSION&&
  value.ordering===BK6_COMMAND_ORDERING&&Array.isArray(value.records)&&typeof value.sha256==='string',
  'unsupported or malformed command transcript envelope')
 const body={version:value.version,ordering:value.ordering,records:value.records}
 fail(value.sha256===deterministicHashValue(body),'command transcript digest mismatch')
 return validateBK6TacticalCommandRecords(value.records,context)
}
