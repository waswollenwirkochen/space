import * as THREE from '../../vendor/three.module.min.js';
import { createBody, orbitPoint, lookQuat, ease } from '../bodies.js';
import { createCloseStar } from '../closestar.js';
import { raDecToScene, AU } from '../astro.js';
import { bvToRGB } from '../color.js';

// Paket „Exoplaneten“: nur bestätigte Planeten. Bahnen und Größen aus den
// Messdaten, das Aussehen ist daraus abgeleitet (Temperatur, Größe, Dichte).
// Einheiten: 1 = 1000 km.

const V = THREE.Vector3;
const RSUN = 696, REARTH = 6.371, RJUP = 69.911;

function nearestStar(stars, pos, maxPc = 0.3) {
  const d = stars.data;
  let best = -1, bd = maxPc * maxPc;
  for (let i = 0; i < stars.n; i++) {
    const dx = d[i * 5] - pos.x, dy = d[i * 5 + 1] - pos.y, dz = d[i * 5 + 2] - pos.z;
    const q = dx * dx + dy * dy + dz * dz;
    if (q < bd) { bd = q; best = i; }
  }
  return best;
}

function exoStop({ title, sub, notes, ra, dec, pc, star, planets, focus = 0, path, duration = 70 }) {
  let bodies = [], sun, hidden = -1;
  const camPos = new V(), tangent = new V(), tmp = new V();
  const starRgb = bvToRGB(star.bv, 0.9);
  const starR = star.r * RSUN;
  return {
    id: 'exo', title, sub, notes, duration,
    bgPos: raDecToScene(ra, dec, pc),
    exposure: 0.55,
    init(ctx) {
      // Bahnebene leicht geneigt, Planeten auf Kreisbahnen um den Stern (Ursprung = Fokusplanet)
      const pole = new V(0.15, 1, 0.1).normalize();
      const e1 = new V(1, 0, 0).cross(pole).normalize();
      const e2 = new V().crossVectors(pole, e1);
      const abs = planets.map((p, i) => {
        const ph = p.phase ?? (i * 2.39 + 0.7);
        return new V().addScaledVector(e1, Math.cos(ph) * p.a * AU).addScaledVector(e2, Math.sin(ph) * p.a * AU);
      });
      const origin = abs[focus].clone();
      this.starRel = origin.clone().negate();
      planets.forEach((p, i) => {
        const r = p.r * (p.unit === 'jup' ? RJUP : REARTH);
        const b = createBody({ radius: r, proc: p.proc, atmo: p.atmo || null, atmoK: p.atmoK || 0, limb: p.proc.type === 'gas' ? 0.35 : 0.12, pole, segments: 96 });
        b.group.position.copy(abs[i]).sub(origin);
        b.setSun(this.starRel.clone().sub(b.group.position));
        b.update();
        ctx.group.add(b.group);
        bodies.push(b);
      });
      sun = createCloseStar();
      ctx.group.add(sun.mesh);
      this.R = bodies[focus].radius;
      ctx.camera.near = this.R * 0.01; ctx.camera.far = 2e5; ctx.camera.updateProjectionMatrix();
      hidden = nearestStar(ctx.stars, this.bgPos);
      if (hidden >= 0) { ctx.starUniforms.uHideB.value = hidden; ctx.starUniforms.uHideFadeB.value = 0; }
      this.pole = pole;
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1);
      const R = this.R, p = path;
      const sunDir = this.starRel.clone().normalize();
      const d = k < 0.5 ? p.d0 + (p.dmin - p.d0) * ease(k * 2) : p.dmin + (p.d1 - p.dmin) * ease((k - 0.5) * 2);
      const az = p.az0 + (p.az1 - p.az0) * k, el = p.el0 + (p.el1 - p.el0) * k;
      orbitPoint(new V(), R, this.pole, sunDir, az, el, d, camPos);
      orbitPoint(new V(), R, this.pole, sunDir, az + 0.01, el, d, tangent).sub(camPos).normalize();
      ctx.camera.position.copy(camPos);
      const q = lookQuat(camPos, tangent.multiplyScalar(R * (p.lead ?? 0.5)), this.pole);
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2.5 * dt));
      ctx.camera.updateMatrixWorld();
      bodies.forEach((b, i) => { b.setSpin(t * 0.05 + i); b.update(); });
      tmp.copy(this.starRel).sub(camPos);
      sun.update(tmp, starR, starRgb, ctx.camera, ctx.viewH, ctx.time, 7.7, 1);
      const dS = tmp.length();
      const inView = THREE.MathUtils.smoothstep(tmp.dot(ctx.camera.getWorldDirection(new V())) / dS, -0.1, 0.7);
      this.exposure = 0.55 / (1 + Math.pow((starR / dS) * 250, 1.5) * inView);
      ctx.hud.live(`Abstand zum Stern ${(dS / AU).toLocaleString('de-DE', { maximumFractionDigits: 3 })} AE`);
      return t > duration;
    },
    dispose(ctx) {
      ctx.starUniforms.uHideB.value = -1;
      ctx.starUniforms.uHideFadeB.value = 1;
    },
  };
}

const P = (az0, az1, el0, el1, d0, dmin, d1, lead) => ({ az0, az1, el0, el1, d0, dmin, d1, lead });
const rock = (c1, c2, c3, seed = 1) => ({ type: 'rock', c1, c2, c3, seed });

export const exoStops = [
  () => exoStop({
    title: 'Proxima Centauri b', sub: '4,2 Lj · etwa so schwer wie die Erde · ein Jahr dauert 11,2 Tage',
    notes: ['Der nächste bekannte Exoplanet. Ob er eine Atmosphäre hat, weiß niemand.', 'Das Aussehen ist aus den Messdaten abgeleitet – Fotos gibt es nicht.'],
    ra: 217.43, dec: -62.68, pc: 1.30, star: { r: 0.154, bv: 1.82 },
    planets: [{ r: 1.07, a: 0.0485, proc: rock([0.42, 0.28, 0.22], [0.68, 0.52, 0.42], [0.92, 0.92, 0.96], 3) }],
    path: P(-2.1, -0.4, 0.25, 0.1, 6, 2.2, 4),
  }),
  () => exoStop({
    title: 'TRAPPIST-1', sub: '40 Lj · sieben erdgroße Planeten um einen kühlen Zwergstern',
    notes: ['Alle sieben Bahnen würden locker in die Bahn des Merkur passen.', 'Von einem Planeten aus sähe man die anderen größer als unseren Mond.'],
    ra: 346.62, dec: -5.04, pc: 12.43, star: { r: 0.119, bv: 2.0 }, focus: 3, duration: 85,
    planets: [
      { r: 1.116, a: 0.01154, proc: rock([0.45, 0.3, 0.25], [0.6, 0.42, 0.32], [0.6, 0.42, 0.32], 1) },
      { r: 1.097, a: 0.01580, proc: rock([0.5, 0.38, 0.3], [0.65, 0.5, 0.4], [0.7, 0.6, 0.5], 2) },
      { r: 0.788, a: 0.02227, proc: rock([0.45, 0.4, 0.38], [0.6, 0.55, 0.5], [0.85, 0.85, 0.9], 3) },
      { r: 0.920, a: 0.02925, proc: rock([0.35, 0.35, 0.4], [0.55, 0.5, 0.48], [0.92, 0.94, 0.98], 4), phase: 0.9 },
      { r: 1.045, a: 0.03849, proc: rock([0.6, 0.62, 0.66], [0.8, 0.82, 0.86], [0.95, 0.96, 1.0], 5), phase: 1.25 },
      { r: 1.129, a: 0.04683, proc: rock([0.65, 0.7, 0.75], [0.85, 0.88, 0.92], [0.97, 0.98, 1.0], 6), phase: 0.55 },
      { r: 0.755, a: 0.06189, proc: rock([0.7, 0.72, 0.78], [0.88, 0.9, 0.95], [0.97, 0.98, 1.0], 7), phase: 1.6 },
    ],
    path: P(-2.4, -0.6, 0.12, 0.05, 7, 2.6, 5, 1.2),
  }),
  () => exoStop({
    title: '55 Cancri e', sub: '41 Lj · ein Umlauf dauert nur 18 Stunden · die Oberfläche ist vermutlich geschmolzen',
    notes: ['Auf der Tagseite ist es vermutlich weit über 2.000 °C heiß.'],
    ra: 133.15, dec: 28.33, pc: 12.59, star: { r: 0.94, bv: 0.87 },
    planets: [{ r: 1.88, a: 0.01544, proc: { type: 'lava', c1: [0.12, 0.08, 0.07], c2: [0.3, 0.2, 0.16], c3: [1.0, 0.45, 0.1], seed: 2 } }],
    path: P(-2.6, -1.0, 0.2, 0.05, 6, 2.0, 4),
  }),
  () => exoStop({
    title: 'HD 189733 b', sub: '64 Lj · tiefblauer Gasriese · Umlauf in 2,2 Tagen',
    notes: ['Hier regnet es vermutlich Glas – seitwärts, bei Winden von rund 8.700 km/h.'],
    ra: 300.18, dec: 22.71, pc: 19.8, star: { r: 0.75, bv: 0.93 },
    planets: [{ r: 1.14, unit: 'jup', a: 0.031, proc: { type: 'gas', c1: [0.12, 0.26, 0.68], c2: [0.22, 0.42, 0.88], c3: [0.6, 0.75, 1.0], seed: 4 }, atmo: [0.4, 0.6, 1], atmoK: 0.8 }],
    path: P(-1.9, -0.3, 0.2, 0.08, 5, 2.1, 3.5),
  }),
  () => exoStop({
    title: '51 Pegasi b', sub: '50 Lj · 1995 als erster Planet um einen sonnenähnlichen Stern entdeckt',
    notes: ['Ein „heißer Jupiter“: halb so schwer wie Jupiter, aber näher am Stern als Merkur an der Sonne.', 'Für diese Entdeckung gab es 2019 den Physik-Nobelpreis.'],
    ra: 344.37, dec: 20.77, pc: 15.5, star: { r: 1.15, bv: 0.67 },
    planets: [{ r: 1.2, unit: 'jup', a: 0.0527, proc: { type: 'gas', c1: [0.45, 0.28, 0.18], c2: [0.7, 0.5, 0.32], c3: [1.0, 0.7, 0.45], seed: 8 }, atmo: [1, 0.6, 0.35], atmoK: 0.5 }],
    path: P(-2.0, -0.4, 0.25, 0.1, 5, 2.2, 3.5),
  }),
];
