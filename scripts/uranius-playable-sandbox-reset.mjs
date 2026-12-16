import { createConnection } from 'node:net'
import { copyFile, lstat, mkdir, unlink } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const localRoot=resolve(root,'.uranius-local')
const defaultDatabase=join(localRoot,'sandbox.sqlite')

function safeDatabasePath(value) {
  const path=resolve(value),prefix=`${localRoot}${sep}`
  if(!path.startsWith(prefix)||!path.endsWith(`${sep}sandbox.sqlite`))
    throw new Error('Reset is restricted to sandbox.sqlite beneath this project .uranius-local directory')
  return path
}

async function exists(path) {
  try { return await lstat(path) } catch(error) { if(error?.code==='ENOENT') return null; throw error }
}

async function isListening(port) {
  if(!Number.isInteger(port)||port<1||port>65535) throw new Error('Reset requires a valid active-server port to check')
  return await new Promise((resolvePromise,reject)=>{
    const socket=createConnection({host:'127.0.0.1',port})
    const timer=setTimeout(()=>{socket.destroy();reject(new Error('Could not safely determine whether the sandbox server is running'))},750)
    socket.once('connect',()=>{clearTimeout(timer);socket.destroy();resolvePromise(true)})
    socket.once('error',error=>{clearTimeout(timer);if(error.code==='ECONNREFUSED'||error.code==='EHOSTUNREACH')resolvePromise(false);else reject(error)})
  })
}

function verifyProjectIdentity(path) {
  const db=new DatabaseSync(path,{readOnly:true})
  try {
    const row=db.prepare('SELECT project_id,schema_version FROM project_identity WHERE singleton=1').get()
    if(row?.project_id!=='uranius-local-sandbox'||!['uranius_local_playable_v1','uranius_local_playable_v2','uranius_local_playable_v3','uranius_local_playable_v4','uranius_local_playable_v5','uranius_local_playable_v6'].includes(row?.schema_version))
      throw new Error('Database identity does not match the local Uranius sandbox; reset refused')
    if(db.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok') throw new Error('SQLite integrity check failed; reset refused')
  } finally { db.close() }
}

export async function archiveAndResetPlayableDatabase({ databasePath=defaultDatabase, port=Number(process.env.URANIUS_PLAYABLE_PORT??'4179'), confirm=async()=>false,
  now=()=>new Date(), isServerListening=isListening }={}) {
  const path=safeDatabasePath(databasePath)
  const rootStat=await exists(localRoot)
  if(rootStat?.isSymbolicLink()) throw new Error('Project .uranius-local may not be a symbolic link; reset refused')
  if(await isServerListening(port)) throw new Error(`Sandbox server is still listening on 127.0.0.1:${port}; stop it before reset`)
  const file=await exists(path)
  if(file?.isSymbolicLink()||file&&!file.isFile()) throw new Error('Sandbox database path is not a regular file; reset refused')
  if(file) verifyProjectIdentity(path)
  const answer=await confirm({ databasePath:path, hasDatabase:!!file })
  if(answer!==true) return Object.freeze({ reset:false,backupPath:null })
  if(await isServerListening(port)) throw new Error(`Sandbox server started during reset; no database files were removed`)
  if(!file) return Object.freeze({ reset:true,backupPath:null })

  const writable=new DatabaseSync(path)
  try {
    writable.exec('PRAGMA busy_timeout=1000')
    const checkpoint=writable.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()
    if(checkpoint?.busy!==0) throw new Error('SQLite WAL is busy; stop all sandbox processes and retry reset')
  } finally { writable.close() }

  const backupDirectory=join(dirname(path),'backups')
  await mkdir(backupDirectory,{recursive:true})
  const stamp=now().toISOString().replaceAll(':','-').replaceAll('.','-')
  const backupPath=join(backupDirectory,`sandbox-${stamp}-${randomUUID()}.sqlite`)
  await copyFile(path,backupPath)
  verifyProjectIdentity(backupPath)
  if(await isServerListening(port)) throw new Error(`Sandbox server started during reset; original and verified backup were preserved at ${backupPath}`)
  await unlink(path)
  for(const suffix of ['-wal','-shm']) {
    const sidecar=`${path}${suffix}`
    if(await exists(sidecar)) await unlink(sidecar)
  }
  return Object.freeze({ reset:true,backupPath })
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const cli=createInterface({input:stdin,output:stdout})
  try {
    const result=await archiveAndResetPlayableDatabase({confirm:async({hasDatabase})=>{
      stdout.write(hasDatabase
        ?'This will archive then clear the local two-manager race, checkpoints, commands and results. Type RESET LOCAL PLAYTEST DATA to continue: '
        :'No local sandbox database exists. Type RESET LOCAL PLAYTEST DATA to confirm: ')
      return (await cli.question('')).trim()==='RESET LOCAL PLAYTEST DATA'
    }})
    if(!result.reset) stdout.write('Cancelled. No sandbox data changed.\n')
    else if(result.backupPath) stdout.write(`Local sandbox reset. Recoverable backup: ${result.backupPath}\n`)
    else stdout.write('No database was present; next start will initialize a fresh local sandbox.\n')
  } catch(error) {
    console.error(error instanceof Error?error.message:'Sandbox reset failed')
    process.exitCode=1
  } finally { cli.close() }
}
