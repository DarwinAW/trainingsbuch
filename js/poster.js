// Wochenbild zum Teilen, in den Farben der gewählten Farbwelt.
import { $, esc, isoDay, isoWeek } from './util.js';
import { t, fmtNum, fmtTiny } from './i18n.js';
import { GROUPS } from './catalog.js';
import * as store from './store.js';
import * as M from './model.js';
import { dialog, say, shareFile } from './ui.js';

const D = store.data, W = 1080, H = 1350, A = '"Anton",Impact,sans-serif', N = '"Barlow Condensed","Arial Narrow",sans-serif', F = '"Figtree",system-ui,sans-serif';
function draw(offset, logo) {
  const w = M.week(D, offset), goal = D.settings.weeklyGoal || 3, css = getComputedStyle(document.documentElement), c = n => css.getPropertyValue('--' + n).trim();
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const put = (s, px, py, font, col, max, align = 'left') => { x.font = font; x.fillStyle = col; x.textAlign = align; x.fillText(s, px, py, max); };
  x.fillStyle = c('bg'); x.fillRect(0, 0, W, H); x.fillStyle = c('main'); x.fillRect(0, 0, W, 16); x.fillRect(0, H - 16, W, 16);
  x.save(); x.beginPath(); x.arc(190, 215, 128, 0, 7); x.clip(); x.drawImage(logo, 62, 87, 256, 256); x.restore();
  put('TRAININGSBUCH', 360, 150, `700 38px ${N}`, c('muted')); put(t('weekNo', isoWeek(w.from)).toUpperCase(), 356, 285, `140px ${A}`, c('ink'), 660); put(`${fmtTiny(isoDay(w.from))} – ${fmtTiny(isoDay(w.to))} ${w.to.getFullYear()}`, 360, 338, `600 36px ${F}`, c('muted'));
  [[`${w.strength} / ${goal}`, t('strengthN')], [String(w.sets), t('sets')], [t('tons', fmtNum(w.volume / 1000, 1)), t('moved')], [t('minutes', w.sportMin), t('sportMin')]].forEach(([v, l], i) => {
    const px = 60 + i % 2 * 490, py = 400 + (i >> 1) * 190;
    x.fillStyle = c('surface'); x.fillRect(px, py, 470, 170); x.strokeStyle = c('line'); x.lineWidth = 4; x.strokeRect(px + 2, py + 2, 466, 166);
    put(v, px + 32, py + 106, `700 100px ${N}`, c('hi'), 400); put(l, px + 34, py + 148, `600 30px ${F}`, c('muted'), 400);
  });
  x.fillStyle = c('main'); x.fillRect(0, 800, W, 92); put(t('perGroup').toUpperCase(), 60, 868, `54px ${A}`, c('on-main'), 960);
  const g = GROUPS.filter(k => w.groups[k] > 0).sort((a, b) => w.groups[b] - w.groups[a]).slice(0, 5), top = Math.max(20, ...g.map(k => w.groups[k]));
  g.forEach((k, i) => { const y = 930 + i * 60; put(t('groups')[k], 60, y + 32, `600 32px ${F}`, c('ink'), 340); x.fillStyle = c('raised'); x.fillRect(420, y + 6, 480, 32); x.fillStyle = c('main'); x.fillRect(420, y + 6, 480 * w.groups[k] / top, 32); put(fmtNum(w.groups[k], 1), 1020, y + 36, `700 42px ${N}`, c('ink'), 110, 'right'); });
  if (!g.length) put(t('imgNone'), 60, 965, `600 34px ${F}`, c('muted'), 960);
  const n = M.weekRecords(D, w).length;
  put((n ? '★ ' + t('imgRecords', n) : t('imgStreak', M.streak(D, goal))).toUpperCase(), 60, 1300, `50px ${A}`, c('hi'), 960);
  return cv;
}
export async function open(offset) {
  const logo = new Image(); logo.src = 'icons/icon-512.png';
  await Promise.all([logo.decode(), ...[`140px ${A}`, `700 40px ${N}`, `600 32px ${F}`].map(f => document.fonts.load(f))]);
  const cv = draw(offset, logo), blob = await new Promise(r => cv.toBlob(r, 'image/png')), url = URL.createObjectURL(blob);
  dialog({ title: t('weekImage'), form: true, main: t('share'), html: () => `<img class="poster" src="${esc(url)}" alt="${esc(t('weekImage'))}">`, closed: () => URL.revokeObjectURL(url),
    go: async () => { const r = await shareFile(blob, `trainingsbuch-${isoDay(M.week(D, offset).from)}.png`, 'Trainingsbuch'); if (r !== 'cancelled') say(t(r === 'saved' ? 'imgSaved' : 'imgShared')); } });
  return $('#dBody img');
}
