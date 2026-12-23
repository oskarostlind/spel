// Tolkar kroppens leder till spelrörelser. Ren logik, inga beroenden, så den går att testa utan kamera.
// Alla mått räknas i "bållängder" (axel till höft), så gränserna passar både barn och vuxna.
// Gränserna är satta för spelare som slår med breda svingar och sällan står helt still.
export const LIMITS = {
  calibrateMs: 1500,   // så länge ska spelaren stå någorlunda stilla före start
  stillness: 0.16,     // tillåten rörelse i höjdled under tiden (median)
  baseMs: 8000,        // utgångsläget är medianen av så här lång tid, så det följer med om spelaren flyttar sig
  jump: 0.24,          // höft och axlar uppåt
  duck: 0.42,          // axlar nedåt
  duckOff: 0.25,
  swing: 7.5,          // handledens fart jämfört med axlarna, bållängder per sekund
  swingOff: 4.5,
  swingMs: 100,        // tidsfönster som farten mäts över
  thrust: 0.36,        // slag rakt mot kameran: armbågen lyfts och armen ser kortare ut (summan, bållängder)
  thrustPart: 0.07,    // båda delarna måste vara minst så här stora
  thrustMs: 180,
  punchCooldownMs: 330,
  jumpCooldownMs: 700,
  sideGain: 1.6,       // bållängder i sidled -> spelets meter
  lostMs: 700,
};
const NOSE = 0, LS = 11, RS = 12, LE = 13, RE = 14, LW = 15, RW = 16, LH = 23, RH = 24;
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

// Står spelaren och kameran bra? Ger en kod för det som behöver ändras, eller null när allt syns.
export function framing(lm) {
  if (!lm) return 'none';
  const seen = i => (lm[i].visibility ?? 1) > 0.5, y = i => lm[i].y;
  if (![LS, RS, LH, RH].every(seen)) return 'none';
  const top = y(NOSE), knees = Math.max(y(25), y(26)), T = Math.abs((y(LH) + y(RH) - y(LS) - y(RS)) / 2), x = (lm[LH].x + lm[RH].x) / 2;
  if (T > 0.38 || (top < 0.06 && knees > 0.96)) return 'back'; // fötterna behövs bara när man sparkar
  if (top < 0.06) return 'up';
  if (knees > 1.0) return y(LH) > 0.9 ? 'down' : 'back';
  if (T < 0.1) return 'closer';
  if (x < 0.3) return 'goRight'; if (x > 0.7) return 'goLeft'; // bilden är ospeglad
  return null;
}

export function createMoves(limits = {}) {
  const K = { ...LIMITS, ...limits };
  let base, body, wrists, arms, lastSeen, duck, lastJump, jumpArmed, sideX, punched, armed, nextBase;
  function reset() {
    base = null; body = []; wrists = []; arms = []; lastSeen = -1e9; duck = false; lastJump = -1e9; jumpArmed = true; sideX = 0; nextBase = 0;
    punched = { left: -1e9, right: -1e9 }; armed = { left: true, right: true };
  }
  reset();
  const setBase = s => { base = { hx: median(s.map(q => q.hx)), hy: median(s.map(q => q.hy)), sy: median(s.map(q => q.sy)), T: median(s.map(q => q.T)) }; };

  // lm: 33 punkter (0..1), world: 33 punkter i meter, aspect: bredd/höjd, t: ms
  function update(lm, world, aspect, t) {
    const out = { visible: false, calibrated: !!base, progress: 0, punches: [], jump: false, duck, x: sideX, handsUp: false };
    // Huvudet får hamna utanför bild, men axlar och höfter måste synas.
    const ok = lm && [LS, RS, LH, RH].every(i => (lm[i].visibility ?? 1) > 0.5 && lm[i].y > -0.15 && lm[i].y < 1.05 && lm[i].x > -0.1 && lm[i].x < 1.1);
    if (!ok) { if (t - lastSeen > K.lostMs) { wrists = []; arms = []; duck = out.duck = false; if (!base) body = []; } return out; }
    lastSeen = t; out.visible = true;
    const q = { t, hx: (lm[LH].x + lm[RH].x) / 2 * aspect, hy: (lm[LH].y + lm[RH].y) / 2, sx: (lm[LS].x + lm[RS].x) / 2 * aspect, sy: (lm[LS].y + lm[RS].y) / 2 };
    q.T = Math.hypot(q.sx - q.hx, q.sy - q.hy); body.push(q);
    out.handsUp = [LW, RW].every(i => (lm[i].visibility ?? 1) > 0.4 && lm[i].y < lm[NOSE].y - q.T * 0.15);

    if (!base) {
      while (t - body[0].t > K.calibrateMs) body.shift();
      const span = t - body[0].t, T = median(body.map(p => p.T));
      const spread = k => { const m = median(body.map(p => p[k])); return median(body.map(p => Math.abs(p[k] - m))) / T; };
      const calm = T > 0.08 && Math.max(spread('hy'), spread('sy')) < K.stillness && Math.abs(q.sy - median(body.map(p => p.sy))) < K.stillness * 2 * T;
      out.progress = Math.min(1, span / (K.calibrateMs * 0.9)) * (calm ? 1 : 0.5);
      if (calm && out.progress >= 1 && body.length >= 8) { setBase(body); out.calibrated = true; }
      return out;
    }
    while (t - body[0].t > K.baseMs) body.shift();
    if (t > nextBase && t - body[0].t > K.baseMs * 0.5) { setBase(body); nextBase = t + 250; }

    const T = base.T, upHip = (base.hy - q.hy) / T, upSh = (base.sy - q.sy) / T;
    duck = duck ? -upSh > K.duckOff : -upSh > K.duck; out.duck = duck;
    if (upHip > K.jump && upSh > K.jump && jumpArmed && t - lastJump > K.jumpCooldownMs) { out.jump = true; lastJump = t; jumpArmed = false; }
    if (upHip < K.jump * 0.5) jumpArmed = true;
    // Kamerabilden är ospeglad, så spelarens vänster är bildens höger.
    const target = Math.max(-2.6, Math.min(2.6, -(q.hx - base.hx) / T * K.sideGain));
    sideX += (target - sideX) * 0.5; out.x = sideX;

    // Slag: snabb handled jämfört med axlarna. Bilden ger svingar i sidled, world-punkterna ger raka slag mot kameran.
    const w = { t };
    for (const [side, i] of [['left', LW], ['right', RW]]) w[side] = {
      a: [(lm[i].x * aspect - q.sx) / T, (lm[i].y - q.sy) / T, 0],
      b: world ? ['x', 'y', 'z'].map(k => (world[i][k] - (world[LS][k] + world[RS][k]) / 2) / 0.4) : null,
    };
    const dist = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    while (wrists.length > 1 && t - wrists[1].t >= K.swingMs * 0.9 || wrists.length && t - wrists[0].t > 320) wrists.shift();
    const old = wrists[0], v = { left: 0, right: 0 }, thrust = { left: 0, right: 0 };
    if (old && t - old.t >= K.swingMs * 0.5) for (const side of ['left', 'right'])
      v[side] = Math.max(dist(w[side].a, old[side].a), w[side].b && old[side].b ? dist(w[side].b, old[side].b) : 0) / ((t - old.t) / 1000);

    // Raka slag syns knappt på handen, och djupvärdet från modellen är för trögt för att användas.
    // Däremot lyfts armbågen mot axelhöjd samtidigt som armen blir kortare i bilden.
    const arm = { t }, len = (a, b) => Math.hypot((lm[a].x - lm[b].x) * aspect, lm[a].y - lm[b].y) / T;
    for (const [side, S, E, W] of [['left', LS, LE, LW], ['right', RS, RE, RW]]) arm[side] = { drop: (lm[E].y - lm[S].y) / T, hand: (lm[W].y - lm[S].y) / T, len: len(S, E) + len(E, W) };
    while (arms.length > 1 && t - arms[1].t >= K.thrustMs || arms.length && t - arms[0].t > 320) arms.shift();
    if (arms.length) for (const side of ['left', 'right']) {
      const now = arm[side], lift = Math.max(...arms.map(p => p[side].drop)) - now.drop, shrink = Math.max(...arms.map(p => p[side].len)) - now.len;
      if (now.hand > -0.75 && now.hand < 0.45 && lift > K.thrustPart && shrink > K.thrustPart) thrust[side] = lift + Math.min(0.6, shrink);
    }
    arms.push(arm);

    // En sving drar ofta med sig andra armen, så räkna bara den som rör sig mest.
    const force = side => Math.max(v[side] / K.swing, thrust[side] / K.thrust);
    for (const side of ['left', 'right']) {
      if (v[side] < K.swingOff && thrust[side] < K.thrustPart * 2) armed[side] = true;
      if (force(side) > 1 && force(side) >= force(side === 'left' ? 'right' : 'left') && armed[side] && !out.handsUp && t - Math.max(punched.left, punched.right) > K.punchCooldownMs) {
        out.punches.push(side); punched[side] = t; armed[side] = false;
      }
    }
    wrists.push(w);
    return out;
  }
  return { update, reset, get base() { return base; } };
}
