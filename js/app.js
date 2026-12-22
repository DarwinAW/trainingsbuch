import { $, esc, pad } from './util.js';
import { t, lang, setLang, deviceLang, applyTexts, fmtDay } from './i18n.js';
import * as store from './store.js';
import * as run from './run.js';
import { exercise, TEST_TEMPLATE } from './catalog.js';
import { say, hush, initUi, followKeyboard } from './ui.js';

const ui = { ready: false, loadErr: null, jsErr: null, update: null, install: null };

function render() {
  banners();
  $('#loading').hidden = ui.ready || !!ui.loadErr; $('#start').hidden = !ui.ready;
  $('#foot').textContent = `Trainingsbuch · ${t('version', self.APP_VERSION)}`;
  const list = store.data.sessions.filter(s => !s.deletedAt).sort((a, b) => a.start < b.start ? 1 : -1);
  $('#list').innerHTML = list.map(s => {
    const d = new Date(s.start), n = s.exercises.reduce((k, e) => k + e.sets.length, 0);
    return `<div class="sess"><b>${esc(fmtDay(s.date))}</b><span class="muted small">${esc(t('sessionLine', d.getHours() + ':' + pad(d.getMinutes()), s.durationMin, n))}</span><ul>${s.exercises.map(e => { const x = exercise(e.exerciseId); return `<li><span>${esc(x.name[lang()])}</span><span>${esc(e.sets.map(o => run.setText(x.type, o)).join(' · '))}</span></li>`; }).join('')}</ul></div>`;
  }).join('') || `<p class="muted">${esc(t('savedNone'))}</p>`;
}

/* ---------- Hinweise ---------- */
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function banners() {
  const b = (msg, act, label, err) => `<div class="banner${err ? ' err' : ''}"><span>${esc(msg)}</span>${act ? `<button type="button" class="btn" data-act="${act}">${esc(t(label))}</button>` : ''}</div>`;
  $('#banners').innerHTML =
    (ui.jsErr ? b(t('errUnexpected', ui.jsErr), 'reload', 'reload', true) : '') +
    (ui.loadErr ? b(t('errLoad', ui.loadErr), 'retry', 'retry', true) : '') +
    (ui.update ? b(t('updateText'), 'update', 'update') : '') +
    (standalone() ? '' : ui.install ? b(t('installText'), 'install', 'install') : isIos() ? b(t('installIos')) : '');
}
function showErr(e) {
  ui.jsErr = String((e && (e.message || e.name)) || e); banners();
  if (run.isOpen()) run.message(t('errUnexpected', ui.jsErr));
}
addEventListener('error', e => { if (e.message && /ResizeObserver/.test(e.message)) return; showErr(e.error || e.message); });
addEventListener('unhandledrejection', e => showErr(e.reason));

const ACTS = {
  start: () => { hush(); run.start(TEST_TEMPLATE, t('testTitle')); },
  retry: () => start(), reload: () => location.reload(),
  update: () => { asked = true; if (ui.update) ui.update.postMessage('update'); },
  install: async () => { const p = ui.install; if (!p) return; ui.install = null; p.prompt(); await p.userChoice; banners(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const f = ACTS[b.dataset.act]; if (f) f();
});

/* ---------- Start ---------- */
const fonts = Promise.race([
  Promise.all(['400 20px "Anton"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"', '400 16px "Figtree"', '600 16px "Figtree"', '700 16px "Figtree"'].map(f => document.fonts.load(f))).catch(() => {}),
  new Promise(r => setTimeout(r, 1500)),
]);
async function start() {
  ui.loadErr = null; banners();
  try { await store.load(); ui.ready = true; } catch (e) { if (!ui.ready) ui.loadErr = e.code || e.name; }
  render();
  // Auch wenn die Datenbank klemmt: ein laufendes Training kommt immer zurück.
  if (!run.isOpen()) { const d = await store.loadDraft(); if (d && !run.isOpen()) run.open(d); }
  await fonts;
  document.documentElement.dataset.ready = '1';
}
// App zweimal offen (Browser und Home-Bildschirm): beim Zurückkehren den neueren Stand übernehmen
let syncing = false;
async function sync() {
  if (syncing || !store.changedElsewhere()) return;
  syncing = true;
  try { run.close(); await start(); } finally { syncing = false; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
addEventListener('storage', e => { if (store.isDraftKey(e.key)) sync(); });

/* ---------- Offline und Updates ---------- */
let asked = false;
async function serviceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked && !run.isOpen()) location.reload(); });
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const offer = w => { if (w && navigator.serviceWorker.controller) { ui.update = w; banners(); } };
  offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.install = e; banners(); });
addEventListener('appinstalled', () => { ui.install = null; banners(); });

setLang(deviceLang()); applyTexts(document); initUi();
run.init({
  saved: () => { render(); scrollTo(0, 0); say(t('saved')); store.askPersist(); },
  discarded: undo => { render(); say(t('discarded'), { undo }); },
});
followKeyboard();
start();
serviceWorker().catch(() => { /* ohne Offline-Modus weiter */ });
