import * as THREE from '../vendor/three.module.min.js';

// „Du bist hier“-Markierung: dünner Kreis, der immer zur Kamera zeigt
export function createMarker() {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.0, 64),
    new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  m.frustumCulled = false;
  m.renderOrder = 5;
  return {
    mesh: m,
    update(camera, px = 18, opacity = 0.8) {
      const d = camera.position.distanceTo(m.position);
      const s = d * Math.tan((camera.fov * Math.PI) / 360) * 2 * (px / 720);
      m.scale.setScalar(s);
      m.quaternion.copy(camera.quaternion);
      m.material.opacity = opacity;
      m.visible = opacity > 0.01;
    },
  };
}
