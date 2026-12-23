// Högerarmen som pekare. Handens läge jämfört med axeln styr, så det fungerar var spelaren än står.
const LS = 11, RS = 12, RW = 16, LH = 23, RH = 24;
const START = 0.3, STOP = 0.5;   // handen ska upp i axelhöjd för att börja peka, och ner mot magen för att sluta
const STILL = 0.17;              // så mycket får handen röra sig (i bållängder) och ändå räknas som stilla
export function createPointer() {
  let p = null, seen = -1e9, last = 0, ax = 0, ay = 0, still = 0;
  return {
    reset() { p = null; still = 0; },
    // Ger { x, y, still, live } eller null när armen hänger ner. x och y är 0..1 på skärmen men kan hamna utanför.
    // still = hur länge handen varit stilla i ms, live = handen syns just nu.
    update(lm, aspect, t) {
      const dt = Math.min(100, t - last); last = t;
      const w = lm?.[RW], ok = lm && [LS, RS, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.4) && (w.visibility ?? 1) > 0.5 && w.x > 0 && w.x < 1 && w.y > 0 && w.y < 1;
      if (ok) {
        const T = Math.hypot((lm[LS].x + lm[RS].x - lm[LH].x - lm[RH].x) / 2 * aspect, (lm[LS].y + lm[RS].y - lm[LH].y - lm[RH].y) / 2) || 1;
        const out = (lm[RS].x - w.x) * aspect / T, down = (w.y - lm[RS].y) / T;
        if (down > (p ? STOP : START)) { this.reset(); return null; }
        const x = (out + 0.6) / 1.5, y = down + 0.7; seen = t;
        if (!p) p = { x, y };
        else { const a = Math.max(0.14, Math.min(0.75, Math.hypot(x - p.x, y - p.y) * 4)); p = { x: p.x + (x - p.x) * a, y: p.y + (y - p.y) * a }; } // lugn när handen är still, snabb annars
        if (Math.hypot((p.x - ax) * 1.5, p.y - ay) > STILL) { ax = p.x; ay = p.y; still = 0; } else still += dt;
        return { ...p, still, live: true };
      }
      if (t - seen > 350) this.reset();
      return p && { ...p, still, live: false };
    },
  };
}
