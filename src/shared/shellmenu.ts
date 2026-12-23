// "More options": the Windows menu for some items, read by the native helper (native/ShellMenu.cs) and
// drawn by Hopper. Pure, unit-tested: tests/unit/shellmenu.test.mjs.

/** One entry as the helper reads it. `text` is raw menu text: "&Open\tCtrl+O". */
export interface ShellItem {
  sep?: boolean
  text?: string
  /** runs with menuInvoke */
  id?: number
  /** opens with menuSub */
  sub?: number
  /** a program shortcut in the Send to folder, run with menuInvoke */
  sendTo?: string
  /** the command's language-independent name, when it has one */
  verb?: string
  /** what the program says about an entry that has no text */
  help?: string
  disabled?: boolean
  checked?: boolean
  /** PNG data URL */
  icon?: string
}

/** "E&xtract\tCtrl+E" -> label "Extract", accel "x", keys "Ctrl+E". "&&" is a real ampersand. */
export function menuText(raw: string): { label: string; accel?: string; keys?: string } {
  const [text, keys] = raw.split('\t')
  let accel: string | undefined
  const label = text
    .replace(/\s*\(&([^&\s])\)/, (_, c) => ((accel = c.toLowerCase()), '')) // "Open(&O)", East Asian style
    .replace(/&(.)/g, (_, c) => {
      if (c !== '&' && !accel) accel = c.toLowerCase()
      return c
    })
    .trim()
  return { label, ...(accel ? { accel } : {}), ...(keys?.trim() ? { keys: keys.trim() } : {}) }
}

/** An entry always gets a name, so none is dropped only because its program draws the text itself. */
export function shellLabel(it: ShellItem) {
  const t = menuText(it.text ?? '')
  return { ...t, label: t.label || it.help?.trim() || it.verb || 'Entry without a name' }
}

export type HopperVerb = 'open' | 'newTab' | 'cut' | 'copy' | 'paste' | 'delete' | 'shortcut' | 'target'

/**
 * Windows' own commands that Hopper does itself, so they never open Explorer and they keep Hopper's undo,
 * queue and progress. null: Windows runs it.
 * dirs: only folders are selected. inPane: the items are the active pane's selection (not a sidebar drive).
 */
export function hopperVerb(verb: string | undefined, t: { dirs: boolean; background: boolean; inPane: boolean }): HopperVerb | null {
  switch (verb?.toLowerCase()) {
    case 'open':
      return t.background ? null : t.dirs || t.inPane ? 'open' : null
    case 'explore':
    case 'opennewwindow':
    case 'opennewprocess':
    case 'opennewtab':
      return t.background ? null : 'newTab' // of a mixed selection, the folders
    case 'cut':
    case 'copy':
    case 'delete':
      return t.inPane && !t.background ? (verb!.toLowerCase() as HopperVerb) : null
    case 'paste':
      return t.dirs || t.background ? 'paste' : null
    case 'link':
      return t.background ? null : 'shortcut'
    case 'opencontaining':
      return t.background ? null : 'target'
    default:
      return null
  }
}

/** Windows' version of something Hopper also has under the same name: marked, because the two differ. */
export const windowsTwin = (verb: string | undefined) => /^(properties|pintohome|unpinfromhome)$/i.test(verb ?? '')

/** No separators at the ends or next to each other. */
export function tidySeparators<T extends { separator?: boolean }>(items: T[]): T[] {
  return items.filter((it, i) => {
    if (!it.separator) return true
    return i > 0 && !items[i - 1].separator && items.slice(i + 1).some((x) => !x.separator)
  })
}
