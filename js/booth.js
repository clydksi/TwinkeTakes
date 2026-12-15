/*
 * TwinkleTakes
 * Home (pick a frame) → Menu (take or upload) → Studio (2 photos) → Result (download).
 * Everything happens on the visitor's device: no photo is uploaded or stored.
 */
(function () {
  'use strict';

  /* PLACEHOLDER: the small line printed on every strip */
  var CONFIG = {
    credit: 'TwinkleTakes · ' + new Date().toLocaleDateString('en', { month: 'short', year: 'numeric' }),
    fileName: 'twinkletakes'
  };

  var W = 1080, H = 1350;
  var INK = '#3b4a52';
  var HAND = '"Gaegu", "Comic Sans MS", cursive';
  // Photo layouts. All share the same 1080×1350 strip, so every frame works with every layout.
  var LAYOUTS = {
    one: { slots: [{ x: 80, y: 150, w: 920, h: 1080 }] },
    two: { slots: [{ x: 80, y: 150, w: 920, h: 520 }, { x: 80, y: 710, w: 920, h: 520 }] },
    three: { slots: [{ x: 80, y: 150, w: 920, h: 336 }, { x: 80, y: 522, w: 920, h: 336 }, { x: 80, y: 894, w: 920, h: 336 }] },
    four: { slots: [
      { x: 80, y: 150, w: 440, h: 520 }, { x: 560, y: 150, w: 440, h: 520 },
      { x: 80, y: 710, w: 440, h: 520 }, { x: 560, y: 710, w: 440, h: 520 }
    ] },
    // two tall photos side by side
    duo: { slots: [{ x: 80, y: 150, w: 440, h: 1080 }, { x: 560, y: 150, w: 440, h: 1080 }] },
    // one big photo on top, two small below
    feature: { slots: [
      { x: 80, y: 150, w: 920, h: 620 },
      { x: 80, y: 810, w: 440, h: 420 }, { x: 560, y: 810, w: 440, h: 420 }
    ] },
    // one tall photo on the left, two stacked on the right
    side: { slots: [
      { x: 80, y: 150, w: 500, h: 1080 },
      { x: 620, y: 150, w: 380, h: 520 }, { x: 620, y: 710, w: 380, h: 520 }
    ] },
    // a 2 × 3 grid
    six: { slots: [
      { x: 80, y: 150, w: 440, h: 336 }, { x: 560, y: 150, w: 440, h: 336 },
      { x: 80, y: 522, w: 440, h: 336 }, { x: 560, y: 522, w: 440, h: 336 },
      { x: 80, y: 894, w: 440, h: 336 }, { x: 560, y: 894, w: 440, h: 336 }
    ] }
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ================= drawing helpers (hand-drawn look) ================= */

  function rng(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Points along a polygon's edges, so corners stay crisp after smoothing.
  function polyPts(vs, step) {
    step = step || 30;
    var pts = [];
    for (var i = 0; i < vs.length; i++) {
      var a = vs[i], b = vs[(i + 1) % vs.length];
      var n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (var k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    return pts;
  }

  function linePts(vs, step) {
    var pts = polyPts(vs, step);
    pts.length -= Math.max(1, Math.round(Math.hypot(vs[0][0] - vs[vs.length - 1][0], vs[0][1] - vs[vs.length - 1][1]) / (step || 30)));
    pts.push(vs[vs.length - 1]);
    return pts;
  }

  function rrPts(x, y, w, h, r, step) {
    step = step || 36;
    var pts = [];
    function edge(x1, y1, x2, y2) {
      var n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
      for (var i = 0; i < n; i++) pts.push([x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n]);
    }
    function arc(cx, cy, a0) {
      for (var i = 0; i < 4; i++) {
        var a = a0 + i * Math.PI / 8;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
    edge(x + r, y, x + w - r, y); arc(x + w - r, y + r, -Math.PI / 2);
    edge(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0);
    edge(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, Math.PI / 2);
    edge(x, y + h - r, x, y + r); arc(x + r, y + r, Math.PI);
    return pts;
  }

  function ellPts(cx, cy, rx, ry, n) {
    n = n || Math.max(10, Math.round((rx + ry) / 7));
    var p = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2;
      p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    return p;
  }

  function domePts(cx, by, rx, ry) {
    var p = [];
    for (var k = 0; k <= 14; k++) {
      var a = Math.PI + Math.PI * k / 14;
      p.push([cx + Math.cos(a) * rx, by + Math.sin(a) * ry]);
    }
    return p;
  }

  function leafPts(cx, cy, len, wid, ang) {
    var p = [], k, t;
    for (k = 0; k <= 12; k++) { t = k / 12; p.push([t * len - len / 2, Math.sin(Math.PI * t) * wid * (1 + 0.3 * Math.sin(t * Math.PI * 4))]); }
    for (k = 11; k > 0; k--) { t = k / 12; p.push([t * len - len / 2, -Math.sin(Math.PI * t) * wid * (1 + 0.3 * Math.sin(t * Math.PI * 4))]); }
    var c = Math.cos(ang), s = Math.sin(ang);
    return p.map(function (q) { return [cx + q[0] * c - q[1] * s, cy + q[0] * s + q[1] * c]; });
  }

  function wob(pts, rnd, amp) {
    return pts.map(function (p) { return [p[0] + (rnd() - 0.5) * amp, p[1] + (rnd() - 0.5) * amp]; });
  }

  function trace(ctx, pts, closed) {
    var n = pts.length, i;
    ctx.beginPath();
    if (!closed) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (i = 1; i < n - 1; i++) {
        ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
      }
      ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
      return;
    }
    ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    ctx.closePath();
  }

  // Fill once, then two loose pencil passes for the outline.
  function sketch(ctx, pts, o) {
    var rnd = o.rnd, amp = o.amp == null ? 3 : o.amp, closed = o.closed !== false, lw = o.lw || 4;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (o.fill) {
      trace(ctx, wob(pts, rnd, amp * 0.4), closed);
      ctx.fillStyle = o.fill;
      ctx.fill();
    }
    if (o.stroke !== false) {
      ctx.strokeStyle = o.stroke || INK;
      ctx.lineWidth = lw;
      trace(ctx, wob(pts, rnd, amp), closed);
      ctx.stroke();
      ctx.globalAlpha *= 0.45;
      ctx.lineWidth = lw * 0.6;
      trace(ctx, wob(pts, rnd, amp * 1.4), closed);
      ctx.stroke();
    }
    ctx.restore();
  }

  function dot(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function rrPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  var grainSrc = null;
  function grain(ctx) {
    if (!grainSrc) {
      grainSrc = document.createElement('canvas');
      grainSrc.width = grainSrc.height = 160;
      var g = grainSrc.getContext('2d');
      var d = g.createImageData(160, 160);
      var r = rng(99);
      for (var i = 0; i < d.data.length; i += 4) {
        var v = r() > 0.5 ? 255 : 30;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
        d.data[i + 3] = r() < 0.55 ? 0 : 26;
      }
      g.putImageData(d, 0, 0);
    }
    ctx.save();
    ctx.fillStyle = ctx.createPattern(grainSrc, 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function flakes(ctx, t, color, count, seed) {
    var r = rng(seed);
    ctx.save();
    ctx.fillStyle = color;
    for (var k = 0; k < count; k++) {
      var x0 = r() * W, y0 = r() * H, sp = 22 + r() * 40, sz = 3 + r() * 6, ph = r() * 6.28;
      var y = ((y0 + t * sp) % (H + 20)) - 10;
      var x = x0 + Math.sin(t * 0.6 + ph) * 18;
      ctx.globalAlpha = 0.5 + (sz / 9) * 0.45;
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Snow / icing sitting on top of a slot, with a few drips.
  function capPts(r, rnd, rise, dripEvery, dripLen) {
    var top = [], bot = [], x, i = 0;
    for (x = r.x - 30; x <= r.x + r.w + 30; x += 28) top.push([x, r.y - rise + Math.sin(x / 37) * 6 - rnd() * 6]);
    for (x = r.x + r.w + 30; x >= r.x - 30; x -= 28, i++) bot.push([x, r.y - 6 + (i % dripEvery === 2 ? dripLen : 0)]);
    return top.concat(bot);
  }

  function driftPts(r, rnd, h) {
    var p = [], x, base = r.y + r.h;
    for (x = r.x - 20; x <= r.x + r.w + 20; x += 30) p.push([x, base - h + Math.sin(x / 70) * 10 + Math.sin(x / 23) * 3 - rnd() * 4]);
    p.push([r.x + r.w + 20, base + 18], [r.x - 20, base + 18]);
    return p;
  }

  function mascot(ctx, cx, cy, r, rnd) {
    sketch(ctx, ellPts(cx, cy, r, r * 0.94), { fill: '#ffffff', rnd: rnd, lw: 4 });
    var hb = cy - r * 0.42;
    sketch(ctx, polyPts([[cx - r * 0.92, hb], [cx - r * 0.45, hb - r * 0.78], [cx, hb - r * 1.02], [cx + r * 0.45, hb - r * 0.78], [cx + r * 0.92, hb]], 18), { fill: '#c8423a', rnd: rnd, lw: 4 });
    sketch(ctx, rrPts(cx - r * 1.02, hb - r * 0.14, r * 2.04, r * 0.32, r * 0.15, 20), { fill: '#ffffff', rnd: rnd, lw: 4 });
    sketch(ctx, ellPts(cx, hb - r * 1.06, r * 0.2, r * 0.2, 10), { fill: '#ffffff', rnd: rnd, lw: 3.5 });
    dot(ctx, cx - r * 0.33, cy + r * 0.1, r * 0.075, INK);
    dot(ctx, cx + r * 0.33, cy + r * 0.1, r * 0.075, INK);
    ctx.fillStyle = '#f4a7a7';
    ctx.beginPath(); ctx.ellipse(cx - r * 0.55, cy + r * 0.32, r * 0.15, r * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.55, cy + r * 0.32, r * 0.15, r * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    sketch(ctx, polyPts([[cx - r * 0.04, cy + r * 0.2], [cx + r * 0.34, cy + r * 0.3], [cx - r * 0.02, cy + r * 0.38]], 8), { fill: '#f08a3c', rnd: rnd, lw: 3, amp: 1.5 });
  }

  function holly(ctx, x, y, s, rnd) {
    sketch(ctx, leafPts(x - 24 * s, y, 62 * s, 15 * s, -0.4), { fill: '#2f7a55', rnd: rnd, lw: 3.5 });
    sketch(ctx, leafPts(x + 24 * s, y, 62 * s, 15 * s, 0.4), { fill: '#3b8c62', rnd: rnd, lw: 3.5 });
    [[-9, -12], [9, -12], [0, -2]].forEach(function (b) {
      sketch(ctx, ellPts(x + b[0] * s, y + b[1] * s, 10 * s, 10 * s, 9), { fill: '#d6453c', rnd: rnd, lw: 3 });
    });
  }

  function gift(ctx, x, y, w, h, color, ribbon, rnd) {
    sketch(ctx, polyPts([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 24), { fill: color, rnd: rnd, lw: 4 });
    sketch(ctx, linePts([[x + w / 2, y], [x + w / 2, y + h]], 20), { stroke: ribbon, lw: 9, rnd: rnd, closed: false, amp: 2 });
    sketch(ctx, ellPts(x + w / 2 - 14, y - 8, 15, 9, 10), { fill: ribbon, rnd: rnd, lw: 3 });
    sketch(ctx, ellPts(x + w / 2 + 14, y - 8, 15, 9, 10), { fill: ribbon, rnd: rnd, lw: 3 });
  }

  function peppermint(ctx, x, y, r, rnd) {
    dot(ctx, x, y, r, '#ffffff');
    ctx.fillStyle = '#d6453c';
    for (var k = 0; k < 6; k++) {
      var a = k * Math.PI / 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r * 0.92, a, a + Math.PI / 6); ctx.closePath(); ctx.fill();
    }
    sketch(ctx, ellPts(x, y, r, r, 14), { rnd: rnd, lw: 3.5 });
  }

  // A doodled visitor for the home preview.
  function sample(ctx, r, i, rnd, th) {
    ctx.fillStyle = th.empty;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    var s = Math.min(r.h / 520, r.w / 440), cx = r.x + r.w * (i ? 0.6 : 0.42), hy = r.y + r.h - 234 * s; // sit the face on its body, even in tall slots
    sketch(ctx, domePts(cx, r.y + r.h + 12, 200 * s, 150 * s), { fill: i ? '#2f7a55' : '#c8423a', rnd: rnd, lw: 5 });
    if (i === 1) {
      [-1, 1].forEach(function (d) {
        sketch(ctx, linePts([[cx + d * 55 * s, hy - 90 * s], [cx + d * 105 * s, hy - 200 * s]], 20), { stroke: '#8b5a2b', lw: 14 * s, rnd: rnd, closed: false });
        sketch(ctx, linePts([[cx + d * 88 * s, hy - 160 * s], [cx + d * 140 * s, hy - 178 * s]], 20), { stroke: '#8b5a2b', lw: 12 * s, rnd: rnd, closed: false });
      });
    }
    sketch(ctx, ellPts(cx, hy, 108 * s, 102 * s), { fill: '#fbe3cf', rnd: rnd, lw: 5 });
    dot(ctx, cx - 38 * s, hy - 6 * s, 8 * s, INK);
    if (i === 0) dot(ctx, cx + 38 * s, hy - 6 * s, 8 * s, INK);
    else sketch(ctx, linePts([[cx + 26 * s, hy - 6 * s], [cx + 50 * s, hy - 8 * s]], 8), { lw: 5, rnd: rnd, closed: false, amp: 1 });
    ctx.fillStyle = '#f4a7a7';
    ctx.beginPath(); ctx.ellipse(cx - 62 * s, hy + 26 * s, 16 * s, 9 * s, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 62 * s, hy + 26 * s, 16 * s, 9 * s, 0, 0, 7); ctx.fill();
    var smile = [];
    for (var k = 0; k <= 8; k++) { var a = Math.PI * (0.2 + 0.6 * k / 8); smile.push([cx + Math.cos(a) * 34 * s, hy + 8 * s + Math.sin(a) * 26 * s]); }
    sketch(ctx, smile, { lw: 5, rnd: rnd, closed: false, amp: 1 });
    if (i === 0) {
      sketch(ctx, polyPts([[cx - 112 * s, hy - 62 * s], [cx + 108 * s, hy - 66 * s], [cx + 150 * s, hy - 210 * s]], 26), { fill: '#c8423a', rnd: rnd, lw: 5 });
      sketch(ctx, rrPts(cx - 122 * s, hy - 84 * s, 240 * s, 40 * s, 18 * s, 24), { fill: '#ffffff', rnd: rnd, lw: 5 });
      sketch(ctx, ellPts(cx + 152 * s, hy - 212 * s, 22 * s, 22 * s, 10), { fill: '#ffffff', rnd: rnd, lw: 4 });
    } else {
      sketch(ctx, ellPts(cx + 2 * s, hy + 12 * s, 14 * s, 13 * s, 10), { fill: '#d6453c', rnd: rnd, lw: 3 });
    }
  }

  /* ================= frames ================= */

  var THEMES = [
    {
      id: 'snowy', name: 'Snowy Night', sign: 'SNOWY NIGHT', seed: 11, empty: '#d6e4ef',
      credit: INK,
      booth: { main: '#a9cbe6', dark: '#7fa8cc', top: '#cfe2f2', sign: '#e4eff8', curtain: '#2c4f7c', letter: '#ffffff', orn: '#c8423a' },
      bg: function (ctx, rnd) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#1d3557'); g.addColorStop(1, '#3f6f9a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (var k = 0; k < 70; k++) dot(ctx, rnd() * W, rnd() * H, 1.5 + rnd() * 2.5, 'rgba(246,241,221,.75)');
        sketch(ctx, ellPts(960, 74, 40, 40), { fill: '#f6ecc9', rnd: rnd, lw: 3.5 });
        sketch(ctx, ellPts(948, 66, 9, 8, 9), { stroke: '#d8c993', rnd: rnd, lw: 2.5 });
        sketch(ctx, wavePts(H - 112, 22, 160, 1).concat([[W + 30, H + 30], [-30, H + 30]]), { fill: '#dfeaf3', rnd: rnd, lw: 4 });
        sketch(ctx, wavePts(H - 82, 14, 120, 0).concat([[W + 30, H + 30], [-30, H + 30]]), { fill: '#f8fbfd', rnd: rnd, lw: 4 });
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 16, r.y - 16, r.w + 32, r.h + 32, 22), { fill: '#f4efe6', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        sketch(ctx, driftPts(r, rnd, 34), { fill: '#ffffff', rnd: rnd, lw: 3.5 });
        sketch(ctx, capPts(r, rnd, 36, 5, 22), { fill: '#ffffff', rnd: rnd, lw: 3.5 });
      },
      over: function (ctx, rnd, t) { flakes(ctx, t, '#ffffff', 46, 5); }
    },
    {
      id: 'ginger', name: 'Gingerbread', sign: 'GINGERBREAD', seed: 23, empty: '#f3dcc0',
      credit: '#fff4e4',
      booth: { main: '#d39a62', dark: '#a8682f', top: '#e6bb8c', sign: '#f8ebdb', curtain: '#7a3f1d', letter: '#c8423a', orn: '#2f7a55' },
      bg: function (ctx, rnd) {
        ctx.fillStyle = '#b8743f'; ctx.fillRect(0, 0, W, H);
        for (var k = 0; k < 260; k++) dot(ctx, rnd() * W, rnd() * H, 2 + rnd() * 3, 'rgba(122,63,29,.35)');
        sketch(ctx, rrPts(26, 26, W - 52, H - 52, 40, 40), { stroke: '#fffaf2', lw: 10, rnd: rnd, amp: 4 });
        rrPts(48, 48, W - 96, H - 96, 30, 44).forEach(function (p, k) {
          dot(ctx, p[0], p[1], 6, ['#fffaf2', '#d6453c', '#fffaf2', '#3b8c62'][k % 4]);
        });
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 18, r.y - 18, r.w + 36, r.h + 36, 26), { fill: '#fff8ee', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        sketch(ctx, capPts(r, rnd, 30, 4, 30), { fill: '#fffaf2', rnd: rnd, lw: 3.5 });
        var colors = ['#d6453c', '#3b8c62', '#e7c25a'];
        [r.x + 40, r.x + 110, r.x + r.w - 110, r.x + r.w - 40].forEach(function (x, k) {
          sketch(ctx, domePts(x, r.y + r.h + 14, 32, 40), { fill: colors[(k + i) % 3], rnd: rnd, lw: 3.5 });
          dot(ctx, x - 10, r.y + r.h - 8, 4, 'rgba(255,255,255,.7)');
        });
      },
      over: function (ctx, rnd) {
        peppermint(ctx, W - 150, H - 60, 34, rnd);
        peppermint(ctx, W - 76, H - 74, 26, rnd);
      }
    },
    {
      id: 'merry', name: 'Merry & Bright', sign: 'MERRY & BRIGHT', seed: 37, empty: '#f6dcd6',
      credit: '#fff4e4',
      booth: { main: '#d9574f', dark: '#a8231f', top: '#ec8b83', sign: '#fbf3e4', curtain: '#1f5c3d', letter: '#c8423a', orn: '#e7c25a' },
      bg: function (ctx, rnd) {
        ctx.fillStyle = '#b8322c'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,244,228,.28)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        for (var y = 30; y < H; y += 90) {
          for (var x = (y / 90) % 2 ? 75 : 30; x < W; x += 90) {
            var jx = x + (rnd() - 0.5) * 16, jy = y + (rnd() - 0.5) * 16;
            ctx.beginPath();
            ctx.moveTo(jx - 9, jy); ctx.lineTo(jx + 9, jy);
            ctx.moveTo(jx, jy - 9); ctx.lineTo(jx, jy + 9);
            ctx.stroke();
          }
        }
        ctx.restore();
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 16, r.y - 16, r.w + 32, r.h + 32, 20), { fill: '#fbf3e4', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        holly(ctx, i ? r.x + r.w - 6 : r.x + 6, r.y + (i ? r.h - 2 : 4), 1, rnd);
      },
      over: function (ctx, rnd, t) {
        var bulbs = ['#e7c25a', '#7fd3f0', '#fff4e4', '#8be08b'];
        var pts = [], x;
        for (x = -30; x <= W + 30; x += 34) pts.push([x, 50 + Math.sin(((x + 30) / (W + 60)) * Math.PI) * 34]);
        pts.forEach(function (p, k) {
          sketch(ctx, ellPts(p[0], p[1], 30, 22, 9), { fill: k % 2 ? '#2a6b4b' : '#2f7a55', rnd: rnd, lw: 3 });
        });
        sketch(ctx, pts.map(function (p, k) { return [p[0], p[1] + 16 + (k % 2) * 5]; }), { lw: 2.5, rnd: rnd, closed: false, amp: 1 });
        pts.forEach(function (p, k) {
          if (k % 2) return;
          var glow = 0.65 + 0.35 * Math.sin(t * 3 + k * 1.7);
          ctx.save();
          ctx.globalAlpha = glow;
          sketch(ctx, ellPts(p[0], p[1] + 34, 9, 14, 10), { fill: bulbs[(k / 2) % 4], rnd: rnd, lw: 2.5, amp: 1 });
          ctx.restore();
        });
        gift(ctx, W - 250, H - 92, 96, 74, '#2f7a55', '#e7c25a', rnd);
        gift(ctx, W - 140, H - 74, 70, 56, '#fbf3e4', '#d6453c', rnd);
      }
    },
    {
      id: 'candy', name: 'Candy Cane', sign: 'CANDY CANE', seed: 51, empty: '#fbe4e2',
      credit: INK, creditBg: '#ffffff',
      booth: { main: '#f7f1ea', dark: '#d9cfc4', top: '#fffaf4', sign: '#ffffff', curtain: '#d6453c', letter: '#d6453c', orn: '#2f7a55' },
      bg: function (ctx) {
        ctx.fillStyle = '#fff7f2'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.strokeStyle = '#d6453c'; ctx.lineWidth = 30;
        for (var x = -H; x < W + H; x += 84) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(47,122,85,.55)'; ctx.lineWidth = 8;
        for (var x2 = -H + 42; x2 < W + H; x2 += 84) {
          ctx.beginPath(); ctx.moveTo(x2, 0); ctx.lineTo(x2 + H, H); ctx.stroke();
        }
        ctx.restore();
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 18, r.y - 18, r.w + 36, r.h + 36, 24), { fill: '#ffffff', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        if (i === 0) peppermint(ctx, r.x + r.w - 6, r.y + 6, 34, rnd);
        else peppermint(ctx, r.x + 8, r.y + r.h - 6, 30, rnd);
      },
      over: function (ctx) {
        candyCane(ctx, W - 170, H - 26, 100, false);
        candyCane(ctx, W - 96, H - 26, 124, true);
      }
    },
    {
      id: 'forest', name: 'Winter Forest', sign: 'WINTER FOREST', seed: 63, empty: '#d9e9df',
      credit: INK,
      booth: { main: '#6fae8b', dark: '#3e7a5b', top: '#9fcbb2', sign: '#eef6ef', curtain: '#1f4d3a', letter: '#2f7a55', orn: '#c8423a' },
      bg: function (ctx, rnd) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#1f4d3a'); g.addColorStop(1, '#2f6e52');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (var k = 0; k < 40; k++) tree(ctx, rnd() * W, rnd() * H, 50 + rnd() * 40, 'rgba(18,52,38,.55)', rnd, true);
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 16, r.y - 16, r.w + 32, r.h + 32, 20), { fill: '#f4efe6', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        sketch(ctx, capPts(r, rnd, 32, 6, 18), { fill: '#ffffff', rnd: rnd, lw: 3.5 });
      },
      over: function (ctx, rnd, t) {
        sketch(ctx, wavePts(H - 66, 10, 90, 2).concat([[W + 30, H + 30], [-30, H + 30]]), { fill: '#f8fbfd', rnd: rnd, lw: 4 });
        [[620, 96, '#2f7a55'], [700, 130, '#3b8c62'], [790, 104, '#2a6b4b'], [880, 140, '#3b8c62'], [975, 112, '#2f7a55']].forEach(function (tr) {
          tree(ctx, tr[0], H - 48, tr[1], tr[2], rnd, false);
        });
        flakes(ctx, t, '#ffffff', 40, 9);
      }
    },
    {
      id: 'aurora', name: 'Northern Lights', sign: 'NORTHERN LIGHTS', seed: 77, empty: '#dfe6f2',
      credit: '#e9f1f8',
      booth: { main: '#7d8cc4', dark: '#4d5c94', top: '#a7b3de', sign: '#e8ecf8', curtain: '#16324a', letter: '#3fbf9c', orn: '#e7c25a' },
      bg: function (ctx, rnd, t) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0d1a30'); g.addColorStop(1, '#1b3a55');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (var k = 0; k < 90; k++) dot(ctx, rnd() * W, rnd() * H, 1.2 + rnd() * 2.4, 'rgba(255,255,255,.7)');
        var bands = [['#5fe0b5', 260, 0], ['#7fd3f0', 520, 1.7], ['#b48cf0', 820, 3.1], ['#5fe0b5', 1080, 4.4]];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        bands.forEach(function (b) {
          ctx.globalAlpha = 0.28;
          ctx.fillStyle = b[0];
          ctx.beginPath();
          var x;
          for (x = -30; x <= W + 30; x += 30) ctx.lineTo(x, b[1] + Math.sin(x / 160 + b[2] + t * 0.25) * 60);
          for (x = W + 30; x >= -30; x -= 30) ctx.lineTo(x, b[1] + 150 + Math.sin(x / 130 + b[2] + t * 0.2) * 70);
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();
        sketch(ctx, polyPts([[-30, H + 30], [-30, H - 90], [110, H - 160], [230, H - 96], [370, H - 182], [520, H - 100], [650, H - 170], [800, H - 92], [930, H - 160], [W + 30, H - 104], [W + 30, H + 30]], 30), { fill: '#24364f', rnd: rnd, lw: 4 });
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 16, r.y - 16, r.w + 32, r.h + 32, 22), { fill: '#eef3f8', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        star(ctx, i ? r.x + 18 : r.x + r.w - 18, i ? r.y + r.h - 18 : r.y + 18, 26, rnd);
      },
      over: function (ctx, rnd, t) { flakes(ctx, t, '#ffffff', 28, 13); }
    },
    {
      id: 'parol', name: 'Parol', sign: 'PAROL', seed: 89, empty: '#efe0f0',
      credit: '#fff4e4',
      booth: { main: '#f2b134', dark: '#c98a12', top: '#f7cf72', sign: '#fff6df', curtain: '#5b1f63', letter: '#c8423a', orn: '#c8423a' },
      bg: function (ctx, rnd) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#24133d'); g.addColorStop(1, '#4b2160');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (var k = 0; k < 80; k++) dot(ctx, rnd() * W, rnd() * H, 1.4 + rnd() * 2.4, 'rgba(255,236,190,.7)');
        // capiz-shell dots along the edge
        rrPts(34, 34, W - 68, H - 68, 30, 52).forEach(function (p, k) {
          dot(ctx, p[0], p[1], 7, ['#f2b134', '#ffffff', '#c8423a', '#ffffff'][k % 4]);
        });
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 16, r.y - 16, r.w + 32, r.h + 32, 22), { fill: '#fff6df', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        star(ctx, i % 2 ? r.x + 20 : r.x + r.w - 20, i % 2 ? r.y + r.h - 20 : r.y + 20, 24, rnd);
      },
      over: function (ctx, rnd, t) {
        var glow = 0.6 + 0.4 * Math.sin(t * 2.4);
        sketch(ctx, linePts([[-20, 30], [W / 2 - 80, 58], [W / 2 + 80, 58], [W + 20, 30]], 30), { lw: 3, rnd: rnd, closed: false, amp: 1 });
        parol(ctx, 150, 92, 54, '#c8423a', '#f2b134', rnd, glow);
        parol(ctx, W - 150, 92, 54, '#2f7a55', '#f2b134', rnd, 1.6 - glow);
        var bulbs = ['#f2b134', '#ff7a8a', '#7fd3f0', '#fff4e4'];
        var pts = [];
        for (var x = W - 520; x <= W + 20; x += 40) pts.push([x, H - 64 + Math.sin(x / 70) * 14]);
        sketch(ctx, pts, { lw: 2.5, rnd: rnd, closed: false, amp: 1, stroke: '#e8d7f0' });
        pts.forEach(function (p, k) {
          ctx.save();
          ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3 + k * 1.3);
          sketch(ctx, ellPts(p[0], p[1] + 14, 8, 12, 10), { fill: bulbs[k % 4], rnd: rnd, lw: 2.5, amp: 1 });
          ctx.restore();
        });
      }
    },
    {
      id: 'simbang', name: 'Simbang Gabi', sign: 'SIMBANG GABI', seed: 97, empty: '#e3e3f2',
      credit: '#fff4e4',
      booth: { main: '#5566a8', dark: '#36457f', top: '#8796cc', sign: '#f3ecdd', curtain: '#1c2347', letter: '#d98a3a', orn: '#e7c25a' },
      bg: function (ctx, rnd) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0e1838'); g.addColorStop(0.6, '#33407e'); g.addColorStop(1, '#c9718a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (var k = 0; k < 90; k++) {
          var y = rnd() * H * 0.75;
          dot(ctx, rnd() * W, y, 1.2 + rnd() * 2.4, 'rgba(255,255,255,' + (0.85 - y / H) + ')');
        }
        // crescent moon
        sketch(ctx, ellPts(960, 78, 42, 42), { fill: '#f6ecc9', rnd: rnd, lw: 3.5 });
        ctx.fillStyle = '#101b3d';
        ctx.beginPath(); ctx.arc(978, 66, 38, 0, Math.PI * 2); ctx.fill();
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 16, r.y - 16, r.w + 32, r.h + 32, 22), { fill: '#f3ecdd', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        star(ctx, i % 2 ? r.x + 20 : r.x + r.w - 20, i % 2 ? r.y + r.h - 20 : r.y + 20, 22, rnd);
      },
      over: function (ctx, rnd, t) {
        // dark hills so the credit stays readable
        sketch(ctx, wavePts(H - 70, 12, 140, 0.6).concat([[W + 30, H + 30], [-30, H + 30]]), { fill: '#1d2552', rnd: rnd, lw: 4 });
        // a little church at dawn
        var cx = W - 190, base = H - 58;
        sketch(ctx, polyPts([[cx - 110, base], [cx - 110, base - 80], [cx - 30, base - 80], [cx - 30, base]], 14), { fill: '#f3ecdd', rnd: rnd, lw: 3.5 });
        sketch(ctx, polyPts([[cx - 120, base - 78], [cx - 70, base - 118], [cx - 20, base - 78]], 12), { fill: '#c8423a', rnd: rnd, lw: 3.5 });
        sketch(ctx, polyPts([[cx - 30, base], [cx - 30, base - 150], [cx + 30, base - 150], [cx + 30, base]], 14), { fill: '#f7f1e4', rnd: rnd, lw: 3.5 });
        sketch(ctx, polyPts([[cx - 38, base - 148], [cx, base - 196], [cx + 38, base - 148]], 12), { fill: '#c8423a', rnd: rnd, lw: 3.5 });
        sketch(ctx, linePts([[cx, base - 196], [cx, base - 228]], 8), { lw: 4, rnd: rnd, closed: false, amp: 0.5 });
        sketch(ctx, linePts([[cx - 12, base - 216], [cx + 12, base - 216]], 8), { lw: 4, rnd: rnd, closed: false, amp: 0.5 });
        var lit = 0.75 + 0.25 * Math.sin(t * 2);
        ctx.save(); ctx.globalAlpha = lit;
        sketch(ctx, domePts(cx - 70, base, 18, 34), { fill: '#f2b134', rnd: rnd, lw: 3 });
        sketch(ctx, domePts(cx, base - 92, 11, 20), { fill: '#f2b134', rnd: rnd, lw: 2.5 });
        ctx.restore();
        parol(ctx, cx + 92, base - 150, 26, '#f2b134', '#c8423a', rnd, lit);
        sketch(ctx, linePts([[cx + 30, base - 150], [cx + 66, base - 150]], 8), { lw: 2.5, rnd: rnd, closed: false, amp: 0.5 });
      }
    },
    {
      id: 'noche', name: 'Noche Buena', sign: 'NOCHE BUENA', seed: 103, empty: '#f6e6cf',
      credit: INK, creditBg: '#fff8ee',
      booth: { main: '#e0a15e', dark: '#b26e2c', top: '#f0c48e', sign: '#fff3e2', curtain: '#8a2b20', letter: '#2f7a55', orn: '#c8423a' },
      bg: function (ctx, rnd) {
        // banig: a woven mat pattern
        ctx.fillStyle = '#e8c48f'; ctx.fillRect(0, 0, W, H);
        var cols = ['rgba(200,66,58,.55)', 'rgba(47,122,85,.5)', 'rgba(231,194,90,.65)', 'rgba(160,99,47,.35)'];
        for (var y = 0; y < H; y += 60) {
          for (var x = 0; x < W; x += 60) {
            var k = ((x / 60) + (y / 60)) % 4;
            ctx.fillStyle = cols[k];
            if ((x / 60 + y / 60) % 2) ctx.fillRect(x + 6, y + 22, 48, 16);
            else ctx.fillRect(x + 22, y + 6, 16, 48);
          }
        }
        sketch(ctx, rrPts(26, 26, W - 52, H - 52, 34, 40), { stroke: '#fff8ee', lw: 10, rnd: rnd, amp: 4 });
      },
      mat: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x - 18, r.y - 18, r.w + 36, r.h + 36, 24), { fill: '#fff8ee', rnd: rnd, lw: 4 });
      },
      front: function (ctx, r, i, rnd) {
        sketch(ctx, rrPts(r.x, r.y, r.w, r.h, 12), { rnd: rnd, lw: 3 });
        holly(ctx, i % 2 ? r.x + 6 : r.x + r.w - 6, r.y + (i % 2 ? r.h - 2 : 4), 1, rnd);
      },
      over: function (ctx, rnd) {
        // bibingka on a banana leaf
        var bx = W - 300, by = H - 62;
        sketch(ctx, ellPts(bx, by + 8, 92, 30), { fill: '#4f9a4a', rnd: rnd, lw: 3.5 });
        sketch(ctx, linePts([[bx - 84, by + 8], [bx + 84, by + 8]], 16), { stroke: '#2f6f3a', lw: 3, rnd: rnd, closed: false, amp: 1 });
        sketch(ctx, ellPts(bx, by - 2, 66, 24), { fill: '#f0c060', rnd: rnd, lw: 3.5 });
        for (var k = 0; k < 6; k++) dot(ctx, bx - 40 + rnd() * 80, by - 10 + rnd() * 14, 5 + rnd() * 3, '#b9772f');
        sketch(ctx, ellPts(bx + 12, by - 6, 18, 8, 10), { fill: '#fff6df', rnd: rnd, lw: 2.5, amp: 1 });
        // queso de bola
        var qx = W - 132, qy = H - 82;
        sketch(ctx, ellPts(qx, qy, 58, 56), { fill: '#d6453c', rnd: rnd, lw: 4 });
        sketch(ctx, polyPts([[qx, qy], [qx + 50, qy - 30], [qx + 58, qy + 6]], 10), { fill: '#f6d36b', rnd: rnd, lw: 3.5 });
        dot(ctx, qx - 22, qy - 24, 9, 'rgba(255,255,255,.55)');
        // tsokolate cup
        var tx = W - 440, ty = H - 70;
        sketch(ctx, polyPts([[tx - 34, ty - 30], [tx + 34, ty - 30], [tx + 26, ty + 26], [tx - 26, ty + 26]], 12), { fill: '#fff8ee', rnd: rnd, lw: 3.5 });
        sketch(ctx, ellPts(tx, ty - 30, 34, 9, 12), { fill: '#6b3a1e', rnd: rnd, lw: 3 });
        sketch(ctx, linePts([[tx - 10, ty - 50], [tx - 4, ty - 66], [tx - 10, ty - 80]], 10), { stroke: 'rgba(255,255,255,.8)', lw: 4, rnd: rnd, closed: false, amp: 1 });
        sketch(ctx, linePts([[tx + 10, ty - 48], [tx + 16, ty - 62], [tx + 10, ty - 76]], 10), { stroke: 'rgba(255,255,255,.8)', lw: 4, rnd: rnd, closed: false, amp: 1 });
        [[150, 70], [300, 54], [W - 300, 54], [W - 150, 70]].forEach(function (p) { star(ctx, p[0], p[1], 22, rnd); });
      }
    }
  ];

  function candyCane(ctx, x, y, h, flip) {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h);
    ctx.arc(-26, -h, 26, 0, Math.PI, true);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 30; ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 23; ctx.stroke();
    ctx.setLineDash([15, 15]);
    ctx.strokeStyle = '#d6453c'; ctx.stroke();
    ctx.restore();
  }

  function tree(ctx, x, base, h, color, rnd, flat) {
    var w = h * 0.62;
    if (flat) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, base - h); ctx.lineTo(x + w / 2, base); ctx.lineTo(x - w / 2, base);
      ctx.closePath(); ctx.fill();
      return;
    }
    sketch(ctx, polyPts([[x - 7, base], [x + 7, base], [x + 7, base + 16], [x - 7, base + 16]], 10), { fill: '#7a4a26', rnd: rnd, lw: 3 });
    for (var k = 0; k < 3; k++) {
      var tb = base - k * h * 0.28, tw = w * (1 - k * 0.24), th = h * 0.46;
      sketch(ctx, polyPts([[x - tw / 2, tb], [x, tb - th], [x + tw / 2, tb]], 16), { fill: color, rnd: rnd, lw: 3.5 });
    }
    sketch(ctx, ellPts(x, base - h * 0.98, 7, 7, 8), { fill: '#e7c25a', rnd: rnd, lw: 2.5, amp: 1 });
  }

  function star(ctx, cx, cy, r, rnd) {
    var p = [];
    for (var k = 0; k < 10; k++) {
      var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
      p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    sketch(ctx, polyPts(p, 8), { fill: '#e7c25a', rnd: rnd, lw: 3, amp: 1.5 });
  }

  // Parol: the Filipino Christmas star lantern, with a ring and two paper tails.
  function parol(ctx, cx, cy, r, color, trim, rnd, glow) {
    if (glow) {
      var g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.7);
      g.addColorStop(0, 'rgba(255,214,120,' + (0.55 * glow) + ')');
      g.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.7, 0, Math.PI * 2); ctx.fill();
    }
    [-1, 1].forEach(function (d) {
      var tail = [];
      for (var k = 0; k <= 8; k++) tail.push([cx + d * (r * 0.22 + Math.sin(k * 0.9) * r * 0.08), cy + r * 0.55 + k * r * 0.14]);
      sketch(ctx, tail, { stroke: INK, lw: r * 0.13 + 5, rnd: rnd, closed: false, amp: 1 });
      sketch(ctx, tail, { stroke: d < 0 ? trim : color, lw: r * 0.13, rnd: rnd, closed: false, amp: 1 });
    });
    sketch(ctx, ellPts(cx, cy, r, r, 26), { stroke: INK, lw: r * 0.16 + 5, rnd: rnd, amp: 1 });
    sketch(ctx, ellPts(cx, cy, r, r, 26), { stroke: trim, lw: r * 0.16, rnd: rnd, amp: 1 });
    var p = [], q = [];
    for (var k = 0; k < 10; k++) {
      var a = -Math.PI / 2 + k * Math.PI / 5;
      p.push([cx + Math.cos(a) * (k % 2 ? r * 0.42 : r * 0.97), cy + Math.sin(a) * (k % 2 ? r * 0.42 : r * 0.97)]);
      q.push([cx + Math.cos(a) * (k % 2 ? r * 0.17 : r * 0.42), cy + Math.sin(a) * (k % 2 ? r * 0.17 : r * 0.42)]);
    }
    sketch(ctx, polyPts(p, 10), { fill: color, rnd: rnd, lw: 3.5, amp: 1.5 });
    sketch(ctx, polyPts(q, 8), { fill: trim, rnd: rnd, lw: 3, amp: 1 });
  }

  function wavePts(y, amp, wl, phase) {
    var p = [];
    for (var x = -30; x <= W + 30; x += 24) p.push([x, y + Math.sin(x / wl + phase) * amp]);
    return p;
  }

  /* ================= filters ================= */

  var FILTERS = [
    { id: 'none', name: 'Original' },
    { id: 'bw', name: 'B&W', sat: 0, mul: [1, 1, 1], add: [0, 0, 0], con: 1.15 },
    { id: 'film', name: 'Film', sat: 1.08, mul: [1.06, 1, 0.86], add: [16, 8, 2], con: 0.94 },
    { id: 'glow', name: 'Glow', sat: 1.18, mul: [1, 1, 1], add: [30, 24, 30], con: 0.86 },
    { id: 'winter', name: 'Winter', sat: 0.8, mul: [0.92, 0.99, 1.08], add: [0, 6, 20], con: 1.03 }
  ];

  function filterById(id) {
    for (var i = 0; i < FILTERS.length; i++) if (FILTERS[i].id === id) return FILTERS[i];
    return FILTERS[0];
  }

  // Colour changes done pixel by pixel, so they look the same in every browser.
  function filterData(d, f) {
    if (!f || f.id === 'none') return;
    var sat = f.sat, con = f.con, m = f.mul, a = f.add;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      var l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = (l + (r - l) * sat) * m[0] + a[0];
      g = (l + (g - l) * sat) * m[1] + a[1];
      b = (l + (b - l) * sat) * m[2] + a[2];
      d[i] = (r - 128) * con + 128;
      d[i + 1] = (g - 128) * con + 128;
      d[i + 2] = (b - 128) * con + 128;
    }
  }

  /* ---------- beauty: skin smoothing, even tone, soft glow ---------- */

  var BEAUTY = [
    { id: 'off', name: 'Off', amt: 0 },
    { id: 'light', name: 'Light', amt: 0.45 },
    { id: 'medium', name: 'Medium', amt: 0.7 },
    { id: 'strong', name: 'Strong', amt: 0.95 }
  ];

  function beautyById(id) {
    for (var i = 0; i < BEAUTY.length; i++) if (BEAUTY[i].id === id) return BEAUTY[i];
    return BEAUTY[0];
  }

  // One box-blur pass along rows (step 4) or columns (step 4 * w), edges clamped.
  function boxPass(s, d, w, h, r, horizontal) {
    var n = r * 2 + 1, lines = horizontal ? h : w, len = horizontal ? w : h;
    var stride = horizontal ? 4 : w * 4, lineStep = horizontal ? w * 4 : 4;
    for (var l = 0; l < lines; l++) {
      var base = l * lineStep;
      for (var c = 0; c < 3; c++) {
        var sum = 0, k, x;
        for (k = -r; k <= r; k++) sum += s[base + (k < 0 ? 0 : k >= len ? len - 1 : k) * stride + c];
        for (x = 0; x < len; x++) {
          d[base + x * stride + c] = sum / n;
          var add = x + r + 1, rem = x - r;
          sum += s[base + (add >= len ? len - 1 : add) * stride + c] - s[base + (rem < 0 ? 0 : rem) * stride + c];
        }
      }
    }
  }

  function blurCopy(d, w, h, r) {
    var a = new Uint8ClampedArray(d.length), b = new Uint8ClampedArray(d.length);
    boxPass(d, a, w, h, r, true);
    boxPass(a, b, w, h, r, false);
    boxPass(b, a, w, h, r, true);
    boxPass(a, b, w, h, r, false); // two box blurs ≈ a soft gaussian
    return b;
  }

  function band(v, lo, hi, f) {
    if (v < lo - f || v > hi + f) return 0;
    if (v < lo) return (v - lo + f) / f;
    if (v > hi) return (hi + f - v) / f;
    return 1;
  }

  function skinness(R, G, B, y) {
    var cb = 128 - 0.168736 * R - 0.331264 * G + 0.5 * B;
    var cr = 128 + 0.5 * R - 0.418688 * G - 0.081312 * B;
    return band(cb, 77, 127, 12) * band(cr, 133, 173, 12) * (y > 50 ? 1 : y / 50);
  }

  // Smooths skin-coloured areas while keeping edges (eyes, lips, hair) crisp,
  // then lifts and evens the skin tone a little. Works on any face, no face detection.
  function beautyData(img, level) {
    var amt = level && level.amt;
    if (!amt) return;
    var w = img.width, h = img.height, d = img.data;
    var r = Math.max(2, Math.round(Math.max(w, h) / 200 * (0.6 + amt)));
    var b = blurCopy(d, w, h, r);
    for (var i = 0; i < d.length; i += 4) {
      var R = d[i], G = d[i + 1], B = d[i + 2];
      var y = 0.299 * R + 0.587 * G + 0.114 * B;
      var by = 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2];
      // Skin is judged on the softened colour too, so small spots inside the skin count as skin.
      var skin = Math.max(skinness(R, G, B, y), skinness(b[i], b[i + 1], b[i + 2], by));
      if (!skin) continue;
      // Only strong edges (eyes, lips, hairline) are protected; small spots get smoothed.
      var diff = Math.abs(y - by);
      var keep = diff > 55 ? 0 : 1 - diff / 55;
      var k = amt * skin * (0.15 + 0.85 * keep);
      var lift = amt * skin * 12;
      d[i] = R + (b[i] - R) * k + lift;
      d[i + 1] = G + (b[i + 1] - G) * k + lift * 0.92;
      d[i + 2] = B + (b[i + 2] - B) * k + lift * 0.86;
    }
  }

  // Beautified and filtered copy of a photo, cached on the photo so it is made only once per look.
  function filtered(src, id, beauty) {
    id = id || 'none';
    beauty = beauty || 'off';
    if (id === 'none' && beauty === 'off') return src;
    var key = beauty + '|' + id;
    if (src._cwbF && src._cwbF.key === key) return src._cwbF.c;
    var c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    var cx = c.getContext('2d');
    cx.drawImage(src, 0, 0);
    var img = cx.getImageData(0, 0, c.width, c.height);
    beautyData(img, beautyById(beauty));
    filterData(img.data, filterById(id));
    cx.putImageData(img, 0, 0);
    src._cwbF = { key: key, c: c };
    return c;
  }

  /* ================= stickers ================= */

  // r: how far from the centre a tap still grabs the sticker (at size 1).
  // prev: how small the picture on the sticker button is drawn.
  var STICKERS = [
    { id: 'hat', name: 'Santa hat' },
    { id: 'beard', name: 'Santa beard' },
    { id: 'antlers', name: 'Antlers' },
    { id: 'nose', name: 'Red nose' },
    { id: 'bubble', name: 'Speech bubble', text: 'Ho ho ho!', r: 115, prev: 0.3 },
    { id: 'pasko', name: 'Maligayang Pasko', r: 150, prev: 0.21 },
    { id: 'parol', name: 'Parol' },
    { id: 'globe', name: 'Snow globe' },
    { id: 'bell', name: 'Bell' },
    { id: 'star', name: 'Star' },
    { id: 'flake', name: 'Snowflake' },
    { id: 'gift', name: 'Gift' },
    { id: 'holly', name: 'Holly' },
    { id: 'ornament', name: 'Ornament' },
    { id: 'cane', name: 'Candy cane' }
  ];

  function outlined(ctx, pts, color, lw, rnd) {
    sketch(ctx, pts, { stroke: INK, lw: lw + 7, rnd: rnd, closed: false, amp: 1.5 });
    sketch(ctx, pts, { stroke: color, lw: lw, rnd: rnd, closed: false, amp: 1 });
  }

  // Each sticker is drawn around (0, 0) and is about 200 px across at size 1.
  var STICKER_ART = {
    hat: function (ctx, rnd) {
      sketch(ctx, polyPts([[-82, 34], [72, 34], [96, -78]], 22), { fill: '#c8423a', rnd: rnd, lw: 4 });
      sketch(ctx, rrPts(-92, 20, 184, 36, 17, 22), { fill: '#ffffff', rnd: rnd, lw: 4 });
      sketch(ctx, ellPts(98, -82, 19, 19, 10), { fill: '#ffffff', rnd: rnd, lw: 3.5 });
    },
    beard: function (ctx, rnd) {
      var pts = [];
      for (var k = 0; k <= 18; k++) {
        var a = Math.PI * k / 18, rr = 80 + (k % 2 ? -9 : 5);
        pts.push([Math.cos(a) * rr * 1.08, 4 + Math.sin(a) * rr]);
      }
      sketch(ctx, pts, { fill: '#ffffff', rnd: rnd, lw: 4 });
      sketch(ctx, ellPts(0, 22, 17, 8, 10), { fill: '#8a3b33', rnd: rnd, lw: 3, amp: 1 });
      sketch(ctx, ellPts(-32, -4, 36, 15), { fill: '#ffffff', rnd: rnd, lw: 3.5 });
      sketch(ctx, ellPts(32, -4, 36, 15), { fill: '#ffffff', rnd: rnd, lw: 3.5 });
    },
    antlers: function (ctx, rnd) {
      [-1, 1].forEach(function (d) {
        outlined(ctx, linePts([[d * 28, 64], [d * 62, -8], [d * 80, -82]], 18), '#8b5a2b', 15, rnd);
        outlined(ctx, linePts([[d * 60, -4], [d * 102, -26]], 14), '#8b5a2b', 12, rnd);
        outlined(ctx, linePts([[d * 74, -54], [d * 44, -88]], 14), '#8b5a2b', 11, rnd);
      });
    },
    nose: function (ctx, rnd) {
      sketch(ctx, ellPts(0, 0, 38, 35), { fill: '#d6453c', rnd: rnd, lw: 4 });
      dot(ctx, -13, -12, 9, 'rgba(255,255,255,.8)');
    },
    star: function (ctx, rnd) { star(ctx, 0, 0, 88, rnd); },
    flake: function (ctx) {
      ctx.save();
      ctx.lineCap = 'round';
      [[INK, 16], ['#ffffff', 9]].forEach(function (pass) {
        ctx.strokeStyle = pass[0];
        ctx.lineWidth = pass[1];
        ctx.beginPath();
        for (var k = 0; k < 6; k++) {
          var a = k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
          ctx.moveTo(0, 0); ctx.lineTo(ca * 84, sa * 84);
          var bx = ca * 48, by = sa * 48;
          [-0.7, 0.7].forEach(function (o) {
            ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + o) * 28, by + Math.sin(a + o) * 28);
          });
        }
        ctx.stroke();
      });
      ctx.restore();
    },
    gift: function (ctx, rnd) { gift(ctx, -62, -38, 124, 92, '#2f7a55', '#e7c25a', rnd); },
    holly: function (ctx, rnd) { holly(ctx, 0, 10, 2.2, rnd); },
    ornament: function (ctx, rnd) {
      sketch(ctx, ellPts(0, -80, 11, 10, 9), { rnd: rnd, lw: 3 });
      sketch(ctx, polyPts([[-17, -72], [17, -72], [17, -52], [-17, -52]], 8), { fill: '#e7c25a', rnd: rnd, lw: 3.5 });
      sketch(ctx, ellPts(0, 6, 62, 62), { fill: '#c8423a', rnd: rnd, lw: 4 });
      sketch(ctx, linePts([[-58, -8], [58, -8]], 15), { stroke: '#e7c25a', lw: 9, rnd: rnd, closed: false, amp: 1 });
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 6, 42, Math.PI * 1.1, Math.PI * 1.42); ctx.stroke();
      ctx.restore();
    },
    cane: function (ctx) { candyCane(ctx, 26, 86, 118, false); },
    bubble: function (ctx, rnd, st) {
      var text = (st && st.text != null ? String(st.text) : 'Ho ho ho!').trim() || '…';
      ctx.font = '700 46px ' + HAND;
      var w = Math.max(150, ctx.measureText(text).width + 64), h = 98;
      sketch(ctx, polyPts([[-w * 0.26, 20], [-w * 0.36, 82], [-w * 0.04, 24]], 10), { fill: '#ffffff', rnd: rnd, lw: 4 });
      sketch(ctx, rrPts(-w / 2, -h / 2 - 14, w, h, 40, 26), { fill: '#ffffff', rnd: rnd, lw: 4 });
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, -12);
      ctx.textBaseline = 'alphabetic';
    },
    pasko: function (ctx, rnd) {
      var text = 'Maligayang Pasko!';
      ctx.font = '700 48px ' + HAND;
      var w = ctx.measureText(text).width + 70, h = 76;
      [-1, 1].forEach(function (d) {
        var x0 = d * (w / 2 - 20), x1 = d * (w / 2 + 46);
        sketch(ctx, polyPts([[x0, -h / 2 + 18], [x1, -h / 2 + 18], [x1 - d * 20, 4 + 18], [x1, h / 2 + 18], [x0, h / 2 + 18]], 14), { fill: '#8f2a24', rnd: rnd, lw: 4 });
      });
      sketch(ctx, rrPts(-w / 2, -h / 2, w, h, 10, 30), { fill: '#c8423a', rnd: rnd, lw: 4 });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.strokeText(text, 0, 2);
      ctx.fillStyle = '#fff6df'; ctx.fillText(text, 0, 2);
      ctx.textBaseline = 'alphabetic';
      star(ctx, -w / 2 + 6, -h / 2 + 4, 20, rnd);
      star(ctx, w / 2 - 6, -h / 2 + 4, 20, rnd);
    },
    parol: function (ctx, rnd) { parol(ctx, 0, -18, 80, '#c8423a', '#e7c25a', rnd); },
    globe: function (ctx, rnd) {
      sketch(ctx, polyPts([[-74, 50], [74, 50], [60, 94], [-60, 94]], 14), { fill: '#a0632f', rnd: rnd, lw: 4 });
      sketch(ctx, rrPts(-66, 84, 132, 16, 6, 14), { fill: '#7a4a26', rnd: rnd, lw: 3 });
      sketch(ctx, ellPts(0, -18, 78, 78), { fill: '#dcefff', rnd: rnd, lw: 4 });
      sketch(ctx, polyPts([[-62, 26], [62, 26], [56, 46], [-56, 46]], 12), { fill: '#ffffff', rnd: rnd, lw: 3, amp: 1 });
      tree(ctx, 0, 30, 82, '#2f7a55', rnd, false);
      for (var k = 0; k < 14; k++) dot(ctx, -55 + rnd() * 110, -80 + rnd() * 100, 3 + rnd() * 2.5, '#ffffff');
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, -18, 60, Math.PI * 1.1, Math.PI * 1.4); ctx.stroke();
      ctx.restore();
    },
    bell: function (ctx, rnd) {
      sketch(ctx, ellPts(0, 50, 14, 14, 10), { fill: '#a0632f', rnd: rnd, lw: 3.5 });
      sketch(ctx, polyPts([[-70, 42], [-54, 22], [-48, -22], [-24, -58], [24, -58], [48, -22], [54, 22], [70, 42]], 14), { fill: '#e7c25a', rnd: rnd, lw: 4 });
      sketch(ctx, linePts([[-60, 30], [60, 30]], 15), { stroke: '#c99a2a', lw: 7, rnd: rnd, closed: false, amp: 1 });
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-30, -36); ctx.quadraticCurveTo(-42, -6, -40, 18); ctx.stroke();
      ctx.restore();
      sketch(ctx, ellPts(-30, -70, 30, 17), { fill: '#c8423a', rnd: rnd, lw: 3.5 });
      sketch(ctx, ellPts(30, -70, 30, 17), { fill: '#c8423a', rnd: rnd, lw: 3.5 });
      sketch(ctx, ellPts(0, -68, 13, 13, 10), { fill: '#a8231f', rnd: rnd, lw: 3.5 });
    }
  };

  function stickerInfo(type) {
    for (var i = 0; i < STICKERS.length; i++) if (STICKERS[i].id === type) return STICKERS[i];
    return {};
  }
  function stickerRadius(type) { return stickerInfo(type).r || 95; }

  function drawSticker(ctx, st) {
    var art = STICKER_ART[st.type];
    if (!art) return;
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot || 0);
    ctx.scale(st.s, st.s);
    art(ctx, rng(st.seed || 7), st);
    ctx.restore();
  }

  /* ================= render ================= */

  function srcSize(src) {
    return { w: src.videoWidth || src.naturalWidth || src.width, h: src.videoHeight || src.naturalHeight || src.height };
  }

  function drawCover(ctx, src, r) {
    var s0 = srcSize(src);
    if (!s0.w || !s0.h) return false;
    var s = Math.max(r.w / s0.w, r.h / s0.h);
    var dw = s0.w * s, dh = s0.h * s;
    ctx.drawImage(src, r.x + (r.w - dw) / 2, r.y + (r.h - dh) * 0.4, dw, dh); // bias slightly up for faces
    return true;
  }

  function drawCredit(ctx, th, rnd, message) {
    var msg = (message || '').trim();
    var big = '700 44px ' + HAND, small = '700 ' + (msg ? 24 : 36) + 'px ' + HAND;
    ctx.textAlign = 'left';
    if (th.creditBg) {
      ctx.font = small;
      var w = ctx.measureText(CONFIG.credit).width;
      if (msg) { ctx.font = big; w = Math.max(w, ctx.measureText(msg).width); }
      var top = msg ? H - 108 : H - 80;
      sketch(ctx, rrPts(28, top, w + 34, msg ? 98 : 60, 26, 24), { fill: th.creditBg, rnd: rnd, lw: 3.5 });
    }
    ctx.fillStyle = th.credit;
    if (msg) { ctx.font = big; ctx.fillText(msg, 44, H - 52); }
    ctx.font = small;
    ctx.fillText(CONFIG.credit, 44, msg ? H - 20 : H - 34);
  }

  function dashed(ctx, fn) {
    ctx.save();
    ctx.setLineDash([18, 12]);
    ctx.lineWidth = 9; ctx.strokeStyle = '#ffffff'; fn(); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = INK; fn(); ctx.stroke();
    ctx.restore();
  }

  /*
   * o: theme, layout, photos[], live (ready-made canvas for the next empty slot), liveIndex,
   *    filter, stickers[], message, t (seconds, moves snow and lights), sample (home preview),
   *    highlight (slot index) and selected (sticker index): editing marks, never exported.
   */
  function render(ctx, o) {
    var th = THEMES[o.theme];
    var rnd = rng(th.seed);
    var slots = (LAYOUTS[o.layout] || LAYOUTS.two).slots;
    ctx.save();
    th.bg(ctx, rnd, o.t);
    grain(ctx);
    slots.forEach(function (r, i) {
      th.mat(ctx, r, i, rnd);
      ctx.save();
      rrPath(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.clip();
      var p = o.photos && o.photos[i];
      var drawn = false;
      if (p) drawn = drawCover(ctx, filtered(p, o.filter, o.beauty), r);
      else if (o.live && i === o.liveIndex) drawn = drawCover(ctx, o.live, r);
      if (!drawn) {
        if (o.sample) sample(ctx, r, i % 2, rng(40 + i), th);
        else {
          ctx.fillStyle = th.empty;
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.fillStyle = 'rgba(59,74,82,.35)';
          ctx.font = '700 64px ' + HAND;
          ctx.textAlign = 'center';
          ctx.fillText(String(i + 1), r.x + r.w / 2, r.y + r.h / 2 + 10);
        }
      }
      ctx.restore();
      th.front(ctx, r, i, rnd, o.t);
    });
    th.over(ctx, rnd, o.t);
    mascot(ctx, W / 2, 92, 48, rnd);
    (o.stickers || []).forEach(function (st) { drawSticker(ctx, st); });
    drawCredit(ctx, th, rnd, o.message);

    if (o.highlight != null && slots[o.highlight]) {
      var hr = slots[o.highlight];
      dashed(ctx, function () { rrPath(ctx, hr.x + 6, hr.y + 6, hr.w - 12, hr.h - 12, 14); });
    }
    if (o.selected != null && o.stickers && o.stickers[o.selected]) {
      var st = o.stickers[o.selected];
      dashed(ctx, function () { ctx.beginPath(); ctx.arc(st.x, st.y, (stickerRadius(st.type) + 9) * st.s, 0, Math.PI * 2); });
    }
    ctx.restore();
  }

  window.CWB = {
    W: W, H: H, CONFIG: CONFIG,
    THEMES: THEMES, LAYOUTS: LAYOUTS, FILTERS: FILTERS, STICKERS: STICKERS, BEAUTY: BEAUTY,
    render: render, filtered: filtered, filterData: filterData, filterById: filterById,
    beautyData: beautyData, beautyById: beautyById, drawSticker: drawSticker,
    stickerInfo: stickerInfo, stickerRadius: stickerRadius
  };
})();
