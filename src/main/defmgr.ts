// @ts-nocheck
// Per-user "open folders with this app" registration.
//
// Windows has no supported API for replacing File Explorer as the default file
// manager, so this does what every alternative file manager does: it registers
// per-user shell verbs under HKCU\Software\Classes for real filesystem folders
// (Directory), drives (Drive) and network computers (NetServer), plus an optional
// background verb, snapshots whatever was there before, and can restore it exactly.
//
// Win+R runs the class's default verb inside explorer.exe: Drive for `X:\`, Directory for a folder,
// `\\server\share` and anything below it, NetServer for a bare `\\server`. A class with no verb of
// ours falls back to Folder, which is File Explorer.
//
// Deliberately NOT touched:
//   - Folder (special/virtual folders: This PC, Recycle Bin, Control Panel)
//   - the common file dialogs
//
// Win+E is taken over too while Hopper owns folders: Explorer runs the
// `opennewwindow` verb of the {52205fd8-…} shell object for Win+E, and a
// per-user command for that verb (with an empty DelegateExecute) wins over
// Explorer's own. Revert removes it again.
//   - any UserChoice hash (those are protected by Windows on purpose)
//
// Everything here is per-user (no elevation) and never claims to be a
// Windows-wide "default"; the UI reports exactly what is registered.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const VERB = 'Hopper';
// Win+E (and Explorer's "open new window") target. Same id on Windows 10 and 11.
const WINE_CLSID = '{52205fd8-5dfb-447d-801a-d0b52f2e83e1}';
const APP_NAME = 'Hopper';

function reg(args, timeout = 8000) {
  return new Promise(resolve => {
    execFile('reg.exe', args, { windowsHide: true, timeout, maxBuffer: 1024 * 1024 },
      (error, stdout, stderr) => resolve({
        // no exit code (timed out, could not start) is a failure, not a success
        code: error ? (typeof error.code === 'number' ? error.code : -1) : 0,
        out: String(stdout || '') + String(stderr || '')
      }));
  });
}

/** Does the key itself exist? */
async function keyExists(key) {
  const r = await reg(['query', key]);
  if (r.code < 0) throw new Error(`Windows did not answer when asked for ${key}`);
  return r.code === 0;
}

let qseq = 0;

/**
 * The text of `reg export`, or null when the key is not there. The export goes through a temp file, and
 * now and then Windows cannot write it ("Unable to write to the file", about 1 in 250 on a busy PC).
 * That says nothing about the key, so it is tried again, and never reported as a missing value.
 */
async function exportKey(key) {
  let why = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt) await new Promise(r => setTimeout(r, attempt * 100));
    const file = path.join(os.tmpdir(), `hopper-q${process.pid}-${qseq++}.reg`);
    try {
      const r = await reg(['export', key, file, '/y'], 10000);
      if (r.code === 0) return fs.readFileSync(file, 'utf16le');
      why = r.out.trim();
      if (!await keyExists(key)) return null;
    } catch (e) { why = String(e?.message ?? e); }
    finally { try { fs.unlinkSync(file); } catch { /* best effort */ } }
  }
  throw new Error(`Could not read ${key} from the registry. ${why}`);
}

/**
 * Read a key's default value. Uses `reg export` (UTF-16LE file) instead of
 * `reg query`, because reg.exe prints piped output in the console's ANSI/OEM
 * code page, which mangles any non-ASCII character in paths or labels — that
 * would break exact ownership comparisons for installs under e.g. C:\Users\José.
 * Returns { exists, value } where `exists` means the default value is present.
 */
async function query(key) {
  const text = await exportKey(key);
  if (text === null) return { exists: false, value: null };
  // The export is recursive: only the first section is this key, the rest are its subkeys.
  let sections = 0;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('[') && ++sections > 1) break;
    // `@="data"` with \" and \\ escapes (verified against reg export output)
    const m = line.match(/^@="((?:[^"\\]|\\.)*)"\s*$/);
    if (m) return { exists: true, value: m[1].replace(/\\([\\"])/g, '$1') };
  }
  return { exists: false, value: null };
}

/**
 * Write a value via `reg add` (never `reg import`): writing through reg.exe is
 * reliable on locked-down machines where regedit's import engine silently
 * no-ops, and it needs no temp .reg file or encoding steps.
 */
async function setValue(key, data, name = null) {
  const args = ['add', key];
  if (name) args.push('/v', name); else args.push('/ve');
  args.push('/t', 'REG_SZ', '/d', String(data), '/f');
  const r = await reg(args);
  return { ok: r.code === 0 || /The operation completed successfully/i.test(r.out), out: r.out };
}

async function mustSet(key, data, name = null) {
  const r = await setValue(key, data, name);
  if (!r.ok) throw new Error(r.out.trim() || `registry write failed: ${key}`);
}

async function deleteKey(key) {
  const r = await reg(['delete', key, '/f']);
  return r.code === 0 || /unable to find/i.test(r.out);
}

async function deleteValue(key) {
  const r = await reg(['delete', key, '/ve', '/f']);
  return r.code === 0 || /unable to find/i.test(r.out);
}

/** Delete a key that holds neither values nor subkeys (reg query then prints nothing). */
async function deleteIfEmpty(key) {
  const r = await reg(['query', key]);
  if (r.code === 0 && !r.out.trim()) await deleteKey(key);
}

/** Is this value set, and to something other than ours? */
const foreign = (q, ours) => q.exists && !!q.value && q.value !== ours;

/** Ask the shell to re-read associations (SHChangeNotify via PowerShell, best effort). */
function notifyShell() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const script = 'Add-Type -Name N -Namespace W -MemberDefinition \'[DllImport("shell32.dll")] public static extern void SHChangeNotify(int f, int u, IntPtr a, IntPtr b);\'; [W.N]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)';
  return new Promise(resolve => {
    execFile('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: 20000 },
      err => resolve(!err));
  });
}

class FolderAssociation {
  /**
   * @param {{exePath:string, isPackaged:boolean, getBackup:()=>any, setBackup:(b:any)=>void}} opts
   */
  constructor(opts) {
    this.exePath = opts.exePath;
    this.isPackaged = !!opts.isPackaged;
    this.getBackup = opts.getBackup;
    this.setBackup = opts.setBackup;
    this.notify = opts.notify || notifyShell;
    // Overridable so the test harness can point at a sandbox key.
    const classes = opts.classesKey || 'HKCU\\Software\\Classes';
    this.keys = {
      directory: `${classes}\\Directory\\shell`,
      drive: `${classes}\\Drive\\shell`,
      server: `${classes}\\NetServer\\shell`,
      background: `${classes}\\Directory\\Background\\shell`
    };
    this.winEClsid = `${classes}\\CLSID\\${WINE_CLSID}`;
    this.winEVerb = `${this.winEClsid}\\shell\\opennewwindow`;
    this.appPaths = opts.appPathsKey || 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths';
  }

  /** The classes whose default verb is Hopper while it owns folders. */
  get owned() { return [this.keys.directory, this.keys.drive, this.keys.server]; }

  expectedCommand(arg = '%1') {
    return `"${this.exePath}" --open "${arg}"`;
  }

  winECommand() { return `"${this.exePath}"`; }

  /**
   * Point Win+E at Hopper. Remembers whether the per-user CLSID key existed so
   * revert can remove exactly what was added.
   */
  async applyWinE() {
    const b = this.getBackup();
    if (b && b.winE === undefined) {
      this.setBackup({ ...b, winE: { clsidExisted: await keyExists(this.winEClsid) } });
    }
    await mustSet(`${this.winEVerb}\\command`, this.winECommand());
    await mustSet(`${this.winEVerb}\\command`, '', 'DelegateExecute');
  }

  /**
   * Startup repair: a PC set as default by an older Hopper gets Win+E and network computers
   * without a re-toggle. A NetServer default that belongs to another app is left alone.
   */
  async ensureComplete() {
    if (process.platform !== 'win32' || !this.isPackaged || !this.getBackup()) return false;
    const st = await this.status();
    if (st.state !== 'set') return false;
    let changed = false;
    if (!st.parts.winE) { await this.applyWinE(); changed = true; }
    if (!st.parts.server) {
      const [def, open] = await Promise.all([query(this.keys.server), query(`${this.keys.server}\\open\\command`)]);
      if (!foreign(def, VERB) && !foreign(open, this.expectedCommand())) {
        await this.snapshotServer();
        await this.own(this.keys.server);
        await this.notify();
        changed = true;
      }
    }
    return changed;
  }

  async revertWinE(winE) {
    const cmd = await query(`${this.winEVerb}\\command`);
    if (cmd.exists && cmd.value !== this.winECommand()) return; // someone else's now
    if (winE && winE.clsidExisted === false) await deleteKey(this.winEClsid);
    else await deleteKey(this.winEVerb);
  }

  /** What a class's default verb and `open` command were before Hopper touched them. */
  async snapshotOf(key) {
    const items = [];
    for (const sub of ['', '\\open\\command']) {
      const full = `${key}${sub}`;
      const q = await query(full);
      // Remember whether the `open` verb key itself existed, so revert can
      // remove the whole subtree we created instead of leaving an empty
      // command key behind that wins over the machine default.
      const parent = sub ? `${key}\\open` : null;
      const parentExisted = parent ? await keyExists(parent) : undefined;
      items.push({ key: full, existed: q.exists, data: q.value, parentKey: parent, parentExisted });
    }
    return items;
  }

  /**
   * Up to 2.10.4 a class without a default of its own was snapshotted with the label of its first
   * subkey ("Open with X"). A real default names a verb, so anything else is not put back.
   */
  async couldBeOriginal(item) {
    const verb = String(item.data || '').split(',')[0].trim();
    if (item.parentKey || !verb || verb.toLowerCase() === 'none') return true;
    const cls = item.key.split('\\').slice(-2).join('\\');
    return await keyExists(`${item.key}\\${verb}`) || await keyExists(`HKCR\\${cls}\\${verb}`);
  }

  /** Snapshots taken before NetServer was registered get its original values added. */
  async snapshotServer() {
    const b = this.getBackup();
    if (!b?.items || b.items.some(i => i.key === this.keys.server)) return;
    this.setBackup({ ...b, items: [...b.items, ...await this.snapshotOf(this.keys.server)] });
  }

  /** "Open in Hopper" on one class. */
  async addVerb(base, command) {
    const menu = `Open in ${APP_NAME}`;
    await mustSet(this.verbKey(base), menu);
    await mustSet(this.verbKey(base), menu, 'MUIVerb');
    await mustSet(this.verbKey(base), this.exePath, 'Icon');
    await mustSet(this.verbCommandKey(base), command);
  }

  /**
   * Make our verb the class's default and also own the conventional "open" verb,
   * since some launchers ask for `open` explicitly.
   */
  async own(base) {
    await this.addVerb(base, this.expectedCommand());
    await mustSet(base, VERB);
    await mustSet(`${base}\\open\\command`, this.expectedCommand());
  }

  verbKey(base) { return `${base}\\${VERB}`; }
  verbCommandKey(base) { return `${base}\\${VERB}\\command`; }

  /** What is registered right now, and who effectively opens a folder today. */
  async status() {
    if (process.platform !== 'win32') {
      return { supported: false, state: 'unsupported', label: 'Windows only' };
    }
    const [srvVerb, srvDef, dirVerb, dirDef, dirOpen, drvVerb, drvDef, effective] = await Promise.all([
      query(this.verbCommandKey(this.keys.server)),
      query(this.keys.server),
      query(this.verbCommandKey(this.keys.directory)),
      query(this.keys.directory),
      query(`${this.keys.directory}\\open\\command`),
      query(this.verbCommandKey(this.keys.drive)),
      query(this.keys.drive),
      query('HKCR\\Directory\\shell\\open\\command')
    ]);

    const ours = this.expectedCommand();
    const dirOk = dirVerb.exists && dirVerb.value === ours && dirDef.value === VERB;
    const drvOk = drvVerb.exists && drvVerb.value === ours && drvDef.value === VERB;
    const openOwned = !dirOpen.exists || dirOpen.value === ours;
    const active = dirOk && drvOk && openOwned;

    let owner = 'windows';
    const eff = (effective.value || '').toLowerCase();
    if (!eff) owner = 'unknown';
    else if (eff === ours.toLowerCase()) owner = 'us';
    else if (eff.includes('explorer.exe')) owner = 'windows';
    else owner = 'other';

    const state = active ? 'set' : (owner === 'other' ? 'other' : 'not-set');
    return {
      supported: true,
      state,
      label: state === 'set'
        ? 'Folders and drives open in Hopper'
        : state === 'other'
          ? 'Another app currently opens folders'
          : 'Windows Explorer opens folders',
      parts: {
        directory: dirOk,
        drive: drvOk,
        server: srvVerb.value === ours && srvDef.value === VERB,
        background: !!(await query(this.verbCommandKey(this.keys.background))).exists,
        winE: (await query(`${this.winEVerb}\\command`)).value === this.winECommand()
      },
      effectiveCommand: effective.value || '',
      owner,
      backup: !!this.getBackup(),
      packaged: this.isPackaged,
      exe: this.exePath
    };
  }

  /** Register verbs, remember what was there, point folder/drive "open" at us. */
  async apply() {
    if (process.platform !== 'win32') throw new Error('Only Windows supports folder registration');
    if (!this.isPackaged) throw new Error('Run the installed build — a dev build cannot own folders');

    // Snapshot the original values once, so revert restores the true original
    // even across repeated toggles.
    if (!this.getBackup()) {
      const items = [];
      for (const key of this.owned) items.push(...await this.snapshotOf(key));
      this.setBackup({ at: Date.now(), exe: this.exePath, items, winE: { clsidExisted: await keyExists(this.winEClsid) } });
    }
    await this.snapshotServer();

    for (const base of this.owned) await this.own(base);
    await this.addVerb(this.keys.background, this.expectedCommand('%V'));

    // ShellExecute("Hopper.exe") discovery.
    const appPathKey = `${this.appPaths}\\${path.basename(this.exePath)}`;
    await mustSet(appPathKey, this.exePath);
    await mustSet(appPathKey, path.dirname(this.exePath), 'Path');

    await this.applyWinE();

    await this.notify();
    return this.status();
  }

  /** Restore the snapshot, but only where the value still points at us. */
  async revert() {
    if (process.platform !== 'win32') throw new Error('Only Windows supports folder registration');
    if (!this.isPackaged) throw new Error('Run the installed build — a dev build cannot own folders');
    const snapshot = this.getBackup();
    const ours = [this.expectedCommand('%1'), this.expectedCommand('%V')];
    // We may have written either a command string or the verb name itself
    // (the `shell` default value is the verb id, not a command).
    const isOursValue = v => ours.includes(v) || v === VERB;
    const skipped = [];

    if (snapshot?.items) {
      for (const item of snapshot.items) {
        const cur = await query(item.key);
        const isOurs = cur.exists && isOursValue(cur.value);
        if (cur.exists && !isOurs) {
          // Someone changed it after us — do not clobber their choice.
          skipped.push({ key: item.key, data: cur.value });
          continue;
        }
        if (!item.existed || !await this.couldBeOriginal(item)) {
          await deleteValue(item.key);
          if (item.parentKey && item.parentExisted === false) await deleteKey(item.parentKey);
        } else {
          await mustSet(item.key, item.data || '');
        }
      }
    }

    for (const base of [...this.owned, this.keys.background]) {
      await deleteKey(this.verbKey(base));
    }
    await this.revertWinE(snapshot?.winE);
    // If our `open` override survived (no snapshot), removing it reveals the
    // machine-wide default again.
    for (const base of this.owned) {
      const open = await query(`${base}\\open\\command`);
      if (open.exists && ours.includes(open.value)) await deleteKey(`${base}\\open`);
      const def = await query(base);
      if (def.exists && def.value === VERB) await deleteValue(base);
    }
    // Few PCs have a per-user NetServer key of their own: do not leave an empty one behind.
    await deleteIfEmpty(this.keys.server);
    await deleteIfEmpty(path.win32.dirname(this.keys.server));

    this.setBackup(null);
    await this.notify();
    const st = await this.status();
    st.skipped = skipped;
    return st;
  }

  /** Restore a snapshot even when it is not ours (used by tests/uninstall). */
  async restoreBackupOnly() {
    const snapshot = this.getBackup();
    if (!snapshot?.items) return false;
    for (const item of snapshot.items) {
      if (!item.existed) await deleteValue(item.key);
      else await mustSet(item.key, item.data || '');
    }
    this.setBackup(null);
    await this.notify();
    return true;
  }
}

export default { FolderAssociation, VERB, APP_NAME, query, keyExists, setValue, notifyShell };
