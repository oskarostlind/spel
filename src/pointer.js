// Handen som pekare, vilken arm som helst. Handens läge jämfört med axeln styr, så det fungerar var spelaren än står.
// Grundläget når hela skärmen med handen mellan bröst- och ansiktshöjd. Efter inställningen mot tv:n följer pekaren tv-bilden var kameran än står.
const LS = 11, RS = 12, LE = 13, RE = 14, LW = 15, RW = 16, LH = 23, RH = 24;
const START = 0.42, STOP = 0.62;                       // handen upp i brösthöjd för att börja peka, ner mot magen för att sluta
const BOX = { in: 0.35, w: 1.15, up: 0.45, h: 0.74 };  // rutan framför kroppen som blir skärmen, i bållängder från axeln
const STILL = 0.16;                                    // så mycket får handen röra sig (i bållängder) och ändå räknas som stilla
const TOGETHER = 0.4;                                  // händer ihop framför kroppen (knäppta, gardering) pekar inte
const REST = 0.14, REST_MS = 600;                       // en andra hand som är uppe men vilar (håller en telefon till exempel) stör inte
const MIN = { w: 0.5, h: 0.3 }, SKEW = 0.2, SLIDE = { x: 0.35, up: 0.55, down: 0.3 };
// Var handen är jämfört med sin axel. rx = åt spelarens höger, down = nedåt, i bållängder.
function read(lm, aspect) {
  if (!lm || ![LS, RS, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.4)) return null;
  const T = Math.hypot((lm[LS].x + lm[RS].x - lm[LH].x - lm[RH].x) / 2 * aspect, (lm[LS].y + lm[RS].y - lm[LH].y - lm[RH].y) / 2) || 1;
  const hand = (w, s, d) => { const q = lm[w]; return (q.visibility ?? 1) > 0.5 && q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1 ? { d, out: (q.x - lm[s].x) * d * aspect / T, rx: (lm[s].x - q.x) * aspect / T, down: (q.y - lm[s].y) / T, x: q.x * aspect / T, y: q.y / T } : null; };
  // En hand vid örat med hängande armbåge pekar inte, den håller i en telefon. Sträcks armen mot tv:n är armbågen med uppe,
  // och då får handen hamna framför ansiktet i bilden. Det gör den när kameran står på golvet.
  const near = h => (lm[h.d > 0 ? LE : RE].y - lm[h.d > 0 ? LS : RS].y) / T < 0.3 ? 9 : Math.hypot(h.x - lm[0].x * aspect / T - h.d * 0.15, h.y - lm[0].y / T);
  // Det gäller bara när den andra handen också är uppe. Då är det den som pekar.
  const L = hand(LW, LS, 1), R = hand(RW, RS, -1); if (L) L.face = !!R && R.down < START && near(L) < 0.27; if (R) R.face = !!L && L.down < START && near(R) < 0.27; return { L, R, pair: L && R && Math.hypot(L.x - R.x, L.y - R.y) < TOGETHER };
}
// Den hand som är lyft högst, för inställningen mot tv:n.
export function raised(lm, aspect) { const q = read(lm, aspect); return !q || q.pair ? null : [q.L, q.R].filter(h => h && !h.face && h.down < 0.66).sort((a, b) => a.down - b.down)[0] || null; }
// Två punkter på tv:n (a uppe till vänster, b nere till höger, at = var på skärmen de satt) ger rutan som handen rör sig i.
// SKEW: när armen går tvärs över kroppen hamnar handen lite lägre i bilden, fast den pekar på samma höjd.
export function fit(a, b, at) {
  const tilt = q => ({ rx: q.rx, down: q.down - q.d * SKEW * q.rx }), hand = a.d; a = tilt(a); b = tilt(b);
  let w = (b.rx - a.rx) / (at[1][0] - at[0][0]), h = (b.down - a.down) / (at[1][1] - at[0][1]); if (w < 0.15 || h < 0.1) return null;
  const cx = (a.rx + b.rx) / 2, cy = (a.down + b.down) / 2; w = Math.min(2.2, Math.max(MIN.w, w)); h = Math.min(1.6, Math.max(MIN.h, h));
  return { x: +(cx - w / 2).toFixed(3), y: +(cy - h / 2).toFixed(3), w: +w.toFixed(3), h: +h.toFixed(3), d: hand };
}
export function createPointer() {
  let p = null, side = null, seen = -1e9, last = 0, ax = 0, ay = 0, still = 0, box = null, slide = { x: 0, y: 0 }, rest = null, away = 0;
  const free = () => { p = null; side = null; still = 0; };
  return {
    reset: free,
    // Rutan från inställningen mot tv:n, eller null för grundläget.
    use(b) { box = b && [b.x, b.y, b.w, b.h].every(Number.isFinite) ? b : null; slide = { x: 0, y: 0 }; free(); },
    // Ger { x, y, still, live } eller null när armarna hänger ner. x och y är 0..1 på skärmen men kan hamna utanför.
    // still = hur länge handen varit stilla i ms, live = handen syns just nu.
    update(lm, aspect, t) {
      const dt = Math.min(100, t - last); last = t;
      const q = read(lm, aspect);
      if (q) {
        const { L, R, pair } = q, w = box?.w ?? BOX.w, tall = box?.h ?? BOX.h, stop = box ? Math.max(0.5, Math.min(0.74, box.y + box.h + slide.y + 0.25)) : STOP, inward = box ? 0.6 : BOX.in + 0.05;
        let h = side === 1 ? L : side === -1 ? R : null;
        if (!h?.face) away = t; if (h && (h.down > stop || t - away > 450)) { free(); h = null; }
        // Den hand som lyfts först styr tills den sänks.
        if (side === null && !pair) { h = [L, R].filter(q => q && !q.face && q.down < stop - STOP + START && q.out > -inward).sort((a, b) => a.down - b.down)[0] || null; if (h) side = h.d; }
        if (h && !pair) {
          // Den andra handen får samma ruta spegelvänd.
          const left = box ? (box.d === h.d ? box.x : -box.x - box.w) : (h.d < 0 ? -BOX.in : BOX.in - BOX.w), top = box?.y ?? -BOX.up; let x = (h.rx - left - slide.x) / w, y = (h.down - (box ? h.d * SKEW * h.rx : 0) - top - slide.y) / tall; seen = t;
          // Pekar handen utanför kanten glider rutan sakta med. Så passar den nästa spelare, och en telefon som står på golvet under tv:n.
          const s = dt / 1000; if (y < 0) slide.y = Math.max(-SLIDE.up, slide.y + Math.max(y * tall, -0.9 * s)); else if (y > 1) slide.y = Math.min(SLIDE.down, slide.y + Math.min((y - 1) * tall, 0.25 * s));
          if (x < 0) slide.x = Math.max(-SLIDE.x, slide.x + Math.max(x * w, -0.5 * s)); else if (x > 1) slide.x = Math.min(SLIDE.x, slide.x + Math.min((x - 1) * w, 0.5 * s));
          if (!p) { p = { x, y }; ax = x; ay = y; }
          else { const a = Math.max(0.12, Math.min(0.75, Math.hypot((x - p.x) * w, (y - p.y) * tall) * 3)); p = { x: p.x + (x - p.x) * a, y: p.y + (y - p.y) * a }; } // lugn när handen är still, snabb annars
          const f = 1 - Math.exp(-dt / 250); ax += (p.x - ax) * f; ay += (p.y - ay) * f; // en skugga som följer efter: svaj och darr är stilla, en flytt är det inte
          if (Math.hypot((p.x - ax) * w, (p.y - ay) * tall) > STILL) still = 0; else still += dt;
          // Båda händerna uppe är gardering eller jubel, inte ett val, om inte den andra handen bara vilar.
          const o = h === L ? R : L; if (o && !o.face && o.down < START) { if (!rest || Math.hypot(o.rx - rest.x, o.down - rest.y) > REST) rest = { x: o.rx, y: o.down, t }; if (t - rest.t < REST_MS) still = 0; } else rest = null;
          return { ...p, still, live: true };
        }
      }
      if (t - seen > 350) free();
      return p && { ...p, still, live: false };
    },
  };
}
