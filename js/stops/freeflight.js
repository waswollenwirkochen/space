import * as THREE from '../../vendor/three.module.min.js';
import { Autopilot } from '../autopilot.js';
import { createCloseStar } from '../closestar.js';
import { createDust } from '../dust.js';
import { formatDist, formatSpeed } from '../format.js';
import { DUST, TEMPO } from '../settings.js';

// Station „Freier Sternflug“: der ursprüngliche Autopilot durch echte Sterne.

function describe(info) {
  const parts = [];
  if (info.desig) parts.push(info.desig);
  if (info.spect) parts.push(`Spektraltyp ${info.spect}`);
  if (info.index !== 0) parts.push(`${formatDist(info.distSun)} von der Sonne`);
  return parts.join(' · ');
}

export function freeFlight({ duration = Infinity, startName = null, firstTarget = 'Rigil Kentaurus', fantasy = false, route = null, closeChance = 0.7, manual = false, title = 'Freier Sternflug', sub = 'Von Stern zu Stern durch die Sonnenumgebung', notes = [], id = 'free' } = {}) {
  let pilot, closeA, closeB, dust, exposure = 1;
  let legPending = false, flyby = false, flybyStar = -1;
  const rel = new THREE.Vector3();
  const camDir = new THREE.Vector3();

  return {
    id, title, sub, notes, ownHud: true,
    fantasy,
    duration,
    bgPos: new THREE.Vector3(),

    init(ctx) {
      ctx.camera.near = 0.001; ctx.camera.far = 10; ctx.camera.updateProjectionMatrix();
      pilot = new Autopilot(ctx.stars, ctx.meta);
      pilot.speedFactor = TEMPO[ctx.settings.tempo] * ctx.speedTweak();
      let from = 0;
      if (startName) {
        from = pilot.findByName(startName);
        if (from < 0) from = 0;
      }
      pilot.onLeg = (f, to) => {
        if (manual) return;
        if (flyby) { legPending = true; return; }
        ctx.hud.announce(pilot.legs <= 1 ? `Start · ${f.name}` : 'Nächstes Ziel', to.name, describe(to));
      };
      pilot.closeChance = closeChance;
      if (route) pilot.route = route.map((n) => pilot.findByName(n)).filter((i) => i >= 0);
      pilot.start(from, firstTarget);
      closeA = createCloseStar();
      closeB = createCloseStar();
      dust = createDust();
      ctx.group.add(closeA.mesh, closeB.mesh, dust.object);
      this.bgPos.copy(pilot.pos);
      ctx.debug.pilot = pilot;
    },

    skip() { pilot.skip(); },

    update(dt, t, ctx) {
      pilot.speedFactor = TEMPO[ctx.settings.tempo] * ctx.speedTweak();
      if (manual) pilot.manualUpdate(dt, ctx.input()); else pilot.update(dt);
      ctx.camera.position.set(0, 0, 0);
      ctx.camera.quaternion.copy(pilot.quat);
      ctx.camera.updateMatrixWorld();
      ctx.camera.getWorldDirection(camDir);
      this.bgPos.copy(pilot.pos);

      let glare = 0;
      const u = ctx.starUniforms;
      [[closeA, pilot.from, 'A'], [closeB, pilot.to, 'B']].forEach(([cs, s, slot]) => {
        rel.copy(s.pos).sub(pilot.pos);
        const fade = cs.update(rel, s.radius, s.rgb, ctx.camera, ctx.viewH, ctx.time, (s.index % 97) * 1.37);
        u['uHide' + slot].value = s.index;
        u['uHideFade' + slot].value = 1 - fade;
        const d = rel.length();
        const app = s.radius / d;
        const inView = THREE.MathUtils.smoothstep(rel.dot(camDir) / d, -0.1, 0.7);
        glare += Math.pow(app * 250, 1.5) * inView;
      });
      exposure = 1 / (1 + glare);
      this.exposure = exposure;
      dust.update(pilot.dir, dt, DUST[ctx.settings.dust] * (0.25 + 0.75 * Math.sqrt(exposure)), pilot.speedFactor);

      // Vorbeiflug-Anzeige
      let near = null;
      for (const s of [pilot.to, pilot.from]) {
        if (s.radius / pilot.pos.distanceTo(s.pos) > 0.0012) { near = s; break; }
      }
      if (near && (!flyby || flybyStar !== near.index)) {
        ctx.hud.hold('Vorbeiflug', near.name, describe(near));
        flybyStar = near.index;
      }
      const was = flyby;
      flyby = !!near;
      if (was && !flyby) {
        ctx.hud.release();
        ctx.hud.announce('Nächstes Ziel', pilot.to.name, describe(pilot.to), legPending ? 14 : 8);
        legPending = false;
      }
      const shown = near || pilot.to;
      const dShown = Math.max(pilot.pos.distanceTo(shown.pos) - shown.radius, 0);
      ctx.hud.live(manual
        ? `Nächster Stern: ${pilot.to.name} · ${formatDist(dShown)} · ${formatSpeed(pilot.speed)}`
        : `Entfernung ${formatDist(dShown)} · Geschwindigkeit ${formatSpeed(pilot.speed)}`);
      return t > duration || (pilot.routeFinished && !flyby);
    },

    dispose(ctx) {
      const u = ctx.starUniforms;
      u.uHideA.value = -1; u.uHideB.value = -1;
      ctx.hud.release();
    },
  };
}
