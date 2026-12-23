// Draws a running match (local or received from a live broadcast).
import * as THREE from 'three';
import { buildArena, buildObjectMesh, buildRobotBodies } from './meshes.js';
import { getArena } from '../core/arenas.js';
import { normalizeDesign } from '../core/robot.js';

export function label(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(15,18,25,0.78)';
  g.beginPath(); g.roundRect(4, 8, 248, 48, 22); g.fill();
  g.fillStyle = color; g.beginPath(); g.arc(34, 32, 10, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = '600 26px system-ui, sans-serif'; g.textBaseline = 'middle';
  g.fillText(String(text).slice(0, 14), 54, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.2, 0.05, 1);
  s.renderOrder = 10;
  return s;
}

export class SimScene {
  constructor(viewport) {
    this.vp = viewport;
    this.root = new THREE.Group();
    viewport.scene.add(this.root);
    this.nodes = [];
    this.labels = [];
    this.rays = new THREE.Group();
    this.root.add(this.rays);
    this.follow = -1;
    this.prev = null; this.next = null; this.alpha = 1;
  }

  load({ arena, robots, keys }) {
    this.clear();
    const a = typeof arena === 'string' ? getArena(arena) : arena;
    this.arena = a;
    this.root.add(buildArena(a));
    this.vp.setShadowArea(Math.max(...a.size));
    const objMeshes = (a.objects || []).map(o => buildObjectMesh(o));
    const robotGroups = robots.map(r => buildRobotBodies(normalizeDesign(r.design)));
    this.leds = robots.map(() => []);
    robotGroups.forEach((groups, i) => groups.forEach(g => g.traverse(o => { if (o.userData.led) this.leds[i].push(o); })));
    this.nodes = keys.map((k) => {
      let obj = null;
      if (k.startsWith('obj:')) obj = objMeshes[+k.slice(4)];
      else {
        const m = /^r(\d+):(.+)$/.exec(k);
        if (m) obj = robotGroups[+m[1]]?.get(m[2]);
      }
      obj = obj || new THREE.Group();
      this.root.add(obj);
      return obj;
    });
    this.labels = robots.map((r, i) => {
      const s = label(r.name || `Robot ${i + 1}`, r.color || (i ? '#e04f5f' : '#2f6fed'));
      this.root.add(s);
      return s;
    });
    this.chassisIndex = robots.map((_, i) => keys.indexOf(`r${i}:chassis`));
    const [W, D] = a.size;
    this.vp.camera.position.set(W * 0.45, Math.max(W, D) * 0.55, D * 0.75);
    this.vp.controls.target.set(0, 0, 0);
  }

  // transforms: Float32Array of 7 numbers per node
  apply(tf) {
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i], o = i * 7;
      if (o + 6 >= tf.length) break;
      n.position.set(tf[o], tf[o + 1], tf[o + 2]);
      n.quaternion.set(tf[o + 3], tf[o + 4], tf[o + 5], tf[o + 6]);
    }
    this.labels.forEach((s, i) => {
      const ci = this.chassisIndex[i];
      if (ci < 0) return;
      s.position.set(tf[ci * 7], tf[ci * 7 + 1] + 0.16, tf[ci * 7 + 2]);
    });
    if (this.follow >= 0) {
      const ci = this.chassisIndex[this.follow];
      if (ci >= 0) {
        const t = new THREE.Vector3(tf[ci * 7], tf[ci * 7 + 1], tf[ci * 7 + 2]);
        const delta = t.clone().sub(this.vp.controls.target);
        this.vp.controls.target.add(delta);
        this.vp.camera.position.add(delta);
      }
    }
  }

  // Smooth playback for live viewers: push frames, call update(dt) each render.
  pushFrame(tf) {
    this.prev = this.next || tf;
    this.next = tf;
    this.alpha = 0;
  }
  update(dt, frameInterval = 1 / 20) {
    if (!this.next) return;
    this.alpha = Math.min(1, this.alpha + dt / frameInterval);
    const a = this.prev, b = this.next, out = new Float32Array(b.length);
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    for (let i = 0; i < b.length; i += 7) {
      for (let k = 0; k < 3; k++) out[i + k] = a[i + k] + (b[i + k] - a[i + k]) * this.alpha;
      qa.set(a[i + 3], a[i + 4], a[i + 5], a[i + 6]); qb.set(b[i + 3], b[i + 4], b[i + 5], b[i + 6]);
      qa.slerp(qb, this.alpha);
      out[i + 3] = qa.x; out[i + 4] = qa.y; out[i + 5] = qa.z; out[i + 6] = qa.w;
    }
    this.apply(out);
  }

  setLed(i, color) {
    for (const m of this.leds?.[i] || []) {
      const c = new THREE.Color(color || '#333333');
      m.material.color.copy(c);
      m.material.emissive.copy(c);
      m.material.emissiveIntensity = color ? 1.4 : 0.1;
    }
  }

  showRays(list) {
    while (this.rays.children.length) { const c = this.rays.children.pop(); c.geometry.dispose(); }
    for (const r of list || []) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...r.from), new THREE.Vector3(...r.to)]);
      const color = r.type === 'color' ? '#ffe14d' : r.hit ? '#2bd96b' : '#ff5a5a';
      this.rays.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 })));
    }
  }

  clear() {
    this.root.clear();
    this.rays = new THREE.Group();
    this.root.add(this.rays);
    this.nodes = [];
    this.labels = [];
    this.prev = this.next = null;
  }
}
