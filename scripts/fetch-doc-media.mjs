// The documentation GIFs are recorded by the Pages workflow and are not in the repository.
// The app builds copy them from the published site so the docs work offline in the apps.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const site = process.argv[2] || 'https://iagolirapasssos.github.io/roboforge-arena/';
const names = new Set([...readFileSync('src/docs/content.js', 'utf8').matchAll(/\.\/docs\/([\w-]+\.(?:gif|png))/g)].map(m => m[1]));
mkdirSync('public/docs', { recursive: true });
let n = 0;
for (const name of names) {
  if (existsSync('public/docs/' + name)) continue;
  try {
    const r = await fetch(site + 'docs/' + name);
    if (!r.ok) { console.warn('missing', name, r.status); continue; }
    writeFileSync('public/docs/' + name, Buffer.from(await r.arrayBuffer()));
    n++;
  } catch (e) { console.warn('failed', name, e.message); }
}
console.log(`${n} documentation files downloaded`);
