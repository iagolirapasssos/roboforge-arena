// Phone as a remote control / remote sensor. The computer that runs the simulation shows
// a 6-digit code; the phone opens the remote page (in the browser or inside an app made
// with CapForge Studio) and sends joystick, tilt, buttons and values about 20 times per
// second, directly between the two devices (WebRTC through PeerJS).
import { Peer } from 'peerjs';

const ID = (code) => 'rfr-' + String(code).replace(/\D/g, '');
export const EMPTY = { on: false, x: 0, y: 0, b: {}, v: {} };

export function remoteLink(code) {
  const u = new URL(location.href);
  u.search = ''; u.hash = '#/remote/' + code;
  return u.toString();
}

export class RemoteHost {
  constructor({ onChange } = {}) {
    this.onChange = onChange || (() => {});
    this.state = { ...EMPTY };
    this.conns = new Set();
  }
  open() {
    const tryOpen = (n) => new Promise((resolve, reject) => {
      const code = String(100000 + Math.floor(Math.random() * 900000));
      const peer = new Peer(ID(code), { debug: 0 });
      peer.on('open', () => { this.peer = peer; this.code = code; resolve(code); });
      peer.on('error', (e) => {
        if (this.code) return;
        peer.destroy();
        if (e?.type === 'unavailable-id' && n < 5) tryOpen(n + 1).then(resolve, reject); else reject(e);
      });
      peer.on('connection', (c) => {
        c.on('open', () => { this.conns.add(c); c.send({ t: 'hello' }); });
        c.on('data', (m) => this._data(m));
        const drop = () => { this.conns.delete(c); if (!this.conns.size) { this.state = { ...EMPTY }; this.onChange(this.state); } };
        c.on('close', drop); c.on('error', drop);
      });
      peer.on('disconnected', () => { if (!this.closed) setTimeout(() => peer.reconnect(), 1500); });
    });
    return tryOpen(0);
  }
  _data(m) {
    if (!m || m.t !== 's') return;
    const clamp = (v) => Math.max(-100, Math.min(100, Number(v) || 0));
    const b = {};
    for (const k of ['A', 'B', 'C', 'D']) b[k] = !!m.b?.[k];
    const v = {};
    if (m.v && typeof m.v === 'object') for (const [k, x] of Object.entries(m.v).slice(0, 24)) { const n = Number(x); if (Number.isFinite(n)) v[String(k).slice(0, 24)] = n; }
    this.state = { on: true, x: clamp(m.x), y: clamp(m.y), b, v, name: String(m.name || '').slice(0, 30) };
    this.onChange(this.state);
  }
  /** Lets the phone vibrate or show a message (e.g. when the robot sees something). */
  send(msg) { for (const c of this.conns) if (c.open) c.send({ t: 'msg', ...msg }); }
  close() { this.closed = true; for (const c of this.conns) c.close(); this.peer?.destroy(); }
}

export class RemoteClient {
  constructor({ onStatus, onMessage } = {}) {
    this.onStatus = onStatus || (() => {});
    this.onMessage = onMessage || (() => {});
  }
  connect(code) {
    this.close();
    this.closed = false;
    this.onStatus('connecting');
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', () => {
      const c = this.peer.connect(ID(code), { reliable: false });
      this.conn = c;
      c.on('open', () => this.onStatus('connected'));
      c.on('data', (m) => { if (m?.t === 'msg') this.onMessage(m); });
      c.on('close', () => { if (this.conn === c) this.onStatus('closed'); });
    });
    this.peer.on('error', (e) => this.onStatus(e?.type === 'peer-unavailable' ? 'not_found' : 'error'));
  }
  send(state) { if (this.conn?.open) this.conn.send({ t: 's', ...state }); }
  close() { this.closed = true; try { this.conn?.close(); } catch { /* */ } this.peer?.destroy(); this.conn = null; this.peer = null; }
}
