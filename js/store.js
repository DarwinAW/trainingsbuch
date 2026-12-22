// Einziger Zugang zum Speicher am Gerät. Die Oberfläche greift nie direkt auf die Datenbank zu.
// Baustein aus dem Filmtagebuch.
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
let stamp = null;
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

export async function setSettings(o) {
  await run(['settings'], 'readwrite', tx => { for (const key in o) tx.objectStore('settings').put({ key, value: o[key] }); });
  Object.assign(data.settings, o); mark();
}

// Schreibt geänderte Datensätze in einem Vorgang, ganz oder gar nicht. Ergebnis ist eine Funktion, die alles rückgängig macht.
// Mit drop verschwindet der Entwurf im selben Vorgang, also erst, wenn das Fertige sicher gespeichert ist.
export async function commit(change, drop) {
  const now = new Date().toISOString(), next = {}, undo = {};
  for (const s of DATA) {
    next[s] = (change[s] || []).map(x => ({ ...x, updatedAt: now }));
    undo[s] = next[s].map(x => data[s].find(o => o.id === x.id) || (s === 'sessions' ? { ...x, deletedAt: now } : { ...x, active: false }));
  }
  const used = DATA.filter(s => next[s].length);
  if (!used.length) return async () => {};
  await run(drop ? [...used, 'draft'] : used, 'readwrite', tx => {
    for (const s of used) next[s].forEach(x => tx.objectStore(s).put(x));
    if (drop) tx.objectStore('draft').delete(drop);
  });
  for (const s of used) {
    const m = new Map(next[s].map(x => [x.id, x]));
    data[s] = data[s].map(o => { const n = m.get(o.id); m.delete(o.id); return n || o; }).concat([...m.values()]);
  }
  mark(); if (drop) bury(drop);
  return () => commit(undo);
}

// Ersetzt den ganzen Bestand (Sicherung einspielen), ebenfalls ganz oder gar nicht.
export async function replaceAll(d, settings = {}) {
  const before = Object.fromEntries(DATA.map(s => [s, data[s]])), old = Object.fromEntries(Object.keys(settings).map(k => [k, data.settings[k]]));
  await run(STORES, 'readwrite', tx => {
    for (const s of DATA) { const o = tx.objectStore(s); o.clear(); d[s].forEach(x => o.put(x)); }
    for (const key in settings) settings[key] === undefined ? tx.objectStore('settings').delete(key) : tx.objectStore('settings').put({ key, value: settings[key] });
  });
  for (const s of DATA) data[s] = d[s];
  Object.assign(data.settings, settings); mark();
  return () => replaceAll(before, old);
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
