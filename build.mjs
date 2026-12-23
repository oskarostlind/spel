import { build } from 'esbuild'; import fs from 'node:fs'; import { createHash } from 'node:crypto';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
if (!fs.existsSync('pose.task')) { const r = await fetch(MODEL); if (!r.ok) throw new Error('Kunde inte hämta kroppsmodellen: ' + r.status); fs.writeFileSync('pose.task', Buffer.from(await r.arrayBuffer())); }
const b64 = p => fs.readFileSync(p).toString('base64'), W = 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal';
const bundle = more => build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2021', ...more });
const r = await bundle();
// clamp(), min() och max() saknas där. Värdet för en liten tv-bild (1280x720) läggs före, och nyare webbläsare använder det sista.
const px = v => { const m = v.trim().match(/^([\d.]+)(px|vw|vh|vmin)$/); return m ? m[1] * { px: 1, vw: 12.8, vh: 7.2, vmin: 7.2 }[m[2]] : 0; };
const simple = val => val.replace(/\b(clamp|min|max)\((?=[\d.]+(?:px|vw|vh))((?:[^()]|\([^()]*\))+)\)/g, (_, f, args) => { const a = args.split(/,(?![^(]*\))/); if (f === 'clamp') return px(a[1]) > px(a[2]) ? a[2] : px(a[1]) < px(a[0]) ? a[0] : a[1]; return a.sort((x, y) => (px(x) - px(y)) * (f === 'min' ? 1 : -1))[0]; });
const oldCss = css => css.replace(/([{;])([a-z-]+):([^;{}]*\b(?:clamp|min|max)\([^;{}]*)(?=[;}])/g, (all, pre, prop, val) => simple(val) === val ? all : `${pre}${prop}:${simple(val)};${prop}:${val}`).replace(/([{;])gap:([^;{}]+)/g, '$1grid-gap:$2;gap:$2'); // gap hette grid-gap före Chrome 66
// Samma spel för tv-apparater med webbläsare från 2017 och framåt (Samsung 2019 = Chrome 63, 2020 = Chrome 69). Hämtas bara när den vanliga koden inte går att läsa.
const legacy = await bundle({ target: 'chrome63', plugins: [{ name: 'enkel-css', setup: b => b.onLoad({ filter: /src[\\/](golf|bowling)\.js$/ }, f => ({ contents: simple(fs.readFileSync(f.path, 'utf8')) })) }], banner: { js: fs.readFileSync('src/polyfill.js', 'utf8') } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const assets = [['a-loader', W + '.js'], ['a-wasm', W + '.wasm'], ['a-model', 'pose.task']].map(([i, p]) => `<script type="text/plain" id="${i}">${b64(p)}</script>`).join('\n');
// Följer med i adresserna till assets, så att en tv eller mobil aldrig kör gammal kod ihop med en ny sida.
const version = createHash('sha256').update(js).update(legacy.outputFiles[0].text).update(fs.readFileSync(W + '.wasm')).update(fs.readFileSync('pose.task')).digest('hex').slice(0, 10);
const thumbs = {}; for (const f of fs.existsSync('src/thumbs') ? fs.readdirSync('src/thumbs') : []) thumbs[f.replace('.jpg', '')] = 'data:image/jpeg;base64,' + b64('src/thumbs/' + f);
const html = inline => { let h = fs.readFileSync('src/index.html', 'utf8').replace(/<style>[^]*?<\/style>/, oldCss);
  for (const [k, v] of [['%BUILD%', version], ['%FONT%', b64('node_modules/@fontsource/pixelify-sans/files/pixelify-sans-latin-700-normal.woff2')], ['%ASSETS%', inline], ['%THUMBS%', JSON.stringify(thumbs)], ['%JS%', js]]) h = h.replace(k, () => v);
  return h; };
// dist/mobbarenan.html: allt i en fil, för att öppna direkt. dist/web: för publicering.
fs.mkdirSync('dist/web/assets', { recursive: true });
fs.writeFileSync('dist/mobbarenan.html', html(assets)); fs.writeFileSync('dist/web/index.html', html(''));
for (const [from, to] of [[W + '.js', 'vision.js'], [W + '.wasm', 'vision.wasm'], ['pose.task', 'pose.task']]) fs.copyFileSync(from, 'dist/web/assets/' + to);
fs.writeFileSync('dist/web/assets/legacy.js', legacy.outputFiles[0].text); fs.copyFileSync('src/tv.html', 'dist/web/tv.html');
console.log('Klart: dist/mobbarenan.html och dist/web');
