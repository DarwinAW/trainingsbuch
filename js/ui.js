import { $ } from './util.js';
import { t } from './i18n.js';

/* ---------- Ebenen: nur die oberste ist bedienbar ---------- */
const LAYERS = ['home', 'run', 'dialog'];
export function show(id, on) {
  if (!on && document.activeElement) document.activeElement.blur();
  $('#' + id).hidden = !on;
  const open = LAYERS.filter(x => !$('#' + x).hidden), top = open[open.length - 1];
  for (const x of LAYERS) $('#' + x).inert = x !== top;
  document.body.classList.toggle('locked', top !== 'home');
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

/* ---------- Vollbild-Frage mit Zurück und einer Hauptaktion ---------- */
let D = null;
export function dialog(o) {
  D = o;
  $('#dBack').textContent = o.back; $('#dMain').textContent = o.main || ''; $('#dMain').hidden = !o.main; $('#dMain').disabled = false;
  $('#dHead').textContent = o.title; $('#dBody').innerHTML = o.html; dialogMsg('');
  show('dialog', true);
}
export function dialogMsg(s) { $('#dMsg').textContent = s || ''; $('#dMsg').hidden = !s; }
export function closeDialog() { if (!D) return; D = null; show('dialog', false); }
export function initUi() {
  $('#toastBtn').addEventListener('click', () => { const f = undoFn; hush(); if (f) f(); });
  $('#dBack').addEventListener('click', closeDialog);
  $('#dMain').addEventListener('click', async () => {
    if (!D || !D.go) return;
    const b = $('#dMain'); b.disabled = true;
    try { await D.go(); } finally { b.disabled = false; }
  });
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
