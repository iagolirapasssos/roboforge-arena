// Turns a program in any supported language into runnable async JavaScript.
import { asyncify, CodeError } from '../lang/asyncify.js';
import { pythonToJs } from '../lang/python.js';
import { portugolToJs } from '../lang/portugol.js';

export const LANGS = ['blocks', 'javascript', 'python', 'portugol'];

export function compile(lang, source) {
  const src = String(source ?? '');
  try {
    if (lang === 'python') return { js: asyncify(pythonToJs(src), { lines: false }) };
    if (lang === 'portugol') return { js: asyncify(portugolToJs(src), { lines: true }) };
    // javascript and blocks (Blockly generates JavaScript)
    return { js: asyncify('{' + src + '\n}', { lines: true }) };
  } catch (e) {
    if (e instanceof CodeError) return { error: { message: e.message, line: e.line } };
    return { error: { message: String(e.message || e), line: null } };
  }
}
