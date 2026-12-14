/*
 * Christmas Wonderland: photo booth
 *
 * Everything happens on the visitor's own device:
 *   camera (or a picked photo) -> <canvas> with frame + stickers -> JPEG -> save / share.
 * No image is ever uploaded or stored. The camera only starts when the visitor presses
 * "Start camera", and it turns off when they stop it, scroll away or leave the tab.
 */
(function () {
  'use strict';

  // PLACEHOLDER: text printed on every photo
  var CONFIG = {
    name: 'Christmas Wonderland',
    hashtag: '#ChristmasWonderland',
    dateText: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    fileName: 'christmas-wonderland'
  };

  var W = 1080, H = 1350;
  var COLORS = {
    red: '#B22222', redDark: '#8c1a1a', green: '#123D2A', greenLight: '#1d5a3e', greenBright: '#2c7a52',
    gold: '#D4AF37', goldLight: '#f0d478', snow: '#FFFDF5', cream: '#F5EBD8', midnight: '#14233B', ink: '#1f1a17'
  };

  var root = document.querySelector('[data-photobooth]');
  if (!root) return;

  var q = function (sel) { return root.querySelector(sel); };
  var canvas = q('[data-pb-canvas]');
  var ctx = canvas.getContext('2d');
  var startPanel = q('[data-pb-start]');
  var errorEl = q('[data-pb-error]');
  var controls = q('[data-pb-controls]');
  var shutterBtn = q('[data-pb-action="snap"]');
  var switchBtn = q('[data-pb-action="switch"]');
  var stopBtn = q('[data-pb-action="stop"]');
  var countdownEl = q('[data-pb-countdown]');
  var flashEl = q('[data-pb-flash]');
  var fileInput = q('[data-pb-file]');
  var stickerTools = q('[data-pb-sticker-tools]');
  var resultPanel = q('[data-pb-result]');
  var resultImg = q('[data-pb-result-img]');
  var downloadLink = q('[data-pb-download]');
  var shareBtn = q('[data-pb-action="share"]');
  var statusEl = document.querySelector('[data-pb-status]');
  var sound = window.CW && window.CW.sound;

  var state = {
    source: null,        // HTMLVideoElement or ImageBitmap/HTMLImageElement
    kind: null,          // 'camera' | 'image'
    stream: null,
    facing: 'user',
    mirror: false,
    frame: 'wreath',
    stickers: [],
    selected: -1,
    busy: false,
    inView: false,
    rafId: 0,
    resultUrl: null,
    resultFile: null,
    countdownToken: 0
  };

  // Hidden video element (kept in the DOM so iOS Safari keeps delivering frames).
  var video = document.createElement('video');
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.muted = true;
  video.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;';
  canvas.parentNode.appendChild(video);

  function announce(msg) { if (statusEl) { statusEl.textContent = ''; setTimeout(function () { statusEl.textContent = msg; }, 30); } }
  function showError(msg) { errorEl.textContent = msg || ''; }

  /* ================= In-app browser notice ================= */
  var inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Snapchat|Twitter|LinkedInApp|MicroMessenger/i.test(navigator.userAgent);
  if (inApp) q('[data-pb-inapp]').hidden = false;

  /* ================= Helpers ================= */
  function rng(seed) { // mulberry32: same "random" layout every frame, so the frame doesn't jitter
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function sourceSize(src) {
    if (!src) return null;
    var w = src.videoWidth || src.naturalWidth || src.width;
    var h = src.videoHeight || src.naturalHeight || src.height;
    return w && h ? { w: w, h: h } : null;
  }

  function drawCover(c, x, y, w, h) {
    var src = state.source;
    var size = sourceSize(src);
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    if (!size) {
      var g = c.createRadialGradient(x + w / 2, y + h * 0.4, 50, x + w / 2, y + h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, '#3b5878');
      g.addColorStop(1, '#14233B');
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
    } else {
      var scale = Math.max(w / size.w, h / size.h);
      var dw = size.w * scale, dh = size.h * scale;
      if (state.mirror) { c.translate(2 * x + w, 0); c.scale(-1, 1); }
      c.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    }
    c.restore();
  }

  function sprinkleSnow(c, seed, count, area) {
    var r = rng(seed);
    c.save();
    c.fillStyle = '#ffffff';
    for (var i = 0; i < count; i++) {
      var x = area.x + r() * area.w, y = area.y + r() * area.h;
      c.globalAlpha = 0.45 + r() * 0.5;
      c.beginPath();
      c.arc(x, y, 2 + r() * 5, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function scriptText(c, text, x, y, size, color, glow) {
    c.save();
    c.font = size + 'px "Great Vibes", "Brush Script MT", cursive';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (glow) { c.shadowColor = glow; c.shadowBlur = 18; }
    c.fillStyle = color;
    c.fillText(text, x, y);
    c.restore();
  }

  function smallText(c, text, x, y, size, color) {
    c.save();
    c.font = '600 ' + size + 'px Inter, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(text, x, y);
    c.restore();
  }

  function subline() { return CONFIG.dateText + '  ·  ' + CONFIG.hashtag; }

  /* ================= Stickers ================= */
  var STICKERS = {
    hat: function (c, s) {
      var g = c.createLinearGradient(-0.4 * s, -0.4 * s, 0.4 * s, 0.2 * s);
      g.addColorStop(0, '#d23a3a'); g.addColorStop(1, COLORS.redDark);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-0.44 * s, 0.18 * s);
      c.quadraticCurveTo(-0.24 * s, -0.46 * s, 0.22 * s, -0.42 * s);
      c.quadraticCurveTo(0.46 * s, -0.38 * s, 0.4 * s, -0.12 * s);
      c.quadraticCurveTo(0.28 * s, -0.08 * s, 0.42 * s, 0.18 * s);
      c.closePath();
      c.fill();
      c.fillStyle = COLORS.snow;
      roundRect(c, -0.5 * s, 0.1 * s, 1.0 * s, 0.24 * s, 0.12 * s);
      c.fill();
      c.beginPath();
      c.arc(0.4 * s, -0.12 * s, 0.11 * s, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(0,0,0,.08)';
      roundRect(c, -0.5 * s, 0.25 * s, 1.0 * s, 0.09 * s, 0.05 * s);
      c.fill();
    },
    antlers: function (c, s) {
      function side() {
        c.beginPath();
        c.moveTo(-0.1 * s, 0.42 * s);
        c.quadraticCurveTo(-0.22 * s, 0.02 * s, -0.36 * s, -0.44 * s);
        c.moveTo(-0.17 * s, 0.12 * s);
        c.quadraticCurveTo(-0.34 * s, 0.06 * s, -0.47 * s, -0.08 * s);
        c.moveTo(-0.27 * s, -0.16 * s);
        c.quadraticCurveTo(-0.18 * s, -0.28 * s, -0.15 * s, -0.42 * s);
        c.moveTo(-0.32 * s, -0.32 * s);
        c.lineTo(-0.48 * s, -0.37 * s);
        c.stroke();
      }
      c.lineCap = 'round';
      c.lineJoin = 'round';
      [[0.1, '#4a2c17'], [0.065, '#9a6838']].forEach(function (p) {
        c.lineWidth = p[0] * s;
        c.strokeStyle = p[1];
        side();
        c.save(); c.scale(-1, 1); side(); c.restore();
      });
      // a little holly between the antlers
      c.fillStyle = COLORS.red;
      [[-0.05, 0.4], [0.05, 0.4], [0, 0.33]].forEach(function (p) {
        c.beginPath(); c.arc(p[0] * s, p[1] * s, 0.045 * s, 0, Math.PI * 2); c.fill();
      });
    },
    star: function (c, s) {
      c.save();
      c.shadowColor = 'rgba(255, 215, 100, .9)';
      c.shadowBlur = 0.18 * s;
      var g = c.createLinearGradient(0, -0.5 * s, 0, 0.5 * s);
      g.addColorStop(0, '#fff0b0'); g.addColorStop(0.5, COLORS.gold); g.addColorStop(1, '#a8832a');
      c.fillStyle = g;
      c.beginPath();
      for (var i = 0; i < 10; i++) {
        var r = (i % 2 ? 0.2 : 0.48) * s;
        var a = -Math.PI / 2 + (i * Math.PI) / 5;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.restore();
      c.strokeStyle = '#9c7a22';
      c.lineWidth = 0.02 * s;
      c.stroke();
    },
    ornament: function (c, s) {
      c.fillStyle = COLORS.gold;
      roundRect(c, -0.1 * s, -0.44 * s, 0.2 * s, 0.13 * s, 0.03 * s);
      c.fill();
      c.strokeStyle = COLORS.gold; c.lineWidth = 0.025 * s;
      c.beginPath(); c.arc(0, -0.48 * s, 0.05 * s, 0, Math.PI * 2); c.stroke();
      var g = c.createRadialGradient(-0.12 * s, -0.05 * s, 0.02 * s, 0, 0.07 * s, 0.42 * s);
      g.addColorStop(0, '#ff6b6b'); g.addColorStop(0.5, COLORS.red); g.addColorStop(1, '#6e1010');
      c.fillStyle = g;
      c.beginPath(); c.arc(0, 0.07 * s, 0.4 * s, 0, Math.PI * 2); c.fill();
      c.strokeStyle = COLORS.snow; c.lineWidth = 0.035 * s;
      c.beginPath(); c.moveTo(-0.38 * s, 0.02 * s);
      c.quadraticCurveTo(0, 0.18 * s, 0.38 * s, 0.02 * s); c.stroke();
      c.strokeStyle = COLORS.gold;
      c.beginPath(); c.moveTo(-0.36 * s, 0.17 * s);
      c.quadraticCurveTo(0, 0.33 * s, 0.36 * s, 0.17 * s); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.55)';
      c.beginPath(); c.ellipse(-0.15 * s, -0.1 * s, 0.07 * s, 0.11 * s, -0.6, 0, Math.PI * 2); c.fill();
    },
    holly: function (c, s) {
      function leaf(rot) {
        c.save();
        c.rotate(rot);
        c.fillStyle = COLORS.greenLight;
        c.beginPath();
        c.moveTo(0, 0);
        for (var i = 1; i <= 4; i++) c.quadraticCurveTo((i - 0.5) * 0.11 * s, -0.16 * s, i * 0.11 * s, -0.07 * s);
        c.quadraticCurveTo(0.5 * s, 0, 0.44 * s, 0.03 * s);
        for (var j = 4; j >= 1; j--) c.quadraticCurveTo((j - 0.5) * 0.11 * s, 0.16 * s, (j - 1) * 0.11 * s, 0.07 * s);
        c.closePath();
        c.fill();
        c.strokeStyle = COLORS.greenBright; c.lineWidth = 0.02 * s;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(0.42 * s, 0.01 * s); c.stroke();
        c.restore();
      }
      leaf(-Math.PI + 0.45);
      leaf(-0.45);
      leaf(Math.PI / 2 + 0.1);
      [[-0.06, -0.04], [0.07, -0.05], [0, 0.07]].forEach(function (p) {
        var g = c.createRadialGradient(p[0] * s - 0.02 * s, p[1] * s - 0.02 * s, 0, p[0] * s, p[1] * s, 0.08 * s);
        g.addColorStop(0, '#ff5a5a'); g.addColorStop(1, '#8c1010');
        c.fillStyle = g;
        c.beginPath(); c.arc(p[0] * s, p[1] * s, 0.075 * s, 0, Math.PI * 2); c.fill();
      });
    },
    bow: function (c, s) {
      c.fillStyle = COLORS.redDark;
      c.beginPath(); c.moveTo(-0.05 * s, 0.02 * s); c.lineTo(-0.26 * s, 0.46 * s); c.lineTo(-0.14 * s, 0.4 * s); c.lineTo(-0.08 * s, 0.48 * s); c.lineTo(0.02 * s, 0.04 * s); c.fill();
      c.beginPath(); c.moveTo(0.05 * s, 0.02 * s); c.lineTo(0.26 * s, 0.46 * s); c.lineTo(0.14 * s, 0.4 * s); c.lineTo(0.08 * s, 0.48 * s); c.lineTo(-0.02 * s, 0.04 * s); c.fill();
      var g = c.createLinearGradient(0, -0.3 * s, 0, 0.2 * s);
      g.addColorStop(0, '#e04848'); g.addColorStop(1, COLORS.red);
      c.fillStyle = g;
      c.beginPath(); c.ellipse(-0.24 * s, -0.08 * s, 0.25 * s, 0.15 * s, -0.35, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(0.24 * s, -0.08 * s, 0.25 * s, 0.15 * s, 0.35, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(0,0,0,.18)';
      c.beginPath(); c.ellipse(-0.2 * s, -0.06 * s, 0.11 * s, 0.06 * s, -0.35, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(0.2 * s, -0.06 * s, 0.11 * s, 0.06 * s, 0.35, 0, Math.PI * 2); c.fill();
      c.fillStyle = COLORS.red;
      roundRect(c, -0.08 * s, -0.15 * s, 0.16 * s, 0.17 * s, 0.05 * s); c.fill();
      c.fillStyle = 'rgba(255,255,255,.25)';
      roundRect(c, -0.05 * s, -0.12 * s, 0.05 * s, 0.1 * s, 0.02 * s); c.fill();
    }
  };

  function drawSticker(c, st) {
    c.save();
    c.translate(st.x, st.y);
    c.rotate(st.rot || 0);
    c.shadowColor = 'rgba(0,0,0,.25)';
    c.shadowBlur = 14;
    c.shadowOffsetY = 6;
    STICKERS[st.type](c, st.size);
    c.restore();
  }

  // Sticker previews on the buttons
  Array.prototype.forEach.call(root.querySelectorAll('[data-sticker-preview]'), function (cv) {
    var c = cv.getContext('2d');
    c.translate(48, 50);
    STICKERS[cv.dataset.stickerPreview](c, 80);
  });

  /* ================= Frames ================= */
  var FRAMES = {
    wreath: function (c) {
      drawCover(c, 0, 0, W, H);
      var v = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,20,35,.45)');
      c.fillStyle = v; c.fillRect(0, 0, W, H);

      // garland of leaves along the edges
      var r = rng(7);
      var m = 46, pts = [];
      for (var x = m; x <= W - m; x += 24) { pts.push([x, m]); pts.push([x, H - m]); }
      for (var y = m; y <= H - m; y += 24) { pts.push([m, y]); pts.push([W - m, y]); }
      var greens = ['#0f3322', COLORS.green, COLORS.greenLight, COLORS.greenBright];
      pts.forEach(function (p) {
        for (var k = 0; k < 3; k++) {
          c.save();
          c.translate(p[0] + (r() - 0.5) * 30, p[1] + (r() - 0.5) * 30);
          c.rotate(r() * Math.PI);
          c.fillStyle = greens[Math.floor(r() * greens.length)];
          c.beginPath(); c.ellipse(0, 0, 30 + r() * 14, 10 + r() * 5, 0, 0, Math.PI * 2); c.fill();
          c.restore();
        }
      });
      pts.forEach(function (p, i) {
        if (i % 5 !== 0) return;
        var bx = p[0] + (r() - 0.5) * 24, by = p[1] + (r() - 0.5) * 24;
        c.fillStyle = i % 15 === 0 ? COLORS.gold : COLORS.red;
        c.beginPath(); c.arc(bx, by, i % 15 === 0 ? 13 : 9, 0, Math.PI * 2); c.fill();
      });
      // tiny warm lights
      c.save();
      c.shadowColor = '#ffd36b'; c.shadowBlur = 16; c.fillStyle = '#fff1b8';
      pts.forEach(function (p, i) { if (i % 7 === 3) { c.beginPath(); c.arc(p[0], p[1], 5, 0, Math.PI * 2); c.fill(); } });
      c.restore();

      sprinkleSnow(c, 11, 70, { x: 80, y: 80, w: W - 160, h: H - 320 });
      drawSticker(c, { type: 'bow', x: W / 2, y: 70, size: 230, rot: 0 });

      // banner
      c.save();
      c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 20; c.shadowOffsetY = 8;
      c.fillStyle = COLORS.snow;
      roundRect(c, W / 2 - 360, H - 230, 720, 150, 28); c.fill();
      c.restore();
      c.strokeStyle = COLORS.red; c.lineWidth = 5;
      roundRect(c, W / 2 - 348, H - 218, 696, 126, 20); c.stroke();
      scriptText(c, CONFIG.name, W / 2, H - 172, 84, COLORS.red);
      smallText(c, subline(), W / 2, H - 116, 28, COLORS.green);
    },

    polaroid: function (c) {
      c.fillStyle = COLORS.snow; c.fillRect(0, 0, W, H);
      var px = 60, py = 60, pw = W - 120, ph = 1010;
      drawCover(c, px, py, pw, ph);
      c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 3; c.strokeRect(px, py, pw, ph);
      sprinkleSnow(c, 21, 40, { x: px, y: py, w: pw, h: ph * 0.5 });
      // tape
      c.save();
      c.translate(W / 2, 40); c.rotate(-0.04);
      c.fillStyle = 'rgba(245, 235, 216, .85)';
      c.fillRect(-120, -28, 240, 58);
      c.restore();
      scriptText(c, CONFIG.name, W / 2 - 40, 1155, 104, COLORS.red);
      smallText(c, subline(), W / 2 - 40, 1250, 30, '#4b4038');
      drawSticker(c, { type: 'holly', x: W - 140, y: 1180, size: 190, rot: -0.2 });
      drawSticker(c, { type: 'star', x: 120, y: 1170, size: 96, rot: 0.2 });
    },

    market: function (c) {
      drawCover(c, 0, 0, W, H);
      // awning
      var sw = 90;
      for (var i = 0; i * sw < W; i++) {
        c.fillStyle = i % 2 ? COLORS.snow : COLORS.red;
        c.fillRect(i * sw, 0, sw, 120);
        c.beginPath(); c.arc(i * sw + sw / 2, 120, sw / 2, 0, Math.PI); c.fill();
      }
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, 108, W, 12);
      // string lights
      c.strokeStyle = COLORS.green; c.lineWidth = 5;
      c.beginPath(); c.moveTo(0, 200);
      for (var k = 0; k < 4; k++) c.quadraticCurveTo(k * 270 + 135, 250, (k + 1) * 270, 200);
      c.stroke();
      var bulbColors = ['#ffd36b', '#ff6b6b', '#9ae6b4', '#8fc7ff'];
      c.save();
      for (var b = 0; b < 16; b++) {
        var t = (b % 4 + 0.5) / 4, seg = Math.floor(b / 4);
        var bx = seg * 270 + t * 270;
        var by = 200 + 2 * t * (1 - t) * 50 + 14;
        c.shadowColor = bulbColors[b % 4]; c.shadowBlur = 22;
        c.fillStyle = bulbColors[b % 4];
        c.beginPath(); c.ellipse(bx, by, 9, 13, 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
      // counter
      var g = c.createLinearGradient(0, H - 210, 0, H);
      g.addColorStop(0, '#8B5A34'); g.addColorStop(1, '#5E3A1F');
      c.fillStyle = g; c.fillRect(0, H - 210, W, 210);
      c.strokeStyle = 'rgba(40,20,10,.5)'; c.lineWidth = 3;
      [H - 140, H - 70].forEach(function (y) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); });
      c.fillStyle = COLORS.snow;
      c.beginPath(); c.moveTo(0, H - 215);
      for (var s = 0; s <= W; s += 60) c.quadraticCurveTo(s + 30, H - 232, s + 60, H - 215);
      c.lineTo(W, H - 200); c.lineTo(0, H - 200); c.closePath(); c.fill();
      // sign
      c.save();
      c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 16; c.shadowOffsetY = 6;
      c.fillStyle = COLORS.red;
      roundRect(c, W / 2 - 380, H - 185, 760, 118, 18); c.fill();
      c.restore();
      c.strokeStyle = COLORS.gold; c.lineWidth = 5;
      roundRect(c, W / 2 - 370, H - 175, 740, 98, 12); c.stroke();
      scriptText(c, CONFIG.name, W / 2, H - 126, 80, COLORS.goldLight, 'rgba(255,215,100,.6)');
      smallText(c, subline(), W / 2, H - 34, 28, COLORS.cream);
      sprinkleSnow(c, 31, 60, { x: 0, y: 260, w: W, h: H - 520 });
    },

    globe: function (c) {
      var bg = c.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1322'); bg.addColorStop(1, '#1f3557');
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      sprinkleSnow(c, 41, 60, { x: 0, y: 0, w: W, h: H });
      var cx = W / 2, cy = 560, R = 470;
      c.save();
      c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
      drawCover(c, cx - R, cy - R, R * 2, R * 2);
      // snow inside the globe
      var r = rng(51);
      c.fillStyle = '#fff';
      for (var i = 0; i < 90; i++) {
        var a = r() * Math.PI * 2, d = Math.sqrt(r()) * R;
        c.globalAlpha = 0.5 + r() * 0.5;
        c.beginPath(); c.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 3 + r() * 6, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
      c.fillStyle = COLORS.snow;
      c.beginPath(); c.ellipse(cx, cy + R + 10, R * 0.95, 90, 0, 0, Math.PI * 2); c.fill();
      c.restore();
      // glass
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 10;
      c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 26; c.lineCap = 'round';
      c.beginPath(); c.arc(cx, cy, R - 40, Math.PI * 1.08, Math.PI * 1.4); c.stroke();
      // base
      var gb = c.createLinearGradient(0, 1000, 0, 1310);
      gb.addColorStop(0, COLORS.goldLight); gb.addColorStop(0.45, COLORS.gold); gb.addColorStop(1, '#8f6f1f');
      c.fillStyle = gb;
      c.beginPath();
      c.moveTo(cx - 330, 1000); c.lineTo(cx + 330, 1000);
      c.lineTo(cx + 430, 1300); c.quadraticCurveTo(cx, 1340, cx - 430, 1300);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(cx - 350, 1040, 700, 14);
      scriptText(c, CONFIG.name, cx, 1140, 92, COLORS.midnight);
      smallText(c, subline(), cx, 1230, 30, COLORS.midnight);
    }
  };

  /* ================= Rendering ================= */
  function render(c, withUi) {
    c.clearRect(0, 0, W, H);
    FRAMES[state.frame](c);
    state.stickers.forEach(function (st) { drawSticker(c, st); });
    if (withUi && state.selected >= 0 && state.stickers[state.selected]) {
      var st = state.stickers[state.selected];
      c.save();
      c.lineWidth = 5;
      c.setLineDash([16, 12]);
      c.strokeStyle = '#ffffff';
      c.beginPath(); c.arc(st.x, st.y, st.size * 0.58, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = COLORS.gold;
      c.lineDashOffset = 14;
      c.stroke();
      c.restore();
    }
  }

  function loop() {
    render(ctx, true);
    state.rafId = requestAnimationFrame(loop);
  }
  function startLoop() {
    if (state.rafId || !state.source || !state.inView || document.hidden) return;
    state.rafId = requestAnimationFrame(loop);
  }
  function stopLoop() {
    cancelAnimationFrame(state.rafId);
    state.rafId = 0;
  }
  function refresh() { if (!state.rafId) render(ctx, true); }

  /* ================= Camera ================= */
  function cameraErrorMessage(err) {
    switch (err && err.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return 'Camera permission was blocked. Allow camera access in your browser settings, or use a photo instead.';
      case 'NotFoundError':
      case 'OverconstrainedError':
        return 'We couldn’t find a camera on this device. You can use a photo instead.';
      case 'NotReadableError':
        return 'Your camera is busy in another app. Close it and try again.';
      default:
        return 'The camera couldn’t start. You can use a photo instead.';
    }
  }

  function stopStream() {
    if (state.stream) state.stream.getTracks().forEach(function (t) { t.stop(); });
    state.stream = null;
    video.srcObject = null;
  }

  function startCamera() {
    showError('');
    if (!window.isSecureContext) {
      showError('The camera only works on a secure (https) page.');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showError('This browser can’t use the camera. You can use a photo instead.');
      return;
    }
    stopStream();
    var startBtn = q('[data-pb-action="start"]');
    startBtn.disabled = true;
    navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: state.facing, width: { ideal: 1920 }, height: { ideal: 1080 } }
    }).then(function (stream) {
      state.stream = stream;
      video.srcObject = stream;
      return video.play().then(function () {
        var settings = stream.getVideoTracks()[0].getSettings ? stream.getVideoTracks()[0].getSettings() : {};
        // Mirror the front camera so it behaves like a mirror (and the saved photo matches the preview).
        state.mirror = settings.facingMode ? settings.facingMode === 'user' : state.facing === 'user';
        state.source = video;
        state.kind = 'camera';
        startPanel.hidden = true;
        controls.hidden = false;
        stopBtn.textContent = 'Stop camera';
        startLoop();
        announce('Camera is on. Press the round button to take a photo.');
        updateSwitchButton();
      });
    }).catch(function (err) {
      stopStream();
      showError(cameraErrorMessage(err));
    }).then(function () { startBtn.disabled = false; });
  }

  function updateSwitchButton() {
    if (!navigator.mediaDevices.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(function (devices) {
      var cams = devices.filter(function (d) { return d.kind === 'videoinput'; });
      switchBtn.hidden = cams.length < 2 || state.kind !== 'camera';
    }).catch(function () {});
  }

  function stopAll(message) {
    state.countdownToken++;
    state.busy = false;
    shutterBtn.disabled = false;
    countdownEl.textContent = '';
    stopStream();
    stopLoop();
    if (state.source && state.source.dataset && state.source.dataset.url) URL.revokeObjectURL(state.source.dataset.url);
    state.source = null;
    state.kind = null;
    state.mirror = false;
    controls.hidden = true;
    startPanel.hidden = false;
    refresh();
    if (message) announce(message);
  }

  /* ================= Photo from the gallery (also stays on the device) ================= */
  fileInput.addEventListener('change', function () {
    var file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    if (!/^image\//.test(file.type)) { showError('Please choose an image file.'); return; }
    showError('');
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      stopAll();
      state.source = img;
      state.kind = 'image';
      state.mirror = false;
      startPanel.hidden = true;
      controls.hidden = false;
      switchBtn.hidden = true;
      stopBtn.textContent = 'Start over';
      startLoop();
      refresh();
      announce('Photo added. Press the round button to make your Christmas photo.');
      // keep the object URL alive while the image is in use; it is released on start over
      img.dataset.url = url;
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      showError('That image couldn’t be opened. Try a JPEG or PNG.');
    };
    img.src = url;
  });

  /* ================= Capture ================= */
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function snap() {
    if (state.busy || !state.source) return;
    state.busy = true;
    shutterBtn.disabled = true;
    var token = ++state.countdownToken;
    var steps = state.kind === 'camera' ? [3, 2, 1] : [];

    var chain = Promise.resolve();
    steps.forEach(function (n) {
      chain = chain.then(function () {
        if (token !== state.countdownToken) throw new Error('cancelled');
        countdownEl.textContent = n;
        countdownEl.classList.remove('is-tick');
        void countdownEl.offsetWidth;
        countdownEl.classList.add('is-tick');
        if (sound) sound.tick();
        announce(String(n));
        return wait(900);
      });
    });

    chain.then(function () {
      if (token !== state.countdownToken) throw new Error('cancelled');
      countdownEl.textContent = '';
      flashEl.classList.remove('is-flash');
      void flashEl.offsetWidth;
      flashEl.classList.add('is-flash');
      if (sound) sound.shutter();

      var out = document.createElement('canvas');
      out.width = W; out.height = H;
      render(out.getContext('2d'), false);
      return new Promise(function (resolve, reject) {
        out.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('blob')); }, 'image/jpeg', 0.92);
      });
    }).then(function (blob) {
      showResult(blob);
    }).catch(function (err) {
      if (err && err.message !== 'cancelled') announce('Sorry, the photo could not be made. Please try again.');
    }).then(function () {
      state.busy = false;
      shutterBtn.disabled = false;
    });
  }

  function stamp() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function clearResult() {
    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    state.resultUrl = null;
    state.resultFile = null;
    resultImg.removeAttribute('src');
    downloadLink.removeAttribute('href');
    resultPanel.hidden = true;
  }

  function showResult(blob) {
    clearResult();
    var name = CONFIG.fileName + '-' + stamp() + '.jpg';
    state.resultUrl = URL.createObjectURL(blob);
    resultImg.src = state.resultUrl;
    downloadLink.href = state.resultUrl;
    downloadLink.download = name;

    var canShareFiles = false;
    try {
      state.resultFile = new File([blob], name, { type: 'image/jpeg' });
      canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [state.resultFile] }));
    } catch (e) { canShareFiles = false; }
    shareBtn.hidden = !canShareFiles;

    resultPanel.hidden = false;
    resultPanel.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    announce('Your photo is ready. You can save or share it.');
  }

  function share() {
    if (!state.resultFile) return;
    navigator.share({ files: [state.resultFile], title: CONFIG.name, text: CONFIG.hashtag })
      .catch(function (err) {
        if (err && err.name !== 'AbortError') announce('Sharing didn’t work here. Use Download instead.');
      });
  }

  /* ================= Stickers: add, drag, resize ================= */
  function setSelected(i) {
    state.selected = i;
    stickerTools.hidden = state.stickers.length === 0;
    refresh();
  }

  function addSticker(type) {
    if (state.stickers.length >= 20) { announce('That’s plenty of stickers!'); return; }
    var defaults = {
      hat: { y: 300, size: 420 }, antlers: { y: 280, size: 480 }, star: { y: 260, size: 200 },
      ornament: { y: 420, size: 200 }, holly: { y: 360, size: 240 }, bow: { y: 380, size: 220 }
    };
    var d = defaults[type] || { y: 400, size: 240 };
    var jitter = (state.stickers.length % 5) * 40 - 80;
    state.stickers.push({ type: type, x: W / 2 + jitter, y: d.y + Math.abs(jitter) / 2, size: d.size, rot: 0 });
    setSelected(state.stickers.length - 1);
    if (sound) sound.chime(state.stickers.length);
    announce('Sticker added. Drag it into place.');
  }

  function canvasPoint(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (W / rect.width), y: (e.clientY - rect.top) * (H / rect.height) };
  }

  function hitTest(p) {
    for (var i = state.stickers.length - 1; i >= 0; i--) {
      var s = state.stickers[i];
      if (Math.hypot(p.x - s.x, p.y - s.y) <= s.size * 0.55) return i;
    }
    return -1;
  }

  var drag = null;
  canvas.addEventListener('pointerdown', function (e) {
    var p = canvasPoint(e);
    var i = hitTest(p);
    if (i < 0) { setSelected(-1); return; }
    // bring to front
    var st = state.stickers.splice(i, 1)[0];
    state.stickers.push(st);
    setSelected(state.stickers.length - 1);
    drag = { id: e.pointerId, dx: p.x - st.x, dy: p.y - st.y };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-dragging');
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    var p = canvasPoint(e);
    var st = state.stickers[state.selected];
    st.x = Math.max(0, Math.min(W, p.x - drag.dx));
    st.y = Math.max(0, Math.min(H, p.y - drag.dy));
    refresh();
  });
  function endDrag(e) {
    if (!drag || drag.id !== e.pointerId) return;
    drag = null;
    canvas.classList.remove('is-dragging');
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', function (e) {
    if (state.selected < 0) return;
    e.preventDefault();
    resizeSelected(e.deltaY < 0 ? 1.08 : 1 / 1.08);
  }, { passive: false });

  function resizeSelected(f) {
    var st = state.stickers[state.selected];
    if (!st) return;
    st.size = Math.max(80, Math.min(900, st.size * f));
    refresh();
  }
  function removeSelected() {
    if (state.selected < 0) return;
    state.stickers.splice(state.selected, 1);
    setSelected(state.stickers.length ? state.stickers.length - 1 : -1);
    announce('Sticker removed.');
  }

  canvas.addEventListener('keydown', function (e) {
    var st = state.stickers[state.selected];
    var step = e.shiftKey ? 60 : 20;
    switch (e.key) {
      case 'Enter':
      case ' ':
        if (!state.stickers.length) return;
        setSelected((state.selected + 1) % state.stickers.length);
        announce('Sticker ' + (state.selected + 1) + ' of ' + state.stickers.length + ' selected.');
        break;
      case 'ArrowLeft': if (!st) return; st.x = Math.max(0, st.x - step); break;
      case 'ArrowRight': if (!st) return; st.x = Math.min(W, st.x + step); break;
      case 'ArrowUp': if (!st) return; st.y = Math.max(0, st.y - step); break;
      case 'ArrowDown': if (!st) return; st.y = Math.min(H, st.y + step); break;
      case '+': case '=': resizeSelected(1.1); break;
      case '-': case '_': resizeSelected(1 / 1.1); break;
      case 'Delete': case 'Backspace': removeSelected(); break;
      default: return;
    }
    e.preventDefault();
    refresh();
  });

  /* ================= Wiring ================= */
  root.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-pb-action], [data-sticker]');
    if (!btn) return;
    if (btn.dataset.sticker) { addSticker(btn.dataset.sticker); return; }
    switch (btn.dataset.pbAction) {
      case 'start': startCamera(); break;
      case 'snap': snap(); break;
      case 'stop':
        stopAll(state.kind === 'camera' ? 'Camera turned off.' : 'Photo removed.');
        break;
      case 'switch':
        state.facing = state.facing === 'user' ? 'environment' : 'user';
        startCamera();
        break;
      case 'bigger': resizeSelected(1.15); break;
      case 'smaller': resizeSelected(1 / 1.15); break;
      case 'remove': removeSelected(); break;
      case 'clear': state.stickers = []; setSelected(-1); announce('All stickers removed.'); break;
      case 'share': share(); break;
      case 'retake':
        clearResult();
        if (!state.source) startPanel.querySelector('button').focus();
        else shutterBtn.focus();
        break;
    }
  });

  root.querySelectorAll('input[name="pb-frame"]').forEach(function (input) {
    input.addEventListener('change', function () {
      if (input.checked) { state.frame = input.value; refresh(); }
    });
  });

  // Turn the camera off when the visitor scrolls away or leaves the tab.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      state.inView = entries[0].isIntersecting;
      if (state.inView) startLoop();
      else {
        stopLoop();
        if (state.kind === 'camera') stopAll('Camera turned off because you scrolled away.');
      }
    }, { threshold: 0 }).observe(root);
  } else {
    state.inView = true;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopLoop();
      if (state.kind === 'camera') stopAll('Camera turned off.');
    } else startLoop();
  });
  window.addEventListener('pagehide', function () { stopStream(); });

  // First paint of the idle frame, then again once the fonts are ready.
  refresh();
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('80px "Great Vibes"'),
      document.fonts.load('600 28px Inter')
    ]).then(refresh, refresh);
  }
})();
