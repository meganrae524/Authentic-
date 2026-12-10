// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Turns bridge/README.md into public/bridge.html (the Mac helper guide the app links to),
// so the guide stays reachable now that the source repository is private.
// Run: node scripts/bridge-page.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const md = readFileSync('bridge/README.md', 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

const out = [];
const lines = md.split('\n');
let i = 0, list = null;
const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
while (i < lines.length) {
  const raw = lines[i], l = raw.trim();
  if (l.startsWith('```')) {
    closeList(); const code = []; i++;
    while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++].trim());
    // a fenced block inside a numbered step belongs to that step
    out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); i++; continue;
  }
  if (l.startsWith('|')) {
    closeList(); const rows = [];
    while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(lines[i++].trim());
    const cells = (r) => r.slice(1, -1).split('|').map((c) => c.trim());
    out.push('<table><thead><tr>' + cells(rows[0]).map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>');
    for (const r of rows.slice(2)) out.push('<tr>' + cells(r).map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>');
    out.push('</tbody></table>'); continue;
  }
  let m;
  if ((m = l.match(/^(#{1,3}) (.*)/))) { closeList(); const n = m[1].length; out.push(`<h${n}>${inline(m[2])}</h${n}>`); }
  else if ((m = l.match(/^(\d+)\. (.*)/))) { if (list !== 'ol') { closeList(); out.push(`<ol start="${m[1]}">`); list = 'ol'; } m[1] = m[2]; out.push(`<li>${inline(m[1])}</li>`); }
  else if ((m = l.match(/^- (.*)/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
  else if (l === '') { if (!(list === 'ol' && /^\s+\S/.test(lines[i + 1] ?? '') || list === 'ol' && /^\d+\. /.test((lines[i + 1] ?? '').trim()))) closeList(); }
  else if (list === 'ol' && /^\s/.test(raw)) out.push(`<p>${inline(l)}</p>`);
  else { closeList(); out.push(`<p>${inline(l)}</p>`); }
  i++;
}
closeList();

writeFileSync('public/bridge.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Authentic Mac helper</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#141513);--ink:light-dark(#1c1c1a,#ecebe6);--soft:light-dark(#55554f,#a9a8a0);--rule:light-dark(#e3e2dc,#2d2e2a);--link:light-dark(#3b5a2a,#b9d39c)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 Inter,system-ui,-apple-system,sans-serif}
main{max-width:760px;margin:0 auto;padding:clamp(28px,5vw,64px) max(5vw,18px) 80px}h1,h2{font-family:Georgia,serif;line-height:1.2}
h2{margin-top:36px;padding-top:20px;border-top:1px solid var(--rule)}a{color:var(--link)}
pre{background:light-dark(#f4f3ee,#1f201d);padding:12px 14px;border-radius:8px;overflow-x:auto;font-size:14px}
code{font-family:ui-monospace,Menlo,monospace;font-size:.92em}table{border-collapse:collapse;width:100%;font-size:14px}
th,td{border-bottom:1px solid var(--rule);padding:8px 6px;text-align:left;vertical-align:top}footer{color:var(--soft);font-size:13px;margin-top:48px}
</style></head><body><main>
${out.join('\n')}
<footer>© 2026 Megan Ansley. All rights reserved. Use of the helper is subject to the <a href="terms.html">Terms of Use</a>.</footer>
</main></body></html>
`);
console.log('public/bridge.html written');
