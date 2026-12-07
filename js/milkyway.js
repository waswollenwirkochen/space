import * as THREE from '../vendor/three.module.min.js';

// Hintergrund: echtes Foto der Milchstraße (ESO/S. Brunier, CC BY 4.0) als Himmelskugel.
// Die Einzelsterne wurden herausgefiltert, weil sie aus dem Sternkatalog kommen
// und sich beim Fliegen bewegen; übrig bleibt das Band mit Staubwolken und schwacher Körnung.
// Koordinaten: +X = Richtung galaktisches Zentrum, +Y = galaktischer Nordpol.

const skyVertex = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.w);
}
`;

const skyFragment = /* glsl */ `
uniform float uIntensity;
uniform float uExposure;
uniform sampler2D uMap;
uniform float uReady;
in vec3 vDir;
out vec4 fragColor;
void main() {
  vec3 dir = normalize(vDir);
  float b = asin(clamp(dir.y, -1.0, 1.0));
  float l = atan(-dir.z, dir.x);
  // Panorama: Mitte = galaktisches Zentrum, Länge wächst nach links
  vec2 uv = vec2(fract(0.5 - l / 6.2831853), 0.5 + b / 3.1415927);
  vec3 c = texture(uMap, uv).rgb;
  c = pow(c, vec3(2.2));
  fragColor = vec4(c * 3.2 * uIntensity * uExposure * uReady, 1.0);
}
`;

export function createSky() {
  const group = new THREE.Group();
  const uniforms = { uIntensity: { value: 0.11 }, uExposure: { value: 1 }, uMap: { value: null }, uReady: { value: 0 } };
  new THREE.TextureLoader().load(new URL('../textures/milkyway_eso.jpg', import.meta.url).href, (t) => {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = THREE.RepeatWrapping;
    uniforms.uMap.value = t;
    uniforms.uReady.value = 1;
  });

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(10, 96, 48),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  group.add(sky);

  return {
    group,
    ready: () => uniforms.uReady.value > 0,
    setExposure(e) { uniforms.uExposure.value = e; },
    setPx() {},
    intensity() { return uniforms.uIntensity.value; },
    setIntensity(v) { uniforms.uIntensity.value = v; },
  };
}
