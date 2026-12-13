/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  battle-csv.js
 * Life is Tech Lesson の学習状況CSV を読み、クラスごとの集計だけを取り出す（教員用 管理ツール専用）
 * -------------------------------------------------------------
 * 3年生用 Life is Tech BATTLE の読み込み処理をもとに、2年生用に作り直したものです
 * （3年生用のデータ・ファイルはここに入れていません）。
 *   そのまま使っている考え方：
 *     ・CSV の読み方（セル内の改行・カンマ・"" に対応）
 *     ・文字コード：UTF-8 で読み、文字化けしたり「クラス名」が見つからなかったりしたら Shift_JIS で読み直す
 *     ・見出しは3行：1行目「クラス名」…「練習問題の取り組み問題数」、2行目「1.」〜「6.」の分野、3行目「取組問題数」
 *     ・練習問題6分野の「取組問題数」を合計し、1問以上の人を「参加した人」として数える
 *   2年生用に変えたところ：
 *     ・3年3組・4組・5組に固定していたクラスの判別を、管理ツールのクラス設定（学年・組の番号・クラス名）で行う
 *     ・1つのCSVに複数クラスが入っていても、行ごとにクラスを判別して集計する
 *     ・初回診断テストの点数・個人ランキング（heroes）は使わない
 *     ・エラーの文に、セルの中身（名前などの可能性があるもの）を出さない
 * ※ 個人の行は、この関数の中で数えるだけです。名前・番号・CSV の中身は保存も送信もしません（返すのはクラスごとの合計だけ）。
 * ※ 2年生の実際の CSV が同じ形式かは、サンプルCSVでの確認が必要です（docs/battle.md）。
 * ============================================================= */
(function () {
  "use strict";

  var HEAD_CLASS = "クラス名";
  var GROUP = "練習問題の取り組み問題数";
  var SUB = "取組問題数";

  // 見出しなどを比べるときの形（全角・半角や空白のちがいを無視）
  function norm(v) {
    var s = String(v == null ? "" : v);
    if (s.normalize) s = s.normalize("NFKC");
    return s.replace(/\s+/g, "");
  }
  function blank(v) { return String(v == null ? "" : v).trim() === ""; }

  /* -----------------------------------------------------------
   * CSV の読み方（3年生用 BATTLE と同じ：RFC4180風。セル内改行・カンマ・二重引用符・BOM に対応）
   * ----------------------------------------------------------- */
  function parseCSV(text) {
    text = String(text).replace(/^﻿/, "");
    var rows = [], row = [], cell = "", quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell);
        if (row.some(function (x) { return !blank(x); })) rows.push(row);
        row = []; cell = "";
      } else cell += c;
    }
    if (quoted) throw new Error("CSVの引用符（\"）が閉じられていません。");
    row.push(cell);
    if (row.some(function (x) { return !blank(x); })) rows.push(row);
    return rows;
  }

  // 文字コード：UTF-8 → だめなら Shift_JIS（3年生用と同じ判定）
  function decode(buffer) {
    var text = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
    if (text.indexOf("�") >= 0 || text.indexOf(HEAD_CLASS) < 0) {
      try {
        var alt = new TextDecoder("shift_jis").decode(buffer);
        if (alt.indexOf(HEAD_CLASS) >= 0) text = alt;
      } catch (e) { /* Shift_JIS が使えないブラウザでは UTF-8 のまま */ }
    }
    return text;
  }
  function readBuffer(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error("ファイルを読み込めませんでした。")); };
      r.readAsArrayBuffer(file);
    });
  }
  function readFile(file) {
    if (file.size > 20 * 1024 * 1024) return Promise.reject(new Error("ファイルが大きすぎます（20MBまで）。"));
    return readBuffer(file).then(function (buf) { return parseCSV(decode(buf)); });
  }

  /* -----------------------------------------------------------
   * クラスの判別（管理ツールの設定：学年・組の番号・クラス名）
   *   例：学年 2・組の番号 1 → 「高2_1組」「2年1組」「高2-1組」など。クラス名がそのまま書いてあってもOK
   * ----------------------------------------------------------- */
  function makeMatcher(settings) {
    var g = String(settings.grade || "").replace(/[^\d]/g, "");
    var re = g ? new RegExp("(?:高" + g + "[_\\-]?|" + g + "年)(\\d{1,2})組") : null;
    var classes = (settings.classes || []).filter(function (c) { return c && c.id; });
    return function (text) {
      var t = norm(text);
      if (!t) return null;
      var i, c;
      for (i = 0; i < classes.length; i++) {
        c = classes[i];
        if (c.name && norm(c.name) === t) return c.id;
      }
      if (re) {
        var m = re.exec(t);
        if (m) {
          var no = Number(m[1]);
          for (i = 0; i < classes.length; i++) if (Number(classes[i].no) === no) return classes[i].id;
          return null;
        }
      }
      for (i = 0; i < classes.length; i++) {
        c = classes[i];
        if (c.name && t.indexOf(norm(c.name)) >= 0) return c.id;
      }
      return null;
    };
  }
  // 設定にないクラスのとき、メッセージに出してよい「○年○組」の形の部分だけを取り出す（それ以外は出さない）
  function classLabel(text) {
    var m = /(高?\d{1,2}(?:年|[_\-])?\d{1,2}組)/.exec(norm(text));
    return m ? m[1] : "";
  }

  // 問題数のセル：空欄・「-」は 0。0 以上の整数だけ
  function count(v) {
    var s = norm(v).replace(/,/g, "");
    if (s === "" || s === "-" || s === "ー") return 0;
    var n = Number(s);
    return isFinite(n) && n >= 0 && Math.floor(n) === n ? n : null;
  }

  /* -----------------------------------------------------------
   * 1つの CSV（行の配列）から、クラスごとの集計を作る
   *   返すもの：groups（クラスごとの CSVの人数・参加人数・合計・6分野の合計）と、判別できなかった行の数など
   * ----------------------------------------------------------- */
  function analyze(rows, fileName, settings) {
    if (!rows || rows.length < 4 || norm(rows[0][0]) !== HEAD_CLASS) {
      throw new Error("Life is Tech Lesson の学習状況CSVの形ではありません（1行目の先頭が「クラス名」ではありません）。");
    }
    var h0 = rows[0], h1 = rows[1], h2 = rows[2];
    var max = Math.max(h0.length, h1.length, h2.length);
    var group = [], active = "";
    for (var i = 0; i < max; i++) {
      if (!blank(h0[i])) active = norm(h0[i]);
      group[i] = active;
    }
    var practice = [];
    for (i = 0; i < max; i++) {
      if (group[i] === norm(GROUP) && norm(h2[i]) === norm(SUB)) practice.push(i);
    }
    if (practice.length !== 6) {
      throw new Error("「" + GROUP + "」の「" + SUB + "」の列が6つ見つかりません（見つかった列：" + practice.length + "）。CSVの形を確認してください。");
    }
    var ordered = practice.every(function (col, j) { return norm(h1[col]).indexOf((j + 1) + ".") >= 0; });
    if (!ordered) throw new Error("練習問題6分野（1.〜6.）の順番を確認できません。CSVの形を確認してください。");
    var fieldNames = practice.map(function (col) { return norm(h1[col]).replace(/^\d+\./, ""); });

    var match = makeMatcher(settings || {});
    var fileClass = match(String(fileName || "").replace(/\.[^.]+$/, ""));
    var agg = {}, order = [], unknown = {}, unknownRows = 0;

    for (var r = 3; r < rows.length; r++) {
      var row = rows[r];
      if (!row.some(function (x) { return !blank(x); })) continue;
      var label = blank(row[0]) ? "" : row[0];
      var cid = label ? match(label) : fileClass;
      if (!cid) {
        var lab = label ? classLabel(label) : "";
        if (lab) unknown[lab] = true;
        else unknownRows++;
        continue;
      }
      var a = agg[cid];
      if (!a) { a = agg[cid] = { classId: cid, students: 0, participants: 0, total: 0, fields: [0, 0, 0, 0, 0, 0] }; order.push(cid); }
      a.students++;
      var s = 0;
      for (var k = 0; k < 6; k++) {
        var n = count(row[practice[k]]);
        if (n === null) throw new Error("CSVの " + (r + 1) + " 行目の「" + (k + 1) + ". " + (fieldNames[k] || "練習問題") + "」に、数として読めない値があります。");
        a.fields[k] += n;
        s += n;
      }
      a.total += s;
      if (s > 0) a.participants++;
    }
    var unknownList = Object.keys(unknown);
    if (!order.length) {
      if (unknownList.length) throw new Error("STEP 01 に設定していないクラスのCSVです（" + unknownList.join("・") + "）。クラス名・組の番号を確認してください。");
      throw new Error("クラスを判別できる生徒の行がありません。STEP 01 の学年・組の番号・クラス名を確認してください。");
    }
    return {
      groups: order.map(function (id) { return agg[id]; }),
      unknown: unknownList,
      unknownRows: unknownRows,
      fieldNames: fieldNames
    };
  }

  window.TDX_BATTLE_CSV = {
    parseCSV: parseCSV,
    decode: decode,
    readFile: readFile,
    analyze: analyze,
    makeMatcher: makeMatcher
  };
})();
