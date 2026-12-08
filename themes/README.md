# Themes

One JSON file per theme. `index.json` lists the themes shown in the switch (in that
order) and the default theme.

```json
{
  "label": "Halloween",              // text on the theme switch
  "icon": "🎃",                       // emoji next to the title and on the switch
  "title": "Halloween-Bingo",        // heading, browser tab, bingo-card PDF
  "colors": { "background": "#fff4e6", "accent": "#e65100" },
  "ansagen": ["..."],                // optional: theme-specific announcement intros
  "symbols": [
    { "emoji": "🎃", "text": "Kürbis" },
    { "emoji": "👻", "text": "Geist", "animation": "https://.../ghost.gif" },
    { "emoji": "🦇", "text": "Fledermaus", "animation": false }
  ]
}
```

- `text` is shown on screen, on the cards (up to the first comma or " - ") and read aloud.
- `animation` is optional: by default the animated Noto emoji
  (`https://fonts.gstatic.com/s/e/notoemoji/latest/<codepoints>/512.gif`) is used, and
  if none exists for that emoji the static emoji is shown. Give a URL (or a file in
  this repo, e.g. `"themes/img/ghost.gif"`) to use your own picture, or `false` for
  the plain emoji. Where Noto has no animation, Microsoft's animated Fluent emoji
  (MIT, https://github.com/microsoft/fluentui-emoji-animated, animated PNG) can be
  converted to animated WebP into `vendor/animated/` with `node tools/fetch-animated.mjs`
  (list `FLUENT` there; now camel and sheep).
- At least 16 symbols are needed for the 4x4 bingo cards.
- New theme: add `themes/<name>.json` and put `<name>` into `index.json`.

## Spenden-Link (optional)

In `themes/index.json`:

```json
"donate": { "paypalMe": "DeinName", "amount": 3 }
```

`paypalMe` ist der Name aus deinem Link `paypal.me/DeinName`. Ist er leer, bleibt der Spenden-Bereich ausgeblendet. Mit `amount` (in Euro) ist der Betrag vorausgefüllt; lässt man ihn weg, wählen die Leute den Betrag selbst.

## Karte aufs Handy

`karte.html?t=<theme>` zeigt eine eigene Bingo-Karte auf dem Handy (QR-Code auf der Startseite und im Spiel unter „📱 Handy-Karte“). Die Karte läuft ohne Verbindung zum großen Bildschirm, Markierungen bleiben nach Bildschirmsperre oder Neuladen erhalten (localStorage, 12 h). Eine neue Karte gibt es nur, wenn man den Schieber ganz nach rechts zieht.

Der QR-Code im Spiel nutzt einen kurzen Link nur aus Großbuchstaben, `/K/<Anfangsbuchstabe des Themas><Raum>` (z. B. `HTTPS://BINGO.DOBRIACI.COM/K/SABCD…`). So passt er in den kleinsten QR-Modus (25 × 25 statt 33 × 33 Pixel), die Pixel sind groß und vom Sofa aus lesbar. `vercel.json` leitet `/K/…` auf `karte.html` um. **Die Themen müssen darum verschiedene Anfangsbuchstaben haben.**

### Linie / Bingo vom Handy melden

Der QR-Code im Spiel enthält zusätzlich eine Raum-Kennung (`r`, zufällig, bleibt in diesem Browser gespeichert). Dann zeigt die Handy-Karte die Knöpfe **Linie** und **Bingo** (erst nach zweitem Tippen gesendet) und optional einen Namen. Der Fernseher sagt die Meldung sofort an wie die eigenen Knöpfe, auch während einer Pause.

Technik wie bei den xsdplore-Live-Sessions: **Ably**. Das Handy schickt an `api/room`, der Server veröffentlicht auf dem Kanal `bingo:<raum>`. Der Fernseher holt sich dort ein 3-h-Token, das nur diesen einen Kanal lesen darf, und hört mit `EventSource` auf Ablys SSE-Endpunkt mit (keine Bibliothek, läuft auch in TV-Browsern). Der API-Schlüssel bleibt auf dem Server.

Einrichtung: in Vercel unter **Settings → Environment Variables** `ABLY_API_KEY` setzen (derselbe Schlüssel wie bei xsdplore geht, die Kanäle heißen anders; er braucht die Rechte publish und subscribe), dann neu deployen. Ohne Ably fällt `api/room` auf Upstash Redis mit Abfrage alle 2 s zurück (`KV_REST_API_URL`/`KV_REST_API_TOKEN`), ohne beides antwortet es mit 503: die Karte meldet „Nicht gesendet“, das Spiel läuft normal.

### Punktetafel

Jedes Handy schickt (sofort nach dem Tippen und alle 20 s) seine Karte und Markierungen über denselben Weg (`type: "s"`). Der Fernseher zeigt rechts alle Spieler: Rang, Name, Punkte und ein 4×4-Mini-Raster. Er bewertet jedes Antippen mit seiner eigenen Uhr:

- **+1** für jedes richtige Bild, egal wann getippt (nach dem Erscheinen), dunkelgrün.
- **+1 extra**, wenn man tippt, **solange das Bild auf dem Fernseher steht** (bis das nächste kommt, plus 1,5 s fürs Netz), grün.
- **⚡ +1 extra** (Blitz, zusammen also +3), wenn man in den ersten 2 s tippt, hellblau. Das Handy flackert invertiert und zeigt „⚡ BLITZ! +3“, die Zeile auf dem Fernseher flackert.
- **0** für zu früh getippt (bevor das Bild kam), grau. Zu früh getippte Felder zählen auch später nicht mehr: weg- und neu antippen.
- **−1** für jedes Antippen eines Bildes, das noch nicht gezogen wurde (rot). Die −1 bleibt, auch wenn man das Feld wieder abwählt; das vorher angetippte Feld zählt auch nach dem Ziehen nicht (abwählen und neu antippen). Vorab-Tippen lohnt sich also nie.
- **−2** für jede falsche Meldung (Linie oder Bingo, die nicht stimmt). Das Handy zeigt „✗ Falsche Linie −2“.

Wer mitten im Spiel einsteigt, behält seine Markierungen von schon gezogenen Bildern. Bei „Neues Spiel“ zählen alte Markierungen nicht mehr (grau, ohne Abzug). **Linie** (Reihe waagerecht oder senkrecht) = **+5 Punkte**: pro Bild nur eine, für den Ersten, der sie meldet. Melden geht, solange das Bild zu sehen ist, das die Reihe vollgemacht hat, und bis 5 s danach. Alle anderen sehen auf dem Handy „Zu spät · schon gemeldet“ bzw. „Zu spät · über 5 s“. Eine Linie, die man schon bekommen hat oder für die schon „Zu spät“ kam, ist verbraucht: Wer danach ohne neue Linie wieder drückt, bekommt „Falsche Linie −2“. Derselbe Spieler kann später weitere Linien holen. Nach einem Bingo zählt keine Linie mehr (alle hören „Zu spät“), und nichts kann das Spielende mehr aufhalten. Das gilt auch für Bingo am Fernseher (Taste 2): Es beendet das Spiel wie ein Bingo vom Handy, nochmal 2, 1, 3 oder 7 setzen es nicht fort. **Bingo**: Nur der erste echte Bingo gewinnt (+20) und beendet das Spiel; nach 6 s erscheint der **Endstand** (Rang, Treffer, im Bild, Blitze, Fehler, Punkte, Linien, Bingo; auch wenn alle Bilder gezogen sind). Die Ergebnisse gehen über `api/room` (`type: "x"`) auf den Kanal `bingo:<raum>:p`, auf dem die Handys mithören.

Meldet ein Handy Linie oder Bingo, schickt es seine Markierungen mit; ist die Linie/das Bingo nicht echt, zeigt der Fernseher „FALSCHES BINGO!“ mit Namen, −2 und Brumm-Ton statt der Fanfare, das Spiel läuft weiter. Linie = ganze Reihe waagerecht oder senkrecht. Fehlt in einer Reihe nur noch ein Bild, blinkt das Feld („FAST LINIE“). Überholt jemand, rutscht seine Zeile nach oben. Ab 6 Spielern eine Zeile pro Spieler, Zeilenhöhe und Mini-Raster passen sich an (rund 15 auf einem 720p-Fernseher). Handys, die 90 s nichts senden, werden grau. Nur mit Ably.

### Musik und Countdown

Im Spiel läuft Synthesizer-Musik im 80er-Stil (eigene Komposition, 132 BPM, 12 Teile, ~2,4 min: Intro, Groove mit Pluck-Antworten, Melodie, Aufbau mit schneller werdendem Trommelwirbel, Drop mit Becken, Chor und Bläsern, Breakdown im halben Tempo mit Glocken, Streichern und Pluck-Arpeggio, Verfolgungsjagd mit rasender Melodie, Roboter-Break, dramatischer Teil, zweiter Aufbau, Finale einen Ganzton höher, Hymne als große Auflösung; Rückwärts-Swells und Becken an den Übergängen; danach Schleife ab dem Groove). Sie liegt als fertige Datei vor, `music/robot.mp3` (~2,3 MB, Schleifenpunkte in `music/robot.json`): Der Fernseher spielt sie nur ab und rechnet nichts, also kein Knattern und keine Wartezeit, auch auf schwachen Fernseher-Chips. Geladen wird sie schon auf der Startseite.

Live dazu: in den letzten 3 s vor jedem Bild die Ziffern 3-2-1 und eine von vier **Spannungen**, reihum: *Rakete* (Musik wird dünn, aufsteigender Ton, Trommelwirbel), *Treppe* (Bläser-Akkorde steigen in Halbtönen, immer schneller), *Herzschlag* (Musik wird dumpf, ein Herz schlägt schneller), *Stotter* (die Musik wird immer schneller zerhackt, Ton steigt). Das neue Bild bringt die passende **Auflösung**: Schlag, Becken und ein Dur-Akkord (A-Dur, C-Dur mit Glitzer, großes A, oder kurze Stille und dann der Einschlag), die Musik kurz lauter. Linie: Bläser-Fanfare C-E-G nach C-Dur; Bingo: Schlag, Wirbel, steigende Fanfare, großes A-Dur mit Glitzer. Tippt ein Spieler ein Feld an, kommt ein leiser kurzer „Tik“ (Treffer hell, falsch etwas tiefer; höchstens alle 0,12 s). Countdown am Ende: jede Sekunde ein höherer Ton, die Musik wird immer dünner, dann die große Auflösung. Bei einer **Linie** läuft die Musik weiter: kurz lauter, dann ganz leise und dumpf wie unter Wasser, dann wieder normal; nach 5 s verschwindet die Linie-Anzeige und das Spiel geht von selbst weiter (kein „Weiter“ nötig). Bei „Zu spät“ und falschen Meldungen taucht die Musik kurz ab; das nächste Bild wartet im Hintergrund, bis die Meldung weg ist, dann geht es von selbst weiter (höchstens einmal pro Bild: wer immer wieder drückt, hält das Spiel nicht an). Die Musik läuft immer weiter: in der Pause, bei offenem QR-Code und auch nach Spielende über dem Endstand; nur die Startseite und Taste 8 schalten sie aus. Taste 8 oder der Noten-Knopf: Musik an/aus (wird gemerkt).

Musik ändern: Komposition in `tools/music-track.js` bearbeiten, dann `node tools/render-music.mjs` (braucht Playwright und ffmpeg) erzeugt die Datei neu. Ein anderes Stück (z. B. pro Thema oder gekaufte Musik) ist nur eine andere Datei.

Sprachansagen sind vorerst aus (`const VOICE = false` in `index.html`); die gespeicherten Clips und `api/tts.js` bleiben für eine spätere Roboter-Stimme.

## Bilder

Die große Anzeige im Spiel nutzt die animierten Google-Noto-Emojis. Verlauf, gedruckte Karten, Handy-Karte und Beispielkarte zeigen die Microsoft-Fluent-3D-Bilder aus `vendor/emoji/` (MIT), damit sie auf jedem Gerät gleich aussehen. Wo Fluent deutlich anders aussieht als das große Bild (Gans, Karussell, Weihnachtsstrumpf), nimmt das Werkzeug stattdessen das erste Bild der Google-Animation (Liste `FROM_NOTO` in `tools/fetch-emoji.mjs`, braucht ffmpeg). Nach dem Hinzufügen neuer Bilder zu einem Thema einmal `node tools/fetch-emoji.mjs` ausführen.

### Testroutine und Simulationen

`node tools/test-all.mjs` führt alle Prüfungen nacheinander aus und endet mit „Alles ok“ oder einer Liste der Fehler (`--quick` für einen kurzen Lauf). Eine geplante Claude-Sitzung lässt sie jeden Morgen laufen und meldet das Ergebnis.

`tools/sim/` spielt das Spiel mit dem echten Punktecode des Fernsehers, ohne Handys und ohne Netz (eigener kleiner Webserver, Playwright/Chromium nötig):

- `node tools/sim/sim-human.cjs [Spiele] [Seed]`: 16 menschenähnliche Spieler (schnell, langsam, abgelenkt, verwechseln Bilder, tippen daneben, melden zu früh oder falsch, werden müde; dazu Spätstarter, Neulader mit frischer Karte, Vorab-Tipper, 30 s Funkloch und zwei Zwillinge mit derselben Karte), viele Spiele mit virtueller Uhr. Prüft feste Regeln (keine Punkte für nie gezogene Bilder, neuerer Kartenstand wird nie von älterem überschrieben, nur ein Bingo, Endstand sortiert, Vorab-Tippen lohnt sich nicht) und endet bei einem Verstoß mit Fehlercode. Gibt pro Spieler Durchschnitt, Siegquote, Linien, Blitze, Fehltipps, falsche und zu späte Meldungen aus, dazu ein Einzelspiel; Endstand-Bild nach `$TMPDIR/sim-human-endstand.png`.
- `node tools/sim/sim-calls.cjs [Spiele]`: prüft jede Linie-/Bingo-Meldung mit simuliertem Netz (Verzögerung, Kaltstarts, Überholen) gegen das, was der Spieler auf dem Handy sieht. Endet mit Fehlercode, wenn eine Meldung falsch beurteilt wurde.
- `node tools/sim/rules-check.cjs`: prüft die Linien-Regeln (nur der Erste pro Bild, 5 s danach zu spät, +5, −2 für falsche Meldung, verbrauchte Linie) und die Handy-Rückmeldung.
- `node tools/sim/sim-flow.cjs [Spiele]`: Spielablauf mit den echten Zeitgebern des Fernsehers (Playwrights falsche Uhr): Spieler melden richtig, falsch und zu spät, der Gastgeber drückt Pause/Weiter und öffnet den QR-Code. Prüft, dass ein Bingo das Spiel immer beendet und das Spiel nie hängen bleibt, dazu feste Szenarien aus echten Partys (Linie kurz nach Bingo, Dauerdrücken).
- `node tools/sim/perf-check.cjs [Kerne] [Bilder]`: schwacher Fernseher. Der ganze Browser bekommt nur 0,35 Prozessorkerne (Linux-cgroup), also auch Ton, Bildaufbau und Entpacken der Animationen; Ansicht 960×540 bei doppelter Pixeldichte wie ein Fernseher-Browser, Spielmitte (30 Bilder im Verlauf), 12 tippende Spieler, echte Zeitgeber und Musik. Misst Musikaussetzer (`AudioContext.playbackStats`), verspätete Effekte, Ruckler und Blockaden beim Bildwechsel, Layout-Durchgänge pro Bildwechsel, Rechenzeit der Spielerliste, wenn 12 Handys gleichzeitig tippen (Blitz-Aufblitzen, Punkte-Zoom, Überholen), ob das nächste Bild rechtzeitig geladen ist, und Speicherzuwachs. Mit `PERF_OFF=gif,anim,voice,reveal,shadow,blip,callouts` lassen sich Teile abschalten, um eine Ursache zu finden; `BINGO_ROOT=<Ordner>` prüft einen älteren Stand. Ohne cgroup-Rechte bremst sie nur den Hauptprozess, dann sind Musikaussetzer nicht messbar.

Nach einer Regeländerung beide laufen lassen.

### Spielende und neue Karte

Sind alle Bilder gezeigt, kommt nach der normalen Wartezeit die Meldung **„ALLE BILDER GEZEIGT – Jetzt noch Bingo melden!“** mit Countdown 7…1; erst danach der Endstand. Ein Bingo in diesen 7 s gewinnt wie sonst auch.

Neu laden der Handy-Karte gibt immer eine **neue Karte**. Der Fernseher behält die schon verdienten Punkte und Linien der alten Karte; Fehler-Minuspunkte bleiben auch.

Linie/Bingo prüft der Fernseher so: Ein Feld zählt, wenn es markiert ist und sein Bild gezogen wurde, auch wenn es zu früh angetippt wurde (das kostete −1 und bringt für dieses Bild keine Punkte, aber die Reihe ist echt). Jede Nachricht des Handys trägt eine laufende Nummer (`seq`); kommt ein älterer Stand nach einem neueren an (Nachrichten können sich unterwegs überholen), ignoriert der Fernseher ihn. `node tools/sim/sim-calls.cjs` prüft jede Linie-/Bingo-Meldung mit simuliertem Netz gegen die Wahrheit auf dem Handy.

### Englische Roboter-Ansagen

Ein freundliches Roboter-Kind sagt die allgemeinen Spielmomente an, für jedes Thema gleich (Bildnamen werden nie angesagt):

| Moment | Ansage |
|---|---|
| Spielstart | „Beep boop! Let's play Bingo!“ |
| QR-Code geöffnet | „Scan the Bingo card on your cellular device!“ |
| neues Handy dabei | „Welcome, new player!“ (höchstens alle 4 s) |
| vor jedem Bild | „Three! Two! One!“ (statt Piepen) |
| Linie | „Line! Congratulations!“ |
| falsche Linie / falsches Bingo | „Oops! Wrong line. Try again!“ / „Nice try, human! But that was not a Bingo.“ |
| zu spät | „Too late! Somebody was faster.“ |
| jemand braucht nur noch 1 Bild | „Warning! Someone is one picture away from Bingo!“ (ohne Namen, einmal pro Spieler) |
| neuer Spitzenreiter | „We have a new leader!“ (klar vorne, ab dem 4. Bild, höchstens alle 30 s) |
| Pause | „Pause was requested.“ |
| weiter nach Pause / Linie | „The game continues in…“, dann das Three-Two-One des nächsten Bildes |
| alle Bilder gezeigt | „Last chance for Bingo!“, am Ende „Three! Two! One!“ |
| Bingo | „Bingo! We have a winner!“ |
| Spielende | „And the winner is…“ mit Trommelwirbel, dann der Endstand mit Schlag, dann „Game over! Beep boop, thank you for playing!“ |

Die Zusatz-Ansagen „one picture away“ und „new leader“ kommen nur, wenn gerade nichts anderes gesagt wird und das nächste Bild nicht gleich kommt: nie ein Stimmen-Stau.

Dateien in `audio/en/`, einmal erzeugt mit `node tools/make-callouts.mjs` (Gemini-Stimme „Leda“ über `/api/tts?style=robot`, mit ffmpeg zum Roboter-Kind gemacht: Tonhöhe rauf, flache Roboter-Kopie darunter, leichte Ringmodulation, kurzes Echo). Texte stehen im Skript; wird ein Text geändert oder neu, erzeugt das Skript nur diesen Clip (`audio/en/texts.json`, `audio/en/index.json`). Fehlt eine Datei, piept der Countdown wie früher.
