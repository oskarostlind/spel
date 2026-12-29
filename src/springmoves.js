// Springbanan: hur fort spelaren springer på stället och vilken fil hen står i. Hoppen kommer från moves.js.
// Mått i bållängder (axel till höft), som i moves.js, så gränserna passar både barn och vuxna.
export const RUN = {
  knee: 0.12, foot: 0.17, bob: 0.055,   // så mycket måste knäna, fötterna eller kroppen vända för att räknas som ett steg
  ms: 1500,                            // stegen räknas över så här lång tid
  least: 3,                            // färre steg än så är ett kliv åt sidan, inte löpning
  full: 2.4,                           // steg per sekund som ger full fart. Lågt satt: ett trött barn ska också komma fram
  gapMs: 850,                          // längre paus mellan två steg bryter löpningen
  holdMs: 700,                         // farten ligger kvar en stund, så att ett hopp inte bromsar
  calmMs: 55,                          // signalerna jämnas ut så här mycket, så att mätbrus inte blir steg
  laneIn: 0.42, laneOut: 0.24,         // så långt åt sidan byter man fil, och så nära mitten är man tillbaka
};
const LS = 11, RS = 12, LH = 23, RH = 24, LK = 25, RK = 26, LF = 27, RF = 28;
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
// Säger till varje gång en signal har vänt och rört sig minst så långt tillbaka.
function turns(least) { let dir = 0, top = null; return { reset() { dir = 0; top = null; }, push(v) { if (top === null) { top = v; return false; } if (dir >= 0 && v > top || dir < 0 && v < top) { top = v; if (!dir) dir = 1; return false; } if (Math.abs(v - top) < least) return false; dir = v > top ? 1 : -1; top = v; return true; } }; }

export function createSpringMoves(limits = {}) {
  const K = { ...RUN, ...limits }, sig = { knee: turns(K.knee), foot: turns(K.foot), bob: turns(K.bob) };
  let smooth, steps, hist, home, u, lane, pace, ranAt, awayAt;
  function reset() { smooth = {}; steps = { knee: [], foot: [], bob: [] }; for (const k in sig) sig[k].reset(); hist = []; home = null; u = 0; lane = 0; pace = 0; ranAt = -1e9; awayAt = 0; }
  reset();
  // settling: banan har inte börjat, så mitten är där spelaren står just nu.
  function update(lm, aspect, t, settling = false) {
    const vis = (i, v = 0.5) => (lm[i].visibility ?? 1) > v; if (!lm || ![LS, RS, LH, RH].every(i => vis(i))) return { lane, pace, u };
    const hx = (lm[LH].x + lm[RH].x) / 2 * aspect, hy = (lm[LH].y + lm[RH].y) / 2, sx = (lm[LS].x + lm[RS].x) / 2 * aspect, sy = (lm[LS].y + lm[RS].y) / 2;
    const dt = Math.min(200, t - (hist.at(-1)?.t ?? t)) / 1000; hist.push({ t, hx, T: Math.hypot(sx - hx, sy - hy) }); while (t - hist[0].t > 1500) hist.shift(); const T = median(hist.map(h => h.T)) || 1;
    // Löpning: knäna och fötterna går upp växelvis, och kroppen guppar två vändningar per steg. Den tydligaste signalen gäller.
    const mark = (k, v) => { smooth[k] = smooth[k] === undefined ? v / T : smooth[k] + (v / T - smooth[k]) * Math.min(1, dt * 1000 / K.calmMs); if (sig[k].push(smooth[k])) steps[k].push(t); };
    if (vis(LK, 0.4) && vis(RK, 0.4)) mark('knee', lm[LK].y - lm[RK].y); if (vis(LF) && vis(RF)) mark('foot', lm[LF].y - lm[RF].y); mark('bob', (hy + sy) / 2);
    let rate = 0;
    for (const k in steps) { const a = steps[k]; while (a.length && t - a[0] > K.ms) a.shift(); if (a.length < K.least * (k === 'bob' ? 2 : 1) || t - a.at(-1) > K.gapMs || a.some((q, i) => i && q - a[i - 1] > K.gapMs)) continue; rate = Math.max(rate, (a.length - 1) / Math.max(0.5, (a.at(-1) - a[0]) / 1000) / (k === 'bob' ? 2 : 1)); }
    const want = Math.min(1, rate / K.full); if (want >= pace) ranAt = t; if (want > pace) pace += (want - pace) * Math.min(1, dt * 5); else if (t - ranAt > K.holdMs) pace += (want - pace) * Math.min(1, dt * 1.6);
    // Filen: mitten följer sakta med, för den som springer på stället vandrar lite utan att märka det. Den som står kvar i en sidofil får behålla den.
    if (home === null || settling) home = median(hist.filter(h => t - h.t < 600).map(h => h.hx));
    u += (-(hx - home) / T - u) * 0.5; // bilden är ospeglad
    const side = Math.sign(u), was = lane; lane = lane && side === lane ? (Math.abs(u) < K.laneOut ? 0 : lane) : Math.abs(u) > K.laneIn ? side : 0; if (lane !== was) awayAt = t;
    if (!settling) { if (!lane) home += (hx - home) * Math.min(1, dt * 0.12); else if (t - awayAt > 14000 && Math.abs(u) > K.laneIn + 0.12) home += (hx - home) * Math.min(1, dt * 0.08); }
    return { lane, pace, u };
  }
  return { update, reset };
}
