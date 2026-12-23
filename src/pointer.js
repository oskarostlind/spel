// Högerarmen som pekare. Handens läge jämfört med axeln styr, så det fungerar var spelaren än står.
const NOSE = 0, LS = 11, RS = 12, RW = 16, LH = 23, RH = 24;
export function createPointer() {
  let p = null, seen = -1e9;
  return {
    reset() { p = null; },
    // Ger { x, y } i 0..1 på skärmen, eller null när armen hänger ner.
    update(lm, aspect, t) {
      const ok = lm && [LS, RS, RW, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.4);
      if (ok) {
        const T = Math.hypot((lm[LS].x + lm[RS].x - lm[LH].x - lm[RH].x) / 2 * aspect, (lm[LS].y + lm[RS].y - lm[LH].y - lm[RH].y) / 2) || 1;
        const out = (lm[RS].x - lm[RW].x) * aspect / T, down = (lm[RW].y - lm[RS].y) / T;
        if (down < (p ? 0.85 : 0.7)) {
          seen = t; const x = Math.max(0, Math.min(1, (out + 0.6) / 1.5)), y = Math.max(0, Math.min(1, (down + 0.75) / 1.25));
          if (!p) p = { x, y };
          else { const a = Math.max(0.14, Math.min(0.75, Math.hypot(x - p.x, y - p.y) * 4)); p = { x: p.x + (x - p.x) * a, y: p.y + (y - p.y) * a }; } // lugn när handen är still, snabb annars
          return p;
        }
      }
      if (t - seen > 350) p = null;
      return p;
    },
  };
}
