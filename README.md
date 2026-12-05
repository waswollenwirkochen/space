# Space – Reise durchs All

Endlose, realistische Reise durch die Sternenumgebung der Sonne, gedacht für den großen Fernseher (Laptop per HDMI) bei Partys und zu Hause. Läuft im Browser, ohne Werbung, auch offline, und ist als App installierbar (PWA).

**Live:** https://waswollenwirkochen.github.io/space/

## Modi und Reisepakete

Im Menü wählst du **Realistisch** oder **Fantastisch** und dann ein Paket oder den **Endlos-Mix**. Zwischen den Stationen gibt es einen Warp-Sprung, ab und zu erscheinen kurze Erinnerungstexte.

**Realistisch**
- **Sonnensystem:** Sonne, Merkur, Venus, Erde, Mond (Erdaufgang), Mars, Ceres, Jupiter, Saturn, Uranus, Neptun, Pluto, Blick zurück. Planeten, Monde und Beleuchtung stehen so, wie sie heute wirklich stehen.
- **Freier Sternflug:** endlos von Stern zu Stern durch rund 109.000 echte Sterne (HYG-Datenbank), mit nahen Vorbeiflügen.
- **Schwarze Löcher:** Gaia BH1, Gaia BH3, Cygnus X-1, mit Lichtablenkung per Strahlverfolgung.
- **Nebel-Expedition:** Helix-, Orion-, Pferdekopf- und Ringnebel an ihren echten Orten am Himmel.
- **Nachbarsterne:** feste Route durch die nächsten Sterne (Alpha Centauri, Proxima, Barnards Stern, Wolf 359, Sirius, Epsilon Eridani, Tau Ceti …)
- **Sternhaufen:** Hyaden, mitten durch die Plejaden, Krippe – mit echten 3D-Positionen
- **Himmel über Leipzig:** der echte Sternhimmel von jetzt mit Horizont, erst mit Lichtglocke (Bortle 8), dann dunkel (Bortle 1), dann Abheben
- **Selbst fliegen:** Steuerung mit Tastatur (`W`/`S` Tempo, `A`/`D`/Pfeile lenken, `Q`/`E` rollen) oder Gamepad
- **Nahbegegnungen:** Überflug über Valles Marineris, mitten in den Saturnringen, Komet, Erde bei Nacht mit Polarlicht und Gewittern, Voyager 1
- **Exoplaneten:** nur bestätigte Planeten (Proxima b, TRAPPIST-1, 55 Cancri e, HD 189733 b, 51 Pegasi b). Bahnen und Größen stammen aus Messdaten, das Aussehen ist daraus abgeleitet.

**Fantastisch**
- **Kosmische Ikonen:** Säulen der Schöpfung, Krebsnebel mit Pulsar, Kosmische Klippen, Schmetterlingsnebel, Katzenaugennebel (volumetrische 3D-Nebel)
- **Schwarze Löcher:** Akkretionsscheibe, M87* mit Jet, Sagittarius A* mit umlaufenden Sternen, Gezeitenzerriss, Sturz durch den Ereignishorizont
- **Dark Space:** Dunkelwolke, Bok-Globulen, ein Stern wird geboren, Drift (ruhig, lange Stationen)
- **Existenzielle Angst:** Erde → Milchstraße → Lokale Gruppe → kosmisches Netz → Bootes-Leere → das Ende der Sterne
- **Crazy Visuals:** Hyperraum, Pulsar, Magnetar, Sternfresser, WR 140, Galaxienkollision (simuliert)
- **Galaktisch:** aus der Milchstraße hinaus, Andromeda, Verschmelzung, Milkomeda
- **Spektakel:** Supernova, Kilonova, Sonnensturm, Flug durch ein Wurmloch
- **Zeitreise zum Urknall:** rückwärts durch 13,8 Milliarden Jahre
- **Megastrukturen:** Dyson-Sphäre im Bau, Ringwelt

## Cosmic Horror

**Schalter für alle Pakete:** Unter „Horror“ im Menü lassen sich Entitäten einschalten: unterschwellig, mittel oder deutlich. Dann tauchen in jeder Reise gelegentlich Augen, Schattenwesen, Lichtwesen, geometrische Fremdkörper oder Tentakel vom Bildrand auf, dazu kryptische Texte und unheimliche Geräusche. Auf der Stufe „unterschwellig“ verschwinden Dinge am Bildrand, sobald man hinsieht. Schreckmomente gibt es nur auf der Stufe „deutlich“.

**Modus „Cosmic Horror“:**
- **Cosmic-Horror-Tour:** Sichtung 01 bis 06 – beobachtet werden, ein Angriff aufs Schiff, ein Planet, ein Stern, Galaxien und zuletzt etwas, das alles umfasst
- **Heimgesuchte Reise:** alle anderen Pakete, aber etwas reist mit
- **Endlos-Mix:** heimgesuchte Pakete, zwischendurch die Tour

Im Gästemodus können Gäste mit „Etwas herbeirufen“ eine Entität erscheinen lassen (pro Gast alle 30 Sekunden).

## Weitere Funktionen

- **Kino-Modus** (`K`): schwarze Balken oben und unten, keine Einblendungen
- **Sleep-Timer:** wird nach 15–90 Minuten langsam dunkel
- **4K-Bild** (`P` oder ◉): speichert den aktuellen Moment als 3840 × 2160-PNG
- **Eigener Klang:** erzeugte Ambient-Klänge passend zur Station (ohne Musikquelle)
- **Sternenschrift** (`B`): ein frei wählbarer Text aus Sternen, z. B. „Happy Birthday!“
- **Sterne benennen:** Gäste tippen auf dem Handy einen Namen ein, ein sichtbarer Stern wird danach benannt

## Gästemodus

Im Menü „Gästemodus starten“ wählen. Oben rechts erscheint ein QR-Code, `G` blendet ihn ein und aus. Gäste scannen ihn mit dem Handy und bekommen eine Fernbedienung. Damit stimmen sie alle 75 Sekunden über das nächste Paket ab (3 Vorschläge) und lösen Effekte aus: Lichtblitz und Warp-Schub, pro Gast alle 8 Sekunden. Die Verbindung läuft direkt zwischen den Geräten über WebRTC (PeerJS). Für den Verbindungsaufbau ist Internet nötig.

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
| `B` | Sternenschrift zeigen |

Wenn sich die Maus bewegt, erscheint unten rechts eine Bedienleiste.

## Technik

- Reines HTML/JS ohne Build-Schritt, [three.js](https://threejs.org) (r187) liegt in `vendor/`
- `data/stars.bin`: vorverarbeiteter HYG-Katalog v4.1 (Sterne bis 1000 pc, galaktisch ausgerichtet, je Stern x/y/z in Parsec, absolute Helligkeit, B-V-Farbindex)
- `data/stars-meta.json`: Namen, Bayer-/Flamsteed-Bezeichnungen und Spektraltypen der möglichen Ziele
- Service Worker (`sw.js`) speichert alles für den Offline-Betrieb. Bei Änderungen an Dateien `CACHE` in `sw.js` hochzählen.
- Debug-Parameter: `?pkg=solar&stop=3` (Paket/Station), `?autostart` (Menü überspringen), `?ts=4` (Zeitraffer), `?debug`

## Fahrplan

1. ✅ Sternfeld, Autopilot, Vorbeiflüge, PWA
2. ✅ Modi, Pakete, Warp: Sonnensystem, Kosmische Ikonen, Schwarze Löcher (beide Varianten)
3. ✅ Nebel-Expedition, Dark Space, Existenzielle Angst, Musikreaktion
4. ✅ Nachbarsterne, Sternhaufen, Exoplaneten, Crazy Visuals, Galaktisch, Gästemodus
6. ✅ Cosmic Horror: Entitäten in allen Paketen, eigener Modus mit Tour, Geräusche, Herbeirufen für Gäste
5. ✅ Nahbegegnungen, Spektakel, Zeitreise, Megastrukturen, Himmel über Leipzig, Selbst fliegen, Kino-Modus, Sleep-Timer, 4K-Bild, Klang, Sternenschrift, Sterne benennen

## Lizenzen

- Sterndaten: [HYG-Datenbank](https://github.com/astronexus/HYG-Database) von David Nash, CC BY-SA 4.0. Die abgeleiteten Dateien in `data/` stehen ebenfalls unter CC BY-SA 4.0.
- Planetentexturen: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0. Erde (Tag/Nacht) aus den three.js-Beispielen (NASA-Bilddaten).
- three.js: MIT-Lizenz (`vendor/three-LICENSE`)
- PeerJS und qrcode-generator: MIT-Lizenz (gebündelt in `vendor/guest-libs.min.js`)
