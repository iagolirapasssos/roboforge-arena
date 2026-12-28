import { describe, it, expect, beforeAll } from 'vitest';
import { initPhysics, Simulation } from '../src/core/sim.velo';
import { PRESETS, robotStats, normalizeDesign, makePart } from '../src/core/robot.velo';
import { getCompetition, checkLimits, COMPETITIONS } from '../src/core/competitions.velo';
import { ARENA_IDS } from '../src/core/arenas.velo';
import { Match, makeInlineTransport } from '../src/runtime/match.velo';
import { EXAMPLES } from '../src/examples.velo';
import { advance } from '../src/views/tournaments.velo';

beforeAll(() => initPhysics());

const steps = (sim, n) => { for (let i = 0; i < n; i++) sim.step(); };

describe('simulation', () => {
  it('builds every arena with every ready robot', () => {
    for (const a of ARENA_IDS) for (const k of Object.keys(PRESETS)) {
      const sim = new Simulation(a, [{ design: PRESETS[k]() }, { design: PRESETS[k]() }]);
      steps(sim, 30);
      const p = sim.chassisPos(0);
      expect(p.y).toBeGreaterThan(-0.02);
      sim.free();
    }
  });
  it('positive speed drives forward and turnRight raises the gyro', () => {
    const sim = new Simulation('free', [{ design: PRESETS.line() }]);
    const a = sim.chassisPos(0);
    sim.applyCommands(0, { m: { M1: 60, M2: 60 } });
    steps(sim, 120);
    const b = sim.chassisPos(0);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(0.3);
    expect(b.z).toBeLessThan(a.z);   // spawn heading 180: forward is -Z
    const g0 = sim.snapshot(0).gyro;
    sim.applyCommands(0, { m: { M1: 40, M2: -40 } });
    steps(sim, 30);
    const g1 = sim.snapshot(0).gyro;
    expect(((g1 - g0 + 360) % 360)).toBeGreaterThan(5);
    expect(((g1 - g0 + 360) % 360)).toBeLessThan(180);
  });
  it('a wheel rotated 180 degrees still drives forward in automatic mode', () => {
    const d = PRESETS.line();
    for (const p of d.parts) if (p.type === 'wheel' && p.port === 'M2') p.rot = [0, 180, 0];
    const sim = new Simulation('free', [{ design: d }]);
    const a = sim.chassisPos(0);
    sim.applyCommands(0, { m: { M1: 60, M2: 60 } });
    steps(sim, 120);
    const b = sim.chassisPos(0);
    expect(a.z - b.z).toBeGreaterThan(0.3);
    expect(Math.abs(b.x - a.x)).toBeLessThan(0.1);
  });
  it('sensors read the floor, walls and touches', () => {
    const sim = new Simulation('line', [{ design: PRESETS.line() }]);
    steps(sim, 10);
    const s = sim.snapshot(0);
    expect(['black', 'white', 'green']).toContain(s.sensors.C1.name);
    expect(typeof s.sensors.D1).toBe('number');
    expect(s.sensors.T1).toBe(false);
  });
  it('servos move arms both ways', () => {
    const sim = new Simulation('free', [{ design: PRESETS.gripper() }]);
    const arm = sim.robots[0].servos[1].arm.body;
    const y0 = arm.translation().y;
    sim.applyCommands(0, { s: { S1: 60 } });
    steps(sim, 200);
    expect(arm.translation().y).toBeGreaterThan(y0 + 0.015);
  });
  it('imported model parts get a collider', () => {
    const d = PRESETS.line();
    d.parts.push(makePart('model', { size: [40, 20, 40], scale: 0.001, data: '', format: 'stl', pos: [0, 0.08, 0] }));
    const n = normalizeDesign(d);
    const sim = new Simulation('free', [{ design: n }]);
    steps(sim, 30);
    expect(sim.chassisPos(0).y).toBeGreaterThan(-0.02);
  });
});

describe('competitions', () => {
  it('ready robots fit their competition limits', () => {
    expect(checkLimits(robotStats(PRESETS.minisumo()), getCompetition('sumo_mini').limits)).toEqual([]);
    expect(checkLimits(robotStats(PRESETS.sumo()), getCompetition('sumo_3kg').limits)).toEqual([]);
    expect(checkLimits(robotStats(PRESETS.gripper()), getCompetition('rcj_line').limits)).toEqual([]);
  });
  it('every competition can run a match', async () => {
    const sumo = EXAMPLES.find(e => e.id === 'sumo').code.python;
    for (const c of COMPETITIONS) {
      const robots = Array.from({ length: c.robots }, () => ({ design: PRESETS.sumo(), program: { lang: 'python', source: sumo } }));
      const m = new Match({ comp: getCompetition(c.id), transport: makeInlineTransport, robots });
      await m.prepare();
      await m.runFor(2);
      expect(m.sim.t).toBeGreaterThan(0.5);
      m.dispose();
    }
  }, 60000);
  it('sumo ends when a robot leaves the ring', async () => {
    const sumo = EXAMPLES.find(e => e.id === 'sumo').code;
    const m = new Match({ comp: getCompetition('sumo_3kg'), transport: makeInlineTransport, robots: [
      { design: PRESETS.sumo(), program: { lang: 'python', source: sumo.python } }, { design: PRESETS.sumo(), program: null }] });
    await m.prepare();
    const st = await m.runFor(40);
    m.dispose();
    expect(st.state).toBe('finished');
    expect(st.winner).toBe(0);
  }, 30000);
  it('brackets move winners forward', () => {
    const ms = [
      { round: 1, slot: 0, a: 'A', b: 'B', status: 'done', winner: 'A' },
      { round: 1, slot: 1, a: 'C', b: null, status: 'done', winner: 'C' },
      { round: 2, slot: 0, a: null, b: null, status: 'waiting', winner: null }
    ];
    const out = advance(ms);
    expect(out[2]).toMatchObject({ a: 'A', b: 'C', status: 'ready' });
  });
});

describe('phone remote example', () => {
  const ex = EXAMPLES.find(e => e.id === 'remote');
  for (const lang of ['javascript', 'python', 'portugol']) {
    it(`drives with the phone and brakes before the wall (${lang})`, async () => {
      let remote = { on: true, x: 0, y: 100, b: { A: true }, v: { speed: 60 } };
      const m = new Match({ comp: getCompetition('free'), transport: makeInlineTransport, remote: () => remote,
        robots: [{ design: PRESETS.gripper(), program: { lang, source: ex.code[lang] } }] });
      await m.prepare();
      const a = m.sim.chassisPos(0);
      await m.runFor(2);
      const b = m.sim.chassisPos(0);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(0.2);
      remote = { on: false, x: 0, y: 0, b: {}, v: {} };
      await m.runFor(1);
      const c = m.sim.chassisPos(0);
      await m.runFor(1);
      const d = m.sim.chassisPos(0);
      expect(Math.hypot(d.x - c.x, d.z - c.z)).toBeLessThan(0.03);
      m.dispose();
    }, 30000);
  }
});

describe('custom arenas', () => {
  it('every piece builds and simulates, in any rotation', async () => {
    const { PIECES, compileArena, newArenaDoc } = await import('../src/core/arena-pieces.velo');
    const doc = newArenaDoc();
    doc.size = [6, 6];
    doc.pieces = PIECES.filter(d => !['dohyo', 'dohyo_mini'].includes(d.kind)).map((d, i) => ({ id: 'p' + i, kind: d.kind, x: (i % 12) * 0.45 - 2.5, z: Math.floor(i / 12) * 0.45 - 2.5, rot: (i * 45) % 360, p: {} }));
    doc.pieces.push({ id: 'start', kind: 'spawn', x: 2.7, z: 2.7, rot: 0, p: { robot: 1 } });
    const arena = compileArena(doc);
    const sim = new Simulation(arena, [{ design: PRESETS.line() }]);
    steps(sim, 60);
    expect(sim.chassisPos(0).y).toBeGreaterThan(-0.05);
    sim.free();
  });
  it('templates satisfy their rules and run a match', async () => {
    const { ARENA_TEMPLATES, arenaIssues, compileArena } = await import('../src/core/arena-pieces.velo');
    const mem = {};
    globalThis.localStorage = globalThis.localStorage || { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
    const { customComp } = await import('../src/core/custom-arenas.velo');
    for (const t of ARENA_TEMPLATES) {
      const doc = t.doc();
      expect(arenaIssues(doc, compileArena(doc))).toEqual([]);
      const comp = customComp(doc);
      const robots = Array.from({ length: comp.robots }, () => ({ design: PRESETS.sumo(), program: null }));
      const m = new Match({ comp, transport: makeInlineTransport, robots });
      await m.prepare();
      await m.runFor(1);
      expect(m.sim.t).toBeGreaterThan(0.5);
      m.dispose();
    }
  }, 60000);
  it('a turned tile keeps its line under the turned piece', async () => {
    const { compileArena, newArenaDoc } = await import('../src/core/arena-pieces.velo');
    const { floorColorAt } = await import('../src/core/arena-shapes.velo');
    const doc = newArenaDoc();
    doc.base = '#ffffff';
    doc.pieces = [{ id: 'a', kind: 'line_straight', x: 0.5, z: 0, rot: 90, p: { len: 0.4 } }];
    const a = compileArena(doc);
    expect(floorColorAt(a, 0.6, 0)).toBe('#111111');   // the line now runs along X
    expect(floorColorAt(a, 0.5, 0.15)).toBe('#ffffff');
  });
});

describe('2026 rescue scoring and arena variants', () => {
  beforeAll(async () => { await initPhysics(); });
  it('every competition arena number builds and simulates', async () => {
    const { ARENA_COUNT, arenaVariant } = await import('../src/core/arenas.velo');
    for (const [b, n] of Object.entries(ARENA_COUNT)) for (let i = 1; i <= n; i++) {
      const sim = new Simulation(arenaVariant(b, i), [{ design: PRESETS.line() }, { design: PRESETS.line() }]);
      for (let s = 0; s < 30; s++) sim.step();
      sim.free();
    }
    expect(ARENA_COUNT.obr).toBeGreaterThanOrEqual(3);
    expect(ARENA_COUNT.rcj_line).toBeGreaterThanOrEqual(3);
    expect(ARENA_COUNT.rcj_maze).toBeGreaterThanOrEqual(3);
  });
  for (const id of ['obr', 'rcj_line']) it(`${id}: tiles, elements, lack of progress and exit bonus`, async () => {
    const { withArena } = await import('../src/core/competitions.velo');
    for (let n = 1; n <= 6; n++) {
      const comp = withArena(getCompetition(id), n);
      const sim = new Simulation(comp.arena, [{ design: PRESETS.line() }], { comp });
      const c = sim.arena.course;
      expect(c.tiles.length).toBeGreaterThanOrEqual(8);
      expect(c.checkpoints.length).toBeGreaterThanOrEqual(2);
      // walk the robot over every tile in order
      for (const tl of c.tiles) { sim.placeRobot(0, tl.x, tl.z, 0); for (let s = 0; s < 3; s++) sim.step(); }
      const hazards = c.tiles.reduce((a, tl) => a + tl.hazards.reduce((b, h) => b + (h === 'obstacle' || h === 'seesaw' ? 20 : 10), 0), 0);
      const last = c.tiles[c.tiles.length - 1];
      // the last tile's elements score only when the next tile is reached; count those out
      const lastPts = last.hazards.reduce((b, h) => b + (h === 'obstacle' ? 20 : 10), 0);
      expect(sim.rules.status.scores[0]).toBe(c.tiles.length * 5 + hazards - lastPts);
      // lack of progress: a new attempt from the last checkpoint
      sim.rules.report(0, 'lop');
      sim.step();
      expect(sim.rules.status.notes.find(x => x.key === 'lop').value).toBe('1');
      // goal tile, stopped for 5 s: exit bonus 60 - 5
      const before = sim.rules.status.scores[0];
      sim.placeRobot(0, c.goal.x, c.goal.z, 0);
      for (let s = 0; s < 120 * 6 && sim.rules.status.state === 'running'; s++) sim.step();
      expect(sim.rules.status.reason).toBe('goal');
      expect(sim.rules.status.scores[0]).toBeCloseTo(before + 55, 0);
      sim.free();
    }
  });
});

describe('RoboCup final ranking (2026)', () => {
  it('normalises each round by its best score, drops the worst round and adds judge scores', async () => {
    const { rcjRanking } = await import('../src/core/scoring.velo');
    const teams = [{ id: 'A', rounds: [100, 50, 80] }, { id: 'B', rounds: [50, 100, 40] }];
    const f = rcjRanking(teams);
    // A: 1, 0.5, 1 -> drop 0.5 -> 1.0 ; B: 0.5, 1, 0.5 -> drop 0.5 -> 0.75
    expect(f.rows[0]).toMatchObject({ id: 'A', field: 100, total: 100 });
    expect(f.rows[1]).toMatchObject({ id: 'B', field: 75 });
    const g = rcjRanking(teams, { A: { tdp: 50, video: 10, poster: 10, tc: 20 }, B: { tdp: 100, video: 10, poster: 10, tc: 40 } });
    // rubrics: A 0.6*0.5+0.2+0.2 = 0.7, B 1.0 -> A 0.7 normalised
    // A: 0.6*1 + 0.2*0.7 + 0.2*0.5 = 0.84 ; B: 0.6*0.75 + 0.2*1 + 0.2*1 = 0.85
    expect(g.hasJudges).toBe(true);
    expect(g.rows.map(r => r.id)).toEqual(['B', 'A']);
    expect(g.rows[0].total).toBeCloseTo(85, 1);
    expect(g.rows[1].total).toBeCloseTo(84, 1);
  });
});
