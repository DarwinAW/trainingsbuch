// Sicherung: Datei erstellen und prüfen.
import * as store from './store.js';
import { today, isoDay } from './util.js';
import { t, fmtDate } from './i18n.js';
import { EQUIPMENT, GROUPS, SPORTS, SLOTS, BUILTIN } from './catalog.js';
import { shareFile, say } from './ui.js';
import { live } from './model.js';

export const FORMAT = 1, KEEP = ['weeklyGoal', 'restSec'];
export function make() {
  const o = { app: 'Trainingsbuch', format: FORMAT, exportedAt: new Date().toISOString(), settings: {} };
  for (const k of KEEP) if (store.data.settings[k] !== undefined) o.settings[k] = store.data.settings[k];
  for (const k of store.DATA) o[k] = store.data[k];
  return JSON.stringify(o, null, 1);
}
const str = x => typeof x === 'string' ? x : '', time = x => typeof x === 'string' && !isNaN(Date.parse(x)) ? x : null, num = x => typeof x === 'number' && isFinite(x) && x >= 0 ? x : null, one = (x, list) => list.includes(x) ? x : null, arr = x => Array.isArray(x) ? x : [];
// Prüft eine Datei und liefert saubere Datensätze oder wirft einen Fehler
export function parse(text) {
  const bad = () => { throw Object.assign(new Error('format'), { code: 'format' }); };
  let o; try { o = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { bad(); }
  if (!o || o.app !== 'Trainingsbuch' || o.format !== FORMAT || !store.DATA.every(k => Array.isArray(o[k]))) bad();
  const now = new Date().toISOString(), check = l => { if (l.some(x => !x || !str(x.id)) || new Set(l.map(x => x.id)).size !== l.length) bad(); return l; };
  const gear = l => EQUIPMENT.filter(e => arr(l).includes(e)), set = s => ({ weight: num(s.weight), reps: num(s.reps), seconds: num(s.seconds), done: s.done !== false, drops: arr(s.drops).map(d => ({ weight: num(d.weight), reps: num(d.reps) })) });
  const exercises = check(o.exercises).map(x => ({ id: x.id, builtIn: BUILTIN.some(b => b.id === x.id), name: str(x.name) || null, group: one(x.group, GROUPS) || bad(), group2: one(x.group2, GROUPS), type: one(x.type, ['kg', 'koerpergewicht', 'zeit']) || bad(), step: num(x.step) || 2.5, low: num(x.low) || 8, high: num(x.high) || 12, fixedWeight: num(x.fixedWeight) || null, equipment: gear(x.equipment), active: x.active !== false, updatedAt: time(x.updatedAt) || now }));
  const locations = check(o.locations).map(l => ({ id: l.id, name: str(l.name), equipment: gear(l.equipment), active: l.active !== false, updatedAt: time(l.updatedAt) || now }));
  const known = new Set([...BUILTIN, ...exercises].map(x => x.id)), ref = id => known.has(id) ? id : bad();
  const templates = check(o.templates).map(x => ({ id: x.id, name: str(x.name), slot: one(x.slot, SLOTS), locationId: str(x.locationId), addon: !!x.addon, items: arr(x.items).map(i => ({ exerciseId: ref(i.exerciseId), sets: num(i.sets) || 3, low: num(i.low) || 8, high: num(i.high) || 12, restSec: num(i.restSec) || 90 })), active: x.active !== false, updatedAt: time(x.updatedAt) || now }));
  const sessions = check(o.sessions).map(s => {
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s.date) || !['kraft', 'sport'].includes(s.kind)) bad();
    const sport = s.kind === 'sport' ? { type: one(s.sport && s.sport.type, SPORTS) || 'sonstiges', km: num(s.sport && s.sport.km), intensity: one(s.sport && s.sport.intensity, ['locker', 'mittel', 'hart']) || 'mittel' } : null;
    return { id: s.id, kind: s.kind, date: s.date, start: time(s.start), end: time(s.end), durationMin: num(s.durationMin), title: str(s.title), templateId: str(s.templateId) || null, locationId: str(s.locationId) || null, short: !!s.short,
      exercises: sport ? [] : arr(s.exercises).map(e => ({ exerciseId: ref(e.exerciseId), targetLow: num(e.targetLow), targetHigh: num(e.targetHigh), restSec: num(e.restSec), note: str(e.note), sets: arr(e.sets).map(set) })),
      sport, note: str(s.note), createdAt: time(s.createdAt) || now, updatedAt: time(s.updatedAt) || now, deletedAt: time(s.deletedAt) };
  });
  const settings = {}; for (const k of KEEP) if (o.settings && num(o.settings[k])) settings[k] = o.settings[k];
  return { sessions, exercises, templates, locations, settings, exportedAt: time(o.exportedAt) };
}
export async function share() {
  // Chrome auf Android teilt keine .json-Dateien, wohl aber .txt mit demselben Inhalt.
  const android = /Android/i.test(navigator.userAgent), json = make();
  const r = await shareFile(new Blob([json], { type: android ? 'text/plain' : 'application/json' }), `trainingsbuch-sicherung-${today()}.${android ? 'txt' : 'json'}`, 'Trainingsbuch');
  if (r === 'cancelled') return false;
  await store.setSettings({ lastBackup: new Date().toISOString() });
  say(t(r === 'saved' ? 'backupSaved' : 'backupShared'));
  return true;
}
const days = (a, b) => Math.floor((b - new Date(a)) / 864e5);
// Erinnerung nach 7 Tagen, wenn es seither neue Einträge gibt
export function reminder() {
  const l = store.data.settings.lastBackup, list = live(store.data), now = Date.now(); if (!list.length) return '';
  if (!l) return days(list.reduce((m, e) => e.createdAt < m ? e.createdAt : m, list[0].createdAt), now) >= 7 ? t('backupNever') : '';
  return days(l, now) >= 7 && list.some(e => e.createdAt > l) ? t('backupAge', days(l, now)) : '';
}
export function lastText() {
  const l = store.data.settings.lastBackup;
  return l ? t('backupLast', fmtDate(isoDay(new Date(l)))) : t('backupNever');
}
