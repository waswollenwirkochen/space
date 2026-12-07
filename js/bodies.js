import * as THREE from '../vendor/three.module.min.js';
import { GLSL_NOISE } from './noise.js';

// Planeten, Monde, Ringe – mit einfacher, aber stimmiger Beleuchtung durch die Sonne.

const loader = new THREE.TextureLoader();
const cache = new Map();
export function tex(name) {
  if (!cache.has(name)) {
    const t = loader.load(`textures/${name}`);
    t.anisotropy = 4;
    t.wrapS = THREE.RepeatWrapping;
    cache.set(name, t);
  }
  return cache.get(name);
}

const planetVertex = /* glsl */ `
out vec3 vN;
out vec3 vW;
out vec2 vUv;
out vec3 vObj;
void main() {
  vUv = uv;
  vObj = normal;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const planetFragment = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uNight;
uniform sampler2D uClouds;
uniform vec3 uTint;
uniform vec3 uSun;
uniform float uHasMap;
uniform float uHasNight;
uniform float uHasClouds;
uniform float uCloudShift;
uniform vec3 uAtmo;
uniform float uAtmoK;
uniform float uLimb;
uniform float uBright;
// Schatten eines Rings (Saturn) auf dem Planeten
uniform vec3 uRingN;
uniform vec2 uRingR;
uniform sampler2D uRing;
uniform float uHasRing;
uniform vec3 uCenter;
uniform float uProc;     // 0 = Textur, 1 = Gestein, 2 = Gasriese, 3 = Lava
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform float uSeed;
uniform float uTime;
uniform float uStorm;
in vec3 vN;
in vec3 vW;
in vec2 vUv;
in vec3 vObj;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  float ndl = dot(n, uSun);
  vec3 base = uHasMap > 0.5 ? texture(uMap, vUv).rgb : vec3(1.0);
  vec3 glowLava = vec3(0.0);
  if (uProc > 0.5) {
    vec3 o = normalize(vObj) * 2.0 + uSeed;
    if (uProc < 1.5) {
      float h = fbm(o * 1.5);
      base = mix(uC1, uC2, smoothstep(0.35, 0.65, h));
      base = mix(base, uC3, smoothstep(0.75, 0.92, abs(normalize(vObj).y) + (h - 0.5) * 0.3));
      base *= 0.85 + 0.3 * vnoise(o * 12.0);
    } else if (uProc < 2.5) {
      float lat = normalize(vObj).y;
      float bands = sin(lat * 18.0 + fbm(o * vec3(1.0, 4.0, 1.0)) * 3.0);
      base = mix(uC1, uC2, 0.5 + 0.5 * bands);
      base = mix(base, uC3, smoothstep(0.6, 0.9, fbm(o * vec3(3.0, 9.0, 3.0))) * 0.4);
    } else {
      float h = fbm(o * 2.0);
      float cracks = smoothstep(0.035, 0.0, abs(vnoise(o * 7.0) - 0.5)) * 0.5 + smoothstep(0.72, 0.9, h) * 0.45;
      base = mix(uC1, uC2, h);
      glowLava = uC3 * cracks * (0.5 + 0.5 * vnoise(o * 3.0 + 1.0)) * (0.55 + 0.45 * smoothstep(0.2, -0.3, ndl));
    }
  }
  base = pow(base * uTint, vec3(2.2));
  float diff = clamp((ndl + 0.04) / 1.04, 0.0, 1.0);
  float c = 0.0;
  if (uHasClouds > 0.5) c = texture(uClouds, vUv + vec2(uCloudShift, 0.0)).r;
  // Ringschatten
  if (uHasRing > 0.5 && ndl > 0.0) {
    float den = dot(uSun, uRingN);
    if (abs(den) > 1e-4) {
      float tt = dot(uCenter - vW, uRingN) / den;
      if (tt > 0.0) {
        vec3 hit = vW + uSun * tt - uCenter;
        float rr = length(hit);
        if (rr > uRingR.x && rr < uRingR.y) {
          float a = texture(uRing, vec2((rr - uRingR.x) / (uRingR.y - uRingR.x), 0.5)).a;
          diff *= 1.0 - 0.75 * a;
        }
      }
    }
  }
  vec3 col = base * diff * 1.35 * uBright;
  col = mix(col, vec3(0.95) * diff * 1.25, c * 0.9);
  if (uHasNight > 0.5) {
    vec3 lights = pow(texture(uNight, vUv).rgb, vec3(2.2));
    col += lights * vec3(1.0, 0.95, 0.88) * smoothstep(0.05, -0.2, ndl) * 1.8 * (1.0 - c * 0.7);
    if (uStorm > 0.0) {
      vec2 cell = floor(vUv * vec2(260.0, 130.0));
      float slot = floor(uTime * 4.0);
      float h = hash3(vec3(cell, slot));
      float flash = step(0.99935, h) * pow(1.0 - fract(uTime * 4.0), 2.0) * smoothstep(0.75, 0.25, abs(vUv.y - 0.5) * 2.0);
      col += vec3(0.75, 0.8, 1.0) * flash * (0.4 + c) * 6.0 * smoothstep(0.0, -0.15, ndl) * uStorm;
    }
  }
  col += pow(glowLava, vec3(2.2)) * 1.5;
  float nv = max(dot(n, v), 0.0);
  col *= mix(1.0, pow(nv, 0.4), uLimb);
  float fr = pow(1.0 - nv, 3.5);
  col += pow(uAtmo, vec3(2.2)) * fr * uAtmoK * smoothstep(-0.3, 0.5, ndl);
  col = col / (1.0 + col * 0.6);
  fragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
`;

const haloFragment = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uAtmo;
uniform float uAtmoK;
in vec3 vN;
in vec3 vW;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  // Rückseite der Hülle: am äußeren Rand 0, zum Planetenrand hin hell
  float glow = pow(abs(dot(n, v)), 2.5) * 1.6;
  float lit = smoothstep(-0.35, 0.45, dot(n, uSun));
  vec3 col = uAtmo * glow * lit * uAtmoK + vec3(0.1, 0.35, 0.15) * glow * 0.12 * (1.0 - lit) * uAtmoK;
  fragColor = vec4(col, 1.0);
}
`;

const ringFragment = /* glsl */ `
uniform sampler2D uRing;
uniform vec3 uSun;
uniform vec3 uCenter;
uniform float uPlanetR;
uniform vec2 uRingR;
uniform vec3 uRingN;
in vec3 vN;
in vec3 vW;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 rel = vW - uCenter;
  float r = length(rel);
  float u = (r - uRingR.x) / (uRingR.y - uRingR.x);
  if (u < 0.0 || u > 1.0) discard;
  vec4 t = texture(uRing, vec2(u, 0.5));
  // Schatten des Planeten auf dem Ring
  float b = dot(rel, uSun);
  float c = dot(rel, rel) - uPlanetR * uPlanetR;
  float disc = b * b - c;
  float shadow = (disc > 0.0 && -b - sqrt(disc) > 0.0) ? 0.08 : 1.0;
  // beleuchtete vs. unbeleuchtete Seite
  vec3 v = normalize(cameraPosition - vW);
  float sameSide = sign(dot(uSun, uRingN)) * sign(dot(v, uRingN));
  float light = sameSide > 0.0 ? 1.0 : 0.35;
  vec3 col = pow(t.rgb, vec3(2.2)) * 1.7 * shadow * light;
  col = col / (1.0 + col * 0.6);
  fragColor = vec4(pow(col, vec3(1.0 / 2.2)), t.a * 0.95);
}
`;

// Einen Himmelskörper erzeugen. Pol (Szenenrichtung) bestimmt die Achse.
export function createBody({
  radius, map = null, night = null, clouds = null, tint = [1, 1, 1], atmo = null, atmoK = 0,
  limb = 0.15, bright = 1, pole = new THREE.Vector3(0, 1, 0), ring = null, segments = 96, proc = null,
}) {
  const group = new THREE.Group();
  const qPole = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pole.clone().normalize());
  const uniforms = {
    uMap: { value: map ? tex(map) : null },
    uNight: { value: night ? tex(night) : null },
    uClouds: { value: clouds ? tex(clouds) : null },
    uTint: { value: new THREE.Vector3(...tint) },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uHasMap: { value: map ? 1 : 0 },
    uHasNight: { value: night ? 1 : 0 },
    uHasClouds: { value: clouds ? 1 : 0 },
    uCloudShift: { value: 0 },
    uAtmo: { value: new THREE.Vector3(...(atmo || [0, 0, 0])) },
    uAtmoK: { value: atmo ? atmoK : 0 },
    uLimb: { value: limb },
    uBright: { value: bright },
    uRingN: { value: pole.clone().normalize() },
    uRingR: { value: new THREE.Vector2(1, 2) },
    uRing: { value: null },
    uHasRing: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uProc: { value: proc ? { rock: 1, gas: 2, lava: 3 }[proc.type] : 0 },
    uC1: { value: new THREE.Vector3(...(proc?.c1 || [1, 1, 1])) },
    uC2: { value: new THREE.Vector3(...(proc?.c2 || [1, 1, 1])) },
    uC3: { value: new THREE.Vector3(...(proc?.c3 || [1, 1, 1])) },
    uSeed: { value: proc?.seed || 0 },
    uTime: { value: 0 },
    uStorm: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: planetVertex, fragmentShader: planetFragment, uniforms });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, segments, segments / 2), mat);
  group.add(sphere);

  let halo = null;
  if (atmo) {
    halo = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.06, 64, 32),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: planetVertex, fragmentShader: haloFragment,
        uniforms: { uSun: uniforms.uSun, uAtmo: { value: new THREE.Vector3(...atmo) }, uAtmoK: { value: atmoK } },
        side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      })
    );
    group.add(halo);
  }

  let ringMesh = null;
  if (ring) {
    const rIn = radius * ring[0], rOut = radius * ring[1];
    const rt = tex(ring[2]);
    rt.wrapS = THREE.ClampToEdgeWrapping;
    ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(rIn, rOut, 256, 1),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: planetVertex, fragmentShader: ringFragment,
        uniforms: {
          uRing: { value: rt }, uSun: uniforms.uSun, uCenter: uniforms.uCenter, uPlanetR: { value: radius },
          uRingR: { value: new THREE.Vector2(rIn, rOut) }, uRingN: uniforms.uRingN,
        },
        side: THREE.DoubleSide, transparent: true, depthWrite: false,
      })
    );
    // RingGeometry liegt in der XY-Ebene -> in die Äquatorebene (senkrecht zum Pol) drehen
    ringMesh.quaternion.copy(qPole).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    ringMesh.renderOrder = 1;
    group.add(ringMesh);
    uniforms.uRing.value = rt;
    uniforms.uRingR.value.set(rIn, rOut);
    uniforms.uHasRing.value = 1;
  }

  let spin = 0;
  return {
    group, radius, pole: pole.clone().normalize(), uniforms,
    // Richtung eines Punktes (Breite/Länge in Grad) im Koordinatensystem der Kugel
    localDir(lat, lon) {
      const la = lat * Math.PI / 180, ph = (lon + 180) * Math.PI / 180;
      return new THREE.Vector3(-Math.cos(ph) * Math.cos(la), Math.sin(la), Math.sin(ph) * Math.cos(la));
    },
    // Drehung so wählen, dass der Punkt local in Weltrichtung world zeigt
    spinToward(local, world) {
      const d = world.clone().applyQuaternion(qPole.clone().invert());
      const ang = (v) => Math.atan2(-v.z, v.x);
      this.setSpin(ang(d) - ang(local));
    },
    surfaceDir(lat, lon) { return this.localDir(lat, lon).applyQuaternion(sphere.quaternion); },
    setSpin(a) {
      spin = a;
      sphere.quaternion.copy(qPole).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a));
    },
    setSun(dir) { uniforms.uSun.value.copy(dir).normalize(); },
    update() { uniforms.uCenter.value.copy(group.position); },
    setCloudShift(s) { uniforms.uCloudShift.value = s; },
  };
}

// Kamerapfad um einen Körper: Basis aus Pol und Sonnenrichtung.
// az: Winkel um den Pol (0 = Richtung Sonne), el: Höhe über dem Äquator, d: Abstand in Radien
export function orbitPoint(center, radius, pole, sunDir, az, el, d, out = new THREE.Vector3()) {
  const up = pole.clone().normalize();
  const es = sunDir.clone().sub(up.clone().multiplyScalar(sunDir.dot(up))).normalize();
  const er = new THREE.Vector3().crossVectors(up, es);
  const ce = Math.cos(el);
  return out.copy(center)
    .addScaledVector(es, Math.cos(az) * ce * d * radius)
    .addScaledVector(er, Math.sin(az) * ce * d * radius)
    .addScaledVector(up, Math.sin(el) * d * radius);
}

export function lookQuat(from, target, up) {
  const m = new THREE.Matrix4().lookAt(from, target, up);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

export const ease = (x) => x * x * (3 - 2 * x);
