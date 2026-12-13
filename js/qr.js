/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  qr.js（QRコードを作る）
 * -------------------------------------------------------------
 * <div data-qr="drillLogin"></div> のように書くと、js/config.js の
 * presentation.links にある URL から QRコードを描きます（外部サービスは使いません）。
 * <div data-qr="startupSite"></div> は config.js の site.url（サイトの公開URL）から描きます。
 * 画像を使いたいときは config.js の images.drillQR / images.siteQR に画像のパスを書くと、そちらが優先されます。
 * ※ 学年集会の前に、必ず iPad のカメラで読み取れるか確認してください。
 *
 * しくみ：QRコードの規格（JIS X 0510）にそって、バイトモード・誤り訂正レベルM・
 *        型番1〜10 の範囲で作ります。URL程度の長さなら十分です。
 * ============================================================= */
(function () {
  "use strict";

  // 誤り訂正レベルM の、型番ごとの「1ブロックの誤り訂正コード数」と「ブロック数」
  var ECC_PER_BLOCK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  var NUM_BLOCKS    = [-1,  1,  1,  1,  2,  2,  4,  4,  4,  5,  5];
  var FORMAT_BITS_M = 0; // L=1, M=0, Q=3, H=2

  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var na = Math.floor(ver / 7) + 2;
      r -= (25 * na - 10) * na - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(ver) {
    return Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];
  }

  /* --- リード・ソロモン符号（誤り訂正） --- */
  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }
  function rsDivisor(degree) {
    var res = [];
    for (var i = 0; i < degree - 1; i++) res.push(0);
    res.push(1);
    var root = 1;
    for (i = 0; i < degree; i++) {
      for (var j = 0; j < res.length; j++) {
        res[j] = gfMul(res[j], root);
        if (j + 1 < res.length) res[j] ^= res[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return res;
  }
  function rsRemainder(data, divisor) {
    var res = divisor.map(function () { return 0; });
    data.forEach(function (b) {
      var factor = b ^ res.shift();
      res.push(0);
      divisor.forEach(function (coef, i) { res[i] ^= gfMul(coef, factor); });
    });
    return res;
  }

  function utf8(str) {
    if (window.TextEncoder) return Array.prototype.slice.call(new TextEncoder().encode(str));
    var s = unescape(encodeURIComponent(str));
    var out = [];
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  /* --- 文字列 → データコード語 --- */
  function encode(text) {
    var bytes = utf8(String(text || ""));
    var ver;
    for (ver = 1; ver <= 10; ver++) {
      if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= dataCodewords(ver) * 8) break;
    }
    if (ver > 10) return null; // 長すぎる
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4);                                  // バイトモード
    put(bytes.length, ver < 10 ? 8 : 16);       // 文字数
    bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCodewords(ver) * 8;
    put(0, Math.min(4, cap - bits.length));     // 終端
    put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8); // 埋め草
    var data = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
      data.push(v);
    }
    return build(ver, data);
  }

  /* --- 模様を組み立てる --- */
  function build(ver, data) {
    var size = ver * 4 + 17;
    var mod = [], fn = [];
    var x, y, i, j, k, dx, dy;
    for (y = 0; y < size; y++) {
      mod.push([]); fn.push([]);
      for (x = 0; x < size; x++) { mod[y].push(false); fn[y].push(false); }
    }
    function setF(px, py, dark) { mod[py][px] = dark; fn[py][px] = true; }
    function bit(v, n) { return ((v >>> n) & 1) !== 0; }

    function drawFormat(mask) {
      var d = (FORMAT_BITS_M << 3) | mask, r = d;
      for (var n = 0; n < 10; n++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var b = ((d << 10) | r) ^ 0x5412;
      for (n = 0; n <= 5; n++) setF(8, n, bit(b, n));
      setF(8, 7, bit(b, 6));
      setF(8, 8, bit(b, 7));
      setF(7, 8, bit(b, 8));
      for (n = 9; n < 15; n++) setF(14 - n, 8, bit(b, n));
      for (n = 0; n < 8; n++) setF(size - 1 - n, 8, bit(b, n));
      for (n = 8; n < 15; n++) setF(8, size - 15 + n, bit(b, n));
      setF(8, size - 8, true);
    }

    // タイミングパターン
    for (i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    // 位置検出パターン（3つの角の四角）
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (p) {
      for (var ddy = -4; ddy <= 4; ddy++) {
        for (var ddx = -4; ddx <= 4; ddx++) {
          var dist = Math.max(Math.abs(ddx), Math.abs(ddy)), xx = p[0] + ddx, yy = p[1] + ddy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, dist !== 2 && dist !== 4);
        }
      }
    });
    // 位置合わせパターン
    var pos = [];
    if (ver > 1) {
      var na = Math.floor(ver / 7) + 2;
      var step = Math.floor((ver * 8 + na * 3 + 5) / (na * 4 - 4)) * 2;
      pos = [6];
      for (var p = size - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
    }
    for (i = 0; i < pos.length; i++) {
      for (j = 0; j < pos.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) continue;
        for (dy = -2; dy <= 2; dy++) {
          for (dx = -2; dx <= 2; dx++) setF(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    drawFormat(0); // 場所の予約
    // 型番情報（型番7以上）
    if (ver >= 7) {
      var rem = ver;
      for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vb = (ver << 12) | rem;
      for (i = 0; i < 18; i++) {
        var a = size - 11 + i % 3, b2 = Math.floor(i / 3);
        setF(a, b2, bit(vb, i));
        setF(b2, a, bit(vb, i));
      }
    }

    // 誤り訂正コードを付けて、ブロックを交互に並べる
    var nb = NUM_BLOCKS[ver], ecl = ECC_PER_BLOCK[ver];
    var raw = Math.floor(rawModules(ver) / 8);
    var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb);
    var div = rsDivisor(ecl), blocks = [];
    for (i = 0, k = 0; i < nb; i++) {
      var dat = data.slice(k, k + shortLen - ecl + (i < nShort ? 0 : 1));
      k += dat.length;
      var ecc = rsRemainder(dat, div);
      if (i < nShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var all = [];
    for (i = 0; i < blocks[0].length; i++) {
      for (j = 0; j < blocks.length; j++) {
        if (i !== shortLen - ecl || j >= nShort) all.push(blocks[j][i]);
      }
    }

    // データを右下からジグザグに配置
    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (j = 0; j < 2; j++) {
          x = right - j;
          var up = ((right + 1) & 2) === 0;
          y = up ? size - 1 - vert : vert;
          if (!fn[y][x] && idx < all.length * 8) {
            mod[y][x] = bit(all[idx >>> 3], 7 - (idx & 7));
            idx++;
          }
        }
      }
    }

    // マスク（8種類から一番読み取りやすいものを選ぶ）
    function maskHit(m, mx, my) {
      switch (m) {
        case 0: return (mx + my) % 2 === 0;
        case 1: return my % 2 === 0;
        case 2: return mx % 3 === 0;
        case 3: return (mx + my) % 3 === 0;
        case 4: return (Math.floor(mx / 3) + Math.floor(my / 2)) % 2 === 0;
        case 5: return mx * my % 2 + mx * my % 3 === 0;
        case 6: return (mx * my % 2 + mx * my % 3) % 2 === 0;
        default: return ((mx + my) % 2 + mx * my % 3) % 2 === 0;
      }
    }
    function applyMask(m) {
      for (var my = 0; my < size; my++) {
        for (var mx = 0; mx < size; mx++) {
          if (!fn[my][mx] && maskHit(m, mx, my)) mod[my][mx] = !mod[my][mx];
        }
      }
    }
    function penalty() {
      var s = 0, dark = 0, c, run, py, px;
      for (var pass = 0; pass < 2; pass++) {
        for (var a1 = 0; a1 < size; a1++) {
          run = 0; c = null;
          var line = "";
          for (var b1 = 0; b1 < size; b1++) {
            var v = pass === 0 ? mod[a1][b1] : mod[b1][a1];
            line += v ? "1" : "0";
            if (v === c) { run++; if (run === 5) s += 3; else if (run > 5) s++; }
            else { c = v; run = 1; }
          }
          var re = /(?=(10111010000|00001011101))/g, mm;
          while ((mm = re.exec(line)) !== null) { s += 40; re.lastIndex++; }
        }
      }
      for (py = 0; py < size - 1; py++) {
        for (px = 0; px < size - 1; px++) {
          c = mod[py][px];
          if (c === mod[py][px + 1] && c === mod[py + 1][px] && c === mod[py + 1][px + 1]) s += 3;
        }
      }
      for (py = 0; py < size; py++) for (px = 0; px < size; px++) if (mod[py][px]) dark++;
      var total = size * size;
      s += Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
      return s;
    }
    var best = 0, bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      var sc = penalty();
      if (sc < bestScore) { best = m; bestScore = sc; }
      applyMask(m); // 元に戻す
    }
    applyMask(best);
    drawFormat(best);
    return mod;
  }

  /* --- SVG にする（まわりに4マスの余白） --- */
  function toSVG(mod, label) {
    var n = mod.length, border = 4, total = n + border * 2, d = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        if (mod[y][x]) d.push("M" + (x + border) + " " + (y + border) + "h1v1h-1z");
      }
    }
    return '<svg class="qr__svg" viewBox="0 0 ' + total + " " + total + '" shape-rendering="crispEdges" role="img" aria-label="' +
      String(label || "").replace(/"/g, "&quot;") + '"><rect width="' + total + '" height="' + total + '" fill="#fff"/><path d="' + d.join("") + '" fill="#000"/></svg>';
  }

  function renderAll() {
    var C = window.SITE_CONFIG || {};
    var links = (C.presentation || {}).links || {};
    var siteUrl = (C.site || {}).url || "";
    Array.prototype.slice.call(document.querySelectorAll("[data-qr]")).forEach(function (el) {
      if (el.classList.contains("is-custom")) return; // 画像に差し替え済み
      var key = el.getAttribute("data-qr");
      // "startupSite" は config.js の site.url（サイトの公開URL）。空欄なら何もしない（準備中の枠のまま）
      var url = key === "startupSite" ? siteUrl : links[key];
      if (!url) return;
      el.classList.add("is-ready");
      var mod = encode(url);
      if (mod) el.innerHTML = toSVG(mod, "QRコード：" + url);
    });
  }

  // 動作確認用（ブラウザのコンソールから呼べます）
  window.TDXQR = {
    encode: encode,
    toSVG: toSVG,
    rsTest: function (data, degree) { return rsRemainder(data, rsDivisor(degree)); },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", renderAll);
  else renderAll();
})();
