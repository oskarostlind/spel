// Bowlingens rörelse: handen går från lågt läge uppåt i fart, som när man rullar iväg ett klot underifrån.
// Mäts i bållängder från axlarna, så att steg i sidled och hopp inte räknas. Båda händerna provas, var för sig.
export const ROLL = {
  low: -0.55,       // handen ska börja nere vid höften eller låret
  rise: 0.25,       // så långt upp ...
  speed: 4.3,       // ... och så fort svänger armen, radianer per sekund. Farten är det som skiljer ett kast från att lyfta armen.
  full: 5.2,        // en hel armsving måste gå så här fort ända från botten. Ett kort ryck som bromsar in får vara lugnare.
  ms: 230, minMs: 45,
  elbow: 0.1,       // följer armbågen med upp är det en hel armsving, och kastet räknas direkt
  high: -0.03,      // stannar armbågen nere och handen går ända upp till axeln är det en vinkning eller någon som kliar sig
  slow: 0.25, brakeMs: 60, waitMs: 200, // annars räknas kastet när handen bromsar in, eller efter så här lång tid
  out: 0.76, both: 0.45,  // handen får inte gå så här långt ut åt sidan från sin axel. both: när båda armarna breds ut
  hip: 0.1,         // höften får inte åka upp samtidigt (hopp)
  cooldownMs: 650, seen: 0.15, sure: 0.45,
  // Ett riktigt kast: handen kommer från baksvingen (ner, eller utåt från kroppen), vänder längst ner och går upp i fart. Det räknas direkt.
  deep: -0.8, down: 0.15, side: 0.13, backMs: 320, lift: 0.3, liftMs: 230, inward: 0.12,
  easy: 2.6, // kommer handen utåt från kroppen är det så tydligt en sving att den får gå lugnare
};
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angle = y => Math.max(0.3, Math.acos(clamp(-y / 0.97, -1, 1))); // armens vinkel från rakt ner, utläst ur hur högt handen är
export function createRollMoves(limits = {}) {
  const K = { ...ROLL, ...limits }; let body, hist, last, wait;
  function reset() { body = []; hist = []; last = -1e9; wait = {}; }
  reset();
  // Letar efter vändningen längst ner och kräver att handen kom dit i en sving, inte bara lyftes från sidan.
  function swing(k, s, t) {
    const h = hist.at(-1)[k]; let b = -1; hist.forEach((q, i) => { if (t - q.t <= K.liftMs && (b < 0 || q[k].y <= hist[b][k].y)) b = i; });
    if (b < 1) return null; const p = hist[b][k], up = h.y - p.y, dt = t - hist[b].t; if (p.y > K.deep || up < K.lift || dt < 20) return null;
    const before = hist.slice(0, b).filter(q => hist[b].t - q.t <= K.backMs).map(q => q[k]); if (before.length < 2) return null;
    const out = p.x * s - Math.min(...before.map(q => q.x * s)), fell = Math.max(...before.map(q => q.y)) - p.y; if (out < K.side && fell < K.down) return null;
    const v = (angle(h.y) - angle(p.y)) / Math.max(60, dt) * 1000; return v < (out > K.side && h.v > K.sure ? K.easy : K.speed) ? null : { v: Math.max(v, 4.6), k, dx: h.x - p.x, up };
  }
  function track(lm, aspect, t) {
    if (!lm || [11, 12, 23, 24].some(i => (lm[i].visibility ?? 1) < 0.4)) return null;
    const mid = (a, b, k) => (lm[a][k] + lm[b][k]) / 2, sx = mid(11, 12, 'x') * aspect, sy = mid(11, 12, 'y'), hx = mid(23, 24, 'x') * aspect, hy = mid(23, 24, 'y');
    if (hist.length && (t - hist.at(-1).t > 400 || t < hist.at(-1).t)) { hist = []; wait = {}; }
    body.push(Math.hypot(sx - hx, sy - hy)); if (body.length > 45) body.shift(); const T = median(body) || 1, now = { t, hip: hy / T };
    for (const [k, S, E, W, s] of [['right', 12, 14, 16, 1], ['left', 11, 13, 15, -1]]) { const w = lm[W]; now[k] = { y: (sy - w.y) / T, x: -(w.x * aspect - sx) / T, e: (sy - lm[E].y) / T, out: -(w.x - lm[S].x) * aspect / T * s, v: w.visibility ?? 1 }; }
    const prev = hist.at(-1); hist.push(now); while (t - hist[0].t > 700) hist.shift(); const recent = hist.filter(q => t - q.t <= 420);
    if (!prev || t - last < K.cooldownMs) { wait = {}; return null; }
    if (Math.max(...recent.map(q => q.hip)) - now.hip > K.hip) { wait = {}; return null; }
    let best = null; for (const k of ['right', 'left']) {
      const h = now[k], other = now[k === 'right' ? 'left' : 'right'], s = k === 'right' ? 1 : -1, sw = swing(k, s, t); if (sw && h.v >= K.seen && !(h.out > K.both && other.out > K.both)) { if (!best || sw.v > best.v) best = sw; continue; } if (h.y < -0.8) wait[k] = null; if (h.v < K.seen) continue;
      if (h.out > K.out || h.out > K.both && other.out > K.both) { wait[k] = 'nej'; continue; } if (wait[k] === 'nej') continue;
      const hard = h.v < K.sure ? 1.2 : 1; let c = wait[k]; // en skymd hand gissas och darrar, så då krävs lite mer
      for (const q of recent) { const p = q[k], dt = t - q.t; if (dt < K.minMs || dt > K.ms || p.y > K.low || p.v < K.seen) continue;
        const up = h.y - p.y, v = (angle(h.y) - angle(p.y)) / dt * 1000; if (up < K.rise * hard || v < K.speed * hard) continue;
        if (!c || v > c.v) c = { v, p, t: c?.t ?? t }; }
      if (!c) continue; wait[k] = c; const up = h.y - c.p.y, r = hist.filter(q => t - q.t >= K.brakeMs).at(-1) || prev, pace = (angle(h.y) - angle(r[k].y)) / (t - r.t) * 1000;
      const floor = Math.min(...recent.map(q => q[k].y)) + 0.05, b = recent.filter(q => q[k].y < floor).at(-1), vb = (angle(h.y) - angle(b[k].y)) / Math.max(1, t - b.t) * 1000;
      const whole = h.e - c.p.e > Math.max(K.elbow, up * 0.27); if (h.y > K.high && !(whole && vb > K.full)) { wait[k] = 'nej'; continue; }
      if (h.y < -0.35 && (Math.max(...recent.map(q => q[k].x * s)) - h.x * s) > K.inward) continue; // handen är på väg in bakom kroppen: baksving
      if ((vb > K.full && (whole || t - c.t > K.waitMs) || pace < c.v * K.slow) && (!best || c.v > best.v)) best = { v: c.v, k, dx: h.x - c.p.x, up }; }
    if (!best) return null; last = t; wait = {};
    // Armen går av sig själv lite in mot mitten. Det räknas bort, och små drag åt sidan betyder inget.
    const drag = best.dx / Math.max(0.3, best.up) + (best.k === 'right' ? 0.15 : -0.15), curve = clamp((Math.abs(drag) - 0.4) * 0.9, 0, 1) * Math.sign(drag) || 0;
    return { name: 'roll', side: best.k, curve, power: clamp((best.v - 4) / 6, 0, 1), v: best.v };
  }
  return { track, reset };
}
