// "More options": what the helper reads becomes Hopper's menu (src/shared/shellmenu.ts), and an extension
// that hangs or crashes costs only its own process (src/main/shellmenu.ts, with real child processes).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hopperVerb, menuText, shellLabel, tidySeparators, windowsTwin } from '../../src/shared/shellmenu.ts'
import { ShellMenus } from '../../src/main/shellmenu.ts'
import { HopperShell } from '../../src/shared/hshell.ts'

const fake = join(dirname(fileURLToPath(import.meta.url)), 'fake-menu-helper.mjs')

test('menuText: access letter, shortcut and real ampersands', () => {
  assert.deepEqual(menuText('E&xtract'), { label: 'Extract', accel: 'x' })
  assert.deepEqual(menuText('&Copy\tCtrl+C'), { label: 'Copy', accel: 'c', keys: 'Ctrl+C' })
  assert.deepEqual(menuText('Add &to "R&&D.rar"'), { label: 'Add to "R&D.rar"', accel: 't' })
  assert.deepEqual(menuText('Open(&O)'), { label: 'Open', accel: 'o' })
  assert.deepEqual(menuText('Properties'), { label: 'Properties' })
})

test('shellLabel: an entry without text still gets a name', () => {
  assert.equal(shellLabel({ text: '&Edit', help: 'x' }).label, 'Edit')
  assert.equal(shellLabel({ text: '', help: ' Hot Folder 1 ' }).label, 'Hot Folder 1')
  assert.equal(shellLabel({ text: '  ', help: '', verb: 'scan' }).label, 'scan')
  assert.equal(shellLabel({ text: '' }).label, 'Entry without a name')
})

test('hopperVerb: commands that would open Explorer, or that Hopper does itself', () => {
  const file = { dirs: false, background: false, inPane: true }
  const folder = { dirs: true, background: false, inPane: true }
  const drive = { dirs: true, background: false, inPane: false }
  const back = { dirs: false, background: true, inPane: false }
  assert.equal(hopperVerb('open', folder), 'open')
  assert.equal(hopperVerb('Open', file), 'open')
  assert.equal(hopperVerb('open', drive), 'open')
  assert.equal(hopperVerb('opennewwindow', folder), 'newTab')
  assert.equal(hopperVerb('opennewprocess', file), 'newTab', 'files and folders selected together')
  assert.equal(hopperVerb('opencontaining', file), 'target')
  assert.equal(hopperVerb('delete', file), 'delete')
  assert.equal(hopperVerb('link', drive), 'shortcut')
  assert.equal(hopperVerb('paste', back), 'paste')
  // a sidebar drive is not the pane's selection: these would act on the wrong items
  for (const v of ['cut', 'copy', 'delete']) assert.equal(hopperVerb(v, drive), null, v)
  // everything else stays with Windows and the program that added it
  for (const v of ['properties', 'WinRAR.AddArchive', 'openas', 'format', '', undefined]) assert.equal(hopperVerb(v, file), null, String(v))
})

test('windowsTwin: only names Hopper also uses are marked', () => {
  assert.ok(windowsTwin('properties') && windowsTwin('PinToHome'))
  assert.ok(!windowsTwin('PinToStartScreen') && !windowsTwin(undefined))
})

test('tidySeparators: none at the ends, never two together, and nothing else is lost', () => {
  const s = { separator: true }
  const a = { label: 'a' }
  const b = { label: 'b' }
  assert.deepEqual(tidySeparators([s, a, s, s, b, s, s]), [a, s, b])
  assert.deepEqual(tidySeparators([s, s]), [])
})

function menus(t, timeoutMs, stuckMs = 5000) {
  const dir = mkdtempSync(join(tmpdir(), 'hopper-menu-'))
  const log = join(dir, 'log.txt')
  const made = []
  const m = new ShellMenus(() => (made.push(new HopperShell(process.execPath, 0, [fake, log])), made.at(-1)), timeoutMs, stuckMs)
  t.after(() => {
    made.forEach((h) => h.kill())
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  return { m, made, lines: () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []) }
}

test('open, submenu, re-read, run; the helper that ran a command is let go, not killed', async (t) => {
  const { m, made, lines } = menus(t, 10000)
  const a = await m.open(['x'], '', false)
  assert.equal(a.items.length, 2)
  assert.equal((await m.sub(a.token, 0, false))[0].text, 'first')
  assert.equal((await m.sub(a.token, 0, true))[0].text, 'later')
  assert.deepEqual(await m.invoke(a.token, 1, ''), { verb: 'ran 1' })
  await assert.rejects(m.invoke(a.token, 1, ''), /has closed/)
  const b = await m.open(['x'], '', false)
  assert.notEqual(b.token, a.token)
  assert.equal(made.length, 2)
  assert.deepEqual(await m.invoke(b.token, 0, 'App.lnk'), { verb: 'ran 0 App.lnk' })
  for (let i = 0; i < 50 && !lines().some((l) => l.endsWith(' end')); i++) await new Promise((r) => setTimeout(r, 50))
  assert.ok(lines().some((l) => l.endsWith(' end')), 'its input was closed, so it can finish by itself')
})

test('an older menu cannot run anything in a newer one', async (t) => {
  const { m, made } = menus(t, 10000)
  const a = await m.open(['x'], '', false)
  const b = await m.open(['y'], '', false)
  assert.equal(made.length, 1, 'the warm helper is used again')
  await assert.rejects(m.invoke(a.token, 1, ''), /has closed/)
  await assert.rejects(m.sub(a.token, 0, false), /has closed/)
  assert.equal((await m.sub(b.token, 0, false))[0].text, 'first')
})

test('a crashing extension: a clear error, and the next menu works', async (t) => {
  const { m } = menus(t, 10000)
  await assert.rejects(m.open(['crash'], '', false), /stopped working/)
  const a = await m.open(['x'], '', false)
  await assert.rejects(m.invoke(a.token, 9, ''), /stopped working/)
  assert.equal((await m.open(['x'], '', false)).items.length, 2)
})

test('a hanging extension: given up on after the time limit, its process ended', async (t) => {
  const { m, made } = menus(t, 3000)
  await assert.rejects(m.open(['hang'], '', false), /not responding/)
  assert.equal((await m.open(['x'], '', false)).items.length, 2)
  assert.equal(made.length, 2)
})

test('a menu asked for while an earlier one hangs does not wait behind it', async (t) => {
  const { m, made } = menus(t, 20000, 100)
  const stuck = assert.rejects(m.open(['hang'], '', false), /stopped working/)
  await new Promise((r) => setTimeout(r, 300))
  const t0 = Date.now()
  assert.equal((await m.open(['x'], '', false)).items.length, 2)
  assert.ok(Date.now() - t0 < 8000)
  assert.equal(made.length, 2)
  await stuck
})
