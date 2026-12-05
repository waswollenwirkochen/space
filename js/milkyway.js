import * as THREE from '../vendor/three.module.min.js';
import { GLSL_NOISE } from './noise.js';

// Hintergrund: Band der Milchstraße (prozedural) + sehr ferne, schwache Sterne.
// Koordinaten: +X = Richtung galaktisches Zentrum, +Y = galaktischer Nordpol.

const skyVertex = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
}
`;

const skyFragment = /* glsl */ `
uniform float uIntensity;
uniform float uExposure;
in vec3 vDir;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec3 dir = normalize(vDir);
  float b = asin(clamp(dir.y, -1.0, 1.0));
  float l = atan(-dir.z, dir.x);
  float cl = cos(l);
  float width = 0.10 + 0.07 * max(cl, 0.0);
  float bw = b / width;
  float band = exp(-bw * bw);
  float bulge = exp(-(l * l) / 0.30 - (b * b) / 0.030);
  float clouds = fbm(dir * 5.0);
  float fine = fbm(dir * 18.0 + 3.0);
  float dust = fbm(dir * 9.0 + 11.0);
  float rb = (b - 0.01) / 0.045;
  float rift = smoothstep(0.42, 0.72, dust) * exp(-rb * rb);
  float I = band * (0.35 + 0.9 * clouds * fine) * (0.55 + 0.45 * max(cl, 0.0))
          + bulge * (0.5 + 0.7 * clouds);
  I *= 1.0 - 0.8 * rift;
  vec3 cool = vec3(0.72, 0.80, 1.0);
  vec3 warm = vec3(1.0, 0.86, 0.68);
  vec3 col = mix(cool, warm, clamp(bulge * 1.5 + 0.25 * max(cl, 0.0), 0.0, 1.0)) * I;
  // sehr schwacher, bläulicher Nebelschimmer abseits des Bandes
  col += vec3(0.25, 0.3, 0.5) * 0.04 * pow(fbm(dir * 3.0 + 20.0), 3.0);
  fragColor = vec4(col * uIntensity * uExposure, 1.0);
}
`;

const farVertex = /* glsl */ `
in vec3 color;
in float bright;
uniform float uPx;
uniform float uExposure;
out vec3 vColor;
out float vA;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
  vColor = color;
  vA = bright * uExposure;
  gl_PointSize = 2.2 * uPx;
}
`;

const farFragment = /* glsl */ `
in vec3 vColor;
in float vA;
out vec4 fragColor;
void main() {
  vec2 pc = gl_PointCoord - 0.5;
  float a = exp(-dot(pc, pc) * 22.0) * vA;
  fragColor = vec4(vColor * a, 1.0);
}
`;

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function createSky() {
  const group = new THREE.Group();

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(10, 64, 32),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms: { uIntensity: { value: 0.11 }, uExposure: { value: 1 } },
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  group.add(sky);

  // ferne Sterne, gehäuft entlang der Milchstraßenebene
  const R = rand(42);
  const N = 45000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const bri = new Float32Array(N);
  let i = 0;
  while (i < N) {
    const u = R() * 2 - 1;
    const phi = R() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const x = s * Math.cos(phi), y = u, z = s * Math.sin(phi);
    const b = Math.asin(y);
    const l = Math.atan2(-z, x);
    const p = 0.12 + 0.88 * Math.exp(-Math.pow(b / 0.16, 2)) * (0.6 + 0.4 * Math.max(Math.cos(l), 0));
    if (R() > p) continue;
    pos[i * 3] = x * 9; pos[i * 3 + 1] = y * 9; pos[i * 3 + 2] = z * 9;
    const warm = R();
    col[i * 3] = 0.85 + 0.15 * warm;
    col[i * 3 + 1] = 0.85 + 0.05 * warm;
    col[i * 3 + 2] = 1.0 - 0.25 * warm;
    bri[i] = 0.04 + Math.pow(R(), 4) * 0.4;
    i++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('bright', new THREE.BufferAttribute(bri, 1));
  const far = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: farVertex,
      fragmentShader: farFragment,
      uniforms: { uPx: { value: 1 }, uExposure: { value: 1 } },
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    })
  );
  far.frustumCulled = false;
  far.renderOrder = -1;
  group.add(far);

  return {
    group,
    setExposure(e) {
      sky.material.uniforms.uExposure.value = e;
      far.material.uniforms.uExposure.value = e;
    },
    setPx(px) { far.material.uniforms.uPx.value = px; },
    intensity() { return sky.material.uniforms.uIntensity.value; },
    setIntensity(v) { sky.material.uniforms.uIntensity.value = v; },
  };
}
