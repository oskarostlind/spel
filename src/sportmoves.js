// Rörelser som bara sporterna behöver: läge i sidled, händernas läge och sparkar.
// Slag, hopp och duck kommer från moves.js. Mått i bållängder, som där.
export const KICK = {
  lift: 0.3,        // foten upp från golvet i bilden
  liftMs: 280,      // ... så här snabbt
  speed: 5.2,       // eller fotens fart, bållängder per sekund, när andra foten står still
  speedMs: 110,
  still: 0.16,      // stödfoten får röra sig högst så här mycket
  body: 0.2,        // höften får inte åka upp samtidigt (hopp) eller i sidled (kliv)
  high: 1.1,        // så hög spark räknas även i farten, med stödfoten nära golvet (highStand)
  highStand: 0.3,
  cooldownMs: 900,
};
// Klubbsving: händerna sveper åt samma håll framför kroppen. Mäts i sidled från axlarna, så att kliv inte räknas.
// Hålls händerna ihop som runt en klubba räcker ett kort svep (grip). Annars krävs större rörelse (first, second), eller en hand tvärs över kroppen (one).
// seen är lågt satt: står man vriden i sidled, som man gör i hockey, skymmer kroppen den ena handen.
// Den som redan står med klubban åt sidan skjuter direkt därifrån. Det syns på att axlarna öppnas (open) eller att båda händerna rycker till åt sidan eller uppåt (burst på burstMs).
// Ett kort svep bort från viloläget kan vara uppladdningen. Då väntar vi waitMs på själva skottet, som går tillbaka genom viloläget.
export const SWING = { seen: 0.2, near: 0.75, grip: 0.4, gripMin: 0.2, first: 0.75, second: 0.4, one: 0.9, ms: 330, cooldownMs: 600, restMs: 1800, off: 0.1, waitMs: 300, turned: 0.5, burst: 0.85, burstMs: 190, path: 0.9, open: 0.09 };
// Kast: händerna går uppåt i ett snabbt drag och slutar ovanför axlarna. Mäts från axlarna, så hopp och duck räknas inte.
// Med två händer räcker ansiktshöjd. Med en hand krävs ett längre och snabbare drag, så att man kan klia sig eller vinka.
export const THROW = { again: 0.4, top: 0.08, rise: 0.42, riseMs: 400, oneTop: 0.55, oneRise: 1, oneMs: 300, cooldownMs: 700 };
const LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24, FOOT = { left: 27, right: 28 };
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function createSportMoves(limits = {}) {
  const K = { ...KICK, ...limits };
  let home, still, hist, feet, lastKick, armed, x, hands, feetSeen, sweep, lastSwing, lifts, lastThrow, loaded, rests, pending, peak;
  function reset() { home = null; still = 0; hist = []; feet = []; lastKick = -1e9; armed = true; x = 0; hands = null; feetSeen = -1e9; sweep = []; lastSwing = -1e9; lifts = []; lastThrow = -1e9; loaded = true; rests = []; pending = 0; peak = -9; }
  reset();
  // settling: spelet har inte börjat än, så mitten får flyttas fritt.
  // Ger x (spelets meter, + är spelarens höger), hands ({x, y} från axlarna, + är höger och uppåt), kick, swing och feet (syns fötterna?).
  // quick: stora svep räknas direkt i stället för att vänta ut en uppladdning (tennis, där tajmingen avgör).
  function update(lm, aspect, t, settling = false, quick = false) {
    const out = { x, hands, kick: null, swing: false, throw: false, feet: t - feetSeen < 900 }, vis = i => (lm[i].visibility ?? 1) > 0.5;
    if (!lm || ![LS, RS, LH, RH].every(vis)) { feet = []; sweep = []; pending = 0; return out; }
    const hx = (lm[LH].x + lm[RH].x) / 2 * aspect, hy = (lm[LH].y + lm[RH].y) / 2, sx = (lm[LS].x + lm[RS].x) / 2 * aspect, sy = (lm[LS].y + lm[RS].y) / 2;
    hist.push({ t, hx, hy, T: Math.hypot(sx - hx, sy - hy) }); while (t - hist[0].t > 20000) hist.shift();
    const T = median(hist.slice(-45).map(h => h.T)) || 1;
    // Under introt är mitten där spelaren står just nu, så det gör inget om hen är på väg till sin plats.
    // Sedan ligger mitten still, så att siktet inte glider när spelaren står kvar åt sidan. Den justeras bara sakta:
    // mot mitten av det område spelaren rör sig över, eller efter lång tid på samma ställe.
    const dt = Math.min(200, t - (hist.at(-2)?.t ?? t)) / 1000, recent = median(hist.filter(h => t - h.t < 500).map(h => h.hx));
    if (home === null || settling) { home = recent; still = t; if (settling) hist = hist.filter(h => t - h.t < 1500); }
    else {
      const xs = hist.map(h => h.hx).sort((p, q) => p - q), lo = xs[xs.length * 0.05 | 0], hi = xs[xs.length * 0.95 | 0], off = Math.abs(hx - home) / T; if (off < 0.25) still = t;
      if ((hi - lo) / T > 0.9 && t - hist[0].t > 5000) home += ((lo + hi) / 2 - home) * Math.min(1, dt * 0.12); else if (t - still > 25000) home += (recent - home) * Math.min(1, dt * 0.15);
    }
    x += (Math.max(-2.4, Math.min(2.4, -(hx - home) / T * 1.6)) - x) * 0.5; out.x = x;
    const hand2 = i => ({ x: -(lm[i].x * aspect - sx) / T, y: (sy - lm[i].y) / T });
    const hand = i => (lm[i].visibility ?? 1) > 0.35 ? { x: -(lm[i].x * aspect - sx) / T, y: (sy - lm[i].y) / T } : null;
    out.hands = hands = { left: hand(LW) || hands?.left || null, right: hand(RW) || hands?.right || null };

    if ([LW, RW].every(i => (lm[i].visibility ?? 1) > SWING.seen)) {
      const now = { t, l: hand2(LW), r: hand2(RW) }; now.w = Math.abs(lm[LS].x - lm[RS].x) * aspect / T; now.lv = lm[LW].visibility ?? 1; now.rv = lm[RW].visibility ?? 1; now.grip = Math.hypot(now.l.x - now.r.x, now.l.y - now.r.y) < SWING.near;
      sweep.push(now); while (t - sweep[0].t > SWING.ms) sweep.shift(); rests.push(now); while (t - rests[0].t > SWING.restMs) rests.shift();
      // Skyms en hand gissar modellen var den är, så då räknas bara den hand som syns.
      const use = (p, q) => Math.min(p.lv, q.lv) < 0.55 && Math.min(p.rv, q.rv) > 0.55 ? 'r' : Math.min(p.rv, q.rv) < 0.55 && Math.min(p.lv, q.lv) > 0.55 ? 'l' : null, mid = (p, k) => k ? p[k].x : (p.l.x + p.r.x) / 2;
      const k0 = use(now, now), rest = median(rests.map(q => mid(q, k0))), need = SWING.grip * (Math.min(...sweep.map(q => q.w)) < SWING.turned ? 0.65 : 1);
      // Hur långt varje hand har rört sig på burstMs, även när de rör sig åt olika håll i samma slagskott.
      const quickly = []; for (const q of sweep) if (t - q.t <= SWING.burstMs && (q === now || !quickly.length || q.t - quickly.at(-1).t >= 55)) quickly.push(q); // glest, så att darr mellan bilder inte räknas
      const run = h => quickly.reduce((sum, q, i) => i ? sum + Math.hypot(q[h].x - quickly[i - 1][h].x, q[h].y - quickly[i - 1][h].y) : 0, 0), pl = run('l'), pr = run('r');
      const held = sweep[0].grip; // händerna var ihop som runt en klubba när rörelsen började
      let hit = !quick && held && (pl + pr) / 2 > SWING.path && Math.min(pl, pr) > 0.4, load = 0;
      for (const q of sweep) {
        const k = use(now, q), from = mid(q, k), l = (k ? now[k].x - q[k].x : now.l.x - q.l.x), r = (k ? l : now.r.x - q.r.x), a = Math.max(Math.abs(l), Math.abs(r)), b = Math.min(Math.abs(l), Math.abs(r)), up = Math.abs(now.l.y + now.r.y - q.l.y - q.r.y) / 2, d = mid(now, k) - from;
        const both = !k && l * r > 0 && a > SWING.first && b > SWING.second, grip = l * r > 0 && now.grip && q.grip && Math.abs(d) > need && b > need / 2 && up < Math.abs(d) * (now.w - q.w > SWING.open ? 3.5 : 1);
        // Med en hand: tvärs över kroppen, och mer i sidled än i höjdled. Att bara lyfta armen räknas inte.
        const one = ['l', 'r'].some(k => Math.abs(now[k].x - q[k].x) > SWING.one && now[k].x * q[k].x < 0 && Math.abs(now[k].x) > 0.2 && Math.abs(q[k].x) > 0.2 && Math.abs(now[k].y - q[k].y) < Math.abs(now[k].x - q[k].x) * 0.7);
        const lx = now.l.x - q.l.x, ly = now.l.y - q.l.y, rx = now.r.x - q.r.x, ry = now.r.y - q.r.y, bx = (lx + rx) / 2, by = (ly + ry) / 2;
        if (!quick && held && t - q.t <= SWING.burstMs && Math.hypot(bx, by) > SWING.burst && lx * rx + ly * ry > 0 && by > -Math.abs(bx) * 0.5) { hit = true; break; }
        if (!both && !one && !grip) continue;
        if (quick && (both || one) || (rest - from) * d > 0 && Math.abs(rest - from) > SWING.off || now.w - q.w > SWING.open && q.w < 0.62) hit = true; else load = 1;
      }
      if (t - lastSwing > SWING.cooldownMs) { if (!hit && load && !pending) pending = t; if (hit || pending && t - pending > SWING.waitMs) { out.swing = true; lastSwing = t; pending = 0; } } else pending = 0;
    } else { sweep = []; pending = 0; }

    // Händerna får sticka ut ovanför bilden, så länge armbågarna syns i axelhöjd eller högre.
    const up = (w, e) => (lm[w].visibility ?? 1) > SWING.seen ? (sy - lm[w].y) / T : lm[w].y < 0.05 && vis(e) && lm[e].y < sy + 0.1 * T ? Math.max(1, (sy - lm[w].y) / T) : null;
    const l = up(LW, 13), r = up(RW, 14); if (l !== null && r !== null) {
      const now = { t, l, r, hi: Math.max(l, r) }; lifts.push(now); while (t - lifts[0].t > THROW.riseMs) lifts.shift();
      peak = Math.max(peak, now.hi); if (now.hi < peak - THROW.again) loaded = true; // händerna måste ner igen mellan två kast
      const two = Math.min(l, r) > THROW.top && lifts.some(q => l - q.l > THROW.rise && r - q.r > THROW.rise);
      const one = ['l', 'r'].some(k => now[k] > THROW.oneTop && lifts.some(q => t - q.t <= THROW.oneMs && now[k] - q[k] > THROW.oneRise));
      if (loaded && (two || one) && t - lastThrow > THROW.cooldownMs) { out.throw = true; lastThrow = t; loaded = false; peak = now.hi; }
    }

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
      const high = lift(s) > K.high && Math.abs(lift(o)) < K.highStand && hop < K.body;
      if (!high && (stand > K.still || hop > K.body || side > K.body)) continue;
      const force = Math.max(Math.min(lift(s) / K.lift, (a[s][1] - f[s][1]) / T / (K.lift * 0.7)), move(b, s) / ((t - b.t) / 1000) / K.speed);
      if (force > 1 && (!best || force > best.force)) best = { s, force };
    }
    if (best && armed && t - lastKick > K.cooldownMs) { out.kick = best.s; lastKick = t; armed = false; }
    return out;
  }
  return { update, reset };
}
