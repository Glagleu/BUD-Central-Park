/* Service worker de BUD Central Park : fait marcher l'app sans réseau et détecte les nouvelles versions.
   À CHAQUE MISE EN LIGNE D'UNE NOUVELLE VERSION DE L'APP, changer VERSION ci-dessous
   (sinon les téléphones gardent l'ancienne). Les fichiers du dossier data/ n'en ont pas besoin. */
const VERSION = '2026-12-01.1';
const CACHE = 'bud-' + VERSION;
const SHELL = [
  './', './index.html', './manifest.webmanifest',
  './lib/bud.js', './lib/bud.css', './lib/merges.js',
  './tournoi/', './tournoi/index.html', './carnet/', './carnet/index.html',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('bud-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'activer') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;            // polices Google, etc. : le navigateur s'en occupe
  const scope = new URL(self.registration.scope);
  const isData = url.pathname.startsWith(scope.pathname + 'data/');
  if (isData) {
    // Données publiées : toujours la version en ligne, la copie sert seulement hors réseau
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then(c => c.put(url.pathname, copy)); return r; })
      .catch(() => caches.match(url.pathname)));
    return;
  }
  // App : la copie installée d'abord (rapide, marche hors réseau), le réseau sinon
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r.ok && url.pathname.startsWith(scope.pathname)) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  })));
});
