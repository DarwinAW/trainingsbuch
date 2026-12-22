// Vorschläge und Statistik mit erfundenen Werten: node tests/model.mjs
import { setLang } from '../js/i18n.js';
import * as M from '../js/model.js';
import { BUILTIN, EQUIPMENT, neutralTemplates } from '../js/catalog.js';
import { addDays, isoDay, weekStart } from '../js/util.js';
setLang('de');
let bad = 0; const ok = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad++; console.log((g === w ? '✓ ' : '✗ ') + name + (g === w ? '' : `\n    ist  ${g}\n    soll ${w}`)); };
const ago = n => isoDay(addDays(new Date(), -n)), S = (...l) => l.map(([weight, reps, seconds = null]) => ({ weight, reps, seconds, done: true, drops: [] }));
const kg = { type: 'kg', step: 2.5, fixedWeight: null }, bw = { type: 'koerpergewicht', step: 2.5 }, zeit = { type: 'zeit', step: 5 };
const gym = { equipment: EQUIPMENT }, home = { equipment: ['kurzhantel', 'stange'] }, item = { sets: 3, low: 8, high: 12 };
const sug = (x, sets, days = 3, loc = gym, it = item) => { const r = M.suggest(x, it, sets && { date: ago(days), sets }, loc); return [r.sets.map(s => x.type === 'zeit' ? s.seconds : [s.weight, s.reps]), r.hint && r.hint.k]; };

ok('Erstes Mal: Gewicht leer', sug(kg, null), [[[null, 8], [null, 8], [null, 8]], null]);
ok('Leichter Anfangssatz bleibt, schwere +1 Wdh', sug(kg, S([40, 12], [70, 9], [70, 8])), [[[40, 12], [70, 10], [70, 9]], 'rep']);
ok('Leichter Anfangssatz bleibt, schwere steigen', sug(kg, S([40, 12], [70, 12], [70, 12])), [[[40, 12], [72.5, 8], [72.5, 8]], 'kg']);
ok('Ein schwerer Satz unter dem Ziel: noch nicht schwerer', sug(kg, S([70, 12], [70, 12], [70, 10])), [[[70, 12], [70, 12], [70, 11]], 'rep']);
ok('Mehr als das Ziel wird nicht gekürzt', sug(kg, S([70, 14], [70, 9], [70, 9])), [[[70, 14], [70, 10], [70, 10]], 'rep']);
ok('Letztes Mal nur ein Satz', sug(kg, S([50, 9])), [[[50, 10], [50, 10], [50, 10]], 'rep']);
ok('28 Tage: noch keine Pause', sug(kg, S([70, 9]), 28)[1], 'rep');
ok('Nach Pause −10 %', sug(kg, S([40, 12], [70, 12], [70, 12]), 29), [[[35, 12], [62.5, 8], [62.5, 8]], 'pause10']);
const fix = { ...kg, step: 2, fixedWeight: 8 };
ok('Festes Gewicht, erstes Mal', sug(fix, null), [[[8, 8], [8, 8], [8, 8]], null]);
ok('Festes Gewicht: +1 Wdh', sug(fix, S([8, 10], [8, 9], [8, 9])), [[[8, 11], [8, 10], [8, 10]], 'rep']);
ok('Festes Gewicht am Ziel: langsamer statt schwerer', sug(fix, S([8, 12], [8, 13], [8, 12])), [[[8, 12], [8, 13], [8, 12]], 'slow']);
ok('Festes Gewicht, zuletzt leichter gemacht: letztes Gewicht gilt', sug(fix, S([8, 10], [6, 12], [6, 12])), [[[8, 11], [6, 12], [6, 12]], 'rep']);
ok('… auch wenn alle Sätze leichter waren', sug(fix, S([4, 9], [4, 9], [4, 9])), [[[4, 10], [4, 10], [4, 10]], 'rep']);
ok('Festes Gewicht nach Pause', sug(fix, S([6, 12], [6, 12], [6, 12]), 40), [[[6, 8], [6, 8], [6, 8]], 'pause']);
ok('Körpergewicht im Studio am Ziel: Zusatzgewicht', sug(bw, S([null, 12], [null, 12], [null, 12])), [[[2.5, 8], [2.5, 8], [2.5, 8]], 'kg']);
ok('Körpergewicht daheim am Ziel: langsamer', sug(bw, S([null, 12], [null, 12], [null, 12]), 3, home), [[[null, 12], [null, 12], [null, 12]], 'slow']);
ok('Körpergewicht: Satz für Satz +1', sug(bw, S([null, 11], [null, 9], [null, 7]), 3, home), [[[null, 12], [null, 10], [null, 8]], 'rep']);
ok('Zusatzgewicht aus dem Studio fällt daheim weg', sug(bw, S([5, 8], [5, 8], [5, 8]), 3, home), [[[null, 9], [null, 9], [null, 9]], 'rep']);
ok('Körpergewicht nach Pause', sug(bw, S([null, 12], [null, 10], [null, 8]), 40, home), [[[null, 9], [null, 8], [null, 6]], 'pause']);
ok('Zeit +5 Sek.', sug(zeit, S([null, null, 40], [null, null, 35]), 3, home, { sets: 2, low: 30, high: 45 }), [[45, 40], 'sec']);

// Vorlagen für andere: überall machbar, nie leer
for (const [name, eq] of [['Studio', EQUIPMENT], ['ohne Geräte', []], ['nur Hanteln', ['kurzhantel']], ['nur Stange', ['stange']], ['Langhantel und Bank', ['langhantel', 'bank']]]) {
  let i = 0; const T = neutralTemplates('x', eq, () => 't' + i++);
  ok(`Vorlagen ${name}: ${T.map(x => x.items.length).join('/')} Übungen`, T.length === 4 && T.every(x => x.items.length >= 3 && x.items.every(k => BUILTIN.find(b => b.id === k.exerciseId).equipment.every(e => eq.includes(e))) && new Set(x.items.map(k => k.exerciseId)).size === x.items.length), true);
}
// Reihenfolge, Rekorde, Woche, Serie
const T = ['push', 'pull', 'beine'].map(slot => ({ id: slot, name: '', slot, locationId: 'a', addon: false, items: [], active: true })), T2 = T.map(x => ({ ...x, id: x.id + 'b', locationId: 'b' }));
const ses = (id, days, templateId, exercises = []) => ({ id, kind: 'kraft', date: ago(days), start: ago(days) + 'T10:00:00Z', createdAt: ago(days), templateId, locationId: 'a', durationMin: 50, exercises, deletedAt: null });
const ex = (id, ...sets) => ({ exerciseId: id, sets: S(...sets), note: '' });
const D = { sessions: [], exercises: [], templates: [...T, ...T2], locations: [{ id: 'a', active: true, equipment: [] }, { id: 'b', active: true, equipment: [] }], settings: {} };
ok('Leer: Push zuerst', M.nextTemplate(D, 'a').id, 'push');
D.sessions = [ses('1', 9, 'pull'), ses('2', 6, 'push'), ses('3', 2, 'beineb')];
ok('Am längsten her: Pull, auch über Orte hinweg', M.nextTemplate(D, 'b').id, 'pullb');
D.sessions = [ses('1', 3, 'push'), ses('2', 1, 'beine')]; ok('Noch nie gemacht kommt zuerst', M.nextTemplate(D, 'a').id, 'pull');
D.sessions = [ses('1', 20, 'push', [ex('latzug', [50, 10])]), ses('2', 10, 'push', [ex('latzug', [50, 11], [55, 10]), ex('klimmzuege', [null, 8])]), ses('3', 1, 'push', [ex('latzug', [55, 9]), ex('klimmzuege', [null, 9])])];
ok('Rekord nur gegenüber früher', M.records(D, D.sessions[1]), [{ exerciseId: 'latzug', text: '55 × 10' }]);
ok('Rekord Körpergewicht', M.records(D, D.sessions[2]), [{ exerciseId: 'klimmzuege', text: '9' }]);
const mon = weekStart(new Date()), at = (id, week, d) => ({ ...ses(id, 0, 'push', [ex('latzug', [50, 10], [50, 10])]), date: isoDay(addDays(mon, week * 7 + d)) });
D.sessions = [at('a', 0, 0), at('b', -1, 0), at('c', -1, 6), at('d', -2, 1), at('e', -2, 2), at('f', -4, 0), at('g', -4, 1)];
ok('Zielwochen in Folge', M.streak(D, 2), 2); const w = M.week(D, -1);
ok('Woche: Trainings, Sätze, Gewicht, Muskeln', [w.strength, w.sets, w.volume, w.groups.ruecken, w.groups.bizeps], [2, 4, 2000, 4, 2]);
console.log(bad ? bad + ' Fehler' : 'Fertig: alles in Ordnung'); process.exit(bad ? 1 : 0);
