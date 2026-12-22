/* Service worker for the installed app. It keeps artwork and code files on the device and shows a friendly page when offline.
   It never stores pages, account data, journals, photos, PDFs, or anything from the database. */
const CACHE = 'wildflower-v1', LIMIT = 400;
const SHELL = ['/offline.html', '/app-icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
const keep = async (req, res) => {
  const c = await caches.open(CACHE); await c.put(req, res); const ks = await c.keys();
  for (const k of ks.slice(0, Math.max(0, ks.length - LIMIT))) if (!SHELL.includes(new URL(k.url).pathname)) await c.delete(k);
};
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url); if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') { if (!url.pathname.startsWith('/api/')) e.respondWith(fetch(req).catch(() => caches.match('/offline.html'))); return; }
  if (url.pathname.startsWith('/_next/static/')) { // file names change with every release, so a saved copy is always right
    e.respondWith(caches.match(req).then((hit) => hit ?? fetch(req).then((r) => { if (r.ok) e.waitUntil(keep(req, r.clone())); return r; }))); return;
  }
  if (/^\/(patches|art|app-icons)\/.+\.(webp|png)$/.test(url.pathname)) { // show the saved copy at once and refresh it quietly
    const fresh = fetch(req).then((r) => { if (r.ok) e.waitUntil(keep(req, r.clone())); return r; });
    e.respondWith(caches.match(req).then((hit) => { if (hit) { fresh.catch(() => {}); return hit; } return fresh; }));
  }
});
