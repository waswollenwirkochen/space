import * as THREE from '../vendor/three.module.min.js';
import { loadStars, createStarfield } from './starfield.js';
import { createSky } from './milkyway.js';
import { createWarp } from './warp.js';
import { loadSettings, saveSettings, TEMPO } from './settings.js';
import { PACKAGES, packageById, mixPackage, packageSequence, available } from './packages.js';
import { createMusic } from './music.js';
import { createGuestHost } from './guest-host.js';
import { createAmbient } from './ambient.js';
import { createSkyText } from './skytext.js';
import { createHorror } from './horror.js';
import { createHorrorAudio } from './horror-audio.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const TIMESCALE = parseFloat(params.get('ts') || '1');
const WARP = 6.5; // Sekunden

const settings = loadSettings();
const music = createMusic();
const MUSIC_LEVEL = { off: 0, subtle: 1, strong: 2 };
const ambient = createAmbient();
const skyText = createSkyText();
const horrorAudio = createHorrorAudio();
let horror = null; // wird nach note() angelegt

// --- Renderer, Hintergrund (Sterne) und Vordergrund (Station) -----------------
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.setClearColor(0x000000, 1);

const bgScene = new THREE.Scene();
const bgCam = new THREE.PerspectiveCamera(55, 1, 0.001, 10);
const fgScene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.001, 10);
const warp = createWarp();

const gl = renderer.getContext();
const maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64;

const sky = createSky();
bgScene.add(sky.group);
let starfield = null;
let qualityScale = settings.quality === 'auto' ? 1 : parseFloat(settings.quality);
let pxRatio = 1;

function applySize() {
  const w = window.innerWidth, h = window.innerHeight;
  pxRatio = Math.min(window.devicePixelRatio || 1, 2) * qualityScale;
  renderer.setPixelRatio(pxRatio);
  renderer.setSize(w, h, false);
  for (const c of [camera, bgCam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  sky.setPx(pxRatio);
  if (starfield) {
    starfield.material.uniforms.uPx.value = pxRatio;
    starfield.material.uniforms.uMaxSize.value = Math.min(maxPoint, 150 * pxRatio);
  }
}
window.addEventListener('resize', applySize);

// Sternhimmel von einem Ort aus in eine Würfeltextur rendern (für Lichtablenkung)
const cubeRTs = [];
function captureSky(pcPos, intensity = null, slot = 0) {
  if (!cubeRTs[slot]) cubeRTs[slot] = new THREE.WebGLCubeRenderTarget(1024, { generateMipmaps: false });
  const cubeRT = cubeRTs[slot];
  const cubeCam = new THREE.CubeCamera(0.001, 10, cubeRT);
  starfield.position.set(-pcPos.x, -pcPos.y, -pcPos.z);
  const u = starfield.material.uniforms;
  const prevPx = u.uPx.value, prevExp = u.uExposure.value;
  u.uPx.value = 1.4; u.uExposure.value = 1;
  sky.setPx(1.4); sky.setExposure(1);
  const prevI = sky.intensity();
  if (intensity !== null) sky.setIntensity(intensity);
  cubeCam.update(renderer, bgScene);
  u.uPx.value = prevPx; u.uExposure.value = prevExp;
  sky.setPx(pxRatio);
  sky.setIntensity(prevI);
  return cubeRT.texture;
}

// --- HUD und Einblendungen ------------------------------------------------------
const hudEl = { el: $('#hud'), phase: $('#hud-phase'), name: $('#hud-name'), sub: $('#hud-sub'), live: $('#hud-live') };
let now = 0, hudUntil = 0, hudHeld = false;
const hud = {
  announce(phase, name, sub, secs = 14) {
    hudEl.phase.textContent = phase; hudEl.name.textContent = name; hudEl.sub.textContent = sub || '';
    hudUntil = now + secs;
  },
  hold(phase, name, sub) { hudEl.phase.textContent = phase; hudEl.name.textContent = name; hudEl.sub.textContent = sub || ''; hudHeld = true; },
  release() { hudHeld = false; },
  live(text) { hudEl.live.textContent = text; },
};
function updateHudVisibility() {
  const show = settings.hud === 'on' || (settings.hud === 'auto' && (now < hudUntil || hudHeld));
  hudEl.el.classList.toggle('show', show && started && !menuOpen && warpT < 0 && settings.cinema !== 'on');
}

let noteTimer = 0;
function note(text) {
  if (settings.hud === 'off' || !started || settings.cinema === 'on') return;
  const n = $('#note');
  n.textContent = text;
  n.classList.add('show');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => n.classList.remove('show'), 9000);
}

horror = createHorror({ note: (t) => note(t), audio: horrorAudio });
function horrorLevel() {
  const base = parseInt(settings.horror || '0', 10);
  return currentPkg && currentPkg.mode === 'horror' ? Math.max(base, 2) : base;
}

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

// --- Eingabe für „Selbst fliegen“ (Tastatur + Gamepad) -----------------------------
const keys = new Set();
window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
function readInput() {
  const k = (a) => (keys.has(a) ? 1 : 0);
  const inp = {
    yaw: k('d') + k('arrowright') - k('a') - k('arrowleft'),
    pitch: k('arrowup') - k('arrowdown'),
    roll: k('e') - k('q'),
    throttle: k('w') - k('s'),
  };
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (gp) {
    const dz = (v) => (Math.abs(v) < 0.12 ? 0 : v);
    inp.yaw += dz(gp.axes[0] || 0);
    inp.pitch += -dz(gp.axes[1] || 0);
    inp.roll += dz(gp.axes[2] || 0);
    inp.throttle += (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0);
  }
  return inp;
}

// --- Reise: Stationen nacheinander, Warp dazwischen ----------------------------
let speedTweak = 1;
let ctx = null;
let seq = null;         // Generator der Stationen
let current = null;     // { stop, item, group, t, notesShown }
let warpT = -1;         // >= 0 während eines Warps
let pendingSwap = false;
let currentPkg = null;
let guestFx = 0;

function makeCtx() {
  return {
    stars: null, meta: null, settings, camera,
    group: null,
    get starUniforms() { return starfield.material.uniforms; },
    get viewH() { return renderer.domElement.height; },
    get viewW() { return renderer.domElement.width; },
    get time() { return now; },
    hud, note,
    speedTweak: () => speedTweak * music.state.speed * (now < fxBoostUntil ? 2.2 : 1),
    music: music.state,
    px: () => pxRatio,
    steps: () => Math.round(40 + 56 * qualityScale),
    bhSteps: () => Math.round(220 + 180 * qualityScale),
    captureSky,
    get horror() { return horror; },
    input: readInput,
    fog(color, near, far) { fgScene.fog = color === null ? null : new THREE.Fog(color, near, far); },
    debug: {},
  };
}

function startStop(item) {
  fgScene.fog = null;
  if (current) {
    current.stop.dispose?.(ctx);
    fgScene.remove(current.group);
    disposeGroup(current.group);
  }
  const group = new THREE.Group();
  fgScene.add(group);
  ctx.group = group;
  const stop = item.factory();
  stop.init(ctx);
  current = { stop, item, group, t: 0, notesShown: 0 };
  if (!stop.ownHud) {
    const phase = item.total > 1 ? `${item.pkg.name} · ${item.index + 1}/${item.total}` : item.pkg.name;
    hud.announce(phase, stop.title, stop.sub);
  }
  ctx.debug.stop = stop;
}

function disposeGroup(g) {
  g.traverse((o) => {
    o.geometry?.dispose?.();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
}

function playPackage(pkg) {
  currentPkg = pkg;
  seq = packageSequence(pkg);
  if (current) { warpT = 0; pendingSwap = true; } else startStop(seq.next().value);
}

function nextStop() {
  if (warpT >= 0) return;
  warpT = 0;
  pendingSwap = true;
}

function updateJourney(dt) {
  if (!current) return;
  const st = current.stop;
  const scaled = dt * (st.ownHud ? 1 : TEMPO[settings.tempo] * speedTweak * music.state.speed * (now < fxBoostUntil ? 2.2 : 1));
  current.t += scaled;
  const done = st.update(scaled, current.t, ctx);
  // Erinnerungstexte
  const notes = st.notes || [];
  const dur = st.duration === Infinity ? 1e9 : st.duration;
  const due = st.duration === Infinity ? [18, 110] : [Math.min(18, dur * 0.25), dur * 0.62];
  if (current.notesShown < Math.min(notes.length, 2) && current.t > due[current.notesShown]) {
    note(notes[current.notesShown]);
    current.notesShown++;
  }
  if (done && warpT < 0) nextStop();
}

// --- Menü ----------------------------------------------------------------------
let menuOpen = true;
let started = false;
let paused = false;
let mode = settings.mode || 'real';
let selected = settings.pkg || 'solar';

function renderMenu() {
  document.querySelectorAll('.mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  const list = $('#packages');
  list.innerHTML = '';
  const items = [{ id: `mix-${mode}`, name: 'Endlos-Mix', desc: 'Alle fertigen Pakete in zufälliger Reihenfolge', mins: '∞', ready: true }]
    .concat(PACKAGES.filter((p) => p.mode === mode).map((p) => ({ ...p, ready: !!p.stops })));
  if (!items.some((i) => i.id === selected && i.ready)) selected = items[1]?.ready ? items[1].id : items[0].id;
  for (const p of items) {
    const b = document.createElement('button');
    b.className = 'pkg' + (p.id === selected ? ' sel' : '') + (p.ready ? '' : ' soon');
    b.innerHTML = `<span class="pkg-name">${p.name}</span><span class="pkg-desc">${p.desc}</span>`
      + `<span class="pkg-meta">${p.ready ? (p.mins === '∞' ? 'endlos' : `ca. ${p.mins} min`) : 'bald'}</span>`;
    if (p.ready) b.addEventListener('click', () => { selected = p.id; settings.pkg = selected; saveSettings(settings); renderMenu(); });
    list.appendChild(b);
  }
  const btn = $('#start');
  if (!ctx || !ctx.stars) btn.textContent = 'Sternkarte wird geladen …';
  else btn.textContent = started ? 'Dieses Paket starten' : 'Reise starten';
}

document.querySelectorAll('.mode button').forEach((b) => b.addEventListener('click', () => {
  mode = b.dataset.mode; settings.mode = mode; saveSettings(settings); renderMenu();
}));

function selectedPackage() {
  return selected.startsWith('mix-') ? mixPackage(mode) : packageById(selected);
}

$('#start').addEventListener('click', () => {
  if (!ctx.stars) return;
  started = true;
  playPackage(selectedPackage());
  if (settings.horrorSound !== 'off') horrorAudio.enable();
  if (settings.sound === 'on') ambient.enable(parseFloat(settings.volume || '0.5'));
  armSleep();
  if (!document.fullscreenElement) fullscreen();
  keepAwake();
  setMenu(false);
});

function setMenu(open) {
  menuOpen = open;
  $('#menu').classList.toggle('open', open);
  if (open) renderMenu(); else bumpControls();
  updateHudVisibility();
}

document.querySelectorAll('select[data-key]').forEach((sel) => {
  sel.value = settings[sel.dataset.key];
  sel.addEventListener('change', () => {
    settings[sel.dataset.key] = sel.value;
    saveSettings(settings);
    applySettings();
  });
});

function applySettings() {
  if (settings.quality !== 'auto') qualityScale = parseFloat(settings.quality);
  applySize();
  if (starfield) starfield.material.uniforms.uSpikes.value = settings.spikes === 'on' ? 1 : 0;
  document.body.classList.toggle('cinema', settings.cinema === 'on');
  if (started && settings.horrorSound !== 'off') horrorAudio.enable(); else if (settings.horrorSound === 'off') horrorAudio.disable();
  if (settings.sound === 'on' && started) ambient.enable(parseFloat(settings.volume || '0.5'));
  if (settings.sound !== 'on') ambient.disable();
  if (started) armSleep();
}

document.querySelectorAll('.music-row button[data-src]').forEach((b) => b.addEventListener('click', async () => {
  const status = $('#music-status');
  try {
    status.textContent = 'verbinde …';
    await music.connect(b.dataset.src);
    status.textContent = b.dataset.src === 'mic' ? '● Mikrofon hört mit' : '● Systemton verbunden';
    if (settings.music === 'off') { settings.music = 'subtle'; saveSettings(settings); $('select[data-key="music"]').value = 'subtle'; }
  } catch (e) {
    status.textContent = b.dataset.src === 'mic' ? 'Kein Zugriff aufs Mikrofon' : 'Kein Ton geteilt – beim Teilen „Systemaudio teilen“ anhaken';
  }
}));

// --- Sternenschrift ----------------------------------------------------------------
const skyInput = $('#skytext-input');
skyInput.value = settings.skyText || 'Happy Birthday!';
skyInput.addEventListener('input', () => { settings.skyText = skyInput.value; saveSettings(settings); });
skyInput.addEventListener('keydown', (e) => e.stopPropagation());
$('#skytext-show').addEventListener('click', () => {
  if (!started) { started = true; playPackage(selectedPackage()); armSleep(); }
  setMenu(false);
  setTimeout(() => act('skytext'), 600);
});

// --- Gästemodus ------------------------------------------------------------------
let fxBoostUntil = 0;
const guests = createGuestHost({
  getNow: () => now,
  getOptions() {
    const pool = available().filter((p) => !p.endless && p !== currentPkg);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, 3).map((p) => ({ id: p.id, name: p.name, mode: p.mode }));
  },
  getStatus: () => ({ stop: current?.stop.title || '', pkg: currentPkg?.name || '' }),
  onWinner(id, n) {
    const pkg = packageById(id);
    if (!pkg) return;
    note(`Die Gäste haben abgestimmt: ${pkg.name}`);
    playPackage(pkg);
  },
  onName(name) { nameStar(name); },
  onSummon() { horror.spawn(null, camera, Math.max(horrorLevel(), 2)); toast('Etwas wurde herbeigerufen …'); },
  onFx(kind) {
    if (kind === 'flash') guestPulse = 1;
    if (kind === 'warp') { guestPulse = 0.8; fxBoostUntil = now + 8; }
  },
});
let guestPulse = 0;
$('#guest-toggle').addEventListener('click', async () => {
  const st = $('#guest-status');
  if (guests.active) { guests.stop(); st.textContent = ''; $('#guest-toggle').textContent = 'Gästemodus starten'; return; }
  st.textContent = 'starte …';
  try {
    await guests.start();
    st.textContent = '● QR-Code wird oben rechts angezeigt';
    $('#guest-toggle').textContent = 'Gästemodus beenden';
  } catch {
    st.textContent = 'Keine Verbindung zum Vermittlungsserver (Internet nötig)';
  }
});

async function fullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch { /* nicht unterstützt */ }
}

async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') await navigator.wakeLock.request('screen');
  } catch { /* egal */ }
}
document.addEventListener('visibilitychange', () => { if (started && document.visibilityState === 'visible') keepAwake(); });

function act(a) {
  if (a === 'pause') { paused = !paused; toast(paused ? 'Pause' : 'Weiter'); }
  if (a === 'skip' && current) {
    if (current.stop.skip) { current.stop.skip(); toast('Neues Ziel'); } else { nextStop(); toast('Weiter zur nächsten Station'); }
  }
  if (a === 'fullscreen') fullscreen();
  if (a === 'photo') saveWallpaper();
  if (a === 'skytext') skyText.show(settings.skyText || 'Happy Birthday!', camera.aspect);
  if (a === 'cinema') {
    settings.cinema = settings.cinema === 'on' ? 'off' : 'on';
    saveSettings(settings);
    $('select[data-key="cinema"]').value = settings.cinema;
    applySettings();
    toast(settings.cinema === 'on' ? 'Kino-Modus' : 'Kino-Modus aus');
  }
  if (a === 'menu') setMenu(!menuOpen);
  if (a === 'hud') {
    const order = ['auto', 'on', 'off'];
    settings.hud = order[(order.indexOf(settings.hud) + 1) % 3];
    saveSettings(settings);
    $('select[data-key="hud"]').value = settings.hud;
    toast({ auto: 'Infos bei Ankunft', on: 'Infos immer', off: 'Infos aus' }[settings.hud]);
  }
  if (a === 'faster' || a === 'slower') {
    speedTweak = Math.min(Math.max(speedTweak * (a === 'faster' ? 1.25 : 0.8), 0.3), 4);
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
  else if (k === 'g') guests.toggleCard();
  else if (k === 'k') act('cinema');
  else if (k === 'p') act('photo');
  else if (k === 'b') act('skytext');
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

// --- Automatische Qualität ------------------------------------------------------
let fpsFrames = 0, fpsTime = 0;
function autoQuality(dtReal) {
  if (settings.quality !== 'auto') return;
  fpsFrames++; fpsTime += dtReal;
  if (fpsTime < 3) return;
  const fps = fpsFrames / fpsTime;
  fpsFrames = 0; fpsTime = 0;
  let next = qualityScale;
  if (fps < 42) next = Math.max(0.45, qualityScale - 0.15);
  else if (fps > 57 && qualityScale < 1) next = Math.min(1, qualityScale + 0.1);
  if (next !== qualityScale) { qualityScale = next; applySize(); }
}

// --- Hauptschleife --------------------------------------------------------------
let last = performance.now();
function frame(tms) {
  requestAnimationFrame(frame);
  const dtReal = Math.min((tms - last) / 1000, 0.1);
  last = tms;
  now += dtReal;
  autoQuality(dtReal);
  music.update(dtReal, MUSIC_LEVEL[settings.music] || 0, now);
  guestPulse = Math.max(0, guestPulse - dtReal * 1.5);
  guestFx = guestPulse * guestPulse * 0.6;
  renderer.clear();
  if (!current) { renderer.render(bgScene, bgCam); return; }

  const dt = paused ? 0 : dtReal * TIMESCALE * (started ? 1 : 0.25);

  let k = 0;
  if (warpT >= 0) {
    warpT += paused ? 0 : dtReal * Math.min(TIMESCALE, 3);
    k = Math.sin(Math.min(warpT / WARP, 1) * Math.PI);
    if (pendingSwap && warpT >= WARP / 2) { pendingSwap = false; startStop(seq.next().value); }
    if (warpT >= WARP) warpT = -1;
  }
  updateJourney(dt);

  horror.setLevel(horrorLevel());
  horror.update(dtReal, camera, camera.aspect, started && !menuOpen && warpT < 0 && !current.stop.id.startsWith('h-') && !paused);
  lastFlash = Math.max(k, music.state.flash, current.stop.warp ?? 0, guestFx, horror.flash);
  renderScene();
  skyText.update(dtReal, camera.aspect, pxRatio) && renderer.render(skyText.scene, skyText.cam);
  updateLabels();
  updateSleep(dtReal);
  updateAmbient();
  updateHudVisibility();
}

let lastFlash = 0;
function renderScene() {
  const st = current.stop;
  const exposure = st.exposure ?? 1;
  bgCam.quaternion.copy(camera.quaternion);
  starfield.position.set(-st.bgPos.x, -st.bgPos.y, -st.bgPos.z);
  const m = music.state;
  const boost = 1 + m.glow;
  const u = starfield.material.uniforms;
  u.uExposure.value = exposure * boost;
  u.uDie.value = st.die ?? 0;
  u.uLimit.value = st.limit ?? 6.2;
  sky.setExposure((st.skyExposure ?? exposure) * boost);
  sky.setIntensity(st.skyIntensity ?? 0.11);
  // Beat: kurzer Zoom-Impuls
  const fov = 55 - m.punch * 3.5;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); bgCam.fov = fov; bgCam.updateProjectionMatrix(); }
  if (!st.hideBg) renderer.render(bgScene, bgCam);
  renderer.render(fgScene, camera);
  if (horror) { renderer.clearDepth(); horror.render(renderer); }
  if (lastFlash > 0.001) {
    warp.set(lastFlash, now, camera.aspect, currentPkg?.mode === 'fantasy' ? 1 : 0);
    renderer.render(warp.scene, warp.cam);
  }
}

// --- Wallpaper: aktuelles Bild in 4K speichern ----------------------------------
function saveWallpaper() {
  if (!current) return;
  const W = 3840, H = 2160;
  const prev = { px: pxRatio, w: window.innerWidth, h: window.innerHeight };
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  for (const c of [camera, bgCam]) { c.aspect = W / H; c.updateProjectionMatrix(); }
  pxRatio = H / 1080;
  starfield.material.uniforms.uPx.value = pxRatio;
  starfield.material.uniforms.uMaxSize.value = Math.min(maxPoint, 150 * pxRatio);
  sky.setPx(pxRatio);
  renderer.clear();
  renderScene();
  renderer.domElement.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `space-${(current.stop.title || 'bild').replace(/[^\wäöüÄÖÜß -]/g, '').replace(/\s+/g, '-')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, 'image/png');
  applySize();
  toast('Bild in 4K gespeichert');
}

// --- Sleep-Timer ------------------------------------------------------------------
let sleepAt = 0;
function armSleep() {
  const mins = parseInt(settings.sleep || '0', 10);
  sleepAt = mins ? now + mins * 60 : 0;
  $('#sleep').style.opacity = 0;
}
function updateSleep() {
  if (!sleepAt) return;
  const left = sleepAt - now;
  const o = THREE.MathUtils.clamp(1 - left / 60, 0, 1);
  $('#sleep').style.opacity = o;
  if (ambient.on) ambient.setVolume(parseFloat(settings.volume || '0.5') * (1 - o));
  if (left <= 0 && !paused) { paused = true; }
}

// --- Ambient-Klang ----------------------------------------------------------------
const MOOD = { 'horror-tour': 'dark', haunted: 'dark', spectacle: 'bright', bigbang: 'wonder', mega: 'calm', close: 'calm', home: 'calm', 'bh-real': 'dark', 'bh-art': 'dark', dark: 'dark', angst: 'dark', crazy: 'bright', icons: 'wonder', galactic: 'wonder', 'nebula-real': 'wonder', exo: 'wonder' };
let lastMood = '';
function updateAmbient() {
  if (!ambient.on) return;
  const mood = current?.stop.mood || MOOD[current?.item.pkg.id] || 'calm';
  if (mood !== lastMood) { ambient.setMood(mood); lastMood = mood; }
  if (music.state.active) ambient.duck(0); else if (!sleepAt) ambient.setVolume(parseFloat(settings.volume || '0.5'));
}

// --- Sterne benennen (Gäste) ------------------------------------------------------
const labels = [];      // { name, index, until, el }
const namedStars = new Set();
function nameStar(name) {
  if (!current || current.stop.hideBg || !ctx.stars) { pendingNames.push(name); return; }
  const d = ctx.stars.data, bg = current.stop.bgPos;
  const v = new THREE.Vector3();
  let best = -1, bestFlux = 0;
  for (const m of ctx.meta) {
    const i = m[0];
    if (namedStars.has(i) || i === 0) continue;
    v.set(d[i * 5] - bg.x, d[i * 5 + 1] - bg.y, d[i * 5 + 2] - bg.z);
    const dist = v.length();
    const flux = Math.pow(10, -0.4 * (d[i * 5 + 3] + 5 * Math.log10(Math.max(dist, 1e-6)) - 5));
    v.applyQuaternion(bgCam.quaternion.clone().invert());
    if (v.z >= 0) continue;
    const px = v.x / -v.z / Math.tan((bgCam.fov * Math.PI) / 360) / bgCam.aspect, py = v.y / -v.z / Math.tan((bgCam.fov * Math.PI) / 360);
    if (Math.abs(px) > 0.7 || Math.abs(py) > 0.65) continue;
    if (flux > bestFlux) { bestFlux = flux; best = i; }
  }
  if (best < 0) { pendingNames.push(name); return; }
  namedStars.add(best);
  const el = document.createElement('div');
  el.className = 'star-label';
  el.innerHTML = `<span class="star-ring"></span><span class="star-name">${name.replace(/[<>&"]/g, '')}</span>`;
  document.body.appendChild(el);
  labels.push({ name, index: best, until: now + 25, el });
  note(`Ein Stern heißt jetzt ${name}`);
}
const pendingNames = [];
function updateLabels() {
  if (pendingNames.length && current && !current.stop.hideBg && warpT < 0) nameStar(pendingNames.shift());
  const d = ctx.stars?.data;
  for (let j = labels.length - 1; j >= 0; j--) {
    const L = labels[j];
    const bg = current.stop.bgPos;
    const p = new THREE.Vector3(d[L.index * 5] - bg.x, d[L.index * 5 + 1] - bg.y, d[L.index * 5 + 2] - bg.z).project(bgCam);
    const behind = new THREE.Vector3(d[L.index * 5] - bg.x, d[L.index * 5 + 1] - bg.y, d[L.index * 5 + 2] - bg.z).applyQuaternion(bgCam.quaternion.clone().invert()).z > 0;
    const vis = !behind && !current.stop.hideBg && now < L.until && warpT < 0;
    L.el.style.opacity = vis ? (L.until - now < 3 ? (L.until - now) / 3 : 1) : 0;
    L.el.style.transform = `translate(${(p.x * 0.5 + 0.5) * window.innerWidth}px, ${(-p.y * 0.5 + 0.5) * window.innerHeight}px)`;
    if (now > L.until + 1) { L.el.remove(); labels.splice(j, 1); }
  }
}

// --- Start ------------------------------------------------------------------------
async function init() {
  ctx = makeCtx();
  applySize();
  renderMenu();
  requestAnimationFrame(frame);
  const [stars, meta] = await Promise.all([
    loadStars('data/stars.bin'),
    fetch('data/stars-meta.json').then((r) => r.json()),
  ]);
  ctx.stars = stars; ctx.meta = meta;
  starfield = createStarfield(stars);
  bgScene.add(starfield);
  applySettings();
  $('#start').disabled = false;
  renderMenu();
  if (params.has('debug')) window.__space = { ctx, settings, get stop() { return current?.stop; }, get t() { return current?.t; }, next: nextStop };
  // Hintergrund hinter dem Menü: ruhiger freier Sternflug
  currentPkg = packageById('free');
  seq = packageSequence(currentPkg);
  // Debug: ?pkg=solar&stop=3&autostart
  const want = params.get('pkg');
  if (want) {
    currentPkg = want.startsWith('mix-') ? mixPackage(want.slice(4)) : packageById(want);
    seq = packageSequence(currentPkg);
    const skip = parseInt(params.get('stop') || '0', 10);
    for (let i = 0; i < skip; i++) seq.next();
  }
  startStop(seq.next().value);
  if (params.has('autostart')) { started = true; setMenu(false); }
}

init().catch((e) => {
  console.error(e);
  $('#start').textContent = 'Fehler beim Laden der Sternkarte';
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
