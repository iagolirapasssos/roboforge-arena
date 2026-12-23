// Arena definitions. Everything is data plus a few pure helpers so the same
// arena can be simulated in a browser, in a test runner or on a match host.
// Floor top is at y = 0 unless a "platform" says otherwise.
import { tileLine, rcjMaze } from './arenas-rescue.js';

export const COLORS = {
  black: '#111111', white: '#f5f5f0', green: '#1f9d4a', red: '#d63a3a',
  blue: '#2f6fed', yellow: '#f2c230', silver: '#c9ced6', gray: '#8a8f98', orange: '#f08a24'
};

// ---------- shape helpers ----------
export function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cz = az + t * dz;
  return Math.hypot(px - cx, pz - cz);
}

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function shapeContains(s, x, z) {
  switch (s.type) {
    case 'rect': return Math.abs(x - s.x) <= s.w / 2 && Math.abs(z - s.z) <= s.d / 2;
    case 'circle': return Math.hypot(x - s.x, z - s.z) <= s.r;
    case 'ring': { const r = Math.hypot(x - s.x, z - s.z); return r >= s.r1 && r <= s.r2; }
    case 'poly': return pointInPoly(x, z, s.points);
    case 'path': {
      const p = s.points, hw = s.width / 2, n = p.length;
      const segs = s.closed ? n : n - 1;
      for (let i = 0; i < segs; i++) {
        const a = p[i], b = p[(i + 1) % n];
        if (distToSeg(x, z, a[0], a[1], b[0], b[1]) <= hw) return true;
      }
      return false;
    }
    default: return false;
  }
}

// Colour of the floor drawing at (x, z). Returns a hex string or null (no drawing, e.g. a hole).
export function floorColorAt(arena, x, z) {
  const shapes = arena.floor || [];
  for (let i = shapes.length - 1; i >= 0; i--) {
    if (shapeContains(shapes[i], x, z)) return shapes[i].color;
  }
  return arena.base;
}

export function hexToRgb(hex) {
  const h = String(hex || '#000').replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h.slice(0, 6), 16) || 0;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

// ---------- path builders ----------
function sampleCatmull(ctrl, perSeg = 14) {
  const out = [], n = ctrl.length;
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

export function pathLength(pts, closed) {
  let L = 0;
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    L += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return L;
}

export function checkpointsAlong(pts, every) {
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (acc >= every) { out.push(b); acc = 0; }
  }
  return out;
}

// Deterministic pseudo random generator (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- arenas ----------
function sumoArena(R = 0.77, id = 'sumo') {
  const mini = R < 0.5;
  return {
    id, rules: 'sumo', maxRobots: 2, duration: 180,
    name: mini ? { en: 'Mini sumo ring (77 cm)', pt: 'Ringue de mini sumô (77 cm)', es: 'Ring de minisumo (77 cm)' }
      : { en: 'Sumo ring (154 cm)', pt: 'Ringue de sumô (154 cm)', es: 'Ring de sumo (154 cm)' },
    goal: {
      en: 'Push the other robot out of the ring. The white edge warns that you are close to falling.',
      pt: 'Empurre o outro robô para fora do ringue. A borda branca avisa que você está perto de cair.',
      es: 'Empuja al otro robot fuera del ring. El borde blanco avisa que estás cerca de caer.'
    },
    size: [R * 3, R * 3], base: null, ground: { y: mini ? -0.05 : -0.12, color: '#5b6270' },
    platforms: [{ shape: 'cylinder', x: 0, z: 0, r: R, top: 0, height: mini ? 0.025 : 0.05, color: COLORS.black }],
    floor: [
      { type: 'circle', x: 0, z: 0, r: R, color: COLORS.white },
      { type: 'circle', x: 0, z: 0, r: R - (mini ? 0.025 : 0.05), color: COLORS.black },
      { type: 'rect', x: R * 0.13, z: 0, w: 0.01 * (mini ? 1 : 2), d: R * 0.26, color: '#7a5230' },
      { type: 'rect', x: -R * 0.13, z: 0, w: 0.01 * (mini ? 1 : 2), d: R * 0.26, color: '#7a5230' }
    ],
    walls: [], objects: [],
    spawns: [{ pos: [R * 0.45, 0], heading: -90 }, { pos: [-R * 0.45, 0], heading: 90 }],
    ring: { x: 0, z: 0, r: R }
  };
}

const LINE_TRACKS = [
  [[-1.1, -0.6], [-0.4, -0.75], [0.3, -0.5], [1.0, -0.7], [1.25, 0.0], [1.0, 0.65], [0.35, 0.45], [-0.15, 0.75], [-0.75, 0.55], [-1.25, 0.1]],
  [[-1.2, -0.7], [0.0, -0.75], [1.2, -0.7], [1.25, 0.0], [0.6, 0.1], [0.3, 0.7], [-0.3, 0.7], [-0.6, 0.1], [-1.25, 0.0]],
  [[-1.2, 0.0], [-0.9, -0.7], [-0.3, -0.2], [0.3, -0.75], [0.9, -0.2], [1.25, -0.6], [1.25, 0.6], [0.6, 0.75], [0.0, 0.3], [-0.6, 0.75]],
  [[-1.25, -0.75], [1.25, -0.75], [1.25, -0.2], [-0.6, -0.2], [-0.6, 0.2], [1.25, 0.2], [1.25, 0.75], [-1.25, 0.75]]
];
function lineArena(n = 1) {
  const k = Math.max(1, Math.min(LINE_TRACKS.length, n)) - 1;
  const ctrl = LINE_TRACKS[k];
  const path = sampleCatmull(ctrl, 16);
  const cps = checkpointsAlong(path, 0.35);
  const a = path[0], b = path[1];
  const heading = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI;
  return {
    id: 'line' + (k ? '@' + (k + 1) : ''), rules: 'line', maxRobots: 1, duration: 180,
    name: { en: 'Line track ' + (k + 1), pt: 'Pista de linha ' + (k + 1), es: 'Pista de línea ' + (k + 1) },
    goal: {
      en: 'Follow the black line for a full lap. Each checkpoint you pass counts.',
      pt: 'Siga a linha preta e complete uma volta. Cada ponto de controle conta.',
      es: 'Sigue la línea negra y completa una vuelta. Cada punto de control cuenta.'
    },
    size: [3.0, 2.0], base: COLORS.white,
    floor: [
      { type: 'path', points: path, width: 0.022, closed: true, color: COLORS.black },
      { type: 'rect', x: a[0], z: a[1], w: 0.05, d: 0.05, color: COLORS.green }
    ],
    walls: borderWalls(3.0, 2.0, 0.05, '#c9ced6'), objects: [],
    spawns: [{ pos: [a[0], a[1]], heading }],
    track: { points: path, checkpoints: cps, length: pathLength(path, true) }
  };
}

export function borderWalls(w, d, h, color) {
  const t = 0.02;
  return [
    { pos: [0, h / 2, d / 2 + t / 2], size: [w + 2 * t, h, t], color },
    { pos: [0, h / 2, -d / 2 - t / 2], size: [w + 2 * t, h, t], color },
    { pos: [w / 2 + t / 2, h / 2, 0], size: [t, h, d], color },
    { pos: [-w / 2 - t / 2, h / 2, 0], size: [t, h, d], color }
  ];
}

function rescueArena(n = 1) {
  const k = Math.max(1, Math.min(4, n)) - 1;
  const W = 2.0, D = 1.6, r = rng(7 + k * 19);
  const cx = [1, -1, 1, -1][k], cz = [1, 1, -1, -1][k];
  const objects = [];
  for (let i = 0; i < 5 + k; i++) {
    objects.push({
      type: 'ball', r: 0.024, mass: 0.03, color: i % 3 === 2 ? COLORS.black : COLORS.silver,
      pos: [-0.6 + r() * 1.2, 0.025, -0.45 + r() * 0.9]
    });
  }
  return {
    id: 'rescue' + (k ? '@' + (k + 1) : ''), rules: 'rescue', maxRobots: 1, duration: 240,
    name: { en: 'Rescue room ' + (k + 1), pt: 'Sala de resgate ' + (k + 1), es: 'Sala de rescate ' + (k + 1) },
    goal: {
      en: 'Use a gripper to carry the victims (balls) into the green rescue area. 10 points each.',
      pt: 'Use uma garra para levar as vítimas (bolinhas) até a área verde. 10 pontos por vítima.',
      es: 'Usa una garra para llevar las víctimas (bolas) al área verde. 10 puntos cada una.'
    },
    size: [W, D], base: '#e9ecef',
    floor: [
      { type: 'rect', x: cx * (W / 2 - 0.2), z: cz * (D / 2 - 0.2), w: 0.4, d: 0.4, color: COLORS.green },
      { type: 'rect', x: -cx * (W / 2 - 0.15), z: -cz * (D / 2 - 0.15), w: 0.3, d: 0.3, color: COLORS.silver }
    ],
    walls: [
      ...borderWalls(W, D, 0.1, '#7d8590'),
      { pos: [cx * (W / 2 - 0.2), 0.006, cz * (D / 2 - 0.4)], size: [0.4, 0.012, 0.012], color: COLORS.green },
      ...(k >= 2 ? [{ pos: [0, 0.05, 0], size: [0.5, 0.1, 0.02], color: '#7d8590' }] : [])
    ],
    objects,
    zone: { x: cx * (W / 2 - 0.2), z: cz * (D / 2 - 0.2), w: 0.4, d: 0.4 },
    spawns: [{ pos: [-cx * (W / 2 - 0.15), -cz * (D / 2 - 0.15)], heading: cz > 0 ? 0 : 180 }]
  };
}

function mazeArena(n = 1) {
  const k = Math.max(1, Math.min(4, n)) - 1;
  const N = [5, 5, 6, 6][k], C = [0.42, 0.42, 0.36, 0.36][k], W = N * C, rnd = rng(1234 + k * 77), h = 0.12, t = 0.014, wc = '#3a4150';
  // walls[i][j] = { e: east wall, s: south wall } using recursive backtracker
  const cell = [...Array(N)].map(() => [...Array(N)].map(() => ({ e: true, s: true, v: false })));
  const stack = [[0, 0]]; cell[0][0].v = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([di, dj]) => [i + di, j + dj, di, dj])
      .filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !cell[a][b].v);
    if (!nb.length) { stack.pop(); continue; }
    const [a, b, di, dj] = nb[Math.floor(rnd() * nb.length)];
    if (di === 1) cell[i][j].e = false;
    if (di === -1) cell[a][b].e = false;
    if (dj === 1) cell[i][j].s = false;
    if (dj === -1) cell[a][b].s = false;
    cell[a][b].v = true; stack.push([a, b]);
  }
  const x0 = -W / 2, z0 = -W / 2;
  const walls = borderWalls(W, W, h, wc);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const cx = x0 + (i + 0.5) * C, cz = z0 + (j + 0.5) * C;
    if (cell[i][j].e && i < N - 1) walls.push({ pos: [cx + C / 2, h / 2, cz], size: [t, h, C + t], color: wc });
    if (cell[i][j].s && j < N - 1) walls.push({ pos: [cx, h / 2, cz + C / 2], size: [C + t, h, t], color: wc });
  }
  const gx = x0 + (N - 0.5) * C, gz = z0 + (N - 0.5) * C;
  // spawn faces +Z (heading 0) inside cell (0,0)
  return {
    id: 'maze' + (k ? '@' + (k + 1) : ''), rules: 'maze', maxRobots: 1, duration: 300,
    name: { en: 'Maze ' + (k + 1), pt: 'Labirinto ' + (k + 1), es: 'Laberinto ' + (k + 1) },
    goal: {
      en: 'Find the red square at the far corner. Distance sensors help you follow the walls.',
      pt: 'Encontre o quadrado vermelho no canto oposto. Sensores de distância ajudam a seguir as paredes.',
      es: 'Encuentra el cuadrado rojo en la esquina opuesta. Los sensores de distancia ayudan a seguir las paredes.'
    },
    size: [W, W], base: '#f1efe9',
    floor: [{ type: 'rect', x: gx, z: gz, w: C * 0.8, d: C * 0.8, color: COLORS.red }],
    walls, objects: [],
    goalRect: { x: gx, z: gz, w: C * 0.8, d: C * 0.8 },
    spawns: [{ pos: [x0 + C / 2, z0 + C / 2], heading: 0 }]
  };
}

const COMBAT_PITS = [
  [{ x: 0, z: 0.75, w: 0.5, d: 0.35 }, { x: 0, z: -0.75, w: 0.5, d: 0.35 }],
  [{ x: 0.75, z: 0.75, w: 0.4, d: 0.4 }, { x: -0.75, z: -0.75, w: 0.4, d: 0.4 }, { x: 0.75, z: -0.75, w: 0.4, d: 0.4 }, { x: -0.75, z: 0.75, w: 0.4, d: 0.4 }],
  [{ x: 0, z: 0, w: 0.45, d: 0.45 }]
];
function combatArena(n = 1) {
  const k = Math.max(1, Math.min(COMBAT_PITS.length, n)) - 1;
  const W = 2.4;
  const pits = COMBAT_PITS[k];
  const objects = [
    { type: 'box', size: [0.12, 0.12, 0.12], mass: 0.15, color: COLORS.orange, pos: [0.6, 0.06, 0.6] },
    { type: 'box', size: [0.12, 0.12, 0.12], mass: 0.15, color: COLORS.orange, pos: [-0.6, 0.06, -0.6] }
  ];
  return {
    id: 'combat' + (k ? '@' + (k + 1) : ''), rules: 'combat', maxRobots: 2, duration: 120,
    name: { en: 'Battle arena ' + (k + 1), pt: 'Arena de combate ' + (k + 1), es: 'Arena de combate ' + (k + 1) },
    goal: {
      en: 'Push the other robot into one of the pits. Yellow stripes mark the danger zones.',
      pt: 'Empurre o outro robô para dentro de um dos buracos. As faixas amarelas marcam o perigo.',
      es: 'Empuja al otro robot a uno de los pozos. Las franjas amarillas marcan el peligro.'
    },
    size: [W, W], base: '#3d434d', holes: pits,
    ground: { y: -0.25, color: '#1d2027' },
    floor: [
      ...pits.map(p => ({ type: 'rect', x: p.x, z: p.z, w: p.w + 0.1, d: p.d + 0.1, color: COLORS.yellow })),
      ...pits.map(p => ({ type: 'rect', x: p.x, z: p.z, w: p.w, d: p.d, color: null })),
      ...(k === 2 ? [] : [{ type: 'circle', x: 0, z: 0, r: 0.3, color: '#4c5360' }])
    ],
    walls: borderWalls(W, W, 0.12, '#9aa4b2'), objects,
    spawns: [{ pos: [0.8, 0], heading: -90 }, { pos: [-0.8, 0], heading: 90 }]
  };
}

function freeArena() {
  const objects = [];
  const cols = [COLORS.red, COLORS.blue, COLORS.yellow, COLORS.green];
  for (let i = 0; i < 4; i++) objects.push({ type: 'can', r: 0.033, h: 0.12, mass: 0.08, color: cols[i], pos: [-0.9 + i * 0.6, 0.06, 1.1] });
  for (let i = 0; i < 3; i++) objects.push({ type: 'box', size: [0.1, 0.1, 0.1], mass: 0.1, color: '#c08a4a', pos: [1.2, 0.05, -0.6 + i * 0.3] });
  for (let i = 0; i < 4; i++) objects.push({ type: 'ball', r: 0.03, mass: 0.03, color: cols[(i + 1) % 4], pos: [-1.2, 0.03, -0.9 + i * 0.25] });
  return {
    id: 'free', rules: 'free', maxRobots: 2, duration: 0,
    name: { en: 'Free practice', pt: 'Treino livre', es: 'Práctica libre' },
    goal: {
      en: 'An open field with colour bands, a ramp, cans, boxes and balls to test your robot.',
      pt: 'Um campo aberto com faixas coloridas, rampa, latas, caixas e bolinhas para testar o robô.',
      es: 'Un campo abierto con franjas de colores, rampa, latas, cajas y bolas para probar tu robot.'
    },
    size: [4.0, 4.0], base: '#e6e9ee',
    floor: [
      { type: 'rect', x: 0, z: -0.3, w: 0.6, d: 0.04, color: COLORS.black },
      { type: 'rect', x: 0, z: -0.5, w: 0.6, d: 0.04, color: COLORS.green },
      { type: 'rect', x: 0, z: -0.7, w: 0.6, d: 0.04, color: COLORS.red },
      { type: 'rect', x: 0, z: -0.9, w: 0.6, d: 0.04, color: COLORS.blue },
      { type: 'rect', x: 0, z: -1.1, w: 0.6, d: 0.04, color: COLORS.yellow },
      { type: 'ring', x: -0.9, z: 0.2, r1: 0.4, r2: 0.42, color: COLORS.black }
    ],
    walls: [
      ...borderWalls(4.0, 4.0, 0.15, '#9aa4b2'),
      { pos: [1.2, 0.06, 1.0], size: [0.5, 0.02, 0.8], rot: [-12, 0, 0], color: '#8d6e4f' }
    ],
    objects,
    spawns: [{ pos: [0, 0.4], heading: 180 }, { pos: [0.6, 0.4], heading: 180 }]
  };
}

const BUILDERS = {
  sumo: () => sumoArena(0.77, 'sumo'), sumo_mini: () => sumoArena(0.385, 'sumo_mini'),
  rcj_line: (n) => tileLine('rcj', n), obr: (n) => tileLine('obr', n), rcj_maze: rcjMaze, line: lineArena, rescue: rescueArena, maze: mazeArena, combat: combatArena, free: freeArena };
export const ARENA_IDS = Object.keys(BUILDERS);
// How many different arenas each field type has ("obr@2" is the second OBR arena).
// Sumo has one ring because the rules fix its size; free practice has one open field.
export const ARENA_COUNT = { sumo: 1, sumo_mini: 1, rcj_line: 6, obr: 6, rcj_maze: 5, line: LINE_TRACKS.length, rescue: 4, maze: 4, combat: COMBAT_PITS.length, free: 1 };
export function arenaVariant(base, n) { return n > 1 ? `${base}@${n}` : base; }
export function splitArenaId(id) { const [b, n] = String(id).split('@'); return [b, Math.max(1, Number(n) || 1)]; }
const cache = new Map();
export function getArena(id) {
  let [base, n] = splitArenaId(id);
  if (!BUILDERS[base]) { base = 'free'; n = 1; }
  n = Math.min(n, ARENA_COUNT[base] || 1);
  const key = arenaVariant(base, n);
  if (!cache.has(key)) cache.set(key, BUILDERS[base](n));
  return cache.get(key);
}
