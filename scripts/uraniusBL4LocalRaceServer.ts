/**
 * Local-only BL4 browser review server. It binds to loopback, uses synthetic
 * identities and serves a BK6-backed preview. This is not a deployable service.
 */
import { createServer, type Server } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { COMBINED_CROSSWIND_ECHELON_POLICY, COMBINED_FULL_SCALE_POLICY,
  type CombinedFullScaleEvidence, type CombinedFullScaleReceipt } from '../src/race-engine/simulation/combinedSurfacePhysicalStage'
import { BK6_DEFAULT_EFFORT_MODEL } from '../src/race-engine/simulation/bk6TacticalCommandContract'
import { DEFAULT_ECHELON_REVIEW_POLICY } from '../src/race-engine/simulation/echelonFormation'
import { createAuthoritativeOfflineRaceSession, type BL4Snapshot } from '../src/race-engine/integration/authoritativeOfflineRaceSession'
import { OfflineMultiplayerRaceHub } from '../src/race-engine/integration/offlineMultiplayerRaceHub'

const id = (n: number) => `44000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ids = { r1: id(1), r2: id(2), t1: id(3), t2: id(4), race: id(5), stage: id(6), run: id(7),
  owner1: id(8), owner2: id(9), worker: id(10) }
const riders = [ids.r1, ids.r2].map((riderId, index) => ({
  riderId, teamId: index === 0 ? ids.t1 : ids.t2, riderName: `Synthetic rider ${index + 1}`,
  teamName: `Synthetic team ${index + 1}`, role: 'captain',
  condition: { startingEnergy: 75, fatigueBeforeStage: 0, morale: 50, availabilityStatus: 'fit' },
  attributes: { flat: 70, sprint: 65, climbing: 70, stamina: 70, resistance: 70, recovery: 70,
    acceleration: 70, teamwork: 70, timeTrial: 70, raceIq: 70 },
}))
const stage: any = { raceId: ids.race, stageId: ids.stage, stageName: 'Synthetic BL4 offline preview',
  stageFormat: 'road_race', distanceKm: 1, seed: 'uranius-bl4-browser-preview',
  settings: { tickSeconds: 30, replaySnapshotIntervalSeconds: 30, maximumBreakawaySize: 8, minimumSpeedKmh: 10, maximumSpeedKmh: 70 },
  teams: [{ teamId: ids.t1, teamName: 'Synthetic team 1', captainRiderId: ids.r1, riderIds: [ids.r1] },
    { teamId: ids.t2, teamName: 'Synthetic team 2', captainRiderId: ids.r2, riderIds: [ids.r2] }], riders, orders: [],
  profilePoints: [{ kilometre: 0, elevationMetres: 100 }, { kilometre: 1, elevationMetres: 100 }] }
const evidence: CombinedFullScaleEvidence = { provenance: 'synthetic_review_fixture', mode: COMBINED_FULL_SCALE_POLICY.id,
  physicalMode: 'bk3', topologyPolicy: COMBINED_FULL_SCALE_POLICY, stage,
  openingWeather: { authority: 'stage_weather_snapshot', source: 'synthetic_review_fixture', condition: 'clear', summary: null,
    averageTemperatureC: 18, minimumTemperatureC: 18, maximumTemperatureC: 18, windSpeedKmh: 0, precipitationMm: 0,
    hostCity: null, countryCode: null, directionalWind: { scope: 'synthetic_constant_bearing', courseBearingDegrees: 0, windFromDegrees: 0 },
    courseBearingSegments: [{ fromKm: 0, toKm: 1, courseBearingDegrees: 0 }] },
  weatherIntervals: [{ id: 'steady', fromSecond: 0, condition: 'clear', windSpeedKmh: 0, windFromDegrees: 0,
    averageTemperatureC: 18, precipitationMm: 0 }],
  materialSegments: [{ fromKm: 0, toKm: 1, surface: 'asphalt' }], roadGeometry: [{ fromKm: 0, toKm: 1, cornerRadiusMeters: null }],
  wetnessIntervals: [{ id: 'dry', fromSecond: 0, surface: 'dry' }], descendingCapabilities: riders.map((rider) => ({ riderId: rider.riderId, score: 70 })),
  supply: { [ids.r1]: 1, [ids.r2]: 1 }, policy: COMBINED_CROSSWIND_ECHELON_POLICY,
  crosswindPolicy: { provenance: 'synthetic_review_fixture', minimumLateralWindKmh: 25, requiredExposureSeconds: 90,
    belowThresholdRecoverySecondsPerSecond: 1, minimumCapabilityGap: 5, minimumPaceDeficitKmh: 0.25,
    splitCooldownSeconds: 120, pursuitWindKmh: 15, maximumActiveGroups: 8 },
  echelon: { roadWidthSegments: [{ fromKm: 0, toKm: 1, widthMeters: 6 }], policy: DEFAULT_ECHELON_REVIEW_POLICY },
  tacticalAuthority: { version: '043BL3C_synthetic_owner_map_v1', ownerByTeam: { [ids.t1]: ids.owner1, [ids.t2]: ids.owner2 } },
  tacticalModel: BK6_DEFAULT_EFFORT_MODEL }

export type BL4LocalReviewServer = Readonly<{ server: Server; close: () => Promise<void>;
  evidence: CombinedFullScaleEvidence; readVerifiedReceipt: () => CombinedFullScaleReceipt|null; readSnapshot: () => BL4Snapshot }>
const isLoopback = (address: string | undefined) => address === '127.0.0.1' || address === '::ffff:127.0.0.1' || address === '::1'
const exactKeys = (value: unknown, keys: readonly string[]) => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === [...keys].sort().join(',')

export async function startBL4LocalReviewServer(port = 4179, webRoot = resolve('.bl4-build')): Promise<BL4LocalReviewServer> {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('BL4 review port is invalid')
  const now = Date.now()
  const owner = createAuthoritativeOfflineRaceSession({ evidence, runId: ids.run, scheduledStartMs: now,
    leaseDurationMs: 60_000, workerIds: [ids.worker], now: () => now })
  const lease = owner.claim(ids.worker, 0)
  const hub = new OfflineMultiplayerRaceHub(owner, { distanceKm: 1,
    roster: riders.map((rider) => ({ riderId: rider.riderId, teamId: rider.teamId, displayName: rider.riderName })),
    ownerByTeam: { [ids.t1]: ids.owner1, [ids.t2]: ids.owner2 }, eventCapacity: 64 })
  const clients = [hub.connect(ids.owner1), hub.connect(ids.owner2)] as const
  const commandIds: [Set<string>, Set<string>] = [new Set(), new Set()]
  const teamIds = [ids.t1, ids.t2] as const
  const acknowledgements = (manager: number) => [...commandIds[manager]].map((commandId) => hub.readAcknowledgement(commandId))
    .filter((ack) => ack !== null)
  const json = (response: import('node:http').ServerResponse, status: number, body: unknown) => {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
      'x-content-type-options': 'nosniff' })
    response.end(JSON.stringify(body))
  }
  const readBody = async (request: import('node:http').IncomingMessage): Promise<unknown> => {
    const chunks: Buffer[] = []; let size = 0
    for await (const chunk of request) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += buffer.length
      if (size > 4096) throw new Error('request_too_large')
      chunks.push(buffer)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  }
  const server = createServer(async (request, response) => {
    if (!isLoopback(request.socket.remoteAddress) || !['127.0.0.1', 'localhost'].includes((request.headers.host ?? '').split(':')[0])) {
      json(response, 403, { error: 'loopback_only' }); return
    }
    if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) {
      json(response, 403, { error: 'cross_origin_request_rejected' }); return
    }
    try {
      const url = new URL(request.url ?? '/', `http://${request.headers.host}`)
      if (request.method === 'GET' && url.pathname === '/') {
        const html = await readFile(resolve(webRoot, 'index.html'))
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
          'content-security-policy': "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' })
        response.end(html); return
      }
      if (request.method === 'GET' && (url.pathname === '/offline-preview.js' || url.pathname === '/offline-preview.css')) {
        const file = url.pathname.endsWith('.js') ? 'offline-preview.js' : 'offline-preview.css'
        const content = await readFile(resolve(webRoot, file))
        response.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8',
          'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
        response.end(content); return
      }
      if (request.method === 'GET' && url.pathname === '/api/initial') {
        const managerValue = url.searchParams.get('manager'), manager = Number(managerValue)
        if ((managerValue !== '0' && managerValue !== '1') || !Number.isInteger(manager)) {
          json(response, 400, { error: 'invalid_synthetic_manager' }); return
        }
        const poll = hub.poll(clients[manager].client.clientId, hub.readEventsAfter(0).at(-1)?.sequence ?? 0)
        json(response, 200, { snapshot: hub.readSnapshot(), cursor: poll.cursor, manager: manager,
          controlledTeamId: teamIds[manager], acknowledgements: acknowledgements(manager) }); return
      }
      if (request.method === 'GET' && url.pathname === '/api/poll') {
        const managerValue = url.searchParams.get('manager'), cursorValue = url.searchParams.get('afterSequence')
        const manager = Number(managerValue), cursor = Number(cursorValue)
        if ((managerValue !== '0' && managerValue !== '1') || cursorValue === null || !Number.isInteger(manager) ||
          !Number.isSafeInteger(cursor) || cursor < 0) {
          json(response, 400, { error: 'invalid_poll_request' }); return
        }
        const poll = hub.poll(clients[manager].client.clientId, cursor)
        json(response, 200, { ...poll, acknowledgements: acknowledgements(manager) }); return
      }
      if (request.method === 'POST' && url.pathname === '/api/command') {
        const body = await readBody(request)
        if (!exactKeys(body, ['commandId', 'kind', 'manager', 'payload', 'riderId']) || !Number.isInteger((body as any).manager) ||
          (body as any).manager < 0 || (body as any).manager > 1 || typeof (body as any).commandId !== 'string' ||
          (body as any).commandId.length < 1 || (body as any).commandId.length > 120 || (body as any).kind !== 'effort' ||
          typeof (body as any).riderId !== 'string' || !exactKeys((body as any).payload, ['level']) || (body as any).payload.level !== 'increased') {
          json(response, 400, { accepted: false, reason: 'invalid_synthetic_command' }); return
        }
        const manager = (body as any).manager as 0 | 1
        const ack = hub.submitCommand(clients[manager].client.clientId, { commandId: (body as any).commandId,
          riderId: (body as any).riderId, kind: 'effort', payload: { level: 'increased' } })
        commandIds[manager].add(ack.commandId)
        json(response, 200, { accepted: ack.status === 'queued' || ack.status === 'applied', acknowledgement: ack,
          reason: ack.reason }); return
      }
      if (request.method === 'POST' && url.pathname === '/api/tick') {
        if (owner.readSnapshot().status !== 'running') { json(response, 409, { error: 'race_not_running' }); return }
        const snapshot = hub.executeTick(lease, owner.readSnapshot().stateVersion)
        json(response, 200, { status: snapshot.status, stateVersion: snapshot.stateVersion, completedTicks: snapshot.completedTicks }); return
      }
      json(response, 404, { error: 'not_found' })
    } catch (error) {
      json(response, 400, { error: error instanceof Error ? error.message.slice(0, 100) : 'invalid_request' })
    }
  })
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => { server.off('error', reject); resolveListen() })
  })
  return Object.freeze({ server, evidence,
    readVerifiedReceipt: () => owner.readVerifiedReceipt(),
    readSnapshot: () => owner.readSnapshot(),
    close: () => new Promise<void>((resolveClose, reject) =>
      server.close((error) => error ? reject(error) : resolveClose())) })
}

if (process.argv[1]?.toLowerCase().includes('uraniusbl4localraceserver')) {
  const port = Number(process.env.URANIUS_BL4_LOCAL_PORT ?? '4179')
  void startBL4LocalReviewServer(port).then(({ server }) => {
    const address = server.address()
    console.log(`BL4 synthetic offline race preview listening at http://127.0.0.1:${typeof address === 'object' && address ? address.port : port}`)
    console.log('Loopback only; local in-memory state; synthetic managers; no external services.')
  }).catch((error) => {
    console.error(error instanceof Error ? error.message : 'BL4 local preview failed')
    process.exitCode = 1
  })
}
