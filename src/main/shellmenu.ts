// "More options" in the main process. Shell extensions are other companies' code: they load into a helper
// process of their own (HopperShell --menu), never into the helper the rest of Hopper uses. One that hangs
// or crashes costs that process and an error message. A helper that has run a command is left alone to
// finish it (native/ShellMenu.cs, KeepAlive); the next menu gets a new one.
import type { ShellItem } from '@shared/shellmenu'

export interface MenuHelper {
  call<T = any>(cmd: string, args?: Record<string, unknown>, timeoutMs?: number): Promise<T>
  dispose(): void
  kill(): void
}

export const CLOSED = 'The menu has closed. Open it again.'

export class ShellMenus {
  private make: () => MenuHelper
  private timeoutMs: number
  private stuckMs: number
  private helper: MenuHelper | null = null
  private token = 0
  /** when the open that is still being answered began */
  private openedAt = 0

  constructor(make: () => MenuHelper, timeoutMs = 15000, stuckMs = 3000) {
    this.make = make
    this.timeoutMs = timeoutMs
    this.stuckMs = stuckMs
  }

  private drop(h: MenuHelper | null) {
    if (!h) return
    if (this.helper === h) this.helper = null
    h.kill()
  }

  private async ask<T>(h: MenuHelper, cmd: string, args: Record<string, unknown>, timeoutMs: number): Promise<T> {
    try {
      return await h.call<T>(cmd, args, timeoutMs)
    } catch (e: any) {
      const m = String(e?.message ?? e)
      if (/timed out/.test(m)) {
        this.drop(h)
        throw new Error('A program that adds commands to this menu is not responding, so Hopper stopped waiting for it.')
      }
      if (/HopperShell exited/.test(m)) {
        if (this.helper === h) this.helper = null
        throw new Error('A program that adds commands to this menu stopped working.')
      }
      throw e
    }
  }

  /** The first level of the menu. The token names this menu in the other calls. */
  async open(paths: string[], folder: string, extended: boolean): Promise<{ token: number; items: ShellItem[] }> {
    // an earlier menu that is still not there: don't queue behind it
    if (this.openedAt && Date.now() - this.openedAt > this.stuckMs) this.drop(this.helper)
    const token = ++this.token
    const h = (this.helper ??= this.make())
    this.openedAt = Date.now()
    try {
      return { token, items: await this.ask<ShellItem[]>(h, 'menuOpen', { token, paths, folder, extended }, this.timeoutMs) }
    } finally {
      if (this.token === token) this.openedAt = 0
    }
  }

  /** A submenu. again: only re-read it (Windows goes on filling some of them for a few seconds). */
  async sub(token: number, sub: number, again: boolean): Promise<ShellItem[]> {
    if (token !== this.token || !this.helper) throw new Error(CLOSED)
    return this.ask(this.helper, 'menuSub', { token, sub, again }, this.timeoutMs)
  }

  /** Runs an entry. No time limit: it may show a window that stays open. */
  async invoke(token: number, id: number, sendTo: string): Promise<{ verb: string }> {
    const h = this.helper
    if (token !== this.token || !h) throw new Error(CLOSED)
    this.helper = null
    try {
      return { verb: await this.ask<string>(h, 'menuInvoke', { token, id, sendTo }, 0) }
    } finally {
      h.dispose()
    }
  }

  close(token: number) {
    if (token === this.token) this.helper?.call('menuClose', { token }, this.timeoutMs).catch(() => {})
  }

  dispose() {
    this.helper?.dispose()
    this.helper = null
  }
}
