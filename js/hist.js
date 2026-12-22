// Verlauf: alle Trainings, Statistik, Verlauf pro Übung.
import { $, esc, isoDay, isoWeek, weekStart } from './util.js';
import { t, fmtNum, fmtDay, fmtDate, fmtMonth, fmtTiny } from './i18n.js';
import { GROUPS } from './catalog.js';
import * as store from './store.js';
import * as M from './model.js';
import * as edit from './edit.js';
import * as poster from './poster.js';
import { paint, seg, btn, row, dialog, closeDialog, redraw, act } from './ui.js';

const D = store.data, S = { mode: 'list', week: 0, all: false };
const goal = () => D.settings.weeklyGoal || 3;

export function render() {
  paint($('#v-hist'), seg('hmode', [['list', t('segList')], ['stats', t('segStats')]], S.mode) + (S.mode === 'list' ? list() : stats()));
}
/* ---------- Trainings ---------- */
function summary(s) {
  if (s.kind === 'sport') return [t('minutes', s.durationMin), s.sport.km ? fmtNum(s.sport.km) + ' km' : '', t('intensities')[s.sport.intensity]].filter(Boolean).join(' · ');
  const v = M.volume(D, s); return [s.durationMin ? t('minutes', s.durationMin) : '', t('nSets', M.countSets(s)), v ? t('tons', fmtNum(v / 1000, 1)) : ''].filter(Boolean).join(' · ');
}
function list() {
  let month = '', out = '';
  for (const s of M.live(D)) {
    const m = fmtMonth(s.date); if (m !== month) { out += `<h3 class="month">${esc(m)}</h3>`; month = m; }
    const l = s.locationId && M.location(D, s.locationId);
    out += `<button type="button" class="sess${s.kind === 'sport' ? ' sp' : ''}" data-act="session" data-v="${esc(s.id)}"><i><b>${+s.date.slice(8)}</b>${esc(fmtDay(s.date).split(',')[0])}</i><span><strong>${esc(M.sesTitle(s))}</strong><small>${esc([l ? M.locName(l) : '', summary(s)].filter(Boolean).join(' · '))}</small></span></button>`;
  }
  return out || `<p class="empty">${esc(t('noHist'))}</p>`;
}
function session(id) {
  const get = () => M.live(D).find(s => s.id === id); if (!get()) return;
  dialog({ title: () => get() ? M.sesTitle(get()) : '',
    html: () => {
      const s = get(); if (!s) return ''; const l = s.locationId && M.location(D, s.locationId), recs = s.kind === 'kraft' ? M.records(D, s) : [];
      return `<p class="muted">${esc([fmtDate(s.date), l ? M.locName(l) : ''].filter(Boolean).join(' · '))}<br>${esc(summary(s))}</p>`
        + s.exercises.map(e => { const x = M.exercise(D, e.exerciseId); return `<button type="button" class="vrow" data-act="exercise" data-v="${esc(x.id)}"><span>${esc(M.exName(x))}<small class="num">${esc(M.setsText(x.type, M.doneSets(e)))}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}</span>${recs.some(r => r.exerciseId === x.id) ? `<i class="stamp">${esc(t('newRecord'))}</i>` : ''}<b aria-hidden="true">›</b></button>`; }).join('')
        + (s.note ? `<p class="notebox">${esc(s.note)}</p>` : '') + btn(t('edit'), 'change') + btn(t('del'), 'del', '', 'danger block');
    },
    acts: { change: () => edit.editSession(id), del: async () => { const s = get(); if (await act(() => store.commit({ sessions: [{ ...s, deletedAt: new Date().toISOString() }] }), t('deleted'))) closeDialog(); } } });
}

/* ---------- Statistik ---------- */
function stats() {
  const w = M.week(D, S.week), top = Math.max(22, ...Object.values(w.groups)), recs = M.weekRecords(D, w), used = M.usedExercises(D);
  const tile = (l, v) => `<div>${esc(l)}<b>${esc(v)}</b></div>`;
  return `<div class="wnav"><button type="button" class="ibtn" data-act="week" data-v="-1" aria-label="${esc(t('weekBack'))}">‹</button><strong>${esc(t('weekNo', isoWeek(w.from)))}<small>${esc(fmtTiny(isoDay(w.from)) + ' – ' + fmtTiny(isoDay(w.to)))}</small></strong><button type="button" class="ibtn${S.week ? '' : ' off'}" data-act="week" data-v="1" aria-label="${esc(t('weekOn'))}">›</button></div>
    <div class="tiles">${tile(t('strengthN'), `${w.strength} / ${goal()}`)}${tile(t('sets'), w.sets)}${tile(t('moved'), t('tons', fmtNum(w.volume / 1000, 1)))}${tile(t('sportMin'), t('minutes', w.sportMin))}</div>
    <section class="card"><h2>${esc(t('perGroup'))}</h2><p class="muted small">${esc(t('perGroupHint'))}</p><div class="muscles">${GROUPS.map(g => `<div><span>${esc(t('groups')[g])}</span><i><u data-css="left:${1000 / top}%;width:${1000 / top}%"></u><s data-css="width:${w.groups[g] / top * 100}%"></s></i><b>${fmtNum(w.groups[g], 1)}</b></div>`).join('')}</div></section>
    ${recs.length ? `<section class="card"><h2>${esc(t('bests'))}</h2><ul class="list">${recs.map(r => `<li><span>${esc(M.exName(M.exercise(D, r.exerciseId)))}</span><b>${esc(r.text)}</b></li>`).join('')}</ul></section>` : ''}
    <section class="card"><h2>${esc(t('last12'))}</h2>${weeks()}<p class="muted small">${esc(t('last12Hint'))}</p></section>
    <div class="tiles">${tile(t('streakN'), M.streak(D, goal()))}${tile(t('totalN'), M.strength(D).length)}</div>
    ${used.length ? `<section class="card"><h2>${esc(t('perExercise'))}</h2>${(S.all ? used : used.slice(0, 5)).map(u => row('exercise', u.id, M.exName(M.exercise(D, u.id)), fmtDay(u.date))).join('')}${used.length > 5 ? btn(t(S.all ? 'showLess' : 'showAll'), 'allEx', '', 'sm') : ''}</section>` : ''}
    ${btn(t('weekImage'), 'poster', '', 'primary big')}`;
}
// Zwei Reihen (Kraft, Sport) übereinander, Zahl über dem Balken, Balken öffnet die Woche
function weeks() {
  const W = Array.from({ length: 12 }, (_, i) => M.week(D, i - 11)), max = Math.max(goal() + 1, ...W.map(w => w.strength + w.sport));
  return `<div class="legend"><span><i class="k"></i>${esc(t('legStrength'))}</span><span><i class="s"></i>${esc(t('legSport'))}</span><span><i class="g"></i>${esc(t('legGoal', goal()))}</span></div>
    <div class="weeks"><hr data-css="bottom:${goal() / max * 100}%">${W.map((w, i) => { const n = w.strength + w.sport; return `<button type="button" data-act="toWeek" data-v="${i - 11}" aria-pressed="${i - 11 === S.week}" aria-label="${esc(t('barLabel', isoWeek(w.from), w.strength, w.sport))}">${n ? `<em>${w.strength || ''}${w.sport ? '+' + w.sport : ''}</em>` : ''}${w.sport ? `<i class="s" data-css="height:${w.sport / max * 100}%"></i>` : ''}${w.strength ? `<i class="k" data-css="height:${w.strength / max * 100}%"></i>` : ''}<span>${i % 2 ? isoWeek(w.from) : ''}</span></button>`; }).join('')}</div>`;
}

/* ---------- Verlauf pro Übung ---------- */
export function exercisePage(id) {
  let mode = 'weight', at = null;
  const point = (x, h) => x.type === 'zeit' ? Math.max(...h.sets.map(s => s.seconds || 0)) : x.type === 'koerpergewicht' ? Math.max(...h.sets.map(s => s.reps || 0)) : mode === 'max' ? Math.max(...h.sets.map(s => M.oneRep(s.weight, s.reps))) : Math.max(...h.sets.map(s => s.weight || 0));
  dialog({ title: () => M.exName(M.exercise(D, id)),
    html: () => {
      const x = M.exercise(D, id), h = M.history(D, id), b = M.best(h), tile = (l, v) => `<div>${esc(l)}<b>${esc(v)}</b></div>`, unit = t(x.type === 'zeit' ? 'sec' : x.type === 'kg' ? 'kg' : 'reps');
      const bests = x.type === 'kg' ? tile(t('topWeight'), fmtNum(b.weight) + ' kg') + tile(t('topMax'), fmtNum(b.max, 1) + ' kg') : tile(t(x.type === 'zeit' ? 'topSec' : 'topReps'), x.type === 'zeit' ? b.seconds : b.reps) + tile(t('entries'), h.length);
      return `<p class="muted">${esc([t('groups')[x.group], x.group2 && t('groups')[x.group2]].filter(Boolean).join(' · '))}</p><div class="tiles">${bests}</div>`
        + (x.type === 'kg' ? seg('curve', [['weight', t('curveWeight')], ['max', t('curveMax')]], mode) : '')
        + (h.length > 1 ? curve(h.slice().reverse().map(e => ({ date: e.date, v: point(x, e) })), unit, M.exName(x), at) : `<p class="empty">${esc(t('curveLater'))}</p>`)
        + (x.type === 'kg' && mode === 'max' ? `<p class="muted small">${esc(t('maxHint'))}</p>` : '')
        + (h.length ? `<h3>${esc(t('lastEntries'))}</h3><ul class="list">${h.slice(0, 10).map(e => `<li><span>${esc(fmtTiny(e.date) + e.date.slice(0, 4))}</span><b>${esc(M.setsText(x.type, e.sets))}</b></li>`).join('')}</ul>` : '') + btn(t('editEx'), 'change');
    },
    acts: { curve: v => { mode = v; at = null; redraw(); }, pt: v => { at = +v; redraw(); }, change: () => edit.exerciseForm(id) } });
}
// Eine Linie, runde Achsenwerte. Punkt antippen zeigt den Wert, sonst steht der letzte da.
function curve(P, unit, name, at) {
  P = P.slice(-24); const v = P.map(p => p.v); let lo = Math.min(...v), hi = Math.max(...v); if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
  const raw = (hi - lo) / 3, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw), a = Math.floor(lo / step) * step, z = Math.ceil(hi / step) * step;
  const L = 36, R = 328, T = 12, B = 132, X = i => L + i / (P.length - 1) * (R - L), Y = n => B - (n - a) / (z - a) * (B - T), sel = at == null || !P[at] ? P.length - 1 : at;
  let g = ''; for (let n = a; n <= z + step / 9; n += step) g += `<line class="grid" x1="${L}" x2="${R}" y1="${Y(n)}" y2="${Y(n)}"/><text x="${L - 6}" y="${Y(n) + 4}" text-anchor="end">${fmtNum(Math.round(n * 100) / 100)}</text>`;
  const w = (R - L) / (P.length - 1);
  return `<p class="curveval"><b>${esc(fmtNum(P[sel].v, 1))} ${esc(unit)}</b> ${esc(fmtDate(P[sel].date))}</p><svg class="curve" viewBox="0 0 340 154" role="img" aria-label="${esc(t('curveLabel', name, unit))}">${g}<polyline points="${P.map((p, i) => `${X(i)},${Y(p.v)}`).join(' ')}"/>
    ${P.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="${i === sel ? 6 : 4}"${i === sel ? ' class="on"' : ''}/>`).join('')}<text x="${L}" y="151">${esc(fmtTiny(P[0].date))}</text><text x="${R}" y="151" text-anchor="end">${esc(fmtTiny(P[P.length - 1].date))}</text>
    ${P.map((p, i) => `<rect data-act="pt" data-v="${i}" x="${X(i) - w / 2}" y="0" width="${w}" height="138"/>`).join('')}</svg>`;
}

export const reset = () => { S.week = 0; };
const minWeek = () => { const l = M.live(D), d = l.length ? l[l.length - 1].date : null; return d ? Math.min(0, Math.round((weekStart(new Date(d + 'T12:00:00')) - weekStart(new Date())) / 6048e5)) : 0; };
export const acts = {
  hmode: v => { S.mode = v; render(); scrollTo(0, 0); }, session, exercise: id => exercisePage(id),
  week: v => { S.week = Math.max(minWeek(), Math.min(0, S.week + +v)); render(); }, toWeek: v => { S.week = +v; render(); scrollTo({ top: 0, behavior: 'smooth' }); },
  allEx: () => { S.all = !S.all; render(); }, poster: () => poster.open(S.week),
};
