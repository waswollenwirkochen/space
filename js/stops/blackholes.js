import * as THREE from '../../vendor/three.module.min.js';
import { createBlackHole } from '../blackhole.js';
import { lookQuat, ease } from '../bodies.js';
import { raDecToScene } from '../astro.js';

const V = THREE.Vector3;

// Hintergrund-Sternhimmel in Richtung eines echten Objekts (Katalog reicht bis ~1000 pc)
function bgToward(ra, dec, pc) {
  return raDecToScene(ra, dec, Math.min(pc, 900));
}

function sph(az, el, d, out = new V()) {
  return out.set(Math.cos(el) * Math.cos(az) * d, Math.sin(el) * d, Math.cos(el) * Math.sin(az) * d);
}

function curve(k, a, b, c) {
  return k < 0.5 ? a + (b - a) * ease(k * 2) : b + (c - b) * ease((k - 0.5) * 2);
}


// ---------------------------------------------------------------- Anflug aus der Ferne
// Erst ist nichts zu sehen, dann verzerrt sich ein winziger Fleck im Sternenhimmel,
// bis das Loch mit seinem Lichtring das Bild füllt. Abstände in Schwarzschildradien.
function approachStop({ id, title, sub, notes, bgPos, d0 = 40000, d1 = 9, duration = 170, mass, behindL = 0 }) {
  let bh, F, S, U;
  const cam = new V();
  const rs = 2.95 * mass; // km
  return {
    id, title, sub, notes, duration, bgPos, hideBg: true, exposure: 1,
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 1e6; ctx.camera.updateProjectionMatrix();
      bh = createBlackHole();
      // hinter dem Loch soll das helle Band der Milchstraße liegen, sonst sieht man nichts
      bh.uniforms.uSky.value = ctx.captureSky(bgPos, 0.24);
      bh.uniforms.uSkyGain.value = 1.25;
      const L = behindL * Math.PI / 180;
      F = new V(Math.cos(L), 0, -Math.sin(L));
      S = new V().crossVectors(F, new V(0, 1, 0)).normalize();
      U = new V().crossVectors(S, F);
      ctx.group.add(bh.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1);
      // Abstand fällt exponentiell, zum Schluss sehr langsam
      const e = 1 - Math.pow(1 - k, 2.2);
      const fix = parseFloat(new URLSearchParams(location.search).get('bhd')); // Debug: fester Abstand
      const d = fix > 0 ? fix : d0 * Math.pow(d1 / d0, e);
      // leicht seitlich anfliegen, damit das Loch nicht starr in der Mitte steht
      // Blickrichtung pendelt langsam um die Milchstraße herum
      const a = 0.22 * (1 - e) + 0.04 * Math.sin(k * 5), b = 0.05 + 0.04 * Math.sin(k * 3.3);
      cam.copy(F).multiplyScalar(-Math.cos(a) * Math.cos(b)).addScaledVector(S, Math.sin(a)).addScaledVector(U, Math.sin(b)).multiplyScalar(d);
      ctx.camera.position.copy(cam);
      const off = S.clone().multiplyScalar(d * 0.12 * (1 - e * 0.8));
      const q = lookQuat(cam, off, new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      bh.uniforms.uMaxSteps.value = ctx.bhSteps();
      bh.update(cam, ctx.camera, ctx.time);
      const km = d * rs;
      ctx.hud.live(km > 10000 ? `Entfernung ${Math.round(km / 1000).toLocaleString('de-DE')} Tsd. km` : `Entfernung ${Math.round(km).toLocaleString('de-DE')} km · ${d.toFixed(0)} Schwarzschildradien`);
      return t > duration;
    },
  };
}

export const bhApproachStops = [
  () => approachStop({
    id: 'bh-gaia1', title: 'Anflug auf Gaia BH1', sub: 'rund 10 Sonnenmassen · 1.560 Lichtjahre von der Erde',
    notes: ['Ein Schwarzes Loch leuchtet nicht. Man sieht es nur daran, wie es das Licht der Sterne dahinter verbiegt.', 'Der dunkle Fleck ist rund zweieinhalbmal so groß wie der Ereignishorizont – Licht, das ihm zu nahe kommt, fällt hinein.'],
    bgPos: bgToward(262.17, -0.58, 480), mass: 9.6, behindL: 2,
  }),
  () => approachStop({
    id: 'bh-gaia3', title: 'Anflug auf Gaia BH3', sub: 'rund 33 Sonnenmassen · 1.930 Lichtjahre von der Erde',
    notes: ['Das massereichste bekannte stellare Schwarze Loch der Milchstraße.', 'Der helle Ring ist Licht, das einmal fast ganz um das Loch herumgelaufen ist.'],
    bgPos: bgToward(294.83, 14.93, 590), mass: 33, behindL: 75,
  }),
];
