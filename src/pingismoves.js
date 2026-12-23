// Pingisslag: ett kort slag med en hand, forehand eller backhand. Mäts i bållängder från axlarna, så att kliv, hopp och duck inte räknas.
// Slaget ska kännas igen medan handen är på väg, därför räcker en kort bit (move) om den går fort (speed).
export const STROKE = {
  seen: 0.2, dim: 0.5,        // under seen syns handen inte alls, under dim är den skymd och måste röra sig mer (dimGain)
  dimGain: 1.25, ms: 140,     // så långt bakåt i tiden tittar vi
  move: 0.28, speed: 2.8,     // hur långt och hur fort (bållängder, bållängder per sekund)
  own: 0.55,                  // så stor del av rörelsen måste handen göra själv i bilden, annars är det kroppen som flyttar sig
  high: 0.12, low: -1.3,      // handen ska vara mellan axel och höft. Vinka och klia sig i ansiktet är högre upp.
  flat: 0.42,                 // så mycket i sidled jämfört med i höjdled
  thrust: 0.4, part: 0.09,    // slag rakt mot kameran: armbågen lyfts och armen ser kortare ut
  along: 0.16, pace: 1.5,     // ... och handen måste ändå röra sig så här mycket i bilden
  elbow: 0.35,                // armbågen följer med i ett riktigt slag och räknas till en del
  steep: 0.32,                // går handen rakare upp än så lyfts den bara (peka, klia sig)
  turned: 0.68, turnGain: 0.8, hang: -0.88, // vriden kropp: mindre rörelse räcker, och ett slag uppåt räknas om armen inte hängde nyss
  thrustMs: 200, body: 0.1,   // axlarna får inte åka upp eller ner (hopp, duck) mer än så här
  coolMs: 240, calm: 1.5,     // nytt slag först när handen lugnat sig, eller vänt
};
const LS = 11, RS = 12, LH = 23, RH = 24, ARM = { left: [11, 13, 15], right: [12, 14, 16] }, SIDES = ['left', 'right'];
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
export function createStroke(limits = {}) {
  const K = { ...STROKE, ...limits }; let hist, size, last, dir, armed, hand, path;
  function reset() { hist = []; size = []; last = -1e9; dir = null; armed = { left: true, right: true }; hand = 'right'; path = { left: 0, right: 0 }; }
  reset();
  // Ger null eller { name: 'swing', hand, dx, dy, speed, body }. body är sant för slag rakt framåt.
  function update(lm, aspect, t) {
    if (!lm || ![LS, RS, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.5)) { hist = []; return null; }
    const mx = (a, b) => (lm[a].x + lm[b].x) / 2 * aspect, my = (a, b) => (lm[a].y + lm[b].y) / 2, sx = mx(LS, RS), sy = my(LS, RS), hy = my(LH, RH);
    size.push(Math.hypot(sx - mx(LH, RH), sy - hy)); if (size.length > 45) size.shift(); const T = median(size) || 1, now = { t, sx, sy, hy }, side = Math.abs(lm[LS].x - lm[RS].x) * aspect / T < K.turned; // står spelaren vriden syns bara en del av slaget
    for (const s of SIDES) { const [a, e, w] = ARM[s].map(i => lm[i]), len = (p, q) => Math.hypot((p.x - q.x) * aspect, p.y - q.y) / T; now[s] = { x: -(w.x * aspect - sx) / T, y: (sy - w.y) / T, v: w.visibility ?? 1, drop: (e.y - a.y) / T, len: len(a, e) + len(e, w), ev: e.visibility ?? 1, ex: -(e.x * aspect - sx) / T, ey: (sy - e.y) / T }; }
    const prev = hist.at(-1); if (prev && t - prev.t > 260) hist = []; // långt glapp: börja om
    hist.push(now); while (t - hist[0].t > 420) hist.shift(); if (hist.length < 2) return null;
    // Racketen visas i den hand som rört sig mest på sista tiden.
    const fade = Math.exp(-(t - prev.t) / 350); for (const s of SIDES) path[s] = path[s] * fade + (now[s].v > 0.35 ? Math.max(0, Math.hypot(now[s].x - prev[s].x, now[s].y - prev[s].y) - 0.03) : 0);
    const other = hand === 'left' ? 'right' : 'left'; if (path[other] > 0.55 && path[other] > path[hand] * 2) hand = other;

    let best = null; const speed = {};
    for (const s of SIDES) {
      const n = now[s], o = now[s === 'left' ? 'right' : 'left'], free = side && hist.every(h => h[s].y > K.hang), small = side ? K.turnGain : 1; speed[s] = Math.hypot(n.x - prev[s].x, n.y - prev[s].y) / Math.max(0.02, (t - prev.t) / 1000);
      if (n.v < K.seen || n.y > K.high || n.y < K.low) continue;
      for (const q of hist) {
        const ms = t - q.t, p = q[s]; if (!ms || ms > K.thrustMs || ms < 45 || p.v < K.seen || p.y > K.high + 0.1) continue;
        const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy), g = Math.min(n.v, p.v) < K.dim ? K.dimGain : 1, tilt = Math.max(Math.abs(now.sy - q.sy), Math.abs(now.hy - q.hy)) / T, bump = tilt > K.body;
        const lift = p.drop - n.drop, shrink = p.len - n.len, raise = Math.abs(dx) < Math.abs(dy) * (free ? 0 : K.steep), push = !bump && !raise && Math.min(n.ev, p.ev) > 0.4 && n.y > -0.8 && d > K.along && d / (ms / 1000) > K.pace && lift > K.part && shrink > K.part ? (lift + Math.min(0.6, shrink)) / K.thrust / g / small : 0;
        let force = push;
        if (ms <= K.ms) {
          // Handens egen rörelse i bilden, utan axlarna. Vid ett kliv är det axlarna som flyttar sig, inte handen.
          const ox = dx - (now.sx - q.sx) / T, oy = dy - (now.sy - q.sy) / T, own = (ox * dx + oy * dy) / (d * d || 1), flat = Math.abs(dx) / (Math.abs(dy) || 0.01);
          const u = q === hist.at(-2) || hist.length < 3 ? 1.15 : 1; // bara två bilder: lite större rörelse, så att ett hopp i mätningen inte räknas
          const od = o.x - q[s === 'left' ? 'right' : 'left'].x, clap = od * dx < 0 && Math.abs(od) > Math.abs(dx) * 0.6 && Math.abs(n.x - o.x) < 1.1 && Math.abs(p.y - n.y) < 0.2; // klappa händerna
          const m = d + (Math.min(n.ev, p.ev) > 0.5 ? Math.min(d, Math.hypot(n.ex - p.ex, n.ey - p.ey)) * K.elbow : 0), f = Math.min(m / K.move, m / (ms / 1000) / K.speed) / g / u / small / (bump ? 1.8 : 1);
          if (f > force && own > K.own && flat > (dy < 0 ? K.flat * 1.4 : free ? 0 : K.flat) && !clap) force = f;
        }
        if (force > 1 && (!best || force > best.force)) best = { force, s, dx, dy, body: force === push };
      }
    }
    for (const s of SIDES) if (speed[s] < K.calm) armed[s] = true;
    if (!best || t - last < K.coolMs) return null;
    const turned = dir && dir.s === best.s && dir.dx * best.dx + dir.dy * best.dy < 0; if (!armed[best.s] && !turned) return null;
    last = t; dir = best; armed[best.s] = false; hand = best.s; path[hand] = 1; path[hand === 'left' ? 'right' : 'left'] *= 0.3;
    return { name: 'swing', hand, dx: best.dx, dy: best.dy, speed: speed[hand], body: best.body };
  }
  return { update, reset, get hand() { return hand; } };
}
