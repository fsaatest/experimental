// Forest Guardians: a trail game inside friendsareas.ca. Demo, Dec 2026.
// Everything stays on the phone: progress and photos in IndexedDB, nothing is sent anywhere, no names, no GPS.
// Stops come from data/guardians.json; species facts, photos and month counts come from iNaturalist (data/species.json,
// made by tools/inat.py). Drawings are placeholders until an illustrator draws the real ones.
(function () {
  'use strict';
  var DATA = JSON.parse(document.getElementById('g-data').textContent);
  var STOPS = DATA.stops;
  var SPECIES = DATA.species || [];
  var view = document.getElementById('g-view');
  var app = document.getElementById('g-app');
  var BASE = (function () {           // '' on friendsareas.ca, '/experimental' on the GitHub preview
    var s = document.currentScript && document.currentScript.src;
    return s ? new URL(s).pathname.replace(/\/js\/guardians\.js$/, '') : '';
  })();
  var HOME = location.pathname;
  var PHONE = /Android|iPhone|iPod/i.test(navigator.userAgent);
  var STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var LESS_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var VERSION = app.getAttribute('data-version') || '';

  // ------------------------------------------------------------------ season (each Guardian looks different each season, and each season has its own stamps)
  var params = new URLSearchParams(location.search);
  var SEASONS = ['spring', 'summer', 'fall', 'winter'];
  function seasonOfMonth(m) { return m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'fall'; }
  var SEASON = SEASONS.indexOf(params.get('season')) >= 0 ? params.get('season') : seasonOfMonth(new Date().getMonth());
  var SEASON_MONTHS = { winter: [11, 0, 1], spring: [2, 3, 4], summer: [5, 6, 7], fall: [8, 9, 10] };
  var SEASON_NAME = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
  var SEASON_COLOUR = { spring: '#77b06d', summer: '#f2c14e', fall: '#d9822b', winter: '#7fa7c9' };
  app.classList.add('season-' + SEASON);

  // ------------------------------------------------------------------ storage: IndexedDB (localStorage only if IndexedDB is missing)
  var DB = null;
  function openDB() {
    return new Promise(function (res) {
      if (!window.indexedDB) return res(null);
      var r = indexedDB.open('fsaa-guardians', 1);
      r.onupgradeneeded = function () {
        r.result.createObjectStore('kv');
        r.result.createObjectStore('photos', { keyPath: 'id' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { res(null); };
    });
  }
  function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function os(name, mode) { return DB.transaction(name, mode).objectStore(name); }
  function getKV(k) { return DB ? req(os('kv', 'readonly').get(k)) : Promise.resolve(JSON.parse(localStorage.getItem('g-' + k) || 'null')); }
  function setKV(k, v) { if (DB) return req(os('kv', 'readwrite').put(v, k)); localStorage.setItem('g-' + k, JSON.stringify(v)); return Promise.resolve(); }
  function addPhoto(p) { return DB ? req(os('photos', 'readwrite').put(p)) : Promise.reject(new Error('no storage')); }
  function allPhotos() { return DB ? req(os('photos', 'readonly').getAll()) : Promise.resolve([]); }
  function delPhoto(id) { return DB ? req(os('photos', 'readwrite').delete(id)) : Promise.resolve(); }

  // ------------------------------------------------------------------ explorers: up to four kids on one phone, each picked by a picture (no names)
  var PETS = [
    { c: '#2f7d4f', i: 'leaf' }, { c: '#c2562b', i: 'paw' }, { c: '#5a4fcf', i: 'feather' },
    { c: '#c94a7c', i: 'flower' }, { c: '#8a5a2b', i: 'acorn' }, { c: '#1f7fa3', i: 'drop' }
  ];
  var MAX_EXPLORERS = 4;
  var store = { v: 2, cur: 0, explorers: [] };
  function newExplorer(pet) { return { pet: pet, found: {}, plays: {}, cards: {}, quiz: {}, visits: [] }; }
  function me() { return store.explorers[store.cur]; }
  function save() { return setKV('passport', store); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function migrate(p) {   // the first demo kept one passport: { found: { stop: date } }
    if (p && p.explorers && p.explorers.length) { store = p; if (store.cur >= store.explorers.length) store.cur = 0; return; }
    var x = newExplorer(0);
    if (p && p.found) Object.keys(p.found).forEach(function (id) {
      var d = p.found[id], s = seasonOfMonth(Number(String(d).slice(5, 7)) - 1);
      x.found[id] = {}; x.found[id][s] = d;
    });
    store = { v: 2, cur: 0, explorers: [x] };
  }

  // ------------------------------------------------------------------ progress and points (worked out from what each explorer did, never typed in)
  function stampsOf(x, id) { return x.found[id] || {}; }
  function foundNow(x, id) { return !!stampsOf(x, id)[SEASON]; }
  function foundCount() { var x = me(); return STOPS.filter(function (s) { return foundNow(x, s.id); }).length; }
  function nextStop() { var x = me(); return STOPS.filter(function (s) { return !foundNow(x, s.id); })[0] || null; }
  function stopById(id) { return STOPS.filter(function (s) { return s.id === id; })[0] || null; }
  function allStamps(x) { var n = 0; STOPS.forEach(function (s) { n += Object.keys(stampsOf(x, s.id)).length; }); return n; }
  var PTS = { stamp: 10, card: 3, quiz: 5, visit: 5 };
  function points(x) {
    return allStamps(x) * PTS.stamp + Object.keys(x.cards).length * PTS.card +
      Object.keys(x.quiz).filter(function (k) { return x.quiz[k]; }).length * PTS.quiz + x.visits.length * PTS.visit;
  }
  var LEVELS = [[0, 'Seed'], [40, 'Sprout'], [100, 'Sapling'], [200, 'Young tree'], [350, 'Tall tree'], [600, 'Forest Guardian']];
  function level(p) {
    var i = 0;
    while (i + 1 < LEVELS.length && p >= LEVELS[i + 1][0]) i++;
    var next = LEVELS[i + 1];
    return { n: i, name: LEVELS[i][1], pct: next ? Math.round(100 * (p - LEVELS[i][0]) / (next[0] - LEVELS[i][0])) : 100, next: next ? next[0] : null };
  }
  function logVisit(stopId) {     // one diary line per day: first time seen, and the Guardians found that day
    var x = me(), d = today(), v = x.visits.filter(function (a) { return a.d === d; })[0], isNew = !v;
    if (!v) { v = { d: d, t: nowTime(), stops: [] }; x.visits.push(v); }
    if (stopId && v.stops.indexOf(stopId) < 0) v.stops.push(stopId);
    return isNew;
  }

  // ------------------------------------------------------------------ passport code: this explorer's season stamps (5 Guardians x 4 seasons), with a check letter
  var CHK = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  function passportCode() {
    var bits = 0, x = me();
    STOPS.forEach(function (s, i) { SEASONS.forEach(function (se, j) { if (stampsOf(x, s.id)[se]) bits += Math.pow(2, i * 4 + j); }); });
    return 'FG-' + bits.toString(36).toUpperCase() + CHK[(bits * 7 + 3) % CHK.length];
  }
  function readCode(t) {
    var m = String(t).toUpperCase().replace(/\s/g, '').match(/^FG-?([0-9A-Z]+)([A-Z])$/);
    if (!m) return null;
    var bits = parseInt(m[1], 36);
    if (isNaN(bits) || CHK[(bits * 7 + 3) % CHK.length] !== m[2] || bits >= Math.pow(2, STOPS.length * 4)) return null;
    return bits;
  }

  // ------------------------------------------------------------------ species (iNaturalist)
  function speciesById(id) { id = Number(id); return SPECIES.filter(function (s) { return s.id === id; })[0] || null; }
  function total(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function bestSeason(sp) {
    var best = null, bv = -1, sum = total(sp.months);
    SEASONS.forEach(function (se) { var v = SEASON_MONTHS[se].reduce(function (a, m) { return a + sp.months[m]; }, 0); if (v > bv) { bv = v; best = se; } });
    var tie = SEASONS.filter(function (se) { return SEASON_MONTHS[se].reduce(function (a, m) { return a + sp.months[m]; }, 0) === bv; }).length > 1;
    return sum >= 3 && !tie ? best : null;
  }
  function spotOfMonth() {   // a different species each month: the one most reported around this month
    var m = new Date().getMonth(), best = null, bv = -1;
    SPECIES.forEach(function (s) {
      var v = s.months[m] * 3 + s.months[(m + 11) % 12] + s.months[(m + 1) % 12];
      if (v > bv || (v === bv && best && total(s.months) > total(best.months))) { bv = v; best = s; }
    });
    return best;
  }
  function seeded(arr, seed) {   // the same shuffle all day, a new one tomorrow
    var a = arr.slice(), h = 0;
    for (var i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
    for (var j = a.length - 1; j > 0; j--) { h = (h * 1103515245 + 12345) | 0; var k = Math.abs(h) % (j + 1); var t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }
  var GROUPS = { bird: 'Bird', plant: 'Plant', mammal: 'Mammal', insect: 'Insect', fungus: 'Fungus or lichen', spider: 'Spider or mite',
    reptile: 'Reptile', fish: 'Fish', slime: 'Slime mould', amphibian: 'Amphibian', other: 'Other' };

  // ------------------------------------------------------------------ the Guardians (placeholder drawings, animated with CSS)
  // Plants are drawn for the season: Saskatoon flowers in spring, berries in summer, orange leaves in fall, snow in winter;
  // the wild rose blooms in spring and summer and shows its rose hip in fall and winter (FSAA's "The home of the wild rose").
  var FEET = '<path d="M92 196v14M80 210h24M122 196v14M110 210h24" stroke="#4b3b2f" stroke-width="5" stroke-linecap="round" fill="none"/>';
  function eyes(x1, x2, y, r) {   // big friendly eyes that blink
    return '<circle cx="' + x1 + '" cy="' + y + '" r="' + r + '" fill="#fff"/><circle cx="' + x2 + '" cy="' + y + '" r="' + r + '" fill="#fff"/>' +
      '<g class="gd-eye"><circle cx="' + (x1 + 1) + '" cy="' + (y + 1) + '" r="' + r * .55 + '" fill="#1d1d1f"/><circle cx="' + (x2 + 1) + '" cy="' + (y + 1) + '" r="' + r * .55 + '" fill="#1d1d1f"/>' +
      '<circle cx="' + (x1 + 3) + '" cy="' + (y - 2) + '" r="' + r * .2 + '" fill="#fff"/><circle cx="' + (x2 + 3) + '" cy="' + (y - 2) + '" r="' + r * .2 + '" fill="#fff"/></g>';
  }
  function cluster(x, y, fill) {   // three berries or three blossoms
    return [[0, 0], [12, 4], [5, 13]].map(function (d) {
      var cx = x + d[0], cy = y + d[1];
      return fill ? '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="' + fill + '"/><circle cx="' + (cx - 2) + '" cy="' + (cy - 2.5) + '" r="2" fill="#fff" opacity=".7"/>'
        : '<g fill="#fff">' + [0, 72, 144, 216, 288].map(function (a) { return '<circle cx="' + cx + '" cy="' + (cy - 5) + '" r="3.6" transform="rotate(' + a + ' ' + cx + ' ' + cy + ')"/>'; }).join('') +
          '</g><circle cx="' + cx + '" cy="' + cy + '" r="2.4" fill="#f2c14e"/>';
    }).join('');
  }
  var ART = {
    chickadee: function () {
      return '<path class="gd-tail" d="M64 150 22 180l9 9 42-26Z" fill="#6e7b83"/>' +
        '<g class="gd-body"><ellipse cx="102" cy="142" rx="60" ry="54" fill="#8d999f"/>' +
        '<ellipse cx="112" cy="154" rx="46" ry="42" fill="#f3ead9"/>' +
        '<ellipse cx="126" cy="166" rx="24" ry="22" fill="#e6c79c" opacity=".85"/></g>' +
        '<g class="gd-wing"><path d="M58 118c-18 32 2 68 42 62-18-18-26-40-42-62Z" fill="#5f6b72"/><path d="M68 140l24 32" stroke="#e9eef0" stroke-width="3"/></g>' + FEET +
        '<g class="gd-head"><circle cx="114" cy="84" r="44" fill="#fbfaf6"/>' +
        '<path d="M71 84c-2-32 22-46 44-46 26 0 44 18 43 44-18-8-58-12-87 2Z" fill="#1d1d1f"/>' +
        '<path d="M116 104c14 0 30 8 32 24-14 6-32 0-42-14Z" fill="#1d1d1f"/>' +
        '<g class="gd-eye"><circle cx="134" cy="78" r="7.5" fill="#000"/><circle cx="136.5" cy="75" r="2.6" fill="#fff"/></g>' +
        '<path d="M156 86l20 5-20 6Z" fill="#2b2b2b"/></g>';
    },
    woodpecker: function () {
      return '<rect x="176" y="0" width="40" height="220" fill="#7b5a3c"/><path d="M184 20v40M192 90v50M183 160v40" stroke="#5e4329" stroke-width="3"/>' +
        '<circle cx="181" cy="118" r="4" fill="#4a3320"/><circle cx="181" cy="132" r="3" fill="#4a3320"/>' +
        '<path d="M72 160 50 210h17l22-46Z" fill="#1b1b1b"/>' +
        '<g class="gd-body"><ellipse cx="102" cy="140" rx="46" ry="60" fill="#fafafa"/></g>' +
        '<g class="gd-wing"><path d="M62 100c-15 40-7 82 26 92 10-30 6-72-26-92Z" fill="#1b1b1b"/>' +
        '<circle cx="71" cy="130" r="4" fill="#fff"/><circle cx="78" cy="152" r="4" fill="#fff"/><circle cx="74" cy="172" r="4" fill="#fff"/></g>' + FEET +
        '<g class="gd-head"><circle cx="110" cy="72" r="37" fill="#fafafa"/>' +
        '<path d="M74 66c2-22 24-32 42-30 16 2 26 14 28 26-24-6-48-4-70 4Z" fill="#1b1b1b"/>' +
        '<path d="M74 66c-2-10 4-18 12-20 0 10-4 16-12 20Z" fill="#d62f2f"/>' +
        '<path d="M80 80c20-6 40-4 60 2v7c-20-4-40-4-60 1Z" fill="#1b1b1b"/>' +
        '<g class="gd-eye"><circle cx="126" cy="68" r="6.5" fill="#000"/><circle cx="128" cy="66" r="2.2" fill="#fff"/></g>' +
        '<path d="M144 72l26 4-26 6Z" fill="#3a3a3a"/></g>' +
        '<g class="gd-chips" fill="#c9a06b"><rect x="168" y="66" width="6" height="4"/><rect x="170" y="80" width="5" height="3"/><rect x="166" y="74" width="4" height="4"/></g>';
    },
    saskatoon: function (season) {
      var leaf = season === 'fall' ? '#e0a032' : '#5b9650', dark = season === 'fall' ? '#c0602a' : '#3f7a3c';
      var bush = season === 'winter'
        ? '<path d="M100 200V40M100 120 50 60M100 110l52-56M100 150 34 110M100 150l66-40" stroke="#6b4a2e" stroke-width="5" stroke-linecap="round" fill="none"/>' +
          '<path d="M30 150c-8-40 20-74 70-76 50 2 78 36 70 76-20 10-120 10-140 0Z" fill="#f7fafc" stroke="#cfdbe2" stroke-width="3"/>'
        : [[100, 112, 74, 62], [50, 110, 32, 32], [150, 110, 32, 32], [100, 60, 36, 36], [66, 74, 30, 30], [134, 74, 30, 30], [68, 146, 30, 28], [132, 146, 30, 28]]
          .map(function (e) { return '<ellipse cx="' + e[0] + '" cy="' + e[1] + '" rx="' + e[2] + '" ry="' + e[3] + '" fill="' + leaf + '"/>'; }).join('');
      var flutter = season === 'winter' ? '' : [[36, 100, -30], [164, 100, 30], [60, 50, -50], [140, 48, 50], [100, 30, 0]].map(function (l) {
        return '<g class="gd-lf"><ellipse cx="' + l[0] + '" cy="' + l[1] + '" rx="13" ry="8" fill="' + dark + '" transform="rotate(' + l[2] + ' ' + l[0] + ' ' + l[1] + ')"/></g>';
      }).join('');
      var extra = season === 'summer' ? '<g class="gd-berries">' + cluster(52, 82, '#3b2a63') + cluster(136, 84, '#3b2a63') + cluster(58, 148, '#4a3478') + cluster(128, 150, '#3b2a63') + '</g>'
        : season === 'spring' ? '<g class="gd-berries">' + cluster(52, 82) + cluster(136, 84) + cluster(58, 148) + cluster(128, 150) + '</g>' : '';
      return '<path d="M100 212c-2-30-20-50-40-62M100 212c2-34 22-56 44-70M100 212v-60" stroke="#6b4a2e" stroke-width="8" stroke-linecap="round" fill="none"/>' +
        '<g class="gd-body">' + bush + flutter + extra + '</g>' +
        '<g class="gd-head">' + eyes(84, 116, 106, 12) + '<path d="M86 128q14 14 28 0" stroke="#24341f" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
        '<circle cx="70" cy="124" r="7" fill="#f08a8a" opacity=".55"/><circle cx="130" cy="124" r="7" fill="#f08a8a" opacity=".55"/></g>';
    },
    rose: function (season) {
      var bloom = season === 'spring' || season === 'summer';
      var leaves = season === 'winter' ? '' :
        '<g class="gd-lf"><path d="M100 172 64 154" stroke="#3f6b3a" stroke-width="4"/><ellipse cx="62" cy="152" rx="13" ry="8" fill="#4f8a4a"/><ellipse cx="78" cy="148" rx="10" ry="6" fill="#4f8a4a" transform="rotate(-40 78 148)"/><ellipse cx="76" cy="166" rx="10" ry="6" fill="#4f8a4a" transform="rotate(30 76 166)"/></g>' +
        '<g class="gd-lf"><path d="M101 148 138 132" stroke="#3f6b3a" stroke-width="4"/><ellipse cx="140" cy="130" rx="13" ry="8" fill="#4f8a4a"/><ellipse cx="124" cy="126" rx="10" ry="6" fill="#4f8a4a" transform="rotate(40 124 126)"/><ellipse cx="126" cy="144" rx="10" ry="6" fill="#4f8a4a" transform="rotate(-30 126 144)"/></g>';
      var head = bloom
        ? '<g class="gd-petals">' + [0, 72, 144, 216, 288].map(function (a) {
            return '<ellipse cx="100" cy="50" rx="25" ry="30" fill="#f4a9c4" stroke="#e07ba3" stroke-width="2" transform="rotate(' + a + ' 100 82)"/>';
          }).join('') + '</g><circle cx="100" cy="82" r="26" fill="#f7d14c"/>' + eyes(91, 109, 78, 6) +
          '<path d="M92 91q8 7 16 0" stroke="#7a4a12" stroke-width="3" fill="none" stroke-linecap="round"/>'
        : '<path d="M86 50l6 10 8-14 8 14 6-10-2 16H88Z" fill="#5d4a2a"/><ellipse cx="100" cy="88" rx="32" ry="38" fill="#d0391f"/>' +
          '<ellipse cx="88" cy="72" rx="7" ry="11" fill="#fff" opacity=".25"/>' + eyes(89, 111, 84, 8) +
          '<path d="M90 102q10 9 20 0" stroke="#5a1408" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
          (season === 'winter' ? '<path d="M78 58c6-12 38-12 44 0-10 6-34 6-44 0Z" fill="#fff"/>' : '');
      return '<path d="M100 212c-6-30 8-56 0-100" stroke="#3f6b3a" stroke-width="8" fill="none" stroke-linecap="round"/>' +
        '<path d="M97 194l-10-4 9-5ZM104 170l10-3-8-6ZM97 136l-10-3 9-6Z" fill="#8a3a45"/>' + leaves +
        '<g class="gd-head">' + head + '</g>';
    },
    squirrel: function () {
      return '<path class="gd-tail" d="M74 196C18 186 14 112 44 80c24-26 54-12 46 16-8 24-28 36-12 66Z" fill="#b5542a" stroke="#d9864f" stroke-width="6"/>' +
        '<g class="gd-body"><ellipse cx="112" cy="152" rx="42" ry="52" fill="#b85a2e"/>' +
        '<ellipse cx="124" cy="162" rx="22" ry="36" fill="#f4e6cf"/></g>' + FEET +
        '<g class="gd-head"><path d="M108 70l4-28 14 22Z" fill="#a24a22"/><path d="M134 64l10-26 6 28Z" fill="#a24a22"/>' +
        '<circle cx="128" cy="94" r="33" fill="#b85a2e"/>' +
        '<circle cx="138" cy="88" r="10" fill="#fff"/>' +
        '<g class="gd-eye"><circle cx="139" cy="88" r="6.5" fill="#000"/><circle cx="141" cy="86" r="2.2" fill="#fff"/></g>' +
        '<circle cx="159" cy="102" r="4.5" fill="#3a2a22"/></g>' +
        '<g class="gd-cone"><ellipse cx="148" cy="134" rx="11" ry="17" fill="#7a5230"/>' +
        '<path d="M138 126h20M137 134h22M139 142h18" stroke="#5b3a1e" stroke-width="2"/>' +
        '<ellipse cx="136" cy="138" rx="7" ry="5" fill="#a24a22"/><ellipse cx="160" cy="138" rx="7" ry="5" fill="#a24a22"/></g>';
    }
  };
  function guardianSVG(id, cls) {
    return '<svg class="gd gd-' + id + ' ' + (cls || '') + '" viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc((stopById(id) || {}).name || id) + '"><g class="gd-bob">' + (ART[id] ? ART[id](SEASON) : '') + '</g></svg>';
  }

  // ------------------------------------------------------------------ small helpers
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var ICON = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    // the six levels as a growing plant (no words, so "3" reads as points, not "3 seeds")
    lv0: '<ellipse cx="12" cy="15" rx="4" ry="5"/><path d="M12 10c0-2 1-3 2-4"/>',
    lv1: '<path d="M12 21v-8M8 21h8"/><path d="M12 13c-4 0-6-2-6-5 3 0 6 1 6 5zM12 11c0-3 2-5 6-5 0 3-2 5-6 5z"/>',
    lv2: '<path d="M12 21V9M8 21h8"/><path d="M12 9c-3-1-5-3-5-6 3 0 5 2 5 6zM12 9c3-1 5-3 5-6-3 0-5 2-5 6zM12 15c-3 0-5-2-5-4 3 0 5 1 5 4zM12 15c3 0 5-2 5-4-3 0-5 1-5 4z"/>',
    lv3: '<path d="M12 21v-6M8 21h8"/><circle cx="12" cy="10" r="5"/>',
    lv4: '<path d="M12 21v-4M8 21h8"/><path d="M12 2l5 7h-3l4 5h-3l3 3H6l3-3H6l4-5H7z"/>',
    lv5: '<path d="M7 21v-3M17 21v-3M3 21h18"/><path d="M7 4l4 6H3zM7 9l4 6H3zM17 4l4 6h-8zM17 9l4 6h-8z"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h3v3H8zM13 9h3v3h-3zM8 13h3v3H8zM14 14h2v2h-2z"/>',
    keys: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h1M11 10h1M15 10h1M8 14h8"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 8h6"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    selfie: '<circle cx="12" cy="9" r="4"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
    card: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17h8"/>',
    cards: '<rect x="7" y="3" width="13" height="17" rx="2"/><path d="M4 6v13a2 2 0 0 0 2 2h10"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
    diary: '<path d="M4 4h12l4 4v12H4z"/><path d="M8 11h8M8 15h5M15 4v4h4"/>',
    map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    next: '<path d="M5 12h13M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H6M11 6l-6 6 6 6"/>',
    check: '<path d="M5 13l4 4 10-10"/>',
    cross: '<path d="M6 6l12 12M18 6 6 18"/>',
    ear: '<path d="M8 9a5 5 0 0 1 10 0c0 4-4 5-4 9a3 3 0 0 1-5 1"/><path d="M11 10a2 2 0 0 1 4 0"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    bottle: '<path d="M10 3h4v4l2 3v11H8V10l2-3z"/><path d="M8 14h8"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    facebook: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>',
    youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9l5 3-5 3z"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 0 0-4V4H3z" transform="translate(0 2)"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    leaf: '<path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l9-9"/>',
    paw: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="9" r="2"/><path d="M8 17c0-3 2-5 4-5s4 2 4 5-2 3-4 3-4 0-4-3z"/>',
    feather: '<path d="M20 4C10 4 5 10 5 19M5 19c7 0 12-4 14-10M9 15h5"/>',
    flower: '<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5C9 3 15 3 12 9.5M14.5 12c6.5-3 6.5 3 0 0M12 14.5c3 6.5-3 6.5 0 0M9.5 12c-6.5 3-6.5-3 0 0"/>',
    acorn: '<path d="M6 10h12c0 6-3 10-6 10s-6-4-6-10zM5 10c0-3 3-5 7-5s7 2 7 5M12 5V3"/>',
    drop: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>',
    bird: '<path d="M4 14c3 0 5-2 6-5a4 4 0 0 1 8 0l3 1-3 1c0 5-4 8-9 8H4l3-3"/><circle cx="14" cy="8" r=".6"/>',
    plant: '<path d="M12 21V10M12 13c-4 0-7-3-7-7 4 0 7 3 7 7zM12 10c0-4 3-7 7-7 0 4-3 7-7 7z"/>',
    mammal: '<path d="M5 5l2 5M19 5l-2 5"/><path d="M7 10a5 5 0 0 1 10 0v3a5 5 0 0 1-10 0z"/><path d="M10 13h.01M14 13h.01M11 16h2"/>',
    insect: '<ellipse cx="12" cy="14" rx="4" ry="6"/><circle cx="12" cy="6" r="2"/><path d="M8 11 4 9M8 15l-4 1M16 11l4-2M16 15l4 1M11 4 9 2M13 4l2-2"/>',
    fungus: '<path d="M4 11a8 6 0 0 1 16 0z"/><path d="M10 11v7a2 2 0 0 0 4 0v-7"/>',
    spider: '<circle cx="12" cy="13" r="3"/><circle cx="12" cy="8" r="2"/><path d="M9 12 4 9M9 14l-5 2M9 15l-3 5M15 12l5-3M15 14l5 2M15 15l3 5"/>',
    reptile: '<path d="M3 16c3-4 6 2 9-2s6-6 9-2"/><path d="M19 12l2-1"/>',
    fish: '<path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0zM18 12l3-3v6z"/>',
    slime: '<path d="M5 16c0-5 3-9 7-9s7 4 7 9c0 3-3 4-7 4s-7-1-7-4z"/><path d="M9 13h.01M15 13h.01"/>',
    amphibian: '<circle cx="12" cy="13" r="6"/><circle cx="9" cy="8" r="2"/><circle cx="15" cy="8" r="2"/>',
    other: '<circle cx="12" cy="12" r="8"/>',
    spring: '<path d="M12 21V11M12 11c-3 0-5-2-5-5 3 0 5 2 5 5zM12 11c0-3 2-5 5-5 0 3-2 5-5 5z"/>',
    summer: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    fall: '<path d="M12 3c4 3 7 6 7 10a7 7 0 0 1-14 0c0-4 3-7 7-10zM12 8v13"/>',
    winter: '<path d="M12 2v20M3.5 7l17 10M3.5 17l17-10M9 4l3 2 3-2M9 20l3-2 3 2"/>'
  };
  function icon(n) { return '<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">' + (ICON[n] || ICON.other) + '</svg>'; }
  function btn(cls, ic, label, attrs) { return '<button type="button" class="g-btn ' + cls + '" ' + (attrs || '') + '>' + icon(ic) + '<span>' + label + '</span></button>'; }
  function tile(ic, label, attrs, badge) {
    return '<button type="button" class="g-tile" ' + attrs + '>' + icon(ic) + '<span>' + label + '</span>' + (badge ? '<b class="g-badge-n">' + badge + '</b>' : '') + '</button>';
  }
  function petBadge(x, cls) {
    var p = PETS[x.pet] || PETS[0];
    return '<span class="g-pet ' + (cls || '') + '" style="--pet:' + p.c + '">' + icon(p.i) + '</span>';
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'g-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2200);
    setTimeout(function () { t.remove(); }, 2800);
  }
  function plus(n) {   // a "+10" that floats up
    if (!n) return;
    var t = document.createElement('div');
    t.className = 'g-plus'; t.textContent = '+' + n; t.setAttribute('aria-hidden', 'true');
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1600);
  }
  function leaves(el, n) {
    if (LESS_MOTION || !el) return;
    for (var i = 0; i < (n || 18); i++) {
      var l = document.createElement('i');
      l.className = 'g-leaf';
      l.style.left = (10 + Math.random() * 80) + '%';
      l.style.animationDelay = (Math.random() * .5) + 's';
      l.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
      l.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      l.style.background = ['#437d4c', '#a1c1a5', '#f2c14e', '#29503d'][i % 4];
      el.appendChild(l);
    }
  }
  function hopOnTap(root) {
    root.querySelectorAll('.gd').forEach(function (g) {
      g.addEventListener('click', function () { g.classList.remove('hop'); void g.getBoundingClientRect(); g.classList.add('hop'); });
    });
  }
  var CURRENT = null;   // the stop whose challenge is on screen
  function go(name, arg, push) {
    CURRENT = null;
    if (name !== 'quizq') leaveQuiz();
    if (push !== false) history.pushState({ v: name, a: arg }, '', HOME);
    stopCamera();
    window.scrollTo(0, 0);
    (VIEWS[name] || VIEWS.home)(arg);
  }
  window.addEventListener('popstate', function (e) {
    var s = e.state || { v: 'home' };
    if (s.v !== 'quizq') leaveQuiz();
    stopCamera();
    CURRENT = null;
    (VIEWS[s.v] || VIEWS.home)(s.a);
  });

  // ------------------------------------------------------------------ views
  var VIEWS = {};

  function explorerBar() {
    var x = me(), p = points(x), lv = level(p);
    var pets = store.explorers.map(function (e, i) {
      return '<button type="button" class="g-petbtn' + (i === store.cur ? ' on' : '') + '" data-pet="' + i + '" aria-label="Explorer ' + (i + 1) + '">' + petBadge(e) + '</button>';
    }).join('') + (store.explorers.length < MAX_EXPLORERS ? '<button type="button" class="g-petbtn add" data-go="addpet" aria-label="Add an explorer">' + icon('plus') + '</button>' : '');
    return '<section class="g-me"><div class="g-pets">' + pets + '</div>' +
      '<div class="g-score"><span class="g-pts">' + icon('star') + '<b>' + p + '</b></span>' +
      '<span class="g-level" role="img" aria-label="Level: ' + lv.name + (lv.next !== null ? ', ' + (lv.next - p) + ' points to the next level' : '') + '">' +
      '<span class="g-lv now">' + icon('lv' + lv.n) + '</span><span class="g-bar"><i style="width:' + lv.pct + '%"></i></span>' +
      (lv.next !== null ? '<span class="g-lv next">' + icon('lv' + (lv.n + 1)) + '</span>' : '') + '</span></div></section>';
  }

  VIEWS.home = function () {
    var x = me(), n = foundCount(), next = nextStop();
    var slots = STOPS.map(function (s) {
      var st = stampsOf(x, s.id), f = !!st[SEASON];
      var marks = SEASONS.map(function (se) { return '<i class="' + (st[se] ? 'on ' : '') + 's-' + se + '" title="' + SEASON_NAME[se] + '"></i>'; }).join('');
      return '<li class="g-slot' + (f ? ' found' : '') + '">' + guardianSVG(s.id) +
        '<span class="g-slot-name">' + (f ? esc(s.name) : '?') + '</span><span class="g-seasons" aria-label="Seasons found">' + marks + '</span>' +
        (f ? '<span class="g-tick">' + icon('check') + '</span>' : '') + '</li>';
    }).join('');
    var dots = STOPS.map(function (s) { return '<i class="' + (foundNow(x, s.id) ? 'on' : '') + '"></i>'; }).join('');
    var clue;
    if (!next) clue = '<div class="g-card g-done">' + icon('star') + '<p><strong>You found every ' + SEASON_NAME[SEASON].toLowerCase() + ' Guardian!</strong> Come back next season: they will look different.</p>' +
      btn('sun big', 'print', 'My certificate', 'data-go="certificate"') + '</div>';
    else if (n === 0) clue = '<div class="g-card g-clue"><p class="g-eyebrow">Start here</p><p>' + esc(next.where) + '</p></div>';
    else {
      var prev = STOPS[STOPS.indexOf(next) - 1];
      clue = '<div class="g-card g-clue"><p class="g-eyebrow">Next clue</p><p>' + esc((prev && prev.clue) || next.where) + '</p></div>';
    }
    var spot = spotOfMonth(), unseen = SPECIES.filter(function (s) { return !x.cards[s.id]; }).length;
    var demo = DATA.draft ? '<details class="g-demo"><summary>Demo: pretend I\'m at a sign</summary><div class="g-row">' +
      STOPS.map(function (s) { return '<button type="button" class="g-chip" data-stop="' + s.id + '">' + esc(s.name) + ' (' + s.code + ')</button>'; }).join('') +
      '</div><p class="g-small">On the trail, each sign has a QR code and a short code. Add <code>?season=summer</code> to the address to see another season.</p></details>' : '';
    view.innerHTML = explorerBar() +
      '<section class="g-passport"><h2>' + icon(SEASON) + ' ' + SEASON_NAME[SEASON] + ' passport</h2><div class="g-dots" aria-label="' + n + ' of ' + STOPS.length + ' found">' + dots + '</div>' +
      '<ul class="g-slots">' + slots + '</ul></section>' + clue +
      '<div class="g-actions">' + (next ? btn('big', 'scan', 'Scan a sign', 'data-go="scan"') : '') +
      btn('light', 'keys', 'Type the sign code', 'data-go="type"') + '</div>' +
      '<div class="g-tiles">' + tile('cards', 'Nature cards', 'data-go="cards"', unseen || '') + (me().qnow && Date.now() - (me().qnow.t || 0) < QUIZ_KEEP ? tile('quiz', 'Finish my quiz', 'data-go="quizback"', (me().qnow.i + 1) + '/' + me().qnow.qs.length) : tile('quiz', 'Quiz', 'data-go="quiz"')) +
      tile('diary', 'My visits', 'data-go="diary"', x.visits.length || '') + tile('camera', 'Memory Book', 'data-go="memory"') + '</div>' +
      (spot ? '<button type="button" class="g-spot" data-card="' + spot.id + '"><img src="' + BASE + spot.photo + '" alt="" loading="lazy">' +
        '<span><span class="g-eyebrow">Spot of the month</span><strong>' + esc(spot.name) + '</strong><span class="g-small">' + icon(spot.group) + ' ' + GROUPS[spot.group] + '</span></span></button>' : '') +
      '<aside class="g-sarcan">' + icon('bottle') + '<p>Donate your recycling: SARCAN Drop &amp; Go code <strong>' + esc(DATA.sarcan) + '</strong></p>' +
      btn('light small', 'copy', 'Copy', 'data-copy="' + esc(DATA.sarcan) + '"') + '</aside>' +
      (canInstall() ? '<div class="g-card g-install">' + icon('phone') + '<p><strong>Add Forest Guardians to your phone.</strong> It works on the trail with no signal, and your passport is kept safe.</p>' +
        btn('small', 'phone', 'Add', 'data-install') + '</div>' : '') +
      '<div class="g-actions">' + btn('light small', 'lock', 'Grown-ups', 'data-go="grownups"') + '</div>' + demo;
    hopOnTap(view);
  };
  function canInstall() { return !STANDALONE && !!window.FSAAInstall && (window.FSAAPhone || PHONE); }

  VIEWS.addpet = function () {
    var used = store.explorers.map(function (e) { return e.pet; });
    view.innerHTML = '<h2 class="g-title">' + icon('plus') + ' Pick your explorer</h2>' +
      '<div class="g-petpick">' + PETS.map(function (p, i) {
        return '<button type="button" class="g-petbtn big" data-newpet="' + i + '"' + (used.indexOf(i) >= 0 ? ' disabled' : '') + ' aria-label="Explorer picture ' + (i + 1) + '">' +
          petBadge({ pet: i }) + '</button>';
      }).join('') + '</div><p class="g-small g-center">Each explorer gets their own passport, cards and points on this phone. No names needed.</p>' +
      '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="home"') + '</div>';
  };

  VIEWS.stop = function (id) {
    var s = stopById(id);
    if (!s) return VIEWS.home();
    var already = foundNow(me(), s.id);
    var installFirst = canInstall() && foundCount() === 0;
    view.innerHTML = explorerBar() +
      '<section class="g-stage" id="g-stage"><div class="g-snow" aria-hidden="true"></div>' + guardianSVG(s.id, 'g-pop') + '</section>' +
      '<h2 class="g-title">' + esc(s.name) + '</h2>' +
      (already ? '<p class="g-note">' + icon('check') + ' Already in your ' + SEASON_NAME[SEASON].toLowerCase() + ' passport</p>' : '') +
      '<div class="g-actions">' + btn('big', 'next', 'Play', 'data-go="challenge" data-arg="' + s.id + '"') +
      btn('light', 'card', 'My nature card', 'data-card="' + s.taxon + '"') +
      btn('light', 'camera', 'See me in the forest', 'data-cam="world" data-arg="' + s.id + '"') + '</div>' +
      (installFirst ? '<div class="g-card g-install">' + icon('phone') + '<p><strong>Add me to your phone first,</strong> so your passport is kept.</p>' +
        btn('light small', 'phone', 'How', 'data-install') + '</div>' : '');
    hopOnTap(view);
  };

  function challengeFor(s) {   // a different challenge each time this explorer comes back to the stop
    var list = s.challenges || [s.challenge];
    return list[(me().plays[s.id] || 0) % list.length];
  }
  VIEWS.challenge = function (id) {
    var s = stopById(id), c = challengeFor(s), body = '';
    if (c.type === 'listen' || c.type === 'watch') {
      body = '<div class="g-timer" id="g-timer"><button type="button" class="g-ring" id="g-ring">' + icon(c.type === 'watch' ? 'eye' : 'ear') + '<span id="g-secs">' + c.seconds + '</span></button></div>' +
        '<div class="g-numbers" id="g-nums" hidden>' + nums(0, 10) + '</div>';
    } else if (c.type === 'count') {
      body = '<div class="g-numbers">' + nums(1, c.max || 10) + '</div>';
    } else {
      body = '<div class="g-actions">' + btn('big', 'check', 'Found it!', 'data-done') + '</div>';
    }
    view.innerHTML = '<section class="g-stage small">' + guardianSVG(s.id) + '</section>' +
      '<p class="g-ask">' + esc(c.text) + '</p>' + body;
    function nums(a, b) { var h = ''; for (var i = a; i <= b; i++) h += '<button type="button" class="g-num" data-done>' + i + '</button>'; return h; }
    var ring = document.getElementById('g-ring');
    if (ring) ring.addEventListener('click', function () {
      if (ring.classList.contains('run')) return;
      ring.classList.add('run');
      ring.style.setProperty('--secs', c.seconds + 's');
      var left = c.seconds, secs = document.getElementById('g-secs');
      var t = setInterval(function () {
        left--; secs.textContent = left;
        if (left <= 0) { clearInterval(t); ring.classList.add('over'); document.getElementById('g-nums').hidden = false; }
      }, 1000);
    });
    hopOnTap(view);
    CURRENT = s;
  };

  function stamp(s) {
    var x = me(), first = !foundNow(x, s.id), got = 0;
    if (first) { x.found[s.id] = x.found[s.id] || {}; x.found[s.id][SEASON] = today(); got += PTS.stamp; }
    x.plays[s.id] = (x.plays[s.id] || 0) + 1;
    if (logVisit(s.id)) got += PTS.visit;
    save();
    if (first && navigator.storage && navigator.storage.persist) navigator.storage.persist();
    history.replaceState({ v: 'stamped', a: s.id }, '', HOME);
    VIEWS.stamped(s.id);
    plus(got);
  }

  VIEWS.stamped = function (id) {
    var s = stopById(id), next = nextStop();
    view.innerHTML =
      '<section class="g-stage stamped" id="g-stage"><div class="g-stamp">' + guardianSVG(s.id) + '<span>' + SEASON_NAME[SEASON] + ' stamp!</span></div></section>' +
      '<h2 class="g-title">' + esc(s.name) + ' joined your passport</h2>' +
      '<div class="g-actions">' +
      btn('', 'card', 'My nature card + quiz', 'data-card="' + s.taxon + '"') +
      btn('light', 'selfie', 'Photo with me', 'data-cam="selfie" data-arg="' + s.id + '"') +
      btn('big', 'next', next ? 'Next clue' : 'My passport', 'data-go="home"') + '</div>';
    leaves(document.getElementById('g-stage'));
    hopOnTap(view);
  };

  VIEWS.type = function () {
    view.innerHTML = '<h2 class="g-title">' + icon('keys') + ' Type the code on the sign</h2>' +
      '<form class="g-form" id="g-form"><input id="g-in" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Sign code" placeholder="ABC">' +
      '<button class="g-btn big" type="submit">' + icon('next') + '<span>Go</span></button></form><p class="g-small" id="g-err" role="alert"></p>';
    var input = document.getElementById('g-in');
    input.focus();
    document.getElementById('g-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var id = stopFromText(input.value);
      if (id) arrive(id); else document.getElementById('g-err').textContent = 'That code isn\'t on a sign. Try again!';
    });
  };
  function arrive(id) {   // the explorer is at a sign: it goes in today's diary
    if (logVisit()) { save(); plus(PTS.visit); } else save();
    go('stop', id);
  }

  VIEWS.code = function () {
    view.innerHTML = '<h2 class="g-title">' + icon('key') + ' Passport code</h2>' + '<p class="g-center">' + petBadge(me(), 'big') + '</p>' +
      '<p>Take a screenshot of this code. It brings this explorer\'s stamps back on any phone. It only says which Guardians were found in which season.</p>' +
      '<p class="g-code">' + passportCode() + '</p>' +
      '<h3>Got a code from before?</h3><form class="g-form" id="g-form"><input id="g-in" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Passport code" placeholder="FG-…">' +
      '<button class="g-btn" type="submit">' + icon('check') + '<span>Bring it back</span></button></form><p class="g-small" id="g-err" role="alert"></p>' +
      '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="grownups"') + '</div>';
    document.getElementById('g-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var bits = readCode(document.getElementById('g-in').value);
      if (bits === null) { document.getElementById('g-err').textContent = 'That code doesn\'t look right. Check the letters and try again.'; return; }
      var x = me(), d = today();
      STOPS.forEach(function (s, i) {
        SEASONS.forEach(function (se, j) {
          if (Math.floor(bits / Math.pow(2, i * 4 + j)) % 2) { x.found[s.id] = x.found[s.id] || {}; if (!x.found[s.id][se]) x.found[s.id][se] = d; }
        });
      });
      save().then(function () { toast('Passport restored'); go('home'); });
    });
  };

  // ------------------------------------------------------------------ nature cards: swipe right "seen it", left "not yet" (facts and photos from iNaturalist)
  var skipped = [];   // "not yet" cards go to the back of today's pile
  function deck() {
    var x = me();
    var left = seeded(SPECIES, today() + store.cur).filter(function (s) { return !x.cards[s.id]; });
    return left.filter(function (s) { return skipped.indexOf(s.id) < 0; }).concat(left.filter(function (s) { return skipped.indexOf(s.id) >= 0; }));
  }
  function monthBars(sp) {
    var max = Math.max.apply(null, sp.months) || 1, m = new Date().getMonth();
    return '<div class="g-months" aria-label="Sightings by month">' + sp.months.map(function (v, i) {
      return '<span class="' + (i === m ? 'now' : '') + '"><i style="height:' + Math.round(8 + 92 * v / max) + '%"></i><b>' + 'JFMAMJJASOND'[i] + '</b></span>';
    }).join('') + '</div>';
  }
  function credit(sp) {
    return '<p class="g-credit">Photo: ' + esc(sp.credit) + ' via <a href="' + sp.inat + '" target="_blank" rel="noopener">iNaturalist</a>. ' +
      'Text: <a href="' + esc(sp.wiki) + '" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA), as shown on iNaturalist.</p>';
  }
  function cardFace(sp, under) {
    return '<article class="g-fc g-g-' + sp.group + '"' + (under ? ' aria-hidden="true"' : ' id="g-fc"') + ' data-id="' + sp.id + '">' +
      '<div class="g-fc-photo"><img src="' + BASE + sp.photo + '" alt="' + esc(sp.name) + '" draggable="false"></div>' +
      '<span class="g-stampmark yes">Seen it!</span><span class="g-stampmark no">Not yet</span>' +
      '<div class="g-fc-body"><p class="g-fc-group">' + icon(sp.group) + ' ' + GROUPS[sp.group] + '</p><h3>' + esc(sp.name) + '</h3>' +
      '<p class="g-fc-sci">' + esc(sp.sci) + '</p>' +
      (sp.fun[0] ? '<p class="g-bubble">' + esc(sp.fun[0]) + '</p>' : '<p class="g-bubble">' + esc(sp.intro) + '</p>') + '</div></article>';
  }
  VIEWS.cards = function () {
    var x = me(), d = deck(), got = Object.keys(x.cards).length;
    var top = d[0];
    view.innerHTML = '<h2 class="g-title">' + icon('cards') + ' Nature cards</h2>' +
      '<p class="g-center g-small">Living things people spot most in the afforestation areas (from iNaturalist). Swipe right if you have seen one, left if not yet. Tap a card to read it.</p>' +
      '<div class="g-progress"><span class="g-bar"><i style="width:' + Math.round(100 * got / SPECIES.length) + '%"></i></span><b>' + got + ' / ' + SPECIES.length + '</b></div>' +
      (top ? '<div class="g-deck">' + (d[1] ? '<div class="g-fc-under">' + cardFace(d[1], true) + '</div>' : '') + cardFace(top) + '</div>' +
        '<div class="g-swipe-btns"><button type="button" class="g-round no" data-swipe="no" aria-label="Not yet">' + icon('cross') + '</button>' +
        '<button type="button" class="g-round info" data-card="' + top.id + '" aria-label="Read the card">' + icon('card') + '</button>' +
        '<button type="button" class="g-round yes" data-swipe="yes" aria-label="Seen it">' + icon('check') + '</button></div>'
        : '<div class="g-card g-done">' + icon('star') + '<p><strong>You have seen every card!</strong></p></div>') +
      '<div class="g-actions">' + btn('light', 'book', 'My card collection', 'data-go="collection"') + btn('light', 'back', 'My passport', 'data-go="home"') + '</div>';
    var c = document.getElementById('g-fc');
    if (c) dragCard(c);
  };
  function decide(yes) {
    var c = document.getElementById('g-fc');
    if (!c) return;
    var id = Number(c.getAttribute('data-id')), x = me();
    c.classList.add(yes ? 'fly-yes' : 'fly-no');
    if (yes) { if (!x.cards[id]) { x.cards[id] = today(); plus(PTS.card); } save(); }
    else if (skipped.indexOf(id) < 0) skipped.push(id);
    else { skipped.splice(skipped.indexOf(id), 1); skipped.push(id); }
    setTimeout(function () { VIEWS.cards(); }, LESS_MOTION ? 0 : 280);
  }
  function dragCard(c) {
    var x0 = null, dx = 0, moved = false;
    c.addEventListener('pointerdown', function (e) { x0 = e.clientX; dx = 0; moved = false; c.setPointerCapture(e.pointerId); c.classList.add('drag'); });
    c.addEventListener('pointermove', function (e) {
      if (x0 === null) return;
      dx = e.clientX - x0; if (Math.abs(dx) > 6) moved = true;
      c.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 18 + 'deg)';
      c.style.setProperty('--yes', Math.max(0, Math.min(1, dx / 90)));
      c.style.setProperty('--no', Math.max(0, Math.min(1, -dx / 90)));
    });
    function end() {
      if (x0 === null) return;
      x0 = null; c.classList.remove('drag');
      if (dx > 90) decide(true);
      else if (dx < -90) decide(false);
      else { c.style.transform = ''; c.style.setProperty('--yes', 0); c.style.setProperty('--no', 0); if (!moved) go('card', c.getAttribute('data-id')); }
    }
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  VIEWS.card = function (id) {   // the comic: who am I, did you know, when to look, then a pop quiz
    var sp = speciesById(id);
    if (!sp) return VIEWS.cards();
    var x = me(), seen = !!x.cards[sp.id], bs = bestSeason(sp);
    var g = STOPS.filter(function (s) { return s.taxon === sp.id; })[0];
    var panels = '<div class="g-panel g-panel-hi"><img src="' + BASE + sp.photo + '" alt="' + esc(sp.name) + '">' +
      (g ? '<div class="g-panel-gd">' + guardianSVG(g.id) + '</div>' : '') +
      '<p class="g-bubble big">Hi! I\'m the ' + esc(sp.name) + '.</p></div>' +
      '<div class="g-panel"><p class="g-panel-title">Who am I?</p><p class="g-bubble">' + esc(sp.intro) + '</p></div>' +
      sp.fun.map(function (f, i) { return '<div class="g-panel"><p class="g-panel-title">Did you know?' + (sp.fun.length > 1 ? ' ' + (i + 1) : '') + '</p><p class="g-bubble">' + esc(f) + '</p></div>'; }).join('') +
      '<div class="g-panel"><p class="g-panel-title">When to look for me</p>' + monthBars(sp) +
      '<p class="g-small">Reported ' + (sp.seen.rsbb + sp.seen.gg) + ' times in the afforestation areas on iNaturalist' + (bs ? ', most often in ' + SEASON_NAME[bs].toLowerCase() : '') + '.</p></div>';
    view.innerHTML = '<p class="g-fc-group g-center">' + icon(sp.group) + ' ' + GROUPS[sp.group] + '</p><h2 class="g-title">' + esc(sp.name) + '</h2>' +
      '<div class="g-comic">' + panels + '</div>' + credit(sp) +
      '<div class="g-actions">' + btn('big', 'quiz', 'Pop quiz!', 'data-quiz="' + sp.id + '"') +
      (seen ? '<p class="g-note">' + icon('check') + ' In your collection</p>' : btn('', 'check', 'I\'ve seen this one!', 'data-seen="' + sp.id + '"')) +
      btn('light', 'cards', 'More cards', 'data-go="cards"') + '</div>';
    hopOnTap(view);
  };

  VIEWS.collection = function () {
    var x = me();
    view.innerHTML = '<h2 class="g-title">' + icon('book') + ' My card collection</h2><p class="g-center">' + petBadge(x) + ' <b>' + Object.keys(x.cards).length + ' / ' + SPECIES.length + '</b></p>' +
      '<ul class="g-collection">' + SPECIES.map(function (s) {
        var have = !!x.cards[s.id];
        return '<li><button type="button" class="' + (have ? 'have' : '') + '" data-card="' + s.id + '"><img src="' + BASE + s.photo + '" alt="" loading="lazy">' +
          '<span>' + (have ? esc(s.name) : icon(s.group)) + '</span></button></li>';
      }).join('') + '</ul><div class="g-actions">' + btn('light', 'cards', 'Back to the cards', 'data-go="cards"') + '</div>';
  };

  // ------------------------------------------------------------------ quizzes: every question is made from iNaturalist data, so nothing is made up
  function pickOthers(sp, n, sameGroup) {
    var pool = SPECIES.filter(function (s) { return s.id !== sp.id && (!sameGroup || s.group === sp.group); });
    if (pool.length < n) pool = SPECIES.filter(function (s) { return s.id !== sp.id; });
    return seeded(pool, String(Math.random())).slice(0, n);
  }
  function shuffle(a) { return seeded(a, String(Math.random())); }
  function mask(text, sp) {
    var words = (sp.name + ' ' + sp.sci).split(/[\s'-]+/).filter(function (w) { return w.length >= 4; });
    var t = text;
    words.forEach(function (w) { t = t.replace(new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\w*', 'gi'), '____'); });
    t = t.replace(/\b[A-Z]\. [a-z]+/g, '____');   // "C. septempunctata"
    return t;
  }
  var Q = {
    photo: function (sp) {
      // the names stay hidden until the child answers (Sanjeev, Dec 10 2026: "Quiz picture had the answer")
      return { key: sp.id + ':photo', sp: sp.id, ask: 'Which one is the ' + sp.name + '?', kind: 'photo', hide: true,
        choices: shuffle([sp].concat(pickOthers(sp, 2, true)).map(function (s) { return { img: s.photo, label: s.name, ok: s.id === sp.id, sp: s.id }; })) };
    },
    group: function (sp) {
      var others = shuffle(Object.keys(GROUPS).filter(function (g) { return g !== sp.group && g !== 'other' && SPECIES.some(function (s) { return s.group === g; }); })).slice(0, 3);
      return { key: sp.id + ':group', sp: sp.id, ask: 'What kind of living thing is the ' + sp.name + '?', kind: 'icon',
        choices: shuffle([sp.group].concat(others).map(function (g) { return { icon: g, label: GROUPS[g], ok: g === sp.group }; })) };
    },
    season: function (sp) {
      var bs = bestSeason(sp);
      if (!bs) return null;
      return { key: sp.id + ':season', sp: sp.id, ask: 'In which season do people report the ' + sp.name + ' most in the afforestation areas?', kind: 'icon',
        choices: SEASONS.map(function (se) { return { icon: se, label: SEASON_NAME[se], ok: se === bs }; }), why: monthBars(sp) };
    },
    fact: function (sp) {
      if (!sp.fun.length) return null;
      var i = Math.floor(Math.random() * sp.fun.length);
      return { key: sp.id + ':fact' + i, sp: sp.id, ask: 'Who is this about? "' + mask(sp.fun[i], sp) + '"', kind: 'photo',
        choices: shuffle([sp].concat(pickOthers(sp, 2, false)).map(function (s) { return { img: s.photo, label: s.name, ok: s.id === sp.id, sp: s.id }; })) };
    }
  };
  var QUIZ = null;
  var QUIZ_KEEP = 3 * 3600000;   // an unfinished quiz waits 3 hours (switching tabs, a phone call, the browser reloading the page)
  function keepQuiz() { var x = me(); if (QUIZ) { QUIZ.t = Date.now(); x.qnow = QUIZ; } else delete x.qnow; save(); }
  function startQuiz(list, back) {
    QUIZ = { qs: list.filter(Boolean), i: 0, right: 0, back: back, ans: null };
    keepQuiz();
    history.replaceState({ v: 'quizq' }, '', HOME);
    VIEWS.quizq();
  }
  function leaveQuiz() {   // the child went somewhere else in the game: the quiz waits on the home tile instead of reopening by itself
    var x = me();
    if (x.qnow && x.qnow.open) { x.qnow.open = false; save(); }
  }
  function resumeQuiz(onlyOpen) {   // an explorer's unfinished quiz, if it is recent (onlyOpen: only if it was on screen when the page went away)
    var x = me();
    if (x.qnow && onlyOpen && !x.qnow.open) return false;
    if (x.qnow && Date.now() - (x.qnow.t || 0) < QUIZ_KEEP && x.qnow.i < x.qnow.qs.length) { QUIZ = x.qnow; return true; }
    if (x.qnow) { delete x.qnow; save(); }
    return false;
  }
  VIEWS.quiz = function () {   // the trail quiz: one question for each Guardian, plus two from the cards this explorer has seen
    var x = me(), kinds = ['photo', 'group', 'season', 'fact'];
    var qs = STOPS.map(function (s) {
      var sp = speciesById(s.taxon);
      for (var k = 0, list = shuffle(kinds); k < list.length; k++) { var q = Q[list[k]](sp); if (q) return q; }
      return null;
    });
    var mine = shuffle(SPECIES.filter(function (s) { return x.cards[s.id] && !STOPS.some(function (st) { return st.taxon === s.id; }); })).slice(0, 2);
    mine.forEach(function (sp) { qs.push(Q.fact(sp) || Q.photo(sp)); });
    startQuiz(shuffle(qs.filter(Boolean)), 'home');
  };
  VIEWS.quizback = function () { return resumeQuiz() ? VIEWS.quizq() : VIEWS.quiz(); };
  VIEWS.popquiz = function (id) {
    var sp = speciesById(id);
    startQuiz([Q.photo(sp), Q.fact(sp) || Q.group(sp), Q.season(sp) || Q.group(sp)], 'card:' + sp.id);
  };
  VIEWS.quizq = function () {
    if (!QUIZ) return VIEWS.home();
    var q = QUIZ.qs[QUIZ.i];
    if (!q) return VIEWS.quizend();
    if (!QUIZ.open) { QUIZ.open = true; keepQuiz(); }
    view.innerHTML = '<div class="g-progress"><button type="button" class="g-x" data-go="home" aria-label="Back to my passport">' + icon('close') + '</button><span class="g-bar"><i style="width:' + Math.round(100 * QUIZ.i / QUIZ.qs.length) + '%"></i></span><b>' + (QUIZ.i + 1) + ' / ' + QUIZ.qs.length + '</b></div>' +
      '<p class="g-ask">' + esc(q.ask) + '</p><div class="g-choices ' + q.kind + (q.hide ? ' hide' : '') + '">' + q.choices.map(function (c, i) {
        return '<button type="button" class="g-choice" data-ans="' + i + '"' + (q.hide ? ' aria-label="Photo ' + (i + 1) + '"' : '') + '>' +
          (c.img ? '<img src="' + BASE + c.img + '" alt="">' : icon(c.icon)) + '<span class="g-cl">' + esc(c.label) + '</span></button>';
      }).join('') + '</div><div id="g-why"></div>';
    if (QUIZ.ans !== null && QUIZ.ans !== undefined) answer(QUIZ.ans, true);
  };
  function answer(i, replay) {
    var q = QUIZ.qs[QUIZ.i], c = q.choices[i], x = me();
    if (view.querySelector('.g-choice.picked')) return;
    view.querySelector('.g-choices').classList.add('done');
    view.querySelectorAll('.g-choice').forEach(function (b, k) { b.disabled = true; if (q.choices[k].ok) b.classList.add('right'); });
    var b = view.querySelector('[data-ans="' + i + '"]');
    b.classList.add('picked');
    if (!c.ok) b.classList.add('wrong');
    if (!replay) {
      QUIZ.ans = i;
      if (c.ok) {
        QUIZ.right++;
        if (!x.quiz[q.key]) { x.quiz[q.key] = true; plus(PTS.quiz); }
      }
      keepQuiz();
    }
    var sp = speciesById(q.sp);
    // a way to learn more about the answer: its nature card (Sanjeev: "no link to learn about it")
    var learn = sp ? '<button type="button" class="g-learn" data-card="' + sp.id + '"><img src="' + BASE + sp.photo + '" alt=""><span>' + icon('book') +
      ' Meet the ' + esc(sp.name) + '</span></button>' : '';
    document.getElementById('g-why').innerHTML = '<p class="g-note">' + (c.ok ? icon('check') + ' Yes!' : 'Good try! The green one is right.') + '</p>' + (q.why || '') + learn +
      '<div class="g-actions g-sticky">' + btn('big', 'next', QUIZ.i + 1 < QUIZ.qs.length ? 'Next' : 'Finish', 'data-qnext') + '</div>';
    var nx = view.querySelector('[data-qnext]');
    if (nx && nx.scrollIntoView && !replay) setTimeout(function () { nx.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 250);
  }
  VIEWS.quizend = function () {
    var stars = '';
    for (var i = 0; i < QUIZ.qs.length; i++) stars += '<span class="' + (i < QUIZ.right ? 'on' : '') + '">' + icon('star') + '</span>';
    var back = QUIZ.back || 'home', met = [];
    QUIZ.qs.forEach(function (q) { if (q.sp && met.indexOf(q.sp) < 0) met.push(q.sp); });
    var x = me();
    if (x.qnow) { delete x.qnow; save(); }
    view.innerHTML = '<section class="g-stage stamped" id="g-stage"><div class="g-quizstars">' + stars + '</div></section>' +
      '<h2 class="g-title">' + QUIZ.right + ' out of ' + QUIZ.qs.length + '</h2>' +
      '<ul class="g-met">' + met.map(function (id) { var sp = speciesById(id); return sp ? '<li><button type="button" data-card="' + id + '" aria-label="' + esc(sp.name) + '"><img src="' + BASE + sp.photo + '" alt=""><span>' + esc(sp.name) + '</span></button></li>' : ''; }).join('') + '</ul>' +
      '<div class="g-actions">' + (back.indexOf('card:') === 0 ? btn('light', 'card', 'Back to the card', 'data-card="' + back.slice(5) + '"') : '') +
      btn('', 'quiz', 'Another quiz', 'data-go="quiz"') + btn('big', 'back', 'My passport', 'data-go="home"') + '</div>';
    if (QUIZ.right === QUIZ.qs.length) leaves(document.getElementById('g-stage'));
  };

  // ------------------------------------------------------------------ diary and map of visits (dates and the signs found; no GPS: a sign's pin is where FSAA put the sign)
  function mapSVG(stopsLit, order) {
    var rings = [];
    (DATA.park.type === 'MultiPolygon' ? DATA.park.coordinates : [DATA.park.coordinates]).forEach(function (poly) { rings.push(poly[0]); });
    var pts = [].concat.apply([], rings).concat(DATA.parking.map(function (p) { return [p.lng, p.lat]; }));
    var minX = Math.min.apply(null, pts.map(function (p) { return p[0]; })), maxX = Math.max.apply(null, pts.map(function (p) { return p[0]; }));
    var minY = Math.min.apply(null, pts.map(function (p) { return p[1]; })), maxY = Math.max.apply(null, pts.map(function (p) { return p[1]; }));
    var k = Math.cos((minY + maxY) / 2 * Math.PI / 180), W = 400, pad = 22;
    var sx = (W - 2 * pad) / ((maxX - minX) * k), H = Math.round((maxY - minY) * sx + 2 * pad + 20);
    function P(lng, lat) { return [(pad + (lng - minX) * k * sx).toFixed(1), (pad + (maxY - lat) * sx).toFixed(1)]; }
    var out = '<svg class="g-map" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Map of the Richard St. Barbe Baker Afforestation Area with the Guardian signs">';
    rings.forEach(function (r) { out += '<path class="g-map-park" d="M' + r.map(function (c) { return P(c[0], c[1]).join(' '); }).join('L') + 'Z"/>'; });
    DATA.parking.forEach(function (p) { var q = P(p.lng, p.lat); out += '<g class="g-map-p"><rect x="' + (q[0] - 11) + '" y="' + (q[1] - 11) + '" width="22" height="22" rx="4"/><text x="' + q[0] + '" y="' + (Number(q[1]) + 5) + '">' + p.name + '</text></g>'; });
    if (order && order.length > 1) out += '<path class="g-map-path" d="M' + order.map(function (id) { var s = stopById(id); return P(s.lng, s.lat).join(' '); }).join('L') + '"/>';
    STOPS.forEach(function (s, i) {
      var q = P(s.lng, s.lat), lit = stopsLit.indexOf(s.id) >= 0;
      out += '<g class="g-map-stop' + (lit ? ' lit' : '') + '"><circle cx="' + q[0] + '" cy="' + q[1] + '" r="13"/><text x="' + q[0] + '" y="' + (Number(q[1]) + 5) + '">' + (i + 1) + '</text></g>';
    });
    return out + '</svg>';
  }
  function niceDate(d) { var p = d.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); }
  VIEWS.diary = function (pick) {
    var x = me(), vs = x.visits.slice().reverse(), sel = pick ? vs.filter(function (v) { return v.d === pick; })[0] : null;
    var ever = STOPS.filter(function (s) { return Object.keys(stampsOf(x, s.id)).length; }).map(function (s) { return s.id; });
    var seasonsVisited = SEASONS.filter(function (se) { return x.visits.some(function (v) { return seasonOfMonth(Number(v.d.slice(5, 7)) - 1) === se; }); });
    view.innerHTML = '<h2 class="g-title">' + icon('diary') + ' My visits</h2>' +
      '<div class="g-stats"><span><b>' + x.visits.length + '</b> visits</span><span><b>' + allStamps(x) + '</b> / ' + STOPS.length * 4 + ' stamps</span>' +
      '<span class="g-seasons big">' + SEASONS.map(function (se) { return '<i class="' + (seasonsVisited.indexOf(se) >= 0 ? 'on ' : '') + 's-' + se + '" title="' + SEASON_NAME[se] + '"></i>'; }).join('') + '</span></div>' +
      '<figure class="g-mapbox">' + mapSVG(sel ? sel.stops : ever, sel ? sel.stops : null) +
      '<figcaption class="g-small">' + (sel ? 'Your trail on ' + niceDate(sel.d) : 'Every sign you have found') + '. P = parking. Sign spots are drafts until FSAA places the signs. Park outline: iNaturalist.</figcaption></figure>' +
      (vs.length ? '<ul class="g-visits">' + vs.map(function (v) {
        return '<li><button type="button" class="' + (sel && sel.d === v.d ? 'on' : '') + '" data-visit="' + v.d + '"><span class="g-vdate"><b>' + niceDate(v.d) + '</b><span>' + v.t + '</span></span>' +
          '<span class="g-vgd">' + v.stops.map(function (id) { return guardianSVG(id); }).join('') + (v.stops.length ? '' : '<span class="g-small">Visited</span>') + '</span></button></li>';
      }).join('') + '</ul>' : '<p class="g-center">No visits yet. Scan your first sign on the trail!</p>') +
      '<div class="g-actions">' + btn('light', 'back', 'My passport', 'data-go="home"') + '</div>';
  };

  // ------------------------------------------------------------------ memory book (photos stay on the phone; share goes through the phone's own share menu)
  function caption() {
    return 'Forest Guardians at the Saskatoon afforestation areas @' + DATA.instagram + (DATA.hashtag ? ' #' + DATA.hashtag : '');
  }
  VIEWS.memory = function () {
    allPhotos().then(function (ps) {
      ps.sort(function (a, b) { return b.id - a.id; });
      view.innerHTML = '<h2 class="g-title">' + icon('camera') + ' Memory Book</h2>' +
        (ps.length ? '<p class="g-small">Your photos stay on this phone. Share one to Instagram or anywhere: the caption tags @' + esc(DATA.instagram) + ' for you.</p><ul class="g-photos">' +
          ps.map(function (p) {
            return '<li><img alt="Photo with ' + esc((stopById(p.stop) || {}).name || 'a Guardian') + '" src="' + URL.createObjectURL(p.blob) + '">' +
              '<div class="g-row">' + btn('small', 'share', 'Share', 'data-share="' + p.id + '"') + btn('light small', 'save', 'Save', 'data-save="' + p.id + '"') +
              btn('light small', 'trash', 'Delete', 'data-del="' + p.id + '"') + '</div></li>';
          }).join('') + '</ul>'
          : '<p>No photos yet. After you find a Guardian, tap <strong>Photo with me</strong>.</p>') +
        '<div class="g-actions">' + btn('light', 'back', 'My passport', 'data-go="home"') + '</div>';
      function photo(b, attr) { return ps.filter(function (x) { return String(x.id) === b.getAttribute(attr); })[0]; }
      view.querySelectorAll('[data-share]').forEach(function (b) { b.addEventListener('click', function () { sharePhoto(photo(b, 'data-share').blob); }); });
      view.querySelectorAll('[data-save]').forEach(function (b) { b.addEventListener('click', function () { savePhoto(photo(b, 'data-save').blob, 'forest-guardians-' + b.getAttribute('data-save') + '.jpg'); }); });
      view.querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (confirm('Delete this photo?')) delPhoto(Number(b.getAttribute('data-del'))).then(function () { VIEWS.memory(); });
        });
      });
    });
  };
  function sharePhoto(blob) {
    var text = caption(), file = new File([blob], 'forest-guardians.jpg', { type: 'image/jpeg' });
    var copied = navigator.clipboard ? navigator.clipboard.writeText(text).catch(function () {}) : Promise.resolve();
    copied.then(function () {
      toast('Caption copied: paste it into your post');
      if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], text: text }).catch(function () {});
      else savePhoto(blob, 'forest-guardians.jpg');
    });
  }

  VIEWS.certificate = function () {
    var d = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
    var all = STOPS.every(function (s) { return SEASONS.every(function (se) { return stampsOf(me(), s.id)[se]; }); });
    view.innerHTML = '<div class="g-cert" id="g-cert"><img src="' + BASE + '/img/icon-192.png" alt="" width="72" height="72">' +
      '<p class="g-eyebrow">Friends of the Saskatoon Afforestation Areas</p><h2>' + (all ? 'Forest Guardian of all seasons' : SEASON_NAME[SEASON] + ' Forest Guardian') + '</h2>' +
      '<p><input class="g-name" aria-label="First name (optional, not saved)" placeholder="Type a first name"></p>' +
      '<p>found every Guardian on the trail</p><div class="g-cert-row">' + STOPS.map(function (s) { return guardianSVG(s.id); }).join('') + '</div>' +
      '<p class="g-small">' + d + ' · ' + points(me()) + ' points</p></div>' +
      '<div class="g-actions">' + btn('big', 'print', 'Print', 'data-print') + btn('light', 'back', 'My passport', 'data-go="home"') + '</div>';
  };

  // ------------------------------------------------------------------ grown-ups' corner, behind a press-and-hold lock
  VIEWS.grownups = function () {
    view.innerHTML = '<h2 class="g-title">' + icon('lock') + ' Grown-ups</h2><p class="g-center">Press and hold the button for 3 seconds.</p>' +
      '<div class="g-timer"><button type="button" class="g-ring g-hold" id="g-hold">' + icon('lock') + '</button></div>' +
      '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="home"') + '</div>';
    var b = document.getElementById('g-hold'), t = null;
    function start(e) { e.preventDefault(); b.classList.add('run'); b.style.setProperty('--secs', '3s'); t = setTimeout(function () { go('adults', null, false); }, 3000); }
    function stop() { clearTimeout(t); b.classList.remove('run'); }
    b.addEventListener('pointerdown', start);
    b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop); b.addEventListener('pointercancel', stop);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };
  VIEWS.adults = function () {
    var follow = DATA.follow.map(function (f) {
      var ext = /^https?:/.test(f.url);
      return '<a class="g-btn light" href="' + (ext ? esc(f.url) : BASE + esc(f.url)) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + icon(f.icon) + '<span>' + esc(f.label) + '</span></a>';
    }).join('');
    var explorers = store.explorers.map(function (e, i) {
      return '<li>' + petBadge(e) + '<span>' + points(e) + ' points · ' + allStamps(e) + ' stamps · ' + Object.keys(e.cards).length + ' cards · ' + e.visits.length + ' visits</span>' +
        (store.explorers.length > 1 ? '<button type="button" class="g-btn light small" data-delpet="' + i + '">' + icon('trash') + '<span>Remove</span></button>' : '') + '</li>';
    }).join('');
    view.innerHTML = '<h2 class="g-title">' + icon('lock') + ' Grown-ups</h2>' +
      '<h3>Follow the Friends of the Saskatoon Afforestation Areas</h3><div class="g-actions g-follow">' + follow + '</div>' +
      '<p class="g-small">Sharing a family photo? The caption tags @' + esc(DATA.instagram) + (DATA.hashtag ? ' and #' + esc(DATA.hashtag) : '') + '. You post it yourself; this app never uploads anything.</p>' +
      '<h3>Explorers on this phone</h3><ul class="g-explorers">' + explorers + '</ul>' +
      '<div class="g-actions">' + btn('light', 'key', 'Passport code (move to another phone)', 'data-go="code"') + '</div>' +
      '<h3>This app</h3><p class="g-small">' + (STANDALONE ? 'Installed on this phone. ' : 'Running in the browser. ') + 'Version ' + esc(VERSION) + '.</p>' +
      '<div class="g-actions">' + (canInstall() ? btn('', 'phone', 'Add to your phone', 'data-install') : '') +
      btn('light', 'next', 'Get the latest version', 'data-refresh') +
      btn('light', 'back', 'Start ' + (store.explorers.length > 1 ? 'this explorer' : 'the game') + ' over', 'data-resetme') +
      btn('light danger', 'trash', 'Erase everything on this phone', 'data-eraseall') + '</div>' +
      '<h3>About this game</h3><p class="g-small">Everything stays on this phone: no accounts, no names, no location tracking, no ads or trackers. ' +
      'Species facts, photos and sighting counts come from <a href="https://www.inaturalist.org/places/148938" target="_blank" rel="noopener">iNaturalist</a> ' +
      '(fetched ' + esc(DATA.fetched) + '); the text is from Wikipedia (CC BY-SA) as shown on iNaturalist; each photo\'s credit is on its card. Species at risk are left out.</p>' +
      '<div class="g-actions">' + btn('light', 'back', 'My passport', 'data-go="home"') + '</div>';
  };

  // ------------------------------------------------------------------ camera: Guardian over the live camera, selfie, QR scan
  var stream = null, scanTimer = null;
  function stopCamera() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    var o = document.getElementById('g-cam');
    if (o) o.remove();
    document.documentElement.classList.remove('g-camera-on');
  }
  function openCamera(mode, id) {
    stopCamera();
    var o = document.createElement('div');
    o.id = 'g-cam'; o.className = 'g-cam g-cam-' + mode + ' season-' + SEASON;
    o.innerHTML = '<video playsinline muted autoplay></video><div class="g-snow" aria-hidden="true"></div>' +
      (id ? guardianSVG(id, 'g-pop') : '<div class="g-aim" aria-hidden="true"></div>') +
      '<p class="g-cam-msg" id="g-cam-msg"></p>' +
      '<div class="g-cam-bar">' + btn('light', 'back', 'Back', 'data-close') +
      (mode === 'selfie' ? btn('sun big', 'camera', 'Take photo', 'data-shoot') : '') + '</div>';
    document.body.appendChild(o);
    document.documentElement.classList.add('g-camera-on');
    var video = o.querySelector('video'), msg = o.querySelector('#g-cam-msg');
    o.querySelector('[data-close]').addEventListener('click', function () { stopCamera(); if (mode === 'scan') go('home'); });
    hopOnTap(o);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return noCamera();
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: mode === 'selfie' ? 'user' : { ideal: 'environment' }, width: { ideal: 1280 } } })
      .then(function (s) {
        stream = s; video.srcObject = s;
        if (mode === 'scan') startScan(video, msg);
      })
      .catch(noCamera);
    var shoot = o.querySelector('[data-shoot]');
    if (shoot) shoot.addEventListener('click', function () { takePhoto(video, id); });
    function noCamera() {
      o.classList.add('flat');
      if (mode === 'scan') { msg.textContent = 'No camera. Type the code on the sign instead.'; setTimeout(function () { go('type'); }, 1600); }
      else msg.textContent = 'Camera off. Here I am anyway!';
    }
  }
  function startScan(video, msg) {
    if (!('BarcodeDetector' in window)) {
      msg.textContent = 'This phone can\'t read codes here yet. Use the phone\'s camera app, or type the code on the sign.';
      return;
    }
    var det = new window.BarcodeDetector({ formats: ['qr_code'] });
    msg.textContent = 'Point at the QR code on the sign';
    scanTimer = setInterval(function () {
      if (video.readyState < 2) return;
      det.detect(video).then(function (codes) {
        for (var i = 0; i < codes.length; i++) {
          var id = stopFromText(codes[i].rawValue);
          if (id) { if (navigator.vibrate) navigator.vibrate(60); arrive(id); return; }
        }
      }).catch(function () {});
    }, 350);
  }
  function stopFromText(t) {
    t = String(t || '').trim();
    var m = t.match(/\/g\/([a-z-]+)\/?/i) || t.match(/[?&]stop=([a-z-]+)/i);
    if (m) return stopById(m[1].toLowerCase()) ? m[1].toLowerCase() : null;
    var c = t.toUpperCase();
    var s = STOPS.filter(function (x) { return x.code === c; })[0];
    return s ? s.id : null;
  }
  function takePhoto(video, id) {
    var w = video.videoWidth, h = video.videoHeight;
    if (!w) { toast('The camera isn\'t ready yet'); return; }
    var scale = Math.min(1, 1280 / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    var x = c.getContext('2d');
    x.save(); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(video, 0, 0, c.width, c.height); x.restore();   // mirror, like the screen
    var img = new Image();
    img.onload = function () {
      var gw = c.width * .42, gh = gw * 1.1;
      x.drawImage(img, c.width - gw - c.width * .03, c.height - gh - c.height * .02, gw, gh);
      x.font = '600 ' + Math.round(c.width * .032) + 'px system-ui, sans-serif';
      var tag = '@' + DATA.instagram + (DATA.hashtag ? '  #' + DATA.hashtag : '') + '  ·  Forest Guardians';
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, c.height - c.width * .06, x.measureText(tag).width + c.width * .04, c.width * .06);
      x.fillStyle = '#fff'; x.fillText(tag, c.width * .02, c.height - c.width * .018);
      c.toBlob(function (blob) {
        var p = { id: Date.now(), stop: id, blob: blob };
        addPhoto(p).then(function () {
          var fl = document.createElement('div'); fl.className = 'g-flash'; document.getElementById('g-cam').appendChild(fl);
          toast('Saved in your Memory Book');
        }).catch(function () { savePhoto(blob, 'forest-guardians.jpg'); });
      }, 'image/jpeg', .85);
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(guardianSVG(id).replace(/ class="[^"]*"/g, '').replace('<svg ', '<svg width="400" height="440" '));
  }
  function savePhoto(blob, name) {
    var file = new File([blob], name, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch(function () {});
      return;
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  VIEWS.scan = function () { VIEWS.home(); openCamera('scan'); };

  // ------------------------------------------------------------------ one click handler for the whole game
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button, [data-go]');
    if (!b || !app.contains(b) && !b.closest('#g-cam')) return;
    var a = function (n) { return b.getAttribute(n); };
    if (b.hasAttribute('data-done')) { if (CURRENT) { var s = CURRENT; CURRENT = null; stamp(s); } }
    else if (b.hasAttribute('data-go')) go(a('data-go'), a('data-arg'));
    else if (b.hasAttribute('data-stop')) arrive(a('data-stop'));
    else if (b.hasAttribute('data-cam')) openCamera(a('data-cam'), a('data-arg'));
    else if (b.hasAttribute('data-card')) go('card', a('data-card'));
    else if (b.hasAttribute('data-quiz')) { history.pushState({ v: 'card', a: a('data-quiz') }, '', HOME); VIEWS.popquiz(a('data-quiz')); }
    else if (b.hasAttribute('data-ans')) answer(Number(a('data-ans')));
    else if (b.hasAttribute('data-qnext')) { QUIZ.i++; QUIZ.ans = null; if (QUIZ.i < QUIZ.qs.length) keepQuiz(); window.scrollTo(0, 0); VIEWS.quizq(); }
    else if (b.hasAttribute('data-swipe')) decide(a('data-swipe') === 'yes');
    else if (b.hasAttribute('data-seen')) { var x = me(), id = Number(a('data-seen')); if (!x.cards[id]) { x.cards[id] = today(); plus(PTS.card); save(); } VIEWS.card(id); }
    else if (b.hasAttribute('data-visit')) { var vd = a('data-visit'); history.replaceState({ v: 'diary', a: vd }, '', HOME); VIEWS.diary(vd); }
    else if (b.hasAttribute('data-pet')) { store.cur = Number(a('data-pet')); QUIZ = null; save(); VIEWS.home(); }
    else if (b.hasAttribute('data-newpet')) { store.explorers.push(newExplorer(Number(a('data-newpet')))); store.cur = store.explorers.length - 1; save(); go('home'); }
    else if (b.hasAttribute('data-delpet')) {
      if (confirm('Remove this explorer and their stamps, cards and visits from this phone?')) {
        store.explorers.splice(Number(a('data-delpet')), 1); store.cur = 0; save(); VIEWS.adults();
      }
    }
    else if (b.hasAttribute('data-refresh')) { freshCopy().then(function () { location.replace(HOME); }); }
    else if (b.hasAttribute('data-resetme')) {
      if (confirm('Start over? This explorer\'s stamps, cards, quizzes, points and visits are cleared. Photos stay in the Memory Book.')) {
        store.explorers[store.cur] = newExplorer(me().pet); save().then(function () { toast('Starting fresh'); go('home'); });
      }
    }
    else if (b.hasAttribute('data-eraseall')) {
      if (confirm('Erase everything? All explorers, stamps, cards, visits and photos on this phone are deleted. This cannot be undone.')) eraseAll();
    }
    else if (b.hasAttribute('data-copy')) {
      var v = a('data-copy');
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast('Code copied'); }, function () { toast(v); });
    } else if (b.hasAttribute('data-print')) window.print();
    else if (b.hasAttribute('data-install') && window.FSAAInstall) window.FSAAInstall(true);
  });

  // ------------------------------------------------------------------ fresh copy and full reset
  function freshCopy() {   // throw away the saved offline copy, so the next load fetches the newest version (progress is kept)
    var jobs = [];
    if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('fsaa-') === 0; }).map(function (k) { return caches.delete(k); })); }));
    if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }));
    return Promise.all(jobs).catch(function () {});
  }
  function eraseAll() {
    var jobs = [freshCopy()];
    if (DB) jobs.push(req(os('kv', 'readwrite').clear()), req(os('photos', 'readwrite').clear()));
    try { localStorage.removeItem('g-passport'); localStorage.removeItem('fsaa-install-later'); } catch (e) {}
    Promise.all(jobs).catch(function () {}).then(function () { location.replace(HOME); });
  }

  // ------------------------------------------------------------------ start
  openDB().then(function (db) {
    DB = db;
    return getKV('passport');
  }).then(function (p) {
    migrate(p);
    var stop = params.get('stop');
    if (stop && stopById(stop)) {
      history.replaceState({ v: 'home' }, '', HOME);
      arrive(stop);
    } else {
      history.replaceState({ v: 'home' }, '', HOME + (params.get('season') ? '?season=' + params.get('season') : ''));
      if (resumeQuiz(true)) { history.pushState({ v: 'quizq' }, '', HOME); VIEWS.quizq(); }
      else VIEWS.home();
    }
  });
})();
