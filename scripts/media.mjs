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
let page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1, locale: process.env.LOCALE || 'pt-BR' });
const errors = [], hints = [];
page.on('console', (m) => { if (m.text().startsWith('[convert]')) { hints.push(m.text()); console.log(m.text()); } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(0, 4).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|wss:|relay|ERR_|net::|peerjs|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()); });

let nav = 0;
const go = async (hash, wait = 2500) => { await page.goto(base + '?n=' + (++nav) + hash); await page.waitForTimeout(wait); };
const shot = async (name, sel) => {
  const el = sel ? await page.$(sel) : null;
  await (el || page).screenshot({ path: join(out, name + '.png'), timeout: 90000 });
};

// Records the 3D canvas inside `sel` with MediaRecorder and turns it into a GIF.
async function gif(name, sel, seconds, during, slow = 1) {
  if (during) await during();
  if (shotsOnly) { await page.waitForTimeout(seconds * 1000); return shot(name, sel); }
  await page.waitForFunction((s) => [...document.querySelectorAll((s || 'body') + ' canvas')].some(c => c.width > 200), sel, { timeout: 20000 }).catch(() => {});
  const record = () => page.evaluate(async ({ sel, seconds }) => {
    const canvases = [...document.querySelectorAll((sel || 'body') + ' canvas')].filter(c => c.width > 200 && c.getBoundingClientRect().width > 100 && (!c.checkVisibility || c.checkVisibility()));
    const all = [...document.querySelectorAll((sel || 'body') + ' canvas')].filter(c => c.width > 200);
    const big = (l) => l.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const c = big(canvases) || big(all);
    if (!c) return null;
    const stream = c.captureStream(15);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 6e6 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start(250);
    await new Promise((r) => setTimeout(r, seconds * 1000));
    rec.stop();
    await done;
    const buf = new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  }, { sel, seconds: seconds * slow });
  // a recording sometimes comes back empty while a page is still starting: try once more
  let b64 = await record();
  if (!b64) { await page.waitForTimeout(2000); b64 = await record(); }
  if (!b64) throw new Error('no canvas for ' + name);
  const webm = join(out, '.' + name + '.webm');
  writeFileSync(webm, Buffer.from(b64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm,
    '-vf', `setpts=PTS/${slow},fps=10,scale=720:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=160[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4`, join(out, name + '.gif')]);
  const frames = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', join(out, name + '.gif')]).toString().trim();
  rmSync(webm, { force: true });
  console.log(`${name}.gif: ${frames} frames`);
  if (Number(frames) < 5) throw new Error(name + '.gif has only ' + frames + ' frames');
}

const steps = [];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const step = async (name, fn) => {
  if (only && !only.includes(name)) return;
  const t0 = Date.now();
  console.log('step ' + name + '...');
  let timer;
  try {
    // a step that hangs (for example a page stuck in a loop) fails after 4 minutes instead of blocking the rest
    await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timed out after 240 s')), 240000); })]);
    steps.push(name + ': ok');
  } catch (e) {
    steps.push(name + ': FAIL ' + e.message); errors.push(name + ': ' + e.message);
    if (/timed out after/.test(e.message)) {
      try { await page.close({ runBeforeUnload: false }); } catch { /* */ }
      page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1, locale: process.env.LOCALE || 'pt-BR' });
      page.on('pageerror', (er) => errors.push('pageerror: ' + er.message));
    }
  } finally { clearTimeout(timer); console.log(`step ${name}: ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
};

await step('home', async () => {
  await go('#/', 6000);
  await shot('home');
  await gif('overview', '.hero', 5);
});

await step('builder', async () => {
  await go('#/build', 3000);
  await page.evaluate(() => { const v = window.__rfa.views.build; v.vp.controls.autoRotate = true; v.vp.controls.autoRotateSpeed = 6; });
  await shot('builder');
  await gif('builder', '.view.builder', 4);
  await page.evaluate(() => { const v = window.__rfa.views.build; v.vp.controls.autoRotateSpeed = 2; v.spinning = true; v.vp.camera.position.set(0.25, 0.12, 0.25); });
  await gif('wheels', '.view.builder', 3);
  await page.evaluate(() => { const v = window.__rfa.views.build; v.spinning = false; v.addClaw(); v.vp.controls.autoRotate = true; v.vp.camera.position.set(0.35, 0.22, 0.35); });
  await page.waitForTimeout(800);
  await gif('claw', '.view.builder', 4);
  const parts = await page.evaluate(() => window.__rfa.project.design.parts.length);
  if (parts < 10) throw new Error('claw not added');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
  const afterUndo = await page.evaluate(() => window.__rfa.project.design.parts.length);
  if (afterUndo >= parts) throw new Error('Ctrl+Z did not undo (' + parts + ' -> ' + afterUndo + ')');
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(300);
  if (await page.evaluate(() => window.__rfa.project.design.parts.length) !== parts) throw new Error('Ctrl+Y did not redo');
  await page.keyboard.press('Control+z');
});

async function runIn(comp, lang, exampleId, seconds, gifName, preset, before) {
  await go('#/program', 3500);
  if (before) await page.evaluate(before);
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
  await page.evaluate(() => { window.__rfa.views.program.runner.speed = 0.25; });
  await gif(gifName, '.view.program', seconds, null, 4);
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
await step('program-remote-blocks', async () => {
  // a pretend phone: joystick forward-right, claw button A held
  const st = await runIn('free', 'blocks', 'remote', 4, 'remote', null, () => { window.__rfa.remote = { state: { on: true, x: 35, y: 80, b: { A: true }, v: { speed: 70 } }, close() {} }; });
  const moved = await page.evaluate(() => { const m = window.__rfa.views.program.runner.match; const p = m.sim.chassisPos(0); return Math.hypot(p.x, p.z); });
  if (!(moved > 0.05)) throw new Error('remote example did not drive: ' + moved + ' ' + JSON.stringify(st));
  await shot('remote-blocks', '.blocks-host');
});
await step('sensors', async () => { await runIn('line_race', 'python', 'line', 4, 'sensors', 'line'); });
await step('docs', async () => { await go('#/docs/code-basics', 1500); await shot('docs'); });
await step('tournaments-signed-out', async () => { await go('#/tournaments', 1500); await shot('tournaments'); });
await step('sign-in-help', async () => {
  await go('#/team', 1500);
  await page.click('.center-card .row-btns .btn:nth-child(1)');
  await page.click('.lost-code summary');
  await shot('sign-in', '.modal');
});
await step('account-and-team', async () => {
  await go('#/team', 1500);
  await page.click('.center-card .row-btns .btn:nth-child(2)');
  await page.fill('.account-flow form input', 'ci-student-' + Date.now().toString(36));
  await page.click('.account-flow form button[type=submit]');
  await page.waitForSelector('.big-code', { timeout: 30000 });
  await shot('account-code', '.modal');
  const mail = await page.getAttribute('.acct-code a[href^="mailto:"]', 'href');
  const shown = (await page.textContent('.big-code')).trim();
  if (!decodeURIComponent(mail).includes(shown)) throw new Error('the e-mail link does not carry the code');
  if (!(await page.locator('.acct-code .btn', { hasText: 'password' }).count())) throw new Error('no button to save in the browser');
  await page.check('.acct-code label.check input');
  await page.click('.acct-code .btn.primary');
  await page.waitForSelector('.team-actions', { timeout: 30000 });
  await page.click('.team-actions .panel-box:first-child .btn.primary');
  await page.fill('.modal input', 'CI Team');
  await page.click('.modal .btn.primary');
  await page.waitForSelector('.card.team', { timeout: 40000 });
  await shot('team');
});

await step('builder-align', async () => {
  await go('#/build', 3000);
  const r = await page.evaluate(() => {
    const v = window.__rfa.views.build;
    const parts = window.__rfa.project.design.parts;
    const a = parts.find(p => p.type === 'wheel'), b = parts.find(p => p.type !== 'wheel' && p.id !== a.id && !p.parent);
    v.select(a.id); v.toggleMulti(b.id);
    return { a: a.id, b: b.id, handles: v.handles.children.length };
  });
  if (r.handles !== 10) throw new Error('align handles: ' + r.handles);
  await page.waitForTimeout(500);
  await shot('align', '.view.builder');
  const ok = await page.evaluate(({ a, b }) => {
    const v = window.__rfa.views.build;
    const before = JSON.stringify(window.__rfa.project.getPart(a).pos);
    v.align('y_min');
    // the first part never moves
    return JSON.stringify(window.__rfa.project.getPart(a).pos) === before && !!window.__rfa.project.getPart(b);
  }, r);
  if (!ok) throw new Error('align failed');
});

await step('arena-editor', async () => {
  await go('#/arenas/new', 3000);
  await page.waitForSelector('.arena-editor .tile', { timeout: 20000 });
  // build an arena from the OBR template, then add pieces the way a teacher would
  await page.evaluate(() => { window.__rfa.views.arenas.openMenu(); });
  await page.waitForSelector('.ae-templates .btn', { timeout: 10000 });
  await shot('arena-menu', '.modal');
  await page.locator('.ae-templates .btn').nth(4).click();
  await page.waitForTimeout(800);
  await page.locator('.ae-cats .chip-btn').nth(7).click();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const v = window.__rfa.views.arenas;
    v._placeAt('victim_group', 0.45, 0.3);
    v.change((d) => { d.rules = 'free'; d.size = [1.6, 1.2]; });
  });
  await page.waitForTimeout(1200);
  const n = await page.evaluate(() => window.__rfa.views.arenas.doc.pieces.length);
  if (n < 9) throw new Error('pieces not placed: ' + n);
  await gif('arena-editor', '.arena-editor .stage', 4, async () => {
    await page.evaluate(() => { const v = window.__rfa.views.arenas; v.select(v.doc.pieces[v.doc.pieces.length - 1].id); });
  });
  await shot('arena-editor');
  await page.locator('.ae-top .btn.primary').click();
  await page.waitForTimeout(3500);
  const comp = await page.evaluate(() => window.__rfa.views.program.compId);
  if (!String(comp).startsWith('custom:')) throw new Error('test did not open the custom arena: ' + comp);
  await page.evaluate(() => window.__rfa.views.program.run());
  await page.waitForTimeout(3000);
  await shot('arena-test');
  await page.evaluate(() => window.__rfa.views.program.stopRun());
});

await step('arena-copy-obr', async () => {
  await go('#/arenas/new', 2500);
  await page.evaluate(() => { window.__rfa.views.arenas.openMenu(); });
  await page.waitForSelector('.ae-templates .btn', { timeout: 10000 });
  const btn = page.locator('.modal .ae-templates').nth(1).locator('.btn', { hasText: 'OBR' }).nth(2);
  await btn.click();
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => { const v = window.__rfa.views.arenas; return { n: v.doc.pieces.length, rules: v.doc.rules, tiles: v.arena?.course?.tiles?.length || 0 }; });
  if (info.rules !== 'rescue_line' || info.tiles < 8 || info.n < 30) throw new Error('copy failed ' + JSON.stringify(info));
  // remove one wall like a teacher would
  await page.evaluate(() => { const v = window.__rfa.views.arenas; const w = v.doc.pieces.find(p => p.kind === 'raw_wall'); v.select(w.id); v.remove(); });
  await page.waitForTimeout(800);
  await shot('arena-copy');
});

await step('program-obr-2026', async () => {
  await go('#/program', 3000);
  await page.evaluate(() => {
    const v = window.__rfa.views.program;
    v.compSel.value = 'obr'; v.compSel.dispatchEvent(new Event('change'));
    v.arenaSel.value = '3'; v.arenaSel.dispatchEvent(new Event('change'));
    v.setLang('javascript');
    const ex = (window.__rfa.examples || []).find?.(e => e.id === 'line');
    void ex;
  });
  await page.waitForTimeout(1500);
  const n = await page.evaluate(() => window.__rfa.views.program.arenaSel.options.length);
  if (n < 3) throw new Error('OBR has only ' + n + ' arenas');
  await page.evaluate(() => window.__rfa.views.program.run());
  await page.waitForTimeout(3000);
  const lopVisible = await page.evaluate(() => !window.__rfa.views.program.lopBtn.hidden);
  if (!lopVisible) throw new Error('lack of progress button hidden');
  await page.evaluate(() => window.__rfa.views.program.lopBtn.click());
  await page.waitForTimeout(1500);
  const notes = await page.evaluate(() => window.__rfa.views.program.runner.match?.sim?.rules.status.notes || []);
  if (!notes.some(x => x.key === 'lop' && x.value === '1')) throw new Error('lack of progress not counted ' + JSON.stringify(notes));
  await shot('obr-2026');
  await page.evaluate(() => window.__rfa.views.program.stopRun());
});

await step('remote-page', async () => { await go('#/remote/123456', 2500); await shot('remote'); });
// The CapForge app shows this page in a WebViewer below its own controls: every button must fit
// on screen at phone-browser size, in a short WebViewer, and in landscape.
await step('remote-fits', async () => {
  for (const [w, h, inApp] of [[390, 844, false], [360, 430, true], [360, 330, true], [740, 360, false]]) {
    const p2 = await browser.newPage({ viewport: { width: w, height: h } });
    p2.on('pageerror', (e) => errors.push('remote pageerror: ' + e.message));
    if (inApp) await p2.addInitScript(() => { window.AppInventor = { getWebViewString: () => '{"light":30}', setWebViewString() {} }; });
    await p2.goto(base + '#/remote/123456');
    await p2.waitForSelector('.rm-btn', { timeout: 15000 });
    await p2.waitForTimeout(800);
    const bad = await p2.evaluate(() => [...document.querySelectorAll('.rm-btn, .rm-pad, .rm-speed, .rm-foot .btn')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
    }).map(e => e.className));
    await p2.screenshot({ path: join(out, `remote-${w}x${h}.png`) });
    await p2.close();
    if (bad.length) throw new Error(`${w}x${h}: off screen ${bad.join(', ')}`);
  }
});

await step('broadcast-camera', async () => {
  await go('#/program', 3500);
  const key = 'CI' + Date.now().toString(36).toUpperCase();
  await page.evaluate(async (key) => {
    const { LiveHost, streamPeerId } = await window.__rfa.mods.live();
    const v = window.__rfa.views.program;
    v.compSel.value = 'sumo_mini'; v.compSel.dispatchEvent(new Event('change'));
    const host = new LiveHost({ id: await streamPeerId(key), title: 'CI' });
    await host.open();
    window.__host = host;
    v.runner.listeners = { onSetup: (s) => host.setup(s), onFrame: (tf, st) => host.frame(tf, st) };
  }, key);
  const cam = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  cam.on('pageerror', (e) => errors.push('cam pageerror: ' + e.message));
  await cam.goto(base + '#/cam/' + key + '/wide');
  await page.evaluate(() => window.__rfa.views.program.run());
  await cam.waitForSelector('.cam-board:not([hidden])', { timeout: 30000 });
  await cam.waitForTimeout(4000);
  await cam.screenshot({ path: join(out, 'camera-wide.png') });
  await cam.goto(base + '#/cam/' + key + '/robot1?n=2');
  await cam.waitForSelector('.cam-board:not([hidden])', { timeout: 30000 });
  await cam.waitForTimeout(3000);
  await cam.screenshot({ path: join(out, 'camera-robot1.png') });
  await cam.close();
  await page.evaluate(() => { window.__rfa.views.program.stopRun(); window.__host?.close(); });
});

await step('mobile', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go('#/', 4000); await shot('mobile-home');
  await go('#/program', 3000); await shot('mobile-program');
});

writeFileSync(join(out, 'report.txt'), steps.join('\n') + '\n\nerrors:\n' + errors.join('\n') + '\n\nhints:\n' + hints.join('\n'));
console.log(steps.join('\n'));
await browser.close();
if (errors.length) { console.error('ERRORS:\n' + errors.join('\n')); process.exit(1); }
