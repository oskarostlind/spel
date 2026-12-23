// Käglornas fysik, räknad i golvplanet. Ren kod utan grafik, så att den kan provköras för sig och användas till att räkna ut siktet.
// Allt är dubbelt så stort som i verkligheten. Klotet rullar mot minus z.
export const LANE = { half: 1.05, start: 0, head: -9, end: -11.6, wall: 1.36, gutter: 0.34 };
export const BALL = 0.23, PIN = { r: 0.125, h: 0.8, gap: 0.61 };
export const TUNE = { tip: 0.35, j: 0.8, min: 0.7, ball: 1.65, wall: 0.6 };
const G = 9.8, HEAVY = 4.4, STEP = 1 / 240;
// De tio platserna: 0 är kungen längst fram, sedan rad för rad från vänster.
export const SPOT = []; for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) SPOT.push([(i - r / 2) * PIN.gap, LANE.head - r * PIN.gap * 0.866]);

export function createPins() {
  const pins = [], ball = { x: 0, z: LANE.start, vx: 0, vz: 0, y: BALL, on: false, gutter: 0, hook: 0, spin: 0 }; let rest = 0, hits = 0, power = 0;
  const rack = (list, dx = 0) => { pins.length = 0; for (const i of list) pins.push({ i, x: SPOT[i][0] + dx, z: SPOT[i][1], y: 0, vx: 0, vz: 0, vy: 0, th: 0, w: 0, dx: 0, dz: -1, yaw: 0, wob: 0, down: false }); ball.on = false; };
  // a: vinkel i sidled, hook: skruv, så mycket klotet viker av på vägen (meter vid käglorna)
  const roll = (x, speed, a = 0, hook = 0) => { Object.assign(ball, { x, z: LANE.start, y: BALL, vx: a * speed, vz: -speed, on: true, gutter: 0, hook: 2 * hook * speed * speed / (LANE.head * LANE.head), spin: 0 }); rest = 0; };
  function push(p, vx, vz) { // en stöt som får käglan att välta, eller bara vicka till
    p.vx += vx; p.vz += vz; const v = Math.hypot(p.vx, p.vz); if (p.down) return; if (v < TUNE.min) { p.vx = p.vz = 0; p.wob = 0.5; return; }
    p.down = true; p.dx = p.vx / v; p.dz = p.vz / v; p.w = Math.min(9, 1 + v * 1.7); p.vy = v > 4 ? Math.min(2.6, v * 0.28) : 0; hits++; power = Math.max(power, v);
  }
  // Närmaste punkt på en kägla som lutar: den välter ut över golvet och kan ta med sig grannen.
  function reach(p, x, z) { const L = p.down ? PIN.h * Math.sin(Math.min(p.th, 1.57)) : 0, s = L ? Math.max(0, Math.min(1, ((x - p.x) * p.dx + (z - p.z) * p.dz) / L)) : 0; return [p.x + p.dx * L * s, p.z + p.dz * L * s, s]; }
  function sub(h) {
    if (ball.on) {
      const b = ball; b.x += b.vx * h; b.z += b.vz * h; b.spin += Math.abs(b.vz) * h / BALL; if (!b.gutter && b.z > LANE.head) b.vx += b.hook * h;
      const edge = LANE.half - 0.06; if (!b.gutter && b.z > LANE.head + 0.4 && Math.abs(b.x) > edge) { // snäll kant: ett klot som bara snuddar vid rännan stannar uppe
        const s = Math.sign(b.x); if (b.vx * s < 0.24) { b.x = s * edge; b.vx = Math.min(0, b.vx * s) * s; b.hook = 0; } else if (Math.abs(b.x) > LANE.half + 0.05) { b.gutter = s; b.vx = 0; b.hook = 0; } }
      if (b.gutter) { b.x += (b.gutter * (LANE.half + LANE.gutter / 2) - b.x) * Math.min(1, h * 14); b.y += (0.08 - b.y) * Math.min(1, h * 12); }
      else for (const p of pins) { if (p.y > 0.5) continue; const [qx, qz] = reach(p, b.x, b.z), nx = qx - b.x, nz = qz - b.z, d = Math.hypot(nx, nz); if (d > BALL + PIN.r || d < 1e-6) continue;
        const ux = nx / d, uz = nz / d, vn = (b.vx - p.vx) * ux + (b.vz - p.vz) * uz; if (vn <= 0) continue; const j = TUNE.ball * vn / (1 + 1 / HEAVY) * (p.down && p.th > 0.9 ? 0.55 : 1); push(p, ux * j, uz * j); b.vx -= ux * j / HEAVY; b.vz -= uz * j / HEAVY; }
      if (b.z < LANE.head - 1 && b.vz > -2.5) b.vz = -2.5; if (b.z < LANE.end) { b.y -= 5 * h; if (b.z < LANE.end - 1.5) b.on = false; }
    }
    for (const p of pins) { p.wob = Math.max(0, p.wob - h); if (!p.down) continue;
      p.x += p.vx * h; p.z += p.vz * h; if (p.th < 1.5) { p.w += 1.5 * G / PIN.h * Math.sin(p.th) * h; p.th += p.w * h; if (p.th >= 1.5) { p.th = 1.5; p.w = 0; } }
      const v = Math.hypot(p.vx, p.vz), f = Math.min(v, (p.y > 0.02 ? 0.3 : p.th < 1.4 ? 1.5 : 4.5) * h); if (v > 0) { p.vx -= p.vx / v * f; p.vz -= p.vz / v * f; } p.yaw += v * h * 0.5 * (p.i % 2 ? 1 : -1);
      p.vy -= G * h; p.y += p.vy * h; if (p.z > LANE.end + 0.2 && p.y < 0) { p.y = 0; p.vy = p.vy < -1.4 ? -p.vy * 0.35 : 0; }
      if (Math.abs(p.x) > LANE.wall && p.y > -0.3 && p.x * p.vx > 0) p.vx *= -TUNE.wall; }
    for (let i = 0; i < pins.length; i++) for (let k = i + 1; k < pins.length; k++) {
      let a = pins[i], b = pins[k]; if (!a.down && !b.down || a.down && b.down && (a.th > 1 || b.th > 1)) continue; if (!a.down) [a, b] = [b, a]; if (a.y > 0.6 || b.y > 0.6) continue;
      const [qx, qz, s] = reach(a, b.x, b.z), nx = b.x - qx, nz = b.z - qz, d = Math.hypot(nx, nz); if (d > PIN.r * 1.9 || d < 1e-6) continue; const ux = nx / d, uz = nz / d, tip = a.th < 1.5 ? PIN.h * Math.cos(a.th) * a.w * s * TUNE.tip : 0;
      const vn = (a.vx + a.dx * tip - b.vx) * ux + (a.vz + a.dz * tip - b.vz) * uz; if (vn <= 0) continue; const j = vn * TUNE.j; push(b, ux * j, uz * j); a.vx -= ux * j; a.vz -= uz * j; }
  }
  let left = 0; function step(dt) { left += dt; hits = 0; power = 0; while (left >= STEP) { left -= STEP; sub(STEP); } rest = pins.some(p => p.down && (p.th < 1.5 || Math.hypot(p.vx, p.vz) > 0.5 && p.z > LANE.end)) ? 0 : rest + dt; return { hits, power }; }
  // Hoppar fram till strax före käglorna med exakt samma småsteg, så att ett provkast ger samma svar som det riktiga.
  const skip = () => { const b = ball, n = Math.floor((LANE.start - LANE.head - 0.9) / -b.vz / STEP); b.x += n * STEP * b.vx + b.hook * STEP * STEP * n * (n - 1) / 2; b.z += n * STEP * b.vz; b.vx += b.hook * STEP * n; };
  const down = () => pins.filter(p => p.down).length;
  return { pins, ball, rack, roll, step, down, skip, zero: () => { left = 0; }, still: () => rest };
}
// Provrullar i minnet: hur många faller om klotet rullar rakt fram härifrån?
const probe = createPins();
export function predict(pins, x, speed, a = 0, hook = 0) { probe.pins.length = 0; probe.zero(); for (const p of pins) probe.pins.push({ ...p }); probe.roll(x, speed, a, hook); probe.skip(); for (let i = 0; i < 45; i++) probe.step(1 / 30); return probe.down(); }
// Spärrjaktens tio uppställningar, lättast först. Spegelvänds ibland.
export const SETS = [[0, 1, 2], [1, 3], [5, 9], [0], [6], [2, 4, 5], [1, 3, 6], [0, 2, 5, 9], [3, 6, 7], [0, 1, 2, 4]];
const MIRROR = [0, 2, 1, 5, 4, 3, 9, 8, 7, 6]; export const flip = s => s.map(i => MIRROR[i]);
// Riktiga bowlingpoäng för n rutor. rolls: antal fällda per klot. Ger rutornas tecken och summa (null tills den är klar).
export function tally(rolls, n = 5) {
  const out = []; let i = 0, sum = 0, open = true;
  for (let f = 0; f < n; f++) { const a = rolls[i], b = rolls[i + 1], c = rolls[i + 2], last = f === n - 1, X = a === 10, S = !X && a + b === 10, need = X || S ? 3 : 2, got = rolls.slice(i, i + need), m = v => v === undefined ? '' : v === 10 ? 'X' : v === 0 ? '-' : String(v);
    const marks = X ? last ? ['X', m(b), b !== 10 && b + c === 10 ? '/' : m(c)] : ['', 'X'] : [m(a), S ? '/' : m(b), ...(last ? [S ? m(c) : ''] : [])], done = got.length === need; if (done && open) sum += got.reduce((p, q) => p + q, 0); else open = false;
    out.push({ marks, total: done && open ? sum : null, played: last ? done : X || b !== undefined, first: i }); i += X && !last ? 1 : 2; }
  return out;
}
