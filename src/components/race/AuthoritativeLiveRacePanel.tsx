import { useState, type ReactElement } from 'react'
import type { BL4Ack, BL4LiveSnapshot, BL4RaceCommand } from '../../race-engine/integration/offlineMultiplayerRaceHub'

export type AuthoritativeLiveRacePanelProps = Readonly<{
  snapshot: BL4LiveSnapshot
  connectionStatus: 'connected' | 'reconnecting' | 'disconnected'
  controlledTeamId: string | null
  acknowledgements?: readonly BL4Ack[]
  onRequestEffort?: (riderId: string) => void | Promise<void>
  onRequestCommand?: (riderId: string, kind: BL4RaceCommand['kind'], payload: Readonly<Record<string,string>>) => void | Promise<void>
}>

function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`
}

/**
 * Read-only view over a BL4 owner snapshot. This component never advances BK6
 * or calculates race results. Its callback only submits a request to the
 * authoritative hub, which revalidates manager, team, rider and tick scope.
 */
export default function AuthoritativeLiveRacePanel({
  snapshot,
  connectionStatus,
  controlledTeamId,
  acknowledgements = [],
  onRequestEffort,
  onRequestCommand,
}: AuthoritativeLiveRacePanelProps): ReactElement {
  const [busyRider, setBusyRider] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [commandKind, setCommandKind] = useState<BL4RaceCommand['kind']>('effort')
  const [targetRiderId, setTargetRiderId] = useState('')
  const canSubmit = connectionStatus === 'connected' && snapshot.status === 'running' && (!!onRequestCommand || !!onRequestEffort)
  const activeRiders = snapshot.groups.flatMap((group) => group.riders)
  const controllableRiders = activeRiders.filter((rider) => rider.teamId === controlledTeamId)

  const requestCommand = async (riderId: string) => {
    if (!canSubmit || busyRider !== null) return
    setBusyRider(riderId)
    setFeedback(null)
    try {
      if (onRequestCommand) {
        const groupIndex = snapshot.groups.findIndex(group => group.riders.some(rider => rider.riderId === riderId))
        const targetGroup = commandKind === 'chase' ? snapshot.groups.slice(0, groupIndex).at(-1) : undefined
        const otherRider = snapshot.groups.flatMap(group => group.riders).find(rider => rider.riderId === targetRiderId &&
          rider.riderId !== riderId && rider.teamId === controlledTeamId)
        let payload: Readonly<Record<string, string>> | null = {}
        if (commandKind === 'effort') payload = { level: 'increased' }
        else if (commandKind === 'chase') payload = targetGroup ? { targetGroupId: targetGroup.groupId } : null
        else if (commandKind === 'follow' || commandKind === 'support') payload = otherRider ? { targetRiderId: otherRider.riderId } : null
        if (payload === null) throw new Error('No eligible tactical target is active.')
        await onRequestCommand(riderId, commandKind, payload)
        setFeedback(`${commandKind} request submitted to authoritative validation.`)
      } else {
        if (commandKind !== 'effort' || !onRequestEffort) throw new Error('Only effort is enabled in this preview.')
        await onRequestEffort(riderId)
        setFeedback('Effort request submitted for authoritative validation.')
      }
    } catch {
      setFeedback('Tactical request was rejected or could not be delivered.')
    } finally {
      setBusyRider(null)
    }
  }

  return (
    <section
      aria-label="Authoritative live race"
      className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
      data-race-id={snapshot.raceId}
      data-state-version={snapshot.stateVersion}
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Offline review feed  -  {snapshot.stageId}
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">Live race</h2>
          <p className="mt-1 text-sm text-slate-600">
            {formatClock(snapshot.raceSecond)} elapsed  -  {snapshot.completedTicks} ticks  -  state v{snapshot.stateVersion}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
            {snapshot.status}
          </span>
          <span
            role="status"
            className={`rounded-full px-3 py-1 text-xs font-semibold ${connectionStatus === 'connected'
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-amber-50 text-amber-800'}`}
          >
            {connectionStatus === 'connected' ? 'Connected'
              : connectionStatus === 'reconnecting' ? 'Reconnecting' : 'Disconnected'}
          </span>
        </div>
      </header>

      <section aria-label="Race progress">
        <div
          role="progressbar"
          aria-label="Race distance progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(snapshot.progress * 100)}
          className="h-2 overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className="h-full rounded-full bg-emerald-600 transition-[width]"
            style={{ width: `${snapshot.progress * 100}%` }}
          />
        </div>
        <p className="mt-2 text-sm font-medium text-slate-700">
          {snapshot.groups[0]?.distanceKm.toFixed(2) ?? snapshot.distanceKm.toFixed(2)} / {snapshot.distanceKm.toFixed(2)} km
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Fatigue is unavailable in the verified BK6 snapshot and is not inferred.
        </p>
      </section>

      <section aria-label="Rider groups" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {snapshot.groups.map((group, index) => (
          <article key={group.groupId} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">{index === 0 ? 'Front group' : `Group ${index + 1}`}</h3>
                <p className="text-xs text-slate-500">{group.groupId}  -  {group.riders.length} riders</p>
              </div>
              <span className="text-sm font-semibold text-slate-800">{group.distanceKm.toFixed(3)} km</span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-slate-500">Speed</dt><dd className="font-semibold">{group.speedKmh.toFixed(1)} km/h</dd></div>
              <div><dt className="text-slate-500">Time gap</dt><dd className="font-semibold">
                {group.gapSeconds === null ? 'unavailable' : `+${formatClock(group.gapSeconds)}`}
              </dd></div>
              <div><dt className="text-slate-500">Distance gap</dt><dd className="font-semibold">
                {group.gapDistanceKm === null ? 'unavailable' : `${(group.gapDistanceKm * 1000).toFixed(0)} m`}
              </dd></div>
            </dl>
            <p className="mt-1 text-[11px] text-slate-500">Observed from recorded leader movement at this group's distance; unavailable until that path crossing is present.</p>
            <ul className="mt-3 divide-y divide-slate-200">
              {group.riders.map((rider) => {
                const canControl = rider.teamId === controlledTeamId && (!!onRequestEffort || !!onRequestCommand)
                return (
                  <li key={rider.riderId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                    <span className="font-medium text-slate-700">{rider.riderId}</span>
                    <span className="text-slate-600">
                      Energy {rider.energy === null ? 'unavailable' : rider.energy.toFixed(1)}  -  fatigue unavailable
                    </span>
                    {canControl && (
                      <button
                        type="button"
                        disabled={!canSubmit || busyRider !== null}
                        onClick={() => void requestCommand(rider.riderId)}
                        className="rounded-full border border-emerald-700 px-3 py-1 font-semibold text-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label={`Request ${onRequestCommand ? commandKind : 'increased effort'} for ${rider.riderId}`}
                      >
                        {busyRider === rider.riderId ? 'Sending...' : `Request ${onRequestCommand ? commandKind : 'effort'}`}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </article>
        ))}
        {snapshot.groups.length === 0 && (
          <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            No active groups remain.
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Race events">
          <h3 className="font-semibold text-slate-900">Latest race events</h3>
          {snapshot.latestEvents.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {snapshot.latestEvents.map((event, index) => (
                <li key={`${event.kind}:${event.raceSecond}:${index}`}>
                  {event.kind}  -  {formatClock(event.raceSecond)}
                  {event.kilometre === null ? '' : `  -  ${event.kilometre.toFixed(3)} km`}
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-500">No new events in the latest update.</p>}
        </section>
        <section aria-label="Provisional classification">
          <h3 className="font-semibold text-slate-900">Provisional finishers</h3>
          {snapshot.provisionalFinishers.length > 0 ? (
            <ol className="mt-2 space-y-1 text-sm text-slate-700">
              {snapshot.provisionalFinishers.map((row) => (
                <li key={row.riderId}>
                  {row.rank}. {row.riderId}  -  {formatClock(row.finishTimeSeconds)}  -  energy{' '}
                  {row.terminalEnergy === null ? 'unavailable' : row.terminalEnergy.toFixed(1)}
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-sm text-slate-500">No riders have finished yet.</p>}
        </section>
      </div>

      <section aria-label="Tactical command feedback">
        <h3 className="font-semibold text-slate-900">Tactical commands</h3>
        <p className="mt-1 text-xs text-slate-500">
          {onRequestCommand ? 'Requests are authorized for your selected team and revalidated by BK6 at the next tick boundary.'
            : 'This preview submits increased-effort requests only. BK6 revalidates ownership, command timing, rider energy and physical limits.'}
        </p>
        {onRequestCommand && <div className="mt-3 flex flex-wrap gap-2">
          <label className="text-sm">Command <select aria-label="Tactical command" value={commandKind}
            onChange={event => setCommandKind(event.target.value as BL4RaceCommand['kind'])} className="ml-2 rounded border p-1">
            <option value="effort">Effort</option><option value="attack">Attack</option><option value="chase">Chase</option>
            <option value="follow">Follow</option><option value="support">Support</option>
          </select></label>
          {(commandKind === 'follow' || commandKind === 'support') && <label className="text-sm">Target rider
            <select aria-label="Tactical target rider" value={targetRiderId} onChange={event => setTargetRiderId(event.target.value)} className="ml-2 rounded border p-1">
              <option value="">Select your active teammate</option>{snapshot.groups.flatMap(group => group.riders)
                .filter(rider => rider.teamId === controlledTeamId)
                .map(rider => <option key={rider.riderId} value={rider.riderId}>{rider.riderId}</option>)}
            </select>
          </label>}
        </div>}
        {controlledTeamId === null && (
          <p className="mt-2 text-sm text-slate-600">No team control is assigned to this viewer.</p>
        )}
        {controlledTeamId !== null && controllableRiders.length === 0 && (
          <p className="mt-2 text-sm text-slate-600">No riders from the controlled team are active.</p>
        )}
        {acknowledgements.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {acknowledgements.slice(-8).map((ack) => (
              <li key={`${ack.commandId}:${ack.sequence ?? 'pending'}`}>
                {ack.commandId}: {ack.status}{ack.reason ? ` (${ack.reason})` : ''}
              </li>
            ))}
          </ul>
        )}
        {feedback && <p role="status" className="mt-2 text-sm text-slate-700">{feedback}</p>}
        {connectionStatus !== 'connected' && (
          <p className="mt-2 text-sm font-medium text-amber-800">Commands are disabled until synchronization resumes.</p>
        )}
      </section>
      <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
        Offline review projection  -  provisional classification only  -  not an official result.
      </p>
    </section>
  )
}
