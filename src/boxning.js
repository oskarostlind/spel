// Boxning för vuxna. Egen boxningslokal och egna figurer av samma klossar som resten. Samma gränssnitt som pingis.js och de andra sporterna.
// Tre spelsätt: pads (tränaren håller mitsar och ropar slagserier, ronder med vila), fight (tre motståndare) och bag (slagsäcken på tid).
import { createBoxMoves } from './boxmoves.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u, ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.random() * a.length | 0];
const three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const series = S => `${S.hits} slag, ${S.goals} av ${S.tries} serier`;
export const BOXNING = [
  { id: 'x_pass', name: 'Boxningspass', desc: 'Tre ronder med slagserier och duckningar', play: 'pads', rounds: 3, round: 60, rest: 20, intro: ['ROND 1', 'V är vänster hand, H är höger. Följ serien'], stars: S => three(S.goals, 12, 30, 50), sum: series },
  { id: 'x_match', name: 'Titelmatch', desc: 'Tre motståndare, den sista är mästaren', play: 'fight', rounds: 3, round: 90, rest: 8, intro: ['TITELMATCH', 'Undvik slaget, slå sedan när garden är nere'], stars: S => clamp(S.goals, 0, 3), sum: S => `${S.hits} träffar, ${S.goals} av 3 motståndare slagna` },
  { id: 'x_sack', name: 'Slagsäcken', desc: 'Så många slag du hinner på en minut', play: 'bag', time: 60, intro: ['SLAGSÄCKEN', 'Slå allt du kan. Dubbla poäng i spurten'], stars: S => three(S.hits, 40, 90, 140), sum: S => `${S.hits} slag på en minut` },
  { id: 'x_lang', name: 'Långpasset', desc: 'Sex ronder på två minuter, för den som vill svettas', play: 'pads', rounds: 6, round: 120, rest: 30, intro: ['ROND 1', 'Spara på krafterna, det är sex ronder'], stars: S => three(S.goals, 40, 110, 190), sum: series },
].map(l => ({ ...l, kind: 'Boxning', sport: 'boxning', strike: 'box' }));

// Slagserierna: L vänster, R höger, D ducka, < glid åt vänster, > glid åt höger. En svårare grupp per steg.
export const SERIES = [
  ['LR', 'LRL', 'LLR', 'RLR', 'LRLR', 'RL'],
  ['LRD', 'LRDR', 'LRLD', 'DLR', 'LRLR', 'LDRL', 'LLRD'],
  ['LR<R', 'LR>L', '<R>L', 'LRDLR', 'LRLDRL', 'DLRD', 'LRLRLR', 'LR<RLR'],
];
const FOES = [
  { name: 'Plåt-Pelle', hp: 60, tell: 1.15, gap: 1.5, open: 1.9, row: 1, shirt: 0x7f8ea8, trunks: 0x3a56b8, skin: 0xffe0c2, hair: 0x8a5a34 },
  { name: 'Blixten', hp: 85, tell: 0.92, gap: 1.2, open: 1.7, row: 1, shirt: 0xffd23f, trunks: 0x231a3d, skin: 0x8d5a3c, hair: 0x231a3d },
  { name: 'Mästaren', hp: 110, tell: 0.78, gap: 1, open: 1.7, row: 2, shirt: 0x8f3fd0, trunks: 0xd9a24a, skin: 0xd9a383, hair: 0xf6e7d0 },
];
const DARK = 0x231a3d, GOLD = 0xffd23f, BLUE = 0x3f8cff, RED = 0xff5470, SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c], CROWD = [0xf0743e, 0xffd23f, 0x8f7cf0, 0x2fa88a, 0xf6e7d0];
const FACE = -1, EYE = 1.72, SPURT = 5, sideOf = c => c === 'L' ? 'left' : 'right';
const SIGN = { L: ['V', 'l'], R: ['H', 'r'], D: ['DUCKA', 'd'], '<': ['←', 's'], '>': ['→', 's'] };
const clockText = n => n >= 100 ? `${n / 60 | 0}:${String(n % 60).padStart(2, '0')}` : n;

export function createBoxning(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow, shadow } = kit;
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 120), moves = createBoxMoves(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, x: 0, res: [], hint: null };
  const input = { x: 0, hands: null, duck: false, lean: 0 }; let A, level, clock = 0, lastSec = -1, shake = 0, crowdUp = 0, alt = 0, strip = null, stripHtml = '';
  const is = p => level?.play === p, set = s => { S.state = s; S.st = 0; }, hint = k => { if (k !== S.hint) { S.hint = k; ui.hint(k); } };

  // ---------- figurer ----------
  function glove(parent, color, big = 1) { const g = joint(parent, 0, 0, 0), m = mat(color); box(g, 0.25, 0.25, 0.27, 0, 0, 0, m); box(g, 0.09, 0.13, 0.17, 0, 0.13, 0.02, m); box(g, 0.2, 0.2, 0.12, 0, 0, 0.17, mat(0xffffff)); g.scale.setScalar(big); return g; }
  // Armarna ritas från axel till handske, så att det räcker att flytta handsken.
  function limb(m, a, b, w) { m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(w, w, a.distanceTo(b) + w * 0.4); m.lookAt(m.parent.localToWorld(b.clone())); }
  function person(parent, c, mitts) {
    const root = joint(parent, 0, 0, FACE), t = joint(root, 0, 0, 0), shirt = mat(c.shirt), skin = mat(c.skin), trunks = mat(c.trunks), hair = mat(c.hair), f = { root, torso: t, arms: [], down: 0, hit: 0 };
    for (const s of [-1, 1]) { box(root, 0.24, 0.36, 0.28, s * 0.17, 0.66, 0, trunks); box(root, 0.17, 0.34, 0.2, s * 0.18, 0.32, 0, skin); box(root, 0.21, 0.2, 0.34, s * 0.18, 0.1, 0.04, mat(0xffffff)); }
    box(t, 0.6, 0.62, 0.34, 0, 1.13, 0, shirt); box(t, 0.62, 0.1, 0.36, 0, 0.84, 0, mat(GOLD)); const h = f.head = joint(t, 0, 1.46, 0); box(h, 0.4, 0.4, 0.38, 0, 0.22, 0, skin); box(h, 0.43, 0.12, 0.42, 0, 0.44, -0.01, hair); box(h, 0.43, 0.26, 0.12, 0, 0.3, -0.16, hair);
    for (const s of [-1, 1]) { box(h, 0.07, 0.09, 0.03, s * 0.1, 0.25, 0.19, glow(DARK)); box(h, 0.12, 0.03, 0.03, s * 0.1, 0.34, 0.195, hair); } f.mouth = box(h, 0.16, 0.04, 0.03, 0, 0.1, 0.19, glow(DARK));
    for (const s of [-1, 1]) { const a = { s, up: box(t, 1, 1, 1, 0, 0, 0, shirt), low: box(t, 1, 1, 1, 0, 0, 0, skin), at: V(s * 0.24, 1.42, 0.4), to: V(s * 0.24, 1.42, 0.4), ring: null };
      if (mitts) { a.g = joint(t, 0, 0, 0); box(a.g, 0.36, 0.38, 0.12, 0, 0, 0, mat(DARK)); a.pad = box(a.g, 0.28, 0.3, 0.06, 0, 0, 0.07, glow(s < 0 ? BLUE : RED)); box(a.g, 0.1, 0.1, 0.03, 0, 0, 0.11, glow(0xffffff)); a.ring = box(a.g, 0.46, 0.48, 0.06, 0, 0, -0.04, glow(GOLD)); a.ring.visible = false; } else a.g = glove(t, c.glove ?? 0xe8503f);
      f.arms.push(a); }
    shadow(root, 1.3); return f;
  }
  function pose(f, dt, quick = 16) { const k = 1 - Math.exp(-dt * quick); for (const a of f.arms) { a.at.lerp(a.to, k); a.g.position.copy(a.at); const sh = V(a.s * 0.34, 1.36, 0), el = sh.clone().lerp(a.at, 0.5).add(V(a.s * 0.1, -0.16, -0.05)); limb(a.up, sh, el, 0.17); limb(a.low, el, a.at, 0.14); } }

  // ---------- lokalen ----------
  function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t; }
  function hall() {
    if (A) return; const scene = new THREE.Scene(), a = A = { scene, crowd: [], foes: [] }, r = rng(61), back = -9;
    scene.background = new THREE.Color(0x1f1838); scene.fog = new THREE.Fog(0x1f1838, 9, 26); scene.add(new THREE.HemisphereLight(0xfff0dc, 0x6a5a98, 1.8)); const sun = new THREE.DirectionalLight(0xfff4e0, 1.9); sun.position.set(-2, 8, 5); scene.add(sun);
    // ringen: duk, hörnstolpar och rep
    const cloth = paint(96, 96, g => { for (let y = 0; y < 96; y += 6) for (let x = 0; x < 96; x += 6) { g.fillStyle = ['#d8e2ee', '#cfdae8', '#e0e8f2'][r() * 3 | 0]; g.fillRect(x, y, 6, 6); } g.fillStyle = '#2fa88a'; g.fillRect(30, 30, 36, 36); g.fillStyle = '#d8e2ee'; g.fillRect(36, 36, 24, 24); g.fillStyle = '#2fa88a'; g.fillRect(42, 42, 12, 12); });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: cloth })); floor.position.z = -0.7; scene.add(floor); box(scene, 7.5, 0.7, 7.5, 0, -0.36, -0.7, mat(0x3a56b8)); box(scene, 40, 0.1, 40, 0, -0.75, 0, mat(0x2d2550));
    for (const x of [-3.5, 3.5]) for (const z of [-4.2, 2.8]) { box(scene, 0.2, 1.7, 0.2, x, 0.85, z, mat(DARK)); box(scene, 0.34, 1.1, 0.34, x, 0.95, z, mat(x < 0 ? BLUE : RED)); }
    [0.5, 0.92, 1.34].forEach((y, i) => { const m = mat([RED, 0xffffff, BLUE][i]); box(scene, 7, 0.06, 0.06, 0, y, -4.2, m); for (const s of [-1, 1]) box(scene, 0.06, 0.06, 7, s * 3.5, y, -0.7, m); });
    // väggen med lampor och skylt
    box(scene, 26, 9, 0.2, 0, 3.4, back - 0.5, mat(0x4a3f74)); for (let i = 0; i < 9; i++) box(scene, 0.12, 9, 0.1, -12 + i * 3, 3.4, back - 0.35, mat(0x3c3264));
    const sign = paint(160, 40, g => { g.fillStyle = '#231a3d'; g.fillRect(0, 0, 160, 40); g.fillStyle = '#ffd23f'; g.font = '700 30px Pix, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BOXNING', 80, 21); }), sm = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), new THREE.MeshBasicMaterial({ map: sign, fog: false })); sm.position.set(-5.4, 3.7, back - 0.2); scene.add(sm); box(scene, 5, 1.4, 0.1, -5.4, 3.7, back - 0.28, mat(0xd99a5b));
    a.lamps = [-3, -1, 1, 3].map(x => { box(scene, 0.06, 2, 0.06, x, 6.2, -5, mat(DARK)); box(scene, 0.9, 0.16, 0.5, x, 5.2, -5, mat(DARK)); return box(scene, 0.8, 0.08, 0.42, x, 5.1, -5, glow(0xfff4c8)); });
    // publiken
    const M = new THREE.Matrix4(), C = new THREE.Color(), fans = [[], [], []]; for (let k = 0; k < 3; k++) for (let i = 0; i < 15; i++) if (r() < 0.88) fans[(i + k) % 3].push([-8.4 + i * 1.2 + r() * 0.3, 0.1 + k * 0.62, -5.9 - k * 0.95]);
    fans.forEach(F => { const g = new THREE.Group(), m = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), F.length * 3); m.frustumCulled = false; g.add(m); scene.add(g); a.crowd.push(g); F.forEach((q, i) => { const put = (k, w, h, y, c) => { m.setMatrixAt(i * 3 + k, M.makeScale(w, h, w * 0.85).setPosition(q[0], q[1] + y, q[2])); m.setColorAt(i * 3 + k, C.set(c)); }; put(0, 0.6, 0.7, 0, pickOf(CROWD, r)); put(1, 0.4, 0.4, 0.55, pickOf(SKIN, r)); put(2, 0.44, 0.14, 0.78, pickOf([0x5b3f56, 0x8a5a34, 0x2d2550, 0xd9a24a], r)); }); });
    a.coach = person(scene, { shirt: 0x2fa88a, trunks: DARK, skin: SKIN[1], hair: 0x6b2d2a }, true); FOES.forEach(c => a.foes.push(person(scene, c, false)));
    // slagsäcken hänger från taket
    a.bag = joint(scene, 0, 4.4, FACE - 0.05); box(a.bag, 0.05, 1.9, 0.05, 0, -0.95, 0, mat(0xb8c0d0)); box(a.bag, 0.62, 1.7, 0.62, 0, -2.75, 0, mat(0xc0453a)); box(a.bag, 0.65, 0.12, 0.65, 0, -2.1, 0, mat(DARK)); box(a.bag, 0.65, 0.12, 0.65, 0, -3.4, 0, mat(DARK)); box(a.bag, 0.3, 0.3, 0.02, 0, -2.75, 0.32, glow(GOLD)); a.swing = { x: 0, z: 0, vx: 0, vz: 0 };
    // spelarens handskar
    a.me = [-1, 1].map(s => { const g = glove(scene, s < 0 ? BLUE : RED, 0.95); box(g, 0.17, 0.17, 0.5, 0, 0, 0.45, mat(SKIN[0])); return { s, g, t: 9, to: V(0, 0, 0), at: V(s * 0.36, 1.2, 0.75) }; });
    a.parts = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), 90); a.parts.frustumCulled = false; scene.add(a.parts); a.pp = Array.from({ length: 90 }, () => ({ life: 0, p: V(0, 0, 0), v: V(0, 0, 0), s: 0 })); for (let i = 0; i < 90; i++) a.parts.setColorAt(i, C.set(0xffffff)); a.pi = 0;
  }
  const pickOf = (a, r) => a[r() * a.length | 0], PC = new THREE.Color(), PO = new THREE.Object3D();
  function burst(p, cols, n, power = 2.4) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.3 + Math.random() * 0.4; q.s = 0.03 + Math.random() * 0.06; q.p.copy(p); q.v.set((Math.random() - 0.5) * power * 1.6, Math.random() * power, (Math.random() - 0.2) * power); A.parts.setColorAt(A.pi, PC.set(pick(cols))); A.pi = (A.pi + 1) % 90; } A.parts.instanceColor.needsUpdate = true; }

  // ---------- remsan med slagserien ----------
  function drawStrip() {
    strip ||= document.getElementById('boxq'); if (!strip) return; const on = S.phase === 'play' && is('pads') && S.seq && ['go', 'done', 'broken'].includes(S.state);
    const html = on ? [...S.seq].map((c, i) => `<b class="${SIGN[c][1]}${i < S.i ? ' ok' : i === S.i && S.state === 'go' ? ' now' : ''}">${SIGN[c][0]}</b>`).join('') : ''; if (html !== stripHtml) { strip.innerHTML = html; stripHtml = html; }
  }

  // ---------- gemensamt ----------
  function place() { const idle = S.phase === 'idle'; A.coach.root.visible = idle || is('pads'); A.foes.forEach((f, i) => { f.root.visible = !idle && is('fight') && i === S.no; }); A.bag.visible = !idle && is('bag'); A.me.forEach(m => { m.g.visible = !idle; }); }
  function show() { hall(); S.phase = 'idle'; set('show'); place(); drawStrip(); }
  function points(n) { S.score += n; ui.score(S.score, S.combo); }
  function streak(ok) { S.combo = ok ? S.combo + 1 : 0; S.best = Math.max(S.best, S.combo); }
  function end(won) { S.phase = won ? 'won' : 'lost'; hint(null); drawStrip(); ui.end(won, S, level); }
  function start(lv) {
    level = lv; hall(); moves.reset(); Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, res: [], no: 0, seq: null, i: 0, left: lv.round ?? lv.time, hp: 1, atk: null, prev: '' });
    Object.assign(input, { x: 0, hands: null, duck: false, lean: 0 }); lastSec = -1; shake = 0; A.foes.forEach(f => { f.down = f.hit = 0; }); place(); drawStrip(); S.hint = null; ui.hint(null); ui.boss(0); ui.score(0, 0); tick();
    if (is('fight')) { ui.hearts(5); foe(0); } else ui.dots([], lv.rounds ?? 0); ui.begin(); ui.banner(...lv.intro); sfx.play('bell'); set('intro');
  }
  function tick() { const sec = Math.max(0, Math.ceil(S.left)); if (sec === lastSec) return; lastSec = sec; ui.time(clockText(sec)); if (sec <= 5 && sec > 0 && S.state !== 'intro') sfx.play('tick'); }

  // Spelarens handske far till målet och tillbaka. Träffen räknas direkt, så att den känns i handen.
  const target = V(0, 0, 0);
  function aimAt(side) {
    const s = side === 'left' ? -1 : 1; if (is('pads')) { const a = A.coach.arms[s < 0 ? 0 : 1]; return target.copy(a.at).add(A.coach.root.position).add(V(0, 0, 0.16)); }
    if (is('bag')) return target.set(s * 0.14, 1.5 + Math.random() * 0.25, FACE + 0.35); return target.set(s * 0.1, S.state === 'open' ? 1.66 : 1.45, FACE + (S.state === 'open' ? 0.3 : 0.55));
  }
  function strike(o) {
    if (S.phase !== 'play' || ['intro', 'rest'].includes(S.state)) return false;
    const need = is('pads') && S.state === 'go' && 'LR'.includes(S.seq[S.i]) ? sideOf(S.seq[S.i]) : null, side = o?.hand || (typeof o === 'string' ? o : need || (alt++ % 2 ? 'right' : 'left')), m = A.me[side === 'left' ? 0 : 1];
    m.t = 0; m.to.copy(aimAt(side)); return is('pads') ? padHit(side, need, m.to) : is('bag') ? bagHit(side, m.to) : foeHit(side, m.to);
  }

  // ---------- passet: tränaren ropar serier ----------
  const tier = () => is('pads') && level.rounds > 3 ? Math.min(2, S.no >> 1) : Math.min(2, S.no);
  function nextSeries() { const n = tier(), from = n && Math.random() < 0.25 ? SERIES[n - 1] : SERIES[n]; let q; do q = pick(from); while (q === S.prev); S.prev = S.seq = q; S.i = 0; S.tidy = true; S.from = S.t; S.tries++; set('go'); token(); S.st = -0.7; } // lite extra tid att läsa serien
  function token() { S.st = 0; S.free = !(input.duck || input.lean); S.limit = 'LR'.includes(S.seq[S.i]) ? Math.max(1.1, 2.2 - S.no * 0.2 - S.combo * 0.03) : Math.max(0.95, 1.3 - tier() * 0.1); if (!'LR'.includes(S.seq[S.i])) sfx.play('throw'); }
  function advance() { S.i++; if (S.i < S.seq.length) { token(); return; }
    const each = (S.t - S.from) / S.seq.length, quick = each < 0.62; S.goals++; streak(true); points(S.seq.length * 5 + (quick ? 10 : 0) + (S.tidy ? 5 : 0) + Math.min(20, S.combo * 2)); ui.pop(quick && S.tidy ? 'BLIXTSNABBT!' : S.tidy ? pick(['PERFEKT!', 'SNYGG SERIE!', 'DÄR SATT DEN!']) : 'BRA!'); sfx.play('dodge'); if (S.combo % 5 === 0) { sfx.play('cheer'); crowdUp = 1.4; } set('done'); }
  function padHit(side, need, at) {
    if (!need) return false; const right = side === need; S.hits++; if (!right) S.tidy = false; sfx.play('smack'); shake = 0.5; A.coach.arms[side === 'left' ? 0 : 1].at.z -= 0.22; burst(at, [right ? GOLD : 0xb8c0d0, 0xffffff], right ? 9 : 4); points(right ? 2 : 1); advance(); return true;
  }
  function pads() {
    if (S.state === 'done' && S.st > 0.45 || S.state === 'broken' && S.st > 0.8) nextSeries();
    if (S.state !== 'go') return; const c = S.seq[S.i]; if (!(input.duck || input.lean)) S.free = true;
    if (!'LR'.includes(c)) {
      const ok = c === 'D' ? input.duck : input.lean === (c === '<' ? -1 : 1);
      if (ok && S.free) { points(4); sfx.play(c === 'D' ? 'duck' : 'dodge'); advance(); return; }
      if (S.st > S.limit) { S.hurt++; ui.hurt(); shake = 1; sfx.play('hurt'); lose(c === 'D' ? 'DUCKA DJUPARE!' : 'GLID UNDAN!'); } return;
    }
    if (S.st > S.limit) lose('FÖR LÅNGSAMT!');
  }
  function lose(why) { streak(false); ui.score(S.score, 0); ui.pop(why); if (S.state === 'go') set('broken'); }

  // ---------- matchen ----------
  function foe(n) { S.no = n; S.hp = 1; S.left = level.round; S.row = 0; const f = FOES[n]; place(); ui.boss(1, f.name); S.wait = f.gap; }
  function foeHit(side, at) {
    if (S.state === 'down') return false; const f = FOES[S.no], open = S.state === 'open'; if (!['open', 'guard', 'tell'].includes(S.state)) return false;
    S.hits += open ? 1 : 0; S.hp = Math.max(0, S.hp - (open ? 3.4 : 0.5) / f.hp); ui.boss(S.hp); const g = A.foes[S.no]; g.hit = open ? 1 : 0.35; g.lean = side === 'left' ? 1 : -1; shake = open ? 0.7 : 0.25; sfx.play(open ? 'smack' : 'block'); burst(at, open ? [GOLD, 0xffffff, RED] : [0xb8c0d0], open ? 12 : 3); if (open) { streak(true); points(5 + Math.min(10, S.combo)); }
    if (S.hp <= 0) { S.goals++; S.res.push(true); points(100 + Math.ceil(S.left)); hint(null); ui.boss(0); ui.pop('KNOCKOUT!'); sfx.play('slam'); sfx.play('cheer'); crowdUp = 2.5; set('down'); } return true;
  }
  function attack() { const n = S.no; S.atk = pick(n ? ['D', '<', '>', 'D'] : ['D', 'D', '<', '>']); S.safe = false; S.tell = FOES[n].tell * (S.row ? 0.8 : 1); set('tell'); sfx.play('charge'); }
  function fight(dt) {
    const f = FOES[S.no], g = A.foes[S.no];
    if (S.state === 'guard') { hint(null); if (S.st > S.wait) attack(); }
    else if (S.state === 'tell') {
      const ok = S.atk === 'D' ? input.duck : input.lean === (S.atk === '<' ? -1 : 1), left = S.tell - S.st; hint(S.atk === 'D' ? 'duck' : S.atk === '<' ? 'left' : 'right');
      if (left < 0.3 && ok) S.safe = true; if (left < 0.1 && !S.thrown) { S.thrown = true; sfx.play('swing'); }
      if (left < -0.12) { S.thrown = false; hint(null);
        if (S.safe) { S.row++; points(10); sfx.play('dodge'); if (S.row >= f.row) { S.row = 0; ui.pop('ÖPPET!'); set('open'); } else { ui.pop('EN TILL!'); S.wait = 0.3; set('guard'); } }
        else { S.row = 0; S.hearts--; S.hurt++; streak(false); ui.score(S.score, 0); ui.hearts(S.hearts); ui.hurt(); shake = 1.6; sfx.play('hurt'); if (S.hearts <= 0) { ui.pop('DU ÅKTE I GOLVET!'); sfx.play('bell'); end(false); return; } S.wait = f.gap; set('guard'); } }
    } else if (S.state === 'open') { hint('punch'); if (S.st > f.open) { hint(null); S.wait = f.gap * (0.7 + Math.random() * 0.6); set('guard'); } }
    else if (S.state === 'down') { g.down = Math.min(1, g.down + dt * 2.2); if (S.st > 2.2) { if (S.no >= 2) { sfx.play('bell'); end(true); return; } pause(); } }
  }

  // ---------- slagsäcken ----------
  const spurt = () => S.left > 0.01 && S.left % 20 < SPURT;
  function bagHit(side, at) {
    const x2 = spurt(); S.hits++; S.goals = S.hits; S.tries = S.hits; streak(true); points(x2 ? 2 : 1); const w = A.swing; w.vz -= 0.55; w.vx += side === 'left' ? 0.3 : -0.3; sfx.play('smack'); shake = 0.45; burst(at, [x2 ? GOLD : 0xffffff, 0xc0453a], 6);
    if (S.hits % 25 === 0) { ui.pop(S.hits + ' SLAG!'); sfx.play('gold'); crowdUp = 1; } return true;
  }

  // ---------- ronder ----------
  function pause() { const n = S.no + 1; set('rest'); hint(null); drawStrip(); S.no = n; S.left = level.rest; lastSec = -1; if (is('fight')) { S.hearts = Math.min(5, S.hearts + 2); ui.hearts(S.hearts); ui.banner('VILA', `Nästa: ${FOES[n].name}`); } else ui.banner('VILA', `${S.hits} slag hittills. Rond ${n + 1} av ${level.rounds} kommer`); }
  function playing(dt) {
    if (S.state === 'intro') { if (S.st > 2.3) go(); return; } S.left -= dt * (S.state === 'down' ? 0 : 1); tick();
    if (S.state === 'rest') { if (S.left <= 0) { if (is('fight')) foe(S.no); S.left = level.round; lastSec = -1; ui.banner(`ROND ${S.no + 1}`, is('fight') ? FOES[S.no].name : ['', 'Nu kommer duckningarna', 'Glid undan åt pilens håll'][tier()] || 'Följ serien'); sfx.play('bell'); set('intro'); } return; }
    if (S.left <= 0 && S.state !== 'down') { hint(null); sfx.play('bell');
      if (is('bag')) { end(true); return; }
      if (is('fight')) { const won = S.hp < 0.5; S.res.push(won); if (won) S.goals++; ui.pop(won ? 'VINST PÅ POÄNG!' : 'FÖRLUST PÅ POÄNG'); ui.boss(0); if (!won || S.no >= 2) { end(won); return; } pause(); return; }
      if (S.state === 'go') S.tries--; S.res.push(true); ui.dots(S.res, level.rounds); sfx.play('cheer'); crowdUp = 1.4; if (S.no + 1 >= level.rounds) { end(true); return; } pause(); return; }
    if (is('pads')) pads(); else if (is('fight')) fight(dt); else { const x2 = spurt(); if (x2 && !S.was) { ui.pop('SPURT!'); sfx.play('wave'); } S.was = x2; }
  }
  function go() { if (is('pads')) nextSeries(); else { S.wait = 1.2; set(is('fight') ? 'guard' : 'go'); } }

  // ---------- rörelser i bild ----------
  function coachPose(dt) {
    const f = A.coach, bob = Math.sin(clock * 5) * 0.02, c = S.phase === 'play' && S.state === 'go' ? S.seq[S.i] : null; f.root.position.y = Math.abs(bob); f.torso.rotation.y = Math.sin(clock * 1.7) * 0.05;
    f.arms.forEach((a, i) => { const on = c === (i ? 'R' : 'L'); a.to.set(a.s * (on ? 0.3 : 0.44), (on ? 1.5 : 1.2) + bob, on ? 0.62 : 0.34); a.ring.visible = on; a.g.rotation.set(0, 0, 0); });
    if (c && !'LR'.includes(c)) { const u = clamp(S.st / S.limit, 0, 1), a = f.arms[c === '<' ? 1 : c === '>' ? 0 : 1]; a.ring.visible = true; if (c === 'D') { const v = ease((u - 0.45) / 0.55); a.to.set(lerp(0.85, -0.7, v), 1.72, lerp(0.35, 1.15, Math.sin(v * Math.PI))); a.g.rotation.y = -0.8; } else { const v = ease((u - 0.5) / 0.5); a.to.set(a.s * lerp(0.42, 0.12, v), 1.62, lerp(0.2, 1.7, v)); } }
    if (S.phase === 'idle') f.arms.forEach((a, i) => { if (Math.sin(clock * 2.4 + i * Math.PI) > 0.4) a.to.z = 0.7; }); f.mouth.scale.y = c ? 0.09 : 0.04; pose(f, dt, 20);
  }
  function foePose(dt) {
    const f = A.foes[S.no]; if (!f?.root.visible) return; f.hit = Math.max(0, f.hit - dt * 5); const open = S.state === 'open', bob = Math.sin(clock * (open ? 3 : 7)) * 0.03; f.root.position.set(open || S.state === 'down' ? 0 : Math.sin(clock * 1.6) * 0.14, Math.abs(bob), FACE - f.hit * 0.14); f.root.rotation.x = -f.down * 1.45; f.head.rotation.set(open ? 0.2 - f.hit * 0.6 : -f.hit * 0.3, (f.lean || 0) * f.hit * 0.6, open ? Math.sin(clock * 6) * 0.15 : 0); f.torso.rotation.y = 0;
    f.arms.forEach(a => { if (open || f.down) a.to.set(a.s * 0.46, 0.95, 0.2); else a.to.set(a.s * 0.17, 1.6 + bob, 0.4); }); f.mouth.scale.y = open ? 0.1 : 0.04;
    if (S.state === 'tell') { const left = S.tell - S.st, v = ease((0.24 - left) / 0.26), w = ease(S.st / (S.tell * 0.4)); if (S.atk === 'D') { const a = f.arms[1]; a.to.set(lerp(lerp(0.17, 1, w), -0.8, v), 1.7, lerp(0.15, 1.9, Math.sin(v * Math.PI))); f.torso.rotation.y = lerp(0.5 * w, -0.5, v); } else { const a = f.arms[S.atk === '<' ? 1 : 0]; a.to.set(a.s * lerp(0.4, 0.2, v), lerp(1.4, 1.66, v), lerp(lerp(0.4, -0.25, w), 2.2, v)); f.torso.rotation.y = -a.s * lerp(-0.4 * w, 0.4, v); } }
    pose(f, dt, S.state === 'tell' && S.tell - S.st < 0.24 ? 34 : 15);
  }
  function mine(dt) { for (const m of A.me) { m.t += dt; const out = m.t < 0.07 ? m.t / 0.07 : m.t < 0.25 ? 1 - ease((m.t - 0.07) / 0.18) : 0, bob = Math.sin(clock * 6 + m.s) * 0.015, x = camera.position.x + m.s * 0.42, y = camera.position.y - 0.5 + bob, z = 0.62; m.g.position.set(lerp(x, m.to.x, out), lerp(y, m.to.y, out), lerp(z, m.to.z + 0.1, out)); m.g.rotation.set(-0.25 * (1 - out), m.s * 0.25 * (1 - out), 0); } }
  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; S.x += (input.lean - S.x) * Math.min(1, dt * 14); if (S.phase === 'play') playing(dt); drawStrip();
    if (A.coach.root.visible) coachPose(dt); foePose(dt); const w = A.swing; for (const k of ['x', 'z']) { w['v' + k] = clamp(w['v' + k] - w[k] * 30 * dt, -1.6, 1.6) * Math.exp(-dt * 2.2); w[k] = clamp(w[k] + w['v' + k] * dt, -0.3, 0.3); } A.bag.rotation.set(-w.z, 0, w.x);
    crowdUp = Math.max(0, crowdUp - dt); A.crowd.forEach((g, i) => { g.position.y = Math.abs(Math.sin(clock * (crowdUp ? 11 : 2.2) + i * 2.1)) * (crowdUp ? 0.32 : 0.05); });
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 8 * dt; q.p.addScaledVector(q.v, dt); } PO.position.copy(q.p); PO.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 5) : 0); PO.updateMatrix(); A.parts.setMatrixAt(i, PO.matrix); }); A.parts.instanceMatrix.needsUpdate = true;
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), tall = asp < 1, fov = tall ? 74 : 55; if (camera.aspect !== asp || camera.fov !== fov) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    if (S.phase === 'idle') { const a = Math.sin(clock * 0.25) * 0.5 + 0.35; camera.position.set(Math.sin(a) * 3.4, 1.9, FACE + Math.cos(a) * 3.4); camera.lookAt(0, 1.35, FACE); return; }
    shake *= Math.exp(-dt * 9); S.dip = lerp(S.dip || 0, input.duck ? 1 : 0, Math.min(1, dt * 12)); const j = k => Math.sin(clock * k) * shake * 0.035; camera.position.set(S.x * 0.55 + j(71), EYE - S.dip * 0.6 + j(83), 1.6); camera.lookAt(S.x * 0.2, 1.64 - S.dip * 0.2, FACE); camera.rotateZ(-S.x * 0.09); mine(dt);
  }
  // Boxningen tolkar sina egna rörelser: snabba serier hinns inte med i de andra spelens tolkning.
  function track(lm, aspect, t) { const m = moves.update(lm, aspect, t); input.duck = m.duck; input.lean = m.lean; return m.punches.length ? { name: 'box ' + m.punches[0], hand: m.punches[0] } : null; }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; ui.boss(0); drawStrip(); } }, strike, track, jump: () => {}, K: () => level.sport, play: () => level.play, aim: () => 0, goal: () => 0 };
}
