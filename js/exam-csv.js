/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  教員用 管理ツール（pages/teacher-tool.html）  exam-csv.js
 * 共通テスト模試（Life is Tech Lesson）の結果CSVの読み込み
 * -------------------------------------------------------------
 * ■ 個人情報の扱い（いちばん大事なこと）
 *   ・CSV は、このブラウザの中だけで読みます。外部への送信・アップロードはしません。
 *   ・読み込んだ内容（出席番号・得点・解答）は、このページを開いているあいだだけメモリに置きます。
 *     localStorage・下書き・バックアップには保存しません（ページを閉じる・再読み込みすると消えます）。
 *   ・エラー・注意の文には、セルの値（名前・番号・得点）を入れません（何行目か、だけを出します）。
 *   ・学籍番号の列は読みません（使いません）。
 *
 * ■ 見出しの見つけ方（決まった見出しの文字に頼りすぎないように）
 *   見出しは「全角→半角」「空白をとる」にそろえてから、次のように見分けます。
 *   ・クラス     … 「クラス」をふくむ列（例：クラス名）
 *   ・出席番号   … 「出席番号」をふくむ列
 *   ・解答時間   … 「解答時間」をふくむ列（解答データの有無の判定だけに使う）
 *   ・得点       … 「得点」で始まる列（「平均」をふくむ列は除く）
 *   ・大問       … 「第○問」で始まる列。配点は見出しの「/20」のような数字から読む
 *                  （見出しにある平均点の数字は、模試ごとに変わるので使いません）
 *   ・小問       … 大問の列のうしろにある列（「ア(正答率 -%)」など）。直前の大問のものとして扱う
 *
 * ■ 1人ずつの判定
 *   ・得点に数値が入っている（0点もふくむ）               → 提出済み（submitted）
 *   ・得点が空欄で、解答時間・大問・小問もすべて空欄       → 未提出候補（none）
 *   ・得点が空欄なのに、解答データが入っている             → 要確認（check）
 *   ・得点が数値でない・配点の合計をこえている             → 要確認（check：データの形がおかしい）
 *
 * ■ ファイル名・クラス名からの自動判別（教員が画面で確認・修正できます）
 *   ・クラス：「高2_1組」「2年1組」などから、学年1けたと組の番号を読む（CSVの中のクラス名を優先）
 *   ・模試　：ファイル名の「2026年度 第1回」から、模試の年度と回を読む
 *             （これは模試の正式な名前にふくまれる年度で、学校で配信した年度ではありません）
 * ============================================================= */
(function () {
  "use strict";

  function nfkc(s) { s = String(s == null ? "" : s); return s.normalize ? s.normalize("NFKC") : s; }
  function key(s) { return nfkc(s).replace(/[\s　]+/g, ""); }
  function blank(s) { return String(s == null ? "" : s).trim() === ""; }

  /* -----------------------------------------------------------
   * 文字コード：UTF-8（BOMあり・なし）で読み、文字化けしていれば Shift_JIS で読み直す
   * ----------------------------------------------------------- */
  function decode(buf) {
    var bytes = new Uint8Array(buf);
    var text = "";
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch (e) {
      try { text = new TextDecoder("shift_jis").decode(bytes); }
      catch (e2) { text = new TextDecoder("utf-8").decode(bytes); }
    }
    return text.replace(/^﻿/, "");
  }
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { try { resolve(decode(fr.result)); } catch (e) { reject(e); } };
      fr.onerror = function () { reject(new Error("ファイルを読み込めませんでした。")); };
      fr.readAsArrayBuffer(file);
    });
  }

  /* -----------------------------------------------------------
   * CSV を行・列に分ける（" で囲まれた値・改行にも対応）
   * ----------------------------------------------------------- */
  function splitCSV(text) {
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (q) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { cell += '"'; i++; }
          else q = false;
        } else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text.charAt(i + 1) === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  /* -----------------------------------------------------------
   * クラス・模試の回を読む
   * ----------------------------------------------------------- */
  // 「高2_1組」「2年1組」「2年 1組」など → { grade: 2, no: 1 }
  function parseClass(s) {
    var t = key(s);
    var m = /(?:高)?([1-3])(?:年生?|_|-|ー)?(\d{1,2})組/.exec(t);
    if (!m) return null;
    return { grade: Number(m[1]), no: Number(m[2]) };
  }
  // ファイル名の「2026年度 第1回」→ { year: 2026, round: 1 }
  function parseExam(s) {
    var t = key(s);
    var m = /(\d{4})年度第(\d{1,2})回/.exec(t);
    return m ? { year: Number(m[1]), round: Number(m[2]) } : null;
  }

  /* -----------------------------------------------------------
   * 見出しを見分ける
   * ----------------------------------------------------------- */
  function detectHeader(head) {
    var h = { cls: -1, att: -1, time: -1, score: -1, sid: -1, qs: [] };
    var cur = null;
    head.forEach(function (raw, i) {
      var k = key(raw);
      var qm = /^第(\d{1,2})問/.exec(k);
      if (qm) {
        var fm = /\/(\d+(?:\.\d+)?)/.exec(k);
        cur = { label: "第" + Number(qm[1]) + "問", col: i, full: fm ? Number(fm[1]) : null, subs: [] };
        h.qs.push(cur);
        return;
      }
      if (k.indexOf("クラス") >= 0 && h.cls < 0) { h.cls = i; cur = null; return; }
      if (k.indexOf("学籍番号") >= 0) { h.sid = i; cur = null; return; }
      if (k.indexOf("出席番号") >= 0 && h.att < 0) { h.att = i; cur = null; return; }
      if (k.indexOf("解答時間") >= 0 && h.time < 0) { h.time = i; cur = null; return; }
      if (/^得点/.test(k) && k.indexOf("平均") < 0 && h.score < 0) { h.score = i; cur = null; return; }
      if (cur) cur.subs.push(i); // 大問のうしろの列 → 小問
    });
    return h;
  }

  function numCell(s) {
    var t = nfkc(s).trim().replace(/点$/, "");
    if (t === "") return { blank: true };
    if (!/^-?\d+(?:\.\d+)?$/.test(t)) return { bad: true };
    return { value: Number(t) };
  }

  /* -----------------------------------------------------------
   * 読み込み：1つのファイル
   *   返すもの：{ errors[], warnings[], questions[], full, examGuess, fileClass, groups: { "2-1": { grade, no, rows[] } } }
   *   rows の1行：{ line, att, status: "submitted"|"none"|"check", reason, score, q[] }
   *   ※ 返したものは、呼び出し側（exam-admin.js）がメモリの中だけで使います
   * ----------------------------------------------------------- */
  function parse(text, fileName) {
    var out = { errors: [], warnings: [], questions: [], full: null, examGuess: parseExam(fileName), fileClass: parseClass(fileName), groups: {}, rowCount: 0 };
    var rows = splitCSV(String(text || ""));
    // 先頭の空行をとばす
    while (rows.length && rows[0].every(blank)) rows.shift();
    if (rows.length < 1) { out.errors.push("ファイルが空です。"); return out; }
    var h = detectHeader(rows[0]);
    if (h.att < 0) out.errors.push("「出席番号」の列が見つかりません（共通テスト模試の結果CSVか確認してください）。");
    if (h.score < 0) out.errors.push("「得点」の列が見つかりません（共通テスト模試の結果CSVか確認してください）。");
    if (!h.qs.length) out.errors.push("「第1問」などの大問の列が見つかりません（共通テスト模試の結果CSVか確認してください）。");
    if (out.errors.length) return out;

    out.questions = h.qs.map(function (q) { return { label: q.label, full: q.full }; });
    var fulls = h.qs.map(function (q) { return q.full; });
    out.full = fulls.every(function (f) { return f > 0; }) ? fulls.reduce(function (a, b) { return a + b; }, 0) : null;
    if (out.full == null) out.warnings.push("大問の配点を見出しから読めませんでした（得点の範囲チェックは配点100点として行います）。");
    var maxScore = out.full || 100;

    var answerCols = [];
    if (h.time >= 0) answerCols.push(h.time);
    h.qs.forEach(function (q) { answerCols.push(q.col); answerCols = answerCols.concat(q.subs); });

    var noClassRows = 0, badAtt = 0;
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      if (row.every(blank)) continue;
      var line = r + 1;
      out.rowCount++;
      // クラス（CSVの中のクラス名 → なければファイル名）
      var cls = h.cls >= 0 ? parseClass(row[h.cls]) : null;
      if (!cls) { cls = out.fileClass; if (h.cls >= 0) noClassRows++; }
      if (!cls) { out.errors.push(line + "行目：クラスが分かりません（クラス名の列・ファイル名を確認してください）。"); continue; }
      // 出席番号
      var a = nfkc(row[h.att]).trim();
      var att = /^\d{1,3}$/.test(a) ? Number(a) : null;
      if (!att) { badAtt++; continue; }
      // 得点と解答データ
      var sc = numCell(row[h.score]);
      var answered = answerCols.some(function (c) { return !blank(row[c]); });
      var item = { line: line, att: att, status: "", reason: "", score: null, q: null };
      if (sc.value != null && sc.value >= 0 && sc.value <= maxScore) {
        item.status = "submitted";
        item.score = sc.value;
        item.q = h.qs.map(function (q) {
          var v = numCell(row[q.col]);
          return v.value != null && v.value >= 0 && (!q.full || v.value <= q.full) ? v.value : null;
        });
      } else if (sc.blank) {
        if (answered) { item.status = "check"; item.reason = "得点が空欄で、解答データが入っています"; }
        else item.status = "none";
      } else {
        item.status = "check";
        item.reason = sc.bad ? "得点が数値ではありません" : "得点が範囲外です（0〜" + maxScore + "点）";
      }
      var gk = cls.grade + "-" + cls.no;
      if (!out.groups[gk]) out.groups[gk] = { grade: cls.grade, no: cls.no, rows: [] };
      out.groups[gk].rows.push(item);
    }
    if (noClassRows) out.warnings.push("クラス名が読めない行が " + noClassRows + " 行あり、ファイル名のクラスとして扱いました。");
    if (badAtt) out.warnings.push("出席番号が数字でない行が " + badAtt + " 行あり、読み込みませんでした（4けたの番号が作れないため）。");
    if (!out.rowCount) out.errors.push("生徒の行がありません。");
    // ファイル名とCSVの中のクラスがちがう
    var keys = Object.keys(out.groups);
    if (out.fileClass && keys.length === 1 && keys[0] !== out.fileClass.grade + "-" + out.fileClass.no) {
      out.warnings.push("ファイル名のクラスと、CSVの中のクラス名がちがいます（CSVの中のクラス名を使いました。下の表で確認してください）。");
    }
    if (!out.examGuess) out.warnings.push("ファイル名から模試の年度・回（例：2026年度 第1回）を読めませんでした。選んだ模試のCSVか、目で確認してください。");
    return out;
  }

  window.TDX_EXAM_CSV = { readFile: readFile, parse: parse, parseClass: parseClass, parseExam: parseExam, splitCSV: splitCSV, nfkc: nfkc };
})();
