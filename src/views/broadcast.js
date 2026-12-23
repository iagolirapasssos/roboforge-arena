// Live broadcast of a tournament with a stream key, like a YouTube stream key.
// The teacher's computer runs the matches and sends the robots' positions to every
// camera page. Each camera page renders its own angle, so OBS (Browser source) or
// Kastel (share the tab) can mix several angles of the same arena.
import * as cloud from '../cloud/store.js';
import { LiveHost, streamPeerId, camLink, liveLink } from '../net/live.js';
import { t } from '../i18n.js';
import { el, ic, toast, confirmDialog } from '../ui/dom.js';

export const CAMERAS = [
  { id: 'program', icon: 'movie', two: false },
  { id: 'wide', icon: 'panorama', two: false },
  { id: 'top', icon: 'grid_view', two: false },
  { id: 'side', icon: 'view_sidebar', two: false },
  { id: 'orbit', icon: '360', two: false },
  { id: 'robot1', icon: 'videocam', two: false },
  { id: 'robot2', icon: 'videocam', two: true },
  { id: 'scoreboard', icon: 'scoreboard', two: false }
];

const ui = new Set();
const refresh = () => { for (const f of ui) f(); };

export function current(app, tid) { return app.broadcast && app.broadcast.tid === tid ? app.broadcast : null; }

export async function keyFor(tour) { return cloud.streamKey(tour.id, tour.streamSalt || ''); }

export async function startBroadcast(app, tour) {
  if (current(app, tour.id)) return app.broadcast;
  if (app.broadcast) await stopBroadcast(app);
  const key = await keyFor(tour);
  const id = await streamPeerId(key);
  const bc = { tid: tour.id, key, peerId: id, viewers: 0, starting: true };
  app.broadcast = bc;
  refresh();
  bc.host = new LiveHost({ id, title: tour.title, onViewers: (n) => { bc.viewers = n; refresh(); } });
  try {
    await bc.host.open();
    bc.starting = false;
    bc.host.idle({ tournament: tour.title });
    await cloud.updateTournament(tour.id, { live: { peerId: id, title: tour.title, at: Date.now() } }).catch(() => {});
    toast(t('live_started'), 'ok');
  } catch (e) {
    console.warn(e);
    app.broadcast = null;
    toast(t('live_failed'), 'error');
  }
  refresh();
  return app.broadcast;
}

export async function stopBroadcast(app) {
  const bc = app.broadcast;
  if (!bc) return;
  app.broadcast = null;
  bc.host?.close();
  refresh();
  await cloud.updateTournament(bc.tid, { live: null }).catch(() => {});
}

/** Listeners for an ArenaRunner so the match goes out on the broadcast, if it is on. */
export function runnerListeners(app, tour) {
  const host = () => current(app, tour.id)?.host;
  return {
    onSetup: (s) => host()?.setup(s, { tournament: tour.title }),
    onFrame: (tf, st) => host()?.frame(tf, st),
    info: (x) => host()?.info(x),
    idle: (x) => host()?.idle({ tournament: tour.title, ...x })
  };
}

export function broadcastPanel(app, tour, comp) {
  const box = el('section', { class: 'panel-box broadcast' });
  let shown = false;
  let key = '';
  keyFor(tour).then((k) => { key = k; draw(); }).catch(() => {});
  const copy = (txt) => { navigator.clipboard?.writeText(txt); toast(t('copied')); };
  function draw() {
    if (!box.isConnected && box.dataset.drawn) { ui.delete(draw); return; }
    box.dataset.drawn = '1';
    const bc = current(app, tour.id);
    const on = !!bc && !bc.starting;
    const cams = CAMERAS.filter(c => !c.two || comp.robots > 1);
    box.replaceChildren(
      el('div', { class: 'page-head' },
        el('h2', {}, ic('live_tv'), t('broadcast_title')),
        el('div', { class: 'row-btns' },
          on ? el('span', { class: 'chip live' }, ic('sensors'), `${t('live')} · ${bc.viewers} ${t('viewers')}`) : el('span', { class: 'chip' }, bc?.starting ? t('connecting') : t('broadcast_off')),
          on || bc?.starting
            ? el('button', { class: 'btn danger', onclick: () => stopBroadcast(app) }, ic('stop_circle'), t('broadcast_stop'))
            : el('button', { class: 'btn primary', onclick: () => startBroadcast(app, tour) }, ic('sensors'), t('broadcast_start')))),
      el('p', { class: 'muted' }, t('broadcast_lead')),
      el('div', { class: 'kv stream-key' },
        el('span', {}, t('stream_key')),
        el('b', { class: 'mono' }, key ? (shown ? key : key.replace(/[A-Z0-9]/g, '•')) : '…'),
        el('button', { class: 'icon-btn small', title: shown ? t('hide') : t('show'), onclick: () => { shown = !shown; draw(); } }, ic(shown ? 'visibility_off' : 'visibility')),
        el('button', { class: 'icon-btn small', title: t('copy'), onclick: () => copy(key) }, ic('content_copy')),
        el('button', { class: 'btn small', onclick: async () => {
          if (!(await confirmDialog(t('new_key_q')))) return;
          const salt = Math.random().toString(36).slice(2, 10);
          const was = !!current(app, tour.id);
          if (was) await stopBroadcast(app);
          await cloud.updateTournament(tour.id, { streamSalt: salt });
          tour = { ...tour, streamSalt: salt };
          key = await keyFor(tour);
          draw();
          if (was) startBroadcast(app, tour);
        } }, ic('autorenew'), t('new_key'))),
      el('p', { class: 'notice warn small' }, ic('key'), t('stream_key_note')),
      el('h3', {}, ic('videocam'), t('cameras')),
      el('div', { class: 'cams' }, ...cams.map(c => el('div', { class: 'cam-row' },
        ic(c.icon), el('div', {}, el('b', {}, t('cam_' + c.id)), el('p', { class: 'muted small' }, t('cam_' + c.id + '_desc'))),
        el('div', { class: 'row-btns' },
          el('button', { class: 'btn small', disabled: !key, onclick: () => copy(camLink(key, c.id)) }, ic('content_copy'), t('copy_link')),
          el('a', { class: 'btn small', href: key ? camLink(key, c.id) : '#', target: '_blank', rel: 'noopener' }, ic('open_in_new'), t('open')))))),
      on ? el('div', { class: 'kv' }, el('span', {}, t('watch_link')), el('button', { class: 'btn small', onclick: () => copy(liveLink(bc.peerId)) }, ic('content_copy'), t('copy_link'))) : '',
      el('details', { class: 'howto' }, el('summary', {}, ic('help'), t('broadcast_howto')),
        el('h4', {}, 'OBS Studio'),
        el('ol', {}, ...['obs_1', 'obs_2', 'obs_3', 'obs_4'].map(k => el('li', {}, t(k)))),
        el('h4', {}, 'Kastel'),
        el('ol', {}, ...['kastel_1', 'kastel_2', 'kastel_3'].map(k => el('li', {}, t(k)))))
    );
  }
  ui.add(draw);
  draw();
  return box;
}
