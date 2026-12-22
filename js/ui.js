import { $, esc } from './util.js';
import { t } from './i18n.js';

/* ---------- Darstellung ---------- */
// Maße über data-css setzen, weil die Sicherheitsregeln der Seite style-Attribute sperren
export function paint(el, s) {
  el.innerHTML = s;
  el.querySelectorAll('[data-css]').forEach(x => { x.style.cssText = x.dataset.css; });
}
export const btn = (label, act, v = '', cls = 'block') => `<button type="button" class="btn ${cls}" data-act="${act}" data-v="${esc(v)}">${esc(label)}</button>`;
export const options = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`).join('');
export const seg = (act, list, sel) => `<div class="seg">${list.map(([v, l]) => `<button type="button" aria-pressed="${v === sel}" data-act="${act}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
export const pills = (act, list, on) => `<div class="pills">${list.map(([v, l]) => `<button type="button" class="pill" aria-pressed="${on(v)}" data-act="${act}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
export const toggle = (act, label, on, small) => `<button type="button" class="switch" role="switch" aria-checked="${on}" data-act="${act}"><span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</span><i aria-hidden="true"></i></button>`;
export const row = (act, v, name, small, o = {}) => `<button type="button" class="vrow" data-act="${act}" data-v="${esc(v)}"${o.off ? ' disabled' : ''}>${o.pre || ''}<span>${esc(name)}${small ? `<small>${esc(small)}</small>` : ''}</span>${o.end || '<b aria-hidden="true">›</b>'}</button>`;
export const field = (label, id, value, attrs = '') => `<label class="lab" for="${id}">${esc(label)}</label><input class="txt" id="${id}" value="${esc(value == null ? '' : value)}" autocomplete="off" ${attrs}>`;

/* ---------- Ebenen: nur die oberste ist bedienbar ---------- */
const LAYERS = ['home', 'run', 'dialog'];
export function show(id, on) {
  if (!on && document.activeElement) document.activeElement.blur();
  $('#' + id).hidden = !on;
  const open = LAYERS.filter(x => !$('#' + x).hidden), top = open[open.length - 1];
  for (const x of LAYERS) $('#' + x).inert = x !== top;
  document.body.classList.toggle('locked', top !== 'home');
  document.body.classList.toggle('training', !$('#run').hidden);
}

/* ---------- Meldung unten ---------- */
let timer = 0, undoFn = null;
export function say(msg, { undo, err } = {}) {
  clearTimeout(timer); undoFn = undo || null;
  $('#toastMsg').textContent = msg; $('#toastBtn').hidden = !undo;
  $('#toast').classList.toggle('err', !!err); $('#toast').hidden = false;
  timer = setTimeout(hush, err ? 9000 : undo ? 7000 : 3000);
}
export function hush() { clearTimeout(timer); $('#toast').hidden = true; undoFn = null; }
export const errText = e => e.code === 'QuotaExceededError' ? t('errFull') : t('errSave', e.code || e.name);

let refresh = () => {};
export const onChange = fn => { refresh = fn; };
export const changed = () => refresh();
// Änderung ausführen, erst danach „erledigt“ melden, mit Rückgängig
export async function act(fn, done) {
  try { const undo = await fn(); changed(); offerUndo(done, undo); return true; }
  catch (e) { if (D) dialogMsg(errText(e)); else say(errText(e), { err: true }); return false; }
}
export function offerUndo(msg, undo) {
  say(msg, { undo: async () => { try { await undo(); changed(); say(t('undone')); } catch (e) { say(errText(e), { err: true }); } } });
}

/* ---------- Vollbild-Seiten mit Zurück und höchstens einer Hauptaktion ---------- */
// html ist immer eine Funktion: „Zurück“ führt zur vorigen Seite und zeichnet sie mit dem aktuellen Stand neu.
let D = null, trail = [];
function draw() {
  const o = D;
  $('#dBack').textContent = o.back || t('back'); $('#dMain').textContent = o.main || ''; $('#dMain').hidden = !o.main; $('#dMain').disabled = false;
  $('#dHead').textContent = typeof o.title === 'function' ? o.title() : o.title; paint($('#dBody'), o.html()); dialogMsg('');
  $('#dScroll').scrollTop = o.top || 0;
  if (o.ready) o.ready();
}
const keep = () => { D.top = $('#dScroll').scrollTop; };
export function dialog(o) {
  if (D) { keep(); trail.push(D); }
  D = o; const fresh = $('#dialog').hidden; hush(); draw(); if (fresh) show('dialog', true);
}
export const inDialog = () => !!D;
export const dialogAct = name => D && D.acts && D.acts[name];       // Knöpfe, die nur auf der offenen Seite gelten
export function dialogMsg(s) { $('#dMsg').textContent = s || ''; $('#dMsg').hidden = !s; }
export function redraw() { if (D) { keep(); draw(); } }
// Nach Änderungen an den Daten die offene Seite neu zeichnen, Eingabeblätter (form) nicht
export function refreshPage() { if (D && !D.form) redraw(); }
export function closeDialog() {
  if (!D) return;
  const o = D; D = trail.pop() || null;
  if (document.activeElement) document.activeElement.blur();
  if (D) draw(); else { show('dialog', false); $('#dBody').innerHTML = ''; }
  if (o.closed) o.closed();
}
export function closeAll() { if (!D) return; D = null; trail = []; show('dialog', false); $('#dBody').innerHTML = ''; }
export function initUi() {
  $('#toastBtn').addEventListener('click', () => { const f = undoFn; hush(); if (f) f(); });
  $('#dBack').addEventListener('click', closeDialog);
  $('#dMain').addEventListener('click', async () => {
    if (!D || !D.go) return;
    const b = $('#dMain'); b.disabled = true;
    try { await D.go(); } finally { b.disabled = false; }
  });
  $('#dBody').addEventListener('input', e => { if (D && D.input) { dialogMsg(''); D.input(e.target); } });
  $('#dBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
}

/* ---------- Teilen: Teilen-Menü, sonst Herunterladen ---------- */
// Ergebnis: 'shared' | 'saved' | 'cancelled'
export async function shareFile(blob, name, title) {
  const file = new File([blob], name, { type: blob.type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return 'shared'; }
  } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'saved';
}

// iPhone: Ebenen auf den sichtbaren Bereich über der Tastatur begrenzen (Android macht das selbst)
export function followKeyboard() {
  const v = window.visualViewport; if (!v) return;
  const fit = () => {
    if (v.scale > 1.01) return;
    const s = document.documentElement.style, covered = innerHeight - v.height > 1 || v.offsetTop > 1;
    if (covered) { s.setProperty('--vh', v.height + 'px'); s.setProperty('--vt', v.offsetTop + 'px'); }
    else { s.removeProperty('--vh'); s.removeProperty('--vt'); }
  };
  v.addEventListener('resize', fit); v.addEventListener('scroll', fit);
}
