#!/usr/bin/env node
/**
 * Zero-Leak Guard for public repository (v5.58)
 * Fails with exit code 1 if index.html, GEMINI.md, or README.md contains:
 *  - Private RFC 1918 IPv4 addresses (10.x, 172.16-31.x, 192.168.x)
 *  - Production hostname patterns (e.g. PRDV..., UATV..., DRVP...)
 *  - Hardcoded company/internal identifiers or non-placeholder Firebase URLs
 *  - Unsafe DOM sinks (eval, document.write, unescaped single-quoted onclick args)
 * RFC 5737 TEST-NET documentation IPs (192.0.2.x, 198.51.100.x, 203.0.113.x) are allowed.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGET_FILES = ['index.html', 'GEMINI.md', 'README.md'];

const LEAK_RULES = [
  {
    name: 'Private IPv4 (RFC 1918)',
    files: ['index.html', 'GEMINI.md', 'README.md'],
    re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})\b/g,
    allow: (m) => false
  },
  {
    name: 'Production hostname pattern',
    files: ['index.html', 'GEMINI.md', 'README.md'],
    re: /\b(?:PRD|UAT|DR)[VP][A-Z0-9]{5,}\b/g,
    allow: (m) => false
  },
  {
    name: 'Internal/company identifier',
    files: ['index.html', 'GEMINI.md', 'README.md'],
    re: /tahoelife|\btahoe\b|life\s*21|cheque\s*21|sunsystems|wiseworkflow|ebaotech|\batos\b|svc\.sunsystems|\boper0[12]\b/gi,
    allow: (m) => false
  },
  {
    name: 'Real Firebase RTDB URL',
    files: ['index.html', 'GEMINI.md', 'README.md'],
    re: /https?:\/\/[^\s'"<>`]+(?:firebaseio\.com|firebasedatabase\.app)/gi,
    allow: (m) => m.includes('your-project-default-rtdb')
  },
  {
    name: 'Unsafe eval / document.write',
    files: ['index.html'],
    re: /\beval\s*\(|document\.write\s*\(/g,
    allow: (m) => false
  },
  {
    name: 'Raw escapeHtml inside single-quoted onclick JS arg (use escapeJsAttr)',
    files: ['index.html'],
    re: /onclick="[^"]*'\$\{escapeHtml\(/g,
    allow: (m) => false
  }
];

let totalFailures = 0;

for (const relPath of TARGET_FILES) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) continue;
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);

  for (const rule of LEAK_RULES) {
    if (!rule.files.includes(relPath)) continue;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      rule.re.lastIndex = 0;
      let match;
      while ((match = rule.re.exec(line)) !== null) {
        const hit = match[0];
        if (rule.allow && rule.allow(hit, line)) continue;
        console.error(`[FAIL] ${rule.name} in ${relPath}:${i + 1} -> ${hit}`);
        totalFailures++;
      }
    }
  }
}

if (totalFailures > 0) {
  console.error(`\nLEAK_GUARD_FAILED: ${totalFailures} finding(s) detected.`);
  process.exit(1);
}

console.log('LEAK_GUARD_PASSED: 0 leaks or unsafe patterns found across ' + TARGET_FILES.join(', '));
