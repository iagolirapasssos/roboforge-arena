// Runs matches in the browser with a 3D view, a scoreboard and live hooks.
import { Viewport } from '../render/viewport.js';
import { SimScene } from '../render/simscene.js';
import { Match } from '../runtime/match.js';
import { initPhysics, Simulation, DT } from '../core/sim.js';
import { getArena } from '../core/arenas.js';
import { t, getLang } from '../i18n.js';
import { el, ic } from '../ui/dom.js';

let audio;
function beep(freq = 880, ms = 150) {
  try {
    audio ||= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = Math.max(80, Math.min(4000, freq));
    g.gain.value = 0.06;
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + Math.min(2, ms / 1000));
  } catch { /* no audio */ }
}

export function fmtTime(s) {
  if (s == null) return '--:--';
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

export class ArenaRunner {
  constructor(container, opts = {}) {
    this.container = container;
    container.classList.add('arena-stage');
    this.vp = new Viewport(container, { capture: true });
    this.scene = new SimScene(this.vp);
    this.board = el('div', { class: 'scoreboard' });
    this.banner = el('div', { class: 'banner', hidden: true });
    container.append(this.board, this.banner);
    this.speed = 1;
    this.showRays = true;
    this.match = null;
    this.events = opts.events || {};
    this.listeners = opts.listeners || {};   // onFrame(transforms, status), onSetup(setup)
    this.vp.onFrame.push((dt) => this._frame(dt));
  }

  // Draws the arena with robots at their start positions.
  async preview(comp, robots) {
    await initPhysics();
    if (this.match?.running) return;
    this.stop();
    const sim = new Simulation(comp.arena, robots.map(r => ({ design: r.design, name: r.name })), { comp });
    this._load(comp, robots, sim);
    this.scene.apply(sim.transforms());
    this.scene.showRays(this.showRays ? sim.robots.flatMap((_, i) => sim.debugRays(i)) : []);
    this._board(sim.rules.status, comp, robots);
    sim.free();
  }

  _load(comp, robots, sim) {
    const setup = {
      arena: comp.arena, comp,
      robots: robots.map((r, i) => ({ name: r.name, color: r.color || (i ? '#e04f5f' : '#2f6fed'), design: r.design })),
      keys: sim.dynamics.map(d => d.key)
    };
    this.setup = setup;
    this.scene.load(setup);
    this.listeners.onSetup?.(setup);
  }

  async start(comp, robots, extra = {}) {
    this.stop();
    this.comp = comp;
    this.robots = robots;
    this.banner.hidden = true;
    const ev = this.events;
    const m = new Match({
      comp, robots, lang: getLang(), seed: extra.seed, remote: extra.remote,
      events: {
        onLog: (i, text, tm) => ev.onLog?.(i, text, tm),
        onClear: (i) => ev.onClear?.(i),
        onError: (i, e) => ev.onError?.(i, e),
        onDone: (i) => ev.onDone?.(i),
        onLine: (i, line, block) => ev.onLine?.(i, line, block),
        onBeep: (i, [f, ms]) => { if (!extra.mute) beep(f, ms); },
        onLed: (i, c) => this.scene.setLed(i, c),
        onRuleEvent: (e) => ev.onRuleEvent?.(e),
        onEnd: (s) => { this._ended(s); }
      }
    });
    await m.prepare();
    this.match = m;
    this._load(comp, robots, m.sim);
    this.scene.apply(m.sim.transforms());
    this.acc = 0;
    this.busy = false;
    this.paused = false;
    this.lastSent = 0;
    ev.onStart?.();
    return m;
  }

  async _frame(dt) {
    const m = this.match;
    if (!m || !m.running || this.paused || this.busy) return;
    this.busy = true;
    try {
      this.acc = Math.min(this.acc + dt * this.speed, DT * 24);
      let n = 0;
      while (this.acc >= DT && m.running && n < 24) {
        await m.step();
        this.acc -= DT; n++;
      }
      const tf = m.sim.transforms();
      this.scene.apply(tf);
      if (this.showRays && m.sim) this.scene.showRays(m.sim.robots.flatMap((_, i) => m.sim.debugRays(i)));
      const st = m.sim.rules.status;
      this._board(st, this.comp, this.robots);
      this.events.onTick?.(m);
      const now = performance.now();
      if (now - this.lastSent > 50) { this.lastSent = now; this.listeners.onFrame?.(tf, st); }
    } finally {
      this.busy = false;
    }
  }

  _ended(st) {
    this.listeners.onFrame?.(this.match?.sim?.transforms(), st);
    this._board(st, this.comp, this.robots);
    this.showResult(st, this.robots);
    this.events.onEnd?.(st);
  }

  showResult(st, robots) {
    const reason = t('reason_' + (st.reason || 'stopped'));
    let head;
    if (st.winner != null && robots.length > 1) head = t('winner_is', { name: robots[st.winner]?.name || '?' });
    else if (robots.length > 1) head = t('draw');
    else head = t('finished');
    this.banner.replaceChildren(el('h2', {}, head), el('p', {}, reason), robots.length === 1 ? el('p', { class: 'big' }, `${st.scores[0]} ${t('points')}`) : '');
    this.banner.hidden = false;
  }

  _board(st, comp, robots) {
    if (!st) return;
    const lang = getLang();
    const name = comp?.name?.[lang] || comp?.name?.en || '';
    const rows = robots.map((r, i) => el('div', { class: 'sb-row' },
      el('span', { class: 'dot', style: `background:${r.color || (i ? '#e04f5f' : '#2f6fed')}` }),
      el('span', { class: 'sb-name' }, r.name || `Robot ${i + 1}`),
      el('b', {}, String(st.scores[i] ?? 0)),
      st.progress[i] ? el('span', { class: 'sb-prog' }, `${st.progress[i]}%`) : ''));
    const notes = (st.notes || []).map(n => el('span', { class: 'chip' }, `${t('note_' + n.key)}: ${n.value}`));
    this.board.replaceChildren(
      el('div', { class: 'sb-head' }, el('span', {}, name), el('span', { class: 'clock' }, ic('timer'), fmtTime(st.timeLeft ?? st.t))),
      ...rows, notes.length ? el('div', { class: 'sb-notes' }, ...notes) : '');
  }

  stop() {
    if (this.match) { this.match.dispose(); this.match = null; }
  }
  setPaused(p) { this.paused = p; }
  setCamera(mode) {
    this.scene.follow = mode === 'follow' ? 0 : -1;
    const a = typeof this.setup?.arena === 'object' ? this.setup.arena : getArena(this.setup?.arena || 'free');
    const [W, D] = a.size;
    if (mode === 'top') { this.vp.camera.position.set(0, Math.max(W, D) * 1.15, 0.001); this.vp.controls.target.set(0, 0, 0); }
    if (mode === 'free') { this.vp.camera.position.set(W * 0.45, Math.max(W, D) * 0.55, D * 0.75); this.vp.controls.target.set(0, 0, 0); }
  }
  record() {
    const stream = this.vp.renderer.domElement.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm' });
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      const a = el('a', { href: URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })), download: 'roboforge-match.webm' });
      document.body.append(a); a.click(); a.remove();
    };
    rec.start();
    return rec;
  }
  show() { this.vp.active = true; this.vp.resize(); }
  hide() { this.vp.active = false; }
}
