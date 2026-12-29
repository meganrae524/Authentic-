// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Safety checks on a change the builder just wrote (uncommitted edits in the working tree), run before it is committed.
//   node scripts/builder-guard.mjs <request.txt>
// Prints the reason and exits 1 when the change must be rejected; prints nothing and exits 0 when it looks fine.
// Rules (a human builder can still do any of these by hand):
//   - existing menu items, screens or tabs may never be removed, and no existing screen or component file deleted
//   - a change that touches more than 10 files or 600 lines is too big for a single request
//   - removing more than 150 lines needs a request that is actually about removing or redesigning something
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const request = readFileSync(process.argv[2], 'utf8');
const sh = (c) => execSync(c, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const fail = (why) => { console.log(why); process.exit(1); };

const status = sh('git status --porcelain').split('\n').filter((l) => l && !l.includes('.aider'));
const deleted = status.filter((l) => /^( D|D |R)/.test(l)).map((l) => l.slice(3));
const appDeleted = deleted.filter((f) => /^src\/(app|components|lib)\//.test(f));
if (appDeleted.length) fail(`it would delete existing files (${appDeleted.slice(0, 3).join(', ')})`);

// Navigation items: count entries before and after in the files that list screens, tabs and menu rows.
const NAV = [
  ['src/app/menu.tsx', /<Row\b/g, 'menu items'],
  ['src/app/_layout.tsx', /<Stack\.Screen\b/g, 'screens'],
  ['src/app/(tabs)/_layout.tsx', /<NativeTabs\.Trigger\b/g, 'tabs'],
];
for (const [f, re, what] of NAV) {
  if (!existsSync(f)) continue;
  let before = '';
  try { before = sh(`git show "HEAD:${f}"`); } catch { continue; }
  const b = (before.match(re) ?? []).length;
  const a = (readFileSync(f, 'utf8').match(re) ?? []).length;
  if (a < b) fail(`it would remove existing ${what} (${b} down to ${a})`);
}

let added = 0, removed = 0;
for (const l of sh('git diff --numstat').split('\n')) {
  const [a, r] = l.split('\t');
  if (/^\d+$/.test(a)) { added += Number(a); removed += Number(r); }
}
const files = status.length;
if (files > 10 || added + removed > 600) fail(`it changes too much at once (${files} files, ${added + removed} lines)`);
const aboutRemoval = /\b(remove|delete|get rid|drop|strip|redesign|rewrite|replace|simplif|clean up|shorten)\b/i.test(request);
if (removed > 150 && !aboutRemoval) fail(`it removes ${removed} lines but the request wasn't about removing anything`);
