// Springbanan: två lopp utan fiender. Spring på stället, hoppa och byt fil. Den som går kommer också fram, det tar bara längre tid.
// Loppen: varje tecken i course är ett hinder. J hoppa, L/M/R bara den filen är fri, l/m/r den filen är stängd, . bara saker att samla.
import { createSpringMoves } from './springmoves.js';
const three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const LEVELS = [
  { id: 's_natur', name: 'Skogsloppet', desc: 'Äng, granskog och fjäll', world: 'natur', music: 'natur', things: 'smultron', intro: ['SKOGSLOPPET', 'Spring på stället, hoppa och kliv åt sidan'], parts: ['SOMMARÄNGEN', 'GRANSKOGEN', 'FJÄLLET'], course: '.J.LJ.RJm' + 'LJ.RJLMJr' + 'RJLJ.MRJL' },
  { id: 's_block', name: 'Blockloppet', desc: 'Dal, öken och snö i blockvärlden', world: 'block', music: 'blocklopp', things: 'kristaller', intro: ['BLOCKLOPPET', 'Spring på stället, hoppa och kliv åt sidan'], parts: ['GRÖNA DALEN', 'ÖKNEN', 'SNÖLANDET'], course: '.J.RJ.LJm' + 'RJ.LMJRJl' + 'LJRJ.MJLR' },
];
export const SPRING = LEVELS.map(l => ({ ...l, kind: 'Springbana', sport: 'spring', play: 'spring', stars: S => Math.max(1, three(S.goals / Math.max(1, S.tries), 0, 0.5, 0.8)), title: S => S.hurt ? 'Du kom i mål!' : 'I mål utan att snubbla!', sum: S => `${S.goals} av ${S.tries} ${l.things}`, tail: S => `${Math.round(S.time)} sekunder` }));

const LANE = 1.9, CH = 28, PART = 7, LEN = CH * PART * 3, FIRST = 36, AHEAD = globalThis.LEGACY ? 3 : 5;   // meter: filbredd, längd på en bit bana, bitar per del, hela loppet
const SLOW = 3.2, FAST = 8.2, AIR = 0.8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u, ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// Färger per del. h: markens höjd utanför stigen, d meter från kanten, a = varv längs biten (så att bitarna passar ihop).
const wave = (x, a, p) => Math.sin(a + x * 0.23 + p) * 1.3 + Math.sin(a * 2 - x * 0.37 + p) * 0.8;
const NATUR = [
  { sky: [0x3f8fe0, 0xcdeef7], fog: 0xcdeaf0, far: 0x8fb4cc, ground: [0x7cc254, 0x8bcf5e, 0x6fb54c], path: [0xd9b382, 0xcfa674, 0xe2bf90], air: 0xffffff, h: (x, d, a) => x < 0 ? (d < 3 ? d * 0.12 : Math.max(-1.6, 0.36 - (d - 3) * 0.4)) + Math.max(0, d - 26) * 0.35 : Math.min(1, d / 9) * (1.6 + wave(x, a, 0)) + d * 0.06 },
  { sky: [0x4a86b8, 0xd6e8c4], fog: 0xb9d3b4, far: 0x6f9a8c, ground: [0x4f8f45, 0x5a9c4c, 0x447f40], path: [0xa9825c, 0x9c7752, 0xb58e67], air: 0xfff2a0, h: (x, d, a) => Math.min(1, d / 7) * (1.8 + wave(x, a, 2)) + d * 0.13 },
  { sky: [0x5a78c8, 0xf6d9c8], fog: 0xe6d3d3, far: 0x8f93bd, ground: [0x9a9a5c, 0xb0784f, 0x8c9160], path: [0xb9b2a6, 0xaaa398, 0xc6c0b4], air: 0xffffff, h: (x, d, a) => Math.min(1, d / 8) * (2.2 + wave(x, a, 4) * 1.3) + d * 0.3 },
];
const BLOCK = [
  { sky: [0x4a90e8, 0xc4ecff], fog: 0xc4e8f8, far: 0x86b0d0, ground: [0x6cc04a, 0x78cc54, 0x62b344], under: [0x9a6b45, 0x8d613e], path: [0xd8b27c, 0xcba56f, 0xe2be8a], air: 0xffffff, h: (x, d, a) => Math.min(1, d / 5) * (1 + wave(x, a, 0)) + d * 0.12 },
  { sky: [0x4aa0e0, 0xffe6b8], fog: 0xfbe0b4, far: 0xd8a878, ground: [0xf0d28a, 0xe8c87e, 0xf6da98], under: [0xd8a860, 0xcc9a54], path: [0xc88a5a, 0xbd8052, 0xd39664], air: 0xffe9b0, h: (x, d, a) => Math.min(1, d / 6) * (0.7 + wave(x, a, 2) * 0.8) + d * 0.1 },
  { sky: [0x5a7ad0, 0xe6f2ff], fog: 0xdcebfa, far: 0x9ab4dc, ground: [0xf4f9ff, 0xe6f0fa, 0xfcfeff], under: [0x8ea6cc, 0x809ac2], path: [0x9ccbe8, 0x90c0e0, 0xaad6f0], air: 0xffffff, h: (x, d, a) => Math.min(1, d / 5) * (1.4 + wave(x, a, 4)) + d * 0.2 },
];

export function createSpring(kit, ui, sfx) {
  const { THREE, renderer, canvas, joint } = kit, moves = createSpringMoves(), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 420), worlds = {};
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, combo: 0, best: 0, x: 0, d: 0, v: 0, pace: 0, lane: 0, jumpT: 9, air: AIR, trip: 9, hint: null, eta: null, time: 0 };
  const input = { x: 0, duck: false }; let W, level = SPRING[0], tracked = false, clock = 0, phase = 0, shake = 0, lazy = 0, asked = -99, part = 0, items = [], obs = [], stepAt = 0, gotAt = -9, run = 0;

  // ---------- material: världen svänger och kröker sig bort från spelaren ----------
  const BEND = { value: new THREE.Vector2(0, -0.0011) };
  function bent(m) { m.onBeforeCompile = s => { s.uniforms.uBend = BEND; s.vertexShader = 'uniform vec2 uBend;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nfloat far = min(mvPosition.z + 9.0, 0.0); mvPosition.xy += uBend * far * far; gl_Position = projectionMatrix * mvPosition;'); }; return m; }
  function grain() { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'), r = rng(11); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = (200 + r() * 55) * (x === 0 || y === 15 ? 0.87 : 1) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }
  const PLAIN = bent(new THREE.MeshLambertMaterial({ vertexColors: true })), GRAIN = bent(new THREE.MeshLambertMaterial({ vertexColors: true, map: grain() })), mats = new Map();
  const mat = (color, o = {}) => { const k = color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, bent(new THREE.MeshLambertMaterial({ color, ...o }))); return mats.get(k); };
  const flat = (color, o = {}) => { const k = 'f' + color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, bent(new THREE.MeshBasicMaterial({ color, ...o }))); return mats.get(k); };

  // ---------- allt i en bit bana läggs i ett enda nät, så att även en tv hinner rita ----------
  const LITE = !!globalThis.LEGACY, cube = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), cone = n => new THREE.ConeGeometry(1, 1, n).toNonIndexed(), tube = new THREE.CylinderGeometry(0.8, 1, 1, 6).toNonIndexed(), roll = new THREE.CylinderGeometry(1, 1, 1, 9).toNonIndexed(), CONE = cone(7), SPIKE = cone(3);
  const bean = new THREE.IcosahedronGeometry(1, 0), lump = LITE ? bean : (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(x * 5 + y * 3) * 0.09 + Math.sin(z * 6 - y * 4) * 0.09; p.setXYZ(i, x * k, y * k, z * k); } return g; })();
  const E = new THREE.Euler(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3();
  function mesh() {
    const pos = [], nor = [], col = [], uv = [], r = rng(97);
    const tri = (a, b, c, color, vary = 0.08, t = [0, 0, 1, 0, 1, 1]) => { n1.subVectors(b, a).cross(n2.subVectors(c, a)).normalize(); C.set(color).multiplyScalar(1 - vary / 2 + r() * vary); for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(n1.x, n1.y, n1.z); col.push(C.r, C.g, C.b); } uv.push(...t); };
    // Fyra hörn moturs, sett framifrån. Samma nyans på hela rutan.
    const quad = (x, y, z, ax, ay, az, bx, by, bz, color, vary = 0.1) => { C.set(color).multiplyScalar(1 - vary / 2 + r() * vary); n1.set(ax, ay, az).cross(n2.set(bx, by, bz)).normalize(); for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(x + ax * i + bx * j, y + ay * i + by * j, z + az * i + bz * j); nor.push(n1.x, n1.y, n1.z); col.push(C.r, C.g, C.b); uv.push(i, j); } };
    const put = (geo, x, y, z, sx, sy, sz, color, o = {}) => { M.compose(P3.set(x, y, z), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0)), S3.set(sx, sy, sz)); const p = geo.attributes.position, t = geo.attributes.uv; for (let i = 0; i < p.count; i += 3) { va.fromBufferAttribute(p, i).applyMatrix4(M); vb.fromBufferAttribute(p, i + 1).applyMatrix4(M); vc.fromBufferAttribute(p, i + 2).applyMatrix4(M); tri(va, vb, vc, color, o.vary, t ? [t.getX(i), t.getY(i), t.getX(i + 1), t.getY(i + 1), t.getX(i + 2), t.getY(i + 2)] : undefined); } };
    // Kloss utan de sidor som aldrig syns bakifrån löparen. x, z är mitten och y är undersidan.
    const brick = (x, y, z, w, h, d, color) => { const a = x - w / 2, c = z + d / 2; quad(a, y + h, c, w, 0, 0, 0, 0, -d, color); quad(a, y, c, w, 0, 0, 0, h, 0, color); if (x < 7) quad(a + w, y, c, 0, 0, -d, 0, h, 0, color); if (x > -7) quad(a, y, z - d / 2, 0, 0, d, 0, h, 0, color); };
    const done = () => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; };
    return { tri, quad, put, brick, done, box: (x, y, z, w, h, d, c, o) => put(cube, x, y, z, w, h, d, c, o) };
  }

  // ---------- naturen ----------
  const EDGE = 3.3;
  const V = () => new THREE.Vector3();
  function plants(g, r) { // det som växer, återanvänds i alla delar
    const spruce = (x, y, z, k, snow) => { const c = [0x2f7048, 0x38805a, 0x2a6640][r() * 3 | 0]; g.put(tube, x, y + 0.5 * k, z, 0.17 * k, 1.1 * k, 0.17 * k, 0x6b4a35); for (let i = 0; i < 4; i++) g.put(CONE, x, y + (1.35 + i * 0.82) * k, z, (1.45 - i * 0.32) * k, 1.35 * k, (1.45 - i * 0.32) * k, snow && i > 1 ? 0xf4f8ff : c, { ry: r() * 6, vary: 0.2 }); };
    const birch = (x, y, z, k, leaf) => { const lean = (r() - 0.5) * 0.14; g.put(tube, x, y + 1.7 * k, z, 0.15 * k, 3.4 * k, 0.15 * k, 0xf4f0e6, { rz: lean }); for (let i = 0; i < 4; i++) g.box(x + 0.02, y + (0.5 + i * 0.7) * k, z + 0.13 * k, 0.16 * k, 0.07 * k, 0.05, 0x3a3540); for (const [a, b, c, s] of [[0, 3.7, 0, 1.15], [-0.7, 3.1, 0.2, 0.8], [0.75, 3.2, -0.1, 0.85], [0.1, 4.6, 0, 0.75]]) g.put(lump, x + a * k, y + b * k, z + c * k, s * k, s * 0.9 * k, s * k, leaf, { ry: r() * 6, vary: 0.22 }); };
    const rock = (x, y, z, k, c = 0x8d8f98) => { g.put(k < 0.6 ? bean : lump, x, y + 0.25 * k, z, 0.8 * k, 0.6 * k, 0.7 * k, c, { ry: r() * 6, vary: 0.2 }); };
    const flower = (x, y, z, c) => { g.box(x, y + 0.16, z, 0.04, 0.34, 0.04, 0x3f8a3f); g.put(bean, x, y + 0.38, z, 0.13, 0.09, 0.13, c); };
    const tuft = (x, y, z, c, k = 1) => { for (let i = 0; i < 3; i++) g.put(SPIKE, x + (r() - 0.5) * 0.25, y + 0.2 * k, z + (r() - 0.5) * 0.2, 0.06, 0.55 * k, 0.06, c, { rz: (r() - 0.5) * 0.7 }); };
    const toad = (x, y, z, k) => { g.put(tube, x, y + 0.2 * k, z, 0.11 * k, 0.45 * k, 0.11 * k, 0xf6ecd8); g.put(CONE, x, y + 0.52 * k, z, 0.38 * k, 0.32 * k, 0.38 * k, 0xd8402f); };
    const house = (x, y, z, k) => { g.box(x, y + 1.2 * k, z, 3.4 * k, 2.6 * k, 2.8 * k, 0xb23a2e); for (const a of [-1, 1]) { g.box(x + a * 1.7 * k, y + 1.2 * k, z + 1.41 * k, 0.2 * k, 2.6 * k, 0.1 * k, 0xffffff); g.box(x + a * 0.95 * k, y + 1.5 * k, z + 1.43 * k, 0.7 * k, 0.8 * k, 0.08, 0xffffff); g.box(x + a * 0.95 * k, y + 1.5 * k, z + 1.47 * k, 0.5 * k, 0.6 * k, 0.08, 0x5a86a8); g.box(x + a * 0.98 * k, y + 3.05 * k, z, 2.35 * k, 0.16 * k, 3.3 * k, 0x4a3f4a, { rz: -a * 0.62 }); } g.box(x, y + 0.9 * k, z + 1.43 * k, 0.7 * k, 1.7 * k, 0.08, 0xffffff); g.box(x, y + 0.85 * k, z + 1.47 * k, 0.52 * k, 1.55 * k, 0.08, 0x3f6f5a); g.box(x, y + 2.75 * k, z + 1.3 * k, 1.8 * k, 0.75 * k, 0.12, 0xb23a2e); g.box(x + 0.9 * k, y + 3.7 * k, z, 0.5 * k, 1 * k, 0.5 * k, 0x8a5a4a); };
    return { spruce, birch, rock, flower, tuft, toad, house };
  }
  function natureChunk(a, b, seed) { // a till b: är de olika glider färger och höjder över längs biten
    const g = mesh(), r = rng(seed), F = plants(g, r), A = NATUR[a], B = NATUR[b], hue = new THREE.Color();
    const at = z => a === b ? 0 : ease(-z / CH), height = (x, z) => { const d = Math.max(0, Math.abs(x) - EDGE - 0.4), q = -z / CH * TAU; return d <= 0 ? 0 : lerp(A.h(x, d, q), B.h(x, d, q), at(z)); };
    const tint = (k, i, u) => hue.set(A[k][i]).lerp(new THREE.Color(B[k][i]), u).getHex(), one = u => r() < u ? b : a;
    const cols = [-46, -36, -28, -22, -17.5, -14, -11, -8.5, -6.4, -4.8, -EDGE, EDGE, 4.8, 6.4, 8.5, 11, 14, 17.5, 22, 28, 36, 46], N = 14;
    const pt = (i, j) => { const x = cols[i], z = -j * CH / N, edge = Math.abs(x) === EDGE, q = -z / CH * TAU, sx = edge ? x + Math.sin(q * 3 + x) * 0.16 + Math.sin(q * 5) * 0.1 : x + Math.sin(q * 4 + i * 2) * 0.35; return new THREE.Vector3(sx, height(edge ? x : sx, z), z); };
    for (let j = 0; j < N; j++) for (let i = 0; i < cols.length - 1; i++) { const p = pt(i, j), q = pt(i + 1, j), s = pt(i + 1, j + 1), t = pt(i, j + 1), k = i === 10 ? 'path' : 'ground', u = at((p.z + t.z) / 2);
      if (k === 'path') { for (let n = 0; n < 5; n++) { const w = e => V().lerpVectors(p, q, e), y = e => V().lerpVectors(t, s, e), c = tint(k, r() * 3 | 0, u); g.tri(w(n / 5), w((n + 1) / 5), y((n + 1) / 5), c, 0.05); g.tri(w(n / 5), y((n + 1) / 5), y(n / 5), c, 0.05); } continue; }
      const col = () => u > 0.5 && b === 2 && (p.y + s.y) / 2 > 6.5 || a === 2 && (p.y + s.y) / 2 > 6.5 ? 0xf6f9ff : tint(k, r() * 3 | 0, u); g.tri(p, q, s, col(), 0.1); g.tri(p, s, t, col(), 0.1); }
    if (a === 0 || b === 0) for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) g.quad(-46 + i * 9.5, -0.62, -j * 4, 9.5, 0, 0, 0, 0, -4, 0x4fb0de, 0.12);
    const spot = (lo, hi, side = r() < 0.5 ? -1 : 1) => { const x = side * lerp(lo, hi, r()), z = -r() * CH, u = at(z), k = one(u); return { x, z, y: height(x, z) - 0.08, k }; };
    for (let i = 0; i < (LITE ? 24 : 46); i++) { const { x, y, z, k } = spot(5.6, LITE ? 20 : 30); if (k === 0 && y < -0.3) { if (y > -1.2 && i % 2) F.tuft(x, y + 0.2, z, 0x6fae4a, 2.6); continue; }
      if (k === 0) { if (i % 3 === 0) F.birch(x + Math.sign(x) * 1.5, y, z, 0.9 + r() * 0.5, [0x8ed154, 0x7cc64c][i % 2]); else if (i % 7 === 0) F.rock(x, y, z, 1); }
      else if (k === 1) { if (i % 6) F.spruce(x + Math.sign(x) * 0.8, y, z, 0.9 + r() * 0.9); else F.rock(x, y, z, 1.2 + r(), 0x74856f); }
      else if (i % 4 === 0) F.spruce(x + Math.sign(x), y, z, 0.6 + r() * 0.4, r() < 0.6); else if (i % 4 === 1) F.birch(x + Math.sign(x), y, z, 0.55, [0xf0a03a, 0xe07838][i % 2]); else F.rock(x, y, z, 0.9 + r() * 1.8, 0x9a9aa6); }
    for (let i = 0; i < (LITE ? 24 : 56); i++) { const { x, y, z, k } = spot(3.7, 9); if (y < -0.3) continue; if (k === 0) i % 3 ? F.flower(x, y, z, [0xffffff, 0xffd84a, 0x6f8cf0, 0xf08cc0][i % 4]) : F.tuft(x, y, z, 0x62ab44); else if (k === 1) i % 6 === 0 ? F.toad(x, y, z, 0.8 + r() * 0.8) : F.tuft(x, y, z, [0x3f8a45, 0x57a24a][i % 2], 1.3); else i % 3 ? F.tuft(x, y, z, [0xb8a858, 0xa85a78][i % 2]) : F.rock(x, y, z, 0.3); }
    if (a === 0 && seed % 2) { const x = 13, z = -15; F.house(x, height(x, z) - 0.4, z, 1.25); F.house(19, height(19, -23) - 0.5, -23, 0.9); }
    if (a === 2 && b === 2) { for (let i = 0; i < 5; i++) F.rock(i % 2 ? 5 : -5, 0, -3 - i * 5, 1.4, 0xa6a6b2); }
    return g.done();
  }

  // ---------- blockvärlden ----------
  function blockChunk(a, b, seed) {
    const g = mesh(), r = rng(seed), A = BLOCK[a], B = BLOCK[b], B$ = g.brick, X = 24;
    const at = z => a === b ? 0 : clamp(-z / CH, 0, 1), level = (x, z) => { const d = Math.max(0, Math.abs(x) - 4), q = -z / CH * TAU; return d <= 0 ? 0 : Math.max(0, Math.floor(lerp(A.h(x, d, q), B.h(x, d, q), at(z)))); };
    const pick = l => l[r() * l.length | 0], of = z => r() < at(z) ? B : A;
    for (let x = -X; x <= X; x++) for (let j = 0; j < CH; j++) { const z = -j - 0.5, h = level(x, z), K = of(z), way = Math.abs(x) <= 3; g.quad(x - 0.5, h, -j, 1, 0, 0, 0, 0, -1, pick(way ? K.path : K.ground));
      for (let y = Math.max(0, h - 5); y < h; y++) { const c = y === h - 1 && K !== BLOCK[1] ? pick(K.ground) : pick(K.under); if (level(x, z + 1) <= y) g.quad(x - 0.5, y, -j, 1, 0, 0, 0, 1, 0, c); if (x < 0 && level(x + 1, z) <= y) g.quad(x + 0.5, y, -j, 0, 0, -1, 0, 1, 0, c); if (x > 0 && level(x - 1, z) <= y) g.quad(x - 0.5, y, -j - 1, 0, 0, 1, 0, 1, 0, c); } }
    const tree = (x, y, z, c, n) => { for (let i = 0; i < n; i++) B$(x, y + i, z, 1, 1, 1, 0x7a5436); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (let k = 0; k < 3; k++) if (!(k === 2 && p && q)) B$(x + p, y + n + k - 0.5, z + q, 1, 1, 1, pick(c)); };
    const pine = (x, y, z) => { B$(x, y, z, 1, 1, 1, 0x5f4432); for (const [k, w] of [[1, 3], [2, 3], [3, 2], [4, 1.4], [5, 0.8]]) { B$(x, y + k, z, w, 0.8, w, pick([0x3f8a72, 0x4a967c])); B$(x, y + k + 0.8, z, w, 0.2, w, 0xf6faff); } };
    const cactus = (x, y, z) => { const c = 0x4f9d4a; B$(x, y, z, 0.8, 3, 0.8, c); B$(x + 0.8, y + 1, z, 0.8, 0.6, 0.6, c); B$(x + 1, y + 1.6, z, 0.6, 1, 0.6, c); B$(x - 0.8, y + 1.5, z, 0.8, 0.6, 0.6, c); B$(x - 1, y + 2.1, z, 0.6, 0.8, 0.6, c); B$(x, y + 3, z, 0.4, 0.3, 0.4, 0xff7a9a); };
    for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, x = side * (6 + (r() * 16 | 0)), z = -1.5 - (r() * (CH - 3) | 0), y = level(x, z), K = of(z);
      if (K === BLOCK[0]) { if (i % 3 !== 2) tree(x, y, z, i % 5 ? [0x4faa3f, 0x5cb84a] : [0xf0a0c0, 0xf8b4d0], 2 + (r() * 2 | 0)); else for (let p = -1; p <= 1; p++) for (let q = 0; q < 2; q++) B$(x + p, y, z + q, 1, 0.2, 1, 0x5cc0f0); }
      else if (K === BLOCK[1]) { if (i % 3) cactus(x, y, z); else for (let k = 0; k < 4; k++) B$(x, y + k, z, 4 - k, 1, 4 - k, k % 2 ? 0xe8b870 : 0xdca860); }
      else if (i % 4) pine(x, y, z); else for (const [p, h] of [[0, 3], [-0.7, 1.8], [0.7, 1.4]]) B$(x + p, y, z + p * 0.5, 0.6, h, 0.6, pick([0x7fe0ff, 0x9aeaff, 0xb8a0ff])); }
    for (let i = 0; i < 46; i++) { const x = (r() < 0.5 ? -1 : 1) * (4 + r() * 4), z = -0.5 - r() * (CH - 1), y = level(Math.round(x), z), K = of(z); if (K === BLOCK[0]) { B$(x, y, z, 0.1, 0.4, 0.1, 0x3f8a3a); B$(x, y + 0.4, z, 0.28, 0.2, 0.28, [0xff6f7a, 0xffd84a, 0xffffff, 0x7f9cff][i % 4]); } else if (K === BLOCK[1]) { if (i % 3 === 0) B$(x, y, z, 0.5, 0.35, 0.5, 0xc07a4a); } else if (i % 3 === 0) B$(x, y, z, 0.7, 0.3, 0.7, 0xffffff); }
    if (seed % 2) for (const sx of [-1, 1]) { const K = [0x8a8f9c, 0xe0b068, 0x8fb8e0][b]; for (let k = 0; k < 5; k++) B$(sx * 4.5, k, -14.5, 1, 1, 1, K); B$(sx * 4.5, 5, -14.5, 0.7, 0.7, 0.7, [0xffd84a, 0x4ae0d0, 0xff8fe0][b]); }
    return g.done();
  }

  // ---------- hindren, ett nät per sort ----------
  const make = f => { const g = mesh(); f(g, plants(g, rng(7))); return g.done(); };
  const WIDE = EDGE * 2 - 0.2;
  const THINGS = {
    natur: {
      jump: [g => { g.put(roll, 0, 0.42, 0, 0.42, WIDE, 0.42, 0x8a5f42, { rz: Math.PI / 2, vary: 0.2 }); for (const s of [-1, 1]) g.put(roll, s * (WIDE / 2 + 0.01), 0.42, 0, 0.36, 0.04, 0.36, 0xe8c89a, { rz: Math.PI / 2 }); g.put(lump, -1.3, 0.78, 0, 0.6, 0.14, 0.32, 0x6fb54c); g.put(lump, 1.6, 0.76, 0.1, 0.8, 0.14, 0.3, 0x7cc254); g.put(tube, 0.4, 0.95, 0, 0.09, 0.5, 0.09, 0x7a5238, { rz: -0.5 }); },
        (g, F) => { for (let i = 0; i < 7; i++) g.quad(-4.2 + i * 1.2, 0.05, 0.8, 1.2, 0, 0, 0, 0, -1.6, 0x4fb4e4, 0.2); for (let i = 0; i < 9; i++) { F.rock(-3.6 + i * 0.9, -0.1, 0.95, 0.42, 0x9a9ca6); F.rock(-3.3 + i * 0.9, -0.1, -0.95, 0.42, 0x8a8c96); } for (let i = 0; i < 6; i++) g.box(-3 + i * 1.2, 0.07, (i % 3 - 1) * 0.4, 0.6, 0.02, 0.08, 0xe8f8ff); },
        g => { for (const s of [-1, -0.33, 0.33, 1]) g.box(s * WIDE / 2, 0.45, 0, 0.14, 0.95, 0.14, 0xa08058); for (const y of [0.35, 0.68]) g.box(0, y, 0.08, WIDE + 0.2, 0.13, 0.08, 0xb8966a); }],
      one: [(g, F) => { F.rock(0, 0.1, 0, 1.25); F.rock(0.6, 0, 0.4, 0.5); g.put(lump, -0.1, 0.92, 0, 0.6, 0.12, 0.5, 0x6fb54c); },
        g => { g.put(tube, 0, 0.55, 0, 0.72, 1.15, 0.72, 0x7a5238); g.put(roll, 0, 1.13, 0, 0.56, 0.04, 0.56, 0xeccb9a); g.put(roll, 0, 1.15, 0, 0.3, 0.04, 0.3, 0xd8ae78); for (const a of [0, 2, 4]) g.put(CONE, Math.cos(a) * 0.7, 0.15, Math.sin(a) * 0.7, 0.35, 0.5, 0.35, 0x6b4630); },
        g => { for (const [x, y, z, k] of [[0, 0.6, 0, 0.8], [-0.5, 0.4, 0.2, 0.55], [0.5, 0.45, 0.1, 0.6]]) g.put(lump, x, y, z, k, k * 0.85, k, 0x4f9a48, { vary: 0.25 }); for (let i = 0; i < 9; i++) g.put(bean, Math.cos(i * 2.4) * 0.6, 0.5 + (i % 4) * 0.2, 0.55 + (i % 3) * 0.1, 0.09, 0.09, 0.09, 0x4858c8); }],
      // Älgen står tvärs över två filer. Mitten är mellan filerna.
      two: g => { const f = 0x7a5640, d = 0x5a3e30, l = 0xc8b49c; g.put(lump, 0, 1.75, 0, 1.25, 0.62, 0.52, f); g.put(lump, -0.75, 2.1, 0, 0.6, 0.55, 0.42, d); for (const [x, z] of [[-0.85, 0.25], [-0.75, -0.25], [0.8, 0.25], [0.9, -0.25]]) { g.box(x, 0.65, z, 0.2, 1.4, 0.2, l); g.box(x, 0.08, z, 0.24, 0.18, 0.24, 0x2f2628); } g.put(lump, -1.3, 2.45, 0, 0.5, 0.36, 0.32, f, { rz: 0.5 }); g.put(lump, -1.78, 2.15, 0, 0.42, 0.27, 0.26, d, { rz: 0.35 }); g.put(lump, -1.25, 1.75, 0, 0.12, 0.3, 0.1, d); for (const z of [-1, 1]) { g.box(-1.2, 2.98, z * 0.45, 0.16, 0.1, 0.8, 0xe4d2a8); g.box(-1.2, 3.1, z * 0.85, 0.75, 0.12, 0.5, 0xe4d2a8, { rx: z * -0.4 }); for (const q of [-0.3, 0, 0.3]) g.put(SPIKE, -1.2 + q, 3.4, z * 1.02, 0.09, 0.45, 0.09, 0xf0e2bc); g.box(-1.5, 2.55, z * 0.26, 0.09, 0.11, 0.05, 0x1a1418); g.put(lump, -0.95, 2.78, z * 0.3, 0.16, 0.1, 0.07, f); } },
    },
    block: {
      jump: [g => { for (let i = -3; i <= 3; i++) { g.box(i, 0.4, 0, 0.98, 0.8, 0.9, i % 2 ? 0x9aa0ac : 0x868c9a); if (i % 2) g.box(i, 0.86, 0, 0.98, 0.14, 0.92, 0x6cc04a); } },
        g => { for (let i = -3; i <= 3; i++) { g.quad(i - 0.5, 0.06, 0.8, 1, 0, 0, 0, 0, -1.6, i % 2 ? 0xff8a2a : 0xffb03a, 0.2); g.box(i, 0.1, 0.95, 1, 0.24, 0.3, 0x4a4252); g.box(i, 0.1, -0.95, 1, 0.24, 0.3, 0x4a4252); if (i % 2) g.box(i, 0.12, i * 0.1, 0.3, 0.16, 0.3, 0xffe27a); } },
        g => { for (let i = -3; i <= 3; i++) { g.box(i, 0.38, 0, 0.98, 0.76, 0.8, i % 2 ? 0x8fdcff : 0xb4ecff); g.box(i, 0.8, 0, 1, 0.12, 0.84, 0xffffff); } }],
      one: [g => { for (const [x, y, z, c] of [[-0.4, 0.4, 0, 0x8d93a0], [0.4, 0.4, 0, 0x7e8492], [0, 1.2, 0, 0x9aa0ac]]) g.box(x, y, z, 0.8, 0.8, 0.8, c); g.box(0, 1.65, 0, 0.84, 0.12, 0.84, 0x6cc04a); },
        g => { g.box(0, 0.8, 0, 0.7, 1.6, 0.7, 0x4f9d4a); for (const s of [-1, 1]) { g.box(s * 0.55, 0.9, 0, 0.45, 0.35, 0.4, 0x4f9d4a); g.box(s * 0.65, 1.25, 0, 0.32, 0.6, 0.36, 0x5aac54); } g.box(0, 1.7, 0, 0.4, 0.22, 0.4, 0xff7a9a); },
        g => { g.box(0, 0.5, 0, 1.3, 1, 1.1, 0xffffff); g.box(0, 1.3, 0, 0.9, 0.7, 0.8, 0xf4f9ff); g.box(0, 1.85, 0, 0.6, 0.45, 0.6, 0xffffff); g.box(0, 2.12, 0, 0.8, 0.1, 0.8, 0x3a3550); g.box(0, 2.35, 0, 0.5, 0.4, 0.5, 0x3a3550); g.box(0, 1.8, 0.4, 0.14, 0.14, 0.3, 0xff8a3a); for (const s of [-1, 1]) g.box(s * 0.16, 1.95, 0.31, 0.1, 0.1, 0.04, 0x231a3d); }],
      two: g => { for (let x = -1; x <= 2; x++) for (let y = 0; y < 3; y++) g.box(x * 0.95 - 0.47, y * 0.9 + 0.45, 0, 0.94, 0.89, 0.8, (x + y) % 2 ? 0xc8785a : 0xb86a4e); for (let x = -1; x <= 2; x += 2) g.box(x * 0.95 - 0.47, 2.9, 0, 0.6, 0.4, 0.6, 0xffd84a); },
    },
  };
  const PRIZE = {
    natur: g => { g.put(lump, 0, 0, 0, 0.27, 0.3, 0.27, 0xf0303f, { vary: 0.12 }); g.put(CONE, 0, -0.26, 0, 0.2, 0.32, 0.2, 0xe8283a, { rz: Math.PI }); for (let i = 0; i < 5; i++) g.box(Math.cos(i * 1.26) * 0.14, 0.3, Math.sin(i * 1.26) * 0.14, 0.2, 0.05, 0.12, 0x4fb84a, { ry: -i * 1.26 }); for (let i = 0; i < 8; i++) g.box(Math.cos(i * 0.785) * 0.27, (i % 2) * 0.16 - 0.06, Math.sin(i * 0.785) * 0.27, 0.05, 0.07, 0.05, 0xffe08a); },
    block: g => { const c = [0x5ff0ff, 0xa4f8ff]; for (const [x, y, w] of [[0, 0.24, 0.3], [0, 0.1, 0.62], [0, -0.06, 0.46], [0, -0.22, 0.24]]) g.box(x, y, 0, w, 0.17, w, c[w > 0.5 ? 0 : 1]); },
  };

  // ---------- löparen: Kubbe bakifrån, kantig i blockvärlden och mjuk i naturen ----------
  const soft = (() => { const g = new THREE.SphereGeometry(1, 14, 10), p = g.attributes.position, k = v => Math.sign(v) * Math.abs(v) ** 0.55 * 0.5; for (let i = 0; i < p.count; i++) p.setXYZ(i, k(p.getX(i)), k(p.getY(i)), k(p.getZ(i))); g.computeVertexNormals(); return g; })();
  function hero(scene, round) {
    const geo = round ? soft : cube, part = (p, w, h, d, x, y, z, c) => { const m = new THREE.Mesh(geo, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); p.add(m); return m; };
    const root = joint(scene, 0, 0, 0), b = joint(root, 0, 0, 0), H = { root, body: b }; root.rotation.y = Math.PI;
    H.legs = [-1, 1].map(s => { const l = joint(b, s * 0.2, 0.78, 0); part(l, 0.27, 0.46, 0.29, 0, -0.18, 0, 0x2d3a66); const k = joint(l, 0, -0.38, 0); part(k, 0.24, 0.34, 0.26, 0, -0.1, 0, 0x2d3a66); part(k, 0.3, 0.2, 0.44, 0, -0.3, 0.06, 0xf0743e); return { l, k }; });
    const t = H.torso = joint(b, 0, 0.76, 0); part(t, 0.74, 0.66, 0.46, 0, 0.32, 0, 0x3f6fd8); part(t, 0.56, 0.54, 0.28, 0, 0.36, -0.34, 0xffd23f); part(t, 0.42, 0.2, 0.1, 0, 0.26, -0.5, 0xe8a82a); part(t, 0.84, 0.2, 0.56, 0, 0.68, 0, 0xf0743e);
    H.scarf = joint(t, 0.26, 0.68, -0.28); part(H.scarf, 0.18, 0.58, 0.08, 0, -0.26, 0, 0xf0743e);
    const h = H.head = joint(t, 0, 0.76, 0); part(h, 0.96, 0.84, 0.82, 0, 0.42, -0.04, 0x2fa88a); part(h, 0.72, 0.54, 0.12, 0, 0.36, 0.36, 0xffe9cf); for (const s of [-1, 1]) { part(h, 0.16, 0.26, 0.16, s * 0.32, 0.94, 0, 0x2fa88a); part(h, 0.24, 0.22, 0.24, s * 0.32, 1.12, 0, 0xffe27a); part(h, 0.11, 0.18, 0.05, s * 0.17, 0.42, 0.43, 0x231a3d); part(h, 0.12, 0.09, 0.04, s * 0.27, 0.24, 0.42, 0xff9d8a); } part(h, 0.2, 0.06, 0.04, 0, 0.2, 0.43, 0x231a3d);
    H.arms = [-1, 1].map(s => { const a = joint(t, s * 0.46, 0.54, 0); part(a, 0.22, 0.38, 0.24, 0, -0.14, 0, 0x3f6fd8); const k = joint(a, 0, -0.3, 0); part(k, 0.2, 0.3, 0.22, 0, -0.1, 0, 0x3f6fd8); part(k, 0.28, 0.27, 0.28, 0, -0.32, 0, 0xffd23f); return { a, k }; });
    return H;
  }
  const mix = (a, b, u) => lerp(a, b, u);
  function pose(dt) {
    const H = W.hero, go = S.state === 'run' || S.phase === 'idle', p = S.phase === 'idle' ? 0.6 : clamp((S.v - 1) / (FAST - 1), 0, 1), A = go ? 0.45 + p * 0.6 : S.v > 0.6 ? 0.5 : 0; phase += dt * (go || S.v > 0.6 ? 6 + S.v * 1.0 : 0);
    const fly = S.jumpT < S.air ? Math.sin(S.jumpT / S.air * Math.PI) : 0, f = Math.min(1, fly * 2.2), cheer = S.state === 'goal' && S.st > 0.9, wave = S.state === 'intro', trip = S.trip < 0.9 ? Math.sin(S.trip / 0.9 * Math.PI) : 0;
    H.legs.forEach(({ l, k }, i) => { const q = phase + i * Math.PI, sw = Math.sin(q); l.rotation.x = mix(-A * sw - A * 0.15, i ? -1.15 : -0.25, f); k.rotation.x = mix(0.15 + Math.max(0, Math.cos(q)) * A * 1.35, i ? 1.1 : 0.9, f); });
    H.arms.forEach(({ a, k }, i) => { const sw = Math.sin(phase + i * Math.PI), up = Math.max(f, cheer ? 1 : wave && i ? 1 : 0), s = i ? 1 : -1; a.rotation.set(mix(A * sw * 1.1, 0, up), 0, mix(s * 0.12, s * (cheer || wave ? 2.5 + Math.sin(clock * 9 + i) * 0.25 : 1.9), up)); k.rotation.x = mix(A ? -1.35 : -0.2, -0.1, up); });
    const bob = Math.abs(Math.sin(phase)) * 0.1 * (A ? 1 : 0), hop = cheer ? Math.abs(Math.sin(clock * 6.5)) * 0.45 : 0;
    H.body.position.y = bob + hop; H.torso.rotation.set(A * 0.2 + trip * 0.55, Math.sin(phase) * 0.12 * A, 0); H.head.rotation.x = -A * 0.12 - trip * 0.3; H.scarf.rotation.x = 0.15 + p * 0.95 + Math.sin(clock * 11) * 0.12 + f * 0.4;
    const want = cheer ? 0 : Math.PI; H.turn = (H.turn ?? Math.PI) + (want - (H.turn ?? Math.PI)) * Math.min(1, dt * 6); const tilt = clamp((S.lane * LANE - S.x) * 0.16, -0.3, 0.3);
    H.root.rotation.set(0, H.turn, 0); H.body.rotation.z = tilt + Math.sin(S.trip * 22) * trip * 0.12; H.body.rotation.y = -tilt * 1.6; // figuren är vänd bort, så lutningen byter tecken
    H.root.position.set(S.x, fly * 1.5, 0); H.root.visible = true; W.shade.position.set(S.x, 0.05, 0); W.shade.scale.setScalar(1.25 - fly * 0.4);
  }

  // ---------- en värld: bitar av bana, himmel, mål och det som rör sig ----------
  function world(name) {
    if (worlds[name]) return worlds[name]; const nat = name === 'natur', K = nat ? NATUR : BLOCK, chunk = nat ? natureChunk : blockChunk, scene = new THREE.Scene(), w = worlds[name] = { name, K, scene, material: nat ? PLAIN : GRAIN }, g = {};
    scene.fog = new THREE.Fog(K[0].fog, LITE ? 34 : 45, LITE ? 78 : 118); w.hemi = new THREE.HemisphereLight(0xffffff, nat ? 0x8fa078 : 0x9aa0b0, nat ? 2.1 : 2.6); scene.add(w.hemi); const sun = new THREE.DirectionalLight(0xfff0d4, 1.9); sun.position.set(-7, 11, 7); scene.add(sun);
    for (const [k, a, b, s] of [['00', 0, 0, 3], ['00x', 0, 0, 4], ['01', 0, 1, 6], ['11', 1, 1, 7], ['11x', 1, 1, 8], ['12', 1, 2, 10], ['22', 2, 2, 11], ['22x', 2, 2, 12]]) g[k] = chunk(a, b, s * 101 + (s % 2 ? 0 : 1));
    w.kind = i => { const p = clamp(Math.floor(i / PART), 0, 2); return i > 0 && i % PART === 0 && i < PART * 3 ? g[`${p - 1}${p}`] : g[`${p}${p}${i % 2 ? 'x' : ''}`]; };
    w.chunks = Array.from({ length: AHEAD + 1 }, () => { const m = new THREE.Mesh(g['00'], w.material); m.frustumCulled = false; scene.add(m); return m; });
    w.tint = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(380, 20, 14), new THREE.ShaderMaterial({ uniforms: w.tint, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-0.02, 0.5, h)), 1.0);\n#include <colorspace_fragment>\n}' })); scene.add(sky);
    w.farMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); const f = mesh(), r = rng(31), nearCol = 0xd8d8d8;
    for (let i = 0; i < 17; i++) { const x = -190 + i * 24 + r() * 10, h = 34 + r() * 40 - Math.max(0, 40 - Math.abs(x)) * 0.5, z = -240 - r() * 20; if (nat) { f.put(cone(5), x, h / 2 - 34, z, h * 0.75, h + 24, 20, nearCol, { ry: r() * 6, vary: 0.1 }); if (h > 48) f.put(cone(5), x, h - 24.5, z + 3, h * 0.17, h * 0.23, 8, 0xffffff, { vary: 0.03 }); } else for (let k = 0; k < 5; k++) f.box(x, -26 + k * h / 5, z + k, (5 - k) * 9, h / 5 + 0.2, 10, k === 4 && h > 48 ? 0xffffff : nearCol, { vary: 0.1 }); }
    w.far = new THREE.Mesh(f.done(), w.farMat); scene.add(w.far);
    const glow = c => new THREE.MeshBasicMaterial({ color: c, fog: false }), orb = new THREE.Mesh(nat ? new THREE.CircleGeometry(15, 24) : new THREE.PlaneGeometry(26, 26), glow(0xfff4c4)); orb.position.set(-95, 118, -300); scene.add(orb);
    w.clouds = Array.from({ length: 7 }, (_, i) => { const c = joint(scene, -170 + i * 58, 74 + (i * 37) % 46, -260); for (const [x, y, s] of [[0, 0, 1], [-9, -2, 0.7], [9, -2, 0.75]]) { const m = new THREE.Mesh(nat ? soft : cube, glow(0xffffff)); m.scale.set(18 * s, 9 * s, 6); m.position.set(x, y, 0); c.add(m); } return c; });
    // mål
    const G = w.goal = joint(scene, 0, 0, 0), stand = mesh(); for (const s of [-1, 1]) { if (nat) { stand.put(tube, s * 3.9, 2.4, 0, 0.24, 4.8, 0.24, 0x8a5f42); stand.put(lump, s * 3.9, 4.9, 0, 0.7, 0.6, 0.6, 0x6fb54c); } else for (let k = 0; k < 5; k++) stand.box(s * 4, k + 0.5, 0, 1, 1, 1, k % 2 ? 0xffd84a : 0x3f6fd8); } for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) stand.quad(-3.5 + i * 0.5, 0.04, 0.5 - j * 0.5, 0.5, 0, 0, 0, 0, -0.5, (i + j) % 2 ? 0xffffff : 0x231a3d, 0);
    const gm = new THREE.Mesh(stand.done(), w.material); gm.frustumCulled = false; G.add(gm); const c = document.createElement('canvas'); c.width = 512; c.height = 96; const q = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const paint = () => { q.fillStyle = '#ffd23f'; q.fillRect(0, 0, 512, 96); q.fillStyle = '#231a3d'; q.font = '700 84px "Pixelify Sans",Arial,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('MÅL', 256, 52); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { q.fillRect(i * 24, j * 24, 24, 24); q.fillRect(368 + i * 24, j * 24, 24, 24); } tex.needsUpdate = true; }; w.paint = paint; paint();
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.42), bent(new THREE.MeshBasicMaterial({ map: tex }))); sign.position.set(0, 4.3, 0.2); sign.frustumCulled = false; G.add(sign);
    w.hero = hero(scene, nat); w.shade = new THREE.Mesh(new THREE.CircleGeometry(0.62, nat ? 16 : 4, Math.PI / 4).rotateX(-Math.PI / 2), flat(0x1d1533, { transparent: true, opacity: 0.32, depthWrite: false })); scene.add(w.shade); w.hero.root.traverse(o => { o.frustumCulled = false; });
    const T = THINGS[name]; w.things = { jump: T.jump.map(make), one: T.one.map(make), two: make(T.two) }; w.pool = [];
    const inst = (geo, m, n) => { const i = new THREE.InstancedMesh(geo, m, n); i.frustumCulled = false; scene.add(i); return i; };
    w.prizes = inst(make(PRIZE[name]), bent(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: nat ? 0x40080c : 0x0c5060 })), 48); w.parts = inst(nat ? bean : cube, new THREE.MeshLambertMaterial(), 130); for (let i = 0; i < 130; i++) w.parts.setColorAt(i, C.set(0xffffff)); w.bits = Array.from({ length: 130 }, () => ({ life: 0, p: V(), v: V(), s: 0 })); w.bi = 0;
    w.airMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }); w.air = inst(cube, w.airMat, 46); w.motes = Array.from({ length: 46 }, () => ({ x: (r() - 0.5) * 24, y: r() * 8, z: -r() * 40, p: r() * 9, s: 0.04 + r() * 0.05 }));
    return w;
  }
  const PO = new THREE.Object3D(), OFF = new THREE.Matrix4().makeScale(0, 0, 0), PC = new THREE.Color(), c1 = new THREE.Color(), c2 = new THREE.Color();
  function burst(x, y, z, cols, n, power = 4) { for (let i = 0; i < n; i++) { const q = W.bits[W.bi]; q.life = 0.5 + Math.random() * 0.6; q.s = 0.06 + Math.random() * 0.1; q.p.set(x + (Math.random() - 0.5) * 0.4, y, z); q.v.set((Math.random() - 0.5) * power * 1.5, Math.random() * power, (Math.random() - 0.3) * power); W.parts.setColorAt(W.bi, PC.set(cols[Math.random() * cols.length | 0])); W.bi = (W.bi + 1) % 130; } W.parts.instanceColor.needsUpdate = true; }

  // ---------- loppet ----------
  function layout() {
    for (const m of W.pool) W.scene.remove(m); W.pool = []; obs = []; items = []; const r = rng(level.id.length * 131 + 5), gap = (LEN - FIRST - 26) / (level.course.length - 1); let last = 0;
    const thing = (geo, x, d, turn = 0) => { const m = new THREE.Mesh(geo, W.material); m.frustumCulled = false; m.position.x = x; m.rotation.y = turn; m.visible = false; m.userData.d = d; W.scene.add(m); W.pool.push(m); return m; }, item = (lane, d, y = 0.95) => items.push({ x: lane * LANE, d, y, got: 0 });
    [...level.course].forEach((c, i) => { const d = FIRST + i * gap, p = clamp(Math.floor(i / (level.course.length / 3)), 0, 2), at = 'LMR'.indexOf(c), shut = 'lmr'.indexOf(c), one = l => thing(W.things.one[W.name === 'block' ? p : (r() * 3 | 0)], l * LANE, d, W.name === 'block' ? 0 : r() * 6);
      if (c === '.') { const to = last <= 0 ? 1 : -1; for (let k = 0; k < 3; k++) item(last, d - 5 + k * 1.7); for (let k = 0; k < 4; k++) item(to, d + 3 + k * 1.7); last = to; return; }
      if (c === 'J') { thing(W.things.jump[W.name === 'block' ? [0, 1, 2][p] : i % 3], 0, d); obs.push({ d, jump: true, shut: [] }); for (let k = -2; k <= 2; k++) item(last, d + k * 1.35, 0.95 + Math.cos(k * 0.62) * 1.15); return; }
      const list = at >= 0 ? [-1, 0, 1].filter(l => l !== at - 1) : [shut - 1]; obs.push({ d, shut: list });
      if (list.length === 2 && list[1] - list[0] === 1 && (i % 2 || W.name === 'block')) thing(W.things.two, (list[0] + list[1]) / 2 * LANE, d, W.name === 'natur' && list[0] === 0 ? Math.PI : 0); else list.forEach(one);
      const free = at >= 0 ? at - 1 : shut === 1 ? (r() < 0.5 ? -1 : 1) : 0; for (let k = -2; k <= 3; k++) item(free, d + k * 1.6); last = free; });
    S.tries = items.length;
  }
  const set = s => { S.state = s; S.st = 0; }, hint = (k, eta = null) => { S.eta = eta; if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  function clear() { Object.assign(S, { t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, combo: 0, best: 0, x: 0, d: 0, v: 0, pace: 0, lane: 0, jumpT: 9, air: AIR, trip: 9, time: 0 }); input.x = 0; input.duck = false; tracked = false; moves.reset(); lazy = 0; asked = -99; part = 0; run = 0; if (W) W.hero.turn = Math.PI; }
  // Bakgrunden i menyn: Kubbe joggar genom skogen.
  function show() { level = SPRING[0]; W = world(level.world); S.phase = 'idle'; clear(); layout(); S.d = 60; S.v = 3; set('show'); W.goal.visible = false; }
  function start(lv) {
    level = lv; W = world(lv.world); W.paint(); clear(); layout(); S.phase = 'play'; W.goal.visible = true;
    ui.time(null); ui.dots([], 0); ui.score(0, 0); ui.boss(0.01, 'Till målet'); hint(null); ui.begin(); ui.banner(...lv.intro); sfx.play('wave'); set('intro');
  }
  function end() { S.phase = 'won'; hint(null); ui.boss(0); ui.end(true, S, level); }
  const points = n => { S.score += n * (1 + Math.min(4, S.combo / 5 | 0)); ui.score(S.score, S.combo); };
  // Ett hopp som kommer lite tidigt svävar längre, så att det räcker över hindret.
  function jump() { if (S.jumpT < S.air || S.phase !== 'play' || S.state !== 'run') return; const q = obs.find(o => !o.done && o.jump), eta = q ? (q.d - S.d) / Math.max(1, S.v) : 9; S.jumpT = 0; S.air = eta < 1.35 ? clamp(eta + 0.28, AIR, 1.55) : AIR; sfx.play('jump'); burst(S.x, 0.15, 0.2, [0xf4e6cc], 6, 1.6); }
  function trip(o) { o.done = true; S.trip = 0; S.hurt++; S.combo = 0; S.v = 1.2; shake = 0.35; ui.score(S.score, 0); ui.pop(['OJ!', 'HOPPSAN!', 'UPP IGEN!'][S.hurt % 3]); sfx.play('tackle'); burst(S.x, 0.8, -0.6, [0xf4e6cc, 0xffffff], 14, 3); }

  function racing(dt) {
    S.time += dt; S.pace = tracked ? S.pace : input.duck ? 0 : 1; if (!tracked) S.lane = Math.sign(Math.round(input.x));
    const want = S.trip < 0.7 ? 1.4 : SLOW + (FAST - SLOW) * S.pace; S.v += clamp(want - S.v, -dt * 6, dt * (S.trip < 1.6 ? 9 : 4.5)); S.d += S.v * dt;
    // hinder
    let next = null;
    for (const o of obs) { if (o.done) continue; const past = S.d - o.d; if (past > -0.35) { const ok = o.jump ? S.jumpT < S.air + 0.1 : !o.shut.some(l => Math.abs(S.x - l * LANE) < 0.95); if (ok) { o.done = true; S.hits++; S.combo++; S.best = Math.max(S.best, S.combo); points(10); if (o.jump) ui.pop(['SNYGGT HOPP!', 'HÖGT!', 'VILKET HOPP!'][S.hits % 3]); else if (o.warned) ui.pop('SMIDIGT!'); sfx.play('dodge'); } else if (past > 0.3) trip(o); } if (!o.done && !next) next = o; }
    // saker att samla
    for (const q of items) { if (q.got || Math.abs(q.d - S.d) > 0.75) continue; const y = 0.9 + (S.jumpT < S.air ? Math.sin(S.jumpT / S.air * Math.PI) * 1.5 : 0); if (Math.abs(q.x - S.x) < 0.95 && Math.abs(q.y - y) < 1.15) { q.got = 1; S.goals++; run = clock - gotAt < 1 ? Math.min(7, run + 1) : 0; gotAt = clock; points(5); sfx.play('pick' + run); burst(q.x, q.y, -0.2, W.name === 'natur' ? [0xf0303f, 0xffe08a] : [0x5ff0ff, 0xffffff], 5, 2.4); } }
    // vad spelaren ska göra nu
    const eta = next ? (next.d - S.d) / Math.max(SLOW, S.v) : 99, bad = next && next.shut.includes(S.lane); let k = null;
    if (next && next.jump) { if (eta < 1.05 && S.jumpT >= S.air) k = 'jump'; } else if (bad && eta < 2.9) { next.warned = true; const free = [-1, 0, 1].filter(l => !next.shut.includes(l)); k = free.length === 2 && S.lane === 0 ? 'side' : free.sort((a, b) => Math.abs(a - S.lane) - Math.abs(b - S.lane))[0] < S.lane ? 'left' : 'right'; }
    lazy = S.pace < 0.25 ? lazy + dt : 0; if (!k && eta > 1.2 && lazy > 1.6 && (S.t - asked > 25 || S.t - asked < 2.2)) { if (S.t - asked > 25) asked = S.t; k = 'run'; } // en påminnelse då och då, utan tjat
    hint(k, eta);
    const p = Math.min(2, Math.floor((S.d - CH / 2) / (CH * PART))); if (p > part) { part = p; ui.banner(level.parts[p], p === 2 ? 'Sista biten' : 'Bra sprunget'); sfx.play('wave'); }
    ui.boss(clamp(S.d / LEN, 0.01, 1));
    if (S.d >= LEN) { set('goal'); hint(null); ui.boss(0); S.score += Math.max(0, Math.round(150 - S.time)) * 2; ui.score(S.score, 0); ui.banner('I MÅL!', `${S.goals} av ${S.tries} ${level.things}`); sfx.play('cheer'); for (const x of [-2.4, 0, 2.4]) burst(x, 3.2, -1, [0xffd23f, 0xff6f91, 0x6fb8f0, 0x9df5a8, 0xffffff], 40, 6); }
  }

  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.trip += dt; const up = S.jumpT < S.air; S.jumpT += dt; if (up && S.jumpT >= S.air && S.phase === 'play') { sfx.play('land'); burst(S.x, 0.1, 0.1, [0xf4e6cc], 6, 1.8); }
    if (S.phase === 'idle') { S.d += S.v * dt; if (S.d > LEN - 160) S.d = 60; S.lane = Math.round(Math.sin(clock * 0.35)); const q = obs.find(o => o.d > S.d - 0.5); if (q) { if (q.jump && q.d - S.d < 1.3 && !up) { S.jumpT = 0; S.air = 1; } if (!q.jump && q.d - S.d < 7) S.lane = [-1, 0, 1].find(l => !q.shut.includes(l)); } }
    else if (S.state === 'intro') { if (S.st > 2.4) { set('run'); sfx.play('whistle'); asked = S.t - 22; } }
    else if (S.state === 'run') racing(dt);
    else if (S.state === 'goal') { S.v += (0 - S.v) * Math.min(1, dt * 2.6); S.d += S.v * dt; S.lane = 0; if (S.st > 2.6 && S.phase === 'play') end(); }
    const gx = S.lane * LANE; S.x += (gx - S.x) * Math.min(1, dt * 8.5);
    if (S.phase === 'play' && S.v > 1 && S.jumpT > S.air && Math.floor(phase / Math.PI) !== stepAt) { stepAt = Math.floor(phase / Math.PI); sfx.play('foot'); if (S.v > 5.5) burst(S.x, 0.08, 0.35, [W.K[clamp(part, 0, 2)].path[2]], 2, 1.2); }
    pose(dt); scenery(dt); view(dt);
  }
  function scenery(dt) {
    // Delen man är i avgör himmel och dis. Bytet sker mjukt längs övergångsbiten.
    const at = clamp((S.d + 12) / (CH * PART), 0, 2.999), i = Math.floor(at), u = i < 1 && at < 1 ? 0 : clamp((at - i) * PART, 0, 1), A = W.K[Math.max(0, i - 1)], B = W.K[i], w = i ? ease(u) : 1, blend = (a, b) => c1.set(a).lerp(c2.set(b), w);
    W.tint.top.value.copy(blend(A.sky[0], B.sky[0])); W.tint.low.value.copy(blend(A.sky[1], B.sky[1])); W.scene.fog.color.copy(blend(A.fog, B.fog)); W.farMat.color.copy(blend(A.far, B.far)); W.airMat.color.copy(blend(A.air, B.air)); W.hemi.color.set(0xffffff);
    BEND.value.x = Math.sin(S.d * 0.011) * 0.0011;
    const c0 = Math.floor((S.d - 9) / CH); W.chunks.forEach((m, n) => { const k = c0 + n, g = W.kind(Math.max(0, k)); if (m.geometry !== g) m.geometry = g; m.position.z = S.d - k * CH; });
    for (const m of W.pool) { const z = S.d - m.userData.d; m.visible = z < 9 && z > -115; m.position.z = z; } W.goal.position.z = S.d - LEN; W.goal.visible = S.phase !== 'idle' && LEN - S.d < 120;
    let n = 0; for (const q of items) { const z = S.d - q.d; if (q.got || z > 5 || z < -75 || n >= 48) continue; PO.position.set(q.x, q.y + Math.sin(clock * 3 + q.d) * 0.08, z); PO.rotation.set(0, clock * 2.4 + q.d * 0.3, 0); PO.scale.setScalar(1.15); PO.updateMatrix(); W.prizes.setMatrixAt(n++, PO.matrix); } W.prizes.count = n; W.prizes.instanceMatrix.needsUpdate = true;
    W.bits.forEach((q, k) => { if (q.life > 0) { q.life -= dt; q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); q.p.z += S.v * dt; if (q.p.y < 0.06) { q.p.y = 0.06; q.v.y *= -0.3; } PO.position.copy(q.p); PO.rotation.set(q.life * 6, q.life * 4, 0); PO.scale.setScalar(q.s * Math.min(1, Math.max(0, q.life) * 4)); PO.updateMatrix(); W.parts.setMatrixAt(k, PO.matrix); } else W.parts.setMatrixAt(k, OFF); }); W.parts.instanceMatrix.needsUpdate = true;
    const snow = at >= 2; W.motes.forEach((q, k) => { q.y += dt * (snow ? -1.1 : 0.12); q.z += S.v * dt; if (q.y < 0) q.y += 8; if (q.y > 8) q.y -= 8; if (q.z > 5) q.z -= 45; PO.position.set(q.x + Math.sin(clock * 0.8 + q.p) * 0.9, q.y + Math.sin(clock * 1.7 + q.p) * 0.2, q.z); PO.rotation.set(clock + q.p, clock, 0); PO.scale.setScalar(q.s); PO.updateMatrix(); W.air.setMatrixAt(k, PO.matrix); }); W.air.instanceMatrix.needsUpdate = true;
    W.clouds.forEach(c => { c.position.x += dt * 1.2; if (c.position.x > 230) c.position.x -= 440; }); W.far.position.x = -BEND.value.x * 9000;
  }
  let push = 0;
  function view(dt) {
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), low = S.state === 'goal' ? ease((S.st - 0.4) / 1.2) : 0; push += ((S.phase === 'play' ? S.v / FAST : 0.4) - push) * Math.min(1, dt * 2); const fov = (asp < 1 ? 78 : 56) + push * 7;
    if (camera.aspect !== asp || Math.abs(camera.fov - fov) > 0.05) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    shake = Math.max(0, shake - dt); const j = () => (Math.random() - 0.5) * shake * 0.4, fly = S.jumpT < S.air ? Math.sin(S.jumpT / S.air * Math.PI) : 0;
    camera.position.set(S.x * 0.6 + j(), 3.5 + fly * 0.5 - low * 1.3 + j(), 6.6 - low * 1.6); camera.lookAt(S.x * 0.78, 1.25 + fly * 0.35 + low * 0.3, -5 + low * 3);
  }
  // Kameran: pace och fil från springmoves.js, hoppet kommer från moves.js via jump().
  function track(lm, aspect, t) { tracked = true; const m = moves.update(lm, aspect, t, S.state === 'intro'); if (S.state === 'run') { S.pace = m.pace; S.lane = m.lane; } return null; }
  return { S, input, start, show, step, track, jump, strike: () => false, render: () => renderer.render(W.scene, camera), stop: () => { if (W) { S.phase = 'idle'; hint(null); ui.boss(0); } }, K: () => level.sport, play: () => level.play, obs: () => obs, info: () => renderer.info.render };
}
