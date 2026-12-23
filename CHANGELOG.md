# Changelog

All notable changes to Hopper (formerly Xplorer² Modern) are documented here. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [2.12.1] — 2026-12-23

### Fixed
- **Hopper sometimes said it was not the default file manager when it was**, and could skip its
  start-up check of Win+E and network computers. Windows now and then fails to hand over a registry
  value, and Hopper took that for a missing one. It now tries again, and shows an error in Settings
  if the value still cannot be read.

## [2.12.0] — 2026-12-23

### Changed
- **More options opens in Hopper's own menu.** It used to bring up the Windows Explorer right-click
  menu. Now its commands, including those other programs add (7-Zip, WinRAR, PDF editors, antivirus,
  *Send to*, *Open with*), open beside Hopper's menu in the same look, with their icons and submenus,
  and run from there. It is also on the right-click menu of drives in the sidebar.
- Commands Hopper has itself (Open and Open in new tab for folders, Cut, Copy, Paste, Delete, Create
  shortcut, Open file location) are done by Hopper, so they no longer open an Explorer window.
  Windows' own *Properties* and *Pin to Quick access* are still there, marked *(Windows)*.
- A program whose menu commands hang or crash no longer affects the rest of Hopper: Hopper says so
  and carries on.
- **All menus work from the keyboard**: arrow keys into and out of submenus, Home, End, and letters.
  Shift+F10 opens *More options* at the selected item.

### Fixed
- **Folders opened from Win+R, the desktop or another app while Hopper was already running** showed a
  broken `--allow-file-access-from-files` tab instead of the folder. The path now reaches the running
  Hopper intact, drive roots (`X:\`) included.
- **`\\server` typed in Win+R opened File Explorer** although Hopper was the default file manager. Hopper
  now registers for network computers too and shows that computer's shares. A PC where Hopper is already
  the default gets this when Hopper starts, without setting it again.
- **Revert of the default file manager** could leave another program's menu label (such as "Open with …")
  behind as the default action for folders and drives. It now puts back exactly what was there, also on
  PCs where an older version made Hopper the default.
- *Send to* lists the program shortcuts in the Send to folder, which Windows leaves out for programs
  other than Explorer.
- Shift+right-click opens the menu for the item clicked. It used to select everything between that
  item and the last one selected.

## [2.11.0] — 2026-12-23

### Changed
- **Mapping a network drive is easier.** A **+** button beside *This PC* in the sidebar opens *Map
  network drive*, and so do the right-click menus of Network, of each computer and of saved places.
- The *Map network drive* window lists saved places and the computers on the network: click a
  computer to see its shared folders, then the folder to map. Typing a path still works, and typing
  only a computer's name lists its shared folders. If a computer needs another account, you can sign
  in from there, and Hopper says when a folder is already mapped.

## [2.10.4] — 2026-12-23

### Fixed
- **Dexterity Share stuck at "Connecting to the internet…".** Cloudflare now sometimes gives a tunnel
  an address with an extra part (`name.z1.trycloudflare.com`). Hopper did not recognise it and waited
  for ever, so the share server never came online for clients or for other PCs.
- Hopper waits up to ten minutes, not two, for a new tunnel address to answer. Cloudflare can take
  longer than two minutes to publish one, and each address was thrown away just before it worked.

## [2.10.3] — 2026-11-25

### Changed
- **Code e-mails say not to reply.** Codes go out from a shared office address that nobody reads, so
  the code e-mail (and the test e-mail) now ends with a *Please do not reply* notice: it was sent
  from an address that is not monitored, and questions about the files go to the person who shared
  them, by name. The plain-text version says the same.
- Code e-mails ask Outlook and Exchange not to send out-of-office or read-receipt replies, so the
  shared mailbox does not fill up with automatic answers.

## [2.10.2] — 2026-11-25

### Changed
- **The code e-mail now carries the company brand.** Clients receive a designed e-mail in the style
  of the download page: the Dexterity mark, a dark title panel naming the delivery and who sent it,
  the line from our office to the client, the code large and easy to read, three steps saying what
  happens next, and a short note on where the files come from. The logo travels inside the e-mail,
  so it shows without loading anything from the internet. A plain-text version is included for mail
  programs that show no designs, and the e-mail has its own dark-mode look.
- The test e-mail from *Set up Dexterity Share → E-mail codes* uses the same design, so you see
  exactly what clients will get.

### Fixed
- **E-mail codes with no user name.** With a password saved and the user name left empty, the server
  did not sign in and the mail server refused with "530 Authentication Required". It now signs in as
  the sender address, and the setup screen says so.
- Mail server refusals are explained in plain words (sign-in needed, wrong user name or password,
  sender not allowed), followed by the server's own message.

## [2.10.1] — 2026-11-25

### Fixed
- **Zoho Mail settings for e-mail codes.** The hint in *Set up Dexterity Share → Advanced → E-mail
  codes* named `smtp.zoho.in`, which is only for personal Zoho accounts. A mailbox on your own domain
  sends through **`smtppro.zoho.in`** (465, SSL) with an app password. The IT guide and the example
  server configuration are corrected too, with a note to keep IMAP access on in Zoho Mail.

## [2.10.0] — 2026-11-25

### Added
- **Dexterity Share links for named e-mail addresses.** A client link can be limited to up to 10
  e-mail addresses instead of a password (off unless chosen). The client page asks for the
  visitor's address; when it is on the link, the share server e-mails a 6-digit code to the address
  the sender entered (never to what was typed), and the code unlocks the download for that person.
  Anyone else sees "This link was sent to someone else", with no code sent and no file names shown.
  Available in Hopper's *Create client link* and on the browser page.
- Codes work once, for 10 minutes, with five tries; a new code after a minute, at most five an hour
  per address. Wrong addresses and codes are limited per connection, and a listed address is never
  locked out by other people's attempts. A confirmed browser tab stays confirmed for 12 hours.
- *My client links* (and *Your links* on the browser page) show per address whether a code was
  sent, confirmed and downloaded, and how many times other addresses were refused.
- **E-mail codes** section in *Set up Dexterity Share → Advanced*: mail server, sender and a
  **Send test e-mail** button; the password is kept encrypted on that PC only. The standalone
  service takes a `mail` block in `config.json` with the password in its own file.

### Changed
- The e-mail text for a client link says how an e-mail-code link works instead of mentioning a
  password.

## [2.9.1] — 2026-11-23

### Fixed
- **Instant search is instant again.** A name search in a folder the index covers is now answered
  from the index alone: "s3d admin" on a 1.4-million-item drive finishes in under a second instead
  of waiting for a live crawl of the whole drive. Only folders without an index are searched live;
  content and size, date and kind searches still look at the files themselves.
- A search after a quiet spell no longer waits while the index re-reads folders that changed in the
  meantime, or while a missing index is rebuilt; both happen in the background.
- The first hits of a live search show at once instead of being held back until the next hit or the
  end of the search. Content-search hits stream the same way.

### Changed
- **Clicking into the search box loads the index** while you type, so pressing Enter answers at once.
- **A new view while a search runs** in a folder without an index: the "line of flow" from the
  folder being searched to a counter of what has been found, with each folder branching off as it
  is opened, your search words, the folder being looked in, items and folders looked at, speed and
  elapsed time, and **Stop search** (results found so far stay listed). Once results are listed, a
  slim flowing strip on top of the list shows the search is still going. It appears only when a
  search takes longer than a moment, and is still when Windows animations are turned off.

## [2.9.0] — 2026-11-20

### Added
- **Clipboard history (Win+V or Ctrl+Shift+H).** Hopper's own clipboard panel remembers copied
  text, links, paths, images and files and folders. It previews images and text, merges duplicates,
  and has search, filters and pins. A copied file or folder can be pasted into any folder later,
  including recent destinations, as a copy or a move. Password managers' private copies are not
  kept. Settings › Clipboard turns it off or gives Win+V back to Windows.
- **Storage forecast (Ctrl+Alt+I).** From its own measurements, Hopper forecasts when each drive
  and tracked folder will fill up, and spots subfolders growing much faster than usual (robust
  trend and outlier statistics, no AI). Alerts go to you and to the people named for that folder.
- **Smart notices.** Context-aware notices instead of generic ones: a download identical to a file
  already in that folder (confirmed by content, not by name), large or piled-up temporary files,
  stalled downloads, archives already extracted, old installers and low disk space. Each has an
  action (open, keep, recycle), and each kind can be muted.
- **Paste a path into the address bar.** When the clipboard holds a folder path, the address bar
  offers "Go to …" for 12 seconds. Ctrl+Alt+V goes straight there; Ctrl+V in the file list, a
  middle-click on the address bar or dropping text on it does too. Quotes, `file:///` links,
  `%VARIABLES%` and forward slashes are understood.
- **Unreachable folders wait and retry by themselves.** A share that cannot be reached shows a
  countdown and is checked again automatically. When it comes back, the pane reloads and a Windows
  notification stays on screen until dismissed, even with Hopper closed to the tray.
- **Win+E opens Hopper** once Hopper is the default file manager (undone when that is reverted or
  Hopper is uninstalled).
- Settings › Performance: graphics acceleration and "Release the window when in the tray".

### Changed
- **Much lower memory use**: about 384 MB with a window open, down from about 1.2 GB. The search
  index stays on disk until a search needs it and leaves memory after 3 idle minutes; graphics
  acceleration is off by default; the window is released 90 seconds after closing to the tray;
  helper processes exit or trim themselves when idle. A search after a quiet spell can take a few
  seconds longer while the index loads.
- The search box shows "N found" and a × while results are shown, and clears when you navigate
  away (Back brings the search back).

### Fixed
- The installer said "Hopper cannot be closed" when Hopper was not running. Upgrades now replace
  the old uninstaller and retry locked files instead of failing.
- The taskbar showed "Electron" with no icon on PCs that had run a development copy. Stale
  shortcuts are now removed or repointed at start-up.

## [2.8.0] — 2026-11-20

### Added
- **More options: the Windows right-click menu.** At the bottom of Hopper's right-click menu (or
  Shift+F10, or Shift+right-click for the extended menu straight away) Hopper shows the real Windows
  menu for the selected items or the folder, so 7-Zip, TortoiseGit, Bluebeam, Send to, Open with and
  other shell extensions work. The folder refreshes after a command runs.
- **Create shortcut** makes "‹name› - Shortcut.lnk" next to the item (numbered if one exists).
  Opening a shortcut to a folder now opens that folder in Hopper instead of in Explorer.
- **Run as administrator** for programs, batch files, installers and PowerShell scripts (Windows
  asks for permission first).
- **Map network drive** on the Network page, on shared folders and in the sidebar's drive menu:
  pick a free letter and whether to reconnect at sign-in. Mapped drives can be disconnected from
  the sidebar or the command palette.
- **Recent files on Home**: the last files you opened in Hopper, with "Open file location".
  Files that are gone drop off the list.
- **Group by** type, date modified (Today, Yesterday, Earlier this week … A long time ago), size
  (Empty, Tiny, Small, Medium, Large, Huge) or name (A–H, I–P, Q–Z, 0–9 and other), from the View
  and Sort menus or the right-click menu. Click a group header, or press Left / Right on it, to
  collapse or expand it; Ctrl+A selects only what is shown. Folders stay first in each group, and
  "Group drawing revisions" still hides older revisions inside each group.
- **Search filters** in the search box and in Filter this folder: `date:` / `modified:` (today,
  yesterday, thisweek, lastweek, thismonth, thisyear, <7d, >2w, 2026-11-01, >2026-11-01,
  2026-11-01..2026-11-15), `size:` (>10mb, <500kb, 1mb..5mb, empty) and `type:` / `kind:` (folder,
  file, pdf, drawing, document, sheet, image, archive). The ⓘ button in the search box lists them.
  A value Hopper does not understand is ignored and shown with a warning. Instant results use the
  sizes and dates already in the search index, so filtering reads no files.
- **Each folder remembers its view**: details, list or thumbnails, the sort, the grouping and
  "Group drawing revisions" (up to 2,000 folders; a mapped drive and its \\server\share path count
  as the same folder). View → "Reset view for this folder" and "Apply this view to all folders".
- **Smart folders**: "Save search" in search results keeps the search (text, filters and folder)
  in the sidebar under Smart folders. Opening one runs it again, and it refreshes by itself when
  files change in its folder. Rename, delete, or reorder them by dragging or with Move up / down.
  Two suggestions, "PDFs changed this week" and "Large files", are one click away for the current
  folder.
- **Lock badges**: a file that Word, Excel, PowerPoint, AutoCAD or LibreOffice has open shows a lock,
  with "Open by ‹person› on ‹PC›" read from the program's lock file (in the tooltip and the details
  pane). The lock files (`~$…`, `.dwl`, `.dwl2`, `.~lock…#`) are hidden unless "Show hidden items" is
  on, and Hopper never changes them.
- **Who has this open?** (right-click, command palette, details pane, and offered automatically when
  a move, rename, delete or copy fails because a file is in use) asks every Hopper on the network
  which programs, File Explorer windows or recent openers hold the file or anything in the folder, and
  shows each holder live: person, PC, program, status. **Ask to close** shows a prompt on their PC
  ([Close it] asks the program to close as at sign-out, so it can ask to save; never forced) and/or
  sends a Dexterity Connect message (Settings → Sharing → Send close requests via). **Wait and
  retry** finishes the blocked operation when the file is closed (tries every 10 seconds, up to 10
  minutes by default; cancel it from the panel or Transfers). Hopper's own watchers and previews let
  go at once. See docs/UNLOCK.md.
- **Server agent**: the Hopper running on the file server answers with the server's own list of open
  files, so files held by PCs without Hopper, or left open by a crashed PC, are found too ("Unknown —
  the server still has it open" when the server cannot name the holder). Turned on once on the server
  in Settings → Office → File unlock on this server (one Windows permission prompt; the helper is
  copied to Program Files and checked against this build's checksum; a scheduled task; no stored
  password). Office admins can then **force close** a file there, after a warning about unsaved work.
  The server only accepts an admin it sees connected to its shares from the asking PC (its own SMB
  session list, not the name a Hopper gives). The person is told, and every force close is logged
  on the server in %ProgramData%\Hopper\unlock-log.jsonl. Other PCs may only ask about shared
  folders on servers they know (never drive letters, localhost or admin shares).
- **Status labels and notes**: colour labels (Checked, Sent to client, Hold, Revise, Final; office
  admins can change them in Settings → Office) and a short note on any file or folder, shared with
  the whole office. Set them with right-click → Label, Alt+L, Ctrl+Alt+1 to 5, or in the details
  pane; filter with `label:checked`, `label:any` or `label:none`, and Group by → Label. Labels are
  kept next to office.json (never in project folders) and follow renames and moves made in Hopper.
- **Watch this folder** (right-click a folder or a folder's background, or the command palette):
  Hopper tells you when files arrive, change or are deleted in a folder you care about, such as a
  client drop folder on the share. Choose whether subfolders count, what to be told about (new,
  changed, deleted) and optional quiet hours. A burst becomes one notice once it settles ("300 new
  files in Client drop"), as an in-app toast with Open and Show in folder, a Windows notification
  (also while Hopper is in the tray), an unread count on the folder under **Watched folders** in the
  sidebar, and an entry in Activity. Optionally a Dexterity Connect message to yourself, with the
  folder name and counts only. Temp and lock files (~$…, .tmp, .~lock…, .dwl, Thumbs.db,
  desktop.ini) and files you copy, move, create or delete with Hopper on this PC are left out.
  Network folders are checked every 30 seconds as well, since change notifications on shares get
  lost; at most 20,000 items per folder are compared (the folder's settings say when the limit is
  reached).
- **Revision timeline** (right-click a drawing such as ISO-1001_RevB.pdf, or the command palette):
  every revision of the same drawing number in this folder and its subfolders, or in any folder
  above it up to the whole project, newest first, with date modified, folder, size and status
  label, and Open / Show in folder. Revision order follows the office's revision rules; when they
  cannot order the tokens, the list is by date modified and says so. The search stops after 20,000
  files or 15 seconds and can be stopped.
- **Compare PDFs**: pick two revisions in the timeline, right-click any two PDFs, or use Compare
  next to a PDF in Compare panes. Both pages are drawn at the same scale and overlaid: ink only in
  the older file is red, only in the newer green, in both dark grey. Overlay, side by side and
  swipe views share zoom and pan; boxes and a heatmap mark the changed areas, with next / previous
  change (N / P), a page picker and a resolution choice. Pages of different sizes are aligned at the
  top-left (and the difference noted); large sheets are capped at 8,000 pixels and compared in the
  background. Hopper only shows where the pages differ; it does not judge the changes.

### Fixed
- **Updating never stops at "Failed to uninstall old application files".** The installer now closes
  everything running from the Hopper folder (Hopper and its helpers) before it replaces files, and
  it installs over the old version even if the old uninstaller reports an error.
- **Print** works for every file name. The file path was read as part of a PowerShell command, so
  printing failed and an unusual file name could run as code.

## [2.7.1] — 2026-11-19

### Added
- Notices can go to **Dexterity Connect** instead of Zoho Cliq: files, folder links and requests sent
  with Hopper, and Dexterity Share first-download and closing reminders, arrive as Direct messages from
  the Hopper integration. Set up with a token from Connect's Control room (docs/CONNECT-SETUP.md).
  The hub is trusted by certificate fingerprint; Cliq stays as it was when Connect is not configured.

### Fixed
- **Delete works on network folders.** A shared folder (`\\server\...` or a mapped drive such as
  U:) has no Recycle Bin, so Delete failed with "Failed to perform delete operation". Like
  Explorer, Hopper now asks once and deletes those items permanently; files on this PC still go
  to the Recycle Bin. The duplicate finder does the same.
- **Settings → Office no longer cuts off text.** On the long Office page the cards were squeezed
  below their text, clipping the "Set up on …" line and the captions; the page now scrolls instead.

## [2.7.0] — 2026-11-13

### Changed
- **Much less memory.** The instant-search index keeps file names packed in one buffer instead of
  millions of separate strings: on a PC indexing 8.6 million files the background process drops
  from about 2 GB to under 0.5 GB, and typed searches are faster. A folder inside another indexed
  folder (for example your user folder inside C:\) is no longer indexed twice, and Settings says
  "included in …". Stale indexes are refreshed one at a time, index files of folders no longer
  indexed are deleted, and the zip/copy helper programs close after a quiet minute. Existing
  indexes are converted on first start; nothing needs re-scanning.
- **No built-in office address.** PCs that already use Hopper keep theirs. A new PC joins the
  office with an office invite (or picks `office.json` under *Settings → Office*). Client links
  default to the Dexterity Share page on `dexterity-share.pages.dev`.

### Security
- **Dexterity Share hardening.** The share server answers only requests addressed to its public
  tunnel name or to this PC (stops DNS rebinding from a web page on the server PC); refuses share
  folders and files that are symbolic links or junctions; counts password guesses as they arrive,
  so parallel guesses get no extra tries, and runs at most two password checks at once; counts
  running downloads against a download limit; strips invisible direction characters from file
  names; and no longer tells outsiders whether the office file server is up. Links show the
  sender's display name or the company name, never a Windows account name. The client and staff
  pages accept only links signed with the office's own key, and the staff page never replaces a
  sign-in silently. The standalone service installer closes its `state` folder to other users.

## [2.6.0] — 2026-11-13

### Added
- **Dexterity Share in the company brand.** The client download page and the staff page for
  browsers use the Dexterity International mark, the company colours (teal, ink, amber) and the
  website's typefaces (Archivo, Instrument Sans, JetBrains Mono, Cormorant Garamond for the
  sender's note), all served from the page itself. New design language, "Line of flow": one line
  from our office to the client shows every state: connecting, ready, downloading, done, locked or
  expired (a closed valve), busy, our server not answering (the line breaks between flanges), the
  client offline. Uploads on the staff page flow the other way. Reduced motion is respected.
- **Clearer words for clients.** The page names the delivery ("Transmittal · 3 files"), shows size
  and expiry as a title block, and says plainly that the files come straight from our own server,
  never through a file-sharing service. The SHA-256 checksum is no longer shown by default: an
  "Integrity assured" line explains that every file is fingerprinted and checked before it leaves
  the server; the fingerprint is under **Details** for anyone who asks.
- **Link notices for senders on Cliq.** The PC that runs Dexterity Share tells the sender, as a
  Cliq card with an *Open the link* button: the first time a client downloads a link, and before
  a link closes (two days before, or a third of its life for short links), saying whether it was
  downloaded so it can be renewed in time. Each notice goes once per link, also when the sender's
  PC is off. Switch it off under *Settings → Office → Zoho Cliq bot*.
- **My client links is easy to find**: a **Share ▾** menu beside Share in the toolbar (Share with
  people, Create client link, My client links, Create client links in a browser, Announcements), a
  button on Home, buttons in *Settings → Sharing* and *Settings → Office*, and
  <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>K</kbd>. *Use in a browser…* opens straight at the sign-in step.
- **Client page address** in *Settings → Office → Dexterity Share*, for serving the client page from
  its own address (for example `https://dexterity-share.pages.dev/`). Links already sent from the
  GitHub address keep working: the share server accepts both.

### Fixed
- **Sharing files with a message failed** with "Failed to execute 'postMessage' on 'MessagePort':
  [object Object] could not be cloned", and nothing reached the recipient. Every call to the LAN
  and engine processes now sends plain data.

### Changed
- **No Cliq DM for plain messages.** Messages stay in Hopper; Cliq is for files, folder links and
  requests for files.

## [2.5.0] — 2026-11-12

### Changed
- **Office setup is open until one PC sets it up.** Before the office is set up, every PC gets the
  full *Settings → Office* page, so anyone can configure it and any PC can become the always-on
  Dexterity Share server. Pressing **Use this PC** in *Set up Dexterity Share*, or **Finish setup
  on this PC** on the Office page, locks the setup to that PC. Within about 20 seconds every other
  PC's Office page turns read-only and names the PC that set it up. That PC, and the accounts
  the standing admins on any PC, can still change it; Hopper refuses a save from anyone else.
- **Revoke setup** gives every PC the full Office page back, for example to move the always-on
  server. The old share server keeps serving client links until another PC presses
  **Use this PC**, then stops by itself so the two never fight over the link pointer.
- A PC that cannot read `office.json` cannot tell whether the office is set up, so it shows the
  read-only page with **Join office** (the standing admins still get the full page there).
- **Everyone can post announcements.** The poster and admins see who acknowledged; a poster can
  withdraw their own, admins any.
- Office changes made on another PC (a setup, a revoke, a save) now reach every PC within about
  20 seconds, without a restart. A save first re-reads `office.json`, so a PC that has not caught
  up yet cannot undo a setup or a revoke made elsewhere.

### Removed
- The *Admins* and *Announcers* lists on the Office page. Older `office.json` files keep them, and
  they are no longer used.

## [2.4.1] — 2026-11-12

### Fixed
- **Typing in dialogs.** Clicking into a text box in Settings, New announcement, a person's panel
  (Message, Ask for files) or any other dialog sometimes left the cursor out of the box, so typing
  went nowhere. The dialog's "keep focus inside" guard ran while Windows was still moving focus
  and pulled it back to the dialog frame. It now only steps in when focus is really lost.
- **Taskbar icon.** The installer did not ship the window icon, so the taskbar showed a blank
  application icon. The icon is now installed and the taskbar button, pinned button and tray use it.
- **"Electron" instead of Hopper.** Windows notifications and the taskbar now always say Hopper
  with the Hopper icon, including on a PC whose Start-menu shortcut is missing.
- **Folder templates in Settings → Office** were spread over a tall, mostly empty area; the
  built-in template buttons now sit in one row and the list follows straight after.

### Changed
- **Allow through Windows Firewall** shows whether it is already done: *Allowed* in green with
  a re-check button, or *Not allowed* with the Allow button. Allowing again replaces Hopper's rule
  instead of adding a duplicate.
- **Default file manager** shows *In use* when Hopper is already the default.

## [2.4.0] — 2026-11-11

### Added
- **Create client links from a browser.** A new staff page next to the client download page:
  upload an existing .zip, .rar or .7z, choose how many days the link works (1, 3, 7, 14, 30,
  60 or 90), an optional password and a note, and get the link and the e-mail text. No Hopper
  needed on that PC. **Your links** lists your links with their downloads and expiry, with Copy,
  Renew and Switch off; links made in Hopper are listed too.
- Uploads go in pieces, with Pause, Resume and Cancel, and carry on by themselves after a dropped
  connection. Choosing the same file again continues an unfinished upload. The size limit is
  5 GB by default; the office admin can change it.
- **Signing a browser in.** In Hopper, *My client links → Use in a browser → Make a sign-in link*.
  Open the link once in the browser you want to use and bookmark the page; the browser remembers
  the sign-in, so there is no password. Each person can switch off their own browsers there.
- Settings → Office → Dexterity Share: **Let staff create links from a browser** (on by default),
  **Largest file from a browser (GB)**, and *Show browser sign-ins* to see and switch off
  everyone's browsers.

### Changed
- **The client download page is redesigned.** A blue panel with a large headline ("5 files are
  ready for you."), who sent them, their note and the expiry; the files and one **Download all**
  button beside it. Every state (password, expired, not found, server unreachable) is restyled,
  with a dark theme and a layout for phones. How the page works and its security are unchanged.

### Fixed
- Dexterity Share setup, step 3: saving the token could restart the share server twice at the same
  moment, which left the step waiting for a minute or more and could leave a second tunnel
  program running. Restarts now happen one after another.

## [2.3.0] — 2026-11-10

### Added
- **Progress window** for copy, move, delete, zip and extract: percentage, items done, current
  file, speed and time left, with Pause, Cancel and Hide. A name conflict is asked in the same
  window. The Transfers panel now stays closed unless you open it (Ctrl+J); Settings → Files has
  a switch to go back to the panel.
- **One pane / two panes** switch at the top right of the window, next to the window buttons.
  The choice is remembered.
- **Network** in the sidebar: computers found on the office network and your saved network
  places. Opening a computer lists its shared folders; "Add a network place" takes a
  `\\server` or `\\server\share` address. Hopper asks for a user name and password itself
  when a server needs them.
- **New** menu lists the document types the installed programs offer (Word, Excel, PowerPoint
  and others) and creates them from each program's own blank template.

### Fixed
- Searching again from a results page looked in the indexed folders instead of the folder you
  were in, so refining a search (for example `dll` to `*.dll`) could find nothing. A search from
  Home now covers every local disk.
- In Hopper's Open dialog a single click did nothing on a folder but selected a file. One click
  now highlights either, and a double click opens either.
- Folders on shares that do not send change notices are now re-checked every few seconds, so a
  file made by another program appears without a manual refresh.

### Changed
- The default Zoho Cliq endpoint points at the office's Hopper Bot.

## [2.2.0] — 2026-11-10

### Added
- **Dexterity Share sets itself up.** Hopper can now run the share server itself, so no
  separate server software has to be installed. The admin opens *Set up Dexterity Share on
  this PC…* and completes three steps: use this PC, download the tunnel program (checked
  against its published checksum), paste a GitHub token that has only the *gist* permission.
  A *Test from the internet* button confirms that clients can download.
- Client links are **self-contained**: each link carries what the download page needs to find
  the server, so nothing has to be configured on the page.
- **Bandwidth limit** for client downloads, with a separate limit for office hours, shared
  equally between downloads.
- **Disk guard**: a link is refused when it would leave the store below the free-space reserve
  (5 GB by default).
- **Download notices**: a toast and an Activity entry when a client downloads a link.
- A finished archive or PDF already on the store's drive is linked **instantly** instead of
  being copied.
- **Project folder generator**: the "Dexterity project" template asks for job number, name,
  project type, 3D platform, disciplines, sub-projects, areas and review gates, shows the
  exact folder tree before creating it, and never overwrites what exists. A second template
  makes a dated issue / submission pack. Templates are editable in Settings.
- **Sidebar**: every drive shows "free of total" under its bar, and the sidebar collapses to a
  narrow rail (button, View menu or Ctrl+Shift+B).

### Fixed
- An "Object has been destroyed" error that could appear while Hopper was closing.

## [2.1.0] — 2026-11-10

### Added
- **Dexterity Share**: create a download link for a client from any selection. Files stay on
  the office server and are reachable only through that link; expiry of 1, 3, 7, 14, 30, 60 or
  90 days, optional password and download limit, a branded download page, ready-made e-mail
  text that states the expiry date, and a "My client links" list to extend or revoke.
  Needs the server part installed once by IT (docs/DEXTERITY-SHARE-IT.md).
- **Person panel**: click a colleague to message them, send files, send a *folder link* that
  opens the same server folder in their Hopper, or ask them for files.
- **Announcements**: office-wide notices with a banner and acknowledgement, kept for PCs that
  were switched off.
- **Path Copy** menu: Name, Path, Parent Folder Path, UNC Path, UNC Parent Folder Path,
  Internet Path and Samba Path, with settings for quoting and the Ctrl+Shift+C default.
- **Viewers**: PDF with continuous scroll and Ctrl+wheel zoom; Excel workbooks; Word documents;
  the preview saved inside DWG drawings; MicroStation V7 drawings (.dgn, .i01…) drawn by Hopper
  with zoom, pan and levels; stored details for SmartSketch .sha files. No design software
  needed. A full-window document viewer.
- Hopper's own **Properties** window (size on disk, contents, attributes, path forms, access),
  **Open with** list and **folder / file picker**.

### Changed
- **Only the office admin** can create the office key or edit office settings. Other PCs join
  from the shared config, a pasted key, or an invite the admin sends over the network.
- Hopper no longer hands anything to Windows Explorer: "Show more options" and "Show in
  Explorer" are gone, and folders always open inside Hopper.
- The last tab of a pane can't be closed. Home is a start page (recent folders, pinned, Inbox,
  people, low-disk warnings); Home, Inbox and Activity stay pinned at the top of the sidebar.
- Clicking a person no longer opens Share with whatever row happened to be focused.

### Fixed
- Scanned PDF pages that lost most of their content in the preview.
- Dialogs that could not send their inputs to the helper process, and Esc not closing a dialog
  whose default button was disabled.

## [2.0.0] — 2026-11-05

A ground-up rebuild, renamed **Hopper**. Windows 10/11 only.

### Added
- **LAN sharing with `@mentions`**: pick colleagues or groups, add a note, send. Direct
  PC-to-PC transfer over TLS with the office key (up to 4 streams, resumable, SHA-256
  verified); offline recipients get it through the server inbox and receive it when Hopper
  starts. Inbox view, presence in the sidebar, drop files on a person to send.
- **Zoho Cliq notifications** through an office bot (see docs/CLIQ-SETUP.md).
- **Archives**: bundled multithreaded 7-Zip; one-key *Zip here*; presets (store, balanced,
  7z ultra, 20 MB email parts, password, RAR via WinRAR); browse archives as folders, add and
  delete inside them; smart extract, extract each, extract and delete.
- **Transfer queue**: background copy/move/zip/extract/share with bytes, speed, ETA,
  pause/resume/cancel, one conflict prompt with *apply to all*, optional checksum verify,
  retries on flaky shares, instant same-drive moves.
- **Explorer integration**: the Windows clipboard both ways, drag out to Explorer/Outlook/Cliq,
  the full Windows context menu (*Show more options*), Properties, Open with, Recycle Bin view
  and restore, real Windows file icons and shell thumbnails (PDF, DWG, Office when handlers
  are installed).
- **Undo history** for copy, move, rename, new and delete (`Ctrl+Z`).
- **Quick destinations** for Copy to / Move to, pinned and recent.
- **Office tools**: lot / transmittal packager (naming-convention check, transmittal .xlsx +
  .pdf, zip), PDF toolkit (merge, split, extract, rotate, reorder), folder templates,
  revision-aware view driven by the shared office rules.
- **Search**: background name index with instant results, content search, duplicate finder
  by content, compare and sync panes.
- **Workspaces**, live-updating folders, Activity view, Home page, command palette with
  *Go to folder*.
- New **Fluent / Windows 11** design: Mica on Windows 11, light and dark, sidebar, breadcrumbs
  with folder drop-downs, Preview & Details pane, Quick Look, image viewer.
- Shared **office config** on the server: office key, server inbox, Cliq bot, groups, folder
  templates, naming conventions, revision rules.

### Changed
- New architecture: TypeScript, Svelte 5, an engine and a LAN utility process with direct
  MessagePorts, and a native helper (HopperShell, .NET Framework 4.8) for listing, clipboard,
  shell menu and Recycle Bin. Heavy libraries load on first use.
- Sandboxed renderer with no Node access; navigation and new windows are blocked.
- Settings are written atomically with a backup.

### Fixed (from the 1.3 review)
- Copying or moving folders, recycle-bin delete, the file context menu, double drops and drops
  from Explorer, settings that reset on save, the editor truncating files over 2 MB, mass
  rename defaulting to numbers, *New file* overwriting an existing file, `*.jpg` filters,
  selection leaking between folders, shift-click ranges, the search name filter, ZIP files
  over 4 GB, zip-slip on extract, full-file reads on the main process, and the remote-content
  window that could reach the app's API.

## [1.3.0] — 2026-10-23

### Added
- **Image viewer** (`Ctrl+I`, IrfanView-style): wheel zoom at cursor, fit /
  actual-size, 10–1600% with live percentage, drag-pan, 90° rotate both ways,
  flip, filmstrip of sibling images, slideshow, fullscreen and an Info panel with
  real EXIF (camera, lens, exposure, ISO, dimensions) read in the main process.
  Arrow navigation keeps the pane selection in sync.
- **Quick Look overlay** (`Space`): instant preview of the focused file using the
  same rich renderer, arrow keys to walk the folder, quick actions, `Escape` to
  close.
- **Rich preview renderer** shared by the pane, Quick Look and the viewer: rendered
  markdown, sandboxed HTML, CSV/TSV tables, JSON/XML/YAML colouring, font specimens
  for font files, archive entry listings, and a hex/metadata fallback for binaries.
- **Explorer parity**: middle-click a folder to open it in a new tab (a file opens
  with its default app), middle-click a tab to close it, drag tabs to reorder,
  `Ctrl+W` closes a tab, `Alt+D` / `Ctrl+L` focus the address bar. All documented
  in the shortcut sheet and the command palette.
- Wider file-type taxonomy (more image, video, audio, font and source extensions)
  feeding the Type column, icons, previews and filters.

### Changed
- **Single custom title bar** on Windows/Linux (`frame: false`): one app name, one
  set of window buttons, drag anywhere, double-click to maximise, Windows-style red
  close hover. macOS keeps the native traffic lights inset over the same bar.
  The maximise/restore glyph now follows real main-process window state (snap,
  Win+Up, zoom), not a guess.
- Smoke suite grew to 52 steps covering the viewer, Quick Look and the new mouse /
  keyboard parity; the README gallery gained an eleventh scene (the image viewer)
  and all shots now show the new title bar.

## [1.2.0] — 2026-10-23

### Added
- **Default file manager** (Windows, per-user): registers folders and drives for
  the current account only, snapshots the previous default first, reverts safely.
- **Light / dark theme toggle** in the ribbon and settings, persisted per profile.
- **Silent auto-update** via `electron-updater` with published metadata.
- Screenshot studio (`npm run shots`) driving the real app over CDP.

## [1.1.0] — 2026-10-22

### Added
- **Unified icon system**: all chrome, menus, tree, list, preview and dialogs now
  use one inline-SVG set (`src/js/icons.js`, 77 icons) instead of mixed emoji.
- **Browser memory per pane**: back / forward / up buttons with disabled states,
  right-click history dropdowns, history persisted with the pane layout, and a
  recent-locations dropdown in the address bar (history, recent folders, bookmarks).
- **Preview metadata card** that always shows the full resource path, parent folder,
  kind, size in bytes, modified/created/accessed timestamps and attributes, each row
  copyable, plus copy/reveal/editor/lock actions in the pane header.
- **One structured popup model** (`src/js/popup.js`) used by context menus *and* the
  command palette: groups, separators, icons, hints, hot/toggled state and a real
  keyboard-hint column with `<kbd>` chips and arrow/Enter/Esc navigation.
- Command palette rebuilt with grouped commands, icons, hints and live filtering.
- Tab context menu (duplicate, rename, lock, close others, copy path).
- `Archive selection…` now really creates ZIP files (built-in ZIP writer).
- Missing IPC handlers: window controls, terminal-here, captured commands,
  timestamp/attribute writes, open-with.
- README, changelog, shipping checklist.
- GitHub Actions CI (static checks) and a matrix installer workflow that publishes
  Windows NSIS/portable, macOS dmg/zip and Linux AppImage/deb to Releases.
- Dependency-free icon generator (`tools/make-icon.mjs`) producing PNG + ICO.

### Changed
- Stylesheet rebuilt as an organised design system (tokens → primitives → chrome →
  panels → menus), removing duplicated blocks and aligning heights, radii and states.
- Buttons, address bar, drive chips, tabs, status bar and preview header all share
  the same button/input/toggle treatment.
- Path-copy module rewritten; it was syntactically broken and the mode list was not
  iterable. All 14 modes now work and the default is persisted.
- Preview media URLs go through a fixed `x2file:///p/<path>` handler, so images,
  video, audio and PDFs actually stream (including range requests).
- File-type detection lives in one module (`src/js/filetypes.js`) shared by the icon
  mapper, Type column, previews and filters.

### Fixed
- Boot-time module syntax error that prevented the renderer from loading.
- Preview close button called a non-existent method; ribbon toggle states now sync.
- Duplicate `copyPaths*` methods, inverted context-menu `disabled` flag, invalid
  `open with` IPC name, archive ZIP call passing a callback instead of a job id.
- Window minimise/maximise/close buttons now work through IPC.
- `process.env` usage in the renderer removed.

## [1.0.0] — 2026-10-21

Initial internal build: dual panes, tabs, tree, list/thumbnail views, scrap panes,
search, duplicates, compare, dialogs, settings and the smoke harness.
