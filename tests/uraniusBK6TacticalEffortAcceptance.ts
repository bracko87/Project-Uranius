import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {DEFAULT_CROSSWIND_REVIEW_POLICY} from '../scripts/uranius-crosswind-separation-review'
import {DEFAULT_ECHELON_REVIEW_POLICY} from '../src/race-engine/simulation/echelonFormation'
import {deterministicHashValue} from '../src/race-engine/simulation/canonicalSerialization'
import {BK6_DEFAULT_EFFORT_MODEL,BK6_EFFORT_POLICY,type BK6TacticalCommandSubmission} from '../src/race-engine/simulation/bk6TacticalCommandContract'
import {auditCombinedFullScaleReceipt,COMBINED_CROSSWIND_ECHELON_POLICY,COMBINED_FULL_SCALE_POLICY,
 createCombinedFullScalePhysicsSession,restoreCombinedFullScalePhysicsSession,runCombinedFullScalePhysicalStage,
 type CombinedFullScaleEvidence,type CombinedFullScaleReceipt,type CombinedFullScaleCheckpoint} from '../src/race-engine/simulation/combinedSurfacePhysicalStage'

const id=(n:number)=>`84300000-0000-4000-8000-${String(n).padStart(12,'0')}`
function evidence(authority=true,riderCount=1):CombinedFullScaleEvidence{
 const teamId=id(10),riderId=id(100),distanceKm=2
 const rider={riderId,teamId,riderName:'Synthetic effort rider',teamName:'Synthetic effort team',role:'captain' as const,
  condition:{startingEnergy:90,fatigueBeforeStage:0,morale:50,availabilityStatus:'fit' as const},
  attributes:{flat:78,sprint:76,climbing:75,stamina:76,resistance:77,recovery:75,acceleration:76,teamwork:74,timeTrial:76,raceIq:75}}
 const stage={raceId:id(1),stageId:id(2),stageName:'BL3C effort vertical fixture',stageFormat:'road_race' as const,distanceKm,
  seed:'043BL3C-effort-fixed',settings:{tickSeconds:30,replaySnapshotIntervalSeconds:30,maximumBreakawaySize:8,minimumSpeedKmh:10,maximumSpeedKmh:60},
  teams:[{teamId,teamName:'Synthetic effort team',captainRiderId:riderId,riderIds:Array.from({length:riderCount},(_,index)=>id(100+index))}],
  riders:Array.from({length:riderCount},(_,index)=>index===0?rider:{...structuredClone(rider),riderId:id(100+index),riderName:`Synthetic effort rider ${index+1}`}),orders:[],
  profilePoints:[{kilometre:0,elevationMetres:120},{kilometre:distanceKm,elevationMetres:120}]}
 const base:any={provenance:'synthetic_review_fixture',mode:COMBINED_FULL_SCALE_POLICY.id,physicalMode:'bk3',topologyPolicy:COMBINED_FULL_SCALE_POLICY,
  stage,openingWeather:{authority:'stage_weather_snapshot',source:'synthetic_review_fixture',condition:'clear',summary:null,averageTemperatureC:18,
   minimumTemperatureC:18,maximumTemperatureC:18,windSpeedKmh:5,precipitationMm:0,hostCity:null,countryCode:null,
   directionalWind:{scope:'synthetic_constant_bearing',courseBearingDegrees:0,windFromDegrees:0},
   courseBearingSegments:[{fromKm:0,toKm:distanceKm,courseBearingDegrees:0}]},
  weatherIntervals:[{id:'steady',fromSecond:0,condition:'clear',windSpeedKmh:5,windFromDegrees:0,averageTemperatureC:18,precipitationMm:0}],
  materialSegments:[{fromKm:0,toKm:distanceKm,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:distanceKm,cornerRadiusMeters:null}],
  wetnessIntervals:[{id:'dry',fromSecond:0,surface:'dry'}],descendingCapabilities:stage.riders.map(row=>({riderId:row.riderId,score:75})),
  supply:Object.fromEntries(stage.riders.map(row=>[row.riderId,1])),
  crosswindPolicy:{...DEFAULT_CROSSWIND_REVIEW_POLICY,maximumActiveGroups:8},
  echelon:{roadWidthSegments:[{fromKm:0,toKm:distanceKm,widthMeters:6}],policy:{...DEFAULT_ECHELON_REVIEW_POLICY}}}
 if(authority){base.tacticalAuthority={version:'043BL3C_synthetic_owner_map_v1',ownerByTeam:{[teamId]:id(20)}};base.tacticalModel=BK6_DEFAULT_EFFORT_MODEL}
 return {...base,policy:COMBINED_CROSSWIND_ECHELON_POLICY}
}
function command(e:CombinedFullScaleEvidence,tick:number,sequence:number,commandId=`effort-${tick}`,riderIndex=0,
 kind:'attack'|'chase'|'follow'|'support'|'effort'='effort',targetId?:string):BK6TacticalCommandSubmission{
 const rider=e.stage.riders[riderIndex],teamId=rider.teamId!
 const payload:Readonly<Record<string,string>>=kind==='effort'?{level:'increased'}:kind==='attack'?{}:kind==='chase'?{targetGroupId:targetId!}:{targetRiderId:targetId!}
 return {commandId,raceId:e.stage.raceId,stageId:e.stage.stageId,ownerId:e.tacticalAuthority!.ownerByTeam[teamId]!,teamId,riderId:rider.riderId,
  sequence,submittedTick:tick,applicationTick:tick,expectedRevision:tick,
  requested:{expectedRevision:tick,requestedTick:tick,kind,payload}}
}
function pass(label:string){console.log(`PASS ${label}`)}
function rehashReceipt(receipt:any){receipt.hash=deterministicHashValue({receiptVersion:receipt.receiptVersion,evidenceSha256:receipt.evidenceSha256,
 physicalMode:receipt.physicalMode,ticks:receipt.ticks,classification:receipt.classification,classificationSha256:receipt.classificationSha256,
 terminalEnergy:receipt.terminalEnergy,echelonTicks:receipt.echelonTicks,...(receipt.tacticalCommands?{tacticalCommands:receipt.tacticalCommands}:{}),
 official:false,hostedWriteAllowed:false,sportingAllowed:false,accountingAllowed:false})}

if(process.argv[2]==='--resume-child'){
 const packet=JSON.parse(readFileSync(process.argv[3],'utf8')) as {evidence:CombinedFullScaleEvidence;checkpoint:CombinedFullScaleCheckpoint;baselineHash:string}
 const restored=restoreCombinedFullScalePhysicsSession(packet.evidence,packet.checkpoint)
 while(!restored.isComplete())restored.advanceTicks(2)
 const receipt=restored.finalize();auditCombinedFullScaleReceipt(packet.evidence,receipt)
 assert.equal(receipt.hash,packet.baselineHash)
 console.log(`CHILD_TACTICAL_RESUME_HASH=${receipt.hash}`)
}else{
 assert.deepEqual(process.argv.slice(2),['--offline-only'])
 const plain=evidence(false),plainReceipt=runCombinedFullScalePhysicalStage(plain)
 auditCombinedFullScaleReceipt(plain,plainReceipt)
 assert.equal('tacticalCommands' in plainReceipt,false)
 const authorizedNoCommand=evidence(),authorizedPlain=runCombinedFullScalePhysicalStage(authorizedNoCommand)
 const authorizedSession=createCombinedFullScalePhysicsSession(authorizedNoCommand),authorizedCheckpoint=authorizedSession.createCheckpoint()
 assert.equal(authorizedCheckpoint.checkpointVersion,'043BL3B_bk6_tick_checkpoint_v1',
  'an owner map without command history must retain the historical BL3B checkpoint schema')
 const authorizedRestored=restoreCombinedFullScalePhysicsSession(authorizedNoCommand,authorizedCheckpoint)
 while(!authorizedRestored.isComplete())authorizedRestored.advanceTicks(2)
 assert.deepEqual(authorizedRestored.finalize(),authorizedPlain,'command-free authorization context preserves baseline execution and v1 checkpoint compatibility')
 assert.equal('tacticalCommands' in authorizedPlain,false)
 const e=evidence(),schedule=[command(e,0,1),command(e,1,2)]
 const full=runCombinedFullScalePhysicalStage(e,schedule)
 auditCombinedFullScaleReceipt(e,full)
 assert.equal(full.tacticalCommands?.records.length,2)
 assert.equal(full.ticks[0].tacticalCommandIds[0],schedule[0].commandId)
 const firstGroup=full.ticks[0].groups[0],firstSlice=firstGroup.slices[0]
 assert.equal(firstSlice.effortMultiplierByRider[e.stage.riders[0].riderId],BK6_EFFORT_POLICY.energyMultiplier)
 assert.ok(full.ticks[0].groups[0].riders[0].energy<plainReceipt.ticks[0].groups[0].riders[0].energy)
 assert.ok(full.ticks[0].groups[0].slices[0].speedKmh>plainReceipt.ticks[0].groups[0].slices[0].speedKmh,
  'effort changes the canonical group power response, not an arbitrary speed assignment')
 assert.ok(full.ticks[1].groups[0].riders[0].energy<plainReceipt.ticks[1].groups[0].riders[0].energy,
  'the one-tick effort debit remains in the next tick opening reserve')
 assert.equal(full.ticks[2].groups[0].slices[0].speedKmh,plainReceipt.ticks[2].groups[0].slices[0].speedKmh,
  'the command effect expires after its declared world tick')
 pass('one-tick effort changes canonical power response, charges workload, carries reserve, and expires at the next boundary')

 const tuned={...e,tacticalModel:{...e.tacticalModel!,multiplier:1.05}}
 const tunedCommand=command(tuned,0,1,'tuned-effort'),tunedReceipt=runCombinedFullScalePhysicalStage(tuned,[tunedCommand])
 assert.equal(auditCombinedFullScaleReceipt(tuned,tunedReceipt),true)
 assert.match(tunedReceipt.tacticalCommands!.records[0].outcome.effectiveBehavior!,/1\.05/)
 const invalidModel={...e,tacticalModel:{...e.tacticalModel!,multiplier:1.16}}
 assert.throws(()=>createCombinedFullScalePhysicsSession(invalidModel),/bounded paid-power multiplier/)
 pass('evidence-bound effort intensity is configurable within the versioned 1.01–1.15 bound and rejects out-of-range values')

 const cappedBase=evidence(),capped:CombinedFullScaleEvidence={...cappedBase,
  stage:{...cappedBase.stage,distanceKm:.1,settings:{...cappedBase.stage.settings,maximumSpeedKmh:10},
   profilePoints:[{kilometre:0,elevationMetres:120},{kilometre:.1,elevationMetres:120}]},
  openingWeather:{...cappedBase.openingWeather,courseBearingSegments:[{fromKm:0,toKm:.1,courseBearingDegrees:0}]},
  materialSegments:[{fromKm:0,toKm:.1,surface:'asphalt'}],roadGeometry:[{fromKm:0,toKm:.1,cornerRadiusMeters:null}],
  echelon:{...cappedBase.echelon,roadWidthSegments:[{fromKm:0,toKm:.1,widthMeters:6}]}}
 const cappedCommand=command(capped,0,1,'capped-effort'),cappedReceipt=runCombinedFullScalePhysicalStage(capped,[cappedCommand])
 assert.equal(auditCombinedFullScaleReceipt(capped,cappedReceipt),true)
 assert.equal(cappedReceipt.tacticalCommands!.records[0].outcome.effects.some((effect:any)=>effect.kind==='movement_speed'),false,
  'a binding physical cap can suppress the speed witness while effort remains paid')
 assert.ok(cappedReceipt.tacticalCommands!.records[0].outcome.effects.some((effect:any)=>effect.kind==='energy'))
 pass('a binding physical cap preserves paid effort and is independently audited without claiming a speed effect')

 const multi=evidence(true,2),multiCommands=[command(multi,0,1,'same-tick-a',0),command(multi,0,2,'same-tick-b',1)]
 const multiSession=createCombinedFullScalePhysicsSession(multi)
 assert.equal(multiSession.submitTacticalCommand(multiCommands[0]).accepted,true)
 assert.equal(multiSession.submitTacticalCommand(multiCommands[1]).accepted,true,'distinct riders can issue deterministically ordered same-tick intents')
 assert.equal(multiSession.submitTacticalCommand(command(multi,0,3,'same-rider-conflict',0)).reason,'conflicting_same_tick_command')
 multiSession.advanceTicks(1)
 while(!multiSession.isComplete())multiSession.advanceTicks(2)
 const multiReceipt=multiSession.finalize();auditCombinedFullScaleReceipt(multi,multiReceipt)
 assert.deepEqual(multiReceipt,runCombinedFullScalePhysicalStage(multi,multiCommands),
  'incremental and scheduled same-tick command ordering must produce the same audited race')
 assert.deepEqual(multiReceipt.tacticalCommands?.records.map(record=>record.sequence),[1,2])
 pass('same-tick multi-rider commands apply in sequence; same-rider conflicts remain rejected and audited')

 const attackSupport=evidence(true,2),attackSupportCommands=[command(attackSupport,0,1,'attack-attempt',0,'attack'),
  command(attackSupport,0,2,'support-pull',1,'support',attackSupport.stage.riders[0].riderId)]
 const attackSupportReceipt=runCombinedFullScalePhysicalStage(attackSupport,attackSupportCommands)
 assert.equal(auditCombinedFullScaleReceipt(attackSupport,attackSupportReceipt),true)
 assert.deepEqual(attackSupportReceipt.tacticalCommands?.records.map(record=>record.requested.kind),['attack','support'])
 assert.ok(attackSupportReceipt.ticks[0].groups[0].slices[0].speedKmh>runCombinedFullScalePhysicalStage(evidence(false,2)).ticks[0].groups[0].slices[0].speedKmh)
 pass('attack is an effort attempt without forced breakaway; teammate support contributes paid power to the shared physical group')

 const pursuitInput=evidence(true,4) as any
 pursuitInput.stage={...pursuitInput.stage,riders:pursuitInput.stage.riders.map((rider:any,index:number)=>({...rider,attributes:{...rider.attributes,
  flat:index<2?96:18,sprint:index<2?94:20,stamina:index<2?94:24,resistance:index<2?95:22,raceIq:index<2?92:20}}))}
 pursuitInput.materialSegments=[{fromKm:0,toKm:pursuitInput.stage.distanceKm,surface:'severe_cobble'}]
 const pursuitSession=createCombinedFullScalePhysicsSession(pursuitInput)
 let pursuitState=pursuitSession.getCurrentState()
 const hasForwardTarget=()=>pursuitState.activeGroups.some(group=>group.targetGroupId&&
  pursuitState.activeGroups.some(target=>target.groupId===group.targetGroupId&&target.positionKm>group.positionKm)&&group.riderIds.length>=2)
 for(let i=0;i<10&&!hasForwardTarget();i++)pursuitState=pursuitSession.advanceTicks(1)
 assert.ok(pursuitState.activeGroups.length>=2,'the fixed heterogeneous severe-cobble fixture naturally separates a trailing cohort')
 const pursuingGroup=pursuitState.activeGroups.find(group=>group.targetGroupId&&
  pursuitState.activeGroups.some(target=>target.groupId===group.targetGroupId&&target.positionKm>group.positionKm)&&group.riderIds.length>=2)
 assert.ok(pursuingGroup,'the dropped group must have a canonical forward target before chase/follow is admitted')
 const forwardGroup=pursuitState.activeGroups.find(group=>group.groupId===pursuingGroup!.targetGroupId)
 assert.ok(forwardGroup&&forwardGroup.positionKm>pursuingGroup!.positionKm)
 const followerIndex=pursuitInput.stage.riders.findIndex((rider:any)=>rider.riderId===pursuingGroup!.riderIds[0]),
  secondFollowerIndex=pursuitInput.stage.riders.findIndex((rider:any)=>rider.riderId===pursuingGroup!.riderIds[1])
 const chaseFollow=[command(pursuitInput,pursuitState.completedTicks,1,'chase-existing-target',followerIndex,'chase',forwardGroup!.groupId),
  command(pursuitInput,pursuitState.completedTicks,2,'follow-existing-target',secondFollowerIndex,'follow',forwardGroup!.riderIds[0])]
 assert.equal(pursuitSession.submitTacticalCommand(chaseFollow[0]).accepted,true)
 assert.equal(pursuitSession.submitTacticalCommand(chaseFollow[1]).accepted,true)
 const pendingTargetCheckpoint=pursuitSession.createCheckpoint()
 const targetRestored=restoreCombinedFullScalePhysicsSession(pursuitInput,pendingTargetCheckpoint)
 targetRestored.advanceTicks(1)
 const appliedTargetCheckpoint=targetRestored.createCheckpoint()
 const targetRestoredAgain=restoreCombinedFullScalePhysicsSession(pursuitInput,appliedTargetCheckpoint)
 while(!targetRestoredAgain.isComplete())targetRestoredAgain.advanceTicks(2)
 const pursuitReceipt=targetRestoredAgain.finalize();auditCombinedFullScaleReceipt(pursuitInput,pursuitReceipt)
 assert.deepEqual(pursuitReceipt,runCombinedFullScalePhysicalStage(pursuitInput,chaseFollow),
  'targeted chase/follow intents remain identical through pending and applied checkpoint cycles')
 assert.deepEqual(pursuitReceipt.tacticalCommands?.records.map(record=>record.requested.kind),['chase','follow'])
 assert.ok(pursuitReceipt.classification.length===4,'all riders remain on the canonical physical finish path')
 pass('chase/follow bind the existing forward group and remain subject to natural physical pursuit and contact')

 const live=createCombinedFullScalePhysicsSession(e)
 const unauthorized={...command(e,0,1,'bad-owner'),ownerId:id(99)}
 assert.deepEqual(live.submitTacticalCommand(unauthorized),{accepted:false,reason:'unauthorized_owner_or_team',revision:0})
 assert.deepEqual(live.submitTacticalCommand({...command(e,1,1,'stale'),expectedRevision:1}),
  {accepted:false,reason:'stale_or_invalid_tick_boundary',revision:0})
 assert.deepEqual(live.getTacticalCommandDecisions().map(row=>[row.ordinal,row.status,row.reason]),[
  [1,'rejected','unauthorized_owner_or_team'],[2,'rejected','stale_or_invalid_tick_boundary']])
 assert.equal(live.submitTacticalCommand(command(e,0,1)).accepted,true)
 assert.equal(live.submitTacticalCommand(command(e,0,2,'duplicate-rider')).reason,'conflicting_same_tick_command')
 assert.deepEqual(live.getTacticalCommandDecisions().map(row=>row.status),['rejected','rejected','accepted','rejected'])
 live.advanceTicks(1)
 assert.equal(live.getTacticalCommandHistory().length,1)
 assert.deepEqual(live.getTacticalCommandDecisions().map(row=>row.status),['rejected','rejected','applied','rejected'])
 const pending=command(e,1,2);assert.equal(live.submitTacticalCommand(pending).accepted,true)
 const checkpoint=live.createCheckpoint();assert.equal(checkpoint.checkpointVersion,'043BL3C_bk6_tactical_checkpoint_v2')
 assert.equal((checkpoint.runtime as any).tacticalCommands.pending.length,1)
 assert.deepEqual((checkpoint.runtime as any).tacticalCommands.decisions,live.getTacticalCommandDecisions())
 const resumed=restoreCombinedFullScalePhysicsSession(e,checkpoint)
 assert.deepEqual(resumed.getTacticalCommandHistory(),live.getTacticalCommandHistory())
 assert.deepEqual(resumed.getTacticalCommandDecisions(),live.getTacticalCommandDecisions())
 const temp=join('.bl3-build','bl3c-effort-checkpoint.json');mkdirSync('.bl3-build',{recursive:true})
 writeFileSync(temp,JSON.stringify({evidence:e,checkpoint,baselineHash:full.hash}))
 const child=spawnSync(process.execPath,[process.argv[1],'--resume-child',temp],{encoding:'utf8'})
 assert.equal(child.status,0,child.stderr||child.stdout)
 assert.match(child.stdout,/CHILD_TACTICAL_RESUME_HASH=/)
 rmSync(temp,{force:true})
 while(!resumed.isComplete())resumed.advanceTicks(3)
 const restoredReceipt=resumed.finalize();assert.deepEqual(restoredReceipt,full)
 auditCombinedFullScaleReceipt(e,restoredReceipt)
 pass('pending effort survives checkpoint v2, fresh-process restoration and deterministic audited completion')

 const damaged=structuredClone(full) as any
 damaged.ticks[0].groups[0].slices[0].effortMultiplierByRider[e.stage.riders[0].riderId]=1
 rehashReceipt(damaged)
 assert.throws(()=>auditCombinedFullScaleReceipt(e,damaged),/effort witness/)
 const forgedEffect=structuredClone(full) as any
 forgedEffect.tacticalCommands.records[0].outcome.effects.find((effect:any)=>effect.kind==='movement_speed').after+=3
 const transcriptBody={version:forgedEffect.tacticalCommands.version,ordering:forgedEffect.tacticalCommands.ordering,
  records:forgedEffect.tacticalCommands.records}
 forgedEffect.tacticalCommands.sha256=deterministicHashValue(transcriptBody);rehashReceipt(forgedEffect)
 assert.throws(()=>auditCombinedFullScaleReceipt(e,forgedEffect),/effort .*physical effect|effort power response/)
 const forged=structuredClone(full) as any
 forged.ticks[0].groups[0].riders[0].energy-=.02
 rehashReceipt(forged)
 assert.throws(()=>auditCombinedFullScaleReceipt(e,forged),/independent canonical per-slice workload|segment accumulated energy/)
 const duplicate=createCombinedFullScalePhysicsSession(e)
 assert.equal(duplicate.submitTacticalCommand(command(e,0,1)).accepted,true)
 assert.equal(duplicate.submitTacticalCommand(command(e,0,2,'dupe')).accepted,false)
 const badCheckpoint=structuredClone(checkpoint) as any
 badCheckpoint.runtime.tacticalCommands.pending[0].riderId=id(999)
 const pendingId=badCheckpoint.runtime.tacticalCommands.pending[0].commandId
 badCheckpoint.runtime.tacticalCommands.submissions.find((row:any)=>row.commandId===pendingId).riderId=id(999)
 const {checkpointSha256:___,...checkpointBody}=badCheckpoint;badCheckpoint.checkpointSha256=deterministicHashValue(checkpointBody)
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(e,badCheckpoint),/tactical checkpoint|command|incompatible|admission/)
 const forgedDecision=structuredClone(checkpoint) as any
 forgedDecision.runtime.tacticalCommands.decisions[0].status='applied'
 const {checkpointSha256:____,...decisionBody}=forgedDecision;forgedDecision.checkpointSha256=deterministicHashValue(decisionBody)
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(e,forgedDecision),/tactical checkpoint|decision history|lifecycle state/)
 const forgedAcceptedDecision=structuredClone(checkpoint) as any
 forgedAcceptedDecision.runtime.tacticalCommands.decisions.at(-1).sequence+=10
 const {checkpointSha256:_____,...acceptedDecisionBody}=forgedAcceptedDecision
 forgedAcceptedDecision.checkpointSha256=deterministicHashValue(acceptedDecisionBody)
 assert.throws(()=>restoreCombinedFullScalePhysicsSession(e,forgedAcceptedDecision),/tactical checkpoint|lifecycle state/)
 pass('independent audit and checkpoint loader reject rehashed workload/effect, actor and decision-history forgeries')
 console.log(`BL3C.2/3 EFFORT ACCEPTANCE: receipt=${full.hash}; ticks=${full.ticks.length}; commandRecords=${full.tacticalCommands?.records.length}`)
}
