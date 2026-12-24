import { $, esc } from './util.js';
import { t, lang, setLang, deviceLang, applyTexts } from './i18n.js';
import * as store from './store.js';
import * as run from './run.js';
import * as home from './home.js';
import * as hist from './hist.js';
import * as more from './more.js';
import * as edit from './edit.js';
import * as timer from './timer.js';
import * as konto from './sync.js';
import { reminder } from './archive.js';
import { onChange, say, hush, initUi, followKeyboard, refreshPage, dialogAct, closeAll, errText } from './ui.js';

const ui = { tab: 'train', ready: false, loadErr: null, jsErr: null, update: null, install: null };
const VIEWS = { train: home, hist, more };

function render() {
  const first = ui.ready && home.isFirst(); if (first) ui.tab = 'train';
  for (const k in VIEWS) { $('#v-' + k).hidden = k !== ui.tab || !ui.ready; $(`#tabs [data-v="${k}"]`).setAttribute('aria-pressed', k === ui.tab); }
  $('#tabs').hidden = !ui.ready || first; $('#loading').hidden = ui.ready || !!ui.loadErr;
  banners();
  if (ui.ready) VIEWS[ui.tab].render();
  run.refresh(); refreshPage();
}

/* ---------- Hinweise ---------- */
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function banners() {
  const b = (msg, act, label, err) => `<div class="banner${err ? ' err' : ''}"><span>${esc(msg)}</span>${act ? `<button type="button" class="btn" data-act="${act}">${esc(t(label))}</button>` : ''}</div>`;
  const due = ui.ready && ui.tab === 'train' ? reminder() : '';
  $('#banners').innerHTML =
    (ui.jsErr ? b(t('errUnexpected', ui.jsErr), 'reload', 'reload', true) : '') +
    (ui.loadErr ? b(t('errLoad', ui.loadErr), 'retry', 'retry', true) : '') +
    (ui.update ? b(t('updateText'), 'update', 'update') : '') +
    (standalone() ? '' : ui.install ? b(t('installText'), 'install', 'install') : isIos() ? b(t('installIos')) : '') +
    (konto.state.status === 'login' ? b(t('syncLogin'), 'account', 'signIn', true) : konto.state.status === 'error' ? b(t('syncError', konto.state.code), 'syncnow', 'retry', true) : '') +
    (due ? b(due, 'backup', 'backupShort') : '');
}
function showErr(e) {
  ui.jsErr = String((e && (e.message || e.name)) || e); banners();
  if (run.isOpen()) run.message(t('errUnexpected', ui.jsErr)); else if (edit.formOpen()) say(t('errUnexpected', ui.jsErr), { err: true });
}
addEventListener('error', e => { if (e.message && /ResizeObserver/.test(e.message)) return; showErr(e.error || e.message); });
addEventListener('unhandledrejection', e => showErr(e.reason));

/* ---------- Tippen: ein Verteiler für alle Ansichten ---------- */
const ACTS = {
  ...home.acts, ...hist.acts, ...more.acts,
  tab: v => { if (ui.tab === v) { scrollTo(0, 0); return; } ui.tab = v; hist.reset(); render(); scrollTo(0, 0); },
  lang: async v => { setLang(v); applyTexts(document); render(); try { await store.setSettings({ language: v }); } catch (e) { say(errText(e), { err: true }); } },
  theme: async v => { self.THEME.set(v); render(); try { await store.setSettings({ theme: v }); } catch (e) { say(errText(e), { err: true }); } },
  account: () => more.acts.page('account'),
  retry: () => start(), reload: () => location.reload(),
  update: () => { asked = true; if (ui.update) ui.update.postMessage('update'); },
  install: async () => { const p = ui.install; if (!p) return; ui.install = null; p.prompt(); await p.userChoice; banners(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const f = (b.closest('#dialog') && dialogAct(b.dataset.act)) || ACTS[b.dataset.act]; if (f) f(b.dataset.v, b);
});
document.addEventListener('click', timer.unlockSound);

/* ---------- Start ---------- */
// Schriften vorab laden, damit nichts verrutscht
const fonts = Promise.race([
  Promise.all(['400 20px "Anton"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"', '400 16px "Figtree"', '600 16px "Figtree"', '700 16px "Figtree"'].map(f => document.fonts.load(f))).catch(() => {}),
  new Promise(r => setTimeout(r, 1500)),
]);
let linked = false;
async function start() {
  ui.loadErr = null; banners();
  try {
    await store.load(); ui.ready = true;
    if (store.data.settings.theme) self.THEME.set(store.data.settings.theme);
    const l = store.data.settings.language;
    if (l) { setLang(l); applyTexts(document); }
  } catch (e) { if (!ui.ready) ui.loadErr = e.code || e.name; }
  render();
  // Auch wenn die Datenbank klemmt: ein laufendes Training kommt immer zurück.
  if (!run.isOpen()) { const d = await store.loadDraft('training', x => !x.id || store.data.sessions.some(s => s.id === x.id)); if (d && !run.isOpen()) run.open(d); }
  if (!run.isOpen() && ui.ready && !edit.formOpen()) { const f = await store.loadDraft('form', x => !x.rec || edit.formDone(x)); if (f && !run.isOpen()) edit.openForm(f); }
  if (ui.ready && !linked) { linked = true; konto.start({ status: () => { banners(); more.syncStatus(); }, data: () => render() }); }
  await fonts;
  document.documentElement.dataset.ready = '1';
}
// App zweimal offen (Browser und Home-Bildschirm): beim Zurückkehren den neueren Stand übernehmen
let syncing = false;
async function sync() {
  const tr = store.trainingChanged(); if (syncing || !ui.ready || !tr && !store.dataChanged()) return;
  syncing = true;
  try { if (tr) { edit.dropForm(); closeAll(); run.close(); } await start(); } finally { syncing = false; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sync(); if (ui.ready && !run.isOpen() && !edit.formOpen()) render(); } });
addEventListener('storage', e => { if (store.isOwnKey(e.key)) sync(); });

/* ---------- Offline und Updates ---------- */
let asked = false;
async function serviceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked && !run.isOpen() && !edit.formOpen()) location.reload(); });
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

setLang(deviceLang()); applyTexts(document); initUi(); onChange(render);
run.init({
  saved: () => { home.reset(); render(); scrollTo(0, 0); say(t('saved')); store.persistState(true); },
  discarded: undo => { render(); say(t('discarded'), { undo }); },
  exercise: hist.exercisePage,
});
more.init({ restored: () => { home.reset(); hist.reset(); } });
followKeyboard();
start().then(() => store.dropTest());
serviceWorker().catch(() => { /* ohne Offline-Modus weiter */ });
