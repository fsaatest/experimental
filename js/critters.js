// Forest Guardians: a moving character for every nature card (Sanjeev, Dec 16 2026: "Why are there no animated characters
// for the rest of the species ... just do all of them except the ones that already have them").
// The five trail-stop Guardians (chickadee, Saskatoon, Downy Woodpecker, prairie rose, red squirrel) are drawn in guardians.js.
// Each entry: iNaturalist taxon id -> { k: motion classes (guardians.css, "Nature-card characters"), a: function(season) -> SVG }.
// Drawings are in a 200 x 220 box, facing right, in the same style as the Guardians: animals in profile, plants and fungi with
// a friendly face. Real photos stay on the card for recognising the species; these are only its character.
(function () {
  'use strict';
  function E(cx, cy, rx, ry, f, x) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + f + '"' + (x || '') + '/>'; }
  function C(cx, cy, r, f, x) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + f + '"' + (x || '') + '/>'; }
  function P(d, f, x) { return '<path d="' + d + '" fill="' + (f || 'none') + '"' + (x || '') + '/>'; }
  function S(d, s, w, x) { return '<path d="' + d + '" fill="none" stroke="' + s + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (x || '') + '/>'; }
  function G(c, inner, x) { return '<g class="' + c + '"' + (x || '') + '>' + inner + '</g>'; }
  function R(a, x, y) { return ' transform="rotate(' + a + ' ' + x + ' ' + y + ')"'; }
  var MIRROR = ' transform="matrix(-1 0 0 1 200 0)"';
  function eye1(x, y, r, iris) {   // an animal's eye in profile, blinking
    return G('gd-eye', (iris ? C(x, y, r + 2, iris) : '') + C(x, y, r, '#111') + C(x + r * .35, y - r * .4, r * .36, '#fff'));
  }
  function eyes(x1, x2, y, r) {   // big friendly eyes for plants, fungi and galls (same as the Guardians)
    return C(x1, y, r, '#fff') + C(x2, y, r, '#fff') +
      G('gd-eye', C(x1 + 1, y + 1, r * .55, '#1d1d1f') + C(x2 + 1, y + 1, r * .55, '#1d1d1f') + C(x1 + 3, y - 2, r * .2, '#fff') + C(x2 + 3, y - 2, r * .2, '#fff'));
  }
  function smile(x, y, w, col) { return S('M' + (x - w) + ' ' + y + 'q' + w + ' ' + (w * .9) + ' ' + (2 * w) + ' 0', col || '#24341f', Math.max(2.5, w / 3)); }
  function cheeks(x1, x2, y, r) { return C(x1, y, r || 6, '#f08a8a', ' opacity=".5"') + C(x2, y, r || 6, '#f08a8a', ' opacity=".5"'); }
  function face(x, y, s, col) {   // eyes, smile and cheeks centred on (x, y), size s
    return G('gc-face', eyes(x - s, x + s, y, s * .9) + smile(x, y + s * 1.25, s * .6, col) + cheeks(x - s * 1.7, x + s * 1.7, y + s * 1.1, s * .5));
  }
  function leaf(x, y, a, col, sz) {   // one fluttering leaf
    return G('gd-lf', '<path d="M0 -13C9 -5 8 6 0 12-8 6-9 -5 0 -13Z" fill="' + col + '" transform="translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + (sz || 1) + ')"/>');
  }
  function berries(x, y, col, ring) {   // three berries
    return [[0, 0], [11, 4], [4, 12]].map(function (d) {
      return C(x + d[0], y + d[1], 6.5, col, ring ? ' stroke="' + ring + '" stroke-width="1.5"' : '') + C(x + d[0] - 2, y + d[1] - 2.5, 1.8, '#fff', ' opacity=".7"');
    }).join('');
  }
  function note(x, y) { return G('gc-note', S('M' + x + ' ' + y + 'v-14l8 -3', '#2f5e3a', 3) + E(x - 3, y, 4.5, 3.5, '#2f5e3a')); }
  function snow(d) { return S(d, '#fff', 7, ' opacity=".95"'); }
  function bare(season) { return season === 'winter'; }
  function fallCol(season, summer, fall, spring) { return season === 'fall' ? fall : season === 'spring' && spring ? spring : summer; }

  // ---------------------------------------------------------------- songbirds (same body as the chickadee)
  var FEET = S('M92 196v14M80 210h24M122 196v14M110 210h24', '#4b3b2f', 5);
  var BEAK = { short: 'M156 86l17 4-17 5Z', thin: 'M156 84l24 5-24 5Z', long: 'M154 82l32 7-32 7Z',
               cone: 'M152 78q20 4 24 11-6 7-24 10Z', crow: 'M150 76q28 4 36 13-10 7-36 11Z' };
  function bird(o) {
    return P('M64 150 22 180l9 9 42-26Z', o.tail, ' class="gd-tail"') +
      G('gd-body', E(102, 142, 60, 54, o.body) + E(112, 154, 46, 42, o.belly) + (o.bodyMarks || '')) +
      G('gd-wing', P('M58 118c-18 32 2 68 42 62-18-18-26-40-42-62Z', o.wing) + (o.wingMarks || '')) + FEET +
      G('gd-head', C(114, 84, 44, o.head) + (o.headMarks || '') + eye1(134, 78, 7.5, o.iris) + P(BEAK[o.beak || 'short'], o.beakCol || '#2b2b2b') + (o.after || '')) +
      (o.notes ? note(172, 52) + note(186, 40) : '');
  }
  // woodpeckers on a tree trunk (same pose as the Downy Woodpecker Guardian)
  function woody(o) {
    return '<rect x="176" y="0" width="40" height="220" fill="#7b5a3c"/>' + S('M184 20v40M192 90v50M183 160v40', '#5e4329', 3) + (o.tree || '') +
      P('M72 160 50 210h17l22-46Z', o.tail) + (o.tailMarks || '') +
      G('gd-body', E(102, 140, 46, 60, o.body) + (o.bodyMarks || '')) +
      G('gd-wing', P('M62 100c-15 40-7 82 26 92 10-30 6-72-26-92Z', o.wing) + (o.wingMarks || '')) + FEET +
      G('gd-head', C(110, 72, 37, o.head) + (o.headMarks || '') + eye1(126, 68, 6.5) + P(o.beak || 'M144 72l26 4-26 6Z', '#3a3a3a')) +
      G('gd-chips', '<rect x="168" y="66" width="6" height="4"/><rect x="170" y="80" width="5" height="3"/><rect x="166" y="74" width="4" height="4"/>', ' fill="#c9a06b"');
  }
  var CAP = 'M74 70c6-24 26-32 44-30 20 2 34 14 38 30-26-8-56-8-82 0Z';

  // ---------------------------------------------------------------- butterflies (seen from above; the wings flap)
  function butterfly(o) {
    var half = P(o.fore, o.col, ' stroke="' + o.edge + '" stroke-width="' + (o.edgeW || 6) + '" stroke-linejoin="round"') +
      P(o.hind, o.col2 || o.col, ' stroke="' + o.edge + '" stroke-width="' + (o.edgeW || 6) + '" stroke-linejoin="round"') + (o.marks || '');
    return G('gc-wings', half + '<g' + MIRROR + '>' + half + '</g>') +
      E(100, 122, 7, 36, o.body || '#2a2420') + C(100, 80, 11, o.body || '#2a2420') + eyes(95, 106, 78, 4.5) +
      G('gc-ant', S('M95 70q-8-22-20-30M105 70q8-22 20-30', o.body || '#2a2420', 2.5) + C(75, 40, 3.5, o.body || '#2a2420') + C(125, 40, 3.5, o.body || '#2a2420'));
  }

  // ---------------------------------------------------------------- trees and shrubs
  function trunkFace(y) { return face(100, y, 6.5, '#2a2a2a'); }
  function spruce(dark, light, cone, season) {
    var tiers = [[200, 78], [166, 66], [132, 54], [100, 42], [70, 30], [44, 18]].map(function (t, i) {
      return P('M100 ' + (t[0] - 52) + 'L' + (100 + t[1]) + ' ' + t[0] + 'H' + (100 - t[1]) + 'Z', i % 2 ? light : dark) +
        (season === 'winter' ? snow('M' + (100 - t[1] + 6) + ' ' + (t[0] - 3) + 'H' + (100 + t[1] - 6)) : '');
    }).join('');
    var cones = season === 'winter' ? '' : G('gd-berries', E(64, 176, 5, 9, cone) + E(140, 142, 5, 9, cone) + E(76, 112, 4, 8, cone));
    return '<rect x="92" y="196" width="16" height="18" fill="#6b4a2e"/>' + tiers + cones + face(100, 128, 8, '#1e3a24');
  }
  function bush(o, season) {   // a round shrub on its stems, with a face (like the Saskatoon Guardian)
    var leafy = !bare(season), col = fallCol(season, o.leaf, o.fall, o.spring);
    var stems = S('M100 212c-2-30-20-50-40-62M100 212c2-34 22-56 44-70M100 212v-60', o.stem || '#6b4a2e', 8);
    var body = leafy
      ? [[100, 112, 70, 58], [50, 110, 30, 30], [150, 110, 30, 30], [100, 62, 34, 32], [68, 76, 28, 28], [132, 76, 28, 28], [70, 146, 28, 26], [130, 146, 28, 26]]
          .map(function (e) { return E(e[0], e[1], e[2], e[3], col); }).join('') +
        [[36, 100, -30], [164, 100, 30], [60, 52, -50], [140, 50, 50], [100, 34, 0]].map(function (l) { return leaf(l[0], l[1], l[2], o.dark || col, 1.1); }).join('')
      : S('M100 200V60M100 120 50 64M100 110l52-54M100 150 36 112M100 150l64-40', o.stem || '#6b4a2e', 5) +
        P('M30 150c-8-40 20-74 70-76 50 2 78 36 70 76-20 10-120 10-140 0Z', '#f7fafc', ' stroke="#cfdbe2" stroke-width="3"');
    return stems + G('gc-bush', body + (o.extra ? o.extra(season) : '')) + face(100, 108, 11, o.mouth || '#24341f');
  }
  function daisy(x, y, r, ray, disc, n) {
    var p = '';
    for (var i = 0; i < (n || 12); i++) p += E(x, y - r * 1.15, r * .32, r * .7, ray, R(i * 360 / (n || 12), x, y));
    return G('gc-petals', p) + C(x, y, r * .62, disc);
  }

  window.FSAACritters = {
    // ======================================================== birds
    12727: { k: 'gc-sing', a: function () {   // American Robin
      return bird({ tail: '#3a3532', body: '#5d5650', belly: '#d9622b', wing: '#4a4440', head: '#2f2f33', beak: 'thin', beakCol: '#e9b824', notes: true,
        headMarks: S('M126 68q8-6 16 0', '#fff', 3) + S('M126 88q8 6 16 0', '#fff', 3) + S('M128 112l4 8M138 110l3 8', '#fff', 2.5) });
    } },
    8021: { k: 'gc-hop', a: function () {   // American Crow
      return bird({ tail: '#141418', body: '#22222a', belly: '#2c2c36', wing: '#141418', head: '#22222a', beak: 'crow', beakCol: '#0e0e10',
        headMarks: C(102, 62, 12, '#4a4f6a', ' opacity=".45"'), wingMarks: S('M70 132l18 26', '#3a3f58', 3, ' opacity=".6"') });
    } },
    1188207: { k: 'gc-sing', a: function () {   // Northern Yellow Warbler
      return bird({ tail: '#c8ad2c', body: '#f2d33b', belly: '#f7e15a', wing: '#b9a12e', head: '#f5d93c', beak: 'thin', beakCol: '#4a4a4a', notes: true,
        wingMarks: S('M66 136l20 26', '#f7e15a', 3), bodyMarks: S('M100 128l6 16M114 124l5 18M126 132l4 14', '#c4522c', 3) });
    } },
    9535: { k: 'gc-sing', a: function () {   // Western Meadowlark
      return bird({ tail: '#7b5e38', body: '#9b7b4e', belly: '#f5cb2d', wing: '#7b5e38', head: '#a38356', beak: 'long', beakCol: '#8a8a8a', notes: true,
        bodyMarks: P('M100 104l18 26 18-26h-9l-9 13-9-13Z', '#1d1d1f'),
        wingMarks: S('M66 128l10 6M70 144l12 6M76 160l12 6', '#3d2f1f', 3),
        headMarks: C(140, 112, 15, '#f5cb2d') + S('M80 64q30-20 64-4', '#3d2f1f', 8) + S('M96 72q24-10 50-2', '#f2e6c8', 4) });
    } },
    9744: { k: 'gc-sing', a: function () {   // Red-winged Blackbird
      return bird({ tail: '#111114', body: '#1b1b20', belly: '#25252b', wing: '#111114', head: '#1b1b20', beak: 'long', beakCol: '#111', notes: true,
        wingMarks: P('M58 114c8-4 22 0 26 14-10 6-22 2-28-6Z', '#d8262b') + S('M58 128q12 8 26 3', '#f1d14a', 4) });
    } },
    145310: { k: 'gc-hop', a: function (season) {   // American Goldfinch (bright in spring and summer, olive in fall and winter)
      var dull = season === 'fall' || season === 'winter', y = dull ? '#b9ab5c' : '#f7d417';
      return bird({ tail: '#1d1d1f', body: y, belly: dull ? '#d8cf98' : '#f9e04a', wing: '#1d1d1f', head: y, beak: 'cone', beakCol: '#f08a2a',
        wingMarks: S('M64 132l22 28', '#fff', 4) + S('M62 148l18 22', '#fff', 3),
        headMarks: dull ? '' : P('M120 44c14-2 28 6 32 20-12-5-24-7-36-3Z', '#1d1d1f') });
    } },
    3017: { k: 'gc-bobhead', a: function () {   // Rock Pigeon
      return bird({ tail: '#5e6680', body: '#8e97ab', belly: '#a3abbd', wing: '#9aa3b6', head: '#6b7390', beak: 'short', beakCol: '#3a3a3a', iris: '#e8742a',
        wingMarks: S('M64 140l26 22', '#2a2a33', 5) + S('M60 156l22 18', '#2a2a33', 5),
        headMarks: P('M80 106q32 18 64 0v16q-32 16-64 0Z', '#4e9a7c', ' opacity=".9"') + S('M86 116q26 10 52 0', '#8a5aa8', 5),
        after: C(158, 84, 4, '#f3f0ea') });
    } },
    14823: { k: 'gc-headdown', a: function () {   // Red-breasted Nuthatch
      return bird({ tail: '#5d6f8a', body: '#6e82a0', belly: '#d98a55', wing: '#5d6f8a', head: '#fbfaf7', beak: 'long', beakCol: '#3a3a3a',
        headMarks: P(CAP, '#1d1d1f') + S('M94 70q24-8 54 2', '#fff', 5) + S('M98 82q22-4 54 4', '#1d1d1f', 7) });
    } },
    14801: { k: 'gc-headdown', a: function () {   // White-breasted Nuthatch
      return bird({ tail: '#5f7190', body: '#7f91ab', belly: '#f6f3ee', wing: '#6a7c98', head: '#fbfaf7', beak: 'long', beakCol: '#3a3a3a',
        bodyMarks: E(72, 178, 20, 11, '#b8653a'), wingMarks: S('M70 132l16 24M76 128l14 22', '#1d1d1f', 2.5, ' opacity=".6"'), headMarks: P(CAP, '#1d1d1f') });
    } },
    10470: { k: 'gc-sing', a: function () {   // Yellow-headed Blackbird
      return bird({ tail: '#111114', body: '#1b1b20', belly: '#1b1b20', wing: '#111114', head: '#f4c21c', beak: 'long', beakCol: '#111', notes: true,
        bodyMarks: E(132, 118, 30, 22, '#f4c21c'), wingMarks: P('M60 114c8-3 18 1 20 10-7 3-15 1-20-4Z', '#fff'),
        headMarks: P('M120 68q20-8 38 10q-14 9-32 4Z', '#1b1b20') });
    } },
    18236: { k: 'gc-drum', a: function () {   // Northern Flicker
      return woody({ tail: '#1b1b1b', tailMarks: S('M64 172l-8 30M74 172l-4 32', '#f2c230', 2.5), body: '#efe1c6', wing: '#9c7752', head: '#c9b8a0',
        bodyMarks: [[96, 138], [116, 150], [92, 166], [112, 176], [104, 120], [120, 128]].map(function (d) { return C(d[0], d[1], 4.5, '#1b1b1b'); }).join('') +
          P('M80 104q24 14 46 0l-2 10q-20 10-42 0Z', '#1b1b1b'),
        wingMarks: S('M66 120l14 4M68 140l16 4M72 160l16 4M78 178l12 3', '#1b1b1b', 3.5),
        headMarks: P('M76 60c6-18 26-26 42-24 14 2 24 10 26 22-22-6-46-6-68 2Z', '#8d8f96') + C(78, 66, 7, '#d62f2f') + S('M128 84l-6 12', '#1b1b1b', 6),
        beak: 'M144 70q22 2 32 8-10 4-32 6Z' });
    } },
    18463: { k: 'gc-drum', a: function () {   // Yellow-bellied Sapsucker (and the rows of sap wells it drills)
      return woody({ tail: '#1b1b1b', body: '#f3e7b5', wing: '#1b1b1b', head: '#fafafa',
        tree: [40, 52, 64].map(function (y) { return '<rect x="180" y="' + y + '" width="5" height="4" fill="#3e2a18"/><rect x="190" y="' + y + '" width="5" height="4" fill="#3e2a18"/>'; }).join(''),
        bodyMarks: P('M66 96q36 18 74 0l-4 18q-32 16-66 0Z', '#1b1b1b'), wingMarks: S('M72 110l12 64', '#fff', 6),
        headMarks: P('M76 62c4-20 26-28 44-26 14 2 22 10 24 18-24-4-46-2-68 8Z', '#d62f2f') + S('M80 78q30-6 62 4', '#1b1b1b', 6) + P('M112 98q16 6 30 0v10q-16 8-30 0Z', '#d62f2f') });
    } },
    1651487: { k: 'gc-drum', a: function () {   // Hairy Woodpecker: like the Downy, with a much longer bill
      return woody({ tail: '#1b1b1b', body: '#fafafa', wing: '#1b1b1b', head: '#fafafa',
        wingMarks: C(71, 130, 4, '#fff') + C(78, 152, 4, '#fff') + C(74, 172, 4, '#fff'),
        headMarks: P('M74 66c2-22 24-32 42-30 16 2 26 14 28 26-24-6-48-4-70 4Z', '#1b1b1b') + P('M74 66c-2-10 4-18 12-20 0 10-4 16-12 20Z', '#d62f2f') +
          P('M80 80c20-6 40-4 60 2v7c-20-4-40-4-60 1Z', '#1b1b1b'),
        beak: 'M144 70l40 6-40 7Z' });
    } },

    // ======================================================== mammals
    42051: { k: 'gc-howl', a: function () {   // Coyote, sitting, howls now and then
      return P('M66 196c-34-4-52-30-46-58 10 12 26 20 44 24Z', '#a88d6a', ' class="gd-tail"') + E(26, 142, 8, 11, '#2a2420') +
        G('gd-body', E(98, 164, 44, 48, '#b49a76') + E(82, 186, 30, 24, '#a88d6a') + E(124, 150, 18, 32, '#efe4d0') +
          P('M114 176v34h12v-34Z', '#a88d6a') + P('M132 172v38h12v-38Z', '#a88d6a')) +
        G('gd-head', G('gc-ear', P('M110 56l6-34 18 26Z', '#a88d6a') + P('M114 50l4-20 10 16Z', '#6b5845')) + P('M134 48l14-30 8 32Z', '#a88d6a') +
          C(130, 76, 30, '#b49a76') + P('M148 66q30 6 38 16-6 10-38 12Z', '#c9b291') + C(185, 80, 5, '#2a2420') + E(146, 94, 16, 9, '#efe4d0') +
          eye1(140, 68, 5.5, '#c9962f'));
    } },
    522193: { k: 'gc-breathe', a: function (season) {   // Moose (antlers are dropped in winter)
      var antlers = season === 'winter' ? '' : P('M134 76c-8-10-22-16-36-14 8-6 8-14 14-20 2 8 6 8 10 2 4 8 8 6 12 0 2 10 2 20 0 32Z', '#d4bc8e') +
        P('M146 74c4-12 12-26 30-30-2 8 2 12 8 8 0 8-4 12 2 16-10 6-26 8-40 6Z', '#d4bc8e');
      return G('gd-body', E(80, 128, 62, 40, '#4a3422') + S('M40 102q20-20 56-14', '#3d2a1b', 10) +
          ['M36 150v62h12v-62Z', 'M60 154v58h12v-58Z', 'M100 154v58h12v-58Z', 'M122 150v62h12v-62Z'].map(function (d) { return P(d, '#3d2a1b'); }).join('')) +
        G('gd-head', antlers + G('gc-ear', P('M128 72l-12-16 18 6Z', '#4a3422')) +
          P('M124 78q30-8 52 18q4 20-10 28q-26 4-38-16q-8-14-4-30Z', '#5a4029') + E(170, 112, 11, 9, '#3a2717') + C(174, 108, 2.5, '#111') +
          P('M140 114q2 24-6 32q-6-10 6-32Z', '#3d2a1b') + eye1(144, 88, 4.5));
    } },
    42223: { k: 'gc-breathe', a: function (season) {   // White-tailed Deer: flicks its white tail
      var coat = season === 'winter' || season === 'fall' ? '#8f7a64' : '#b07a48';
      return G('gc-flag', P('M46 112q-18-22-8-42q14 12 8 42Z', '#fff') + P('M46 110q-10-18-4-36 6 4 8 12', coat)) +
        G('gd-body', E(90, 128, 52, 30, coat) + E(94, 146, 40, 11, '#f3eadb') +
          ['M52 146v62h8v-62Z', 'M70 150v58h8v-58Z', 'M108 150v58h8v-58Z', 'M124 146v62h8v-62Z'].map(function (d) { return P(d, coat); }).join('') +
          S('M52 210h10M70 210h10M108 210h10M124 210h10', '#3a2a1f', 4)) +
        P('M120 116q4-30 20-46l14 8q-6 26-16 46Z', coat) +
        G('gd-head', G('gc-ear', E(138, 50, 7, 15, coat, R(-25, 138, 50))) + E(156, 50, 7, 15, coat, R(15, 156, 50)) +
          E(150, 70, 20, 15, coat) + P('M160 64q20 2 24 10-6 8-24 8Z', coat) + C(183, 72, 4, '#222') + E(146, 90, 9, 5, '#fff') + eye1(152, 66, 5));
    } },

    // ======================================================== reptile, fish
    28378: { k: 'gc-slither', a: function () {   // Plains Garter Snake, lying along the ground; a wave runs down its body (Sanjeev: "the snake can slither")
      var n = 17, out = '';
      for (var i = 0; i < n; i++) {   // tail (thin, left) to neck (thick, right); the wave starts at the head and runs back to the tail, as a real snake's does
        var x = 14 + i * 8.2, r = 4 + 9 * Math.min(1, i / 9);
        out += '<g class="gc-seg" style="animation-delay:-' + (i * .2).toFixed(2) + 's">' + C(x, 178, r, '#2c3a2a') +
          C(x, 178 - r * .2, r * .34, '#f0a23a') + (i % 2 ? '' : C(x, 178 + r * .55, r * .2, '#e7d27a', ' opacity=".9"')) + '</g>';
      }
      return out + '<g class="gc-seg gc-shead" style="animation-delay:-' + (n * .2).toFixed(2) + 's">' +
        G('gd-head', E(162, 172, 22, 14, '#2c3a2a', R(-6, 162, 172)) + S('M146 170q14-6 30-2', '#f0a23a', 4) + eye1(170, 166, 4.5, '#e7c25a') +
          G('gc-tongue', S('M183 176h14l5-5M197 176l5 5', '#d62f2f', 2.5))) + '</g>';
    } },
    58639: { k: 'gc-swim', a: function () {   // Brook Stickleback, with its back spines
      return G('gd-tail', P('M44 118l-30-22v46Z', '#5f6e2c')) +
        P('M40 118q50-46 112-14q14 8 14 22q0 20-62 26q-40 2-64-34Z', '#7b8a3a') + P('M48 126q50 22 110 2-12 20-60 22-34-2-50-24Z', '#b9c07a') +
        [62, 78, 94, 108, 120].map(function (x, i) { return P('M' + x + ' ' + (102 - i % 2 * 2) + 'l4-14 4 14Z', '#4a5622'); }).join('') +
        [[72, 116], [92, 110], [110, 120], [84, 128], [124, 112]].map(function (d) { return C(d[0], d[1], 3, '#dfe3aa'); }).join('') +
        S('M96 134q10 14 24 8', '#6b7a30', 3) + C(140, 112, 9, '#fff') + eye1(141, 112, 5) + S('M158 124q4 3 8 0', '#3a3a1a', 2.5) +
        G('gc-bubble', C(176, 96, 5, 'none', ' stroke="#bfe3f2" stroke-width="2.5"')) + G('gc-bubble', C(184, 82, 3.5, 'none', ' stroke="#bfe3f2" stroke-width="2"')) +
        G('gc-bubble', C(172, 70, 4, 'none', ' stroke="#bfe3f2" stroke-width="2"'));
    } },

    // ======================================================== insects and a mite
    51702: { k: 'gc-crawl', a: function () {   // Seven-spotted Lady Beetle
      return S('M62 108l-24-10M58 138l-28 2M64 166l-24 16M138 108l24-10M142 138l28 2M136 166l24 16', '#1d1d1f', 5) +
        C(100, 132, 52, '#d8261e') + S('M100 84v100', '#1d1d1f', 3) +
        [[100, 92, 10], [74, 112, 9], [126, 112, 9], [68, 144, 9], [132, 144, 9], [84, 168, 9], [116, 168, 9]].map(function (d) { return C(d[0], d[1], d[2], '#1d1d1f'); }).join('') +
        E(80, 106, 10, 6, '#fff', ' opacity=".35"') +
        E(100, 76, 30, 14, '#1d1d1f') + E(84, 74, 8, 6, '#fff') + E(116, 74, 8, 6, '#fff') +
        E(100, 60, 18, 10, '#1d1d1f') + eyes(92, 108, 58, 5.5) +
        G('gc-ant', S('M92 52q-8-16-18-20M108 52q8-16 18-20', '#1d1d1f', 3));
    } },
    56832: { k: 'gc-flap', a: function () {   // Mourning Cloak
      return butterfly({ col: '#4a2a2a', edge: '#f0dc8c', edgeW: 8,
        fore: 'M96 104C72 54 30 44 20 66c-6 20 18 40 76 46Z', hind: 'M96 120c-40 0-64 18-58 44 8 22 40 14 58-32Z',
        marks: [[34, 74], [46, 92], [62, 104], [52, 150], [68, 140]].map(function (d) { return C(d[0], d[1], 3.5, '#6b9be0'); }).join('') });
    } },
    58606: { k: 'gc-flap', a: function () {   // Common Wood-Nymph
      return butterfly({ col: '#7a5c3e', edge: '#5e4630', edgeW: 3,
        fore: 'M96 104C72 54 30 44 20 66c-6 20 18 40 76 46Z', hind: 'M96 120c-40 0-64 18-58 44 8 22 40 14 58-32Z',
        marks: E(46, 76, 15, 11, '#e8c95a') + C(46, 76, 6.5, '#1d1d1f') + C(47.5, 74.5, 2, '#fff') + C(60, 150, 4.5, '#1d1d1f') + C(61, 149, 1.5, '#fff') });
    } },
    58580: { k: 'gc-flap', a: function () {   // Gray Comma: ragged orange wings
      return butterfly({ col: '#d0782a', edge: '#7a3e14', edgeW: 3,
        fore: 'M96 104C72 56 36 40 22 58l6 6-8 6 6 8-4 10c10 16 34 26 74 28Z', hind: 'M96 120c-36-2-60 12-60 30l6 4-4 8 8 4c10 16 32 10 50-26Z',
        marks: [[56, 70, 6], [70, 86, 5], [44, 88, 4], [66, 136, 4.5]].map(function (d) { return C(d[0], d[1], d[2], '#3a2414'); }).join('') + S('M28 62l20 6', '#3a2414', 5) });
    } },
    984193: { k: 'gc-crawl', a: function () {   // Red-blue Checkered Beetle
      return S('M80 96l-22-10M80 126l-26 2M80 154l-22 14M120 96l22-10M120 126l26 2M120 154l22 14', '#24357a', 4) +
        P('M78 88h44v86q-22 26-44 0Z', '#d8342a') + P('M78 110h44v13H78Z', '#24357a') + P('M78 142h44v13H78Z', '#24357a') +
        P('M84 166h32q-16 16-32 0Z', '#24357a') + S('M100 88v94', '#5a1a14', 2) + E(100, 76, 18, 14, '#24357a') + E(100, 58, 14, 10, '#24357a') +
        eyes(93, 107, 56, 5) + S('M86 92l-3-5M94 100l-3-5M106 96l3-5M114 104l3-5', '#f3d9c8', 1.5) +
        G('gc-ant', S('M94 50q-6-14-12-22M106 50q6-14 12-22', '#24357a', 3) + C(82, 28, 4, '#24357a') + C(118, 28, 4, '#24357a'));
    } },
    203866: { k: 'gc-sway', a: function () {   // Willow Pinecone Gall Midge: its pinecone-shaped gall on a willow tip, and the tiny midge
      return S('M40 212q30-60 60-110', '#8a6a3a', 8) + leaf(62, 168, -50, '#7aa65a', 1.6) + leaf(80, 140, 40, '#7aa65a', 1.5) +
        P('M100 56q-30 12-30 46q0 30 30 40q30-10 30-40q0-34-30-46Z', '#9a8d4c') +
        S('M78 82q22 10 44 0M74 100q26 10 52 0M76 118q24 10 48 0M84 132q16 6 32 0', '#5e5a2a', 3) + P('M100 56l-6-14 6 4 6-4Z', '#7aa65a') +
        face(100, 96, 8, '#3a3412') +
        G('gc-midge', E(160, 50, 7, 3.5, '#5a4a3a') + E(156, 45, 7, 3, '#e6eef3', ' opacity=".85"') + E(165, 45, 7, 3, '#e6eef3', ' opacity=".85"') + C(167, 50, 2.5, '#5a4a3a'));
    } },
    542186: { k: 'gc-sway', a: function (season) {   // Ash Bead Gall Mite: bead galls on an ash leaf
      var g = season === 'fall' ? '#c0503a' : '#a9c04a';
      return S('M100 214V40', '#6b8a3a', 5) +
        [[70, 70, -60], [130, 70, 60], [66, 110, -70], [134, 110, 70], [70, 150, -60], [130, 150, 60], [100, 40, 0]].map(function (l) { return leaf(l[0], l[1], l[2], '#5e9a44', 2.2); }).join('') +
        G('gd-berries', [[62, 66], [72, 74], [138, 64], [128, 112], [140, 104], [62, 154], [136, 148], [72, 108]].map(function (d) { return C(d[0], d[1], 5, g); }).join('')) +
        C(100, 112, 26, g) + face(100, 108, 7.5, '#2f3a12');
    } },

    // ======================================================== fungi, lichen, slime mould
    1558279: { k: 'gc-hop', a: function () {   // White Dapperling
      return P('M90 212c2-40 4-70 4-92h12c0 22 2 52 4 92Z', '#f6f2ea', ' stroke="#e2dbcd" stroke-width="2"') +
        P('M84 148q16 9 32 0l-2 7q-14 7-28 0Z', '#e8e2d6') +
        P('M52 124c0-52 32-82 48-82s48 30 48 82q-48 12-96 0Z', '#fbf8f2', ' stroke="#e2dbcd" stroke-width="2"') +
        S('M74 72l4 2M120 66l4-2M100 52v4M88 88l4 2M114 86l4-2', '#d9cfbd', 3) + face(100, 98, 9, '#5a4a3a');
    } },
    118240: { k: 'gc-hop', a: function () {   // Fairy ring marasmius: a ring of little mushrooms
      function shroom(x, s) {
        return G('gc-shroom', P('M' + (x - 3 * s) + ' 206c1-20 2-34 2-44h' + (2 * s) + 'c0 10 1 24 2 44Z', '#e9dcc2') +
          P('M' + (x - 18 * s) + ' ' + (170 - 4 * s) + 'c0-' + (16 * s) + ' ' + (10 * s) + '-' + (26 * s) + ' ' + (18 * s) + '-' + (26 * s) + 's' + (18 * s) + ' ' + (10 * s) + ' ' + (18 * s) + ' ' + (26 * s) + 'q-' + (18 * s) + ' ' + (6 * s) + '-' + (36 * s) + ' 0Z', '#d9b98a') +
          C(x, 140 - 4 * s, 4 * s, '#c79d64'));
      }
      return S('M8 208q92-26 184 0', '#4f8a3a', 9) + shroom(46, 1) + shroom(150, 1.1) +
        G('gc-shroom', P('M94 210c2-40 4-62 4-76h8c0 14 2 36 4 76Z', '#e9dcc2') + P('M60 140c0-34 22-56 40-56s40 22 40 56q-40 10-80 0Z', '#d9b98a') +
          C(100, 86, 8, '#c79d64') + face(100, 116, 8, '#5a3e1e'));
    } },
    344442: { k: 'gc-breathe', a: function () {   // Hooded Sunburst Lichen on a twig
      function ros(x, y, s) {
        return G('gd-berries', [0, 60, 120, 180, 240, 300].map(function (a) { return E(x, y - 9 * s, 6 * s, 9 * s, '#f2a72a', R(a, x, y)); }).join('') +
          C(x, y, 7 * s, '#e8891c') + C(x - 3 * s, y - 2 * s, 2.5 * s, '#c0561a') + C(x + 3 * s, y + 2 * s, 2.5 * s, '#c0561a'));
      }
      return S('M4 176q80-36 196-20', '#7a6a5a', 24) + S('M30 164l10-4M120 150l12 2M168 158l10 0', '#5e5044', 3) + S('M130 152l30-56', '#7a6a5a', 10) +
        ros(30, 160, 1) + ros(160, 150, 1.1) + ros(156, 100, .9) +
        G('gc-bush', [0, 45, 90, 135, 180, 225, 270, 315].map(function (a) { return E(94, 112, 14, 30, '#f2a72a', R(a, 94, 140)); }).join('') + C(94, 140, 30, '#f5b440')) +
        face(94, 136, 8, '#7a3a0a');
    } },
    48473: { k: 'gc-breathe', a: function () {   // Artist's bracket: a shelf on a trunk, with a drawing on its white underside
      return '<rect x="0" y="0" width="46" height="220" fill="#7b5a3c"/>' + S('M12 20v50M30 100v60M14 170v40', '#5e4329', 3) +
        P('M40 92q86-26 150 12 8 14-4 20-56 6-146 2Z', '#7a5636') + S('M56 100q60-16 118 4M60 112q56-10 108 6', '#9a7452', 3) +
        P('M40 124q76 8 146 2-18 30-146 18Z', '#f5efe3') + eyes(90, 116, 132, 6.5) + smile(103, 140, 6, '#6b4a2e') +
        G('gc-draw', S('M142 132q8-8 16 0t16 0', '#6b4a2e', 2.5));
    } },
    1504198: { k: 'gc-wobble', a: function () {   // Dog Sick Slime Mould: a yellow-white foamy blob
      return S('M10 210q90-12 180 0', '#5f8a3a', 8) +
        P('M28 206c-8-30 18-44 28-58 8-26 42-32 58-14 22-12 52 0 54 26 22 8 32 30 20 46Z', '#efe0a0') +
        [[56, 170, 9], [140, 176, 8], [100, 190, 7], [70, 194, 6], [152, 196, 5], [120, 150, 6]].map(function (d) { return C(d[0], d[1], d[2], '#fbf4cf'); }).join('') +
        [[44, 186], [160, 182], [88, 144]].map(function (d) { return C(d[0], d[1], 4, '#d9c27a'); }).join('') + face(100, 166, 10, '#6b5a1a');
    } },

    // ======================================================== trees
    54840: { k: 'gc-sway gc-quake', a: function (season) {   // Quaking aspen: white bark, round leaves that tremble
      var col = { spring: '#9ccf6a', summer: '#6fae4a', fall: '#f2c230', winter: '' }[season];
      var crown = col ? [[100, 40], [70, 52], [130, 52], [52, 78], [148, 78], [84, 70], [116, 70], [100, 92], [64, 100], [136, 100], [86, 30], [114, 30], [44, 108], [156, 108], [100, 64]]
        .map(function (p) { return G('gd-lf', E(p[0], p[1], 11, 10, col)); }).join('') : S('M100 117 66 67M100 103l36-44M100 87V37', '#fff', 4);
      return S('M100 120 66 70M100 106l36-44M100 90V40', '#d8dad2', 6) +
        P('M84 214V110h32v104Z', '#eef0ea') + S('M90 124l8 5M104 176l8-4M88 198l8 3M108 128l6 4', '#2a2a2a', 3) + crown + trunkFace(156);
    } },
    54838: { k: 'gc-sway', a: function (season) {   // Balsam poplar: sticky amber buds in winter
      var col = { spring: '#7fb75a', summer: '#3f7a3c', fall: '#e0b52a', winter: '' }[season];
      var crown = col ? [[100, 36, 0], [72, 50, -30], [128, 50, 30], [54, 80, -50], [146, 80, 50], [84, 70, -10], [116, 70, 10], [64, 106, -60], [136, 106, 60], [100, 90, 0], [88, 28, -20], [112, 28, 20]]
        .map(function (p) { return leaf(p[0], p[1], p[2], col, 1.9); }).join('')
        : G('gd-berries', [[66, 66], [134, 64], [100, 40], [80, 92], [120, 92]].map(function (d) { return E(d[0], d[1], 4, 7, '#c58a2a'); }).join('')) + S('M100 117 66 63M100 103l36-46M100 87V33', '#fff', 4);
      return S('M100 120 66 66M100 106l36-46M100 90V36', '#7f7a6c', 6) + P('M82 214V108h36v106Z', '#8f8a7c') + S('M92 120v30M108 140v40M96 176v30', '#6b6658', 3) + crown + trunkFace(156);
    } },
    52119: { k: 'gc-sway', a: function (season) {   // Eastern Cottonwood: big triangle leaves and floating cotton
      var col = { spring: '#8cc060', summer: '#5f9a3e', fall: '#e6bf2e', winter: '' }[season];
      var tri = function (x, y, a) { return G('gd-lf', P('M0 -14L13 9H-13Z', col, ' transform="translate(' + x + ' ' + y + ') rotate(' + a + ') scale(1.5)"')); };
      var crown = col ? [[100, 34, 0], [70, 50, -20], [130, 50, 20], [50, 80, -30], [150, 80, 30], [84, 72, -10], [116, 72, 10], [62, 106, -20], [138, 106, 20], [100, 94, 0]].map(function (p) { return tri(p[0], p[1], p[2]); }).join('')
        : S('M100 119 62 65M100 105l38-46M100 89V33', '#fff', 4);
      var fluff = season === 'spring' || season === 'summer' ? [[150, 140], [40, 130], [160, 96]].map(function (d) { return G('gc-fluff', C(d[0], d[1], 6, '#fff') + C(d[0] + 4, d[1] - 3, 4, '#fff')); }).join('') : '';
      return S('M100 122 62 68M100 108l38-46M100 92V36', '#6d604f', 7) + P('M80 214V108h40v106Z', '#7d6e5c') + S('M88 116v80M100 112v96M112 118v86', '#5f5344', 3) + crown + fluff + trunkFace(156);
    } },
    119092: { k: 'gc-sway', a: function (season) { return spruce('#5f879d', '#6f97ad', '#a07a4a', season); } },   // Blue spruce
    117326: { k: 'gc-sway', a: function (season) { return spruce('#33603f', '#3f6e4a', '#8a6a3a', season); } },   // White spruce
    58722: { k: 'gc-sway', a: function (season) {   // Scots pine: orange upper bark, a flat-topped crown
      var clump = function (x, y, rx) { return E(x, y, rx, 16, '#3e6e3a') + E(x, y - 6, rx * .7, 10, '#4f8048') + (season === 'winter' ? snow('M' + (x - rx * .7) + ' ' + (y - 12) + 'h' + (rx * 1.4)) : ''); };
      return P('M90 214V100h20v114Z', '#7b5a3c') + P('M92 100V54h16v46Z', '#d27a3a') + S('M100 90 60 70M100 76l42-20M100 64 70 44', '#d27a3a', 6) +
        clump(56, 66, 30) + clump(144, 54, 30) + clump(74, 40, 26) + clump(118, 34, 30) + clump(100, 60, 22) +
        G('gd-berries', E(58, 84, 4, 7, '#8a6a3a') + E(144, 72, 4, 7, '#8a6a3a')) + trunkFace(150);
    } },

    // ======================================================== shrubs
    169448: { k: 'gc-sway', a: function (season) {   // Western Snowberry: white berries into winter
      return bush({ leaf: '#6f9a5a', fall: '#c9a640', dark: '#567f45', extra: function (s) {
        return s === 'spring' ? G('gd-berries', [[52, 84], [136, 84], [60, 148], [128, 150]].map(function (d) { return C(d[0], d[1], 5, '#f2b8c6') + C(d[0] + 9, d[1] + 4, 4.5, '#f2b8c6'); }).join(''))
          : G('gd-berries', berries(52, 82, '#f6f8f4', '#cfd8d0') + berries(136, 84, '#f6f8f4', '#cfd8d0') + berries(58, 148, '#f6f8f4', '#cfd8d0') + berries(128, 150, '#f6f8f4', '#cfd8d0'));
      } }, season);
    } },
    79071: { k: 'gc-sway', a: function (season) {   // Silver buffaloberry: silvery leaves, red berries
      return bush({ leaf: '#b9c7bf', fall: '#c9c49a', dark: '#9fb0a6', stem: '#7a6a5a', extra: function (s) {
        return (s === 'summer' || s === 'fall' || s === 'winter') ? G('gd-berries', berries(52, 82, '#d4382a') + berries(136, 84, '#d4382a') + berries(58, 148, '#c42e22') + berries(128, 150, '#d4382a'))
          : G('gd-berries', [[52, 84], [136, 84], [60, 148], [128, 150]].map(function (d) { return C(d[0], d[1], 3.5, '#e8c84a') + C(d[0] + 7, d[1] + 3, 3, '#e8c84a'); }).join(''));
      } }, season) + S('M70 190l-8-4M128 186l8-4', '#7a6a5a', 3);
    } },
    53387: { k: 'gc-sway', a: function (season) {   // Red osier dogwood: bright red stems, white berries
      return bush({ leaf: '#5b9650', fall: '#a8323f', dark: '#4a7f42', stem: '#c0302c', mouth: '#24341f', extra: function (s) {
        if (s === 'spring') return G('gd-berries', [[52, 82], [136, 84], [60, 148], [128, 150]].map(function (d) { return E(d[0] + 5, d[1] + 5, 13, 7, '#f7f5ee'); }).join(''));
        return s === 'winter' ? '' : G('gd-berries', berries(52, 82, '#f1f2ec', '#c9d2cb') + berries(136, 84, '#f1f2ec', '#c9d2cb') + berries(58, 148, '#f1f2ec', '#c9d2cb') + berries(128, 150, '#f1f2ec', '#c9d2cb'));
      } }, season);
    } },
    159827: { k: 'gc-sway', a: function (season) {   // Siberian peashrub (caragana): yellow pea flowers, then pods
      return bush({ leaf: '#7fae5a', fall: '#c7b04a', dark: '#6a9a48', extra: function (s) {
        if (s === 'spring') return G('gd-berries', [[50, 84], [136, 82], [60, 148], [130, 150], [96, 58]].map(function (d) { return P('M' + d[0] + ' ' + d[1] + 'q8-10 14 0-6 8-14 0Z', '#f5c518') + P('M' + (d[0] + 8) + ' ' + (d[1] + 10) + 'q8-10 14 0-6 8-14 0Z', '#f5c518'); }).join(''));
        return s === 'winter' ? '' : G('gd-berries', [[46, 86, -20], [140, 84, 20], [58, 150, -30], [132, 152, 30]].map(function (d) { return E(d[0], d[1], 4, 14, '#9a7a44', R(d[2], d[0], d[1])); }).join(''));
      } }, season);
    } },

    // ======================================================== grasses, flowers and weeds
    75903: { k: 'gc-sway', a: function () {   // Smooth Brome
      var heads = [[60, 40, -10], [100, 26, 0], [142, 40, 10]].map(function (h) {
        return G('gd-lf', S('M' + h[0] + ' ' + (h[1] + 120) + 'Q' + h[0] + ' ' + (h[1] + 40) + ' ' + (h[0] + h[2]) + ' ' + h[1], '#7a9a3a', 3) +
          [0, 1, 2, 3].map(function (i) { return E(h[0] + h[2] + (i % 2 ? 9 : -9), h[1] + 10 + i * 12, 4, 9, '#b9a35a', R(i % 2 ? 30 : -30, h[0] + h[2], h[1] + 10 + i * 12)); }).join(''));
      }).join('');
      return heads + [-60, -35, -12, 12, 35, 60].map(function (a) { return S('M100 200q' + (a * .4) + ' -50 ' + a + ' -80', '#6f9e44', 6); }).join('') +
        E(100, 196, 44, 22, '#6f9e44') + face(100, 190, 8, '#1e3a14');
    } },
    60132: { k: 'gc-sway', a: function (season) {   // Creeping thistle: purple heads, white fluff in fall
      function head(x, y, s) {
        var top = season === 'fall' || season === 'winter'
          ? C(x, y - 18 * s, 16 * s, '#f4f1ea') + S('M' + x + ' ' + (y - 4 * s) + 'v-30', '#e1dccf', 1.5)
          : [-40, -20, 0, 20, 40].map(function (a) { return S('M' + x + ' ' + (y - 6 * s) + 'l0 -' + (20 * s), '#a55ab8', 5 * s, R(a, x, y - 6 * s)); }).join('');
        return top + E(x, y, 12 * s, 14 * s, '#7a9a4a') + S('M' + (x - 9 * s) + ' ' + (y - 2 * s) + 'l18 0M' + (x - 8 * s) + ' ' + (y + 6 * s) + 'l16 0', '#5f7f3a', 2);
      }
      return S('M100 214V94M100 160 60 120M100 140l40-36', '#5f8a3a', 6) +
        P('M100 190l-36-8 8-6-14-6 10-4-12-8 18 2 26 18Z', '#6f9a4a') + P('M100 176l36-10-8-6 14-6-10-4 12-8-18 2-26 18Z', '#6f9a4a') +
        G('gd-lf', head(60, 120, .9)) + G('gd-lf', head(140, 104, .9)) + head(100, 86, 1.25) + face(100, 88, 6, '#2f3a12');
    } },
    47602: { k: 'gc-sway', a: function () {   // Common dandelion: a flower, and a seed head blowing away
      var petals = '';
      for (var i = 0; i < 16; i++) petals += E(112, 42, 6, 16, i % 2 ? '#f7c91c' : '#f5b812', R(i * 22.5, 112, 70));
      var puff = '';
      for (var j = 0; j < 12; j++) puff += S('M48 96l0 -20', '#e8e8e8', 1.5, R(j * 30, 48, 96)) + C(48, 76, 3, '#fff', R(j * 30, 48, 96));
      return P('M100 214c-30-6-60-2-80 4 20-14 40-12 50-16-14-8-24-6-40-14 20-2 40 4 52 12Z', '#5f9a3e') + P('M100 214c30-6 60-2 80 4-20-14-40-12-50-16 14-8 24-6 40-14-20-2-40 4-52 12Z', '#5f9a3e') +
        S('M100 212q4-70 12-120', '#7aa84a', 5) + S('M100 212q-20-60-52-112', '#7aa84a', 4) + puff + C(48, 96, 4, '#a7a07a') +
        G('gc-fluff', S('M150 120v-10', '#e8e8e8', 1.5) + C(150, 108, 3, '#fff')) + G('gc-fluff', S('M30 130v-10', '#e8e8e8', 1.5) + C(30, 118, 3, '#fff')) +
        G('gc-fluff', S('M70 60v-10', '#e8e8e8', 1.5) + C(70, 48, 3, '#fff')) +
        G('gc-petals', petals) + C(112, 70, 20, '#f2b10c') + face(112, 68, 6.5, '#7a4a0a');
    } },
    77399: { k: 'gc-sway', a: function () {   // Hairy False Goldenaster: small yellow daisies over hairy grey-green leaves
      return S('M100 214V110M100 170 56 120M100 150l46-46M100 186 70 160M100 180l34-26', '#8fa07a', 5) +
        [[70, 180, -40], [130, 176, 40], [64, 150, -60], [136, 140, 60], [84, 130, -20], [118, 124, 20]].map(function (l) { return leaf(l[0], l[1], l[2], '#a3b08e', 1.3); }).join('') +
        G('gd-lf', daisy(56, 116, 14, '#f3c623', '#d9961c', 12)) + G('gd-lf', daisy(146, 100, 14, '#f3c623', '#d9961c', 12)) +
        daisy(100, 92, 26, '#f3c623', '#d9961c', 14) + face(100, 92, 5.5, '#5a3a0a');
    } },
    130378: { k: 'gc-sway', a: function () {   // Missouri goldenrod: arching plumes of tiny yellow flowers
      var dots = '';
      [[60, 70, 1], [140, 64, -1], [100, 40, 0]].forEach(function (b) {
        for (var i = 0; i < 9; i++) dots += C(b[0] + b[2] * i * 4 + (i % 2 ? 4 : -4), b[1] + i * 7 - 6, 4.2, i % 3 ? '#f2c21c' : '#f7d64a');
      });
      return S('M100 214V60M100 120 64 70M100 110l38-48', '#6f8f3a', 5) +
        [[84, 170, -50], [116, 160, 50], [80, 140, -50], [120, 130, 50]].map(function (l) { return leaf(l[0], l[1], l[2], '#6f9e44', 1.5); }).join('') +
        G('gd-berries', dots) + E(100, 96, 26, 20, '#f2c21c') + face(100, 96, 6.5, '#6b4a0a');
    } }
  };
})();
