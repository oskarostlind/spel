import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { createGame } from './game.js';
import { createMoves, framing } from './moves.js';
import { createSound } from './sound.js';
import { createPointer, raised, fit } from './pointer.js';
import { createSport } from './sport.js';
import { createTennis } from './tennis.js';
import { createPingis } from './pingis.js';
import { createBowling } from './bowling.js';
import { createGolf } from './golf.js';
import { createBasket } from './basket.js';
import { createBoxning } from './boxning.js';
import { createDart } from './dart.js';
import { createSportMoves } from './sportmoves.js';
import { createRec } from './rec.js';
import { canLink, createTv, createCam } from './link.js';
import qrcode from 'qrcode-generator';
import { GAMES, LEVELS, starsFor } from './levels.js';

const $ = id => document.getElementById(id), sfx = createSound();
const HINT = { punch: 'SLÅ!', duck: 'DUCKA!', jump: 'HOPPA!', side: 'KLIV ÅT SIDAN!', left: 'VÄNSTER!', right: 'HÖGER!', shoot: 'SKJUT!', kick: 'SPARKA!', save: 'RÄDDA!', swing: 'SVINGA!', golf: 'SVINGA!', putt: 'PUTTA!', roll: 'RULLA!', throw: 'KASTA!', catch: 'FÅNGA!', lift: 'LYFT PILEN', still: 'SIKTA OCH HÅLL STILLA', dart: 'KASTA!', fetch: 'SÄNK HANDEN, TA NY PIL', turn: 'VÄND BRÖSTET MOT TV:N' };
let mode = 'menu', current = LEVELS[0], family = GAMES[0], endTimer;
let saved = {}; try { saved = JSON.parse(localStorage.getItem('mobbarenan') || '{}'); } catch { /* privat läge */ }
const store = () => { try { localStorage.setItem('mobbarenan', JSON.stringify(saved)); } catch { /* privat läge */ } };
const starRow = n => [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('');
const show = m => { document.body.dataset.mode = m; cursorReset(); };
const replay = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
// Klasser i stället för :has(), som saknas i äldre tv-webbläsare.
const marks = (dots, bare = false) => { $('hearts').classList.toggle('dots', dots); $('top').classList.toggle('bare', bare); };
const ui = {
  score: (s, c) => { $('score').textContent = s; $('combo').textContent = c >= 3 ? c + ' i rad' : ''; },
  hearts: n => { $('hearts').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join(''); $('hearts').setAttribute('aria-label', n + ' liv kvar'); marks(false); },
  dots: (res, n) => { $('hearts').innerHTML = Array.from({ length: n }, (_, i) => `<b class="${res[i] === true ? 'on' : res[i] === false ? 'miss' : ''}"></b>`).join(''); $('hearts').setAttribute('aria-label', `${res.filter(Boolean).length} av ${n}`); marks(true, !n); },
  pop: t => { $('pop').textContent = t; replay($('pop'), 'go'); },
  hint: k => { $('hint').textContent = k ? HINT[k] : ''; $('hint').className = k || ''; },
  banner: (a, b) => { $('ban1').textContent = a; $('ban2').textContent = b; replay($('banner'), 'go'); },
  hurt: () => replay($('hurt'), 'go'), boss: (f, name) => { $('boss').hidden = !f; if (name) $('bossname').textContent = name; $('bossbar').style.transform = `scaleX(${f})`; },
  time: v => { $('time').hidden = v === null; if (v !== null) $('time').textContent = v; $('time').classList.toggle('hot', !!current.time && v <= 5); },
  begin: () => show('play'),
  end: (won, S, level) => {
    const stars = starsFor(level, S, won), old = saved[level.id] || { stars: 0, best: 0 }, record = S.score > old.best;
    saved[level.id] = { stars: Math.max(stars, old.stars), best: Math.max(S.score, old.best) }; store();
    sfx.music(false); sfx.play(stars ? 'win' : 'lose');
    $('endT').textContent = level.title ? level.title(S, won) : level.sport ? (level.time ? 'Tiden är ute!' : !won && level.play === 'run' ? 'Nästan!' : ['Bra kämpat!', 'Bra spelat!', 'Grymt jobbat!', 'Mästare!'][stars]) : level.endless ? `Du klarade ${Math.floor(S.t)} sekunder!` : won ? (level.score === 'punch' ? 'Tiden är ute!' : 'Du klarade banan!') : 'Nästan!';
    $('endS').textContent = `${S.score} poäng, ${level.sum ? level.sum(S) : S.hits + ' slag'}${level.tail ? ', ' + level.tail(S) : `, bästa rad ${S.best}`}${record && old.best ? '. Nytt rekord!' : ''}`;
    $('endStars').innerHTML = starRow(stars); $('next').hidden = family.levels.indexOf(level) >= family.levels.length - 1; $('next').textContent = level.sport ? 'Nästa läge' : 'Nästa bana'; $('pick').textContent = family.pick;
    clearTimeout(endTimer); endTimer = setTimeout(() => { show('end'); if (!level.sport) game.showHero(stars ? 'cheer' : 'idle', innerWidth > innerHeight ? -3 : 0); for (let i = 0; i < stars; i++) setTimeout(() => sfx.play('star'), 500 + i * 350); }, won ? 1400 : 700);
  },
};
const game = createGame($('view'), ui, sfx), moves = createMoves(), sportMoves = createSportMoves();
// Varje sport har en motor med samma gränssnitt. En ny sport kopplas in här och i GAMES i levels.js.
const arena = createSport(game.kit, ui, sfx), engines = { hockey: arena, fotboll: arena, tennis: createTennis(game.kit, ui, sfx), basket: createBasket(game.kit, ui, sfx), pingis: createPingis(game.kit, ui, sfx), bowling: createBowling(game.kit, ui, sfx), golf: createGolf(game.kit, ui, sfx), boxning: createBoxning(game.kit, ui, sfx), dart: createDart(game.kit, ui, sfx) }; let sport = arena;
addEventListener('resize', game.resize);
function begin(level = current) {
  current = level; seenAt = performance.now(); family = GAMES.find(g => g.levels.includes(level)); clearTimeout(endTimer); game.showHero(null); $('feet').hidden = true;
  if (level.sport) { game.stopPlay(); sport.stop(); sport = engines[level.sport]; game.use(sport); sport.S.grip = saved.grip || 'right'; sportMoves.reset(); sport.start(level); sfx.music(true, level.sport); game.warm(); return; }
  sport.stop(); game.use(null); game.start(level); game.warm(); sfx.music(true, level.theme);
}
// Lugn bakgrund bakom menyerna.
function backdrop(g) { clearTimeout(endTimer); sport.stop(); game.stopPlay(); ui.hint(null); if (g.id === 'block') { game.use(null); game.setTheme('skog'); game.showHero('idle', 0); } else { sport = engines[g.id]; game.use(sport); sport.show(g.id); } }
const card = (l, i, thumb, tag, side) => `<button class="card" data-i="${i}" style="background-image:url(${THUMBS[thumb]})">${tag ? `<small>${tag}</small>` : ''}<b>${l.name}</b><span>${l.desc}</span><em>${side}</em></button>`;
const POINT = 'Lyft en hand och håll den på en ruta';
// Högst fyra stora rutor i taget. Finns det fler blir de en ny sida, som man bläddrar till med rutan längst till höger.
const PER = 4; let turn = () => {};
function pages(el, cards, i, label, draw, per = PER) {
  const n = Math.ceil(cards.length / per); i = Math.max(0, Math.min(n - 1, i)); const list = cards.slice(i * per, i * per + per);
  el.dataset.n = list.length; el.classList.toggle('paged', n > 1); turn = () => { sfx.play('select'); draw((i + 1) % n); };
  el.innerHTML = list.join('') + (n > 1 ? `<button class="more b"><b>${label[i < n - 1 ? 0 : label.length - 1]}</b><span>Sida ${i + 1} av ${n}</span></button>` : '');
}
let homeAt = 0;
function home(at = homeAt) {
  homeAt = at; $('toMenu').hidden = !!tvLink; backdrop(GAMES[0]); $('homeH').textContent = mode === 'cam' ? POINT : 'Klicka på ett spel';
  pages($('games'), GAMES.map((g, i) => card(g, i, g.thumb, '', `<i class="on">★</i> ${g.levels.reduce((n, l) => n + (saved[l.id]?.stars || 0), 0)}/${g.levels.length * 3}`)), at, ['Fler spel', 'Tillbaka'], home);
  show('home'); sfx.music(true, 'meny');
}
// Hockeyn frågar en gång vilken hand som är längst ner på klubban. Svaret sparas och kan bytas i menyn.
const GRIPS = [{ id: 'left', name: 'Vänster', desc: 'Vänster hand längst ner' }, { id: 'right', name: 'Höger', desc: 'Höger hand längst ner' }];
function grips() {
  backdrop(family); $('gripS').textContent = mode === 'cam' ? POINT : 'Klicka för att välja';
  $('grips').innerHTML = GRIPS.map((g, i) => card(g, i, 'grip_' + g.id, '', '')).join(''); show('grip');
}
$('grips').onclick = e => { const b = e.target.closest('.card'); if (b) { sfx.play('select'); saved.grip = GRIPS[+b.dataset.i].id; store(); select(); } };
$('regrip').onclick = () => { sfx.play('select'); grips(); };
function select(g = family, at = 0) {
  family = g; if (g.id === 'hockey' && !saved.grip) { grips(); return; }
  backdrop(g); $('regrip').hidden = g.id !== 'hockey'; $('regrip').textContent = 'Fattning: ' + (GRIPS.find(q => q.id === saved.grip)?.name || ''); $('selT').textContent = g.pick; 
  pages($('cards'), g.levels.map((l, i) => card(l, i, l.id, l.sport ? '' : l.kind, starRow(saved[l.id]?.stars || 0) + (saved[l.id]?.best ? `<u>${saved[l.id].best}</u>` : ''))), at, g.id === 'block' ? ['Fler lägen', 'Banorna'] : ['Fler lägen', 'Tillbaka'], i => select(g, i), g.id === 'block' ? 3 : PER);
  $('selH').textContent = mode === 'cam' ? POINT : 'Klicka för att välja'; show('select'); sfx.music(true, 'meny');
}
$('cards').onclick = e => { if (e.target.closest('.more')) return turn(); const b = e.target.closest('.card'); if (b) { sfx.play('select'); begin(family.levels[+b.dataset.i]); } };
$('games').onclick = e => { if (e.target.closest('.more')) return turn(); const b = e.target.closest('.card'); if (b) { sfx.play('select'); select(GAMES[+b.dataset.i]); } };
$('quit').onclick = () => select(family, pageOf());
const pageOf = () => family.id === 'block' && family.levels.indexOf(current) >= 3 ? 1 : 0;
// Tillbaka till startsidan, till exempel för att byta till tv-läget. En app på hemskärmen har ingen knapp för att ladda om.
function closeCamera() { for (const tr of video.srcObject?.getTracks() || []) tr.stop(); video.srcObject = null; frameAt = 0; }
$('toMenu').onclick = () => { closeCamera(); letSleep(); mode = 'menu'; document.body.dataset.in = ''; drawFigure(null); backdrop(GAMES[0]); sfx.music(false); show('menu'); game.showHero('idle', innerWidth > innerHeight ? 2.7 : 0); };
$('swap').onclick = () => { sfx.play('select'); home(); };

// ---------- tangentbord ----------
const keys = new Set(); let alt = 0;
addEventListener('keydown', e => {
  if (e.code === 'Escape' && document.body.dataset.mode === 'play') { select(); return; }
  if (e.repeat || mode !== 'keys' || document.body.dataset.mode !== 'play' && e.code !== 'Space') return; keys.add(e.code);
  if (e.code === 'Space') { const st = document.body.dataset.mode; if (st === 'end') return begin(); if (st !== 'play') return; e.preventDefault(); if (current.sport) sport.strike(); else game.punch(alt++ % 2 ? 'left' : 'right'); }
  if (current.sport) { if (e.code === 'ArrowUp') { e.preventDefault(); sport.jump(); } if (['kick', 'box'].includes(current.strike) && (e.code === 'KeyF' || e.code === 'KeyJ')) sport.strike(e.code === 'KeyF' ? 'left' : 'right'); sync(); return; }
  if (e.code === 'KeyF') game.punch('left'); if (e.code === 'KeyJ') game.punch('right');
  if (e.code === 'ArrowUp') { e.preventDefault(); game.jump(); } sync();
});
addEventListener('keyup', e => { keys.delete(e.code); if (mode === 'keys') sync(); });
addEventListener('blur', () => { keys.clear(); if (mode === 'keys') sync(); });
// I skottlägena glider siktet så länge pilen hålls nere och stannar kvar när den släpps.
const slides = () => (current.slide || ['shoot', 'targets', 'run', 'free', 'minute'].includes(current.play)) && sport.S.state !== 'skate';
function slide(dt) { if (mode === 'keys' && current.sport && document.body.dataset.mode === 'play' && sport.keys) { sport.keys(keys.has('ArrowRight') - keys.has('ArrowLeft'), keys.has('ArrowUp') - keys.has('ArrowDown'), dt); return; }
  if (mode === 'keys' && current.sport && document.body.dataset.mode === 'play' && slides()) sport.input.x = Math.max(-1.3, Math.min(1.3, sport.input.x + (keys.has('ArrowRight') - keys.has('ArrowLeft')) * dt * 1.7)); }
function sync() {
  if (current.sport) { if (slides()) return; const k = c => keys.has(c), x = k('ArrowRight') - k('ArrowLeft'), y = k('ArrowUp') ? 0.75 : k('ArrowDown') ? -0.75 : k('Space') ? 0.95 : -0.2; sport.input.x = x * 1.1; sport.input.duck = k('ArrowDown'); sport.input.lean = x; sport.input.hands = { left: { x: x * 0.6 - 0.2, y }, right: { x: x * 0.6 + 0.2, y } }; return; }
  game.input.duck = keys.has('ArrowDown'); game.input.x = (keys.has('ArrowRight') ? 1.5 : 0) - (keys.has('ArrowLeft') ? 1.5 : 0); }
$('keys').onclick = () => { sfx.unlock(); mode = document.body.dataset.in = 'keys'; home(); };
$('again').onclick = () => { sfx.play('select'); begin(); };
$('pick').onclick = () => { sfx.play('select'); select(family, pageOf()); };
$('next').onclick = () => { sfx.play('select'); begin(family.levels[family.levels.indexOf(current) + 1]); };
$('mute').onclick = () => { sfx.unlock(); const m = sfx.toggle(); $('mute').textContent = m ? 'Ljud av' : 'Ljud på'; if (!m) sfx.play('select'); };

// Bara musiken kan stängas av. Valet sparas. Knappen finns på startsidan och bland spelen, och tangenten M gör samma sak.
function tunes(flip) { if (flip) { saved.tyst = !saved.tyst; store(); } sfx.hush(!!saved.tyst); for (const id of ['tune', 'tune2']) $(id).textContent = saved.tyst ? 'Musik av' : 'Musik på'; }
$('tune').onclick = $('tune2').onclick = () => { sfx.unlock(); tunes(true); sfx.play('select'); }; tunes();
addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && e.target.tagName !== 'INPUT') tunes(true); });

// ---------- pekaren: ena handen styr, håll kvar för att välja ----------
const pointer = createPointer(); pointer.use(saved.point); const DWELL_MS = 850, OPEN_MS = 900; let over = null, held = 0, lastAim = 0, openFor = 0;
function hover(b) { if (b === over) return; over?.classList.remove('hot'); over = b; held = 0; b?.classList.add('hot'); if (b) { sfx.play('hover'); rec.event('på ' + b.textContent.slice(0, 9).trim(), undefined, lastAim); } }
function cursorReset() { hover(null); openFor = 0; pointer.reset(); $('cursor').hidden = true; }
function aim(lm, aspect, t) {
  const dt = Math.max(0, Math.min(100, t - lastAim)); lastAim = t; openFor += dt;
  const p = pointer.update(lm, aspect, t), c = $('cursor'); c.hidden = !p;
  if (!p) { hover(null); return; }
  const x = p.x * innerWidth, y = p.y * innerHeight;
  c.style.transform = `translate(${Math.max(0, Math.min(innerWidth, x))}px,${Math.max(0, Math.min(innerHeight, y))}px)`;
  // Bara en knapp som pekaren verkligen är på räknas. Glider den strax utanför behålls knappen, men ringen står still tills handen är tillbaka.
  const on = (b, m) => { const r = b.getBoundingClientRect(); return x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m; };
  const all = [...document.querySelectorAll(`#${document.body.dataset.mode} button`)].filter(b => !b.hidden && !b.classList.contains('tap')), at = all.find(b => on(b, 0));
  hover(at || (over && on(over, innerHeight * 0.07) ? over : null));
  // Ringen fylls bara medan handen syns och är stilla på knappen. Rör den sig lite backar ringen en bit i stället för att börja om.
  if (over && at === over && p.live && openFor > OPEN_MS) held = p.still > 90 ? held + dt : Math.max(0, held - dt * 4);
  const u = over ? Math.min(1, held / DWELL_MS) : 0; c.style.setProperty('--p', u);
  if (u >= 1) { const b = over; rec.event('val', undefined, t); cursorReset(); b.click(); }
}

// ---------- kamera ----------
let landmarker, video = $('cam'), lastTime = -1, tried = null;
const status = (t, p, sub = '') => { $('calT').textContent = t; $('calS').textContent = sub; if (p !== undefined) $('calP').style.transform = `scaleX(${p})`; };
// Enfilsversionen har tillgångarna inbakade, webbversionen hämtar dem från assets/.
async function asset(id, file) {
  const s = $(id);
  if (!s) { const r = await fetch('assets/' + file + (globalThis.BUILD ? '?v=' + BUILD : '')); if (!r.ok) throw new Error(file + ': ' + r.status); return new Uint8Array(await r.arrayBuffer()); }
  const b = atob(s.textContent), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a;
}
async function loadPose(first = 'GPU') {
  if (landmarker) return;
  const [js, wasm, model] = await Promise.all([asset('a-loader', 'vision.js'), asset('a-wasm', 'vision.wasm'), asset('a-model', 'pose.task')]);
  const url = (data, type) => URL.createObjectURL(new Blob([data], { type }));
  const fileset = { wasmLoaderPath: url(js, 'text/javascript'), wasmBinaryPath: url(wasm, 'application/wasm') };
  // Ytan som tolkningen räknar på. Samma val som MediaPipe gör själv, men vår egen så att det märks när telefonen tar tillbaka grafikminnet:
  // då kommer inget fel, tolkningen ser bara ingen spelare längre.
  const ua = navigator.userAgent, own = typeof OffscreenCanvas === 'undefined' || ua.includes('Safari') && !ua.includes('Chrome') && !(+(ua.match(/Version\/(\d+).*Safari/)?.[1] || 0) >= 17);
  const make = async delegate => {
    const canvas = own ? document.createElement('canvas') : new OffscreenCanvas(1, 1), made = await PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, canvas, runningMode: 'VIDEO', numPoses: 1 });
    canvas.addEventListener('webglcontextlost', () => { if (landmarker === made) mend(); }); return made;
  };
  try { landmarker = await make(first); tried = first; } catch { landmarker = await make('CPU'); tried = 'CPU'; }
}
const openCamera = () => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
const cameraErr = e => e.name === 'NotAllowedError' ? 'Kameran är blockerad. Tillåt den i webbläsaren och försök igen.' : e.name === 'NotReadableError' || e.name === 'AbortError' ? 'Kameran används av något annat. Stäng det och försök igen.' : null;
$('start').onclick = async () => {
  sfx.unlock(); $('err').textContent = '';
  if (!navigator.mediaDevices?.getUserMedia) { $('err').textContent = 'Webbläsaren ger inte sidan kameran. Öppna filen i Chrome på en dator.'; return; }
  document.body.dataset.mode = 'cal'; resetCheck(); status('Startar kameran', 0);
  try {
    video.srcObject = await openCamera();
    await video.play();
  } catch (e) { document.body.dataset.mode = 'menu'; closeCamera(); $('err').textContent = cameraErr(e) || 'Hittar ingen kamera. Anslut en, eller testa med tangentbordet.'; return; }
  status('Laddar rörelsetolkningen', 0); await new Promise(r => setTimeout(r, 50));
  try { await loadPose(); } catch (e) { closeCamera(); document.body.dataset.mode = 'menu'; $('err').textContent = 'Rörelsetolkningen kunde inte laddas. Kontrollera nätet och försök igen.'; console.error(e); return; }
  stayAwake(); moves.reset(); mode = document.body.dataset.in = 'cam';
};
const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawFigure(lm) { // bara en streckgubbe visas, aldrig själva kamerabilden
  const c = $('fig'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); if (!lm) return;
  const X = p => (1 - p.x) * c.width, Y = p => p.y * c.height; g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = '#ffd23f'; g.fillStyle = '#ffd23f';
  for (const [a, b] of BONES) { g.beginPath(); g.moveTo(X(lm[a]), Y(lm[a])); g.lineTo(X(lm[b]), Y(lm[b])); g.stroke(); }
  g.beginPath(); g.arc(X(lm[0]), Y(lm[0]), 13, 0, 7); g.fill();
}
// ---------- kamerakontroll: spelaren visar varje rörelse innan banan börjar ----------
const FRAME = { none: ['Ställ dig framför kameran', 'Från huvudet till knäna ska synas'], back: ['Backa lite', 'Både huvud och knän ska synas'], closer: ['Kom lite närmare', 'Du är för långt bort'], up: ['Vinkla upp kameran', 'Huvudet hamnar utanför bilden'], down: ['Vinkla ner kameran', 'Benen hamnar utanför bilden'], goLeft: ['Kliv åt vänster', 'Ställ dig mitt i bilden'], goRight: ['Kliv åt höger', 'Ställ dig mitt i bilden'] };
const STEPS = [
  { id: 'punch', name: 'Slag', title: 'Slå framåt', need: 3, tip: 'Slå snabbt i axelhöjd, som Kubbe', done: m => m.punches.length },
  { id: 'duck', name: 'Ducka', title: 'Ducka', need: 1, tip: 'Böj på knäna så att axlarna kommer ner', done: m => m.duck },
  { id: 'jump', name: 'Hoppa', title: 'Hoppa', need: 1, tip: 'Hoppa rakt upp med hela kroppen', done: m => m.jump },
  { id: 'kick', name: 'Sparka', title: 'Sparka framåt', need: 1, tip: 'Sparka högt med ena foten, fötterna måste synas', done: (m, k) => k.kick },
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
  status(miss.length ? 'Nu kör vi ändå!' : 'Kameran står bra!', 1, miss.length ? `Kameran missade: ${miss.join(', ')}. Mer ljus eller ett steg bakåt brukar hjälpa.` : 'Nu väljer du spel');
  ck.end = t + (miss.length ? 5000 : 2200); sfx.play('win');
}
function check(m, k, lm, t, was) {
  if (ck.end) { if (t > ck.end) saved.point ? home() : aimStart(); return; }
  if (ck.i < 0) { // 1. rätt plats, 2. stå still
    let f = framing(lm); if (f && f !== 'none') { ck.tight ||= t; if (t - ck.tight > 18000) f = null; } // trångt rum: gå vidare ändå
    if (f !== ck.issue) { ck.issue = f; ck.since = t; }
    if (f) { if (t - ck.since > 250) status(FRAME[f][0], 0, FRAME[f][1]); if (!was) moves.reset(); else if (t - ck.since > 1500) moves.reset(); return; }
    if (m.calibrated) { sfx.play('dodge'); nextStep(t); } else status('Stå still', m.progress, 'Alldeles strax klart');
    return;
  }
  if (STEPS[ck.i]?.id === 'kick' && !ck.pause && t - ck.t0 > 400 && !k.feet) { ck.res[ck.i] = 'skip'; nextStep(t); } // fötterna behövs bara i fotbollen
  const s = STEPS[ck.i]; if (!s) return; if (ck.pause) { if (t > ck.pause) { ck.pause = 0; nextStep(t); } return; }
  const left = t - ck.t0; if (left < 350) return; // rörelsen från förra steget ska inte räknas
  if (s.done(m, k)) { ck.n += 1; sfx.play(s.id === 'punch' ? 'hit' : 'dodge'); drawSteps(); }
  if (ck.n >= s.need) { ck.res[ck.i] = 'ok'; status('Bra!', 1); drawSteps(); ck.pause = t + 900; return; }
  if (left > GIVE_UP_MS) { ck.res[ck.i] = 'miss'; nextStep(t); return; }
  status(s.title, ck.n / s.need, !m.visible ? 'Jag ser dig inte, kliv in i bilden' : left > TIP_MS ? s.tip : 'Gör som Kubbe');
}
// ---------- pekaren mot tv:n: peka på två punkter, så spelar det ingen roll var telefonen står ----------
const SPOTS = [[0.14, 0.2], [0.86, 0.8]], AIM_MS = 900, AIM_GIVE_UP = 15000; let tv;
function aimStart() { backdrop(GAMES[0]); game.showHero(null); show('aim'); tv = { got: [], from: 0, t0: 0, buf: [] }; aimSpot(); }
function aimSpot(text) { const i = tv.got.length, [x, y] = SPOTS[i]; Object.assign($('spot').style, { left: x * 100 + '%', top: y * 100 + '%' }); $('spot').style.setProperty('--p', 0); $('aimT').textContent = i ? 'Peka nu nere till höger' : 'Peka på ringen'; $('aimS').textContent = text || 'Sträck armen mot tv:n och håll still'; }
function aimStep(lm, aspect, t) {
  tv.t0 ||= t; tv.from ||= t + (tv.got.length ? 500 : 900); const h = raised(lm, aspect), first = tv.got[0];
  if (t - tv.t0 > AIM_GIVE_UP) { home(); return; }
  if (!h || t < tv.from || first && (h.d !== first.d || h.rx - first.rx < 0.1 || h.down - first.down < 0.06)) tv.buf = [];
  else { tv.buf.push({ ...h, t }); const mx = tv.buf.reduce((n, q) => n + q.rx, 0) / tv.buf.length, my = tv.buf.reduce((n, q) => n + q.down, 0) / tv.buf.length; if (Math.hypot(h.rx - mx, h.down - my) > 0.11) tv.buf = tv.buf.slice(-3); }
  const n = tv.buf.length, held = n ? t - tv.buf[0].t : 0; $('spot').style.setProperty('--p', Math.min(1, held / AIM_MS)); if (held < AIM_MS || n < 5) return;
  const late = tv.buf.slice(n >> 2), mid = k => late.map(q => q[k]).sort((a, b) => a - b)[late.length >> 1]; tv.got.push({ rx: mid('rx'), down: mid('down'), d: h.d }); tv.buf = []; tv.from = 0; tv.t0 = t; sfx.play('dodge');
  if (tv.got.length < 2) { aimSpot(); return; }
  const box = fit(...tv.got, SPOTS); if (!box) { tv.got = []; aimSpot('Det blev för nära varandra. Vi provar igen.'); return; }
  saved.point = box; store(); pointer.use(box); rec.event(`tv ${Object.values(box).join('/')}`, undefined, t); sfx.play('win'); home();
}
$('aimSkip').onclick = () => home(); $('aimBtn').onclick = () => { sfx.play('select'); aimStart(); };
$('skip').onclick = () => { if (mode === 'cam') home(); };
const log = []; let seenAt = 0, shape = 0;
let recPaired = false;
const rec = createRec((on, paired) => { $('rec').hidden = !on; $('recBtn').textContent = !paired ? 'Testläge' : on ? 'Testläge på' : 'Testläge av'; recPaired = paired; if (paired) $('recCode').hidden = true; });
rec.pair(); addEventListener('hashchange', rec.pair); $('recBtn').onclick = () => { if (recPaired) rec.toggle(); else { $('recCode').hidden = !$('recCode').hidden; if (!$('recCode').hidden) $('recIn').focus(); } };
$('recCode').onsubmit = async e => { e.preventDefault(); let ok = false; try { ok = await rec.code($('recIn').value); } catch { /* inget nät */ } $('recMsg').textContent = ok ? '' : 'Koden stämmer inte, prova igen'; };
const did = (t, name, ...more) => { const ok = sport.strike(...more); log.push([t, name, ok, more[0]]); rec.event(name, ok, t); };
function onPose(lm, world, aspect, t) {
  if (log.length > 500) log.splice(0, 250);
  if (shape && Math.abs(aspect - shape) > 0.05) { moves.reset(); sportMoves.reset(); pointer.reset(); } shape = aspect; // telefonen vreds, så de gamla måtten gäller inte
  const fw = Math.round(240 * aspect); if ($('fig').width !== fw) $('fig').width = fw;
  const was = !!moves.base, m = moves.update(lm, world, aspect, t), k = sportMoves.update(lm, aspect, t, document.body.dataset.mode !== 'play' || sport.S.state === 'intro', current.sport === 'tennis'); drawFigure(lm);
  const st = document.body.dataset.mode;
  if (st === 'aim') { rec.frame(lm, aspect, t, { level: 'meny', state: 'sikte', st: 0 }); aimStep(lm, aspect, t); return; }
  if (st === 'home' || st === 'select' || st === 'grip' || st === 'end') { rec.frame(lm, aspect, t, { level: 'meny', state: `${st} ${Math.round(held / DWELL_MS * 100)}%`, st: 0 }); aim(lm, aspect, t); return; }
  if (st === 'cal') { check(m, k, lm, t, was); return; }
  if (m.visible) seenAt = performance.now();
  if (current.sport) {
    const S = sport.S; rec.frame(lm, aspect, t, { level: current.id, state: `${S.phase === 'play' ? S.state : 'slut'} ${S.goals}av${S.tries} x${Math.round(S.x * 100)}`, st: S.st }); sport.input.x = k.x; sport.input.hands = k.hands; if (m.jump) { sport.jump(); log.push([t, 'jump']); rec.event('hopp', undefined, t); } const kicking = current.strike === 'kick';
    $('feet').hidden = !kicking || k.feet || !m.visible || S.phase !== 'play';
    if (sport.track) { const hit = sport.track(lm, aspect, t, k); if (hit) did(t, hit.name, hit); return; } // sporten tolkar sina egna rörelser
    if (current.strike === 'throw') { if (k.throw) did(t, 'throw'); return; } // hopp och böjda knän hör till ett kast
    // Skottet räknas även med böjda knän, för så står man i hockey.
    if (kicking ? k.kick : k.swing) did(t, kicking ? 'kick' : 'swing', kicking ? k.kick : undefined);
    return;
  }
  game.input.x = m.x; game.input.duck = m.duck; if (m.jump) { game.jump(); log.push([t, 'jump']); } for (const p of m.punches) { game.punch(p); log.push([t, p]); }
  if (m.duck) log.push([t, 'duck']);
}
// Tolkningen kan sluta fungera när telefonen har varit i bakgrunden. Då byggs den om, och går det snart sönder igen körs den utan grafikkretsen.
let faults = 0, mendedAt = -Infinity;
async function mend() {
  const old = landmarker, again = performance.now() - mendedAt < 60000; landmarker = null; faults = 0; mendedAt = performance.now(); try { old.close(); } catch { /* redan trasig */ }
  try { await loadPose(again ? 'CPU' : tried); } catch (e) { console.error(e); landmarker = null; setTimeout(() => { if (!landmarker) loadPose('CPU').catch(console.error); }, 5000); }
}
// Kameran kan stanna utan förvarning (samtal, annan app). Kommer det inga bilder öppnas den igen.
const cut = () => { const tr = video.srcObject?.getVideoTracks()[0]; return !tr || tr.readyState === 'ended' || tr.muted; }; // klockan i videon kan gå vidare fast bilderna har slutat komma
const STALL_MS = 4000; let frameAt = 0, reopening = false;
async function revive(now) {
  if (document.hidden || !frameAt) { frameAt = now; return; } if (reopening || now - frameAt < STALL_MS) return; reopening = true;
  const had = mode; try { const s = await openCamera(); if (mode !== had) { for (const tr of s.getTracks()) tr.stop(); } else { closeCamera(); video.srcObject = s; await video.play(); } } catch (e) { console.error(e); }
  frameAt = performance.now(); reopening = false;
}
function poll(now) {
  if (mode !== 'cam' && mode !== 'send' || tvLink || !landmarker) return; if (video.readyState < 2 || video.currentTime === lastTime || cut()) { revive(now); return; }
  lastTime = video.currentTime; frameAt = now; let r; try { r = landmarker.detectForVideo(video, now); faults = 0; } catch (e) { if (++faults === 1) console.error(e); if (faults > 5) mend(); return; }
  if (mode === 'send') { sendPose(r.landmarks[0], r.worldLandmarks[0], video.videoWidth / video.videoHeight, now); return; }
  onPose(r.landmarks[0], r.worldLandmarks[0], video.videoWidth / video.videoHeight, now);
}
// Syns inte spelaren, eller står kameran still, pausas spelet tills hen är tillbaka.
const GONE_MS = 1000;
function away(now) { const gone = mode === 'cam' && document.body.dataset.mode === 'play' && now - seenAt > GONE_MS; $('lost').hidden = !gone || !!tvLink && !tvLink.state.live; return gone; }
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return; if (tvLink || mode === 'cam' || mode === 'send') stayAwake(); if (tvLink || mode !== 'cam' && mode !== 'send') return; frameAt = performance.now(); const track = video.srcObject?.getVideoTracks()[0];
  try { if (!track || track.readyState === 'ended') video.srcObject = await openCamera(); await video.play(); } catch (e) { console.error(e); }
});
// ---------- tv-läget: tv:n kör spelet, mobilen är bara kamera ----------
let tvLink = null, camLink = null, lock = null;
async function stayAwake() { try { if (lock && !lock.released) return; lock = await navigator.wakeLock.request('screen'); } catch { /* saknas i äldre webbläsare */ } }
function letSleep() { lock?.release().catch(() => {}); lock = null; }
const recent = () => saved.tv && Date.now() - saved.tv.at < 2 * 3600e3 ? saved.tv.room : null;
const linkErr = t => { $('linkErr').textContent = t || ''; };
function linkMenu(code) {
  linkErr(''); $('linkGo').textContent = recent() && !code ? 'Koppla ihop igen' : 'Koppla ihop'; $('codeIn').value = code || ''; show('link');
}
$('tvBtn').onclick = () => { if (!canLink()) { $('err').textContent = location.protocol === 'file:' ? 'Tv-läget fungerar bara när spelet öppnas på sin webbadress.' : 'Den här webbläsaren klarar inte tv-läget. Använd kabel eller skärmspegling i stället.'; return; } linkMenu(); };
$('linkBack').onclick = () => show('menu');
// Tv:ns sida
$('asTv').onclick = () => {
  sfx.unlock(); if (tvLink) return; stayAwake(); show('pair'); $('pairS').textContent = 'Hämtar kod'; $('pairCode').textContent = ''; $('pairQr').innerHTML = '';
  tvLink = createTv({
    frame: (lm, world, aspect, t) => { info.poses++; if (mode === 'cam') onPose(lm, world, aspect, t); },
    hello: m => { if (typeof m.test === 'string' && /^\w{1,64}$/.test(m.test)) rec.lend(m.test); },
    state: drawLink,
  }); tvLink.ask();
};
$('pairNew').onclick = $('linkNew').onclick = () => tvLink?.ask();
const spaced = c => c ? c.slice(0, 3) + ' ' + c.slice(3) : '';
function drawLink(s) {
  const again = mode === 'cam';
  if (s.live && !again) { mode = document.body.dataset.in = 'cam'; moves.reset(); show('cal'); resetCheck(); status('Mobilen är kopplad', 0, 'Kameran startar'); sfx.play('win'); }
  $('linkLost').hidden = s.live || !again; $('linkNew').hidden = $('pairNew').hidden = !s.old && !s.error;
  $('linkLostS').textContent = s.error ? 'Tv:n får inte kontakt med internet.' : s.code ? `Öppna spelet på mobilen igen, så kopplas den ihop av sig själv. Annars: kod ${spaced(s.code)}` : s.old ? 'Koden har gått ut.' : 'Försöker koppla ihop igen';
  $('pairCode').textContent = spaced(s.code); $('pairS').textContent = s.error ? 'Tv:n får inte kontakt med internet. Prova igen.' : s.old ? 'Koden har gått ut.' : s.code ? 'Koden gäller i tio minuter' : 'Hämtar kod';
  $('pairAdr').textContent = location.host; const q = $('pairQr'); if (!s.code) q.innerHTML = '';
  else if (q.dataset.code !== s.code || !q.innerHTML) { const c = qrcode(0, 'M'); c.addData(`${location.origin}${location.pathname}#tv=${s.code}`); c.make(); q.innerHTML = c.createSvgTag({ scalable: true, margin: 3 }); q.dataset.code = s.code; }
}
// I testläget visar tv:n hur det går, så att skärmen kan fotas. Samma rad följer med i loggen.
const BROWSER = (() => { const u = navigator.userAgent, v = r => u.match(r)?.[1]; return `${/Tizen/.test(u) ? 'Samsung' : /Web0S|webOS/.test(u) ? 'LG' : /Android/.test(u) ? 'Android' : 'Dator'} ${v(/Chrom\w+\/(\d+)/) ? 'Chrome ' + v(/Chrom\w+\/(\d+)/) : v(/Firefox\/(\d+)/) ? 'Firefox ' + v(/Firefox\/(\d+)/) : 'okänd'}`; })();
let info = { from: 0, drawn: 0, poses: 0 };
function report(now) {
  info.drawn++; if (!info.from) info.from = now; const s = (now - info.from) / 1000; if (s < 1) return; const l = tvLink.state, fps = Math.round(info.drawn / s), cam = Math.round(info.poses / s); info = { from: now, drawn: 0, poses: 0 }; if (!rec.on) return;
  const net = Number.isFinite(l.rtt) ? Math.max(1, Math.round(l.rtt / 2)) : '-'; $('rec').textContent = `Testläge. ${BROWSER}, ${innerWidth}x${innerHeight}, skärpa ${SHARP[sharp]}${globalThis.LEGACY ? ', äldre version' : ''}. ${l.live ? 'Direkt via wifi' : 'Ej kopplad'}, ${fps} bilder/s, kamera ${cam}/s, nät ${net} ms`;
  rec.note = `tv=${BROWSER.replace(' ', '')} ${innerWidth}x${innerHeight} skarpa=${SHARP[sharp]} ritar=${fps} kamera=${cam} nat=${net}`.replace(/[^\w .=]/g, '');
}
// Orkar tv:n inte rita i full skärpa sänks den i steg, så att rörelserna inte släpar.
const SHARP = [1.5, 1, 0.75, 0.5]; let sharp = globalThis.LEGACY ? 1 : 0, slow = 0, count = 0;
function ease(dt) { slow += dt; count++; if (slow < 2) return; const fps = count / slow; slow = count = 0; if (fps >= 40 || document.hidden || sharp >= SHARP.length - 1) return;
  do sharp++; while (sharp < SHARP.length - 1 && (SHARP[sharp] >= (devicePixelRatio || 1) || fps < 20)); setSharp(sharp); }
function setSharp(i) { sharp = i; game.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, SHARP[i])); game.resize(); }
// Provet på tv-sidan (/tv): hur många bilder i sekunden spelet hinner rita, i full och låg skärpa.
async function bench() {
  show('bench'); const out = [navigator.userAgent, `Skärm ${innerWidth}x${innerHeight}, ${globalThis.LEGACY ? 'äldre' : 'vanliga'} versionen`]; const say = t => { $('benchT').textContent = [...out, t].join('\n'); };
  for (const [name, go] of [['Blockvärlden', () => { sport.stop(); game.use(null); game.start(LEVELS[0]); }], ['Hockey', () => { game.stopPlay(); sport = engines.hockey; game.use(sport); sport.start(GAMES.find(g => g.id === 'hockey').levels[0]); }]]) {
    const row = []; go(); show('bench');
    for (const i of [1, 3]) { setSharp(i); say(`${name}: mäter`); const n = await new Promise(done => { let from = 0, k = 0; const tick = t => { from ||= t + 700; if (t > from) k++; if (t > from + 2500) done(k / (t - from) * 1000); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); row.push(`${Math.round(n)} bilder/s i ${i === 1 ? 'full' : 'låg'} skärpa`); }
    out.push(`${name}: ${row.join(', ')}`);
  }
  sport.stop(); game.stopPlay(); game.use(null); setSharp(globalThis.LEGACY ? 1 : 0); say('Klart. Ta gärna en bild på den här skärmen.');
}
$('benchBack').onclick = () => { show('menu'); game.showHero('idle', 2.7); };
// Mobilens sida
let sentAt = 0;
function sendPose(lm, world, aspect, t) {
  camLink?.send(lm, world, aspect, t); const fw = Math.round(240 * aspect); if ($('fig').width !== fw) $('fig').width = fw; drawFigure(lm);
  if (t - sentAt > 300) { sentAt = t; drawCam(!!lm); }
}
function drawCam(seen) {
  const s = camLink?.state; if (!s) return; $('camT').textContent = s.live ? 'Kopplad till tv:n' : 'Kopplar till tv:n';
  $('camS').textContent = !s.live ? 'Båda måste vara på samma wifi. Tar det lång tid, ladda om sidan på tv:n.' : seen === false ? 'Jag ser ingen spelare. Ställ telefonen på golvet under tv:n, lutad uppåt.' : 'Ställ telefonen på golvet under tv:n, lutad uppåt. Låt den här sidan vara öppen.';
  $('camMs').textContent = s.live && s.rtt !== null ? `Fördröjning i nätet: ${Math.max(1, Math.round(s.rtt / 2))} ms` : '';
}
function camStop(text) { camLink?.stop(); camLink = null; letSleep(); closeCamera(); mode = 'menu'; document.body.dataset.in = ''; linkMenu(); linkErr(text); }
$('camStop').onclick = () => { delete saved.tv; store(); camStop(); };
$('linkForm').onsubmit = async e => {
  e.preventDefault(); if (camLink) return; linkErr(''); const code = $('codeIn').value.replace(/\D/g, ''), room = code ? null : recent();
  if (code.length !== 6 && !room) { linkErr('Skriv de sex siffrorna som står på tv:n.'); return; }
  if (!navigator.mediaDevices?.getUserMedia) { linkErr('Webbläsaren ger inte sidan kameran.'); return; }
  // Trycker någon på Avsluta medan kameran eller tolkningen startar ska resten av starten inte göra något.
  const me = camLink = createCam({ state: s => { if (camLink !== me) return; if (s.live && (saved.tv?.room !== me.room || Date.now() - saved.tv.at > 60000)) { saved.tv = { room: me.room, at: Date.now() }; store(); } drawCam(); } }, () => ({ test: rec.on ? rec.key : null }));
  let offer; $('linkGo').disabled = true;
  try { offer = await me.find(code, room); } catch (x) { if (camLink !== me) return; camLink = null; linkErr(x.status === 429 ? 'För många försök. Vänta en minut och prova igen.' : x.status === 404 ? (code ? 'Koden stämmer inte eller har gått ut. Kolla tv:n.' : 'Hittar inte tv:n. Skriv koden som står på den.') : 'Får ingen kontakt med internet.'); if (room && x.status === 404) { delete saved.tv; store(); $('linkGo').textContent = 'Koppla ihop'; } return; } finally { $('linkGo').disabled = false; }
  document.body.dataset.in = 'send'; show('camera'); $('camT').textContent = 'Startar kameran'; $('camS').textContent = $('camMs').textContent = '';
  // Kameran först: iPhone visar bara sin adress på nätverket för en sida som använder kameran.
  try { const s = await openCamera(); if (camLink !== me) { for (const tr of s.getTracks()) tr.stop(); return; } video.srcObject = s; await video.play(); } catch (x) { if (camLink === me) camStop(cameraErr(x) || 'Hittar ingen kamera.'); return; }
  if (camLink !== me) return;
  stayAwake(); drawCam();
  try { await Promise.all([me.start(offer, !!room), loadPose()]); } catch (x) { if (camLink !== me) return; console.error(x); camStop(x.status === 404 || x.status === 409 ? 'Koden har redan använts. Ta den nya som står på tv:n.' : 'Det gick inte att koppla ihop. Försök igen.'); return; }
  if (camLink === me) mode = 'send';
};
const linkHash = () => { const m = location.hash.match(/^#tv=(\d{6})$/); if (!m || camLink || tvLink) return; history.replaceState(null, '', location.pathname); linkMenu(m[1]); };
let prev = performance.now(), auto = true;
function loop(now) {
  requestAnimationFrame(loop); if (!auto) { prev = now; return; }
  try { poll(now); } catch (e) { console.error(e); }
  // Långsamma telefoner räknar flera små steg per bild, så att tiden går lika fort för alla.
  if (mode === 'send') { prev = now; return; } // mobilen är bara kamera, så spelet ritas inte där
  let dt = Math.min(0.25, (now - prev) / 1000); prev = now; if (tvLink) { ease(dt); report(now); } slide(dt); if (!away(performance.now())) for (; dt > 0; dt -= 0.05) game.step(Math.min(0.05, dt)); game.render();
}
requestAnimationFrame(loop); ui.hearts(5); game.showHero('idle', innerWidth > innerHeight ? 2.7 : 0);
linkHash(); addEventListener('hashchange', linkHash); if (location.hash === '#fart') { history.replaceState(null, '', location.pathname); bench(); }
window.__t = { get tvLink() { return tvLink; }, get camLink() { return camLink; }, sendPose, ease, get sharp() { return SHARP[sharp]; }, rec, away, slide, seen: v => { seenAt = v; }, LEVELS, GAMES, get sport() { return sport; }, sportMoves, home, sfx, select, game, moves, log, onPose, loadPose, resetCheck, check: () => ck, detect: (v, t) => landmarker.detectForVideo(v, t), stop: () => { auto = false; }, resume: () => { auto = true; }, setMode: m => { mode = m; }, begin };
