import * as THREE from '../vendor/three.module.min.js';
import { GLSL_NOISE } from './noise.js';

// Vollbild-Überlagerung für den Warp-Sprung zwischen zwei Stationen.
// Realistisch: weiße Sternstreifen. Fantastisch: farbiger Tunnel.

const vertex = /* glsl */ `
out vec2 vUv;
void main() { vUv = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragment = /* glsl */ `
uniform float uK;        // Intensität 0..1
uniform float uTime;
uniform float uAspect;
uniform float uFantasy;  // 0 = realistisch, 1 = fantastisch
in vec2 vUv;
out vec4 fragColor;
${GLSL_NOISE}
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float r = length(p);
  float a = atan(p.y, p.x);
  float k = uK;
  // radiale Streifen, die nach außen rasen
  float lanes = 180.0;
  float lane = floor((a / 6.28318 + 0.5) * lanes);
  float rnd = hash3(vec3(lane, 1.7, 3.1));
  float speed = 1.5 + 3.0 * rnd;
  float z = fract(rnd * 7.0 + uTime * speed * (0.3 + 1.6 * k) - 0.6 / (r + 0.15));
  float len = 0.06 + 0.5 * k * k;
  float streak = smoothstep(len, 0.0, abs(z - 0.5)) * smoothstep(0.03, 0.35, r);
  float lw = abs(fract((a / 6.28318 + 0.5) * lanes) - 0.5);
  streak *= smoothstep(0.5, 0.15, lw) * step(0.55, hash3(vec3(lane, 9.1, 2.2)) + k * 0.35);
  vec3 cReal = vec3(0.75, 0.85, 1.0);
  vec3 cFan = hue(fract(a / 6.28318 + uTime * 0.05 + r * 0.3)) * 1.2 + 0.15;
  vec3 col = mix(cReal, cFan, uFantasy) * streak * (0.35 + 1.4 * k);
  // Tunnelwände im Fantasiemodus
  float tunnel = fbm(vec3(a * 3.0, 0.8 / (r + 0.05) - uTime * 2.5, 1.0));
  col += uFantasy * hue(fract(tunnel * 0.6 + uTime * 0.03)) * pow(tunnel, 3.0) * k * 1.6 * smoothstep(0.1, 0.9, r);
  // heller Kern + Blitz auf dem Höhepunkt
  col += mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.85, 1.0), uFantasy) * (exp(-r * 6.0) * k * 1.2);
  col += vec3(1.0) * pow(k, 8.0) * 0.6;
  fragColor = vec4(col * k, 1.0);
}
`;

export function createWarp() {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { uK: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uFantasy: { value: 0 } },
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.Camera();
  return {
    scene, cam,
    set(k, time, aspect, fantasy) {
      mat.uniforms.uK.value = k;
      mat.uniforms.uTime.value = time;
      mat.uniforms.uAspect.value = aspect;
      mat.uniforms.uFantasy.value = fantasy;
      quad.visible = k > 0.001;
    },
  };
}
