// Physics simulation of an arena with robots, built on Rapier.
// Runs the same way in the browser and in Node (tests and match hosts).
import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3, Euler } from 'three';
import { getArena } from './arenas.js';
import { floorColorAt, hexToRgb } from './arena-shapes.js';
import { normalizeDesign, wheelSide } from './robot.js';
import { createRules } from './rules.js';

let initPromise = null;
export function initPhysics() {
  if (!initPromise) initPromise = RAPIER.init();
  return initPromise;
}

export const DT = 1 / 120;
const DEG = Math.PI / 180;
const G_FLOOR = 1, G_WALL = 2, G_OBJ = 4;
const robotBit = i => 1 << (3 + i);
const groups = (member, filter) => (((member & 0xffff) << 16) | (filter & 0xffff)) >>> 0;
export const NO_HIT = 999;
const WHEEL_GAIN = 0.05;
const SERVO_K = 4, SERVO_D = 0.25;

const v3 = (a) => new Vector3(a[0], a[1], a[2]);
const qFromDeg = (r) => new Quaternion().setFromEuler(new Euler(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'XYZ'));
const qZ90 = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
const toR = (q) => ({ x: q.x, y: q.y, z: q.z, w: q.w });
const toV = (v) => ({ x: v.x, y: v.y, z: v.z });

const DEFAULT_MASS = { wheel: 0.04, caster: 0.01, distance: 0.015, color: 0.008, touch: 0.01, servo: 0.045, led: 0.003 };

// ---------- colour names ----------
export const COLOR_NAMES = {
  en: { none: 'none', black: 'black', white: 'white', gray: 'gray', red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', blue: 'blue', purple: 'purple' },
  pt: { none: 'nenhuma', black: 'preto', white: 'branco', gray: 'cinza', red: 'vermelho', orange: 'laranja', yellow: 'amarelo', green: 'verde', blue: 'azul', purple: 'roxo' },
  es: { none: 'ninguno', black: 'negro', white: 'blanco', gray: 'gris', red: 'rojo', orange: 'naranja', yellow: 'amarillo', green: 'verde', blue: 'azul', purple: 'morado' }
};

export function classifyColor([r, g, b]) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255;
  const v = max, s = max === 0 ? 0 : (max - min) / max;
  if (v < 0.22) return 'black';
  if (s < 0.22) return v > 0.72 ? 'white' : 'gray';
  let h;
  const R = r / 255, G = g / 255, B = b / 255, d = max - min;
  if (max === R) h = ((G - B) / d) % 6; else if (max === G) h = (B - R) / d + 2; else h = (R - G) / d + 4;
  h *= 60; if (h < 0) h += 360;
  if (h < 18 || h >= 335) return 'red';
  if (h < 42) return 'orange';
  if (h < 72) return 'yellow';
  if (h < 165) return 'green';
  if (h < 265) return 'blue';
  return 'purple';
}

// Lowest point of a part in robot frame (approximate, used to place robots on the floor).
function partBottom(p) {
  const q = qFromDeg(p.rot);
  if (p.type === 'wheel') return p.pos[1] - p.radius;
  if (p.type === 'caster') return p.pos[1] - p.radius;
  if (p.type === 'sphere') return p.pos[1] - p.size[0] / 2;
  const s = p.size ? p.size.map(x => x / 2) : [0.01, 0.01, 0.01];
  let min = Infinity;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const c = new Vector3(sx * s[0], sy * s[1], sz * s[2]).applyQuaternion(q);
    min = Math.min(min, c.y);
  }
  return p.pos[1] + min;
}

export class Simulation {
  constructor(arenaId, robots = [], opts = {}) {
    this.arena = typeof arenaId === 'object' ? arenaId : getArena(arenaId);
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = DT;
    this.world.integrationParameters.numSolverIterations = 8;
    this.t = 0;
    this.steps = 0;
    this.info = new Map();       // collider handle -> { kind, color }
    this.dynamics = [];          // { key, body, kind, robot }
    this.objects = [];           // arena movable objects
    this.robots = [];
    this.noise = opts.noise ?? 0;
    this.lang = opts.lang || 'pt';
    this.comp = opts.comp || null;
    this._buildArena();
    robots.slice(0, Math.max(1, this.arena.maxRobots)).forEach((r, i) => this._buildRobot(r, i));
    // let everything settle on the floor before the clock starts
    for (let i = 0; i < 24; i++) this.world.step();
    this.rules = createRules(this);
  }

  // ---------- arena ----------
  _fixedCollider(desc, kind, color, group) {
    desc.setCollisionGroups(groups(group, 0xffff)).setFriction(0.8);
    const c = this.world.createCollider(desc);
    this.info.set(c.handle, { kind, color });
    return c;
  }

  _buildArena() {
    const a = this.arena, [W, D] = a.size;
    if (a.ground) {
      this._fixedCollider(RAPIER.ColliderDesc.cuboid(W * 2, 0.05, D * 2).setTranslation(0, a.ground.y - 0.05, 0), 'solid', a.ground.color, G_FLOOR);
    }
    if (a.platforms) {
      for (const p of a.platforms) {
        this._fixedCollider(RAPIER.ColliderDesc.cylinder(p.height / 2, p.r).setTranslation(p.x, p.top - p.height / 2, p.z), 'floor', null, G_FLOOR);
      }
    } else if (a.holes && a.holes.length) {
      // floor split into strips around rectangular holes (holes are axis aligned)
      const xs = new Set([-W / 2, W / 2]), zs = new Set([-D / 2, D / 2]);
      for (const h of a.holes) { xs.add(h.x - h.w / 2); xs.add(h.x + h.w / 2); zs.add(h.z - h.d / 2); zs.add(h.z + h.d / 2); }
      const X = [...xs].sort((p, q) => p - q), Z = [...zs].sort((p, q) => p - q);
      for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
        const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2;
        if (a.holes.some(h => Math.abs(cx - h.x) < h.w / 2 && Math.abs(cz - h.z) < h.d / 2)) continue;
        this._fixedCollider(RAPIER.ColliderDesc.cuboid((X[i + 1] - X[i]) / 2, 0.05, (Z[j + 1] - Z[j]) / 2).setTranslation(cx, -0.05, cz), 'floor', null, G_FLOOR);
      }
    } else {
      this._fixedCollider(RAPIER.ColliderDesc.cuboid(W / 2 + 0.2, 0.05, D / 2 + 0.2).setTranslation(0, -0.05, 0), 'floor', null, G_FLOOR);
    }
    for (const w of a.walls || []) {
      const d = RAPIER.ColliderDesc.cuboid(w.size[0] / 2, w.size[1] / 2, w.size[2] / 2).setTranslation(...w.pos);
      if (w.rot) d.setRotation(toR(qFromDeg(w.rot)));
      this._fixedCollider(d, 'solid', w.color, G_WALL);
    }
    (a.objects || []).forEach((o, i) => {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...o.pos).setLinearDamping(0.3).setAngularDamping(0.6));
      let d;
      if (o.type === 'ball') d = RAPIER.ColliderDesc.ball(o.r);
      else if (o.type === 'can') d = RAPIER.ColliderDesc.cylinder(o.h / 2, o.r);
      else d = RAPIER.ColliderDesc.cuboid(o.size[0] / 2, o.size[1] / 2, o.size[2] / 2);
      d.setMass(o.mass || 0.05).setFriction(0.6).setRestitution(0.1).setCollisionGroups(groups(G_OBJ, 0xffff));
      const c = this.world.createCollider(d, body);
      this.info.set(c.handle, { kind: o.floorColor ? 'floor' : 'solid', color: o.floorColor || o.color });
      if (o.rot) body.setRotation(toR(qFromDeg(o.rot)), true);
      // seesaw plank: turns around a fixed hinge (axis in world coordinates)
      if (o.hinge) {
        const anchor = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...o.hinge.at));
        const local = new Vector3(o.hinge.at[0] - o.pos[0], o.hinge.at[1] - o.pos[1], o.hinge.at[2] - o.pos[2]);
        const j = RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, toV(local), toV(v3(o.hinge.axis)));
        j.limitsEnabled = true; j.limits = [-(o.hinge.limit || 20) * DEG, (o.hinge.limit || 20) * DEG];
        this.world.createImpulseJoint(j, anchor, body, true);
      }
      const rec = { key: 'obj:' + i, body, kind: 'object', robot: -1, def: o };
      this.objects.push(rec);
      this.dynamics.push(rec);
    });
  }

  // ---------- robots ----------
  _buildRobot(entry, index) {
    const design = normalizeDesign(entry.design || entry);
    const spawn = this.arena.spawns[index] || this.arena.spawns[0];
    const spawnQ = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (spawn.heading || 0) * DEG);
    const floorTop = 0;
    let minY = Infinity;
    for (const p of design.parts) if (p.type !== 'model' || p.collider !== 'none') minY = Math.min(minY, partBottom(p));
    if (!Number.isFinite(minY)) minY = 0;
    const lift = floorTop - minY + 0.004;
    const spawnPos = new Vector3(spawn.pos[0], lift, spawn.pos[1]);
    const bit = robotBit(index);
    const robot = {
      index, name: String(entry.name || design.name), design, bit,
      bodies: new Map(), wheels: [], servos: [], sensors: [], leds: [],
      parts: new Map(design.parts.map(p => [p.id, p])),
      encoders: {}, led: null, out: false, spawn: { pos: spawnPos.clone(), q: spawnQ.clone() }
    };
    const byId = robot.parts;
    const ownerKey = (p) => {
      let cur = byId.get(p.parent);
      while (cur) {
        if (cur.type === 'servo') return 'servo:' + cur.id;
        cur = byId.get(cur.parent);
      }
      return 'chassis';
    };
    const makeBody = (key, origin) => {
      const wp = origin.clone().applyQuaternion(spawnQ).add(spawnPos);
      const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(wp.x, wp.y, wp.z).setRotation(toR(spawnQ))
        .setCanSleep(false).setLinearDamping(0.05).setAngularDamping(0.2);
      if (key === 'chassis') desc.setCcdEnabled(true);
      const body = this.world.createRigidBody(desc);
      const rec = { key: `r${index}:${key}`, body, origin, kind: 'robot', robot: index, bodyKey: key };
      robot.bodies.set(key, rec);
      this.dynamics.push(rec);
      return rec;
    };
    makeBody('chassis', new Vector3());
    // servo arm bodies must exist before their children; create in dependency order
    const servos = design.parts.filter(p => p.type === 'servo');
    const pending = new Set(servos.map(s => s.id));
    let guard = 0;
    while (pending.size && guard < 300) {
      guard++;
      for (const s of servos) {
        if (!pending.has(s.id)) continue;
        const ok = ownerKey(s);
        if (ok !== 'chassis' && !robot.bodies.has(ok)) continue;
        makeBody('servo:' + s.id, v3(s.pos));
        pending.delete(s.id);
      }
    }
    for (const w of design.parts.filter(p => p.type === 'wheel')) makeBody('wheel:' + w.id, v3(w.pos));

    const robotGroups = groups(bit, 0xffff & ~bit);
    for (const p of design.parts) {
      const key = p.type === 'wheel' ? 'wheel:' + p.id : ownerKey(p);
      const rec = robot.bodies.get(key) || robot.bodies.get('chassis');
      const local = v3(p.pos).sub(rec.origin);
      let q = qFromDeg(p.rot);
      let desc = null;
      switch (p.type) {
        case 'block': case 'plate': case 'distance': case 'color': case 'touch': case 'servo': case 'led':
          desc = RAPIER.ColliderDesc.cuboid(p.size[0] / 2, p.size[1] / 2, p.size[2] / 2); break;
        case 'cylinder': desc = RAPIER.ColliderDesc.cylinder(p.size[1] / 2, p.size[0] / 2); break;
        case 'sphere': desc = RAPIER.ColliderDesc.ball(p.size[0] / 2); break;
        case 'caster': desc = RAPIER.ColliderDesc.ball(p.radius); break;
        case 'wheel': desc = RAPIER.ColliderDesc.cylinder(p.width / 2, p.radius); q = q.clone().multiply(qZ90); break;
        case 'model': {
          if (p.collider === 'hull' && Array.isArray(p.hull) && p.hull.length >= 12) {
            const s = p.scale || 1;
            desc = RAPIER.ColliderDesc.convexHull(new Float32Array(p.hull.map(v => v * s)));
          }
          if (!desc && p.collider !== 'none') {
            const sz = (p.size || [0.05, 0.05, 0.05]).map(v => v * (p.scale || 1) / 2);
            desc = RAPIER.ColliderDesc.cuboid(Math.max(sz[0], 0.002), Math.max(sz[1], 0.002), Math.max(sz[2], 0.002));
          }
          break;
        }
      }
      if (desc) {
        desc.setTranslation(local.x, local.y, local.z).setRotation(toR(q)).setCollisionGroups(robotGroups);
        const mass = p.mass ?? DEFAULT_MASS[p.type];
        if (mass != null) desc.setMass(mass); else desc.setDensity(p.type === 'model' ? 300 : 550);
        desc.setFriction(p.type === 'wheel' ? (p.grip ?? 1.6) : p.type === 'caster' ? 0.02 : 0.45);
        if (p.type === 'caster') desc.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
        if (p.type === 'wheel') desc.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Max);
        const c = this.world.createCollider(desc, rec.body);
        this.info.set(c.handle, { kind: 'robot', color: p.color, robot: index });
      }
      if (p.type === 'wheel') this._wheel(robot, p, rec);
      if (p.type === 'servo') this._servo(robot, p, ownerKey(p));
      if (p.type === 'distance' || p.type === 'color' || p.type === 'touch') robot.sensors.push({ part: p, rec });
      if (p.type === 'led') robot.leds.push(p.port);
    }
    this.robots.push(robot);
  }

  _wheel(robot, p, rec) {
    const owner = robot.bodies.get(this._ownerKeyOf(robot, p)) || robot.bodies.get('chassis');
    const axis = new Vector3(1, 0, 0).applyQuaternion(qFromDeg(p.rot)).normalize();
    const anchor1 = v3(p.pos).sub(owner.origin);
    const data = RAPIER.JointData.revolute(toV(anchor1), { x: 0, y: 0, z: 0 }, toV(axis));
    const joint = this.world.createImpulseJoint(data, owner.body, rec.body, true);
    joint.setContactsEnabled(false);
    joint.configureMotorModel(RAPIER.MotorModel.ForceBased);
    joint.setMotorMaxForce(p.torque ?? 2);
    joint.configureMotorVelocity(0, WHEEL_GAIN);
    const dir = p.direction === 'inverted' ? -1 : p.direction === 'normal' ? 1 : (axis.x >= 0 ? 1 : -1);
    robot.wheels.push({ part: p, port: p.port, side: wheelSide(p), joint, rec, owner, axis, dir, cmd: 0, enc: 0 });
    robot.encoders[p.port] = 0;
  }

  _ownerKeyOf(robot, p) {
    let cur = robot.parts.get(p.parent);
    while (cur) {
      if (cur.type === 'servo') return 'servo:' + cur.id;
      cur = robot.parts.get(cur.parent);
    }
    return 'chassis';
  }

  _servo(robot, p, ownerKey) {
    const owner = robot.bodies.get(ownerKey) || robot.bodies.get('chassis');
    const arm = robot.bodies.get('servo:' + p.id);
    const axis = new Vector3(1, 0, 0).applyQuaternion(qFromDeg(p.rot)).normalize();
    const anchor1 = v3(p.pos).sub(owner.origin);
    const data = RAPIER.JointData.revolute(toV(anchor1), { x: 0, y: 0, z: 0 }, toV(axis));
    const joint = this.world.createImpulseJoint(data, owner.body, arm.body, true);
    joint.setContactsEnabled(false);
    joint.setLimits(p.min * DEG, p.max * DEG);
    joint.configureMotorModel(RAPIER.MotorModel.ForceBased);
    joint.setMotorMaxForce(p.torque ?? 3);
    joint.configureMotorPosition(p.start * DEG, SERVO_K, SERVO_D);
    robot.servos.push({ part: p, port: p.port, joint, target: p.start, owner, arm, axis });
  }

  // ---------- commands ----------
  applyCommands(index, cmd = {}) {
    const robot = this.robots[index];
    if (!robot || robot.out) return;
    if (cmd.m) {
      for (const w of robot.wheels) if (w.port in cmd.m) w.cmd = clampN(cmd.m[w.port], -100, 100);
    }
    if (cmd.s) {
      for (const s of robot.servos) {
        if (!(s.port in cmd.s)) continue;
        s.target = clampN(cmd.s[s.port], s.part.min, s.part.max);
        s.joint.configureMotorPosition(s.target * DEG, SERVO_K, SERVO_D);
      }
    }
    if (cmd.led !== undefined) robot.led = cmd.led;
  }

  stopRobot(index) {
    const robot = this.robots[index];
    if (!robot) return;
    for (const w of robot.wheels) w.cmd = 0;
  }

  // ---------- stepping ----------
  step() {
    for (const r of this.robots) {
      for (const w of r.wheels) {
        const omega = w.dir * (w.cmd / 100) * ((w.part.rpm || 220) * 2 * Math.PI / 60);
        w.joint.configureMotorVelocity(omega, WHEEL_GAIN);
      }
    }
    this.world.step();
    this.t += DT;
    this.steps++;
    for (const r of this.robots) {
      for (const w of r.wheels) {
        const rel = this._relSpin(w);
        w.enc += w.dir * rel * DT / DEG;
        r.encoders[w.port] = w.enc;
      }
    }
    this.rules.update();
  }

  _relSpin(w) {
    const a = w.rec.body.angvel(), b = w.owner.body.angvel();
    const ax = w.axis.clone().applyQuaternion(quat(w.owner.body.rotation()));
    return (a.x - b.x) * ax.x + (a.y - b.y) * ax.y + (a.z - b.z) * ax.z;
  }

  // ---------- sensors ----------
  partPose(rec, p) {
    const bq = quat(rec.body.rotation()), bt = rec.body.translation();
    const pos = v3(p.pos).sub(rec.origin).applyQuaternion(bq).add(new Vector3(bt.x, bt.y, bt.z));
    const q = bq.clone().multiply(qFromDeg(p.rot));
    return { pos, q };
  }

  _ray(robot, origin, dir, maxToi) {
    const ray = new RAPIER.Ray(toV(origin), toV(dir));
    return this.world.castRay(ray, maxToi, true, null, groups(0xffff, 0xffff & ~robot.bit));
  }

  readSensors(index) {
    const robot = this.robots[index];
    const out = {};
    if (!robot) return out;
    for (const s of robot.sensors) {
      const p = s.part;
      const { pos, q } = this.partPose(s.rec, p);
      const dir = new Vector3(0, 0, 1).applyQuaternion(q);
      if (p.type === 'distance') {
        const start = pos.clone().addScaledVector(dir, p.size[2] / 2);
        const hit = this._ray(robot, start, dir, p.range || 2);
        let d = hit ? hit.timeOfImpact * 100 : NO_HIT;
        if (hit && this.noise) d += (Math.random() - 0.5) * this.noise;
        out[p.port] = Math.round(d * 10) / 10;
      } else if (p.type === 'color') {
        const start = pos.clone().addScaledVector(dir, p.size[2] / 2);
        const hit = this._ray(robot, start, dir, p.range || 0.06);
        let rgb = [0, 0, 0];
        if (hit) {
          const info = this.info.get(hit.collider.handle) || {};
          let hex = info.color;
          if (info.kind === 'floor') {
            const hp = start.clone().addScaledVector(dir, hit.timeOfImpact);
            hex = floorColorAt(this.arena, hp.x, hp.z);
          }
          if (hex) {
            rgb = hexToRgb(hex);
            const fade = 1 - Math.min(0.45, hit.timeOfImpact / (p.range || 0.06) * 0.45);
            rgb = rgb.map(c => Math.round(c * fade));
          }
        }
        const name = hit ? classifyColor(rgb) : 'none';
        const light = Math.round((0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 2.55);
        out[p.port] = { name, rgb, light };
      } else if (p.type === 'touch') {
        const half = { x: p.size[0] / 2 + 0.003, y: p.size[1] / 2 + 0.003, z: p.size[2] / 2 + 0.003 };
        const shape = new RAPIER.Cuboid(half.x, half.y, half.z);
        let touched = false;
        this.world.intersectionsWithShape(toV(pos), toR(q), shape, () => { touched = true; return false; },
          null, groups(0xffff, 0xffff & ~robot.bit & ~G_FLOOR));
        out[p.port] = touched;
      }
    }
    return out;
  }

  // Sensor beams for drawing: [{ type, from, to, hit }]
  debugRays(index) {
    const robot = this.robots[index];
    if (!robot) return [];
    const out = [];
    for (const s of robot.sensors) {
      const p = s.part;
      if (p.type === 'touch') continue;
      const { pos, q } = this.partPose(s.rec, p);
      const dir = new Vector3(0, 0, 1).applyQuaternion(q);
      const start = pos.clone().addScaledVector(dir, p.size[2] / 2);
      const max = p.range || (p.type === 'color' ? 0.06 : 2);
      const hit = this._ray(robot, start, dir, max);
      const end = start.clone().addScaledVector(dir, hit ? hit.timeOfImpact : max);
      out.push({ type: p.type, from: start.toArray(), to: end.toArray(), hit: !!hit });
    }
    return out;
  }

  snapshot(index) {
    const robot = this.robots[index];
    if (!robot) return null;
    const ch = robot.bodies.get('chassis').body;
    const q = quat(ch.rotation());
    const f = new Vector3(0, 0, 1).applyQuaternion(q);
    let heading = -Math.atan2(f.x, f.z) / DEG;   // compass style: grows when turning right
    heading = ((heading % 360) + 360) % 360;
    const tilt = Math.asin(Math.max(-1, Math.min(1, f.y))) / DEG;
    let odoL = [], odoR = [];
    for (const w of robot.wheels) {
      const cm = w.enc * DEG * (w.part.radius || 0.035) * 100;
      if (w.side === 'right') odoR.push(cm); else odoL.push(cm);
    }
    const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    const odo = (avg(odoL) + avg(odoR.length ? odoR : odoL)) / 2;
    const enc = {};
    for (const k in robot.encoders) enc[k] = Math.round(robot.encoders[k] * 10) / 10;
    return {
      t: Math.round(this.t * 1000) / 1000,
      sensors: this.readSensors(index),
      enc, odo: Math.round(odo * 10) / 10,
      gyro: Math.round(heading * 10) / 10,
      tilt: Math.round(tilt * 10) / 10,
      servo: Object.fromEntries(robot.servos.map(s => [s.port, s.target])),
      out: robot.out
    };
  }

  // Static description of a robot for the code runner.
  robotInfo(index) {
    const r = this.robots[index];
    const by = t => r.design.parts.filter(p => p.type === t).map(p => p.port);
    return {
      name: r.name,
      wheels: r.wheels.map(w => ({ port: w.port, side: w.side })),
      distance: by('distance'), color: by('color'), touch: by('touch'),
      servo: by('servo'), led: by('led'),
      servoRange: Object.fromEntries(r.servos.map(s => [s.port, [s.part.min, s.part.max]]))
    };
  }

  // Positions of all moving bodies, in a stable order (see dynamics).
  transforms() {
    const out = new Float32Array(this.dynamics.length * 7);
    this.dynamics.forEach((d, i) => {
      const t = d.body.translation(), q = d.body.rotation();
      out.set([t.x, t.y, t.z, q.x, q.y, q.z, q.w], i * 7);
    });
    return out;
  }

  // Puts a robot back on the field (lack of progress): position on the floor, heading in degrees.
  placeRobot(index, x, z, heading = 0) {
    const robot = this.robots[index];
    if (!robot) return;
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading * DEG);
    const base = new Vector3(x, robot.spawn.pos.y, z);
    for (const rec of robot.bodies.values()) {
      const p = rec.origin.clone().applyQuaternion(q).add(base);
      rec.body.setTranslation(toV(p), true);
      rec.body.setRotation(toR(q), true);
      rec.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      rec.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    robot.out = false;
  }

  chassisSpeed(index) {
    const v = this.robots[index]?.bodies.get('chassis').body.linvel();
    return v ? Math.hypot(v.x, v.z) : 0;
  }

  chassisHeading(index) {
    const r = this.robots[index]?.bodies.get('chassis').body.rotation();
    if (!r) return 0;
    const f = new Vector3(0, 0, 1).applyQuaternion(quat(r));
    return Math.atan2(f.x, f.z) / DEG;
  }

  chassisPos(index) {
    const t = this.robots[index]?.bodies.get('chassis').body.translation();
    return t ? { x: t.x, y: t.y, z: t.z } : null;
  }

  free() {
    try { this.world.free(); } catch { /* already freed */ }
  }
}

function quat(r) { return new Quaternion(r.x, r.y, r.z, r.w); }
function clampN(v, a, b) { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : 0; }
