// Handen som pekare i menyerna, vilken hand som helst. Bara läget i sidled räknas: valen står i en enda rad.
// Hur högt handen är säger inget säkert, för det beror på var telefonen står och hur högt tv:n sitter.
const LS = 11, RS = 12, LE = 13, RE = 14, LW = 15, RW = 16, LH = 23, RH = 24;
const START = 0.12, STOP = 0.35;         // handen upp i axelhöjd för att börja peka, ner mot magen för att sluta (bållängder under axeln)
const LEFT = -0.8, WIDE = 1.7;           // från den här platsen vid sidan av kroppens mitt och så här långt åt spelarens höger blir skärmen
const ACROSS = 1.6;                      // tvärs över kroppen når armen kortare, så där räknas varje steg mer
const STILL = 0.07;                      // så mycket får handen röra sig och ändå räknas som stilla
const TOGETHER = 0.4;                    // händer ihop framför kroppen (knäppta, gardering) pekar inte
const REST = 0.14, REST_MS = 600;        // en andra hand som är uppe men vilar (håller en telefon till exempel) stör inte
const HIGHER = 0.25;                     // lyfts den andra handen så här mycket högre tar den över
function read(lm, aspect) {
  if (!lm || ![LS, RS, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.4)) return null;
  const mx = (lm[LS].x + lm[RS].x) / 2, T = Math.hypot((mx - (lm[LH].x + lm[RH].x) / 2) * aspect, (lm[LS].y + lm[RS].y - lm[LH].y - lm[RH].y) / 2) || 1;
  const hand = (w, s, d) => { const q = lm[w]; return (q.visibility ?? 1) > 0.5 && q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1 ? { d, x: (mx - q.x) * aspect / T, y: q.y / T, down: (q.y - lm[s].y) / T } : null; };
  // En hand vid örat med hängande armbåge håller i en telefon. Det gäller bara när den andra handen också är uppe, för då är det den som pekar.
  const ear = h => (lm[h.d > 0 ? LE : RE].y - lm[h.d > 0 ? LS : RS].y) / T > 0.3 && Math.hypot(h.x - (mx - lm[0].x) * aspect / T + h.d * 0.15, h.y - lm[0].y / T) < 0.27;
  const L = hand(LW, LS, 1), R = hand(RW, RS, -1), up = h => h && h.down < START, el = up(R) && L && ear(L), er = up(L) && R && ear(R);
  return { L: el ? null : L, R: er ? null : R, pair: L && R && Math.hypot(L.x - R.x, L.y - R.y) < TOGETHER };
}
export function createPointer() {
  let x = null, side = 0, seen = -1e9, last = 0, slow = 0, still = 0, rest = null, up = 0;
  const free = () => { x = null; side = 0; still = 0; up = 0; rest = null; };
  return {
    reset: free,
    // Ger { x, still, up, live } eller null när armarna hänger ner. x är 0..1 på skärmen men kan hamna utanför.
    // still = hur länge handen varit stilla i ms, up = hur länge den varit uppe, live = handen syns just nu.
    update(lm, aspect, t) {
      const dt = Math.min(100, t - last), q = read(lm, aspect); last = t;
      if (q && !q.pair) {
        let h = side === 1 ? q.L : side === -1 ? q.R : null, o = side === 1 ? q.R : side === -1 ? q.L : null;
        if (h && h.down > STOP) { free(); h = o = null; }
        if (h && o && o.down < h.down - HIGHER && o.down < START) { free(); h = null; }
        if (!side) { h = [q.L, q.R].filter(v => v && v.down < START).sort((a, b) => a.down - b.down)[0] || null; if (h) { side = h.d; o = h === q.L ? q.R : q.L; } }
        if (h) {
          const to = ((h.x * h.d > 0 ? h.x * ACROSS : h.x) - LEFT) / WIDE; seen = t; up += dt;
          if (x === null) x = slow = to; else x += (to - x) * Math.max(0.12, Math.min(0.75, Math.abs(to - x) * WIDE * 3)); // lugn när handen är still, snabb annars
          slow += (x - slow) * (1 - Math.exp(-dt / 250)); // en skugga som följer efter: svaj och darr är stilla, en flytt är det inte
          if (Math.abs(x - slow) * WIDE > STILL) still = 0; else still += dt;
          // Båda händerna uppe är gardering eller jubel, inte ett val, om inte den andra handen bara vilar.
          if (o && o.down < STOP) { if (!rest || Math.hypot(o.x - rest.x, o.down - rest.y) > REST) rest = { x: o.x, y: o.down, t }; if (t - rest.t < REST_MS) still = 0; } else rest = null;
          return { x, still, up, live: true };
        }
      }
      if (t - seen > 350) free();
      return x === null ? null : { x, still, up, live: false };
    },
  };
}
