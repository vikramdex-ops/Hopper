// "More options": every command Windows and the installed programs offer for some items (7-Zip, WinRAR,
// Send to, Open with...), shown in Hopper's own menu. The Windows menu itself never appears.
import { app, type MenuItem } from './app.svelte'
import { host } from './api'
import { isArchivePath, isVirtual, type Pane } from './pane.svelte'
import { basename, dirname } from './format'
import { cleanError, createShortcuts } from './winshell'
import { hopperVerb, shellLabel, tidySeparators, windowsTwin, type HopperVerb, type ShellItem } from '@shared/shellmenu'

const realPath = (p: string) => !isVirtual(p) && !isArchivePath(p)

/** Items (or the folder background when nothing is selected) that Windows has a menu for. */
export const canMoreOptions = (pane: Pane, paths: string[]) => (paths.length ? paths.every(realPath) : realPath(pane.path))

interface Target {
  pane: Pane
  paths: string[]
  folder: string
  dirs: boolean
  /** the paths are the pane's selected rows (a sidebar drive is not) */
  inPane: boolean
}

function targetOf(pane: Pane, paths: string[]): Target {
  const rows = pane.targets().filter((r) => paths.includes(r.path))
  const inPane = paths.length > 0 && rows.length === paths.length
  return { pane, paths, folder: paths.length ? '' : pane.path, inPane, dirs: paths.length > 0 && (inPane ? rows.every((r) => r.dir) : true) }
}

function runHopper(v: HopperVerb, t: Target) {
  const { pane, paths } = t
  switch (v) {
    case 'open':
      if (!t.inPane) return void pane.navigate(paths[0])
      return pane.targets().slice(0, 12).forEach((r) => void app.openEntry(r))
    case 'newTab':
      return (t.inPane ? pane.targets().filter((r) => r.dir).map((r) => r.path) : paths).forEach((p) => pane.openTab(p, false))
    case 'cut':
    case 'copy':
      return void app.copyToClipboard(v === 'cut')
    case 'paste':
      return void app.paste(paths[0] ?? t.folder)
    case 'delete':
      return void app.deleteTargets(false)
    case 'shortcut':
      return void createShortcuts(paths)
    case 'target':
      return void host.shell.readShortcut(paths[0]).then((r: any) => {
        if (r) void pane.navigate(dirname(r.target), { select: r.target })
        else app.toast('error', `Couldn't find what ${basename(paths[0])} points to`)
      })
  }
}

/** Reads the menu for a target; its submenus load when they are opened. */
async function read(t: Target, extended: boolean): Promise<MenuItem[]> {
  const { token, items } = (await host.shell.menuOpen(t.paths, t.folder, extended)) as { token: number; items: ShellItem[] }
  let used = false
  let closed = false
  const end = () => {
    closed = true
    if (!used) void host.shell.menuClose(token)
  }
  if (app.menu) app.onMenuClose(end)
  else end()

  async function invoke(it: ShellItem) {
    used = true
    try {
      await host.shell.menuInvoke(token, it.id ?? 0, it.sendTo ?? '')
      // the command may have renamed, deleted, created or mapped something
      void t.pane.refresh()
      if (app.dual && app.other !== t.pane && app.other.path.toLowerCase() === t.pane.path.toLowerCase()) void app.other.refresh()
      void app.refreshDrives()
    } catch (e) {
      app.toast('error', `Couldn't run "${shellLabel(it).label}"`, cleanError(e))
    }
  }

  async function submenu(sub: number, update: (items: MenuItem[]) => boolean): Promise<MenuItem[]> {
    let last = (await host.shell.menuSub(token, sub, false)) as ShellItem[]
    void (async () => {
      // Windows adds to some submenus in the background (Send to: one network drive after another)
      for (let i = 0; i < 60 && !closed; i++) {
        await new Promise((r) => setTimeout(r, i < 20 ? 300 : 1000))
        if (closed) return
        const next = (await host.shell.menuSub(token, sub, true).catch(() => null)) as ShellItem[] | null
        if (!next) return
        if (JSON.stringify(next) === JSON.stringify(last)) continue
        last = next
        if (!update(level(next))) return
      }
    })()
    return level(last)
  }

  const level = (list: ShellItem[]): MenuItem[] =>
    tidySeparators(
      list.map((it): MenuItem => {
        if (it.sep) return { separator: true }
        const { label, accel, keys } = shellLabel(it)
        const own = hopperVerb(it.verb, { dirs: t.dirs, background: !t.paths.length, inPane: t.inPane })
        return {
          label: own === 'newTab' ? 'Open in new tab' : windowsTwin(it.verb) ? `${label} (Windows)` : label,
          accel,
          keys,
          image: it.icon,
          checked: it.checked,
          disabled: it.disabled,
          ...(it.sub !== undefined ? { load: (update) => submenu(it.sub!, update) } : { run: () => (own ? runHopper(own, t) : void invoke(it)) })
        }
      })
    )
  return level(items)
}

/** The "More options" line of a right-click menu: opens to the side. */
export const moreOptionsItem = (pane: Pane, paths: string[]): MenuItem => ({
  label: 'More options',
  icon: 'more',
  keys: 'Shift+F10',
  load: () => read(targetOf(pane, paths), false)
})

/** Next to the selected row, for the keyboard and the palette. */
function anchor() {
  const el = document.querySelector('.pane.active .row.sel') ?? document.querySelector('.pane.active')
  const r = el?.getBoundingClientRect()
  return r ? { x: r.left + 40, y: el!.classList.contains('row') ? r.bottom : r.top + 80 } : { x: 200, y: 120 }
}

/** Opens the commands straight away as a menu of their own. extended: also those Windows shows with Shift held. */
export async function openMoreOptions(pane: Pane, paths: string[], extended = false, at = anchor()) {
  if (!canMoreOptions(pane, paths)) return
  const mine = app.openMenu(at.x, at.y, [{ label: 'Loading…', busy: true, disabled: true }])
  try {
    const items = await read(targetOf(pane, paths), extended)
    app.updateMenu(mine, items)
  } catch (e) {
    app.updateMenu(mine, [{ label: 'Try again', icon: 'refresh', run: () => void openMoreOptions(pane, paths, extended, at) }])
    app.toast('error', "Couldn't show More options", cleanError(e))
  }
}

// test hook, next to window.__hopper
;(window as any).__hopperMore = { openMoreOptions, canMoreOptions }
