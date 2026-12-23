# Mobbarenan

Rörelsestyrt spel: slå, ducka, hoppa och kliv åt sidan framför kameran. Kamerabilden lämnar aldrig enheten.

- `npm install`, sedan `npm run build`. Ger `dist/mobbarenan.html` (en fil att öppna direkt) och `dist/web` (för publicering på Vercel).
- Banor och spellägen ligger i `src/levels.js`, världarnas färger i `src/themes.js`, bilderna i menyn i `src/thumbs`.
- Pekaren (högerarmen) ligger i `src/pointer.js`, alla ljud i `src/sound.js`.
- Kamerakontrollen före start ligger i `STEPS` i `src/main.js`.
- Gränserna för rörelserna ligger i `LIMITS` högst upp i `src/moves.js`.

Bygget hämtar kroppsmodellen `pose.task` från Google första gången.

## Licenser (allt gratis)
three.js: MIT. MediaPipe Tasks Vision: Apache 2.0. Typsnittet Pixelify Sans: OFL 1.1.
Figurer, texturer, bana och ljud är egna och skapas i kod. Inget är hämtat från Minecraft.
