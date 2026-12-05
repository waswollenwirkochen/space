import * as THREE from '../vendor/three.module.min.js';

// Volumetrische Nebel per Raymarching in einem Würfel [-1,1]^3.
// Rauschen kommt aus einer vorberechneten, kachelbaren 3D-Textur (schnell).

let noiseTex = null;
function noiseTexture() {
  if (noiseTex) return noiseTex;
  const N = 64;
  const rnd = new Float32Array(N * N * N);
  let s = 1234567;
  for (let i = 0; i < rnd.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; rnd[i] = s / 4294967296; }
  const at = (x, y, z) => rnd[((z & (N - 1)) * N + (y & (N - 1))) * N + (x & (N - 1))];
  const smooth = (t) => t * t * (3 - 2 * t);
  const value = (x, y, z, f) => {
    const X = x * f / N, Y = y * f / N, Z = z * f / N;
    const xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z);
    const xf = smooth(X - xi), yf = smooth(Y - yi), zf = smooth(Z - zi);
    const m = N / f; // Periodenlänge in Gitterzellen
    const g = (a, b, c) => at(((a % f) + f) % f * m, ((b % f) + f) % f * m, ((c % f) + f) % f * m);
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(g(xi, yi, zi), g(xi + 1, yi, zi), xf), l(g(xi, yi + 1, zi), g(xi + 1, yi + 1, zi), xf), yf),
      l(l(g(xi, yi, zi + 1), g(xi + 1, yi, zi + 1), xf), l(g(xi, yi + 1, zi + 1), g(xi + 1, yi + 1, zi + 1), xf), yf),
      zf);
  };
  const data = new Uint8Array(N * N * N);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = value(x, y, z, 4) * 0.5 + value(x, y, z, 8) * 0.28 + value(x, y, z, 16) * 0.14 + value(x, y, z, 32) * 0.08;
    data[(z * N + y) * N + x] = Math.max(0, Math.min(255, Math.round(((v - 0.5) * 2.3 + 0.5) * 255)));
  }
  noiseTex = new THREE.Data3DTexture(data, N, N, N);
  noiseTex.format = THREE.RedFormat;
  noiseTex.minFilter = noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.wrapS = noiseTex.wrapT = noiseTex.wrapR = THREE.RepeatWrapping;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

const vertex = /* glsl */ `
out vec3 vLocal;
void main() {
  vLocal = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
}
`;

const fragment = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uCam;      // Kamera im lokalen Würfelraum
uniform float uTime;
uniform float uSteps;
uniform float uBright;
uniform float uFade;
uniform vec2 uStarPx;
uniform float uParam;   // Fortschritt für zeitabhängige Objekte (0..1)
in vec3 vLocal;
out vec4 fragColor;

float n3(vec3 q) { return texture(uNoise, q).r; }
float fbm(vec3 q) { return n3(q * 0.35) * 0.6 + n3(q * 0.9 + 0.37) * 0.4; }
float ridge(vec3 q) { return 1.0 - abs(n3(q) * 2.0 - 1.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// Kapsel mit veränderlichem Radius (Säule)
float pillar(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

// liefert: rgb = Emission, a = Absorption
vec4 sampleNeb(vec3 p) {
  vec3 em = vec3(0.0);
  float ab = 0.0;
#if SHAPE == 1
  // Säulen der Schöpfung
  float warp = fbm(p * 1.8 + vec3(0.0, uTime * 0.004, 0.0));
  float d = pillar(p, vec3(-0.45, -1.1, 0.05), vec3(-0.32, 0.75, 0.0), 0.2, 0.08);
  d = min(d, pillar(p, vec3(0.08, -1.1, -0.1), vec3(0.18, 0.35, -0.05), 0.17, 0.07));
  d = min(d, pillar(p, vec3(0.55, -1.1, 0.12), vec3(0.6, -0.15, 0.1), 0.14, 0.06));
  d += (warp - 0.5) * 0.11 + (n3(p * 3.1) - 0.5) * 0.045;
  float dust = smoothstep(0.03, -0.05, d);
  ab = dust * 22.0;
  float lit = 0.35 + 0.65 * smoothstep(-0.6, 0.9, p.y + p.z * 0.3);
  float rim = exp(-max(d, 0.0) * 28.0) * smoothstep(-0.02, 0.01, d + 0.02);
  em += vec3(1.0, 0.72, 0.42) * rim * lit * 3.2;
  em += vec3(0.32, 0.15, 0.07) * dust * 0.35;
  float g = fbm(p * 1.2 + 4.0);
  float haze = smoothstep(0.38, 0.78, g) * (1.0 - dust);
  em += mix(vec3(0.2, 0.6, 0.7), vec3(0.75, 0.3, 0.25), smoothstep(0.3, 0.8, fbm(p * 0.9 + 9.0))) * haze * 0.55;
  ab += haze * 0.6;
#elif SHAPE == 2
  // Krebsnebel
  vec3 q = p / vec3(1.0, 0.72, 0.78);
  float r = length(q);
  float shell = smoothstep(0.98, 0.78, r) * smoothstep(0.3, 0.7, r);
  float f1 = smoothstep(0.86, 0.99, ridge(q * 2.2 + 2.0));
  float f2 = smoothstep(0.9, 0.995, ridge(q * 4.4 + 7.0));
  float fil = (f1 + 0.7 * f2) * (0.6 + 0.8 * n3(q * 1.1 + 3.0));
  em += vec3(1.0, 0.35, 0.15) * fil * shell * 4.0;
  em += vec3(1.0, 0.85, 0.55) * f2 * shell * 1.5;
  float inner = exp(-r * r * 4.0) * (0.3 + 0.9 * fbm(q * 2.0));
  em += vec3(0.35, 0.5, 1.0) * inner * 0.7;
  // Pulsarstrahlen (rotierender Leuchtturm)
  float w = uTime * 2.2;
  vec3 axis = normalize(vec3(cos(w) * 0.55, 0.83, sin(w) * 0.55));
  float pr = length(p);
  float ca = abs(dot(p, axis)) / max(pr, 1e-4);
  em += vec3(0.7, 0.85, 1.0) * exp(-(1.0 - ca) * 160.0) * exp(-pr * 2.2) * 3.0;
  ab = shell * fil * 1.5;
#elif SHAPE == 3
  // Kosmische Klippen (Carinanebel)
  float h = -0.25 + 0.45 * fbm(vec3(p.x * 1.1, 0.0, p.z * 1.1)) + 0.25 * pow(ridge(vec3(p.x * 0.8, 1.0, p.z * 0.8)), 3.0);
  float dy = p.y - h + (n3(p * 3.0) - 0.5) * 0.12;
  float dust = smoothstep(0.02, -0.08, dy);
  ab = dust * 16.0;
  float rim = exp(-abs(dy) * 22.0);
  em += vec3(1.0, 0.68, 0.38) * rim * 1.8;
  em += vec3(0.38, 0.2, 0.1) * dust * 0.45 * (0.5 + n3(p * 2.0));
  float gas = smoothstep(0.35, 0.8, fbm(p * 1.4 + 2.0)) * smoothstep(-0.1, 0.6, dy);
  em += vec3(0.3, 0.5, 1.0) * gas * 0.8;
  em += vec3(0.9, 0.35, 0.5) * smoothstep(0.55, 0.85, fbm(p * 2.2)) * smoothstep(0.0, 0.3, dy) * 0.4;
  ab += gas * 0.4;
#elif SHAPE == 4
  // Schmetterlingsnebel
  float x = abs(p.x);
  float ra = length(p.yz);
  float prof = 0.55 * pow(max(sin(clamp(x, 0.0, 1.0) * 3.14159), 0.0), 0.65) * (0.8 + 0.5 * fbm(p * 1.6));
  float shell = exp(-pow((ra - prof * 0.85) / 0.13, 2.0)) * smoothstep(1.0, 0.85, x);
  float fill = smoothstep(prof, prof * 0.3, ra) * smoothstep(1.0, 0.8, x) * 0.35;
  vec3 c = mix(vec3(0.7, 0.85, 1.0), vec3(1.0, 0.3, 0.22), smoothstep(0.1, 0.8, x));
  em += c * (shell * 1.8 + fill) * (0.5 + 0.8 * fbm(p * 3.0));
  float torus = length(vec2(length(p.yz) - 0.13, p.x * 1.4)) - 0.08 + (n3(p * 4.0) - 0.5) * 0.06;
  ab = smoothstep(0.02, -0.03, torus) * 40.0 + shell * 0.5;
  em += vec3(0.5, 0.25, 0.1) * smoothstep(0.03, -0.02, torus) * 0.3;
#elif SHAPE == 5
  // Katzenaugennebel
  float s = length(p);
  float rings = pow(0.5 + 0.5 * cos(s * 38.0 + fbm(p * 2.0) * 3.0), 10.0) * smoothstep(1.0, 0.5, s) * smoothstep(0.32, 0.45, s);
  em += vec3(1.0, 0.35, 0.3) * rings * 0.35;
  vec3 q1 = p; q1.xy = rot(0.55) * q1.xy; q1 /= vec3(0.34, 0.2, 0.22);
  vec3 q2 = p - vec3(0.02, 0.01, 0.0); q2.xy = rot(-0.5) * q2.xy; q2 /= vec3(0.3, 0.22, 0.2);
  float b1 = exp(-pow((length(q1) - 1.0) / 0.16, 2.0));
  float b2 = exp(-pow((length(q2) - 1.0) / 0.18, 2.0));
  float br = max(b1, b2) * (0.6 + 0.7 * fbm(p * 4.0));
  em += vec3(0.25, 0.95, 0.8) * br * 1.6;
  em += vec3(1.0, 0.35, 0.3) * pow(max(b1, b2), 3.0) * smoothstep(0.15, 0.3, s) * 1.2;
  em += vec3(0.5, 0.9, 1.0) * exp(-dot(q1, q1) * 1.2) * 0.3;
  ab = br * 0.3;
#elif SHAPE == 6
  // Helixnebel
  float rr = length(p.xz);
  float a = atan(p.z, p.x);
  vec2 tb = vec2(rr - 0.58, p.y * 1.6);
  float ring = exp(-dot(tb, tb) / 0.035) * (0.6 + 0.8 * fbm(p * 2.0));
  float inner = smoothstep(0.6, 0.15, rr) * exp(-p.y * p.y * 8.0) * 0.35 * (0.6 + 0.6 * fbm(p * 1.5 + 3.0));
  float knots = smoothstep(0.75, 0.95, n3(vec3(cos(a) * 5.0, sin(a) * 5.0, rr * 6.0))) * smoothstep(0.35, 0.5, rr) * smoothstep(0.75, 0.5, rr) * exp(-p.y * p.y * 20.0);
  vec3 c = mix(vec3(0.35, 0.8, 0.75), vec3(0.95, 0.35, 0.25), smoothstep(0.45, 0.75, rr));
  em += c * ring * 1.3 + vec3(0.4, 0.7, 0.9) * inner + vec3(1.0, 0.6, 0.4) * knots * 1.4;
  ab = knots * 3.0 + ring * 0.3;
#elif SHAPE == 7
  // Orionnebel: zur Kamera (+z) geöffnete Höhle um den Trapez-Haufen
  float r = length(p);
  vec3 q = p - vec3(0.0, 0.0, 0.35);
  float cav = length(q * vec3(1.0, 1.1, 0.8));
  float wall = smoothstep(0.22, 0.55, cav) * smoothstep(1.0, 0.55, r);
  float g = fbm(p * 1.6);
  float glow = wall * (0.35 + 1.3 * g * g);
  vec3 c = mix(vec3(0.45, 0.85, 0.8), vec3(1.0, 0.35, 0.35), smoothstep(0.35, 0.8, cav + 0.25 * (g - 0.5)));
  c = mix(c, vec3(1.0, 0.55, 0.7), smoothstep(0.6, 0.9, fbm(p * 2.5 + 5.0)) * 0.5);
  em += c * glow * 1.2;
  em += vec3(0.8, 0.9, 1.0) * exp(-cav * cav * 12.0) * 0.45;
  float lane = smoothstep(0.55, 0.8, fbm(p * 2.0 + 11.0)) * smoothstep(0.0, 0.4, p.x + p.y * 0.4) * smoothstep(1.0, 0.4, r);
  ab = lane * 12.0 + glow * 0.4;
  em += vec3(0.3, 0.15, 0.08) * lane * 0.15;
#elif SHAPE == 8
  // Pferdekopfnebel vor dem leuchtenden Gas von IC 434
  float sz = (p.z + 0.45) / 0.25;
  float sheet = exp(-sz * sz);
  float streak = 0.4 + 1.0 * n3(vec3(p.x * 1.4, p.y * 0.25, p.z)) * fbm(p * 2.0);
  em += vec3(1.0, 0.28, 0.25) * sheet * streak * smoothstep(-0.9, 0.4, p.y) * 1.2;
  float d = p.y + 0.38 + (fbm(vec3(p.x * 1.5, 0.0, p.z * 1.5)) - 0.5) * 0.3;
  d = min(d, pillar(p, vec3(-0.05, -0.45, 0.1), vec3(0.0, 0.15, 0.1), 0.16, 0.13));
  d = min(d, pillar(p, vec3(0.0, 0.18, 0.1), vec3(-0.28, 0.06, 0.1), 0.13, 0.075));
  d = min(d, pillar(p, vec3(0.05, 0.25, 0.1), vec3(0.13, 0.42, 0.08), 0.06, 0.025));
  d += (n3(p * 3.0) - 0.5) * 0.06;
  float gate = smoothstep(-0.6, -0.15, p.z);
  float dust = smoothstep(0.03, -0.04, d) * gate;
  ab = dust * 30.0;
  float rim = exp(-max(d, 0.0) * 30.0) * smoothstep(-0.02, 0.02, d + 0.02) * gate;
  em += vec3(1.0, 0.45, 0.35) * rim * 0.5;
  vec3 r2 = p - vec3(-0.55, -0.6, 0.2);
  em += vec3(0.5, 0.65, 1.0) * exp(-dot(r2, r2) * 12.0) * 0.8;
#elif SHAPE == 9
  // Ringnebel
  vec3 q = p / vec3(1.0, 0.75, 0.85);
  float rr = length(q.xz);
  vec2 tb = vec2(rr - 0.5, q.y * 1.2);
  float ring = exp(-dot(tb, tb) / 0.025) * (0.7 + 0.6 * fbm(p * 3.0));
  float fill = smoothstep(0.55, 0.0, length(q)) * 0.4;
  vec3 c = mix(vec3(0.4, 0.6, 1.0), vec3(0.6, 0.95, 0.4), smoothstep(0.3, 0.5, rr));
  c = mix(c, vec3(1.0, 0.3, 0.25), smoothstep(0.5, 0.62, rr));
  float h = (length(q) - 0.8) / 0.08;
  em += c * ring * 1.6 + vec3(0.35, 0.5, 1.0) * fill + vec3(1.0, 0.3, 0.25) * exp(-h * h) * 0.15;
  ab = ring * 0.4;
#elif SHAPE == 10
  // Dunkelwolke (wie Barnard 68)
  float r = length(p) + (fbm(p * 2.0) - 0.5) * 0.25;
  float dust = smoothstep(0.7, 0.2, r);
  ab = dust * 14.0;
  float h = (r - 0.68) / 0.08;
  em += vec3(0.6, 0.25, 0.2) * exp(-h * h) * 0.06;
#elif SHAPE == 11
  // Bok-Globulen in rotem Gas
  float neb = smoothstep(0.35, 0.8, fbm(p * 1.3)) * smoothstep(1.0, 0.3, length(p));
  em += vec3(0.9, 0.3, 0.35) * neb * 0.6 + vec3(0.35, 0.4, 0.8) * smoothstep(0.6, 0.9, fbm(p * 2.0 + 3.0)) * 0.15;
  float dg = length(p - vec3(-0.25, 0.1, 0.1)) - 0.16;
  dg = min(dg, length(p - vec3(0.2, -0.05, 0.0)) - 0.11);
  dg = min(dg, length((p - vec3(0.05, 0.3, -0.1)) * vec3(1.0, 0.6, 1.0)) - 0.08);
  dg = min(dg, length(p - vec3(0.45, 0.25, 0.15)) - 0.06);
  dg += (n3(p * 4.0) - 0.5) * 0.07;
  float glob = smoothstep(0.02, -0.03, dg);
  ab = glob * 40.0 + neb * 0.5;
  em += vec3(1.0, 0.5, 0.4) * exp(-max(dg, 0.0) * 40.0) * smoothstep(-0.02, 0.01, dg) * 0.5;
#elif SHAPE == 12
  // junger Stern mit Jets in einem dunklen Filament (Herbig-Haro)
  float fil = length(p.yz * vec2(1.0, 0.9)) - 0.25 + (fbm(p * 2.0) - 0.5) * 0.25;
  float dust = smoothstep(0.05, -0.1, fil) * smoothstep(1.0, 0.6, abs(p.x));
  ab = dust * 10.0;
  float ay = abs(p.y);
  float jet = exp(-(p.x * p.x + p.z * p.z) / (0.0015 + ay * 0.004)) * smoothstep(0.85, 0.1, ay)
            * (0.5 + 0.8 * n3(vec3(ay * 6.0 - uTime * 0.05, 0.0, 0.0)));
  em += vec3(0.6, 0.75, 1.0) * jet * 2.0;
  float bh = (ay - 0.7) / 0.06;
  em += vec3(1.0, 0.5, 0.4) * exp(-bh * bh) * exp(-(p.x * p.x + p.z * p.z) * 20.0) * 1.5;
  em += vec3(0.6, 0.3, 0.15) * dust * 0.05 * fbm(p * 3.0);
  em += vec3(0.7, 0.35, 0.25) * exp(-max(fil, 0.0) * 14.0) * smoothstep(0.1, -0.02, fil + 0.05) * 0.25 * (0.4 + fbm(p * 2.5));
  em += vec3(0.5, 0.6, 0.9) * exp(-dot(p, p) * 14.0) * 0.25;
#elif SHAPE == 13
  // Pulsar: rotierender Leuchtturm mit Magnetfeld, Wind-Torus und Jets
  float r = max(length(p), 1e-4);
  float w = uTime * 2.6;
  vec3 axis = normalize(vec3(sin(0.6) * cos(w), cos(0.6), sin(0.6) * sin(w)));
  float ca = dot(p, axis) / r;
  em += vec3(0.6, 0.8, 1.0) * exp(-(1.0 - abs(ca)) * 220.0) * exp(-r * 1.3) * smoothstep(0.02, 0.08, r) * 4.0;
  vec2 tq = vec2(length(p.xz) - 0.38, p.y * 2.2);
  em += vec3(0.55, 0.45, 1.0) * exp(-dot(tq, tq) / 0.012) * (0.4 + fbm(p * 4.0 + uTime * 0.08)) * 0.9;
  em += vec3(0.75, 0.65, 1.0) * exp(-(p.x * p.x + p.z * p.z) / 0.0018) * smoothstep(0.04, 0.2, abs(p.y)) * exp(-abs(p.y) * 1.6) * 1.3;
  float s2 = max(1.0 - ca * ca, 1e-3);
  float L = r / s2;
  float lines = exp(-pow((L - 0.16) / 0.008, 2.0)) + exp(-pow((L - 0.26) / 0.01, 2.0)) + exp(-pow((L - 0.42) / 0.014, 2.0));
  em += vec3(0.3, 0.9, 1.0) * lines * smoothstep(0.7, 0.03, r) * 0.6;
  em += vec3(0.25, 0.3, 0.7) * smoothstep(1.0, 0.2, r) * fbm(p * 2.0) * 0.15;
#elif SHAPE == 14
  // Magnetar: gewaltige Feldlinien, laufende Pulse, Ausbrüche
  float r = max(length(p), 1e-4);
  vec3 axis = normalize(vec3(0.25, 1.0, 0.1));
  float ca = dot(p, axis) / r;
  float s2 = max(1.0 - ca * ca, 1e-3);
  float L = r / s2;
  float phi = atan(p.z, p.x);
  float fam = fract(L * 7.0);
  float line = exp(-pow((fam - 0.5) / 0.05, 2.0)) * smoothstep(0.08, 0.7, L) * smoothstep(0.95, 0.4, r);
  float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(L * 40.0 - uTime * 4.0 + phi * 3.0), 6.0);
  vec3 c = mix(vec3(1.0, 0.25, 0.85), vec3(0.2, 0.9, 1.0), 0.5 + 0.5 * sin(L * 9.0 + uTime * 0.5));
  em += c * line * pulse * 1.6;
  float burst = pow(max(sin(uTime * 0.55), 0.0), 30.0);
  float sr = fract(uTime * 0.0875) * 1.3;
  em += vec3(1.0, 0.7, 1.0) * exp(-pow((r - sr) / 0.025, 2.0)) * (1.0 - fract(uTime * 0.0875)) * 1.2;
  em += vec3(1.0, 0.85, 1.0) * exp(-r * 6.0) * burst * 4.0;
#elif SHAPE == 15
  // Sternfresser: Weißer Zwerg saugt einen Roten Riesen aus
  vec3 G = vec3(-0.5, 0.0, 0.0);
  vec3 qg = p - G;
  qg.x *= 1.0 - 0.35 * smoothstep(0.0, 0.32, qg.x);
  float rg = length(qg);
  float inside = smoothstep(0.31, 0.29, rg);
  float mu = sqrt(max(1.0 - rg * rg / 0.09, 0.0));
  em += vec3(1.0, 0.38, 0.15) * inside * (0.4 + 0.6 * mu) * (0.75 + 0.5 * fbm(qg * 6.0 + uTime * 0.03)) * 60.0;
  ab += inside * 300.0;
  em += vec3(1.0, 0.4, 0.15) * exp(-max(rg - 0.3, 0.0) * 18.0) * 0.6;
  vec3 W = vec3(0.5, 0.0, 0.0);
  vec3 qw = p - W;
  float rr = length(qw.xz);
  float ang = atan(qw.z, qw.x);
  float disk = exp(-qw.y * qw.y / 0.00025) * smoothstep(0.24, 0.17, rr) * smoothstep(0.01, 0.03, rr);
  float sp = 0.6 + 0.4 * sin(ang * 3.0 - 1.0 / max(rr, 0.02) * 0.9 + uTime * 3.0);
  em += mix(vec3(1.0, 0.5, 0.2), vec3(0.8, 0.9, 1.0), smoothstep(0.15, 0.03, rr)) * disk * sp * 4.0;
  em += vec3(0.9, 0.95, 1.0) * exp(-dot(qw, qw) * 2500.0) * 20.0;
  // Materiestrom vom Riesen in die Scheibe (quadratische Bézierkurve)
  vec3 A = vec3(-0.2, 0.0, 0.0), B = vec3(0.25, 0.0, -0.25), C = vec3(0.5, 0.0, -0.2);
  float dmin = 10.0;
  for (int i = 0; i <= 12; i++) {
    float t = float(i) / 12.0;
    vec3 bp = mix(mix(A, B, t), mix(B, C, t), t);
    dmin = min(dmin, length(p - bp));
  }
  em += vec3(1.0, 0.5, 0.2) * exp(-dmin * dmin / 0.0008) * (0.6 + 0.6 * n3(p * 8.0 - uTime * 0.2)) * 2.0;
#elif SHAPE == 16
  // WR 140: ineinander geschachtelte Staubschalen eines Doppelsterns
  vec3 q = p; q.xy = rot(0.3) * q.xy;
  float d4 = pow(pow(abs(q.x), 4.0) + pow(abs(q.y), 4.0) + pow(abs(q.z) * 1.4, 4.0), 0.25);
  float d = mix(length(q), d4, 0.65);
  float ph = fract(d / 0.12 - uTime * 0.02);
  float shell = exp(-pow((ph - 0.5) / 0.07, 2.0)) * smoothstep(1.0, 0.15, d) * smoothstep(0.03, 0.1, d);
  float clump = 0.45 + 0.9 * fbm(q * 5.0);
  float lopsided = 0.6 + 0.4 * smoothstep(-0.5, 0.6, q.x + q.y);
  em += vec3(1.0, 0.55, 0.3) * shell * clump * lopsided * 1.4;
  ab = shell * 0.6;
#elif SHAPE == 17
  // Komet: Koma, gerader blauer Gasschweif, gebogener Staubschweif, Jets
  vec3 q = p - vec3(-0.6, 0.0, 0.0);
  float r = length(q);
  float x = q.x;
  float rr = length(q.yz);
  em += vec3(0.65, 1.0, 0.8) * (exp(-r * r / 0.006) * 1.2 + exp(-r * 10.0) * 0.25);
  float gw = 0.0012 + max(x, 0.0) * 0.0035;
  float gas = smoothstep(-0.02, 0.1, x) * exp(-rr * rr / gw) * exp(-max(x, 0.0) * 0.5)
            * (0.55 + 0.9 * n3(vec3(x * 2.5 - uTime * 0.03, q.y * 12.0, q.z * 12.0)));
  em += vec3(0.35, 0.6, 1.0) * gas * 1.6;
  vec2 dq = vec2(q.y + 0.22 * x * x, q.z * 1.3);
  float dw = 0.0025 + max(x, 0.0) * 0.018;
  float dust = smoothstep(-0.02, 0.15, x) * exp(-dot(dq, dq) / dw) * exp(-max(x, 0.0) * 0.4) * (0.7 + 0.5 * fbm(q * 4.0));
  em += vec3(1.0, 0.88, 0.68) * dust * 1.1;
  float jet = smoothstep(0.0, -0.1, x) * exp(-rr * rr / 0.0005) * exp(x * 22.0);
  em += vec3(0.9, 0.95, 1.0) * jet * 1.5;
  ab = dust * 0.3;
#elif SHAPE == 18
  // Supernova: wachsende Explosionswolke (uParam 0..1 nach der Explosion)
  float r = length(p);
  float R = 0.08 + uParam * 0.85;
  float hot = 1.0 - smoothstep(0.0, 0.35, uParam);
  float shell = exp(-pow((r - R) / (0.04 + uParam * 0.12), 2.0));
  float fil = smoothstep(0.82, 0.98, ridge(p / max(R, 0.1) * 1.8 + 3.0)) + 0.5 * smoothstep(0.86, 0.99, ridge(p / max(R, 0.1) * 3.6));
  vec3 c = mix(vec3(1.0, 0.4, 0.2), vec3(0.85, 0.9, 1.0), hot);
  em += c * shell * (0.6 + 2.2 * fil) * (1.0 + hot * 3.0) * smoothstep(0.0, 0.03, uParam);
  em += vec3(0.4, 0.55, 1.0) * exp(-r * r / max(R * R * 0.25, 0.002)) * 0.5 * smoothstep(0.0, 0.05, uParam);
  ab = shell * fil * 0.5;
#elif SHAPE == 19
  // Kilonova: zwei Neutronensterne verschmelzen (uParam < 0.5 Einspiralen, danach Explosion)
  float ph = uParam;
  vec3 axis = vec3(0.0, 1.0, 0.0);
  if (ph < 0.5) {
    float k = ph / 0.5;
    float a = mix(0.45, 0.02, pow(k, 1.6));
    float ang = 6.28318 * 22.0 * (1.0 - pow(1.0 - k, 0.375));
    vec3 s1 = vec3(cos(ang), 0.0, sin(ang)) * a;
    vec3 s2 = -s1;
    em += vec3(0.8, 0.9, 1.0) * (exp(-dot(p - s1, p - s1) * 4000.0) + exp(-dot(p - s2, p - s2) * 4000.0)) * 30.0;
    em += vec3(0.6, 0.7, 1.0) * (exp(-length(p - s1) * 30.0) + exp(-length(p - s2) * 30.0)) * 0.6;
    // Gravitationswellen als Ringmuster in der Bahnebene
    float rr = length(p.xz);
    float wave = sin(rr * 40.0 - ang * 2.0 + atan(p.z, p.x) * 2.0) * 0.5 + 0.5;
    em += vec3(0.35, 0.45, 1.0) * pow(wave, 6.0) * exp(-p.y * p.y * 60.0) * smoothstep(1.0, 0.1, rr) * 0.25 * (0.3 + k);
  } else {
    float k = (ph - 0.5) / 0.5;
    float r = length(p);
    float R = 0.05 + k * 0.75;
    float cosA = abs(p.y) / max(r, 1e-3);
    vec3 c = mix(vec3(1.0, 0.25, 0.12), vec3(0.4, 0.6, 1.0), smoothstep(0.4, 0.9, cosA));
    float blob = smoothstep(R, R * 0.4, r) * (0.5 + 0.8 * fbm(p / max(R, 0.08) * 1.5 + uTime * 0.05));
    em += c * blob * (2.5 - 1.8 * k);
    float jet = exp(-(p.x * p.x + p.z * p.z) / (0.0004 + abs(p.y) * 0.002)) * smoothstep(1.0, 0.0, abs(p.y)) * (1.0 - k * 0.6);
    em += vec3(0.85, 0.9, 1.0) * jet * 4.0;
    em += vec3(1.0, 0.95, 0.9) * exp(-r * r * 300.0) * 4.0 * (1.0 - k);
    ab = blob * 0.6;
  }
#elif SHAPE == 20
  // Sonnensturm: Protuberanzbogen und koronaler Massenauswurf am Sonnenrand (Sonne bei x = -1.4, Radius 1)
  vec3 sc = vec3(-1.4, 0.0, 0.0);
  float rs = length(p - sc);
  // Bogen: Halbkreis über dem Rand
  vec3 q = p - vec3(-0.42, 0.0, 0.0);
  float arc = abs(length(q.xy) - 0.28);
  float tube = length(vec2(arc, q.z)) - 0.035;
  float flow = 0.6 + 0.8 * n3(vec3(atan(q.y, q.x) * 3.0 - uTime * 0.2, q.z * 10.0, 0.0));
  float prom = smoothstep(0.03, -0.02, tube) * step(-0.05, q.x + 0.05) * flow;
  em += vec3(1.0, 0.32, 0.18) * prom * 5.0;
  // CME: Blase, die nach außen wächst
  float ph = fract(uTime * 0.025);
  vec3 cc = vec3(-0.4 + ph * 1.4, 0.15, 0.0);
  float R = 0.12 + ph * 0.7;
  float sh = exp(-pow((length((p - cc) * vec3(1.0, 1.15, 1.0)) - R) / (0.03 + ph * 0.06), 2.0));
  float rope = exp(-pow(length(p.yz - cc.yz) / (0.05 + ph * 0.1), 2.0)) * exp(-pow((p.x - cc.x) / (R * 0.5 + 0.02), 2.0));
  em += vec3(1.0, 0.8, 0.65) * sh * (0.4 + fbm(p * 4.0)) * (1.0 - ph) * 0.7 * step(-0.45, p.x);
  em += vec3(1.0, 0.45, 0.25) * rope * (1.0 - ph) * 0.9;
  // Korona-Strahlen
  float ang = atan(p.y - sc.y, p.x - sc.x);
  em += vec3(1.0, 0.85, 0.7) * pow(n3(vec3(ang * 0.6, uTime * 0.004, 0.3)), 3.0) * exp(-(rs - 1.0) * 3.5) * step(1.0, rs) * 0.1;
  ab = prom * 2.0;
#endif
  // weicher Rand, damit die Würfelkanten nie sichtbar werden
  vec3 ap = abs(p);
  float mask = smoothstep(1.0, 0.7, max(max(ap.x, ap.y), ap.z)) * smoothstep(1.0, 0.45, length(p) * 0.8);
  return vec4(em, ab) * mask;
}

void main() {
  vec3 ro = uCam;
  vec3 rd = normalize(vLocal - uCam);
  vec3 inv = 1.0 / rd;
  vec3 t0 = (-1.0 - ro) * inv, t1 = (1.0 - ro) * inv;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  float tn = max(max(max(tmin.x, tmin.y), tmin.z), 0.0);
  float tf = min(min(tmax.x, tmax.y), tmax.z);
  if (tf <= tn) discard;
  float steps = uSteps;
  float dt = (tf - tn) / steps;
  float t = tn + dt * hash(gl_FragCoord.xy + fract(uTime));
  vec3 col = vec3(0.0);
  float T = 1.0;
  for (int i = 0; i < 160; i++) {
    if (float(i) >= steps || T < 0.02) break;
    vec3 p = ro + rd * t;
    vec4 s = sampleNeb(p);
    float a = exp(-s.a * dt);
    col += T * s.rgb * dt * 2.0;
    T *= a;
    t += dt;
  }
  // Zentralstern (analytisch, unabhängig von der Schrittweite)
#if STAR
  float tc = max(dot(-ro, rd), 0.0);
  float dmin = length(ro + rd * tc);
  float pulse = STAR_PULSE > 0.5 ? 0.55 + 0.45 * pow(0.5 + 0.5 * sin(uTime * 7.0), 4.0) : 1.0;
  col += STAR_COLOR * (exp(-dmin * dmin * 9000.0) * 6.0 + exp(-dmin * 60.0) * 0.5) * pulse * (tc > 0.0 ? 1.0 : 0.0) * max(T, 0.15);
#endif
#if STAR && SPIKES
  {
    vec2 sc = gl_FragCoord.xy - uStarPx;
    float sd = length(sc);
    float sp6 = 0.0;
    for (int i = 0; i < 3; i++) {
      float a = float(i) * 1.0472 + 0.52;
      vec2 dir = vec2(cos(a), sin(a));
      float along = abs(dot(sc, dir));
      float across = abs(dot(sc, vec2(-dir.y, dir.x)));
      sp6 += exp(-across / 1.2) * exp(-along / 140.0);
    }
    col += STAR_COLOR * sp6 * 0.9 * step(0.0, uStarPx.x);
  }
#endif
  col *= uBright;
  col = 1.0 - exp(-col);
  // vormultipliziertes Alpha: Staub verdeckt die Sterne dahinter
  fragColor = vec4(col * uFade, (1.0 - T) * uFade);
}
`;

export const SHAPES = { pillars: 1, crab: 2, cliffs: 3, butterfly: 4, catseye: 5, helix: 6, orion: 7, horsehead: 8, ring: 9, darkcloud: 10, globules: 11, protostar: 12, pulsar: 13, magnetar: 14, binary: 15, wr140: 16, comet: 17, supernova: 18, kilonova: 19, cme: 20 };

export function createNebula(shape, { star = null, starPulse = false, bright = 1, spikes = false } = {}) {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: {
      SHAPE: SHAPES[shape],
      STAR: star ? 1 : 0,
      STAR_PULSE: starPulse ? '1.0' : '0.0',
      SPIKES: spikes ? 1 : 0,
      STAR_COLOR: star ? `vec3(${star.map((x) => x.toFixed(3)).join(',')})` : 'vec3(0.0)',
    },
    uniforms: {
      uNoise: { value: noiseTexture() },
      uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uSteps: { value: 72 },
      uBright: { value: bright },
      uFade: { value: 1 },
      uStarPx: { value: new THREE.Vector2(-1, -1) },
      uParam: { value: 0 },
    },
    side: THREE.BackSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  mesh.frustumCulled = false;
  const inv = new THREE.Matrix4();
  const baseBright = bright;
  return {
    mesh,
    update(camera, time, steps, boost = 1, view = null) {
      if (spikes && view) {
        const v = mesh.position.clone().project(camera);
        const behind = mesh.position.clone().applyMatrix4(camera.matrixWorldInverse).z > 0;
        mat.uniforms.uStarPx.value.set(behind ? -1e5 : (v.x * 0.5 + 0.5) * view[0], (v.y * 0.5 + 0.5) * view[1]);
      }
      mat.uniforms.uBright.value = baseBright * boost;
      mesh.updateMatrixWorld();
      inv.copy(mesh.matrixWorld).invert();
      mat.uniforms.uCam.value.copy(camera.position).applyMatrix4(inv);
      mat.uniforms.uTime.value = time;
      mat.uniforms.uSteps.value = steps;
    },
    setFade(f) { mat.uniforms.uFade.value = f; },
    setParam(v) { mat.uniforms.uParam.value = v; },
  };
}

// Junge, helle Sterne in und um den Nebel
export function createClusterStars(count, spread, seed = 1, colors = [[0.8, 0.88, 1], [1, 0.95, 0.85]]) {
  let s = seed >>> 0;
  const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (R() * 2 - 1) * spread[0];
    pos[i * 3 + 1] = (R() * 2 - 1) * spread[1];
    pos[i * 3 + 2] = (R() * 2 - 1) * spread[2];
    const c = colors[Math.floor(R() * colors.length)];
    const b = 0.2 + Math.pow(R(), 6) * 2.5;
    col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `
      in vec3 color; uniform float uPx; out vec3 vC;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv; gl_Position.z = 0.0;
        if (mv.z > 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        float b = max(color.r, max(color.g, color.b));
        vC = color;
        gl_PointSize = (2.0 + 9.0 * clamp(b - 0.6, 0.0, 2.0)) * uPx;
      }`,
    fragmentShader: /* glsl */ `
      in vec3 vC; out vec4 fragColor;
      void main() {
        vec2 p = gl_PointCoord - 0.5; float r = length(p);
        float a = exp(-r * r * 60.0) + 0.25 * exp(-r * 9.0);
        a *= smoothstep(0.5, 0.3, r);
        fragColor = vec4(vC * a, 1.0);
      }`,
    uniforms: { uPx: { value: 1 } },
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  return pts;
}
