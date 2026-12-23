// CodeMirror 6 editor with robot autocomplete, live error checking, running-line
// highlight and optional real-time collaboration (Yjs).
import { EditorView, keymap, Decoration } from '@codemirror/view';
import { EditorState, Compartment, StateField, StateEffect } from '@codemirror/state';
import { basicSetup } from 'codemirror';
import { indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { StreamLanguage, indentUnit } from '@codemirror/language';
import { autocompletion, snippetCompletion as snip } from '@codemirror/autocomplete';
import { linter, lintGutter } from '@codemirror/lint';
import { oneDark } from '@codemirror/theme-one-dark';
import { yCollab } from 'y-codemirror.next';
import { API } from '../runtime/api.js';
import { compile } from '../runtime/compile.js';
import { getLang, t, translateError } from '../i18n.js';

const portugolLang = StreamLanguage.define({
  name: 'portugol',
  startState: () => ({ comment: false }),
  token(stream, st) {
    if (st.comment) { if (stream.match(/.*?\*\//)) st.comment = false; else stream.skipToEnd(); return 'comment'; }
    if (stream.eatSpace()) return null;
    if (stream.match('//')) { stream.skipToEnd(); return 'comment'; }
    if (stream.match('/*')) { st.comment = true; return 'comment'; }
    if (stream.match(/^"([^"\\]|\\.)*"?/) || stream.match(/^'([^'\\]|\\.)*'?/)) return 'string';
    if (stream.match(/^\d+(\.\d+)?/)) return 'number';
    const w = stream.match(/^[A-Za-z_\u00C0-\u024F][\w\u00C0-\u024F]*/);
    if (w) {
      const s = w[0];
      if (/^(programa|funcao|se|senao|enquanto|faca|para|retorne|pare|escolha|caso|contrario|inclua|biblioteca|const)$/.test(s)) return 'keyword';
      if (/^(inteiro|real|cadeia|caracter|caractere|logico|vazio)$/.test(s)) return 'typeName';
      if (/^(verdadeiro|falso)$/.test(s)) return 'bool';
      if (/^(e|ou|nao)$/.test(s)) return 'operatorKeyword';
      return 'variableName';
    }
    stream.next();
    return 'operator';
  },
  languageData: { commentTokens: { line: '//', block: { open: '/*', close: '*/' } }, closeBrackets: { brackets: ['(', '[', '{', '"', "'"] } }
});

function apiCompletions(lang) {
  const ui = getLang();
  const out = [];
  for (const a of API) {
    const names = [...new Set([a.pt, a.en, a.es])];
    for (const n of names) {
      const args = a.args.map((x, i) => `\${${i + 1}:${x.split('=')[1] ?? x}}`).join(', ');
      out.push(snip(`${n}(${args})`, { label: n, type: 'function', detail: a.args.join(', '), info: a.doc[ui] || a.doc.en, boost: n === a[ui] ? 2 : 0 }));
    }
  }
  if (lang === 'python') {
    out.push(
      snip('while True:\n\t${}', { label: 'while True', type: 'keyword' }),
      snip('for ${i} in range(${10}):\n\t${}', { label: 'for … in range', type: 'keyword' }),
      snip('def ${nome}(${}):\n\t${}', { label: 'def', type: 'keyword' }),
      snip('if ${condicao}:\n\t${}\nelse:\n\t${}', { label: 'if / else', type: 'keyword' })
    );
  } else if (lang === 'portugol') {
    out.push(
      snip('programa {\n\tfuncao inicio() {\n\t\t${}\n\t}\n}', { label: 'programa', type: 'keyword' }),
      snip('se (${condicao}) {\n\t${}\n}', { label: 'se', type: 'keyword' }),
      snip('se (${condicao}) {\n\t${}\n} senao {\n\t${}\n}', { label: 'se / senao', type: 'keyword' }),
      snip('enquanto (${verdadeiro}) {\n\t${}\n}', { label: 'enquanto', type: 'keyword' }),
      snip('para (inteiro ${i} = 0; ${i} < ${10}; ${i}++) {\n\t${}\n}', { label: 'para', type: 'keyword' }),
      snip('funcao ${nome}() {\n\t${}\n}', { label: 'funcao', type: 'keyword' }),
      ...['inteiro', 'real', 'cadeia', 'logico', 'verdadeiro', 'falso', 'escreva', 'retorne', 'pare'].map(k => ({ label: k, type: 'keyword' }))
    );
  } else {
    out.push(
      snip('while (true) {\n\t${}\n}', { label: 'while (true)', type: 'keyword' }),
      snip('for (let ${i} = 0; ${i} < ${10}; ${i}++) {\n\t${}\n}', { label: 'for', type: 'keyword' }),
      snip('function ${nome}(${}) {\n\t${}\n}', { label: 'function', type: 'keyword' }),
      snip('if (${condicao}) {\n\t${}\n} else {\n\t${}\n}', { label: 'if / else', type: 'keyword' })
    );
  }
  return out;
}

const setRunLine = StateEffect.define();
const runLineField = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setRunLine)) continue;
      const n = e.value;
      if (!n || n < 1 || n > tr.state.doc.lines) return Decoration.none;
      const line = tr.state.doc.line(n);
      return Decoration.set([Decoration.line({ class: 'cm-runline' }).range(line.from)]);
    }
    return deco;
  },
  provide: f => EditorView.decorations.from(f)
});

export class CodeEditor {
  constructor(container, { onRun } = {}) {
    this.container = container;
    this.langConf = new Compartment();
    this.collabConf = new Compartment();
    this.lang = 'javascript';
    this.onRun = onRun;
    this.view = new EditorView({ parent: container, state: this._state('', null) });
  }

  _langExt(lang) {
    const base = lang === 'python' ? python() : lang === 'portugol' ? portugolLang : javascript();
    return [
      base,
      indentUnit.of(lang === 'python' ? '    ' : '  '),
      autocompletion({ override: [ctx => {
        const w = ctx.matchBefore(/[\w\u00C0-\u024F.]*/);
        if (!w || (w.from === w.to && !ctx.explicit)) return null;
        return { from: w.from + (w.text.lastIndexOf('.') + 1), options: apiCompletions(lang), validFor: /^[\w\u00C0-\u024F]*$/ };
      }] }),
      linter((view) => {
        const src = view.state.doc.toString();
        if (!src.trim()) return [];
        const r = compile(lang, src);
        if (!r.error) return [];
        const ln = Math.min(Math.max(1, r.error.line || 1), view.state.doc.lines);
        const line = view.state.doc.line(ln);
        return [{ from: line.from, to: line.to, severity: 'error', message: translateError(r.error.message) }];
      }, { delay: 500 })
    ];
  }

  _state(text, ytext, awareness, undo) {
    return EditorState.create({
      doc: ytext ? ytext.toString() : text,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab, { key: 'Mod-Enter', run: () => { this.onRun?.(); return true; } }]),
        oneDark,
        lintGutter(),
        runLineField,
        EditorView.theme({ '&': { height: '100%', fontSize: '14px' }, '.cm-scroller': { fontFamily: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace' }, '.cm-runline': { background: 'rgba(80, 200, 120, 0.18)' } }),
        this.langConf.of(this._langExt(this.lang)),
        this.collabConf.of(ytext ? yCollab(ytext, awareness || null, undo ? { undoManager: undo } : {}) : [])
      ]
    });
  }

  // Bind to a Yjs text (team or local project). awareness enables remote cursors.
  bind(ytext, lang, awareness = null) {
    this.lang = lang;
    this.ytext = ytext;
    this.view.setState(this._state('', ytext, awareness));
  }
  setLang(lang) {
    this.lang = lang;
    this.view.dispatch({ effects: this.langConf.reconfigure(this._langExt(lang)) });
  }
  get text() { return this.view.state.doc.toString(); }
  setRunLine(n) { this.view.dispatch({ effects: setRunLine.of(n || 0) }); }
  goto(line) {
    const n = Math.min(Math.max(1, line), this.view.state.doc.lines);
    const l = this.view.state.doc.line(n);
    this.view.dispatch({ selection: { anchor: l.from }, scrollIntoView: true });
    this.view.focus();
  }
  readOnlyText(text) { this.view.setState(EditorState.create({ doc: text, extensions: [basicSetup, oneDark, EditorState.readOnly.of(true), this.langConf.of(this._langExt(this.lang))] })); }
}

void t;
