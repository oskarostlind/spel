// Boxning: snabba slagserier, duckningar och undanglidningar. Ren logik, så den går att testa utan kamera.
// Mäts i bållängder från axlarna. Står telefonen på golvet pekar en rak arm uppåt i bilden, står den högt blir armen kort i stället.
// Gemensamt för alla slag är att armbågen lämnar revbenen och far uppåt. När handen dras tillbaka faller den, så återgången räknas aldrig som ett slag.
export const BOX = {
  seen: 0.25,                // så säkert måste armen synas
  ms: 200,                   // så långt bakåt i tiden tittar vi
  lift: 0.24, reach: 0.5,    // armbågens och handens rörelse i ett vanligt slag. Tillsammans ska de nå 1.
  liftMin: 0.1, reachMin: 0.22,
  pace: 2.2,                 // handens fart, bållängder per sekund
  hook: 0.55, hookMs: 150,   // krok med redan lyft armbåge: handen sveper in mot mitten
  pushLift: 0.13, pushShort: 0.12, // kameran i brösthöjd: ett rakt slag syns bara som att armbågen lyfts och armen blir kortare
  sameMs: 300, otherMs: 90,  // kortaste tid mellan två slag, samma hand och andra handen
  drag: 1.35,                // direkt efter ett slag måste andra handen röra sig tydligare, för den följer gärna med
  back: 0.45,                // så stor del av lyftet ska armbågen falla tillbaka innan handen kan slå igen
  duck: 0.36, duckOff: 0.2, lean: 0.3, leanOff: 0.16, baseMs: 5000,
};
const NOSE = 0, LS = 11, RS = 12, LH = 23, RH = 24, ARM = { left: [13, 15], right: [14, 16] }, SH = { left: LS, right: RS }, SIDES = ['left', 'right'], other = s => s === 'left' ? 'right' : 'left';
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

export function createBoxMoves(limits = {}) {
  const K = { ...BOX, ...limits }; let hist, base, hit, from, last, duck, lean;
  function reset() { hist = []; base = []; hit = { left: null, right: null }; from = { left: 0, right: 0 }; last = { t: -1e9, side: null }; duck = false; lean = 0; }
  reset();
  // Ger { punches: ['left' | 'right'], duck, lean }. lean är -1 när spelaren glider åt vänster, 1 åt höger och 0 däremellan.
  function update(lm, aspect, t) {
    const out = { punches: [], duck, lean };
    if (!lm || ![LS, RS, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.5)) { hist = []; if (base.length && t - base.at(-1).t > 700) { duck = out.duck = false; lean = out.lean = 0; } return out; }
    const sx = (lm[LS].x + lm[RS].x) / 2 * aspect, sy = (lm[LS].y + lm[RS].y) / 2, size = Math.hypot(sx - (lm[LH].x + lm[RH].x) / 2 * aspect, sy - (lm[LH].y + lm[RH].y) / 2);
    base.push({ t, sx, sy, size, nx: lm[NOSE].x * aspect }); while (t - base[0].t > K.baseMs) base.shift();
    const mid = k => median(base.map(q => q[k])), T = mid('size') || 1;
    if (base.length > 10) {
      const down = (sy - mid('sy')) / T, side = -((sx - mid('sx')) + (lm[NOSE].x * aspect - mid('nx'))) / 2 / T; // kamerabilden är ospeglad
      duck = duck ? down > K.duckOff : down > K.duck; if (Math.abs(side) > K.lean) lean = Math.sign(side); else if (Math.abs(side) < K.leanOff || Math.sign(side) !== lean) lean = 0;
      out.duck = duck; out.lean = lean;
    }
    const now = { t }; for (const s of SIDES) { const [e, w] = ARM[s].map(i => lm[i]); now[s] = { x: -(w.x * aspect - sx) / T, y: (sy - w.y) / T, e: (sy - e.y) / T, len: (Math.hypot((lm[SH[s]].x - e.x) * aspect, lm[SH[s]].y - e.y) + Math.hypot((e.x - w.x) * aspect, e.y - w.y)) / T, v: Math.min(w.visibility ?? 1, e.visibility ?? 1) }; }
    if (hist.length && t - hist.at(-1).t > 300) hist = []; hist.push(now); while (t - hist[0].t > K.ms) hist.shift();

    const force = { left: 0, right: 0 }, rise = { left: 0, right: 0 };
    for (const s of SIDES) {
      const n = now[s], inward = s === 'left' ? 1 : -1; if (n.v < K.seen) continue;
      for (const q of hist) {
        const p = q[s], ms = t - q.t; if (ms < 25 || p.v < K.seen || q.t < from[s]) continue; // rörelsen före förra slagets slut räknas inte en gång till
        const lift = n.e - p.e, reach = Math.hypot(n.x - p.x, n.y - p.y); let f = 0;
        if (lift > K.liftMin && reach > K.reachMin && reach / ms * 1000 > K.pace) f = (lift / K.lift + reach / K.reach) / 2;
        const shrink = p.len - n.len; if (lift > K.pushLift && shrink > K.pushShort && n.y > -0.7) f = Math.max(f, (lift / K.pushLift + shrink / K.pushShort) / 2.4);
        const sweep = (n.x - p.x) * inward; if (ms <= K.hookMs && sweep > K.hook && Math.abs(n.y - p.y) < sweep && n.e > -0.4) f = Math.max(f, sweep / K.hook);
        if (f > force[s]) { force[s] = f; rise[s] = lift; }
      }
      const h = hit[s]; if (h) { h.top = Math.max(h.top, n.e); h.far = Math.max(h.far, n.x * inward); if (h.top - n.e > Math.max(0.12, h.rise * K.back) || h.far - h.x0 > 0.2 && h.far - n.x * inward > 0.3) { hit[s] = null; from[s] = t; } }
    }
    // Båda armarna upp samtidigt är jubel eller att man höjer garden, inte slag.
    const both = Math.min(force.left, force.right) > 0.6 && Math.min(force.left, force.right) > Math.max(force.left, force.right) * 0.6;
    for (const s of SIDES) {
      const wait = t - last.t; if (both || force[s] < 1 || force[s] < force[other(s)] || hit[s]) continue;
      if (last.side === s ? wait < K.sameMs : wait < K.otherMs || wait < 260 && force[s] < K.drag) continue;
      const x0 = now[s].x * (s === 'left' ? 1 : -1); hit[s] = { top: now[s].e, x0, far: x0, rise: rise[s] }; last = { t, side: s }; out.punches.push(s);
    }
    return out;
  }
  return { update, reset };
}
