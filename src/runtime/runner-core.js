// Lock-step program runner shared by the Web Worker and by tests.
import { compileProgram } from '../lang/asyncify.js';
import { createRobotApi, seeded } from './api.js';
import { createPyRuntime } from './pyrt.js';
import { createPortugolRuntime } from './pgrt.js';

export function createRunner(post) {
  let snap = null;
  let tick = -1;
  let acked = true;
  let waiters = [];
  let running = false;
  let iter = 0;
  let line = 0;
  let block = null;
  let pending = { m: {}, s: {} };
  let dirty = false;
  let extra = {};
  let logCount = 0;
  let lastLogTick = -1;

  function flushAck() {
    if (acked) return;
    acked = true;
    const msg = { type: 'ack', n: tick, line, block };
    if (dirty) { msg.cmd = { ...pending, ...extra }; pending = { m: {}, s: {} }; extra = {}; dirty = false; }
    post(msg);
  }

  function waitUntil(pred) {
    return new Promise((resolve) => {
      waiters.push({ pred, resolve });
      flushAck();
    });
  }

  function onTick(n, s) {
    snap = s;
    tick = n;
    acked = false;
    iter = 0;
    const ready = [], rest = [];
    for (const w of waiters) (w.pred() ? ready : rest).push(w);
    waiters = rest;
    if (!ready.length || !running) { flushAck(); return; }
    for (const w of ready) w.resolve();
  }

  function print(text) {
    if (tick !== lastLogTick) { lastLogTick = tick; logCount = 0; }
    if (++logCount > 40) return;                 // avoid flooding the console
    post({ type: 'log', text: String(text).slice(0, 500), t: snap?.t ?? 0 });
  }

  async function start(m) {
    const { js, info, seed } = m;
    snap = m.snap;
    tick = m.n ?? 0;
    acked = false;
    const random = seeded(seed || 12345);
    const ctx = {
      info,
      snap: () => snap,
      setMotor: (port, v) => { pending.m[port] = v; dirty = true; },
      setServo: (port, a) => { pending.s[port] = a; dirty = true; },
      wait: (ms) => {
        if (!(ms > 0)) return waitUntil(() => true);
        const target = snap.t + ms / 1000 - 1e-6;
        return waitUntil(() => snap.t >= target);
      },
      nextTick: () => waitUntil(() => true),
      print,
      beep: (f, ms) => { extra.beep = [f, ms]; dirty = true; },
      led: (c) => { extra.led = c; dirty = true; },
      report: (what) => { extra.report = what; dirty = true; },
      random
    };
    const api = createRobotApi(ctx);
    const { py, math, time, random: randomMod } = createPyRuntime({
      print, wait: ctx.wait, nextTick: ctx.nextTick, time: () => snap.t, random
    });
    const pg = createPortugolRuntime({ print, clear: () => post({ type: 'clear' }), wait: ctx.wait, time: () => snap.t, random });
    const scope = {
      ...api,
      __py: py, math, random: randomMod,
      time: m.lang === 'python' ? time : api.time,
      __pg: pg.__pg, escreva: pg.escreva, limpa: pg.limpa,
      __ln: (n) => { line = n; },
      __B: (id) => { block = id; },
      __y: () => (++iter > 200 ? waitUntil(() => true) : undefined)
    };
    const names = Object.keys(scope).filter(k => /^[A-Za-z_$][\w$]*$/.test(k));
    let fn;
    try {
      fn = compileProgram(js, names);
    } catch (e) {
      post({ type: 'error', message: e.message, line: null });
      flushAck();
      return;
    }
    running = true;
    try {
      await fn(...names.map(k => scope[k]));
      running = false;
      post({ type: 'done' });
    } catch (e) {
      running = false;
      post({ type: 'error', message: friendly(e), line, kind: e.pyName || e.name });
    }
    flushAck();
  }

  function friendly(e) {
    const msg = String(e && e.message || e);
    const m = /^(\w+) is not defined$/.exec(msg);
    if (m) return `name_not_defined: ${m[1]}`;
    if (e instanceof RangeError && /call stack/i.test(msg)) return 'recursion_too_deep';
    return (e && e.pyName ? e.pyName + ': ' : '') + msg;
  }

  return { start, onTick };
}
