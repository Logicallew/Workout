'use strict';
/* Offline support. This file only caches the app's own files (code, styles, icons).
   Your workouts, templates, photos and settings live in IndexedDB, which this worker never touches,
   so updating or removing it cannot erase your data. Bump VERSION on every release. */
const VERSION = '2026.12.02-a';
const CACHE = 'wt-app-' + VERSION;
const FILES = ['./', 'index.html', 'styles.css', 'data.js', 'library.js', 'engine.js', 'app.js', 'guide.js', 'stats.js', 'pwa.js', 'manifest.json',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  // fetch fresh copies (bypass the browser's HTTP cache) so a release is never half old, half new
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  // remove only OLD app-file caches; nothing else is touched
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('wt-app-') && k !== CACHE).map(k => caches.delete(k)))));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); }); // only when you tap "Reload" on the update banner
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  if (new URL(r.url).origin !== location.origin) return;
  if (r.mode === 'navigate') { e.respondWith(caches.match('index.html').then(c => c || fetch(r))); return; }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(c => c || fetch(r)));
});
