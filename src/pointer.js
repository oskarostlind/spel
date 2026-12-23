// Handen som pekare, vilken arm som helst. Handens läge jämfört med axeln styr, så det fungerar var spelaren än står.
// Hela skärmen nås med handen mellan bröst- och ansiktshöjd, så armen behöver aldrig sträckas eller hållas högt.
const LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24;
const START = 0.42, STOP = 0.62;                       // handen upp i brösthöjd för att börja peka, ner mot magen för att sluta
const BOX = { in: 0.35, w: 1.15, up: 0.45, h: 0.85 };  // rutan framför kroppen som blir skärmen, i bållängder från axeln
const STILL = 0.16;                                    // så mycket får handen röra sig (i bållängder) och ändå räknas som stilla
const TOGETHER = 0.4;                                  // händer ihop framför kroppen (knäppta, gardering) pekar inte
export function createPointer() {
  let p = null, side = null, seen = -1e9, last = 0, ax = 0, ay = 0, still = 0;
  const free = () => { p = null; side = null; still = 0; };
  return {
    reset: free,
    // Ger { x, y, still, live } eller null när armarna hänger ner. x och y är 0..1 på skärmen men kan hamna utanför.
    // still = hur länge handen varit stilla i ms, live = handen syns just nu.
    update(lm, aspect, t) {
      const dt = Math.min(100, t - last); last = t;
      if (lm && [LS, RS, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.4)) {
        const T = Math.hypot((lm[LS].x + lm[RS].x - lm[LH].x - lm[RH].x) / 2 * aspect, (lm[LS].y + lm[RS].y - lm[LH].y - lm[RH].y) / 2) || 1;
        // out = handen utåt från sin axel, down = nedåt.
        const hand = (w, s, d) => { const q = lm[w]; return (q.visibility ?? 1) > 0.5 && q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1 ? { d, out: (q.x - lm[s].x) * d * aspect / T, down: (q.y - lm[s].y) / T, x: q.x * aspect / T, y: q.y / T } : null; };
        const L = hand(LW, LS, 1), R = hand(RW, RS, -1), pair = L && R && Math.hypot(L.x - R.x, L.y - R.y) < TOGETHER;
        let h = side === 1 ? L : side === -1 ? R : null;
        if (h && h.down > STOP) { free(); h = null; }
        // Den hand som lyfts först styr tills den sänks.
        if (side === null && !pair) { h = [L, R].filter(q => q && q.down < START && q.out > -BOX.in - 0.05).sort((a, b) => a.down - b.down)[0] || null; if (h) side = h.d; }
        if (h && !pair) {
          const u = (h.out + BOX.in) / BOX.w, x = h.d < 0 ? u : 1 - u, y = (h.down + BOX.up) / BOX.h; seen = t;
          if (!p) p = { x, y };
          else { const a = Math.max(0.12, Math.min(0.75, Math.hypot((x - p.x) * BOX.w, (y - p.y) * BOX.h) * 3)); p = { x: p.x + (x - p.x) * a, y: p.y + (y - p.y) * a }; } // lugn när handen är still, snabb annars
          if (Math.hypot((p.x - ax) * BOX.w, (p.y - ay) * BOX.h) > STILL) { ax = p.x; ay = p.y; still = 0; } else still += dt;
          const o = h === L ? R : L; if (o && o.down < START) still = 0; // båda händerna uppe är gardering eller jubel, inte ett val
          return { ...p, still, live: true };
        }
      }
      if (t - seen > 350) free();
      return p && { ...p, still, live: false };
    },
  };
}
