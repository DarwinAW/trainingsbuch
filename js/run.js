// Laufendes Training: immer nur eine Übung am Bildschirm.
// Alle Knöpfe stehen fest in der Seite, geändert werden nur Texte. So trifft jeder Tipp.
import { $, esc, uid, isoDay, clock, text, html } from './util.js';
import { t, lang, fmtNum } from './i18n.js';
import { exercise } from './catalog.js';
import * as store from './store.js';
import * as timer from './timer.js';
import { show, dialog, dialogMsg, closeDialog, errText } from './ui.js';

let R = null, hooks = {}, tick = 0, rangFor = 0, lastTap = 0;
export const isOpen = () => !!R;

const cur = () => R.exercises[R.pos];
const openSet = e => e.sets.findIndex(s => !s.done);                      // -1, wenn alle fertig sind
const doneCount = e => e.sets.filter(s => s.done).length;
const active = () => R.fix != null ? R.fix : openSet(cur());              // Satz, dessen Werte gerade groß dastehen
const nameOf = id => { const n = exercise(id).name; return n[lang()] || n.de; };
// Nächste Übung mit offenen Sätzen, auch wenn davor etwas übersprungen wurde
function nextPos() {
  for (let i = 1; i <= R.exercises.length; i++) { const p = (R.pos + i) % R.exercises.length; if (openSet(R.exercises[p]) >= 0) return p; }
  return -1;
}
export function setText(type, s) {
  if (type === 'zeit') return `${fmtNum(s.seconds)} ${t('sec')}`;
  if (type === 'koerpergewicht' && !s.weight) return `${fmtNum(s.reps)}`;
  return `${type === 'koerpergewicht' ? '+' : ''}${fmtNum(s.weight)} × ${fmtNum(s.reps)}`;
}
function lastSets(exerciseId) {
  const list = store.data.sessions.filter(s => !s.deletedAt).sort((a, b) => a.start < b.start ? 1 : -1);
  for (const s of list) { const e = s.exercises.find(x => x.exerciseId === exerciseId); if (e && e.sets.length) return e.sets; }
  return null;
}

/* ---------- Beginnen, fortsetzen, schließen ---------- */
export function start(template, title) {
  if (R) return;
  const exercises = template.items.map(i => {
    const type = exercise(i.exerciseId).type, last = lastSets(i.exerciseId);
    const sets = Array.from({ length: i.sets }, (_, k) => {
      const l = last && last[Math.min(k, last.length - 1)];              // jeder Satz mit den Werten desselben Satzes vom letzten Mal
      return { weight: l ? l.weight : null, reps: type === 'zeit' ? null : l ? l.reps : i.low, seconds: type === 'zeit' ? (l ? l.seconds : i.low) : null, done: false, drops: [] };
    });
    return { exerciseId: i.exerciseId, targetLow: i.low, targetHigh: i.high, restSec: i.restSec, note: '', last: last ? last.map(s => setText(type, s)).join(' · ') : '', sets };
  });
  open({ id: uid(), title, templateId: template.id, start: new Date().toISOString(), pos: 0, fix: null, rest: null, undo: null, exercises });
  save();
}
export function open(draft) {
  R = draft; rangFor = R.rest && R.rest.end <= Date.now() ? R.rest.end : 0;       // schon abgelaufene Pause nicht nachträglich läuten
  message(''); render(); show('run', true); showCurrent();
  clearInterval(tick); tick = setInterval(ticking, 250); ticking();
  timer.keepAwake(true);
}
export function close() {
  if (!R) return;
  R = null; clearInterval(tick); timer.keepAwake(false);
  closeDialog(); show('run', false);
}
// Nach jeder Änderung sofort und doppelt sichern
function save() {
  store.saveDraft(R).then(ok => { if (!ok && R) message(t('errDraft')); });
}
function change() { message(''); render(); save(); }
export function message(s) { text($('#rMsg'), s); $('#rMsg').hidden = !s; $('#rRest').classList.toggle('warn', !!s); }

/* ---------- Anzeige ---------- */
function render() {
  const e = cur(), x = exercise(e.exerciseId), i = active(), s = e.sets[i], n = nextPos(), n0 = e.sets.length;
  text($('#rTitle'), R.title);
  html($('#rStrip'), R.exercises.map((o, k) => {
    const d = doneCount(o), full = d === o.sets.length, name = nameOf(o.exerciseId);
    return `<button type="button" data-p="${k}"${full ? ' class="full"' : ''}${k === R.pos ? ' aria-current="true"' : ''} aria-label="${esc(t('exDone', name, d, o.sets.length))}">${esc(name)}<small>${full ? '✓ ' : ''}${d} / ${o.sets.length}</small></button>`;
  }).join(''));
  text($('#rName'), nameOf(e.exerciseId));
  text($('#rGoal'), t(x.type === 'zeit' ? 'goalSec' : 'goal', e.targetLow, e.targetHigh, clock(e.restSec)));
  text($('#rLast'), e.last ? t('lastTime', e.last) : t('lastNone'));
  html($('#rPlates'), e.sets.map((o, k) => {
    const c = `plate${o.done ? ' done' : ''}${k === i ? ' now' : ''}`;
    if (!o.done) return `<button type="button" class="${c}" data-s="${k}" aria-label="${esc(t('plateOpen', k + 1))}">${k + 1}</button>`;
    const big = x.type === 'zeit' ? fmtNum(o.seconds) : o.weight || x.type === 'kg' ? fmtNum(o.weight) : fmtNum(o.reps), small = x.type === 'zeit' ? t('sec') : o.weight || x.type === 'kg' ? '× ' + fmtNum(o.reps) : t('reps');
    return `<button type="button" class="${c}" data-s="${k}" aria-label="${esc(t('plateDone', k + 1, setText(x.type, o)))}">${esc(big)}<small>${esc(small)}</small></button>`;
  }).join(''));
  text($('#rSet'), R.fix != null ? t('setFix', i + 1) : i < 0 ? t('setsAll', n0) : t('setOf', i + 1, n0));
  $('#rUndo').classList.toggle('off', !R.undo);
  $('#rSteps').hidden = i < 0; $('#rAll').hidden = i >= 0;
  if (i >= 0) {
    const time = x.type === 'zeit';
    $('#stepA').hidden = time;
    text($('#unitA'), t(x.type === 'koerpergewicht' ? 'addKg' : 'kg')); text($('#unitB'), t(time ? 'sec' : 'reps'));
    number($('#numA'), x.type === 'koerpergewicht' ? s.weight || 0 : s.weight); number($('#numB'), time ? s.seconds : s.reps);
    for (const [b, u] of [['#stepA', '#unitA'], ['#stepB', '#unitB']]) {
      const [m, p] = $(b).querySelectorAll('button'), unit = $(u).textContent;
      m.setAttribute('aria-label', `${unit} ${t('less')}`); p.setAttribute('aria-label', `${unit} ${t('more')}`); $(b).querySelector('input').setAttribute('aria-label', unit);
    }
  }
  text($('#rMain'), R.fix != null ? t('fixDone') : i >= 0 ? t('setDone') : n >= 0 ? t('next', nameOf(R.exercises[n].exerciseId)) : t('finish'));
  $('#rMain').classList.toggle('next', R.fix == null && i < 0);
  renderRest();
}
// Während des Tippens nie in das Feld hineinschreiben
function number(input, v) { const s = fmtNum(v); if (document.activeElement !== input && input.value !== s) input.value = s; }
// Aktuelle Übung in der Leiste in Sicht holen
function showCurrent() {
  const s = $('#rStrip'), b = s.children[R.pos]; if (b) s.scrollLeft = b.offsetLeft - s.offsetLeft - (s.clientWidth - b.offsetWidth) / 2;
}

/* ---------- Pausentimer: gespeichert ist die Endzeit, nie ein Zählerstand ---------- */
function ticking() {
  if (!R) return;
  text($('#rClock'), clock((Date.now() - Date.parse(R.start)) / 1000));
  renderRest();
  // Pause nach dem letzten Satz einer Übung vorbei: von selbst zur nächsten.
  // Nie im Hintergrund, nie beim Korrigieren und nie mit einem veralteten Stand.
  if (movesOn() && R.rest.end <= Date.now() && document.visibilityState === 'visible' && $('#dialog').hidden && !store.changedElsewhere()) { goNext(); lastTap = Date.now(); }
}
// rest.from: Übung, deren letzter Satz diese Pause ausgelöst hat
const movesOn = () => !!R.rest && R.rest.from === R.pos && R.fix == null && openSet(cur()) < 0 && nextPos() >= 0;
function goNext() {
  R.pos = nextPos(); R.fix = null; if (R.rest) R.rest.from = null;
  change(); showCurrent();
}
function endRest() {
  if (movesOn()) { R.rest = null; goNext(); lastTap = Date.now(); } else { R.rest = null; change(); }
}
function renderRest() {
  const r = R.rest, now = Date.now(), over = !!r && r.end <= now;
  $('#restIdle').hidden = !!r; $('#restOn').hidden = !r; $('#rRest').classList.toggle('over', over);
  if (!r) return;
  if (over && rangFor !== r.end) { rangFor = r.end; if (now - r.end < 5000) timer.ring(); }        // kommt man später zurück, nicht mehr läuten
  text($('#restT'), over ? '0:00' : clock(Math.ceil((r.end - now) / 1000)));
  text($('#restL'), over ? `${t('restOver')} ${t('restSince', clock((now - r.end) / 1000))}` : t('pause'));
  text($('#restSkip'), t(over ? 'ok' : 'skip'));
  $('#restMinus').classList.toggle('off', over); $('#restPlus').classList.toggle('off', over);
  $('#restBar').style.transform = `scaleX(${over ? 0 : Math.min(1, (r.end - now) / (r.total * 1000))})`;
}
function adjustRest(sec) {
  if (!R.rest) return;
  const end = R.rest.end + sec * 1000;
  if (end <= Date.now()) return endRest();
  R.rest = { ...R.rest, end, total: Math.max(1, R.rest.total + sec) };
  change();
}

/* ---------- Sätze ---------- */
function mainTap() {
  const now = Date.now(); if (now - lastTap < 500) return; lastTap = now;          // Doppeltipp zählt einmal
  if (document.activeElement && document.activeElement.matches('input')) document.activeElement.blur();
  const e = cur(), i = active(), s = e.sets[i], type = exercise(e.exerciseId).type;
  if (i < 0) {
    if (nextPos() < 0) return finish();
    goNext(); return;
  }
  const miss = type === 'zeit' ? !s.seconds && ['needSec', '#numB'] : type === 'kg' && s.weight == null ? ['needWeight', '#numA'] : !s.reps && ['needReps', '#numB'];
  if (miss) { message(t(miss[0])); $(miss[1]).focus(); return; }
  if (R.fix != null) { R.fix = null; change(); return; }
  R.undo = { pos: R.pos, set: i, rest: R.rest };
  s.done = true;
  const next = e.sets[openSet(e)];
  if (next && !e.last) { next.weight = s.weight; if (type === 'zeit') next.seconds = s.seconds; else next.reps = s.reps; }     // noch keine Vorwerte: vom Satz davor übernehmen
  R.rest = nextPos() < 0 ? null : { end: now + e.restSec * 1000, total: e.restSec, from: openSet(e) < 0 ? R.pos : null };
  change();
}
function undo() {
  const u = R.undo; if (!u) return;
  R.exercises[u.pos].sets[u.set].done = false; R.pos = u.pos; R.fix = null; R.rest = u.rest && u.rest.end > Date.now() ? u.rest : null; R.undo = null;
  lastTap = 0; change(); showCurrent();
}
function put(field, v) {
  const e = cur(), i = active(); if (i < 0) return;
  const x = exercise(e.exerciseId), key = field === 'A' ? 'weight' : x.type === 'zeit' ? 'seconds' : 'reps';
  e.sets[i][key] = x.type === 'koerpergewicht' && key === 'weight' && !v ? null : v;
}
function step(field, dir) {
  const e = cur(), i = active(); if (i < 0) return;
  if (document.activeElement && document.activeElement.matches('input')) document.activeElement.blur();
  const x = exercise(e.exerciseId), s = e.sets[i], by = field === 'A' || x.type === 'zeit' ? x.step : 1;
  const v = (field === 'A' ? s.weight : x.type === 'zeit' ? s.seconds : s.reps) || 0;
  put(field, Math.min(999, Math.max(0, Math.round((v + dir * by) * 100) / 100))); change();
}
function typed(field, input) {
  const raw = input.value.trim().replace(',', '.');
  if (raw === '') put(field, null);
  else if (field === 'A' ? /^\d{1,3}(\.\d{0,2})?$/.test(raw) : /^\d{1,3}$/.test(raw)) put(field, +raw);
  else return;                                                             // Tippfehler: letzter gültiger Wert bleibt
  change();
}

/* ---------- Abschluss ---------- */
function finish() {
  const done = R.exercises.reduce((n, e) => n + doneCount(e), 0), open = R.exercises.reduce((n, e) => n + e.sets.length, 0) - done;
  const end = new Date(), min = Math.max(1, Math.round((end - Date.parse(R.start)) / 60000));
  dialog({ title: t('finishHead'), back: t('keepOn'), main: done ? t('save') : '',
    html: (done ? `<div class="tiles"><div>${esc(t('duration'))}<b>${esc(t('minutes', min))}</b></div><div>${esc(t('sets'))}<b>${done}</b></div></div>${open ? `<p>${esc(t('openSets', open))}</p>` : ''}` : `<p>${esc(t('noSets'))}</p>`)
      + `<button type="button" class="btn danger block" id="fDiscard">${esc(t('discard'))}</button>`,
    go: async () => {
      const now = new Date().toISOString();
      const session = { id: R.id, kind: 'kraft', date: isoDay(new Date(R.start)), start: R.start, end: end.toISOString(), durationMin: min, title: R.title, templateId: R.templateId, locationId: null, short: false,
        exercises: R.exercises.map(({ exerciseId, targetLow, targetHigh, restSec, note, sets }) => ({ exerciseId, targetLow, targetHigh, restSec, note, sets: sets.filter(s => s.done) })).filter(e => e.sets.length),
        sport: null, note: '', createdAt: now, updatedAt: now, deletedAt: null };
      try { await store.commit({ sessions: [session] }, true); } catch (e) { dialogMsg(errText(e)); return; }
      close(); hooks.saved(session);
    } });
  $('#fDiscard').addEventListener('click', () => { const old = R; store.clearDraft(); close(); hooks.discarded(() => resume(old)); });
}
function resume(old) { if (R) return; open(old); save(); }

/* ---------- Bedienung: jeder Knopf wird genau einmal verbunden ---------- */
export function init(h) {
  hooks = h;
  const on = (sel, ev, fn) => $(sel).addEventListener(ev, e => { if (R) fn(e); });
  on('#rMain', 'click', mainTap); on('#rUndo', 'click', undo); on('#rEnd', 'click', finish);
  on('#rStrip', 'click', e => { const b = e.target.closest('[data-p]'); if (b) { R.pos = +b.dataset.p; R.fix = null; if (R.rest) R.rest.from = null; change(); showCurrent(); } });
  on('#rPlates', 'click', e => { const b = e.target.closest('[data-s]'); if (b) { const k = +b.dataset.s; R.fix = cur().sets[k].done && R.fix !== k ? k : null; change(); } });
  for (const f of ['A', 'B']) {
    on('#step' + f, 'click', e => { const b = e.target.closest('[data-d]'); if (b) step(f, +b.dataset.d); });
    const i = $('#num' + f);
    on('#num' + f, 'input', () => typed(f, i));
    on('#num' + f, 'focus', () => setTimeout(() => i.select(), 0));
    on('#num' + f, 'blur', () => setTimeout(() => { if (R) render(); }, 0));       // Schreibweise vereinheitlichen
    on('#num' + f, 'keydown', e => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
  }
  on('#restMinus', 'click', () => adjustRest(-15)); on('#restPlus', 'click', () => adjustRest(15));
  on('#restSkip', 'click', endRest);
  document.addEventListener('click', timer.unlockSound);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && R) { ticking(); timer.keepAwake(true); } });
}
