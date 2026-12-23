// Turns student code (or code produced by our Python and Portugol translators) into
// cooperative async JavaScript: every call is awaited, every loop yields to the
// simulator now and then, and each statement records its line for error messages
// and live highlighting.
import { parse } from 'acorn';
import { generate } from 'astring';

export class CodeError extends Error {
  constructor(message, line = null, col = null) {
    super(message);
    this.name = 'CodeError';
    this.line = line;
    this.col = col;
  }
}

// Calls that never need an await (pure helpers or runtime hooks).
const SYNC_OBJECTS = new Set(['Math', 'JSON', 'console', 'Number', 'String', 'Object', 'Array', 'Date', 'Symbol']);
const SYNC_FUNCS = new Set(['parseInt', 'parseFloat', 'isNaN', 'isFinite', 'Number', 'String', 'Boolean', '__ln', '__B', '__y']);

const LOOPS = new Set(['WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement']);
const FUNCS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

function rtCall(name, args) {
  return { type: 'CallExpression', callee: { type: 'Identifier', name }, arguments: args, optional: false, _rt: true };
}
function stmt(expr) { return { type: 'ExpressionStatement', expression: expr }; }
const lit = (v) => ({ type: 'Literal', value: v, raw: JSON.stringify(v) });

function isSyncCall(node) {
  const c = node.callee;
  if (node._rt) return true;
  if (c.type === 'Identifier') return SYNC_FUNCS.has(c.name);
  if (c.type === 'MemberExpression' && c.object.type === 'Identifier') return SYNC_OBJECTS.has(c.object.name);
  return false;
}

export function asyncify(source, { lines = true, lineOffset = 0 } = {}) {
  let ast;
  try {
    ast = parse(source, {
      ecmaVersion: 'latest', sourceType: 'script', locations: true,
      allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true
    });
  } catch (e) {
    throw new CodeError(String(e.message).replace(/\s*\(\d+:\d+\)\s*$/, ''), e.loc ? e.loc.line + lineOffset : null, e.loc?.column);
  }

  function visit(node, parent, ctx) {
    if (!node || typeof node.type !== 'string') return node;
    let inner = ctx;
    if (FUNCS.has(node.type)) {
      const isCallback = parent && (parent.type === 'CallExpression' || parent.type === 'NewExpression') && parent.arguments.includes(node);
      const isSpecialMethod = parent && (parent.type === 'MethodDefinition' || parent.type === 'Property') && (parent.kind === 'constructor' || parent.kind === 'get' || parent.kind === 'set');
      if (!isCallback && !isSpecialMethod && !node.generator) node.async = true;
      inner = { async: !!node.async };
      if (node.type === 'ArrowFunctionExpression' && node.expression) {
        node.body = visit(node.body, node, inner);
        return node;
      }
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue;
      const v = node[key];
      if (Array.isArray(v)) {
        for (let i = 0; i < v.length; i++) if (v[i] && typeof v[i].type === 'string') v[i] = visit(v[i], node, inner);
      } else if (v && typeof v.type === 'string') {
        node[key] = visit(v, node, inner);
      }
    }
    if (LOOPS.has(node.type) && inner.async) {
      if (node.body.type !== 'BlockStatement') node.body = { type: 'BlockStatement', body: [node.body] };
      node.body.body.unshift(stmt({ type: 'AwaitExpression', argument: rtCall('__y', []) }));
    }
    if (lines && (node.type === 'Program' || node.type === 'BlockStatement' || node.type === 'SwitchCase')) {
      const key = node.type === 'SwitchCase' ? 'consequent' : 'body';
      const out = [];
      for (const s of node[key]) {
        if (s.loc && s.type !== 'FunctionDeclaration' && !(s.type === 'ExpressionStatement' && s.expression._rt)) {
          out.push(stmt(rtCall('__ln', [lit(s.loc.start.line + lineOffset)])));
        }
        out.push(s);
      }
      node[key] = out;
    }
    if (node.type === 'CallExpression' && ctx.async && !isSyncCall(node) && !(parent && parent.type === 'AwaitExpression')) {
      return { type: 'AwaitExpression', argument: node };
    }
    return node;
  }

  visit(ast, null, { async: true });
  return generate(ast);
}

const AsyncFunction = (async () => {}).constructor;

// Builds a runnable async function. `names` become local variables for the program.
export function compileProgram(js, names) {
  try {
    return new AsyncFunction(...names, js);
  } catch (e) {
    throw new CodeError(e.message);
  }
}
