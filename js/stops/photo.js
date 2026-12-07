import * as THREE from '../../vendor/three.module.min.js';
import { raDecToScene } from '../astro.js';
import { lookQuat } from '../bodies.js';

// Echte Teleskopfotos als 2,5D-Relief: Das Foto liegt auf einem fein unterteilten
// Gitter, das nach einer Tiefenkarte nach vorne gewölbt wird (dichte Staubsäulen
// vorne, leuchtendes Gas dahinter). Beim langsamen Anflug entsteht so Parallaxe.
// Zum Rand hin blendet das Bild weich in den Sternenhimmel über.

const V = THREE.Vector3;

const vert = /* glsl */ `
uniform sampler2D uDepth;
uniform float uDisp;
out vec2 vUv;
void main() {
  vUv = uv;
  float d = texture(uDepth, uv).r;
  vec3 p = position + vec3(0.0, 0.0, d * uDisp);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = 0.0;
}`;

const frag = /* glsl */ `
uniform sampler2D uMap, uDepth;
uniform float uFade, uGain, uEdge;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 c = texture(uMap, vUv).rgb;
  c = pow(c, vec3(2.2)) * uGain;
  // weicher, unregelmäßiger Übergang in den dunklen Raum:
  // Gas am Rand blendet elliptisch aus, die dichten Säulen bleiben länger stehen
  float d = texture(uDepth, vUv).r;
  vec2 q = (vUv - 0.5) * 2.0;
  float radial = smoothstep(1.05, 0.45, length(q));
  vec2 e = min(vUv, 1.0 - vUv);
  float rect = smoothstep(0.0, 0.05, e.x) * smoothstep(0.0, 0.05, e.y);
  float a = clamp(radial + d * 0.8 * smoothstep(1.3, 0.8, length(q)), 0.0, 1.0) * rect * uFade;
  fragColor = vec4(c * a, a);
}`;

export function createPhotoRelief({ map, depth, aspect = 1, disp = 0.12, gain = 1.3, edge = 0.18 }) {
  const loader = new THREE.TextureLoader();
  const tMap = loader.load(new URL(map, import.meta.url).href);
  tMap.anisotropy = 8;
  const tDepth = loader.load(new URL(depth, import.meta.url).href);
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag,
    uniforms: { uMap: { value: tMap }, uDepth: { value: tDepth }, uDisp: { value: disp }, uFade: { value: 0 }, uGain: { value: gain }, uEdge: { value: edge } },
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(aspect, 1, 320, 320), mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms: mat.uniforms };
}

function bgToward(ra, dec, pc) { return raDecToScene(ra, dec, pc); }

export function photoStop({ id, title, sub, notes, map, depth, aspect, ra, dec, pc = 600, duration = 110, disp = 0.14 }) {
  let rel;
  const target = new V(0, 0, 0);
  return {
    id, title, sub, notes, duration, bgPos: bgToward(ra, dec, pc), exposure: 1, limit: 5.6,
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 100; ctx.camera.updateProjectionMatrix();
      rel = createPhotoRelief({ map, depth, aspect, disp });
      // Ausrichtung: Foto steht senkrecht zur Blickrichtung zum Objekt
      const dir = raDecToScene(ra, dec, 1).normalize();
      rel.mesh.position.copy(dir).multiplyScalar(3);
      rel.mesh.quaternion.copy(lookQuat(new V(), dir, new V(0, 1, 0)));
      rel.mesh.updateMatrixWorld();
      target.copy(rel.mesh.position);
      this.dir = dir;
      ctx.group.add(rel.mesh);
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1);
      const e = k * k * (3 - 2 * k);
      // Anflug: von weit weg (Bild klein im Sternfeld) bis die Säulen das Bild füllen
      const n = this.dir;
      const side = new V().crossVectors(n, new V(0, 1, 0)).normalize();
      const up = new V().crossVectors(side, n);
      const dist = 3 - 2.5 * e; // Abstand zum Bild: 3 → 0,5
      const sway = Math.sin(k * Math.PI) * 0.22;
      const cam = target.clone().addScaledVector(n, -dist).addScaledVector(side, sway).addScaledVector(up, 0.06 * Math.sin(k * 4));
      ctx.camera.position.copy(cam);
      const look = target.clone().addScaledVector(up, -0.05 * e).addScaledVector(side, sway * 0.3);
      const q = lookQuat(cam, look, up);
      if (t < 0.05) ctx.camera.quaternion.copy(q); else ctx.camera.quaternion.slerp(q, 1 - Math.exp(-2 * dt));
      ctx.camera.updateMatrixWorld();
      rel.uniforms.uFade.value = Math.min(t / 6, 1) * (1 - THREE.MathUtils.smoothstep(t, duration - 6, duration));
      return t > duration;
    },
  };
}

export const photoStops = [
  () => photoStop({
    id: 'photo-pillars', title: 'Säulen der Schöpfung', sub: 'Adlernebel M16 · 5.700 Lichtjahre · Foto: Hubble-Weltraumteleskop',
    notes: ['Die Säulen sind rund vier Lichtjahre hoch – in ihnen entstehen neue Sterne.', 'Das Bild ist ein echtes Hubble-Foto, hier räumlich aufgefächert.'],
    map: '../../textures/photo/pillars.jpg', depth: '../../textures/photo/pillars_depth.png', aspect: 1918 / 2000,
    ra: 274.70, dec: -13.81,
  }),
];
