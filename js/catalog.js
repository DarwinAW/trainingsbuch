// Eingebaute Übungen (beide Sprachen) und neutrale Vorlagen je nach vorhandenen Geräten.
export const EQUIPMENT = ['maschine', 'langhantel', 'kurzhantel', 'bank', 'stange'];
export const GROUPS = ['brust', 'ruecken', 'schultern', 'bizeps', 'trizeps', 'beine', 'beinbeuger', 'waden', 'bauch', 'unterer_ruecken'];
export const SPORTS = ['fussball', 'tennis', 'padel', 'laufen', 'radfahren', 'sonstiges'];
export const SLOTS = ['push', 'pull', 'beine'];

const X = (id, de, en, group, group2, type, step, low, high, ...equipment) => ({ id, builtIn: true, name: null, names: { de, en }, group, group2: group2 || null, type, step, low, high, fixedWeight: null, equipment, active: true });
const K = 'kg', B = 'koerpergewicht', Z = 'zeit', M = 'maschine', L = 'langhantel', D = 'kurzhantel', N = 'bank', S = 'stange';
export const BUILTIN = [
  X('liegestuetze', 'Liegestütze', 'Push-ups', 'brust', 'trizeps', B, 2.5, 10, 20),
  X('brustpresse', 'Brustpresse schräg', 'Incline chest press', 'brust', 'trizeps', K, 5, 8, 12, M),
  X('butterfly', 'Butterfly', 'Pec deck', 'brust', '', K, 2.5, 10, 15, M),
  X('bankdruecken', 'Bankdrücken', 'Bench press', 'brust', 'trizeps', K, 2.5, 6, 10, L, N),
  X('schraegbank_kh', 'Schrägbankdrücken mit Kurzhanteln', 'Incline dumbbell press', 'brust', 'schultern', K, 2, 8, 12, D, N),
  X('bodendruecken_home', 'Bodendrücken mit Kurzhanteln', 'Dumbbell floor press', 'brust', 'trizeps', K, 2, 10, 15, D),
  X('liegestuetze_erhoeht', 'Liegestütze, Füße erhöht', 'Decline push-ups', 'brust', 'schultern', B, 2.5, 8, 15),
  X('schulterdruecken', 'Schulterdrücken mit Kurzhanteln', 'Dumbbell shoulder press', 'schultern', 'trizeps', K, 2, 8, 12, D),
  X('schulterdruecken_maschine', 'Schulterdrücken an der Maschine', 'Machine shoulder press', 'schultern', 'trizeps', K, 5, 8, 12, M),
  X('seitheben', 'Seitheben', 'Lateral raises', 'schultern', '', K, 1, 12, 15, D),
  X('face_pulls', 'Face Pulls', 'Face pulls', 'schultern', '', K, 1.25, 12, 15, M),
  X('reverse_flys_home', 'Vorgebeugtes Seitheben', 'Bent-over reverse flys', 'schultern', 'ruecken', K, 1, 10, 15, D),
  X('pike_liegestuetze', 'Pike-Liegestütze', 'Pike push-ups', 'schultern', 'trizeps', B, 2.5, 8, 12),
  X('trizeps_seil', 'Trizeps am Seilzug', 'Cable triceps pushdown', 'trizeps', '', K, 1.25, 10, 15, M),
  X('trizeps_maschine', 'Trizeps an der Maschine', 'Triceps machine', 'trizeps', '', K, 5, 10, 12, M),
  X('dips_stuhl', 'Dips am Stuhl', 'Chair dips', 'trizeps', 'brust', B, 2.5, 10, 15),
  X('diamant_liegestuetze', 'Diamant-Liegestütze', 'Diamond push-ups', 'trizeps', 'brust', B, 2.5, 8, 15),
  X('klimmzuege', 'Klimmzüge', 'Pull-ups', 'ruecken', 'bizeps', B, 2.5, 6, 12, S),
  X('klimmzuege_untergriff', 'Klimmzüge im Untergriff', 'Chin-ups', 'ruecken', 'bizeps', B, 2.5, 6, 12, S),
  X('scapula_klimmzuege', 'Scapula-Klimmzüge', 'Scapular pull-ups', 'ruecken', '', B, 2.5, 10, 12, S),
  X('latzug', 'Latzug', 'Lat pulldown', 'ruecken', 'bizeps', K, 2.5, 8, 12, M),
  X('rudern_maschine', 'Rudern an der Maschine', 'Machine row', 'ruecken', '', K, 2.5, 8, 12, M),
  X('kabelrudern', 'Rudern am Kabelzug', 'Seated cable row', 'ruecken', '', K, 2.5, 8, 12, M),
  X('rudern_kh_home', 'Kurzhantel-Rudern einarmig (je Arm)', 'One-arm dumbbell row (each arm)', 'ruecken', 'bizeps', K, 2, 10, 15, D),
  X('tischrudern', 'Rudern unter dem Tisch', 'Table rows', 'ruecken', 'bizeps', B, 2.5, 8, 12),
  X('schneeengel', 'Umgekehrte Schneeengel', 'Reverse snow angels', 'ruecken', 'schultern', B, 2.5, 10, 15),
  X('superman', 'Superman (Rücken am Boden)', 'Superman holds', 'unterer_ruecken', '', B, 2.5, 12, 15),
  X('rueckenstrecker', 'Rückenstrecker', 'Back extensions', 'unterer_ruecken', '', K, 2.5, 12, 15, M),
  X('curls_sitzend', 'Curls mit Kurzhanteln', 'Dumbbell curls', 'bizeps', '', K, 2, 10, 12, D),
  X('hammer_curls', 'Hammer Curls', 'Hammer curls', 'bizeps', '', K, 2, 10, 12, D),
  X('goblet_squat', 'Goblet Squat mit Kurzhantel', 'Goblet squat', 'beine', 'beinbeuger', K, 2, 8, 12, D),
  X('kniebeugen', 'Kniebeugen mit Langhantel', 'Barbell squat', 'beine', 'beinbeuger', K, 2.5, 6, 10, L),
  X('kniebeugen_bw', 'Kniebeugen ohne Gewicht', 'Bodyweight squats', 'beine', 'beinbeuger', B, 2.5, 20, 30),
  X('beinpresse', 'Beinpresse', 'Leg press', 'beine', '', K, 5, 8, 12, M),
  X('ausfallschritte_home', 'Ausfallschritte rückwärts (je Bein)', 'Reverse lunges (each leg)', 'beine', 'beinbeuger', K, 2, 10, 12, D),
  X('split_squat_bw', 'Bulgarische Split Squats (je Bein)', 'Bulgarian split squats (each leg)', 'beine', 'beinbeuger', B, 2.5, 10, 15),
  X('beinstrecker', 'Beinstrecker', 'Leg extension', 'beine', '', K, 2.5, 10, 15, M),
  X('wandsitzen', 'Wandsitzen', 'Wall sit', 'beine', '', Z, 5, 45, 60),
  X('beinbeuger', 'Beinbeuger', 'Leg curl', 'beinbeuger', '', K, 2.5, 10, 15, M),
  X('rum_kreuzheben', 'Rumänisches Kreuzheben', 'Romanian deadlift', 'beinbeuger', 'unterer_ruecken', K, 2.5, 8, 10, L),
  X('hueftheben_home', 'Hüftheben einbeinig (je Seite)', 'Single-leg hip thrust (each side)', 'beinbeuger', '', B, 2.5, 12, 15),
  X('wadenheben', 'Wadenheben an der Maschine', 'Machine calf raises', 'waden', '', K, 5, 12, 15, M),
  X('wadenheben_bw', 'Wadenheben einbeinig (je Bein)', 'Single-leg calf raises (each leg)', 'waden', '', B, 2.5, 15, 25),
  X('crunches', 'Crunches', 'Crunches', 'bauch', '', B, 2.5, 15, 20),
  X('decline_crunches', 'Decline Crunches', 'Decline crunches', 'bauch', '', K, 2.5, 12, 15, N),
  X('bench_in_outs', 'Bench In & Outs mit Kurzhantel', 'Bench in & outs with dumbbell', 'bauch', '', K, 1, 12, 15, D, N),
  X('knee_raises_twist', 'Knieheben mit Drehung', 'Knee raises with twist', 'bauch', '', B, 2.5, 15, 20, S),
  X('haengendes_knieheben', 'Hängendes Knieheben', 'Hanging knee raises', 'bauch', '', B, 2.5, 10, 15, S),
  X('beinheben_liegend', 'Beinheben liegend', 'Lying leg raises', 'bauch', '', B, 2.5, 12, 15),
  X('hollow_holds', 'Hollow Holds', 'Hollow holds', 'bauch', '', Z, 5, 30, 45),
  X('unterarmstuetz', 'Unterarmstütz', 'Plank', 'bauch', '', Z, 5, 30, 60),
];

// Je Zeile: Sätze, Pause, Übungen in Reihenfolge der Vorliebe. Genommen wird die erste, für die alle Geräte da sind.
const PLAN = {
  push: [[3, 120, 'brustpresse', 'bankdruecken', 'schraegbank_kh', 'bodendruecken_home', 'liegestuetze'], [3, 90, 'butterfly', 'schraegbank_kh', 'liegestuetze', 'liegestuetze_erhoeht'], [3, 90, 'schulterdruecken_maschine', 'schulterdruecken', 'pike_liegestuetze'], [3, 60, 'seitheben', 'diamant_liegestuetze'], [3, 60, 'trizeps_seil', 'dips_stuhl']],
  pull: [[3, 120, 'klimmzuege', 'latzug', 'rudern_kh_home', 'tischrudern'], [3, 120, 'latzug', 'rudern_kh_home', 'klimmzuege_untergriff', 'schneeengel'], [3, 90, 'rudern_maschine', 'reverse_flys_home', 'scapula_klimmzuege', 'superman'], [3, 60, 'face_pulls', 'superman', 'tischrudern'], [3, 60, 'curls_sitzend'], [2, 60, 'hammer_curls']],
  beine: [[3, 120, 'goblet_squat', 'kniebeugen', 'kniebeugen_bw'], [3, 120, 'beinpresse', 'ausfallschritte_home', 'split_squat_bw'], [3, 90, 'beinstrecker', 'wandsitzen'], [3, 90, 'beinbeuger', 'rum_kreuzheben', 'hueftheben_home'], [3, 60, 'wadenheben', 'wadenheben_bw']],
  bauch: [[2, 60, 'haengendes_knieheben', 'crunches'], [2, 60, 'beinheben_liegend'], [2, 60, 'unterarmstuetz']],
};
export function neutralTemplates(locationId, equipment, uid) {
  return Object.entries(PLAN).map(([slot, rows]) => {
    const items = [];
    for (const [sets, restSec, ...ids] of rows) {
      const x = ids.map(id => BUILTIN.find(b => b.id === id)).find(b => b.equipment.every(q => equipment.includes(q)) && !items.some(i => i.exerciseId === b.id));
      if (x) items.push({ exerciseId: x.id, sets, low: x.low, high: x.high, restSec });
    }
    return { id: uid(), name: '', slot: slot === 'bauch' ? null : slot, locationId, addon: slot === 'bauch', items, active: true };
  });
}
export const LOCATIONS = [['studio', EQUIPMENT], ['zuhause', []], ['unterwegs', []]];
