import * as THREE from '../../vendor/three.module.min.js';
import { createNebula, createClusterStars } from '../nebula.js';
import { createCloseStar } from '../closestar.js';
import { createCollision } from '../collision.js';
import { createGalaxy, createBlob } from '../cosmos.js';
import { lookQuat, ease } from '../bodies.js';
import { angstStops } from './angst.js';

const V = THREE.Vector3;
const sph = (az, el, d) => new V(Math.cos(el) * Math.cos(az) * d, Math.sin(el) * d, Math.cos(el) * Math.sin(az) * d);
const curve = (k, a, b, c) => (k < 0.5 ? a + (b - a) * ease(k * 2) : b + (c - b) * ease((k - 0.5) * 2));

// Volumenobjekt mit Kamerabahn (wie die Nebel, aber für Crazy Visuals)
function objectStop({ id, shape, title, sub, notes, duration = 70, path, star, starPulse, spikes, bright = 1, stars = 120, bgPos = new V(40, 10, -30), skyIntensity = 0.12, exposure = 0.7 }) {
  let neb, cl;
  return {
    id, title, sub, notes, duration, bgPos, skyIntensity, exposure,
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      neb = createNebula(shape, { star, starPulse, bright, spikes });
      ctx.group.add(neb.mesh);
      cl = createClusterStars(stars, [1.8, 1.5, 1.8], shape.length * 131);
      ctx.group.add(cl);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1), p = path;
      const cam = sph(p.az0 + (p.az1 - p.az0) * k, p.el0 + (p.el1 - p.el0) * k, curve(k, p.d0, p.dmin, p.d1));
      ctx.camera.position.copy(cam);
      const q = lookQuat(cam, new V(...(p.look || [0, 0, 0])), new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2 * dt));
      ctx.camera.updateMatrixWorld();
      neb.update(ctx.camera, ctx.time, ctx.steps(), ctx.music ? 1 + ctx.music.glow * 1.5 : 1, [ctx.viewW, ctx.viewH]);
      cl.material.uniforms.uPx.value = ctx.px();
      return t > duration;
    },
  };
}
const NP = (az0, az1, el0, el1, d0, dmin, d1, look) => ({ az0, az1, el0, el1, d0, dmin, d1, look });

function hyperspace() {
  return {
    id: 'hyper', title: 'Hyperraum', sub: 'Zwischen den Sternen · künstlerisch', notes: [], duration: 30,
    bgPos: new V(), hideBg: true, warp: 0.6,
    init(ctx) { ctx.camera.position.set(0, 0, 0); },
    update(dt, t, ctx) {
      this.warp = 0.55 + 0.25 * Math.sin(t * 0.6) + (ctx.music ? ctx.music.beat * 0.25 : 0);
      ctx.camera.quaternion.setFromEuler(new THREE.Euler(0, 0, t * 0.08));
      return t > this.duration;
    },
  };
}

function collisionStop({ id, title, sub, notes, duration = 95, colors, rate = 0.3 }) {
  let sim;
  return {
    id, title, sub, notes, duration, bgPos: new V(), hideBg: true, exposure: 0,
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 1000; ctx.camera.updateProjectionMatrix();
      sim = createCollision({ colors });
      ctx.group.add(sim.points);
    },
    update(dt, t, ctx) {
      sim.advance(Math.min(dt, 0.1) * rate * (ctx.music ? 1 + ctx.music.level * 0.5 : 1));
      const k = Math.min(t / duration, 1);
      const c = sim.center();
      const cam = sph(0.6 + k * 1.4, 0.5 - k * 0.2, 5.5 + 1.5 * Math.sin(k * Math.PI) + 2.5 * k).add(c);
      ctx.camera.position.copy(cam);
      const q = lookQuat(cam, c, new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      sim.points.material.uniforms.uPx.value = ctx.px();
      return t > duration;
    },
  };
}

export const crazyStops = [
  () => hyperspace(),
  () => objectStop({
    id: 'pulsar', shape: 'pulsar', title: 'Pulsar', sub: 'Neutronenstern · nur rund 20 km groß · manche drehen sich über 700-mal pro Sekunde',
    notes: ['Ein Teelöffel seiner Materie wöge so viel wie ein Gebirge.'],
    star: [0.8, 0.9, 1.2], starPulse: true, path: NP(0.2, 1.6, 0.4, 0.15, 3.2, 1.3, 2.4),
  }),
  () => objectStop({
    id: 'magnetar', shape: 'magnetar', title: 'Magnetar', sub: 'stärkstes Magnetfeld im Universum · rund eine Billiarde Mal stärker als das der Erde',
    notes: ['Ein Sternbeben auf einem Magnetar setzt in Sekundenbruchteilen mehr Energie frei als die Sonne in Jahrtausenden.'],
    star: [1.0, 0.8, 1.2], path: NP(1.0, 2.4, 0.3, -0.1, 3.0, 1.5, 2.4),
  }),
  () => objectStop({
    id: 'binary', shape: 'binary', title: 'Sternfresser', sub: 'ein Weißer Zwerg saugt einen Roten Riesen aus · künstlerisch',
    notes: ['Sammelt der Zwerg zu viel Masse, kann er als Supernova explodieren.'],
    path: NP(-1.2, 0.2, 0.55, 0.3, 3.0, 1.6, 2.2), stars: 80,
  }),
  () => objectStop({
    id: 'wr140', shape: 'wr140', title: 'WR 140', sub: 'Staubschalen eines Doppelsterns · rund 5.600 Lj entfernt · 2022 vom JWST aufgenommen',
    notes: ['Alle acht Jahre kommen sich die beiden Sterne nahe – und blasen eine neue Staubschale ab.'],
    star: [1.0, 0.95, 0.9], spikes: true, path: NP(1.45, 1.75, 0.15, 0.05, 3.4, 2.0, 2.8), stars: 60,
  }),
  () => collisionStop({
    id: 'collide', title: 'Galaxienkollision', sub: 'zwei Spiralgalaxien im Zeitraffer · Hunderte Millionen Jahre in 90 Sekunden',
    notes: ['Die Sterne selbst stoßen dabei fast nie zusammen – dafür ist zu viel Platz zwischen ihnen.'],
  }),
];

// ---------------------------------------------------------------- Galaktisch
function andromedaApproach() {
  let g;
  return {
    id: 'andromeda', title: 'Andromeda', sub: 'M31 · 2,5 Millionen Lj entfernt · rund eine Billion Sterne',
    notes: ['Das Licht von Andromeda ist losgeflogen, als es noch keine Menschen gab.'],
    duration: 80, bgPos: new V(), hideBg: true, exposure: 0,
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 5000; ctx.camera.updateProjectionMatrix();
      g = createGalaxy({ n: 200000, radius: 23, seed: 5, arms: 2, pitch: 0.18, bright: 1 });
      g.rotation.set(1.25, 0.3, 0.25);
      ctx.group.add(g);
      for (const [x, y, z, r] of [[22, 8, 14, 1.6], [-30, -12, -20, 2.2]]) {
        const b = createBlob({ n: 5000, radius: r, seed: x + 50, color: [1, 0.9, 0.75], bright: 0.8 });
        b.position.set(x, y, z);
        ctx.group.add(b);
      }
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const d = 220 * Math.pow(18 / 220, ease(k));
      const cam = sph(0.4 + k * 0.5, 0.25 + k * 0.15, d);
      ctx.camera.position.copy(cam);
      const q = lookQuat(cam, new V(), new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      g.rotation.y += dt * 0.003;
      ctx.group.traverse((o) => { if (o.isPoints) o.material.uniforms.uPx.value = ctx.px(); });
      return t > this.duration;
    },
  };
}

function milkomeda() {
  let g;
  return {
    id: 'milkomeda', title: 'Milkomeda', sub: 'in rund 5–7 Milliarden Jahren · aus zwei Spiralen wird eine elliptische Riesengalaxie',
    notes: ['Die Sonne wird das vermutlich überstehen – nur ihr Platz am Himmel ändert sich.'],
    duration: 70, bgPos: new V(), hideBg: true, exposure: 0,
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 5000; ctx.camera.updateProjectionMatrix();
      g = createBlob({ n: 160000, radius: 6, seed: 77, color: [1, 0.85, 0.65], bright: 1.0, flat: 0.7 });
      g.material.uniforms.uRef.value = 1e9;
      ctx.group.add(g);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const cam = sph(k * 1.2, 0.3, 45 - 15 * Math.sin(k * Math.PI));
      ctx.camera.position.copy(cam);
      ctx.camera.quaternion.copy(lookQuat(cam, new V(), new V(0, 1, 0)));
      ctx.camera.updateMatrixWorld();
      g.material.uniforms.uPx.value = ctx.px();
      return t > this.duration;
    },
  };
}

export const galacticStops = [
  angstStops[1],
  () => andromedaApproach(),
  () => collisionStop({
    id: 'mw-and', title: 'Milchstraße trifft Andromeda', sub: 'in rund 4,5 Milliarden Jahren · Zeitraffer',
    notes: ['Gezeitenkräfte ziehen lange Arme aus Sternen und Gas aus beiden Galaxien.'],
    colors: [[0.8, 0.85, 1.0], [0.95, 0.9, 1.0]], rate: 0.3,
  }),
  () => milkomeda(),
];
