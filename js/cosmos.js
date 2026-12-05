import * as THREE from '../vendor/three.module.min.js';

// Galaxien und das kosmische Netz als Punktwolken.

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function gauss(R) {
  let u = 0, v = 0;
  while (u === 0) u = R();
  v = R();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const pointVertex = /* glsl */ `
in vec3 color;
in float size;
uniform float uPx;
uniform float uBright;
uniform float uRef;
uniform float uEraseR;
uniform vec3 uEraseC;
out vec3 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  if (mv.z > 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  gl_Position = projectionMatrix * mv;
  gl_Position.z = 0.0;
  // konstante Flächenhelligkeit: ferne Galaxien werden nicht zu weißen Klecksen
  float d = -mv.z;
  vC = color * uBright * pow(min(1.0, uRef / d), 1.15);
  if (uEraseR > 0.0) {
    float de = distance(position, uEraseC);
    vC = vC * smoothstep(uEraseR, uEraseR + 12.0, de) + vec3(0.8, 0.35, 1.0) * exp(-abs(de - uEraseR) / 5.0) * 0.6 * step(1.0, uEraseR);
  }
  gl_PointSize = max(size * uPx, 1.0);
}
`;
const pointFragment = /* glsl */ `
in vec3 vC;
out vec4 fragColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float a = exp(-dot(p, p) * 14.0);
  fragColor = vec4(vC * a, 1.0);
}
`;

export function makePoints(pos, col, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: pointVertex, fragmentShader: pointFragment,
    uniforms: { uPx: { value: 1 }, uBright: { value: 1 }, uRef: { value: 1e9 }, uEraseR: { value: -1 }, uEraseC: { value: new THREE.Vector3() } },
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// Spiralgalaxie. Einheiten frei wählbar (radius = Scheibenradius).
export function createGalaxy({ n = 120000, radius = 15, arms = 2, pitch = 0.22, seed = 1, bright = 1, bar = true, warmth = 0 } = {}) {
  const R = rng(seed);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  const scale = radius / 15;
  for (let i = 0; i < n; i++) {
    const kind = R();
    let x, y, z, c, s;
    if (kind < 0.18) {
      // Bulge
      const r = Math.abs(gauss(R)) * 1.3 * scale;
      const th = R() * Math.PI * 2, ph = Math.acos(2 * R() - 1);
      x = r * Math.sin(ph) * Math.cos(th); z = r * Math.sin(ph) * Math.sin(th); y = r * Math.cos(ph) * 0.55;
      c = [1.0, 0.82, 0.55]; s = 1.6;
    } else if (bar && kind < 0.24) {
      x = gauss(R) * 3.2 * scale; z = gauss(R) * 0.8 * scale; y = gauss(R) * 0.25 * scale;
      c = [1.0, 0.85, 0.6]; s = 1.5;
    } else {
      // Scheibe mit Spiralarmen
      const r = (-Math.log(1 - R() * 0.98) * 3.6 + 1.5) * scale;
      const arm = Math.floor(R() * arms);
      const spread = gauss(R) * (0.25 + 0.12 * r / scale) * 0.6;
      const th = Math.log(r / scale + 1) / pitch + (arm * 2 * Math.PI) / arms + spread;
      x = r * Math.cos(th); z = r * Math.sin(th);
      y = gauss(R) * 0.18 * scale * (1 + r / radius);
      const young = R();
      if (young < 0.03) { c = [1.0, 0.45, 0.6]; s = 2.4; }          // Sternentstehungsgebiete
      else if (young < 0.45) { c = [0.62, 0.75, 1.0]; s = 1.5; }   // junge blaue Sterne
      else { c = [0.92, 0.9, 0.85]; s = 1.2; }
    }
    const b = (0.18 + 0.5 * R()) * bright;
    c = [c[0] + (1 - c[0]) * warmth * 0, c[1], c[2]];
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    size[i] = s;
  }
  const pts = makePoints(pos, col, size);
  pts.material.uniforms.uRef.value = radius * 9;
  return pts;
}

// Kleine, diffuse Zwerggalaxie
export function createBlob({ n = 3000, radius = 2, seed = 7, color = [0.9, 0.88, 0.8], bright = 0.6, flat = 0.6 }) {
  const R = rng(seed);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = gauss(R) * radius; pos[i * 3 + 1] = gauss(R) * radius * flat; pos[i * 3 + 2] = gauss(R) * radius;
    const b = (0.2 + 0.6 * R()) * bright;
    col[i * 3] = color[0] * b; col[i * 3 + 1] = color[1] * b; col[i * 3 + 2] = color[2] * b;
    size[i] = 1.3;
  }
  const pts = makePoints(pos, col, size);
  pts.material.uniforms.uRef.value = radius * 30;
  return pts;
}

// Kosmisches Netz: Knoten (Haufen) verbunden durch Filamente. hole = leere Kugel um den Ursprung.
export function createCosmicWeb({ n = 90000, extent = 300, nodes = 70, seed = 3, hole = 0 } = {}) {
  const R = rng(seed);
  const pts = [];
  for (let i = 0; i < nodes; i++) {
    let p;
    do { p = new THREE.Vector3((R() * 2 - 1) * extent, (R() * 2 - 1) * extent, (R() * 2 - 1) * extent); }
    while (hole && p.length() < hole * 1.15);
    pts.push(p);
  }
  const segs = [];
  for (let i = 0; i < nodes; i++) {
    const d = pts.map((q, j) => [q.distanceTo(pts[i]), j]).sort((a, b) => a[0] - b[0]);
    for (let k = 1; k <= 3; k++) if (d[k][1] > i) segs.push([pts[i], pts[d[k][1]]]);
  }
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  let i = 0;
  const tmp = new THREE.Vector3();
  while (i < n) {
    if (R() < 0.3) {
      const c = pts[Math.floor(R() * nodes)];
      tmp.set(c.x + gauss(R) * extent * 0.02, c.y + gauss(R) * extent * 0.02, c.z + gauss(R) * extent * 0.02);
    } else {
      const [a, b] = segs[Math.floor(R() * segs.length)];
      const t = R();
      tmp.lerpVectors(a, b, t);
      const w = extent * 0.012;
      tmp.x += gauss(R) * w; tmp.y += gauss(R) * w; tmp.z += gauss(R) * w;
    }
    if (hole && tmp.length() < hole) continue;
    pos[i * 3] = tmp.x; pos[i * 3 + 1] = tmp.y; pos[i * 3 + 2] = tmp.z;
    const warm = R();
    const b = 0.25 + 0.6 * Math.pow(R(), 3);
    col[i * 3] = (0.85 + 0.15 * warm) * b; col[i * 3 + 1] = (0.8 + 0.05 * warm) * b; col[i * 3 + 2] = (1.0 - 0.3 * warm) * b;
    size[i] = 1.3 + R() * 1.2;
    i++;
  }
  return makePoints(pos, col, size);
}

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
