// Windows shell commands: Create shortcut and Run as administrator (main/ipc.ts). "More options" is in
// moreoptions.ts.
import { app } from './app.svelte'
import { host } from './api'
import { isArchivePath, isVirtual } from './pane.svelte'
import { basename, plural } from './format'

export const cleanError = (e: unknown) =>
  String((e as any)?.message ?? e)
    .replace(/^Error invoking remote method '[^']+':\s*/, '')
    .replace(/^Error:\s*/, '')

const realPath = (p: string) => !isVirtual(p) && !isArchivePath(p)

/** "<name> - Shortcut.lnk" next to each item. */
export async function createShortcuts(paths: string[]) {
  if (!paths.length || !paths.every(realPath)) return
  try {
    const r = (await host.shell.createShortcut(paths)) as { done: string[]; failed: { path: string; message: string }[] }
    if (r.failed.length) app.toast('error', `Couldn't create ${plural(r.failed.length, 'shortcut')}`, `${basename(r.failed[0].path)}: ${r.failed[0].message}`)
    if (r.done.length) app.toast('success', r.done.length === 1 ? `Created ${basename(r.done[0])}` : `Created ${plural(r.done.length, 'shortcut')}`)
    void app.active.refresh()
  } catch (e) {
    app.toast('error', "Couldn't create the shortcut", cleanError(e))
  }
}

/** Windows asks for permission (UAC); saying no there is not an error. */
export async function runAsAdmin(path: string) {
  try {
    const r = (await host.shell.runAsAdmin(path)) as { ok: boolean; cancelled?: boolean; error?: string }
    if (!r.ok && !r.cancelled) app.toast('error', `Couldn't run ${basename(path)} as administrator`, r.error)
  } catch (e) {
    app.toast('error', `Couldn't run ${basename(path)} as administrator`, cleanError(e))
  }
}

// test hook, next to window.__hopper
;(window as any).__hopperShell = { createShortcuts }
