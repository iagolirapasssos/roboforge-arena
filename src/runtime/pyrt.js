// Small Python runtime used by code translated from Python.
class KW { constructor(o) { this.o = o; } }
const isMap = (x) => x instanceof Map;
const isPlain = (x) => x && typeof x === 'object' && !Array.isArray(x) && !isMap(x) && !(x instanceof Set);

function pyErr(name, msg) { const e = new Error(msg); e.pyName = name; e.name = name; return e; }
const typeName = (x) => x === null || x === undefined ? 'NoneType' : typeof x === 'string' ? 'str' : typeof x === 'boolean' ? 'bool'
  : typeof x === 'number' ? (Number.isInteger(x) ? 'int' : 'float') : Array.isArray(x) ? 'list' : isMap(x) ? 'dict' : x instanceof Set ? 'set'
    : typeof x === 'function' ? 'function' : 'object';

export function repr(x, top = true) {
  if (x === null || x === undefined) return 'None';
  if (x === true) return 'True';
  if (x === false) return 'False';
  if (typeof x === 'number') return Number.isFinite(x) ? String(x) : (Number.isNaN(x) ? 'nan' : x > 0 ? 'inf' : '-inf');
  if (typeof x === 'string') return top ? x : `'${x.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  if (Array.isArray(x)) return '[' + x.map(v => repr(v, false)).join(', ') + ']';
  if (isMap(x)) return '{' + [...x].map(([k, v]) => `${repr(k, false)}: ${repr(v, false)}`).join(', ') + '}';
  if (x instanceof Set) return x.size ? '{' + [...x].map(v => repr(v, false)).join(', ') + '}' : 'set()';
  if (x instanceof Error) return x.message;
  if (typeof x === 'function') return `<function ${x.name || 'lambda'}>`;
  try { return JSON.stringify(x); } catch { return String(x); }
}

function fmtSpec(v, spec) {
  if (!spec) return repr(v);
  const m = /^(?:(.)?([<>^=]))?([+\- ])?(#)?(0)?(\d+)?([,_])?(?:\.(\d+))?([bcdeEfFgGnosxX%])?$/.exec(spec);
  if (!m) return repr(v);
  let [, fill, align, sign, , zero, width, group, prec, type] = m;
  let s;
  const n = Number(v);
  switch (type) {
    case 'f': case 'F': s = n.toFixed(prec !== undefined ? +prec : 6); break;
    case 'e': case 'E': s = n.toExponential(prec !== undefined ? +prec : 6); if (type === 'E') s = s.toUpperCase(); break;
    case '%': s = (n * 100).toFixed(prec !== undefined ? +prec : 6) + '%'; break;
    case 'd': case 'n': s = String(Math.trunc(n)); break;
    case 'x': s = Math.trunc(n).toString(16); break;
    case 'X': s = Math.trunc(n).toString(16).toUpperCase(); break;
    case 'b': s = Math.trunc(n).toString(2); break;
    case 'o': s = Math.trunc(n).toString(8); break;
    case 'g': case 'G': s = String(Number(n.toPrecision(prec ? +prec : 6))); break;
    case 's': s = repr(v); if (prec !== undefined) s = s.slice(0, +prec); break;
    default: s = prec !== undefined && typeof v === 'number' ? n.toFixed(+prec) : repr(v);
  }
  if (group && /^-?\d/.test(s)) { const [ip, fp] = s.split('.'); s = ip.replace(/\B(?=(\d{3})+(?!\d))/g, group) + (fp ? '.' + fp : ''); }
  if (sign === '+' && typeof v === 'number' && n >= 0) s = '+' + s;
  if (sign === ' ' && typeof v === 'number' && n >= 0) s = ' ' + s;
  const w = width ? +width : 0;
  if (s.length < w) {
    const f = zero && !align ? '0' : (fill || ' ');
    const a = align || (typeof v === 'number' ? '>' : '<');
    const pad = w - s.length;
    if (zero && !align) s = (s[0] === '-' || s[0] === '+' ? s[0] + f.repeat(pad) + s.slice(1) : f.repeat(pad) + s);
    else if (a === '<') s = s + f.repeat(pad);
    else if (a === '^') s = f.repeat(Math.floor(pad / 2)) + s + f.repeat(Math.ceil(pad / 2));
    else s = f.repeat(pad) + s;
  }
  return s;
}

function percentFormat(fmt, args) {
  const list = Array.isArray(args) ? args.slice() : [args];
  return fmt.replace(/%([-+ 0#]*)(\d+)?(?:\.(\d+))?([sdifrxXeEgG%])/g, (m, flags, width, prec, t) => {
    if (t === '%') return '%';
    const v = list.shift();
    let spec = '';
    if (flags.includes('-')) spec += '<'; else if (flags.includes('0')) spec += '0';
    if (width) spec += width;
    if (prec) spec += '.' + prec;
    spec += t === 'i' ? 'd' : t === 'r' ? 's' : t;
    return fmtSpec(t === 'r' ? repr(v, false) : v, spec.replace(/^0?<?/, (x) => x));
  });
}

export function createPyRuntime({ print, wait, nextTick, time, random }) {
  const py = {};
  py.kw = (o) => new KW(o);
  const splitKw = (args) => (args.length && args[args.length - 1] instanceof KW ? [args.slice(0, -1), args[args.length - 1].o] : [args, {}]);

  py.t = (x) => {
    if (x === null || x === undefined || x === false || x === 0 || x === '' || Number.isNaN(x)) return false;
    if (Array.isArray(x)) return x.length > 0;
    if (isMap(x) || x instanceof Set) return x.size > 0;
    return true;
  };
  py.add = (a, b) => {
    if (typeof a === 'number' && typeof b === 'number') return a + b;
    if (typeof a === 'string' && typeof b === 'string') return a + b;
    if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
    if (typeof a === 'boolean' || typeof b === 'boolean') return Number(a) + Number(b);
    throw pyErr('TypeError', `can not add ${typeName(a)} and ${typeName(b)} (tip: use str() to join text and numbers)`);
  };
  py.mul = (a, b) => {
    if (typeof a === 'string' && typeof b === 'number') return a.repeat(Math.max(0, b));
    if (typeof b === 'string' && typeof a === 'number') return b.repeat(Math.max(0, a));
    if (Array.isArray(a) && typeof b === 'number') { let r = []; for (let i = 0; i < b; i++) r = r.concat(a); return r; }
    if (Array.isArray(b) && typeof a === 'number') return py.mul(b, a);
    return a * b;
  };
  py.div = (a, b) => { if (b === 0) throw pyErr('ZeroDivisionError', 'division by zero'); return a / b; };
  py.fdiv = (a, b) => { if (b === 0) throw pyErr('ZeroDivisionError', 'division by zero'); return Math.floor(a / b); };
  py.mod = (a, b) => {
    if (typeof a === 'string') return percentFormat(a, b);
    if (b === 0) throw pyErr('ZeroDivisionError', 'modulo by zero');
    return ((a % b) + b) % b;
  };
  py.eq = (a, b) => {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => py.eq(x, b[i]));
    if (isMap(a) && isMap(b)) return a.size === b.size && [...a].every(([k, v]) => b.has(k) && py.eq(v, b.get(k)));
    if ((a === null || a === undefined) && (b === null || b === undefined)) return true;
    if (typeof a === 'boolean' || typeof b === 'boolean') return Number(a) === Number(b);
    return false;
  };
  py.has = (c, x) => {
    if (typeof c === 'string') return c.includes(x);
    if (Array.isArray(c)) return c.some(v => py.eq(v, x));
    if (isMap(c) || c instanceof Set) return c.has(x);
    if (c && typeof c === 'object') return x in c;
    throw pyErr('TypeError', `argument of type '${typeName(c)}' is not iterable`);
  };
  const idx = (len, i) => {
    if (typeof i !== 'number' || !Number.isInteger(i)) throw pyErr('TypeError', 'indices must be integers');
    const j = i < 0 ? len + i : i;
    if (j < 0 || j >= len) throw pyErr('IndexError', 'index out of range');
    return j;
  };
  py.gi = (o, i) => {
    if (Array.isArray(o) || typeof o === 'string') return o[idx(o.length, i)];
    if (isMap(o)) { if (!o.has(i)) throw pyErr('KeyError', repr(i, false)); return o.get(i); }
    if (o && typeof o === 'object') return o[i];
    throw pyErr('TypeError', `'${typeName(o)}' object is not subscriptable`);
  };
  py.si = (o, i, v) => {
    if (Array.isArray(o)) { o[idx(o.length, i)] = v; return v; }
    if (isMap(o)) { o.set(i, v); return v; }
    if (o && typeof o === 'object') { o[i] = v; return v; }
    throw pyErr('TypeError', `'${typeName(o)}' object does not support item assignment`);
  };
  py.del = (o, i) => { if (Array.isArray(o)) o.splice(idx(o.length, i), 1); else if (isMap(o)) o.delete(i); else if (o) delete o[i]; };
  py.sl = (o, lo, hi, step) => {
    const arr = typeof o === 'string' ? [...o] : o;
    const n = arr.length;
    step = step ?? 1;
    if (step === 0) throw pyErr('ValueError', 'slice step cannot be zero');
    const norm = (v, d) => v === null || v === undefined ? d : v < 0 ? Math.max(step < 0 ? -1 : 0, n + v) : Math.min(v, step < 0 ? n - 1 : n);
    const out = [];
    if (step > 0) { for (let i = norm(lo, 0); i < norm(hi, n); i += step) out.push(arr[i]); }
    else { for (let i = norm(lo, n - 1); i > norm(hi, -1); i += step) out.push(arr[i]); }
    return typeof o === 'string' ? out.join('') : out;
  };
  py.unpack = (v, n) => {
    const a = Array.from(py.iter(v));
    if (a.length !== n) throw pyErr('ValueError', `expected ${n} values to unpack, got ${a.length}`);
    return a;
  };
  py.iter = (x) => {
    if (Array.isArray(x) || typeof x === 'string') return x;
    if (isMap(x)) return [...x.keys()];
    if (x instanceof Set) return [...x];
    if (x && typeof x[Symbol.iterator] === 'function') return x;
    throw pyErr('TypeError', `'${typeName(x)}' object is not iterable`);
  };
  py.dict = (entries = []) => new Map(entries);
  py.key = (k) => k;
  py.fmt = (v, spec, conv) => fmtSpec(conv === 'r' ? repr(v, false) : v, spec);
  py.exc = (v) => (v instanceof Error ? v : pyErr('Exception', repr(v)));
  py.excValue = (e) => e;
  py.module = (n) => { throw pyErr('ModuleNotFoundError', `module '${n}' is not available here (math, time and random are)`); };
  py.call = (f, args, kw) => {
    const names = f.__p || [];
    const out = args.slice();
    for (const [k, v] of Object.entries(kw)) {
      const i = names.indexOf(k);
      if (i < 0) throw pyErr('TypeError', `unexpected keyword argument '${k}'`);
      out[i] = v;
    }
    return f(...out);
  };
  py.mcall = (o, name, args, kw) => py.call(o[name].bind(o), args, kw);

  // -------- methods --------
  const strMethods = {
    upper: s => s.toUpperCase(), lower: s => s.toLowerCase(),
    strip: (s, c) => c ? s.replace(new RegExp(`^[${esc(c)}]+|[${esc(c)}]+$`, 'g'), '') : s.trim(),
    lstrip: (s, c) => c ? s.replace(new RegExp(`^[${esc(c)}]+`), '') : s.trimStart(),
    rstrip: (s, c) => c ? s.replace(new RegExp(`[${esc(c)}]+$`), '') : s.trimEnd(),
    split: (s, sep, max = -1) => {
      let parts = sep === undefined || sep === null ? s.trim().split(/\s+/).filter(Boolean) : s.split(sep);
      if (max >= 0 && parts.length > max + 1) parts = [...parts.slice(0, max), parts.slice(max).join(sep ?? ' ')];
      return parts;
    },
    join: (s, it) => Array.from(py.iter(it)).map(x => { if (typeof x !== 'string') throw pyErr('TypeError', 'join() expects text items'); return x; }).join(s),
    replace: (s, a, b, n = -1) => { if (n < 0) return s.split(a).join(b); let r = s; for (let i = 0; i < n; i++) r = r.replace(a, b); return r; },
    startswith: (s, p) => s.startsWith(p), endswith: (s, p) => s.endsWith(p),
    find: (s, x) => s.indexOf(x),
    index: (s, x) => { const i = s.indexOf(x); if (i < 0) throw pyErr('ValueError', 'substring not found'); return i; },
    count: (s, x) => x === '' ? s.length + 1 : s.split(x).length - 1,
    format: (s, ...a) => { let k = -1; return s.replace(/\{(\w*)(?::([^}]*))?\}/g, (m, key, spec) => { if (key === '') k++; return fmtSpec(key === '' ? a[k] : a[+key], spec || ''); }); },
    isdigit: s => /^\d+$/.test(s), isalpha: s => /^[\p{L}]+$/u.test(s),
    title: s => s.replace(/\b\w/g, c => c.toUpperCase()), capitalize: s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(),
    zfill: (s, w) => s.padStart(w, '0')
  };
  const esc = (c) => c.replace(/[\]\\^-]/g, '\\$&');
  const listMethods = {
    append: (l, x) => { l.push(x); return null; },
    extend: (l, it) => { for (const x of py.iter(it)) l.push(x); return null; },
    insert: (l, i, x) => { l.splice(i < 0 ? Math.max(0, l.length + i) : i, 0, x); return null; },
    remove: (l, x) => { const i = l.findIndex(v => py.eq(v, x)); if (i < 0) throw pyErr('ValueError', 'list.remove(x): x not in list'); l.splice(i, 1); return null; },
    pop: (l, i) => { if (!l.length) throw pyErr('IndexError', 'pop from empty list'); return i === undefined ? l.pop() : l.splice(idx(l.length, i), 1)[0]; },
    index: (l, x) => { const i = l.findIndex(v => py.eq(v, x)); if (i < 0) throw pyErr('ValueError', 'value not in list'); return i; },
    count: (l, x) => l.filter(v => py.eq(v, x)).length,
    reverse: (l) => { l.reverse(); return null; },
    copy: (l) => l.slice(),
    clear: (l) => { l.length = 0; return null; }
  };
  const mapMethods = {
    keys: m => [...m.keys()], values: m => [...m.values()], items: m => [...m.entries()],
    get: (m, k, d = null) => (m.has(k) ? m.get(k) : d),
    update: (m, o) => { for (const [k, v] of (isMap(o) ? o : Object.entries(o))) m.set(k, v); return null; },
    pop: (m, k, d) => { if (m.has(k)) { const v = m.get(k); m.delete(k); return v; } if (d !== undefined) return d; throw pyErr('KeyError', repr(k, false)); },
    setdefault: (m, k, d = null) => { if (!m.has(k)) m.set(k, d); return m.get(k); },
    copy: m => new Map(m), clear: m => { m.clear(); return null; }
  };
  py.m = (o, name, args, kw = {}) => {
    if (typeof o === 'string' && strMethods[name]) return strMethods[name](o, ...args);
    if (Array.isArray(o)) {
      if (name === 'sort') return sortList(o, kw.key, kw.reverse).then(() => null);
      if (listMethods[name]) return listMethods[name](o, ...args);
    }
    if (isMap(o) && mapMethods[name]) return mapMethods[name](o, ...args);
    if (o instanceof Set) {
      if (name === 'add') { o.add(args[0]); return null; }
      if (name === 'remove' || name === 'discard') { o.delete(args[0]); return null; }
    }
    if (o && typeof o[name] === 'function') return o[name](...args);
    throw pyErr('AttributeError', `'${typeName(o)}' object has no attribute '${name}'`);
  };
  async function sortList(l, key, reverse) {
    const keys = key ? await Promise.all(l.map(x => key(x))) : l;
    const order = l.map((x, i) => i).sort((a, b) => {
      const ka = keys[a], kb = keys[b];
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    if (reverse) order.reverse();
    const copy = order.map(i => l[i]);
    l.length = 0; l.push(...copy);
    return l;
  }

  // -------- builtins --------
  py.print = (...args) => {
    const [a, kw] = splitKw(args);
    print(a.map(x => repr(x)).join(kw.sep ?? ' ') + (kw.end && kw.end !== '\n' ? kw.end : ''));
    return null;
  };
  py.len = (x) => {
    if (typeof x === 'string' || Array.isArray(x)) return x.length;
    if (isMap(x) || x instanceof Set) return x.size;
    throw pyErr('TypeError', `object of type '${typeName(x)}' has no len()`);
  };
  py.range = (a, b, s = 1) => {
    if (b === undefined) { b = a; a = 0; }
    if (s === 0) throw pyErr('ValueError', 'range() step must not be zero');
    const out = [];
    if (Math.abs((b - a) / s) > 5e6) throw pyErr('ValueError', 'range too large');
    if (s > 0) for (let i = a; i < b; i += s) out.push(i); else for (let i = a; i > b; i += s) out.push(i);
    return out;
  };
  py.int = (x = 0, base = 10) => {
    if (typeof x === 'string') { const n = parseInt(x.trim(), base); if (Number.isNaN(n)) throw pyErr('ValueError', `invalid literal for int(): '${x}'`); return n; }
    return Math.trunc(Number(x));
  };
  py.float = (x = 0) => { const n = Number(typeof x === 'string' ? x.trim() : x); if (Number.isNaN(n) && String(x).trim().toLowerCase() !== 'nan') throw pyErr('ValueError', `could not convert to float: '${x}'`); return n; };
  py.str = (x = '') => repr(x);
  py.bool = (x) => py.t(x);
  py.abs = Math.abs;
  const extremum = (cmp) => (...args) => {
    const [a, kw] = splitKw(args);
    const items = a.length === 1 ? Array.from(py.iter(a[0])) : a;
    if (!items.length) { if ('default' in kw) return kw.default; throw pyErr('ValueError', 'empty sequence'); }
    let best = items[0];
    for (const x of items) if (cmp(x, best)) best = x;
    return best;
  };
  py.min = extremum((a, b) => a < b);
  py.max = extremum((a, b) => a > b);
  py.sum = (it, start = 0) => Array.from(py.iter(it)).reduce((s, x) => py.add(s, x), start);
  py.round = (x, n) => {
    if (n === undefined || n === null) { const f = Math.floor(x), d = x - f; if (d === 0.5) return f % 2 === 0 ? f : f + 1; return Math.round(x); }
    const p = 10 ** n; return Math.round(x * p) / p;
  };
  py.sorted = async (...args) => { const [a, kw] = splitKw(args); return sortList(Array.from(py.iter(a[0])), kw.key, kw.reverse); };
  py.reversed = (x) => Array.from(py.iter(x)).reverse();
  py.list = (x = []) => Array.from(py.iter(x));
  py.tuple = py.list;
  py.set = (x = []) => new Set(py.iter(x));
  py.dict = (x) => (x === undefined ? new Map() : isMap(x) ? new Map(x) : Array.isArray(x) ? new Map(x) : new Map(Object.entries(x)));
  py.enumerate = (x, start = 0) => Array.from(py.iter(x)).map((v, i) => [i + start, v]);
  py.zip = (...its) => { const arrs = its.map(i => Array.from(py.iter(i))); const n = Math.min(...arrs.map(a => a.length)); return Array.from({ length: n }, (_, i) => arrs.map(a => a[i])); };
  py.map = async (f, ...its) => { const z = its.length === 1 ? Array.from(py.iter(its[0])).map(x => [x]) : py.zip(...its); const out = []; for (const args of z) out.push(await f(...args)); return out; };
  py.filter = async (f, it) => { const out = []; for (const x of py.iter(it)) if (f === null ? py.t(x) : py.t(await f(x))) out.push(x); return out; };
  py.any = (it) => Array.from(py.iter(it)).some(py.t);
  py.all = (it) => Array.from(py.iter(it)).every(py.t);
  py.chr = (n) => String.fromCharCode(n);
  py.ord = (s) => s.charCodeAt(0);
  py.input = () => { throw pyErr('RuntimeError', 'input() is not available in robots'); };
  py.type = (x) => typeName(x);
  py.isinstance = (x, t) => typeof t === 'function' ? typeName(x) === ({ [py.int]: 'int' }[t] || t.name) : false;
  py.divmod = (a, b) => [py.fdiv(a, b), py.mod(a, b)];
  py.pow = (a, b) => a ** b;
  for (const n of ['Exception', 'ValueError', 'TypeError', 'RuntimeError', 'KeyError', 'IndexError', 'ZeroDivisionError', 'StopIteration']) {
    py[n] = (msg = '') => pyErr(n, repr(msg));
  }

  const math = {
    pi: Math.PI, e: Math.E, tau: Math.PI * 2, inf: Infinity, nan: NaN,
    sqrt: (x) => { if (x < 0) throw pyErr('ValueError', 'math domain error'); return Math.sqrt(x); },
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
    degrees: (r) => r * 180 / Math.PI, radians: (d) => d * Math.PI / 180,
    floor: Math.floor, ceil: Math.ceil, trunc: Math.trunc, fabs: Math.abs, hypot: Math.hypot,
    log: (x, b) => (b ? Math.log(x) / Math.log(b) : Math.log(x)), log10: Math.log10, log2: Math.log2, exp: Math.exp,
    pow: Math.pow, isclose: (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b)),
    copysign: (a, b) => Math.sign(b) * Math.abs(a), fmod: (a, b) => a % b
  };
  // `time` is both the robot clock function and the Python module
  const timeMod = Object.assign(() => time(), { sleep: (s) => wait(s * 1000), time: () => time(), monotonic: () => time(), perf_counter: () => time() });
  const randomMod = {
    random: () => random(),
    randint: (a, b) => a + Math.floor(random() * (b - a + 1)),
    uniform: (a, b) => a + random() * (b - a),
    choice: (seq) => { const a = Array.from(py.iter(seq)); return a[Math.floor(random() * a.length)]; },
    shuffle: (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return null; },
    seed: () => null
  };
  void nextTick;
  return { py, math, time: timeMod, random: randomMod };
}
