// Home page with a live 3D demo match running in the hero.
import { ArenaRunner } from './arenarun.js';
import { getCompetition, COMPETITIONS } from '../core/competitions.js';
import { PRESETS } from '../core/robot.js';
import { EXAMPLES } from '../examples.js';
import { t, getLang } from '../i18n.js';
import { el, ic } from '../ui/dom.js';

const RELEASES = 'https://github.com/iagolirapasssos/roboforge-arena/releases/latest';
// inside the Windows, Mac, Linux, Android or iOS app
export const IN_APP = typeof location !== 'undefined' && (location.protocol === 'app:' || !!window.Capacitor?.isNativePlatform?.());
const DONATE = 'https://buy.stripe.com/14A8wO2Efb9teHd2JK04802';

const L = (o) => o?.[getLang()] || o?.en || '';
const DEMOS = [
  () => { const ex = EXAMPLES.find(e => e.id === 'sumo').code; return { comp: getCompetition('sumo_3kg'), robots: [
    { name: 'Titan', color: '#2f6fed', design: PRESETS.sumo(), program: { lang: 'python', source: ex.python } },
    { name: 'Vulcan', color: '#e04f5f', design: { ...PRESETS.sumo(), parts: PRESETS.sumo().parts.map(p => (p.name === 'Chassis' ? { ...p, color: '#e04f5f' } : p)) }, program: { lang: 'javascript', source: ex.javascript.replace('girarDireita(35)', 'girarEsquerda(30)') } }] }; },
  () => ({ comp: getCompetition('line_race'), robots: [{ name: 'Flash', color: '#1aa37a', design: PRESETS.line(), program: { lang: 'portugol', source: EXAMPLES[0].code.portugol } }] })
];

const ICONS = { sumo_mini: 'sports_kabaddi', sumo_3kg: 'sports_mma', combat: 'swords', rcj_line: 'route', rcj_maze: 'grid_view', obr: 'flag', line_race: 'speed', maze_free: 'explore', rescue_room: 'pan_tool', free: 'sports_esports' };

export class HomeView {
  constructor(root, app) {
    this.app = app;
    root.className = 'view home';
    const heroStage = el('div', { class: 'hero-stage' });
    const langs = [
      ['extension', t('lang_blocks'), t('home_blocks_desc')],
      ['javascript', 'JavaScript', t('home_js_desc')],
      ['code', 'Python', t('home_py_desc')],
      ['translate', 'Portugol', t('home_pg_desc')]
    ];
    const feats = [
      ['precision_manufacturing', t('feat_build'), t('feat_build_desc')],
      ['sensors', t('feat_sensors'), t('feat_sensors_desc')],
      ['back_hand', t('feat_claws'), t('feat_claws_desc')],
      ['bolt', t('feat_fast'), t('feat_fast_desc')],
      ['groups', t('feat_team'), t('feat_team_desc')],
      ['live_tv', t('feat_live'), t('feat_live_desc')],
      ['install_desktop', t('feat_pwa'), t('feat_pwa_desc')],
      ['shield', t('feat_safe'), t('feat_safe_desc')]
    ];
    const sample = {
      python: 'while True:\n    if distancia(1) < 30:\n        girarGraus(90)\n    else:\n        frente(60)',
      portugol: 'enquanto (verdadeiro) {\n  se (distancia(1) < 30) {\n    girarGraus(90)\n  } senao {\n    frente(60)\n  }\n}',
      javascript: 'while (true) {\n  if (distancia(1) < 30) girarGraus(90);\n  else frente(60);\n}'
    };
    const codeBox = el('pre', { class: 'code-sample' }, sample.python);
    const codeTabs = el('div', { class: 'tabs small' }, ...Object.keys(sample).map((k, i) => el('button', { class: 'tab' + (i === 0 ? ' on' : ''), onclick: (e) => {
      codeBox.textContent = sample[k];
      codeTabs.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b === e.currentTarget));
    } }, k === 'javascript' ? 'JavaScript' : k === 'python' ? 'Python' : 'Portugol')));

    root.replaceChildren(
      el('section', { class: 'hero' },
        heroStage,
        el('div', { class: 'hero-text' },
          el('span', { class: 'kicker' }, ic('auto_awesome'), t('home_kicker')),
          el('h1', {}, t('home_title_1'), el('em', {}, t('home_title_2'))),
          el('p', { class: 'lead' }, t('home_lead')),
          el('div', { class: 'cta' },
            el('a', { class: 'btn primary big', href: '#/build' }, ic('rocket_launch'), t('home_cta_start')),
            el('a', { class: 'btn big ghost', href: '#/tournaments' }, ic('emoji_events'), t('home_cta_tournaments')),
            el('a', { class: 'btn big ghost', href: '#/docs' }, ic('menu_book'), t('nav_docs'))),
          el('div', { class: 'hero-stats' },
            el('div', {}, el('b', {}, '4'), el('span', {}, t('home_stat_langs'))),
            el('div', {}, el('b', {}, String(COMPETITIONS.length - 1)), el('span', {}, t('home_stat_modes'))),
            el('div', {}, el('b', {}, '100%'), el('span', {}, t('home_stat_free')))))),
      el('section', { class: 'band' },
        el('h2', {}, t('home_how_title')),
        el('div', { class: 'steps' },
          step(1, 'precision_manufacturing', t('home_step1'), t('home_step1_desc')),
          step(2, 'code_blocks', t('home_step2'), t('home_step2_desc')),
          step(3, 'science', t('home_step3'), t('home_step3_desc')),
          step(4, 'emoji_events', t('home_step4'), t('home_step4_desc')))),
      el('section', { class: 'band' },
        el('h2', {}, t('home_comp_title')), el('p', { class: 'lead center' }, t('home_comp_lead')),
        el('div', { class: 'comp-grid' }, ...COMPETITIONS.filter(c => c.id !== 'free').map(c => el('a', { class: 'comp-card', href: '#/program', onclick: () => localStorage.setItem('rf:comp', c.id) },
          ic(ICONS[c.id] || 'emoji_events'), el('h3', {}, L(c.name)), el('p', {}, L(c.info)), el('span', { class: 'chip' }, c.robots > 1 ? t('two_robots') : t('one_robot')))))),
      el('section', { class: 'band split' },
        el('div', {}, el('h2', {}, t('home_lang_title')), el('p', { class: 'lead' }, t('home_lang_lead')),
          el('div', { class: 'lang-list' }, ...langs.map(([i, n, d]) => el('div', { class: 'lang-item' }, ic(i), el('div', {}, el('b', {}, n), el('p', {}, d)))))),
        el('div', { class: 'code-card' }, codeTabs, codeBox, el('p', { class: 'muted' }, t('home_same_robot')))),
      el('section', { class: 'band' },
        el('h2', {}, t('home_feat_title')),
        el('div', { class: 'feat-grid' }, ...feats.map(([i, h, d]) => el('div', { class: 'feat' }, ic(i), el('h3', {}, h), el('p', {}, d))))),
      el('section', { class: 'band school' },
        el('div', { class: 'school-card' },
          el('div', {}, el('h2', {}, ic('co_present'), t('home_teacher_title')), el('ul', {}, ...['home_teacher_1', 'home_teacher_2', 'home_teacher_3', 'home_teacher_4'].map(k => el('li', {}, ic('check'), t(k))))),
          el('div', {}, el('h2', {}, ic('school'), t('home_student_title')), el('ul', {}, ...['home_student_1', 'home_student_2', 'home_student_3', 'home_student_4'].map(k => el('li', {}, ic('check'), t(k)))))),
        el('div', { class: 'cta center' }, el('a', { class: 'btn primary big', href: '#/team' }, ic('group_add'), t('home_cta_team')), el('a', { class: 'btn big ghost', href: '#/tournaments' }, ic('add_circle'), t('home_cta_teacher')))),
      IN_APP ? '' : el('section', { class: 'band apps-band' },
        el('div', { class: 'donate-card' }, ic('install_desktop'),
          el('div', {}, el('h2', {}, t('download_apps')), el('p', {}, t('download_apps_text'))),
          el('div', { class: 'row-btns' },
            ...[['desktop_windows', 'Windows'], ['laptop_mac', 'Mac'], ['computer', 'Linux'], ['android', 'Android'], ['phone_iphone', 'iOS']].map(([i, n]) =>
              el('a', { class: 'btn', href: RELEASES, target: '_blank', rel: 'noopener' }, ic(i), n))))),
      el('section', { class: 'band donate-band' },
        el('div', { class: 'donate-card' }, ic('volunteer_activism'),
          el('div', {}, el('h2', {}, t('donate_title')), el('p', {}, t('donate_text'))),
          el('a', { class: 'btn primary big', href: DONATE, target: '_blank', rel: 'noopener' }, ic('favorite'), t('donate')))),
      el('footer', { class: 'foot' },
        el('div', {}, el('b', {}, 'RoboForge Arena'), ' · ', t('home_footer')),
        el('div', {}, el('a', { href: 'https://github.com/iagolirapasssos/roboforge-arena', target: '_blank', rel: 'noopener' }, ic('code'), 'GitHub'), ' · ',
          el('a', { href: 'mailto:iagolirapassos@gmail.com' }, ic('mail'), 'iagolirapassos@gmail.com'), ' · ',
          el('a', { href: DONATE, target: '_blank', rel: 'noopener' }, ic('volunteer_activism'), t('donate')), ' · ',
          el('a', { href: '#/docs' }, t('nav_docs')), ' · ', t('license_short')))
    );
    this.runner = new ArenaRunner(heroStage);
    this.runner.showRays = false;
    this.runner.board.hidden = true;
    this.demo = 0;
    this.runner.events.onEnd = () => { this.runner.banner.hidden = true; setTimeout(() => this.play(), 1800); };
  }

  async play() {
    if (this.hidden) return;
    const d = DEMOS[this.demo++ % DEMOS.length]();
    try {
      await this.runner.start(d.comp, d.robots, { mute: true });
      this.runner.banner.hidden = true;
      const a = this.runner.setup;
      const [W] = d.comp.arena === 'line' ? [3] : [1.6];
      this.runner.vp.camera.position.set(W * 0.6, W * 0.45, W * 0.7);
      this.runner.vp.controls.autoRotate = true;
      this.runner.vp.controls.autoRotateSpeed = 0.6;
      clearTimeout(this.cut);
      this.cut = setTimeout(() => { if (this.runner.match?.running) { this.runner.stop(); this.play(); } }, 26000);
      void a;
    } catch (e) { console.warn(e); }
  }

  show() { this.hidden = false; this.runner.show(); if (!this.runner.match) this.play(); }
  hide() { this.hidden = true; this.runner.stop(); this.runner.hide(); clearTimeout(this.cut); }
}

function step(n, icon, title, desc) {
  return el('div', { class: 'step' }, el('span', { class: 'num' }, String(n)), ic(icon), el('h3', {}, title), el('p', {}, desc));
}
