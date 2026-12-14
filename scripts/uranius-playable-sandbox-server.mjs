import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPlayableSandboxStore, playableStoreDigest } from './uranius-playable-sandbox-store.mjs'
import { buildPlayableSandboxResults, PLAYABLE_RESULTS_POLICY } from './uranius-playable-sandbox-results.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
const tacticalIdentity = value => typeof value === 'string' && value.length>0 && value.trim()===value && value.length<=128
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(',')
const digest = value => createHash('sha256').update(value, 'utf8').digest('hex')
const cookieName = 'uranius_local_session'
const accountTeamIds = Object.freeze(['00000000-0000-4000-8000-000000009101','00000000-0000-4000-8000-000000009102'])
const managerIds = Object.freeze(['00000000-0000-4000-8000-000000009001','00000000-0000-4000-8000-000000009002'])
const scenarioOptions = Object.freeze({
  quick: { index: 0, name: 'Quick mixed single-day playtest', distanceKm: 4 },
  flat: { index: 1, name: 'Flat road race', distanceKm: 100 },
  mountain: { index: 2, name: 'Mountain road race', distanceKm: 160 },
  mixed: { index: 3, name: 'Mixed-terrain road race', distanceKm: 140 },
})
const requiredTeams = 2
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
  requestedDistance=process.env.URANIUS_PLAYABLE_DISTANCE_KM, playbackIntervalMs=0 }={}) {
  assertEnvironment()
  if(!Number.isSafeInteger(workerLeaseMs)||workerLeaseMs<100||workerLeaseMs>300_000) throw new Error('Local worker lease must be bounded between 100 ms and five minutes')
  const scenarioPolicy=typeof scenarioName==='string'&&Object.hasOwn(scenarioOptions,scenarioName)?scenarioOptions[scenarioName]:null
  if(!scenarioPolicy) {
    if(scenarioName==='itt') throw new Error('Individual time trials are not admitted: the current BK6 race path has no staggered-start time-trial contract.')
    if(scenarioName==='multistage') throw new Error('Interactive multistage races are not admitted yet; use the verified offline three-stage accounting command.')
    throw new Error('URANIUS_PLAYABLE_SCENARIO must be quick, flat, mountain, or mixed')
  }
  const distanceKm=requestedDistance===undefined||requestedDistance===''?scenarioPolicy.distanceKm:Number(requestedDistance)
  const minDistance=scenarioName==='quick'?4:100
  if(!Number.isFinite(distanceKm)||distanceKm<minDistance||distanceKm>250||(scenarioName==='quick'&&distanceKm!==4))
    throw new Error(`${scenarioName} race distance must be ${minDistance}..250 km${scenarioName==='quick'?' (fixed at 4 km)':''}`)
  if(!Number.isSafeInteger(playbackIntervalMs)||playbackIntervalMs<0||(playbackIntervalMs!==0&&(playbackIntervalMs<250||playbackIntervalMs>10_000)))
    throw new Error('URANIUS_PLAYABLE_AUTOPLAY_MS must be 0 (manual) or 250..10000 milliseconds')
  const raceId=`00000000-0000-4000-8000-${String(9300+scenarioPolicy.index*10).padStart(12,'0')}`
  const stageId=`00000000-0000-4000-8000-${String(9301+scenarioPolicy.index*10).padStart(12,'0')}`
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
  let campaign = store.campaign(raceId)
  if (!campaign) {
    const roster = await loadRoster()
    store.saveCampaign({ raceId,stageId,runId:randomUUID(),status:'scheduled',now:now(),
      schedule:{ name:scenarioName==='quick'?'Single-day hills and wet-cobbles playtest':`${scenarioPolicy.name} · synthetic`,
        kind:'one_day',scenario:scenarioName,date:'2026-12-13',scheduledStartMs:now(),distanceKm,
        synthetic:true,stageId,teamIds:accountTeamIds }, preparation:{ teamRiders:Object.fromEntries(accountTeamIds.map(teamId=>[teamId,roster.filter(r=>r.teamId===teamId).map(r=>r.riderId)])), selections:{} } })
    campaign=store.campaign(raceId)
  }

  let runtime = null, storeWorker = null, runtimeEventCursor = 0
  if (campaign.status==='running' || campaign.status==='interrupted') {
    if (!campaign.evidence || !campaign.checkpoint || playableStoreDigest(campaign.evidence)!==campaign.evidenceSha256 ||
        playableStoreDigest(campaign.checkpoint)!==campaign.checkpointSha256) throw new Error('Persisted race evidence/checkpoint integrity is invalid; refusing recovery')
    storeWorker=store.claimWorker(raceId,randomUUID(),now(),workerLeaseMs)
    runtime = await openRuntime(campaign,storeWorker)
    const current=runtime.owner.readSnapshot(),cp=runtime.owner.readCheckpoint()
    if (!cp) throw new Error('Running race has no BK6 checkpoint; resume is refused')
    const transitionEvents=runtime.hub.readEventsAfter(0)
    runtimeEventCursor=store.commandSequenceState(raceId).event-1
    store.persistTransition({ worker:storeWorker,expectedVersion:campaign.stateVersion,snapshot:current,checkpoint:cp,
      events:transitionEvents,commandUpdates:[],status:'running',now:now(),workerLeaseMs })
    campaign=store.campaign(raceId)
    log('Recovered a checkpointed local race under a new fenced worker epoch.')
  } else if (campaign.status==='completed') {
    await ensureFinalized(campaign)
  }

  function managerByTeam() { return Object.fromEntries(store.managers().map(manager=>[manager.teamId,manager.managerId])) }
  async function loadRoster() {
    const { playableRoster } = await runtimeModule()
    return playableRoster()
  }
  async function runtimeModule() {
    if (!bundledRuntime) bundledRuntime=await import(new URL('../.uranius-local/runtime.mjs',import.meta.url).href)
    return bundledRuntime
  }
  async function openRuntime(row,worker) {
    const module=await runtimeModule(), cursors=store.commandSequenceState(row.raceId)
    const checkpoint= row.checkpoint
    return module.openPlayableRuntime({ evidence:row.evidence,runId:row.runId,scheduledStartMs:row.schedule.scheduledStartMs,
      workerId:worker.workerId,restore:checkpoint?{checkpoint,stateVersion:row.stateVersion,fencingToken:worker.epoch}:undefined,
      initialEventSequence:cursors.event,initialCommandSequence:cursors.command,pending:store.pendingCommands(row.raceId) })
  }
  async function ensureFinalized(row) {
    const existing=store.resultSummary(row.raceId)
    if (existing) return existing
    const receipt=row.receipt
    if (!receipt || !row.evidence || row.status!=='completed' || !row.receiptSha256) throw new Error('Completed audited race receipt is not available for finalization')
    const plan=buildPlayableSandboxResults({ evidence:row.evidence,receipt,managerByTeam:managerByTeam(),openingDate:row.schedule.date })
    const finalized=store.finalizeRace({ raceId:row.raceId,receiptSha256:row.receiptSha256,result:plan,policyVersion:PLAYABLE_RESULTS_POLICY.version,
      stageResults:plan.stageResults,classifications:plan.classifications,rankings:plan.rankings,transactions:plan.transactions,
      notifications:plan.notifications,now:now() })
    log(`Sandbox classification and credit ledger finalized (${finalized.status}).`)
    return store.resultSummary(row.raceId)
  }

  async function executeTick(expectedVersion) {
    campaign=store.campaign(raceId)
    if (!runtime||!storeWorker||campaign.status!=='running'||runtime.owner.readSnapshot().status!=='running')
      return { status:409, body:{error:'race_not_running'} }
    const opening=runtime.owner.readSnapshot()
    if (expectedVersion!==campaign.stateVersion||expectedVersion!==opening.stateVersion)
      return { status:409, body:{error:'stale_tick_request',currentStateVersion:campaign.stateVersion} }
    store.assertWorker(storeWorker,now(),workerLeaseMs)
    const result=runtime.hub.executeTick(runtime.lease,opening.stateVersion)
    const checkpoint=result.status==='running'?runtime.owner.checkpoint(runtime.lease,runtime.owner.readSnapshot().stateVersion):null
    const finalSnapshot=runtime.owner.readSnapshot(),receipt=runtime.owner.readVerifiedReceipt()
    const newEvents=runtime.hub.readEventsAfter(runtimeEventCursor),commandUpdates=[]
    for (const row of store.commandHistory(raceId)) {
      const ack=runtime.hub.readAcknowledgement(row.commandId)
      if (!ack) continue
      const status=ack.status==='applied'?'applied':ack.status==='rejected'?'rejected':'queued'
      if (status!==row.status || JSON.stringify(ack)!==JSON.stringify(row.acknowledgement)) commandUpdates.push({commandId:row.commandId,status,
        acknowledgement:ack,appliedTick:status==='applied'?ack.applicationTick:null})
    }
    const nextStatus=result.status==='completed'?'completed':'running'
    try {
      store.persistTransition({worker:storeWorker,expectedVersion:campaign.stateVersion,snapshot:finalSnapshot,checkpoint,receipt,
        events:newEvents,commandUpdates,status:nextStatus,now:now(),workerLeaseMs})
    } catch (error) {
      // Discard any undurable in-memory advancement and reopen the last committed checkpoint.
      runtime=await openRuntime(campaign,storeWorker)
      runtimeEventCursor=store.commandSequenceState(raceId).event-1
      throw error
    }
    runtimeEventCursor=newEvents.at(-1)?.sequence??runtimeEventCursor
    campaign=store.campaign(raceId)
    let finalResults=null
    if (nextStatus==='completed') finalResults=await ensureFinalized(campaign)
    return { status:200, body:{completed:nextStatus==='completed',status:nextStatus,stateVersion:campaign.stateVersion,
      completedTicks:finalSnapshot.simulationTick,receiptSha256:campaign.receiptSha256,finalResults:!!finalResults} }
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
      if (method==='GET' && (url.pathname==='/api/state' || url.pathname==='/api/me')) {
        campaign=store.campaign(raceId)
        const prepared=campaign.preparation.selections??{},result=campaign.status==='completed'?store.resultSummary(raceId):null
        const latest=runtime?.hub.readSnapshot() ?? campaign.snapshot
        const cursorState=store.commandSequenceState(raceId)
        const managerTeam=manager.teamId
        const acknowledgements=store.commandHistory(raceId).filter(row=>row.managerId===manager.managerId).map(row=>row.acknowledgement)
        const responseBody={ identity:{managerId:manager.managerId,username:manager.username,displayName:manager.displayName,teamId:manager.teamId,
          teamName:`Sandbox team ${accountTeamIds.indexOf(manager.teamId)+1}`,credits:store.managerBalance(manager.teamId)?.credits??0,
          rankingPoints:store.managerBalance(manager.teamId)?.rankingPoints??0,
          squad:roster.filter(r=>r.teamId===managerTeam).map(r=>({riderId:r.riderId,riderName:r.riderName,role:r.role})) },
          race:{raceId,name:campaign.schedule.name,scenario:campaign.schedule.scenario??'quick',status:campaign.status,
            preparedTeams:Object.keys(prepared).length,requiredTeams,distanceKm:campaign.schedule.distanceKm,
            playbackIntervalMs:playbackIntervalMs===0?null:playbackIntervalMs},
          selectedRiders:prepared[managerTeam]??[],snapshot:latest,cursor:cursorState.event-1,acknowledgements,finalResults:result }
        return json(response,200,responseBody)
      }
      if (method==='GET' && url.pathname==='/api/poll') {
        const cursorText=url.searchParams.get('afterSequence'),after=Number(cursorText)
        if (cursorText===null||!Number.isSafeInteger(after)||after<0) return json(response,400,{error:'invalid_event_cursor'})
        campaign=store.campaign(raceId)
        const all=store.readEvents(raceId,0),latestSequence=all.at(-1)?.sequence??0,firstSequence=all[0]?.sequence??1
        const requiresSnapshot=after>latestSequence||after<firstSequence-1
        const events=requiresSnapshot?[]:store.readEvents(raceId,after).map(({sha256:_sha256,...event})=>event)
        return json(response,200,{events,requiresSnapshot,snapshot:requiresSnapshot?(runtime?.hub.readSnapshot()??campaign.snapshot):null,
          cursor:requiresSnapshot?latestSequence:(events.at(-1)?.sequence??after),acknowledgements:store.commandHistory(raceId).filter(row=>row.managerId===manager.managerId).map(row=>row.acknowledgement)})
      }
      if (method==='POST' && url.pathname==='/api/prepare') {
        const body=await bodyJson(request)
        if (!exact(body,['riderIds'])) return json(response,400,{error:'invalid_preparation_request'})
        const result=store.updatePreparation(manager.managerId,manager.teamId,body.riderIds,raceId)
        campaign=store.campaign(raceId)
        return json(response,200,{prepared:result.prepared,message:result.prepared?'Both managers have locked their selections. The race can start.':'Your team selection is locked. Waiting for the other manager.'})
      }
      if (method==='POST' && url.pathname==='/api/start') {
        campaign=store.campaign(raceId)
        if (campaign.status!=='prepared'||Object.keys(campaign.preparation.selections??{}).length!==requiredTeams) return json(response,409,{error:'both_team_selections_required'})
        const module=await runtimeModule()
        const evidence=module.buildPlayableEvidence({raceId,stageId,runId:campaign.runId,ownerByTeam:managerByTeam(),
          selections:campaign.preparation.selections,scheduleDate:campaign.schedule.date,
          scenario:campaign.schedule.scenario??'quick',distanceKm:campaign.schedule.distanceKm})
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
        const body=await bodyJson(request)
        if (!exact(body,['commandId','kind','payload','riderId']) || typeof body.commandId!=='string' || body.commandId.length<1 || body.commandId.length>128 ||
          !uuid(body.riderId) || !['effort','attack','chase','follow','support'].includes(body.kind) || !body.payload || typeof body.payload!=='object' || Array.isArray(body.payload)) {
          return json(response,400,{accepted:false,error:'invalid_tactical_command'})
        }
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
      stopped=true
      if(autoplayTimer)clearInterval(autoplayTimer)
      await autoplayInFlight
      if(storeWorker) { try{store.releaseWorker(storeWorker,now())}catch{} }
      await new Promise((resolveClose,reject)=>server.close(error=>error?reject(error):resolveClose()))
      store.close()
  }
  return Object.freeze({server,store,address:`http://127.0.0.1:${actualPort}`,credentials:Object.freeze(initialCredentials),
    scenario:Object.freeze({name:scenarioName,distanceKm,playbackIntervalMs}),
    readCampaign:()=>store.campaign(raceId),readRuntime:()=>runtime,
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
