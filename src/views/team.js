// Teams: create a team, invite classmates with a code, and open the shared robot.
import * as cloud from '../cloud/store.js';
import { signInCard, roleCard, cloudErrorText } from './tournaments.js';
import { t } from '../i18n.js';
import { el, ic, toast, confirmDialog, pick } from '../ui/dom.js';

export class TeamView {
  constructor(root, app) { this.root = root; this.app = app; root.className = 'view page'; }

  async render() {
    const app = this.app;
    this.root.replaceChildren();
    if (!navigator.onLine) this.root.append(el('div', { class: 'notice warn' }, ic('wifi_off'), t('offline_need_net')));
    if (!app.user) return this.root.append(signInCard(app, t('team_signin_why')));
    if (!app.profile?.role) return this.root.append(roleCard(app));
    const list = el('div', { class: 'cards' }, el('p', { class: 'muted' }, t('loading')));
    const code = el('input', { class: 'input code-input', maxlength: 16, placeholder: 'XXXX-XXXX-XXXX' });
    this.root.append(
      el('div', { class: 'page-head' }, el('h1', {}, ic('groups'), t('my_teams'))),
      el('p', { class: 'lead' }, t('team_lead')),
      el('div', { class: 'team-actions' },
        el('div', { class: 'panel-box' }, el('h3', {}, ic('group_add'), t('create_team')), el('p', { class: 'muted' }, t('create_team_note')),
          el('button', { class: 'btn primary', onclick: async () => {
            const name = await pick(t('create_team'), t('team_name'));
            if (!name) return;
            try { await cloud.createTeam(app.user, name); toast(t('team_created'), 'ok'); await app.loadTeams(); this.render(); } catch (e) { toast(cloudErrorText(e), 'error'); }
          } }, ic('add'), t('create_team'))),
        el('div', { class: 'panel-box' }, el('h3', {}, ic('key'), t('join_team')), el('p', { class: 'muted' }, t('join_team_note')),
          el('div', { class: 'row-btns' }, code, el('button', { class: 'btn primary', onclick: async () => {
            try { await cloud.joinTeam(app.user, code.value); toast(t('joined_team'), 'ok'); await app.loadTeams(); this.render(); } catch (e) { toast(cloudErrorText(e), 'error'); }
          } }, ic('login'), t('join'))))),
      el('h2', {}, t('your_teams')), list);
    try {
      await app.loadTeams();
      const teams = app.teams;
      list.replaceChildren(...(teams.length ? teams.map(tm => el('div', { class: 'card team' },
        el('div', { class: 'card-top' }, ic('smart_toy'), app.cloudProjectId === tm.projectId ? el('span', { class: 'chip ok' }, t('open_now')) : ''),
        el('h3', {}, tm.name),
        el('p', { class: 'muted' }, Object.values(tm.memberNames || {}).join(', ')),
        el('div', { class: 'kv' }, el('span', {}, t('invite_code')), el('b', { class: 'mono' }, tm.code),
          el('button', { class: 'icon-btn small', title: t('copy'), onclick: () => { navigator.clipboard?.writeText(tm.code); toast(t('copied')); } }, ic('content_copy'))),
        el('div', { class: 'row-btns' },
          el('button', { class: 'btn primary', onclick: () => app.openTeamProject(tm) }, ic('build'), t('work_on_robot')),
          el('button', { class: 'btn', onclick: async () => { if (await confirmDialog(t('leave_team_q'))) { await cloud.leaveTeam(app.user, tm); await app.loadTeams(); this.render(); } } }, ic('logout'), t('leave'))))) : [el('p', { class: 'muted' }, t('no_teams'))]));
    } catch (e) { list.replaceChildren(el('div', { class: 'notice bad' }, ic('cloud_off'), cloudErrorText(e))); }
  }
}
