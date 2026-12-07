import * as THREE from '../vendor/three.module.min.js';
import { GLSL_NOISE } from './noise.js';

// Schwarzes Loch: Lichtstrahlen werden pro Pixel durch die gekrümmte Raumzeit
// verfolgt (Schwarzschild-Näherung). Einheiten: Schwarzschildradius = 1.

const vertex = /* glsl */ `
out vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const fragment = /* glsl */ `
uniform samplerCube uSky;
uniform vec3 uCam;
uniform mat3 uRot;
uniform float uTanHalf;
uniform float uAspect;
uniform float uTime;
uniform float uSkyGain;
uniform float uDisk;       // 0 = keine Scheibe
uniform vec2 uDiskR;       // innen, außen
uniform float uDiskBright;
uniform float uDiskFall;
uniform float uDoppler;    // 0..1 Stärke des Dopplereffekts
uniform vec3 uDiskHot;
uniform vec3 uDiskCool;
uniform float uJet;
uniform float uStream;
uniform vec4 uStars[4];    // xyz Position, w Radius
uniform float uStarCount;
uniform vec4 uComp;        // Begleitstern: xyz Richtung, w Winkelradius (cos)
uniform vec3 uCompColor;
uniform float uFade;
uniform float uMaxSteps;
uniform float uWorm;      // 1 = Wurmloch statt Schwarzem Loch
uniform float uThroat;
uniform samplerCube uSky2;
in vec2 vNdc;
out vec4 fragColor;
${GLSL_NOISE}

vec3 diskColor(vec3 c, vec3 v, out float alpha) {
  float rc = length(c.xz);
  float x = (rc - uDiskR.x) / (uDiskR.y - uDiskR.x);
  float phi = atan(c.z, c.x);
  float omega = 0.7071 / pow(rc, 1.5);
  float ph = phi - omega * uTime * 6.0;
  vec3 q = vec3(cos(ph) * 1.6, sin(ph) * 1.6, rc * 2.2);
  float n = fbm(q) * 0.65 + vnoise(vec3(cos(ph) * 5.0, sin(ph) * 5.0, rc * 9.0)) * 0.35;
  float prof = pow(uDiskR.x / rc, uDiskFall) * smoothstep(0.0, 0.06, x) * smoothstep(1.0, 0.55, x);
  float I = prof * (0.45 + 1.1 * n);
  // Doppler + Gravitations-Rotverschiebung
  vec3 orb = normalize(vec3(-c.z, 0.0, c.x));
  float beta = sqrt(0.5 / rc);
  float gam = 1.0 / sqrt(1.0 - beta * beta);
  float cosT = dot(orb, -normalize(v));
  float D = 1.0 / (gam * (1.0 - beta * cosT));
  float g = sqrt(max(1.0 - 1.0 / rc, 0.0));
  float f = mix(1.0, D * g, uDoppler);
  I *= pow(f, 3.0);
  vec3 col = mix(uDiskCool, uDiskHot, clamp(prof * 1.2 * f, 0.0, 1.0));
  col = mix(col, vec3(0.75, 0.85, 1.0), clamp((f - 1.2) * 0.8, 0.0, 0.6) * uDoppler);
  alpha = clamp(I * 2.5, 0.0, 0.95);
  return col * I * uDiskBright;
}

void main() {
  vec3 rd = normalize(uRot * vec3(vNdc.x * uTanHalf * uAspect, vNdc.y * uTanHalf, -1.0));
  vec3 p = uCam;
  vec3 v = rd;
  // Fernfeld: außerhalb von RF Schwarzschildradien wird die Ablenkung analytisch
  // (schwaches Feld, 2 Rs / b) gerechnet, innen per Strahlverfolgung.
  const float RF = 60.0;
  float r0 = length(uCam);
  bool farSky = false;
  if (r0 > RF) {
    float sc = dot(uCam, rd);
    vec3 cl = uCam - rd * sc;
    float bb = max(length(cl), 1e-6);
    vec3 perp = cl / bb;
    if (bb >= RF || sc > 0.0) {
      float al = (1.0 - sc / r0) / bb;
      v = normalize(rd * cos(al) - perp * sin(al));
      farSky = true;
    } else {
      float tin = -sc - sqrt(RF * RF - bb * bb);
      p = uCam + rd * tin;
      float al = (sqrt(max(1.0 - bb * bb / (r0 * r0), 0.0)) - sqrt(max(1.0 - bb * bb / (RF * RF), 0.0))) / bb;
      v = normalize(rd * cos(al) - perp * sin(al));
    }
  }
  float h2 = dot(cross(p, v), cross(p, v));
  vec3 col = vec3(0.0);
  float T = 1.0;
  bool captured = false;
  bool through = false;
  float minR = 1e9;
  for (int i = 0; i < 400; i++) {
    if (farSky || float(i) >= uMaxSteps) break;
    float r = length(p);
    minR = min(minR, r);
    if (uWorm > 0.5 && r < uThroat) { through = true; break; }
    if (uWorm < 0.5 && r < 1.0) { captured = true; break; }
    if (r > 70.0 && dot(p, v) > 0.0) break;
    float dt = clamp(0.045 * r, 0.01, 2.0);
    vec3 pp = p;
    // Velocity-Verlet: deutlich genauer als einfache Euler-Schritte
    vec3 a0 = -1.5 * h2 * p / pow(r, 5.0);
    p += v * dt + 0.5 * a0 * dt * dt;
    float r1 = length(p);
    vec3 a1 = -1.5 * h2 * p / pow(r1, 5.0);
    v = normalize(v + 0.5 * (a0 + a1) * dt);
    // Akkretionsscheibe (dünn, in der xz-Ebene)
    if (uDisk > 0.5 && pp.y * p.y < 0.0) {
      vec3 c = mix(pp, p, pp.y / (pp.y - p.y));
      float rc = length(c.xz);
      if (rc > uDiskR.x && rc < uDiskR.y) {
        float a;
        vec3 e = diskColor(c, v, a);
        col += T * e;
        T *= 1.0 - a;
      }
    }
    // Jets entlang der Drehachse
    if (uJet > 0.0) {
      float ay = abs(p.y);
      float ax = length(p.xz);
      float jr = 0.35 + 0.09 * ay;
      float k = exp(-ax * ax / (jr * jr)) * smoothstep(1.5, 4.0, ay) * exp(-ay * 0.025);
      float knots = 0.6 + 0.4 * vnoise(vec3(ay * 0.4 - uTime * 3.0, ax, 0.0));
      col += T * vec3(0.55, 0.7, 1.0) * k * knots * dt * 0.09 * uJet;
    }
    // Materiestrom beim Zerreißen eines Sterns (dünn, in der Scheibenebene)
    if (uStream > 0.0 && pp.y * p.y < 0.0) {
      vec3 c = mix(pp, p, pp.y / (pp.y - p.y));
      float rc = length(c.xz);
      if (rc > 2.5 && rc < 22.0) {
        float ang = atan(c.z, c.x);
        float arm = ang - 2.2 * log(rc) + uTime * 0.35;
        float band = exp(-(1.0 - cos(arm)) * 14.0) * smoothstep(22.0, 14.0, rc) * smoothstep(2.5, 4.0, rc);
        band *= 0.7 + 0.6 * vnoise(vec3(rc * 3.0, arm * 2.0, uTime * 0.2));
        col += T * vec3(1.0, 0.55, 0.25) * band * 1.6 * uStream;
        T *= 1.0 - clamp(band * 0.8, 0.0, 0.9);
      }
    }
    // umlaufende Sterne
    for (int s = 0; s < 4; s++) {
      if (float(s) >= uStarCount) break;
      vec3 d = p - uStars[s].xyz;
      float rr = uStars[s].w;
      float k = exp(-dot(d, d) / (rr * rr));
      col += T * vec3(1.0, 0.95, 0.85) * k * dt * 2.5 / rr;
    }
    if (T < 0.02) break;
  }
  if (!captured && T > 0.02 && !farSky && r0 > RF) {
    // restliche Ablenkung auf dem Weg nach draußen
    float sc = dot(p, v);
    vec3 cl = p - v * sc;
    float bb = max(length(cl), 1e-6);
    float rr = length(p);
    float al = (1.0 - sc / rr) / bb;
    v = normalize(v * cos(al) - (cl / bb) * sin(al));
  }
  if (!captured && T > 0.02) {
    vec3 sky = (through ? texture(uSky2, v).rgb * vec3(1.6, 1.3, 2.4) : texture(uSky, v).rgb) * uSkyGain;
    if (uWorm > 0.5) sky += vec3(0.55, 0.65, 1.0) * exp(-max(minR - uThroat, 0.0) * 6.0) * 0.12 * (through ? 0.0 : 1.0);
    if (uComp.w > 0.0) {
      float cd = dot(v, uComp.xyz);
      if (cd > uComp.w) {
        float mu = (cd - uComp.w) / (1.0 - uComp.w);
        sky = uCompColor * (0.45 + 0.55 * sqrt(mu)) * (0.9 + 0.2 * vnoise(v * 40.0 + uTime * 0.1));
      } else {
        sky += uCompColor * 0.35 * exp(-(uComp.w - cd) * 40.0);
      }
    }
    col += T * sky;
  }
  col = 1.0 - exp(-col * 1.3);
  fragColor = vec4(col * uFade, 1.0);
}
`;

export function createBlackHole() {
  const uniforms = {
    uSky: { value: null },
    uCam: { value: new THREE.Vector3(0, 0, 20) },
    uRot: { value: new THREE.Matrix3() },
    uTanHalf: { value: 0.5 },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uSkyGain: { value: 1 },
    uDisk: { value: 0 },
    uDiskR: { value: new THREE.Vector2(3, 12) },
    uDiskBright: { value: 1.6 },
    uDiskFall: { value: 2.2 },
    uDoppler: { value: 0.6 },
    uDiskHot: { value: new THREE.Color(1.0, 0.92, 0.75) },
    uDiskCool: { value: new THREE.Color(0.9, 0.38, 0.1) },
    uJet: { value: 0 },
    uStream: { value: 0 },
    uStars: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uStarCount: { value: 0 },
    uComp: { value: new THREE.Vector4(0, 0, 0, 0) },
    uCompColor: { value: new THREE.Color(0.7, 0.8, 1.0) },
    uFade: { value: 1 },
    uMaxSteps: { value: 260 },
    uWorm: { value: 0 },
    uThroat: { value: 2.5 },
    uSky2: { value: null },
  };
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  quad.renderOrder = -5;
  const m4 = new THREE.Matrix4();
  return {
    mesh: quad,
    uniforms,
    // camPos in Schwarzschildradien, camera für Blickrichtung/FOV
    update(camPos, camera, time) {
      uniforms.uCam.value.copy(camPos);
      m4.makeRotationFromQuaternion(camera.quaternion);
      uniforms.uRot.value.setFromMatrix4(m4);
      uniforms.uTanHalf.value = Math.tan((camera.fov * Math.PI) / 360);
      uniforms.uAspect.value = camera.aspect;
      uniforms.uTime.value = time;
    },
  };
}
