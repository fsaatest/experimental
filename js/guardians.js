// Forest Guardians: a trail game inside friendsareas.ca. Demo, Dec 2026.
// Everything stays on the phone: progress and photos in IndexedDB, nothing is sent anywhere, no names. Location is used only
// while the map is open (the dot, "a Guardian is near", metres walked) and is never stored or sent. Map: OpenStreetMap (tools/osm_map.py).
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

  // ------------------------------------------------------------------ explorers: up to six people (and dogs) on one phone, each with a picture
  // and, if the family wants, a name and their own photo (Sanjeev, Dec 16 2026). Names and photos stay on this phone: they are never
  // uploaded, never put on a share card, and never in the passport code.
  var PETS = [
    { c: '#2f7d4f', i: 'leaf' }, { c: '#c2562b', i: 'paw' }, { c: '#5a4fcf', i: 'feather' },
    { c: '#c94a7c', i: 'flower' }, { c: '#8a5a2b', i: 'acorn' }, { c: '#1f7fa3', i: 'drop' }
  ];
  var MAX_EXPLORERS = 6;   // one per buddy picture (Sanjeev, Dec 16 2026: a parent, a partner, the kids, the dog)
  var store = { v: 2, cur: 0, explorers: [] };
  function newExplorer(pet) { return fill({ pet: pet }); }
  function fill(x) {   // every record an explorer keeps (older passports get the new ones empty)
    if (!x.id) x.id = Math.random().toString(36).slice(2, 10);   // stays the same when someone else is removed (the report uses it)
    if (typeof x.name !== 'string') x.name = '';   // optional, typed by the family; stays on this phone, never on a share card
    ['found', 'plays', 'cards', 'quiz', 'qdone', 'adone', 'walk', 'snaps', 'qday', 'fvisit', 'spots', 'sits', 'wmin', 'ft', 'bseen', 'trips', 'rounds', 'chal', 'lastch'].forEach(function (k) { if (!x[k] || typeof x[k] !== 'object') x[k] = {}; });
    if (!Array.isArray(x.visits)) x.visits = [];
    if (x.age === 'g69') x.age = 'g68'; else if (x.age === 'g10') x.age = 'adult';   // the five age groups became four
    Object.keys(x.cards).forEach(function (id) { if (!speciesById(id)) delete x.cards[id]; });
    var old = new Date(Date.now() - TRIP_KEEP * 86400000).toISOString().slice(0, 10);
    Object.keys(x.trips).forEach(function (f) { if (!x.trips[f] || x.trips[f].d < old) delete x.trips[f]; });   // a paused trip waits a month   // cards taken out of the deck (Dec 15 2026: sparrow, wormwood)
    if (x.quest && x.quest.acts && !x.plan) x.plan = { d: x.quest.d, acts: x.quest.acts, done: x.quest.done || {} };   // missions used to live on the quest
    if (x.plan && !x.plan.pid) { x.plan.pid = x.plan.d; x.plan.last = x.plan.d; }   // a plan used to last one day: its missions were kept under the date
    return x;
  }
  function me() { return store.explorers[store.cur]; }
  function save() { if (store.explorers.length) { var sx = me(); if (sx.plan && curPlan()) sx.plan.last = today(); checkMissions(); shareNow(); logOuting(); drawBar(); } return setKV('passport', store); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function migrate(p) {   // the first demo kept one passport: { found: { stop: date } }
    if (p && p.explorers && p.explorers.length) {
      var older = p.explorers.some(function (e) { return !e.id; }) || !Array.isArray(p.outings);
      store = p; store.explorers.forEach(fill); if (store.cur >= store.explorers.length) store.cur = 0;
      if (!Array.isArray(store.outings)) store.outings = [];
      if (store.with && store.with.d === today() && !store.askd) store.askd = today();   // older passports: today's group was already picked
      if (older) setKV('passport', store);   // keep the new ids, so the report can tell people apart from now on
      return;
    }
    var x = newExplorer(0);
    if (p && p.found) Object.keys(p.found).forEach(function (id) {
      var d = p.found[id], s = seasonOfMonth(Number(String(d).slice(5, 7)) - 1);
      x.found[id] = {}; x.found[id][s] = d;
    });
    store = { v: 2, cur: 0, explorers: [x], outings: [] };
  }

  // ------------------------------------------------------------------ out together (Sanjeev, Dec 16 2026: "I may visit as a parent or self or with partner or with dog.
  // I should be able to maintain profiles for all of them, a group of them, or individually"). One person holds the phone; everyone ticked
  // as "with me today" gets the same stamps, cards, kilometres and forest minutes. A dog gets the walking and the forest time only.
  var SHARE = ['found', 'plays', 'cards', 'quiz', 'qdone', 'adone', 'walk', 'snaps', 'qday', 'fvisit', 'spots', 'sits', 'wmin', 'ft', 'bseen', 'visits', 'rounds', 'chal', 'lastch'];
  var SHARE_DOG = ['walk', 'fvisit', 'sits', 'wmin', 'ft', 'bseen', 'visits'];
  var ADDUP = { plays: 1, walk: 1, snaps: 1, qday: 1, sits: 1, wmin: 1, ft: 1 };   // counters: the others get the difference added on
  var SNAP = null, SNAPCUR = -1;
  function together() {   // everyone out together, the player included ([] when playing alone). The group stays from day to day;
    var w = store.with;      // the first time the game opens each day it asks "Who's coming today?" with last time's group ticked
    return w ? w.ids.filter(function (i) { return store.explorers[i]; }) : [];
  }
  function along() { return together().filter(function (i) { return i !== store.cur; }); }
  function snapOf(x) { var o = {}; SHARE.forEach(function (k) { o[k] = x[k]; }); return JSON.stringify(o); }
  function addNew(was, now, to, add) {   // put into `to` whatever is new in `now` since `was`
    Object.keys(now).forEach(function (k) {
      var a = was ? was[k] : undefined, b = now[k];
      if (Array.isArray(b)) {
        var old = Array.isArray(a) ? a : [];
        b.forEach(function (v) { if (old.indexOf(v) < 0) { if (!Array.isArray(to[k])) to[k] = []; if (to[k].indexOf(v) < 0) to[k].push(v); } });
      } else if (b && typeof b === 'object') {
        var sub = to[k] && typeof to[k] === 'object' ? to[k] : {};
        addNew(a && typeof a === 'object' ? a : null, b, sub, add);
        if (Object.keys(sub).length) to[k] = sub;
      } else if (a !== b) {
        if (add && typeof b === 'number') to[k] = (Number(to[k]) || 0) + Math.max(0, b - (Number(a) || 0));
        else if (to[k] === undefined) to[k] = b;
      }
    });
  }
  function addVisits(was, now, to) {   // diary lines: the day, its forests and its Guardians
    now.forEach(function (v) {
      var o = (was || []).filter(function (u) { return u.d === v.d; })[0];
      if (o && JSON.stringify(o) === JSON.stringify(v)) return;
      var t = to.filter(function (u) { return u.d === v.d; })[0];
      if (!t) { t = { d: v.d, t: v.t, stops: [], f: [] }; to.push(t); }
      if (!t.stops) t.stops = [];
      if (!t.f) t.f = [];
      (v.stops || []).forEach(function (id) { if (t.stops.indexOf(id) < 0) t.stops.push(id); });
      (v.f || []).forEach(function (f) { if (t.f.indexOf(f) < 0) t.f.push(f); });
    });
  }
  function shareNow() {   // save() calls this: pass on what the player did since the last save
    var x = me();
    if (!x) return;
    var snap = snapOf(x);
    if (SNAPCUR === store.cur && SNAP && SNAP !== snap) {
      var was = JSON.parse(SNAP);
      along().forEach(function (i) {
        var y = store.explorers[i];
        (y.age === 'dog' ? SHARE_DOG : SHARE).forEach(function (k) {
          if (k === 'visits') addVisits(was.visits, x.visits, y.visits);
          else addNew(was[k], x[k], y[k], ADDUP[k]);
        });
      });
    }
    SNAP = snap; SNAPCUR = store.cur;
  }
  function setTogether(ids) { store.with = ids.length > 1 ? { d: today(), ids: ids } : null; }

  // ------------------------------------------------------------------ outings: what each group did, for the report (Sanjeev, Dec 16 2026: "activities/points
  // achieved together sorted by plans"). One line per day and plan: who was out, the points each person got, the Guardians, cards and missions.
  var LASTP = {}, LASTC = {}, LASTS = {}, LASTA = {};
  function foundIds(x) { return STOPS.filter(function (s1) { return foundNow(x, s1.id); }).map(function (s1) { return s1.id; }); }
  function noteBase() {   // where everyone stands now, so the next save can tell what is new
    store.explorers.forEach(function (y) { LASTP[y.id] = points(y); LASTC[y.id] = Object.keys(y.cards); LASTS[y.id] = foundIds(y); LASTA[y.id] = Object.keys(y.adone); });
  }
  function outingPlan() {   // [key, name, icon] of what the player is doing today
    var x = me(), q = activeQuest(), pl = curPlan(), fid = forestHere();
    if (q) return ['q:' + (q.spot ? 'spot' : q.id), q.spot ? 'One Guardian and back' : q.name, q.spot ? 'pin' : 'route'];
    if (pl || fid) { var f = forestById(fid || x.forest || curForest().id); return ['x:' + f.id, 'Explore ' + f.short, 'binoculars']; }
    return ['home', 'Cards and quizzes', 'cards'];
  }
  function newIn(now, was) { return was ? now.filter(function (v) { return was.indexOf(v) < 0; }) : []; }
  function logOuting() {
    var x = me();
    if (!x || !x.age) return;
    var ids = together(); if (ids.indexOf(store.cur) < 0) ids = [store.cur];
    var gains = {}, any = false, d = today();
    ids.forEach(function (i) {
      var y = store.explorers[i], p = points(y), was = LASTP[y.id];
      if (was !== undefined && p > was) { gains[y.id] = p - was; any = true; }
    });
    var cs = newIn(Object.keys(x.cards), LASTC[x.id]), ss = newIn(foundIds(x), LASTS[x.id]),
      as = newIn(Object.keys(x.adone), LASTA[x.id]).map(function (k) { return k.slice(k.indexOf(':') + 1); });
    if (any || cs.length || ss.length || as.length) {
      var pk = outingPlan(), key = d + '|' + pk[0], o = store.outings.filter(function (u) { return u.k === key; })[0];
      if (!o) { o = { k: key, d: d, t: nowTime(), plan: pk[0], name: pk[1], ic: pk[2], who: [], g: {}, c: [], s: [], a: [] }; store.outings.unshift(o); store.outings = store.outings.slice(0, 300); }
      ids.forEach(function (i) { var u = store.explorers[i].id; if (o.who.indexOf(u) < 0) o.who.push(u); });
      Object.keys(gains).forEach(function (u) { o.g[u] = (o.g[u] || 0) + gains[u]; });
      cs.forEach(function (v) { if (o.c.indexOf(v) < 0) o.c.push(v); });
      ss.forEach(function (v) { if (o.s.indexOf(v) < 0) o.s.push(v); });
      as.forEach(function (v) { if (o.a.indexOf(v) < 0) o.a.push(v); });
    }
    noteBase();
  }
  function togetherRow(others) {   // tick who is out with you; the player is always ticked (others: leave the player and + out)
    var w = together();
    return store.explorers.map(function (e, i) {
      var lead = i === store.cur, on = lead || w.indexOf(i) >= 0;
      if (others && lead) return '';
      return '<button type="button" class="g-petbtn g-withbtn' + (on ? ' on' : '') + (lead ? ' lead' : '') + '"' +
        (lead ? ' aria-disabled="true" aria-label="' + esc(nameOf(e)) + ' (playing)"' : ' data-with="' + i + '" aria-pressed="' + on + '" aria-label="' + esc(nameOf(e)) + '"') + '>' +
        petBadge(e) + (on ? '<i class="g-withtick">' + icon('check') + '</i>' : '') + '</button>';
    }).join('') + (!others && store.explorers.length < MAX_EXPLORERS ? '<button type="button" class="g-petbtn add" data-go="people" aria-label="Add someone">' + icon('plus') + '</button>' : '');
  }

  // ------------------------------------------------------------------ progress and points (worked out from what each explorer did, never typed in)
  function stampsOf(x, id) { return x.found[id] || {}; }
  function foundNow(x, id) { return !!stampsOf(x, id)[SEASON]; }   // the season stamp: the passport, collection and share card
  // Each plan is a fresh round (Sanjeev, Dec 17 2026: "It shows all green ticks which looks like I have been here already and does not
  // encourage me to come back ... once I start another activity in the same place again, I get a randomized set of challenges").
  // The map ticks a Guardian only when it was played in this round; every new plan gives each Guardian in that forest a new random
  // challenge (never the one played there last). A round lasts until its plan is finished (then the next day starts a new one),
  // a new plan is started, or it is unused for TRIP_KEEP days. Season stamps stay in the passport as before.
  function rid() { return Math.random().toString(36).slice(2, 8); }
  function keepFrom() { return new Date(Date.now() - TRIP_KEEP * 86400000).toISOString().slice(0, 10); }
  function everMet(x, id) { return Object.keys(stampsOf(x, id)).length > 0; }
  function chalList(s) { return (s.challenges || [s.challenge]).concat(DATA.anyChallenges || []); }
  function pickChal(x, s) {   // a random challenge for this stop: its own or a shared one, not the one played here last time
    var L = chalList(s), own = (s.challenges || [s.challenge]).length, ok = [], last = x.lastch[s.id];
    for (var i = 0; i < L.length; i++) if (i !== last && (i < own || !L[i].older || T().words > 0)) ok.push(i);
    return ok.length ? ok[Math.floor(Math.random() * ok.length)] : 0;
  }
  function newRound(x, fid, ids) {   // fresh challenges for a forest (or only for `ids`: a trip to one Guardian)
    var r = x.rounds[fid];
    if (!ids || !r) { r = x.rounds[fid] = { pid: rid(), d: today(), last: today(), ch: {}, got: {} }; ids = null; }
    stopsIn(fid).forEach(function (s) { if (!ids || ids.indexOf(s.id) >= 0) { delete r.got[s.id]; r.ch[s.id] = pickChal(x, s); } });
    if (ids) delete r.fin;
    return r;
  }
  function round(fid, x) {
    x = x || me();
    var r = x.rounds[fid];
    if (!r || (r.fin && r.fin < today()) || (r.last || r.d) < keepFrom()) { r = newRound(x, fid); setKV('passport', store); }
    return r;
  }
  function stopForest(s) { return (s && s.forest) || 'rsbb'; }
  function doneInRound(x, id) { var s = stopById(id); return !!(s && round(stopForest(s), x).got[id]); }
  function foundCount() { var x = me(); return STOPS.filter(function (s) { return foundNow(x, s.id); }).length; }
  function nextStop() { var x = me(); return STOPS.filter(function (s) { return !foundNow(x, s.id); })[0] || null; }
  function stopById(id) { return STOPS.filter(function (s) { return s.id === id; })[0] || null; }
  function allStamps(x) { var n = 0; STOPS.forEach(function (s) { n += Object.keys(stampsOf(x, s.id)).length; }); return n; }
  var PTS = { stamp: 10, chal: 5, card: 3, quiz: 5, visit: 5, quest: 20, act: 5, km: 5, forest: 10, spot: 1, sitmin: 1, walk5: 1, bath: 20 };
  function points(x) {
    return allStamps(x) * PTS.stamp + Object.keys(x.cards).length * PTS.card +
      Object.keys(x.quiz).filter(function (k) { return x.quiz[k]; }).length * PTS.quiz + x.visits.length * PTS.visit +
      Object.keys(x.qdone).length * PTS.quest + Object.keys(x.adone).length * PTS.act + Object.keys(x.chal).length * PTS.chal + Math.floor(totalWalk(x) / 1000) * PTS.km +
      forestStamps(x) * PTS.forest + totalSpots(x) * PTS.spot + calmPoints(x);
  }
  // Forest clock: time spent in a forest, per day and forest. A visit starts when location shows you in a forest or you tap "We're here",
  // and ends when location shows you have left, you tap "We're leaving", or the app has been idle a long time (then it asks).
  var HOLD = 30 * 60000, MAXV = 6 * 3600000;
  function dayOf(ms) { var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function openSecs(x, d) { var h = x.here; return h && dayOf(h.s) === d ? (Math.min(Date.now(), h.s + MAXV) - h.s) / 1000 : 0; }
  function forestSecs(x, d) {   // seconds in a forest on day d, including a visit going on now (and Round 7 walk minutes)
    var o = x.ft[d] || {}, t = openSecs(x, d) + (x.wmin[d] || 0);
    Object.keys(o).forEach(function (k) { t += o[k]; });
    return t;
  }
  function forestMin(x, d) { return Math.floor(forestSecs(x, d) / 60); }
  function ftDays(x) {
    var o = {};
    Object.keys(x.ft).concat(Object.keys(x.wmin)).forEach(function (k) { o[k] = 1; });
    if (x.here) o[dayOf(x.here.s)] = 1;
    return Object.keys(o).sort();
  }
  function forestMinutes(x) { return ftDays(x).reduce(function (a, d) { return a + forestMin(x, d); }, 0); }
  function forestMinIn(x, fid) {   // all-time minutes in one forest
    var t = 0;
    Object.keys(x.ft).forEach(function (d) { t += x.ft[d][fid] || 0; });
    if (x.here && x.here.f === fid) t += openSecs(x, dayOf(x.here.s));
    return Math.floor(t / 60);
  }
  // Forest bath: about 15 minutes walking among the trees plus about 15 minutes sitting and looking, the times used in
  // Park et al. 2010 (24 forests in Japan; lower cortisol, pulse and blood pressure than the same walk and view in a city).
  var BATH = 15;
  function sitMin(x, d) { return x.sits[d] || 0; }
  function walkMin(x, d) { return Math.max(0, forestMin(x, d) - sitMin(x, d)); }   // forest time that wasn't sitting
  function bathDay(x, d) { return walkMin(x, d) >= BATH && sitMin(x, d) >= BATH; }
  function bathDays(x) { return ftDays(x).filter(function (d) { return bathDay(x, d); }).length; }
  // Forest wellness (Sanjeev, Dec 12 2026: "every completed visit should reflect on a health and wellness score ... something that
  // promotes more visits"). A weekly GAME score for time among the trees, not a health measurement: the ring fills with
  // 3 visit days (10+ minutes each), 2 hours in all, and one forest bath, counted over the last 7 days, so it only stays full if you keep coming.
  var WELL = { days: 3, min: 120, vmin: 10, keep: 5 };
  function wellness(x) {
    var vd = 0, m = 0, bath = false, now = Date.now();
    for (var i = 0; i < 7; i++) {
      var d = dayOf(now - i * 86400000), fm = forestMin(x, d);
      m += fm; if (fm >= WELL.vmin) vd++; if (bathDay(x, d)) bath = true;
    }
    return { s: Math.round(40 * Math.min(vd, WELL.days) / WELL.days + 40 * Math.min(m, WELL.min) / WELL.min + (bath ? 20 : 0)), days: vd, min: m, bath: bath };
  }
  function wellNext(w) {   // the one thing that grows the ring next
    if (w.days < WELL.days) { var n = WELL.days - w.days; return 'Come back ' + (n === 1 ? 'once more' : n + ' more times') + ' this week to grow your ring.'; }
    if (w.min < WELL.min) return (WELL.min - w.min) + ' more minutes among the trees this week fills your ring.';
    if (!w.bath) return 'A forest bath (walk 15 minutes, sit 15) fills your ring.';
    return 'Your ring is full! It counts the last 7 days, so keep visiting to keep it full.';
  }
  function wellRing(sc, from, cls) {   // the ring, drawn with CSS; it fills from "from" to "sc"
    return '<span class="g-wring ' + (cls || '') + '" style="--p:' + (from === undefined ? sc : from) + '" data-to="' + sc + '" role="img" aria-label="Forest wellness ' + sc + ' out of 100"><b>' + sc + '</b></span>';
  }
  function fillRings(root) { setTimeout(function () { (root || document).querySelectorAll('.g-wring[data-to]').forEach(function (r) { r.style.setProperty('--wp', r.getAttribute('data-to')); }); }, 60); }
  var CHEERS = ['You took care of yourself today', 'Good on you for making time for the forest', 'Well done, forest friend', 'Nice work taking a forest break'];
  function visitDone(h, secs) {   // a finished visit: a thank-you, the ring growing, and the next small goal
    var x = me(), w = wellness(x), from = Math.min(h.w0 || 0, w.s), mins = Math.round(secs / 60), t = T();
    var cheer = CHEERS[(x.vdone = (x.vdone || 0) + 1) % CHEERS.length], next = wellNext(w);
    save();
    var d = document.querySelector('.g-welldone');
    if (!d) { d = document.createElement('dialog'); d.className = 'g-welldone'; app.appendChild(d); }   // inside the game, so its buttons work
    d.setAttribute('data-tier', x.age || 'g68');
    d.innerHTML = '<div class="g-wdart">' + petBadge(x) + wellRing(w.s, from, 'big') + '</div>' +
      (t.words ? '<h2>' + esc(cheer) + '!</h2><p class="g-wdtime">' + icon('clock') + ' <b>' + fmtMin(mins) + '</b> at ' + esc(forestById(h.f).short) +
        (w.s > from ? ' <span class="g-wdplus">+' + (w.s - from) + '</span>' : '') + '</p><p class="g-wdnext">' + esc(next) + '</p>'
        : '<button type="button" class="g-say" data-say="' + esc(cheer + '! ' + next) + '" aria-label="Read it to me">' + icon('speak') + '</button>') +
      '<div class="g-actions">' + btn('big', 'check', t.words ? 'Yay!' : '', 'data-wdclose') + btn('light', 'clock', t.words ? 'Forest time' : '', 'data-wdclose data-go="time"') + '</div>' +
      (t.words ? '<p class="g-small g-center">Forest wellness is a game score for your time among the trees each week, not a health test.</p>' : '');
    if (d.showModal && !d.open) d.showModal(); else d.setAttribute('open', '');
    fillRings(d);
    if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
    var stage = d.querySelector('.g-wdart'); if (stage) leaves(stage, 24);
  }
  function calmPoints(x) {   // 1 a minute sitting (15 a day at most), 1 per 5 minutes in a forest (2 hours a day at most), 20 per forest bath
    var p = 0;
    Object.keys(x.sits).forEach(function (d) { p += Math.min(x.sits[d], BATH) * PTS.sitmin; });
    ftDays(x).forEach(function (d) { p += Math.floor(Math.min(forestSecs(x, d), 7200) / 300) * PTS.walk5; });
    return p + bathDays(x) * PTS.bath;
  }
  // Age groups: the same game, with fewer choices and fewer words for younger players
  // (Sanjeev, Dec 12 2026: four groups; grade 9 and up play as grown-ups)
  var AGES = [['k2', 'K–2', 'lv1'], ['g35', 'Grade 3–5', 'lv2'], ['g68', 'Grade 6–8', 'lv3'], ['adult', 'Grown-ups', 'lv5']];
  var ALLTABS = ['map', 'quests', 'scan', 'cards', 'me'];
  var TIERS = {
    k2: { words: 0, tabs: ['map', 'cards', 'scan', 'me'], courses: 0, missions: [], pick: 0, groups: 0, sit: [1, 5], spotMax: 12, science: 0 },
    g35: { words: 1, tabs: ALLTABS, courses: 1, missions: ['spot', 'birds'], pick: 0, groups: 1, sit: [1, 5, 15], spotMax: 99, science: 0 },
    g68: { words: 2, tabs: ALLTABS, courses: 3, missions: ['spot', 'selfie', 'bath'], pick: 1, groups: 1, sit: [1, 5, 15], spotMax: 99, science: 0 },
    adult: { words: 2, tabs: ALLTABS, courses: 3, missions: ['bath', 'spot', 'litter'], pick: 1, groups: 1, sit: [1, 5, 15], spotMax: 99, science: 1, open: 1 }
  };
  // Cards for K–2 too (Sanjeev, Dec 18 2026: "some of them can read"): the card parts stay icon-only buttons, and a tap opens the words.
  TIERS.dog = Object.assign({}, TIERS.k2, { tabs: ['map', 'scan', 'me'] });   // a pet's own page is the simplest one: the map and its walks
  var DOG = ['dog', 'Pet', 'paw'];   // kept as 'dog' inside saved passports; shown as Pet (Sanjeev, Dec 16 2026: "pet not just dog")
  function T() { return TIERS[(me() || {}).age] || TIERS.g68; }
  function autoMissions() {
    var x = me(), t = T(), ok = function (id) { return !!actById(id); };
    return (t.pick && x.lastActs ? x.lastActs : t.missions).filter(ok);
  }
  var LEVELS = [[0, 'Seed'], [40, 'Sprout'], [100, 'Sapling'], [200, 'Young tree'], [350, 'Tall tree'], [600, 'Forest Guardian']];
  function level(p) {
    var i = 0;
    while (i + 1 < LEVELS.length && p >= LEVELS[i + 1][0]) i++;
    var next = LEVELS[i + 1];
    return { n: i, name: LEVELS[i][1], pct: next ? Math.round(100 * (p - LEVELS[i][0]) / (next[0] - LEVELS[i][0])) : 100, next: next ? next[0] : null };
  }
  function logVisit(stopId, fid) {     // one diary line per day: first time seen, the forests, and the Guardians found that day
    var x = me(), d = today(), v = x.visits.filter(function (a) { return a.d === d; })[0], isNew = !v;
    if (!v) { v = { d: d, t: nowTime(), stops: [], f: [] }; x.visits.push(v); }
    if (!v.f) v.f = [];
    if (stopId && v.stops.indexOf(stopId) < 0) v.stops.push(stopId);
    fid = fid || (stopId && (stopById(stopId) || {}).forest);
    if (fid) {
      if (v.f.indexOf(fid) < 0) v.f.push(fid);
      var fv = x.fvisit[fid] = x.fvisit[fid] || {};
      if (!fv[SEASON]) { fv[SEASON] = d; plus(PTS.forest); }   // a forest stamp: first visit to this forest this season
    }
    return isNew;
  }
  function forestStamps(x) { return Object.keys(x.fvisit).reduce(function (a, k) { return a + Object.keys(x.fvisit[k]).length; }, 0); }
  function totalSpots(x) { return Object.keys(x.spots).reduce(function (a, k) { return a + x.spots[k].length; }, 0); }
  function hereToday(x, fid) { var v = x.visits.filter(function (a) { return a.d === today(); })[0]; return !!(v && v.f && v.f.indexOf(fid) >= 0); }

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
  // Every other nature card has its own character too (critters.js; Sanjeev, Dec 16 2026)
  var CRITTERS = window.FSAACritters || {};
  function critterSVG(sp, cls) {
    var c = CRITTERS[sp.id];
    return c ? '<svg class="gd gc ' + c.k + ' ' + (cls || '') + '" viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(sp.name) + '">' +
      '<g class="gd-bob">' + c.a(SEASON) + '</g></svg>' : '';
  }
  function guardianSVG(id, cls) {
    return '<svg class="gd gd-' + id + ' ' + (cls || '') + '" viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
      esc((stopById(id) || {}).name || id) + '"><g class="gd-bob">' + (ART[id] ? ART[id](SEASON) : '') + '</g></svg>';
  }
  // A species' character wherever that species shows up: its card, the spotting screens, the collection and quiz answers
  // (Sanjeev, Dec 16 2026: "the cartoon character should appear in any card or quiz or spotting interface related to that animal or plant")
  function guardianOf(sp) { return STOPS.filter(function (s) { return s.taxon === sp.id; })[0]; }
  function charSVG(sp, cls) { var g = sp && guardianOf(sp); return !sp ? '' : g ? guardianSVG(g.id, cls) : CRITTERS[sp.id] ? critterSVG(sp, cls) : ''; }
  function charChip(sp, cls, i) {   // a small character for a tile or button; i staggers the bobbing
    var v = charSVG(sp);
    return v ? '<span class="g-ch ' + (cls || '') + '" aria-hidden="true" style="animation-delay:-' + (((i || 0) * .37) % 2.4).toFixed(2) + 's">' + v + '</span>' : '';
  }
  // How it gets around the photo (Sanjeev: "Is there a way they can move around the main picture? And perhaps the snake can slither")
  var GD_ROAM = { chickadee: 'fly', woodpecker: 'climb', squirrel: 'walk', rose: 'hop', saskatoon: 'hop' };
  function roamOf(sp) {
    var g = guardianOf(sp), k = (CRITTERS[sp.id] || {}).k || '';
    if (g) return GD_ROAM[g.id] || 'hop';
    if (/gc-drum/.test(k)) return 'climb';   // woodpeckers come with their tree trunk
    return { bird: 'fly', mammal: 'walk', reptile: 'slither', fish: 'swim', slime: 'ooze' }[sp.group] ||
      (/gc-flap/.test(k) ? 'flutter' : /gc-crawl/.test(k) ? 'crawl' : 'hop');
  }

  // ------------------------------------------------------------------ small helpers
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var ICON = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8M10.5 7.8v5.4M7.8 10.5h5.4"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    sunset: '<path d="M3 18h18M7 14a5 5 0 0 1 10 0M12 4v4M4.9 8.9l1.4 1.4M19.1 8.9l-1.4 1.4M9 21h6"/>',
    speak: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    sit: '<circle cx="9" cy="4" r="2"/><path d="M9 7v7h6v6M9 10l4 2.5"/><rect x="4" y="16" width="7" height="5" rx="1"/>',
    tree: '<path d="M12 22v-5M8 17h8l-3-4h2l-3-4h2l-4-6-4 6h2l-3 4h2z" transform="translate(0 -1)"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    binoculars: '<circle cx="6.5" cy="15.5" r="3.5"/><circle cx="17.5" cy="15.5" r="3.5"/><path d="M10 15.5h4M4 13l2-8h3l1 8M20 13l-2-8h-3l-1 8"/>',
    pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
    here: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><path d="M9 9.5l2 2 4-4"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6v4H9z"/>',
    locate: '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="8"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path d="M8 15c2-5 6-1 8-6"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M10 21l2-6 3 3v3M12 15l-1-5 4 2 2 3M11 10l-3 2-1 3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    car: '<path d="M4 16v-4l2-5h12l2 5v4zM4 16v2h3v-2M17 16v2h3v-2M4 12h16"/><circle cx="8" cy="14" r=".6"/><circle cx="16" cy="14" r=".6"/>',
    // the six levels as a growing plant (no words, so "3" reads as points, not "3 seeds")
    lv0: '<path d="M3 20h18"/><path d="M12 20c-3.5 0-5-2.2-5-4.5S9 11 12 10c3 1 5 3.2 5 5.5S15.5 20 12 20z"/><path d="M12 10V7"/>',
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
    nav: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/><path d="M9 15v-3.5h5.5M12.5 9l2.5 2.5-2.5 2.5"/>',
    group: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 14.2c3 0 5 2.2 5 5.3"/>',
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
  // Buttons: an icon and at most two words; a longer label becomes an icon-only button whose words are its spoken name and tooltip
  // (Sanjeev, Dec 16 2026: no long button text; use meaningful icons, e.g. the turn sign for directions).
  function btn(cls, ic, label, attrs) {
    var name = String(label || '').replace(/<[^>]*>/g, '').trim(), long = name.split(/\s+/).length > 2;
    return '<button type="button" class="g-btn ' + cls + (long ? ' g-iconly' : '') + '" ' + (attrs || '') + (long ? ' aria-label="' + esc(name) + '" title="' + esc(name) + '"' : '') + '>' +
      icon(ic) + (long ? '' : '<span>' + label + '</span>') + '</button>';
  }
  function dirBtn(p, name, cls) {   // directions in Google Maps: the turn-arrow sign, no words
    return '<a class="g-btn g-iconly g-dir ' + (cls || 'light') + '" href="https://www.google.com/maps/dir/?api=1&amp;destination=' + p.lat + ',' + p.lng + '" target="_blank" rel="noopener"' +
      ' aria-label="' + esc(name || 'Directions') + ' (Google Maps)" title="' + esc(name || 'Directions') + ' (Google Maps)">' + icon('nav') + '</a>';
  }
  function tile(ic, label, attrs, badge) {
    return '<button type="button" class="g-tile" ' + attrs + '>' + icon(ic) + '<span>' + label + '</span>' + (badge ? '<b class="g-badge-n">' + badge + '</b>' : '') + '</button>';
  }
  // Pictures to pick from (Sanjeev, Dec 16 2026: "make the premade profile pics a choice menu"): the six colour pictures, then
  // Guardians and card characters. 'p3' = colour picture 3, 'g:rose' = a Guardian, 'c:12727' = a card character (iNaturalist id).
  var AVATARS = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'g:chickadee', 'g:squirrel', 'g:woodpecker', 'g:rose', 'g:saskatoon',
    'c:12727', 'c:42051', 'c:42223', 'c:522193', 'c:56832', 'c:51702', 'c:145310', 'c:1558279', 'c:47602'];
  function avOf(x) { return x.av || 'p' + (x.pet || 0); }
  function avUsed(skip) { return store.explorers.filter(function (e) { return e !== skip; }).map(avOf); }
  function freeAv(age, skip) {   // a new person gets the next picture nobody uses (a dog starts with the paw)
    var used = avUsed(skip || null), want = age === 'dog' ? ['p1'] : AVATARS.filter(function (v) { return v !== 'p1'; });   // the paw is for dogs
    return want.concat(AVATARS).filter(function (v) { return used.indexOf(v) < 0; })[0] || AVATARS[0];
  }
  function avArt(av, dog) {   // [background colour, picture]
    if (av.indexOf('g:') === 0) return ['#fbf1d6', guardianSVG(av.slice(2), 'still')];
    if (av.indexOf('c:') === 0) { var sp = speciesById(av.slice(2)); return ['#e4efdf', sp ? critterSVG(sp, 'still') : '']; }
    var p = PETS[Number(av.slice(1))] || PETS[0];
    return [p.c, icon(dog ? 'paw' : p.i)];
  }
  function petBadge(x, cls) {
    if (x.face) return '<span class="g-pet face ' + (cls || '') + '"><img src="' + x.face + '" alt=""></span>';
    var art = avArt(avOf(x), x.age === 'dog');
    return '<span class="g-pet ' + (avOf(x)[0] !== 'p' ? 'char ' : '') + (cls || '') + '" style="--pet:' + art[0] + '">' + art[1] + '</span>';
  }
  var AGE_NAME = { k2: 'K–2', g35: 'Grade 3–5', g68: 'Grade 6–8', adult: 'Grown-up', dog: 'Pet' };
  function nameOf(x) {   // the name the family typed, else the age group ("Grown-up 2" when there are two)
    if (x.name) return x.name;
    var same = store.explorers.filter(function (e) { return e.age === x.age && !e.name; });
    return (AGE_NAME[x.age] || 'Explorer') + (same.length > 1 ? ' ' + (same.indexOf(x) + 1) : '');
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
  // Where you are and where you were (Sanjeev: "when I am engaged in any activity I can always go back to it even if I dip
  // into a quiz or abandon the quiz in the middle"). NOWV is the screen on show; HERE is the last screen that is not a quiz.
  var QUIZV = ['quiz', 'quizq', 'quizend', 'popquiz', 'quizback'];
  var NOWV = { v: 'home' }, HERE = { v: 'home' };
  var ACT_KEEP = 3 * 3600000;   // a Guardian left half-played waits 3 hours, like a quiz
  function placeOf(f) {   // a screen as an icon and a short name, for "back to ..." buttons
    var v = f && f.v, s, sp;
    if (v === 'stop' || v === 'challenge') { s = stopById(f.a); return { ic: 'pin', txt: s ? s.name : 'Guardian' }; }
    if (v === 'card') { sp = speciesById(f.a); return { ic: 'card', txt: sp ? sp.name : 'Card' }; }
    return ({ calm: { ic: 'sit', txt: 'Forest bath' }, plan: { ic: 'route', txt: 'Trip plan' }, spot: { ic: 'binoculars', txt: 'Spot' },
      cards: { ic: 'cards', txt: 'Cards' }, collection: { ic: 'book', txt: 'My collection' }, me: { ic: 'trophy', txt: 'Me' },
      time: { ic: 'clock', txt: 'Forest time' }, guardians: { ic: 'pin', txt: 'Guardians' }, quests: { ic: 'flag', txt: 'Plan' },
      memory: { ic: 'book', txt: 'Memory Book' }, diary: { ic: 'diary', txt: 'Diary' }, spotted: { ic: 'binoculars', txt: 'Spot' },
      adults: { ic: 'lock', txt: 'Grown-ups' }, grownups: { ic: 'lock', txt: 'Grown-ups' }, code: { ic: 'key', txt: 'Passport code' },
      photo: { ic: 'camera', txt: 'Photo' }, certificate: { ic: 'trophy', txt: 'Certificate' }, quizend: { ic: 'quiz', txt: 'Quiz' } })[v] || { ic: 'map', txt: 'the map' };
  }
  // Every screen that is not a tab's own page shows "<- where you came from" (Sanjeev, Dec 15 2026: "moving into any detail card
  // should have a way to go back to where we came from"). The place comes with the browser history entry, so the phone's own
  // back button and this one agree; after a reload it falls back to the screen's parent.
  var ROOTS = { home: 1, scan: 1, quests: 1, cards: 1, me: 1, welcome: 1 }, BACKF = null;
  var PARENT = { card: 'cards', collection: 'cards', stop: 'home', challenge: 'home', spotted: 'home', spot: 'home', stamped: 'home',
    plan: 'quests', guardians: 'quests', calm: 'quests', time: 'me', diary: 'me', memory: 'me', photo: 'me', code: 'me', grownups: 'me',
    adults: 'me', certificate: 'me', addpet: 'me', together: 'me', people: 'me', avatar: 'people', report: 'me' };
  function backPlace() {   // where the back button goes, or null on a tab's own page and in a quiz (it has its own X)
    var v = NOWV.v;
    if (ROOTS[v] || QUIZV.indexOf(v) >= 0) return null;
    if (BACKF && BACKF.v && !(BACKF.v === v && String(BACKF.a) === String(NOWV.a))) return BACKF;
    var par = PARENT[v] || 'home';
    if ((par === 'cards' || par === 'quests') && T().tabs.indexOf(par) < 0) par = 'home';   // K–2 has no Plan tab; a pet has no Cards or Plan tab
    return { v: par, parent: true };
  }
  function goBack() {
    var f = backPlace();
    if (f && !f.parent && pathOf(history.state).length) history.back();
    else go(f ? f.v : 'home', f && f.a, false);   // no history below (after a reload): swap this screen for its parent, never stack it on top
  }
  function goArgs(f) { return 'data-go="' + f.v + '"' + (f.a !== undefined && f.a !== null ? ' data-arg="' + esc(String(f.a)) + '"' : ''); }
  function openQuiz() { var x = me(); return x && x.qnow && Date.now() - (x.qnow.t || 0) < QUIZ_KEEP && x.qnow.i < x.qnow.qs.length ? x.qnow : null; }
  function openAct() {   // a Guardian you started and left before the stamp
    var x = me();
    if (!x || !x.act) return null;
    if (Date.now() - (x.act.t || 0) > ACT_KEEP || !stopById(x.act.a)) { delete x.act; return null; }
    return x.act;
  }
  function setAct(v, id) { var x = me(); x.act = { v: v, a: id, t: Date.now() }; setKV('passport', store); }
  function drawResume() {   // the "go back" strip under the top bar: at most one thing you were doing, and an unfinished quiz
    var el = document.getElementById('g-resume');
    if (!el) return;
    if (!store.explorers.length || NOWV.v === 'welcome') { el.hidden = true; el.innerHTML = ''; return; }
    var x = me(), v = NOWV.v, onMap = v === 'home' || v === 'scan', inQuiz = QUIZV.indexOf(v) >= 0 && v !== 'quizend', chips = [];
    var act = openAct(), q = activeQuest(), pl = curPlan(), oq = openQuiz();
    function same(f) { return f.v === v && String(f.a) === String(NOWV.a); }
    if (x.timer && v !== 'calm' && !onMap) chips.push({ f: { v: 'calm' }, ic: 'sit', txt: 'Forest bath' });
    else if (act && !same(act) && !(act.v === 'stop' && v === 'challenge' && String(NOWV.a) === String(act.a))) {
      chips.push({ f: { v: act.v, a: act.a }, ic: 'pin', txt: placeOf(act).txt });
    }
    else if (q && !onMap && v !== 'plan') chips.push({ f: { v: 'home' }, ic: 'route', txt: q.spot ? 'My trip' : q.name });
    else if (pl && pl.acts.length && !onMap && v !== 'plan') chips.push({ f: { v: 'home' }, ic: 'binoculars', txt: 'Explore' });
    if (oq && !inQuiz) chips.push({ f: { v: 'quizback' }, ic: 'quiz', txt: 'Quiz ' + (oq.i + 1) + '/' + oq.qs.length });
    var bk = backPlace();
    if (bk) {
      chips = chips.filter(function (c) { return !(c.f.v === bk.v && String(c.f.a) === String(bk.a)); });
      var pb = placeOf(bk);
      chips.unshift({ back: true, ic: pb.ic, txt: pb.txt });
    }
    el.hidden = !chips.length;
    el.innerHTML = chips.map(function (c) {
      return '<button type="button" class="g-resumechip' + (c.back ? ' g-backchip' : '') + '" ' + (c.back ? 'data-back' : goArgs(c.f)) + ' aria-label="Back to ' + esc(c.txt) + '">' + icon('back') + icon(c.ic) + '<span>' + esc(c.txt) + '</span></button>';
    }).join('');
  }
  // History is one stack with no repeats (Sanjeev, Dec 16 2026: "there are looping transitions while going back and back and
  // back. Ensure there are no loops"). Each entry carries the screens under it (path). The bottom entry is always the map; a tab
  // (Plan, Cards, Me, Scan) sits right on top of it; a screen that is already in the stack is reached by going back down to it,
  // never by adding it again; leaving a quiz swaps the quiz entry out. So back, back, back always ends on the map, then the website.
  function navKey(f) { return f ? f.v + '|' + (f.a === undefined || f.a === null ? '' : String(f.a)) : ''; }
  function pathOf(s) { return (s && s.path) || []; }
  function curState() { var s = history.state; return s && s.v ? s : { v: 'home', path: [] }; }
  function setState(v, a, path, push) {
    var s = { v: v, a: a === undefined ? null : a, path: path };
    if (push) history.pushState(s, '', HOME); else history.replaceState(s, '');
  }
  function replaceV(v, a) {   // this place in the stack now shows something else (a stamp, a quiz, the unlocked grown-ups page)
    var s = curState(), p = pathOf(s);
    if (!p.length && v !== 'home') setState(v, a, [{ v: 'home', a: null }], true);   // the map at the bottom is never replaced
    else setState(v, a, p, false);
  }
  var PENDING = null;   // what to do once a history.go() back down the stack has landed
  function jump(n, then) {
    if (n <= 0) return then();
    PENDING = then;
    history.go(-n);
  }
  function go(name, arg, push) {
    CURRENT = null;
    if (name !== 'quizq') leaveQuiz();
    stopCamera();
    var s = curState(), p = pathOf(s), k = navKey({ v: name, a: arg }), i;
    if (push === false) { replaceV(name, arg); return show(name, arg); }
    if (navKey(s) === k) return show(name, arg);   // already here: draw it again, add nothing
    if (name === 'home') return jump(p.length, function () { setState('home', null, [], false); show('home'); });
    if (ROOTS[name] && name !== 'welcome') {   // a tab: right on top of the map
      if (!p.length) { setState(name, arg, [{ v: 'home', a: null }], true); return show(name, arg); }
      return jump(p.length - 1, function () { setState(name, arg, [{ v: 'home', a: null }], false); show(name, arg); });
    }
    for (i = p.length - 1; i >= 0; i--) if (navKey(p[i]) === k) break;
    if (i >= 0) return jump(p.length - i, function () { show(name, arg); });   // it is under us: go back down to it
    if (QUIZV.indexOf(s.v) >= 0 && p.length) { setState(name, arg, p, false); return show(name, arg); }   // out of a quiz: the quiz entry goes
    setState(name, arg, p.concat([{ v: s.v, a: s.a === undefined ? null : s.a }]), true);
    show(name, arg);
  }
  window.addEventListener('popstate', function (e) {
    var s = e.state || { v: 'home' };
    if (s.v !== 'quizq') leaveQuiz();
    stopCamera();
    CURRENT = null;
    if (PENDING) { var f = PENDING; PENDING = null; return f(); }
    show(s.v, s.a);
  });

  // ------------------------------------------------------------------ views
  var VIEWS = {};

  // ------------------------------------------------------------------ app shell: a slim top bar, the map or a screen, and a tab bar
  var bar = document.getElementById('g-bar'), tabs = document.getElementById('g-tabs'), mapwrap = document.getElementById('g-mapwrap');
  var TAB_OF = { home: 'map', scan: 'map', spot: 'map', spotted: 'map', calm: 'quests', guardians: 'quests', time: 'me', photo: 'me', memory: 'me', quests: 'quests', plan: 'quests', cards: 'cards', card: 'cards', collection: 'cards', quiz: 'cards',
    quizq: 'cards', quizend: 'cards', popquiz: 'cards', me: 'me', diary: 'me', memory: 'me', code: 'me', grownups: 'me', adults: 'me',
    certificate: 'me', addpet: 'me', together: 'me', people: 'me', avatar: 'me', report: 'me' };
  function drawBar() {
    if (!store.explorers.length) return;
    var x = me(), p = points(x), lv = level(p);
    var fm = forestMin(x, today());
    bar.innerHTML = siteLink() +
      '<button type="button" class="g-who" data-go="me" aria-label="Me: ' + p + ' points, level ' + lv.name + (along().length ? ', out with ' + along().length + ' more' : '') + '">' + petBadge(x) +
      (along().length ? '<span class="g-along">' + along().slice(0, 3).map(function (i) { return petBadge(store.explorers[i], 'mini'); }).join('') + (along().length > 3 ? '<b>+' + (along().length - 3) + '</b>' : '') + '</span>' : '') +
      '<span class="g-pts">' + icon('star') + '<b>' + p + '</b></span></button>' +
      '<button type="button" class="g-clockpill' + (x.here ? ' live' : '') + '" data-go="time" aria-label="Forest time today: ' + fm + ' minutes">' + icon('clock') + '<b>' + fm + '</b><small>min</small></button>';
    drawResume();
  }
  function siteBack() {   // back to the page of the website you came from (Learn, usually), else the home page
    try {
      var u = new URL(document.referrer);
      if (u.origin === location.origin && u.pathname.indexOf(BASE + '/') === 0 && u.pathname.indexOf('/guardians') < 0) return u.pathname + u.search;
    } catch (e) { /* no referrer */ }
    return BASE + '/';
  }
  function siteLink() {   // Sanjeev: "there is no way to get back to the site once I go to the app"
    return '<a class="g-home" href="' + esc(siteBack()) + '" aria-label="Back to the Friends of the Afforestation Areas website">' + icon('back') +
      '<img src="' + BASE + '/img/logo-mark.png" alt="" width="30" height="30"><span>FSAA</span></a>';
  }
  function drawTabs(active) {
    function t(id, ic, label) {
      return '<button type="button" class="g-tab' + (active === id ? ' on' : '') + '" data-go="' + (id === 'map' ? 'home' : id) + '"' +
        (active === id ? ' aria-current="page"' : '') + '>' + icon(ic) + '<span>' + label + '</span></button>';
    }
    var show1 = T().tabs, all = { map: ['map', 'Map'], quests: ['flag', 'Plan'], cards: ['cards', 'Cards'], me: ['trophy', 'Me'] };
    tabs.innerHTML = show1.map(function (id) {
      return id === 'scan' ? '<button type="button" class="g-tab g-scanbtn" data-go="scan" aria-label="Scan a sign">' + icon('scan') + '</button>' : t(id, all[id][0], all[id][1]);
    }).join('');
    app.setAttribute('data-tier', me().age === 'dog' ? 'k2' : me().age || 'g68');
  }
  function show(name, arg) {
    var st = history.state, sp = pathOf(st);
    BACKF = st && navKey(st) === navKey({ v: name, a: arg }) && sp.length ? sp[sp.length - 1] : null;
    NOWV = { v: name, a: arg };
    hideAsk();   // a question about the last screen goes with it
    if (QUIZV.indexOf(name) < 0 && name !== 'welcome') HERE = NOWV;
    var onMap = name === 'home' || name === 'scan';
    if (!onMap) closeSheet();   // a pop-up left open behind a game would be out of date when you come back
    var setup = name === 'welcome';
    tabs.hidden = setup; bar.hidden = setup;
    mapwrap.hidden = !onMap; view.hidden = onMap;
    app.classList.toggle('on-map', onMap);
    drawBar(); drawTabs(TAB_OF[name] || '');
    view.classList.remove('g-feedmode');
    view.scrollTop = 0;
    (VIEWS[name] || VIEWS.home)(arg);
  }

  // ------------------------------------------------------------------ the forest map: drawn on the phone from OpenStreetMap data (works offline, no map server)
  var MAPD = DATA.map, NEAR = 40;
  function toXY(lat, lng) { return [(lng - MAPD.origin[1]) * MAPD.k[0], (MAPD.origin[0] - lat) * MAPD.k[1]]; }
  function dist(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  function pathD(f, close) { var s = ''; for (var i = 0; i < f.length; i += 2) s += (i ? 'L' : 'M') + f[i] + ' ' + f[i + 1]; return s + (close ? 'Z' : ''); }
  function many(list, close) { return list.map(function (f) { return pathD(f, close); }).join(''); }
  function stopXY(s) { return toXY(s.lat, s.lng); }
  function parking(name) { return DATA.parking.filter(function (p) { return p.name === name; })[0] || DATA.parking[0]; }
  function questById(id) {
    id = String(id || '');
    if (id.indexOf('spot:') === 0) {   // a trip to one Guardian and back
      var s = stopById(id.slice(5)), r = (MAPD.spots || []).filter(function (o) { return o.id === id.slice(5); })[0];
      if (!s || !r) return null;
      return { id: id, spot: true, name: everMet(me(), s.id) ? s.name : 'Hidden Guardian', start: r.start, stops: [s.id], m: r.m, line: r.line, level: 1, forest: s.forest || 'rsbb' };
    }
    return (DATA.quests || []).filter(function (q) { return q.id === id; })[0] || null;
  }
  var FORESTS = (DATA.forests || []).map(function (f) {
    var m = (MAPD.forests || []).filter(function (o) { return o.id === f.id; })[0] || {}, o = {};
    Object.keys(f).forEach(function (k) { o[k] = f[k]; }); o.b = m.b; return o;
  });
  function forestById(id) { return FORESTS.filter(function (f) { return f.id === id; })[0] || FORESTS[0]; }
  function curForest() { return forestById(me().forest || 'rsbb'); }
  function stopsIn(fid) { return STOPS.filter(function (s) { return (s.forest || 'rsbb') === fid; }); }
  function forestGo(f) {   // where directions to a forest point: its first entrance, or the middle of the area
    var p = DATA.parking.filter(function (q) { return q.forest === f.id; })[0];
    return p || { lat: (f.box[0] + f.box[2]) / 2, lng: (f.box[1] + f.box[3]) / 2, name: f.short };
  }
  function boxGap(xy, b) { var dx = Math.max(b[0] - xy[0], 0, xy[0] - b[2]), dy = Math.max(b[1] - xy[1], 0, xy[1] - b[3]); return Math.sqrt(dx * dx + dy * dy); }
  function forestAt(xy, pad) {   // the nearest forest, if it is within pad metres (George Genereux and St. Barbe Baker are neighbours)
    var best = null, bd = pad + 1;
    FORESTS.forEach(function (f) { if (!f.b) return; var d = boxGap(xy, f.b); if (d < bd) { bd = d; best = f; } });
    return best;
  }
  function forestHere() {   // the forest this explorer is in right now: by location, or because they said "we're here" today
    if (GPS.xy) { var f = forestAt(GPS.xy, 400); if (f) return f.id; }
    var x = me(); return x.here ? x.here.f : null;
  }
  function curPlan() { var x = me(), p = x.plan; return p && (p.last || p.d) >= keepFrom() ? p : null; }   // a plan can run over several days (Sanjeev, Dec 17 2026)
  function activeQuest() { var x = me(); return x.quest ? questById(x.quest.id) : null; }
  // One trip per forest (Sanjeev, Dec 15 2026: "folks can do part of a plan A and then drive to another place and continue plan B").
  // The trip of the forest on the map is x.quest; a trip started in another forest waits in x.trips[forest] and comes back by itself
  // when that forest is picked or checked in. Missions are for the whole day and count in every forest.
  var TRIP_KEEP = 30;   // days a paused trip waits
  function tripForest(t) { var q = t && questById(t.id); return q ? q.forest || 'rsbb' : null; }
  function parkTrip(x) { var f = tripForest(x.quest); if (f) x.trips[f] = x.quest; delete x.quest; }
  function forestTrip(x, fid) {   // make fid's own trip the one on the map
    var f = tripForest(x.quest);
    if (f === fid) return;
    if (x.quest) parkTrip(x);
    var t = x.trips[fid];
    if (t && questById(t.id)) x.quest = t;
    delete x.trips[fid];
  }
  function tripArg(q, fid) { return q ? (q.spot ? 's:' + q.id.slice(5) : q.id) : 'x:' + fid; }
  function bbox(f) {
    var b = [1e9, 1e9, -1e9, -1e9];
    for (var i = 0; i < f.length; i += 2) { b[0] = Math.min(b[0], f[i]); b[1] = Math.min(b[1], f[i + 1]); b[2] = Math.max(b[2], f[i]); b[3] = Math.max(b[3], f[i + 1]); }
    return b;
  }
  var COL = {   // map colours by season: the aspen woods turn gold in fall and pale in winter
    spring: { wood: '#8cc47a', woodEdge: '#5f9e57' }, summer: { wood: '#6fb563', woodEdge: '#4a8c45' },
    fall: { wood: '#e0b04c', woodEdge: '#c0862b' }, winter: { wood: '#9fcbb0', woodEdge: '#6e9f82' }
  }[SEASON];
  var LAYERS = null;
  function layers(detail) {   // the map drawing, with colours written in, so the same drawing also works on a share card
    var L = MAPD.layers;
    if (!LAYERS) LAYERS = {
      park: L.parks.map(function (p) { return pathD(p.p, true); }).join(''), scrub: many(L.scrub, true), wood: many(L.wood, true),
      water: many(L.water, true), roads: many(L.roads), rail: many(L.rail), trails: many(L.trails)
    };
    var ns = detail ? ' vector-effect="non-scaling-stroke"' : '';
    return '<path d="' + LAYERS.park + '" fill="#e6efd3" stroke="#9cbf86" stroke-width="' + (detail ? 2 : 8) + '"' + ns + '/>' +
      '<path d="' + LAYERS.scrub + '" fill="#d6e6b8"/>' +
      '<path d="' + LAYERS.wood + '" fill="' + COL.wood + '" stroke="' + COL.woodEdge + '" stroke-width="' + (detail ? 1 : 4) + '"' + ns + '/>' +
      (detail ? '<path d="' + LAYERS.wood + '" fill="url(#g-trees)"/>' : '') +
      '<path d="' + LAYERS.water + '" fill="#86c8ec" stroke="#4fa5d6" stroke-width="' + (detail ? 1.5 : 5) + '"' + ns + '/>' +
      (detail ? '<path d="' + LAYERS.roads + '" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"' + ns + '/>' +
        '<path d="' + LAYERS.rail + '" fill="none" stroke="#b9b3a4" stroke-width="1" stroke-opacity=".7"' + ns + '/>' : '') +
      '<path d="' + LAYERS.trails + '" fill="none" stroke="#a9773f" stroke-width="' + (detail ? 2.2 : 6) + '" stroke-linecap="round" stroke-linejoin="round"' +
      (detail ? ' stroke-dasharray="1 4.5"' : ' stroke-opacity=".55"') + ns + '/>';
  }
  function routeSVG(q, w) {   // the quest route: a white edge and an orange line
    var d = pathD(q.line);
    return '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="' + (w * 1.9) + '" stroke-linecap="round" stroke-linejoin="round"' + (w < 20 ? ' vector-effect="non-scaling-stroke"' : '') + '/>' +
      '<path class="m-route" d="' + d + '" fill="none" stroke="#ee6a1f" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (w < 20 ? ' vector-effect="non-scaling-stroke"' : '') + '/>';
  }
  function miniMap(q, cls) {   // a small picture of one quest's route
    var b = bbox(q.line), pad = 140, w = b[2] - b[0] + 2 * pad, h = Math.max(b[3] - b[1] + 2 * pad, w * .5);
    var y0 = (b[1] + b[3]) / 2 - h / 2;
    var start = toXY(parking(q.start).lat, parking(q.start).lng);
    return '<svg class="g-mini ' + (cls || '') + '" viewBox="' + (b[0] - pad) + ' ' + y0 + ' ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" preserveAspectRatio="xMidYMid meet">' +
      '<rect x="' + (b[0] - pad) + '" y="' + y0 + '" width="' + w + '" height="' + h + '" fill="#efe7d2"/>' + layers(false) + routeSVG(q, Math.max(9, w / 120)) +
      q.stops.map(function (id) { var p = stopXY(stopById(id)); return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + w / 45 + '" fill="#fff" stroke="#29503d" stroke-width="' + w / 160 + '"/>'; }).join('') +
      '<rect x="' + (start[0] - w / 40) + '" y="' + (start[1] - w / 40) + '" width="' + w / 20 + '" height="' + w / 20 + '" rx="' + w / 120 + '" fill="#2f6fb0"/></svg>';
  }

  var MV = null;   // the live map: { el, world, pins, tx, ty, z (screen pixels per metre), w, h }
  function buildMap() {
    mapwrap.innerHTML = '<div class="g-map" id="g-map"><svg class="g-msvg" aria-hidden="true">' +
      '<defs><pattern id="g-trees" width="34" height="30" patternUnits="userSpaceOnUse"><circle cx="8" cy="9" r="5" fill="' + COL.woodEdge + '" opacity=".55"/>' +
      '<circle cx="25" cy="23" r="6" fill="' + COL.woodEdge + '" opacity=".45"/></pattern></defs>' +
      '<rect x="-20000" y="-20000" width="40000" height="40000" fill="#efe7d2"/><g id="g-mworld">' + layers(true) +
      '<g id="g-mroute"></g><circle id="g-macc" r="0" cx="0" cy="0" fill="rgba(47,111,176,.15)" stroke="rgba(47,111,176,.5)" stroke-width="1" vector-effect="non-scaling-stroke"/></g></svg>' +
      '<div class="g-pins" id="g-pins"></div></div>' +
      '<div class="g-mtop" id="g-mtop"></div>' +
      '<div class="g-mbottom" id="g-mbottom"><div class="g-mrow"><button type="button" class="g-spotfab" data-go="spot">' + icon('binoculars') + '<span>Spot</span></button>' +
      '<div class="g-mside"><button type="button" class="g-mbtn g-fitbtn" data-fit aria-label="Show the whole route">' + icon('fit') + '</button>' +
      '<button type="button" class="g-mbtn" id="g-locate" data-locate aria-label="Show where I am">' + icon('locate') + '</button></div></div>' +
      '<div class="g-coach" id="g-coach"></div>' +
      '<p class="g-mcredit">Map © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' + (DATA.draft ? ' · draft signs and courses' : '') + '</p></div>' +
      '<div class="g-sheet" id="g-sheet" hidden></div>';
    MV = { el: document.getElementById('g-map'), world: document.getElementById('g-mworld'), pins: document.getElementById('g-pins'), tx: 0, ty: 0, z: .3, w: 1, h: 1 };
    gestures(MV.el);
    if (window.ResizeObserver) new ResizeObserver(function () {
      var cx = (MV.w / 2 - MV.tx) / MV.z, cy = (MV.h / 2 - MV.ty) / MV.z;
      measure(); if (!MV.w) return;
      if (!MV.fitted) { MV.fitted = true; fitStart(); } else { MV.tx = MV.w / 2 - cx * MV.z; MV.ty = MV.h / 2 - cy * MV.z; place(); }
    }).observe(MV.el);
  }
  function measure() { MV.w = MV.el.clientWidth; MV.h = MV.el.clientHeight; }
  function viewBox() { var b = curForest().b, m = 600; return [b[0] - m, b[1] - m, b[2] + m, b[3] + m]; }
  function minZ() { var b = viewBox(); return Math.min(MV.w / (b[2] - b[0]), MV.h / (b[3] - b[1])) * .8; }
  function clampZ(z) { return Math.max(minZ(), Math.min(4, z)); }
  function clampPan() {
    var b = viewBox();
    MV.tx = Math.min(MV.w * .75 - b[0] * MV.z, Math.max(MV.w * .25 - b[2] * MV.z, MV.tx));
    MV.ty = Math.min(MV.h * .75 - b[1] * MV.z, Math.max(MV.h * .25 - b[3] * MV.z, MV.ty));
  }
  function place() {
    clampPan();
    MV.world.setAttribute('transform', 'translate(' + MV.tx.toFixed(1) + ' ' + MV.ty.toFixed(1) + ') scale(' + MV.z.toFixed(5) + ')');
    MV.pins.querySelectorAll('[data-x]').forEach(function (p) {
      p.style.transform = 'translate(' + (MV.tx + p.getAttribute('data-x') * MV.z).toFixed(1) + 'px,' + (MV.ty + p.getAttribute('data-y') * MV.z).toFixed(1) + 'px)';
    });
    MV.el.classList.toggle('far', MV.z < .35);   // zoomed out: smaller pins
  }
  function frame(b, pad) {   // the zoom and pan that fit box b on screen, below the quest bar and above the tab bar
    var t = document.getElementById('g-mtop'), mb = document.getElementById('g-mbottom'), top = (t && t.offsetHeight || 50) + 50, bot = (mb && mb.offsetHeight || 140) + 10;   // room for the forest chip, and the Spot button and coach card
    var z = clampZ(Math.min((MV.w - 2 * pad) / Math.max(1, b[2] - b[0]), (MV.h - 2 * pad - top - bot) / Math.max(1, b[3] - b[1])));
    return { z: z, tx: MV.w / 2 - (b[0] + b[2]) / 2 * z, ty: (MV.h + top - bot) / 2 - (b[1] + b[3]) / 2 * z };
  }
  function flyTo(t) {   // a short smooth move to a new view
    if (LESS_MOTION) { MV.tx = t.tx; MV.ty = t.ty; MV.z = t.z; return place(); }
    var s = { tx: MV.tx, ty: MV.ty, z: MV.z }, t0 = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - t0) / 550), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      MV.z = s.z + (t.z - s.z) * e; MV.tx = s.tx + (t.tx - s.tx) * e; MV.ty = s.ty + (t.ty - s.ty) * e;
      place();
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  function startBox() {   // what to show first: the trip's route, else the part of the forest with the signs, else the whole forest
    var q = activeQuest(), fo = curForest(), f = [];
    if (q && q.forest === fo.id) return bbox(q.line);
    stopsIn(fo.id).forEach(function (s) { f = f.concat(stopXY(s)); });
    if (!f.length) return fo.b;
    DATA.parking.forEach(function (p) { if (p.forest === fo.id) f = f.concat(toXY(p.lat, p.lng)); });
    var b = bbox(f); return [b[0] - 80, b[1] - 120, b[2] + 80, b[3] + 120];
  }
  function fitStart() { var t = frame(startBox(), 24); MV.z = t.z; MV.tx = t.tx; MV.ty = t.ty; place(); }
  function goForest(fid, fly) {   // switch the map to another forest
    var x = me(), moved = (x.forest || 'rsbb') !== fid;
    forestTrip(x, fid); x.forest = fid; save();
    if (!MV || !MV.w) return;
    drawTop();
    if (moved || !fly) fitStart(); else flyTo(frame(startBox(), 24));
  }
  function centreOn(xy, z) { z = clampZ(z || MV.z); flyTo({ z: z, tx: MV.w / 2 - xy[0] * z, ty: (MV.h + 60) / 2 - xy[1] * z }); }
  function gestures(el) {   // drag to move, pinch or mouse wheel to zoom; a tap on the map closes the pop-up sheet
    var pts = {}, g0 = null, moved = 0;
    function info() {
      var ids = Object.keys(pts), r = el.getBoundingClientRect(), cx = 0, cy = 0, d = 0;
      ids.forEach(function (i) { cx += pts[i][0]; cy += pts[i][1]; });
      cx = cx / ids.length - r.left; cy = cy / ids.length - r.top;
      if (ids.length > 1) d = Math.hypot(pts[ids[0]][0] - pts[ids[1]][0], pts[ids[0]][1] - pts[ids[1]][1]);
      return { n: ids.length, cx: cx, cy: cy, d: d };
    }
    function begin() { var i = info(); g0 = { tx: MV.tx, ty: MV.ty, z: MV.z, cx: i.cx, cy: i.cy, d: i.d, n: i.n }; }
    el.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      pts[e.pointerId] = [e.clientX, e.clientY];
      if (Object.keys(pts).length === 1) moved = 0;
      begin();
    });
    window.addEventListener('pointermove', function (e) {
      if (!(e.pointerId in pts)) return;
      pts[e.pointerId] = [e.clientX, e.clientY];
      var i = info();
      if (i.n !== g0.n) return begin();
      var z = i.n > 1 && g0.d ? clampZ(g0.z * i.d / g0.d) : g0.z;
      var wx = (g0.cx - g0.tx) / g0.z, wy = (g0.cy - g0.ty) / g0.z;
      MV.z = z; MV.tx = i.cx - wx * z; MV.ty = i.cy - wy * z;
      moved = Math.max(moved, Math.hypot(i.cx - g0.cx, i.cy - g0.cy));
      if (moved > 8) { GPS.follow = false; locBtn(); }
      place();
    });
    function up(e) {
      if (!(e.pointerId in pts)) return;
      delete pts[e.pointerId];
      if (Object.keys(pts).length) begin();
      else if (moved <= 8 && !e.target.closest('.g-pin')) closeSheet();
    }
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('click', function (e) { if (moved > 8) { e.stopPropagation(); e.preventDefault(); } }, true);   // a drag that ends on a pin is not a tap
    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = el.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
      var z = clampZ(MV.z * Math.exp(-e.deltaY * .0015)), wx = (cx - MV.tx) / MV.z, wy = (cy - MV.ty) / MV.z;
      MV.z = z; MV.tx = cx - wx * z; MV.ty = cy - wy * z; place();
    }, { passive: false });
  }
  function drawPins() {
    var x = me(), q = activeQuest(), h = '';
    DATA.parking.forEach(function (p) {
      var xy = toXY(p.lat, p.lng), start = q && q.start === p.name;
      h += '<button type="button" class="g-pin g-ppin' + (start ? ' start' : '') + '" data-park="' + p.name + '" data-x="' + xy[0] + '" data-y="' + xy[1] + '" aria-label="Parking ' + p.name + '">' +
        (start ? icon('flag') : '') + '<b>' + (p.name.length > 3 ? 'P' : p.name) + '</b></button>';
    });
    STOPS.forEach(function (s) {
      // ticked = played in this round; a Guardian met before but not yet played in this round has a star: a new challenge waits
      var xy = stopXY(s), f = doneInRound(x, s.id), met = everMet(x, s.id), n = q ? q.stops.indexOf(s.id) : -1;
      h += '<button type="button" class="g-pin g-spin' + (f ? ' found' : met ? ' met' : '') + (q && n < 0 ? ' off' : '') + (GPS.near === s.id ? ' close' : '') + '" data-pin="' + s.id + '" data-x="' + xy[0] + '" data-y="' + xy[1] + '" aria-label="' + (met ? esc(s.name) + (f ? '' : ': a new challenge') : 'A hidden Guardian') + '">' +
        '<span class="g-pinbody">' + guardianSVG(s.id) + '</span>' + (f ? '<i class="g-pinok">' + icon('check') + '</i>' : met ? '<i class="g-pinstar">' + icon('star') + '</i>' : '<i class="g-pinq">?</i>') +
        (n >= 0 && !f ? '<b class="g-pinn">' + (n + 1) + '</b>' : '') + '</button>';
    });
    h += '<div class="g-medot" id="g-medot"' + (GPS.xy ? ' data-x="' + GPS.xy[0] + '" data-y="' + GPS.xy[1] + '"' : ' hidden') + '><i></i></div>';
    MV.pins.innerHTML = h;
    place();
  }
  function drawRoute() {
    var q = activeQuest();
    document.getElementById('g-mroute').innerHTML = q ? routeSVG(q, 7) + '<path class="m-ants" d="' + pathD(q.line) + '" fill="none" stroke="#fff" stroke-width="2.2" stroke-dasharray="2 14" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' : '';
  }
  function nextOnQuest(q) { var x = me(); return q.stops.map(stopById).filter(function (s) { return !doneInRound(x, s.id); })[0] || null; }
  function km(m) { return (m / 1000).toFixed(1) + ' km'; }
  function mins(q) { return Math.round((q.m / 1000 / 2.5 * 60 + q.stops.length * 5) / 5) * 5 + ' min'; }   // a child's pace, about 2.5 km an hour, plus 5 minutes a sign
  function drawTop() {
    var el = document.getElementById('g-mtop'), fo = curForest();
    if (!el) return;
    var pl = curPlan(), mi = '';
    if (pl && pl.acts.length) {   // today's missions: a small star counter that opens the list
      var dn = pl.acts.filter(function (aid) { var o = actById(aid); return o && actProgress(o)[0] >= (o.n || 1); }).length;
      mi = '<button type="button" class="g-mstar' + (dn === pl.acts.length ? ' all' : '') + '" data-qsheet aria-label="Missions: ' + dn + ' of ' + pl.acts.length + ' done">' + icon('star') + '<b>' + dn + '/' + pl.acts.length + '</b></button>';
    }
    el.innerHTML = '<button type="button" class="g-fchip" data-forests aria-label="Change forest: ' + esc(fo.name) + '">' + icon('tree') + '<span>' + esc(fo.short) + '</span>' + icon('down') + '</button>' + mi;
    drawCoach();
  }
  // ------------------------------------------------------------------ the coach card: always one clear next step, with time-of-day and sunset nudges
  function sunTimes(lat, lng, day) {   // sunrise and sunset (ms) for a place and date: the standard sunrise equation, within a minute or two
    var r = Math.PI / 180, jd = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 12) / 86400000 + 2440587.5;
    var J = Math.round(jd - 2451545) - lng / 360, M = (357.5291 + 0.98560028 * J) % 360;
    var C = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r), L = (M + C + 180 + 102.9372) % 360;
    var Jt = 2451545 + J + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * L * r), dec = Math.asin(Math.sin(L * r) * Math.sin(23.4397 * r));
    var cw = (Math.sin(-0.833 * r) - Math.sin(lat * r) * Math.sin(dec)) / (Math.cos(lat * r) * Math.cos(dec)), w = Math.acos(Math.max(-1, Math.min(1, cw))) / r;
    function ms(j) { return (j - 2440587.5) * 86400000; }
    return { rise: ms(Jt - w / 360), set: ms(Jt + w / 360) };
  }
  function sunNow() { var g = forestGo(curForest()); return sunTimes(g.lat, g.lng, new Date()); }
  function hm(ms) { return new Date(ms).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }); }
  function backTo() {   // the nearest entrance of this forest, and about how long a child takes to walk there
    var fo = curForest(), ps = DATA.parking.filter(function (p) { return p.forest === fo.id; }), q = activeQuest(), best = (q && parking(q.start)) || ps[0] || null, bd = 1e9;
    if (GPS.xy) ps.forEach(function (p) { var d = dist(GPS.xy, toXY(p.lat, p.lng)); if (d < bd) { bd = d; best = p; } });
    return { p: best, min: GPS.xy && best ? Math.max(1, Math.round(bd * 1.3 / 60)) : 15 };   // trails wind (x1.3); about 1 m a second
  }
  function nearestForest() {
    var b = null, bd = 1e9;
    FORESTS.forEach(function (f) { var d = GPS.raw ? boxGap(GPS.raw, f.b) : 0; if (d < bd) { bd = d; b = f; } });
    return { f: b, d: bd };
  }
  function ringMini(v, n) { return '<span class="g-ringmini" style="--pct:' + Math.min(100, Math.round(v / n * 100)) + '">' + icon('walk') + '</span>'; }
  function coachInfo() {
    var x = me(), t = T(), d = today(), now = Date.now(), fo = curForest(), sun = sunNow(), q = activeQuest();
    var here = !!x.here, wm = walkMin(x, d), sm = sitMin(x, d), bath = bathDay(x, d), back = backTo(), toSet = Math.round((sun.set - now) / 60000);
    var pname = back.p ? (back.p.name.length > 3 ? 'the entrance' : back.p.name) : 'the entrance';
    if (GPS.near) return { cls: 'near', ic: '<span class="g-neargd">' + guardianSVG(GPS.near, everMet(x, GPS.near) ? '' : 'sil') + '</span>', txt: '<strong>A Guardian is near!</strong>', kid: '<strong>!</strong>',
      say: 'A Guardian is near! Find the sign.', act: btn('sun small', 'scan', 'Find the sign', 'data-go="scan"') };
    if (x.timer) return { cls: 'timer', open: 'data-go="calm"', ic: icon('sit'), txt: '<b class="g-big" id="g-tclock">' + clock(timerLeft(x)) + '</b>', kid: '<b class="g-big" id="g-tclock">' + clock(timerLeft(x)) + '</b>', say: '' };
    if (GPS.far && !here) {
      var nf = nearestForest(), g = forestGo(nf.f);
      return { cls: 'far', ic: icon('car'), txt: '<strong>' + esc(nf.f.short) + '</strong> is the nearest forest' + (GPS.raw ? ', ' + km(nf.d) : ''), kid: icon('tree') + ' ' + (GPS.raw ? km(nf.d) : ''),
        say: 'The nearest forest is ' + nf.f.short + '.', act: dirBtn(g, 'Directions to ' + nf.f.short, 'small') };
    }
    if (here && now > sun.set) return { cls: 'dusk', ic: icon('moon'), txt: '<strong>The sun has set.</strong> Time to head back to ' + pname + '.', kid: icon('moon') + ' → ' + icon('car'),
      say: 'The sun has set. Time to head back.', act: back.p ? btn('small', 'car', pname, 'data-showp="' + back.p.name + '"') : '' };
    if (here && toSet <= back.min + 15) return { cls: 'dusk', ic: icon('sunset'), txt: '<strong>Sunset at ' + hm(sun.set) + '</strong> Start back to ' + pname + ' in ' + Math.max(0, toSet - back.min) + ' min (about ' + back.min + ' min walk).',
      kid: icon('sunset') + ' ' + Math.max(0, toSet - back.min) + ' min', say: 'The sun sets soon. Start walking back in ' + Math.max(0, toSet - back.min) + ' minutes.', act: back.p ? btn('light small', 'car', pname, 'data-showp="' + back.p.name + '"') : '' };
    if (q) {
      var nx = nextOnQuest(q), dots = q.stops.map(function (id) { return '<i class="' + (doneInRound(x, id) ? 'on' : '') + '"></i>'; }).join('');
      var far = nx && GPS.xy ? Math.round(dist(GPS.xy, stopXY(nx)) / 10) * 10 : null, fs = far !== null ? (far >= 1000 ? km(far) : far + ' m') : '';
      return { cls: 'trip', open: 'data-qsheet', ic: nx ? '<span class="g-neargd">' + guardianSVG(nx.id, everMet(x, nx.id) ? '' : 'sil') + '</span>' : icon('trophy'),
        txt: '<strong>' + esc(q.name) + '</strong><span class="g-dots">' + dots + '</span>' + (fs ? '<span>Next Guardian: ' + fs + '</span>' : ''), kid: '<span class="g-dots">' + dots + '</span>' + (fs ? ' ' + fs : ''),
        say: nx ? 'Follow the orange trail to the next Guardian.' : 'You found them all!' };
    }
    var sci = '';   // the study line lives on the Forest bath screen, so the map stays clear
    if (here && !bath && wm < BATH) {
      var more = BATH - wm, room = toSet - back.min - 5;
      return { cls: 'bath', open: 'data-go="calm"', ic: ringMini(wm, BATH),
        txt: '<strong>' + more + ' more minute' + (more > 1 ? 's' : '') + ' here</strong> and your forest bath walk is done.' + (room < 60 ? ' Sunset ' + hm(sun.set) : '') + sci,
        kid: icon('walk') + ' ' + more + ' → ' + icon('leaf'), say: more + ' more minutes of walking in the forest, then sit and look.', act: btn('light small', 'binoculars', 'Spot', 'data-go="spot"') };
    }
    if (here && !bath) return { cls: 'bath', open: 'data-go="calm"', ic: icon('sit'), txt: '<strong>Great walk!</strong> Now find a quiet spot and sit for a few minutes.' + sci, kid: icon('sit') + ' → ' + icon('leaf'),
      say: 'Great walk! Now sit quietly and look at the forest.', act: btn('small', 'sit', 'Sit', 'data-go="calm"') };
    if (here) return { cls: 'done', open: 'data-go="time"', ic: icon('leaf'), txt: '<strong>Forest bath done today!</strong> Every extra minute adds to your forest clock: ' + forestMin(x, d) + ' min so far.',
      kid: icon('leaf') + icon('check') + ' ' + forestMin(x, d), say: 'Forest bath done! Every minute here counts.', act: btn('light small', 'binoculars', 'Spot', 'data-go="spot"') };
    var h = new Date().getHours(), ic = now < sun.rise || now > sun.set ? 'moon' : now < sun.rise + 3 * 3600000 ? 'summer' : now > sun.set - 2 * 3600000 ? 'sunset' : 'summer';
    var line = now > sun.set ? 'Sunrise ' + hm(sunTimes(forestGo(fo).lat, forestGo(fo).lng, new Date(now + 86400000)).rise) : now < sun.rise ? 'Sunrise ' + hm(sun.rise) :
      now < sun.rise + 3 * 3600000 ? 'Birds sing most in the morning. Sunset ' + hm(sun.set) : 'Sunset today ' + hm(sun.set);
    var wl = wellness(x);
    if (wl.s < 100) line += ' · Wellness ' + wl.s + '/100';
    return { cls: 'start' + (x.visits.length ? '' : ' first'), ic: icon(ic), txt: '<strong>At the forest?</strong> Start your forest clock.<span>' + line + '</span>', kid: icon('tree') + icon('next'),
      say: 'At the forest? Tap the button to start your forest clock.', act: btn('small', 'here', T().words ? 'We\'re here' : '', 'data-checkin="' + fo.id + '"') };
  }
  function drawCoach() {
    var el = document.getElementById('g-coach');
    if (!el || !store.explorers.length) return;
    var c = coachInfo(), kid = !T().words;
    el.className = 'g-coach ' + c.cls + (kid ? ' kid' : '');
    el.innerHTML = '<div class="g-coachbody"' + (c.open ? ' role="button" tabindex="0" ' + c.open : '') + '><span class="g-coachic">' + c.ic + '</span><p>' + (kid ? c.kid : c.txt) + '</p></div>' +
      (kid && c.say ? '<button type="button" class="g-say" data-say="' + esc(c.say) + '" aria-label="Read it to me">' + icon('speak') + '</button>' : '') + (c.act || '');
  }
  function speak(text) {   // read aloud on the phone, only when a child taps the speaker
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text), v = speechSynthesis.getVoices().filter(function (o) { return /^en/.test(o.lang) && o.localService; })[0];
    if (v) u.voice = v;
    u.lang = 'en-CA'; u.rate = .95;
    speechSynthesis.speak(u);
  }

  VIEWS.home = function () {
    maybeInstall();
    if (!MV) buildMap();
    measure();
    drawRoute(); drawPins(); drawTop(); locBtn();
    if (MV.w && !MV.fitted) { MV.fitted = true; fitStart(); }
  };
  VIEWS.scan = function () { VIEWS.home(); openCamera('scan'); };

  // the pop-up sheet over the map: a Guardian, a parking lot, the quest
  function openSheet(html) {
    var s = document.getElementById('g-sheet');
    s.innerHTML = '<button type="button" class="g-x g-sheetx" data-sheetclose aria-label="Close">' + icon('close') + '</button>' + html;
    s.hidden = false; hopOnTap(s);
  }
  function closeSheet() { var s = document.getElementById('g-sheet'); if (s && !s.hidden) { s.hidden = true; s.innerHTML = ''; } }
  // "Are you sure?" as a card in the game, never the phone's own pop-up (Sanjeev, Dec 16 2026: "there are modal dialogues which
  // appear on stopping a plan, can it be not modal or system popup and just same web based popup"). Nothing happens until Yes.
  var ASKFN = null;
  function ask(text, ic, yes, fn) {
    var el = document.getElementById('g-confirm');
    if (!el) { el = document.createElement('div'); el.id = 'g-confirm'; el.className = 'g-confirm'; el.setAttribute('role', 'alertdialog'); app.appendChild(el); }
    ASKFN = fn;
    el.innerHTML = '<p>' + esc(text) + '</p><div class="g-row">' + btn('sun small', ic, yes, 'data-askyes') + btn('light small', 'close', 'Not now', 'data-askno') + '</div>';
    el.setAttribute('aria-label', text);
    el.hidden = false;
    el.querySelector('[data-askno]').focus();
  }
  function hideAsk() { var el = document.getElementById('g-confirm'); ASKFN = null; if (el) { el.hidden = true; el.innerHTML = ''; } }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ASKFN) hideAsk(); });
  function dirLink(p, label) {
    return dirBtn(p, label);
  }
  function pinSheet(id) {
    var s = stopById(id), x = me(), f = everMet(x, s.id), fr = doneInRound(x, s.id), st = stampsOf(x, s.id);
    var far = GPS.xy ? Math.round(dist(GPS.xy, stopXY(s)) / 10) * 10 : null;
    var marks = SEASONS.map(function (se) { return '<i class="' + (st[se] ? 'on ' : '') + 's-' + se + '" title="' + SEASON_NAME[se] + '"></i>'; }).join('');
    openSheet('<div class="g-sheethead"><div class="g-sheetgd' + (f ? '' : ' sil') + '">' + guardianSVG(s.id) + '</div><div><h2>' + (f ? esc(s.name) : '?') + '</h2>' +
      '<span class="g-seasons" aria-label="Seasons found">' + marks + '</span>' + (far !== null ? '<p class="g-far">' + icon('walk') + ' ' + (far >= 1000 ? km(far) : far + ' m') + '</p>' : '') + '</div></div>' +
      '<div class="g-row g-sheetbtns">' + (fr ? btn('small', 'card', 'My card', 'data-card="' + s.taxon + '"') + btn('light small', 'selfie', 'Photo with me', 'data-cam="selfie" data-arg="' + s.id + '"')
        : btn('small', 'scan', 'Scan my sign', 'data-go="scan"') + (DATA.draft ? btn('light small', 'here', 'Pretend I\'m here', 'data-stop="' + s.id + '"') : '') +
          (f ? btn('light small', 'card', 'My card', 'data-card="' + s.taxon + '"') : '')) +
      (!fr && questById('spot:' + s.id) ? btn('light small', 'route', 'Take me there', 'data-go="plan" data-arg="s:' + s.id + '"') : '') + '</div>');
  }
  function parkSheet(name) {
    var p = parking(name);
    openSheet('<div class="g-sheethead"><span class="g-ppin big"><b>' + (p.name.length > 3 ? 'P' : p.name) + '</b></span><div><h2>' + (p.where ? 'Entrance' : 'Parking ' + p.name) + '</h2>' +
      (p.where ? '<p class="g-small">' + esc(p.where) + '</p>' : '') + '</div></div><div class="g-sheetbtns">' + dirLink(p, 'Directions') + '</div>');
  }
  var CALM_AUTO = { sit: 1, walkmin: 1, bath: 1 };   // missions that open the forest bath timers
  function questSheet() {   // today's trip and missions
    var q = activeQuest(), x = me(), pl = curPlan();
    if (!q && !pl) return;
    var gds = q ? '<ul class="g-qgds">' + q.stops.map(function (id) { var f = doneInRound(x, id); return '<li class="' + (f ? 'on' : '') + '">' + guardianSVG(id, everMet(x, id) ? '' : 'sil') + (f ? '<i>' + icon('check') + '</i>' : '') + '</li>'; }).join('') + '</ul>' : '';
    var acts = (pl ? pl.acts : []).map(function (aid) {
      var a = actById(aid); if (!a) return '';
      var pr = actProgress(a), done = pr[0] >= pr[1];
      return '<li><button type="button" class="g-mission' + (done ? ' on' : '') + '"' + (done ? ' disabled' : !a.auto ? ' data-mdone="' + a.id + '"' : CALM_AUTO[a.auto] ? ' data-go="calm"' : ' disabled') + '>' + icon(a.icon) +
        '<span>' + esc(a.label) + '</span><b>' + (done ? icon('check') : a.auto ? pr[0] + '/' + pr[1] : icon('plus')) + '</b></button></li>';
    }).join('');
    var done = q && !q.spot && questDone(x, q);
    openSheet('<h2 class="g-sheettitle">' + (q ? esc(q.name) : 'Exploring ' + esc(curForest().short)) + '</h2>' + gds +
      (acts ? '<h3 class="g-h3">' + icon('star') + ' Missions</h3><ul class="g-missions">' + acts + '</ul>' : '') +
      '<div class="g-row g-sheetbtns">' + (done ? btn('sun small', 'share', 'Quest card', 'data-brag="' + q.id + '"') : '') +
      (q ? '' : btn('small', 'binoculars', 'Spot', 'data-go="spot"')) +
      btn('light small', 'flag', 'Change plan', 'data-go="quests"') + btn('light small', 'cross', 'Stop', 'data-stopq') + '</div>');
  }
  function forestSheet() {   // the four forests: switch the map, say "we're here", get directions
    var x = me(), cur = curForest();
    openSheet('<h2 class="g-sheettitle">' + icon('tree') + ' Forests</h2><ul class="g-forestlist">' + FORESTS.map(function (f) {
      var n = stopsIn(f.id).length, st = x.fvisit[f.id] || {};
      return '<li><button type="button" class="g-forestrow' + (f.id === cur.id ? ' on' : '') + '" data-forest="' + f.id + '">' + icon('tree') +
        '<span><strong>' + esc(f.name) + '</strong><small>' + (n ? n + ' Guardian' + (n > 1 ? 's' : '') + ' · ' : '') + 'Explore and spot' + (f.draft ? ' · place to confirm' : '') + '</small></span>' +
        '<span class="g-seasons" aria-label="Seasons visited">' + SEASONS.map(function (se) { return '<i class="' + (st[se] ? 'on ' : '') + 's-' + se + '"></i>'; }).join('') + '</span></button></li>';
    }).join('') + '</ul><div class="g-row g-sheetbtns">' +
      (x.here && x.here.f === cur.id ? btn('light small', 'car', 'We\'re leaving', 'data-leave') : btn('small', 'here', 'We\'re here', 'data-checkin="' + cur.id + '"')) +
      dirLink(forestGo(cur), 'Directions') + '</div>');
  }
  function startVisit(fid) {   // the forest clock starts (or moves to another forest)
    var x = me(), now = Date.now();
    if (x.here && x.here.f === fid) { x.here.last = now; return false; }
    if (x.here) closeVisit(now, true);
    x.here = { f: fid, s: now, last: now, w0: wellness(x).s };
    var got = logVisit(null, fid) ? PTS.visit : 0;
    save(); if (got) plus(got);
    return true;
  }
  function closeVisit(at, quiet) {   // the forest clock stops; the time goes into that day's record
    var x = me(), h = x.here;
    if (!h) return;
    var end = Math.max(h.s, Math.min(at, h.s + MAXV)), d = dayOf(h.s), o = x.ft[d] = x.ft[d] || {};
    o[h.f] = Math.round((o[h.f] || 0) + (end - h.s) / 1000);
    delete x.here;
    if (!quiet) { save(); drawBar(); drawCoach(); if (end - h.s >= WELL.keep * 60000) visitDone(h, (end - h.s) / 1000); }
  }
  function touchVisit() { var x = me(); if (x && x.here && Date.now() - x.here.last < HOLD) x.here.last = Date.now(); }
  function checkIn(fid) {
    var x = me();
    if (x.forest !== fid) goForest(fid);
    if (startVisit(fid)) toast(forestById(fid).short + ' ✓');
    drawBar(); drawCoach();
    if (GPS.watch === null && navigator.geolocation) locate();   // try location too, so the clock can stop by itself when you leave
  }
  function checkBath() {   // celebrate the moment today becomes a forest bath (the points come from the records)
    var x = me(), d = today();
    if (!bathDay(x, d) || x.bseen[d]) return;
    x.bseen[d] = 1; save(); plus(PTS.bath);
    toast('Forest bath!');
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
  var LASTSAVE = 0;
  function visitTick() {   // every 20 seconds while the app is on screen: keep the clock alive, refresh the minutes and the coach
    if (!store.explorers.length || document.hidden) return;
    var x = me();
    if (!x.here) return;
    touchVisit(); checkBath(); drawBar();
    if (!mapwrap.hidden) drawCoach();
    if (Date.now() - LASTSAVE > 60000) { LASTSAVE = Date.now(); save(); }
  }
  function stillCheck() {   // back after a long gap: ask whether the family is still in the forest
    var x = me(), h = x && x.here;
    if (!h) return;
    var gap = Date.now() - h.last;
    if (dayOf(h.s) !== today() || Date.now() - h.s > MAXV) { closeVisit(h.last); return; }
    if (gap < HOLD) return;
    if (mapwrap.hidden) go('home');
    openSheet('<div class="g-sheethead"><span class="g-sheeticon">' + icon('clock') + '</span><h2>Still at ' + esc(forestById(h.f).short) + '?</h2></div>' +
      '<div class="g-row g-sheetbtns">' + btn('small', 'tree', 'Still here', 'data-still="yes"') + btn('light small', 'car', 'We left', 'data-still="no"') + '</div>');
  }
  function farSheet() {   // not at any forest: the four forests, nearest first, with directions
    var list = FORESTS.slice();
    if (GPS.raw) list.sort(function (a, b) { return dist(GPS.raw, [(a.b[0] + a.b[2]) / 2, (a.b[1] + a.b[3]) / 2]) - dist(GPS.raw, [(b.b[0] + b.b[2]) / 2, (b.b[1] + b.b[3]) / 2]); });
    openSheet('<div class="g-sheethead"><span class="g-sheeticon">' + icon('car') + '</span><h2>You\'re not at a forest yet</h2></div><ul class="g-forestlist">' + list.map(function (f) {
      var g = forestGo(f), k = GPS.raw ? km(dist(GPS.raw, [(f.b[0] + f.b[2]) / 2, (f.b[1] + f.b[3]) / 2])) : '';
      return '<li class="g-farrow"><span><strong>' + esc(f.short) + '</strong>' + (k ? '<small>' + k + '</small>' : '') + '</span>' +
        dirBtn(g, 'Directions', 'light small') + '</li>';
    }).join('') + '</ul>');
  }

  // ------------------------------------------------------------------ where am I: the phone's location, only while the map is open; never stored or sent
  var GPS = { watch: null, xy: null, acc: 0, follow: false, last: null, t: 0, far: false, near: null, unsaved: 0 };
  function locBtn() {
    var b = document.getElementById('g-locate');
    if (b) b.className = 'g-mbtn' + (GPS.watch !== null ? ' on' : '') + (GPS.follow ? ' follow' : '');
  }
  function locate() {
    if (GPS.watch !== null) { GPS.follow = true; locBtn(); if (GPS.xy) centreOn(GPS.xy, Math.max(MV.z, 1.2)); else if (GPS.far) farSheet(); return; }   // the list of forests, on request
    if (!navigator.geolocation) { toast('This phone can\'t share where it is'); return; }
    GPS.follow = true; locBtn();
    GPS.watch = navigator.geolocation.watchPosition(onPos, function (err) {
      if (err.code === 1) { stopGPS(); toast('Location is off for this page'); }        // the grown-up said no
      else if (!GPS.xy && !GPS.warned) { GPS.warned = true; toast('Looking for you… go outside for a better signal'); }   // keep trying
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  }
  function stopGPS() {
    if (GPS.watch !== null && navigator.geolocation) navigator.geolocation.clearWatch(GPS.watch);
    GPS.watch = null; GPS.xy = null; GPS.follow = false; GPS.last = null; GPS.near = null;
    if (GPS.unsaved) { GPS.unsaved = 0; save(); }
    if (MV) { drawPins(); drawTop(); locBtn(); document.getElementById('g-macc').setAttribute('r', 0); }
  }
  function onPos(p) {
    if (!MV) return;
    var xy = toXY(p.coords.latitude, p.coords.longitude), acc = Math.min(p.coords.accuracy || 50, 500);
    GPS.raw = xy;
    var inF = forestAt(xy, 400), nearF = inF || forestAt(xy, 3000);
    var xv = me();
    if (xv.here && !inF && acc < 150) closeVisit(Date.now());   // you've left the forest: the clock stops
    if (!nearF) {   // at home or in town: the coach card offers directions
      GPS.xy = null; GPS.near = null; drawPins();
      if (!GPS.far) { GPS.far = true; drawCoach(); }
      return;
    }
    if (nearF.id !== GPS.fid) { GPS.fid = nearF.id; if (nearF.id !== curForest().id) { goForest(nearF.id); toast(nearF.short); } }   // only when you arrive somewhere new, so a chosen forest stays put
    if (inF) { if (startVisit(inF.id)) toast(inF.short + ' ✓'); touchVisit(); }   // arriving starts the forest clock by itself
    var first = !GPS.xy;
    GPS.far = false; GPS.xy = xy; GPS.acc = acc;
    walked(xy, acc, p.timestamp || Date.now());
    var dot = document.getElementById('g-medot');
    dot.hidden = false; dot.setAttribute('data-x', xy[0]); dot.setAttribute('data-y', xy[1]);
    var c = document.getElementById('g-macc'); c.setAttribute('cx', xy[0]); c.setAttribute('cy', xy[1]); c.setAttribute('r', acc);
    if (GPS.follow) { if (first) centreOn(xy, Math.max(MV.z, 1.2)); else centreOn(xy); } else place();
    nearCheck(); drawTop();
  }
  function walked(xy, acc, t) {   // metres walked today; car rides don't count (faster than a run)
    if (acc > 25) return;
    if (!GPS.last) { GPS.last = xy; GPS.t = t; return; }
    var d = dist(xy, GPS.last), dt = Math.max(1, (t - GPS.t) / 1000);
    if (d < 8) return;
    if (d / dt < 3) {
      var x = me(), k = today(); x.walk[k] = Math.round((x.walk[k] || 0) + d);
      GPS.unsaved += d;
      if (GPS.unsaved > 60) { GPS.unsaved = 0; save(); }
    }
    GPS.last = xy; GPS.t = t;
  }
  function nearCheck() {
    var x = me(), best = null, bd = 1e9;
    STOPS.forEach(function (s) { if (doneInRound(x, s.id)) return; var d = dist(GPS.xy, stopXY(s)); if (d < bd) { bd = d; best = s; } });   // any forest's signs
    var near = best && bd <= NEAR + Math.min(GPS.acc, 30) ? best.id : null;
    if (near !== GPS.near) {
      if (near && navigator.vibrate) navigator.vibrate([80, 60, 80]);
      GPS.near = near; drawPins();
    }
  }

  // ------------------------------------------------------------------ quests: pick a course, pick missions, walk it
  function questCard(q, aq) {
    var x = me(), done = questDone(x, q);
    return '<li><button type="button" class="g-quest' + (aq && aq.id === q.id ? ' active' : '') + (done ? ' done' : '') + '" data-go="plan" data-arg="q:' + q.id + '">' + miniMap(q) +
      '<span class="g-qinfo"><strong>' + esc(q.name) + '</strong>' +
      '<span class="g-qstats">' + stat('walk', km(q.m)) + stat('clock', mins(q)) + '<span class="g-lvdots" aria-label="Level ' + q.level + ' of 3">' + [1, 2, 3].map(function (n) { return '<i class="' + (n <= q.level ? 'on' : '') + '"></i>'; }).join('') + '</span></span>' +
      '<span class="g-qgd">' + q.stops.map(function (id) { return '<span class="' + (doneInRound(x, id) ? 'on' : '') + '">' + guardianSVG(id, everMet(x, id) ? '' : 'sil') + '</span>'; }).join('') + '</span></span>' +
      (aq && aq.id === q.id ? '<i class="g-qbadge now">' + icon('flag') + '</i>' : done ? '<i class="g-qbadge">' + icon('check') + '</i>' : '') + '</button></li>';
  }
  VIEWS.quests = function () {   // what do you want to do? Three big choices. Doing a course is never required.
    var fo = curForest(), n = stopsIn(fo.id).length;
    function choice(ic, title, sub, attrs, cls) {
      return '<button type="button" class="g-choice2 ' + (cls || '') + '" ' + attrs + '>' + icon(ic) + '<span><strong>' + title + '</strong><small>' + sub + '</small></span>' + icon('next') + '</button>';
    }
    view.innerHTML = myPlans() + '<div class="g-fpills" role="group" aria-label="Forest">' + FORESTS.map(function (f) {
      return '<button type="button" class="g-fpill' + (f.id === fo.id ? ' on' : '') + '" data-pickforest="' + f.id + '" aria-pressed="' + (f.id === fo.id) + '">' + icon('tree') + esc(f.short) + '</button>';
    }).join('') + '</div>' +
      '<h2 class="g-title">What do you want to do?</h2><div class="g-choices">' +
      choice('binoculars', 'Explore', 'Wander anywhere and spot living things', 'data-explore="' + fo.id + '"', 'sun') +
      choice('pin', 'Find Guardians', n ? n + ' hidden in this forest' : 'None in this forest yet', 'data-go="guardians"' + (n ? '' : ' disabled')) +
      choice('leaf', 'Forest bath', 'Walk 15 minutes, sit 15 minutes', 'data-go="calm"', 'calm') + '</div>';
  };
  function tripDots(q) { var x = me(); return '<span class="g-dots">' + q.stops.map(function (id) { return '<i class="' + (doneInRound(x, id) ? 'on' : '') + '"></i>'; }).join('') + '</span>'; }
  function myPlans() {   // the Plan tab starts with the plan you are on (review, change, stop) and any trip waiting in another forest
    var x = me(), q = activeQuest(), pl = curPlan(), fo = curForest(), out = '';
    if (q || pl) {
      var acts = pl ? pl.acts.map(actById).filter(Boolean) : [], dn = acts.filter(function (o) { return actProgress(o)[0] >= (o.n || 1); }).length;
      out += '<section class="g-myplan"><p class="g-eyebrow">' + icon('flag') + ' My plan now</p>' +
        '<h3>' + icon(q ? 'route' : 'binoculars') + ' ' + esc(q ? q.name : 'Explore ' + fo.short) + (q ? ' ' + tripDots(q) : '') + '</h3>' +
        (acts.length ? '<p class="g-small">' + icon('star') + ' ' + dn + ' of ' + acts.length + ' missions done' + (Object.keys(x.trips).length ? ' (missions count in every forest)' : '') + '</p>' : '') +
        '<div class="g-row">' + btn('small', 'map', 'Continue', 'data-go="home"') + btn('light small', 'flag', 'Change', 'data-go="plan" data-arg="' + esc(tripArg(q, fo.id)) + '"') +
        btn('light small', 'cross', 'Stop', 'data-stopq') + '</div></section>';
    }
    var wait = Object.keys(x.trips).filter(function (f) { return f !== fo.id && questById(x.trips[f].id); });
    if (wait.length) out += '<section class="g-myplan wait"><p class="g-eyebrow">' + icon('pin') + ' Waiting in another forest</p><ul class="g-waitlist">' + wait.map(function (f) {
      var wq = questById(x.trips[f].id);
      return '<li><span><strong>' + esc(wq.name) + '</strong> ' + tripDots(wq) + '<small>' + esc(forestById(f).short) + '</small></span>' +
        btn('small', 'car', 'Go there', 'data-resumetrip="' + f + '"') + btn('light small', 'trash', 'Drop', 'data-droptrip="' + f + '"') + '</li>';
    }).join('') + '</ul></section>';
    return out;
  }
  VIEWS.guardians = function () {   // one Guardian and back, or (for older players) a longer course
    var x = me(), fo = curForest(), aq = activeQuest(), st = stopsIn(fo.id), t = T();
    var qs = (DATA.quests || []).filter(function (q) { return (q.forest || 'rsbb') === fo.id && q.level <= t.courses; });
    view.innerHTML = '<h2 class="g-title">' + icon('pin') + ' Find Guardians</h2>' +
      (st.length ? '<h3 class="g-h3 plain">' + icon('pin') + ' One Guardian and back</h3><div class="g-onegd">' + st.map(function (s1) {
        var r = questById('spot:' + s1.id), f = everMet(x, s1.id);
        return '<button type="button" data-go="plan" data-arg="s:' + s1.id + '" aria-label="' + (f ? esc(s1.name) : 'A hidden Guardian') + '">' + guardianSVG(s1.id, f ? '' : 'sil') + (r ? '<small>' + km(r.m) + '</small>' : '') + '</button>';
      }).join('') + '</div>' : '<p class="g-center">No Guardian signs in ' + esc(fo.short) + ' yet. Explore and spot still counts.</p>') +
      (qs.length ? '<h3 class="g-h3 plain">' + icon('route') + ' A longer course</h3><ul class="g-quests">' + qs.map(function (q) { return questCard(q, aq); }).join('') + '</ul>' : '') +
      '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="quests"') + '</div>';
  };
  function stat(ic, v) { return '<span class="g-stat">' + icon(ic) + '<b>' + v + '</b></span>'; }
  function actById(id) { return (DATA.activities || []).filter(function (a) { return a.id === id; })[0] || null; }
  var PLAN = null;
  function planArg(arg) { arg = String(arg || ''); return arg.indexOf(':') === 1 ? { kind: arg[0], id: arg.slice(2) } : { kind: 'q', id: arg }; }
  function forestMini(f) {   // the whole forest, for "explore" plans
    var b = f.b, pad = 120, w = b[2] - b[0] + 2 * pad, h = Math.max(b[3] - b[1] + 2 * pad, w * .5), y0 = (b[1] + b[3]) / 2 - h / 2;
    return '<svg class="g-mini big" viewBox="' + (b[0] - pad) + ' ' + y0 + ' ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" preserveAspectRatio="xMidYMid meet">' +
      '<rect x="' + (b[0] - pad) + '" y="' + y0 + '" width="' + w + '" height="' + h + '" fill="#efe7d2"/>' + layers(false) + '</svg>';
  }
  VIEWS.plan = function (arg, picking) {   // a trip: the route, the Guardians, today's missions (picked for you), go
    var a = planArg(arg), q = a.kind === 'q' ? questById(a.id) : a.kind === 's' ? questById('spot:' + a.id) : null;
    var xfo = a.kind === 'x' ? FORESTS.filter(function (f) { return f.id === a.id; })[0] : null;
    if (!q && !xfo) return VIEWS.quests();
    var x = me(), t = T(), aq = activeQuest(), pl = curPlan();
    var mine = q ? !!(aq && aq.id === q.id && !questDone(x, q)) : !!(pl && !aq && (pl.f || curForest().id) === xfo.id && !round(xfo.id).fin);
    if (!picking) PLAN = (pl && pl.acts.length ? pl.acts : autoMissions()).slice();
    var go = q ? parking(q.start) : forestGo(xfo), missions = '';
    if (picking) missions = '<div class="g-acts">' + (DATA.activities || []).map(function (o) {
      var on = PLAN.indexOf(o.id) >= 0;
      return '<button type="button" class="g-act' + (on ? ' on' : '') + '" data-act="' + o.id + '" aria-pressed="' + on + '">' + icon(o.icon) + '<span>' + esc(o.label) + '</span><i>' + icon('check') + '</i></button>';
    }).join('') + '</div>';
    else if (PLAN.length || t.pick) missions = '<div class="g-mchips">' + PLAN.map(function (id) {
      var o = actById(id); return o ? '<span class="g-mchip">' + icon(o.icon) + '<span>' + esc(o.label) + '</span></span>' : '';
    }).join('') + (t.pick ? '<button type="button" class="g-mchip edit" data-pickm="' + a.kind + ':' + a.id + '">' + icon('plus') + '<span>' + (PLAN.length ? 'Change' : 'Add missions') + '</span></button>' : '') + '</div>';
    var sa = a.kind + ':' + a.id;
    view.innerHTML = (q ? '<div class="g-planmap">' + miniMap(q, 'big') + '</div><h2 class="g-title">' + esc(q.name) + '</h2>' +
      '<div class="g-qstats big">' + stat('walk', km(q.m)) + stat('clock', mins(q)) + '</div>' +
      '<div class="g-qgd big">' + q.stops.map(function (id2) { return '<span class="' + (mine && doneInRound(x, id2) ? 'on' : '') + '">' + guardianSVG(id2, everMet(x, id2) ? '' : 'sil') + '</span>'; }).join('') + '</div>'
      : '<div class="g-planmap">' + forestMini(xfo) + '</div><h2 class="g-title">Explore ' + esc(xfo.short) + '</h2>') +
      (mine ? '<p class="g-center g-small">' + icon('check') + ' This is your plan now. Change the missions, then tap ' + (picking ? '"Save my plan"' : '"Back to the map"') + '.</p>' : '') +
      (missions ? '<h3 class="g-h3">' + icon('star') + ' Missions <small>optional</small></h3>' + missions : '') +
      (people().length > 1 ? '<section class="g-together plan"><h2>' + icon('group') + (t.words ? ' Who\'s coming?' : '') + '</h2><div class="g-pets">' + togetherRow() + '</div>' +
        (t.words ? '<p class="g-small">Everyone ticked gets the Guardians, cards, points and kilometres from this plan (a pet gets the walk and forest time).</p>' : '') + '</section>' : '') +
      '<div class="g-actions">' + btn('big', mine ? (picking ? 'check' : 'map') : 'flag', mine ? (picking ? 'Save my plan' : 'Back to the map') : 'Let\'s go', 'data-startplan="' + sa + '"') +
      dirLink(go, 'Directions to ' + (go.where || go.name)) + '</div>';
  };
  function startPlan(arg) {
    var a = planArg(arg), x = me(), pl = curPlan();
    var q = a.kind === 'x' ? null : questById(a.kind === 's' ? 'spot:' + a.id : a.id), fid = q ? q.forest || 'rsbb' : a.id;
    forestTrip(x, fid);   // another forest's trip waits there; this forest's paused trip comes back
    // Carrying on with the plan you are on keeps its challenges and missions; anything else is a new plan: new random challenges
    var aq = activeQuest(), cont = q ? !!(aq && aq.id === q.id && !questDone(x, q)) : !!(pl && !aq && pl.f === fid && !round(fid).fin);
    if (!cont) newRound(x, fid, q && q.spot ? q.stops : null);
    if (!cont || !pl) x.plan = { pid: rid(), d: today(), last: today(), f: fid, acts: (PLAN || []).slice(), done: {} };
    else { pl.acts = (PLAN || []).slice(); pl.f = fid; }
    x.lastActs = (PLAN || []).slice();
    var isNew = q && !cont;
    if (q) { if (isNew) x.quest = { id: q.id, d: today() }; x.forest = fid; }
    else { delete x.quest; x.forest = fid; }
    save();
    go('home');
    if (MV.w) { drawTop(); fitStart(); }
    toast(q ? (isNew ? 'Follow the orange trail!' : q.name) : 'Tap Spot when you see something alive!');
  }
  function questDone(x, q) { return !!(x.qdone && x.qdone[round(q.forest || 'rsbb', x).pid + ':' + q.id]); }   // finished in this round
  function planDays(pl) {   // every day of the plan so far (a plan can run over several days)
    var out = [], t = today(), d = new Date((pl ? pl.d : t) + 'T12:00:00');
    for (var i = 0; i < 400; i++) { var k = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); if (k > t) break; out.push(k); d.setDate(d.getDate() + 1); }
    return out.length ? out : [t];
  }
  function actProgress(a) {   // [done, needed] for one mission, from what this explorer did on the days of this plan
    var x = me(), pl = curPlan(), days = planDays(pl), n = a.n || 1, have = 0;
    function sum(f) { return days.reduce(function (t, d) { return t + (f(d) || 0); }, 0); }
    var cardsIn = Object.keys(x.cards).filter(function (k) { return days.indexOf(x.cards[k]) >= 0; });
    days.forEach(function (d) { (x.spots[d] || []).forEach(function (id) { if (cardsIn.indexOf(String(id)) < 0) cardsIn.push(String(id)); }); });   // spotted, new or not
    if (a.auto === 'photo') have = sum(function (d) { return x.snaps[d]; });
    else if (a.auto === 'cards') have = cardsIn.length;
    else if (a.auto === 'birds') have = cardsIn.filter(function (k) { var s = speciesById(k); return s && s.group === 'bird'; }).length;
    else if (a.auto === 'quiz') have = sum(function (d) { return x.qday[d]; });
    else if (a.auto === 'sit') have = sum(function (d) { return sitMin(x, d); });
    else if (a.auto === 'walkmin') have = sum(function (d) { return walkMin(x, d); });
    else if (a.auto === 'bath') have = days.some(function (d) { return bathDay(x, d); }) ? 1 : 0;
    else have = pl && pl.done[a.id] ? 1 : 0;
    return [Math.min(have, n), n];
  }
  function checkMissions() {   // a mission just finished: points, once per mission per day
    var x = me(), pl = curPlan();
    if (!pl) return;
    pl.acts.forEach(function (aid) {
      var a = actById(aid), k = pl.pid + ':' + aid;   // once per mission per plan
      if (a && !x.adone[k] && actProgress(a)[0] >= (a.n || 1)) { x.adone[k] = 1; plus(PTS.act); toast('Mission done: ' + a.label); }
    });
  }

  // ------------------------------------------------------------------ forest bath: a slow walk and a quiet sit, with timers that keep going while the phone sleeps
  var TIMER_T = null;
  function timerLeft(x) { var t = x.timer; return t ? Math.max(0, t.m * 60000 - (Date.now() - t.s)) : 0; }
  function clock(ms) { var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function startTimer(arg) {
    var p = String(arg).split(':'), x = me();
    if (x.timer) endTimer();
    x.timer = { k: p[0], m: Number(p[1]), s: Date.now() };
    save(); VIEWS.calm(); tickTimer();
  }
  function endTimer() {   // add the time spent so far to today's minutes; returns true if this made today a forest bath
    var x = me(), t = x.timer;
    if (!t) return false;
    var secs = Math.min(t.m * 60, Math.floor((Date.now() - t.s) / 1000)), d = today(), old = Math.min(sitMin(x, d), BATH), seen = !!x.bseen[d];
    delete x.timer;
    if (t.k === 'sit') x.sits[d] = (x.sits[d] || 0) + Math.floor(secs / 60);
    else x.wmin[d] = (x.wmin[d] || 0) + secs;   // a walk timer from Round 7, still running on someone's phone
    var got = (Math.min(sitMin(x, d), BATH) - old) * PTS.sitmin;
    save(); if (got > 0) plus(got);
    checkBath();
    return !seen && !!x.bseen[d];
  }
  function tickTimer() {   // once a second while a timer runs: the big clock, the chip on the map, and the finish
    clearTimeout(TIMER_T);
    var x = me();
    if (!x.timer) return;
    var left = timerLeft(x), k = x.timer.k;
    if (left <= 0) {
      var bath = endTimer();
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      if (!view.hidden && document.getElementById('g-calm')) { VIEWS.calm(); leaves(document.getElementById('g-crings'), bath ? 40 : 18); }
      else drawTop();
      if (!bath) toast((k === 'sit' ? 'Sit done' : 'Walk done') + ' ✓');
      return;
    }
    ['g-calmclock', 'g-tclock'].forEach(function (id) { var el = document.getElementById(id); if (el) el.textContent = clock(left); });
    TIMER_T = setTimeout(tickTimer, 1000);
  }
  VIEWS.calm = function () {
    var x = me(), t = T(), d = today(), w = walkMin(x, d), si = sitMin(x, d), tm = x.timer, bath = bathDay(x, d);
    function ring(ic, v, label) {
      return '<div class="g-cring' + (v >= BATH ? ' full' : '') + '" style="--pct:' + Math.min(100, Math.round(v / BATH * 100)) + '" role="img" aria-label="' + label + ' ' + v + ' of ' + BATH + ' minutes">' +
        icon(ic) + '<b>' + Math.min(v, 99) + '<small>/' + BATH + '</small></b></div>';
    }
    view.innerHTML = '<div id="g-calm"><h2 class="g-title">' + icon('leaf') + ' Forest bath</h2>' +
      '<div class="g-crings" id="g-crings">' + ring('walk', w, 'In the forest') + '<span class="g-cop">+</span>' + ring('sit', si, 'Sitting') +
      '<span class="g-cop">=</span><div class="g-cbath' + (bath ? ' on' : '') + '" role="img" aria-label="' + (bath ? 'Forest bath done today' : 'Forest bath') + '">' + icon(bath ? 'check' : 'tree') + '</div></div>' +
      (tm ? '<div class="g-calmrun"><div class="g-breathe ' + tm.k + '">' + icon(tm.k === 'sit' ? 'tree' : 'walk') + '</div><p class="g-calmclock" id="g-calmclock">' + clock(timerLeft(x)) + '</p></div>' +
          '<div class="g-actions">' + btn('light', 'cross', 'Stop', 'data-timerstop') + '</div>'
        : (x.here ? '' : '<div class="g-actions">' + btn('', 'here', t.words ? 'We\'re here' : '', 'data-checkin="' + curForest().id + '"') + '</div>') +
          '<div class="g-calmpick"><div class="g-minrow">' + icon('sit') + t.sit.map(function (m) { return '<button type="button" class="g-mins" data-timer="sit:' + m + '">' + m + '<small>min</small></button>'; }).join('') + '</div></div>') +
      (t.science ? '<p class="g-small g-center">In a study in 24 forests, about 15 minutes of walking and 15 of sitting in a forest meant lower stress hormones, pulse and blood pressure than the same in a city.</p>' : '') +
      (t.words ? '<p class="g-small g-center">' + (x.here ? 'The walk ring fills by itself while your forest clock runs.' : 'Tap "We\'re here" at the forest: the walk ring fills while your forest clock runs.') + '</p>' : '') +
      '<div class="g-actions">' + btn('light small', 'lock', 'Why?', 'data-go="grownups"') + '</div></div>';
  };

  // ------------------------------------------------------------------ explore and spot: record living things seen today, in any forest, no course needed
  var SPOT_GROUP = 'all';
  function likely(s) { var m = new Date().getMonth(); return s.months[m] * 3 + s.months[(m + 11) % 12] + s.months[(m + 1) % 12]; }
  VIEWS.spot = function (grp) {
    SPOT_GROUP = grp || SPOT_GROUP;
    var x = me(), got = x.spots[today()] || [], fid = forestHere();
    var t = T(); if (!t.groups) SPOT_GROUP = 'all';
    var groups = t.groups ? ['all'].concat(Object.keys(GROUPS).filter(function (g) { return SPECIES.some(function (s) { return s.group === g; }); })) : [];
    var list = SPECIES.filter(function (s) { return SPOT_GROUP === 'all' || s.group === SPOT_GROUP; }).sort(function (a, b) { return likely(b) - likely(a); }).slice(0, t.spotMax);
    view.innerHTML = '<h2 class="g-title">' + icon('binoculars') + ' What did you spot?</h2>' +
      '<div class="g-row g-groups">' + groups.map(function (g) {
        return '<button type="button" class="g-gchip' + (g === SPOT_GROUP ? ' on' : '') + '" data-spotgroup="' + g + '" aria-label="' + (g === 'all' ? 'Everything' : GROUPS[g]) + '">' + (g === 'all' ? icon('star') : icon(g)) + '</button>';
      }).join('') + '</div>' +
      '<p class="g-spotcount">' + icon('eye') + ' <b>' + got.length + '</b> today' + (fid ? ' · ' + esc(forestById(fid).short) : '') + '</p>' +
      '<ul class="g-spotgrid">' + list.map(function (s) {
        var on = got.indexOf(s.id) >= 0;
        return '<li><button type="button" class="g-spotsp' + (on ? ' on' : '') + '" data-spotsp="' + s.id + '"><img src="' + BASE + s.photo + '" alt="" loading="lazy">' + charChip(s, 'g-chtile', s.id % 7) + '<span>' + esc(s.name) + '</span>' + (on ? '<i>' + icon('check') + '</i>' : '') + '</button></li>';
      }).join('') + '</ul>';
  };
  VIEWS.spotted = function (id) {   // "did you really see it?" then the reward
    var sp = speciesById(id);
    if (!sp) return VIEWS.spot();
    var already = (me().spots[today()] || []).indexOf(sp.id) >= 0;
    view.innerHTML = '<section class="g-stage stamped" id="g-stage"><img class="g-spotimg" src="' + BASE + sp.photo + '" alt="' + esc(sp.name) + '">' +
      (charSVG(sp) ? '<div class="g-stage-gd roam-' + roamOf(sp) + '">' + charSVG(sp) + '</div>' : '') + '</section>' +
      '<p class="g-fc-group g-center">' + icon(sp.group) + ' ' + GROUPS[sp.group] + '</p><h2 class="g-title">' + esc(sp.name) + '</h2>' +
      '<div class="g-actions">' + (already ? '<p class="g-note">' + icon('check') + ' Spotted today</p>' : btn('sun big', 'check', 'Saw it!', 'data-saw="' + sp.id + '"')) +
      btn('light', 'card', 'Read my card', 'data-card="' + sp.id + '"') + btn('light', 'binoculars', 'Spot something else', 'data-go="spot"') + '</div>' + credit(sp);
  };
  function sawIt(id) {
    var x = me(), d = today(), l = x.spots[d] = x.spots[d] || [], got = 0, fid = forestHere();
    id = Number(id);
    if (l.indexOf(id) < 0) { l.push(id); got += PTS.spot; }
    if (!x.cards[id]) { x.cards[id] = d; got += PTS.card; }
    if (fid && logVisit(null, fid)) got += PTS.visit;
    save(); plus(got);
    replaceV('spotted', id);
    VIEWS.spotted(id);
    leaves(document.getElementById('g-stage'));
  }

  // ------------------------------------------------------------------ me: level, points, walks, quests, badges, and a brag card to share
  function totalWalk(x) { return Object.keys(x.walk).reduce(function (a, k) { return a + x.walk[k]; }, 0); }
  function isForestBadge(b) { return b[0] === 'tree' && FORESTS.some(function (f) { return f.short === b[1]; }); }
  function badges(x) {
    var km1 = totalWalk(x) / 1000, nq = Object.keys(x.qdone), right = Object.keys(x.quiz).filter(function (k) { return x.quiz[k]; }).length, nc = Object.keys(x.cards).length;
    var list = [['diary', 'First visit', x.visits.length >= 1]];
    FORESTS.forEach(function (f) { list.push(['tree', f.short, !!x.fvisit[f.id]]); });
    list.push(['tree', 'All ' + FORESTS.length + ' forests', FORESTS.every(function (f) { return x.fvisit[f.id]; })], ['binoculars', '25 spotted', totalSpots(x) >= 25],
      ['sit', 'First sit', Object.keys(x.sits).some(function (d) { return x.sits[d] > 0; })], ['leaf', 'Forest bath', bathDays(x) >= 1], ['leaf', '5 forest baths', bathDays(x) >= 5], ['clock', '60 forest minutes', forestMinutes(x) >= 60]);
    (DATA.quests || []).forEach(function (q) { list.push(['flag', q.name, nq.some(function (k) { return k.split(':')[0] === q.id; })]); });
    SEASONS.forEach(function (se) { list.push([se, SEASON_NAME[se] + ' stamp', STOPS.some(function (s) { return stampsOf(x, s.id)[se]; })]); });
    list.push(['walk', '1 km', km1 >= 1], ['walk', '5 km', km1 >= 5], ['walk', '10 km', km1 >= 10],
      ['cards', '10 cards', nc >= 10], ['cards', 'All cards', nc >= SPECIES.length], ['quiz', '10 right', right >= 10]);
    return list;
  }
  var ME_ALL = false;
  function fmtMin(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : ''); }
  function weekMin(x) { var t = 0; for (var i = 0; i < 7; i++) t += forestMin(x, dayOf(Date.now() - i * 86400000)); return t; }
  VIEWS.me = function () {
    var x = me(), t = T(), p = points(x), lv = level(p), n = foundCount(), d = today();
    var pets = store.explorers.map(function (e, i) {   // tap to play as someone else; the name shows under the picture (older groups)
      return '<button type="button" class="g-petbtn named' + (i === store.cur ? ' on' : '') + '" data-pet="' + i + '" aria-label="Play as ' + esc(nameOf(e)) + '">' + petBadge(e) +
        (t.words ? '<small>' + esc(nameOf(e)) + '</small>' : '') + '</button>';
    }).join('') + '<button type="button" class="g-petbtn add" data-go="people" aria-label="Who\'s coming: add or change">' + icon(store.explorers.length < MAX_EXPLORERS ? 'plus' : 'group') + '</button>';
    var slots = STOPS.map(function (s1) {
      var st = stampsOf(x, s1.id), f = !!st[SEASON];
      var marks = SEASONS.map(function (se) { return '<i class="' + (st[se] ? 'on ' : '') + 's-' + se + '" title="' + SEASON_NAME[se] + '"></i>'; }).join('');
      return '<li class="g-slot' + (f ? ' found' : '') + '">' + guardianSVG(s1.id) + '<span class="g-slot-name">' + (f ? esc(s1.name) : '?') + '</span>' +
        '<span class="g-seasons" aria-label="Seasons found">' + marks + '</span>' + (f ? '<span class="g-tick">' + icon('check') + '</span>' : '') + '</li>';
    }).join('');
    var bs = badges(x), got = bs.filter(function (b) { return b[2]; }), show1 = ME_ALL ? bs : got.concat(bs.filter(function (b) { return !b[2] && isForestBadge(b); }), bs.filter(function (b) { return !b[2] && !isForestBadge(b); }).slice(0, 3));   // every forest, then the next 3 others
    view.innerHTML = '<div class="g-pets g-center">' + pets + '</div>' +
      (store.explorers.length > 1 ?
        '<section class="g-together">' + '<h2>' + icon('group') + (t.words ? ' With you' : '') + '</h2><div class="g-pets">' + togetherRow(true) + '</div>' +
        (t.words ? '<p class="g-small">Everyone ticked gets what you find together. Pets get the walk and the forest time.</p>' : '') +
        '<div class="g-row">' + btn('light small', 'group', 'Edit', 'data-go="people"') + btn('light small', 'diary', 'Report', 'data-go="report"') + '</div></section>' :
        '<section class="g-together one">' + '<h2>' + icon('group') + (t.words ? ' Out with family or a pet?' : '') + '</h2>' + btn('light small', 'plus', 'Add someone', 'data-go="people"') + '</section>') +
      '<section class="g-mehero"><div class="g-lvring" style="--pct:' + lv.pct + '">' + icon('lv' + lv.n) + '</div>' +
      '<div><p class="g-lvname">' + lv.name + '</p><p class="g-bigpts">' + icon('star') + '<b>' + p + '</b></p>' +
      (t.words ? '<p class="g-small">' + (lv.next !== null ? (lv.next - p) + ' more points to ' + LEVELS[lv.n + 1][1] : 'Top level!') + '</p>' : '') + '</div></section>' +
      '<button type="button" class="g-timecard' + (x.here ? ' live' : '') + '" data-go="time">' + icon('clock') + '<span><b>' + fmtMin(forestMin(x, d)) + '</b>' +
      (t.words ? ' in a forest today<small>' + fmtMin(weekMin(x)) + ' this week' + (x.here ? ' · clock running' : '') + '</small>' : '') + '</span>' + wellRing(wellness(x).s, undefined, 'small') + icon('next') + '</button>' +
      '<div class="g-tiles4">' + stat('walk', km(totalWalk(x))) + stat('tree', Object.keys(x.fvisit).length + '/' + FORESTS.length) + stat('binoculars', totalSpots(x)) + stat('cards', Object.keys(x.cards).length) + '</div>' +
      '<div class="g-actions">' + btn('sun big', 'share', 'Share', 'data-brag="me"') + '</div>' +
      '<div id="g-memstrip"></div>' +
      '<section class="g-passport"><h2>' + icon(SEASON) + ' ' + SEASON_NAME[SEASON] + ' Guardians <small>' + n + '/' + STOPS.length + '</small></h2><ul class="g-slots">' + slots + '</ul>' +
      (n === STOPS.length ? btn('light small', 'print', 'My certificate', 'data-go="certificate"') : '') + '</section>' +
      '<h3 class="g-h3">' + icon('trophy') + ' Badges <small>' + got.length + '/' + bs.length + '</small></h3><ul class="g-badges">' + show1.map(function (b) {
        return '<li class="' + (b[2] ? 'on' : '') + '"><span>' + icon(b[0]) + '</span><b>' + esc(b[1]) + '</b></li>';
      }).join('') + '</ul>' + (ME_ALL ? '' : '<div class="g-actions">' + btn('light small', 'trophy', 'All badges', 'data-allbadges') + '</div>') +
      (t.tabs.indexOf('cards') < 0 ? '<div class="g-tiles">' + tile('cards', 'My cards', 'data-go="collection"', Object.keys(x.cards).length || '') + '</div>' : '') +
      '<div class="g-actions">' + (canInstall() ? btn('', 'phone', 'Install', 'data-install') : '') + btn('light small', 'lock', t.open ? 'Settings' : 'Grown-ups', 'data-go="grownups"') + '</div>';
    allPhotos().then(function (ps) {
      var el = document.getElementById('g-memstrip');
      if (!el || !ps.length) return;
      ps.sort(function (a, b) { return b.id - a.id; });
      el.innerHTML = '<h3 class="g-h3 plain">' + icon('camera') + ' Memory Book</h3><div class="g-memrow">' + ps.slice(0, 3).map(function (ph) {
        return '<button type="button" data-go="photo" data-arg="' + ph.id + '" aria-label="Open photo to share"><img alt="" src="' + URL.createObjectURL(ph.blob) + '"></button>';
      }).join('') + '<button type="button" class="more" data-go="memory" aria-label="All photos">' + icon('next') + '<span>' + ps.length + '</span></button></div>';
    });
    hopOnTap(view);
  };
  VIEWS.time = function () {   // the forest clock's record: today, this week, each forest, each visit
    var x = me(), t = T(), d = today(), now = Date.now(), fm = forestMin(x, d), days = [];
    for (var i = 6; i >= 0; i--) days.push(dayOf(now - i * 86400000));
    var vals = days.map(function (dd) { return forestMin(x, dd); }), mx = Math.max.apply(null, [30].concat(vals));
    var dayset = {}; ftDays(x).forEach(function (dd) { dayset[dd] = 1; }); x.visits.forEach(function (v) { dayset[v.d] = 1; });
    var visits = Object.keys(dayset).sort().reverse();
    view.innerHTML = '<h2 class="g-title">' + icon('clock') + ' Forest time</h2>' +
      '<section class="g-timehero' + (x.here ? ' live' : '') + '"><b>' + fm + '</b><span>minutes today</span>' +
      (x.here ? '<p><i class="g-livedot"></i>' + esc(forestById(x.here.f).short) + ' since ' + hm(x.here.s) + '</p>' : '') + '</section>' +
      (function () { var w = wellness(x); return '<section class="g-wellcard">' + wellRing(w.s) + '<div><strong>Forest wellness</strong>' +
        (t.words ? '<span>' + esc(wellNext(w)) + '</span><small>' + w.days + '/' + WELL.days + ' visits · ' + Math.min(w.min, WELL.min) + '/' + WELL.min + ' min · forest bath ' + (w.bath ? '✓' : '–') + ' (last 7 days)</small>' : '') + '</div></section>'; })() +
      '<div class="g-actions">' + (x.here ? btn('light', 'car', 'We\'re leaving', 'data-leave') : btn('', 'here', 'We\'re here', 'data-checkin="' + curForest().id + '"')) + '</div>' +
      '<h3 class="g-h3 plain">' + icon('calendar') + ' This week</h3><div class="g-week">' + days.map(function (dd, k) {
        return '<div class="g-wday' + (dd === d ? ' today' : '') + '"><b>' + (vals[k] || '') + '</b><span class="g-wbar"><i style="height:' + Math.round(vals[k] / mx * 100) + '%"></i></span><small>' + 'SMTWTFS'[new Date(dd + 'T12:00').getDay()] + '</small></div>';
      }).join('') + '</div>' +
      '<div class="g-tstats"><span><b>' + fmtMin(forestMinutes(x)) + '</b>in all</span><span><b>' + bathDays(x) + '</b>forest baths</span><span><b>' + visits.length + '</b>visit days</span></div>' +
      '<h3 class="g-h3 plain">' + icon('tree') + ' Each forest</h3><ul class="g-byforest">' + FORESTS.map(function (f) {
        return '<li><span>' + esc(f.short) + '</span><b>' + fmtMin(forestMinIn(x, f.id)) + '</b></li>';
      }).join('') + '</ul>' +
      (visits.length ? '<h3 class="g-h3 plain">' + icon('diary') + ' Visits</h3><ul class="g-tvisits">' + visits.slice(0, 40).map(function (dd) {
        var o = x.ft[dd] || {}, fs = Object.keys(o).map(function (k) { return esc(forestById(k).short) + ' ' + Math.floor(o[k] / 60) + ' min'; }), v = x.visits.filter(function (a) { return a.d === dd; })[0];
        if (x.here && dayOf(x.here.s) === dd) fs.push(esc(forestById(x.here.f).short) + ' (now)');
        return '<li><button type="button" data-visit="' + dd + '"><span class="g-vdate"><b>' + niceDate(dd) + '</b><span>' + fmtMin(forestMin(x, dd)) + (bathDay(x, dd) ? ' · forest bath' : '') + '</span></span>' +
          (fs.length ? '<span class="g-small">' + fs.join(' · ') + '</span>' : '') + (v && v.stops.length ? '<span class="g-vgd">' + v.stops.map(function (id) { return guardianSVG(id); }).join('') + '</span>' : '') + '</button></li>';
      }).join('') + '</ul>' : '<p class="g-center g-small">Tap "We\'re here" when you arrive. With location on, the clock starts and stops by itself.</p>') +
      '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="me"') + '</div>';
  };

  // share cards, drawn on the phone: the score card and a quest card. Nothing is uploaded; the phone's share menu does the posting.
  function svgImage(svg, w, h) {
    return new Promise(function (res) {
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { res(null); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/ class="[^"]*"/g, '').replace('<svg ', '<svg width="' + w + '" height="' + h + '" '));
    });
  }
  function iconSVG(n, colour) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + colour + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICON[n] || '') + '</svg>'; }
  function bragCard(kind) {
    var x = me(), p = points(x), lv = level(p), q = questById(kind), av = avOf(x), pet = PETS[Number(av.slice(1))] || PETS[0];
    // The share card shows the picked picture, never the family's own photo or typed name (those stay on the phone)
    var avSp = av.indexOf('c:') === 0 && speciesById(av.slice(2)), avSvg = av.indexOf('g:') === 0 ? guardianSVG(av.slice(2)) : avSp ? critterSVG(avSp) : '';
    var W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), found = STOPS.filter(function (s) { return foundNow(x, s.id); });
    var art = [avSvg ? svgImage(avSvg, 150, 165) : svgImage(iconSVG(x.age === 'dog' ? 'paw' : pet.i, '#fff'), 120, 120), svgImage(iconSVG('lv' + lv.n, '#f2c14e'), 150, 150), q ? svgImage(miniMap(q), 920, 520) : Promise.resolve(null)]
      .concat((q ? q.stops.map(stopById) : found).map(function (s) { return svgImage(guardianSVG(s.id), 200, 220); }));
    return Promise.all(art).then(function (im) {
      var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2f6b4a'); bg.addColorStop(1, '#16301f');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.06)'; for (var i = 0; i < 9; i++) { g.beginPath(); g.arc(120 * i + 40, 1270 - (i % 3) * 30, 140, 0, 7); g.fill(); }
      g.textAlign = 'center'; g.fillStyle = '#f2c14e'; g.font = '700 46px system-ui, sans-serif'; g.fillText('FOREST GUARDIANS', W / 2, 110);
      g.fillStyle = avSvg ? (av[0] === 'g' ? '#fbf1d6' : '#e4efdf') : pet.c; g.beginPath(); g.arc(W / 2 - 300, 260, 95, 0, 7); g.fill();
      if (im[0]) { if (avSvg) g.drawImage(im[0], W / 2 - 375, 180, 150, 165); else g.drawImage(im[0], W / 2 - 360, 200, 120, 120); }
      if (q) {
        g.fillStyle = '#fff'; g.font = '800 76px system-ui, sans-serif'; g.fillText(q.name, W / 2 + 80, 250);
        g.font = '600 44px system-ui, sans-serif'; g.fillStyle = '#cfe3d0'; g.fillText('Quest complete! · ' + km(q.m), W / 2 + 80, 320);
        g.save(); roundRect(g, 80, 400, 920, 520, 40); g.clip(); if (im[2]) g.drawImage(im[2], 80, 400, 920, 520); g.restore();
      } else {
        if (im[1]) g.drawImage(im[1], W / 2 - 40, 170, 150, 150);
        g.fillStyle = '#fff'; g.font = '800 84px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(lv.name, W / 2 + 130, 270); g.textAlign = 'center';
        g.font = '900 210px system-ui, sans-serif'; g.fillStyle = '#f2c14e'; g.fillText(String(p), W / 2, 560);
        g.font = '600 50px system-ui, sans-serif'; g.fillStyle = '#cfe3d0'; g.fillText('points', W / 2, 630);
        var st = [[found.length + '/' + STOPS.length, 'Guardians'], [forestMinutes(x) + ' min', 'in the forest'], [Object.keys(x.fvisit).length + '/' + FORESTS.length, 'forests'], [String(totalSpots(x)), 'spotted']];
        st.forEach(function (s, k) {
          var cx = 150 + k * 260; g.fillStyle = 'rgba(255,255,255,.1)'; roundRect(g, cx - 115, 700, 230, 190, 30); g.fill();
          g.fillStyle = '#fff'; g.font = '800 64px system-ui, sans-serif'; g.fillText(s[0], cx, 800); g.font = '500 36px system-ui, sans-serif'; g.fillStyle = '#cfe3d0'; g.fillText(s[1], cx, 855);
        });
      }
      var gs = im.slice(3), gw = Math.min(190, 900 / Math.max(1, gs.length));
      gs.forEach(function (img, k) { if (img) g.drawImage(img, W / 2 - gs.length * gw / 2 + k * gw, 950, gw, gw * 1.1); });
      g.fillStyle = '#fff'; g.font = '600 40px system-ui, sans-serif';
      g.fillText('@' + DATA.instagram + (DATA.hashtag ? '  #' + DATA.hashtag : ''), W / 2, 1270);
      return new Promise(function (res) { c.toBlob(res, 'image/png'); });
    });
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function shareBrag(kind) {
    var q = questById(kind), x = me(), lv = level(points(x));
    var text = (q ? 'We finished the ' + q.name + ' (' + km(q.m) + ')! ' : 'Forest Guardians level: ' + lv.name + ', ' + points(x) + ' points! ') + caption();
    bragCard(kind).then(function (blob) {
      var file = new File([blob], 'forest-guardians.png', { type: 'image/png' });
      var copied = navigator.clipboard ? navigator.clipboard.writeText(text).catch(function () {}) : Promise.resolve();
      copied.then(function () {
        if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], text: text }).catch(function () {});
        else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'forest-guardians.png'; document.body.appendChild(a); a.click(); a.remove(); }
        toast('Caption copied: paste it into your post');
      });
    });
  }

  // Add to your phone (Sanjeev: "Where is the prompt to install the app?"): the site's banner is hidden inside the game, so the game
  // offers it itself, once, on the map; "Not now" waits a week. Phones always (iPhone gets the how-to steps), computers when the browser can install.
  function canInstall() { return !STANDALONE && !!window.FSAAInstall && (window.FSAAPhone || PHONE || (window.FSAACanPrompt && window.FSAACanPrompt())); }
  var INSTALL_ASKED = false;
  function maybeInstall() {
    if (INSTALL_ASKED || !canInstall() || (window.FSAAInstallSnoozed && window.FSAAInstallSnoozed())) return;
    if (!store.explorers.length || !points(me())) return;   // not during the first steps: after the first find, when "keeps your passport safe" means something
    setTimeout(function () {
      if (INSTALL_ASKED || mapwrap.hidden || !store.explorers.length || document.querySelector('dialog[open]') || !document.getElementById('g-sheet').hidden) return;
      INSTALL_ASKED = true;
      var d = document.querySelector('.g-installbox');
      if (!d) { d = document.createElement('dialog'); d.className = 'g-installbox'; app.appendChild(d); }
      d.innerHTML = '<img src="' + BASE + '/img/icon-192.png" alt="" width="72" height="72"><h2>Add Forest Guardians to your phone</h2>' +
        '<p>Open it from its own icon. It works on the trail, even without signal, and keeps your passport safe.</p>' +
        '<div class="g-actions">' + btn('big', 'phone', 'Install', 'data-install data-installclose') + btn('light', 'close', 'Not now', 'data-installlater data-installclose') + '</div>';
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    }, 2500);
  }
  document.addEventListener('fsaa-installable', function () { if (!mapwrap.hidden) maybeInstall(); });

  // ------------------------------------------------------------------ who's coming: setting up, the daily check and editing the group, all on one screen
  // (Sanjeev, Dec 16 2026: "make it really trivial to set up"). Tap Grown-up, K–2, Grade 3–5, Grade 6–8 or Dog once per person; each gets a
  // picture straight away; a name is optional. Ticked people are out together: whatever the player finds counts for all of them.
  var SETUP = { add: false };
  var ADD_CHOICES = [['adult', 'Grown-up', 'lv5'], ['k2', 'K–2', 'lv1'], ['g35', 'Grade 3–5', 'lv2'], ['g68', 'Grade 6–8', 'lv3'], ['dog', 'Pet', 'paw']];
  function people() { return store.explorers.filter(function (e) { return e.age; }); }
  VIEWS.welcome = function (mode) { VIEWS.people(mode || 'setup'); };
  VIEWS.addpet = function () { VIEWS.people(); };
  VIEWS.together = function () { VIEWS.people(); };
  VIEWS.people = function (mode) {
    var ps = people(), w = together(), many = ps.length > 1, first = mode === 'setup';
    if (first && !ps.length) {   // the very first screen: one tap and you're playing (Sanjeev, Dec 16 2026: "onboarding is just too many steps")
      view.innerHTML = '<div class="g-welcometop">' + siteLink() + '</div><section class="g-welcome g-people g-first">' +
        '<div class="g-welcomeart">' + guardianSVG(STOPS[0].id) + guardianSVG(STOPS[STOPS.length - 1].id) + '</div><h2 class="g-title">Forest Guardians</h2>' +
        '<p class="g-ask">Who\'s playing?</p><div class="g-quick">' + ADD_CHOICES.filter(function (c) { return c[0] !== 'dog'; }).map(function (c) {
          return '<button type="button" class="g-quickp" data-quick="' + c[0] + '">' + icon(c[2]) + '<span>' + c[1] + '</span></button>';
        }).join('') + '</div>' +
        '<div class="g-actions">' + btn('light', 'group', 'Add others', 'data-familyfirst') + '</div></section>';
      hopOnTap(view);
      return;
    }
    var rows = store.explorers.map(function (e, i) {
      if (!e.age) return '';
      var lead = i === store.cur, on = lead || w.indexOf(i) >= 0;
      return '<li class="g-prow' + (on ? ' on' : '') + '">' +
        (many ? '<button type="button" class="g-ptick' + (lead ? ' lead' : '') + '"' + (lead ? ' aria-disabled="true" aria-label="Playing on this phone" title="Playing on this phone">' + icon('phone')
          : ' data-with="' + i + '" aria-pressed="' + on + '" aria-label="' + esc(nameOf(e)) + ' is coming">' + icon('check')) + '</button>' : '') +
        '<button type="button" class="g-pav" data-go="avatar" data-arg="' + i + '" aria-label="Change picture">' + petBadge(e) + '<i>' + icon('camera') + '</i></button>' +
        '<span class="g-pmain"><input class="g-pname" data-name="' + i + '" value="' + esc(e.name) + '" placeholder="' + esc(nameOf(e)) + '" maxlength="20" autocomplete="off" aria-label="Name (optional)">' +
        '<select class="g-psel" data-agesel="' + i + '" aria-label="Age group">' + ADD_CHOICES.map(function (c) {
          return '<option value="' + c[0] + '"' + (e.age === c[0] ? ' selected' : '') + '>' + c[1] + '</option>';
        }).join('') + '</select></span>' +
        (many ? '<button type="button" class="g-pdel" data-delp="' + i + '" aria-label="Remove ' + esc(nameOf(e)) + '">' + icon('cross') + '</button>' : '') + '</li>';
    }).join('');
    var full = ps.length >= MAX_EXPLORERS;
    view.innerHTML = (first && !ps.length ? '<div class="g-welcometop">' + siteLink() + '</div>' : '') + '<section class="g-welcome g-people">' +
      (first && !ps.length ? '<div class="g-welcomeart">' + guardianSVG(STOPS[0].id) + guardianSVG(STOPS[STOPS.length - 1].id) + '</div><h2 class="g-title">Forest Guardians</h2>' : '') +
      '<p class="g-ask">' + icon('group') + ' ' + (mode === 'day' ? 'Who\'s coming today?' : 'Who\'s coming?') + '</p>' +
      (rows ? '<ul class="g-plist">' + rows + '</ul>' : '') +
      (ps.length ? '<div class="g-actions">' + btn('sun big', 'check', 'Let\'s go', 'data-peoplego') + '</div>' : '') +   // right under the list: the daily ask is one tap
      (full ? '' : '<p class="g-small g-center">' + (ps.length ? 'Add someone:' : 'Tap once for each person:') + '</p><div class="g-addrow">' + ADD_CHOICES.map(function (c) {
        return '<button type="button" class="g-addp" data-addp="' + c[0] + '">' + icon(c[2]) + '<span>' + c[1] + '</span></button>';
      }).join('') + '</div>') +
      (ps.length ? '<p class="g-small g-center">' + (many ? 'Everyone ticked gets what you find together. A pet gets the walk and the forest time. ' : '') +
        'Names and photos are optional and stay on this phone.</p>' : '') + '</section>';
  };
  function addPerson(age) {
    var blank = store.explorers.length === 1 && !store.explorers[0].age ? store.explorers[0] : null;
    var x = blank || newExplorer(0);
    x.age = age; x.av = freeAv(age, x); if (x.av[0] === 'p') x.pet = Number(x.av.slice(1));
    if (!blank) store.explorers.push(x);
    var i = store.explorers.indexOf(x), w = together();
    if (blank) store.cur = i;
    if (store.explorers.filter(function (e) { return e.age; }).length > 1) { if (w.indexOf(store.cur) < 0) w.push(store.cur); if (w.indexOf(i) < 0) w.push(i); setTogether(w); }
    save();
  }
  function removePerson(i, sure) {   // false: it asked first, and does it after Yes
    var e = store.explorers[i];
    if (!e || people().length < 2) return;
    if (points(e) > 0 && !sure) {
      ask('Remove ' + nameOf(e) + ' and their stamps, cards and visits from this phone?', 'trash', 'Remove', function () { removePerson(i, true); VIEWS.people(NOWV.a); });
      return false;
    }
    var w = together().filter(function (j) { return j !== i; }).map(function (j) { return j > i ? j - 1 : j; });
    store.explorers.splice(i, 1);
    store.cur = store.cur === i ? 0 : store.cur > i ? store.cur - 1 : store.cur;
    setTogether(w.length > 1 ? w : []); SNAP = snapOf(me()); SNAPCUR = store.cur; save();
  }
  VIEWS.avatar = function (arg) {   // pick a picture, or use your own photo (it is made small and kept on this phone only)
    var i = Number(arg), x = store.explorers[i];
    if (!x) return VIEWS.people();
    var used = avUsed(x), mine = x.face ? '' : avOf(x);
    view.innerHTML = '<h2 class="g-title">' + petBadge(x) + ' ' + esc(nameOf(x)) + '</h2>' +
      '<div class="g-avgrid"><label class="g-avbtn photo" aria-label="Use a photo">' + icon('camera') + '<span>Photo</span><input type="file" accept="image/*" data-face="' + i + '" hidden></label>' +
      AVATARS.map(function (v) {
        var art = avArt(v, x.age === 'dog');
        return '<button type="button" class="g-avbtn' + (v === mine ? ' on' : '') + '" data-av="' + v + '" data-for="' + i + '"' + (used.indexOf(v) >= 0 ? ' disabled' : '') + ' aria-label="Picture ' + (AVATARS.indexOf(v) + 1) + '">' +
          '<span class="g-pet big' + (v[0] !== 'p' ? ' char' : '') + '" style="--pet:' + art[0] + '">' + art[1] + '</span></button>';
      }).join('') + '</div>' +
      '<p class="g-small g-center">A photo stays on this phone. It is never uploaded or put on a share card.</p>' +
      '<div class="g-actions">' + (x.face ? btn('light', 'trash', 'Remove photo', 'data-noface="' + i + '"') : '') + btn('light', 'back', 'Back', 'data-go="people"') + '</div>';
  };
  function setFace(i, file) {   // a square 192-pixel picture from the middle of the photo
    var x = store.explorers[i];
    if (!x || !file) return;
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var n = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 192;
      c.getContext('2d').drawImage(img, (img.naturalWidth - n) / 2, (img.naturalHeight - n) / 2, n, n, 0, 0, 192, 192);
      URL.revokeObjectURL(url);
      x.face = c.toDataURL('image/jpeg', .82); save(); go('people', null, false);
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('That photo could not be opened'); };
    img.src = url;
  }
  // the report: each person's totals, then what you did together, grouped by plan (newest first)
  VIEWS.report = function () {
    var byId = {}; store.explorers.forEach(function (e) { byId[e.id] = e; });
    var who = function (u) { var e = byId[u]; return e ? petBadge(e, 'small') : '<span class="g-pet small" style="--pet:#bbb">' + icon('group') + '</span>'; };
    var each = people().map(function (e) {
      var p = points(e), lv = level(p);
      return '<li><span class="g-rwho">' + petBadge(e) + '<span><b>' + esc(nameOf(e)) + '</b><small>' + lv.name + '</small></span></span>' +
        '<span class="g-rpts">' + icon('star') + '<b>' + p + '</b></span>' +
        '<span class="g-rstats">' + (e.age === 'dog' ? '' : stat('pin', allStamps(e)) + stat('cards', Object.keys(e.cards).length)) + stat('walk', km(totalWalk(e))) + stat('clock', fmtMin(forestMinutes(e))) + '</span></li>';
    }).join('');
    var groups = {}, order = [];
    store.outings.forEach(function (o) { if (!groups[o.plan]) { groups[o.plan] = []; order.push(o.plan); } groups[o.plan].push(o); });
    var plans = order.map(function (k) {
      var os = groups[k], head = os[0];
      return '<section class="g-rplan"><h3>' + icon(head.ic || 'flag') + ' ' + esc(head.name) + ' <small>' + os.length + '×</small></h3><ul>' + os.map(function (o) {
        var tot = Object.keys(o.g).reduce(function (a, u) { return a + o.g[u]; }, 0);
        return '<li><span class="g-rdate"><b>' + niceDate(o.d) + '</b><small>' + o.t + '</small></span>' +
          '<span class="g-rgot">' + o.who.map(function (u) { return '<span class="g-rone">' + who(u) + '<small>+' + (o.g[u] || 0) + '</small></span>'; }).join('') + '</span>' +
          '<span class="g-rwhat">' + (o.s.length ? '<span class="g-vgd">' + o.s.map(function (id) { return guardianSVG(id, 'still'); }).join('') + '</span>' : '') +
          (o.c.length ? stat('cards', o.c.length) : '') + (o.a.length ? stat('flag', o.a.length) : '') + stat('star', tot) + '</span></li>';
      }).join('') + '</ul></section>';
    }).join('');
    view.innerHTML = '<h2 class="g-title">' + icon('diary') + ' Our report</h2>' +
      '<h3 class="g-h3 plain">' + icon('group') + ' Each of us</h3><ul class="g-rpeople">' + each + '</ul>' +
      '<h3 class="g-h3 plain">' + icon('flag') + ' By plan</h3>' +
      (plans || '<p class="g-center g-small">Nothing yet. Pick a plan, go out, and what each of you finds shows up here.</p>') +
      '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="me"') + '</div>';
  };
  VIEWS.stop = function (id) {
    var s = stopById(id);
    if (!s) return VIEWS.home();
    var already = foundNow(me(), s.id);
    if (!doneInRound(me(), s.id)) setAct('stop', s.id);
    var installFirst = canInstall() && foundCount() === 0;
    view.innerHTML =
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

  function challengeFor(s) {   // this round's challenge for the stop, picked at random when the plan started
    var r = round(stopForest(s)), L = chalList(s);
    if (!(r.ch[s.id] >= 0 && r.ch[s.id] < L.length)) { r.ch[s.id] = pickChal(me(), s); setKV('passport', store); }
    return L[r.ch[s.id]];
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
    setAct('challenge', s.id); drawResume();
  };

  function stamp(s) {
    var x = me(), first = !foundNow(x, s.id), got = 0, fid = stopForest(s), r = round(fid, x), fin = false;
    if (first) { x.found[s.id] = x.found[s.id] || {}; x.found[s.id][SEASON] = today(); got += PTS.stamp; }
    x.plays[s.id] = (x.plays[s.id] || 0) + 1;
    if (r.ch[s.id] >= 0) x.lastch[s.id] = r.ch[s.id];   // so the next round gives this stop a different challenge
    if (!r.got[s.id]) {   // played in this round: the tick on the map, and points for a repeat challenge (once a day per Guardian)
      r.got[s.id] = today(); r.last = today();
      if (!first && !x.chal[today() + ':' + s.id]) { x.chal[today() + ':' + s.id] = 1; got += PTS.chal; }
    }
    if (logVisit(s.id)) got += PTS.visit;
    var q = activeQuest(), qdone = null, back = null;
    if (x.act && String(x.act.a) === String(s.id)) delete x.act;
    NOWV = { v: 'stamped', a: s.id };
    if (q && q.stops.indexOf(s.id) >= 0 && !questDone(x, q) && q.stops.every(function (id) { return r.got[id]; })) {
      if (q.spot) { delete x.quest; back = parking(q.start); }   // a trip to one Guardian is done when it is found
      else { x.qdone[r.pid + ':' + q.id] = today(); got += PTS.quest; qdone = q.id; r.fin = today(); fin = true; }
    } else if (!q && stopsIn(fid).every(function (s2) { return r.got[s2.id]; })) { r.fin = today(); fin = true; }   // every Guardian of this forest
    save();
    if (first && navigator.storage && navigator.storage.persist) navigator.storage.persist();
    var sa = s.id + '|' + (qdone || '') + (fin ? '|' + fid : '');
    replaceV('stamped', sa);
    VIEWS.stamped(sa);
    plus(got);
    if (back) toast('Now head back to ' + back.name);
  }

  VIEWS.stamped = function (arg) {
    var parts = String(arg).split('|'), s = stopById(parts[0]), q = questById(parts[1]), fin = parts[2];
    if (!s) return VIEWS.home();
    view.innerHTML =
      '<section class="g-stage stamped" id="g-stage"><div class="g-stamp">' + guardianSVG(s.id) + '<span>' + SEASON_NAME[SEASON] + ' stamp!</span></div></section>' +
      (q ? '<div class="g-qwin">' + icon('trophy') + '<strong>' + esc(q.name) + '</strong><span>Quest complete!</span></div>'
        : '<h2 class="g-title">' + esc(s.name) + ' joined your passport</h2>') +
      '<div class="g-actions">' + (q ? btn('sun big', 'share', 'Share', 'data-brag="' + q.id + '"') : '') +
      (fin ? btn(q ? '' : 'big', 'flag', 'New plan', 'data-newplan="' + esc(fin) + '"') : '') +   // the same place again, new challenges
      btn('', 'selfie', 'Photo with me', 'data-cam="selfie" data-arg="' + s.id + '"') +
      btn('light', 'card', 'My nature card', 'data-card="' + s.taxon + '"') +
      btn(q || fin ? 'light' : 'big', 'map', 'Back to the map', 'data-go="home"') + '</div>';
    leaves(document.getElementById('g-stage'), q ? 40 : 18);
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
      '<button class="g-btn" type="submit">' + icon('check') + '<span>Bring back</span></button></form><p class="g-small" id="g-err" role="alert"></p>' +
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

  // ------------------------------------------------------------------ nature cards: a feed you swipe up through, like Shorts
  // (Sanjeev, Dec 16 2026: "kids are used to consuming shorts, so make the card swipe vertical scrollable like tik tok or youtube
  // shorts"; "way too many info cards for every animal ... make it like a know more"). One full-screen card per species: photo,
  // name, one short line and its topic buttons; Seen it and Quiz down the side.
  // Facts and photos from iNaturalist; "From FSAA" notes from data/fsaa-notes.json.
  var FEEDAT = null;   // the species last on screen in the Cards feed, so coming back to Cards carries on from there
  var FEEDLIST = null;   // today's order, kept while the game is open, so a card you mark "Seen it" does not jump away
  function feedOrder(first) {   // the spot of the month, then cards not seen yet (a new shuffle each day), then the ones you have
    var key = today() + '|' + store.cur;
    if (!FEEDLIST || FEEDLIST.key !== key) {
      var x = me(), all = seeded(SPECIES, today() + store.cur), spot = spotOfMonth();
      var ids = (spot && !x.cards[spot.id] ? [spot] : []).concat(all.filter(function (s) { return !x.cards[s.id]; }), all.filter(function (s) { return x.cards[s.id]; }))
        .map(function (s) { return s.id; });
      FEEDLIST = { key: key, ids: ids.filter(function (id, i) { return ids.indexOf(id) === i; }) };
    }
    var out = FEEDLIST.ids.map(speciesById).filter(Boolean);
    return first ? [first].concat(out.filter(function (s) { return s !== first; })) : out;
  }
  function monthBars(sp) {
    var max = Math.max.apply(null, sp.months) || 1, m = new Date().getMonth();
    return '<div class="g-months" aria-label="Sightings by month">' + sp.months.map(function (v, i) {
      return '<span class="' + (i === m ? 'now' : '') + '"><i style="height:' + Math.round(8 + 92 * v / max) + '%"></i><b>' + 'JFMAMJJASOND'[i] + '</b></span>';
    }).join('') + '</div>';
  }
  function credit(sp) {
    return '<p class="g-credit">Photo: ' + esc(sp.credit) + ' via <a href="' + sp.inat + '" target="_blank" rel="noopener">iNaturalist</a>. ' +
      'Text: <a href="' + esc(sp.wiki) + '" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA), as shown on iNaturalist.' +
      (sp.reworded ? ' A few words changed at FSAA\'s request.' : '') +
      (sp.fsaa && sp.fsaa.tips.length ? ' "From FSAA" notes: Friends of the Saskatoon Afforestation Areas.' : '') + '</p>';
  }
  // Short to read, tap for more (Sanjeev, Dec 15 2026: "Cards in general have lot of text. Have them as shorter text ... tapping
  // the specific box reveals the detailed text"). The short text is never rewritten: it is the label of an FSAA "Did you know"
  // ("Height Champion: ...") or the first part of the sentence, up to a comma or about 80 letters.
  function shortOf(s) {
    if (s.length <= 95) return null;
    var m = s.match(/^([^:.!?]{3,45}):\s/);
    if (m) return { lab: m[1] };
    var re = /,|;|:|\u2014|\u2013|\(|\s-\s/g, mm, cut = -1;
    while ((mm = re.exec(s))) { if (mm.index > 90) break; if (mm.index >= 30) { cut = mm.index; break; } }
    if (cut < 0) cut = s.lastIndexOf(' ', 80);
    return { txt: s.slice(0, cut).replace(/[\s,;:(\u2014\u2013-]+$/, '') };
  }
  function lines(s) {   // an FSAA note with several lines (the three roses, the three deer): each line on its own, its lead name in bold
    var ls = s.split('\n');
    if (ls.length < 2) return esc(s);
    return ls.map(function (l, i) {
      var m = i ? l.match(/^([^:.!?]{3,60}):\s/) : null;
      return '<span class="g-line">' + (m ? '<b>' + esc(m[1]) + ':</b> ' + esc(l.slice(m[0].length)) : esc(l)) + '</span>';
    }).join('');
  }
  function bubble(s) {
    var sh = shortOf(s);
    if (!sh) return '<p class="g-bubble">' + esc(s) + '</p>';
    return '<button type="button" class="g-bubble g-more" data-more aria-expanded="false"><span class="g-short">' + (sh.lab ? '<b>' + esc(sh.lab) + '</b>' : esc(sh.txt)) + '…</span>' +
      '<span class="g-full" hidden>' + lines(s) + '</span><i class="g-moreic" aria-hidden="true"></i></button>';
  }
  function shortText(s) { var sh = shortOf(s); return sh ? (sh.lab || sh.txt) + '…' : s; }
  function linkBtn(l) {   // an FSAA story or video; it opens in a new tab so the game stays where it was
    var ext = /^https?:/.test(l.u), vid = /youtube\.com|youtu\.be/.test(l.u);
    return '<a class="g-btn light g-storylink" href="' + (ext ? esc(l.u) : BASE + esc(l.u)) + '" target="_blank" rel="noopener">' + icon(vid ? 'youtube' : 'book') + '<span>' + esc(l.t) + '</span></a>';
  }
  function storyLinks(links) {   // two FSAA stories, then "N more"; they open in a new tab so the game keeps its place
    return '<div class="g-storylinks">' + links.slice(0, 2).map(linkBtn).join('') +
      (links.length > 2 ? '<button type="button" class="g-btn light small g-morelinks" data-morelinks>' + icon('plus') + '<span>' + (links.length - 2) + ' more</span></button>' +
        '<div class="g-storylinks" hidden>' + links.slice(2).map(linkBtn).join('') + '</div>' : '') + '</div>';
  }
  // Each card's details are a row of tap-to-reveal buttons (Sanjeev, Dec 16 2026: "can we make it a bunch of tap to reveal buttons
  // per card instead of just one block of know more"): Who am I?, Did you know?, From FSAA, Stories, When to look. A tap slides
  // up a sheet with just that part; the same buttons along the sheet's top switch parts without closing it.
  function topics(sp) {
    var f = sp.fsaa || { tips: [], links: [] }, out = [{ k: 'who', ic: 'eye', t: 'Who am I?' }];
    if (sp.fun.length) out.push({ k: 'fun', ic: 'star', t: 'Did you know?', n: sp.fun.length });
    if (f.tips.length) out.push({ k: 'fsaa', ic: 'leaf', t: 'From FSAA', n: f.tips.length });
    if (f.links.length) out.push({ k: 'stories', ic: 'book', t: 'Stories', n: f.links.length });
    out.push({ k: 'when', ic: 'calendar', t: 'When to look' });
    return out;
  }
  function topicBtns(sp, on, cls) {
    return '<div class="' + cls + '" role="group" aria-label="About the ' + esc(sp.name) + '">' + topics(sp).map(function (o) {
      return '<button type="button" class="g-topic' + (o.k === on ? ' on' : '') + '" data-topic="' + o.k + '" aria-pressed="' + (o.k === on) + '" aria-label="' + o.t + (o.n > 1 ? ' (' + o.n + ')' : '') + '">' +
        icon(o.ic) + '<span>' + o.t + '</span>' + (o.n > 1 ? '<b>' + o.n + '</b>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function scCard(sp, i, spot) {   // one full-screen card in the feed
    var seen = !!me().cards[sp.id], g = STOPS.filter(function (s) { return s.taxon === sp.id; })[0];
    return '<section class="g-sc" data-id="' + sp.id + '" aria-label="' + esc(sp.name) + '">' +
      '<img class="g-sc-photo" src="' + BASE + sp.photo + '" alt="' + esc(sp.name) + '"' + (i > 1 ? ' loading="lazy"' : '') + ' draggable="false">' +
      (charSVG(sp) ? '<div class="g-sc-gd roam-' + roamOf(sp) + '" style="animation-delay:-' + ((i * 4.3) % 17).toFixed(1) + 's">' + charSVG(sp) + '</div>' : '') +
      '<div class="g-sc-bottom"><div class="g-sc-rail">' +
      '<button type="button" class="g-sc-btn seen' + (seen ? ' on' : '') + '" data-seen="' + sp.id + '" aria-pressed="' + seen + '">' + icon('check') + '<span>' + (seen ? 'Seen!' : 'Seen it') + '</span></button>' +
      '<button type="button" class="g-sc-btn" data-quiz="' + sp.id + '">' + icon('quiz') + '<span>Quiz</span></button></div>' +
      '<div class="g-sc-text">' + (spot ? '<p class="g-sc-spot">' + icon('star') + '<span>Spot of the month</span></p>' : '') +
      '<p class="g-sc-group">' + icon(sp.group) + ' ' + GROUPS[sp.group] + '</p><h3>' + esc(sp.name) + '</h3>' +
      '<p class="g-sc-fact">' + esc(shortText(sp.fun[0] || sp.intro)) + '</p>' + topicBtns(sp, '', 'g-sc-topics') + '</div></div>' +
      (i === 0 ? '<span class="g-sc-hint" aria-hidden="true">' + icon('down') + '</span>' : '') +
      '<div class="g-sc-sheet" hidden></div></section>';
  }
  function topicBody(sp, k) {   // one part of the card: short first, each line opens on a tap
    var f = sp.fsaa || { tips: [], links: [] }, bs = bestSeason(sp), n = sp.seen.rsbb + sp.seen.gg;
    if (k === 'fun') return sp.fun.map(bubble).join('');
    if (k === 'fsaa') return '<div class="g-km fsaa">' + f.tips.map(bubble).join('') + '</div>';
    if (k === 'stories') return storyLinks(f.links);
    if (k === 'when') return total(sp.months) ? monthBars(sp) +
      '<p class="g-small">Reported ' + n + ' time' + (n === 1 ? '' : 's') + ' in the afforestation areas on iNaturalist' + (bs ? ', most often in ' + SEASON_NAME[bs].toLowerCase() : '') + '.</p>'
      : '<p class="g-small">No one has reported it from the afforestation areas on iNaturalist yet. FSAA chose this card: can you spot one?</p>';
    return bubble(sp.intro) + '<p class="g-fc-sci">' + esc(sp.sci) + '</p>';
  }
  function knowTopic(sc, k) {   // open part k of this card's sheet; the same part again, or k = null, closes it
    var sh = sc.querySelector('.g-sc-sheet'), open = sc.getAttribute('data-topic');
    if (!k || k === open) {
      if (sh.hidden) return;
      sh.hidden = true; sc.removeAttribute('data-topic'); sc.classList.remove('knowing');
      sc.querySelectorAll('.g-sc-topics .g-topic').forEach(function (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
      return;
    }
    var sp = speciesById(sc.getAttribute('data-id')), t = topics(sp).filter(function (o) { return o.k === k; })[0];
    sh.innerHTML = '<div class="g-sc-sheethead"><h3>' + esc(sp.name) + '</h3><button type="button" class="g-sc-close" data-topicclose aria-label="Close">' + icon('close') + '</button></div>' +
      topicBtns(sp, k, 'g-km-tabs') + '<div class="g-km"><p class="g-km-title">' + icon(t.ic) + ' ' + t.t + '</p>' + topicBody(sp, k) + '</div>' + credit(sp);
    sh.hidden = false; sh.scrollTop = 0; sc.setAttribute('data-topic', k); sc.classList.add('knowing');
    sc.querySelectorAll('.g-sc-topics .g-topic').forEach(function (b) { var on = b.getAttribute('data-topic') === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function feed(first) {
    var x = me(), got = Object.keys(x.cards).length, spot = spotOfMonth(), list = feedOrder(first);
    var quiz = x.qnow && Date.now() - (x.qnow.t || 0) < QUIZ_KEEP
      ? '<button type="button" class="g-sc-pill" data-go="quizback" aria-label="Finish my quiz">' + icon('quiz') + '<b>' + (x.qnow.i + 1) + '/' + x.qnow.qs.length + '</b></button>'
      : '<button type="button" class="g-sc-pill" data-go="quiz">' + icon('quiz') + '<span>Quiz</span></button>';
    view.classList.add('g-feedmode');
    view.innerHTML = '<div class="g-sc-top"><button type="button" class="g-sc-pill" data-go="collection" aria-label="My collection: ' + got + ' of ' + SPECIES.length + '">' +
      icon('book') + '<b>' + got + '/' + SPECIES.length + '</b></button>' + quiz + '</div>' +
      list.map(function (s, i) { return scCard(s, i, spot && s.id === spot.id); }).join('');
    hopOnTap(view);
    var at = first ? 0 : list.map(function (s) { return s.id; }).indexOf(FEEDAT);
    if (at > 0) view.scrollTop = at * view.clientHeight;   // back on Cards: carry on where you were
    fitRoam(); liveCard();
    requestAnimationFrame(fitRoam);
  }
  // The character roams the open part of the photo: under the top pills, above the name and words, left of Seen it / Quiz.
  // Measured on each card, because the words take more room on some cards and on small phones.
  function fitRoam() {
    if (!view.classList.contains('g-feedmode')) return;
    view.querySelectorAll('.g-sc').forEach(function (sc) {
      var w = sc.querySelector('.g-sc-gd'), r = sc.getBoundingClientRect();
      if (!w || !r.height) return;
      var tx = sc.querySelector('.g-sc-text').getBoundingClientRect(), rl = sc.querySelector('.g-sc-rail').getBoundingClientRect();
      var top = 62, bottom = tx.top - r.top - 6, right = rl.left - r.left - 10;
      var size = Math.round(Math.max(84, Math.min(136, (bottom - top) / 1.1, r.width * .36))), wide = w.classList.contains('roam-slither') ? 1.5 : 1;
      w.style.setProperty('--gs', size + 'px');
      w.style.setProperty('--x0', '8px'); w.style.setProperty('--rx', Math.max(0, Math.round(right - size * wide - 8)) + 'px');
      var boxH = size * wide * 1.1, y0 = wide > 1 ? top - boxH * .6 : top, foot = wide > 1 ? boxH * .97 : boxH;   // the snake lies low in its box: the empty top may go under the pills
      w.style.setProperty('--y0', Math.round(y0) + 'px'); w.style.setProperty('--ry', Math.max(0, Math.round(bottom - foot - y0)) + 'px');
    });
  }
  function liveCard() {   // only the card on screen moves (saves the battery on a walk)
    var i = Math.round(view.scrollTop / (view.clientHeight || 1));
    view.querySelectorAll('.g-sc').forEach(function (sc, k) { sc.classList.toggle('live', k === i); });
  }
  document.addEventListener('keydown', function (e) {   // arrow keys, Page Up/Down and space move through the cards (Sanjeev: "arrow up and down dont work with cards")
    if (!view.classList.contains('g-feedmode') || e.altKey || e.ctrlKey || e.metaKey) return;
    var tg = e.target, tag = tg && tg.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable) || document.querySelector('dialog[open]')) return;
    if (tg && tg.closest && tg.closest('.g-sc-sheet:not([hidden])')) return;   // reading a Know more sheet: the keys scroll the sheet
    var k = e.key, dir = k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey) ? 1 : k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey) ? -1 : 0;
    if (k === 'Home' || k === 'End') dir = k === 'Home' ? -1e4 : 1e4;
    if (!dir || (k === ' ' && tag === 'BUTTON')) return;
    e.preventDefault();
    var n = view.querySelectorAll('.g-sc').length, i = Math.round(view.scrollTop / (view.clientHeight || 1)), to = Math.max(0, Math.min(n - 1, i + dir));
    view.scrollTo({ top: to * view.clientHeight, behavior: LESS_MOTION ? 'auto' : 'smooth' });
  });
  var ROAM_T = null;
  window.addEventListener('resize', function () { clearTimeout(ROAM_T); ROAM_T = setTimeout(fitRoam, 200); });
  VIEWS.cards = function () { feed(null); };
  VIEWS.card = function (id) {   // a card opened from the map, a Guardian, the collection ...: the feed, starting with it
    var sp = speciesById(id);
    if (!sp) return VIEWS.cards();
    feed(sp);
  };
  view.addEventListener('scroll', function () {   // which card is on screen; a Know more sheet closes when its card scrolls away
    if (!view.classList.contains('g-feedmode')) return;
    var i = Math.round(view.scrollTop / (view.clientHeight || 1)), items = view.querySelectorAll('.g-sc');
    if (!items[i]) return;
    if (NOWV.v === 'cards') FEEDAT = Number(items[i].getAttribute('data-id'));
    if (!items[i].classList.contains('live')) liveCard();
    for (var k = 0; k < items.length; k++) if (k !== i && !items[k].querySelector('.g-sc-sheet').hidden) knowTopic(items[k], null);
  }, { passive: true });

  VIEWS.collection = function () {
    var x = me();
    view.innerHTML = '<h2 class="g-title">' + icon('book') + ' My card collection</h2><p class="g-center">' + petBadge(x) + ' <b>' + Object.keys(x.cards).length + ' / ' + SPECIES.length + '</b></p>' +
      '<ul class="g-collection">' + SPECIES.map(function (s) {
        var have = !!x.cards[s.id];
        return '<li><button type="button" class="' + (have ? 'have' : '') + '" data-card="' + s.id + '"><img src="' + BASE + s.photo + '" alt="" loading="lazy">' + (have ? charChip(s, 'g-chtile', s.id % 7) : '') +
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
    var x0 = me(), was = openQuiz();
    if (was && back.indexOf('card:') === 0 && String(was.back).indexOf('card:') !== 0) x0.qwait = was;   // a pop quiz on top of a paused trail quiz: the trail quiz waits
    QUIZ = { qs: list.filter(Boolean), i: 0, right: 0, back: back, from: HERE, ans: null };
    keepQuiz();
    replaceV('quizq');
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
  VIEWS.quizback = function () { if (resumeQuiz()) { QUIZ.from = HERE; return VIEWS.quizq(); } return VIEWS.quiz(); };
  VIEWS.popquiz = function (id) {
    var sp = speciesById(id);
    startQuiz([Q.photo(sp), Q.fact(sp) || Q.group(sp), Q.season(sp) || Q.group(sp)], 'card:' + sp.id);
  };
  VIEWS.quizq = function () {
    if (!QUIZ) return VIEWS.home();
    var q = QUIZ.qs[QUIZ.i];
    if (!q) return VIEWS.quizend();
    if (!QUIZ.open) { QUIZ.open = true; keepQuiz(); }
    NOWV = { v: 'quizq' }; drawResume();
    var from = QUIZ.from || { v: 'home' };
    view.innerHTML = '<div class="g-progress"><button type="button" class="g-x" ' + goArgs(from) + ' aria-label="Close the quiz and go back to ' + esc(placeOf(from).txt) + '. Your quiz waits for you.">' + icon('close') + '</button><span class="g-bar"><i style="width:' + Math.round(100 * QUIZ.i / QUIZ.qs.length) + '%"></i></span><b>' + (QUIZ.i + 1) + ' / ' + QUIZ.qs.length + '</b></div>' +
      (/:season$/.test(q.key) ? charChip(speciesById(q.sp), 'ask') : '') +
      '<p class="g-ask">' + esc(q.ask) + '</p><div class="g-choices ' + q.kind + (q.hide ? ' hide' : '') + '">' + q.choices.map(function (c, i) {
        var b = '<button type="button" class="g-choice" data-ans="' + i + '"' + (q.hide ? ' aria-label="Photo ' + (i + 1) + '"' : '') + '>' +
          (c.img ? '<img src="' + BASE + c.img + '" alt="">' : icon(c.icon)) + '<span class="g-cl">' + esc(c.label) + '</span></button>';
        return c.img ? '<div class="g-chwrap">' + b + '<button type="button" class="g-zoom" data-zoom="' + esc(BASE + c.img) + '" aria-label="See photo ' + (i + 1) + ' bigger">' + icon('zoom') + '</button></div>' : b;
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
        x.qday[today()] = (x.qday[today()] || 0) + 1;
      }
      keepQuiz();
    }
    var sp = speciesById(q.sp);
    // a way to learn more about the answer: its nature card (Sanjeev: "no link to learn about it")
    // after the answer, the character jumps out on the right photo (before, it would give the answer away)
    view.querySelectorAll('.g-choice.right').forEach(function (rb) { if (sp && rb.querySelector('img') && !rb.querySelector('.g-ch')) rb.insertAdjacentHTML('beforeend', charChip(sp, 'pop')); });
    var learn = sp ? '<button type="button" class="g-learn" data-card="' + sp.id + '"><img src="' + BASE + sp.photo + '" alt="">' + charChip(sp, 'learn') + '<span>' + icon('book') +
      ' Meet the ' + esc(sp.name) + '</span></button>' : '';
    document.getElementById('g-why').innerHTML = '<p class="g-note">' + (c.ok ? icon('check') + ' Yes!' : 'Good try! The green one is right.') + '</p>' + (q.why || '') + learn +
      '<div class="g-actions g-sticky">' + btn('big', 'next', QUIZ.i + 1 < QUIZ.qs.length ? 'Next' : 'Finish', 'data-qnext') + '</div>';
    var nx = view.querySelector('[data-qnext]');
    if (nx && nx.scrollIntoView && !replay) setTimeout(function () { nx.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 250);
  }
  function zoomPhoto(src) {   // the photo big, with no name on it (it may be the answer); tap anywhere or the X to go back to the question
    var d = document.querySelector('.g-zoombox');
    if (!d) {
      d = document.createElement('dialog'); d.className = 'g-zoombox';
      d.innerHTML = '<img alt=""><button type="button" class="g-zoomx" aria-label="Close the big photo">' + icon('close') + '</button>';
      d.addEventListener('click', function () { d.close(); });
      document.body.appendChild(d);
    }
    d.querySelector('img').src = src;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  VIEWS.quizend = function () {
    var stars = '';
    for (var i = 0; i < QUIZ.qs.length; i++) stars += '<span class="' + (i < QUIZ.right ? 'on' : '') + '">' + icon('star') + '</span>';
    var from = QUIZ.from || (QUIZ.back && QUIZ.back.indexOf('card:') === 0 ? { v: 'card', a: QUIZ.back.slice(5) } : { v: 'home' }), met = [];
    NOWV = { v: 'quizend' };
    QUIZ.qs.forEach(function (q) { if (q.sp && met.indexOf(q.sp) < 0) met.push(q.sp); });
    var x = me();
    if (x.qnow) delete x.qnow;
    if (x.qwait) { if (Date.now() - (x.qwait.t || 0) < QUIZ_KEEP) { x.qnow = x.qwait; x.qnow.open = false; } delete x.qwait; }   // the paused trail quiz comes back
    save();
    view.innerHTML = '<section class="g-stage stamped" id="g-stage"><div class="g-quizstars">' + stars + '</div></section>' +
      '<h2 class="g-title">' + QUIZ.right + ' out of ' + QUIZ.qs.length + '</h2>' +
      '<ul class="g-met">' + met.map(function (id) { var sp = speciesById(id); return sp ? '<li><button type="button" data-card="' + id + '" aria-label="' + esc(sp.name) + '"><img src="' + BASE + sp.photo + '" alt="">' + charChip(sp, 'g-chtile', id % 7) + '<span>' + esc(sp.name) + '</span></button></li>' : ''; }).join('') + '</ul>' +
      '<div class="g-actions">' + btn('big', placeOf(from).ic, 'Back to ' + placeOf(from).txt, goArgs(from)) +
      (openQuiz() ? btn('light', 'quiz', 'Finish quiz', 'data-go="quizback"') : btn('light', 'quiz', 'Another quiz', 'data-go="quiz"')) + '</div>';
    drawResume();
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
      '<div class="g-actions">' + btn('light', 'map', 'Back to the map', 'data-go="home"') + '</div>';
  };

  // ------------------------------------------------------------------ memory book (photos stay on the phone; share goes through the phone's own share menu)
  function caption() {
    return 'Forest Guardians at the Saskatoon afforestation areas @' + DATA.instagram + (DATA.hashtag ? ' #' + DATA.hashtag : '');
  }
  VIEWS.memory = function () {
    allPhotos().then(function (ps) {
      ps.sort(function (a, b) { return b.id - a.id; });
      view.innerHTML = '<h2 class="g-title">' + icon('camera') + ' Memory Book</h2>' +
        (ps.length ? '<ul class="g-photogrid">' + ps.map(function (p) {
          return '<li><button type="button" data-go="photo" data-arg="' + p.id + '" aria-label="Open photo"><img alt="" src="' + URL.createObjectURL(p.blob) + '"></button></li>';
        }).join('') + '</ul><p class="g-small g-center">Tap a photo to share it. Photos stay on this phone.</p>'
          : '<p class="g-center">No photos yet. After you find a Guardian, tap <strong>Photo with me</strong>.</p>') +
        '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="me"') + '</div>';
    });
  };
  VIEWS.photo = function (id) {   // one photo, big, with the sharing choices right under it
    allPhotos().then(function (ps) {
      var p = ps.filter(function (o) { return String(o.id) === String(id); })[0];
      if (!p) return VIEWS.memory();
      view.innerHTML = '<figure class="g-photoview"><img alt="Photo with ' + esc((stopById(p.stop) || {}).name || 'a Guardian') + '" src="' + URL.createObjectURL(p.blob) + '"></figure>' +
        '<div class="g-actions">' + btn('sun big', 'share', 'Share', 'data-pshare') +
        '<div class="g-row">' + btn('small', 'save', 'Save', 'data-psave') + btn('light small', 'trash', 'Delete', 'data-pdel') + '</div>' +
        btn('light', 'camera', 'Memory Book', 'data-go="memory"') + '</div>' +
        '<p class="g-small g-center">Share opens your phone\'s menu (Instagram, Facebook, messages). The caption with @' + esc(DATA.instagram) + ' is copied for you to paste. Nothing is uploaded by this app.</p>';
      view.querySelector('[data-pshare]').addEventListener('click', function () { sharePhoto(p.blob); });
      view.querySelector('[data-psave]').addEventListener('click', function () { savePhoto(p.blob, 'forest-guardians-' + p.id + '.jpg'); });
      view.querySelector('[data-pdel]').addEventListener('click', function () { ask('Delete this photo?', 'trash', 'Delete', function () { delPhoto(p.id).then(function () { go('memory'); }); }); });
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
      '<p><input class="g-name" aria-label="First name (optional)" placeholder="Type a first name" value="' + esc(me().name) + '"></p>' +
      '<p>found every Guardian on the trail</p><div class="g-cert-row">' + STOPS.map(function (s) { return guardianSVG(s.id); }).join('') + '</div>' +
      '<p class="g-small">' + d + ' · ' + points(me()) + ' points</p></div>' +
      '<div class="g-actions">' + btn('big', 'print', 'Print', 'data-print') + btn('light', 'map', 'Back to the map', 'data-go="home"') + '</div>';
  };

  // ------------------------------------------------------------------ grown-ups' corner, behind a press-and-hold lock
  var QUIET_UNTIL = 0;   // right after the lock opens, the lifting finger's tap is ignored
  window.addEventListener('click', function (e) { if (Date.now() < QUIET_UNTIL) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  VIEWS.grownups = function () {
    if (T().open) return VIEWS.adults();
    view.innerHTML = '<h2 class="g-title">' + icon('lock') + ' Grown-ups</h2><p class="g-center">Press and hold the button for 3 seconds.</p>' +
      '<div class="g-timer"><button type="button" class="g-ring g-hold" id="g-hold">' + icon('lock') + '</button></div>' +
      '<div class="g-actions">' + btn('light', 'back', 'Back', 'data-go="me"') + '</div>';
    var b = document.getElementById('g-hold'), t = null;
    function start(e) {
      e.preventDefault(); if (t) return;
      b.classList.add('run'); b.style.setProperty('--secs', '3s');
      t = setTimeout(function () { t = null; QUIET_UNTIL = Date.now() + 900; go('adults', null, false); }, 3000);   // the finger lifting must not tap a link on the next screen
    }
    function stop() { clearTimeout(t); t = null; b.classList.remove('run'); }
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
      return '<li>' + petBadge(e) + '<span><b>' + esc(nameOf(e)) + '</b> · ' + points(e) + ' points · ' + allStamps(e) + ' stamps · ' + Object.keys(e.cards).length + ' cards · ' + e.visits.length + ' visits</span>' +
        (store.explorers.length > 1 ? '<button type="button" class="g-btn light small" data-delpet="' + i + '">' + icon('trash') + '<span>Remove</span></button>' : '') + '</li>';
    }).join('');
    view.innerHTML = '<h2 class="g-title">' + icon('lock') + ' Grown-ups</h2>' +
      '<h3>Follow the Friends of the Saskatoon Afforestation Areas</h3><div class="g-actions g-follow">' + follow + '</div>' +
      '<p class="g-small">Sharing a family photo? The caption tags @' + esc(DATA.instagram) + (DATA.hashtag ? ' and #' + esc(DATA.hashtag) : '') + '. You post it yourself; this app never uploads anything.</p>' +
      '<h3>Learn more with FSAA</h3><p class="g-small">Many cards have stories and videos from FSAA. Hear a bird but can\'t see it? The free <a href="https://merlin.allaboutbirds.org/" target="_blank" rel="noopener">Merlin Bird ID</a> app can name birds by their song.</p>' +
      '<div class="g-storylinks">' + (DATA.more || []).map(linkBtn).join('') + '</div>' +
      '<h3>Explorers on this phone</h3><ul class="g-explorers">' + explorers + '</ul>' +
      '<h3>Age group for this explorer</h3><div class="g-agepick small">' + AGES.map(function (ag) {
        return '<button type="button" class="g-agebtn' + (me().age === ag[0] ? ' on' : '') + '" data-setage="' + ag[0] + '">' + icon(ag[2]) + '<span>' + ag[1] + '</span></button>';
      }).join('') + '</div><p class="g-small">Younger groups see fewer choices and fewer words. K–2 can tap the speaker to hear what to do next.</p>' +
      '<div class="g-actions">' + btn('light', 'key', 'Passport code', 'data-go="code"') + '</div>' +
      '<aside class="g-sarcan">' + icon('bottle') + '<p>SARCAN Drop &amp; Go code <strong>' + esc(DATA.sarcan) + '</strong></p>' + btn('light small', 'copy', 'Copy', 'data-copy="' + esc(DATA.sarcan) + '"') + '</aside>' +
      '<h3>This app</h3><p class="g-small">' + (STANDALONE ? 'Installed on this phone. ' : 'Running in the browser. ') + 'Version ' + esc(VERSION) + '.</p>' +
      '<div class="g-actions">' + (canInstall() ? btn('', 'phone', 'Install', 'data-install') : '') +
      btn('light', 'next', 'Update', 'data-refresh') +
      btn('light', 'back', 'Start ' + (store.explorers.length > 1 ? 'this explorer' : 'the game') + ' over', 'data-resetme') +
      btn('light danger', 'trash', 'Erase all', 'data-eraseall') + '</div>' +
      '<h3>What is Forest wellness?</h3><p class="g-small">A game score from 0 to 100 for time spent in the forests over the last 7 days: 3 visits of 10 minutes or more, 2 hours in all, and one forest bath fill the ring. ' +
      'Because it only counts the last week, it drops if you stay away and grows when you come back. It is a nudge to visit often, not a measure of anyone\'s health.</p>' +
      '<h3>Why a forest bath?</h3><p class="g-small">Researchers in Japan took 280 young adults (about 22 years old) to 24 forests. Each person walked for about 16 minutes and sat looking at the view for about 14 minutes, ' +
      'once in a forest and once in a city. In the forest they had less cortisol (a stress hormone) in their saliva, a lower pulse and lower blood pressure, and the body\'s calm-down system was more active while its alarm system was less active. ' +
      'The game\'s "walk 15, sit 15" copies those times. The study was of adults, not children, so think of it as a healthy habit, not a medical promise. ' +
      'Source: Park B.J. et al. (2010), <a href="https://doi.org/10.1007/s12199-009-0086-9" target="_blank" rel="noopener">The physiological effects of Shinrin-yoku (taking in the forest atmosphere or forest bathing): evidence from field experiments in 24 forests across Japan</a>, Environmental Health and Preventive Medicine 15: 18–26.</p>' +
      '<h3>About this game</h3><p class="g-small">Everything stays on this phone: no accounts, no names, no ads or trackers. Location is used only while the map is open, to show the dot and count the distance walked and the minutes spent in a forest; it is never saved or sent. ' +
      'Map: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> (' + esc(MAPD.fetched) + '). ' +
      'Species facts, photos and sighting counts come from <a href="https://www.inaturalist.org/places/148938" target="_blank" rel="noopener">iNaturalist</a> ' +
      '(fetched ' + esc(DATA.fetched) + '); the text is from Wikipedia (CC BY-SA) as shown on iNaturalist; each photo\'s credit is on its card. Notes marked "From FSAA" and the story links are from the Friends of the Saskatoon Afforestation Areas. ' +
      'Species at risk are left out, and so are sparrows and yellow daisy-like flowers, which even experts find hard to tell apart.</p>' +
      '<div class="g-actions">' + btn('light', 'map', 'Back to the map', 'data-go="home"') + '</div>';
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
        var p = { id: Date.now(), stop: id, blob: blob }, me1 = me(), d1 = today();
        me1.snaps[d1] = (me1.snaps[d1] || 0) + 1; save();
        addPhoto(p).then(function () {
          var cam = document.getElementById('g-cam'), fl = document.createElement('div'); fl.className = 'g-flash'; cam.appendChild(fl);
          var th = cam.querySelector('.g-camthumb');   // the photo just taken: tap it to share
          if (!th) { th = document.createElement('button'); th.type = 'button'; th.className = 'g-camthumb'; th.setAttribute('aria-label', 'Open the photo to share it'); cam.querySelector('.g-cam-bar').appendChild(th); }
          th.innerHTML = '<img alt="" src="' + URL.createObjectURL(blob) + '">' + icon('share');
          th.onclick = function () { stopCamera(); go('photo', String(p.id)); };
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
    var b = e.target.closest('button, [data-go], [data-qsheet]');
    if (!b || !app.contains(b) && !b.closest('#g-cam')) return;
    touchVisit();   // any tap means someone is still using the app
    if (b.hasAttribute('data-askyes') || b.hasAttribute('data-askno')) { var af = b.hasAttribute('data-askyes') ? ASKFN : null; hideAsk(); if (af) af(); return; }
    if (b.hasAttribute('data-installclose')) { var ib = document.querySelector('.g-installbox'); if (ib && ib.open) ib.close(); if (b.hasAttribute('data-installlater') && window.FSAAInstallLater) window.FSAAInstallLater(); }
    if (b.hasAttribute('data-wdclose')) { var wdd = document.querySelector('.g-welldone'); if (wdd && wdd.open) wdd.close(); }
    var a = function (n) { return b.getAttribute(n); };
    if (b.hasAttribute('data-done')) { if (CURRENT) { var s = CURRENT; CURRENT = null; stamp(s); } }
    else if (b.hasAttribute('data-pin')) pinSheet(a('data-pin'));
    else if (b.hasAttribute('data-park')) parkSheet(a('data-park'));
    else if (b.hasAttribute('data-qsheet')) questSheet();
    else if (b.hasAttribute('data-sheetclose')) closeSheet();
    else if (b.hasAttribute('data-locate')) locate();
    else if (b.hasAttribute('data-fit')) { GPS.follow = false; locBtn(); flyTo(frame(startBox(), 24)); }
    else if (b.hasAttribute('data-act')) {
      var id0 = a('data-act'), on = PLAN.indexOf(id0) < 0;
      if (on) PLAN.push(id0); else PLAN.splice(PLAN.indexOf(id0), 1);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    }
    else if (b.hasAttribute('data-startplan')) startPlan(a('data-startplan'));
    else if (b.hasAttribute('data-explore')) { PLAN = autoMissions(); startPlan('x:' + a('data-explore')); }
    else if (b.hasAttribute('data-pickm')) VIEWS.plan(a('data-pickm'), true);
    else if (b.hasAttribute('data-allbadges')) { ME_ALL = true; VIEWS.me(); }
    else if (b.hasAttribute('data-timer')) startTimer(a('data-timer'));
    else if (b.hasAttribute('data-timerstop')) { var bt = endTimer(); clearTimeout(TIMER_T); VIEWS.calm(); if (bt) leaves(document.getElementById('g-crings'), 40); }
    else if (b.hasAttribute('data-forests')) forestSheet();
    else if (b.hasAttribute('data-forest')) { closeSheet(); goForest(a('data-forest'), true); }
    else if (b.hasAttribute('data-pickforest')) { var pf = a('data-pickforest'); forestTrip(me(), pf); me().forest = pf; save(); MV && (MV.fitted = false); VIEWS.quests(); }
    else if (b.hasAttribute('data-resumetrip')) { goForest(a('data-resumetrip')); go('home'); toast(activeQuest() ? activeQuest().name : 'Welcome back'); }
    else if (b.hasAttribute('data-droptrip')) { var dt = a('data-droptrip'); ask('Drop this trip? Your stamps and points stay.', 'cross', 'Drop trip', function () { delete me().trips[dt]; save(); VIEWS.quests(); }); }
    else if (b.hasAttribute('data-back')) goBack();
    else if (b.hasAttribute('data-topic')) { var sc = b.closest('.g-sc'); if (sc) knowTopic(sc, a('data-topic')); }
    else if (b.hasAttribute('data-topicclose')) { var sc2 = b.closest('.g-sc'); if (sc2) knowTopic(sc2, null); }
    else if (b.hasAttribute('data-more')) { var mo = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', mo); b.querySelector('.g-short').hidden = mo; b.querySelector('.g-full').hidden = !mo; }
    else if (b.hasAttribute('data-morelinks')) { b.hidden = true; b.nextElementSibling.hidden = false; }
    else if (b.hasAttribute('data-spotgroup')) VIEWS.spot(a('data-spotgroup'));
    else if (b.hasAttribute('data-spotsp')) go('spotted', a('data-spotsp'));
    else if (b.hasAttribute('data-saw')) sawIt(a('data-saw'));
    else if (b.hasAttribute('data-newplan')) { var nf = a('data-newplan'), nx = me(), npl = curPlan(); newRound(nx, nf); nx.plan = { pid: rid(), d: today(), last: today(), f: nf, acts: npl ? npl.acts.slice() : autoMissions(), done: {} }; save(); go('home'); if (MV.w) { drawPins(); drawTop(); } toast('New challenges!'); }
    else if (b.hasAttribute('data-stopq')) { closeSheet(); ask('End this plan? Your stamps and points stay.', 'cross', 'End plan', function () { var xs = me(); delete xs.quest; delete xs.plan; save(); go('home'); }); }
    else if (b.hasAttribute('data-mdone')) { var pq = curPlan(); if (pq) { pq.done[a('data-mdone')] = true; save(); questSheet(); drawTop(); } }
    else if (b.hasAttribute('data-brag')) shareBrag(a('data-brag'));
    else if (b.hasAttribute('data-go')) go(a('data-go'), a('data-arg'));
    else if (b.hasAttribute('data-stop')) arrive(a('data-stop'));
    else if (b.hasAttribute('data-cam')) openCamera(a('data-cam'), a('data-arg'));
    else if (b.hasAttribute('data-card')) go('card', a('data-card'));
    else if (b.hasAttribute('data-quiz')) go('popquiz', a('data-quiz'));
    else if (b.hasAttribute('data-wdclose') && !b.hasAttribute('data-go')) { /* closed above */ }
    else if (b.hasAttribute('data-ans')) answer(Number(a('data-ans')));
    else if (b.hasAttribute('data-zoom')) zoomPhoto(a('data-zoom'));
    else if (b.hasAttribute('data-qnext')) { QUIZ.i++; QUIZ.ans = null; if (QUIZ.i < QUIZ.qs.length) keepQuiz(); view.scrollTop = 0; VIEWS.quizq(); }
    else if (b.hasAttribute('data-seen')) {   // in the feed: mark it in place, so the feed keeps its place
      var x = me(), id = Number(a('data-seen'));
      if (!x.cards[id]) { x.cards[id] = today(); plus(PTS.card); save(); drawBar(); leaves(b.closest('.g-sc'), 14); }
      b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); b.querySelector('span').textContent = 'Seen!';
      var cnt = view.querySelector('.g-sc-top b'); if (cnt) cnt.textContent = Object.keys(x.cards).length + '/' + SPECIES.length;
    }
    else if (b.hasAttribute('data-visit')) { var vd = a('data-visit'); replaceV('diary', vd); VIEWS.diary(vd); }
    else if (b.hasAttribute('data-pet')) {   // play as someone else; whoever was out together stays together
      save();
      var w0 = together();
      store.cur = Number(a('data-pet')); QUIZ = null;
      if (w0.length && w0.indexOf(store.cur) < 0) { w0.push(store.cur); setTogether(w0); }
      save(); go('me', null, false);
    }
    else if (b.hasAttribute('data-with')) {   // tick or untick someone who is out with you today
      save();
      var w1 = together(), wi = Number(a('data-with'));
      if (w1.indexOf(store.cur) < 0) w1.push(store.cur);
      if (w1.indexOf(wi) >= 0) w1.splice(w1.indexOf(wi), 1); else w1.push(wi);
      setTogether(w1); save();
      var sc = view.scrollTop; (VIEWS[NOWV.v] || VIEWS.me)(NOWV.a); view.scrollTop = sc;
    }
    else if (b.hasAttribute('data-addp')) { addPerson(a('data-addp')); VIEWS.people(NOWV.v === 'welcome' ? NOWV.a || 'setup' : NOWV.a); }
    else if (b.hasAttribute('data-delp')) { if (removePerson(Number(a('data-delp'))) !== false) VIEWS.people(NOWV.a); }
    else if (b.hasAttribute('data-quick')) { addPerson(a('data-quick')); store.askd = today(); save(); go('home'); }   // first run, on your own: straight to the map
    else if (b.hasAttribute('data-familyfirst')) VIEWS.people('family');   // first run with family or a pet: the full group screen
    else if (b.hasAttribute('data-peoplego')) { store.askd = today(); var wg = together(); setTogether(wg.length > 1 ? wg : []); save(); go('home'); }
    else if (b.hasAttribute('data-av')) {
      var xa = store.explorers[Number(a('data-for'))];
      if (xa) { xa.av = a('data-av'); if (xa.av[0] === 'p') xa.pet = Number(xa.av.slice(1)); delete xa.face; save(); }
      go('people', null, false);
    }
    else if (b.hasAttribute('data-noface')) { var xf = store.explorers[Number(a('data-noface'))]; if (xf) { delete xf.face; save(); } VIEWS.avatar(a('data-noface')); }
    else if (b.hasAttribute('data-age')) { SETUP.age = a('data-age'); VIEWS.welcome('pet'); }
    else if (b.hasAttribute('data-newpet')) {
      var np = Number(a('data-newpet'));
      var next = 'home';
      if (SETUP.add) {   // someone new joins the player (who keeps the phone) and is ticked as out together today
        save();
        var nx1 = newExplorer(np), w2 = together();
        nx1.age = SETUP.age || 'g68'; store.explorers.push(nx1);
        if (w2.indexOf(store.cur) < 0) w2.push(store.cur);
        w2.push(store.explorers.length - 1); setTogether(w2); next = 'together';
      }
      else if (!store.explorers.length) { var nx0 = newExplorer(np); nx0.age = SETUP.age || 'g68'; store.explorers.push(nx0); store.cur = 0; next = 'together'; }
      else { me().pet = np; me().age = SETUP.age || 'g68'; if (store.explorers.length === 1) next = 'together'; }   // first time: anyone with you?
      SETUP = { add: false }; save(); go(next);
    }
    else if (b.hasAttribute('data-checkin')) { closeSheet(); checkIn(a('data-checkin')); }
    else if (b.hasAttribute('data-leave')) { closeVisit(Date.now()); closeSheet(); toast('Forest clock stopped'); if (!view.hidden) VIEWS.time(); }
    else if (b.hasAttribute('data-still')) { var xh = me(); if (a('data-still') === 'yes') { xh.here.last = Date.now(); save(); } else closeVisit(xh.here.last); closeSheet(); drawBar(); drawCoach(); }
    else if (b.hasAttribute('data-say')) speak(a('data-say'));
    else if (b.hasAttribute('data-showp')) { var sp1 = parking(a('data-showp')); if (sp1) { GPS.follow = false; locBtn(); centreOn(toXY(sp1.lat, sp1.lng), Math.max(MV.z, 1)); } }
    else if (b.hasAttribute('data-setage')) { me().age = a('data-setage'); save(); drawTabs(''); VIEWS.adults(); }
    else if (b.hasAttribute('data-delpet')) {
      var dpi = Number(a('data-delpet'));
      ask('Remove this explorer and their stamps, cards and visits from this phone?', 'trash', 'Remove', function () {
        store.explorers.splice(dpi, 1); store.cur = 0; store.with = null; SNAPCUR = -1; save(); VIEWS.adults();
      });
    }
    else if (b.hasAttribute('data-refresh')) { freshCopy().then(function () { location.replace(HOME); }); }
    else if (b.hasAttribute('data-resetme')) {
      ask('Start over? This explorer\'s stamps, cards, quizzes, points and visits are cleared. Photos stay in the Memory Book.', 'back', 'Start over', function () {
        store.explorers[store.cur] = newExplorer(me().pet); save().then(function () { toast('Starting fresh'); go('home'); });
      });
    }
    else if (b.hasAttribute('data-eraseall')) {
      ask('Erase everything? All explorers, stamps, cards, visits and photos on this phone are deleted. This cannot be undone.', 'trash', 'Erase all', eraseAll);
    }
    else if (b.hasAttribute('data-copy')) {
      var v = a('data-copy');
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast('Code copied'); }, function () { toast(v); });
    } else if (b.hasAttribute('data-print')) window.print();
    else if (b.hasAttribute('data-install') && window.FSAAInstall) window.FSAAInstall(true);
  });

  view.addEventListener('input', function (e) {   // a name is saved as it is typed
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-name')) { var x = store.explorers[Number(t.getAttribute('data-name'))]; if (x) { x.name = t.value.replace(/\s+/g, ' ').trim().slice(0, 20); save(); } }
  });
  view.addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-agesel')) {
      var x = store.explorers[Number(t.getAttribute('data-agesel'))];
      if (x) { x.age = t.value; save(); drawTabs(''); VIEWS.people(NOWV.a); }
    } else if (t.hasAttribute('data-face') && t.files && t.files[0]) setFace(Number(t.getAttribute('data-face')), t.files[0]);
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
    if (me()) { SNAP = snapOf(me()); SNAPCUR = store.cur; noteBase(); }
    setTimeout(tickTimer, 500);   // a timer that ran out while the app was closed is finished and counted
    var stop = params.get('stop'), url = HOME + (params.get('season') ? '?season=' + params.get('season') : '');
    jump(pathOf(history.state).length, function () {   // reopened part-way down the stack: start again from its bottom, so old screens can't come back
      history.replaceState({ v: 'home', a: null, path: [] }, '', stop && stopById(stop) ? HOME : url);
      if (stop && stopById(stop)) arrive(stop);
      else if (!me().age) { SETUP = { add: false }; show('welcome'); }
      else if (people().length > 1 && store.askd !== today()) show('welcome', 'day');   // once a day: who's coming today?
      else if (resumeQuiz(true)) { setState('quizq', null, [{ v: 'home', a: null }], true); show('quizq'); }
      else { show('home'); stillCheck(); }
    });
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && store.explorers.length && me().age) { tickTimer(); stillCheck(); visitTick(); } });
  setInterval(visitTick, 20000);
})();
