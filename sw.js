const CACHE_APLIKACE = 'zk-v7';
const CACHE_VLAJEK = 'zk-flags';
const CACHE_PISMA = 'zk-fonts';

const SOUBORY_APLIKACE = [
  './',
  './index.html',
  './css/styly.css',
  './js/app.js',
  './js/api.js',
  './js/uloziste.js',
  './js/kviz.js',
];
const ADRESA_IKON = 'https://unpkg.com/lucide@0.469.0/dist/umd/lucide.min.js';

self.addEventListener('install', (udalost) => {
  udalost.waitUntil((async () => {
    const cache = await caches.open(CACHE_APLIKACE);
    await cache.addAll(SOUBORY_APLIKACE);
    await cache.add(ADRESA_IKON).catch(() => {});
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (udalost) => {
  udalost.waitUntil((async () => {
    const nazvy = await caches.keys();
    const ponechat = [CACHE_APLIKACE, CACHE_VLAJEK, CACHE_PISMA];
    await Promise.all(nazvy.filter((nazev) => !ponechat.includes(nazev)).map((nazev) => caches.delete(nazev)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (udalost) => {
  const pozadavek = udalost.request;
  if (pozadavek.method !== 'GET') return;
  const adresa = new URL(pozadavek.url);

  if (adresa.href === ADRESA_IKON) {
    udalost.respondWith(caches.match(pozadavek).then((ulozena) => ulozena || fetch(pozadavek)));
  } else if (adresa.hostname === 'fonts.googleapis.com' || adresa.hostname === 'fonts.gstatic.com') {
    udalost.respondWith(nejdrivCache(pozadavek, CACHE_PISMA));
  } else if (adresa.hostname === 'flagcdn.com') {
    udalost.respondWith(nejdrivCache(pozadavek, CACHE_VLAJEK));
  } else if (adresa.origin === self.location.origin) {
    udalost.respondWith(nejdrivSit(pozadavek));
  }
});

async function nejdrivCache(pozadavek, nazevCache) {
  const cache = await caches.open(nazevCache);
  const ulozena = await cache.match(pozadavek);
  if (ulozena) return ulozena;
  const odpoved = await fetch(pozadavek);
  if (odpoved.ok) cache.put(pozadavek, odpoved.clone());
  return odpoved;
}

async function nejdrivSit(pozadavek) {
  const cache = await caches.open(CACHE_APLIKACE);
  try {
    const odpoved = await fetch(pozadavek.url, { cache: 'no-cache' });
    if (odpoved.ok) cache.put(pozadavek, odpoved.clone());
    return odpoved;
  } catch {
    const ulozena = await cache.match(pozadavek, { ignoreSearch: true });
    if (ulozena) return ulozena;
    if (pozadavek.mode === 'navigate') return cache.match('./index.html');
    return Response.error();
  }
}
