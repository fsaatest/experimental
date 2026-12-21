// friendsareas.ca offline helper (service worker). Written by build.py from tools/sw-template.js: edit the template, not dist/sw.js.
// Keeps the Forest Guardians game, its stop stories and the Visit pages on the phone, so they work on the trail with no signal.
// Pages: the web first, always re-checked with the server (so FSAA's edits and new builds show at once), the saved copy only when there's no connection.
// Files (CSS, scripts, fonts, icons): the saved copy first; a new build changes their ?v= version, so phones fetch the new ones.
var VERSION = '78554a0efb';
var CACHE = 'fsaa-' + VERSION;
var BASE = self.location.pathname.replace(/\/sw\.js$/, '');   // '' on friendsareas.ca, '/experimental' on the preview
var PRECACHE = [
 "/",
 "/learn/guardians/",
 "/manifest.webmanifest",
 "/css/site.css?v=78554a0efb",
 "/css/guardians.css?v=78554a0efb",
 "/js/site.js?v=78554a0efb",
 "/js/critters.js?v=78554a0efb",
 "/js/guardians.js?v=78554a0efb",
 "/fonts/fraunces.woff2",
 "/fonts/inter.woff2",
 "/img/logo-mark.png",
 "/img/icon-192.png",
 "/favicon.png",
 "/learn/stories/american-red-squirrel/",
 "/learn/stories/the-chickadee/",
 "/learn/stories/the-home-of-the-wild-rose/",
 "/learn/stories/what-is-the-service-berry/",
 "/learn/stories/woodpecker-wonders-meet-the-afforestation-areas-feathered-drummers/",
 "/visit/",
 "/visit/george-genereux-urban-regional-park/",
 "/visit/humboldt-broncos-memorial-forest/",
 "/visit/richard-st-barbe-baker-afforestation-area/",
 "/g/chickadee/",
 "/g/saskatoon/",
 "/g/woodpecker/",
 "/g/rose/",
 "/g/squirrel/",
 "/img/species/54840.jpg",
 "/img/species/169448.jpg",
 "/img/species/79071.jpg",
 "/img/species/53387.jpg",
 "/img/species/75903.jpg",
 "/img/species/75415.jpg",
 "/img/species/159827.jpg",
 "/img/species/58722.jpg",
 "/img/species/46260.jpg",
 "/img/species/60132.jpg",
 "/img/species/12727.jpg",
 "/img/species/144815.jpg",
 "/img/species/8021.jpg",
 "/img/species/83065.jpg",
 "/img/species/54838.jpg",
 "/img/species/1188207.jpg",
 "/img/species/9535.jpg",
 "/img/species/9744.jpg",
 "/img/species/47602.jpg",
 "/img/species/119092.jpg",
 "/img/species/145310.jpg",
 "/img/species/77399.jpg",
 "/img/species/117326.jpg",
 "/img/species/3017.jpg",
 "/img/species/51702.jpg",
 "/img/species/56832.jpg",
 "/img/species/1558279.jpg",
 "/img/species/14823.jpg",
 "/img/species/118240.jpg",
 "/img/species/344442.jpg",
 "/img/species/48473.jpg",
 "/img/species/792988.jpg",
 "/img/species/203866.jpg",
 "/img/species/984193.jpg",
 "/img/species/130378.jpg",
 "/img/species/58606.jpg",
 "/img/species/10470.jpg",
 "/img/species/58580.jpg",
 "/img/species/42051.jpg",
 "/img/species/1504198.jpg",
 "/img/species/522193.jpg",
 "/img/species/542186.jpg",
 "/img/species/18236.jpg",
 "/img/species/28378.jpg",
 "/img/species/58639.jpg",
 "/img/species/42223.jpg",
 "/img/species/18463.jpg",
 "/img/species/1651487.jpg",
 "/img/species/52119.jpg",
 "/img/species/14801.jpg"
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
    // Always ask the server whether the page changed (Dec 18 2026): GitHub Pages lets the phone keep a page for 10 minutes,
    // and an old page points to the old scripts, so an installed app showed no update ("nothing was updated").
    // 'no-cache' re-checks with the server each time (a tiny "not changed" answer when nothing is new).
    // redirect 'manual': a navigation may not be answered with a followed redirect, so the browser follows it itself.
    e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }).then(store).catch(function () {
      return caches.match(r, { ignoreSearch: true }).then(function (m) {
        return m || caches.match(BASE + '/learn/guardians/');
      });
    }));
    return;
  }
  e.respondWith(caches.match(r).then(function (m) { return m || fetch(r).then(store); }));
});
