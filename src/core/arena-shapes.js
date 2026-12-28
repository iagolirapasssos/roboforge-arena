// Shapes, colours, paths and walls that every arena uses.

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
  let j = pts.length - 1;
  for (let i = 0; i < pts.length; i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    j = i;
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
export function sampleCatmull(ctrl, perSeg = 14) {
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

export function borderWalls(w, d, h, color) {
  const t = 0.02;
  return [
    { pos: [0, h / 2, d / 2 + t / 2], size: [w + 2 * t, h, t], color },
    { pos: [0, h / 2, -d / 2 - t / 2], size: [w + 2 * t, h, t], color },
    { pos: [w / 2 + t / 2, h / 2, 0], size: [t, h, d], color },
    { pos: [-w / 2 - t / 2, h / 2, 0], size: [t, h, d], color }
  ];
}
