/*
 * Christmas Wonderland: snowfall
 * One canvas, a modest number of flakes, paused when the tab is hidden,
 * and switched off completely for visitors who prefer reduced motion.
 */
(function () {
  'use strict';

  var canvas = document.getElementById('snow');
  if (!canvas || !canvas.getContext) return;

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var ctx = canvas.getContext('2d');
  var flakes = [];
  var width = 0, height = 0, dpr = 1;
  var running = false;
  var rafId = 0;
  var last = 0;
  var wind = 0;

  function makeFlake(randomY) {
    var depth = Math.random(); // 0 = far, 1 = near
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -10 - Math.random() * 40,
      r: 0.8 + depth * 2.6,
      speed: 18 + depth * 46,   // px per second
      sway: 10 + Math.random() * 26,
      phase: Math.random() * Math.PI * 2,
      freq: 0.4 + Math.random() * 0.9,
      alpha: 0.35 + depth * 0.55
    };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fewer flakes on small screens to save battery.
    var target = Math.round(Math.min(90, Math.max(30, width / 16)));
    while (flakes.length < target) flakes.push(makeFlake(true));
    flakes.length = target;
  }

  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    wind = Math.sin(now / 7000) * 14;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#b3cadb'; // soft blue so flakes show on the cream page

    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.phase += f.freq * dt;
      f.y += f.speed * dt;
      f.x += (Math.sin(f.phase) * f.sway * 0.6 + wind) * dt;

      if (f.y > height + 10) { flakes[i] = makeFlake(false); continue; }
      if (f.x > width + 10) f.x = -10;
      else if (f.x < -10) f.x = width + 10;

      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running || motionQuery.matches || document.hidden) return;
    running = true;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  function clear() { ctx.clearRect(0, 0, width, height); }

  resize();
  start();

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 150);
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else start();
  });

  var onMotionChange = function () {
    if (motionQuery.matches) { stop(); clear(); } else start();
  };
  if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
  else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
})();
