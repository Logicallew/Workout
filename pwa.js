'use strict';
/* Stage 5: offline support, installing, and safe updates (only active over https or localhost). */
let swReg = null, deferredInstall = null, swState = window.isSecureContext && 'serviceWorker' in navigator ? 'starting' : 'unavailable', offlineReady = false, persisted = null, updating = false;
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const refreshSettings = () => { if (typeof view !== 'undefined' && view === 'settings') render(); };
const showUpdate = () => { const u = $('#upd'); if (u) u.hidden = false; };

if (window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').then(reg => {
    swReg = reg; swState = 'ready';
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(); checkCache(); });
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
    watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }); // look for a new version whenever you return to the app
    checkCache(); refreshSettings();
  }).catch(() => { swState = 'failed'; refreshSettings(); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) { flush(); location.reload(); } });
}
function checkCache() { if (window.caches) caches.match('index.html').then(r => { offlineReady = !!r; refreshSettings(); }).catch(() => {}); } // ready only once the app's pages are really stored
if (navigator.storage && navigator.storage.persist) { navigator.storage.persist().then(v => { persisted = v; refreshSettings(); }).catch(() => {}); }
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; refreshSettings(); });
window.addEventListener('appinstalled', () => { deferredInstall = null; refreshSettings(); });

function installCard() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), app = isStandalone();
  const off = swState === 'unavailable' ? 'Not available here (needs https). Offline use works once the app is hosted securely.' : swState === 'failed' ? 'Could not be set up in this browser.' : offlineReady ? 'Ready. The app opens and works without internet.' : 'Getting ready. Reopen the app once while online.';
  return `<div class="card"><b>App &amp; offline</b><div class="tag">${app ? 'Running as an installed app.' : 'Running in the browser.'}</div><div class="tag">Offline: ${off}</div>
  <div class="tag">Data protection: ${persisted === true ? 'storage is protected from automatic clean-up.' : 'your data lives in this browser; export a backup now and then.'}</div>
  ${!app && deferredInstall ? '<button class="p big" style="margin-top:10px" data-act="doinstall">Install app</button>' : ''}
  ${!app && !deferredInstall ? `<div class="mu" style="margin-top:8px">${ios ? 'On iPhone: open this page in Safari, tap the Share button, then "Add to Home Screen".' : 'On Android: open the browser menu and choose "Install app" or "Add to Home screen".'}</div>` : ''}</div>`;
}
Object.assign(actions, {
  doupdate: () => { flush(); if (swReg && swReg.waiting) { updating = true; swReg.waiting.postMessage('SKIP_WAITING'); } else location.reload(); },
  doinstall: () => { if (!deferredInstall) return; deferredInstall.prompt(); deferredInstall.userChoice.then(() => { deferredInstall = null; refreshSettings(); }); }
});
