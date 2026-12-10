// Adds the proprietary copyright line to the top of every source file that doesn't have it yet.
// Run: node scripts/copyright-headers.mjs   (safe to run again; it skips files already marked)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LINE = '// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.';
const PY = '# Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.';
const ROOTS = ['src', 'supabase/functions', 'scripts', 'bridge'];
const TS = /\.(ts|tsx|js|mjs)$/;

let changed = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('__')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    const isPy = p.endsWith('.py');
    if (!isPy && !TS.test(p)) continue;
    const src = readFileSync(p, 'utf8');
    if (src.includes('All rights reserved. Proprietary')) continue;
    let out;
    if (isPy || src.startsWith('#!')) {
      // keep a shebang (and a python coding line) first
      const lines = src.split('\n');
      let i = 0;
      if (lines[0]?.startsWith('#!')) i++;
      if (/coding[:=]/.test(lines[i] ?? '')) i++;
      lines.splice(i, 0, isPy ? PY : LINE);
      out = lines.join('\n');
    } else {
      out = `${LINE}\n${src}`;
    }
    writeFileSync(p, out);
    changed++;
  }
};
for (const r of ROOTS) walk(r);
console.log(`Copyright line added to ${changed} files.`);
