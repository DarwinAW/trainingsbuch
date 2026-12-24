// Auswertung und Vorschläge. Rechnet nur, zeichnet und speichert nichts.
import { today, daysBetween, addDays, weekStart, isoDay, norm } from './util.js';
import { t, lang, fmtNum, fmtDate } from './i18n.js';
import { BUILTIN, SLOTS, GROUPS } from './catalog.js';

/* ---------- Übungen, Vorlagen, Orte ---------- */
const memo = { src: null, map: null };
function exercises(D) {
  if (memo.src !== D.exercises) { memo.src = D.exercises; memo.map = new Map(BUILTIN.map(b => [b.id, b])); for (const x of D.exercises) memo.map.set(x.id, { ...memo.map.get(x.id), ...x }); }
  return memo.map;
}
export const exercise = (D, id) => exercises(D).get(id) || { id, name: id, group: 'ruecken', group2: null, type: 'kg', step: 2.5, low: 8, high: 12, fixedWeight: null, equipment: [], active: false };
export const exName = x => x.name || (x.names && x.names[lang()]) || x.id;
export const activeExercises = D => [...exercises(D).values()].filter(x => x.active);
export const locations = D => D.locations.filter(l => l.active);
export const location = (D, id) => D.locations.find(l => l.id === id);
export const locName = l => !l ? '' : l.name || t('locNames')[l.id] || '';
export const templates = (D, locationId) => D.templates.filter(x => x.active && x.locationId === locationId);
export const tplName = x => x.name || (x.addon ? t('absBlock') : t('slots')[x.slot] || t('template'));
export const usable = (x, l) => !l || x.equipment.every(q => l.equipment.includes(q));

/* ---------- Trainings ---------- */
const newest = (a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.start || a.createdAt) < (b.start || b.createdAt) ? 1 : -1;
export const live = D => D.sessions.filter(s => !s.deletedAt).sort(newest);
export const strength = D => live(D).filter(s => s.kind === 'kraft');
export const sesTitle = s => s.kind === 'sport' ? t('sports')[s.sport.type] || t('sport') : s.title || t('workout');
export const doneSets = e => e.sets.filter(s => s.done);
export const countSets = s => s.exercises.reduce((n, e) => n + doneSets(e).length, 0);
export function volume(D, s) {
  let v = 0;
  for (const e of s.exercises) if (exercise(D, e.exerciseId).type === 'kg') for (const x of doneSets(e)) { v += (x.weight || 0) * (x.reps || 0); for (const d of x.drops) v += (d.weight || 0) * (d.reps || 0); }
  return v;
}
// Frühere Einträge einer Übung, neueste zuerst. before: nur Trainings vor diesem.
export function history(D, exerciseId, before) {
  let list = strength(D); if (before) { const i = list.findIndex(s => s.id === before); list = i < 0 ? list : list.slice(i + 1); }
  const out = [];
  for (const s of list) for (const e of s.exercises) if (e.exerciseId === exerciseId) { const sets = doneSets(e); if (sets.length) out.push({ date: s.date, sessionId: s.id, sets }); }
  return out;
}

/* ---------- Sätze als Text ---------- */
export function setText(type, s) {
  if (type === 'zeit') return `${fmtNum(s.seconds)} ${t('sec')}`;
  const w = type === 'koerpergewicht' ? (s.weight ? '+' + fmtNum(s.weight) + ' × ' : '') : fmtNum(s.weight) + ' × ';
  return w + fmtNum(s.reps) + (s.drops || []).map(d => ` ↘ ${fmtNum(d.weight)} × ${fmtNum(d.reps)}`).join('');
}
export const setsText = (type, sets) => sets.map(s => setText(type, s)).join(' · ');

/* ---------- Bestwerte ---------- */
export const oneRep = (w, r) => w > 0 && r > 0 ? w * (1 + Math.min(r, 15) / 30) : 0;      // geschätztes Maximum
export function best(list) {
  const b = { max: 0, weight: 0, reps: 0, seconds: 0 };
  for (const h of list) for (const s of h.sets) {
    b.max = Math.max(b.max, oneRep(s.weight, s.reps)); b.weight = Math.max(b.weight, s.weight || 0);
    if (!s.weight) b.reps = Math.max(b.reps, s.reps || 0); b.seconds = Math.max(b.seconds, s.seconds || 0);
  }
  return b;
}
export function isRecord(type, s, b) {
  if (type === 'kg') return b.max > 0 && oneRep(s.weight, s.reps) > b.max + .01;
  if (type === 'zeit') return b.seconds > 0 && (s.seconds || 0) > b.seconds;
  if (s.weight) return b.max > 0 && oneRep(s.weight, s.reps) > b.max + .01;
  return b.reps > 0 && (s.reps || 0) > b.reps;
}
// Je Übung der beste neue Rekord eines Trainings
export function records(D, s) {
  const out = [];
  for (const e of s.exercises) {
    const type = exercise(D, e.exerciseId).type, b = best(history(D, e.exerciseId, s.id)), hits = doneSets(e).filter(x => isRecord(type, x, b));
    if (hits.length) { const val = x => type === 'zeit' ? x.seconds : x.weight ? oneRep(x.weight, x.reps) : x.reps; out.push({ exerciseId: e.exerciseId, text: setText(type, { ...hits.reduce((a, x) => val(x) > val(a) ? x : a), drops: [] }) }); }
  }
  return out;
}

/* ---------- Vorschlag Satz für Satz ---------- */
// Jeder Satz beginnt mit den Werten desselben Satzes vom letzten Mal. Gesteigert werden nur die schweren Sätze
// (das höchste Gewicht), leichtere bleiben, wie sie waren.
export function suggest(x, item, last, loc) {
  const { low, high } = item, zeit = x.type === 'zeit', bw = x.type === 'koerpergewicht', fix = x.type === 'kg' && x.fixedWeight ? x.fixedWeight : null;
  const make = (weight, reps, seconds) => ({ weight, reps, seconds, done: false, drops: [] });
  const fill = (list, hint) => ({ sets: Array.from({ length: item.sets }, (_, i) => ({ ...list[Math.min(i, list.length - 1)], drops: [] })), hint });
  if (!last) return fill([make(fix, zeit ? null : low, zeit ? low : null)], null);
  const S = last.sets, pause = daysBetween(last.date, today()) > 28;
  if (zeit) return fill(S.map(s => make(null, null, pause ? low : (s.seconds || low) + x.step)), pause ? { k: 'pause' } : { k: 'sec', v: x.step });
  // Ohne Geräte oder Langhantel gibt es kein Zusatzgewicht: dann langsamer statt schwerer
  const noExtra = !!fix || bw && !!loc && !['maschine', 'langhantel'].some(q => loc.equipment.includes(q));
  const W = s => bw && noExtra ? null : s.weight || fix, top = Math.max(...S.map(s => W(s) || 0)), heavy = s => (W(s) || 0) === top;
  const full = S.filter(heavy).every(s => (s.reps || 0) >= high), floor = v => Math.max(x.step, Math.floor(v / x.step + 1e-9) * x.step);
  if (pause) {
    if (fix) return fill(S.map(s => make(W(s), low, null)), { k: 'pause' });
    if (bw) return fill(S.map(s => make(W(s), Math.max(1, Math.round((s.reps || low) * .75)), null)), { k: 'pause' });
    return fill(S.map(s => make(W(s) ? floor(W(s) * .9) : null, heavy(s) ? low : s.reps, null)), { k: 'pause10' });
  }
  if (full && noExtra) return fill(S.map(s => make(W(s), s.reps, null)), { k: 'slow' });
  if (full && (bw || top > 0)) return fill(S.map(s => heavy(s) ? make(Math.round((top + x.step) * 100) / 100, low, null) : make(W(s), s.reps, null)), { k: 'kg', v: x.step });
  return fill(S.map(s => make(W(s), heavy(s) ? Math.max(s.reps || 0, Math.min(high, (s.reps || low - 1) + 1)) : s.reps, null)), { k: 'rep' });
}

/* ---------- Nächstes Training ---------- */
const slotOf = (D, s) => { const x = D.templates.find(y => y.id === s.templateId); return x ? x.slot : null; };
// Push, Pull oder Beine: was am längsten her ist
export function nextTemplate(D, locationId) {
  const mine = templates(D, locationId).filter(x => !x.addon), done = strength(D), age = slot => { const i = done.findIndex(s => slotOf(D, s) === slot); return i < 0 ? Infinity : i; };
  const order = SLOTS.slice().sort((a, b) => { const p = age(a), q = age(b); return p === q ? 0 : q > p ? 1 : -1; });
  for (const slot of order) { const x = mine.find(y => y.slot === slot); if (x) return x; }
  return mine[0] || null;
}
export const lastLocation = D => { const s = strength(D).find(x => location(D, x.locationId) && location(D, x.locationId).active); return s ? s.locationId : (locations(D)[0] || {}).id; };
export const minutes = items => Math.max(5, Math.round(items.reduce((n, i) => n + 60 + i.sets * (40 + i.restSec), 300) / 300) * 5);
export const absTemplate = (D, locationId) => D.templates.find(x => x.active && x.addon && x.locationId === locationId && x.items.length);
export const hasAbs = (D, s) => s.exercises.some(e => exercise(D, e.exerciseId).group === 'bauch');

/* ---------- Woche ---------- */
export function week(D, offset) {
  const from = addDays(weekStart(new Date()), 7 * offset), a = isoDay(from), b = isoDay(addDays(from, 7));
  const list = live(D).filter(s => s.date >= a && s.date < b), groups = Object.fromEntries(GROUPS.map(g => [g, 0]));
  const w = { from, to: addDays(from, 6), list, groups, strength: 0, sport: 0, sportMin: 0, sets: 0, volume: 0 };
  for (const s of list) {
    if (s.kind === 'sport') { w.sport++; w.sportMin += s.durationMin || 0; continue; }
    w.strength++; w.sets += countSets(s); w.volume += volume(D, s);
    for (const e of s.exercises) { const x = exercise(D, e.exerciseId), n = doneSets(e).length; if (x.group in groups) groups[x.group] += n; if (x.group2 in groups) groups[x.group2] += n / 2; }
  }
  return w;
}
export const weekRecords = (D, w) => w.list.filter(s => s.kind === 'kraft').reverse().flatMap(s => records(D, s));
export function streak(D, goal) {
  const counts = new Map(); for (const s of strength(D)) { const k = isoDay(weekStart(new Date(s.date + 'T12:00:00'))); counts.set(k, (counts.get(k) || 0) + 1); }
  const now = weekStart(new Date()), hit = i => (counts.get(isoDay(addDays(now, -7 * i))) || 0) >= goal;
  let n = hit(0) ? 1 : 0; for (let i = 1; hit(i); i++) n++;
  return n;
}
export function usedExercises(D) {
  const n = new Map(); for (const s of strength(D)) for (const e of s.exercises) if (doneSets(e).length && !n.has(e.exerciseId)) n.set(e.exerciseId, s.date);
  return [...n].map(([id, date]) => ({ id, date }));                         // zuletzt gemachte zuerst
}

/* ---------- Text-Export ---------- */
export function exportText(D) {
  return live(D).reverse().map(s => {
    const min = s.durationMin ? ` (${t('minutes', s.durationMin)})` : '', note = s.note ? `\n  ${t('note')}: ${s.note}` : '';
    if (s.kind === 'sport') return `${fmtDate(s.date)}: ${sesTitle(s)}${min}${s.sport.km ? `, ${fmtNum(s.sport.km)} km` : ''}${s.sport.intensity ? `, ${t('intensities')[s.sport.intensity]}` : ''}${note}`;
    const l = location(D, s.locationId);
    return `${fmtDate(s.date)}: ${sesTitle(s)}${l ? `, ${locName(l)}` : ''}${min}\n` + s.exercises.map(e => { const x = exercise(D, e.exerciseId); return `  ${exName(x)}: ${setsText(x.type, doneSets(e))}${e.note ? ` (${e.note})` : ''}`; }).join('\n') + note;
  }).join('\n\n');
}

/* ---------- Sicherung mit vorhandenen Daten zusammenführen: der neuere Stand gilt ---------- */
export function mergeData(D, F, now) {
  const out = {}, have = new Set(live(D).map(s => s.id)); let same = 0, added = 0;
  for (const k of ['sessions', 'exercises', 'templates', 'locations']) {
    const m = new Map(D[k].map(x => [x.id, x]));
    for (const f of F[k]) {
      const mine = m.get(f.id);
      if (!mine) m.set(f.id, f);
      else if (k === 'sessions' && mine.deletedAt && !f.deletedAt) m.set(f.id, { ...f, updatedAt: now });       // hier gelöscht, in der Sicherung noch da
      else if (f.updatedAt > mine.updatedAt && !(k === 'sessions' && f.deletedAt)) m.set(f.id, f);
    }
    out[k] = [...m.values()];
  }
  for (const s of F.sessions) if (!s.deletedAt) have.has(s.id) ? same++ : added++;
  // Gleichnamige Orte nicht doppelt zeigen: der Ort aus der Datei gilt, wenn der eigene noch nie benutzt wurde
  const used = new Set(D.sessions.map(s => s.locationId)), theirs = F.locations.filter(l => l.active);
  out.locations = out.locations.map(l => l.active && !used.has(l.id) && !F.locations.some(f => f.id === l.id) && theirs.some(f => norm(locName(f)) === norm(locName(l))) ? { ...l, active: false, updatedAt: now } : l);
  return { ...out, added, same };
}

/* ---------- Gerät zum ersten Mal mit dem Konto verbinden ---------- */
// L = dieses Gerät, R = Konto. Der jüngere Stand gilt, auch bei Gelöschtem. Orte und Vorlagen, die die App beim ersten Start
// von selbst angelegt hat und die nie benutzt wurden, treten zurück, damit nichts doppelt dasteht.
export function joinFirst(L, R, now, newer) {
  const KINDS = ['sessions', 'exercises', 'templates', 'locations'], out = {}, there = {}, ids = { exercises: new Map(), templates: new Map(), locations: new Map() };
  const used = new Set(live(L).map(s => s.locationId)), usedTpl = new Set(live(L).map(s => s.templateId)), full = R.locations.some(l => l.active);
  const idle = (k, x) => full && (k === 'locations' ? !used.has(x.id) : k === 'templates' && !usedTpl.has(x.id) && !x.name && !used.has(x.locationId));
  for (const k of KINDS) {
    there[k] = new Map(R[k].map(x => [x.id, x])); out[k] = new Map(there[k]);
    for (const x of L[k]) { const r = there[k].get(x.id); if (!r || !idle(k, x) && newer(x, r) < 0) out[k].set(x.id, x); }
  }
  const only = k => L[k].filter(x => !there[k].has(x.id)), drop = (k, x, twin) => { out[k].delete(x.id); if (twin) ids[k].set(x.id, twin.id); };
  for (const x of only('exercises')) { const y = x.name && R.exercises.find(o => o.active && o.name && norm(o.name) === norm(x.name)); if (y) drop('exercises', x, y); }
  for (const x of only('locations')) { const y = R.locations.find(o => o.active && norm(locName(o)) === norm(locName(x))); if (y) drop('locations', x, y); }
  const place = id => ids.locations.get(id) || id;
  for (const x of only('templates')) {
    const y = R.templates.find(o => o.active && o.locationId === place(x.locationId) && norm(o.name) === norm(x.name) && o.slot === x.slot && o.addon === x.addon);
    if (y || idle('templates', x)) drop('templates', x, y);
  }
  for (const x of only('locations')) if (out.locations.has(x.id) && !x.name && idle('locations', x) && ![...out.templates.values()].some(o => o.locationId === x.id)) drop('locations', x);
  const ref = (k, id) => ids[k].get(id) || id, put = (k, x, y) => { if (JSON.stringify(x) !== JSON.stringify(y)) out[k].set(x.id, { ...y, updatedAt: now }); };
  for (const x of [...out.templates.values()]) put('templates', x, { ...x, locationId: place(x.locationId), items: x.items.map(i => ({ ...i, exerciseId: ref('exercises', i.exerciseId) })) });
  for (const x of [...out.sessions.values()]) put('sessions', x, { ...x, locationId: place(x.locationId), templateId: ref('templates', x.templateId), exercises: x.exercises.map(e => ({ ...e, exerciseId: ref('exercises', e.exerciseId) })) });
  const dirty = {}; for (const k of KINDS) for (const x of out[k].values()) if (there[k].get(x.id) !== x) dirty[k + ':' + x.id] = x.updatedAt;
  // Wochenziel und Pause: Ein Gerät ohne Trainings übernimmt sie vom Konto
  const mine = R.prefs && (!live(L).length || !L.prefs.updatedAt || newer(L.prefs, R.prefs) >= 0) ? null : { ...L.prefs, updatedAt: L.prefs.updatedAt || now };
  if (mine) dirty['settings:prefs'] = mine.updatedAt;
  return { ...Object.fromEntries(KINDS.map(k => [k, [...out[k].values()]])), prefs: mine || R.prefs, dirty };
}
