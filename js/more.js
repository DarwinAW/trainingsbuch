// Mehr: Sprache, Farben, Sicherung, Text-Export, Einstellungen, Version.
import { $, esc, parseNum, today } from './util.js';
import { t, lang, fmtNum, fmtDate } from './i18n.js';
import * as store from './store.js';
import * as M from './model.js';
import * as backup from './archive.js';
import * as timer from './timer.js';
import * as sync from './sync.js';
import { paint, seg, btn, row, field, toggle, dialog, dialogMsg, closeAll, refreshPage, changed, offerUndo, say, errText } from './ui.js';

const D = store.data;
let persist = null;
store.persistState(false).then(p => { persist = p; });
const goal = () => D.settings.weeklyGoal || 3, rest = () => D.settings.restSec || 90, sound = () => D.settings.sound !== false;

export function render() {
  const p = (k, name, small, pre) => row('page', k, name, small, { pre });
  paint($('#v-more'), `<div class="langrow"><span>${esc(t('language'))}</span>${seg('lang', [['de', 'Deutsch'], ['en', 'English']], lang())}</div>
    <div class="menu">${p('account', t('account'), syncText())}${p('colors', t('colors'), t('themes')[self.THEME.get()], '<i class="swatch" aria-hidden="true"></i>')}${p('backup', t('backup'), backup.lastText())}${p('export', t('textExport'), t('exportHint'))}${p('settings', t('settings'), t('settingsHint', goal(), rest()))}</div>
    <p class="muted small foot">Trainingsbuch · ${esc(t('version', self.APP_VERSION))}</p>`);
}
const PAGES = {
  account: () => ({ title: () => t('account'), get form() { return !D.settings.sync; }, acts: { login, forgot }, input: () => {},
    html: () => D.settings.sync ? `<p>${esc(t('signedInAs'))} <b>${esc(D.settings.sync.email)}</b></p><p class="syncstate">${esc(syncText())}</p>${btn(t('syncNow'), 'syncnow', '', 'primary block')}${btn(t('signOut'), 'logout')}<p class="muted small">${esc(t('syncHint'))}</p>`
      : `<p>${esc(t('accountText'))}</p>${field(t('email'), 'acMail', '', 'type="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false"').replace('autocomplete="off"', 'autocomplete="username"')}${field(t('password'), 'acPass', '', 'type="password"').replace('autocomplete="off"', 'autocomplete="current-password"')}${btn(t('signIn'), 'login', '', 'primary block')}${btn(t('forgot'), 'forgot')}<p class="muted small">${esc(t('accountHint'))}</p>` }),
  colors: () => ({ title: () => t('colors'), html: () => `<div class="themes">${self.THEME.LIST.map(id => `<button type="button" class="theme" data-theme="${id}" data-act="theme" data-v="${id}" aria-pressed="${self.THEME.get() === id}"><i aria-hidden="true"></i><span>${esc(t('themes')[id])}</span><b aria-hidden="true"></b></button>`).join('')}</div>` }),
  backup: () => ({ title: () => t('backup'), html: () => `<p>${esc(backup.lastText())}</p>${btn(t('backupNow'), 'backup', '', 'primary block')}${btn(t('restore'), 'restore')}<p class="muted small">${esc(t(D.settings.sync ? 'backupHintSync' : 'backupHint'))}</p><p class="muted small">${esc(t(persist === true ? 'persistYes' : persist === false ? 'persistNo' : 'persistUnknown'))}</p>` }),
  export: () => ({ title: () => t('textExport'), html: () => `<textarea class="txt area" id="exText" readonly aria-label="${esc(t('textExport'))}">${esc(M.exportText(D))}</textarea>${btn(t('copy'), 'copy', '', 'primary block')}` }),
  settings: () => {
    const save = async o => { try { await store.setSettings(o); changed(); } catch (e) { dialogMsg(errText(e)); } };
    return { title: () => t('settings'), form: true,
      html: () => field(t('weeklyGoal'), 'oGoal', goal(), 'inputmode="numeric" maxlength="2"') + field(`${t('restDefault')} (${t('sec')})`, 'oRest', rest(), 'inputmode="numeric" maxlength="3"') + `<p class="muted small">${esc(t('restDefaultHint'))}</p>${toggle('sound', t('sound'), sound())}<p class="muted small">${esc(t('soundHint'))}</p><p class="muted small">${esc(t('timerNote'))}</p>`,
      input: el => { const v = parseNum(el.value), ok = el.id === 'oGoal' ? v >= 1 && v <= 14 : v >= 10; ok ? el.removeAttribute('aria-invalid') : el.setAttribute('aria-invalid', 'true'); if (ok) save(el.id === 'oGoal' ? { weeklyGoal: v } : { restSec: v }); },
      acts: { sound: async (v, b) => { const on = !sound(); await save({ sound: on }); b.setAttribute('aria-checked', sound()); if (on) timer.ring(); } } };
  },
};

/* ---------- Konto ---------- */
export function syncText() {
  const s = sync.state, l = D.settings.lastSync, d = l && new Date(l), p = n => String(n).padStart(2, '0');
  if (!D.settings.sync) return t('syncOff');
  if (s.status === 'busy') return t('syncBusy');
  if (s.status === 'login') return t('syncLogin');
  if (s.status === 'error') return t('syncError', s.code);
  if (s.status === 'offline') return t('syncOffline');
  return d ? t('syncLast', `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` === today() ? t('today') : fmtDate(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`), `${p(d.getHours())}:${p(d.getMinutes())}`) : t('syncBusy');
}
// Nur den Text ändern, damit offene Felder und Knöpfe bleiben
export function syncStatus() {
  const a = $('#v-more [data-act="page"][data-v="account"] small'), b = $('#dBody .syncstate');
  for (const x of [a, b]) if (x) x.textContent = syncText();
}
const LOGIN_ERR = { offline: 'errOffline', INVALID_LOGIN_CREDENTIALS: 'errLogin', INVALID_PASSWORD: 'errLogin', EMAIL_NOT_FOUND: 'errLogin', INVALID_EMAIL: 'errEmail', MISSING_EMAIL: 'errEmail', MISSING_PASSWORD: 'errLogin', USER_DISABLED: 'errDisabled', TOO_MANY_ATTEMPTS_TRY_LATER: 'errTooMany' };
const loginErr = e => LOGIN_ERR[e.code] ? t(LOGIN_ERR[e.code]) : t('syncError', e.code || e.name);
async function login(v, b) {
  const email = $('#acMail').value.trim(), pass = $('#acPass').value;
  if (!email || !pass) return dialogMsg(t('errBothFields'));
  dialogMsg(''); b.disabled = true; b.textContent = t('syncBusy');
  try {
    const s = await sync.signIn(email, pass), mine = M.live(D).length;
    const go = async () => { await s.finish(); persist = await store.persistState(true); closeAll(); hooks.restored(); changed(); if (sync.state.status === 'ok') say(t('signedIn')); };
    if (!mine) return await go();
    const li = (k, n) => `<li><span>${esc(k)}</span><b>${esc(fmtNum(n))}</b></li>`;
    dialog({ title: t('joinTitle'), form: true, back: t('cancel'), main: t('joinDo'), html: () => `<ul class="list">${li(t('onDevice'), mine)}${li(t('inAccount'), s.count)}</ul><p>${esc(t(s.count ? 'joinText' : 'joinUpload'))}</p>`,
      go: async () => { try { await go(); } catch (e) { dialogMsg(e.code === 'offline' ? loginErr(e) : errText(e)); } } });
  } catch (e) { dialogMsg(loginErr(e)); if (b.isConnected) { b.disabled = false; b.textContent = t('signIn'); } }
}
async function forgot(v, b) {
  const email = $('#acMail').value.trim(); if (!email) return dialogMsg(t('errEmail'));
  b.disabled = true;
  try { await sync.resetPassword(email); say(t('resetSent')); } catch (e) { dialogMsg(loginErr(e)); } finally { b.disabled = false; }
}
async function logout() {
  let n = 0; try { n = await sync.pending(); } catch (e) { return say(errText(e), { err: true }); }
  dialog({ title: t('signOut'), form: true, back: t('cancel'), main: t('signOut'), html: () => `<p>${esc(t('signOutText'))}</p>${n ? `<p class="notebox">${esc(t('signOutOpen', n))}</p>` : ''}`,
    go: async () => { try { await sync.signOut(); closeAll(); changed(); say(t('signedOut')); } catch (e) { dialogMsg(errText(e)); } } });
}

/* ---------- Sicherung einspielen ---------- */
async function readBackup(file) {
  let d; try { d = backup.parse(await file.text()); } catch (e) { say(t(e.code === 'format' ? 'errFile' : 'errRead'), { err: true }); return; }
  const l = M.live(d), kraft = l.filter(s => s.kind === 'kraft'), mine = M.live(D).length, last = l[0], merged = mine ? M.mergeData(D, d, new Date().toISOString()) : null; let mode = mine ? '' : 'replace';
  const li = (k, v) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`, choice = (v, name, small) => `<button type="button" class="choice" data-act="mode" data-v="${v}" aria-pressed="${mode === v}"><b aria-hidden="true"></b><span>${esc(name)}<small>${esc(small)}</small></span></button>`;
  dialog({ title: t('restore'), form: true, back: t('cancel'), main: t('restoreDo'),
    html: () => `<ul class="list">${li(t('strengthN'), kraft.length)}${li(t('sets'), kraft.reduce((n, s) => n + M.countSets(s), 0))}${li(t('sportN'), l.length - kraft.length)}${li(t('tplN'), d.templates.filter(x => x.active).length)}${li(t('places'), M.locations(d).length)}${li(t('ownEx'), d.exercises.length)}</ul>
      ${last ? `<p>${esc(t('lastEntry'))}: <b>${esc(M.sesTitle(last))}</b>, ${esc(fmtDate(last.date))}</p>` : ''}${d.exportedAt ? `<p class="muted">${esc(t('fileFrom', fmtDate(d.exportedAt.slice(0, 10))))}</p>` : ''}
      ${mine ? `<h3>${esc(t('restoreAsk', mine))}</h3>${choice('merge', t('modeMerge'), t('mergeInfo', merged.added, merged.same))}${choice('replace', t('modeReplace'), t('restoreReplace', mine))}` : `<p class="notebox">${esc(t('restoreEmpty'))}</p>`}`,
    acts: { mode: v => { mode = v; dialogMsg(''); document.querySelectorAll('#dBody .choice').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === v)); } },
    go: async () => {
      if (!mode) return dialogMsg(t('errChoose'));
      const keep = mode === 'merge', src = keep ? merged : d;
      try {
        const undo = await store.replaceAll(Object.fromEntries(store.DATA.map(k => [k, src[k]])), keep ? {} : { ...d.settings, lastBackup: new Date().toISOString() });
        closeAll(); hooks.restored(); changed(); offerUndo(keep ? t('mergedN', merged.added) : t('restored', l.length), undo); persist = await store.persistState(true);
      } catch (e) { dialogMsg(errText(e)); }
    } });
}
async function copy() {
  const x = $('#exText'); let ok = false;
  try { await navigator.clipboard.writeText(x.value); ok = true; } catch (e) { x.focus(); x.select(); try { ok = document.execCommand('copy'); } catch (y) { /* unten gemeldet */ } }
  say(t(ok ? 'copied' : 'copyFail'));
}
let hooks = {};
export function init(h) { hooks = h; $('#file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) readBackup(f); }); }
export const acts = {
  page: k => dialog(PAGES[k]()), copy, logout, syncnow: () => sync.run(), restore: () => $('#file').click(),
  backup: async () => { try { if (await backup.share()) { render(); refreshPage(); changed(); } } catch (e) { say(errText(e), { err: true }); } },
};
