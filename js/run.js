// Laufendes Training: immer nur eine Übung am Bildschirm.
// Alle Knöpfe stehen fest in der Seite, geändert werden nur Texte. So trifft jeder Tipp.
import { $, esc, uid, isoDay, clock, clone, parseNum, text, html } from './util.js';
import { t, fmtNum } from './i18n.js';
import * as store from './store.js';
import * as timer from './timer.js';
import * as M from './model.js';
import * as edit from './edit.js';
import { show, dialog, dialogMsg, closeDialog, closeAll, redraw, inDialog, row, btn, errText } from './ui.js';

const D = store.data;

let R = null, hooks = {}, tick = 0, rangFor = 0, lastTap = 0, fresh = null;
export const isOpen = () => !!R;

const cur = () => R.exercises[R.pos];
const openSet = e => e.sets.findIndex(s => !s.done);                      // -1, wenn alle fertig sind
const doneCount = e => e.sets.filter(s => s.done).length;
const active = () => R.fix != null ? R.fix : openSet(cur());              // Satz, dessen Werte gerade groß dastehen
const exOf = e => M.exercise(D, e.exerciseId);
const nameOf = id => M.exName(M.exercise(D, id));
const sound = () => D.settings.sound !== false;
// Nächste Übung mit offenen Sätzen, auch wenn davor etwas übersprungen wurde
function nextPos() {
  for (let i = 1; i <= R.exercises.length; i++) { const p = (R.pos + i) % R.exercises.length; if (openSet(R.exercises[p]) >= 0) return p; }
  return -1;
}

/* ---------- Beginnen, fortsetzen, schließen ---------- */
// Jeder Satz startet mit dem Vorschlag aus dem letzten Mal
function entry(i, locationId) {
  const x = M.exercise(D, i.exerciseId), last = M.history(D, i.exerciseId)[0], sug = M.suggest(x, i, last, M.location(D, locationId));
  return { exerciseId: i.exerciseId, targetLow: i.low, targetHigh: i.high, restSec: i.restSec, note: '', known: !!last, hint: sug.hint, sets: sug.sets };
}
const plain = id => { const x = M.exercise(D, id); return { exerciseId: id, sets: 3, low: x.low, high: x.high, restSec: D.settings.restSec || 90 }; };
export function start({ title, templateId, locationId, short, items }) {
  if (R) return;
  open({ id: uid(), title, templateId, locationId, short, start: new Date().toISOString(), pos: 0, fix: null, rest: null, undo: null, note: '', exercises: items.map(i => entry(i, locationId)) });
  save();
}
export function open(draft) {
  R = draft; rangFor = R.rest && R.rest.end <= Date.now() ? R.rest.end : 0;       // schon abgelaufene Pause nicht nachträglich läuten
  message(''); render(); show('run', true); showCurrent();
  clearInterval(tick); tick = setInterval(ticking, 250); ticking();
  timer.keepAwake(true);
}
export const refresh = () => { if (R) render(); };
export function close() {
  if (!R) return;
  R = null; clearInterval(tick); timer.keepAwake(false);
  closeAll(); show('run', false);
}
// Nach jeder Änderung sofort und doppelt sichern
function save() {
  store.saveDraft('training', R).then(ok => { if (!ok && R) message(t('errDraft')); });
}
function change() { message(''); render(); save(); }
export function message(s) { text($('#rMsg'), s); $('#rMsg').hidden = !s; $('#rRest').classList.toggle('warn', !!s); }

/* ---------- Anzeige ---------- */
function render() {
  const e = cur(), x = exOf(e), i = active(), s = e.sets[i], n = nextPos(), n0 = e.sets.length, list = M.history(D, e.exerciseId), last = list[0], b = M.best(list);
  text($('#rTitle'), R.title);
  html($('#rStrip'), R.exercises.map((o, k) => {
    const d = doneCount(o), full = d === o.sets.length, name = nameOf(o.exerciseId);
    return `<button type="button" data-p="${k}"${full ? ' class="full"' : ''}${k === R.pos ? ' aria-current="true"' : ''} aria-label="${esc(t('exDone', name, d, o.sets.length))}">${esc(name)}<small>${full ? '✓ ' : ''}${d} / ${o.sets.length}</small></button>`;
  }).join(''));
  text($('#rName'), nameOf(e.exerciseId));
  // Neuer Rekord: Stempel statt Zielzeile, damit nichts verrutscht
  const rec = e.sets.some(o => o.done && M.isRecord(x.type, o, b));
  html($('#rGoal'), (rec ? `<b class="stamp">${esc(t('newRecord'))}</b>` : e.hint ? `<b class="tag">${esc(t('hints')[e.hint.k](fmtNum(e.hint.v)))}</b>` : '') + esc(t(x.type === 'zeit' ? 'goalSec' : 'goal', e.targetLow, e.targetHigh)) + `<span${rec || e.hint ? ' class="extra"' : ''}>${esc(t('goalRest', clock(e.restSec)))}</span>`);
  text($('#rLast'), last ? t('lastTime', M.setsText(x.type, last.sets)) : t('lastNone'));
  html($('#rPlates'), e.sets.map((o, k) => {
    const c = `plate${o.done ? ' done' : ''}${k === i ? ' now' : ''}${o.drops.length ? ' drop' : ''}${fresh && fresh[0] === R.pos && fresh[1] === k ? ' fresh' : ''}`;
    if (!o.done) return `<button type="button" class="${c}" data-s="${k}" aria-label="${esc(t('plateOpen', k + 1))}">${k + 1}</button>`;
    const big = x.type === 'zeit' ? fmtNum(o.seconds) : o.weight || x.type === 'kg' ? fmtNum(o.weight) : fmtNum(o.reps), small = x.type === 'zeit' ? t('sec') : o.weight || x.type === 'kg' ? '× ' + fmtNum(o.reps) : t('reps');
    return `<button type="button" class="${c}" data-s="${k}" aria-label="${esc(t('plateDone', k + 1, M.setText(x.type, o)))}">${esc(big)}<small>${esc(small)}</small></button>`;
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
  if (movesOn() && R.rest.end <= Date.now() && document.visibilityState === 'visible' && !inDialog() && !store.trainingChanged()) { goNext(); lastTap = Date.now(); }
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
  if (over && rangFor !== r.end) { rangFor = r.end; if (now - r.end < 5000 && sound()) timer.ring(); }        // kommt man später zurück, nicht mehr läuten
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
  const e = cur(), i = active(), s = e.sets[i], type = exOf(e).type;
  if (i < 0) {
    if (nextPos() < 0) return finish();
    goNext(); return;
  }
  const miss = type === 'zeit' ? !s.seconds && ['needSec', '#numB'] : type === 'kg' && s.weight == null ? ['needWeight', '#numA'] : !s.reps && ['needReps', '#numB'];
  if (miss) { message(t(miss[0])); $(miss[1]).focus(); return; }
  if (R.fix != null) { R.fix = null; change(); return; }
  remember(); s.done = true; fresh = [R.pos, i];
  const next = e.sets[openSet(e)];
  if (next && !e.known) { next.weight = s.weight; if (type === 'zeit') next.seconds = s.seconds; else next.reps = s.reps; }     // noch keine Vorwerte: vom Satz davor übernehmen
  R.rest = nextPos() < 0 ? null : { end: now + e.restSec * 1000, total: e.restSec, from: openSet(e) < 0 ? R.pos : null };
  change(); fresh = null;
}
// Ein Schritt zurück: gilt für Sätze und für alles unter „⋯“
function remember() { R.undo = { exercises: clone(R.exercises), pos: R.pos, rest: R.rest }; }
function undo() {
  const u = R.undo; if (!u) return;
  R.exercises = u.exercises; R.pos = u.pos; R.fix = null; R.rest = u.rest && u.rest.end > Date.now() ? u.rest : null; R.undo = null;
  lastTap = 0; change(); showCurrent();
}
function put(field, v) {
  const e = cur(), i = active(); if (i < 0) return;
  const x = exOf(e), key = field === 'A' ? 'weight' : x.type === 'zeit' ? 'seconds' : 'reps';
  e.sets[i][key] = x.type === 'koerpergewicht' && key === 'weight' && !v ? null : v;
}
function step(field, dir) {
  const e = cur(), i = active(); if (i < 0) return;
  if (document.activeElement && document.activeElement.matches('input')) document.activeElement.blur();
  const x = exOf(e), s = e.sets[i], by = field === 'A' || x.type === 'zeit' ? x.step : 1;
  const v = (field === 'A' ? s.weight : x.type === 'zeit' ? s.seconds : s.reps) || 0;
  put(field, Math.min(999, Math.max(0, Math.round((v + dir * by) * 100) / 100))); change();
}
function typed(field, input) {
  const v = parseNum(input.value, field === 'A');
  if (v === undefined) return;                                             // Tippfehler: letzter gültiger Wert bleibt
  put(field, v); change();
}

/* ---------- „⋯“: Abweichen vom Plan ---------- */
function insert(id) {
  remember(); R.exercises.splice(R.pos + 1, 0, entry(plain(id), R.locationId)); R.pos++; R.fix = null; if (R.rest) R.rest.from = null; change(); showCurrent();
}
function swap(id) {
  const e = cur(), done = e.sets.filter(s => s.done), n = entry({ exerciseId: id, sets: e.sets.length - done.length || e.sets.length, low: M.exercise(D, id).low, high: M.exercise(D, id).high, restSec: e.restSec }, R.locationId);
  remember();
  if (done.length) { e.sets = done; R.exercises.splice(R.pos + 1, 0, n); R.pos++; } else R.exercises[R.pos] = n;
  R.fix = null; if (R.rest) R.rest.from = null; change(); showCurrent();
}
function menu() {
  const e = cur(), x = exOf(e), id = e.exerciseId;
  const target = () => { const k = R.fix != null ? R.fix : e.sets.reduce((a, s, i) => s.done ? i : a, -1); return k < 0 ? 0 : k; };       // der gerade erledigte Satz
  const canDrop = () => e.sets.length > 1 && openSet(e) >= 0;
  dialog({ title: () => nameOf(id), form: true,
    html: () => row('swap', '', t('swap'), t('swapHint')) + row('addSet', '', t('addSet'), t('nSets', e.sets.length), { end: '<b aria-hidden="true">+</b>' }) + row('dropSet', '', t('dropSet'), t('dropHint'), { end: '<b aria-hidden="true">−</b>', off: !canDrop() })
      + (x.type === 'zeit' ? '' : row('drops', '', t('drops'), t('dropsHint', target() + 1))) + row('plus', '', t('addEx')) + row('hist', '', t('exHistory'))
      + `<label class="lab" for="eNote">${esc(t('exNote'))}</label><input class="txt" id="eNote" value="${esc(e.note)}" placeholder="${esc(t('exNotePh'))}" maxlength="200" autocomplete="off">`,
    input: el => { e.note = el.value; save(); },
    acts: {
      swap: () => edit.pick({ locationId: R.locationId, first: x.group, done: n => { closeDialog(); swap(n); } }),
      plus: () => edit.pick({ locationId: R.locationId, done: n => { closeDialog(); insert(n); } }),
      addSet: () => { remember(); const o = e.sets[e.sets.length - 1]; e.sets.push({ weight: o.weight, reps: o.reps, seconds: o.seconds, done: false, drops: [] }); change(); closeDialog(); },
      dropSet: () => { remember(); for (let k = e.sets.length - 1; k >= 0; k--) if (!e.sets[k].done) { e.sets.splice(k, 1); break; } R.fix = null; change(); closeDialog(); },
      drops: () => dropsPage(e, target()), hist: () => hooks.exercise(id),
    } });
}
function dropsPage(e, k) {
  let saved = false;
  const s = e.sets[k], x = exOf(e), base = clone(s.drops), kPos = R.pos;
  const more = () => { const l = s.drops[s.drops.length - 1] || s; s.drops.push({ weight: l.weight ? Math.max(0, Math.round((l.weight - 2 * x.step) * 100) / 100) : null, reps: null }); };
  remember(); if (!s.drops.length) more(); change();
  dialog({ title: t('dropsTitle', k + 1), form: true, main: t('save'), back: t('cancel'),
    html: () => `<p class="muted">${esc(M.setText(x.type, { ...s, drops: [] }))}</p>` + s.drops.map((d, i) => edit.setRow(x.type, d, 0, k, i)).join('') + btn('+ ' + t('addDrop'), 'more'),
    input: el => { const v = parseNum(el.value, el.dataset.k === 'weight'); v === undefined ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'); if (v !== undefined) { s.drops[+el.dataset.d][el.dataset.k] = v; save(); } },
    acts: { more: () => { more(); save(); redraw(); }, delSet: v => { s.drops.splice(+v.split('.')[2], 1); save(); redraw(); } },
    go: () => { if ($('#dBody [aria-invalid]')) return dialogMsg(t('errValues')); s.drops = s.drops.filter(d => d.reps); saved = true; closeDialog(); closeDialog(); change(); },
    closed: () => { if (!saved && R) { s.drops = base; R.undo = null; R.pos = kPos; change(); } } });
  }

/* ---------- Abschluss ---------- */
function finish() {
  const end = new Date(), min = Math.max(1, Math.round((end - Date.parse(R.start)) / 60000)), now = end.toISOString();
  const session = () => ({ id: R.id, kind: 'kraft', date: isoDay(new Date(R.start)), start: R.start, end: now, durationMin: min, title: R.title, templateId: R.templateId, locationId: R.locationId, short: !!R.short,
    exercises: R.exercises.map(({ exerciseId, targetLow, targetHigh, restSec, note, sets }) => ({ exerciseId, targetLow, targetHigh, restSec, note: note.trim(), sets: sets.filter(s => s.done).map(s => ({ ...s, drops: s.drops.filter(d => d.reps) })) })).filter(e => e.sets.length),
    sport: null, note: R.note.trim(), createdAt: now, updatedAt: now, deletedAt: null });
  const done = R.exercises.reduce((n, e) => n + doneCount(e), 0), open = R.exercises.reduce((n, e) => n + e.sets.length, 0) - done, abs = M.absTemplate(D, R.locationId), recs = M.records(D, session());
  dialog({ title: t('finishHead'), form: true, back: t('keepOn'), main: done ? t('save') : '',
    html: () => (done ? `<div class="tiles"><div>${esc(t('duration'))}<b>${esc(t('minutes', min))}</b></div><div>${esc(t('sets'))}<b>${done}</b></div></div>` : `<p>${esc(t('noSets'))}</p>`)
      + (recs.length ? `<div class="recs"><b class="stamp">${esc(t('newRecord'))}</b><ul class="list">${recs.map(r => `<li><span>${esc(nameOf(r.exerciseId))}</span><b>${esc(r.text)}</b></li>`).join('')}</ul></div>` : '')
      + (done && open ? `<p class="warn">${esc(t('openSets', open))}</p>` : '')
      + (abs && !M.hasAbs(D, R) ? btn(t('addAbs', M.tplName(abs), abs.items.length), 'abs') : '')
      + (done ? `<label class="lab" for="fNote">${esc(t('note'))}</label><textarea class="txt" id="fNote" maxlength="500" placeholder="${esc(t('notePh'))}">${esc(R.note)}</textarea>` : '') + btn(t('discard'), 'discard', '', 'danger block'),
    input: el => { R.note = el.value; save(); },
    acts: {
      abs: () => { remember(); const n = R.exercises.length; R.exercises.push(...abs.items.map(i => entry(i, R.locationId))); R.pos = n; R.fix = null; R.rest = null; closeDialog(); change(); showCurrent(); },
      discard: () => { const old = R; store.clearDraft('training'); close(); hooks.discarded(() => { if (!R) { open_(old); save(); } }); },
    },
    go: async () => {
      const s = session();
      try { await store.commit({ sessions: [s] }, 'training'); } catch (e) { dialogMsg(errText(e)); return; }
      close(); hooks.saved(s);
    } });
}
const open_ = d => open(d);

/* ---------- Bedienung: jeder Knopf wird genau einmal verbunden ---------- */
export function init(h) {
  hooks = h;
  const on = (sel, ev, fn) => $(sel).addEventListener(ev, e => { if (R) fn(e); });
  on('#rMain', 'click', mainTap); on('#rUndo', 'click', undo); on('#rEnd', 'click', finish); on('#rMenu', 'click', menu);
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
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && R) { ticking(); timer.keepAwake(true); } });
}
