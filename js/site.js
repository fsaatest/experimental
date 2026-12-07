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
