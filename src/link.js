// Tv-webbläsare från 2021 och 2022 läser den vanliga koden men saknar at().
if (![].at) Object.defineProperty(Array.prototype, 'at', { value(i) { return this[i < 0 ? this.length + i : i]; }, writable: true, configurable: true });
// Tv-läget: spelet körs på tv:n och mobilen är bara kamera. Mobilen skickar ledpunkter (siffror), aldrig bild.
// Enheterna kopplas ihop med en tillfällig kod och pratar sedan direkt med varandra på hemmets nätverk (WebRTC).
const POLL = 2000, PING = 500, LOST = 2500, RETRY = 3000, SLOW = 15000, REDO = [3000, 5000, 10000, 20000, 30000, 60000, 60000, 60000, 60000, 60000], CODE_MS = 9 * 60000, POINTS = 33, BYTES = 16 + POINTS * 7 * 4;
export const canLink = () => typeof RTCPeerConnection === 'function' && /^https?:$/.test(location.protocol);
const id = () => [...crypto.getRandomValues(new Uint8Array(16))].map(v => v.toString(16).padStart(2, '0')).join('');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function call(body) {
  const r = await fetch('api/pair', { method: 'POST', body: JSON.stringify(body) });
  if (!r.ok) throw Object.assign(new Error('pair ' + r.status), { status: r.status }); return r.json();
}
// Alla adresser samlas i ett enda paket, så att det räcker med ett utbyte via servern. Ingen utomstående server frågas om adresser.
const gathered = pc => new Promise(done => { if (pc.iceGatheringState === 'complete') return done(); setTimeout(done, 2500); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && done()); });
function connect() {
  const pc = new RTCPeerConnection();
  const pose = pc.createDataChannel('pose', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }), ctl = pc.createDataChannel('ctl', { negotiated: true, id: 2 });
  pose.binaryType = 'arraybuffer'; return { pc, pose, ctl };
}

// ---------- en bild = tid, bildformat och 33 punkter i två mått. Exakt samma tal som modellen gav. ----------
export function pack(lm, world, aspect, t) {
  const v = new DataView(new ArrayBuffer(lm ? BYTES : 16)); v.setFloat64(0, t); v.setFloat64(8, aspect); if (!lm) return v.buffer; let o = 16;
  for (let i = 0; i < POINTS; i++) for (const n of [lm[i].x, lm[i].y, lm[i].z, lm[i].visibility ?? 1, world[i].x, world[i].y, world[i].z]) { v.setFloat32(o, n); o += 4; }
  return v.buffer;
}
export function unpack(buf) {
  if (!(buf instanceof ArrayBuffer) || buf.byteLength !== 16 && buf.byteLength !== BYTES) return null;
  const v = new DataView(buf), f = { t: v.getFloat64(0), aspect: v.getFloat64(8) }; if (!Number.isFinite(f.t) || !(f.aspect > 0.1 && f.aspect < 10)) return null; if (buf.byteLength === 16) return f;
  f.lm = []; f.world = []; let o = 16; const n = () => { const x = v.getFloat32(o); o += 4; return x; };
  for (let i = 0; i < POINTS; i++) { f.lm.push({ x: n(), y: n(), z: n(), visibility: n() }); f.world.push({ x: n(), y: n(), z: n() }); }
  return f;
}
// Mobilens klocka översatt till tv:ns. Snabbaste paketet de senaste sekunderna gäller, så ryck i nätet stör inte farten i rörelserna.
export function clock() {
  let seen = [], last = -Infinity;
  return (sent, now) => { const d = now - sent; seen = seen.filter(q => now - q.now < 5000 && q.d < d); seen.push({ now, d }); return last = Math.max(last + 1, sent + seen[0].d); };
}

// ---------- tv:n ----------
// on.frame(lm, world, aspect, t), on.state({ live, code, old, error, rtt }), on.hello(msg)
export function createTv(on) {
  let room, cur = null, next = null, heard = 0, state = { live: false }, off = false, asking = 0, fails = 0, redo;
  try { room = sessionStorage.getItem('mobbarenan-rum'); } catch { /* privat läge */ }
  const newRoom = () => { room = id(); try { sessionStorage.setItem('mobbarenan-rum', room); } catch { /* privat läge */ } }; if (!room) newRoom();
  const set = s => { state = { ...state, ...s }; on.state(state); };
  const drop = l => { if (!l) return; l.dead = true; l.pc.close(); };
  function wire(l) {
    const time = clock(); let newest = -Infinity;
    const alive = () => { if (l.dead || off) return; heard = performance.now(); if (cur !== l) { drop(cur); cur = l; } if (next) { if (next !== l) drop(next); next = null; } if (!state.live) set({ live: true, code: null, old: false, error: null }); };
    l.pose.onmessage = e => { const now = performance.now(), f = unpack(e.data); if (!f || l.dead || f.t <= newest) return; newest = f.t; alive(); on.frame(f.lm, f.world, f.aspect, time(f.t, now)); };
    l.ctl.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; } if (l.dead) return;
      if (m.k === 'bye') { drop(l); if (cur === l) cur = null; newRoom(); set({ live: false }); ask(); return; }
      alive(); if (m.k === 'ping') { l.ctl.send(JSON.stringify({ k: 'pong', t: m.t })); state.rtt = m.rtt; } if (m.k === 'hello') on.hello(m);
    };
    l.ctl.onopen = () => l.ctl.send(JSON.stringify({ k: 'room', room }));
    l.pc.oniceconnectionstatechange = () => { if (l.dead || l.pc.iceConnectionState !== 'failed') return; if (l === next) { next = null; ask(); } };
  }
  async function ask() {
    clearTimeout(redo); const turn = ++asking; drop(next); const l = next = connect(), nr = id(); wire(l); const mine = () => !off && turn === asking && !l.dead && next === l;
    try {
      await l.pc.setLocalDescription(await l.pc.createOffer()); await gathered(l.pc); if (!mine()) return;
      const { code } = await call({ op: 'offer', room, id: nr, sdp: l.pc.localDescription.sdp }); if (!mine()) return; fails = 0; set({ code, old: false, error: null });
      for (const end = performance.now() + CODE_MS; mine() && performance.now() < end;) {
        await wait(POLL); if (!mine()) return; let r; try { r = await call({ op: 'poll', id: nr }); } catch { continue; } if (!mine()) return;
        if (r.sdp) { await l.pc.setRemoteDescription({ type: 'answer', sdp: r.sdp }); await wait(15000); if (mine()) ask(); return; } // svarade men kom inte fram: ny kod
      }
      if (mine()) { drop(l); next = null; set({ code: null, old: true }); }
    } catch (e) { console.error(e); if (mine()) { drop(l); next = null; set({ code: null, error: 'net' }); if (fails < REDO.length) redo = setTimeout(() => { if (!off && !state.live && !next) ask(); }, REDO[fails++]); } } // nätet kommer ofta tillbaka av sig självt
  }
  const timer = setInterval(() => { if (state.live && performance.now() - heard > LOST) { set({ live: false }); ask(); } }, 250);
  return { ask: () => { fails = 0; return ask(); }, get state() { return state; }, get link() { return cur; }, stop() { off = true; clearInterval(timer); clearTimeout(redo); drop(cur); drop(next); } };
}

// ---------- mobilen ----------
// on.state({ live, rtt }). join(kod) kastar { status: 404 } när koden är fel.
export function createCam(on, hello) {
  let l = null, room = null, heard = 0, off = false, state = { live: false, rtt: null }, timer, busy = false, tried = 0, misses = 0; const trips = [];
  const set = s => { state = { ...state, ...s }; on.state(state); };
  async function open(offer) { // offer: { room, id, sdp }
    if (off) return; if (l) { l.dead = true; l.pc.close(); } const n = l = connect(); room = offer.room;
    n.ctl.onopen = () => { if (n.dead) return; heard = performance.now(); n.ctl.send(JSON.stringify({ k: 'hello', ...hello() })); };
    n.ctl.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; } if (n.dead) return; heard = performance.now();
      if (m.k === 'pong') { trips.push(performance.now() - m.t); if (trips.length > 9) trips.shift(); state.rtt = Math.round([...trips].sort((a, b) => a - b)[trips.length >> 1]); }
      if (m.k === 'room') room = m.room; misses = 0; if (!state.live || m.k === 'pong') set({ live: true });
    };
    await n.pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp }); await n.pc.setLocalDescription(await n.pc.createAnswer()); await gathered(n.pc); if (off || n.dead) return;
    try { await call({ op: 'answer', room, id: offer.id, sdp: n.pc.localDescription.sdp }); } catch (e) { n.dead = true; n.pc.close(); if (l === n) l = null; throw e; } tried = performance.now();
  }
  let used = null;
  async function again() { // tv:n lägger upp en ny adress i samma rum när kontakten bryts
    if (busy || off || document.hidden || performance.now() - tried < (tried && l && ['new', 'checking'].includes(l.pc.iceConnectionState) ? 12000 : misses > 40 ? SLOW : RETRY)) return; busy = true; misses++; tried = performance.now();
    try { const o = await call({ op: 'join', room }); if (!off && !state.live && o.id !== used) { used = o.id; await open(o); } } catch { /* provar igen */ } busy = false;
  }
  function beat() {
    if (off) return; const now = performance.now(); if (l?.ctl.readyState === 'open') l.ctl.send(JSON.stringify({ k: 'ping', t: now, rtt: state.rtt }));
    if (state.live && now - heard > LOST) { trips.length = 0; set({ live: false, rtt: null }); } if (!state.live && room && now - heard > LOST) again();
  }
  return {
    find: (code, r) => call(r ? { op: 'join', room: r } : { op: 'join', code }),
    // known: mobilen har varit kopplad till rummet förut. Då kan adressen vara gammal, och vi väntar på tv:ns nya i stället för att ge upp.
    async start(offer, known) {
      if (off) return; used = offer.id; heard = performance.now() + 12000; timer = setInterval(beat, PING);
      try { await open(offer); } catch (e) { if (off) return; if (!known || e.status !== 404 && e.status !== 409) throw e; heard = -Infinity; }
    },
    send(lm, world, aspect, t) { if (l?.pose.readyState === 'open' && l.pose.bufferedAmount < 4000) l.pose.send(pack(lm, world, aspect, t)); },
    get room() { return room; }, get state() { return state; }, get link() { return l; },
    stop() { if (off) return; off = true; clearInterval(timer); const old = l; if (old?.ctl.readyState === 'open') old.ctl.send(JSON.stringify({ k: 'bye' })); setTimeout(() => old?.pc.close(), 300); },
  };
}
