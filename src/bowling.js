// Bowling. Egen hall, Midnattshallen, med käglor som har ansikten. Fysiken ligger i bowlingphys.js och rörelsen i bowlingmoves.js.
// Tre spelsätt: serie (fem rutor med riktiga poäng), spare (Spärrjakten, tio uppställningar) och rain (Käglregn, en minut).
import { createPins, predict, tally, flip, SETS, SPOT, LANE, BALL, PIN } from './bowlingphys.js';
import { createRollMoves } from './bowlingmoves.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u, ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const DARK = 0x14202e, CORAL = 0xff6f61, MINT = 0x6fe8d2, GOLD = 0xffd23f, CREAM = 0xfff8ea, GREEN = 0x9df5a8, SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c], CROWD = [CORAL, GOLD, 0x5a8fe8, MINT, CREAM];
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], FRAMES = 5, SPEED = 9.5, REACH = 0.85, NEAR = 0.24, CURVE = 0.4; // REACH: så långt ut når siktet, NEAR: så nära det gröna hjälper siktet till, CURVE: skruv i meter
const PARTS = [[0.17, 0.1, 0.05, CREAM], [0.26, 0.27, 0.235, CREAM], [0.2, 0.09, 0.415, CREAM], [0.13, 0.12, 0.52, CORAL], [0.18, 0.2, 0.68, CREAM], [0.035, 0.06, 0.69, DARK, -0.045], [0.035, 0.06, 0.69, DARK, 0.045]]; // bredd, höjd, y, färg, öga

const count = (n, a, b) => `${n} ${n === 1 ? a : b}`;
export const BOWLING = [
  { id: 'w_serie', name: 'Serien', desc: 'Fem rutor med två klot var', play: 'serie', tries: FRAMES, intro: ['SERIEN', 'Svinga armen bakåt och rulla klotet framåt'], stars: S => three(S.score, 40, 62, 85), sum: S => `${count(S.goals, 'strike', 'strikar')} och ${count(S.spares, 'spärr', 'spärrar')}` },
  { id: 'w_prick', name: 'Spärrjakten', desc: 'Fäll alla käglor med ett enda klot', play: 'spare', tries: SETS.length, intro: ['SPÄRRJAKTEN', 'Kliv i sidled till det gröna och rulla klotet'], stars: S => three(S.goals, 3, 6, 8), sum: S => `${S.goals} av ${S.tries} uppställningar` },
  { id: 'w_minut', name: 'Käglregnet', desc: 'Fäll så många du hinner på en minut', play: 'rain', time: 60, intro: ['KÄGLREGNET', 'Guldkäglan ger fem extra'], stars: S => three(S.goals, 75, 135, 180), sum: S => `${S.goals} käglor och ${S.golds} av guld` },
].map(l => ({ ...l, kind: 'Bowling', sport: 'bowling', strike: 'throw', slide: true }));

export function createBowling(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow } = kit, camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 120), P = createPins(), moves = createRollMoves();
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, x: 0, jumpT: 9, hint: null, eta: null, res: [], tgt: null, rolls: [], spares: 0, golds: 0, side: 'right' };
  const input = { x: 0, hands: null }; let A, level, clock = 0, trail = [], crowdUp = 0, shake = 0, lastSec = 0, idleT = 0, flash = 0, map = null, off = 0, gold = -1, standing = 10, cz = 3.9, before = 0, board, order = [], rackT = 9, swept = true, shotT = 0;

  // ---------- hallen ----------
  function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  const flat = (w, d, m, x, y, z) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); q.position.set(x, y, z); A.scene.add(q); return q; };
  const M = new THREE.Matrix4(), C = new THREE.Color(), O = new THREE.Object3D(), OFF = new THREE.Matrix4().makeScale(0, 0, 0);
  const inst = (n, into, m = new THREE.MeshLambertMaterial()) => { const q = new THREE.InstancedMesh(cube, m, n); q.frustumCulled = false; into.add(q); for (let i = 0; i < n; i++) { q.setMatrixAt(i, OFF); q.setColorAt(i, C.set(0xffffff)); } return q; };
  const PART = PARTS.map(([w, h, y, , eye]) => new THREE.Matrix4().makeScale(w, h, eye ? 0.03 : w).setPosition(eye || 0, y, eye ? 0.09 : 0));
  function hall() {
    if (A) return; const scene = new THREE.Scene(), a = A = { scene, crowd: [] }, r = rng(41), W = 3.3;
    scene.background = new THREE.Color(0x173247); scene.fog = new THREE.Fog(0x173247, 18, 42); scene.add(new THREE.HemisphereLight(0xeafcff, 0x8a6a7e, 2.1)); const sun = new THREE.DirectionalLight(0xfff3dc, 1.7); sun.position.set(-3, 9, 8); scene.add(sun);
    // banan: 1 meter = 32 bildpunkter, med pilar att sikta på
    const lane = paint(68, 400, g => { for (let i = 0; i < 17; i++) { g.fillStyle = ['#f0b566', '#e8a955', '#f6c078', '#eeb060'][(i * 7 + (i >> 1)) % 4]; g.fillRect(i * 4, 0, 4, 400); } g.fillStyle = '#c98a3f'; for (let i = 0; i < 70; i++) g.fillRect((r() * 17 | 0) * 4, r() * 400, 4, 1); g.fillStyle = '#ff6f61'; for (let i = -3; i <= 3; i++) for (let k = 0; k < 4; k++) g.fillRect(34 + i * 9 - k, 268 + Math.abs(i) * 9 + k * 3, 1 + k * 2, 3); g.fillStyle = '#6b4a5e'; for (let i = -3; i <= 3; i++) g.fillRect(33 + i * 9, 352, 2, 4); g.fillStyle = '#fff8ea'; g.fillRect(0, 396, 68, 4); });
    const wood = new THREE.MeshLambertMaterial({ map: lane }), walk = paint(128, 48, g => { for (let y = 0; y < 48; y += 4) for (let x = -(y * 5 % 24); x < 128; x += 24) { g.fillStyle = ['#a86f52', '#b27a5a', '#9f674b'][r() * 3 | 0]; g.fillRect(x, y, 24, 4); } });
    flat(30, 9, new THREE.MeshLambertMaterial({ map: walk }), 0, 0, 4.5); flat(60, 60, mat(0x1d3a52), 0, -0.4, -10);
    const len = -LANE.end, mid = LANE.end / 2, still = [];
    for (let i = -3; i <= 3; i++) { const x = i * W; flat(LANE.half * 2, len, wood, x, 0, mid); for (const s of [-1, 1]) { const gx = x + s * (LANE.half + LANE.gutter / 2); flat(LANE.gutter, len, mat(0x2b4a63), gx, -0.13, mid); box(scene, 0.03, 0.14, len, x + s * (LANE.half + 0.015), -0.07, mid, mat(0xb9793a)); }
      box(scene, 0.44, 0.22, len, x + W / 2, 0, mid, mat(0x3d6f8c)); box(scene, 0.1, 0.05, len, x + W / 2, 0.13, mid, glow(i % 2 ? CORAL : MINT)); box(scene, 0.44, 3, 2.9, x + W / 2, 1, LANE.end + 0.85, mat(0x24465f)); if (i) for (const [px, pz] of SPOT) if (r() < 0.8) still.push([x + px, pz]); }
    flat(30, 3, mat(0x10222f), 0, -0.38, LANE.end - 1.5); box(scene, 30, 3.9, 0.2, 0, 1.2, LANE.end - 2.4, mat(0x0f1f2c));
    // målningen ovanför käglorna: nattstad, måne och en krönt kägla
    const art = paint(384, 72, g => { g.fillStyle = '#1f2f5c'; g.fillRect(0, 0, 384, 72); g.fillStyle = '#2b3f78'; g.fillRect(0, 34, 384, 38); for (let i = 0; i < 90; i++) { g.fillStyle = ['#fff8ea', '#ffd23f', '#6fe8d2'][i % 3]; g.fillRect(r() * 384, r() * 40, 2, 2); }
      for (let x = 0; x < 384; x += 14) { const h = 14 + r() * 30; g.fillStyle = ['#ff6f61', '#d9527e', '#7a4fb0'][r() * 3 | 0]; g.fillRect(x, 72 - h, 13, h); g.fillStyle = '#ffd98a'; for (let y = 72 - h + 3; y < 70; y += 6) for (let k = 2; k < 11; k += 4) if (r() < 0.55) g.fillRect(x + k, y, 2, 3); }
      const pin = (x, y, s) => { g.fillStyle = '#fff8ea'; for (const [w, h, d] of [[6, 7, 0], [4, 4, 7], [9, 11, 11], [6, 4, 22]]) g.fillRect(x - w * s / 2, y + d * s, w * s, h * s); g.fillStyle = '#ff6f61'; g.fillRect(x - 2 * s, y + 7 * s, 4 * s, 3 * s); g.fillStyle = '#14202e'; g.fillRect(x - 2 * s, y + 3 * s, s, 2 * s); g.fillRect(x + s, y + 3 * s, s, 2 * s); g.fillStyle = '#ffd23f'; g.fillRect(x - 3 * s, y - 2 * s, 6 * s, 2 * s); for (const k of [-3, -0.5, 2]) g.fillRect(x + k * s, y - 4 * s, s, 2 * s); };
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(192, 40, 31, 0, 7); g.fill(); g.fillStyle = '#ffe58a'; g.beginPath(); g.arc(188, 37, 24, 0, 7); g.fill(); pin(192, 14, 2); pin(150, 32, 1.3); pin(234, 32, 1.3); });
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 3.3), new THREE.MeshBasicMaterial({ map: art, fog: false })); mural.position.set(0, 3.1, LANE.end + 2.35); scene.add(mural); a.mural = mural.material; box(scene, 24, 0.16, 0.3, 0, 1.42, LANE.end + 2.4, glow(GOLD)); box(scene, 24, 0.16, 0.3, 0, 4.8, LANE.end + 2.4, glow(CORAL)); box(scene, 40, 6, 0.2, 0, 7.8, LANE.end + 2.3, mat(0x1b3a52));
    a.neon = []; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const m = new THREE.MeshBasicMaterial({ color: [MINT, CORAL, GOLD][i % 3], fog: false }), q = box(scene, 4.6, 0.1, 0.14, s * 2.15, 5.7, 1.5 - i * 2.3, m); q.rotation.z = -s * 0.24; a.neon.push(m); }
    // bänkar och publik längs väggarna
    const seats = [], fans = [[], [], []]; for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { seats.push([s * (9.4 + k * 1.1), 0.3 + k * 0.6, -4, 1.1, 0.6, 18]); for (let i = 0; i < 14; i++) if (r() < 0.8) fans[(i + k) % 3].push([s * (9.4 + k * 1.1), 0.95 + k * 0.6, 3 - i * 1.15]); }
    const sm = inst(seats.length, scene); seats.forEach((q, i) => { sm.setMatrixAt(i, M.makeScale(q[3], q[4], q[5]).setPosition(q[0], q[1], q[2])); sm.setColorAt(i, C.set(i % 4 < 2 ? 0x2c5674 : 0x356485)); });
    fans.forEach(F => { const g = new THREE.Group(); scene.add(g); a.crowd.push(g); const m = inst(F.length * 2, g); F.forEach((q, i) => { m.setMatrixAt(i * 2, M.makeScale(0.6, 0.65, 0.5).setPosition(...q)); m.setColorAt(i * 2, C.set(CROWD[r() * 5 | 0])); m.setMatrixAt(i * 2 + 1, M.makeScale(0.42, 0.42, 0.42).setPosition(q[0], q[1] + 0.54, q[2])); m.setColorAt(i * 2 + 1, C.set(SKIN[r() * 3 | 0])); }); });
    const np = inst(still.length * 5, scene); still.forEach(([x, z], i) => { for (let k = 0; k < 5; k++) { O.position.set(x, 0, z); O.rotation.set(0, 0, 0); O.scale.setScalar(1); O.updateMatrix(); np.setMatrixAt(i * 5 + k, M.multiplyMatrices(O.matrix, PART[k])); np.setColorAt(i * 5 + k, C.set(k === 3 ? MINT : 0xd9dee0)); } });
    // käglorna, bommen som sopar, klotet och handen
    a.pins = inst(10 * PARTS.length, scene); a.drops = inst(10, scene, new THREE.MeshBasicMaterial({ color: 0x5a3a2a, transparent: true, opacity: 0.35, depthWrite: false }));
    a.bar = joint(scene, 0, 3, LANE.head + 0.7); box(a.bar, 2.7, 0.42, 0.12, 0, 0.25, 0, mat(0x3d6f8c)); box(a.bar, 2.7, 0.1, 0.14, 0, 0.25, 0.01, glow(GOLD)); for (const s of [-1, 1]) box(a.bar, 0.1, 3, 0.1, s * 1.2, 1.9, 0, mat(0x3d6f8c));
    const b = a.ball = joint(scene, 0, BALL, 0), q = BALL * 2; a.skin = mat(0x7a4fd0).clone(); a.spin = joint(b, 0, 0, 0); for (const s of [[1, 0.7, 0.7], [0.7, 1, 0.7], [0.7, 0.7, 1], [0.88, 0.88, 0.6], [0.6, 0.88, 0.88], [0.88, 0.6, 0.88]]) box(a.spin, ...s.map(v => v * q), 0, 0, 0, a.skin); for (const [x, y] of [[-0.06, 0.05], [0.06, 0.05], [0, -0.06]]) for (const s of [-1, 1]) box(a.spin, 0.055, 0.055, 0.02, x, y, s * BALL, mat(DARK)); box(a.spin, q * 1.02, 0.07, 0.3, 0, 0, 0, glow(MINT)); box(a.spin, 0.07, q * 1.02, 0.3, 0, 0, 0, glow(MINT));
    a.shade = flat(0.62, 0.62, new THREE.MeshBasicMaterial({ color: 0x3a2218, transparent: true, opacity: 0.4, depthWrite: false }), 0, 0.012, 0);
    a.hand = joint(scene, 0, 0, 0); box(a.hand, 0.34, 0.12, 0.34, 0, -0.28, 0.02, mat(SKIN[0])); for (let i = 0; i < 4; i++) box(a.hand, 0.07, 0.2, 0.09, -0.13 + i * 0.087, -0.2, -0.2, mat(SKIN[0])); a.thumb = box(a.hand, 0.09, 0.22, 0.12, 0, -0.16, 0.06, mat(SKIN[0])); box(a.hand, 0.26, 0.2, 0.34, 0, -0.36, 0.3, mat(CORAL)); box(a.hand, 0.27, 0.21, 0.07, 0, -0.36, 0.22, mat(CREAM));
    // siktet: prickar längs banan och ett grönt fält där det är bra att stå
    a.dots = inst(14, scene, new THREE.MeshBasicMaterial({ fog: false, transparent: true, opacity: 0.95, depthWrite: false })); a.zone = flat(0.34, 5.2, new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.5, depthWrite: false, fog: false }), 0, 0.014, -4.6); a.tip = joint(scene, 0, 0, 0); for (let i = 0; i < 3; i++) box(a.tip, 0.12 + i * 0.13, 0.1, 0.1, 0, i * 0.1, 0, glow(GREEN));
    a.parts = inst(140, scene); a.pp = Array.from({ length: 140 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); a.pi = 0;
    board = document.createElement('div'); board.style.cssText = 'position:absolute;left:max(3vw,env(safe-area-inset-left));top:max(2.5vh,env(safe-area-inset-top));display:none;gap:.18em;font-size:clamp(17px,2.7vw,40px);line-height:1.15;text-align:center'; document.getElementById('hud')?.append(board);
  }
  function burst(x, y, z, cols, n, power = 4) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.6 + Math.random() * 0.8; q.s = 0.05 + Math.random() * 0.09; q.p.set(x, y, z); q.v.set((Math.random() - 0.5) * power * 1.6, Math.random() * power * 1.2, (Math.random() - 0.4) * power); A.parts.setColorAt(A.pi, C.set(cols[Math.random() * cols.length | 0])); A.pi = (A.pi + 1) % 140; } A.parts.instanceColor.needsUpdate = true; }

  // ---------- gemensamt ----------
  const set = s => { S.state = s; S.st = 0; }, hint = k => { if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  const praise = (label, big) => { ui.pop(label); if (big) { sfx.play('cheer'); crowdUp = 2; flash = 1.4; burst(off, 0.8, LANE.head - 0.8, [CORAL, GOLD, MINT, CREAM], 60, 5); } else crowdUp = 0.8; };
  const streak = ok => { S.combo = ok ? S.combo + 1 : 0; S.best = Math.max(S.best, S.combo); };
  function end(won) { S.phase = won ? 'won' : 'lost'; S.endT = S.t; hint(null); ui.end(won, S, level); }
  function drawBoard() { const on = level?.play === 'serie' && S.phase !== 'idle'; board.style.display = on ? 'flex' : 'none'; const pop = document.getElementById('pop'); if (pop) pop.style.top = S.phase === 'idle' ? '' : '23vh'; if (!on) return; // ropen ska inte skymma käglorna
    const F = tally(S.rolls, FRAMES), at = F.findIndex(f => !f.played);
    board.innerHTML = F.map((f, i) => `<div style="background:${i === at ? '#ffd23f' : '#14202edd'};color:${i === at ? '#14202e' : '#fff8ea'};text-shadow:none;padding:.12em .1em;width:${i === FRAMES - 1 ? 2.9 : 2.2}em"><div style="display:flex;justify-content:space-around;height:1.1em">${f.marks.map(m => `<span style="${m === 'X' || m === '/' ? `color:${i === at ? '#b3261e' : '#9df5a8'}` : ''}">${m}</span>`).join('')}</div><div style="font-size:1.2em;height:1.15em">${f.total ?? ''}</div></div>`).join(''); }
  function show() { hall(); S.phase = 'idle'; S.tgt = null; off = 0; gold = -1; P.rack(ALL); rackT = 9; set('show'); A.ball.position.set(0.55, BALL, -4.2); drawBoard(); dress(); }
  function start(lv) {
    level = lv; hall(); Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, res: [], x: 0, jumpT: 9, tgt: null, rolls: [], spares: 0, golds: 0 }); input.x = 0; input.hands = null; trail = []; lastSec = idleT = off = 0; gold = -1; cz = 3.9; shake = flash = 0; moves.reset();
    order = SETS.map(s => Math.random() < 0.5 ? flip(s) : s); ui.boss(0); ui.time(lv.time ?? null); ui.score(0, 0); ui.dots([], lv.play === 'spare' ? lv.tries : 0); hint(null); ui.begin(); ui.banner(...lv.intro); sfx.play('whistle'); setup(); drawBoard(); set('intro');
  }
  // Ny uppställning. Käglorna sänks ner (rackT räknar) medan spelaren redan kan kasta.
  function setup() { const p = level.play; if (p === 'rain') { let o; do o = [-0.36, -0.18, 0, 0.18, 0.36][Math.random() * 5 | 0]; while (o === off); off = S.tries ? o : 0; gold = Math.random() * 10 | 0; } P.rack(p === 'spare' ? order[S.tries] : ALL, off); standing = P.pins.length; rackT = 0; dress(); plan(); }
  // Full uppställning har inget grönt fält: där får man sikta själv. Annars letas det bästa stället upp.
  const plan = () => { const full = P.pins.length === 10; map = full ? null : { v: [], x: -REACH }; S.tgt = full ? { x: off, n: 10, full } : null; };
  // Provrullar från varje plats, några per bild, och letar upp mitten av det bästa stället att stå på.
  function think() { if (!map || S.tgt) return; for (let i = 0; i < 2 && map.x <= REACH + 0.001; i++, map.x += 0.05) map.v.push(predict(P.pins, map.x, SPEED)); if (map.x <= REACH) return; const v = map.v, n = i => v[clamp(i, 0, v.length - 1)], now = aimNow(); let best = -1, at = 0; v.forEach((_, i) => { const q = n(i) * 1.6 + n(i - 1) + n(i + 1) + (n(i - 2) + n(i + 2)) * 0.6 - Math.abs(i * 0.05 - REACH - now) * 0.4; if (q > best) { best = q; at = i; } }); S.tgt = { x: clamp(at * 0.05 - REACH, -REACH, REACH), n: v[at] }; }
  function dress() { for (let i = 0; i < 10; i++) PARTS.forEach((q, k) => A.pins.setColorAt(i * PARTS.length + k, C.set(P.pins[i]?.i === gold && !q[4] ? k === 3 ? 0xfff0a8 : GOLD : q[3]))); A.pins.instanceColor.needsUpdate = true; }

  // ---------- kast ----------
  const aimNow = () => clamp(S.x / 1.25, -1, 1) * REACH, pull = x => { const d = S.tgt && !S.tgt.full ? S.tgt.x - x : 9; return Math.abs(d) < NEAR ? x + d * 0.65 : x; };
  const aimed = () => (trail.find(q => clock - q[0] < 0.22) || trail.at(-1) || [0, aimNow()])[1]; // platsen strax före kastet, för kroppen gungar i själva svingen
  // Står man i det gröna och rullar rakt ska det gröna hålla vad det lovar: klotet justeras högst några centimeter.
  function steer(x, speed, c) { const f = S.tgt?.full; if (!S.tgt || Math.abs(c) > 0.08 || Math.abs(x - S.tgt.x) > (f ? 0.3 : NEAR * 0.4)) return x; let best = x, n = -1; for (const d of f ? [0, 0.02, -0.02] : [0, 0.03, -0.03, 0.06, -0.06, 0.09, -0.09]) { const v = predict(P.pins, x + d, speed, c * 0.4 / -LANE.head, c * 0.6); if (v > n) { n = v; best = x + d; } if (v === P.pins.length) break; } return best; }
  function strike(hit) {
    if (S.phase !== 'play' || S.state !== 'ready' || S.st < 0.15) return false; const h = typeof hit === 'object' && hit ? hit : { curve: 0, power: 0.5, side: S.side }, c = h.curve * CURVE, speed = SPEED + (h.power - 0.5) * 2.5; S.side = h.side || S.side;
    idleT = 0; S.tries++; hint(null); P.roll(steer(pull(aimed()), speed, c), speed, c * 0.4 / -LANE.head, c * 0.6); before = P.down(); shotT = 0; rackT = 9; set('shot'); sfx.play('throw'); sfx.play('roll'); return true;
  }
  function judge() { // klotet är klart: räkna
    const n = P.down() - before, all = P.pins.every(p => p.down), gut = !!P.ball.gutter && !n, p = level.play; S.hits += n; swept = false; if (!n) S.hurt++;
    if (p === 'serie') { const F0 = tally(S.rolls, FRAMES), at = F0.findIndex(f => !f.played), full = P.pins.length === 10 && !before; S.rolls.push(n); const F = tally(S.rolls, FRAMES); let sum = 0; for (const f of F) if (f.total !== null) sum = f.total; const open = F.filter(f => f.total === null && f.first < S.rolls.length)[0]; S.score = sum + (open ? S.rolls.slice(open.first).reduce((a, b) => a + b, 0) : 0);
      if (all && full) { S.goals++; streak(true); praise(S.combo > 1 ? S.combo + ' STRIKAR I RAD!' : 'STRIKE!', true); } else if (all) { S.spares++; streak(true); praise('SPÄRR!', true); } else { if (!full) streak(false); say(n, gut); }
      S.over = F[FRAMES - 1].played; S.fresh = all || F[at].played; S.frame = at; }
    else if (p === 'spare') { S.res.push(all); ui.dots(S.res, level.tries); streak(all); if (all) { S.goals++; S.score += 10 + 5 * Math.min(4, S.combo - 1); praise(['ALLA NERE!', 'SPÄRR!', 'SNYGGT!'][S.goals % 3], true); } else { S.score += n; if (n) { ui.pop(`${P.pins.length - n} KVAR!`); } else say(0, gut); } S.over = S.tries >= level.tries; S.fresh = true; }
    else { const g = P.pins.some(q => q.i === gold && q.down); S.goals += n; streak(n >= 7); S.score += n + (g ? 5 : 0) + (all ? 5 : 0); if (g) { S.golds++; sfx.play('gold'); } if (all) praise('STRIKE!', true); else if (g) { ui.pop('GULD! +5'); crowdUp = 0.8; } else say(n, gut); S.over = false; S.fresh = true; }
    ui.score(S.score, S.combo); drawBoard(); set('after');
  }
  const say = (n, gut) => { if (!n) { ui.pop(gut ? 'RÄNNAN!' : 'FÖRBI!'); sfx.play('aww'); } else { ui.pop(n >= 8 ? `${n} KÄGLOR!` : n === 1 ? '1 KÄGLA' : `${n} KÄGLOR`); if (n >= 7) crowdUp = 0.8; } };
  function playing(dt) {
    const rain = level.play === 'rain', st = S.state; think();
    if (st === 'intro') { if (S.st > 2.2) { S.fresh = false; set('ready'); } }
    else if (st === 'ready') { idleT += dt; const d = S.tgt ? aimNow() - S.tgt.x : 0, near = S.tgt?.full ? 0.45 : NEAR; hint(S.st < 0.35 || !S.tgt ? null : Math.abs(d) < near ? rain && S.tries > 2 ? null : 'roll' : idleT > (rain ? 1.6 : 0.8) ? d > 0 ? 'left' : 'right' : null); if (idleT > 45 && !rain) { end(false); return; } }
    else if (st === 'shot') { const gone = P.ball.z < LANE.head - 0.3; if (gone) shotT += dt; if (gone && (P.still() > 0.12 && shotT > 0.3 || shotT > (rain ? 0.55 : 1.1))) judge(); }
    else if (st === 'after') { const long = rain ? 0.3 : 0.85; if (!swept && S.st > long * 0.62) { swept = true; if (!S.over) { if (S.fresh) setup(); else { P.pins.splice(0, 99, ...P.pins.filter(p => !p.down)); dress(); plan(); rackT = 0; } P.ball.on = false; } } if (S.st > (S.over ? 1.3 : long)) { if (S.over) { end(true); return; } set('ready'); } }
    if (rain && st !== 'intro') { const left = level.time + 2.2 - S.t, sec = Math.max(0, Math.ceil(left)); if (sec !== lastSec) { lastSec = sec; ui.time(Math.min(sec, level.time)); if (sec <= 5 && sec > 0) sfx.play('tick'); } if (left <= 0 && S.state !== 'shot') { sfx.play('horn'); end(true); } }
  }

  // ---------- bild ----------
  const AX = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), Q2 = new THREE.Quaternion();
  function drawPins() {
    const n = PARTS.length, clear = S.state === 'after' && !swept, u = clear ? S.st / (level.play === 'rain' ? 0.19 : 0.53) : 0, lift = clear && level.play !== 'rain' ? ease(u * 2) * 1.7 : (1 - ease(rackT / 0.32)) * 1.7;
    for (let i = 0; i < 10; i++) { const p = P.pins[i]; if (!p) { for (let k = 0; k < n; k++) A.pins.setMatrixAt(i * n + k, OFF); A.drops.setMatrixAt(i, OFF); continue; }
      const up = p.down ? 0 : lift + (level?.play === 'rain' && rackT < 0.6 ? Math.max(0, p.i * 0.12 * (1 - rackT / 0.35)) : 0), wob = p.wob > 0 ? Math.sin(p.wob * 30) * p.wob * 0.2 : 0; O.position.set(p.x, p.y + up + Math.sin(p.th) * 0.1, p.z); AX.set(p.dz, 0, -p.dx).normalize(); O.quaternion.copy(Q.setFromAxisAngle(AX, p.th + wob)).multiply(Q2.setFromAxisAngle(UP, p.yaw)); O.scale.setScalar(1); O.updateMatrix(); for (let k = 0; k < n; k++) A.pins.setMatrixAt(i * n + k, M.multiplyMatrices(O.matrix, PART[k]));
      A.drops.setMatrixAt(i, p.y > -0.1 && p.z > LANE.end ? M.makeScale(0.32, 0.004, 0.32).setPosition(p.x + p.dx * Math.sin(p.th) * 0.35, 0.012, p.z + p.dz * Math.sin(p.th) * 0.35) : OFF); }
    A.pins.instanceMatrix.needsUpdate = A.drops.instanceMatrix.needsUpdate = true;
    // bommen går ner framför käglorna och föser de fällda bakåt
    const sweep = clear && level.play !== 'rain'; A.bar.visible = sweep; if (sweep) { A.bar.position.set(0, lerp(2.4, 0.02, ease(u * 2.6)), lerp(LANE.head + 0.75, LANE.end, ease((u - 0.38) / 0.62))); if (u > 0.38) for (const p of P.pins) if (p.down && p.z > A.bar.position.z - 0.4 && p.y > -0.2) { p.z = A.bar.position.z - 0.4; p.vz = Math.min(p.vz, -4); } }
  }
  function drawBall() {
    const b = P.ball, on = S.phase !== 'idle', hold = on && S.state !== 'shot' && !(S.state === 'after' && b.on), h = input.hands?.[S.side], y = clamp(0.76 + ((h?.y ?? -0.9) + 0.9) * 0.45, 0.55, 1.25), g = A.hand; A.hand.visible = hold;
    if (hold) { const x = pull(aimNow()), k = S.state === 'after' ? 1 : 0.5; A.ball.position.x += (x - A.ball.position.x) * k; A.ball.position.y = S.state === 'after' ? y : lerp(A.ball.position.y, y, 0.5); A.ball.position.z = 0; A.spin.rotation.x *= 0.8; const s = S.side === 'left' ? -1 : 1; g.position.copy(A.ball.position); g.rotation.z = s * 0.12; A.thumb.position.x = -s * 0.2; }
    else if (on) { A.ball.position.set(b.x, lerp(A.ball.position.y, b.y, b.gutter || b.z < -1.2 ? 1 : 0.35), b.z); A.spin.rotation.x = -b.spin; } A.shade.position.set(A.ball.position.x, 0.012, A.ball.position.z); A.shade.visible = !b.gutter && A.ball.position.z > LANE.end;
    const ready = S.phase === 'play' && S.state === 'ready', good = ready && S.tgt && !S.tgt.full && Math.abs(aimNow() - S.tgt.x) < NEAR; A.dots.visible = ready; A.zone.visible = A.tip.visible = ready && !!S.tgt && !S.tgt.full; if (!ready) return;
    const x = pull(aimNow()); for (let i = 0; i < 14; i++) { const u = (i + (clock * 1.6) % 1) / 14; O.position.set(x, 0.03, lerp(-0.6, LANE.head + 0.35, u)); O.quaternion.identity(); O.scale.set(0.12, 0.02, 0.26); O.updateMatrix(); A.dots.setMatrixAt(i, O.matrix); } A.dots.instanceMatrix.needsUpdate = true; A.dots.material.color.set(good ? 0x2fbf62 : 0xffffff);
    if (A.zone.visible) { A.zone.position.x = S.tgt.x; A.zone.material.opacity = good ? 0.75 : 0.45 + Math.sin(clock * 6) * 0.15; A.tip.position.set(S.tgt.x, 1.12 + Math.sin(clock * 5) * 0.08, LANE.head + 0.4); }
  }
  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.jumpT += dt; rackT += dt; if (S.jumpT < 0.7 && S.jumpT + dt >= 0.7 && S.phase === 'play') sfx.play('land');
    S.x += (input.x - S.x) * Math.min(1, dt * 14); trail.push([clock, aimNow()]); while (clock - trail[0][0] > 0.5) trail.shift();
    if (S.phase !== 'idle') { const g0 = P.ball.gutter, e = P.step(dt); if (e.hits) { sfx.play(e.hits > 1 || e.power > 7 ? 'crash' : 'pin'); shake = Math.min(0.3, shake + e.hits * 0.04); burst(P.ball.x, 0.4, P.ball.z - 0.2, [CREAM, CORAL], e.hits * 2, 3); } if (P.ball.gutter && !g0) sfx.play('rim'); }
    if (S.phase === 'play') playing(dt); drawPins(); drawBall();
    crowdUp = Math.max(0, crowdUp - dt); flash = Math.max(0, flash - dt); A.crowd.forEach((g, i) => { g.position.y = Math.abs(Math.sin(clock * (crowdUp ? 11 : 2.2) + i * 2.1)) * (crowdUp ? 0.45 : 0.06); });
    A.neon.forEach((m, i) => { m.color.set([MINT, CORAL, GOLD][((i >> 1) + (flash ? clock * 12 | 0 : clock * 1.2 | 0)) % 3]); });
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.06) { q.p.y = 0.06; q.v.multiplyScalar(0.5); } } O.position.copy(q.p); O.quaternion.identity(); O.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0); O.updateMatrix(); A.parts.setMatrixAt(i, O.matrix); }); A.parts.instanceMatrix.needsUpdate = true;
    // kameran följer klotet fram till käglorna och är snart tillbaka
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), fov = asp < 1 ? 62 : 40; if (camera.aspect !== asp || camera.fov !== fov) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    shake = Math.max(0, shake - dt); const j = () => (Math.random() - 0.5) * shake * 0.3, jump = S.jumpT < 0.7 ? Math.sin(S.jumpT / 0.7 * Math.PI) : 0;
    if (S.phase === 'idle') { A.mural.color.setScalar(1); camera.position.set(Math.sin(clock * 0.25) * 1.6, 1.9, -1.6); camera.lookAt(0, 1.2, LANE.head); return; }
    const near = asp < 1 ? -3.9 : -3.6, follow = S.state === 'shot' || S.state === 'after' && !swept || S.phase !== 'play'; cz = follow ? Math.max(near, Math.min(cz, lerp(cz, P.ball.z + 3.6, Math.min(1, dt * 7)))) : lerp(cz, 3.9, Math.min(1, dt * 11)); const f = (3.9 - cz) / (3.9 - near);
    A.mural.color.setScalar(1 - f * 0.55); camera.position.set(lerp(S.x * 0.22, 0, f) + j(), lerp(1.95, 2.15, f) + jump * 0.25 + j(), cz); camera.lookAt(lerp(S.x * 0.12, 0, f), lerp(0.75, 0.55, f) + jump * 0.1, LANE.head - f * 0.6);
  }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; drawBoard(); } }, strike, track: (lm, aspect, t, k) => moves.track(lm, aspect, t, k), jump: () => { if (S.jumpT > 0.7) { S.jumpT = 0; sfx.play('jump'); } }, aim: aimNow, K: () => level.sport, play: () => level.play, REACH, P };
}
