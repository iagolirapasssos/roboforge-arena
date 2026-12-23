// Live match broadcast over WebRTC (PeerJS). The computer that runs the match is the host;
// viewers open a link and receive the arena, the robots and 20 frames per second.
import { Peer } from 'peerjs';

const round = (v) => Math.round(v * 10000) / 10000;

export function liveLink(peerId) {
  const u = new URL(location.href);
  u.search = ''; u.hash = '#/watch/' + encodeURIComponent(peerId);
  return u.toString();
}

export class LiveHost {
  constructor({ title = '', onViewers } = {}) {
    this.title = title;
    this.onViewers = onViewers || (() => {});
    this.viewers = new Set();
    this.setupMsg = null;
    this.last = null;
  }
  open() {
    return new Promise((resolve, reject) => {
      const id = 'rfl-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      this.peer = new Peer(id, { debug: 0 });
      this.peer.on('open', (pid) => { this.id = pid; resolve(pid); });
      this.peer.on('error', (e) => { if (!this.id) reject(e); });
      this.peer.on('connection', (c) => {
        c.on('open', () => {
          this.viewers.add(c);
          this.onViewers(this.viewers.size);
          if (this.setupMsg) c.send(this.setupMsg);
          if (this.last) c.send(this.last);
        });
        c.on('close', () => { this.viewers.delete(c); this.onViewers(this.viewers.size); });
        c.on('error', () => { this.viewers.delete(c); this.onViewers(this.viewers.size); });
      });
      this.peer.on('disconnected', () => { if (!this.closed) setTimeout(() => this.peer?.reconnect(), 1500); });
    });
  }
  setup(setup, extra = {}) {
    // designs may hold big 3D models; viewers get them once
    this.setupMsg = { t: 'setup', title: this.title, ...extra, setup: { arena: setup.arena, comp: { id: setup.comp.id, name: setup.comp.name, arena: setup.comp.arena }, robots: setup.robots, keys: setup.keys } };
    this._send(this.setupMsg);
  }
  frame(tf, st) {
    if (!tf) return;
    const msg = {
      t: 'frame', tf: Array.from(tf, round),
      st: st ? { state: st.state, winner: st.winner, reason: st.reason, scores: st.scores, progress: st.progress, notes: st.notes, t: st.t, timeLeft: st.timeLeft } : null
    };
    this.last = msg;
    this._send(msg);
  }
  info(extra) { this._send({ t: 'info', ...extra }); if (this.setupMsg) Object.assign(this.setupMsg, extra); }
  _send(m) { for (const c of this.viewers) if (c.open) { try { c.send(m); } catch { /* viewer gone */ } } }
  close() { this.closed = true; for (const c of this.viewers) c.close(); this.peer?.destroy(); }
}

export class LiveViewer {
  constructor(peerId, { onSetup, onFrame, onInfo, onStatus }) {
    this.peerId = peerId;
    this.cb = { onSetup, onFrame, onInfo, onStatus: onStatus || (() => {}) };
  }
  open() {
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', () => this._connect());
    this.peer.on('error', (e) => this.cb.onStatus(e?.type === 'peer-unavailable' ? 'not_found' : 'error'));
  }
  _connect() {
    this.cb.onStatus('connecting');
    const c = this.peer.connect(this.peerId, { reliable: true });
    this.conn = c;
    c.on('open', () => this.cb.onStatus('connected'));
    c.on('data', (m) => {
      if (m?.t === 'setup') this.cb.onSetup?.(m);
      else if (m?.t === 'frame') this.cb.onFrame?.(new Float32Array(m.tf), m.st);
      else if (m?.t === 'info') this.cb.onInfo?.(m);
    });
    c.on('close', () => { this.cb.onStatus('ended'); if (!this.closed) setTimeout(() => this._connect(), 3000); });
  }
  close() { this.closed = true; this.peer?.destroy(); }
}
