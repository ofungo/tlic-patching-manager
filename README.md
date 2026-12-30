# Server Patching Schedule Manager

A single-file, zero-build web application (`index.html`) for planning and executing **Windows** and **Unix** (`RHEL`, `AIX`, `VIOS`, `Solaris`) server patching schedules. Hosted statically on GitHub Pages:

**Live URL:** https://ofungo.github.io/tlic-patching-manager/

## Security Model (Public Repo, Runtime Credentials)

This repository is **intentionally public** so GitHub Pages can serve it directly with zero build steps:

- **No production data, hostnames, internal IPs, Firebase URLs, or secrets** are committed in `index.html`. Demo rows use RFC 5737 documentation IPs (`192.0.2.x`, `198.51.100.x`, `203.0.113.x`) and generic starter SOP templates.
- All real schedules, custom Health Check SOPs, Change Freeze calendars, and Firebase credentials are entered **at runtime** and stored only in the user's browser (`localStorage` / `sessionStorage`) and their own Firebase Realtime Database.
- Share links (`#fb=...`) are stripped from the address bar immediately on load via `history.replaceState`.
- External Excel libraries load with pinned versions, `crossorigin="anonymous"`, and SHA-384 **Subresource Integrity (SRI)**. A Content-Security-Policy (`<meta http-equiv="Content-Security-Policy">`) restricts scripts, objects, form actions, and framing origins.
- Team sync uses Firebase **ETag (`if-match`) + monotonic `rev`** optimistic concurrency so concurrent edits prompt a conflict resolution banner (*Reload Latest / Smart Merge / Keep Mine*) instead of silently overwriting data.

### Recommended Firebase Realtime Database Rules

Open **Live · Firebase → Security, Recommended Firebase Rules & Rotate Secret** in the app to copy tailored rules. Minimum baseline:

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "<YOUR_32_CHAR_RANDOM_SECRET_KEY>": {
      ".read": true,
      ".write": true,
      "$roomNode": {
        ".validate": "newData.hasChildren() || newData.isString()"
      }
    }
  }
}
```

Use a 32+ character CSPRNG secret key (`🎲 Generate` in the Sync modal), and rotate it anytime via **Rotate Team Secret Key** if a share link is exposed.

## Key Features

- **Unified Windows & Unix Workspace:** Switch between `?platform=windows` and `?platform=unix` with isolated storage/SOPs/Firebase nodes and shared Change Freeze & HK Public Holiday calendars.
- **Excel Round-Trip (`.xlsx`):** Fixed 12-column `Consolidated Schedule` contract (`No`, `Hostname`, `IP Address`, `Operating System`, `Application`, `Maintenance Windows`, `Time Windows`, `OS Sheet`, `SOP Notes`, `Remarks`, `By`, `Status`), plus `Weekly Summary` and per-OS sheets.
- **Safety & Recovery:** Undo/Redo (15 steps), automatic pre-restore JSON snapshot with 1-click **Revert Last Restore**, backup age reminder (>30 days), and 15 MB client-side import safety limits.

## Local Checks & CI

Requires Node.js 22+ (no `npm install` needed):

```bash
node scripts/leak-guard.mjs
node scripts/test.mjs
```

Both checks run automatically on every push and pull request via [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
