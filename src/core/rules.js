// Match rules: decide progress, points, winners and the end of a match.
import { shapeContains } from './arenas.js';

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
  return {
    get status() {
      return {
        ...st, t: sim.t, duration,
        timeLeft: duration ? Math.max(0, duration - sim.t) : null,
        scores: st.scores.slice(), progress: st.progress.slice(), notes: st.notes.slice()
      };
    },
    update() {
      if (st.state !== 'running') return;
      R.update?.(ctx);
      if (st.state === 'running' && duration && sim.t >= duration) {
        st.state = 'finished';
        st.reason = 'time';
        R.onTime?.(ctx);
      }
    },
    report(index, what) { if (st.state === 'running') R.report?.(ctx, index, what); },
    stop(reason = 'stopped') { if (st.state === 'running') { st.state = 'finished'; st.reason = reason; } },
    takeEvents() { const e = st.events; st.events = []; return e; }
  };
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

  rescue_line: {
    init(ctx) {
      const { sim } = ctx;
      const tr = sim.arena.track;
      ctx.next = 1;
      ctx.done = new Set();
      ctx.inRoom = false;
      ctx.chal = tr.challenges.map(c => {
        let best = 0, bd = Infinity;
        tr.checkpoints.forEach((q, k) => { const d = Math.hypot(q[0] - c.at[0], q[1] - c.at[1]); if (d < bd) { bd = d; best = k; } });
        return { ...c, after: best + 1 };
      });
      ctx.rescued = new Map();
    },
    update(ctx) {
      const { sim, st, points } = ctx;
      const tr = sim.arena.track, p = sim.chassisPos(0);
      if (!p) return;
      if (p.y < -0.05) { st.state = 'finished'; st.reason = 'fell'; return; }
      let line = 0;
      const cps = tr.checkpoints;
      if (ctx.next < cps.length && near(p, cps[ctx.next], 0.12)) { ctx.next++; event(st, 'checkpoint', 0); }
      line += (ctx.next - 1) * (points.tile || 0);
      for (const c of ctx.chal) {
        if (ctx.next > c.after) {
          if (!ctx.done.has(c)) { ctx.done.add(c); event(st, 'challenge', 0, { what: c.type }); }
          line += points[c.type] || 0;
        }
      }
      const room = sim.arena.room;
      if (!ctx.inRoom && p.x > room.x0 + 0.06) { ctx.inRoom = true; event(st, 'room', 0); }
      if (ctx.inRoom) line += points.room || 0;
      // victims
      let alive = 0, dead = 0, aliveTotal = 0;
      const zones = sim.arena.zones;
      for (const o of sim.objects) {
        if (o.def.type !== 'ball') continue;
        const t = o.body.translation();
        if (o.def.alive) aliveTotal++;
        const zone = o.def.alive ? zones.alive : zones.dead;
        if (t.y < 0.08 && shapeContains({ type: 'poly', points: zone }, t.x, t.z)) o.def.alive ? alive++ : dead++;
      }
      const deadCounts = alive === aliveTotal;
      st.scores[0] = line + alive * (points.alive || 0) + (deadCounts ? dead * (points.dead || 0) : 0);
      const totalCps = cps.length - 1;
      st.progress[0] = Math.round(Math.min(1, (ctx.next - 1) / Math.max(1, totalCps)) * 100);
      st.notes = [{ key: 'alive', value: `${alive}/${aliveTotal}` }, { key: 'dead', value: String(dead) }];
      const totalVictims = sim.objects.filter(o => o.def.type === 'ball').length;
      if (alive + dead === totalVictims && deadCounts) { st.state = 'finished'; st.reason = 'all_rescued'; st.winner = 0; }
    }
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
