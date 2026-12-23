// Live team editing of one project.
// - Teammates online are connected directly (WebRTC through PeerJS) and exchange Yjs
//   updates and cursors instantly.
// - The project state is saved in Firestore every few seconds by one member (the "leader"),
//   so the work is kept and members who come later get it. If direct connections fail,
//   every member saves and listens to Firestore, which is slower but still works.
import * as Y from 'yjs';
import { Awareness, encodeAwarenessUpdate, applyAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { Peer } from 'peerjs';
import { getDb, fs, projectRef } from './firebase.js';
import { toB64, fromB64 } from '../project.js';

const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#20c997', '#f06595'];
const SAVE_MS = 6000;
const HEARTBEAT_MS = 40000;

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
    this.awareness.setLocalStateField('user', { name: user.displayName || 'Aluno', color, colorLight: color + '33', uid: user.uid });
    this.conns = new Map();
    this.dirty = false;
    this.lastSavedB64 = '';
    this.closed = false;
    project.local = false;
  }

  async open() {
    const db = getDb();
    this.ref = projectRef(this.pid);
    const snap = await fs.getDoc(this.ref);
    if (!snap.exists()) throw new Error('project_not_found');
    const data = snap.data();
    if (data.state) { Y.applyUpdate(this.doc, fromB64(data.state), 'remote'); this.lastSavedB64 = data.state; }
    this.meta = data;
    // local changes
    this._onUpdate = (u, origin) => {
      if (origin === 'remote') return;
      this.dirty = true;
      const msg = { t: 'up', u: toB64(u) };
      for (const c of this.conns.values()) if (c.open) c.send(msg);
    };
    this.doc.on('update', this._onUpdate);
    this._onAw = ({ added, updated, removed }, origin) => {
      if (origin === 'remote') return;
      const ids = added.concat(updated, removed);
      const msg = { t: 'aw', u: toB64(encodeAwarenessUpdate(this.awareness, ids)) };
      for (const c of this.conns.values()) if (c.open) c.send(msg);
    };
    this.awareness.on('update', this._onAw);
    // remote saves (also the fallback channel when peers can not connect)
    this.unsubDoc = fs.onSnapshot(this.ref, (d) => {
      const st = d.data()?.state;
      if (st && st !== this.lastSavedB64) { this.lastSavedB64 = st; Y.applyUpdate(this.doc, fromB64(st), 'remote'); }
    });
    this.saveTimer = setInterval(() => this._maybeSave(), SAVE_MS);
    window.addEventListener('beforeunload', this._unload = () => { this._saveNow(true); this._dropPresence(); });
    this._startPeer();
    return this;
  }

  _startPeer() {
    const id = `rfa-${this.pid}-${this.doc.clientID}`.replace(/[^A-Za-z0-9_-]/g, '');
    this.peerId = id;
    try {
      this.peer = new Peer(id, { debug: 0 });
    } catch { this.peer = null; return; }
    this.peer.on('open', () => { this._heartbeat(); this._watchPresence(); this.onStatus('online'); });
    this.peer.on('connection', (c) => this._setupConn(c));
    this.peer.on('error', (e) => { if (e?.type !== 'peer-unavailable') this.onStatus('degraded'); });
    this.peer.on('disconnected', () => { if (!this.closed) setTimeout(() => this.peer?.reconnect(), 2000); });
  }

  _presenceRef() { return fs.doc(getDb(), 'projects', this.pid, 'presence', this.user.uid + '-' + this.doc.clientID); }

  _heartbeat() {
    const beat = () => fs.setDoc(this._presenceRef(), { peerId: this.peerId, uid: this.user.uid, name: this.user.displayName || 'Aluno', at: Date.now() }).catch(() => {});
    beat();
    this.hb = setInterval(beat, HEARTBEAT_MS);
  }

  _watchPresence() {
    const col = fs.collection(getDb(), 'projects', this.pid, 'presence');
    this.unsubPresence = fs.onSnapshot(col, (s) => {
      const now = Date.now();
      const others = s.docs.map(d => d.data()).filter(p => p.peerId !== this.peerId && now - p.at < HEARTBEAT_MS * 2.5);
      this.present = others;
      for (const p of others) {
        if (this.conns.has(p.peerId)) continue;
        if (this.peerId < p.peerId) this._setupConn(this.peer.connect(p.peerId, { reliable: true }));
      }
      this._peersChanged();
    });
  }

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
    const fallback = (this.present?.length || 0) > [...this.conns.values()].filter(c => c.open).length;
    if (this._isLeader() || fallback) this._saveNow();
  }

  _saveNow(force = false) {
    if (!this.dirty && !force) return;
    const b64 = toB64(Y.encodeStateAsUpdate(this.doc));
    if (b64.length > 950000) { this.onStatus('too_big'); return; }
    if (b64 === this.lastSavedB64) { this.dirty = false; return; }
    this.lastSavedB64 = b64;
    this.dirty = false;
    fs.updateDoc(this.ref, { state: b64, name: this.project.name, updatedAt: fs.serverTimestamp(), savedBy: this.user.uid })
      .then(() => this.onStatus('saved'))
      .catch((e) => { this.dirty = true; this.onStatus('save_failed'); console.warn(e); });
  }

  _dropPresence() { fs.deleteDoc(this._presenceRef()).catch(() => {}); }

  close() {
    if (this.closed) return;
    this.closed = true;
    this._saveNow(true);
    this._dropPresence();
    clearInterval(this.saveTimer); clearInterval(this.hb);
    this.unsubDoc?.(); this.unsubPresence?.();
    this.doc.off('update', this._onUpdate);
    this.awareness.off('update', this._onAw);
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
    window.removeEventListener('beforeunload', this._unload);
    for (const c of this.conns.values()) c.close();
    this.peer?.destroy();
  }
}

function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
