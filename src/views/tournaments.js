// Tournaments: teachers create them and approve teams; students register their team
// and follow the matches live.
import * as cloud from '../cloud/store.js';
import { COMPETITIONS, getCompetition, checkLimits, withArena } from '../core/competitions.js';
import { listArenas, customComp } from '../core/custom-arenas.js';
import { rcjRanking } from '../core/scoring.js';
import { getArena } from '../core/arenas.js';
import { robotStats, normalizeDesign } from '../core/robot.js';
import { ArenaRunner, fmtTime } from './arenarun.js';
import { robotProgram } from './program.js';
import { broadcastPanel, startBroadcast, stopBroadcast, current as currentBroadcast, runnerListeners } from './broadcast.js';
import { t, getLang } from '../i18n.js';
import { el, ic, toast, modal, confirmDialog } from '../ui/dom.js';

const L = (o) => o?.[getLang()] || o?.en || '';
const statusChip = (s) => el('span', { class: 'chip st-' + s }, t('status_' + s));

export class TournamentsView {
  constructor(root, app) {
    this.app = app;
    this.root = root;
    root.className = 'view page';
    this.subs = [];
  }

  unsub() { for (const u of this.subs) u(); this.subs = []; }

  render(id) {
    this.unsub();
    this.root.replaceChildren();
    const { user, profile } = this.app;
    if (!navigator.onLine) this.root.append(el('div', { class: 'notice warn' }, ic('wifi_off'), t('offline_need_net')));
    if (!user) return this.root.append(signInCard(this.app, t('tour_signin_why')));
    if (!profile?.role) return this.root.append(roleCard(this.app));
    if (id) return this.renderOne(id);
    const isTeacher = profile.role === 'teacher';
    const list = el('div', { class: 'cards' }, el('p', { class: 'muted' }, t('loading')));
    const head = el('div', { class: 'page-head' },
      el('h1', {}, ic('emoji_events'), t('tournaments')),
      isTeacher ? el('button', { class: 'btn primary', onclick: () => this.createForm() }, ic('add'), t('new_tournament')) : '');
    this.root.append(head, el('p', { class: 'lead' }, isTeacher ? t('tour_teacher_lead') : t('tour_student_lead')), list);
    this.subs.push(cloud.watchTournaments((items) => {
      const mine = items.filter(x => x.ownerUid === user.uid);
      const others = items.filter(x => x.ownerUid !== user.uid && x.status !== 'draft');
      const card = (x) => {
        const c = getCompetition(x.competitionId);
        return el('a', { class: 'card tour', href: '#/tournament/' + x.id },
          el('div', { class: 'card-top' }, ic(c.robots > 1 ? 'swords' : 'route'), statusChip(x.status), x.private ? el('span', { class: 'chip' }, ic('lock'), t('private_chip')) : '', x.live ? el('span', { class: 'chip live' }, ic('sensors'), t('live_now')) : ''),
          el('h3', {}, x.title), el('p', { class: 'muted' }, L(c.name) + ' · ' + t('by') + ' ' + (x.ownerName || '')),
          x.description ? el('p', {}, x.description.slice(0, 160)) : '');
      };
      const parts = [];
      if (isTeacher) parts.push(el('h2', {}, t('my_tournaments')), mine.length ? el('div', { class: 'cards' }, ...mine.map(card)) : el('p', { class: 'muted' }, t('no_tournaments_yet')));
      parts.push(el('h2', {}, t('open_tournaments')), others.length ? el('div', { class: 'cards' }, ...others.map(card)) : el('p', { class: 'muted' }, t('no_open_tournaments')));
      list.replaceChildren(...parts);
    }, (e) => list.replaceChildren(cloudError(e))));
  }

  async createForm(existing) {
    const lang = getLang();
    const f = {};
    const inp = (k, type, value, attrs = {}) => { const i = el('input', { class: 'input', type, ...attrs }); i.value = value ?? ''; f[k] = i; return i; };
    const comp = el('select', { class: 'select' }, ...COMPETITIONS.filter(c => c.id !== 'free').map(c => el('option', { value: c.id }, L(c.name))));
    f.competitionId = comp;
    const desc = el('textarea', { class: 'input', rows: 3 });
    desc.value = existing?.description || '';
    // Arena: one of the competition's arenas, a different one each round, or a custom arena
    // (a custom arena is saved inside the tournament, so every team plays on the same field).
    const myArenas = listArenas();
    const arenaSel = el('select', { class: 'select' });
    const fillArenas = (keep) => {
      const c = getCompetition(comp.value), n = c.arenaCount || 1;
      arenaSel.replaceChildren(
        ...(n > 1 ? [el('option', { value: 'rotate' }, t('arena_rotate') + ` (${t('arenas_count', { n })})`)] : []),
        ...Array.from({ length: n }, (_, i) => el('option', { value: 'a:' + (i + 1) }, n > 1 ? t('arena_n', { n: i + 1 }) : t('ae_default_arena'))),
        existing?.customArena && !myArenas.some(a => a.id === existing.customArena.id) ? el('option', { value: existing.customArena.id }, existing.customArena.name) : '',
        ...myArenas.map(a => el('option', { value: a.id }, a.name + ' (' + t('rules_' + a.rules) + ')')));
      const want = keep || (n > 1 ? 'rotate' : 'a:1');
      arenaSel.value = [...arenaSel.options].some(o => o.value === want) ? want : arenaSel.options[0].value;
    };
    const s0 = existing?.settings || {};
    const privateBox = el('input', { type: 'checkbox' }); privateBox.checked = !!existing?.private;
    const dropBox = el('input', { type: 'checkbox' });
    const applyDefaults = () => {
      const c = getCompetition(comp.value);
      f.duration.value = c.duration || '';
      f.rounds.value = c.rounds || 1;
      f.width.value = c.limits?.width ? c.limits.width * 100 : '';
      f.length.value = c.limits?.length ? c.limits.length * 100 : '';
      f.height.value = c.limits?.height ? c.limits.height * 100 : '';
      f.mass.value = c.limits?.mass ? Math.round(c.limits.mass * 1000) : '';
      info.textContent = L(c.info);
      dropBox.checked = !!c.dropWorst;
      fillArenas();
    };
    const info = el('p', { class: 'muted' });
    comp.onchange = applyDefaults;
    const s = existing?.settings || {};
    const body = el('div', { class: 'form' },
      field(t('title'), inp('title', 'text', existing?.title || '', { maxlength: 80, placeholder: t('tour_title_ph') })),
      field(t('description'), desc),
      field(t('competition'), comp), info,
      field(t('ae_arena'), arenaSel), el('p', { class: 'muted small' }, t('ae_arena_tour_help'), ' ', el('a', { href: '#/arenas' }, ic('stadium'), t('ae_title'))),
      el('label', { class: 'check' }, dropBox, t('drop_worst')),
      el('label', { class: 'check' }, privateBox, t('private_tour')), el('p', { class: 'muted small' }, t('private_tour_help')),
      el('div', { class: 'grid4' },
        field(t('duration_s'), inp('duration', 'number', s.duration)),
        field(t('rounds_runs'), inp('rounds', 'number', s.rounds, { min: 1, max: 9 })),
        field(t('max_teams'), inp('maxTeams', 'number', existing?.maxTeams ?? 16, { min: 2, max: 128 })),
        field(t('registration_until'), inp('until', 'date', existing?.until || ''))),
      el('h4', {}, t('robot_limits')),
      el('div', { class: 'grid4' },
        field(t('limit_width') + ' (cm)', inp('width', 'number', '')), field(t('limit_length') + ' (cm)', inp('length', 'number', '')),
        field(t('limit_height') + ' (cm)', inp('height', 'number', '')), field(t('limit_mass') + ' (g)', inp('mass', 'number', ''))),
      el('p', { class: 'muted' }, t('limits_note')));
    if (existing) { comp.value = existing.competitionId; comp.disabled = true; }
    applyDefaults();
    if (existing) {
      f.duration.value = s.duration ?? ''; f.rounds.value = s.rounds ?? 1;
      f.width.value = s.limits?.width ? s.limits.width * 100 : ''; f.length.value = s.limits?.length ? s.limits.length * 100 : '';
      f.height.value = s.limits?.height ? s.limits.height * 100 : ''; f.mass.value = s.limits?.mass ? s.limits.mass * 1000 : '';
      dropBox.checked = !!s.dropWorst;
      fillArenas(existing.customArena ? existing.customArena.id : s.arena === 'rotate' ? 'rotate' : s.arena ? 'a:' + s.arena : null);
    }
    // Draft of the form kept in this browser, so a reload or a closed tab does not lose it.
    const draftKey = 'rf:tourDraft:' + (existing?.id || 'new');
    const readForm = () => ({ v: Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value])), desc: desc.value, comp: comp.value, arena: arenaSel.value, priv: privateBox.checked, drop: dropBox.checked });
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (d && Date.now() - d.at < 7 * 864e5) {
        if (!existing && d.comp && d.comp !== comp.value) { comp.value = d.comp; applyDefaults(); }
        for (const [k, v] of Object.entries(d.form.v || {})) if (f[k]) f[k].value = v;
        desc.value = d.form.desc ?? desc.value; privateBox.checked = !!d.form.priv; dropBox.checked = !!d.form.drop;
        if ([...arenaSel.options].some(o => o.value === d.form.arena)) arenaSel.value = d.form.arena;
        toast(t('draft_restored'), 'info');
      }
    } catch {}
    const saveDraft = () => { try { localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), form: readForm() })); } catch {} };
    body.addEventListener('input', saveDraft); body.addEventListener('change', saveDraft);
    const ok = await modal(existing ? t('edit_tournament') : t('new_tournament'), body, [
      { label: t('cancel'), value: false }, { label: existing ? t('save') : t('create'), value: true, cls: 'primary', icon: 'check' }]);
    if (ok === false) localStorage.removeItem(draftKey);
    if (!ok) return;
    const n = (v, k = 1) => (v.value === '' ? null : Number(v.value) / k);
    const data = {
      title: f.title.value.trim().slice(0, 80) || L(getCompetition(comp.value).name),
      description: desc.value.trim().slice(0, 1500),
      competitionId: comp.value,
      maxTeams: Math.max(2, Math.min(128, Number(f.maxTeams.value) || 16)),
      until: f.until.value || null,
      customArena: /^(rotate|a:\d+)$/.test(arenaSel.value) ? null : (myArenas.find(a => a.id === arenaSel.value) || existing?.customArena || null),
      private: privateBox.checked,
      settings: {
        duration: n(f.duration), rounds: Math.max(1, Math.min(9, Number(f.rounds.value) || 1)),
        arena: arenaSel.value === 'rotate' ? 'rotate' : arenaSel.value.startsWith('a:') ? Number(arenaSel.value.slice(2)) : null,
        dropWorst: dropBox.checked,
        limits: { width: n(f.width, 100), length: n(f.length, 100), height: n(f.height, 100), mass: n(f.mass, 1000) }
      }
    };
    try {
      if (existing) { await cloud.updateTournament(existing.id, data); toast(t('saved'), 'ok'); }
      else { const id = await cloud.createTournament(this.app.user, data); location.hash = '#/tournament/' + id; }
      localStorage.removeItem(draftKey);
    } catch (e) { toast(cloudErrorText(e), 'error'); }
    void lang;
  }

  renderOne(id) {
    const { user } = this.app;
    const box = el('div', { class: 'tour-page' }, el('p', { class: 'muted' }, t('loading')));
    this.root.append(el('a', { class: 'back', href: '#/tournaments' }, ic('arrow_back'), t('tournaments')), box);
    let tour = null, entries = [], matches = [];
    const draw = () => {
      if (!tour) { box.replaceChildren(el('p', {}, t('not_found'))); return; }
      const isOwner = tour.ownerUid === user.uid;
      const comp = this._comp(tour);
      box.replaceChildren(
        el('div', { class: 'page-head' },
          el('div', {}, el('h1', {}, tour.title), el('p', { class: 'muted' }, `${L(comp.name)} · ${t('by')} ${tour.ownerName || ''}`), statusChip(tour.status)),
          el('div', { class: 'row-btns' },
            tour.live ? el('a', { class: 'btn live', href: '#/watch/' + encodeURIComponent(tour.live.peerId) }, ic('sensors'), t('watch_live')) : '',
            isOwner ? el('button', { class: 'btn', onclick: () => this.createForm(tour) }, ic('edit'), t('edit')) : '',
            el('button', { class: 'btn', onclick: async () => { const url = location.href.split('#')[0] + '#/tournament/' + tour.id; try { await navigator.clipboard.writeText(url); toast(t('link_copied'), 'ok'); } catch { prompt(t('copy_tour_link'), url); } } }, ic(tour.private ? 'lock' : 'link'), t('copy_tour_link')))),
        tour.description ? el('p', { class: 'lead' }, tour.description) : '',
        rulesBox(comp),
        isOwner ? this.ownerPanel(tour, entries, matches, comp) : this.studentPanel(tour, entries, comp),
        isOwner ? this._bcPanel(tour, comp) : '',
        this.resultsPanel(tour, entries, matches, comp)
      );
    };
    this.subs.push(cloud.watchTournament(id, (x) => { tour = x; draw(); }, (e) => box.replaceChildren(cloudError(e))));
    this.subs.push(cloud.watchEntries(id, (x) => { entries = x; draw(); }, () => {}));
    this.subs.push(cloud.watchMatches(id, (x) => { matches = x; draw(); }, () => {}));
  }

  _bcPanel(tour, comp) {
    if (this._bc?.tid !== tour.id) this._bc = { tid: tour.id, el: broadcastPanel(this.app, tour, comp) };
    return this._bc.el;
  }

  _comp(tour) {
    const c = tour.customArena?.pieces ? customComp(tour.customArena) : getCompetition(tour.competitionId);
    const s = tour.settings || {};
    if (s.duration != null) c.duration = s.duration;
    if (s.rounds) c.rounds = s.rounds;
    c.arenaPlan = tour.customArena?.pieces ? 1 : s.arena || 1;
    if (s.dropWorst != null) c.dropWorst = s.dropWorst;
    if (c.profile === 'rcj' || ['rcj_line', 'rcj_maze'].includes(tour.competitionId)) c.rcjFinal = true;
    if (s.limits) c.limits = s.limits;
    c.pointsToWin = Math.floor((c.rounds || 1) / 2) + 1;
    return c;
  }

  ownerPanel(tour, entries, matches, comp) {
    const pending = entries.filter(e => e.status === 'pending');
    const approved = entries.filter(e => e.status === 'approved');
    const statusSel = el('select', { class: 'select', onchange: () => cloud.updateTournament(tour.id, { status: statusSel.value }) },
      ...['open', 'closed', 'running', 'finished'].map(s => el('option', { value: s }, t('status_' + s))));
    statusSel.value = tour.status;
    const entryRow = (e) => {
      const stats = robotStats(normalizeDesign(e.robot || {}));
      const issues = checkLimits(stats, comp.limits || {});
      return el('div', { class: 'entry' },
        el('div', {}, el('b', {}, e.teamName), el('p', { class: 'muted' }, Object.values(e.memberNames || {}).join(', ')),
          el('p', { class: issues.length ? 'bad' : 'good' }, ic(issues.length ? 'error' : 'check_circle'),
            `${(stats.width * 100).toFixed(1)} × ${(stats.length * 100).toFixed(1)} cm · ${Math.round(stats.mass * 1000)} g` + (issues.length ? ' · ' + t('outside_limits') : ''))),
        statusChip(e.status),
        el('div', { class: 'row-btns' },
          e.status !== 'approved' ? el('button', { class: 'btn small primary', onclick: () => cloud.setEntryStatus(tour.id, e.id, 'approved') }, ic('check'), t('approve')) : '',
          e.status !== 'rejected' ? el('button', { class: 'btn small danger', onclick: () => cloud.setEntryStatus(tour.id, e.id, 'rejected') }, ic('block'), t('reject')) : '',
          el('button', { class: 'btn small', onclick: () => this.testEntry(tour, comp, e) }, ic('play_arrow'), t('test'))));
    };
    return el('section', { class: 'panel-box' },
      el('div', { class: 'page-head' }, el('h2', {}, ic('admin_panel_settings'), t('teacher_panel')), el('label', { class: 'field inline' }, el('span', {}, t('status')), statusSel)),
      el('h3', {}, t('requests'), ` (${pending.length})`),
      pending.length ? el('div', { class: 'entries' }, ...pending.map(entryRow)) : el('p', { class: 'muted' }, t('no_requests')),
      el('h3', {}, t('approved_teams'), ` (${approved.length})`),
      approved.length ? el('div', { class: 'entries' }, ...approved.map(entryRow)) : el('p', { class: 'muted' }, t('none_yet')),
      entries.some(e => e.status === 'rejected') ? el('details', {}, el('summary', {}, t('rejected_teams')), el('div', { class: 'entries' }, ...entries.filter(e => e.status === 'rejected').map(entryRow))) : '',
      el('div', { class: 'row-btns' },
        el('button', { class: 'btn primary', disabled: approved.length < (comp.robots > 1 ? 2 : 1), onclick: () => this.makeSchedule(tour, approved, comp) }, ic('account_tree'), comp.robots > 1 ? t('make_bracket') : t('make_runs')),
        el('button', { class: 'btn', onclick: async () => { if (await confirmDialog(t('delete_tournament_q'))) { await cloud.deleteTournament(tour.id); location.hash = '#/tournaments'; } } }, ic('delete'), t('delete'))));
  }

  studentPanel(tour, entries, comp) {
    const teams = this.app.teams || [];
    const mine = entries.filter(e => teams.some(tm => tm.id === e.teamId));
    const box = el('section', { class: 'panel-box' }, el('h2', {}, ic('groups'), t('your_team')));
    if (!teams.length) {
      box.append(el('p', {}, t('need_team')), el('a', { class: 'btn primary', href: '#/team' }, ic('group_add'), t('create_or_join_team')));
      return box;
    }
    for (const team of teams) {
      const entry = mine.find(e => e.teamId === team.id);
      const stats = robotStats(this.app.project.design);
      const issues = checkLimits(stats, comp.limits || {});
      const usingTeamProject = this.app.cloudProjectId === team.projectId;
      box.append(el('div', { class: 'entry' },
        el('div', {}, el('b', {}, team.name), el('p', { class: 'muted' }, Object.values(team.memberNames || {}).join(', '))),
        entry ? statusChip(entry.status) : el('span', { class: 'chip' }, t('not_registered')),
        el('div', { class: 'row-btns' },
          !usingTeamProject ? el('button', { class: 'btn small', onclick: () => this.app.openTeamProject(team) }, ic('folder_open'), t('open_team_robot')) : '',
          usingTeamProject && tour.status === 'open' ? el('button', { class: 'btn small primary', onclick: async () => {
            if (issues.length && !(await confirmDialog(t('outside_limits_q')))) return;
            try {
              await cloud.submitEntry(this.app.user, tour.id, team, { robot: this.app.project.design, program: robotProgram(this.app.project) });
              toast(entry ? t('robot_updated') : t('request_sent'), 'ok');
            } catch (e) { toast(cloudErrorText(e), 'error'); }
          } }, ic(entry ? 'sync' : 'how_to_reg'), entry ? t('send_new_version') : t('register_team')) : '',
          entry && entry.status === 'pending' ? el('button', { class: 'btn small', onclick: () => cloud.withdrawEntry(tour.id, team.id) }, ic('undo'), t('withdraw')) : '')));
      if (usingTeamProject && issues.length) box.append(el('p', { class: 'bad' }, ic('warning'), issues.map(i => `${t('limit_' + i.key)} ${i.value} > ${i.max}`).join(' · ')));
    }
    if (tour.status !== 'open') box.append(el('p', { class: 'muted' }, t('registration_closed')));
    box.append(el('p', { class: 'muted' }, t('approval_note')));
    return box;
  }

  // RoboCup Junior: each round compared with the best score of that round, worst round left out,
  // plus the judges' rubrics (TDP, video, poster) and technical challenge.
  _rcjRanking(tour, matches, name, isOwner, entries) {
    const done = matches.filter(m => m.status === 'done' && m.a);
    const teams = done.map(m => ({ id: m.a, rounds: (m.rounds?.length ? m.rounds : [m.score]).map(Number) }));
    const judged = tour.judged || {};
    const { rows, hasJudges } = rcjRanking(teams, judged);
    const n = Math.max(0, ...teams.map(x => x.rounds.length));
    const head = [t('team'), ...Array.from({ length: n }, (_, i) => `${t('round')} ${i + 1}`), t('rcj_field'), ...(hasJudges ? [t('rcj_rubrics'), t('rcj_tc')] : []), t('rcj_total')];
    const table = el('table', { class: 'rank-table' },
      el('thead', {}, el('tr', {}, ...head.map(h => el('th', {}, h)))),
      el('tbody', {}, ...rows.map((r, i) => el('tr', {},
        el('td', {}, el('b', {}, `${i + 1}. ${name(r.id)}`)),
        ...r.norm.map((v, k) => el('td', { title: String(teams.find(x => x.id === r.id).rounds[k] ?? '') }, v.toFixed(1))),
        el('td', {}, r.field.toFixed(1)), ...(hasJudges ? [el('td', {}, r.rubrics.toFixed(1)), el('td', {}, r.tc.toFixed(1))] : []),
        el('td', {}, el('b', {}, r.total.toFixed(1)))))));
    const box = el('div', {}, el('h3', {}, t('ranking')), el('p', { class: 'muted small' }, t(hasJudges ? 'rcj_rank_help' : 'rcj_rank_help_field')), table);
    if (isOwner) {
      const ids = [...new Set([...entries.filter(e => e.status === 'approved').map(e => e.id), ...done.map(m => m.a)])];
      const inputs = {};
      const num = (id, k) => { const i = el('input', { class: 'input', type: 'number', min: 0, step: 0.5, value: judged[id]?.[k] ?? '' }); inputs[id] ??= {}; inputs[id][k] = i; return i; };
      box.append(el('details', { class: 'judges' }, el('summary', {}, ic('rate_review'), t('rcj_judges')),
        el('p', { class: 'muted small' }, t('rcj_judges_help')),
        el('table', { class: 'rank-table' }, el('thead', {}, el('tr', {}, ...[t('team'), 'TDP', t('rcj_video'), t('rcj_poster'), t('rcj_tc')].map(h => el('th', {}, h)))),
          el('tbody', {}, ...ids.map(id => el('tr', {}, el('td', {}, name(id)), ...['tdp', 'video', 'poster', 'tc'].map(k => el('td', {}, num(id, k))))))),
        el('button', { class: 'btn primary', onclick: async () => {
          const out = {};
          for (const [id, ks] of Object.entries(inputs)) for (const [k, i] of Object.entries(ks)) if (i.value !== '') { out[id] ??= {}; out[id][k] = Number(i.value); }
          try { await cloud.updateTournament(tour.id, { judged: out }); toast(t('saved'), 'ok'); } catch (e) { toast(cloudErrorText(e), 'error'); }
        } }, ic('save'), t('save'))));
    }
    return box;
  }

  resultsPanel(tour, entries, matches, comp) {
    if (!matches.length) return '';
    const isOwner = tour.ownerUid === this.app.user.uid;
    const byId = Object.fromEntries(entries.map(e => [e.id, e]));
    const name = (id) => (id ? byId[id]?.teamName || '?' : t('bye'));
    const rows = matches.map((m) => el('div', { class: 'match' + (m.status === 'done' ? ' done' : '') },
      el('span', { class: 'round' }, m.label || ''),
      comp.robots > 1
        ? el('span', { class: 'vs' }, el('b', { class: m.winner === m.a ? 'win' : '' }, name(m.a)), ` ${m.scoreA ?? ''} × ${m.scoreB ?? ''} `, el('b', { class: m.winner === m.b ? 'win' : '' }, name(m.b)))
        : el('span', { class: 'vs' }, el('b', {}, name(m.a)), m.status === 'done' ? ` · ${m.score} ${t('points')}${m.rounds?.length > 1 ? ' (' + m.rounds.join(' / ') + ')' : ''} · ${fmtTime(m.time)}` : ''),
      m.status === 'done' ? el('span', { class: 'chip ok' }, ic('check'), t('done')) : isOwner && m.a && (comp.robots === 1 || m.b) ? el('button', { class: 'btn small primary', onclick: () => this.playMatch(tour, comp, m, byId, matches) }, ic('play_arrow'), t('play')) : ''));
    const ranking = comp.robots === 1 ? (comp.rcjFinal ? this._rcjRanking(tour, matches, name, isOwner, entries) : el('div', {}, el('h3', {}, t('ranking')), el('ol', { class: 'ranking' },
      ...matches.filter(m => m.status === 'done').sort((a, b) => (b.score - a.score) || (a.time - b.time)).map(m => el('li', {}, el('b', {}, name(m.a)), ` ${m.score} ${t('points')} · ${fmtTime(m.time)}`))))) : '';
    return el('section', { class: 'panel-box' }, el('h2', {}, ic('scoreboard'), comp.robots > 1 ? t('bracket') : t('runs')), el('div', { class: 'matches' }, ...rows), ranking);
  }

  async makeSchedule(tour, approved, comp) {
    const ids = approved.map(e => e.id).sort(() => Math.random() - 0.5);
    let matches = [];
    if (comp.robots > 1) {
      let size = 1; while (size < ids.length) size *= 2;
      const slots = ids.concat(Array(size - ids.length).fill(null));
      const rounds = Math.log2(size);
      for (let i = 0; i < size / 2; i++) {
        const a = slots[i * 2], b = slots[i * 2 + 1];
        matches.push({ round: 1, slot: i, label: roundLabel(1, rounds), a, b, status: !a || !b ? 'done' : 'ready', winner: !b ? a : !a ? b : null });
      }
      for (let r = 2; r <= rounds; r++) for (let i = 0; i < size / 2 ** r; i++) matches.push({ round: r, slot: i, label: roundLabel(r, rounds), a: null, b: null, status: 'waiting', winner: null });
      matches = advance(matches);
    } else {
      matches = ids.map((id, i) => ({ round: 1, slot: i, label: `${t('run')} ${i + 1}`, a: id, status: 'ready' }));
    }
    if (!(await confirmDialog(t('schedule_q')))) return;
    await cloud.saveMatches(tour.id, matches);
    await cloud.updateTournament(tour.id, { status: 'running' });
  }

  async testEntry(tour, comp, e) {
    const robots = [{ name: e.teamName, color: '#2f6fed', design: e.robot, program: e.program }];
    this.openArena(tour, comp, robots, { title: `${t('test')}: ${e.teamName}` });
  }

  async playMatch(tour, comp, m, byId, matches) {
    const A = byId[m.a], B = m.b ? byId[m.b] : null;
    const robots = [{ name: A.teamName, color: '#2f6fed', design: A.robot, program: A.program }];
    if (B) robots.push({ name: B.teamName, color: '#e04f5f', design: B.robot, program: B.program });
    this.openArena(tour, comp, robots, {
      title: `${m.label}: ${A.teamName}${B ? ' × ' + B.teamName : ''}`,
      rounds: comp.rounds || 1,
      onResult: async (res) => {
        if (B) {
          const winner = res.wins[0] > res.wins[1] ? m.a : res.wins[1] > res.wins[0] ? m.b : null;
          if (!winner) { toast(t('need_winner'), 'error'); return false; }
          await cloud.updateMatch(tour.id, m.id, { status: 'done', winner, scoreA: res.wins[0], scoreB: res.wins[1] });
          const all = matches.map(x => (x.id === m.id ? { ...x, status: 'done', winner } : x));
          const next = advance(all);
          for (const x of next) {
            const old = matches.find(o => o.id === x.id);
            if (old && (old.a !== x.a || old.b !== x.b || old.status !== x.status)) await cloud.updateMatch(tour.id, x.id, { a: x.a, b: x.b, status: x.status, winner: x.winner ?? null });
          }
        } else {
          await cloud.updateMatch(tour.id, m.id, { status: 'done', score: res.total, rounds: res.roundScores, time: Math.round(res.time * 100) / 100, progress: res.status.progress[0] });
        }
        return true;
      }
    });
  }

  // Full-screen arena for a tournament match, with rounds and live broadcast.
  openArena(tour, comp, robots, { title, rounds = 1, onResult } = {}) {
    const stage = el('div', { class: 'stage' });
    const wins = robots.map(() => 0);
    let round = 1, last = null;
    const roundScores = [], roundTimes = [];
    // each round can be on a different arena (OBR and RoboCup: 3 rounds on 3 arenas)
    const compFor = (r) => withArena(comp, comp.arenaPlan === 'rotate' ? r : Number(comp.arenaPlan) || 1);
    const total = () => {
      const sc = roundScores.slice();
      if (comp.dropWorst && sc.length > 2) sc.splice(sc.indexOf(Math.min(...sc)), 1);
      return Math.round(sc.reduce((a, b) => a + b, 0) * 10) / 10;
    };
    const winsEl = el('span', { class: 'chip' });
    const updWins = () => {
      const cr = compFor(round);
      const arenaTxt = cr.arenaNo ? ' · ' + t('arena_n', { n: cr.arenaNo }) : '';
      winsEl.textContent = robots.length > 1 ? `${t('round')} ${round}/${rounds} · ${wins.join(' × ')}${arenaTxt}`
        : rounds > 1 ? `${t('round')} ${round}/${rounds}${arenaTxt}` + (roundScores.length ? ' · ' + t('round_scores', { list: roundScores.join(' / ') }) + ' = ' + total() : '') : arenaTxt.slice(3);
    };
    const lopBtn = el('button', { class: 'btn', title: t('lop_tip'), onclick: () => runner.match?.sim?.rules.report(0, 'lop') }, ic('replay'), t('lop_btn'));
    const viewers = el('span', { class: 'chip', hidden: true });
    const bcl = runnerListeners(this.app, tour);
    const liveState = () => {
      const bc = currentBroadcast(this.app, tour.id);
      liveBtn.classList.toggle('live', !!bc);
      viewers.hidden = !bc;
      if (bc) viewers.textContent = `${bc.viewers} ${t('viewers')}`;
    };
    const liveBtn = el('button', { class: 'btn', title: t('broadcast_title'), onclick: async () => {
      if (currentBroadcast(this.app, tour.id)) await stopBroadcast(this.app);
      else { await startBroadcast(this.app, tour); if (runner.setup) bcl.onSetup(runner.setup); }
      liveState();
    } }, ic('sensors'), t('broadcast'));
    const liveTimer = setInterval(liveState, 1000);
    const startBtn = el('button', { class: 'btn primary', onclick: () => go() }, ic('play_arrow'), t('start'));
    const saveBtn = el('button', { class: 'btn', hidden: !onResult, disabled: true, onclick: async () => {
      if (await onResult({ wins, status: last, total: total(), roundScores: roundScores.slice(), time: roundTimes.reduce((a, b) => a + b, 0) })) { toast(t('result_saved'), 'ok'); close(); }
    } }, ic('save'), t('save_result'));
    lopBtn.hidden = (typeof comp.arena === 'object' ? comp.arena.rules : getArena(compFor(1).arena).rules) !== 'rescue_line';
    const bar = el('div', { class: 'run-bar' }, el('b', {}, title), winsEl, el('span', { class: 'grow' }), viewers, liveBtn, lopBtn, startBtn, saveBtn,
      el('button', { class: 'icon-btn', title: t('close'), onclick: () => close() }, ic('close')));
    const overlay = el('div', { class: 'fullscreen' }, bar, stage);
    document.body.append(overlay);
    const runner = new ArenaRunner(stage, {
      listeners: { onSetup: (s) => bcl.onSetup(s), onFrame: (tf, st) => bcl.onFrame(tf, st) },
      events: {
        onEnd: (st) => {
          last = st;
          if (st.winner != null && robots.length > 1) wins[st.winner]++;
          if (robots.length < 2) { roundScores.push(st.scores[0]); roundTimes.push(st.t); }
          updWins();
          const pointsToWin = Math.floor(rounds / 2) + 1;
          const decided = robots.length < 2 ? round >= rounds : wins.some(w => w >= pointsToWin) || round >= rounds;
          if (decided) { saveBtn.disabled = false; startBtn.hidden = true; }
          else { round++; startBtn.replaceChildren(ic('skip_next'), t('next_round')); updWins(); runner.preview(compFor(round), robots); }
          bcl.info({ wins: wins.slice(), round });
        }
      }
    });
    const go = () => { runner.start(compFor(round), robots).catch(e => toast(String(e.message || e), 'error')); };
    const close = () => { clearInterval(liveTimer); runner.stop(); runner.vp.dispose(); overlay.remove(); bcl.idle({ last: title }); };
    updWins();
    liveState();
    runner.preview(compFor(1), robots);
  }
}

function roundLabel(r, total) {
  const left = total - r;
  if (left === 0) return t('final');
  if (left === 1) return t('semifinal');
  if (left === 2) return t('quarterfinal');
  return `${t('round')} ${r}`;
}

// Moves winners to the next round of a single-elimination bracket.
export function advance(matches) {
  const out = matches.map(m => ({ ...m }));
  const find = (r, s) => out.find(m => m.round === r && m.slot === s);
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of out) {
      if (m.round === 1) continue;
      const a = find(m.round - 1, m.slot * 2), b = find(m.round - 1, m.slot * 2 + 1);
      const wa = a?.status === 'done' ? a.winner : null, wb = b?.status === 'done' ? b.winner : null;
      if (m.a !== wa || m.b !== wb) { m.a = wa; m.b = wb; changed = true; }
      if (m.status !== 'done') {
        const st = a?.status === 'done' && b?.status === 'done' ? ((!wa || !wb) ? 'done' : 'ready') : 'waiting';
        if (st !== m.status) { m.status = st; if (st === 'done') m.winner = wa || wb; changed = true; }
      }
    }
  }
  return out;
}

function rulesBox(comp) {
  const lim = comp.limits || {};
  const items = [];
  if (comp.duration) items.push(`${t('duration')}: ${fmtTime(comp.duration)}`);
  if (comp.robots > 1) items.push(`${t('rounds')}: ${comp.rounds || 1}`);
  if (lim.width) items.push(`${t('limit_width')}: ${lim.width * 100} cm`);
  if (lim.length) items.push(`${t('limit_length')}: ${lim.length * 100} cm`);
  if (lim.height) items.push(`${t('limit_height')}: ${lim.height * 100} cm`);
  if (lim.mass) items.push(`${t('limit_mass')}: ${Math.round(lim.mass * 1000)} g`);
  return el('div', { class: 'rules' }, el('p', {}, L(comp.info)), el('div', { class: 'chips' }, ...items.map(x => el('span', { class: 'chip' }, x))));
}

function field(label, control) { return el('label', { class: 'field' }, el('span', {}, label), control); }

export function signInCard(app, why) {
  return el('div', { class: 'center-card' },
    ic('account_circle', 'huge'), el('h2', {}, t('sign_in_title')), el('p', {}, why),
    el('div', { class: 'row-btns center' },
      el('button', { class: 'btn primary big', onclick: () => app.signIn('signin') }, ic('login'), t('sign_in')),
      el('button', { class: 'btn big', onclick: () => app.signIn('create') }, ic('person_add'), t('create_account'))),
    el('p', { class: 'muted' }, t('offline_note')));
}

export function roleCard(app) {
  const choose = async (role) => { await cloud.setRole(app.user.uid, role); app.profile = { ...app.profile, role }; app.route(); };
  return el('div', { class: 'center-card' },
    el('h2', {}, t('who_are_you')), el('p', {}, t('role_note')),
    el('div', { class: 'role-pick' },
      el('button', { class: 'role', onclick: () => choose('student') }, ic('school', 'huge'), el('b', {}, t('role_student')), el('span', {}, t('role_student_desc'))),
      el('button', { class: 'role', onclick: () => choose('teacher') }, ic('co_present', 'huge'), el('b', {}, t('role_teacher')), el('span', {}, t('role_teacher_desc')))));
}

export function cloudErrorText(e) {
  const code = String(e?.code || e?.message || e);
  if (/permission/i.test(code)) return t('err_permission');
  if (/relays_unreachable|unavailable|network|offline/i.test(code)) return t('err_offline');
  if (/invalid_code/.test(code)) return t('err_invalid_code');
  if (/not-found/.test(code)) return t('not_found');
  return t('err_generic') + ' (' + code.slice(0, 80) + ')';
}
function cloudError(e) { return el('div', { class: 'notice bad' }, ic('cloud_off'), cloudErrorText(e)); }
