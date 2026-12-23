// "More options" in the real app: the Windows commands in Hopper's own menu, for every kind of item, by mouse
// and keyboard, in both themes, and with the process that hosts other programs' menu code frozen or killed.
// Usage: npm run build && node tests/e2e/moreoptions.mjs
// HOPPER_NET_DIR: a folder on a network share with at least one file, to check network items too (only read).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, makeDemo, WORK } from './harness.mjs'

const shots = join(WORK, 'shots')
mkdirSync(shots, { recursive: true })
const demo = await makeDemo()
const dir = join(demo, 'Transmittals')
writeFileSync(join(dir, 'a.txt'), 'a')
writeFileSync(join(dir, 'b.txt'), 'b')
mkdirSync(join(dir, 'sub'))
const { app, win } = await launch()
const errors = []
win.on('pageerror', (e) => errors.push(String(e.stack ?? e)))
let failed = 0
const step = async (name, fn) => {
  const t = Date.now()
  try {
    const note = await fn()
    console.log(`  ok   ${name} (${Date.now() - t} ms)${note ? `\n         ${note}` : ''}`)
  } catch (e) {
    failed++
    console.log(`  FAIL ${name}: ${String(e?.message ?? e).split('\n').slice(0, 4).join(' ')}`)
    await win.screenshot({ path: join(shots, `more-fail-${name.replace(/\W+/g, '-').slice(0, 50)}.png`) }).catch(() => {})
  }
  await win.keyboard.press('Escape')
  await win.evaluate(() => (window.__hopper.menu = null))
}
const ok = (v, msg) => { if (!v) throw new Error(msg) }
const ev = (fn, arg) => win.evaluate(fn, arg)
const until = (fn, arg, ms = 20000) => win.waitForFunction(fn, arg, { timeout: ms })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** labels of each open menu level */
const levels = () => ev(() => [...document.querySelectorAll('.menu')].map((m) => [...m.querySelectorAll('.mi')].map((b) => b.querySelector('.lbl').textContent)))
const ready = (n) => until((n) => { const m = document.querySelectorAll('.menu'); return m.length > n && !m[n].querySelector('.spin') }, n, 25000)
const item = (n, text) => win.locator('.menu').nth(n).locator('.mi', { hasText: text }).first()
const icons = (n) => win.locator('.menu').nth(n).locator('.ic img').count()
const pane = () => win.locator('.pane').first()
const go = async (p, name) => {
  await ev((p) => window.__hopper.panes[0].navigate(p), p)
  await until((n) => window.__hopper.panes[0].rows.some((r) => r.name === n), name)
}
const row = (name) => pane().locator('.row', { hasText: name }).first()
async function more(name) {
  if (name) await row(name).click({ button: 'right' })
  else await pane().locator('.list').click({ button: 'right', position: { x: 200, y: 500 } })
  await item(0, 'More options').hover()
  await ready(1)
  return (await levels())[1]
}
const has = (list, ...names) => names.forEach((n) => ok(list.some((l) => n.test(l)), `no ${n} in: ${list.join(' | ')}`))
const ps = (script) => execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()
const mainPid = await app.evaluate(() => process.pid)
const helpers = () => ps(`Get-CimInstance Win32_Process -Filter "Name='HopperShell.exe' and ParentProcessId=${mainPid}" | Where-Object { $_.CommandLine -like '*--menu*' } | ForEach-Object { $_.ProcessId }`).split(/\s+/).filter(Boolean)

await go(dir, 'a.txt')

await step('a file: the full Windows menu, with icons', async () => {
  const l = await more('a.txt')
  has(l, /^Open$/, /^Send to$/, /^Properties \(Windows\)$/, /^Delete$/)
  ok(!l.some((x) => x.includes('&&') || /^&/.test(x)), 'raw & in a label')
  await win.screenshot({ path: join(shots, 'more-file-light.png') })
  return `${l.length} entries, ${await icons(1)} pictures: ${l.join(' | ')}`
})

await step('several files', async () => {
  await row('a.txt').click()
  await row('b.txt').click({ modifiers: ['Control'] })
  const l = await more('b.txt')
  has(l, /^Send to$/, /^Properties \(Windows\)$/)
  return `${l.length} entries`
})

await step('a folder', async () => {
  const l = await more('sub')
  has(l, /^Open$/, /^Send to$/, /^Properties \(Windows\)$/)
  return `${l.length} entries`
})

await step('the empty background', async () => {
  await ev(() => window.__hopper.panes[0].clearSelection())
  const l = await more(null)
  has(l, /^New$/, /^Properties \(Windows\)$/)
  return `${l.length} entries: ${l.join(' | ')}`
})

await step('a drive in the sidebar', async () => {
  await win.locator('.sidebar .row', { hasText: '(C:)' }).first().click({ button: 'right' })
  await item(0, 'More options').hover()
  await ready(1)
  const l = (await levels())[1]
  has(l, /^Open$/, /^Properties \(Windows\)$/)
  return `${l.length} entries: ${l.join(' | ')}`
})

if (process.env.HOPPER_NET_DIR) {
  await step('a file and the background of a network folder', async () => {
    const net = process.env.HOPPER_NET_DIR
    const name = readdirSync(net, { withFileTypes: true }).find((e) => e.isFile() && !e.name.startsWith('.')).name
    await go(net, name)
    const l = await more(name)
    has(l, /^Open$/, /^Send to$/, /^Properties \(Windows\)$/)
    await win.keyboard.press('Escape')
    await win.keyboard.press('Escape')
    await ev(() => window.__hopper.openMenu(0, 0, []))
    await ev(() => { window.__hopper.menu = null; window.__hopper.panes[0].clearSelection() })
    await ev(() => window.__hopperMore.openMoreOptions(window.__hopper.panes[0], []))
    await until(() => document.querySelectorAll('.menu .mi').length > 1)
    return `${l.length} entries on the file, ${(await levels())[0].length} on the folder`
  })
  await go(dir, 'a.txt')
}

await step('Send to fills up while it is open; the highlight stays', async () => {
  await more('a.txt')
  await item(1, 'Send to').hover()
  await ready(2)
  const first = (await levels())[2].length
  await win.locator('.menu').nth(2).locator('.mi').first().hover()
  const hot = await win.locator('.menu').nth(2).locator('.mi.hot .lbl').textContent()
  await sleep(6000)
  const l = (await levels())[2]
  ok(l.length >= first, 'entries disappeared')
  ok((await win.locator('.menu').nth(2).locator('.mi.hot .lbl').textContent()) === hot, 'the highlight moved')
  await win.screenshot({ path: join(shots, 'more-sendto.png') })
  return `${first} at first, ${l.length} after 6 s`
})

await step('keyboard: Shift+F10, letters, arrows into and out of submenus, Escape', async () => {
  await row('a.txt').click()
  await win.keyboard.press('Shift+F10')
  await ready(0)
  ok((await levels()).length === 1, 'opens as a menu of its own')
  await win.keyboard.press('ArrowDown')
  const now = await win.locator('.menu .mi.hot .lbl').textContent()
  ok(now === (await levels())[0][0], `Down went to ${now}`)
  await win.keyboard.press('End')
  ok(/Properties/.test(await win.locator('.menu .mi.hot .lbl').textContent()), 'End goes to the last')
  await item(0, 'Send to').focus()
  while (!/^Send to$/.test(await win.locator('.menu .mi.hot .lbl').textContent())) await win.keyboard.press('ArrowUp')
  await win.keyboard.press('ArrowRight')
  await ready(1)
  await until(() => !!document.querySelectorAll('.menu')[1]?.querySelector('.mi.hot'))
  ok(await ev(() => document.querySelectorAll('.menu')[1].contains(document.activeElement)), 'the focus is in the submenu')
  await win.keyboard.press('ArrowLeft')
  ok((await levels()).length === 1, 'Left closes the submenu')
  await win.keyboard.press('Escape')
  await until(() => !document.querySelector('.menu'))
  await win.keyboard.press('ArrowDown')
  ok((await ev(() => window.__hopper.panes[0].targets().map((t) => t.name).join())) === 'b.txt', 'the file list has the keyboard again')
})

await step('Shift+right-click: the extended commands', async () => {
  await row('a.txt').click()
  await row('sub').click({ button: 'right', modifiers: ['Shift'] })
  ok((await ev(() => window.__hopper.panes[0].targets().map((t) => t.name).join())) === 'sub', 'only the clicked item is selected')
  await ready(0)
  const ext = (await levels())[0]
  await win.keyboard.press('Escape')
  const plain = await more('sub')
  const extra = ext.filter((x) => !plain.includes(x))
  ok(extra.length, 'nothing extra')
  ok(!ext.some((x) => /new (process|window)/i.test(x)), 'an entry that opens Explorer')
  return `extra: ${extra.join(' | ')}`
})

await step('dark theme', async () => {
  await ev(() => window.__hopper.updateSettings({ theme: 'dark' }))
  await sleep(500)
  await more('a.txt')
  await win.screenshot({ path: join(shots, 'more-file-dark.png') })
  await ev(() => window.__hopper.updateSettings({ theme: 'light' }))
})

await step('runs: Open on a folder stays in Hopper', async () => {
  await more('sub')
  await win.locator('.menu').nth(1).getByText('Open', { exact: true }).click()
  await until(() => window.__hopper.panes[0].path.endsWith('\\sub'))
  await go(dir, 'a.txt')
})

await step('runs: Send to > Compressed folder (Windows)', async () => {
  await more('a.txt')
  await item(1, 'Send to').hover()
  await ready(2)
  await item(2, 'Compressed').click()
  for (let i = 0; i < 60 && !existsSync(join(dir, 'a.zip')); i++) await sleep(250)
  ok(existsSync(join(dir, 'a.zip')), 'no a.zip')
})

await step('runs: New > Folder on the background (Windows)', async () => {
  await ev(() => window.__hopper.panes[0].clearSelection())
  const before = readdirSync(dir).length
  await more(null)
  await item(1, 'New').hover()
  await ready(2)
  await item(2, 'Folder').click()
  for (let i = 0; i < 40 && readdirSync(dir).length === before; i++) await sleep(250)
  ok(readdirSync(dir).length === before + 1, 'nothing was created')
})

await step('runs: an entry another program added (WinRAR, when installed)', async () => {
  const l = await more('b.txt')
  const name = l.find((x) => /^Add to ".*\.(rar|zip)"$/.test(x))
  if (!name) return 'WinRAR is not installed: skipped'
  const made = name.match(/"(.*)"/)[1]
  await win.locator('.menu').nth(1).getByText(name, { exact: true }).click()
  for (let i = 0; i < 60 && !existsSync(join(dir, made)); i++) await sleep(250)
  ok(existsSync(join(dir, made)), `no ${made}`)
  return name
})

await step('runs: Properties (Windows) stays open after the command, in a process of its own', async () => {
  const old = helpers()
  await more('a.txt')
  await item(1, 'Properties (Windows)').click()
  await sleep(14000) // longer than the grace period of a helper with nothing left to do
  const alive = helpers()
  ok(alive.length, `the helper is gone (had ${old})`)
  // the next menu does not wait for that window
  const l = await more('b.txt')
  ok(l.length > 5, 'no menu while a Properties window is open')
  alive.forEach((p) => process.kill(Number(p)))
})

await step('a frozen menu process: Hopper stays responsive, says so, and recovers', async () => {
  await more('a.txt')
  await win.keyboard.press('Escape')
  await win.keyboard.press('Escape')
  const [pid] = helpers()
  ok(pid, 'no menu helper running')
  ps(`Add-Type -Name N -Namespace W -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h);'; [void][W.N]::NtSuspendProcess((Get-Process -Id ${pid}).Handle)`)
  await row('b.txt').click({ button: 'right' })
  await item(0, 'More options').hover()
  await until(() => !!document.querySelectorAll('.menu')[1]?.querySelector('.spin'))
  // the window answers while the add-on is stuck
  const lag = await ev(async () => { let worst = 0, last = performance.now(); for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 50)); const n = performance.now(); worst = Math.max(worst, n - last - 50); last = n } return Math.round(worst) })
  ok(lag < 400, `the window stalled for ${lag} ms`)
  await win.keyboard.press('Escape')
  await win.keyboard.press('Escape')
  await go(demo, 'Site photos')
  await go(dir, 'b.txt')
  await sleep(2500)
  const t = Date.now()
  const l = await more('b.txt')
  ok(l.length > 5, 'no menu afterwards')
  return `worst stall ${lag} ms; the next menu came in ${Date.now() - t} ms`
})

await step('a crashed menu process: an error, not a missing menu, and it recovers', async () => {
  await more('a.txt')
  helpers().forEach((p) => process.kill(Number(p)))
  const t = Date.now()
  await item(1, 'Send to').hover()
  await until(() => /Couldn't show Send to/.test(document.body.innerText))
  const t2 = Date.now()
  await win.keyboard.press('Escape')
  await win.keyboard.press('Escape')
  await win.keyboard.press('Escape')
  ok((await more('a.txt')).length > 5, 'no menu afterwards')
  return `error after ${t2 - t} ms; the next menu ${Date.now() - t2} ms later`
})

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors')
await app.close()
console.log(failed ? `${failed} FAILED` : 'all passed')
process.exit(failed || errors.length ? 1 : 0)
