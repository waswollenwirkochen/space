import * as THREE from '../vendor/three.module.min.js';
import { GLSL_COLOR } from './color.js';

// Lädt den vorverarbeiteten HYG-Katalog: uint32 Anzahl, dann je Stern
// float32 x, y, z (Parsec, galaktisch ausgerichtet), absolute Helligkeit, B-V
export async function loadStars(url) {
  const res = await fetch(url);
  const buf = await res.arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  return { n, data: new Float32Array(buf, 4, n * 5) };
}

const vertex = /* glsl */ `
in vec2 star; // x = absolute Helligkeit, y = B-V
uniform float uPx;
uniform float uExposure;
uniform float uLimit;
uniform float uMaxSize;
uniform int uHideA;
uniform int uHideB;
uniform float uHideFadeA;
uniform float uHideFadeB;
uniform float uDie;
uniform vec3 uZen;
uniform float uExt;
out vec3 vColor;
out float vAlpha;
out float vQ;
out float vS;
out float vH;
${GLSL_COLOR}
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = max(length(mv.xyz), 1e-12);
  float m = star.x + 5.0 * log2(d) * 0.30103 - 5.0;
  float flux = exp2(-1.328771 * (m - uLimit)) * uExposure;
  if (uExt > 0.0) {
    // Extinktion in der Erdatmosphäre: Sterne am Horizont werden schwächer
    vec3 wd = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
    float sa = dot(wd, uZen);
    flux *= sa < -0.01 ? 0.0 : exp(-uExt * (1.0 / (max(sa, 0.0) + 0.06) - 1.0));
  }
  if (gl_VertexID == uHideA) flux *= uHideFadeA;
  if (gl_VertexID == uHideB) flux *= uHideFadeB;
  if (uDie > 0.0) {
    float h = fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453);
    flux *= smoothstep(uDie, uDie + 0.04, h);
  }
  if (mv.z > 0.0 || flux < 0.05) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  gl_Position = projectionMatrix * mv;
  gl_Position.z = 0.0;
  float f1 = max(flux, 1.0);
  float s = 0.75 * uPx * pow(f1, 0.16);
  float h = clamp(log(f1) / 7.5, 0.0, 1.0);
  float q = min(6.0 * s * (1.0 + 5.0 * h), uMaxSize);
  vS = s; vH = h; vQ = q;
  vAlpha = min(pow(flux, 1.15), 1.0);
  vColor = bvToRGB(star.y);
  gl_PointSize = q;
}
`;

const fragment = /* glsl */ `
uniform float uPx;
uniform float uSpikes;
in vec3 vColor;
in float vAlpha;
in float vQ;
in float vS;
in float vH;
out vec4 fragColor;
void main() {
  vec2 pc = gl_PointCoord - 0.5;
  vec2 rp = pc * vQ;
  float r = length(rp);
  float core = exp(-dot(rp, rp) / (2.0 * vS * vS));
  float halo = vH * 0.28 * exp(-r / (vQ * 0.11));
  float spike = 0.0;
  if (vH > 0.55) {
    float w = 0.55 * uPx;
    float fall = pow(max(1.0 - r / (vQ * 0.5), 0.0), 2.5);
    spike = (exp(-abs(rp.y) / w) + exp(-abs(rp.x) / w)) * fall * (vH - 0.55) * 0.9 * uSpikes;
  }
  float edge = smoothstep(0.5, 0.38, length(pc));
  float a = (core + halo + spike) * vAlpha * edge;
  fragColor = vec4(vColor * a, 1.0);
}
`;

export function createStarfield(stars) {
  const geo = new THREE.BufferGeometry();
  const ib = new THREE.InterleavedBuffer(stars.data, 5);
  geo.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  geo.setAttribute('star', new THREE.InterleavedBufferAttribute(ib, 2, 3));
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uPx: { value: 1 },
      uExposure: { value: 1 },
      uLimit: { value: 6.2 },
      uMaxSize: { value: 128 },
      uHideA: { value: -1 },
      uHideB: { value: -1 },
      uHideFadeA: { value: 1 },
      uHideFadeB: { value: 1 },
      uSpikes: { value: 1 },
      uDie: { value: 0 },
      uZen: { value: new THREE.Vector3(0, 1, 0) },
      uExt: { value: 0 },
    },
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}
