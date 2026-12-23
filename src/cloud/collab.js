// Live team editing of one project.
// - Teammates online are connected directly (WebRTC through PeerJS) and exchange Yjs
//   updates and cursors instantly.
// - Who is online is announced with short encrypted relay messages signed by the team key.
// - The project is saved, encrypted, on the Nostr relays every few seconds by one member
//   (the "leader"). If direct connections fail, edits also travel through the relays.
import * as Y from 'yjs';
import { Awareness, encodeAwarenessUpdate, applyAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { Peer } from 'peerjs';
import * as store from './store.js';
import { toB64, fromB64 } from '../project.js';

const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#20c997', '#f06595'];
const SAVE_MS = 8000;
const HEARTBEAT_MS = 20000;

export class CloudSync {
  constructor(project, { pid, user, onPeers, onStatus }) {
    this.project = project;
    this.doc = project.doc;
    this.pid = pid;
    this.user = user;
    this.onPeers = onPeers || (() => {});
    this.onStatus = onStatus || (() => {});
    this.awareness = new Awareness(this.doc);
    const color = COLORS[Math.abs(hash(user.uid)) % COLORS.length];
    this.awareness.setLocalStateField('user', { name: user.displayName || 'Student', color, colorLight: color + '33', uid: user.uid });
    this.conns = new Map();
    this.dirty = false;
    this.closed = false;
    project.local = false;
  }

  async open() {
    const saved = await store.loadProject(this.pid);
    if (saved) { Y.applyUpdate(this.doc, saved.state, 'remote'); this.lastHash = saved.h; }
    this._onUpdate = (u, origin) => {
      if (origin === 'remote') return;
      this.dirty = true;
      const msg = { t: 'up', u: toB64(u) };
      for (const c of this.conns.values()) if (c.open) c.send(msg);
      if (this._needsRelay()) this._relayQueue.push(u), this._flushRelay();
    };
    this._relayQueue = [];
    this.doc.on('update', this._onUpdate);
    this._onAw = ({ added, updated, removed }, origin) => {
      if (origin === 'remote') return;
      const ids = added.concat(updated, removed);
      const msg = { t: 'aw', u: toB64(encodeAwarenessUpdate(this.awareness, ids)) };
      for (const c of this.conns.values()) if (c.open) c.send(msg);
    };
    this.awareness.on('update', this._onAw);
    // saves by other members (and the fallback when peers can not connect)
    this.unsubDoc = store.watchProject(this.pid, (bytes, h) => { if (h !== this.lastHash) { this.lastHash = h; Y.applyUpdate(this.doc, bytes, 'remote'); } });
    this.present = [];
    this.unsubSignals = store.watchTeamSignals(this.pid, (type, m) => {
      if (m.peerId === this.peerId) return;
      if (type === 'presence') this._onPresence(m);
      else if (type === 'update' && m.u) { try { Y.applyUpdate(this.doc, fromB64(m.u), 'remote'); } catch { /* ignore */ } }
    });
    this.saveTimer = setInterval(() => this._maybeSave(), SAVE_MS);
    window.addEventListener('beforeunload', this._unload = () => { this._saveNow(true); this._sendPresence(true); });
    this._startPeer();
    this._heartbeat();
    return this;
  }

  _needsRelay() {
    const open = [...this.conns.values()].filter(c => c.open).length;
    return this.present.length > open;
  }

  _flushRelay() {
    if (this._relayTimer) return;
    this._relayTimer = setTimeout(() => {
      this._relayTimer = null;
      if (!this._relayQueue.length) return;
      const u = Y.mergeUpdates(this._relayQueue.splice(0));
      store.sendTeamSignal(this.pid, 'update', { peerId: this.peerId, u: toB64(u) }).catch(() => {});
    }, 400);
  }

  _startPeer() {
    const id = `rfa-${this.pid.slice(0, 20)}-${this.doc.clientID}`.replace(/[^A-Za-z0-9_-]/g, '');
    this.peerId = id;
    try {
      this.peer = new Peer(id, { debug: 0 });
    } catch { this.peer = null; return; }
    this.peer.on('open', () => { this.onStatus('online'); for (const p of this.present) if (!this.conns.has(p.peerId) && this.peerId < p.peerId) this._setupConn(this.peer.connect(p.peerId, { reliable: true })); this._sendPresence(); });
    this.peer.on('connection', (c) => this._setupConn(c));
    this.peer.on('error', (e) => { if (e?.type !== 'peer-unavailable') this.onStatus('degraded'); });
    this.peer.on('disconnected', () => { if (!this.closed) setTimeout(() => this.peer?.reconnect(), 2000); });
  }

  _sendPresence(leaving = false) {
    store.sendTeamSignal(this.pid, 'presence', { peerId: this.peerId, uid: this.user.uid, name: this.user.displayName || 'Student', at: Date.now(), leaving }).catch(() => {});
  }

  _heartbeat() {
    this._sendPresence();
    this.hb = setInterval(() => { this._sendPresence(); this._prune(); }, HEARTBEAT_MS);
  }

  _onPresence(p) {
    const others = this.present.filter(x => x.peerId !== p.peerId);
    if (!p.leaving) {
      const isNew = !this.present.some(x => x.peerId === p.peerId);
      others.push({ ...p, seen: Date.now() });
      if (isNew) this._sendPresence(); // answer so the newcomer sees us at once
    }
    this.present = others;
    this._prune();
    if (!p.leaving && this.peer?.open && !this.conns.has(p.peerId) && this.peerId < p.peerId) this._setupConn(this.peer.connect(p.peerId, { reliable: true }));
    this._peersChanged();
  }

  _prune() {
    const now = Date.now();
    this.present = this.present.filter(p => now - p.seen < HEARTBEAT_MS * 2.5);
  }

  _watchPresence() { /* presence arrives through watchTeamSignals */ }

  _setupConn(c) {
    if (!c) return;
    this.conns.set(c.peer, c);
    c.on('open', () => {
      c.send({ t: 'sv', sv: toB64(Y.encodeStateVector(this.doc)) });
      c.send({ t: 'aw', u: toB64(encodeAwarenessUpdate(this.awareness, [this.doc.clientID])) });
      this._peersChanged();
    });
    c.on('data', (m) => this._onData(c, m));
    const drop = () => {
      this.conns.delete(c.peer);
      const ids = [...this.awareness.getStates().keys()].filter(k => this.awareness.meta.get(k) && k !== this.doc.clientID && c.clientIds?.has(k));
      if (ids.length) removeAwarenessStates(this.awareness, ids, 'remote');
      this._peersChanged();
    };
    c.on('close', drop);
    c.on('error', drop);
  }

  _onData(c, m) {
    if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 'sv') c.send({ t: 'up', u: toB64(Y.encodeStateAsUpdate(this.doc, fromB64(m.sv))) });
      else if (m.t === 'up') Y.applyUpdate(this.doc, fromB64(m.u), 'remote');
      else if (m.t === 'aw') {
        const before = new Set(this.awareness.getStates().keys());
        applyAwarenessUpdate(this.awareness, fromB64(m.u), 'remote');
        c.clientIds ||= new Set();
        for (const k of this.awareness.getStates().keys()) if (!before.has(k)) c.clientIds.add(k);
        this._peersChanged();
      }
    } catch (e) { console.warn('sync message ignored', e); }
  }

  _peersChanged() {
    const users = [];
    this.awareness.getStates().forEach((s, id) => { if (id !== this.doc.clientID && s.user) users.push(s.user); });
    for (const p of this.present || []) if (!users.some(u => u.uid === p.uid)) users.push({ name: p.name, uid: p.uid, color: '#868e96', offline: true });
    this.onPeers(users);
  }

  // The member with the smallest peer id among those connected saves.
  _isLeader() {
    const open = [...this.conns.values()].filter(c => c.open).map(c => c.peer);
    return open.every(p => this.peerId < p);
  }

  _maybeSave() {
    if (!this.dirty) return;
    if (this._isLeader() || this._needsRelay()) this._saveNow();
  }

  _saveNow(force = false) {
    if (!this.dirty && !force) return;
    if (this.saving) { this.dirty = true; return; }
    const bytes = Y.encodeStateAsUpdate(this.doc);
    if (bytes.length > 6e6) { this.onStatus('too_big'); return; }
    this.dirty = false;
    this.saving = true;
    store.saveProject(this.pid, bytes)
      .then((h) => { this.lastHash = h; this.onStatus('saved'); })
      .catch((e) => { this.dirty = true; this.onStatus('save_failed'); console.warn(e); })
      .finally(() => { this.saving = false; });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this._saveNow(true);
    this._sendPresence(true);
    clearInterval(this.saveTimer); clearInterval(this.hb); clearTimeout(this._relayTimer);
    this.unsubDoc?.(); this.unsubSignals?.();
    this.doc.off('update', this._onUpdate);
    this.awareness.off('update', this._onAw);
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
    window.removeEventListener('beforeunload', this._unload);
    for (const c of this.conns.values()) c.close();
    this.peer?.destroy();
  }
}

function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
