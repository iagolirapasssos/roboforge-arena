// End-to-end check + documentation media. Opens the built site in Chromium (software
// WebGL), fails on page errors, and records GIFs/PNGs of the app into an output folder.
//   node scripts/media.mjs http://localhost:4173/ out-dir
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const base = process.argv[2] || 'http://localhost:4173/';
const out = process.argv[3] || 'media-out';
const shotsOnly = process.env.SHOTS_ONLY === '1';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1, locale: process.env.LOCALE || 'pt-BR' });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(0, 4).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error' && !/firebase|firestore|ERR_|net::|peerjs|Failed to load resource|identitytoolkit/i.test(m.text())) errors.push('console: ' + m.text()); });

let nav = 0;
const go = async (hash, wait = 2500) => { await page.goto(base + '?n=' + (++nav) + hash); await page.waitForTimeout(wait); };
const shot = async (name, sel) => {
  const el = sel ? await page.$(sel) : null;
  await (el || page).screenshot({ path: join(out, name + '.png'), timeout: 90000 });
};

// Records frames of an element and makes a GIF with ffmpeg.
async function gif(name, sel, seconds, during) {
  if (shotsOnly) { if (during) await during(); await page.waitForTimeout(seconds * 1000); return shot(name, sel); }
  const dir = join(out, '.frames-' + name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const el = sel ? await page.$(sel) : null;
  const target = el || page;
  let i = 0;
  const stop = Date.now() + seconds * 1000;
  const act = during ? during() : Promise.resolve();
  while (Date.now() < stop) {
    await target.screenshot({ path: join(dir, String(i++).padStart(4, '0') + '.png'), timeout: 90000 });
    await page.waitForTimeout(60);
  }
  await act;
  const fps = Math.max(4, Math.min(12, Math.round(i / seconds)));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(dir, '%04d.png'),
    '-vf', 'scale=760:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4', join(out, name + '.gif')]);
  rmSync(dir, { recursive: true, force: true });
  console.log(`${name}.gif: ${i} frames at ${fps} fps`);
}

const steps = [];
const step = async (name, fn) => {
  try { await fn(); steps.push(name + ': ok'); } catch (e) { steps.push(name + ': FAIL ' + e.message); errors.push(name + ': ' + e.message); }
};

await step('home', async () => {
  await go('#/', 6000);
  await shot('home');
  await gif('overview', null, 5);
});

await step('builder', async () => {
  await go('#/build', 3000);
  await page.evaluate(() => { const v = window.__rfa.views.build; v.vp.controls.autoRotate = true; v.vp.controls.autoRotateSpeed = 6; });
  await shot('builder');
  await gif('builder', '.view.builder', 4);
  await page.evaluate(() => { const v = window.__rfa.views.build; v.vp.controls.autoRotate = false; v.spinning = true; v.vp.camera.position.set(0.25, 0.12, 0.25); });
  await gif('wheels', '.view.builder .stage', 3);
  await page.evaluate(() => { const v = window.__rfa.views.build; v.spinning = false; v.addClaw(); v.vp.controls.autoRotate = true; v.vp.camera.position.set(0.35, 0.22, 0.35); });
  await page.waitForTimeout(800);
  await gif('claw', '.view.builder .stage', 4);
  const parts = await page.evaluate(() => window.__rfa.project.design.parts.length);
  if (parts < 10) throw new Error('claw not added');
  await page.evaluate(() => window.__rfa.project.undo.undo());
});

async function runIn(comp, lang, exampleId, seconds, gifName, preset) {
  await go('#/program', 3500);
  if (preset) await page.evaluate((k) => { window.__rfa.project.setDesign(window.__rfa.presets[k]()); }, preset);
  await page.evaluate(async ({ comp, lang, exampleId }) => {
    const v = window.__rfa.views.program;
    v.compSel.value = comp; v.compSel.dispatchEvent(new Event('change'));
    v.setLang(lang);
  }, { comp, lang, exampleId });
  if (exampleId) {
    const sel = await page.$('.editor-tools select');
    if (sel) {
      await sel.selectOption(exampleId);
      await page.waitForTimeout(300);
      const ok = await page.$('.modal button.primary');
      if (ok) await ok.click();
    }
  }
  await page.waitForTimeout(700);
  await page.click('.run-bar .btn.primary');
  await gif(gifName, '.view.program', seconds);
  const logText = await page.$eval('.console', (e) => e.textContent);
  const st = await page.evaluate(() => { const m = window.__rfa.views.program.runner.match; return m ? { t: m.sim.t, ...m.sim.rules.status } : null; });
  if (!st || st.t < 1) throw new Error('simulation did not advance: ' + JSON.stringify(st) + ' log=' + logText);
  const bad = await page.$$eval('.console .log.error', (els) => els.map(e => e.textContent));
  if (bad.length) throw new Error('program error: ' + bad.join(' | ').slice(0, 300));
  return st;
}

await step('program-line-blocks', async () => { await runIn('line_race', 'blocks', null, 6, 'program'); await shot('blocks', '.blocks-host'); });
await step('program-sumo-python', async () => { await runIn('sumo_3kg', 'python', 'sumo', 7, 'sumo', 'sumo'); });
await step('program-portugol-maze', async () => { await runIn('rcj_maze', 'portugol', 'maze', 6, 'maze', 'gripper'); });
await step('program-js-rescue', async () => { await runIn('obr', 'javascript', 'line', 6, 'rescue', 'line'); });
await step('sensors', async () => { await runIn('line_race', 'python', 'line', 4, 'sensors'); });
await step('docs', async () => { await go('#/docs/code-basics', 1500); await shot('docs'); });
await step('tournaments-signed-out', async () => { await go('#/tournaments', 1500); await shot('tournaments'); });
await step('mobile', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go('#/', 4000); await shot('mobile-home');
  await go('#/program', 3000); await shot('mobile-program');
});

writeFileSync(join(out, 'report.txt'), steps.join('\n') + '\n\nerrors:\n' + errors.join('\n'));
console.log(steps.join('\n'));
await browser.close();
if (errors.length) { console.error('ERRORS:\n' + errors.join('\n')); process.exit(1); }
