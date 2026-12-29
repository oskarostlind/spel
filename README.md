# Mobbarenan

Rörelsestyrd spelsamling: Blockvärlden, springbanor, hockey, fotboll, tennis, basket, pingis, bowling, golf, boxning och dart. Du spelar med hela kroppen framför kameran. Kamerabilden lämnar aldrig enheten.

- `npm install`, sedan `npm run build`. Ger `dist/mobbarenan.html` (en fil att öppna direkt) och `dist/web` (för publicering på Vercel).
- Banor och spellägen ligger i `src/levels.js`, världarnas färger i `src/themes.js`, bilderna i menyn i `src/thumbs`.
- Hockey och fotboll ligger i `src/sport.js`, tennis i `src/tennis.js` och basket i `src/basket.js`. Hockeyns och fotbollens lägen i `HOCKEY` och `FOTBOLL` i `src/levels.js`. En ny sport läggs till i `GAMES` i `src/levels.js` och i `engines` i `src/main.js`.
- Sparkar, svingar, kast och händernas läge tolkas i `src/sportmoves.js`.
- Boxningen ligger i `src/boxning.js` (slagserierna i `SERIES`, motståndarna i `FOES`) och tolkas i `src/boxmoves.js`, som klarar snabbare serier än `src/moves.js`.
- Darten ligger i `src/dart.js` och tolkas i `src/dartmoves.js`. Pilen räknas bara om handen nyss varit stilla i siktläge, och siktet är där handen senast var stilla.
- Springbanan ligger i `src/spring.js`. Banorna är en rad tecken i `course` högst upp (hoppa, vilken fil som är fri). Löpning på stället och filbyten tolkas i `src/springmoves.js`, hoppen i `src/moves.js`. Den som bara går kommer också i mål.
- Sidan får inte anropa något utanför sig själv (Content-Security-Policy i `src/index.html`). Det stoppar även kroppsmodellens egen statistik till Google.
- Pekaren (högerarmen) ligger i `src/pointer.js`, alla ljud i `src/sound.js`.
- Kamerakontrollen före start ligger i `STEPS` i `src/main.js`.
- Gränserna för rörelserna ligger i `LIMITS` högst upp i `src/moves.js`.

Bygget hämtar kroppsmodellen `pose.task` från Google första gången.

## Licenser (allt gratis)
three.js: MIT. qrcode-generator: MIT. @vercel/functions: Apache 2.0. MediaPipe Tasks Vision: Apache 2.0. Typsnittet Pixelify Sans: OFL 1.1.
Figurer, texturer, bana och ljud är egna och skapas i kod. Inget är hämtat från Minecraft.

## Testläge

Avstängt för alla utom enheter som öppnat testlänken (`#test=nyckel`) eller skrivit koden under Testläge på startsidan (miljövariabeln `TEST_CODE`). Skickar händernas, axlarnas, höfternas och fötternas lägen medan de rör sig, och vad spelet tolkade, till `api/rec.js`. Aldrig bild, ljud eller namn. Datat hamnar i projektets körlogg på Vercel, som bara ägaren kan läsa och som raderas av sig själv. Knappen Testläge på startsidan stänger av det.

## Tv-läget (mobilen är kamera)

Tv:ns eller datorns webbläsare kör spelet och mobilen är bara kamera. Tryck på "Spela på tv" på båda, "Visa spelet här" på tv:n, och skriv koden på mobilen (eller läs av rutan).

- `src/link.js`: anslutningen. Mobilen tolkar kameran och skickar 33 ledpunkter per bild direkt till tv:n över hemmets nätverk (WebRTC). Bilden lämnar aldrig mobilen. Tv:n matar in punkterna i `onPose` i `src/main.js`, precis som om kameran satt där.
- `api/pair.js`: byter anslutningsuppgifter via Vercels Runtime Cache. Koden gäller i högst tio minuter och förbrukas när mobilen kopplats. Inga rörelser går via servern.
- Båda måste vara på samma nätverk. Ingen utomstående server används, så gästnät som skiljer enheterna åt fungerar inte.
- Bryts kontakten pausas spelet och enheterna hittar tillbaka av sig själva.
- Äldre tv-apparater får `assets/legacy.js` (samma kod byggd för Chrome 63, alltså ungefär tv från 2019, med `src/polyfill.js`) och en lättare blockvärld. Skärpan sänks av sig själv om tv:n inte hinner rita.
- `/tv` är en testsida som visar vad tv:ns webbläsare klarar och mäter farten. Med testläget på visar tv:n webbläsare, bilder per sekund och fördröjning längst ner.
- Utan WebRTC i tv:ns webbläsare fungerar inte tv-läget. Då gäller kabel eller skärmspegling.
