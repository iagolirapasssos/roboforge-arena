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

// Routes over the 6 x 4 tile field (column, row of each corner). Every route ends in column 5
// and leaves to the evacuation room on the right. One route per arena number.
const ROUTES = [
  [[0, 3], [0, 1], [2, 1], [2, 3], [4, 3], [4, 0], [5, 0]],
  [[0, 0], [0, 3], [2, 3], [2, 0], [4, 0], [4, 2], [5, 2]],
  [[0, 3], [3, 3], [3, 1], [1, 1], [1, 0], [5, 0]],
  [[0, 1], [0, 3], [1, 3], [1, 0], [3, 0], [3, 3], [5, 3]],
  [[0, 0], [2, 0], [2, 2], [0, 2], [0, 3], [4, 3], [4, 1], [5, 1]],
  [[0, 2], [1, 2], [1, 0], [3, 0], [3, 3], [5, 3]]
];
export const TILE_LINE_ARENAS = ROUTES.length;

export function tileLine(variant = 'rcj', n = 1) {
  const k = Math.max(1, Math.min(ROUTES.length, n | 0)) - 1;
  const cols = 6, rows = 4, roomW = 0.9;
  const W = cols * T + roomW, D = rows * T;
  const x0 = -W / 2, z0 = -D / 2, roomX = x0 + cols * T;
  const tc = (c, r) => [x0 + (c + 0.5) * T, z0 + (r + 0.5) * T];
  const corners = ROUTES[k];
  const route = corners.map(([c, r]) => tc(c, r));
  route.push([roomX - 0.01, route[route.length - 1][1]]);
  const path = densify(roundCorners(route, 0.07), 0.015);
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // straight segments between corners, in tiles
  const segs = [];
  for (let i = 0; i < corners.length - 1; i++) {
    const [c1, r1] = corners[i], [c2, r2] = corners[i + 1];
    segs.push({ i, a: route[i], dir: unit(route[i], route[i + 1]), len: Math.abs(c2 - c1) + Math.abs(r2 - r1) });
  }

  const floor = [];
  // faint tile borders (decoration only, read as white by colour sensors)
  for (let c = 0; c <= cols; c++) floor.push({ type: 'rect', x: x0 + c * T, z: 0, w: 0.003, d: D, color: '#e4e4e0' });
  for (let r = 0; r <= rows; r++) floor.push({ type: 'rect', x: x0 + cols * T / 2, z: z0 + r * T, w: cols * T, d: 0.003, color: '#e4e4e0' });

  // gap: one tile after the start of the first long segment (not the first one, where the robot starts)
  const long = segs.filter(sg => sg.len >= 2);
  const gapSeg = long.find(sg => sg.i > 0) || long[0];
  const gapC = [gapSeg.a[0] + gapSeg.dir[0] * T, gapSeg.a[1] + gapSeg.dir[1] * T], gapLen = 0.12;
  const inGap = ([x, z]) => {
    const dx = x - gapC[0], dz = z - gapC[1];
    const along = dx * gapSeg.dir[0] + dz * gapSeg.dir[1], across = -dx * gapSeg.dir[1] + dz * gapSeg.dir[0];
    return Math.abs(along) < gapLen / 2 && Math.abs(across) < 0.02;
  };
  let cur = [];
  const pieces = [];
  for (const p of path) {
    if (inGap(p)) { if (cur.length > 1) pieces.push(cur); cur = []; } else cur.push(p);
  }
  if (cur.length > 1) pieces.push(cur);
  for (const pc of pieces) floor.push({ type: 'path', points: pc, width: 0.02, closed: false, color: COLORS.black });

  // intersections at two corners: a straight stub continues past the corner; a green marker shows the turn
  const turnAt = [1, 3, 5].filter(i => i < corners.length - 1).slice(0, 2 + (k % 2));
  const inter = turnAt.map(i => ({ at: route[i], dirIn: unit(route[i - 1], route[i]), turn: unit(route[i], route[i + 1]) }));
  for (const it of inter) {
    const [x, z] = it.at;
    floor.push({ type: 'path', points: [[x, z], [x + it.dirIn[0] * 0.13, z + it.dirIn[1] * 0.13]], width: 0.02, closed: false, color: COLORS.black });
    floor.push({ type: 'path', points: [[x - it.turn[0] * 0.13, z - it.turn[1] * 0.13], [x, z]], width: 0.02, closed: false, color: COLORS.black });
    const gx = x - it.dirIn[0] * 0.04 + it.turn[0] * 0.03, gz = z - it.dirIn[1] * 0.04 + it.turn[1] * 0.03;
    floor.push({ type: 'rect', x: gx, z: gz, w: 0.025, d: 0.025, color: COLORS.green });
  }

  // start strip behind the robot and silver entrance strip at the room
  const s0 = route[0], d0 = unit(route[0], route[1]);
  floor.push({ type: 'rect', x: s0[0] - d0[0] * 0.12, z: s0[1] - d0[1] * 0.12, w: d0[0] ? 0.02 : 0.2, d: d0[0] ? 0.2 : 0.02, color: COLORS.silver });
  const entZ = route[route.length - 1][1];
  floor.push({ type: 'rect', x: roomX + 0.0125, z: entZ, w: 0.025, d: T, color: COLORS.silver });

  // inner wall pieces are added after the exit row is known
  // evacuation room with rescue corners (the green corner swaps sides on even arenas)
  const rx1 = x0 + W, rz0 = z0, rz1 = z0 + D, leg = 0.3;
  const top = [[rx1, rz1], [rx1 - leg, rz1], [rx1, rz1 - leg]], bottom = [[rx1, rz0], [rx1 - leg, rz0], [rx1, rz0 + leg]];
  const green = k % 2 ? bottom : top, red = k % 2 ? top : bottom;
  floor.push({ type: 'rect', x: roomX + roomW / 2, z: 0, w: roomW, d: D, color: '#f3f3ef' });
  floor.push({ type: 'poly', points: green, color: COLORS.green });
  floor.push({ type: 'poly', points: red, color: COLORS.red });

  const wallH = 0.1, wc = '#7d8590';
  const walls = borderWalls(W, D, wallH, wc);
  // inner wall between line field and room, open at the entrance
  const openings = [entZ];
  const segsW = [];

  // obstacle on another long segment, away from the gap
  const obSeg = long.filter(sg => sg !== gapSeg && sg.i > 0).sort((p, q) => q.len - p.len)[0] || long.find(sg => sg !== gapSeg) || gapSeg;
  const obAt = obSeg === gapSeg ? 2 : obSeg.len >= 3 ? 2 : 1;
  const ob = [obSeg.a[0] + obSeg.dir[0] * T * obAt, obSeg.a[1] + obSeg.dir[1] * T * obAt];
  // 2026 rules: obstacles are at least 15 cm high
  walls.push({ pos: [ob[0], 0.08, ob[1]], size: [0.08, 0.16, 0.08], color: '#5c6370', obstacle: true });

  // ----- course for the 2026 scoring: tiles in order, scoring elements, checkpoints, exit and goal -----
  const key = (x, z) => Math.round((x - x0) / T - 0.5) + ',' + Math.round((z - z0) / T - 0.5);
  const tiles = [], seen = new Map();
  for (let i = 0; i < corners.length - 1; i++) {
    const [c1, r1] = corners[i], [c2, r2] = corners[i + 1], steps = Math.abs(c2 - c1) + Math.abs(r2 - r1);
    for (let q = i ? 1 : 0; q <= steps; q++) {
      const c = c1 + Math.sign(c2 - c1) * q, r = r1 + Math.sign(r2 - r1) * q, [x, z] = tc(c, r);
      if (seen.has(c + ',' + r)) continue;
      const tile = { x, z, hazards: [] };
      seen.set(c + ',' + r, tile); tiles.push(tile);
    }
  }
  const hz = (pt, type) => { const tl = seen.get(key(pt[0], pt[1])); if (tl && !tl.hazards.includes(type)) tl.hazards.push(type); };
  for (const it of inter) hz(it.at, 'intersection');
  hz(gapC, 'gap'); hz(ob, 'obstacle');
  const plain = tiles.map((tl, i) => [tl, i]).filter(([tl, i]) => i > 0 && !tl.hazards.length);
  const pickCp = (f) => plain.length ? plain[Math.min(plain.length - 1, Math.floor(plain.length * f))] : null;
  const headingAt = (i) => { const a2 = tiles[Math.max(0, i - 1)], b2 = tiles[Math.min(tiles.length - 1, i + 1)]; return Math.atan2(b2.x - a2.x, b2.z - a2.z) * 180 / Math.PI; };
  const cpTiles = [[tiles[0], 0], pickCp(0.35), pickCp(0.7)].filter(Boolean).filter((v, i, arr) => arr.findIndex(w => w[1] === v[1]) === i);
  const checkpoints = cpTiles.map(([tl, i]) => ({ x: tl.x, z: tl.z, heading: i ? headingAt(i) : null }));
  // orange checkpoint discs (decoration: thin, off the line so colour sensors are not fooled)
  for (const cp of checkpoints.slice(1)) floor.push({ type: 'circle', x: cp.x + 0.1, z: cp.z + 0.1, r: 0.015, color: '#f08c00' });
  // exit door from the room back to a free tile in column 5, with the red goal strip there
  const endRow = corners[corners.length - 1][1];
  const freeRows = [0, 1, 2, 3].filter(r2 => r2 !== endRow && !seen.has('5,' + r2)).sort((p, q) => Math.abs(q - endRow) - Math.abs(p - endRow));
  const exitRow = freeRows[0] ?? (endRow ? 0 : 3);
  const [gx, gz] = tc(5, exitRow);
  floor.push({ type: 'rect', x: roomX + 0.0125, z: gz, w: 0.025, d: 0.25, color: COLORS.black });
  floor.push({ type: 'path', points: [[roomX - 0.005, gz], [gx, gz]], width: 0.02, closed: false, color: COLORS.black });
  floor.push({ type: 'rect', x: gx, z: gz, w: 0.025, d: T, color: COLORS.red });
  const goal = { x: gx, z: gz, w: T, d: T };
  openings.push(gz);
  const doors = openings.map(c => [c - 0.14, c + 0.14]).sort((p, q) => p[0] - q[0]);
  let zc = z0;
  for (const [a2, b2] of doors) { if (a2 - zc > 0.01) segsW.push([zc, a2]); zc = b2; }
  if (z0 + D - zc > 0.01) segsW.push([zc, z0 + D]);
  for (const [a2, b2] of segsW) walls.push({ pos: [roomX, wallH / 2, (a2 + b2) / 2], size: [0.012, wallH, b2 - a2], color: wc });

  const r = rng((variant === 'obr' ? 2024 : 2025) + k * 31);
  const objects = [];
  const sets = variant === 'obr' ? [[1, 1, 0, 1], [1, 0, 1], [1, 1, 1, 0, 0], [1, 1, 0], [1, 0, 1, 1], [1, 1, 1, 0]] : [[1, 1, 1, 0], [1, 1, 0], [1, 0, 1, 1, 0], [1, 1, 1], [1, 1, 0, 0], [1, 0, 1]];
  sets[k].forEach((alive, i) => objects.push({
    type: 'ball', r: 0.025, mass: 0.04, alive: !!alive,
    color: alive ? COLORS.silver : COLORS.black,
    pos: [roomX + 0.25 + r() * 0.4, 0.026, z0 + 0.3 + r() * (D - 0.6)]
  }));

  const a = route[0], b = route[1];
  const heading = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI;
  const challenges = [
    ...inter.map(it => ({ type: 'intersection', at: it.at })),
    { type: 'gap', at: gapC },
    { type: 'obstacle', at: ob }
  ];
  const obr = variant === 'obr';
  const no = k ? ' ' + (k + 1) : '';
  return {
    id: (obr ? 'obr' : 'rcj_line') + (k ? '@' + (k + 1) : ''), rules: 'rescue_line', maxRobots: 1, duration: obr ? 300 : 480,
    name: obr ? { en: 'OBR rescue arena' + (no || ' 1'), pt: 'Arena OBR resgate' + (no || ' 1'), es: 'Arena OBR rescate' + (no || ' 1') }
      : { en: 'Rescue Line arena' + (no || ' 1'), pt: 'Arena Rescue Line' + (no || ' 1'), es: 'Arena Rescue Line' + (no || ' 1') },
    goal: {
      en: 'Follow the line over 30 cm tiles: green markers show the turn, cross the gap, go around the obstacle, then enter the room and take live victims (silver) to the green corner and dead ones (black) to the red corner.',
      pt: 'Siga a linha pelos ladrilhos de 30 cm: os marcadores verdes mostram a curva, atravesse o gap, desvie do obstáculo, entre na sala e leve as vítimas vivas (prateadas) ao canto verde e as mortas (pretas) ao canto vermelho.',
      es: 'Sigue la línea por baldosas de 30 cm: los marcadores verdes indican el giro, cruza el hueco, esquiva el obstáculo y en la sala lleva las víctimas vivas (plateadas) a la esquina verde y las muertas (negras) a la roja.'
    },
    size: [W, D], base: COLORS.white, floor, walls, objects,
    spawns: [{ pos: [a[0] - d0[0] * 0.02, a[1] - d0[1] * 0.02], heading }],
    track: { points: path, checkpoints: densify(route, T), challenges, length: 0 },
    room: { x0: roomX, x1: rx1, z0: rz0, z1: rz1 },
    zones: { alive: green, dead: red },
    course: { tiles, checkpoints, goal, room: { x: (roomX + rx1) / 2, z: (rz0 + rz1) / 2, w: rx1 - roomX, d: rz1 - rz0 }, zones: { alive: green, dead: red } }
  };
}

export const RCJ_MAZE_ARENAS = 5;
export function rcjMaze(n = 1) {
  const k = Math.max(1, Math.min(RCJ_MAZE_ARENAS, n | 0)) - 1;
  const N = [6, 6, 7, 5, 7][k], M = [5, 4, 5, 5, 4][k], h = 0.15, t = 0.012, wc = '#d9c7a3';
  const W = N * T, D = M * T, x0 = -W / 2, z0 = -D / 2, rnd = rng(99 + k * 53);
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
    id: 'rcj_maze' + (k ? '@' + (k + 1) : ''), rules: 'maze_rcj', maxRobots: 1, duration: 480,
    name: { en: 'Rescue Maze arena ' + (k + 1), pt: 'Arena Rescue Maze ' + (k + 1), es: 'Arena Rescue Maze ' + (k + 1) },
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
