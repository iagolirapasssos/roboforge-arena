// Live match broadcast over WebRTC (PeerJS). The computer that runs the match is the host;
// viewers open a link and receive the arena, the robots and 20 frames per second.
import { Peer } from 'peerjs';

const round = (v) => Math.round(v * 10000) / 10000;

// A stream key works like a YouTube stream key: it never changes during a tournament,
// so camera links pasted in OBS or opened for Kastel keep working match after match.
export async function streamPeerId(key) {
  const k = String(key).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('roboforge-stream/' + k)));
  return 'rfs-' + [...h.slice(0, 16)].map(x => x.toString(16).padStart(2, '0')).join('');
}

export function camLink(key, view, params = '') {
  const u = new URL(location.href);
  u.search = ''; u.hash = '#/cam/' + String(key).replace(/[^A-Za-z0-9]/g, '') + '/' + view + (params ? '?' + params : '');
  return u.toString();
}

export function liveLink(peerId) {
  const u = new URL(location.href);
  u.search = ''; u.hash = '#/watch/' + encodeURIComponent(peerId);
  return u.toString();
}

export class LiveHost {
  constructor({ title = '', onViewers, id = null } = {}) {
    this.title = title;
    this.fixedId = id;
    this.onViewers = onViewers || (() => {});
    this.viewers = new Set();
    this.setupMsg = null;
    this.last = null;
  }
  open() {
    // a fixed id (from a stream key) may still be held for a few seconds by the last session
    const tryOpen = (attempt) => new Promise((resolve, reject) => {
      const id = this.fixedId || 'rfl-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      const peer = new Peer(id, { debug: 0 });
      peer.on('open', (pid) => { this.peer = peer; this.id = pid; resolve(pid); });
      peer.on('error', (e) => {
        if (this.id) return;
        peer.destroy();
        if (e?.type === 'unavailable-id' && attempt < 10) setTimeout(() => tryOpen(attempt + 1).then(resolve, reject), 3000);
        else reject(e);
      });
      peer.on('connection', (c) => {
        c.on('open', () => {
          this.viewers.add(c);
          this.onViewers(this.viewers.size);
          if (this.setupMsg) { c.send(this.setupMsg); if (this.last) c.send(this.last); }
          else if (this.idleMsg) c.send(this.idleMsg);
        });
        c.on('close', () => { this.viewers.delete(c); this.onViewers(this.viewers.size); });
        c.on('error', () => { this.viewers.delete(c); this.onViewers(this.viewers.size); });
      });
      peer.on('disconnected', () => { if (!this.closed) setTimeout(() => peer.reconnect(), 1500); });
    });
    return tryOpen(0);
  }
  /** Between matches: viewers and cameras show a waiting screen. */
  idle(extra = {}) {
    this.setupMsg = null; this.last = null;
    this.idleMsg = { t: 'idle', title: this.title, ...extra };
    this._send(this.idleMsg);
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
  constructor(peerId, { onSetup, onFrame, onInfo, onIdle, onStatus }) {
    this.peerId = peerId;
    this.cb = { onSetup, onFrame, onInfo, onIdle, onStatus: onStatus || (() => {}) };
  }
  open() {
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', () => this._connect());
    this.peer.on('error', (e) => {
      this.cb.onStatus(e?.type === 'peer-unavailable' ? 'not_found' : 'error');
      if (e?.type === 'peer-unavailable' && !this.closed) setTimeout(() => this._connect(), 5000);
    });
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
      else if (m?.t === 'idle') this.cb.onIdle?.(m);
    });
    c.on('close', () => { if (this.conn !== c) return; this.cb.onStatus('ended'); if (!this.closed) setTimeout(() => this._connect(), 3000); });
  }
  close() { this.closed = true; this.peer?.destroy(); }
}
