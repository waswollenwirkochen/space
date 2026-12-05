import * as THREE from '../../vendor/three.module.min.js';
import { systemStop } from './solarsystem.js';
import { createGalaxy, createBlob, createCosmicWeb, createMarker } from '../cosmos.js';
import { lookQuat, ease } from '../bodies.js';

// Paket „Existenzielle Angst“: immer weiter hinaus – und dann das Ende der Sterne.

const V = THREE.Vector3;
const lerpLog = (a, b, k) => a * Math.pow(b / a, k);
const fade = (k, a, b) => THREE.MathUtils.smoothstep(k, a, b);

function cosmicStop({ id, title, sub, notes, duration, build, path, bgPos = new V(), live }) {
  let parts, marker;
  return {
    id, title, sub, notes, duration, bgPos, exposure: 0, skyIntensity: 0,
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 1e7; ctx.camera.updateProjectionMatrix();
      parts = build(ctx);
      marker = createMarker();
      marker.mesh.position.copy(parts.here || new V());
      ctx.group.add(marker.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1);
      const r = path(k, t, parts, this);
      ctx.camera.position.copy(r.pos);
      const q = lookQuat(r.pos, r.look, r.up || new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      marker.update(ctx.camera, 22, r.marker ?? 0);
      for (const p of parts.points || []) p.material.uniforms.uPx.value = ctx.px();
      parts.tick?.(dt, t, k);
      if (live) ctx.hud.live(live(k));
      return t > duration;
    },
  };
}

const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

export const angstStops = [
  // 1 · Die Erde wird zum Punkt
  () => systemStop({
    id: 'angst-earth', focus: 'earth', also: ['moon'], title: 'Du bist hier', sub: 'Erde · einer von acht Planeten um einen gewöhnlichen Stern',
    notes: ['Alles, was du je gekannt hast, liegt in diesem Punkt.', 'Und das ist erst der Anfang.'],
    duration: 70, exposure: 0.8, marker: (k) => fade(k, 0.35, 0.5),
    special(k, t, c) {
      const d = lerpLog(2.6, 6e5, ease(Math.min(k * 1.15, 1)));
      const side = new V().crossVectors(c.pole, c.sunDir).normalize();
      const dir = side.multiplyScalar(-0.85).addScaledVector(c.sunDir, -0.35).addScaledVector(c.pole, 0.35).normalize();
      c.camPos.copy(dir).multiplyScalar(c.R * d);
      return new V();
    },
  }),

  // 2 · Die Milchstraße von außen (Einheit: kpc)
  () => {
    const sun = new V(8.2, 0.02, 0).applyAxisAngle(new V(0, 1, 0), 0.4);
    const st = cosmicStop({
      id: 'angst-mw', title: 'Die Milchstraße', sub: 'rund 100.000 Lj Durchmesser · 100 bis 400 Milliarden Sterne',
      notes: ['Die Sonne braucht etwa 230 Millionen Jahre für eine Runde um das Zentrum.', 'Jeder Lichtpunkt hier steht für Millionen Sterne.'],
      duration: 75,
      build(ctx) {
        const g = createGalaxy({ n: 170000, radius: 15, arms: 2, seed: 11, bright: 0.9 });
        g.rotation.y = 0;
        ctx.group.add(g);
        return { points: [g], here: sun, g, tick(dt) { g.rotation.y -= dt * 0.004; this.here.copy(sun).applyAxisAngle(new V(0, 1, 0), g.rotation.y); } };
      },
      path(k, t, p, self) {
        const a = p.here.clone().add(new V(0, 0.15, 0)).addScaledVector(p.here.clone().normalize(), 1.2);
        const b = new V(Math.cos(1.2 + k * 0.6) * 28, 34, Math.sin(1.2 + k * 0.6) * 28);
        const kk = ease(Math.min(k * 1.25, 1));
        const pos = a.clone().lerp(b, kk * kk).add(new V(0, lerpLog(0.01, 1, kk) * 0, 0));
        self.exposure = 1 - fade(k, 0.03, 0.3);
        self.skyIntensity = 0.11 * (1 - fade(k, 0.03, 0.3));
        p.g.material.uniforms.uBright.value = 0.15 + 0.85 * fade(k, 0.02, 0.3);
        const look = new V(0, 0, 0).lerp(p.here, 0.5 * (1 - kk));
        return { pos, look, marker: fade(k, 0.35, 0.5) };
      },
      live: (k) => 'Die Sonne liegt rund 26.000 Lj vom Zentrum entfernt',
    });
    st.bgPos = new V(0, 0, 0);
    return st;
  },

  // 3 · Die Lokale Gruppe (Einheit: kpc)
  () => cosmicStop({
    id: 'angst-lg', title: 'Die Lokale Gruppe', sub: 'über 80 Galaxien · rund 10 Millionen Lj',
    notes: ['Andromeda rast auf uns zu – in etwa 4 bis 5 Milliarden Jahren stoßen die Galaxien zusammen.'],
    duration: 75,
    build(ctx) {
      const pts = [];
      const mw = createGalaxy({ n: 60000, radius: 15, seed: 11, bright: 1.1 });
      const and = createGalaxy({ n: 90000, radius: 23, seed: 5, bright: 1.1, arms: 2, pitch: 0.18 });
      and.position.set(620, 160, -400); and.rotation.set(1.2, 0.4, 0.3);
      const m33 = createGalaxy({ n: 22000, radius: 9, seed: 8, bright: 1.0, bar: false });
      m33.position.set(760, 40, -260); m33.rotation.set(0.6, 1.0, 0.2);
      pts.push(mw, and, m33);
      const R = (() => { let s = 99; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
      const blob = (x, y, z, r, n, seed) => { const b = createBlob({ n, radius: r, seed }); b.position.set(x, y, z); pts.push(b); };
      blob(-1, -40, -27, 2.5, 4000, 1); blob(15, -45, -45, 1.4, 2000, 2);
      for (let i = 0; i < 18; i++) {
        const host = i % 2 ? and.position : new V();
        blob(host.x + (R() * 2 - 1) * 260, host.y + (R() * 2 - 1) * 200, host.z + (R() * 2 - 1) * 260, 1 + R() * 2.5, 800 + Math.floor(R() * 1500), 10 + i);
      }
      pts.forEach((p) => ctx.group.add(p));
      return { points: pts };
    },
    path(k) {
      const d = lerpLog(70, 2300, ease(k));
      const a = 2.0 + k * 0.5;
      return { pos: new V(Math.cos(a) * d, d * 0.45, Math.sin(a) * d), look: new V(310 * ease(k), 80 * ease(k), -200 * ease(k)), marker: fade(k, 0.2, 0.35) };
    },
    live: (k) => `Abstand ${nf.format(lerpLog(70, 2300, ease(k)) * 3262 / 1e3)} Tausend Lj`,
  }),

  // 4 · Das kosmische Netz (Einheit: Mpc)
  () => cosmicStop({
    id: 'angst-web', title: 'Das kosmische Netz', sub: 'Galaxienhaufen, verbunden durch Filamente aus Galaxien',
    notes: ['Jeder Punkt ist eine ganze Galaxie.', 'Im beobachtbaren Universum gibt es Hunderte Milliarden Galaxien.'],
    duration: 80,
    build(ctx) {
      const w = createCosmicWeb({ n: 110000, extent: 260, nodes: 80, seed: 3 });
      ctx.group.add(w);
      return { points: [w], here: new V(0, 0, 0), w, tick(dt) { w.rotation.y += dt * 0.006; } };
    },
    path(k) {
      const d = lerpLog(25, 900, ease(k));
      const a = 0.4 + k * 0.9;
      return { pos: new V(Math.cos(a) * d, d * 0.3, Math.sin(a) * d), look: new V(), marker: 1 - fade(k, 0.25, 0.45) };
    },
    live: (k) => `Blickfeld rund ${nf.format(lerpLog(25, 900, ease(k)) * 3.262)} Mio. Lj`,
  }),

  // 5 · Die Bootes-Leere (Einheit: Mpc)
  () => cosmicStop({
    id: 'angst-void', title: 'Die Bootes-Leere', sub: 'rund 330 Millionen Lj Durchmesser · fast nichts',
    notes: ['Wäre die Milchstraße hier, hätten wir erst in den 1960er-Jahren von anderen Galaxien erfahren.', 'Hier gibt es kaum etwas. Nur Dunkelheit.'],
    duration: 85,
    build(ctx) {
      const w = createCosmicWeb({ n: 140000, extent: 320, nodes: 90, seed: 9, hole: 50 });
      w.material.uniforms.uBright.value = 0.7;
      ctx.group.add(w);
      return { points: [w] };
    },
    path(k, t) {
      const pos = new V(Math.sin(t * 0.01) * 3, 0, Math.cos(t * 0.01) * 3);
      const a = t * 0.02;
      return { pos, look: new V(Math.cos(a) * 100, Math.sin(t * 0.008) * 20, Math.sin(a) * 100), marker: 0 };
    },
  }),

  // 6 · Das Ende der Sterne
  () => {
    let q0;
    return {
      id: 'angst-end', title: 'Das Ende der Sterne', sub: 'in rund 100 Billionen Jahren',
      notes: ['Dann entstehen keine neuen Sterne mehr. Die letzten verglimmen.', 'Genieße die Sterne, solange sie da sind.'],
      duration: 90, bgPos: new V(0, 0, 0), exposure: 1, skyIntensity: 0.11, die: 0,
      init(ctx) {
        ctx.camera.near = 0.001; ctx.camera.far = 10; ctx.camera.updateProjectionMatrix();
        ctx.camera.position.set(0, 0, 0);
        q0 = lookQuat(new V(), new V(1, 0.1, 0.2), new V(0, 1, 0));
      },
      update(dt, t, ctx) {
        const k = Math.min(t / this.duration, 1);
        ctx.camera.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t * 0.01, 0)));
        ctx.camera.updateMatrixWorld();
        const d = fade(k, 0.08, 0.8);
        this.die = d;
        this.skyIntensity = 0.11 * (1 - d);
        this.skyExposure = 1 - d;
        return t > this.duration;
      },
    };
  },
];
