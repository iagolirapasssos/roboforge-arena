// Portugol (Portugol Studio style) -> JavaScript translator.
// Keeps the original line structure so error lines and live highlighting match.
//
//   programa {
//     inclua biblioteca Matematica --> mat
//     funcao inicio() {
//       inteiro v = 50
//       enquanto (verdadeiro) {
//         se (distancia(1) < 20) { girarDireita(v) } senao { frente(v) }
//       }
//     }
//   }
import { CodeError } from './asyncify.js';

const TYPES = new Set(['inteiro', 'real', 'cadeia', 'caracter', 'caractere', 'logico', 'vazio']);
const DEFAULTS = { inteiro: '0', real: '0', cadeia: '""', caracter: '""', caractere: '""', logico: 'false' };
const KW = {
  se: 'if', senao: 'else', enquanto: 'while', faca: 'do', para: 'for', retorne: 'return', pare: 'break',
  escolha: 'switch', caso: 'case', verdadeiro: 'true', falso: 'false', e: '&&', ou: '||', nao: '!'
};
const JS_RESERVED = new Set(['new', 'class', 'var', 'let', 'function', 'delete', 'typeof', 'this', 'in', 'of', 'instanceof',
  'void', 'with', 'yield', 'await', 'async', 'static', 'super', 'import', 'export', 'extends', 'debugger', 'try', 'catch',
  'finally', 'throw', 'continue', 'default', 'null', 'undefined', 'true', 'false', 'if', 'else', 'while', 'do', 'for',
  'return', 'break', 'switch', 'case', 'const', 'enum', 'implements', 'interface', 'package', 'private', 'protected', 'public',
  'arguments', 'eval', 'NaN', 'Infinity']);
const OPS = ['-->', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '<<', '>>', '&&', '||'];

const err = (key, line, extra = '') => new CodeError(key + (extra ? ': ' + extra : ''), line);

function tokenize(src) {
  const toks = [];
  let i = 0, line = 1;
  const s = src.replace(/\r\n?/g, '\n');
  while (i < s.length) {
    const c = s[i];
    if (c === '\n') { toks.push({ t: 'nl', v: '\n', line }); line++; i++; continue; }
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') {
      const start = line;
      i += 2;
      while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) { if (s[i] === '\n') { toks.push({ t: 'nl', v: '\n', line }); line++; } i++; }
      if (i >= s.length) throw err('unterminated_comment', start);
      i += 2; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, v = '';
      while (j < s.length && s[j] !== c) {
        if (s[j] === '\n') throw err('unterminated_string', line);
        if (s[j] === '\\') { v += s[j] + s[j + 1]; j += 2; continue; }
        v += s[j++];
      }
      if (j >= s.length) throw err('unterminated_string', line);
      toks.push({ t: 'str', v: JSON.stringify(v.replace(/\\(.)/g, (m, e) => ({ n: '\n', t: '\t', '\\': '\\', '"': '"', "'": "'" }[e] ?? e))), line });
      i = j + 1; continue;
    }
    if (/[0-9]/.test(c)) {
      const m = /^(0x[0-9a-fA-F]+|\d+(\.\d+)?([eE][+-]?\d+)?)/.exec(s.slice(i));
      toks.push({ t: 'num', v: m[0], line }); i += m[0].length; continue;
    }
    if (/[A-Za-z_\u00C0-\u024F]/.test(c)) {
      const m = /^[A-Za-z_\u00C0-\u024F][\w\u00C0-\u024F]*/.exec(s.slice(i));
      toks.push({ t: 'id', v: m[0], line }); i += m[0].length; continue;
    }
    const op = OPS.find(o => s.startsWith(o, i));
    if (op) { toks.push({ t: 'op', v: op, line }); i += op.length; continue; }
    if ('+-*/%=<>!(){}[],;:.&|^~?'.includes(c)) { toks.push({ t: 'op', v: c, line }); i++; continue; }
    throw err('unexpected_char', line, c);
  }
  toks.push({ t: 'eof', v: '', line });
  return toks;
}

export function portugolToJs(src) {
  let toks = tokenize(src);
  // strip "programa { ... }"
  const pi = toks.findIndex(t => t.t === 'id' && t.v === 'programa');
  if (pi >= 0) {
    let j = pi + 1;
    while (toks[j].t === 'nl') j++;
    if (toks[j].v !== '{') throw err('expected', toks[j].line, '{');
    let depth = 0, k = j;
    for (; k < toks.length; k++) {
      if (toks[k].v === '{' && toks[k].t === 'op') depth++;
      if (toks[k].v === '}' && toks[k].t === 'op') { depth--; if (!depth) break; }
    }
    if (depth) throw err('expected', toks[toks.length - 1].line, '} (fim do programa)');
    toks[pi] = { t: 'skip', line: toks[pi].line };
    toks[j] = { t: 'skip', line: toks[j].line };
    toks[k] = { t: 'skip', line: toks[k].line };
  }
  toks = toks.filter(t => t.t !== 'skip');

  const out = [];
  let i = 0;
  let hasInicio = false;
  const peek = (n = 0) => toks[i + n];
  const atStmtStart = () => {
    const prev = toks[i - 1];
    return !prev || prev.t === 'nl' || ['{', '}', ';', '('].includes(prev.v) || prev.v === 'const';
  };
  const ident = (v) => JS_RESERVED.has(v) ? '_pg_' + v : v;

  // converts an expression token range [a, b) (used in declarations)
  function exprTokens(a, b, braceToBracket) {
    const parts = [];
    for (let k = a; k < b; k++) {
      const t = toks[k];
      if (t.t === 'nl') { parts.push('\n'); continue; }
      if (t.t === 'id') parts.push(KW[t.v] && !['caso', 'se', 'senao', 'enquanto', 'faca', 'para', 'retorne', 'pare', 'escolha'].includes(t.v) ? KW[t.v] : ident(t.v));
      else if (braceToBracket && t.v === '{') parts.push('[');
      else if (braceToBracket && t.v === '}') parts.push(']');
      else parts.push(t.v);
    }
    return parts.join(' ').replace(/ \n /g, '\n');
  }

  function declaration(isConst) {
    const type = toks[i].v; const line = toks[i].line;
    i++;
    const decls = [];
    for (;;) {
      const nameTok = toks[i];
      if (nameTok.t !== 'id') throw err('expected', nameTok.line, 'nome da variável');
      i++;
      const dims = [];
      while (toks[i].v === '[') {
        let depth = 0, a = i + 1, k = i;
        for (; k < toks.length; k++) { if (toks[k].v === '[') depth++; if (toks[k].v === ']') { depth--; if (!depth) break; } }
        dims.push(a === k ? 'null' : exprTokens(a, k));
        i = k + 1;
      }
      let init = null;
      if (toks[i].v === '=') {
        i++;
        let depth = 0, a = i;
        for (; i < toks.length; i++) {
          const t = toks[i];
          if (t.t === 'eof') break;
          if ('([{'.includes(t.v) && t.t === 'op') depth++;
          if (')]}'.includes(t.v) && t.t === 'op') { if (!depth) break; depth--; }
          if (depth === 0 && (t.v === ',' || t.v === ';' || t.t === 'nl')) break;
        }
        init = exprTokens(a, i, dims.length > 0);
      }
      const def = DEFAULTS[type] ?? '0';
      let value;
      if (dims.length) value = `__pg.arr([${dims.join(', ')}], ${def}, ${init ?? 'null'})`;
      else value = init ?? def;
      decls.push(`${ident(nameTok.v)} = ${value}`);
      if (toks[i].v === ',') { i++; continue; }
      break;
    }
    out.push(`${isConst ? 'const' : 'let'} ${decls.join(', ')}`);
    if (toks[i].v === ';' && peek(-1) && out) { out.push(';'); i++; }
    void line;
  }

  while (i < toks.length) {
    const t = toks[i];
    if (t.t === 'eof') break;
    if (t.t === 'nl') { out.push('\n'); i++; continue; }
    if (t.t === 'id' && t.v === 'inclua') {
      // inclua biblioteca Nome --> alias
      const line = t.line;
      if (peek(1)?.v !== 'biblioteca' || peek(2)?.t !== 'id') throw err('expected', line, 'inclua biblioteca Nome');
      const lib = peek(2).v;
      let alias = lib;
      i += 3;
      if (toks[i].v === '-->') { alias = toks[i + 1].v; i += 2; }
      out.push(`const ${ident(alias)} = __pg.lib(${JSON.stringify(lib)});`);
      continue;
    }
    if (t.t === 'id' && t.v === 'funcao') {
      i++;
      if (toks[i].t === 'id' && TYPES.has(toks[i].v)) i++;
      while (toks[i].v === '[') { i++; if (toks[i].v === ']') i++; }
      if (toks[i].v === '&') i++;
      const name = toks[i];
      if (name.t !== 'id') throw err('expected', name.line, 'nome da função');
      if (name.v === 'inicio') hasInicio = true;
      i++;
      if (toks[i].v !== '(') throw err('expected', toks[i].line, '(');
      i++;
      const params = [];
      while (toks[i].v !== ')' && toks[i].t !== 'eof') {
        if (toks[i].t === 'id' && TYPES.has(toks[i].v)) { i++; continue; }
        if (toks[i].v === '&' || toks[i].v === '[' || toks[i].v === ']' || toks[i].v === ',' || toks[i].t === 'nl') { i++; continue; }
        if (toks[i].t === 'id') { params.push(ident(toks[i].v)); i++; continue; }
        if (toks[i].t === 'num') { i++; continue; }
        throw err('unexpected', toks[i].line, toks[i].v);
      }
      i++;
      out.push(`function ${ident(name.v)}(${params.join(', ')})`);
      continue;
    }
    if (t.t === 'id' && t.v === 'const' && toks[i + 1]?.t === 'id' && TYPES.has(toks[i + 1].v)) {
      i++;
      declaration(true);
      continue;
    }
    if (t.t === 'id' && TYPES.has(t.v) && t.v !== 'vazio' && toks[i + 1]?.t === 'id' && atStmtStart()) {
      declaration(false);
      continue;
    }
    if (t.t === 'id' && t.v === 'caso' && toks[i + 1]?.v === 'contrario') { out.push('default'); i += 2; continue; }
    if (t.t === 'id' && t.v === 'leia') throw err('unsupported', t.line, 'leia');
    if (t.t === 'id' && KW[t.v]) { out.push(KW[t.v]); i++; continue; }
    if (t.t === 'id') { out.push(ident(t.v)); i++; continue; }
    out.push(t.v);
    i++;
  }
  // Join tokens; put ";" between two statements written on the same line
  // (e.g. `caso 1: escreva("um") pare`), but never right after an if/while/for head.
  let js = '';
  const parens = [];
  let prev = null, prevHeadClose = false;
  const NO_SEMI_AFTER = new Set(['return', 'let', 'const', 'else', 'do', 'case', 'function', 'if', 'while', 'for', 'switch', 'default', 'typeof', 'new']);
  for (const p of out) {
    if (p === '\n') { js += '\n'; prev = null; continue; }
    const isWord = /^[A-Za-z_\u00C0-\u024F]/.test(p) && !/^(let |const |function )/.test(p) ? true : /^(let|const|function) /.test(p);
    if (isWord && prev !== null) {
      const valueEnd = (prev === ')' && !prevHeadClose) || prev === ']' || /^["'\d]/.test(prev) || prev === '++' || prev === '--' ||
        (/^[A-Za-z_\u00C0-\u024F][\w\u00C0-\u024F]*$/.test(prev) && !NO_SEMI_AFTER.has(prev));
      if (valueEnd && p !== 'else') js += ';';
    }
    if (p === '(') parens.push(['if', 'while', 'for', 'switch'].includes(prev) ? 'head' : 'n');
    let closedHead = false;
    if (p === ')') closedHead = parens.pop() === 'head';
    const needsSpace = js && !/[\s([{.!;]$/.test(js) && !/^[)\]},.;:(\[]/.test(p) && !(p === '++' || p === '--');
    js += (needsSpace ? ' ' : '') + p;
    prev = p;
    prevHeadClose = closedHead;
  }
  if (hasInicio) js += ';inicio();';
  return '{' + js + '\n}';
}
