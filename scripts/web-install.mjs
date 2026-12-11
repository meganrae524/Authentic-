// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// After `expo export -p web`: make the web version installable on iPhone/iPad
// (Share → Add to Home Screen) with the Authentic icon, full screen, olive status bar.
// Also copies index.html to 404.html so links into the app work on GitHub Pages.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.WEB_BASE ?? '/Authentic-';
const dist = process.env.WEB_DIST ?? 'dist';
copyFileSync('assets/icon.png', `${dist}/apple-touch-icon.png`);
copyFileSync('assets/icon.png', `${dist}/icon-1024.png`);
writeFileSync(`${dist}/manifest.json`, JSON.stringify({
  name: 'Authentic', short_name: 'Authentic', start_url: `${BASE}/`, scope: `${BASE}/`,
  display: 'standalone', background_color: '#627340', theme_color: '#627340',
  icons: [{ src: `${BASE}/icon-1024.png`, sizes: '1024x1024', type: 'image/png', purpose: 'any' }],
}, null, 2));

let html = readFileSync(`${dist}/index.html`, 'utf8');
const tags = [
  `<link rel="apple-touch-icon" href="${BASE}/apple-touch-icon.png">`,
  `<link rel="manifest" href="${BASE}/manifest.json">`,
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="Authentic">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
  '<meta name="theme-color" content="#627340">',
].join('');
html = html.replace(/<title>[^<]*<\/title>/, '<title>Authentic</title>').replace('</head>', `${tags}</head>`);
writeFileSync(`${dist}/index.html`, html);
copyFileSync(`${dist}/index.html`, `${dist}/404.html`);

// Mac helper download (the guide is public/bridge.html).
mkdirSync(`${dist}/bridge`, { recursive: true });
copyFileSync('bridge/authentic_bridge.py', `${dist}/bridge/authentic_bridge.py`);

// Protect the code: never ship source maps (they would hand out readable source), and stamp
// the copyright notice on every JavaScript file.
const NOTICE = '/*! Authentic (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. Copying, reverse engineering, scraping or use to train AI is prohibited. See terms.html. */\n';
let maps = 0;
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (n.endsWith('.map')) { unlinkSync(p); maps++; continue; }
    if (n.endsWith('.js')) {
      const js = readFileSync(p, 'utf8').replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '\n');
      writeFileSync(p, js.startsWith('/*! Authentic') ? js : NOTICE + js);
    }
  }
};
walk(dist);
if (maps) console.log(`Removed ${maps} source map files.`);
console.log('Web install bits added.');
