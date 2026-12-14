import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createPlayableSandboxStore } from '../scripts/uranius-playable-sandbox-store.mjs'
import { archiveAndResetPlayableDatabase } from '../scripts/uranius-playable-sandbox-reset.mjs'

const root=process.cwd(),testDirectory=join(root,'.uranius-local','sandbox-reset-tests',randomUUID()),databasePath=join(testDirectory,'sandbox.sqlite')
const team='00000000-0000-4000-8000-000000009101',manager='00000000-0000-4000-8000-000000009001'

test('reset refuses a listening sandbox and a mismatched project identity',async()=>{
  const listener=createServer()
  await new Promise(resolveListen=>listener.listen(0,'127.0.0.1',resolveListen))
  const port=listener.address().port
  let promptCalled=false
  await assert.rejects(archiveAndResetPlayableDatabase({databasePath,port,confirm:async()=>{promptCalled=true;return true}}),/server is still listening/)
  assert.equal(promptCalled,false)
  await new Promise((resolveClose,reject)=>listener.close(error=>error?reject(error):resolveClose()))

  mkdirSync(dirname(databasePath),{recursive:true})
  const invalid=new DatabaseSync(databasePath)
  invalid.exec('CREATE TABLE project_identity(singleton INTEGER PRIMARY KEY,project_id TEXT,schema_version TEXT); INSERT INTO project_identity VALUES(1,\'wrong-project\',\'wrong-schema\')')
  invalid.close()
  let wrongProjectPrompt=false
  await assert.rejects(archiveAndResetPlayableDatabase({databasePath,port:0,isServerListening:async()=>false,
    confirm:async()=>{wrongProjectPrompt=true;return true}}),/identity does not match/)
  assert.equal(wrongProjectPrompt,false)
  rmSync(testDirectory,{recursive:true,force:true})
})

test('reset archives and validates the local SQLite store before clearing its live path; cancel preserves it',async t=>{
  const store=createPlayableSandboxStore(databasePath)
  store.createManager({managerId:manager,username:'manager-a',password:'test-password-only-local',teamId:team,displayName:'Synthetic test manager'})
  store.close()
  const baseArgs={databasePath,port:0,isServerListening:async()=>false}
  const cancelled=await archiveAndResetPlayableDatabase({...baseArgs,confirm:async()=>false})
  assert.deepEqual(cancelled,{reset:false,backupPath:null})
  assert.equal(existsSync(databasePath),true)
  const reset=await archiveAndResetPlayableDatabase({...baseArgs,now:()=>new Date('2026-12-13T10:00:00.000Z'),confirm:async()=>true})
  assert.equal(reset.reset,true)
  assert.equal(existsSync(databasePath),false)
  assert.ok(reset.backupPath.startsWith(resolve(testDirectory,'backups')))
  const backup=new DatabaseSync(reset.backupPath,{readOnly:true})
  assert.equal(backup.prepare('SELECT project_id FROM project_identity WHERE singleton=1').get().project_id,'uranius-local-sandbox')
  assert.equal(backup.prepare('SELECT username FROM managers WHERE manager_id=?').get(manager).username,'manager-a')
  assert.equal(backup.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  backup.close()
  t.after(()=>rmSync(testDirectory,{recursive:true,force:true}))
})
