// Minimal zero-dependency QR Code Model 2 SVG generator (Byte mode, EC Level M, Versions 1-11).
// Exposes window.InnovateXQR.svg(text, sizePx) returning a crisp SVG string for UPI payment intents.
(function (root) {
  'use strict';

  // ISO/IEC 18004 EC Level M tables for Versions 1..11:
  // [version, totalCodewords, ecPerBlock, [[blockCount, dataCodewords], ...], alignPositions, remainderBits]
  var SPECS = [
    null,
    [1,  26,  10, [[1, 16]],           [],           0],
    [2,  44,  16, [[1, 28]],           [6, 18],      7],
    [3,  70,  26, [[1, 44]],           [6, 22],      7],
    [4,  100, 18, [[2, 32]],           [6, 26],      7],
    [5,  134, 24, [[2, 43]],           [6, 30],      7],
    [6,  172, 16, [[4, 27]],           [6, 34],      7],
    [7,  196, 18, [[4, 31]],           [6, 22, 38],  0],
    [8,  242, 22, [[2, 38], [2, 39]],  [6, 24, 42],  0],
    [9,  292, 22, [[3, 36], [2, 37]],  [6, 26, 46],  0],
    [10, 346, 26, [[4, 43], [1, 44]],  [6, 28, 50],  0],
    [11, 404, 30, [[1, 50], [4, 51]],  [6, 30, 54],  0]
  ];

  // GF(256) arithmetic with primitive polynomial 0x11D
  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function initGf() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    var gen = rsGenerator(ecCount);
    var res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (var i = 0; i < data.length; i++) {
      var coef = res[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return new Uint8Array(out);
  }

  function chooseSpec(byteLen) {
    for (var v = 1; v < SPECS.length; v++) {
      var s = SPECS[v];
      var dataBytes = 0;
      for (var i = 0; i < s[3].length; i++) dataBytes += s[3][i][0] * s[3][i][1];
      var headerBits = 4 + (v >= 10 ? 16 : 8);
      if (headerBits + byteLen * 8 <= dataBytes * 8) return { spec: s, dataBytes: dataBytes };
    }
    throw new Error('QR payload too long (' + byteLen + ' bytes)');
  }

  function encodeData(bytes, version, dataBytes) {
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }
    pushBits(0x4, 4); // Byte mode
    pushBits(bytes.length, version >= 10 ? 16 : 8);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    var capBits = dataBytes * 8;
    var term = Math.min(4, capBits - bits.length);
    for (var t = 0; t < term; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var out = new Uint8Array(dataBytes);
    for (var idx = 0; idx < bits.length / 8; idx++) {
      var b = 0;
      for (var k = 0; k < 8; k++) b = (b << 1) | bits[idx * 8 + k];
      out[idx] = b;
    }
    var pad = [0xec, 0x11];
    for (var p = bits.length / 8, pi = 0; p < dataBytes; p++, pi++) out[p] = pad[pi & 1];
    return out;
  }

  function interleave(data, spec) {
    var ecCount = spec[2];
    var groups = spec[3];
    var dataBlocks = [];
    var ecBlocks = [];
    var offset = 0;
    for (var g = 0; g < groups.length; g++) {
      var count = groups[g][0], len = groups[g][1];
      for (var i = 0; i < count; i++) {
        var blk = data.slice(offset, offset + len);
        offset += len;
        dataBlocks.push(blk);
        ecBlocks.push(rsEncode(blk, ecCount));
      }
    }
    var maxDataLen = 0;
    for (var d = 0; d < dataBlocks.length; d++) {
      if (dataBlocks[d].length > maxDataLen) maxDataLen = dataBlocks[d].length;
    }
    var out = [];
    for (var col = 0; col < maxDataLen; col++) {
      for (var r = 0; r < dataBlocks.length; r++) {
        if (col < dataBlocks[r].length) out.push(dataBlocks[r][col]);
      }
    }
    for (var ecol = 0; ecol < ecCount; ecol++) {
      for (var er = 0; er < ecBlocks.length; er++) out.push(ecBlocks[er][ecol]);
    }
    return out;
  }

  function makeMatrix(size) {
    var m = [];
    var f = [];
    for (var y = 0; y < size; y++) {
      m.push(new Int8Array(size));
      f.push(new Uint8Array(size));
    }
    return { m: m, f: f, size: size };
  }

  function setFunc(grid, x, y, dark) {
    grid.m[y][x] = dark ? 1 : 0;
    grid.f[y][x] = 1;
  }

  function drawFinder(grid, cx, cy) {
    for (var dy = -4; dy <= 4; dy++) {
      for (var dx = -4; dx <= 4; dx++) {
        var x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= grid.size || y >= grid.size) continue;
        var dist = Math.max(Math.abs(dx), Math.abs(dy));
        var dark = dist !== 2 && dist !== 4;
        setFunc(grid, x, y, dark);
      }
    }
  }

  function drawAlignment(grid, cx, cy) {
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        var dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunc(grid, cx + dx, cy + dy, dist !== 1);
      }
    }
  }

  function reserveLayout(grid, spec) {
    var size = grid.size;
    var ver = spec[0];
    drawFinder(grid, 3, 3);
    drawFinder(grid, size - 4, 3);
    drawFinder(grid, 3, size - 4);

    for (var i = 8; i < size - 8; i++) {
      setFunc(grid, i, 6, (i & 1) === 0);
      setFunc(grid, 6, i, (i & 1) === 0);
    }

    var align = spec[4];
    for (var a = 0; a < align.length; a++) {
      for (var b = 0; b < align.length; b++) {
        var ax = align[a], ay = align[b];
        if ((ax <= 8 && ay <= 8) || (ax <= 8 && ay >= size - 8) || (ax >= size - 8 && ay <= 8)) continue;
        drawAlignment(grid, ax, ay);
      }
    }

    setFunc(grid, 8, size - 8, true); // Dark module

    // Reserve format info strips
    for (var k = 0; k < 9; k++) {
      if (k !== 6) { setFunc(grid, 8, k, false); setFunc(grid, k, 8, false); }
    }
    for (var k2 = size - 8; k2 < size; k2++) {
      setFunc(grid, 8, k2, false);
      setFunc(grid, k2, 8, false);
    }

    // Version info (>= 7)
    if (ver >= 7) {
      var vbits = ver << 12;
      var rem = vbits;
      for (var bi = 17; bi >= 12; bi--) {
        if ((rem >>> bi) & 1) rem ^= 0x1f25 << (bi - 12);
      }
      var code = vbits | rem;
      for (var p = 0; p < 18; p++) {
        var bit = ((code >>> p) & 1) === 1;
        var r = Math.floor(p / 3), c = p % 3;
        setFunc(grid, size - 11 + c, r, bit);
        setFunc(grid, r, size - 11 + c, bit);
      }
    }
  }

  function placeBits(grid, codewords, remainderBits) {
    var bits = [];
    for (var i = 0; i < codewords.length; i++) {
      for (var b = 7; b >= 0; b--) bits.push((codewords[i] >>> b) & 1);
    }
    for (var r = 0; r < remainderBits; r++) bits.push(0);

    var size = grid.size;
    var idx = 0;
    var up = true;
    for (var x = size - 1; x >= 1; x -= 2) {
      if (x === 6) x = 5;
      for (var step = 0; step < size; step++) {
        var y = up ? (size - 1 - step) : step;
        for (var dx = 0; dx < 2; dx++) {
          var cx = x - dx;
          if (!grid.f[y][cx]) {
            grid.m[y][cx] = idx < bits.length ? bits[idx++] : 0;
          }
        }
      }
      up = !up;
    }
  }

  function maskBit(pattern, x, y) {
    switch (pattern) {
      case 0: return ((x + y) & 1) === 0;
      case 1: return (y & 1) === 0;
      case 2: return (x % 3) === 0;
      case 3: return ((x + y) % 3) === 0;
      case 4: return ((Math.floor(y / 2) + Math.floor(x / 3)) & 1) === 0;
      case 5: return (((x * y) & 1) + ((x * y) % 3)) === 0;
      case 6: return ((((x * y) & 1) + ((x * y) % 3)) & 1) === 0;
      case 7: return ((((x + y) & 1) + ((x * y) % 3)) & 1) === 0;
    }
    return false;
  }

  function writeFormat(grid, pattern) {
    var size = grid.size;
    // EC Level M = 00
    var data = (0 << 3) | pattern;
    var rem = data << 10;
    for (var i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
    }
    var bits = ((data << 10) | rem) ^ 0x5412;

    for (var k = 0; k < 6; k++) setFunc(grid, 8, k, ((bits >>> k) & 1) === 1);
    setFunc(grid, 8, 7, ((bits >>> 6) & 1) === 1);
    setFunc(grid, 8, 8, ((bits >>> 7) & 1) === 1);
    setFunc(grid, 7, 8, ((bits >>> 8) & 1) === 1);
    for (var k2 = 9; k2 < 15; k2++) setFunc(grid, 14 - k2, 8, ((bits >>> k2) & 1) === 1);

    for (var j = 0; j < 8; j++) setFunc(grid, size - 1 - j, 8, ((bits >>> j) & 1) === 1);
    for (var j2 = 8; j2 < 15; j2++) setFunc(grid, 8, size - 15 + j2, ((bits >>> j2) & 1) === 1);
  }

  function penalty(m, size) {
    var score = 0;
    // Rule 1: 5+ consecutive same color in row/col
    for (var y = 0; y < size; y++) {
      var runR = 1, runC = 1;
      for (var x = 1; x < size; x++) {
        if (m[y][x] === m[y][x - 1]) runR++;
        else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
        if (m[x][y] === m[x - 1][y]) runC++;
        else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
      }
      if (runR >= 5) score += 3 + (runR - 5);
      if (runC >= 5) score += 3 + (runC - 5);
    }
    // Rule 2: 2x2 blocks
    for (var y2 = 0; y2 < size - 1; y2++) {
      for (var x2 = 0; x2 < size - 1; x2++) {
        var c = m[y2][x2];
        if (c === m[y2][x2 + 1] && c === m[y2 + 1][x2] && c === m[y2 + 1][x2 + 1]) score += 3;
      }
    }
    // Rule 3: finder-like 1:1:3:1:1 patterns
    function hasFinderPattern(arr) {
      var pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
      var pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
      var hits = 0;
      for (var i = 0; i <= arr.length - 11; i++) {
        var ok1 = true, ok2 = true;
        for (var j = 0; j < 11; j++) {
          if (arr[i + j] !== pat1[j]) ok1 = false;
          if (arr[i + j] !== pat2[j]) ok2 = false;
        }
        if (ok1 || ok2) hits += 40;
      }
      return hits;
    }
    var colArr = new Int8Array(size);
    for (var r = 0; r < size; r++) {
      score += hasFinderPattern(m[r]);
      for (var c2 = 0; c2 < size; c2++) colArr[c2] = m[c2][r];
      score += hasFinderPattern(colArr);
    }
    // Rule 4: dark ratio
    var dark = 0;
    for (var yr = 0; yr < size; yr++) {
      for (var xr = 0; xr < size; xr++) dark += m[yr][xr];
    }
    var pct = (dark * 100) / (size * size);
    var prev5 = Math.floor(Math.abs(pct - 50) / 5);
    score += prev5 * 10;
    return score;
  }

  function encodeMatrix(text) {
    var bytes = utf8Bytes(String(text));
    var chosen = chooseSpec(bytes.length);
    var spec = chosen.spec;
    var size = spec[0] * 4 + 17;
    var data = encodeData(bytes, spec[0], chosen.dataBytes);
    var codewords = interleave(data, spec);

    var base = makeMatrix(size);
    reserveLayout(base, spec);
    placeBits(base, codewords, spec[5]);

    var bestMask = 0, bestScore = Infinity, bestM = null;
    for (var p = 0; p < 8; p++) {
      var cand = makeMatrix(size);
      for (var y = 0; y < size; y++) {
        cand.f[y].set(base.f[y]);
        for (var x = 0; x < size; x++) {
          cand.m[y][x] = base.f[y][x] ? base.m[y][x] : (base.m[y][x] ^ (maskBit(p, x, y) ? 1 : 0));
        }
      }
      writeFormat(cand, p);
      var sc = penalty(cand.m, size);
      if (sc < bestScore) { bestScore = sc; bestMask = p; bestM = cand.m; }
    }
    return { size: size, matrix: bestM, mask: bestMask, version: spec[0] };
  }

  function renderSvg(text, sizePx) {
    var qr = encodeMatrix(text);
    var quiet = 4;
    var total = qr.size + quiet * 2;
    var d = '';
    for (var y = 0; y < qr.size; y++) {
      for (var x = 0; x < qr.size; x++) {
        if (qr.matrix[y][x]) d += 'M' + (x + quiet) + ',' + (y + quiet) + 'h1v1h-1z';
      }
    }
    var dim = sizePx || 240;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" width="' + dim + '" height="' + dim + '" shape-rendering="crispEdges" role="img" aria-label="UPI payment QR code">' +
      '<rect width="' + total + '" height="' + total + '" fill="#ffffff"/>' +
      '<path d="' + d + '" fill="#0b1f4b"/></svg>';
  }

  var api = { encodeMatrix: encodeMatrix, svg: renderSvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.InnovateXQR = api;
})(typeof window !== 'undefined' ? window : globalThis);
