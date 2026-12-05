import * as THREE from '../vendor/three.module.min.js';
import { starRadiusPc, bvToRGB, PC_PER_AU } from './color.js';

// Autopilot: fliegt von Stern zu Stern. Die Geschwindigkeit ist proportional
// zum Abstand vom nächsten Stern – so gleitet die Reise fließend von
// Astronomischen Einheiten bis zu Parsec, ohne Sprünge.

const V = THREE.Vector3;

export class Autopilot {
  constructor(stars, meta) {
    this.data = stars.data;
    this.meta = meta;
    this.metaByIndex = new Map(meta.map((m) => [m[0], m]));
    this.pos = new V();
    this.dir = new V(1, 0, 0);
    this.speed = 0;
    this.speedFactor = 1;
    this.quat = new THREE.Quaternion();
    this.roll = 0;
    this.recent = [];
    this.legs = 0;
    this.onLeg = null;
    this.route = null;       // feste Route (Sternindizes)
    this.routeIdx = 0;
    this.routeFinished = false;
    this.closeChance = 0.7;
    this._tmp = new V();
  }

  starPos(i, out = new V()) {
    const d = this.data;
    return out.set(d[i * 5], d[i * 5 + 1], d[i * 5 + 2]);
  }

  starInfo(i) {
    const d = this.data;
    const absmag = d[i * 5 + 3];
    const bv = d[i * 5 + 4];
    const m = this.metaByIndex.get(i);
    let name = m ? m[1] || m[2] : '';
    if (i === 0) name = 'Sonne';
    if (!name) name = m && m[5] ? `HIP ${m[5]}` : `Stern ${i}`;
    return {
      index: i,
      name,
      desig: m && m[1] && m[2] ? m[2] : '',
      spect: m ? m[3] : '',
      distSun: this.starPos(i).length(),
      absmag,
      bv,
      radius: starRadiusPc(absmag, bv),
      rgb: bvToRGB(bv, 0.9),
      pos: this.starPos(i),
    };
  }

  findByName(name) {
    const m = this.meta.find((x) => x[1] === name || x[2] === name);
    return m ? m[0] : -1;
  }

  start(fromIndex = 0, toName = 'Rigil Kentaurus') {
    this.from = this.starInfo(fromIndex);
    let to = this.route ? this.route[this.routeIdx++] : this.findByName(toName);
    if (to < 0 || to === undefined) to = this.pick();
    const toPos = this.starPos(to);
    const away = toPos.clone().sub(this.from.pos).normalize();
    // Start in etwa einer AE Abstand, Blick auf das Ziel
    this.pos.copy(this.from.pos).addScaledVector(away, 1.2 * PC_PER_AU)
      .addScaledVector(new V(0, 1, 0).cross(away).normalize(), 0.4 * PC_PER_AU);
    this.dir.copy(away);
    this.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(new V(), away, new V(0, 1, 0)));
    this.setTarget(to);
  }

  setTarget(i) {
    this.to = this.starInfo(i);
    this.recent.push(i);
    if (this.recent.length > 40) this.recent.shift();
    // Vorbeiflug: meist nah (Scheibe sichtbar), manchmal in größerem Abstand
    const close = this.legs === 0 || Math.random() < this.closeChance;
    const approach = this.to.pos.clone().sub(this.pos).normalize();
    let side = new V().crossVectors(approach, new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)).normalize();
    // Seite bevorzugen, auf die wir ohnehin zusteuern (sanftere Kurve)
    if (side.dot(this.dir) < 0) side.negate();
    const pass = close
      ? this.to.radius * (7 + Math.random() * 14)
      : Math.min(Math.max(this.to.radius * 4000, 0.004), 0.05) * (0.6 + Math.random());
    this.passDist = pass;
    this.close = close;
    this.aim = this.to.pos.clone().addScaledVector(side, pass);
    this.legs++;
    if (this.onLeg) this.onLeg(this.from, this.to, close);
  }

  pick() {
    if (this.route) {
      if (this.routeIdx < this.route.length) return this.route[this.routeIdx++];
      this.routeFinished = true;
    }
    const P = this.pos;
    const cand = [];
    let total = 0;
    const tryRange = (minD, maxD) => {
      for (const m of this.meta) {
        const i = m[0];
        if (i === 0 && this.legs < 3) continue;
        if (this.recent.includes(i)) continue;
        const p = this.starPos(i, this._tmp);
        const d = p.distanceTo(P);
        if (d < minD || d > maxD) continue;
        const toC = p.clone().sub(P).divideScalar(d);
        const cosA = toC.dot(this.dir);
        if (cosA < -0.15) continue;
        const absmag = this.data[i * 5 + 3];
        let w = Math.pow(10, -0.4 * absmag * 0.35);
        if (m[1]) w *= 3;
        w *= Math.pow(cosA + 0.35, 2);
        w *= Math.exp(-d / 30);
        const r = p.length();
        if (r > 120) {
          // zurück zur gut kartierten Sonnenumgebung lenken
          const home = -P.clone().normalize().dot(toC);
          w *= Math.exp(-(r - 120) / 50) * (1.2 + home);
        }
        if (w > 0) { cand.push([i, w]); total += w; }
      }
    };
    tryRange(1.5, 60);
    if (!cand.length) tryRange(0.5, 400);
    if (!cand.length) return 0;
    let x = Math.random() * total;
    for (const [i, w] of cand) { x -= w; if (x <= 0) return i; }
    return cand[cand.length - 1][0];
  }

  // Handsteuerung: inp = { yaw, pitch, roll, throttle } jeweils -1..1
  manualUpdate(dt, inp) {
    if (dt <= 0) return;
    if (!this.manualSpeed) this.manualSpeed = Math.max(this.speed, 2e-6);
    this.manualSpeed = Math.min(Math.max(this.manualSpeed * Math.exp(inp.throttle * 1.4 * dt), 1e-8), 25);
    this.speed = this.manualSpeed;
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(inp.pitch * 0.9 * dt, -inp.yaw * 0.9 * dt, -inp.roll * 1.2 * dt, 'YXZ'));
    this.quat.multiply(rot).normalize();
    this.dir.set(0, 0, -1).applyQuaternion(this.quat);
    this.pos.addScaledVector(this.dir, this.speed * dt);
    for (const s of [this.from, this.to]) {
      const rel = this.pos.clone().sub(s.pos);
      if (rel.length() < s.radius * 3) this.pos.copy(s.pos).addScaledVector(rel.normalize(), s.radius * 3);
    }
    this._near = (this._near || 0) - dt;
    if (this._near <= 0) {
      this._near = 0.8;
      let best = -1, bd = Infinity;
      for (const m of this.meta) {
        const d = this.starPos(m[0], this._tmp).distanceToSquared(this.pos);
        if (d < bd) { bd = d; best = m[0]; }
      }
      if (best >= 0 && best !== this.to.index) { this.from = this.to; this.to = this.starInfo(best); }
    }
  }

  skip() {
    this.from = this.to;
    this.setTarget(this.pick());
  }

  update(dt) {
    if (dt <= 0) return;
    const P = this.pos;
    const dFrom = Math.max(P.distanceTo(this.from.pos) - this.from.radius, this.from.radius * 0.5);
    const toAim = this.aim.clone().sub(P);
    const dAim = toAim.length();
    const dTo = Math.max(P.distanceTo(this.to.pos) - this.to.radius, this.to.radius * 0.5);

    // Zielgeschwindigkeit (pc/s)
    const f = 0.28 * this.speedFactor;
    let target = f * Math.min(dFrom, dTo * 1.6);
    target = Math.min(target, 6 * this.speedFactor);
    // sanft anpassen (exponentiell), Verzögerung schneller als Beschleunigung
    const k = target < this.speed ? 3 : 1.2;
    this.speed += (target - this.speed) * (1 - Math.exp(-k * dt));

    // Lenkung: Richtung dreht sich mit begrenzter Rate auf das Ziel
    const desired = toAim.normalize();
    const angle = this.dir.angleTo(desired);
    // Grundrate, beim Anflug schneller, damit der Vorbeiflugpunkt sicher erreicht wird
    const rate = Math.min(Math.max(0.32 * Math.min(this.speedFactor, 2), (0.9 * this.speed) / Math.max(dAim, 1e-12)), 1.4);
    if (angle > 1e-6) {
      const t = Math.min(1, (rate * dt) / angle);
      const q = new THREE.Quaternion().setFromUnitVectors(this.dir, desired);
      const qi = new THREE.Quaternion().slerp(q, t);
      this.dir.applyQuaternion(qi).normalize();
      this.turn = (angle > 0.02 ? 1 : angle / 0.02) * Math.sign(new V().crossVectors(this.dir, desired).y);
    } else this.turn = 0;

    P.addScaledVector(this.dir, this.speed * dt);

    // nicht in einen Stern fliegen
    for (const s of [this.from, this.to]) {
      const rel = P.clone().sub(s.pos);
      const dd = rel.length();
      if (dd < s.radius * 3) P.copy(s.pos).addScaledVector(rel.normalize(), s.radius * 3);
    }

    // Ziel passiert? -> nächste Etappe
    const passed = toAim.dot(this.dir) < 0 && dAim < Math.max(this.passDist * 3, 1e-3);
    if (passed || dAim < this.passDist * 0.3) {
      this.from = this.to;
      this.setTarget(this.pick());
    }

    this.updateCamera(dt);
  }

  updateCamera(dt) {
    // Blickrichtung: vorwärts, bei nahen Sternen teilweise zum Stern hin
    const look = this.dir.clone();
    for (const s of [this.from, this.to]) {
      const rel = s.pos.clone().sub(this.pos);
      const d = rel.length();
      const app = s.radius / d; // Winkelradius (rad)
      rel.normalize();
      // beim Vorbeiflug den Stern im Bild behalten, bis er hinter uns zurückfällt
      const w = THREE.MathUtils.smoothstep(app, 0.0015, 0.03) * 2.2
        * THREE.MathUtils.smoothstep(rel.dot(this.dir), -0.75, -0.2);
      if (w > 0) look.addScaledVector(rel, w);
    }
    look.normalize();
    // leichte Schräglage in Kurven
    this.roll += ((this.turn || 0) * 0.18 - this.roll) * (1 - Math.exp(-0.8 * dt));
    const up = new V(0, 1, 0);
    if (Math.abs(look.dot(up)) > 0.97) up.set(1, 0, 0);
    const m = new THREE.Matrix4().lookAt(new V(), look, up);
    const qt = new THREE.Quaternion().setFromRotationMatrix(m);
    qt.multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), this.roll));
    this.quat.slerp(qt, 1 - Math.exp(-1.2 * dt));
  }
}
