// Downloads a Material Symbols Rounded font with only the icons this app uses.
// Run: npm run icons   (scans src/ for icon names)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const known = new Set(readFileSync('scripts/data/material-symbols.codepoints', 'utf8').split('\n').map(l => l.split(' ')[0]).filter(Boolean));
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(js|css|html)$/.test(f)) files.push(p); } };
walk('src');
const used = new Set();
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/(?<=['"`:\s(])([a-z0-9][a-z0-9_]{1,40})(?=['"`:\s)])/g)) if (known.has(m[1])) used.add(m[1]);
}
// words that are icon names but are also used as plain text keys are harmless extras
const names = [...used].sort();
if (process.env.DEBUG) console.log(names.join(' '));
const url = `https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400,0..1,0&icon_names=${names.join(',')}&display=block`;
const css = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36' } })).text();
const font = /url\((https:[^)]+)\)/.exec(css)?.[1];
if (!font) { console.error(css.slice(0, 400)); process.exit(1); }
const buf = Buffer.from(await (await fetch(font)).arrayBuffer());
writeFileSync('src/fonts/material-symbols.woff2', buf);
console.log(`${names.length} icons, ${Math.round(buf.length / 1024)} KB`);
