// Farbe eines Sterns aus dem B-V-Farbindex (JS- und GLSL-Version identisch)

export function bvToTemp(bv) {
  bv = Math.min(Math.max(bv, -0.4), 2.0);
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

export function tempToRGB(t) {
  t = Math.min(Math.max(t, 1000), 40000) / 100;
  const c = (v) => Math.min(Math.max(v, 0), 1);
  const r = t <= 66 ? 1 : c(1.292936 * Math.pow(t - 60, -0.1332047));
  const g = t <= 66 ? c(0.3900816 * Math.log(t) - 0.6318414) : c(1.1298909 * Math.pow(t - 60, -0.0755148));
  const b = t >= 66 ? 1 : t <= 19 ? 0 : c(0.5432068 * Math.log(t - 10) - 1.1962541);
  return [r, g, b];
}

export function bvToRGB(bv, sat = 0.75) {
  let [r, g, b] = tempToRGB(bvToTemp(bv));
  r = 1 + (r - 1) * sat; g = 1 + (g - 1) * sat; b = 1 + (b - 1) * sat;
  const m = Math.max(r, g, b);
  return [r / m, g / m, b / m];
}

export const GLSL_COLOR = /* glsl */ `
float bvToTemp(float bv) {
  bv = clamp(bv, -0.4, 2.0);
  return 4600.0 * (1.0 / (0.92 * bv + 1.7) + 1.0 / (0.92 * bv + 0.62));
}
vec3 tempToRGB(float t) {
  t = clamp(t, 1000.0, 40000.0) / 100.0;
  float r = t <= 66.0 ? 1.0 : clamp(1.292936 * pow(t - 60.0, -0.1332047), 0.0, 1.0);
  float g = t <= 66.0 ? clamp(0.3900816 * log(t) - 0.6318414, 0.0, 1.0)
                      : clamp(1.1298909 * pow(t - 60.0, -0.0755148), 0.0, 1.0);
  float b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.5432068 * log(t - 10.0) - 1.1962541, 0.0, 1.0));
  return vec3(r, g, b);
}
vec3 bvToRGB(float bv) {
  vec3 c = mix(vec3(1.0), tempToRGB(bvToTemp(bv)), 0.75);
  return c / max(c.r, max(c.g, c.b));
}
`;

// Physikalische Größen eines Sterns (grobe Näherung aus Helligkeit und Farbe)
export const PC_PER_AU = 4.84814e-6;
export const PC_PER_RSUN = 2.25461e-8;

export function starRadiusPc(absmag, bv) {
  const L = Math.pow(10, -0.4 * (absmag - 4.83));
  const T = bvToTemp(bv);
  let R = Math.sqrt(L) * Math.pow(5778 / T, 2);
  R = Math.min(Math.max(R, 0.12), 900);
  return R * PC_PER_RSUN;
}
