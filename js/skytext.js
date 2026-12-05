import * as THREE from '../vendor/three.module.min.js';

// Sternenschrift: Lichtpunkte fliegen herbei, formen einen Text und zerstieben wieder.

const vertex = /* glsl */ `
in vec3 from;
in vec3 to;
in float seed;
uniform float uT;
uniform float uAspect;
uniform float uPx;
out float vA;
float ease(float x) { return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0; }
void main() {
  float d = seed * 0.8;
  float k = ease(clamp((uT - d) / 3.0, 0.0, 1.0));
  vec3 p = mix(from, to, k);
  float out_ = clamp((uT - 14.0 - seed) / 3.0, 0.0, 1.0);
  p += (to - vec3(0.0, 0.0, 0.0)) * out_ * out_ * 2.5 + vec3(sin(seed * 40.0), cos(seed * 31.0), 0.0) * out_ * 0.6;
  float tw = 0.75 + 0.25 * sin(uT * 3.0 + seed * 60.0);
  vA = (0.25 + 0.75 * k) * tw * (1.0 - out_) * smoothstep(0.0, 0.6, uT);
  gl_Position = vec4(p.x / uAspect, p.y, 0.0, 1.0);
  gl_PointSize = (3.2 + 2.6 * fract(seed * 13.0)) * uPx;
}
`;
const fragment = /* glsl */ `
in float vA;
out vec4 fragColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float a = exp(-dot(p, p) * 18.0) * vA;
  fragColor = vec4(vec3(1.0, 0.88, 0.62) * a * 1.8, 1.0);
}
`;

export function createSkyText() {
  const scene = new THREE.Scene();
  const cam = new THREE.Camera();
  let pts = null, t = -1;

  function build(text, aspect) {
    if (pts) { scene.remove(pts); pts.geometry.dispose(); pts.material.dispose(); }
    const lines = [];
    for (const para of String(text).trim().split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/)) {
        if (line && (line + ' ' + w).length > 16) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w;
      }
      if (line) lines.push(line);
    }
    lines.splice(3);
    const W = 1400, H = 260 * lines.length;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 200;
    g.font = `600 ${size}px system-ui, sans-serif`;
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    if (widest > W * 0.95) { size *= (W * 0.95) / widest; g.font = `600 ${size}px system-ui, sans-serif`; }
    lines.forEach((l, i) => g.fillText(l, W / 2, 130 + i * 260));
    const img = g.getImageData(0, 0, W, H).data;
    const targets = [];
    const step = 5;
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
      if (img[(y * W + x) * 4 + 3] > 128) targets.push([x, y]);
    }
    const n = Math.min(targets.length, 5000);
    const scale = 1.6 / W * Math.min(aspect, 1.9);
    const from = new Float32Array(n * 3), to = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [x, y] = targets[Math.floor((i / n) * targets.length)];
      to[i * 3] = (x - W / 2) * scale + (Math.random() - 0.5) * 0.004;
      to[i * 3 + 1] = -(y - H / 2) * scale + (Math.random() - 0.5) * 0.004;
      const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 1.5;
      from[i * 3] = Math.cos(a) * r * aspect; from[i * 3 + 1] = Math.sin(a) * r;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('from', new THREE.BufferAttribute(from, 3));
    geo.setAttribute('to', new THREE.BufferAttribute(to, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment,
      uniforms: { uT: { value: 0 }, uAspect: { value: aspect }, uPx: { value: 1 } },
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
    }));
    pts.frustumCulled = false;
    scene.add(pts);
  }

  return {
    scene, cam,
    get active() { return t >= 0; },
    show(text, aspect) { build(text, aspect); t = 0; },
    update(dt, aspect, px) {
      if (t < 0 || !pts) return false;
      t += dt;
      pts.material.uniforms.uT.value = t;
      pts.material.uniforms.uAspect.value = aspect;
      pts.material.uniforms.uPx.value = px;
      if (t > 19) { t = -1; return false; }
      return true;
    },
  };
}
