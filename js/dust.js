import * as THREE from '../vendor/three.module.min.js';

// Feine Staubstreifen um die Kamera: vermitteln Bewegung, unabhängig von der
// absoluten Geschwindigkeit (der Würfel skaliert mit dem Tempo mit).

const N = 700;

export function createDust() {
  const local = new Float32Array(N * 3); // Positionen im Einheitswürfel [-1,1]
  for (let i = 0; i < N * 3; i++) local[i] = Math.random() * 2 - 1;
  const pos = new Float32Array(N * 6);
  const col = new Float32Array(N * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 1;

  return {
    object: lines,
    // dir: Flugrichtung (Einheitsvektor), dt: Sekunden, strength: 0..1
    update(dir, dt, strength, speedFactor) {
      lines.visible = strength > 0;
      if (!lines.visible) return;
      const box = 1; // Würfel in Szeneneinheiten, Kamera im Ursprung
      const move = dt * 0.45 * speedFactor;
      const len = 0.02 + 0.10 * Math.min(speedFactor, 3);
      for (let i = 0; i < N; i++) {
        let x = local[i * 3] - dir.x * move;
        let y = local[i * 3 + 1] - dir.y * move;
        let z = local[i * 3 + 2] - dir.z * move;
        if (x < -1) x += 2; else if (x > 1) x -= 2;
        if (y < -1) y += 2; else if (y > 1) y -= 2;
        if (z < -1) z += 2; else if (z > 1) z -= 2;
        local[i * 3] = x; local[i * 3 + 1] = y; local[i * 3 + 2] = z;
        const r2 = x * x + y * y + z * z;
        const fade = Math.max(0, 1 - r2) * Math.min(1, r2 * 40) * strength;
        const o = i * 6;
        pos[o] = x * box; pos[o + 1] = y * box; pos[o + 2] = z * box;
        pos[o + 3] = (x + dir.x * len) * box;
        pos[o + 4] = (y + dir.y * len) * box;
        pos[o + 5] = (z + dir.z * len) * box;
        const c = 0.55 * fade;
        col[o] = c * 0.8; col[o + 1] = c * 0.85; col[o + 2] = c;
        col[o + 3] = 0; col[o + 4] = 0; col[o + 5] = 0;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
