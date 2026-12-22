export const $ = s => document.querySelector(s);
export const pad = n => String(n).padStart(2, '0');

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}
// 75 → „1:15“, ab einer Stunde „1:02:05“
export function clock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60;
  return (h ? h + ':' + pad(m) : m) + ':' + pad(sec % 60);
}
// Nur ändern, was sich wirklich geändert hat: So wird nie ein Knopf unter dem Finger ausgetauscht.
export function text(el, s) { if (el.textContent !== s) el.textContent = s; }
export function html(el, s) { if (el._html !== s) { el._html = s; el.innerHTML = s; return true; } return false; }
