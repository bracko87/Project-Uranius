/**
 * 043BL.4A process-local authoritative owner for one synthetic BK6 race.
 *
 * This is deliberately not a distributed lease or persistence implementation.
 * A registry serializes callers within one JavaScript process. Checkpoints use
 * the canonical BL3 BK6 format, and completed receipts pass the ordinary BK6
 * independent audit (which includes mandatory deterministic replay).
 */
import {
  auditCombinedFullScaleReceipt,
  createCombinedFullScalePhysicsSession,
  restoreCombinedFullScalePhysicsSession,
  type CombinedFullScaleEvidence,
  type CombinedFullScalePhysicsSession,
  type CombinedFullScaleReceipt,
  type CombinedFullScaleSessionState,
  type CombinedFullScaleCheckpoint,
  type CombinedFullScaleArchivedCheckpoint,
} from '../simulation/combinedSurfacePhysicalStage'
import type { BK6TacticalCommandSubmission } from '../simulation/bk6TacticalCommandContract'
import type { BK6WithdrawalReason } from '../simulation/bk6RiderLifecycle'
import { deterministicHashValue } from '../simulation/canonicalSerialization'

export const BL4A_EXECUTION_VERSION = '043BL4A_local_authoritative_execution_v1' as const
export type BL4AStatus = 'scheduled' | 'running' | 'interrupted' | 'completed'
export type BL4ALease = Readonly<{
  raceId: string; stageId: string; runId: string; workerId: string
  fencingToken: number; leaseId: string; expiresAtMs: number
}>
export type BL4Snapshot = Readonly<{
  version: typeof BL4A_EXECUTION_VERSION
  raceId: string; stageId: string; runId: string; inputSha256: string
  status: BL4AStatus; stateVersion: number; simulationTick: number
  currentSecond: number; scheduledStartMs: number
  state: CombinedFullScaleSessionState | null
  receiptHash: string | null
  authority: Readonly<{ official: false; hosted: false; distributedDurability: false }>
}>

const authority = Object.freeze({ official: false as const, hosted: false as const, distributedDurability: false as const })
const fail: (condition: unknown, message: string) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(`043BL.4A ${message}`)
}
const uuid = (value: unknown): value is string => typeof value === 'string' &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
const clone = <T>(value: T): T => structuredClone(value)
function freezeTree<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) freezeTree(child)
    Object.freeze(value)
  }
  return value
}

export type BL4AConfig = Readonly<{
  evidence: CombinedFullScaleEvidence
  runId: string
  scheduledStartMs: number
  leaseDurationMs: number
  workerIds: readonly string[]
  now: () => number
  /** Local durable adapter recovery only; validated against the frozen evidence before use. */
  restoreCheckpoint?: Readonly<{ checkpoint: CombinedFullScaleCheckpoint; stateVersion: number; fencingToken?: number }>
  /** Local durable server audits this candidate in its isolated worker thread. */
  deferCompletionAudit?: boolean
}>

export type BL4AdvanceResult = Readonly<{
  snapshot: BL4Snapshot
  tickSnapshots: readonly BL4Snapshot[]
}>

export interface AuthoritativeOfflineRaceSession {
  readonly inputSha256: string
  readSnapshot(): BL4Snapshot
  claim(workerId: string, expectedStateVersion: number): BL4ALease
  renew(lease: BL4ALease, expectedStateVersion: number): BL4ALease
  advance(lease: BL4ALease, expectedStateVersion: number, maximumTicks?: number): BL4AdvanceResult
  submitCommand(lease: BL4ALease, expectedStateVersion: number, command: BK6TacticalCommandSubmission): Readonly<{
    accepted: boolean; reason: string | null; revision: number
  }>
  submitRiderWithdrawal(lease: BL4ALease, expectedStateVersion: number, request: Readonly<{
    eventId: string; managerId: string; teamId: string; riderId: string; reason: BK6WithdrawalReason
  }>): Readonly<{ accepted: boolean; reason: string | null; revision: number }>
  checkpoint(lease: BL4ALease, expectedStateVersion: number): CombinedFullScaleCheckpoint
  checkpointForPersistence(lease: BL4ALease, expectedStateVersion: number): CombinedFullScaleArchivedCheckpoint
  interrupt(lease: BL4ALease, expectedStateVersion: number): BL4Snapshot
  readCheckpoint(): CombinedFullScaleCheckpoint | null
  readTacticalHistory(): Readonly<{ records: readonly unknown[]; decisions: readonly unknown[] }>
  /** Private local finalization handoff; never expose this through browser APIs. */
  readPendingReceipt(): CombinedFullScaleReceipt | null
  readVerifiedReceipt(): CombinedFullScaleReceipt | null
}

function validateConfig(config: BL4AConfig): CombinedFullScaleEvidence {
  fail(config && typeof config === 'object' && typeof config.now === 'function', 'configuration and monotonic test clock are required')
  fail(uuid(config.runId), 'run identity must be a synthetic UUID')
  fail(Number.isSafeInteger(config.scheduledStartMs) && config.scheduledStartMs >= 0, 'scheduled start must be an explicit epoch millisecond')
  fail(Number.isSafeInteger(config.leaseDurationMs) && config.leaseDurationMs >= 100 && config.leaseDurationMs <= 300_000,
    'local lease duration must be bounded between 100 ms and five minutes')
  fail(Array.isArray(config.workerIds) && config.workerIds.length > 0 && config.workerIds.every(uuid) &&
    new Set(config.workerIds).size === config.workerIds.length, 'worker allow-list must contain unique synthetic UUIDs')
  const evidence = clone(config.evidence)
  fail(evidence?.provenance === 'synthetic_review_fixture' && evidence.mode === '043BK6_full_scale_combined_physics_v1' &&
    (evidence.physicalMode === 'bk3' || evidence.physicalMode === 'bk4') && evidence.stage?.stageFormat === 'road_race',
    'an ordinary synthetic BK6 road-race packet is required')
  fail(uuid(evidence.stage.raceId) && uuid(evidence.stage.stageId) && evidence.stage.riders.length >= 1 &&
    evidence.stage.riders.length <= 200 && evidence.stage.riders.every(rider => uuid(rider.riderId) && uuid(rider.teamId)),
    'BK6 race identity and 1..200 rider roster must be valid')
  fail(evidence.stage.teams.every(team => uuid(team.teamId) && team.riderIds.every(id => evidence.stage.riders.some(r => r.riderId === id))) &&
    new Set(evidence.stage.riders.map(r => r.riderId)).size === evidence.stage.riders.length,
    'team and rider membership must be unique and consistent')
  fail(evidence.tacticalAuthority?.version === '043BL3C_synthetic_owner_map_v1' &&
    evidence.stage.teams.every(team => uuid(evidence.tacticalAuthority!.ownerByTeam[team.teamId])),
    'a complete synthetic team owner map is required for race control')
  fail(evidence.stage.orders.length === 0, 'legacy order input is not admitted by the authoritative BK6 lane')
  fail(evidence.contactScheduling === undefined || evidence.physicalMode === 'bk3', 'BK4 sequential contact mode is not admitted')
  return freezeTree(evidence)
}

export function createAuthoritativeOfflineRaceSession(config: BL4AConfig): AuthoritativeOfflineRaceSession {
  const evidence = validateConfig(config)
  const inputSha256 = deterministicHashValue({ evidence, runId: config.runId, scheduledStartMs: config.scheduledStartMs })
  if (config.restoreCheckpoint) {
    fail(Number.isSafeInteger(config.restoreCheckpoint.stateVersion) && config.restoreCheckpoint.stateVersion >= 0 &&
      Number.isSafeInteger(config.restoreCheckpoint.fencingToken ?? 0) && (config.restoreCheckpoint.fencingToken ?? 0) >= 0,
      'persisted restoration metadata is malformed')
    // Validate compatibility and integrity at admission. This temporary
    // restored session is discarded; the claimed owner restores again when it
    // acquires its new fenced execution lease.
    restoreCombinedFullScalePhysicsSession(evidence, clone(config.restoreCheckpoint.checkpoint))
  }
  let status: BL4AStatus = config.restoreCheckpoint ? 'interrupted' : 'scheduled'
  let stateVersion = config.restoreCheckpoint?.stateVersion ?? 0
  let fencingToken = config.restoreCheckpoint?.fencingToken ?? 0
  let activeLease: BL4ALease | null = null
  let session: CombinedFullScalePhysicsSession | null = null
  let savedCheckpoint: CombinedFullScaleCheckpoint | null = config.restoreCheckpoint ? clone(config.restoreCheckpoint.checkpoint) : null
  let verifiedReceipt: CombinedFullScaleReceipt | null = null
  let pendingReceipt: CombinedFullScaleReceipt | null = null
  const workerIds = new Set(config.workerIds)
  const now = () => {
    const time = config.now()
    fail(Number.isSafeInteger(time) && time >= 0, 'clock returned invalid milliseconds')
    return time
  }
  const baseSnapshot = (): BL4Snapshot => {
    const current = session?.getCurrentState() ?? null
    return clone({ version: BL4A_EXECUTION_VERSION, raceId: evidence.stage.raceId, stageId: evidence.stage.stageId,
      runId: config.runId, inputSha256, status, stateVersion, simulationTick: current?.completedTicks ?? savedCheckpoint?.completedTicks ?? 0,
      currentSecond: current?.currentSecond ?? savedCheckpoint?.nextTickSecond ?? 0, scheduledStartMs: config.scheduledStartMs,
      state: current, receiptHash: verifiedReceipt?.hash ?? null, authority })
  }
  const assertVersion = (expected: number) => fail(Number.isSafeInteger(expected) && expected === stateVersion,
    `stale state version; expected ${stateVersion}`)
  const assertLease = (lease: BL4ALease) => {
    fail(activeLease !== null && lease && lease.raceId === evidence.stage.raceId && lease.stageId === evidence.stage.stageId &&
      lease.runId === config.runId && lease.workerId === activeLease.workerId && lease.fencingToken === activeLease.fencingToken &&
      lease.leaseId === activeLease.leaseId && lease.expiresAtMs === activeLease.expiresAtMs && now() < activeLease.expiresAtMs,
      'stale, expired, foreign, or unfenced worker lease')
  }
  const newLease = (workerId: string): BL4ALease => {
    fencingToken += 1
    return Object.freeze({ raceId: evidence.stage.raceId, stageId: evidence.stage.stageId, runId: config.runId, workerId,
      fencingToken, leaseId: `${config.runId}:${fencingToken}:${workerId}`, expiresAtMs: now() + config.leaseDurationMs })
  }
  const verifyCompletion = () => {
    fail(session?.isComplete(), 'race session has not reached a terminal state')
    const receipt = session!.finalize()
    if (config.deferCompletionAudit === true) {
      // finalize() already returns a detached structured clone. Freeze once and
      // share only this immutable candidate with the local persistence layer.
      pendingReceipt = freezeTree(receipt)
    }
    else {
      auditCombinedFullScaleReceipt(evidence, receipt)
      verifiedReceipt = freezeTree(clone(receipt))
    }
    status = 'completed'
    activeLease = null
    stateVersion += 1
  }
  return Object.freeze({
    inputSha256,
    readSnapshot: baseSnapshot,
    claim(workerId: string, expectedStateVersion: number): BL4ALease {
      assertVersion(expectedStateVersion)
      fail(workerIds.has(workerId), 'worker is not in the frozen local allow-list')
      fail(now() >= config.scheduledStartMs, 'race is not yet due under the explicit local schedule')
      fail(status !== 'completed', 'completed race cannot be claimed')
      if (activeLease && now() < activeLease.expiresAtMs) fail(false, 'another worker owns the live execution lease')
      if (status === 'interrupted') {
        fail(savedCheckpoint !== null, 'expired worker has no checkpoint; recovery is refused')
        session = restoreCombinedFullScalePhysicsSession(evidence, savedCheckpoint)
        status = 'running'
        stateVersion += 1
      } else if (activeLease !== null) {
        // A fenced worker replacement inside this process retains the live
        // deterministic session. Its last committed tick is already durable;
        // process restart restoration uses the archived SQLite checkpoint.
        fail(session !== null, 'expired worker has no live session to resume')
        stateVersion += 1
      } else {
        session = createCombinedFullScalePhysicsSession(evidence)
        status = 'running'
        stateVersion += 1
      }
      activeLease = newLease(workerId)
      return activeLease
    },
    renew(lease: BL4ALease, expectedStateVersion: number): BL4ALease {
      assertLease(lease); assertVersion(expectedStateVersion)
      fail(status === 'running', 'only a running session lease can be renewed')
      activeLease = newLease(lease.workerId)
      stateVersion += 1
      return activeLease
    },
    advance(lease: BL4ALease, expectedStateVersion: number, maximumTicks = 1): BL4AdvanceResult {
      assertLease(lease); assertVersion(expectedStateVersion)
      fail(status === 'running' && session !== null, 'race is not in the running lifecycle state')
      fail(Number.isSafeInteger(maximumTicks) && maximumTicks >= 1 && maximumTicks <= 16, 'tick batch must be in 1..16')
      const tickSnapshots: BL4Snapshot[] = []
      for (let index = 0; index < maximumTicks && !session!.isComplete(); index += 1) {
        session!.advanceTicks(1)
        stateVersion += 1
        tickSnapshots.push(baseSnapshot())
      }
      if (session!.isComplete()) verifyCompletion()
      return Object.freeze({ snapshot: baseSnapshot(), tickSnapshots: Object.freeze(tickSnapshots) })
    },
    submitCommand(lease: BL4ALease, expectedStateVersion: number, command: BK6TacticalCommandSubmission) {
      assertLease(lease); assertVersion(expectedStateVersion)
      fail(status === 'running' && session !== null, 'commands are closed outside a running race')
      fail(command.raceId === evidence.stage.raceId && command.stageId === evidence.stage.stageId,
        'command race identity does not match the authoritative run')
      const result = session.submitTacticalCommand(command)
      if (result.accepted) stateVersion += 1
      return Object.freeze({ ...result })
    },
    submitRiderWithdrawal(lease: BL4ALease, expectedStateVersion: number, request: Parameters<AuthoritativeOfflineRaceSession['submitRiderWithdrawal']>[2]) {
      assertLease(lease); assertVersion(expectedStateVersion)
      fail(status === 'running' && session !== null, 'withdrawal requests are closed outside a running race')
      fail(evidence.physicalMode === 'bk3' && evidence.riderLifecycleVersion === '043AB01_bk6_rider_lifecycle_v1',
        'versioned BK3 rider lifecycle is not enabled for this race')
      fail(request && evidence.tacticalAuthority?.ownerByTeam[request.teamId] === request.managerId &&
        evidence.stage.riders.some(rider => rider.riderId === request.riderId && rider.teamId === request.teamId),
        'withdrawal rider is not owned by the authenticated race manager')
      const result = session.submitRiderWithdrawal({ eventId: request.eventId, riderId: request.riderId, reason: request.reason })
      if (result.accepted) stateVersion += 1
      return Object.freeze({ ...result })
    },
    checkpoint(lease: BL4ALease, expectedStateVersion: number): CombinedFullScaleCheckpoint {
      assertLease(lease); assertVersion(expectedStateVersion)
      fail(status === 'running' && session !== null && !session.isComplete(), 'checkpoint requires an incomplete running race')
      savedCheckpoint = freezeTree(session.createCheckpoint())
      stateVersion += 1
      return clone(savedCheckpoint)
    },
    checkpointForPersistence(lease: BL4ALease, expectedStateVersion: number): CombinedFullScaleArchivedCheckpoint {
      assertLease(lease); assertVersion(expectedStateVersion)
      fail(status === 'running' && session !== null && !session.isComplete(), 'persisted checkpoint requires an incomplete running race')
      stateVersion += 1
      return clone(session.createArchivedCheckpoint())
    },
    interrupt(lease: BL4ALease, expectedStateVersion: number): BL4Snapshot {
      assertLease(lease); assertVersion(expectedStateVersion)
      fail(status === 'running' && session !== null && !session.isComplete(), 'only an incomplete running race can be interrupted')
      savedCheckpoint = freezeTree(session.createCheckpoint())
      status = 'interrupted'; activeLease = null; stateVersion += 1
      return baseSnapshot()
    },
    readCheckpoint: () => savedCheckpoint ? clone(savedCheckpoint) : null,
    readTacticalHistory: () => Object.freeze({ records: clone(session?.getTacticalCommandHistory() ?? []),
      decisions: clone(session?.getTacticalCommandDecisions() ?? []) }),
    readPendingReceipt: () => pendingReceipt,
    readVerifiedReceipt: () => verifiedReceipt ? clone(verifiedReceipt) : null,
  })
}

/** Local process registry: uniqueness and serialization do not cross processes. */
export class LocalAuthoritativeRaceRegistry {
  private readonly sessions = new Map<string, AuthoritativeOfflineRaceSession>()
  create(config: BL4AConfig): AuthoritativeOfflineRaceSession {
    const key = `${config.evidence.stage.raceId}:${config.evidence.stage.stageId}:${config.runId}`
    fail(!this.sessions.has(key), 'duplicate race run identity has already been registered in this process')
    const session = createAuthoritativeOfflineRaceSession(config)
    this.sessions.set(key, session)
    return session
  }
  get(raceId: string, stageId: string, runId: string): AuthoritativeOfflineRaceSession | null {
    return this.sessions.get(`${raceId}:${stageId}:${runId}`) ?? null
  }
}
