// Keeps the app working offline, and catches statements shared from Google Pay.
const CACHE = 'paisa-v18', INBOX = 'paisa-inbox';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'parse.js', 'alerts.js', 'connector.js', 'orders.js', 'refunds.js', 'sample.js', 'manifest.webmanifest', 'vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/qrcode.js', 'vendor/baloo.woff2', 'vendor/baloo-rupee.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('paisa-') && k !== CACHE && k !== INBOX).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST' && url.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const files = (await e.request.formData()).getAll('file'), box = await caches.open(INBOX);
      await Promise.all(files.map((f, i) => box.put(`inbox/${Date.now()}-${i}`, new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || 'statement.pdf') } }))));
      return Response.redirect('./#add', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  // Fresh copy when online (always checked with the site, so updates show at once), saved copy when not.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
