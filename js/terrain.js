import * as THREE from '../vendor/three.module.min.js';
import { GLSL_NOISE } from './noise.js';

// Endlose Landschaft, die mit der Kamera mitwandert. Höhen kommen aus Rauschen
// im Shader; optional ein mäandernder Canyon. Einheit: km.

const COMMON = /* glsl */ `
${GLSL_NOISE}
uniform float uScale;
uniform float uAmp;
uniform float uCanyon;    // Tiefe des Canyons (km), 0 = keiner
uniform float uCanyonW;
uniform float uSeed;
float canyonX(float z) { return sin(z * 0.013) * 9.0 + sin(z * 0.031 + 1.7) * 4.0; }
float ridged(vec3 p) { return 1.0 - abs(vnoise(p) * 2.0 - 1.0); }
float height(vec2 xz) {
  vec3 p = vec3(xz * uScale, uSeed);
  float h = fbm(p * 0.6) * 1.0 + ridged(p * 1.7) * 0.35 + ridged(p * 4.5) * 0.1 + vnoise(p * 12.0) * 0.03;
  h *= uAmp;
  if (uCanyon > 0.0) {
    float dx = xz.x - canyonX(xz.y);
    float w = uCanyonW * (0.8 + 0.4 * vnoise(vec3(xz.y * 0.02, 3.0, 1.0)));
    float c = smoothstep(w, w * 0.35, abs(dx));
    float terr = floor(c * 4.0 + vnoise(vec3(xz * 0.3, 2.0)) * 0.6) / 4.0; // Stufen in den Wänden
    h = h * (1.0 - 0.75 * c) - uCanyon * mix(c, terr, 0.18);
  }
  return h;
}
`;

const vertex = /* glsl */ `
uniform vec2 uOrigin;
out vec3 vW;
out float vH;
${COMMON}
void main() {
  vec3 p = position;
  p.xz += uOrigin;
  float h = height(p.xz);
  p.y = h;
  vH = h;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const fragment = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uC1;   // Tiefland
uniform vec3 uC2;   // Hang / Fels
uniform vec3 uC3;   // Höhen / Staub / Eis
uniform vec3 uFog;
uniform float uFogDist;
uniform float uLight;
uniform float uStrata;
in vec3 vW;
in float vH;
out vec4 fragColor;
${COMMON}
void main() {
  float e = 0.03;
  float hx = height(vW.xz + vec2(e, 0.0)) - height(vW.xz - vec2(e, 0.0));
  float hz = height(vW.xz + vec2(0.0, e)) - height(vW.xz - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx, 2.0 * e, -hz));
  float slope = 1.0 - n.y;
  float hn = vH / max(uAmp, 0.01);
  vec3 col = mix(uC1, uC3, smoothstep(0.2, 0.9, hn + (vnoise(vW * 0.8) - 0.5) * 0.3));
  col = mix(col, uC2, smoothstep(0.08, 0.35, slope));
  col *= 0.85 + 0.3 * vnoise(vW * 3.0);
  col *= 0.88 + 0.24 * vnoise(vW * 22.0);
  col *= 1.0 - uStrata * (0.5 + 0.5 * sin(vH * 7.0 + vnoise(vW * 0.5) * 2.0)) * smoothstep(0.15, 0.5, slope);
  float diff = max(dot(n, uSun), 0.0);
  float shade = smoothstep(-0.05, 0.25, dot(n, uSun));
  vec3 lit = col * (diff * 1.7 * shade + 0.06) * uLight;
  float d = length(vW - cameraPosition);
  float fog = 1.0 - exp(-d / uFogDist);
  vec3 c = mix(lit, uFog, fog);
  fragColor = vec4(pow(c / (1.0 + c), vec3(1.0 / 2.2)), 1.0);
}
`;

// Himmel mit Sonne/Stern und optionalen Planetenscheiben
const skyVertex = /* glsl */ `
out vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, 0.0, p.w); }
`;
const skyFragment = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunCol;
uniform float uSunSize;
uniform float uHaze;     // Deckkraft des Himmels (0 = schwarzer Himmel mit Sternen)
uniform vec4 uPl[3];     // Richtung + Winkelradius
uniform vec3 uPlCol[3];
in vec3 vDir;
out vec4 fragColor;
void main() {
  vec3 d = normalize(vDir);
  float alt = d.y;
  float s = max(dot(d, uSun), 0.0);
  vec3 sky = mix(uHorizon, uZenith, smoothstep(-0.02, 0.5, alt));
  sky += uSunCol * pow(s, 8.0) * 0.5 + uSunCol * pow(s, 60.0) * 0.6;
  float a = uHaze * smoothstep(-0.1, 0.02, alt + 0.1);
  vec3 col = sky * a;
  // Sonnenscheibe
  float disk = smoothstep(cos(uSunSize * 1.04), cos(uSunSize), s);
  col += uSunCol * disk * 3.0 + uSunCol * exp((s - 1.0) * 400.0 / max(uSunSize * 30.0, 0.05)) * 0.8;
  float cover = max(a, disk);
  // Planeten am Himmel (beleuchtet von der Sonne)
  for (int i = 0; i < 3; i++) {
    if (uPl[i].w <= 0.0) continue;
    vec3 c = normalize(uPl[i].xyz);
    float cd = dot(d, c);
    float r = cos(uPl[i].w);
    if (cd > r) {
      vec3 q = d - c * cd;
      float x = length(q) / sin(uPl[i].w);
      vec3 nrm = normalize(-c * sqrt(max(1.0 - x * x, 0.0)) + q / sin(uPl[i].w));
      float lit = max(dot(nrm, uSun), 0.0);
      col = uPlCol[i] * (lit * 1.1 + 0.02);
      cover = 1.0;
    }
  }
  col = col / (1.0 + col);
  fragColor = vec4(pow(col, vec3(1.0 / 2.2)), cover);
}
`;

export function createTerrain(opt) {
  const size = opt.size ?? 160, seg = opt.segments ?? 320;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const u = {
    uOrigin: { value: new THREE.Vector2() },
    uScale: { value: opt.scale ?? 0.08 }, uAmp: { value: opt.amp ?? 3 },
    uCanyon: { value: opt.canyon ?? 0 }, uCanyonW: { value: opt.canyonW ?? 6 }, uSeed: { value: opt.seed ?? 1 },
    uSun: { value: opt.sun.clone().normalize() },
    uC1: { value: new THREE.Vector3(...opt.c1) }, uC2: { value: new THREE.Vector3(...opt.c2) }, uC3: { value: new THREE.Vector3(...opt.c3) },
    uFog: { value: new THREE.Vector3(...opt.fog) }, uFogDist: { value: opt.fogDist ?? 40 }, uLight: { value: opt.light ?? 1 }, uStrata: { value: opt.strata ?? 0 },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms: u }));
  mesh.frustumCulled = false;

  const pl = [0, 1, 2].map((i) => opt.planets?.[i] ? new THREE.Vector4(...opt.planets[i].dir.clone().normalize().toArray(), opt.planets[i].size) : new THREE.Vector4(0, 1, 0, 0));
  const plc = [0, 1, 2].map((i) => new THREE.Vector3(...(opt.planets?.[i]?.color || [1, 1, 1])));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5, 64, 32), new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: skyVertex, fragmentShader: skyFragment,
    uniforms: {
      uSun: u.uSun, uZenith: { value: new THREE.Vector3(...opt.zenith) }, uHorizon: { value: new THREE.Vector3(...opt.horizon) },
      uSunCol: { value: new THREE.Vector3(...opt.sunColor) }, uSunSize: { value: opt.sunSize ?? 0.005 }, uHaze: { value: opt.haze ?? 1 },
      uPl: { value: pl }, uPlCol: { value: plc },
    },
    side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -3;

  // CPU-Version der Höhe (für Kamerahöhe über Grund) – grob angenähert über Abtasten im Shader nicht möglich,
  // daher nur Canyon-Mitte und Grundniveau
  const canyonX = (z) => Math.sin(z * 0.013) * 9 + Math.sin(z * 0.031 + 1.7) * 4;

  return {
    mesh, sky, canyonX,
    follow(camera) {
      const step = size / seg;
      u.uOrigin.value.set(Math.round(camera.position.x / step) * step, Math.round(camera.position.z / step) * step);
      sky.position.copy(camera.position);
    },
  };
}
