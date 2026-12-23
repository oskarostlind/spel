// Alla ljud och all musik skapas i kod, så det finns inga ljudfiler att licensiera.
export function createSound() {
  let ac, out, bus, noise, timer, silent, muted = false, theme = [220, 262, 294, 330, 392], analyser;
  function unlock() {
    // iPhone tystar webbljud när ringreglaget står på ljudlöst, om sidan inte säger att den spelar upp media.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* äldre Safari */ }
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; analyser = ac.createAnalyser();
      out = ac.createGain(); out.gain.value = 1.15; bus = ac.createGain(); bus.gain.value = 0.55; bus.connect(out); out.connect(comp).connect(analyser).connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      ac.onstatechange = wake;
      if (!navigator.audioSession) { silent = new Audio(quietWav()); silent.loop = true; silent.setAttribute('playsinline', ''); } // samma effekt på äldre iPhone
      document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    }
    wake(); silent?.play().catch(() => {});
  }
  // Kameran och samtal kan pausa ljudet på iPhone, så väck det igen.
  function wake() { if (ac && ac.state !== 'running' && ac.state !== 'closed' && !document.hidden) ac.resume().catch(() => {}); }
  function quietWav() {
    const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
    for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  }
  function tone(f0, f1, dur, type = 'square', vol = 0.2, at = 0, to = out) {
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(f0, dur, vol = 0.25, at = 0, f1 = f0, to = out) {
    const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(to); s.start(t, Math.random() * 0.4); s.stop(t + dur);
  }
  const notes = (a, d, v = 0.25, type = 'triangle') => a.forEach((f, i) => tone(f, f, d * 1.6, type, v, i * d));
  const S = {
    swing: () => hiss(500, 0.16, 0.5, 0, 2600),
    hit: () => { tone(200, 55, 0.16, 'square', 0.35); hiss(900, 0.09, 0.8); tone(95, 40, 0.18, 'sine', 0.7); },
    kill: () => { S.hit(); hiss(1800, 0.3, 0.5, 0.05, 300); notes([523, 784], 0.07, 0.25); },
    pop: () => { hiss(2400, 0.06, 1); tone(700, 1500, 0.09, 'triangle', 0.35); }, gold: () => { S.pop(); notes([784, 988, 1319], 0.07, 0.28); },
    hurt: () => { tone(330, 90, 0.45, 'sawtooth', 0.35); tone(165, 60, 0.5, 'square', 0.25, 0.04); hiss(400, 0.25, 0.6); },
    low: () => notes([330, 262], 0.14, 0.2, 'square'),
    jump: () => tone(220, 760, 0.24, 'square', 0.22), land: () => { tone(120, 45, 0.14, 'sine', 0.6); hiss(300, 0.1, 0.4); },
    duck: () => { tone(420, 150, 0.2, 'triangle', 0.4); hiss(1600, 0.16, 0.25, 0, 400); }, dodge: () => notes([659, 880], 0.07),
    throw: () => hiss(900, 0.35, 0.5, 0, 2600), charge: () => { tone(80, 170, 0.8, 'sawtooth', 0.35); hiss(200, 0.7, 0.4); }, bite: () => tone(150, 420, 0.4, 'sawtooth', 0.16),
    flap: () => { hiss(700, 0.07, 0.35); hiss(700, 0.07, 0.35, 0.11); }, spawn: () => tone(180, 320, 0.16, 'triangle', 0.22), roll: () => { hiss(160, 0.8, 0.7); tone(60, 45, 0.7, 'sine', 0.4); },
    slam: () => { tone(110, 28, 0.6, 'sine', 0.9); hiss(200, 0.45, 0.8); }, roar: () => { tone(120, 55, 1, 'sawtooth', 0.4); tone(83, 40, 1.1, 'square', 0.25); hiss(300, 0.9, 0.4); },
    wave: () => notes([392, 523, 659], 0.1), win: () => notes([523, 659, 784, 1047, 1319], 0.12, 0.3), lose: () => notes([392, 330, 262, 196], 0.18, 0.28), star: () => notes([988, 1319], 0.08, 0.3), heart: () => notes([523, 659, 880], 0.08, 0.28),
    stick: () => { tone(900, 180, 0.07, 'square', 0.3); hiss(2600, 0.07, 0.9); tone(140, 60, 0.1, 'sine', 0.6); }, kick: () => { tone(170, 50, 0.16, 'sine', 0.9); hiss(700, 0.07, 0.8); },
    save: () => { tone(240, 90, 0.14, 'sine', 0.8); hiss(500, 0.12, 0.7); notes([659, 988], 0.07, 0.25); }, net: () => hiss(3200, 0.25, 0.35, 0, 1200),
    cheer: () => { hiss(900, 1.5, 0.55, 0, 1500); hiss(1700, 1.2, 0.35, 0.1, 1100); notes([523, 659, 784, 1047], 0.09, 0.24); }, aww: () => { hiss(700, 0.8, 0.35, 0, 350); tone(300, 190, 0.5, 'triangle', 0.22); },
    whistle: () => { for (let i = 0; i < 5; i++) tone(2100, 2250, 0.05, 'square', 0.1, i * 0.045); }, horn: () => { for (const f of [175, 220, 262]) tone(f, f, 0.8, 'sawtooth', 0.16); },
    skate: () => hiss(4200, 0.14, 0.3, 0, 2200), tackle: () => { tone(110, 40, 0.3, 'square', 0.35); hiss(350, 0.25, 0.9); },
    racket: () => { tone(620, 240, 0.09, 'triangle', 0.7); hiss(1700, 0.05, 0.8); },
    bounce: () => { tone(150, 62, 0.12, 'sine', 0.7); hiss(420, 0.05, 0.35); }, rim: () => { tone(520, 470, 0.3, 'triangle', 0.4); tone(1310, 1240, 0.16, 'square', 0.08); hiss(1500, 0.04, 0.6); }, swish: () => { hiss(3600, 0.28, 0.7, 0, 1100); notes([784, 1047], 0.07, 0.25); }, catch: () => { hiss(900, 0.06, 0.9); tone(210, 110, 0.1, 'sine', 0.7); notes([659, 880], 0.07, 0.25); },
    hover: () => tone(880, 990, 0.05, 'triangle', 0.18), select: () => notes([659, 988], 0.07, 0.3), tick: () => tone(1100, 1100, 0.05, 'square', 0.14),
  };
  function music(on, scale) {
    clearInterval(timer); if (!on || !ac) return; if (scale) theme = scale; let n = 0; const bars = [0, 3, 2, 4], tune = [0, 2, 4, 2, 3, null, 2, 1, 0, 2, 3, 4, 3, null, 1, null];
    timer = setInterval(() => {
      if (muted || document.hidden || ac.state !== 'running') return; const root = theme[bars[(n >> 4) % 4]] / 2, k = tune[n % 16];
      if (n % 4 === 0) { tone(130, 42, 0.13, 'sine', 0.6, 0, bus); } if (n % 4 === 2) hiss(6500, 0.05, 0.16, 0, 6500, bus); if (n % 8 === 4) hiss(1500, 0.1, 0.3, 0, 900, bus);
      if (n % 2 === 0) tone(root, root, 0.22, 'triangle', 0.4, 0, bus); if (k !== null && (n >> 5) % 3 !== 2) tone(theme[k] * 2, theme[k] * 2, 0.17, 'square', 0.075, 0, bus); n++;
    }, 185);
  }
  return { unlock, music, play: n => { if (!ac || muted) return; wake(); S[n]?.(); }, toggle: () => { muted = !muted; if (out) out.gain.value = muted ? 0 : 1.15; return muted; },
    level: () => { const a = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(a); return Math.max(...a.map(Math.abs)); }, state: () => ac?.state, names: Object.keys(S) };
}
