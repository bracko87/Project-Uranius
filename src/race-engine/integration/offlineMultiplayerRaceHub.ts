/** Local BL4B synchronization adapter over one BL4A owner. */
import type { BK6TacticalCommandSubmission } from '../simulation/bk6TacticalCommandContract'
import type { AuthoritativeOfflineRaceSession, BL4ALease, BL4Snapshot } from './authoritativeOfflineRaceSession'
import { deterministicHashValue } from '../simulation/canonicalSerialization'

export const BL4B_SYNC_VERSION = '043BL4B_local_race_sync_v1' as const
export type BL4Client = Readonly<{ clientId: string; managerId: string; teamIds: readonly string[] }>
export type BL4RaceCommand = Readonly<{ commandId: string; riderId: string; kind: 'effort'|'attack'|'chase'|'follow'|'support'; payload: Readonly<Record<string,string>> }>
export type BL4Ack = Readonly<{ commandId: string; clientId: string; sequence: number|null; status: 'queued'|'accepted'|'applied'|'rejected'; reason: string|null; applicationTick: number|null }>
export type BL4LiveSnapshot = Readonly<{
  version: typeof BL4B_SYNC_VERSION; raceId: string; stageId: string; runId: string; stateVersion: number
  status: string; raceSecond: number; completedTicks: number; progress: number; distanceKm: number
  groups: readonly Readonly<{ groupId: string; distanceKm: number; speedKmh: number; gapSeconds: number|null;
    riders: readonly Readonly<{ riderId: string; teamId: string; energy: number|null; fatigue: null }>[] }>[]
  provisionalFinishers: readonly Readonly<{ riderId: string; finishTimeSeconds: number; rank: number; terminalEnergy: number|null }>[]
  activeCommands: readonly BL4Ack[]; latestEvents: readonly Readonly<{ kind: string; raceSecond: number; kilometre: number|null }>[]
  authority: Readonly<{ official: false; clientCalculatedResults: false; hosted: false }>
}>
export type BL4RaceEvent = Readonly<{ eventId: string; sequence: number; stateVersion: number; kind: 'race_state'|'command_ack'|'lifecycle'; payload: unknown }>
export type BL4EventDelta=Readonly<{raceId:string;stageId:string;runId:string;stateVersion:number;status:string;raceSecond:number;completedTicks:number;
 progress:number;upsertGroups:readonly BL4LiveSnapshot['groups'][number][];removedGroupIds:readonly string[];
 addedFinishers:readonly BL4LiveSnapshot['provisionalFinishers'][number][];latestEvents:BL4LiveSnapshot['latestEvents']}>

const fail=(ok:unknown,message:string):asserts ok=>{if(!ok)throw new Error(`043BL.4B ${message}`)}
const clone=<T>(value:T):T=>structuredClone(value)
const exact=(value:unknown,keys:readonly string[])=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).sort().join(',')===[...keys].sort().join(',')
const authority=Object.freeze({official:false as const,clientCalculatedResults:false as const,hosted:false as const})

function stateDelta(previous:BL4LiveSnapshot,next:BL4LiveSnapshot):BL4EventDelta{
 const oldGroups=new Map(previous.groups.map(group=>[group.groupId,group]))
 const upsertGroups=next.groups.filter(group=>deterministicHashValue(oldGroups.get(group.groupId)??null)!==deterministicHashValue(group))
 const nextGroupIds=new Set(next.groups.map(group=>group.groupId))
 const oldFinishers=new Set(previous.provisionalFinishers.map(row=>row.riderId))
 return Object.freeze({raceId:next.raceId,stageId:next.stageId,runId:next.runId,stateVersion:next.stateVersion,status:next.status,
  raceSecond:next.raceSecond,completedTicks:next.completedTicks,progress:next.progress,upsertGroups:Object.freeze(upsertGroups),
  removedGroupIds:Object.freeze(previous.groups.filter(group=>!nextGroupIds.has(group.groupId)).map(group=>group.groupId)),
  addedFinishers:Object.freeze(next.provisionalFinishers.filter(row=>!oldFinishers.has(row.riderId))),latestEvents:next.latestEvents})
}

export type BL4HubConfig=Readonly<{
  distanceKm:number
  roster:readonly Readonly<{riderId:string;teamId:string;displayName:string}>[]
  ownerByTeam:Readonly<Record<string,string>>
  eventCapacity?:number
}>

export class OfflineMultiplayerRaceHub {
  private readonly clients=new Map<string,BL4Client>()
  private readonly connected=new Set<string>()
  private readonly events:BL4RaceEvent[]=[]
  private readonly acknowledgements=new Map<string,BL4Ack>()
  private readonly pending: {client:BL4Client;request:BL4RaceCommand;digest:string;applicationTick:number}[]=[]
  private readonly commandDigests=new Map<string,string>()
  private nextClient=1;private nextSequence=1;private nextEvent=1
  private currentSnapshot:BL4LiveSnapshot
  private readonly rosterById=new Map<string,BL4HubConfig['roster'][number]>()
  private readonly teamByOwner=new Map<string,string[]>()
  private readonly eventCapacity:number
  constructor(private readonly execution:AuthoritativeOfflineRaceSession,private readonly config:BL4HubConfig){
    fail(Number.isFinite(config.distanceKm)&&config.distanceKm>0,'distance must be positive')
    fail(Array.isArray(config.roster)&&config.roster.length>0&&config.roster.every(r=>r.riderId&&r.teamId&&r.displayName)&&
      new Set(config.roster.map(r=>r.riderId)).size===config.roster.length,'frozen synthetic roster is malformed')
    for(const rider of config.roster)this.rosterById.set(rider.riderId,Object.freeze({...rider}))
    fail(config.ownerByTeam&&Object.keys(config.ownerByTeam).length>0,'synthetic owner map is required')
    for(const [teamId,ownerId] of Object.entries(config.ownerByTeam)){
      fail(config.roster.some(r=>r.teamId===teamId)&&ownerId.trim()===ownerId&&ownerId.length>0,'owner map contains a foreign team or invalid manager')
      const teams=this.teamByOwner.get(ownerId)??[];teams.push(teamId);this.teamByOwner.set(ownerId,teams)
    }
    fail(config.roster.every(r=>Object.hasOwn(config.ownerByTeam,r.teamId)),'every roster team needs an explicit owner')
    this.eventCapacity=config.eventCapacity??512
    fail(Number.isSafeInteger(this.eventCapacity)&&this.eventCapacity>=16&&this.eventCapacity<=10000,'event capacity is outside 16..10000')
    this.currentSnapshot=this.project(execution.readSnapshot())
  }
  private project(source:BL4Snapshot):BL4LiveSnapshot{
    const state=source.state
    const groups=(state?.activeGroups??[]).map(group=>({groupId:group.groupId,distanceKm:group.positionKm,speedKmh:0,gapSeconds:null as number|null,
      riders:group.riderIds.map(riderId=>({riderId,teamId:this.rosterById.get(riderId)?.teamId??'',energy:group.energy[riderId]??null,fatigue:null as null}))}))
      .sort((a,b)=>b.distanceKm-a.distanceKm||a.groupId.localeCompare(b.groupId))
    for(let index=0;index<groups.length;index++){
      const current=groups[index],previous=groups[index-1]
      if(previous){
        const tick=state?.latestTick,sourceGroup=tick?.groups?.find((g:any)=>g.groupId===current.groupId)
        const speed=sourceGroup?.slices?.at(-1)?.movement?.averageSpeedKmh??0
        current.speedKmh=speed
        const priorGroup=tick?.groups?.find((g:any)=>g.groupId===previous.groupId)
        const priorSpeed=priorGroup?.slices?.at(-1)?.movement?.averageSpeedKmh??0
        previous.speedKmh=priorSpeed
        current.gapSeconds=speed>0?(previous.distanceKm-current.distanceKm)*3600/speed:null
      }else{
        const tick=state?.latestTick,sourceGroup=tick?.groups?.find((g:any)=>g.groupId===current.groupId)
        current.speedKmh=sourceGroup?.slices?.at(-1)?.movement?.averageSpeedKmh??0
      }
    }
    const finishEntries=Object.entries(state?.finishedAt??{}).sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]))
    const provisionalFinishers=finishEntries.map(([riderId,finishTimeSeconds],index)=>({riderId,finishTimeSeconds,rank:index+1,
      terminalEnergy:state?.terminalEnergy[riderId]??null}))
    const latest=state?.latestTick
    const latestEvents=[...(latest?.separations??[]).map((event:any)=>({kind:'split',raceSecond:event.raceSecond,kilometre:event.kilometre})),
      ...(latest?.contacts??[]).map((event:any)=>({kind:'contact',raceSecond:event.raceSecond,kilometre:event.kilometre})),
      ...(latest?.incidentEvents??[]).map((event:any)=>({kind:event.kind,raceSecond:event.raceSecond,kilometre:event.kilometre??null}))]
    const commandRows=[...this.acknowledgements.values()].filter(row=>row.status==='queued'||row.status==='accepted')
    return Object.freeze({version:BL4B_SYNC_VERSION,raceId:source.raceId,stageId:source.stageId,runId:source.runId,stateVersion:source.stateVersion,
      status:source.status,raceSecond:state?.currentSecond??source.currentSecond,completedTicks:source.simulationTick,
      progress:source.status==='completed'?1:Math.max(0,Math.min(1,(groups[0]?.distanceKm??0)/this.config.distanceKm)),distanceKm:this.config.distanceKm,
      groups:Object.freeze(groups.map(g=>Object.freeze({...g,riders:Object.freeze(g.riders.map(r=>Object.freeze(r)))}))),
      provisionalFinishers:Object.freeze(provisionalFinishers),activeCommands:Object.freeze(commandRows.map(clone)),
      latestEvents:Object.freeze(latestEvents.map(row=>Object.freeze(row))),authority})
  }
  connect(managerId:string):Readonly<{client:BL4Client;snapshot:BL4LiveSnapshot;eventCursor:number}>{
    this.refreshFromOwner()
    const teamIds=this.teamByOwner.get(managerId)
    fail(teamIds!==undefined,'manager is not authorized for this synthetic race')
    const client=Object.freeze({clientId:`${this.currentSnapshot.raceId}:client:${this.nextClient++}`,managerId,teamIds:Object.freeze([...teamIds].sort())})
    this.clients.set(client.clientId,client);this.connected.add(client.clientId)
    return Object.freeze({client,snapshot:clone(this.currentSnapshot),eventCursor:this.nextEvent-1})
  }
  disconnect(clientId:string):void{fail(this.clients.has(clientId),'unknown client');this.connected.delete(clientId)}
  reconnect(clientId:string,cursor:number):Readonly<{snapshot:BL4LiveSnapshot|null;events:readonly BL4RaceEvent[];requiresSnapshot:boolean;cursor:number}>{
    fail(this.clients.has(clientId)&&Number.isSafeInteger(cursor)&&cursor>=0,'invalid reconnection cursor or client')
    this.connected.add(clientId);return this.poll(clientId,cursor)
  }
  private append(kind:BL4RaceEvent['kind'],stateVersion:number,payload:unknown){
    const sequence=this.nextEvent++,event=Object.freeze({eventId:`${this.currentSnapshot.raceId}:${sequence}`,sequence,stateVersion,kind,payload:clone(payload)})
    this.events.push(event);if(this.events.length>this.eventCapacity)this.events.splice(0,this.events.length-this.eventCapacity)
  }
  private refreshFromOwner():void{
    const snapshot=this.project(this.execution.readSnapshot())
    if(deterministicHashValue(snapshot)===deterministicHashValue(this.currentSnapshot))return
    this.currentSnapshot=snapshot
    this.append('lifecycle',snapshot.stateVersion,snapshot)
  }
  poll(clientId:string,afterSequence:number,maximumEvents=100):Readonly<{snapshot:BL4LiveSnapshot|null;events:readonly BL4RaceEvent[];requiresSnapshot:boolean;cursor:number}>{
    fail(this.clients.has(clientId)&&this.connected.has(clientId),'client is disconnected or unknown')
    fail(Number.isSafeInteger(afterSequence)&&afterSequence>=0&&Number.isSafeInteger(maximumEvents)&&maximumEvents>=1&&maximumEvents<=200,
      'event cursor or page limit is invalid')
    const first=this.events[0]?.sequence??this.nextEvent
    if(afterSequence>this.nextEvent-1||afterSequence<first-1)return Object.freeze({snapshot:clone(this.currentSnapshot),events:Object.freeze([]),requiresSnapshot:true,cursor:this.nextEvent-1})
    const events=this.events.filter(e=>e.sequence>afterSequence).slice(0,maximumEvents)
    return Object.freeze({snapshot:null,events:Object.freeze(events.map(clone)),requiresSnapshot:false,
      cursor:events.at(-1)?.sequence??afterSequence})
  }
  submitCommand(clientId:string,request:BL4RaceCommand):BL4Ack{
    this.refreshFromOwner()
    const client=this.clients.get(clientId);fail(client&&this.connected.has(clientId),'command client is disconnected or unknown')
    fail(exact(request,['commandId','kind','payload','riderId'])&&typeof request.commandId==='string'&&request.commandId.trim()===request.commandId&&
      request.commandId.length>0&&typeof request.riderId==='string'&&['effort','attack','chase','follow','support'].includes(request.kind)&&
      request.payload&&typeof request.payload==='object'&&!Array.isArray(request.payload),'command request has unsupported or malformed fields')
    const digest=deterministicHashValue(request),prior=this.acknowledgements.get(request.commandId),priorDigest=this.commandDigests.get(request.commandId)
    if(prior){if(priorDigest!==digest)return Object.freeze({commandId:request.commandId,clientId,sequence:null,status:'rejected',reason:'idempotency_key_conflict',applicationTick:null});return clone(prior)}
    const rider=this.rosterById.get(request.riderId)
    if(!rider||!client!.teamIds.includes(rider.teamId))return this.reject(client!,request.commandId,'rider_not_owned_or_unknown')
    if(this.currentSnapshot.status!=='running')return this.reject(client!,request.commandId,'race_not_running')
    const tick=this.currentSnapshot.completedTicks
    const ack=Object.freeze({commandId:request.commandId,clientId,sequence:null,status:'queued' as const,reason:null,applicationTick:tick})
    this.pending.push({client:client!,request:clone(request),digest,applicationTick:tick})
    this.commandDigests.set(request.commandId,digest);this.acknowledgements.set(request.commandId,ack)
    this.append('command_ack',this.currentSnapshot.stateVersion,ack)
    return clone(ack)
  }
  private reject(client:BL4Client,commandId:string,reason:string):BL4Ack{
    const ack=Object.freeze({commandId,clientId:client.clientId,sequence:null,status:'rejected' as const,reason,applicationTick:null})
    this.commandDigests.set(commandId,'rejected:'+reason);this.acknowledgements.set(commandId,ack)
    this.append('command_ack',this.currentSnapshot.stateVersion,ack);return clone(ack)
  }
  executeTick(lease:BL4ALease,expectedStateVersion:number):BL4LiveSnapshot{
    this.refreshFromOwner()
    const due=this.pending.filter(row=>row.applicationTick===this.currentSnapshot.completedTicks)
      .sort((a,b)=>a.client.managerId.localeCompare(b.client.managerId)||a.request.riderId.localeCompare(b.request.riderId)||a.request.commandId.localeCompare(b.request.commandId))
    for(const [index,row] of due.entries()){
      const current=this.execution.readSnapshot(),seq=this.nextSequence++
      const command:BK6TacticalCommandSubmission={commandId:row.request.commandId,raceId:current.raceId,stageId:current.stageId,
        ownerId:row.client.managerId,teamId:this.rosterById.get(row.request.riderId)!.teamId,riderId:row.request.riderId,sequence:seq,
        submittedTick:current.simulationTick,applicationTick:current.simulationTick,expectedRevision:current.simulationTick,
        requested:{expectedRevision:current.simulationTick,requestedTick:current.simulationTick,kind:row.request.kind,payload:row.request.payload}}
      const result=this.execution.submitCommand(lease,this.execution.readSnapshot().stateVersion,command)
      const ack=Object.freeze({commandId:row.request.commandId,clientId:row.client.clientId,sequence:seq,
        status:result.accepted?'accepted' as const:'rejected' as const,reason:result.reason,applicationTick:row.applicationTick})
      this.acknowledgements.set(row.request.commandId,ack);this.append('command_ack',this.execution.readSnapshot().stateVersion,ack)
      fail(index<due.length,'deterministic command queue index is invalid')
    }
    this.pending.splice(0,this.pending.length, ...this.pending.filter(row=>row.applicationTick!==this.currentSnapshot.completedTicks))
    const before=this.execution.readSnapshot()
    const result=this.execution.advance(lease,before.stateVersion,1)
    for(const snapshot of result.tickSnapshots){
      const previous=this.currentSnapshot
      this.currentSnapshot=this.project(snapshot);this.append('race_state',snapshot.stateVersion,stateDelta(previous,this.currentSnapshot))
    }
    const history=this.execution.readTacticalHistory()
    const records=history.records as readonly {commandId:string}[]
    const decisions=history.decisions as readonly {commandId:string|null;status:string;reason:string|null}[]
    for(const [id,ack] of this.acknowledgements){
      if(ack.status!=='accepted'&&ack.status!=='queued')continue
      const applied=records.some(record=>record.commandId===id)
      const decision=decisions.find(row=>row.commandId===id)
      if(applied){const next=Object.freeze({...ack,status:'applied' as const,reason:null});this.acknowledgements.set(id,next);this.append('command_ack',this.currentSnapshot.stateVersion,next)}
      else if(decision?.status==='rejected'){const next=Object.freeze({...ack,status:'rejected' as const,reason:decision.reason});this.acknowledgements.set(id,next);this.append('command_ack',this.currentSnapshot.stateVersion,next)}
    }
    const finalSnapshot=this.project(result.snapshot)
    if(deterministicHashValue(finalSnapshot)!==deterministicHashValue(this.currentSnapshot)){
      this.currentSnapshot=finalSnapshot;this.append('lifecycle',result.snapshot.stateVersion,this.currentSnapshot)
    }
    return clone(this.currentSnapshot)
  }
  readSnapshot():BL4LiveSnapshot{this.refreshFromOwner();return clone(this.currentSnapshot)}
  readAcknowledgement(commandId:string):BL4Ack|null{return clone(this.acknowledgements.get(commandId)??null)}
  readEventsAfter(sequence:number):readonly BL4RaceEvent[]{return this.events.filter(event=>event.sequence>sequence).map(clone)}
}

export type BL4Replica=Readonly<{snapshot:BL4LiveSnapshot;cursor:number;commandAcks:Readonly<Record<string,BL4Ack>>;needsSnapshot:boolean}>
export function createBL4Replica(snapshot:BL4LiveSnapshot,cursor=0):BL4Replica{
 fail(snapshot?.version===BL4B_SYNC_VERSION&&Number.isSafeInteger(cursor)&&cursor>=0,'replica initialization is malformed')
 return Object.freeze({snapshot:clone(snapshot),cursor,commandAcks:Object.freeze({}),needsSnapshot:false})
}
export function applyBL4Event(replica:BL4Replica,event:BL4RaceEvent):BL4Replica{
 fail(event&&Number.isSafeInteger(event.sequence)&&event.sequence>0&&event.eventId===`${replica.snapshot.raceId}:${event.sequence}`&&
  event.stateVersion>=0,'event envelope is malformed or belongs to another race')
 if(event.sequence<=replica.cursor)return replica
 if(event.sequence!==replica.cursor+1)return Object.freeze({...replica,needsSnapshot:true})
 if(event.kind==='race_state'){
  const delta=event.payload as BL4EventDelta
  fail(delta&&Object.keys(delta).sort().join(',')==='addedFinishers,completedTicks,latestEvents,progress,raceId,raceSecond,removedGroupIds,runId,stageId,stateVersion,status,upsertGroups'&&
   delta.raceId===replica.snapshot.raceId&&delta.stageId===replica.snapshot.stageId&&delta.runId===replica.snapshot.runId&&
   delta.stateVersion===event.stateVersion&&Array.isArray(delta.upsertGroups)&&Array.isArray(delta.removedGroupIds)&&Array.isArray(delta.addedFinishers),
   'race-state delta identity or structure is invalid')
  fail(event.stateVersion>=replica.snapshot.stateVersion&&Number.isSafeInteger(delta.completedTicks)&&delta.completedTicks>=replica.snapshot.completedTicks&&
   Number.isFinite(delta.raceSecond)&&delta.raceSecond>=replica.snapshot.raceSecond&&Number.isFinite(delta.progress)&&delta.progress>=0&&delta.progress<=1&&
   Array.isArray(delta.latestEvents),'race-state delta regresses authoritative state or has invalid clocks')
  fail(new Set(delta.removedGroupIds).size===delta.removedGroupIds.length&&new Set(delta.upsertGroups.map(group=>group.groupId)).size===delta.upsertGroups.length&&
   delta.upsertGroups.every(group=>Object.keys(group).sort().join(',')==='distanceKm,gapSeconds,groupId,riders,speedKmh'&&
    typeof group.groupId==='string'&&Number.isFinite(group.distanceKm)&&group.distanceKm>=0&&Number.isFinite(group.speedKmh)&&group.speedKmh>=0&&
    (group.gapSeconds===null||Number.isFinite(group.gapSeconds)&&group.gapSeconds>=0)&&Array.isArray(group.riders)&&
    group.riders.every(rider=>Object.keys(rider).sort().join(',')==='energy,fatigue,riderId,teamId'&&typeof rider.riderId==='string'&&
     typeof rider.teamId==='string'&&(rider.energy===null||Number.isFinite(rider.energy))&&rider.fatigue===null)),
   'race-state delta contains a malformed group or rider')
  const groups=new Map(replica.snapshot.groups.map(group=>[group.groupId,group]))
  for(const id of delta.removedGroupIds)groups.delete(id)
  for(const group of delta.upsertGroups)groups.set(group.groupId,clone(group))
  const finishers=new Map(replica.snapshot.provisionalFinishers.map(row=>[row.riderId,row]))
  for(const row of delta.addedFinishers)finishers.set(row.riderId,clone(row))
  const memberIds=[...groups.values()].flatMap(group=>group.riders.map(rider=>rider.riderId))
  fail(new Set(memberIds).size===memberIds.length,'race-state delta duplicates rider membership across groups')
  const snapshot=Object.freeze({...replica.snapshot,stateVersion:delta.stateVersion,status:delta.status,raceSecond:delta.raceSecond,
   completedTicks:delta.completedTicks,progress:delta.progress,groups:Object.freeze([...groups.values()].sort((a,b)=>b.distanceKm-a.distanceKm||a.groupId.localeCompare(b.groupId))),
  provisionalFinishers:Object.freeze([...finishers.values()].sort((a,b)=>a.finishTimeSeconds-b.finishTimeSeconds||a.riderId.localeCompare(b.riderId))),
   latestEvents:delta.latestEvents})
  return Object.freeze({...replica,snapshot,cursor:event.sequence})
 }
 if(event.kind==='lifecycle'){
  const snapshot=event.payload as BL4LiveSnapshot
  fail(snapshot&&Object.keys(snapshot).sort().join(',')==='activeCommands,authority,completedTicks,distanceKm,groups,latestEvents,progress,provisionalFinishers,raceId,raceSecond,runId,stageId,stateVersion,status,version'&&
   snapshot.version===BL4B_SYNC_VERSION&&snapshot.raceId===replica.snapshot.raceId&&snapshot.stageId===replica.snapshot.stageId&&
   snapshot.runId===replica.snapshot.runId&&snapshot.stateVersion===event.stateVersion&&snapshot.stateVersion>=replica.snapshot.stateVersion&&
   snapshot.authority?.official===false&&snapshot.authority?.clientCalculatedResults===false&&snapshot.authority?.hosted===false,
   'lifecycle snapshot identity or authority is invalid')
  return Object.freeze({...replica,snapshot:clone(snapshot),cursor:event.sequence})
 }
 if(event.kind==='command_ack'){
  const ack=event.payload as BL4Ack
  fail(ack&&typeof ack.commandId==='string'&&typeof ack.status==='string','command acknowledgement is malformed')
  const commandAcks=Object.freeze({...replica.commandAcks,[ack.commandId]:clone(ack)})
  const activeCommands=Object.freeze(Object.values(commandAcks).filter(row=>row.status==='queued'||row.status==='accepted'))
  const snapshot=Object.freeze({...replica.snapshot,activeCommands})
  return Object.freeze({...replica,snapshot,cursor:event.sequence,commandAcks})
 }
 return Object.freeze({...replica,cursor:event.sequence})
}
