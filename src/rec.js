// Testläge för felsökning av rörelser. Av för alla utom den som öppnat testlänken (#test=nyckel) en gång på enheten.
// Skickar korta utdrag när händer eller fötter rör sig: lägen för händer, axlar, höfter och fötter samt vad spelet tolkade. Aldrig bild eller ljud.
const LS = 11, RS = 12, LW = 15, RW = 16, LH = 23, RH = 24, LF = 27, RF = 28, EVERY = 4000, STEP = 60, LONGEST = 2500;
export function createRec(onChange = () => {}) {
  let api = {}, key = null, on = false, lent = false, session = Math.random().toString(36).slice(2, 8), T = 0, ring = [], clip = null, out = [], sent = 0, seq = 0, frames = 0, seen = 0, t0 = 0, where = '';
  const save = () => { if (!lent) try { localStorage.setItem('mobbarenan-test', JSON.stringify({ key, on })); } catch { /* privat läge */ } onChange(on, !!key); };
  function pair() {
    try { ({ key, on } = JSON.parse(localStorage.getItem('mobbarenan-test')) || { key: null, on: false }); } catch { /* privat läge */ }
    const m = location.hash.match(/^#test=(\w+)$/); if (m) { key = m[1]; on = true; history.replaceState(null, '', location.pathname); save(); }
    if (!location.protocol.startsWith('http')) on = false; onChange(on, !!key);
  }
  // Servern tar bara emot bokstäver, siffror och några få tecken. Ett enda annat tecken skulle kasta hela utdraget.
  const clean = s => s.replace(/[^\wåäöÅÄÖ .,:;=+\-%/]/g, ' ');
  function flush(t) {
    if (!on || !out.length && t - sent < EVERY * 4 || t - sent < EVERY) return;
    const head = `s=${session} n=${seq++} ${where} fps=${(frames / Math.max(0.1, (t - t0) / 1000)).toFixed(1)} syns=${frames ? (seen / frames * 100).toFixed(0) : 0}${api.note ? ' ' + api.note : ''}`; frames = seen = 0; t0 = t; sent = t;
    let body = clean(head); while (out.length && body.length + out[0].length < 11000) body += '|' + clean(out.shift()); out = [];
    fetch('api/rec', { method: 'POST', headers: { 'x-test': key }, body, keepalive: true }).then(r => { if (r.status === 403) { on = false; save(); } }, () => {});
  }
  const n = v => Math.round(Math.max(-9, Math.min(9, v)) * 100);
  function close() { if (!clip) return; out.push(`t${Math.round(clip.t / 100)} ${clip.ev.join(' ') || 'inget'};` + clip.f.map(q => q.v.join(',')).join(';')); clip = null; }
  // info: { level, state, st }. Rad per bild: ms, vänster hand x,y,synlighet, höger hand x,y,synlighet, axelbredd, höft x, vänster fot y, höger fot y (hundradelar av bållängden från axlarna)
  function frame(lm, aspect, t, info) {
    if (!on) return; frames++; where = `${info.level} ${info.state}`; if (!lm || lm[LS].visibility < 0.3 || lm[RS].visibility < 0.3) { close(); ring = []; flush(t); return; } seen++;
    const sx = (lm[LS].x + lm[RS].x) / 2 * aspect, sy = (lm[LS].y + lm[RS].y) / 2, hx = (lm[LH].x + lm[RH].x) / 2 * aspect, hy = (lm[LH].y + lm[RH].y) / 2, now = Math.hypot(sx - hx, sy - hy) || 1; T = T ? T * 0.95 + now * 0.05 : now;
    const X = i => -(lm[i].x * aspect - sx) / T, Y = i => (sy - lm[i].y) / T, vis = i => Math.round((lm[i].visibility ?? 1) * 9);
    const q = { t, l: [X(LW), Y(LW)], r: [X(RW), Y(RW)], f: [Y(LF), Y(RF)] };
    const last = clip?.f.at(-1) || ring.at(-1); if (last && t - last.t < STEP) return;
    q.v = [last ? Math.round(t - last.t) : 0, n(q.l[0]), n(q.l[1]), vis(LW), n(q.r[0]), n(q.r[1]), vis(RW), n((lm[LS].x - lm[RS].x) * aspect / T), n(-hx / T), n(q.f[0]), n(q.f[1])];
    ring.push(q); while (t - ring[0].t > 600) ring.shift();
    const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), old = ring.find(p => t - p.t < 330) || q, moving = far(q.l, old.l) > 0.3 || far(q.r, old.r) > 0.3 || Math.abs(q.f[0] - old.f[0]) > 0.2 || Math.abs(q.f[1] - old.f[1]) > 0.2;
    if (!clip && moving) clip = { t, f: ring.slice(0, -1), ev: [`${info.state} d${Math.round(info.st * 10)}`], quiet: t };
    if (clip) { clip.f.push(q); if (moving) clip.quiet = t; if (t - clip.quiet > 350 || t - clip.t > LONGEST) close(); }
    flush(t);
  }
  function event(name, ok, t) { if (!on) return; const s = `${name}${ok === undefined ? '' : ok ? '+' : '-'}`; if (clip) clip.ev.push(`${s}:${Math.round(t - clip.f[0].t)}`); else out.push(`t${Math.round(t / 100)} ${s}`); }
  // Koden från startmenyn. Ger true om servern godkänner den.
  async function code(c) { c = c.trim().toUpperCase(); if (!/^\w+$/.test(c)) return false; const r = await fetch('api/rec', { method: 'POST', headers: { 'x-test': c }, body: 'kopplad' }); if (!r.ok) return false; key = c; on = true; lent = false; save(); return true; }
  // I tv-läget följer testläget med från mobilen. Det gäller bara tills sidan stängs och sparas inte på tv:n.
  function lend(k) { if (on && key === k) return; key = k; on = lent = true; save(); }
  return api = { note: '', pair, code, lend, get key() { return key; }, frame, event, toggle: () => { if (key) { on = !on; save(); } }, get on() { return on; } };
}
