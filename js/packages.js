import { freeFlight } from './stops/freeflight.js';
import { solarStops } from './stops/solarsystem.js';
import { iconStops, bhRealStops, bhArtStops, nebulaRealStops, darkStops } from './stops/deepsky.js';
import { angstStops } from './stops/angst.js';

// Reisepakete. Pakete ohne `stops` sind angekündigt, aber noch nicht gebaut.

export const PACKAGES = [
  // --- Realistisch
  { id: 'solar', mode: 'real', name: 'Sonnensystem', desc: 'Grand Tour von der Sonne bis Pluto – Planeten an ihren heutigen Positionen', mins: 14, stops: solarStops },
  { id: 'free', mode: 'real', name: 'Freier Sternflug', desc: 'Endlos von Stern zu Stern durch 109.000 echte Sterne', mins: '∞', stops: [() => freeFlight()], endless: true },
  { id: 'bh-real', mode: 'real', name: 'Schwarze Löcher', desc: 'Gaia BH1, Gaia BH3, Cygnus X-1 – echte Lichtablenkung', mins: 4, stops: bhRealStops },
  { id: 'neighbors', mode: 'real', name: 'Nachbarsterne', desc: 'Alpha Centauri, Sirius, Epsilon Eridani, TRAPPIST-1' },
  { id: 'exo', mode: 'real', name: 'Exoplaneten', desc: 'Nur echte Systeme: 51 Pegasi b, TRAPPIST-1, Tau Ceti' },
  { id: 'clusters', mode: 'real', name: 'Sternhaufen', desc: 'Hyaden, mitten durch die Plejaden, Krippe' },
  { id: 'nebula-real', mode: 'real', name: 'Nebel-Expedition', desc: 'Helix-, Orion-, Pferdekopf- und Ringnebel an ihren echten Orten', mins: 5, stops: nebulaRealStops },
  // --- Fantastisch
  { id: 'icons', mode: 'fantasy', name: 'Kosmische Ikonen', desc: 'Säulen der Schöpfung, Krebsnebel, Kosmische Klippen, Schmetterling, Katzenauge', mins: 7, stops: iconStops },
  { id: 'bh-art', mode: 'fantasy', name: 'Schwarze Löcher', desc: 'Akkretionsscheiben, M87-Jet, Sagittarius A*, Sternzerriss, Sturz ins Loch', mins: 6, stops: bhArtStops },
  { id: 'crazy', mode: 'fantasy', name: 'Crazy Visuals', desc: 'Pulsare, Magnetare, Sternfresser, kollidierende Galaxien' },
  { id: 'dark', mode: 'fantasy', name: 'Dark Space', desc: 'Dunkelwolken, Bok-Globulen, ein Stern wird geboren, langsame Drift', mins: 8, stops: darkStops },
  { id: 'angst', mode: 'fantasy', name: 'Existenzielle Angst', desc: 'Von der Erde bis in die große Leere – und das Ende der Sterne', mins: 8, stops: angstStops },
  { id: 'galactic', mode: 'fantasy', name: 'Galaktisch', desc: 'Aus der Milchstraße hinaus, Andromeda kommt näher' },
];

export function packageById(id) { return PACKAGES.find((p) => p.id === id); }
export function available(mode) { return PACKAGES.filter((p) => p.stops && (!mode || p.mode === mode)); }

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
