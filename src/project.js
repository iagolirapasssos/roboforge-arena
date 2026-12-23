// A project = one robot design + its programs, stored in a Yjs document so that the
// same object works offline (saved in this browser) and in a team (synced live).
import * as Y from 'yjs';
import { normalizeDesign, PRESETS, emptyDesign } from './core/robot.js';
import { EXAMPLES } from './examples.js';

const LS_INDEX = 'rf:projects';
const LS_DOC = (id) => 'rf:proj:' + id;
export const CODE_LANGS = ['javascript', 'python', 'portugol'];

export function toB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

export class Project {
  constructor(id, doc = new Y.Doc()) {
    this.id = id;
    this.doc = doc;
    this.meta = doc.getMap('meta');
    this.parts = doc.getMap('parts');
    this.blocks = doc.getMap('blocks');
    this.codes = Object.fromEntries(CODE_LANGS.map(l => [l, doc.getText('code:' + l)]));
    // edits are made with origin 'local'; remote team edits are not undone here
    this.undo = new Y.UndoManager([this.parts, this.meta], { captureTimeout: 400, trackedOrigins: new Set([null, 'local']) });
    this.listeners = new Set();
    this.local = true;
    this._seq = 0;
    doc.on('update', (u, origin) => {
      for (const f of this.listeners) f(origin);
      if (this.local) this._scheduleSave();
    });
  }

  // ----- meta -----
  get name() { return this.meta.get('name') || 'Robot'; }
  set name(v) { this.meta.set('name', String(v).slice(0, 60)); }
  get lang() { return this.meta.get('lang') || 'blocks'; }
  set lang(v) { this.meta.set('lang', v); }
  get color() { return this.meta.get('color') || '#2f6fed'; }
  set color(v) { this.meta.set('color', v); }

  // ----- robot -----
  get design() {
    const parts = [];
    this.parts.forEach((json) => { try { parts.push(JSON.parse(json)); } catch { /* skip broken part */ } });
    parts.sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
    return normalizeDesign({ name: this.name, color: this.color, parts });
  }
  getPart(id) { const j = this.parts.get(id); return j ? JSON.parse(j) : null; }
  setPart(part, origin = 'local') {
    this.doc.transact(() => {
      const p = { ...part };
      if (p.n == null) p.n = this._nextSeq();
      this.parts.set(p.id, JSON.stringify(p));
    }, origin);
  }
  removePart(id) {
    this.doc.transact(() => {
      // children move to the removed part's parent
      const gone = this.getPart(id);
      this.parts.delete(id);
      this.parts.forEach((json, k) => {
        const p = JSON.parse(json);
        if (p.parent === id) { p.parent = gone?.parent ?? null; this.parts.set(k, JSON.stringify(p)); }
      });
    }, 'local');
  }
  setDesign(design) {
    const d = normalizeDesign(design);
    this.doc.transact(() => {
      this.parts.clear();
      d.parts.forEach((p, i) => this.parts.set(p.id, JSON.stringify({ ...p, n: i })));
      if (!this.meta.get('name')) this.meta.set('name', d.name);
      this.meta.set('color', d.color);
    }, 'local');
  }
  _nextSeq() {
    let max = 0;
    this.parts.forEach((j) => { try { max = Math.max(max, JSON.parse(j).n ?? 0); } catch { /* */ } });
    return max + 1;
  }

  // ----- code -----
  code(lang) { return this.codes[lang]?.toString() ?? ''; }
  setCode(lang, text) {
    const t = this.codes[lang];
    this.doc.transact(() => { t.delete(0, t.length); t.insert(0, text); }, 'local');
  }
  get blocksJson() {
    const v = this.blocks.get('json');
    if (!v) return null;
    if (typeof v !== 'string') return v;
    try { return JSON.parse(v); } catch { return null; }
  }
  // stored as text: Blockly objects are not plain JSON objects for Yjs
  setBlocks(json, generatedJs) {
    const text = json ? JSON.stringify(json) : '';
    this.doc.transact(() => {
      if (this.blocks.get('json') !== text) this.blocks.set('json', text);
      if (this.blocks.get('js') !== (generatedJs || '')) this.blocks.set('js', generatedJs || '');
    }, 'blocks');
  }

  // The program that runs: { lang, source }
  program() {
    const lang = this.lang;
    if (lang === 'blocks') return { lang: 'javascript', source: this.blocks.get('js') || '', fromBlocks: true };
    return { lang, source: this.code(lang) };
  }

  onChange(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  // ----- files -----
  toFile() {
    return {
      format: 'roboforge-project', version: 1, name: this.name,
      robot: this.design,
      program: { lang: this.lang, codes: Object.fromEntries(CODE_LANGS.map(l => [l, this.code(l)])), blocks: this.blocksJson, blocksJs: this.blocks.get('js') || '' }
    };
  }
  loadFile(obj) {
    if (!obj || (obj.format !== 'roboforge-project' && obj.format !== 'roboforge-robot')) throw new Error('format');
    const robot = obj.format === 'roboforge-robot' ? obj : obj.robot;
    this.doc.transact(() => {
      this.setDesign(robot);
      if (obj.name) this.meta.set('name', String(obj.name).slice(0, 60));
      const p = obj.program;
      if (p) {
        for (const l of CODE_LANGS) if (typeof p.codes?.[l] === 'string') this.setCode(l, p.codes[l]);
        if (p.blocks) this.setBlocks(p.blocks, p.blocksJs);
        if (p.lang) this.meta.set('lang', p.lang);
      }
    }, 'local');
  }

  // ----- local storage -----
  _scheduleSave() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => this.saveLocal(), 600);
  }
  saveLocal() {
    if (!this.local) return;
    try {
      localStorage.setItem(LS_DOC(this.id), toB64(Y.encodeStateAsUpdate(this.doc)));
      const idx = listLocal().filter(p => p.id !== this.id);
      idx.unshift({ id: this.id, name: this.name, at: Date.now() });
      localStorage.setItem(LS_INDEX, JSON.stringify(idx.slice(0, 60)));
    } catch (e) { console.warn('save failed', e); }
  }
  destroy() { this.undo.destroy(); this.doc.destroy(); }
}

export function listLocal() {
  try { return JSON.parse(localStorage.getItem(LS_INDEX) || '[]'); } catch { return []; }
}

export function openLocal(id) {
  const b64 = localStorage.getItem(LS_DOC(id));
  if (!b64) return null;
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, fromB64(b64));
  } catch (e) {
    console.warn('openLocal: saved project could not be read', e);
    return null;
  }
  return new Project(id, doc);
}

export function deleteLocal(id) {
  localStorage.removeItem(LS_DOC(id));
  localStorage.setItem(LS_INDEX, JSON.stringify(listLocal().filter(p => p.id !== id)));
}

export function newProjectId() {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// A fresh project with a ready robot and example programs in every language.
export function createProject(name, presetKey = 'line') {
  const p = new Project(newProjectId());
  p.doc.transact(() => {
    p.setDesign(PRESETS[presetKey] ? PRESETS[presetKey]() : emptyDesign(name));
    p.name = name;
    const ex = EXAMPLES.find(e => e.preset === presetKey) || EXAMPLES[0];
    for (const l of CODE_LANGS) p.setCode(l, ex.code[l]);
    if (ex.blocks) p.setBlocks(ex.blocks, '');
    p.lang = 'blocks';
  }, 'init');
  p.undo.clear();
  return p;
}
