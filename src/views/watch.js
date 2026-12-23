// Live viewer: anyone with the link watches the match as it happens.
import { Viewport } from '../render/viewport.js';
import { SimScene } from '../render/simscene.js';
import { LiveViewer } from '../net/live.js';
import { fmtTime } from './arenarun.js';
import { t, getLang } from '../i18n.js';
import { el, ic } from '../ui/dom.js';

export class WatchView {
  constructor(root) { this.root = root; root.className = 'view watch'; }

  open(peerId) {
    this.close();
    const stage = el('div', { class: 'stage arena-stage' });
    const status = el('div', { class: 'watch-status' }, ic('hourglass_top'), t('connecting'));
    const title = el('h2', {}, t('live_match'));
    const board = el('div', { class: 'scoreboard' });
    const banner = el('div', { class: 'banner', hidden: true });
    stage.append(board, banner);
    this.root.replaceChildren(el('div', { class: 'watch-head' }, el('span', { class: 'chip live' }, ic('sensors'), t('live')), title, status), stage);
    this.vp = new Viewport(stage);
    this.scene = new SimScene(this.vp);
    let robots = [], compName = '';
    this.vp.onFrame.push((dt) => this.scene.update(dt));
    this.viewer = new LiveViewer(peerId, {
      onStatus: (s) => { status.replaceChildren(ic(s === 'connected' ? 'check_circle' : s === 'not_found' || s === 'ended' ? 'portable_wifi_off' : 'hourglass_top'), t('live_' + s)); },
      onSetup: (m) => {
        robots = m.setup.robots;
        compName = m.setup.comp?.name?.[getLang()] || m.setup.comp?.name?.en || '';
        title.textContent = m.title || compName;
        this.scene.load(m.setup);
        banner.hidden = true;
      },
      onInfo: (m) => { if (m.wins) title.textContent = `${title.textContent.split(' · ')[0]} · ${m.wins.join(' × ')}`; },
      onFrame: (tf, st) => {
        this.scene.pushFrame(tf);
        if (!st) return;
        board.replaceChildren(
          el('div', { class: 'sb-head' }, el('span', {}, compName), el('span', { class: 'clock' }, ic('timer'), fmtTime(st.timeLeft ?? st.t))),
          ...robots.map((r, i) => el('div', { class: 'sb-row' }, el('span', { class: 'dot', style: `background:${r.color}` }), el('span', { class: 'sb-name' }, r.name), el('b', {}, String(st.scores?.[i] ?? 0)))));
        if (st.state === 'finished') {
          banner.replaceChildren(el('h2', {}, st.winner != null && robots.length > 1 ? t('winner_is', { name: robots[st.winner]?.name }) : t('finished')), el('p', {}, t('reason_' + (st.reason || 'stopped'))));
          banner.hidden = false;
        } else banner.hidden = true;
      }
    });
    this.viewer.open();
  }

  close() { this.viewer?.close(); this.vp?.dispose(); this.viewer = null; this.vp = null; }
}
