<script lang="ts">
  // Hopper's menu: any depth of submenus, mouse or keyboard. A submenu is given with the item, or read when
  // it opens (MenuItem.load).
  import { tick } from 'svelte'
  import { app, type MenuItem } from '../lib/app.svelte'
  import { cleanError } from '../lib/winshell'
  import Icon from './Icon.svelte'

  interface Level {
    items: MenuItem[]
    x: number
    y: number
    /** index of the item it belongs to, one level up */
    parent: number
    /** that item's edges, to flip to its left side */
    from?: DOMRect
    /** height limit while the pointer is on a list that grows */
    max?: number
    key: number
  }

  let els: (HTMLDivElement | undefined)[] = $state([])
  let levels = $state.raw<Level[]>([])
  /** the highlighted item of each level */
  let hot = $state<number[]>([])
  let keys = 0
  let hover: ReturnType<typeof setTimeout> | undefined
  let before: HTMLElement | null = null
  let open = false

  const loading: MenuItem[] = [{ label: 'Loading…', busy: true, disabled: true }]
  const empty: MenuItem[] = [{ label: 'Nothing here', disabled: true }]

  $effect(() => {
    const m = app.menu
    clearTimeout(hover)
    if (!m) {
      levels = []
      open = false
      return
    }
    if (!open) before = document.activeElement as HTMLElement | null
    open = true
    hot = [-1]
    levels = [{ items: m.items, x: m.x, y: m.y, parent: -1, key: ++keys }]
    void tick().then(() => {
      place(0)
      els[0]?.focus()
    })
  })

  /** Keeps a level inside the window; a menu taller than the window scrolls. */
  function place(n: number) {
    const el = els[n]
    const l = levels[n]
    if (!el || !l) return
    if (l.max) return // stays where the pointer is on it
    const w = el.offsetWidth
    const h = el.offsetHeight
    let { x, y } = l
    if (l.from) {
      x = l.from.right - 4
      if (x + w > window.innerWidth - 8) x = Math.max(8, l.from.left - w + 4)
      y = Math.max(8, Math.min(l.from.top - 4, window.innerHeight - h - 8))
    } else {
      x = Math.max(8, Math.min(x, window.innerWidth - w - 8))
      if (y + h > window.innerHeight - 8) y = Math.max(8, y - h)
    }
    if (y + h > window.innerHeight - 8) y = Math.max(8, window.innerHeight - h - 8)
    levels = levels.map((v, i) => (i === n ? { ...v, x, y } : v))
  }

  function close() {
    clearTimeout(hover)
    const inMenu = els.some((el) => el?.contains(document.activeElement))
    app.menu = null
    app.menuClosed()
    if (inMenu) before?.focus?.({ preventScroll: true })
  }

  const isSub = (it: MenuItem | undefined) => !!(it?.submenu || it?.load)

  function choose(it: MenuItem) {
    if (it.disabled || it.separator || isSub(it)) return
    close()
    it.run?.()
  }

  /** Closes everything deeper than level n. */
  function trim(n: number) {
    clearTimeout(hover)
    if (levels.length > n + 1) levels = levels.slice(0, n + 1)
    hot = hot.slice(0, n + 1)
  }

  async function openSub(n: number, i: number, byKey = false) {
    const it = levels[n]?.items[i]
    if (!it || it.disabled || !isSub(it)) return
    const at = n + 1
    if (levels[at]?.parent === i) {
      if (byKey) focusItem(at, first(at))
      return
    }
    trim(n)
    const from = button(n, i)?.getBoundingClientRect()
    if (!from) return
    const key = ++keys
    const here = () => levels[at]?.key === key
    const show = async (items: MenuItem[]) => {
      if (!here()) return
      const was = levels[at].items[hot[at]]
      // under the pointer a growing list must not move, or a click lands on another entry: it scrolls instead
      const max = els[at]?.matches(':hover') && levels[at].items !== loading ? window.innerHeight - levels[at].y - 8 : undefined
      levels = levels.map((v, k) => (k === at ? { ...v, max, items: items.length ? items : empty } : v))
      // entries that arrive later must not move the highlight
      if (was) hot[at] = levels[at].items.findIndex((x) => x.label === was.label)
      await tick()
      place(at)
    }
    levels = [...levels, { items: it.submenu ?? loading, x: from.right - 4, y: from.top - 4, parent: i, from, key }]
    hot = [...hot, -1]
    await tick()
    place(at)
    if (it.load) {
      let items: MenuItem[]
      try {
        items = await it.load((next) => {
          void show(next)
          return here()
        })
      } catch (e) {
        if (here()) app.toast('error', `Couldn't show ${it.label}`, cleanError(e))
        items = [{ label: "Couldn't be read", disabled: true }]
      }
      await show(items)
    }
    if (byKey && here()) focusItem(at, first(at))
  }

  /** The pointer moved onto an item. A menu that opens or changes under a resting pointer sends no movement,
   *  so it does not take the highlight from the keyboard. */
  function enter(e: MouseEvent, n: number, i: number) {
    if ((!e.movementX && !e.movementY) || hot[n] === i) return
    clearTimeout(hover)
    hot[n] = i
    if (levels[n + 1]?.parent === i) return
    trim(n)
    const it = levels[n].items[i]
    if (!isSub(it)) return
    // reading a submenu starts other programs' code: not for a pointer that only passes by
    if (it.load) hover = setTimeout(() => void openSub(n, i), 180)
    else void openSub(n, i)
  }

  const button = (n: number, i: number) => els[n]?.querySelector<HTMLElement>(`[data-i="${i}"]`)
  const usable = (n: number) => (levels[n]?.items ?? []).map((x, i) => ({ x, i })).filter(({ x }) => !x.separator && !x.disabled)
  const first = (n: number) => usable(n)[0]?.i ?? -1

  function focusItem(n: number, i: number) {
    trim(n)
    hot[n] = i
    ;(button(n, i) ?? els[n])?.focus()
  }

  function key(e: KeyboardEvent) {
    const n = levels.length - 1
    // a submenu opened by the pointer: the keys go on in the level that has the highlight
    const at = n > 0 && hot[n] === -1 && e.key !== 'Escape' && e.key !== 'ArrowLeft' ? n - 1 : n
    const list = usable(at)
    const cur = list.findIndex(({ i }) => i === hot[at])
    const it = levels[at]?.items[hot[at]]
    const go = (k: number) => list.length && focusItem(at, list[(k + list.length) % list.length].i)
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' && n > 0)) {
      if (n > 0) focusItem(n - 1, levels[n].parent)
      else close()
    } else if (e.key === 'ArrowDown') go(cur + 1)
    else if (e.key === 'ArrowUp') go(Math.max(cur, 0) - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(-1)
    else if ((e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') && it) {
      if (isSub(it)) void openSub(at, hot[at], true)
      else if (e.key !== 'ArrowRight') choose(it)
    } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      // the access letter of a Windows entry, else the first letter; several: step through them
      const c = e.key.toLowerCase()
      const hits = list.filter(({ x }) => (x.accel ?? x.label?.[0]?.toLowerCase()) === c)
      const next = hits.find(({ i }) => i > hot[at]) ?? hits[0]
      if (next) {
        focusItem(at, next.i)
        if (hits.length === 1 && next.x.accel) isSub(next.x) ? void openSub(at, next.i, true) : choose(next.x)
      }
    } else if (e.key !== 'Tab') return
    e.preventDefault()
  }
</script>

{#if app.menu}
  <div class="scrim" onmousedown={close} oncontextmenu={(e) => { e.preventDefault(); close() }} role="presentation"></div>
  <div role="presentation" onkeydown={key}>
    {#each levels as l, n (l.key)}
      <div class="menu" bind:this={els[n]} style:left={`${l.x}px`} style:top={`${l.y}px`} style:max-height={l.max ? `${l.max}px` : undefined} tabindex="-1" role="menu">
        {#each l.items as it, i (i)}
          {#if it.separator}
            {#if i > 0 && i < l.items.length - 1 && !l.items[i - 1]?.separator}<div class="sep"></div>{/if}
          {:else}
            <button class="mi" data-i={i} class:hot={hot[n] === i || levels[n + 1]?.parent === i} class:danger={it.danger} disabled={it.disabled} role="menuitem" tabindex="-1"
              aria-haspopup={isSub(it) ? 'menu' : undefined} aria-expanded={isSub(it) ? levels[n + 1]?.parent === i : undefined}
              title={(it.label?.length ?? 0) > 40 ? it.label : undefined}
              onmousemove={(e) => enter(e, n, i)}
              onclick={() => (isSub(it) ? openSub(n, i) : choose(it))}>
              <span class="ic">{#if it.busy}<span class="spin"></span>{:else if it.checked}<Icon name="check" />{:else if it.color}<span class="dot" style:background={it.color}></span>{:else if it.image}<img src={it.image} alt="" />{:else if it.icon}<Icon name={it.icon} />{/if}</span>
              <span class="lbl ellipsis">{it.label}</span>
              {#if it.keys}<span class="kbd">{it.keys}</span>{/if}
              {#if isSub(it)}<Icon name="chevronRight" size={12} />{/if}
            </button>
          {/if}
        {/each}
      </div>
    {/each}
  </div>
{/if}

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 900;
  }
  .menu {
    position: fixed;
    z-index: 901;
    min-width: 220px;
    max-width: 380px;
    max-height: calc(100vh - 16px);
    overflow-y: auto;
    padding: 4px;
    border-radius: var(--r-lg);
    background: var(--flyout);
    border: 1px solid var(--stroke-2);
    box-shadow: var(--shadow-flyout);
    backdrop-filter: blur(30px) saturate(1.2);
    outline: none;
    animation: pop var(--mid) var(--ease);
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
  .mi {
    width: 100%;
    height: 32px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 10px 0 8px;
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    color: var(--text);
    text-align: left;
    outline: none; /* the highlight shows where the keyboard is */
  }
  .mi:disabled {
    color: var(--text-3);
  }
  .mi.hot:not(:disabled) {
    background: var(--hover);
  }
  .mi.danger:not(:disabled) .ic {
    color: var(--bad);
  }
  .ic {
    width: 16px;
    display: flex;
    flex: none;
  }
  .ic img {
    width: 16px;
    height: 16px;
    object-fit: contain;
  }
  .mi:disabled .ic img {
    opacity: 0.45;
  }
  .lbl {
    flex: 1;
  }
  .sep {
    height: 1px;
    background: var(--divider);
    margin: 4px -4px;
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.15);
  }
  .spin {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid var(--stroke-2);
    border-top-color: var(--text-2);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
