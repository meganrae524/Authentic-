// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Helps Authentic's builder find the right files for a request.
//   node scripts/builder-pick.mjs <request.txt> <map-out.txt> <max-files>
// Writes a one-line-per-file map of the app (path + what the file says it is) to <map-out.txt> and prints the
// files most likely to need editing, one per line. Ranks by the request's words in each file's path, its own
// description and its contents, plus any path the request names. No network, no model.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const [, , reqFile, mapOut, maxArg] = process.argv;
const max = Number(maxArg) || 6;
const request = readFileSync(reqFile, 'utf8');
const SKIP = /supabase\/functions\/(builder|stripe-webhook|delete-account)\//;
const STOP = new Set('that this with from have make authentic build list add the into they them what when your will should there feature please want tabs today screen button need would could just like also then than more some each every very much about over onto'.split(' '));

const files = execSync('git ls-files src supabase/functions', { encoding: 'utf8' }).split('\n')
  .filter((f) => /\.tsx?$/.test(f) && !SKIP.test(f) && existsSync(f));

const describe = (text) => {
  const lines = text.split('\n').slice(0, 12).filter((l) => l.startsWith('//') && !/Copyright/i.test(l)).map((l) => l.replace(/^\/\/\s?/, '').trim());
  return lines.slice(0, 2).join(' ').slice(0, 100);
};

const words = [...new Set(request.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [])].filter((w) => !STOP.has(w));
const info = files.map((f) => {
  const text = readFileSync(f, 'utf8');
  const desc = describe(text);
  const path = f.toLowerCase();
  const base = path.split('/').pop().replace(/\.tsx?$/, '');
  const head = (desc + ' ' + path).toLowerCase();
  const body = text.toLowerCase();
  let score = 0;
  if (base.length >= 4 && !['index', 'layout'].includes(base) && request.toLowerCase().includes(base)) score += 60; // "podcast" inside "iwantthepodcast"
  for (const w of words) {
    if (base.includes(w)) score += 40;
    if (head.includes(w)) score += 12;
    if (body.includes(w)) score += 2;
  }
  return { f, desc, score };
});

writeFileSync(mapOut, 'Map of the app (file: what it is):\n' + info.map((i) => `${i.f}: ${i.desc}`).join('\n') + '\n');

const named = (request.match(/(?:src|supabase\/functions)\/[A-Za-z0-9_./()\-\[\]]+\.tsx?/g) ?? []).filter((f) => existsSync(f) && !SKIP.test(f));
const ranked = info.filter((i) => i.score > 0).sort((a, b) => b.score - a.score).map((i) => i.f);
console.log([...new Set([...named, ...ranked])].slice(0, max).join('\n'));
