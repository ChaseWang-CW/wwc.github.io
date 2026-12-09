/* sw.js — 离线缓存
 *
 * 缓存名取自 data/manifest.json 的构建时间：知识库或代码一更新，
 * 缓存名就变了，SW 自动换新、旧缓存自动清理——不用再手工改版本号。
 */
const PREFIX = 'specai-';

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

async function currentCacheName() {
  try {
    const res = await fetch('./data/manifest.json', { cache: 'no-store' });
    const j = await res.json();
    const stamp = String(j.built || '').replace(/[^0-9]/g, '');
    return PREFIX + (stamp || 'core');
  } catch (e) {
    return PREFIX + 'core';
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const name = await currentCacheName();
    const cache = await caches.open(name);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const name = await currentCacheName();
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => k.indexOf(PREFIX) === 0 && k !== name).map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(PREFIX + 'runtime').then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => hit);
    })
  );
});
