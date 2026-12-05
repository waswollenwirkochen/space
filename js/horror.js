import * as THREE from '../vendor/three.module.min.js';
import { createEye, createShadow, createLightBeing, createGeometric, createScreenFx } from './entities.js';

// Horror-Regie: lässt in jeder Reise gelegentlich Entitäten erscheinen.
// Stufen: 0 aus, 1 unterschwellig, 2 mittel, 3 deutlich (mit Schreckmomenten).

const LINES = {
  1: ['Hast du das gesehen?', 'Da war etwas.', 'Zähle die Sterne. Einer fehlt.', 'Nur ein Schatten. Sicher.'],
  2: ['Es hat dich bemerkt.', 'Wir sind nicht allein hier draußen.', 'Nicht zu lange hinsehen.', 'Es war schon immer da.',
    'Funkspruch, unvollständig: „… es folgt uns seit Proxima …“', 'Es wartet. Es hat Zeit.'],
  3: ['ES SIEHT DICH.', 'Letzter Logbucheintrag: „Die Sterne bewegen sich nicht von allein.“', 'Du hättest nicht herkommen sollen.',
    'Es ist älter als das Licht.', 'Nicht umdrehen.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function createHorror({ note, audio }) {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  const fx = createScreenFx();
  const fxScene = new THREE.Scene();
  fxScene.add(fx.mesh);
  const fxCam = new THREE.Camera();
  const apps = [];
  let level = 0, nextAt = 40, lastScare = -999, time = 0;
  const fxState = { glitch: 0, crack: 0, tent: 0, dark: 0, shake: 0 };
  const fxTarget = { tent: 0, dark: 0 };
  const canvas = document.querySelector('#view');

  function dirNearView(main, spreadDeg, minDeg = 0) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(main.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(main.quaternion);
    const right = new THREE.Vector3().crossVectors(fwd, up);
    const a = Math.random() * Math.PI * 2;
    const r = THREE.MathUtils.degToRad(minDeg + Math.random() * (spreadDeg - minDeg));
    return fwd.clone().multiplyScalar(Math.cos(r)).addScaledVector(right, Math.sin(r) * Math.cos(a) * 1.2).addScaledVector(up, Math.sin(r) * Math.sin(a) * 0.7).normalize();
  }

  // ------------------------------------------------ Erscheinungen
  function spawn(type, main, lvl = level, opts = {}) {
    const L = Math.max(lvl, 1);
    const types = L === 1 ? ['glimpse', 'glimpse', 'eye', 'shadow'] : L === 2 ? ['eye', 'shadow', 'light', 'geo', 'glimpse'] : ['eye', 'shadow', 'light', 'geo', 'tentacles', 'eye'];
    type = type || pick(types);
    const app = { type, t: 0, life: 14, dir: null, obj: null, lvl: L };
    const dist = 50;
    const size = (deg) => Math.tan(THREE.MathUtils.degToRad(deg)) * dist;
    if (type === 'eye') {
      app.obj = createEye(pick([[0.9, 0.75, 0.15], [0.8, 0.12, 0.08], [0.25, 0.9, 0.45], [0.6, 0.3, 1.0]]));
      app.dir = dirNearView(main, L === 1 ? 35 : 22, L === 1 ? 18 : 0);
      app.size = size(L === 1 ? 4 : L === 2 ? 9 : 18);
      app.life = L === 1 ? 7 : 16;
    } else if (type === 'shadow') {
      app.obj = createShadow();
      app.dir = dirNearView(main, 25, 5);
      app.size = size(L === 1 ? 10 : L === 2 ? 20 : 32);
      app.life = 20;
      app.drift = new THREE.Vector3((Math.random() - 0.5) * 0.004, (Math.random() - 0.5) * 0.002, 0);
    } else if (type === 'light') {
      app.obj = createLightBeing();
      app.dir = dirNearView(main, 12, 0);
      app.size = size(L === 2 ? 14 : 24);
      app.life = 22;
    } else if (type === 'geo') {
      const g = createGeometric();
      app.geo = g;
      app.obj = g.group;
      app.dir = dirNearView(main, 22, 4);
      app.life = 18;
      app.scale = size(L === 2 ? 7 : 12) / 1.9;
    } else if (type === 'glimpse') {
      // am Bildrand – verschwindet, sobald man hinsieht
      app.obj = Math.random() < 0.5 ? createShadow() : createEye([0.85, 0.7, 0.2]);
      app.dir = dirNearView(main, 34, 26);
      app.size = size(Math.random() < 0.5 ? 6 : 9);
      app.life = 12;
      app.glimpse = true;
    } else if (type === 'tentacles') {
      app.life = 12;
      app.tent = true;
    } else if (type === 'scare') {
      app.obj = createEye([0.9, 0.1, 0.05]);
      app.dir = new THREE.Vector3(0, 0, -1).applyQuaternion(main.quaternion);
      app.size = size(40);
      app.life = 1.1;
      app.scare = true;
    }
    if (app.obj) {
      if (app.geo) { app.obj.position.copy(app.dir).multiplyScalar(dist); app.obj.scale.setScalar(app.scale); }
      else app.obj.material.uniforms.uCenter.value.copy(app.dir).multiplyScalar(dist);
      if (app.obj.material?.uniforms?.uSize) app.obj.material.uniforms.uSize.value = app.size;
      scene.add(app.obj);
    }
    apps.push(app);
    // Klang und Text
    if (type === 'scare') { audio.sting(); flash(1.0); fxState.glitch = 1; fxState.shake = 1; }
    else if (type !== 'glimpse' || Math.random() < 0.4) audio.whisper(L === 1 ? 0.35 : 0.7);
    if (!opts.silent && type !== 'scare' && Math.random() < (L === 1 ? 0.35 : 0.65)) setTimeout(() => note(pick(LINES[Math.min(L, 3)])), 2500);
    return app;
  }

  let flashV = 0;
  function flash(v) { flashV = Math.max(flashV, v); }

  function fade(app) {
    const inT = app.scare ? 0.05 : 2.5, outT = app.scare ? 0.3 : 3;
    return Math.min(1, app.t / inT, Math.max(0, (app.life - app.t) / outT));
  }

  function updateApp(app, dt, main) {
    app.t += dt;
    const a = fade(app);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(main.quaternion);
    if (app.glimpse && app.dir) {
      // schaut man hin, ist es weg
      const ang = THREE.MathUtils.radToDeg(fwd.angleTo(app.dir));
      if (ang < 17 && !app.seen) { app.seen = true; app.life = Math.min(app.life, app.t + 0.35); }
    }
    if (app.tent) {
      fxTarget.tent = Math.max(fxTarget.tent, a * 0.95);
      fxTarget.dark = Math.max(fxTarget.dark, a * 0.6);
      return;
    }
    const u = app.obj.material?.uniforms;
    if (u) {
      u.uTime.value = time;
      u.uAlpha.value = a * (app.lvl === 1 ? 0.75 : 1);
      if (app.drift) { app.dir.add(app.drift.clone().applyQuaternion(main.quaternion).multiplyScalar(dt * 10)).normalize(); u.uCenter.value.copy(app.dir).multiplyScalar(50); }
    }
    if (app.type === 'eye' || app.scare || (app.glimpse && u?.uOpen)) {
      // Lid öffnet sich, blinzelt manchmal, Pupille folgt der Kamera
      let open = app.scare ? 1 : THREE.MathUtils.smoothstep(app.t, 0.5, 3.5) * (1 - THREE.MathUtils.smoothstep(app.t, app.life - 2.5, app.life - 0.5));
      const blink = Math.sin(time * 0.9 + app.life) > 0.995 ? 0.1 : 1;
      if (u.uOpen) u.uOpen.value = open * blink;
      if (u.uLook) u.uLook.value.set(Math.sin(time * 0.37) * 0.15, Math.cos(time * 0.29) * 0.1);
    }
    if (app.type === 'shadow' && u.uEyes) u.uEyes.value = Math.max(0, Math.sin(time * 0.5 + app.life)) * (app.lvl >= 2 ? 1 : 0.4);
    if (app.geo) app.geo.update(time, a);
  }

  return {
    get level() { return level; },
    setLevel(l) { if (l === level) return; level = l; if (l > 0) nextAt = time + 15 + Math.random() * 15; },
    spawn(type, main, lvl) { return spawn(type, main, lvl ?? Math.max(level, 2)); },
    fx(name, v) { fxState[name] = Math.max(fxState[name], v); if (name === 'shake' || name === 'glitch') audio.whisper(0.6); },
    hold(name, v) { fxTarget[name] = Math.max(fxTarget[name] || 0, v); },
    sting() { audio.sting(); },
    get flash() { return flashV; },
    get dread() { return apps.reduce((m, a) => Math.max(m, fade(a) * (a.lvl / 3)), 0); },

    update(dt, main, aspect, allowAuto) {
      time += dt;
      // Zeitplan
      if (allowAuto && level > 0 && time > nextAt) {
        const gap = level === 1 ? [100, 170] : level === 2 ? [55, 95] : [30, 60];
        nextAt = time + gap[0] + Math.random() * (gap[1] - gap[0]);
        if (level === 3 && time - lastScare > 240 && Math.random() < 0.25) { lastScare = time; spawn('scare', main); }
        else spawn(null, main);
      }
      fxTarget.tent = 0; fxTarget.dark = 0;
      for (let i = apps.length - 1; i >= 0; i--) {
        const a = apps[i];
        updateApp(a, dt, main);
        if (a.t >= a.life) {
          if (a.obj) { scene.remove(a.obj); a.obj.traverse?.((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
          apps.splice(i, 1);
        }
      }
      // Effekte abklingen lassen / nachführen
      fxState.glitch = Math.max(0, fxState.glitch - dt * 1.8);
      fxState.crack = Math.max(0, fxState.crack - dt * 0.15);
      fxState.shake = Math.max(0, fxState.shake - dt * 1.5);
      fxState.tent += (fxTarget.tent - fxState.tent) * Math.min(1, dt * 1.5);
      fxState.dark += (fxTarget.dark - fxState.dark) * Math.min(1, dt * 1.0);
      flashV = Math.max(0, flashV - dt * 3);
      const u = fx.u;
      u.uTime.value = time; u.uAspect.value = aspect;
      u.uGlitch.value = fxState.glitch; u.uCrack.value = fxState.crack; u.uTent.value = fxState.tent; u.uDark.value = fxState.dark;
      // Wackeln über CSS (billig und wirksam)
      if (fxState.shake > 0.01 || fxState.glitch > 0.01) {
        const s = fxState.shake * 14;
        canvas.style.transform = `translate(${(Math.random() - 0.5) * s}px, ${(Math.random() - 0.5) * s}px)`;
        canvas.style.filter = fxState.glitch > 0.3 && Math.random() < 0.3 ? `hue-rotate(${Math.random() * 180}deg) contrast(1.4)` : '';
      } else if (canvas.style.transform) { canvas.style.transform = ''; canvas.style.filter = ''; }
      audio.dread(this.dread);
      cam.quaternion.copy(main.quaternion);
      cam.fov = main.fov; cam.aspect = main.aspect; cam.updateProjectionMatrix();
    },
    render(renderer) {
      if (apps.length) renderer.render(scene, cam);
      if (fxState.glitch > 0.01 || fxState.crack > 0.01 || fxState.tent > 0.01 || fxState.dark > 0.01) renderer.render(fxScene, fxCam);
    },
    clear() {
      for (const a of apps) if (a.obj) scene.remove(a.obj);
      apps.length = 0;
    },
    setImpact(x, y) { fx.u.uImpact.value.set(x, y); },
  };
}
