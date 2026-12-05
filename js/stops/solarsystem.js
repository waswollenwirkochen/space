import * as THREE from '../../vendor/three.module.min.js';
import { createBody, orbitPoint, lookQuat, ease } from '../bodies.js';
import { createCloseStar } from '../closestar.js';
import { planetPos, moonPosFromEarth, raDecToScene, julianDay, AU } from '../astro.js';
import { createMarker } from '../cosmos.js';

// Paket „Sonnensystem – Grand Tour“ (realistisch).
// Einheiten: 1 = 1000 km. Positionen und Beleuchtung gelten für das heutige Datum.

const V = THREE.Vector3;
const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const SPIN_SPEEDUP = 400; // Rotation sichtbar beschleunigt

const BODY = {
  mercury: { r: 2.44, map: 'mercury.jpg', pole: [281.01, 61.42], rot: 1407.6, limb: 0.1 },
  venus: { r: 6.052, map: 'venus.jpg', pole: [272.76, 67.16], rot: -5832.5, atmo: [1, 0.85, 0.6], atmoK: 0.7, limb: 0.3 },
  earth: { r: 6.371, map: 'earth_day.jpg', night: 'earth_night.jpg', clouds: 'earth_clouds.jpg', pole: [0, 90], rot: 23.934, atmo: [0.45, 0.65, 1], atmoK: 1.3 },
  moon: { r: 1.737, map: 'moon.jpg', pole: [270, 66.54], rot: 655.7 },
  mars: { r: 3.39, map: 'mars.jpg', pole: [317.68, 52.89], rot: 24.62, atmo: [1, 0.6, 0.4], atmoK: 0.4 },
  phobos: { r: 0.0113, map: 'moon.jpg', tint: [0.55, 0.5, 0.45], parent: 'mars', orbit: 9.376, period: 0.319 },
  ceres: { r: 0.47, map: 'moon.jpg', tint: [0.62, 0.6, 0.58], rot: 9.07 },
  jupiter: { r: 69.911, map: 'jupiter.jpg', pole: [268.06, 64.5], rot: 9.925, limb: 0.35, atmo: [1, 0.9, 0.8], atmoK: 0.3 },
  io: { r: 1.822, map: 'moon.jpg', tint: [1.25, 1.05, 0.5], parent: 'jupiter', orbit: 421.7, period: 1.769 },
  europa: { r: 1.561, map: 'moon.jpg', tint: [1.15, 1.05, 0.95], parent: 'jupiter', orbit: 671.0, period: 3.551 },
  ganymede: { r: 2.634, map: 'moon.jpg', tint: [0.85, 0.8, 0.75], parent: 'jupiter', orbit: 1070.4, period: 7.155 },
  callisto: { r: 2.41, map: 'moon.jpg', tint: [0.6, 0.55, 0.5], parent: 'jupiter', orbit: 1882.7, period: 16.69 },
  saturn: { r: 58.232, map: 'saturn.jpg', pole: [40.59, 83.54], rot: 10.66, limb: 0.35, ring: [1.24, 2.27, 'saturn_ring.png'], atmo: [1, 0.9, 0.7], atmoK: 0.25 },
  titan: { r: 2.575, tint: [0.95, 0.65, 0.3], atmo: [1, 0.7, 0.35], atmoK: 1.0, parent: 'saturn', orbit: 1221.9, period: 15.945 },
  uranus: { r: 25.362, map: 'uranus.jpg', pole: [257.31, -15.18], rot: -17.24, limb: 0.3, atmo: [0.6, 0.9, 1], atmoK: 0.5 },
  neptune: { r: 24.622, map: 'neptune.jpg', pole: [299.36, 43.46], rot: 16.11, limb: 0.3, atmo: [0.4, 0.6, 1], atmoK: 0.6 },
  triton: { r: 1.353, map: 'moon.jpg', tint: [1.0, 0.92, 0.9], parent: 'neptune', orbit: 354.8, period: -5.877 },
  pluto: { r: 1.188, map: 'moon.jpg', tint: [1.05, 0.88, 0.7], pole: [132.99, -6.16], rot: -153.3 },
  charon: { r: 0.606, map: 'moon.jpg', tint: [0.7, 0.68, 0.66], parent: 'pluto', orbit: 19.6, period: 6.387 },
};
const SUN_R = 696;

function poleOf(name) {
  const b = BODY[name];
  const p = b.pole || (b.parent && BODY[b.parent].pole) || [270, 66.56];
  return raDecToScene(p[0], p[1]);
}

// heliozentrische Position eines Körpers
function helio(name, jd) {
  if (name === 'moon') return planetPos('earth', jd).add(moonPosFromEarth(jd));
  const b = BODY[name];
  if (b.parent) {
    const P = helio(b.parent, jd);
    const pole = poleOf(b.parent);
    const e1 = new V(1, 0, 0).cross(pole).normalize();
    const e2 = new V().crossVectors(pole, e1);
    const th = (2 * Math.PI * jd) / b.period + b.orbit;
    return P.addScaledVector(e1, Math.cos(th) * b.orbit).addScaledVector(e2, Math.sin(th) * b.orbit);
  }
  return planetPos(name, jd);
}

function makeBody(name) {
  const b = BODY[name];
  return createBody({
    radius: b.r, map: b.map || null, night: b.night || null, clouds: b.clouds || null,
    tint: b.tint || [1, 1, 1], atmo: b.atmo || null, atmoK: b.atmoK || 0, limb: b.limb ?? 0.12,
    pole: poleOf(name), ring: b.ring || null, segments: b.r > 1 ? 128 : 48,
  });
}

// Grundgerüst einer Station im Sonnensystem
export function systemStop({ focus, also = [], title, sub, notes = [], duration = 60, path, exposure = 0.55, special = null, liveSun = false, marker = null, id = null, extra = null }) {
  const jd = julianDay();
  let bodies = [], sun, origin, sunRel, mark = null;
  const camPos = new V(), tmp = new V(), tangent = new V();

  return {
    id: id || `sol-${focus}`,
    title, sub, notes, duration,
    bgPos: new V(0, 0, 0), // Sternhimmel von der Sonne aus
    exposure,

    init(ctx) {
      origin = focus === 'sun' ? new V() : helio(focus, jd);
      sunRel = origin.clone().negate();
      const names = focus === 'sun' ? also : [focus, ...also];
      for (const n of names) {
        const body = makeBody(n);
        body.name = n;
        body.group.position.copy(helio(n, jd).sub(origin));
        body.setSun(sunRel.clone().sub(body.group.position));
        body.update();
        ctx.group.add(body.group);
        bodies.push(body);
      }
      sun = createCloseStar();
      ctx.group.add(sun.mesh);
      const R = focus === 'sun' ? SUN_R : BODY[focus].r;
      ctx.camera.near = Math.max(R * 0.005, 0.002);
      ctx.camera.far = 2e5;
      ctx.camera.updateProjectionMatrix();
      if (marker) { mark = createMarker(); ctx.group.add(mark.mesh); }
      if (extra) this.extraTick = extra(ctx, bodies, origin, sunRel);
      ctx.starUniforms.uHideA.value = 0; // Sonne im Sternkatalog ausblenden
      ctx.starUniforms.uHideFadeA.value = 0;
      this.R = R;
    },

    update(dt, t, ctx) {
      const R = this.R;
      const k = Math.min(t / duration, 1);
      const focusBody = bodies[0];
      const pole = focus === 'sun' ? new V(0, 1, 0) : focusBody.pole;
      const sunDir = sunRel.clone().normalize();
      let target, upOverride = null;
      if (special) {
        target = special(k, t, { camPos, R, pole, sunDir, bodies, origin, sunRel, jd });
        if (target && target.target) { upOverride = target.up; target = target.target; }
      } else {
        const p = path;
        const d = k < 0.5 ? p.d0 + (p.dmin - p.d0) * ease(k * 2) : p.dmin + (p.d1 - p.dmin) * ease((k - 0.5) * 2);
        const az = p.az0 + (p.az1 - p.az0) * k;
        const el = p.el0 + (p.el1 - p.el0) * k;
        orbitPoint(new V(), R, pole, sunDir, az, el, d, camPos);
        orbitPoint(new V(), R, pole, sunDir, az + 0.01, el, d, tangent).sub(camPos).normalize();
        target = tangent.clone().multiplyScalar(R * (p.lead ?? 0.45));
      }
      ctx.camera.position.copy(camPos);
      const up = upOverride || (Math.abs(pole.dot(target.clone().sub(camPos).normalize())) > 0.95 ? new V(0, 1, 0) : pole);
      const q = lookQuat(camPos, target, up);
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2.5 * dt));
      ctx.camera.updateMatrixWorld();

      this.extraTick?.(dt, t, ctx);
      // Körper drehen
      const hours = jd * 24 + (t * SPIN_SPEEDUP) / 3600;
      for (const b of bodies) {
        const rot = BODY[b.name].rot;
        if (rot) b.setSpin((2 * Math.PI * hours) / rot);
        if (b.name === 'earth') b.setCloudShift(t * 0.0006);
        b.update();
      }

      if (mark) mark.update(ctx.camera, 26, marker(k));
      // Sonne (immer sichtbar, Blendung des Sternhimmels)
      tmp.copy(sunRel).sub(camPos);
      sun.update(tmp, SUN_R, [1, 0.96, 0.88], ctx.camera, ctx.viewH, ctx.time, 3.3, 1);
      const dS = tmp.length();
      const app = SUN_R / dS;
      const inView = THREE.MathUtils.smoothstep(tmp.dot(ctx.camera.getWorldDirection(new V())) / dS, -0.1, 0.7);
      this.exposure = exposure / (1 + Math.pow(app * 250, 1.5) * inView);

      const dist = focus === 'sun' ? camPos.length() - SUN_R : camPos.distanceTo(bodies[0].group.position) - R;
      if (liveSun) ctx.hud.live(`Entfernung zur Sonne ${nf1.format(dS / AU)} AE · Licht braucht ${nf1.format(dS * 1000 / 299792 / 3600)} Stunden`);
      else ctx.hud.live(`Abstand zur Oberfläche ${formatKm(dist)}`);
      return t > duration;
    },

    dispose(ctx) {
      ctx.starUniforms.uHideA.value = -1;
      ctx.starUniforms.uHideFadeA.value = 1;
    },
  };
}

function formatKm(units) {
  const km = units * 1000;
  if (km > 1e6) return `${nf1.format(km / 1e6)} Mio. km`;
  return `${nf.format(km)} km`;
}

function auOf(name) {
  return nf1.format(helio(name, julianDay()).length() / AU);
}

const P = (az0, az1, el0, el1, d0, dmin, d1, lead) => ({ az0, az1, el0, el1, d0, dmin, d1, lead });

export const solarStops = [
  () => systemStop({
    focus: 'sun', title: 'Sonne', sub: 'Durchmesser 1,39 Mio. km · Oberfläche rund 5.500 °C',
    notes: ['Das Licht dieser Oberfläche braucht gut 8 Minuten bis zur Erde.', 'Die Sonne vereint 99,8 % der Masse des Sonnensystems.'],
    duration: 55,
    special(k, t, c) {
      const a = -0.6 + k * 1.4;
      const d = (9 - 4 * Math.sin(k * Math.PI)) * c.R;
      c.camPos.set(Math.cos(a) * d, 0.25 * d, Math.sin(a) * d);
      return new V(Math.cos(a + 1.2) * c.R * 0.8, 0, Math.sin(a + 1.2) * c.R * 0.8);
    },
  }),
  () => systemStop({
    focus: 'mercury', title: 'Merkur', sub: `Durchmesser 4.879 km · ${auOf('mercury')} AE von der Sonne`,
    notes: ['Ein Tag auf Merkur – Sonnenaufgang bis Sonnenaufgang – dauert 176 Erdtage.'],
    path: P(-2.0, -0.5, 0.2, 0.05, 6, 2.2, 4),
  }),
  () => systemStop({
    focus: 'venus', title: 'Venus', sub: `Durchmesser 12.104 km · ${auOf('venus')} AE von der Sonne`,
    notes: ['Unter den Wolken herrschen rund 465 °C – heißer als auf Merkur.'],
    path: P(-1.8, -0.3, 0.15, 0.1, 6, 2.3, 4),
  }),
  () => systemStop({
    focus: 'earth', also: ['moon'], title: 'Erde', sub: `Durchmesser 12.742 km · ${auOf('earth')} AE von der Sonne`,
    notes: ['Alles, was je ein Mensch erlebt hat, geschah auf dieser Kugel.', 'Die Lichter auf der Nachtseite sind Städte.'],
    duration: 75, path: P(-2.3, -0.4, 0.3, 0.12, 5, 1.9, 3.5),
  }),
  () => systemStop({
    focus: 'moon', also: ['earth'], title: 'Mond', sub: 'Durchmesser 3.474 km · 384.400 km von der Erde',
    notes: ['Der Mond entfernt sich jedes Jahr etwa 3,8 cm von der Erde.'],
    duration: 60,
    special(k, t, c) {
      // Erdaufgang: tief über der Mondoberfläche, die Erde steigt über den Horizont
      const earth = c.bodies[1].group.position;
      const e = earth.clone().normalize();
      const side = new V().crossVectors(e, c.pole).normalize();
      const u = new V().crossVectors(side, e).normalize();
      const phi = -0.33 + k * 0.42;
      const radial = u.clone().multiplyScalar(Math.cos(phi)).addScaledVector(e, Math.sin(phi)).normalize()
        .applyAxisAngle(e, (k - 0.5) * 0.4);
      c.camPos.copy(radial).multiplyScalar(c.R * 1.12);
      const look = earth.clone().sub(c.camPos).normalize();
      return c.camPos.clone().add(look.multiplyScalar(c.R * 10)).addScaledVector(radial, -c.R * 0.9);
    },
  }),
  () => systemStop({
    focus: 'mars', also: ['phobos'], title: 'Mars', sub: `Durchmesser 6.779 km · ${auOf('mars')} AE von der Sonne`,
    notes: ['Olympus Mons ist rund zweieinhalbmal so hoch wie der Mount Everest.'],
    path: P(-1.9, -0.2, 0.25, 0.05, 6, 2.1, 4),
  }),
  () => systemStop({
    focus: 'ceres', title: 'Ceres im Asteroidengürtel', sub: `Durchmesser 940 km · ${auOf('ceres')} AE von der Sonne`,
    notes: ['Zwischen zwei Asteroiden liegen meist Hunderttausende Kilometer – der Gürtel ist fast leer.'],
    duration: 45, path: P(-1.5, 0.0, 0.2, 0.1, 7, 2.5, 5),
  }),
  () => systemStop({
    focus: 'jupiter', also: ['io', 'europa', 'ganymede', 'callisto'], title: 'Jupiter',
    sub: `Durchmesser 139.820 km · ${auOf('jupiter')} AE von der Sonne`,
    notes: ['In Jupiter passt die Erde rund 1.300-mal.', 'Der Große Rote Fleck ist ein Sturm, größer als die Erde.'],
    duration: 75, path: P(-1.9, -0.3, 0.2, 0.08, 9, 2.4, 6),
  }),
  () => systemStop({
    focus: 'saturn', also: ['titan'], title: 'Saturn', sub: `Durchmesser 116.460 km · ${auOf('saturn')} AE von der Sonne`,
    notes: ['Die Ringe sind über 270.000 km breit, aber oft nur etwa zehn Meter dick.'],
    duration: 80, path: P(-2.2, -0.2, 0.42, 0.18, 9, 3.0, 6, 0.6),
  }),
  () => systemStop({
    focus: 'uranus', title: 'Uranus', sub: `Durchmesser 50.724 km · ${auOf('uranus')} AE von der Sonne`,
    notes: ['Uranus rollt auf der Seite um die Sonne – seine Achse ist um 98° gekippt.'],
    path: P(-1.6, -0.1, 0.2, 0.1, 6, 2.3, 4),
  }),
  () => systemStop({
    focus: 'neptune', also: ['triton'], title: 'Neptun', sub: `Durchmesser 49.244 km · ${auOf('neptune')} AE von der Sonne`,
    notes: ['Auf Neptun wehen die schnellsten Winde des Sonnensystems – über 2.000 km/h.'],
    path: P(-1.8, -0.2, 0.2, 0.1, 6, 2.3, 4),
  }),
  () => systemStop({
    focus: 'pluto', also: ['charon'], title: 'Pluto & Charon', sub: `Durchmesser 2.377 km · ${auOf('pluto')} AE von der Sonne`,
    notes: ['Das Sonnenlicht ist bis hierher rund fünfeinhalb Stunden unterwegs.'],
    duration: 50, path: P(-1.7, -0.2, 0.25, 0.1, 8, 2.6, 5),
  }),
  () => systemStop({
    focus: 'neptune', title: 'Blick zurück', sub: 'Die Sonne aus rund 45 AE Entfernung',
    notes: ['Von hier ist die Erde kleiner als ein Pixel.', 'Voyager 1 war 13 Jahre unterwegs, um so weit zu kommen.'],
    duration: 50, exposure: 1, liveSun: true,
    special(k, t, c) {
      // weit draußen, hinter Neptun, Blick zurück zur Sonne
      const out = c.origin.clone().normalize();
      c.camPos.copy(out).multiplyScalar(15 * AU).add(new V(0, 2 * AU, 0));
      const toSun = c.sunRel.clone().sub(c.camPos).normalize();
      const side = new V().crossVectors(toSun, new V(0, 1, 0)).normalize();
      return c.camPos.clone().add(toSun).addScaledVector(side, 0.25 - k * 0.3);
    },
  }),
];
