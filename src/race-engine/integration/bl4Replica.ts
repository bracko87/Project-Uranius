/** Browser-safe event replication; it has no dependency on the BK6 runner. */
import type { BL4Ack, BL4EventDelta, BL4LiveSnapshot, BL4RaceEvent } from './offlineMultiplayerRaceHub'

export type BL4Replica = Readonly<{
  snapshot: BL4LiveSnapshot
  cursor: number
  commandAcks: Readonly<Record<string, BL4Ack>>
  needsSnapshot: boolean
}>

const fail: (condition: unknown, message: string) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(`043BL.4B replica ${message}`)
}
const clone = <T>(value: T): T => structuredClone(value)
const exactKeys = (value: unknown, keys: readonly string[]) => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === [...keys].sort().join(',')

export function createBL4Replica(snapshot: BL4LiveSnapshot, cursor = 0): BL4Replica {
  fail(snapshot?.version === '043BL4B_local_race_sync_v1' && Number.isSafeInteger(cursor) && cursor >= 0,
    'initial snapshot or cursor is malformed')
  return Object.freeze({ snapshot: clone(snapshot), cursor, commandAcks: Object.freeze({}), needsSnapshot: false })
}

export function applyBL4Event(replica: BL4Replica, event: BL4RaceEvent): BL4Replica {
  fail(event && Number.isSafeInteger(event.sequence) && event.sequence > 0 &&
    event.eventId === `${replica.snapshot.raceId}:${event.sequence}` && event.stateVersion >= 0,
  'event envelope is malformed or belongs to another race')
  if (event.sequence <= replica.cursor) return replica
  if (event.sequence !== replica.cursor + 1) return Object.freeze({ ...replica, needsSnapshot: true })

  if (event.kind === 'race_state') {
    const delta = event.payload as BL4EventDelta
    fail(exactKeys(delta, ['addedFinishers', 'completedTicks', 'latestEvents', 'progress', 'raceId', 'raceSecond',
      'removedGroupIds', 'runId', 'stageId', 'stateVersion', 'status', 'upsertGroups']) &&
      delta.raceId === replica.snapshot.raceId && delta.stageId === replica.snapshot.stageId &&
      delta.runId === replica.snapshot.runId && delta.stateVersion === event.stateVersion &&
      Array.isArray(delta.upsertGroups) && Array.isArray(delta.removedGroupIds) && Array.isArray(delta.addedFinishers),
    'race-state delta identity or structure is invalid')
    fail(event.stateVersion >= replica.snapshot.stateVersion && Number.isSafeInteger(delta.completedTicks) &&
      delta.completedTicks >= replica.snapshot.completedTicks && Number.isFinite(delta.raceSecond) &&
      delta.raceSecond >= replica.snapshot.raceSecond && Number.isFinite(delta.progress) && delta.progress >= 0 &&
      delta.progress <= 1 && Array.isArray(delta.latestEvents), 'race-state delta regresses authoritative state or has invalid clocks')
    fail(new Set(delta.removedGroupIds).size === delta.removedGroupIds.length &&
      new Set(delta.upsertGroups.map((group) => group.groupId)).size === delta.upsertGroups.length &&
      delta.upsertGroups.every((group) => exactKeys(group, ['distanceKm', 'gapDistanceKm', 'gapSeconds', 'groupId', 'riders', 'speedKmh']) &&
        typeof group.groupId === 'string' && Number.isFinite(group.distanceKm) && group.distanceKm >= 0 &&
        Number.isFinite(group.speedKmh) && group.speedKmh >= 0 &&
        (group.gapDistanceKm === null || Number.isFinite(group.gapDistanceKm) && group.gapDistanceKm >= 0) &&
        group.gapSeconds === null && Array.isArray(group.riders) && group.riders.every((rider: BL4LiveSnapshot['groups'][number]['riders'][number]) =>
          exactKeys(rider, ['energy', 'fatigue', 'riderId', 'teamId']) && typeof rider.riderId === 'string' &&
          typeof rider.teamId === 'string' && (rider.energy === null || Number.isFinite(rider.energy)) && rider.fatigue === null)),
    'race-state delta contains a malformed group or rider')

    const groups = new Map(replica.snapshot.groups.map((group) => [group.groupId, group]))
    for (const id of delta.removedGroupIds) groups.delete(id)
    for (const group of delta.upsertGroups) groups.set(group.groupId, clone(group))
    const finishers = new Map(replica.snapshot.provisionalFinishers.map((row) => [row.riderId, row]))
    for (const row of delta.addedFinishers) finishers.set(row.riderId, clone(row))
    const riderIds = [...groups.values()].flatMap((group) => group.riders.map((rider) => rider.riderId))
    fail(new Set(riderIds).size === riderIds.length, 'delta duplicates rider membership across groups')
    const snapshot = Object.freeze({ ...replica.snapshot, stateVersion: delta.stateVersion, status: delta.status,
      raceSecond: delta.raceSecond, completedTicks: delta.completedTicks, progress: delta.progress,
      groups: Object.freeze([...groups.values()].sort((a, b) => b.distanceKm - a.distanceKm || a.groupId.localeCompare(b.groupId))),
      provisionalFinishers: Object.freeze([...finishers.values()].sort((a, b) => a.finishTimeSeconds - b.finishTimeSeconds ||
        a.riderId.localeCompare(b.riderId))), latestEvents: delta.latestEvents })
    return Object.freeze({ ...replica, snapshot, cursor: event.sequence })
  }

  if (event.kind === 'lifecycle') {
    const snapshot = event.payload as BL4LiveSnapshot
    fail(exactKeys(snapshot, ['activeCommands', 'authority', 'completedTicks', 'distanceKm', 'groups', 'latestEvents', 'progress',
      'provisionalFinishers', 'raceId', 'raceSecond', 'runId', 'stageId', 'stateVersion', 'status', 'version']) &&
      snapshot.version === '043BL4B_local_race_sync_v1' && snapshot.raceId === replica.snapshot.raceId &&
      snapshot.stageId === replica.snapshot.stageId && snapshot.runId === replica.snapshot.runId &&
      snapshot.stateVersion === event.stateVersion && snapshot.stateVersion >= replica.snapshot.stateVersion &&
      snapshot.authority?.official === false && snapshot.authority?.clientCalculatedResults === false && snapshot.authority?.hosted === false,
    'lifecycle snapshot identity or authority is invalid')
    return Object.freeze({ ...replica, snapshot: clone(snapshot), cursor: event.sequence })
  }

  if (event.kind === 'command_ack') {
    const ack = event.payload as BL4Ack
    fail(ack && typeof ack.commandId === 'string' && typeof ack.status === 'string', 'command acknowledgement is malformed')
    const commandAcks = Object.freeze({ ...replica.commandAcks, [ack.commandId]: clone(ack) })
    const activeCommands = Object.freeze(Object.values(commandAcks).filter((row) => row.status === 'queued' || row.status === 'accepted'))
    const snapshot = Object.freeze({ ...replica.snapshot, activeCommands })
    return Object.freeze({ ...replica, snapshot, cursor: event.sequence, commandAcks })
  }
  return Object.freeze({ ...replica, cursor: event.sequence })
}
