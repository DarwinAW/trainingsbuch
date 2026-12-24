// Erstes Verbinden eines Geräts mit dem Konto, nur erfundene Daten: node tests/join.mjs
import assert from 'node:assert/strict';
import { joinFirst } from '../js/model.js';
import { newer } from '../js/store.js';
import { neutralTemplates } from '../js/catalog.js';
const A = '2026-01-01T10:00:00.000Z', B = '2026-02-01T10:00:00.000Z', N = '2026-03-01T10:00:00.000Z'; let n = 0; const uid = () => 'z' + n++;
const loc = (id, name = '', o = {}) => ({ id, name, equipment: [], active: true, updatedAt: A, ...o }), tpl = (id, name, locationId, slot = 'push', o = {}) => ({ id, name, slot, locationId, addon: false, items: [{ exerciseId: 'eigen1', sets: 3, low: 8, high: 12, restSec: 60 }], active: true, updatedAt: A, ...o });
const ex = (id, name) => ({ id, builtIn: false, name, group: 'brust', group2: null, type: 'kg', step: 2, low: 8, high: 12, fixedWeight: null, equipment: [], active: true, updatedAt: A });
const ses = (id, date, locationId, templateId, o = {}) => ({ id, kind: 'kraft', date, start: date + 'T10:00:00.000Z', title: 'Push', templateId, locationId, exercises: [{ exerciseId: 'eigen1', note: '', sets: [] }], sport: null, createdAt: A, updatedAt: A, deletedAt: null, ...o });
const R = { sessions: [ses('s1', '2026-01-02', 'studio', 't1'), ses('s2', '2026-01-04', 'studio', 't1', { deletedAt: B, updatedAt: B })], exercises: [ex('eigen1', 'Probezug')], templates: [tpl('t1', '', 'studio')], locations: [loc('studio', 'Testhalle')], prefs: { id: 'prefs', weeklyGoal: 4, updatedAt: B } };
const none = { sessions: [], exercises: [], templates: [], locations: [], prefs: null }, l = x => x.map(y => y.id).sort().join();
let r = joinFirst({ ...none, prefs: { id: 'prefs', updatedAt: '' } }, R, N, newer); assert.deepEqual([r.dirty, r.sessions.length, r.prefs.weeklyGoal], [{}, 2, 4]);
r = joinFirst({ ...R, prefs: { id: 'prefs', weeklyGoal: 5, updatedAt: '' } }, none, N, newer); assert.deepEqual([Object.keys(r.dirty).length, r.prefs.weeklyGoal, r.prefs.updatedAt], [6, 5, N]);
// iPad hat nur die Begrüßung durchlaufen: Seine frischen Orte und Vorlagen treten zurück, auch bei gleicher Kennung
const fresh = { ...none, locations: [loc('studio', '', { updatedAt: N }), loc('unterwegs', '', { updatedAt: N })], templates: ['studio', 'unterwegs'].flatMap(p => neutralTemplates(p, [], uid)).map(x => ({ ...x, updatedAt: N })), prefs: { id: 'prefs', weeklyGoal: 3, updatedAt: N } };
r = joinFirst(fresh, R, N, newer); assert.deepEqual([r.dirty, l(r.templates), l(r.locations), r.locations[0].name, r.prefs.weeklyGoal], [{}, 't1', 'studio', 'Testhalle', 4]);
// Zwei echte Bestände: gleich Benanntes wird verbunden, Trainings kommen dazu, Gelöschtes bleibt gelöscht
const L = { sessions: [ses('x1', '2026-01-06', 'h2', 'u1', { exercises: [{ exerciseId: 'eigen9', note: '', sets: [] }] }), ses('s2', '2026-01-04', 'studio', 't1')], exercises: [ex('eigen9', 'probezug')], templates: [tpl('u1', '', 'h2'), tpl('u2', 'Mein Plan', 'h3', null)], locations: [loc('h2', 'testhalle'), loc('h3', 'Musterwiese')], prefs: { id: 'prefs', weeklyGoal: 2, updatedAt: A } };
r = joinFirst(L, R, N, newer); const x = r.sessions.find(s => s.id === 'x1');
assert.deepEqual([x.locationId, x.templateId, x.exercises[0].exerciseId], ['studio', 't1', 'eigen1']); assert.ok(r.sessions.find(s => s.id === 's2').deletedAt);
assert.deepEqual([l(r.locations), l(r.templates), l(r.exercises), r.prefs.weeklyGoal], ['h3,studio', 't1,u2', 'eigen1', 4]);
for (const k in r.dirty) { const [kind, id] = k.split(':'); assert.equal(r[kind].find(y => y.id === id).updatedAt, r.dirty[k]); }
console.log('✓ Erstes Verbinden in Ordnung');
