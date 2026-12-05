import * as THREE from '../../vendor/three.module.min.js';
import { createNebula, createClusterStars } from '../nebula.js';
import { createEye, createShadow, createLightBeing, createGeometric } from '../entities.js';
import { createBody, lookQuat, ease } from '../bodies.js';
import { createCloseStar } from '../closestar.js';
import { createCosmicWeb, createGalaxy, makePoints } from '../cosmos.js';
import { GLSL_NOISE } from '../noise.js';

// Cosmic-Horror-Tour: beobachtet werden, verfolgt und angegriffen werden,
// ein Planet wird zerquetscht, ein Stern ausgetrunken, Galaxien gelöscht und erschaffen.

const V = THREE.Vector3;
const sm = THREE.MathUtils.smoothstep;
const sph = (az, el, d) => new V(Math.cos(el) * Math.cos(az) * d, Math.sin(el) * d, Math.cos(el) * Math.sin(az) * d);

function setCam(ctx, pos, look, dt, t, rate = 2, up = new V(0, 1, 0)) {
  ctx.camera.position.copy(pos);
  const q = lookQuat(pos, look, up);
  if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-rate * dt));
  ctx.camera.updateMatrixWorld();
}

// ---------------------------------------------------------------- Entitäten als Raymarching-Körper
const entVert = /* glsl */ `
out vec3 vLocal;
void main() { vLocal = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, 0.0, p.w); }`;

const entFrag = /* glsl */ `
uniform vec3 uCam;
uniform float uScale;
uniform float uTime;
uniform float uGrow;
uniform float uSqueeze;
uniform float uFlow;
uniform vec3 uSun;
uniform float uAlpha;
in vec3 vLocal;
out vec4 fragColor;
${GLSL_NOISE}
float capsule(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float tube = 10.0;
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
#if SHAPE == 1
// Tentakel, die einen Planeten (Radius 1 im Ursprung) umschlingen
float sdf(vec3 p) {
  float d = 10.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float a = fi * 1.047 + 0.3;
    vec3 n = normalize(vec3(sin(a * 1.7), cos(a * 2.3), sin(a * 0.9 + 1.0)));
    vec3 u = normalize(cross(n, vec3(0.3, 1.0, 0.2)));
    vec3 w = cross(n, u);
    vec3 prev = vec3(0.0);
    for (int s = 0; s <= 10; s++) {
      float fs = float(s) / 10.0;
      if (fs > uGrow) break;
      float r = mix(3.4, 1.02 - 0.12 * uSqueeze, smoothstep(0.0, 0.75, fs));
      float th = a + fs * 3.6 + sin(uTime * 0.7 + fi) * 0.15 * (1.0 - fs);
      vec3 pt = (u * cos(th) + w * sin(th)) * r;
      if (s > 0) d = smin(d, capsule(p, prev, pt, mix(0.2, 0.05, fs) * (1.0 + 0.12 * sin(fs * 30.0 + uTime * 2.0))), 0.12);
      prev = pt;
    }
  }
  return d + 0.015 * (vnoise(p * 14.0) - 0.5);
}
#else
// Sternentrinker: dunkler Körper mit Rüssel zum Stern im Ursprung (Radius 1)
const vec3 E = vec3(4.6, 0.9, -0.6);
float sdf(vec3 p) {
  float body = length(p - E) - 1.25 - 0.18 * (vnoise(p * 2.5 + uTime * 0.1) - 0.5);
  float d = body;
  vec3 tip = normalize(E) * 1.05;
  vec3 prev = E;
  for (int s = 1; s <= 8; s++) {
    float fs = float(s) / 8.0;
    vec3 pt = mix(E, tip, fs) + vec3(0.0, sin(fs * 3.14159) * 0.6, 0.0) + vec3(0.0, 0.0, sin(uTime * 0.8 + fs * 4.0) * 0.08);
    float c = capsule(p, prev, pt, mix(0.28, 0.12, fs));
    tube = min(tube, c);
    d = smin(d, c, 0.25);
    prev = pt;
  }
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec3 dir = normalize(vec3(cos(fi * 1.1 + 2.0), sin(fi * 2.3), sin(fi * 1.7)));
    vec3 b = E + dir * 1.1;
    vec3 c = b + dir * 1.4 + vec3(sin(uTime + fi) * 0.3, cos(uTime * 0.7 + fi) * 0.3, 0.0);
    d = smin(d, capsule(p, b, c, 0.09), 0.2);
  }
  return d + 0.02 * (vnoise(p * 10.0) - 0.5);
}
#endif
vec3 nrm(vec3 p) {
  vec2 e = vec2(0.01, 0.0);
  return normalize(vec3(sdf(p + e.xyy) - sdf(p - e.xyy), sdf(p + e.yxy) - sdf(p - e.yxy), sdf(p + e.yyx) - sdf(p - e.yyx)));
}
void main() {
  vec3 ro = uCam;
  vec3 rd = normalize(vLocal * uScale - uCam);
  float tmax = 40.0;
#if SHAPE == 1
  // Planet verdeckt, was hinter ihm liegt
  float b = dot(ro, rd), c = dot(ro, ro) - 1.0, h = b * b - c;
  if (h > 0.0) { float tp = -b - sqrt(h); if (tp > 0.0) tmax = tp; }
#endif
  float t = 0.0;
  float glow = 0.0;
  bool hit = false;
  for (int i = 0; i < 72; i++) {
    vec3 p = ro + rd * t;
    float d = sdf(p);
    glow += exp(-max(d, 0.0) * 6.0) * 0.02;
    if (d < 0.004) { hit = true; break; }
    t += d * 0.9;
    if (t > tmax) break;
  }
  vec3 col = vec3(0.0);
  float a = 0.0;
  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = nrm(p);
    float diff = max(dot(n, uSun), 0.0);
    float fr = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    float spots = smoothstep(0.8, 0.86, vnoise(p * 11.0)) * (0.5 + 0.5 * sin(uTime * 2.0 + p.x * 5.0));
    float vein = smoothstep(0.93, 0.99, 1.0 - abs(vnoise(p * 5.0) * 2.0 - 1.0));
    vec3 skin = vec3(0.035, 0.02, 0.04) * (0.25 + diff * 1.2) + vec3(0.45, 0.08, 0.55) * fr * 0.7
              + vec3(0.25, 0.85, 0.75) * spots * 0.35 + vec3(0.5, 0.05, 0.15) * vein * 0.35;
#if SHAPE == 2
    float inTube = smoothstep(0.03, 0.0, tube);
    float flowing = 0.5 + 0.5 * sin(dot(p, normalize(E)) * 6.0 - uTime * 6.0);
    skin += vec3(1.0, 0.55, 0.2) * inTube * flowing * 1.6 * uFlow;
#endif
    col = skin;
    a = 1.0;
  }
  col += vec3(0.5, 0.15, 0.6) * glow * 0.35;
#if SHAPE == 2
  col += vec3(1.0, 0.5, 0.2) * glow * 0.3 * uFlow;
#endif
  col = col / (1.0 + col);
  fragColor = vec4(col * uAlpha, a * uAlpha);
}`;

function createEntityMass(shape, size) {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: entVert, fragmentShader: entFrag, defines: { SHAPE: shape },
    uniforms: {
      uCam: { value: new V() }, uScale: { value: size }, uTime: { value: 0 }, uGrow: { value: 0 }, uSqueeze: { value: 0 }, uFlow: { value: 1 },
      uSun: { value: new V(1, 0.3, 0.5).normalize() }, uAlpha: { value: 1 },
    },
    side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  mesh.scale.setScalar(size);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return {
    mesh, u: mat.uniforms,
    update(camera, time) {
      // SDF in Weltkoordinaten (Körper sitzt im Ursprung)
      mat.uniforms.uCam.value.copy(camera.position);
      mat.uniforms.uTime.value = time;
    },
  };
}

// ---------------------------------------------------------------- 1 · Beobachtet
function watched() {
  let neb, eyes = [], big, cl;
  return {
    id: 'h-watched', title: 'Beobachtet', sub: 'ein Nebel, irgendwo jenseits der Karten',
    notes: ['Du bist nicht der Erste, der hier vorbeikommt.', 'Sie haben die ganze Zeit zugesehen.'],
    duration: 90, bgPos: new V(300, -20, 200), exposure: 0.5, skyIntensity: 0.06, mood: 'dark',
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      neb = createNebula('pillars', { bright: 0.55 });
      ctx.group.add(neb.mesh);
      cl = createClusterStars(80, [1.8, 1.5, 1.8], 666, [[1, 0.5, 0.4], [0.8, 0.8, 1]]);
      ctx.group.add(cl);
      const spots = [[-0.4, 0.35, 0.3], [0.15, 0.05, 0.25], [0.55, -0.1, 0.35], [-0.25, -0.35, 0.4], [0.3, 0.55, -0.1], [-0.6, 0.0, -0.2], [0.65, 0.3, 0.1], [0.0, -0.6, 0.2], [-0.1, 0.75, 0.15]];
      spots.forEach((s, i) => {
        const e = createEye([[0.9, 0.75, 0.15], [0.8, 0.12, 0.08], [0.3, 0.9, 0.5]][i % 3]);
        e.material.uniforms.uCenter.value.set(...s);
        e.material.uniforms.uSize.value = 0.035 + (i % 3) * 0.015;
        e.userData.at = 0.12 + i * 0.06;
        ctx.group.add(e);
        eyes.push(e);
      });
      big = createEye([0.85, 0.08, 0.05]);
      big.material.uniforms.uCenter.value.set(0, 0.2, -2.5);
      big.material.uniforms.uSize.value = 2.2;
      ctx.group.add(big);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      setCam(ctx, sph(1.3 + k * 0.6, 0.12, 2.8 - k * 0.9), new V(0, 0, 0), dt, t);
      neb.update(ctx.camera, ctx.time, ctx.steps());
      cl.material.uniforms.uPx.value = ctx.px();
      for (const e of eyes) {
        const u = e.material.uniforms;
        const o = sm(k, e.userData.at, e.userData.at + 0.04);
        u.uOpen.value = o * (Math.sin(ctx.time * 1.3 + e.userData.at * 50) > 0.97 ? 0.1 : 1);
        u.uAlpha.value = o;
        u.uTime.value = ctx.time;
      }
      const bo = sm(k, 0.72, 0.85);
      big.material.uniforms.uOpen.value = bo;
      big.material.uniforms.uAlpha.value = sm(k, 0.68, 0.74);
      big.material.uniforms.uTime.value = ctx.time;
      if (k > 0.85 && !this.shook) { this.shook = true; ctx.horror?.fx('glitch', 0.7); ctx.horror?.sting(); }
      ctx.horror?.hold('dark', sm(k, 0.6, 0.9) * 0.5);
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- 2 · Der Verfolger (Angriff)
function pursuer() {
  let shadow;
  return {
    id: 'h-pursuer', title: 'Der Verfolger', sub: 'etwas hält Schritt mit uns',
    notes: ['Es kommt näher.', 'Funkspruch: „Hülle beschädigt. Es ist am Fenster.“'],
    duration: 85, bgPos: new V(-40, 10, 60), exposure: 0.9, warp: 0, mood: 'dark',
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      ctx.camera.position.set(0, 0, 0);
      shadow = createShadow(3.3);
      ctx.group.add(shadow);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      this.bgPos.z -= dt * 0.04;
      // Blick nach vorn, dann über die Schulter zurück
      const back = sm(k, 0.18, 0.3) * (1 - sm(k, 0.42, 0.5));
      const yaw = back * Math.PI * 0.85 + Math.sin(t * 0.1) * 0.05;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * 0.13) * 0.04, yaw, Math.sin(t * 0.07) * 0.03));
      ctx.camera.quaternion.slerp(q, 1 - Math.exp(-1.5 * dt));
      ctx.camera.updateMatrixWorld();
      // Schatten hinter uns, wird größer; im Angriff direkt vor uns
      const u = shadow.material.uniforms;
      const attack = sm(k, 0.55, 0.62);
      const dir = new V(0.15, 0.05, 1).normalize().lerp(new V(0.05, 0.1, -1).normalize(), attack).normalize();
      u.uCenter.value.copy(dir).multiplyScalar(10);
      u.uSize.value = 1.2 + 6 * sm(k, 0.1, 0.55) + 8 * attack;
      u.uAlpha.value = sm(k, 0.05, 0.15) * (1 - sm(k, 0.9, 0.95));
      u.uEyes.value = sm(k, 0.25, 0.3);
      u.uTime.value = ctx.time;
      const h = ctx.horror;
      if (h) {
        h.hold('tent', sm(k, 0.6, 0.72) * (1 - sm(k, 0.88, 0.92)) * 0.9);
        h.hold('dark', sm(k, 0.55, 0.7) * (1 - sm(k, 0.9, 0.95)) * 0.7);
        if (k > 0.66 && !this.hit1) { this.hit1 = true; h.setImpact(0.35, 0.15); h.fx('crack', 0.9); h.fx('shake', 1); h.fx('glitch', 0.8); h.sting(); }
        if (k > 0.78 && !this.hit2) { this.hit2 = true; h.fx('shake', 0.8); h.fx('glitch', 1); }
      }
      // Flucht per Notwarp
      this.warp = sm(k, 0.86, 0.92) * (1 - sm(k, 0.96, 1.0)) * 0.95;
      ctx.hud.live(k < 0.55 ? `Abstand: ${Math.max(1, Math.round((1 - k / 0.55) * 900))} km` : k < 0.88 ? 'KONTAKT' : 'Notwarp');
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- 3 · Der Planetenfresser
const crackFrag = /* glsl */ `
uniform float uK;
uniform float uTime;
in vec3 vN;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec3 o = normalize(vN) * 3.0;
  float c = smoothstep(0.03, 0.0, abs(vnoise(o * 2.0) - 0.5)) + smoothstep(0.04, 0.0, abs(vnoise(o * 5.0 + 7.0) - 0.5)) * 0.6;
  float glow = c * smoothstep(0.0, 1.0, uK * 1.4 - vnoise(o * 0.8) * 0.6);
  fragColor = vec4(vec3(1.0, 0.45, 0.12) * glow * (0.7 + 0.3 * sin(uTime * 8.0)), 1.0);
}`;

function planetEater() {
  let planet, ent, cracks, debris, D, light;
  const sun = new V(1, 0.25, 0.4).normalize();
  return {
    id: 'h-eater', title: 'Der Planetenfresser', sub: 'eine Welt mit Ozeanen und Wolken – für den Moment',
    notes: ['Es frisst nicht aus Hunger.', 'Es hat schon viele Welten so gehalten.'],
    duration: 95, bgPos: new V(80, 30, -120), exposure: 0.6, warp: 0, mood: 'dark',
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 200; ctx.camera.updateProjectionMatrix();
      planet = createBody({ radius: 1, proc: { type: 'rock', c1: [0.08, 0.2, 0.45], c2: [0.25, 0.42, 0.18], c3: [0.95, 0.95, 1.0], seed: 5 }, atmo: [0.45, 0.65, 1], atmoK: 1.1, segments: 128 });
      planet.setSun(sun); planet.update();
      ctx.group.add(planet.group);
      cracks = new THREE.Mesh(new THREE.SphereGeometry(1.004, 128, 64), new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: /* glsl */ `out vec3 vN; void main() { vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: crackFrag, uniforms: { uK: { value: 0 }, uTime: { value: 0 } },
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      ctx.group.add(cracks);
      ent = createEntityMass(1, 3.6);
      ent.u.uSun.value.copy(sun);
      ctx.group.add(ent.mesh);
      // Trümmer für die Explosion
      const N = 1800;
      debris = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.03, 0), new THREE.MeshStandardMaterial({ color: 0x5a4a40, emissive: 0xff5a10, emissiveIntensity: 1.5, roughness: 1 }), N);
      debris.visible = false;
      D = [];
      for (let i = 0; i < N; i++) {
        const d = new V(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        D.push({ p: d.clone().multiplyScalar(Math.random() * 0.9), v: d.multiplyScalar(0.25 + Math.random() * 0.9), s: 0.4 + Math.random() * 2.5, r: new THREE.Quaternion().random() });
      }
      ctx.group.add(debris);
      light = new THREE.DirectionalLight(0xffffff, 2); light.position.copy(sun);
      ctx.group.add(light, new THREE.AmbientLight(0x302838, 0.6));
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const boom = 0.7;
      setCam(ctx, sph(0.4 + k * 0.9, 0.25, 5.5 - 1.2 * Math.sin(k * Math.PI) + (k > boom ? (k - boom) * 8 : 0)), new V(0, 0, 0), dt, t, 1.5);
      ent.u.uGrow.value = sm(k, 0.05, 0.4);
      ent.u.uSqueeze.value = sm(k, 0.4, boom);
      ent.u.uAlpha.value = 1 - sm(k, 0.85, 0.98);
      ent.update(ctx.camera, ctx.time);
      cracks.material.uniforms.uK.value = sm(k, 0.45, boom);
      cracks.material.uniforms.uTime.value = ctx.time;
      planet.setSpin(t * 0.03);
      const exploded = k >= boom;
      planet.group.visible = !exploded;
      cracks.visible = !exploded;
      if (exploded) {
        if (!this.boomed) { this.boomed = true; ctx.horror?.fx('shake', 1); ctx.horror?.sting(); }
        debris.visible = true;
        const kk = (k - boom) / (1 - boom);
        const m = new THREE.Matrix4();
        D.forEach((d, i) => {
          const p = d.p.clone().addScaledVector(d.v, kk * 6);
          m.compose(p, d.r, new V(d.s, d.s, d.s));
          debris.setMatrixAt(i, m);
        });
        debris.instanceMatrix.needsUpdate = true;
        debris.material.emissiveIntensity = 1.5 * (1 - kk);
      }
      this.warp = Math.exp(-Math.pow((k - boom) / 0.01, 2)) * 0.9;
      ctx.horror?.hold('dark', sm(k, 0.3, 0.6) * 0.4);
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- 4 · Der Sternentrinker
function starDrinker() {
  let star, ent;
  return {
    id: 'h-drinker', title: 'Der Sternentrinker', sub: 'es nährt sich von einem Stern',
    notes: ['Ein Stern lebt zehn Milliarden Jahre. Hier: eine Minute.', 'Danach wird es kalt.'],
    duration: 90, bgPos: new V(-150, 40, 90), exposure: 0.7, mood: 'dark',
    init(ctx) {
      ctx.camera.near = 0.01; ctx.camera.far = 200; ctx.camera.updateProjectionMatrix();
      star = createCloseStar();
      star.mesh.renderOrder = -1;
      star.mesh.material.transparent = false;
      ctx.group.add(star.mesh);
      ent = createEntityMass(2, 7);
      ctx.group.add(ent.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      setCam(ctx, sph(-1.2 + k * 0.7, 0.35, 11 - k * 2), new V(2.2, 0.3, 0), dt, t, 1.5);
      const drain = sm(k, 0.15, 0.85);
      const rgb = [1 - drain * 0.5, 0.92 - drain * 0.8, 0.8 - drain * 0.78].map((v) => Math.max(v, 0.04) * (1 - drain * 0.85));
      star.update(new V().sub(ctx.camera.position), 1 - drain * 0.35, rgb, ctx.camera, ctx.viewH, ctx.time, 9.9, 1);
      ent.u.uSun.value.set(-1, -0.2, 0.1).normalize();
      ent.u.uFlow.value = sm(k, 0.1, 0.2) * (1 - sm(k, 0.85, 0.95));
      ent.update(ctx.camera, ctx.time);
      this.exposure = 0.7 - drain * 0.3;
      ctx.horror?.hold('dark', drain * 0.45);
      ctx.hud.live(`Leuchtkraft des Sterns: ${Math.round((1 - drain * 0.97) * 100)} %`);
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- 5 · Der Galaxienweber
function galaxyWeaver() {
  let web, geo, born, being;
  return {
    id: 'h-weaver', title: 'Der Galaxienweber', sub: 'jenseits aller Maßstäbe · es löscht und es erschafft',
    notes: ['Jeder Lichtpunkt, der erlischt, war eine Galaxie.', 'Wofür braucht es neue?'],
    duration: 95, bgPos: new V(), hideBg: true, exposure: 0, mood: 'dark',
    init(ctx) {
      ctx.camera.near = 0.1; ctx.camera.far = 5000; ctx.camera.updateProjectionMatrix();
      web = createCosmicWeb({ n: 110000, extent: 260, nodes: 80, seed: 13 });
      ctx.group.add(web);
      geo = createGeometric();
      geo.group.scale.setScalar(26);
      ctx.group.add(geo.group);
      born = createGalaxy({ n: 60000, radius: 30, seed: 9, bright: 1.3 });
      born.position.set(-70, 20, 40);
      born.scale.setScalar(0.001);
      ctx.group.add(born);
      being = createLightBeing([0.9, 0.8, 0.4], [0.6, 0.3, 1.0]);
      being.material.uniforms.uCenter.value.set(-70, 80, 40);
      being.material.uniforms.uSize.value = 60;
      ctx.group.add(being);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      setCam(ctx, sph(0.5 + k * 0.8, 0.3, 380 - 120 * k), new V(-20 * k, 0, 0), dt, t, 1);
      web.material.uniforms.uPx.value = ctx.px();
      web.material.uniforms.uEraseR.value = sm(k, 0.12, 0.6) * 320;
      geo.update(ctx.time, sm(k, 0.02, 0.1) * (1 - sm(k, 0.62, 0.7)));
      const g = sm(k, 0.62, 0.95);
      born.scale.setScalar(Math.max(0.001, g));
      born.rotation.y += dt * 0.05;
      born.material.uniforms.uPx.value = ctx.px();
      born.material.uniforms.uBright.value = g * 1.2;
      const bu = being.material.uniforms;
      bu.uAlpha.value = sm(k, 0.55, 0.65) * (1 - sm(k, 0.92, 1.0));
      bu.uTime.value = ctx.time;
      ctx.hud.live(k < 0.62 ? `ausgelöschte Galaxien: ${Math.round(sm(k, 0.12, 0.6) * 4e9).toLocaleString('de-DE')}` : 'eine neue Galaxie entsteht');
      return t > this.duration;
    },
  };
}

// ---------------------------------------------------------------- 6 · Das Auge des Universums
function cosmicEye() {
  let pts;
  return {
    id: 'h-eye', title: 'Das Auge des Universums', sub: 'alles, was existiert, ist ein Teil davon',
    notes: ['Es hat dich die ganze Zeit gesehen.', 'Und jetzt öffnet es sich.'],
    duration: 80, bgPos: new V(), hideBg: true, exposure: 0, mood: 'dark',
    init(ctx) {
      ctx.camera.near = 0.1; ctx.camera.far = 5000; ctx.camera.updateProjectionMatrix();
      const n = 120000;
      const from = new Float32Array(n * 3), to = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
      const R = () => Math.random();
      for (let i = 0; i < n; i++) {
        from[i * 3] = (R() * 2 - 1) * 300; from[i * 3 + 1] = (R() * 2 - 1) * 300; from[i * 3 + 2] = (R() * 2 - 1) * 300;
        const kind = R();
        let x, y, c;
        if (kind < 0.35) { // Lidkontur
          x = (R() * 2 - 1) * 200; const lid = 85 * Math.pow(1 - (x / 200) ** 2, 0.85); y = (R() < 0.5 ? 1 : -1) * lid + (R() - 0.5) * 6; c = [0.8, 0.75, 0.7];
        } else if (kind < 0.8) { // Iris
          const a = R() * Math.PI * 2, r = 22 + Math.sqrt(R()) * 52; x = Math.cos(a) * r; y = Math.sin(a) * r; c = r > 66 ? [1, 0.5, 0.2] : [0.95, 0.15, 0.08];
        } else { // Lederhaut
          x = (R() * 2 - 1) * 190; const lid = 85 * Math.pow(1 - (x / 200) ** 2, 0.85); y = (R() * 2 - 1) * lid; c = [0.55, 0.5, 0.45];
          if (x * x + y * y < 74 * 74) { x *= 1.6; }
        }
        to[i * 3] = x; to[i * 3 + 1] = y; to[i * 3 + 2] = (R() - 0.5) * 10;
        const b = 0.3 + R() * 0.5;
        col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
        size[i] = 1.3 + R();
      }
      pts = makePoints(from, col, size);
      this.from = from; this.to = to; this.cur = new Float32Array(from);
      pts.geometry.setAttribute('position', new THREE.BufferAttribute(this.cur, 3));
      ctx.group.add(pts);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / this.duration, 1);
      const m = ease(sm(k, 0.1, 0.65));
      const open = sm(k, 0.65, 0.85);
      const f = this.from, to = this.to, c = this.cur;
      for (let i = 0; i < c.length; i += 3) {
        const ty = to[i + 1] * (0.08 + 0.92 * open);
        c[i] = f[i] + (to[i] - f[i]) * m;
        c[i + 1] = f[i + 1] + (ty - f[i + 1]) * m;
        c[i + 2] = f[i + 2] + (to[i + 2] - f[i + 2]) * m;
      }
      pts.geometry.attributes.position.needsUpdate = true;
      pts.material.uniforms.uPx.value = ctx.px();
      pts.material.uniforms.uBright.value = 0.8 + open * 0.6;
      setCam(ctx, new V(Math.sin(t * 0.05) * 30, Math.cos(t * 0.04) * 15, 520 - 160 * ease(k)), new V(0, 0, 0), dt, t, 1);
      if (k > 0.86 && !this.stared) { this.stared = true; ctx.horror?.fx('glitch', 0.6); ctx.horror?.sting(); }
      ctx.horror?.hold('dark', sm(k, 0.8, 1.0) * 0.8);
      return t > this.duration;
    },
  };
}

export const horrorTourStops = [() => watched(), () => pursuer(), () => planetEater(), () => starDrinker(), () => galaxyWeaver(), () => cosmicEye()];
