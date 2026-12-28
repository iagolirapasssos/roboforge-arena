import { describe, it, expect } from 'vitest';
const mem = {};
globalThis.localStorage = globalThis.localStorage || { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const { createProject } = await import('../src/project.velo');

describe('builder history', () => {
  it('undoes and redoes part changes', async () => {
    const p = createProject('Test', 'line');
    p.undo.clear();
    const before = p.design.parts.length;
    const first = p.design.parts[0];
    p.setPart({ ...first, id: 'extra', pos: [0, 0.1, 0] });
    expect(p.design.parts.length).toBe(before + 1);
    await new Promise(r => setTimeout(r, 450));
    p.setPart({ ...p.getPart(first.id), color: '#ff0000' });
    p.undo.undo();
    expect(p.getPart(first.id).color).not.toBe('#ff0000');
    p.undo.undo();
    expect(p.design.parts.length).toBe(before);
    p.undo.redo();
    expect(p.design.parts.length).toBe(before + 1);
  });
});
