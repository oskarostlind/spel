// Golf. Egna banor i samma klossar som resten.
// Tre spelsätt: course (tre korta hål), drive (så långt som möjligt) och near (närmast flaggan).
import { createGolfMoves } from './golfmoves.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const US = 0x2fa88a, DARK = 0x231a3d, GOLD = 0xffd23f, RED = 0xe8503f, WHITE = 0xffffff, SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c], CROWD = [0xf0743e, 0xffd23f, 0x3f6fd8, 0x2fa88a, 0xf6e7d0];
const REACH = 150, EDGE = 32, HOLE = 0.75, MAX = 6;      // längsta vanliga slag, skogskanten, hålets storlek, slag per hål
const ROLL = { green: 4, fair: 8, rough: 15, sand: 70, water: 8 }; // hur fort bollen bromsas
const POINTS = [0, 100, 70, 50, 35, 20, 10], WORDS = ['', 'HÅL I ETT!', 'TVÅ SLAG!', 'TRE SLAG!', 'I HÅL!', 'I HÅL!', 'I HÅL!'];
// Hålen: 1 enhet = 1 meter, bollen slås mot minus z. Sand och vatten är ovaler: [x, z, halva bredden, halva djupet].
const HOLES = [
  { name: 'ÄNGEN', path: [[0, 0], [4, -92]], pin: [4, -92], r: 11, sand: [[-11, -80, 5, 4], [19, -97, 4, 5]], water: [], wind: 0 },
  { name: 'DAMMEN', path: [[0, 0], [-5, -118]], pin: [-5, -118], r: 11, sand: [[10, -112, 4, 5]], water: [[-3, -66, 27, 13]], drop: [-2, -48], wind: 2 },
  { name: 'KRÖKEN', path: [[0, 0], [0, -104], [32, -166]], pin: [32, -166], r: 11, sand: [[20, -156, 4, 4], [46, -170, 4, 5], [-13, -112, 5, 6]], water: [[25, -100, 9, 20]], drop: [6, -92], wind: -2 },
];
const RANGE = { name: 'LÄNGST', path: [[0, 0], [0, -330]], pin: null, sand: [[-26, -120, 5, 8], [25, -170, 5, 8]], water: [], wind: 0, wide: 21 };
const ISLE = { name: 'NÄRMAST', path: [[0, 0], [0, -40]], pin: [0, -130], r: 15, sand: [[-20, -124, 4, 6], [20, -136, 4, 6]], water: [[0, -84, 24, 9]], drop: [0, -70], wind: 0, rings: true };
const FROM = [60, 72, 85, 100, 66, 115, 92, 128];        // avstånden i Närmast hålet

export const GOLF = [
  { id: 'g_bana', name: 'Banan', desc: 'Tre hål med vatten, sand och vind', play: 'course', tries: 3, intro: ['BANAN', 'Händerna ihop, svinga som med en klubba'], stars: S => three(S.goals === 3 ? 30 - S.tries : S.goals * 5, 5, 21, 23), sum: S => `${S.goals} hål på ${S.tries} slag` },
  { id: 'g_langt', name: 'Längst', desc: 'Fem slag, så långt du kan', play: 'drive', tries: 5, intro: ['LÄNGST', 'Svinga snabbt, fem slag'], stars: S => three(S.far, 125, 175, 225), sum: S => `längst ${S.far} meter` },
  { id: 'g_narmast', name: 'Närmast hålet', desc: 'Åtta slag mot flaggan', play: 'near', tries: 8, intro: ['NÄRMAST HÅLET', 'Svinga lagom, landa nära flaggan'], stars: S => three(S.score, 60, 140, 260), sum: S => `närmast ${S.near < 0.1 ? 'i hål' : S.near > 98 ? 'långt bort' : S.near.toFixed(1).replace('.', ',') + ' meter'}` },
].map(l => ({ ...l, kind: 'Golf', sport: 'golf', strike: 'swing', slide: true }));

const near = (p, a, b) => { const x = b[0] - a[0], z = b[1] - a[1], u = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z), 0, 1); return Math.hypot(p[0] - a[0] - x * u, p[1] - a[1] - z * u); };
const away = (h, x, z) => { let d = 1e9; for (let i = 1; i < h.path.length; i++) d = Math.min(d, near([x, z], h.path[i - 1], h.path[i])); return d; };
const inside = (o, x, z, k = 1) => ((x - o[0]) / o[2]) ** 2 + ((z - o[1]) / o[3]) ** 2 < k;
// Vad bollen ligger på. Samma svar ritar marken, så det som syns är det som gäller.
const surface = (h, x, z) => h.pin && Math.hypot(x - h.pin[0], z - h.pin[1]) < h.r ? 'green' : h.sand.some(o => inside(o, x, z)) ? 'sand' : h.water.some(o => inside(o, x, z)) ? 'water' : away(h, x, z) < (h.wide || 10) ? 'fair' : 'rough';

export function createGolf(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow, shadow } = kit;
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 520), scenes = new Map(), moves = createGolfMoves();
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, x: 0, jumpT: 9, hint: null, eta: null, res: [], tgt: null, shot: null, far: 0, near: 99, stroke: 0, hole: 0, power: 0 };
  const input = { x: 0, hands: null }, V = () => new THREE.Vector3(), ball = V(), from = V(), eye = V(), look = V(), PC = new THREE.Color(), PO = new THREE.Object3D();
  let A, H, level, clock = 0, trail = [], zero = 0, side = 1, swing = 0, swingT = 9, back = 0, crowdUp = 0, sink = 0, rolls = null, idleT = 0, board = [], tail = [], snapCam = true;

  // ---------- mätare och text ----------
  let hud; const el = (css, parent, text = '') => { const e = document.createElement('div'); e.style.cssText = css; e.textContent = text; parent.append(e); return e; };
  function makeHud() {
    if (hud) return; const root = el('position:absolute;top:0;right:0;bottom:0;left:0;display:none', document.getElementById('hud'));
    const top = el('position:absolute;top:max(2vh,env(safe-area-inset-top));left:0;right:0;text-align:center;line-height:1.05', root), dist = el('font-size:1.9em', top), info = el('font-size:.85em', top), wind = el('font-size:.85em;color:#8fd8ff', top);
    const bar = el('position:absolute;left:50%;bottom:4vh;width:min(56vw,620px);height:clamp(22px,5.4vh,46px);transform:translateX(-50%);background:#231a3d;padding:.2em', root), track = el('position:relative;height:100%;background:#4a3f74;overflow:hidden', bar), good = el('position:absolute;top:0;bottom:0;background:#2fa88a', track), fill = el('position:absolute;left:0;top:0;bottom:0;width:100%;transform-origin:left;transform:scaleX(0);background:#ffd23f', track), text = el('position:absolute;left:0;right:0;bottom:100%;text-align:center;font-size:1.15em', bar), pin = el('position:absolute;top:-.25em;bottom:-.25em;width:.35em;margin-left:-.17em;background:#fff8ea;box-shadow:0 0 0 .12em #231a3d;display:none', bar);
    const list = el('position:absolute;left:3vw;top:14vh;font-size:.95em;line-height:1.25;white-space:pre', root); hud = { root, dist, info, wind, bar, good, fill, text, pin, list, was: {} };
  }
  const put = (k, v) => { if (hud.was[k] !== v) { hud.was[k] = v; hud[k].textContent = v; } };
  const SPAN = 1.6, scale = p => clamp(p / SPAN, 0, 1); // hela mätaren
  function meter() { // grönt fält = lagom kraft. I Längst är mer alltid bättre.
    const drive = level.play === 'drive', putt = S.club === 'PUTTER', lo = drive ? 1.15 : putt ? 0.35 : 0.7, hi = drive ? SPAN : 1.25; hud.good.style.left = scale(lo) * 100 + '%'; hud.good.style.width = (scale(hi) - scale(lo)) * 100 + '%'; S.zone = [lo, hi];
  }

  // ---------- figur och bana ----------
  function person(parent, o) { // tittar mot plus z. Slår mot plus x: klubban vrids runt z.
    const root = joint(parent, 0, 0, 0), shirt = mat(o.shirt), skin = mat(o.skin), hair = mat(o.hair), f = { root };
    for (const s of [-1, 1]) { const l = joint(root, s * 0.24, 0.8, 0); box(l, 0.28, 0.6, 0.3, 0, -0.3, 0, mat(o.pants)); box(l, 0.26, 0.16, 0.42, 0, -0.72, 0.05, mat(WHITE)); }
    const t = f.torso = joint(root, 0, 0.8, 0); t.rotation.x = 0.16; box(t, 0.7, 0.76, 0.42, 0, 0.36, 0, shirt); box(t, 0.72, 0.12, 0.44, 0, 0.3, 0, mat(WHITE));
    const h = f.head = joint(t, 0, 0.78, 0); box(h, 0.5, 0.48, 0.48, 0, 0.24, 0, skin); for (const s of [-1, 1]) box(h, 0.08, 0.12, 0.03, s * 0.12, 0.26, 0.25, glow(DARK)); box(h, 0.54, 0.2, 0.52, 0, 0.5, -0.01, mat(GOLD)); box(h, 0.5, 0.06, 0.3, 0, 0.42, 0.36, mat(GOLD)); box(h, 0.53, 0.24, 0.12, 0, 0.26, -0.2, hair);
    const tilt = joint(root, 0, 1.42, 0.12); tilt.rotation.x = -0.62; f.club = joint(tilt, 0, 0, 0);
    for (const s of [-1, 1]) { const a = joint(f.club, s * 0.42, 0, 0); a.rotation.z = -s * 0.56; box(a, 0.23, 0.26, 0.25, 0, -0.1, 0, shirt); box(a, 0.17, 0.5, 0.18, 0, -0.42, 0, skin); } box(f.club, 0.24, 0.24, 0.24, 0, -0.68, 0, skin);
    box(f.club, 0.07, 1.05, 0.07, 0, -1.2, 0, mat(0xdfe6f2)); box(f.club, 0.09, 0.3, 0.09, 0, -0.72, 0, mat(DARK)); f.iron = box(f.club, 0.2, 0.18, 0.3, 0, -1.72, 0.08, mat(RED)); shadow(root, 1.4); return f;
  }
  function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  const flat = (r0, r1, c, o = 1, n = 28) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, n).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, fog: false })); m.renderOrder = 1; return m; };
  const inst = (n, into, m = new THREE.MeshLambertMaterial()) => { const q = new THREE.InstancedMesh(cube, m, n); q.frustumCulled = false; into.add(q); return q; };
  function build(h) {
    if (scenes.has(h)) return scenes.get(h); const scene = new THREE.Scene(), a = { scene, h, crowd: [], glint: [] }, r = rng(31 + h.name.length * 7), end = h.path.at(-1), deep = -Math.min(end[1], h.pin?.[1] ?? 0) + 50, W = 150, D = deep + 40, zMid = 40 - D / 2;
    scenes.set(h, a); scene.background = new THREE.Color(0x8fd3f5); scene.fog = new THREE.Fog(0x8fd3f5, 130, h.pin ? 330 : 460); scene.add(new THREE.HemisphereLight(0xffffff, 0x86b070, 2.1)); const sun = new THREE.DirectionalLight(0xfff2d8, 1.7); sun.position.set(-6, 12, 7); scene.add(sun);
    // marken målas ruta för ruta: 1 meter = 3 bildpunkter
    const q = h.pin ? 3 : 2, tint = { green: ['#9be07a', '#8fd670'], fair: ['#6fc25e', '#66b856'], rough: ['#4c9a4c', '#458f47'], sand: ['#f3dfa2', '#ead391'], water: ['#3f9fe0', '#4aaae8'] };
    const tex = paint(W * q, D * q, g => { const img = g.createImageData(W * q, D * q), px = new Uint32Array(img.data.buffer), abgr = {}; for (let v = 0; v < D * q; v++) for (let u = 0; u < W * q; u++) { const x = (u + 0.5) / q - W / 2, z = (v + 0.5) / q - D + 40, s = surface(h, x, z); let c;
      if (s === 'sand' && !h.sand.some(o => inside(o, x, z, 0.72))) c = '#d9bd78'; else if (s === 'water' && !h.water.some(o => inside(o, x, z, 0.86))) c = '#cfeefc'; else if (h.rings && s === 'green') { const d = Math.hypot(x - h.pin[0], z - h.pin[1]); c = d < 2 ? '#ffd23f' : d < 5 ? '#ff9c6b' : d < 10 ? '#c5f0a0' : '#9be07a'; }
      else c = s === 'fair' ? tint.fair[Math.floor(z / 6) & 1] : s === 'green' ? tint.green[(Math.floor(x / 2) + Math.floor(z / 2)) & 1] : tint[s][r() < 0.3 ? 1 : 0]; if (!h.pin && s === 'fair' && Math.abs(z + Math.round(-z / 50) * 50) < 0.6 && z < -20) c = '#f6fbf4'; px[v * W * q + u] = abgr[c] ??= parseInt('ff' + c.slice(5, 7) + c.slice(3, 5) + c.slice(1, 3), 16); } g.putImageData(img, 0, 0); });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); floor.position.z = zMid; scene.add(floor);
    const wrap = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), mat(0x4c9a4c)); wrap.position.y = -0.08; scene.add(wrap);
    // träd, buskar och blommor. Aldrig där bollen slås.
    const cubes = [], add = (x, y, z, w, t, d, c) => cubes.push([x, y, z, w, t, d, c]), LEAF = [0x3f8f4a, 0x58a84f, 0x2f7d52, 0xe59a4a, 0xf3b6c8];
    for (let i = 0; i < D * 1.5; i++) { const z = 34 - r() * (D + 6), s = r() < 0.5 ? -1 : 1, line = h.path.length > 2 && z < h.path[1][1] ? lerp(h.path[1][0], end[0], clamp((z - h.path[1][1]) / (end[1] - h.path[1][1]), 0, 1)) : 0, x = line + s * (EDGE + 1 + r() * r() * 34), k = 0.8 + r() * 0.9, c = LEAF[r() < 0.12 ? 3 + (r() * 2 | 0) : r() * 3 | 0]; if (away(h, x, z) < 25 || surface(h, x, z) !== 'rough') continue; add(x, 1.2 * k, z, 0.8 * k, 2.4 * k, 0.8 * k, 0x8a5a3a); add(x, 3.6 * k, z, 3.6 * k, 2.6 * k, 3.6 * k, c); add(x, 5.6 * k, z, 2.3 * k, 1.8 * k, 2.3 * k, c); }
    for (let i = 0; i < 40; i++) { const x = (i - 20) * 5 + end[0] * 0.6, z = -deep - 4 - r() * 26, k = 1.2 + r(); add(x, 1.5 * k, z, 1, 3 * k, 1, 0x8a5a3a); add(x, 4.6 * k, z, 4.4 * k, 4 * k, 4.4 * k, LEAF[r() * 3 | 0]); }
    for (let i = 0; i < 260; i++) { const x = (r() - 0.5) * 84, z = 10 - r() * (D - 20); if (surface(h, x, z) !== 'rough' || Math.hypot(x, z) < 6) continue; if (r() < 0.45) { add(x, 0.25, z, 0.16, 0.5, 0.16, 0x2f7d52); add(x, 0.6, z, 0.42, 0.34, 0.42, [GOLD, 0xff8fa3, WHITE, 0xc79bff][r() * 4 | 0]); } else add(x, 0.18, z, 0.5, 0.36, 0.4, 0x3f8a45); }
    // sandens och vattnets kanter får en låg klosskant, så att de syns på håll
    for (const [L, c, k] of [[h.sand, 0x3f8a45, 1.06], [h.water, 0xb9c3cf, 1.04]]) for (const o of L) { const n = Math.round((o[2] + o[3]) * 2.2); for (let i = 0; i < n; i++) { const w = i / n * Math.PI * 2, x = o[0] + Math.cos(w) * o[2] * k, z = o[1] + Math.sin(w) * o[3] * k; if (surface(h, x, z) !== 'green') add(x, 0.1, z, 0.8 + r() * 0.5, 0.3 + r() * 0.25, 0.8 + r() * 0.5, c); } }
    for (const [x, z, k, c] of [[-90, -1, 50, 0x6fb37a], [70, -1.15, 64, 0x7cbf88], [-15, -1.3, 74, 0x8ccaa0], [140, -0.9, 48, 0x6fb37a], [-170, -1.1, 56, 0x7cbf88]]) for (let i = 0; i < 4; i++) add(x, i * 6, z * (deep + 70), k * (1 - i * 0.22), 7, 30, c); // kullar
    const M = new THREE.Matrix4(), C = new THREE.Color(), cm = inst(cubes.length, scene); cubes.forEach((c, i) => { cm.setMatrixAt(i, M.makeScale(c[3], c[4], c[5]).setPosition(c[0], c[1], c[2])); cm.setColorAt(i, C.set(c[6])); });
    a.clouds = joint(scene, 0, 0, 0); for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) box(a.clouds, 22 - k * 5, 5, 6, -150 + i * 50 + k * 9, 62 + (i * 7) % 17 + (k === 1 ? 4 : 0), -deep - 120, glow(WHITE));
    h.water.forEach(o => { for (let i = 0; i < 9; i++) { const w = r() * 6.3, k = Math.sqrt(r()) * 0.8, b = box(scene, 1.6 + r() * 2, 0.04, 0.22, o[0] + Math.cos(w) * k * o[2], 0.05, o[1] + Math.sin(w) * k * o[3], glow(0xcfeefc)); a.glint.push(b); } });
    if (h.pin) { // hål, flagga och publik
      const p = a.pin = joint(scene, h.pin[0], 0, h.pin[1]); const rim = flat(HOLE, HOLE + 0.2, WHITE), cup = flat(0, HOLE, DARK); rim.position.y = cup.position.y = 0.04; p.add(cup, rim); a.flag = joint(p, 0, 0, 0); box(a.flag, 0.12, 5, 0.12, 0, 2.5, 0, mat(WHITE)); a.cloth = joint(a.flag, 0, 4.3, 0); for (let i = 0; i < 4; i++) box(a.cloth, 0.55, 1.3 - i * 0.2, 0.08, 0.32 + i * 0.55, 0, 0, mat(RED));
      for (let g = 0; g < 3; g++) { const G = new THREE.Group(), n = 16, m = inst(n * 2, G); scene.add(G); a.crowd.push(G); for (let i = 0; i < n; i++) { const w = Math.PI * (1.12 + (i * 3 + g) / 48 * 0.76), R = h.r + 5 + (i % 2) * 1.6, x = h.pin[0] + Math.cos(w) * R, z = h.pin[1] + Math.sin(w) * R; m.setMatrixAt(i * 2, M.makeScale(0.8, 1.3, 0.6).setPosition(x, 0.75, z)); m.setColorAt(i * 2, C.set(CROWD[r() * 5 | 0])); m.setMatrixAt(i * 2 + 1, M.makeScale(0.6, 0.6, 0.6).setPosition(x, 1.7, z)); m.setColorAt(i * 2 + 1, C.set(SKIN[r() * 3 | 0])); } }
    } else for (let d = 50; d <= 300; d += 50) for (const s of [-1, 1]) { const b = joint(scene, s * 24, 0, -d), t = paint(64, 32, g => { g.fillStyle = '#231a3d'; g.fillRect(0, 0, 64, 32); g.fillStyle = d >= 200 ? '#ffd23f' : '#fff8ea'; g.font = '700 26px Pix,sans-serif'; g.textAlign = 'center'; g.fillText(d, 32, 25); }); t.minFilter = THREE.LinearFilter; for (const x of [-2.6, 2.6]) box(b, 0.3, 4, 0.3, x, 2, 0, mat(0x8a5a3a)); const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.position.set(0, 4.6, 0.2); b.add(m); box(b, 8.4, 4.4, 0.3, 0, 4.6, 0, mat(WHITE)); }
    // spelaren, bollen, sikte och partiklar
    a.me = person(scene, { shirt: US, skin: SKIN[0], hair: 0x5b3f56, pants: 0x2d3a66 }); a.tee = joint(scene, 0, 0, 0); box(a.tee, 3.4, 0.1, 2.6, 0, 0.03, 0.3, mat(0x7ed06a)); for (const x of [-1.5, 1.5]) box(a.tee, 0.24, 0.3, 0.24, x, 0.2, -0.7, mat(GOLD));
    a.ball = joint(scene, 0, 0, 0); for (const s of [[1, 0.7, 0.7], [0.7, 1, 0.7], [0.7, 0.7, 1]]) box(a.ball, ...s.map(v => v * 0.34), 0, 0, 0, glow(WHITE)); a.drop = shadow(scene, 0.5);
    a.dots = inst(26, scene, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, fog: false })); a.aim = joint(scene, 0, 0.09, 0); a.aim.add(flat(0.82, 1, WHITE, 0.95), flat(0, 0.82, WHITE, 0.25)); a.tail = inst(30, scene, new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, opacity: 0.75, fog: false }));
    a.best = joint(scene, 0, 0, 0); box(a.best, 0.2, 5, 0.2, 0, 2.5, 0, mat(WHITE)); box(a.best, 2.6, 1.3, 0.12, 1.3, 4.4, 0, mat(GOLD)); a.best.visible = false;
    a.parts = inst(120, scene); a.pp = Array.from({ length: 120 }, () => ({ life: 0, p: V(), v: V(), s: 0 })); for (let i = 0; i < 120; i++) a.parts.setColorAt(i, C.set(WHITE)); a.pi = 0; return a;
  }
  function burst(x, y, z, cols, n, power = 5, size = 1) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.6 + Math.random() * 0.7; q.s = (0.12 + Math.random() * 0.2) * size; q.p.set(x, y, z); q.v.set((Math.random() - 0.5) * power * 1.4, Math.random() * power * 1.3, (Math.random() - 0.5) * power * 1.4); A.parts.setColorAt(A.pi, PC.set(cols[Math.random() * cols.length | 0])); A.pi = (A.pi + 1) % 120; } A.parts.instanceColor.needsUpdate = true; }

  // ---------- gemensamt ----------
  const set = s => { S.state = s; S.st = 0; }, is = p => level?.play === p;
  const hint = k => { if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  const add = pts => { S.score += pts; ui.score(S.score, S.combo); }, mark = ok => { S.res.push(ok); ui.dots(S.res, level.tries); };
  const toPin = () => Math.hypot(H.pin[0] - ball.x, H.pin[1] - ball.z), on = () => surface(H, ball.x, ball.z);
  function end(won) { S.phase = won ? 'won' : 'lost'; S.endT = S.t; hint(null); hud.bar.style.display = 'none'; ui.end(won, S, level); }
  function place(h) { H = h; A = build(h); ball.set(0, 0, 0); tail = []; A.best.visible = false; A.pp.forEach(q => { q.life = 0; }); snapCam = true; }
  function show() { makeHud(); hud.root.style.display = 'none'; S.phase = 'idle'; S.tgt = null; rolls = null; level = null; place(HOLES[1]); ball.set(H.pin[0] - 3, 0, H.pin[1] + 6); set('show'); A.me.root.visible = A.dots.visible = A.aim.visible = A.tee.visible = false; }
  function start(lv) {
    makeHud(); level = lv; Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, res: [], x: 0, jumpT: 9, tgt: null, shot: null, far: 0, near: 99, stroke: 0, hole: 0, power: 0, club: '' }); input.x = 0; input.hands = null; moves.reset(); board = []; trail = []; idleT = 0; rolls = null; back = swing = 0; swingT = 9; sink = 0;
    place(is('course') ? HOLES[0] : is('drive') ? RANGE : ISLE); ui.boss(0); ui.time(null); ui.score(0, 0); ui.dots([], lv.tries); hint(null); ui.begin(); hud.root.style.display = 'block'; hud.bar.style.display = 'none'; for (const k of ['dist', 'info', 'wind', 'list']) put(k, ''); ui.banner(...lv.intro); sfx.play('whistle'); setup(); set('intro');
  }
  // Spelet väljer klubba och siktar själv: mot flaggan, eller mot kröken om det är för långt.
  function setup() {
    if (is('near')) { const d = FROM[S.tries % 8], w = [0, 0.12, -0.12, 0.06, -0.2, 0, 0.2, -0.06][S.tries % 8]; ball.set(H.pin[0] + Math.sin(w) * d, 0, H.pin[1] + Math.cos(w) * d); S.wind = [0, 0, 1, -1, 2, -2, 1, -3][S.tries % 8]; } else S.wind = H.wind;
    if (is('drive')) { ball.set(0, 0, 0); S.wind = 0; }
    const way = is('drive') ? [0, -200] : toPin() > REACH ? H.path[1] : H.pin, d = Math.hypot(way[0] - ball.x, way[1] - ball.z), lie = on(), green = lie === 'green' && !is('near');
    S.tgt = { x: way[0], z: way[1], d, pin: way === H.pin, a: Math.atan2(way[0] - ball.x, -(way[1] - ball.z)) }; S.lie = lie; S.club = green ? 'PUTTER' : d > 105 ? 'DRIVER' : d > 45 ? 'JÄRN' : 'WEDGE'; S.aimA = 0; S.x = zero = input.x; trail = []; if (S.club === 'PUTTER' || lie === 'green') S.wind = 0; meter(); ball.y = 0; sink = 0; tail = []; snapCam = true;
    A.me.root.visible = true; A.me.iron.scale.set(green ? 0.14 : 0.2, green ? 0.14 : 0.18, green ? 0.44 : 0.3); A.tee.visible = is('near') || S.stroke === 0; A.tee.position.copy(ball); swing = 0; swingT = 9; back = 0;
  }
  function next() { // nytt slag, nytt hål eller slut
    if (is('course') && S.done) { S.done = false; S.hole++; if (S.hole >= 3) return end(S.goals > 0); S.stroke = 0; place(HOLES[S.hole]); setup(); sfx.play('wave'); ui.pop(`HÅL ${S.hole + 1}: ${H.name}`); set('fresh'); return; }
    if (!is('course') && S.tries >= level.tries) return end(is('near') ? S.score > 0 : true); input.x = level.slide && !moving ? 0 : input.x; setup(); set('ready');
  }

  // ---------- slaget ----------
  let moving = false; // sant när kameran styr, annars tangenterna
  // Siktet: spelarens steg i sidled räknat från där hen stod när slaget började. Lite stillastående i mitten.
  const aimNow = () => { const v = S.x - zero, m = Math.max(0, Math.abs(v) - 0.12); return Math.sign(v) * Math.min(1, m / 1.1) * (S.club === 'PUTTER' ? 0.34 : is('drive') ? 0.12 : 0.34); };
  const aimed = () => (trail.find(q => clock - q[0] < 0.5) || trail[0] || [0, aimNow()])[1]; // strax före svingen, för kroppen gungar med
  function strike(hit) {
    if (S.phase !== 'play' || S.state !== 'ready' || S.st < 0.15) return false; const rnd = () => Math.random() - 0.5, T = S.tgt, p = hit?.power ?? 1 + rnd() * 0.3, off = aimed(), a = T.a + off + (S.club === 'PUTTER' ? 0 : rnd() * 0.05), putt = S.club === 'PUTTER', sand = S.lie === 'sand', [lo, hi] = S.zone;
    if (hit?.dir && !putt) side = hit.dir < 0 ? 1 : -1; S.power = p; S.tries++; S.stroke++; idleT = 0; hint(null); from.copy(ball); tail = []; swingT = 0; back = Math.max(back, 0.5); hud.pin.style.display = 'block'; hud.pin.style.left = `calc(${scale(p) * 100}% + ${0.2 - scale(p) * 0.4}em)`;
    put('text', putt || p >= lo && (p <= hi || is('drive')) ? is('drive') ? 'VILKEN KRAFT!' : 'LAGOM!' : p < lo ? is('drive') ? 'SVINGA SNABBARE!' : 'LITE LÖST' : 'LITE HÅRT');
    if (putt) { const go = T.d * clamp(0.78 + 0.3 * p, 0.86, 1.25) + 0.5, v = Math.sqrt(2 * ROLL.green * go); rolls = { x: Math.sin(a) * v, z: -Math.cos(a) * v, y: 0, putt: true }; sfx.play('putt'); set('roll'); return true; }
    let go; if (is('drive')) go = 40 + 122 * Math.pow(clamp(p, 0.2, 1.7), 0.85); else { // lagom kraft landar rätt, mycket löst eller hårt blir kortare eller längre
      const e = p - 1, x = Math.max(0, Math.abs(e) - 0.12); go = T.d * clamp(1 + rnd() * 0.05 + e * 0.07 + Math.sign(e) * (e < 0 ? 0.8 : 0.45) * x, 0.45, 1.25) * (sand ? 0.88 : 1); }
    const v0 = 3 + go * 0.035 + (is('drive') ? 5 * p : 0), bx = ball.x + Math.sin(a) * go, bz = ball.z - Math.cos(a) * go, slow = ROLL[S.tgt.pin && !is('drive') ? 'green' : 'fair'], C = is('drive') ? go : Math.max(go * 0.7, go - v0 * v0 / (2 * slow));
    S.shot = { a, C, v0, dur: 0.75 + C / 85, h: C * (S.club === 'DRIVER' ? 0.17 : S.club === 'JÄRN' ? 0.23 : 0.32), wind: S.wind * 1.1 * C / 100, go, bx, bz }; A.tee.visible = is('near') || S.stroke === 1; if (sand) burst(ball.x, 0.2, ball.z, [0xf3dfa2, 0xead391], 26, 5); else burst(ball.x, 0.1, ball.z, [0x6fc25e, 0x4c9a4c], 10, 3, 0.7); sfx.play('drive'); set('fly'); return true;
  }
  function wet() { sfx.play('splash'); burst(ball.x, 0.3, ball.z, [0x8fd8ff, WHITE, 0x3f9fe0], 46, 8, 1.6); S.combo = 0; S.hurt++; rolls = null; A.ball.visible = false; judge('water'); }
  // Bollen har stannat (eller gått i hål). Räkna poäng.
  function judge(how) {
    rolls = null; set('after'); S.wait = how === 'in' ? 1.45 : 1; const say = t => ui.pop(t), ring = (won, cols = [US, GOLD, WHITE]) => { crowdUp = 1.6; burst(ball.x, 0.6, ball.z, cols, won ? 60 : 24, won ? 9 : 5); };
    if (is('drive')) { const d = Math.round(-ball.z), rec = d > S.far; board.push(d); mark(d >= 120); S.goals += d >= 120 ? 1 : 0; S.combo = rec ? S.combo + 1 : 0; S.best = Math.max(S.best, S.combo); add(d); if (rec) { S.far = d; A.best.position.set(ball.x, 0, ball.z); A.best.visible = true; } say(rec && S.tries > 1 ? `NYTT REKORD ${d} M!` : `${d} METER!`); sfx.play(d >= 165 || rec ? 'cheer' : 'wave'); if (d >= 165) ring(true); return; }
    const d = how === 'in' ? 0 : how === 'water' ? 99 : toPin();
    if (is('near')) { const pts = how === 'in' ? 100 : d < 2 ? 60 : d < 5 ? 40 : d < 10 ? 20 : d < H.r ? 10 : 0; S.near = Math.min(S.near, d); board.push(how === 'in' ? 'I HÅL' : how === 'water' ? 'plask' : d.toFixed(1).replace('.', ',') + ' m'); mark(pts >= 20); if (pts >= 20) { S.goals++; S.combo++; S.best = Math.max(S.best, S.combo); } else S.combo = 0; add(pts); say(how === 'in' ? 'HÅL I ETT!' : how === 'water' ? 'PLASK!' : pts >= 40 ? `JÄTTENÄRA! ${pts} P` : pts ? `BRA! ${pts} P` : 'FÖR LÅNGT BORT'); if (pts >= 40) { sfx.play(how === 'in' ? 'gold' : 'cheer'); if (how === 'in') sfx.play('cheer'); ring(how === 'in'); } else sfx.play(pts ? 'wave' : 'aww'); return; }
    if (how === 'in') { S.done = true; S.goals++; S.combo++; S.best = Math.max(S.best, S.combo); mark(true); add(POINTS[S.stroke]); say(WORDS[S.stroke]); sfx.play('gold'); sfx.play('cheer'); ring(true); return; }
    if (S.stroke >= MAX) { S.done = true; S.combo = 0; mark(false); say('NÄSTA HÅL!'); sfx.play('aww'); S.wait = 1.4; return; }
    if (how === 'water') { say('PLASK!'); S.drop = true; return; } const s = on(); say(s === 'green' ? 'PÅ GREEN!' : s === 'sand' ? 'I SANDEN!' : s === 'fair' ? 'BRA SLAG!' : 'I GRÄSET!'); if (s === 'green') { add(5); sfx.play('cheer'); ring(false); } else sfx.play(s === 'fair' ? 'wave' : 'low');
  }
  function flying() {
    const q = S.shot, u = Math.min(1, S.st / q.dur), d = q.C * u, w = q.wind * u * u, y0 = ball.y; ball.set(from.x + Math.sin(q.a) * d + Math.cos(q.a) * w, 4 * q.h * u * (1 - u), from.z - Math.cos(q.a) * d + Math.sin(q.a) * w);
    if (u < 1) return; ball.y = 0; const s = on(); if (s === 'water') return wet(); sfx.play(s === 'sand' ? 'splash' : 'bounce'); burst(ball.x, 0.1, ball.z, s === 'sand' ? [0xf3dfa2, 0xead391] : [0x9be07a, 0x4c9a4c], 14, 4); const v = s === 'sand' ? 1.5 : q.v0; rolls = { x: Math.sin(q.a) * v, z: -Math.cos(q.a) * v, y: s === 'sand' ? 0 : 3 + q.h * 0.09 }; set('roll');
  }
  function rolling(dt) {
    const v = rolls, s = on(); if (v.y || ball.y > 0) { v.y -= 14 * dt; ball.y += v.y * dt; if (ball.y <= 0) { ball.y = 0; if (v.y < -1.6) { v.y *= -0.42; sfx.play('bounce'); } else v.y = 0; } }
    if (s === 'water' && ball.y < 0.3) return wet(); let sp = Math.hypot(v.x, v.z); const slow = ROLL[s] * (ball.y > 0.05 ? 0.4 : 1), k = Math.max(0, sp - slow * dt) / (sp || 1); v.x *= k; v.z *= k; sp *= k;
    if (H.pin) { // green lutar in mot hålet: allt nära rinner ner, resten böjs ditåt
      const x = H.pin[0] - ball.x, z = H.pin[1] - ball.z, d = Math.hypot(x, z), well = v.putt ? 2 : 0.9; if (d < HOLE && sp < 9 && ball.y < 0.6) { ball.x += x * 0.6; ball.z += z * 0.6; sfx.play('cup'); sink = 0.001; return judge('in'); }
      if (s === 'green') { const pull = d < well ? 9 : v.putt ? 0.9 : 0.4; if (d < well || sp > 0.6) { v.x += x / d * pull * dt; v.z += z / d * pull * dt; } if (d < well) { const drag = Math.max(0, 1 - 2.2 * dt); v.x *= drag; v.z *= drag; sp = 1; } }
    }
    ball.x += v.x * dt; ball.z += v.z * dt; const mid = H.path.length > 2 && ball.z < H.path[1][1] ? 32 * clamp((ball.z - H.path[1][1]) / -62, 0, 1) : 0; if (Math.abs(ball.x - mid) > EDGE) { ball.x = mid + Math.sign(ball.x - mid) * EDGE; v.x *= -0.4; sfx.play('stick'); }
    if (sp < 0.25 && ball.y === 0 && !v.y || S.st > 6) judge('stop');
  }
  function track(lm, aspect, t, k) { if (!moving) { moving = true; zero = k?.x ?? 0; } const h = moves.update(lm, aspect, t, S.club === 'PUTTER' && S.state === 'ready', S.state === 'ready', clamp((idleT - 5) / 5, 0, 1)), l = moves.live(); if (S.state === 'ready') back += ((l.on ? clamp((l.back || 0) / 1.1, 0, 1) : 0) - back) * 0.6; return h; }

  // ---------- varje bild ----------
  function aiming() { // prickad linje till platsen där ett lagom slag hamnar
    const ready = S.state === 'ready' && S.phase === 'play' || S.state === 'fresh'; A.dots.visible = A.aim.visible = ready; if (!ready) return; const T = S.tgt, putt = S.club === 'PUTTER', off = aimNow(), a = T.a + off, d = is('drive') ? 150 : T.d, x = ball.x + Math.sin(a) * d, z = ball.z - Math.cos(a) * d, miss = Math.abs(Math.sin(off)) * d, good = !T.pin || miss < (putt ? 2.2 : 5), c = good ? 0x9df5a8 : WHITE, far = camera.position;
    A.aim.position.x = x; A.aim.position.z = z; A.aim.scale.setScalar(putt ? 0.01 : Math.max(2, d * 0.035) * (1 + Math.sin(clock * 5) * 0.06)); A.aim.children.forEach(m => m.material.color.set(c)); A.dots.material.color.set(c);
    for (let i = 0; i < 26; i++) { const u = ((i + (clock * 1.6) % 1) / 26) ** 2; PO.position.set(lerp(ball.x, x, u), 0.14, lerp(ball.z, z, u)); PO.rotation.set(0, -a, 0); PO.scale.setScalar(u * d < 1 ? 0 : clamp(PO.position.distanceTo(far) * 0.011, 0.07, 0.9)); PO.updateMatrix(); A.dots.setMatrixAt(i, PO.matrix); } A.dots.instanceMatrix.needsUpdate = true;
  }
  function texts() {
    const f = ['fly', 'roll', 'after'].includes(S.state), putt = S.club === 'PUTTER'; put('dist', S.state === 'intro' ? '' : is('drive') ? `${f ? Math.max(0, Math.round(-ball.z)) : S.far} m` : `${f && sink ? 0 : putt || f && toPin() < 20 ? toPin().toFixed(1).replace('.', ',') : Math.round(toPin())} m`);
    put('info', S.state === 'intro' ? '' : is('course') ? `Hål ${Math.min(3, S.hole + 1)}, slag ${Math.max(1, f ? S.stroke : S.stroke + 1)} av ${MAX}` : is('drive') ? (f ? `Slag ${S.tries} av 5` : 'Längst hittills') : `Slag ${Math.min(8, f ? S.tries : S.tries + 1)} av 8`); const w = S.wind || 0; put('wind', w && S.state !== 'intro' ? (w < 0 ? '◀'.repeat(-w) + ' Vind' : 'Vind ' + '▶'.repeat(w)) : ''); put('list', is('course') || S.state === 'intro' ? '' : board.slice(-5).map((d, i) => `${Math.max(0, board.length - 5) + i + 1}. ${is('drive') ? d + ' m' : d}`).join('\n'));
    const ready = S.state === 'ready', slim = moving && innerWidth < innerHeight; hud.bar.style.left = slim ? '60%' : '50%'; hud.bar.style.width = slim ? '40vw' : 'min(56vw,620px)'; hud.bar.style.display = S.phase === 'play' && (ready || f || S.state === 'fresh') ? 'block' : 'none'; if (ready) { hud.pin.style.display = 'none'; put('text', S.club + (S.lie === 'sand' ? ' I SANDEN' : '')); } const p = scale(f ? S.power * ease(S.t - S.hitT > 0 ? (S.t - S.hitT) / 0.12 : 0) : back); hud.fill.style.transform = `scaleX(${p})`; hud.fill.style.background = f ? '#ffd23f' : '#fff8ea88';
  }
  function golfer(dt) { // klubban följer spelarens händer bakåt och svingar igenom vid träffen
    const m = A.me, T = S.tgt; if (!T) return; const putt = S.club === 'PUTTER', a = T.a + (S.state === 'ready' ? (S.aimA += (aimNow() - S.aimA) * Math.min(1, dt * 12)) : S.aimA), at = S.state === 'ready' || S.state === 'fresh' || S.state === 'intro' ? ball : from, big = putt ? 0.7 : 2.3; swingT += dt;
    const ang = swingT < 9 ? swingT < 0.3 ? lerp(-0.15, big, 1 - (1 - swingT / 0.3) ** 2) : lerp(big, big * 0.8, clamp((swingT - 0.3) / 0.5, 0, 1)) : -back * big; swing += (ang - swing) * Math.min(1, dt * 30);
    // hen står vid sidan av bollen med klubban vid den
    m.root.position.set(at.x - Math.cos(a) * 1.28 * side, 0, at.z - Math.sin(a) * 1.28 * side); m.root.rotation.y = -a + Math.PI / 2 * side; m.club.rotation.z = swing * side; m.torso.rotation.y = -swing * side * 0.22; m.root.position.y = S.jumpT < 0.6 ? Math.sin(S.jumpT / 0.6 * Math.PI) * 0.5 : S.done && S.state === 'after' ? Math.abs(Math.sin(clock * 8)) * 0.4 : 0;
  }
  function view(dt) {
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), tall = asp < 1, fov = tall ? 72 : 52; if (camera.aspect !== asp || camera.fov !== fov) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    const E = V(), L = V(), T = S.tgt, st = S.state; let k = 6;
    if (S.phase === 'idle') { const w = clock * 0.12; E.set(H.pin[0] + Math.sin(w) * 21, 7, H.pin[1] + 21 + Math.cos(w) * 4); L.set(H.pin[0], 2.5, H.pin[1]); k = 99; }
    else if (st === 'fly' || (st === 'roll' || st === 'after') && S.club !== 'PUTTER') { const a = S.shot.a, r = st === 'fly' ? 13 : 11; E.set(ball.x - Math.sin(a) * r, Math.max(st === 'fly' ? 4 : 6, ball.y + 4), ball.z + Math.cos(a) * r); L.set(ball.x + Math.sin(a) * 5, ball.y * 0.85, ball.z - Math.cos(a) * 5); if (H.pin && st !== 'fly' && toPin() < 25) { L.lerp(new THREE.Vector3(H.pin[0], 0.5, H.pin[1]), 0.35); } k = st === 'fly' && S.st < 0.35 ? 3 : 7; }
    else { const putt = S.club === 'PUTTER', at = st === 'roll' || st === 'after' ? from : ball, a = T.a + S.aimA * 0.6, r = putt ? 5.6 : tall ? 6.4 : 9, sx = putt ? 0.5 : tall ? 0.2 : 0.9; E.set(at.x - Math.sin(a) * r + Math.cos(a) * sx * side, putt ? 4.2 : 4.6, at.z + Math.cos(a) * r + Math.sin(a) * sx * side); const f = putt ? Math.min(T.d, 9) * 0.55 : tall ? 16 : 13.5; L.set(at.x + Math.sin(a) * f, putt ? -0.2 : tall ? 0.2 : 0, at.z - Math.cos(a) * f);
      if ((st === 'intro' || st === 'fresh') && H.pin) { const u = ease((S.st - (st === 'intro' ? 0.7 : 0.35)) / (st === 'intro' ? 1.3 : 0.9)), P = new THREE.Vector3(H.pin[0] - 5, 8, H.pin[1] + 22); E.lerpVectors(P, E, u); E.y += Math.sin(u * Math.PI) * 9; L.lerpVectors(new THREE.Vector3(H.pin[0], 1.5, H.pin[1]), L, u); k = 99; } }
    const u = snapCam ? 1 : Math.min(1, dt * k); if (snapCam || k === 99) { eye.copy(E); look.copy(L); snapCam = false; } else { eye.lerp(E, u); look.lerp(L, u); } camera.position.copy(eye); camera.lookAt(look);
  }
  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.jumpT += dt; S.x += (input.x - S.x) * Math.min(1, dt * 14);
    if (S.phase === 'play') {
      if (S.state === 'intro' && S.st > 2.2 || S.state === 'fresh' && S.st > 1.3) { if (!moving) input.x = 0; S.x = zero = input.x; trail = []; set('ready'); }
      else if (S.state === 'ready') { if (S.st < 0.3) zero = S.x; trail.push([clock, aimNow()]); while (clock - trail[0][0] > 0.8) trail.shift(); idleT += dt; hint(S.st > 0.7 && (S.tries < 2 || idleT > 4) && idleT % 8 < 4.5 ? S.club === 'PUTTER' ? 'putt' : 'golf' : null); S.hitT = S.t; if (idleT > 60) end(false); }
      else if (S.state === 'fly') flying(); else if (S.state === 'roll') rolling(dt);
      else if (S.state === 'after' && S.st > S.wait) { if (S.drop) { S.drop = false; ball.set(H.drop[0], 0, H.drop[1]); } A.ball.visible = true; next(); }
      texts();
    } else if (level) texts();
    if (sink) sink += dt; A.ball.position.set(ball.x, 0.17 + ball.y - (sink ? Math.min(1, sink * 5) : 0), ball.z); const big = clamp(eye.distanceTo(ball) * 0.085, 0.75, 3); A.ball.scale.setScalar(big); A.ball.rotation.x -= dt * 9 * (S.state === 'fly' || S.state === 'roll'); A.drop.position.set(ball.x, 0.06, ball.z); A.drop.visible = !sink && A.ball.visible;
    if (S.phase !== 'idle') { golfer(dt); aiming(); } if (S.state === 'fly') { tail.push(ball.clone()); if (tail.length > 30) tail.shift(); } else if (tail.length) tail.shift();
    for (let i = 0; i < 30; i++) { const q = tail[i]; PO.rotation.set(0, 0, 0); if (q) PO.position.copy(q); PO.scale.setScalar(q && q.distanceTo(eye) > 7 ? 0.05 + i * 0.008 : 0); PO.updateMatrix(); A.tail.setMatrixAt(i, PO.matrix); } A.tail.instanceMatrix.needsUpdate = true;
    if (A.flag) { const d = Math.hypot(eye.x - H.pin[0], eye.z - H.pin[1]); A.flag.scale.setScalar(S.club === 'PUTTER' && S.phase === 'play' ? 0.6 : clamp(d / 34, 1, 2.6)); A.flag.visible = !(S.club === 'PUTTER' && S.phase === 'play' && toPin() < 3); A.cloth.children.forEach((b, i) => { b.position.z = Math.sin(clock * 5 - i * 0.9) * 0.1 * i; }); A.cloth.rotation.y = S.wind < 0 ? Math.PI : 0; }
    crowdUp = Math.max(0, crowdUp - dt); A.crowd.forEach((g, i) => { g.position.y = Math.abs(Math.sin(clock * (crowdUp ? 11 : 2.2) + i * 2.1)) * (crowdUp ? 0.7 : 0.08); }); A.clouds.position.x = Math.sin(clock * 0.02) * 30; A.glint.forEach((b, i) => { b.visible = Math.sin(clock * 1.7 + i * 2.3) > -0.3; });
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.06) { q.p.y = 0.06; q.v.multiplyScalar(0.5); } } PO.position.copy(q.p); PO.rotation.set(0, 0, 0); PO.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0); PO.updateMatrix(); A.parts.setMatrixAt(i, PO.matrix); }); A.parts.instanceMatrix.needsUpdate = true; view(dt);
  }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; hud.root.style.display = 'none'; } }, strike, track, jump: () => { if (S.jumpT > 0.7) { S.jumpT = 0; sfx.play('jump'); } }, aim: aimNow, K: () => level.sport, play: () => level.play };
}
