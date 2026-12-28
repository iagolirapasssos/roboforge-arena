// Arena editor: teachers and students build custom arenas from a library of pieces grouped
// by competition, then use them in Program & test and in tournaments.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Viewport } from '../render/viewport.js';
import { buildArena, buildObjectMesh } from '../render/meshes.js';
import { label } from '../render/simscene.js';
import { PIECES, PIECE, CATEGORIES, RULE_TYPES, ARENA_TEMPLATES, ARENA_COLORS, HAZARDS, MAX_SIZE, compileArena, placePiece, pieceParams, arenaIssues, newArenaDoc, arenaToDoc } from '../core/arena-pieces.js';
import { COMPETITIONS, getCompetition } from '../core/competitions.js';
import { getArena, arenaVariant } from '../core/arenas.js';
import { borderWalls } from '../core/arena-shapes.js';
import { RESCUE_2026 } from '../core/rules.js';
import { listArenas, getArenaDoc, saveArenaDoc, deleteArenaDoc } from '../core/custom-arenas.js';
import { t, getLang } from '../i18n.js';
import { el, ic, toast, confirmDialog, modal, pick, downloadJson, readFileText } from '../ui/dom.js';

const DEG = Math.PI / 180;
const L = (o) => o?.[getLang()] || o?.en || '';
const uid = () => Math.random().toString(36).slice(2, 9);
const r4 = (v) => Math.round(v * 10000) / 10000;

export class ArenaEditorView {
  constructor(root, app) {
    this.app = app;
    this.root = root;
    root.className = 'view arena-editor';
    this.cat = 'floor';
    this.query = '';
    this.sel = null;
    this.hist = []; this.fut = [];
    this.left = el('aside', { class: 'panel left' });
    this.center = el('section', { class: 'stage' });
    this.right = el('aside', { class: 'panel right' });
    this.top = el('div', { class: 'ae-top' });
    root.append(el('div', { class: 'ae-wrap' }, this.top, el('div', { class: 'ae-body' }, this.left, this.center, this.right)));
    this._stage();
  }

  open(arg) {
    const id = decodeURIComponent(arg || '');
    const saved = id && id !== 'new' ? getArenaDoc(id) : null;
    const last = !id ? getArenaDoc(localStorage.getItem('rf:arena-last') || '') : null;
    this.doc = structuredClone(saved || last || ARENA_TEMPLATES[0].doc());
    this.dirty = false;
    this.hist = []; this.fut = [];
    this.sel = null;
    this.renderAll();
    this._fit();
  }

  show() { this.vp?.resize(); }

  // ---------- history ----------
  change(fn, { rebuild = true } = {}) {
    this.hist.push(JSON.stringify(this.doc));
    if (this.hist.length > 120) this.hist.shift();
    this.fut = [];
    fn(this.doc);
    this.dirty = true;
    if (rebuild) this.rebuild(); else this._side();
  }
  undo() { if (!this.hist.length) return; this.fut.push(JSON.stringify(this.doc)); this.doc = JSON.parse(this.hist.pop()); this._afterHistory(); }
  redo() { if (!this.fut.length) return; this.hist.push(JSON.stringify(this.doc)); this.doc = JSON.parse(this.fut.pop()); this._afterHistory(); }
  _afterHistory() { if (this.sel && !this.piece(this.sel)) this.sel = null; this.dirty = true; this.renderAll(); }
  piece(id) { return this.doc.pieces.find(p => p.id === id); }

  // ---------- 3D stage ----------
  _stage() {
    const vp = this.vp = new Viewport(this.center, { background: '#121620' });
    vp.controls.maxDistance = 14;
    this.arenaGroup = new THREE.Group();
    this.hits = new THREE.Group();
    this.marks = new THREE.Group();
    vp.scene.add(this.arenaGroup, this.hits, this.marks);
    this.selBox = new THREE.Box3Helper(new THREE.Box3(), '#ffd166');
    this.selBox.visible = false;
    vp.scene.add(this.selBox);
    this.proxy = new THREE.Object3D();
    vp.scene.add(this.proxy);
    const tc = this.tc = new TransformControls(vp.camera, vp.renderer.domElement);
    tc.setSize(0.8);
    tc.showY = false;
    tc.setTranslationSnap(0.01);
    tc.setRotationSnap(15 * DEG);
    vp.scene.add(tc.getHelper());
    tc.addEventListener('dragging-changed', (e) => {
      vp.controls.enabled = !e.value;
      if (!e.value) this._commitDrag();
    });
    tc.addEventListener('objectChange', () => {
      if (this._dragHit) { this._dragHit.position.set(this.proxy.position.x, this._dragHit.position.y, this.proxy.position.z); }
    });
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    let down = null;
    const cv = vp.renderer.domElement;
    cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    cv.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || tc.dragging) return;
      const r = cv.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, vp.camera);
      const hits = ray.intersectObjects(this.hits.children, false);
      // the smallest piece under the pointer wins, so small pieces on big ones stay easy to pick
      hits.sort((a, b) => a.object.userData.size - b.object.userData.size);
      if (this.placing) {
        const pt = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
        if (pt) this._placeAt(this.placing, pt.x, pt.z);
        return;
      }
      this.select(hits[0]?.object.userData.id || null);
    });
    window.addEventListener('keydown', this._keys = (e) => {
      if (!this.root.isConnected || this.root.closest('[hidden]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); this.undo(); }
        else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); this.redo(); }
        else if (k === 'd') { e.preventDefault(); this.duplicate(); }
        else if (k === 's') { e.preventDefault(); this.save(); }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') this.remove();
      else if (k === 'escape') { this.placing = null; this._palette(); this.select(null); }
      else if (k === 'r') this.turn(90);
      else if (k === 'w' || k === 'g') tc.setMode('translate');
      else if (k === 'e') tc.setMode('rotate');
    });
    const bar = el('div', { class: 'stage-bar' },
      tool('open_with', t('move') + ' (W)', () => tc.setMode('translate')),
      tool('360', t('rotate') + ' (E)', () => tc.setMode('rotate')),
      tool('rotate_90_degrees_cw', t('ae_turn90') + ' (R)', () => this.turn(90)),
      el('span', { class: 'sep' }),
      tool('content_copy', t('duplicate') + ' (Ctrl+D)', () => this.duplicate()),
      tool('delete', t('delete'), () => this.remove()),
      el('span', { class: 'sep' }),
      tool('undo', t('undo') + ' (Ctrl+Z)', () => this.undo()),
      tool('redo', t('redo') + ' (Ctrl+Y)', () => this.redo()),
      el('span', { class: 'sep' }),
      tool('grid_on', t('snap'), (b) => { const on = tc.translationSnap; tc.setTranslationSnap(on ? null : 0.01); tc.setRotationSnap(on ? null : 15 * DEG); b.classList.toggle('off', !!on); }),
      tool('crop_free', t('ae_top_view'), () => this._fit(true)),
      tool('center_focus_strong', t('reset_view'), () => this._fit()));
    this.hint = el('div', { class: 'ae-hint', hidden: true });
    this.center.append(bar, this.hint);
  }

  _fit(top = false) {
    const [W, D] = this.doc.size, R = Math.max(W, D);
    this.vp.controls.maxDistance = Math.max(14, R * 3);
    this.vp.camera.far = Math.max(60, R * 8); this.vp.camera.updateProjectionMatrix();
    if (this.vp.scene.fog) { this.vp.scene.fog.near = Math.max(6, R * 2); this.vp.scene.fog.far = Math.max(18, R * 5); }
    if (top) this.vp.camera.position.set(0, R * 1.3, 0.001);
    else this.vp.camera.position.set(W * 0.45, R * 0.75, D * 0.9);
    this.vp.controls.target.set(0, 0, 0);
  }

  rebuild() {
    clearTimeout(this._rb);
    this._rb = setTimeout(() => this._rebuildNow(), 30);
    this._side();
  }

  _rebuildNow() {
    const doc = this.doc;
    this.arena = compileArena(doc);
    const disposeTree = (g) => g.traverse((o) => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } });
    disposeTree(this.arenaGroup); this.arenaGroup.clear();
    this.arenaGroup.add(buildArena(this.arena));
    for (const o of this.arena.objects) { const m = buildObjectMesh(o); m.position.set(...o.pos); this.arenaGroup.add(m); }
    this.vp.setShadowArea(Math.max(...this.arena.size));
    // invisible boxes used to pick pieces, plus markers for start positions and checkpoints
    disposeTree(this.hits); this.hits.clear();
    disposeTree(this.marks); this.marks.clear();
    const box = new THREE.Box3();
    for (const p of doc.pieces) {
      const o = placePiece(p);
      box.makeEmpty();
      const add = (x, y, z) => box.expandByPoint(new THREE.Vector3(x, y, z));
      for (const s of o.floor || []) {
        if (s.type === 'rect') { add(s.x - s.w / 2, 0, s.z - s.d / 2); add(s.x + s.w / 2, 0.01, s.z + s.d / 2); }
        else if (s.type === 'circle') { add(s.x - s.r, 0, s.z - s.r); add(s.x + s.r, 0.01, s.z + s.r); }
        else if (s.type === 'ring') { add(s.x - s.r2, 0, s.z - s.r2); add(s.x + s.r2, 0.01, s.z + s.r2); }
        else for (const [x, z] of s.points) { const pad = (s.width || 0) / 2; add(x - pad, 0, z - pad); add(x + pad, 0.01, z + pad); }
      }
      for (const w of o.walls || []) { const r = Math.max(...w.size) / 2; add(w.pos[0] - r, 0, w.pos[2] - r); add(w.pos[0] + r, w.pos[1] + w.size[1] / 2, w.pos[2] + r); }
      for (const ob of o.objects || []) { const r = ob.r || Math.max(...(ob.size || [0.05])) / 2; add(ob.pos[0] - r, 0, ob.pos[2] - r); add(ob.pos[0] + r, ob.pos[1] + (ob.h || r * 2) / 2, ob.pos[2] + r); }
      for (const pl of o.platforms || []) { add(pl.x - pl.r, -pl.height, pl.z - pl.r); add(pl.x + pl.r, 0.01, pl.z + pl.r); }
      if (box.isEmpty()) { add(p.x - 0.04, 0, p.z - 0.04); add(p.x + 0.04, 0.06, p.z + 0.04); }
      const size = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(0.03, 0.02, 0.03));
      const c = box.getCenter(new THREE.Vector3());
      const hit = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(c);
      hit.userData = { id: p.id, size: size.x * size.z };
      this.hits.add(hit);
      if (p.kind === 'spawn') {
        const n = Number(pieceParams(p).robot) || 1, color = n === 2 ? '#e04f5f' : '#2f6fed';
        const arrow = new THREE.ArrowHelper(new THREE.Vector3(Math.sin(p.rot * DEG), 0, Math.cos(p.rot * DEG)), new THREE.Vector3(p.x, 0.02, p.z), 0.14, color, 0.05, 0.04);
        const s = label(t('robot') + ' ' + n, color); s.position.set(p.x, 0.12, p.z);
        this.marks.add(arrow, s);
      } else if (['course_tile', 'course_goal', 'course_room'].includes(p.kind) || (o.courseTile && doc.rules === 'rescue_line' && o.courseTile.hazards.length)) {
        const pr = pieceParams(p);
        const w = p.kind === 'course_tile' || o.courseTile ? 0.3 : pr.w, dd = p.kind === 'course_tile' || o.courseTile ? 0.3 : pr.d;
        const q = Math.round((p.rot || 0) / 90) % 2 !== 0;
        const col = p.kind === 'course_goal' ? '#ff6b6b' : p.kind === 'course_room' ? '#4dabf7' : '#ffd166';
        const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(q ? dd : w, 0.002, q ? w : dd)), new THREE.LineBasicMaterial({ color: col }));
        box.position.set(p.x, 0.004, p.z);
        this.marks.add(box);
        const hz = o.courseTile?.hazards || [];
        const txt = p.kind === 'course_goal' ? t('ae_mark_goal') : p.kind === 'course_room' ? t('ae_mark_room') : hz.map(h => t('ch_' + h)).join(' + ');
        const lb = label(txt || t('ae_mark_tile'), col); lb.position.set(p.x, 0.07, p.z); this.marks.add(lb);
      } else if (p.kind === 'course_checkpoint') {
        const s2 = label('CP ' + (pieceParams(p).order | 0), '#f08c00'); s2.position.set(p.x, 0.1, p.z);
        this.marks.add(s2);
      } else if (p.kind === 'checkpoint') {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 8), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
        pole.position.set(p.x, 0.06, p.z);
        const s = label('#' + (pieceParams(p).order | 0), '#ffd166'); s.position.set(p.x, 0.15, p.z);
        this.marks.add(pole, s);
      }
    }
    if (doc.rules === 'line' && this.arena.track?.checkpoints?.length) {
      const pts = this.arena.track.checkpoints.map(([x, z]) => new THREE.Vector3(x, 0.006, z));
      pts.push(pts[0].clone());
      this.marks.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#ffd166', dashSize: 0.03, gapSize: 0.02 })).computeLineDistances());
    }
    this._syncSelection();
  }

  _syncSelection() {
    const p = this.sel && this.piece(this.sel);
    const hit = p && this.hits.children.find(h => h.userData.id === p.id);
    if (!p || !hit) { this.tc.detach(); this.selBox.visible = false; this._dragHit = null; return; }
    this.selBox.box.setFromObject(hit);
    this.selBox.visible = true;
    if (!this.tc.dragging) {
      this.proxy.position.set(p.x, 0, p.z);
      this.proxy.rotation.set(0, (p.rot || 0) * DEG, 0);
      this.tc.attach(this.proxy);
    }
    this._dragHit = hit;
  }

  _commitDrag() {
    const p = this.sel && this.piece(this.sel);
    if (!p) return;
    const x = r4(this.proxy.position.x), z = r4(this.proxy.position.z);
    let rot = Math.round(this.proxy.rotation.y / DEG * 10) / 10;
    // holes and zones only turn in steps of 90 degrees
    if (['pit', 'rescue_zone', 'goal'].includes(p.kind)) rot = Math.round(rot / 90) * 90;
    rot = ((rot % 360) + 360) % 360;
    if (x === p.x && z === p.z && rot === p.rot) return;
    this.change(() => { p.x = x; p.z = z; p.rot = rot; });
  }

  // ---------- actions ----------
  select(id) { this.sel = id; this._syncSelection(); this._side(); }

  startPlacing(kind) {
    this.placing = kind;
    this.hint.hidden = false;
    this.hint.replaceChildren(ic('touch_app'), t('ae_click_to_place', { name: L(PIECE[kind].name) }));
    this._palette();
  }

  _placeAt(kind, x, z) {
    const [W, D] = this.doc.size;
    const snap = (v) => Math.round(v * 100) / 100;
    const p = { id: uid(), kind, x: snap(Math.max(-W / 2, Math.min(W / 2, x))), z: snap(Math.max(-D / 2, Math.min(D / 2, z))), rot: 0, p: {} };
    this.change((d) => d.pieces.push(p));
    this.sel = p.id;
    if (!this._multi) { this.placing = null; this.hint.hidden = true; this._palette(); }
  }

  duplicate() {
    const p = this.sel && this.piece(this.sel);
    if (!p) return;
    const q = { ...structuredClone(p), id: uid(), x: r4(p.x + 0.1), z: r4(p.z + 0.1) };
    this.change((d) => d.pieces.push(q));
    this.sel = q.id;
  }
  remove() {
    if (!this.sel) return;
    const id = this.sel;
    this.sel = null;
    this.change((d) => { d.pieces = d.pieces.filter(p => p.id !== id); });
  }
  turn(deg) {
    const p = this.sel && this.piece(this.sel);
    if (!p) return;
    this.change(() => { p.rot = (((p.rot || 0) + deg) % 360 + 360) % 360; });
  }

  save(silent = false) {
    if (!this.doc.name?.trim()) this.doc.name = t('ae_untitled');
    saveArenaDoc(this.doc);
    localStorage.setItem('rf:arena-last', this.doc.id);
    this.dirty = false;
    if (!silent) toast(t('saved'), 'ok');
    this._topbar();
  }

  async test() {
    this.save(true);
    localStorage.setItem('rf:comp', 'custom:' + this.doc.id);
    location.hash = '#/program';
  }

  async publish() {
    if (!this.app.user) { toast(t('ae_need_account'), 'error'); this.app.signIn?.('signin'); return; }
    this.save(true);
    try {
      const store = await import('../cloud/store.js');
      await store.publishArena(this.doc);
      toast(t('ae_published'), 'ok');
    } catch (e) { toast(String(e?.message || e).includes('too_big') ? t('ae_too_big') : t('err_offline'), 'error'); }
  }

  async openMenu() {
    const mine = listArenas();
    let close;
    const shared = el('div', { class: 'ae-list' }, el('p', { class: 'muted' }, t('loading')));
    let unsub = () => {};
    import('../cloud/store.js').then((store) => {
      unsub = store.watchArenas((items) => {
        shared.replaceChildren(...(items.length ? items.map(x => el('div', { class: 'ae-row' },
          ic('stadium'), el('div', {}, el('b', {}, x.doc.name), el('p', { class: 'muted small' }, `${t('rules_' + x.doc.rules)} · ${t('by')} ${x.author || '?'}`)),
          el('button', { class: 'btn small', onclick: () => {
            const copy = structuredClone(x.doc); if (!x.mine) copy.id = uid() + uid();
            saveArenaDoc(copy); close(); location.hash = '#/arenas/' + copy.id;
          } }, ic('download'), x.mine ? t('open') : t('ae_copy')),
          x.mine ? el('button', { class: 'icon-btn small', title: t('ae_unpublish'), onclick: async () => { await store.unpublishArena(x.doc.id); toast(t('ae_unpublished')); } }, ic('cloud_off')) : '')) : [el('p', { class: 'muted' }, t('ae_no_shared'))]));
      });
    }).catch(() => shared.replaceChildren(el('p', { class: 'muted' }, t('err_offline'))));
    const body = el('div', { class: 'ae-menu' },
      el('h4', {}, ic('add'), t('ae_new_from')),
      el('div', { class: 'ae-templates' }, ...ARENA_TEMPLATES.map(tp => el('button', { class: 'btn', onclick: () => { close(); this.doc = tp.doc(); this.doc.name = L(tp.name); this.hist = []; this.fut = []; this.sel = null; this.dirty = true; this.renderAll(); this._fit(); history.replaceState(null, '', '#/arenas/new'); } }, ic('stadium'), L(tp.name)))),
      el('h4', {}, ic('content_copy'), t('ae_copy_comp')),
      el('p', { class: 'muted small' }, t('ae_copy_comp_help')),
      el('div', { class: 'ae-templates' }, ...COMPETITIONS.filter(c => c.id !== 'free').flatMap((c) => {
        const comp = getCompetition(c.id);
        return Array.from({ length: comp.arenaCount }, (_, i) => el('button', { class: 'btn small', onclick: () => {
          close();
          const a = getArena(arenaVariant(comp.arena, i + 1));
          this.doc = arenaToDoc(a, `${L(c.name)} ${i + 1}`);
          this.hist = []; this.fut = []; this.sel = null; this.dirty = true; this.renderAll(); this._fit();
          history.replaceState(null, '', '#/arenas/new');
          toast(t('ae_copied'), 'ok');
        } }, ic('stadium'), `${L(c.name)} ${comp.arenaCount > 1 ? i + 1 : ''}`.trim()));
      })),
      el('h4', {}, ic('folder'), t('ae_my_arenas')),
      el('div', { class: 'ae-list' }, ...(mine.length ? mine.map(a => el('div', { class: 'ae-row' + (a.id === this.doc.id ? ' sel' : '') },
        ic('stadium'), el('div', {}, el('b', {}, a.name), el('p', { class: 'muted small' }, `${t('rules_' + a.rules)} · ${a.pieces.length} ${t('ae_pieces')}`)),
        el('a', { class: 'btn small', href: '#/arenas/' + a.id, onclick: () => close() }, ic('edit'), t('open')),
        el('button', { class: 'icon-btn small', title: t('delete'), onclick: async () => { if (await confirmDialog(t('ae_delete_q', { name: a.name }))) { deleteArenaDoc(a.id); close(); this.openMenu(); } } }, ic('delete')))) : [el('p', { class: 'muted' }, t('ae_none'))])),
      el('h4', {}, ic('public'), t('ae_shared')), shared,
      el('div', { class: 'row-btns' },
        el('button', { class: 'btn', onclick: async () => { const txt = await readFileText('.json'); if (!txt) return; try { const d = JSON.parse(txt); if (!Array.isArray(d.pieces)) throw 0; d.id = uid() + uid(); saveArenaDoc(d); close(); location.hash = '#/arenas/' + d.id; } catch { toast(t('bad_file'), 'error'); } } }, ic('upload_file'), t('import_file'))));
    const p = modal(t('ae_arenas'), body, [{ label: t('close'), value: null, cls: 'primary' }]);
    // closing through the dialog's own button also ends the dialog's promise
    close = () => { unsub(); const b = [...document.querySelectorAll('.modal-back')].pop(); b?.querySelector('header .icon-btn')?.click(); };
    await p;
    unsub();
  }

  // The border becomes four wall pieces that can be moved, resized or deleted one by one.
  splitBorder() {
    this.change((d) => {
      const [W, D] = d.size, h = Number(d.border?.h) || 0.1, color = d.border?.color || '#9aa4b2';
      for (const w of borderWalls(W, D, h, color)) {
        d.pieces.push({ id: uid(), kind: 'raw_wall', x: w.pos[0], z: w.pos[2], rot: 0, p: { w: w.size[0], h: w.size[1], d: w.size[2], y: w.pos[1], color } });
      }
      d.border = { ...(d.border || {}), on: false };
    });
    toast(t('ae_border_split'), 'ok');
  }

  // Rescue Line / OBR: which 2026 rules, and the points the teacher can change.
  _scoringUi() {
    const doc = this.doc;
    const prof = el('select', { class: 'select', onchange: (e) => this.change((d) => { d.profile = e.target.value; d.scoring = null; }, { rebuild: false }) },
      el('option', { value: 'obr' }, 'OBR 2026'), el('option', { value: 'rcj' }, 'RoboCup Junior 2026'));
    prof.value = doc.profile === 'rcj' ? 'rcj' : 'obr';
    const base = RESCUE_2026[prof.value];
    const cur = { ...base, ...(doc.scoring || {}), hazards: { ...base.hazards, ...(doc.scoring?.hazards || {}) } };
    const save = (fn) => this.change((d) => { const sc = structuredClone(d.scoring || { hazards: {} }); sc.hazards = sc.hazards || {}; fn(sc); d.scoring = sc; }, { rebuild: false });
    const num = (v, fn, step = 1) => { const i = el('input', { class: 'input', type: 'number', step, value: v }); i.onchange = () => { const n = Number(i.value); if (Number.isFinite(n)) save((sc) => fn(sc, n)); }; return i; };
    const rows = HAZARDS.map(h => el('label', { class: 'field compact' }, el('span', {}, t('ch_' + h)), num(cur.hazards[h], (sc, n) => { sc.hazards[h] = n; })));
    return el('div', { class: 'ae-scoring' },
      el('h4', {}, ic('scoreboard'), t('ae_scoring')),
      el('label', { class: 'field' }, el('span', {}, t('ae_profile')), prof),
      el('div', { class: 'grid2' },
        el('label', { class: 'field compact' }, el('span', {}, t('ae_tile_points')), (() => { const i = el('input', { class: 'input', value: cur.tile.join(' / ') }); i.onchange = () => { const v = i.value.split(/[^0-9.]+/).filter(Boolean).map(Number).slice(0, 6); if (v.length) save((sc) => { sc.tile = v; }); }; return i; })()),
        el('label', { class: 'field compact' }, el('span', {}, t('ae_exit_bonus')), num(cur.exit, (sc, n) => { sc.exit = n; })),
        ...rows,
        el('label', { class: 'field compact' }, el('span', {}, t('ae_mult_alive')), num(cur.alive, (sc, n) => { sc.alive = n; }, 0.05)),
        el('label', { class: 'field compact' }, el('span', {}, t('ae_mult_dead')), num(cur.dead, (sc, n) => { sc.dead = n; }, 0.05))),
      el('button', { class: 'btn small', onclick: () => this.change((d) => { d.scoring = null; }) }, ic('restart_alt'), t('ae_points_reset')),
      el('p', { class: 'muted small' }, t('ae_scoring_help')));
  }

  // ---------- panels ----------
  renderAll() { this._topbar(); this._palette(); this.rebuild(); }

  _topbar() {
    const name = el('input', { class: 'input ae-name', value: this.doc.name || '', placeholder: t('ae_untitled'), onchange: (e) => this.change((d) => { d.name = e.target.value.slice(0, 60); }, { rebuild: false }) });
    this.top.replaceChildren(
      el('h2', {}, ic('stadium'), t('ae_title')), name,
      el('span', { class: 'grow' }),
      el('button', { class: 'btn', onclick: () => this.openMenu() }, ic('folder_open'), t('ae_arenas')),
      el('button', { class: 'btn', onclick: () => this.save() }, ic('save'), t('save')),
      el('button', { class: 'btn', onclick: () => downloadJson(`${(this.doc.name || 'arena').replace(/[^\w-]+/g, '_')}.arena.json`, this.doc) }, ic('download'), t('export_file')),
      el('button', { class: 'btn', onclick: () => this.publish(), title: t('ae_publish_tip') }, ic('public'), t('ae_publish')),
      el('button', { class: 'btn primary', onclick: () => this.test() }, ic('play_arrow'), t('ae_test')));
  }

  _palette() {
    const q = this.query.trim().toLowerCase();
    const list = PIECES.filter(d => (q ? (L(d.name) + ' ' + d.kind + ' ' + L(CATEGORIES.find(c => c.id === d.cat).name)).toLowerCase().includes(q) : d.cat === this.cat));
    const search = el('input', { class: 'input', type: 'search', placeholder: t('ae_search'), value: this.query, oninput: (e) => { this.query = e.target.value; this._palette(); const s = this.left.querySelector('input[type=search]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); } });
    this.left.replaceChildren(
      el('h3', {}, ic('category'), t('ae_library'), el('span', { class: 'muted small' }, ` (${PIECES.length})`)),
      search,
      el('div', { class: 'ae-cats' }, ...CATEGORIES.map(c => el('button', { class: 'chip-btn' + (c.id === this.cat && !q ? ' on' : ''), onclick: () => { this.cat = c.id; this.query = ''; this._palette(); } }, ic(c.icon), L(c.name)))),
      el('div', { class: 'palette ae-palette' }, ...list.map(d => el('button', { class: 'tile' + (this.placing === d.kind ? ' on' : ''), title: L(d.name), onclick: () => this.startPlacing(d.kind) }, ic(d.icon), el('span', {}, L(d.name))))),
      el('p', { class: 'muted small' }, t('ae_palette_help')));
  }

  _side() {
    const issues = arenaIssues(this.doc, this.arena || compileArena(this.doc));
    const issueBox = issues.length ? el('div', { class: 'notice warn small' }, ic('warning'), issues.map(k => t('ae_issue_' + k)).join(' ')) : '';
    const p = this.sel && this.piece(this.sel);
    if (!p) return this.right.replaceChildren(this._settings(), issueBox);
    const d = PIECE[p.kind], vals = pieceParams(p);
    const setP = (k, v) => this.change(() => { p.p = { ...(p.p || {}), [k]: v }; });
    const fields = d.edit.map(([k, kind]) => {
      const label = t('ae_p_' + k);
      if (kind === 'color') return field(label, colorPick(vals[k], (v) => setP(k, v)));
      if (kind === 'bool') { const c = el('input', { type: 'checkbox' }); c.checked = !!vals[k]; c.onchange = () => setP(k, c.checked); return el('label', { class: 'check' }, c, label); }
      if (kind.startsWith('select:')) {
        const s = el('select', { class: 'select' }, ...kind.slice(7).split(',').map(o => el('option', { value: o }, t('ae_o_' + o))));
        s.value = String(vals[k]); s.onchange = () => setP(k, s.value); return field(label, s);
      }
      const cm = kind === 'cm';
      const i = el('input', { class: 'input', type: 'number', step: cm ? 0.5 : kind === 'num' ? 0.01 : 1, value: cm ? Math.round(vals[k] * 1000) / 10 : vals[k] });
      i.onchange = () => { const n = Number(i.value); if (!Number.isFinite(n)) return; setP(k, cm ? Math.max(0.002, n / 100) : kind === 'int' ? Math.round(n) : n); };
      return field(label + (cm ? ' (cm)' : kind === 'deg' ? ' (°)' : ''), i);
    });
    const num = (v, fn) => { const i = el('input', { class: 'input', type: 'number', step: 0.5, value: Math.round(v * 1000) / 10 }); i.onchange = () => fn(Number(i.value) / 100); return i; };
    const rot = el('input', { class: 'input', type: 'number', step: 15, value: p.rot || 0, onchange: (e) => this.change(() => { p.rot = ((Number(e.target.value) % 360) + 360) % 360; }) });
    this.right.replaceChildren(
      el('h3', {}, ic(d.icon), L(d.name)),
      el('p', { class: 'muted small' }, L(CATEGORIES.find(c => c.id === d.cat).name)),
      field(t('ae_position'), el('div', { class: 'vec two' }, num(p.x, (v) => this.change(() => { p.x = r4(v); })), num(p.z, (v) => this.change(() => { p.z = r4(v); })))),
      field(t('ae_rot'), rot),
      ...fields,
      el('div', { class: 'row-btns' },
        el('button', { class: 'btn small', onclick: () => this.duplicate() }, ic('content_copy'), t('duplicate')),
        el('button', { class: 'btn small danger', onclick: () => this.remove() }, ic('delete'), t('delete'))),
      issueBox);
  }

  _settings() {
    const doc = this.doc;
    const rules = el('select', { class: 'select', onchange: (e) => this.change((d) => { d.rules = e.target.value; if (['sumo', 'combat'].includes(d.rules)) d.robots = 2; }) },
      ...RULE_TYPES.map(r => el('option', { value: r }, t('rules_' + r))));
    rules.value = doc.rules;
    const size = (i) => { const n = el('input', { class: 'input', type: 'number', step: 10, min: 30, max: MAX_SIZE * 100, value: Math.round(doc.size[i] * 100) }); n.onchange = () => { this.change((d) => { d.size[i] = Math.max(0.3, Math.min(MAX_SIZE, Number(n.value) / 100)); }); this._fit(); }; return n; };
    const border = el('input', { type: 'checkbox' }); border.checked = !!doc.border?.on;
    border.onchange = () => this.change((d) => { d.border = { h: 0.1, color: '#9aa4b2', ...(d.border || {}), on: border.checked }; });
    const dur = el('input', { class: 'input', type: 'number', step: 10, min: 0, value: doc.duration || 0, onchange: (e) => this.change((d) => { d.duration = Math.max(0, Number(e.target.value) || 0); }, { rebuild: false }) });
    const robots = el('select', { class: 'select', disabled: ['sumo', 'combat'].includes(doc.rules), onchange: (e) => this.change((d) => { d.robots = Number(e.target.value); }) }, el('option', { value: 1 }, '1'), el('option', { value: 2 }, '2'));
    robots.value = String(['sumo', 'combat'].includes(doc.rules) ? 2 : doc.robots || 1);
    const desc = el('textarea', { class: 'input', rows: 3, placeholder: t('ae_desc_ph'), onchange: (e) => this.change((d) => { d.description = e.target.value.slice(0, 400); }, { rebuild: false }) });
    desc.value = doc.description || '';
    return el('div', {},
      el('h3', {}, ic('tune'), t('ae_settings')),
      field(t('ae_rules'), rules),
      el('p', { class: 'muted small' }, t('ae_rules_' + doc.rules)),
      field(t('ae_size'), el('div', { class: 'vec two' }, size(0), size(1))),
      field(t('ae_floor_color'), colorPick(doc.base || '#e6e9ee', (v) => this.change((d) => { d.base = v; }))),
      el('div', { class: 'row-btns' }, el('label', { class: 'check' }, border, t('ae_border')),
        doc.border?.on ? el('button', { class: 'btn small', title: t('ae_split_border_tip'), onclick: () => this.splitBorder() }, ic('call_split'), t('ae_split_border')) : ''),
      doc.rules === 'rescue_line' ? this._scoringUi() : '',
      field(t('ae_duration'), dur),
      field(t('ae_robots'), robots),
      field(t('ae_description'), desc),
      el('p', { class: 'muted small' }, t('ae_help')),
      el('div', { class: 'kv' }, el('span', {}, t('ae_pieces_count')), el('b', {}, String(doc.pieces.length))));
  }
}

function tool(icon, title, fn) { const b = el('button', { class: 'icon-btn', title }); b.append(ic(icon)); b.onclick = () => fn(b); return b; }
function field(label, control) { return el('label', { class: 'field' }, el('span', {}, label), control); }
function colorPick(value, onChange) {
  const sw = Object.entries(ARENA_COLORS).slice(0, 14);
  const input = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#888888', onchange: (e) => onChange(e.target.value) });
  return el('div', { class: 'swatches' }, ...sw.map(([k, c]) => el('button', { type: 'button', class: 'sw' + (c === value ? ' on' : ''), title: k, style: `background:${c}`, onclick: () => onChange(c) })), input);
}
