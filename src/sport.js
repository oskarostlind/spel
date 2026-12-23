// Hockey och fotboll. Egna arenor, lag och figurer byggda av samma klossar som resten.
// Lägena delar fem spelsätt: shoot, targets, keeper, run och header (se levels.js).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const SPORTS = {
  hockey: { goal: { w: 4.6, h: 2.5, z: -6.8 }, post: 0xe8503f, ball: 0.17, hit: 'stick', hint: 'shoot', sky: 0x1b2450, stand: [0x3b4a86, 0x445595], board: 0xf4f8ff, trim: 0xffd23f, crowd: [0x2fa88a, 0xffd23f, 0x3f6fd8, 0xf0743e, 0xf6e7d0], light: [0xeaf2ff, 0x8fa6d8, 2.1] },
  fotboll: { goal: { w: 6.2, h: 2.9, z: -8.4 }, post: 0xffffff, ball: 0.25, hit: 'kick', hint: 'kick', sky: 0x7cc4f0, stand: [0x6d6590, 0x7a719c], board: 0x3f6fd8, trim: 0xffd23f, crowd: [0xf0743e, 0xffd23f, 0x8f7cf0, 0x2fa88a, 0xf6e7d0], light: [0xffffff, 0x7fb070, 2.0] },
};
const US = 0x2fa88a, THEM = 0xf0743e, DARK = 0x231a3d, SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c];
const GLOVE = { r: 0.56, z: -1.5, up: 1.45, reach: 0.95 };   // räddning räknas så här nära handskens mitt

export function createSport(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow, shadow } = kit;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 160), arenas = {};
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, x: 0, jumpT: 9, hint: null, eta: null, res: [], grip: 'right', foot: 'right' };
  const input = { x: 0, hands: null }; let early = null, A, K, G, level, crowdUp = 0, shake = 0, lastSec = 0, clock = 0, trail = [], idleT = 0;

  // ---------- figurer ----------
  function person(parent, o = {}) {
    const root = joint(parent, 0, 0, 0), b = joint(root, 0, 0, 0), shirt = mat(o.shirt ?? THEM), pants = mat(o.pants ?? 0x2d3a66), skin = mat(o.skin ?? SKIN[0]), pad = mat(0xf4f8ff), f = { root, body: b };
    f.legs = [-1, 1].map(s => { const l = joint(b, s * 0.2, 0.78, 0); box(l, 0.28, 0.42, 0.3, 0, -0.2, 0, pants); box(l, o.pads ? 0.42 : 0.22, 0.42, o.pads ? 0.34 : 0.24, 0, -0.52, o.pads ? 0.06 : 0, o.pads ? pad : mat(o.shirt ?? THEM)); box(l, 0.24, 0.12, 0.42, 0, -0.72, 0.06, mat(DARK)); if (o.ice) box(l, 0.06, 0.06, 0.46, 0, -0.77, 0.06, glow(0xcfe4ff)); return l; });
    const t = f.torso = joint(b, 0, 0.78, 0); box(t, o.ice ? 0.86 : 0.7, 0.74, 0.44, 0, 0.36, 0, shirt); box(t, (o.ice ? 0.86 : 0.7) + 0.02, 0.12, 0.46, 0, 0.22, 0, mat(0xffffff)); box(t, 0.2, 0.26, 0.02, 0, 0.5, 0.23, mat(0xffffff));
    const h = f.head = joint(t, 0, 0.76, 0); box(h, 0.5, 0.48, 0.48, 0, 0.26, 0, skin); for (const s of [-1, 1]) box(h, 0.08, 0.12, 0.03, s * 0.12, 0.28, 0.25, glow(DARK)); box(h, 0.16, 0.04, 0.03, 0, 0.12, 0.25, glow(DARK));
    if (o.ice) { box(h, 0.58, 0.26, 0.56, 0, 0.46, 0, shirt); if (o.pads) for (const x of [-0.18, 0, 0.18]) box(h, 0.03, 0.34, 0.03, x, 0.2, 0.3, mat(0xffffff)); } else { box(h, 0.54, 0.16, 0.52, 0, 0.54, -0.02, mat(o.hair ?? 0x5b3f56)); box(h, 0.54, 0.3, 0.14, 0, 0.36, -0.21, mat(o.hair ?? 0x5b3f56)); }
    f.arms = [-1, 1].map(s => { const a = joint(t, s * (o.ice ? 0.54 : 0.46), 0.66, 0); box(a, 0.24, 0.42, 0.26, 0, -0.18, 0, shirt); box(a, 0.18, 0.26, 0.2, 0, -0.48, 0, o.ice ? shirt : skin); box(a, o.pads ? 0.42 : 0.24, o.pads ? 0.4 : 0.22, 0.28, 0, -0.66, 0, o.pads || o.ice ? mat(o.pads ? 0xffd23f : DARK) : skin); return a; });
    if (o.ice) { const c = f.stick = joint(f.arms[1], 0, -0.66, 0.05); stick(c, o.pads); }
    shadow(root, 1.3); return f;
  }
  function stick(p, wide) { const w = mat(0xc98f56); const s = joint(p, 0, 0, 0); box(s, 0.07, 1.25, 0.07, 0, -0.35, 0, w); box(s, wide ? 0.4 : 0.36, wide ? 0.3 : 0.14, 0.07, -0.16, -0.95, 0, mat(DARK)); return s; }

  // ---------- arenan ----------
  function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }
  function arena(name) {
    if (arenas[name]) return arenas[name]; const P = SPORTS[name], ice = name === 'hockey', scene = new THREE.Scene(), a = arenas[name] = { scene, crowd: [] }, r = rng(19);
    scene.background = new THREE.Color(P.sky); scene.fog = new THREE.Fog(P.sky, 30, 75); scene.add(new THREE.HemisphereLight(...P.light)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-6, 12, 9); scene.add(sun);
    // golvet: 1 meter = 8 bildpunkter
    const tex = paint(192, 352, g => {
      const px = (x, z) => [(x + 12) * 8, (z + 38) * 8], line = (x, z, w, d, c) => { g.fillStyle = c; const [u, v] = px(x, z); g.fillRect(u, v, w * 8, d * 8); };
      if (ice) { g.fillStyle = '#e6f1fb'; g.fillRect(0, 0, 192, 352); for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? '#dbe9f7' : '#f2f8ff'; g.fillRect(r() * 192 | 0, r() * 352 | 0, 1 + r() * 5 | 0, 1); }
        line(-12, P.goal.z, 24, 0.25, '#e8503f'); line(-12, -3.2, 24, 0.4, '#3f6fd8'); line(-12, -20, 24, 0.4, '#e8503f'); g.fillStyle = '#9ad0f0'; const [u, v] = px(-2.3, P.goal.z); g.fillRect(u, v, 37, 14); }
      else { for (let i = 0; i < 22; i++) { g.fillStyle = i % 2 ? '#5fb05a' : '#69bd62'; g.fillRect(0, i * 16, 192, 16); } for (let i = 0; i < 3000; i++) { g.fillStyle = r() < 0.5 ? '#58a654' : '#74c76b'; g.fillRect(r() * 192 | 0, r() * 352 | 0, 1, 1); }
        const W = '#f6fbf4'; line(-12, P.goal.z, 24, 0.25, W); line(-6.5, P.goal.z, 0.25, 8, W); line(6.25, P.goal.z, 0.25, 8, W); line(-6.5, P.goal.z + 8, 13, 0.25, W); line(-4, P.goal.z, 0.25, 3, W); line(3.75, P.goal.z, 0.25, 3, W); line(-4, P.goal.z + 3, 8, 0.25, W); line(-0.2, -2.4, 0.4, 0.4, W); }
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 44).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); floor.position.z = -16; scene.add(floor);
    const wrap = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), mat(ice ? 0x2a3568 : 0x57a452)); wrap.position.y = -0.05; scene.add(wrap);
    // sarg eller reklamfri skyltrad, läktare och publik
    const back = -24; for (const [x, z, w, d] of [[0, back, 24, 0.3], [-12, -9, 0.3, 30], [12, -9, 0.3, 30]]) { box(scene, w, 1.1, d, x, 0.55, z, mat(P.board)); box(scene, w + 0.05, 0.16, d + 0.05, x, 1.14, z, mat(P.trim)); }
    const seats = [], fans = [[], [], []];
    for (let k = 0; k < 7; k++) { const y = 0.9 + k * 0.85; seats.push([0, y, back - 1.2 - k * 1.2, 30 + k * 2, 1, 1.2, P.stand[k % 2]]); for (const s of [-1, 1]) seats.push([s * (13.2 + k * 1.2), y, -9, 1.2, 1, 32, P.stand[k % 2]]);
      for (let i = 0; i < 26; i++) if (r() < 0.8) fans[(i + k) % 3].push([-14.5 + i * 1.16 + r() * 0.3, y + 0.85, back - 1.2 - k * 1.2]); for (const s of [-1, 1]) for (let i = 0; i < 20; i++) if (r() < 0.75) fans[(i + k) % 3].push([s * (13.2 + k * 1.2), y + 0.85, back + 1 + i * 1.4]); }
    const M = new THREE.Matrix4(), C = new THREE.Color(), inst = (n, into) => { const m = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), n); m.frustumCulled = false; into.add(m); return m; };
    const sm = inst(seats.length, scene); seats.forEach((q, i) => { sm.setMatrixAt(i, M.makeScale(q[3], q[4], q[5]).setPosition(q[0], q[1], q[2])); sm.setColorAt(i, C.set(q[6])); });
    fans.forEach(F => { const g = new THREE.Group(); scene.add(g); a.crowd.push(g); const m = inst(F.length * 2, g); F.forEach((q, i) => { m.setMatrixAt(i * 2, M.makeScale(0.6, 0.6, 0.5).setPosition(...q)); m.setColorAt(i * 2, C.set(P.crowd[r() * 5 | 0])); m.setMatrixAt(i * 2 + 1, M.makeScale(0.4, 0.4, 0.4).setPosition(q[0], q[1] + 0.5, q[2])); m.setColorAt(i * 2 + 1, C.set(SKIN[r() * 3 | 0])); }); });
    for (const s of [-1, 1]) { box(scene, 0.4, 12, 0.4, s * 16, 6, back - 4, mat(0x4a3f74)); for (let i = 0; i < 6; i++) box(scene, 0.9, 0.9, 0.3, s * 16 - 1.2 + (i % 3) * 1.2, 12 + (i / 3 | 0) * 1.1, back - 3.7, glow(0xfff6c8)); }
    if (ice) for (let i = 0; i < 5; i++) { box(scene, 1.6, 1.1, 0.06, -8 + i * 4, 11.5, back + 2, mat([US, THEM, 0x3f6fd8][i % 3])); box(scene, 1.6, 0.25, 0.07, -8 + i * 4, 11.4, back + 2, mat(0xffffff)); }
    else for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) box(scene, 6 - k, 1.6, 2, -40 + i * 16 + k * 3, 24 + (i * 7) % 9 + (k === 1 ? 1.2 : 0), -58, glow(0xffffff));
    // mål med nät
    const netTex = paint(16, 16, g => { g.strokeStyle = '#ffffffcc'; g.lineWidth = 2; g.strokeRect(0, 0, 16, 16); }), net = (w, h) => { const t = netTex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w * 3, h * 3); return new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.75 }); };
    function goal(w, h, d) { const g = new THREE.Group(), p = mat(P.post); scene.add(g); for (const s of [-1, 1]) box(g, 0.14, h, 0.14, s * w / 2, h / 2, 0, p); box(g, w + 0.14, 0.14, 0.14, 0, h, 0, p); if (d) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), net(w, h)); b.position.set(0, h / 2, -d); g.add(b); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(d, h), net(d, h)); q.rotation.y = Math.PI / 2; q.position.set(s * w / 2, h / 2, -d / 2); g.add(q); } const t = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), net(w, d)); t.position.set(0, h, -d / 2); g.add(t); } return g; }
    a.goal = goal(P.goal.w, P.goal.h, 1.3); a.frame = goal(4.6, 2.75, 0); a.frame.position.z = GLOVE.z - 0.1;
    // boll eller puck
    const b = a.ball = joint(scene, 0, P.ball, -2.2), q = P.ball * 2; a.spin = joint(b, 0, 0, 0);
    if (ice) { box(a.spin, q, q * 0.4, q * 0.75, 0, 0, 0, mat(DARK)); box(a.spin, q * 0.75, q * 0.4, q, 0, 0, 0, mat(DARK)); } else { box(a.spin, q, q * 0.72, q * 0.72, 0, 0, 0, mat(0xffffff)); box(a.spin, q * 0.72, q, q * 0.72, 0, 0, 0, mat(0xffffff)); box(a.spin, q * 0.72, q * 0.72, q, 0, 0, 0, mat(0xffffff)); for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) box(a.spin, q * (x ? 1.03 : 0.34), q * (y ? 1.03 : 0.34), q * (z ? 1.03 : 0.34), 0, 0, 0, mat(DARK)); }
    a.drop = shadow(scene, P.ball * 2.6);
    a.keeper = person(scene, { ice, pads: true, shirt: THEM, skin: SKIN[1] }); a.shooter = person(scene, { ice, shirt: THEM, skin: SKIN[0], hair: 0xd45d79 });
    const ringOf = (r0, r1, c, o = 1) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, 8, 1, Math.PI / 8), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthTest: false, fog: false }));
    a.sight = new THREE.Group(); scene.add(a.sight); a.sight.add(ringOf(0.3, 0.38, 0xffd23f), ringOf(0, 0.08, 0xffd23f)); a.sight.scale.setScalar(1.5);
    a.ring = new THREE.Group(); scene.add(a.ring); a.ring.add(ringOf(0.42, 0.52, 0x9df5a8)); a.close = ringOf(0.94, 1, 0xffffff, 0.9); a.ring.add(a.close);
    a.spot = ringOf(0.55, 0.7, 0x9df5a8); a.spot.rotation.x = -Math.PI / 2; a.spot.position.y = 0.04; scene.add(a.spot);
    a.target = new THREE.Group(); scene.add(a.target); [[0.62, 0xffffff], [0.46, 0xe8503f], [0.3, 0xffffff], [0.15, 0xe8503f]].forEach(([d, c], i) => { box(a.target, d * 1.5, d * 2, 0.06, 0, 0, i * 0.03, a['t' + i] = mat(c)); box(a.target, d * 2, d * 1.5, 0.06, 0, 0, i * 0.03, a['t' + i]); });
    a.gloves = ['left', 'right'].map((side, i) => { const g = joint(scene, 0, 1, GLOVE.z), s = i ? 1 : -1; if (ice && !i) { box(g, 0.62, 0.62, 0.16, 0, 0, 0, mat(0xffd23f)); box(g, 0.44, 0.44, 0.04, 0, 0, 0.1, mat(US)); } else { box(g, 0.44, 0.4, 0.2, 0, -0.04, 0, mat(US)); for (let k = 0; k < 4; k++) box(g, 0.1, 0.22, 0.16, -0.17 + k * 0.113, 0.24, 0, mat(0xffd23f)); box(g, 0.12, 0.24, 0.16, -s * 0.27, 0.04, 0, mat(0xffd23f)); } box(g, 0.24, 0.2, 0.24, 0, -0.32, 0.06, mat(0xffffff)); return g; });
    a.gear = joint(scene, 0, 0, 0); if (ice) { // skaftet går från bladet vid pucken upp till händerna
      const s = joint(a.gear, 0.1, 0.1, 0), dir = new THREE.Vector3(0.95, 1.15, 0.75).normalize(); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      box(s, 0.075, 1.9, 0.075, 0, 0.95, 0, mat(0xc98f56)); for (const y of [0.85, 1.35]) { box(s, 0.26, 0.24, 0.26, 0, y, 0, mat(US)); box(s, 0.28, 0.06, 0.28, 0, y + 0.12, 0, mat(0xffffff)); } box(a.gear, 0.62, 0.19, 0.09, -0.14, 0.1, 0, mat(DARK)); box(a.gear, 0.2, 0.195, 0.095, -0.2, 0.1, 0, mat(0xffffff)); } else a.boots = [-1, 1].map(s => { const f = joint(a.gear, s * 0.42, 0, -1.7); box(f, 0.24, 0.62, 0.26, 0, 0.42, 0.1, mat(US)); box(f, 0.25, 0.1, 0.27, 0, 0.62, 0.1, mat(0xffffff)); box(f, 0.27, 0.18, 0.52, 0, 0.1, -0.04, mat(0xffd23f)); box(f, 0.28, 0.05, 0.53, 0, 0.02, -0.04, mat(DARK)); return f; });
    a.men = Array.from({ length: 3 }, (_, i) => person(scene, { ice, shirt: THEM, skin: SKIN[i] })); a.bars = Array.from({ length: 3 }, () => { const g = joint(scene, 0, 0, 0); box(g, 6.4, 0.13, 0.13, 0, 0.42, 0, mat(0xc98f56)); for (let i = 0; i < 6; i++) box(g, 0.5, 0.17, 0.17, -2.75 + i * 1.1, 0.42, 0, glow(0xffd23f)); for (const s of [-1, 1]) { const m = person(g, { ice, shirt: THEM, skin: SKIN[s + 1] }); m.root.position.set(s * 3.6, 0, 0); m.root.rotation.y = -s * 0.9; } return g; });
    a.parts = inst(120, scene); a.pp = Array.from({ length: 120 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); for (let i = 0; i < 120; i++) a.parts.setColorAt(i, C.set(0xffffff)); a.pi = 0;
    return a;
  }
  const PC = new THREE.Color(), PO = new THREE.Object3D();
  function burst(x, y, z, cols, n, power = 4) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.6 + Math.random() * 0.7; q.s = 0.07 + Math.random() * 0.12; q.p.set(x, y, z); q.v.set((Math.random() - 0.5) * power * 1.6, Math.random() * power, (Math.random() - 0.4) * power); A.parts.setColorAt(A.pi, PC.set(cols[Math.random() * cols.length | 0])); A.pi = (A.pi + 1) % 120; } A.parts.instanceColor.needsUpdate = true; }

  let fly = null; // bollens bana: från, till, tid, båge

  // ---------- gemensamt ----------
  function show(name) { K = SPORTS[name]; G = K.goal; A = arena(name); S.phase = 'idle'; fly = null; crowdUp = 0; A.keeper.dive = null; set('show'); place({}); A.goal.visible = A.keeper.root.visible = true; }
  // Bara det som läget använder syns.
  function place(o) { const v = { goal: 1, keeper: 0, shooter: 0, sight: 0, ring: 0, spot: 0, target: 0, frame: 0, gloves: 0, gear: 0, ball: 1, ...o }; A.goal.visible = !!v.goal; A.goal.position.z = G.z; A.keeper.root.visible = !!v.keeper; A.shooter.root.visible = !!v.shooter; for (const k of ['sight', 'ring', 'spot', 'target', 'frame', 'gear', 'ball']) A[k].visible = !!v[k]; A.drop.visible = !!v.ball; A.gloves.forEach(g => { g.visible = !!v.gloves; }); A.men.forEach(m => { m.root.visible = false; }); A.bars.forEach(m => { m.visible = false; }); }
  const set = s => { S.state = s; S.st = 0; };
  const cheer = (label, pts) => { S.goals++; S.combo++; S.best = Math.max(S.best, S.combo); S.score += pts * (1 + Math.min(4, S.combo / 3 | 0)); ui.score(S.score, S.combo); ui.pop(label); crowdUp = 1.6; };
  const flop = label => { S.combo = 0; ui.score(S.score, 0); ui.pop(label); sfx.play('aww'); };
  const mark = ok => { if (!level.tries) return; S.res.push(ok); ui.dots(S.res, level.tries); };
  const hint = (k, eta = null) => { S.eta = eta; if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  function end(won) { S.phase = won ? 'won' : 'lost'; S.endT = S.t; hint(null); ui.end(won, S, level); }
  function start(lv) {
    level = lv; show(lv.sport); Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, res: [], n: 0, x: 0, jumpT: 9, obs: [], rush: 0, passed: 0 }); input.x = 0; input.hands = null; trail = []; lastSec = 0; idleT = 0; A.keeper.gx = 0;
    ui.boss(0); ui.time(lv.time ?? null); ui.score(0, 0); if (lv.tries) ui.dots([], lv.tries); else if (lv.play === 'run') ui.hearts(5); else ui.dots([], 0); hint(null); ui.begin(); ui.banner(...lv.intro); sfx.play(lv.sport === 'hockey' ? 'horn' : 'whistle'); set('intro');
    if (lv.play === 'keeper') place({ goal: 0, shooter: 1, frame: 1, gloves: 1 }); else if (lv.play === 'header') place({ keeper: 1, spot: 1, shooter: 0 }); else if (lv.play === 'run') place({ goal: 0, gear: 1 }); else place({ keeper: lv.play === 'shoot', gear: 1, sight: 1 });
    rest();
  }
  // Pucken ligger på den sida där klubban är: vänsterfattning (vänster hand längst ner) har den till vänster.
  const side = () => S.grip === 'left' ? -1 : 1, spotX = () => level.sport === 'hockey' ? side() * 0.5 : 0;
  function rest() { S.foot = 'right'; A.ball.position.set(spotX(), K.ball * (level.sport === 'hockey' ? 0.4 : 1), -2.2); fly = null; }
  function send(to, dur, arc, done, from = A.ball.position) { fly = { a: [from.x, from.y, from.z], b: to, dur, arc, u: 0, done }; }

  // ---------- skott: kroppen siktar i sidled, svingen eller sparken skjuter ----------
  const aimNow = () => clamp(S.x / 1.25, -1, 1) * (G.w / 2 - 0.35);
  // Siktet tas en stund före slaget, för kroppen vrids i själva svingen.
  const aimed = () => (trail.find(q => clock - q[0] < 0.24) || trail.at(-1) || [0, aimNow()])[1];
  function strike(foot) {
    if (S.phase !== 'play') return false; if (S.state !== 'ready' || S.st < 0.15) { early = { t: clock, foot }; return false; } early = null; S.foot = foot || 'right';
    const x = aimed(), T = S.tgt, y = level.play === 'targets' ? T.y : 0.45 + Math.random() * (G.h - 1); idleT = 0; S.tries++; hint(null); set('shot'); sfx.play(K.hit); sfx.play('swing'); A.sight.position.x = x;
    if (level.play === 'targets') { const ok = Math.abs(x - T.x) < T.r; send([ok ? T.x : x, y, G.z + 0.05], 0.42, 0.25, () => { if (ok) { const gold = T.gold; cheer(gold ? 'GULD!' : ['PRICK!', 'TRÄFF!', 'MITT I!'][S.goals % 3], gold ? 30 : 10); sfx.play(gold ? 'gold' : 'pop'); burst(T.x, T.y, G.z + 0.3, [0xffffff, 0xe8503f, 0xffd23f], 26); newTarget(); } else { flop('BREDVID!'); } set('after'); }); return true; }
    // Målvakten hinner bara en bit åt sidan, så skott mot den tomma sidan går in.
    const k = A.keeper, reach = (0.3 + Math.min(10, S.n) * 0.035) * G.w / 4.2, to = k.gx + clamp(x - k.gx, -reach, reach), saved = Math.abs(to - x) < 0.6; k.dive = { from: k.gx, to, y, t: 0 };
    send([x, y, saved ? G.z + 0.75 : G.z - 0.9], 0.55, 0.3, () => { mark(!saved); if (!saved) { cheer(['MÅL!', 'SNYGGT!', 'I KRYSSET!'][S.goals % 3], 20); sfx.play('net'); sfx.play('cheer'); burst(x, y, G.z, [US, 0xffd23f, 0xffffff], 40, 5); } else { flop('RÄDDNING!'); sfx.play('hit'); fly = { a: [x, y, G.z + 0.75], b: [x + (x > to ? 2 : -2), K.ball, G.z + 3], dur: 0.6, arc: 0.6, u: 0 }; } set('after'); });
    return true;
  }
  function newTarget() { let x; do { x = (Math.random() * 2 - 1) * (G.w / 2 - 0.7); } while (S.tgt && Math.abs(x - S.tgt.x) < G.w * 0.22); const gold = S.goals % 5 === 4; S.tgt = { x, y: 0.7 + Math.random() * (G.h - 1.4), r: G.w * 0.15, gold }; A.target.position.set(x, S.tgt.y, G.z + 0.1); A.target.scale.setScalar(gold ? 1 : 1.2); }
  function shooting(dt) {
    const one = level.play === 'targets', k = A.keeper; k.gx ??= 0;
    if (S.state === 'intro' && S.st > 2.2) { if (one) { newTarget(); A.target.visible = true; } sfx.play('whistle'); set('ready'); }
    if (S.state === 'ready' && early && S.st >= 0.15) { const e = early; early = null; if (clock - e.t < 0.2) { strike(e.foot); return; } } // ett skott precis innan pucken ligger klar räknas
    if (S.state === 'ready') { idleT += dt; A.sight.position.x = aimNow(); if (S.st > 0.6 && (S.tries < 3 || idleT > 4)) hint(K.hint); if (idleT > 45 && !one) { end(false); return; } }
    else if (S.state === 'after' && S.st > (one ? 0.35 : 0.75)) { k.dive = null; S.n++; if (level.play === 'run') { nextRush(); return; } if (level.tries && S.tries >= level.tries) { end(true); return; } rest(); set('ready'); }
    A.sight.position.y = one && S.tgt ? S.tgt.y : G.h * 0.5; A.sight.position.z = G.z + 0.5; A.sight.visible = S.state === 'ready' || S.state === 'shot';
    if (one && S.state !== 'intro') { A.target.rotation.y = Math.sin(clock * 3) * 0.25; const left = level.time + 2.2 - S.t; clockTick(left); if (left <= 0 && S.state === 'ready') end(true); }
  }
  function clockTick(left) { const sec = Math.max(0, Math.ceil(left)); if (sec !== lastSec) { lastSec = sec; ui.time(Math.min(sec, level.time)); if (sec <= 5 && sec > 0) sfx.play('tick'); } }
  function moveKeeper(dt) {
    const k = A.keeper; if (!k.root.visible) return; const f = G.w / 4.2;
    if (k.dive) { k.dive.t += dt; const u = ease(k.dive.t / 0.5), d = k.dive.to - k.dive.from, far = clamp(d / 0.5, -1, 1); k.gx = lerp(k.dive.from, k.dive.to, u); k.body.rotation.z = -far * 0.7 * u; k.body.position.y = Math.sin(u * Math.PI) * 0.25; k.arms[0].rotation.z = -2.2 * u * (d < 0 || k.dive.y > 1.2 ? 1 : 0.4); k.arms[1].rotation.z = 2.2 * u * (d > 0 || k.dive.y > 1.2 ? 1 : 0.4); }
    else { k.body.rotation.z *= 0.8; k.body.position.y = Math.abs(Math.sin(clock * 5)) * 0.05; k.arms[0].rotation.z = -0.55; k.arms[1].rotation.z = 0.55; const want = Math.sin(clock * (1.1 + Math.min(10, S.n) * 0.06)) * 0.95 * f; k.gx = (k.gx ?? 0) + clamp(want - (k.gx ?? 0), -dt * 2.4 * f, dt * 2.4 * f); }
    k.root.position.set(k.gx, 0, G.z + 0.6);
  }

  // ---------- stå i mål: handskarna följer händerna ----------
  function hands() { // var handskarna är, i arenans meter
    const h = input.hands; return ['left', 'right'].map((s, i) => { const q = h?.[s] || { x: i ? 0.42 : -0.42, y: -0.95 }; return [clamp(S.x * 0.75 + q.x * GLOVE.reach, -2.5, 2.5), clamp(GLOVE.up + q.y * 0.95, 0.25, 2.7)]; });
  }
  function keeping(dt) {
    const s = A.shooter, H = hands(), n = S.tries; A.gloves.forEach((g, i) => { const k = Math.min(1, dt * 22); g.position.x += (H[i][0] - g.position.x) * k; g.position.y += (H[i][1] - g.position.y) * k; g.rotation.z = -g.position.x * 0.12; });
    s.root.position.set(s.sx ?? 0, 0, -13.5);
    if (S.state === 'intro' && S.st > 2.2) { sfx.play('whistle'); set('aim'); newShot(); }
    if (S.state === 'aim') { s.sx = lerp(s.sx ?? 0, S.shot.from, Math.min(1, dt * 5)); const u = S.st / 0.9; if (K === SPORTS.hockey) { s.torso.rotation.y = 0.9 * ease(u); s.arms[1].rotation.x = 0.9 * ease(u); } else s.legs[1].rotation.x = 0.9 * ease(u);
      A.ball.position.set(s.sx - 0.25, K.ball, -12.9); if (u >= 1) { const q = S.shot; S.min = 9; sfx.play(K.hit); set('fly'); A.ring.visible = true; A.ring.position.set(q.x, q.y, GLOVE.z); send([q.x, q.y, GLOVE.z], q.dur, q.arc, () => { set('judge'); }); hint(n < 3 ? 'save' : null); } }
    if (S.state === 'fly' || S.state === 'judge') {
      s.torso.rotation.y *= 0.8; s.arms[1].rotation.x = lerp(s.arms[1].rotation.x, -0.8, 0.2); s.legs[1].rotation.x = lerp(s.legs[1].rotation.x, -1, 0.2);
      const q = S.shot, left = S.state === 'fly' ? q.dur - S.st : 0; S.eta = left; A.close.scale.setScalar(0.5 + Math.max(0, left / q.dur) * 1.6);
      // Bara den sista stunden räknas, så att vifta förbi tidigt räddar inget.
      if (left < 0.22) for (const h of H) S.min = Math.min(S.min, Math.hypot(h[0] - q.x, h[1] - q.y));
      const saved = S.min < GLOVE.r;
      if (S.state === 'judge' && (saved || S.st > 0.12)) { hint(null); S.tries++; mark(saved); A.ring.visible = false; if (saved) { cheer(['RÄDDNING!', 'VILKEN RÄDDNING!', 'STOPP!'][S.goals % 3], 20); sfx.play('save'); if (S.combo % 3 === 0) sfx.play('cheer'); burst(q.x, q.y, GLOVE.z, [US, 0xffd23f, 0xffffff], 24); send([q.x * 2 + 0.5, 0.2, -7], 0.7, 1, null); } else { flop('INSLÄPPT!'); S.hurt++; shake = 0.3; send([q.x * 1.3, q.y * 0.8, 3], 0.3, 0, null); } set('after'); }
    }
    if (S.state === 'after') { s.legs[1].rotation.x *= 0.85; s.arms[1].rotation.x *= 0.85; if (S.st > 1) { if (S.tries >= level.tries) end(true); else { set('aim'); newShot(); } } }
  }
  // Skotten går aldrig dit händerna hänger när man bara står still.
  function newShot() { const n = S.tries, side = Math.random() < 0.5 ? -1 : 1, z = Math.random(), high = z < 0.45, top = z > 0.85; const x = top ? side * 0.3 : side * (1.25 + Math.random() * 0.4); S.shot = { x, y: top ? 2.35 : high ? 1.8 + Math.random() * 0.4 : 0.6 + Math.random() * 0.5, dur: Math.max(1, 1.7 - n * 0.05), arc: K === SPORTS.hockey ? 0.3 : 1.1, from: (Math.random() - 0.5) * 5 }; }

  // ---------- friåkning ----------
  const SPEED = () => 8 + S.rush * 0.8;
  function running(dt) {
    if (['ready', 'shot', 'after'].includes(S.state)) { shooting(dt); return; }
    if (S.state === 'intro' && S.st > 2.2) { set('skate'); S.gap = 0; S.sent = 0; }
    if (S.state !== 'skate') return;
    A.ball.position.x = S.x * 0.9 + spotX() + Math.sin(clock * 7) * 0.18; A.ball.position.z = -2.2; A.keeper.dive = null; S.glide = (S.glide || 0) + dt; if (S.glide > 0.55) { S.glide = 0; sfx.play('skate'); }
    S.gap -= dt; if (S.gap <= 0 && S.sent < 6) { // backen siktar dit spelaren är, så man måste flytta sig
      const jump = S.sent % 3 === 2, pool = jump ? A.bars : A.men, used = S.obs.map(o => o.o), o = pool.find(q => !used.includes(q)); if (o) { const x = clamp(S.x, -1.1, 1.1); S.obs.push({ o, jump, x, z: -24, free: x > 0.15 ? 'left' : x < -0.15 ? 'right' : 'side' }); S.sent++; S.gap = 2.3 - S.rush * 0.25; } }
    let next = null;
    for (const q of S.obs) {
      q.z += SPEED() * dt; const R = q.o.root || q.o; R.visible = true; R.position.set(q.jump ? 0 : q.x, 0, q.z); if (!q.jump) { q.o.legs.forEach((l, i) => { l.rotation.x = Math.sin(clock * 8 + i * 3) * 0.4; }); q.o.arms[0].rotation.z = -0.9; q.o.arms[1].rotation.z = 0.9; }
      if (!q.done && (!next || q.z > next.z)) next = q;
      if (!q.done && q.z > -1) { const ok = q.jump ? S.jumpT < 0.95 : Math.abs(q.x - S.x) > 0.8; if (ok) { q.done = true; S.hits++; S.combo++; S.best = Math.max(S.best, S.combo); S.score += 10; ui.score(S.score, S.combo); ui.pop(q.jump ? 'SNYGGT HOPP!' : 'FÖRBI!'); sfx.play('dodge'); } else if (q.z > -0.2) { q.done = true; S.hurt++; S.hearts--; S.combo = 0; shake = 0.5; ui.hearts(S.hearts); ui.score(S.score, 0); ui.hurt(); sfx.play('tackle'); if (S.hearts <= 0) { end(false); return; } } }
      if (q.z > 3) { R.visible = false; q.dead = true; }
    }
    S.obs = S.obs.filter(q => !q.dead); hint(next && next.z > -15 ? next.jump ? 'jump' : next.free : null, next ? -next.z / SPEED() : null);
    if (S.sent >= 6 && !S.obs.length) { hint(null); A.goal.visible = A.keeper.root.visible = true; A.keeper.gx = 0; S.n = S.rush * 3; idleT = 0; rest(); S.tries = 0; ui.banner('SKJUT!', 'Sikta på den tomma sidan'); sfx.play('horn'); set('ready'); }
  }
  function nextRush() { S.rush++; if (S.rush >= level.rushes) { end(true); return; } A.goal.visible = A.keeper.root.visible = A.sight.visible = false; rest(); set('intro'); ui.banner('ANFALL ' + (S.rush + 1), 'Nu går det fortare'); }

  // ---------- nicka: stå i ringen och hoppa i rätt ögonblick ----------
  const HEAD = { z: -1.6, y: 2.35 };
  function heading() {
    if (S.state === 'intro' && S.st > 2.2) { sfx.play('whistle'); set('wait'); }
    if (S.state === 'wait' && S.st > 0.7) { const n = S.tries, side = n % 2 ? 1 : -1, x = [-1.1, 0, 1.1][Math.random() * 3 | 0], dur = Math.max(1.7, 2.6 - n * 0.07); S.cross = { x, dur, jumped: null }; S.jumpT = 9; A.ball.visible = A.drop.visible = true; A.ball.position.set(side * 10, 0.3, -7); sfx.play('kick'); send([x, HEAD.y, HEAD.z], dur, 3, () => set('late')); A.spot.visible = true; A.spot.position.set(x, 0.04, HEAD.z); set('cross'); }
    if (S.state === 'cross' || S.state === 'late') {
      const q = S.cross, left = S.state === 'cross' ? q.dur - S.st : -S.st, on = Math.abs(S.x * 0.95 - q.x) < 0.75; A.ring.visible = true; A.ring.position.set(q.x, HEAD.y, HEAD.z); A.close.scale.setScalar(0.5 + Math.max(0, left / q.dur) * 1.8);
      hint(!on ? (q.x < S.x ? 'left' : 'right') : left < 0.6 ? 'jump' : null, left);
      if (S.jumpT < 0.05) q.jumped = left;
      // Hoppet ska vara i luften när bollen är framme. Ett för tidigt hopp hinner landa.
      if (left < 0.1 && S.jumpT < 0.55 && on) { S.tries++; hint(null); A.ring.visible = A.spot.visible = false; sfx.play('kick'); const k = A.keeper, x = (k.gx > 0 ? -1 : 1) * G.w * (Math.random() < 0.2 ? 0.02 : 0.2 + Math.random() * 0.2), miss = Math.abs(k.gx - x) < 0.9; k.dive = { from: k.gx, to: k.gx + clamp(x - k.gx, -0.8, 0.8), y: 1.4, t: 0 }; send([x, 1.2, miss ? G.z + 0.7 : G.z - 0.9], 0.6, 0.2, () => { mark(!miss); if (miss) flop('RÄDDNING!'); else { cheer(['NICKMÅL!', 'VILKEN NICK!', 'PANG I NÄTET!'][S.goals % 3], 20); sfx.play('net'); sfx.play('cheer'); burst(x, 1.2, G.z, [US, 0xffd23f, 0xffffff], 40, 5); } set('after'); }); set('shot'); }
      else if (left < -0.28) { S.tries++; hint(null); mark(false); A.ring.visible = A.spot.visible = false; flop(!on ? 'FÖR LÅNGT BORT!' : q.jumped === null ? 'HOPPA!' : q.jumped > 0.2 ? 'FÖR TIDIGT!' : 'FÖR SENT!'); send([q.x * 1.5, 0.3, 3], 0.4, 0, null); set('after'); }
    }
    if (S.state === 'after' && S.st > 1.1) { A.keeper.dive = null; if (S.tries >= level.tries) end(true); else set('wait'); }
  }

  const PLAY = { shoot: shooting, targets: shooting, keeper: keeping, run: running, header: heading };
  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.jumpT += dt; if (S.jumpT < 0.7 && S.jumpT + dt >= 0.7 && S.phase === 'play') sfx.play('land');
    S.x += (input.x - S.x) * Math.min(1, dt * 14); trail.push([clock, aimNow()]); while (trail.length && clock - trail[0][0] > 0.5) trail.shift();
    if (fly) { fly.u += dt / fly.dur; const u = Math.min(1, fly.u), f = fly, w = u; A.ball.position.set(lerp(f.a[0], f.b[0], w), lerp(f.a[1], f.b[1], w) + Math.sin(u * Math.PI) * f.arc, lerp(f.a[2], f.b[2], w)); A.spin.rotation.x -= dt * (K === SPORTS.hockey ? 0 : 14); A.spin.rotation.y += dt * 9; if (u >= 1) { fly = null; f.done?.(); } }
    if (S.phase === 'play') PLAY[level.play](dt); moveKeeper(dt); A.drop.position.set(A.ball.position.x, 0.03, A.ball.position.z);
    // klubban eller foten vid bollen
    if (A.gear.visible) {
      const u = S.state === 'shot' ? Math.min(1, S.st / 0.32) : 0, sw = u ? Math.sin(u * Math.PI) : 0;
      if (K === SPORTS.hockey) { const d = side(); A.gear.scale.x = -d; A.gear.position.set((S.state === 'skate' ? A.ball.position.x : S.state === 'ready' || S.state === 'intro' ? spotX() : A.gear.position.x + d * 0.12) - d * 0.12, sw * 0.35, -2.02 - sw * 0.5); A.gear.rotation.set(0, -d * sw * 0.9, d * sw * 0.5); }
      else A.boots.forEach((f, i) => { const s = i ? 1 : -1, k = (S.foot === 'left') === !i ? sw : 0; f.position.set(s * (0.42 - k * 0.3), k * 0.5, -1.7 - k * 0.9); f.rotation.x = k * 1.1; });
    }
    crowdUp = Math.max(0, crowdUp - dt); A.crowd.forEach((g, i) => { g.position.y = Math.abs(Math.sin(clock * (crowdUp ? 11 : 2.2) + i * 2.1)) * (crowdUp ? 0.5 : 0.07); });
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.06) { q.p.y = 0.06; q.v.multiplyScalar(0.5); } } PO.position.copy(q.p); PO.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0); PO.updateMatrix(); A.parts.setMatrixAt(i, PO.matrix); }); A.parts.instanceMatrix.needsUpdate = true;
    // kameran
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), aiming = S.phase !== 'idle' && ['shoot', 'targets', 'run'].includes(level?.play) && S.state !== 'skate', fov = asp < 1 ? 82 : aiming ? 52 : 60; if (camera.aspect !== asp || camera.fov !== fov) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    const tan = Math.tan(fov * Math.PI / 360), keep = S.phase !== 'idle' && level?.play === 'keeper', head = S.phase !== 'idle' && level?.play === 'header', run = S.state === 'skate', jump = S.jumpT < 0.7 ? Math.sin(S.jumpT / 0.7 * Math.PI) : 0; shake = Math.max(0, shake - dt); const j = () => (Math.random() - 0.5) * shake * 0.3;
    if (S.phase === 'idle') { camera.position.set(Math.sin(clock * 0.25) * 2.2, 2.4, 1); camera.lookAt(0, 1.2, G.z); }
    else if (keep) { const d = Math.max(3.2, 2.3 / tan, 1.95 / (tan * asp)); camera.position.set(S.x * 0.12 + j(), 1.55 + j(), GLOVE.z + d); camera.lookAt(S.x * 0.12, 1.45, GLOVE.z); }
    else if (head) { const d = Math.max(3.6, 1.7 / (tan * asp)); camera.position.set(S.x * 0.35, 1.75 + jump * 0.5, HEAD.z + d); camera.lookAt(S.x * 0.2, 1.75 + jump * 0.3, HEAD.z - 2); }
    else { camera.position.set(S.x * (run ? 0.9 : 0.3) + j(), 1.7 + (run ? jump * 0.8 : 0) + j(), 1.5); camera.lookAt(S.x * (run ? 0.8 : 0.1), run ? 0.9 : 0.5, G.z); }
  }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; } }, strike, jump: () => { if (S.jumpT > 0.7) { S.jumpT = 0; sfx.play('jump'); } }, hands: () => A.gloves.map(g => [g.position.x, g.position.y]), aim: aimNow, keeperX: () => A.keeper.gx, K: () => level.sport, play: () => level.play, GLOVE };
}
