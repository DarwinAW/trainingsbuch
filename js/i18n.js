import de from './lang/de.js';
import en from './lang/en.js';
const ALL = { de, en };
let cur = 'en';

export const lang = () => cur;
export const deviceLang = () => /^de\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || '') ? 'de' : 'en';
export const fmtNum = (n, d = 2) => n == null ? '' : n.toLocaleString(cur === 'de' ? 'de-AT' : 'en', { maximumFractionDigits: d, useGrouping: false });
export function setLang(l) { cur = ALL[l] ? l : 'en'; if (typeof document !== 'undefined') document.documentElement.lang = cur; }

export function t(key, ...args) {
  const v = ALL[cur][key];
  if (v === undefined) { console.error('Text fehlt: ' + key); return key; }
  return typeof v === 'function' ? v(...args) : v;
}
export function applyTexts(root) {
  root.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  root.querySelectorAll('[data-al]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.al)); });
}
const parts = s => [t('days')[new Date(s + 'T12:00:00').getDay()], +s.slice(8, 10), t('months')[+s.slice(5, 7) - 1], s.slice(0, 4)];
export const fmtDay = s => { const [w, d, m] = parts(s); return t('dateShort', w, d, m); };              // Di, 22. Dezember
export const fmtDate = s => { const [w, d, m, y] = parts(s); return t('dateFull', w, d, m, y); };        // Di, 22. Dezember 2026
export const fmtMonth = s => { const p = parts(s); return p[2] + ' ' + p[3]; };
export const fmtTiny = s => t('dateTiny', +s.slice(8, 10), +s.slice(5, 7));                              // 22.12.
