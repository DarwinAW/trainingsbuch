// Mehr: Sprache, Farben, Sicherung, Text-Export, Einstellungen, Version.
import { $, esc, parseNum } from './util.js';
import { t, lang, fmtDate } from './i18n.js';
import * as store from './store.js';
import * as M from './model.js';
import * as backup from './archive.js';
import * as timer from './timer.js';
import { paint, seg, btn, row, field, toggle, dialog, dialogMsg, closeAll, refreshPage, changed, offerUndo, say, errText } from './ui.js';

const D = store.data;
let persist = null;
store.persistState(false).then(p => { persist = p; });
const goal = () => D.settings.weeklyGoal || 3, rest = () => D.settings.restSec || 90, sound = () => D.settings.sound !== false;

export function render() {
  const p = (k, name, small, pre) => row('page', k, name, small, { pre });
  paint($('#v-more'), `<div class="langrow"><span>${esc(t('language'))}</span>${seg('lang', [['de', 'Deutsch'], ['en', 'English']], lang())}</div>
    <div class="menu">${p('colors', t('colors'), t('themes')[self.THEME.get()], '<i class="swatch" aria-hidden="true"></i>')}${p('backup', t('backup'), backup.lastText())}${p('export', t('textExport'), t('exportHint'))}${p('settings', t('settings'), t('settingsHint', goal(), rest()))}</div>
    <p class="muted small foot">Trainingsbuch · ${esc(t('version', self.APP_VERSION))}</p>`);
}
const PAGES = {
  colors: () => ({ title: () => t('colors'), html: () => `<div class="themes">${self.THEME.LIST.map(id => `<button type="button" class="theme" data-theme="${id}" data-act="theme" data-v="${id}" aria-pressed="${self.THEME.get() === id}"><i aria-hidden="true"></i><span>${esc(t('themes')[id])}</span><b aria-hidden="true"></b></button>`).join('')}</div>` }),
  backup: () => ({ title: () => t('backup'), html: () => `<p>${esc(backup.lastText())}</p>${btn(t('backupNow'), 'backup', '', 'primary block')}${btn(t('restore'), 'restore')}<p class="muted small">${esc(t('backupHint'))}</p><p class="muted small">${esc(t(persist === true ? 'persistYes' : persist === false ? 'persistNo' : 'persistUnknown'))}</p>` }),
  export: () => ({ title: () => t('textExport'), html: () => `<textarea class="txt area" id="exText" readonly aria-label="${esc(t('textExport'))}">${esc(M.exportText(D))}</textarea>${btn(t('copy'), 'copy', '', 'primary block')}` }),
  settings: () => {
    const save = async o => { try { await store.setSettings(o); changed(); } catch (e) { dialogMsg(errText(e)); } };
    return { title: () => t('settings'), form: true,
      html: () => field(t('weeklyGoal'), 'oGoal', goal(), 'inputmode="numeric" maxlength="2"') + field(`${t('restDefault')} (${t('sec')})`, 'oRest', rest(), 'inputmode="numeric" maxlength="3"') + `<p class="muted small">${esc(t('restDefaultHint'))}</p>${toggle('sound', t('sound'), sound())}<p class="muted small">${esc(t('soundHint'))}</p><p class="muted small">${esc(t('timerNote'))}</p>`,
      input: el => { const v = parseNum(el.value), ok = el.id === 'oGoal' ? v >= 1 && v <= 14 : v >= 10; ok ? el.removeAttribute('aria-invalid') : el.setAttribute('aria-invalid', 'true'); if (ok) save(el.id === 'oGoal' ? { weeklyGoal: v } : { restSec: v }); },
      acts: { sound: async (v, b) => { const on = !sound(); await save({ sound: on }); b.setAttribute('aria-checked', sound()); if (on) timer.ring(); } } };
  },
};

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
  page: k => dialog(PAGES[k]()), copy, restore: () => $('#file').click(),
  backup: async () => { try { if (await backup.share()) { render(); refreshPage(); changed(); } } catch (e) { say(errText(e), { err: true }); } },
};
