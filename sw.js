// Offline-Cache: App und Sternkarte funktionieren auch ohne Internet.
const CACHE = 'space-v10';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/ambient.js',
  'js/astro.js',
  'js/autopilot.js',
  'js/blackhole.js',
  'js/bodies.js',
  'js/closestar.js',
  'js/collision.js',
  'js/color.js',
  'js/cosmos.js',
  'js/dust.js',
  'js/entities.js',
  'js/format.js',
  'js/guest-host.js',
  'js/guest-remote.js',
  'js/horror-audio.js',
  'js/horror.js',
  'js/main.js',
  'js/milkyway.js',
  'js/music.js',
  'js/nebula.js',
  'js/noise.js',
  'js/packages.js',
  'js/settings.js',
  'js/skytext.js',
  'js/starfield.js',
  'js/terrain.js',
  'js/warp.js',
  'js/stops/angst.js',
  'js/stops/close.js',
  'js/stops/crazy.js',
  'js/stops/deepsky.js',
  'js/stops/exo.js',
  'js/stops/freeflight.js',
  'js/stops/horrortour.js',
  'js/stops/localsky.js',
  'js/stops/solarsystem.js',
  'js/stops/spectacle.js',
  'vendor/three.module.min.js',
  'vendor/guest-libs.min.js',
  'data/stars.bin',
  'data/stars-meta.json',
  'textures/earth_clouds.jpg',
  'textures/earth_day.jpg',
  'textures/earth_night.jpg',
  'textures/jupiter.jpg',
  'textures/mars.jpg',
  'textures/mercury.jpg',
  'textures/moon.jpg',
  'textures/neptune.jpg',
  'textures/saturn.jpg',
  'textures/saturn_ring.png',
  'textures/sun.jpg',
  'textures/uranus.jpg',
  'textures/venus.jpg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Netzwerk zuerst (damit Updates sofort ankommen), Cache als Rückfall
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
