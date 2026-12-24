// Dartens rörelser: hålla upp pilen, sikta och kasta. Mäts i bållängder från axlarna, så att kliv och gung inte räknas.
// Kastet är litet och går på 100-200 ms, så det söks bara när handen nyss varit stilla i siktläge. Kameran på golvet ser handen skjuta uppåt,
// en kamera högre upp ser den gå upp och sedan ner. Därför räknas hur långt handen åker, inte åt vilket håll.
export const DART = {
  up: -0.3, down: -0.45,      // handen lyft: från nedre bröstet och uppåt, för många siktar lågt. Sänkt: nere vid magen.
  lostMs: 300, backMs: 150,   // så länge får handleden tappas bort innan handen räknas som sänkt (kameran tappar den ofta när handen pekar mot den), och så länge väntar vi med kast när den hittats igen
  seen: 0.08,                 // handen skymmer sig själv när den pekar mot kameran, så även en osäker punkt duger
  calm: 0.05, calmMs: 130,    // stilla: rör sig mindre än så här under så här lång tid
  holdMs: 250, keepMs: 1700,  // så länge måste handen vara stilla, och så länge gäller det medan man drar tillbaka pilen
  path: 0.19, turn: 0.09, weak: 0.1, pathMs: 135,     // så långt ska handen åka på så kort tid för att räknas som ett kast. weak: ett för lugnt kast, då får spelaren ett tips
  dead: 0.012, out: 0.12,     // darr per bild som inte räknas, och så långt uppåt eller utåt från kroppen måste handen komma. Vuxna kastar lika mycket utåt som uppåt i bilden.
  again: 0.35,                // så nära förra siktläget ska handen vara för att ett nytt kast ska räknas utan att armen sänkts
  fall: 0.5,                  // följer armbågen med ner så här mycket är det inget kast
  drop: 0.6, dropE: 0.2,      // så långt under siktläget har handen och armbågen sänkts när spelaren slutat sikta
  body: 0.14, jump: 0.75,     // kroppen flyttar sig (kliv, hopp), eller handen byter plats på en bild (feltolkning)
  turned: 0.42,               // smalare axlar än så: spelaren står i profil och då förväxlas armarna
  coolMs: 700,
};
const LS = 11, RS = 12, LH = 23, RH = 24, ARM = { left: [13, 15], right: [14, 16] };
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function createDartMoves(limits = {}) {
  const K = { ...DART, ...limits }; let size, wide, hist, hand, still, heldAt, held, last, block, low, good, lost, from;
  function reset() { size = []; wide = []; hist = []; hand = null; still = 0; heldAt = -1e9; held = null; last = -1e9; block = -1e9; low = false; good = from = null; lost = 0; }
  reset();
  // Ger null när kroppen inte syns, annars { hand, x, y, still, lost, turned, low, throw }. hand är null när ingen hand är lyft. lost = handen är borttappad en kort stund, x och y är då de senast sedda.
  // still = ms som handen varit stilla, low = handen har varit nere eller tillbaka i siktläge sedan förra kastet (annars räknas inget nytt kast, för då är den på väg tillbaka), throw = kastets styrka 0..1 eller null, weak = ett kast som var för lugnt.
  function update(lm, aspect, t) {
    if (!lm || [LS, RS, LH, RH].some(i => (lm[i].visibility ?? 1) < 0.4)) return null;
    const mid = (a, b, k) => (lm[a][k] + lm[b][k]) / 2, sx = mid(LS, RS, 'x') * aspect, sy = mid(LS, RS, 'y');
    if (hist.length && (t - hist[hist.length - 1].t > 300 || t <= hist[hist.length - 1].t)) { hist = []; still = 0; }
    size.push(Math.hypot(sx - mid(LH, RH, 'x') * aspect, sy - mid(LH, RH, 'y'))); if (size.length > 45) size.shift(); const T = median(size) || 1;
    wide.push(Math.abs(lm[LS].x - lm[RS].x) * aspect / T); if (wide.length > 9) wide.shift(); const turned = median(wide) < K.turned;
    const now = { t, sx: sx / T, sy: sy / T }, prev = hist[hist.length - 1];
    for (const s of ['left', 'right']) { const [e, w] = ARM[s].map(i => lm[i]); now[s] = { x: -(w.x * aspect - sx) / T, y: (sy - w.y) / T, e: (sy - e.y) / T, v: w.visibility ?? 1 }; }
    const out = () => ({ hand, x: hand ? good.x : 0, y: hand ? good.y : 0, still, lost: !!lost, turned, low, throw: null, weak: false });
    if (hand) {
      const n = now[hand], leap = prev && !lost && Math.hypot(n.x - prev[hand].x, n.y - prev[hand].y) > K.jump;
      if (n.y < K.down || leap || lost && n.y < K.up && t - lost < K.lostMs) { lost = lost || t; if (t - lost < K.lostMs) { if (hist.length) hist[hist.length - 1].t = t; return out(); } hand = null; lost = 0; } // borttappad: siktet står kvar en stund
      else if (lost) { const near = held && Math.hypot(n.x - held.x, n.y - held.y) < K.again; if (near) heldAt += t - lost; else { still = 0; heldAt = -1e9; } lost = 0; block = t + K.backMs; hist = []; }
    }
    if (!hand) { low = true; still = 0; heldAt = -1e9; const s = now.left.y > now.right.y ? 'left' : 'right'; if (now[s].y > K.up && now[s].v > K.seen) { hand = s; hist = []; } }
    if (hand) good = now[hand];
    if (!hand) { hist = [now]; return out(); }
    hist.push(now); while (t - hist[0].t > 600) hist.shift(); if (hist.length < 3) return out();
    const n = now[hand], back = hist.filter(q => t - q.t <= K.calmMs + 5), off = Math.max(...back.map(q => Math.hypot(q[hand].x - n.x, q[hand].y - n.y)));
    if (off < K.calm) { still += hist.length > 1 ? t - hist[hist.length - 2].t : 0; if (still >= K.holdMs) { heldAt = t; if (!low && t - last > K.coolMs && from && Math.hypot(n.x - from.x, n.y - from.y) < K.again) low = true; held = { x: n.x, y: n.y, e: Math.min(...back.map(q => q[hand].e)) }; } } else still = 0;
    const r = out(); if (turned || !low || t < block || t - last < K.coolMs || t - heldAt > K.keepMs) return r;
    if (held && held.y - n.y > K.drop && held.e - n.e > K.dropE) { heldAt = -1e9; return r; }
    const win = hist.filter(q => t - q.t <= K.pathMs + 5), a = win[0], top = Math.max(...win.map(q => q[hand].y)); let path = 0;
    for (let i = 1; i < win.length; i++) { const p = win[i - 1], q = win[i]; path += Math.max(0, Math.hypot(q[hand].x - p[hand].x, q[hand].y - p[hand].y) - K.dead * (q.t - p.t) / 33); }
    const arc = top - a[hand].y > 0.04 && top - n.y > 0.04; // upp och ner igen: så ser kastet ut från en kamera i brösthöjd
    const o = hand === 'left' ? -1 : 1, gain = Math.max(...win.map(q => Math.hypot(Math.max(0, q[hand].y - a[hand].y), Math.max(0, (q[hand].x - a[hand].x) * o))));
    if (path < (arc ? K.turn : K.path)) { r.weak = path > K.weak && gain > K.weak * 0.8; return r; }
    if (gain < (arc ? 0.04 : K.out)) return r; // in mot kroppen eller neråt: pilen dras tillbaka eller armen sänks
    if (Math.hypot(now.sx - a.sx, now.sy - a.sy) > K.body) { block = t + 250; return r; }
    const dy = n.y - a[hand].y, de = n.e - a[hand].e; if (dy < -0.1 && (!arc || de < dy * K.fall)) return r;
    last = t; from = held; heldAt = -1e9; still = 0; low = false; r.throw = Math.min(1, path / 0.6); return r;
  }
  return { update, reset };
}
