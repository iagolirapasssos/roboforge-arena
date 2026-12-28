// Accounts, teams, team projects and tournaments on an in-memory Nostr relay.
import { describe, it, expect, beforeAll } from 'vitest';
import { MemoryNet } from '../src/cloud/net.velo';
import * as store from '../src/cloud/store.velo';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const relay = new MemoryNet();
store.setNet(relay);
let teacherCode = '';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await wait(20); } throw new Error('timeout'); };

describe('accounts', () => {
  let code;
  it('creates an account with a generated code and signs in again with name + code', async () => {
    code = teacherCode = await store.createAccount('Ana Souza', 'teacher');
    expect(code).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/);
    const pub = store.currentUser().uid;
    await store.logOut();
    expect(store.currentUser()).toBeNull();
    const u = await store.signInWithCode('  ana   SOUZA ', code.toLowerCase().replace(/-/g, ' '));
    expect(u.uid).toBe(pub);
    expect((await store.ensureProfile()).role).toBe('teacher');
  }, 20000);
  it('refuses a wrong code', async () => {
    await expect(store.signInWithCode('Ana Souza', 'AAAA-AAAA-AAAA-AAAA')).rejects.toThrow('account_not_found');
  }, 20000);
});

describe('teams, projects and tournaments', () => {
  let teacher, team, tid, studentCode;
  beforeAll(async () => {
    teacher = store.currentUser();
    tid = await store.createTournament(teacher, { title: 'Sumô 2027', competitionId: 'sumo_mini' });
    await store.logOut();
    studentCode = await store.createAccount('Beto', 'student');
  }, 30000);

  it('creates and joins a team, and keeps it encrypted', async () => {
    const t = await store.createTeam(store.currentUser(), 'Os Robôs');
    expect(t.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const ev = relay.events.find(e => e.pubkey === t.id && e.tags[0][1] === 'rfa:team');
    expect(ev.content).not.toContain('Os Robôs');
    await store.logOut();
    await store.createAccount('Carla', 'student');
    const joined = await store.joinTeam(store.currentUser(), t.code.toLowerCase());
    expect(Object.values(joined.memberNames)).toEqual(['Beto', 'Carla']);
    await expect(store.joinTeam(store.currentUser(), 'ZZZZ-ZZZZ-ZZZZ')).rejects.toThrow('invalid_code');
    const mine = await store.myTeams();
    expect(mine.map(x => x.name)).toEqual(['Os Robôs']);
    team = mine[0];
  }, 40000);

  it('saves a large team project in encrypted chunks and reads it back', async () => {
    const big = new Uint8Array(400000);
    for (let i = 0; i < big.length; i += 65536) crypto.getRandomValues(big.subarray(i, i + 65536)); // not compressible
    await store.saveProject(team.projectId, big);
    const back = await store.loadProject(team.projectId);
    expect(back.state.length).toBe(big.length);
    expect(back.state[12345]).toBe(big[12345]);
    expect(relay.events.filter(e => e.pubkey === team.id && e.tags[0][1].startsWith('rfa:project#')).length).toBeGreaterThan(1);
  }, 20000);

  it('sends live team signals to other members only through the team key', async () => {
    const got = [];
    const close = store.watchTeamSignals(team.projectId, (type, m) => got.push([type, m.peerId]));
    await wait(20);
    await store.sendTeamSignal(team.projectId, 'presence', { peerId: 'p1' });
    await until(() => got.length);
    expect(got[0]).toEqual(['presence', 'p1']);
    close();
  });

  it('lists the tournament, takes an entry, and only the teacher approves', async () => {
    let list = [];
    const c1 = store.watchTournaments((x) => { list = x; });
    await until(() => list.length);
    expect(list[0].title).toBe('Sumô 2027');
    c1();
    await store.submitEntry(store.currentUser(), tid, team, { robot: { parts: [{ type: 'chassis' }] }, program: { lang: 'js', code: 'forward(50)' } });
    let entries = [];
    const c2 = store.watchEntries(tid, (x) => { entries = x; });
    await until(() => entries[0]?.robot);
    expect(entries[0].status).toBe('pending');
    expect(entries[0].teamName).toBe('Os Robôs');
    expect(entries[0].program.code).toBe('forward(50)');
    c2();
    await expect(store.setEntryStatus(tid, team.id, 'approved')).rejects.toThrow('permission');

    await store.logOut();
    await store.signInWithCode('ana souza', teacherCode);
    let seen = [];
    const c3 = store.watchEntries(tid, (x) => { seen = x; });
    await until(() => seen[0]?.robot);
    expect(seen[0].robot.parts.length).toBe(1);
    await store.setEntryStatus(tid, team.id, 'approved');
    await store.saveMatches(tid, [{ a: team.id, b: null, status: 'pending' }]);
    let matches = [];
    const c4 = store.watchMatches(tid, (x) => { matches = x; });
    await until(() => matches.length);
    await store.updateMatch(tid, matches[0].id, { status: 'done', score: 120 });
    await until(() => matches[0]?.status === 'done');
    await until(() => seen[0]?.status === 'approved');
    c3(); c4();
  }, 40000);

  it('keeps a private tournament out of the public list but open by its link', async () => {
    const me = store.currentUser();
    const pid = await store.createTournament(me, { title: 'Turma 8A', competitionId: 'obr', private: true });
    await store.logOut();
    await store.createAccount('Caio', 'student');
    let list = null;
    const c1 = store.watchTournaments((x) => { list = x; });
    await until(() => list);
    await new Promise(r => setTimeout(r, 200));
    expect(list.some(x => x.title === 'Turma 8A')).toBe(false);
    c1();
    let one = null;
    const c2 = store.watchTournament(pid, (x) => { one = x; });
    await until(() => one);
    expect(one.title).toBe('Turma 8A');
    c2();
  }, 30000);
});
