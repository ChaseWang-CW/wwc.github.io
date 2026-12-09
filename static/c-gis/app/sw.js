/* sw.js — 离线缓存：首次打开后，断网也能检索（浏览器 / PWA / iOS 主屏幕都用它） */
const VERSION = 'specai-1.5.0-v2';

const SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/textutil.js',
  './js/glossary.js',
  './js/i18n.js',
  './js/engine.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-96.png',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './data/manifest.json',
  './data/glossary.json',
  './data/i18n.json',
  './data/chunks.json',
  './data/index.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => hit);
    })
  );
});
