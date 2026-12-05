import * as THREE from '../../vendor/three.module.min.js';
import { createNebula, createClusterStars } from '../nebula.js';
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

// ---------------------------------------------------------------- Nebel
function nebulaStop({ shape, title, sub, notes, ra, dec, pc, bgPos = null, duration = 75, path, star, starPulse, bright = 1, stars = 260, spread = [1.6, 1.4, 1.6], starColors, rotate = [0, 0, 0], skyIntensity, exposure = 0.6, extraStars = null, spikes = false, id = null }) {
  let neb, cluster;
  const cam = new V();
  return {
    id: id || `neb-${shape}`, title, sub, notes, duration,
    bgPos: bgPos || bgToward(ra, dec, pc),
    exposure, skyIntensity,
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      if (extraStars) {
        const ex = createClusterStars(extraStars.count, extraStars.spread, 4242, extraStars.colors);
        ex.material.uniforms.uPx.value = ctx.px();
        ctx.group.add(ex);
      }
      neb = createNebula(shape, { star, starPulse, bright, spikes });
      neb.mesh.rotation.set(...rotate);
      ctx.group.add(neb.mesh);
      cluster = createClusterStars(stars, spread, shape.length * 977, starColors);
      cluster.material.uniforms.uPx.value = ctx.px();
      ctx.group.add(cluster);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1);
      const p = path;
      sph(p.az0 + (p.az1 - p.az0) * k, p.el0 + (p.el1 - p.el0) * k, curve(k, p.d0, p.dmin, p.d1), cam);
      ctx.camera.position.copy(cam);
      const target = new V(...(p.look || [0, 0, 0]));
      const q = lookQuat(cam, target, new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2 * dt));
      ctx.camera.updateMatrixWorld();
      neb.update(ctx.camera, ctx.time, ctx.steps(), ctx.music ? 1 + ctx.music.glow : 1, [ctx.viewW, ctx.viewH]);
      cluster.material.uniforms.uPx.value = ctx.px();
      return t > duration;
    },
  };
}

const NP = (az0, az1, el0, el1, d0, dmin, d1, look) => ({ az0, az1, el0, el1, d0, dmin, d1, look });

export const iconStops = [
  () => nebulaStop({
    shape: 'pillars', title: 'Säulen der Schöpfung', sub: 'Adlernebel (M16) · rund 5.700 Lj entfernt · die Säulen sind etwa 4–5 Lj hoch',
    notes: ['Das Licht, das du hier siehst, ist vor rund 5.700 Jahren losgeflogen.', 'Farben und Größen sind künstlerisch verstärkt.'],
    ra: 274.7, dec: -13.8, pc: 1750, duration: 85,
    path: NP(1.25, 1.95, 0.05, 0.25, 3.6, 1.35, 2.4, [0, -0.15, 0]),
    starColors: [[0.75, 0.85, 1], [1, 0.95, 0.9]],
  }),
  () => nebulaStop({
    shape: 'crab', title: 'Krebsnebel', sub: 'M1 · Überrest der Supernova von 1054 · rund 6.500 Lj entfernt',
    notes: ['Chinesische Astronomen sahen die Explosion 1054 sogar am Taghimmel.', 'Der Pulsar im Zentrum dreht sich rund 30-mal pro Sekunde.'],
    ra: 83.63, dec: 22.01, pc: 2000, duration: 75,
    star: [0.7, 0.85, 1.2], starPulse: true,
    path: NP(0.3, 1.5, 0.35, 0.1, 3.4, 1.5, 2.6),
  }),
  () => nebulaStop({
    shape: 'cliffs', title: 'Kosmische Klippen', sub: 'Carinanebel (NGC 3324) · rund 7.600 Lj entfernt · 2022 vom JWST aufgenommen',
    notes: ['In diesen Klippen entstehen gerade neue Sterne.'],
    ra: 159.3, dec: -58.6, pc: 2300, duration: 80, bright: 1.1,
    path: NP(-0.4, 0.5, 0.35, 0.12, 3.0, 1.3, 2.2, [0, 0.0, 0]), stars: 320,
  }),
  () => nebulaStop({
    shape: 'butterfly', title: 'Schmetterlingsnebel', sub: 'NGC 6302 · rund 3.400 Lj entfernt · Zentralstern über 200.000 °C heiß',
    notes: ['Die Flügel sind Gas, das mit fast einer Million km/h davonströmt.'],
    ra: 258.43, dec: -37.1, pc: 1040, duration: 70,
    star: [1.0, 0.95, 1.2],
    path: NP(1.0, 2.1, 0.45, 0.15, 3.4, 1.6, 2.6),
  }),
  () => nebulaStop({
    shape: 'catseye', title: 'Katzenaugennebel', sub: 'NGC 6543 · rund 3.300 Lj entfernt · ein sterbender Stern stößt seine Hüllen ab',
    notes: ['Unsere Sonne wird in etwa fünf Milliarden Jahren etwas Ähnliches tun.'],
    ra: 269.64, dec: 66.63, pc: 1000, duration: 70,
    star: [0.8, 1.0, 1.0],
    path: NP(1.4, 2.6, 1.0, 0.6, 3.6, 1.5, 2.8),
  }),
];

// ---------------------------------------------------------------- Schwarze Löcher
function blackHoleStop(opts) {
  const {
    title, sub, notes, duration = 75, bgPos, skyGain = 1, skyIntensity = null, disk = null, jet = 0, stream = 0,
    sStars = 0, comp = null, path, plunge = false, doppler = 0.6,
  } = opts;
  let bh;
  const cam = new V();
  return {
    id: 'bh', title, sub, notes, duration, bgPos, hideBg: true, exposure: 1,
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 1000; ctx.camera.updateProjectionMatrix();
      bh = createBlackHole();
      const u = bh.uniforms;
      u.uSky.value = ctx.captureSky(bgPos, skyIntensity);
      u.uSkyGain.value = skyGain;
      u.uDoppler.value = doppler;
      if (disk) {
        u.uDisk.value = 1;
        u.uDiskR.value.set(disk.inner, disk.outer);
        u.uDiskBright.value = disk.bright ?? 1.6;
        u.uDiskFall.value = disk.fall ?? 2.2;
        if (disk.hot) u.uDiskHot.value.setRGB(...disk.hot);
        if (disk.cool) u.uDiskCool.value.setRGB(...disk.cool);
      }
      u.uJet.value = jet;
      u.uStream.value = stream;
      u.uStarCount.value = sStars;
      if (comp) {
        u.uComp.value.set(...comp.dir.clone().normalize().toArray(), Math.cos(comp.radius));
        u.uCompColor.value.setRGB(...comp.color);
      }
      ctx.group.add(bh.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1);
      const p = path;
      let d = curve(k, p.d0, p.dmin, p.d1);
      if (plunge) d = 1.0 + (p.d0 - 1.0) * Math.pow(1 - k, 1.6);
      sph(p.az0 + (p.az1 - p.az0) * k, p.el0 + (p.el1 - p.el0) * k, d, cam);
      ctx.camera.position.copy(cam);
      const look = new V(...(p.look || [0, 0, 0]));
      if (plunge) look.set(0, 0, 0).addScaledVector(new V(-cam.z, 0, cam.x).normalize(), d * 0.35 * (1 - k));
      const q = lookQuat(cam, look, new V(0, 1, 0).applyAxisAngle(new V(0, 0, 1), p.roll || 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2 * dt));
      ctx.camera.updateMatrixWorld();
      const u = bh.uniforms;
      u.uMaxSteps.value = ctx.bhSteps();
      if (disk) u.uDiskBright.value = (disk.bright ?? 1.6) * (1 + (ctx.music ? ctx.music.glow : 0));
      if (jet) u.uJet.value = jet * (1 + (ctx.music ? ctx.music.glow * 1.5 : 0));
      for (let i = 0; i < sStars; i++) {
        // elliptische Umläufe in verschiedenen Ebenen
        const a = 9 + i * 4, e = 0.5 - i * 0.08, w = 0.6 / Math.pow(a, 1.5);
        const M = ctx.time * w * 3 + i * 2.1;
        const E = M + e * Math.sin(M);
        const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
        const pos = new V(x, 0, y).applyAxisAngle(new V(1, 0, 0), 0.6 + i * 0.9).applyAxisAngle(new V(0, 1, 0), i * 1.3);
        u.uStars.value[i].set(pos.x, pos.y, pos.z, 0.35);
      }
      u.uFade.value = plunge ? 1 - THREE.MathUtils.smoothstep(k, 0.9, 1.0) : 1;
      bh.update(cam, ctx.camera, ctx.time);
      ctx.hud.live(`Abstand ${d.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Schwarzschildradien`);
      return t > duration;
    },
  };
}

const BP = (az0, az1, el0, el1, d0, dmin, d1, extra = {}) => ({ az0, az1, el0, el1, d0, dmin, d1, ...extra });

export const bhRealStops = [
  () => blackHoleStop({
    title: 'Gaia BH1', sub: 'rund 10 Sonnenmassen · 1.560 Lj entfernt · Ereignishorizont ≈ 57 km Durchmesser',
    notes: ['Das nächste bekannte Schwarze Loch, entdeckt 2022.', 'Es leuchtet nicht – du siehst nur, wie es das Licht der Sterne dahinter verbiegt.'],
    bgPos: bgToward(262.17, -0.58, 480), duration: 70,
    path: BP(0.2, 1.4, 0.1, 0.25, 40, 9, 22),
  }),
  () => blackHoleStop({
    title: 'Gaia BH3', sub: 'rund 33 Sonnenmassen · 1.930 Lj entfernt · Ereignishorizont ≈ 195 km Durchmesser',
    notes: ['Das massereichste bekannte stellare Schwarze Loch der Milchstraße.', 'Der helle Ring ist Licht, das einmal fast um das Loch herumgelaufen ist.'],
    bgPos: bgToward(294.83, 14.93, 590), duration: 70,
    path: BP(2.2, 3.4, -0.2, 0.15, 30, 6.5, 18),
  }),
  () => blackHoleStop({
    title: 'Cygnus X-1', sub: 'rund 21 Sonnenmassen · 7.200 Lj entfernt · Begleiter: ein blauer Überriese',
    notes: ['Das Schwarze Loch saugt Gas von seinem riesigen Begleitstern ab.', 'Die Scheibe leuchtet vor allem im Röntgenlicht – hier sichtbar gemacht.'],
    bgPos: bgToward(299.59, 35.2, 2200), duration: 80, doppler: 0.8,
    disk: { inner: 3, outer: 14, bright: 0.9, hot: [0.85, 0.9, 1.0], cool: [0.5, 0.6, 1.0] },
    comp: { dir: new V(-1, 0.25, -0.6), radius: 0.32, color: [0.42, 0.52, 0.85] },
    path: BP(0.6, 1.8, 0.12, 0.22, 45, 14, 30),
  }),
];

export const bhArtStops = [
  () => blackHoleStop({
    title: 'Riese mit Akkretionsscheibe', sub: 'künstlerische Darstellung · Licht der Scheibe wird über und unter das Loch gebogen',
    notes: ['Die Scheibe hinter dem Loch erscheint als Bogen darüber und darunter.'],
    bgPos: new V(120, 30, -80), duration: 85, skyIntensity: 0.18, doppler: 0.35,
    disk: { inner: 2.6, outer: 16, bright: 2.4, fall: 1.4 },
    path: BP(-0.3, 0.9, 0.08, 0.16, 38, 13, 24, { roll: 0.12 }),
  }),
  () => blackHoleStop({
    title: 'M87*', sub: '6,5 Mrd. Sonnenmassen · 55 Mio. Lj entfernt · 2019 als erstes Schwarzes Loch fotografiert',
    notes: ['Sein Jet ist über 5.000 Lichtjahre lang.'],
    bgPos: new V(-200, 300, 100), duration: 80, skyIntensity: 0.05, doppler: 0.7,
    disk: { inner: 3, outer: 11, bright: 1.6, hot: [1, 0.85, 0.6], cool: [0.9, 0.3, 0.05] }, jet: 1,
    path: BP(0.4, 1.3, 0.55, 0.3, 60, 22, 40, { look: [0, 6, 0] }),
  }),
  () => blackHoleStop({
    title: 'Sagittarius A*', sub: '4 Mio. Sonnenmassen · 26.000 Lj entfernt · das Herz der Milchstraße',
    notes: ['Der Stern S2 umkreist es in nur 16 Jahren – mit bis zu 8.000 km/s.'],
    bgPos: new V(0, 0, 0), duration: 80, skyIntensity: 0.3, doppler: 0.5, sStars: 4,
    disk: { inner: 3, outer: 8, bright: 0.6, hot: [1, 0.8, 0.6], cool: [0.8, 0.25, 0.1] },
    path: BP(Math.PI - 0.5, Math.PI + 0.4, 0.2, 0.3, 45, 22, 32),
  }),
  () => blackHoleStop({
    title: 'Gezeitenzerriss', sub: 'künstlerische Darstellung · ein Stern kommt zu nah und wird zerrissen',
    notes: ['Der Stern wird zu einem langen Faden gezogen – man nennt das Spaghettifizierung.'],
    bgPos: new V(60, -40, 200), duration: 75, skyIntensity: 0.12, doppler: 0.5, stream: 1.2,
    disk: { inner: 3, outer: 9, bright: 1.4, fall: 1.6 },
    path: BP(1.0, 2.0, 0.6, 0.35, 45, 20, 30),
  }),
  () => blackHoleStop({
    title: 'Sturz durch den Ereignishorizont', sub: 'künstlerische Darstellung · von hier gibt es keinen Rückweg',
    notes: ['Ab dem Ereignishorizont führen alle Wege nur noch nach innen.'],
    bgPos: new V(120, 30, -80), duration: 60, skyIntensity: 0.18, doppler: 0.5, plunge: true,
    disk: { inner: 2.6, outer: 14, bright: 2.2, fall: 1.5 },
    path: BP(0, 4.5, 0.15, 0.05, 30, 1, 1),
  }),
];

// ---------------------------------------------------------------- Nebel-Expedition (realistisch)
export const nebulaRealStops = [
  () => nebulaStop({
    shape: 'helix', title: 'Helixnebel', sub: 'NGC 7293 · rund 650 Lj entfernt · knapp 3 Lj Durchmesser',
    notes: ['Einer der nächsten planetarischen Nebel – die Hülle eines sterbenden Sterns.', 'Die kleinen Knoten am Innenrand sind jeweils etwa so groß wie unser Sonnensystem.'],
    ra: 337.41, dec: -20.84, pc: 200, duration: 75, bright: 0.85,
    star: [0.8, 0.9, 1.1], path: NP(1.2, 2.2, 1.15, 0.7, 3.6, 1.6, 2.6), stars: 80,
  }),
  () => nebulaStop({
    shape: 'orion', title: 'Orionnebel', sub: 'M42 · rund 1.350 Lj entfernt · etwa 24 Lj Durchmesser',
    notes: ['Die nächste große Sternentstehungsregion – mit bloßem Auge im Schwert des Orion sichtbar.', 'Die vier hellen Sterne im Zentrum heißen Trapez.'],
    ra: 83.82, dec: -5.39, pc: 412, duration: 85, bright: 0.9,
    star: [0.85, 0.92, 1.1], path: NP(1.2, 2.0, 0.25, 0.1, 3.4, 1.4, 2.4),
    stars: 160, spread: [1.2, 1.0, 1.0], extraStars: { count: 70, spread: [0.25, 0.22, 0.2], colors: [[0.8, 0.88, 1]] },
  }),
  () => nebulaStop({
    shape: 'horsehead', title: 'Pferdekopfnebel', sub: 'Barnard 33 · rund 1.375 Lj entfernt · der Kopf ist etwa 3,5 Lj hoch',
    notes: ['Der Kopf ist eine kalte Staubwolke vor leuchtendem Wasserstoff.'],
    ra: 85.25, dec: -2.46, pc: 420, duration: 75, bright: 0.9,
    path: NP(1.35, 1.8, 0.08, 0.02, 3.2, 1.7, 2.4, [0, -0.05, 0]), stars: 140,
  }),
  () => nebulaStop({
    shape: 'ring', title: 'Ringnebel', sub: 'M57 · rund 2.570 Lj entfernt · etwa 1 Lj Durchmesser',
    notes: ['Wir schauen fast genau entlang der Achse in eine Röhre aus Gas.'],
    ra: 283.4, dec: 33.03, pc: 790, duration: 65, bright: 0.9,
    star: [0.8, 0.9, 1.1], path: NP(1.0, 1.9, 1.25, 0.9, 3.4, 1.6, 2.6), stars: 60,
  }),
];

// ---------------------------------------------------------------- Dark Space (ruhig)
function driftStop({ title, sub, notes, bgPos, duration = 120, skyIntensity = 0.22, exposure = 0.85 }) {
  let q0;
  return {
    id: 'drift', title, sub, notes, duration, bgPos, skyIntensity, exposure,
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 10; ctx.camera.updateProjectionMatrix();
      ctx.camera.position.set(0, 0, 0);
      q0 = lookQuat(new V(), new V(1, 0.05, 0.3), new V(0, 1, 0));
    },
    update(dt, t, ctx) {
      const yaw = t * 0.012, pitch = Math.sin(t * 0.01) * 0.12;
      ctx.camera.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, Math.sin(t * 0.007) * 0.05)));
      this.bgPos.addScaledVector(new V(1, 0, 0.3).normalize(), dt * 0.02);
      ctx.camera.updateMatrixWorld();
      return t > duration;
    },
  };
}

export const darkStops = [
  () => nebulaStop({
    shape: 'darkcloud', title: 'Dunkelwolke', sub: 'nach dem Vorbild von Barnard 68 · rund 500 Lj entfernt',
    notes: ['Im Inneren ist es kälter als −260 °C.'],
    ra: 255.2, dec: -23.8, pc: 150, duration: 110, bright: 1, skyIntensity: 0.3, exposure: 1,
    path: NP(1.4, 1.9, 0.1, -0.05, 3.2, 2.1, 2.8), stars: 30,
  }),
  () => nebulaStop({
    shape: 'globules', title: 'Bok-Globulen', sub: 'dunkle Klumpen in leuchtendem Gas · künstlerische Darstellung',
    notes: ['In solchen Klumpen können neue Sterne entstehen.'],
    ra: 175.5, dec: -63.0, pc: 600, duration: 110, bright: 0.8, skyIntensity: 0.25,
    path: NP(1.2, 2.0, 0.2, 0.05, 3.0, 1.5, 2.4), stars: 50,
  }),
  () => nebulaStop({
    shape: 'protostar', title: 'Ein Stern wird geboren', sub: 'junger Stern mit Materiestrahlen · künstlerische Darstellung',
    notes: ['So ähnlich sah es vor 4,6 Milliarden Jahren aus, als unsere Sonne entstand.'],
    ra: 82.0, dec: -1.0, pc: 400, duration: 110, bright: 1.0, skyIntensity: 0.3,
    star: [1.0, 0.85, 0.7], path: NP(0.6, 1.4, 0.15, 0.05, 3.2, 1.6, 2.6), stars: 40,
  }),
  () => driftStop({
    title: 'Drift', sub: 'irgendwo in der Milchstraße',
    notes: ['Nichts tun. Nur treiben.'],
    bgPos: new V(-60, 8, 40), duration: 140,
  }),
];
