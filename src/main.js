// RoboForge Arena: app shell, routing, projects, accounts and team sync.
import './styles.css';
import './runtime/browser-worker.js';
import { t, getLang, setLang, LANGS, applyStatic } from './i18n.js';
import { el, ic, toast, modal, pick, downloadJson, readFileText, confirmDialog } from './ui/dom.js';
import { Project, createProject, listLocal, openLocal, deleteLocal } from './project.js';
import { registerSW } from 'virtual:pwa-register';
import { PRESETS } from './core/robot.js';

export const DONATE_URL = 'https://buy.stripe.com/14A8wO2Efb9teHd2JK04802';

const app = {
  project: null, collab: null, cloudProjectId: null, user: null, profile: null, teams: [],
  views: {}, liveListeners: {},
  current: null
};
window.__rfa = app;
app.mods = { live: () => import('./net/live.js') };  // used by the browser tests
app.presets = PRESETS;

// ---------- shell ----------
const header = el('header', { class: 'top' });
const main = el('main', { id: 'main' });
document.getElementById('app').append(header, main);
const viewRoots = {};
for (const k of ['home', 'build', 'program', 'tournaments', 'team', 'watch', 'cam', 'remote', 'arenas', 'docs']) {
  viewRoots[k] = el('div', { class: 'view-root', hidden: true });
  main.append(viewRoots[k]);
}

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; renderHeader(); });

function navLink(hash, icon, label) {
  const active = (location.hash || '#/').split('/')[1] === hash.split('/')[1];
  return el('a', { class: 'nav' + (active ? ' on' : ''), href: hash }, ic(icon), el('span', {}, label));
}

function renderHeader() {
  const presence = el('div', { class: 'presence' }, ...(app.peers || []).slice(0, 6).map(u => el('span', { class: 'avatar' + (u.offline ? ' off' : ''), title: u.name, style: `background:${u.color}` }, (u.name || '?').slice(0, 1).toUpperCase())));
  const langSel = el('select', { class: 'select small', title: t('language'), onchange: (e) => { setLang(e.target.value); location.reload(); } }, ...LANGS.map(l => el('option', { value: l.id }, l.label)));
  langSel.value = getLang();
  const projBtn = el('button', { class: 'proj-btn', onclick: () => projectMenu() }, ic(app.cloudProjectId ? 'cloud_done' : 'smart_toy'), el('span', {}, app.project?.name || ''), ic('expand_more'));
  const acct = app.user
    ? el('button', { class: 'avatar-btn', title: app.user.displayName, onclick: () => accountMenu() }, el('span', { class: 'avatar' }, (app.user.displayName || '?').slice(0, 1).toUpperCase()))
    : el('button', { class: 'btn small', onclick: () => app.signIn() }, ic('login'), t('sign_in'));
  header.replaceChildren(
    el('a', { class: 'brand', href: '#/' }, el('img', { src: './icons/icon.svg', alt: '' }), el('span', {}, 'RoboForge', el('b', {}, ' Arena'))),
    el('nav', {}, navLink('#/build', 'precision_manufacturing', t('nav_build')), navLink('#/program', 'code_blocks', t('nav_program')),
      navLink('#/tournaments', 'emoji_events', t('nav_tournaments')), navLink('#/arenas', 'stadium', t('nav_arenas')), navLink('#/team', 'groups', t('nav_team')), navLink('#/docs', 'menu_book', t('nav_docs'))),
    el('div', { class: 'right' }, presence, projBtn, el('a', { class: 'icon-btn donate-btn', href: DONATE_URL, target: '_blank', rel: 'noopener', title: t('donate') }, ic('volunteer_activism')), deferredInstall ? el('button', { class: 'icon-btn', title: t('install_app'), onclick: async () => { deferredInstall.prompt(); deferredInstall = null; renderHeader(); } }, ic('install_desktop')) : '', langSel, acct));
}

async function projectMenu() {
  const items = listLocal();
  const list = el('div', { class: 'proj-list' }, ...items.map(p => el('div', { class: 'proj-row' + (p.id === app.project?.id && !app.cloudProjectId ? ' sel' : '') },
    el('button', { class: 'link', onclick: () => { openLocalProject(p.id); close(); } }, ic('smart_toy'), p.name),
    el('span', { class: 'muted' }, new Date(p.at).toLocaleString()),
    el('button', { class: 'icon-btn small', title: t('delete'), onclick: async () => { if (await confirmDialog(t('delete_project_q', { name: p.name }))) { deleteLocal(p.id); close(); projectMenu(); } } }, ic('delete')))));
  let close;
  const body = el('div', {},
    el('div', { class: 'row-btns' },
      el('button', { class: 'btn primary', onclick: async () => { close(); await newProjectDialog(); } }, ic('add'), t('new_project')),
      el('button', { class: 'btn', onclick: () => { close(); renameProject(); } }, ic('edit'), t('rename')),
      el('button', { class: 'btn', onclick: () => { downloadJson(`${app.project.name.replace(/[^\w-]+/g, '_')}.rfa.json`, app.project.toFile()); } }, ic('download'), t('export_file')),
      el('button', { class: 'btn', onclick: async () => { const txt = await readFileText('.json,.rfa'); if (!txt) return; try { const p = createProject('Robot'); p.loadFile(JSON.parse(txt)); setProject(p); p.saveLocal(); close(); toast(t('imported'), 'ok'); } catch { toast(t('bad_file'), 'error'); } } }, ic('upload_file'), t('import_file'))),
    app.cloudProjectId ? el('p', { class: 'notice' }, ic('cloud_done'), t('team_project_open')) : '',
    el('h4', {}, t('projects_in_browser')), items.length ? list : el('p', { class: 'muted' }, t('no_projects')));
  const p = modal(t('projects'), body, [{ label: t('close'), value: null }]);
  close = () => document.querySelector('.modal-back')?.remove();
  await p;
}

async function newProjectDialog() {
  const name = el('input', { class: 'input', value: t('my_robot') });
  const preset = el('select', { class: 'select' }, ...['line', 'sumo', 'minisumo', 'gripper', 'empty'].map(k => el('option', { value: k }, t('preset_' + k))));
  const ok = await modal(t('new_project'), el('div', { class: 'form' }, el('label', { class: 'field' }, el('span', {}, t('name')), name), el('label', { class: 'field' }, el('span', {}, t('start_from')), preset)),
    [{ label: t('cancel'), value: false }, { label: t('create'), value: true, cls: 'primary' }]);
  if (!ok) return;
  const p = createProject(name.value.trim() || t('my_robot'), preset.value);
  setProject(p);
  p.saveLocal();
}

async function renameProject() {
  const n = await pick(t('rename'), t('name'), app.project.name);
  if (n) { app.project.name = n; renderHeader(); }
}

function accountMenu() {
  modal(app.user.displayName || '', el('div', {},
    el('p', {}, t('role') + ': ', el('b', {}, app.profile?.role ? t('role_' + app.profile.role) : '—')),
    el('div', { class: 'row-btns' },
      el('button', { class: 'btn', onclick: async () => { const a = await import('./views/account.js'); document.querySelector('.modal-back')?.remove(); a.showMyCode(app); } }, ic('key'), t('show_my_code')),
      el('button', { class: 'btn', onclick: async () => {
        const c = await cloud();
        const role = app.profile?.role === 'teacher' ? 'student' : 'teacher';
        if (!(await confirmDialog(t('switch_role_q', { role: t('role_' + role) })))) return;
        await c.setRole(app.user.uid, role); app.profile.role = role; route();
      } }, ic('swap_horiz'), t('switch_role'))),
    el('p', { class: 'muted small' }, t('account_note'))),
  [{ label: t('sign_out'), icon: 'logout', value: () => app.signOut() }, { label: t('close'), value: null, cls: 'primary' }]);
}

// ---------- projects ----------
function setProject(p, { cloudId = null, collab = null } = {}) {
  if (app.collab && app.collab !== collab) { app.collab.close(); }
  if (app.project && app.project !== p) app.project.destroy();
  app.project = p;
  app.collab = collab;
  app.cloudProjectId = cloudId;
  app.peers = [];
  if (!cloudId) localStorage.setItem('rf:last', p.id);
  let timer;
  p.onChange(() => { clearTimeout(timer); timer = setTimeout(() => { app.views.build?.renderAll(); renderHeader(); }, 60); });
  app.views.build && (app.views.build.select(null), app.views.build.renderAll());
  app.views.program?.bindProject();
  renderHeader();
}

function openLocalProject(id) {
  const p = openLocal(id);
  if (p) setProject(p);
}

app.openTeamProject = async (team) => {
  try {
    const { CloudSync } = await import('./cloud/collab.js');
    const p = new Project('team-' + team.projectId);
    p.local = false;
    const sync = new CloudSync(p, {
      pid: team.projectId, user: app.user,
      onPeers: (users) => { app.peers = users; renderHeader(); },
      onStatus: (s) => { if (s === 'too_big') toast(t('project_too_big'), 'error'); if (s === 'save_failed') toast(t('save_failed'), 'error'); }
    });
    await sync.open();
    if (!p.parts.size) {
      // first time: start from the robot the member has open now
      const seed = app.project?.toFile();
      if (seed) p.loadFile(seed);
      p.name = team.name;
    }
    setProject(p, { cloudId: team.projectId, collab: sync });
    toast(t('team_project_opened', { name: team.name }), 'ok');
    location.hash = '#/build';
  } catch (e) {
    const { cloudErrorText } = await import('./views/tournaments.js');
    toast(cloudErrorText(e), 'error');
  }
};

// ---------- accounts ----------
let cloudMod = null;
async function cloud() { return (cloudMod ||= await import('./cloud/store.js')); }
app.signIn = async (mode = 'signin') => { const a = await import('./views/account.js'); a.openSignIn(app, mode); };
app.signOut = async () => { const c = await cloud(); app.collab?.close(); await c.logOut(); location.hash = '#/'; location.reload(); };
app.loadTeams = async () => { if (!app.user) return []; const c = await cloud(); app.teams = await c.myTeams(app.user.uid); return app.teams; };

async function watchAuth() {
  const c = await cloud();
  c.onUser(async (u) => {
    app.user = u;
    if (u) {
      try { app.profile = await c.ensureProfile(u); await app.loadTeams(); } catch (e) { console.warn(e); app.profile = app.profile || { role: null }; }
    } else { app.profile = null; app.teams = []; }
    renderHeader();
    if (['tournaments', 'team', 'tournament'].includes(currentRoute())) route();
  });
}

// ---------- routing ----------
function currentRoute() { return (location.hash || '#/').slice(2).split('/')[0] || 'home'; }

async function ensureView(name) {
  if (app.views[name]) return app.views[name];
  const root = viewRoots[name];
  if (name === 'build') { const { BuilderView } = await import('./views/builder.js'); app.views.build = new BuilderView(root, app); }
  if (name === 'program') { const { ProgramView } = await import('./views/program.js'); app.views.program = new ProgramView(root, app); }
  if (name === 'tournaments') { const { TournamentsView } = await import('./views/tournaments.js'); app.views.tournaments = new TournamentsView(root, app); }
  if (name === 'team') { const { TeamView } = await import('./views/team.js'); app.views.team = new TeamView(root, app); }
  if (name === 'watch') { const { WatchView } = await import('./views/watch.js'); app.views.watch = new WatchView(root); }
  if (name === 'arenas') { const { ArenaEditorView } = await import('./views/arenaeditor.js'); app.views.arenas = new ArenaEditorView(root, app); }
  if (name === 'remote') { const { RemoteView } = await import('./views/remote.js'); app.views.remote = new RemoteView(root); }
  if (name === 'cam') { const { CamView } = await import('./views/cam.js'); app.views.cam = new CamView(root); }
  if (name === 'home') { const { HomeView } = await import('./views/home.js'); app.views.home = new HomeView(root, app); }
  if (name === 'docs') { const { DocsView } = await import('./views/docs.js'); app.views.docs = new DocsView(root, app); }
  return app.views[name];
}

async function route() {
  const parts = (location.hash || '#/').slice(2).split('/');
  let name = parts[0] || 'home';
  const arg = parts.slice(1).join('/');
  if (name === 'tournament') name = 'tournaments';
  if (!viewRoots[name]) name = 'home';
  for (const [k, r] of Object.entries(viewRoots)) {
    if (k !== name && !r.hidden) { r.hidden = true; app.views[k]?.hide?.(); if (k === 'watch' || k === 'cam' || k === 'remote') app.views[k]?.close(); if (k === 'tournaments' || k === 'team') app.views[k]?.unsub?.(); }
  }
  viewRoots[name].hidden = false;
  document.body.dataset.view = name;
  renderHeader();
  const v = await ensureView(name);
  if (name === 'tournaments') v.render(parts[0] === 'tournament' ? decodeURIComponent(arg) : null);
  else if (name === 'team') v.render();
  else if (name === 'watch') v.open(decodeURIComponent(arg));
  else if (name === 'cam') v.open(arg);
  else if (name === 'remote') v.open(arg);
  else if (name === 'arenas') { if (v._openedArg !== arg || !v.doc) { v._openedArg = arg; v.open(arg); } }
  else if (name === 'docs') v.render(arg);
  v.show?.();
  app.current = name;
}
app.route = route;
window.addEventListener('hashchange', route);

// ---------- start ----------
(function start() {
  applyStatic();
  const last = localStorage.getItem('rf:last');
  const p = (last && openLocal(last)) || createProject(t('my_robot'), 'line');
  setProject(p);
  p.saveLocal();
  route();
  watchAuth().catch((e) => console.warn('cloud unavailable', e));
  // A new version never reloads the page by itself (that would lose open work):
  // it waits for the user's click, and saves the open project first.
  const updateSW = registerSW({ immediate: true, onNeedRefresh() {
    toast(t('update_ready'), 'info', 0, { label: t('update_now'), icon: 'refresh', run: () => { try { app.project?.saveLocal(); } catch {} updateSW(true); } });
  } });
  const flush = () => { try { app.project?.saveLocal(); } catch {} };
  addEventListener('pagehide', flush); addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
})();
