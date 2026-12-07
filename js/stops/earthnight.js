import * as THREE from '../../vendor/three.module.min.js';
import { createBody, lookQuat, ease, tex } from '../bodies.js';
import { systemStop } from './solarsystem.js';

// Erde bei Nacht aus dem Orbit: Städte aus echten Satellitenaufnahmen.

const V = THREE.Vector3;

// ---------------------------------------------------------------- Erde bei Nacht (echte Nachtlichter)
function earthNight() {
  const LAT = 51.34, LON = 12.37; // Leipzig
  let Lw = new V();
  return systemStop({
    id: 'earth-night', focus: 'earth', also: ['moon'], title: 'Europa bei Nacht', sub: 'Leipzig in der Mitte · Foto: NASA Black Marble',
    notes: ['Die Lichter sind echte Satellitenaufnahmen der Nacht – jeder helle Punkt ist eine Stadt.', 'Die Lichtglocke über Leipzig, die vom Boden aus die Sterne verschluckt, ist von hier oben nur ein kleiner Fleck.'],
    duration: 80, exposure: 0.9,
    special(k, t, c) {
      // Leipzig liegt kurz vor Mitternacht auf der Nachtseite
      const anti = c.sunDir.clone().negate();
      const eq = anti.clone().addScaledVector(c.pole, -anti.dot(c.pole)).normalize();
      const h = 0.18 - k * 0.12; // Stundenwinkel: die Erde dreht sich langsam weiter
      eq.applyAxisAngle(c.pole, h);
      const la = LAT * Math.PI / 180;
      Lw = c.pole.clone().multiplyScalar(Math.sin(la)).addScaledVector(eq, Math.cos(la)).normalize();
      // Kamera etwas südlich und westlich über Europa, langsam sinkend (8.300 → 4.500 km)
      const dist = 2.3 - 0.6 * (k * k * (3 - 2 * k));
      const side = new V().crossVectors(c.pole, Lw).normalize();
      const camDir = Lw.clone().applyAxisAngle(side, 0.16).applyAxisAngle(c.pole, -0.05 + k * 0.1).normalize();
      c.camPos.copy(camDir).multiplyScalar(c.R * dist);
      const target = Lw.clone().multiplyScalar(c.R).addScaledVector(c.pole, c.R * 0.05);
      return { target, up: c.pole };
    },
    postSpin(bodies) {
      const earth = bodies.find((b) => b.name === 'earth');
      if (earth) earth.spinToward(earth.localDir(LAT, LON), Lw);
    },
  });
}


export { earthNight };
