// Offline-Cache: App und Sternkarte funktionieren auch ohne Internet.
const CACHE = 'space-v15';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/ambient.js',
  './js/astro.js',
  './js/autopilot.js',
  './js/blackhole.js',
  './js/bodies.js',
  './js/closestar.js',
  './js/color.js',
  './js/dust.js',
  './js/format.js',
  './js/guest-host.js',
  './js/guest-remote.js',
  './js/main.js',
  './js/marker.js',
  './js/milkyway.js',
  './js/music.js',
  './js/noise.js',
  './js/packages.js',
  './js/settings.js',
  './js/starfield.js',
  './js/stops/blackholes.js',
  './js/stops/earthnight.js',
  './js/stops/freeflight.js',
  './js/stops/localsky.js',
  './js/stops/nightsky.js',
  './js/stops/photo.js',
  './js/stops/solarsystem.js',
  './js/warp.js',
  './vendor/guest-libs.min.js',
  './vendor/three.module.min.js',
  './data/stars-meta.json',
  './data/stars.bin',
  './textures/earth_clouds.jpg',
  './textures/earth_day.jpg',
  './textures/earth_night.jpg',
  './textures/jupiter.jpg',
  './textures/mars.jpg',
  './textures/mercury.jpg',
  './textures/milkyway_eso.jpg',
  './textures/moon.jpg',
  './textures/neptune.jpg',
  './textures/photo/pillars.jpg',
  './textures/photo/pillars_depth.png',
  './textures/saturn.jpg',
  './textures/saturn_ring.png',
  './textures/sun.jpg',
  './textures/uranus.jpg',
  './textures/venus.jpg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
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
