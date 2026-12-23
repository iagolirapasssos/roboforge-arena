// Robot builder: add parts, move and rotate them in 3D, set ports, wheels, sensors,
// servos (for home-made grippers) and imported 3D models.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Viewport } from '../render/viewport.js';
import { buildPartMesh, importModelFile } from '../render/meshes.js';
import { makePart, PRESETS, robotStats, wheelSide, partMass } from '../core/robot.js';
import { COMPETITIONS, checkLimits } from '../core/competitions.js';
import { t, getLang } from '../i18n.js';
import { ic, el, toast, confirmDialog, pick } from '../ui/dom.js';

const DEG = Math.PI / 180;
const PALETTE = [
  ['block', 'view_in_ar'], ['plate', 'crop_landscape'], ['cylinder', 'database'], ['sphere', 'circle'],
  ['wheel', 'trip_origin'], ['caster', 'radio_button_unchecked'],
  ['distance', 'sensors'], ['color', 'palette'], ['touch', 'touch_app'], ['servo', 'settings_input_component'], ['led', 'lightbulb']
];

export class BuilderView {
  constructor(root, app) {
    this.app = app;
    this.root = root;
    this.selected = null;
    this.meshes = new Map();
    root.innerHTML = '';
    root.className = 'view builder';
    this.left = el('aside', { class: 'panel left' });
    this.center = el('section', { class: 'stage' });
    this.right = el('aside', { class: 'panel right' });
    root.append(this.left, this.center, this.right);
    this._buildLeft();
    this._buildStage();
    this.renderAll();
  }

  get project() { return this.app.project; }

  _buildLeft() {
    const pal = el('div', { class: 'palette' });
    for (const [type, icon] of PALETTE) {
      pal.append(el('button', { class: 'tile', title: t('part_' + type), onclick: () => this.addPart(type) }, ic(icon), el('span', {}, t('part_' + type))));
    }
    pal.append(el('button', { class: 'tile accent', title: t('add_claw'), onclick: () => this.addClaw() }, ic('back_hand'), el('span', {}, t('add_claw'))));
    const file = el('input', { type: 'file', accept: '.glb,.gltf,.stl,.obj', hidden: true, onchange: (e) => this.importModel(e.target.files[0]) });
    pal.append(el('button', { class: 'tile accent', title: t('import_model'), onclick: () => file.click() }, ic('deployed_code_account'), el('span', {}, t('import_model'))), file);
    this.tree = el('div', { class: 'tree' });
    const presets = el('select', { class: 'select', onchange: async (e) => {
      const k = e.target.value; e.target.value = '';
      if (!k) return;
      if (await confirmDialog(t('replace_robot_q'))) { this.project.setDesign(PRESETS[k]()); this.select(null); }
    } }, el('option', { value: '' }, t('start_from_preset')),
      ...Object.keys(PRESETS).map(k => el('option', { value: k }, t('preset_' + k))));
    this.left.append(el('h3', {}, t('parts')), pal, presets, el('h3', {}, t('robot_parts')), this.tree);
  }

  _buildStage() {
    const vp = this.vp = new Viewport(this.center, { background: '#121620' });
    vp.camera.position.set(0.32, 0.26, 0.38);
    vp.controls.target.set(0, 0.04, 0);
    vp.controls.minDistance = 0.08;
    vp.controls.maxDistance = 3;
    const grid = new THREE.GridHelper(1, 100, '#3a4256', '#262c3a');
    vp.scene.add(grid);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.25 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    vp.scene.add(ground);
    // forward arrow (+Z)
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.001, 0.12), 0.08, '#2bd96b', 0.025, 0.018);
    vp.scene.add(arrow);
    this.robot = new THREE.Group();
    vp.scene.add(this.robot);
    this.boxHelper = new THREE.BoxHelper(undefined, '#ffd166');
    this.boxHelper.visible = false;
    vp.scene.add(this.boxHelper);
    const tc = this.tc = new TransformControls(vp.camera, vp.renderer.domElement);
    tc.setSize(0.7);
    tc.setTranslationSnap(0.005);
    tc.setRotationSnap(15 * DEG);
    vp.scene.add(tc.getHelper());
    tc.addEventListener('dragging-changed', (e) => { vp.controls.enabled = !e.value; if (!e.value) this._commitTransform(); });
    // click to select
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    let down = null;
    vp.renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    vp.renderer.domElement.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || tc.dragging) return;
      const r = vp.renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, vp.camera);
      const hits = ray.intersectObjects(this.robot.children, true);
      let id = null;
      for (const h of hits) { let o = h.object; while (o && !o.userData.partId) o = o.parent; if (o) { id = o.userData.partId; break; } }
      this.select(id);
    });
    // toolbar
    this.spinning = false;
    const bar = el('div', { class: 'stage-bar' },
      this._tool('open_with', t('move'), () => tc.setMode('translate')),
      this._tool('360', t('rotate'), () => tc.setMode('rotate')),
      this._tool('grid_on', t('snap'), (b) => { const on = tc.translationSnap; tc.setTranslationSnap(on ? null : 0.005); tc.setRotationSnap(on ? null : 15 * DEG); b.classList.toggle('off', !!on); }),
      el('span', { class: 'sep' }),
      this._tool('content_copy', t('duplicate'), () => this.duplicate()),
      this._tool('flip', t('mirror'), () => this.mirror()),
      this._tool('delete', t('delete'), () => this.removeSelected()),
      el('span', { class: 'sep' }),
      this._tool('undo', t('undo'), () => this.project.undo.undo()),
      this._tool('redo', t('redo'), () => this.project.undo.redo()),
      el('span', { class: 'sep' }),
      this._tool('autorenew', t('test_wheels'), (b) => { this.spinning = !this.spinning; b.classList.toggle('on', this.spinning); }),
      this._tool('center_focus_strong', t('reset_view'), () => { vp.camera.position.set(0.32, 0.26, 0.38); vp.controls.target.set(0, 0.04, 0); })
    );
    this.stats = el('div', { class: 'stage-stats' });
    this.center.append(bar, this.stats);
    vp.onFrame.push((dt) => {
      if (this.spinning) {
        for (const [id, m] of this.meshes) {
          const p = this.project.getPart(id);
          if (p?.type !== 'wheel') continue;
          // spin the wheel the way "forward" will turn it
          const axis = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(p.rot[0] * DEG, p.rot[1] * DEG, p.rot[2] * DEG));
          const dir = p.direction === 'inverted' ? -1 : p.direction === 'normal' ? 1 : (axis.x >= 0 ? 1 : -1);
          const fwdSign = Math.sign(axis.x) || 1;
          m.children[0]?.rotateX(dir * fwdSign * dt * 4 * (axis.x >= 0 ? 1 : -1));
        }
      }
      if (this.selected && this.meshes.get(this.selected)) this.boxHelper.setFromObject(this.meshes.get(this.selected));
    });
    window.addEventListener('keydown', this._keys = (e) => {
      if (!this.root.isConnected || this.root.hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') this.removeSelected();
      else if (e.key === 'g' || e.key === 'w') tc.setMode('translate');
      else if (e.key === 'r' || e.key === 'e') tc.setMode('rotate');
      else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); e.shiftKey ? this.project.undo.redo() : this.project.undo.undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key === 'd') { e.preventDefault(); this.duplicate(); }
    });
  }

  _tool(icon, title, fn) {
    const b = el('button', { class: 'icon-btn', title });
    b.append(ic(icon));
    b.onclick = () => fn(b);
    return b;
  }

  // ---------- rendering ----------
  renderAll() {
    const design = this.project.design;
    const seen = new Set();
    for (const p of design.parts) {
      seen.add(p.id);
      const key = JSON.stringify(p);
      let m = this.meshes.get(p.id);
      if (m && m.userData.key === key) continue;
      if (m) { this.robot.remove(m); }
      m = buildPartMesh(p);
      m.userData.key = key;
      m.position.set(...p.pos);
      m.rotation.set(p.rot[0] * DEG, p.rot[1] * DEG, p.rot[2] * DEG, 'XYZ');
      this.robot.add(m);
      this.meshes.set(p.id, m);
      if (this.selected === p.id && !this.tc.dragging) this.tc.attach(m);
    }
    for (const [id, m] of this.meshes) if (!seen.has(id)) { this.robot.remove(m); this.meshes.delete(id); }
    if (this.selected && !seen.has(this.selected)) this.select(null);
    this._renderTree(design);
    this._renderStats(design);
    if (!this._editing && !this.right.contains(document.activeElement)) this._renderProps();
  }

  _renderTree(design) {
    const kids = new Map();
    for (const p of design.parts) { const k = p.parent || ''; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(p); }
    const icon = Object.fromEntries(PALETTE);
    icon.model = 'deployed_code';
    const rows = [];
    const walk = (parent, depth) => {
      for (const p of kids.get(parent) || []) {
        const row = el('div', { class: 'tree-row' + (p.id === this.selected ? ' sel' : ''), style: `padding-left:${8 + depth * 14}px`, onclick: () => this.select(p.id) },
          ic(icon[p.type] || 'widgets'), el('span', { class: 'name' }, p.name || t('part_' + p.type)),
          p.port && ['wheel', 'distance', 'color', 'touch', 'servo', 'led'].includes(p.type) ? el('span', { class: 'port' }, p.port) : '');
        rows.push(row);
        walk(p.id, depth + 1);
      }
    };
    walk('', 0);
    this.tree.replaceChildren(...(rows.length ? rows : [el('p', { class: 'muted' }, t('empty_robot'))]));
  }

  _renderStats(design) {
    const s = robotStats(design);
    const cm = (v) => (v * 100).toFixed(1);
    const compSel = this._compSel ??= el('select', { class: 'select small', onchange: () => this._renderStats(this.project.design) },
      el('option', { value: '' }, t('check_rules')), ...COMPETITIONS.filter(c => c.limits && Object.values(c.limits).some(Boolean)).map(c => el('option', { value: c.id }, c.name[getLang()] || c.name.en)));
    const comp = COMPETITIONS.find(c => c.id === compSel.value);
    const issues = comp ? checkLimits(s, comp.limits) : [];
    const res = comp ? (issues.length
      ? el('span', { class: 'bad' }, ic('error'), issues.map(i => `${t('limit_' + i.key)} ${i.value} > ${i.max}`).join(' · '))
      : el('span', { class: 'good' }, ic('check_circle'), t('fits_rules'))) : '';
    const wheels = design.parts.filter(p => p.type === 'wheel');
    const sides = wheels.map(wheelSide);
    const warn = wheels.length && (!sides.includes('left') || !sides.includes('right')) ? el('span', { class: 'bad' }, ic('warning'), t('wheels_one_side')) : '';
    this.stats.replaceChildren(
      el('span', {}, ic('straighten'), `${cm(s.width)} × ${cm(s.length)} × ${cm(s.height)} cm`),
      el('span', {}, ic('scale'), `${Math.round(s.mass * 1000)} g`),
      compSel, res, warn
    );
  }

  // ---------- selection & properties ----------
  select(id) {
    this.selected = id;
    const m = id && this.meshes.get(id);
    if (m) { this.tc.attach(m); this.boxHelper.visible = true; } else { this.tc.detach(); this.boxHelper.visible = false; }
    this._renderTree(this.project.design);
    this._renderProps();
  }

  _commitTransform() {
    const m = this.meshes.get(this.selected);
    const p = this.selected && this.project.getPart(this.selected);
    if (!m || !p) return;
    const r = (v) => Math.round(v * 10000) / 10000;
    const dp = [r(m.position.x) - p.pos[0], r(m.position.y) - p.pos[1], r(m.position.z) - p.pos[2]];
    const e = new THREE.Euler().setFromQuaternion(m.quaternion, 'XYZ');
    const newRot = [e.x, e.y, e.z].map(v => Math.round(v / DEG * 10) / 10);
    // children follow their parent when it moves
    const design = this.project.design;
    const moveKids = (pid) => {
      for (const c of design.parts.filter(q => q.parent === pid)) {
        this.project.setPart({ ...c, pos: c.pos.map((v, i) => r(v + dp[i])) });
        moveKids(c.id);
      }
    };
    this.project.doc.transact(() => {
      this.project.setPart({ ...p, pos: [r(m.position.x), r(m.position.y), r(m.position.z)], rot: newRot });
      if (dp.some(v => Math.abs(v) > 1e-6)) moveKids(p.id);
    }, 'local');
  }

  _renderProps() {
    const p = this.selected && this.project.getPart(this.selected);
    if (!p) {
      const design = this.project.design;
      this.right.replaceChildren(
        el('h3', {}, t('robot')),
        field(t('name'), input('text', this.project.name, v => { this.project.name = v; })),
        field(t('color'), input('color', this.project.color, v => { this.project.color = v; })),
        el('p', { class: 'muted' }, t('builder_help')),
        el('div', { class: 'kv' }, el('span', {}, t('parts_count')), el('b', {}, String(design.parts.length)))
      );
      return;
    }
    const set = (patch) => { this._editing = true; this.project.setPart({ ...this.project.getPart(p.id), ...patch }); this._editing = false; };
    const cm = (v) => Math.round(v * 1000) / 10;
    const vec = (label, arr, scale, fn) => field(label, el('div', { class: 'vec' }, ...arr.map((v, i) => input('number', scale === 'cm' ? cm(v) : v, (x) => {
      const out = arr.slice(); out[i] = scale === 'cm' ? Number(x) / 100 : Number(x); fn(out);
    }, { step: scale === 'cm' ? 0.5 : 5 }))));
    const design = this.project.design;
    const parents = design.parts.filter(q => q.id !== p.id && q.type !== 'wheel' && !isDescendant(design, q.id, p.id));
    const rows = [
      el('h3', {}, ic('tune'), t('part_' + p.type)),
      field(t('name'), input('text', p.name, v => set({ name: v }))),
      field(t('attached_to'), select([['', t('main_body')], ...parents.map(q => [q.id, (q.name || t('part_' + q.type)) + (q.type === 'servo' ? ` (${q.port})` : '')])], p.parent || '', v => set({ parent: v || null }))),
      vec(t('position_cm'), p.pos, 'cm', v => set({ pos: v })),
      vec(t('rotation_deg'), p.rot, 'deg', v => set({ rot: v }))
    ];
    if (p.size && p.type !== 'model') rows.push(vec(t('size_cm'), p.size, 'cm', v => set({ size: v.map(x => Math.max(0.002, x)) })));
    if (!['model'].includes(p.type)) rows.push(field(t('color'), input('color', p.color, v => set({ color: v }))));
    rows.push(field(t('mass_g'), input('number', p.mass != null ? Math.round(p.mass * 1000) : '', v => set({ mass: v === '' ? null : Number(v) / 1000 }), { placeholder: String(Math.round(partMass(p) * 1000)) + ' (auto)' })));
    if (['wheel', 'distance', 'color', 'touch', 'servo', 'led'].includes(p.type)) rows.push(field(t('port'), input('text', p.port, v => set({ port: v.trim().slice(0, 16) }))));
    if (p.type === 'wheel') {
      rows.push(
        field(t('radius_cm'), input('number', cm(p.radius), v => set({ radius: Math.max(0.005, Number(v) / 100) }), { step: 0.1 })),
        field(t('width_cm'), input('number', cm(p.width), v => set({ width: Math.max(0.003, Number(v) / 100) }), { step: 0.1 })),
        field(t('wheel_direction'), select([['auto', t('dir_auto')], ['normal', t('dir_normal')], ['inverted', t('dir_inverted')]], p.direction, v => set({ direction: v }))),
        field(t('wheel_side'), select([['', t('side_auto') + ` (${t('side_' + wheelSide({ ...p, side: null }))})`], ['left', t('side_left')], ['right', t('side_right')]], p.side || '', v => set({ side: v || null }))),
        field(t('max_rpm'), input('number', p.rpm, v => set({ rpm: Math.max(10, Number(v)) }), { step: 10 })),
        field(t('torque'), input('number', p.torque, v => set({ torque: Math.max(0.1, Number(v)) }), { step: 0.1 })),
        field(t('grip'), input('number', p.grip, v => set({ grip: Math.max(0, Number(v)) }), { step: 0.1 })),
        el('p', { class: 'muted' }, t('wheel_help'))
      );
    }
    if (p.type === 'caster') rows.push(field(t('radius_cm'), input('number', cm(p.radius), v => set({ radius: Math.max(0.003, Number(v) / 100) }), { step: 0.1 })));
    if (p.type === 'distance' || p.type === 'color') rows.push(field(t('range_cm'), input('number', cm(p.range), v => set({ range: Math.max(0.01, Number(v) / 100) }), { step: 1 })), el('p', { class: 'muted' }, t(p.type === 'color' ? 'color_help' : 'distance_help')));
    if (p.type === 'servo') {
      rows.push(
        field(t('servo_min'), input('number', p.min, v => set({ min: Number(v) }))),
        field(t('servo_max'), input('number', p.max, v => set({ max: Number(v) }))),
        field(t('servo_start'), input('number', p.start, v => set({ start: Number(v) }))),
        field(t('torque'), input('number', p.torque, v => set({ torque: Math.max(0.1, Number(v)) }), { step: 0.1 })),
        el('p', { class: 'muted' }, t('servo_help'))
      );
    }
    if (p.type === 'model') {
      rows.push(
        field(t('scale'), input('number', p.scale, v => set({ scale: Math.max(1e-5, Number(v)) }), { step: 0.0005 })),
        field(t('collider'), select([['box', t('collider_box')], ['hull', t('collider_hull')], ['none', t('collider_none')]], p.collider, v => set({ collider: v }))),
        el('p', { class: 'muted' }, `${t('model_size')}: ${(p.size || []).map(v => (v * p.scale * 100).toFixed(1)).join(' × ')} cm`)
      );
    }
    rows.push(el('div', { class: 'row-btns' },
      el('button', { class: 'btn', onclick: () => this.duplicate() }, ic('content_copy'), t('duplicate')),
      el('button', { class: 'btn danger', onclick: () => this.removeSelected() }, ic('delete'), t('delete'))));
    this.right.replaceChildren(...rows);
  }

  // ---------- actions ----------
  addPart(type, extra = {}) {
    const design = this.project.design;
    const ports = { wheel: 'M', distance: 'D', color: 'C', touch: 'T', servo: 'S', led: 'L' };
    const base = {};
    if (ports[type]) {
      const used = new Set(design.parts.filter(p => p.type === type).map(p => p.port));
      let n = 1; while (used.has(ports[type] + n)) n++;
      base.port = ports[type] + n;
    }
    const sel = this.selected && this.project.getPart(this.selected);
    const top = design.parts.reduce((m, p) => Math.max(m, p.pos[1]), 0.03);
    base.pos = sel ? [sel.pos[0], sel.pos[1] + 0.03, sel.pos[2]] : [0, top + 0.03, 0];
    if (type === 'wheel') { base.pos = [0.08, 0.035, 0]; base.radius = 0.035; }
    if (type === 'caster') base.pos = [0, 0.012, -0.06];
    if (sel?.type === 'servo') base.parent = sel.id;
    const part = makePart(type, { ...base, ...extra });
    this.project.setPart(part);
    this.select(part.id);
    return part;
  }

  addClaw() {
    const design = this.project.design;
    const front = design.parts.reduce((m, p) => Math.max(m, p.pos[2] + (p.size?.[2] || 0) / 2), 0.05);
    const y = 0.05;
    this.project.doc.transact(() => {
      const used = new Set(design.parts.filter(p => p.type === 'servo').map(p => p.port));
      const next = () => { let n = 1; while (used.has('S' + n)) n++; used.add('S' + n); return 'S' + n; };
      const lift = makePart('servo', { name: t('claw_lift'), port: next(), pos: [0, y + 0.02, front + 0.012], rot: [0, 180, 0], min: -10, max: 80 });
      const l = makePart('servo', { name: t('claw_left'), port: next(), parent: lift.id, pos: [0.03, y, front + 0.04], rot: [0, 0, 90], size: [0.016, 0.016, 0.016], min: -30, max: 60 });
      const r = makePart('servo', { name: t('claw_right'), port: next(), parent: lift.id, pos: [-0.03, y, front + 0.04], rot: [0, 0, -90], size: [0.016, 0.016, 0.016], min: -30, max: 60 });
      const arm = makePart('block', { name: t('claw_arm'), parent: lift.id, pos: [0, y + 0.02, front + 0.03], size: [0.07, 0.01, 0.03], color: '#20242c', mass: 0.03 });
      const fl = makePart('block', { name: t('claw_finger') + ' L', parent: l.id, pos: [0.03, y - 0.025, front + 0.075], size: [0.006, 0.05, 0.05], color: '#f0b429', mass: 0.01 });
      const fr = makePart('block', { name: t('claw_finger') + ' R', parent: r.id, pos: [-0.03, y - 0.025, front + 0.075], size: [0.006, 0.05, 0.05], color: '#f0b429', mass: 0.01 });
      for (const p of [lift, arm, l, r, fl, fr]) this.project.setPart(p);
      toast(t('claw_added', { a: lift.port, b: l.port, c: r.port }));
    }, 'local');
  }

  async importModel(file) {
    if (!file) return;
    try {
      const m = await importModelFile(file);
      const name = file.name.replace(/\.[^.]+$/, '').slice(0, 30);
      const largest = Math.max(...m.size) * m.scale;
      let scale = m.scale;
      if (largest > 0.5) scale = m.scale * 0.2 / largest;   // keep huge models a sensible size
      this.addPart('model', { name, data: m.data, format: m.format, size: m.size, hull: m.hull, scale, collider: 'box', pos: [0, 0.1, 0] });
      toast(t('model_imported'));
    } catch (e) {
      toast(e.message === 'too_big' ? t('model_too_big') : t('model_failed'), 'error');
    }
  }

  duplicate() {
    const p = this.selected && this.project.getPart(this.selected);
    if (!p) return;
    const copy = makePart(p.type, { ...p, id: undefined, n: undefined, pos: [p.pos[0], p.pos[1], p.pos[2] + 0.02] });
    if (copy.port) {
      const used = new Set(this.project.design.parts.filter(q => q.type === p.type).map(q => q.port));
      const m = /^(.*?)(\d+)$/.exec(copy.port);
      if (m) { let n = +m[2]; while (used.has(m[1] + n)) n++; copy.port = m[1] + n; }
    }
    this.project.setPart(copy);
    this.select(copy.id);
  }

  mirror() {
    const p = this.selected && this.project.getPart(this.selected);
    if (!p) return;
    const copy = makePart(p.type, { ...p, id: undefined, n: undefined, pos: [-p.pos[0], p.pos[1], p.pos[2]], rot: [p.rot[0], -p.rot[1], -p.rot[2]] });
    if (p.name) copy.name = p.name.replace(/(left|esquerd[ao]|izquierd[ao])/i, 'R').replace(/(right|direit[ao]|derech[ao])/i, 'L');
    if (copy.port) {
      const used = new Set(this.project.design.parts.filter(q => q.type === p.type).map(q => q.port));
      const m = /^(.*?)(\d+)$/.exec(copy.port);
      if (m) { let n = +m[2]; while (used.has(m[1] + n)) n++; copy.port = m[1] + n; }
    }
    if (copy.side) copy.side = copy.side === 'left' ? 'right' : 'left';
    this.project.setPart(copy);
    this.select(copy.id);
  }

  removeSelected() {
    if (!this.selected) return;
    this.project.removePart(this.selected);
    this.select(null);
  }

  show() { this.vp.active = true; this.vp.resize(); }
  hide() { this.vp.active = false; }
}

function isDescendant(design, id, ancestor) {
  const byId = new Map(design.parts.map(p => [p.id, p]));
  let cur = byId.get(id);
  while (cur) { if (cur.parent === ancestor) return true; cur = byId.get(cur.parent); }
  return false;
}

function field(label, control) { return el('label', { class: 'field' }, el('span', {}, label), control); }
function input(type, value, onchange, attrs = {}) {
  const i = el('input', { type, class: 'input', ...attrs });
  i.value = value ?? '';
  i.addEventListener('change', () => onchange(type === 'checkbox' ? i.checked : i.value));
  return i;
}
function select(options, value, onchange) {
  const s = el('select', { class: 'select' }, ...options.map(([v, l]) => el('option', { value: v }, l)));
  s.value = value;
  s.addEventListener('change', () => onchange(s.value));
  return s;
}
export { field, input, select };
void pick;
