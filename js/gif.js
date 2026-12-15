/*
 * Christmas Wonderland Booth: a tiny animated-GIF encoder.
 * Fixed 252-colour palette with ordered dithering, standard LZW compression.
 * Runs on the visitor's device; nothing is uploaded.
 */
(function () {
  'use strict';

  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function palette() {
    var p = new Uint8Array(768), i = 0;
    for (var r = 0; r < 6; r++) {
      for (var g = 0; g < 7; g++) {
        for (var b = 0; b < 6; b++) {
          p[i++] = r * 51; p[i++] = Math.round(g * 42.5); p[i++] = b * 51;
        }
      }
    }
    return p;
  }

  function quantize(img, w, h) {
    var d = img.data, out = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var o = y * w + x, q = o * 4;
        var t = BAYER[((y & 3) << 2) | (x & 3)] / 16 - 0.5;
        var r = Math.round((d[q] + t * 51) / 51);
        var g = Math.round((d[q + 1] + t * 42.5) / 42.5);
        var b = Math.round((d[q + 2] + t * 51) / 51);
        r = r < 0 ? 0 : r > 5 ? 5 : r;
        g = g < 0 ? 0 : g > 6 ? 6 : g;
        b = b < 0 ? 0 : b > 5 ? 5 : b;
        out[o] = r * 42 + g * 6 + b;
      }
    }
    return out;
  }

  function Writer() { this.buf = new Uint8Array(1 << 20); this.len = 0; }
  Writer.prototype.byte = function (v) {
    if (this.len >= this.buf.length) {
      var n = new Uint8Array(this.buf.length * 2);
      n.set(this.buf);
      this.buf = n;
    }
    this.buf[this.len++] = v;
  };
  Writer.prototype.bytes = function (a) { for (var i = 0; i < a.length; i++) this.byte(a[i]); };
  Writer.prototype.u16 = function (v) { this.byte(v & 255); this.byte((v >> 8) & 255); };
  Writer.prototype.str = function (s) { for (var i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); };

  function lzw(out, px, minSize) {
    out.byte(minSize);
    var clear = 1 << minSize, eoi = clear + 1, size = 0, next = 0, dict = new Map();
    var block = new Uint8Array(255), bl = 0, cur = 0, bits = 0;

    function flushBlock() {
      if (!bl) return;
      out.byte(bl);
      for (var i = 0; i < bl; i++) out.byte(block[i]);
      bl = 0;
    }
    function put(code) {
      // The decoder widens its codes one step later than the encoder adds entries.
      if (next > (1 << size) && size < 12) size++;
      cur |= code << bits;
      bits += size;
      while (bits >= 8) {
        block[bl++] = cur & 255;
        cur >>>= 8;
        bits -= 8;
        if (bl === 255) flushBlock();
      }
    }
    function reset() { dict.clear(); size = minSize + 1; next = eoi + 1; }

    reset();
    put(clear);
    var prefix = px[0];
    for (var i = 1; i < px.length; i++) {
      var k = px[i], key = (prefix << 8) | k, c = dict.get(key);
      if (c !== undefined) { prefix = c; continue; }
      put(prefix);
      dict.set(key, next++);
      if (next === 4096) { put(clear); reset(); }
      prefix = k;
    }
    put(prefix);
    put(eoi);
    if (bits > 0) { block[bl++] = cur & 255; if (bl === 255) flushBlock(); }
    flushBlock();
    out.byte(0);
  }

  // frames: ImageData[] of the same size. delay: hundredths of a second per frame.
  function encode(frames, w, h, delay) {
    return new Promise(function (resolve, reject) {
      try {
        var out = new Writer();
        out.str('GIF89a');
        out.u16(w); out.u16(h);
        out.byte(0xF7); out.byte(0); out.byte(0);
        out.bytes(palette());
        out.byte(0x21); out.byte(0xFF); out.byte(11); out.str('NETSCAPE2.0');
        out.byte(3); out.byte(1); out.u16(0); out.byte(0); // loop forever
      } catch (e) { reject(e); return; }

      var i = 0;
      (function step() {
        try {
          if (i >= frames.length) {
            out.byte(0x3B);
            resolve(new Blob([out.buf.subarray(0, out.len)], { type: 'image/gif' }));
            return;
          }
          out.byte(0x21); out.byte(0xF9); out.byte(4); out.byte(0x04); out.u16(delay); out.byte(0); out.byte(0);
          out.byte(0x2C); out.u16(0); out.u16(0); out.u16(w); out.u16(h); out.byte(0);
          lzw(out, quantize(frames[i], w, h), 8);
          i++;
          setTimeout(step, 0); // keep the page responsive between frames
        } catch (e) { reject(e); }
      })();
    });
  }

  window.CWBGif = { encode: encode };
})();
