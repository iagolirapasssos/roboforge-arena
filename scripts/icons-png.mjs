// Builds the PNG app icons from public/icons/icon.svg.
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
const svg = readFileSync('public/icons/icon.svg', 'utf8');
for (const s of [192, 512]) writeFileSync(`public/icons/icon-${s}.png`, new Resvg(svg, { fitTo: { mode: 'width', value: s } }).render().asPng());
const mask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0f1320"/><g transform="translate(51 51) scale(0.8)">${svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')}</g></svg>`;
writeFileSync('public/icons/maskable-512.png', new Resvg(mask, { fitTo: { mode: 'width', value: 512 } }).render().asPng());
console.log('icons ok');
