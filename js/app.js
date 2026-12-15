/*
 * TwinkleTakes: the app.
 * Home (frame + layout) → Menu (take or upload) → Studio (shoot, then decorate) → Result (download).
 * Everything happens on the visitor's device: no photo is uploaded or stored.
 */
(function () {
  'use strict';

  var C = window.CWB;
  if (!C) return;
  var W = C.W, H = C.H, THEMES = C.THEMES, LAYOUTS = C.LAYOUTS;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var MAX_STICKERS = 20;

  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }

  var els = {
    views: $$('[data-view]'),
    stage: $('[data-stage]'),
    preview: $('[data-preview]'),
    sign: $('[data-sign]'),
    themeName: $('[data-theme-name]'),
    themeCount: $('[data-theme-count]'),
    prev: $('[data-theme-prev]'),
    next: $('[data-theme-next]'),
    layouts: $$('input[name="layout"]'),
    title: $('[data-title]'),
    titleText: $('[data-title-text]'),
    inapp: $('[data-inapp]'),
    studioTitle: $('[data-studio-title]'),
    canvas: $('[data-canvas]'),
    video: $('[data-video]'),
    badge: $('[data-countdown]'),
    flash: $('[data-flash]'),
    status: $('[data-status]'),
    shootPanel: $('[data-shoot-panel]'),
    uploadPanel: $('[data-upload-panel]'),
    reviewPanel: $('[data-review-panel]'),
    capture: $('[data-capture]'),
    flip: $('[data-flip]'),
    timers: $$('[data-timer]'),
    zoom: $('[data-zoom]'),
    mirror: $('[data-mirror]'),
    sound: $('[data-sound]'),
    file: $('[data-file]'),
    uploadLabel: $('[data-upload-label]'),
    clear: $('[data-clear]'),
    retakeBar: $('[data-retake-bar]'),
    retake: $('[data-retake]'),
    filters: $('[data-filters]'),
    stickers: $('[data-stickers]'),
    stickerTools: $('[data-sticker-tools]'),
    message: $('[data-message]'),
    done: $('[data-done]'),
    resultImg: $('[data-result-img]'),
    download: $('[data-download]'),
    share: $('[data-share]'),
    gif: $('[data-gif]'),
    gifDownload: $('[data-gif-download]'),
    gifShare: $('[data-gif-share]'),
    gifStatus: $('[data-gif-status]'),
    iosHint: $('[data-ios-hint]'),
    again: $('[data-again]')
  };
  if (!els.canvas) return;
  var ctx = els.canvas.getContext('2d');

  var state = {
    theme: 0, layout: 'two',
    view: '', mode: 'camera', phase: 'shoot',
    photos: [], bursts: [], stickers: [], selected: -1, slotSel: -1,
    filter: 'none', beauty: 'off', message: '',
    stream: null, facing: 'user', camToken: 0, busy: false, raf: 0, timers: [], t: 0,
    timer: 3, mirror: true, sound: false, zoom: 1,
    resultUrl: null, file: null, gifUrl: null, gifFile: null
  };

  function load(key) { try { return sessionStorage.getItem(key); } catch (e) { return null; } }
  function save(key, v) { try { sessionStorage.setItem(key, String(v)); } catch (e) { /* storage blocked */ } }

  (function restore() {
    var th = parseInt(load('cwb-theme'), 10);
    if (th >= 0 && th < THEMES.length) state.theme = th;
    if (LAYOUTS[load('cwb-layout')]) state.layout = load('cwb-layout');
    var tm = parseInt(load('cwb-timer'), 10);
    if ([3, 5, 10].indexOf(tm) >= 0) state.timer = tm;
    if (load('cwb-mirror') === 'false') state.mirror = false;
    if (load('cwb-sound') === 'true') state.sound = true;
    var bt = load('cwb-beauty');
    if (C.BEAUTY.some(function (b) { return b.id === bt; })) state.beauty = bt;
  })();

  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var inApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|Messenger|MicroMessenger/i.test(navigator.userAgent);

  function total() { return LAYOUTS[state.layout].slots.length; }
  function plural(n) { return n === 1 ? '1 photo' : n + ' photos'; }
  function nextIndex() { return state.photos.indexOf(null); }
  function filled() { return state.photos.filter(Boolean).length; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function themeName() { return THEMES[state.theme].name; }

  /* ================= home: frame and layout ================= */

  function applyTheme(animate) {
    var th = THEMES[state.theme];
    var root = document.documentElement.style;
    Object.keys(th.booth).forEach(function (k) { root.setProperty('--b-' + k, th.booth[k]); });
    els.sign.textContent = th.sign;
    fitText(els.sign, 12, 316);
    els.title.textContent = th.sign;
    fitText(els.title, 11, 580);
    els.titleText.textContent = th.name;
    els.themeName.textContent = th.name;
    els.themeCount.textContent = (state.theme + 1) + ' / ' + THEMES.length;
    drawPreview();
    if (animate) {
      els.stage.classList.remove('is-switching');
      void els.stage.offsetWidth;
      els.stage.classList.add('is-switching');
    }
    save('cwb-theme', state.theme);
  }

  // Squeeze long names so they stay inside the sign.
  function fitText(el, maxChars, width) {
    if (el.textContent.length > maxChars) {
      el.setAttribute('textLength', String(width));
      el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    } else {
      el.removeAttribute('textLength');
    }
  }

  function drawPreview() {
    var c = els.preview, pctx = c.getContext('2d');
    pctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    C.render(pctx, { theme: state.theme, layout: state.layout, sample: true, t: 3 });
  }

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

  function syncLayout() {
    els.layouts.forEach(function (inp) {
      inp.checked = inp.value === state.layout;
      inp.parentNode.classList.toggle('is-on', inp.checked);
    });
  }
  els.layouts.forEach(function (inp) {
    inp.addEventListener('change', function () {
      if (!inp.checked || !LAYOUTS[inp.value]) return;
      state.layout = inp.value;
      save('cwb-layout', state.layout);
      syncLayout();
      applyTheme(true);
    });
  });

  /* ================= router ================= */

  // Coffee corner: closes on a tap outside it or on Escape.
  var coffee = document.querySelector('.coffee');
  if (coffee) {
    document.addEventListener('click', function (e) {
      if (coffee.open && !coffee.contains(e.target)) coffee.open = false;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && coffee.open) { coffee.open = false; coffee.querySelector('summary').focus(); }
    });
  }

  function route() {
    var h = location.hash.replace(/^#\/?/, '');
    var view = 'home';
    if (h === 'menu') view = 'menu';
    else if (h === 'camera' || h === 'upload') view = 'studio';
    else if (h === 'edit') {
      if (!state.photos.length || nextIndex() >= 0) { location.replace('#/menu'); return; }
      view = 'studio';
    } else if (h === 'result') {
      if (!state.resultUrl) { location.replace('#/menu'); return; }
      view = 'result';
    }

    var first = !state.view;
    if (view !== 'studio') leaveStudio();
    state.view = view;
    document.body.setAttribute('data-current', view);
    updateSteps(view);
    if (coffee) coffee.open = false;
    els.views.forEach(function (v) { v.hidden = v.getAttribute('data-view') !== view; });

    if (h === 'camera' || h === 'upload') enterStudio(h);
    else if (h === 'edit') enterReview();
    if (view === 'menu') els.inapp.hidden = !inApp;

    window.scrollTo(0, 0);
    if (!first) {
      var heading = document.querySelector('[data-view="' + view + '"] h1');
      if (heading) heading.focus({ preventScroll: true });
    }
  }

  $$('[data-view] h1').forEach(function (h) {
    h.setAttribute('tabindex', '-1');
    h.style.outline = 'none';
  });

  /* ================= studio ================= */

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

  function emptySlots() {
    var a = [];
    for (var i = 0; i < total(); i++) a.push(null);
    return a;
  }

  function enterStudio(mode) {
    stopCamera();
    clearTimers();
    state.mode = mode;
    state.phase = 'shoot';
    state.photos = emptySlots();
    state.bursts = emptySlots();
    state.stickers = [];
    state.selected = -1;
    state.slotSel = -1;
    state.filter = 'none';
    state.message = '';
    els.message.value = '';
    state.busy = false;
    setZoom(1);
    els.studioTitle.textContent = mode === 'camera' ? 'Take photos' : 'Upload photos';
    els.badge.hidden = true;
    els.flip.hidden = true;
    els.capture.disabled = true;
    syncFilterChips();
    showPhase();
    draw();
    if (mode === 'camera') startCamera();
    else setStatus('Choose ' + plural(total()) + ' from your device.');
  }

  function leaveStudio() {
    stopCamera();
    clearTimers();
    state.busy = false;
    els.badge.hidden = true;
  }

  // Step tracker under the logo: Frame → Photos → Decorate → Save.
  var STEP_ORDER = ['frame', 'photos', 'decorate', 'save'];
  function updateSteps(view) {
    var now = view === 'home' ? 'frame'
      : view === 'menu' ? 'photos'
      : view === 'result' ? 'save'
      : state.phase === 'review' ? 'decorate' : 'photos';
    var at = STEP_ORDER.indexOf(now);
    $$('[data-step]').forEach(function (li) {
      var i = STEP_ORDER.indexOf(li.getAttribute('data-step'));
      li.classList.toggle('is-done', i < at);
      li.classList.toggle('is-now', i === at);
      if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
  }

  function showPhase() {
    var shoot = state.phase === 'shoot', cam = state.mode === 'camera';
    document.body.setAttribute('data-phase', state.phase);
    if (state.view) updateSteps(state.view);
    els.shootPanel.hidden = !(shoot && cam);
    els.uploadPanel.hidden = !(shoot && !cam);
    els.reviewPanel.hidden = shoot;
    els.canvas.classList.toggle('is-editing', !shoot);
    els.canvas.tabIndex = shoot ? -1 : 0;
    var n = nextIndex();
    els.uploadLabel.textContent = total() === 1 || n < 0 ? 'Upload photo' : 'Upload photo ' + (n + 1);
    els.clear.hidden = filled() === 0;
    updateRetakeBar();
    updateStickerTools();
  }

  function enterReview() {
    stopCamera();
    clearTimers();
    state.busy = false;
    state.phase = 'review';
    state.slotSel = -1;
    els.badge.hidden = true;
    els.capture.disabled = false;
    els.flip.disabled = false;
    showPhase();
    draw();
    setStatus('Add a filter, stickers or a message, then tap Done. Tap a photo to retake it.');
  }

  function draw() {
    var live = state.stream && state.phase === 'shoot' ? updateLive() : null;
    C.render(ctx, {
      theme: state.theme,
      layout: state.layout,
      photos: state.photos,
      live: live,
      liveIndex: nextIndex(),
      filter: state.filter,
      beauty: state.beauty,
      stickers: state.stickers,
      message: state.message,
      t: reduceMotion.matches ? 0 : state.t,
      highlight: state.phase === 'review' && state.slotSel >= 0 ? state.slotSel : null,
      selected: state.phase === 'review' && state.selected >= 0 ? state.selected : null
    });
    els.canvas.setAttribute('aria-label', 'Your ' + themeName() + ' photo strip, ' + filled() + ' of ' + plural(total()) + ' added' +
      (state.stickers.length ? ', ' + state.stickers.length + ' sticker' + (state.stickers.length > 1 ? 's' : '') : '') +
      (state.phase === 'review' ? '. Use Enter to pick a sticker, arrow keys to move it, plus and minus to resize, R to rotate, Delete to remove.' : ''));
  }

  /* ---------- camera frames ---------- */

  var liveCanvas = document.createElement('canvas');
  var liveCtx = liveCanvas.getContext('2d', { willReadFrequently: true });

  function saveMirror() { return state.facing === 'user' && state.mirror; }

  // Copy the camera picture (with zoom) into a canvas, at most maxSide pixels on its long side.
  function grabInto(c, maxSide, mirror) {
    var v = els.video, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return false;
    var z = state.zoom, sw = vw / z, sh = vh / z;
    var sc = Math.min(1, maxSide / Math.max(sw, sh));
    var w = Math.round(sw * sc), h = Math.round(sh * sc);
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    var g = c === liveCanvas ? liveCtx : c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (mirror) { g.translate(w, 0); g.scale(-1, 1); }
    g.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h);
    g.setTransform(1, 0, 0, 1, 0, 0);
    return true;
  }

  function updateLive() {
    // The preview is always mirrored for the front camera, like a mirror.
    // A slightly smaller preview while beauty is on keeps the live view smooth on phones.
    if (!grabInto(liveCanvas, state.beauty !== 'off' ? 540 : 720, state.facing === 'user')) return null;
    if (state.filter !== 'none' || state.beauty !== 'off') {
      var img = liveCtx.getImageData(0, 0, liveCanvas.width, liveCanvas.height);
      C.beautyData(img, C.beautyById(state.beauty));
      C.filterData(img.data, C.filterById(state.filter));
      liveCtx.putImageData(img, 0, 0);
    }
    return liveCanvas;
  }

  // A rolling buffer of small frames, used to make the animated GIF.
  var RING = 8, ring = [], ringPos = 0, ringCount = 0, lastRing = 0;
  function recordRing(now) {
    if (now - lastRing < 100) return;
    lastRing = now;
    var c = ring[ringPos] || (ring[ringPos] = document.createElement('canvas'));
    if (grabInto(c, 360, saveMirror())) {
      ringPos = (ringPos + 1) % RING;
      ringCount = Math.min(RING, ringCount + 1);
    }
  }
  function takeBurst() {
    var out = [];
    for (var k = ringCount; k > 0; k--) {
      var src = ring[(ringPos - k + RING * 2) % RING];
      var c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      out.push(c);
    }
    return out;
  }

  function loop(now) {
    state.t = now / 1000;
    if (state.stream) recordRing(now);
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
    els.capture.disabled = true;
    var token = ++state.camToken;
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    }).then(function (stream) {
      if (token !== state.camToken || state.view !== 'studio' || state.phase !== 'shoot') {
        stream.getTracks().forEach(function (t) { t.stop(); });
        return null;
      }
      state.stream = stream;
      els.video.srcObject = stream;
      return els.video.play();
    }).then(function () {
      if (token !== state.camToken || !state.stream) return;
      ringCount = 0;
      els.capture.disabled = false;
      els.flip.disabled = false;
      var i = nextIndex();
      setStatus((total() > 1 ? 'Photo ' + (i + 1) + ' of ' + total() + '. ' : '') + 'Press Capture, tap the photo or press Space when you’re ready!');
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
      els.flip.hidden = list.filter(function (d) { return d.kind === 'videoinput'; }).length < 2;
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
    beep(n === 1 ? 880 : 660, 0.12);
    schedule(function () { countdown(n - 1, done); }, 1000);
  }

  function shootNext(first) {
    var i = nextIndex();
    if (i < 0) { enterReview(); return; }
    setStatus((total() > 1 ? 'Photo ' + (i + 1) + ' of ' + total() + '. ' : '') + 'Smile!');
    // The chosen timer counts down for the first photo; the rest follow 3 seconds apart.
    countdown(first ? state.timer : Math.min(3, state.timer), function () {
      if (!state.stream) return;
      snap(i);
      if (nextIndex() >= 0) schedule(function () { shootNext(false); }, 1100);
      else schedule(enterReview, 700);
    });
  }

  function snap(i) {
    var c = document.createElement('canvas');
    if (!grabInto(c, 1600, saveMirror())) return;
    state.photos[i] = c;
    state.bursts[i] = takeBurst();
    shutter();
    els.flash.classList.remove('is-on');
    void els.flash.offsetWidth;
    els.flash.classList.add('is-on');
  }

  function startShooting() {
    if (state.busy || !state.stream || state.phase !== 'shoot') return;
    unlockAudio();
    state.busy = true;
    els.capture.disabled = true;
    els.flip.disabled = true;
    shootNext(true);
  }
  els.capture.addEventListener('click', startShooting);

  // Hands-free: tap anywhere on the photo, or press Space / Enter, to start the countdown.
  // Handy when the phone is propped up and everyone is in the shot.
  var pinchedAt = 0;
  els.canvas.addEventListener('click', function () {
    if (state.view !== 'studio' || state.phase !== 'shoot' || state.mode !== 'camera') return;
    if (Date.now() - pinchedAt < 400) return; // that was a zoom pinch, not a tap
    startShooting();
  });
  document.addEventListener('keydown', function (e) {
    if (state.view !== 'studio' || state.phase !== 'shoot' || state.mode !== 'camera') return;
    if (e.key !== ' ' && e.key !== 'Enter') return;
    var t = e.target;
    if (t && t !== document.body && t !== els.canvas && /^(BUTTON|INPUT|SELECT|TEXTAREA|A|LABEL)$/.test(t.tagName)) return;
    e.preventDefault();
    startShooting();
  });

  els.flip.addEventListener('click', function () {
    if (state.busy) return;
    state.facing = state.facing === 'user' ? 'environment' : 'user';
    stopCamera();
    startCamera();
  });

  /* ---------- camera options ---------- */

  function syncOptions() {
    els.timers.forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-timer') === state.timer)); });
    els.mirror.checked = state.mirror;
    els.sound.setAttribute('aria-pressed', String(state.sound));
    els.sound.textContent = state.sound ? 'Sound on' : 'Sound off';
  }

  els.timers.forEach(function (b) {
    b.addEventListener('click', function () {
      state.timer = +b.getAttribute('data-timer');
      save('cwb-timer', state.timer);
      syncOptions();
    });
  });

  els.mirror.addEventListener('change', function () {
    state.mirror = els.mirror.checked;
    save('cwb-mirror', state.mirror);
  });

  els.sound.addEventListener('click', function () {
    state.sound = !state.sound;
    save('cwb-sound', state.sound);
    syncOptions();
    if (state.sound) { unlockAudio(); beep(880, 0.1); }
  });

  function setZoom(z) {
    state.zoom = clamp(Math.round(z * 100) / 100, 1, 3);
    els.zoom.value = String(state.zoom);
    els.zoom.setAttribute('aria-valuetext', state.zoom.toFixed(1) + ' times');
  }
  els.zoom.addEventListener('input', function () { setZoom(+els.zoom.value); });

  /* ---------- sound (off by default) ---------- */

  var audio = null;
  function unlockAudio() {
    if (!state.sound) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) audio = new AC();
    if (audio.state === 'suspended') audio.resume();
  }
  function beep(freq, dur) {
    if (!state.sound || !audio) return;
    var t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(audio.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  function shutter() {
    if (!state.sound || !audio) return;
    var len = Math.floor(audio.sampleRate * 0.12);
    var buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    var src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = buf;
    f.type = 'highpass';
    f.frequency.value = 1200;
    g.gain.value = 0.5;
    src.connect(f); f.connect(g); g.connect(audio.destination);
    src.start();
  }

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
          if (i >= 0) { state.photos[i] = c; state.bursts[i] = null; }
          draw();
        });
      });
    }, Promise.resolve()).then(function () {
      if (nextIndex() < 0) { enterReview(); return; }
      showPhase();
      setStatus('Now choose photo ' + (nextIndex() + 1) + ' of ' + total() + '.');
    }).catch(function () {
      setStatus('That file couldn’t be opened. Try a JPG or PNG photo.', true);
    });
  });

  els.clear.addEventListener('click', function () { enterStudio('upload'); });

  /* ================= decorate: retake, filters, stickers, message ================= */

  function updateRetakeBar() {
    var show = state.phase === 'review' && state.slotSel >= 0;
    els.retakeBar.hidden = !show;
    if (show) els.retake.textContent = total() === 1 ? 'Retake photo' : 'Retake photo ' + (state.slotSel + 1);
  }

  els.retake.addEventListener('click', function () {
    var i = state.slotSel;
    if (i < 0) return;
    state.photos[i] = null;
    state.bursts[i] = null;
    state.slotSel = -1;
    state.selected = -1;
    state.phase = 'shoot';
    showPhase();
    draw();
    if (state.mode === 'camera') startCamera();
    else {
      setStatus('Choose a new photo ' + (i + 1) + '.');
      els.file.click();
    }
  });

  function syncFilterChips() {
    $$('[data-filter]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === state.filter));
    });
  }

  C.FILTERS.forEach(function (f) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = f.name;
    b.setAttribute('data-filter', f.id);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      state.filter = f.id;
      syncFilterChips();
      draw();
    });
    els.filters.appendChild(b);
  });

  // Beauty level: the same choice appears in the camera options and while decorating.
  function syncBeautyChips() {
    $$('[data-beauty]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-beauty') === state.beauty));
    });
  }

  $$('[data-beauty-chips]').forEach(function (box) {
    C.BEAUTY.forEach(function (lv) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = lv.name;
      b.setAttribute('data-beauty', lv.id);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        state.beauty = lv.id;
        save('cwb-beauty', state.beauty);
        syncBeautyChips();
        if (state.view === 'studio' && state.phase === 'review') {
          setStatus(lv.id === 'off' ? 'Beauty off.' : 'Beauty: ' + lv.name + '.');
        }
        draw();
      });
      box.appendChild(b);
    });
  });
  syncBeautyChips();

  C.STICKERS.forEach(function (s) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sticker-btn';
    b.title = s.name;
    b.setAttribute('aria-label', 'Add ' + s.name);
    var c = document.createElement('canvas');
    c.width = c.height = 96;
    var g = c.getContext('2d');
    g.translate(48, 50);
    g.scale(s.prev || 0.4, s.prev || 0.4);
    C.drawSticker(g, { type: s.id, x: 0, y: 0, s: 1, rot: 0, text: s.text });
    b.appendChild(c);
    b.addEventListener('click', function () { addSticker(s); });
    els.stickers.appendChild(b);
  });

  function addSticker(s) {
    if (state.stickers.length >= MAX_STICKERS) {
      setStatus('That’s a lot of stickers! Remove one to add another.');
      return;
    }
    state.stickers.push({
      type: s.id,
      x: W / 2 + (Math.random() - 0.5) * 240,
      y: H / 2 + (Math.random() - 0.5) * 240,
      s: s.prev && s.prev < 0.3 ? 1 : 1.2,
      rot: 0,
      text: s.text,
      seed: 1 + Math.floor(Math.random() * 1000)
    });
    state.selected = state.stickers.length - 1;
    state.slotSel = -1;
    updateRetakeBar();
    updateStickerTools();
    draw();
    setStatus(s.name + ' added. Drag it into place.' + (s.text ? ' Type your own words below the stickers.' : ''));
  }

  var bubbleRow = $('[data-bubble-row]'), bubbleText = $('[data-bubble-text]');
  function updateStickerTools() {
    var st = state.stickers[state.selected];
    els.stickerTools.hidden = !(state.phase === 'review' && st);
    var isText = !!(st && st.text != null);
    bubbleRow.hidden = els.stickerTools.hidden || !isText;
    if (isText && document.activeElement !== bubbleText) bubbleText.value = st.text;
  }
  bubbleText.addEventListener('input', function () {
    var st = state.stickers[state.selected];
    if (!st || st.text == null) return;
    st.text = bubbleText.value;
    draw();
  });

  function stickerAction(act) {
    var st = state.stickers[state.selected];
    if (!st) return;
    if (act === 'smaller') st.s = clamp(st.s / 1.15, 0.35, 3.5);
    else if (act === 'bigger') st.s = clamp(st.s * 1.15, 0.35, 3.5);
    else if (act === 'rotate') st.rot += Math.PI / 12;
    else if (act === 'remove') {
      state.stickers.splice(state.selected, 1);
      state.selected = -1;
      updateStickerTools();
      setStatus('Sticker removed.');
    }
    draw();
  }

  $$('[data-sticker-act]').forEach(function (b) {
    b.addEventListener('click', function () { stickerAction(b.getAttribute('data-sticker-act')); });
  });

  els.message.addEventListener('input', function () {
    state.message = els.message.value;
    draw();
  });

  els.done.addEventListener('click', finish);

  /* ---------- touching the strip ---------- */

  function toXY(e) {
    var r = els.canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height];
  }
  function hitSticker(x, y) {
    for (var k = state.stickers.length - 1; k >= 0; k--) {
      var st = state.stickers[k];
      if (Math.hypot(x - st.x, y - st.y) < C.stickerRadius(st.type) * st.s) return k;
    }
    return -1;
  }
  function hitSlot(x, y) {
    var slots = LAYOUTS[state.layout].slots;
    for (var i = 0; i < slots.length; i++) {
      var r = slots[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
    }
    return -1;
  }

  var pointers = new Map(), drag = null, pinch = null;

  function twoPoints() { return Array.from(pointers.values()).slice(0, 2); }
  function startPinch() {
    var ps = twoPoints(), st = state.stickers[state.selected];
    pinch = {
      d0: Math.hypot(ps[1][0] - ps[0][0], ps[1][1] - ps[0][1]) || 1,
      a0: Math.atan2(ps[1][1] - ps[0][1], ps[1][0] - ps[0][0]),
      s0: state.phase === 'review' && st ? st.s : state.zoom,
      r0: st ? st.rot : 0
    };
    drag = null;
  }
  function doPinch() {
    var ps = twoPoints();
    var d = Math.hypot(ps[1][0] - ps[0][0], ps[1][1] - ps[0][1]);
    var a = Math.atan2(ps[1][1] - ps[0][1], ps[1][0] - ps[0][0]);
    var st = state.stickers[state.selected];
    if (state.phase === 'review' && st) {
      st.s = clamp(pinch.s0 * d / pinch.d0, 0.35, 3.5);
      st.rot = pinch.r0 + (a - pinch.a0);
      draw();
    } else if (state.phase === 'shoot') {
      setZoom(pinch.s0 * d / pinch.d0);
    }
  }

  els.canvas.addEventListener('pointerdown', function (e) {
    var p = toXY(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      if ((state.phase === 'review' && state.selected >= 0) || (state.phase === 'shoot' && state.stream)) startPinch();
      return;
    }
    if (state.phase !== 'review') return;
    var k = hitSticker(p[0], p[1]);
    if (k >= 0) {
      var st = state.stickers.splice(k, 1)[0]; // bring to front
      state.stickers.push(st);
      state.selected = state.stickers.length - 1;
      state.slotSel = -1;
      drag = { id: e.pointerId, dx: st.x - p[0], dy: st.y - p[1] };
      try { els.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    } else {
      state.selected = -1;
      state.slotSel = hitSlot(p[0], p[1]);
    }
    updateRetakeBar();
    updateStickerTools();
    draw();
  });

  els.canvas.addEventListener('pointermove', function (e) {
    if (!pointers.has(e.pointerId)) return;
    var p = toXY(e);
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size >= 2) { doPinch(); return; }
    if (drag && drag.id === e.pointerId) {
      var st = state.stickers[state.selected];
      if (!st) return;
      st.x = clamp(p[0] + drag.dx, 0, W);
      st.y = clamp(p[1] + drag.dy, 0, H);
      draw();
    }
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pinch) pinchedAt = Date.now();
    if (pointers.size < 2) pinch = null;
    if (drag && drag.id === e.pointerId) drag = null;
  }
  els.canvas.addEventListener('pointerup', endPointer);
  els.canvas.addEventListener('pointercancel', endPointer);

  els.canvas.addEventListener('wheel', function (e) {
    var st = state.stickers[state.selected];
    if (state.phase === 'review' && st) {
      e.preventDefault();
      st.s = clamp(st.s * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 0.35, 3.5);
      draw();
    } else if (state.phase === 'shoot' && state.stream) {
      e.preventDefault();
      setZoom(state.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
    }
  }, { passive: false });

  els.canvas.addEventListener('keydown', function (e) {
    if (state.phase !== 'review') return;
    var st = state.stickers[state.selected], big = e.shiftKey ? 40 : 12;
    if (e.key === 'Enter' || e.key === ' ') {
      if (!state.stickers.length) return;
      e.preventDefault();
      state.selected = (state.selected + 1) % state.stickers.length;
      updateStickerTools();
      draw();
      setStatus('Sticker ' + (state.selected + 1) + ' of ' + state.stickers.length + ' selected.');
      return;
    }
    if (e.key === 'Escape') { state.selected = -1; state.slotSel = -1; updateRetakeBar(); updateStickerTools(); draw(); return; }
    if (!st) return;
    var handled = true;
    if (e.key === 'ArrowLeft') st.x = clamp(st.x - big, 0, W);
    else if (e.key === 'ArrowRight') st.x = clamp(st.x + big, 0, W);
    else if (e.key === 'ArrowUp') st.y = clamp(st.y - big, 0, H);
    else if (e.key === 'ArrowDown') st.y = clamp(st.y + big, 0, H);
    else if (e.key === '+' || e.key === '=') st.s = clamp(st.s * 1.1, 0.35, 3.5);
    else if (e.key === '-' || e.key === '_') st.s = clamp(st.s / 1.1, 0.35, 3.5);
    else if (e.key === 'r' || e.key === 'R') st.rot += Math.PI / 12;
    else if (e.key === 'Delete' || e.key === 'Backspace') { stickerAction('remove'); }
    else handled = false;
    if (handled) { e.preventDefault(); draw(); }
  });

  /* ================= result ================= */

  function stamp() {
    var d = new Date(), pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }

  function canShareFile(f) {
    try { return !!(f && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; }
  }

  function gifReady() {
    return !!window.CWBGif && state.bursts.length > 0 && state.bursts.every(function (b) { return b && b.length >= 4; });
  }

  function finish() {
    var out = document.createElement('canvas');
    out.width = W; out.height = H;
    C.render(out.getContext('2d'), {
      theme: state.theme, layout: state.layout, photos: state.photos, filter: state.filter, beauty: state.beauty,
      stickers: state.stickers, message: state.message, t: reduceMotion.matches ? 0 : state.t
    });
    stopCamera();
    state.busy = false;
    setStatus('Developing your strip…');
    out.toBlob(function (blob) {
      if (!blob) { setStatus('Sorry, something went wrong making your strip. Please try again.', true); return; }
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
      if (state.gifUrl) URL.revokeObjectURL(state.gifUrl);
      state.gifUrl = null;
      state.gifFile = null;
      state.resultUrl = URL.createObjectURL(blob);
      var name = C.CONFIG.fileName + '-' + stamp() + '.jpg';
      els.resultImg.src = state.resultUrl;
      els.resultImg.alt = 'Your ' + themeName() + ' photo strip';
      els.download.href = state.resultUrl;
      els.download.setAttribute('download', name);
      els.again.setAttribute('href', '#/' + state.mode);
      state.file = null;
      try { state.file = new File([blob], name, { type: 'image/jpeg' }); } catch (e) { /* old browser */ }
      els.share.hidden = !canShareFile(state.file);
      makeStory(out);
      els.gif.hidden = !gifReady();
      els.gif.disabled = false;
      els.gifDownload.hidden = true;
      els.gifShare.hidden = true;
      els.gifStatus.textContent = '';
      els.iosHint.hidden = !isIOS;
      location.hash = '#/result';
    }, 'image/jpeg', 0.92);
  }

  // Story size (9:16, 1080×1920): the strip on a soft blurred copy of itself, with the name above.
  // Fits Instagram, Facebook and Messenger Stories without cropping.
  var story = { url: null, file: null };
  var storyBtn = $('[data-story]');
  function makeStory(strip) {
    var SW = 1080, SH = 1920;
    var c = document.createElement('canvas');
    c.width = SW; c.height = SH;
    var g = c.getContext('2d');
    // blurred background: shrink to a few pixels, then stretch back up (works in every browser)
    var tiny = document.createElement('canvas');
    tiny.width = 27; tiny.height = 48;
    var tg = tiny.getContext('2d');
    var sc = Math.max(27 / W, 48 / H);
    tg.drawImage(strip, (27 - W * sc) / 2, (48 - H * sc) / 2, W * sc, H * sc);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(tiny, 0, 0, SW, SH);
    g.fillStyle = 'rgba(20, 26, 44, .28)';
    g.fillRect(0, 0, SW, SH);
    // the strip on a white photo card
    var sw = 900, sh = sw * H / W, sx = (SW - sw) / 2, sy = 390;
    g.save();
    g.translate(SW / 2, sy + sh / 2);
    g.rotate(-0.025);
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 50; g.shadowOffsetY = 18;
    g.fillStyle = '#ffffff';
    g.fillRect(-sw / 2 - 18, -sh / 2 - 18, sw + 36, sh + 36);
    g.shadowColor = 'transparent';
    g.drawImage(strip, -sw / 2, -sh / 2, sw, sh);
    g.restore();
    // name and tagline
    var hand = '"Gaegu", "Comic Sans MS", cursive';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.font = '700 104px ' + hand;
    g.lineWidth = 12; g.strokeStyle = '#3b4a52'; g.strokeText('TwinkleTakes ✦', SW / 2, 260);
    g.fillStyle = '#ffffff'; g.fillText('TwinkleTakes ✦', SW / 2, 260);
    g.font = '700 50px ' + hand;
    g.lineWidth = 9; g.strokeText('Capture a Little Christmas Magic', SW / 2, sy + sh + 140);
    g.fillText('Capture a Little Christmas Magic', SW / 2, sy + sh + 140);

    if (story.url) URL.revokeObjectURL(story.url);
    story.url = null; story.file = null;
    storyBtn.hidden = true;
    c.toBlob(function (blob) {
      if (!blob) return;
      var name = C.CONFIG.fileName + '-story-' + stamp() + '.jpg';
      story.url = URL.createObjectURL(blob);
      try { story.file = new File([blob], name, { type: 'image/jpeg' }); } catch (e) { story.file = null; }
      storyBtn.href = story.url;
      storyBtn.setAttribute('download', name);
      storyBtn.hidden = false;
    }, 'image/jpeg', 0.9);
  }
  // On phones that can share files, the Story button opens the share sheet (Instagram, Facebook, Messenger…).
  storyBtn.addEventListener('click', function (e) {
    if (!canShareFile(story.file)) return; // plain download
    e.preventDefault();
    navigator.share({ files: [story.file], title: 'My Christmas Story' }).catch(function () { /* cancelled */ });
  });

  els.share.addEventListener('click', function () {
    if (!state.file) return;
    navigator.share({ files: [state.file], title: 'My Christmas photo strip' }).catch(function () { /* cancelled */ });
  });

  // Boomerang GIF: the frames just before each photo, played forwards then backwards.
  els.gif.addEventListener('click', function () {
    if (!gifReady()) return;
    els.gif.disabled = true;
    els.gifStatus.textContent = 'Making your GIF…';
    setTimeout(function () {
      var n = Math.min.apply(null, state.bursts.map(function (b) { return b.length; }));
      var seq = [], k;
      for (k = 0; k < n; k++) seq.push(k);
      for (k = n - 2; k > 0; k--) seq.push(k);
      var gw = 540, gh = 675;
      var c = document.createElement('canvas');
      c.width = gw; c.height = gh;
      var g = c.getContext('2d', { willReadFrequently: true });
      var frames = seq.map(function (f, idx) {
        g.setTransform(gw / W, 0, 0, gh / H, 0, 0);
        C.render(g, {
          theme: state.theme, layout: state.layout,
          photos: state.bursts.map(function (b) { return b[f]; }),
          filter: state.filter, beauty: state.beauty, stickers: state.stickers, message: state.message,
          t: reduceMotion.matches ? 0 : idx * 0.12
        });
        g.setTransform(1, 0, 0, 1, 0, 0);
        return g.getImageData(0, 0, gw, gh);
      });
      window.CWBGif.encode(frames, gw, gh, 10).then(function (blob) {
        state.gifUrl = URL.createObjectURL(blob);
        var name = C.CONFIG.fileName + '-' + stamp() + '.gif';
        try { state.gifFile = new File([blob], name, { type: 'image/gif' }); } catch (e) { state.gifFile = null; }
        els.gifDownload.href = state.gifUrl;
        els.gifDownload.setAttribute('download', name);
        els.gifDownload.hidden = false;
        els.gifShare.hidden = !canShareFile(state.gifFile);
        els.gif.hidden = true;
        els.resultImg.src = state.gifUrl;
        els.resultImg.alt = 'Your animated ' + themeName() + ' photo strip';
        els.gifStatus.textContent = 'Your GIF is ready!';
      }).catch(function () {
        els.gif.disabled = false;
        els.gifStatus.textContent = 'Sorry, the GIF couldn’t be made on this device.';
      });
    }, 30);
  });

  els.gifShare.addEventListener('click', function () {
    if (!state.gifFile) return;
    navigator.share({ files: [state.gifFile], title: 'My Christmas photo GIF' }).catch(function () { /* cancelled */ });
  });

  /* ================= lifecycle ================= */

  document.addEventListener('visibilitychange', function () {
    if (state.view !== 'studio' || state.mode !== 'camera' || state.phase !== 'shoot') return;
    if (document.hidden) {
      leaveStudio();
      els.capture.disabled = true;
    } else if (nextIndex() >= 0) {
      startCamera();
    }
  });
  window.addEventListener('pagehide', stopCamera);
  window.addEventListener('hashchange', route);

  syncLayout();
  syncOptions();
  applyTheme(false);
  route();
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 36px Gaegu').then(function () {
      drawPreview();
      if (state.view === 'studio' && !state.stream) draw();
    }).catch(function () {});
  }
})();
