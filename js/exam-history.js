/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  教員用 管理ツール  exam-history.js
 * 共通テスト模試の「分析履歴」（教員用・非公開）と、掲示用PDFで共通に使う計算・グラフ
 * -------------------------------------------------------------
 * 管理ツール（pages/teacher-tool.html）と掲示用PDF（pages/teacher-print.html）だけで読み込みます。
 * 生徒用のページでは使いません（模試の結果は、サイトには公開しません。PDFにして各クラスに掲示します）。
 *
 * 1. 分析履歴ファイル（80回生_共通テスト模試_分析履歴_YYYYMMDD.json）の形をそろえる
 *    ・決めた項目だけを読み書きします（クラスごと・学年全体の集計と、教員のコメントだけ）。
 *      名前・学籍番号・出席番号・4けたの番号・個人の得点・解答・提出状況・未提出者の一覧は入れません。
 *    ・この端末（localStorage など）には保存しません。教員が「保存」ボタンでダウンロードしたファイルだけです。
 * 2. 前回・初回との比較（同じ分析履歴の中で、配信日の順に比べる）
 * 3. 掲示用の非表示（少人数・差から個人の得点が分かってしまう数字を出さない）
 *    ・受験者が minCount 人（config.exam.minCount・初期値 5）より少ないクラス・学年の平均点・大問別は出さない
 *    ・非表示のクラスの受験者の合計が minCount 人より少ないと、学年の平均点との差から逆算できるので、
 *      受験者のいちばん少ないクラスから順に、合計が minCount 人以上になるまで追加で非表示にする
 *    ・同じ配信を集計し直して受験者が少しだけ（minCount 人より少なく）変わったクラスは非表示（diffHidden）。このときは学年も非表示
 *      （前に掲示した平均点との差から、あとから受けた人の得点が分かってしまうため）
 *    ・同じ配信を集計し直したとき、前の集計の掲示用PDFで非表示だったクラス・学年・大問は、非表示のまま（keepHidden・qKeep）
 *      （前に掲示したPDFと新しいPDFを見比べて、非表示にした少人数の結果を逆算できないようにするため）
 *    ・大問ごとに、得点が入っている人（有効回答数）が minCount 人より少ないときも、その大問は非表示
 * 4. グラフ（SVG）… 白黒でも見分けられるよう、線の種類と点の形も変える。結果のない回は0点として描かない
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var EX = C.exam || {};
  var FORMAT = "tdx-startup-exam-history";
  var DEFAULT_Q = [{ label: "第1問", full: 20 }, { label: "第2問", full: 30 }, { label: "第3問", full: 25 }, { label: "第4問", full: 25 }];
  var MIN = Number(EX.minCount) >= 1 ? Math.round(Number(EX.minCount)) : 5;
  var MAX_COMMENT = 300;
  var MAX_ENTRIES = 40;

  /* -----------------------------------------------------------
   * 小さな道具
   * ----------------------------------------------------------- */
  function str(v) { return v == null ? "" : String(v).trim(); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function num(v) { if (v === null || v === "" || v === undefined || typeof v === "boolean") return null; var n = Number(v); return isFinite(n) ? n : null; }
  function int(v) { var n = num(v); return n != null && n >= 0 && Math.round(n) === n ? n : null; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function f1(x) { return r1(x).toFixed(1); }
  function isISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
  function isStamp(s) { return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(s || "")); }
  function rate(taken, enrolled) { return taken != null && enrolled > 0 ? taken / enrolled * 100 : null; }
  var WEEK = "日月火水木金土";
  function md(iso) { if (!isISO(iso)) return ""; var a = iso.split("-"); return Number(a[1]) + "/" + Number(a[2]); }
  function mdw(iso) {
    if (!isISO(iso)) return "";
    var a = iso.split("-"), d = new Date(+a[0], +a[1] - 1, +a[2]);
    return Number(a[1]) + "/" + Number(a[2]) + "（" + WEEK.charAt(d.getDay()) + "）";
  }
  function ymd(iso) { if (!isISO(iso)) return ""; var a = iso.split("-"); return a[0] + "年" + Number(a[1]) + "月" + Number(a[2]) + "日"; }
  function noLabel(no) { return no ? "第" + no + "回" : ""; }
  // 差（どちらかがないときは null）。表示している小数第1位の値どうしで計算する
  function diff(a, b) { return a != null && b != null ? r1(r1(a) - r1(b)) : null; }
  // +3.2 ／ −1.0 ／ ±0.0（下がったときも、ことばは使わず数字だけ）
  function signed(n, decimal) {
    if (n == null || isNaN(n)) return "";
    var v = decimal === false ? Math.round(n) : r1(n);
    var t = decimal === false ? String(Math.abs(v)) : Math.abs(v).toFixed(1);
    return v > 0 ? "+" + t : v < 0 ? "−" + t : "±" + t;
  }
  // コメント：制御文字をとり、長さを決める（改行は残す）
  function cleanComment(s) {
    return String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_COMMENT);
  }
  function commentHTML(s) { return esc(cleanComment(s)).replace(/\n/g, "<br>"); }

  /* -----------------------------------------------------------
   * 設定の大問（config.exam.questions：第1問20点・第2問30点・第3問25点・第4問25点）
   * ----------------------------------------------------------- */
  function normQuestions(list) {
    var src = Array.isArray(list) && list.length ? list : (Array.isArray(EX.questions) && EX.questions.length ? EX.questions : DEFAULT_Q);
    return src.slice(0, 10).map(function (q, i) {
      var full = num(q && q.full);
      return { label: str(q && q.label).slice(0, 12) || "第" + (i + 1) + "問", full: full > 0 && full <= 1000 ? full : null };
    });
  }
  function configQuestions() { return normQuestions(null); }
  function configFull() { var f = num(EX.full); return f > 0 ? f : 100; }
  function sameQuestions(a, b) {
    return a.length === b.length && a.every(function (q, i) { return q.label === b[i].label && q.full === b[i].full; });
  }
  function questionsText(qs) { return qs.map(function (q) { return q.label + (q.full ? " " + q.full + "点" : ""); }).join("・"); }

  /* -----------------------------------------------------------
   * 1. 分析履歴の形をそろえる（決めた項目だけ）
   * ----------------------------------------------------------- */
  function normQ(arr, qs) {
    if (!Array.isArray(arr) || arr.length !== qs.length) return null;
    var out = arr.map(function (v, i) {
      var n = num(v);
      return n == null || n < 0 || (qs[i].full && n > qs[i].full) ? null : r1(n);
    });
    return out.some(function (v) { return v != null; }) ? out : null;
  }
  function normQN(arr, n, max) {
    if (!Array.isArray(arr) || arr.length !== n) return null;
    return arr.map(function (v) { var k = int(v); return k != null && k <= max ? k : null; });
  }
  // 大問の平均があるのに有効回答数が0のときは、平均を出さない
  function fixQ(q, qn) {
    if (!q) return null;
    var out = q.map(function (v, i) { return qn && qn[i] === 0 ? null : v; });
    return out.some(function (v) { return v != null; }) ? out : null;
  }
  function normClass(c, qs, full) {
    if (!c || typeof c !== "object") return null;
    var name = str(c.name).slice(0, 20);
    var enrolled = int(c.enrolled);
    if (!name || !(enrolled > 0) || enrolled > 999) return null;
    var taken = c.loaded !== false ? int(c.taken) : null;
    if (taken != null && taken > enrolled) taken = null;
    var loaded = c.loaded !== false && taken != null;
    var avg = loaded && taken > 0 ? num(c.avg) : null;
    if (avg != null && (avg < 0 || avg > full)) avg = null;
    var qn = loaded ? normQN(c.qn, qs.length, taken) : null;
    var q = loaded && taken > 0 ? fixQ(normQ(c.q, qs), qn) : null;
    var basis = int(c.basis);
    return {
      name: name, no: int(c.no) || null, enrolled: enrolled, loaded: loaded, taken: loaded ? taken : null,
      avg: avg == null ? null : r1(avg), q: q, qn: qn,
      // basis … この配信を前に集計したときの受験人数（集計し直したとき、差から逆算されないかを調べるのに使う）
      basis: loaded && basis != null && basis <= enrolled ? basis : null,
      diffHidden: loaded && c.diffHidden === true,
      // keepHidden・qKeep … 同じ配信の前の集計の掲示用PDFで非表示だった（集計し直しても非表示のまま）
      keepHidden: loaded && c.keepHidden === true,
      qKeep: loaded ? normFlags(c.qKeep, qs.length) : null
    };
  }
  // [true, false, …]（大問の数だけ）。1つも true がなければ null
  function normFlags(a, n) {
    if (!Array.isArray(a)) return null;
    var out = [], any = false;
    for (var i = 0; i < n; i++) { out.push(a[i] === true); if (a[i] === true) any = true; }
    return any ? out : null;
  }
  function normEntry(e) {
    if (!e || typeof e !== "object") return null;
    var delivery = str(e.delivery).replace(/[^\w-]/g, "").slice(0, 40);
    if (!delivery) return null;
    var qs = normQuestions(e.questions);
    var full = num(e.full) > 0 && num(e.full) <= 1000 ? num(e.full) : configFull();
    var seen = {};
    var classes = (Array.isArray(e.classes) ? e.classes : []).slice(0, 30)
      .map(function (c) { return normClass(c, qs, full); })
      .filter(function (c) { if (!c || seen[c.name]) return false; seen[c.name] = true; return true; });
    var ld = classes.filter(function (c) { return c.loaded; });
    var g = e.grade && typeof e.grade === "object" ? e.grade : {};
    var gEn = ld.reduce(function (s, c) { return s + c.enrolled; }, 0);
    var gTaken = ld.reduce(function (s, c) { return s + c.taken; }, 0);
    var gAvg = gTaken > 0 ? num(g.avg) : null;
    if (gAvg != null && (gAvg < 0 || gAvg > full)) gAvg = null;
    var gqn = normQN(g.qn, qs.length, gTaken);
    var gBasis = int(g.basis);
    var asOf = isStamp(str(e.asOf)) ? str(e.asOf) : "";
    return {
      delivery: delivery,
      no: int(e.no) || null,
      exam: str(e.exam).replace(/[^\w-]/g, "").slice(0, 40),
      examName: str(e.examName).slice(0, 60),
      start: isISO(e.start) ? e.start : "",
      end: isISO(e.end) ? e.end : "",
      asOf: asOf,
      date: isISO(e.date) ? e.date : asOf.slice(0, 10),
      full: full,
      questions: qs,
      complete: classes.length > 0 && classes.every(function (c) { return c.loaded; }),
      classes: classes,
      grade: {
        enrolled: gEn, taken: gTaken, loadedClasses: ld.length,
        avg: gAvg == null ? null : r1(gAvg),
        q: gTaken > 0 ? fixQ(normQ(g.q, qs), gqn) : null,
        qn: gqn,
        basis: gBasis != null && gBasis <= gEn ? gBasis : null,
        diffHidden: g.diffHidden === true,
        keepHidden: g.keepHidden === true,
        qKeep: normFlags(g.qKeep, qs.length)
      },
      comment: cleanComment(e.comment),
      savedAt: isStamp(str(e.savedAt)) ? str(e.savedAt) : ""
    };
  }
  function sortEntries(list) {
    return list.slice().sort(function (a, b) {
      var x = a.start || "9999", y = b.start || "9999";
      if (x !== y) return x < y ? -1 : 1;
      return (a.no || 99) - (b.no || 99);
    });
  }
  // 同じ配信が2つあるときは、集計日時が新しいほうを残す（重複させない）
  function dedupe(list) {
    var by = {};
    list.forEach(function (e) { var o = by[e.delivery]; if (!o || (e.asOf || "") >= (o.asOf || "")) by[e.delivery] = e; });
    return Object.keys(by).map(function (k) { return by[k]; });
  }
  function emptyHistory() {
    return { format: FORMAT, version: 1, cohort: str(EX.cohort) || "", updated: "", levelupComment: "", entries: [] };
  }
  // 読み込んだファイル（JSON）→ 分析履歴。形がちがうときは null
  function normHistory(obj) {
    if (!obj || typeof obj !== "object" || obj.format !== FORMAT) return null;
    var list = (Array.isArray(obj.entries) ? obj.entries : []).slice(0, MAX_ENTRIES).map(normEntry).filter(Boolean);
    return {
      format: FORMAT, version: 1,
      cohort: str(obj.cohort).slice(0, 30),
      updated: isStamp(str(obj.updated)) ? str(obj.updated) : "",
      levelupComment: cleanComment(obj.levelupComment),
      entries: sortEntries(dedupe(list))
    };
  }
  // 保存する項目を、ここで1つずつ決める（これ以外の項目はファイルに入りません）
  function rateOut(taken, enrolled) { var r = rate(taken, enrolled); return r == null ? null : r1(r); }
  function qrOut(q, qs) { return q ? q.map(function (v, i) { return v == null || !qs[i].full ? null : r1(v / qs[i].full * 100); }) : null; }
  function entryOut(e) {
    var g = e.grade;
    return {
      delivery: e.delivery, no: e.no, exam: e.exam, examName: e.examName,
      start: e.start, end: e.end, asOf: e.asOf, date: e.date,
      full: e.full,
      questions: e.questions.map(function (q) { return { label: q.label, full: q.full }; }),
      grade: {
        enrolled: g.enrolled, taken: g.taken, untaken: g.enrolled - g.taken, rate: rateOut(g.taken, g.enrolled),
        avg: g.avg, q: g.q, qr: qrOut(g.q, e.questions), qn: g.qn,
        loadedClasses: g.loadedClasses, basis: g.basis, diffHidden: !!g.diffHidden,
        keepHidden: !!g.keepHidden, qKeep: g.qKeep || null
      },
      classes: e.classes.map(function (c) {
        if (!c.loaded) return { name: c.name, no: c.no, enrolled: c.enrolled, loaded: false };
        return {
          name: c.name, no: c.no, enrolled: c.enrolled, loaded: true,
          taken: c.taken, untaken: c.enrolled - c.taken, rate: rateOut(c.taken, c.enrolled),
          avg: c.avg, q: c.q, qr: qrOut(c.q, e.questions), qn: c.qn,
          basis: c.basis, diffHidden: !!c.diffHidden,
          keepHidden: !!c.keepHidden, qKeep: c.qKeep || null
        };
      }),
      comment: e.comment, savedAt: e.savedAt
    };
  }
  function historyOut(h) {
    return {
      format: FORMAT, version: 1,
      note: "教員用・非公開：共通テスト模試のクラスごと・学年全体の集計（分析履歴）です。個人の名前・番号・得点・解答・提出状況は入っていません。GitHub・公開するフォルダには置かないでください。",
      cohort: h.cohort || "", updated: h.updated || "",
      levelupComment: h.levelupComment || "",
      entries: sortEntries(h.entries).map(entryOut)
    };
  }

  /* -----------------------------------------------------------
   * 2. 前回・初回との比較（配信日の順）
   * ----------------------------------------------------------- */
  // entries の中で、配信日が e より前のもの
  function earlier(entries, e) {
    return sortEntries(entries).filter(function (x) {
      if (x.delivery === e.delivery) return false;
      var a = x.start || "9999", b = e.start || "9999";
      return a < b || (a === b && (x.no || 99) < (e.no || 99));
    });
  }
  function prevOf(entries, e) { var l = earlier(entries, e); return l.length ? l[l.length - 1] : null; }
  function firstOf(entries, e) { var l = earlier(entries, e); return l.length ? l[0] : null; }
  function classIn(e, name) { return e ? e.classes.filter(function (c) { return c.name === name && c.loaded; })[0] || null : null; }
  function qIndex(e, label) {
    if (!e) return -1;
    for (var i = 0; i < e.questions.length; i++) if (e.questions[i].label === label) return i;
    return -1;
  }

  /* -----------------------------------------------------------
   * 3. 掲示用の非表示（もとの分析履歴は変えずに、写しを作る）
   * ----------------------------------------------------------- */
  function forPosting(e, min) {
    min = min >= 1 ? min : MIN;
    var x = JSON.parse(JSON.stringify(e));
    var nq = x.questions.length;
    function hide(o) { o.hidden = true; o.avg = null; o.q = null; }
    x.classes.forEach(function (c) { c.hidden = false; c.qHide = []; });
    x.grade.hidden = false;
    x.grade.qHide = [];
    var diffCls = false;
    x.classes.forEach(function (c) {
      if (!c.loaded) return;
      if (c.diffHidden) diffCls = true;
      if (c.diffHidden || c.keepHidden || (c.taken > 0 && c.taken < min)) hide(c);
    });
    // 集計し直しの差で非表示にしたクラスがあるとき・学年の受験者が少ないとき・前の集計で学年を非表示にしたときは、学年も非表示
    if (diffCls || x.grade.diffHidden || x.grade.keepHidden || (x.grade.taken > 0 && x.grade.taken < min)) hide(x.grade);
    // 学年の平均点との差から、非表示のクラスの結果を逆算できないようにする
    if (!x.grade.hidden && x.grade.avg != null) {
      var sumHidden = function () { return x.classes.reduce(function (s, c) { return s + (c.loaded && c.hidden ? c.taken : 0); }, 0); };
      var guard = 0;
      while (sumHidden() > 0 && sumHidden() < min && guard++ < 50) {
        var open = x.classes.filter(function (c) { return c.loaded && !c.hidden && c.taken > 0; })
          .sort(function (a, b) { return a.taken - b.taken; });
        if (!open.length) { hide(x.grade); break; }
        hide(open[0]);
      }
      // 見えているクラスが1つもなく、非表示のクラスが1つだけのときも、学年＝そのクラスになるので学年も非表示
      var shown = x.classes.filter(function (c) { return c.loaded && !c.hidden && c.taken > 0; });
      var hid = x.classes.filter(function (c) { return c.loaded && c.hidden; });
      if (!shown.length && hid.length === 1) hide(x.grade);
    }
    // 大問ごと：得点が入っている人（有効回答数）が少ないときは非表示。学年との差で逆算されないようにする
    for (var i = 0; i < nq; i++) {
      x.classes.forEach(function (c) {
        if (!c.loaded || c.hidden || !c.q || c.q[i] == null) return;
        var n = c.qn && c.qn[i] != null ? c.qn[i] : c.taken;
        if (n < min || (c.qKeep && c.qKeep[i])) { c.q[i] = null; c.qHide[i] = true; }
      });
      if (!x.grade.hidden && x.grade.q && x.grade.q[i] != null) {
        var gn = x.grade.qn && x.grade.qn[i] != null ? x.grade.qn[i] : x.grade.taken;
        // 集計し直しで非表示のままにした大問（学年・クラス）があるときは、学年のその大問も非表示
        var keepQ = (x.grade.qKeep && x.grade.qKeep[i]) ||
          x.classes.some(function (c) { return c.loaded && !c.hidden && c.qKeep && c.qKeep[i]; });
        var hidN = x.classes.reduce(function (s, c) {
          if (!c.loaded || !(c.hidden || c.qHide[i])) return s;
          var n = c.qn && c.qn[i] != null ? c.qn[i] : c.taken;
          return s + (n || 0);
        }, 0);
        if (keepQ || gn < min || (hidN > 0 && hidN < min)) { x.grade.q[i] = null; x.grade.qHide[i] = true; }
      }
    }
    x.classes.forEach(function (c) { if (c.q && !c.q.some(function (v) { return v != null; })) c.q = null; });
    return x;
  }

  /* -----------------------------------------------------------
   * 4. グラフ（SVG）
   * ----------------------------------------------------------- */
  var SERIES = [
    { color: "#EE3445", dash: "", mark: "square" },
    { color: "#2F95F2", dash: "9 5", mark: "triangle" },
    { color: "#FF9A1F", dash: "2 5", mark: "diamond" },
    { color: "#2DBE5C", dash: "12 4 3 4", mark: "ring" },
    { color: "#A77BF3", dash: "16 6", mark: "cross" },
    { color: "#E2367F", dash: "4 3", mark: "square" },
    { color: "#1FA6CC", dash: "10 3 2 3 2 3", mark: "triangle" },
    { color: "#8A6A00", dash: "6 6", mark: "diamond" },
    { color: "#6B3FC4", dash: "1 4", mark: "ring" }
  ];
  var GRADE_STYLE = { color: "#14298D", dash: "", mark: "circle", width: 5.5 };
  var MONO_GRAYS = ["#111", "#3a3a3a", "#5c5c5c", "#2a2a2a", "#4a4a4a"];
  function seriesStyle(i) { return SERIES[i % SERIES.length]; }
  // 白黒用：色は黒〜灰色、線の種類と点の形で見分ける
  function monoStyle(st, i) {
    return { color: st === GRADE_STYLE ? "#000" : MONO_GRAYS[i % MONO_GRAYS.length], dash: st.dash, mark: st.mark, width: st.width };
  }
  function markSVG(kind, x, y, s, color) {
    var c = ' stroke="#14298D" stroke-width="2"';
    switch (kind) {
      case "square": return '<rect x="' + (x - s) + '" y="' + (y - s) + '" width="' + (2 * s) + '" height="' + (2 * s) + '" fill="' + color + '"' + c + "/>";
      case "triangle": return '<path d="M' + x + " " + (y - s * 1.2) + "L" + (x + s * 1.15) + " " + (y + s * .9) + "L" + (x - s * 1.15) + " " + (y + s * .9) + 'Z" fill="' + color + '"' + c + "/>";
      case "diamond": return '<path d="M' + x + " " + (y - s * 1.3) + "L" + (x + s * 1.3) + " " + y + "L" + x + " " + (y + s * 1.3) + "L" + (x - s * 1.3) + " " + y + 'Z" fill="' + color + '"' + c + "/>";
      case "ring": return '<circle cx="' + x + '" cy="' + y + '" r="' + s + '" fill="#fff" stroke="' + color + '" stroke-width="3"/>';
      case "cross": return '<path d="M' + (x - s) + " " + (y - s) + "L" + (x + s) + " " + (y + s) + "M" + (x + s) + " " + (y - s) + "L" + (x - s) + " " + (y + s) + '" stroke="' + color + '" stroke-width="3.5" stroke-linecap="round"/>';
      default: return '<circle cx="' + x + '" cy="' + y + '" r="' + s + '" fill="' + color + '"' + c + "/>";
    }
  }
  // opt：width・height（SVG の座標）・max（縦軸の上）・ticks（目盛りの数）・unit・font（文字の大きさ）
  //      labels（横軸の名前）・notes（横軸の下の小さい字）・series：[{ name, values:[数 or null], style, showValues }]
  //      ※ 値が null の回は点を打たず、線もつなぎません（0点として描かない）
  function trendSVG(opt) {
    var W = opt.width || 960, H = opt.height || 300, F = opt.font || 15;
    var L = Math.round(F * 3.6), R = Math.round(F * 1.6), T = Math.round(F * 1.4), B = Math.round(F * (opt.notes ? 3.1 : 2.1));
    var max = opt.max || 100, ticks = opt.ticks || 4, unit = opt.unit || "";
    var n = opt.labels.length;
    var PAD = n <= 1 ? 0 : F * 1.5; // 最初と最後の点を少し内側に（数値が目盛りの数字と重ならないように）
    var x = function (i) { return n <= 1 ? (L + W - R) / 2 : L + PAD + (W - L - R - 2 * PAD) * i / (n - 1); };
    var y = function (v) { return T + (H - T - B) * (1 - Math.max(0, Math.min(max, v)) / max); };
    var s = '<svg class="xh-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opt.title || "推移のグラフ") + '">';
    for (var k = 0; k <= ticks; k++) {
      var v = max * k / ticks, yy = y(v);
      s += '<line x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '" stroke="#B9C2E6" stroke-width="1.5"' + (k ? ' stroke-dasharray="4 4"' : "") + "/>";
      s += '<text x="' + (L - F * .5) + '" y="' + (yy + F * .35) + '" text-anchor="end" font-size="' + F + '" font-weight="800" fill="#3B4A9C">' + (Math.round(v * 10) / 10) + unit + "</text>";
    }
    opt.labels.forEach(function (lb, i) {
      s += '<text x="' + x(i) + '" y="' + (H - B + F * 1.45) + '" text-anchor="middle" font-size="' + F + '" font-weight="900" fill="#14298D">' + esc(lb) + "</text>";
      if (opt.notes && opt.notes[i]) s += '<text x="' + x(i) + '" y="' + (H - B + F * 2.75) + '" text-anchor="middle" font-size="' + (F * .82) + '" font-weight="800" fill="#5B6185">' + esc(opt.notes[i]) + "</text>";
    });
    // 重ねる順：クラスの線 → 学年の線 → クラスの点 → 学年の点 → 数値（数値がほかの線・点にかくれないように）
    var sub = opt.series.filter(function (sr) { return !sr.showValues; });
    var main = opt.series.filter(function (sr) { return sr.showValues; });
    function pathOf(sr) {
      var st = sr.style || GRADE_STYLE;
      var d = "", pen = false;
      sr.values.forEach(function (v, i) {
        if (v == null) { pen = false; return; }
        d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1);
        pen = true;
      });
      return d ? '<path d="' + d + '" fill="none" stroke="' + st.color + '" stroke-width="' + (st.width || 3.2) + '" stroke-linejoin="round" stroke-linecap="round"' + (st.dash ? ' stroke-dasharray="' + st.dash + '"' : "") + "/>" : "";
    }
    function marksOf(sr) {
      var st = sr.style || GRADE_STYLE, out = "";
      sr.values.forEach(function (v, i) { if (v != null) out += markSVG(st.mark, x(i), y(v), st.width ? F * .48 : F * .36, st.color); });
      return out;
    }
    function valuesOf(sr) {
      var out = "";
      sr.values.forEach(function (v, i) {
        if (v == null) return;
        var ty = y(v) - F * .85;
        if (ty < F) ty = y(v) + F * 1.6;
        out += '<text x="' + x(i) + '" y="' + ty + '" text-anchor="middle" font-size="' + (F * 1.02) + '" font-weight="900" fill="#14298D" stroke="#fff" stroke-width="' + (F * .42) + '" stroke-linejoin="round" paint-order="stroke">' + f1(v) + "</text>";
      });
      return out;
    }
    sub.forEach(function (sr) { s += pathOf(sr); });
    main.forEach(function (sr) { s += pathOf(sr); });
    sub.forEach(function (sr) { s += marksOf(sr); });
    main.forEach(function (sr) { s += marksOf(sr); });
    main.forEach(function (sr) { s += valuesOf(sr); });
    return s + "</svg>";
  }
  function legendHTML(series) {
    return '<ul class="xh-legend">' + series.map(function (sr) {
      var st = sr.style || GRADE_STYLE;
      return '<li><svg viewBox="0 0 54 20" aria-hidden="true"><path d="M3 10H51" stroke="' + st.color + '" stroke-width="' + Math.min(st.width || 3.2, 5) + '"' + (st.dash ? ' stroke-dasharray="' + st.dash + '"' : "") + "/>" + markSVG(st.mark, 27, 10, 5.5, st.color) + "</svg>" + esc(sr.name) + "</li>";
    }).join("") + "</ul>";
  }

  window.TDX_EXAM = {
    FORMAT: FORMAT, MIN: MIN, MAX_COMMENT: MAX_COMMENT,
    // 道具
    esc: esc, num: num, int: int, r1: r1, f1: f1, rate: rate, md: md, mdw: mdw, ymd: ymd, noLabel: noLabel,
    diff: diff, signed: signed, cleanComment: cleanComment, commentHTML: commentHTML, isStamp: isStamp,
    // 大問
    normQuestions: normQuestions, configQuestions: configQuestions, configFull: configFull, sameQuestions: sameQuestions, questionsText: questionsText,
    // 分析履歴
    emptyHistory: emptyHistory, normHistory: normHistory, normEntry: normEntry, historyOut: historyOut, entryOut: entryOut, sortEntries: sortEntries,
    // 比較・掲示用
    prevOf: prevOf, firstOf: firstOf, classIn: classIn, qIndex: qIndex, forPosting: forPosting,
    // グラフ
    trendSVG: trendSVG, legendHTML: legendHTML, seriesStyle: seriesStyle, monoStyle: monoStyle, GRADE_STYLE: GRADE_STYLE
  };
})();
