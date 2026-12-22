// Eingabeblätter: Übung wählen und bearbeiten, Vorlagen, Orte, Sport, Trainings nachträglich ändern.
// Vorlage, Sport und Training werden wie das laufende Training als Entwurf gesichert.
import { $, esc, uid, clean, clone, norm, today, validDate, parseNum } from './util.js';
import { t, fmtNum, lang } from './i18n.js';
import { EQUIPMENT, GROUPS, SPORTS, SLOTS, neutralTemplates } from './catalog.js';
import * as store from './store.js';
import * as M from './model.js';
import { dialog, dialogMsg, closeDialog, redraw, btn, row, field, options, pills, act, changed, offerUndo, errText } from './ui.js';

const D = store.data;
const restDefault = () => D.settings.restSec || 90;
const icon = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
export const ICON = { x: icon('M6 6l12 12M18 6L6 18'), up: icon('M12 19V5M6 11l6-6 6 6'), down: icon('M12 5v14M6 13l6 6 6-6'), pen: icon('M4 20l1-4L16 5l3 3L8 19z') };
const small = (act, v, label, ic, cls = '') => `<button type="button" class="ibtn ${cls}" data-act="${act}" data-v="${esc(v)}" aria-label="${esc(label)}">${ic}</button>`;

/* ---------- Übung wählen ---------- */
export function pick({ locationId, first, done }) {
  let q = '';
  const loc = locationId ? M.location(D, locationId) : null;
  const list = () => {
    const n = norm(q), all = M.activeExercises(D).filter(x => n ? norm(M.exName(x) + ' ' + t('groups')[x.group]).includes(n) : M.usable(x, loc));
    const order = first ? [first, ...GROUPS.filter(g => g !== first)] : GROUPS;
    const exact = all.some(x => norm(M.exName(x)) === n);
    const add = n && !exact ? `<button type="button" class="vrow add" data-act="create"><span>${esc(t('createEx', clean(q)))}</span><b aria-hidden="true">+</b></button>` : '';
    return (order.map(g => { const l = all.filter(x => x.group === g).sort((a, b) => M.exName(a).localeCompare(M.exName(b), lang())); return l.length ? `<h3>${esc(t('groups')[g])}</h3>` + l.map(x => `<button type="button" class="vrow" data-act="take" data-v="${esc(x.id)}"><span>${esc(M.exName(x))}</span></button>`).join('') : ''; }).join('') || `<p class="muted">${esc(t('noEx'))}</p>`) + add;
  };
  const take = id => { closeDialog(); done(id); };
  dialog({ title: t('pickEx'), form: true, html: () => `<input class="txt" id="pQ" type="text" placeholder="${esc(t('searchEx'))}" aria-label="${esc(t('searchEx'))}" value="${esc(q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><div id="pList">${list()}</div>`,
    input: el => { q = el.value; $('#pList').innerHTML = list(); },
    acts: { take, create: () => exerciseForm(null, { name: clean(q), group: first || 'brust' }, id => take(id)) } });
}

/* ---------- Übung anlegen und bearbeiten ---------- */
export function exerciseForm(id, given, done) {
  const x = clone(id ? M.exercise(D, id) : { id: uid(), builtIn: false, name: '', group: 'brust', group2: null, type: 'kg', step: 2.5, low: 8, high: 12, fixedWeight: null, equipment: [], active: true, ...given });
  const raw = { name: id ? M.exName(x) : x.name, low: x.low, high: x.high, step: fmtNum(x.step), fixed: fmtNum(x.fixedWeight) };
  const groups = GROUPS.map(g => [g, t('groups')[g]]);
  const save = async () => {
    const name = clean(raw.name), low = parseNum(raw.low), high = parseNum(raw.high), step = parseNum(raw.step, true), fixed = parseNum(raw.fixed, true);
    if (!name) return dialogMsg(t('errName'));
    if (!low || !high || high < low) return dialogMsg(t('errTarget'));
    if (!step || fixed === undefined) return dialogMsg(t('errValues'));
    // Eingebaute Übungen behalten ihren übersetzten Namen, solange er nicht geändert wird
    const rec = { ...x, name: x.names && !x.name && name === x.names[lang()] ? null : name, low, high, step, fixedWeight: x.type === 'kg' && fixed ? fixed : null };
    delete rec.names;
    if (await act(() => store.commit({ exercises: [rec] }), t('saved'))) { closeDialog(); if (done) done(x.id); }
  };
  dialog({ title: t(id ? 'editEx' : 'newEx'), form: true, back: t('cancel'), main: t('save'), go: save,
    html: () => field(t('name'), 'xName', raw.name, 'maxlength="60"')
      + `<div class="duo"><div><label class="lab" for="xGroup">${esc(t('group'))}</label><select class="txt" id="xGroup">${options(groups, x.group)}</select></div><div><label class="lab" for="xGroup2">${esc(t('group2'))}</label><select class="txt" id="xGroup2">${options([['', t('none')], ...groups], x.group2 || '')}</select></div></div>`
      + `<label class="lab" for="xType">${esc(t('type'))}</label><select class="txt" id="xType">${options(Object.entries(t('types')), x.type)}</select>`
      + `<div class="duo"><div>${field(t('targetLow'), 'xLow', raw.low, 'inputmode="numeric" maxlength="3"')}</div><div>${field(t('targetHigh'), 'xHigh', raw.high, 'inputmode="numeric" maxlength="3"')}</div></div>`
      + field(t('step'), 'xStep', raw.step, 'inputmode="decimal" maxlength="6"') + `<p class="muted small">${esc(t('stepHint'))}</p>`
      + (x.type === 'kg' ? field(t('fixed'), 'xFixed', raw.fixed, 'inputmode="decimal" maxlength="6"') + `<p class="muted small">${esc(t('fixedHint'))}</p>` : '')
      + `<p class="lab">${esc(t('gear'))}</p>${pills('gear', EQUIPMENT.map(e => [e, t('equipment')[e]]), e => x.equipment.includes(e))}`
      + (id ? btn(t('hideEx'), 'hide', '', 'danger block') + `<p class="muted small">${esc(t('hideExHint'))}</p>` : ''),
    input: el => {
      const k = { xName: 'name', xLow: 'low', xHigh: 'high', xStep: 'step', xFixed: 'fixed' }[el.id]; if (k) raw[k] = el.value;
      if (el.id === 'xGroup') x.group = el.value; if (el.id === 'xGroup2') x.group2 = el.value || null; if (el.id === 'xType') { x.type = el.value; redraw(); }
    },
    acts: {
      gear: (v, b) => { x.equipment = x.equipment.includes(v) ? x.equipment.filter(e => e !== v) : x.equipment.concat(v); b.setAttribute('aria-pressed', x.equipment.includes(v)); },
      hide: async () => { const o = clone(M.exercise(D, id)); delete o.names; if (await act(() => store.commit({ exercises: [{ ...o, active: false }] }), t('removed'))) { closeDialog(); closeDialog(); } },
    } });
}

/* ---------- Gesicherte Eingabeblätter ---------- */
let F = null;                                         // {kind, rec, isNew, base}
export const formOpen = () => !!F;
function touch() { if (F) store.saveDraft('form', F).then(ok => { if (!ok && F) dialogMsg(t('errDraft')); }); }
export const formDone = f => { const o = D[f.kind === 'template' ? 'templates' : 'sessions'].find(x => x.id === f.rec.id); return f.isNew ? !!o : !o || o.updatedAt !== f.base; };
export function openForm(f) { if (F) return; F = f; dialog({ form: true, back: t('cancel'), main: t('save'), closed: () => { if (F) { F = null; store.clearDraft('form'); } }, ...FORMS[f.kind](f.rec) }); }
export function dropForm() { F = null; }
async function finish(change, msg) {
  let undo;
  try { undo = await store.commit(change, 'form'); } catch (e) { dialogMsg(errText(e)); return; }
  F = null; closeDialog(); changed(); offerUndo(t(msg), undo);
}
const mark = (el, bad) => { bad ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'); };
const invalid = () => !!$('#dBody [aria-invalid]');

export const newTemplate = locationId => openForm({ kind: 'template', isNew: true, base: null, rec: { id: uid(), name: '', slot: null, locationId, addon: false, items: [], active: true } });
export const editTemplate = id => { const x = D.templates.find(y => y.id === id); if (x) openForm({ kind: 'template', isNew: false, base: x.updatedAt, rec: clone(x) }); };
export const newSport = () => openForm({ kind: 'sport', isNew: true, base: null, rec: { id: uid(), kind: 'sport', date: today(), start: null, end: null, durationMin: null, title: '', templateId: null, locationId: null, short: false, exercises: [], sport: { type: 'fussball', km: null, intensity: 'mittel' }, note: '', createdAt: null, updatedAt: null, deletedAt: null } });
export const editSession = id => { const s = D.sessions.find(x => x.id === id); if (s) openForm({ kind: s.kind === 'sport' ? 'sport' : 'session', isNew: false, base: s.updatedAt, rec: clone(s) }); };

const setInput = (e, s, d, k, v, label, dec) => `<input class="txt" data-e="${e}" data-s="${s}" data-d="${d}" data-k="${k}" value="${esc(fmtNum(v))}" inputmode="${dec ? 'decimal' : 'numeric'}" maxlength="${dec ? 6 : 3}" aria-label="${esc(label)}" autocomplete="off">`;
// Eine Zeile Gewicht × Wiederholungen, auch für Dropsätze
export function setRow(type, x, e, s, d = '') {
  const lab = `${d === '' ? t('setOf', +s + 1, '').replace(/ \S+ ?$/, '') : t('drops')} `;
  return `<div class="srow${d === '' ? '' : ' sub'}"><b>${d === '' ? +s + 1 : '↘'}</b>${type === 'zeit' ? setInput(e, s, d, 'seconds', x.seconds, lab + t('sec')) + `<i>${esc(t('sec'))}</i>` : setInput(e, s, d, 'weight', x.weight, lab + t(type === 'kg' ? 'kg' : 'addKg'), true) + `<i>${esc(t('kg'))} ×</i>` + setInput(e, s, d, 'reps', x.reps, lab + t('reps')) + `<i>${esc(t('reps'))}</i>`}${small('delSet', `${e}.${s}.${d}`, t('removeSet'), ICON.x)}</div>`;
}

const FORMS = {
  /* ----- Vorlage ----- */
  template: rec => ({
    title: t(F.isNew ? 'newTpl' : 'editTpl'),
    html: () => field(t('name'), 'tName', rec.name, `maxlength="40" placeholder="${esc(M.tplName({ ...rec, name: '' }))}"`)
      + `<label class="lab" for="tKind">${esc(t('tplKind'))}</label><select class="txt" id="tKind">${options([...SLOTS.map(s => [s, t('slots')[s]]), ['addon', t('kindAddon')], ['', t('kindNone')]], rec.addon ? 'addon' : rec.slot || '')}</select>`
      + (rec.items.length ? `<p class="muted small">${esc(t('tplCols'))}</p>` : '')
      + rec.items.map((i, k) => { const x = M.exercise(D, i.exerciseId), n = (key, label, max) => `<input class="txt" data-i="${k}" data-k="${key}" value="${i[key]}" inputmode="numeric" maxlength="${max}" aria-label="${esc(M.exName(x) + ', ' + label)}" autocomplete="off">`;
        return `<div class="titem"><div class="thead"><button type="button" class="tname" data-act="ex" data-v="${esc(i.exerciseId)}">${esc(M.exName(x))} ${ICON.pen}</button>${small('up', k, t('up'), ICON.up, k ? '' : 'off')}${small('down', k, t('down'), ICON.down, k < rec.items.length - 1 ? '' : 'off')}${small('rm', k, t('remove'), ICON.x)}</div><div class="tnums">${n('sets', t('setsN'), 1)}<i>×</i>${n('low', t('targetLow'), 3)}<i>–</i>${n('high', t('targetHigh'), 3)}<i>${esc(x.type === 'zeit' ? t('sec') : t('reps'))}</i>${n('restSec', t('restSec'), 3)}<i>s</i></div></div>`; }).join('')
      + btn('+ ' + t('addEx'), 'plus') + (F.isNew ? '' : btn(t('delTpl'), 'del', '', 'danger block')),
    input: el => {
      if (el.id === 'tName') rec.name = el.value;
      if (el.id === 'tKind') { rec.addon = el.value === 'addon'; rec.slot = SLOTS.includes(el.value) ? el.value : null; $('#tName').placeholder = M.tplName({ ...rec, name: '' }); }
      if (el.dataset.i) { const v = parseNum(el.value), k = el.dataset.k; mark(el, !v || k === 'sets' && v > 9); if (v) rec.items[+el.dataset.i][k] = v; }
      touch();
    },
    acts: {
      ex: id => exerciseForm(id),
      up: k => { k = +k; rec.items.splice(k - 1, 0, rec.items.splice(k, 1)[0]); touch(); redraw(); },
      down: k => { k = +k; rec.items.splice(k + 1, 0, rec.items.splice(k, 1)[0]); touch(); redraw(); },
      rm: k => { rec.items.splice(+k, 1); touch(); redraw(); },
      plus: () => pick({ locationId: rec.locationId, done: id => { const x = M.exercise(D, id); rec.items.push({ exerciseId: id, sets: 3, low: x.low, high: x.high, restSec: restDefault() }); touch(); redraw(); $('#dScroll').scrollTop = 1e6; } }),
      del: () => finish({ templates: [{ ...D.templates.find(x => x.id === rec.id), active: false }] }, 'deleted'),
    },
    go: () => {
      if (invalid()) return dialogMsg(t('errValues'));
      if (!rec.items.length) return dialogMsg(t('needEx'));
      if (rec.items.some(i => i.high < i.low)) return dialogMsg(t('errTarget'));
      return finish({ templates: [{ ...rec, name: clean(rec.name) }] }, 'saved');
    },
  }),
  /* ----- Sport ----- */
  sport: rec => ({
    title: t(F.isNew ? 'addSport' : 'editSport'),
    html: () => pills('type', SPORTS.map(s => [s, t('sports')[s]]), s => rec.sport.type === s)
      + `<div class="duo"><div>${field(t('date'), 'sDate', rec.date, 'type="date"')}</div><div>${field(t('durationMin'), 'sMin', rec.durationMin, 'inputmode="numeric" maxlength="3"')}</div></div>`
      + field(t('km'), 'sKm', fmtNum(rec.sport.km), 'inputmode="decimal" maxlength="6"')
      + `<p class="lab">${esc(t('howHard'))}</p><div class="seg">${Object.entries(t('intensities')).map(([k, l]) => `<button type="button" aria-pressed="${rec.sport.intensity === k}" data-act="hard" data-v="${k}">${esc(l)}</button>`).join('')}</div>`
      + `<label class="lab" for="sNote">${esc(t('note'))}</label><textarea class="txt" id="sNote" maxlength="500" placeholder="${esc(t('sportNotePh'))}">${esc(rec.note)}</textarea>`,
    input: el => {
      if (el.id === 'sDate') rec.date = el.value; if (el.id === 'sNote') rec.note = el.value;
      if (el.id === 'sMin') { const v = parseNum(el.value); mark(el, v === undefined); if (v !== undefined) rec.durationMin = v; }
      if (el.id === 'sKm') { const v = parseNum(el.value, true); mark(el, v === undefined); if (v !== undefined) rec.sport.km = v || null; }
      touch();
    },
    acts: { type: v => { rec.sport.type = v; touch(); redraw(); }, hard: v => { rec.sport.intensity = v; touch(); redraw(); } },
    go: () => {
      if (invalid()) return dialogMsg(t('errValues'));
      if (!validDate(rec.date)) return dialogMsg(t('errDate'));
      if (!rec.durationMin) return dialogMsg(t('needMin'));
      return finish({ sessions: [{ ...rec, note: rec.note.trim(), createdAt: rec.createdAt || new Date().toISOString() }] }, F.isNew ? 'saved' : 'edited');
    },
  }),
  /* ----- Krafttraining nachträglich ändern ----- */
  session: rec => ({
    title: t('editWorkout'),
    html: () => field(t('name'), 'wName', rec.title, 'maxlength="40"')
      + `<div class="duo"><div>${field(t('date'), 'wDate', rec.date, 'type="date"')}</div><div>${field(t('durationMin'), 'wMin', rec.durationMin, 'inputmode="numeric" maxlength="3"')}</div></div>`
      + rec.exercises.map((e, k) => { const x = M.exercise(D, e.exerciseId); return `<div class="wex"><div class="thead"><h3>${esc(M.exName(x))}</h3>${small('rmEx', k, t('removeEx'), ICON.x)}</div>${e.sets.map((s, i) => setRow(x.type, s, k, i) + s.drops.map((d, j) => setRow(x.type, d, k, i, j)).join('')).join('')}${btn('+ ' + t('addSet'), 'plusSet', k, 'sm')}</div>`; }).join('')
      + btn('+ ' + t('addEx'), 'plus') + `<label class="lab" for="wNote">${esc(t('note'))}</label><textarea class="txt" id="wNote" maxlength="500">${esc(rec.note)}</textarea>`,
    input: el => {
      if (el.id === 'wName') rec.title = el.value; if (el.id === 'wDate') rec.date = el.value; if (el.id === 'wNote') rec.note = el.value;
      if (el.id === 'wMin') { const v = parseNum(el.value); mark(el, v === undefined); if (v !== undefined) rec.durationMin = v; }
      if (el.dataset.k) { const { e, s, d, k } = el.dataset, v = parseNum(el.value, k === 'weight'), set = rec.exercises[+e].sets[+s]; mark(el, v === undefined); if (v !== undefined) (d === '' ? set : set.drops[+d])[k] = v; }
      touch();
    },
    acts: {
      delSet: v => { const [e, s, d] = v.split('.'), x = rec.exercises[+e]; d === '' ? x.sets.splice(+s, 1) : x.sets[+s].drops.splice(+d, 1); touch(); redraw(); },
      rmEx: k => { rec.exercises.splice(+k, 1); touch(); redraw(); },
      plusSet: k => { const l = rec.exercises[+k].sets, o = l[l.length - 1] || { weight: null, reps: null, seconds: null }; l.push({ weight: o.weight, reps: o.reps, seconds: o.seconds, done: true, drops: [] }); touch(); redraw(); },
      plus: () => pick({ locationId: rec.locationId, done: id => { const x = M.exercise(D, id); rec.exercises.push({ exerciseId: id, targetLow: x.low, targetHigh: x.high, restSec: restDefault(), note: '', sets: [{ weight: x.fixedWeight, reps: null, seconds: null, done: true, drops: [] }] }); touch(); redraw(); } }),
    },
    go: () => {
      if (invalid()) return dialogMsg(t('errValues'));
      if (!validDate(rec.date)) return dialogMsg(t('errDate'));
      const exercises = rec.exercises.map(e => { const type = M.exercise(D, e.exerciseId).type; return { ...e, sets: e.sets.filter(s => type === 'zeit' ? s.seconds : s.reps).map(s => ({ ...s, done: true, drops: s.drops.filter(d => d.reps) })) }; }).filter(e => e.sets.length);
      if (!exercises.length) return dialogMsg(t('errNoSets'));
      return finish({ sessions: [{ ...rec, title: clean(rec.title), note: rec.note.trim(), exercises }] }, 'edited');
    },
  }),
};

/* ---------- Orte ---------- */
const gearText = l => l.equipment.map(e => t('equipment')[e]).join(', ') || t('bodyOnly');
export const places = () => dialog({ title: () => t('places'), html: () => M.locations(D).map(l => row('place', l.id, M.locName(l), gearText(l))).join('') + btn('+ ' + t('addPlace'), 'place', ''), acts: { place: id => placeForm(id) } });
function placeForm(id) {
  const old = id ? M.location(D, id) : null, x = old ? clone(old) : { id: uid(), name: '', equipment: [], active: true };
  let name = M.locName(x);
  dialog({ title: t(old ? 'editPlace' : 'addPlace'), form: true, back: t('cancel'), main: t('save'),
    html: () => field(t('name'), 'lName', name, 'maxlength="30"') + `<p class="lab">${esc(t('whatThere'))}</p>${pills('gear', EQUIPMENT.map(e => [e, t('equipment')[e]]), e => x.equipment.includes(e))}<p class="muted small">${esc(t(old ? 'placeKeep' : 'placeHint'))}</p>`
      + (old && M.locations(D).length > 1 ? btn(t('delPlace'), 'gone', '', 'danger block') : old ? `<p class="muted small">${esc(t('lastPlace'))}</p>` : ''),
    input: el => { name = el.value; },
    acts: {
      gear: (v, b) => { x.equipment = x.equipment.includes(v) ? x.equipment.filter(e => e !== v) : x.equipment.concat(v); b.setAttribute('aria-pressed', x.equipment.includes(v)); },
      gone: async () => { if (await act(() => store.commit({ locations: [{ ...old, active: false }] }), t('removed'))) closeDialog(); },
    },
    go: async () => {
      const n = clean(name); if (!n) return dialogMsg(t('errName'));
      const rec = { ...x, name: n === t('locNames')[x.id] ? '' : n };
      if (await act(() => store.commit({ locations: [rec], templates: old ? [] : neutralTemplates(x.id, x.equipment, uid) }), t('saved'))) closeDialog();
    } });
}

