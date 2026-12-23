<script lang="ts">
  // "Map network drive": a shared folder (typed, or picked from the computers and saved places below
  // the box), a free drive letter and "Reconnect at sign-in".
  // Uses the current Windows sign-in; if the server wants another account, Hopper's sign-in comes first.
  import { untrack } from 'svelte'
  import Dialog from '../Dialog.svelte'
  import Icon from '../Icon.svelte'
  import { app } from '../../lib/app.svelte'
  import { net } from '../../lib/network.svelte'
  import { freeDriveLetters, mappableUnc, mappedAs, parseAddress, visibleShares, type NetError } from '@shared/network'

  let { remote = '', close }: { remote?: string; close: (v?: { local: string; remote: string } | null) => void } = $props()
  let folder = $state(untrack(() => mappableUnc(remote) ?? remote))
  const letters = $derived(freeDriveLetters(app.drives.map((d) => d.root)))
  let letter = $state(untrack(() => freeDriveLetters(app.drives.map((d) => d.root))[0] ?? ''))
  let reconnect = $state(true)
  let busy = $state(false)
  let error = $state<NetError | null>(null)
  /** the computer whose shared folders are listed; '' = the list of computers and saved places */
  let server = $state('')
  const listing = $derived(server ? net.listing(server) : undefined)
  const shares = $derived(server && listing ? visibleShares(server, listing.shares, net.settings.showHidden) : [])
  const already = $derived(mappedAs(folder, app.drives))
  const chosen = (path: string) => folder.trim().toLowerCase() === path.toLowerCase()

  function browse(name: string) {
    server = name
    folder = `\\\\${name}`
    error = null
    void net.loadShares(name)
  }

  function back() {
    server = ''
    folder = ''
    error = null
  }

  function pick(path: string) {
    const a = parseAddress(path)
    if (a.ok && !mappableUnc(a.unc)) return browse(a.host)
    folder = a.ok ? a.unc : path
    error = null
  }

  untrack(() => {
    net.scan()
    if (remote) pick(remote)
  })

  async function submit() {
    if (busy) return
    const a = parseAddress(folder)
    const unc = a.ok ? mappableUnc(a.unc) : null
    if (!unc) {
      // only a computer: show its shared folders to choose from
      if (a.ok && a.host.toLowerCase() !== server.toLowerCase()) return browse(a.host)
      error = { code: 'noshare', message: a.ok ? 'Pick one of the shared folders on this computer.' : a.message, canSignIn: false }
      return
    }
    if (!letter) {
      error = { code: 'busy', message: 'Every drive letter is in use. Disconnect a drive first.', canSignIn: false }
      return
    }
    busy = true
    error = null
    const r = await net.map(letter, unc, reconnect)
    busy = false
    if (r.error) {
      error = r.error
      return
    }
    close({ local: r.local ?? `${letter}:`, remote: unc })
  }

  async function signInAndRetry() {
    const a = parseAddress(folder)
    if (!a.ok) return
    if (await net.signIn(a.host, a.share)) await submit()
  }
</script>

<Dialog title="Map network drive" icon="network" width={520} onclose={() => close(null)} onsubmit={submit}>
  <label class="field">
    <span>Folder</span>
    <input class="input" bind:value={folder} spellcheck="false" placeholder={'\\\\server\\share'} aria-label="Shared folder" disabled={busy} oninput={() => (error = null)} />
  </label>
  <div class="pick" role="group" aria-label={server ? `Shared folders on ${server}` : 'Computers and saved places'}>
    {#if server}
      <button type="button" class="opt back" title="Back to all computers" onclick={back} disabled={busy}><Icon name="chevronLeft" size={14} /><span class="ellipsis">{server}</span></button>
      {#each shares as s (s.path)}
        <button type="button" class="opt" class:on={chosen(s.path)} aria-pressed={chosen(s.path)} title={s.path} disabled={busy} onclick={() => pick(s.path)}>
          <Icon name="folder" /><span class="ellipsis">{s.name}</span>{#if s.remark}<span class="sub ellipsis">{s.remark}</span>{/if}
        </button>
      {/each}
      {#if listing?.status === 'error'}
        <div class="note caption">{listing.error?.message}</div>
        {#if listing.error?.canSignIn}<button type="button" class="btn sm" onclick={() => void net.signIn(server)}>Sign in to {server}</button>{/if}
      {:else if listing?.status !== 'ok'}
        <div class="note caption">Looking for shared folders…</div>
      {:else if !shares.length}
        <div class="note caption">No shared folders on this computer.</div>
      {/if}
    {:else}
      {#each net.places as p (p.id)}
        <button type="button" class="opt" class:on={chosen(p.path)} title={p.path} disabled={busy} onclick={() => pick(p.path)}>
          <Icon name="pin" /><span class="ellipsis">{p.name || p.path}</span>{#if p.name}<span class="sub ellipsis">{p.path}</span>{/if}
        </button>
      {/each}
      {#each net.computers as c (c.key)}
        <button type="button" class="opt" title={`Show the shared folders on ${c.name}`} disabled={busy} onclick={() => browse(c.name)}>
          <Icon name="network" /><span class="ellipsis">{c.name}</span><span class="go"><Icon name="chevronRight" size={12} /></span>
        </button>
      {/each}
      {#if !net.computers.length}
        <div class="note caption">{net.busy || net.slow ? 'Looking for computers…' : 'No computers found. Type the folder above.'}</div>
      {/if}
    {/if}
  </div>
  <label class="field">
    <span>Drive</span>
    <select class="input" bind:value={letter} aria-label="Drive letter" disabled={busy || !letters.length}>
      {#each letters as l (l)}<option value={l}>{l}:</option>{/each}
    </select>
  </label>
  <label class="check">
    <input type="checkbox" bind:checked={reconnect} disabled={busy} />
    <span>Reconnect at sign-in</span>
  </label>
  {#if error}
    <div class="err" role="alert">
      <Icon name="error" />
      <span>{error.message}</span>
    </div>
    {#if error.canSignIn}
      <button type="button" class="btn sm" onclick={signInAndRetry} disabled={busy}>Sign in and try again</button>
    {/if}
  {:else if already}
    <p class="hint">This folder is already mapped as {already}. You can still give it a second letter.</p>
  {:else}
    <p class="hint">Windows uses your current sign-in for this folder.</p>
  {/if}
  {#snippet footer()}
    {#if busy}<span class="caption wait">Connecting…</span>{/if}
    <button type="submit" class="btn primary" disabled={busy}>Map drive</button>
    <button type="button" class="btn" onclick={() => close(null)}>Cancel</button>
  {/snippet}
</Dialog>

<style>
  .pick {
    display: flex;
    flex-direction: column;
    gap: 1px;
    height: 190px;
    overflow-y: auto;
    padding: 4px;
    border: 1px solid var(--stroke);
    border-radius: 6px;
  }
  .opt {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    min-height: 30px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    padding: 4px 8px;
    border-radius: 4px;
    text-align: left;
  }
  .opt:hover:not(:disabled) {
    background: var(--hover);
  }
  .opt.on {
    background: var(--sel);
  }
  .opt.back {
    font-weight: 600;
  }
  .sub {
    color: var(--text-2);
    font-size: 12px;
  }
  .go {
    margin-left: auto;
  }
  .note {
    padding: 8px;
  }
  .hint {
    margin: -6px 0 0;
  }
  .err {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    font-size: 13px;
    color: var(--bad);
  }
  .err :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .wait {
    margin-right: auto;
    align-self: center;
  }
</style>
