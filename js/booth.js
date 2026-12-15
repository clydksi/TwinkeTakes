/*
 * Christmas Wonderland Booth
 * Home (pick a frame) → Menu (take or upload) → Studio (2 photos) → Result (download).
 * Everything happens on the visitor's device: no photo is uploaded or stored.
 */
(function () {
  'use strict';

  /* PLACEHOLDER: the small line printed on every strip */
  var CONFIG = {
    credit: 'Christmas Wonderland · ' + new Date().toLocaleDateString('en', { month: 'short', year: 'numeric' }),
    fileName: 'christmas-wonderland'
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
    var s = r.h / 520, cx = r.x + r.w * (i ? 0.6 : 0.42), hy = r.y + r.h * 0.55;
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

  function wavePts(y, amp, wl, phase) {
    var p = [];
    for (var x = -30; x <= W + 30; x += 24) p.push([x, y + Math.sin(x / wl + phase) * amp]);
    return p;
  }

  /* ================= render ================= */

  function srcSize(src) {
    return { w: src.videoWidth || src.naturalWidth || src.width, h: src.videoHeight || src.naturalHeight || src.height };
  }

  function drawCover(ctx, src, r, mirror) {
    var s0 = srcSize(src);
    if (!s0.w || !s0.h) return false;
    var s = Math.max(r.w / s0.w, r.h / s0.h);
    var dw = s0.w * s, dh = s0.h * s;
    var dx = r.x + (r.w - dw) / 2, dy = r.y + (r.h - dh) * 0.4; // bias slightly up for faces
    ctx.save();
    if (mirror) { ctx.translate((r.x + r.w / 2) * 2, 0); ctx.scale(-1, 1); }
    ctx.drawImage(src, dx, dy, dw, dh);
    ctx.restore();
    return true;
  }

  function render(ctx, o) {
    var th = THEMES[o.theme];
    var rnd = rng(th.seed);
    ctx.save();
    th.bg(ctx, rnd, o.t);
    grain(ctx);
    (LAYOUTS[o.layout] || LAYOUTS.two).slots.forEach(function (r, i) {
      th.mat(ctx, r, i, rnd);
      ctx.save();
      rrPath(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.clip();
      var p = o.photos && o.photos[i];
      var drawn = false;
      if (p) drawn = drawCover(ctx, p, r, false);
      else if (o.live && i === o.liveIndex) drawn = drawCover(ctx, o.live, r, o.mirror);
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
    ctx.font = '700 36px ' + HAND;
    ctx.textAlign = 'left';
    if (th.creditBg) {
      var tw = ctx.measureText(CONFIG.credit).width;
      sketch(ctx, rrPts(28, H - 80, tw + 34, 60, 26, 24), { fill: th.creditBg, rnd: rnd, lw: 3.5 });
    }
    ctx.fillStyle = th.credit;
    ctx.fillText(CONFIG.credit, 44, H - 34);
    ctx.restore();
  }

  /* ================= app ================= */

  function $(s) { return document.querySelector(s); }
  var els = {
    views: document.querySelectorAll('[data-view]'),
    stage: $('[data-stage]'),
    preview: $('[data-preview]'),
    sign: $('[data-sign]'),
    themeName: $('[data-theme-name]'),
    themeCount: $('[data-theme-count]'),
    prev: $('[data-theme-prev]'),
    next: $('[data-theme-next]'),
    title: $('[data-title]'),
    titleText: $('[data-title-text]'),
    inapp: $('[data-inapp]'),
    studioTitle: $('[data-studio-title]'),
    canvas: $('[data-canvas]'),
    video: $('[data-video]'),
    badge: $('[data-countdown]'),
    flash: $('[data-flash]'),
    status: $('[data-status]'),
    camControls: $('[data-camera-controls]'),
    upControls: $('[data-upload-controls]'),
    capture: $('[data-capture]'),
    flip: $('[data-flip]'),
    file: $('[data-file]'),
    uploadLabel: $('[data-upload-label]'),
    clear: $('[data-clear]'),
    resultImg: $('[data-result-img]'),
    download: $('[data-download]'),
    share: $('[data-share]'),
    iosHint: $('[data-ios-hint]'),
    again: $('[data-again]')
  };
  if (!els.canvas) return;
  var ctx = els.canvas.getContext('2d');

  var state = {
    theme: 0,
    layout: 'two',
    view: '',
    mode: 'camera',
    photos: [null, null],
    stream: null,
    facing: 'user',
    camToken: 0,
    busy: false,
    raf: 0,
    timers: [],
    t: 0,
    resultUrl: null,
    resultBlob: null
  };
  try {
    var saved = parseInt(sessionStorage.getItem('cwb-theme'), 10);
    if (saved >= 0 && saved < THEMES.length) state.theme = saved;
    var savedLayout = sessionStorage.getItem('cwb-layout');
    if (LAYOUTS[savedLayout]) state.layout = savedLayout;
  } catch (e) { /* storage blocked: fine */ }

  function total() { return LAYOUTS[state.layout].slots.length; }
  function plural(n) { return n === 1 ? '1 photo' : n + ' photos'; }

  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var inApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|Messenger|MicroMessenger/i.test(navigator.userAgent);

  /* ---------- theme picker ---------- */

  function applyTheme(animate) {
    var th = THEMES[state.theme];
    var root = document.documentElement.style;
    Object.keys(th.booth).forEach(function (k) { root.setProperty('--b-' + k, th.booth[k]); });
    els.sign.textContent = th.sign;
    // squeeze long names so they stay on the sign board
    if (th.sign.length > 12) {
      els.sign.setAttribute('textLength', '316');
      els.sign.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    } else {
      els.sign.removeAttribute('textLength');
    }
    els.title.textContent = th.sign;
    if (th.sign.length > 11) {
      els.title.setAttribute('textLength', '580');
      els.title.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    } else {
      els.title.removeAttribute('textLength');
    }
    els.titleText.textContent = th.name;
    els.themeName.textContent = th.name;
    els.themeCount.textContent = (state.theme + 1) + ' / ' + THEMES.length;
    drawPreview();
    if (animate) {
      els.stage.classList.remove('is-switching');
      void els.stage.offsetWidth;
      els.stage.classList.add('is-switching');
    }
    try { sessionStorage.setItem('cwb-theme', String(state.theme)); } catch (e) { /* ignore */ }
  }

  function drawPreview() {
    var c = els.preview, pctx = c.getContext('2d');
    pctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    render(pctx, { theme: state.theme, layout: state.layout, sample: true, t: 3 });
  }

  /* ---------- layout picker ---------- */

  var layoutInputs = document.querySelectorAll('input[name="layout"]');
  function syncLayout() {
    layoutInputs.forEach(function (inp) {
      inp.checked = inp.value === state.layout;
      inp.parentNode.classList.toggle('is-on', inp.checked);
    });
  }
  layoutInputs.forEach(function (inp) {
    inp.addEventListener('change', function () {
      if (!inp.checked || !LAYOUTS[inp.value]) return;
      state.layout = inp.value;
      try { sessionStorage.setItem('cwb-layout', state.layout); } catch (e) { /* ignore */ }
      syncLayout();
      applyTheme(true);
    });
  });
  syncLayout();

  function step(d) {
    state.theme = (state.theme + d + THEMES.length) % THEMES.length;
    applyTheme(true);
  }
  els.prev.addEventListener('click', function () { step(-1); });
  els.next.addEventListener('click', function () { step(1); });

  var swipeX = null;
  els.stage.addEventListener('pointerdown', function (e) { swipeX = e.clientX; });
  els.stage.addEventListener('pointerup', function (e) {
    if (swipeX === null) return;
    var dx = e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
  });
  document.addEventListener('keydown', function (e) {
    if (state.view !== 'home' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target && e.target.tagName === 'INPUT') return; // arrows move between layouts there
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  });

  /* ---------- router ---------- */

  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    var view = 'home';
    if (h === 'menu') view = 'menu';
    else if (h === 'camera' || h === 'upload') view = 'studio';
    else if (h === 'result') {
      if (!state.resultUrl) { location.replace('#/menu'); return; }
      view = 'result';
    }

    var first = !state.view;
    if (view !== 'studio') leaveStudio();
    state.view = view;

    for (var i = 0; i < els.views.length; i++) {
      els.views[i].hidden = els.views[i].getAttribute('data-view') !== view;
    }
    if (view === 'studio') enterStudio(h);
    if (view === 'menu') els.inapp.hidden = !inApp;

    window.scrollTo(0, 0);
    if (!first) {
      var heading = document.querySelector('[data-view="' + view + '"] h1');
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  document.querySelectorAll('[data-view] h1').forEach(function (h) {
    h.setAttribute('tabindex', '-1');
    h.style.outline = 'none';
  });

  /* ---------- studio ---------- */

  function nextIndex() { return state.photos.indexOf(null); }
  function filled() { return state.photos.filter(Boolean).length; }

  function setStatus(text, isError) {
    els.status.textContent = text || '';
    els.status.classList.toggle('is-error', !!isError);
  }

  function setStatusWithLink(text, linkText, href) {
    setStatus(text + ' ', true);
    var a = document.createElement('a');
    a.href = href;
    a.textContent = linkText;
    els.status.appendChild(a);
  }

  function enterStudio(mode) {
    stopCamera();
    clearTimers();
    state.mode = mode;
    state.photos = [];
    for (var n = 0; n < total(); n++) state.photos.push(null);
    state.busy = false;
    var isCam = mode === 'camera';
    els.camControls.hidden = !isCam;
    els.upControls.hidden = isCam;
    els.studioTitle.textContent = isCam ? 'Take photos' : 'Upload photos';
    els.clear.hidden = true;
    els.uploadLabel.textContent = 'Upload photo';
    els.capture.disabled = true;
    els.flip.hidden = true;
    els.badge.hidden = true;
    draw();
    if (isCam) startCamera();
    else setStatus('Choose ' + plural(total()) + ' from your device.');
  }

  function leaveStudio() {
    stopCamera();
    clearTimers();
    state.busy = false;
    els.badge.hidden = true;
  }

  function draw() {
    render(ctx, {
      theme: state.theme,
      layout: state.layout,
      photos: state.photos,
      live: state.stream ? els.video : null,
      liveIndex: nextIndex(),
      mirror: state.facing === 'user',
      t: reduceMotion.matches ? 0 : state.t
    });
    els.canvas.setAttribute('aria-label', 'Your ' + THEMES[state.theme].name + ' photo strip, ' + filled() + ' of ' + plural(total()) + ' added');
  }

  function loop(now) {
    state.t = now / 1000;
    draw();
    state.raf = requestAnimationFrame(loop);
  }

  function startCamera() {
    if (!window.isSecureContext) {
      setStatusWithLink('The camera only works on a secure (https) page.', 'Upload photos instead', '#/upload');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatusWithLink('This browser can’t open the camera.', 'Upload photos instead', '#/upload');
      return;
    }
    setStatus('Asking for your camera…');
    var token = ++state.camToken;
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    }).then(function (stream) {
      if (token !== state.camToken || state.view !== 'studio') {
        stream.getTracks().forEach(function (t) { t.stop(); });
        return null;
      }
      state.stream = stream;
      els.video.srcObject = stream;
      return els.video.play();
    }).then(function () {
      if (token !== state.camToken || !state.stream) return;
      els.capture.disabled = false;
      setStatus((total() > 1 ? 'Photo ' + (nextIndex() + 1) + ' of ' + total() + '. ' : '') + 'Press Capture when you’re ready!');
      updateFlip();
      cancelAnimationFrame(state.raf);
      state.raf = requestAnimationFrame(loop);
    }).catch(function (err) {
      if (token !== state.camToken) return;
      stopCamera();
      var name = err && err.name;
      var msg = 'We couldn’t start the camera.';
      if (name === 'NotAllowedError' || name === 'SecurityError') msg = 'Camera access was blocked. Allow it in your browser settings and reload, or';
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') msg = 'We couldn’t find a camera on this device.';
      else if (name === 'NotReadableError') msg = 'Your camera is busy in another app. Close it and try again, or';
      setStatusWithLink(msg, /\.$/.test(msg) ? 'Upload photos instead' : 'upload photos instead', '#/upload');
    });
  }

  function stopCamera() {
    state.camToken++;
    cancelAnimationFrame(state.raf);
    if (state.stream) state.stream.getTracks().forEach(function (t) { t.stop(); });
    state.stream = null;
    els.video.srcObject = null;
  }

  function updateFlip() {
    if (!navigator.mediaDevices.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(function (list) {
      var cams = list.filter(function (d) { return d.kind === 'videoinput'; });
      els.flip.hidden = cams.length < 2;
    }).catch(function () {});
  }

  function schedule(fn, ms) { state.timers.push(setTimeout(fn, ms)); }
  function clearTimers() { state.timers.forEach(clearTimeout); state.timers = []; }

  function countdown(n, done) {
    if (n === 0) { els.badge.hidden = true; done(); return; }
    els.badge.hidden = false;
    els.badge.textContent = n;
    els.badge.style.animation = 'none';
    void els.badge.offsetWidth;
    els.badge.style.animation = '';
    schedule(function () { countdown(n - 1, done); }, 1000);
  }

  function shootNext() {
    var i = nextIndex();
    if (i < 0) { finish(); return; }
    setStatus((total() > 1 ? 'Photo ' + (i + 1) + ' of ' + total() + '. ' : '') + 'Smile!');
    countdown(3, function () {
      if (!state.stream) return;
      snap(i);
      if (nextIndex() >= 0) schedule(shootNext, 1100);
      else schedule(finish, 700);
    });
  }

  function snap(i) {
    var v = els.video, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return;
    var scale = Math.min(1, 1600 / Math.max(vw, vh));
    var c = document.createElement('canvas');
    c.width = Math.round(vw * scale);
    c.height = Math.round(vh * scale);
    var cctx = c.getContext('2d');
    if (state.facing === 'user') { cctx.translate(c.width, 0); cctx.scale(-1, 1); }
    cctx.drawImage(v, 0, 0, c.width, c.height);
    state.photos[i] = c;
    els.flash.classList.remove('is-on');
    void els.flash.offsetWidth;
    els.flash.classList.add('is-on');
  }

  els.capture.addEventListener('click', function () {
    if (state.busy || !state.stream) return;
    state.busy = true;
    els.capture.disabled = true;
    els.flip.disabled = true;
    shootNext();
  });

  els.flip.addEventListener('click', function () {
    if (state.busy) return;
    state.facing = state.facing === 'user' ? 'environment' : 'user';
    stopCamera();
    startCamera();
  });

  /* ---------- upload ---------- */

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }

  els.file.addEventListener('change', function () {
    var files = Array.prototype.slice.call(els.file.files || []).filter(function (f) { return /^image\//.test(f.type); });
    els.file.value = '';
    if (!files.length) return;
    files = files.slice(0, state.photos.length - filled());
    setStatus('Adding your photo…');
    files.reduce(function (p, f) {
      return p.then(function () {
        return loadImage(f).then(function (c) {
          var i = nextIndex();
          if (i >= 0) state.photos[i] = c;
          draw();
        });
      });
    }, Promise.resolve()).then(function () {
      els.clear.hidden = filled() === 0;
      if (nextIndex() < 0) {
        setStatus('Looking good! Making your strip…');
        schedule(finish, 600);
      } else {
        els.uploadLabel.textContent = 'Upload photo ' + (nextIndex() + 1);
        setStatus('Now choose photo ' + (nextIndex() + 1) + ' of ' + total() + '.');
      }
    }).catch(function () {
      setStatus('That file couldn’t be opened. Try a JPG or PNG photo.', true);
    });
  });

  els.clear.addEventListener('click', function () { enterStudio('upload'); });

  /* ---------- result ---------- */

  function finish() {
    var t = reduceMotion.matches ? 0 : state.t;
    var out = document.createElement('canvas');
    out.width = W; out.height = H;
    render(out.getContext('2d'), { theme: state.theme, layout: state.layout, photos: state.photos, t: t });
    stopCamera();
    state.busy = false;
    els.flip.disabled = false;
    setStatus('Developing your strip…');
    out.toBlob(function (blob) {
      if (!blob) { setStatus('Sorry, something went wrong making your strip. Please try again.', true); return; }
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
      state.resultBlob = blob;
      state.resultUrl = URL.createObjectURL(blob);
      var d = new Date();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var name = CONFIG.fileName + '-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '.jpg';
      els.resultImg.src = state.resultUrl;
      els.download.href = state.resultUrl;
      els.download.setAttribute('download', name);
      els.again.setAttribute('href', '#/' + state.mode);
      state.file = null;
      try { state.file = new File([blob], name, { type: 'image/jpeg' }); } catch (e) { /* old browser */ }
      els.share.hidden = !(state.file && navigator.canShare && navigator.canShare({ files: [state.file] }));
      els.iosHint.hidden = !isIOS;
      location.hash = '#/result';
    }, 'image/jpeg', 0.92);
  }

  els.share.addEventListener('click', function () {
    if (!state.file) return;
    navigator.share({ files: [state.file], title: 'My Christmas photo strip' }).catch(function () { /* cancelled */ });
  });

  /* ---------- lifecycle ---------- */

  document.addEventListener('visibilitychange', function () {
    if (state.view !== 'studio' || state.mode !== 'camera') return;
    if (document.hidden) {
      leaveStudio();
      els.capture.disabled = true;
    } else if (nextIndex() >= 0) {
      els.flip.disabled = false;
      startCamera();
    }
  });
  window.addEventListener('pagehide', stopCamera);
  window.addEventListener('hashchange', route);

  applyTheme(false);
  route();
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 36px Gaegu').then(function () {
      drawPreview();
      if (state.view === 'studio' && !state.stream) draw();
    }).catch(function () {});
  }
})();
