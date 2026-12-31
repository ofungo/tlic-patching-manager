#!/usr/bin/env node
/**
 * Static checks & pure-function unit tests for index.html (v5.63)
 * Zero dependencies — runs on Node.js 22+ locally and in GitHub Actions CI.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync('index.html', 'utf8');
let passed = 0;

function test(name, fn) {
  fn();
  passed++;
}

function deepEqual(actual, expected, msg) {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(actual)), JSON.parse(JSON.stringify(expected)), msg);
}

// ---------- Static & Security Contract Checks ----------
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainScript = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

test('static: zero stray control characters', () => {
  const bad = [...html].filter(ch => {
    const c = ch.charCodeAt(0);
    return c < 32 && ch !== '\n' && ch !== '\r' && ch !== '\t';
  });
  assert.equal(bad.length, 0);
});

test('static: valid JS syntax in inline script', () => {
  assert.equal(scripts.length, 1);
  new vm.Script(mainScript, { filename: 'index.html' });
});

test('static: version markers consistent (v5.63)', () => {
  assert.ok(html.includes('<title>Windows Server Patching Schedule Manager (v5.63)</title>'));
  assert.ok(html.includes('<span class="ver-pill">v5.63</span>'));
  assert.ok(html.includes("document.title = `${prof.title} (v5.63)`;"));
  assert.ok(html.includes("appVersion: 'v5.63'"));
});

test('static: CSP meta tag present', () => {
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'));
  assert.ok(html.includes("object-src 'none'"));
  assert.ok(html.includes("base-uri 'self'"));
});

test('static: CDN scripts use pinned SRI hashes & crossOrigin', () => {
  assert.ok(html.includes('xlsx-js-style@1.2.0/dist/xlsx.bundle.js'));
  assert.ok(html.includes("script.integrity = 'sha384-"));
  assert.ok(html.includes("script.crossOrigin = 'anonymous'"));
  assert.ok(html.includes('xlsx-0.20.2/package/dist/xlsx.full.min.js'));
  assert.ok(html.includes("fallbackScript.integrity = 'sha384-"));
  assert.ok(html.includes("fallbackScript.crossOrigin = 'anonymous'"));
});

test('static: #fb= hash stripped immediately in loadFirebaseConfig', () => {
  const fnStart = mainScript.indexOf('function loadFirebaseConfig()');
  const fnEnd = mainScript.indexOf('function toggleSecretVisibility()', fnStart);
  const fnSrc = mainScript.slice(fnStart, fnEnd);
  assert.ok(fnSrc.includes('history.replaceState'));
});

test('static: secret never toasted verbatim on connect', () => {
  assert.ok(!html.includes('to ${secretSeg} / ${roomSeg}'));
  assert.ok(!html.includes('to ${secret} / ${room}'));
});

test('static: 12-column Consolidated Schedule Excel header contract preserved', () => {
  const expectedHeaders = "['No', 'Hostname', 'IP Address', 'Operating System', 'Application', 'Maintenance Windows', 'Time Windows', 'OS Sheet', 'SOP Notes', 'Remarks', 'By', 'Status']";
  assert.ok(html.includes(expectedHeaders));
});

test('static: HTML colgroup defaults match OS=215px, Application=105px, and Remarks=280px', () => {
  const m = html.match(/<colgroup id="scheduleColGroup">([\s\S]*?)<\/colgroup>/);
  assert.ok(m);
  const widths = [...m[1].matchAll(/width:\s*(\d+)px/g)].map(x => parseInt(x[1], 10));
  assert.equal(widths.length, 14);
  assert.equal(widths[4], 215);
  assert.equal(widths[5], 105);
  assert.equal(widths[10], 280);
});

test('static: RFC 5737 TEST-NET demo rows present, Windows SOP catalog empty, Unix starter SOPs intact', () => {
  assert.ok(html.includes('PRD-WEB-01') && html.includes('192.0.2.11'));
  assert.ok(html.includes('PRD-RHEL-01') && html.includes('192.0.2.31'));
  assert.ok(html.includes('const HEALTH_CHECK_SOP_CATALOG = [];'));
  assert.ok(!html.includes('WIN-IIS-HC') && !html.includes('WIN-SQL-HC') && !html.includes('WIN-AD-HC') && !html.includes('WIN-APP-HC'));
  assert.ok(html.includes('UNIX-RHEL-HC') && html.includes('UNIX-AIX-HC') && html.includes('UNIX-VIOS-HC') && html.includes('UNIX-SOL-HC'));
});

// ---------- Helper extraction via VM ----------
function sliceBetween(startStr, endStr) {
  const s = mainScript.indexOf(startStr);
  assert.ok(s >= 0, `Start marker not found: ${startStr}`);
  const e = mainScript.indexOf(endStr, s);
  assert.ok(e > s, `End marker not found: ${endStr}`);
  return mainScript.slice(s, e);
}

const escapeBlock = sliceBetween('function escapeHtml(str)', 'function updateField(');
const fbKeyBlock = sliceBetween('function fbEncodeKey(k)', 'function applyRemoteWorkspacePayload(');
const secretGenBlock = sliceBetween('function generateStrongTeamSecret(', 'function updateSecretStrengthHint(');
const mergeBlock = sliceBetween('function mergeConflictCycles(', 'async function resolveSyncConflict(');
const unixGrpBlock = sliceBetween('const UNIX_OS_GROUPS = [', 'function renderCharts(');
const importNormBlock = sliceBetween('function normalizeImportedStatus(', 'function handleImport(');
const validateBackupBlock = sliceBetween('function validateWorkspaceBackupPayload(', 'function updateBackupHygieneUI(');
const colWidthsBlock = sliceBetween('const DEFAULT_COL_WIDTHS = [', 'const COL_WIDTHS_KEY =');
const monthsLine = mainScript.match(/const MONTHS\s*=\s*\{[\s\S]*?\};/);
assert.ok(monthsLine, 'MONTHS map not found');
const isoWeekBlock = sliceBetween('function getISOWeekInfo(', 'function getWeekendDatesFromISO(');
const parseStartBlock = sliceBetween('function parseStartDateToken(', 'function detectDateDayOffset(');
const detectEnvBlock = sliceBetween('function detectEnvironment(', 'function parseSequenceNumber(');
const unixScopeBlock = sliceBetween('function filterUnixRequestScope(', 'function onRolloverTargetLabelInput(');

const ctx = {
  console,
  crypto: { getRandomValues: (arr) => crypto.randomFillSync(arr) },
  clientSessionId: 'client_local',
  _lastSyncedRev: 5,
  getSyncActorName: () => 'Andy',
  Date
};
vm.createContext(ctx);
vm.runInContext([
  monthsLine[0],
  escapeBlock,
  fbKeyBlock,
  secretGenBlock,
  mergeBlock,
  unixGrpBlock,
  importNormBlock,
  validateBackupBlock,
  colWidthsBlock,
  isoWeekBlock,
  parseStartBlock,
  detectEnvBlock,
  unixScopeBlock,
  `this.__api = {
    escapeHtml, escapeJsAttr, isValidIpAddress,
    fbEncodeKey, fbDecodeKey, sanitizePayloadForFirebase, restorePayloadFromFirebase,
    generateStrongTeamSecret, mergeConflictCycles,
    UNIX_OS_GROUPS, getUnixOsPlatformGroup, shortenAxisLabel,
    normalizeImportedStatus, parseStatusReasonFromRemarks,
    validateWorkspaceBackupPayload, DEFAULT_COL_WIDTHS, DEFAULT_UNIX_COL_WIDTHS,
    getISOWeekInfo, parseStartDateToken,
    filterUnixRequestScope, buildUnixRequestAutoName
  };`
].join('\n'), ctx);

const api = ctx.__api;

// ---------- escapeHtml & escapeJsAttr ----------
test('escapeHtml escapes &, ", \', <, >', () => {
  assert.equal(api.escapeHtml(`a&b"c'd<e>f`), 'a&amp;b&quot;c&#39;d&lt;e&gt;f');
  assert.equal(api.escapeHtml(''), '');
  assert.equal(api.escapeHtml(null), '');
});

test('escapeJsAttr escapes backslashes, quotes, and newlines safely', () => {
  const payload = "O'Brien\\path\nline2\"<tag>";
  const out = api.escapeJsAttr(payload);
  assert.ok(!out.includes("'"));
  assert.ok(!out.includes('"'));
  assert.ok(!out.includes('<'));
  assert.ok(out.includes('\\\\path'));
  assert.ok(out.includes('\\nline2'));
  assert.ok(out.includes('\\&#39;'));
});

// ---------- isValidIpAddress ----------
test('isValidIpAddress accepts blank, IPv4, CIDR, IPv6', () => {
  assert.equal(api.isValidIpAddress(''), true);
  assert.equal(api.isValidIpAddress('192.0.2.10'), true);
  assert.equal(api.isValidIpAddress('198.51.100.0/24'), true);
  assert.equal(api.isValidIpAddress('203.0.113.255'), true);
  assert.equal(api.isValidIpAddress('2001:db8::1'), true);
  assert.equal(api.isValidIpAddress('2001:db8::/32'), true);
});

test('isValidIpAddress rejects obvious typos', () => {
  assert.equal(api.isValidIpAddress('999.1.1.1'), false);
  assert.equal(api.isValidIpAddress('192.0.2.256'), false);
  assert.equal(api.isValidIpAddress('192.0.2'), false);
  assert.equal(api.isValidIpAddress('192.0.2.1/33'), false);
  assert.equal(api.isValidIpAddress('not-an-ip'), false);
  assert.equal(api.isValidIpAddress('192.0.2.1 192.0.2.2'), false);
});

// ---------- generateStrongTeamSecret ----------
test('generateStrongTeamSecret returns >= 32 URL-safe random chars', () => {
  const a = api.generateStrongTeamSecret(32);
  const b = api.generateStrongTeamSecret(32);
  assert.equal(a.length, 32);
  assert.match(a, /^[A-Za-z0-9_-]{32}$/);
  assert.notEqual(a, b);
  assert.equal(api.generateStrongTeamSecret(8).length, 24, 'enforces min length 24');
});

// ---------- fbEncodeKey / fbDecodeKey ----------
test('Firebase key encoding round-trips forbidden characters including dots', () => {
  const keys = ['AIX 7.2', 'a$b#c[d]e/f.g', 'RHEL 8', 'Solaris 11.4'];
  for (const k of keys) {
    const enc = api.fbEncodeKey(k);
    assert.ok(!/[.$#\[\]/]/.test(enc), `Encoded key still has forbidden char: ${enc}`);
    assert.equal(api.fbDecodeKey(enc), k);
  }
});

test('sanitizePayloadForFirebase & restorePayloadFromFirebase round-trip nested objects', () => {
  const input = { kbPlan: { 'AIX 7.2': { cu: '7200-05' }, 'a/b$c': { extra: 'ok' } }, undefDrop: undefined, list: [1, { 'x.y': 2 }] };
  const sanitized = api.sanitizePayloadForFirebase(input);
  assert.ok(!('undefDrop' in sanitized));
  assert.ok('AIX 7__DOT__2' in sanitized.kbPlan);
  const restored = api.restorePayloadFromFirebase(sanitized);
  deepEqual(restored, { kbPlan: { 'AIX 7.2': { cu: '7200-05' }, 'a/b$c': { extra: 'ok' } }, list: [1, { 'x.y': 2 }] });
});

// ---------- mergeConflictCycles ----------
test('mergeConflictCycles preserves remote-only rows and local edits', () => {
  const remote = {
    activeCycle: '2026_Q4',
    rev: 7,
    cycles: {
      '2026_Q4': {
        label: '2026 Q4',
        servers: [
          { id: 1, hostname: 'PRD-WEB-01', status: 'Patched' },
          { id: 2, hostname: 'PRD-WEB-02', status: '' }
        ]
      }
    }
  };
  const local = {
    activeCycle: '2026_Q4',
    cycles: {
      '2026_Q4': {
        label: '2026 Q4',
        servers: [
          { id: 1, hostname: 'PRD-WEB-01', status: 'Patched' },
          { id: 3, hostname: 'PRD-DB-01', status: 'Failed' }
        ]
      }
    }
  };
  const merged = api.mergeConflictCycles(local, remote);
  assert.equal(merged.rev, 8);
  assert.equal(merged.updatedByName, 'Andy');
  deepEqual(merged.cycles['2026_Q4'].servers.map(s => s.hostname), ['PRD-WEB-01', 'PRD-WEB-02', 'PRD-DB-01']);
});

test('mergeConflictCycles re-IDs different hostnames colliding on numeric id', () => {
  const remote = { activeCycle: 'C1', rev: 2, cycles: { C1: { servers: [{ id: 1, hostname: 'HOST-A', status: '' }] } } };
  const local = { activeCycle: 'C1', cycles: { C1: { servers: [{ id: 1, hostname: 'HOST-B', status: '' }] } } };
  const merged = api.mergeConflictCycles(local, remote);
  assert.equal(merged.cycles.C1.servers.length, 2);
  deepEqual(merged.cycles.C1.servers.map(s => s.hostname), ['HOST-A', 'HOST-B']);
  assert.notEqual(merged.cycles.C1.servers[0].id, merged.cycles.C1.servers[1].id);
});

// ---------- parseStartDateToken (cross-month & cross-year) ----------
test('parseStartDateToken parses single-month, cross-month, cross-year, ISO, and DMY dates', () => {
  deepEqual(api.parseStartDateToken('14-15 Nov 2026 - Saturday 10:00'), { year: 2026, monIdx: 10, day1: 14, hasRange: true });
  deepEqual(api.parseStartDateToken('30 Jan-1 Feb 2027'), { year: 2027, monIdx: 0, day1: 30, hasRange: true });
  deepEqual(api.parseStartDateToken('28 Feb-1 Mar 2027'), { year: 2027, monIdx: 1, day1: 28, hasRange: true });
  deepEqual(api.parseStartDateToken('30 Dec 2026-1 Jan 2027'), { year: 2026, monIdx: 11, day1: 30, hasRange: true });
  deepEqual(api.parseStartDateToken('31 Dec-2 Jan 2027'), { year: 2026, monIdx: 11, day1: 31, hasRange: true });
  deepEqual(api.parseStartDateToken('2027-03-14'), { year: 2027, monIdx: 2, day1: 14, hasRange: false });
  deepEqual(api.parseStartDateToken('14/03/2027'), { year: 2027, monIdx: 2, day1: 14, hasRange: false });
  assert.equal(api.parseStartDateToken('TBC'), null);
});

// ---------- getISOWeekInfo ----------
test('getISOWeekInfo handles year boundary cleanly', () => {
  const w1 = api.getISOWeekInfo(new Date(Date.UTC(2026, 11, 31)));
  assert.equal(w1.isoYear, 2026);
  assert.equal(w1.isoWeek, 53);
  const w2 = api.getISOWeekInfo(new Date(Date.UTC(2027, 0, 4)));
  assert.equal(w2.isoYear, 2027);
  assert.equal(w2.isoWeek, 1);
});

// ---------- Unix 2-tier OS grouping & shortenAxisLabel ----------
test('getUnixOsPlatformGroup keeps VIOS separate from AIX', () => {
  assert.equal(api.UNIX_OS_GROUPS.length, 5);
  assert.equal(api.getUnixOsPlatformGroup({ osSheet: 'RHEL 6', os: 'Red Hat Enterprise Linux 6' }), 'RHEL');
  assert.equal(api.getUnixOsPlatformGroup({ osSheet: 'RHEL 8', os: 'Red Hat Enterprise Linux 8' }), 'RHEL');
  assert.equal(api.getUnixOsPlatformGroup({ osSheet: 'AIX 7.2', os: 'AIX 7.2' }), 'AIX');
  assert.equal(api.getUnixOsPlatformGroup({ osSheet: 'VIOS', os: 'IBM VIOS 3.1' }), 'VIOS');
  assert.equal(api.getUnixOsPlatformGroup({ osSheet: 'AIX VIOS', os: 'Virtual I/O Server' }), 'VIOS');
  assert.equal(api.getUnixOsPlatformGroup({ osSheet: 'Solaris 11', os: 'Oracle Solaris 11.4' }), 'Solaris');
  assert.equal(api.getUnixOsPlatformGroup({ osSheet: 'Custom', os: 'HP-UX' }), 'Other');
});

test('shortenAxisLabel stays generic with no company-specific rules', () => {
  assert.equal(api.shortenAxisLabel('Unassigned', 8), 'N/A');
  assert.equal(api.shortenAxisLabel('NIM Master', 8), 'NIM');
  assert.equal(api.shortenAxisLabel('YUM Repo', 8), 'YUM');
  assert.equal(api.shortenAxisLabel('BI/BIS Report', 8), 'BI/BIS');
  assert.equal(api.shortenAxisLabel('VeryLongAppName', 8), 'VeryLon…');
});

// ---------- Excel status & reason round-trip ----------
test('normalizeImportedStatus normalizes casing and aliases', () => {
  assert.equal(api.normalizeImportedStatus('patched'), 'Patched');
  assert.equal(api.normalizeImportedStatus('DONE'), 'Patched');
  assert.equal(api.normalizeImportedStatus('completed'), 'Patched');
  assert.equal(api.normalizeImportedStatus('fail'), 'Failed');
  assert.equal(api.normalizeImportedStatus('SKIP'), 'Skipped');
  assert.equal(api.normalizeImportedStatus('pending'), '');
});

test('parseStatusReasonFromRemarks round-trips Failed/Skipped reason tag', () => {
  deepEqual(
    api.parseStatusReasonFromRemarks('[Failed Reason: Snapshot failed]\nCheck disk', 'Failed'),
    { statusReason: 'Snapshot failed', remarks2: 'Check disk' }
  );
  deepEqual(
    api.parseStatusReasonFromRemarks('[Skipped Reason: Business freeze]', 'Skipped'),
    { statusReason: 'Business freeze', remarks2: '' }
  );
  deepEqual(
    api.parseStatusReasonFromRemarks('[Failed Reason: Ignore]\nNote', 'Patched'),
    { statusReason: '', remarks2: '[Failed Reason: Ignore]\nNote' }
  );
});

// ---------- validateWorkspaceBackupPayload ----------
test('validateWorkspaceBackupPayload accepts valid backups and rejects malformed ones', () => {
  assert.equal(api.validateWorkspaceBackupPayload({ cycles: { Q1: { servers: [{ id: 1 }] } } }).ok, true);
  assert.equal(api.validateWorkspaceBackupPayload({ servers: [{ id: 1 }] }).ok, true);
  assert.equal(api.validateWorkspaceBackupPayload(null).ok, false);
  assert.equal(api.validateWorkspaceBackupPayload([]).ok, false);
  assert.equal(api.validateWorkspaceBackupPayload({}).ok, false);
  assert.equal(api.validateWorkspaceBackupPayload({ cycles: { Q1: { servers: 'bad' } } }).ok, false);
  assert.equal(api.validateWorkspaceBackupPayload({ cycles: { Q1: { servers: [42] } } }).ok, false);
  assert.equal(api.validateWorkspaceBackupPayload({ servers: [null] }).ok, false);
});

// ---------- Column width defaults & migration ----------
test('DEFAULT_COL_WIDTHS keeps Windows OS=215 / Unix OS=245, Application=105, and Remarks=280 and migrates narrow saved widths', () => {
  assert.equal(api.DEFAULT_COL_WIDTHS.length, 14);
  assert.equal(api.DEFAULT_COL_WIDTHS[4], 215);
  assert.equal(api.DEFAULT_COL_WIDTHS[5], 105);
  assert.equal(api.DEFAULT_COL_WIDTHS[10], 280);
  assert.equal(api.DEFAULT_UNIX_COL_WIDTHS.length, 14);
  assert.equal(api.DEFAULT_UNIX_COL_WIDTHS[4], 245);
  assert.equal(api.DEFAULT_UNIX_COL_WIDTHS[5], 105);
  assert.equal(api.DEFAULT_UNIX_COL_WIDTHS[10], 280);
  const fnStart = mainScript.indexOf('const DEFAULT_COL_WIDTHS = [');
  const fnEnd = mainScript.indexOf('function initColumnResizers()', fnStart);
  const testRun = (unix, initMap) => {
    const store = { ...initMap };
    let applied = null;
    const wCtx = {
      isUnixPlatform: () => unix,
      localStorage: {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = v; }
      },
      __capture: (w) => { applied = w; }
    };
    vm.createContext(wCtx);
    vm.runInContext(
      mainScript.slice(fnStart, fnEnd) +
      '\napplyColumnWidths = __capture;\nloadAndApplyPlatformColumnWidths();',
      wCtx
    );
    return { store, applied };
  };
  const winRes = testRun(false, {
    patching_schedule_v40_col_widths: JSON.stringify([34, 36, 140, 108, 185, 82, 185, 230, 112, 254, 135, 70, 84, 30])
  });
  assert.equal(winRes.applied[4], 215);
  assert.equal(winRes.applied[5], 105);
  assert.equal(winRes.applied[10], 280);
  assert.ok(winRes.store.patching_schedule_v40_col_widths);
  const unixRes = testRun(true, {
    patching_schedule_v40_col_widths_unix: JSON.stringify([34, 36, 140, 108, 215, 82, 185, 230, 112, 254, 135, 70, 84, 30])
  });
  assert.equal(unixRes.applied[4], 245);
  assert.equal(unixRes.applied[5], 105);
  assert.equal(unixRes.applied[10], 280);
  assert.ok(unixRes.store.patching_schedule_v40_col_widths_unix);
});

// ---------- v5.59 Unix Request Scope Picker & Auto-Naming ----------
test('filterUnixRequestScope filters multi-select platforms, exact sheets, envs, apps, and checked rows', () => {
  const rows = [
    { id: 1, hostname: 'PRD-RHEL-01', osSheet: 'RHEL 8', os: 'Red Hat Enterprise Linux 8', app: 'Core API' },
    { id: 2, hostname: 'UAT-RHEL-02', osSheet: 'RHEL 6', os: 'Red Hat Enterprise Linux 6', app: 'Web' },
    { id: 3, hostname: 'DR-AIX-01', osSheet: 'AIX 7.2', os: 'AIX 7.2', app: 'ERP DB' },
    { id: 4, hostname: 'UAT-VIO-01', osSheet: 'VIOS', os: 'IBM VIOS 3.1', app: 'VIOS' },
    { id: 5, hostname: 'PRD-SOL-01', osSheet: 'Solaris 11', os: 'Oracle Solaris 11', app: 'Billing' }
  ];
  deepEqual(api.filterUnixRequestScope(rows, {}, null).map(r => r.id), [1, 2, 3, 4, 5]);
  deepEqual(api.filterUnixRequestScope(rows, { platforms: new Set(['RHEL', 'VIOS']) }, null).map(r => r.id), [1, 2, 4]);
  deepEqual(api.filterUnixRequestScope(rows, { platforms: new Set(['RHEL']), sheets: new Set(['RHEL 8']) }, null).map(r => r.id), [1]);
  deepEqual(api.filterUnixRequestScope(rows, { envs: new Set(['UAT', 'DR']) }, null).map(r => r.id), [2, 3, 4]);
  deepEqual(api.filterUnixRequestScope(rows, { app: 'ERP DB' }, null).map(r => r.id), [3]);
  deepEqual(api.filterUnixRequestScope(rows, { checkedOnly: true }, new Set([2, 5])).map(r => r.id), [2, 5]);
  deepEqual(api.filterUnixRequestScope(rows, { platforms: new Set(['AIX']), envs: new Set(['PRD']) }, null).map(r => r.id), []);
});

test('buildUnixRequestAutoName formats intuitive campaign names', () => {
  const dt = new Date(2026, 11, 30); // 2026-12
  assert.equal(api.buildUnixRequestAutoName({}, dt), '2026-12 Unix Patch Request');
  assert.equal(api.buildUnixRequestAutoName({ checkedOnly: true }, dt), '2026-12 Selected Unix Patch');
  assert.equal(api.buildUnixRequestAutoName({ platforms: new Set(['RHEL']), envs: new Set(['UAT']) }, dt), '2026-12 RHEL UAT Patch');
  assert.equal(api.buildUnixRequestAutoName({ platforms: new Set(['VIOS', 'AIX']), envs: new Set(['DR', 'UAT']) }, dt), '2026-12 AIX+VIOS UAT+DR Patch');
  assert.equal(api.buildUnixRequestAutoName({ platforms: new Set(['RHEL']), sheets: new Set(['RHEL 8']) }, dt), '2026-12 RHEL 8 Patch');
});

// ---------- v5.60 SOP & Step Delete / Restore Controls ----------
test('static + logic: SOP delete, step remove, and restore built-ins work with __DELETED__ sentinel', () => {
  assert.ok(html.includes('function deleteSopProcedure(code, fromEditor = false)'));
  assert.ok(html.includes('function removeSingleSopStep(code, stepIdx)'));
  assert.ok(html.includes('function restoreDeletedBuiltInSops()'));
  assert.ok(html.includes('function getDeletedBuiltInSopCount()'));
  assert.ok(html.includes('id="sopEditResetBtn"'));
  assert.ok(html.includes('hc-step-del-btn'));
  assert.ok(html.includes('hc-del-sop-btn'));

  // Test getAllSopProcedures filtering logic directly via VM
  const getAllSrc = sliceBetween('function getAllSopProcedures()', 'function matchHealthCheckProcedures(');
  const sopCtx = {
    _sopCatalogCache: null,
    _sopHostMapCache: null,
    getBuiltInSopCatalog: () => [
      { code: 'UNIX-RHEL-HC', title: 'RHEL', steps: [{ label: 's1' }] },
      { code: 'UNIX-SOL-HC', title: 'SOL', steps: [{ label: 's1' }] }
    ],
    normalizeSopProcedure: (obj, base) => ({ ...base, ...obj, code: obj.code || base.code, steps: obj.steps || base.steps || [] }),
    appState: {
      customSops: {
        'UNIX-SOL-HC': '__DELETED__',
        'CUSTOM-01': { code: 'CUSTOM-01', title: 'My SOP', steps: [{ label: 'c1' }] }
      }
    }
  };
  vm.createContext(sopCtx);
  vm.runInContext(getAllSrc + '\nthis.res = getAllSopProcedures();', sopCtx);
  deepEqual(sopCtx.res.map(p => p.code), ['UNIX-RHEL-HC', 'CUSTOM-01']);
});

// ---------- v5.61 Unix Master Source, Horizontal Version Chart & Lucide SVG Icons ----------
test('v5.61: getDefaultUnixMasterCycleKey picks master, widest cycle, or __ALL_CYCLES__', () => {
  const fnSrc = sliceBetween('function getDefaultUnixMasterCycleKey(', 'function getUnixRequestSourceServers(');
  const srcCtx = { getUnixOsPlatformGroup: api.getUnixOsPlatformGroup };
  vm.createContext(srcCtx);
  vm.runInContext(fnSrc + '\nthis.pick = getDefaultUnixMasterCycleKey;', srcCtx);

  const withMaster = {
    Unix_Master_Inventory: {
      label: 'Unix Master Inventory',
      servers: [
        { osSheet: 'RHEL 8' }, { osSheet: 'AIX 7.2' }, { osSheet: 'VIOS' }, { osSheet: 'Solaris 11' }
      ]
    },
    '2026_DEC_RHEL': {
      label: '2026-DEC Patch Request',
      servers: [{ osSheet: 'RHEL 8' }, { osSheet: 'RHEL 7' }]
    }
  };
  assert.equal(srcCtx.pick(withMaster, '2026_DEC_RHEL'), 'Unix_Master_Inventory');

  const splitCycles = {
    RHEL_Only: { label: 'RHEL Batch', servers: [{ osSheet: 'RHEL 8' }] },
    AIX_Only: { label: 'AIX Batch', servers: [{ osSheet: 'AIX 7.2' }] }
  };
  assert.equal(srcCtx.pick(splitCycles, 'RHEL_Only'), '__ALL_CYCLES__');

  const widestCycle = {
    Wide: { label: 'All Unix Q1', servers: [{ osSheet: 'RHEL 8' }, { osSheet: 'AIX 7.2' }, { osSheet: 'Solaris 11' }] },
    Small: { label: 'RHEL Only', servers: [{ osSheet: 'RHEL 8' }] }
  };
  assert.equal(srcCtx.pick(widestCycle, 'Small'), 'Wide');
});

test('v5.61: Unix OS chart defaults to version mode and renders horizontal h-bar-list', () => {
  assert.ok(html.includes("let _unixOsChartMode = 'version';"));
  assert.ok(html.includes('id="unixOsBtnVersion" onclick="setUnixOsChartMode(\'version\')">Version</button>'));
  const unixRenderBlock = sliceBetween('// Unix 5-card layout: KPI | OS Version/Platform (horizontal)', "const engDefs = [");
  assert.ok(unixRenderBlock.includes("osChartEl.className = 'h-bar-list';"));
  assert.ok(!unixRenderBlock.includes("osChartEl.className = 'weekly-bars v-bar-chart';"));
  assert.ok(html.includes('#osSheetCard .h-bar-list'));
});

test('v5.61: Lucide SVG sprite & uiIcon present, zero pictorial emojis in static HTML markup', () => {
  assert.ok(html.includes('id="uiIconSprite"'));
  assert.ok(html.includes('function uiIcon(name, size = 14'));
  assert.ok(html.includes("const FREEZE_ICON_SVG = uiIcon('snowflake', 11, 'freeze-ico-svg');"));
  const staticMarkup = html.slice(0, html.indexOf('<script>'));
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2702}-\u{270F}\u{2728}\u{2744}\u{274C}\u{2795}\u{23ED}\u{23EE}\u{23F3}\u{2B06}\u{2B07}\u{1F1E6}-\u{1F1FF}]/gu;
  const hits = staticMarkup.match(emojiRe) || [];
  assert.equal(hits.length, 0, `Found static HTML emojis: ${hits.join(', ')}`);
});

// ---------- v5.62 Rounded E Fork, Bulk Notes, Unix Cur Version & SOP Icon Fix ----------
test('v5.62: buildSeqForkPath generates rounded E fork with middle row prongs', () => {
  const fnSrc = sliceBetween('function buildSeqForkPath(', 'function getHostnameContentMidY(');
  const fCtx = {};
  vm.createContext(fCtx);
  vm.runInContext(fnSrc + '\nthis.build = buildSeqForkPath;', fCtx);

  const p2 = fCtx.build(60, [10, 50]);
  assert.ok(p2.includes('Q 3.80 10.00'));
  assert.ok(p2.includes('Q 3.80 50.00'));
  assert.equal((p2.match(/M 3\.80 /g) || []).length, 0, '2 rows should have 0 middle prongs');

  const p3 = fCtx.build(100, [10, 50, 90]);
  assert.equal((p3.match(/M 3\.80 50\.00 L 11\.80 50\.00/g) || []).length, 1, '3 rows should have 1 middle prong');

  const p4 = fCtx.build(140, [10, 50, 90, 130]);
  assert.equal((p4.match(/M 3\.80 /g) || []).length, 2, '4 rows should have 2 middle prongs');
});

test('v5.62: applyBulkTextOperation handles keep, append, prepend, replace, remove_text, clear', () => {
  const fnSrc = sliceBetween('function applyBulkTextOperation(', 'function formatUnixCurrentShortTag(');
  const bCtx = {};
  vm.createContext(bCtx);
  vm.runInContext(fnSrc + '\nthis.op = applyBulkTextOperation;', bCtx);

  assert.equal(bCtx.op('Line A', 'keep', 'X', true), 'Line A');
  assert.equal(bCtx.op('Line A', 'clear', 'X', true), '');
  assert.equal(bCtx.op('Line A', 'replace', 'New', true), 'New');
  assert.equal(bCtx.op('Line A', 'append', 'Line B', true), 'Line A\nLine B');
  assert.equal(bCtx.op('Line A\n[HC: UNIX-RHEL-HC]', 'append', '[HC: UNIX-RHEL-HC]', true), 'Line A\n[HC: UNIX-RHEL-HC]');
  assert.equal(bCtx.op('Line A', 'prepend', 'Top Note', true), 'Top Note\nLine A');
  assert.equal(bCtx.op('Keep me\nOld tag\nAlso keep', 'remove_text', 'Old tag', true), 'Keep me\nAlso keep');
  assert.equal(bCtx.op('Site: CTT | Temp note', 'remove_text', '| Temp note', true), 'Site: CTT');
});

test('v5.62: Unix current version partial merge and unpatch revert preserve kernel on config-only patch', () => {
  const fnSrc = sliceBetween('function formatUnixCurrentShortTag(', 'function syncUnixVersionToMasterInventory(');
  const uCtx = {};
  vm.createContext(uCtx);
  vm.runInContext(fnSrc + '\nthis.fmt = formatUnixCurrentShortTag; this.merge = mergeUnixPatchIntoCurrentVersion; this.rev = revertUnixVersionOnUnpatch;', uCtx);

  const srv = { currentRelease: 'RHEL 8.9', currentKernel: '4.18.0-513.el8_9' };
  assert.equal(uCtx.fmt(srv), '8.9');

  // Config-only patch (only cu set, ssu empty) must keep existing kernel!
  const m1 = uCtx.merge(srv, { cu: 'RHEL 8.10', ssu: '' });
  assert.equal(m1.changed, true);
  assert.equal(srv.currentRelease, 'RHEL 8.10');
  assert.equal(srv.currentKernel, '4.18.0-513.el8_9');

  // Revert restores pre-patch snapshot cleanly
  const r1 = uCtx.rev(srv);
  assert.equal(r1.reverted, true);
  assert.equal(srv.currentRelease, 'RHEL 8.9');
  assert.equal(srv.currentKernel, '4.18.0-513.el8_9');
  assert.equal('_prevVersionBeforePatch' in srv, false);

  // Full release + kernel update
  const m2 = uCtx.merge(srv, { cu: 'RHEL 8.10', ssu: '4.18.0-553.201.1.el8_10' });
  assert.equal(m2.changed, true);
  assert.equal(srv.currentRelease, 'RHEL 8.10');
  assert.equal(srv.currentKernel, '4.18.0-553.201.1.el8_10');
});

test('v5.62: static contracts for SOP icon click fix, Bulk Notes modal, Unix Cur Ver card & Tooltip hint', () => {
  assert.ok(html.includes("pointer-events: none;"));
  assert.ok(html.includes("closest('.sop-insert-btn')"));
  assert.ok(html.includes("closest('.tw-suggest-icon-btn')"));
  assert.ok(html.includes('id="bulkNotesModal"'));
  assert.ok(html.includes('id="srvCurVerCard"'));
  assert.ok(html.includes('id="kbGlobalTooltipHint"'));
  assert.ok(html.includes('id="srvKbExtraInput" rows="2"'));
  assert.ok(html.includes('class="kb-extra-inp kb-extra-ta"'));
});

test('v5.63: Unix empty Current Running tooltip hint, Save Version / Override label & per-platform column widths', () => {
  assert.ok(html.includes('.kbt-empty {'));
  assert.ok(html.includes('Not recorded yet — click pill to enter'));
  assert.ok(html.includes('id="srvKbSaveBtn"'));
  const saveMatches = html.match(/Save Version \/ Override/g) || [];
  assert.ok(saveMatches.length >= 2, 'Expected Save Version / Override in both applyPlatformChromeUI and openServerKbModal');
  assert.ok(html.includes('if (typeof loadAndApplyPlatformColumnWidths === \'function\') loadAndApplyPlatformColumnWidths();'));
  assert.ok(html.includes('function initColumnResizers() {\n  loadAndApplyPlatformColumnWidths();'));
});

console.log(`ALL_TESTS_PASSED: ${passed} test suites verified.`);
