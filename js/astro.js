import * as THREE from '../vendor/three.module.min.js';

// Astronomische Hilfsfunktionen. Alle Richtungen werden in das Szenen-
// Koordinatensystem überführt: galaktisch ausgerichtet, X = galaktisches
// Zentrum, Y = galaktischer Nordpol (wie der Sternkatalog).

const D2R = Math.PI / 180;
const EPS = 23.43928 * D2R;
const G = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.4448296300, 0.7469822445],
  [-0.8676661490, -0.1980763734, 0.4559837762],
];

export const KM_UNIT = 1000;          // Szeneneinheit in den Sonnensystem-Stationen: 1000 km
export const AU = 149597.87;          // in Szeneneinheiten
export const PC_PER_LY = 0.306601;

export function equToScene(x, y, z, out = new THREE.Vector3()) {
  const gx = G[0][0] * x + G[0][1] * y + G[0][2] * z;
  const gy = G[1][0] * x + G[1][1] * y + G[1][2] * z;
  const gz = G[2][0] * x + G[2][1] * y + G[2][2] * z;
  return out.set(gx, gz, -gy);
}

export function eclToScene(x, y, z, out = new THREE.Vector3()) {
  const ye = y * Math.cos(EPS) - z * Math.sin(EPS);
  const ze = y * Math.sin(EPS) + z * Math.cos(EPS);
  return equToScene(x, ye, ze, out);
}

export function raDecToScene(raDeg, decDeg, dist = 1, out = new THREE.Vector3()) {
  const a = raDeg * D2R, d = decDeg * D2R;
  return equToScene(Math.cos(d) * Math.cos(a) * dist, Math.cos(d) * Math.sin(a) * dist, Math.sin(d) * dist, out);
}

export function julianDay(date = new Date()) {
  return date.getTime() / 86400000 + 2440587.5;
}

// Bahnelemente (JPL, Näherung 1800–2050): a, e, I, L, Länge Perihel, Knoten + Raten/Jhdt.
const EL = {
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.01262724],
  pluto: [39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684, -0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
  ceres: [2.7675, 0.0758, 10.59, 153.0, 153.9, 80.3, 0, 0, 0, 7820.7, 0, 0],
};

// Heliozentrische Position in Szeneneinheiten (1000 km)
export function planetPos(name, jd = julianDay(), out = new THREE.Vector3()) {
  const e0 = EL[name];
  const T = (jd - 2451545.0) / 36525;
  const a = e0[0] + e0[6] * T;
  const e = e0[1] + e0[7] * T;
  const I = (e0[2] + e0[8] * T) * D2R;
  const L = e0[3] + e0[9] * T;
  const wbar = e0[4] + e0[10] * T;
  const node = (e0[5] + e0[11] * T) * D2R;
  const w = wbar * D2R - node;
  let M = ((L - wbar) % 360) * D2R;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cn = Math.cos(node), sn = Math.sin(node), ci = Math.cos(I), si = Math.sin(I);
  const x = (cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp;
  const y = (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp;
  const z = (sw * si) * xp + (cw * si) * yp;
  return eclToScene(x * AU, y * AU, z * AU, out);
}

// Geozentrische Mondposition (Näherung, reicht für Phase und Richtung)
export function moonPosFromEarth(jd = julianDay(), out = new THREE.Vector3()) {
  const d = jd - 2451545.0;
  const L = (218.316 + 13.176396 * d) * D2R;
  const M = (134.963 + 13.064993 * d) * D2R;
  const F = (93.272 + 13.229350 * d) * D2R;
  const lon = L + 6.289 * D2R * Math.sin(M);
  const lat = 5.128 * D2R * Math.sin(F);
  const r = (385001 - 20905 * Math.cos(M)) / KM_UNIT;
  return eclToScene(r * Math.cos(lat) * Math.cos(lon), r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat), out);
}
