import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { createPlayableSandboxStore, playableStoreDigest } from './uranius-playable-sandbox-store.mjs'
import { buildPlayableSandboxResults, PLAYABLE_RESULTS_POLICY } from './uranius-playable-sandbox-results.mjs'
import { buildPlayableTourConditionCarryover, verifyPlayableTourConditionCarryover } from './uranius-playable-tour-condition.mjs'
import { auditPlayableTourResourceCarryover, buildPlayableTourResourceCarryover, initialPlayableTourResourceOpeningForIds } from './uranius-playable-tour-resources.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
const tacticalIdentity = value => typeof value === 'string' && value.length>0 && value.trim()===value && value.length<=128
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(',')
const digest = value => createHash('sha256').update(value, 'utf8').digest('hex')
const cookieName = 'uranius_local_session'
const accountTeamIds = Object.freeze(['00000000-0000-4000-8000-000000009101','00000000-0000-4000-8000-000000009102'])
const managerIds = Object.freeze(['00000000-0000-4000-8000-000000009001','00000000-0000-4000-8000-000000009002'])
const playableTeamPool=Object.freeze(Array.from({length:20},(_,index)=>`00000000-0000-4000-8000-${String(9101+index).padStart(12,'0')}`))
const scenarioOptions = Object.freeze({
  quick: { index: 0, name: 'Quick mixed single-day playtest', distanceKm: 4 },
  itt: { index: 13, name: 'Short staggered individual time trial', distanceKm: 4 },
  'quick-ai': { index: 6, name: 'Quick race versus local AI', distanceKm: 4 },
  flat: { index: 1, name: 'Flat road race', distanceKm: 100 },
  mountain: { index: 2, name: 'Mountain road race', distanceKm: 160 },
  mixed: { index: 3, name: 'Mixed-terrain road race', distanceKm: 140 },
  tour3: { index: 4, name: 'Three-stage quick tour', distanceKm: 4 },
  'tour3-itt': { index: 14, name: 'Three-stage quick tour with an individual time trial', distanceKm: 4 },
  'tour3-abandon': { index: 9, name: 'Three-stage tour with playable audited abandonment', distanceKm: 4 },
  'tour3-incident': { index: 8, name: 'Three-stage tour with audited BK4 incident and repair', distanceKm: 4 },
  'tour3-realistic': { index: 7, name: 'Three-stage realistic AI tour', distanceKm: 100 },
})
const fail = (condition, message) => { if (!condition) throw new Error(message) }

function parseCookie(header = '') {
  const pair = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))
  if (!pair) return null
  const token = pair.slice(cookieName.length + 1)
  return /^[a-f0-9]{64}$/.test(token) ? token : null
}
function json(response, status, value) {
  response.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store',
    'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer' })
  response.end(JSON.stringify(value))
}
async function bodyJson(request) {
  let bytes = 0; const chunks = []
  for await (const chunk of request) { const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk); bytes += data.length
    if (bytes > 16_384) throw new Error('request_too_large'); chunks.push(data) }
  if (bytes === 0) return null
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
function randomToken() { return randomBytes(32).toString('hex') }
function assertEnvironment() {
  for (const key of ['DATABASE_URL','SUPABASE_URL','SUPABASE_KEY','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_ACCESS_TOKEN',
    'VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','NETLIFY_AUTH_TOKEN']) {
    if (process.env[key]) throw new Error(`Refusing to start local sandbox while external service configuration ${key} is present`)
  }
  if (!root.toLowerCase().includes('project-uranius') || !existsSync(join(root,'PROJECT_URANIUS_MASTER_PLAN.md')))
    throw new Error('This server must run from the isolated Project-Uranius checkout')
}

export async function startPlayableSandboxServer({ port=4179, databasePath=join(root,'.uranius-local','sandbox.sqlite'), webRoot=join(root,'.uranius-local','web'),
  log=console.log, now=()=>Date.now(), workerLeaseMs=120_000, scenarioName=process.env.URANIUS_PLAYABLE_SCENARIO??'quick',
  requestedDistance=process.env.URANIUS_PLAYABLE_DISTANCE_KM, playbackIntervalMs=0, verificationWorkerTestDelayMs=0,
  verificationWorkerFailFirstAttemptForAcceptance=false,verificationWorkerFailBeforeClaimForAcceptance=false,
  opponentMode=process.env.URANIUS_PLAYABLE_OPPONENT_MODE??(scenarioName==='quick-ai'?'ai':'managers'),
  tourTimeLimitPercent=process.env.URANIUS_PLAYABLE_TOUR_TIME_LIMIT_PERCENT===undefined?5:Number(process.env.URANIUS_PLAYABLE_TOUR_TIME_LIMIT_PERCENT),
  fieldSize=process.env.URANIUS_PLAYABLE_FIELD_SIZE===''?undefined:(process.env.URANIUS_PLAYABLE_FIELD_SIZE===undefined?undefined:Number(process.env.URANIUS_PLAYABLE_FIELD_SIZE)) }={}) {
  assertEnvironment()
  if(!Number.isSafeInteger(workerLeaseMs)||workerLeaseMs<100||workerLeaseMs>300_000) throw new Error('Local worker lease must be bounded between 100 ms and five minutes')
  const scenarioPolicy=typeof scenarioName==='string'&&Object.hasOwn(scenarioOptions,scenarioName)?scenarioOptions[scenarioName]:null
  if(!scenarioPolicy) {
    if(scenarioName==='multistage') throw new Error('Use tour3 for a quick tour or tour3-realistic for a realistic 400 km tour.')
    throw new Error('URANIUS_PLAYABLE_SCENARIO must be quick, quick-ai, itt, flat, mountain, mixed, tour3, tour3-itt, tour3-abandon, tour3-incident, or tour3-realistic')
  }
  if(!['managers','ai'].includes(opponentMode))throw new Error('URANIUS_PLAYABLE_OPPONENT_MODE must be managers or ai')
  if(scenarioName==='quick-ai'&&opponentMode!=='ai')throw new Error('quick-ai scenario requires the deterministic synthetic AI opponent')
  if((scenarioName==='itt'||scenarioName==='tour3-itt')&&opponentMode!=='ai')throw new Error('playable individual time trials require the deterministic local AI opponent')
  if(scenarioName==='tour3-incident'&&opponentMode!=='ai')throw new Error('tour3-incident requires the deterministic local AI opponent')
  if(!Number.isFinite(tourTimeLimitPercent)||tourTimeLimitPercent<0||tourTimeLimitPercent>100)
    throw new Error('Synthetic tour time limit must be within the accepted 0..100 percent range')
  if(fieldSize!==undefined&&(!Number.isSafeInteger(fieldSize)||![20,50,100,150,200].includes(fieldSize)))
    throw new Error('Sandbox field size must be 20, 50, 100, 150, or 200 synthetic riders')
  const activeTeamCount=fieldSize===undefined?2:fieldSize/10,activeTeamIds=playableTeamPool.slice(0,activeTeamCount)
  const humanTeamIds=opponentMode==='ai'?[accountTeamIds[0]]:accountTeamIds
  const aiTeamIds=activeTeamIds.filter(teamId=>!humanTeamIds.includes(teamId))
  const tourSportingPolicy=Object.freeze({provenance:'synthetic_review_fixture',groupGapSeconds:.001,
    timeLimitPercent:tourTimeLimitPercent,sprintZoneKm:0,flatFinish:false})
  const requiredTeams=humanTeamIds.length
  const distanceKm=requestedDistance===undefined||requestedDistance===''?scenarioPolicy.distanceKm:Number(requestedDistance)
  const minDistance=['quick','quick-ai','itt','tour3','tour3-itt','tour3-abandon','tour3-incident'].includes(scenarioName)?4:100
  const maxDistance=scenarioName==='itt'?40:250
  if(!Number.isFinite(distanceKm)||distanceKm<minDistance||distanceKm>maxDistance||(['quick','quick-ai','tour3','tour3-itt','tour3-abandon','tour3-incident'].includes(scenarioName)&&distanceKm!==4)||
    scenarioName==='itt'&&![4,20,40].includes(distanceKm)||scenarioName==='tour3-realistic'&&distanceKm!==100)
    throw new Error(`${scenarioName} distance must be ${minDistance}..${maxDistance} km${['quick','quick-ai','tour3'].includes(scenarioName)?' (fixed at 4 km)':scenarioName==='itt'?' (accepted 4, 20, or 40 km test distances)':scenarioName==='tour3-realistic'?' (fixed 100/160/140 km stage profile)':''}`)
  if(!Number.isSafeInteger(playbackIntervalMs)||playbackIntervalMs<0||(playbackIntervalMs!==0&&(playbackIntervalMs<250||playbackIntervalMs>10_000)))
    throw new Error('URANIUS_PLAYABLE_AUTOPLAY_MS must be 0 (manual) or 250..10000 milliseconds')
  if(!Number.isSafeInteger(verificationWorkerTestDelayMs)||verificationWorkerTestDelayMs<0||verificationWorkerTestDelayMs>5_000)
    throw new Error('Verification worker acceptance delay must be within 0..5000 milliseconds')
  if(typeof verificationWorkerFailFirstAttemptForAcceptance!=='boolean')throw new Error('Verification worker acceptance failure flag must be boolean')
  const ittDistanceTag=scenarioName==='itt'&&distanceKm!==4?1_000_000+Math.round(distanceKm*1000):0
  const legacyRaceId=`00000000-0000-4000-8000-${String(9300+scenarioPolicy.index*10+ittDistanceTag).padStart(12,'0')}`
  const isTour=scenarioName==='tour3'||scenarioName==='tour3-itt'||scenarioName==='tour3-abandon'||scenarioName==='tour3-incident'||scenarioName==='tour3-realistic'
  const baseRaceId=fieldSize===undefined?legacyRaceId:`00000000-0000-4000-8000-${String((isTour?23000+scenarioPolicy.index*100+fieldSize:10000+scenarioPolicy.index*300+fieldSize)+ittDistanceTag).padStart(12,'0')}`
  const localRoot=resolve(root,'.uranius-local')
  const resolvedDatabase=resolve(databasePath)
  if (!resolvedDatabase.startsWith(`${localRoot}${process.platform==='win32'?'\\':'/'}`) || !resolvedDatabase.endsWith(`${process.platform==='win32'?'\\':'/'}sandbox.sqlite`))
    throw new Error('Local playable SQLite must remain under the pinned .uranius-local project directory')
  const resolvedWeb=resolve(webRoot)
  if (!resolvedWeb.startsWith(`${localRoot}${process.platform==='win32'?'\\':'/'}`))
    throw new Error('Local playable assets must remain under the pinned .uranius-local project directory')
  const store = createPlayableSandboxStore(databasePath)
  let bundledRuntime = null
  let managerRows = store.managers()
  const initialCredentials = []
  if (managerRows.length === 0) {
    const teams = accountTeamIds
    const newManagers = []
    for (let i=0;i<2;i++) {
      const password = randomBytes(18).toString('base64url')
      newManagers.push({ managerId:managerIds[i], username:`manager-${i===0?'a':'b'}`, password, teamId:teams[i],
        displayName:`Sandbox manager ${i===0?'A':'B'}` })
      initialCredentials.push({ username:`manager-${i===0?'a':'b'}`, password })
    }
    store.createManagers(newManagers,now())
    managerRows=store.managers()
  }
  fail(managerRows.length===2 && managerRows.every((manager,index)=>manager.managerId===managerIds[index]&&manager.teamId===accountTeamIds[index]),
    'local sandbox database contains unexpected manager identities or team mappings')
  let raceId=baseRaceId,stageId=`00000000-0000-4000-8000-${String(9301+scenarioPolicy.index*10+ittDistanceTag+
    (scenarioName==='itt'&&fieldSize!==undefined?fieldSize*100:0)).padStart(12,'0')}`
  let campaign
  if(isTour){
    const realistic=scenarioName==='tour3-realistic'
    const stages=(realistic?[
      {scenario:'flat',distanceKm:100,name:'Opening flat stage'},
      {scenario:'mountain',distanceKm:160,name:'Mountain stage'},
      {scenario:'mixed',distanceKm:140,name:'Mixed weather and cobbles'}]:[
      {scenario:'quick',distanceKm:4,name:'Opening hills'},
      {scenario:scenarioName==='tour3-itt'?'itt':'quick',distanceKm:4,name:scenarioName==='tour3-itt'?'Individual time trial':'Wet cobbles'},
      {scenario:'quick',distanceKm:4,name:'Final circuits'}]).map((stage,index)=>({stageNumber:index+1,raceId:`00000000-0000-4000-8000-${String((realistic?29341:scenarioName==='tour3-incident'?10341:scenarioName==='tour3-abandon'?30341:scenarioName==='tour3-itt'?32341:9341)+index).padStart(12,'0')}`,
      stageId:`00000000-0000-4000-8000-${String((realistic?29351:scenarioName==='tour3-incident'?10351:scenarioName==='tour3-abandon'?30351:scenarioName==='tour3-itt'?32351:9351)+index).padStart(12,'0')}`,date:`2026-12-${String(14+index).padStart(2,'0')}`,...stage,
      ...(scenarioName==='tour3-incident'&&index===1?{physicalMode:'bk4',incidentRepair:true}:{})}))
    if(fieldSize!==undefined)for(let index=0;index<stages.length;index++){
      const base=realistic?28000:scenarioName==='tour3-incident'?26000:scenarioName==='tour3-abandon'?30000:scenarioName==='tour3-itt'?32000:24000
      stages[index].raceId=`00000000-0000-4000-8000-${String(base+fieldSize*10+index).padStart(12,'0')}`
      stages[index].stageId=`00000000-0000-4000-8000-${String(base+1000+fieldSize*10+index).padStart(12,'0')}`
    }
    for(const entry of stages){
      if(store.campaign(entry.raceId))continue
      const roster=await loadRoster()
      const ownerByTeam=Object.fromEntries(activeTeamIds.map(teamId=>[teamId,teamId===accountTeamIds[0]?managerIds[0]:managerIds[1]]))
      store.saveCampaign({raceId:entry.raceId,stageId:entry.stageId,runId:randomUUID(),status:'scheduled',now:now(),
        schedule:{name:`Tour stage ${entry.stageNumber}: ${entry.name}`,kind:'multistage',tourId:baseRaceId,stageNumber:entry.stageNumber,totalStages:3,opponentMode,
          tourStageSchedule:stages.map(({stageNumber,name,date,distanceKm,scenario})=>({stageNumber,name,date,distanceKm,individualTimeTrial:scenario==='itt'})),scenario:entry.scenario,date:entry.date,
          scheduledStartMs:now(),distanceKm:entry.distanceKm,synthetic:true,stageId:entry.stageId,teamIds:activeTeamIds,humanTeamIds,aiTeamIds,ownerByTeam,fieldSize,requiredTeams,
          sportingPolicy:tourSportingPolicy,physicalMode:entry.physicalMode??'bk3',incidentRepair:entry.incidentRepair??false,
          individualTimeTrial:scenarioName==='tour3-itt'&&entry.scenario==='itt',riderLifecycleEnabled:scenarioName==='tour3-abandon'||scenarioName==='tour3-itt'},
        preparation:{teamRiders:Object.fromEntries(activeTeamIds.map(teamId=>[teamId,roster.filter(r=>r.teamId===teamId).map(r=>r.riderId)])),
          selections:Object.fromEntries(aiTeamIds.map(teamId=>[teamId,roster.filter(r=>r.teamId===teamId).slice(0,fieldSize===undefined?5:10).map(r=>r.riderId)])),
          resourceOpeningByRider:initialPlayableTourResourceOpeningForIds(activeTeamIds.flatMap(teamId=>roster.filter(r=>r.teamId===teamId).map(r=>r.riderId)),
            {repairKits:scenarioName==='tour3-incident'})}})
    }
    const rows=store.tourCampaignsForSummary(baseRaceId)
    if(rows.length!==3||rows.some((row,index)=>row.schedule.stageNumber!==index+1||row.schedule.opponentMode!==opponentMode||row.schedule.fieldSize!==fieldSize||
      (row.schedule.physicalMode??'bk3')!==(scenarioName==='tour3-incident'&&index===1?'bk4':'bk3')||
      !!row.schedule.incidentRepair!==(scenarioName==='tour3-incident'&&index===1)||
      !!row.schedule.riderLifecycleEnabled!==(scenarioName==='tour3-abandon'||scenarioName==='tour3-itt')||
      !!row.schedule.individualTimeTrial!==(scenarioName==='tour3-itt'&&index===1)||
      rows.reduce((sum,row)=>sum+row.schedule.distanceKm,0)!==(realistic?400:12)))
      throw new Error('Stored short-tour schedule is incomplete, reordered, or uses another opponent mode')
    const activeCampaignSummary=rows.find(row=>row.status!=='completed')??rows.at(-1)
    campaign=activeCampaignSummary?store.campaign(activeCampaignSummary.raceId):null
    if(!campaign)throw new Error('Stored tour stage could not be loaded from its validated summary')
    if(campaign.schedule.sportingPolicy&&JSON.stringify(campaign.schedule.sportingPolicy)!==JSON.stringify(tourSportingPolicy))
      throw new Error('Stored tour sporting policy differs from this launch; use its original policy or the safe local reset')
    raceId=campaign.raceId;stageId=campaign.stageId
    }else{
    campaign=store.campaign(raceId)
  }
  if (!campaign) {
    const roster = await loadRoster()
    const ownerByTeam=Object.fromEntries(activeTeamIds.map(teamId=>[teamId,teamId===accountTeamIds[0]?managerIds[0]:managerIds[1]]))
    store.saveCampaign({ raceId,stageId,runId:randomUUID(),status:'scheduled',now:now(),
        schedule:{ name:scenarioName==='quick'?'Single-day hills and wet-cobbles playtest':`${scenarioPolicy.name} · synthetic`,
        kind:'one_day',scenario:scenarioName==='quick-ai'?'quick':scenarioName,date:'2026-12-13',scheduledStartMs:now(),distanceKm,opponentMode,
        individualTimeTrial:scenarioName==='itt',riderLifecycleEnabled:scenarioName==='itt',
        synthetic:true,stageId,teamIds:activeTeamIds,humanTeamIds,aiTeamIds,ownerByTeam,fieldSize,requiredTeams },
      preparation:{ teamRiders:Object.fromEntries(activeTeamIds.map(teamId=>[teamId,roster.filter(r=>r.teamId===teamId).map(r=>r.riderId)])),
        selections:Object.fromEntries(aiTeamIds.map(teamId=>[teamId,roster.filter(r=>r.teamId===teamId).slice(0,fieldSize===undefined?5:10).map(r=>r.riderId)])) } })
    campaign=store.campaign(raceId)
  }
  if((campaign.schedule.opponentMode??'managers')!==opponentMode||campaign.schedule.fieldSize!==fieldSize)
    throw new Error('Saved race opponent mode/field size differs; choose its original launch option or use the safe local reset')

  let runtime = null, storeWorker = null, runtimeEventCursor = 0
  const verificationWorkers=new Map()
  const verificationRescheduleRequested=new Set()
  const verificationMetrics=new Map()
  let stopping=false
  const executionMetrics = { ticks: 0, physicalTickMs: 0, checkpointGenerationMs: 0, snapshotProjectionMs: 0,
    transitionPersistenceMs: 0, maximumCheckpointBytes: 0, maximumPhysicalTickMs: 0, maximumTickApiMs: 0 }
  if (campaign.status==='running' || campaign.status==='interrupted') {
    const evidenceIntegrityValid=!!campaign.evidence&&playableStoreDigest(campaign.evidence)===campaign.evidenceSha256
    const checkpointIntegrityValid=!!campaign.checkpoint&&playableStoreDigest(campaign.checkpoint)===campaign.checkpointSha256
    if(!evidenceIntegrityValid||!checkpointIntegrityValid)throw new Error(`Persisted race recovery integrity failed (evidencePresent=${!!campaign.evidence},evidence=${evidenceIntegrityValid},checkpointPresent=${!!campaign.checkpoint},checkpoint=${checkpointIntegrityValid}); refusing recovery`)
    storeWorker=store.claimWorker(raceId,randomUUID(),now(),workerLeaseMs)
    runtime = await openRuntime(campaign,storeWorker)
    const current=runtime.owner.readSnapshot(),cp=runtime.owner.readCheckpoint()
    if (!cp) throw new Error('Running race has no BK6 checkpoint; resume is refused')
    const transitionEvents=runtime.hub.readEventsAfter(0)
    runtimeEventCursor=store.commandSequenceState(raceId).event-1
    // The verified archive already points to the durable tick journal. The
    // restored in-memory checkpoint contains expanded history for the BK6
    // auditor, so do not write that expansion back as another full copy.
    store.persistTransition({ worker:storeWorker,expectedVersion:campaign.stateVersion,snapshot:current,checkpoint:null,
      events:transitionEvents,commandUpdates:[],status:'running',now:now(),workerLeaseMs })
    campaign=store.campaign(raceId)
    log('Recovered a checkpointed local race under a new fenced worker epoch.')
  } else if (campaign.status==='completed') {
    await ensureFinalized(campaign)
  }

  function raceTeamsFor(row=campaign){
    const ids=row.schedule.teamIds??accountTeamIds
    return row.schedule.tourId&&row.schedule.stageNumber>1?ids.filter(teamId=>(row.preparation.teamRiders?.[teamId]??[]).length>0):ids
  }
  function humanTeamsFor(row=campaign){
    const ids=row.schedule.humanTeamIds??(row.schedule.opponentMode==='ai'?[accountTeamIds[0]]:accountTeamIds),active=new Set(raceTeamsFor(row))
    return ids.filter(teamId=>active.has(teamId))
  }
  function aiTeamsFor(row=campaign){
    const ids=row.schedule.aiTeamIds??(row.schedule.opponentMode==='ai'?[accountTeamIds[1]]:[]),active=new Set(raceTeamsFor(row))
    return ids.filter(teamId=>active.has(teamId))
  }
  function managerByTeam() { return campaign.schedule.ownerByTeam??Object.fromEntries(store.managers().map(manager=>[manager.teamId,manager.managerId])) }
  async function loadRoster() {
    const { playableRoster } = await runtimeModule()
    return playableRoster()
  }
  async function runtimeModule() {
    if (!bundledRuntime) bundledRuntime=await import(new URL('../.uranius-local/runtime.mjs',import.meta.url).href)
    return bundledRuntime
  }
  async function afterVerification(raceIdForJob) {
    const completed=store.campaign(raceIdForJob)
    const finalized=await ensureFinalized(completed)
    if(!finalized)return
    if(completed.schedule.tourId){
      const rows=store.tourCampaignsForSummary(completed.schedule.tourId)
      const next=rows.find(row=>row.schedule.stageNumber===completed.schedule.stageNumber+1)
      if(next){
        store.copyTourPreparation(completed.raceId,next.raceId)
        if(raceId===completed.raceId){raceId=next.raceId;stageId=next.stageId;campaign=store.campaignControl(raceId)
          runtime=null;storeWorker=null;runtimeEventCursor=0}
      }
    }
  }
  function scheduleVerification(raceIdForJob) {
    if(verificationWorkers.has(raceIdForJob)){verificationRescheduleRequested.add(raceIdForJob);return verificationWorkers.get(raceIdForJob)}
    const source=`(async()=>{const {parentPort,workerData}=await import('node:worker_threads');
      let store=null,job=null,phase='worker_start',auditDurationMs=null;try{
        const {createPlayableSandboxStore}=await import(workerData.storeModuleUrl);
        store=createPlayableSandboxStore(workerData.databasePath);
        phase='claim';
        job=store.claimVerificationJob(workerData.raceId);
        if(!job){parentPort.postMessage({kind:'no_job'});return}
        if(workerData.delayMs)await new Promise(resolve=>setTimeout(resolve,workerData.delayMs));
        if(workerData.failFirstAttempt&&job.attempts===1){phase='runtime_load';throw new Error('Injected local acceptance runtime-load fault')}
        const runtime=await import(workerData.runtimeUrl);
        phase='audit';
        const auditStarted=performance.now();
        runtime.auditPlayablePhysicalReceipt(job.evidence,job.receipt);
        auditDurationMs=performance.now()-auditStarted;
        phase='publish';
        store.completeVerificationJob({raceId:job.raceId,jobId:job.jobId,receiptSha256:job.receiptSha256,
          evidenceSha256:job.evidenceSha256,receiptHash:job.expectedReceiptHash});
        parentPort.postMessage({kind:'verified',auditDurationMs});
      }catch(error){
        const integrity=phase==='claim'&&error instanceof Error&&error.message.includes('Persisted verification inputs failed integrity checks');
        const failureClass=phase==='audit'||integrity?'evidence_rejected':'technical_retryable';
        const errorCode=phase==='audit'?'independent_audit_rejected':integrity?'verification_input_integrity_rejected':'verification_worker_failed';
        let persisted=false;
        try{if(store&&job){store.failVerificationJob({raceId:job.raceId,jobId:job.jobId,errorCode,failureClass});persisted=true}
          else if(store){store.failQueuedVerificationJob({raceId:workerData.raceId,errorCode,failureClass});persisted=true}}catch{}
        parentPort.postMessage({kind:'failed',failureClass,persisted,auditDurationMs});
      }
      finally{store?.close()}})();`
    const failBeforeClaim=()=>{
      try{store.failQueuedVerificationJob({raceId:raceIdForJob,errorCode:'verification_worker_start_failed'})}
      catch{log('Could not mark verification startup failure. Results remain blocked pending recovery.')}
    }
    let worker
    try{
      worker=new Worker(verificationWorkerFailBeforeClaimForAcceptance?'throw new Error("Injected startup interruption")':source,
        {eval:true,workerData:{databasePath,raceId:raceIdForJob,
      storeModuleUrl:new URL('./uranius-playable-sandbox-store.mjs',import.meta.url).href,
      runtimeUrl:new URL('../.uranius-local/runtime.mjs',import.meta.url).href,delayMs:verificationWorkerTestDelayMs,
      failFirstAttempt:verificationWorkerFailFirstAttemptForAcceptance}})
    }catch{failBeforeClaim();return null}
    verificationWorkers.set(raceIdForJob,worker)
    worker.on('message',message=>{
      if(message?.kind==='verified'){verificationMetrics.set(raceIdForJob,{auditAndReplayMs:message.auditDurationMs});
        void afterVerification(raceIdForJob).catch(()=>log('Verified receipt finalization is queued for safe local recovery.'))}
      else if(message?.kind==='failed'){
        if(Number.isFinite(message.auditDurationMs))verificationMetrics.set(raceIdForJob,{auditAndReplayMs:message.auditDurationMs})
        if(!message.persisted){try{const job=store.verificationJob(raceIdForJob);if(job?.status==='queued')failBeforeClaim();else if(job?.status==='running')store.failVerificationJob({raceId:raceIdForJob,
          jobId:job.jobId,errorCode:'verification_worker_failed',failureClass:message.failureClass==='evidence_rejected'?'evidence_rejected':'technical_retryable'})}catch{}}
        log(message.failureClass==='evidence_rejected'
          ?'Independent physical evidence was rejected; the job is not retryable and no results or settlement were published.'
          :'Verification infrastructure failed; retry is available for this race and no results or settlement were published.')
      }
    })
    worker.on('error',()=>log('Independent physical verification worker failed; final results remain blocked.'))
    worker.on('exit',code=>{
      verificationWorkers.delete(raceIdForJob)
      if(code!==0&&!stopping){try{const job=store.verificationJob(raceIdForJob);if(job?.status==='running')store.failVerificationJob({raceId:raceIdForJob,
        jobId:job.jobId,errorCode:'verification_worker_interrupted',failureClass:'technical_retryable'})}catch{}}
      const current=store.verificationJob(raceIdForJob)
      if(!stopping&&current?.status==='queued'&&!verificationRescheduleRequested.has(raceIdForJob)){
        failBeforeClaim()
        return
      }
      if(!stopping&&verificationRescheduleRequested.delete(raceIdForJob)&&current?.status==='queued'){
        scheduleVerification(raceIdForJob)
      }
    })
    return worker
  }
  async function openRuntime(row,worker) {
    const module=await runtimeModule(), cursors=store.commandSequenceState(row.raceId)
    let checkpoint=row.checkpoint
    if(checkpoint?.storageVersion==='043BL6_tick_archive_checkpoint_v1')
      checkpoint=module.expandPlayableArchivedCheckpoint(checkpoint,store.tickEvidence(row.raceId,checkpoint.tickCount))
    return module.openPlayableRuntime({ evidence:row.evidence,runId:row.runId,scheduledStartMs:row.schedule.scheduledStartMs,
      workerId:worker.workerId,restore:checkpoint?{checkpoint,stateVersion:row.stateVersion,fencingToken:worker.epoch}:undefined,
      deferCompletionAudit:true,
      initialEventSequence:cursors.event,initialCommandSequence:cursors.command,pending:store.pendingCommands(row.raceId) })
  }
  async function ensureFinalized(row) {
    const verification=store.verificationJob(row.raceId)
    if(verification&&verification.status!=='verified')return null
    const existing=store.resultSummary(row.raceId)
    if (existing&&(!row.schedule.tourId||row.schedule.stageNumber>=row.schedule.totalStages||row.preparation.conditionCarryover)) return existing
    const receipt=row.receipt
    if (!receipt || !row.evidence || row.status!=='completed' || !row.receiptSha256) throw new Error('Completed audited race receipt is not available for finalization')
    const sportingProjection=row.schedule.tourId&&row.schedule.sportingPolicy&&!row.schedule.individualTimeTrial
      ?(await runtimeModule()).projectAndAuditPlayableTourSporting(receipt,row.schedule.sportingPolicy):null
    const plan=buildPlayableSandboxResults({ evidence:row.evidence,receipt,managerByTeam:managerByTeam(),openingDate:row.schedule.date,sportingProjection })
    let tourConditionCarryover=null,tourResourceCarryover=null
    if(row.schedule.tourId&&row.schedule.stageNumber<row.schedule.totalStages){
    const rows=store.tourCampaignsForSummary(row.schedule.tourId),next=rows.find(candidate=>candidate.schedule.stageNumber===row.schedule.stageNumber+1)
      if(!next)throw new Error('Next scheduled tour stage is missing; condition continuity is refused')
      const resourceOpening=Object.fromEntries(row.evidence.stage.riders.map(rider=>[rider.riderId,row.preparation.resourceOpeningByRider?.[rider.riderId]]))
      tourConditionCarryover=buildPlayableTourConditionCarryover({tourId:row.schedule.tourId,
        sourceSchedule:{...row.schedule,raceId:row.raceId,stageId:row.stageId},
        targetSchedule:{...next.schedule,raceId:next.raceId,stageId:next.stageId},
        sourceEvidence:row.evidence,sourceEvidenceSha256:row.evidenceSha256,sourceReceipt:receipt,sourceReceiptSha256:row.receiptSha256,
        stageResults:plan.stageResults})
      tourResourceCarryover=buildPlayableTourResourceCarryover({tourId:row.schedule.tourId,
        sourceSchedule:{...row.schedule,raceId:row.raceId,stageId:row.stageId},
        targetSchedule:{...next.schedule,raceId:next.raceId,stageId:next.stageId},
        sourceEvidence:row.evidence,sourceEvidenceSha256:row.evidenceSha256,sourceReceipt:receipt,sourceReceiptSha256:row.receiptSha256,
        stageResults:plan.stageResults,resourceOpening})
    }
    const finalized=store.finalizeRace({ raceId:row.raceId,receiptSha256:row.receiptSha256,result:plan,policyVersion:PLAYABLE_RESULTS_POLICY.version,
      stageResults:plan.stageResults,classifications:plan.classifications,rankings:plan.rankings,transactions:plan.transactions,
      notifications:plan.notifications,tourConditionCarryover,tourResourceCarryover,now:now() })
    log(`Sandbox classification and credit ledger finalized (${finalized.status}).`)
    return store.resultSummary(row.raceId)
  }
  if(campaign.schedule.tourId&&campaign.schedule.stageNumber>1&&campaign.status==='scheduled'){
    const rows=store.tourCampaignsForSummary(campaign.schedule.tourId),priorSummary=rows.find(row=>row.schedule.stageNumber===campaign.schedule.stageNumber-1)
    if(priorSummary?.status==='completed'){
      const prior=store.campaign(priorSummary.raceId)
      const priorResult=await ensureFinalized(prior)
      if(priorResult){store.copyTourPreparation(prior.raceId,campaign.raceId);campaign=store.campaign(raceId)}
    }
  }
  function tourSummary(row){
    if(!row.schedule.tourId)return null
    const rows=store.tourCampaignsForSummary(row.schedule.tourId),completed=rows.filter(stage=>stage.status==='completed'&&
      (!stage.verificationJob||stage.verificationJob.status==='verified')).map(stage=>({
      stageNumber:stage.schedule.stageNumber,stageId:stage.stageId,name:stage.schedule.name,date:stage.schedule.date,distanceKm:stage.schedule.distanceKm,
      result:store.resultSummary(stage.raceId),conditionCarryover:stage.preparation.conditionCarryover?{
        version:stage.preparation.conditionCarryover.version,sourceStageNumber:stage.preparation.conditionCarryover.sourceStageNumber,
        riders:stage.preparation.conditionCarryover.rows.filter(condition=>condition.eligibleNextStage).map(condition=>({
          riderId:condition.riderId,energyAtNextStart:condition.energyAtNextStart,fatigueAtNextStart:condition.fatigueAtNextStart}))}:null}))
    const byRider=new Map(),pointsByRider=new Map(),mountainByRider=new Map(),teamTimes=new Map()
    for(const stage of completed)for(const finish of stage.result?.result?.classification?.general??[]){
      const current=byRider.get(finish.riderId)??{riderId:finish.riderId,teamId:finish.teamId,totalTimeSeconds:0,stagesFinished:0,points:0}
      current.totalTimeSeconds+=finish.totalTimeSeconds;current.stagesFinished++;current.points+=finish.points??0;byRider.set(finish.riderId,current)
    }
    for(const stage of completed){
      for(const row of stage.result?.result?.classification?.points??[])pointsByRider.set(row.riderId,(pointsByRider.get(row.riderId)??0)+row.points)
      for(const row of stage.result?.result?.classification?.mountain??[])mountainByRider.set(row.riderId,(mountainByRider.get(row.riderId)??0)+row.points)
      for(const row of stage.result?.result?.classification?.team??[])teamTimes.set(row.teamId,(teamTimes.get(row.teamId)??0)+row.totalTimeSeconds)
    }
    const general=[...byRider.values()].filter(r=>r.stagesFinished===completed.length&&completed.length>0)
      .sort((a,b)=>a.totalTimeSeconds-b.totalTimeSeconds||a.riderId.localeCompare(b.riderId))
      .map((r,index,all)=>({...r,rank:index+1,gapSeconds:r.totalTimeSeconds-all[0].totalTimeSeconds}))
    const rankedPoints=totals=>[...totals].filter(([,points])=>points>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
      .map(([riderId,points],index)=>({riderId,points,rank:index+1}))
    const team=[...teamTimes].filter(([teamId])=>completed.length>0&&completed.every(stage=>(stage.result?.result?.classification?.team??[]).some(row=>row.teamId===teamId)))
      .sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0])).map(([teamId,totalTimeSeconds],index,all)=>({teamId,totalTimeSeconds,rank:index+1,gapSeconds:totalTimeSeconds-all[0][1]}))
    return {tourId:row.schedule.tourId,totalStages:row.schedule.totalStages,completedStages:completed.length,
      stageSchedule:row.schedule.tourStageSchedule??rows.map(x=>({stageNumber:x.schedule.stageNumber,name:x.schedule.name,date:x.schedule.date,distanceKm:x.schedule.distanceKm,
        individualTimeTrial:x.schedule.individualTimeTrial===true})),
      stageResults:completed.map(({result,...stage})=>({...stage,classification:result?.result?.classification??null,
        abandonmentHistory:result?.result?.abandonmentHistory??[],
        nonFinishers:(result?.stageResults??[]).filter(row=>row.status!=='finished').map(row=>({riderId:row.rider_id,status:row.status,
          reason:(result?.result?.abandonmentHistory??[]).find(event=>event.riderId===row.rider_id)?.reason??null}))})),general,
      points:rankedPoints(pointsByRider),mountain:rankedPoints(mountainByRider),team,
      complete:completed.length===row.schedule.totalStages}
  }
  function submitDeterministicAiCommand(opening){
    const aiTeams=aiTeamsFor()
    if(!aiTeams.length||opening.simulationTick%8!==5)return {traces:[]}
    const owners=campaign.schedule.ownerByTeam??managerByTeam(),snapshot=runtime?.hub.readSnapshot()
    if(!snapshot)return {traces:[]}
    const traces=[]
    for(const aiTeam of aiTeams){
      const ownerId=owners[aiTeam],clientId=runtime?.clientByManager.get(ownerId),selected=new Set(campaign.preparation.selections?.[aiTeam]??[])
      const evaluatedRiders=snapshot.groups.flatMap(group=>group.riders.map(row=>({...row,physicalGroupId:group.groupId,groupSize:group.riders.length})))
        .filter(row=>row.teamId===aiTeam&&selected.has(row.riderId))
        .map(row=>({riderId:row.riderId,energy:row.energy,groupId:row.physicalGroupId,groupSize:row.groupSize,distanceKm:row.distanceKm}))
        .sort((a,b)=>a.riderId.localeCompare(b.riderId))
      const eligible=evaluatedRiders.filter(row=>row.energy!==null&&row.energy>35)
      const trace={version:'uranius_local_ai_decision_v1',raceId,stageId:campaign.stageId,teamId:aiTeam,ownerId:ownerId??null,
        simulationTick:opening.simulationTick,energyEligibilityThreshold:35,evaluatedRiders,
        opportunities:['effort_increase'],candidateCommand:null,decision:'rejected',rejectionReason:null,submission:null}
      if(!ownerId||!clientId){trace.rejectionReason='synthetic_ai_owner_client_unavailable';traces.push(trace);continue}
      const rider=eligible
        .sort((a,b)=>a.riderId.localeCompare(b.riderId))[0]
      if(!rider){trace.rejectionReason=evaluatedRiders.length?'all_active_selected_riders_at_or_below_energy_threshold':'no_selected_rider_active';traces.push(trace);continue}
      // Increased effort is valid even when physical separation has left the
      // chosen rider alone. An attack would be rejected by the BK6 group-size
      // rule in that state, so the deterministic AI uses the admitted effort
      // command rather than retrying or fabricating a group.
      const commandId=`ai-effort-${raceId}-${opening.simulationTick}-${aiTeam}-${rider.riderId}`
      trace.candidateCommand={commandId,riderId:rider.riderId,kind:'effort',payload:{level:'increased'}}
      const queuedAck={commandId,clientId,sequence:null,status:'queued',reason:null,applicationTick:opening.simulationTick}
      const prior=store.insertCommand({commandId,raceId,managerId:ownerId,teamId:aiTeam,riderId:rider.riderId,kind:'effort',payload:{level:'increased'},
        tick:opening.simulationTick,acknowledgement:queuedAck})
      const acknowledgement=prior.duplicate?prior.acknowledgement:runtime.hub.submitCommand(clientId,{commandId,riderId:rider.riderId,kind:'effort',payload:{level:'increased'}})
      if(!prior.duplicate)store.updateCommandAck(commandId,acknowledgement,acknowledgement.status==='rejected'?'rejected':'queued',null)
      trace.decision=acknowledgement.status==='rejected'?'rejected':'command_queued'
      trace.rejectionReason=acknowledgement.status==='rejected'?acknowledgement.reason:null
      trace.submission={status:acknowledgement.status,reason:acknowledgement.reason,sequence:acknowledgement.sequence??null}
      traces.push(trace)
    }
    const events=runtime.hub.readEventsAfter(runtimeEventCursor)
    store.recordEvents(raceId,events);runtimeEventCursor=events.at(-1)?.sequence??runtimeEventCursor
    return {traces}
  }

  async function executeTick(expectedVersion) {
    const tickApiStarted=performance.now()
    campaign=store.campaignControl(raceId)
    if (!runtime||!storeWorker||campaign.status!=='running'||runtime.owner.readSnapshot().status!=='running')
      return { status:409, body:{error:'race_not_running'} }
    const opening=runtime.owner.readSnapshot()
    if (expectedVersion!==campaign.stateVersion||expectedVersion!==opening.stateVersion)
      return { status:409, body:{error:'stale_tick_request',currentStateVersion:campaign.stateVersion} }
    store.assertWorker(storeWorker,now(),workerLeaseMs)
    runtime.renew(opening.stateVersion)
    const aiDecision=submitDeterministicAiCommand(opening)
    const physicalStarted=performance.now()
    const result=runtime.hub.executeTick(runtime.lease,opening.stateVersion)
    const physicalDuration=performance.now()-physicalStarted
    executionMetrics.physicalTickMs+=physicalDuration
    executionMetrics.maximumPhysicalTickMs=Math.max(executionMetrics.maximumPhysicalTickMs,physicalDuration)
    executionMetrics.ticks+=1
    const checkpointStarted=performance.now()
    const completedTick=runtime.owner.readSnapshot().simulationTick
    // The full chronological evidence is already committed to the contiguous,
    // SHA-256-verified tick journal in the same SQLite transaction below. Store
    // a complete current-state checkpoint that references that journal instead
    // of periodically embedding all prior movement ticks into another copy.
    const checkpoint=result.status==='running'
      ?runtime.owner.checkpointForPersistence(runtime.lease,runtime.owner.readSnapshot().stateVersion):null
    executionMetrics.checkpointGenerationMs+=performance.now()-checkpointStarted
    const snapshotStarted=performance.now()
    const finalSnapshot=runtime.owner.readSnapshot(),receipt=runtime.owner.readVerifiedReceipt()
    const pendingReceipt=runtime.owner.readPendingReceipt()
    executionMetrics.snapshotProjectionMs+=performance.now()-snapshotStarted
    const newEvents=runtime.hub.readEventsAfter(runtimeEventCursor),commandUpdates=[]
    for (const row of store.commandsAtTick(raceId,opening.simulationTick)) {
      const ack=runtime.hub.readAcknowledgement(row.commandId)
      if (!ack) continue
      const status=ack.status==='applied'?'applied':ack.status==='rejected'?'rejected':'queued'
      if (status!==row.status || JSON.stringify(ack)!==JSON.stringify(row.acknowledgement)) commandUpdates.push({commandId:row.commandId,status,
        acknowledgement:ack,appliedTick:status==='applied'?ack.applicationTick:null})
    }
    const aiDecisionTraces=aiDecision.traces.map(trace=>{
      const ack=trace.candidateCommand?runtime.hub.readAcknowledgement(trace.candidateCommand.commandId):null
      return {...trace,execution:ack?{status:ack.status,reason:ack.reason,applicationTick:ack.applicationTick??null}:null}
    })
    const nextStatus=result.status==='completed'?'completed':'running'
    const verificationCandidate=nextStatus==='completed'&&pendingReceipt
      ?(()=>{const frozen=store.campaign(raceId);return {evidence:frozen.evidence,evidenceSha256:frozen.evidenceSha256,receipt:pendingReceipt}})():null
    try {
      const persistStarted=performance.now()
      store.persistTransition({worker:storeWorker,expectedVersion:campaign.stateVersion,snapshot:finalSnapshot,checkpoint,receipt,verificationCandidate,
        events:newEvents,commandUpdates,aiDecisionTraces,withdrawalUpdates:(finalSnapshot.state?.latestTick?.withdrawalEvents??[]).map(event=>({eventId:event.eventId,
          appliedTick:event.tickIndex})),status:nextStatus,now:now(),workerLeaseMs})
      if(checkpoint)executionMetrics.maximumCheckpointBytes=Math.max(executionMetrics.maximumCheckpointBytes,
        store.persistenceDiagnostics().lastCheckpointBytes)
      executionMetrics.transitionPersistenceMs+=performance.now()-persistStarted
    } catch (error) {
      // Discard any undurable in-memory advancement and reopen the last committed checkpoint.
      campaign=store.campaign(raceId)
      runtime=await openRuntime(campaign,storeWorker)
      runtimeEventCursor=store.commandSequenceState(raceId).event-1
      throw error
    }
    runtimeEventCursor=newEvents.at(-1)?.sequence??runtimeEventCursor
    campaign=store.campaignControl(raceId)
    let finalResults=null,nextStage=null,tourComplete=false,completedReceiptSha256=null,completedStageNumber=null
    if (nextStatus==='completed') {
      const completedRaceId=raceId
      campaign=store.campaign(completedRaceId)
      completedStageNumber=campaign.schedule.stageNumber??1
      if(!campaign.verificationJob)throw new Error('Completed playable race lacks its durable independent verification job')
      scheduleVerification(completedRaceId)
    }
    const tickApiDuration=performance.now()-tickApiStarted
    executionMetrics.maximumTickApiMs=Math.max(executionMetrics.maximumTickApiMs,tickApiDuration)
    return { status:200, body:{completed:nextStatus==='completed',status:nextStatus,stateVersion:campaign.stateVersion,
      completedTicks:finalSnapshot.simulationTick,receiptSha256:nextStatus==='completed'?completedReceiptSha256:campaign.receiptSha256,
      finalResults:false,verificationStatus:nextStatus==='completed'?campaign.verificationJob?.status??'queued':null,
      stageCompleted:nextStatus==='completed',completedStageNumber,nextStage,tourComplete} }
  }

  const roster=await loadRoster()
  const users=store.managers()
  const userById=new Map(users.map(user=>[user.managerId,user]))
  const clientByManager=()=>runtime?.clientByManager ?? new Map()
  const hostAllowed=host=>['127.0.0.1','localhost'].includes((host??'').split(':')[0])
  const server=createServer(async(request,response)=>{
    const remote=request.socket.remoteAddress
    if (!['127.0.0.1','::ffff:127.0.0.1','::1'].includes(remote) || !hostAllowed(request.headers.host)) return json(response,403,{error:'loopback_only'})
    const origin=request.headers.origin
    if (origin && origin!==`http://${request.headers.host}`) return json(response,403,{error:'cross_origin_rejected'})
    try {
      const url=new URL(request.url??'/',`http://${request.headers.host}`),method=request.method??'GET'
      if (method==='GET' && url.pathname==='/') {
        const html=await readFile(join(webRoot,'index.html'),'utf8')
        response.writeHead(200,{ 'content-type':'text/html; charset=utf-8','cache-control':'no-store',
          'content-security-policy':"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
          'referrer-policy':'no-referrer','x-content-type-options':'nosniff' });response.end(html);return
      }
      if (method==='GET' && ['/app.js','/app.css'].includes(url.pathname)) {
        const file=join(webRoot,url.pathname.slice(1)),content=await readFile(file)
        response.writeHead(200,{ 'content-type':url.pathname.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8',
          'cache-control':'no-store','x-content-type-options':'nosniff' });response.end(content);return
      }
      if (method==='POST' && url.pathname==='/api/login') {
        const body=await bodyJson(request)
        if (!exact(body,['username','password']) || typeof body.username!=='string' || typeof body.password!=='string' || body.password.length>256) return json(response,400,{error:'invalid_login_request'})
        const manager=store.verifyPassword(body.username,body.password)
        if (!manager) return json(response,401,{error:'invalid_local_credentials'})
        const token=randomToken();store.createSession(manager.managerId,token,now(),8*60*60*1000)
        response.setHeader('set-cookie',`${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`)
        return json(response,200,{authenticated:true,managerId:manager.managerId})
      }
      if (method==='POST' && url.pathname==='/api/logout') {
        store.deleteSession(parseCookie(request.headers.cookie));response.setHeader('set-cookie',`${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`)
        return json(response,200,{signedOut:true})
      }
      const manager=store.sessionManager(parseCookie(request.headers.cookie),now())
      if (!manager) return json(response,401,{error:'local_login_required'})
      if(method==='POST'&&url.pathname==='/api/verification/retry'){
        const body=await bodyJson(request)
        if(!exact(body,['expectedJobId'])||typeof body.expectedJobId!=='string')return json(response,400,{accepted:false,error:'invalid_verification_retry_request'})
        if(!humanTeamsFor().includes(manager.teamId))return json(response,403,{accepted:false,error:'manager_not_authorized_for_race'})
        let retried
        try{retried=store.retryVerificationJob({raceId,expectedJobId:body.expectedJobId,now:now()})}
        catch(error){const message=error instanceof Error?error.message:'retry_rejected'
          const evidenceRejected=message.includes('Evidence-rejected')
          return json(response,evidenceRejected?409:400,{accepted:false,error:evidenceRejected?'evidence_rejected':'verification_retry_rejected'})}
        if(retried.status==='queued')scheduleVerification(raceId)
        return json(response,200,{accepted:true,duplicate:retried.duplicate===true,verification:retried})
      }
      if (method==='GET' && (url.pathname==='/api/state' || url.pathname==='/api/me')) {
        campaign=store.campaignControl(raceId)
        const prepared=campaign.preparation.selections??{},result=campaign.status==='completed'?store.resultSummary(raceId):null
        const tour=tourSummary(campaign)
        const latest=runtime?.hub.readSnapshot() ?? campaign.snapshot
        const ittSchedule=campaign.schedule.individualTimeTrial?{version:'043BK6_ITT_staggered_start_v1',draftingPolicy:'no_competitor_drafting_v1',
          startIntervalSeconds:30,entries:(campaign.schedule.teamIds??[]).flatMap(teamId=>campaign.preparation.selections?.[teamId]??[])
            .map((riderId,startOrder)=>({riderId,startOrder,startRaceSecond:startOrder*30}))}:null
        const ittFinishers=new Map((latest?.provisionalFinishers??[]).map(row=>[row.riderId,row]))
        const ittRiders=new Map((latest?.groups??[]).flatMap(group=>group.riders.map(rider=>[rider.riderId,rider])))
        const ittLive=ittSchedule?{version:ittSchedule.version,draftingPolicy:ittSchedule.draftingPolicy,startIntervalSeconds:ittSchedule.startIntervalSeconds,
          standings:ittSchedule.entries.map(entry=>{const finish=ittFinishers.get(entry.riderId),live=ittRiders.get(entry.riderId)
            return {riderId:entry.riderId,startOrder:entry.startOrder,startRaceSecond:entry.startRaceSecond,
              status:finish?'finished':live?'racing':(latest?.completedTicks??0)<=entry.startOrder?'waiting':'withdrawn',
              elapsedSeconds:finish?finish.finishTimeSeconds-entry.startRaceSecond:live?Math.max(0,latest.raceSecond-entry.startRaceSecond):null,
              distanceKm:finish?campaign.schedule.distanceKm:live?.distanceKm??0,
              rank:finish?.rank??null}})}:null
        const cursorState=store.commandSequenceState(raceId)
        const managerTeam=manager.teamId
        const scheduledHumanTeams=humanTeamsFor()
        const eligibleRiders=new Set(campaign.schedule.tourId?(campaign.preparation.teamRiders?.[managerTeam]??[]):roster.filter(r=>r.teamId===managerTeam).map(r=>r.riderId))
        const acknowledgements=store.commandsForManager(raceId,manager.managerId).map(row=>row.acknowledgement)
        const responseBody={ identity:{managerId:manager.managerId,username:manager.username,displayName:manager.displayName,teamId:manager.teamId,
          teamName:`Sandbox team ${playableTeamPool.indexOf(manager.teamId)+1}`,credits:store.managerBalance(manager.teamId)?.credits??0,
          rankingPoints:store.managerBalance(manager.teamId)?.rankingPoints??0,
          squad:roster.filter(r=>r.teamId===managerTeam&&eligibleRiders.has(r.riderId)).map(r=>({riderId:r.riderId,riderName:r.riderName,role:r.role})) },
          race:{raceId,name:campaign.schedule.name,scenario:campaign.schedule.scenario??'quick',status:campaign.status,
            preparedTeams:scheduledHumanTeams.filter(teamId=>Array.isArray(prepared[teamId])&&prepared[teamId].length>=Math.min(2,(campaign.preparation.teamRiders?.[teamId]??[]).length||2)).length,
            requiredTeams:scheduledHumanTeams.length,teamCount:(campaign.schedule.teamIds??accountTeamIds).length,
            fieldSize:campaign.schedule.fieldSize??null,distanceKm:campaign.schedule.distanceKm,opponentMode,
            playbackIntervalMs:playbackIntervalMs===0?null:playbackIntervalMs,kind:campaign.schedule.kind??'one_day',
            physicalMode:campaign.status==='running'?campaign.evidence?.physicalMode:(campaign.schedule.physicalMode??'bk3'),
            individualTimeTrial:campaign.schedule.individualTimeTrial===true,
            verificationStatus:campaign.verificationJob?.status??(campaign.receiptSha256?'verified':null),
            tacticalCommandsSupported:(campaign.schedule.physicalMode??'bk3')==='bk3',riderLifecycleEnabled:!!campaign.schedule.riderLifecycleEnabled,
            stageNumber:campaign.schedule.stageNumber??1,totalStages:campaign.schedule.totalStages??1,
            continuationBlocked:!!campaign.schedule.tourId&&campaign.schedule.stageNumber>1&&raceTeamsFor().length===0},
          selectedRiders:prepared[managerTeam]??[],snapshot:latest,itt:ittLive,aiDecisionTrace:store.aiDecisionTrace(raceId,20),cursor:cursorState.event-1,
          acknowledgements,verification:campaign.verificationJob,finalResults:result,tour }
        return json(response,200,responseBody)
      }
      if (method==='GET' && url.pathname==='/api/poll') {
        const cursorText=url.searchParams.get('afterSequence'),after=Number(cursorText)
        if (cursorText===null||!Number.isSafeInteger(after)||after<0) return json(response,400,{error:'invalid_event_cursor'})
        campaign=store.campaignControl(raceId)
        const bounds=store.eventBounds(raceId),latestSequence=bounds.latest,firstSequence=bounds.first
        const requiresSnapshot=after>latestSequence||after<firstSequence-1
        const events=requiresSnapshot?[]:store.readEvents(raceId,after).map(({sha256:_sha256,...event})=>event)
        return json(response,200,{events,requiresSnapshot,snapshot:requiresSnapshot?(runtime?.hub.readSnapshot()??campaign.snapshot):null,
          cursor:requiresSnapshot?latestSequence:(events.at(-1)?.sequence??after),acknowledgements:store.commandsForManager(raceId,manager.managerId).map(row=>row.acknowledgement)})
      }
      if (method==='POST' && url.pathname==='/api/prepare') {
        if(!humanTeamsFor().includes(manager.teamId))return json(response,403,{error:'team_is_controlled_by_local_ai'})
        const body=await bodyJson(request)
        if (!exact(body,['riderIds'])) return json(response,400,{error:'invalid_preparation_request'})
        const result=store.updatePreparation(manager.managerId,manager.teamId,body.riderIds,raceId)
        campaign=store.campaign(raceId)
        return json(response,200,{prepared:result.prepared,message:result.prepared?(opponentMode==='ai'?'Your selection is locked. The synthetic AI team is ready. The race can start.':'Both managers have locked their selections. The race can start.'):'Your team selection is locked. Waiting for the other manager.'})
      }
      if (method==='POST' && url.pathname==='/api/start') {
        campaign=store.campaign(raceId)
        const requiredRaceTeams=raceTeamsFor(),teamSelections=campaign.preparation.selections??{}
        const minimum=(teamId)=>campaign.schedule.tourId?Math.min(2,(campaign.preparation.teamRiders?.[teamId]??[]).length):2
        const selectedCount=requiredRaceTeams.reduce((sum,teamId)=>sum+(teamSelections[teamId]?.length??0),0)
        const fieldMismatch=campaign.schedule.fieldSize!==undefined&&(!campaign.schedule.tourId||campaign.schedule.stageNumber===1)
          ?selectedCount!==campaign.schedule.fieldSize:campaign.schedule.fieldSize!==undefined&&selectedCount>campaign.schedule.fieldSize
        if (campaign.status!=='prepared'||!requiredRaceTeams.length||!requiredRaceTeams.every(teamId=>Array.isArray(teamSelections[teamId])&&
          teamSelections[teamId].length>=minimum(teamId)&&teamSelections[teamId].length<=10)||fieldMismatch)
          return json(response,409,{error:'all_human_and_ai_team_selections_required'})
        const module=await runtimeModule()
        let conditionByRider,resourceOpeningByRider=campaign.schedule.tourId?campaign.preparation.resourceOpeningByRider:undefined
        if(campaign.schedule.tourId&&campaign.schedule.stageNumber>1){
          const rows=store.tourCampaignsForSummary(campaign.schedule.tourId),priorSummary=rows.find(row=>row.schedule.stageNumber===campaign.schedule.stageNumber-1)
          if(!priorSummary||priorSummary.status!=='completed')return json(response,409,{error:'prior_tour_stage_not_completed'})
          const prior=store.campaign(priorSummary.raceId)
          await ensureFinalized(prior)
          const priorResult=store.resultSummary(prior.raceId)
          const carried=verifyPlayableTourConditionCarryover({carryover:campaign.preparation.conditionCarryover,tourId:campaign.schedule.tourId,
            sourceSchedule:{...prior.schedule,raceId:prior.raceId,stageId:prior.stageId},
            targetSchedule:{...campaign.schedule,raceId:campaign.raceId,stageId:campaign.stageId},
            sourceEvidence:prior.evidence,sourceEvidenceSha256:prior.evidenceSha256,sourceReceipt:prior.receipt,sourceReceiptSha256:prior.receiptSha256,
            stageResults:(priorResult?.stageResults??[]).map(row=>({riderId:row.rider_id,teamId:row.team_id,status:row.status,rank:row.rank,
              elapsedSeconds:row.elapsed_seconds,penaltySeconds:row.penalty_seconds}))})
          conditionByRider=Object.fromEntries(carried.rows.filter(row=>row.eligibleNextStage).map(row=>[row.riderId,
            {fatigueAtNextStart:row.fatigueAtNextStart,energyAtNextStart:row.energyAtNextStart}]))
          const resourceCarryover=campaign.preparation.resourceCarryover
          const sourceResourceOpening=Object.fromEntries(prior.evidence.stage.riders.map(rider=>[rider.riderId,
            prior.preparation.resourceOpeningByRider?.[rider.riderId]]))
          const verifiedResources=auditPlayableTourResourceCarryover({carryover:resourceCarryover,tourId:campaign.schedule.tourId,
            sourceSchedule:{...prior.schedule,raceId:prior.raceId,stageId:prior.stageId},
            targetSchedule:{...campaign.schedule,raceId:campaign.raceId,stageId:campaign.stageId},
            sourceEvidence:prior.evidence,sourceEvidenceSha256:prior.evidenceSha256,sourceReceipt:prior.receipt,sourceReceiptSha256:prior.receiptSha256,
            stageResults:(priorResult?.stageResults??[]).map(row=>({riderId:row.rider_id,teamId:row.team_id,status:row.status,rank:row.rank,
              elapsedSeconds:row.elapsed_seconds,penaltySeconds:row.penalty_seconds})),resourceOpening:sourceResourceOpening})
          resourceOpeningByRider=Object.fromEntries(verifiedResources.rows.filter(row=>row.eligibleNextStage).map(row=>[row.riderId,{
            energyGelUnits:row.energyGelUnitsAfter,...(row.repairKitUnitsAfter!==undefined?{repairKitUnits:row.repairKitUnitsAfter}:{}),
            equipmentCondition:row.equipmentConditionAfter}]))
          if(JSON.stringify(resourceOpeningByRider)!==JSON.stringify(campaign.preparation.resourceOpeningByRider))
            throw new Error('Persisted next-stage resource/equipment opening differs from the independently reconstructed carryover')
        }
        const selectedForStage=requiredRaceTeams.flatMap(teamId=>campaign.preparation.selections?.[teamId]??[])
        const incidentRiderId=selectedForStage[0],incidentTeamId=roster.find(r=>r.riderId===incidentRiderId)?.teamId
        const helperRiderId=selectedForStage.find(riderId=>riderId!==incidentRiderId&&roster.find(r=>r.riderId===riderId)?.teamId===incidentTeamId)??null
        const evidence=module.buildPlayableEvidence({raceId,stageId,runId:campaign.runId,ownerByTeam:managerByTeam(),
          selections:campaign.preparation.selections,scheduleDate:campaign.schedule.date,
          scenario:campaign.schedule.scenario??'quick',distanceKm:campaign.schedule.distanceKm,teamIds:requiredRaceTeams,
          physicalMode:campaign.schedule.physicalMode??'bk3',
          riderLifecycleEnabled:campaign.schedule.riderLifecycleEnabled===true,
          individualTimeTrial:campaign.schedule.individualTimeTrial===true,
          ...(campaign.schedule.incidentRepair?{repairKitRiderId:incidentRiderId,
            incident:{incidentId:`tour-${campaign.schedule.tourId}-stage-${campaign.schedule.stageNumber}`,riderId:incidentRiderId,
              helperRiderId,onsetSecond:30,repairSeconds:120,energyLossPoints:4}}:{}),
          ...(conditionByRider?{conditionByRider}:{}),
          ...(resourceOpeningByRider?{resourceOpeningByRider:Object.fromEntries(Object.keys(campaign.preparation.selections??{}).flatMap(teamId=>
            (campaign.preparation.selections[teamId]??[]).map(riderId=>[riderId,resourceOpeningByRider[riderId]])))}:{})})
        const evidenceSha256=playableStoreDigest(evidence)
        store.freezeCampaignEvidence(raceId,evidence,evidenceSha256,now())
        campaign=store.campaign(raceId)
        storeWorker=store.claimWorker(raceId,randomUUID(),now(),workerLeaseMs)
        runtime=await openRuntime(campaign,storeWorker)
        const firstCheckpoint=runtime.owner.checkpoint(runtime.lease,runtime.owner.readSnapshot().stateVersion)
        const initial=runtime.owner.readSnapshot(),events=runtime.hub.readEventsAfter(0)
        runtimeEventCursor=events.at(-1)?.sequence??0
        store.persistTransition({worker:storeWorker,expectedVersion:campaign.stateVersion,snapshot:initial,checkpoint:firstCheckpoint,events,
          commandUpdates:[],status:'running',now:now(),workerLeaseMs})
        campaign=store.campaign(raceId)
        return json(response,200,{started:true,raceId,stageId,runId:campaign.runId,stateVersion:campaign.stateVersion})
      }
      if (method==='POST' && url.pathname==='/api/command') {
        if(!humanTeamsFor().includes(manager.teamId))return json(response,403,{accepted:false,error:'team_is_controlled_by_local_ai'})
        if(campaign.schedule.physicalMode==='bk4')return json(response,409,{accepted:false,error:'tactical_commands_not_admitted_during_controlled_bk4_incident_stage'})
        const body=await bodyJson(request)
        if (!exact(body,['commandId','kind','payload','riderId']) || typeof body.commandId!=='string' || body.commandId.length<1 || body.commandId.length>128 ||
          !uuid(body.riderId) || !['effort','attack','chase','follow','support'].includes(body.kind) || !body.payload || typeof body.payload!=='object' || Array.isArray(body.payload)) {
          return json(response,400,{accepted:false,error:'invalid_tactical_command'})
        }
        if(roster.find(row=>row.riderId===body.riderId)?.teamId!==manager.teamId)
          return json(response,403,{accepted:false,error:'rider_is_not_owned_by_authenticated_manager'})
        if (!runtime||!storeWorker||campaign.status!=='running') return json(response,409,{accepted:false,error:'race_not_running'})
        const requestFields=body.kind==='attack'?[]:body.kind==='effort'?['level']:body.kind==='chase'?['targetGroupId']:['targetRiderId']
        if (Object.keys(body.payload).sort().join(',')!==requestFields.sort().join(',') || body.kind==='effort'&&body.payload.level!=='increased' ||
          body.kind==='chase'&&!tacticalIdentity(body.payload.targetGroupId) || ['follow','support'].includes(body.kind)&&!uuid(body.payload.targetRiderId)) {
          return json(response,400,{accepted:false,error:'invalid_tactical_payload'})
        }
        const clientId=clientByManager().get(manager.managerId)
        if (!clientId) return json(response,403,{accepted:false,error:'manager_not_assigned_to_race'})
        const current=runtime.owner.readSnapshot()
        const queuedAck={commandId:body.commandId,clientId,sequence:null,status:'queued',reason:null,applicationTick:current.simulationTick}
        let prior
        try { prior=store.insertCommand({commandId:body.commandId,raceId,managerId:manager.managerId,teamId:manager.teamId,riderId:body.riderId,
          kind:body.kind,payload:body.payload,tick:current.simulationTick,acknowledgement:queuedAck}) }
        catch(error) { return json(response,409,{accepted:false,reason:error instanceof Error?error.message:'command_conflict'}) }
        if (prior.duplicate) return json(response,200,{accepted:prior.status==='queued'||prior.status==='applied',acknowledgement:prior.acknowledgement,reason:null})
        let ack
        try { ack=runtime.hub.submitCommand(clientId,{commandId:body.commandId,riderId:body.riderId,kind:body.kind,payload:body.payload}) }
        catch(error) { ack={...queuedAck,status:'rejected',reason:error instanceof Error?error.message:'command_invalid'} }
        const journalStatus=ack.status==='rejected'?'rejected':'queued'
        store.updateCommandAck(body.commandId,ack,journalStatus,null)
        const events=runtime.hub.readEventsAfter(runtimeEventCursor);store.recordEvents(raceId,events)
        runtimeEventCursor=events.at(-1)?.sequence??runtimeEventCursor
        return json(response,200,{accepted:ack.status==='queued'||ack.status==='accepted'||ack.status==='applied',acknowledgement:ack,reason:ack.reason})
      }
      if (method==='POST' && url.pathname==='/api/abandon') {
        if(!humanTeamsFor().includes(manager.teamId))return json(response,403,{accepted:false,error:'team_is_controlled_by_local_ai'})
        if(campaign.schedule.riderLifecycleEnabled!==true||campaign.schedule.physicalMode==='bk4')
          return json(response,409,{accepted:false,error:'versioned_bk3_rider_lifecycle_not_enabled'})
        const body=await bodyJson(request)
        if(!exact(body,['eventId','reason','riderId'])||typeof body.eventId!=='string'||body.eventId.length<1||body.eventId.length>128||
          !uuid(body.riderId)||!['voluntary','medical','mechanical'].includes(body.reason))
          return json(response,400,{accepted:false,error:'invalid_abandonment_request'})
        if(roster.find(row=>row.riderId===body.riderId)?.teamId!==manager.teamId)
          return json(response,403,{accepted:false,error:'rider_is_not_owned_by_authenticated_manager'})
        if(!runtime||!storeWorker||campaign.status!=='running')return json(response,409,{accepted:false,error:'race_not_running'})
        const prior=store.withdrawalRequest(raceId,body.eventId)
        if(prior){
          const same=prior.riderId===body.riderId&&prior.reason===body.reason&&prior.managerId===manager.managerId&&prior.teamId===manager.teamId
          return json(response,same?200:409,{accepted:same,duplicate:same,reason:same?'already_recorded':'idempotency_key_conflict',
            applicationTick:prior.applicationTick,status:prior.status})
        }
        const opening=runtime.owner.readSnapshot()
        if(opening.stateVersion!==campaign.stateVersion)return json(response,409,{accepted:false,error:'stale_authoritative_state'})
        store.assertWorker(storeWorker,now(),workerLeaseMs)
        const result=runtime.owner.submitRiderWithdrawal(runtime.lease,opening.stateVersion,{eventId:body.eventId,managerId:manager.managerId,
          teamId:manager.teamId,riderId:body.riderId,reason:body.reason})
        if(!result.accepted)return json(response,409,{accepted:false,reason:result.reason})
        const checkpoint=runtime.owner.checkpointForPersistence(runtime.lease,runtime.owner.readSnapshot().stateVersion)
        const snapshot=runtime.owner.readSnapshot(),events=runtime.hub.readEventsAfter(runtimeEventCursor)
        const requestSha256=digest(JSON.stringify({eventId:body.eventId,managerId:manager.managerId,teamId:manager.teamId,riderId:body.riderId,
          reason:body.reason,applicationTick:opening.simulationTick+1}))
        try{
          store.persistTransition({worker:storeWorker,expectedVersion:campaign.stateVersion,snapshot,checkpoint,events,commandUpdates:[],withdrawalRequests:[{
            raceId,eventId:body.eventId,managerId:manager.managerId,teamId:manager.teamId,riderId:body.riderId,reason:body.reason,requestSha256,
            applicationTick:opening.simulationTick+1}],status:'running',now:now(),workerLeaseMs})
        }catch(error){
          campaign=store.campaign(raceId);runtime=await openRuntime(campaign,storeWorker);runtimeEventCursor=store.commandSequenceState(raceId).event-1
          throw error
        }
        runtimeEventCursor=events.at(-1)?.sequence??runtimeEventCursor
        campaign=store.campaignControl(raceId)
        return json(response,200,{accepted:true,duplicate:false,eventId:body.eventId,riderId:body.riderId,
          applicationTick:opening.simulationTick+1,stateVersion:campaign.stateVersion})
      }
      if (method==='POST' && url.pathname==='/api/tick') {
        const body=await bodyJson(request)
        if (!exact(body,['expectedStateVersion']) || !Number.isSafeInteger(body.expectedStateVersion) || body.expectedStateVersion<0)
          return json(response,400,{error:'expected_authoritative_state_version_required'})
        const advanced=await executeTick(body.expectedStateVersion)
        return json(response,advanced.status,advanced.body)
      }
      return json(response,404,{error:'not_found'})
    } catch(error) {
      const message=error instanceof Error?error.message.slice(0,200):'request_failed'
      return json(response,400,{error:message})
    }
  })
  await new Promise((resolveListen,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.off('error',reject);resolveListen()})})
  const address=server.address();const actualPort=typeof address==='object'&&address?address.port:port
  for(const pendingRaceId of store.recoverVerificationJobs())scheduleVerification(pendingRaceId)
  let autoplayInFlight=Promise.resolve()
  const autoplayTimer=playbackIntervalMs===0?null:setInterval(()=>{
    if(campaign.status!=='running') return
    const expected=runtime?.owner.readSnapshot().stateVersion
    if(!Number.isSafeInteger(expected)) return
    autoplayInFlight=executeTick(expected).catch(error=>log(`Automatic local tick paused after a safe failure: ${error instanceof Error?error.message:'tick_failed'}`))
  },playbackIntervalMs)
  autoplayTimer?.unref()
  if (initialCredentials.length) {
    log('First-run synthetic account passwords; save these locally. Passwords are stored only as scrypt hashes:')
    for(const credential of initialCredentials)log(`  ${credential.username}  ${credential.password}`)
  }
  log(`Private Project Uranius sandbox: http://127.0.0.1:${actualPort}`)
  log('Loopback only · local SQLite · synthetic accounts · no outbound integrations · no production or hosted services.')
  let stopped=false
  const close=async()=>{
      if(stopped)return
      stopped=true;stopping=true
      if(autoplayTimer)clearInterval(autoplayTimer)
      await autoplayInFlight
      await Promise.all([...verificationWorkers.values()].map(worker=>worker.terminate().catch(()=>undefined)))
      store.recoverVerificationJobs()
      if(storeWorker) { try{store.releaseWorker(storeWorker,now())}catch{} }
      await new Promise((resolveClose,reject)=>server.close(error=>error?reject(error):resolveClose()))
      store.close()
  }
  return Object.freeze({server,store,address:`http://127.0.0.1:${actualPort}`,credentials:Object.freeze(initialCredentials),
    scenario:Object.freeze({name:scenarioName,distanceKm,playbackIntervalMs}),
    diagnostics:()=>({execution:{...executionMetrics},persistence:store.persistenceDiagnostics(),
      verification:Object.fromEntries(verificationMetrics)}),
    readCampaign:()=>store.campaign(raceId),readRuntime:()=>runtime?Object.freeze({...runtime,owner:Object.freeze({...runtime.owner,
      readVerifiedReceipt:()=>{const current=store.campaign(raceId);return current?.verificationJob?.status==='verified'?current.receipt:runtime.owner.readVerifiedReceipt()}})}):null,
    close})
}

async function runtimeModule() { return import(new URL('../.uranius-local/runtime.mjs',import.meta.url).href) }

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.URANIUS_PLAYABLE_PORT??'4179')
  if (!Number.isInteger(port)||port<0||port>65535) throw new Error('URANIUS_PLAYABLE_PORT must be 0..65535')
  const workerLeaseMs=Number(process.env.URANIUS_PLAYABLE_WORKER_LEASE_MS??'120000')
  const scenarioName=process.env.URANIUS_PLAYABLE_SCENARIO??'quick'
  const playbackIntervalMs=Number(process.env.URANIUS_PLAYABLE_AUTOPLAY_MS??(scenarioName==='quick'?'0':'1000'))
  startPlayableSandboxServer({port,workerLeaseMs,scenarioName,playbackIntervalMs}).then(({close})=>{
    const stop=()=>{void close().then(()=>process.exit(0)).catch(()=>process.exit(1))};process.once('SIGINT',stop);process.once('SIGTERM',stop)
  }).catch(error=>{console.error(error instanceof Error?error.message:'Local sandbox failed to start');process.exitCode=1})
}
