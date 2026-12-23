# Windows Server Patching Schedule Manager — Project Rules (Antigravity)

## 1. Architecture & Zero-Leak Security Rules
- **Single-File Static App:** Keep the entire application in a single self-contained `index.html` (HTML + CSS + vanilla JS) hosted on GitHub Pages with no build step required.
- **Zero-Leak Policy (CRITICAL):** Never hardcode real production hostnames, internal IP addresses, Firebase Realtime Database URLs, or Team Secret Keys in `index.html` or any committed file. Keep only generic placeholder demo rows in `DEFAULT_DATA`.
- **Firebase Sync:** Credentials (`url`, `secret`, `room`) are entered at runtime via the Unlock Overlay (`#unlockOverlay`), stored in `localStorage` / `sessionStorage` (`patching_schedule_firebase_cfg_v54`), and cleared completely by `lockAndForgetWorkspace()`.
- **Cloud Sync Debounce:** Always write to `localStorage` immediately and coalesce Firebase `PUT` requests via `scheduleFirebasePush()` (300ms debounce) with `pagehide` `keepalive: true` flush on tab close. All remote loads normalize Firebase-stripped empty arrays via `applyRemoteWorkspacePayload()`, preserve each user's local `activeCycle`, and defer `renderTable()` (`#remoteSyncDeferredBar`) when actively editing a table cell.
- **Status Indicator Wording:** Display `Live · Firebase` when connected, `Offline Mode` when local-only, `Syncing...` during writes, and `Sync Error` / `Reconnecting...` on failures. Show the room name only in the hover tooltip, not in the pill text.

## 2. Versioning & GitHub Pages Deployment
- Current baseline: **v5.51** (`index.html`).
- Whenever making an update, bump both `<title>Windows Server Patching Schedule Manager (vX.XX)</title>` and `<span class="ver-pill">vX.XX</span>`.
- **GitHub Push Workflow (Auto-Baseline & Git Tags):** Whenever the user confirms pushing a new version to GitHub, automatically (1) update the `Current baseline` version in `GEMINI.md` without asking, (2) commit and push `index.html` and `GEMINI.md` (keep `backups/` gitignored), and (3) create and push a Git tag (`vX.XX`) so every release can be restored cleanly from Git history without local backup files.

## 3. Core Data Model & Excel Round-Trip Compatibility
- **`Consolidated Schedule` MUST stay at exactly 12 columns** for round-trip `.xlsx` import/export compatibility:
  `No`, `Hostname`, `IP Address`, `Operating System`, `Application`, `Maintenance Windows`, `Time Windows`, `OS Sheet`, `SOP Notes`, `Remarks`, `By`, `Status`.
- **Additional exported sheets:** `Weekly Summary` (includes `Total Servers`, `Patched`, `Pending`, `Failed`, `Skipped`, `Completion %`, plus Quarter Patch KB Baseline and active Change Freeze Periods summary blocks) and individual OS sheets (`Win SVR 2012R2`, `Win SVR 2016`, `Win SVR 2019`, `Win SRV 2022`, `Ripen Infra SVR`, plus any dynamic `osSheet` values). Excel import auto-detects the header row, normalizes `Status` casing, and round-trips `[Failed/Skipped Reason: ...]` back into `statusReason`. Full Workspace Backup/Restore (`.json`) lives in `#auditDrawer`.
- **Excel Export Palette:** Always export Excel sheets using the light `PASTEL_PALETTE` regardless of whether Dark Grey Mode is active in the browser.
- **Server Object Extra Fields:**
  - `statusReason` (string): Stored separately for `Failed` / `Skipped` statuses; reset when switching to `Patched` / blank, on `Copy to New Schedule`, and on Quarter Rollover (when Reset Status is checked).
  - `hcPassed` (string[]): Stores passed Health Check SOP codes (do NOT pollute `remarks2` with passed SOP strings).
  - `uemEnabled` (boolean, default `true`): Controls enabled vs. greyed-out strikethrough `UEM` badge.
  - `kbOverride` (object, optional `{ cu, ssu, dotnet, extra }`): Per-server Patch KB override; inherits per-quarter `cycles[activeCycle].kbPlan[osFamily]` when absent (default OS families: `Win 2012 R2`, `Win 2016`, `Win 2019`, `Win 2022`; SSU shown only for OS families needing separate SSU; single-line micro chips under `Operating System`; `(64-bit)` auto-stripped from OS text). Cleared on Quarter Rollover unless `Carry over KB Baseline` is checked.

## 4. Sorting, Grouping & Validation Rules
- **Master Sort Order:** `Week Key (ISO Week, Option A split: YYYY-W##-1WD Weekday grouped per week -> YYYY-W##-2WE Weekend) -> Exact Start Timestamp -> Application (blank last) -> Sequence Rank (SEQ 1 -> Normal -> SEQ 2) -> Natural Hostname`.
- **Smart Flags:**
  - Environment badges from hostname prefix: `PRD` (red), `UAT` (light green `#DCFCE7` / `#166534`), `DEV` (blue), `DR` (indigo).
  - `UEM` pill on Hostname column: **unbolded (`font-weight: 400`)**, clickable with confirmation modal to toggle enabled/disabled.
  - `SHUT 1/2` & `BOOT 1/2` (or fallback `SEQ 1` / `SEQ 2`) parsed from Maintenance Windows and SOP Notes.
  - `Window Mismatch` uses unified 7-day ISO-week minute-span interval containment (`Mon=-7200..Fri=-1440, Sat=0, Sun=1440, NextMon=+2880` for overnight weekend rollover) and supports multiple `Maintenance Windows` entries (multi-line or delimited): clears `Window Mismatch` when every `Time Windows` slot falls inside at least one allowed window (start-time-only entries skip end-time checking and pass if their start time is within the window); hides the `⚡` suggestion icon when valid with both start & end time and no single-date/weekday contradiction, while showing `⚡` (with `#twSuggestMenu` for multi-window options) when outside the window, start-time-only (to 1-click fill end time), date-only, or date/day mismatched. Weekday rows (`Mon–Thu` or standalone `Fri`) display a `📅 MON`–`📅 FRI` tag and group into one `W## WD` card per ISO week.
  - **Quarter Rollover (`#rolloverModal`):** Clean 3-step static-backdrop modal supporting 1st Week Start Date (`start_date`, snapped to ISO weekend) with Batch Spacing (`preserve_gaps` vs `consecutive` — standalone Weekday batches pair onto the same ISO week slot as the following Weekend batch rather than consuming a weekend slot), **Auto-skip Change Freezes & HK Long Holidays (Cascade)** (ON by default) + inline `+ Quick Freeze`, live Before -> After weekly preview with compact `❄️ Auto-skipped +Nw ⓘ` pills (instant `#blackoutTooltip` hover breakdown), informational orange-red `PH` holiday pills even when HK holidays are `Off (Info Only)`, single-batch `-1w`/`+1w` and cascade `⏮`/`⏭` nudges, smart cloning filters (ONLY `Reset Status...` checked by default; all other cloning checkboxes default unchecked), cross-month range shifting, and overwrite protection for existing quarter cycle names.
  - **Change Freeze & Hong Kong Holidays Calendar (`#blackoutModal`, synced in `appState.blackoutSettings`):** Workspace-synced custom Change Freeze periods + built-in official Hong Kong General Holidays (2026–2028, default mode: `Long Holiday Weekends` only; `Off (Info Only)` disables HK holiday auto-skip while retaining passive orange-red `PH` info badges). Uses **before 09:00 AM (`00:00–08:59`) business-day cutoff** (overnight windows ending before `09:00 AM` count as the previous day so e.g. `Saturday 13:00 – Monday 08:30` does not trigger a Monday Freeze Conflict) and shared cross-month date parsing (`parseStartDateToken` for e.g. `30 Jan-1 Feb 2027`, `28 Feb-1 Mar 2027`). Hostname column & batch cards render compact icy-blue SVG snowflake Freeze badges (`FREEZE_ICON_SVG`, click on Hostname badge to open `#shiftWeekModal`, counted in `⚠️ Flags`) and orange-red `PH` (Public Holiday, shown only when a server's effective scheduled date(s) **exact-match** an HK holiday) badges with instant `#blackoutTooltip` hover popovers. Empty Change Freeze weeks within the active quarter's span render as greyed-out, dashed, unselectable `FREEZE` cards in `#weekPills`. Mid-quarter **`📅 Shift Week`** (`#shiftWeekModal`) on every week banner supports shifting a batch with optional ripple-shift to all later batches and freeze/holiday auto-skip (with `Ctrl+Z` Undo).
  - **SOP Runbook & Editor (`#hcDrawer` & `#sopEditorModal`):**
    - `#sopEditorModal` MUST use a static backdrop (no `onclick` outside-click dismissal) and check unsaved changes before closing via `Cancel`, `✕`, or `Escape` (`#confirmModal` stays at `z-index: 1280` above `#sopEditorModal`).
    - Multi-line `st.cmd` entries render individual `↗ Open` & `Copy` buttons per line (plus `↗ Open All` with popup-block `Open Remaining` fallback / `Copy All` toolbar when 2+ entries exist). `#hcDrawer` includes live SOP search, source document reference strip (`sourceDoc`, `sourceVersion`, SharePoint/OneDrive `sourceUrl` or global `sopSettings.docBaseUrl`, and private on-demand `.docx` downloads from sibling Firebase node `<secret>/<room>_sop_docs/<code_key>.json` + IndexedDB fallback wiped on lock), step progress bar (`Check All`, `Reset`, `Copy Summary`), host-relevant step highlighting/filtering (`🎯 This Server`), `✏️ Custom Override` badge with 1-click `↩ Reset to Built-In` button, automatic AIX `df -h` → `df -g` normalization inside `normalizeSopProcedure()`, and SOP JSON Backup/Restore.
    - `#sopEditorModal` includes a 100% client-side `.docx` parser (`DecompressionStream('deflate-raw')`, zero CDN) with embedded screenshot preview & zoom lightbox (`#sopImageLightbox` at `z-index: 1320`), plus `Attach .docx Only` without overwriting existing steps.
  - Cross-row validation flags `Duplicate (Nx)` across the active quarter and `SEQ Conflict` when `SEQ 2` is scheduled earlier than `SEQ 1` for the same application and week.
  - **Alerts vs. Sequenced Filters:** `⚠️ Flags` KPI and `⚠️ Any Alert / Conflict / Duplicate` (`__ALERTS__`) count/filter **only** real alert flags (`Window Mismatch`, `Duplicate (Nx)`, `SEQ Conflict`, `❄️ Freeze Conflict`) — excluding `SEQ 1/2`, `SHUT 1/2`, `BOOT 1/2`, `Ordered Seq`, `🇭🇰 Holiday`, and `OVERDUE`. Use `🔢 Sequenced (SEQ / SHUT / BOOT)` (`__SEQUENCED__`) in `#filterStatus` to filter sequenced servers.
- **Live & Overdue Status:**
  - `PATCH NOW` pulsing badge highlights servers whose `Time Windows` covers current local time (excluding `Patched` and `Skipped`).
  - `OVERDUE` badge highlights blank/pending servers past their window (excluding `Patched`, `Failed`, and `Skipped`).

## 5. UI, Layout & Color Standards
- **Header Layout (Strict 2 Zones — Left & Right):**
  - **Left Zone:** Full title `🛡️ Windows Server Patching Schedule Manager` + version pill + `Live · Firebase` status pill.
  - **Right Zone:** Quarter Cycle selector (`+ Next`, `🗑️`), `+ Add`, segmented Operations cluster (`↩` Undo, `↪` Redo, `🩺 SOP`, `📦 KBs`, `❄️ Freeze`, `📋` Log), segmented Excel cluster (`📂 Import`, `⬇ .xlsx`), and segmented View/Security icon cluster (`📊`, `🌙`/`☀️`, `🔒`).
- **Weekly Batches & Shift Focus Strip:**
  - **Left:** `📅 Weekly Batches` (`All Weeks` + weekly cards; bold blue left border highlights the **`NEXT`** batch card, NOT `WD` cards; empty Change Freeze weeks render as greyed-out unselectable `FREEZE` cards; on desktop `> 1024px`, `syncWeekPillsDensity()` + `ResizeObserver` auto-compacts `#weekPills` via `.desktop-compact` / `.desktop-dense` to stay on 1 line when many cards exist — keep `.week-batch-card` transitions strictly visual, never `transition: all`; on narrow/mobile viewports `<= 1024px`, `.week-strip-wrap` stacks vertically and `#weekPills` compacts into a multi-column small-card grid; on mobile `<= 720px`, unpin only `tbody td.sticky-col-1/2/3` while keeping `thead th.sticky-col-1/2/3` vertically sticky at `top: 0`).
  - **Table Row Hover:** Clean full-row inset color highlight across all columns (`rgba(37, 99, 235, 0.14)` in Light Mode, `rgba(96, 165, 250, 0.18)` in Dark Grey Mode) with no top/bottom/left hover lines.
  - **Right (`margin-left: auto`):** `🎯 Shift Focus` 1-click engineer pills (`Andy`, `Don`, `Fung`, `Operator`). Clicking an engineer immediately enters Shift Focus (`Pending & Failed` in active shift week, charts collapsed); clicking again exits and restores prior filters/charts.
- **Engineer Color Mapping (Consistent Across `By`, `PATCH NOW`, Charts & Shift Focus):**
  - `Andy`: Blue (`#0284C7`)
  - `Don`: Orange (`#EA580C` / `#F97316`)
  - `Fung`: Purple (`#7C3AED`)
  - `Operator`: Teal (`#0D9488`)
  - `Unassigned` live window: Red (`#DC2626`)
- **Status Colors:**
  - `Patched`: Green
  - `Failed`: Red
  - `Skipped`: Yellow (`#FEF08A` / `#854D0E` in Light Mode; `#713F12` / `#FDE047` in Dark Mode; `#EAB308` accent bar)
- **Status Reason Badges:**
  - Selecting `Failed` or `Skipped` prompts `#statusReasonModal` with quick presets.
  - Render `📝 Failed Reason` / `📝 Skipped Reason` (or `+ Failed Reason` / `+ Skipped Reason`) at the **top of the `Remarks` column** (NOT in the `Status` column), with hover tooltip (`#statusReasonTooltip`) and click-to-edit.
- **Theme Support (Light & Dark Grey Mode):**
  - Dark mode (`body.dark-mode`, stored in `patching_schedule_theme_v527`) uses soft charcoal-slate dark grey (`#1A212E` background, `#232C3C` cards), **never pure `#000000` black**.
  - Always ensure new UI components support both Light Mode and `body.dark-mode`.

## 6. Performance & Reliability Invariants
- **Zero-Rebuild Selection:** Row selection (`handleRowCheckboxClick`, `toggleSelectAllVisible`, `selectWeekServers`, `clearSelection`) must call `syncSelectionUI()` — never `renderTable()`.
- **Batched Textarea Sizing:** `applyRowHeights()` must batch writes -> single read pass -> batch writes to avoid layout thrashing.
- **CSS-Variable Sticky Columns:** Update `--sticky-col2-left` and `--sticky-col3-left` on `:root` inside `syncStickyOffsets()` instead of looping DOM cells.
- **Undo / Redo History:** Every data-mutating action must call `pushUndoSnapshot(label)` before mutating `appState.servers`. Both `undoStack` and `redoStack` (15 steps max) clear on quarter switch and workspace lock.
- **Keyboard Shortcuts:** Maintain `Ctrl+Z` (Undo), `Ctrl+Y` / `Ctrl+Shift+Z` (Redo), `/` (focus Search when not typing), and `Escape` (close active modal/drawer).
- **Caching & Invalidation:** Always call `invalidateSopCache()` after mutating `appState.customSops` and `invalidateBlackoutCache()` after mutating `appState.blackoutSettings`. Reuse `serversByWeek` from `getSortedAndGrouped()` instead of repeated `enriched.filter()`, and skip hidden chart DOM rebuilds (`_chartsDirty`) until expanded.
- **No Raw Control Characters:** Verify generated HTML has zero stray control characters and valid JS syntax before finishing any edit.
