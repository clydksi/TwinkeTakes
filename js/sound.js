/*
 * Christmas Wonderland: sound
 * Background music and small sound effects, all synthesised in the browser with the
 * Web Audio API, so there are no audio files to license or download.
 * The melody is "Jingle Bells" (James Lord Pierpont, 1857), which is in the public domain.
 * Sound is OFF until the visitor presses the music button. It never autoplays.
 */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var musicBus = null;
  var sfxBus = null;
  var enabled = false;
  var listeners = [];

  var BPM = 116;
  var BEAT = 60 / BPM;
  var LOOP_BEATS = 66; // 16 bars of 4 beats + a short breath before repeating

  // [midi note, length in beats]
  var E = 76, G = 79, C = 72, D = 74, F = 77;
  var melody = [
    [E, 1], [E, 1], [E, 2],
    [E, 1], [E, 1], [E, 2],
    [E, 1], [G, 1], [C, 1.5], [D, 0.5],
    [E, 4],
    [F, 1], [F, 1], [F, 1.5], [F, 0.5],
    [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
    [E, 1], [D, 1], [D, 1], [E, 1],
    [D, 2], [G, 2],
    [E, 1], [E, 1], [E, 2],
    [E, 1], [E, 1], [E, 2],
    [E, 1], [G, 1], [C, 1.5], [D, 0.5],
    [E, 4],
    [F, 1], [F, 1], [F, 1], [F, 1],
    [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
    [G, 1], [G, 1], [F, 1], [D, 1],
    [C, 4]
  ];
  // One chord root per bar (C3 = 48)
  var bars = [48, 48, 48, 48, 53, 48, 50, 55, 48, 48, 48, 48, 53, 48, 55, 48];

  // Build the event list once.
  var events = [];
  (function build() {
    var t = 0;
    melody.forEach(function (n) {
      events.push({ beat: t, midi: n[0], len: n[1], vel: 0.32, voice: 'bell' });
      t += n[1];
    });
    bars.forEach(function (root, i) {
      events.push({ beat: i * 4, midi: root, len: 2, vel: 0.22, voice: 'bass' });
      events.push({ beat: i * 4 + 2, midi: root + 7, len: 2, vel: 0.14, voice: 'bass' });
    });
    events.sort(function (a, b) { return a.beat - b.beat; });
  })();

  var timer = null;
  var loopStart = 0;
  var cursor = 0;

  function freq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.9;
    sfxBus.connect(master);
    return ctx;
  }

  // A soft music-box bell: fundamental + a quiet upper partial, fast attack, long decay.
  function bell(f, when, vel, decay, bus) {
    var partials = [[1, 1], [2.76, 0.18], [5.4, 0.05]];
    partials.forEach(function (p) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vel * p[1], when + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay / p[0]);
      o.connect(g).connect(bus);
      o.start(when);
      o.stop(when + decay + 0.1);
    });
  }

  function bass(f, when, vel, len) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vel, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + len * BEAT * 0.95);
    o.connect(g).connect(musicBus);
    o.start(when);
    o.stop(when + len * BEAT);
  }

  function schedule() {
    var horizon = ctx.currentTime + 0.25;
    while (true) {
      if (cursor >= events.length) {
        cursor = 0;
        loopStart += LOOP_BEATS * BEAT;
      }
      var ev = events[cursor];
      var when = loopStart + ev.beat * BEAT;
      if (when > horizon) break;
      if (when >= ctx.currentTime - 0.05) {
        if (ev.voice === 'bell') bell(freq(ev.midi), when, ev.vel, 1.6, musicBus);
        else bass(freq(ev.midi), when, ev.vel, ev.len);
      }
      cursor++;
    }
  }

  function startMusic() {
    if (timer) return;
    loopStart = ctx.currentTime + 0.15;
    cursor = 0;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    musicBus.gain.exponentialRampToValueAtTime(0.55, ctx.currentTime + 1.2);
    schedule();
    timer = setInterval(schedule, 60);
  }

  function stopMusic() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    var now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setValueAtTime(Math.max(musicBus.gain.value, 0.0001), now);
    musicBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  }

  function setEnabled(on) {
    on = !!on;
    if (on && !ensureContext()) return; // Web Audio not supported
    enabled = on;
    if (on) {
      if (ctx.state === 'suspended') ctx.resume();
      startMusic();
    } else if (ctx) {
      stopMusic();
    }
    listeners.forEach(function (fn) { fn(enabled); });
  }

  // Pause the music while the tab is hidden; resume when the visitor comes back.
  document.addEventListener('visibilitychange', function () {
    if (!ctx || !enabled) return;
    if (document.hidden) { stopMusic(); ctx.suspend(); }
    else { ctx.resume(); startMusic(); }
  });

  // --- Sound effects (only when sound is on) ---
  var pentatonic = [72, 74, 76, 79, 81, 84, 86, 88];

  function sfxReady() { return enabled && ctx && ctx.state === 'running'; }

  window.CW = window.CW || {};
  window.CW.sound = {
    isEnabled: function () { return enabled; },
    toggle: function () { setEnabled(!enabled); return enabled; },
    set: setEnabled,
    onChange: function (fn) { listeners.push(fn); },

    chime: function (index) {
      if (!sfxReady()) return;
      var midi = pentatonic[(index || 0) % pentatonic.length];
      var t = ctx.currentTime + 0.01;
      bell(freq(midi), t, 0.35, 2.2, sfxBus);
      bell(freq(midi + 12), t + 0.06, 0.12, 1.4, sfxBus);
    },

    sparkle: function () {
      if (!sfxReady()) return;
      var t = ctx.currentTime + 0.01;
      [84, 88, 91, 96].forEach(function (m, i) { bell(freq(m), t + i * 0.07, 0.18, 0.9, sfxBus); });
    },

    tick: function () {
      if (!sfxReady()) return;
      bell(freq(81), ctx.currentTime + 0.01, 0.15, 0.25, sfxBus);
    },

    shutter: function () {
      if (!sfxReady()) return;
      var len = 0.12;
      var buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) {
        var env = i < data.length * 0.3 ? 1 : Math.pow(1 - (i - data.length * 0.3) / (data.length * 0.7), 3);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      var src = ctx.createBufferSource();
      var filter = ctx.createBiquadFilter();
      var g = ctx.createGain();
      src.buffer = buffer;
      filter.type = 'bandpass';
      filter.frequency.value = 2400;
      g.gain.value = 0.5;
      src.connect(filter).connect(g).connect(sfxBus);
      src.start();
    }
  };
})();
