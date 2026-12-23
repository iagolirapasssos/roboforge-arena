// Program and test: code editor (blocks, JavaScript, Python, Portugol) beside the arena.
import { CodeEditor } from '../ui/codeeditor.js';
import { BlocksEditor, blocksToCode } from '../ui/blocks.js';
import { ArenaRunner } from './arenarun.js';
import { COMPETITIONS, getCompetition, withArena } from '../core/competitions.js';
import { listArenas, resolveComp } from '../core/custom-arenas.js';
import { getArena } from '../core/arenas.js';
import { PRESETS } from '../core/robot.js';
import { EXAMPLES } from '../examples.js';
import { API } from '../runtime/api.js';
import { CODE_LANGS } from '../project.js';
import { t, getLang, translateError } from '../i18n.js';
import { el, ic, toast, confirmDialog, modal, readFileText } from '../ui/dom.js';

const LANG_TABS = [['blocks', 'extension', 'lang_blocks'], ['javascript', 'javascript', 'JavaScript'], ['python', 'code', 'Python'], ['portugol', 'translate', 'Portugol']];
const COLOR_SWATCH = { black: '#111', white: '#f5f5f5', gray: '#8a8f98', red: '#e53935', orange: '#fb8c00', yellow: '#fdd835', green: '#43a047', blue: '#1e88e5', purple: '#8e24aa', none: 'transparent' };

export function opponentFor(comp) {
  const sumo = comp.id === 'sumo_mini' ? 'minisumo' : 'sumo';
  const ex = EXAMPLES.find(e => e.id === 'sumo');
  return { name: t('opponent_bot'), color: '#e04f5f', design: PRESETS[sumo](), program: { lang: 'python', source: ex.code.python } };
}

export function robotProgram(project) {
  const p = project.program();
  if (p.fromBlocks && !p.source.trim() && project.blocksJson) {
    try { p.source = blocksToCode(project.blocksJson, 'js-run'); } catch { /* ignore */ }
  }
  return p;
}

export class ProgramView {
  constructor(root, app) {
    this.app = app;
    root.className = 'view program';
    root.innerHTML = '';
    this.root = root;
    this.compId = localStorage.getItem('rf:comp') || 'line_race';
    this.opponent = 'example';
    this.opponentProject = null;

    // ----- editor side -----
    this.tabs = el('div', { class: 'tabs' });
    this.tools = el('div', { class: 'editor-tools' });
    this.blocksHost = el('div', { class: 'blocks-host' });
    this.codeHost = el('div', { class: 'code-host' });
    this.console = el('div', { class: 'console' });
    const editorPane = el('section', { class: 'editor-pane' },
      el('div', { class: 'editor-head' }, this.tabs, this.tools),
      el('div', { class: 'editor-body' }, this.blocksHost, this.codeHost),
      el('div', { class: 'console-wrap' }, el('div', { class: 'console-head' }, ic('terminal'), t('console'), el('button', { class: 'icon-btn small', title: t('clear'), onclick: () => this.console.replaceChildren() }, ic('mop'))), this.console));
    // ----- arena side -----
    this.stage = el('div', { class: 'stage' });
    this.sensors = el('div', { class: 'sensors' });
    this.controls = el('div', { class: 'run-bar' });
    const arenaPane = el('section', { class: 'arena-pane' }, this.controls, this.stage, this.sensors);
    const splitter = el('div', { class: 'splitter', title: t('drag_resize') });
    root.append(editorPane, splitter, arenaPane);
    this._splitter(splitter, editorPane);

    this.code = new CodeEditor(this.codeHost, { onRun: () => this.run() });
    this.blocks = new BlocksEditor(this.blocksHost, {
      onChange: (json, js) => this.app.project.setBlocks(json, js)
    });
    this.runner = new ArenaRunner(this.stage, {
      events: {
        onLog: (i, text, tm) => this.log(i, text, 'log', tm),
        onClear: () => this.console.replaceChildren(),
        onError: (i, e) => {
          const msg = translateError(e.message);
          this.log(i, (e.line ? `${t('line')} ${e.line}: ` : '') + msg, 'error');
          if (i === 0 && e.line) this.code.goto(e.line);
        },
        onDone: (i) => this.log(i, t('program_finished'), 'muted'),
        onLine: (i, line, block) => { if (i === 0) { this._line = line; this._block = block; } },
        onRuleEvent: (e) => { if (['challenge', 'victim', 'room', 'wrong_victim', 'black_tile', 'lop', 'goal', 'cp'].includes(e.type)) this.log(e.robot, t('ev_' + e.type) + (e.what ? ` (${t('ch_' + e.what)})` : ''), e.type === 'wrong_victim' || e.type === 'black_tile' || e.type === 'lop' ? 'error' : 'ok'); },
        onTick: (m) => this._tick(m),
        onEnd: () => this._setRunning(false),
        onStart: () => this._setRunning(true)
      },
      listeners: app.liveListeners
    });
    this._buildControls();
    this.bindProject();
  }

  _splitter(bar, left) {
    let start = null;
    bar.addEventListener('pointerdown', (e) => { start = [e.clientX, left.getBoundingClientRect().width]; bar.setPointerCapture(e.pointerId); });
    bar.addEventListener('pointermove', (e) => {
      if (!start) return;
      const w = Math.max(320, Math.min(window.innerWidth - 360, start[1] + e.clientX - start[0]));
      left.style.flexBasis = w + 'px';
      this.blocks.resize();
    });
    bar.addEventListener('pointerup', () => { start = null; this.blocks.resize(); });
  }

  // (Re)bind editors when the project changes (new project, team project...)
  bindProject() {
    const p = this.app.project;
    this.unsub?.();
    this.unsub = p.onChange((origin) => {
      if (origin !== 'blocks' && origin !== 'local' && this.lang === 'blocks' && p.lang === 'blocks') {
        const json = p.blocksJson;
        if (json && JSON.stringify(json) !== JSON.stringify(this.blocks.json())) this.blocks.load(json);
      }
      if (p.lang !== this.lang) this.setLang(p.lang, false);
    });
    this.lang = null;
    this.setLang(p.lang, false);
    this.refreshPreview();
  }

  setLang(lang, store = true) {
    const p = this.app.project;
    if (store && p.lang !== lang) p.lang = lang;
    this.lang = lang;
    this.tabs.replaceChildren(...LANG_TABS.map(([id, icon, label]) => el('button', {
      class: 'tab' + (id === lang ? ' on' : ''), onclick: () => this.setLang(id)
    }, ic(icon), id === 'blocks' ? t(label) : label)));
    const isBlocks = lang === 'blocks';
    this.blocksHost.hidden = !isBlocks;
    this.codeHost.hidden = isBlocks;
    if (isBlocks) {
      this.blocks.load(p.blocksJson);
      requestAnimationFrame(() => this.blocks.resize());
    } else {
      this.code.bind(p.codes[lang], lang, this.app.collab?.awareness || null);
    }
    this._buildTools();
  }

  _buildTools() {
    const lang = this.lang;
    const exList = EXAMPLES.filter(e => (lang === 'blocks' ? e.blocks : e.code));
    const ex = el('select', { class: 'select small', onchange: async (e) => {
      const id = e.target.value; e.target.value = '';
      const exm = EXAMPLES.find(x => x.id === id);
      if (!exm || !(await confirmDialog(t('replace_code_q')))) return;
      this.loadExample(exm, lang);
    } }, el('option', { value: '' }, t('examples')), ...exList.map(e => el('option', { value: e.id }, e.title[getLang()] || e.title.en)));
    const items = [ex, el('button', { class: 'btn small', onclick: () => this.showApi() }, ic('menu_book'), t('commands'))];
    if (lang === 'blocks') {
      items.push(el('button', { class: 'btn small', onclick: () => this.showBlocksCode() }, ic('data_object'), t('see_code')));
    }
    this.tools.replaceChildren(...items);
  }

  // Loads an example program; examples that need servos also bring their robot.
  loadExample(exm, lang = this.lang) {
    const p = this.app.project;
    if (exm.preset === 'gripper') {
      const ports = new Set(p.design.parts.filter(x => x.type === 'servo').map(x => x.port));
      if (!['S1', 'S2', 'S3'].every(x => ports.has(x))) { p.setDesign(PRESETS.gripper()); toast(t('example_robot_loaded'), 'ok'); }
    }
    // The example fills every language it has (blocks, JavaScript, Python, Portugol), so switching tabs
    // shows the same program in the other language.
    for (const l of CODE_LANGS) if (exm.code?.[l]) p.setCode(l, exm.code[l]);
    if (exm.blocks) {
      if (lang === 'blocks') { this.blocks.load(exm.blocks); p.setBlocks(exm.blocks, this.blocks.code('js-run')); }
      else p.setBlocks(exm.blocks, '');
    }
    this.refreshPreview();
  }

  showBlocksCode() {
    const js = this.blocks.code('js'), py = this.blocks.code('py');
    const pre = (txt) => el('pre', { class: 'code-pre' }, txt);
    const body = el('div', { class: 'two-col' }, el('div', {}, el('h4', {}, 'JavaScript'), pre(js)), el('div', {}, el('h4', {}, 'Python'), pre(py)));
    modal(t('code_from_blocks'), body, [
      { label: t('copy_to') + ' JavaScript', icon: 'content_paste', value: () => { this.app.project.setCode('javascript', js); this.setLang('javascript'); } },
      { label: t('copy_to') + ' Python', icon: 'content_paste', value: () => { this.app.project.setCode('python', py); this.setLang('python'); } },
      { label: t('close'), value: null, cls: 'primary' }
    ]);
  }

  showApi() {
    const ui = getLang();
    const groups = ['move', 'sense', 'arm', 'remote', 'control'];
    const body = el('div', { class: 'api-list' }, ...groups.map(g => el('div', {},
      el('h4', {}, t('api_' + g)),
      ...API.filter(a => a.group === g).map(a => el('div', { class: 'api-row' },
        el('code', {}, `${a[ui] || a.pt}(${a.args.join(', ')})`),
        el('span', { class: 'muted' }, [...new Set([a.pt, a.en, a.es])].filter(n => n !== a[ui]).join(' · ')),
        el('p', {}, a.doc[ui] || a.doc.en))))),
    el('p', { class: 'muted' }, t('api_ports_help')));
    modal(t('commands'), body, [{ label: t('close'), value: null, cls: 'primary' }]);
  }

  _buildControls() {
    const lang = getLang();
    this.compSel = el('select', { class: 'select', onchange: () => { this.compId = this.compSel.value; localStorage.setItem('rf:comp', this.compId); this.arenaNo = 1; localStorage.setItem('rf:arenaNo', '1'); this._arenaUi(); this._opponentUi(); this.refreshPreview(); } });
    this.arenaNo = Number(localStorage.getItem('rf:arenaNo')) || 1;
    this.arenaSel = el('select', { class: 'select small', title: t('arena_pick'), onchange: () => { this.arenaNo = Number(this.arenaSel.value) || 1; localStorage.setItem('rf:arenaNo', String(this.arenaNo)); this.refreshPreview(); } });
    this.lopBtn = el('button', { class: 'btn small', title: t('lop_tip'), hidden: true, onclick: () => this.runner.match?.sim?.rules.report(0, 'lop') }, ic('replay'), t('lop_btn'));
    this._compOptions();
    this.oppSel = el('select', { class: 'select', onchange: async () => {
      if (this.oppSel.value === 'file') {
        const txt = await readFileText('.json,.rfa');
        if (!txt) { this.oppSel.value = this.opponent; return; }
        try {
          const obj = JSON.parse(txt);
          this.opponentProject = { name: obj.name || 'Rival', color: '#e04f5f', design: obj.robot, program: obj.program?.lang === 'blocks' ? { lang: 'javascript', source: obj.program.blocksJs || '' } : { lang: obj.program?.lang, source: obj.program?.codes?.[obj.program?.lang] || '' } };
        } catch { toast(t('bad_file'), 'error'); this.oppSel.value = this.opponent; return; }
      }
      this.opponent = this.oppSel.value;
      this.refreshPreview();
    } }, el('option', { value: 'example' }, t('opp_example')), el('option', { value: 'none' }, t('opp_none')), el('option', { value: 'file' }, t('opp_file')));
    this.oppWrap = el('span', { class: 'opp' }, ic('swords'), this.oppSel);
    this.runBtn = el('button', { class: 'btn primary', onclick: () => this.run() }, ic('play_arrow'), t('run'));
    this.stopBtn = el('button', { class: 'btn', onclick: () => this.stopRun(), disabled: true }, ic('stop'), t('stop'));
    this.pauseBtn = el('button', { class: 'icon-btn', title: t('pause'), onclick: () => { this.paused = !this.paused; this.runner.setPaused(this.paused); this.pauseBtn.firstChild.textContent = this.paused ? 'play_circle' : 'pause_circle'; }, disabled: true }, ic('pause_circle'));
    const speed = el('select', { class: 'select small', title: t('speed'), onchange: (e) => { this.runner.speed = Number(e.target.value); } },
      ...['0.25', '0.5', '1', '2', '4'].map(v => el('option', { value: v }, v + '×')));
    speed.value = '1';
    const cam = el('select', { class: 'select small', title: t('camera'), onchange: (e) => this.runner.setCamera(e.target.value) },
      el('option', { value: 'free' }, t('cam_free')), el('option', { value: 'follow' }, t('cam_follow')), el('option', { value: 'top' }, t('cam_top')));
    const rays = el('button', { class: 'icon-btn on', title: t('sensor_beams'), onclick: () => { this.runner.showRays = !this.runner.showRays; rays.classList.toggle('on', this.runner.showRays); if (!this.runner.showRays) this.runner.scene.showRays([]); } }, ic('flare'));
    let rec = null;
    const recBtn = el('button', { class: 'icon-btn', title: t('record_video'), onclick: () => {
      if (rec) { rec.stop(); rec = null; recBtn.classList.remove('rec'); return; }
      rec = this.runner.record(); recBtn.classList.add('rec'); toast(t('recording'));
    } }, ic('radio_button_checked'));
    const info = el('button', { class: 'icon-btn', title: t('rules'), onclick: () => {
      const c = this.comp();
      modal(c.name[getLang()] || c.name.en, el('div', {}, el('p', {}, c.info[getLang()] || c.info.en), el('p', { class: 'muted' }, t('rules_editable_note'))), [{ label: t('close'), value: null, cls: 'primary' }]);
    } }, ic('info'));
    this.remoteBtn = el('button', { class: 'icon-btn' + (this.app.remote ? ' on' : ''), title: t('remote_title'), onclick: () => this.remotePanel() }, ic('stadia_controller'));
    this.controls.replaceChildren(ic('emoji_events'), this.compSel, this.arenaSel, info, this.oppWrap, el('span', { class: 'grow' }), this.runBtn, this.pauseBtn, this.stopBtn, this.lopBtn, speed, cam, rays, recBtn, this.remoteBtn);
    this._opponentUi();
  }

  // Phone remote control / remote sensor.
  async remotePanel() {
    const app = this.app;
    const { RemoteHost, remoteLink } = await import('../net/remote.js');
    const live = el('div', { class: 'rm-live' });
    const codeEl = el('div', { class: 'big-code mono' }, '…');
    const linkBox = el('div', { class: 'row-btns' });
    const draw = () => {
      const s = app.remote?.state;
      this.remoteBtn?.classList.toggle('on', !!app.remote);
      this.remoteBtn?.classList.toggle('live', !!s?.on);
      if (!live.isConnected) return;
      live.replaceChildren(s?.on
        ? el('span', { class: 'good' }, ic('link'), `${t('rm_connected')} · X ${s.x} · Y ${s.y} · ` + ['A', 'B', 'C', 'D'].filter(k => s.b[k]).join(' '))
        : el('span', { class: 'muted' }, ic('hourglass_top'), t('rm_waiting_phone')));
    };
    if (!app.remote) {
      app.remote = new RemoteHost({ onChange: () => draw() });
      try { await app.remote.open(); } catch { app.remote = null; toast(t('live_failed'), 'error'); return; }
    }
    app.remote.onChange = () => draw();
    const code = app.remote.code;
    codeEl.textContent = code;
    const link = remoteLink(code);
    linkBox.replaceChildren(
      el('button', { class: 'btn small', onclick: () => { navigator.clipboard?.writeText(link); toast(t('copied')); } }, ic('content_copy'), t('copy_link')),
      el('a', { class: 'btn small', href: link, target: '_blank', rel: 'noopener' }, ic('open_in_new'), t('open')));
    const body = el('div', { class: 'remote-panel' },
      el('p', {}, t('remote_lead')),
      codeEl, linkBox, live,
      el('button', { class: 'btn primary', onclick: async () => {
        if (!(await confirmDialog(t('replace_code_q')))) return;
        this.loadExample(EXAMPLES.find(e => e.id === 'remote'));
        document.querySelector('.modal-back')?.remove();
        this.compSel.value = 'free'; this.compSel.dispatchEvent(new Event('change'));
      } }, ic('smart_toy'), t('remote_load_example')),
      el('h4', {}, ic('smartphone'), t('remote_capforge_title')),
      el('p', { class: 'muted small' }, t('remote_capforge')),
      el('a', { class: 'btn small', href: 'https://iagolirapasssos.github.io/capforge-studio/', target: '_blank', rel: 'noopener' }, ic('open_in_new'), 'CapForge Studio'),
      el('h4', {}, ic('code'), t('remote_api')),
      el('pre', { class: 'mono small' }, 'remotoX(), remotoY()\nbotaoRemoto("A")\nvaloreRemoto("velocidade")'.replace('valore', 'valor')),
      el('p', { class: 'muted small' }, t('remote_only_test')));
    draw();
    const keep = await modal(t('remote_title'), body, [
      { label: t('remote_stop'), icon: 'link_off', value: 'stop' },
      { label: t('close'), value: null, cls: 'primary' }]);
    if (keep === 'stop') { app.remote.close(); app.remote = null; draw(); }
  }

  _opponentUi() { if (this.oppWrap) this.oppWrap.hidden = this.comp().robots < 2; }

  robots() {
    const p = this.app.project;
    const comp = this.comp();
    const list = [{ name: p.name, color: p.color, design: p.design, program: robotProgram(p) }];
    if (comp.robots > 1 && this.opponent !== 'none') list.push(this.opponent === 'file' && this.opponentProject ? this.opponentProject : opponentFor(comp));
    return list;
  }

  async refreshPreview() {
    if (this.runner.match?.running) return;
    clearTimeout(this._pv);
    this._pv = setTimeout(() => {
      if (this.runner.match?.running) return;
      this.runner.preview(this.comp(), this.robots()).catch(e => console.warn(e));
    }, 120);
  }

  async run() {
    clearTimeout(this._pv);
    if (this.lang === 'blocks') this.app.project.setBlocks(this.blocks.json(), this.blocks.code('js-run'));
    this.console.replaceChildren();
    this.paused = false;
    try {
      await this.runner.start(this.comp(), this.robots(), { remote: () => this.app.remote?.state || null });
      this.log(0, t('started'), 'muted');
    } catch (e) {
      console.error(e);
      this.log(0, String(e.message || e), 'error');
    }
  }

  stopRun() {
    this.runner.stop();
    this._setRunning(false);
    this.code.setRunLine(0);
    this.blocks.highlight(null);
    this.refreshPreview();
  }

  _setRunning(on) {
    this.runBtn.disabled = on;
    this.stopBtn.disabled = !on;
    this.pauseBtn.disabled = !on;
    this.runBtn.replaceChildren(ic(on ? 'hourglass_top' : 'replay'), on ? t('running') : t('run_again'));
    if (!on) this.runBtn.replaceChildren(ic('play_arrow'), t('run'));
  }

  _tick(m) {
    if (this.lang === 'blocks') { if (this._block !== this._lastBlock) { this._lastBlock = this._block; this.blocks.highlight(this._block); } }
    else if (this._line !== this._lastLine) { this._lastLine = this._line; this.code.setRunLine(this._line); }
    const now = performance.now();
    if (now - (this._sensT || 0) < 120) return;
    this._sensT = now;
    const s = m.sim.snapshot(0);
    if (!s) return;
    const cells = [];
    for (const [port, v] of Object.entries(s.sensors)) {
      if (typeof v === 'number') cells.push(el('div', { class: 'sv' }, el('span', {}, port), el('b', {}, v >= 999 ? '—' : `${v.toFixed(1)} cm`)));
      else if (typeof v === 'boolean') cells.push(el('div', { class: 'sv' + (v ? ' hot' : '') }, el('span', {}, port), el('b', {}, v ? t('pressed') : t('released'))));
      else if (v && v.rgb) cells.push(el('div', { class: 'sv' }, el('span', {}, port), el('i', { class: 'sw', style: `background:${COLOR_SWATCH[v.name]}` }), el('b', {}, `${t('color_' + ptColor(v.name))} · ${v.light}`)));
    }
    cells.push(el('div', { class: 'sv' }, el('span', {}, t('gyro')), el('b', {}, `${s.gyro.toFixed(0)}°`)));
    for (const [port, v] of Object.entries(s.enc)) cells.push(el('div', { class: 'sv' }, el('span', {}, port), el('b', {}, `${Math.round(v)}°`)));
    this.sensors.replaceChildren(...cells);
  }

  log(i, text, kind = 'log', tm) {
    const who = i > 0 ? (this.runner.robots?.[i]?.name || `#${i + 1}`) + ': ' : '';
    const line = el('div', { class: 'log ' + kind }, tm != null ? el('span', { class: 'tm' }, tm.toFixed(1) + 's') : '', who + text);
    this.console.append(line);
    while (this.console.childElementCount > 400) this.console.firstChild.remove();
    this.console.scrollTop = this.console.scrollHeight;
  }

  // The selected competition on the selected arena number.
  comp() { return withArena(resolveComp(this.compId), this.arenaNo || 1); }

  _arenaUi() {
    if (!this.arenaSel) return;
    const c = resolveComp(this.compId), n = c.arenaCount || 1;
    this.arenaSel.hidden = n < 2;
    if (this.arenaNo > n) this.arenaNo = 1;
    this.arenaSel.replaceChildren(...Array.from({ length: n }, (_, i) => el('option', { value: i + 1 }, t('arena_n', { n: i + 1 }))));
    this.arenaSel.value = String(this.arenaNo || 1);
    const rules = typeof c.arena === 'object' ? c.arena.rules : getArena(c.arena).rules;
    if (this.lopBtn) this.lopBtn.hidden = rules !== 'rescue_line';
  }

  // Built-in competitions plus the custom arenas saved on this device.
  _compOptions() {
    const lang = getLang();
    const mine = listArenas();
    this.compSel.replaceChildren(...COMPETITIONS.map(c => el('option', { value: c.id }, c.name[lang] || c.name.en)),
      mine.length ? el('optgroup', { label: t('ae_my_arenas') }, ...mine.map(a => el('option', { value: 'custom:' + a.id }, a.name))) : '');
    const want = localStorage.getItem('rf:comp') || this.compId;
    if ([...this.compSel.options].some(o => o.value === want)) this.compId = want;
    else if (String(this.compId).startsWith('custom:')) this.compId = 'free';
    this.compSel.value = this.compId;
    this._opponentUi?.();
    this._arenaUi?.();
  }

  show() { this._compOptions(); this.runner.show(); this.blocks.resize(); this.refreshPreview(); }
  hide() { this.runner.hide(); }
}

const PT = { none: 'nenhuma', black: 'preto', white: 'branco', gray: 'cinza', red: 'vermelho', orange: 'laranja', yellow: 'amarelo', green: 'verde', blue: 'azul', purple: 'roxo' };
function ptColor(n) { return PT[n] || n; }
