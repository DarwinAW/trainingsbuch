// Startbildschirm: Woche, großer Vorschlag, Ort, weitere Vorlagen, Sport. Dazu die Begrüßung beim ersten Start.
import { $, esc, uid, addDays, isoDay, today } from './util.js';
import { t, lang } from './i18n.js';
import { EQUIPMENT, LOCATIONS, neutralTemplates } from './catalog.js';
import * as store from './store.js';
import * as M from './model.js';
import * as run from './run.js';
import * as edit from './edit.js';
import { paint, btn, seg, pills, toggle, say, hush, changed, errText } from './ui.js';

const D = store.data, S = { loc: null, tpl: null, short: false, more: false };
export const isFirst = () => !M.locations(D).length;

function weekCard() {
  const w = M.week(D, 0), now = today();
  const dots = Array.from({ length: 7 }, (_, i) => {
    const d = isoDay(addDays(w.from, i)), l = w.list.filter(s => s.date === d), k = l.some(s => s.kind === 'kraft'), sp = l.length && !k;
    return `<div${d === now ? ' class="now"' : ''}><i class="${k ? 'k' : sp ? 's' : ''}">${k ? '✓' : sp ? 'S' : ''}</i>${esc(t('days')[(i + 1) % 7])}</div>`;
  }).join('');
  return `<section class="card week"><h2>${esc(t('thisWeek'))}<b>${w.strength} / ${D.settings.weeklyGoal || 3}</b></h2><div class="dots">${dots}</div></section>`;
}
const choice = () => {
  const locs = M.locations(D); if (!locs.some(l => l.id === S.loc)) { S.loc = M.lastLocation(D) || locs[0].id; S.tpl = null; }
  const list = M.templates(D, S.loc).filter(x => !x.addon), next = M.nextTemplate(D, S.loc), cur = list.find(x => x.id === S.tpl) || next;
  return { locs, list, next, cur };
};
export function render() {
  if (isFirst()) return welcome();
  const { locs, list, next, cur } = choice(), items = cur ? (S.short ? cur.items.slice(0, 3) : cur.items) : [];
  const card = cur ? `<section class="card hero"><h2>${esc(t(cur === next ? 'nextUp' : 'chosen'))}</h2>
      <div class="tplhead"><strong>${esc(M.tplName(cur))}</strong><button type="button" class="ibtn" data-act="tplEdit" data-v="${esc(cur.id)}" aria-label="${esc(t('editTpl'))}">${edit.ICON.pen}</button></div>
      <p>${esc(t('estimate', items.length, M.minutes(items)))}</p><p class="muted small">${items.map(i => esc(M.exName(M.exercise(D, i.exerciseId)))).join(', ')}</p>
      ${cur.items.length > 3 ? toggle('short', t('shortOn'), S.short, t('shortHint')) : ''}
      <button type="button" class="btn primary big" data-act="start">${esc(t('startIt', M.tplName(cur)))}</button></section>` : `<section class="card"><p>${esc(t('noTpl'))}</p>${btn('+ ' + t('newTpl'), 'tplNew')}</section>`;
  const others = list.filter(x => x !== cur), addon = M.templates(D, S.loc).filter(x => x.addon);
  paint($('#v-train'), weekCard()
    + `<div class="places">${pills('loc', locs.map(l => [l.id, M.locName(l)]), v => v === S.loc)}<button type="button" class="ibtn" data-act="places" aria-label="${esc(t('editPlaces'))}">${edit.ICON.pen}</button></div>` + card
    + `<details class="card fold" id="others"${S.more ? ' open' : ''}><summary>${esc(t('otherTpl'))}</summary><div>
      ${others.map(x => `<div class="tplrow"><button type="button" class="vrow" data-act="tplPick" data-v="${esc(x.id)}"><span>${esc(M.tplName(x))}<small>${esc(t('estimate', x.items.length, M.minutes(x.items)))}</small></span></button><button type="button" class="ibtn" data-act="tplEdit" data-v="${esc(x.id)}" aria-label="${esc(M.tplName(x) + ': ' + t('editTpl'))}">${edit.ICON.pen}</button></div>`).join('')}
      ${addon.map(x => `<div class="tplrow"><div class="vrow still"><span>${esc(M.tplName(x))}<small>${esc(t('kindAddon'))}</small></span></div><button type="button" class="ibtn" data-act="tplEdit" data-v="${esc(x.id)}" aria-label="${esc(M.tplName(x) + ': ' + t('editTpl'))}">${edit.ICON.pen}</button></div>`).join('')}
      ${btn(t('freeWorkout'), 'free')}${btn('+ ' + t('newTpl'), 'tplNew')}</div></details>`
    + btn(t('addSport'), 'sport', '', 'block sportbtn'));
  $('#others').addEventListener('toggle', e => { S.more = e.target.open; });
}

/* ---------- Begrüßung ---------- */
let W = null;
function welcome() {
  if (!W) W = { goal: 3, places: LOCATIONS.map(([id, eq], i) => ({ id, on: i === 0, equipment: eq.slice() })) };
  paint($('#v-train'), `<section class="card"><h2>${esc(t('welcome'))}</h2><p>${esc(t('welcomeText'))}</p>${seg('lang', [['de', 'Deutsch'], ['en', 'English']], lang())}<p class="muted small">${esc(t('welcomeLocal'))}</p></section>
    <section class="card"><h2>${esc(t('whereTrain'))}</h2>${W.places.map((p, i) => toggle('wPlace', t('locNames')[p.id], p.on).replace('data-act="wPlace"', `data-act="wPlace" data-v="${i}"`) + (p.on ? `<div class="gear"><p class="muted small">${esc(t('whatThere'))}</p>${pills('wGear', EQUIPMENT.map(e => [i + '.' + e, t('equipment')[e]]), v => p.equipment.includes(v.split('.')[1]))}${p.equipment.length ? '' : `<p class="muted small">${esc(t('noGear'))}</p>`}</div>` : '')).join('')}</section>
    <section class="card"><h2>${esc(t('goalAsk'))}</h2><div class="stepper"><button type="button" data-act="wGoal" data-v="-1" aria-label="${esc(t('less'))}">−</button><b>${W.goal}</b><button type="button" data-act="wGoal" data-v="1" aria-label="${esc(t('more'))}">+</button></div></section>
    <button type="button" class="btn primary big" data-act="wGo">${esc(t('letsGo'))}</button>${btn(t('restore'), 'restore')}${btn(t('signInWith'), 'page', 'account')}`);
}
async function begin() {
  const on = W.places.filter(p => p.on); if (!on.length) return say(t('needPlace'), { err: true });
  try {
    await store.commit({ locations: on.map(p => ({ id: p.id, name: '', equipment: p.equipment, active: true })), templates: on.flatMap(p => neutralTemplates(p.id, p.equipment, uid)) });
    await store.setSettings({ weeklyGoal: W.goal });
  } catch (e) { return say(errText(e), { err: true }); }
  W = null; S.loc = null; changed(); scrollTo(0, 0); store.persistState(true);
}

export const reset = () => { S.tpl = null; S.short = false; S.loc = null; S.more = false; };
export const acts = {
  loc: v => { S.loc = v; S.tpl = null; render(); },
  short: () => { S.short = !S.short; render(); },
  tplPick: v => { S.tpl = v; S.more = false; render(); scrollTo(0, 0); },
  tplEdit: v => edit.editTemplate(v), tplNew: () => edit.newTemplate(S.loc), places: () => edit.places(), sport: () => edit.newSport(),
  start: () => { hush(); const { cur } = choice(); if (cur && cur.items.length) run.start({ title: M.tplName(cur), templateId: cur.id, locationId: S.loc, short: S.short && cur.items.length > 3, items: S.short ? cur.items.slice(0, 3) : cur.items }); },
  free: () => edit.pick({ locationId: S.loc, done: id => { const x = M.exercise(D, id); run.start({ title: t('freeWorkout'), templateId: null, locationId: S.loc, short: false, items: [{ exerciseId: id, sets: 3, low: x.low, high: x.high, restSec: D.settings.restSec || 90 }] }); } }),
  wPlace: v => { const p = W.places[+v]; p.on = !p.on; render(); },
  wGear: v => { const [i, e] = v.split('.'), p = W.places[+i]; p.equipment = p.equipment.includes(e) ? p.equipment.filter(x => x !== e) : p.equipment.concat(e); render(); },
  wGoal: v => { W.goal = Math.min(14, Math.max(1, W.goal + +v)); render(); }, wGo: begin,
};
