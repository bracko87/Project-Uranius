import { readFile } from 'node:fs/promises'
import { resolve, relative, sep } from 'node:path'

const [baseFile, reviewFile, baseRoot, reviewRoot] = process.argv.slice(2)
if (!baseFile || !reviewFile || !baseRoot || !reviewRoot) {
  throw new Error('Usage: node scripts/compare-uranius-diagnostics.mjs <base-log> <review-log> <base-root> <review-root>')
}

async function text(path) {
  const bytes = await readFile(path)
  return bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.subarray(2).toString('utf16le') : bytes.toString('utf8')
}

function normalizedDiagnostics(source, root) {
  const result = []
  let current = null
  for (const rawLine of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    const match = /^(.*)\((\d+),(\d+)\): error TS(\d+):\s*(.*)$/.exec(line)
    if (match) {
      if (current) result.push(current)
      const absolute = resolve(root, match[1])
      const file = relative(root, absolute).split(sep).join('/')
      current = { file, code: match[4], message: match[5].trim() }
    } else if (current && line.trim()) {
      current.message += ` ${line.trim()}`
    }
  }
  if (current) result.push(current)
  const rootText = root.replaceAll('\\', '/')
  return result.map(item => `${item.file}\0TS${item.code}\0${item.message
    .replaceAll(rootText, '<ROOT>').replace(/\s+/g, ' ')}`)
}

function counts(items) {
  const map = new Map()
  for (const item of items) map.set(item, (map.get(item) ?? 0) + 1)
  return map
}

const base = normalizedDiagnostics(await text(baseFile), resolve(baseRoot))
const review = normalizedDiagnostics(await text(reviewFile), resolve(reviewRoot))
const left = counts(base), right = counts(review)
const added = [], removed = []
for (const [key, count] of right) for (let i = left.get(key) ?? 0; i < count; i++) added.push(key)
for (const [key, count] of left) for (let i = right.get(key) ?? 0; i < count; i++) removed.push(key)
const touched = review.filter(item => /^(src\/components\/race\/AuthoritativeLiveRacePanel\.tsx|src\/race-engine\/integration\/(authoritativeOfflineRaceSession|offlineMultiplayerRaceHub)\.ts|scripts\/uraniusPlayableRuntime\.ts)\0/.test(item))
console.log(JSON.stringify({ baseDiagnosticCount: base.length, reviewDiagnosticCount: review.length,
  addedCount: added.length, removedCount: removed.length,
  added: added.map(item => item.replaceAll('\0', ' — ')), removed: removed.map(item => item.replaceAll('\0', ' — ')),
  changedFileDiagnostics: touched.map(item => item.replaceAll('\0', ' — ')) }, null, 2))
if (added.length) process.exitCode = 1
