// Small and optional: every page works without it.
// 1. Keeps the "days until the 50th" number current.
document.querySelectorAll('[data-countdown]').forEach(function (el) {
  var target = new Date(el.getAttribute('data-countdown') + 'T00:00:00');
  var days = Math.ceil((target - new Date()) / 86400000);
  if (days >= 0) el.textContent = days.toLocaleString();
});
// 2. Gently fades cards, photos and quotes in as they scroll into view (skipped if the reader prefers less motion).
(function () {
  var els = document.querySelectorAll('.card, .row, .tile, .quote, .event, .gallery figure, .solo, .embed, .fold, .panel');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach(function (el, i) {
    el.classList.add('reveal');
    el.style.transitionDelay = (i % 4) * 60 + 'ms';
    io.observe(el);
  });
})();
// 3. Pop-ups. Built on <dialog>, so Esc closes them, focus stays inside, and a photo pop-up can open on top of a card pop-up.
document.documentElement.classList.add('js');
function makeDialog(cls, label) {
  var d = document.createElement('dialog');
  d.className = 'pop ' + cls;
  d.setAttribute('aria-label', label);
  d.innerHTML = '<button class="pop-close" aria-label="Close">&times;</button><div class="pop-inner"></div>';
  d.querySelector('.pop-close').addEventListener('click', function () { d.close(); });
  d.addEventListener('click', function (e) { if (e.target === d) d.close(); });   // tap outside the box closes it
  d.addEventListener('close', function () { if (!document.querySelector('dialog[open]')) document.body.classList.remove('lb-on'); });
  document.body.appendChild(d);
  return d;
}
function openDialog(d) {
  if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  document.body.classList.add('lb-on');
}

// 3a. Every photo opens in a pop-up (never a new page). Arrows step through the photos around it; a photo that
//     used to link to another page keeps that link as an "Open link" button in the pop-up.
(function () {
  var IMG = /\.(jpe?g|png|gif|webp)(\?.*)?$/i;
  var SKIP = '.site-header, .site-footer, .brand, .logos, .logo, .cover, .pop.photo, .credits-fold a[href^="http"]';
  var box = makeDialog('photo', 'Photo'), inner = box.querySelector('.pop-inner');
  inner.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure><div class="pop-links"></div>' +
    '<button class="lb-prev" aria-label="Previous photo">&#8249;</button><button class="lb-next" aria-label="Next photo">&#8250;</button>';
  var img = inner.querySelector('img'), cap = inner.querySelector('figcaption'), links = inner.querySelector('.pop-links');
  var list = [], cur = 0;
  function toImage(a) { return a && IMG.test(a.getAttribute('href') || ''); }
  function usable(im) { return !im.closest(SKIP) && (toImage(im.closest('a[href]')) || im.naturalWidth === 0 || im.naturalWidth >= 120); }
  function full(im) { var a = im.closest('a[href]'); return a && IMG.test(a.getAttribute('href')) ? a.getAttribute('href') : (im.currentSrc || im.src); }
  function show(i) {
    cur = (i + list.length) % list.length;
    var im = list[cur], a = im.closest('a[href]'), src = full(im);
    img.src = src; img.alt = im.alt || '';
    var fc = im.closest('figure') && im.closest('figure').querySelector('figcaption');
    cap.textContent = fc ? fc.textContent : '';
    var h = '<a class="btn light" href="' + src + '" target="_blank" rel="noopener">Full size</a>';
    if (a && !IMG.test(a.getAttribute('href'))) h += '<a class="btn" href="' + a.getAttribute('href') + '"' + (/^https?:/.test(a.getAttribute('href')) ? ' target="_blank" rel="noopener"' : '') + '>Open link</a>';
    links.innerHTML = h;
    inner.querySelector('.lb-prev').hidden = inner.querySelector('.lb-next').hidden = list.length < 2;
  }
  // a plain text link straight to a picture also opens in the pop-up
  var solo = document.createElement('img');
  document.addEventListener('click', function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (a && toImage(a) && !a.querySelector('img') && !a.closest(SKIP)) {
      e.preventDefault(); e.stopPropagation();
      list = [solo]; cur = 0; img.src = a.href; img.alt = a.textContent.trim(); cap.textContent = a.textContent.trim();
      links.innerHTML = '<a class="btn light" href="' + a.href + '" target="_blank" rel="noopener">Full size</a>';
      inner.querySelector('.lb-prev').hidden = inner.querySelector('.lb-next').hidden = true;
      openDialog(box); return;
    }
    var im = e.target.closest && e.target.closest('img');
    if (!im || !usable(im)) return;
    var scope = im.closest('dialog') || document.querySelector('main') || document.body;
    list = Array.prototype.filter.call(scope.querySelectorAll('img'), usable);
    e.preventDefault(); e.stopPropagation();
    show(Math.max(0, list.indexOf(im)));
    openDialog(box);
  }, true);
  inner.querySelector('.lb-prev').onclick = function () { show(cur - 1); };
  inner.querySelector('.lb-next').onclick = function () { show(cur + 1); };
  box.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') show(cur - 1);
    else if (e.key === 'ArrowRight') show(cur + 1);
  });
  box.addEventListener('close', function () { img.src = ''; });
})();

// 3b. Cards with more inside: tapping the card opens its full text, photos and map in a pop-up in the same window.
//     A button or link on the card still does its own job. A link to #p1 (etc.) opens that card.
var cardBox = makeDialog('sheet', 'Details'), cardInner = cardBox.querySelector('.pop-inner'), cardOpener = null;
cardBox.addEventListener('close', function () { cardInner.innerHTML = ''; if (cardOpener && cardOpener.focus) cardOpener.focus(); });
function openCard(c) {
  cardOpener = c;
  var h = c.querySelector('h3');
  cardInner.innerHTML = (h ? '<h2>' + h.innerHTML + '</h2>' : '') + c.querySelector('.pop-content').innerHTML;
  var dir = c.querySelector('.maplinks');
  if (dir) cardInner.insertAdjacentHTML('beforeend', dir.outerHTML);
  cardBox.setAttribute('aria-label', h ? h.textContent : 'Details');
  openDialog(cardBox);
  cardBox.scrollTop = 0;
}
document.addEventListener('click', function (e) {
  var c = e.target.closest && e.target.closest('[data-pop]');
  if (c && !e.target.closest('a, button, iframe')) openCard(c);
});
document.addEventListener('keydown', function (e) {
  var c = e.target.closest && e.target.closest('[data-pop]');
  if (c && e.target === c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openCard(c); }
});
function fromHash() { var c = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (c && c.hasAttribute('data-pop')) openCard(c); }
window.addEventListener('hashchange', fromHash);
fromHash();

// 3c. Links. Any link to another website opens in a new tab. A link inside a card or a pop-up that goes to another
//     page of this site opens that page in a pop-up in the same window (with a button to go to the full page).
(function () {
  var pageBox = makeDialog('sheet page', 'Page'), inner = pageBox.querySelector('.pop-inner');
  pageBox.addEventListener('close', function () { inner.innerHTML = ''; });
  function external(a) { return a.hostname && a.hostname !== location.hostname && /^https?:$/.test(a.protocol); }
  document.querySelectorAll('main a[href], footer a[href]').forEach(function (a) {
    if (external(a)) { a.target = '_blank'; a.rel = 'noopener'; }
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    if (external(a)) { a.target = '_blank'; a.rel = 'noopener'; return; }
    var inCard = a.closest('dialog.pop, [data-pop], .tile, .pcard, .card .body p, .notice, .contactcard, .sdgchips');
    if (!inCard || a.hostname !== location.hostname || a.classList.contains('go') || (a.classList.contains('btn') && !a.closest('dialog.pop'))) return;
    var path = a.pathname;
    if (/\.(pdf|jpe?g|png|gif|webp|mp3|mp4|ics|docx?|xlsx?)$/i.test(path)) { if (!/\.(jpe?g|png|gif|webp)$/i.test(path)) a.target = '_blank'; return; }
    if (path === location.pathname) {             // same page: close the pop-up and go to that part
      if (a.hash) { e.preventDefault(); document.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); }); location.hash = a.hash; fromHash(); var t = document.getElementById(a.hash.slice(1)); if (t) t.scrollIntoView(); }
      return;
    }
    e.preventDefault();
    inner.innerHTML = '<p class="loading">Loading…</p>';
    openDialog(pageBox);
    fetch(a.href).then(function (r) { if (!r.ok) throw r; return r.text(); }).then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html'), main = doc.querySelector('main');
      if (!main) throw 0;
      main.querySelectorAll('script, .crumbs, nav.toc, .toc').forEach(function (x) { x.remove(); });
      inner.innerHTML = main.innerHTML + '<div class="buttons"><a class="btn sun go" href="' + a.href + '">Go to this page</a></div>';
      inner.querySelectorAll('a[href]').forEach(function (x) { if (external(x)) { x.target = '_blank'; x.rel = 'noopener'; } });
      inner.querySelectorAll('.reveal').forEach(function (x) { x.classList.add('in'); });
      var t2 = a.hash && inner.querySelector(a.hash.replace(/([^\w#-])/g, '\\$1'));
      if (t2) { t2.scrollIntoView(); if (t2.hasAttribute('data-pop')) openCard(t2); } else pageBox.scrollTop = 0;
    }).catch(function () { location.href = a.href; });
  });
})();

// 3d. "Nearest SARCAN": a live Google map of the SARCAN depots in Saskatoon, in a pop-up in the same window.
//     "Directions in Google Maps" opens Google Maps, which picks the SARCAN nearest to the visitor (this site never asks
//     for or sees their location).
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-sarcan]');
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  cardInner.innerHTML = '<h2>Nearest SARCAN</h2><p class="eyebrow">SARCAN Drop and Go Number</p><p class="code sarcan-code">106100594</p>' +
    '<div class="gmap"><iframe src="https://maps.google.com/maps?q=SARCAN+Saskatoon&amp;z=11&amp;output=embed" ' +
    'title="Google map: SARCAN depots in Saskatoon" loading="lazy" allowfullscreen></iframe></div>' +
    '<div class="buttons maplinks"><a class="btn" href="https://www.google.com/maps/dir/?api=1&amp;destination=SARCAN&amp;travelmode=driving" ' +
    'target="_blank" rel="noopener"><span aria-hidden="true">&#x2197;</span> Directions in Google Maps</a></div>';
  cardBox.setAttribute('aria-label', 'Nearest SARCAN');
  cardOpener = a;
  openDialog(cardBox);
  cardBox.scrollTop = 0;
}, true);

// 4. "Apple or Outlook" calendar button: point the webcal:// link at this server (so the preview works too).
document.querySelectorAll('[data-webcal]').forEach(function (a) {
  if (location.protocol.indexOf('http') === 0) a.href = 'webcal://' + location.host + a.getAttribute('data-webcal');
});

// 5. The site works as an app: offline support (service worker) and, on phones only, an "add to your phone" banner.
(function () {
  var me = document.currentScript && document.currentScript.src;
  var BASE = me ? new URL(me).pathname.replace(/\/js\/site\.js$/, '') : '';   // '' live, '/experimental' on the preview
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    // Updates: look for a new version on every visit and whenever the app comes back to the screen (an installed app is often
    // resumed, not reopened). The new version installs itself in the background; this page still runs the old code, so say so.
    var hadOld = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register(BASE + '/sw.js', { scope: BASE + '/' }).then(function (reg) {
      reg.update().catch(function () {});
      document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
    }).catch(function () {});
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadOld) updated(); });
  }
  function updated() {
    if (document.querySelector('.update-banner')) return;
    var b = document.createElement('aside');
    b.className = 'update-banner'; b.setAttribute('role', 'status');
    b.innerHTML = '<p><strong>A new version is ready</strong></p><button type="button" class="btn">Update now</button>';
    b.querySelector('button').addEventListener('click', function () { location.reload(); });
    document.body.appendChild(b);
  }
  var ua = navigator.userAgent;
  var IOS = /iPhone|iPod/.test(ua), PHONE = IOS || /Android.+Mobile/.test(ua);   // phones only: no tablets, no computers
  var STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var KEY = 'fsaa-install-later', MONTH = 7 * 86400000;   // "not now" hides the banner for a week
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', function () { hide(); try { localStorage.setItem(KEY, String(Date.now() + 23 * 86400000)); } catch (e) {} });   // a month
  var banner = null;
  function hide() { if (banner) { banner.remove(); banner = null; document.body.classList.remove('has-install'); } }
  function later() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} hide(); }
  function snoozed() { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < MONTH; } catch (e) { return false; } }
  function howTo() {
    var d = makeDialog('install-help', 'Add to your phone');
    var steps = IOS
      ? '<ol class="install-steps"><li>In <strong>Safari</strong>, tap the <strong>Share</strong> button <span class="ios-share" aria-hidden="true"></span> at the bottom of the screen.</li>' +
        '<li>Scroll down and tap <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong>. The forest icon is now on your phone.</li></ol>'
      : '<ol class="install-steps"><li>Tap the browser menu <strong>&#8942;</strong> (top right).</li><li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li></ol>';
    d.querySelector('.pop-inner').innerHTML = '<h2>Add Forest Guardians to your phone</h2>' + steps +
      '<p>Then open it from the forest icon. Your passport and photos stay on your phone.</p>';
    d.addEventListener('close', function () { d.remove(); });
    openDialog(d);
  }
  function install() {
    if (deferred && !IOS) {
      deferred.prompt();
      deferred.userChoice.then(function (c) { if (c.outcome === 'accepted') hide(); deferred = null; });
    } else howTo();
  }
  window.FSAAInstall = function () { if (!STANDALONE) install(); };   // used by the game's "Add to your phone" buttons
  window.FSAAInstalled = STANDALONE;
  window.FSAAPhone = PHONE;
  if (!PHONE || STANDALONE || !document.body.hasAttribute('data-install') || snoozed()) return;
  setTimeout(function () {
    banner = document.createElement('aside');
    banner.className = 'install-banner';
    banner.setAttribute('aria-label', 'Add to your phone');
    banner.innerHTML = '<img src="' + BASE + '/img/icon-192.png" alt="" width="48" height="48">' +
      '<p><strong>Add Forest Guardians to your phone</strong><span>Works on the trail, even without signal.</span></p>' +
      '<button type="button" class="btn install-yes">Add</button><button type="button" class="install-no" aria-label="Not now">&times;</button>';
    document.body.appendChild(banner);
    document.body.classList.add('has-install');   // room at the bottom, so the banner never hides a button
    banner.querySelector('.install-yes').addEventListener('click', install);
    banner.querySelector('.install-no').addEventListener('click', later);
  }, 1500);
})();

// 7. Home: refresh the three newest WordPress news posts live (the build's snapshot shows first, and stays if offline)
(function () {
  var box = document.querySelector('[data-wp]');
  if (!box || !window.fetch) return;
  // each card's own FSAA photo, used when a post has no picture or its picture will not load
  var fall = [].map.call(box.querySelectorAll('img[data-fb]'), function (im) { return im.getAttribute('data-fb'); });
  function guard() { box.querySelectorAll('img[data-fb]').forEach(function (im) { im.onerror = function () { im.onerror = null; im.src = im.getAttribute('data-fb'); }; if (im.complete && !im.naturalWidth && im.src) im.onerror(); }); }
  guard();
  var API = 'https://public-api.wordpress.com/rest/v1.1/sites/stbarbebaker.wordpress.com/posts/?number=3&fields=title,URL,date,excerpt,content,featured_image';
  function txt(h) { var d = document.createElement('div'); d.innerHTML = h || ''; return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  fetch(API).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.posts || !d.posts.length) return;
    box.innerHTML = d.posts.map(function (p, i) {
      var img = p.featured_image || ((p.content || '').match(/<img[^>]+src="([^"]+)"/) || [])[1] || '';
      img = img ? img.replace(/&amp;/g, '&').replace(/\?.*$/, '') + '?w=640' : (fall[i] || '');
      var ex = txt(p.excerpt).replace(/https?:\/\/\S+\s*/g, '').replace(/\s*(\[…\]|\[\.\.\.\]|…|Continue reading.*)$/, '…');
      if (ex.length > 220) ex = ex.slice(0, 220).replace(/\s+\S*$/, '') + '…';
      var day = (p.date || '').slice(0, 10), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      var nice = day ? M[+day.slice(5, 7) - 1] + ' ' + (+day.slice(8, 10)) + ', ' + day.slice(0, 4) : '';
      if (!/^https:\/\/stbarbebaker\.wordpress\.com\//.test(p.URL)) return '';
      return '<li><a href="' + esc(p.URL) + '" target="_blank" rel="noopener"><img src="' + esc(img) + '" alt="" loading="lazy" data-fb="' + esc(fall[i] || '') + '">' +
        '<span class="wpbody"><time datetime="' + day + '">' + nice + '</time><strong>' + esc(txt(p.title)) + '</strong><span class="wpex">' + esc(ex) + '</span></span></a></li>';
    }).join('');
    guard();
  }).catch(function () {});
})();
