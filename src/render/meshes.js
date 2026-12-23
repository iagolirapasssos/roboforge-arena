// Three.js visuals for robot parts and arenas.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { shapeContains } from '../core/arenas.js';

const DEG = Math.PI / 180;
const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...opts }));
  return matCache.get(key);
}

const box = (sx, sy, sz, color, o) => new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(color, o));

function wheelTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1e23'; g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#30343b';
  for (let i = 0; i < 16; i++) g.fillRect(i * 8, 0, 4, 32);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let tireTex = null;

// Mesh for one part, in its own local frame (caller applies pos/rot).
export function buildPartMesh(p) {
  const g = new THREE.Group();
  g.userData.partId = p.id;
  switch (p.type) {
    case 'block': case 'plate': {
      const m = box(...p.size, p.color);
      g.add(m);
      break;
    }
    case 'cylinder': g.add(new THREE.Mesh(new THREE.CylinderGeometry(p.size[0] / 2, p.size[0] / 2, p.size[1], 28), mat(p.color))); break;
    case 'sphere': g.add(new THREE.Mesh(new THREE.SphereGeometry(p.size[0] / 2, 24, 16), mat(p.color))); break;
    case 'wheel': {
      if (typeof document !== 'undefined' && !tireTex) tireTex = wheelTexture();
      // everything that turns with the wheel sits in one group, so tyre, hub and spokes spin together
      const spin = new THREE.Group();
      g.add(spin);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(p.radius, p.radius, p.width, 36),
        tireTex ? new THREE.MeshStandardMaterial({ map: tireTex, roughness: 0.9 }) : mat('#1b1e23'));
      tire.rotation.z = Math.PI / 2;
      spin.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(p.radius * 0.55, p.radius * 0.55, p.width * 1.04, 20), mat(p.color === '#222831' ? '#e8a33d' : p.color, { metalness: 0.4 }));
      hub.rotation.z = Math.PI / 2;
      spin.add(hub);
      for (let k = 0; k < 3; k++) {
        const s = box(p.width * 1.08, p.radius * 0.9, p.radius * 0.12, '#f5f5f5');
        s.rotation.x = k * Math.PI / 3;
        spin.add(s);
      }
      break;
    }
    case 'caster': g.add(new THREE.Mesh(new THREE.SphereGeometry(p.radius, 18, 12), mat(p.color, { metalness: 0.8, roughness: 0.25 }))); break;
    case 'distance': {
      g.add(box(p.size[0], p.size[1], p.size[2] * 0.6, '#1d2530'));
      const board = box(p.size[0], p.size[1], p.size[2] * 0.4, p.color);
      board.position.z = -p.size[2] * 0.3;
      g.add(board);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.CylinderGeometry(p.size[1] * 0.38, p.size[1] * 0.38, p.size[2] * 0.5, 16), mat('#c9ced6', { metalness: 0.7 }));
        eye.rotation.x = Math.PI / 2;
        eye.position.set(sx * p.size[0] * 0.27, 0, p.size[2] * 0.35);
        g.add(eye);
      }
      break;
    }
    case 'color': {
      g.add(box(...p.size, p.color));
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(p.size[0] * 0.25, p.size[0] * 0.25, 0.002, 14), mat('#fff6c2', { emissive: '#fff1a6', emissiveIntensity: 0.9 }));
      lens.rotation.x = Math.PI / 2;
      lens.position.z = p.size[2] / 2 + 0.001;
      g.add(lens);
      break;
    }
    case 'touch': {
      g.add(box(p.size[0], p.size[1], p.size[2] * 0.6, '#2a2f37'));
      const btn = box(p.size[0] * 0.9, p.size[1] * 0.8, p.size[2] * 0.4, p.color);
      btn.position.z = p.size[2] * 0.5;
      g.add(btn);
      break;
    }
    case 'servo': {
      g.add(box(...p.size, p.color));
      const horn = new THREE.Mesh(new THREE.CylinderGeometry(p.size[1] * 0.3, p.size[1] * 0.3, p.size[0] * 1.15, 16), mat('#f0f0f0'));
      horn.rotation.z = Math.PI / 2;
      g.add(horn);
      break;
    }
    case 'led': {
      const m = new THREE.Mesh(new THREE.SphereGeometry(p.size[0] / 2, 14, 10), new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.25 }));
      m.userData.led = true;
      g.add(m);
      break;
    }
    case 'model': {
      const holder = new THREE.Group();
      g.add(holder);
      if (p.data) loadModel(p).then((obj) => { holder.add(obj); }).catch(() => holder.add(box(...(p.size || [0.05, 0.05, 0.05]), '#ff00ff')));
      else holder.add(box(...(p.size || [0.05, 0.05, 0.05]), p.color));
      break;
    }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function b64ToBuffer(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

const modelCache = new Map();
// Parses an imported model and returns an Object3D centred at the origin, scaled by p.scale.
export async function loadModel(p) {
  const key = p.format + ':' + p.data.length + ':' + p.data.slice(0, 64);
  if (!modelCache.has(key)) modelCache.set(key, parseModel(p.format, p.data));
  const base = await modelCache.get(key);
  const obj = base.clone(true);
  obj.scale.setScalar(p.scale || 1);
  if (p.tint) obj.traverse(o => { if (o.isMesh) o.material = mat(p.color); });
  return obj;
}

export async function parseModel(format, data) {
  const buf = b64ToBuffer(data);
  let obj;
  if (format === 'stl') {
    const geo = new STLLoader().parse(buf);
    geo.computeVertexNormals();
    obj = new THREE.Mesh(geo, mat('#b8bec8'));
  } else if (format === 'obj') {
    obj = new OBJLoader().parse(new TextDecoder().decode(buf));
    obj.traverse(o => { if (o.isMesh && !o.material?.map) o.material = mat('#b8bec8'); });
  } else {
    const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej));
    obj = gltf.scene;
  }
  // centre on origin
  const bb = new THREE.Box3().setFromObject(obj);
  const c = bb.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  obj.position.sub(c);
  wrap.add(obj);
  wrap.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return wrap;
}

// Reads an imported file, returns { data, format, size, hull } with size in metres.
export async function importModelFile(file, unitScale = 0.001) {
  const ext = file.name.split('.').pop().toLowerCase();
  const format = ext === 'glb' || ext === 'gltf' ? 'glb' : ext;
  if (!['glb', 'stl', 'obj'].includes(format)) throw new Error('format');
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf.length > 1.5e6) throw new Error('too_big');
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const data = btoa(bin);
  const obj = await parseModel(format, data);
  // models from CAD are usually in millimetres; glTF is in metres
  const scale = format === 'glb' ? 1 : unitScale;
  const bb = new THREE.Box3().setFromObject(obj);
  const size = bb.getSize(new THREE.Vector3());
  // collect up to 256 vertices for a convex collider
  const pts = [];
  obj.updateMatrixWorld(true);
  obj.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 256));
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      pts.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5));
    }
  });
  return { data, format, size: [size.x, size.y, size.z].map(v => +v.toFixed(5)), hull: pts.slice(0, 256 * 3), scale };
}

// ---------- arenas ----------
function floorCanvas(arena) {
  const [W, D] = arena.size;
  const ppm = Math.min(700, 4096 / Math.max(W, D));
  const c = document.createElement('canvas');
  c.width = Math.round(W * ppm); c.height = Math.round(D * ppm);
  const g = c.getContext('2d');
  const X = (x) => (x + W / 2) * ppm, Z = (z) => (z + D / 2) * ppm;
  if (arena.base) { g.fillStyle = arena.base; g.fillRect(0, 0, c.width, c.height); }
  for (const s of arena.floor || []) {
    g.fillStyle = s.color || 'rgba(0,0,0,1)';
    g.strokeStyle = s.color || 'rgba(0,0,0,1)';
    if (s.color === null) g.globalCompositeOperation = 'destination-out';
    switch (s.type) {
      case 'rect': g.fillRect(X(s.x - s.w / 2), Z(s.z - s.d / 2), s.w * ppm, s.d * ppm); break;
      case 'circle': g.beginPath(); g.arc(X(s.x), Z(s.z), s.r * ppm, 0, Math.PI * 2); g.fill(); break;
      case 'ring': g.lineWidth = (s.r2 - s.r1) * ppm; g.beginPath(); g.arc(X(s.x), Z(s.z), (s.r1 + s.r2) / 2 * ppm, 0, Math.PI * 2); g.stroke(); break;
      case 'poly': g.beginPath(); s.points.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); g.fill(); break;
      case 'path':
        g.lineWidth = s.width * ppm; g.lineJoin = 'round'; g.lineCap = s.closed ? 'round' : 'butt';
        g.beginPath(); s.points.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
        if (s.closed) g.closePath();
        g.stroke(); break;
    }
    g.globalCompositeOperation = 'source-over';
  }
  // holes cut through
  for (const h of arena.holes || []) { g.clearRect(X(h.x - h.w / 2), Z(h.z - h.d / 2), h.w * ppm, h.d * ppm); }
  return c;
}

export function buildArena(arena) {
  const root = new THREE.Group();
  const [W, D] = arena.size;
  if (arena.ground) {
    const gm = new THREE.Mesh(new THREE.BoxGeometry(W * 4, 0.1, D * 4), mat(arena.ground.color, { roughness: 0.95 }));
    gm.position.y = arena.ground.y - 0.05;
    gm.receiveShadow = true;
    root.add(gm);
  }
  const tex = new THREE.CanvasTexture(floorCanvas(arena));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const floorMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, transparent: !arena.base || !!arena.holes, alphaTest: 0.5 });
  if (arena.platforms) {
    for (const p of arena.platforms) {
      const side = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, p.height, 96), mat('#20242b'));
      side.position.set(p.x, p.top - p.height / 2 - 0.0005, p.z);
      side.receiveShadow = true;
      root.add(side);
    }
  } else if (!arena.holes) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.1, D + 0.4), mat('#3a3f48', { roughness: 0.9 }));
    base.position.y = -0.0505;
    base.receiveShadow = true;
    root.add(base);
  } else {
    const under = new THREE.Mesh(new THREE.BoxGeometry(W, 0.098, D), mat('#2b2f36'));
    under.position.y = -0.0505;
    // holes: build the floor body from strips like the physics does
    const xs = new Set([-W / 2, W / 2]), zs = new Set([-D / 2, D / 2]);
    for (const h of arena.holes) { xs.add(h.x - h.w / 2); xs.add(h.x + h.w / 2); zs.add(h.z - h.d / 2); zs.add(h.z + h.d / 2); }
    const XS = [...xs].sort((a, b) => a - b), ZS = [...zs].sort((a, b) => a - b);
    for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < ZS.length - 1; j++) {
      const cx = (XS[i] + XS[i + 1]) / 2, cz = (ZS[j] + ZS[j + 1]) / 2;
      if (arena.holes.some(h => Math.abs(cx - h.x) < h.w / 2 && Math.abs(cz - h.z) < h.d / 2)) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(XS[i + 1] - XS[i], 0.098, ZS[j + 1] - ZS[j]), mat('#2b2f36'));
      m.position.set(cx, -0.0505, cz);
      m.receiveShadow = true;
      root.add(m);
    }
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.0004;
  floor.receiveShadow = true;
  root.add(floor);
  for (const w of arena.walls || []) {
    const m = box(...w.size, w.color, w.victim ? { emissive: w.color, emissiveIntensity: 0.15 } : {});
    m.position.set(...w.pos);
    if (w.rot) m.rotation.set(w.rot[0] * DEG, w.rot[1] * DEG, w.rot[2] * DEG);
    m.castShadow = true; m.receiveShadow = true;
    root.add(m);
  }
  return root;
}

export function buildObjectMesh(o) {
  let m;
  if (o.type === 'ball') m = new THREE.Mesh(new THREE.SphereGeometry(o.r, 24, 16), mat(o.color, o.color === '#c9ced6' ? { metalness: 0.9, roughness: 0.2 } : {}));
  else if (o.type === 'can') m = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, o.h, 24), mat(o.color, { metalness: 0.5, roughness: 0.3 }));
  else m = box(...o.size, o.color);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// Visual group per rigid body of a robot, matching Simulation's body keys.
export function buildRobotBodies(design) {
  const byId = new Map(design.parts.map(p => [p.id, p]));
  const ownerKey = (p) => {
    let cur = byId.get(p.parent);
    while (cur) { if (cur.type === 'servo') return 'servo:' + cur.id; cur = byId.get(cur.parent); }
    return 'chassis';
  };
  const origins = new Map([['chassis', new THREE.Vector3()]]);
  for (const p of design.parts) {
    if (p.type === 'servo') origins.set('servo:' + p.id, new THREE.Vector3(...p.pos));
    if (p.type === 'wheel') origins.set('wheel:' + p.id, new THREE.Vector3(...p.pos));
  }
  const groups = new Map();
  for (const k of origins.keys()) groups.set(k, new THREE.Group());
  for (const p of design.parts) {
    const key = p.type === 'wheel' ? 'wheel:' + p.id : ownerKey(p);
    const grp = groups.get(key) || groups.get('chassis');
    const m = buildPartMesh(p);
    m.position.set(...p.pos).sub(origins.get(key) || origins.get('chassis'));
    m.rotation.set(p.rot[0] * DEG, p.rot[1] * DEG, p.rot[2] * DEG, 'XYZ');
    grp.add(m);
  }
  return groups;
}

export { shapeContains };
