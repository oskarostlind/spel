// Tennis. Egen arena, motståndare och bollmaskin av samma klossar som resten. Samma gränssnitt som sport.js.
// Tre spelsätt: match (dueller mot motståndaren), zones (slå i den lysande rutan) och wall (håll bollen vid liv).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u;
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
export const TENNIS = [
  { id: 't_match', name: 'Match', desc: 'Tio bollar mot Racketrobban', play: 'match', tries: 10, intro: ['MATCH', 'Kliv till ringen på golvet, svinga med båda händerna'], stars: S => three(S.goals, 2, 5, 8), sum: S => `du vann ${S.goals} av ${S.tries} bollar` },
  { id: 't_prick', name: 'Pricktennis', desc: 'Slå i den lysande rutan', play: 'zones', time: 60, intro: ['PRICKTENNIS', 'Ställ dig mitt för den gula rutan, svinga med båda händerna'], stars: S => three(S.goals, 4, 9, 15), sum: S => `${S.goals} träffar på ${S.tries} bollar` },
  { id: 't_vagg', name: 'Väggen', desc: 'Håll bollen vid liv, tre missar', play: 'wall', lives: 3, intro: ['VÄGGEN', 'Bollen kommer tillbaka fortare och fortare'], stars: S => three(S.goals, 4, 10, 20), sum: S => `${S.goals} träffar i väggen` },
].map(l => ({ ...l, kind: 'Tennis', sport: 'tennis', strike: 'swing' }));

// Slaget kommer 150-250 ms efter att spelaren börjar svinga, därför är fönstret brett åt båda hållen (sekunder)
// och ringen stängs lite innan bollen är framme (lead).
export const TIMING = { early: 0.35, late: 0.3, early2: 0.2, late2: 0.18, lock: 1, after: 1, lead: 0.15, cue: 0.62 };
const US = 0x2fa88a, THEM = 0xf0743e, DARK = 0x231a3d, SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c], BALL = 0xd9f23f;
const HIT = { z: -2.1, y: 1.15, side: 1.2, in: 0.6, out: 0.95 }, NET = -7.6, OPP = -13.2, WALL = -9.6, LANE = { x: 2.7, z: -10.3, w: 2.4, d: 3, edge: 0.42, stand: 0.95 };

export function createTennis(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow, shadow } = kit;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 160);
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 3, combo: 0, best: 0, x: 0, jumpT: 9, hint: null, eta: null, res: [] };
  const input = { x: 0, hands: null }; let A, level, fly = null, clock = 0, trail = [], crowdUp = 0, lastSec = 0, swingT = 9, lastSwing = -9, lastHit = -9;

  // ---------- figurer ----------
  function racket(p) { const r = joint(p, 0, -0.68, 0), w = mat(0xffd23f), n = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }); box(r, 0.08, 0.42, 0.08, 0, -0.16, 0, mat(DARK)); for (const s of [-1, 1]) box(r, 0.07, 0.46, 0.08, 0, -0.68, s * 0.23, w); for (const y of [-0.42, -0.94]) box(r, 0.07, 0.08, 0.46, 0, y, 0, w); box(r, 0.02, 0.46, 0.4, 0, -0.68, 0, n); r.rotation.y = Math.PI / 2; return r; }
  function person(parent, o) {
    const root = joint(parent, 0, 0, 0), b = joint(root, 0, 0, 0), shirt = mat(o.shirt), skin = mat(o.skin), white = mat(0xffffff), hair = mat(o.hair), f = { root, body: b };
    f.legs = [-1, 1].map(s => { const l = joint(b, s * 0.19, 0.78, 0); box(l, 0.3, 0.3, 0.32, 0, -0.12, 0, mat(o.pants)); box(l, 0.2, 0.34, 0.22, 0, -0.42, 0, skin); box(l, 0.24, 0.1, 0.26, 0, -0.58, 0, white); box(l, 0.26, 0.14, 0.42, 0, -0.71, 0.06, mat(o.shoe)); return l; });
    const t = f.torso = joint(b, 0, 0.78, 0); box(t, 0.7, 0.74, 0.44, 0, 0.36, 0, shirt); box(t, 0.72, 0.1, 0.46, 0, 0.5, 0, white);
    const h = f.head = joint(t, 0, 0.76, 0); box(h, 0.5, 0.48, 0.48, 0, 0.26, 0, skin); for (const s of [-1, 1]) box(h, 0.08, 0.12, 0.03, s * 0.12, 0.28, 0.25, glow(DARK)); box(h, 0.16, 0.04, 0.03, 0, 0.12, 0.25, glow(DARK));
    box(h, 0.54, 0.14, 0.52, 0, 0.53, -0.01, hair); box(h, 0.54, 0.34, 0.14, 0, 0.32, -0.21, hair); box(h, 0.56, 0.09, 0.54, 0, 0.42, 0, mat(o.band));
    f.arms = [-1, 1].map(s => { const a = joint(t, s * 0.46, 0.66, 0); box(a, 0.24, 0.3, 0.26, 0, -0.12, 0, shirt); box(a, 0.18, 0.36, 0.2, 0, -0.42, 0, skin); box(a, 0.2, 0.08, 0.22, 0, -0.5, 0, white); box(a, 0.2, 0.18, 0.22, 0, -0.64, 0, skin); return a; });
    f.rackets = f.arms.map(racket); f.phase = -0.2; f.side = 1; shadow(root, 1.3); return f;
  }
  // side: racketens sida sedd från figuren (1 = figurens +x). phase: -1 bakåt, 0 mitt för kroppen, 1 framme.
  function pose(f, side, want, k, speed) {
    f.phase += (want - f.phase) * k; f.side = side; const i = side > 0 ? 1 : 0;
    f.rackets.forEach((r, j) => { r.visible = i === j; }); f.arms[i].rotation.z = side * (0.75 + 0.7 * Math.min(1, Math.abs(f.phase) + 0.3)); f.arms[1 - i].rotation.z = -side * 0.5;
    f.torso.rotation.y = -side * f.phase * 0.95; f.legs.forEach((l, j) => { l.rotation.x = Math.sin(clock * 13 + j * Math.PI) * clamp(speed, 0, 1) * 0.7; }); f.body.position.y = Math.abs(Math.sin(clock * (speed > 0.2 ? 13 : 4))) * 0.05;
  }

  // ---------- arenan ----------
  function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }
  function arena() {
    if (A) return; const scene = new THREE.Scene(), a = A = { scene, crowd: [] }, r = rng(31), sky = 0x8fd0f2;
    scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky, 32, 78); scene.add(new THREE.HemisphereLight(0xffffff, 0x8c86b8, 2)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-6, 12, 9); scene.add(sun);
    // golvet: 1 meter = 8 bildpunkter
    const tex = paint(192, 352, g => {
      const R = (x, z, w, d, c) => { g.fillStyle = c; g.fillRect((x + 12) * 8, (z + 38) * 8, w * 8, d * 8); }, W = '#f8fbff';
      R(-12, -38, 24, 44, '#3f9a78'); R(-4.2, -15, 8.4, 14.8, '#4a6fd0'); for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? '#ffffff14' : '#231a3d12'; g.fillRect(r() * 192 | 0, r() * 352 | 0, 1 + r() * 2 | 0, 1); }
      for (const z of [-15, -11.6, -3.6, -0.3]) R(-4.2, z, 8.4, 0.13, W); for (const x of [-4.2, 4.07]) R(x, -15, 0.13, 14.8, W); R(-0.065, -11.6, 0.13, 8, W);
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 44).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); floor.position.z = -16; scene.add(floor);
    const wrap = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), mat(0x38886b)); wrap.position.y = -0.05; scene.add(wrap);
    const back = -22; for (const [x, z, w, d] of [[0, back, 24, 0.3], [-12, -8, 0.3, 28], [12, -8, 0.3, 28]]) { box(scene, w, 1.2, d, x, 0.6, z, mat(0x2d3a66)); box(scene, w + 0.05, 0.16, d + 0.05, x, 1.24, z, mat(0xffd23f)); }
    const seats = [], fans = [[], [], []];
    for (let k = 0; k < 7; k++) { const y = 1 + k * 0.85; seats.push([0, y, back - 1.2 - k * 1.2, 30 + k * 2, 1, 1.2, k % 2 ? 0x7a719c : 0x6d6590]); for (const s of [-1, 1]) seats.push([s * (13.2 + k * 1.2), y, -8, 1.2, 1, 30, k % 2 ? 0x7a719c : 0x6d6590]);
      for (let i = 0; i < 26; i++) if (r() < 0.8) fans[(i + k) % 3].push([-14.5 + i * 1.16 + r() * 0.3, y + 0.85, back - 1.2 - k * 1.2]); for (const s of [-1, 1]) for (let i = 0; i < 18; i++) if (r() < 0.75) fans[(i + k) % 3].push([s * (13.2 + k * 1.2), y + 0.85, back + 1 + i * 1.4]); }
    const M = new THREE.Matrix4(), C = new THREE.Color(), COL = [0xf0743e, 0xffd23f, 0x8f7cf0, 0x2fa88a, 0xf6e7d0], inst = (n, into) => { const m = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), n); m.frustumCulled = false; into.add(m); return m; };
    const sm = inst(seats.length, scene); seats.forEach((q, i) => { sm.setMatrixAt(i, M.makeScale(q[3], q[4], q[5]).setPosition(q[0], q[1], q[2])); sm.setColorAt(i, C.set(q[6])); });
    fans.forEach(F => { const g = new THREE.Group(); scene.add(g); a.crowd.push(g); const m = inst(F.length * 2, g); F.forEach((q, i) => { m.setMatrixAt(i * 2, M.makeScale(0.6, 0.6, 0.5).setPosition(...q)); m.setColorAt(i * 2, C.set(COL[r() * 5 | 0])); m.setMatrixAt(i * 2 + 1, M.makeScale(0.4, 0.4, 0.4).setPosition(q[0], q[1] + 0.5, q[2])); m.setColorAt(i * 2 + 1, C.set(SKIN[r() * 3 | 0])); }); });
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) box(scene, 6 - k, 1.6, 2, -40 + i * 16 + k * 3, 24 + (i * 7) % 9 + (k === 1 ? 1.2 : 0), -58, glow(0xffffff));
    // nät
    const netTex = paint(16, 16, g => { g.fillStyle = '#231a3d'; g.fillRect(0, 0, 16, 2); g.fillRect(0, 0, 2, 16); }); netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping; netTex.repeat.set(36, 4);
    a.net = joint(scene, 0, 0, NET); const nm = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 0.95), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.7 })); nm.position.y = 0.48; a.net.add(nm); box(a.net, 9.4, 0.12, 0.06, 0, 0.98, 0, mat(0xffffff)); for (const s of [-1, 1]) box(a.net, 0.16, 1.1, 0.16, s * 4.75, 0.55, 0, mat(DARK));
    // väggen
    a.wall = joint(scene, 0, 0, WALL); const wc = [0x8f7cf0, 0x7c69dc, 0x9c8bf4], wm = inst(98, a.wall); for (let i = 0; i < 98; i++) { wm.setMatrixAt(i, M.makeScale(0.98, 0.98, 0.6).setPosition((i % 14) - 6.5, (i / 14 | 0) * 0.75 + 0.4, -0.4)); wm.setColorAt(i, C.set(wc[r() * 3 | 0])); } box(a.wall, 14.2, 0.3, 0.8, 0, 5.4, -0.4, mat(0xffd23f)); box(a.wall, 14, 0.12, 0.04, 0, 1, -0.08, glow(0xffffff));
    // motståndare, bollmaskin och spelaren sedd bakifrån
    a.opp = person(scene, { shirt: THEM, pants: 0xffffff, skin: SKIN[1], hair: 0x5b3f56, band: 0xffffff, shoe: 0xffd23f }); a.me = person(scene, { shirt: US, pants: 0x2d3a66, skin: SKIN[0], hair: 0x8a5a34, band: 0xffd23f, shoe: 0xffd23f }); a.me.root.rotation.y = Math.PI;
    a.gun = joint(scene, 0, 0, OPP + 0.4); box(a.gun, 1.1, 0.8, 0.9, 0, 0.6, 0, mat(0x3f6fd8)); box(a.gun, 1.14, 0.14, 0.94, 0, 0.75, 0, mat(0xffd23f)); a.tube = joint(a.gun, 0, 1.15, 0.2); box(a.tube, 0.46, 0.46, 0.9, 0, 0, 0.2, mat(DARK)); box(a.tube, 0.56, 0.56, 0.14, 0, 0, 0.62, mat(THEM)); for (const s of [-1, 1]) { box(a.gun, 0.16, 0.44, 0.44, s * 0.6, 0.22, 0, mat(DARK)); box(a.gun, 0.16, 0.16, 0.04, s * 0.25, 0.42, 0.46, glow(0xffffff)); }
    // boll
    const b = a.ball = joint(scene, 0, 1, OPP), q = 0.26; a.spin = joint(b, 0, 0, 0); const bm = glow(BALL); box(a.spin, q, q * 0.72, q * 0.72, 0, 0, 0, bm); box(a.spin, q * 0.72, q, q * 0.72, 0, 0, 0, bm); box(a.spin, q * 0.72, q * 0.72, q, 0, 0, 0, bm); box(a.spin, q * 1.03, q * 0.16, q * 0.5, 0, 0, 0, glow(0xffffff)); a.drop = shadow(scene, 0.6);
    a.tail = Array.from({ length: 6 }, (_, i) => box(scene, 0.17 - i * 0.02, 0.17 - i * 0.02, 0.17 - i * 0.02, 0, -5, 0, new THREE.MeshBasicMaterial({ color: BALL, transparent: true, opacity: 0.5 - i * 0.07, depthWrite: false }))); a.past = [];
    const ringOf = (r0, r1, c, o = 1, top = true) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, 8, 1, Math.PI / 8), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthTest: !top, depthWrite: false, fog: false }));
    a.ring = new THREE.Group(); scene.add(a.ring); a.aim = ringOf(0.36, 0.47, 0x9df5a8); a.close = ringOf(0.93, 1, 0xffffff, 0.95); a.ring.add(a.aim, a.close); a.ring.renderOrder = 5;
    a.spot = new THREE.Group(); scene.add(a.spot); for (const m of [ringOf(0.5, 0.66, 0x9df5a8, 1, false), ringOf(0, 0.16, 0x9df5a8, 1, false)]) a.spot.add(m); a.spot.rotation.x = -Math.PI / 2; a.spot.position.set(0, 0.05, HIT.z + 0.7);
    // rutorna på andra sidan nätet
    a.zones = [-1, 0, 1].map(i => { const g = joint(scene, i * LANE.x, 0.04, LANE.z), m = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false }); const f = new THREE.Mesh(new THREE.PlaneGeometry(LANE.w, LANE.d).rotateX(-Math.PI / 2), m); g.add(f); const e = new THREE.Group(); g.add(e); for (const s of [-1, 1]) { box(e, 0.14, 0.08, LANE.d, s * LANE.w / 2, 0.03, 0, glow(0xffffff)); box(e, LANE.w + 0.14, 0.08, 0.14, 0, 0.03, s * LANE.d / 2, glow(0xffffff)); } const flag = joint(g, 0, 0, -LANE.d / 2 - 0.3); const am = glow(0xffd23f).clone(); for (const [w, h, y] of [[0.36, 0.36, 1.5], [1.08, 0.36, 1.86], [1.8, 0.36, 2.22], [0.6, 0.9, 2.8]]) box(flag, w, h, 0.3, 0, y, 0, am); return { g, m, edge: e, flag, am }; });
    a.parts = inst(120, scene); a.pp = Array.from({ length: 120 }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); for (let i = 0; i < 120; i++) a.parts.setColorAt(i, C.set(0xffffff)); a.pi = 0; a.bounce = 0;
  }
  const PC = new THREE.Color(), PO = new THREE.Object3D();
  function burst(x, y, z, cols, n, power = 4) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.5 + Math.random() * 0.6; q.s = 0.06 + Math.random() * 0.12; q.p.set(x, y, z); q.v.set((Math.random() - 0.5) * power * 1.6, Math.random() * power, (Math.random() - 0.4) * power); A.parts.setColorAt(A.pi, PC.set(cols[Math.random() * cols.length | 0])); A.pi = (A.pi + 1) % 120; } A.parts.instanceColor.needsUpdate = true; }

  // ---------- gemensamt ----------
  // Pausen före nästa boll varierar, så att det inte går att vifta i takt.
  const set = s => { S.state = s; S.st = 0; S.gap = (is('zones') ? 0.25 : 0.6) + Math.random() * 0.6; };
  const is = p => level?.play === p;
  function place() { const w = is('wall'), z = is('zones'), idle = S.phase === 'idle'; A.net.visible = !w || idle; A.wall.visible = w && !idle; A.opp.root.visible = idle || is('match'); A.gun.visible = z && !idle; A.me.root.visible = !idle; A.zones.forEach(q => { q.g.visible = z && !idle; }); A.ring.visible = A.spot.visible = A.ball.visible = A.drop.visible = false; }
  function show() { arena(); S.phase = 'idle'; S.ox = 0; fly = null; set('show'); place(); }
  const cheer = (label, pts) => { S.goals++; S.combo++; S.best = Math.max(S.best, S.combo); S.score += pts * (1 + Math.min(4, S.combo / 3 | 0)); ui.score(S.score, S.combo); if (label) ui.pop(label); };
  const flop = label => { S.combo = 0; S.hurt++; ui.score(S.score, 0); ui.pop(label); };
  const hint = (k, eta = null) => { S.eta = eta; if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  function end(won) { S.phase = won ? 'won' : 'lost'; S.endT = S.t; hint(null); A.ring.visible = A.spot.visible = false; ui.end(won, S, level); }
  function start(lv) {
    level = lv; arena(); Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: lv.lives ?? 3, combo: 0, best: 0, res: [], x: 0, jumpT: 9, rally: 0, ox: 0, oto: 0, stand: 0, side: 1, lane: 0, last: 0, wild: 0, off: false, pend: false, tgt: null });
    input.x = 0; input.hands = null; trail = []; fly = null; lastSec = 0; swingT = 9; lastSwing = lastHit = -9; place();
    ui.boss(0); ui.time(lv.time ?? null); ui.score(0, 0); if (lv.lives) lives(); else ui.dots([], lv.tries ?? 0); S.hint = null; ui.hint(null); ui.begin(); ui.banner(...lv.intro); sfx.play('whistle'); if (is('zones')) newZone(); set('intro');
  }
  const lives = () => ui.dots(Array.from({ length: level.lives }, (_, i) => i < S.hearts), level.lives);

  // Bollens bana: delar [mål, andel av tiden, båge]. Efter sista delen fortsätter den rakt fram tills den stoppas.
  function send(parts, dur, done) { let a = A.ball.position.toArray(), t = 0; fly = { t: 0, dur, done, segs: parts.map(([b, f, arc]) => { const q = { a, b: [...b], t0: t, t1: t + f * dur, arc }; a = q.b; t = q.t1; return q; }) }; A.past.length = 0; A.ball.visible = A.drop.visible = true; }
  function moveBall(dt) {
    if (!fly) return; const f = fly, was = f.t; f.t += dt; const i = f.segs.findIndex(q => f.t < q.t1), q = f.segs[i < 0 ? f.segs.length - 1 : i], u = (f.t - q.t0) / (q.t1 - q.t0);
    if (u <= 1) A.ball.position.set(lerp(q.a[0], q.b[0], u), lerp(q.a[1], q.b[1], u) + Math.sin(u * Math.PI) * q.arc, lerp(q.a[2], q.b[2], u));
    else { const o = f.t - q.t1, k = (S.state === 'in' ? 0.35 : 0.9) / (q.t1 - q.t0); A.ball.position.set(q.b[0] + (q.b[0] - q.a[0]) * k * o, Math.max(0.13, q.b[1] - o * o * 5), q.b[2] + (q.b[2] - q.a[2]) * k * o); }
    if (f.segs.length > 1 && was < f.segs[0].t1 && f.t >= f.segs[0].t1) { sfx.play('bounce'); A.bounce = 0.2; }
    if (was < f.dur && f.t >= f.dur) f.done?.();
  }

  // ---------- bollen kommer: kliv till ringen på golvet, svinga när ringen stängs ----------
  function incoming(from, dur) {
    const s = is('zones') ? 0 : (Math.random() < 0.72 ? -Math.sign(S.last || (Math.random() - 0.5)) : Math.sign(S.last || 1));
    if (s) { S.side = S.last = s; S.stand = s * (0.8 + Math.random() * 0.3); } S.wild = 0; S.off = S.pend = S.late = false; S.dur = dur;
    A.ball.position.set(...from); const bx = S.stand + S.side * HIT.side, u = 0.62; send([[[lerp(from[0], bx, u), 0.13, -4.6], u, is('wall') ? 0.9 : 1.7], [[bx, HIT.y, HIT.z], 1 - u, 0.3]], dur, null); set('in');
  }
  const laneOf = x => x < -LANE.edge ? -1 : x > LANE.edge ? 1 : 0;
  // Läget tas från stunden före slaget, för kroppen vrids i själva svingen.
  const before = () => (trail.find(q => clock - q[0] < 0.24) || trail.at(-1) || [0, S.x])[1];
  const inside = x => { const d = (x - S.stand) * S.side; return is('zones') || d > -HIT.in && d < HIT.out; };
  function strike() {
    if (S.phase !== 'play' || clock - lastSwing < 0.3) return false;
    const left = S.state === 'in' ? S.dur - fly.t : null, gap = clock - lastSwing, wild = S.wild > 0, early = wild ? TIMING.early2 : TIMING.early, late = wild ? TIMING.late2 : TIMING.late;
    if (S.pend) return false; swingT = 0; sfx.play('swing');
    if (left === null) { if (S.state === 'miss' && S.st < 0.45 && !S.late && !S.wild && !S.off) { S.late = true; ui.pop('FÖR SENT!'); } lastSwing = clock; return false; }
    // Armen som går tillbaka efter en träff räknas inte som ett nytt slag.
    if (left > early && clock - lastHit < TIMING.after) return false;
    lastSwing = clock;
    // Ett för tidigt slag låser racketen en stund, och nästa slag mot samma boll måste sitta bättre. Vifta hela tiden går alltså inte.
    if (left > early || left < -late || gap < TIMING.lock || S.wild > 1) { S.wild++; if (left > 0 && S.wild === 1) ui.pop('FÖR TIDIGT!'); return false; }
    S.pend = true; S.lane = laneOf(before()); S.q = 1 - clamp(Math.abs(left - 0.03) / 0.33, 0, 1); S.sw = left; return true;
  }
  function contact() {
    S.pend = false; if (![...trail.map(q => q[1]), S.x].some(inside)) { S.off = true; S.wild = 9; return; }
    lastHit = clock; S.hits++; A.ring.visible = A.spot.visible = false; hint(null); sfx.play('racket'); const p = A.ball.position; burst(p.x, p.y, p.z, [BALL, 0xffffff], S.q > 0.7 ? 16 : 7, 3); set('out');
    if (is('match')) toOpponent(); else if (is('zones')) toZone(); else toWall();
  }
  function approach() {
    const left = S.dur - fly.t, last = fly.segs[1];
    if (is('zones')) { // maskinen siktar på spelaren, så man väljer ruta genom att välja var man står
      if (left > 0.4) S.side = laneOf(S.x) < 0 ? -1 : 1; S.stand = clamp(S.x, -1.6, 1.6); if (left > 0.05) { last.b[0] = lerp(last.b[0], S.stand + S.side * HIT.side, 0.25); if (fly.t < fly.segs[0].t1) last.a[0] = lerp(last.a[0], last.b[0] * 0.6, 0.25); }
    }
    const on = inside(S.x), good = is('zones') ? laneOf(S.x) === S.tgt.lane : on; A.ring.visible = true; A.ring.position.set(last.b[0], HIT.y, HIT.z); A.close.scale.setScalar(0.47 + Math.max(0, (left - TIMING.lead) / S.dur) * 1.5); A.aim.material.color.set(!good ? 0xff8fa3 : left < TIMING.early ? 0xffd23f : 0x9df5a8);
    A.spot.visible = true; A.spot.position.x = is('zones') ? S.tgt.lane * LANE.stand : S.stand;
    const goal = is('zones') ? S.tgt.lane * LANE.stand : S.stand; hint(!good && left > 0.3 ? (goal < S.x ? 'left' : 'right') : left < TIMING.cue && !S.pend && !S.wild ? 'swing' : null, left);
    if (S.pend && left < 0.07) { contact(); if (S.state !== 'in') return; }
    if (left < -TIMING.late && !S.pend) { hint(null); A.ring.visible = A.spot.visible = false; const why = S.off ? 'FÖR LÅNGT BORT!' : S.wild ? 'ETT SLAG PER BOLL!' : 'MISS!'; missed(why); }
  }
  function missed(why) { S.tries++; S.rally = 0; flop(why); sfx.play('aww'); set('miss'); if (is('match')) { S.res.push(false); ui.dots(S.res, level.tries); } if (is('wall')) { S.hearts--; lives(); ui.hurt(); } }

  // ---------- match: motståndaren når längre för varje boll, men blir trött i långa dueller ----------
  function toOpponent() {
    S.rally++; S.score += 2; ui.score(S.score, S.combo); const dir = S.ox > 0.3 ? -1 : S.ox < -0.3 ? 1 : Math.random() < 0.5 ? -1 : 1, off = 1.6 + S.q * 1.5 + Math.random() * 0.6, tx = clamp(S.ox + dir * off, -3.6, 3.6);
    const reach = 3.3 + S.tries * 0.12 - S.rally * 0.55, ok = S.rally < 2 || Math.abs(tx - S.ox) < reach; if (S.q > 0.7) ui.pop('PERFEKT!');
    S.ofrom = S.ox; S.oto = ok ? tx - 0.6 * Math.sign(tx || 1) : S.ox + clamp(tx - S.ox, -reach * 0.62, reach * 0.62); S.odur = 1.05;
    send([[[lerp(A.ball.position.x, tx, 0.82), 0.13, -12], 0.8, 1.7], [[tx, 1.1, OPP + 0.3], 0.2, 0.15]], 1.05, () => {
      if (ok) { sfx.play('racket'); S.oswing = 0; S.oside = tx > S.ox ? 1 : -1; incoming([tx, 1.15, OPP + 0.4], Math.max(1.45, 2.15 - S.tries * 0.06)); return; }
      S.tries++; S.res.push(true); ui.dots(S.res, level.tries); cheer(['DIN BOLL!', 'SNYGGT!', 'VILKET SLAG!'][S.goals % 3], 20); sfx.play('cheer'); crowdUp = 1.6; burst(tx, 0.6, OPP, [US, 0xffd23f, 0xffffff], 40, 5); S.rally = 0; set('after'); });
  }

  // ---------- pricktennis: bollen går rakt fram från där man står ----------
  function newZone() { let l; do { l = [-1, 1, -1, 1, 0][Math.random() * 5 | 0]; } while (S.tgt && l === S.tgt.lane); S.tgt = { lane: l, gold: S.goals % 5 === 4 }; }
  function toZone() {
    const l = S.lane, hit = l === S.tgt.lane, x = l * LANE.x; send([[[x, 0.13, LANE.z], 0.8, 1.9], [[x * 1.15, 0.9, -16], 0.2, 0.2]], 1, null); fly.land = () => {
      S.tries++; if (hit) { const g = S.tgt.gold; cheer(g ? 'GULD!' : ['PRICK!', 'TRÄFF!', 'MITT I!'][S.goals % 3], g ? 30 : 10); sfx.play(g ? 'gold' : 'pop'); crowdUp = 0.8; burst(x, 0.3, LANE.z, [0xffd23f, 0xffffff, BALL], 28); } else { flop('FEL RUTA!'); sfx.play('low'); } newZone(); set('wait'); };
  }
  function clockTick(left) { const sec = Math.max(0, Math.ceil(left)); if (sec !== lastSec) { lastSec = sec; ui.time(Math.min(sec, level.time)); if (sec <= 5 && sec > 0) sfx.play('tick'); } }

  // ---------- väggen: fortare och fortare ----------
  function toWall() {
    const x = clamp(A.ball.position.x * 0.5, -2, 2), y = 1.6 + Math.random() * 0.9; send([[[x, y, WALL + 0.1], 1, 0.4]], Math.max(0.45, 0.65 - S.goals * 0.004), () => { cheer(S.q > 0.7 ? 'PERFEKT!' : S.goals % 10 === 9 ? S.goals + 1 + ' TRÄFFAR!' : null, S.q > 0.7 ? 3 : 2); S.tries++; sfx.play('hit'); if (S.goals % 10 === 0) { sfx.play('cheer'); crowdUp = 1.6; } burst(x, y, WALL + 0.2, [0xffffff, 0xffd23f], 12, 3); incoming([x, y, WALL + 0.1], pace()); });
  }
  const pace = () => Math.max(0.95, 2.2 * Math.pow(0.985, S.goals));

  function playing(dt) {
    const z = is('zones'), left = z ? level.time + 2.2 - S.t : 1; if (z) { clockTick(left); if (left <= 0 && S.state !== 'out') { end(true); return; } }
    if (S.state === 'intro' && S.st > 2.2) set('wait');
    if (S.state === 'wait' && S.st > S.gap) { if (z) { sfx.play('throw'); A.kick = 0.25; incoming([0, 1.15, OPP + 1.2], Math.max(1.4, 1.75 - S.tries * 0.02)); } else if (is('wall')) { sfx.play('throw'); incoming([0, 2, WALL + 0.1], pace()); } else { S.oswing = 0; S.oside = 1; sfx.play('racket'); incoming([S.ox + 0.6, 1.5, OPP + 0.4], Math.max(1.5, 2.2 - S.tries * 0.06)); } }
    if (S.state === 'in') approach();
    if (S.state === 'out' && z && fly?.land && fly.t >= fly.segs[0].t1) fly.land();
    if (S.state === 'miss' && S.st > (z ? 0.35 : 1) || S.state === 'after' && S.st > 1.3) { if (level.tries && S.tries >= level.tries || is('wall') && S.hearts <= 0) { end(true); return; } if (S.state === 'miss' && z) newZone(); fly = null; A.ball.visible = A.drop.visible = false; set('wait'); }
  }
  function figures(dt) {
    const v = Math.abs(input.x - S.x); swingT += dt; S.oswing = (S.oswing ?? 9) + dt;
    const m = A.me, near = S.state === 'in' && S.dur - fly.t < 0.9, want = swingT < 0.28 ? 1 : near ? -0.75 : -0.25; m.root.position.set(S.x, S.jumpT < 0.7 ? Math.sin(S.jumpT / 0.7 * Math.PI) * 0.5 : 0, HIT.z + 0.7); pose(m, -(S.side || 1), want, 1 - Math.exp(-dt * (swingT < 0.28 ? 26 : 9)), v * 2.5);
    const o = A.opp, x0 = S.ox; if (S.phase === 'play' && is('match')) { if (S.state === 'out') S.ox = lerp(S.ofrom, S.oto, ease(S.st / (S.odur * 0.92))); else if (S.state !== 'after') S.ox += clamp(-S.ox, -dt * 1.5, dt * 1.5); } else S.ox = Math.sin(clock * 0.9) * 1.6;
    o.root.position.set(S.ox, 0, OPP); if (S.state === 'out') S.oside = Math.sign(S.oto - S.ofrom) || 1; pose(o, S.oside || 1, S.oswing < 0.28 ? 1 : S.state === 'out' ? -0.8 : -0.2, 1 - Math.exp(-dt * (S.oswing < 0.28 ? 26 : 9)), Math.abs(S.ox - x0) / Math.max(dt, 0.001) * 0.5);
    A.kick = Math.max(0, (A.kick || 0) - dt); A.tube.position.z = 0.2 - A.kick;
  }
  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.jumpT += dt; if (S.jumpT < 0.7 && S.jumpT + dt >= 0.7 && S.phase === 'play') sfx.play('land');
    S.x += (input.x - S.x) * Math.min(1, dt * 14); trail.push([clock, S.x]); while (trail.length && clock - trail[0][0] > 0.4) trail.shift();
    moveBall(dt); if (S.phase === 'play') playing(dt); figures(dt); const p = A.ball.position;
    A.spin.rotation.x -= dt * 12; A.bounce = Math.max(0, A.bounce - dt); A.spin.scale.y = 1 - A.bounce * 2; A.drop.position.set(p.x, 0.03, p.z);
    if (fly) A.past.unshift([p.x, p.y, p.z]); A.past.length = Math.min(A.past.length, 13); A.tail.forEach((q, i) => { const v = A.ball.visible && A.past[i * 2 + 1]; q.visible = !!v; if (v) q.position.set(...v); });
    if (is('zones') && S.tgt) { const at = laneOf(S.x), pulse = 0.75 + Math.sin(clock * 6) * 0.2; A.zones.forEach((q, i) => { const lit = i - 1 === S.tgt.lane; q.m.color.set(lit ? (S.tgt.gold ? 0xff9a3f : 0xffd23f) : 0xffffff); q.m.opacity = lit ? pulse : 0.14; q.edge.visible = i - 1 === at; q.flag.visible = lit; q.flag.position.y = Math.abs(Math.sin(clock * 4)) * 0.3; }); }
    crowdUp = Math.max(0, crowdUp - dt); A.crowd.forEach((g, i) => { g.position.y = Math.abs(Math.sin(clock * (crowdUp ? 11 : 2.2) + i * 2.1)) * (crowdUp ? 0.5 : 0.07); });
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 9 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.06) { q.p.y = 0.06; q.v.multiplyScalar(0.5); } } PO.position.copy(q.p); PO.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0); PO.updateMatrix(); A.parts.setMatrixAt(i, PO.matrix); }); A.parts.instanceMatrix.needsUpdate = true;
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), fov = asp < 1 ? 78 : 56; if (camera.aspect !== asp || camera.fov !== fov) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    if (S.phase === 'idle') { camera.position.set(Math.sin(clock * 0.25) * 2.2, 2.6, -3); camera.lookAt(0, 1.1, OPP); } else { const z = is('zones'), tall = asp < 1, f = tall ? 0.6 : 0.45; camera.position.set(S.x * f, z ? 4.1 : tall ? 3.1 : 2.75, tall ? 3.9 : 2.7); camera.lookAt(S.x * f * 0.6, z ? 0.2 : 1, -8); }
  }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; } }, strike, jump: () => { if (S.jumpT > 0.7) { S.jumpT = 0; sfx.play('jump'); } }, K: () => level.sport, play: () => level.play, aim: () => S.x, goal: () => is('zones') ? S.tgt.lane * LANE.stand : S.stand, TIMING };
}
