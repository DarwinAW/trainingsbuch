import de from './lang/de.js';
import en from './lang/en.js';
const ALL = { de, en };
let cur = 'en';

export const lang = () => cur;
export const deviceLang = () => /^de\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || '') ? 'de' : 'en';
export const fmtNum = n => n == null ? '' : n.toLocaleString(cur === 'de' ? 'de-AT' : 'en', { maximumFractionDigits: 2, useGrouping: false });
export function setLang(l) { cur = ALL[l] ? l : 'en'; document.documentElement.lang = cur; }

export function t(key, ...args) {
  const v = ALL[cur][key];
  if (v === undefined) { console.error('Text fehlt: ' + key); return key; }
  return typeof v === 'function' ? v(...args) : v;
}
export function applyTexts(root) {
  root.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  root.querySelectorAll('[data-al]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.al)); });
}
export const fmtDay = date => t('dateShort', t('days')[new Date(date + 'T12:00:00').getDay()], +date.slice(8, 10), t('months')[+date.slice(5, 7) - 1]);
