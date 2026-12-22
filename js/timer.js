// Ton, Vibration und wacher Bildschirm. Die Pause selbst steht als Endzeit im laufenden Training.
let ctx = null;

// Handys erlauben Ton erst nach einem Fingertipp, deshalb wird er bei jedem Tipp vorbereitet.
export function unlockSound() {
  if (ctx) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';       // iPhone: laufende Musik nicht unterbrechen
    ctx = new C();
    ctx.resume().then(() => ctx.suspend()).catch(() => {});
  } catch (e) { ctx = null; }
}
export async function ring() {
  try { if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch (e) { /* ohne Vibration */ }
  if (!ctx) return;
  try {
    await ctx.resume();
    for (const o of [0, .25, .5]) {
      const at = ctx.currentTime + .05 + o, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.value = 880;
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.4, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + .18);
      osc.connect(g).connect(ctx.destination); osc.start(at); osc.stop(at + .2);
    }
    setTimeout(() => { ctx.suspend().catch(() => {}); }, 1500);
  } catch (e) { /* ohne Ton */ }
}

let lock = null, want = false;
export async function keepAwake(on) {
  want = on;
  try {
    if (!on) { const l = lock; lock = null; if (l) await l.release(); return; }
    if (lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    const l = await navigator.wakeLock.request('screen');
    if (!want || lock) { l.release(); return; }
    lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; });
  } catch (e) { lock = null; }
}
