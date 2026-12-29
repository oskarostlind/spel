// Egen musik som skrivs medan den spelas. Varje låt har sin tonart, takt, instrument och ackord här nedanför.
// En låt går genom flera delar (intro, vers, refräng, brygga, paus) i olika sättning. Melodin byggs av ett eget motiv
// som upprepas, varieras och får ett slut, så att det går att känna igen men aldrig blir samma slinga om och om igen.
const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], MIX = [0, 2, 4, 5, 7, 9, 10], LYD = [0, 2, 4, 6, 7, 9, 11];
// key: grundton (midi), a/b/c: ackord för vers, refräng och brygga som steg i skalan, ett per takt. beat, bass, comp: spelsätt. lead, chord: klang.
export const SONGS = {
  meny: { bpm: 98, key: 57, scale: LYD, swing: 0.1, a: [0, 1, 5, 4], b: [3, 4, 2, 5], c: [5, 3, 1, 4], beat: 'soft', bass: 'pop', comp: 'arp', lead: 'marimba', chord: 'keys', seed: 11 },
  skog: { bpm: 108, key: 52, scale: DOR, swing: 0, a: [0, 3, 0, 6], b: [2, 6, 3, 0], c: [5, 6, 0, 0], beat: 'drive', bass: 'eight', comp: 'arp', lead: 'pluck', chord: 'pad', seed: 23 },
  grotta: { bpm: 100, key: 50, scale: MIN, swing: 0, a: [0, 5, 2, 6], b: [3, 0, 5, 6], c: [5, 5, 3, 4], beat: 'broken', bass: 'long', comp: 'arp', lead: 'bell', chord: 'pad', seed: 37 },
  glod: { bpm: 126, key: 53, scale: MIN, swing: 0, a: [0, 0, 5, 6], b: [5, 6, 0, 2], c: [3, 3, 4, 4], beat: 'drive', bass: 'eight', comp: 'stab', lead: 'reed', chord: 'keys', seed: 41 },
  fest: { bpm: 120, key: 60, scale: MAJ, swing: 0.12, a: [0, 5, 3, 4], b: [3, 4, 0, 5], c: [1, 4, 2, 5], beat: 'clap', bass: 'pop', comp: 'off', lead: 'marimba', chord: 'keys', seed: 53 },
  frost: { bpm: 116, key: 55, scale: LYD, swing: 0, a: [0, 4, 1, 5], b: [5, 3, 0, 1], c: [2, 5, 1, 4], beat: 'broken', bass: 'pop', comp: 'arp', lead: 'bell', chord: 'pad', seed: 67 },
  natt: { bpm: 112, key: 49, scale: MIN, swing: 0.08, a: [0, 3, 5, 4], b: [2, 6, 5, 6], c: [3, 0, 3, 4], beat: 'drive', bass: 'eight', comp: 'off', lead: 'pluck', chord: 'organ', seed: 71 },
  natur: { bpm: 122, key: 55, scale: MAJ, swing: 0.1, a: [0, 4, 5, 3], b: [3, 4, 0, 5], c: [1, 3, 5, 4], beat: 'clap', bass: 'pop', comp: 'arp', lead: 'pluck', chord: 'keys', seed: 191 },
  blocklopp: { bpm: 130, key: 53, scale: MIX, swing: 0, a: [0, 6, 3, 0], b: [3, 4, 0, 6], c: [5, 3, 1, 4], beat: 'drive', bass: 'sync', comp: 'off', lead: 'bell', chord: 'organ', seed: 197 },
  hockey: { bpm: 128, key: 52, scale: MIX, swing: 0, a: [0, 6, 3, 0], b: [3, 0, 6, 4], c: [5, 3, 1, 4], beat: 'rock', bass: 'eight', comp: 'stab', lead: 'reed', chord: 'organ', seed: 83 },
  fotboll: { bpm: 114, key: 57, scale: MAJ, swing: 0.06, a: [0, 1, 4, 0], b: [3, 2, 1, 4], c: [5, 1, 3, 4], beat: 'samba', bass: 'sync', comp: 'off', lead: 'reed', chord: 'keys', seed: 97 },
  tennis: { bpm: 106, key: 55, scale: MAJ, swing: 0.16, a: [0, 2, 3, 4], b: [5, 3, 0, 4], c: [1, 2, 3, 4], beat: 'soft', bass: 'pop', comp: 'off', lead: 'pluck', chord: 'keys', seed: 101 },
  basket: { bpm: 94, key: 50, scale: DOR, swing: 0.24, a: [0, 3, 0, 3], b: [5, 4, 2, 3], c: [1, 4, 0, 5], beat: 'hop', bass: 'sync', comp: 'stab', lead: 'bell', chord: 'keys', seed: 113 },
  pingis: { bpm: 134, key: 59, scale: MAJ, swing: 0, a: [0, 3, 5, 4], b: [1, 4, 0, 5], c: [3, 2, 1, 4], beat: 'clap', bass: 'sync', comp: 'arp', lead: 'pluck', chord: 'keys', seed: 127 },
  bowling: { bpm: 102, key: 53, scale: MIX, swing: 0.3, a: [0, 0, 3, 0], b: [4, 3, 0, 4], c: [5, 1, 3, 4], beat: 'rock', bass: 'walk', comp: 'off', lead: 'reed', chord: 'organ', seed: 131 },
  golf: { bpm: 84, key: 55, scale: LYD, swing: 0.14, a: [0, 2, 5, 1], b: [3, 0, 1, 4], c: [5, 2, 3, 4], beat: 'shaker', bass: 'long', comp: 'arp', lead: 'marimba', chord: 'pad', seed: 149 },
  boxning: { bpm: 132, key: 52, scale: MIN, swing: 0, a: [0, 0, 5, 6], b: [5, 6, 0, 4], c: [3, 5, 6, 4], beat: 'rock', bass: 'eight', comp: 'stab', lead: 'pluck', chord: 'organ', seed: 163 },
  dart: { bpm: 92, key: 48, scale: DOR, swing: 0.28, a: [0, 0, 3, 0], b: [3, 6, 0, 4], c: [5, 3, 1, 4], beat: 'hop', bass: 'walk', comp: 'off', lead: 'pluck', chord: 'organ', seed: 179 },
};
// Delarna: [ackord, takter, det som hörs]. d trummor, l lätta trummor, b bas, c ackord, p matta, m melodi, k svarsstämma, h melodin en oktav upp.
const FORM = [['a', 4, 'pbl'], ['a', 8, 'dbcm'], ['b', 8, 'dbcpm'], ['a', 8, 'dbcmk'], ['c', 8, 'lbpk'], ['b', 8, 'dbcpmh'], ['a', 4, 'db'], ['a', 8, 'dbckm'], ['c', 4, 'pk'], ['b', 8, 'dbcpmk']];
// Trummor i sextondelar: b bas, s virvel, c klapp, h hihat, o öppen hihat, k skakare, t puka
const BEATS = {
  soft: { b: [0, 7, 8], s: [], c: [4, 12], k: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14] }, drive: { b: [0, 6, 8], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14] }, broken: { b: [0, 10], s: [4, 13], k: [0, 3, 6, 8, 11, 14], t: [7] },
  clap: { b: [0, 4, 8, 12], c: [4, 12], h: [2, 6, 10, 14], k: [1, 5, 9, 13] }, rock: { b: [0, 7, 8, 10], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12], o: [14] }, samba: { b: [0, 3, 8, 11], c: [4, 7, 12], k: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], t: [6, 10, 14] },
  hop: { b: [0, 3, 10], s: [4, 12], h: [0, 2, 4, 6, 7, 8, 10, 12, 14] }, shaker: { b: [0, 8], c: [], k: [0, 2, 4, 6, 8, 10, 12, 14], t: [11] },
};
const BASS = { pop: [[0, 0, 5], [6, 0, 2], [8, 4, 4], [14, 0, 2]], eight: [0, 2, 4, 6, 8, 10, 12, 14].map(i => [i, i === 14 ? 4 : 0, 1.6]), long: [[0, 0, 9], [10, 4, 5]], sync: [[0, 0, 3], [3, 0, 2], [6, 4, 2], [10, 7, 2], [12, 4, 3]], walk: [[0, 0, 3.4], [4, 2, 3.4], [8, 4, 3.4], [12, 5, 3.4]] };
const RHYTHMS = [[0, 3, 6, 8, 12], [0, 4, 6, 8, 11, 14], [2, 4, 6, 10, 12], [0, 2, 4, 8, 14], [0, 6, 8, 10, 12, 14], [0, 3, 8, 11], [4, 6, 8, 12, 14]];
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// ac får även vara en OfflineAudioContext, så att musiken kan provräknas.
export function createMusic(ac, dest) {
  const bus = ac.createGain(), soft = ac.createBiquadFilter(), echo = ac.createDelay(1), back = ac.createGain(), wet = ac.createGain();
  soft.type = 'lowpass'; soft.frequency.value = 5200; echo.delayTime.value = 0.33; back.gain.value = 0.3; wet.gain.value = 0.28;
  bus.connect(soft).connect(dest); wet.connect(echo); echo.connect(back).connect(echo); echo.connect(soft);
  const noise = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  let song = null, plan = [], bar = 0, at = 0, lap = 0, motifs = {}, r = rng(1);
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  function osc(type, f, t, len, vol, { attack = 0.005, cut = 0, to = 0, send = 0, det = 0 } = {}) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; let out = o;
    if (cut) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(cut, t); if (to) q.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(q); out = q; }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + len); out.connect(g).connect(bus); if (send) g.connect(wet); o.start(t); o.stop(t + len + 0.03);
  }
  function hit(freq, t, len, vol, type = 'highpass') { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g).connect(bus); s.start(t, r() * 0.2); s.stop(t + len); }
  const VOICE = {
    marimba: (m, t, l, v) => { osc('sine', hz(m), t, 0.5, v * 1.2, { send: 1 }); osc('sine', hz(m) * 3.93, t, 0.09, v * 0.35); },
    pluck: (m, t, l, v) => osc('sawtooth', hz(m), t, Math.max(0.28, l), v * 0.75, { cut: 3200, to: 500, send: 1 }),
    bell: (m, t, l, v) => { osc('sine', hz(m), t, 0.9, v, { send: 1 }); osc('sine', hz(m) * 2.76, t, 0.35, v * 0.22); osc('triangle', hz(m) * 2, t, 0.25, v * 0.2); },
    reed: (m, t, l, v) => { osc('square', hz(m), t, l + 0.1, v * 0.42, { attack: 0.02, cut: 1900, to: 900, send: 1 }); osc('triangle', hz(m), t, l + 0.1, v * 0.6, { attack: 0.02, det: 6 }); },
    keys: (m, t, l, v) => { osc('triangle', hz(m), t, l + 0.15, v * 0.8, { cut: 2400, to: 700 }); osc('sine', hz(m) * 2, t, 0.18, v * 0.2); },
    organ: (m, t, l, v) => { osc('sine', hz(m), t, l + 0.08, v * 0.7, { attack: 0.012 }); osc('sine', hz(m) * 2, t, l + 0.05, v * 0.35, { attack: 0.012 }); osc('sine', hz(m) * 3, t, l, v * 0.15); },
    pad: (m, t, l, v) => { for (const d of [-7, 7]) osc('sawtooth', hz(m), t, l, v * 0.35, { attack: Math.min(0.5, l / 3), cut: 700, to: 1100, det: d }); },
  };
  const DRUM = {
    b: t => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(125, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.22); },
    s: t => { hit(1500, t, 0.14, 0.2); osc('triangle', 190, t, 0.1, 0.16); }, c: t => { hit(1300, t, 0.03, 0.14, 'bandpass'); hit(1300, t + 0.018, 0.13, 0.24, 'bandpass'); }, h: t => hit(7500, t, 0.035, 0.055 + r() * 0.02), o: t => hit(7000, t, 0.2, 0.06), k: t => hit(5200, t, 0.045, 0.035 + r() * 0.025, 'bandpass'), t: t => osc('sine', 150 + (r() * 3 | 0) * 35, t, 0.2, 0.2),
  };
  // Tonen på ett steg i skalan. Steg utanför 0..6 hamnar i nästa oktav.
  const note = (d, base) => base + song.scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  // Ett motiv är två takter: tider och steg från ackordets grundton.
  function motif() { const make = () => { let d = [0, 2, 4][r() * 3 | 0]; return RHYTHMS[r() * RHYTHMS.length | 0].map((q, i) => { if (i) d += [-2, -1, -1, 1, 1, 2, 3][r() * 7 | 0]; d = Math.max(-2, Math.min(7, d)); return [q, d]; }); }; return [make(), make()]; }
  function set(name) { song = SONGS[name] || SONGS.meny; r = rng(song.seed); motifs = { a: motif(), b: motif(), c: motif() }; lap = 0; bar = 0; at = 0; lay(); }
  // Varje varv genom låten byts ordningen lite, och tonarten flyttas.
  function lay() { const f = lap ? [...FORM.slice(1, 4), ...(r() < 0.5 ? FORM.slice(4) : [...FORM.slice(7), ...FORM.slice(4, 7)])] : FORM; plan = f.flatMap(([k, n, on], i) => Array.from({ length: n }, (_, j) => ({ k, j, n, on, i }))); }
  function playBar(t0) {
    const p = plan[bar], s = song, sixteenth = 60 / s.bpm / 4, on = c => p.on.includes(c), key = s.key + [0, 2, -3, 3][lap % 4], chord = s[p.k][p.j % 4], end = p.j === p.n - 1, T = q => t0 + (q + (q % 2 ? s.swing : 0)) * sixteenth;
    const low = key - 24 + (key > 56 ? -12 : 0), mid = key > 56 ? key - 12 : key;
    if (on('d') || on('l')) { const B = BEATS[s.beat], light = !on('d'); for (const k in B) if (!light || k === 'k' || k === 'h' || k === 'b' && p.j % 2 === 0) for (const q of B[k]) if (!(end && q > 11 && 'sc'.includes(k)) && (!light || k !== 'b' || q === 0)) DRUM[k](T(q)); if (end && !light) for (const q of [[12, 13, 14, 15], [10, 12, 14], [12, 14, 15]][r() * 3 | 0]) (r() < 0.5 ? DRUM.t : DRUM.s)(T(q)); }
    if (on('b')) for (const [q, d, l] of BASS[s.bass]) { const m = note(chord + d, low); if (!on('d') && q) continue; osc('triangle', hz(m), T(q), l * sixteenth + 0.05, 0.36, { cut: 900, to: 300 }); }
    const tones = [0, 2, 4, 6].map(d => note(chord + d, mid)).map(m => m > mid + 14 ? m - 12 : m);
    if (on('p')) tones.slice(0, 3).forEach(m => VOICE.pad(m, t0, sixteenth * 16.5, 0.1));
    if (on('c')) {
      const v = VOICE[s.chord === 'pad' ? 'keys' : s.chord], turn = (p.j >> 1) % 2;
      if (s.comp === 'arp') for (let q = 0; q < 16; q += 2) VOICE.keys(tones[(turn ? [0, 2, 1, 3, 2, 1, 3, 2] : [0, 1, 2, 3, 2, 1, 2, 1])[q / 2]] + 12, T(q), sixteenth * 1.5, 0.075);
      else for (const q of s.comp === 'off' ? [2, 6, 10, 14] : turn ? [0, 6, 11] : [0, 3, 10]) tones.slice(0, 3).forEach(m => v(m, T(q), sixteenth * 1.6, 0.085));
    }
    if (on('m')) { // fråga, svar, fråga, slut
      const M = motifs[p.k][p.j % 2], phrase = p.j % 4, up = on('h') ? 12 : 0;
      M.forEach(([q, d], i) => { if (phrase === 3 && q > 8) return; if (p.j > 3 && r() < 0.16) d += r() < 0.5 ? 1 : -1; if (q % 8 === 0) d = [0, 2, 4, 7].reduce((a, b) => Math.abs(b - d) < Math.abs(a - d) ? b : a); const nx = M[i + 1]?.[0] ?? 16; VOICE[s.lead](note(chord + d, mid + 12) + (up && p.j % 4 > 1 ? up : 0), T(q), Math.min(4, nx - q) * sixteenth * 0.9, 0.17); });
      if (phrase === 3) VOICE[s.lead](note(chord, mid + 12), T(10), sixteenth * 5, 0.17);
    }
    if (on('k')) { const slow = !on('m'); (slow ? [0, 6, 12] : [6, 14]).forEach((q, i) => { if (!slow && p.j % 2 === 0) return; VOICE[s.lead === 'bell' ? 'marimba' : 'bell'](note(chord + [4, 2, 7, 1][(p.j + i) % 4], mid + 12), T(q), sixteenth * 4, slow ? 0.13 : 0.075); }); }
    if (++bar >= plan.length) { bar = 0; lap++; lay(); }
    return sixteenth * 16;
  }
  return {
    set, get bus() { return bus; },
    // Skriver takterna fram till tiden until. Anropas om och om igen med lite framförhållning.
    fill(until) { if (!song) return; if (at < ac.currentTime) at = ac.currentTime + 0.06; while (at < until) at += playBar(at); },
    // Ekot matar sig självt, så det måste kopplas ur för att ljudkedjan ska försvinna när låten byts.
    close() { for (const n of [bus, soft, echo, back, wet]) n.disconnect(); },
    stop() { song = null; }, where: () => ({ bar, lap, del: plan[bar]?.on }),
  };
}
