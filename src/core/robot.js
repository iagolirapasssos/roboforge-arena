import { Quaternion, Euler, Vector3 } from "three";
// Robot design format, part defaults and ready-made robots.
// Units: meters, kilograms, degrees. Robot frame: +Z forward, +Y up, +X left.

export const PART_TYPES = [
  'block', 'plate', 'cylinder', 'sphere', 'wheel', 'caster',
  'distance', 'color', 'touch', 'servo', 'led', 'model'
];

export const SENSOR_TYPES = ['distance', 'color', 'touch'];

const DEFAULTS = {
  block:    { size: [0.12, 0.04, 0.16], color: '#2f6fed' },
  plate:    { size: [0.12, 0.006, 0.16], color: '#9aa4b2' },
  cylinder: { size: [0.04, 0.06, 0.04], color: '#e8a33d' },
  sphere:   { size: [0.04, 0.04, 0.04], color: '#e04f5f' },
  wheel:    { radius: 0.035, width: 0.025, color: '#222831', port: 'M1', direction: 'auto', rpm: 220, torque: 2.0, grip: 1.6 },
  caster:   { radius: 0.012, color: '#c0c6cf' },
  distance: { size: [0.04, 0.02, 0.016], color: '#1aa37a', port: 'D1', range: 2.0 },
  color:    { size: [0.02, 0.012, 0.02], color: '#6b4ce6', port: 'C1', rot: [90, 0, 0], range: 0.06 },
  touch:    { size: [0.03, 0.02, 0.012], color: '#e04f5f', port: 'T1' },
  servo:    { size: [0.024, 0.024, 0.04], color: '#20242c', port: 'S1', min: -90, max: 90, start: 0, torque: 3.0 },
  led:      { size: [0.012, 0.012, 0.012], color: '#ffd166', port: 'L1' },
  model:    { scale: 1, color: '#cccccc', collider: 'box' }
};

let idCounter = 0;
export function newId(type = 'p') {
  idCounter = (idCounter + 1) % 1e6;
  return `${type}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function makePart(type, extra = {}) {
  const d = DEFAULTS[type];
  if (!d) throw new Error('Unknown part type: ' + type);
  return structuredClone({
    id: newId(type),
    type,
    name: '',
    parent: null,
    pos: [0, 0, 0],
    rot: [0, 0, 0],
    mass: null,
    ...d,
    ...extra
  });
}

export function emptyDesign(name = 'Robot') {
  return { format: 'roboforge-robot', version: 1, name, color: '#2f6fed', parts: [] };
}

// Normalise any loaded design so the simulator can trust it.
export function normalizeDesign(input) {
  const d = typeof input === 'string' ? JSON.parse(input) : structuredClone(input || {});
  const out = emptyDesign(String(d.name || 'Robot').slice(0, 60));
  out.color = typeof d.color === 'string' ? d.color : out.color;
  const parts = Array.isArray(d.parts) ? d.parts.slice(0, 200) : [];
  const ids = new Set();
  for (const p of parts) {
    if (!p || !DEFAULTS[p.type]) continue;
    const base = makePart(p.type);
    const part = { ...base, ...p };
    part.id = String(p.id || base.id).slice(0, 80);
    if (ids.has(part.id)) part.id = newId(p.type);
    ids.add(part.id);
    part.pos = vec3(p.pos, [0, 0, 0]);
    part.rot = vec3(p.rot, base.rot || [0, 0, 0]);
    if (base.size) part.size = vec3(p.size, base.size).map(v => clamp(v, 0.002, 2));
    for (const k of ['radius', 'width', 'rpm', 'torque', 'range', 'min', 'max', 'start', 'scale', 'grip']) {
      if (k in base) part[k] = num(p[k], base[k]);
    }
    if (part.mass != null) part.mass = clamp(num(part.mass, 0.05), 0.001, 20);
    part.port = typeof part.port === 'string' ? part.port.slice(0, 16) : base.port;
    part.name = String(part.name || '').slice(0, 40);
    if (part.type === 'model') {
      part.size = vec3(p.size, [0.05, 0.05, 0.05]).map(v => Math.max(1e-4, Math.abs(v)));
      part.hull = Array.isArray(p.hull) ? p.hull.slice(0, 768).map(Number).filter(Number.isFinite) : [];
      part.data = typeof p.data === 'string' && p.data.length < 2.2e6 ? p.data : '';
      part.format = ['glb', 'stl', 'obj'].includes(p.format) ? p.format : 'glb';
      part.collider = ['box', 'hull', 'none'].includes(p.collider) ? p.collider : 'box';
    }
    out.parts.push(part);
  }
  // parent must exist and must not create cycles
  const byId = new Map(out.parts.map(p => [p.id, p]));
  for (const p of out.parts) {
    if (!byId.has(p.parent) || p.parent === p.id) p.parent = null;
  }
  for (const p of out.parts) {
    const seen = new Set([p.id]);
    let cur = byId.get(p.parent);
    while (cur) {
      if (seen.has(cur.id)) { p.parent = null; break; }
      seen.add(cur.id);
      cur = byId.get(cur.parent);
    }
  }
  return out;
}

function vec3(v, def) {
  if (!Array.isArray(v) || v.length !== 3) return def.slice();
  return v.map((x, i) => num(x, def[i]));
}
function num(v, def) { const n = Number(v); return Number.isFinite(n) ? n : def; }
export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

// Wheel side from its position (robot frame: +X is left).
export function wheelSide(part) {
  if (part.side === 'left' || part.side === 'right') return part.side;
  if (part.pos[0] > 0.002) return 'left';
  if (part.pos[0] < -0.002) return 'right';
  return 'none';
}

export function portsOf(design, type) {
  return design.parts.filter(p => p.type === type).map(p => p.port);
}

// ---------- Ready-made robots ----------

function chassisBase(name, color, opts = {}) {
  const d = emptyDesign(name);
  d.color = color;
  const w = opts.width || 0.13, l = opts.length || 0.16, r = opts.wheel || 0.035;
  const ww = opts.wheelWidth || 0.025, gap = opts.gap ?? 0.003;
  const h = opts.height || 0.035, y = Math.max(r, h / 2 + 0.012);
  d.parts.push(makePart('block', { name: 'Chassis', pos: [0, y, 0], size: [w, h, l], color, mass: opts.mass ?? 0.45 }));
  d.parts.push(makePart('plate', { name: 'Top plate', pos: [0, y + h / 2 + 0.003, -0.005], size: [w - 0.01, 0.006, l - 0.03], color: '#d9dee7', mass: opts.plateMass ?? null }));
  const wx = w / 2 + gap + ww / 2;
  d.parts.push(makePart('wheel', { name: 'Left wheel', port: 'M1', pos: [wx, r, opts.wheelZ ?? 0.03], radius: r, width: ww }));
  d.parts.push(makePart('wheel', { name: 'Right wheel', port: 'M2', pos: [-wx, r, opts.wheelZ ?? 0.03], radius: r, width: ww }));
  const cr = opts.caster ?? 0.012;
  d.parts.push(makePart('caster', { name: 'Caster', pos: [0, cr, -l / 2 + cr + 0.006], radius: cr }));
  return d;
}

export function presetSumo() {
  const d = chassisBase('Sumo Bot', '#e04f5f', { width: 0.14, length: 0.16, mass: 1.6 });
  d.parts.push(makePart('block', { name: 'Blade', pos: [0, 0.016, 0.095], rot: [-25, 0, 0], size: [0.18, 0.004, 0.05], color: '#c0c6cf', mass: 0.2 }));
  d.parts.push(makePart('distance', { name: 'Front eye', port: 'D1', pos: [0, 0.075, 0.07], range: 1.6 }));
  d.parts.push(makePart('color', { name: 'Edge left', port: 'C1', pos: [0.05, 0.02, 0.07] }));
  d.parts.push(makePart('color', { name: 'Edge right', port: 'C2', pos: [-0.05, 0.02, 0.07] }));
  return d;
}

export function presetMiniSumo() {
  const d = chassisBase('Mini Sumo', '#f08a24', { width: 0.062, length: 0.085, wheel: 0.02, wheelWidth: 0.012, gap: 0.002, wheelZ: 0.01, caster: 0.008, height: 0.025, mass: 0.28, plateMass: 0.01 });
  d.parts.push(makePart('block', { name: 'Blade', pos: [0, 0.01, 0.045], rot: [-25, 0, 0], size: [0.086, 0.003, 0.02], color: '#c0c6cf', mass: 0.05 }));
  d.parts.push(makePart('distance', { name: 'Front eye', port: 'D1', pos: [0, 0.042, 0.03], size: [0.03, 0.012, 0.01], range: 1.0 }));
  d.parts.push(makePart('color', { name: 'Edge left', port: 'C1', pos: [0.022, 0.012, 0.035], size: [0.012, 0.008, 0.012] }));
  d.parts.push(makePart('color', { name: 'Edge right', port: 'C2', pos: [-0.022, 0.012, 0.035], size: [0.012, 0.008, 0.012] }));
  return d;
}

export function presetLine() {
  const d = chassisBase('Line Follower', '#2f6fed');
  d.parts.push(makePart('color', { name: 'Left eye', port: 'C1', pos: [0.022, 0.02, 0.085] }));
  d.parts.push(makePart('color', { name: 'Right eye', port: 'C2', pos: [-0.022, 0.02, 0.085] }));
  d.parts.push(makePart('distance', { name: 'Front', port: 'D1', pos: [0, 0.07, 0.075] }));
  d.parts.push(makePart('touch', { name: 'Bumper', port: 'T1', pos: [0, 0.03, 0.088], size: [0.09, 0.02, 0.012] }));
  return d;
}

export function presetGripper() {
  const d = chassisBase('Rescue Gripper', '#1aa37a', { width: 0.14, length: 0.15 });
  d.parts.push(makePart('distance', { name: 'Front', port: 'D1', pos: [0, 0.075, 0.07] }));
  d.parts.push(makePart('distance', { name: 'Right side', port: 'D2', pos: [-0.07, 0.07, 0.02], rot: [0, -90, 0] }));
  d.parts.push(makePart('color', { name: 'Floor', port: 'C1', pos: [0, 0.02, 0.07] }));
  // Lift arm (servo S1, positive = up) carrying two claw servos (positive = open).
  const lift = makePart('servo', { name: 'Lift', port: 'S1', pos: [0, 0.07, 0.07], rot: [0, 180, 0], min: -10, max: 80, start: 0 });
  d.parts.push(lift);
  d.parts.push(makePart('block', { name: 'Arm', parent: lift.id, pos: [0, 0.07, 0.09], size: [0.07, 0.01, 0.03], color: '#20242c', mass: 0.03 }));
  const cl = makePart('servo', { name: 'Claw left', port: 'S2', parent: lift.id, pos: [0.03, 0.06, 0.105], rot: [0, 0, 90], size: [0.016, 0.016, 0.016], min: -30, max: 60, start: 0 });
  const cr = makePart('servo', { name: 'Claw right', port: 'S3', parent: lift.id, pos: [-0.03, 0.06, 0.105], rot: [0, 0, -90], size: [0.016, 0.016, 0.016], min: -30, max: 60, start: 0 });
  d.parts.push(cl, cr);
  d.parts.push(makePart('block', { name: 'Finger left', parent: cl.id, pos: [0.03, 0.035, 0.14], size: [0.006, 0.05, 0.05], color: '#f0b429', mass: 0.01 }));
  d.parts.push(makePart('block', { name: 'Finger right', parent: cr.id, pos: [-0.03, 0.035, 0.14], size: [0.006, 0.05, 0.05], color: '#f0b429', mass: 0.01 }));
  return d;
}

export const PRESETS = {
  sumo: presetSumo,
  minisumo: presetMiniSumo,
  line: presetLine,
  gripper: presetGripper
};

// ---------- size and mass ----------
const STAT_MASS = { wheel: 0.04, caster: 0.01, distance: 0.015, color: 0.008, touch: 0.01, servo: 0.045, led: 0.003 };

function partCorners(p) {
  const r = p.rot.map(v => v * Math.PI / 180);
  const q = new Quaternion().setFromEuler(new Euler(r[0], r[1], r[2], 'XYZ'));
  let half;
  if (p.type === 'wheel') half = [p.width / 2, p.radius, p.radius];
  else if (p.type === 'caster') half = [p.radius, p.radius, p.radius];
  else if (p.type === 'model') half = (p.size || [0.05, 0.05, 0.05]).map(v => v * (p.scale || 1) / 2);
  else half = (p.size || [0.01, 0.01, 0.01]).map(v => v / 2);
  const out = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    out.push(new Vector3(sx * half[0], sy * half[1], sz * half[2]).applyQuaternion(q).add(new Vector3(...p.pos)));
  }
  return out;
}

export function partMass(p) {
  if (p.mass != null) return p.mass;
  if (STAT_MASS[p.type] != null) return STAT_MASS[p.type];
  if (p.type === 'model' && p.collider === 'none') return 0;
  const s = p.type === 'model' ? (p.size || [0.05, 0.05, 0.05]).map(v => v * (p.scale || 1)) : p.size;
  let vol = s[0] * s[1] * s[2];
  if (p.type === 'cylinder') vol = Math.PI * (s[0] / 2) ** 2 * s[1];
  if (p.type === 'sphere') vol = 4 / 3 * Math.PI * (s[0] / 2) ** 3;
  return vol * (p.type === 'model' ? 300 : 550);
}

// Footprint is measured at the start pose: width across X, length along Z, height along Y.
export function robotStats(design) {
  const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
  let mass = 0;
  for (const p of design.parts) {
    mass += partMass(p);
    for (const c of partCorners(p)) { min.min(c); max.max(c); }
  }
  if (!design.parts.length) return { width: 0, length: 0, height: 0, mass: 0 };
  return { width: max.x - min.x, length: max.z - min.z, height: max.y - Math.min(min.y, 0), mass };
}
