import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { createGame } from './game.js';
import { createMoves } from './moves.js';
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
  end: (won, S) => { setTimeout(() => { document.body.dataset.mode = 'end'; }, won ? 1400 : 500); $('endT').textContent = won ? 'Du klarade banan!' : 'Nästan!'; $('endS').textContent = `${S.score} poäng, ${S.hits} slag, bästa rad ${S.best}`;
    $('endH').textContent = mode === 'cam' ? 'Sträck upp båda händerna för att köra igen' : 'Tryck på mellanslag för att köra igen'; sfx.music(false); handsSince = 0; },
};
const game = createGame($('view'), ui, sfx), moves = createMoves();
addEventListener('resize', game.resize);
function begin() { sfx.music(true); game.start(); }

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
const status = (t, p) => { $('calT').textContent = t; if (p !== undefined) $('calP').style.transform = `scaleX(${p})`; };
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
  document.body.dataset.mode = 'cal'; status('Startar kameran', 0);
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
const log = [];
function onPose(lm, world, aspect, t) {
  const fw = Math.round(240 * aspect); if ($('fig').width !== fw) $('fig').width = fw;
  const was = !!moves.base, m = moves.update(lm, world, aspect, t); drawFigure(lm);
  const st = document.body.dataset.mode;
  if (st === 'cal') { if (m.calibrated && !was) { status('Klart!', 1); begin(); } else if (m.visible) status('Stå still en liten stund', m.progress); else status('Backa tills hela kroppen syns', 0); return; }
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
requestAnimationFrame(loop); ui.hearts(5);
window.__t = { game, moves, log, onPose, loadPose, detect: (v, t) => landmarker.detectForVideo(v, t), stop: () => { auto = false; }, setMode: m => { mode = m; }, begin };
