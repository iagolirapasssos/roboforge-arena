// Documentation: languages, robot building guides, competitions and tournaments.
import { DOCS } from '../docs/content.js';
import { API } from '../runtime/api.js';
import { t, getLang } from '../i18n.js';
import { el, ic } from '../ui/dom.js';
import { renderMarkdown } from '../ui/markdown.js';

export class DocsView {
  constructor(root, app) { this.root = root; this.app = app; root.className = 'view docs'; }

  render(slug) {
    const lang = getLang() === 'pt' ? 'pt' : getLang() === 'es' ? 'es' : 'en';
    const pages = DOCS.map(p => ({ ...p, title: p.title[lang] || p.title.en, body: p.body[lang] || p.body.en }));
    const page = pages.find(p => p.slug === slug) || pages[0];
    const nav = el('nav', { class: 'docs-nav' }, ...groupBy(pages).map(([g, list]) => el('div', {},
      el('h4', {}, t('docs_' + g)),
      ...list.map(p => el('a', { href: '#/docs/' + p.slug, class: p === page ? 'on' : '' }, ic(p.icon), p.title)))));
    const article = el('article', { class: 'doc' });
    article.innerHTML = renderMarkdown(page.body.replace('{{API_TABLE}}', apiTable(lang)));
    const i = pages.indexOf(page);
    const pager = el('div', { class: 'pager' },
      i > 0 ? el('a', { class: 'btn', href: '#/docs/' + pages[i - 1].slug }, ic('arrow_back'), pages[i - 1].title) : el('span'),
      i < pages.length - 1 ? el('a', { class: 'btn primary', href: '#/docs/' + pages[i + 1].slug }, pages[i + 1].title, ic('arrow_forward')) : el('span'));
    this.root.replaceChildren(nav, el('div', { class: 'doc-wrap' }, article, pager));
    article.scrollIntoView?.({ block: 'start' });
    this.root.scrollTop = 0;
  }
}

function groupBy(pages) {
  const m = new Map();
  for (const p of pages) { if (!m.has(p.group)) m.set(p.group, []); m.get(p.group).push(p); }
  return [...m];
}

function apiTable(lang) {
  const head = lang === 'pt' ? '| Português | English | Español | O que faz |' : lang === 'es' ? '| Português | English | Español | Qué hace |' : '| Português | English | Español | What it does |';
  const rows = API.map(a => `| \`${a.pt}(${a.args.join(', ')})\` | \`${a.en}\` | \`${a.es}\` | ${a.doc[lang] || a.doc.en} |`);
  return [head, '|---|---|---|---|', ...rows].join('\n');
}
