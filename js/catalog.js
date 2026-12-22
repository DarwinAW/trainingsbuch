// Übungen und Vorlage für den Mini-Test. Neutral, ohne persönliche Werte.
export const EXERCISES = [
  { id: 'klimmzuege', name: { de: 'Klimmzüge', en: 'Pull-ups' }, type: 'koerpergewicht', step: 2.5 },
  { id: 'latzug', name: { de: 'Latzug', en: 'Lat pulldown' }, type: 'kg', step: 2.5 },
  { id: 'kabelrudern', name: { de: 'Rudern am Kabelzug', en: 'Seated cable row' }, type: 'kg', step: 2.5 },
  { id: 'kh_curls', name: { de: 'Curls mit Kurzhanteln', en: 'Dumbbell curls' }, type: 'kg', step: 1 },
  { id: 'unterarmstuetz', name: { de: 'Unterarmstütz', en: 'Plank' }, type: 'zeit', step: 5 },
];
export const TEST_TEMPLATE = { id: 'test', items: [
  { exerciseId: 'klimmzuege', sets: 3, low: 5, high: 10, restSec: 90 },
  { exerciseId: 'latzug', sets: 3, low: 8, high: 12, restSec: 90 },
  { exerciseId: 'kabelrudern', sets: 3, low: 8, high: 12, restSec: 90 },
  { exerciseId: 'kh_curls', sets: 3, low: 10, high: 12, restSec: 60 },
  { exerciseId: 'unterarmstuetz', sets: 2, low: 30, high: 45, restSec: 60 },
] };
export const exercise = id => EXERCISES.find(e => e.id === id) || { id, name: { de: id, en: id }, type: 'kg', step: 2.5 };
