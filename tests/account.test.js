// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { codeMailLink, codeCard, openSignIn } from '../src/views/account.velo';
import { setLang } from '../src/i18n.velo';

describe('keeping a copy of the code', () => {
  it('writes the name and code in an e-mail with no recipient', () => {
    setLang('pt');
    const u = new URL(codeMailLink('Ana & Zé?', 'ABCD-EFGH-JKMN-PQRS', 'http://localhost/'));
    expect(u.protocol).toBe('mailto:');
    expect(u.pathname).toBe('');
    const body = u.searchParams.get('body');
    expect(body).toContain('Ana & Zé?');
    expect(body).toContain('ABCD-EFGH-JKMN-PQRS');
    expect(body).toContain('https://iagolirapasssos.github.io/roboforge-arena/');
    expect(u.searchParams.get('subject')).toBe('Meu código do RoboForge Arena');
  });
  it('shows the browser button only where the browser can save', () => {
    expect(codeCard('Ana', 'X', null).textContent).not.toContain('Salvar no navegador');
    window.PasswordCredential = class { constructor(o) { Object.assign(this, o); } };
    const saved = [];
    Object.defineProperty(navigator, 'credentials', { value: { store: async (c) => saved.push(c) }, configurable: true });
    const card = codeCard('Ana', 'X-1', null);
    [...card.querySelectorAll('button')].find(b => b.textContent.includes('Salvar no navegador')).click();
    expect(saved[0]).toMatchObject({ id: 'Ana', password: 'X-1' });
    delete window.PasswordCredential;
  });
  it('hides the typed code until the person asks to see it', () => {
    openSignIn({}, 'signin');
    const code = document.querySelector('input[autocomplete=current-password]');
    expect(code.type).toBe('password');
    code.closest('.code-row').querySelector('button').click();
    expect(code.type).toBe('text');
    expect(document.querySelector('.lost-code').textContent).toContain('Perdi meu código');
  });
});
