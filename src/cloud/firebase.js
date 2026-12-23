// Firebase (Google sign-in + Firestore) for accounts, teams, team projects and tournaments.
// The web configuration is public by design; access is controlled by firestore.rules.
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where, orderBy, limit,
  getDocs, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, writeBatch
} from 'firebase/firestore';
import { FIREBASE_CONFIG, FIRESTORE_DATABASE } from './config.js';

let app, auth, db;
function init() {
  if (app) return;
  app = initializeApp(FIREBASE_CONFIG, 'roboforge');
  auth = getAuth(app);
  db = getFirestore(app, FIRESTORE_DATABASE);
}

export const fs = { doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where, orderBy, limit, getDocs, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, writeBatch };
export function getDb() { init(); return db; }

// ---------- auth ----------
export function onUser(cb) { init(); return onAuthStateChanged(auth, cb); }
export function currentUser() { init(); return auth.currentUser; }
export async function signIn() {
  init();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const r = await signInWithPopup(auth, provider);
  await ensureProfile(r.user);
  return r.user;
}
export function logOut() { init(); return signOut(auth); }

export async function ensureProfile(user) {
  const ref = doc(getDb(), 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { name: user.displayName || 'Aluno', photo: user.photoURL || '', role: null, createdAt: serverTimestamp() });
    return { name: user.displayName, role: null };
  }
  return snap.data();
}
export async function getProfile(uid) {
  const s = await getDoc(doc(getDb(), 'users', uid));
  return s.exists() ? s.data() : null;
}
export function setRole(uid, role) { return updateDoc(doc(getDb(), 'users', uid), { role }); }
export function setDisplayName(uid, name) { return updateDoc(doc(getDb(), 'users', uid), { name: String(name).slice(0, 60) }); }

// ---------- teams ----------
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomCode(n = 6) {
  const a = new Uint32Array(n); crypto.getRandomValues(a);
  return [...a].map(x => CODE_ABC[x % CODE_ABC.length]).join('');
}

export async function createTeam(user, name, school = '') {
  const db = getDb();
  const code = randomCode();
  const teamRef = doc(collection(db, 'teams'));
  const projRef = doc(collection(db, 'projects'));
  const b = writeBatch(db);
  b.set(teamRef, {
    name: String(name).slice(0, 60), school: String(school).slice(0, 80), ownerUid: user.uid, members: [user.uid],
    memberNames: { [user.uid]: user.displayName || 'Aluno' }, code, projectId: projRef.id, createdAt: serverTimestamp()
  });
  b.set(doc(db, 'invites', code), { teamId: teamRef.id, createdAt: serverTimestamp() });
  b.set(projRef, { name: String(name).slice(0, 60), teamId: teamRef.id, members: [user.uid], state: '', updatedAt: serverTimestamp() });
  await b.commit();
  return { id: teamRef.id, projectId: projRef.id, code };
}

export async function joinTeam(user, code) {
  const db = getDb();
  const c = String(code).trim().toUpperCase();
  const inv = await getDoc(doc(db, 'invites', c));
  if (!inv.exists()) throw new Error('invalid_code');
  const teamId = inv.data().teamId;
  await updateDoc(doc(db, 'teams', teamId), { members: arrayUnion(user.uid), [`memberNames.${user.uid}`]: user.displayName || 'Aluno', joinCode: c });
  const team = (await getDoc(doc(db, 'teams', teamId))).data();
  await updateDoc(doc(db, 'projects', team.projectId), { members: arrayUnion(user.uid) });
  return { id: teamId, ...team };
}

export async function leaveTeam(user, team) {
  const db = getDb();
  const names = { ...team.memberNames }; delete names[user.uid];
  await updateDoc(doc(db, 'teams', team.id), { members: arrayRemove(user.uid), memberNames: names });
}

export async function myTeams(uid) {
  const q = query(collection(getDb(), 'teams'), where('members', 'array-contains', uid), limit(20));
  return (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
}

// ---------- tournaments ----------
export async function createTournament(user, data) {
  const ref = await addDoc(collection(getDb(), 'tournaments'), {
    ...data, ownerUid: user.uid, ownerName: user.displayName || 'Professor', status: 'open', live: null,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  return ref.id;
}
export function updateTournament(id, patch) { return updateDoc(doc(getDb(), 'tournaments', id), { ...patch, updatedAt: serverTimestamp() }); }
export function deleteTournament(id) { return deleteDoc(doc(getDb(), 'tournaments', id)); }
export function watchTournaments(cb, err) {
  const q = query(collection(getDb(), 'tournaments'), orderBy('createdAt', 'desc'), limit(60));
  return onSnapshot(q, (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), err);
}
export function watchTournament(id, cb, err) { return onSnapshot(doc(getDb(), 'tournaments', id), (d) => cb(d.exists() ? { id: d.id, ...d.data() } : null), err); }
export function watchEntries(tid, cb, err) { return onSnapshot(collection(getDb(), 'tournaments', tid, 'entries'), (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), err); }
export function watchMatches(tid, cb, err) { return onSnapshot(query(collection(getDb(), 'tournaments', tid, 'matches'), orderBy('order')), (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), err); }

// A team asks to take part. Status always starts as pending; only the teacher changes it.
export async function submitEntry(user, tid, team, snapshot) {
  const ref = doc(getDb(), 'tournaments', tid, 'entries', team.id);
  const prev = await getDoc(ref);
  const base = {
    teamId: team.id, teamName: team.name, members: team.members, memberNames: team.memberNames,
    robot: snapshot.robot, program: snapshot.program, submittedBy: user.uid, submittedAt: serverTimestamp()
  };
  if (prev.exists()) await updateDoc(ref, base);
  else await setDoc(ref, { ...base, status: 'pending' });
}
export function setEntryStatus(tid, teamId, status) { return updateDoc(doc(getDb(), 'tournaments', tid, 'entries', teamId), { status, reviewedAt: serverTimestamp() }); }
export function withdrawEntry(tid, teamId) { return deleteDoc(doc(getDb(), 'tournaments', tid, 'entries', teamId)); }

export async function saveMatches(tid, matches) {
  const db = getDb();
  const b = writeBatch(db);
  const old = await getDocs(collection(db, 'tournaments', tid, 'matches'));
  old.forEach(d => b.delete(d.ref));
  matches.forEach((m, i) => b.set(doc(collection(db, 'tournaments', tid, 'matches')), { ...m, order: i }));
  await b.commit();
}
export function updateMatch(tid, mid, patch) { return updateDoc(doc(getDb(), 'tournaments', tid, 'matches', mid), { ...patch, at: serverTimestamp() }); }
export function addMatch(tid, m) { return addDoc(collection(getDb(), 'tournaments', tid, 'matches'), { ...m, at: serverTimestamp() }); }

// ---------- projects (team work) ----------
export function projectRef(pid) { return doc(getDb(), 'projects', pid); }
