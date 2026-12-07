import { freeFlight } from './stops/freeflight.js';
import { solarStops } from './stops/solarsystem.js';
import { bhApproachStops } from './stops/blackholes.js';
import { localSkyStop } from './stops/localsky.js';
import { earthNight } from './stops/earthnight.js';
import { nightSkyStop } from './stops/nightsky.js';
import { photoStops } from './stops/photo.js';

// Reisepakete. Pakete ohne `stops` sind angekündigt, aber noch nicht gebaut.

export const PACKAGES = [
  { id: 'home', mode: 'real', name: 'Himmel über Leipzig', desc: 'Der echte Sternhimmel von jetzt – erst mit, dann ohne Lichtverschmutzung. Dann heben wir ab, über die Erde bei Nacht hinaus zu den Sternen.', mins: 8, stops: [() => localSkyStop(), () => earthNight(), () => freeFlight({ duration: 240 })] },
  { id: 'nightsky', mode: 'real', name: 'Nacht im Zeitraffer', desc: 'Der echte Himmel über Leipzig von der Abend- bis zur Morgendämmerung – mit Mond, Planeten und Hinweisen. Zum Umsehen ziehen.', mins: '∞', endless: true, stops: [() => nightSkyStop()] },
  { id: 'solar', mode: 'real', name: 'Sonnensystem', desc: 'Grand Tour von der Sonne bis Neptun – Planeten an ihren heutigen Positionen', mins: 12, stops: solarStops },
  { id: 'free', mode: 'real', name: 'Freier Sternflug', desc: 'Endlos von Stern zu Stern durch 109.000 echte Sterne', mins: '∞', stops: [() => freeFlight()], endless: true },
  { id: 'neighbors', mode: 'real', name: 'Nachbarsterne', desc: 'Alpha Centauri, Proxima, Barnards Stern, Sirius, Epsilon Eridani, Tau Ceti …', mins: 18, stops: [() => freeFlight({
    id: 'route-neighbors', title: 'Nachbarsterne', sub: 'Die nächsten Sterne um die Sonne',
    route: ['Rigil Kentaurus', 'Proxima Centauri', "Barnard's Star", 'Wolf 359', 'Lalande 21185', 'Sirius', 'Ran', 'τ Cet', 'Procyon', 'Altair'],
    notes: ['Alle Sterne auf dieser Route liegen weniger als 17 Lichtjahre von der Sonne entfernt.', 'Die meisten Sterne in unserer Nachbarschaft sind kleine, rote Zwerge.'],
  })] },
  { id: 'clusters', mode: 'real', name: 'Sternhaufen', desc: 'Hyaden, mitten durch die Plejaden, Krippe – echte 3D-Positionen', mins: 15, stops: [() => freeFlight({
    id: 'route-clusters', title: 'Sternhaufen', sub: 'Hyaden, Plejaden und Krippe', closeChance: 0.3,
    firstTarget: 'Ain', startName: null,
    route: ['Ain', 'Chamukuy', 'Prima Hyadum', 'Secunda Hyadum', 'θ1 Tau', 'Alcyone', 'Electra', 'Merope', 'Maia', 'Atlas', 'Pleione', 'Taygeta', 'Meleph', 'Asellus Borealis'],
    notes: ['Die Hyaden sind der nächste Sternhaufen – rund 150 Lichtjahre entfernt.', 'Die Plejaden sind erst etwa 100 Millionen Jahre alt – jung für Sterne.'],
  })] },
  { id: 'bh-real', mode: 'real', name: 'Anflug auf ein Schwarzes Loch', desc: 'Aus der Ferne ist es nur ein Flimmern im Sternenhimmel – dann wächst der Schatten mit seinem Lichtring. Echte Lichtablenkung.', mins: 6, stops: bhApproachStops },
  { id: 'photo-test', mode: 'real', name: 'Teleskopfoto (Test)', desc: 'Probe: das echte Hubble-Foto der Säulen der Schöpfung als räumliches Relief', mins: 2, stops: photoStops },
  { id: 'manual', mode: 'real', name: 'Selbst fliegen', desc: 'Steuern mit Tastatur oder Gamepad durch 109.000 echte Sterne', mins: '∞', endless: true, stops: [() => freeFlight({ id: 'manual', manual: true, title: 'Selbst fliegen', notes: ['W/S: Tempo · A/D oder Pfeile: lenken · Q/E: rollen'] })] },
];

export function packageById(id) { return PACKAGES.find((p) => p.id === id); }
export function available(mode) { return PACKAGES.filter((p) => p.stops && p.stops.length && (!mode || p.mode === mode)); }

// Endlos-Mix: Pakete eines Modus zufällig aneinanderreihen,
// im realistischen Modus mit kurzen freien Sternflügen dazwischen.
export function mixPackage(mode) {
  const pool = available(mode).filter((p) => !p.endless);
  return {
    id: `mix-${mode}`, mode, name: 'Endlos-Mix', mix: true,
    *sequence() {
      let last = null;
      for (;;) {
        const choices = pool.filter((p) => p !== last);
        const pkg = choices[Math.floor(Math.random() * choices.length)] || pool[0];
        last = pkg;
        for (let i = 0; i < pkg.stops.length; i++) yield { pkg, index: i, total: pkg.stops.length, factory: pkg.stops[i] };
        if (mode === 'real') yield { pkg: packageById('free'), index: 0, total: 1, factory: () => freeFlight({ duration: 180 }) };
      }
    },
  };
}

export function packageSequence(pkg) {
  if (pkg.mix) return pkg.sequence();
  return (function* () {
    for (;;) for (let i = 0; i < pkg.stops.length; i++) yield { pkg, index: i, total: pkg.stops.length, factory: pkg.stops[i] };
  })();
}
