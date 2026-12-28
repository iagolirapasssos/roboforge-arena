// Match rules: decide progress, points, winners and the end of a match.
import { shapeContains } from './arena-shapes.js';

export function createRules(sim) {
  const kind = sim.comp?.rules || sim.arena.rules || 'free';
  const R = RULES[kind] || RULES.free;
  const st = {
    kind, state: 'running', winner: null, reason: '', scores: sim.robots.map(() => 0),
    progress: sim.robots.map(() => 0), notes: [], events: []
  };
  const duration = sim.comp?.duration ?? sim.arena.duration ?? 0;
  const ctx = { sim, st, duration, points: sim.comp?.points || {}, comp: sim.comp || {} };
  R.init?.(ctx);
  return new Rules(ctx, R);
}

class Rules {
  constructor(ctx, kind) { this.ctx = ctx; this.kind = kind; }
  get status() {
    const { st, sim, duration } = this.ctx;
    return {
      ...st, t: sim.t, duration,
      timeLeft: duration ? Math.max(0, duration - sim.t) : null,
      scores: st.scores.slice(), progress: st.progress.slice(), notes: st.notes.slice()
    };
  }
  update() {
    const { st, sim, duration } = this.ctx;
    if (st.state !== 'running') return;
    this.kind.update?.(this.ctx);
    if (st.state === 'running' && duration && sim.t >= duration) {
      st.state = 'finished';
      st.reason = 'time';
      this.kind.onTime?.(this.ctx);
    }
  }
  report(index, what) { if (this.ctx.st.state === 'running') this.kind.report?.(this.ctx, index, what); }
  stop(reason = 'stopped') { const { st } = this.ctx; if (st.state === 'running') { st.state = 'finished'; st.reason = reason; } }
  takeEvents() { const { st } = this.ctx; const e = st.events; st.events = []; return e; }
}

const TILE = 0.3;
// 2026 point tables. hazards: points per scoring element; tile: points per tile by attempt.
export const RESCUE_2026 = {
  rcj: { profile: 'rcj', tile: [5, 3, 1, 0], hazards: { gap: 10, speedbump: 10, debris: 10, intersection: 10, deadend: 10, ramp: 10, obstacle: 20, seesaw: 20 },
    exit: 60, exitLop: 5, alive: 1.4, dead: 1.4, minMult: 1.25, lopPenalty: 0.05, stuckLop: 0 },
  obr: { profile: 'obr', tile: [5, 3, 1, 0], hazards: { gap: 10, speedbump: 10, debris: 10, intersection: 10, deadend: 10, ramp: 10, obstacle: 20, seesaw: 20 },
    exit: 60, exitLop: 5, alive: 1.3, dead: 1.3, wrong: 1.1, minMult: 1, lopPenalty: 0, stuckLop: 10 }
};

// Lack of progress: the robot goes back to the last checkpoint and starts a new attempt there.
function lackOfProgress(ctx, why) {
  const { sim, st, course: c } = ctx;
  if (st.state !== 'running') return;
  ctx.lop++; ctx.attempt++;
  if (ctx.inRoom) ctx.roomLop++;
  ctx.inRoom = false; ctx.idle = 0; ctx.goalStill = 0; ctx.cur = -1; ctx.prev = -1;
  const cp = c.checkpoints[ctx.cp] || c.checkpoints[0];
  const sp = sim.arena.spawns[0];
  sim.placeRobot(0, cp.x, cp.z, cp.heading ?? sp.heading ?? 0);
  if (ctx.cp === 0) sim.placeRobot(0, sp.pos[0], sp.pos[1], sp.heading || 0);
  event(st, 'lop', 0, { why });
}

const near = (p, q, d) => Math.hypot(p.x - q[0], p.z - q[1]) <= d;
const event = (st, type, robot, extra = {}) => st.events.push({ type, robot, ...extra });

function finishKnockout(ctx, outIdx, reason) {
  const { sim, st } = ctx;
  for (const i of outIdx) sim.robots[i].out = true;
  st.state = 'finished';
  st.reason = reason;
  const alive = sim.robots.map((_, i) => i).filter(i => !outIdx.includes(i));
  if (sim.robots.length > 1 && alive.length === 1) {
    st.winner = alive[0];
    st.scores[alive[0]] += 1;
  } else st.winner = null;
}

const RULES = {
  free: {},

  sumo: {
    update(ctx) {
      const { sim } = ctx;
      const ring = sim.arena.ring || { x: 0, z: 0, r: 0.77 };
      const out = [];
      sim.robots.forEach((r, i) => {
        const p = sim.chassisPos(i);
        if (p.y < -0.025 || Math.hypot(p.x - ring.x, p.z - ring.z) > ring.r + 0.04) out.push(i);
      });
      if (out.length) finishKnockout(ctx, out, 'ring_out');
    }
  },

  combat: {
    init(ctx) { ctx.still = ctx.sim.robots.map(() => ({ ref: null, since: 0 })); },
    update(ctx) {
      const { sim, comp } = ctx;
      const out = [];
      sim.robots.forEach((r, i) => {
        const p = sim.chassisPos(i);
        if (p.y < -0.06) { out.push(i); return; }
        if (comp.immobile && sim.t > 3) {
          const s = ctx.still[i];
          if (!s.ref || Math.hypot(p.x - s.ref.x, p.z - s.ref.z) > 0.03) { s.ref = p; s.since = sim.t; }
          else if (sim.t - s.since >= comp.immobile) out.push(i);
        }
      });
      if (out.length) {
        const fell = out.some(i => sim.chassisPos(i).y < -0.06);
        finishKnockout(ctx, out, fell ? 'pit' : 'immobile');
      }
    }
  },

  line: {
    init(ctx) { ctx.next = ctx.sim.robots.map(() => 1); },
    update(ctx) {
      const { sim, st } = ctx;
      const cps = sim.arena.track.checkpoints;
      sim.robots.forEach((r, i) => {
        const p = sim.chassisPos(i);
        if (p.y < -0.05) { st.state = 'finished'; st.reason = 'fell'; return; }
        const n = ctx.next[i];
        const target = cps[n % cps.length];
        if (near(p, target, 0.13)) {
          ctx.next[i]++;
          st.progress[i] = Math.min(100, Math.round((ctx.next[i] - 1) / cps.length * 100));
          st.scores[i] = st.progress[i];
          event(st, 'checkpoint', i);
          if (ctx.next[i] > cps.length) {
            st.state = 'finished'; st.reason = 'lap'; st.winner = i; st.scores[i] = 100;
            st.notes.push({ key: 'lap_time', value: Math.round(sim.t * 100) / 100 });
          }
        }
      });
    }
  },

  // Rescue Line / OBR rescue, scored as in the 2026 rules (RoboCup Junior Rescue Line 2026 and
  // OBR 2026 regional manual): points per tile since the last checkpoint (5/3/1/0 by attempt),
  // points for each scoring element, lack of progress back to the last checkpoint, rescue
  // multipliers in the evacuation zone and the exit bonus on the goal tile.
  rescue_line: {
    init(ctx) {
      const { sim } = ctx;
      const c = sim.arena.course;
      const P = { ...RESCUE_2026[ctx.comp.profile || 'rcj'], ...(ctx.comp.scoring || {}) };
      ctx.P = P;
      ctx.course = c;
      ctx.visited = new Set();          // tiles that already earned tile points
      ctx.hazDone = new Set();          // scoring elements already scored
      ctx.cur = -1;                     // tile under the robot
      ctx.prev = -1;
      ctx.cp = 0;                       // last checkpoint reached
      ctx.attempt = 1;                  // attempt at the current checkpoint section
      ctx.lop = 0; ctx.roomLop = 0;
      ctx.line = 0;
      ctx.inRoom = false;
      ctx.still = 0; ctx.goalStill = 0; ctx.lastPos = null; ctx.idle = 0;
      ctx.exit = 0;
    },
    update(ctx) {
      const { sim, st, P, course: c } = ctx;
      const p = sim.chassisPos(0);
      if (!p) return;
      const D = 1 / 120;
      // fell off a ramp or out of the field: lack of progress
      const [W, Dp] = sim.arena.size;
      if (p.y < -0.05 || Math.abs(p.x) > W / 2 + 0.05 || Math.abs(p.z) > Dp / 2 + 0.05) { lackOfProgress(ctx, 'fell'); return; }
      const inRect = (r) => Math.abs(p.x - r.x) <= r.w / 2 && Math.abs(p.z - r.z) <= r.d / 2;
      const ti = c.tiles.findIndex(t => Math.abs(p.x - t.x) <= TILE / 2 && Math.abs(p.z - t.z) <= TILE / 2);
      if (ti !== ctx.cur) {
        ctx.prev = ctx.cur; ctx.cur = ti;
        if (ti >= 0) {
          // a scoring element counts when the robot reaches the next tile
          const prevTile = c.tiles[ctx.prev];
          if (prevTile) for (const h of prevTile.hazards || []) {
            const k = ctx.prev + ':' + h;
            if (!ctx.hazDone.has(k)) { ctx.hazDone.add(k); ctx.line += P.hazards[h] ?? 10; event(st, 'challenge', 0, { what: h }); }
          }
          if (!ctx.visited.has(ti)) {
            ctx.visited.add(ti);
            ctx.line += P.tile[Math.min(P.tile.length - 1, ctx.attempt - 1)];
            event(st, 'checkpoint', 0);
          }
          const cpi = c.checkpoints.findIndex((q, k) => k > ctx.cp && Math.abs(q.x - c.tiles[ti].x) < 0.01 && Math.abs(q.z - c.tiles[ti].z) < 0.01);
          if (cpi > ctx.cp) { ctx.cp = cpi; ctx.attempt = 1; event(st, 'cp', 0, { n: cpi }); }
          ctx.idle = 0;
        }
      }
      // stuck for 10 s without reaching a new tile (OBR rule): lack of progress
      const sp = sim.chassisSpeed(0);
      ctx.idle = sp < 0.01 && !ctx.inRoom ? ctx.idle + D : 0;
      if (P.stuckLop && ctx.idle > P.stuckLop) { lackOfProgress(ctx, 'stuck'); return; }
      if (c.room && !ctx.inRoom && inRect(c.room)) { ctx.inRoom = true; event(st, 'room', 0); }
      // evacuation zone
      let alive = 0, dead = 0, wrong = 0, aliveTotal = 0, deadTotal = 0;
      const zones = c.zones;
      for (const o of sim.objects) {
        if (o.def.type !== 'ball') continue;
        const t = o.body.translation();
        o.def.alive ? aliveTotal++ : deadTotal++;
        if (!zones || t.y > 0.08) continue;
        const inA = zones.alive && shapeContains({ type: 'poly', points: zones.alive }, t.x, t.z);
        const inD = zones.dead && shapeContains({ type: 'poly', points: zones.dead }, t.x, t.z);
        if (o.def.alive) { if (inA) alive++; else if (inD) wrong++; } else { if (inD) dead++; else if (inA) wrong++; }
      }
      let mult = 1;
      const pen = (P.lopPenalty || 0) * ctx.roomLop;
      const m = (x) => Math.max(P.minMult || 1, x - pen);
      if (P.profile === 'obr') {
        mult = Math.pow(m(P.alive), alive) * Math.pow(m(P.dead), dead) * Math.pow(P.wrong || 1, wrong);
      } else {
        mult = Math.pow(m(P.alive), alive) * (alive === aliveTotal ? Math.pow(m(P.dead), dead) : 1);
      }
      // exit bonus: on the goal tile and stopped for 5 s
      if (c.goal && inRect(c.goal)) {
        ctx.goalStill = sp < 0.01 ? ctx.goalStill + D : 0;
        if (ctx.goalStill >= 5) {
          ctx.exit = Math.max(0, P.exit - P.exitLop * ctx.lop);
          st.state = 'finished'; st.reason = 'goal'; st.winner = 0;
          event(st, 'goal', 0);
        }
      } else ctx.goalStill = 0;
      const raw = (ctx.line + ctx.exit) * mult;
      st.scores[0] = P.profile === 'obr' ? Math.ceil(raw - 1e-9) : Math.round(raw * 10) / 10;
      st.progress[0] = Math.round(ctx.visited.size / Math.max(1, c.tiles.length) * 100);
      st.notes = [
        { key: 'attempt', value: String(ctx.attempt) }, { key: 'lop', value: String(ctx.lop) },
        { key: 'alive', value: `${alive}/${aliveTotal}` }, { key: 'dead', value: `${dead}/${deadTotal}` },
        { key: 'mult', value: '×' + mult.toFixed(2) }
      ];
    },
    report(ctx, index, what) { if (what === 'lop') lackOfProgress(ctx, 'called'); }
  },

  rescue: {
    update(ctx) {
      const { sim, st, points } = ctx;
      const z = sim.arena.zone;
      let n = 0;
      for (const o of sim.objects) {
        const t = o.body.translation();
        if (t.y < 0.08 && Math.abs(t.x - z.x) < z.w / 2 && Math.abs(t.z - z.z) < z.d / 2) n++;
      }
      st.scores[0] = n * (points.ball || 10);
      st.progress[0] = Math.round(n / sim.objects.length * 100);
      if (n === sim.objects.length) { st.state = 'finished'; st.reason = 'all_rescued'; st.winner = 0; }
    }
  },

  maze: {
    update(ctx) {
      const { sim, st } = ctx;
      const g = sim.arena.goalRect, p = sim.chassisPos(0);
      if (Math.abs(p.x - g.x) < g.w / 2 && Math.abs(p.z - g.z) < g.d / 2) {
        st.state = 'finished'; st.reason = 'goal'; st.winner = 0; st.scores[0] = 100; st.progress[0] = 100;
        st.notes.push({ key: 'time', value: Math.round(sim.t * 100) / 100 });
      }
    }
  },

  maze_rcj: {
    init(ctx) { ctx.visited = new Set(); ctx.lastTile = null; ctx.reported = new Set(); ctx.extra = 0; ctx.black = 0; },
    update(ctx) {
      const { sim, st, points } = ctx;
      const g = sim.arena.grid, p = sim.chassisPos(0);
      if (!p) return;
      const i = Math.floor((p.x - g.x0) / g.T), j = Math.floor((p.z - g.z0) / g.T);
      if (i < 0 || j < 0 || i >= g.N || j >= g.M) return;
      const key = i + ',' + j;
      const tile = sim.arena.tiles.find(q => q.i === i && q.j === j);
      // only count a tile when the robot centre is well inside it
      const cx = g.x0 + (i + 0.5) * g.T, cz = g.z0 + (j + 0.5) * g.T;
      const inside = Math.abs(p.x - cx) < g.T * 0.3 && Math.abs(p.z - cz) < g.T * 0.3;
      if (inside && key !== ctx.lastTile) {
        ctx.lastTile = key;
        if (tile?.type === 'black') { ctx.black++; ctx.extra += points.blackTile || 0; event(st, 'black_tile', 0); }
        else if (!ctx.visited.has(key)) { ctx.visited.add(key); event(st, 'tile', 0); }
        if (key === '0,0' && ctx.visited.size >= Math.ceil(g.N * g.M * 0.6)) {
          ctx.extra += (points.exitPerVictim || 0) * ctx.reported.size;
          st.state = 'finished'; st.reason = 'exit'; st.winner = 0;
        }
      }
      st.scores[0] = Math.max(0, (ctx.visited.size - 1) * (points.tile || 0) + ctx.reported.size * (points.victim || 0) + ctx.extra);
      st.progress[0] = Math.round(ctx.visited.size / (g.N * g.M) * 100);
      st.notes = [{ key: 'victims', value: `${ctx.reported.size}/${sim.arena.victims.length}` }, { key: 'tiles', value: String(ctx.visited.size) }];
    },
    report(ctx, index) {
      const { sim, st, points } = ctx;
      const p = sim.chassisPos(index);
      const v = sim.arena.victims.find((v, k) => !ctx.reported.has(k) && Math.hypot(v.x - p.x, v.z - p.z) < 0.16);
      if (v) { ctx.reported.add(sim.arena.victims.indexOf(v)); event(st, 'victim', index, { what: v.name }); }
      else { ctx.extra += points.wrongReport || 0; event(st, 'wrong_victim', index); }
    }
  }
};
