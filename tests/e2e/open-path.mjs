// The registered verb while Hopper is running: Windows starts `Hopper.exe --open "<path>"`, and that
// second process hands the path to the running one. Chromium re-orders the argv on the way.
// Usage: npm run build && node tests/e2e/open-path.mjs
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { launch, WORK } from './harness.mjs'

const root = join(import.meta.dirname, '..', '..')
const electron = createRequire(join(root, 'package.json'))('electron')
const appRoot = process.env.HOPPER_APP_ROOT || root
const userData = join(WORK, 'userdata-open')
const spaced = join(WORK, 'open me & more')
mkdirSync(spaced, { recursive: true })

const { app, win } = await launch({ userData })
let failed = 0
for (const path of [spaced, 'C:\\', 'C:\\Windows']) {
  // the command line exactly as Windows writes it: always quoted, so a drive root ends in \"
  spawn(electron, [`"${appRoot}"`, '--no-sandbox', '--open', `"${path}"`], {
    env: { ...process.env, HOPPER_USER_DATA: userData },
    windowsVerbatimArguments: true,
    stdio: 'ignore'
  })
  const ok = await win.waitForFunction((p) => window.__hopper.panes.some((x) => x.path === p), path, { timeout: 15000 }).then(() => true, () => false)
  if (!ok) failed++
  console.log(`  ${ok ? 'ok ' : 'FAIL'} --open "${path}"`)
}
await app.close()
process.exit(failed ? 1 : 0)
