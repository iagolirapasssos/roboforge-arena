// Tiny DOM helpers (no framework).
import { t } from '../i18n.js';

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'string') e.style.cssText = v;
    else if (k === 'hidden') e.hidden = !!v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false || c === '') continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

// Google Material Symbols icon
export function ic(name, cls = '') {
  return el('span', { class: 'ms ' + cls, 'aria-hidden': 'true' }, name);
}

let toastBox;
export function toast(msg, kind = 'info', ms = 3200, action = null) {
  if (!toastBox) { toastBox = el('div', { class: 'toasts' }); document.body.append(toastBox); }
  const icon = kind === 'error' ? 'error' : kind === 'ok' ? 'check_circle' : 'info';
  const n = el('div', { class: 'toast ' + kind }, ic(icon), el('span', {}, msg));
  const drop = () => { n.classList.add('out'); setTimeout(() => n.remove(), 300); };
  if (action) n.append(el('button', { class: 'btn small primary', onclick: () => { drop(); action.run(); } }, action.icon ? ic(action.icon) : '', action.label),
    el('button', { class: 'icon-btn', title: t('close'), onclick: drop }, ic('close')));
  toastBox.append(n);
  if (ms > 0) setTimeout(drop, ms);
}

export function modal(title, body, buttons = []) {
  return new Promise((resolve) => {
    const close = (v) => { back.remove(); resolve(v); };
    const box = el('div', { class: 'modal', role: 'dialog' },
      el('header', {}, el('h3', {}, title), el('button', { class: 'icon-btn', title: t('close'), onclick: () => close(null) }, ic('close'))),
      el('div', { class: 'modal-body' }, body),
      el('footer', {}, ...buttons.map(b => el('button', { class: 'btn ' + (b.cls || ''), onclick: () => close(typeof b.value === 'function' ? b.value() : b.value) }, b.icon ? ic(b.icon) : '', b.label))));
    const back = el('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(null); } }, box);
    document.body.append(back);
    box.querySelector('input,select,textarea,button.primary')?.focus();
  });
}

export function confirmDialog(text, okLabel) {
  return modal(t('confirm'), el('p', {}, text), [
    { label: t('cancel'), value: false },
    { label: okLabel || t('ok'), value: true, cls: 'primary' }
  ]);
}

export function pick(title, label, value = '') {
  const i = el('input', { class: 'input', value });
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.closest('.modal').querySelector('button.primary').click(); } });
  return modal(title, el('label', { class: 'field' }, el('span', {}, label), i), [
    { label: t('cancel'), value: null },
    { label: t('ok'), value: () => i.value.trim() || null, cls: 'primary' }
  ]);
}

export function downloadJson(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function readFileText(accept) {
  return new Promise((resolve) => {
    const i = el('input', { type: 'file', accept, onchange: async () => resolve(i.files[0] ? await i.files[0].text() : null) });
    i.click();
  });
}
