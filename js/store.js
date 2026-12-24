// Einziger Zugang zum Speicher am Gerät. Die Oberfläche greift nie direkt auf die Datenbank zu.
// Baustein aus dem Filmtagebuch.
import { BUILTIN } from './catalog.js';
const DB_NAME = 'trainingsbuch', DB_VERSION = 1, DRAFT_KEY = DB_NAME + '-entwurf-', STAMP_KEY = DB_NAME + '-stand', WAIT_MS = 8000;
export const DATA = ['sessions', 'exercises', 'templates', 'locations'];
const STORES = [...DATA, 'settings'];

export const data = { sessions: [], exercises: [], templates: [], locations: [], settings: {} };
let db = null, opening = null;
const fail = (code, e) => Object.assign(new Error((e && e.message) || code), { code });

function open() {
  if (db) return Promise.resolve(db);
  if (opening) return opening;
  opening = new Promise((res, rej) => {
    if (!('indexedDB' in self)) return rej(fail('NoIndexedDB'));
    const timer = setTimeout(() => rej(fail('Timeout')), WAIT_MS);
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      for (const s of DATA) r.result.createObjectStore(s, { keyPath: 'id' });
      r.result.createObjectStore('settings', { keyPath: 'key' }).put({ key: 'schemaVersion', value: DB_VERSION });
      r.result.createObjectStore('draft', { keyPath: 'key' });
    };
    r.onerror = () => { clearTimeout(timer); rej(fail((r.error && r.error.name) || 'Open', r.error)); };
    r.onsuccess = () => {
      clearTimeout(timer);
      db = r.result;
      db.onclose = () => { db = null; };                       // vom System geschlossen: beim nächsten Zugriff neu öffnen
      db.onversionchange = () => { db.close(); db = null; };
      res(db);
    };
  });
  const done = () => { opening = null; };
  opening.then(done, done);
  return opening;
}

// Führt fn in einem Vorgang aus und meldet erst Erfolg, wenn er wirklich abgeschlossen ist.
async function run(stores, mode, fn, again) {
  const d = await open();
  try {
    return await new Promise((res, rej) => {
      let out, tx;
      try { tx = d.transaction(stores, mode, { durability: 'strict' }); }
      catch (e) { return rej(fail(e.name, e)); }
      const timer = setTimeout(() => { try { tx.abort(); } catch (e) { /* schon beendet */ } rej(fail('Timeout')); }, WAIT_MS);
      tx.oncomplete = () => { clearTimeout(timer); res(out); };
      tx.onabort = () => { clearTimeout(timer); rej(fail((tx.error && tx.error.name) || 'Abort', tx.error)); };
      try { out = fn(tx); } catch (e) { try { tx.abort(); } catch (x) { /* schon beendet */ } clearTimeout(timer); rej(fail(e.name, e)); }
    });
  } catch (e) {
    // Verbindung verloren (kommt am iPhone nach langem Hintergrund vor): einmal neu öffnen und wiederholen.
    if (!again && ['InvalidStateError', 'UnknownError', 'Timeout'].includes(e.code)) {
      try { d.close(); } catch (x) { /* schon zu */ }
      db = null;
      return run(stores, mode, fn, true);
    }
    throw e;
  }
}

// Marke für andere offene Fenster: Hat sich der Bestand geändert, laden sie ihn beim Zurückkehren neu.
let stamp = null, onWrite = () => {};
export const onCommit = fn => { onWrite = fn; };
const readStamp = () => { try { return localStorage.getItem(STAMP_KEY); } catch (e) { return stamp; } };
function mark() { stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); try { localStorage.setItem(STAMP_KEY, stamp); } catch (e) { /* egal */ } }

export async function load() {
  const s0 = readStamp();
  const got = await run(STORES, 'readonly', tx => {
    const o = {};
    for (const s of STORES) tx.objectStore(s).getAll().onsuccess = e => { o[s] = e.target.result; };
    return o;
  });
  for (const s of DATA) data[s] = got[s];
  data.settings = Object.fromEntries(got.settings.map(x => [x.key, x.value]));
  stamp = s0;
}

// Inhalt in fester Reihenfolge, zum Vergleichen
const flat = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [c]) => a < c ? -1 : 1)) : v);
// Für den Abgleich: Eine Änderung ist immer jünger als der Stand davor, auch wenn die Uhr eines Geräts falsch geht.
const later = (now, old) => old && old.updatedAt >= now ? new Date(Date.parse(old.updatedAt) + 1).toISOString() : now;
export const keyOf = (kind, id) => kind + ':' + id;
// Merkt im selben Vorgang vor, was noch hochgeladen werden muss (nur wenn ein Gerät angemeldet ist)
function queue(tx, list) {
  const o = tx.objectStore('settings');
  o.get('sync').onsuccess = e => {
    if (!e.target.result) return;
    o.get('dirty').onsuccess = x => { const d = (x.target.result || {}).value || {}; for (const [k, at] of list) d[k] = at; o.put({ key: 'dirty', value: d }); };
  };
}


// Werte setzen, undefined löscht. Wochenziel und Pause gelten auf allen Geräten, alles andere nur hier.
const SHARED = ['weeklyGoal', 'restSec'], PREFS = 'settings:prefs';
export async function setSettings(o) {
  const shared = SHARED.some(k => k in o); if (shared) o = { ...o, prefsAt: later(new Date().toISOString(), { updatedAt: data.settings.prefsAt || '' }) };
  await setQuiet(o, shared ? [[PREFS, o.prefsAt]] : null); mark(); if (shared) onWrite();
}
export async function setQuiet(o, dirty) {
  await run(['settings'], 'readwrite', tx => { const s = tx.objectStore('settings'); for (const key in o) o[key] === undefined ? s.delete(key) : s.put({ key, value: o[key] }); if (dirty) queue(tx, dirty); });
  for (const key in o) if (o[key] === undefined) delete data.settings[key]; else data.settings[key] = o[key];
}
export const prefsOf = () => ({ id: 'prefs', ...Object.fromEntries(SHARED.filter(k => data.settings[k] !== undefined).map(k => [k, data.settings[k]])), updatedAt: data.settings.prefsAt || '' });
export const prefsTo = p => p ? { ...Object.fromEntries(SHARED.filter(k => p[k] > 0).map(k => [k, p[k]])), prefsAt: p.updatedAt } : {};

// So sieht ein Datensatz aus, wenn es ihn nicht mehr geben soll: Trainings gelöscht, anderes ausgeblendet, eingebaute Übungen wie ausgeliefert
function gone(s, x, now) {
  if (s === 'sessions') return { ...x, deletedAt: now };
  const b = s === 'exercises' && BUILTIN.find(y => y.id === x.id); if (!b) return { ...x, active: false };
  const { names, ...o } = b; return o;
}

// Schreibt geänderte Datensätze in einem Vorgang, ganz oder gar nicht. Ergebnis ist eine Funktion, die alles rückgängig macht.
// Mit drop verschwindet der Entwurf im selben Vorgang, also erst, wenn das Fertige sicher gespeichert ist.
export async function commit(change, drop) {
  const now = new Date().toISOString(), next = {}, undo = {};
  for (const s of DATA) {
    next[s] = (change[s] || []).map(x => ({ ...x, updatedAt: later(now, data[s].find(o => o.id === x.id)) }));
    undo[s] = next[s].map(x => data[s].find(o => o.id === x.id) || gone(s, x, now));
  }
  const used = DATA.filter(s => next[s].length);
  if (!used.length) return async () => {};
  await run([...used, 'settings', ...(drop ? ['draft'] : [])], 'readwrite', tx => {
    for (const s of used) next[s].forEach(x => tx.objectStore(s).put(x));
    queue(tx, used.flatMap(s => next[s].map(x => [keyOf(s, x.id), x.updatedAt])));
    if (drop) tx.objectStore('draft').delete(drop);
  });
  for (const s of used) {
    const m = new Map(next[s].map(x => [x.id, x]));
    data[s] = data[s].map(o => { const n = m.get(o.id); m.delete(o.id); return n || o; }).concat([...m.values()]);
  }
  mark(); if (drop) bury(drop); onWrite();
  return () => commit(undo);
}

// Ersetzt den ganzen Bestand (Sicherung einspielen), ebenfalls ganz oder gar nicht.
export async function replaceAll(d, settings = {}) {
  if (data.settings.sync) return replaceSynced(d, settings);
  const before = Object.fromEntries(DATA.map(s => [s, data[s]])), old = Object.fromEntries(Object.keys(settings).map(k => [k, data.settings[k]]));
  await run(STORES, 'readwrite', tx => {
    for (const s of DATA) { const o = tx.objectStore(s); o.clear(); d[s].forEach(x => o.put(x)); }
    for (const key in settings) settings[key] === undefined ? tx.objectStore('settings').delete(key) : tx.objectStore('settings').put({ key, value: settings[key] });
  });
  for (const s of DATA) data[s] = d[s];
  Object.assign(data.settings, settings); mark();
  return () => replaceAll(before, old);
}
// Mit Konto: nur die Unterschiede schreiben und Fehlendes als gelöscht vermerken, sonst käme es vom anderen Gerät zurück.
async function replaceSynced(d, settings) {
  const change = {}, now = new Date().toISOString(), text = x => flat({ ...x, updatedAt: 0 }), old = Object.fromEntries(Object.keys(settings).map(k => [k, data.settings[k]]));
  for (const s of DATA) {
    const mine = new Map(data[s].map(x => [x.id, x])), theirs = new Set(d[s].map(x => x.id));
    change[s] = d[s].filter(x => !mine.has(x.id) || text(mine.get(x.id)) !== text(x))
      .concat(data[s].filter(x => !theirs.has(x.id) && !(s === 'sessions' && x.deletedAt)).map(x => gone(s, x, now)).filter(x => text(mine.get(x.id)) !== text(x)));
  }
  const undo = await commit(change); if (Object.keys(settings).length) await setSettings(settings);
  return async () => { await undo(); if (Object.keys(old).length) await setSettings(old); };
}

// ---------- Abgleich mit dem Konto ----------
// Erstes Verbinden: zusammengeführten Bestand und Kontodaten gemeinsam schreiben
export async function connect(d, settings) {
  await run(STORES, 'readwrite', tx => {
    for (const s of DATA) { const o = tx.objectStore(s); o.clear(); d[s].forEach(x => o.put(x)); }
    for (const key in settings) tx.objectStore('settings').put({ key, value: settings[key] });
  });
  for (const s of DATA) data[s] = d[s];
  Object.assign(data.settings, settings); mark();
}
// Übernimmt Datensätze aus dem Konto: der jüngere Stand gilt. Ist der eigene jünger, wird er noch einmal hochgeladen.
export async function applyRemote(list, cursor) {
  const o = await run(STORES, 'readwrite', tx => {
    const res = { n: 0 }, mine = [], set = tx.objectStore('settings');
    set.put({ key: 'cursor', value: cursor });
    let open = list.length;
    const now = prefsOf();
    for (const { kind, rec } of list) tx.objectStore(kind).get(kind === 'settings' ? 'prefsAt' : rec.id).onsuccess = e => {
      const old = kind === 'settings' ? e.target.result && now : e.target.result, w = old ? newer(old, rec) : 1;
      if (w > 0) { if (kind === 'settings') { const p = prefsTo(rec); for (const key in p) set.put({ key, value: p[key] }); } else tx.objectStore(kind).put(rec); res.n++; } else if (w < 0) mine.push([keyOf(kind, rec.id), old.updatedAt]);
      if (!--open && mine.length) queue(tx, mine);
    };
    return res;
  });
  data.settings.cursor = cursor;
  if (o.n) { await load(); mark(); }
  return o.n;
}
// > 0: der andere Stand gilt, < 0: der eigene, 0: gleich. Bei gleicher Zeit entscheidet der Inhalt, damit alle Geräte dasselbe wählen.
export function newer(mine, other) {
  if (mine.updatedAt !== other.updatedAt) return other.updatedAt > mine.updatedAt ? 1 : -1;
  const a = flat(mine), b = flat(other); return a === b ? 0 : b > a ? 1 : -1;
}
// Alles, was noch hochgeladen werden muss
export async function waiting() {
  const o = await run(STORES, 'readonly', tx => {
    const x = { list: [] };
    tx.objectStore('settings').get('dirty').onsuccess = e => {
      for (const key in (e.target.result || {}).value || {}) { const i = key.indexOf(':'), kind = key.slice(0, i); if (key === PREFS) x.list.push({ key, rec: prefsOf() }); else if (DATA.includes(kind)) tx.objectStore(kind).get(key.slice(i + 1)).onsuccess = r => { if (r.target.result) x.list.push({ key, rec: r.target.result }); }; }
    };
    return x;
  });
  return o.list;
}
// Hochgeladen: nur streichen, wenn sich seither nichts geändert hat
export async function sent(list) {
  await run(['settings'], 'readwrite', tx => {
    const s = tx.objectStore('settings');
    s.get('dirty').onsuccess = e => { const d = (e.target.result || {}).value || {}; for (const x of list) if (d[x.key] === x.rec.updatedAt) delete d[x.key]; s.put({ key: 'dirty', value: d }); };
  });
}


// ---------- Entwürfe: 'training' (laufendes Training) und 'form' (offenes Eingabeblatt) ----------
// Doppelt gesichert: localStorage schreibt sofort (auch wenn das Handy die App gleich danach beendet),
// die Datenbank dient als zweite Kopie. Beim Laden gilt die neuere.
const rev = { training: 0, form: 0 };
const nextRev = k => rev[k] = Math.max(rev[k] + 1, Date.now());
const quick = k => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY + k) || 'null'); } catch (e) { return null; } };
// Sofort als gelöscht vermerken: Die zweite Kopie braucht einen Moment und darf bis dahin nicht zurückkommen.
function bury(k) { try { localStorage.setItem(DRAFT_KEY + k, JSON.stringify({ key: k, rev: nextRev(k), d: null })); } catch (e) { /* wird über die ID als erledigt erkannt */ } }

export async function saveDraft(k, d) {
  const rec = { key: k, rev: nextRev(k), d: structuredClone(d) };
  let ok = false;
  try { localStorage.setItem(DRAFT_KEY + k, JSON.stringify(rec)); ok = true; } catch (e) { /* zweite Kopie versuchen */ }
  try { await run(['draft'], 'readwrite', tx => { tx.objectStore('draft').put(rec); }); ok = true; } catch (e) { /* unten gemeldet */ }
  return ok;
}
// done entscheidet, ob ein Entwurf schon gespeichert ist
export async function loadDraft(k, done) {
  const a = quick(k); let b = null;
  try {
    const o = await run(['draft'], 'readonly', tx => { const x = {}; tx.objectStore('draft').get(k).onsuccess = e => { x.r = e.target.result; }; return x; });
    b = o.r || null;
  } catch (e) { /* nur die erste Kopie */ }
  const r = a && b ? (a.rev >= b.rev ? a : b) : a || b;
  if (r) rev[k] = Math.max(rev[k], r.rev);
  if (!r || !r.d) return null;
  if (done(r.d)) { await clearDraft(k); return null; }
  return r.d;
}
export async function clearDraft(k) {
  bury(k);
  try { await run(['draft'], 'readwrite', tx => { tx.objectStore('draft').delete(k); }); } catch (e) { /* egal */ }
}
// Ist die App zweimal offen (Browser und Home-Bildschirm), darf der ältere Stand den neueren nie überschreiben.
export const trainingChanged = () => { const r = quick('training'); return !!r && r.rev > rev.training; };
export const dataChanged = () => readStamp() !== stamp;
export const isOwnKey = k => k === DRAFT_KEY + 'training' || k === STAMP_KEY;

export async function persistState(ask) {
  try {
    if (!navigator.storage || !navigator.storage.persisted) return null;
    return await navigator.storage.persisted() || (ask ? await navigator.storage.persist() : false);
  } catch (e) { return null; }
}
// Reste des Mini-Tests entfernen
export function dropTest() {
  try { localStorage.removeItem('trainingsbuch-test-entwurf'); indexedDB.deleteDatabase('trainingsbuch-test'); } catch (e) { /* egal */ }
}
