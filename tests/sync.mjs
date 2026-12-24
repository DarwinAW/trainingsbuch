// Zwei Geräte mit nachgebautem Online-Speicher und erfundenen Daten: node tests/sync.mjs [Ordner für Bilder]
// Gegen das echte Firebase: ECHT=1 MAIL=… PASS=… node tests/sync.mjs (nur mit einem Testkonto)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), shots = process.argv[2], real = !!process.env.ECHT;
const MAIL = process.env.MAIL || 'probe@example.com', PASS = process.env.PASS || 'geheim-erfunden';
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer(async (q, a) => { try { const p = new URL(q.url, 'http://x').pathname; const f = p.endsWith('/') ? p + 'index.html' : p; const d = await readFile(join(root, f)); a.setHeader('content-type', TYPE[extname(f)] || 'text/plain'); a.end(d); } catch (e) { a.statusCode = 404; a.end(); } }).listen(0);
await new Promise(r => srv.on('listening', r));
const URL0 = `http://localhost:${srv.address().port}/`;
let bad = 0; const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + n, c ? '' : i); };

/* Nachbau: Anmeldung, commit und runQuery mit Serverzeit */
const DB = new Map(); let clock = Date.now(), revoked = false, deny = false, writes = 0;
async function fake(route) {
  const q = route.request(), u = new URL(q.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const send = (o, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(o) }), err = (code, message, status) => send({ error: { code, message, status } }, code);
  if (u.host.startsWith('identity')) { const b = q.postDataJSON(); return b.email === MAIL && b.password === PASS ? send({ idToken: 'id', localId: 'u1', email: MAIL, refreshToken: 'r', expiresIn: '3600' }) : err(400, 'INVALID_LOGIN_CREDENTIALS'); }
  if (u.host.startsWith('securetoken')) return revoked ? err(400, 'TOKEN_EXPIRED', 'INVALID_ARGUMENT') : send({ id_token: 'id', refresh_token: 'r', user_id: 'u1', expires_in: '3600' });
  if (q.headers().authorization !== 'Bearer id') return err(401, 'Missing auth.', 'UNAUTHENTICATED');
  if (deny) return err(429, 'Quota exceeded.', 'RESOURCE_EXHAUSTED');
  const b = q.postDataJSON(); clock = Math.max(clock + 1, Date.now());
  if (u.pathname.endsWith(':commit')) { for (const w of b.writes) { writes++; DB.set(w.update.name, { name: w.update.name, fields: { ...w.update.fields, at: { timestampValue: new Date(clock).toISOString() } } }); } return send({}); }
  const w = b.structuredQuery.where, from = w ? w.fieldFilter.value.timestampValue : '';
  const rows = [...DB.values()].filter(d => d.fields.at.timestampValue >= from).sort((x, y) => x.fields.at.timestampValue < y.fields.at.timestampValue ? -1 : 1);
  return send(rows.length ? rows.map(document => ({ document })) : [{ readTime: 'x' }]);
}
const browser = await chromium.launch(real && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {});
async function device(name, viewport, mobile = true) {
  const c = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: mobile, hasTouch: true, locale: 'de-AT', serviceWorkers: 'block', ignoreHTTPSErrors: real });
  if (!real) await c.route(/googleapis\.com/, fake);
  const g = await c.newPage(); g.errs = []; g.setDefaultTimeout(real ? 25000 : 8000);
  g.on('pageerror', e => g.errs.push(String(e))); g.on('console', m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && g.errs.push(m.text()));
  await g.goto(URL0); await g.waitForSelector('html[data-ready]'); g.name = name; g.ctx = c; return g;
}
const sync = g => g.evaluate(async () => { const s = await import('./js/sync.js'); await s.run(); return s.state.status; });
const state = g => g.evaluate(async () => (await import('./js/sync.js')).state.status);
const settle = async g => { for (let i = 0; i < 100; i++) { await g.waitForTimeout(100); if (await state(g) !== 'busy' && !(await g.evaluate(async () => (await import('./js/sync.js')).pending()))) return; } };
const shot = async (g, n) => { if (shots) { await g.waitForTimeout(250); await g.screenshot({ path: `${shots}/${g.name}-${n}.png` }); } };
const both = async () => { await sync(A); await sync(B); await sync(A); await sync(B); };
// Ganzer Bestand in fester Reihenfolge, zum Vergleichen der Geräte
const dump = g => g.evaluate(async () => { const D = (await import('./js/store.js')).data, f = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); return JSON.stringify([...['sessions', 'exercises', 'templates', 'locations'].map(k => D[k].map(f).sort()), D.settings.weeklyGoal, D.settings.restSec]); });
const get = (g, kind, id) => g.evaluate(async ([k, i]) => (await import('./js/store.js')).data[k].find(x => x.id === i) || null, [kind, id]);
const put = (g, kind, id, o) => g.evaluate(async ([k, i, x]) => { const s = await import('./js/store.js'); await s.commit({ [k]: [{ ...(s.data[k].find(y => y.id === i) || { id: i }), ...x }] }); }, [kind, id, o]);
const settings = (g, o) => g.evaluate(async x => (await import('./js/store.js')).setSettings(x), o);
async function login(g, pass = PASS) { await g.fill('#acMail', MAIL); await g.fill('#acPass', pass); await g.locator('[data-act="login"]').tap(); }
const account = async g => { await g.locator('#tabs [data-v="more"]').tap(); await g.locator('#v-more [data-v="account"]').tap(); };
const closed = g => g.locator('#dialog').waitFor({ state: 'hidden' }), tag = Date.now().toString(36);
const work = (i, o = {}) => ({ id: `s${i}${tag}`, kind: 'kraft', date: `2026-0${1 + i % 9}-1${i % 10}`, start: `2026-0${1 + i % 9}-1${i % 10}T10:00:00.000Z`, end: null, durationMin: 50, title: 'Probe-Push', templateId: null, locationId: 'studio', short: false, sport: null, note: 'Größe „Probe“', createdAt: '2026-01-05T10:00:00.000Z', updatedAt: '', deletedAt: null,
  exercises: ['brustpresse', 'butterfly', 'seitheben', 'trizeps_seil', 'latzug'].map(e => ({ exerciseId: e, targetLow: 8, targetHigh: 12, restSec: 60, note: '', sets: [1, 2, 3, 4].map(k => ({ weight: 20 + k, reps: 10, seconds: null, done: true, drops: k === 4 ? [{ weight: 12.5, reps: 6 }] : [] })) })), ...o });

const A = await device('handy', { width: 360, height: 640 }), B = await device('tablet', { width: 820, height: 1180 });
await shot(B, 'willkommen'); await A.locator('[data-act="wGo"]').tap(); await A.locator('#tabs').waitFor();
await A.evaluate(async l => { const s = await import('./js/store.js'); await s.commit({ sessions: l }); await s.setSettings({ weeklyGoal: 4, restSec: 75 }); }, Array.from({ length: 30 }, (_, i) => work(i)));
await A.reload(); await A.waitForSelector('html[data-ready]');
if (shots) { await A.locator('#tabs [data-v="more"]').tap(); await shot(A, 'mehr'); await A.locator('#tabs [data-v="train"]').tap(); }
await account(A); await shot(A, 'konto'); await login(A, 'falsches-passwort'); await A.locator('#dMsg').waitFor(); ok('Falsches Passwort wird erklärt', /stimmt nicht/.test(await A.locator('#dMsg').innerText()));
await login(A); await A.locator('#dHead', { hasText: 'zusammenführen' }).waitFor(); await shot(A, 'zusammenfuehren'); const before = await dump(A); await A.locator('#dMain').tap(); await closed(A); await settle(A);
ok('Handy angemeldet, nichts verändert', await state(A) === 'ok' && (real || await dump(A) === before), await state(A)); await shot(A, 'angemeldet');

// iPad: Begrüßung durchlaufen, erst danach anmelden
await B.locator('[data-act="wGo"]').tap(); await B.locator('#tabs').waitFor(); await account(B); await login(B); await closed(B); await settle(B); await sync(A);
ok('iPad hat alles, ohne doppelte Orte oder Vorlagen', await dump(A) === await dump(B)); await shot(B, 'angemeldet'); await B.locator('#tabs [data-v="hist"]').tap(); await shot(B, 'verlauf'); await B.locator('#tabs [data-v="train"]').tap();

// Echtes Training am iPad, während vom Handy etwas hereinkommt
await B.locator('[data-act="start"]').tap(); await B.locator('#rMain').tap(); await B.waitForTimeout(550); const title = await B.locator('#rName').innerText();
await put(A, 'sessions', 's1' + tag, { note: 'Vom Handy' }); await sync(A); await sync(B);
ok('Laufendes Training bleibt ungestört', await B.locator('#run').isVisible() && await B.locator('#rName').innerText() === title && (await get(B, 'sessions', 's1' + tag)).note === 'Vom Handy' && await B.locator('#rPlates .done').count() === 1);
await B.locator('#rEnd').tap(); await B.locator('#dMain').tap(); await B.locator('#run').waitFor({ state: 'hidden' }); await settle(B); await sync(A);
ok('Fertiges Training ist am Handy', await dump(A) === await dump(B) && await A.evaluate(async () => (await import('./js/store.js')).data.sessions.length) >= 31);

await settings(B, { weeklyGoal: 5 }); await both(); ok('Wochenziel gilt überall', await A.evaluate(async () => (await import('./js/store.js')).data.settings.weeklyGoal) === 5);
await settings(B, { theme: 'mecca' }); await both(); ok('Farben bleiben je Gerät', await A.evaluate(async () => (await import('./js/store.js')).data.settings.theme) !== 'mecca');
const tid = await A.evaluate(async () => (await import('./js/store.js')).data.templates[0].id); await put(A, 'templates', tid, { name: 'Meine Vorlage' }); await both(); ok('Vorlage umbenannt', (await get(B, 'templates', tid)).name === 'Meine Vorlage');

await A.ctx.setOffline(true); await put(A, 'sessions', 'off' + tag, work(3, { id: 'off' + tag })); if (!real) { await A.ctx.unroute(/googleapis/); await A.ctx.route(/googleapis/, r => r.abort()); } await sync(A); ok('Ohne Internet: gespeichert, Status offline', await state(A) === 'offline' && !!(await get(A, 'sessions', 'off' + tag)), await state(A));
if (!real) { await A.ctx.unroute(/googleapis/); await A.ctx.route(/googleapis\.com/, fake); } await A.ctx.setOffline(false); await both(); ok('Danach nachgeholt', !!(await get(B, 'sessions', 'off' + tag)));
await A.ctx.setOffline(true); await B.ctx.setOffline(true); await put(B, 'sessions', 's2' + tag, { note: 'iPad' }); await A.waitForTimeout(30); await put(A, 'sessions', 's2' + tag, { note: 'Handy' }); await A.ctx.setOffline(false); await B.ctx.setOffline(false); await both();
ok('Beide geändert: neuere Änderung gilt überall', (await get(B, 'sessions', 's2' + tag)).note === 'Handy' && await dump(A) === await dump(B));
await put(A, 'sessions', 's3' + tag, { deletedAt: new Date().toISOString() }); await both(); ok('Löschen kommt an', !!(await get(B, 'sessions', 's3' + tag)).deletedAt);

// Eingebaute Übung ausblenden und zurück, dann „Alles ersetzen“ und zurück
const active = (g, id) => g.evaluate(async i => (await import('./js/model.js')).exercise((await import('./js/store.js')).data, i).active, id);
let undo = await A.evaluateHandle(async () => { const s = await import('./js/store.js'), M = await import('./js/model.js'), o = structuredClone(M.exercise(s.data, 'latzug')); delete o.names; return s.commit({ exercises: [{ ...o, active: false }] }); });
await both(); const off = !(await active(B, 'latzug')); await A.evaluate(f => f(), undo); await both(); ok('Übung ausblenden und Rückgängig auf beiden', off && await active(A, 'latzug') && await active(B, 'latzug'));
const live = g => g.evaluate(async () => (await import('./js/store.js')).data.sessions.filter(s => !s.deletedAt).length), n0 = await live(B);
undo = await B.evaluateHandle(async () => { const s = await import('./js/store.js'); return s.replaceAll({ sessions: [], exercises: [], templates: [], locations: s.data.locations }, { weeklyGoal: 2 }); });
await both(); const gone = await live(A) === 0 && await active(A, 'latzug'); await B.evaluate(f => f(), undo); await both(); ok('„Alles ersetzen“ und Rückgängig auf beiden', gone && await live(A) === n0 && await dump(A) === await dump(B), [gone, await live(A), n0]);

if (!real) {
  const w = writes; await both(); ok('Ohne Änderung wird nichts geschrieben', writes === w, writes - w);
  deny = true; await sync(A); ok('Grenze erreicht: sichtbar gemeldet', /RESOURCE_EXHAUSTED/.test(await A.locator('#banners').innerText())); await shot(A, 'fehler'); deny = false; await sync(A);
  revoked = true; await A.reload(); await A.waitForSelector('html[data-ready]'); await sync(A); ok('Abgelaufene Anmeldung: Hinweis', /neu anmelden/.test(await A.locator('#banners').innerText())); revoked = false; await sync(A);
  await account(B); await B.locator('[data-act="logout"]').tap(); await B.locator('#dMain').tap(); await closed(B); const m = writes; await put(B, 'sessions', 'nur', work(4, { id: 'nur' })); await B.waitForTimeout(1100);
  ok('Nach dem Abmelden geht nichts mehr hinaus', writes === m && await live(B) === n0 + 1);
  await account(B); await login(B); await B.locator('#dHead', { hasText: 'zusammenführen' }).waitFor(); await B.locator('#dMain').tap(); await closed(B); await settle(B); await both(); ok('Wieder angemeldet: nichts doppelt', await dump(A) === await dump(B) && await live(A) === n0 + 1, [await live(A), n0]);
  const C = await device('neu', { width: 360, height: 640 }); await C.locator('[data-v="account"]').tap(); await login(C); await closed(C); await settle(C); ok('Anmelden direkt aus der Begrüßung', await C.locator('#tabs').isVisible() && await dump(C) === await dump(A) && !C.errs.length, C.errs);
}
ok('Keine Fehler in der App', !A.errs.length && !B.errs.length, [A.errs, B.errs]);
await browser.close(); srv.close(); console.log(bad ? bad + ' Fehler' : '✓ Abgleich in Ordnung'); process.exit(bad ? 1 : 0);
