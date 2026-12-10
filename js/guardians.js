// Forest Guardians: a trail game inside friendsareas.ca. Demo, Dec 2026.
// Everything stays on the phone: progress and photos in IndexedDB, nothing is sent anywhere, no names, no location.
// Stops come from data/guardians.json (FSAA edits that file). Drawings are placeholders until an illustrator draws the real ones.
(function () {
  'use strict';
  var DATA = JSON.parse(document.getElementById('g-data').textContent);
  var STOPS = DATA.stops;
  var view = document.getElementById('g-view');
  var app = document.getElementById('g-app');
  var BASE = (function () {           // '' on friendsareas.ca, '/experimental' on the GitHub preview
    var s = document.currentScript && document.currentScript.src;
    return s ? new URL(s).pathname.replace(/\/js\/guardians\.js$/, '') : '';
  })();
  var HOME = location.pathname;
  var PHONE = /Android|iPhone|iPod/i.test(navigator.userAgent);
  var STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  // ------------------------------------------------------------------ season (each Guardian looks different each season)
  var params = new URLSearchParams(location.search);
  var month = new Date().getMonth();
  var SEASON = params.get('season') || (month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'fall');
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

  var state = { found: {} };
  function save() { return setKV('passport', state); }
  function foundCount() { return STOPS.filter(function (s) { return state.found[s.id]; }).length; }
  function nextStop() { return STOPS.filter(function (s) { return !state.found[s.id]; })[0] || null; }
  function stopById(id) { return STOPS.filter(function (s) { return s.id === id; })[0] || null; }

  // ------------------------------------------------------------------ passport code: which Guardians were found, nothing else
  var CHK = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  function passportCode() {
    var bits = 0;
    STOPS.forEach(function (s, i) { if (state.found[s.id]) bits |= 1 << i; });
    return 'FG-' + bits.toString(36).toUpperCase() + CHK[(bits * 7 + 3) % CHK.length];
  }
  function readCode(t) {
    var m = String(t).toUpperCase().replace(/\s/g, '').match(/^FG-?([0-9A-Z]+)([A-Z])$/);
    if (!m) return null;
    var bits = parseInt(m[1], 36);
    if (isNaN(bits) || CHK[(bits * 7 + 3) % CHK.length] !== m[2] || bits >= 1 << STOPS.length) return null;
    return bits;
  }

  // ------------------------------------------------------------------ the Guardians (placeholder drawings, animated with CSS)
  var FEET = '<path d="M92 196v14M80 210h24M122 196v14M110 210h24" stroke="#4b3b2f" stroke-width="5" stroke-linecap="round" fill="none"/>';
  var ART = {
    chickadee:
      '<path class="gd-tail" d="M64 150 22 180l9 9 42-26Z" fill="#6e7b83"/>' +
      '<g class="gd-body"><ellipse cx="102" cy="142" rx="60" ry="54" fill="#8d999f"/>' +
      '<ellipse cx="112" cy="154" rx="46" ry="42" fill="#f3ead9"/>' +
      '<ellipse cx="126" cy="166" rx="24" ry="22" fill="#e6c79c" opacity=".85"/></g>' +
      '<g class="gd-wing"><path d="M58 118c-18 32 2 68 42 62-18-18-26-40-42-62Z" fill="#5f6b72"/><path d="M68 140l24 32" stroke="#e9eef0" stroke-width="3"/></g>' +
      '<circle cx="114" cy="84" r="44" fill="#fbfaf6"/>' +
      '<path d="M71 84c-2-32 22-46 44-46 26 0 44 18 43 44-18-8-58-12-87 2Z" fill="#1d1d1f"/>' +
      '<path d="M116 104c14 0 30 8 32 24-14 6-32 0-42-14Z" fill="#1d1d1f"/>' +
      '<g class="gd-eye"><circle cx="134" cy="78" r="7.5" fill="#000"/><circle cx="136.5" cy="75" r="2.6" fill="#fff"/></g>' +
      '<path d="M156 86l20 5-20 6Z" fill="#2b2b2b"/>' + FEET,
    woodpecker:
      '<path d="M72 160 50 210h17l22-46Z" fill="#1b1b1b"/>' +
      '<g class="gd-body"><ellipse cx="102" cy="140" rx="46" ry="60" fill="#fafafa"/></g>' +
      '<g class="gd-wing"><path d="M62 100c-15 40-7 82 26 92 10-30 6-72-26-92Z" fill="#1b1b1b"/>' +
      '<circle cx="71" cy="130" r="4" fill="#fff"/><circle cx="78" cy="152" r="4" fill="#fff"/><circle cx="74" cy="172" r="4" fill="#fff"/></g>' +
      '<g class="gd-head"><circle cx="110" cy="72" r="37" fill="#fafafa"/>' +
      '<path d="M74 66c2-22 24-32 42-30 16 2 26 14 28 26-24-6-48-4-70 4Z" fill="#1b1b1b"/>' +
      '<path d="M74 66c-2-10 4-18 12-20 0 10-4 16-12 20Z" fill="#d62f2f"/>' +
      '<path d="M80 80c20-6 40-4 60 2v7c-20-4-40-4-60 1Z" fill="#1b1b1b"/>' +
      '<g class="gd-eye"><circle cx="126" cy="68" r="6.5" fill="#000"/><circle cx="128" cy="66" r="2.2" fill="#fff"/></g>' +
      '<path d="M144 72l26 4-26 6Z" fill="#3a3a3a"/></g>' + FEET,
    squirrel:
      '<path class="gd-tail" d="M74 196C18 186 14 112 44 80c24-26 54-12 46 16-8 24-28 36-12 66Z" fill="#b5542a" stroke="#d9864f" stroke-width="6"/>' +
      '<g class="gd-body"><ellipse cx="112" cy="152" rx="42" ry="52" fill="#b85a2e"/>' +
      '<ellipse cx="124" cy="162" rx="22" ry="36" fill="#f4e6cf"/></g>' +
      '<path d="M108 70l4-28 14 22Z" fill="#a24a22"/><path d="M134 64l10-26 6 28Z" fill="#a24a22"/>' +
      '<circle cx="128" cy="94" r="33" fill="#b85a2e"/>' +
      '<circle cx="138" cy="88" r="10" fill="#fff"/>' +
      '<g class="gd-eye"><circle cx="139" cy="88" r="6.5" fill="#000"/><circle cx="141" cy="86" r="2.2" fill="#fff"/></g>' +
      '<circle cx="159" cy="102" r="4.5" fill="#3a2a22"/>' +
      '<g class="gd-cone"><ellipse cx="148" cy="134" rx="11" ry="17" fill="#7a5230"/>' +
      '<path d="M138 126h20M137 134h22M139 142h18" stroke="#5b3a1e" stroke-width="2"/></g>' +
      '<ellipse cx="136" cy="138" rx="7" ry="5" fill="#a24a22"/><ellipse cx="160" cy="138" rx="7" ry="5" fill="#a24a22"/>' + FEET
  };
  function guardianSVG(id, cls) {
    return '<svg class="gd gd-' + id + ' ' + (cls || '') + '" viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc((stopById(id) || {}).name || id) + '"><g class="gd-bob">' + (ART[id] || '') + '</g></svg>';
  }

  // ------------------------------------------------------------------ small helpers
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var ICON = {
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h3v3H8zM13 9h3v3h-3zM8 13h3v3H8zM14 14h2v2h-2z"/>',
    keys: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h1M11 10h1M15 10h1M8 14h8"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 8h6"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    selfie: '<circle cx="12" cy="9" r="4"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
    story: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 10h7M9 14h7M9 18h4"/>',
    next: '<path d="M5 12h13M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H6M11 6l-6 6 6 6"/>',
    check: '<path d="M5 13l4 4 10-10"/>',
    ear: '<path d="M8 9a5 5 0 0 1 10 0c0 4-4 5-4 9a3 3 0 0 1-5 1"/><path d="M11 10a2 2 0 0 1 4 0"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    bottle: '<path d="M10 3h4v4l2 3v11H8V10l2-3z"/><path d="M8 14h8"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'
  };
  function icon(n) { return '<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>'; }
  function btn(cls, ic, label, attrs) { return '<button type="button" class="g-btn ' + cls + '" ' + (attrs || '') + '>' + icon(ic) + '<span>' + label + '</span></button>'; }
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'g-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2200);
    setTimeout(function () { t.remove(); }, 2800);
  }
  function leaves(el) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (var i = 0; i < 18; i++) {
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
  var CURRENT = null;   // the stop whose challenge is on screen
  function go(name, arg, push) {
    CURRENT = null;
    if (push !== false) history.pushState({ v: name, a: arg }, '', HOME);
    stopCamera();
    window.scrollTo(0, 0);
    VIEWS[name](arg);
  }
  window.addEventListener('popstate', function (e) {
    var s = e.state || { v: 'home' };
    stopCamera();
    CURRENT = null;
    (VIEWS[s.v] || VIEWS.home)(s.a);
  });

  // ------------------------------------------------------------------ views
  var VIEWS = {};

  VIEWS.home = function () {
    var n = foundCount(), next = nextStop();
    var slots = STOPS.map(function (s) {
      var f = state.found[s.id];
      return '<li class="g-slot' + (f ? ' found' : '') + '">' + guardianSVG(s.id) +
        '<span class="g-slot-name">' + (f ? esc(s.name) : '?') + '</span>' + (f ? '<span class="g-tick">' + icon('check') + '</span>' : '') + '</li>';
    }).join('');
    var dots = STOPS.map(function (s) { return '<i class="' + (state.found[s.id] ? 'on' : '') + '"></i>'; }).join('');
    var clue;
    if (!next) clue = '<div class="g-card g-done">' + icon('star') + '<p><strong>You found every Guardian!</strong></p>' +
      btn('sun big', 'print', 'My certificate', 'data-go="certificate"') + '</div>';
    else if (n === 0) clue = '<div class="g-card g-clue"><p class="g-eyebrow">Start here</p><p>' + esc(next.where) + '</p></div>';
    else {
      var prev = STOPS[STOPS.indexOf(next) - 1];
      clue = '<div class="g-card g-clue"><p class="g-eyebrow">Next clue</p><p>' + esc((prev && prev.clue) || next.where) + '</p></div>';
    }
    var demo = DATA.draft ? '<details class="g-demo"><summary>Demo: pretend I\'m at a sign</summary><div class="g-row">' +
      STOPS.map(function (s) { return '<button type="button" class="g-chip" data-stop="' + s.id + '">' + esc(s.name) + ' (' + s.code + ')</button>'; }).join('') +
      '</div><p class="g-small">On the trail, each sign has a QR code and a short code. Add <code>?season=summer</code> to the address to see another season.</p></details>' : '';
    view.innerHTML =
      '<section class="g-passport"><h2>' + icon('book') + ' My passport</h2><div class="g-dots" aria-label="' + n + ' of ' + STOPS.length + ' found">' + dots + '</div>' +
      '<ul class="g-slots">' + slots + '</ul></section>' + clue +
      '<div class="g-actions">' + (next ? btn('big', 'scan', 'Scan a sign', 'data-go="scan"') : '') +
      btn('light', 'keys', 'Type the sign code', 'data-go="type"') + btn('light', 'camera', 'Memory Book', 'data-go="memory"') +
      btn('light', 'key', 'Passport code', 'data-go="code"') + '</div>' +
      '<aside class="g-sarcan">' + icon('bottle') + '<p>Bottles in the car? Give the refund to the forest: SARCAN Drop &amp; Go code <strong>' + esc(DATA.sarcan) + '</strong></p>' +
      btn('light small', 'copy', 'Copy', 'data-copy="' + esc(DATA.sarcan) + '"') + '</aside>' + demo;
  };

  VIEWS.stop = function (id) {
    var s = stopById(id);
    if (!s) return VIEWS.home();
    var already = !!state.found[s.id];
    var installFirst = PHONE && !STANDALONE && foundCount() === 0 && window.FSAAInstall;
    view.innerHTML =
      '<section class="g-stage" id="g-stage"><div class="g-snow" aria-hidden="true"></div>' + guardianSVG(s.id, 'g-pop') + '</section>' +
      '<h2 class="g-title">' + esc(s.name) + '</h2>' +
      (already ? '<p class="g-note">' + icon('check') + ' Already in your passport</p>' : '') +
      '<div class="g-actions">' + btn('big', 'next', 'Play', 'data-go="challenge" data-arg="' + s.id + '"') +
      btn('light', 'camera', 'See me in the forest', 'data-cam="world" data-arg="' + s.id + '"') + '</div>' +
      (installFirst ? '<div class="g-card g-install">' + icon('phone') + '<p><strong>Add me to your phone first,</strong> so your passport is kept.</p>' +
        btn('light small', 'phone', 'How', 'data-install') + '</div>' : '');
    var g = view.querySelector('.gd');
    g.addEventListener('click', function () { g.classList.remove('hop'); void g.offsetWidth; g.classList.add('hop'); });
  };

  VIEWS.challenge = function (id) {
    var s = stopById(id), c = s.challenge, body = '';
    if (c.type === 'listen') {
      body = '<div class="g-timer" id="g-timer"><button type="button" class="g-ring" id="g-ring">' + icon('ear') + '<span id="g-secs">' + c.seconds + '</span></button></div>' +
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
    CURRENT = s;
  };

  function stamp(s) {
    var first = !state.found[s.id];
    if (first) state.found[s.id] = new Date().toISOString().slice(0, 10);
    save();
    if (first && navigator.storage && navigator.storage.persist) navigator.storage.persist();
    history.replaceState({ v: 'stamped', a: s.id }, '', HOME);
    VIEWS.stamped(s.id);
  }

  VIEWS.stamped = function (id) {
    var s = stopById(id), next = nextStop();
    view.innerHTML =
      '<section class="g-stage stamped" id="g-stage"><div class="g-stamp">' + guardianSVG(s.id) + '<span>Found!</span></div></section>' +
      '<h2 class="g-title">' + esc(s.name) + ' joined your passport</h2>' +
      '<div class="g-actions">' +
      '<a class="g-btn" href="' + BASE + s.story + '">' + icon('story') + '<span>Read my story</span></a>' +
      btn('light', 'selfie', 'Photo with me', 'data-cam="selfie" data-arg="' + s.id + '"') +
      btn('big', 'next', next ? 'Next clue' : 'My passport', 'data-go="home"') + '</div>';
    leaves(document.getElementById('g-stage'));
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
      if (id) go('stop', id); else document.getElementById('g-err').textContent = 'That code isn\'t on a sign. Try again!';
    });
  };

  VIEWS.code = function () {
    view.innerHTML = '<h2 class="g-title">' + icon('key') + ' Passport code</h2>' +
      '<p>Take a screenshot of this code. It brings your passport back on any phone. It only says which Guardians you found.</p>' +
      '<p class="g-code">' + passportCode() + '</p>' +
      '<h3>Got a code from before?</h3><form class="g-form" id="g-form"><input id="g-in" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Passport code" placeholder="FG-…">' +
      '<button class="g-btn" type="submit">' + icon('check') + '<span>Bring it back</span></button></form><p class="g-small" id="g-err" role="alert"></p>';
    document.getElementById('g-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var bits = readCode(document.getElementById('g-in').value);
      if (bits === null) { document.getElementById('g-err').textContent = 'That code doesn\'t look right. Check the letters and try again.'; return; }
      var today = new Date().toISOString().slice(0, 10);
      STOPS.forEach(function (s, i) { if (bits & (1 << i) && !state.found[s.id]) state.found[s.id] = today; });
      save().then(function () { toast('Passport restored'); go('home'); });
    });
  };

  VIEWS.memory = function () {
    allPhotos().then(function (ps) {
      ps.sort(function (a, b) { return b.id - a.id; });
      view.innerHTML = '<h2 class="g-title">' + icon('camera') + ' Memory Book</h2>' +
        (ps.length ? '<p class="g-small">Your photos stay on this phone. Tap Save to keep one in your photo album.</p><ul class="g-photos">' +
          ps.map(function (p) {
            return '<li><img alt="Photo with ' + esc((stopById(p.stop) || {}).name || 'a Guardian') + '" src="' + URL.createObjectURL(p.blob) + '">' +
              '<div class="g-row">' + btn('light small', 'save', 'Save', 'data-save="' + p.id + '"') + btn('light small', 'trash', 'Delete', 'data-del="' + p.id + '"') + '</div></li>';
          }).join('') + '</ul>'
          : '<p>No photos yet. After you find a Guardian, tap <strong>Photo with me</strong>.</p>') +
        '<div class="g-actions">' + btn('light', 'back', 'My passport', 'data-go="home"') + '</div>';
      view.querySelectorAll('[data-save]').forEach(function (b) {
        b.addEventListener('click', function () {
          var p = ps.filter(function (x) { return String(x.id) === b.getAttribute('data-save'); })[0];
          savePhoto(p.blob, 'forest-guardians-' + p.id + '.jpg');
        });
      });
      view.querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (confirm('Delete this photo?')) delPhoto(Number(b.getAttribute('data-del'))).then(function () { VIEWS.memory(); });
        });
      });
    });
  };

  VIEWS.certificate = function () {
    var today = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
    view.innerHTML = '<div class="g-cert" id="g-cert"><img src="' + BASE + '/img/icon-192.png" alt="" width="72" height="72">' +
      '<p class="g-eyebrow">Friends of the Saskatoon Afforestation Areas</p><h2>Forest Guardian</h2>' +
      '<p><input class="g-name" aria-label="First name (optional, not saved)" placeholder="Type a first name"></p>' +
      '<p>found every Guardian on the trail</p><div class="g-cert-row">' + STOPS.map(function (s) { return guardianSVG(s.id); }).join('') + '</div>' +
      '<p class="g-small">' + today + '</p></div>' +
      '<div class="g-actions">' + btn('big', 'print', 'Print', 'data-print') + btn('light', 'back', 'My passport', 'data-go="home"') + '</div>';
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
    var g = o.querySelector('.gd');
    if (g) g.addEventListener('click', function () { g.classList.remove('hop'); void g.offsetWidth; g.classList.add('hop'); });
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
          if (id) { if (navigator.vibrate) navigator.vibrate(60); go('stop', id); return; }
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
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, c.height - c.width * .06, c.width * .5, c.width * .06);
      x.fillStyle = '#fff'; x.fillText('Forest Guardians · friendsareas.ca', c.width * .02, c.height - c.width * .018);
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
    if (!b) return;
    if (b.hasAttribute('data-done')) { if (CURRENT) { var s = CURRENT; CURRENT = null; stamp(s); } }
    else if (b.hasAttribute('data-go')) go(b.getAttribute('data-go'), b.getAttribute('data-arg'));
    else if (b.hasAttribute('data-stop')) go('stop', b.getAttribute('data-stop'));
    else if (b.hasAttribute('data-cam')) openCamera(b.getAttribute('data-cam'), b.getAttribute('data-arg'));
    else if (b.hasAttribute('data-copy')) {
      var v = b.getAttribute('data-copy');
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast('Code copied'); }, function () { toast(v); });
    } else if (b.hasAttribute('data-print')) window.print();
    else if (b.hasAttribute('data-install') && window.FSAAInstall) window.FSAAInstall(true);
  });

  // ------------------------------------------------------------------ start
  openDB().then(function (db) {
    DB = db;
    return getKV('passport');
  }).then(function (p) {
    if (p && p.found) state = p;
    var stop = params.get('stop');
    if (stop && stopById(stop)) {
      history.replaceState({ v: 'home' }, '', HOME);
      go('stop', stop);
    } else {
      history.replaceState({ v: 'home' }, '', HOME + (params.get('season') ? '?season=' + params.get('season') : ''));
      VIEWS.home();
    }
  });
})();
