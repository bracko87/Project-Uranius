import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { BL4Ack, BL4LiveSnapshot, BL4RaceCommand } from '../../src/race-engine/integration/offlineMultiplayerRaceHub'
import AuthoritativeLiveRacePanel from '../../src/components/race/AuthoritativeLiveRacePanel'

type Identity = { managerId:string; username:string; displayName:string; teamId:string; teamName:string; credits:number; rankingPoints:number;
  squad:readonly {riderId:string;riderName:string;role:string}[] }
type AppState = { identity:Identity; race:{raceId:string;name:string;scenario:string;status:string;preparedTeams:number;requiredTeams:number;distanceKm:number;playbackIntervalMs:number|null};
  selectedRiders:readonly string[]; snapshot:BL4LiveSnapshot|null; cursor:number; acknowledgements:readonly BL4Ack[];
  finalResults:any|null }
async function getState():Promise<AppState>{const r=await fetch('/api/state',{cache:'no-store'});if(!r.ok)throw new Error('state unavailable');return r.json()}
function PlayableSandboxApp():ReactElement{
 const [state,setState]=useState<AppState|null>(null),[username,setUsername]=useState(''),[password,setPassword]=useState('')
 const [selection,setSelection]=useState<string[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState<string|null>(null),[connection,setConnection]=useState<'connected'|'reconnecting'|'disconnected'>('reconnecting')
 const [cursor,setCursor]=useState(0)
 const reload=async()=>{try{const next=await getState();setState(next);setSelection([...next.selectedRiders]);setCursor(next.cursor);setConnection('connected')}catch{setState(null);setConnection('disconnected')}}
 useEffect(()=>{void reload()},[])
 useEffect(()=>{if(!state)return;const timer=window.setInterval(async()=>{try{const r=await fetch(`/api/poll?afterSequence=${cursor}`,{cache:'no-store'});if(!r.ok)throw new Error();const v=await r.json();
  if(v.requiresSnapshot){const fresh=await getState();setState(fresh);setCursor(fresh.cursor)}else{setCursor(v.cursor);const fresh=await getState();setState(fresh)}setConnection('connected')
 }catch{setConnection('reconnecting')}},700);return()=>window.clearInterval(timer)},[!!state,cursor])
 const login=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setNotice(null);try{const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password})});const v=await r.json();if(!r.ok)throw new Error(v.error??'Login rejected');setPassword('');await reload();setNotice('Signed in to the local synthetic sandbox.')}catch(err){setNotice(err instanceof Error?err.message:'Login failed')}finally{setBusy(false)}}
 const logout=async()=>{await fetch('/api/logout',{method:'POST'});setState(null);setNotice('Signed out.')}
 const toggle=(id:string)=>setSelection(current=>current.includes(id)?current.filter(x=>x!==id):[...current,id])
 const prepare=async()=>{setBusy(true);try{const r=await fetch('/api/prepare',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({riderIds:selection})});const v=await r.json();if(!r.ok)throw new Error(v.error);setNotice(v.message);await reload()}catch(e){setNotice(e instanceof Error?e.message:'Preparation failed')}finally{setBusy(false)}}
 const start=async()=>{setBusy(true);try{const r=await fetch('/api/start',{method:'POST'}),v=await r.json();if(!r.ok)throw new Error(v.error);setNotice('Race started. BK6 is now the sole authority for movement.');await reload()}catch(e){setNotice(e instanceof Error?e.message:'Start failed')}finally{setBusy(false)}}
 const advance=async()=>{if(!state?.snapshot)return;setBusy(true);try{const r=await fetch('/api/tick',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({expectedStateVersion:state.snapshot.stateVersion})}),v=await r.json();if(!r.ok)throw new Error(v.error);setNotice(v.completed?'Race completed, independently audited and finalized.':'Authoritative simulation tick committed.');await reload()}catch(e){setNotice(e instanceof Error?e.message:'Tick failed')}finally{setBusy(false)}}
 const command=async(riderId:string,kind:BL4RaceCommand['kind'],payload:Readonly<Record<string,string>>)=>{const r=await fetch('/api/command',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({commandId:crypto.randomUUID(),riderId,kind,payload})}),v=await r.json();if(!r.ok||!v.accepted)throw new Error(v.reason??v.error??'Command rejected');await reload()}
 if(!state)return <main className="mx-auto mt-12 max-w-md rounded-3xl border bg-white p-8 shadow"><h1 className="text-2xl font-bold">Project Uranius local race sandbox</h1><p className="mt-2 text-sm text-slate-600">Loopback-only test accounts. No hosted services or production connection.</p>
  <form className="mt-6 space-y-3" onSubmit={login}><label className="block text-sm">Test manager<input autoComplete="username" className="mt-1 w-full rounded border p-2" value={username} onChange={e=>setUsername(e.target.value)} required /></label>
  <label className="block text-sm">Password<input type="password" autoComplete="current-password" className="mt-1 w-full rounded border p-2" value={password} onChange={e=>setPassword(e.target.value)} required /></label>
  <button disabled={busy} className="w-full rounded bg-sky-800 p-2 font-semibold text-white">{busy?'Signing in…':'Log in'}</button></form>{notice&&<p role="status" className="mt-4 text-sm">{notice}</p>}</main>
 const snapshot=state.snapshot
 return <main className="mx-auto max-w-7xl space-y-4 p-4 md:p-8">
  <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sky-950"><div><strong>Private local sandbox</strong><p className="text-sm">{state.identity.displayName} · {state.identity.teamName} · SQLite persistent local save</p></div><button onClick={()=>void logout()} className="rounded border px-3 py-1">Log out</button></header>
  <section className="grid gap-3 md:grid-cols-3"><div className="rounded-xl bg-white p-4 shadow"><b>Calendar</b><p>{state.race.name}</p><small>{state.race.distanceKm} km · {state.race.status}</small></div><div className="rounded-xl bg-white p-4 shadow"><b>Opening team balance</b><p>{state.identity.credits.toLocaleString()} sandbox credits</p></div><div className="rounded-xl bg-white p-4 shadow"><b>Ranking points</b><p>{state.identity.rankingPoints}</p></div></section>
  {!snapshot&&state.race.status!=='completed'&&<section className="rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Race preparation</h2><p className="mt-1 text-sm">Select 2–10 riders from your team. Both managers must lock entries before the race starts.</p>
   <div className="mt-4 grid gap-2 sm:grid-cols-2">{state.identity.squad.map(r=><label key={r.riderId} className="flex items-center gap-2 rounded border p-3"><input type="checkbox" checked={selection.includes(r.riderId)} onChange={()=>toggle(r.riderId)}/><span>{r.riderName} <small className="text-slate-500">({r.role})</small></span></label>)}</div>
   <p className="mt-3 text-sm">Prepared teams: {state.race.preparedTeams}/{state.race.requiredTeams}</p><div className="mt-3 flex gap-2"><button disabled={busy||selection.length<2||selection.length>10} onClick={()=>void prepare()} className="rounded bg-slate-800 px-4 py-2 text-white">Lock rider selection</button>
   <button disabled={busy||state.race.status!=='prepared'} onClick={()=>void start()} className="rounded bg-emerald-700 px-4 py-2 text-white">Start race</button></div></section>}
  {snapshot&&<><nav className="flex gap-2"><button disabled={busy||snapshot.status!=='running'} onClick={()=>void advance()} className="rounded bg-emerald-700 px-4 py-2 text-white">Advance one authoritative tick</button><span className="self-center text-sm">Sync: {connection}</span></nav>
    <p className="text-sm text-slate-600">{state.race.playbackIntervalMs===null?'Manual tick mode':`Server-owned automatic progression: one physics tick every ${state.race.playbackIntervalMs} ms`}. Fatigue and time-gap seconds are unavailable in this single-day preview.</p>
    <AuthoritativeLiveRacePanel snapshot={snapshot} connectionStatus={connection} controlledTeamId={state.identity.teamId} acknowledgements={state.acknowledgements} onRequestCommand={command}/></>}
  {state.finalResults&&<section className="rounded-2xl border bg-white p-5"><h2 className="text-xl font-bold">Verified sandbox results</h2><p>Race classification is receipt-bound. Credits use a synthetic playtest policy only; they are not original or production prize values.</p><p>Receipt {state.finalResults.receiptSha256}</p><p>Finalized once under {state.finalResults.policyVersion}</p>
    <h3 className="mt-4 font-semibold">General classification</h3><ol>{state.finalResults.result.general.map((r:any)=><li key={r.riderId}>{r.rank}. {r.displayName} — {r.totalTimeSeconds} sec, {r.points} pts</li>)}</ol>
    <h3 className="mt-4 font-semibold">Sandbox awards</h3><ul>{state.finalResults.ledger.map((r:any,i:number)=><li key={i}>{r.account_id} +{r.net_credits} sandbox credits ({r.source_key})</li>)}</ul></section>}
  {notice&&<p role="status" className="rounded-xl bg-slate-100 p-3 text-sm">{notice}</p>}
 </main>
}
const root=document.getElementById('root');if(!root)throw new Error('Playable app root missing');createRoot(root).render(<PlayableSandboxApp/>)
