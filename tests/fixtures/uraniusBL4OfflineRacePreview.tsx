import { useEffect, useRef, useState, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { BL4Ack, BL4LiveSnapshot } from '../../src/race-engine/integration/offlineMultiplayerRaceHub'
import { applyBL4Event, createBL4Replica, type BL4Replica } from '../../src/race-engine/integration/bl4Replica'
import AuthoritativeLiveRacePanel from '../../src/components/race/AuthoritativeLiveRacePanel'

type InitialResponse = Readonly<{ snapshot: BL4LiveSnapshot; cursor: number; controlledTeamId: string; acknowledgements: readonly BL4Ack[] }>
type PollResponse = Readonly<{ snapshot: BL4LiveSnapshot|null; events: readonly Parameters<typeof applyBL4Event>[1][];
  requiresSnapshot: boolean; cursor: number; acknowledgements: readonly BL4Ack[] }>

function OfflineRacePreview(): ReactElement {
  const [managerIndex, setManagerIndex] = useState(0)
  const [replica, setReplica] = useState<BL4Replica|null>(null)
  const replicaRef = useRef<BL4Replica|null>(null)
  const [acknowledgements, setAcknowledgements] = useState<readonly BL4Ack[]>([])
  const [controlledTeamId, setControlledTeamId] = useState<string|null>(null)
  const [connectionStatus, setConnectionStatus] = useState<'connected'|'reconnecting'|'disconnected'>('reconnecting')
  const [feedback, setFeedback] = useState<string|null>(null)
  const commandSequence = useRef(1)
  const pollInFlight = useRef(false)

  useEffect(() => {
    let active = true
    replicaRef.current = null
    setReplica(null)
    setControlledTeamId(null)
    setAcknowledgements([])
    setConnectionStatus('reconnecting')
    const connect = async () => {
      try {
        const response = await fetch(`/api/initial?manager=${managerIndex}`, { cache: 'no-store' })
        if (!response.ok) throw new Error('initial_snapshot_failed')
        const result = await response.json() as InitialResponse
        if (!active) return
        const next = createBL4Replica(result.snapshot, result.cursor)
        replicaRef.current = next
        setReplica(next)
        setControlledTeamId(result.controlledTeamId)
        setAcknowledgements(result.acknowledgements)
        setConnectionStatus('connected')
      } catch {
        if (active) setConnectionStatus('disconnected')
      }
    }
    void connect()
    const timer = window.setInterval(async () => {
      if (pollInFlight.current) return
      pollInFlight.current = true
      try {
        const current = replicaRef.current
        if (!current) {
          const response = await fetch(`/api/initial?manager=${managerIndex}`, { cache: 'no-store' })
          if (!response.ok) throw new Error('reconnect_failed')
          const result = await response.json() as InitialResponse
          if (!active) return
          const next = createBL4Replica(result.snapshot, result.cursor)
          replicaRef.current = next
          setReplica(next)
          setControlledTeamId(result.controlledTeamId)
          setAcknowledgements(result.acknowledgements)
          setConnectionStatus('connected')
          return
        }
        const response = await fetch(`/api/poll?manager=${managerIndex}&afterSequence=${current.cursor}`, { cache: 'no-store' })
        if (!response.ok) throw new Error('poll_failed')
        const result = await response.json() as PollResponse
        if (!active) return
        let next = current
        if (result.requiresSnapshot) next = createBL4Replica(result.snapshot!, result.cursor)
        else for (const event of result.events) next = applyBL4Event(next, event)
        replicaRef.current = next
        setReplica(next)
        setAcknowledgements(result.acknowledgements)
        setConnectionStatus('connected')
      } catch {
        if (active) setConnectionStatus('reconnecting')
      } finally { pollInFlight.current = false }
    }, 500)
    return () => { active = false; window.clearInterval(timer) }
  }, [managerIndex])

  const submitEffort = async (riderId: string) => {
    const response = await fetch('/api/command', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ manager: managerIndex, commandId: `browser-effort-${commandSequence.current++}`,
        riderId, kind: 'effort', payload: { level: 'increased' } }) })
    const result = await response.json() as { accepted: boolean; reason?: string }
    if (!response.ok || !result.accepted) throw new Error(result.reason ?? 'command_rejected')
  }
  const advance = async () => {
    setFeedback('Advancing the single local BK6 owner by one finalized tick...')
    try {
      const response = await fetch('/api/tick', { method: 'POST' })
      if (!response.ok) throw new Error('tick_failed')
      setFeedback('Authoritative tick completed. Waiting for the ordered state event.')
    } catch { setFeedback('The local owner could not advance the race.') }
  }

  const managerName = managerIndex === 0 ? 'Manager A  -  Team 1' : 'Manager B  -  Team 2'
  const snapshot = replica?.snapshot ?? null
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 md:p-8">
      <header className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
        <strong>Local synthetic race preview.</strong> The BK6 owner session and multiplayer hub run in one local Node process;
        this browser is a synchronized client. No database or external network is used. Reloading resets this in-memory run.
      </header>
      <nav aria-label="Synthetic manager view" className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setManagerIndex(0)} aria-pressed={managerIndex === 0}
          className="rounded-full border border-slate-400 px-4 py-2 text-sm font-semibold">Manager A  -  Team 1</button>
        <button type="button" onClick={() => setManagerIndex(1)} aria-pressed={managerIndex === 1}
          className="rounded-full border border-slate-400 px-4 py-2 text-sm font-semibold">Manager B  -  Team 2</button>
        <button type="button" onClick={() => void advance()} disabled={!snapshot || snapshot.status !== 'running'}
          className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Advance one authoritative tick
        </button>
        <span className="text-sm text-slate-600">Viewing: {managerName}</span>
      </nav>
      {snapshot ? <AuthoritativeLiveRacePanel snapshot={snapshot} connectionStatus={connectionStatus}
        controlledTeamId={controlledTeamId}
        acknowledgements={acknowledgements} onRequestEffort={submitEffort} />
        : <p role="status" className="rounded-xl bg-slate-100 p-4 text-sm">Connecting to the local authoritative race session...</p>}
      {feedback && <p role="status" className="text-sm text-slate-700">{feedback}</p>}
    </main>
  )
}

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('BL4 preview root element is missing')
createRoot(rootElement).render(<OfflineRacePreview />)
