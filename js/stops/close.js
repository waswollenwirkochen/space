import * as THREE from '../../vendor/three.module.min.js';
import { createTerrain } from '../terrain.js';
import { createBody, lookQuat, ease, tex } from '../bodies.js';
import { createCloseStar } from '../closestar.js';
import { createNebula } from '../nebula.js';
import { makePoints } from '../cosmos.js';
import { raDecToScene } from '../astro.js';
import { systemStop } from './solarsystem.js';
import { GLSL_NOISE } from '../noise.js';

// Paket „Nahbegegnungen“ (realistisch) + Oberfläche von TRAPPIST-1e.

const V = THREE.Vector3;

// ---------------------------------------------------------------- Marsflug durch Valles Marineris
function marsFlight() {
  let terr;
  return {
    id: 'mars-canyon', title: 'Valles Marineris', sub: 'Mars · über 4.000 km lang und bis zu 7 km tief',
    notes: ['Auf der Erde würde dieser Canyon von Lissabon bis nach Moskau reichen.', 'Bei Sonnenuntergang ist der Himmel auf dem Mars blau – tagsüber eher butterfarben.'],
    duration: 80, bgPos: new V(), hideBg: true,
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 400; ctx.camera.updateProjectionMatrix();
      terr = createTerrain({
        size: 240, segments: 420, scale: 0.07, amp: 2.2, canyon: 8, canyonW: 9, seed: 3,
        sun: new V(0.75, 0.3, -0.35), c1: [0.55, 0.25, 0.12], c2: [0.42, 0.2, 0.11], c3: [0.75, 0.42, 0.24], strata: 0.35,
        fog: [0.8, 0.6, 0.46], fogDist: 55, light: 1.2,
        zenith: [0.55, 0.42, 0.36], horizon: [0.95, 0.72, 0.55], sunColor: [0.75, 0.85, 1.0], sunSize: 0.0045, haze: 1,
      });
      ctx.group.add(terr.sky, terr.mesh);
    },
    update(dt, t, ctx) {
      const z = -t * 0.5;
      const k = Math.min(t / this.duration, 1);
      // Überflug knapp über dem Rand, Blick schräg hinunter in den Canyon
      const side = 9 - k * 4;
      const x = terr.canyonX(z) - side;
      const y = 8.5 - k * 2 + Math.sin(t * 0.15) * 0.3;
      ctx.camera.position.set(x, y, z);
      const ahead = new V(terr.canyonX(z - 26) + 2, -2.5, z - 26);
      const q = lookQuat(ctx.camera.position, ahead, new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      terr.follow(ctx.camera);
      ctx.hud.live('Überflug am Canyonrand · bis zum Boden sind es rund 7 km');
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- In den Saturnringen
function ringFlight() {
  let rocks, N = 2600, P, spin, saturn, far;
  const BOX = new V(320, 18, 320);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V();
  const sunDir = new V(0.8, 0.12, 0.45).normalize();
  return {
    id: 'rings', title: 'In den Ringen des Saturn', sub: 'Eisbrocken von Sandkorn- bis Hausgröße · B-Ring, rund 100.000 km vom Saturn',
    notes: ['Die Ringe bestehen zu weit über 90 % aus Wassereis.', 'Die Brocken stoßen ständig sanft zusammen – langsamer als Schrittgeschwindigkeit.'],
    duration: 80, bgPos: new V(), exposure: 0.35,
    init(ctx) {
      ctx.camera.near = 0.1; ctx.camera.far = 8000; ctx.camera.updateProjectionMatrix();
      ctx.camera.position.set(0, 0, 0);
      ctx.fog(0x000000, 120, 320);
      // Felsform: verbeulte Kugel
      const g = new THREE.IcosahedronGeometry(1, 3);
      const pa = g.attributes.position, na = g.attributes.normal;
      for (let i = 0; i < pa.count; i++) {
        const v = new V().fromBufferAttribute(pa, i);
        na.setXYZ(i, v.x, v.y, v.z);
        const n = 0.72 + 0.3 * Math.sin(v.x * 3.1 + 1) * Math.sin(v.y * 2.7 + 2) * Math.sin(v.z * 3.3) + 0.08 * Math.sin(v.x * 9 + v.z * 7);
        v.multiplyScalar(n);
        pa.setXYZ(i, v.x, v.y * 0.8, v.z);
      }
      rocks = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.95, metalness: 0 }), N);
      rocks.frustumCulled = false;
      P = new Float32Array(N * 4); spin = [];
      for (let i = 0; i < N; i++) {
        P[i * 4] = (Math.random() * 2 - 1) * BOX.x;
        P[i * 4 + 1] = (Math.random() * 2 - 1) * BOX.y * (0.3 + Math.random() * 0.7);
        P[i * 4 + 2] = (Math.random() * 2 - 1) * BOX.z;
        P[i * 4 + 3] = 0.15 + Math.pow(Math.random(), 4) * 7;
        spin.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)));
      }
      ctx.group.add(rocks);
      const sun = new THREE.DirectionalLight(0xfff4e6, 2.6);
      sun.position.copy(sunDir);
      ctx.group.add(sun, new THREE.HemisphereLight(0xd8c3a0, 0x101018, 0.35));
      // Saturn im Hintergrund (maßstäblich verkleinert, gleicher Winkeldurchmesser)
      saturn = createBody({ radius: 1164, map: 'saturn.jpg', limb: 0.35, atmo: [1, 0.9, 0.7], atmoK: 0.25, pole: new V(0, 1, 0) });
      saturn.group.position.set(-900, 0, -1800);
      saturn.setSun(sunDir);
      saturn.update();
      ctx.group.add(saturn.group);
      // ferne Ringteilchen als glitzernde Ebene bis zum Horizont
      const n = 60000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
      const c = saturn.group.position;
      for (let i = 0; i < n; i++) {
        const r = 1164 * (1.24 + Math.random() * 1.03), a = Math.random() * Math.PI * 2;
        pos[i * 3] = c.x + Math.cos(a) * r; pos[i * 3 + 1] = (Math.random() - 0.5) * 2; pos[i * 3 + 2] = c.z + Math.sin(a) * r;
        const b = 0.15 + Math.random() * 0.3;
        col[i * 3] = b; col[i * 3 + 1] = b * 0.97; col[i * 3 + 2] = b * 0.9;
        size[i] = 1.3;
      }
      far = makePoints(pos, col, size);
      ctx.group.add(far);
    },
    update(dt, t, ctx) {
      const vel = new V(0, 0, 9);
      for (let i = 0; i < N; i++) {
        P[i * 4 + 2] += vel.z * dt;
        if (P[i * 4 + 2] > BOX.z) P[i * 4 + 2] -= 2 * BOX.z;
        spin[i].multiply(new THREE.Quaternion().setFromAxisAngle(new V(0.3, 1, 0.2).normalize(), dt * 0.05 * ((i % 7) - 3)));
        sc.setScalar(P[i * 4 + 3]);
        m4.compose(new V(P[i * 4], P[i * 4 + 1], P[i * 4 + 2]), spin[i], sc);
        rocks.setMatrixAt(i, m4);
      }
      rocks.instanceMatrix.needsUpdate = true;
      const k = Math.min(t / this.duration, 1);
      // Blick: erst nach vorn zwischen die Brocken, dann zum Saturn
      const fwd = new V(0, -0.02, -1);
      const toSat = saturn.group.position.clone().normalize();
      const look = fwd.lerp(toSat, ease(THREE.MathUtils.smoothstep(k, 0.25, 0.7)) * 0.85).normalize();
      ctx.camera.position.set(Math.sin(t * 0.07) * 4, Math.sin(t * 0.11) * 3, 0);
      const qq = lookQuat(ctx.camera.position, ctx.camera.position.clone().add(look), new V(0, 1, 0).applyAxisAngle(new V(0, 0, 1), Math.sin(t * 0.05) * 0.08));
      if (t < 0.05) ctx.camera.quaternion.copy(qq); else ctx.camera.quaternion.slerp(qq, 1 - Math.exp(-1 * dt));
      ctx.camera.updateMatrixWorld();
      far.material.uniforms.uPx.value = ctx.px();
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- Komet
function cometStop() {
  let neb, nucleus;
  const sunDir = new V(-1, 0.1, 0.15).normalize();
  return {
    id: 'comet', title: 'Komet', sub: 'Kern rund 10 km groß · der Schweif wird Millionen km lang (hier stark verkürzt)',
    notes: ['Der blaue Gasschweif zeigt immer genau von der Sonne weg, der Staubschweif ist gebogen.', 'Kometen sind schmutzige Schneebälle aus der Frühzeit des Sonnensystems.'],
    duration: 80, bgPos: new V(), exposure: 0.6,
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 2000; ctx.camera.updateProjectionMatrix();
      neb = createNebula('comet', { bright: 1 });
      neb.mesh.scale.setScalar(60);
      ctx.group.add(neb.mesh);
      const g = new THREE.IcosahedronGeometry(2.5, 5);
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const v = new V().fromBufferAttribute(pa, i);
        const d = 1 + 0.25 * Math.sin(v.x * 1.3) + 0.12 * Math.sin(v.y * 4.1 + v.z * 3.3) + 0.05 * Math.sin(v.x * 9 + v.y * 7);
        g.attributes.normal.setXYZ(i, v.x, v.y, v.z);
        v.multiplyScalar(d);
        v.x *= 1.6;
        pa.setXYZ(i, v.x, v.y, v.z);
      }
      nucleus = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 1 }));
      nucleus.position.set(-36, 0, 0);
      ctx.group.add(nucleus);
      const l = new THREE.DirectionalLight(0xffffff, 3);
      l.position.copy(sunDir);
      ctx.group.add(l, new THREE.AmbientLight(0x404050, 0.25));
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      nucleus.rotation.y += dt * 0.05;
      const c = nucleus.position;
      const d = 18 * Math.pow(6, ease(k));
      const a = -2.4 + k * 1.6;
      const cam = new V(c.x + Math.cos(a) * d * 0.8 + k * 30, c.y + d * 0.35, c.z + Math.sin(a) * d);
      ctx.camera.position.copy(cam);
      const target = c.clone().add(new V(k * k * 40, 0, 0));
      const q = lookQuat(cam, target, new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      neb.update(ctx.camera, ctx.time, ctx.steps());
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- Erde bei Nacht (Polarlicht + Gewitter)
const auroraFrag = /* glsl */ `
uniform float uTime;
in vec2 vUv;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  float a = vUv.x * 6.28318;
  float curtain = fbm(vec3(cos(a) * 4.0, sin(a) * 4.0, uTime * 0.08)) ;
  curtain = smoothstep(0.45, 0.8, curtain) * (0.6 + 0.4 * vnoise(vec3(a * 60.0, uTime * 0.6, 0.0)));
  float h = vUv.y;
  vec3 col = mix(vec3(0.1, 1.0, 0.45), vec3(0.9, 0.2, 0.45), smoothstep(0.35, 1.0, h));
  float fall = smoothstep(0.0, 0.08, h) * pow(1.0 - h, 1.5);
  fragColor = vec4(col * curtain * fall * 0.9, 1.0);
}`;
const auroraVert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function earthNight() {
  return systemStop({
    id: 'earth-night', focus: 'earth', also: ['moon'], title: 'Erde bei Nacht', sub: 'aus 400 km Höhe – so hoch fliegt die ISS',
    notes: ['Polarlichter entstehen, wenn Teilchen von der Sonne auf die Atmosphäre treffen.', 'Auf der Erde blitzt es rund 40- bis 50-mal pro Sekunde.'],
    duration: 85, exposure: 0.9,
    extra(ctx, bodies) {
      const earth = bodies[0];
      earth.uniforms.uStorm.value = 1;
      const R = earth.radius;
      const th = (23 * Math.PI) / 180;
      const geo = new THREE.CylinderGeometry((R + 0.2) * Math.sin(th) * 1.0, (R + 0.2) * Math.sin(th) * 1.02, 0.25, 256, 1, true);
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: auroraVert, fragmentShader: auroraFrag,
        uniforms: { uTime: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(geo, mat);
      const pole = earth.pole.clone().applyAxisAngle(new V(1, 0, 0), 0.15).normalize();
      ring.quaternion.setFromUnitVectors(new V(0, 1, 0), pole);
      ring.position.copy(pole).multiplyScalar((R + 0.2) * Math.cos(th));
      ctx.group.add(ring);
      return (dt, t) => { mat.uniforms.uTime.value = t; earth.uniforms.uTime.value = t; };
    },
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

// ---------------------------------------------------------------- Voyager 1
function voyagerStop() {
  let probe, sun;
  const vDir = raDecToScene(258.75, 12.3);
  const sunDir = vDir.clone().negate();
  return {
    id: 'voyager', title: 'Voyager 1', sub: 'seit 1977 unterwegs · rund 173 AE von der Sonne · mehr als ein Lichttag',
    notes: ['Seit dem 18. November 2026 ist Voyager 1 mehr als einen Lichttag von der Erde entfernt.', 'An Bord: die Golden Record – Grüße, Musik und Geräusche von der Erde.'],
    duration: 80, bgPos: vDir.clone().multiplyScalar(173 * 4.848e-6), exposure: 1,
    init(ctx) {
      ctx.camera.near = 0.05; ctx.camera.far = 5000; ctx.camera.updateProjectionMatrix();
      ctx.starUniforms.uHideA.value = 0; ctx.starUniforms.uHideFadeA.value = 0;
      probe = new THREE.Group();
      const white = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5, metalness: 0.2 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xc8a14a, roughness: 0.35, metalness: 0.8 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x333336, roughness: 0.6, metalness: 0.5 });
      const dish = new THREE.Mesh(new THREE.SphereGeometry(2.6, 48, 12, 0, Math.PI * 2, 0, 0.78), white);
      dish.rotation.x = Math.PI; dish.position.y = 2.2;
      const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.5, 10), gold);
      const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), dark); feed.position.y = 1.5;
      const rtgBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 6), dark); rtgBoom.rotation.z = Math.PI / 2; rtgBoom.position.set(-2.4, -0.1, 0);
      const rtgs = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 12), dark); rtgs.rotation.z = Math.PI / 2; rtgs.position.set(-3.6, -0.1, 0);
      const sciBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), dark); sciBoom.rotation.z = Math.PI / 2; sciBoom.position.set(2.1, 0, 0.3);
      const platform = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.5), white); platform.position.set(3.3, 0.1, 0.3);
      const mag = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 13, 4), dark); mag.rotation.x = Math.PI / 2; mag.position.set(0, -0.2, -6.6);
      const record = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 24), gold); record.rotation.z = Math.PI / 2; record.position.set(0.96, 0, 0);
      probe.add(dish, bus, feed, rtgBoom, rtgs, sciBoom, platform, mag, record);
      // Antenne zeigt zur Erde (≈ zur Sonne)
      probe.quaternion.setFromUnitVectors(new V(0, 1, 0), sunDir);
      ctx.group.add(probe);
      const l = new THREE.DirectionalLight(0xffffff, 3.2); l.position.copy(sunDir);
      ctx.group.add(l, new THREE.AmbientLight(0x50586a, 0.7));
      sun = createCloseStar();
      ctx.group.add(sun.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const d = 14 * Math.pow(30, Math.pow(Math.max(0, k - 0.55) / 0.45, 2));
      const side = new V().crossVectors(sunDir, new V(0, 1, 0)).normalize();
      const up = new V().crossVectors(side, sunDir).normalize();
      const a = 0.4 + k * 2.2;
      const cam = sunDir.clone().multiplyScalar(Math.cos(a) * d * 0.5 + d * 0.3).addScaledVector(side, Math.sin(a) * d).addScaledVector(up, d * 0.45);
      ctx.camera.position.copy(cam);
      const q = lookQuat(cam, new V(), up);
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      sun.update(sunDir.clone().multiplyScalar(1e6).sub(cam), 27, [1, 0.97, 0.9], ctx.camera, ctx.viewH, ctx.time, 1.3, 1);
      ctx.hud.live('Funksignal zur Erde: über 24 Stunden unterwegs');
      return t > this.duration;
    },
    dispose(ctx) { ctx.starUniforms.uHideA.value = -1; ctx.starUniforms.uHideFadeA.value = 1; },
  };
}

export const closeStops = [() => marsFlight(), () => ringFlight(), () => cometStop(), () => earthNight(), () => voyagerStop()];

// ---------------------------------------------------------------- Auf TRAPPIST-1e
export function trappistSurface() {
  let terr;
  const sun = new V(-0.8, 0.07, -0.55).normalize();
  const star = [1.0, 0.5, 0.28];
  const tint = (c) => c.map((v, i) => v * (0.55 + 0.45 * star[i]));
  return {
    id: 'trappist-e', title: 'Auf TRAPPIST-1e', sub: 'ein erdgroßer Planet in der bewohnbaren Zone · Oberfläche frei ausgedacht',
    notes: ['Der Stern steht hier immer an derselben Stelle am Himmel – ein Tag dauert ewig.', 'Die Nachbarplaneten erscheinen manchmal größer als unser Mond.'],
    duration: 90, bgPos: raDecToScene(346.62, -5.04, 12.43), exposure: 0.45,
    init(ctx) {
      ctx.camera.near = 0.005; ctx.camera.far = 300; ctx.camera.updateProjectionMatrix();
      terr = createTerrain({
        size: 120, segments: 320, scale: 0.22, amp: 0.35, seed: 8, sun,
        c1: tint([0.55, 0.58, 0.66]), c2: tint([0.2, 0.18, 0.19]), c3: tint([0.88, 0.9, 0.96]),
        fog: [0.16, 0.06, 0.05], fogDist: 25, light: 1.1,
        zenith: [0.01, 0.006, 0.01], horizon: [0.3, 0.1, 0.06], sunColor: [1.0, 0.45, 0.2], sunSize: 0.0195, haze: 0.55,
        planets: [
          { dir: new V(0.25, 0.32, -1), size: 0.0049, color: [0.85, 0.88, 0.95] },
          { dir: new V(-0.5, 0.2, -0.9), size: 0.0034, color: [0.7, 0.6, 0.55] },
          { dir: new V(0.7, 0.45, -0.6), size: 0.0026, color: [0.9, 0.92, 0.98] },
        ],
      });
      ctx.group.add(terr.sky, terr.mesh);
      ctx.starUniforms.uHideB.value = -1;
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      ctx.camera.position.set(Math.sin(t * 0.03) * 2, 0.62 + Math.sin(t * 0.07) * 0.05, -t * 0.06);
      const yaw = 1.0 - k * 1.6;
      const look = new V(Math.sin(yaw) * -1, 0.06, -Math.cos(yaw)).normalize();
      ctx.camera.quaternion.copy(lookQuat(ctx.camera.position, ctx.camera.position.clone().add(look), new V(0, 1, 0)));
      ctx.camera.updateMatrixWorld();
      terr.follow(ctx.camera);
      return t > this.duration;
    },
  };
}
