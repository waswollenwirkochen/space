import * as THREE from '../vendor/three.module.min.js';
import { makePoints } from './cosmos.js';

// Zwei Galaxien stoßen zusammen: Testteilchen im Schwerefeld zweier Kerne
// (eingeschränktes Dreikörperproblem, wie Toomre & Toomre 1972). Einheit ≈ 5 kpc.

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function createCollision({ n = 22000, seed = 5, colors = [[0.7, 0.8, 1.0], [1.0, 0.85, 0.65]] } = {}) {
  const R = rng(seed);
  const EPS2 = 0.04;
  const M = [1, 1];
  const core = [new THREE.Vector3(-3.2, 0, 0.9), new THREE.Vector3(3.2, 0, -0.9)];
  const cv = [new THREE.Vector3(0.33, 0, 0), new THREE.Vector3(-0.33, 0, 0)];
  const N = n * 2;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  const col = new Float32Array(N * 3), size = new Float32Array(N);
  const tilt = [new THREE.Euler(0.35, 0, 0.15), new THREE.Euler(1.1, 0.4, -0.3)];
  for (let g = 0; g < 2; g++) {
    const q = new THREE.Quaternion().setFromEuler(tilt[g]);
    for (let i = 0; i < n; i++) {
      const k = g * n + i;
      const bulge = R() < 0.15;
      const r = bulge ? Math.abs(R() * 0.25) + 0.02 : 0.2 + (-Math.log(1 - R() * 0.97)) * 0.32;
      const th = R() * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(th) * r, (R() - 0.5) * 0.03, Math.sin(th) * r);
      const vc = Math.sqrt((M[g] * r * r) / Math.pow(r * r + EPS2, 1.5));
      const v = new THREE.Vector3(-Math.sin(th) * vc, 0, Math.cos(th) * vc);
      p.applyQuaternion(q).add(core[g]);
      v.applyQuaternion(q).add(cv[g]);
      pos.set([p.x, p.y, p.z], k * 3);
      vel.set([v.x, v.y, v.z], k * 3);
      const c = bulge ? [1.0, 0.85, 0.6] : (R() < 0.04 ? [1.0, 0.5, 0.7] : colors[g]);
      const b = bulge ? 0.5 : 0.25 + R() * 0.35;
      col.set([c[0] * b, c[1] * b, c[2] * b], k * 3);
      size[k] = bulge ? 1.8 : 1.4;
    }
  }
  const points = makePoints(pos, col, size);
  const attr = points.geometry.attributes.position;

  function accel(x, y, z, out) {
    out[0] = out[1] = out[2] = 0;
    for (let g = 0; g < 2; g++) {
      const dx = core[g].x - x, dy = core[g].y - y, dz = core[g].z - z;
      const r2 = dx * dx + dy * dy + dz * dz + EPS2;
      const f = M[g] / (r2 * Math.sqrt(r2));
      out[0] += dx * f; out[1] += dy * f; out[2] += dz * f;
    }
  }
  const a = [0, 0, 0];

  function step(dt) {
    // Kerne (gegenseitige Anziehung, Plummer-weich)
    const d = core[1].clone().sub(core[0]);
    const r2 = d.lengthSq() + 0.09;
    const f = d.multiplyScalar(1 / (r2 * Math.sqrt(r2)));
    cv[0].addScaledVector(f, M[1] * dt);
    cv[1].addScaledVector(f, -M[0] * dt);
    core[0].addScaledVector(cv[0], dt);
    core[1].addScaledVector(cv[1], dt);
    // Testteilchen (semi-implizites Euler, kleine Schritte)
    for (let k = 0; k < N; k++) {
      const i = k * 3;
      accel(pos[i], pos[i + 1], pos[i + 2], a);
      vel[i] += a[0] * dt; vel[i + 1] += a[1] * dt; vel[i + 2] += a[2] * dt;
      pos[i] += vel[i] * dt; pos[i + 1] += vel[i + 1] * dt; pos[i + 2] += vel[i + 2] * dt;
    }
    attr.needsUpdate = true;
  }

  return {
    points,
    center: () => core[0].clone().add(core[1]).multiplyScalar(0.5),
    advance(dt) {
      const sub = Math.max(1, Math.ceil(dt / 0.02));
      for (let i = 0; i < sub; i++) step(dt / sub);
    },
  };
}
