// sw.js: built by build.py. Keeps every file of the app on the phone, so dig opens with no signal.
// VERSION is the hash of the files: a new build is a new cache, and the old one is dropped when it takes over.
const VERSION = 'a701131db14d';
const CACHE = 'dig-' + VERSION;
const FILES = ["./", "apple-touch-icon.png", "dc-lite.js", "favicon.png", "fonts/OFL-Inter.txt", "fonts/OFL-JetBrainsMono.txt", "fonts/fonts.css", "fonts/inter-400-rest.woff2", "fonts/inter-400.woff2", "fonts/inter-500-rest.woff2", "fonts/inter-500.woff2", "fonts/inter-600-rest.woff2", "fonts/inter-600.woff2", "fonts/jetbrainsmono-400-rest.woff2", "fonts/jetbrainsmono-400.woff2", "fonts/jetbrainsmono-500-rest.woff2", "fonts/jetbrainsmono-500.woff2", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "img/av-alien.svg", "img/av-blob.svg", "img/av-chrome.svg", "img/av-disco.svg", "img/av-kitty.svg", "img/av-sunny.svg", "img/beaded.jpg", "img/bolo.jpg", "img/boots.jpg", "img/bowling.jpg", "img/cafetera.jpg", "img/camp.jpg", "img/candles.jpg", "img/cardigan.jpg", "img/chore.jpg", "img/cuff.jpg", "img/dots.jpg", "img/fatigues.jpg", "img/fisherman.jpg", "img/flares.jpg", "img/guayabera.jpg", "img/halter.jpg", "img/jacket.jpg", "img/jeans.jpg", "img/lamp.jpg", "img/macrame.jpg", "img/maryjane.jpg", "img/mirror.jpg", "img/mules.jpg", "img/painter.jpg", "img/quilt.jpg", "img/rattan.jpg", "img/rug.jpg", "img/sailor.jpg", "img/satchel.jpg", "img/shell.jpg", "img/shift.jpg", "img/skirt.jpg", "img/slip.jpg", "img/souvenir.jpg", "img/stool.jpg", "img/tumblers.jpg", "img/vase.jpg", "index.html", "manifest.webmanifest", "rec.js", "shell.js"];

self.addEventListener('install', e => {
  // cache: 'reload' = past the browser's own cache: a host may keep a file for minutes, and a new build must not store an old one.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.indexOf('dig-') === 0 && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(c =>
    c.match(r, {ignoreSearch: true}).then(hit => hit || (r.mode === 'navigate' ? c.match('./') : null))
      .then(hit => hit || fetch(r))));
});
