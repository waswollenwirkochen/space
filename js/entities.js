import * as THREE from '../vendor/three.module.min.js';
import { GLSL_NOISE } from './noise.js';

// Kosmische Entitäten: Billboards (Auge, Schatten, Lichtwesen), ein geometrisches
// Objekt und Bildschirmeffekte (Bildstörung, Risse, Tentakel vom Rand).
// Alle Billboards nutzen vormultipliziertes Alpha, damit Schwärze Sterne verdecken kann.

const PREMUL = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  transparent: true,
  depthTest: false,
  depthWrite: false,
};

const billboardVertex = /* glsl */ `
uniform vec3 uCenter;
uniform float uSize;
uniform float uRot;
uniform float uAspectY;
out vec2 vUv;
void main() {
  vUv = position.xy;
  vec4 c = viewMatrix * vec4(uCenter, 1.0);
  float cr = cos(uRot), sr = sin(uRot);
  vec2 o = vec2(cr * position.x - sr * position.y, sr * position.x + cr * position.y);
  c.xy += o * uSize * vec2(1.0, uAspectY);
  if (c.z > 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * c;
  gl_Position.z = 0.0;
}
`;

// ---------------------------------------------------------------- Auge
const eyeFragment = /* glsl */ `
uniform float uOpen;
uniform float uTime;
uniform float uAlpha;
uniform vec2 uLook;
uniform vec3 uIris;
in vec2 vUv;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec2 p = vUv;
  float x = p.x;
  float lid = uOpen * 0.5 * pow(max(1.0 - x * x, 0.0), 0.85);
  float inEye = lid > 0.004 ? smoothstep(lid, lid - 0.015, abs(p.y)) : 0.0;
  vec2 q = p - uLook * 0.22;
  float r = length(q);
  // Lederhaut mit Adern
  vec3 sclera = vec3(0.42, 0.36, 0.28) * (0.35 + 0.65 * (1.0 - r * 0.9)) * (0.8 + 0.4 * vnoise(vec3(p * 3.0, 4.0)));
  float vein = smoothstep(0.9, 0.985, 1.0 - abs(vnoise(vec3(p * 7.0, 1.3)) * 2.0 - 1.0)) * smoothstep(0.25, 0.85, r);
  sclera = mix(sclera, vec3(0.5, 0.03, 0.04), vein * 0.9);
  float vein2 = smoothstep(0.95, 0.995, 1.0 - abs(vnoise(vec3(p * 15.0, 2.1)) * 2.0 - 1.0)) * smoothstep(0.35, 0.9, r);
  sclera = mix(sclera, vec3(0.35, 0.02, 0.03), vein2 * 0.7);
  // Iris mit Fasern
  float ir = 0.34;
  float iris = smoothstep(ir, ir - 0.012, r);
  float ang = atan(q.y, q.x);
  float fib = 0.55 + 0.45 * vnoise(vec3(ang * 9.0, r * 18.0, uTime * 0.15));
  vec3 icol = uIris * fib * (0.5 + 1.1 * smoothstep(ir, 0.05, r));
  icol += uIris * exp(-abs(r - ir) * 70.0) * 0.6;
  // Schlitzpupille
  float pw = 0.04 + 0.07 * (0.5 + 0.5 * sin(uTime * 0.6));
  float pupil = smoothstep(1.0, 0.85, length(vec2(q.x / pw, q.y / 0.27)));
  vec3 col = mix(sclera, icol, iris);
  col = mix(col, vec3(0.0), pupil);
  col += vec3(1.0, 0.95, 0.9) * exp(-dot(q - vec2(-0.1, 0.11), q - vec2(-0.1, 0.11)) * 900.0) * 0.9;
  col *= mix(0.15, 1.0, smoothstep(lid, lid * 0.3, abs(p.y)));
  col *= 0.75;
  // dunkle Augenhöhle und glühender Lidrand
  float socket = smoothstep(1.0, 0.55, length(p * vec2(1.0, 2.0))) * (1.0 - inEye) * smoothstep(0.0, 0.3, uOpen);
  float rim = exp(-abs(abs(p.y) - lid) * 50.0) * pow(max(1.0 - x * x, 0.0), 1.5) * step(0.004, lid);
  vec3 outc = col * inEye + vec3(0.7, 0.12, 0.25) * rim * 0.7;
  float a = clamp(inEye + socket * 0.85 + rim * 0.3, 0.0, 1.0);
  fragColor = vec4(outc * uAlpha, a * uAlpha);
}
`;

// ---------------------------------------------------------------- Schatten-Wesen
const shadowFragment = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uEyes;
uniform float uSeed;
in vec2 vUv;
out vec4 fragColor;
${GLSL_NOISE}
float segd(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
void main() {
  vec2 p = vUv;
  // Körper: schiefes Oval mit Kopf
  float body = length((p - vec2(0.0, 0.15)) / vec2(0.32, 0.42)) - 1.0;
  body = min(body, length((p - vec2(0.03, 0.62)) / vec2(0.17, 0.15)) - 1.0);
  float d = body * 0.3;
  // Tentakel nach unten und zur Seite
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float a0 = -1.57 + (fi - 4.0) * 0.32 + sin(uSeed + fi) * 0.1;
    vec2 pos = vec2(0.0, -0.05) + vec2(cos(a0), sin(a0)) * 0.25;
    vec2 dir = vec2(cos(a0), sin(a0));
    float w = 0.055;
    for (int s = 0; s < 7; s++) {
      float fs = float(s);
      float wav = sin(uTime * 0.6 + fi * 1.7 + fs * 0.8) * 0.5;
      vec2 nd = normalize(dir + vec2(-dir.y, dir.x) * wav * 0.6);
      vec2 np = pos + nd * 0.11;
      d = min(d, segd(p, pos, np) - w * (1.0 - fs / 7.5));
      pos = np; dir = nd;
    }
  }
  d += (vnoise(vec3(p * 9.0, uSeed)) - 0.5) * 0.02;
  float inside = smoothstep(0.004, -0.004, d);
  float rim = exp(-max(d, 0.0) * 45.0) * (1.0 - inside);
  vec3 col = vec3(0.35, 0.1, 0.55) * rim * 0.45;
  // Augen, die manchmal aufglühen
  float e = exp(-dot(p - vec2(-0.05, 0.64), p - vec2(-0.05, 0.64)) * 3000.0) + exp(-dot(p - vec2(0.1, 0.64), p - vec2(0.1, 0.64)) * 3000.0);
  col += vec3(1.0, 0.15, 0.05) * e * uEyes * 2.5;
  float a = clamp(inside + rim * 0.25, 0.0, 1.0);
  fragColor = vec4(col * uAlpha, a * uAlpha);
}
`;

// ---------------------------------------------------------------- Lichtwesen
const lightFragment = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform vec3 uC1;
uniform vec3 uC2;
in vec2 vUv;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec2 p = vUv;
  float pulse = 0.85 + 0.15 * sin(uTime * 1.3);
  // Glocke
  vec2 b = (p - vec2(0.0, 0.35)) / vec2(0.5 * pulse, 0.35);
  float bell = length(b);
  float dome = smoothstep(1.0, 0.92, bell) * step(-0.15, b.y);
  float rimB = exp(-abs(bell - 1.0) * 25.0) * step(-0.2, b.y);
  vec3 col = uC1 * rimB * 3.0 + uC2 * dome * 0.6 * (0.6 + 0.6 * vnoise(vec3(p * 6.0, uTime * 0.2)));
  // inneres Organ
  col += mix(uC2, vec3(1.0), 0.3) * exp(-dot(p - vec2(0.0, 0.4), p - vec2(0.0, 0.4)) * 25.0) * (0.6 + 0.4 * sin(uTime * 2.1));
  // Tentakel / Fäden
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float x0 = (fi / 11.0 - 0.5) * 0.85 * pulse;
    float y = p.y;
    if (y < 0.12 && y > -0.95) {
      float off = sin(y * 6.0 - uTime * 1.2 + fi) * 0.05 * (0.12 - y);
      float dd = abs(p.x - x0 - off);
      float fade = smoothstep(-0.95, -0.2, y);
      col += mix(uC1, uC2, fi / 11.0) * (exp(-dd * 160.0) * 1.6 + exp(-dd * 30.0) * 0.25) * fade;
    }
  }
  float sparkle = step(0.985, vnoise(vec3(p * 40.0, floor(uTime * 3.0)))) * dome;
  col += vec3(1.0) * sparkle;
  fragColor = vec4(col * uAlpha, clamp(dome * 0.15, 0.0, 1.0) * uAlpha);
}
`;

function billboard(fragment, uniforms) {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: billboardVertex, fragmentShader: fragment,
    uniforms: {
      uCenter: { value: new THREE.Vector3(0, 0, -10) }, uSize: { value: 1 }, uRot: { value: 0 }, uAspectY: { value: 1 },
      uTime: { value: 0 }, uAlpha: { value: 1 }, ...uniforms,
    },
    ...PREMUL,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return mesh;
}

export function createEye(irisColor = [0.9, 0.75, 0.15]) {
  return billboard(eyeFragment, { uOpen: { value: 0 }, uLook: { value: new THREE.Vector2() }, uIris: { value: new THREE.Vector3(...irisColor) } });
}
export function createShadow(seed = Math.random() * 10) {
  return billboard(shadowFragment, { uEyes: { value: 0 }, uSeed: { value: seed } });
}
export function createLightBeing(c1 = [0.3, 0.9, 1.0], c2 = [1.0, 0.35, 0.9]) {
  const m = billboard(lightFragment, { uC1: { value: new THREE.Vector3(...c1) }, uC2: { value: new THREE.Vector3(...c2) } });
  m.material.blending = THREE.AdditiveBlending;
  return m;
}

// Geometrisches Objekt: ineinander verschachtelte, gegenläufig rotierende Körper
export function createGeometric() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const lines = [];
  const shapes = [new THREE.IcosahedronGeometry(0.75, 0), new THREE.DodecahedronGeometry(1.05, 0), new THREE.OctahedronGeometry(1.45, 0), new THREE.IcosahedronGeometry(1.9, 1)];
  shapes.forEach((s, i) => {
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(s), new THREE.LineBasicMaterial({
      color: [0xc8a0ff, 0x80e0ff, 0xffd080, 0x9060ff][i], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    lines.push(l);
    g.add(l);
  });
  g.add(core);
  g.renderOrder = 10;
  g.traverse((o) => { o.frustumCulled = false; o.renderOrder = 10; });
  return {
    group: g,
    update(t, alpha) {
      lines.forEach((l, i) => {
        l.rotation.set(t * 0.13 * (i % 2 ? -1 : 1), t * 0.21 * (i + 1) * (i % 2 ? 1 : -1), t * 0.07 * i);
        l.material.opacity = alpha * (0.5 + 0.5 * Math.sin(t * 2 + i));
        const s = 1 + 0.08 * Math.sin(t * 1.3 + i * 2);
        l.scale.setScalar(s);
      });
      core.rotation.set(t * 0.4, t * 0.3, 0);
      core.visible = alpha > 0.05;
    },
  };
}

// ---------------------------------------------------------------- Bildschirmeffekte
const fxFragment = /* glsl */ `
uniform float uTime;
uniform float uAspect;
uniform float uGlitch;
uniform float uCrack;
uniform float uTent;
uniform float uDark;
uniform vec2 uImpact;
in vec2 vUv;
out vec4 fragColor;
${GLSL_NOISE}
float segd(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
void main() {
  vec2 uv = vUv * 0.5 + 0.5;
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec3 col = vec3(0.0);
  float a = 0.0;
  // Abdunkeln vom Rand her
  float vig = smoothstep(0.4, 1.6, length(p)) * uDark;
  a = max(a, vig);
  // Tentakel, die vom Bildrand hereingreifen
  if (uTent > 0.0) {
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float ang = fi * 1.047 + 0.4 + sin(fi * 3.1) * 0.3;
      vec2 base = vec2(cos(ang) * uAspect, sin(ang)) * 1.25;
      vec2 dir = -normalize(base);
      vec2 pos = base;
      float best = 10.0, bt = 0.0;
      float len = uTent * (0.75 + 0.25 * sin(fi * 2.3));
      for (int s = 0; s < 10; s++) {
        float fs = float(s) / 10.0;
        if (fs > len) break;
        float wav = sin(uTime * 1.5 + fi * 2.0 + fs * 6.0) * 0.6;
        vec2 nd = normalize(dir + vec2(-dir.y, dir.x) * wav);
        vec2 np = pos + nd * 0.17;
        float dd = segd(p, pos, np);
        if (dd < best) { best = dd; bt = fs; }
        pos = np; dir = nd;
      }
      float w = 0.16 * (1.0 - bt / max(len, 0.1)) + 0.015;
      float inside = smoothstep(w, w - 0.008, best);
      float sheen = exp(-abs(best - w * 0.4) * 80.0) * 0.25;
      float suck = step(0.75, vnoise(vec3(bt * 40.0, fi, 0.0))) * smoothstep(w * 0.6, 0.0, abs(best - w * 0.55)) * 0.4;
      col = mix(col, vec3(0.05, 0.02, 0.06) + vec3(0.35, 0.15, 0.4) * sheen + vec3(0.5, 0.3, 0.35) * suck, inside);
      a = max(a, inside);
    }
  }
  // Risse vom Einschlagpunkt
  if (uCrack > 0.0) {
    vec2 q = (p - uImpact) * 7.0;
    vec2 cell = floor(q), f = fract(q);
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 r = o + h2(cell + o) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    float edge = smoothstep(0.06, 0.0, sqrt(d2) - sqrt(d1));
    float reach = smoothstep(uCrack * 1.6, uCrack * 1.6 - 0.3, length(p - uImpact));
    float radial = smoothstep(0.02, 0.0, abs(fract(atan(p.y - uImpact.y, p.x - uImpact.x) * 2.5) - 0.5) * length(p - uImpact) * 0.6);
    float c = max(edge, radial * 0.8) * reach;
    col = mix(col, vec3(0.85, 0.9, 1.0), c * 0.8);
    a = max(a, c * 0.85);
  }
  // Bildstörung: farbige Streifen, schwarze Blöcke, Rauschen
  if (uGlitch > 0.0) {
    float band = step(0.82, vnoise(vec3(0.0, uv.y * 40.0, floor(uTime * 24.0)))) * uGlitch;
    float block = step(0.9, vnoise(vec3(floor(uv * vec2(14.0, 28.0)), floor(uTime * 15.0)))) * uGlitch;
    float noise = hash3(vec3(uv * 300.0, floor(uTime * 30.0))) * uGlitch * 0.35;
    vec3 tint = vec3(step(0.5, fract(uv.y * 80.0 + uTime * 9.0)), 0.2, step(0.5, fract(uv.y * 77.0 - uTime * 7.0)));
    col = mix(col, tint * 0.9, band * 0.7);
    col += vec3(noise);
    a = max(a, max(band * 0.6, block));
    col = mix(col, vec3(0.0), block);
  }
  fragColor = vec4(col, clamp(a, 0.0, 1.0));
}
`;

export function createScreenFx() {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `out vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: fxFragment,
    uniforms: {
      uTime: { value: 0 }, uAspect: { value: 1 }, uGlitch: { value: 0 }, uCrack: { value: 0 }, uTent: { value: 0 }, uDark: { value: 0 },
      uImpact: { value: new THREE.Vector2(0.2, 0.1) },
    },
    ...PREMUL,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  quad.renderOrder = 20;
  return { mesh: quad, u: mat.uniforms };
}
