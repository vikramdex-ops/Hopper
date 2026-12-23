<script lang="ts">
  import { untrack } from 'svelte'
  import { app } from '../lib/app.svelte'
  import { VIRTUAL } from '../lib/pane.svelte'
  import { basename, fmtSize, initials, personColor } from '../lib/format'
  import { dialogs } from '../lib/commands'
  import { moreOptionsItem } from '../lib/moreoptions'
  import { dropPaths, dropOp } from '../lib/dnd'
  import Icon from './Icon.svelte'
  import { net } from '../lib/network.svelte'
  import { networkHostOf, networkHostPath, parseAddress, type NetworkPlace } from '@shared/network'
  import { SMART_SUGGESTIONS, type SmartFolder } from '@shared/listing'
  import { watchUi } from '../lib/folderwatch.svelte'
  import type { WatchedFolder } from '@shared/folderwatch'

  const s = $derived(app.settings!)
  const here = $derived(app.active?.path.toLowerCase() ?? '')
  const online = $derived(app.peers.filter((p) => !p.self && p.status !== 'offline'))
  const offline = $derived(app.peers.filter((p) => !p.self && p.status === 'offline'))
  let dropKey = $state('')

  // Network node: saved places first, then the computers Hopper found (scanned when the node is opened).
  const netOpen = $derived(net.settings.expanded)
  const hereHost = $derived(networkHostOf(app.active?.path ?? '')?.toUpperCase() ?? '')
  const NET_MAX = 25
  $effect(() => {
    if (netOpen) untrack(() => net.scan())
  })

  function placeTarget(p: NetworkPlace) {
    const a = parseAddress(p.path)
    return a.ok ? a : null
  }

  function openPlace(p: NetworkPlace, e?: MouseEvent) {
    void net.open(app.active, p.path, { newTab: !!e && (e.button === 1 || e.ctrlKey) })
  }

  function netMenu(e: MouseEvent) {
    e.preventDefault()
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Open Network', icon: 'network', run: () => go(VIRTUAL.network) },
      { label: 'Map network drive…', icon: 'drive', run: () => void net.mapDrive() },
      { label: 'Add a network place…', icon: 'plus', run: () => void net.addPlace() },
      { label: 'Look for computers again', icon: 'refresh', disabled: net.busy > 0, run: () => net.scan(true) },
      { separator: true },
      { label: netOpen ? 'Collapse' : 'Expand', icon: netOpen ? 'chevronUp' : 'chevronDown', run: () => net.setExpanded(!netOpen) }
    ])
  }

  function placeMenu(e: MouseEvent, p: NetworkPlace) {
    e.preventDefault()
    const t = net.targetOf(p.path)
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Open', icon: 'open', run: () => openPlace(p) },
      { label: 'Open in new tab', icon: 'plus', run: () => void net.open(app.active, p.path, { newTab: true }) },
      ...(app.dual && t ? [{ label: 'Open in other pane', icon: 'dualPane', run: () => void net.open(app.other, p.path) }] : []),
      { separator: true },
      { label: 'Map network drive…', icon: 'drive', run: () => void net.mapDrive(p.path) },
      { label: 'Rename…', icon: 'rename', run: () => void net.renamePlace(p.id) },
      { label: 'Remove from Network', icon: 'delete', run: () => net.removePlace(p.id) }
    ])
  }

  function computerMenu(e: MouseEvent, name: string) {
    e.preventDefault()
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Open', icon: 'open', run: () => go(networkHostPath(name)) },
      { label: 'Open in new tab', icon: 'plus', run: () => app.active.openTab(networkHostPath(name)) },
      { separator: true },
      { label: 'Sign in…', icon: 'lock', run: () => void net.signIn(name) },
      { label: 'Add as a network place', icon: 'pin', run: () => net.addPlaceRaw(`\\\\${name}`) }
    ])
  }

  const special = $derived([
    { icon: 'desktop', label: 'Desktop', path: app.info?.desktop },
    { icon: 'download', label: 'Downloads', path: app.info?.downloads },
    { icon: 'documents', label: 'Documents', path: app.info?.documents },
    { icon: 'image', label: 'Pictures', path: app.info?.pictures }
  ].filter((x) => x.path))

  function go(path: string, e?: MouseEvent) {
    // middle-click or Ctrl+click: one new tab (navigate opens it)
    void app.active.navigate(path, { newTab: !!e && (e.button === 1 || e.ctrlKey) })
  }

  function driveIcon(kind: string, root: string) {
    if (kind === 'network') return 'network'
    if (kind === 'removable') return 'usb'
    if (kind === 'cdrom') return 'disc'
    return root.toUpperCase() === 'C:\\' ? 'driveSystem' : 'drive'
  }

  function pinMenu(e: MouseEvent, path: string) {
    e.preventDefault()
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Open in new tab', icon: 'plus', run: () => app.active.openTab(path) },
      ...(app.dual ? [{ label: 'Open in other pane', icon: 'dualPane', run: () => app.other.navigate(path) }] : []),
      { separator: true },
      { label: 'Unpin from Quick access', icon: 'pin', run: () => app.updateSettings({ pinned: s.pinned.filter((p) => p !== path) }) },
      { label: 'Move up', disabled: s.pinned.indexOf(path) === 0, run: () => { const l = s.pinned.slice(); const i = l.indexOf(path); [l[i - 1], l[i]] = [l[i], l[i - 1]]; app.updateSettings({ pinned: l }) } }
    ])
  }

  // ---- smart folders: saved searches, reordered by drag or Move up / down
  const smarts = $derived(s.smartFolders ?? [])
  const hereSmart = $derived(app.active ? app.smartOf(app.active.path)?.id ?? '' : '')
  const suggestions = $derived(SMART_SUGGESTIONS.filter((x) => !smarts.some((f) => f.q === x.q)))
  const SMART_DRAG = 'application/x-hopper-smart'
  let smartDrop = $state('')

  function smartMenu(e: MouseEvent, f: SmartFolder, i: number) {
    e.preventDefault()
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Open', icon: 'open', run: () => void app.openSmart(f) },
      { label: 'Open in new tab', icon: 'plus', run: () => void app.openSmart(f, { newTab: true }) },
      { separator: true },
      { label: 'Rename…', icon: 'rename', run: () => void app.renameSmart(f.id) },
      { label: 'Move up', icon: 'chevronUp', disabled: i === 0, run: () => app.moveSmart(f.id, i - 1) },
      { label: 'Move down', icon: 'chevronDown', disabled: i === smarts.length - 1, run: () => app.moveSmart(f.id, i + 1) },
      { separator: true },
      { label: 'Delete smart folder', icon: 'delete', run: () => app.deleteSmart(f.id) }
    ])
  }

  // ---- watched folders: unread counts until the folder is opened
  const watched = $derived(watchUi.folders)

  function openWatched(w: WatchedFolder, e?: MouseEvent) {
    watchUi.markRead(w.id)
    go(w.path, e)
  }

  function watchMenu(e: MouseEvent, w: WatchedFolder) {
    e.preventDefault()
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Open', icon: 'open', run: () => openWatched(w) },
      { label: 'Open in new tab', icon: 'plus', run: () => { watchUi.markRead(w.id); app.active.openTab(w.path) } },
      { separator: true },
      { label: 'Mark as read', icon: 'check', disabled: !watchUi.unread[w.id], run: () => watchUi.markRead(w.id) },
      { label: 'Watch settings…', icon: 'settings', run: () => void watchUi.watch(w.path) },
      { label: 'Stop watching', icon: 'close', run: () => watchUi.stop(w.id) }
    ])
  }

  function driveMenu(e: MouseEvent, d: { root: string; kind: string }) {
    e.preventDefault()
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Open in new tab', icon: 'plus', run: () => app.active.openTab(d.root) },
      ...(app.dual ? [{ label: 'Open in other pane', icon: 'dualPane', run: () => app.other.navigate(d.root) }] : []),
      { separator: true },
      { label: 'Map network drive…', icon: 'network', run: () => void net.mapDrive() },
      ...(d.kind === 'network' ? [{ label: 'Disconnect', icon: 'close', run: () => void net.unmapDrive(d.root) }] : []),
      { separator: true },
      { label: 'Properties', icon: 'info', run: () => dialogs.properties?.([d.root]) },
      moreOptionsItem(app.active, [d.root])
    ])
  }

  function personMenu(e: MouseEvent, user: string) {
    e.preventDefault()
    app.openMenu(e.clientX, e.clientY, [
      { label: 'Message…', icon: 'at', run: () => dialogs.person?.(user) },
      { label: 'Send files…', icon: 'send', run: () => dialogs.person?.(user, 'files') },
      { label: 'Open Inbox', icon: 'inbox', run: () => app.active.navigate(VIRTUAL.inbox) }
    ])
  }

  function over(e: DragEvent, key: string) {
    e.preventDefault()
    dropKey = key
    if (e.dataTransfer) e.dataTransfer.dropEffect = key.startsWith('person:') ? 'copy' : e.shiftKey ? 'move' : 'copy'
  }

  async function dropOn(e: DragEvent, target: string) {
    e.preventDefault()
    e.stopPropagation()
    dropKey = ''
    const paths = dropPaths(e)
    if (!paths.length) return
    if (target.startsWith('person:')) return dialogs.share?.([target.slice(7)], paths)
    await app.transfer(dropOp(e, paths, target), paths, target)
  }
</script>

{#if s.sidebarCollapsed}
  <aside class="rail" aria-label="Sidebar (collapsed)">
    <button class="rbtn" title="Show sidebar (Ctrl+Shift+B)" aria-label="Show sidebar" onclick={() => app.updateSettings({ sidebarCollapsed: false })}><Icon name="sidebar" /></button>
    <button class="rbtn" class:on={here === VIRTUAL.home} title="Home" aria-label="Home" onclick={() => go(VIRTUAL.home)}><Icon name="home" /></button>
    <button class="rbtn" class:on={here === VIRTUAL.inbox} title="Inbox" aria-label="Inbox" onclick={() => go(VIRTUAL.inbox)}>
      <Icon name="inbox" />{#if app.unseenInbox}<span class="rdot"></span>{/if}
    </button>
    <button class="rbtn" class:on={here === VIRTUAL.activity} title="Activity" aria-label="Activity" onclick={() => go(VIRTUAL.activity)}><Icon name="activity" /></button>
    <button class="rbtn" class:on={here.startsWith(VIRTUAL.network)} title="Network" aria-label="Network" onclick={() => go(VIRTUAL.network)} oncontextmenu={netMenu}><Icon name="network" /></button>
    <span class="rgrow"></span>
    <button class="rbtn" title="Settings (Ctrl+,)" aria-label="Settings" onclick={() => dialogs.settings?.()}><Icon name="settings" /></button>
  </aside>
{:else}
<aside class="sidebar" style:width={`${s.sidebarWidth}px`}>
  <div class="top">
    <button class="collapse" title="Hide sidebar (Ctrl+Shift+B)" aria-label="Hide sidebar" onclick={() => app.updateSettings({ sidebarCollapsed: true })}><Icon name="chevronLeft" size={14} /></button>
    <button class="row" class:on={here === VIRTUAL.home} onclick={() => go(VIRTUAL.home)}><Icon name="home" /><span>Home</span></button>
    <button class="row" class:on={here === VIRTUAL.inbox} onclick={() => go(VIRTUAL.inbox)}>
      <Icon name="inbox" /><span>Inbox</span>
      {#if app.unseenInbox}<span class="badge">{app.unseenInbox}</span>{/if}
    </button>
    <button class="row" class:on={here === VIRTUAL.activity} onclick={() => go(VIRTUAL.activity)}><Icon name="activity" /><span>Activity</span></button>
  </div>
  <!-- a middle-click must open a tab, not start Chromium's autoscroll (which swallows the click) -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="scroll" onmousedown={(e) => e.button === 1 && e.preventDefault()}>
    <div class="head">Quick access</div>
    {#each special as sp (sp.path)}
      <button class="row" class:on={here === sp.path.toLowerCase()} class:drop={dropKey === sp.path} onclick={(e) => go(sp.path, e)} onauxclick={(e) => e.button === 1 && go(sp.path, e)}
        ondragover={(e) => over(e, sp.path)} ondragleave={() => (dropKey = '')} ondrop={(e) => dropOn(e, sp.path)}>
        <Icon name={sp.icon} /><span>{sp.label}</span>
      </button>
    {/each}
    {#each s.pinned.filter((p) => !special.some((x) => x.path?.toLowerCase() === p.toLowerCase())) as p (p)}
      <button class="row" class:on={here === p.toLowerCase()} class:drop={dropKey === p} title={p} onclick={(e) => go(p, e)} onauxclick={(e) => e.button === 1 && go(p, e)} oncontextmenu={(e) => pinMenu(e, p)}
        ondragover={(e) => over(e, p)} ondragleave={() => (dropKey = '')} ondrop={(e) => dropOn(e, p)}>
        <span class="folder"><Icon name="folder" /></span><span class="ellipsis">{basename(p) || p}</span><Icon name="pin" size={12} cls="pin" />
      </button>
    {/each}

    <div class="head">Smart folders</div>
    {#each smarts as f, i (f.id)}
      <button class="row" class:on={hereSmart === f.id} class:dropline={smartDrop === f.id} draggable="true"
        title={`${f.q}${f.content ? ` · containing “${f.content}”` : ''}\n${f.root ? `in ${f.root}` : 'Everywhere'}`}
        onclick={(e) => void app.openSmart(f, { newTab: e.ctrlKey })} onauxclick={(e) => e.button === 1 && void app.openSmart(f, { newTab: true })} oncontextmenu={(e) => smartMenu(e, f, i)}
        ondragstart={(e) => { e.dataTransfer?.setData(SMART_DRAG, f.id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move' }}
        ondragover={(e) => { if (e.dataTransfer?.types.includes(SMART_DRAG)) { e.preventDefault(); smartDrop = f.id } }}
        ondragleave={() => (smartDrop = '')}
        ondrop={(e) => { const id = e.dataTransfer?.getData(SMART_DRAG); smartDrop = ''; if (id) { e.preventDefault(); e.stopPropagation(); app.moveSmart(id, i) } }}>
        <Icon name="search" /><span class="ellipsis">{f.name}</span>
      </button>
    {/each}
    {#if suggestions.length}
      <div class="chips">
        {#each suggestions as sg (sg.q)}
          <button class="chip" title={`Add a smart folder for ${app.active?.searchRoot ? 'this folder' : 'everywhere'}: ${sg.q}`} onclick={() => app.addSmartSuggestion(sg)}><Icon name="plus" size={12} />{sg.name}</button>
        {/each}
      </div>
    {/if}

    {#if watched.length}
      <div class="head">Watched folders</div>
      {#each watched as w (w.id)}
        {@const st = watchUi.statusOf(w.id)}
        <button class="row watched" class:on={here === w.path.toLowerCase()} class:dim={!!st?.error} class:drop={dropKey === w.path}
          title={`${w.path}${st?.error ? `\nCan't read the folder: ${st.error}` : ''}${st?.limited ? '\nOnly the first 20,000 items are compared' : ''}`}
          onclick={(e) => openWatched(w, e)} onauxclick={(e) => e.button === 1 && openWatched(w, e)} oncontextmenu={(e) => watchMenu(e, w)}
          ondragover={(e) => over(e, w.path)} ondragleave={() => (dropKey = '')} ondrop={(e) => dropOn(e, w.path)}>
          <Icon name="eye" /><span class="ellipsis">{basename(w.path) || w.path}</span>
          {#if watchUi.unread[w.id]}<span class="badge" aria-label={`${watchUi.unread[w.id]} unread`}>{watchUi.unread[w.id] > 999 ? '999+' : watchUi.unread[w.id]}</span>{/if}
        </button>
      {/each}
    {/if}

    {#if s.workspaces.length}
      <div class="head">Workspaces</div>
      {#each s.workspaces as ws (ws.id)}
        <button class="row" onclick={() => app.openWorkspace(ws)} oncontextmenu={(e) => { e.preventDefault(); app.openMenu(e.clientX, e.clientY, [{ label: 'Delete workspace', icon: 'delete', run: () => app.updateSettings({ workspaces: s.workspaces.filter((w) => w.id !== ws.id) }) }]) }}>
          <Icon name="workspace" /><span class="ellipsis">{ws.name}</span>
        </button>
      {/each}
    {/if}

    <div class="head pc-head">
      <span>This PC</span>
      <button class="mini" title="Map network drive" aria-label="Map network drive" onclick={() => void net.mapDrive()}><Icon name="plus" size={14} /></button>
    </div>
    {#each app.drives as d (d.root)}
      {@const used = d.total ? 1 - d.free / d.total : 0}
      <button class="row drive" class:on={here.startsWith(d.root.toLowerCase()) && here.length <= 3} class:drop={dropKey === d.root} class:dim={!d.ready}
        title={`${d.remote ?? d.root}${d.ready ? `\n${fmtSize(d.free)} free of ${fmtSize(d.total)}` : '\nNot available'}`}
        onclick={(e) => go(d.root, e)} onauxclick={(e) => e.button === 1 && go(d.root, e)} oncontextmenu={(e) => driveMenu(e, d)}
        ondragover={(e) => d.ready && over(e, d.root)} ondragleave={() => (dropKey = '')} ondrop={(e) => dropOn(e, d.root)}>
        <Icon name={driveIcon(d.kind, d.root)} />
        <span class="dl">
          <span class="ellipsis">{d.label || (d.kind === 'network' ? (d.remote ?? '').split('\\').filter(Boolean).pop() ?? 'Network' : 'Local Disk')} ({d.root.slice(0, 2)})</span>
          {#if d.ready && d.total}
            <span class="cap"><span class="fill" class:full={used > 0.9} style:width={`${Math.round(used * 100)}%`}></span></span>
            <span class="free" class:low={used > 0.9}>{fmtSize(d.free)} free of {fmtSize(d.total)}</span>
          {:else}
            <span class="free">{d.ready ? '' : 'Not connected'}</span>
          {/if}
        </span>
      </button>
    {/each}
    <button class="row" class:on={here === VIRTUAL.recycle} onclick={() => go(VIRTUAL.recycle)}><Icon name="trash" /><span>Recycle Bin</span></button>

    <div class="netnode" role="group" aria-label="Network">
      <div class="row nethead" class:on={here === VIRTUAL.network}>
        <button class="twist" aria-expanded={netOpen} aria-label={netOpen ? 'Collapse Network' : 'Expand Network'} title={netOpen ? 'Collapse' : 'Show computers and saved places'} onclick={() => net.setExpanded(!netOpen)}>
          <Icon name={netOpen ? 'chevronDown' : 'chevronRight'} size={12} />
        </button>
        <button class="netlabel" onclick={(e) => go(VIRTUAL.network, e)} onauxclick={(e) => e.button === 1 && go(VIRTUAL.network, e)} oncontextmenu={netMenu}>
          <Icon name="network" /><span>Network</span>
        </button>
        {#if netOpen}
          <button class="mini" title="Add a network place" aria-label="Add a network place" onclick={() => void net.addPlace()}><Icon name="plus" size={14} /></button>
          <button class="mini" class:spinning={net.busy > 0} title="Look for computers again" aria-label="Refresh network" disabled={net.busy > 0} onclick={() => net.scan(true)}><Icon name="refresh" size={14} /></button>
        {/if}
      </div>
      {#if netOpen}
        {#each net.places as p (p.id)}
          {@const a = placeTarget(p)}
          <button class="row sub" class:on={a ? (a.kind === 'server' ? hereHost === a.host.toUpperCase() : here === a.unc.toLowerCase()) : false} class:drop={dropKey === p.path} title={p.path}
            onclick={(e) => openPlace(p, e)} onauxclick={(e) => e.button === 1 && openPlace(p, e)} oncontextmenu={(e) => placeMenu(e, p)}
            ondragover={(e) => a && a.kind !== 'server' && over(e, p.path)} ondragleave={() => (dropKey = '')} ondrop={(e) => a && a.kind !== 'server' && dropOn(e, a.unc)}>
            {#if a?.kind === 'server'}<Icon name="computer" />{:else}<span class="folder"><Icon name="folder" /></span>{/if}
            <span class="ellipsis">{p.name || p.path}</span>
          </button>
        {/each}
        {#each net.computers.slice(0, NET_MAX) as c (c.key)}
          <button class="row sub" class:on={hereHost === c.name.toUpperCase()} title={`\\\\${c.name}${c.self ? ' (this PC)' : ''}`}
            onclick={(e) => go(networkHostPath(c.name), e)} onauxclick={(e) => e.button === 1 && go(networkHostPath(c.name), e)} oncontextmenu={(e) => computerMenu(e, c.name)}>
            <Icon name="computer" /><span class="ellipsis">{c.name}</span>
          </button>
        {/each}
        {#if net.computers.length > NET_MAX}
          <button class="row sub more" onclick={() => go(VIRTUAL.network)}><span class="ellipsis">All {net.computers.length} computers…</span></button>
        {/if}
        {#if net.busy && !net.computers.length}
          <div class="empty caption">Looking for computers…</div>
        {:else if !net.computers.length && !net.places.length}
          <div class="empty caption">No computers found. <button class="link" onclick={() => void net.addPlace()}>Add a network place</button></div>
        {/if}
      {/if}
    </div>

    <div class="head people-head">
      <span>People</span>
      {#if app.lanStatus && !app.lanStatus.ready}
        <button class="link" onclick={() => dialogs.settings?.('sharing')} title={app.lanStatus.reason}>Set up</button>
      {/if}
    </div>
    {#if !online.length && !offline.length}
      <div class="empty caption">{app.lanStatus?.ready ? 'No one else is running Hopper on the network yet.' : 'Sharing is not set up on this PC.'}</div>
    {/if}
    {#each online as p (p.id)}
      <button class="row person" class:drop={dropKey === `person:${p.user}`} title={`${p.displayName} · ${p.host}\nDrop files here to send`}
        onclick={() => dialogs.person?.(p.user)} oncontextmenu={(e) => personMenu(e, p.user)}
        ondragover={(e) => over(e, `person:${p.user}`)} ondragleave={() => (dropKey = '')} ondrop={(e) => dropOn(e, `person:${p.user}`)}>
        <span class="avatar" style:background={personColor(p.user)}>{initials(p.displayName)}<span class="presence {p.status}"></span></span>
        <span class="ellipsis">{p.displayName}</span>
      </button>
    {/each}
    {#each offline.slice(0, 20) as p (p.id)}
      <button class="row person dim" title={`${p.displayName} is offline — files go to the server inbox`} onclick={() => dialogs.person?.(p.user)}
        ondragover={(e) => over(e, `person:${p.user}`)} ondragleave={() => (dropKey = '')} ondrop={(e) => dropOn(e, `person:${p.user}`)}>
        <span class="avatar" style:background={personColor(p.user)}>{initials(p.displayName)}<span class="presence offline"></span></span>
        <span class="ellipsis">{p.displayName}</span>
      </button>
    {/each}
  </div>
  <div class="foot">
    <button class="btn subtle sm" onclick={() => dialogs.settings?.()} title="Settings (Ctrl+,)"><Icon name="settings" /> Settings</button>
  </div>
</aside>
{/if}

<style>
  .rail {
    flex: none;
    width: 48px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 0 4px 0 8px;
  }
  .rbtn {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    color: var(--text);
    display: grid;
    place-items: center;
    position: relative;
  }
  .rbtn:hover,
  .rbtn.on {
    background: var(--hover);
  }
  .rdot {
    position: absolute;
    top: 7px;
    right: 7px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
  }
  .rgrow {
    flex: 1;
  }
  .top {
    position: relative;
  }
  .collapse {
    position: absolute;
    right: 6px;
    top: 6px;
    z-index: 1;
    width: 22px;
    height: 22px;
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    color: var(--text-3);
    display: grid;
    place-items: center;
    opacity: 0;
  }
  .sidebar:hover .collapse,
  .collapse:focus-visible {
    opacity: 1;
  }
  .collapse:hover {
    background: var(--hover);
    color: var(--text);
  }

  .sidebar {
    flex: none;
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0 4px 0 8px;
  }
  .top {
    flex: none;
    padding-right: 2px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--divider);
    margin-bottom: 2px;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding-right: 2px;
  }
  .head {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-2);
    padding: 14px 12px 4px;
    display: flex;
    align-items: center;
  }
  .people-head span,
  .pc-head span {
    flex: 1;
  }
  .netnode {
    margin-top: 2px;
  }
  .nethead {
    gap: 2px;
    padding: 0 4px 0 0;
  }
  .nethead > .twist,
  .pc-head > .mini,
  .nethead > .mini {
    flex: none;
    width: 22px;
    height: 22px;
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    color: var(--text-2);
    display: grid;
    place-items: center;
  }
  .nethead > .twist {
    margin-left: -4px;
    width: 18px;
  }
  .nethead > .mini {
    opacity: 0;
  }
  .nethead:hover > .mini,
  .nethead > .mini:focus-visible,
  .nethead > .mini.spinning {
    opacity: 1;
  }
  .nethead > .twist:hover,
  .nethead > .mini:hover:not(:disabled) {
    background: var(--press);
    color: var(--text);
  }
  .mini.spinning :global(svg) {
    animation: netspin 0.9s linear infinite;
  }
  @keyframes netspin {
    to {
      transform: rotate(360deg);
    }
  }
  .netlabel {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 0 0 2px;
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
  }
  .netlabel span {
    flex: 1;
    min-width: 0;
  }
  .row.sub {
    height: 30px;
    padding-left: 34px;
  }
  .row.more {
    color: var(--text-2);
    font-size: 12px;
  }
  .link {
    border: 0;
    background: none;
    color: var(--accent);
    font-size: 12px;
    padding: 0;
    cursor: pointer;
  }
  .row {
    width: 100%;
    height: 34px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    text-align: left;
    position: relative;
    color: var(--text);
  }
  .row:hover {
    background: var(--hover);
  }
  .row.dropline {
    box-shadow: inset 0 2px 0 var(--accent);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 2px 8px 4px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 8px;
    border: 1px dashed var(--stroke-strong);
    border-radius: 12px;
    background: transparent;
    color: var(--text-2);
    font-size: 12px;
  }
  .chip:hover {
    background: var(--hover);
    color: var(--text);
  }
  .row:active {
    background: var(--press);
  }
  .row.on {
    background: var(--hover);
  }
  .row.on::before {
    content: '';
    position: absolute;
    left: 0;
    top: 9px;
    bottom: 9px;
    width: 3px;
    border-radius: 2px;
    background: var(--accent);
  }
  .row.drop {
    background: var(--sel);
    outline: 1px solid var(--accent);
  }
  .row > span:not(.badge):not(.avatar):not(.folder) {
    flex: 1;
    min-width: 0;
  }
  .row :global(.pin) {
    opacity: 0;
    color: var(--text-3);
  }
  .row:hover :global(.pin) {
    opacity: 1;
  }
  .folder {
    color: #e8a33d;
    flex: none !important;
    display: flex;
  }
  .drive {
    height: 58px;
  }
  .free {
    font-size: 11px;
    line-height: 14px;
    color: var(--text-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .free.low {
    color: var(--bad);
  }
  .dl {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .cap {
    height: 4px;
    border-radius: 2px;
    background: var(--stroke-2);
    overflow: hidden;
    width: 100%;
  }
  .fill {
    display: block;
    height: 100%;
    background: var(--accent);
    border-radius: 2px;
  }
  .fill.full {
    background: var(--bad);
  }
  .dim {
    opacity: 0.6;
  }
  .avatar {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    flex: none;
    display: grid;
    place-items: center;
    color: white;
    font-size: 10px;
    font-weight: 600;
    position: relative;
  }
  .presence {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 2px solid var(--bg-solid);
    background: #6ccb5f;
  }
  .presence.busy {
    background: #e74856;
  }
  .presence.away {
    background: #fce100;
  }
  .presence.offline {
    background: #8a8a8a;
  }
  .empty {
    padding: 4px 12px 8px;
  }
  .foot {
    padding: 6px 4px 0;
  }
</style>
