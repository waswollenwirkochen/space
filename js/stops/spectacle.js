import * as THREE from '../../vendor/three.module.min.js';
import { createNebula, createClusterStars } from '../nebula.js';
import { createCloseStar } from '../closestar.js';
import { createBlackHole } from '../blackhole.js';
import { createCosmicWeb } from '../cosmos.js';
import { lookQuat, ease } from '../bodies.js';
import { GLSL_NOISE } from '../noise.js';

// Fantastische Spektakel: Supernova, Kilonova, Sonnensturm, Wurmloch,
// Zeitreise zum Urknall, Dyson-Sphäre, Ringwelt.

const V = THREE.Vector3;
const sph = (az, el, d) => new V(Math.cos(el) * Math.cos(az) * d, Math.sin(el) * d, Math.cos(el) * Math.sin(az) * d);
const smooth = THREE.MathUtils.smoothstep;

function orbitCam(ctx, t, dt, { az0, az1, el0, el1, d0, d1, look = new V() }, k) {
  const cam = sph(az0 + (az1 - az0) * k, el0 + (el1 - el0) * k, d0 + (d1 - d0) * ease(k));
  ctx.camera.position.copy(cam);
  const q = lookQuat(cam, look, new V(0, 1, 0));
  if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2 * dt));
  ctx.camera.updateMatrixWorld();
}

// ---------------------------------------------------------------- Supernova
function supernova() {
  let neb, star, cl;
  return {
    id: 'supernova', title: 'Supernova', sub: 'ein Riesenstern explodiert · Zeitraffer · künstlerisch',
    notes: ['Für ein paar Wochen leuchtet eine Supernova heller als eine ganze Galaxie.', 'Beteigeuze wird einmal so enden – vielleicht morgen, vielleicht in 100.000 Jahren.'],
    duration: 85, bgPos: new V(140, 20, -60), exposure: 0.7, warp: 0, mood: 'dark',
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      star = createCloseStar();
      ctx.group.add(star.mesh);
      neb = createNebula('supernova', { star: [0.7, 0.85, 1.2], starPulse: true, bright: 1 });
      neb.mesh.scale.setScalar(1.6);
      ctx.group.add(neb.mesh);
      cl = createClusterStars(120, [3, 2.5, 3], 77);
      ctx.group.add(cl);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const boom = 0.38;
      orbitCam(ctx, t, dt, { az0: 0.3, az1: 1.6, el0: 0.2, el1: 0.35, d0: 2.6, d1: 4.2 }, k);
      // vor der Explosion: pulsierender Roter Überriese
      const pre = k < boom;
      const pulse = 1 + 0.06 * Math.sin(t * (2 + k * 12));
      const r = pre ? 0.05 * pulse * (1 - smooth(k, boom - 0.03, boom) * 0.9) : 0.0001;
      star.update(new V().sub(ctx.camera.position), Math.max(r, 1e-4), [1, 0.35, 0.15], ctx.camera, ctx.viewH, ctx.time, 4.2, pre ? 1 : 0);
      star.mesh.visible = pre;
      const after = Math.max(0, (k - boom) / (1 - boom));
      neb.setParam(after);
      neb.mesh.visible = !pre;
      // Blitz im Moment der Explosion
      this.warp = Math.exp(-Math.pow((k - boom) / 0.012, 2)) * 1.0;
      neb.update(ctx.camera, ctx.time, ctx.steps(), ctx.music ? 1 + ctx.music.glow : 1);
      cl.material.uniforms.uPx.value = ctx.px();
      ctx.hud.live(pre ? 'Der Kern kollabiert gleich …' : `${Math.round(after * 400)} Tage nach der Explosion (Zeitraffer)`);
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- Kilonova
function kilonova() {
  let neb, cl;
  return {
    id: 'kilonova', title: 'Kilonova', sub: 'zwei Neutronensterne verschmelzen · künstlerisch',
    notes: ['2017 wurde so eine Verschmelzung erstmals gesehen – und als Gravitationswelle „gehört“.', 'Dabei entsteht ein großer Teil des Goldes im Universum.'],
    duration: 80, bgPos: new V(-90, 50, 120), exposure: 0.7, warp: 0, mood: 'bright',
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      neb = createNebula('kilonova', { bright: 1 });
      neb.mesh.scale.setScalar(1.5);
      ctx.group.add(neb.mesh);
      cl = createClusterStars(100, [3, 2.5, 3], 31);
      ctx.group.add(cl);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      orbitCam(ctx, t, dt, { az0: 1.0, az1: 2.4, el0: 0.55, el1: 0.25, d0: 2.0, d1: 3.4 }, k);
      neb.setParam(k);
      this.warp = Math.exp(-Math.pow((k - 0.5) / 0.012, 2)) * 1.0;
      neb.update(ctx.camera, ctx.time, ctx.steps(), ctx.music ? 1 + ctx.music.glow * 1.5 : 1);
      cl.material.uniforms.uPx.value = ctx.px();
      ctx.hud.live(k < 0.5 ? 'Die Sterne umkreisen sich immer schneller …' : 'Verschmelzung');
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- Sonnensturm
function solarStorm() {
  let neb, sun;
  const S = 1.0; // Sonnenradius in Szeneneinheiten
  return {
    id: 'cme', title: 'Sonnensturm', sub: 'Protuberanz und koronaler Massenauswurf am Rand der Sonne',
    notes: ['Ein großer Sonnensturm kann auf der Erde Satelliten und Stromnetze stören.', 'Die Bögen sind Plasma, das Magnetfeldern folgt – sie sind größer als die Erde.'],
    duration: 80, bgPos: new V(), exposure: 0.25, mood: 'bright',
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      ctx.starUniforms.uHideA.value = 0; ctx.starUniforms.uHideFadeA.value = 0;
      sun = createCloseStar();
      sun.mesh.renderOrder = -1;
      sun.mesh.material.transparent = false;
      ctx.group.add(sun.mesh);
      neb = createNebula('cme', { bright: 1.2 });
      ctx.group.add(neb.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const cam = new V(0.1 + k * 0.3, 0.12, 1.9 - k * 0.4);
      ctx.camera.position.copy(cam);
      const q = lookQuat(cam, new V(-0.1, 0.05, 0), new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2 * dt));
      ctx.camera.updateMatrixWorld();
      sun.update(new V(-1.4, 0, 0).sub(cam), S, [0.8, 0.6, 0.38], ctx.camera, ctx.viewH, ctx.time, 2.2, 1);
      neb.update(ctx.camera, ctx.time, ctx.steps(), ctx.music ? 1 + ctx.music.glow : 1);
      return t > this.duration;
    },
    dispose(ctx) { ctx.starUniforms.uHideA.value = -1; ctx.starUniforms.uHideFadeA.value = 1; },
  };
}

// ---------------------------------------------------------------- Wurmloch
function wormhole() {
  let bh, swapped = false;
  const cam = new V();
  return {
    id: 'wormhole', title: 'Wurmloch', sub: 'eine Abkürzung durch die Raumzeit · künstlerisch',
    notes: ['Nach Einstein sind Wurmlöcher erlaubt – gefunden wurde noch keins.', 'Auf der anderen Seite: ein ganz anderer Himmel.'],
    duration: 80, bgPos: new V(), hideBg: true, exposure: 1, warp: 0, mood: 'wonder',
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 1000; ctx.camera.updateProjectionMatrix();
      bh = createBlackHole();
      const u = bh.uniforms;
      u.uWorm.value = 1; u.uThroat.value = 2.2;
      this.skyA = ctx.captureSky(new V(30, 5, -20), 0.12, 0);
      this.skyB = ctx.captureSky(new V(880, 4, 30), 0.5, 1);
      u.uSky.value = this.skyA; u.uSky2.value = this.skyB;
      ctx.group.add(bh.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const cross = 0.6;
      const u = bh.uniforms;
      let lookAt;
      if (k < cross) {
        const d = 2.2 + 38 * Math.pow(1 - k / cross, 1.7);
        cam.set(Math.sin(k * 3) * 0.6 * (d / 40), 0.4 * (d / 40), d);
        lookAt = new V(0, 0, 0);
      } else {
        if (!swapped) { swapped = true; u.uSky.value = this.skyB; u.uSky2.value = this.skyA; }
        const kk = (k - cross) / (1 - cross);
        const d = 2.3 + 24 * ease(kk);
        cam.set(0, 0.3 * kk, -d);
        // erst nach vorne in die neue Welt, dann zurück zum Wurmloch
        const back = smooth(kk, 0.35, 0.8);
        lookAt = cam.clone().add(new V(0, 0, -1).lerp(new V(0, -0.02, 1), back));
      }
      this.warp = Math.exp(-Math.pow((k - cross) / 0.01, 2)) * 0.9;
      ctx.camera.position.copy(cam);
      const q = lookQuat(cam, lookAt, new V(0, 1, 0));
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2.5 * dt));
      ctx.camera.updateMatrixWorld();
      u.uMaxSteps.value = ctx.bhSteps();
      bh.update(cam, ctx.camera, ctx.time);
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- Zeitreise zum Urknall
const bbFrag = /* glsl */ `
uniform float uPhase;
uniform float uTime;
in vec3 vDir;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = vec3(0.0);
  float fog = smoothstep(0.38, 0.52, uPhase);
  col += vec3(0.1, 0.035, 0.03) * fog * (0.5 + 0.8 * fbm(d * 3.0 + uTime * 0.01));
  // erste Sterne zünden: kurze blaue Blitze
  vec3 g = d * 30.0;
  vec3 id = floor(g);
  vec3 f = fract(g) - 0.5;
  float slot = floor(uTime * 1.6);
  float h = hash3(id + slot * 0.37);
  float life = 1.0 - fract(uTime * 1.6);
  float flash = step(0.985, h) * exp(-dot(f, f) * 60.0) * life * smoothstep(0.42, 0.5, uPhase) * (1.0 - smoothstep(0.62, 0.7, uPhase));
  col += vec3(0.6, 0.75, 1.0) * flash * 3.0;
  // dunkle Zeit
  col *= 1.0 - smoothstep(0.66, 0.74, uPhase) * 0.6;
  // Nachglühen des Urknalls (kosmischer Mikrowellenhintergrund)
  float cmb = smoothstep(0.76, 0.86, uPhase);
  float tt = fbm(d * 3.5) * 0.6 + fbm(d * 11.0) * 0.4;
  vec3 cm = mix(vec3(0.75, 0.25, 0.06), vec3(1.0, 0.72, 0.32), tt);
  col = mix(col, cm * (0.45 + 2.5 * smoothstep(0.86, 1.0, uPhase)), cmb);
  col += vec3(1.0, 0.95, 0.9) * smoothstep(0.95, 1.0, uPhase) * 2.5;
  col = 1.0 - exp(-col);
  fragColor = vec4(col, 1.0);
}`;
const bbVert = /* glsl */ `
out vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, 0.0, p.w); }`;

function timeTravel() {
  let sky, web;
  return {
    id: 'bigbang', title: 'Zeitreise zum Anfang', sub: 'rückwärts durch 13,8 Milliarden Jahre · künstlerisch',
    notes: ['Das Nachglühen des Urknalls ist bis heute messbar – als Mikrowellen aus allen Richtungen.', 'Die ersten Sterne waren vermutlich riesig, heiß und kurzlebig.'],
    duration: 110, bgPos: new V(), exposure: 1, skyIntensity: 0.11, mood: 'wonder',
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 5000; ctx.camera.updateProjectionMatrix();
      ctx.camera.position.set(0, 0, 0);
      sky = new THREE.Mesh(new THREE.SphereGeometry(5, 64, 32), new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: bbVert, fragmentShader: bbFrag,
        uniforms: { uPhase: { value: 0 }, uTime: { value: 0 } },
        side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
      }));
      sky.frustumCulled = false;
      ctx.group.add(sky);
      web = createCosmicWeb({ n: 90000, extent: 220, nodes: 70, seed: 21 });
      web.material.uniforms.uBright.value = 0;
      ctx.group.add(web);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      sky.material.uniforms.uPhase.value = k;
      sky.material.uniforms.uTime.value = t;
      // heutiger Himmel verblasst
      this.exposure = 1 - smooth(k, 0.05, 0.2);
      this.skyIntensity = 0.11 * this.exposure;
      // frühe Galaxien: das Universum zieht sich (rückwärts gesehen) zusammen
      const g = smooth(k, 0.15, 0.22) * (1 - smooth(k, 0.4, 0.48));
      web.material.uniforms.uBright.value = g * (1 + 2 * smooth(k, 0.2, 0.45));
      web.scale.setScalar(Math.max(1 - smooth(k, 0.2, 0.47) * 0.85, 0.05));
      web.material.uniforms.uPx.value = ctx.px();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * 0.02) * 0.2, t * 0.025, 0));
      ctx.camera.quaternion.copy(q);
      ctx.camera.updateMatrixWorld();
      const ago = k < 0.2 ? `vor ${(k / 0.2 * 10).toFixed(1).replace('.', ',')} Milliarden Jahren`
        : k < 0.45 ? 'erste Galaxien · rund 13 Milliarden Jahre zurück'
        : k < 0.66 ? 'die ersten Sterne zünden · etwa 100–200 Millionen Jahre nach dem Urknall'
        : k < 0.78 ? 'die dunkle Zeit – noch keine Sterne'
        : k < 0.95 ? '380.000 Jahre nach dem Urknall: das Universum wird durchsichtig'
        : 'Anfang';
      ctx.hud.live(ago);
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- Dyson-Sphäre
function dysonSphere() {
  let star, panels, swarm = [];
  return {
    id: 'dyson', title: 'Dyson-Sphäre', sub: 'eine Hülle um einen Stern, die seine ganze Energie einfängt · fiktiv',
    notes: ['1960 schlug Freeman Dyson vor, nach solchen Hüllen zu suchen – an ihrer Wärmestrahlung.'],
    duration: 85, bgPos: new V(60, -20, 80), exposure: 0.8, mood: 'wonder',
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 1000; ctx.camera.updateProjectionMatrix();
      star = createCloseStar();
      star.mesh.renderOrder = -1;
      star.mesh.material.transparent = false;
      ctx.group.add(star.mesh);
      const ico = new THREE.IcosahedronGeometry(6, 4);
      const pa = ico.attributes.position;
      const centers = [];
      for (let i = 0; i < pa.count; i += 3) {
        const c = new V().fromBufferAttribute(pa, i).add(new V().fromBufferAttribute(pa, i + 1)).add(new V().fromBufferAttribute(pa, i + 2)).divideScalar(3);
        centers.push(c);
      }
      const keep = centers.filter((c) => {
        const lat = Math.asin(c.y / c.length());
        const band = Math.abs(lat - 0.25) < 0.22;          // Baustelle
        return !band ? Math.random() < 0.93 : Math.random() < 0.25;
      });
      const g = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 6);
      g.rotateX(Math.PI / 2);
      panels = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x2c2a30, metalness: 0.85, roughness: 0.35, emissive: 0x3a2508, emissiveIntensity: 0.6 }), keep.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      keep.forEach((c, i) => {
        q.setFromUnitVectors(new V(0, 0, 1), c.clone().normalize());
        m.compose(c.clone().normalize().multiplyScalar(6), q, new V(1, 1, 1));
        panels.setMatrixAt(i, m);
      });
      ctx.group.add(panels);
      // Schwarm aus Kollektoren auf Ringen
      for (let r = 0; r < 3; r++) {
        const n = 240;
        const sw = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.02, 0.12), new THREE.MeshStandardMaterial({ color: 0xc9a24b, metalness: 0.9, roughness: 0.3, emissive: 0x553300, emissiveIntensity: 0.5 }), n);
        sw.userData = { radius: 8 + r * 1.6, tilt: new THREE.Euler(0.3 + r * 0.5, r * 1.1, 0), speed: 0.05 / (r + 1), n };
        swarm.push(sw);
        ctx.group.add(sw);
      }
      ctx.group.add(new THREE.PointLight(0xfff1d6, 60, 0, 1.2), new THREE.AmbientLight(0x404858, 0.5));
      const dl = new THREE.DirectionalLight(0x8899bb, 0.6); dl.position.set(1, 1, 1);
      ctx.group.add(dl);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      orbitCam(ctx, t, dt, { az0: 0.2, az1: 1.8, el0: 0.45, el1: 0.15, d0: 24, d1: 11 }, k);
      star.update(new V().sub(ctx.camera.position), 1.0, [1, 0.93, 0.8], ctx.camera, ctx.viewH, ctx.time, 5.5, 1);
      panels.rotation.y += dt * 0.01;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      for (const sw of swarm) {
        const { radius, tilt, speed, n } = sw.userData;
        const qt = new THREE.Quaternion().setFromEuler(tilt);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + t * speed;
          const p = new V(Math.cos(a) * radius, 0, Math.sin(a) * radius).applyQuaternion(qt);
          q.setFromUnitVectors(new V(0, 1, 0), p.clone().normalize().negate());
          m.compose(p, q, new V(1, 1, 1));
          sw.setMatrixAt(i, m);
        }
        sw.instanceMatrix.needsUpdate = true;
      }
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- Ringwelt
const ringVert = /* glsl */ `
out vec2 vUv;
out vec3 vW;
void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ringFrag = /* glsl */ `
uniform float uTime;
in vec2 vUv;
in vec3 vW;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  float a = vUv.x * 6.28318;
  vec3 q = vec3(cos(a) * 60.0, sin(a) * 60.0, vUv.y * 6.0);
  float h = fbm(q * 0.5) * 0.7 + fbm(q * 2.0) * 0.3;
  vec3 ocean = vec3(0.05, 0.18, 0.4);
  vec3 land = mix(vec3(0.18, 0.35, 0.12), vec3(0.5, 0.42, 0.28), smoothstep(0.55, 0.75, h));
  vec3 col = h > 0.5 ? land : ocean;
  float clouds = smoothstep(0.55, 0.8, fbm(q * 1.2 + vec3(uTime * 0.05, 0.0, 0.0)));
  col = mix(col, vec3(0.92), clouds * 0.8);
  // Randwälle
  float wall = smoothstep(0.03, 0.0, vUv.y) + smoothstep(0.97, 1.0, vUv.y);
  col = mix(col, vec3(0.6, 0.6, 0.62), wall);
  // Schattenquadrate: Tag und Nacht
  float day = smoothstep(-0.25, 0.25, sin(a * 8.0 - uTime * 0.12));
  vec3 lit = col * (0.06 + 1.1 * day);
  vec3 night = vec3(1.0, 0.8, 0.5) * step(0.8, vnoise(q * 6.0)) * (h > 0.5 ? 1.0 : 0.0) * (1.0 - day) * 0.6;
  vec3 c = lit + night;
  c = c / (1.0 + c);
  fragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

function ringworld() {
  let star, ring, outer, squares;
  const R = 30, W = 2.4;
  return {
    id: 'ringworld', title: 'Ringwelt', sub: 'ein bewohnbares Band um einen Stern · fiktiv, nach Larry Niven',
    notes: ['Eine Ringwelt in Erdbahngröße hätte die Fläche von Millionen Erden.', 'Schattenquadrate zwischen Stern und Ring erzeugen Tag und Nacht.'],
    duration: 95, bgPos: new V(-40, 30, 70), exposure: 0.7, mood: 'calm',
    init(ctx) {
      ctx.camera.near = 0.002; ctx.camera.far = 1000; ctx.camera.updateProjectionMatrix();
      star = createCloseStar();
      star.mesh.renderOrder = -1;
      star.mesh.material.transparent = false;
      ctx.group.add(star.mesh);
      const geo = new THREE.CylinderGeometry(R, R, W, 720, 1, true);
      ring = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: ringVert, fragmentShader: ringFrag, uniforms: { uTime: { value: 0 } }, side: THREE.BackSide }));
      outer = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, W, 360, 1, true), new THREE.MeshStandardMaterial({ color: 0x1b1c20, metalness: 0.6, roughness: 0.6, side: THREE.FrontSide }));
      ctx.group.add(ring, outer);
      squares = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const sq = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.2, 3.5), new THREE.MeshStandardMaterial({ color: 0x0b0b0e }));
        const a = (i / 8) * Math.PI * 2;
        sq.position.set(Math.cos(a) * 11, 0, Math.sin(a) * 11);
        sq.rotation.y = -a;
        squares.add(sq);
      }
      ctx.group.add(squares);
      const dl = new THREE.DirectionalLight(0xffffff, 1.0); dl.position.set(0.5, 1, 0.3);
      ctx.group.add(dl, new THREE.AmbientLight(0x404050, 0.4));
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      ring.material.uniforms.uTime.value = t;
      squares.rotation.y = t * 0.12 / 8;
      if (k < 0.45) {
        // Anflug von oben
        const kk = k / 0.45;
        orbitCam(ctx, t, dt, { az0: 0.3, az1: 1.4, el0: 0.75, el1: 0.08, d0: 85, d1: R - 1.5 }, kk);
      } else {
        // dicht über der Innenseite entlang, der Ring wölbt sich als Bogen in den Himmel
        const kk = (k - 0.45) / 0.55;
        const a = 1.4 + kk * 0.5;
        const radial = new V(Math.cos(a), 0, Math.sin(a));
        const pos = radial.clone().multiplyScalar(R - 0.35 - 1.1 * (1 - ease(Math.min(kk * 3, 1))));
        const fwd = new V(-Math.sin(a), 0, Math.cos(a));
        ctx.camera.position.copy(pos);
        const look = pos.clone().add(fwd.clone().multiplyScalar(4)).addScaledVector(radial, -0.9);
        const q = lookQuat(pos, look, radial.clone().negate());
        ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.2 * dt));
        ctx.camera.updateMatrixWorld();
      }
      star.update(new V().sub(ctx.camera.position), 1.0, [1, 0.95, 0.85], ctx.camera, ctx.viewH, ctx.time, 6.6, 1);
      return t > this.duration;
    },
  };
}

export const spectacleStops = [() => supernova(), () => kilonova(), () => solarStorm(), () => wormhole()];
export const timeStops = [() => timeTravel()];
export const megaStops = [() => dysonSphere(), () => ringworld()];
