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
// Icons for buttons made here (same drawings as templates/icons.html)
var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
var ICO = {
  install: SVG + '<rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M12 7v7M9 11.5l3 3 3-3M10.5 18.5h3"/></svg>',
  menu: SVG + '<circle cx="12" cy="5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/></svg>',
  share: SVG + '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>',
  update: SVG + '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/></svg>'
};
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
  // a picture inside a button is part of the button (a quiz answer, a game tile): tapping it does what the button does.
  // The game's top bar and its "FSAA" back button too (Sanjeev, Dec 15 2026: "tapping the icon only opens the image").
  var SKIP = '.site-header, .site-footer, .brand, .logos, .logo, .cover, .pop.photo, .wpcards, .results, .credits-fold a[href^="http"], button, .g-zoombox, ' +
    '.g-home, .g-topbar, .g-welcometop, .g-tabs, .g-btn';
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
// A pop-up opened from inside another pop-up gets its own box on top; the one underneath is never changed, so closing the
// top one goes back to exactly what launched it (Sanjeev, Dec 16 2026: "open the page in the popup window without modifying
// the window contents that launched it").
function stackedDialog(cls, label) {
  var d = makeDialog(cls, label);
  d.addEventListener('close', function () { setTimeout(function () { d.remove(); }, 0); });
  return d;
}
function openCard(c) {
  var box = cardBox, inner = cardInner;
  if (document.querySelector('dialog[open]')) { box = stackedDialog('sheet', 'Details'); inner = box.querySelector('.pop-inner'); }
  else cardOpener = c;
  var h = c.querySelector('h3');
  inner.innerHTML = (h ? '<h2>' + h.innerHTML + '</h2>' : '') + c.querySelector('.pop-content').innerHTML;
  var dir = c.querySelector('.maplinks');
  if (dir && !inner.querySelector('.btn.dir')) inner.insertAdjacentHTML('beforeend', dir.outerHTML);   // its turn-sign, unless the pop-up has its own
  // copies don't get the fade-in-on-scroll, so show them now (the parking route folds were invisible in the pop-up)
  inner.querySelectorAll('.reveal').forEach(function (x) { x.classList.add('in'); });
  box.setAttribute('aria-label', h ? h.textContent : 'Details');
  openDialog(box);
  box.scrollTop = 0;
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
  var pageBox = makeDialog('sheet page', 'Page'), pageInner = pageBox.querySelector('.pop-inner');
  pageBox.addEventListener('close', function () { pageInner.innerHTML = ''; });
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
    var box = pageBox, inner = pageInner;
    if (document.querySelector('dialog[open]')) { box = stackedDialog('sheet page', 'Page'); inner = box.querySelector('.pop-inner'); }   // on top, never replacing what launched it
    inner.innerHTML = '<p class="loading">Loading…</p>';
    openDialog(box);
    fetch(a.href).then(function (r) { if (!r.ok) throw r; return r.text(); }).then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html'), main = doc.querySelector('main');
      if (!main) throw 0;
      main.querySelectorAll('script, .crumbs, nav.toc, .toc').forEach(function (x) { x.remove(); });
      inner.innerHTML = main.innerHTML + '<div class="buttons"><a class="btn sun go" href="' + a.href + '">Open page</a></div>';
      inner.querySelectorAll('a[href]').forEach(function (x) { if (external(x)) { x.target = '_blank'; x.rel = 'noopener'; } });
      inner.querySelectorAll('.reveal').forEach(function (x) { x.classList.add('in'); });
      var t2 = a.hash && inner.querySelector(a.hash.replace(/([^\w#-])/g, '\\$1'));
      if (t2) { t2.scrollIntoView(); if (t2.hasAttribute('data-pop')) openCard(t2); } else box.scrollTop = 0;
    }).catch(function () { location.href = a.href; });
  });
})();

// 3d. "Nearest SARCAN": a live Google map of the SARCAN depots in Saskatoon, in a pop-up in the same window.
//     The directions icon (turn sign) opens Google Maps, which picks the SARCAN nearest to the visitor (this site never asks
//     for or sees their location).
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-sarcan]');
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  cardInner.innerHTML = '<h2>Nearest SARCAN</h2><p class="eyebrow">SARCAN Drop and Go Number</p><p class="code sarcan-code">106100594</p>' +
    '<div class="gmap"><iframe src="https://maps.google.com/maps?q=SARCAN+Saskatoon&amp;z=11&amp;output=embed" ' +
    'title="Google map: SARCAN depots in Saskatoon" loading="lazy" allowfullscreen></iframe></div>' +
    '<div class="buttons maplinks"><a class="btn dir" href="https://www.google.com/maps/dir/?api=1&amp;destination=SARCAN&amp;travelmode=driving" ' +
    'target="_blank" rel="noopener" aria-label="Directions to SARCAN (Google Maps)" title="Directions to SARCAN (Google Maps)">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/><path d="M9 15v-3.5h5.5M12.5 9l2.5 2.5-2.5 2.5"/></svg></a></div>';
  cardBox.setAttribute('aria-label', 'Nearest SARCAN');
  cardOpener = a;
  openDialog(cardBox);
  cardBox.scrollTop = 0;
}, true);

// 3e. Volunteer ideas: tap the bubbles you like; the email button then opens an email to FSAA that lists them, and the
//     Text button a text message (Sanjeev, Dec 17 2026). Nothing is sent from the page: the visitor's own email app opens and they press send.
//     Each bubble shows a short label; FSAA's full words (data-idea) are what go into the email.
(function () {
  function pick(li) {
    li.setAttribute('aria-checked', li.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
    var box = li.closest('section') || document, mail = box.querySelector('[data-ideamail]');
    if (!mail) return;
    var on = box.querySelectorAll('[data-idea][aria-checked="true"]');
    var chosen = Array.prototype.map.call(on, function (x) { return x.getAttribute('data-idea') || x.textContent.replace(/\s+/g, ' ').trim(); });
    var to = mail.getAttribute('href').replace(/^mailto:([^?]*).*$/, '$1');
    var subject = on.length === 1 ? 'Volunteering: ' + on[0].textContent.trim() : on.length ? 'Volunteering: ' + on.length + ' ways to help' : 'Volunteering';
    var body = chosen.length ? 'Hello FSAA,\n\nI would like to help with:\n' + chosen.map(function (c) { return '- ' + c; }).join('\n') + '\n\nThank you.\n' : '';
    mail.setAttribute('href', 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + (body ? '&body=' + encodeURIComponent(body) : ''));
    mail.setAttribute('aria-label', chosen.length ? 'Email FSAA about the ' + chosen.length + ' ways you picked' : 'Email FSAA about volunteering');
    var sms = box.querySelector('[data-ideasms]');   // a text message lists the short labels
    if (sms) sms.setAttribute('href', sms.getAttribute('href').replace(/\?.*$/, '') + (on.length ? '?&body=' + encodeURIComponent('Hello FSAA, I would like to help with: ' +
      Array.prototype.map.call(on, function (x) { return x.textContent.trim(); }).join(', ') + '.') : ''));
    var n = mail.querySelector('.ideacount');
    if (n) { n.hidden = !chosen.length; n.textContent = chosen.length; }
  }
  function parts(a) {
    var h = a.getAttribute('href'), c = h.indexOf(':'), q = h.indexOf('?'), o = { to: decodeURIComponent(h.slice(c + 1, q < 0 ? h.length : q)), subject: '', body: '' };
    (q < 0 ? '' : h.slice(q + 1)).split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    return o;
  }
  // Email, call and text links open the visitor's own apps. A computer with no mail app set up does nothing at all with an
  // email link (Sanjeev, Dec 17 2026: "mailto: is not launching mail client"), and most computers can't call or text, so if
  // the page is still in front a moment later, a small card offers another way: Gmail, Outlook, Apple Mail or Copy for
  // email; the number and Copy for a call or text. Phones always have a dialler and messages, so calls and texts are left
  // alone there. This works for every email, call and text link on the site.
  var away = false, fine = !(navigator.maxTouchPoints > 0) || (window.matchMedia && matchMedia('(any-pointer: fine)').matches);   // a computer: no touch screen, or a mouse/trackpad
  function gone() { away = true; }
  window.addEventListener('blur', gone); window.addEventListener('pagehide', gone);
  document.addEventListener('visibilitychange', function () { if (document.hidden) gone(); });
  var MAILICO = SVG + '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>';
  var COPYICO = SVG + '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"/></svg>';
  function copyButton(inner, text) {
    var b = inner.querySelector('[data-copy]');
    b.addEventListener('click', function () {
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { b.querySelector('span').textContent = 'Copied'; },
        function () { var r = document.createRange(); r.selectNodeContents(inner); var s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    });
  }
  var COPY = '<button class="btn light" type="button" data-copy>' + COPYICO + '<span>Copy</span></button>';
  function mailCard(a) {
    var m = parts(a), e = encodeURIComponent, d = stackedDialog('sheet mailpick', 'Send the email'), inner = d.querySelector('.pop-inner');
    var gmail = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + e(m.to) + '&su=' + e(m.subject) + '&body=' + e(m.body);
    var outlook = 'https://outlook.live.com/mail/0/deeplink/compose?to=' + e(m.to) + '&subject=' + e(m.subject) + '&body=' + e(m.body);
    // Apple Mail has no web page that takes a filled-in email; on a Mac, iPhone or iPad an email link opens Apple Mail.
    inner.innerHTML = '<h2>' + m.to.replace('@', '<wbr>@') + '</h2><div class="buttons">' +
      '<a class="btn sun" href="' + gmail + '" target="_blank" rel="noopener">' + MAILICO + 'Gmail</a>' +
      '<a class="btn" href="' + outlook + '" target="_blank" rel="noopener">' + MAILICO + 'Outlook</a>' +
      '<a class="btn" href="' + a.getAttribute('href').replace(/"/g, '&quot;') + '">' + MAILICO + 'Apple Mail</a>' + COPY + '</div>';
    copyButton(inner, m.to + (m.subject ? '\nSubject: ' + m.subject : '') + (m.body ? '\n\n' + m.body : ''));
    openDialog(d);
  }
  function phoneCard(a) {
    var m = parts(a), n = m.to.replace(/\D/g, '').slice(-10), shown = n.length === 10 ? n.slice(0, 3) + '.' + n.slice(3, 6) + '.' + n.slice(6) : m.to;
    var d = stackedDialog('sheet mailpick', 'Call or text'), inner = d.querySelector('.pop-inner');
    inner.innerHTML = '<h2>' + shown + '</h2>' + '<div class="buttons">' + COPY + '</div>';
    copyButton(inner, shown + (m.body ? '\n\n' + m.body : ''));
    openDialog(d);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="mailto:"], a[href^="tel:"], a[href^="sms:"]');
    if (!a || a.closest('.mailpick') || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    var mail = a.getAttribute('href').indexOf('mailto:') === 0;
    if (!mail && !fine) return;
    away = false;
    setTimeout(function () { if (!away && !document.hidden && document.hasFocus()) (mail ? mailCard : phoneCard)(a); }, 1500);
  });
  document.addEventListener('click', function (e) { var li = e.target.closest && e.target.closest('[data-idea]'); if (li && !e.target.closest('a')) pick(li); });
  document.addEventListener('keydown', function (e) {
    var li = e.target.closest && e.target.closest('[data-idea]');
    if (li && e.target === li && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); pick(li); }
  });
})();

// 3z. The phone's own bars (Dec 18 2026; Sanjeev's Galaxy S23: "it hides the menu bars at the bottom. Fix it properly").
//     Android 15 can draw a page behind the status bar and the button bar. A phone that does so should report their size
//     (env(safe-area-inset-*)), but the S23's installed app did not, so the game's tab bar and the site's menu sat under the
//     button bar. Check it ourselves: if the page is nearly as tall as the whole screen, the bars must be on top of it, so
//     keep 48 px clear at the bottom (Android's button bar) and, if the page also starts at the very top, 28 px at the top.
//     A phone that reports its bars is left alone. Checked again on every resize and turn.
(function () {
  var root = document.documentElement;
  function check() {
    if (!/Android/i.test(navigator.userAgent)) return;
    var probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(probe);
    var cs = getComputedStyle(probe), envT = parseFloat(cs.paddingTop) || 0, envB = parseFloat(cs.paddingBottom) || 0;
    probe.remove();
    var tall = innerHeight >= innerWidth, screenH = tall ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    var gap = screenH - innerHeight;          // what the phone's bars take from the page, in CSS pixels
    var under = tall && gap < 40, top = tall && gap < 12;
    if (under && envB < 1) root.style.setProperty('--safe-b', '48px'); else root.style.removeProperty('--safe-b');
    if (top && envT < 1) root.style.setProperty('--safe-t', '28px'); else root.style.removeProperty('--safe-t');
    root.setAttribute('data-bars', [screenH, innerHeight, envT, envB, under ? 'under' : 'clear'].join(' '));   // for checking on a phone
  }
  check();
  addEventListener('resize', check);
  addEventListener('orientationchange', function () { setTimeout(check, 300); });
})();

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
    b.innerHTML = '<p><strong>New version</strong></p><button type="button" class="btn">' + ICO.update + 'Update</button>';
    b.querySelector('button').addEventListener('click', function () { location.reload(); });
    document.body.appendChild(b);
  }
  var ua = navigator.userAgent;
  var IOS = /iPhone|iPod/.test(ua), PHONE = IOS || /Android.+Mobile/.test(ua);   // phones only: no tablets, no computers
  var STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var KEY = 'fsaa-install-later', MONTH = 7 * 86400000;   // "not now" hides the banner for a week
  var deferred = null;
  // Chrome offers the install only when the app is NOT on the phone. So when it does, the app was uninstalled (or never added):
  // forget the "installed" mark (a date in the future, set below) so the offer comes back (Sanjeev, Dec 16 2026: "After uninstalling
  // the app, I reload the page but it does not ask me to install the app"). A "not now" (a date in the past) still waits its week.
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e;
    try { if (Number(localStorage.getItem(KEY) || 0) > Date.now()) localStorage.removeItem(KEY); } catch (er) {}
    document.dispatchEvent(new Event('fsaa-installable'));
    offer();
  });
  window.addEventListener('appinstalled', function () { hide(); try { localStorage.setItem(KEY, String(Date.now() + 23 * 86400000)); } catch (e) {} });   // a month
  var banner = null;
  function hide() { if (banner) { banner.remove(); banner = null; document.body.classList.remove('has-install'); } }
  function later() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} hide(); }
  function snoozed() { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < MONTH; } catch (e) { return false; } }
  function howTo() {
    var d = makeDialog('sheet install-help', 'Install');
    // Pictures of what to tap, not sentences (Sanjeev, Dec 16 2026). The words in bold are the phone's own menu words.
    var arrow = '<li class="istep-arrow" aria-hidden="true">&rarr;</li>';
    var steps = IOS
      ? '<ol class="install-steps icons"><li aria-label="Tap Share">' + ICO.share + '</li>' + arrow +
        '<li><strong>Add to Home Screen</strong></li>' + arrow + '<li><strong>Add</strong></li></ol>'
      : '<ol class="install-steps icons"><li aria-label="Tap the browser menu">' + ICO.menu + '</li>' + arrow +
        '<li><strong>Install app</strong></li></ol>';
    d.querySelector('.pop-inner').innerHTML = '<h2>' + ICO.install + 'Install</h2>' + steps;
    d.addEventListener('close', function () { d.remove(); });
    openDialog(d);
  }
  function install() {
    if (deferred && !IOS) {
      try { var r = deferred.prompt(); if (r && r.catch) r.catch(function () { deferred = null; howTo(); }); } catch (e) { howTo(); return; }   // the browser refused (no tap, or already asked): show the steps instead
      deferred.userChoice.then(function (c) { if (c.outcome === 'accepted') hide(); deferred = null; });
    } else howTo();
  }
  window.FSAAInstall = function () { if (!STANDALONE) install(); };   // used by the game's "Add to your phone" buttons
  window.FSAAInstalled = STANDALONE;
  window.FSAAPhone = PHONE;
  window.FSAACanPrompt = function () { return !!deferred; };   // the browser offers a real install (Chrome, Edge, Samsung; phones and computers)
  window.FSAAInstallLater = later; window.FSAAInstallSnoozed = snoozed;   // the game's own install card shares the "not now" week
  var offered = false;
  function offer() {
    if (offered || !PHONE || STANDALONE || !document.body.hasAttribute('data-install') || snoozed()) return;
    offered = true;
    setTimeout(function () {
      if (banner) return;
      banner = document.createElement('aside');
      banner.className = 'install-banner';
      banner.setAttribute('aria-label', 'Install Forest Guardians');
      banner.innerHTML = '<img src="' + BASE + '/img/icon-192.png" alt="" width="48" height="48">' +
        '<p><strong>Forest Guardians</strong><span>Works offline</span></p>' +
        '<button type="button" class="btn install-yes">' + ICO.install + 'Install</button><button type="button" class="install-no" aria-label="Not now">&times;</button>';
      document.body.appendChild(banner);
      document.body.classList.add('has-install');   // room at the bottom, so the banner never hides a button
      banner.querySelector('.install-yes').addEventListener('click', install);
      banner.querySelector('.install-no').addEventListener('click', later);
    }, 1500);
  }
  offer();
})();

// 7. Home: refresh the three newest posts of each FSAA WordPress blog live on every visit (News = stbarbebaker,
//    Stories = friendsafforestation; Sanjeev, Dec 17 2026). The build's snapshot shows first, and stays if offline.
//    WordPress.com answers with "no-store", so each visit gets the current posts; no scheduled job anywhere.
(function () {
  if (!window.fetch) return;
  var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function txt(h) { var d = document.createElement('div'); d.innerHTML = h || ''; return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  document.querySelectorAll('[data-wp]').forEach(function (box) {
    var blog = box.getAttribute('data-wp');
    if (!/^(stbarbebaker|friendsafforestation)\.wordpress\.com$/.test(blog)) return;
    var name = blog.split('.')[0], home = 'https://' + blog + '/';
    // each card's own FSAA photo, used when a post has no picture or its picture will not load
    var fall = [].map.call(box.querySelectorAll('img[data-fb]'), function (im) { return im.getAttribute('data-fb'); });
    function guard() { box.querySelectorAll('img[data-fb]').forEach(function (im) { im.onerror = function () { im.onerror = null; im.src = im.getAttribute('data-fb'); }; if (im.complete && !im.naturalWidth && im.src) im.onerror(); }); }
    guard();
    var API = 'https://public-api.wordpress.com/rest/v1.1/sites/' + blog + '/posts/?number=3&fields=title,URL,date,excerpt,content,featured_image';
    fetch(API, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var posts = d && d.posts ? d.posts.filter(function (p) { return (p.URL || '').indexOf(home) === 0; }) : [];
      if (!posts.length) return;
      box.innerHTML = posts.map(function (p, i) {
        var img = p.featured_image || ((p.content || '').match(/<img[^>]+src="([^"]+)"/) || [])[1] || '';
        img = img ? img.replace(/&amp;/g, '&').replace(/\?.*$/, '').replace(new RegExp('^https?://' + name + '\\.(?:files\\.)?wordpress\\.com/(?:wp-content/uploads/)?'), 'https://i0.wp.com/' + name + '.wordpress.com/wp-content/uploads/') + '?w=640' : (fall[i] || '');   // via i0.wp.com (see tools/wordpress.py)
        var ex = txt(p.excerpt).replace(/https?:\/\/\S+\s*/g, '').replace(/\s*(\[…\]|\[\.\.\.\]|…|Continue reading.*)$/, '…');
        if (ex.length > 220) ex = ex.slice(0, 220).replace(/\s+\S*$/, '') + '…';
        var day = (p.date || '').slice(0, 10);
        var nice = day ? M[+day.slice(5, 7) - 1] + ' ' + (+day.slice(8, 10)) + ', ' + day.slice(0, 4) : '';
        return '<li><a href="' + esc(p.URL) + '" target="_blank" rel="noopener"><img src="' + esc(img) + '" alt="" loading="lazy" data-fb="' + esc(fall[i] || '') + '">' +
          '<span class="wpbody"><time datetime="' + day + '">' + nice + '</time><strong>' + esc(txt(p.title)) + '</strong><span class="wpex">' + esc(ex) + '</span></span></a></li>';
      }).join('');
      guard();
    }).catch(function () {});
  });
})();

// 8. Search. The header button opens a search box in a pop-up (the /search/ page has the same box). The browser
//    downloads search.json once and matches words itself: no search service, nothing is sent anywhere.
//    Every word must match the start of a word on the page; accents don't matter (wahkohtowin finds wâhkôhtowin).
(function () {
  var btn = document.querySelector('.searchbtn');
  if (!btn || !window.fetch) return;
  var idx = btn.getAttribute('data-index'), news = btn.getAttribute('data-news'), root = idx.replace(/\/search\.json$/, ''), rows = null, loading = null;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var STOP = { the: 1, a: 1, an: 1, and: 1, of: 1, to: 1, in: 1, for: 1, on: 1, at: 1, is: 1, it: 1, with: 1, or: 1, by: 1 };
  function norm(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // Blog posts newer than the saved list (search-news.json, saved at each build): asked from WordPress.com when search opens,
  // one small request, so search always finds the latest posts with no scheduled job anywhere (Sanjeev, Dec 13 2026).
  // Same row shape and clean-up as tools/wp_index.py. If WordPress can't be reached, the saved list is used on its own.
  // Two blogs (Dec 15 2026): stbarbebaker = news and events, friendsafforestation = nature stories. Each is asked only for
  // posts newer than its own newest saved post.
  var WP = 'https://public-api.wordpress.com/rest/v1.1/sites/', BLOGS = { 'stbarbebaker.wordpress.com': 'News', 'friendsafforestation.wordpress.com': 'Stories' };
  function plain(h) { var d = document.createElement('div'); d.innerHTML = h || ''; return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  function newerFrom(blog, label, saved, have) {
    var pre = 'https://' + blog + '/';
    var last = saved.reduce(function (m, r) { return r[0].indexOf(pre) === 0 && r[5] > m ? r[5] : m; }, '');
    if (!last) return Promise.resolve([]);
    var q = '?number=100&fields=date,title,URL,excerpt&type=post&order_by=date&order=DESC&after=' + encodeURIComponent(last + 'T00:00:00');
    return fetch(WP + blog + '/posts/' + q).then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (d) {
      return (d.posts || []).filter(function (p) { return (p.URL || '').indexOf(pre) === 0 && !have[p.URL]; }).map(function (p) {
        var ex = plain(p.excerpt).replace(/https?:\/\/\S+\s*/g, '').replace(/\s*(\[…\]|\[\.\.\.\]|…|Continue reading.*)$/, '');
        if (ex.length > 300) ex = ex.slice(0, 300).replace(/\s+\S*$/, '') + '…';
        return [p.URL, plain(p.title) || (p.date || '').slice(0, 10), '', label, ex, (p.date || '').slice(0, 10)];
      });
    }).catch(function () { return []; });
  }
  // FSAA's Bluesky posts newer than the saved list (tools/social_index.py; Dec 18 2026): Bluesky's public API needs no
  // login. Same row shape and clean-up as social_index.py: own posts only, the first line as the title, the linked page's title searched too.
  var BSKY = 'friendsareas.bsky.social';
  function newerBsky(saved, have) {
    var last = saved.reduce(function (m, r) { return r[3] === 'Bluesky' && r[5] > m ? r[5] : m; }, '');
    if (!last) return Promise.resolve([]);
    var cut = function (t, n) { return t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…'; };
    return fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=' + BSKY + '&limit=30&filter=posts_no_replies')
      .then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (d) {
        return (d.feed || []).filter(function (it) { return !it.reason && it.post && it.post.author && it.post.author.handle === BSKY; }).map(function (it) {
          var p = it.post, rec = p.record || {}, raw = (rec.text || '').replace(/(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)+\/\S*/g, ' '), text = raw.replace(/\s+/g, ' ').trim();
          var ext = (p.embed && p.embed.external) || (rec.embed && rec.embed.external) || {}, linked = plain(ext.title || '');
          var u = 'https://bsky.app/profile/' + BSKY + '/post/' + p.uri.split('/').pop(), day = (rec.createdAt || '').slice(0, 10);
          if ((!text && !linked) || have[u] || day < last) return null;
          var words = text + (linked && text.indexOf(linked) < 0 ? ' · ' + linked : '');
          return [u, cut((raw.split('\n').filter(function (l) { return l.trim(); })[0] || '').replace(/\s+/g, ' ').trim() || linked, 110), '', 'Bluesky', cut(words, 300), day];
        }).filter(Boolean);
      }).catch(function () { return []; });
  }
  function newer(saved) {
    var have = {}; saved.forEach(function (r) { have[r[0]] = 1; });
    return Promise.all(Object.keys(BLOGS).map(function (b) { return newerFrom(b, BLOGS[b], saved, have); }).concat([newerBsky(saved, have)]))
      .then(function (l) { return [].concat.apply([], l); });
  }
  function load() {
    // the site's pages, plus FSAA's WordPress blog posts (the saved list topped up live with any newer posts; search still works without them)
    function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw r; return r.json(); }); }
    var blog = news ? get(news).catch(function () { return []; }).then(function (saved) { return newer(saved).then(function (fresh) { return fresh.concat(saved); }); }) : [];
    if (!loading) loading = Promise.all([get(idx), blog]).then(function (d) {
      rows = d[0].concat(d[1]).map(function (r) {
        var day = r[5] || '', when = day ? MON[+day.slice(5, 7) - 1] + ' ' + (+day.slice(8, 10)) + ', ' + day.slice(0, 4) : '';
        return { u: r[0], t: r[1], h: r[2], s: r[3] + (when ? ' · ' + when : ''), x: r[4], ext: /^https?:/.test(r[0]),
                 nt: norm(r[1]), nh: norm(r[2]), nx: norm(r[4]) };
      });
    });
    return loading;
  }
  function at(s, t) {                     // where t starts a word in s, or -1
    for (var i = s.indexOf(t); i >= 0; i = s.indexOf(t, i + 1)) if (i === 0 || !/[a-z0-9]/.test(s.charAt(i - 1))) return i;
    return -1;
  }
  function words(q) {
    var w = norm(q).split(/[^a-z0-9]+/).filter(Boolean), keep = w.filter(function (x) { return !STOP[x]; });
    return (keep.length ? keep : w).filter(function (x, i, a) { return a.indexOf(x) === i; });
  }
  function marked(orig, ns, terms) {      // orig with every matched word start wrapped in <mark>
    var spans = [];
    terms.forEach(function (t) {
      for (var i = ns.indexOf(t); i >= 0; i = ns.indexOf(t, i + 1)) if (i === 0 || !/[a-z0-9]/.test(ns.charAt(i - 1))) spans.push([i, i + t.length]);
    });
    spans.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', pos = 0;
    spans.forEach(function (s) { if (s[0] < pos) return; out += esc(orig.slice(pos, s[0])) + '<mark>' + esc(orig.slice(s[0], s[1])) + '</mark>'; pos = s[1]; });
    return out + esc(orig.slice(pos));
  }
  function snippet(r, terms) {
    var first = -1;
    terms.forEach(function (t) { var i = at(r.nx, t); if (i >= 0 && (first < 0 || i < first)) first = i; });
    var a = Math.max(0, first - 70);
    if (a > 0) { var sp = r.x.indexOf(' ', a); a = sp > 0 && sp < first ? sp + 1 : a; }
    var b = Math.min(r.x.length, a + 200), sp2 = r.x.lastIndexOf(' ', b);
    if (b < r.x.length && sp2 > first) b = sp2;
    return (a > 0 ? '… ' : '') + marked(r.x.slice(a, b), r.nx.slice(a, b), terms) + (b < r.x.length ? ' …' : '');
  }
  function find(q) {
    var terms = words(q), phrase = norm(q).trim(), pages = {}, list = [];
    if (!terms.length) return { terms: terms, list: [] };
    rows.forEach(function (r) {
      var score = 0, part = r.u.indexOf('#') >= 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], ti = at(r.nt, t), hi = at(r.nh, t), xi = at(r.nx, t);
        if (ti < 0 && hi < 0 && xi < 0) return;
        score += (ti >= 0 ? (part ? 3 : 10) : 0) + (hi >= 0 ? 6 : 0) + (xi >= 0 ? 2 : 0);   // a title match counts most on the page itself
      }
      if (terms.length > 1 || phrase.length > 2) score += (r.nt.indexOf(phrase) >= 0 ? (part ? 4 : 15) : 0) + (r.nh.indexOf(phrase) >= 0 ? 8 : 0) + (r.nx.indexOf(phrase) >= 0 ? 4 : 0);
      if (r.nt === phrase && !part) score += 20;
      if (r.ext) score *= 0.6;                // a blog post ranks just below a page of the site that matches as well
      var page = r.u.split('#')[0], p = pages[page];
      if (!p) { p = pages[page] = { best: r, score: score, n: 0 }; list.push(p); }
      else if (score > p.score) { p.best = r; p.score = score; }
      p.n++;
    });
    list.forEach(function (p) { p.rank = p.score + Math.min(p.n - 1, 5); });
    list.sort(function (a, b) { return b.rank - a.rank || a.best.u.length - b.best.u.length; });
    return { terms: terms, list: list };
  }
  function widget(box) {
    var form = box.querySelector('.searchbox'), input = form.querySelector('input'), count = box.querySelector('.search-count'),
        out = box.querySelector('.results'), timer = null;
    function run() {
      var q = input.value.trim();
      if (!q) { out.innerHTML = ''; count.textContent = ''; return; }
      if (!rows) { count.textContent = 'Loading…'; load().then(run, function () { count.textContent = 'Search needs an internet connection.'; }); return; }
      var res = find(q), shown = res.list.slice(0, 40);
      count.textContent = res.list.length ? res.list.length + (res.list.length === 1 ? ' result' : ' results') : 'Nothing found';
      out.innerHTML = shown.map(function (p) {
        var r = p.best;
        return '<li><a class="go" href="' + esc(r.ext ? r.u : root + r.u) + '"' + (r.ext ? ' target="_blank" rel="noopener"' : '') + '>' + (r.s ? '<span class="rsec">' + esc(r.s) + '</span>' : '') +
          '<strong>' + marked(r.t, r.nt, res.terms) + '</strong>' +
          (r.h ? '<span class="rpart">' + marked(r.h, r.nh, res.terms) + '</span>' : '') +
          (r.x ? '<span class="rsnip">' + snippet(r, res.terms) + '</span>' : '') + '</a></li>';
      }).join('');
      if (box.id !== 'searchpop' && history.replaceState) history.replaceState(null, '', '?q=' + encodeURIComponent(q));
    }
    input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 140); });
    input.addEventListener('focus', load, { once: true });
    form.addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(timer); run(); });
    out.addEventListener('click', function (e) {             // a result on this same page: close the box and go to that part
      var a = e.target.closest('a');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      if (a.target) return;                                  // a blog post opens in a new tab; the search stays open here
      document.querySelectorAll('dialog[open]').forEach(function (d) { d.close(); });
      if (a.pathname !== location.pathname) return;
      e.preventDefault();
      var t = a.hash && document.getElementById(decodeURIComponent(a.hash.slice(1)));
      if (a.hash && location.hash !== a.hash) location.hash = a.hash; else fromHash();
      (t || document.body).scrollIntoView();
    });
    return { input: input, run: run };
  }
  // the search page
  var here = document.querySelector('main .searchbox');
  if (here) {
    var w = widget(here.parentNode), q = new URLSearchParams(location.search).get('q');
    if (q) { w.input.value = q; w.run(); } else w.input.focus();
  }
  // the pop-up from the header button (or the / key)
  var pop = null, pw = null;
  function open() {
    if (!pop) {
      pop = makeDialog('sheet searchpop', 'Search');
      pop.id = 'searchpop';
      pop.querySelector('.pop-inner').innerHTML = '<h2>Search</h2>' + '<form class="searchbox" action="' + btn.getAttribute('href') + '" role="search">' +
        '<input type="search" name="q" aria-label="Search this website" placeholder="Search" autocomplete="off" enterkeyhint="search">' +
        '<button class="btn" type="submit">Search</button></form><p class="search-count" aria-live="polite"></p><ol class="results"></ol>';
      pw = widget(pop);
    }
    openDialog(pop);
    pw.input.focus();
    pw.input.select();
    load().catch(function () {});
  }
  btn.addEventListener('click', function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button || here) return;
    e.preventDefault();
    open();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
    e.preventDefault();
    if (here) here.querySelector('input').focus(); else open();
  });
})();

