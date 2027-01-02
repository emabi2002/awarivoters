// Only public application files are cached. Authentication and records use the network.
const CACHE = 'awari-shell-20270102-24';
const SHELL = [
  './', './index.html', './styles.css', './main.js', './history.js', './access.js', './field.js', './atlas.js', './api.js',
  './modules.js', './drafts.js', './config.js', './geography.js', './manifest.webmanifest',
  './data/png-geolist.json',
  './assets/awari-portrait-transparent.png',
  './icons/awari-192.png', './icons/awari-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(path=>new Request(path,{cache:'reload'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('awari-shell-') && key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const relative = url.pathname.replace(new URL(self.registration.scope).pathname, '');
  const path = relative==='desktop' ? 'index.html' : relative;
  if (path && !SHELL.some(asset => asset.replace(/^\.\//, '') === path)) return;
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(path ? './'+path : './index.html')).then(hit => hit || fetch(event.request).then(response => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)));
    }
    return response;
  }).catch(() => caches.match(event.request).then(cached => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))));
});
