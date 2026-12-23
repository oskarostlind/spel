// Rörelser som bara sporterna behöver: läge i sidled, händernas läge och sparkar.
// Slag, hopp och duck kommer från moves.js. Mått i bållängder, som där.
export const KICK = {
  lift: 0.3,        // foten upp från golvet i bilden
  liftMs: 280,      // ... så här snabbt
  speed: 5.2,       // eller fotens fart, bållängder per sekund, när andra foten står still
  speedMs: 110,
  still: 0.16,      // stödfoten får röra sig högst så här mycket
  body: 0.2,        // höften får inte åka upp samtidigt (hopp) eller i sidled (kliv)
  cooldownMs: 900,
};
// Klubbsving: båda händerna sveper åt samma håll framför kroppen. Mäts i sidled från axlarna, så att kliv inte räknas.
export const SWING = { first: 0.75, second: 0.4, one: 0.9, ms: 330, cooldownMs: 700 };
const LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24, FOOT = { left: 27, right: 28 };
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function createSportMoves(limits = {}) {
  const K = { ...KICK, ...limits };
  let home, still, begun, hist, feet, lastKick, armed, x, hands, feetSeen, sweep, lastSwing;
  function reset() { home = null; still = null; begun = false; hist = []; feet = []; lastKick = -1e9; armed = true; x = 0; hands = null; feetSeen = -1e9; sweep = []; lastSwing = -1e9; }
  reset();
  // Ger x (spelets meter, + är spelarens höger), hands ({x, y} från axlarna, + är höger och uppåt), kick, swing och feet (syns fötterna?).
  function update(lm, aspect, t) {
    const out = { x, hands, kick: null, swing: false, feet: t - feetSeen < 900 }, vis = i => (lm[i].visibility ?? 1) > 0.5;
    if (!lm || ![LS, RS, LH, RH].every(vis)) { feet = []; sweep = []; return out; }
    const hx = (lm[LH].x + lm[RH].x) / 2 * aspect, hy = (lm[LH].y + lm[RH].y) / 2, sx = (lm[LS].x + lm[RS].x) / 2 * aspect, sy = (lm[LS].y + lm[RS].y) / 2;
    hist.push({ t, hx, hy, T: Math.hypot(sx - hx, sy - hy) }); while (t - hist[0].t > 20000) hist.shift();
    const T = median(hist.slice(-45).map(h => h.T)) || 1;
    // Utgångsläget är medianen under introt. Sedan följer det bara små rörelser nära mitten, så att siktet
    // ligger kvar när spelaren står still åt sidan. Först efter lång tid på samma ställe flyttas mitten dit.
    const now = median(hist.filter(h => t - h.t < 2000).map(h => h.hx)), dt = Math.min(200, t - (hist.at(-2)?.t ?? t)) / 1000;
    if (home === null || t - hist[0].t < 2000 && !begun) home = now;
    else { begun = true; const off = Math.abs(hx - home) / T; if (off < 0.25) { still = t; home += (now - home) * Math.min(1, dt * 0.05); } else if (t - (still ?? t) > 25000) home += (now - home) * Math.min(1, dt * 0.15); }
    x += (Math.max(-2.4, Math.min(2.4, -(hx - home) / T * 1.6)) - x) * 0.5; out.x = x;
    const hand = i => (lm[i].visibility ?? 1) > 0.35 ? { x: -(lm[i].x * aspect - sx) / T, y: (sy - lm[i].y) / T } : null;
    out.hands = hands = { left: hand(LW) || hands?.left || null, right: hand(RW) || hands?.right || null };

    if ([LW, RW].every(vis)) {
      const now = { t, l: hands.left, r: hands.right }; sweep.push(now); while (t - sweep[0].t > SWING.ms) sweep.shift();
      for (const q of sweep) {
        const l = now.l.x - q.l.x, r = now.r.x - q.r.x, a = Math.max(Math.abs(l), Math.abs(r)), b = Math.min(Math.abs(l), Math.abs(r));
        const both = l * r > 0 && a > SWING.first && b > SWING.second;
        // Med en hand: tvärs över kroppen, och mer i sidled än i höjdled. Att bara lyfta armen räknas inte.
        const one = ['l', 'r'].some(k => Math.abs(now[k].x - q[k].x) > SWING.one && now[k].x * q[k].x < 0 && Math.abs(now[k].x) > 0.2 && Math.abs(q[k].x) > 0.2 && Math.abs(now[k].y - q[k].y) < Math.abs(now[k].x - q[k].x) * 0.7);
        if ((both || one) && t - lastSwing > SWING.cooldownMs) { out.swing = true; lastSwing = t; }
      }
    } else sweep = [];

    const ok = ['left', 'right'].every(s => vis(FOOT[s]) && lm[FOOT[s]].y < 1.02); if (!ok) { feet = []; return out; }
    feetSeen = t; out.feet = true;
    const f = { t, hx, hy }; for (const s of ['left', 'right']) f[s] = [lm[FOOT[s]].x * aspect, lm[FOOT[s]].y];
    feet.push(f); while (t - feet[0].t > 1600) feet.shift();
    if (t - feet[0].t < 350) return out;
    const ago = ms => { let q = feet[0]; for (const p of feet) if (t - p.t >= ms * 0.9) q = p; return q; }, a = ago(K.liftMs), b = ago(K.speedMs), move = (p, s) => Math.hypot(f[s][0] - p[s][0], f[s][1] - p[s][1]) / T;
    const floor = s => median(feet.map(p => p[s][1])), lift = s => (floor(s) - f[s][1]) / T;
    if (lift('left') < 0.12 && lift('right') < 0.12 && move(b, 'left') < 0.15 && move(b, 'right') < 0.15) armed = true;
    let best = null;
    for (const [s, o] of [['left', 'right'], ['right', 'left']]) {
      const hop = (a.hy - f.hy) / T, side = Math.abs(f.hx - a.hx) / T, stand = Math.max(move(a, o), Math.abs(lift(o)));
      if (stand > K.still || hop > K.body || side > K.body) continue;
      const force = Math.max(Math.min(lift(s) / K.lift, (a[s][1] - f[s][1]) / T / (K.lift * 0.7)), move(b, s) / ((t - b.t) / 1000) / K.speed);
      if (force > 1 && (!best || force > best.force)) best = { s, force };
    }
    if (best && armed && t - lastKick > K.cooldownMs) { out.kick = best.s; lastKick = t; armed = false; }
    return out;
  }
  return { update, reset };
}
