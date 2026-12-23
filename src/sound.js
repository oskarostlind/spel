// Alla ljud skapas i kod, så det finns inga ljudfiler att licensiera.
export function createSound() {
  let ac, out, noise, timer, muted = false;
  function unlock() {
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0.5; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function tone(f0, f1, dur, type = 'square', vol = 0.2, at = 0) {
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur);
  }
  function hiss(freq, dur, vol = 0.25, at = 0) {
    const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.4); s.stop(t + dur);
  }
  const S = {
    swing: () => hiss(1400, 0.12, 0.12), hit: () => { tone(190, 60, 0.13, 'square', 0.25); hiss(700, 0.1, 0.4); },
    kill: () => { tone(230, 50, 0.18, 'square', 0.25); hiss(900, 0.16, 0.45); [523, 784].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.22, 0.06 + i * 0.07)); },
    hurt: () => tone(210, 70, 0.4, 'sawtooth', 0.22), jump: () => tone(260, 620, 0.2, 'triangle', 0.25), dodge: () => [659, 880].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.22, i * 0.07)),
    throw: () => hiss(2200, 0.25, 0.15), charge: () => tone(90, 160, 0.6, 'sawtooth', 0.2), slam: () => { tone(110, 30, 0.5, 'sine', 0.6); hiss(200, 0.4, 0.5); },
    wave: () => [392, 523, 659].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.22, i * 0.1)), win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.25, i * 0.12)),
  };
  function music(on) {
    clearInterval(timer); if (!on || !ac) return; let n = 0; const bass = [110, 110, 131, 98], lead = [440, 0, 523, 587, 0, 523, 440, 392];
    timer = setInterval(() => { if (muted || document.hidden) return; if (n % 2 === 0) tone(bass[(n >> 3) % 4], bass[(n >> 3) % 4], 0.2, 'triangle', 0.16); if (n % 4 === 0) tone(120, 40, 0.12, 'sine', 0.3); if (n % 4 === 2) hiss(6000, 0.05, 0.07); const l = lead[n % 8]; if (l && (n >> 4) % 2) tone(l, l, 0.13, 'square', 0.025); n++; }, 200);
  }
  return { unlock, music, play: n => { if (ac && !muted) S[n]?.(); } };
}
