// "Default file manager": the registered verbs and the paths Windows hands back through them.
// The registry tests run the real code against a throw-away key, never the live file classes.
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { openPaths } from '../../src/shared/openargs.ts'

test('--open: plain, UNC, server and spaced paths', () => {
  const one = (p) => openPaths(['Hopper.exe', '--open', p])
  for (const p of ['C:\\Windows', 'C:\\Program Files', '\\\\srv\\share a\\b', '\\\\srv\\share', '\\\\srv', "C:\\it's & 100% [x]"]) {
    assert.deepEqual(one(p), [p])
  }
  assert.deepEqual(openPaths(['Hopper.exe', '--hidden']), [])
  assert.deepEqual(openPaths(['Hopper.exe', '--open']), [])
  assert.deepEqual(openPaths(['Hopper.exe', '--open', 'C:\\a', '--open', 'D:\\b']), ['C:\\a', 'D:\\b'])
})

test('--open "X:\\" arrives as X:" and is a drive root again', () => {
  assert.deepEqual(openPaths(['Hopper.exe', '--open', 'X:"']), ['X:\\'])
  assert.deepEqual(openPaths(['Hopper.exe', '--open', 'X:" ']), ['X:\\'])
})

test('a switch Chromium put after --open is not a path', () => {
  assert.deepEqual(openPaths(['Hopper.exe', '--open', '--allow-file-access-from-files', 'C:\\x']), [])
})

test('uninstall removes every class Hopper registers', () => {
  const nsh = readFileSync(new URL('../../build/installer.nsh', import.meta.url), 'utf8')
  for (const c of ['Directory', 'Drive', 'NetServer']) {
    assert.ok(nsh.includes(`DeleteRegKey HKCU "Software\\Classes\\${c}\\shell\\Hopper"`), `${c} verb`)
    assert.ok(nsh.includes(`DeleteRegKey HKCU "Software\\Classes\\${c}\\shell\\open"`), `${c} open`)
    assert.ok(nsh.includes(`DeleteRegValue HKCU "Software\\Classes\\${c}\\shell" ""`), `${c} default`)
  }
})

const ROOT = `HKCU\\Software\\HopperUnitTest-${process.pid}`
const reg = (...a) => execFileSync('reg.exe', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
const get = (key, name) => {
  try {
    return /REG_SZ\s*(.*)/.exec(reg('query', key, ...(name ? ['/v', name] : ['/ve'])))?.[1].trim() ?? null
  } catch {
    return null
  }
}
const has = (key) => {
  try {
    reg('query', key)
    return true
  } catch {
    return false
  }
}
/** Only the lines that carry a value: empty keys left behind have no effect on Windows. */
const values = (key) => reg('query', key, '/s').split(/\r?\n/).filter((l) => /^\s+\S.*REG_/.test(l)).sort()
const { default: defmgr } = await import('../../src/main/defmgr.ts')
const EXE = 'C:\\Program Files\\Hopper\\Hopper.exe'
const CMD = `"${EXE}" --open "%1"`

function sandbox(name) {
  let backup = null
  const classes = `${ROOT}\\${name}`
  const assoc = new defmgr.FolderAssociation({
    exePath: EXE,
    isPackaged: true,
    classesKey: classes,
    appPathsKey: `${ROOT}\\AppPaths`,
    getBackup: () => backup,
    setBackup: (b) => (backup = b),
    notify: async () => true // the live desktop has nothing to refresh
  })
  return { assoc, classes, backup: () => backup, setBackup: (b) => (backup = b) }
}

after(() => {
  if (process.platform === 'win32' && has(ROOT)) reg('delete', ROOT, '/f')
})

// on its own, before the side-by-side tests: it breaks the temp folder every registry read goes through
test('a registry read that fails is tried again, and never taken for a missing value', { skip: process.platform !== 'win32' }, async () => {
  const { assoc } = sandbox('retry')
  await assoc.apply()
  const { TEMP, TMP } = process.env
  const restore = () => Object.assign(process.env, { TEMP, TMP })
  const breakTemp = () => (process.env.TEMP = process.env.TMP = `${TEMP}\\hopper-no-such-folder-${process.pid}`)
  try {
    breakTemp()
    setTimeout(restore, 250)
    assert.equal((await assoc.status()).state, 'set', 'recovers')
    breakTemp()
    await assert.rejects(assoc.status(), /Could not read/, 'an error, not "not-set"')
  } finally {
    restore()
  }
  await assoc.revert()
})

// each test has its own key, so they can run side by side
describe('registration', { concurrency: true, skip: process.platform !== 'win32' }, () => {
  test('folders, drives and network computers all default to Hopper; revert restores what was there', async () => {
    const { assoc, classes } = sandbox('full')
    // another app's verb, and a default the user had chosen before Hopper
    reg('add', `${classes}\\Directory\\shell\\Other\\command`, '/ve', '/d', 'other.exe "%1"', '/f')
    reg('add', `${classes}\\Directory\\shell`, '/ve', '/d', 'Other', '/f')
    const before = values(classes)

    const st = await assoc.apply()
    assert.equal(st.state, 'set')
    assert.equal(st.parts.server, true)
    for (const c of ['Directory', 'Drive', 'NetServer']) {
      assert.equal(get(`${classes}\\${c}\\shell`), 'Hopper', c)
      assert.equal(get(`${classes}\\${c}\\shell\\Hopper\\command`), CMD, c)
      assert.equal(get(`${classes}\\${c}\\shell\\open\\command`), CMD, c)
    }
    assert.equal(has(`${classes}\\Folder`), false, 'This PC, Recycle Bin and Control Panel stay with Windows')

    await assoc.revert()
    assert.deepEqual(values(classes), before)
    assert.equal(has(`${classes}\\NetServer`), false)
  })

  test('labels of other apps\' verbs are never taken for the class\'s own default', async () => {
    const { assoc, classes, backup, setBackup } = sandbox('labels')
    // no default on `shell` itself, as on most PCs with "Open with ..." entries
    for (const c of ['Directory', 'Drive', 'NetServer']) {
      reg('add', `${classes}\\${c}\\shell\\Abc`, '/ve', '/d', 'Open with Abc', '/f')
      reg('add', `${classes}\\${c}\\shell\\Abc\\command`, '/ve', '/d', 'abc.exe "%1"', '/f')
    }
    const before = values(classes)
    await assoc.apply()
    assert.ok(backup().items.every((i) => !i.existed))
    await assoc.revert()
    assert.deepEqual(values(classes), before)

    // a snapshot saved by 2.10.4 or earlier holds such a label
    await assoc.apply()
    setBackup({ ...backup(), items: backup().items.map((i) => (i.parentKey ? i : { ...i, existed: true, data: 'Open with Abc' })) })
    await assoc.revert()
    assert.deepEqual(values(classes), before)
  })

  test('a PC set as default by an older Hopper gets network computers at start', async () => {
    const { assoc, classes, backup, setBackup } = sandbox('older')
    await assoc.apply()
    // the state 2.10.4 and earlier left behind
    reg('delete', `${classes}\\NetServer`, '/f')
    setBackup({ ...backup(), items: backup().items.filter((i) => !i.key.includes('NetServer')) })

    assert.equal(await assoc.ensureComplete(), true)
    assert.equal(get(`${classes}\\NetServer\\shell`), 'Hopper')
    assert.equal(await assoc.ensureComplete(), false, 'nothing left to repair')
    await assoc.revert()
    assert.deepEqual(values(classes), [])
    assert.equal(has(`${classes}\\NetServer`), false)
  })

  test('the start-up repair leaves another app\'s \\\\server handler alone, and does nothing when Hopper is not the default', async () => {
    const { assoc, classes } = sandbox('foreign')
    assert.equal(await assoc.ensureComplete(), false)
    await assoc.apply()
    reg('add', `${classes}\\NetServer\\shell`, '/ve', '/d', 'Other', '/f')
    assert.equal(await assoc.ensureComplete(), false)
    await assoc.revert()
    assert.equal(get(`${classes}\\NetServer\\shell`), 'Other')
  })
})
