// Golfsving: händerna går från viloläget (address) bort i en baksving, vänder och kommer tillbaka.
// Slaget går i samma bild som händerna passerar viloläget på väg tillbaka. Då spelar det ingen roll åt vilket håll
// spelaren slår eller hur hen står: framifrån syns svingen i sidled, från sidan syns den mest i höjdled.
// Allt mäts i bållängder från axlarna, så kliv, hopp och böjda knän flyttar inte händerna.
export const SWING = {
  amp: 0.2, v: 1.9,          // två händer ihop: så långt bort och så snabbt tillbaka (bållängder, bållängder per sekund)
  ampOne: 0.42, vOne: 2.8, past: 0.1, // en hand: längre och snabbare, och en bit förbi viloläget
  ampPutt: 0.17, vPutt: 1.1,  // på green räcker en liten rörelse
  ampSide: 0.13, vSide: 1.1,  // rakt från sidan syns en kort sving bara som ett litet lyft
  grip: 0.62, seen: 0.2,      // händerna är ihop, handen syns
  low: -0.52, top: 0.6,       // viloläget är under bröstet, baksvingen går inte rakt upp över huvudet
  ms: 750, coolMs: 900, jump: 17, // snabbare än så är ett mätfel
  body: 0.3, normal: 6.7, // normal: farten i en vanlig sving
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
const LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24;

export function createGolfMoves() {
  let hist, torso, addr, last, live, shut, assist = 0;
  function reset() { hist = []; torso = []; addr = {}; last = shut = -1e9; live = { back: 0, on: false }; }
  reset();
  const at = (q, m) => m === 'b' ? { x: (q.l.x + q.r.x) / 2, y: (q.l.y + q.r.y) / 2 } : q[m];
  // Letar efter en färdig nedsving för en hand eller båda (m = l, r eller b).
  function find(m, o) {
    const P = hist.map(q => ({ t: q.t, ...at(q, m) })), n = P.length - 1, now = P[n], t = now.t, A = addr[m]; if (n < 3) return null;
    const speed = i => { let j = i - 1; while (j > 0 && P[i].t - P[j].t < 45) j--; return j < 0 ? 0 : Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) / (P[i].t - P[j].t) * 1000; };
    // Viloläget: där händerna senast var nästan stilla nertill. Det räknas inte om mitt i en sving.
    const need = m === 'b' ? 260 : 480, calm = P.filter(q => t - q.t < need), cx = median(calm.map(q => q.x)), cy = median(calm.map(q => q.y));
    const still = t - P[0].t > need - 20 && calm.every(q => Math.hypot(q.x - cx, q.y - cy) < 0.11) && cy < SWING.low;
    if (still && (!A || Math.hypot(cx - A.x, cy - A.y) < 0.12 || cy < A.y - 0.05 || t - A.t > 600 && Math.hypot(cx, cy + 0.95) < 0.55 || t - A.t > 2500)) addr[m] = { x: cx, y: cy, t };
    if (!A) return null;
    const dist = q => Math.hypot(q.x - A.x, q.y - A.y); live.d[m] = dist(now);
    let b = -1; for (let i = 0; i < n; i++) if (t - P[i].t <= SWING.ms && (b < 0 || dist(P[i]) >= dist(P[b]))) b = i; if (b < 0) return null;
    const B = P[b], amp = dist(B), k = 1 - 0.35 * assist; if (amp < o.amp * k || o.flat && B.y > SWING.low + 0.05 || t - B.t < 30 || B.y > SWING.top || now.y > SWING.low + 0.08) return null;
    const ux = (A.x - B.x) / amp, uy = (A.y - B.y) / amp, along = q => o.across ? (q.x - A.x) * Math.sign(ux) : (q.x - A.x) * ux + (q.y - A.y) * uy; // minus = på baksidan, plus = förbi
    if (m === 'b' && ['l', 'r'].some(k => Math.hypot(hist[b][k].x - hist[n][k].x, hist[b][k].y - hist[n][k].y) < amp * 0.4)) return null; // båda händerna ska vara med
    if (o.side && Math.abs(ux) < 0.35 || o.across && Math.abs(ux) < 0.5) return null;
    // Farten räknas i den riktning som händerna går, och bildens sista steg får ta dem fram till bollen.
    let v = 0; for (let i = b + 1; i <= n; i++) v = Math.max(v, speed(i)); if (v < o.v * k || v > SWING.jump) return null;
    if (B.t < o.from || Math.max(...[0, 1, 2].slice(0, o.end ? 3 : 2).map(i => speed(n - i))) < o.v * k * 0.5) return null; // händerna är framme och rör sig fortfarande
    const prev = P[n - 1], step = along(now) - along(prev), lead = step / Math.max(1, t - prev.t) * 25; // Från sidan syns botten som att händerna slutar sjunka.
    const bottom = o.end && step < 0.02 && along(now) > -Math.min(0.14, amp * 0.3); if (step <= 0 && !bottom) return null;
    if (!bottom && along(now) + lead < (o.past ?? (o.end ? -0.02 : -Math.min(0.05, amp * 0.15)))) return null;
    if (Math.max(...P.slice(b).map((q, i, L) => i ? q.t - L[i - 1].t : 0)) > 220) return null; // tappade bilder
    return { v, amp, dir: Math.abs(ux) > 0.3 ? Math.sign(ux) : 0 };
  }
  // putt: bollen ligger på green. Ger null eller { name, power, dir }. dir -1 = svingar åt sitt vänstra håll (högerhänt).
  // help 0..1: gränserna sänks när spelaren har väntat länge utan att något slag räknats.
  // open: spelet väntar på ett slag. Annars följs händerna bara, så att vägen tillbaka efter ett slag inte räknas.
  function update(lm, aspect, t, putt = false, open = true, help = 0) {
    const vis = i => lm[i].visibility ?? 1; live.on = false; live.d = {}; assist = help;
    if (!lm || ![LS, RS, LH, RH].every(i => vis(i) > 0.35)) { hist = []; return null; }
    const sx = (lm[LS].x + lm[RS].x) / 2 * aspect, sy = (lm[LS].y + lm[RS].y) / 2, hx = (lm[LH].x + lm[RH].x) / 2 * aspect, hy = (lm[LH].y + lm[RH].y) / 2;
    torso.push(Math.hypot(sx - hx, sy - hy)); if (torso.length > 60) torso.shift(); const T = median(torso) || 1;
    const hand = i => ({ x: -(lm[i].x * aspect - sx) / T, y: (sy - lm[i].y) / T, v: vis(i) }), q = { t, l: hand(LW), r: hand(RW), hx: hx / T, hy: hy / T, w: Math.abs(lm[LS].x - lm[RS].x) * aspect / T };
    hist.push(q); while (t - hist[0].t > 1000) hist.shift();
    const near = hist.filter(p => t - p.t < 450), mean = f => near.reduce((s, p) => s + f(p), 0) / near.length, lv = mean(p => p.l.v), rv = mean(p => p.r.v), w = median(near.map(p => p.w)), turned = w < 0.52;
    const gap = near.map(p => Math.hypot(p.l.x - p.r.x, p.l.y - p.r.y)), grip = median(gap) < SWING.grip, both = Math.min(lv, rv) > SWING.seen, hid = Math.min(lv, rv) < 0.55, main = lv > rv ? 'l' : 'r';
    // Hopp, duck och kliv: höften flyttar sig snabbt. I en golfsving står den nästan still.
    const h0 = near.find(p => t - p.t < 260) || q, moved = Math.hypot(q.hx - h0.hx, q.hy - h0.hy), calm = moved < SWING.body, xs = hist.filter(p => t - p.t < (putt ? 950 : 750)).map(p => p.hx), walk = Math.max(...xs) - Math.min(...xs) > (putt ? 0.24 : 0.33);
    if (!open) shut = t; const from = shut - 250; // svingen får börja strax innan spelet är redo
    const sidewise = w < 0.35, two = { from, amp: sidewise ? SWING.ampSide : putt ? SWING.ampPutt : SWING.amp, v: sidewise ? SWING.vSide : putt ? SWING.vPutt : SWING.v, side: !turned, end: turned }, one = { from, amp: SWING.ampOne, v: SWING.vOne, across: true, past: SWING.past };
    // Händerna måste sitta ihop hela vägen för att räknas som två. Skyms ena handen när spelaren står i sidled räknas den synliga nästan som två.
    const held = both && grip && Math.max(...gap.slice(-6)) < 0.85, tries = { b: find('b', two) }; for (const m of ['l', 'r']) tries[m] = hist.at(-1)[m].v < 0.2 ? null : find(m, hid && turned && m === main ? { ...two, amp: 0.27, v: 2.2 } : one);
    live.on = grip || turned; live.back = live.d[both ? 'b' : main] || 0; live.w = w;
    if (t - last < SWING.coolMs || !calm) return null;
    const ws = hist.map(p => p.w), quiet = Math.max(...ws) - Math.min(...ws) < 0.16 && hist.every(p => Math.max(p.l.y, p.r.y) < SWING.low + 0.1); // ingen vridning, inga lyfta händer
    const small = putt && w < 0.45 && quiet ? find(main, { from, amp: 0.13, v: 0.75, end: true, flat: true }) : null; // putt från sidan: den synliga handen rör sig bara lite
    const hit = held && tries.b || tries[main] || tries[main === 'l' ? 'r' : 'l'] || small; if (!hit) return null;
    addr = {}; const ys = hist.filter(p => t - p.t < 800).map(p => p.hy), dip = Math.max(...ys) - Math.min(...ys), bob = dip > 0.15 || Math.max(...xs) - Math.min(...xs) > 0.17;
    if (walk && hit.amp < 0.6 || sidewise && hit.amp < 0.35 && bob || turned && dip > 0.3 || !open) return null; last = t; const seen = 1 + clamp(0.7 - w, 0, 0.5) * 0.9; return { // från sidan syns bara en del av farten
      name: 'golf', power: clamp(hit.v * seen / SWING.normal, 0.2, 1.8), dir: hit.dir, v: hit.v, amp: hit.amp };
  }
  return { update, reset, live: () => live };
}
