import * as THREE from '../vendor/three.module.min.js';
import { loadStars, createStarfield } from './starfield.js';
import { createSky } from './milkyway.js';
import { createCloseStar } from './closestar.js';
import { createDust } from './dust.js';
import { Autopilot } from './autopilot.js';
import { formatDist, formatSpeed } from './format.js';
import { loadSettings, saveSettings, TEMPO, DUST } from './settings.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const TIMESCALE = parseFloat(params.get('ts') || '1');

const settings = loadSettings();

// --- Renderer & Szene -------------------------------------------------------
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.001, 10);
camera.position.set(0, 0, 0);

const gl = renderer.getContext();
const maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64;

const sky = createSky();
scene.add(sky.group);
const dust = createDust();
scene.add(dust.object);
const closeA = createCloseStar();
const closeB = createCloseStar();
scene.add(closeA.mesh, closeB.mesh);

let qualityScale = settings.quality === 'auto' ? 1 : parseFloat(settings.quality);
let starfield = null;
let pilot = null;

function applySize() {
  const w = window.innerWidth, h = window.innerHeight;
  const px = Math.min(window.devicePixelRatio || 1, 2) * qualityScale;
  renderer.setPixelRatio(px);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  sky.setPx(px);
  if (starfield) {
    starfield.material.uniforms.uPx.value = px;
    starfield.material.uniforms.uMaxSize.value = Math.min(maxPoint, 150 * px);
  }
}
window.addEventListener('resize', applySize);

// --- Einstellungen im Menü ----------------------------------------------------
document.querySelectorAll('.settings select').forEach((sel) => {
  sel.value = settings[sel.dataset.key];
  sel.addEventListener('change', () => {
    settings[sel.dataset.key] = sel.value;
    saveSettings(settings);
    applySettings();
  });
});

let speedTweak = 1;
function applySettings() {
  if (settings.quality !== 'auto') qualityScale = parseFloat(settings.quality);
  applySize();
  if (pilot) pilot.speedFactor = TEMPO[settings.tempo] * speedTweak;
  if (starfield) starfield.material.uniforms.uSpikes.value = settings.spikes === 'on' ? 1 : 0;
  updateHudVisibility();
}

// --- HUD ----------------------------------------------------------------------
const hud = { el: $('#hud'), phase: $('#hud-phase'), name: $('#hud-name'), sub: $('#hud-sub'), live: $('#hud-live') };
let hudUntil = 0;
let hudFlyby = false;
let hudFlybyStar = -1;
let now = 0;

function describe(info) {
  const parts = [];
  if (info.desig) parts.push(info.desig);
  if (info.spect) parts.push(`Spektraltyp ${info.spect}`);
  if (info.index !== 0) parts.push(`${formatDist(info.distSun)} von der Sonne`);
  return parts.join(' · ');
}

let legPending = false;
function showLeg(from, to) {
  // während eines Vorbeiflugs erst danach das neue Ziel ankündigen
  if (hudFlyby) { legPending = true; return; }
  legPending = false;
  hud.phase.textContent = pilot.legs <= 1 ? `Start · ${from.name}` : 'Nächstes Ziel';
  hud.name.textContent = to.name;
  hud.sub.textContent = describe(to);
  hudUntil = now + 14;
}

function updateHudVisibility() {
  const show = settings.hud === 'on' || (settings.hud === 'auto' && (now < hudUntil || hudFlyby));
  hud.el.classList.toggle('show', show && started && !menuOpen);
}

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

// --- Menü, Steuerung ----------------------------------------------------------
let menuOpen = true;
let started = false;
let paused = false;

function setMenu(open) {
  menuOpen = open;
  $('#menu').classList.toggle('open', open);
  updateHudVisibility();
  if (!open) bumpControls();
}

async function fullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch { /* nicht unterstützt */ }
}

let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch { /* egal */ }
}
document.addEventListener('visibilitychange', () => { if (started && document.visibilityState === 'visible') keepAwake(); });

$('#start').addEventListener('click', () => {
  if (!started) { started = true; showLeg(pilot.from, pilot.to); }
  $('#start').textContent = 'Weiterreisen';
  if (!document.fullscreenElement) fullscreen();
  keepAwake();
  setMenu(false);
});

function act(a) {
  if (a === 'pause') { paused = !paused; toast(paused ? 'Pause' : 'Weiter'); }
  if (a === 'skip' && pilot) { pilot.skip(); toast('Neues Ziel'); }
  if (a === 'fullscreen') fullscreen();
  if (a === 'menu') setMenu(!menuOpen);
  if (a === 'hud') {
    const order = ['auto', 'on', 'off'];
    settings.hud = order[(order.indexOf(settings.hud) + 1) % 3];
    saveSettings(settings);
    $('select[data-key="hud"]').value = settings.hud;
    toast({ auto: 'Infos bei Ankunft', on: 'Infos immer', off: 'Infos aus' }[settings.hud]);
    updateHudVisibility();
  }
  if (a === 'faster' || a === 'slower') {
    speedTweak = Math.min(Math.max(speedTweak * (a === 'faster' ? 1.25 : 0.8), 0.3), 4);
    applySettings();
    toast(`Tempo × ${speedTweak.toLocaleString('de-DE', { maximumFractionDigits: 2 })}`);
  }
}
document.querySelectorAll('.controls button').forEach((b) => b.addEventListener('click', () => act(b.dataset.act)));

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'f') act('fullscreen');
  else if (k === ' ') { e.preventDefault(); if (started) act('pause'); }
  else if (k === 'n') act('skip');
  else if (k === 'i' || k === 'h') act('hud');
  else if (k === '+' || k === '=') act('faster');
  else if (k === '-') act('slower');
  else if ((k === 'm' || k === 'escape') && started) act('menu');
});

let controlsTimer = 0;
function bumpControls() {
  if (menuOpen) return;
  $('#controls').classList.add('show');
  document.body.classList.remove('hide-cursor');
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(() => {
    $('#controls').classList.remove('show');
    if (!menuOpen) document.body.classList.add('hide-cursor');
  }, 2500);
}
window.addEventListener('mousemove', bumpControls);
window.addEventListener('touchstart', bumpControls, { passive: true });

// --- Automatische Qualität ----------------------------------------------------
let fpsFrames = 0, fpsTime = 0;
function autoQuality(dtReal) {
  if (settings.quality !== 'auto') return;
  fpsFrames++; fpsTime += dtReal;
  if (fpsTime < 3) return;
  const fps = fpsFrames / fpsTime;
  fpsFrames = 0; fpsTime = 0;
  let next = qualityScale;
  if (fps < 45) next = Math.max(0.5, qualityScale - 0.15);
  else if (fps > 58 && qualityScale < 1) next = Math.min(1, qualityScale + 0.1);
  if (next !== qualityScale) { qualityScale = next; applySize(); }
}

// --- Hauptschleife ------------------------------------------------------------
const rel = new THREE.Vector3();
const camDir = new THREE.Vector3();
let last = performance.now();

function frame(t) {
  requestAnimationFrame(frame);
  const dtReal = Math.min((t - last) / 1000, 0.1);
  last = t;
  now += dtReal;
  autoQuality(dtReal);
  if (!pilot) { renderer.render(scene, camera); return; }

  // vor dem Start: ruhiges Dahingleiten hinter dem Menü
  const scale = started ? 1 : 0.25;
  const dt = paused ? 0 : dtReal * TIMESCALE * scale;
  pilot.update(dt);

  camera.quaternion.copy(pilot.quat);
  camera.updateMatrixWorld();
  camera.getWorldDirection(camDir);
  starfield.position.set(-pilot.pos.x, -pilot.pos.y, -pilot.pos.z);

  // Nahansicht der beiden aktuellen Sterne + Blendung
  const H = renderer.domElement.height;
  let glare = 0;
  const u = starfield.material.uniforms;
  [[closeA, pilot.from, 'A'], [closeB, pilot.to, 'B']].forEach(([cs, s, slot]) => {
    rel.copy(s.pos).sub(pilot.pos);
    const fade = cs.update(rel, s.radius, s.rgb, camera, H, now, (s.index % 97) * 1.37);
    u['uHide' + slot].value = s.index;
    u['uHideFade' + slot].value = 1 - fade;
    const d = rel.length();
    const app = s.radius / d;
    const inView = THREE.MathUtils.smoothstep(rel.dot(camDir) / d, -0.1, 0.7);
    glare += Math.pow(app * 250, 1.5) * inView;
  });
  const exposure = 1 / (1 + glare);
  u.uExposure.value = exposure;
  sky.setExposure(exposure);

  dust.update(pilot.dir, dt, DUST[settings.dust] * (started ? 1 : 0.5) * (0.25 + 0.75 * Math.sqrt(exposure)), pilot.speedFactor);

  // HUD
  // Welcher Stern ist gerade nah? (das Ziel oder der eben passierte)
  let near = null;
  for (const s of [pilot.to, pilot.from]) {
    const d = pilot.pos.distanceTo(s.pos);
    if (s.radius / d > 0.0012) { near = s; break; }
  }
  if (near && (!hudFlyby || hudFlybyStar !== near.index)) {
    hud.phase.textContent = 'Vorbeiflug';
    hud.name.textContent = near.name;
    hud.sub.textContent = describe(near);
    hudFlybyStar = near.index;
  }
  const wasFlyby = hudFlyby;
  hudFlyby = !!near;
  if (wasFlyby && !hudFlyby && legPending && started) showLeg(pilot.from, pilot.to);
  const shown = near || pilot.to;
  const dShown = Math.max(pilot.pos.distanceTo(shown.pos) - shown.radius, 0);
  hud.live.textContent = `Entfernung ${formatDist(dShown)} · Geschwindigkeit ${formatSpeed(pilot.speed)}`;
  updateHudVisibility();

  renderer.render(scene, camera);
}

// --- Start ------------------------------------------------------------------
async function init() {
  applySize();
  requestAnimationFrame(frame);
  const [stars, meta] = await Promise.all([
    loadStars('data/stars.bin'),
    fetch('data/stars-meta.json').then((r) => r.json()),
  ]);
  starfield = createStarfield(stars);
  scene.add(starfield);
  pilot = new Autopilot(stars, meta);
  pilot.onLeg = (from, to) => { if (started) showLeg(from, to); };
  pilot.start(0, 'Rigil Kentaurus');
  applySettings();
  const btn = $('#start');
  btn.disabled = false;
  btn.textContent = 'Reise starten';
  if (params.has('debug')) window.__space = { pilot, settings };
  // Debug: ?autostart überspringt das Menü
  if (params.has('autostart')) { started = true; showLeg(pilot.from, pilot.to); setMenu(false); }
}

init().catch((e) => {
  console.error(e);
  $('#start').textContent = 'Fehler beim Laden der Sternkarte';
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
