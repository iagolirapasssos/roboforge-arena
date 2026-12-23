// Accounts, teams, team projects and tournaments with no server of our own.
//
// - An account is a user name plus a random code that the app generates. The two
//   together derive a Nostr key (PBKDF2), so the same name and code sign in on any device.
// - Data lives on public Nostr relays as signed events (kind 30078, app data).
//   Only the key that signed an event can replace it, so nobody can change another
//   person's tournament or entry.
// - A team has its own key, derived from the team code. Members who know the code can
//   read and write the team project. Team data and entries are encrypted (NIP-44);
//   an entry is readable only by the team and the teacher who owns the tournament.
import { getPublicKey, finalizeEvent } from 'nostr-tools/pure';
import * as nip44 from 'nostr-tools/nip44';
import { RelayNet } from './net.js';

const KIND = 30078;            // addressable app data
const KIND_PRESENCE = 25078;   // ephemeral: who is online in a team project
const KIND_UPDATE = 25079;     // ephemeral: live edit updates when direct links fail
const TOUR_TAG = 'roboforge-tournament';
const ITER = 210000;
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CHUNK = 30000;

let net = null;
export function setNet(n) { net = n; }
function N() { return (net ||= new RelayNet()); }

// ---------- small helpers ----------
const te = new TextEncoder(), td = new TextDecoder();
const hex = (b) => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = (h) => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let lastTs = 0;
const ts = () => (lastTs = Math.max(Math.floor(Date.now() / 1000), lastTs + 1));
const tagv = (ev, k) => ev.tags.find(t => t[0] === k)?.[1];
const LS = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* no storage */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* */ } }
};

export function randomCode(n = 16) {
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  const s = [...a].map(x => ABC[x % ABC.length]).join('');
  return s.match(/.{1,4}/g).join('-');
}
export function normCode(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
export function normName(n) { return String(n || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase(); }
export const fmtCode = (c) => normCode(c).match(/.{1,4}/g)?.join('-') || '';

async function derive(secret, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: ITER }, base, 256);
  return new Uint8Array(bits);
}
export const userKey = (name, code) => derive(normCode(code), 'roboforge/user/v1/' + normName(name));
export const teamKey = (code) => derive(normCode(code), 'roboforge/team/v1');

const ck = (sk, pub) => nip44.getConversationKey(sk, pub);
const enc = (obj, key) => nip44.encrypt(JSON.stringify(obj), key);
const dec = (s, key) => JSON.parse(nip44.decrypt(s, key));

async function gzip(bytes, out = true) {
  const s = new Blob([bytes]).stream().pipeThrough(out ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function sha(bytes) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).slice(0, 20); }

function sign(sk, kind, d, content, tags = []) {
  return finalizeEvent({ kind, created_at: ts(), tags: d != null ? [['d', d], ...tags] : tags, content }, sk);
}
const newest = (evs) => evs.reduce((a, e) => (!a || e.created_at > a.created_at ? e : a), null);

async function getDoc(pub, d) {
  return newest(await N().query({ kinds: [KIND], authors: [pub], '#d': [d] }));
}

// Large data (robots, programs, team projects) is compressed, split into chunks and
// encrypted. A manifest event points to the chunks of the current version.
async function putBlob(sk, d, bytes, key, tags = []) {
  const gz = await gzip(bytes);
  const h = await sha(gz);
  const text = b64(gz);
  const n = Math.max(1, Math.ceil(text.length / CHUNK));
  for (let i = 0; i < n; i++) {
    await N().publish(sign(sk, KIND, `${d}#${i}`, nip44.encrypt(text.slice(i * CHUNK, (i + 1) * CHUNK) || ' ', key), [['h', h]]));
  }
  await N().publish(sign(sk, KIND, d, enc({ n, h, size: bytes.length }, key), tags));
  return h;
}
async function getBlob(pub, d, key, manifest) {
  const m = manifest || await getDoc(pub, d);
  if (!m) return null;
  const info = dec(m.content, key);
  const ds = Array.from({ length: info.n }, (_, i) => `${d}#${i}`);
  for (let attempt = 0; attempt < 3; attempt++) {
    const evs = await N().query({ kinds: [KIND], authors: [pub], '#d': ds });
    const parts = ds.map(x => newest(evs.filter(e => tagv(e, 'd') === x && tagv(e, 'h') === info.h)));
    if (parts.every(Boolean)) {
      const text = parts.map(e => nip44.decrypt(e.content, key)).join('').trim();
      return { bytes: await gzip(unb64(text), false), h: info.h };
    }
    await new Promise(r => setTimeout(r, 800));
  }
  throw new Error('blob_incomplete');
}

// ---------- account ----------
let me = null;            // { sk, pub, name, code, profile }
const userSubs = new Set();
let restored = null;
const userObj = () => (me ? { uid: me.pub, displayName: me.profile?.name || me.name, photoURL: '', email: '' } : null);
const notify = () => { for (const cb of userSubs) cb(userObj()); };

async function restore() {
  const saved = LS.get('rf:account');
  if (!saved?.name || !saved?.code) return;
  const sk = saved.sk ? unhex(saved.sk) : await userKey(saved.name, saved.code);
  const pub = getPublicKey(sk);
  me = { sk, pub, name: saved.name, code: saved.code, profile: LS.get('rf:profile:' + pub) || { name: saved.name, role: null } };
  fetchProfile().then((p) => { if (p) { me.profile = p; LS.set('rf:profile:' + pub, p); notify(); } }).catch(() => {});
}
async function fetchProfile(pub = me?.pub) {
  const ev = await getDoc(pub, 'rfa:profile');
  if (!ev) return null;
  try { return JSON.parse(ev.content); } catch { return null; }
}
async function saveProfile() {
  LS.set('rf:profile:' + me.pub, me.profile);
  await N().publish(sign(me.sk, KIND, 'rfa:profile', JSON.stringify(me.profile)));
}

export function onUser(cb) {
  userSubs.add(cb);
  (restored ||= restore()).then(() => cb(userObj()), () => cb(null));
  return () => userSubs.delete(cb);
}
export function currentUser() { return userObj(); }
export function accountCode() { return me ? fmtCode(me.code) : ''; }

/** Creates an account and returns the code the person must keep. */
export async function createAccount(name, role = null) {
  const display = String(name || '').trim().slice(0, 40);
  if (normName(display).length < 3) throw new Error('name_short');
  const code = randomCode(16);
  const sk = await userKey(display, code);
  me = { sk, pub: getPublicKey(sk), name: display, code, profile: { name: display, role } };
  await saveProfile();
  LS.set('rf:account', { name: display, code, sk: hex(sk) });
  notify();
  return fmtCode(code);
}

export async function signInWithCode(name, code) {
  const sk = await userKey(name, code);
  const pub = getPublicKey(sk);
  const profile = await fetchProfile(pub);
  if (!profile) throw new Error('account_not_found');
  me = { sk, pub, name: String(name).trim(), code: normCode(code), profile };
  LS.set('rf:account', { name: me.name, code: me.code, sk: hex(sk) });
  LS.set('rf:profile:' + pub, profile);
  notify();
  return userObj();
}

export async function logOut() {
  if (me) LS.del('rf:profile:' + me.pub);
  LS.del('rf:account'); LS.del('rf:teams');
  me = null; teamKeys.clear();
  notify();
}

export async function ensureProfile() { return me?.profile || { role: null }; }
export async function getProfile(uid) { return fetchProfile(uid); }
export async function setRole(uid, role) { me.profile = { ...me.profile, role }; await saveProfile(); }
export async function setDisplayName(uid, name) { me.profile = { ...me.profile, name: String(name).slice(0, 40) }; await saveProfile(); notify(); }

// ---------- teams ----------
const teamKeys = new Map();   // team pub -> team secret key
export function teamSecret(pub) { return teamKeys.get(pub); }

async function myTeamList() {
  const ev = await getDoc(me.pub, 'rfa:teams');
  let list = LS.get('rf:teams') || [];
  if (ev) { try { list = dec(ev.content, ck(me.sk, me.pub)); } catch { /* keep local */ } }
  return list;
}
async function saveTeamList(list) {
  LS.set('rf:teams', list);
  await N().publish(sign(me.sk, KIND, 'rfa:teams', enc(list, ck(me.sk, me.pub))));
}
async function readTeam(pub) {
  const sk = teamKeys.get(pub);
  const ev = await getDoc(pub, 'rfa:team');
  if (!ev) return null;
  return dec(ev.content, ck(sk, pub));
}
async function writeTeam(pub, data) {
  const sk = teamKeys.get(pub);
  await N().publish(sign(sk, KIND, 'rfa:team', enc(data, ck(sk, pub))));
}
const teamObj = (pub, code, d) => ({ id: pub, projectId: pub, code: fmtCode(code), ...d });

export async function createTeam(user, name, school = '') {
  const code = randomCode(12);
  const sk = await teamKey(code);
  const pub = getPublicKey(sk);
  teamKeys.set(pub, sk);
  const data = { name: String(name).slice(0, 60), school: String(school).slice(0, 80), ownerUid: me.pub, members: [me.pub], memberNames: { [me.pub]: userObj().displayName } };
  await writeTeam(pub, data);
  const list = await myTeamList();
  await saveTeamList([...list.filter(x => x.pub !== pub), { pub, code, sk: hex(sk) }]);
  return { id: pub, projectId: pub, code: fmtCode(code) };
}

export async function joinTeam(user, code) {
  if (normCode(code).length !== 12) throw new Error('invalid_code');
  const sk = await teamKey(code);
  const pub = getPublicKey(sk);
  teamKeys.set(pub, sk);
  const data = await readTeam(pub);
  if (!data) { teamKeys.delete(pub); throw new Error('invalid_code'); }
  if (!data.members.includes(me.pub)) data.members.push(me.pub);
  data.memberNames = { ...data.memberNames, [me.pub]: userObj().displayName };
  await writeTeam(pub, data);
  const list = await myTeamList();
  await saveTeamList([...list.filter(x => x.pub !== pub), { pub, code: normCode(code), sk: hex(sk) }]);
  return teamObj(pub, code, data);
}

export async function leaveTeam(user, team) {
  const data = await readTeam(team.id);
  if (data) {
    data.members = data.members.filter(m => m !== me.pub);
    delete data.memberNames[me.pub];
    await writeTeam(team.id, data);
  }
  await saveTeamList((await myTeamList()).filter(x => x.pub !== team.id));
}

export async function myTeams() {
  if (!me) return [];
  const list = await myTeamList();
  LS.set('rf:teams', list);
  for (const x of list) teamKeys.set(x.pub, unhex(x.sk));
  if (!list.length) return [];
  const evs = await N().query({ kinds: [KIND], authors: list.map(x => x.pub), '#d': ['rfa:team'] });
  const out = [];
  for (const x of list) {
    const ev = newest(evs.filter(e => e.pubkey === x.pub));
    if (!ev) continue;
    try { out.push(teamObj(x.pub, x.code, dec(ev.content, ck(unhex(x.sk), x.pub)))); } catch { /* unreadable */ }
  }
  return out;
}

// ---------- tournaments ----------
// A tournament id is "<teacher pubkey>.<random>" so only that teacher's events count.
const tourD = (rid) => 'rfa:t:' + rid;
function splitId(id) { const [pub, rid] = String(id).split('.'); if (!/^[0-9a-f]{64}$/.test(pub || '') || !rid) throw new Error('not-found'); return { pub, rid, d: tourD(rid) }; }
const tourCache = new Map();
const queues = new Map();
function parseTour(ev) {
  try {
    const x = JSON.parse(ev.content);
    return { ...x, id: ev.pubkey + '.' + tagv(ev, 'd').slice(6), ownerUid: ev.pubkey, _at: ev.created_at };
  } catch { return null; }
}
function serial(id, fn) {
  const p = (queues.get(id) || Promise.resolve()).then(fn, fn);
  queues.set(id, p.catch(() => {}));
  return p;
}
async function latestTour(id) {
  const { pub, d } = splitId(id);
  const ev = await getDoc(pub, d);
  const fresh = ev ? parseTour(ev) : null;
  const cached = tourCache.get(id);
  return (cached && (!fresh || cached._at >= fresh._at)) ? cached : fresh;
}
async function writeTour(data) {
  const { rid } = splitId(data.id);
  const { id, ownerUid, _at, ...body } = data;
  // a private tournament has no list tag: it does not show in the public list, only by its link
  const ev = sign(me.sk, KIND, tourD(rid), JSON.stringify({ ...body, updatedAt: Date.now() }), body.private ? [] : [['t', TOUR_TAG]]);
  const parsed = parseTour(ev);
  tourCache.set(id, parsed);
  for (const cb of tourWatchers.get(id) || []) cb(parsed);
  await N().publish(ev);
}
const tourWatchers = new Map();

export async function createTournament(user, data) {
  const rid = randomCode(10).replace(/-/g, '').toLowerCase();
  const id = me.pub + '.' + rid;
  await writeTour({ ...data, id, ownerName: userObj().displayName, status: data.status || 'open', live: null, statuses: {}, matches: [], createdAt: Date.now() });
  return id;
}
export function updateTournament(id, patch) {
  return serial(id, async () => {
    const cur = await latestTour(id);
    if (!cur || cur.ownerUid !== me?.pub) throw new Error('permission');
    await writeTour({ ...cur, ...patch });
  });
}
export async function deleteTournament(id) {
  await updateTournament(id, { deleted: true, status: 'closed', live: null });
  const { pub, d } = splitId(id);
  await N().publish(finalizeEvent({ kind: 5, created_at: ts(), tags: [['a', `${KIND}:${pub}:${d}`]], content: '' }, me.sk)).catch(() => {});
}

export function watchTournaments(cb, err) {
  const map = new Map();
  let timer;
  const mine = (x) => me && x.ownerUid === me.pub;
  const emit = () => { clearTimeout(timer); timer = setTimeout(() => cb([...map.values()].filter(x => !x.deleted && (!x.private || mine(x))).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 60)), 120); };
  const onev = (ev) => {
    if (!String(tagv(ev, 'd') || '').startsWith('rfa:t:')) return;
    const x = parseTour(ev);
    if (!x) return;
    const prev = map.get(x.id);
    if (!prev || prev._at < x._at) { map.set(x.id, x); emit(); }
  };
  for (const [id, x] of tourCache) if (!map.has(id)) map.set(id, x);
  let gotEose = false;
  const close1 = N().subscribe({ kinds: [KIND], '#t': [TOUR_TAG], limit: 300 }, onev, () => { gotEose = true; emit(); });
  // the teacher's own tournaments, private ones included
  const close2 = me ? N().subscribe({ kinds: [KIND], authors: [me.pub], limit: 300 }, onev, () => emit()) : () => {};
  const close = () => { close1(); close2(); };
  const failTimer = setTimeout(() => { if (!gotEose && !map.size) err?.(new Error('unavailable')); }, 15000);
  return () => { close(); clearTimeout(timer); clearTimeout(failTimer); };
}

export function watchTournament(id, cb, err) {
  let pub, d;
  try { ({ pub, d } = splitId(id)); } catch (e) { setTimeout(() => cb(null)); return () => {}; }
  let cur = tourCache.get(id) || null;
  if (cur) setTimeout(() => cb(cur.deleted ? null : cur));
  const set = (x) => { if (!cur || x._at >= cur._at) { cur = x; tourCache.set(id, x); cb(x.deleted ? null : x); } };
  const ws = tourWatchers.get(id) || new Set(); ws.add(set); tourWatchers.set(id, ws);
  const close = N().subscribe({ kinds: [KIND], authors: [pub], '#d': [d] }, (ev) => { const x = parseTour(ev); if (x) set(x); }, () => { if (!cur) cb(null); });
  return () => { close(); ws.delete(set); };
}

// Entries: the team signs an entry for the tournament (public summary) and stores its
// robot and program encrypted for the teacher. Only the teacher sets the status.
const entryD = (rid) => 'rfa:e:' + rid;
export function watchEntries(tid, cb, err) {
  const { pub: owner, rid, d } = splitId(tid);
  const addr = `${KIND}:${owner}:${d}`;
  const entries = new Map();
  let statuses = {};
  const emit = () => cb([...entries.values()].filter(e => !e.withdrawn).map(e => ({ ...e, status: statuses[e.id] || 'pending' })));
  const loading = new Set();
  const loadData = async (e, ev) => {
    const key = me && (me.pub === owner ? ck(me.sk, e.id) : teamKeys.has(e.id) ? ck(teamKeys.get(e.id), owner) : null);
    if (!key || loading.has(ev.id)) return;
    loading.add(ev.id);
    try {
      const blob = await getBlob(e.id, entryD(rid) + ':data', key);
      if (blob) { const x = JSON.parse(td.decode(blob.bytes)); Object.assign(e, { robot: x.robot, program: x.program }); emit(); }
    } catch (er) { console.warn('entry data', er); }
  };
  const closeE = N().subscribe({ kinds: [KIND], '#a': [addr], '#d': [entryD(rid)] }, (ev) => {
    let body; try { body = JSON.parse(ev.content); } catch { return; }
    const prev = entries.get(ev.pubkey);
    if (prev && prev._at >= ev.created_at) return;
    const e = { ...body, id: ev.pubkey, teamId: ev.pubkey, _at: ev.created_at };
    entries.set(ev.pubkey, e);
    emit();
    if (!body.withdrawn) loadData(e, ev);
  }, () => emit());
  const closeT = watchTournament(tid, (x) => { statuses = x?.statuses || {}; emit(); });
  return () => { closeE(); closeT(); };
}

export async function submitEntry(user, tid, team, snapshot) {
  const { pub: owner, rid, d } = splitId(tid);
  const sk = teamKeys.get(team.id);
  if (!sk) throw new Error('permission');
  const key = ck(sk, owner);
  const h = await putBlob(sk, entryD(rid) + ':data', te.encode(JSON.stringify({ robot: snapshot.robot, program: snapshot.program })), key);
  const body = { teamName: team.name, members: team.members, memberNames: team.memberNames, submittedBy: me.pub, submittedAt: Date.now(), h };
  await N().publish(sign(sk, KIND, entryD(rid), JSON.stringify(body), [['a', `${KIND}:${owner}:${d}`]]));
}
export function setEntryStatus(tid, teamId, status) {
  return serial(tid, async () => {
    const cur = await latestTour(tid);
    if (!cur || cur.ownerUid !== me?.pub) throw new Error('permission');
    await writeTour({ ...cur, statuses: { ...(cur.statuses || {}), [teamId]: status } });
  });
}
export async function withdrawEntry(tid, teamId) {
  const { pub: owner, rid, d } = splitId(tid);
  const sk = teamKeys.get(teamId);
  if (!sk) throw new Error('permission');
  await N().publish(sign(sk, KIND, entryD(rid), JSON.stringify({ withdrawn: true }), [['a', `${KIND}:${owner}:${d}`]]));
}

// Matches live inside the tournament event (only the teacher writes them).
export function watchMatches(tid, cb, err) {
  return watchTournament(tid, (x) => cb((x?.matches || []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))), err);
}
export function saveMatches(tid, matches) {
  return serial(tid, async () => {
    const cur = await latestTour(tid);
    await writeTour({ ...cur, matches: matches.map((m, i) => ({ ...m, id: m.id || 'm' + i + '-' + Math.random().toString(36).slice(2, 7), order: i })) });
  });
}
export function updateMatch(tid, mid, patch) {
  return serial(tid, async () => {
    const cur = await latestTour(tid);
    await writeTour({ ...cur, matches: (cur.matches || []).map(m => (m.id === mid ? { ...m, ...patch, at: Date.now() } : m)) });
  });
}
export function addMatch(tid, m) {
  return serial(tid, async () => {
    const cur = await latestTour(tid);
    const list = cur.matches || [];
    await writeTour({ ...cur, matches: [...list, { ...m, id: 'm' + list.length + '-' + Math.random().toString(36).slice(2, 7), order: list.length, at: Date.now() }] });
  });
}

// ---------- team projects ----------
const projKey = (pid) => { const sk = teamKeys.get(pid); if (!sk) throw new Error('permission'); return { sk, key: ck(sk, pid) }; };

export async function loadProject(pid) {
  const { key } = projKey(pid);
  const r = await getBlob(pid, 'rfa:project', key);
  return r ? { state: r.bytes, h: r.h } : null;
}
export async function saveProject(pid, bytes) {
  const { sk, key } = projKey(pid);
  return putBlob(sk, 'rfa:project', bytes, key);
}
/** Calls cb(bytes, h) when another member saves a newer version. */
export function watchProject(pid, cb) {
  const { key } = projKey(pid);
  let last = 0;
  return N().subscribe({ kinds: [KIND], authors: [pid], '#d': ['rfa:project'], since: ts() - 2 }, async (ev) => {
    if (ev.created_at <= last) return;
    last = ev.created_at;
    try { const r = await getBlob(pid, 'rfa:project', key, ev); if (r) cb(r.bytes, r.h); } catch { /* next save */ }
  });
}
export async function sendTeamSignal(pid, type, payload) {
  const { sk, key } = projKey(pid);
  const text = JSON.stringify(payload);
  if (text.length > 48000) return false;
  await N().publish(finalizeEvent({ kind: type === 'presence' ? KIND_PRESENCE : KIND_UPDATE, created_at: Math.floor(Date.now() / 1000), tags: [], content: nip44.encrypt(text, key) }, sk));
  return true;
}
export function watchTeamSignals(pid, cb) {
  const { key } = projKey(pid);
  return N().subscribe({ kinds: [KIND_PRESENCE, KIND_UPDATE], authors: [pid], since: Math.floor(Date.now() / 1000) - 5 }, (ev) => {
    try { cb(ev.kind === KIND_PRESENCE ? 'presence' : 'update', JSON.parse(nip44.decrypt(ev.content, key))); } catch { /* ignore */ }
  });
}

// ---------- stream keys ----------
// The teacher's stream key for a tournament comes from the teacher's own secret key, so it
// is never stored anywhere. "New key" changes the salt kept in the tournament.
export async function streamKey(tid, salt = '') {
  if (!me) throw new Error('permission');
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(hex(me.sk) + '/stream/' + tid + '/' + salt)));
  return fmtCode([...h.slice(0, 20)].map(x => ABC[x % ABC.length]).join(''));
}

// ---------- shared arenas ----------
// Teachers can publish custom arenas (public, signed) so other teachers can use them.
const ARENA_TAG = 'roboforge-arena';
export async function publishArena(doc) {
  if (!me) throw new Error('permission');
  const body = JSON.stringify({ doc, author: userObj().displayName, at: Date.now() });
  if (body.length > 60000) throw new Error('too_big');
  await N().publish(sign(me.sk, KIND, 'rfa:arena:' + doc.id, body, [['t', ARENA_TAG]]));
}
export async function unpublishArena(id) {
  if (!me) throw new Error('permission');
  await N().publish(sign(me.sk, KIND, 'rfa:arena:' + id, JSON.stringify({ deleted: true }), [['t', ARENA_TAG]]));
}
export function watchArenas(cb) {
  const map = new Map();
  let timer;
  const emit = () => { clearTimeout(timer); timer = setTimeout(() => cb([...map.values()].filter(x => !x.deleted && x.doc).sort((a, b) => (b.at || 0) - (a.at || 0))), 150); };
  return N().subscribe({ kinds: [KIND], '#t': [ARENA_TAG], limit: 300 }, (ev) => {
    let x; try { x = JSON.parse(ev.content); } catch { return; }
    const key = ev.pubkey + '.' + tagv(ev, 'd');
    const prev = map.get(key);
    if (prev && prev._at >= ev.created_at) return;
    map.set(key, { ...x, owner: ev.pubkey, mine: ev.pubkey === me?.pub, _at: ev.created_at });
    emit();
  }, emit);
}
