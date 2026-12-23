// Python (robot subset) -> JavaScript translator.
// Supports the parts of Python used to program robots: variables, numbers, strings,
// f-strings, lists, dicts, tuples, if/elif/else, while, for, range, def with default and
// keyword arguments, lambda, list comprehensions, try/except, global, and the math,
// time and random modules. Classes, generators and imports of other modules are not
// available. The output is plain JS that asyncify() then makes cooperative.
import { CodeError } from './asyncify.js';

const KEYWORDS = new Set(['False', 'None', 'True', 'and', 'as', 'assert', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield']);
const OPS3 = ['**=', '//=', '>>=', '<<=', '...'];
const OPS2 = ['**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '->', '<<', '>>', ':='];
const OPS1 = '+-*/%@<>=()[]{},:.;&|^~';

export const PY_BUILTINS = ['print', 'len', 'range', 'int', 'float', 'str', 'bool', 'abs', 'min', 'max', 'sum', 'round', 'sorted', 'reversed', 'list', 'dict', 'tuple', 'set', 'enumerate', 'zip', 'map', 'filter', 'any', 'all', 'chr', 'ord', 'input', 'type', 'isinstance', 'divmod', 'pow',
  'Exception', 'ValueError', 'TypeError', 'RuntimeError', 'KeyError', 'IndexError', 'ZeroDivisionError', 'StopIteration'];
const PY_MODULES = new Set(['math', 'time', 'random', 'robo', 'robot']);
const DISPATCH = new Set(['append', 'extend', 'insert', 'remove', 'pop', 'index', 'count', 'sort', 'reverse', 'copy', 'clear',
  'upper', 'lower', 'strip', 'lstrip', 'rstrip', 'split', 'join', 'replace', 'startswith', 'endswith', 'find', 'format',
  'keys', 'values', 'items', 'get', 'update', 'isdigit', 'isalpha', 'title', 'capitalize', 'zfill', 'setdefault']);

const err = (key, line, extra = '') => new CodeError(key + (extra ? ': ' + extra : ''), line);

// ---------------- tokenizer ----------------
export function tokenizePython(src) {
  const out = [];
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const indents = [0];
  let depth = 0;
  let li = 0;
  let pendingCont = false;
  while (li < lines.length) {
    let line = lines[li];
    const lineNo = li + 1;
    let i = 0;
    if (depth === 0 && !pendingCont) {
      let col = 0;
      while (i < line.length && (line[i] === ' ' || line[i] === '\t')) { col += line[i] === '\t' ? 4 : 1; i++; }
      if (i >= line.length || line[i] === '#') { li++; continue; }
      if (col > indents[indents.length - 1]) { indents.push(col); out.push({ t: 'indent', line: lineNo }); }
      else {
        while (col < indents[indents.length - 1]) { indents.pop(); out.push({ t: 'dedent', line: lineNo }); }
        if (col !== indents[indents.length - 1]) throw err('indentation', lineNo);
      }
    }
    pendingCont = false;
    let endedWithNewline = true;
    while (i < line.length) {
      const c = line[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      if (c === '\\' && i === line.length - 1) { pendingCont = true; endedWithNewline = false; i++; break; }
      // strings with optional prefixes
      const pm = /^([rRbBfFuU]{0,2})(['"])/.exec(line.slice(i));
      if (pm && (pm[1] === '' || /^[a-zA-Z]+$/.test(pm[1])) && (pm[1].length === 0 || !/[\w]/.test(line[i - 1] || ''))) {
        const prefix = pm[1].toLowerCase();
        const q = pm[2];
        let j = i + pm[1].length;
        const triple = line.slice(j, j + 3) === q.repeat(3);
        const quote = triple ? q.repeat(3) : q;
        j += quote.length;
        let raw = '';
        const startLine = lineNo;
        for (;;) {
          if (j >= line.length) {
            if (!triple) throw err('unterminated_string', lineNo);
            raw += '\n'; li++;
            if (li >= lines.length) throw err('unterminated_string', startLine);
            line = lines[li]; j = 0; continue;
          }
          if (line[j] === '\\' && !prefix.includes('r')) { raw += line[j] + (line[j + 1] ?? ''); j += 2; continue; }
          if (line.slice(j, j + quote.length) === quote) { j += quote.length; break; }
          raw += line[j++];
        }
        const value = prefix.includes('r') ? raw : unescape(raw);
        out.push({ t: prefix.includes('f') ? 'fstr' : 'str', v: prefix.includes('f') ? raw : value, raw: prefix.includes('r'), line: startLine });
        i = j;
        continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(line[i + 1] || ''))) {
        const m = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?)/.exec(line.slice(i));
        let v = m[0].replace(/_/g, '');
        if (/^0[oO]/.test(v)) v = String(parseInt(v.slice(2), 8));
        out.push({ t: 'num', v, line: lineNo });
        i += m[0].length;
        continue;
      }
      if (/[A-Za-z_\u00C0-\u024F]/.test(c)) {
        const m = /^[A-Za-z_\u00C0-\u024F][\w\u00C0-\u024F]*/.exec(line.slice(i));
        out.push({ t: KEYWORDS.has(m[0]) ? 'kw' : 'name', v: m[0], line: lineNo });
        i += m[0].length;
        continue;
      }
      const s3 = line.slice(i, i + 3), s2 = line.slice(i, i + 2);
      let op = OPS3.includes(s3) ? s3 : OPS2.includes(s2) ? s2 : OPS1.includes(c) ? c : null;
      if (!op) throw err('unexpected_char', lineNo, c);
      if ('([{'.includes(op)) depth++;
      if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
      out.push({ t: 'op', v: op, line: lineNo });
      i += op.length;
    }
    if (depth === 0 && endedWithNewline && out.length && out[out.length - 1].t !== 'nl' && out[out.length - 1].t !== 'indent' && out[out.length - 1].t !== 'dedent') {
      out.push({ t: 'nl', line: lineNo });
    }
    li++;
  }
  const last = lines.length;
  if (out.length && out[out.length - 1].t !== 'nl') out.push({ t: 'nl', line: last });
  while (indents.length > 1) { indents.pop(); out.push({ t: 'dedent', line: last }); }
  out.push({ t: 'eof', line: last });
  return out;
}

function unescape(s) {
  return s.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|N\{[^}]*\}|[\s\S])/g, (m, e) => {
    if (e[0] === 'x' || e[0] === 'u') return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: '\n', t: '\t', r: '\r', '0': '\0', '\\': '\\', "'": "'", '"': '"', '\n': '', a: '\x07', b: '\b', f: '\f', v: '\v' }[e] ?? '\\' + e;
  });
}

// ---------------- parser ----------------
class Parser {
  constructor(tokens) { this.toks = tokens; this.i = 0; }
  get cur() { return this.toks[this.i]; }
  peek(n = 1) { return this.toks[this.i + n]; }
  is(t, v) { const c = this.cur; return c.t === t && (v === undefined || c.v === v); }
  isOp(v) { return this.is('op', v); }
  isKw(v) { return this.is('kw', v); }
  next() { return this.toks[this.i++]; }
  expect(t, v) {
    if (!this.is(t, v)) throw err('expected', this.cur.line, `${v || t} (${describe(this.cur)})`);
    return this.next();
  }
  eat(t, v) { if (this.is(t, v)) { this.next(); return true; } return false; }

  module() {
    const body = [];
    while (!this.is('eof')) {
      if (this.eat('nl')) continue;
      body.push(...this.statement());
    }
    return body;
  }

  block() {
    this.expect('op', ':');
    if (!this.is('nl')) {
      const s = this.simpleStatements();
      return s;
    }
    this.expect('nl');
    if (!this.is('indent')) throw err('expected_indent', this.cur.line);
    this.next();
    const body = [];
    while (!this.is('dedent') && !this.is('eof')) {
      if (this.eat('nl')) continue;
      body.push(...this.statement());
    }
    this.eat('dedent');
    return body;
  }

  statement() {
    const c = this.cur, line = c.line;
    if (c.t === 'kw') {
      switch (c.v) {
        case 'if': return [this.ifStmt()];
        case 'while': {
          this.next();
          const cond = this.expr();
          const body = this.block();
          if (this.isKw('else')) throw err('unsupported', this.cur.line, 'while ... else');
          return [{ k: 'while', cond, body, line }];
        }
        case 'for': {
          this.next();
          const target = this.targetList();
          this.expect('kw', 'in');
          const iter = this.exprList();
          const body = this.block();
          if (this.isKw('else')) throw err('unsupported', this.cur.line, 'for ... else');
          return [{ k: 'for', target, iter, body, line }];
        }
        case 'def': return [this.defStmt()];
        case 'try': return [this.tryStmt()];
        case 'class': throw err('unsupported', line, 'class');
        case 'with': throw err('unsupported', line, 'with');
      }
    }
    if (c.t === 'op' && c.v === '@') throw err('unsupported', line, 'decorators');
    return this.simpleStatements();
  }

  simpleStatements() {
    const out = [this.simple()];
    while (this.eat('op', ';')) { if (this.is('nl')) break; out.push(this.simple()); }
    if (!this.is('eof')) this.expect('nl');
    return out;
  }

  simple() {
    const c = this.cur, line = c.line;
    if (c.t === 'kw') {
      switch (c.v) {
        case 'pass': this.next(); return { k: 'pass', line };
        case 'break': this.next(); return { k: 'break', line };
        case 'continue': this.next(); return { k: 'continue', line };
        case 'return': {
          this.next();
          const e = this.is('nl') || this.isOp(';') ? null : this.exprList();
          return { k: 'return', e, line };
        }
        case 'global': case 'nonlocal': {
          this.next();
          const names = [this.expect('name').v];
          while (this.eat('op', ',')) names.push(this.expect('name').v);
          return { k: 'global', names, line };
        }
        case 'import': {
          this.next();
          const mods = [];
          do { let n = this.expect('name').v; while (this.eat('op', '.')) n += '.' + this.expect('name').v; let as = null; if (this.eat('kw', 'as')) as = this.expect('name').v; mods.push({ n, as }); } while (this.eat('op', ','));
          return { k: 'import', mods, line };
        }
        case 'from': {
          this.next();
          let n = this.expect('name').v; while (this.eat('op', '.')) n += '.' + this.expect('name').v;
          this.expect('kw', 'import');
          const names = [];
          if (this.eat('op', '*')) names.push('*');
          else {
            const paren = this.eat('op', '(');
            do { if (paren && this.isOp(')')) break; const a = this.expect('name').v; let as = a; if (this.eat('kw', 'as')) as = this.expect('name').v; names.push({ a, as }); } while (this.eat('op', ','));
            if (paren) this.expect('op', ')');
          }
          return { k: 'from', mod: n, names, line };
        }
        case 'raise': {
          this.next();
          const e = this.is('nl') ? null : this.expr();
          return { k: 'raise', e, line };
        }
        case 'assert': {
          this.next();
          const e = this.expr();
          const msg = this.eat('op', ',') ? this.expr() : null;
          return { k: 'assert', e, msg, line };
        }
        case 'del': {
          this.next();
          const targets = [this.expr()];
          while (this.eat('op', ',')) targets.push(this.expr());
          return { k: 'del', targets, line };
        }
        case 'yield': throw err('unsupported', line, 'yield');
      }
    }
    const first = this.exprList();
    if (this.isOp('=')) {
      const targets = [first];
      let value;
      while (this.eat('op', '=')) {
        value = this.exprList();
        if (this.isOp('=')) targets.push(value);
      }
      targets.forEach(t => checkTarget(t, line));
      return { k: 'assign', targets, value, line };
    }
    if (this.isOp(':') ) {
      // annotated assignment  x: int = 3
      this.next();
      this.expr();
      if (this.eat('op', '=')) { const value = this.exprList(); checkTarget(first, line); return { k: 'assign', targets: [first], value, line }; }
      return { k: 'pass', line };
    }
    const c2 = this.cur;
    if (c2.t === 'op' && /^(\+|-|\*|\/|\/\/|%|\*\*|&|\||\^|<<|>>)=$/.test(c2.v)) {
      this.next();
      const value = this.exprList();
      checkTarget(first, line);
      return { k: 'aug', target: first, op: c2.v.slice(0, -1), value, line };
    }
    return { k: 'expr', e: first, line };
  }

  ifStmt() {
    const line = this.cur.line;
    this.next();
    const branches = [{ cond: this.expr(), body: this.block() }];
    let orelse = null;
    for (;;) {
      if (this.isKw('elif')) { this.next(); branches.push({ cond: this.expr(), body: this.block() }); continue; }
      if (this.isKw('else')) { this.next(); orelse = this.block(); }
      break;
    }
    return { k: 'if', branches, orelse, line };
  }

  defStmt() {
    const line = this.cur.line;
    this.next();
    const name = this.expect('name').v;
    this.expect('op', '(');
    const params = this.params(')');
    this.expect('op', ')');
    if (this.eat('op', '->')) this.expr();
    const body = this.block();
    return { k: 'def', name, params, body, line };
  }

  params(close) {
    const params = [];
    while (!this.isOp(close)) {
      let star = '';
      if (this.eat('op', '*')) star = '*'; else if (this.eat('op', '**')) star = '**';
      if (star === '*' && (this.isOp(',') || this.isOp(close))) { this.eat('op', ','); continue; }
      const name = this.expect('name').v;
      if (close === ')' && this.eat('op', ':')) this.expr();
      const def = this.eat('op', '=') ? this.expr() : null;
      params.push({ name, def, star });
      if (!this.eat('op', ',')) break;
    }
    return params;
  }

  tryStmt() {
    const line = this.cur.line;
    this.next();
    const body = this.block();
    const handlers = [];
    let fin = null;
    while (this.isKw('except')) {
      this.next();
      let name = null;
      if (!this.isOp(':')) { this.expr(); if (this.eat('kw', 'as')) name = this.expect('name').v; }
      handlers.push({ name, body: this.block() });
    }
    if (this.isKw('else')) throw err('unsupported', this.cur.line, 'try ... else');
    if (this.eat('kw', 'finally')) fin = this.block();
    if (!handlers.length && !fin) throw err('expected', line, 'except/finally');
    return { k: 'try', body, handlers, fin, line };
  }

  targetList() {
    const first = this.orExpr(true);
    if (this.isOp(',')) {
      const items = [first];
      while (this.eat('op', ',')) { if (this.isKw('in') || this.isOp('=')) break; items.push(this.orExpr(true)); }
      return { e: 'tuple', items };
    }
    return first;
  }

  exprList() {
    const first = this.expr();
    if (this.isOp(',')) {
      const items = [first];
      while (this.eat('op', ',')) {
        if (this.is('nl') || this.isOp('=') || this.isOp(')') || this.is('eof') || this.isOp(';')) break;
        items.push(this.expr());
      }
      return { e: 'tuple', items };
    }
    return first;
  }

  expr() {
    if (this.isKw('lambda')) {
      this.next();
      const params = this.params(':');
      this.expect('op', ':');
      return { e: 'lambda', params, body: this.expr() };
    }
    const a = this.orExpr();
    if (this.isKw('if')) {
      this.next();
      const cond = this.orExpr();
      this.expect('kw', 'else');
      const b = this.expr();
      return { e: 'ifexp', cond, a, b };
    }
    return a;
  }

  orExpr(noIn) {
    let l = this.andExpr(noIn);
    while (this.isKw('or')) { this.next(); l = { e: 'bool', op: '||', l, r: this.andExpr(noIn) }; }
    return l;
  }
  andExpr(noIn) {
    let l = this.notExpr(noIn);
    while (this.isKw('and')) { this.next(); l = { e: 'bool', op: '&&', l, r: this.notExpr(noIn) }; }
    return l;
  }
  notExpr(noIn) {
    if (this.isKw('not')) { this.next(); return { e: 'not', v: this.notExpr(noIn) }; }
    return this.comparison(noIn);
  }
  comparison(noIn) {
    const first = this.bitOr();
    const ops = [], vals = [first];
    for (;;) {
      const c = this.cur;
      let op = null;
      if (c.t === 'op' && ['<', '>', '==', '!=', '<=', '>='].includes(c.v)) { op = c.v; this.next(); }
      else if (!noIn && this.isKw('in')) { op = 'in'; this.next(); }
      else if (this.isKw('not') && this.peek().t === 'kw' && this.peek().v === 'in' && !noIn) { this.next(); this.next(); op = 'not in'; }
      else if (this.isKw('is')) { this.next(); op = this.eat('kw', 'not') ? 'is not' : 'is'; }
      if (!op) break;
      ops.push(op); vals.push(this.bitOr());
    }
    return ops.length ? { e: 'cmp', ops, vals } : first;
  }
  binLevel(ops, nextFn) {
    let l = nextFn();
    while (this.cur.t === 'op' && ops.includes(this.cur.v)) { const op = this.next().v; l = { e: 'bin', op, l, r: nextFn() }; }
    return l;
  }
  bitOr() { return this.binLevel(['|'], () => this.bitXor()); }
  bitXor() { return this.binLevel(['^'], () => this.bitAnd()); }
  bitAnd() { return this.binLevel(['&'], () => this.shift()); }
  shift() { return this.binLevel(['<<', '>>'], () => this.arith()); }
  arith() { return this.binLevel(['+', '-'], () => this.term()); }
  term() { return this.binLevel(['*', '/', '//', '%', '@'], () => this.factor()); }
  factor() {
    if (this.cur.t === 'op' && ['-', '+', '~'].includes(this.cur.v)) { const op = this.next().v; return { e: 'unary', op, v: this.factor() }; }
    return this.power();
  }
  power() {
    const base = this.postfix();
    if (this.eat('op', '**')) return { e: 'bin', op: '**', l: base, r: this.factor() };
    return base;
  }
  postfix() {
    let e = this.atom();
    for (;;) {
      if (this.eat('op', '.')) { e = { e: 'attr', obj: e, name: this.expect('name').v }; continue; }
      if (this.isOp('(')) { this.next(); e = this.callArgs(e); continue; }
      if (this.isOp('[')) {
        this.next();
        e = { e: 'sub', obj: e, index: this.subscript() };
        this.expect('op', ']');
        continue;
      }
      return e;
    }
  }
  subscript() {
    const part = () => (this.isOp(':') || this.isOp(']') ? null : this.expr());
    const lo = part();
    if (!this.isOp(':')) {
      if (this.isOp(',')) { const items = [lo]; while (this.eat('op', ',')) { if (this.isOp(']')) break; items.push(this.expr()); } return { e: 'tuple', items }; }
      return lo;
    }
    this.next();
    const hi = part();
    let step = null;
    if (this.eat('op', ':')) step = part();
    return { e: 'slice', lo, hi, step };
  }
  callArgs(fn) {
    const args = [], kwargs = [];
    while (!this.isOp(')')) {
      if (this.eat('op', '*')) { args.push({ e: 'star', v: this.expr() }); }
      else if (this.eat('op', '**')) throw err('unsupported', this.cur.line, '**kwargs');
      else if (this.cur.t === 'name' && this.peek().t === 'op' && this.peek().v === '=') {
        const name = this.next().v; this.next();
        kwargs.push({ name, v: this.expr() });
      } else {
        const a = this.expr();
        if (this.isKw('for')) { args.push(this.comprehension(a, ')')); continue; }
        args.push(a);
      }
      if (!this.eat('op', ',')) break;
    }
    this.expect('op', ')');
    return { e: 'call', fn, args, kwargs };
  }
  comprehension(elt, close, key = null) {
    const gens = [];
    while (this.isKw('for')) {
      this.next();
      const target = this.targetList();
      this.expect('kw', 'in');
      const iter = this.orExpr();
      const conds = [];
      while (this.isKw('if')) { this.next(); conds.push(this.orExpr()); }
      gens.push({ target, iter, conds });
    }
    return { e: key ? 'dictcomp' : 'listcomp', elt, key, gens };
  }
  atom() {
    const c = this.cur;
    if (c.t === 'num') { this.next(); return { e: 'num', v: c.v }; }
    if (c.t === 'str' || c.t === 'fstr') {
      const parts = [];
      while (this.is('str') || this.is('fstr')) {
        const t = this.next();
        parts.push(t.t === 'fstr' ? { e: 'fstr', raw: t.v, rawStr: t.raw, line: t.line } : { e: 'str', v: t.v });
      }
      return parts.length === 1 ? parts[0] : { e: 'concat', parts };
    }
    if (c.t === 'name') { this.next(); return { e: 'name', v: c.v, line: c.line }; }
    if (c.t === 'kw') {
      if (c.v === 'True') { this.next(); return { e: 'const', v: 'true' }; }
      if (c.v === 'False') { this.next(); return { e: 'const', v: 'false' }; }
      if (c.v === 'None') { this.next(); return { e: 'const', v: 'null' }; }
    }
    if (c.t === 'op') {
      if (c.v === '(') {
        this.next();
        if (this.eat('op', ')')) return { e: 'tuple', items: [] };
        const first = this.expr();
        if (this.isKw('for')) { const comp = this.comprehension(first, ')'); this.expect('op', ')'); return comp; }
        if (this.isOp(',')) {
          const items = [first];
          while (this.eat('op', ',')) { if (this.isOp(')')) break; items.push(this.expr()); }
          this.expect('op', ')');
          return { e: 'tuple', items };
        }
        this.expect('op', ')');
        return { e: 'paren', v: first };
      }
      if (c.v === '[') {
        this.next();
        const items = [];
        if (!this.isOp(']')) {
          const first = this.expr();
          if (this.isKw('for')) { const comp = this.comprehension(first, ']'); this.expect('op', ']'); return comp; }
          items.push(first);
          while (this.eat('op', ',')) { if (this.isOp(']')) break; items.push(this.expr()); }
        }
        this.expect('op', ']');
        return { e: 'list', items };
      }
      if (c.v === '{') {
        this.next();
        const entries = [];
        if (this.isOp('}')) { this.next(); return { e: 'dict', entries }; }
        const k = this.expr();
        if (!this.isOp(':')) {
          const items = [k];
          if (this.isKw('for')) { const comp = this.comprehension(k, '}'); this.expect('op', '}'); return { e: 'call', fn: { e: 'name', v: 'set' }, args: [comp], kwargs: [] }; }
          while (this.eat('op', ',')) { if (this.isOp('}')) break; items.push(this.expr()); }
          this.expect('op', '}');
          return { e: 'call', fn: { e: 'name', v: 'set' }, args: [{ e: 'list', items }], kwargs: [] };
        }
        this.next();
        const v = this.expr();
        if (this.isKw('for')) { const comp = this.comprehension(v, '}', k); this.expect('op', '}'); return comp; }
        entries.push([k, v]);
        while (this.eat('op', ',')) {
          if (this.isOp('}')) break;
          const kk = this.expr(); this.expect('op', ':'); entries.push([kk, this.expr()]);
        }
        this.expect('op', '}');
        return { e: 'dict', entries };
      }
    }
    throw err('unexpected', c.line, describe(c));
  }
}

function describe(tok) {
  if (tok.t === 'nl') return 'end of line';
  if (tok.t === 'eof') return 'end of program';
  if (tok.t === 'indent' || tok.t === 'dedent') return 'indentation';
  return `"${tok.v}"`;
}

function checkTarget(t, line) {
  if (t.e === 'name' || t.e === 'attr' || t.e === 'sub') return;
  if (t.e === 'tuple' || t.e === 'list') { t.items.forEach(x => checkTarget(x, line)); return; }
  throw err('bad_assign', line);
}

// ---------------- emitter ----------------
class Emitter {
  constructor(opts) { this.opts = opts; this.userNames = new Set(); this.tmp = 0; }

  collectNames(stmts, set, globals) {
    const addTarget = (t) => {
      if (t.e === 'name') { if (!globals.has(t.v)) set.add(t.v); }
      else if (t.e === 'tuple' || t.e === 'list') t.items.forEach(addTarget);
    };
    for (const s of stmts) {
      switch (s.k) {
        case 'assign': s.targets.forEach(addTarget); break;
        case 'aug': addTarget(s.target); break;
        case 'for': addTarget(s.target); this.collectNames(s.body, set, globals); break;
        case 'while': this.collectNames(s.body, set, globals); break;
        case 'if': s.branches.forEach(b => this.collectNames(b.body, set, globals)); if (s.orelse) this.collectNames(s.orelse, set, globals); break;
        case 'try': this.collectNames(s.body, set, globals); s.handlers.forEach(h => { if (h.name && !globals.has(h.name)) set.add(h.name); this.collectNames(h.body, set, globals); }); if (s.fin) this.collectNames(s.fin, set, globals); break;
        case 'def': break; // declared by the function declaration itself
        case 'import': for (const m of s.mods) if (m.as) set.add(m.as); break;
        case 'from': for (const n of s.names) if (n !== '*' && n.as !== n.a) set.add(n.as); break;
      }
    }
    return set;
  }
  globalsOf(stmts, out = new Set()) {
    for (const s of stmts) {
      if (s.k === 'global') s.names.forEach(n => out.add(n));
      for (const k of ['body', 'orelse', 'fin']) if (Array.isArray(s[k])) this.globalsOf(s[k], out);
      if (s.branches) s.branches.forEach(b => this.globalsOf(b.body, out));
      if (s.handlers) s.handlers.forEach(h => this.globalsOf(h.body, out));
    }
    return out;
  }
  allUserNames(stmts) {
    const walk = (list) => {
      for (const s of list) {
        this.collectNames([s], this.userNames, new Set());
        if (s.k === 'def') { s.params.forEach(p => this.userNames.add(p.name)); walk(s.body); }
        for (const k of ['body', 'orelse', 'fin']) if (Array.isArray(s[k]) && s.k !== 'def') walk(s[k]);
        if (s.branches) s.branches.forEach(b => walk(b.body));
        if (s.handlers) s.handlers.forEach(h => walk(h.body));
      }
    };
    walk(stmts);
  }

  module(stmts) {
    this.allUserNames(stmts);
    const names = this.collectNames(stmts, new Set(), new Set());
    const decl = names.size ? `let ${[...names].join(', ')};\n` : '';
    return '{' + decl + this.stmts(stmts, '') + '\n}';
  }

  stmts(list, ind) { return list.map(s => this.stmt(s, ind)).join('\n'); }

  stmt(s, ind) {
    const ln = this.opts.lines ? `__ln(${s.line});` : '';
    const I = ind;
    switch (s.k) {
      case 'expr': return `${I}${ln}${this.ex(s.e)};`;
      case 'pass': return `${I}${ln}`;
      case 'break': return `${I}${ln}break;`;
      case 'continue': return `${I}${ln}continue;`;
      case 'return': return `${I}${ln}return${s.e ? ' ' + this.ex(s.e) : ''};`;
      case 'global': return `${I}`;
      case 'import': return `${I}${ln}` + s.mods.filter(m => m.as).map(m => `${m.as} = ${this.modRef(m.n)};`).join(' ');
      case 'from': {
        if (s.names[0] === '*') return `${I}${ln}`;
        return `${I}${ln}` + s.names.filter(n => n.as !== n.a).map(n => `${n.as} = ${this.modRef(s.mod)}.${n.a};`).join(' ');
      }
      case 'raise': return `${I}${ln}throw __py.exc(${s.e ? this.ex(s.e) : 'null'});`;
      case 'assert': return `${I}${ln}if (!__py.t(${this.ex(s.e)})) throw __py.exc(${s.msg ? this.ex(s.msg) : '"AssertionError"'});`;
      case 'del': return `${I}${ln}` + s.targets.map(t => t.e === 'sub' ? `__py.del(${this.ex(t.obj)}, ${this.ex(t.index)});` : t.e === 'name' ? `${t.v} = undefined;` : '').join(' ');
      case 'assign': {
        if (s.targets.length === 1) return `${I}${ln}${this.assignTo(s.targets[0], this.ex(s.value))};`;
        const tmp = `__v${this.tmp++}`;
        return `${I}${ln}{ const ${tmp} = ${this.ex(s.value)}; ${s.targets.map(t => this.assignTo(t, tmp) + ';').join(' ')} }`;
      }
      case 'aug': {
        const t = s.target;
        const cur = this.ex(t);
        const val = this.binop(s.op, cur, this.ex(s.value));
        return `${I}${ln}${this.assignTo(t, val)};`;
      }
      case 'if': {
        let out = '';
        s.branches.forEach((b, i) => {
          out += `${i ? ' else ' : I + ln}if (${this.cond(b.cond)}) {\n${this.stmts(b.body, I + '  ')}\n${I}}`;
        });
        if (s.orelse) out += ` else {\n${this.stmts(s.orelse, I + '  ')}\n${I}}`;
        return out;
      }
      case 'while': return `${I}${ln}while (${this.cond(s.cond)}) {\n${this.stmts(s.body, I + '  ')}\n${I}}`;
      case 'for': {
        const tgt = this.patternOf(s.target);
        return `${I}${ln}for (${tgt} of __py.iter(${this.ex(s.iter)})) {\n${this.stmts(s.body, I + '  ')}\n${I}}`;
      }
      case 'def': {
        const globals = this.globalsOf(s.body);
        const params = new Set(s.params.map(p => p.name));
        const locals = [...this.collectNames(s.body, new Set(), globals)].filter(n => !params.has(n));
        const ps = s.params.map(p => p.star === '*' ? `...${p.name}` : p.star === '**' ? `${p.name} = {}` : p.def ? `${p.name} = ${this.ex(p.def)}` : p.name).join(', ');
        const decl = locals.length ? `${I}  let ${locals.join(', ')};\n` : '';
        const names = JSON.stringify(s.params.filter(p => !p.star).map(p => p.name));
        return `${I}function ${s.name}(${ps}) {\n${decl}${this.stmts(s.body, I + '  ')}\n${I}}\n${I}${s.name}.__p = ${names};`;
      }
      case 'try': {
        let out = `${I}${ln}try {\n${this.stmts(s.body, I + '  ')}\n${I}}`;
        if (s.handlers.length) {
          const h = s.handlers[0];
          out += ` catch (__e) {\n${h.name ? `${I}  ${h.name} = __py.excValue(__e);\n` : ''}${this.stmts(h.body, I + '  ')}\n${I}}`;
        }
        if (s.fin) out += ` finally {\n${this.stmts(s.fin, I + '  ')}\n${I}}`;
        return out;
      }
    }
    throw err('unsupported', s.line, s.k);
  }

  modRef(n) {
    const root = n.split('.')[0];
    return PY_MODULES.has(root) ? n : `__py.module(${JSON.stringify(n)})`;
  }

  patternOf(t) {
    if (t.e === 'name') return t.v;
    if (t.e === 'tuple' || t.e === 'list') return `[${t.items.map(x => this.patternOf(x)).join(', ')}]`;
    throw err('bad_assign', null);
  }

  assignTo(t, value) {
    if (t.e === 'name') return `${t.v} = ${value}`;
    if (t.e === 'attr') return `${this.ex(t.obj)}.${t.name} = ${value}`;
    if (t.e === 'sub') return `__py.si(${this.ex(t.obj)}, ${this.ex(t.index)}, ${value})`;
    if (t.e === 'tuple' || t.e === 'list') {
      if (t.items.every(x => x.e === 'name' || x.e === 'tuple' || x.e === 'list')) return `[${t.items.map(x => this.patternOf(x)).join(', ')}] = __py.unpack(${value}, ${t.items.length})`;
      const tmp = `__u${this.tmp++}`;
      return `(() => { const ${tmp} = __py.unpack(${value}, ${t.items.length}); ${t.items.map((x, i) => this.assignTo(x, `${tmp}[${i}]`) + ';').join(' ')} })()`;
    }
    throw err('bad_assign', null);
  }

  cond(e) {
    if (e.e === 'cmp' || e.e === 'not' || (e.e === 'const' && e.v !== 'null')) return this.ex(e);
    if (e.e === 'bool') return `${this.cond(e.l)} ${e.op} ${this.cond(e.r)}`;
    return `__py.t(${this.ex(e)})`;
  }

  binop(op, a, b) {
    switch (op) {
      case '+': return `__py.add(${a}, ${b})`;
      case '*': return `__py.mul(${a}, ${b})`;
      case '/': return `__py.div(${a}, ${b})`;
      case '//': return `__py.fdiv(${a}, ${b})`;
      case '%': return `__py.mod(${a}, ${b})`;
      case '**': return `((${a}) ** (${b}))`;
      case '@': throw err('unsupported', null, '@');
      default: return `(${a} ${op} ${b})`;
    }
  }

  ex(e) {
    switch (e.e) {
      case 'num': return e.v;
      case 'str': return JSON.stringify(e.v);
      case 'const': return e.v;
      case 'concat': return '(' + e.parts.map(p => this.ex(p)).join(' + ') + ')';
      case 'fstr': return this.fstring(e);
      case 'name': {
        if (!this.userNames.has(e.v) && PY_BUILTINS.includes(e.v)) return `__py.${e.v}`;
        if (e.v === 'self') throw err('unsupported', e.line, 'self/class');
        return e.v;
      }
      case 'paren': return `(${this.ex(e.v)})`;
      case 'tuple': case 'list': return `[${e.items.map(x => x.e === 'star' ? '...' + this.ex(x.v) : this.ex(x)).join(', ')}]`;
      case 'dict': return `__py.dict([${e.entries.map(([k, v]) => `[${this.ex(k)}, ${this.ex(v)}]`).join(', ')}])`;
      case 'unary': return e.op === '-' ? `(-${this.ex(e.v)})` : e.op === '~' ? `(~${this.ex(e.v)})` : `(+${this.ex(e.v)})`;
      case 'not': return `!${this.cond(e.v)}`;
      case 'bool': return `(${this.ex(e.l)} ${e.op} ${this.ex(e.r)})`;
      case 'bin': return this.binop(e.op, this.ex(e.l), this.ex(e.r));
      case 'cmp': {
        const parts = [];
        for (let i = 0; i < e.ops.length; i++) {
          const a = this.ex(e.vals[i]), b = this.ex(e.vals[i + 1]), op = e.ops[i];
          let s;
          switch (op) {
            case '==': s = `__py.eq(${a}, ${b})`; break;
            case '!=': s = `!__py.eq(${a}, ${b})`; break;
            case 'in': s = `__py.has(${b}, ${a})`; break;
            case 'not in': s = `!__py.has(${b}, ${a})`; break;
            case 'is': s = `(${a} === ${b})`; break;
            case 'is not': s = `(${a} !== ${b})`; break;
            default: s = `(${a} ${op} ${b})`;
          }
          parts.push(s);
        }
        return parts.length === 1 ? parts[0] : '(' + parts.join(' && ') + ')';
      }
      case 'ifexp': return `(${this.cond(e.cond)} ? ${this.ex(e.a)} : ${this.ex(e.b)})`;
      case 'attr': return `${this.ex(e.obj)}.${e.name}`;
      case 'sub': {
        if (e.index && e.index.e === 'slice') {
          const s = e.index;
          return `__py.sl(${this.ex(e.obj)}, ${s.lo ? this.ex(s.lo) : 'null'}, ${s.hi ? this.ex(s.hi) : 'null'}, ${s.step ? this.ex(s.step) : 'null'})`;
        }
        return `__py.gi(${this.ex(e.obj)}, ${this.ex(e.index)})`;
      }
      case 'lambda': {
        const ps = e.params.map(p => p.def ? `${p.name} = ${this.ex(p.def)}` : p.name).join(', ');
        return `((${ps}) => (${this.ex(e.body)}))`;
      }
      case 'call': return this.call(e);
      case 'listcomp': case 'dictcomp': {
        let body = e.e === 'dictcomp' ? `__r.set(${this.ex(e.key)}, ${this.ex(e.elt)});` : `__r.push(${this.ex(e.elt)});`;
        for (let i = e.gens.length - 1; i >= 0; i--) {
          const g = e.gens[i];
          if (g.conds.length) body = `if (${g.conds.map(c => this.cond(c)).join(' && ')}) { ${body} }`;
          body = `for (const ${this.patternOf(g.target)} of __py.iter(${this.ex(g.iter)})) { ${body} }`;
        }
        return `(() => { const __r = ${e.e === 'dictcomp' ? 'new Map()' : '[]'}; ${body} return __r; })()`;
      }
      case 'star': return '...' + this.ex(e.v);
      case 'slice': throw err('unsupported', null, 'slice');
    }
    throw err('unsupported', null, e.e);
  }

  fstring(e) {
    const raw = e.raw;
    const parts = [];
    let i = 0, lit = '';
    while (i < raw.length) {
      const c = raw[i];
      if (c === '{' && raw[i + 1] === '{') { lit += '{'; i += 2; continue; }
      if (c === '}' && raw[i + 1] === '}') { lit += '}'; i += 2; continue; }
      if (c === '{') {
        if (lit) { parts.push(JSON.stringify(e.rawStr ? lit : unescape(lit))); lit = ''; }
        let depth = 1, j = i + 1, inner = '';
        while (j < raw.length && depth) {
          if (raw[j] === '{') depth++;
          else if (raw[j] === '}') { depth--; if (!depth) break; }
          inner += raw[j++];
        }
        if (depth) throw err('bad_fstring', e.line);
        let spec = '', conv = '';
        // split format spec at top-level ':' (ignore ':' inside brackets/strings)
        let d = 0, q = null, cut = -1;
        for (let k = 0; k < inner.length; k++) {
          const ch = inner[k];
          if (q) { if (ch === q) q = null; continue; }
          if (ch === '"' || ch === "'") q = ch;
          else if ('([{'.includes(ch)) d++;
          else if (')]}'.includes(ch)) d--;
          else if (ch === ':' && d === 0) { cut = k; break; }
        }
        let exprText = cut >= 0 ? inner.slice(0, cut) : inner;
        if (cut >= 0) spec = inner.slice(cut + 1);
        const cm = /!([rsa])\s*$/.exec(exprText);
        if (cm) { conv = cm[1]; exprText = exprText.slice(0, cm.index); }
        let selfDoc = '';
        if (/=\s*$/.test(exprText) && !/[=!<>]=\s*$/.test(exprText)) { selfDoc = exprText; exprText = exprText.replace(/=\s*$/, ''); }
        const toks = tokenizePython(exprText.trim());
        const p = new Parser(toks.filter(t => t.t !== 'nl' && t.t !== 'indent' && t.t !== 'dedent').concat([]));
        p.toks.push({ t: 'eof', line: e.line });
        const ast = p.expr();
        if (selfDoc) parts.push(JSON.stringify(selfDoc));
        parts.push(`__py.fmt(${this.ex(ast)}, ${JSON.stringify(spec)}, ${JSON.stringify(conv)})`);
        i = j + 1;
        continue;
      }
      lit += c; i++;
    }
    if (lit) parts.push(JSON.stringify(e.rawStr ? lit : unescape(lit)));
    return parts.length ? '(' + parts.join(' + ') + ')' : '""';
  }

  call(e) {
    const args = e.args.map(a => this.ex(a));
    const kw = e.kwargs.length ? `{${e.kwargs.map(k => `${JSON.stringify(k.name)}: ${this.ex(k.v)}`).join(', ')}}` : null;
    const f = e.fn;
    if (f.e === 'attr') {
      const objIsModule = f.obj.e === 'name' && PY_MODULES.has(f.obj.v) && !this.userNames.has(f.obj.v);
      if (!objIsModule && DISPATCH.has(f.name)) {
        return `__py.m(${this.ex(f.obj)}, ${JSON.stringify(f.name)}, [${args.join(', ')}]${kw ? ', ' + kw : ''})`;
      }
      if (kw) return `__py.mcall(${this.ex(f.obj)}, ${JSON.stringify(f.name)}, [${args.join(', ')}], ${kw})`;
      return `${this.ex(f)}(${args.join(', ')})`;
    }
    if (f.e === 'name' && !this.userNames.has(f.v) && PY_BUILTINS.includes(f.v)) {
      return `__py.${f.v}(${args.concat(kw ? [`__py.kw(${kw})`] : []).join(', ')})`;
    }
    if (kw) return `__py.call(${this.ex(f)}, [${args.join(', ')}], ${kw})`;
    return `${this.ex(f)}(${args.join(', ')})`;
  }
}

export function pythonToJs(src, opts = {}) {
  const tokens = tokenizePython(src);
  const ast = new Parser(tokens).module();
  return new Emitter({ lines: opts.lines !== false }).module(ast);
}
