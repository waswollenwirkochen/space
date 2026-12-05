import * as THREE from '../../vendor/three.module.min.js';
import { createBody, lookQuat, ease, tex } from '../bodies.js';
import { systemStop } from './solarsystem.js';

// Erde bei Nacht aus dem Orbit: Städte aus echten Satellitenaufnahmen.

const V = THREE.Vector3;

// ---------------------------------------------------------------- Erde bei Nacht (echte Nachtlichter)
function earthNight() {
  return systemStop({
    id: 'earth-night', focus: 'earth', also: ['moon'], title: 'Erde bei Nacht', sub: 'aus 400 km Höhe – so hoch fliegt die ISS',
    notes: ['Die Lichter sind Städte – das Bild stammt aus echten Satellitenaufnahmen der Nacht.', 'Die ISS umrundet die Erde alle 90 Minuten – 16 Sonnenaufgänge am Tag.'],
    duration: 85, exposure: 0.9,
    special(k, t, c) {
      // tief über der Nachtseite, Richtung Nordpol fliegend
      const anti = c.sunDir.clone().negate();
      const side = new V().crossVectors(c.pole, anti).normalize();
      const lat = 0.75 + k * 0.35;
      const lon = -0.5 + k * 0.4;
      const radial = anti.clone().multiplyScalar(Math.cos(lat) * Math.cos(lon)).addScaledVector(side, Math.cos(lat) * Math.sin(lon)).addScaledVector(c.pole, Math.sin(lat)).normalize();
      c.camPos.copy(radial).multiplyScalar(c.R * 1.063);
      const fwd = c.pole.clone().sub(radial.clone().multiplyScalar(c.pole.dot(radial))).normalize();
      return { target: c.camPos.clone().addScaledVector(fwd, c.R * 0.6).addScaledVector(radial, -c.R * 0.12), up: radial };
    },
  });
}


export { earthNight };
