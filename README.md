# Space – Reise durchs All

Endlose, realistische Reise durch die Sternenumgebung der Sonne, gedacht für den großen Fernseher (Laptop per HDMI) bei Partys und zu Hause. Läuft im Browser, ohne Werbung, auch offline, und ist als App installierbar (PWA).

**Live:** https://waswollenwirkochen.github.io/space/

## Was passiert

- Rund 109.000 echte Sterne aus der HYG-Datenbank, mit echten Positionen, Helligkeiten und Farben. Beim Flug verschieben sich nahe Sterne gegen ferne: echte Parallaxe statt Standbild.
- Der Autopilot fliegt von Stern zu Stern. Das Tempo richtet sich nach dem Abstand zum nächsten Stern, die Reise gleitet also fließend von wenigen Astronomischen Einheiten bis zu vielen Lichtjahren.
- Meist mit nahem Vorbeiflug: Sternscheibe mit Randverdunklung, Granulation und Korona. Nahe Sterne blenden, dann verschwinden die übrigen Sterne wie bei einer echten Kamera.
- Start bei der Sonne, erstes Ziel ist Alpha Centauri. Der Autopilot bleibt in der gut kartierten Sonnenumgebung (rund 120 pc).

## Bedienung

| Taste | Funktion |
|---|---|
| `F` | Vollbild |
| `Leertaste` | Pause |
| `N` | nächstes Ziel |
| `I` | Infos: bei Ankunft / immer / aus |
| `+` / `−` | Tempo |
| `M` / `Esc` | Menü |

Wenn sich die Maus bewegt, erscheint unten rechts eine Bedienleiste.

## Technik

- Reines HTML/JS ohne Build-Schritt, [three.js](https://threejs.org) (r187) liegt in `vendor/`
- `data/stars.bin`: vorverarbeiteter HYG-Katalog v4.1 (Sterne bis 1000 pc, galaktisch ausgerichtet, je Stern x/y/z in Parsec, absolute Helligkeit, B-V-Farbindex)
- `data/stars-meta.json`: Namen, Bayer-/Flamsteed-Bezeichnungen und Spektraltypen der möglichen Ziele
- Service Worker (`sw.js`) speichert alles für den Offline-Betrieb. Bei Änderungen an Dateien `CACHE` in `sw.js` hochzählen.
- Debug-Parameter: `?autostart` (Menü überspringen), `?ts=4` (Zeitraffer), `?debug`

## Fahrplan

1. ✅ Sternfeld, Autopilot, Vorbeiflüge, PWA
2. Planeten-Kapitel (Sonnensystem) und Nebel
3. Musikreaktion (aus / subtil / stark) über Tab-Audio oder Mikrofon
4. Gästemodus: QR-Code, Ziele per Handy abstimmen (WebRTC)

## Lizenzen

- Sterndaten: [HYG-Datenbank](https://github.com/astronexus/HYG-Database) von David Nash, CC BY-SA 4.0. Die abgeleiteten Dateien in `data/` stehen ebenfalls unter CC BY-SA 4.0.
- three.js: MIT-Lizenz (`vendor/three-LICENSE`)
