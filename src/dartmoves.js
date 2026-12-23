// Dartens rörelser: hålla upp pilen, sikta och kasta. Mäts i bållängder från axlarna, så att kliv och gung inte räknas.
// Kastet är litet och går på 100-200 ms, så det söks bara när handen nyss varit stilla i siktläge. Kameran på golvet ser handen skjuta uppåt,
// en kamera högre upp ser den gå upp och sedan ner. Därför räknas hur långt handen åker, inte åt vilket håll.
export const DART = {
  up: -0.1, down: -0.32,      // handen lyft: över bröstet. Sänkt: nere vid magen.
  seen: 0.08,                 // handen skymmer sig själv när den pekar mot kameran, så även en osäker punkt duger
  calm: 0.05, calmMs: 130,    // stilla: rör sig mindre än så här under så här lång tid
  holdMs: 250, keepMs: 1700,  // så länge måste handen vara stilla, och så länge gäller det medan man drar tillbaka pilen
  path: 0.22, turn: 0.14, weak: 0.12, pathMs: 135,     // så långt ska handen åka på så kort tid för att räknas som ett kast. weak: ett för lugnt kast, då får spelaren ett tips
  dead: 0.012, side: 0.5,     // darr per bild som inte räknas, och hur mycket rörelse i sidled är värd
  fall: 0.5,                  // följer armbågen med ner så här mycket är det inget kast
  drop: 0.6, dropE: 0.2,      // så långt under siktläget har handen och armbågen sänkts när spelaren slutat sikta
  body: 0.14, jump: 0.75,     // kroppen flyttar sig (kliv, hopp), eller handen byter plats på en bild (feltolkning)
  turned: 0.42,               // smalare axlar än så: spelaren står i profil och då förväxlas armarna
  coolMs: 700,
};
const LS = 11, RS = 12, LH = 23, RH = 24, ARM = { left: [13, 15], right: [14, 16] };
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function createDartMoves(limits = {}) {
  const K = { ...DART, ...limits }; let size, wide, hist, hand, still, heldAt, held, last, block, low;
  function reset() { size = []; wide = []; hist = []; hand = null; still = 0; heldAt = -1e9; held = null; last = -1e9; block = -1e9; low = false; }
  reset();
  // Ger null när kroppen inte syns, annars { hand, x, y, still, turned, low, throw }. hand är null när ingen hand är lyft.
  // still = ms som handen varit stilla, low = handen har varit nere sedan förra kastet (annars räknas inget nytt kast, för då är den på väg tillbaka), throw = kastets styrka 0..1 eller null, weak = ett kast som var för lugnt.
  function update(lm, aspect, t) {
    if (!lm || [LS, RS, LH, RH].some(i => (lm[i].visibility ?? 1) < 0.4)) return null;
    const mid = (a, b, k) => (lm[a][k] + lm[b][k]) / 2, sx = mid(LS, RS, 'x') * aspect, sy = mid(LS, RS, 'y');
    if (hist.length && (t - hist[hist.length - 1].t > 300 || t <= hist[hist.length - 1].t)) { hist = []; still = 0; }
    size.push(Math.hypot(sx - mid(LH, RH, 'x') * aspect, sy - mid(LH, RH, 'y'))); if (size.length > 45) size.shift(); const T = median(size) || 1;
    wide.push(Math.abs(lm[LS].x - lm[RS].x) * aspect / T); if (wide.length > 9) wide.shift(); const turned = median(wide) < K.turned;
    const now = { t, sx: sx / T, sy: sy / T }, prev = hist[hist.length - 1];
    for (const s of ['left', 'right']) { const [e, w] = ARM[s].map(i => lm[i]); now[s] = { x: -(w.x * aspect - sx) / T, y: (sy - w.y) / T, e: (sy - e.y) / T, v: w.visibility ?? 1 }; }
    const out = () => ({ hand, x: hand ? now[hand].x : 0, y: hand ? now[hand].y : 0, still, turned, low, throw: null, weak: false });
    if (hand && now[hand].y < K.down) { hand = null; }
    if (!hand) { low = true; still = 0; heldAt = -1e9; const s = now.left.y > now.right.y ? 'left' : 'right'; if (now[s].y > K.up && now[s].v > K.seen) { hand = s; hist = []; } }
    if (!hand) { hist = [now]; return out(); }
    if (hist.length && Math.hypot(now[hand].x - prev[hand].x, now[hand].y - prev[hand].y) > K.jump) { hist = []; still = 0; heldAt = -1e9; block = t + 250; }
    hist.push(now); while (t - hist[0].t > 600) hist.shift(); if (hist.length < 3) return out();
    const n = now[hand], back = hist.filter(q => t - q.t <= K.calmMs + 5), off = Math.max(...back.map(q => Math.hypot(q[hand].x - n.x, q[hand].y - n.y)));
    if (off < K.calm) { still += t - prev.t; if (still >= K.holdMs) { heldAt = t; held = { y: n.y, e: Math.min(...back.map(q => q[hand].e)) }; } } else still = 0;
    const r = out(); if (turned || !low || t < block || t - last < K.coolMs || t - heldAt > K.keepMs) return r;
    if (held && held.y - n.y > K.drop && held.e - n.e > K.dropE) { heldAt = -1e9; return r; }
    const win = hist.filter(q => t - q.t <= K.pathMs + 5), a = win[0], top = Math.max(...win.map(q => q[hand].y)); let path = 0;
    for (let i = 1; i < win.length; i++) { const p = win[i - 1], q = win[i]; path += Math.max(0, Math.hypot((q[hand].x - p[hand].x) * K.side, q[hand].y - p[hand].y) - K.dead * (q.t - p.t) / 33); }
    const arc = top - a[hand].y > 0.04 && top - n.y > 0.04; // upp och ner igen: så ser kastet ut från en kamera i brösthöjd
    if (path < (arc ? K.turn : K.path)) { r.weak = path > K.weak && n.y - a[hand].y > K.weak * 0.8; return r; }
    if (Math.hypot(now.sx - a.sx, now.sy - a.sy) > K.body) { block = t + 250; return r; }
    const dy = n.y - a[hand].y, de = n.e - a[hand].e; if (dy < -0.1 && de < dy * K.fall) return r; // pilen dras tillbaka eller armen sänks
    last = t; heldAt = -1e9; still = 0; low = false; r.throw = Math.min(1, path / 0.6); return r;
  }
  return { update, reset };
}
