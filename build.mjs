import { build } from 'esbuild'; import fs from 'node:fs';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
if (!fs.existsSync('pose.task')) { const r = await fetch(MODEL); if (!r.ok) throw new Error('Kunde inte hämta kroppsmodellen: ' + r.status); fs.writeFileSync('pose.task', Buffer.from(await r.arrayBuffer())); }
const b64 = p => fs.readFileSync(p).toString('base64'), W = 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2021' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const assets = [['a-loader', W + '.js'], ['a-wasm', W + '.wasm'], ['a-model', 'pose.task']].map(([i, p]) => `<script type="text/plain" id="${i}">${b64(p)}</script>`).join('\n');
const thumbs = {}; for (const f of fs.existsSync('src/thumbs') ? fs.readdirSync('src/thumbs') : []) thumbs[f.replace('.jpg', '')] = 'data:image/jpeg;base64,' + b64('src/thumbs/' + f);
const html = inline => { let h = fs.readFileSync('src/index.html', 'utf8');
  for (const [k, v] of [['%FONT%', b64('node_modules/@fontsource/pixelify-sans/files/pixelify-sans-latin-700-normal.woff2')], ['%ASSETS%', inline], ['%THUMBS%', JSON.stringify(thumbs)], ['%JS%', js]]) h = h.replace(k, () => v);
  return h; };
// dist/mobbarenan.html: allt i en fil, för att öppna direkt. dist/web: för publicering.
fs.mkdirSync('dist/web/assets', { recursive: true });
fs.writeFileSync('dist/mobbarenan.html', html(assets)); fs.writeFileSync('dist/web/index.html', html(''));
for (const [from, to] of [[W + '.js', 'vision.js'], [W + '.wasm', 'vision.wasm'], ['pose.task', 'pose.task']]) fs.copyFileSync(from, 'dist/web/assets/' + to);
console.log('Klart: dist/mobbarenan.html och dist/web');
