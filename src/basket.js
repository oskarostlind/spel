// Basket. Egen hall och egna figurer av samma klossar som resten.
// Tre spelsätt: free (tio kast), minute (korgen flyttar sig, en minut) och pass (fånga passningar).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const US = 0x2fa88a, DARK = 0x231a3d, ORANGE = 0xf0843e, GOLD = 0xffd23f, SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c], CROWD = [0xf0743e, 0xffd23f, 0x3f6fd8, 0x2fa88a, 0xf6e7d0];
const RIM = { y: 2.9, z: -6.3, r: 0.52, side: 2 }, BALL = 0.26, HOLD = -1.35;  // side: så långt i sidled når siktet
const HIT = { swish: 0.3, in: 0.66, rim: 1.15 };                             // avstånd i sidled från korgens mitt
const SPOTS = [-1.6, -0.8, 0, 0.8, 1.6];
const HANDS = { r: 0.56, both: 0.8, z: -1.5, up: 1.45, reach: 0.95 };        // bollen är fångad så här nära en hand

export const BASKET = [
  { id: 'b_straff', name: 'Straffkast', desc: 'Tio kast mot korgen', play: 'free', tries: 10, strike: 'throw', intro: ['STRAFFKAST', 'Kliv i sidled för att sikta, kasta med båda händerna upp'], stars: S => three(S.goals, 2, 5, 8), sum: S => `${S.goals} i korgen på ${S.tries} kast` },
  { id: 'b_minut', name: 'Korgjakten', desc: 'Korgen flyttar sig, du har en minut', play: 'minute', time: 60, strike: 'throw', intro: ['KORGJAKTEN', 'Följ efter korgen och kasta så många du hinner'], stars: S => three(S.goals, 4, 8, 13), sum: S => `${S.goals} i korgen på ${S.tries} kast` },
  { id: 'b_fanga', name: 'Fånga passet', desc: 'Fånga lagkamraternas passningar', play: 'pass', tries: 15, strike: null, intro: ['FÅNGA PASSET', 'Sträck händerna mot ringen'], stars: S => three(S.goals, 4, 8, 12), sum: S => `${S.goals} fångade av ${S.tries}` },
].map(l => ({ ...l, kind: 'Basket', sport: 'basket' }));

export function createBasket(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow, shadow } = kit;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 160);
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, x: 0, jumpT: 9, hint: null, eta: null, res: [], tgt: null, shot: null };
  const input = { x: 0, hands: null }; let A, level, fly = null, trail = [], clock = 0, crowdUp = 0, shake = 0, lastSec = 0, idleT = 0, netT = 9;

  // ---------- hallen ----------
  function person(parent, o) {
    const root = joint(parent, 0, 0, 0), shirt = mat(US), skin = mat(o.skin), hair = mat(o.hair), f = { root };
    for (const s of [-1, 1]) { const l = joint(root, s * 0.2, 0.8, 0); box(l, 0.3, 0.34, 0.32, 0, -0.14, 0, shirt); box(l, 0.2, 0.36, 0.22, 0, -0.46, 0, skin); box(l, 0.26, 0.16, 0.42, 0, -0.72, 0.05, mat(0xffffff)); }
    const t = f.torso = joint(root, 0, 0.8, 0); box(t, 0.7, 0.76, 0.42, 0, 0.36, 0, shirt); box(t, 0.3, 0.32, 0.02, 0, 0.42, 0.22, mat(GOLD));
    box(t, 0.5, 0.48, 0.48, 0, 1.02, 0, skin); for (const s of [-1, 1]) box(t, 0.08, 0.12, 0.03, s * 0.12, 1.04, 0.25, glow(DARK)); box(t, 0.2, 0.04, 0.03, 0, 0.88, 0.25, glow(DARK)); box(t, 0.54, 0.16, 0.52, 0, 1.3, -0.02, hair); box(t, 0.54, 0.34, 0.14, 0, 1.1, -0.21, hair); box(t, 0.53, 0.08, 0.51, 0, 1.18, 0.01, mat(0xffffff));
    f.arms = [-1, 1].map(s => { const a = joint(t, s * 0.46, 0.66, 0); box(a, 0.22, 0.18, 0.24, 0, -0.06, 0, shirt); box(a, 0.17, 0.5, 0.18, 0, -0.38, 0, skin); box(a, 0.22, 0.2, 0.24, 0, -0.68, 0, skin); return a; });
    shadow(root, 1.3); return f;
  }
  function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }
  const ringOf = (r0, r1, c, o = 1) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, 8, 1, Math.PI / 8), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthTest: false, fog: false }));
  function hall() {
    if (A) return; const scene = new THREE.Scene(), a = A = { scene, crowd: [] }, r = rng(23), back = -15;
    scene.background = new THREE.Color(0x3a2350); scene.fog = new THREE.Fog(0x3a2350, 24, 60); scene.add(new THREE.HemisphereLight(0xfff2e0, 0xa8784e, 2.1)); const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-5, 12, 9); scene.add(sun);
    // parketten: 1 meter = 8 bildpunkter
    const tex = paint(192, 240, g => {
      for (let y = 0; y < 240; y += 6) for (let x = -(y * 7 % 30); x < 192; x += 30) { g.fillStyle = ['#d99a5b', '#d2914f', '#e0a467', '#cd8c4c'][r() * 4 | 0]; g.fillRect(x, y, 30, 6); g.fillStyle = '#c08043'; g.fillRect(x, y, 1, 6); }
      const px = (x, z) => [(x + 12) * 8, (z + 22) * 8], line = (x, z, w, d, c = '#fff8ea') => { g.fillStyle = c; const [u, v] = px(x, z); g.fillRect(u, v, w * 8, d * 8); };
      line(-2.5, -8, 5, 6, '#2fa88a'); line(-9, -8, 18, 0.25); for (const x of [-2.5, 2.25]) line(x, -8, 0.25, 6); line(-2.5, -2, 5, 0.25); for (const x of [-8, 7.75]) line(x, -8, 0.25, 5); g.strokeStyle = '#fff8ea'; g.lineWidth = 2; for (const [z, q, s, e] of [[-2, 14, 0, Math.PI], [-3, 63, 0, Math.PI]]) { const [u, v] = px(0, z); g.beginPath(); g.ellipse(u, v, q, q * 0.62, 0, s, e); g.stroke(); }
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 30).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); floor.position.z = -7; scene.add(floor);
    const wrap = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), mat(0x4a3f74)); wrap.position.y = -0.05; scene.add(wrap);
    // låg sarg, läktare och publik
    for (const [x, z, w, d] of [[0, back, 24, 0.3], [-12, -4.5, 0.3, 21], [12, -4.5, 0.3, 21]]) { box(scene, w, 0.8, d, x, 0.4, z, mat(0x3f6fd8)); box(scene, w + 0.05, 0.14, d + 0.05, x, 0.84, z, mat(GOLD)); }
    const seats = [], fans = [[], [], []];
    for (let k = 0; k < 7; k++) { const y = 0.7 + k * 0.85; seats.push([0, y, back - 1.2 - k * 1.2, 30 + k * 2, 1, 1.2, [0x6b4a7e, 0x785690][k % 2]]); for (const s of [-1, 1]) seats.push([s * (13.2 + k * 1.2), y, -4, 1.2, 1, 24, [0x6b4a7e, 0x785690][k % 2]]);
      for (let i = 0; i < 26; i++) if (r() < 0.8) fans[(i + k) % 3].push([-14.5 + i * 1.16 + r() * 0.3, y + 0.85, back - 1.2 - k * 1.2]); for (const s of [-1, 1]) for (let i = 0; i < 14; i++) if (r() < 0.75) fans[(i + k) % 3].push([s * (13.2 + k * 1.2), y + 0.85, back + 1 + i * 1.4]); }
    const M = new THREE.Matrix4(), C = new THREE.Color(), inst = (n, into, m = new THREE.MeshLambertMaterial()) => { const q = new THREE.InstancedMesh(cube, m, n); q.frustumCulled = false; into.add(q); return q; };
    const sm = inst(seats.length, scene); seats.forEach((q, i) => { sm.setMatrixAt(i, M.makeScale(q[3], q[4], q[5]).setPosition(q[0], q[1], q[2])); sm.setColorAt(i, C.set(q[6])); });
    fans.forEach(F => { const g = new THREE.Group(); scene.add(g); a.crowd.push(g); const m = inst(F.length * 2, g); F.forEach((q, i) => { m.setMatrixAt(i * 2, M.makeScale(0.6, 0.6, 0.5).setPosition(...q)); m.setColorAt(i * 2, C.set(CROWD[r() * 5 | 0])); m.setMatrixAt(i * 2 + 1, M.makeScale(0.4, 0.4, 0.4).setPosition(q[0], q[1] + 0.5, q[2])); m.setColorAt(i * 2 + 1, C.set(SKIN[r() * 3 | 0])); }); });
    for (let i = 0; i < 5; i++) { const x = -10 + i * 5; box(scene, 2.2, 0.3, 0.8, x, 12.5, back + 2, glow(0xfff6c8)); box(scene, 0.08, 6, 0.08, x, 15.5, back + 2, mat(DARK)); }
    // korgen står på en vagn, så att den kan rulla i sidled
    const h = a.hoop = joint(scene, 0, 0, RIM.z), red = mat(0xe8503f), white = mat(0xffffff), steel = mat(0x4a3f74);
    box(h, 1.5, 0.4, 1.5, 0, 0.34, -1.9, mat(0x3f6fd8)); box(h, 1.54, 0.1, 1.54, 0, 0.56, -1.9, mat(GOLD)); a.wheels = []; for (const x of [-0.6, 0.6]) for (const z of [-1.3, -2.5]) a.wheels.push(box(h, 0.28, 0.28, 0.18, x, 0.14, z, mat(DARK)));
    box(h, 0.26, 3.2, 0.26, 0, 2, -1.9, steel); box(h, 0.2, 0.2, 1.2, 0, 3.4, -1.35, steel); box(h, 2.5, 1.6, 0.1, 0, 3.55, -0.8, white); for (const [w, t, x, y] of [[2.5, 0.1, 0, 4.3], [2.5, 0.1, 0, 2.8], [0.1, 1.6, -1.2, 3.55], [0.1, 1.6, 1.2, 3.55], [0.9, 0.08, 0, 3.7], [0.9, 0.08, 0, 3.12], [0.08, 0.64, -0.42, 3.41], [0.08, 0.64, 0.42, 3.41]]) box(h, w, t, 0.04, x, y, -0.74, red);
    box(h, 0.3, 0.12, 0.3, 0, RIM.y, -0.62, red); a.net = joint(h, 0, RIM.y, 0); const n = 10, thread = glow(0xfff8ea);
    for (let i = 0; i < n; i++) { const v = i / n * Math.PI * 2, x = Math.cos(v), z = Math.sin(v), b = box(h, 0.36, 0.1, 0.1, x * RIM.r, RIM.y, z * RIM.r, red); b.rotation.y = -v + Math.PI / 2; for (let k = 0; k < 4; k++) { const q = 0.95 - k * 0.12, w = v + (k % 2) * 0.31; box(a.net, 0.05, 0.2, 0.05, Math.cos(w) * RIM.r * q, -0.14 - k * 0.17, Math.sin(w) * RIM.r * q, thread); if (k) box(a.net, 0.24 * q, 0.03, 0.03, Math.cos(v) * RIM.r * q, -0.06 - k * 0.17, Math.sin(v) * RIM.r * q, thread).rotation.y = -v + Math.PI / 2; } }
    shadow(h, 1.6).position.z = -1.9;
    // bollen
    const b = a.ball = joint(scene, 0, BALL, HOLD), q = BALL * 2; a.spin = joint(b, 0, 0, 0); a.skin = mat(ORANGE).clone(); for (const s of [[1, 0.72, 0.72], [0.72, 1, 0.72], [0.72, 0.72, 1], [0.88, 0.88, 0.62], [0.62, 0.88, 0.88], [0.88, 0.62, 0.88]]) box(a.spin, ...s.map(v => v * q), 0, 0, 0, a.skin); for (const s of [[1.02, 0.07, 0.75], [0.75, 0.07, 1.02], [0.9, 0.07, 0.9], [0.07, 1.02, 0.75], [0.07, 0.75, 1.02], [0.07, 0.9, 0.9]]) box(a.spin, ...s.map(v => v * q), 0, 0, 0, mat(DARK));
    a.drop = shadow(scene, BALL * 3);
    // siktet: en prickad båge och en ring vid korgen
    a.dots = inst(12, scene, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, fog: false })); a.sight = ringOf(0.78, 0.92, 0xffffff); a.sight.renderOrder = 2; scene.add(a.sight);
    a.ring = new THREE.Group(); scene.add(a.ring); a.ring.add(ringOf(0.42, 0.52, 0x9df5a8)); a.close = ringOf(0.94, 1, 0xffffff, 0.9); a.ring.add(a.close);
    a.gloves = [-1, 1].map(s => { const g = joint(scene, 0, 1, HANDS.z); box(g, 0.34, 0.32, 0.16, 0, -0.04, 0, mat(SKIN[0])); for (let k = 0; k < 4; k++) box(g, 0.075, 0.2, 0.13, -0.13 + k * 0.087, 0.2, 0, mat(SKIN[0])); box(g, 0.1, 0.2, 0.13, -s * 0.21, 0.02, 0, mat(SKIN[0])); box(g, 0.24, 0.16, 0.2, 0, -0.27, 0.03, mat(US)); box(g, 0.25, 0.05, 0.21, 0, -0.27, 0.03, mat(0xffffff)); return g; });
    a.mates = [-4, 0, 4].map((x, i) => { const m = person(scene, { skin: SKIN[i], hair: [0x5b3f56, 0xd45d79, 0x2d2550][i] }); m.root.position.set(x, 0, -10); m.root.rotation.y = -x * 0.09; return m; });
    a.parts = inst(120, scene); a.pp = Array.from({ length: 120 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); for (let i = 0; i < 120; i++) a.parts.setColorAt(i, C.set(0xffffff)); a.pi = 0;
  }
  const PC = new THREE.Color(), PO = new THREE.Object3D();
  function burst(x, y, z, cols, n, power = 4) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.6 + Math.random() * 0.7; q.s = 0.07 + Math.random() * 0.12; q.p.set(x, y, z); q.v.set((Math.random() - 0.5) * power * 1.6, Math.random() * power, (Math.random() - 0.4) * power); A.parts.setColorAt(A.pi, PC.set(cols[Math.random() * cols.length | 0])); A.pi = (A.pi + 1) % 120; } A.parts.instanceColor.needsUpdate = true; }

  // ---------- gemensamt ----------
  const set = s => { S.state = s; S.st = 0; };
  const hint = (k, eta = null) => { S.eta = eta; if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  const cheer = (label, pts) => { S.goals++; S.combo++; S.best = Math.max(S.best, S.combo); S.score += pts * (1 + Math.min(4, S.combo / 3 | 0)); ui.score(S.score, S.combo); ui.pop(label); crowdUp = 1.6; };
  const flop = label => { S.combo = 0; ui.score(S.score, 0); ui.pop(label); sfx.play('aww'); };
  const mark = ok => { if (!level.tries) return; S.res.push(ok); ui.dots(S.res, level.tries); };
  const passing = () => level?.play === 'pass' && S.phase !== 'idle';
  function end(won) { S.phase = won ? 'won' : 'lost'; S.endT = S.t; hint(null); ui.end(won, S, level); }
  function show() { hall(); S.phase = 'idle'; S.tgt = null; fly = null; set('show'); A.hoop.position.x = 0; A.ball.position.set(1.4, BALL, -3.4); gold(false); visible(); }
  function visible() { const p = passing(), on = S.phase !== 'idle'; A.hoop.position.z = p ? RIM.z - 5.5 : RIM.z; A.gloves.forEach(g => { g.visible = on; }); A.mates.forEach(m => { m.root.visible = p; }); A.ring.visible = A.sight.visible = A.dots.visible = false; }
  const gold = on => { A.skin.color.set(on ? GOLD : ORANGE); };
  function start(lv) {
    level = lv; hall(); Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, res: [], x: 0, jumpT: 9, tgt: null, shot: null, base: 0, swishes: 0 }); input.x = 0; input.hands = null; trail = []; fly = null; lastSec = 0; idleT = 0; gold(false); visible(); A.hoop.position.x = 0;
    ui.boss(0); ui.time(lv.time ?? null); ui.score(0, 0); ui.dots([], lv.tries || 0); hint(null); ui.begin(); ui.banner(...lv.intro); sfx.play('whistle'); set('intro'); if (passing()) A.ball.position.set(0, 1.3, -9.5);
  }
  // Bollens bana. bounce: bollen studsar i golvet på vägen. Utan done studsar den vidare själv efteråt.
  function send(to, dur, arc, done, bounce = 0) { const p = A.ball.position; fly = { a: [p.x, p.y, p.z], b: to, dur, arc, u: 0, done, bounce }; roll = null; }
  let roll = null; const loose = (vx, vy, vz) => { fly = null; roll = [vx, vy, vz]; };
  function flight(dt) {
    const p = A.ball.position; if (fly) { fly.u += dt / fly.dur; const u = Math.min(1, fly.u), f = fly, k = f.bounce; p.x = lerp(f.a[0], f.b[0], u); p.z = lerp(f.a[2], f.b[2], u);
      if (k) { const w = u < k ? u / k : (u - k) / (1 - k); p.y = u < k ? lerp(f.a[1], BALL, w * w) : lerp(BALL, f.b[1], 1 - (1 - w) * (1 - w)); if (u >= k && !f.hit) { f.hit = true; sfx.play('bounce'); } } else p.y = lerp(f.a[1], f.b[1], u) + Math.sin(u * Math.PI) * f.arc;
      A.spin.rotation.x += dt * 9; if (u >= 1) { fly = null; f.done?.(); } }
    else if (roll) { roll[1] -= 12 * dt; p.x += roll[0] * dt; p.y += roll[1] * dt; p.z += roll[2] * dt; A.spin.rotation.x -= dt * 6; if (p.y < BALL) { p.y = BALL; if (roll[1] < -2) sfx.play('bounce'); roll[1] *= -0.6; } }
  }

  // ---------- händerna: i kast håller de bollen, i passningsläget rör de sig var för sig ----------
  function where() { const h = input.hands; return ['left', 'right'].map((s, i) => { const q = h?.[s] || { x: i ? 0.42 : -0.42, y: -0.95 }; return [clamp(S.x * 0.75 + q.x * HANDS.reach, -2.5, 2.5), clamp(HANDS.up + q.y * 0.95, 0.25, 2.7)]; }); }
  function moveHands(dt) {
    const H = where(), k = Math.min(1, dt * 22); if (passing()) { const p = A.ball.position, c = S.state === 'after' && S.caught; if (c) { p.x += (S.caught[0] - p.x) * k; p.y += (S.caught[1] - p.y) * k; p.z = HANDS.z + 0.12; } A.gloves.forEach((g, i) => { g.position.x += (H[i][0] - g.position.x) * k; g.position.y += (H[i][1] - g.position.y) * k; g.position.z = HANDS.z; g.rotation.z = -g.position.x * 0.12; }); return; }
    const y = clamp(1.5 + (H[0][1] + H[1][1] - 2 * HANDS.up) * 0.5, 0.8, 2.5), up = S.state === 'shot' && S.st < 0.16, x = S.x * 0.5, hold = ['intro', 'ready'].includes(S.state) || S.phase !== 'play' && !fly && !roll; S.hold ??= y; S.hold += ((hold ? y : up ? 2.5 : 0.7) - S.hold) * (hold || up ? k : k * 0.5); // händerna sänks efter kastet så att korgen syns
    if (hold) { A.ball.position.set(x, S.hold, HOLD); A.spin.rotation.x *= 0.8; } A.gloves.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(x + s * (hold ? 0.36 : 0.42), S.hold - 0.06, HOLD + 0.08); g.rotation.z = s * 0.28; });
  }

  // ---------- kast: kroppen siktar i sidled, kastet sköter kraften själv ----------
  const aimNow = () => clamp(S.x / 1.25, -1, 1) * RIM.side;
  // Siktet jämförs med korgen en stund före kastet, för kroppen gungar i själva kastet.
  const aimed = () => (trail.find(q => clock - q[0] < 0.24) || trail.at(-1) || [0, aimNow() - S.tgt.x])[1];
  function next() { // de två första står nära mitten, sedan byter korgen plats varje gång
    const minute = level.play === 'minute', n = S.tries, last = S.tgt?.x ?? 0; let x = n < 2 && !minute ? [0.5, -0.6][n] : 0; if (n >= 2 || minute) do { x = SPOTS[Math.random() * 5 | 0]; } while (Math.abs(x - last) < 0.7 || (!n && !x));
    S.base = x; S.tgt = { x, gold: minute && S.goals % 5 === 4 }; gold(S.tgt.gold); trail = []; roll = fly = null; S.from = A.hoop.position.x; set('ready'); sfx.play('roll');
  }
  function strike() {
    if (S.phase !== 'play' || S.state !== 'ready' || S.st < 0.25) return false;
    const T = S.tgt, d = aimed(), x = T.x + d, m = Math.abs(d), sd = Math.sign(d) || 1, k = level.play === 'minute' ? 0.62 : 0.85; idleT = 0; S.tries++; hint(null); set('shot'); sfx.play('throw');
    if (m < HIT.in) { // ringen hjälper till lite: allt nära mitten hamnar i korgen
      const swish = m < HIT.swish, drop = () => { netT = 0; sfx.play('swish'); mark(true); const g = T.gold; if (swish) S.swishes++; cheer(g ? 'GULDBOLL!' : swish ? ['RAKT I!', 'PERFEKT!', 'SVISCH!'][S.goals % 3] : ['I KORGEN!', 'SNYGGT!', 'DEN SATT!'][S.goals % 3], g ? 40 : swish ? 20 : 10); if (g) sfx.play('gold'); if (S.combo % 3 === 0 || g || level.play === 'free') sfx.play('cheer'); burst(T.x, RIM.y - 0.2, RIM.z + 0.3, g ? [GOLD, 0xffffff] : [US, GOLD, 0xffffff], swish ? 34 : 18); send([T.x, 1.7, RIM.z], 0.28, 0, () => loose(0.3, -2, 1.2)); set('after'); };
      if (swish) send([T.x, RIM.y + 0.1, RIM.z], k, 1.5, drop); else send([T.x + sd * 0.45, RIM.y + 0.25, RIM.z], k, 1.5, () => { sfx.play('rim'); send([T.x, RIM.y + 0.1, RIM.z], 0.3, 0.45, drop); });
    } else { const near = m < HIT.rim, miss = () => { mark(false); S.hurt++; flop(near ? 'PÅ RINGEN!' : d > 0 ? 'FÖR LÅNGT ÅT HÖGER!' : 'FÖR LÅNGT ÅT VÄNSTER!'); set('after'); };
      if (near) send([T.x + sd * 0.62, RIM.y + 0.22, RIM.z], k, 1.5, () => { sfx.play('rim'); loose(sd * 2.2, 3.2, 1.5); miss(); }); else send([x, RIM.y - 0.5, RIM.z - 0.2], k * 1.1, 1.6, () => { loose(sd * 0.4, -4, -1.5); miss(); }); }
    return true;
  }
  function throwing(dt) {
    const minute = level.play === 'minute'; let T = S.tgt; if (S.state === 'intro') { if (S.st > 2.2) next(); }
    else if (S.state === 'ready') {
      // I straffkastens slut rullar korgen sakta fram och tillbaka.
      if (!minute && S.tries >= 6 && S.st > 0.5) T.x = clamp(S.base, -1.2, 1.2) + (S.base - clamp(S.base, -1.2, 1.2)) * Math.max(0, 1 - (S.st - 0.5)) + Math.sin((S.st - 0.5) * 0.9) * 0.5;
      idleT += dt; const d = aimNow() - T.x; hint(S.st < 0.5 ? null : Math.abs(d) < HIT.in * 0.9 ? 'throw' : idleT > 1 ? d > 0 ? 'left' : 'right' : null); if (idleT > 45 && !minute) { end(false); return; }
    } else if (S.state === 'after' && S.st > (minute ? 0.45 : 1.3)) { if (level.tries && S.tries >= level.tries) { end(true); return; } next(); }
    T = S.tgt; if (!T) return; A.hoop.position.x = S.state === 'ready' && S.st < 0.5 ? lerp(S.from, T.x, ease(S.st / 0.45)) : T.x; A.wheels.forEach(w => { w.rotation.z = -A.hoop.position.x * 7; });
    const ready = S.state === 'ready', x = aimNow(), on = ready && Math.abs(x - T.x) < HIT.in, c = on ? 0x9df5a8 : 0xffffff; A.sight.visible = A.dots.visible = ready; if (ready) { A.sight.position.set(x, RIM.y - 0.1, RIM.z + 0.6); A.sight.material.color.set(c); A.dots.material.color.set(c); const b = A.ball.position;
      for (let i = 0; i < 12; i++) { const u = (i + 1 + (clock * 1.5) % 1) / 13; PO.position.set(lerp(b.x, x, u), lerp(b.y, RIM.y, u) + Math.sin(u * Math.PI) * 1.5, lerp(b.z, RIM.z, u)); PO.rotation.set(0, 0, 0); PO.scale.setScalar(0.05 + u * 0.05); PO.updateMatrix(); A.dots.setMatrixAt(i, PO.matrix); } A.dots.instanceMatrix.needsUpdate = true; }
    if (minute && S.state !== 'intro') { const left = level.time + 2.2 - S.t, sec = Math.max(0, Math.ceil(left)); if (sec !== lastSec) { lastSec = sec; ui.time(Math.min(sec, level.time)); if (sec <= 5 && sec > 0) sfx.play('tick'); } if (left <= 0 && S.state !== 'shot') { sfx.play('horn'); end(true); } }
  }

  // ---------- fånga passningar ----------
  // Bollarna går aldrig dit händerna hänger när man står still eller bara går omkring.
  function newPass() { const n = S.tries, side = Math.random() < 0.5 ? -1 : 1, z = Math.random(), top = z > 0.8, high = z < 0.45, y = top ? 2.35 : high ? 1.8 + Math.random() * 0.4 : 1.18 + Math.random() * 0.3; S.shot = { x: top ? side * 0.3 : side * (1.2 + Math.random() * 0.4), y, dur: Math.max(1.05, 1.75 - n * 0.05), from: n < 2 ? 1 : Math.random() * 3 | 0, bounce: !top && !high && n > 2 }; S.caught = null; }
  function catching(dt) {
    const H = where(), q = S.shot, m = q && A.mates[q.from]; A.mates.forEach(o => { const to = o === m && S.state === 'aim' ? -1.1 - 0.5 * ease(S.st / 0.5) : o === m && S.state === 'fly' && S.st < 0.4 ? -1.7 : -0.35; o.arms.forEach((a, i) => { a.rotation.x = lerp(a.rotation.x, to, Math.min(1, dt * 12)); a.rotation.z = (i ? -1 : 1) * (to < -1 ? 0.35 : 0); }); o.root.position.y = crowdUp > 0 ? Math.abs(Math.sin(clock * 9 + o.root.position.x)) * 0.2 : 0; });
    if (S.state === 'intro' && S.st > 2.2) { newPass(); set('aim'); }
    else if (S.state === 'aim') { const p = m.root.position; roll = null; A.ball.position.set(p.x, 1.35 + Math.min(0.3, S.st * 0.5), p.z + 0.62); A.ring.visible = true; A.ring.position.set(q.x, q.y, HANDS.z); A.close.scale.setScalar(2.1); if (S.st > 0.8) { S.min = [9, 9]; sfx.play('throw'); set('fly'); send([q.x, q.y, HANDS.z], q.dur, 0.9, () => set('judge'), q.bounce ? 0.6 : 0); hint(S.tries < 3 ? 'catch' : null); } }
    else if (S.state === 'fly' || S.state === 'judge') {
      const left = S.state === 'fly' ? q.dur - S.st : 0; S.eta = left; A.close.scale.setScalar(0.5 + Math.max(0, left / q.dur) * 1.6);
      // Bara den sista stunden räknas, så att vifta förbi tidigt fångar inget.
      if (left < 0.22) H.forEach((h, i) => { S.min[i] = Math.min(S.min[i], Math.hypot(h[0] - q.x, h[1] - q.y)); });
      const near = Math.min(...S.min), ok = near < HANDS.r;
      if (S.state === 'judge' && (S.st > 0.12 || ok && S.st > 0.04)) { hint(null); S.tries++; mark(ok); A.ring.visible = false; if (ok) { const both = Math.max(...S.min) < HANDS.both; if (both) S.swishes++; S.caught = [q.x, q.y]; cheer(both ? 'MED BÅDA HÄNDERNA!' : ['FÅNGAD!', 'SNYGGT TAGET!', 'DEN SATT!'][S.goals % 3], both ? 30 : 20); sfx.play('catch'); if (S.combo % 3 === 0) sfx.play('cheer'); burst(q.x, q.y, HANDS.z, [US, GOLD, 0xffffff], both ? 34 : 20); } else { flop('MISSAD!'); S.hurt++; shake = 0.2; send([q.x * 1.3, q.y * 0.8, 3], 0.3, 0, null); } set('after'); }
    } else if (S.state === 'after' && S.st > 0.9) { if (S.tries >= level.tries) end(true); else { newPass(); set('aim'); } }
  }

  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.jumpT += dt; if (S.jumpT < 0.7 && S.jumpT + dt >= 0.7 && S.phase === 'play') sfx.play('land');
    S.x += (input.x - S.x) * Math.min(1, dt * 14); if (S.tgt) { trail.push([clock, aimNow() - S.tgt.x]); while (trail.length && clock - trail[0][0] > 0.5) trail.shift(); }
    flight(dt); if (S.phase === 'play') (level.play === 'pass' ? catching : throwing)(dt); if (S.phase !== 'idle') moveHands(dt);
    A.drop.position.set(A.ball.position.x, 0.03, A.ball.position.z); netT += dt; const w = netT < 0.6 ? Math.sin(netT / 0.6 * Math.PI) : 0; A.net.scale.set(1 + w * 0.12, 1 + w * 0.35 * Math.cos(netT * 14), 1 + w * 0.12);
    crowdUp = Math.max(0, crowdUp - dt); A.crowd.forEach((g, i) => { g.position.y = Math.abs(Math.sin(clock * (crowdUp ? 11 : 2.2) + i * 2.1)) * (crowdUp ? 0.5 : 0.07); });
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.06) { q.p.y = 0.06; q.v.multiplyScalar(0.5); } } PO.position.copy(q.p); PO.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0); PO.updateMatrix(); A.parts.setMatrixAt(i, PO.matrix); }); A.parts.instanceMatrix.needsUpdate = true;
    // kameran
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), fov = asp < 1 ? 80 : 58; if (camera.aspect !== asp || camera.fov !== fov) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    const tan = Math.tan(fov * Math.PI / 360), jump = S.jumpT < 0.7 ? Math.sin(S.jumpT / 0.7 * Math.PI) : 0; shake = Math.max(0, shake - dt); const j = () => (Math.random() - 0.5) * shake * 0.3;
    if (S.phase === 'idle') { camera.position.set(Math.sin(clock * 0.25) * 2.4, 2.2, 0.6); camera.lookAt(0, 2.4, RIM.z); }
    else if (passing()) { const d = Math.max(3.2, 2.3 / tan, 1.95 / (tan * asp)); camera.position.set(S.x * 0.12 + j(), 1.55 + j(), HANDS.z + d); camera.lookAt(S.x * 0.12, 1.45, HANDS.z); }
    else { camera.position.set(S.x * 0.3, 1.8 + jump * 0.3, 1.6); camera.lookAt(S.x * 0.15, 2.35 + jump * 0.15, RIM.z); }
  }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; } }, strike, jump: () => { if (S.jumpT > 0.7) { S.jumpT = 0; sfx.play('jump'); } }, hands: where, aim: aimNow, K: () => level.sport, play: () => level.play, RIM, HANDS };
}
