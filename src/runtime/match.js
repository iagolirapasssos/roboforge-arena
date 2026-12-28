// A match: one simulation plus one program per robot, advanced in lock step.
import { initPhysics, Simulation } from '../core/sim.js';
import { compile } from './compile.js';
import { createRunner } from './runner-core.js';

// The page gives the function that starts the Web Worker (see browser-worker.js); without it, programs run inline.
let startWorker = null;
export function useWorker(start) { startWorker = start; }

// Runs a program in a Web Worker (browser) or inline (tests, fallback).
export function makeWorkerTransport(onMessage) {
  const w = startWorker();
  w.onmessage = (e) => onMessage(e.data);
  w.onerror = (e) => { e.preventDefault?.(); onMessage({ type: 'error', message: e.message || 'worker error', line: null }); };
  return { send: (m) => w.postMessage(m), terminate: () => w.terminate() };
}

export function makeInlineTransport(onMessage) {
  let dead = false;
  const runner = createRunner((m) => { if (!dead) queueMicrotask(() => !dead && onMessage(m)); });
  return {
    send: (m) => { if (dead) return; queueMicrotask(() => { if (dead) return; m.type === 'start' ? runner.start(m) : runner.onTick(m.n, m.snap); }); },
    terminate: () => { dead = true; }
  };
}

class ProgramHandle {
  constructor(index, transportFactory, events) {
    this.index = index;
    this.events = events;
    this.waiting = null;
    this.lastAck = -1;
    this.cmd = null;
    this.finished = false;
    this.failed = false;
    this.stalledMs = 0;
    this.t = transportFactory((m) => this._onMessage(m));
  }
  _onMessage(m) {
    switch (m.type) {
      case 'ack':
        if (m.cmd) this.cmd = mergeCmd(this.cmd, m.cmd);
        this.lastAck = m.n;
        this.events.onLine?.(this.index, m.line, m.block);
        if (this.waiting && m.n >= this.waiting.n) { const w = this.waiting; this.waiting = null; clearTimeout(w.timer); w.resolve(true); }
        break;
      case 'log': this.events.onLog?.(this.index, m.text, m.t); break;
      case 'clear': this.events.onClear?.(this.index); break;
      case 'done': this.finished = true; this.events.onDone?.(this.index); break;
      case 'error':
        this.failed = true; this.finished = true;
        this.events.onError?.(this.index, { message: m.message, line: m.line, kind: m.kind });
        break;
    }
  }
  start(payload) {
    this.t.send({ type: 'start', ...payload });
    return this._wait(payload.n, 3000);
  }
  tick(n, snap, timeoutMs) {
    if (this.failed) return Promise.resolve(false);
    this.t.send({ type: 'tick', n, snap });
    return this._wait(n, timeoutMs);
  }
  _wait(n, timeoutMs) {
    if (this.lastAck >= n) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => { if (this.waiting) { this.waiting = null; resolve(false); } }, timeoutMs);
      this.waiting = { n, resolve, timer };
    });
  }
  takeCmd() { const c = this.cmd; this.cmd = null; return c; }
  stop() { if (this.waiting) { clearTimeout(this.waiting.timer); this.waiting.resolve(false); this.waiting = null; } this.t.terminate(); }
}

function mergeCmd(a, b) {
  if (!a) return b;
  return { ...a, ...b, m: { ...a.m, ...b.m }, s: { ...a.s, ...b.s } };
}

export class Match {
  // The phone remote (Program & test only) drives the first robot.
  _snap(i) {
    const snap = this.sim.snapshot(i);
    if (snap && i === 0 && this.opts.remote) snap.remote = this.opts.remote();
    return snap;
  }

  constructor(opts) {
    this.opts = opts;
    this.events = opts.events || {};
    this.transport = opts.transport || (startWorker ? makeWorkerTransport : makeInlineTransport);
    this.timeoutMs = opts.timeoutMs ?? 250;
    this.handles = [];
    this.sim = null;
    this.running = false;
  }

  async prepare() {
    await initPhysics();
    const { arena, comp, robots, lang } = this.opts;
    this.sim = new Simulation(arena || comp?.arena, robots.map(r => ({ design: r.design, name: r.name })), { comp, lang, noise: this.opts.noise ?? 0 });
    const n = this.sim.steps;
    const starts = [];
    this.sim.robots.forEach((r, i) => {
      const prog = robots[i].program;
      if (!prog || !String(prog.source || '').trim()) { this.handles[i] = null; return; }
      const compiled = prog.js ? { js: prog.js } : compile(prog.lang, prog.source);
      if (compiled.error) {
        this.handles[i] = null;
        this.events.onError?.(i, { ...compiled.error, compile: true });
        return;
      }
      const h = new ProgramHandle(i, this.transport, this.events);
      this.handles[i] = h;
      starts.push(h.start({ js: compiled.js, info: this.sim.robotInfo(i), snap: this._snap(i), n, lang: prog.lang, seed: (this.opts.seed || 7) + i * 101 }));
    });
    await Promise.all(starts);
    this.running = true;
    return this;
  }

  // Advance the simulation by one physics step.
  async step() {
    const sim = this.sim;
    this.handles.forEach((h, i) => {
      if (!h) return;
      const cmd = h.takeCmd();
      if (cmd) {
        sim.applyCommands(i, cmd);
        if (cmd.report) sim.rules.report(i, cmd.report);
        if (cmd.beep) this.events.onBeep?.(i, cmd.beep);
        if (cmd.led !== undefined) this.events.onLed?.(i, cmd.led);
      }
    });
    sim.step();
    for (const e of sim.rules.takeEvents()) this.events.onRuleEvent?.(e);
    const status = sim.rules.status;
    if (status.state !== 'running') {
      this.running = false;
      sim.robots.forEach((_, i) => sim.stopRobot(i));
      this.events.onEnd?.(status);
      return status;
    }
    const n = sim.steps;
    const waits = [];
    this.handles.forEach((h, i) => {
      if (!h || h.failed) return;
      const t0 = Date.now();
      waits.push(h.tick(n, this._snap(i), this.timeoutMs).then((ok) => {
        if (ok) { h.stalledMs = 0; return; }
        h.stalledMs += Date.now() - t0;
        if (h.stalledMs > 3000 && !h.failed) {
          h.failed = true;
          h.stop();
          this.events.onError?.(i, { message: 'program_stalled', line: null });
        }
      }));
    });
    await Promise.all(waits);
    return status;
  }

  async runFor(seconds) {
    const end = this.sim.t + seconds;
    while (this.running && this.sim.t < end - 1e-9) await this.step();
    return this.sim.rules.status;
  }

  stop() {
    this.running = false;
    for (const h of this.handles) h?.stop();
    this.sim?.rules.stop('stopped');
  }

  dispose() {
    this.stop();
    this.sim?.free();
  }
}
