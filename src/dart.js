// Dart för vuxna, på kvarterspuben Pilen. Rörelserna tolkas i dartmoves.js.
// Tre spelsätt: solo (301 på så få pilar som möjligt), duel (301, två spelare turas om) och bull (närmast mitten).
// Siktet är en ring. Pilen landar någonstans i den, och ringen krymper medan handen är stilla.
import { createDartMoves } from './dartmoves.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, u) => a + (b - a) * u, ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const DARK = 0x14202e, CORAL = 0xff6f61, MINT = 0x6fe8d2, GOLD = 0xffd23f, CREAM = 0xfff8ea, GREEN = 0x9df5a8, TEAM = [CORAL, MINT], SKIN = [0xffe0c2, 0xd9a383, 0x8d5a3c];
// Tavlan: radien är 1 och motsvarar 170 mm. Ringarna är lite bredare än på en riktig tavla.
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], MM = 170, B50 = 8 / MM, B25 = 19 / MM, T0 = 97 / MM, T1 = 109 / MM, D0 = 158 / MM, STEP = Math.PI / 10;
export const START = 301, TURN = 3, MOST = 30, SHOTS = 9;
export function region(x, y) {
  const r = Math.hypot(x, y), i = ((Math.round(Math.atan2(x, y) / STEP) % 20) + 20) % 20, n = ORDER[i];
  if (r > 1) return { pts: 0, name: 'UTANFÖR', r, i, mult: 0 }; if (r <= B50) return { pts: 50, name: 'BULLSEYE!', r, i, mult: 2, a: 0, b: B50 }; if (r <= B25) return { pts: 25, name: 'HALV BULL', r, i, mult: 1, a: B50, b: B25 };
  if (r >= T0 && r <= T1) return { pts: n * 3, name: 'TRIPPEL ' + n, r, i, mult: 3, a: T0, b: T1 }; if (r >= D0) return { pts: n * 2, name: 'DUBBEL ' + n, r, i, mult: 2, a: D0, b: 1 };
  return { pts: n, name: String(n), r, i, mult: 1, a: r < T0 ? B25 : T1, b: r < T0 ? T0 : D0 };
}
// Vad man kan sikta på för att gå ut med en enda pil. null när det inte går.
export const outOn = n => n === 50 ? 'BULLSEYE' : n === 25 ? 'HALV BULL' : n <= 20 ? String(n) : n <= 40 && n % 2 === 0 ? 'DUBBEL ' + n / 2 : n <= 60 && n % 3 === 0 ? 'TRIPPEL ' + n / 3 : null;
const mm = r => Math.round(r * MM), darts = n => `${n} ${n === 1 ? 'pil' : 'pilar'}`;
export const DARTS = [
  { id: 'd_301', name: '301', desc: 'Gå ner till noll på så få pilar som möjligt', play: 'solo', intro: ['301', 'Lyft pilen, håll stilla och kasta'], stars: (S, won) => !won ? 0 : S.tries <= 12 ? 3 : S.tries <= 20 ? 2 : 1, sum: S => S.left[0] ? `${S.left[0]} kvar efter ${darts(S.tries)}` : `ute på ${darts(S.tries)}`, tail: S => `bästa omgång ${S.best}` },
  { id: 'd_duell', name: '301 duell', desc: 'Två spelare turas om, först till noll vinner', play: 'duel', intro: ['301 DUELL', 'Tre pilar var, sedan byter ni'], stars: (S, won) => won ? 3 : 0, title: (S, won) => won ? `Spelare ${S.who + 1} vann!` : 'Ingen vann', sum: S => `ute på ${darts(S.thrown[S.who])}, motståndaren hade ${S.left[1 - S.who]} kvar`, tail: S => `bästa omgång ${S.best}` },
  { id: 'd_mitten', name: 'Närmast mitten', desc: 'Nio pilar, varje millimeter räknas', play: 'bull', tries: SHOTS, intro: ['NÄRMAST MITTEN', 'Ju närmare bullseye, desto mer poäng'], stars: S => three(S.score, 300, 500, 680), sum: S => S.near === null ? 'ingen pil nära' : `närmaste pilen ${mm(S.near)} mm från mitten`, tail: S => `snitt ${S.tries ? mm(S.total / S.tries) : 0} mm` },
].map(l => ({ ...l, kind: 'Dart', sport: 'dart', strike: 'throw' }));

const GAIN = { x: 1 / 0.36, y: 1 / 0.3 };              // så långt flyttas siktet när handen flyttas en bållängd
const WIDE = 0.2, TIGHT = 0.045, SET_S = 0.8, TIRED_S = 7; // ringens radie: direkt, när handen varit stilla i SET_S sekunder, och armen tröttnar efter TIRED_S
const PIN_MS = 200, MOVE_MS = 400, NEAR = 0.2, FLY = 0.28; // stilla så länge för att siktet ska fästa, och för att flytta det till ett nytt ställe
export function createDart(kit, ui, sfx) {
  const { THREE, renderer, canvas, cube, box, joint, mat, glow } = kit, camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 60), moves = createDartMoves();
  const S = { phase: 'idle', state: '', st: 0, t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, x: 0, hint: null, res: [], left: [START, START], thrown: [0, 0], who: 0, near: null, total: 0, side: 'right' };
  const input = { x: 0, hands: null }; let A, level, clock = 0, idleT = 0, crowdUp = 0, flash = 0, stuck = [], shot = null, before = START, turn = 0, rows = [[], []], next = null, zoom = 0, look = { x: 0, y: 0 };
  // Siktet: dot är handen just nu, pin är där ringen sitter. anchor är handens läge när siktet står mitt på tavlan, ett per spelare.
  let aim = null, dot = null, pin = null, steady = 0, trail = [], anchor = [null, null], hand = null, key = null, slowAt = 0, sideways = 0;

  // ---------- puben ----------
  function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.g = g; return t; }
  const M = new THREE.Matrix4(), C = new THREE.Color(), O = new THREE.Object3D(), OFF = new THREE.Matrix4().makeScale(0, 0, 0), css = c => '#' + C.set(c).getHexString();
  const plane = (w, h, m, x, y, z) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); A.scene.add(q); return q; };
  function boardArt(g) {
    const N = 1024, R = N / 2.6, c = N / 2, seg = (i, a, b, col) => { const s = (i - 0.5) * STEP - Math.PI / 2; g.beginPath(); g.arc(c, c, b * R, s, s + STEP); g.arc(c, c, a * R, s + STEP, s, true); g.closePath(); g.fillStyle = col; g.fill(); }, disc = (r, col) => { g.beginPath(); g.arc(c, c, r * R, 0, 7); g.fillStyle = col; g.fill(); };
    disc(1.29, '#0c1219'); disc(1.26, '#18222e'); for (let i = 0; i < 20; i++) { const odd = i % 2; seg(i, B25, D0, odd ? '#f3e3c0' : '#1c2733'); seg(i, T0, T1, odd ? '#2f9e6b' : '#e2483f'); seg(i, D0, 1, odd ? '#2f9e6b' : '#e2483f'); }
    disc(B25, '#2f9e6b'); disc(B50, '#e2483f'); g.strokeStyle = '#c9d2d8'; g.lineWidth = 2.5; for (const r of [B50, B25, T0, T1, D0, 1]) { g.beginPath(); g.arc(c, c, r * R, 0, 7); g.stroke(); } for (let i = 0; i < 20; i++) { const s = (i - 0.5) * STEP; g.beginPath(); g.moveTo(c + Math.sin(s) * B25 * R, c - Math.cos(s) * B25 * R); g.lineTo(c + Math.sin(s) * R, c - Math.cos(s) * R); g.stroke(); }
    g.fillStyle = '#fff8ea'; g.font = '700 62px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ORDER.forEach((n, i) => g.fillText(n, c + Math.sin(i * STEP) * R * 1.13, c - Math.cos(i * STEP) * R * 1.13 + 3));
  }
  function dart(into, col) { // spetsen i origo, pilen pekar mot -z
    const d = joint(into, 0, 0, 0); box(d, 0.012, 0.012, 0.14, 0, 0, 0.05, mat(0xdfe6ea)); box(d, 0.05, 0.05, 0.2, 0, 0, 0.21, mat(0x8a97a3)); for (let i = 0; i < 3; i++) box(d, 0.056, 0.056, 0.02, 0, 0, 0.15 + i * 0.06, mat(GOLD)); box(d, 0.024, 0.024, 0.14, 0, 0, 0.38, mat(DARK));
    d.fl = [box(d, 0.17, 0.008, 0.16, 0, 0, 0.51, glow(col)), box(d, 0.008, 0.17, 0.16, 0, 0, 0.51, glow(col))]; return d;
  }
  function pub() {
    if (A) return; const scene = new THREE.Scene(), a = A = { scene, crowd: [], lamps: [] }, r = rng(77);
    scene.background = new THREE.Color(0x1d1420); scene.add(new THREE.HemisphereLight(0xffe9cf, 0x4a3046, 1.7)); const sun = new THREE.DirectionalLight(0xffe2b0, 1.9); sun.position.set(-1.5, 4, 5); scene.add(sun);
    const wall = paint(1024, 512, g => { g.fillStyle = '#5b2f33'; g.fillRect(0, 0, 1024, 512); for (let y = 0; y < 512; y += 22) for (let x = -((y / 22) % 2) * 26; x < 1024; x += 52) { g.fillStyle = ['#7d3f3c', '#874641', '#743936', '#8f4c44'][r() * 4 | 0]; g.fillRect(x + 1, y + 1, 49, 19); g.fillStyle = '#ffffff10'; g.fillRect(x + 1, y + 1, 49, 3); }
      const l = g.createRadialGradient(512, 230, 60, 512, 250, 480); l.addColorStop(0, '#ffd98a55'); l.addColorStop(0.5, '#ffb35a18'); l.addColorStop(1, '#120a18b0'); g.fillStyle = l; g.fillRect(0, 0, 1024, 512); });
    plane(12, 6, new THREE.MeshBasicMaterial({ map: wall }), 0, 0.1, -0.12);
    // panel nertill, hylla och en rund träram bakom tavlan
    for (let i = -14; i <= 14; i++) box(scene, 0.4, 1.4, 0.08, i * 0.42, -2.12, -0.06, mat(i % 2 ? 0x4a2c26 : 0x53322a)); box(scene, 12, 0.09, 0.16, 0, -1.39, 0, mat(0x6d4334));
    const wood = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.06, 40).rotateX(Math.PI / 2), mat(0x6d4334)); wood.position.z = -0.075; scene.add(wood);
    a.board = plane(2.6, 2.6, new THREE.MeshBasicMaterial({ map: paint(1024, 1024, boardArt), transparent: true }), 0, 0, 0);
    // griffeltavlorna: poängen i rummet
    a.slate = [-1, 1].map(s => { const t = paint(300, 400, () => {}); box(scene, 1.0, 1.32, 0.05, s * 1.95, 0.4, -0.05, mat(0x8a5a3c)); plane(0.92, 1.24, new THREE.MeshBasicMaterial({ map: t }), s * 1.95, 0.4, -0.02); const n = box(scene, 1.0, 0.05, 0.05, s * 1.95, 1.1, 0, new THREE.MeshBasicMaterial({ color: GOLD })); a.lamps.push(n.material); return t; });
    // stamgästerna
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const g = joint(scene, s * (1.62 + i * 0.52), -1.28 - i * 0.06, 0.5 - i * 0.2); box(g, 0.36, 0.42, 0.26, 0, -0.2, 0, mat([0x3d6f8c, 0xc9584d, 0x5d8f5a, 0x7a5aa0][i * 2 + (s > 0)])); box(g, 0.28, 0.28, 0.26, 0, 0.16, 0, mat(SKIN[(i + (s > 0)) % 3])); box(g, 0.3, 0.09, 0.28, 0, 0.31, -0.01, mat([0x3a2618, 0xd9a441, 0x1c1c22, 0xa8552f][i + (s > 0) * 2])); for (const e of [-0.06, 0.06]) box(g, 0.035, 0.05, 0.02, e, 0.17, 0.135, mat(DARK)); box(g, 0.1, 0.03, 0.02, 0, 0.07, 0.135, mat(0x8c3b50)); box(g, 0.09, 0.13, 0.09, -s * 0.24, -0.08, 0.12, mat(GOLD)); box(g, 0.1, 0.04, 0.1, -s * 0.24, 0.0, 0.12, mat(CREAM)); a.crowd.push(g); }
    // siktet
    const flat = (g, c, o) => { const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false })); q.renderOrder = 5; scene.add(q); return q; };
    a.halo = flat(new THREE.RingGeometry(0.9, 1.32, 40), DARK, 0.75); a.ring = flat(new THREE.RingGeometry(1, 1.2, 40), CREAM, 1); a.ring.renderOrder = 6; a.cross = flat(new THREE.CircleGeometry(0.014, 12), CREAM, 1); a.cross.renderOrder = 7; a.dot = flat(new THREE.PlaneGeometry(0.05, 0.05), GOLD, 0.9); a.dot.renderOrder = 7; a.lit = flat(new THREE.RingGeometry(0.1, 0.2, 8), CREAM, 0); a.lit.renderOrder = 1; a.lit.position.z = 0.004;
    a.darts = TEAM.map(c => Array.from({ length: TURN }, () => dart(scene, c))); a.held = TEAM.map(c => dart(scene, c)); a.fist = joint(scene, 0, 0, 0); box(a.fist, 0.1, 0.1, 0.1, 0, -0.07, 0.24, mat(SKIN[0])); for (let i = 0; i < 2; i++) box(a.fist, 0.035, 0.1, 0.04, -0.02 + i * 0.04, -0.02, 0.18 + i * 0.03, mat(SKIN[0])); box(a.fist, 0.12, 0.12, 0.2, 0, -0.1, 0.4, mat(0x3d6f8c));
    a.parts = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial(), 60); a.parts.frustumCulled = false; scene.add(a.parts); a.pp = Array.from({ length: 60 }, (_, i) => { a.parts.setMatrixAt(i, OFF); a.parts.setColorAt(i, C.set(0xffffff)); return { life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 }; }); a.pi = 0;
  }
  function burst(x, y, cols, n, power) { for (let i = 0; i < n; i++) { const q = A.pp[A.pi]; q.life = 0.4 + Math.random() * 0.6; q.s = 0.015 + Math.random() * 0.03; q.p.set(x, y, 0.05); q.v.set((Math.random() - 0.5) * power, (Math.random() - 0.2) * power, Math.random() * power * 0.7); A.parts.setColorAt(A.pi, C.set(cols[Math.random() * cols.length | 0])); A.pi = (A.pi + 1) % 60; } A.parts.instanceColor.needsUpdate = true; }

  // ---------- poängtavlorna ----------
  function slate(i, head, big, lines, on) {
    const t = A.slate[i], g = t.g; g.fillStyle = on ? '#24443c' : '#1c2f2d'; g.fillRect(0, 0, 300, 400); g.fillStyle = '#ffffff0c'; for (let k = 0; k < 5; k++) g.fillRect(20 + k * 13, 60 + k * 62, 230, 22); g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = (s, y, px, col) => { do g.font = `700 ${px}px Arial, Helvetica, sans-serif`; while (g.measureText(s).width > 272 && (px -= 2) > 10); g.fillStyle = col; g.fillText(s, 150, y); }; text(head, 38, 38, on ? '#ffd23f' : '#b9c4b8'); if (big !== null) text(String(big), 122, 116, on ? '#fff8ea' : '#b9c4b8'); lines.forEach((s, k) => s && text(s, (big === null ? 100 : 214) + k * 42, 34, k === lines.length - 1 && on ? '#9df5a8' : '#d5ddd0')); t.needsUpdate = true; A.lamps[i].color.set(on ? GOLD : 0x5a4636);
  }
  function slates() {
    if (!A) return; const p = level?.play; if (S.phase === 'idle' || !p) { slate(0, 'KVÄLLENS SPEL', null, ['301', '301 DUELL', 'NÄRMAST', 'MITTEN'], true); slate(1, 'PUBEN PILEN', null, ['TRE PILAR', 'I TAGET', '', 'VÄLKOMMEN'], true); return; }
    const last = i => rows[i].slice(-3), out = i => { const o = outOn(S.left[i]); return S.left[i] && o ? 'SIKTA: ' + o : ''; };
    if (p === 'solo') { slate(0, 'KVAR', S.left[0], [`PIL ${S.tries} AV ${MOST}`, '', '', out(0)], true); slate(1, 'OMGÅNGAR', null, rows[0].slice(-7), true); }
    else if (p === 'duel') for (const i of [0, 1]) slate(i, 'SPELARE ' + (i + 1), S.left[i], [...last(i), ...Array(3 - last(i).length).fill(''), out(i)], S.who === i);
    else { slate(0, 'POÄNG', S.score, [`PIL ${S.tries} AV ${SHOTS}`, '', S.near === null ? '' : 'NÄRMAST', S.near === null ? '' : mm(S.near) + ' MM'], true); slate(1, 'PILARNA', null, rows[0].slice(-7), true); }
  }

  // ---------- spelets gång ----------
  const set = s => { S.state = s; S.st = 0; }, hint = k => { if (k !== S.hint) { S.hint = k; ui.hint(k); } };
  const low = () => document.getElementById('hud')?.classList.toggle('dart', S.phase !== 'idle'); // egna platser och siffror i Arial, för i spelets typsnitt liknar 2 en 5
  const shown = () => level.play === 'bull' ? S.score : S.left[S.who];
  function unaim() { pin = dot = hand = null; trail = []; steady = 0; }
  function end(won) { S.phase = won ? 'won' : 'lost'; hint(null); if (level.play !== 'bull') { const n = S.thrown[S.who]; S.score = won ? Math.max(100, 1000 - n * 25) : START - Math.min(...S.left); } ui.end(won, S, level); }
  function show() { pub(); S.phase = 'idle'; stuck = []; shot = null; unaim(); set('show'); slates(); low(); const put = (x, y) => stuck.push(make(x, y, stuck.length, 0)); put(0.02, 0.6); put(-0.16, 0.1); put(0.33, -0.2); }
  function start(lv) {
    level = lv; pub(); Object.assign(S, { phase: 'play', t: 0, score: 0, goals: 0, tries: 0, hits: 0, hurt: 0, hearts: 5, combo: 0, best: 0, x: 0, res: [], left: [START, START], thrown: [0, 0], who: 0, near: null, total: 0 });
    stuck = []; shot = next = key = aim = null; rows = [[], []]; anchor = [null, null]; before = START; turn = idleT = zoom = sideways = 0; look = { x: 0, y: 0 }; unaim(); moves.reset(); input.x = 0; input.hands = null;
    ui.boss(0); ui.time(null); ui.score(shown(), 0); ui.dots([], TURN); hint(null); ui.begin(); ui.banner(...lv.intro); sfx.play('whistle'); set('intro'); slates(); low();
  }
  const spread = () => { const u = ease(steady / SET_S), tired = ease((steady - TIRED_S) / 3); return lerp(lerp(WIDE, TIGHT, u), 0.16, tired); };
  const make = (x, y, i, who) => ({ x, y, i, who, rx: 0.32 + Math.random() * 0.14, ry: (Math.random() - 0.5) * 0.3, rz: Math.random() * 1.5, wob: 0 });
  function strike(hit) {
    if (S.phase !== 'play' || S.state !== 'ready' || !pin || S.st < 0.1) return false; const a = Math.random() * Math.PI * 2, r = spread() * Math.sqrt(Math.random()), at = trail[0] || pin, x = at.x + Math.cos(a) * r, y = at.y + Math.sin(a) * r; // ringens plats en liten stund innan handen började röra sig, för den sjunker lite när pilen dras tillbaka
    if (hit?.side) S.side = hit.side; S.tries++; S.thrown[S.who]++; idleT = 0; hint(null); shot = { ...make(x, y, S.res.length, S.who), from: heldAt() }; unaim(); set('fly'); sfx.play('swing'); return true;
  }
  function land() {
    const q = shot, h = region(q.x, q.y), miss = !h.pts; q.wob = 1; if (Math.hypot(q.x, q.y) < 1.38) stuck.push(q); shot = null; sfx.play(miss ? 'aww' : 'dart'); S.res.push(!miss); if (miss) S.hurt++; else S.hits++; ui.dots(S.res, TURN); set('hit'); zoom = 1; look = { x: q.x, y: q.y };
    if (!miss) { lit(h); burst(q.x, q.y, [CREAM, GOLD, h.mult > 1 ? CORAL : CREAM], h.mult > 1 ? 16 : 6, 1.6); } const big = h.mult === 3 || h.pts === 50; if (big) { crowdUp = 1.4; flash = 1; sfx.play('cheer'); } else if (h.mult === 2) { crowdUp = 0.8; sfx.play('gold'); }
    if (level.play === 'bull') { const d = Math.min(h.r, 1.2), p = Math.max(0, Math.round(100 - d * MM * 1.2)); S.total += d; S.score += p; if (S.near === null || d < S.near) S.near = d; if (h.pts === 50) S.goals++; if (p >= 80 && !big) crowdUp = 0.8; rows[0].push(`${mm(d)} MM  +${p}`); ui.pop(`${mm(d)} MM! +${p}`); next = S.tries >= SHOTS ? 'end' : S.res.length >= TURN ? 'pull' : null; ui.score(S.score, 0); slates(); return; }
    const w = S.who, now = S.left[w] - h.pts; S.goals += h.mult > 1; turn += h.pts;
    if (now < 0) { S.left[w] = before; turn = 0; rows[w].push('TJOCK'); ui.pop(`${h.name}, TJOCK!`); sfx.play('low'); next = 'pull'; } // för mycket: omgången räknas inte
    else { S.left[w] = now; ui.pop(h.mult > 1 && h.pts !== 50 && h.pts !== 25 ? `${h.name}! ${h.pts}` : miss ? h.name + '!' : h.pts === 50 ? h.name + ' 50' : h.name); next = !now ? 'end' : S.res.length >= TURN ? 'pull' : null; if (next) { S.best = Math.max(S.best, turn); rows[w].push(String(turn)); } }
    if (!now) { crowdUp = 3; flash = 2; sfx.play('cheer'); burst(q.x, q.y, [CORAL, GOLD, MINT, CREAM], 44, 3); } ui.score(S.left[w], 0); slates();
  }
  function lit(h) { A.lit.geometry.dispose(); const full = h.r <= B25; A.lit.geometry = new THREE.RingGeometry(h.a, h.b, full ? 32 : 8, 1, full ? 0 : Math.PI / 2 - (h.i + 0.5) * STEP, full ? Math.PI * 2 : STEP); A.lit.material.opacity = 0.75; }
  function turnOver() { // pilarna dras ut, och i duellen är det nästa spelares tur
    stuck = []; S.res = []; ui.dots([], TURN); sfx.play('catch'); if (level.play === 'solo' && S.tries >= MOST) { end(false); return; } turn = 0; unaim();
    if (level.play === 'duel') { S.who = 1 - S.who; ui.banner('SPELARE ' + (S.who + 1), S.left[S.who] + ' kvar'); sfx.play('wave'); moves.reset(); aim = null; set('swap'); } else set('ready'); before = S.left[S.who]; ui.score(shown(), 0); slates();
  }
  function playing(dt) {
    const st = S.state;
    if (st === 'intro') { if (S.st > 2.2) set('ready'); } else if (st === 'swap') { if (S.st > 2) set('ready'); }
    else if (st === 'fly') { if (S.st >= FLY) land(); }
    else if (st === 'hit') { if (S.st > (next === 'end' ? 1.3 : next ? 1.5 : 0.8)) { const n = next; next = null; if (n === 'end') end(true); else if (n) turnOver(); else set('ready'); } }
    else { idleT += dt; if (idleT > 120) { end(false); return; }
      const up = key || hand; hint(sideways > 0.7 && !key ? 'turn' : aim?.hand && !aim.low && !key ? S.st > 0.5 ? 'fetch' : null : !up ? S.st > 0.5 ? 'lift' : null : pin && steady > SET_S * 0.8 ? 'dart' : 'still');
      if (slowAt && clock - slowAt > 0.45) { slowAt = 0; if (!S.pop || clock - S.pop > 4) { S.pop = clock; ui.pop('KASTA SNABBARE!'); } } }
  }

  // ---------- sikta ----------
  function track(lm, aspect, t) {
    const r = moves.update(lm, aspect, t); if (!r) { sideways = 0; aim = null; return null; } key = null; sideways = r.turned && r.hand ? sideways + 0.033 : 0; const dt = aim ? clamp((t - aim.t) / 1000, 0, 0.1) : 0; aim = { hand: r.hand, low: r.low, t };
    if (S.phase !== 'play' || S.state !== 'ready') { unaim(); return null; }
    if (r.lost) return null; // siktet står kvar tills handen hittas igen
    if (r.throw !== null) { slowAt = 0; return { name: 'pil', side: r.hand, power: r.throw }; } // strike använder ringen som den satt innan kastet
    if (r.weak && pin) slowAt = clock; if (!r.hand || !r.low || r.turned) { unaim(); return null; }
    if (hand && hand.k !== r.hand) unaim(); S.side = r.hand;
    if (!hand) hand = { k: r.hand, x: r.x, y: r.y }; else { const f = clamp(Math.hypot(r.x - hand.x, r.y - hand.y) * 5, 0.14, 0.8); hand.x += (r.x - hand.x) * f; hand.y += (r.y - hand.y) * f; } // lugnt när handen är stilla, snabbt annars
    let a = anchor[S.who]; if (!a || a.k !== r.hand) { if (r.still < PIN_MS) return null; const s = Math.random() < 0.5 ? -1 : 1; a = anchor[S.who] = { k: r.hand, x: hand.x - s * 0.4 / GAIN.x, y: hand.y - 0.35 / GAIN.y }; } // första gången hamnar siktet snett ovanför mitten
    dot = { x: (hand.x - a.x) * GAIN.x, y: (hand.y - a.y) * GAIN.y }; const far = Math.hypot(dot.x, dot.y);
    if (far > 1.15 && r.still >= PIN_MS) { const u = 1 - 1.15 / far; a.x += dot.x * u / GAIN.x; a.y += dot.y * u / GAIN.y; dot.x -= dot.x * u; dot.y -= dot.y * u; } // siktet stannar vid kanten och tavlan följer med handen
    if (r.still >= PIN_MS) { const d = pin ? Math.hypot(dot.x - pin.x, dot.y - pin.y) : 9; if (d < NEAR) { pin.x += (dot.x - pin.x) * 0.5; pin.y += (dot.y - pin.y) * 0.5; steady += dt; } else if (!pin || r.still >= MOVE_MS) { pin = { ...dot }; steady = 0.1; trail = []; sfx.play('hover'); } if (pin) trail.push({ ...pin, t }); while (trail.length > 1 && t - trail[1].t >= 200) trail.shift(); }
    return null;
  }
  // Tangentbordet: pilarna flyttar siktet, som gungar lite av sig självt.
  function keys(dx, dy, dt) {
    if (S.phase !== 'play' || S.state !== 'ready') { pin = null; return; } key = key || { x: -0.4, y: 0.35 }; key.x = clamp(key.x + dx * dt * 0.6, -1.1, 1.1); key.y = clamp(key.y + dy * dt * 0.6, -1.1, 1.1);
    pin = { x: key.x + Math.sin(clock * 1.9) * 0.035 + Math.sin(clock * 3.1) * 0.02, y: key.y + Math.cos(clock * 2.3) * 0.035 + Math.sin(clock * 3.7) * 0.02 }; dot = { ...pin }; steady = dx || dy ? Math.max(0, steady - dt * 1.5) : steady + dt;
  }

  // ---------- bild ----------
  const side = () => S.side === 'left' ? -1 : 1, heldAt = () => ({ x: side() * 0.5 + (dot?.x || 0) * 0.08, y: -0.42 + (dot?.y || 0) * 0.08, z: 2.35 });
  function drawAim() {
    const on = !!pin && S.state === 'ready' && S.phase === 'play', good = on && steady > SET_S * 0.8, r = on ? spread() : 1; A.ring.visible = A.halo.visible = A.cross.visible = on; A.dot.visible = on && dot && Math.hypot(dot.x - pin.x, dot.y - pin.y) > 0.07;
    if (on) { A.ring.position.set(pin.x, pin.y, 0.03); A.halo.position.copy(A.ring.position); A.cross.position.copy(A.ring.position); A.ring.scale.setScalar(r); A.halo.scale.setScalar(r); A.ring.material.color.set(steady > TIRED_S + 0.5 ? CORAL : good ? GREEN : CREAM); if (A.dot.visible) A.dot.position.set(dot.x, dot.y, 0.03); }
  }
  function drawDarts(dt) {
    A.darts.forEach((D, w) => D.forEach((d, i) => { const q = stuck.find(q => q.i === i && q.who === w); d.visible = !!q; if (q) { q.wob = Math.max(0, q.wob - dt * 2.4); d.position.set(q.x, q.y, 0); d.rotation.set(q.rx + Math.sin(clock * 55) * q.wob * 0.14, q.ry, q.rz * 0); d.scale.setScalar(0.72); } }));
    const up = S.phase === 'play' && S.state === 'ready' && (key || hand); A.held.forEach((d, w) => { d.visible = S.phase === 'play' && w === S.who && (!!up || !!shot); }); const d = A.held[S.who]; A.fist.visible = !!up; if (!d.visible) return;
    if (shot) { const u = clamp(S.st / FLY, 0, 1), f = shot.from; d.position.set(lerp(f.x, shot.x, u), lerp(f.y, shot.y, u) + Math.sin(u * Math.PI) * 0.14, lerp(f.z, 0, u)); d.rotation.set(lerp(-0.25, shot.rx, u), lerp(0, shot.ry, u), u * 9); d.scale.setScalar(0.72); }
    else { const h = heldAt(); d.position.set(h.x, h.y, h.z + ease(steady / SET_S) * 0.08); d.rotation.set(-0.16, -side() * 0.12, 0); d.scale.setScalar(0.72); A.fist.position.copy(d.position); A.fist.rotation.copy(d.rotation); A.fist.scale.setScalar(0.8); }
  }
  function step(dt) {
    dt = Math.min(dt, 0.05); clock += dt; S.t += dt; S.st += dt; if (S.phase === 'play') playing(dt); drawAim(); drawDarts(dt); crowdUp = Math.max(0, crowdUp - dt); flash = Math.max(0, flash - dt);
    A.lit.material.opacity = Math.max(0, A.lit.material.opacity - dt * 0.8); A.lit.visible = A.lit.material.opacity > 0.01; A.crowd.forEach((g, i) => { g.position.y = -1.3 + Math.abs(Math.sin(clock * (crowdUp ? 10 : 1.7) + i * 1.7)) * (crowdUp ? 0.13 : 0.02); }); if (flash) A.lamps.forEach((m, i) => m.color.set([GOLD, CORAL, MINT][(clock * 9 + i | 0) % 3])); else if (S.lampOn !== S.who + S.phase) { S.lampOn = S.who + S.phase; A.lamps.forEach((m, i) => m.color.set(level?.play !== 'duel' || S.phase === 'idle' || i === S.who ? GOLD : 0x5a4636)); }
    A.pp.forEach((q, i) => { if (q.life > 0) { q.life -= dt; q.v.y -= 4 * dt; q.p.addScaledVector(q.v, dt); O.position.copy(q.p); O.scale.setScalar(q.s * Math.min(1, Math.max(0, q.life) * 4)); O.updateMatrix(); A.parts.setMatrixAt(i, O.matrix); } else A.parts.setMatrixAt(i, OFF); }); A.parts.instanceMatrix.needsUpdate = true;
    // kameran: tavlan fyller bilden, och den går närmare där pilen satte sig
    const asp = (canvas.clientWidth || 1280) / (canvas.clientHeight || 720), D = 3.9, half = Math.max(1.55, 1.36 / asp), fov = Math.atan(half / D) * 360 / Math.PI; if (camera.aspect !== asp || Math.abs(camera.fov - fov) > 0.01) { camera.aspect = asp; camera.fov = fov; camera.updateProjectionMatrix(); }
    if (S.phase === 'idle') { camera.position.set(Math.sin(clock * 0.25) * 0.9, 0.1, 4.3); camera.lookAt(0, -0.05, 0); return; }
    const hold = S.state === 'hit' && S.st < 0.95; zoom = hold ? 1 : Math.max(0, zoom - dt * 3); A.z = lerp(A.z || 0, zoom, Math.min(1, dt * 9)); const z = ease(A.z); camera.position.set(look.x * 0.75 * z, lerp(-0.12, look.y * 0.75 + 0.1, z), lerp(D, 2.3, z)); camera.lookAt(look.x * 0.75 * z, lerp(-0.12, look.y * 0.75 - 0.04, z), 0);
  }
  return { S, input, start, show, step, render: () => renderer.render(A.scene, camera), stop: () => { if (A) { S.phase = 'idle'; ui.hint(null); S.hint = null; unaim(); low(); } }, strike, track, keys, jump: () => {}, K: () => level.sport, play: () => level.play, aimed: () => ({ at: trail[0] || pin, pin, dot, steady, r: pin ? spread() : null, hand }), pinAt: (x, y, s = 2) => { pin = { x, y }; dot = { x, y }; steady = s; } };
}
