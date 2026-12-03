/* public/qr.js — tiny self-contained QR Code Model 2 encoder (byte mode, ECC L).
   No CDN, no external API, no image requests: the profile QR is generated locally
   from the real profile URL and rendered as inline SVG with VortexGram colors. */
(function () {
  'use strict';

  // Version 1..10, ECC level L. [totalCodewords, dataCodewords, eccPerBlock, blocks]
  var CAP = [
    [26, 19, 7, 1], [44, 34, 10, 1], [70, 55, 15, 1], [100, 80, 20, 1],
    [134, 108, 26, 1], [172, 136, 18, 2], [196, 156, 20, 2], [242, 194, 24, 2],
    [292, 232, 30, 2], [346, 274, 18, 4]
  ];
  var ALIGN = [
    [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
  ];

  function gfMul(a, b) {
    var p = 0;
    for (var i = 0; i < 8; i++) {
      if (b & 1) p ^= a;
      var hi = a & 0x80;
      a = (a << 1) & 0xff;
      if (hi) a ^= 0x1d;
      b >>= 1;
    }
    return p;
  }
  var POW = new Uint8Array(512);
  (function () { var x = 1; for (var i = 0; i < 512; i++) { POW[i] = x; x = gfMul(x, 2); } })();

  function genPoly(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var next = new Array(g.length + 1).fill(0);
      for (var j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= g[j] ? gfMul(g[j], POW[i]) : 0;
      }
      g = next;
    }
    return g;
  }
  function eccFor(data, n) {
    var gen = genPoly(n);
    var res = new Array(n).fill(0);
    for (var k = 0; k < data.length; k++) {
      var factor = data[k] ^ res[0];
      res.shift(); res.push(0);
      for (var i = 0; i < n; i++) res[i] ^= gfMul(gen[i + 1], factor);
    }
    return res;
  }
  function bitLen(v) { var n = 0; while (v) { n++; v >>>= 1; } return n; }
  function bchFormat(data) {
    var d = data << 10;
    while (bitLen(d) >= 11) d ^= 0x537 << (bitLen(d) - 11);
    return ((data << 10) | d) ^ 0x5412;
  }
  function bchVersion(v) {
    var d = v << 12;
    while (bitLen(d) >= 13) d ^= 0x1f25 << (bitLen(d) - 13);
    return (v << 12) | d;
  }

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else { out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
    }
    return out;
  }

  function makeMatrix(text) {
    var bytes = utf8Bytes(String(text));
    var ver = 0;
    for (var v = 1; v <= 10; v++) {
      var capCheck = CAP[v - 1];
      var need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8;
      if (need <= capCheck[1] * 8) { ver = v; break; }
    }
    if (!ver) throw new Error('QR payload too long');
    var cap = CAP[ver - 1];
    var dataCap = cap[1], eccLen = cap[2], blocks = cap[3];
    var dataBlocks = new Array(blocks);
    for (var b = 0; b < blocks; b++) dataBlocks[b] = [];
    var shortBlock = Math.floor(dataCap / blocks);
    var longBlocks = dataCap % blocks;
    for (var b2 = 0; b2 < blocks; b2++) dataBlocks[b2] = new Array(shortBlock + (b2 >= blocks - longBlocks ? 1 : 0));

    var bits = [];
    function pushBits(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    pushBits(4, 4);
    pushBits(bytes.length, ver < 10 ? 8 : 16);
    for (var bi = 0; bi < bytes.length; bi++) pushBits(bytes[bi], 8);
    var totalDataBits = dataCap * 8;
    for (var t = 0; t < 4 && bits.length < totalDataBits; t++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var dataBytes = [];
    for (var q = 0; q < bits.length; q += 8) {
      var byte = 0; for (var k2 = 0; k2 < 8; k2++) byte = (byte << 1) | bits[q + k2];
      dataBytes.push(byte);
    }
    var pad = [0xec, 0x11], pi = 0;
    while (dataBytes.length < dataCap) dataBytes.push(pad[pi++ % 2]);
    var off = 0;
    for (var b3 = 0; b3 < blocks; b3++) { for (var x = 0; x < dataBlocks[b3].length; x++) dataBlocks[b3][x] = dataBytes[off++]; }
    var eccBlocks = dataBlocks.map(function (d) { return eccFor(d, eccLen); });
    var interleaved = [];
    var maxData = Math.max.apply(null, dataBlocks.map(function (d) { return d.length; }));
    for (var c = 0; c < maxData; c++) for (var b4 = 0; b4 < blocks; b4++) if (c < dataBlocks[b4].length) interleaved.push(dataBlocks[b4][c]);
    for (var e = 0; e < eccLen; e++) for (var b5 = 0; b5 < blocks; b5++) interleaved.push(eccBlocks[b5][e]);

    var size = 17 + 4 * ver;
    var m = [];
    for (var r = 0; r < size; r++) m.push(new Array(size).fill(null));
    function setFn(r, c, val) { if (r >= 0 && r < size && c >= 0 && c < size) m[r][c] = val ? 1 : 0; }

    // finders + separators
    [[0, 0], [size - 7, 0], [0, size - 7]].forEach(function (p) {
      var br = p[0], bc = p[1];
      for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
        var rr = br + dr, cc = bc + dc;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        var inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        var dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(rr, cc, dark);
      }
    });
    // timing
    for (var i2 = 8; i2 < size - 8; i2++) { setFn(6, i2, i2 % 2 === 0); setFn(i2, 6, i2 % 2 === 0); }
    // alignment
    var ac = ALIGN[ver - 1];
    for (var ai = 0; ai < ac.length; ai++) for (var aj = 0; aj < ac.length; aj++) {
      var ar = ac[ai], col = ac[aj];
      if ((ar === 6 && col === 6) || (ar === 6 && col === size - 7) || (ar === size - 7 && col === 6)) continue;
      for (var dr2 = -2; dr2 <= 2; dr2++) for (var dc2 = -2; dc2 <= 2; dc2++) {
        setFn(ar + dr2, col + dc2, Math.max(Math.abs(dr2), Math.abs(dc2)) !== 1);
      }
    }
    // format reserve + dark module
    for (var fi = 0; fi <= 8; fi++) {
      if (m[8][fi] === null) setFn(8, fi, 0);
      if (m[fi][8] === null) setFn(fi, 8, 0);
      if (m[size - 1 - fi][8] === null) setFn(size - 1 - fi, 8, 0);
      if (m[8][size - 1 - fi] === null) setFn(8, size - 1 - fi, 0);
    }
    setFn(size - 8, 8, 1);
    if (ver >= 7) {
      for (var vr = 0; vr < 6; vr++) for (var vc = 0; vc < 3; vc++) {
        var vbit = (bchVersion(ver) >> (vr * 3 + vc)) & 1;
        setFn(size - 11 + vc, vr, vbit);
        setFn(vr, size - 11 + vc, vbit);
      }
    }

    // Function modules must never be masked.
    var fnMask = m.map(function (row) { return row.map(function (v) { return v !== null; }); });

    // data placement
    var bitIdx = 0;
    var upward = true;
    for (var col2 = size - 1; col2 > 0; col2 -= 2) {
      if (col2 === 6) col2 = 5;
      for (var step = 0; step < size; step++) {
        var row = upward ? size - 1 - step : step;
        for (var dcol = 0; dcol < 2; dcol++) {
          var cc2 = col2 - dcol;
          if (m[row][cc2] !== null) continue;
          var bit = bitIdx < interleaved.length * 8 ? (interleaved[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1 : 0;
          m[row][cc2] = bit;
          bitIdx++;
        }
      }
      upward = !upward;
    }

    function maskFn(mask, r, c) {
      switch (mask) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return (r * c) % 2 + (r * c) % 3 === 0;
        case 6: return ((r * c) % 2 + (r * c) % 3) % 2 === 0;
        default: return ((r + c) % 2 + (r * c) % 3) % 2 === 0;
      }
    }
    function penalty(mat) {
      var score = 0, n = mat.length;
      function runScore(vals) {
        var run = 1;
        for (var i = 1; i <= vals.length; i++) {
          if (i < vals.length && vals[i] === vals[i - 1]) { run++; continue; }
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      for (var r = 0; r < n; r++) { runScore(mat[r]); var colv = []; for (var c = 0; c < n; c++) colv.push(mat[r][c]); runScore(colv); }
      for (var r2 = 0; r2 < n - 1; r2++) for (var c2 = 0; c2 < n - 1; c2++) {
        var v = mat[r2][c2];
        if (v === mat[r2][c2 + 1] && v === mat[r2 + 1][c2] && v === mat[r2 + 1][c2 + 1]) score += 3;
      }
      var dark = 0;
      for (var r3 = 0; r3 < n; r3++) for (var c3 = 0; c3 < n; c3++) dark += mat[r3][c3] ? 1 : 0;
      score += Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
      return score;
    }
    var best = null, bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var cand = m.map(function (row, r) { return row.map(function (v, c) { return v ^ ((!fnMask[r][c] && maskFn(mask, r, c)) ? 1 : 0); }); });
      // write format info for this mask
      var fmt = bchFormat((1 << 3) | mask); // ECC L
      for (var i3 = 0; i3 < 15; i3++) {
        var bitv = (fmt >> i3) & 1;
        if (i3 < 6) cand[8][i3] = bitv;
        else if (i3 < 8) cand[8][i3 + 1] = bitv;
        else if (i3 === 8) cand[7][8] = bitv;
        else cand[14 - i3][8] = bitv;
        if (i3 < 8) cand[size - 1 - i3][8] = bitv;
        else cand[8][size - 15 + i3] = bitv;
      }
      cand[size - 8][8] = 1;
      var sc = penalty(cand);
      if (sc < bestScore) { bestScore = sc; best = cand; }
    }
    return { modules: best, size: size, version: ver, payload: String(text) };
  }

  function svg(text, opts) {
    opts = opts || {};
    var qr = makeMatrix(text);
    var unit = opts.unit || 4, quiet = opts.quiet == null ? 4 : opts.quiet;
    var dim = (qr.size + quiet * 2) * unit;
    var dark = opts.dark || '#0D0D0F', light = opts.light || '#ffffff';
    var gradId = 'vxg' + Math.random().toString(36).slice(2, 8);
    var parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + dim + '" height="' + dim + '" viewBox="0 0 ' + dim + ' ' + dim + '" role="img" aria-label="QR پروفایل">'];
    parts.push('<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C5CFC"/><stop offset="1" stop-color="#00D4FF"/></linearGradient></defs>');
    parts.push('<rect width="' + dim + '" height="' + dim + '" rx="' + (unit * 2) + '" fill="' + light + '"/>');
    for (var r = 0; r < qr.size; r++) for (var c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) parts.push('<rect x="' + ((c + quiet) * unit) + '" y="' + ((r + quiet) * unit) + '" width="' + unit + '" height="' + unit + '" rx="' + (unit * 0.28) + '" fill="url(#' + gradId + ')"/>');
    }
    var cx = dim / 2, cs = unit * 3.4;
    parts.push('<rect x="' + (cx - cs / 2) + '" y="' + (cx - cs / 2) + '" width="' + cs + '" height="' + cs + '" rx="' + (cs * 0.3) + '" fill="' + light + '" stroke="#7C5CFC" stroke-width="' + (unit * 0.5) + '"/>');
    parts.push('<circle cx="' + cx + '" cy="' + cx + '" r="' + (cs * 0.22) + '" fill="#00D4FF"/>');
    parts.push('</svg>');
    return { html: parts.join(''), matrix: qr.modules, version: qr.version };
  }

  window.VXQR = { svg: svg, encode: makeMatrix };
})();
