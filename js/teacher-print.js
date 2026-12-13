/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  教員用 管理ツール  teacher-print.js
 * 掲示用PDF（pages/teacher-print.html：A4横・1枚・カラー／白黒。A3に拡大しても読める大きさ）
 * -------------------------------------------------------------
 * teacher-print.html?doc=training|result|levelup&mode=color|mono(&source=draft|published)(&delivery=配信のid)(&qmode=grade|class)
 *   PDF 01 training … TRAINING BATTLE（AIドリル 学習量ランキング）
 *                     1人平均・参加率・総取組問題数・6分野・前回からの変化・集計日
 *                     使うデータ：source=draft … この端末の下書き（tdx-startup-battle-draft）。ないときは公開中の js/battle-data.js
 *   PDF 02 result   … RESULT CHECK（共通テスト模試 学習成果・1回分）
 *                     基本情報（模試名・配信順序・集計日・学年平均・受験率・受験人数・前回差・初回差）・
 *                     クラス別の表（1組〜・学年：受験人数・受験率・総合平均・大問別平均・総合の前回差）・
 *                     大問別の得点率の棒グラフ（満点つき）・先生のコメント・メッセージ
 *   PDF 03 levelup  … LEVEL UP REPORT（共通テスト模試の推移）
 *                     CHECK01 総合点の推移／CHECK02 大問別の推移（2×2）／CHECK03 受験率の推移／
 *                     CHECK04 最新回のクラス別・大問別／CHECK05 前回・初回からの変化／先生のコメント
 * 模試（PDF 02・03）のデータ
 *   ・このページを開いた管理ツールのタブ（同じサイト）から、集計だけを直接受け取ります（URL・この端末には入れません）。
 *     受け取るのは、分析履歴を掲示用に非表示をすませたもの（js/exam-history.js の forPosting）だけです。
 *   ・管理ツールのタブを閉じる・ログアウトすると、このページの表示も消えます。
 *   ・#data=…（動作確認用のテスト用データ：集計だけの JSON を base64 にしたもの）で開いたときは、用紙に「SAMPLE」と表示します。
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var MSG = (C.exam && C.exam.messages) || {};
  var P = window.TDX_PLAN || null;
  var B = window.TDX_BATTLE;
  var X = window.TDX_EXAM;
  var sheet = document.querySelector("[data-pp-sheet]");
  if (!sheet || !B || !X) return;

  /* -----------------------------------------------------------
   * 小さな道具
   * ----------------------------------------------------------- */
  var esc = X.esc;
  function $(s) { return document.querySelector(s); }
  function query() {
    var o = {};
    location.search.replace(/^\?/, "").split("&").forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf("=");
      try {
        o[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "));
      } catch (e) { /* 読めない値は使わない */ }
    });
    return o;
  }
  // テスト用データ（#data=base64）。集計だけの JSON として読み、プログラムとしては実行しません
  function readHash() {
    var m = /^#data=([A-Za-z0-9+/=_-]+)$/.exec(location.hash || "");
    if (!m) return null;
    try {
      var bin = window.atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var obj = JSON.parse(new TextDecoder("utf-8").decode(bytes));
      return obj && typeof obj === "object" ? obj : null;
    } catch (e) { return null; }
  }
  function li(t) { return "<li>" + t + "</li>"; }
  function pct(v, max) { return max > 0 && v > 0 ? Math.max(3, Math.min(100, Math.round(v / max * 1000) / 10)) : 0; }
  function meter(v, max, cls) {
    return '<span class="pp-meter' + (cls ? " " + cls : "") + '" aria-hidden="true"><i style="width:' + pct(v, max) + '%"></i></span>';
  }
  function ymdw(iso) { return B.ymdw(iso); }
  function fileName(s) { return String(s).replace(/[\s　]+/g, "").replace(/[\\\/:*?"<>|]/g, "-"); }

  var Q = query();
  var DOC = /^(training|result|levelup)$/.test(Q.doc) ? Q.doc : "training";
  var MONO = Q.mode === "mono";
  var SOURCE = Q.source === "published" ? "published" : "draft";
  var QMODE = Q.qmode === "class" ? "class" : "grade";
  var SAMPLE = readHash();
  var srcText = "";
  var EXAM = null; // 管理ツールから受け取った模試の集計（このタブのメモリの中だけ）

  var CROWN = '<svg viewBox="0 0 100 70" aria-hidden="true"><path d="M8 62L4 14L30 36L50 6L70 36L96 14L92 62Z" fill="#FFE53B" stroke="#14298D" stroke-width="7" stroke-linejoin="round"/><circle cx="50" cy="40" r="7" fill="#EE3445" stroke="#14298D" stroke-width="4"/><circle cx="24" cy="47" r="5" fill="#5ED6F5" stroke="#14298D" stroke-width="3.5"/><circle cx="76" cy="47" r="5" fill="#5ED6F5" stroke="#14298D" stroke-width="3.5"/></svg>';
  var FIELD_COLORS = ["c-yellow", "c-red", "c-cyan", "c-blue", "c-green", "c-orange"];

  /* -----------------------------------------------------------
   * 使うデータ（集計だけ）
   * ----------------------------------------------------------- */
  function battleData() {
    if (SAMPLE) { srcText = "使うデータ：テスト用データ（SAMPLE・掲示に使わないでください）"; return B.normPublic(SAMPLE.battle || {}); }
    if (SOURCE === "draft") {
      var st = B.readDraft();
      if (st) { srcText = "使うデータ：編集中の集計（この端末の下書き・まだ公開していない内容）"; return B.buildPublic(st); }
      srcText = "使うデータ：編集中の下書きがないため、公開中のデータ（js/battle-data.js）";
      return B.published;
    }
    srcText = "使うデータ：公開中のデータ（js/battle-data.js）";
    return B.published;
  }
  // テスト用データの模試：分析履歴の形 → 管理ツールと同じ「掲示用の非表示」を通す
  function sampleExam(obj) {
    var h = X.normHistory(obj);
    if (!h) return { entries: [], levelupComment: "" };
    return { entries: h.entries.map(function (e) { return X.forPosting(e); }), levelupComment: h.levelupComment };
  }
  // 管理ツールから受け取った集計の形を確かめる（表示する文字は、すべて esc を通します）
  function cleanExam(m) {
    if (!m || typeof m !== "object" || !Array.isArray(m.entries)) return { entries: [], levelupComment: "" };
    var list = m.entries.filter(function (e) { return e && typeof e === "object" && e.grade && Array.isArray(e.classes) && Array.isArray(e.questions); }).slice(0, 40);
    return { entries: X.sortEntries(list), levelupComment: X.cleanComment(m.levelupComment) };
  }

  /* -----------------------------------------------------------
   * 共通の部品
   * ----------------------------------------------------------- */
  function headHTML(o) {
    return '<header class="pp-head ' + o.color + '">' +
      '<div class="pp-head__logo"><p class="pp-head__en"><span class="pop-text pop-text--yellow" data-text="' + esc(o.en) + '">' + esc(o.en) + "</span></p>" +
      '<p class="pp-head__ja">' + o.ja + "</p></div>" +
      '<div class="pp-head__center">' + (o.center || "") + "</div>" +
      '<div class="pp-head__meta">' + o.meta + "</div></header>";
  }
  function footHTML(notes, brandNote) {
    return '<footer class="pp-foot"><ul class="pp-foot__notes">' + notes.map(li).join("") + "</ul>" +
      '<p class="pp-foot__brand"><span>T-DX Lab</span>情報Ⅰ <b>START UP</b><small>' + (brandNote || "個人の名前・番号・得点はのせていません（クラスごと・学年全体の集計だけ）") + "</small></p></footer>";
  }
  function emptyHTML(title, text) {
    return '<p class="pp-empty"><b>' + esc(title) + "</b>" + text + "</p>";
  }
  function rankHTML(r) {
    return '<span class="pp-rank r' + Math.min(r, 4) + '">' + (r === 1 ? '<span class="pp-crown">' + CROWN + "</span>" : "") + "<b>" + r + "</b><small>位</small></span>";
  }
  // 前回からの変化（下がったときも、ことばは使わず数字だけ）
  //   short … 「前回から」を省く（せまい欄用。欄の見出しに「前回からの変化」と書く）
  function chg(n, unit, decimal, short) {
    if (n == null || isNaN(n)) return "";
    var v = decimal ? B.r1(n) : n;
    var t = v > 0 ? "+" + (decimal ? v.toFixed(1) : B.int(v)) : v < 0 ? "−" + (decimal ? (-v).toFixed(1) : B.int(-v)) : "±0";
    return '<span class="pp-chg ' + (v > 0 ? "is-up" : v < 0 ? "is-down" : "is-keep") + '">' + (short ? "" : "<small>前回から</small>") + t + unit + "</span>";
  }
  // 模試の差（+3.2点 など）。label：「前回から」「初回から」
  function dchip(n, unit, label) {
    if (n == null || isNaN(n)) return "";
    return '<span class="pp-chg ' + (n > 0 ? "is-up" : n < 0 ? "is-down" : "is-keep") + '">' + (label ? "<small>" + label + "</small>" : "") + X.signed(n) + unit + "</span>";
  }
  function rankChg(ch, key) {
    if (!ch) return "";
    if (ch.isNew) return '<span class="pp-chg is-new">NEW</span>';
    var n = ch.rank[key];
    if (n > 0) return '<span class="pp-chg is-up">▲' + n + " UP!</span>";
    if (n < 0) return '<span class="pp-chg is-down">▼' + (-n) + "</span>";
    return '<span class="pp-chg is-keep">→ キープ</span>';
  }
  function weeklyText() {
    if (!P || !P.getRecurring) return "毎週水曜日";
    var r = P.getRecurring("battle");
    return r ? P.weeklyText(r) : "毎週水曜日";
  }

  /* -----------------------------------------------------------
   * PDF 01 TRAINING BATTLE
   * ----------------------------------------------------------- */
  function trainingHTML(pub) {
    if (!pub || !pub.current) {
      return emptyHTML("TRAINING BATTLE", "AIドリルの集計がまだありません。<br>管理ツールの BATTLE MANAGEMENT で CSV を読み込んで集計してから開いてください。");
    }
    var cur = pub.current;
    var S = B.stats(cur);
    var Pv = pub.previous ? B.stats(pub.previous) : null;
    var D = B.changes(S, Pv);
    var g = S.grade, dg = D && D.sameClasses ? D.grade : null;
    document.title = "training-battle_" + cur.date + (MONO ? "_mono" : "");

    var head = headHTML({
      en: "TRAINING BATTLE!!", color: "c-yellow",
      ja: "AIドリル 学習量ランキング<small>CLASS BATTLE｜" + esc(pub.grade) + "年生 クラス対抗（" + esc(weeklyText()) + " 更新）</small>",
      center: "",
      meta: '<p class="pp-date"><span>集計日</span><b>' + esc(ymdw(cur.date)) + "</b></p>" +
        '<p class="pp-sub">集計期間：' + esc(B.periodText(cur)) + "（CSV取得日までの累計）</p>" +
        '<p class="pp-sub">' + (D ? "前回（" + esc(X.mdw(D.date)) + " 集計）からの変化を表示しています" : "今回が最初の集計です（前回との比較はありません）") + "</p>"
    });

    function stat(color, name, num, unit, sub, ch) {
      return '<li class="pp-stat ' + color + '"><span class="pp-stat__name">' + name + "</span>" + (ch || "") +
        '<span class="pp-stat__num"><b>' + num + "</b>" + unit + "</span>" +
        '<span class="pp-stat__sub">' + sub + "</span></li>";
    }
    var board = '<ul class="pp-board">' +
      '<li class="pp-board__tag">SCORE<br>BOARD<small>学年全体</small></li>' +
      stat("c-yellow", "1人あたりの平均", B.f1(g.avg), "問", "学年の問題数 ÷ 在籍人数", dg && chg(dg.avg, "問", true)) +
      stat("c-cyan", "学習参加率", B.f1(g.rate), "%", "1問以上取り組んだ人の割合", dg && chg(dg.rate, "pt", true)) +
      stat("c-green", "学習参加人数", B.int(g.participants), "人", "在籍 " + B.int(g.enrolled) + "人", dg && chg(dg.participants, "人")) +
      stat("c-red", "取り組んだ問題数", B.int(g.total), "問", "学年全体の合計", dg && chg(dg.total, "問")) +
      "</ul>";

    // MAIN BATTLE（1人平均）
    var list = B.sorted(S.classes, function (c) { return c.avg; });
    var max = list.length ? list[0].avg : 0;
    var main = '<section class="pp-box pp-main c-yellow" data-fit>' +
      '<header class="pp-box__head"><span class="pp-box__tag">MAIN BATTLE</span><h2 class="pp-box__title">1人平均取組問題数ランキング</h2><p class="pp-box__desc">クラスの練習問題数 ÷ 在籍人数（人数がちがっても同じ条件）</p></header>' +
      '<ol class="pp-mlist">' + list.map(function (c) {
        var r = c.rank.avg, ch = D ? D.classes[c.name] : null;
        return '<li class="' + (r === 1 ? "is-champ" : "") + '">' + rankHTML(r) +
          '<span class="pp-mlist__name">' + esc(c.name) + "</span>" + meter(c.avg, max) +
          '<span class="pp-mlist__val"><b>' + B.f1(c.avg) + "</b>問</span>" +
          '<span class="pp-mlist__chg">' + (ch && !ch.isNew ? chg(ch.avg, "問", true) : "") + rankChg(ch, "avg") + "</span></li>";
      }).join("") + "</ol></section>";

    function power(key, color, tag, title, desc, val, sub, meterMax, extra) {
      var l = B.sorted(S.classes, function (c) { return c[key]; });
      var mx = meterMax != null ? meterMax : (l.length ? l[0][key] : 0);
      return '<section class="pp-box ' + color + '" data-fit>' +
        '<header class="pp-box__head"><span class="pp-box__tag">' + tag + '</span><h2 class="pp-box__title">' + title + '</h2><p class="pp-box__desc">' + desc +
        (D ? "（右はしは前回からの変化）" : "") + "</p></header>" +
        '<ol class="pp-plist">' + l.map(function (c) {
          var r = c.rank[key], ch = D ? D.classes[c.name] : null;
          return "<li>" + rankHTML(r) + '<span class="pp-plist__name">' + esc(c.name) + "</span>" + meter(c[key], mx) +
            '<span class="pp-plist__val">' + val(c) + "<small>" + sub(c) + "</small></span>" +
            '<span class="pp-plist__chg">' + (ch && !ch.isNew ? extra(ch) : "") + rankChg(ch, key) + "</span></li>";
        }).join("") + "</ol></section>";
    }
    var side = '<div class="pp-tb-side">' +
      power("rate", "c-cyan", "TEAM POWER", "参加率ランキング", "1問以上解いた人数 ÷ 在籍人数 × 100",
        function (c) { return "<b>" + B.f1(c.rate) + "</b>%"; },
        function (c) { return B.int(c.participants) + " / " + B.int(c.enrolled) + "人"; }, 100,
        function (ch) { return chg(ch.rate, "pt", true, true); }) +
      power("total", "c-red", "TOTAL POWER", "総取組問題数ランキング", "クラス全員の練習問題数の合計",
        function (c) { return "<b>" + B.int(c.total) + "</b>問"; },
        function (c) { return "1人平均 " + B.f1(c.avg) + "問"; }, null,
        function (ch) { return chg(ch.total, "問", false, true); }) +
      "</div>";

    // FIELD BATTLE（6分野）
    var fields;
    if (S.hasFields) {
      fields = '<section class="pp-fields" data-fit>' +
        '<header class="pp-box__head"><span class="pp-box__tag c-green">FIELD BATTLE</span><h2 class="pp-box__title">6分野別ランキング</h2><p class="pp-box__desc">分野ごとの1人平均取組問題数（分野の問題数 ÷ 在籍人数）</p></header>' +
        '<div class="pp-fields__grid">' + cur.fields.map(function (name, k) {
          var get = function (c) { return c.fieldAvgs[k]; };
          var l = B.sorted(S.classes, get);
          return '<article class="pp-field ' + FIELD_COLORS[k] + '"><p class="pp-field__no">FIELD 0' + (k + 1) + "</p>" +
            '<h3 class="pp-field__name">' + esc(name) + "</h3><ol>" + l.map(function (c) {
              var r = c.fieldRanks[k];
              return '<li class="' + (r === 1 ? "is-champ" : "") + '"><span class="pp-field__rank">' + r + "<small>位</small></span>" +
                '<span class="pp-field__cls">' + (r === 1 ? '<span class="pp-field__crown">' + CROWN + "</span>" : "") + esc(c.name) + "</span>" +
                '<span class="pp-field__val">' + B.f1(get(c)) + "<small>問</small></span></li>";
            }).join("") + "</ol></article>";
        }).join("") + "</div></section>";
    } else {
      fields = '<p class="pp-nofields">FIELD BATTLE（6分野別ランキング）：今回の集計には分野ごとの問題数がないため、表示していません。</p>';
    }

    var notes = [
      "問題数：" + esc(cur.metricLabel) + "。1人平均＝クラスの問題数 ÷ 在籍人数（参加していない人もふくめた平均）。参加率＝1問以上解いた人数 ÷ 在籍人数 × 100",
      "順位は表示している数値（小数第1位まで）で決め、同じ数値は同じ順位です。並びが同じときはクラスの順。ランキングは " + esc(weeklyText()) + " に更新予定（START UP サイトの BATTLE でも見られます）",
      esc(MSG.volume || "AIドリルは学習量の指標。") + " どのクラスも、次の集計で順位を動かせる！ みんなの「1問」の積み重ねで勝負！"
    ];
    return head + board + '<div class="pp-tb-body">' + main + side + "</div>" + fields + footHTML(notes);
  }

  /* -----------------------------------------------------------
   * 模試の部品（PDF 02・03）
   * ----------------------------------------------------------- */
  function deliveryOf(id) { return P && P.delivery ? P.delivery(id) : null; }
  function examName(r) { var dv = deliveryOf(r.delivery); return r.examName || (dv && dv.exam ? dv.exam.name : "") || "共通テスト模試"; }
  function examNo(r) { var dv = deliveryOf(r.delivery); return r.no || (dv && dv.no) || null; }
  function avgCell(o, unit) {
    if (o && o.hidden) return '<span class="pp-hide">非表示</span>';
    if (!o || o.avg == null) return '<span class="pp-none">未集計</span>';
    return "<b>" + X.f1(o.avg) + "</b>" + (unit || "");
  }
  function qCell(o, i, q) {
    if (o.hidden || (o.qHide && o.qHide[i])) return '<span class="pp-hide">非表示</span>';
    var v = o.q ? o.q[i] : null;
    if (v == null) return '<span class="pp-none">未集計</span>';
    return "<b>" + X.f1(v) + "</b>" + (q.full ? "<small>" + X.f1(v / q.full * 100) + "%</small>" : "");
  }
  function commentBox(text, title) {
    if (!text) return "";
    return '<section class="pp-comment"><p class="pp-comment__tag">TEACHER\'S COMMENT</p><p class="pp-comment__title">' + esc(title || "先生から") + '</p><p class="pp-comment__text">' + X.commentHTML(text) + "</p></section>";
  }
  function examNotes() {
    return [
      "受験率＝受験人数 ÷ 対象人数（在籍）× 100。平均点は受験した人だけの平均で、受験していない人を0点として入れていません。大問別は、その大問に得点がある人だけの平均です",
      "受験した人が少ないクラスなど、個人の得点が分かってしまう数字は「非表示」にしています。「未集計」は結果を集計していないクラス・回です。クラスの順位は付けていません",
      esc(MSG.volume || "AIドリルは学習量の指標。") + esc(MSG.result || "共通テスト模試は学習成果の指標。") + " 自分の結果（Life is Tech Lesson の画面）と比べて、次の学習につなげよう"
    ];
  }

  /* -----------------------------------------------------------
   * PDF 02 RESULT CHECK（1回分）
   * ----------------------------------------------------------- */
  function resultHTML(data, id) {
    var list = data && data.entries ? data.entries : [];
    var r = list.filter(function (x) { return x.delivery === id; })[0] || list[list.length - 1];
    if (!r) return emptyHTML("RESULT CHECK", "共通テスト模試の分析履歴がありません。<br>管理ツールの EXAM MANAGEMENT で集計して、分析履歴に追加してから開いてください。");
    var dv = deliveryOf(r.delivery);
    var no = examNo(r), name = examName(r);
    var start = r.start || (dv && dv.ev.start), end = r.end || (dv && (dv.ev.end || dv.ev.start));
    var prev = X.prevOf(list, r), first = X.firstOf(list, r);
    var g = r.grade, rt = X.rate(g.taken, g.enrolled);
    var qs = r.questions;
    document.title = fileName("RESULT-CHECK_" + name + "_" + String(r.date || "").replace(/-/g, "") + (MONO ? "_白黒" : ""));

    var head = headHTML({
      en: "RESULT CHECK!!", color: "c-cyan",
      ja: "共通テスト模試 学習成果<small>順位を競うためではなく、学習成果を確認するための資料です</small>",
      center: '<p class="pp-exam__no">' + (no ? "第" + no + "回配信" : "共通テスト模試") + "</p>" +
        '<p class="pp-exam__name">' + esc(name) + "</p>" +
        (start ? '<p class="pp-exam__when">配信 ' + esc(X.mdw(start)) + " ▶ 受験期限 " + esc(X.mdw(end)) + "（23:59）</p>" : ""),
      meta: '<p class="pp-date"><span>集計日</span><b>' + esc(r.date ? ymdw(r.date) : "—") + "</b>" + (r.asOf ? "<small>" + esc(r.asOf.slice(11)) + " 時点</small>" : "") + "</p>" +
        '<p class="pp-sub">平均点は受験した人だけの平均です</p>'
    });

    // GRADE（学年全体）
    var gAvgPrev = prev ? X.diff(g.avg, prev.grade.avg) : null, gAvgFirst = first ? X.diff(g.avg, first.grade.avg) : null;
    var rtPrev = prev ? X.diff(rt, X.rate(prev.grade.taken, prev.grade.enrolled)) : null, rtFirst = first ? X.diff(rt, X.rate(first.grade.taken, first.grade.enrolled)) : null;
    var chips = function (a, b, unit) { var s = dchip(a, unit, "前回から") + dchip(b, unit, "初回から"); return s ? '<p class="pp-gstat__chg">' + s + "</p>" : ""; };
    var gboard = '<div class="pp-gboard">' +
      '<div class="pp-gstat c-yellow"><p class="pp-gstat__label">学年の平均点</p><p class="pp-gstat__val">' + avgCell(g, "点<small> / " + r.full + "点</small>") + "</p>" +
        (g.hidden ? "" : chips(gAvgPrev, gAvgFirst, "点")) + '<p class="pp-gstat__sub">受験した全員の平均（クラス平均の単純平均ではありません）</p></div>' +
      '<div class="pp-gstat c-cyan"><p class="pp-gstat__label">学年の受験率</p><p class="pp-gstat__val"><b>' + (rt == null ? "—" : X.f1(rt)) + "</b>%</p>" +
        chips(rtPrev, rtFirst, "pt") + '<p class="pp-gstat__sub">受験 ' + g.taken + "人 / 対象 " + g.enrolled + "人" + (r.complete ? "" : "（集計したクラス）") + "</p></div>" +
      '<div class="pp-gstat c-green"><p class="pp-gstat__label">受験人数</p><p class="pp-gstat__val"><b>' + g.taken + "</b>人</p>" +
        '<p class="pp-gstat__sub">未受験 ' + (g.enrolled - g.taken) + "人" + (prev ? "　前回 " + prev.grade.taken + "人" : "") + "</p></div>" +
      "</div>";

    // CLASS（組の順・順位なし）
    var cols = "grid-template-columns:19mm 17mm 21mm 25mm repeat(" + qs.length + ", minmax(0,1fr)) 21mm";
    // d：総合平均の前回差（非表示・未集計の回とは比べない）
    function row(c, isGrade, d) {
      if (!c.loaded) {
        return '<div class="pp-rt__row" style="' + cols + '"><span class="pp-rt__name">' + esc(c.name) + '</span><span class="pp-none pp-rt__span" style="grid-column:2 / -1">未集計（この回の結果を集計していません）</span></div>';
      }
      return '<div class="pp-rt__row' + (isGrade ? " is-grade" : "") + '" style="' + cols + '"><span class="pp-rt__name">' + esc(c.name) + "</span>" +
        '<span class="pp-rt__num"><b>' + c.taken + "</b>人</span>" +
        '<span class="pp-rt__num"><b>' + X.f1(X.rate(c.taken, c.enrolled)) + "</b>%</span>" +
        '<span class="pp-rt__num pp-rt__avg">' + avgCell(c, "点") + "</span>" +
        qs.map(function (q, i) { return '<span class="pp-rt__num pp-rt__q">' + qCell(c, i, q) + "</span>"; }).join("") +
        '<span class="pp-rt__num">' + (d == null ? '<span class="pp-none">—</span>' : dchip(d, "点")) + "</span></div>";
    }
    var gRow = { name: "学年", loaded: true, taken: g.taken, enrolled: g.enrolled, avg: g.avg, q: g.q, hidden: g.hidden, qHide: g.qHide };
    var gPrevD = !g.hidden && prev && !prev.grade.hidden ? X.diff(g.avg, prev.grade.avg) : null;
    var table = '<section class="pp-box c-cyan pp-rt" data-fit>' +
      '<header class="pp-box__head"><span class="pp-box__tag">CLASS</span><h2 class="pp-box__title">クラス別の結果</h2><p class="pp-box__desc">組の順（順位は付けていません）。大問は平均点と得点率</p></header>' +
      (r.complete ? "" : '<p class="pp-note pp-note--warn">まだ集計していないクラスがあります。学年の数字は、集計したクラスだけの値です。</p>') +
      '<div class="pp-rt__table"><div class="pp-rt__row pp-rt__row--head" style="' + cols + '"><span>クラス</span><span>受験人数</span><span>受験率</span><span>総合平均<small>/' + r.full + "点</small></span>" +
        qs.map(function (q) { return "<span>" + esc(q.label) + (q.full ? "<small>/" + q.full + "点</small>" : "") + "</span>"; }).join("") +
        "<span>総合の<br>前回差</span></div>" +
        r.classes.map(function (c) {
          var pc = prev ? X.classIn(prev, c.name) : null;
          return row(c, false, !c.hidden && pc && !pc.hidden ? X.diff(c.avg, pc.avg) : null);
        }).join("") +
        row(gRow, true, gPrevD) +
      "</div></section>";

    // QUESTION（大問別の得点率：学年全体・満点つき）
    var qbars = '<section class="pp-box c-green pp-qbars" data-fit>' +
      '<header class="pp-box__head"><span class="pp-box__tag">QUESTION</span><h2 class="pp-box__title">大問別の得点率（学年全体）</h2><p class="pp-box__desc">バーの右はし＝満点。得点率＝大問の平均点 ÷ 配点 × 100</p></header>' +
      '<ul class="pp-qbar">' + qs.map(function (q, i) {
        var hid = g.hidden || (g.qHide && g.qHide[i]);
        var v = !hid && g.q ? g.q[i] : null;
        var p = v != null && q.full ? v / q.full * 100 : null;
        return '<li class="pp-qbar__row q' + (i % 4 + 1) + '"><span class="pp-qbar__label">' + esc(q.label) + (q.full ? "<small>" + q.full + "点満点</small>" : "") + "</span>" +
          '<span class="pp-qbar__track"><i style="width:' + (p == null ? 0 : Math.max(1.5, Math.min(100, p))) + '%"></i><em style="left:25%"></em><em style="left:50%"></em><em style="left:75%"></em></span>' +
          '<span class="pp-qbar__val">' + (hid ? '<span class="pp-hide">非表示</span>' : p == null ? '<span class="pp-none">未集計</span>' : "<b>" + X.f1(p) + "</b>%<small>" + X.f1(v) + " / " + q.full + "点</small>") + "</span></li>";
      }).join("") + "</ul></section>";

    // メッセージ・先生のコメント
    var msg = '<section class="pp-rc-msg">' +
      '<p class="pp-rc-msg__main">模試は受けて終わりじゃない！！</p>' +
      '<p class="pp-rc-msg__sub">自分の結果と比較して、次の学習につなげよう！</p>' +
      '<ol class="pp-rc-msg__steps"><li><b>結果を確認</b>自分の得点・大問</li><li><b>弱点を発見</b>まちがえた問題</li><li><b>AIドリルで練習</b>必要ならレッスン</li><li><b>次の模試で確認</b>できたかチェック</li></ol>' +
      "</section>";
    var low = '<div class="pp-rc-low' + (r.comment ? " has-comment" : "") + '">' + qbars + '<div class="pp-rc-side">' + msg + commentBox(r.comment, "先生からのコメント") + "</div></div>";

    var notes = examNotes();
    if (prev) notes.splice(2, 0, "前回差＝" + esc(X.noLabel(examNo(prev)) + "配信（" + examName(prev) + "）") + "との差" + (first && first.delivery !== prev.delivery ? "、初回差＝" + esc(X.noLabel(examNo(first)) + "配信（" + examName(first) + "）") + "との差" : "") + "。模試ごとに問題の難しさがちがうため、差だけで学力の伸びは判断できません");
    return head + '<div class="pp-rc-body">' + gboard + table + "</div>" + low + footHTML(notes);
  }

  /* -----------------------------------------------------------
   * PDF 03 LEVEL UP REPORT（推移）
   * ----------------------------------------------------------- */
  function styleOf(st, i) { return MONO ? X.monoStyle(st, i) : st; }
  function levelupHTML(data) {
    var list = data && data.entries ? data.entries : [];
    if (!list.length) return emptyHTML("LEVEL UP REPORT", "共通テスト模試の分析履歴がありません。<br>管理ツールの EXAM MANAGEMENT で集計して、分析履歴に追加してから開いてください。");
    var last = list[list.length - 1];
    var prev = X.prevOf(list, last), first = X.firstOf(list, last);
    var qs = last.questions;
    document.title = fileName("LEVEL-UP-REPORT_" + (list.length) + "回分_" + String(last.date || "").replace(/-/g, "") + (MONO ? "_白黒" : ""));
    var labels = list.map(function (e) { return X.noLabel(examNo(e)) || "—"; });
    var notesX = list.map(function (e) { return e.start ? X.md(e.start) + "〜" : ""; });
    // クラス（組の順。どの回にもあるクラスを集める）
    var names = [];
    list.forEach(function (e) { e.classes.forEach(function (c) { if (names.indexOf(c.name) < 0) names.push(c.name); }); });
    function clsVal(e, nm, fn) { var c = e.classes.filter(function (x) { return x.name === nm; })[0]; return c && c.loaded ? fn(c) : null; }
    var gradeSt = styleOf(X.GRADE_STYLE, 0);

    // CHECK01 総合点の推移（縦軸 0〜100点・学年は太線）
    var s1 = [{ name: "学年全体", style: gradeSt, showValues: true, values: list.map(function (e) { return e.grade.hidden ? null : e.grade.avg; }) }]
      .concat(names.map(function (nm, i) {
        return { name: nm, style: styleOf(X.seriesStyle(i), i + 1), values: list.map(function (e) { return clsVal(e, nm, function (c) { return c.hidden ? null : c.avg; }); }) };
      }));
    var full = last.full || 100;
    var c1 = '<section class="pp-box pp-chart c-cyan pp-lv-c1" data-fit><header class="pp-box__head"><span class="pp-box__tag">CHECK 01</span><h2 class="pp-box__title">総合点の推移</h2><p class="pp-box__desc">平均点（' + full + "点満点）・太い線＝学年全体</p></header>" +
      X.trendSVG({ width: 640, height: 380, font: 18, max: full, ticks: 4, unit: "", labels: labels, notes: notesX, series: s1, title: "学年・クラス別の総合平均点の推移" }) + X.legendHTML(s1) + "</section>";

    // CHECK02 大問別の推移（2×2。縦軸の上は大問の配点）
    var mini = qs.map(function (q, i) {
      var ser = [{ name: "学年全体", style: gradeSt, showValues: true, values: list.map(function (e) {
        var k = X.qIndex(e, q.label);
        return k < 0 || e.grade.hidden || (e.grade.qHide && e.grade.qHide[k]) || !e.grade.q ? null : e.grade.q[k];
      }) }];
      if (QMODE === "class") {
        ser = ser.concat(names.map(function (nm, j) {
          return { name: nm, style: styleOf(X.seriesStyle(j), j + 1), values: list.map(function (e) {
            var k = X.qIndex(e, q.label);
            return k < 0 ? null : clsVal(e, nm, function (c) { return c.hidden || (c.qHide && c.qHide[k]) || !c.q ? null : c.q[k]; });
          }) };
        }));
      }
      return { q: q, series: ser };
    });
    var c2 = '<section class="pp-box pp-chart c-green pp-lv-c2" data-fit><header class="pp-box__head"><span class="pp-box__tag">CHECK 02</span><h2 class="pp-box__title">大問別の推移</h2><p class="pp-box__desc">大問ごとの平均点（縦軸の上＝その大問の配点）' + (QMODE === "class" ? "・太い線＝学年全体（クラスの線は CHECK 01 と同じ）" : "・学年全体") + "</p></header>" +
      '<div class="pp-lv-mini">' + mini.map(function (m) {
        return '<div class="pp-lv-mini__box"><p class="pp-lv-mini__title">' + esc(m.q.label) + "<small>" + (m.q.full ? m.q.full + "点満点" : "") + "</small></p>" +
          X.trendSVG({ width: 560, height: 250, font: 24, max: m.q.full || 100, ticks: 2, labels: labels, series: m.series, title: m.q.label + "の平均点の推移" }) + "</div>";
      }).join("") + "</div></section>";

    // CHECK03 受験率の推移
    var s3 = [{ name: "学年全体", style: gradeSt, showValues: true, values: list.map(function (e) { return X.rate(e.grade.taken, e.grade.enrolled); }) }]
      .concat(names.map(function (nm, i) {
        return { name: nm, style: styleOf(X.seriesStyle(i), i + 1), values: list.map(function (e) { return clsVal(e, nm, function (c) { return X.rate(c.taken, c.enrolled); }); }) };
      }));
    var rLast = X.rate(last.grade.taken, last.grade.enrolled);
    var rp = prev ? X.diff(rLast, X.rate(prev.grade.taken, prev.grade.enrolled)) : null, rf = first ? X.diff(rLast, X.rate(first.grade.taken, first.grade.enrolled)) : null;
    var c3 = '<section class="pp-box pp-chart c-yellow pp-lv-c3" data-fit><header class="pp-box__head"><span class="pp-box__tag">CHECK 03</span><h2 class="pp-box__title">受験率の推移</h2>' +
      '<p class="pp-box__desc">受験人数 ÷ 対象人数 × 100（線・点の形は CHECK 01 と同じ）</p>' +
      ((rp != null || rf != null) ? '<p class="pp-box__chg">' + dchip(rp, "pt", "学年 前回から") + dchip(rf, "pt", "初回から") + "</p>" : "") + "</header>" +
      X.trendSVG({ width: 520, height: 330, font: 22, max: 100, ticks: 4, unit: "%", labels: labels, series: s3, title: "学年・クラス別の受験率の推移" }) + "</section>";

    // CHECK04 最新回のクラス別・大問別
    var cols = "grid-template-columns:15mm 15mm 17mm repeat(" + qs.length + ", minmax(0,1fr))";
    function trow(c, isGrade) {
      if (!c.loaded) return '<div class="pp-rt__row" style="' + cols + '"><span class="pp-rt__name">' + esc(c.name) + '</span><span class="pp-none" style="grid-column:2 / -1">未集計</span></div>';
      return '<div class="pp-rt__row' + (isGrade ? " is-grade" : "") + '" style="' + cols + '"><span class="pp-rt__name">' + esc(c.name) + "</span>" +
        '<span class="pp-rt__num"><b>' + X.f1(X.rate(c.taken, c.enrolled)) + "</b>%</span>" +
        '<span class="pp-rt__num pp-rt__avg">' + avgCell(c, "") + "</span>" +
        qs.map(function (q, i) { return '<span class="pp-rt__num pp-rt__q">' + qCell(c, i, q) + "</span>"; }).join("") + "</div>";
    }
    var lg = last.grade;
    var c4 = '<section class="pp-box c-blue pp-lv-c4 pp-rt pp-rt--sm" data-fit><header class="pp-box__head"><span class="pp-box__tag">CHECK 04</span><h2 class="pp-box__title">最新回のクラス別・大問別</h2><p class="pp-box__desc">' + esc(X.noLabel(examNo(last)) + "配信　" + examName(last)) + "</p></header>" +
      '<div class="pp-rt__table"><div class="pp-rt__row pp-rt__row--head" style="' + cols + '"><span>クラス</span><span>受験率</span><span>総合<small>/' + full + "</small></span>" +
      qs.map(function (q) { return "<span>" + esc(q.label) + (q.full ? "<small>/" + q.full + "</small>" : "") + "</span>"; }).join("") + "</div>" +
      last.classes.map(function (c) { return trow(c, false); }).join("") +
      trow({ name: "学年", loaded: true, taken: lg.taken, enrolled: lg.enrolled, avg: lg.avg, q: lg.q, hidden: lg.hidden, qHide: lg.qHide }, true) +
      "</div></section>";

    // CHECK05 前回・初回からの変化（学年全体）
    function cmpRow(label, now, unit, pv, fs, hidden) {
      return "<tr><th>" + label + "</th><td>" + (hidden ? '<span class="pp-hide">非表示</span>' : now == null ? '<span class="pp-none">—</span>' : "<b>" + X.f1(now) + "</b>" + unit) + "</td>" +
        "<td>" + (hidden || pv == null ? '<span class="pp-none">—</span>' : dchip(pv, unit === "%" ? "pt" : unit)) + "</td>" +
        "<td>" + (hidden || fs == null ? '<span class="pp-none">—</span>' : dchip(fs, unit === "%" ? "pt" : unit)) + "</td></tr>";
    }
    function gq(e, label) {
      if (!e || e.grade.hidden || !e.grade.q) return null;
      var k = X.qIndex(e, label);
      if (k < 0 || (e.grade.qHide && e.grade.qHide[k]) || e.grade.q[k] == null || !e.questions[k].full) return null;
      return e.grade.q[k] / e.questions[k].full * 100;
    }
    var rows = cmpRow("総合平均", lg.avg, "点", prev && !prev.grade.hidden ? X.diff(lg.avg, prev.grade.avg) : null, first && !first.grade.hidden ? X.diff(lg.avg, first.grade.avg) : null, lg.hidden) +
      cmpRow("受験率", rLast, "%", rp, rf, false) +
      qs.map(function (q) {
        var now = gq(last, q.label);
        var hid = lg.hidden || (lg.qHide && lg.qHide[X.qIndex(last, q.label)]);
        return cmpRow(esc(q.label) + "<small>得点率</small>", now, "%", prev ? X.diff(now, gq(prev, q.label)) : null, first ? X.diff(now, gq(first, q.label)) : null, hid);
      }).join("");
    var c5 = '<section class="pp-box c-red pp-lv-c5" data-fit><header class="pp-box__head"><span class="pp-box__tag">CHECK 05</span><h2 class="pp-box__title">ここが変わった！</h2><p class="pp-box__desc">学年全体の、前回・初回との差</p></header>' +
      (prev ? '<table class="pp-cmp"><thead><tr><th></th><th>' + esc(X.noLabel(examNo(last))) + "</th><th>前回から</th><th>初回から</th></tr></thead><tbody>" + rows + "</tbody></table>"
        : '<p class="pp-note">比べられる前の回の記録がありません（2回目の結果から表示します）。</p>') +
      '<p class="pp-lv-msg">模試は受けて終わりじゃない！！<small>自分の結果と比較して、次の学習につなげよう！</small></p>' +
      "</section>";

    var head = headHTML({
      en: "LEVEL UP REPORT", color: "c-green",
      ja: "共通テスト模試 結果の推移<small>" + esc(MSG.result || "共通テスト模試は学習成果の指標。") + " 自分の成長を確かめよう</small>",
      center: '<p class="pp-exam__no">記録 ' + list.length + "回分</p>" +
        '<p class="pp-exam__when">' + esc(list.map(function (e) { return X.noLabel(examNo(e)); }).join("・")) + "配信</p>",
      meta: '<p class="pp-date"><span>集計日</span><b>' + esc(last.date ? ymdw(last.date) : "—") + "</b></p>" +
        '<p class="pp-sub">最新：' + esc(X.noLabel(examNo(last)) + "配信 " + examName(last)) + "</p>"
    });
    var notes = [
      "模試ごとに問題の難しさや受験した人がちがうため、点数の変化だけで学力が伸びた・下がったとは言えません。大問ごとの結果と、自分の解き直しで確認しよう",
      "平均点は受験した人だけの平均。受験率＝受験人数 ÷ 対象人数 × 100。結果のない回・非表示の回は点を打たず、線もつなぎません（0点としては描いていません）",
      esc(list.map(function (e) { return X.noLabel(examNo(e)) + "＝" + examName(e); }).join("／"))
    ];
    var comment = data.levelupComment ? commentBox(data.levelupComment, "先生からのコメント").replace('class="pp-comment"', 'class="pp-comment pp-comment--wide"') : "";
    return head + '<div class="pp-lv2-body">' + c1 + c2 + c3 + c4 + c5 + "</div>" + comment + footHTML(notes);
  }

  /* -----------------------------------------------------------
   * 1枚に収まっているかの確認（収まらないときは少しずつ小さくする）
   * ----------------------------------------------------------- */
  function overflowing() {
    if (sheet.scrollHeight > sheet.clientHeight + 1) return true;
    return Array.prototype.some.call(sheet.querySelectorAll("[data-fit], .pp-mlist li, .pp-plist li, .pp-rt__row, .pp-field"), function (el) {
      return el.scrollHeight > el.clientHeight + 1;
    });
  }
  function fit() {
    sheet.style.setProperty("--fit", 1);
    sheet.classList.remove("is-tight", "is-tighter");
    if (overflowing()) sheet.classList.add("is-tight");
    if (overflowing()) sheet.classList.add("is-tighter");
    var warn = $("[data-pp-warn]");
    var bad = overflowing();
    if (warn) {
      warn.hidden = !bad;
      warn.textContent = bad ? "1枚に収まっていない部分があります（切れて印刷されます）。クラスの数・名前の長さ・コメントの長さを確認してください。" : "";
    }
    sheet.setAttribute("data-fit-state", (bad ? "over" : sheet.classList.contains("is-tighter") ? "tighter" : sheet.classList.contains("is-tight") ? "tight" : "ok") + (sheet.classList.contains("is-many") ? " many" : ""));
    // 画面がせまいときは縮小して表示（印刷には影響しません）
    var w = sheet.offsetWidth, avail = document.documentElement.clientWidth - 24;
    sheet.style.setProperty("--fit", w > avail ? (avail / w).toFixed(3) : 1);
  }

  /* -----------------------------------------------------------
   * 表示
   * ----------------------------------------------------------- */
  function setTool(noData) {
    var names = { training: "PDF 01 TRAINING BATTLE", result: "PDF 02 RESULT CHECK", levelup: "PDF 03 LEVEL UP REPORT" };
    var title = $("[data-pp-title]");
    if (title) title.textContent = names[DOC] + "（" + (MONO ? "白黒" : "カラー") + "）";
    var src = $("[data-pp-src]");
    if (src) src.textContent = srcText;
    var pr = $("[data-pp-print]");
    if (pr) pr.disabled = noData;
  }
  function render(html) {
    if (SAMPLE) html += '<p class="pp-sample" aria-hidden="true">SAMPLE<small>テスト用データ（掲示に使わないでください）</small></p>';
    sheet.innerHTML = html;
    sheet.className = "pp-sheet pp-sheet--" + DOC;
    // クラスが7つ以上のときは、行を細くする
    var rowsMax = Math.max(sheet.querySelectorAll(".pp-mlist li").length, sheet.querySelectorAll(".pp-rt:not(.pp-rt--sm) .pp-rt__row").length - 2);
    if (rowsMax >= 7) sheet.classList.add("is-many");
    setTool(!!sheet.querySelector(".pp-empty"));
    fit();
  }
  function renderExam() {
    render(DOC === "result" ? resultHTML(EXAM, Q.delivery || "") : levelupHTML(EXAM));
  }
  function message(title, text) {
    EXAM = null;
    sheet.className = "pp-sheet pp-sheet--" + DOC;
    sheet.innerHTML = emptyHTML(title, text);
    setTool(true);
  }

  function init() {
    // 印刷のボタン・白黒の切りかえ
    var mode = $("[data-pp-mode]");
    if (mode) {
      mode.textContent = MONO ? "カラーにする" : "白黒にする";
      var keep = location.search.replace(/^\?/, "").split("&").filter(function (kv) { return kv && !/^mode=/.test(kv); });
      keep.push("mode=" + (MONO ? "color" : "mono"));
      mode.href = "?" + keep.join("&") + location.hash;
    }
    var pr = $("[data-pp-print]");
    if (pr) pr.addEventListener("click", function () { fit(); window.print(); });
    // 管理ツールから開いたときは、このタブを閉じて管理ツールのタブにもどる（管理ツールを2つ開かないように）
    var back = $("[data-pp-back]");
    if (back) back.addEventListener("click", function (e) {
      var op = null;
      try { op = window.opener && !window.opener.closed && window.opener.location.origin === location.origin ? window.opener : null; } catch (err) { op = null; }
      if (!op) return;
      e.preventDefault();
      try { op.focus(); } catch (err) { /* 何もしない */ }
      window.close();
    });
    window.addEventListener("resize", fit);
    window.addEventListener("beforeprint", fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

    if (DOC === "training") { render(trainingHTML(battleData())); return; }

    var title = DOC === "result" ? "RESULT CHECK" : "LEVEL UP REPORT";
    if (SAMPLE) {
      srcText = "使うデータ：テスト用データ（SAMPLE・掲示に使わないでください）";
      EXAM = sampleExam(SAMPLE.exam);
      renderExam();
      return;
    }
    // 管理ツールのタブ（このページを開いたタブ・同じサイト）から、集計を受け取る
    var op = null;
    try { op = window.opener && !window.opener.closed && window.opener.location.origin === location.origin ? window.opener : null; } catch (e) { op = null; }
    if (!op) {
      message(title, "このページだけでは表示できません。<br>管理ツール（教員用）の POSTING PDF から「印刷プレビューを開く」で開いてください。");
      return;
    }
    srcText = "使うデータ：管理ツールの分析履歴（掲示用に、少人数などの数字を非表示にした集計だけ）";
    message(title, "管理ツールから集計を受け取っています…");
    var answered = false;
    window.addEventListener("message", function (e) {
      if (e.origin !== location.origin || e.source !== window.opener) return; // 開いた管理ツールのタブからだけ受け取る
      var m = e.data;
      if (!m || typeof m !== "object") return;
      if (m.type === "tdx-print-wipe") { answered = true; message(title, "管理ツールでログアウトしたため、表示を消しました。"); return; }
      if (m.type !== "tdx-print-data") return;
      answered = true;
      if (!m.exam) { message(title, "管理ツールに分析履歴がありません。<br>EXAM MANAGEMENT で集計して、分析履歴に追加してから開き直してください。"); return; }
      EXAM = cleanExam(m.exam);
      renderExam();
    });
    op.postMessage({ type: "tdx-print-ready", doc: DOC }, "/");
    setTimeout(function () {
      if (!answered) message(title, "管理ツールから集計を受け取れませんでした。<br>管理ツールのタブの POSTING PDF から、もう一度開いてください。");
    }, 5000);
    // 管理ツールのタブが閉じられたら、表示を消す（集計を残さない）
    setInterval(function () {
      var gone = true;
      try { gone = !window.opener || window.opener.closed; } catch (e) { gone = true; }
      if (gone && EXAM) message(title, "管理ツールのタブが閉じられたため、表示を消しました。<br>もう一度、管理ツールの POSTING PDF から開いてください。");
    }, 2000);
  }
  // このタブを閉じる・ほかのページへ移るときは、表示を消す
  window.addEventListener("pagehide", function () { if (DOC !== "training") { EXAM = null; sheet.innerHTML = ""; } });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
