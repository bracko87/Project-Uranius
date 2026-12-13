import { build } from 'esbuild'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const root = process.cwd()
if (!await import('node:fs/promises').then(({ access }) => access(resolve(root, 'PROJECT_URANIUS_MASTER_PLAN.md')).then(() => true).catch(() => false))) {
  throw new Error('Run the local sandbox builder from the isolated Project-Uranius checkout')
}
const output = resolve(root, '.uranius-local')
const web = resolve(output, 'web')
await mkdir(web, { recursive: true })
await build({ entryPoints: [resolve(root, 'scripts/uraniusPlayableRuntime.ts')], outfile: resolve(output, 'runtime.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node24', logLevel: 'silent' })
await build({ entryPoints: [resolve(root, 'tests/fixtures/uraniusPlayableSandboxApp.tsx')], outfile: resolve(web, 'app.js'),
  bundle: true, platform: 'browser', format: 'iife', target: 'es2022', jsx: 'automatic', minify: true, logLevel: 'silent' })
const require = createRequire(import.meta.url)
const config = require(resolve(root, 'tailwind.config.js'))
const appSource = await readFile(resolve(root, 'tests/fixtures/uraniusPlayableSandboxApp.tsx'), 'utf8')
// The standalone demo needs only its own utility classes. Avoid scanning the
// copied application's full source tree and any parent directories.
config.content = [{ raw: appSource, extension: 'tsx' }]
const cssInput = await readFile(resolve(root, 'src/shadcn.css'), 'utf8')
const cssOutput = await postcss([tailwindcss(config), autoprefixer()]).process(cssInput, { from: resolve(root, 'src/shadcn.css') })
await writeFile(resolve(web, 'app.css'), cssOutput.css, 'utf8')
await writeFile(resolve(web, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Project Uranius — Private Playtest</title><link rel="stylesheet" href="/app.css"></head>
<body><div id="root"></div><script src="/app.js"></script></body></html>`, 'utf8')
console.log('PASS local UI and BK6 runtime bundle built. No production or hosted endpoint is used.')
