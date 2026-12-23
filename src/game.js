import * as THREE from 'three';
import { THEMES } from './themes.js';

const PLAYER_H = 1.65;
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

const POINTS = { slime: 10, bat: 12, thrower: 20, boulder: 10, bull: 15, gate: 10, beam: 10, balloon: 10, heart: 10, boss: 100 };
const BOSS = {
  sten: { name: 'Stenjätten', hp: 14, a: 0x6a6192, b: 0x857bae, moss: 0x4f9d7e, core: 0x7df5e6, moves: ['sweep', 'slam'] },
  kristall: { name: 'Kristalljätten', hp: 17, a: 0x3f6cb8, b: 0x5a94dc, moss: 0xb06cf0, core: 0xf06cc0, moves: ['volley', 'slam', 'sweep'] },
  glod: { name: 'Glödjätten', hp: 20, a: 0x3a2630, b: 0x573a40, moss: 0xff7a2a, core: 0xffc23a, moves: ['slam', 'volley', 'sweep', 'slam'] },
};

export function createGame(canvas, ui, sfx) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !globalThis.LEGACY, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, globalThis.LEGACY ? 1 : 1.5));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 24, 75);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 260);
  scene.add(camera);
  const hemi = new THREE.HemisphereLight(); scene.add(hemi);
  const sun = new THREE.DirectionalLight(); sun.position.set(-14, 16, 8); scene.add(sun);

  function resize() {
    const w = canvas.clientWidth || 1280, h = canvas.clientHeight || 720;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w / h < 1 ? 82 : 60; camera.updateProjectionMatrix();
  }
  resize();

  // ---------- material: egen 16x16-textur, ritad i kod ----------
  function grain(seed, lo, contrastEdge) {
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d'), r = rng(seed);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let v = lo + r() * (255 - lo);
      if (contrastEdge && (x === 0 || y === 15)) v *= 0.86;
      if (contrastEdge && (y === 0 || x === 15)) v = Math.min(255, v * 1.06);
      g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.fillRect(x, y, 1, 1);
    }
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const GROUND = grain(11, 196, true), SKIN = grain(29, 218, false);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const GMAT = new THREE.MeshLambertMaterial({ map: GROUND }), FMAT = new THREE.MeshLambertMaterial();
  const mats = new Map();
  function mat(color, o = {}) {
    const k = color + JSON.stringify(o);
    if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, map: SKIN, ...o }));
    return mats.get(k);
  }
  const glow = color => { const k = 'g' + color; if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color, fog: false })); return mats.get(k); };

  // ---------- världen byggs om för varje bana ----------
  let world, bits, crystals, themeName, C$;
  const own = []; // det som ska kastas när världen byts
  function setTheme(name) {
  if (name === themeName) return; themeName = name; const P = C$ = THEMES[name];
  if (world) { scene.remove(world); for (const o of own.splice(0)) o.dispose(); }
  world = new THREE.Group(); scene.add(world); scene.fog.color.set(P.fog);
  hemi.color.set(P.hemi[0]); hemi.groundColor.set(P.hemi[1]); hemi.intensity = P.hemi[2]; sun.color.set(P.light[0]); sun.intensity = P.light[1];
  const keep = o => { own.push(o); return o; };
  {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    P.sky.forEach((c, i) => gr.addColorStop([0, 0.28, 0.42, 0.5][i], c)); gr.addColorStop(1, P.sky[3]);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
    world.add(new THREE.Mesh(keep(new THREE.SphereGeometry(200, 24, 16)), keep(new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }))));
    if (P.sun) { const s = new THREE.Mesh(cube, glow(P.sun)); s.scale.set(17, 17, 1); s.position.set(-34, 27, -150); world.add(s); }
  }

  // ---------- världen, ett enda instansat block-nät ----------
  {
    const blocks = [], r = rng(5);
    const height = (x, z) => {
      const d = Math.max(Math.abs(x) - 7, -z - 24, 0);
      return d <= 0 ? 0 : Math.floor(Math.min(9, d * 0.42 + Math.sin(x * 0.45) * 1.3 + Math.cos(z * 0.38 + x * 0.2) * 1.3));
    };
    const MOSS = P.ground, PATH = P.path, ROCK = P.rock;
    const pick = a => a[Math.floor(r() * a.length)];
    for (let x = -27; x <= 27; x++) for (let z = -46; z <= 4; z++) {
      const h = Math.max(0, height(x, z));
      const path = Math.abs(x + Math.sin(z * 0.3) * 0.7) < 3.2 && h === 0;
      blocks.push([x, h - 0.5, z, pick(path ? PATH : h > 5 ? ROCK : MOSS)]);
      for (let k = 1; k <= Math.min(h, 3); k++) blocks.push([x, h - 0.5 - k, z, pick(ROCK)]);
      if (h > 0 && h < 6 && r() < P.trees && z < -3) {              // träd
        const th = 2 + Math.floor(r() * 2), leaf = pick(P.leaves);
        for (let k = 0; k < th; k++) blocks.push([x, h + 0.5 + k, z, P.trunk]);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let k = 0; k < 2; k++)
          if (!(k && a && b)) blocks.push([x + a, h + 0.5 + th + k, z + b, pick(leaf)]);
      }
    }
    // ruinpelare längs banan
    for (const z of [-5, -12, -19]) for (const sx of [-6, 6]) {
      const n = 3 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) blocks.push([sx, k + 0.5, z, pick(ROCK)]);
    }
    // jättesvampar, blommor och en stenport längst bort
    for (const [mx, mz, h, col] of [[-9, -9, 4, P.caps[0]], [10, -14, 5, P.caps[1]], [-10, -20, 6, P.caps[2]], [8, -6, 3, P.caps[0]]]) {
      const g = Math.max(0, height(mx, mz));
      for (let k = 0; k < h; k++) blocks.push([mx, g + 0.5 + k, mz, 0xf6e7d0]);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) < 4) blocks.push([mx + a, g + h + 0.5 - (Math.max(Math.abs(a), Math.abs(b)) === 2 ? 1 : 0), mz + b, (a * 3 + b * 5) % 4 === 0 ? 0xfff3dc : col]);
    }
    for (let k = 0; k < 8; k++) for (const sx of [-5, 5]) { blocks.push([sx, k + 0.5, -27, pick(ROCK)]); if (k % 3 === 1) blocks.push([sx, k + 0.5, -26, P.crystal]); }
    for (let x = -6; x <= 6; x++) for (let k = 0; k < 2; k++) if (!(k && x % 2)) blocks.push([x, 8.5 + k, -27, k ? pick(MOSS) : pick(ROCK)]);
    // svävande öar
    if (P.islands) for (const [ix, iy, iz, n] of [[-19, 17, -34, 4], [17, 20, -40, 5], [2, 23, -45, 3]])
      for (let k = 0; k <= n; k++) for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (a * a + b * b < (n - k) * (n - k) + 0.6 + r() * 1.5) {
        blocks.push([ix + a, iy - k, iz + b, k ? pick(ROCK) : pick(MOSS)]); if (!k && r() < 0.12) blocks.push([ix + a, iy + 1, iz + b, P.leaves[0][0]]);
      }
    // grottak med droppstenar och hängande kristaller
    if (P.ceiling) for (let x = -20; x <= 20; x++) for (let z = -44; z <= 2; z++) {
      const y = 12 + Math.round(Math.sin(x * 0.5) * 1.2 + Math.cos(z * 0.45) * 1.2); blocks.push([x, y, z, pick(ROCK)]);
      if (r() < 0.05) { const n = 1 + Math.floor(r() * 4), c = r() < 0.4 ? pick(P.caps) : 0; for (let k = 1; k <= n; k++) blocks.push([x, y - k, z, c || pick(ROCK)]); }
    }
    // Äldre tv: bara blocksidor som kan synas ritas, en ruta per sida i stället för hela kuben. Samma bild, en bråkdel så mycket att räkna på.
    const sides = [], full = new Set(globalThis.LEGACY ? blocks.map(b => b.slice(0, 3).join()) : []), open = (x, y, z) => !full.has([x, y, z].join());
    if (globalThis.LEGACY) blocks.forEach(([x, y, z], i) => {
      if (open(x, y, z + 1)) sides.push([i, 0, 0, 0, 0, 0.5]); if (y < 5 && open(x, y + 1, z)) sides.push([i, -Math.PI / 2, 0, 0, 0.5, 0]); if (y > 0.6 && open(x, y - 1, z)) sides.push([i, Math.PI / 2, 0, 0, -0.5, 0]);
      if (x < 4 && open(x + 1, y, z)) sides.push([i, 0, Math.PI / 2, 0.5, 0, 0]); if (x > -4 && open(x - 1, y, z)) sides.push([i, 0, -Math.PI / 2, -0.5, 0, 0]);
    });
    const m = keep(globalThis.LEGACY ? new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), GMAT, sides.length) : new THREE.InstancedMesh(cube, GMAT, blocks.length));
    if (P.lava) for (const sx of [-1, 1]) for (let z = -24; z <= 3; z++) { const o = new THREE.Mesh(cube, glow(P.water[(z + 30) % 3])); o.scale.set(1.3, 0.1, 1); o.position.set(sx * 4.4, 0.02, z); world.add(o); }
    const M = new THREE.Matrix4(), C = new THREE.Color();
    if (globalThis.LEGACY) { const tint = blocks.map(b => new THREE.Color(b[3]).multiplyScalar(0.93 + r() * 0.12)), E = new THREE.Euler(); sides.forEach(([i, rx, ry, dx, dy, dz], k) => { const b = blocks[i]; m.setMatrixAt(k, M.makeRotationFromEuler(E.set(rx, ry, 0)).setPosition(b[0] + dx, b[1] + dy, b[2] + dz)); m.setColorAt(k, tint[i]); }); }
    else blocks.forEach((b, i) => { M.makeTranslation(b[0], b[1], b[2]); m.setMatrixAt(i, M); m.setColorAt(i, C.set(b[3]).multiplyScalar(0.93 + r() * 0.12)); });
    m.frustumCulled = false; world.add(m);
    for (const [x, z] of [[-6, -5], [6, -5], [-6, -12], [6, -12]]) {
      const l = new THREE.Mesh(cube, glow(P.crystal)); l.scale.setScalar(0.55); l.position.set(x * 0.88, 1.1, z + 0.9); l.rotation.set(0.6, 0.7, 0); l.userData.crystal = 1; world.add(l);
    }
  }
  // små block: blommor, moln, vattenfall och eldflugor
  bits = { clouds: [], water: [], air: [] };
  {
    const r = rng(41), put = (x, y, z, w, h, d, material) => { const o = new THREE.Mesh(cube, material); o.position.set(x, y, z); o.scale.set(w, h, d); world.add(o); return o; };
    const PETAL = P.petals, fl = keep(new THREE.InstancedMesh(cube, FMAT, 180)), M = new THREE.Matrix4(), C = new THREE.Color();
    for (let i = 0; i < 90; i++) { const sx = r() < 0.5 ? -1 : 1, x = sx * (4.4 + r() * 2.4), z = -1 - r() * 21, h = 0.18 + r() * 0.2;
      fl.setMatrixAt(i * 2, M.makeScale(0.05, h, 0.05).setPosition(x, h / 2, z)); fl.setColorAt(i * 2, C.set(0x2f7f62)); fl.setMatrixAt(i * 2 + 1, M.makeScale(0.17, 0.12, 0.17).setPosition(x, h + 0.05, z)); fl.setColorAt(i * 2 + 1, C.set(PETAL[Math.floor(r() * PETAL.length)])); }
    world.add(fl);
    const cm = keep(new THREE.MeshBasicMaterial({ color: P.cloud || 0, transparent: true, opacity: 0.85, fog: false }));
    if (P.cloud) for (let i = 0; i < 9; i++) { const x = -70 + i * 17, y = 30 + r() * 14, z = -90 - r() * 20; for (let k = 0; k < 3; k++) bits.clouds.push(put(x + k * 4 - 4, y + (k === 1 ? 1.5 : 0), z, 7 - k, 2.5, 5, cm)); }
    const wm = P.water.map(c => keep(new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: P.lava ? 0.7 : 0.15, transparent: true, opacity: 0.85 })));
    for (let i = 0; i < 22; i++) { const o = put(-19 + (i % 2 ? 0.55 : -0.55), 0, -29.6, 1, 1.5, 0.5, wm[i % 3]); o.userData.o = i / 22; bits.water.push(o); }
    for (let i = 0; i < P.air.n; i++) { const q = P.air.size * (0.7 + r() * 0.7), o = put(0, 0, 0, q, q, q, glow(P.air.color[i % P.air.color.length])); o.userData = { x: (r() - 0.5) * 16, y: r() * 7, z: 1 - r() * 20, p: r() * 9 }; if (Math.abs(o.userData.x) < 2.2) o.userData.z -= 6; bits.air.push(o); }
  }
  crystals = world.children.filter(o => o.userData.crystal);
  }

  // ---------- figurbyggare ----------
  function box(parent, w, h, d, x, y, z, material) {
    const m = new THREE.Mesh(cube, material); m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
  }
  function joint(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1d1533, transparent: true, opacity: 0.32, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function shadow(root, s) { const m = new THREE.Mesh(shadowGeo, shadowMat); m.scale.set(s, 1, s); m.position.y = 0.02; root.add(m); return m; }
  const DARK = 0x231a3d;

  const build = {
    slime(root) {
      const hue = [0x5fd0e8, 0xf7b84b, 0xb58cf2][Math.floor(Math.random() * 3)], b = joint(root, 0, 0, 0);
      box(b, 0.62, 0.62, 0.62, 0, 0.55, 0, mat(hue));
      const o = box(b, 1.1, 1.05, 1.1, 0, 0.55, 0, mat(hue, { transparent: true, opacity: 0.55 })); o.renderOrder = 2;
      for (const s of [-1, 1]) { box(b, 0.2, 0.26, 0.05, s * 0.25, 0.68, 0.57, glow(DARK)); box(b, 0.08, 0.08, 0.05, s * 0.25 + 0.04, 0.74, 0.59, glow(0xffffff)); }
      const mouth = box(b, 0.34, 0.1, 0.05, 0, 0.36, 0.57, glow(DARK));
      return { body: b, mouth, color: hue, top: 1.1 };
    },
    thrower(root) {
      const bone = mat(0xf3ead6), b = joint(root, 0, 0, 0), cape = mat(0x8c3b6b);
      const legL = joint(b, -0.17, 0.8, 0), legR = joint(b, 0.17, 0.8, 0);
      for (const l of [legL, legR]) box(l, 0.17, 0.8, 0.17, 0, -0.4, 0, bone);
      box(b, 0.17, 0.75, 0.17, 0, 1.15, 0, bone);
      for (const y of [1.0, 1.2, 1.4]) box(b, 0.58, 0.11, 0.3, 0, y, 0, bone);
      box(b, 0.7, 0.95, 0.08, 0, 1.1, -0.22, cape); box(b, 0.8, 0.16, 0.46, 0, 1.56, 0, cape);
      const head = joint(b, 0, 1.64, 0);
      box(head, 0.6, 0.52, 0.56, 0, 0.28, 0, bone); box(head, 0.42, 0.14, 0.44, 0, -0.03, 0.03, bone);
      for (const s of [-1, 1]) box(head, 0.16, 0.16, 0.05, s * 0.15, 0.3, 0.28, glow(DARK));
      const armL = joint(b, -0.42, 1.5, 0), armR = joint(b, 0.42, 1.5, 0);
      for (const a of [armL, armR]) box(a, 0.15, 0.75, 0.15, 0, -0.35, 0, bone);
      const held = joint(armR, 0, -0.75, 0); boneShape(held);
      return { body: b, legL, legR, armL, armR, head, held, color: 0xf3ead6, top: 2.2 };
    },
    boulder(root) {
      const b = joint(root, 0, 0.55, 0), r = rng(77);
      box(b, 0.95, 0.95, 0.95, 0, 0, 0, mat(C$.boulder[0])); box(b, 1.1, 0.6, 0.6, 0, 0, 0, mat(C$.boulder[1])); box(b, 0.6, 1.1, 0.6, 0, 0, 0, mat(C$.boulder[2])); box(b, 0.6, 0.6, 1.1, 0, 0, 0, mat(C$.boulder[3]));
      const c = joint(b, 0, 0, 0); c.scale.set(1, 1, 1);
      for (const s of [-1.35, 1.35]) { const k = joint(b, s, 0, 0); box(k, 0.95, 0.9, 0.9, 0, 0, 0, mat(C$.boulder[1])); box(k, 0.7, 1.05, 0.6, 0, 0, 0, mat(C$.boulder[2])); }
      return { body: b, color: 0x8a81ab, top: 1.1 };
    },
    bull(root) {
      const fur = mat(0xb5452f), b = joint(root, 0, 0, 0);
      box(b, 1.05, 0.95, 1.7, 0, 1.05, -0.5, fur); box(b, 1.15, 0.4, 0.8, 0, 1.5, -0.1, mat(0x7d2c2a));
      const head = joint(b, 0, 1.15, 0.5);
      box(head, 0.7, 0.66, 0.6, 0, 0, 0.2, fur); box(head, 0.5, 0.3, 0.2, 0, -0.18, 0.56, mat(0xf0c3a0));
      for (const s of [-1, 1]) {
        box(head, 0.5, 0.15, 0.15, s * 0.55, 0.28, 0.2, mat(0xfff1d6)); box(head, 0.15, 0.36, 0.15, s * 0.76, 0.46, 0.2, mat(0xfff1d6));
        box(head, 0.13, 0.13, 0.05, s * 0.2, 0.1, 0.51, glow(0xfff06a)); box(head, 0.07, 0.07, 0.05, s * 0.12, -0.18, 0.67, glow(DARK));
      }
      const legs = [[-0.35, 0], [0.35, 0], [-0.35, -1.1], [0.35, -1.1]].map(([x, z]) => { const l = joint(b, x, 0.65, z); box(l, 0.28, 0.65, 0.28, 0, -0.33, 0, mat(0x7d2c2a)); return l; });
      return { body: b, head, legs, color: 0xb5452f, top: 1.9 };
    },
    bat(root) {
      const fur = mat(0x6a4fb0), wing = mat(0x9a7be0), b = joint(root, 0, 1.6, 0);
      box(b, 0.7, 0.66, 0.6, 0, 0, 0, fur); box(b, 0.5, 0.3, 0.1, 0, -0.08, 0.3, mat(0xcbb8f5));
      for (const s of [-1, 1]) { box(b, 0.18, 0.34, 0.12, s * 0.24, 0.45, 0, wing); box(b, 0.16, 0.18, 0.04, s * 0.17, 0.12, 0.32, glow(0xfff06a)); box(b, 0.07, 0.1, 0.04, s * 0.17, 0.12, 0.34, glow(DARK)); box(b, 0.07, 0.12, 0.05, s * 0.1, -0.2, 0.36, glow(0xffffff)); }
      const wings = [-1, 1].map(s => { const w = joint(b, s * 0.34, 0.1, 0); box(w, 0.6, 0.42, 0.07, s * 0.3, 0, 0, wing); box(w, 0.42, 0.26, 0.07, s * 0.78, 0.06, 0, wing); return w; });
      return { body: b, wings, color: 0x9a7be0, top: 2.6 };
    },
    gate(root, e) {
      const b = joint(root, 0, 0, 0), s = -e.x; // öppningen är på e.x, muren täcker resten
      for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) box(b, 0.96, 0.96, 0.8, s * (i * 0.98 + 0.05), k * 0.98 + 0.5, 0, mat(C$.path[(i + k) % 3]));
      for (let i = 0; i < 6; i += 2) box(b, 0.5, 0.4, 0.5, s * (i * 0.98 + 0.05), 3.15, 0, glow(C$.crystal));
      for (let k = 0; k < 3; k++) { box(b, 0.34, 0.16, 0.1, s * (1.2 + k * 0.7) , 1.5, 0.46, glow(0xffe27a)); box(b, 0.16, 0.5, 0.1, s * (1.05 + k * 0.7), 1.5, 0.46, glow(0xffe27a)); }
      return { body: b, color: C$.rock[0], top: 3 };
    },
    beam(root) {
      const b = joint(root, 0, 0, 0); box(b, 7, 0.55, 0.55, 0, 1.75, 0, mat(C$.trunk)); for (let i = -3; i <= 3; i++) box(b, 0.4, 0.62, 0.62, i, 1.75, 0, i % 2 ? glow(C$.crystal) : mat(0xff8fa3));
      for (const s of [-1, 1]) box(b, 0.5, 2.6, 0.5, s * 3.4, 1.3, 0, mat(C$.rock[0])); return { body: b, color: 0xff8fa3, top: 2 };
    },
    balloon(root, e) {
      const c = e.gold ? 0xffd23f : [0xff6f91, 0x6fb8f0, 0x8f7cf0, 0x5fc98a][Math.floor(Math.random() * 4)], b = joint(root, 0, 0, 0), m = e.gold ? glow(c) : mat(c), k = e.gold ? 0.85 : 1; b.scale.setScalar(k);
      box(b, 0.9, 0.8, 0.8, 0, 0, 0, m); box(b, 0.66, 1.06, 0.6, 0, 0, 0, m); box(b, 0.22, 0.14, 0.22, 0, -0.6, 0, m); box(b, 0.03, 0.8, 0.03, 0, -1.05, 0, glow(0xffffff)); box(b, 0.14, 0.24, 0.03, -0.22, 0.2, 0.41, glow(0xffffff));
      return { body: b, color: c, top: 0, gold: e.gold };
    },
    heart(root) {
      const b = joint(root, 0, 0, 0), m = glow(0xff5470); for (const [x, y] of [[-1, 1], [1, 1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, -1], [0, -1], [1, -1], [0, -2]]) box(b, 0.24, 0.24, 0.24, x * 0.22, y * 0.22, 0, m);
      return { body: b, color: 0xff5470, top: 0 };
    },
    boss(root, e) {
      const K = BOSS[e.kind || 'sten'], st = mat(K.a), st2 = mat(K.b), moss = mat(K.moss), b = joint(root, 0, 0, 0);
      const legL = joint(b, -0.65, 1.3, 0), legR = joint(b, 0.65, 1.3, 0);
      for (const l of [legL, legR]) box(l, 0.85, 1.3, 0.9, 0, -0.65, 0, st);
      const torso = joint(b, 0, 1.3, 0);
      box(torso, 2.5, 1.9, 1.3, 0, 0.95, 0, st2); box(torso, 2.7, 0.35, 1.45, 0, 1.85, 0, moss); box(torso, 0.6, 0.35, 1.45, -0.8, 1.55, 0, moss);
      const core = box(torso, 0.7, 0.7, 0.2, 0, 1.0, 0.62, glow(K.core));
      const head = joint(torso, 0, 2.0, 0.1);
      box(head, 1.15, 0.95, 1.0, 0, 0.45, 0, st); box(head, 1.25, 0.22, 1.1, 0, 0.95, 0, moss);
      const eyes = [-1, 1].map(s => box(head, 0.26, 0.17, 0.06, s * 0.28, 0.5, 0.51, glow(0xffd84a)));
      box(head, 0.6, 0.1, 0.06, 0, 0.18, 0.51, glow(DARK));
      const arms = [-1, 1].map(s => { const a = joint(torso, s * 1.65, 1.6, 0); box(a, 0.75, 1.5, 0.8, 0, -0.65, 0, st); box(a, 1.0, 0.85, 1.0, 0, -1.65, 0, st2); return a; });
      if (e.kind === 'kristall') for (const [x, h, r] of [[-1.1, 0.9, 0.4], [-0.6, 1.3, 0.15], [0.7, 1.2, -0.2], [1.15, 0.8, -0.45]]) { const c = box(torso, 0.34, h, 0.34, x, 2.1, -0.25, glow(r > 0 ? K.core : 0x8ff0ff)); c.rotation.z = r; }
      if (e.kind === 'glod') { for (const s of [-1, 1]) { box(head, 0.3, 0.3, 0.3, s * 0.7, 0.85, 0, moss); box(head, 0.24, 0.6, 0.24, s * 0.88, 1.2, 0, glow(K.core)); } for (const [x, y] of [[-0.9, 0.5], [0.8, 1.3], [0.9, 0.4], [-0.5, 1.45]]) box(torso, 0.4, 0.14, 0.08, x, y, 0.65, glow(0xff7a1a)); }
      return { body: b, legL, legR, torso, head, core, eyes, armL: arms[0], armR: arms[1], color: K.b, top: 4.3, K };
    },
  };
  function boneShape(p) {
    const w = mat(0xfff6e2); box(p, 0.62, 0.13, 0.13, 0, 0, 0, w);
    for (const s of [-1, 1]) for (const k of [-1, 1]) box(p, 0.17, 0.17, 0.17, s * 0.33, k * 0.09, 0, w);
  }

  // ---------- Kubbe, spelets egen hjälte: luva med två knoppar, halsduk och stora vantar ----------
  const hero = { root: new THREE.Group(), move: 'idle', t: 0, x: 0 };
  {
    const R = hero.root, b = hero.body = joint(R, 0, 0, 0), jacket = mat(0x3f6fd8), hood = mat(0x2fa88a), mitt = mat(0xffd23f), cream = mat(0xffe9cf), boot = mat(0x5b3f56);
    hero.legs = [-1, 1].map(s => { const l = joint(b, s * 0.2, 0.5, 0); box(l, 0.28, 0.36, 0.3, 0, -0.16, 0, mat(0x2d3a66)); box(l, 0.32, 0.18, 0.42, 0, -0.41, 0.05, boot); return l; });
    const t = hero.torso = joint(b, 0, 0.5, 0);
    box(t, 0.74, 0.62, 0.46, 0, 0.31, 0, jacket); box(t, 0.12, 0.5, 0.02, 0, 0.3, 0.24, mat(0xffffff)); box(t, 0.76, 0.1, 0.48, 0, 0.05, 0, boot);
    box(t, 0.84, 0.2, 0.58, 0, 0.66, 0, mat(0xf0743e)); hero.scarf = joint(t, 0.3, 0.62, -0.26); box(hero.scarf, 0.2, 0.6, 0.08, 0, -0.28, 0, mat(0xf0743e));
    const h = hero.head = joint(t, 0, 0.74, 0);
    box(h, 0.98, 0.82, 0.8, 0, 0.42, -0.04, hood); box(h, 0.74, 0.54, 0.1, 0, 0.36, 0.36, cream); box(h, 1.04, 0.14, 0.86, 0, 0.8, -0.02, mat(0x25876f));
    for (const s of [-1, 1]) { box(h, 0.16, 0.26, 0.16, s * 0.34, 0.98, 0, hood); box(h, 0.22, 0.2, 0.22, s * 0.34, 1.18, 0, glow(0xffe27a)); box(h, 0.13, 0.13, 0.03, s * 0.3, 0.2, 0.41, mat(0xff9d8a)); }
    hero.eyes = [-1, 1].map(s => box(h, 0.12, 0.2, 0.03, s * 0.17, 0.42, 0.42, glow(DARK))); box(h, 0.2, 0.06, 0.03, 0, 0.2, 0.42, glow(DARK));
    hero.arms = [-1, 1].map(s => { const a = joint(t, s * 0.47, 0.52, 0); box(a, 0.22, 0.4, 0.24, 0, -0.18, 0, jacket); box(a, 0.26, 0.08, 0.28, 0, -0.38, 0, mat(0xffffff)); box(a, 0.32, 0.3, 0.32, 0, -0.54, 0, mitt); return a; });
    shadow(R, 1.3); R.position.set(0, 0, -3.9); R.visible = false; scene.add(R);
  }
  function stepHero(dt) {
    const H = hero; if (!H.root.visible) return; H.t += dt; const c = H.t % 1.5 / 1.5, up = Math.sin(clamp((c - 0.25) / 0.45, 0, 1) * Math.PI);
    let y = 0, sq = 1, tx = 0, aL = [0.12, -0.12], aR = [0.12, 0.12], lean = 0;
    if (H.move === 'idle') { aR = [0, 2.5 + Math.sin(H.t * 7) * 0.3]; sq = 1 + Math.sin(H.t * 2.4) * 0.015; }
    if (H.move === 'punch') { const u = H.t % 0.9 / 0.45, k = Math.sin(clamp((u % 1) / 0.7, 0, 1) * Math.PI), g = -0.9; aL = [g - (u < 1 ? k * 0.7 : 0), -0.05]; aR = [g - (u >= 1 ? k * 0.7 : 0), 0.05]; lean = (u < 1 ? 1 : -1) * k * 0.45; H.reach = u < 1 ? [k, 0] : [0, k]; } else H.reach = [0, 0];
    if (H.move === 'duck') { sq = 1 - Math.min(1, up * 1.7) * 0.42; aL = aR = [-0.8 * up, 0]; }
    if (H.move === 'jump') { y = up * 0.7; sq = c < 0.25 ? 1 - Math.sin(c * 4 * Math.PI) * 0.18 : 1 + up * 0.05; aL = [0, -2.4 * up]; aR = [0, 2.4 * up]; }
    if (H.move === 'left' || H.move === 'right') { tx = (H.move === 'left' ? -1 : 1) * ease(up * 1.4) * 1.2; y = Math.abs(Math.sin(up * Math.PI)) * 0.12; }
    if (H.move === 'cheer') { y = Math.abs(Math.sin(H.t * 6)) * 0.3; aL = [0, -2.6]; aR = [0, 2.6]; }
    H.body.position.y = y; H.x += (tx - H.x) * Math.min(1, dt * 14); H.root.position.x = (H.side || 0) + H.x; H.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); H.torso.rotation.y = lean;
    [aL, aR].forEach((a, i) => { H.arms[i].rotation.set(a[0], 0, a[1]); H.arms[i].position.z = H.reach[i] * 0.45; });
    H.legs[0].rotation.x = H.move === 'jump' ? -up * 0.5 : 0; H.legs[1].rotation.x = H.move === 'kick' ? (c < 0.3 ? Math.sin(c / 0.3 * Math.PI) * 0.8 : -1.5 * Math.sin(clamp((c - 0.3) / 0.45, 0, 1) * Math.PI)) : 0; H.scarf.rotation.x = 0.2 + Math.sin(H.t * 3) * 0.12; const blink = H.t % 3.1 < 0.12 ? 0.15 : 1; for (const e of H.eyes) e.scale.y = 0.2 * blink;
  }
  function showHero(move, side = 0) { hero.root.visible = !!move; if (move && move !== hero.move) hero.t = 0; hero.move = move || 'idle'; hero.side = side; }

  // ---------- spelarens nävar ----------
  const fists = {};
  for (const [side, s] of [['left', -1], ['right', 1]]) {
    const g = joint(camera, s * 0.55, -0.5, -0.95);
    box(g, 0.24, 0.24, 0.26, 0, 0, 0, mat(0xffd23f)); box(g, 0.2, 0.2, 0.5, 0, -0.02, 0.36, mat(0x3f6fd8));
    box(g, 0.26, 0.07, 0.1, 0, 0.1, 0.16, mat(0xffffff));
    fists[side] = { g, s, t: 9 };
  }

  // ---------- partiklar ----------
  const PN = 220, parts = Array.from({ length: PN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, r: 0 }));
  const pm = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), PN); pm.frustumCulled = false; scene.add(pm);
  { const C = new THREE.Color(1, 1, 1); for (let i = 0; i < PN; i++) pm.setColorAt(i, C); }
  let pi = 0; const D = new THREE.Object3D(), PC = new THREE.Color();
  function burst(x, y, z, color, n, power = 4) {
    for (let i = 0; i < n; i++) {
      const q = parts[pi]; q.life = 0.6 + Math.random() * 0.5; q.s = 0.09 + Math.random() * 0.15; q.r = Math.random() * 6;
      q.p.set(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, z);
      q.v.set((Math.random() - 0.5) * power * 1.4, Math.random() * power, (Math.random() - 0.6) * power);
      pm.setColorAt(pi, PC.set(Math.random() < 0.25 ? 0xffffff : color)); pi = (pi + 1) % PN;
    }
    pm.instanceColor.needsUpdate = true;
  }

  // ---------- spelläge ----------
  const S = { phase: 'idle', t: 0, score: 0, hearts: 5, combo: 0, best: 0, hits: 0, dodged: 0, hurt: 0, spawned: 0, mobs: [], shots: [], x: 0, duck: 0, jumpT: 9, duckT: 9, shake: 0, hint: null };
  const input = { x: 0, duck: false };
  let idx = 0, wait = 0, clock = 0, level = null, queue = [], rand = Math.random, genN = 0, speed = 1, lastSec = 0;

  const HAZARD = ['boulder', 'bull', 'gate', 'beam'], SOFT = ['slime', 'bat', 'balloon', 'heart'], FLOAT = ['balloon', 'heart'], isHazard = m => HAZARD.includes(m.type);
  function spawn(type, x = 0, z, e = { x }) {
    const root = new THREE.Group(); scene.add(root);
    const m = { type, root, ...build[type](root, e), hp: 1, age: 0, state: 'walk', st: 0, x: x * 1.5, z: z ?? -20, flash: 0, vx: 0 };
    if (type === 'boss') m.hp = m.K.hp; m.max = m.hp; S.spawned++;
    const sh = { slime: 1.2, bat: 0.9, thrower: 0.9, boulder: 3, bull: 1.6, boss: 3.4 }[type]; if (sh) shadow(root, sh);
    if (type === 'gate' || type === 'beam') { m.x = 0; m.side = e.x; m.z = -22; }
    if (FLOAT.includes(type)) { m.x = x * 1.35; m.z = -2.9; m.y = -1; }
    if (type === 'thrower') { m.x = x * 2.4; m.z = -13; m.state = 'rise'; }
    if (type === 'bull') { m.state = 'aim'; m.z = -19; m.x = S.x; }
    if (type === 'boss') { m.x = 0; m.z = -17; ui.boss(1, m.K.name); sfx.play('roar'); } else if (type === 'boulder' || type === 'beam' || type === 'gate') sfx.play('roll'); else sfx.play(type === 'bat' ? 'flap' : 'spawn');
    root.position.set(m.x, 0, m.z); S.mobs.push(m); return m;
  }
  function remove(m) { m.dead = true; scene.remove(m.root); }
  function reward(m, label) {
    S.combo++; S.best = Math.max(S.best, S.combo);
    S.score += POINTS[m.type] * (1 + Math.min(4, Math.floor(S.combo / 5)));
    ui.score(S.score, S.combo); if (label) ui.pop(label);
  }
  function kill(m) {
    burst(m.x, m.top * 0.5, m.z, m.color, m.type === 'boss' ? 120 : 26, m.type === 'boss' ? 9 : 4.5);
    reward(m, m.type === 'boss' ? 'JÄTTEN FÖLL!' : ['PANG!', 'SMACK!', 'KROSS!'][S.combo % 3]);
    sfx.play(m.type === 'boss' ? 'win' : 'kill'); remove(m); if (m.type === 'boss') { ui.boss(0); S.shake = 0.8; }
  }
  function hurt() {
    if (S.phase !== 'play' || S.t - (S.hurtAt ?? -9) < 1) return;
    S.hurtAt = S.t; S.hearts--; S.hurt++; S.combo = 0; S.shake = 0.5; ui.hearts(S.hearts); ui.score(S.score, 0); ui.hurt(); sfx.play('hurt'); if (S.hearts === 1) setTimeout(() => sfx.play('low'), 500);
    if (S.hearts <= 0) end(false);
  }
  function dodge(m, label) { S.dodged++; reward(m, label); sfx.play('dodge'); }
  function end(won) { S.phase = won ? 'won' : 'lost'; S.endT = S.t; S.hint = null; ui.hint(null); ui.end(won, S, level); }

  function start(lv) {
    if (lv) level = lv; setTheme(level.theme); queue = level.list ? level.list.map(e => ({ ...e })) : [{ wave: level.intro[0], sub: level.intro[1] }]; let seed = 1 + Math.floor(Math.random() * 1e6); rand = rng(seed); for (let i = 0; i < 3; i++) rand(); speed = level.speed; lastSec = 0; genN = 0;
    for (const m of S.mobs) scene.remove(m.root); for (const s of S.shots) scene.remove(s.root);
    Object.assign(S, { phase: 'play', t: 0, score: 0, hearts: 5, combo: 0, best: 0, hits: 0, dodged: 0, hurt: 0, spawned: 0, mobs: [], shots: [], hurtAt: -9, jumpT: 9, duckT: 9 });
    idx = 0; wait = 0.5; ui.hearts(5); ui.score(0, 0); ui.boss(0); ui.time(level.time ?? null); ui.begin();
  }
  function punch(side) {
    const f = fists[side]; f.t = 0; if (S.phase !== 'play') return;
    sfx.play('swing');
    const reach = S.mobs.filter(m => !m.dead && !isHazard(m) && (!FLOAT.includes(m.type) || (m.y > 0.45 && m.y < 3)) && m.z > (m.type === 'boss' ? -7.5 : -4.3) && m.state !== 'rise');
    if (!reach.length) return;
    // Närmast först. Är två lika nära vinner den på samma sida som näven.
    reach.sort((a, b) => (b.z - (Math.sign(b.x - S.x) === f.s ? 0 : 0.6)) - (a.z - (Math.sign(a.x - S.x) === f.s ? 0 : 0.6)));
    const m = reach[0]; m.hp--; m.flash = 0.16; m.knock = 1; S.hits++; S.shake = Math.max(S.shake, 0.12); f.aim = m.x - S.x;
    if (FLOAT.includes(m.type)) { floatHit(m); return; }
    burst(m.x, Math.min(m.top * 0.6, 1.7), m.z + 0.6, m.color, 8, 3);
    if (m.type === 'boss') ui.boss(m.hp / m.max);
    if (m.hp <= 0) kill(m); else { sfx.play('hit'); S.combo++; S.score += 5; ui.score(S.score, S.combo); }
  }
  function floatHit(m) {
    burst(m.x, m.y, m.z, m.color, m.gold ? 34 : 18, 5); reward(m, m.gold ? 'GULD!' : m.type === 'heart' ? 'ETT LIV TILL!' : null); if (m.gold) { S.score += 20; ui.score(S.score, S.combo); }
    if (m.type === 'heart') { S.hearts = Math.min(5, S.hearts + 1); ui.hearts(S.hearts); sfx.play('heart'); } else sfx.play(m.gold ? 'gold' : 'pop'); remove(m);
  }
  function jump() { if (S.jumpT > 0.7) { S.jumpT = 0; sfx.play('jump'); } }

  const safe = { duck: () => input.duck || S.duckT < 0.45, jump: () => S.jumpT < 0.95 };
  function shoot(kind, x, y, z, v, color) {
    const root = new THREE.Group(); scene.add(root);
    if (color) { box(root, 0.5, 0.5, 0.5, 0, 0, 0, glow(color)); box(root, 0.66, 0.3, 0.3, 0, 0, 0, mat(0xffffff)); } else if (kind === 'bone') boneShape(root); else { box(root, 5, 0.42, 0.45, 0, 0, 0, glow(0x7df5e6)); box(root, 5.4, 0.2, 0.9, 0, -0.12, 0, mat(0x6a6192)); }
    S.shots.push({ kind, root, x, y, z, v, type: kind === 'bone' ? 'thrower' : 'boulder' });
  }

  function stepMob(m, dt) {
    m.age += dt; m.st += dt; m.flash = Math.max(0, m.flash - dt); m.knock = Math.max(0, (m.knock || 0) - dt * 5);
    const set = s => { m.state = s; m.st = 0; };
    const R = m.root;
    if (FLOAT.includes(m.type)) {
      m.y += dt * 1.45; if (m.y > 4.2) { S.combo = 0; ui.score(S.score, 0); remove(m); }
      m.body.rotation.y = Math.sin(m.age * 2) * 0.4; R.position.set(m.x + Math.sin(m.age * 1.8 + m.x) * 0.15, m.y, m.z); return;
    }
    if (m.type === 'gate' || m.type === 'beam') {
      m.z += dt * 7; R.position.z = m.z;
      if (!m.done && m.z > -0.6) { const ok = m.type === 'beam' ? safe.duck() : S.x * m.side > 0.5; if (ok) { m.done = true; dodge(m, m.type === 'beam' ? 'BRA DUCKAT!' : 'RÄTT VÄG!'); } else if (m.z > 0.1) { m.done = true; hurt(); } }
      if (m.z > 3) remove(m); return;
    }
    if (m.type === 'bat') {
      const stop = -2.5, f = Math.sin(m.age * 17); m.wings[0].rotation.z = -f * 0.8; m.wings[1].rotation.z = f * 0.8;
      if (m.state === 'walk') { m.z += dt * 6.2; m.x += (S.x + clamp(m.x - S.x, -0.9, 0.9) - m.x) * dt; if (m.z >= stop) { m.z = stop; set('wind'); } }
      else if (m.state === 'wind') { if (m.st > 2.4) { set('bite'); sfx.play('bite'); } }
      else if (m.state === 'bite') { m.z = stop + Math.sin(Math.min(1, m.st / 0.35) * Math.PI) * 1.3; if (m.st > 0.17 && !m.bit) { m.bit = true; hurt(); } if (m.st > 0.35) { m.bit = false; set('back'); } }
      else { m.z -= dt * 5; if (m.st > 0.6) set('walk'); }
      m.body.position.y = 1.55 + Math.sin(m.age * 3.4) * 0.28; m.body.rotation.z = Math.sin(m.age * 2.2) * 0.2;
    } else if (m.type === 'slime') {
      const hop = Math.abs(Math.sin(m.age * 4.2)), stop = -2.5;
      if (m.state === 'walk') { m.z += dt * 5.2 * (0.4 + hop); m.x += (S.x + clamp(m.x - S.x, -0.9, 0.9) - m.x) * dt * 0.8; if (m.z >= stop) { m.z = stop; set('wind'); } }
      else if (m.state === 'wind') { if (m.st > 2.6) { set('bite'); sfx.play('bite'); } }
      else if (m.state === 'bite') { m.z = stop + Math.sin(Math.min(1, m.st / 0.35) * Math.PI) * 1.3; if (m.st > 0.17 && !m.bit) { m.bit = true; hurt(); } if (m.st > 0.35) { m.bit = false; set('back'); } }
      else if (m.state === 'back') { m.z -= dt * 5; if (m.st > 0.6) set('walk'); }
      const w = m.state === 'wind' ? ease(m.st / 2.6) : 0;
      m.body.position.y = m.state === 'wind' ? 0 : hop * 0.55;
      const sq = m.state === 'wind' ? 1 - w * 0.3 + Math.sin(m.age * 22) * 0.04 * w : 0.85 + hop * 0.25;
      m.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)); m.mouth.scale.y = 0.1 + w * 0.22;
    } else if (m.type === 'thrower') {
      if (m.state === 'rise') { R.position.y = -2.2 * (1 - ease(m.st / 0.7)); if (m.st > 0.7) set('aim'); }
      else if (m.state === 'aim') { m.armR.rotation.x = -2.6 * ease(m.st / 0.8); if (m.st > 1.0) { set('throw'); m.held.visible = false; shoot('bone', m.x + 0.4, 2.0, m.z + 0.4, 8.2); sfx.play('throw'); } }
      else if (m.state === 'throw') { m.armR.rotation.x = -2.6 + 3.2 * ease(m.st / 0.18); if (m.st > 1.7) set('walk'); }
      else if (m.state === 'walk') {
        m.z += dt * 4.4; m.x += (S.x + clamp(m.x - S.x, -0.8, 0.8) - m.x) * dt; const s = Math.sin(m.age * 9) * 0.6; m.legL.rotation.x = s; m.legR.rotation.x = -s; m.armL.rotation.x = -1.3; m.armR.rotation.x = -1.3 + s * 0.2;
        if (m.z > -2.5) { m.z = -2.5; m.legL.rotation.x = m.legR.rotation.x = 0; set('wind'); }
      } else if (m.state === 'wind') { m.armL.rotation.x = m.armR.rotation.x = -1.3 - 1.4 * ease(m.st / 2.6); if (m.st > 2.6) { hurt(); set('back'); } }
      else if (m.state === 'back') { m.z -= dt * 4; if (m.st > 0.6) set('walk'); }
      m.head.rotation.y = Math.sin(m.age * 2) * 0.15;
    } else if (m.type === 'boulder') {
      m.z += dt * 7.4; m.body.rotation.x += dt * 9; m.x = S.x * 0.6;
      if (!m.done && m.z > -0.7) { if (safe.jump()) { m.done = true; dodge(m, 'SNYGGT HOPP!'); } else if (m.z > 0.1) { m.done = true; hurt(); } }
      if (m.z > 3) remove(m);
    } else if (m.type === 'bull') {
      if (m.state === 'aim') { m.x += (S.x - m.x) * Math.min(1, dt * 5); m.legs[0].rotation.x = Math.max(0, Math.sin(m.age * 9)) * -0.9; m.head.rotation.x = 0.35; if (m.st > 1.6) { set('walk'); sfx.play('charge'); } }
      else {
        m.z += dt * 8.5; m.legs.forEach((l, i) => l.rotation.x = Math.sin(m.age * 16 + (i % 3 ? Math.PI : 0)) * 0.8); m.body.position.y = Math.abs(Math.sin(m.age * 16)) * 0.1;
        if (!m.done && m.z > -0.9) { m.done = true; Math.abs(m.x - S.x) > 0.75 ? dodge(m, 'OLÉ!') : hurt(); }
        if (m.z > 4) remove(m);
      }
    } else if (m.type === 'boss') {
      const Z = -6.4, aL = m.armL, aR = m.armR;
      if (m.state === 'walk') { m.z += dt * 2.6; const s = Math.sin(m.age * 5) * 0.4; m.legL.rotation.x = s; m.legR.rotation.x = -s; if (m.z >= Z) { m.z = Z; m.legL.rotation.x = m.legR.rotation.x = 0; set('open'); m.n = 0; } }
      else if (m.state === 'open') { aL.rotation.x += (0 - aL.rotation.x) * dt * 5; aR.rotation.x += (0 - aR.rotation.x) * dt * 5; aR.rotation.z += (0 - aR.rotation.z) * dt * 5; if (m.st > 4.2) set(m.K.moves[m.n++ % m.K.moves.length]); }
      else if (m.state === 'sweep') { // arm i huvudhöjd: ducka
        const u = m.st / 1.7; aR.rotation.z = 1.5 * ease(u); m.torso.rotation.y = m.st < 1.7 ? 0.7 * ease(u) : 0.7 - 1.9 * ease((m.st - 1.7) / 0.35);
        if (m.st > 1.85 && !m.hitDone) { m.hitDone = true; safe.duck() ? dodge({ type: 'thrower' }, 'BRA DUCKAT!') : hurt(); }
        if (m.st > 2.3) { m.hitDone = false; set('settle'); }
      } else if (m.state === 'slam') { // näven i marken, våg: hoppa
        const u = m.st / 1.1; aL.rotation.x = aR.rotation.x = m.st < 1.1 ? -2.7 * ease(u) : -2.7 + 1.9 * ease((m.st - 1.1) / 0.18);
        if (m.st > 1.25 && !m.hitDone) { m.hitDone = true; S.shake = 0.35; sfx.play('slam'); burst(0, 0.3, Z + 1.6, 0x7df5e6, 24, 5); shoot('wave', 0, 0.25, Z + 1.4, 4.2); }
        if (m.st > 2.6) { m.hitDone = false; set('settle'); }
      } else if (m.state === 'volley') { // två kast i rad i huvudhöjd: ligg kvar nere
        const u = m.st < 1.2 ? m.st / 1.2 : 1; aR.rotation.x = -2.8 * ease(u); if (m.st > 1.4) aR.rotation.x = -2.8 + 2.4 * ease(((m.st - 1.4) % 0.6) / 0.2);
        const k = m.st > 1.5 ? (m.st > 2.1 ? 2 : 1) : 0; if ((m.shot || 0) < k) { m.shot = k; shoot('bone', 1.4, 2.9, Z + 1, 6.5, m.K.core); sfx.play('throw'); }
        if (m.st > 3.4) { m.shot = 0; set('settle'); }
      } else if (m.state === 'settle') { m.torso.rotation.y += (0 - m.torso.rotation.y) * dt * 6; if (m.st > 0.5) set('open'); }
      const open = m.state === 'open'; m.core.scale.setScalar(open ? 0.75 + Math.sin(m.age * 8) * 0.1 : 0.4); m.core.scale.z = 0.2;
      m.head.position.y = 2.0 + Math.sin(m.age * 2) * 0.04;
    }
    R.position.x = m.x; R.position.z = m.z - m.knock * 0.35; if (m.type !== 'thrower') R.position.y = 0; else if (m.state !== 'rise') R.position.y = 0;
    const s = 1 + (m.flash > 0 ? 0.12 : 0); R.scale.setScalar(s);
    if (m.type !== 'boulder') R.rotation.y = Math.atan2(S.x - m.x, -m.z) * 0.6;
  }

  function hintFor() {
    let best = null;
    const add = (type, eta) => { if (eta > -0.2 && (!best || eta < best.eta)) best = { type, eta }; };
    for (const s of S.shots) add(s.kind === 'bone' ? 'duck' : 'jump', -s.z / s.v);
    for (const m of S.mobs) {
      if (m.dead) continue;
      if (m.type === 'boulder' && !m.done && m.z > -13) add('jump', -m.z / 7.4);
      if (m.type === 'gate' && !m.done) add(m.side < 0 ? 'left' : 'right', -m.z / 7);
      if (m.type === 'beam' && !m.done && m.z > -14) add('duck', -m.z / 7);
      if (FLOAT.includes(m.type) && m.y > 0.45 && m.y < 3) add('punch', 2.9);
      if (m.type === 'boss' && m.state === 'volley' && m.st < 1.6) add('duck', 2.3 - m.st);
      if (m.type === 'bull' && !m.done) add('side', m.state === 'aim' ? 1.6 - m.st + 2.2 : -m.z / 8.5);
      if (m.type === 'thrower' && m.state === 'aim') add('duck', 2.6 - m.st);
      if (m.type === 'boss' && m.state === 'sweep' && m.st < 1.9) add('duck', 1.85 - m.st);
      if (m.type === 'boss' && m.state === 'slam') add('jump', 2 - m.st * 0.5);
      if (['slime', 'bat', 'thrower'].includes(m.type) && ['walk', 'wind'].includes(m.state) && m.z > -4.3) add('punch', 2.8);
      if (m.type === 'boss' && m.state === 'open') add('punch', 3);
    }
    return best;
  }

  const look = new THREE.Vector3();
  function step(dt) {
    dt = Math.min(dt, 0.05); S.t += dt; clock += dt;
    if (S.phase === 'play') { if (input.duck && !S.wasDuck) sfx.play('duck'); S.wasDuck = input.duck; if (S.jumpT < 0.7 && S.jumpT + dt >= 0.7) sfx.play('land'); }
    S.x += (input.x - S.x) * Math.min(1, dt * 12);
    S.duckT = input.duck ? 0 : S.duckT + dt; S.duck += ((input.duck ? 1 : 0) - S.duck) * Math.min(1, dt * 14); S.jumpT += dt;

    if (S.phase === 'play') {
      const busy = S.mobs.length + S.shots.length > 0; speed = Math.min(1.75, level.speed + (level.ramp || 0) * S.t);
      const timeUp = level.time && S.t > level.time + 2.5; if (level.gen && !timeUp) while (queue.length < idx + 2) queue.push(level.gen(genN++, rand));
      if (timeUp) queue.length = Math.min(queue.length, idx);
      const sec = level.time ? Math.max(0, Math.ceil(level.time + 2.5 - S.t)) : Math.floor(S.t); if (sec !== lastSec) { lastSec = sec; if (!level.list) ui.time(Math.min(sec, level.time ?? 9999)); if (level.time && sec <= 5 && sec > 0) sfx.play('tick'); }
      if (idx < queue.length) {
        const e = queue[idx];
        if (e.wave) { if (!busy) { wait -= dt; if (wait <= 0) { ui.banner(e.wave, e.sub); sfx.play('wave'); if (idx) { S.hearts = Math.min(5, S.hearts + 1); ui.hearts(S.hearts); } idx++; wait = 2.2; } } }
        else {
          wait -= e.waited ? 0 : dt;
          if (wait <= -(e.gap || 0) + (queue[idx - 1].wave ? 1 : 0) || (!busy && !queue[idx - 1].wave && wait < 0)) {
            // Faror kommer aldrig samtidigt som något annat, så det finns alltid ett tydligt svar.
            const hazard = !SOFT.includes(e.type);
            if (!hazard || !busy) { spawn(e.type, e.x, undefined, e); idx++; wait = 0; }
          }
        }
        if (idx < queue.length && queue[idx].wave && busy) wait = 1;
      } else if (!busy) end(true);
      const h = hintFor(), k = h && h.type; if (k !== S.hint) { S.hint = k; ui.hint(k); } S.eta = h ? h.eta / speed : null;
    }
    for (const m of S.mobs) if (!m.dead && (S.phase === 'play' || m.type !== 'boss')) stepMob(m, dt * (m.type === 'balloon' || m.type === 'heart' ? 1 : speed));
    S.mobs = S.mobs.filter(m => !m.dead);
    for (const s of S.shots) {
      s.z += s.v * speed * dt; if (s.kind === 'bone') { s.x += (S.x - s.x) * dt * 3; s.y += (1.62 - s.y) * dt * 3; s.root.rotation.z += dt * 13; }
      s.root.position.set(s.x, s.y, s.z);
      const ok = s.kind === 'bone' ? safe.duck() : safe.jump();
      if (!s.done && s.z > -0.5) { if (ok) { s.done = true; dodge(s, s.kind === 'bone' ? 'BRA DUCKAT!' : 'SNYGGT HOPP!'); } else if (s.z > 0.05) { s.done = true; hurt(); } }
      if (s.z > 2) { s.dead = true; scene.remove(s.root); }
    }
    S.shots = S.shots.filter(s => !s.dead);

    for (const f of Object.values(fists)) {
      f.g.visible = S.phase === 'play';
      f.t += dt; const u = f.t < 0.09 ? f.t / 0.09 : Math.max(0, 1 - (f.t - 0.09) / 0.22), aim = clamp(f.aim ?? 0, -1.5, 1.5);
      f.g.position.set(f.s * 0.55 - f.s * 0.38 * u + aim * 0.22 * u, -0.5 + 0.34 * u + Math.sin(clock * 2 + f.s) * 0.012, -0.95 - 0.95 * u); f.g.rotation.z = f.s * -0.5 * u;
      if (u === 0) f.aim = 0;
    }
    const M = D;
    parts.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt; q.v.y -= 12 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.08) { q.p.y = 0.08; q.v.set(q.v.x * 0.6, -q.v.y * 0.35, q.v.z * 0.6); } }
      M.position.copy(q.p); M.rotation.set(q.r, q.r * 2, 0); M.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 4) : 0); M.updateMatrix(); pm.setMatrixAt(i, M.matrix);
    }); pm.instanceMatrix.needsUpdate = true;
    for (const c of bits.clouds) { c.position.x += dt * 0.5; if (c.position.x > 85) c.position.x -= 165; }
    for (const w of bits.water) { const u = (w.userData.o + clock * 0.22) % 1; w.position.y = 16.5 - u * 16; w.position.z = -29.6 + u * 0.8; }
    for (const f of bits.air) { const u = f.userData; u.y += C$.air.vy * dt; if (u.y > 7) u.y -= 7; if (u.y < 0) u.y += 7; f.position.set(u.x + Math.sin(clock * 0.7 + u.p) * 0.8, u.y + Math.sin(clock * 1.3 + u.p * 2) * 0.2, u.z); f.rotation.set(clock + u.p, clock * 1.3, 0); }
    stepHero(dt);
    crystals.forEach((c, i) => { c.rotation.y = clock * 0.8 + i; c.position.y = 1.1 + Math.sin(clock * 1.7 + i) * 0.12; });

    S.shake = Math.max(0, S.shake - dt * 1.6);
    const j = S.jumpT < 0.7 ? Math.sin(S.jumpT / 0.7 * Math.PI) * 0.95 : 0, k = S.shake * 0.16;
    camera.position.set(S.x + (Math.random() - 0.5) * k, PLAYER_H + j - S.duck * 0.85 + Math.sin(clock * 1.6) * 0.012 + (Math.random() - 0.5) * k, 0.6);
    look.set(S.x * 0.8, 1.35 + j * 0.8 - S.duck * 0.35, -9); camera.lookAt(look); camera.rotateZ((S.x - input.x) * 0.06);
  }
  const render = () => renderer.render(scene, camera);
  // Förbereder grafiken för allt i nästa bild, även det som är dolt än, så att det inte hackar första gången något visas.
  function warm() { const draw = renderer.render; renderer.render = (s, c) => { renderer.render = draw; renderer.compile(s, c); renderer.render(s, c); }; }
  setTheme('skog'); step(0.001);
  // En sport har egen scen men delar ritmotor och byggklossar. use(sport) byter scen, use(null) går tillbaka.
  let guest = null;
  return { S, input, setTheme, stopPlay: () => { S.phase = 'idle'; for (const m of S.mobs) scene.remove(m.root); for (const q of S.shots) scene.remove(q.root); S.mobs = []; S.shots = []; S.duck = 0; input.x = 0; input.duck = false; },
    step: dt => guest ? guest.step(dt) : step(dt), render: () => guest ? guest.render() : render(), use: g => { guest = g; }, kit: { THREE, renderer, canvas, cube, box, joint, mat, glow, shadow },
    resize, warm, start, punch, jump, showHero, burst, renderer, scene, camera, spawn };
}
