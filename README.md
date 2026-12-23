# Mobbarenan

Rörelsestyrd spelsamling: Blockvärlden, hockey, fotboll, tennis, basket, pingis, bowling och golf. Du spelar med hela kroppen framför kameran. Kamerabilden lämnar aldrig enheten.

- `npm install`, sedan `npm run build`. Ger `dist/mobbarenan.html` (en fil att öppna direkt) och `dist/web` (för publicering på Vercel).
- Banor och spellägen ligger i `src/levels.js`, världarnas färger i `src/themes.js`, bilderna i menyn i `src/thumbs`.
- Hockey och fotboll ligger i `src/sport.js`, tennis i `src/tennis.js` och basket i `src/basket.js`. Hockeyns och fotbollens lägen i `HOCKEY` och `FOTBOLL` i `src/levels.js`. En ny sport läggs till i `GAMES` i `src/levels.js` och i `engines` i `src/main.js`.
- Sparkar, svingar, kast och händernas läge tolkas i `src/sportmoves.js`.
- Sidan får inte anropa något utanför sig själv (Content-Security-Policy i `src/index.html`). Det stoppar även kroppsmodellens egen statistik till Google.
- Pekaren (högerarmen) ligger i `src/pointer.js`, alla ljud i `src/sound.js`.
- Kamerakontrollen före start ligger i `STEPS` i `src/main.js`.
- Gränserna för rörelserna ligger i `LIMITS` högst upp i `src/moves.js`.

Bygget hämtar kroppsmodellen `pose.task` från Google första gången.

## Licenser (allt gratis)
three.js: MIT. MediaPipe Tasks Vision: Apache 2.0. Typsnittet Pixelify Sans: OFL 1.1.
Figurer, texturer, bana och ljud är egna och skapas i kod. Inget är hämtat från Minecraft.

## Testläge

Avstängt för alla utom enheter som öppnat testlänken (`#test=nyckel`) eller skrivit koden under Testläge på startsidan (miljövariabeln `TEST_CODE`). Skickar händernas, axlarnas, höfternas och fötternas lägen medan de rör sig, och vad spelet tolkade, till `api/rec.js`. Aldrig bild, ljud eller namn. Datat hamnar i projektets körlogg på Vercel, som bara ägaren kan läsa och som raderas av sig själv. Knappen Testläge på startsidan stänger av det.
