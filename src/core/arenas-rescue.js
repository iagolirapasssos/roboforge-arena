// Tile-based rescue arenas inspired by RoboCup Junior Rescue Line / Rescue Maze and OBR.
// These are practice fields that follow the spirit of the rules (30 cm tiles, black line,
// green markers, gaps, obstacle, evacuation room with victims), not official copies.
import { COLORS, rng, borderWalls } from './arenas.js';

const T = 0.30;

function roundCorners(pts, radius = 0.08, steps = 6) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], [cx, cz] = pts[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    const p1 = [bx - (bx - ax) / l1 * r, bz - (bz - az) / l1 * r];
    const p2 = [bx + (cx - bx) / l2 * r, bz + (cz - bz) / l2 * r];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push([u * u * p1[0] + 2 * u * t * bx + t * t * p2[0], u * u * p1[1] + 2 * u * t * bz + t * t * p2[1]]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function densify(pts, step = 0.02) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}

export function tileLine(variant = 'rcj') {
  const cols = 6, rows = 4, roomW = 0.9;
  const W = cols * T + roomW, D = rows * T;
  const x0 = -W / 2, z0 = -D / 2, roomX = x0 + cols * T;
  const tc = (c, r) => [x0 + (c + 0.5) * T, z0 + (r + 0.5) * T];
  const route = [[0, 3], [0, 1], [2, 1], [2, 3], [4, 3], [4, 0], [5, 0]].map(([c, r]) => tc(c, r));
  route.push([roomX - 0.01, route[route.length - 1][1]]);
  const path = densify(roundCorners(route, 0.07), 0.015);

  const floor = [];
  // faint tile borders (decoration only, read as white by colour sensors)
  for (let c = 0; c <= cols; c++) floor.push({ type: 'rect', x: x0 + c * T, z: 0, w: 0.003, d: D, color: '#e4e4e0' });
  for (let r = 0; r <= rows; r++) floor.push({ type: 'rect', x: x0 + cols * T / 2, z: z0 + r * T, w: cols * T, d: 0.003, color: '#e4e4e0' });

  // line with a gap on the segment (2,3) -> (4,3)
  const gapC = tc(3, 3), gapLen = 0.12;
  const inGap = ([x, z]) => Math.abs(z - gapC[1]) < 0.02 && Math.abs(x - gapC[0]) < gapLen / 2;
  let cur = [];
  const pieces = [];
  for (const p of path) {
    if (inGap(p)) { if (cur.length > 1) pieces.push(cur); cur = []; } else cur.push(p);
  }
  if (cur.length > 1) pieces.push(cur);
  for (const pc of pieces) floor.push({ type: 'path', points: pc, width: 0.02, closed: false, color: COLORS.black });

  // intersections: a straight stub continues past the corner; a green marker shows the turn
  const inter = [
    { at: tc(0, 1), stub: [0, -1], dirIn: [0, -1], turn: [1, 0] },   // going up, turn right (+x)
    { at: tc(4, 3), stub: [1, 0], dirIn: [1, 0], turn: [0, -1] }     // going +x, turn left (-z)
  ];
  for (const it of inter) {
    const [x, z] = it.at;
    floor.push({ type: 'path', points: [[x, z], [x + it.stub[0] * 0.13, z + it.stub[1] * 0.13]], width: 0.02, closed: false, color: COLORS.black });
    floor.push({ type: 'path', points: [[x - it.turn[0] * 0.13, z - it.turn[1] * 0.13], [x, z]], width: 0.02, closed: false, color: COLORS.black });
    const gx = x - it.dirIn[0] * 0.04 + it.turn[0] * 0.03, gz = z - it.dirIn[1] * 0.04 + it.turn[1] * 0.03;
    floor.push({ type: 'rect', x: gx, z: gz, w: 0.025, d: 0.025, color: COLORS.green });
  }

  // start tile marker and silver entrance strip
  const s0 = route[0];
  floor.push({ type: 'rect', x: s0[0], z: s0[1] + 0.12, w: 0.2, d: 0.02, color: COLORS.silver });
  const entZ = route[route.length - 1][1];
  floor.push({ type: 'rect', x: roomX + 0.0125, z: entZ, w: 0.025, d: T, color: COLORS.silver });

  // evacuation room with rescue corners
  const rx1 = x0 + W, rz0 = z0, rz1 = z0 + D, leg = 0.3;
  const green = [[rx1, rz1], [rx1 - leg, rz1], [rx1, rz1 - leg]];
  const red = [[rx1, rz0], [rx1 - leg, rz0], [rx1, rz0 + leg]];
  floor.push({ type: 'rect', x: roomX + roomW / 2, z: 0, w: roomW, d: D, color: '#f3f3ef' });
  floor.push({ type: 'poly', points: green, color: COLORS.green });
  floor.push({ type: 'poly', points: red, color: COLORS.red });

  const wallH = 0.1, wc = '#7d8590';
  const walls = borderWalls(W, D, wallH, wc);
  // inner wall between line field and room, open at the entrance
  const openZ0 = entZ - T / 2, openZ1 = entZ + T / 2;
  const segs = [[z0, openZ0], [openZ1, z0 + D]].filter(([a, b]) => b - a > 0.01);
  for (const [a, b] of segs) walls.push({ pos: [roomX, wallH / 2, (a + b) / 2], size: [0.012, wallH, b - a], color: wc });

  // obstacle in the middle of the vertical segment at column 4
  const ob = tc(4, 1.5);
  walls.push({ pos: [ob[0], 0.06, ob[1]], size: [0.08, 0.12, 0.08], color: '#5c6370', obstacle: true });

  const r = rng(variant === 'obr' ? 2024 : 2025);
  const objects = [];
  const victims = variant === 'obr' ? [1, 1, 0, 1] : [1, 1, 1, 0];   // 1 = alive (silver), 0 = dead (black)
  victims.forEach((alive, i) => objects.push({
    type: 'ball', r: 0.025, mass: 0.04, alive: !!alive,
    color: alive ? COLORS.silver : COLORS.black,
    pos: [roomX + 0.25 + r() * 0.4, 0.026, z0 + 0.25 + r() * (D - 0.5)]
  }));

  const a = route[0], b = route[1];
  const heading = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI;
  const challenges = [
    ...inter.map(it => ({ type: 'intersection', at: it.at })),
    { type: 'gap', at: gapC },
    { type: 'obstacle', at: ob }
  ];
  const obr = variant === 'obr';
  return {
    id: obr ? 'obr' : 'rcj_line', rules: 'rescue_line', maxRobots: 1, duration: obr ? 300 : 480,
    name: obr ? { en: 'OBR rescue (practice)', pt: 'OBR resgate (treino)', es: 'OBR rescate (práctica)' }
      : { en: 'RoboCup Junior Rescue Line (practice)', pt: 'RoboCup Junior Rescue Line (treino)', es: 'RoboCup Junior Rescue Line (práctica)' },
    goal: {
      en: 'Follow the line over 30 cm tiles: green markers show the turn, cross the gap, go around the obstacle, then enter the room and take live victims (silver) to the green corner and dead ones (black) to the red corner.',
      pt: 'Siga a linha pelos ladrilhos de 30 cm: os marcadores verdes mostram a curva, atravesse o gap, desvie do obstáculo, entre na sala e leve as vítimas vivas (prateadas) ao canto verde e as mortas (pretas) ao canto vermelho.',
      es: 'Sigue la línea por baldosas de 30 cm: los marcadores verdes indican el giro, cruza el hueco, esquiva el obstáculo y en la sala lleva las víctimas vivas (plateadas) a la esquina verde y las muertas (negras) a la roja.'
    },
    size: [W, D], base: COLORS.white, floor, walls, objects,
    spawns: [{ pos: [a[0], a[1] + 0.02], heading }],
    track: { points: path, checkpoints: densify(route, T).filter((_, i) => i % 1 === 0), challenges, length: 0 },
    room: { x0: roomX, x1: rx1, z0: rz0, z1: rz1 },
    zones: { alive: green, dead: red }
  };
}

export function rcjMaze() {
  const N = 6, M = 5, h = 0.15, t = 0.012, wc = '#d9c7a3';
  const W = N * T, D = M * T, x0 = -W / 2, z0 = -D / 2, rnd = rng(99);
  const cell = [...Array(N)].map(() => [...Array(M)].map(() => ({ e: true, s: true, v: false })));
  const stack = [[0, 0]]; cell[0][0].v = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([di, dj]) => [i + di, j + dj, di, dj])
      .filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < M && !cell[a][b].v);
    if (!nb.length) { stack.pop(); continue; }
    const [a, b, di, dj] = nb[Math.floor(rnd() * nb.length)];
    if (di === 1) cell[i][j].e = false; if (di === -1) cell[a][b].e = false;
    if (dj === 1) cell[i][j].s = false; if (dj === -1) cell[a][b].s = false;
    cell[a][b].v = true; stack.push([a, b]);
  }
  // open a few extra passages so the maze has loops (like real fields)
  for (let k = 0; k < 4; k++) {
    const i = Math.floor(rnd() * (N - 1)), j = Math.floor(rnd() * (M - 1));
    if (rnd() < 0.5) cell[i][j].e = false; else cell[i][j].s = false;
  }
  const center = (i, j) => [x0 + (i + 0.5) * T, z0 + (j + 0.5) * T];
  const walls = borderWalls(W, D, h, wc);
  const wallList = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const [cx, cz] = center(i, j);
    if (cell[i][j].e && i < N - 1) { walls.push({ pos: [cx + T / 2, h / 2, cz], size: [t, h, T + t], color: wc }); wallList.push({ x: cx + T / 2, z: cz, axis: 'z' }); }
    if (cell[i][j].s && j < M - 1) { walls.push({ pos: [cx, h / 2, cz + T / 2], size: [T + t, h, t], color: wc }); wallList.push({ x: cx, z: cz + T / 2, axis: 'x' }); }
  }
  for (const [x, z, axis] of [[x0, null, 'z'], [x0 + W, null, 'z'], [null, z0, 'x'], [null, z0 + D, 'x']]) {
    for (let k = 0; k < (axis === 'z' ? M : N); k++) {
      wallList.push(axis === 'z' ? { x, z: z0 + (k + 0.5) * T, axis, border: true } : { x: x0 + (k + 0.5) * T, z, axis, border: true });
    }
  }
  // special tiles
  const tiles = [];
  const pick = () => { for (;;) { const i = Math.floor(rnd() * N), j = Math.floor(rnd() * M); if ((i || j) && !tiles.some(q => q.i === i && q.j === j)) return [i, j]; } };
  for (const [type, color] of [['black', COLORS.black], ['black', COLORS.black], ['blue', COLORS.blue], ['silver', COLORS.silver], ['silver', COLORS.silver]]) {
    const [i, j] = pick(); const [x, z] = center(i, j);
    tiles.push({ i, j, type, x, z });
  }
  const floor = tiles.map(q => ({ type: 'rect', x: q.x, z: q.z, w: T - 0.01, d: T - 0.01, color: q.type === 'black' ? COLORS.black : q.type === 'blue' ? COLORS.blue : COLORS.silver }));
  const [sx, sz] = center(0, 0);
  floor.push({ type: 'rect', x: sx, z: sz, w: T - 0.01, d: T - 0.01, color: '#e9e3d4' });
  // colour victims painted on wall faces (red, yellow, green)
  const victims = [];
  const vcols = [['red', COLORS.red], ['yellow', COLORS.yellow], ['green', COLORS.green], ['red', COLORS.red], ['green', COLORS.green]];
  const shuffled = wallList.slice().sort(() => rnd() - 0.5);
  for (const [name, color] of vcols) {
    const w = shuffled.pop();
    const side = (w.border ? (w.axis === 'z' ? (w.x < 0 ? 1 : -1) : (w.z < 0 ? 1 : -1)) : (rnd() < 0.5 ? 1 : -1));
    const off = t / 2 + 0.002;
    const pos = w.axis === 'z' ? [w.x + side * off, 0.07, w.z] : [w.x, 0.07, w.z + side * off];
    const size = w.axis === 'z' ? [0.003, 0.04, 0.04] : [0.04, 0.04, 0.003];
    walls.push({ pos, size, color, victim: name });
    victims.push({ name, x: pos[0], z: pos[2] });
  }
  return {
    id: 'rcj_maze', rules: 'maze_rcj', maxRobots: 1, duration: 480,
    name: { en: 'RoboCup Junior Rescue Maze (practice)', pt: 'RoboCup Junior Rescue Maze (treino)', es: 'RoboCup Junior Rescue Maze (práctica)' },
    goal: {
      en: 'Explore the 30 cm tiles, avoid black tiles, find colour victims on the walls (stop next to them and call reportVictim) and come back to the start tile.',
      pt: 'Explore os ladrilhos de 30 cm, evite os ladrilhos pretos, encontre as vítimas coloridas nas paredes (pare ao lado e chame sinalizarVitima) e volte ao ladrilho inicial.',
      es: 'Explora las baldosas de 30 cm, evita las negras, encuentra las víctimas de color en las paredes (detente y llama reportarVictima) y vuelve a la baldosa inicial.'
    },
    size: [W, D], base: '#f7f3ea', floor, walls, objects: [],
    grid: { x0, z0, T, N, M }, tiles, victims,
    spawns: [{ pos: [sx, sz], heading: 0 }]
  };
}
