// friendsareas.ca offline helper (service worker). Written by build.py from tools/sw-template.js: edit the template, not dist/sw.js.
// Keeps the Forest Guardians game, its stop stories and the Visit pages on the phone, so they work on the trail with no signal.
// Pages: the web first (so FSAA's edits always show), the saved copy only when there's no connection.
// Files (CSS, scripts, fonts, icons): the saved copy first; a new build changes their ?v= version, so phones fetch the new ones.
var VERSION = '4e0234a01a';
var CACHE = 'fsaa-' + VERSION;
var BASE = self.location.pathname.replace(/\/sw\.js$/, '');   // '' on friendsareas.ca, '/experimental' on the preview
var PRECACHE = [
 "/",
 "/learn/guardians/",
 "/manifest.webmanifest",
 "/css/site.css?v=4e0234a01a",
 "/css/guardians.css?v=4e0234a01a",
 "/js/site.js?v=4e0234a01a",
 "/js/guardians.js?v=4e0234a01a",
 "/fonts/fraunces.woff2",
 "/fonts/inter.woff2",
 "/img/logo-mark.png",
 "/img/icon-192.png",
 "/favicon.png",
 "/learn/stories/american-red-squirrel/",
 "/learn/stories/the-chickadee/",
 "/learn/stories/woodpecker-wonders-meet-the-afforestation-areas-feathered-drummers/",
 "/visit/",
 "/visit/george-genereux-urban-regional-park/",
 "/visit/humboldt-broncos-memorial-forest/",
 "/visit/richard-st-barbe-baker-afforestation-area/",
 "/g/chickadee/",
 "/g/woodpecker/",
 "/g/squirrel/"
];

function keep(path) {
  var p = path.slice(BASE.length) || '/';
  return PRECACHE.indexOf(p) >= 0 || /^\/(g|visit)\//.test(p) || /^\/(css|js|fonts|img)\//.test(p);
}

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) { return c.add(BASE + u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('fsaa-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return;
  // photos shown on the Visit pages and in the game are kept too (maps and parking photos on the trail)
  var forTrail = r.destination === 'image' && /\/(visit|learn\/guardians)\//.test(r.referrer || '');
  function store(res) {
    if (res.ok && (keep(url.pathname) || forTrail)) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(r, copy); });
    }
    return res;
  }
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(store).catch(function () {
      return caches.match(r, { ignoreSearch: true }).then(function (m) {
        return m || caches.match(BASE + '/learn/guardians/');
      });
    }));
    return;
  }
  e.respondWith(caches.match(r).then(function (m) { return m || fetch(r).then(store); }));
});
