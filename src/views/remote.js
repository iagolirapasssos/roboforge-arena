// Phone page: turns a phone into a remote control and sensor for the simulated robot.
// Works in any phone browser, and inside an app made with CapForge Studio (WebViewer):
// the app writes its own sensor values in WebViewString and this page forwards them.
import { RemoteClient } from '../net/remote.js';
import { t } from '../i18n.js';
import { el, ic } from '../ui/dom.js';

export class RemoteView {
  constructor(root) { this.root = root; root.className = 'view remote'; }

  open(arg) {
    this.close();
    document.body.classList.add('bare');
    const code0 = String(arg || '').replace(/\D/g, '').slice(0, 6);
    const st = { x: 0, y: 0, b: { A: false, B: false, C: false, D: false }, v: { speed: 50, tiltX: 0, tiltY: 0, shake: 0 } };
    let useTilt = false;
    const status = el('div', { class: 'rm-status' }, ic('link_off'), t('rm_not_connected'));
    const code = el('input', { class: 'input mono rm-code', inputmode: 'numeric', maxlength: 6, placeholder: '000000', value: code0 });
    this.client = new RemoteClient({
      onStatus: (s) => {
        status.className = 'rm-status ' + s;
        status.replaceChildren(ic(s === 'connected' ? 'link' : s === 'connecting' ? 'hourglass_top' : 'link_off'), t('rm_' + s));
        if (s === 'connected') navigator.vibrate?.(40);
      },
      onMessage: (m) => { if (m.vibrate) navigator.vibrate?.(Math.min(1000, m.vibrate)); }
    });
    const connect = () => { const c = code.value.replace(/\D/g, ''); if (c.length === 6) { this.client.connect(c); try { localStorage.setItem('rf:remote', c); } catch { /* */ } } };

    // joystick
    const knob = el('div', { class: 'rm-knob' });
    const pad = el('div', { class: 'rm-pad' }, knob);
    const moveKnob = () => { knob.style.transform = `translate(${st.x * 0.4}%, ${-st.y * 0.4}%)`; };
    let padId = null;
    const padAt = (e) => {
      const r = pad.getBoundingClientRect();
      let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const len = Math.hypot(dx, dy); if (len > 1) { dx /= len; dy /= len; }
      st.x = Math.round(dx * 100); st.y = Math.round(-dy * 100); moveKnob();
    };
    pad.addEventListener('pointerdown', (e) => { padId = e.pointerId; pad.setPointerCapture(e.pointerId); padAt(e); });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === padId) padAt(e); });
    const release = (e) => { if (e.pointerId !== padId) return; padId = null; if (!useTilt) { st.x = 0; st.y = 0; moveKnob(); } };
    pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release);

    const btn = (k) => {
      const b = el('button', { class: 'rm-btn b' + k }, k);
      const set = (on) => { st.b[k] = on; b.classList.toggle('on', on); if (on) navigator.vibrate?.(15); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => set(false));
      return b;
    };
    const speed = el('input', { type: 'range', min: 0, max: 100, value: 50, class: 'rm-speed', oninput: (e) => { st.v.speed = Number(e.target.value); } });
    const tiltBtn = el('button', { class: 'btn', onclick: async () => {
      try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch { /* denied */ }
      useTilt = !useTilt;
      tiltBtn.classList.toggle('on', useTilt);
      if (!useTilt) { st.x = 0; st.y = 0; moveKnob(); }
    } }, ic('screen_rotation'), t('rm_use_tilt'));
    this._orient = (e) => {
      const g = Math.max(-45, Math.min(45, e.gamma || 0)), bt = Math.max(-45, Math.min(45, (e.beta || 0) - 30));
      st.v.tiltX = Math.round(g / 45 * 100); st.v.tiltY = Math.round(-bt / 45 * 100);
      if (useTilt && padId == null) { st.x = st.v.tiltX; st.y = st.v.tiltY; moveKnob(); }
    };
    window.addEventListener('deviceorientation', this._orient);
    this._motion = (e) => { const a = e.accelerationIncludingGravity; if (!a) return; const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0); st.v.shake = Math.max(st.v.shake * 0.9, Math.min(100, Math.max(0, (m - 11) * 8))); };
    window.addEventListener('devicemotion', this._motion);

    // values written by an app (CapForge Studio / App Inventor WebViewer)
    const inApp = typeof window.AppInventor !== 'undefined';
    const fromApp = () => {
      if (!inApp) return;
      let raw = '';
      try { raw = window.AppInventor.getWebViewString(); } catch { return; }
      if (!raw || raw === this._lastRaw) return;
      this._lastRaw = raw;
      let o = null;
      try { o = JSON.parse(raw); } catch { /* not JSON */ }
      if (!o || typeof o !== 'object') return;
      if (o.code && String(o.code).replace(/\D/g, '').length === 6 && code.value !== String(o.code)) { code.value = String(o.code); connect(); }
      if ('x' in o) st.x = Math.max(-100, Math.min(100, Number(o.x) || 0));
      if ('y' in o) st.y = Math.max(-100, Math.min(100, Number(o.y) || 0));
      for (const k of ['A', 'B', 'C', 'D']) if (k in o || k.toLowerCase() in o) st.b[k] = !!(o[k] ?? o[k.toLowerCase()]);
      for (const [k, v] of Object.entries(o)) if (!['x', 'y', 'code', 'A', 'B', 'C', 'D', 'a', 'b', 'c', 'd'].includes(k) && Number.isFinite(Number(v))) st.v[k] = Number(v);
      moveKnob();
    };
    this.timer = setInterval(() => { fromApp(); this.client.send({ x: st.x, y: st.y, b: st.b, v: st.v, name: inApp ? 'app' : 'phone' }); }, 50);

    // Inside an app that already passed the code in the link, the code box is not needed: more room
    // for the joystick and the buttons in a short WebViewer.
    const connectBar = el('div', { class: 'rm-connect', hidden: inApp && code0.length === 6 }, code, el('button', { class: 'btn primary', onclick: connect }, ic('link'), t('rm_connect')));
    this.root.replaceChildren(el('div', { class: 'rm' + (inApp ? ' in-app' : '') },
      el('header', { class: 'rm-head' }, el('img', { src: './icons/icon.svg', alt: '' }), el('b', {}, t('rm_title')), status),
      connectBar,
      el('div', { class: 'rm-main' }, pad, el('div', { class: 'rm-btns' }, btn('A'), btn('B'), btn('C'), btn('D'))),
      el('div', { class: 'rm-foot' }, el('label', {}, ic('speed'), t('rv_speed'), speed), tiltBtn),
      el('p', { class: 'muted small rm-help' }, inApp ? t('rm_in_app') : t('rm_help'))));
    if (code0.length === 6) connect();
    else { try { const last = localStorage.getItem('rf:remote'); if (last) code.value = last; } catch { /* */ } }
  }

  close() {
    clearInterval(this.timer);
    this.client?.close();
    if (this._orient) window.removeEventListener('deviceorientation', this._orient);
    if (this._motion) window.removeEventListener('devicemotion', this._motion);
    document.body.classList.remove('bare');
  }
}
