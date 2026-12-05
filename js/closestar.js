import * as THREE from '../vendor/three.module.min.js';
import { GLSL_NOISE } from './noise.js';

// Nahansicht eines Sterns: Scheibe mit Randverdunklung, Granulation, Korona.
// Wird als Billboard relativ zur Kamera gezeichnet (volle Genauigkeit in JS).

const GLOW = 70; // Billboard-Radius in Sternradien

const vertex = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = position.xy;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
}
`;

const fragment = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uFade;
uniform float uSeed;
uniform float uDisk;
uniform float uGlare;
in vec2 vUv;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  float disk = uDisk;
  float r = length(vUv);
  vec3 col = vec3(0.0);
  float x = max(r - disk, 0.0) / disk; // Höhe über der Oberfläche in Sternradien
  float inDisk = 1.0 - smoothstep(disk * (1.0 - 0.015), disk, r);
  if (inDisk > 0.0) {
    vec2 q = vUv / disk * 0.995;
    float mu = sqrt(max(1.0 - dot(q, q), 0.0));
    float limb = 0.35 + 0.65 * pow(mu, 0.7);
    vec3 sp = vec3(q * 9.0 / (0.4 + 0.6 * mu), uTime * 0.04 + uSeed);
    float gran = vnoise(sp) * 0.6 + vnoise(sp * 2.7) * 0.4;
    float spots = smoothstep(0.78, 0.86, fbm(vec3(q * 2.2, uSeed + uTime * 0.005)));
    vec3 base = mix(uColor, vec3(1.0), 0.35);
    col = base * limb * (0.86 + 0.28 * gran) * (1.0 - 0.6 * spots) * 1.05 * inDisk;
  }
  float ang = atan(vUv.y, vUv.x);
  float streamers = pow(vnoise(vec3(ang * 3.5, uSeed, uTime * 0.03)), 2.0) * 0.8
                  + pow(vnoise(vec3(ang * 11.0, uSeed + 4.0, uTime * 0.05)), 3.0) * 0.6;
  float corona = 1.1 * exp(-x * 2.2)
               + 0.30 * exp(-x * 0.35) * (0.5 + streamers)
               + 0.10 / (1.0 + x * 0.15);
  float outside = 1.0 - inDisk;
  col += uColor * corona * mix(0.35, 1.0, outside);
  col *= smoothstep(1.0, 0.55, r);
  // ferner, sehr heller Stern: Glanz in Bildschirmgröße statt in Sternradien
  col += uColor * uGlare * (exp(-r * 9.0) * 1.6 + exp(-r * 3.5) * 0.25 + exp(-abs(vUv.x) * 60.0) * exp(-abs(vUv.y) * 3.0) * 0.25 + exp(-abs(vUv.y) * 60.0) * exp(-abs(vUv.x) * 3.0) * 0.25) * smoothstep(1.0, 0.6, r);
  col = 1.0 - exp(-col * 1.4);
  fragColor = vec4(col * uFade, 1.0);
}
`;

export function createCloseStar() {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uColor: { value: new THREE.Color(1, 1, 1) },
      uTime: { value: 0 },
      uFade: { value: 0 },
      uSeed: { value: 0 },
      uDisk: { value: 1 / GLOW },
      uGlare: { value: 0 },
    },
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    GLOW,
    // rel: Position relativ zur Kamera (pc), radius: Sternradius (pc)
    update(rel, radius, rgb, camera, viewH, time, seed, minFade = 0) {
      const d = rel.length();
      let glowMul = GLOW;
      let glowR = radius * glowMul;
      const pxPerRad = (viewH / 2) / Math.tan((camera.fov * Math.PI) / 360);
      const px = (glowR / d) * pxPerRad;
      const fade = Math.max(THREE.MathUtils.smoothstep(px, 10, 40), minFade);
      let glare = 0;
      if (minFade > 0 && px < 120) {
        // immer sichtbare Sterne (unsere Sonne aus der Ferne): Billboard vergrößern
        glowMul = GLOW * 120 / Math.max(px, 1e-3);
        glowR = radius * glowMul;
        glare = THREE.MathUtils.smoothstep(120 - px, 0, 80);
      }
      mat.uniforms.uDisk.value = 1 / glowMul;
      mat.uniforms.uGlare.value = glare;
      mesh.visible = fade > 0.001;
      mat.uniforms.uFade.value = fade;
      if (mesh.visible) {
        mesh.position.copy(rel);
        mesh.lookAt(0, 0, 0);
        mesh.scale.setScalar(glowR);
        mat.uniforms.uColor.value.setRGB(rgb[0], rgb[1], rgb[2]);
        mat.uniforms.uTime.value = time;
        mat.uniforms.uSeed.value = seed;
      }
      return fade;
    },
  };
}
