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

