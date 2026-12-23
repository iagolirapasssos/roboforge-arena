// Camera output for live production (OBS "Browser" source, or a tab shared in Kastel).
// Opens with the teacher's stream key and one angle; it has no buttons or menus, only
// the arena and, unless ?hud=0, a small scoreboard. The "scoreboard" view is a
// transparent overlay to put on top of other scenes.
import * as THREE from 'three';
import { Viewport } from '../render/viewport.js';
import { SimScene } from '../render/simscene.js';
import { LiveViewer, streamPeerId } from '../net/live.js';
import { fmtTime } from './arenarun.js';
import { t, getLang } from '../i18n.js';
import { el, ic } from '../ui/dom.js';

const DIRECTOR = ['wide', 'robot1', 'top', 'robot2', 'side', 'orbit'];

export class CamView {
  constructor(root) { this.root = root; root.className = 'view cam'; }

  async open(arg) {
    this.close();
    const [path, query = ''] = String(arg).split('?');
    const [key, view = 'program'] = path.split('/');
    const params = new URLSearchParams(query);
    this.view = view;
    this.hud = params.get('hud') !== '0';
    document.body.classList.add('bare');
    document.body.classList.toggle('transparent', view === 'scoreboard');
    const board = el('div', { class: 'cam-board' + (view === 'scoreboard' ? ' big' : ''), hidden: true });
    const wait = el('div', { class: 'cam-wait' }, el('img', { src: './icons/icon.svg', alt: '' }), el('b', {}, 'RoboForge Arena'), el('span', {}, t('cam_waiting')));
    const banner = el('div', { class: 'cam-banner', hidden: true });
    if (view === 'scoreboard') {
      this.root.replaceChildren(board, banner);
      wait.hidden = true;
    } else {
      this.stage = el('div', { class: 'cam-stage' });
      this.root.replaceChildren(this.stage, board, banner, wait);
      this.vp = new Viewport(this.stage, { background: '#0b0e15' });
      this.vp.controls.enabled = false;
      this.vp.controls.enableDamping = false;
      this.scene = new SimScene(this.vp);
      this.vp.onFrame.push((dt) => { this.scene.update(dt); this._camera(dt); });
    }
    let robots = [], compName = '', title = '', wins = null;
    const drawBoard = (st) => {
      board.hidden = !(this.hud || view === 'scoreboard') || !robots.length;
      board.replaceChildren(
        el('div', { class: 'cb-head' }, el('span', {}, title || compName), st ? el('span', { class: 'clock' }, ic('timer'), fmtTime(st.timeLeft ?? st.t)) : ''),
        ...robots.map((r, i) => el('div', { class: 'cb-row' }, el('span', { class: 'dot', style: `background:${r.color}` }), el('span', { class: 'cb-name' }, r.name),
          wins ? el('span', { class: 'cb-wins' }, String(wins[i] ?? 0)) : '', el('b', {}, String(st?.scores?.[i] ?? 0)))));
    };
    const peerId = await streamPeerId(key);
    this.viewer = new LiveViewer(peerId, {
      onStatus: () => {},
      onIdle: (m) => {
        robots = []; wins = null;
        board.hidden = true; banner.hidden = true;
        wait.hidden = view === 'scoreboard';
        wait.lastChild.textContent = m.tournament ? `${m.tournament} · ${t('cam_next')}` : t('cam_waiting');
        this.scene?.clear();
      },
      onSetup: (m) => {
        robots = m.setup.robots;
        compName = m.setup.comp?.name?.[getLang()] || m.setup.comp?.name?.en || '';
        title = m.title || compName;
        wins = m.wins || null;
        wait.hidden = true; banner.hidden = true;
        if (this.scene) { this.scene.load(m.setup); this._sizes(); this._shotAt = 0; }
        drawBoard(null);
      },
      onInfo: (m) => { if (m.wins) wins = m.wins; },
      onFrame: (tf, st) => {
        this.scene?.pushFrame(tf);
        if (!st) return;
        drawBoard(st);
        if (st.state === 'finished') {
          banner.replaceChildren(el('h2', {}, st.winner != null && robots.length > 1 ? t('winner_is', { name: robots[st.winner]?.name }) : t('finished')));
          banner.hidden = false;
        } else banner.hidden = true;
      }
    });
    this.viewer.open();
  }

  _sizes() {
    const a = this.scene.arena;
    this.W = a.size[0]; this.D = a.size[1] ?? a.size[0];
    this.R = Math.max(this.W, this.D);
    this.t = 0;
  }

  _robot(i) {
    const ci = this.scene.chassisIndex?.[i];
    const n = ci >= 0 ? this.scene.nodes[ci] : null;
    return n || null;
  }

  // Places the camera for the chosen angle every frame.
  _camera(dt) {
    if (!this.scene?.arena) return;
    const cam = this.vp.camera, tgt = this.vp.controls.target;
    this.t += dt;
    let view = this.view;
    if (view === 'program') {
      // simple director: change angle every 7 seconds
      const list = DIRECTOR.filter(v => v !== 'robot2' || this.scene.chassisIndex.length > 1);
      view = list[Math.floor(this.t / 7) % list.length];
      if (view !== this._lastView) { this._lastView = view; this._cut = true; }
    }
    const R = this.R, set = (p, l, k) => {
      const want = new THREE.Vector3(...p), look = new THREE.Vector3(...l);
      if (this._cut || k >= 1) { cam.position.copy(want); tgt.copy(look); this._cut = false; }
      else { cam.position.lerp(want, k); tgt.lerp(look, k); }
      cam.lookAt(tgt);
    };
    const smooth = Math.min(1, dt * 4);
    // name tags would cover the lens of an on-board camera
    const onboard = view === 'robot1' || view === 'robot2';
    for (const l of this.scene.labels || []) l.visible = !onboard;
    if (view === 'wide') set([this.W * 0.55, R * 0.6, this.D * 0.85], [0, 0, 0], smooth);
    else if (view === 'top') set([0, R * 1.25, 0.001], [0, 0, 0], smooth);
    else if (view === 'side') set([0, R * 0.22, this.D * 0.95], [0, 0.02, 0], smooth);
    else if (view === 'orbit') {
      const a = this.t * 0.18;
      set([Math.sin(a) * R * 0.85, R * 0.5, Math.cos(a) * R * 0.85], [0, 0, 0], 1);
    } else if (view === 'robot1' || view === 'robot2') {
      const n = this._robot(view === 'robot1' ? 0 : 1);
      if (!n) { set([this.W * 0.55, R * 0.6, this.D * 0.85], [0, 0, 0], smooth); return; }
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(n.quaternion); fwd.y = 0;
      if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
      fwd.normalize();
      const p = n.position;
      const back = Math.max(0.28, R * 0.18);
      set([p.x - fwd.x * back, p.y + back * 0.55, p.z - fwd.z * back], [p.x + fwd.x * 0.15, p.y + 0.02, p.z + fwd.z * 0.15], Math.min(1, dt * 6));
    }
  }

  close() {
    this.viewer?.close(); this.vp?.dispose();
    this.viewer = null; this.vp = null; this.scene = null;
    document.body.classList.remove('bare', 'transparent');
  }
}
