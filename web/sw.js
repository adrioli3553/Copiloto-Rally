// Con red usa siempre la última versión; sin red tira de lo guardado. Los trozos de mapa ya vistos también se guardan.
const APP = 'copiloto-app-12', MAPA = 'copiloto-mapa-2', FILES = ['./', 'index.html', 'app.css', 'app.js', 'motor.js', 'buscador.js', 'voz.js', 'coche.js', 'voz.json', 'maplibre-gl.js', 'maplibre-gl.css', 'inter.woff2', 'barlow-condensed-latin-600-normal.woff2', 'barlow-condensed-latin-700-normal.woff2', 'barlow-condensed-latin-800-italic.woff2', 'icon-180.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(FILES).then(() => c.add('voz.mp3').catch(() => {})))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== APP && n !== MAPA).map(n => caches.delete(n)))).then(() => self.clients.claim())));
let n = 0;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.pathname.endsWith('version.json')) return;
  if (u.origin === location.origin) return e.respondWith(fetch(e.request).then(r => { if (r.ok && r.status === 200) { const k = r.clone(); caches.open(APP).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
  if (/openfreemap\.org$|(^|\.)ign\.es$/.test(u.hostname)) e.respondWith(caches.open(MAPA).then(async c => { const h = await c.match(e.request); if (h) { if (/styles|planet$/.test(u.pathname)) fetch(e.request).then(r => r.ok && c.put(e.request, r)).catch(() => {}); return h; } const r = await fetch(e.request); if (r.ok) { c.put(e.request, r.clone()); if (++n % 200 === 0) c.keys().then(k => k.slice(0, Math.max(0, k.length - 2500)).forEach(x => c.delete(x))); } return r; }));
});
