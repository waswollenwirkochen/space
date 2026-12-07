import * as THREE from '../../vendor/three.module.min.js';
import { equToScene, julianDay, planetPos, moonPosFromEarth } from '../astro.js';
import { GLSL_NOISE } from '../noise.js';

// „Nacht im Zeitraffer“: der echte Himmel über Leipzig von der Abend- bis zur
// Morgendämmerung. Sterne, Mond und Planeten stehen dort, wo sie wirklich stehen.
// Zeitraffer wählbar, Umsehen mit Maus/Touch, Pfeiltasten oder Gamepad,
// Hinweise auf Auf- und Untergänge.

const LAT = 51.34, LON = 12.37;
const D2R = Math.PI / 180;
const LAPSES = [1, 2, 3, 5, 10, 30, 60, 300, 1200];
const R_SKY = 4;

// Grenzgröße mit bloßem Auge je Bortle-Klasse
const NELM = [0, 7.0, 6.8, 6.5, 6.1, 5.6, 5.1, 4.6, 4.2, 4.0];

const PLANETS = [
  { id: 'mercury', name: 'Merkur', H: -0.6, col: [1, 0.92, 0.82] },
  { id: 'venus', name: 'Venus', H: -4.4, col: [1, 0.97, 0.88] },
  { id: 'mars', name: 'Mars', H: -1.5, col: [1, 0.62, 0.42] },
  { id: 'jupiter', name: 'Jupiter', H: -9.4, col: [1, 0.95, 0.86] },
  { id: 'saturn', name: 'Saturn', H: -8.9, col: [1, 0.9, 0.72] },
];

// Helle Sterne, deren Aufgang einen Hinweis bekommt
const STAR_HINTS = [
  { name: 'Sirius', text: 'Sirius geht auf – der hellste Stern am Nachthimmel' },
  { name: 'Betelgeuse', text: 'Orion geht auf' },
  { name: 'Arcturus', text: 'Arktur geht auf' },
  { name: 'Regulus', text: 'Regulus geht auf – das Herz des Löwen' },
  { name: 'Spica', text: 'Spica geht auf' },
  { name: 'Antares', text: 'Antares geht auf – das rote Herz des Skorpions' },
  { name: 'Aldebaran', text: 'Aldebaran geht auf – das Auge des Stiers' },
  { name: 'Altair', text: 'Altair geht auf' },
  { name: 'Procyon', text: 'Procyon geht auf' },
];

const DIRS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const DIRS_SHORT = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
const dirName = (az) => DIRS[Math.round(((az / D2R) % 360 + 360) % 360 / 45) % 8];

function basisAt(ms) {
  const jd = julianDay(new Date(ms));
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0);
  const lst = (gmst + LON) * D2R;
  const phi = LAT * D2R;
  const Z = equToScene(Math.cos(phi) * Math.cos(lst), Math.cos(phi) * Math.sin(lst), Math.sin(phi));
  const N = equToScene(-Math.sin(phi) * Math.cos(lst), -Math.sin(phi) * Math.sin(lst), Math.cos(phi));
  const E = new THREE.Vector3().crossVectors(N, Z).normalize();
  return { Z, N, E, jd };
}
const altOf = (d, b) => Math.asin(THREE.MathUtils.clamp(d.dot(b.Z), -1, 1));
const azOf = (d, b) => Math.atan2(d.dot(b.E), d.dot(b.N));

function sunDir(jd, out = new THREE.Vector3()) { return planetPos('earth', jd, out).negate().normalize(); }
function sunAltAt(ms) { const b = basisAt(ms); return altOf(sunDir(b.jd), b); }

// Beginn der nächsten Nacht (oder jetzt, falls es schon dunkel ist) und ihr Ende
function nightWindow(fromMs) {
  const H0 = -0.833 * D2R;
  let start = fromMs;
  if (sunAltAt(fromMs) > H0) {
    let t = fromMs, prev = sunAltAt(t);
    for (let i = 0; i < 36 * 6; i++) {
      t += 600000; const a = sunAltAt(t);
      if (prev > H0 && a <= H0) break;
      prev = a;
    }
    start = t - 25 * 60000;
  }
  let t = start + 3600000, prev = sunAltAt(t);
  for (let i = 0; i < 30 * 6; i++) {
    t += 600000; const a = sunAltAt(t);
    if (prev < H0 && a >= H0) break;
    prev = a;
  }
  return { start, end: t + 25 * 60000 };
}

// ------------------------------------------------------------------- Horizont und Himmelslicht
const skyVert = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
}`;
const skyFrag = /* glsl */ `
uniform vec3 uZ, uN, uE, uSun, uMoon;
uniform float uBortle, uMoonLum;
in vec3 vDir;
out vec4 fragColor;
${GLSL_NOISE}
void main() {
  vec3 d = normalize(vDir);
  float alt = asin(clamp(dot(d, uZ), -1.0, 1.0));
  // Horizont fest am Boden (Azimut relativ zu Norden)
  float az = atan(dot(d, uE), dot(d, uN));
  float hills = 0.022 + 0.018 * vnoise(vec3(az * 3.0, 0.0, 1.0)) + 0.01 * vnoise(vec3(az * 14.0, 2.0, 0.0));
  float trees = 0.012 * pow(vnoise(vec3(az * 90.0, 5.0, 0.0)), 2.0) * step(0.45, vnoise(vec3(az * 6.0, 9.0, 0.0)));
  float cell = floor(az * 22.0);
  float roofs = step(0.72, hash3(vec3(cell, 1.0, 7.0))) * (0.012 + 0.02 * hash3(vec3(cell, 3.0, 1.0))) * step(0.2, vnoise(vec3(az * 2.0, 7.0, 7.0)));
  float edge = hills + trees + roofs;
  float ground = smoothstep(edge + 0.002, edge - 0.002, alt);
  float h = max(alt, 0.0);
  // Sonne: Dämmerung von −18° bis über den Horizont
  float sAlt = asin(clamp(dot(uSun, uZ), -1.0, 1.0));
  float tw = smoothstep(-0.314, 0.06, sAlt);
  float day = tw * tw * tw;
  vec3 sh = normalize(uSun - uZ * dot(uSun, uZ));
  vec3 dh = normalize(d - uZ * dot(d, uZ) + 1e-5);
  float toSun = pow(max(dot(sh, dh), 0.0), 3.0);
  vec3 zen = mix(vec3(0.02, 0.04, 0.11), vec3(0.16, 0.32, 0.65), smoothstep(-0.1, 0.05, sAlt));
  vec3 hor = mix(vec3(0.10, 0.16, 0.30), vec3(0.45, 0.6, 0.85), smoothstep(-0.1, 0.05, sAlt));
  vec3 col = mix(hor, zen, smoothstep(0.0, 0.7, h)) * day;
  // Abendrot über dem Sonnenort
  col += vec3(1.0, 0.42, 0.14) * toSun * exp(-h * 6.0) * smoothstep(-0.22, -0.02, sAlt) * (1.0 - smoothstep(0.0, 0.15, sAlt)) * 0.9;
  col += vec3(0.6, 0.35, 0.45) * exp(-h * 3.0) * smoothstep(-0.2, -0.05, sAlt) * (1.0 - smoothstep(-0.02, 0.1, sAlt)) * 0.12;
  // Lichtglocke der Stadt
  float b = (uBortle - 1.0) / 8.0;
  float toward = 0.6 + 0.4 * max(cos(az - 2.6), 0.0);
  float glow = b * b * (exp(-h * 5.0) * 0.5 * toward + 0.07 * b);
  col += mix(vec3(0.95, 0.6, 0.35), vec3(0.35, 0.4, 0.55), smoothstep(0.0, 0.8, h)) * glow;
  // Mondlicht hellt den Himmel auf
  float mAlt = dot(uMoon, uZ);
  col += vec3(0.22, 0.28, 0.42) * uMoonLum * smoothstep(-0.02, 0.2, mAlt) * (0.05 + 0.5 * pow(max(dot(d, uMoon), 0.0), 24.0));
  vec3 gcol = vec3(0.008, 0.01, 0.014) + vec3(0.5, 0.3, 0.15) * b * 0.05 + vec3(0.03, 0.04, 0.06) * day + vec3(0.01) * uMoonLum;
  float a = max(ground, clamp(day * 1.4, 0.0, 0.92));
  fragColor = vec4(mix(col, gcol, ground), a);
}`;

// ------------------------------------------------------------------- Mond mit echter Phase
const moonVert = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
}`;
const moonFrag = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uR, uU, uF, uSun, uMx, uMy, uMz;
uniform float uScale, uVis, uDay;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 q = vUv * uScale;     // Mondscheibe: |q| < 1
  float r = length(q);
  float illum = 0.5 + 0.5 * dot(uSun, -uF);
  // Halo um den Mond, stärker bei Vollmond
  float halo = (exp(-max(r - 1.0, 0.0) * 1.2) * 0.05 + exp(-max(r - 1.0, 0.0) * 0.25) * 0.03) * illum * illum * step(1.0, r);
  vec3 col = vec3(0.75, 0.8, 0.9) * halo;
  float a = 0.0;
  if (r < 1.0) {
    float z = sqrt(1.0 - r * r);
    vec3 n = q.x * uR + q.y * uU + z * uF;
    float lon = atan(dot(n, uMx), dot(n, uMz));
    float lat = asin(clamp(dot(n, uMy), -1.0, 1.0));
    vec3 albedo = texture(uMap, vec2(0.5 + lon / 6.2831853, 0.5 + lat / 3.1415927)).rgb;
    float lit = smoothstep(-0.02, 0.06, dot(n, uSun)) * (0.25 + 0.75 * max(dot(n, uSun), 0.0));
    vec3 c = albedo * (lit * 2.4 + 0.02);
    float edge = smoothstep(1.0, 0.97, r);
    col = mix(col, c, edge);
    a = edge;
  }
  fragColor = vec4(col * uVis, a * uVis * (1.0 - uDay * 0.5));
}`;

// ------------------------------------------------------------------- Planeten als helle Punkte
const planVert = /* glsl */ `
in float aMag;
in vec3 aCol;
uniform float uLimit, uPx, uZenExt;
uniform vec3 uZ;
out vec3 vC; out float vS, vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = 0.0;
  float sa = dot(normalize(position), uZ);
  float flux = exp2(-1.328771 * (aMag - uLimit));
  flux *= sa < 0.0 ? 0.0 : exp(-uZenExt * (1.0 / (sa + 0.06) - 1.0));
  float f1 = max(flux, 1.0);
  vS = 1.1 * uPx * pow(f1, 0.21);
  vA = min(flux, 1.0);
  vC = aCol * (0.6 + 0.4 * min(log(f1) / 6.0, 1.0));
  gl_PointSize = vS * 10.0;
}`;
const planFrag = /* glsl */ `
in vec3 vC; in float vS, vA;
out vec4 fragColor;
void main() {
  vec2 rp = (gl_PointCoord - 0.5) * vS * 10.0;
  float core = exp(-dot(rp, rp) / (2.0 * vS * vS));
  float halo = 0.12 * exp(-length(rp) / (vS * 1.6));
  fragColor = vec4(vC * (core + halo) * vA, 0.0);
}`;

function fmtTime(ms) {
  return new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
}
function fmtDay(ms) {
  return new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Berlin' });
}

const CSS = `
#nsky { position: fixed; inset: 0; pointer-events: none; z-index: 4; font-family: inherit; }
#nsky .lbl { position: absolute; transform: translate(-50%, 0); color: rgba(220,228,245,.55); font-size: 13px; letter-spacing: .08em; white-space: nowrap; text-shadow: 0 0 6px #000; }
#nsky .cmp { color: rgba(255,214,170,.55); font-size: 15px; letter-spacing: .2em; transform: translate(-50%, -130%); }
#nsky .ring { position: absolute; width: 56px; height: 56px; margin: -28px 0 0 -28px; border-radius: 50%; border: 2px solid rgba(255,230,180,.9); animation: nsk-pulse 1.4s ease-out infinite; }
#nsky .arrow { position: absolute; width: 0; height: 0; border-left: 14px solid transparent; border-right: 14px solid transparent; border-bottom: 26px solid rgba(255,230,180,.9); margin: -13px 0 0 -14px; animation: nsk-blink 1s ease-in-out infinite; }
#nsky .hint { position: absolute; transform: translate(-50%, 0); padding: 6px 12px; border-radius: 10px; background: rgba(10,14,24,.55); color: #f3eadb; font-size: 17px; white-space: nowrap; }
#nsky .hint small { color: #c9b9a0; font-size: 14px; margin-left: 8px; }
@keyframes nsk-pulse { 0% { transform: scale(.6); opacity: 1; } 100% { transform: scale(1.6); opacity: 0; } }
@keyframes nsk-blink { 50% { opacity: .25; } }
`;

export function nightSkyStop() {
  let horizon, moon, plan, overlay, els = {};
  let sim = 0, win = null;
  let az = 135 * D2R, alt = 22 * D2R, fov = 60;
  let lastInput = -1e9, focus = null;
  let drag = null;
  let prevAlt = new Map();
  const queue = [];
  let hint = null;
  const objs = [];
  let starIdx = [];
  let onDown, onMove, onUp, onWheel;
  const settingsRef = { ctx: null };

  function lapse() { return parseFloat(settingsRef.ctx.settings.lapse || '5'); }

  function el(cls, html = '') {
    const e = document.createElement('div'); e.className = cls; e.innerHTML = html; overlay.appendChild(e); return e;
  }

  function project(dir, camera, w, h) {
    const p = dir.clone().multiplyScalar(R_SKY).project(camera);
    const behind = dir.dot(camera.getWorldDirection(new THREE.Vector3())) < 0;
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, behind, on: !behind && Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.92 };
  }

  function pushHint(o, text) {
    if (settingsRef.ctx.settings.hints === 'off') return;
    if (queue.length > 3) queue.shift();
    queue.push({ o, text, at: sim });
  }

  return {
    id: 'nightsky', title: 'Nacht im Zeitraffer', sub: 'der echte Himmel über Leipzig, von Abend- bis Morgendämmerung',
    notes: ['Umsehen: mit der Maus ziehen, Pfeiltasten oder Gamepad · Mausrad zoomt · +/− ändert den Zeitraffer'],
    duration: Infinity, rawDt: true, bgPos: new THREE.Vector3(), exposure: 1, limit: 4.5, skyIntensity: 0, ext: 0.22,
    zen: new THREE.Vector3(0, 1, 0), fov: 60,
    init(ctx) {
      settingsRef.ctx = ctx;
      ctx.camera.near = 0.001; ctx.camera.far = 20; ctx.camera.updateProjectionMatrix();
      ctx.camera.position.set(0, 0, 0);
      ctx.starUniforms.uHideA.value = 0; ctx.starUniforms.uHideFadeA.value = 0;
      const t0 = new URLSearchParams(location.search).get('t0'); // Debug: Startzeit
      win = nightWindow(t0 ? Date.parse(t0) : Date.now());
      sim = win.start;
      const b = basisAt(sim);
      horizon = new THREE.Mesh(new THREE.SphereGeometry(5, 96, 48), new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: skyVert, fragmentShader: skyFrag,
        uniforms: { uZ: { value: b.Z.clone() }, uN: { value: b.N.clone() }, uE: { value: b.E.clone() }, uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uBortle: { value: 8 }, uMoonLum: { value: 0 } },
        side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }));
      horizon.frustumCulled = false; horizon.renderOrder = 1;
      ctx.group.add(horizon);

      // Planeten
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PLANETS.length * 3), 3));
      g.setAttribute('aMag', new THREE.BufferAttribute(new Float32Array(PLANETS.length), 1));
      g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(PLANETS.flatMap((p) => p.col)), 3));
      plan = new THREE.Points(g, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: planVert, fragmentShader: planFrag,
        uniforms: { uLimit: { value: 4 }, uPx: { value: 1 }, uZ: { value: b.Z.clone() }, uZenExt: { value: 0.22 } },
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      plan.frustumCulled = false; plan.renderOrder = 0;
      ctx.group.add(plan);

      // Mond
      const mt = new THREE.TextureLoader().load(new URL('../../textures/moon.jpg', import.meta.url).href);
      mt.wrapS = THREE.RepeatWrapping;
      moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: moonVert, fragmentShader: moonFrag,
        uniforms: { uMap: { value: mt }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uMx: { value: new THREE.Vector3() }, uMy: { value: new THREE.Vector3() }, uMz: { value: new THREE.Vector3() }, uScale: { value: 14 }, uVis: { value: 1 }, uDay: { value: 0 } },
        transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }));
      moon.frustumCulled = false; moon.renderOrder = 2;
      ctx.group.add(moon);

      // Objekte für Hinweise
      PLANETS.forEach((p) => objs.push({ kind: 'planet', id: p.id, name: p.name, dir: new THREE.Vector3(), mag: 9 }));
      objs.push({ kind: 'moon', id: 'moon', name: 'Mond', dir: new THREE.Vector3() });
      objs.push({ kind: 'sun', id: 'sun', name: 'Sonne', dir: new THREE.Vector3() });
      if (ctx.meta) {
        for (const s of STAR_HINTS) {
          const m = ctx.meta.find((x) => x[1] === s.name);
          if (!m) continue;
          const i = m[0], d = ctx.stars.data;
          objs.push({ kind: 'star', id: s.name, name: s.name, text: s.text, dir: new THREE.Vector3(d[i * 5], d[i * 5 + 1], d[i * 5 + 2]).normalize() });
        }
      }
      starIdx = objs;

      // Overlay
      if (!document.getElementById('nsky-css')) { const st = document.createElement('style'); st.id = 'nsky-css'; st.textContent = CSS; document.head.appendChild(st); }
      overlay = document.createElement('div'); overlay.id = 'nsky'; document.body.appendChild(overlay);
      els.cmp = DIRS_SHORT.map((t) => el('lbl cmp', t));
      els.names = objs.filter((o) => o.kind === 'planet' || o.kind === 'moon').map((o) => ({ o, e: el('lbl', o.name) }));
      els.ring = el('ring'); els.arrow = el('arrow'); els.hint = el('hint');
      els.ring.style.display = els.arrow.style.display = els.hint.style.display = 'none';

      // Umsehen
      const cv = document.querySelector('canvas');
      onDown = (e) => { drag = { x: e.clientX, y: e.clientY }; };
      onMove = (e) => {
        if (!drag) return;
        const k = fov / window.innerHeight * D2R;
        az -= (e.clientX - drag.x) * k; alt += (e.clientY - drag.y) * k;
        drag = { x: e.clientX, y: e.clientY };
        lastInput = ctx.time; focus = null;
      };
      onUp = () => { drag = null; };
      onWheel = (e) => { fov = THREE.MathUtils.clamp(fov * (e.deltaY > 0 ? 1.08 : 0.92), 20, 90); lastInput = ctx.time; };
      cv.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      cv.addEventListener('wheel', onWheel, { passive: true });
      this.prevSim = sim;
    },
    onKey(k) {
      const ctx = settingsRef.ctx;
      if (k !== '+' && k !== '=' && k !== '-') return false;
      const cur = LAPSES.indexOf(lapse());
      const next = LAPSES[THREE.MathUtils.clamp((cur < 0 ? 3 : cur) + (k === '-' ? -1 : 1), 0, LAPSES.length - 1)];
      ctx.settings.lapse = String(next);
      const sel = document.querySelector('select[data-key="lapse"]'); if (sel) sel.value = String(next);
      try { localStorage.setItem('space-settings-v1', JSON.stringify(ctx.settings)); } catch { /* egal */ }
      ctx.hud.live(next === 1 ? 'Echtzeit' : `Zeitraffer ${next}-fach`);
      return true;
    },
    update(dt, t, ctx) {
      const prevSim = sim;
      sim += dt * 1000 * lapse();
      if (sim > win.end) {
        win = nightWindow(win.end + 3600000);
        sim = win.start;
        prevAlt.clear();
        pushHint(objs.find((o) => o.id === 'sun'), 'Die nächste Nacht beginnt');
      }
      const b = basisAt(sim);
      this.zen.copy(b.Z);
      const jd = b.jd;
      const earth = planetPos('earth', jd);
      const sd = earth.clone().negate().normalize();
      const sAlt = altOf(sd, b);
      // Mond: Richtung und beleuchteter Anteil
      const md = moonPosFromEarth(jd).normalize();
      const illum = 0.5 - 0.5 * md.dot(sd);
      const mAlt = altOf(md, b);

      // Planeten: Richtung und Helligkeit
      const pos = plan.geometry.attributes.position, mag = plan.geometry.attributes.aMag;
      PLANETS.forEach((p, i) => {
        const hp = planetPos(p.id, jd);
        const v = hp.clone().sub(earth);
        const r = hp.length() / 149597.87, D = v.length() / 149597.87;
        const dir = v.normalize();
        const m = p.H + 5 * Math.log10(r * D);
        pos.setXYZ(i, dir.x * R_SKY, dir.y * R_SKY, dir.z * R_SKY);
        mag.setX(i, m);
        objs[i].dir.copy(dir); objs[i].mag = m;
      });
      pos.needsUpdate = true; mag.needsUpdate = true;
      objs[PLANETS.length].dir.copy(md);
      objs[PLANETS.length + 1].dir.copy(sd);

      // Grenzgröße: Lichtverschmutzung, Dämmerung, Mondlicht
      const bortle = Math.max(1, Math.min(9, parseInt(ctx.settings.bortle || '8', 10)));
      const sDeg = sAlt / D2R;
      const tw = THREE.MathUtils.clamp;
      const twCap = sDeg <= -18 ? 99 : sDeg <= -12 ? 7 - (sDeg + 18) / 6 * 1.7 : sDeg <= -6 ? 5.3 - (sDeg + 12) / 6 * 2.8 : 2.5 - (sDeg + 6) / 6 * 4;
      const moonPen = illum * tw(Math.sin(mAlt) * 2, 0, 1) * (1.6 - bortle * 0.12);
      const nelm = Math.min(NELM[bortle], twCap) - Math.max(moonPen, 0);
      this.limit = nelm - 1.6;
      this.skyIntensity = 0.5 * Math.pow(tw((nelm - 5.0) / 2.0, 0, 1), 1.5);
      plan.material.uniforms.uLimit.value = this.limit;
      plan.material.uniforms.uPx.value = ctx.px();
      plan.material.uniforms.uZ.value.copy(b.Z);
      const hu = horizon.material.uniforms;
      hu.uZ.value.copy(b.Z); hu.uN.value.copy(b.N); hu.uE.value.copy(b.E);
      hu.uSun.value.copy(sd); hu.uMoon.value.copy(md);
      hu.uBortle.value = bortle; hu.uMoonLum.value = illum;

      // Hinweise: Aufgänge, höchster Stand
      if (prevSim !== sim) {
        for (const o of objs) {
          const a = altOf(o.dir, b);
          const p = prevAlt.get(o.id);
          if (p !== undefined) {
            const thr = o.kind === 'sun' ? -0.833 * D2R : o.kind === 'moon' ? 0.0 : 1.0 * D2R;
            const dirTxt = dirName(azOf(o.dir, b));
            if (p.a < thr && a >= thr) {
              if (o.kind === 'planet' && o.mag < 3) pushHint(o, `${o.name} geht auf`);
              else if (o.kind === 'moon') pushHint(o, `Der Mond geht auf · ${Math.round(illum * 100)} % beleuchtet`);
              else if (o.kind === 'star') pushHint(o, o.text);
              else if (o.kind === 'sun') pushHint(o, 'Sonnenaufgang');
            }
            if (p.a >= thr && a < thr) {
              if (o.kind === 'sun') pushHint(o, 'Sonnenuntergang');
              else if (o.kind === 'moon') pushHint(o, 'Der Mond geht unter');
              else if (o.kind === 'planet' && o.mag < 1) pushHint(o, `${o.name} geht unter`);
            }
            if ((o.kind === 'planet' && o.mag < 1.5 || o.kind === 'moon') && p.d > 0 && a - p.a <= 0 && a > 12 * D2R) {
              pushHint(o, `${o.kind === 'moon' ? 'Der Mond' : o.name} steht jetzt am höchsten`);
            }
            o.lastDir = dirTxt;
            prevAlt.set(o.id, { a, d: a - p.a });
          } else prevAlt.set(o.id, { a, d: 0 });
        }
        // Dämmerungsstufen
        const pS = this.prevSun;
        if (pS !== undefined) {
          if (pS > -18 && sDeg <= -18) pushHint(null, 'Astronomische Nacht – jetzt ist es richtig dunkel');
          if (pS < -18 && sDeg >= -18) pushHint(null, 'Die Morgendämmerung beginnt');
        }
        this.prevSun = sDeg;
      }

      // Blick: Auto-Schwenk, Fokus auf neue Hinweise, sonst Nutzereingabe
      const inp = ctx.input();
      if (inp.yaw || inp.pitch) { az += inp.yaw * dt * 0.6; alt += inp.pitch * dt * 0.4; lastInput = ctx.time; focus = null; }
      const auto = ctx.time - lastInput > 90;
      if (!hint && queue.length) {
        hint = { ...queue.shift(), until: ctx.time + 9 };
        if (hint.o) hint.time = sim;
        if (auto && hint.o && altOf(hint.o.dir, b) > 2 * D2R) focus = { o: hint.o, until: ctx.time + 30 };
      }
      if (hint && ctx.time > hint.until) hint = null;
      if (auto) {
        if (focus && ctx.time < focus.until) {
          const fa = azOf(focus.o.dir, b), fl = Math.max(altOf(focus.o.dir, b), 8 * D2R);
          let da = Math.atan2(Math.sin(fa - az), Math.cos(fa - az));
          az += da * (1 - Math.exp(-dt * 0.35));
          alt += (Math.min(fl + 6 * D2R, 60 * D2R) - alt) * (1 - Math.exp(-dt * 0.35));
        } else {
          focus = null;
          az += dt * 0.0042; // eine volle Runde in rund 25 Minuten
          alt += (24 * D2R - alt) * (1 - Math.exp(-dt * 0.3));
        }
      }
      alt = THREE.MathUtils.clamp(alt, -2 * D2R, 88 * D2R);
      this.fov = fov;
      const dir = b.N.clone().multiplyScalar(Math.cos(alt) * Math.cos(az)).addScaledVector(b.E, Math.cos(alt) * Math.sin(az)).addScaledVector(b.Z, Math.sin(alt));
      ctx.camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, b.Z));
      ctx.camera.updateMatrixWorld();

      // Mond-Quad zur Kamera ausrichten
      const ang = 0.52 * D2R;
      const size = 2 * R_SKY * Math.tan(ang / 2) * 14;
      moon.position.copy(md).multiplyScalar(R_SKY);
      moon.quaternion.copy(ctx.camera.quaternion);
      moon.scale.setScalar(size);
      moon.updateMatrixWorld();
      const mu = moon.material.uniforms;
      mu.uR.value.set(1, 0, 0).applyQuaternion(moon.quaternion);
      mu.uU.value.set(0, 1, 0).applyQuaternion(moon.quaternion);
      mu.uF.value.set(0, 0, 1).applyQuaternion(moon.quaternion);
      mu.uSun.value.copy(sd);
      const ncp = equToScene(0, 0, 1);
      mu.uMz.value.copy(md).negate();
      mu.uMy.value.copy(ncp).addScaledVector(mu.uMz.value, -ncp.dot(mu.uMz.value)).normalize();
      mu.uMx.value.crossVectors(mu.uMy.value, mu.uMz.value);
      mu.uVis.value = THREE.MathUtils.smoothstep(mAlt, -0.5 * D2R, 0.5 * D2R);
      mu.uDay.value = THREE.MathUtils.smoothstep(sDeg, -10, 0);

      // Overlay
      const W = window.innerWidth, H = window.innerHeight;
      const showLabels = ctx.settings.hints !== 'off';
      DIRS_SHORT.forEach((_, i) => {
        const a = i * 45 * D2R;
        const d = b.N.clone().multiplyScalar(Math.cos(a)).addScaledVector(b.E, Math.sin(a)).addScaledVector(b.Z, 0.01);
        const p = project(d, ctx.camera, W, H);
        const e = els.cmp[i];
        e.style.display = p.on ? '' : 'none';
        if (p.on) { e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; }
      });
      for (const { o, e } of els.names) {
        const p = project(o.dir, ctx.camera, W, H);
        const vis = showLabels && p.on && altOf(o.dir, b) > 0.5 * D2R && (o.kind === 'moon' ? mu.uVis.value > 0.5 : o.mag < this.limit + 1.2);
        e.style.display = vis ? '' : 'none';
        if (vis) { e.style.left = `${p.x}px`; e.style.top = `${p.y + 14}px`; }
      }
      const { ring, arrow, hint: hb } = els;
      if (hint) {
        const when = fmtTime(hint.at);
        const where = hint.o ? ` · ${dirName(azOf(hint.o.dir, b))}` : '';
        hb.innerHTML = `${hint.text}<small>${when}${where}</small>`;
        hb.style.display = '';
        let hx = W / 2, hy = H * 0.26;
        ring.style.display = arrow.style.display = 'none';
        if (hint.o && altOf(hint.o.dir, b) > -1 * D2R) {
          const p = project(hint.o.dir, ctx.camera, W, H);
          if (p.on) {
            ring.style.display = ''; ring.style.left = `${p.x}px`; ring.style.top = `${p.y}px`;
            hx = p.x; hy = p.y + 40;
          } else {
            let vx = p.x - W / 2, vy = p.y - H / 2;
            if (p.behind) { vx = -vx; vy = -vy; }
            const s = Math.min((W / 2 - 70) / Math.abs(vx || 1e-6), (H / 2 - 70) / Math.abs(vy || 1e-6));
            const ax = W / 2 + vx * s, ay = H / 2 + vy * s;
            arrow.style.display = ''; arrow.style.left = `${ax}px`; arrow.style.top = `${ay}px`;
            arrow.style.transform = `rotate(${Math.atan2(vy, vx) + Math.PI / 2}rad)`;
            hx = THREE.MathUtils.clamp(ax, 160, W - 160); hy = THREE.MathUtils.clamp(ay + (ay > H / 2 ? -70 : 30), 20, H - 60);
          }
        }
        hb.style.left = `${hx}px`; hb.style.top = `${hy}px`;
      } else { hb.style.display = ring.style.display = arrow.style.display = 'none'; }

      const lp = lapse();
      ctx.hud.live(`${fmtDay(sim)} · ${fmtTime(sim)} · ${lp === 1 ? 'Echtzeit' : `${lp}-fach`}`);
      ctx.debug.sim = sim; ctx.debug.sunAlt = sDeg; ctx.debug.nelm = nelm;
      return false;
    },
    dispose(ctx) {
      ctx.starUniforms.uHideA.value = -1; ctx.starUniforms.uHideFadeA.value = 1;
      overlay?.remove();
      const cv = document.querySelector('canvas');
      cv.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      cv.removeEventListener('wheel', onWheel);
    },
  };
}
