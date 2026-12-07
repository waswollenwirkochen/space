import * as THREE from '../../vendor/three.module.min.js';
import { equToScene, julianDay } from '../astro.js';
import { GLSL_NOISE } from '../noise.js';

// „Himmel über Leipzig“: der echte Sternhimmel von jetzt, mit Horizont und
// Lichtverschmutzung (Bortle-Skala). Danach heben wir ab.

const LAT = 51.34, LON = 12.37;
const D2R = Math.PI / 180;

const vertex = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
}
`;
const fragment = /* glsl */ `
uniform vec3 uZ;        // Zenit
uniform vec3 uN;        // Norden
uniform vec3 uE;        // Osten
uniform float uBortle;
uniform float uHorizon; // Höhe des Horizonts (rad), sinkt beim Abheben
uniform float uGround;  // Deckkraft des Bodens
in vec3 vDir;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec3 d = normalize(vDir);
  float alt = asin(clamp(dot(d, uZ), -1.0, 1.0));
  float az = atan(dot(d, uE), dot(d, uN));
  // Silhouette: Hügel, Bäume, ein paar Dächer
  float hills = 0.025 + 0.02 * vnoise(vec3(az * 3.0, 0.0, 1.0)) + 0.012 * vnoise(vec3(az * 14.0, 2.0, 0.0));
  float trees = 0.012 * pow(vnoise(vec3(az * 90.0, 5.0, 0.0)), 2.0) * step(0.45, vnoise(vec3(az * 6.0, 9.0, 0.0)));
  float cell = floor(az * 22.0);
  float roofs = step(0.72, hash3(vec3(cell, 1.0, 7.0))) * (0.012 + 0.02 * hash3(vec3(cell, 3.0, 1.0))) * step(0.2, vnoise(vec3(az * 2.0, 7.0, 7.0)));
  float edge = uHorizon + (hills + trees + roofs) * smoothstep(-1.4, -0.2, uHorizon);
  float ground = smoothstep(edge + 0.002, edge - 0.002, alt) * uGround;
  // Lichtglocke: oranger Schimmer zum Horizont hin, stärker in Richtung Stadt (Süden/Osten)
  float b = (uBortle - 1.0) / 8.0;
  float toward = 0.6 + 0.4 * max(cos(az - 2.6), 0.0);
  float glow = b * b * (exp(-max(alt - uHorizon, 0.0) * 5.0) * 0.55 * toward + 0.08 * b);
  vec3 sky = mix(vec3(0.95, 0.6, 0.35), vec3(0.35, 0.4, 0.55), smoothstep(0.0, 0.8, alt)) * glow * uGround;
  vec3 gcol = vec3(0.01, 0.012, 0.016) + vec3(0.5, 0.3, 0.15) * b * 0.06;
  vec3 col = mix(sky, gcol, ground);
  fragColor = vec4(col, ground);
}
`;

export function localSkyStop({ duration = 110 } = {}) {
  let mesh, basis;
  return {
    id: 'localsky', title: 'Himmel über Leipzig', sub: 'der echte Sternhimmel von jetzt',
    notes: ['So sieht der Himmel mit der Lichtglocke einer Großstadt aus …', '… und so an einem wirklich dunklen Ort. Hier ist die Milchstraße plötzlich da.'],
    duration, bgPos: new THREE.Vector3(), exposure: 1, limit: 4.5, skyIntensity: 0,
    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 10; ctx.camera.updateProjectionMatrix();
      ctx.camera.position.set(0, 0, 0);
      const jd = julianDay();
      const gmst = (18.697374558 + 24.06570982441908 * (jd - 2451545.0)) % 24;
      const lst = ((gmst + LON / 15) % 24) * 15 * D2R;
      const phi = LAT * D2R;
      const Z = equToScene(Math.cos(phi) * Math.cos(lst), Math.cos(phi) * Math.sin(lst), Math.sin(phi));
      const N = equToScene(-Math.sin(phi) * Math.cos(lst), -Math.sin(phi) * Math.sin(lst), Math.cos(phi));
      const E = new THREE.Vector3().crossVectors(N, Z).normalize();
      basis = { Z, N, E };
      mesh = new THREE.Mesh(new THREE.SphereGeometry(5, 96, 48), new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment,
        uniforms: { uZ: { value: Z }, uN: { value: N }, uE: { value: E }, uBortle: { value: 8 }, uHorizon: { value: 0 }, uGround: { value: 1 } },
        side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }));
      mesh.frustumCulled = false;
      ctx.group.add(mesh);
      this.startB = Math.max(1, Math.min(9, parseInt(ctx.settings.bortle || '8', 10)));
      ctx.starUniforms.uHideA.value = 0; ctx.starUniforms.uHideFadeA.value = 0; // die Sonne selbst
    },
    update(dt, t, ctx) {
      const k = Math.min(t / duration, 1);
      const { Z, N, E } = basis;
      // Bortle: erst Stadt, dann dunkler Himmel
      const sweep = THREE.MathUtils.smoothstep(k, 0.22, 0.5);
      const b = this.startB + (1 - this.startB) * sweep;
      const lift = THREE.MathUtils.smoothstep(k, 0.72, 1.0);
      const u = mesh.material.uniforms;
      u.uBortle.value = b * (1 - lift) + lift;
      u.uHorizon.value = -lift * lift * 1.5;
      u.uGround.value = 1 - THREE.MathUtils.smoothstep(k, 0.88, 1.0);
      // Grenzgröße wie mit bloßem Auge (Bortle 1 ≈ 7,0 mag, Bortle 8 ≈ 4,2 mag)
      this.limit = (7.0 - (b - 1) * 0.35 - 1.6) * (1 - lift) + 6.2 * lift;
      this.skyIntensity = 0.17 * THREE.MathUtils.clamp((6 - b) / 4.5, 0, 1) * (1 - lift) + 0.11 * lift;
      // Blick: langsam von Südosten nach Südwesten, beim Abheben nach oben
      const az = (135 + k * 90) * D2R;
      const alt = (22 + lift * 50) * D2R;
      const dir = N.clone().multiplyScalar(Math.cos(alt) * Math.cos(az)).addScaledVector(E, Math.cos(alt) * Math.sin(az)).addScaledVector(Z, Math.sin(alt));
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, Z);
      ctx.camera.quaternion.setFromRotationMatrix(m);
      ctx.camera.updateMatrixWorld();
      ctx.hud.live(lift > 0.05 ? 'Abheben …' : `Lichtverschmutzung: Bortle ${b.toFixed(1).replace('.', ',')}`);
      return t > duration;
    },
    dispose(ctx) { ctx.starUniforms.uHideA.value = -1; ctx.starUniforms.uHideFadeA.value = 1; },
  };
}
