// Pingis. Egen källarlokal och egna figurer av samma klossar som resten. Samma gränssnitt som tennis.js och basket.js.
// Tre spelsätt: match (först till sju mot Pingla), zones (träffa det lysande fältet) och wall (bollen studsar mot ett uppfällt bord).
import { createStroke } from './pingismoves.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const POINTS = 7, FULL = 60, FOE = 'PINGLA';
export const PINGIS = [
  { id: 'p_match', name: 'Match', desc: 'Först till sju mot Pingla', play: 'match', points: POINTS, intro: ['MATCH', 'Först till sju, slå ett kort slag när ringen stängs'], stars: (S, won) => won ? (S.lost <= 3 ? 3 : 2) : S.goals >= 3 ? 1 : 0, sum: S => `du ${S.goals > S.lost ? 'vann' : 'förlorade'} med ${S.goals}–${S.lost}` },
  { id: 'p_prick', name: 'Prickpingis', desc: 'Träffa det lysande fältet', play: 'zones', time: 60, intro: ['PRICKPINGIS', 'Flytta racketen mot det gula fältet och slå'], stars: S => three(S.goals, 4, 11, 18), sum: S => `${S.goals} träffar på ${S.tries} bollar` },
  { id: 'p_vagg', name: 'Studsväggen', desc: 'Håll bollen igång, tre liv', play: 'wall', lives: 3, intro: ['STUDSVÄGGEN', 'Bollen kommer tillbaka fortare och fortare'], stars: S => three(S.goals, 4, 10, 25), sum: S => S.goals >= FULL ? `alla ${FULL} träffar` : `${S.goals} träffar i väggen` },
].map(l => ({ ...l, kind: 'Pingis', sport: 'pingis', strike: 'swing' }));

// Sekunder före och efter att bollen är framme. Ett tidigt slag möter bollen direkt, så att träffen känns i handen (meet).
// Efter ett för tidigt slag får man ett försök till på samma boll, men då är fönstret mindre (early2, late2). Den som viftar hela tiden är låst och träffar bara med tur (luck, lucky).
export const TIMING = { early: 0.55, late: 0.27, early2: 0.3, late2: 0.18, meet: 0.09, after: 0.42, same: 0.42, lock: 1.5, luck: 0.14, lead: 0.14, cue: 0.6 };
const US = 0x2fa88a, THEM = 0xd45d9a, DARK = 0x231a3d, GOLD = 0xffd23f, BALL = 0xffb52e, SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c], CROWD = [0xf0743e, 0xffd23f, 0x8f7cf0, 0x2fa88a, 0xf6e7d0];
const TOP = 1, HALF = 1.6, NET = -2.7, FAR = -5.4, HIT = { z: 0.25, y: 1.5 }, OPP = -6, WALL = NET - 0.05, LANE = { x: 1.05, z: -4.15, w: 0.96, d: 1.5 }, R = 0.12;

export function createPingis(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow, shadow } = kit;
  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.05, 120), stroke = createStroke();
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, lost: 0, tries: 0, hits: 0, hurt: 0, hearts: 3, combo: 0, best: 0, x: 0, jumpT: 9, hint: null, eta: null, res: [], hand: 'right', aim: 0 };
  const input = { x: 0, hands: null }; let A, level, fly = null, clock = 0, trail = [], crowdUp = 0, lastSec = 0, swingT = 9, lastSwing = -9, lastHit = -9, cam = false;
  const is = p => level?.play === p, set = s => { S.state = s; S.st = 0; S.gap = 0.2 + Math.random() * 0.6; };

  // ---------- figurer ----------
  function bat(p, face) { const g = joint(p, 0, 0, 0), wood = mat(0xd99a5b), front = mat(face), back = mat(DARK); for (const [w, h] of [[0.6, 0.36], [0.5, 0.5], [0.36, 0.6]]) { box(g, w, h, 0.05, 0, 0.42, 0.03, front); box(g, w, h, 0.05, 0, 0.42, -0.03, back); } box(g, 0.2, 0.12, 0.11, 0, 0.12, 0, wood); box(g, 0.13, 0.3, 0.12, 0, -0.04, 0, wood); return g; }
  function person(parent) { // Pingla: rosa tröja, två tofsar och pannband
    const root = joint(parent, 0, 0, 0); root.scale.setScalar(1.22); const t = joint(root, 0, 0.8, 0), shirt = mat(THEM), skin = mat(SKIN[1]), hair = mat(0x6b2d2a), white = mat(0xffffff), f = { root, torso: t, phase: 0 };
    for (const s of [-1, 1]) { box(root, 0.3, 0.4, 0.32, s * 0.19, 0.62, 0, mat(0x3a56b8)); box(root, 0.2, 0.34, 0.22, s * 0.19, 0.3, 0, skin); box(root, 0.26, 0.16, 0.42, s * 0.19, 0.08, 0.05, white); }
    box(t, 0.7, 0.76, 0.42, 0, 0.36, 0, shirt); box(t, 0.72, 0.1, 0.44, 0, 0.3, 0, white); const h = f.head = joint(t, 0, 0.76, 0); box(h, 0.52, 0.48, 0.48, 0, 0.26, 0, skin); for (const s of [-1, 1]) { box(h, 0.09, 0.13, 0.03, s * 0.12, 0.28, 0.25, glow(DARK)); box(h, 0.1, 0.05, 0.03, s * 0.18, 0.15, 0.25, glow(0xf08a8a)); box(h, 0.2, 0.2, 0.2, s * 0.36, 0.48, -0.04, hair); box(h, 0.12, 0.08, 0.12, s * 0.28, 0.44, -0.04, mat(GOLD)); }
    box(h, 0.2, 0.05, 0.03, 0, 0.1, 0.25, glow(DARK)); box(h, 0.56, 0.14, 0.54, 0, 0.54, -0.01, hair); box(h, 0.56, 0.36, 0.14, 0, 0.32, -0.21, hair); box(h, 0.55, 0.08, 0.53, 0, 0.44, 0.01, mat(GOLD));
    f.arms = [-1, 1].map(s => { const a = joint(t, s * 0.44, 0.64, 0); box(a, 0.22, 0.24, 0.24, 0, -0.08, 0, shirt); box(a, 0.17, 0.34, 0.18, 0, -0.34, 0, skin); box(a, 0.2, 0.16, 0.22, 0, -0.56, 0, skin); return a; });
    const b = bat(f.arms[1], 0xf0743e); b.position.set(0, -0.6, 0.06); b.rotation.x = Math.PI * 0.8; shadow(root, 1.2); return f;
  }

  // ---------- lokalen ----------
  function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.g = g; return t; }
  const ringOf = (r0, r1, c, o = 1, top = true) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, 8, 1, Math.PI / 8), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthTest: !top, depthWrite: false, fog: false }));
  function hall() {
    if (A) return; const scene = new THREE.Scene(), a = A = { scene, crowd: [] }, r = rng(47), back = -11.5;
    scene.background = new THREE.Color(0x2b2350); scene.fog = new THREE.Fog(0x2b2350, 16, 42); scene.add(new THREE.HemisphereLight(0xfff0dc, 0x7a6aa8, 2)); const sun = new THREE.DirectionalLight(0xfff4e0, 1.7); sun.position.set(-3, 10, 6); scene.add(sun);
    const floorTex = paint(160, 144, g => { for (let y = 0; y < 144; y += 8) for (let x = 0; x < 160; x += 8) { g.fillStyle = ['#8d4a52', '#96505a', '#874550'][r() * 3 | 0]; g.fillRect(x, y, 8, 8); } g.fillStyle = '#c9646a'; g.fillRect(40, 26, 80, 104); g.fillStyle = '#d9787c'; g.fillRect(43, 29, 74, 98); });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 18).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: floorTex })); floor.position.z = -4; scene.add(floor);
    // tegelväggar, fönster och ljusslinga
    const brick = paint(160, 64, g => { g.fillStyle = '#3f3570'; g.fillRect(0, 0, 160, 64); for (let y = 0; y < 64; y += 4) for (let x = -(y % 8); x < 160; x += 8) { g.fillStyle = ['#574a92', '#5f529c', '#50448a', '#665aa6'][r() * 4 | 0]; g.fillRect(x, y, 7, 3); } }), bm = new THREE.MeshLambertMaterial({ map: brick });
    const w0 = new THREE.Mesh(new THREE.PlaneGeometry(20, 8), bm); w0.position.set(0, 4, back); scene.add(w0); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), bm); w.position.set(s * 9.2, 4, -4); w.rotation.y = -s * Math.PI / 2; scene.add(w); }
    for (const x of [-6.6, 6.6]) { box(scene, 2.3, 1.5, 0.1, x, 5.3, back + 0.06, mat(0xd99a5b)); box(scene, 2, 1.2, 0.1, x, 5.3, back + 0.1, glow(0x8fd0f2)); box(scene, 0.1, 1.2, 0.1, x, 5.3, back + 0.14, mat(0xd99a5b)); }
    for (let i = 0; i < 17; i++) { const u = i / 16, x = -8.6 + u * 17.2; box(scene, 0.16, 0.2, 0.16, x, 6.9 - Math.abs(Math.sin(u * Math.PI * 4)) * 0.5, back + 0.6, glow(CROWD[i % 5])); }
    // publiken sitter på träläktare
    const seats = [], fans = [[], [], []]; for (let k = 0; k < 3; k++) { const y = 0.3 + k * 0.55; seats.push([0, y, back + 2.6 - k * 0.9, 15, 0.6, 0.9, k % 2 ? 0xb9814c : 0xc78f58]); for (let i = 0; i < 13; i++) if (r() < 0.85) fans[(i + k) % 3].push([-6.9 + i * 1.12 + r() * 0.3, y + 0.62, back + 2.6 - k * 0.9]); for (const s of [-1, 1]) { seats.push([s * (5.6 + k * 0.9), y, -4.2, 0.9, 0.6, 7.5, k % 2 ? 0xb9814c : 0xc78f58]); for (let i = 0; i < 7; i++) if (r() < 0.8) fans[(i + k) % 3].push([s * (5.6 + k * 0.9), y + 0.62, -7.4 + i * 1.08]); } }
    const M = new THREE.Matrix4(), C = new THREE.Color(), inst = (n, into, m = new THREE.MeshLambertMaterial()) => { const q = new THREE.InstancedMesh(cube, m, n); q.frustumCulled = false; into.add(q); return q; };
    const sm = inst(seats.length, scene); seats.forEach((q, i) => { sm.setMatrixAt(i, M.makeScale(q[3], q[4], q[5]).setPosition(q[0], q[1], q[2])); sm.setColorAt(i, C.set(q[6])); });
    fans.forEach(F => { const g = new THREE.Group(); scene.add(g); a.crowd.push(g); const m = inst(F.length * 3, g); F.forEach((q, i) => { const put = (k, w, h, y, c) => { m.setMatrixAt(i * 3 + k, M.makeScale(w, h, w * 0.85).setPosition(q[0], q[1] + y, q[2])); m.setColorAt(i * 3 + k, C.set(c)); }; put(0, 0.56, 0.6, 0, CROWD[r() * 5 | 0]); put(1, 0.38, 0.38, 0.48, SKIN[r() * 3 | 0]); put(2, 0.42, 0.14, 0.7, [0x5b3f56, 0x8a5a34, 0x2d2550, 0xd9a24a][r() * 4 | 0]); }); });
    // resultattavlan
    a.board = paint(256, 64, () => {}); box(scene, 5.3, 1.5, 0.2, 0, 4.75, back + 0.3, mat(0xd99a5b)); const bd = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.25), new THREE.MeshBasicMaterial({ map: a.board, fog: false })); bd.position.set(0, 4.75, back + 0.42); scene.add(bd);
    // bordet: två halvor, den bortre kan fällas upp
    const top = mat(0x2456a8), line = glow(0xf8fbff), steel = mat(DARK), half = (p, z0) => { const g = joint(p, 0, 0, z0); box(g, HALF * 2, 0.12, 2.7, 0, -0.06, -1.35, top); for (const s of [-1, 1]) box(g, 0.07, 0.01, 2.7, s * (HALF - 0.035), 0.005, -1.35, line); box(g, 0.035, 0.01, 2.7, 0, 0.005, -1.35, line); return g; };
    const n = half(scene, 0); n.position.y = TOP; box(n, HALF * 2, 0.01, 0.07, 0, 0.005, -0.035, line); a.far = half(scene, NET); a.far.position.y = TOP; box(a.far, HALF * 2, 0.01, 0.07, 0, 0.005, -2.665, line);
    for (const z of [-0.5, -4.9]) for (const s of [-1, 1]) box(scene, 0.12, TOP - 0.1, 0.12, s * 1.25, (TOP - 0.1) / 2, z, steel); const sh = shadow(scene, 3.4); sh.position.set(0, 0.02, NET); sh.scale.z *= 1.7;
    const nt = paint(16, 16, g => { g.fillStyle = '#ffffff'; for (let i = 0; i < 16; i += 4) { g.fillRect(0, i, 16, 1); g.fillRect(i, 0, 1, 16); } }); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(12, 1); a.net = joint(scene, 0, TOP, NET); const nm = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.3), new THREE.MeshBasicMaterial({ map: nt, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.65 })); nm.position.y = 0.15; a.net.add(nm); box(a.net, 3.5, 0.05, 0.04, 0, 0.31, 0, line); for (const s of [-1, 1]) box(a.net, 0.07, 0.4, 0.07, s * 1.76, 0.14, 0, steel);
    a.opp = person(scene);
    // bollkastaren: en röd låda med rör
    a.gun = joint(scene, 0, 0, OPP + 0.1); box(a.gun, 0.8, 1.2, 0.7, 0, 0.6, 0, mat(0xe8503f)); box(a.gun, 0.84, 0.12, 0.74, 0, 1, 0, mat(GOLD)); a.tube = joint(a.gun, 0, 1.42, 0); box(a.tube, 0.36, 0.36, 0.7, 0, 0, 0.1, steel); box(a.tube, 0.44, 0.44, 0.12, 0, 0, 0.42, mat(GOLD)); for (const s of [-1, 1]) box(a.gun, 0.14, 0.16, 0.04, s * 0.18, 0.75, 0.36, glow(0xffffff));
    // spelarens racket med hand och ärm
    a.me = joint(scene, 0.5, 1.4, HIT.z); a.wrist = joint(a.me, 0, 0, 0); a.me.scale.setScalar(0.82); bat(a.wrist, 0xe8503f); box(a.wrist, 0.24, 0.2, 0.24, 0, -0.08, 0, mat(SKIN[0])); box(a.wrist, 0.2, 0.26, 0.2, 0, -0.28, 0.08, mat(SKIN[0])); box(a.wrist, 0.27, 0.3, 0.27, 0, -0.52, 0.18, mat(US)); box(a.wrist, 0.28, 0.06, 0.28, 0, -0.38, 0.13, mat(0xffffff));
    const b = a.ball = joint(scene, 0, 1.3, NET), q = R * 2, m = a.skin = glow(BALL).clone(); a.spin = joint(b, 0, 0, 0); for (const s of [[1, 0.7, 0.7], [0.7, 1, 0.7], [0.7, 0.7, 1]]) box(a.spin, ...s.map(v => v * q), 0, 0, 0, m); box(a.spin, q * 1.03, q * 0.14, q * 0.5, 0, 0, 0, glow(0xffffff)); a.drop = shadow(scene, 0.42);
    a.tail = Array.from({ length: 6 }, (_, i) => box(scene, 0.15 - i * 0.02, 0.15 - i * 0.02, 0.15 - i * 0.02, 0, -5, 0, new THREE.MeshBasicMaterial({ color: BALL, transparent: true, opacity: 0.5 - i * 0.07, depthWrite: false }))); a.past = [];
    a.ring = new THREE.Group(); scene.add(a.ring); a.mark = ringOf(0.24, 0.32, 0x9df5a8); a.close = ringOf(0.92, 1, 0xffffff, 0.95); a.ring.add(a.mark, a.close); a.ring.renderOrder = 5;
    a.sight = new THREE.Group(); scene.add(a.sight); a.sight.add(ringOf(0.27, 0.37, 0xffffff, 1, false), ringOf(0, 0.1, 0xffffff, 1, false)); a.sight.rotation.x = -Math.PI / 2;
    // fälten på bortre halvan, med ett torn av muggar på det som lyser
    a.zones = [-1, 0, 1].map(i => { const g = joint(scene, i * LANE.x, TOP + 0.015, LANE.z), zm = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9, depthWrite: false }); g.add(new THREE.Mesh(new THREE.PlaneGeometry(LANE.w, LANE.d).rotateX(-Math.PI / 2), zm)); const c = joint(g, 0, 0, -0.35), cm = glow(GOLD).clone(); for (const [x, y] of [[-0.24, 0.14], [0.02, 0.14], [0.28, 0.14], [-0.11, 0.42], [0.15, 0.42], [0.02, 0.7]]) { box(c, 0.22, 0.24, 0.22, x, y, 0, cm); box(c, 0.23, 0.05, 0.23, x, y, 0, mat(0xffffff)); } return { g, m: zm, cups: c, cm }; });
    a.parts = inst(120, scene); a.pp = Array.from({ length: 120 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); for (let i = 0; i < 120; i++) a.parts.setColorAt(i, C.set(0xffffff)); a.pi = 0; a.bounce = 0;
  }
  const PC = new THREE.Color(), PO = new THREE.Object3D();
  function burst(x, y, z, cols, n, power = 3) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.4 + Math.random() * 0.6; q.s = 0.04 + Math.random() * 0.09; q.p.set(x, y, z); q.v.set((Math.random() - 0.5) * power * 1.6, Math.random() * power, (Math.random() - 0.4) * power); A.parts.setColorAt(A.pi, PC.set(cols[Math.random() * cols.length | 0])); A.pi = (A.pi + 1) % 120; } A.parts.instanceColor.needsUpdate = true; }
  function board() {
    const g = A.board.g, idle = S.phase === 'idle', T = (s, x, c, px = 34) => { g.font = `700 ${px}px Pix, monospace`; g.fillStyle = c; g.fillText(s, x, 34); }; g.fillStyle = '#231a3d'; g.fillRect(0, 0, 256, 64); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (idle) T('PINGIS', 128, '#ffd23f', 48); else if (is('match')) { T('DU', 30, '#9df5a8', 30); T(`${S.goals}–${S.lost}`, 104, '#ffffff', 48); T(FOE, 202, '#ff9ac6', 24); } else T(`${S.goals} ${S.goals === 1 ? 'TRÄFF' : 'TRÄFFAR'}`, 128, '#ffd23f', 44); A.board.needsUpdate = true;
  }

  // ---------- gemensamt ----------
  function place() {
    const idle = S.phase === 'idle', w = is('wall') && !idle, z = is('zones') && !idle; A.net.visible = !w; A.far.rotation.x = w ? Math.PI / 2 : 0; A.far.position.z = w ? NET - 0.02 : NET; A.opp.root.visible = idle || is('match'); A.gun.visible = z; A.me.visible = !idle; A.zones.forEach(q => { q.g.visible = z; }); A.ring.visible = A.sight.visible = false; A.ball.visible = A.drop.visible = idle; board();
  }
  function show() { hall(); S.phase = 'idle'; S.ox = 0; fly = null; A.past.length = 0; set('show'); place(); }
  const cheer = (label, pts) => { S.goals++; S.combo++; S.best = Math.max(S.best, S.combo); S.score += pts * (1 + Math.min(4, S.combo / 3 | 0)); ui.score(S.score, S.combo); if (label) ui.pop(label); board(); };
  const flop = label => { S.combo = 0; S.hurt++; ui.score(S.score, 0); ui.pop(label); };
  const hint = (k, eta = null) => { S.eta = eta; if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  const tally = () => ui.time(`${S.goals}–${S.lost}`), lives = () => ui.dots(Array.from({ length: level.lives }, (_, i) => i < S.hearts), level.lives);
  function end(won) { S.phase = won ? 'won' : 'lost'; S.endT = S.t; hint(null); A.ring.visible = A.sight.visible = false; ui.end(won, S, level); }
  function start(lv) {
    level = lv; hall(); stroke.reset(); cam = false; Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, lost: 0, tries: 0, hits: 0, hurt: 0, hearts: lv.lives ?? 3, combo: 0, best: 0, res: [], x: 0, jumpT: 9, rally: 0, ox: 0, oto: 0, ofrom: 0, odur: 1, oswing: 9, side: 1, last: 0, wild: 0, pend: false, tgt: null, hand: 'right', aim: 0, rx: 0.45, ry: 1.35, hx: 0.5, dur: 1 });
    input.x = 0; input.hands = null; trail = []; fly = null; lastSec = 0; swingT = 9; lastSwing = lastHit = -9; place();
    ui.boss(0); ui.time(lv.time ?? null); ui.score(0, 0); if (lv.lives) lives(); else ui.dots([], 0); if (is('match')) tally(); S.hint = null; ui.hint(null); ui.begin(); ui.banner(...lv.intro); sfx.play('whistle'); if (is('zones')) newZone(); set('intro');
  }

  // Bollens bana: delar [mål, andel av tiden, båge, ljud]. Efter sista delen fortsätter den rakt fram tills den stoppas.
  function send(parts, dur, done) { let a = A.ball.position.toArray(), t = 0; fly = { t: 0, dur, done, k: 0, segs: parts.map(([b, f, arc, snd = 'pong']) => { const q = { a, b: [...b], t0: t, t1: t + f * dur, arc, snd }; a = q.b; t = q.t1; return q; }) }; A.past.length = 0; A.ball.visible = A.drop.visible = true; }
  function moveBall(dt) {
    if (!fly) return; const f = fly, was = f.t; f.t += dt; const last = f.segs.length - 1, i = f.segs.findIndex(q => f.t < q.t1), q = f.segs[i < 0 ? last : i], u = (f.t - q.t0) / (q.t1 - q.t0), p = A.ball.position;
    if (u <= 1) p.set(lerp(q.a[0], q.b[0], u), lerp(q.a[1], q.b[1], u) + Math.sin(u * Math.PI) * q.arc, lerp(q.a[2], q.b[2], u));
    else { const o = f.t - q.t1, k = (S.state === 'in' ? 0.4 : 0.9) / (q.t1 - q.t0); p.set(q.b[0] + (q.b[0] - q.a[0]) * k * o, Math.max(R, q.b[1] - o * o * 5), q.b[2] + (q.b[2] - q.a[2]) * k * o); }
    while (f.k < last && f.t >= f.segs[f.k].t1) { sfx.play(f.segs[f.k].snd); A.bounce = 0.15; f.k++; }
    if (was < f.dur && f.t >= f.dur) f.done?.();
  }

  // ---------- racketen och siktet ----------
  // Handens läge räknas från där den brukar vila, så att höger och vänster hand siktar lika.
  function palm() { const s = S.hand === 'left' ? -1 : 1, h = cam ? input.hands?.[S.hand] : null; return { s, x: h ? clamp(h.x, -1.3, 1.3) : s * 0.42, y: h ? clamp(h.y, -1.1, 0.4) : -0.45 }; }
  function aimNow() { const h = palm(); return clamp(S.x + clamp(h.x - h.s * 0.38, -0.7, 0.7) * 0.7, -1.2, 1.2); }
  // Siktet tas från stunden före slaget, för handen flyttar sig i själva slaget.
  const before = () => (trail.find(q => clock - q[0] < 0.22) || trail.at(-1) || [0, S.aim])[1];
  const onLane = a => S.tgt && (S.tgt.lane ? a * S.tgt.lane > 0.28 : Math.abs(a) < 0.45), spot = a => is('zones') && onLane(a) ? S.tgt.lane * LANE.x : clamp(a, -1, 1) * 1.2;

  // ---------- bollen kommer: den söker sig alltid till spelaren, så det är tajmingen som avgör ----------
  function incoming(from, dur) {
    dur *= 0.93 + Math.random() * 0.14; S.side = S.last = Math.random() < 0.7 ? -Math.sign(S.last || -palm().s) : S.last || 1; S.pend = S.late = false; S.dur = dur; S.wild = Math.min(0.5, S.wild); S.same = false; S.lucky = !is('wall') && Math.random() < 0.3;
    A.ball.position.set(...from); S.hx = clamp(S.x * 0.7 + S.side * 0.5, -1.25, 1.25); const wall = is('wall'); send([[[lerp(from[0], S.hx, 0.7), TOP + R, -1], 0.6, wall ? 0.25 : 0.75], [[S.hx, HIT.y, HIT.z], 0.4, 0.22]], dur, null); set('in');
  }
  const span = () => Math.min(1, S.dur / 1.05); // går bollen fortare krymper fönstret lite
  function strike(o) {
    if (S.phase !== 'play' || S.pend) return false; if (o?.hand) S.hand = o.hand;
    const left = S.state === 'in' ? S.dur - fly.t : null, gap = clock - lastSwing;
    if (clock - lastHit < TIMING.after || !o?.hand && gap < 0.2) return false; // armen som går tillbaka efter en träff är inget nytt slag
    swingT = 0; S.sdir = Math.sign(o?.dx || 0) || -palm().s; sfx.play('swing');
    const same = S.wild >= 1 && gap < TIMING.same && !S.same; lastSwing = clock; // uppladdning och slag i ett svep räknas som ett, en gång per boll
    if (left === null) { if (S.state === 'miss' && S.st < 0.4 && !S.late && !S.wild) { S.late = true; ui.pop('FÖR SENT!'); } else S.wild += 0.5; return false; }
    const again = S.wild >= 1, early = (again ? TIMING.early2 : TIMING.early) * span(), late = again ? TIMING.late2 : TIMING.late;
    if (left > early || left < -late || S.wild >= TIMING.lock && (!S.lucky || left > TIMING.luck || left < -TIMING.luck / 2)) { if (left > 0) { if (same) S.same = true; else S.wild++; if (S.wild === 1 || !same && S.wild >= TIMING.lock && S.wild < TIMING.lock + 1) ui.pop(S.wild < TIMING.lock ? 'VÄNTA IN BOLLEN!' : 'ETT SLAG PER BOLL!'); } return false; }
    S.pend = true; S.at = before(); S.sw = left; S.q = 1 - clamp(Math.abs(left - 0.1) / 0.38, 0, 1); S.rate = Math.max(1, left / TIMING.meet); return true;
  }
  function contact() {
    S.pend = false; lastHit = clock; S.hits++; S.wild = 0; A.ring.visible = false; hint(null); sfx.play('ping'); const p = A.ball.position; S.hx = p.x; burst(p.x, p.y, p.z, [BALL, 0xffffff], S.q > 0.7 ? 16 : 8, 2.4); set('out');
    if (is('match')) toOpponent(); else if (is('zones')) toZone(); else toWall();
  }
  function approach() {
    const left = S.dur - fly.t, last = fly.segs[1], z = is('zones'); if (left > 0.12 && !S.pend) { S.hx = clamp(S.x * 0.7 + S.side * 0.5, -1.25, 1.25); last.b[0] = lerp(last.b[0], S.hx, 0.2); }
    const locked = S.wild >= TIMING.lock, ok = !z || onLane(S.aim), open = left < (S.wild >= 1 ? TIMING.early2 : TIMING.early * 0.8) * span(); A.ring.visible = !S.pend; A.ring.position.set(last.b[0], HIT.y, HIT.z); A.close.scale.setScalar(0.32 + Math.max(0, (left - TIMING.lead) / S.dur) * 0.8); A.mark.material.color.set(locked ? 0xff8fa3 : open ? GOLD : 0x9df5a8); A.close.material.color.set(locked ? 0xff8fa3 : 0xffffff);
    hint(z && !ok && left > 0.3 ? (S.tgt.lane * 0.6 < S.aim ? 'left' : 'right') : left < TIMING.cue && !S.pend && !locked && S.hits < 5 ? 'swing' : null, left);
    if (S.pend && left < 0.05) { contact(); return; }
    if (left < -TIMING.late && !S.pend) { hint(null); A.ring.visible = false; missed(S.wild >= TIMING.lock ? 'ETT SLAG PER BOLL!' : 'MISS!'); }
  }
  function missed(why) { S.tries++; S.rally = 0; flop(why); sfx.play('aww'); set('miss'); if (is('match')) { S.lost++; S.res.push(false); tally(); board(); S.opJoy = 1; } if (is('wall')) { S.hearts--; lives(); ui.hurt(); } }

  // ---------- match: Pingla blir bättre för varje poäng, men missar oftare ju längre duellen är ----------
  function toOpponent() {
    S.rally++; S.score += 2; ui.score(S.score, S.combo); const tx = spot(S.at) * 0.8 + (Math.random() - 0.5) * 0.5, away = Math.abs(tx - S.ox), lead = S.goals - S.lost;
    const p = 0.1 + (S.rally - 1) * 0.15 + Math.min(0.25, away * 0.16) + S.q * 0.14 - S.goals * 0.02 - clamp(lead, -3, 4) * 0.025, ok = Math.random() > p, dur = 0.86 - S.q * 0.12; if (S.q > 0.7) ui.pop('PERFEKT!');
    S.ofrom = S.ox; S.oto = ok ? tx : S.ox + clamp(tx - S.ox, -0.5, 0.5) * 0.5 - (away < 0.6 ? 0.6 * Math.sign(tx - S.ox || 1) : 0); S.odur = dur; S.oside = Math.sign(tx - S.ox) || 1;
    send([[[tx, TOP + R, -4.3], 0.74, 0.62], [[tx * 1.15, 1.5, OPP + 0.45], 0.26, 0.12]], dur, () => {
      if (ok) { sfx.play('ping'); S.oswing = 0; incoming([tx * 1.15, 1.5, OPP + 0.45], Math.max(1.02, 1.4 - S.goals * 0.03 - S.rally * 0.02)); return; }
      S.tries++; S.res.push(true); S.oswing = 0; cheer(['DIN POÄNG!', 'SNYGGT!', 'VILKET SLAG!'][S.goals % 3], 20); tally(); sfx.play('cheer'); crowdUp = 1.4; burst(tx, 1.2, FAR, [US, GOLD, 0xffffff], 36, 4); S.rally = 0; set('after'); });
  }

  // ---------- prickpingis: bollen går dit racketen pekar ----------
  function newZone() { let l; do { l = [-1, 1, -1, 1, 0][Math.random() * 5 | 0]; } while (S.tgt && l === S.tgt.lane); S.tgt = { lane: l, gold: S.goals % 5 === 4 }; }
  function toZone() {
    const ok = onLane(S.at), x = spot(S.at); send([[[x, TOP + R, LANE.z], 0.75, 0.6], [[x * 1.2, 1.6, FAR - 0.6], 0.25, 0.1]], 0.62, null); fly.land = () => {
      S.tries++; if (ok) { const g = S.tgt.gold; cheer(g ? 'GULD!' : ['PRICK!', 'TRÄFF!', 'MITT I!'][S.goals % 3], g ? 30 : 10); sfx.play(g ? 'gold' : 'pop'); crowdUp = 0.7; burst(x, 1.4, LANE.z - 0.3, [g ? 0xff7a3f : GOLD, 0xffffff, BALL], 30, 4); } else { flop('FEL FÄLT!'); sfx.play('low'); } newZone(); set('wait'); };
  }
  function clockTick(left) { const sec = Math.max(0, Math.ceil(left)); if (sec !== lastSec) { lastSec = sec; ui.time(Math.min(sec, level.time)); if (sec <= 5 && sec > 0) sfx.play('tick'); } }

  // ---------- studsväggen: fortare och fortare ----------
  const pace = () => Math.max(0.66, 1.3 * Math.pow(0.982, S.goals));
  function toWall() {
    const x = clamp(A.ball.position.x * 0.5 + S.at * 0.4, -1.2, 1.2), y = 1.75 + Math.random() * 0.6; send([[[x, y, WALL + R], 1, 0.15]], Math.max(0.28, 0.4 - S.goals * 0.003), () => { const n = S.goals + 1; S.tries++; cheer(n % 10 === 0 ? n + ' TRÄFFAR!' : S.q > 0.7 ? 'PERFEKT!' : null, S.q > 0.7 ? 3 : 2); sfx.play('pong'); if (n % 10 === 0) { sfx.play('cheer'); crowdUp = 1.4; } burst(x, y, WALL + 0.15, [0xffffff, GOLD], 10, 2.4); if (n >= FULL) { sfx.play('horn'); end(true); return; } incoming([x, y, WALL + R], pace()); });
  }

  function playing() {
    const z = is('zones'), left = z ? level.time + 2.2 - S.t : 1; if (z) { clockTick(left); if (left <= 0 && S.state !== 'out') { sfx.play('horn'); end(true); return; } }
    if (S.state === 'intro' && S.st > 2.2) set('wait');
    if (S.state === 'wait' && S.st > (z ? S.gap * 0.6 : S.gap + 0.15)) { if (z) { sfx.play('throw'); A.kick = 0.25; incoming([0, 1.45, OPP + 0.7], Math.max(1.05, 1.3 - S.tries * 0.008)); } else if (is('wall')) { sfx.play('throw'); incoming([0, 2.1, WALL + R], Math.max(1.05, pace())); } else { S.oswing = 0; sfx.play('ping'); incoming([S.ox + 0.35, 1.5, OPP + 0.5], Math.max(1.1, 1.45 - S.goals * 0.03)); } }
    if (S.state === 'in') approach();
    if (S.state === 'out' && z && fly?.land && fly.t >= fly.segs[0].t1) fly.land();
    if (S.state === 'miss' && S.st > (z ? 0.3 : 0.8) || S.state === 'after' && S.st > 0.95) { if (is('match') && (S.goals >= POINTS || S.lost >= POINTS)) { end(S.goals > S.lost); return; } if (is('wall') && S.hearts <= 0) { end(S.goals > 0); return; } if (S.state === 'miss' && z) newZone(); fly = null; A.ball.visible = A.drop.visible = false; set('wait'); }
  }
  function figures(dt) {
    const o = A.opp, x0 = S.ox || 0, k = 1 - Math.exp(-dt * 14); S.oswing = (S.oswing ?? 9) + dt; S.opJoy = Math.max(0, (S.opJoy || 0) - dt);
    if (S.phase === 'idle') { // Pingla övar på egen hand medan man väljer läge
      const u = (clock * 0.62) % 2, go = u < 1, v = go ? u : u - 1, far = Math.sin(clock * 0.5) * 0.8, p = A.ball.position, w = v < 0.66 ? v / 0.66 : (v - 0.66) / 0.34; p.x = lerp(go ? far : -far, go ? -far : far, v); p.z = go ? lerp(OPP + 0.45, 0.4, v) : lerp(0.4, OPP + 0.45, v); p.y = v < 0.66 ? lerp(1.5, TOP + R, w) + Math.sin(w * Math.PI) * 0.6 : lerp(TOP + R, 1.5, w) + Math.sin(w * Math.PI) * 0.15; if (go && v < 0.08) S.oswing = v; S.ox += (far * (go ? 0.6 : 1) - S.ox) * k * 0.3;
    } else if (is('match')) { if (S.state === 'out') S.ox = lerp(S.ofrom, S.oto, ease(S.st / (S.odur * 0.85))); else if (S.state !== 'after') S.ox += clamp(-S.ox * 0.4, -dt, dt); }
    const hop = S.opJoy > 0 ? Math.abs(Math.sin(S.opJoy * 9)) * 0.3 : Math.abs(S.ox - x0) > dt * 0.2 ? Math.abs(Math.sin(clock * 14)) * 0.07 : 0; o.root.position.set(S.ox - 0.5, hop, OPP); o.phase += ((S.oswing < 0.22 ? 1 : S.state === 'out' ? -0.7 : -0.1) - o.phase) * (S.oswing < 0.22 ? 1 - Math.exp(-dt * 30) : k); o.torso.rotation.y = -o.phase * 0.5; o.arms[1].rotation.set(-1.15 - o.phase * 0.35, 0, 0.35); o.arms[0].rotation.set(S.opJoy > 0 ? -2.8 : -0.4, 0, -0.35);
    // racketen följer handen, och går till bollen när slaget träffar
    swingT += dt; if (S.phase === 'idle') return; const h = palm(), jump = S.jumpT < 0.7 ? Math.sin(S.jumpT / 0.7 * Math.PI) : 0, sw = swingT < 0.3 ? Math.sin(Math.min(1, swingT / 0.3) * Math.PI) : 0, hit = S.pend || clock - lastHit < 0.12; let x = clamp(S.x * 0.7 + h.x * 0.95, -1.7, 1.7), y = clamp(1.38 + (h.y + 0.45) * 0.75 + jump * 0.25, 1.05, 2.1);
    if (hit) { x = S.hx; y = HIT.y - 0.34; } const q = 1 - Math.exp(-dt * (hit ? 60 : 24)); S.rx += (x - S.rx) * q; S.ry += (y - S.ry) * q; A.me.position.set(S.rx, S.ry, HIT.z + 0.2 - sw * 0.4); A.wrist.rotation.set(-sw * 0.75, (S.sdir || 0) * -sw * 0.5, clamp(-(S.rx - S.x * 0.7) * 0.45, -0.7, 0.7) + (S.sdir || 0) * -sw * 0.35);
    A.kick = Math.max(0, (A.kick || 0) - dt); A.tube.position.z = -A.kick * 0.8;
  }
  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.jumpT += dt; if (S.jumpT < 0.7 && S.jumpT + dt >= 0.7 && S.phase === 'play') sfx.play('land');
    S.x += (input.x - S.x) * Math.min(1, dt * 14); S.aim += (aimNow() - S.aim) * Math.min(1, dt * 20); trail.push([clock, S.aim]); while (trail.length && clock - trail[0][0] > 0.4) trail.shift();
    moveBall(S.pend ? dt * S.rate : dt); if (S.phase === 'play') playing(); figures(dt); const p = A.ball.position, on = Math.abs(p.x) < HALF && p.z < 0 && p.z > (is('wall') ? NET : FAR);
    A.spin.rotation.x -= dt * 10; A.bounce = Math.max(0, A.bounce - dt); A.spin.scale.y = 1 - A.bounce * 2.5; A.drop.position.set(p.x, on ? TOP + 0.012 : 0.03, p.z);
    if (fly) A.past.unshift([p.x, p.y, p.z]); A.past.length = Math.min(A.past.length, 13); A.tail.forEach((q, i) => { const v = S.phase !== 'idle' && A.ball.visible && A.past[i * 2 + 1]; q.visible = !!v; if (v) q.position.set(...v); });
    const aimed = S.phase === 'play' && !is('wall') && ['in', 'wait'].includes(S.state); A.sight.visible = aimed; if (aimed) { A.sight.position.set(spot(S.aim) * (is('match') ? 0.8 : 1), TOP + 0.03, LANE.z + 0.15); const c = is('zones') && onLane(S.aim) ? 0x2fa84a : 0xffffff; A.sight.children.forEach(m => m.material.color.set(c)); }
    if (is('zones') && S.tgt) A.zones.forEach((q, i) => { const lit = i - 1 === S.tgt.lane; q.m.color.set(lit ? (S.tgt.gold ? 0xff8a3f : GOLD) : 0xffffff); q.cm.color.set(S.tgt.gold ? 0xff7a3f : GOLD); q.m.opacity = lit ? 0.8 + Math.sin(clock * 6) * 0.2 : 0.1; q.cups.visible = lit; });
    crowdUp = Math.max(0, crowdUp - dt); A.crowd.forEach((g, i) => { g.position.y = Math.abs(Math.sin(clock * (crowdUp ? 11 : 2.2) + i * 2.1)) * (crowdUp ? 0.32 : 0.05); });
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.06) { q.p.y = 0.06; q.v.multiplyScalar(0.5); } } PO.position.copy(q.p); PO.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0); PO.updateMatrix(); A.parts.setMatrixAt(i, PO.matrix); }); A.parts.instanceMatrix.needsUpdate = true;
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), tall = asp < 1, fov = tall ? 72 : 50; if (camera.aspect !== asp || camera.fov !== fov) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    if (S.phase === 'idle') { const a = Math.sin(clock * 0.2) * 0.35 + 0.5; camera.position.set(Math.sin(a) * 6.2, 2.9, NET + Math.cos(a) * 6.2); camera.lookAt(0, 1.4, NET - 0.8); } else { const z = is('zones') && !tall ? 0.4 : 0; camera.position.set(S.x * 0.3, (tall ? 3 : 2.65) + z, tall ? 3.6 : 2.9); camera.lookAt(S.x * 0.15, (tall ? 1.35 : 1.45) - z * 0.2, -3); }
  }
  // Sporten tolkar sina egna rörelser, så att slaget räknas medan handen är på väg.
  function track(lm, aspect, t) { cam = true; const hit = stroke.update(lm, aspect, t); if (S.phase === 'play' && !S.pend) S.hand = stroke.hand; return hit; }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; } }, strike, track, jump: () => { if (S.jumpT > 0.7) { S.jumpT = 0; sfx.play('jump'); } }, K: () => level.sport, play: () => level.play, aim: () => S.aim, goal: () => S.tgt ? S.tgt.lane * 0.75 : 0, TIMING };
}
