/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  battle-report.js
 * 掲示用ランキング（A4横・白黒・1ページ）の PDF／PNG を作る（教員用 管理ツール専用。ブラウザの中で作ります）
 * -------------------------------------------------------------
 * 3年生用 Life is Tech BATTLE の方法をそのまま使っています：
 *   ・Canvas に A4横（300dpi：3508×2480）で白黒の原稿を描く
 *   ・JPEG にして、ファイルの中に1枚だけ入れた PDF をブラウザの中で作る（外部のライブラリ・通信なし）
 * 2年生用に変えたところ：クラス数（設定したクラスの数）に合わせて行の高さを変える／個人ランキング・初回診断はのせない
 * ※ のせるのはクラスごとの集計と学年全体の集計だけ（名前・番号・個人の成績はのせません）。
 * ============================================================= */
(function () {
  "use strict";

  var T = window.TDX_BATTLE;
  if (!T) return;

  var W = 3508, H = 2480;                 // A4横・300dpi
  var BLACK = "#171719", GRAY = "#55555B", MID = "#8A8A8A", LIGHT = "#E6E6E6", PALE = "#F2F2F2", WHITE = "#FFFFFF";
  var JP = '"M PLUS Rounded 1c","Hiragino Maru Gothic ProN","Hiragino Sans","Yu Gothic",Meiryo,sans-serif';
  var EN = '"Titan One","Arial Black","Hiragino Sans",sans-serif';
  var ctx = null;

  /* -----------------------------------------------------------
   * 描くための道具（3年生用と同じ考え方。座標は 1000×707 の中で指定）
   * ----------------------------------------------------------- */
  function rect(x, y, w, h, fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
  function rr(x, y, w, h, r, fill, stroke, lw) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else {
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.6; ctx.stroke(); }
  }
  function line(x1, y1, x2, y2, color, lw) {
    ctx.strokeStyle = color; ctx.lineWidth = lw || 1;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function text(s, x, y, size, color, weight, align, family, maxW) {
    ctx.save();
    var fam = family || JP;
    ctx.font = (weight || 800) + " " + size + "px " + fam;
    if (maxW) {
      while (ctx.measureText(String(s)).width > maxW && size > 6) { size -= 0.5; ctx.font = (weight || 800) + " " + size + "px " + fam; }
    }
    ctx.fillStyle = color || BLACK;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(String(s), x, y);
    ctx.restore();
  }
  function stripe(x, y, w, h, step) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    for (var i = -h; i < w + h; i += step || 10) line(x + i, y + h, x + i + h, y, "#3A3A3E", 2.4);
    ctx.restore();
  }
  function crown(cx, cy, s, fill) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - s, cy + s * .55); ctx.lineTo(cx - s * 1.08, cy - s * .55); ctx.lineTo(cx - s * .45, cy - s * .05);
    ctx.lineTo(cx, cy - s * .8); ctx.lineTo(cx + s * .45, cy - s * .05); ctx.lineTo(cx + s * 1.08, cy - s * .55); ctx.lineTo(cx + s, cy + s * .55);
    ctx.closePath();
    ctx.fillStyle = fill || WHITE; ctx.fill();
    ctx.strokeStyle = BLACK; ctx.lineWidth = s * .16; ctx.lineJoin = "round"; ctx.stroke();
    ctx.restore();
  }
  function signed(n, unit, decimal) {
    if (n == null || isNaN(n)) return "";
    var v = decimal ? T.r1(n) : n;
    var body = decimal ? Math.abs(v).toFixed(1) : T.int(Math.abs(v));
    return (v > 0 ? "+" : v < 0 ? "−" : "±") + (v === 0 ? "0" : body) + unit;
  }

  // 順位の札（1位は黒地に白、それ以外は白地）
  function badge(x, y, w, h, rank, size) {
    var first = rank === 1;
    rr(x, y, w, h, Math.min(6, h / 3), first ? BLACK : WHITE, BLACK, 1.3);
    text(rank + "位", x + w / 2, y + h / 2 + size * .36, size, first ? WHITE : BLACK, 900, "center");
  }

  /* -----------------------------------------------------------
   * 原稿を描く（data は TDX_BATTLE.normPublic の形）
   * ----------------------------------------------------------- */
  function draw(canvas, data) {
    var cur = data && data.current;
    if (!cur) return false;
    ctx = canvas.getContext("2d", { alpha: false });
    ctx.setTransform(canvas.width / 1000, 0, 0, canvas.height / 707, 0, 0);
    rect(0, 0, 1000, 707, WHITE);

    var S = T.stats(cur);
    var P = data.previous ? T.stats(data.previous) : null;
    var D = T.changes(S, P);
    var N = S.classes.length;
    var g = S.grade;

    // --- 見出し ---
    rect(24, 18, 952, 80, BLACK);
    stripe(818, 18, 158, 80, 12);
    text("T-DX LAB × LIFE IS TECH LESSON", 40, 36, 10, WHITE, 900, "left", EN);
    text("情報Ⅰ", 40, 79, 34, WHITE, 900);
    text("CLASS BATTLE!!", 142, 79, 36, WHITE, 400, "left", EN, 380);
    text(data.grade + "年生 クラス対抗 ／ みんなで挑む！情報Ⅰ", 40, 93, 11, WHITE, 800);
    rr(758, 30, 200, 56, 6, WHITE, null);
    text("集計日（CSV取得日）", 770, 46, 10, BLACK, 900);
    text(T.slash(cur.date), 770, 74, 24, BLACK, 900, "left", JP, 180);
    if (D) text("前回 " + T.md(D.date) + " と比較", 946, 46, 9, GRAY, 800, "right");

    // --- 学年全体 ---
    var stats = [
      ["学習参加人数", T.int(g.participants) + "人", "在籍 " + T.int(g.enrolled) + "人", D && D.sameClasses ? signed(D.grade.participants, "人") : ""],
      ["学習参加率", T.f1(g.rate) + "%", "1問以上取り組んだ人", D && D.sameClasses ? signed(D.grade.rate, "pt", true) : ""],
      ["取り組んだ問題数", T.int(g.total) + "問", "学年全体の合計", D && D.sameClasses ? signed(D.grade.total, "問") : ""],
      ["1人あたりの平均", T.f1(g.avg) + "問", "問題数 ÷ 在籍人数", D && D.sameClasses ? signed(D.grade.avg, "問", true) : ""]
    ];
    var sw = (952 - 3 * 8) / 4;
    stats.forEach(function (s, i) {
      var x = 24 + i * (sw + 8), y = 106;
      rr(x, y, sw, 44, 6, WHITE, BLACK, 1.6);
      rect(x + 1, y + 1, 6, 42, i % 2 ? MID : BLACK);
      text(s[0], x + 16, y + 16, 10.5, BLACK, 900);
      text(s[2], x + 16, y + 35, 8.5, GRAY, 800, "left", JP, 92);
      text(s[1], x + sw - 10, y + 34, 22, BLACK, 900, "right", JP, sw - 120);
      if (s[3]) text(s[3], x + sw - 10, y + 14, 9, GRAY, 900, "right");
    });

    // --- MAIN BATTLE（左） ---
    var lx = 24, ly = 158, lw = 600, lh = 284;
    rr(lx, ly, lw, lh, 7, WHITE, BLACK, 2);
    rect(lx, ly, lw, 26, BLACK);
    text("MAIN BATTLE", lx + 12, ly + 19, 16, WHITE, 400, "left", EN);
    text("1人平均取組問題数ランキング", lx + 142, ly + 18, 13, WHITE, 900);
    text("練習問題の合計 ÷ 在籍人数", lx + lw - 10, ly + 18, 9.5, "#CFCFCF", 800, "right");
    var mainList = T.sorted(S.classes, function (c) { return c.avg; });
    var maxAvg = Math.max.apply(null, mainList.map(function (c) { return c.avg; }).concat([0.1]));
    var areaTop = ly + 32, areaH = lh - 38;
    var rh = Math.min(54, areaH / Math.max(N, 1));      // クラスが少ないときは行を高く
    var fs = Math.max(9, Math.min(21, rh * .46));
    mainList.forEach(function (c, i) {
      var y = areaTop + i * rh, r = c.rank.avg, ch = D ? D.classes[c.name] : null;
      if (r === 1) rect(lx + 6, y + 1, lw - 12, rh - 2, PALE);
      var bh = Math.max(12, rh - 8);
      badge(lx + 12, y + (rh - bh) / 2, 52, bh, r, Math.min(18, fs));
      if (r === 1) crown(lx + 76, y + rh / 2, Math.min(9, rh * .24), WHITE);
      text(c.name, lx + (r === 1 ? 90 : 74), y + rh / 2 + fs * .36, fs, BLACK, 900, "left", JP, 108);
      var bx = lx + 198, bw = 250, barH = Math.max(5, Math.min(14, rh * .34));
      rect(bx, y + (rh - barH) / 2, bw, barH, LIGHT);
      rect(bx, y + (rh - barH) / 2, Math.max(2, bw * c.avg / maxAvg), barH, r === 1 ? BLACK : r === 2 ? "#5A5A5A" : r === 3 ? "#8C8C8C" : "#B4B4B4");
      text(T.f1(c.avg) + "問", lx + lw - 70, y + rh / 2 + fs * .4, fs * 1.08, BLACK, 900, "right");
      var note = "";
      if (ch && ch.isNew) note = "NEW";
      else if (ch) note = ch.rank.avg > 0 ? "▲" + ch.rank.avg : ch.rank.avg < 0 ? "▼" + (-ch.rank.avg) : "→";
      text(note, lx + lw - 38, y + rh / 2 + fs * .32, Math.min(12, fs * .8), GRAY, 900, "center");
      if (i < N - 1) line(lx + 10, y + rh, lx + lw - 10, y + rh, "#DDDDDD", .6);
    });

    // --- TEAM POWER・TOTAL POWER（右） ---
    function side(y, h, title, sub, key, fmt, extra) {
      var x = 634, w = 342;
      rr(x, y, w, h, 6, WHITE, BLACK, 1.6);
      rect(x, y, w, 22, BLACK);
      text(title, x + 10, y + 16, 12.5, WHITE, 400, "left", EN);
      text(sub, x + w - 10, y + 16, 10, WHITE, 900, "right");
      var list = T.sorted(S.classes, function (c) { return c[key]; });
      var top = y + 26, rowH = Math.min(25, (h - 30) / Math.max(N, 1)), f = Math.max(7.5, Math.min(13.5, rowH * .62));
      list.forEach(function (c, i) {
        var yy = top + i * rowH, r = c.rank[key];
        if (r === 1) rect(x + 4, yy + .5, w - 8, rowH - 1, PALE);
        text(r + "位", x + 12, yy + rowH / 2 + f * .36, f, BLACK, 900);
        text(c.name, x + 50, yy + rowH / 2 + f * .36, f, BLACK, 900, "left", JP, 96);
        text(extra(c), x + 152, yy + rowH / 2 + f * .34, f * .78, GRAY, 800, "left", JP, 96);
        text(fmt(c), x + w - 10, yy + rowH / 2 + f * .38, f * 1.06, BLACK, 900, "right");
        if (i < N - 1) line(x + 8, yy + rowH, x + w - 8, yy + rowH, "#E2E2E2", .5);
      });
    }
    side(158, 139, "TEAM POWER", "参加率ランキング", "rate", function (c) { return T.f1(c.rate) + "%"; }, function (c) { return c.participants + " / " + c.enrolled + "人"; });
    side(303, 139, "TOTAL POWER", "総取組問題数ランキング", "total", function (c) { return T.int(c.total) + "問"; }, function (c) { return "1人平均 " + T.f1(c.avg) + "問"; });

    // --- FIELD BATTLE（下） ---
    var fy = 450;
    rect(24, fy, 952, 22, BLACK);
    text("FIELD BATTLE", 34, fy + 16, 12.5, WHITE, 400, "left", EN);
    text("6分野別ランキング（分野の問題数 ÷ 在籍人数）" + (N > 3 ? "　各分野 TOP 3" : ""), 150, fy + 15.5, 11, WHITE, 900);
    var bw2 = (952 - 2 * 8) / 3, bh2 = 74;
    for (var k = 0; k < 6; k++) {
      var bx2 = 24 + (k % 3) * (bw2 + 8), by2 = fy + 28 + Math.floor(k / 3) * (bh2 + 6);
      rr(bx2, by2, bw2, bh2, 5, WHITE, BLACK, 1.3);
      rect(bx2 + 1, by2 + 1, 26, 19, k % 2 ? LIGHT : BLACK);
      text("0" + (k + 1), bx2 + 14, by2 + 15, 11, k % 2 ? BLACK : WHITE, 400, "center", EN);
      text(cur.fields[k], bx2 + 34, by2 + 15, 11.5, BLACK, 900, "left", JP, bw2 - 42);
      if (!S.hasFields) {
        text("分野別のデータはありません", bx2 + bw2 / 2, by2 + 48, 10, GRAY, 800, "center");
        continue;
      }
      var get = (function (kk) { return function (c) { return c.fieldAvgs[kk]; }; })(k);
      var fl = T.sorted(S.classes, get).slice(0, 3);
      var fmax = Math.max.apply(null, fl.map(get).concat([0.1]));
      fl.forEach(function (c, i) {
        var yy = by2 + 36 + i * 14, r = c.fieldRanks[k];
        text(r + "位", bx2 + 10, yy, 10.5, BLACK, 900);
        text(c.name, bx2 + 40, yy, 10.5, BLACK, 900, "left", JP, 86);
        rect(bx2 + 132, yy - 8, 104, 8, LIGHT);
        rect(bx2 + 132, yy - 8, Math.max(1.5, 104 * get(c) / fmax), 8, r === 1 ? BLACK : "#8C8C8C");
        text(T.f1(get(c)) + "問", bx2 + bw2 - 10, yy, 11, BLACK, 900, "right");
      });
    }

    // --- メッセージ・算出方法 ---
    var my = 644;
    rr(24, my, 952, 34, 6, WHITE, BLACK, 2);
    rect(25, my + 1, 112, 32, BLACK);
    text("MESSAGE", 81, my + 22, 14, WHITE, 400, "center", EN);
    text("みんなの「1問」が、クラスの力になる！　どのクラスも、次の集計で順位を動かせる！", 150, my + 22, 14, BLACK, 900, "left", JP, 810);
    text("算出方法　1人平均＝練習問題の合計÷在籍人数　参加率＝1問以上解いた人数÷在籍人数×100　分野別＝分野の合計÷在籍人数　同じ数値（小数第1位まで）は同じ順位", 26, 690, 8.6, BLACK, 800, "left", JP, 948);
    text("問題数：" + cur.metricLabel + "（集計対象期間 " + T.periodText(cur) + "）　897問の課題の達成状況とは別の数字です。　※個人の氏名・番号・成績は掲載しません。", 26, 702, 8.6, GRAY, 800, "left", JP, 948);
    return true;
  }

  /* -----------------------------------------------------------
   * PDF・PNG（3年生用と同じ：JPEG を1枚入れた A4横の PDF をその場で作る）
   * ----------------------------------------------------------- */
  function pdfFromJpeg(jpeg, width, height) {
    var enc = new TextEncoder(), chunks = [], offsets = [0], len = 0;
    function push(chunk) { chunks.push(chunk); len += chunk.length; }
    function s(t) { push(enc.encode(t)); }
    function obj(num, write) { offsets[num] = len; s(num + " 0 obj\n"); write(); s("\nendobj\n"); }
    s("%PDF-1.4\n% - generated locally -\n");
    obj(1, function () { s("<< /Type /Catalog /Pages 2 0 R >>"); });
    obj(2, function () { s("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"); });
    obj(3, function () { s("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"); });
    obj(4, function () {
      s("<< /Type /XObject /Subtype /Image /Width " + width + " /Height " + height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n");
      push(jpeg);
      s("\nendstream");
    });
    var content = "q\n841.89 0 0 595.28 0 0 cm\n/Im0 Do\nQ\n";
    obj(5, function () { s("<< /Length " + enc.encode(content).length + " >>\nstream\n"); s(content); s("endstream"); });
    var xref = len;
    s("xref\n0 6\n0000000000 65535 f \n");
    for (var i = 1; i <= 5; i++) s(("0000000000" + offsets[i]).slice(-10) + " 00000 n \n");
    s("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF");
    return new Blob(chunks, { type: "application/pdf" });
  }
  function fullCanvas(data) {
    var c = document.createElement("canvas");
    c.width = W; c.height = H;
    draw(c, data);
    return c;
  }
  function pdf(data) {
    var c = fullCanvas(data);
    var b64 = c.toDataURL("image/jpeg", 0.93).split(",")[1];
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return pdfFromJpeg(bytes, W, H);
  }
  function png(data) {
    var c = fullCanvas(data);
    return new Promise(function (resolve) { c.toBlob(function (b) { resolve(b); }, "image/png"); });
  }
  // Web フォント（M PLUS Rounded 1c・Titan One）の読み込みを待つ（待ちすぎない）
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var loads = Promise.all([
      document.fonts.load('900 20px "M PLUS Rounded 1c"', "情報参加率"),
      document.fonts.load('800 20px "M PLUS Rounded 1c"', "情報参加率"),
      document.fonts.load('400 20px "Titan One"', "CLASS BATTLE")
    ]).catch(function () {});
    return Promise.race([loads, new Promise(function (r) { setTimeout(r, 2500); })]);
  }

  window.TDX_BATTLE_REPORT = { draw: draw, pdf: pdf, png: png, fontsReady: fontsReady, WIDTH: W, HEIGHT: H };
})();
