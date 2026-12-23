// "More options": reads the Windows shell context menu for files or a folder background and runs
// its commands, so shell extensions (7-Zip, TortoiseGit, Send to, Open with...) work from Hopper.
// The Windows menu itself is never shown: Hopper draws the items in its own menu.
// Runs on the helper's UI thread (STA with a message loop), in a helper process of its own
// (HopperShell --menu): an extension that hangs or crashes takes only that process with it.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace Hopper
{
    static class ShellMenu
    {
        [ComImport, Guid("000214E6-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IShellFolder
        {
            [PreserveSig] int ParseDisplayName(IntPtr hwnd, IntPtr pbc, [MarshalAs(UnmanagedType.LPWStr)] string name, IntPtr pchEaten, out IntPtr ppidl, IntPtr pdwAttributes);
            [PreserveSig] int EnumObjects(IntPtr hwnd, int flags, out IntPtr ppenum);
            [PreserveSig] int BindToObject(IntPtr pidl, IntPtr pbc, [In] ref Guid riid, out IntPtr ppv);
            [PreserveSig] int BindToStorage(IntPtr pidl, IntPtr pbc, [In] ref Guid riid, out IntPtr ppv);
            [PreserveSig] int CompareIDs(IntPtr lParam, IntPtr pidl1, IntPtr pidl2);
            [PreserveSig] int CreateViewObject(IntPtr hwndOwner, [In] ref Guid riid, out IntPtr ppv);
            [PreserveSig] int GetAttributesOf(uint cidl, IntPtr apidl, ref uint rgfInOut);
            [PreserveSig] int GetUIObjectOf(IntPtr hwndOwner, uint cidl, [MarshalAs(UnmanagedType.LPArray)] IntPtr[] apidl, [In] ref Guid riid, IntPtr rgfReserved, out IntPtr ppv);
            [PreserveSig] int GetDisplayNameOf(IntPtr pidl, uint flags, IntPtr pName);
            [PreserveSig] int SetNameOf(IntPtr hwnd, IntPtr pidl, [MarshalAs(UnmanagedType.LPWStr)] string name, uint flags, out IntPtr ppidlOut);
        }

        [ComImport, Guid("000214E4-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IContextMenu
        {
            [PreserveSig] int QueryContextMenu(IntPtr hmenu, uint indexMenu, uint idCmdFirst, uint idCmdLast, uint uFlags);
            [PreserveSig] int InvokeCommand(ref CMINVOKECOMMANDINFOEX pici);
            [PreserveSig] int GetCommandString(UIntPtr idCmd, uint uType, IntPtr pReserved, IntPtr pszName, uint cchMax);
        }

        [ComImport, Guid("000214F4-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IContextMenu2
        {
            [PreserveSig] int QueryContextMenu(IntPtr hmenu, uint indexMenu, uint idCmdFirst, uint idCmdLast, uint uFlags);
            [PreserveSig] int InvokeCommand(ref CMINVOKECOMMANDINFOEX pici);
            [PreserveSig] int GetCommandString(UIntPtr idCmd, uint uType, IntPtr pReserved, IntPtr pszName, uint cchMax);
            [PreserveSig] int HandleMenuMsg(uint uMsg, IntPtr wParam, IntPtr lParam);
        }

        [ComImport, Guid("BCFCE0A0-EC17-11D0-8D10-00A0C90F2719"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IContextMenu3
        {
            [PreserveSig] int QueryContextMenu(IntPtr hmenu, uint indexMenu, uint idCmdFirst, uint idCmdLast, uint uFlags);
            [PreserveSig] int InvokeCommand(ref CMINVOKECOMMANDINFOEX pici);
            [PreserveSig] int GetCommandString(UIntPtr idCmd, uint uType, IntPtr pReserved, IntPtr pszName, uint cchMax);
            [PreserveSig] int HandleMenuMsg(uint uMsg, IntPtr wParam, IntPtr lParam);
            [PreserveSig] int HandleMenuMsg2(uint uMsg, IntPtr wParam, IntPtr lParam, out IntPtr plResult);
        }

        [StructLayout(LayoutKind.Sequential)]
        struct POINT { public int X; public int Y; }

        [StructLayout(LayoutKind.Sequential)]
        struct CMINVOKECOMMANDINFOEX
        {
            public int cbSize;
            public int fMask;
            public IntPtr hwnd;
            public IntPtr lpVerb;
            public IntPtr lpParameters;
            public IntPtr lpDirectory;
            public int nShow;
            public int dwHotKey;
            public IntPtr hIcon;
            public IntPtr lpTitle;
            public IntPtr lpVerbW;
            public IntPtr lpParametersW;
            public IntPtr lpDirectoryW;
            public IntPtr lpTitleW;
            public POINT ptInvoke;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct MENUITEMINFO
        {
            public int cbSize; public uint fMask; public uint fType; public uint fState; public uint wID;
            public IntPtr hSubMenu; public IntPtr hbmpChecked; public IntPtr hbmpUnchecked; public IntPtr dwItemData;
            public IntPtr dwTypeData; public int cch; public IntPtr hbmpItem;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct MEASUREITEMSTRUCT { public uint CtlType, CtlID, itemID, itemWidth, itemHeight; public IntPtr itemData; }

        [StructLayout(LayoutKind.Sequential)]
        struct DRAWITEMSTRUCT
        {
            public uint CtlType, CtlID, itemID, itemAction, itemState;
            public IntPtr hwndItem; public IntPtr hDC; public int left, top, right, bottom; public IntPtr itemData;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct BITMAP { public int bmType, bmWidth, bmHeight, bmWidthBytes; public ushort bmPlanes, bmBitsPixel; public IntPtr bmBits; }

        [StructLayout(LayoutKind.Sequential)]
        struct BITMAPINFOHEADER
        {
            public int biSize, biWidth, biHeight; public short biPlanes, biBitCount;
            public int biCompression, biSizeImage, biXPelsPerMeter, biYPelsPerMeter, biClrUsed, biClrImportant;
        }

        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMenuItemInfoW(IntPtr hmenu, uint item, bool byPosition, ref MENUITEMINFO info);
        [DllImport("gdi32.dll")] static extern int GetObjectW(IntPtr h, int size, ref BITMAP bm);
        [DllImport("gdi32.dll")] static extern int GetDIBits(IntPtr dc, IntPtr bmp, uint start, uint lines, [Out] int[] bits, ref BITMAPINFOHEADER info, uint usage);
        [DllImport("gdi32.dll")] static extern IntPtr CreateDIBSection(IntPtr dc, ref BITMAPINFOHEADER info, uint usage, out IntPtr bits, IntPtr section, uint offset);
        [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
        [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr h);
        [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
        [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
        [DllImport("gdi32.dll")] static extern bool GdiFlush();
        [DllImport("ole32.dll")] static extern int OleFlushClipboard();

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        static extern int SHParseDisplayName(string name, IntPtr bc, out IntPtr pidl, uint sfgaoIn, out uint psfgaoOut);
        [DllImport("shell32.dll")]
        static extern int SHBindToParent(IntPtr pidl, [In] ref Guid riid, out IntPtr ppv, out IntPtr ppidlLast);
        [DllImport("shell32.dll")]
        static extern int SHGetDesktopFolder(out IntPtr ppshf);
        [DllImport("shell32.dll")]
        static extern IntPtr ILFindLastID(IntPtr pidl);

        [DllImport("user32.dll")] static extern IntPtr CreatePopupMenu();
        [DllImport("user32.dll")] static extern bool DestroyMenu(IntPtr hmenu);
        [DllImport("user32.dll")] static extern int GetMenuItemCount(IntPtr hmenu);
        [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT pt);
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, IntPtr pid);
        [DllImport("user32.dll")] static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
        [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();

        const uint CMF_NORMAL = 0x0, CMF_EXPLORE = 0x4, CMF_EXTENDEDVERBS = 0x100;
        const int CMIC_MASK_UNICODE = 0x4000, CMIC_MASK_SHIFT_DOWN = 0x10000000, CMIC_MASK_PTINVOKE = 0x20000000;
        const int SW_SHOWNORMAL = 1;
        const int WM_DRAWITEM = 0x2B, WM_MEASUREITEM = 0x2C, WM_INITMENUPOPUP = 0x117;
        const uint SWP_NOSIZE = 0x1, SWP_NOZORDER = 0x4, SWP_NOACTIVATE = 0x10;
        const uint GCS_VERBW = 4, GCS_HELPTEXTW = 5;
        const uint MIIM_STATE = 0x1, MIIM_ID = 0x2, MIIM_SUBMENU = 0x4, MIIM_DATA = 0x20, MIIM_STRING = 0x40, MIIM_BITMAP = 0x80, MIIM_FTYPE = 0x100;
        const uint MFT_SEPARATOR = 0x800, MFS_DISABLED = 0x3, MFS_CHECKED = 0x8, ODT_MENU = 1, ODA_DRAWENTIRE = 1;
        const int ERROR_CANCELLED_HR = unchecked((int)0x800704C7);
        const uint ID_FIRST = 1, ID_LAST = 0x7FFF;

        static readonly Guid IID_IShellFolder = new Guid("000214E6-0000-0000-C000-000000000046");
        static readonly Guid IID_IContextMenu = new Guid("000214E4-0000-0000-C000-000000000046");

        static string Parent(string p)
        {
            string t = p.TrimEnd('\\', '/');
            string d = null;
            try { d = Path.GetDirectoryName(t); } catch { }
            return (d ?? "").TrimEnd('\\').ToLowerInvariant();
        }

        /// <summary>Checks the request before anything touches the UI thread (runs on the caller's thread).</summary>
        public static void Validate(List<string> paths, string folder)
        {
            if (paths.Count == 0 && string.IsNullOrEmpty(folder)) throw new Exception("Nothing to show a menu for.");
            if (paths.Count > 0)
            {
                string parent = Parent(paths[0]);
                foreach (var p in paths)
                {
                    if (string.IsNullOrEmpty(p) || !(File.Exists(p) || Directory.Exists(p))) throw new Exception("Can't find " + p);
                    if (Parent(p) != parent) throw new Exception("The selected items are in different folders.");
                }
            }
            else if (!Directory.Exists(folder)) throw new Exception("Can't find " + folder);
        }

        static IntPtr Pidl(string path)
        {
            IntPtr pidl; uint attrs;
            int hr = SHParseDisplayName(path, IntPtr.Zero, out pidl, 0, out attrs);
            if (hr != 0 || pidl == IntPtr.Zero) throw new Exception("Can't find " + path + " (0x" + hr.ToString("x8") + ")");
            return pidl;
        }

        static void Release(object o) { if (o != null) { try { Marshal.ReleaseComObject(o); } catch { } } }

        /// <summary>The menu for the items (all in one folder), or for the folder's background when paths is empty.</summary>
        static IContextMenu Create(List<string> paths, string folder, IntPtr hwnd, List<IntPtr> pidls)
        {
            IntPtr ppv;
            if (paths.Count == 0)
            {
                IntPtr pidl = Pidl(folder);
                pidls.Add(pidl);
                IntPtr deskPtr;
                if (SHGetDesktopFolder(out deskPtr) != 0) throw new Exception("The Windows shell is not available.");
                var desk = (IShellFolder)Marshal.GetObjectForIUnknown(deskPtr);
                Marshal.Release(deskPtr);
                IShellFolder sf = desk;
                try
                {
                    if (Marshal.ReadInt16(pidl) != 0) // not the desktop itself
                    {
                        Guid iidSf = IID_IShellFolder;
                        IntPtr sfPtr;
                        int hr0 = desk.BindToObject(pidl, IntPtr.Zero, ref iidSf, out sfPtr);
                        if (hr0 != 0) throw new Exception("Can't open " + folder + " (0x" + hr0.ToString("x8") + ")");
                        sf = (IShellFolder)Marshal.GetObjectForIUnknown(sfPtr);
                        Marshal.Release(sfPtr);
                    }
                    Guid iid = IID_IContextMenu;
                    int hr = sf.CreateViewObject(hwnd, ref iid, out ppv);
                    if (hr != 0 || ppv == IntPtr.Zero) throw new Exception("Windows has no menu for " + folder + " (0x" + hr.ToString("x8") + ")");
                }
                finally
                {
                    if (!ReferenceEquals(sf, desk)) Release(sf);
                    Release(desk);
                }
            }
            else
            {
                foreach (var p in paths) pidls.Add(Pidl(p));
                Guid iidSf = IID_IShellFolder;
                IntPtr parentPtr, first;
                int hr0 = SHBindToParent(pidls[0], ref iidSf, out parentPtr, out first);
                if (hr0 != 0) throw new Exception("Can't open the folder of " + paths[0] + " (0x" + hr0.ToString("x8") + ")");
                var parent = (IShellFolder)Marshal.GetObjectForIUnknown(parentPtr);
                Marshal.Release(parentPtr);
                try
                {
                    var children = new IntPtr[pidls.Count];
                    children[0] = first;
                    for (int i = 1; i < pidls.Count; i++) children[i] = ILFindLastID(pidls[i]);
                    Guid iid = IID_IContextMenu;
                    int hr = parent.GetUIObjectOf(hwnd, (uint)children.Length, children, ref iid, IntPtr.Zero, out ppv);
                    if (hr != 0 || ppv == IntPtr.Zero) throw new Exception("Windows has no menu for these items (0x" + hr.ToString("x8") + ")");
                }
                finally { Release(parent); }
            }
            var cm = (IContextMenu)Marshal.GetObjectForIUnknown(ppv);
            Marshal.Release(ppv);
            return cm;
        }

        static string CommandString(IContextMenu cm, int id, uint what)
        {
            IntPtr buf = Marshal.AllocCoTaskMem(1040);
            try
            {
                Marshal.WriteInt16(buf, 0);
                if (cm.GetCommandString(new UIntPtr((uint)id), what, IntPtr.Zero, buf, 520) != 0) return "";
                return Marshal.PtrToStringUni(buf) ?? "";
            }
            catch { return ""; }
            finally { Marshal.FreeCoTaskMem(buf); }
        }

        /// <summary>One menu that was read and can still be opened further (submenus) or run.</summary>
        class Session
        {
            public long token;
            public List<string> paths;
            public string folder;
            public bool extended;
            public IContextMenu cm;
            public IContextMenu2 cm2;
            public IContextMenu3 cm3;
            public IntPtr hmenu;
            public POINT pt;
            public readonly List<IntPtr> pidls = new List<IntPtr>();
            /// <summary>submenu handle and its position in the parent menu; an item's "sub" is the index here</summary>
            public readonly List<KeyValuePair<IntPtr, int>> subs = new List<KeyValuePair<IntPtr, int>>();

            public void Free()
            {
                if (hmenu != IntPtr.Zero) DestroyMenu(hmenu);
                hmenu = IntPtr.Zero;
                cm2 = null; cm3 = null;
                Release(cm);
                cm = null;
                foreach (var p in pidls) Marshal.FreeCoTaskMem(p);
                pidls.Clear();
            }

            /// <summary>Menu messages Windows would send while showing the menu: they fill submenus and draw icons.</summary>
            public bool Send(int msg, IntPtr w, IntPtr l)
            {
                try
                {
                    IntPtr r;
                    if (cm3 != null) return cm3.HandleMenuMsg2((uint)msg, w, l, out r) == 0;
                    if (cm2 != null) return cm2.HandleMenuMsg((uint)msg, w, l) == 0;
                }
                catch { /* a broken extension must not take the menu down */ }
                return false;
            }
        }

        static NativeWindow host;
        static Session session;

        static Session Need(long token)
        {
            if (session == null || session.token != token) throw new Exception("The menu has closed. Open it again.");
            return session;
        }

        /// <summary>Crisp icons: the shell sizes menu bitmaps for the thread's DPI awareness.</summary>
        static T PerMonitor<T>(Func<T> f)
        {
            IntPtr old = IntPtr.Zero;
            try { old = SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
            try { return f(); }
            finally { if (old != IntPtr.Zero) SetThreadDpiAwarenessContext(old); }
        }

        /// <summary>Builds the menu and reads its first level. Must run on the UI thread.</summary>
        public static List<Dictionary<string, object>> Open(long token, List<string> paths, string folder, bool extended)
        {
            Close(0);
            return PerMonitor(delegate
            {
                if (host == null)
                {
                    host = new NativeWindow();
                    host.CreateHandle(new CreateParams());
                }
                var s = new Session { token = token, paths = paths, folder = folder, extended = extended };
                try
                {
                    GetCursorPos(out s.pt);
                    s.cm = Create(paths, folder, host.Handle, s.pidls);
                    s.hmenu = CreatePopupMenu();
                    uint flags = CMF_NORMAL | CMF_EXPLORE | (extended ? CMF_EXTENDEDVERBS : 0);
                    int hr = s.cm.QueryContextMenu(s.hmenu, 0, ID_FIRST, ID_LAST, flags);
                    if (hr < 0) throw new Exception("Windows could not build the menu (0x" + hr.ToString("x8") + ")");
                    s.cm3 = s.cm as IContextMenu3;
                    s.cm2 = s.cm as IContextMenu2;
                    s.Send(WM_INITMENUPOPUP, s.hmenu, IntPtr.Zero);
                    var items = Read(s, s.hmenu);
                    session = s;
                    return items;
                }
                catch { s.Free(); throw; }
            });
        }

        /// <summary>Fills and reads a submenu ("Send to", "Open with", 7-Zip ...). Windows goes on adding to some
        /// of them (Send to: network drives) after this returns: call again with <paramref name="again"/> to re-read.</summary>
        public static List<Dictionary<string, object>> Sub(long token, int index, bool again)
        {
            var s = Need(token);
            if (index < 0 || index >= s.subs.Count) throw new Exception("No such submenu.");
            return PerMonitor(delegate
            {
                var sub = s.subs[index];
                if (!again) s.Send(WM_INITMENUPOPUP, sub.Key, new IntPtr(sub.Value & 0xFFFF));
                var items = Read(s, sub.Key);
                SendTo.AddMissing(items);
                return items;
            });
        }

        /// <summary>Lets go of the menu (token 0: whichever is open).</summary>
        public static void Close(long token)
        {
            if (session == null || (token != 0 && session.token != token)) return;
            var s = session;
            session = null;
            s.Free();
        }

        /// <summary>The items of one menu level: text exactly as Windows has it (with &amp; and tab), state, verb, icon.</summary>
        static List<Dictionary<string, object>> Read(Session s, IntPtr hmenu)
        {
            var list = new List<Dictionary<string, object>>();
            int n = GetMenuItemCount(hmenu);
            for (int i = 0; i < n; i++)
            {
                var mi = new MENUITEMINFO();
                mi.cbSize = Marshal.SizeOf(typeof(MENUITEMINFO));
                mi.fMask = MIIM_FTYPE | MIIM_STATE | MIIM_ID | MIIM_SUBMENU | MIIM_BITMAP | MIIM_DATA | MIIM_STRING;
                if (!GetMenuItemInfoW(hmenu, (uint)i, true, ref mi)) continue;
                var d = new Dictionary<string, object>();
                if ((mi.fType & MFT_SEPARATOR) != 0) { d["sep"] = true; list.Add(d); continue; }
                string text = "";
                if (mi.cch > 0)
                {
                    IntPtr buf = Marshal.AllocHGlobal((mi.cch + 1) * 2);
                    try
                    {
                        var t = new MENUITEMINFO();
                        t.cbSize = mi.cbSize; t.fMask = MIIM_STRING; t.dwTypeData = buf; t.cch = mi.cch + 1;
                        if (GetMenuItemInfoW(hmenu, (uint)i, true, ref t)) text = Marshal.PtrToStringUni(buf) ?? "";
                    }
                    finally { Marshal.FreeHGlobal(buf); }
                }
                d["text"] = text;
                if ((mi.fState & MFS_DISABLED) != 0) d["disabled"] = true;
                if ((mi.fState & MFS_CHECKED) != 0) d["checked"] = true;
                if (mi.hSubMenu != IntPtr.Zero)
                {
                    int known = s.subs.FindIndex(x => x.Key == mi.hSubMenu);
                    if (known < 0) { known = s.subs.Count; s.subs.Add(new KeyValuePair<IntPtr, int>(mi.hSubMenu, i)); }
                    d["sub"] = known;
                }
                else if (mi.wID >= ID_FIRST && mi.wID <= ID_LAST)
                {
                    d["id"] = (int)mi.wID;
                    string verb = CommandString(s.cm, (int)(mi.wID - ID_FIRST), GCS_VERBW);
                    if (verb.Length > 0) d["verb"] = verb;
                    // drawn by the extension itself: its help text is the only name we can read
                    if (text.Trim().Length == 0) d["help"] = CommandString(s.cm, (int)(mi.wID - ID_FIRST), GCS_HELPTEXTW);
                }
                string icon = null;
                try { icon = Icon(s, hmenu, ref mi); } catch { }
                if (icon != null) d["icon"] = icon;
                list.Add(d);
            }
            return list;
        }

        /// <summary>The item's picture as a PNG data URL, or null.</summary>
        static string Icon(Session s, IntPtr hmenu, ref MENUITEMINFO mi)
        {
            long h = mi.hbmpItem.ToInt64();
            if (h == -1) return Drawn(s, hmenu, ref mi); // HBMMENU_CALLBACK
            if (h >= 0 && h <= 11) return null; // none, or one of the system's caption-button glyphs
            var bm = new BITMAP();
            if (GetObjectW(mi.hbmpItem, Marshal.SizeOf(typeof(BITMAP)), ref bm) == 0) return null;
            int height = Math.Abs(bm.bmHeight);
            if (bm.bmWidth < 1 || height < 1 || bm.bmWidth > 256 || height > 256) return null;
            var bi = Header(bm.bmWidth, height);
            var px = new int[bm.bmWidth * height];
            IntPtr dc = CreateCompatibleDC(IntPtr.Zero);
            try { if (GetDIBits(dc, mi.hbmpItem, 0, (uint)height, px, ref bi, 0) == 0) return null; }
            finally { DeleteDC(dc); }
            return Png(px, bm.bmWidth, height, bm.bmBitsPixel < 32);
        }

        /// <summary>An icon the extension paints itself: ask it to measure and draw into a bitmap of ours.</summary>
        static string Drawn(Session s, IntPtr hmenu, ref MENUITEMINFO mi)
        {
            if (s.cm2 == null && s.cm3 == null) return null;
            int size = Marshal.SizeOf(typeof(DRAWITEMSTRUCT));
            IntPtr mem = Marshal.AllocHGlobal(size);
            IntPtr dc = IntPtr.Zero, dib = IntPtr.Zero, old = IntPtr.Zero;
            try
            {
                var m = new MEASUREITEMSTRUCT { CtlType = ODT_MENU, itemID = mi.wID, itemData = mi.dwItemData };
                Marshal.StructureToPtr(m, mem, false);
                if (!s.Send(WM_MEASUREITEM, IntPtr.Zero, mem)) return null;
                m = (MEASUREITEMSTRUCT)Marshal.PtrToStructure(mem, typeof(MEASUREITEMSTRUCT));
                int w = (int)m.itemWidth, h = (int)m.itemHeight;
                if (w < 8 || h < 8 || w > 128 || h > 128) return null;
                var bi = Header(w, h);
                IntPtr bits;
                dc = CreateCompatibleDC(IntPtr.Zero);
                dib = CreateDIBSection(dc, ref bi, 0, out bits, IntPtr.Zero, 0);
                if (dib == IntPtr.Zero) return null;
                old = SelectObject(dc, dib);
                var di = new DRAWITEMSTRUCT { CtlType = ODT_MENU, itemID = mi.wID, itemAction = ODA_DRAWENTIRE, hwndItem = hmenu, hDC = dc, right = w, bottom = h, itemData = mi.dwItemData };
                Marshal.StructureToPtr(di, mem, false);
                if (!s.Send(WM_DRAWITEM, IntPtr.Zero, mem)) return null;
                GdiFlush();
                var px = new int[w * h];
                Marshal.Copy(bits, px, 0, px.Length);
                return Png(px, w, h, false);
            }
            finally
            {
                if (old != IntPtr.Zero) SelectObject(dc, old);
                if (dib != IntPtr.Zero) DeleteObject(dib);
                if (dc != IntPtr.Zero) DeleteDC(dc);
                Marshal.FreeHGlobal(mem);
            }
        }

        static BITMAPINFOHEADER Header(int w, int h)
        {
            return new BITMAPINFOHEADER { biSize = Marshal.SizeOf(typeof(BITMAPINFOHEADER)), biWidth = w, biHeight = -h, biPlanes = 1, biBitCount = 32 };
        }

        static string Png(int[] px, int w, int h, bool noAlpha)
        {
            bool any = false, alpha = false;
            foreach (int p in px) { if (p != 0) any = true; if ((p & unchecked((int)0xFF000000)) != 0) { alpha = true; break; } }
            if (!any && !alpha) return null;
            if (noAlpha || !alpha)
            {
                // an old-style bitmap: its corner colour is the background
                int back = px[0] & 0xFFFFFF;
                for (int i = 0; i < px.Length; i++) px[i] = (px[i] & 0xFFFFFF) == back ? 0 : px[i] | unchecked((int)0xFF000000);
            }
            using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppPArgb))
            {
                var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
                Marshal.Copy(px, 0, data.Scan0, px.Length);
                bmp.UnlockBits(data);
                using (var ms = new MemoryStream())
                {
                    bmp.Save(ms, ImageFormat.Png);
                    return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
                }
            }
        }

        /// <summary>Runs an item. Returns when the command has started (or, for commands with their own dialog, ended).</summary>
        public static string Invoke(long token, int cmd, string sendTo)
        {
            var s = Need(token);
            session = null; // one menu, one command
            if (!string.IsNullOrEmpty(sendTo))
            {
                try { SendTo.Run(sendTo, s.paths); }
                finally { s.Free(); }
                return "";
            }
            if (cmd < ID_FIRST || cmd > ID_LAST) { s.Free(); throw new Exception("No such command."); }
            KeepAlive.Hold();
            IntPtr hwnd = host.Handle;
            IntPtr fg = GetForegroundWindow();
            IntPtr dirW = IntPtr.Zero, dirA = IntPtr.Zero;
            try
            {
                int id = cmd - (int)ID_FIRST;
                string verb = CommandString(s.cm, id, GCS_VERBW);
                // dialogs a command opens (Properties, confirmations) centre on the owner: put it where the user clicked
                SetWindowPos(hwnd, IntPtr.Zero, s.pt.X, s.pt.Y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
                // Windows opened by the command come to the front only when this process holds the foreground.
                uint fgThread = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, IntPtr.Zero) : 0;
                uint me = GetCurrentThreadId();
                bool attached = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
                SetForegroundWindow(hwnd);
                if (attached) AttachThreadInput(me, fgThread, false);

                string dir = s.paths.Count > 0 ? Path.GetDirectoryName(s.paths[0].TrimEnd('\\')) : s.folder;
                if (!string.IsNullOrEmpty(dir)) { dirW = Marshal.StringToHGlobalUni(dir); dirA = Marshal.StringToHGlobalAnsi(dir); }
                var ci = new CMINVOKECOMMANDINFOEX();
                ci.cbSize = Marshal.SizeOf(typeof(CMINVOKECOMMANDINFOEX));
                ci.fMask = CMIC_MASK_UNICODE | CMIC_MASK_PTINVOKE | (s.extended ? CMIC_MASK_SHIFT_DOWN : 0);
                ci.hwnd = hwnd;
                ci.lpVerb = new IntPtr(id);
                ci.lpVerbW = new IntPtr(id);
                ci.lpDirectory = dirA;
                ci.lpDirectoryW = dirW;
                ci.nShow = SW_SHOWNORMAL;
                ci.ptInvoke = s.pt;
                int hr = s.cm.InvokeCommand(ref ci);
                if (hr != 0 && hr != ERROR_CANCELLED_HR) throw new Exception("The command did not run (0x" + hr.ToString("x8") + ")");
                OleFlushClipboard(); // what a command put on the clipboard must outlive this process
                return verb;
            }
            finally
            {
                if (dirW != IntPtr.Zero) Marshal.FreeHGlobal(dirW);
                if (dirA != IntPtr.Zero) Marshal.FreeHGlobal(dirA);
                if (fg != IntPtr.Zero && GetForegroundWindow() == hwnd) SetForegroundWindow(fg);
                s.Free();
            }
        }
    }

    /// <summary>Program shortcuts in the user's Send to folder. Windows leaves them out of the "Send to" menu it
    /// builds for programs other than Explorer, so they are added here and started with the items as arguments.</summary>
    static class SendTo
    {
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct SHFILEINFO
        {
            public IntPtr hIcon; public int iIcon; public uint attrs;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string name;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] public string type;
        }
        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        static extern IntPtr SHGetFileInfoW(string path, uint attrs, ref SHFILEINFO info, int size, uint flags);
        [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);
        const uint SHGFI_ICON = 0x100, SHGFI_DISPLAYNAME = 0x200, SHGFI_SMALLICON = 0x1;

        static string Folder { get { return Environment.GetFolderPath(Environment.SpecialFolder.SendTo); } }

        static bool IsLink(string file) { return file.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase); }

        static string Name(string file)
        {
            var fi = new SHFILEINFO();
            SHGetFileInfoW(file, 0, ref fi, Marshal.SizeOf(typeof(SHFILEINFO)), SHGFI_DISPLAYNAME);
            return string.IsNullOrEmpty(fi.name) ? Path.GetFileNameWithoutExtension(file) : fi.name;
        }

        static string Icon(string file)
        {
            var fi = new SHFILEINFO();
            SHGetFileInfoW(file, 0, ref fi, Marshal.SizeOf(typeof(SHFILEINFO)), SHGFI_ICON | SHGFI_SMALLICON);
            if (fi.hIcon == IntPtr.Zero) return null;
            try
            {
                using (var ico = System.Drawing.Icon.FromHandle(fi.hIcon))
                using (var bmp = ico.ToBitmap())
                using (var ms = new MemoryStream())
                {
                    bmp.Save(ms, ImageFormat.Png);
                    return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
                }
            }
            catch { return null; }
            finally { DestroyIcon(fi.hIcon); }
        }

        /// <summary>When these are the items of "Send to" (one of them is an entry of that folder), adds its missing shortcuts.</summary>
        public static void AddMissing(List<Dictionary<string, object>> items)
        {
            string[] files;
            try { files = Directory.GetFiles(Folder); } catch { return; }
            var shown = new HashSet<string>(StringComparer.CurrentCultureIgnoreCase);
            foreach (var d in items) if (d.ContainsKey("text")) shown.Add(((string)d["text"]).Replace("&&", "\0").Replace("&", "").Replace("\0", "&"));
            bool sendTo = false;
            foreach (var f in files) if (!IsLink(f) && shown.Contains(Name(f))) { sendTo = true; break; }
            if (!sendTo) return;
            foreach (var f in files)
            {
                if (!IsLink(f)) continue;
                string name = Name(f);
                if (!shown.Add(name)) continue;
                var d = new Dictionary<string, object>();
                d["text"] = name.Replace("&", "&&");
                d["sendTo"] = Path.GetFileName(f);
                string icon = Icon(f);
                if (icon != null) d["icon"] = icon;
                items.Add(d);
            }
        }

        public static void Run(string file, List<string> paths)
        {
            string lnk = Path.Combine(Folder, Path.GetFileName(file));
            if (!IsLink(lnk) || !File.Exists(lnk)) throw new Exception("Can't find " + file + " in the Send to folder.");
            var args = new List<string>();
            foreach (var p in paths) args.Add("\"" + (p.EndsWith("\\") ? p + "\\" : p) + "\"");
            using (System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo { FileName = lnk, Arguments = string.Join(" ", args.ToArray()), UseShellExecute = true })) { }
        }
    }

    /// <summary>A command can go on after InvokeCommand returns (the Properties window, a copy to a "Send to"
    /// folder): its threads hold a reference to the process, or show a window. The helper exits after them.</summary>
    static class KeepAlive
    {
        delegate bool EnumProc(IntPtr hwnd, IntPtr l);
        [DllImport("shlwapi.dll")] static extern int SHCreateThreadRef(IntPtr pcRef, out IntPtr ppunk);
        [DllImport("shlwapi.dll")] static extern int SHSetThreadRef(IntPtr punk);
        [DllImport("shell32.dll")] static extern void SHSetInstanceExplorer(IntPtr punk);
        [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out RECT r);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
        [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }

        const int GRACE_MS = 10000;
        static IntPtr count = IntPtr.Zero;
        static int idle;

        /// <summary>Call on the UI thread before running a command.</summary>
        public static void Hold()
        {
            if (count != IntPtr.Zero) return;
            count = Marshal.AllocHGlobal(4);
            Marshal.WriteInt32(count, 0);
            IntPtr unk;
            if (SHCreateThreadRef(count, out unk) != 0) return;
            SHSetThreadRef(unk);
            SHSetInstanceExplorer(unk);
            idle = Marshal.ReadInt32(count);
        }

        static bool Busy()
        {
            if (Marshal.ReadInt32(count) > idle) return true;
            uint me = (uint)System.Diagnostics.Process.GetCurrentProcess().Id;
            bool shown = false;
            EnumWindows(delegate (IntPtr h, IntPtr l)
            {
                uint pid; RECT r;
                GetWindowThreadProcessId(h, out pid);
                if (pid == me && IsWindowVisible(h) && GetWindowRect(h, out r) && r.R - r.L > 1 && r.B - r.T > 1) { shown = true; return false; }
                return true;
            }, IntPtr.Zero);
            return shown;
        }

        /// <summary>Waits until nothing a command started is still running in this process.</summary>
        public static void Wait()
        {
            if (count == IntPtr.Zero) return;
            for (int quiet = 0; quiet < GRACE_MS; quiet += 250)
            {
                System.Threading.Thread.Sleep(250);
                if (Busy()) quiet = 0;
            }
        }
    }
}
