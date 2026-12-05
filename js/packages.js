import { freeFlight } from './stops/freeflight.js';
import { solarStops } from './stops/solarsystem.js';
import { iconStops, bhRealStops, bhArtStops, nebulaRealStops, darkStops } from './stops/deepsky.js';
import { angstStops } from './stops/angst.js';
import { exoStops } from './stops/exo.js';
import { crazyStops, galacticStops } from './stops/crazy.js';
import { localSkyStop } from './stops/localsky.js';
import { closeStops, trappistSurface } from './stops/close.js';
import { spectacleStops, timeStops, megaStops } from './stops/spectacle.js';
import { horrorTourStops } from './stops/horrortour.js';

// Reisepakete. Pakete ohne `stops` sind angekündigt, aber noch nicht gebaut.

export const PACKAGES = [
  // --- Realistisch
  { id: 'solar', mode: 'real', name: 'Sonnensystem', desc: 'Grand Tour von der Sonne bis Pluto – Planeten an ihren heutigen Positionen', mins: 14, stops: solarStops },
  { id: 'free', mode: 'real', name: 'Freier Sternflug', desc: 'Endlos von Stern zu Stern durch 109.000 echte Sterne', mins: '∞', stops: [() => freeFlight()], endless: true },
  { id: 'home', mode: 'real', name: 'Himmel über Leipzig', desc: 'Der echte Sternhimmel von jetzt – erst mit, dann ohne Lichtverschmutzung. Dann heben wir ab.', mins: 6, stops: [() => localSkyStop(), () => freeFlight({ duration: 240 })] },
  { id: 'manual', mode: 'real', name: 'Selbst fliegen', desc: 'Steuern mit Tastatur oder Gamepad durch 109.000 echte Sterne', mins: '∞', endless: true, stops: [() => freeFlight({ id: 'manual', manual: true, title: 'Selbst fliegen', notes: ['W/S: Tempo · A/D oder Pfeile: lenken · Q/E: rollen'] })] },
  { id: 'bh-real', mode: 'real', name: 'Schwarze Löcher', desc: 'Gaia BH1, Gaia BH3, Cygnus X-1 – echte Lichtablenkung', mins: 4, stops: bhRealStops },
  { id: 'neighbors', mode: 'real', name: 'Nachbarsterne', desc: 'Alpha Centauri, Proxima, Barnards Stern, Sirius, Epsilon Eridani, Tau Ceti …', mins: 18, stops: [() => freeFlight({
    id: 'route-neighbors', title: 'Nachbarsterne', sub: 'Die nächsten Sterne um die Sonne',
    route: ['Rigil Kentaurus', 'Proxima Centauri', "Barnard's Star", 'Wolf 359', 'Lalande 21185', 'Sirius', 'Ran', 'τ Cet', 'Procyon', 'Altair'],
    notes: ['Alle Sterne auf dieser Route liegen weniger als 17 Lichtjahre von der Sonne entfernt.', 'Die meisten Sterne in unserer Nachbarschaft sind kleine, rote Zwerge.'],
  })] },
  { id: 'exo', mode: 'real', name: 'Exoplaneten', desc: 'Nur echte Systeme: Proxima b, TRAPPIST-1, 55 Cancri e, HD 189733 b, 51 Pegasi b – und ein Spaziergang auf TRAPPIST-1e', mins: 8, stops: [...exoStops.slice(0, 2), () => trappistSurface(), ...exoStops.slice(2)] },
  { id: 'close', mode: 'real', name: 'Nahbegegnungen', desc: 'Flug durch Valles Marineris, mitten in den Saturnringen, Komet, Erde bei Nacht, Voyager 1', mins: 7, stops: closeStops },
  { id: 'clusters', mode: 'real', name: 'Sternhaufen', desc: 'Hyaden, mitten durch die Plejaden, Krippe – echte 3D-Positionen', mins: 15, stops: [() => freeFlight({
    id: 'route-clusters', title: 'Sternhaufen', sub: 'Hyaden, Plejaden und Krippe', closeChance: 0.3,
    firstTarget: 'Ain', startName: null,
    route: ['Ain', 'Chamukuy', 'Prima Hyadum', 'Secunda Hyadum', 'θ1 Tau', 'Alcyone', 'Electra', 'Merope', 'Maia', 'Atlas', 'Pleione', 'Taygeta', 'Meleph', 'Asellus Borealis'],
    notes: ['Die Hyaden sind der nächste Sternhaufen – rund 150 Lichtjahre entfernt.', 'Die Plejaden sind erst etwa 100 Millionen Jahre alt – jung für Sterne.'],
  })] },
  { id: 'nebula-real', mode: 'real', name: 'Nebel-Expedition', desc: 'Helix-, Orion-, Pferdekopf- und Ringnebel an ihren echten Orten', mins: 5, stops: nebulaRealStops },
  // --- Fantastisch
  { id: 'icons', mode: 'fantasy', name: 'Kosmische Ikonen', desc: 'Säulen der Schöpfung, Krebsnebel, Kosmische Klippen, Schmetterling, Katzenauge', mins: 7, stops: iconStops },
  { id: 'bh-art', mode: 'fantasy', name: 'Schwarze Löcher', desc: 'Akkretionsscheiben, M87-Jet, Sagittarius A*, Sternzerriss, Sturz ins Loch', mins: 6, stops: bhArtStops },
  { id: 'spectacle', mode: 'fantasy', name: 'Spektakel', desc: 'Supernova, Kilonova, Sonnensturm, Flug durch ein Wurmloch', mins: 6, stops: spectacleStops },
  { id: 'bigbang', mode: 'fantasy', name: 'Zeitreise zum Urknall', desc: 'Rückwärts durch 13,8 Milliarden Jahre – bis zum ersten Licht', mins: 2, stops: timeStops },
  { id: 'mega', mode: 'fantasy', name: 'Megastrukturen', desc: 'Eine Dyson-Sphäre im Bau und eine Ringwelt um ihren Stern', mins: 3, stops: megaStops },
  { id: 'crazy', mode: 'fantasy', name: 'Crazy Visuals', desc: 'Hyperraum, Pulsar, Magnetar, Sternfresser, WR 140, Galaxienkollision', mins: 7, stops: crazyStops },
  { id: 'dark', mode: 'fantasy', name: 'Dark Space', desc: 'Dunkelwolken, Bok-Globulen, ein Stern wird geboren, langsame Drift', mins: 8, stops: darkStops },
  { id: 'angst', mode: 'fantasy', name: 'Existenzielle Angst', desc: 'Von der Erde bis in die große Leere – und das Ende der Sterne', mins: 8, stops: angstStops },
  { id: 'galactic', mode: 'fantasy', name: 'Galaktisch', desc: 'Aus der Milchstraße hinaus, Andromeda, die Verschmelzung', mins: 5, stops: galacticStops },
  // --- Cosmic Horror
  { id: 'horror-tour', mode: 'horror', name: 'Cosmic-Horror-Tour', desc: 'Beobachtet, verfolgt, angegriffen – ein Planet wird zerquetscht, ein Stern ausgetrunken, Galaxien gelöscht', mins: 9, stops: horrorTourStops },
  { id: 'haunted', mode: 'horror', name: 'Heimgesuchte Reise', desc: 'Alle anderen Pakete, aber etwas reist mit – Entitäten tauchen immer wieder auf', mins: '∞', stops: [], endless: true, mix: true, sequence: () => hauntedSequence(false) },
];

function* hauntedSequence(withTour) {
  const pool = PACKAGES.filter((p) => p.stops && p.stops.length && !p.endless && p.mode !== 'horror');
  const tour = PACKAGES.find((p) => p.id === 'horror-tour');
  let n = 0, last = null;
  for (;;) {
    if (withTour && n % 3 === 2) {
      for (let i = 0; i < tour.stops.length; i++) yield { pkg: tour, index: i, total: tour.stops.length, factory: tour.stops[i] };
    } else {
      const choices = pool.filter((p) => p !== last);
      const pkg = choices[Math.floor(Math.random() * choices.length)];
      last = pkg;
      for (let i = 0; i < pkg.stops.length; i++) yield { pkg, index: i, total: pkg.stops.length, factory: pkg.stops[i] };
    }
    n++;
  }
}

export function packageById(id) { return PACKAGES.find((p) => p.id === id); }
export function available(mode) { return PACKAGES.filter((p) => p.stops && p.stops.length && (!mode || p.mode === mode)); }

// Endlos-Mix: Pakete eines Modus zufällig aneinanderreihen,
// im realistischen Modus mit kurzen freien Sternflügen dazwischen.
export function mixPackage(mode) {
  if (mode === 'horror') return { id: 'mix-horror', mode, name: 'Endlos-Mix', mix: true, sequence: () => hauntedSequence(true) };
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
