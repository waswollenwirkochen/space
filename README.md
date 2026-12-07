# Space – Reise durchs All

Endlose, realistische Reise durch die Sternenumgebung der Sonne, gedacht für den großen Fernseher (Laptop per HDMI) bei Partys und zu Hause. Läuft im Browser, ohne Werbung, auch offline, und ist als App installierbar (PWA).

**Live:** https://waswollenwirkochen.github.io/space/

## Reisepakete

Nur Echtes: echte Sterne, echte Planetenbilder, echte Physik. Die Milchstraße im Hintergrund ist ein echtes Foto. Selbst entworfene Effekte (Nebel, Explosionen, Fantasie-Objekte, Horror) wurden entfernt, weil sie neben echten Daten nicht überzeugen. Im Menü wählst du ein Paket oder den **Endlos-Mix**. Zwischen den Stationen gibt es einen Warp-Sprung, ab und zu erscheinen kurze Erinnerungstexte.

- **Himmel über Leipzig:** der echte Sternhimmel von jetzt mit Horizont, erst mit Lichtglocke (Bortle 8), dann dunkel (Bortle 1), dann Abheben über die Erde bei Nacht hinaus zu den Sternen
- **Nacht im Zeitraffer:** der echte Himmel über Leipzig von der Abend- bis zur Morgendämmerung, mit Dämmerung, Mond in seiner echten Phase und Planeten. Zeitraffer wählbar von Echtzeit bis 1200-fach, Standard 5-fach (eine Stunde in 12 Minuten, für Partys als ruhiger Hintergrund); im Betrieb `+`/`−`. Ohne Eingabe dreht sich der Blick sehr langsam einmal in rund 25 Minuten um den Horizont. Umsehen durch Ziehen mit der Maus, Pfeiltasten oder Gamepad, Mausrad zoomt. Hinweise (abschaltbar) melden Auf- und Untergänge mit Uhrzeit und Himmelsrichtung und zeigen mit Ring oder Pfeil, wo man hinschauen muss. Die Zahl der sichtbaren Sterne folgt der Lichtverschmutzung (Bortle-Einstellung), so sind die Sternbilder erkennbar.
- **Sonnensystem:** Sonne, Merkur, Venus, Erde, Mond (Erdaufgang), Mars, Jupiter, Saturn, Uranus, Neptun, Blick zurück. Planeten, Monde und Beleuchtung stehen so, wie sie heute wirklich stehen.
- **Freier Sternflug:** endlos von Stern zu Stern durch rund 109.000 echte Sterne (HYG-Datenbank), mit nahen Vorbeiflügen
- **Nachbarsterne:** feste Route durch die nächsten Sterne (Alpha Centauri, Proxima, Barnards Stern, Wolf 359, Sirius, Epsilon Eridani, Tau Ceti …)
- **Sternhaufen:** Hyaden, mitten durch die Plejaden, Krippe – mit echten 3D-Positionen
- **Anflug auf ein Schwarzes Loch:** Gaia BH1 und Gaia BH3. Aus 40.000 Schwarzschildradien ist erst nichts zu sehen, dann verzerrt sich die Milchstraße dahinter, bis Schatten und Lichtring das Bild füllen. Außen wird die Ablenkung analytisch gerechnet, innen per Strahlverfolgung.
- **Teleskopfoto (Test):** das echte Hubble-Foto der Säulen der Schöpfung als räumliches 2,5D-Relief
- **Selbst fliegen:** Steuerung mit Tastatur (`W`/`S` Tempo, `A`/`D`/Pfeile lenken, `Q`/`E` rollen) oder Gamepad

## Weitere Funktionen

- **Kino-Modus** (`K`): schwarze Balken oben und unten, keine Einblendungen
- **Sleep-Timer:** wird nach 15–90 Minuten langsam dunkel
- **4K-Bild** (`P` oder ◉): speichert den aktuellen Moment als 3840 × 2160-PNG
- **Eigener Klang:** erzeugte Ambient-Klänge passend zur Station (ohne Musikquelle)
- **Sterne benennen:** Gäste tippen auf dem Handy einen Namen ein, ein sichtbarer Stern wird danach benannt

## Gästemodus

Im Menü „Gästemodus starten“ wählen. Oben rechts erscheint ein QR-Code, `G` blendet ihn ein und aus. Gäste scannen ihn mit dem Handy und bekommen eine Fernbedienung. Damit stimmen sie alle 75 Sekunden über das nächste Paket ab (3 Vorschläge), benennen Sterne und lösen Effekte aus: Lichtblitz und Warp-Schub, pro Gast alle 8 Sekunden. Die Verbindung läuft direkt zwischen den Geräten über WebRTC (PeerJS). Für den Verbindungsaufbau ist Internet nötig.

## Musik

Im Menü lässt sich das **Mikrofon** oder der **Systemton** verbinden. Beim Systemton teilst du einen Bildschirm oder Tab, dabei „Systemaudio/Tab-Audio teilen“ anhaken. Die Reaktion lässt sich auf aus, subtil oder stark stellen. Subtil heißt: Helligkeit und Tempo folgen leicht der Musik. Stark heißt zusätzlich: Lichtblitze und ein kurzer Zoom auf den Beat.

## Bedienung

| Taste | Funktion |
|---|---|
| `F` | Vollbild |
| `Leertaste` | Pause |
| `N` | nächste Station / nächstes Ziel |
| `I` | Infos: bei Ankunft / immer / aus |
| `+` / `−` | Tempo |
| `M` / `Esc` | Menü |
| `G` | QR-Code (Gästemodus) ein/aus |
| `K` | Kino-Modus |
| `P` | 4K-Bild speichern |

Wenn sich die Maus bewegt, erscheint unten rechts eine Bedienleiste.

## Technik

- Reines HTML/JS ohne Build-Schritt, [three.js](https://threejs.org) (r187) liegt in `vendor/`
- `data/stars.bin`: vorverarbeiteter HYG-Katalog v4.1 (Sterne bis 1000 pc, galaktisch ausgerichtet, je Stern x/y/z in Parsec, absolute Helligkeit, B-V-Farbindex)
- `data/stars-meta.json`: Namen, Bayer-/Flamsteed-Bezeichnungen und Spektraltypen der möglichen Ziele
- Service Worker (`sw.js`) speichert alles für den Offline-Betrieb. Bei Änderungen an Dateien `CACHE` in `sw.js` hochzählen.
- Debug-Parameter: `?pkg=solar&stop=3` (Paket/Station), `?autostart` (Menü überspringen), `?ts=4` (Zeitraffer), `?debug`

## Fahrplan

1. ✅ Sternfeld, Autopilot, Vorbeiflüge, PWA, Musik, Gästemodus
2. ✅ Himmel über Leipzig, Sonnensystem, Nachbarsterne, Sternhaufen, Schwarze Löcher
3. ✅ Aufgeräumt: alle selbst gerenderten Effekte entfernt (Dezember 2026)
4. Weitere echte Himmel und Ansichten von der Erde aus

## Lizenzen

- Sterndaten: [HYG-Datenbank](https://github.com/astronexus/HYG-Database) von David Nash, CC BY-SA 4.0. Die abgeleiteten Dateien in `data/` stehen ebenfalls unter CC BY-SA 4.0.
- Milchstraße: [ESO/S. Brunier](https://www.eso.org/public/images/eso0932a/), CC BY 4.0 (für die App wurden die Einzelsterne herausgefiltert)
- Säulen der Schöpfung: [NASA, ESA/Hubble und das Hubble Heritage Team](https://esahubble.org/images/heic1501a/), CC BY 4.0 (Sterne entfernt, Tiefenkarte abgeleitet)
- Planetentexturen: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0. Erde (Tag/Nacht) aus den three.js-Beispielen (NASA-Bilddaten).
- three.js: MIT-Lizenz (`vendor/three-LICENSE`)
- PeerJS und qrcode-generator: MIT-Lizenz (gebündelt in `vendor/guest-libs.min.js`)
