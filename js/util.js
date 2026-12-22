export const $ = s => document.querySelector(s);
export const pad = n => String(n).padStart(2, '0');

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// Vergleichsform: ohne Akzente, Großschreibung und Satzzeichen
export function norm(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
export const clean = s => String(s || '').trim().replace(/\s+/g, ' ');
export const clone = o => structuredClone(o);
export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

/* ---------- Tage und Wochen ---------- */
export const isoDay = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => isoDay(new Date());
export const day = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const weekStart = d => addDays(d, -((d.getDay() + 6) % 7));
export function isoWeek(d) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  x.setUTCDate(x.getUTCDate() + 4 - (x.getUTCDay() || 7));
  return Math.ceil(((x - Date.UTC(x.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
export function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && +s.slice(0, 4) >= 1950 && isoDay(day(s)) === s; }

// 75 → „1:15“, ab einer Stunde „1:02:05“
export function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60;
  return (h ? h + ':' + pad(m) : m) + ':' + pad(sec % 60);
}
// Eingabe lesen: Zahl, null für leer, undefined für ungültig. Komma und Punkt gelten beide.
export function parseNum(raw, decimals) {
  raw = String(raw).trim().replace(',', '.');
  if (raw === '') return null;
  return (decimals ? /^\d{1,3}(\.\d{0,2})?$/ : /^\d{1,3}$/).test(raw) ? +raw : undefined;
}
// Nur ändern, was sich wirklich geändert hat: So wird nie ein Knopf unter dem Finger ausgetauscht.
export function text(el, s) { if (el.textContent !== s) el.textContent = s; }
export function html(el, s) { if (el._html !== s) { el._html = s; el.innerHTML = s; return true; } return false; }
