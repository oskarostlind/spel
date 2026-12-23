import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { createGame } from './game.js';
import { createMoves, framing } from './moves.js';
import { createSound } from './sound.js';

const $ = id => document.getElementById(id), sfx = createSound();
const HINT = { punch: 'SLÅ!', duck: 'DUCKA!', jump: 'HOPPA!', side: 'KLIV ÅT SIDAN!' };
let popT, banT, mode = 'menu', handsSince = 0;
const replay = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
const ui = {
  score: (s, c) => { $('score').textContent = s; $('combo').textContent = c >= 3 ? c + ' i rad' : ''; },
  hearts: n => { $('hearts').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); $('hearts').setAttribute('aria-label', n + ' liv kvar'); },
  pop: t => { $('pop').textContent = t; replay($('pop'), 'go'); },
  hint: k => { $('hint').textContent = k ? HINT[k] : ''; $('hint').className = k || ''; },
  banner: (a, b) => { $('ban1').textContent = a; $('ban2').textContent = b; replay($('banner'), 'go'); },
  hurt: () => replay($('hurt'), 'go'), boss: f => { $('boss').hidden = !f; $('bossbar').style.transform = `scaleX(${f})`; },
  begin: () => { document.body.dataset.mode = 'play'; },
  end: (won, S) => { setTimeout(() => { document.body.dataset.mode = 'end'; game.showHero(won ? 'cheer' : 'idle', innerWidth > innerHeight ? -3 : 0); }, won ? 1400 : 500); $('endT').textContent = won ? 'Du klarade banan!' : 'Nästan!'; $('endS').textContent = `${S.score} poäng, ${S.hits} slag, bästa rad ${S.best}`;
    $('endH').textContent = mode === 'cam' ? 'Sträck upp båda händerna för att köra igen' : 'Tryck på mellanslag för att köra igen'; sfx.music(false); handsSince = 0; },
};
const game = createGame($('view'), ui, sfx), moves = createMoves();
addEventListener('resize', game.resize);
function begin() { game.showHero(null); sfx.music(true); game.start(); }

// ---------- tangentbord ----------
const keys = new Set(); let alt = 0;
addEventListener('keydown', e => {
  if (e.repeat || mode !== 'keys') return; keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); if (document.body.dataset.mode === 'end') return begin(); game.punch(alt++ % 2 ? 'left' : 'right'); }
  if (e.code === 'KeyF') game.punch('left'); if (e.code === 'KeyJ') game.punch('right');
  if (e.code === 'ArrowUp') { e.preventDefault(); game.jump(); } sync();
});
addEventListener('keyup', e => { keys.delete(e.code); if (mode === 'keys') sync(); });
function sync() { game.input.duck = keys.has('ArrowDown'); game.input.x = (keys.has('ArrowRight') ? 1.5 : 0) - (keys.has('ArrowLeft') ? 1.5 : 0); }
$('keys').onclick = () => { sfx.unlock(); mode = document.body.dataset.in = 'keys'; begin(); };
$('again').onclick = begin;

// ---------- kamera ----------
let landmarker, video = $('cam'), lastTime = -1;
const status = (t, p, sub = '') => { $('calT').textContent = t; $('calS').textContent = sub; if (p !== undefined) $('calP').style.transform = `scaleX(${p})`; };
// Enfilsversionen har tillgångarna inbakade, webbversionen hämtar dem från assets/.
async function asset(id, file) {
  const s = $(id);
  if (!s) { const r = await fetch('assets/' + file); if (!r.ok) throw new Error(file + ': ' + r.status); return new Uint8Array(await r.arrayBuffer()); }
  const b = atob(s.textContent), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a;
}
async function loadPose() {
  if (landmarker) return;
  const [js, wasm, model] = await Promise.all([asset('a-loader', 'vision.js'), asset('a-wasm', 'vision.wasm'), asset('a-model', 'pose.task')]);
  const url = (data, type) => URL.createObjectURL(new Blob([data], { type }));
  const fileset = { wasmLoaderPath: url(js, 'text/javascript'), wasmBinaryPath: url(wasm, 'application/wasm') };
  const make = delegate => PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 });
  try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
}
$('start').onclick = async () => {
  sfx.unlock(); $('err').textContent = '';
  if (!navigator.mediaDevices?.getUserMedia) { $('err').textContent = 'Webbläsaren ger inte sidan kameran. Öppna filen i Chrome på en dator.'; return; }
  document.body.dataset.mode = 'cal'; resetCheck(); status('Startar kameran', 0);
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    await video.play();
  } catch (e) { document.body.dataset.mode = 'menu'; $('err').textContent = e.name === 'NotAllowedError' ? 'Kameran är blockerad. Tillåt den i webbläsaren och försök igen.' : 'Hittar ingen kamera. Anslut en, eller testa med tangentbordet.'; return; }
  status('Laddar rörelsetolkningen', 0); await new Promise(r => setTimeout(r, 50));
  try { await loadPose(); } catch (e) { document.body.dataset.mode = 'menu'; $('err').textContent = 'Rörelsetolkningen startade inte. Testa med tangentbordet.'; console.error(e); return; }
  moves.reset(); mode = document.body.dataset.in = 'cam';
};
const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawFigure(lm) { // bara en streckgubbe visas, aldrig själva kamerabilden
  const c = $('fig'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); if (!lm) return;
  const X = p => (1 - p.x) * c.width, Y = p => p.y * c.height; g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = '#ffd23f'; g.fillStyle = '#ffd23f';
  for (const [a, b] of BONES) { g.beginPath(); g.moveTo(X(lm[a]), Y(lm[a])); g.lineTo(X(lm[b]), Y(lm[b])); g.stroke(); }
  g.beginPath(); g.arc(X(lm[0]), Y(lm[0]), 13, 0, 7); g.fill();
}
// ---------- kamerakontroll: spelaren visar varje rörelse innan banan börjar ----------
const FRAME = { none: ['Ställ dig framför kameran', 'Hela kroppen ska synas'], back: ['Backa lite', 'Både huvud och fötter ska synas'], closer: ['Kom lite närmare', 'Du är för långt bort'], up: ['Vinkla upp kameran', 'Huvudet hamnar utanför bilden'], down: ['Vinkla ner kameran', 'Benen hamnar utanför bilden'], goLeft: ['Kliv åt vänster', 'Ställ dig mitt i bilden'], goRight: ['Kliv åt höger', 'Ställ dig mitt i bilden'] };
const STEPS = [
  { id: 'punch', name: 'Slag', title: 'Slå framåt', need: 3, tip: 'Slå snabbt i axelhöjd, som Kubbe', done: m => m.punches.length },
  { id: 'duck', name: 'Ducka', title: 'Ducka', need: 1, tip: 'Böj på knäna så att axlarna kommer ner', done: m => m.duck },
  { id: 'jump', name: 'Hoppa', title: 'Hoppa', need: 1, tip: 'Hoppa rakt upp med hela kroppen', done: m => m.jump },
  { id: 'left', name: 'Vänster', title: 'Kliv åt vänster', need: 1, tip: 'Ta ett stort steg', done: m => m.x < -0.8 },
  { id: 'right', name: 'Höger', title: 'Kliv åt höger', need: 1, tip: 'Ta ett stort steg', done: m => m.x > 0.8 },
];
const TIP_MS = 9000, GIVE_UP_MS = 25000;
let ck;
function drawSteps() { $('steps').innerHTML = STEPS.map((s, i) => `<li class="${ck.res[i] || (ck.i === i ? 'now' : '')}">${s.name}${ck.res[i] === 'ok' ? ' ✓' : ck.res[i] === 'miss' ? ' ✕' : s.need > 1 && ck.i === i ? ` ${ck.n}/${s.need}` : ''}</li>`).join(''); }
function resetCheck() { ck = { i: -1, n: 0, res: [], t0: 0, pause: 0, bad: 0, issue: null }; drawSteps(); game.showHero('idle'); }
function nextStep(t) {
  ck.i++; ck.n = 0; ck.t0 = t; drawSteps(); const s = STEPS[ck.i];
  if (s) { game.showHero(s.id); status(s.title, 0, 'Gör som Kubbe'); return; }
  const miss = STEPS.filter((_, i) => ck.res[i] === 'miss').map(x => x.name.toLowerCase()); game.showHero('cheer');
  status(miss.length ? 'Nu kör vi ändå!' : 'Kameran står bra!', 1, miss.length ? `Kameran missade: ${miss.join(', ')}. Mer ljus eller ett steg bakåt brukar hjälpa.` : 'Banan börjar strax');
  ck.end = t + (miss.length ? 5000 : 2200); sfx.play('win');
}
function check(m, lm, t, was) {
  if (ck.end) { if (t > ck.end) begin(); return; }
  if (ck.i < 0) { // 1. rätt plats, 2. stå still
    let f = framing(lm); if (f && f !== 'none') { ck.tight ||= t; if (t - ck.tight > 18000) f = null; } // trångt rum: gå vidare ändå
    if (f !== ck.issue) { ck.issue = f; ck.since = t; }
    if (f) { if (t - ck.since > 250) status(FRAME[f][0], 0, FRAME[f][1]); if (!was) moves.reset(); else if (t - ck.since > 1500) moves.reset(); return; }
    if (m.calibrated) { sfx.play('dodge'); nextStep(t); } else status('Stå still', m.progress, 'Alldeles strax klart');
    return;
  }
  const s = STEPS[ck.i]; if (ck.pause) { if (t > ck.pause) { ck.pause = 0; nextStep(t); } return; }
  const left = t - ck.t0; if (left < 350) return; // rörelsen från förra steget ska inte räknas
  if (s.done(m)) { ck.n += 1; sfx.play(s.id === 'punch' ? 'hit' : 'dodge'); drawSteps(); }
  if (ck.n >= s.need) { ck.res[ck.i] = 'ok'; status('Bra!', 1); drawSteps(); ck.pause = t + 900; return; }
  if (left > GIVE_UP_MS) { ck.res[ck.i] = 'miss'; nextStep(t); return; }
  status(s.title, ck.n / s.need, !m.visible ? 'Jag ser dig inte, kliv in i bilden' : left > TIP_MS ? s.tip : 'Gör som Kubbe');
}
$('skip').onclick = () => { if (mode === 'cam') begin(); };
const log = [];
function onPose(lm, world, aspect, t) {
  const fw = Math.round(240 * aspect); if ($('fig').width !== fw) $('fig').width = fw;
  const was = !!moves.base, m = moves.update(lm, world, aspect, t); drawFigure(lm);
  const st = document.body.dataset.mode;
  if (st === 'cal') { check(m, lm, t, was); return; }
  $('lost').hidden = m.visible || st !== 'play';
  game.input.x = m.x; game.input.duck = m.duck; if (m.jump) { game.jump(); log.push([t, 'jump']); } for (const p of m.punches) { game.punch(p); log.push([t, p]); }
  if (m.duck) log.push([t, 'duck']);
  if (st === 'end') { if (!m.handsUp) handsSince = 0; else if (!handsSince) handsSince = t; else if (t - handsSince > 700) begin(); }
}
function poll(now) {
  if (mode !== 'cam' || video.readyState < 2 || video.currentTime === lastTime) return;
  lastTime = video.currentTime; const r = landmarker.detectForVideo(video, now); onPose(r.landmarks[0], r.worldLandmarks[0], video.videoWidth / video.videoHeight, now);
}
let prev = performance.now(), auto = true;
function loop(now) { if (auto) { poll(now); game.step((now - prev) / 1000); game.render(); } prev = now; requestAnimationFrame(loop); }
requestAnimationFrame(loop); ui.hearts(5); game.showHero('idle', innerWidth > innerHeight ? 2.7 : 0);
window.__t = { game, moves, log, onPose, loadPose, resetCheck, check: () => ck, detect: (v, t) => landmarker.detectForVideo(v, t), stop: () => { auto = false; }, setMode: m => { mode = m; }, begin };
