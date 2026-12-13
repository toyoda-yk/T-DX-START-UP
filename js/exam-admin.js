/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  教員用 管理ツール（pages/teacher-tool.html）  exam-admin.js
 * EXAM MANAGEMENT（共通テスト模試の集計・分析履歴・未提出者の確認）
 * -------------------------------------------------------------
 * ※ 模試の結果は、サイト（GitHub Pages）には公開しません。掲示用PDF（POSTING PDF）にして各クラスに掲示します。
 *
 * STEP 01 配信・模試・集計基準日時を選ぶ（配信の日程と模試の割り当ては js/schedule-data.js）。前回までの分析履歴を読み込む
 * STEP 02 模試の結果CSVを読み込む（クラスごとのファイルをまとめて・ドラッグ＆ドロップ・自動判別・確認・見出しの確認）
 * STEP 03 提出状況・未提出者（教員用：4けたの番号・未提出者一覧のプレビューとPDF保存・印刷・コピー・CSV・TXT・
 *         期限時点のスナップショット）
 * STEP 04 集計結果（学年・クラスの受験率・総合平均・大問別の平均と得点率・前回差・初回差）→ 分析履歴に追加・更新
 * STEP 05 分析履歴（教員用・非公開）：読み込み（復元）・保存（バックアップ）・一覧・削除
 *
 * ■ 集計のきまり（大問別まで。小問・分野別の分析はしません）
 *   ・受験人数＝得点に数値が入っている人（0点もふくむ）。平均点は受験した人だけで計算（未提出の人を0点にしない）
 *   ・学年の平均点は、受験した全員の平均（クラスの平均点の単純平均ではない）
 *   ・大問別の平均は、その大問に得点が入っている人（有効回答数）だけで計算（大問が空欄の人を0点にしない）
 *   ・受験者0人のクラスは「未集計」。CSVを読み込んでいないクラスは、未提出にも、受験率・平均点にも入れない
 *   ・クラスの順位は付けない
 *
 * ■ 個人情報の扱い
 *   ・CSV の中身（出席番号・得点・解答）と、そこから作る4けたの番号・未提出者の一覧は、このタブのメモリの中だけで使います。
 *   ・分析履歴（クラスごと・学年全体の集計と教員のコメント）も、このタブのメモリの中だけに置きます。
 *     localStorage・sessionStorage などには保存しません（模試の成績を、この端末に自動で残さない）。
 *     残すときは、教員が「分析履歴を保存」ボタンでダウンロードします（80回生_共通テスト模試_分析履歴_YYYYMMDD.json）。
 *   ・ページを離れる・タブを閉じる・再読み込み・ログアウトで消えます（wipe：js/teacher-tool.js から呼びます）。
 *     保存していない分析履歴があるときは、ページを離れる前に確認します。
 *   ・このページは外部と通信できない設定（CSP）で動いています。サーバーに送ることはありません。
 *   ・未提出者の一覧・スナップショットを残したいときは、教員が「保存」ボタンでこのPCにダウンロードします
 *     （GitHub・公開するフォルダには置かないでください）。
 * ============================================================= */
(function () {
  "use strict";

  var P = window.TDX_PLAN;
  var B = window.TDX_BATTLE;
  var X = window.TDX_EXAM;
  var CSV = window.TDX_EXAM_CSV;
  var root = document.querySelector("[data-ex]");
  if (!P || !X || !CSV || !root) return;

  var C = window.SITE_CONFIG || {};
  var EX = C.exam || {};
  var MIN = X.MIN;
  var CONFIG_Q = X.configQuestions();
  var CONFIG_FULL = X.configFull();
  var OLD_DRAFT_KEY = "tdx-startup-exam-draft"; // 以前の版で使っていた下書き（集計）。今は使わないので、開いたときに消します

  // ---- メモリの中だけ（保存しない）----
  var loaded = {};      // クラスid → { grade, no, label, rows, questions, full, examGuess, warnings, headWarn }
  var snapshot = null;  // 読み込んだスナップショット（比べるため）
  var history = null;   // 分析履歴（クラスごと・学年全体の集計とコメント）
  var dirty = false;    // 保存していない分析履歴の変更がある
  // ---- 画面の選択（個人情報ではない）----
  var sel = { delivery: "", exam: "", asOf: "" };

  function $(s) { return root.querySelector(s); }
  var esc = X.esc;
  var f1 = X.f1;
  var r1 = X.r1;
  function pad2(n) { return ("0" + n).slice(-2); }
  function nowJST() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 16); }
  function asOfText(s) { return s ? s.replace("T", " ").replace(/-/g, "/") : ""; }
  function mdw(iso) { return X.mdw(iso); }

  /* -----------------------------------------------------------
   * クラス（管理ツールの CLASS SETTINGS ＝ BATTLE の STEP 01 と共通）
   * ----------------------------------------------------------- */
  function classes() {
    var d = B && B.readDraft ? B.readDraft() : null;
    var s = d && d.settings;
    var grade = s && Number(s.grade) >= 1 ? Number(s.grade) : 2;
    var list = s && Array.isArray(s.classes) && s.classes.length
      ? s.classes.filter(function (c) { return c && c.target !== false; })
      : (Array.isArray(C.classes) ? C.classes : []);
    return list.map(function (c) {
      var no = Number(c.no), en = Number(c.enrolled);
      return { id: String(c.id || "k" + no), no: no, name: String(c.name || "").slice(0, 20), enrolled: en, grade: Number(c.grade) || grade };
    }).filter(function (c) { return c.name && c.no >= 1 && c.enrolled > 0; })
      .sort(function (a, b) { return a.no - b.no; });
  }
  function findClassByNo(grade, no) { return classes().filter(function (c) { return c.grade === grade && c.no === no; })[0] || null; }
  function num4(c, att) { return String(c.grade) + String(c.no) + pad2(att); }

  /* -----------------------------------------------------------
   * 配信・模試
   * ----------------------------------------------------------- */
  function deliveries() { return P.deliveries(); }
  function curDelivery() { return deliveries().filter(function (d) { return d.id === sel.delivery; })[0] || null; }
  function curExam() { return sel.exam ? P.getExam(sel.exam) : null; }
  // 集計基準日時（日本時間）から見た、配信の状況
  function phaseOf(dv, asOf) {
    if (!dv || !asOf) return "";
    var d = asOf.slice(0, 10), end = dv.ev.end || dv.ev.start;
    if (d < dv.ev.start) return "before";
    if (d === end && asOf.slice(11, 16) >= "23:59") return "deadline"; // 受験期限の日の 23:59 ちょうど＝期限の時点
    if (d <= end) return "open";  // 受験期限の日の 23:59 までは期限内
    return "closed";
  }
  var PHASE_LABEL = { before: "配信前", open: "未提出（期限内）", deadline: "未提出（受験期限の時点）", closed: "未提出（期限超過）" };
  var PHASE_STATE = { before: "配信前（まだ配信されていない時点）", open: "配信期間中（受験期限前）", deadline: "受験期限の時点（23:59）", closed: "受験期限後" };
  function examText(x) { return x ? x.name : "（模試が選ばれていません）"; }

  /* -----------------------------------------------------------
   * 集計（メモリの中だけ）
   * ----------------------------------------------------------- */
  function questionsOf() {
    var ids = Object.keys(loaded);
    return ids.length ? loaded[ids[0]].questions : CONFIG_Q;
  }
  function fullOf() {
    var ids = Object.keys(loaded);
    var f = ids.length ? loaded[ids[0]].full : null;
    return f || CONFIG_FULL;
  }
  // 大問別の平均：その大問に得点が入っている人（有効回答数）だけで計算する（空欄を0点にしない）
  function meanQ(rows, n) {
    var q = [], qn = [];
    for (var i = 0; i < n; i++) {
      var sum = 0, k = 0;
      for (var j = 0; j < rows.length; j++) {
        var v = rows[j].q ? rows[j].q[i] : null;
        if (v != null) { sum += v; k++; }
      }
      q.push(k ? r1(sum / k) : null);
      qn.push(k);
    }
    return { q: q.some(function (v) { return v != null; }) ? q : null, qn: qn };
  }
  function checksOf(c, L) {
    var seen = {}, dup = [], max = 0;
    L.rows.forEach(function (r) { if (seen[r.att]) dup.push(r.att); seen[r.att] = true; if (r.att > max) max = r.att; });
    var gaps = [];
    for (var i = 1; i <= max; i++) if (!seen[i]) gaps.push(i);
    var over = L.rows.filter(function (r) { return r.att > c.enrolled; }).map(function (r) { return r.att; });
    return { dup: dup.filter(function (v, i, a) { return a.indexOf(v) === i; }), gaps: gaps, over: over, rows: L.rows.length, diff: L.rows.length - c.enrolled };
  }
  function aggregate() {
    var cls = classes();
    var nq = questionsOf().length;
    var all = [];
    var list = cls.map(function (c) {
      var L = loaded[c.id];
      if (!L) return { id: c.id, name: c.name, no: c.no, grade: c.grade, enrolled: c.enrolled, loaded: false };
      var sub = L.rows.filter(function (r) { return r.status === "submitted"; });
      var none = L.rows.filter(function (r) { return r.status === "none"; });
      var chk = L.rows.filter(function (r) { return r.status === "check"; });
      all = all.concat(sub);
      var sum = sub.reduce(function (s, r) { return s + r.score; }, 0);
      var m = meanQ(sub, nq);
      return {
        id: c.id, name: c.name, no: c.no, grade: c.grade, enrolled: c.enrolled, loaded: true,
        taken: sub.length, none: none, check: chk, sub: sub,
        avg: sub.length ? r1(sum / sub.length) : null,
        q: m.q, qn: m.qn,
        qBlank: sub.length > 0 && m.qn.some(function (k) { return k < sub.length; }),
        checks: checksOf(c, L)
      };
    });
    var ld = list.filter(function (c) { return c.loaded; });
    var gEn = ld.reduce(function (s, c) { return s + c.enrolled; }, 0);
    var gSum = all.reduce(function (s, r) { return s + r.score; }, 0);
    var gm = meanQ(all, nq);
    return {
      classes: list,
      grade: {
        enrolled: gEn, taken: all.length,
        avg: all.length ? r1(gSum / all.length) : null,   // 学年平均＝受験した全員の平均（クラス平均の単純平均ではない）
        q: gm.q, qn: gm.qn,
        none: ld.reduce(function (s, c) { return s + c.none.length; }, 0),
        check: ld.reduce(function (s, c) { return s + c.check.length; }, 0)
      },
      loadedCount: ld.length, allCount: list.length
    };
  }

  /* -----------------------------------------------------------
   * 分析履歴の1回分を作る（集計だけ）
   * ----------------------------------------------------------- */
  function entryOf(id) { return history ? history.entries.filter(function (e) { return e.delivery === id; })[0] || null : null; }
  function buildEntry(agg) {
    var dv = curDelivery(), x = curExam();
    var old = entryOf(dv.id);
    var e = X.normEntry({
      delivery: dv.id, no: dv.no, exam: x ? x.id : "", examName: x ? x.name : "",
      start: dv.ev.start, end: dv.ev.end || dv.ev.start,
      asOf: sel.asOf.replace("T", " "), date: sel.asOf.slice(0, 10),
      full: fullOf(), questions: questionsOf(),
      grade: { avg: agg.grade.avg, q: agg.grade.q, qn: agg.grade.qn },
      classes: agg.classes.map(function (c) {
        return c.loaded
          ? { name: c.name, no: c.no, enrolled: c.enrolled, loaded: true, taken: c.taken, avg: c.avg, q: c.q, qn: c.qn }
          : { name: c.name, no: c.no, enrolled: c.enrolled, loaded: false };
      }),
      comment: old ? old.comment : "",
      savedAt: nowJST().replace("T", " ")
    });
    return { entry: e, old: old, notes: applyBasis(e, old) };
  }
  // 同じ配信を集計し直したとき：
  //   ・前の集計から受験者が少しだけ変わったクラスは、掲示用PDFで非表示にする
  //     （前に掲示した平均点との差から、あとから受けた人の得点が分かってしまうため）
  //   ・前の集計の掲示用PDFで非表示だったクラス・学年・大問は、非表示のままにする（keepHidden・qKeep）
  //     （前のPDFと新しいPDFを見比べて、非表示にした少人数の結果を逆算できないようにするため）
  //   ・大問ごとの有効回答数が、前に掲示したときから少しだけ変わったときも、その大問を非表示にする
  function applyBasis(e, old) {
    var notes = [];
    var op = old ? X.forPosting(old, MIN) : null; // 前の集計を掲示用PDFにしたときの表示・非表示
    function baseOf(o) { if (!o) return null; if (o.diffHidden) return o.basis; return o.taken >= MIN ? o.taken : null; }
    // 大問：前に非表示だった／前に出した有効回答数から少しだけ変わった → true
    function qKeepOf(cur, prev) {
      if (!prev || !cur.qn) return null;
      var any = false;
      var out = cur.qn.map(function (n, i) {
        var was = prev.qHide && prev.qHide[i];
        var pn = prev.qn && prev.qn[i] != null ? prev.qn[i] : null;
        var k = !!was || (pn != null && n != null && pn > 0 && n !== pn && Math.abs(n - pn) < MIN);
        if (k) any = true;
        return k;
      });
      return any ? out : null;
    }
    var kept = [];
    e.classes.forEach(function (c) {
      if (!c.loaded) return;
      var b = baseOf(old ? X.classIn(old, c.name) : null);
      var d = b != null ? c.taken - b : 0;
      if (b != null && b > 0 && c.taken > 0 && d !== 0 && Math.abs(d) < MIN) {
        c.diffHidden = true; c.basis = b;
        notes.push(c.name + "：前の集計（受験 " + b + "人）から " + Math.abs(d) + "人だけ" + (d > 0 ? "増えた" : "減った") + "ため、掲示用PDFでは平均点・大問別を非表示にします（学年も非表示）。");
      } else { c.diffHidden = false; c.basis = c.taken; }
      var oc = op ? X.classIn(op, c.name) : null;
      c.keepHidden = !!(oc && oc.hidden && oc.taken > 0);
      c.qKeep = oc && !oc.hidden ? qKeepOf(c, oc) : null;
      if (c.keepHidden && !c.diffHidden) kept.push(c.name);
    });
    var g = e.grade;
    var gb = old && old.grade ? (old.grade.diffHidden ? old.grade.basis : (old.grade.taken >= MIN ? old.grade.taken : null)) : null;
    var gd = gb != null ? g.taken - gb : 0;
    if (gb != null && gb > 0 && g.taken > 0 && gd !== 0 && Math.abs(gd) < MIN) {
      g.diffHidden = true; g.basis = gb;
      notes.push("学年全体：前の集計（受験 " + gb + "人）から " + Math.abs(gd) + "人だけ変わったため、掲示用PDFでは学年の平均点・大問別を非表示にします。");
    } else { g.diffHidden = false; g.basis = g.taken; }
    var og = op ? op.grade : null;
    g.keepHidden = !!(og && og.hidden && old.grade.taken > 0);
    g.qKeep = og && !og.hidden ? qKeepOf(g, og) : null;
    if (g.keepHidden && !g.diffHidden) kept.push("学年全体");
    if (kept.length) {
      notes.push(kept.join("・") + "：前の集計の掲示用PDFで非表示だったため、集計し直しても非表示のままにします（前のPDFとの見比べで逆算されないように）。" +
        "前の集計をまだ掲示していないときは、STEP 05 でこの回を分析履歴から削除してから追加し直すと、非表示を決め直せます。");
    }
    return notes;
  }

  /* -----------------------------------------------------------
   * 画面：メッセージ
   * ----------------------------------------------------------- */
  function msg(text, isError, where) {
    var el = $("[data-ex-msg" + (where ? "-" + where : "") + "]") || $("[data-ex-msg]");
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-error", !!isError);
  }

  /* -----------------------------------------------------------
   * STEP 01 配信・模試・集計基準日時
   * ----------------------------------------------------------- */
  function renderSetup() {
    var dvs = deliveries();
    var ds = $("[data-ex-delivery]");
    ds.innerHTML = dvs.length ? dvs.map(function (d) {
      var st = P.STATUS_LABEL[P.deliveryStatus(d.ev)];
      return '<option value="' + esc(d.id) + '"' + (d.id === sel.delivery ? " selected" : "") + ">" +
        esc("第" + d.no + "回配信　" + mdw(d.ev.start) + "〜" + mdw(d.ev.end || d.ev.start) + "　" + (d.exam ? d.exam.name : "模試：未設定") + "（" + st + "）") + "</option>";
    }).join("") : '<option value="">配信の予定がありません（教員メニューの EXAM MASTER で追加）</option>';
    var xs = $("[data-ex-exam]");
    var exams = P.exams().filter(function (x) { return x.active !== false || x.id === sel.exam; });
    xs.innerHTML = '<option value="">（模試を選んでください）</option>' + exams.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === sel.exam ? " selected" : "") + ">" + esc(x.name) + "</option>";
    }).join("");
    $("[data-ex-asof]").value = sel.asOf;
    var dv = curDelivery(), x = curExam();
    var ph = phaseOf(dv, sel.asOf);
    var info = [];
    if (dv) {
      info.push("<div><dt>配信</dt><dd>第" + dv.no + "回配信（" + esc(mdw(dv.ev.start)) + "〜" + esc(mdw(dv.ev.end || dv.ev.start)) + " 23:59）</dd></div>");
      info.push("<div><dt>配信に割り当てた模試</dt><dd>" + (dv.exam ? esc(dv.exam.name) : "未設定（教員メニュー TEACHER MENU の EXAM MASTER で設定）") + "</dd></div>");
    }
    info.push("<div><dt>この集計の模試</dt><dd>" + esc(examText(x)) + "</dd></div>");
    info.push("<div><dt>集計基準日時の状況</dt><dd><b>" + esc(PHASE_STATE[ph] || "—") + "</b>" + (ph ? "　未提出の表示：" + esc(PHASE_LABEL[ph]) : "") + "</dd></div>");
    $("[data-ex-info]").innerHTML = info.join("");
    var warn = []; // 画面に出す HTML（文字は esc 済み）
    if (dv && dv.exam && x && dv.exam.id !== x.id) warn.push(esc("配信に割り当てた模試（" + dv.exam.name + "）と、この集計で選んだ模試がちがいます。正しい模試か確認してください。"));
    if (dv && !x) warn.push(esc("この集計の模試を選んでください（自動では決めません）。"));
    var g = guessFromFiles();
    if (g && !x) {
      var cand = P.exams().filter(function (e) { return Number(e.year) === g.year && Number(e.round) === g.round; })[0];
      warn.push(esc("読み込んだファイル名からは「" + g.year + "年度 第" + g.round + "回」と読めます。") +
        (cand ? '<button class="t-btn t-btn--sub ex-inline" type="button" data-ex-use-guess="' + esc(cand.id) + '">「' + esc(cand.name) + "」を選ぶ</button>" : esc("（模試マスターにこの模試がありません。教員メニューで追加してください）")));
    }
    var w = $("[data-ex-setup-warn]");
    w.hidden = !warn.length;
    w.innerHTML = warn.map(function (t) { return "<p>" + t + "</p>"; }).join("");
    var cls = classes();
    $("[data-ex-classes]").innerHTML = cls.map(function (c) { return "<li><b>" + esc(c.name) + "</b>" + c.enrolled + "人</li>"; }).join("") +
      '<li class="ex-classes__sum">合計 ' + cls.reduce(function (s, c) { return s + c.enrolled; }, 0) + "人</li>";
  }
  function guessFromFiles() {
    var ids = Object.keys(loaded);
    for (var i = 0; i < ids.length; i++) if (loaded[ids[i]].examGuess) return loaded[ids[i]].examGuess;
    return null;
  }

  /* -----------------------------------------------------------
   * STEP 02 CSV の読み込み
   * ----------------------------------------------------------- */
  function setLog(items) {
    var ul = $("[data-ex-log]");
    ul.hidden = !items.length;
    ul.innerHTML = items.map(function (it) { return '<li class="' + (it.err ? "is-error" : it.warn ? "is-warn" : "is-ok") + '">' + esc(it.text) + "</li>"; }).join("");
  }
  // CSVの大問の見出し・配点が、設定（第1問20点・第2問30点・第3問25点・第4問25点、合計100点）とちがうときの注意
  function headerWarning(p) {
    var same = X.sameQuestions(p.questions, CONFIG_Q) && (p.full == null || p.full === CONFIG_FULL);
    return same ? "" : "大問の見出し・配点が設定とちがいます（CSV：" + X.questionsText(p.questions) + (p.full ? "、合計" + p.full + "点" : "") + "／設定：" + X.questionsText(CONFIG_Q) + "、合計" + CONFIG_FULL + "点）。CSVの形・模試を確認してください（集計はCSVの配点で行います）。";
  }
  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    if (!curDelivery()) { setLog([{ err: true, text: "先に STEP 01 で配信を選んでください。" }]); return; }
    var log = [];
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        var label = String(file.name || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 80);
        if (!/\.csv$/i.test(label)) { log.push({ err: true, text: label + "：CSVファイルではないため読み込みませんでした（Excel は「CSV UTF-8」で保存してから）。" }); return; }
        return CSV.readFile(file).then(function (text) {
          var p = CSV.parse(text, label);
          text = null;
          if (p.errors.length) { log.push({ err: true, text: label + "：" + p.errors.slice(0, 3).join(" ") }); return; }
          // 別の模試のファイルが混ざらないように
          var x = curExam(), g = p.examGuess, prev = guessFromFiles();
          if (g && x && (Number(x.year) !== g.year || Number(x.round) !== g.round)) {
            log.push({ err: true, text: label + "：ファイル名は「" + g.year + "年度 第" + g.round + "回」ですが、STEP 01 で選んだ模試は「" + x.name + "」です。別の模試のCSVが混ざらないよう、読み込みませんでした。" });
            return;
          }
          if (g && !x && prev && (prev.year !== g.year || prev.round !== g.round)) {
            log.push({ err: true, text: label + "：先に読み込んだファイル（" + prev.year + "年度 第" + prev.round + "回）と模試の回がちがうため、読み込みませんでした。" });
            return;
          }
          var ids = Object.keys(loaded);
          if (ids.length && !X.sameQuestions(loaded[ids[0]].questions, p.questions)) {
            log.push({ err: true, text: label + "：大問の数・配点が、先に読み込んだファイルとちがうため読み込みませんでした（別の模試のCSVではないか確認してください）。" });
            return;
          }
          var hw = headerWarning(p);
          var cls = classes();
          var grade = cls.length ? cls[0].grade : 2;
          Object.keys(p.groups).forEach(function (gk) {
            var gr = p.groups[gk];
            if (gr.grade !== grade) { log.push({ err: true, text: label + "：" + gr.grade + "年生のデータです（このツールの学年は" + grade + "年）。読み込みませんでした。" }); return; }
            var c = findClassByNo(gr.grade, gr.no);
            if (!c) { log.push({ err: true, text: label + "：" + gr.grade + "年" + gr.no + "組は、クラス設定（BATTLE MANAGEMENT の STEP 01）にありません。読み込みませんでした。" }); return; }
            var again = !!loaded[c.id];
            loaded[c.id] = { grade: c.grade, no: c.no, label: label, rows: gr.rows, questions: p.questions, full: p.full, examGuess: g, warnings: p.warnings.slice(), headWarn: hw };
            var ws = p.warnings.concat(hw ? [hw] : []);
            log.push({ warn: ws.length > 0, text: label + " → " + c.name + "（" + gr.rows.length + "人）" + (again ? "：読み込み直しました（前のファイルと入れかえ）" : "") + (ws.length ? "　※ " + ws.join(" ") : "") });
          });
        }).catch(function () { log.push({ err: true, text: label + "：読み込めませんでした（ファイルが開けないか、形がちがいます）。" }); });
      });
    });
    chain.then(function () { setLog(log); renderAll(); });
  }
  function clearLoaded(silent) {
    loaded = {};
    snapshot = null;
    if (!silent) setLog([]);
  }
  function moveClass(fromId, toId) {
    if (!loaded[fromId] || fromId === toId) return;
    if (loaded[toId] && !window.confirm("移動先のクラスには、すでにファイルが読み込まれています。入れかえますか？")) { renderAll(); return; }
    loaded[toId] = loaded[fromId];
    delete loaded[fromId];
    var to = classes().filter(function (c) { return c.id === toId; })[0];
    if (to) { loaded[toId].grade = to.grade; loaded[toId].no = to.no; }
    renderAll();
  }
  // クラス設定が保存されて、クラスの見分け用の記号（id）が変わったとき（例：この端末で初めて BATTLE の
  // CSV を読み込んだとき）に、読み込みずみの模試のCSVを、同じ学年・組のクラスにつけかえる（消えたように見えないように）
  function remapLoaded() {
    var cur = classes(), byId = {};
    cur.forEach(function (c) { byId[c.id] = true; });
    Object.keys(loaded).forEach(function (k) {
      if (byId[k]) return;
      var e = loaded[k];
      var to = cur.filter(function (c) { return c.grade === e.grade && c.no === e.no; })[0];
      if (to && !loaded[to.id]) { loaded[to.id] = e; delete loaded[k]; }
    });
  }
  function renderLoad(agg) {
    var cls = classes();
    var opts = function (cur) {
      return cls.map(function (k) { return '<option value="' + esc(k.id) + '"' + (k.id === cur ? " selected" : "") + ">" + esc(k.name) + "</option>"; }).join("");
    };
    $("[data-ex-load]").innerHTML = agg.classes.map(function (c) {
      if (!c.loaded) return '<tr class="is-empty"><th scope="row">' + esc(c.name) + '</th><td><span class="ex-tag ex-tag--gray">未読込</span></td><td>—</td><td>—</td><td>' + c.enrolled + "</td><td>—</td><td>—</td><td>—</td><td>未読込のクラスは、未提出に数えません</td><td></td></tr>";
      var L = loaded[c.id], k = c.checks;
      var notes = [];
      if (k.dup.length) notes.push('<span class="ex-bad">出席番号の重複：' + k.dup.length + "件（" + esc(k.dup.map(function (a) { return num4(c, a); }).join("、")) + "）</span>");
      if (k.diff) notes.push("CSVの人数と在籍人数の差：" + (k.diff > 0 ? "+" : "") + k.diff + "人");
      if (k.gaps.length) notes.push("欠番：" + esc(k.gaps.map(function (a) { return num4(c, a); }).join("、")));
      if (k.over.length) notes.push("在籍人数より大きい出席番号：" + k.over.length + "件");
      if (c.qBlank) notes.push("大問の得点が空欄の受験者がいます（その大問は、得点がある人だけで平均）");
      if (L.headWarn) notes.push('<span class="ex-bad">大問の見出し・配点が設定とちがいます</span>');
      if (!notes.length) notes.push('<span class="ex-good">OK</span>');
      return "<tr><th scope=\"row\">" + esc(c.name) + '</th><td><span class="ex-tag">読込済</span></td><td class="ex-file">' + esc(L.label) + "</td><td>" + k.rows + "</td><td>" + c.enrolled + "</td><td>" + c.taken + "</td><td>" + c.none.length + "</td><td>" + c.check.length + "</td><td>" + notes.join("<br>") + "</td>" +
        '<td class="ex-ops"><label class="ex-move"><span>クラスを直す</span><select data-ex-move="' + esc(c.id) + '">' + opts(c.id) + '</select></label><button class="t-btn t-btn--sub sa-del" type="button" data-ex-remove="' + esc(c.id) + '">取り消し</button></td></tr>';
    }).join("");
    var miss = agg.classes.filter(function (c) { return !c.loaded; });
    var m = $("[data-ex-missing]");
    m.hidden = !miss.length || !agg.loadedCount;
    m.textContent = "まだ読み込んでいないクラス：" + miss.map(function (c) { return c.name; }).join("、") + "（未読込のクラスは、未提出にも、受験率・平均点にも入りません）";
  }

  /* -----------------------------------------------------------
   * STEP 03 提出状況・未提出者（教員用）
   *   ・4けたの番号と未提出者の一覧は、ここでメモリの中だけで作ります（この端末にもサーバーにも保存しません）。
   *   ・未提出者一覧（A4縦・白黒）：プレビュー・PDF保存／印刷（ブラウザの印刷機能でPDFにする。サーバーには送りません）
   *   ・4桁番号の一括コピー・クラス別コピー（Teams に貼り付け）・CSV・TXT・期限時点のスナップショット
   *   ・のせるのは4けたの番号だけです（氏名・学籍番号・得点・解答はのせません）。
   * ----------------------------------------------------------- */
  // 集計日時の状況（期限時点の記録と、最新の提出状況を区別する）
  var STATE_TEXT = { before: "配信前の状態", open: "受験期限前の途中経過", deadline: "受験期限の時点の記録", closed: "受験期限後の最新の提出状況" };
  function deadlineText(dv) { return dv ? P.fmtDate(dv.ev.end || dv.ev.start, "ymdw") + " 23:59" : "（配信が選ばれていません）"; }
  function asOfLong(s) { return s ? P.fmtDate(s.slice(0, 10), "ymdw") + " " + s.slice(11, 16) : "（未入力）"; }
  function headerLines() {
    var dv = curDelivery(), x = curExam(), ph = phaseOf(dv, sel.asOf);
    return {
      title: "第" + (dv ? dv.no : "?") + "回配信（" + examText(x) + "）",
      exam: examText(x),
      no: dv ? dv.no : null,
      when: dv ? "配信 " + mdw(dv.ev.start) + " 〜 受験期限 " + mdw(dv.ev.end || dv.ev.start) + " 23:59" : "",
      deadline: deadlineText(dv),
      asOf: "集計基準 " + asOfText(sel.asOf) + " 時点（" + (PHASE_STATE[ph] || "") + "）",
      asOfLong: asOfLong(sel.asOf),
      phase: ph,
      state: STATE_TEXT[ph] || "",
      label: PHASE_LABEL[ph] || "未提出"
    };
  }
  // 出席番号の順の4けたの番号
  function unsubOf(c) { return c.none.map(function (r) { return r.att; }).sort(function (a, b) { return a - b; }).map(function (a) { return num4(c, a); }); }
  function checkOf(c) { return c.check.slice().sort(function (a, b) { return a.att - b.att; }).map(function (r) { return { n: num4(c, r.att), reason: r.reason }; }); }
  // 全員提出済み：未提出も要確認もなく、CSVの人数が在籍人数と同じ（CSVにいない人がいない）とき
  function allDone(c) { return c.loaded && !c.none.length && !c.check.length && c.checks.rows === c.enrolled; }
  function classLine(c) {
    return c.loaded ? c.name + "　未提出" + unsubOf(c).length + "人／" + c.enrolled + "人" : c.name + "　未集計（CSV未読み込み）／" + c.enrolled + "人";
  }
  function classBody(c) {
    if (!c.loaded) return [];
    var list = unsubOf(c), ch = checkOf(c), out = [];
    out.push(list.length ? list.join("　") : allDone(c) ? "全員提出済み！！" : "未提出者なし");
    if (ch.length) out.push("要確認" + ch.length + "人：" + ch.map(function (x) { return x.n; }).join("　"));
    return out;
  }
  // クラス別コピー
  function classText(c, h) {
    return [classLine(c)].concat(classBody(c), ["（" + h.exam + "／" + asOfText(sel.asOf) + " 時点・" + h.state + "）"]).join("\n");
  }
  // 4桁番号の一括コピー・TXT
  function allText(agg) {
    var h = headerLines();
    var lines = ["【情報Ⅰ 共通テスト模試 未提出者一覧】" + h.exam, "提出期限：" + h.deadline, "集計日時：" + h.asOfLong + "（" + h.state + "）", "※ 教員用・取扱注意", ""];
    agg.classes.forEach(function (c) { lines.push(classLine(c)); classBody(c).forEach(function (l) { lines.push(l); }); lines.push(""); });
    return lines.join("\n").replace(/\n+$/, "\n");
  }
  function csvText(agg) {
    var h = headerLines();
    var rows = [["クラス", "番号", "状態", "メモ", "集計基準日時", "配信", "模試"]];
    agg.classes.forEach(function (c) {
      if (!c.loaded) return;
      unsubOf(c).forEach(function (n) { rows.push([c.name, n, h.label, "", asOfText(sel.asOf), h.title, examText(curExam())]); });
      checkOf(c).forEach(function (x) { rows.push([c.name, x.n, "要確認", x.reason, asOfText(sel.asOf), h.title, examText(curExam())]); });
    });
    return "﻿" + rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\r\n") + "\r\n";
  }
  function renderUnsub(agg) {
    var box = $("[data-ex-unsub]");
    var h = headerLines();
    var g = agg.grade;
    $("[data-ex-summary]").innerHTML = agg.loadedCount ? (
      '<div class="ex-sum"><span>対象人数</span><b>' + g.enrolled + "</b>人<small>（読み込んだ " + agg.loadedCount + "クラスの在籍）</small></div>" +
      '<div class="ex-sum"><span>提出済み</span><b>' + g.taken + "</b>人</div>" +
      '<div class="ex-sum ex-sum--red"><span>' + esc(h.label) + "</span><b>" + g.none + "</b>人</div>" +
      '<div class="ex-sum ex-sum--yellow"><span>要確認</span><b>' + g.check + "</b>人</div>" +
      '<p class="ex-sum__asof">' + esc(h.asOf) + "　" + esc(h.title) + "</p>"
    ) : '<p class="t-note">STEP 02 で CSV を読み込むと、ここに提出状況が出ます。</p>';
    var name = $("[data-ex-pdfname]");
    if (name) name.textContent = pdfName() + ".pdf";
    if (!agg.loadedCount) { box.innerHTML = ""; $("[data-ex-check]").innerHTML = ""; $("[data-ex-unsub-btns]").hidden = true; renderPreview(agg); renderCompare(agg); return; }
    $("[data-ex-unsub-btns]").hidden = false;
    box.innerHTML = agg.classes.map(function (c) {
      if (!c.loaded) return '<div class="ex-cls is-empty"><p class="ex-cls__head"><b>' + esc(c.name) + "</b>未集計（CSV未読み込み。未提出に数えていません）／在籍 " + c.enrolled + "人</p></div>";
      var list = unsubOf(c), ch = checkOf(c);
      return '<div class="ex-cls"><p class="ex-cls__head"><b>' + esc(c.name) + "</b>未提出 " + '<span class="ex-cls__n">' + list.length + "人</span>／" + c.enrolled + "人<small>提出済み " + c.taken + "人" + (c.check.length ? "・要確認 " + c.check.length + "人" : "") + (c.checks.diff ? "・CSVの人数 " + c.checks.rows + "人" : "") + "</small>" +
        '<button class="t-btn t-btn--sub ex-copy" type="button" data-ex-copy="' + esc(c.id) + '" aria-label="' + esc(c.name) + 'の未提出者をコピー">クラス別コピー</button></p>' +
        '<p class="ex-cls__list">' + (list.length ? list.map(function (n) { return "<span>" + esc(n) + "</span>"; }).join("") : allDone(c) ? '<em class="ex-cls__ok">全員提出済み！！</em>' : '<em class="ex-good">未提出者なし</em>') + "</p>" +
        (ch.length ? '<p class="ex-cls__chk">要確認 ' + ch.length + "人：" + esc(ch.map(function (x) { return x.n; }).join("　")) + "</p>" : "") + "</div>";
    }).join("");
    var checks = [];
    agg.classes.forEach(function (c) { if (c.loaded) checkOf(c).forEach(function (x) { checks.push("<li><b>" + esc(x.n) + "</b>（" + esc(c.name) + "）" + esc(x.reason) + "</li>"); }); });
    $("[data-ex-check]").innerHTML = checks.length
      ? '<h4 class="ba-h4">要確認（未提出・提出済みのどちらにも入れていません）</h4><ul class="ex-checklist">' + checks.join("") + "</ul><p class=\"t-note\">※ Life is Tech Lesson の画面で、その生徒の受験状況を確認してください。</p>"
      : "";
    renderCompare(agg);
    renderPreview(agg);
  }
  // スナップショット（期限時点の記録）との比較
  function snapCompare(agg) {
    if (!snapshot) return null;
    var dv = curDelivery();
    if (!dv || snapshot.delivery !== dv.id) return { other: true };
    var now = {};
    agg.classes.forEach(function (c) { if (c.loaded) { unsubOf(c).forEach(function (n) { now[n] = "none"; }); c.sub.forEach(function (r) { now[num4(c, r.att)] = "sub"; }); checkOf(c).forEach(function (x) { now[x.n] = "check"; }); } });
    var late = [], still = [], unknown = [];
    (snapshot.classes || []).forEach(function (k) {
      (k.unsubmitted || []).forEach(function (n) {
        var s = now[n];
        if (s === "sub") late.push(n); else if (s === "none" || s === "check") still.push(n); else unknown.push(n);
      });
    });
    return { late: late, still: still, unknown: unknown };
  }
  function renderCompare(agg) {
    var el = $("[data-ex-compare]");
    var r = snapCompare(agg);
    if (!r) { el.innerHTML = ""; return; }
    if (r.other) { el.innerHTML = '<p class="ex-warn">読み込んだスナップショットは、別の配信（' + esc(snapshot.title || snapshot.delivery) + "）のものです。</p>"; return; }
    el.innerHTML = '<div class="ex-compare"><h4 class="ba-h4">期限時点の記録（スナップショット：' + esc(asOfText(snapshot.asOf)) + " 時点）と、今回の集計の比較</h4>" +
      "<p><b>期限後に提出（今回の集計で提出済み）：" + r.late.length + "人</b>" + (r.late.length ? "　" + esc(r.late.join("、")) : "") + "</p>" +
      "<p><b>まだ未提出・要確認：" + r.still.length + "人</b>" + (r.still.length ? "　" + esc(r.still.join("、")) : "") + "</p>" +
      (r.unknown.length ? "<p>今回のCSVにない番号（未読込のクラスなど）：" + r.unknown.length + "人</p>" : "") + "</div>";
  }
  function snapshotJSON(agg) {
    var dv = curDelivery(), h = headerLines();
    return JSON.stringify({
      format: "tdx-startup-unsubmitted-snapshot",
      note: "教員用・取扱注意：個人の提出状況（4けたの番号）をふくみます。公開するフォルダ・GitHub に置かないでください。",
      delivery: dv ? dv.id : "", title: h.title, start: dv ? dv.ev.start : "", end: dv ? dv.ev.end || dv.ev.start : "",
      asOf: sel.asOf, state: h.label, savedAt: nowJST(),
      classes: agg.classes.filter(function (c) { return c.loaded; }).map(function (c) {
        return { name: c.name, enrolled: c.enrolled, csvRows: c.checks.rows, submitted: c.taken, unsubmitted: unsubOf(c), check: checkOf(c).map(function (x) { return x.n; }) };
      })
    }, null, 2);
  }
  function loadSnapshot(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var obj = JSON.parse(String(fr.result || ""));
        if (!obj || obj.format !== "tdx-startup-unsubmitted-snapshot") throw new Error("x");
        snapshot = { delivery: String(obj.delivery || ""), title: String(obj.title || ""), asOf: String(obj.asOf || ""), classes: Array.isArray(obj.classes) ? obj.classes.map(function (k) {
          return { unsubmitted: (Array.isArray(k.unsubmitted) ? k.unsubmitted : []).map(String).filter(function (n) { return /^\d{4,5}$/.test(n); }) };
        }) : [] };
        msg("スナップショットを読み込みました（このページを離れると消えます）。", false, "unsub");
        renderAll();
      } catch (e) { msg("未提出者のスナップショット（tdx-unsubmitted-….json）を選んでください。", true, "unsub"); }
    };
    fr.readAsText(file);
  }

  /* 未提出者一覧（A4縦・白黒）の中身：画面のプレビューと印刷で同じものを使う */
  function sheetHTML(agg) {
    var h = headerLines(), g = agg.grade;
    var all = agg.classes;
    var enrolledAll = all.reduce(function (s, c) { return s + c.enrolled; }, 0);
    var notLoaded = all.filter(function (c) { return !c.loaded; });
    var stats = "<div><span>学年全体の対象者数</span><b>" + enrolledAll + "</b>人</div>" +
      "<div><span>提出済み</span><b>" + g.taken + "</b>人</div>" +
      '<div class="is-main"><span>未提出</span><b>' + g.none + "</b>人</div>" +
      (g.check ? "<div><span>要確認</span><b>" + g.check + "</b>人</div>" : "") +
      (notLoaded.length ? "<div><span>未集計</span><b>" + notLoaded.length + "</b>クラス<small>（" + notLoaded.reduce(function (s, c) { return s + c.enrolled; }, 0) + "人）</small></div>" : "");
    var sc = snapCompare(agg);
    var snap = sc && !sc.other ? '<p class="exp-snap">期限時点の記録（' + esc(asOfText(snapshot.asOf)) + " 時点のスナップショット）と比べると：期限後に提出 " + sc.late.length + "人／まだ未提出・要確認 " + sc.still.length + "人</p>" : "";
    var cls = all.map(function (c) {
      if (!c.loaded) return '<section class="exp-cls is-empty"><h2 class="exp-cls__head"><b>' + esc(c.name) + "</b><span>未集計</span><small>在籍 " + c.enrolled + "人・CSV未読み込み</small></h2></section>";
      var list = unsubOf(c), ch = checkOf(c), k = c.checks, notes = [];
      var body = list.length ? '<p class="exp-nums">' + list.map(function (n) { return "<span>" + esc(n) + "</span>"; }).join("") + "</p>"
        : allDone(c) ? '<p class="exp-ok">全員提出済み！！</p>' : '<p class="exp-none">未提出者なし</p>';
      var chk = ch.length ? '<p class="exp-chk"><b>要確認 ' + ch.length + "人</b>" + ch.map(function (x) { return "<span>" + esc(x.n) + "</span>"; }).join("") + "</p>" : "";
      if (k.diff) notes.push("CSVの人数 " + k.rows + "人（在籍人数と " + Math.abs(k.diff) + "人の差があります）");
      if (k.dup.length) notes.push("出席番号の重複があります（CSVを確認してください）");
      return '<section class="exp-cls"><h2 class="exp-cls__head"><b>' + esc(c.name) + "</b><span>未提出 " + list.length + "人／" + c.enrolled + "人</span><small>提出済み " + c.taken + "人</small></h2>" +
        body + chk + (notes.length ? '<p class="exp-note">※ ' + esc(notes.join("／")) + "</p>" : "") + "</section>";
    }).join("");
    return '<div class="exp">' +
      '<header class="exp-head"><p class="exp-mark">教員用・取扱注意</p>' +
      '<h1 class="exp-title">情報Ⅰ 共通テスト模試　未提出者一覧</h1>' +
      '<dl class="exp-meta">' +
        "<div><dt>模試名</dt><dd>" + esc(h.exam) + (h.no ? "<small>（第" + h.no + "回配信）</small>" : "") + "</dd></div>" +
        "<div><dt>提出期限</dt><dd>" + esc(h.deadline) + "</dd></div>" +
        "<div><dt>集計日時</dt><dd>" + esc(h.asOfLong) + (h.state ? '<span class="exp-state' + (h.phase === "deadline" ? " exp-state--deadline" : "") + '">' + esc(h.state) + "</span>" : "") + "</dd></div>" +
      "</dl>" +
      '<div class="exp-stats">' + stats + "</div>" + snap + "</header>" +
      cls +
      '<footer class="exp-foot">' +
        "<p>※ 番号は4けた（学年1けた＋組1けた＋出席番号2けた）で、出席番号の順です。氏名・学籍番号・得点・解答はのせていません。</p>" +
        "<p>※ 得点に数値がある人（0点をふくむ）は提出済み、得点も解答も空欄の人は未提出、判定できない人は「要確認」です。CSVに提出日時がないため、集計日時の時点の状態です。</p>" +
        "<p>※ 個人の提出状況をふくむ教員用の資料です。掲示・配付・公開をせず、使い終わったら学校の決まりに従って処分してください。</p>" +
      "</footer></div>";
  }
  // PDFのファイル名（例：未提出者一覧_2026年度第1回共通テスト模試_20270101）
  function pdfName() {
    var x = curExam();
    var d = sel.asOf ? sel.asOf.slice(0, 10).replace(/-/g, "") : "";
    return ("未提出者一覧_" + (x ? x.name : "模試未選択") + "_" + d).replace(/[\s　]+/g, "").replace(/[\\\/:*?"<>|]/g, "-");
  }
  // 画面のプレビュー
  var pvOpen = false;
  function renderPreview(agg) {
    var wrap = $("[data-ex-pv-wrap]"), paper = $("[data-ex-pv-paper]");
    if (!wrap || !paper) return;
    if (!pvOpen || !agg.loadedCount) { wrap.hidden = true; paper.innerHTML = ""; return; }
    wrap.hidden = false;
    paper.innerHTML = sheetHTML(agg);
    var sheet = paper.querySelector(".exp");
    var px = 96 / 25.4; // 1mm
    var pages = Math.max(1, Math.ceil((sheet ? sheet.getBoundingClientRect().height : 0) / (273 * px)));
    $("[data-ex-pv-info]").textContent = "印刷の目安：A4縦 " + pages + "枚（白黒）　PDFのファイル名：" + pdfName() + ".pdf";
  }
  // PDF保存・印刷（このページの中に印刷用の部分を作り、ほかの部分は印刷しない。終わったら消す）
  function printSheet(agg) {
    if (!agg.loadedCount) return;
    var area = document.querySelector("[data-ex-print-area]");
    if (!area) return;
    area.innerHTML = sheetHTML(agg);
    var old = document.title;
    document.title = pdfName(); // 「PDFに保存」のときのファイル名になります
    document.body.classList.add("is-print-unsub");
    var finished = false;
    var done = function () {
      if (finished) return;
      finished = true;
      document.body.classList.remove("is-print-unsub");
      area.innerHTML = "";
      document.title = old;
      window.removeEventListener("afterprint", done);
      document.removeEventListener("pointerdown", done, true);
    };
    window.addEventListener("afterprint", done);
    window.print();
    // afterprint が来ないブラウザ用：印刷画面を閉じたあと、画面に触れたら片づける
    setTimeout(function () { if (!finished) document.addEventListener("pointerdown", done, true); }, 800);
  }
  function openUnsubPreview() {
    var agg = aggregate();
    if (!agg.loadedCount) return false;
    pvOpen = true;
    renderPreview(agg);
    var pw = $("[data-ex-pv-wrap]");
    if (pw) pw.scrollIntoView({ block: "start", behavior: "smooth" });
    return true;
  }

  /* -----------------------------------------------------------
   * STEP 04 集計結果（総合・大問別）→ 分析履歴に追加・更新
   * ----------------------------------------------------------- */
  function chgText(n, unit) { return n == null ? "—" : X.signed(n) + unit; }
  function renderAgg(agg) {
    var qs = questionsOf();
    var dv = curDelivery();
    var built = agg.loadedCount && dv && sel.asOf ? buildEntry(agg) : null;
    var e = built ? built.entry : null;
    var post = e ? X.forPosting(e, MIN) : null;
    var list = history ? history.entries : [];
    var prev = e ? X.prevOf(list, e) : null, first = e ? X.firstOf(list, e) : null;
    var head = '<tr><th scope="col">クラス</th><th scope="col">対象</th><th scope="col">受験</th><th scope="col">未受験</th><th scope="col">受験率</th><th scope="col">総合平均<br><small>/' + fullOf() + "</small></th>" +
      qs.map(function (q) { return '<th scope="col">' + esc(q.label) + (q.full ? "<br><small>/" + q.full + "</small>" : "") + "</th>"; }).join("") +
      '<th scope="col">前回差<br><small>総合</small></th><th scope="col">初回差<br><small>総合</small></th><th scope="col">掲示用PDF</th></tr>';
    function qCells(q, qn, hideFlags) {
      return qs.map(function (x, i) {
        var v = q ? q[i] : null;
        if (v == null) return "<td>未集計</td>";
        return "<td>" + f1(v) + (x.full ? "<br><small>" + f1(v / x.full * 100) + "%</small>" : "") +
          (qn ? '<br><small class="ex-n">' + qn[i] + "人</small>" : "") + (hideFlags && hideFlags[i] ? '<br><small class="ex-bad">非表示</small>' : "") + "</td>";
      }).join("");
    }
    function showText(o) {
      if (!o) return "—";
      if (o.hidden) return '<span class="ex-bad">非表示</span>';
      return o.avg == null ? "未集計" : "表示";
    }
    var body = agg.classes.map(function (c) {
      if (!c.loaded) return "<tr><th scope=\"row\">" + esc(c.name) + "</th><td>" + c.enrolled + '</td><td colspan="' + (6 + qs.length) + '">未読込（集計に入れません。未提出にも数えません）</td><td>未集計</td></tr>';
      var pc = post ? post.classes.filter(function (k) { return k.name === c.name; })[0] : null;
      var pv = X.classIn(prev, c.name), fs = X.classIn(first, c.name);
      return "<tr><th scope=\"row\">" + esc(c.name) + "</th><td>" + c.enrolled + "</td><td>" + c.taken + "</td><td>" + (c.enrolled - c.taken) + "</td><td>" + f1(c.taken / c.enrolled * 100) + "%</td>" +
        "<td>" + (c.avg != null ? "<b>" + f1(c.avg) + "</b>" : "未集計") + "</td>" + qCells(c.q, c.qn, pc && pc.qHide) +
        "<td>" + chgText(pv ? X.diff(c.avg, pv.avg) : null, "") + "</td><td>" + chgText(fs ? X.diff(c.avg, fs.avg) : null, "") + "</td>" +
        "<td>" + showText(pc) + "</td></tr>";
    }).join("");
    var g = agg.grade;
    var foot = agg.loadedCount ? "<tr><th scope=\"row\">学年全体<br><small>（読み込んだクラス）</small></th><td>" + g.enrolled + "</td><td>" + g.taken + "</td><td>" + (g.enrolled - g.taken) + "</td><td>" + (g.enrolled ? f1(g.taken / g.enrolled * 100) + "%" : "—") + "</td><td>" + (g.avg != null ? "<b>" + f1(g.avg) + "</b>" : "未集計") + "</td>" +
      qCells(g.q, g.qn, post && post.grade.qHide) +
      "<td>" + chgText(prev ? X.diff(g.avg, prev.grade.avg) : null, "") + "</td><td>" + chgText(first ? X.diff(g.avg, first.grade.avg) : null, "") + "</td><td>" + showText(post && post.grade) + "</td></tr>" : "";
    $("[data-ex-agg]").innerHTML = "<thead>" + head + "</thead><tbody>" + body + "</tbody><tfoot>" + foot + "</tfoot>";
    // 比べた回
    var cmp = $("[data-ex-cmp]");
    if (cmp) {
      cmp.textContent = !agg.loadedCount ? "" : !history ? "前回差・初回差：分析履歴を読み込むと、前の回の結果と比べられます（STEP 01 または STEP 05）。"
        : prev ? "前回差＝" + X.noLabel(prev.no) + "配信（" + (prev.examName || "") + "）との差" + (first ? "／初回差＝" + X.noLabel(first.no) + "配信（" + (first.examName || "") + "）との差" : "") + "（総合平均・点）"
        : "前回差・初回差：分析履歴に、この配信より前の回がありません。";
    }
    var notes = [];
    if (built && built.notes.length) notes = notes.concat(built.notes);
    if (post) {
      var hid = post.classes.filter(function (k) { return k.hidden; }).map(function (k) { return k.name; });
      if (hid.length) notes.push("掲示用PDFで平均点・大問別を非表示にするクラス：" + hid.join("、") + "（受験者が " + MIN + "人より少ない、または、ほかの数字との差から個人の得点が分かってしまうため）");
      if (post.grade.hidden) notes.push("掲示用PDFでは、学年全体の平均点・大問別も非表示にします。");
      var qh = [];
      post.classes.forEach(function (k) { (k.qHide || []).forEach(function (f, i) { if (f) qh.push(k.name + "の" + qs[i].label); }); });
      (post.grade.qHide || []).forEach(function (f, i) { if (f) qh.push("学年の" + qs[i].label); });
      if (qh.length) notes.push("得点が入っている人が少ないため、掲示用PDFで非表示にする大問：" + qh.join("、"));
    }
    var hw = Object.keys(loaded).map(function (k) { return loaded[k].headWarn; }).filter(Boolean)[0];
    if (hw) notes.push(hw);
    if (e && list.some(function (x) { return x.delivery !== e.delivery && !X.sameQuestions(x.questions, e.questions); })) notes.push("分析履歴に、大問の見出し・配点がちがう回があります。大問別の比較は、同じ名前の大問どうしで行います。");
    if (agg.classes.some(function (c) { return c.loaded && c.qBlank; })) notes.push("大問の得点が空欄の受験者がいます。大問別の平均は、その大問に得点がある人（有効回答数）だけで計算しています（空欄を0点にしていません）。");
    if (agg.grade.check) notes.push("要確認の " + agg.grade.check + "人は、受験人数・平均点に入れていません。");
    var n = $("[data-ex-agg-note]");
    n.hidden = !notes.length;
    n.innerHTML = notes.map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("");
    var block = addBlock(agg);
    var b = $("[data-ex-block]");
    b.hidden = !block.length;
    b.innerHTML = block.map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("");
    var btn = $("[data-ex-add]");
    btn.disabled = !!block.length;
    btn.textContent = built && built.old ? "分析履歴の" + X.noLabel(dv.no) + "配信を、この集計で更新する" : "この回の集計を、分析履歴に追加する";
  }
  function addBlock(agg) {
    var out = [];
    if (!curDelivery()) out.push("配信を選んでください。");
    if (!curExam()) out.push("STEP 01 でこの集計の模試を選んでください（自動では決めません）。");
    if (!sel.asOf) out.push("集計基準日時を入力してください。");
    if (!agg.loadedCount) out.push("CSV を読み込んでください。");
    agg.classes.forEach(function (c) { if (c.loaded && c.checks.dup.length) out.push(c.name + "：出席番号の重複があります。CSVを確認して読み込み直してください。"); });
    var dv = curDelivery();
    if (dv && sel.asOf && phaseOf(dv, sel.asOf) === "before") out.push("集計基準日時が配信日より前です。");
    return out;
  }
  function addToHistory() {
    var agg = aggregate();
    if (addBlock(agg).length) return;
    var built = buildEntry(agg);
    var e = built.entry;
    if (!history) {
      if (!window.confirm("分析履歴ファイルを読み込んでいません。\n\n前回までの記録と比べるときは、先に STEP 01（または STEP 05）で、前に保存した分析履歴ファイルを読み込んでください。\n\nこのまま新しい分析履歴を作りますか？")) return;
      history = X.emptyHistory();
      history.cohort = String(EX.cohort || "");
    }
    var text = (built.old
      ? X.noLabel(e.no) + "配信（" + e.examName + "）の記録（" + built.old.asOf + " 時点）を、この集計（" + e.asOf + " 時点）で更新します。コメントはそのまま残ります。"
      : X.noLabel(e.no) + "配信（" + e.examName + "）の集計（" + e.asOf + " 時点）を、分析履歴に追加します。") +
      (built.notes.length ? "\n\n" + built.notes.join("\n") : "") +
      "\n\n分析履歴に入るのは、クラスごと・学年全体の集計だけです（個人のデータは入りません）。";
    if (!window.confirm(text)) return;
    history.entries = X.sortEntries(history.entries.filter(function (x) { return x.delivery !== e.delivery; }).concat([e]));
    dirty = true;
    changed();
    msg((built.old ? "更新しました。" : "追加しました。") + "掲示用PDF（POSTING PDF）を作ったら、STEP 05 で「分析履歴を保存」してください（保存するまで、このタブの中にしかありません）。", false, "hist");
    var t = document.getElementById("ex-step5");
    if (t) t.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  /* -----------------------------------------------------------
   * STEP 05 分析履歴（教員用・非公開）
   * ----------------------------------------------------------- */
  function cohortPrefix() { var c = String((history && history.cohort) || EX.cohort || "").replace(/[\\\/:*?"<>|\s　]+/g, ""); return c ? c + "_" : ""; }
  function historyFileName() { return cohortPrefix() + "共通テスト模試_分析履歴_" + nowJST().slice(0, 10).replace(/-/g, "") + ".json"; }
  function historyState() {
    if (!history) return "分析履歴：まだ読み込んでいません（前回までの分析履歴ファイルがあれば読み込んでください）";
    return "分析履歴：" + history.entries.length + "回分" + (history.entries.length ? "（" + history.entries.map(function (e) { return X.noLabel(e.no) || e.delivery; }).join("・") + "）" : "") +
      (dirty ? "　※ 保存していない変更があります" : "　保存済み") + "（このタブの中だけ・この端末には保存していません）";
  }
  function renderHistory() {
    $$("[data-ex-hstate]").forEach(function (el) {
      el.textContent = historyState();
      el.classList.toggle("is-dirty", !!(history && dirty));
    });
    var ul = $("[data-ex-hlist]");
    if (!history || !history.entries.length) {
      ul.innerHTML = '<li class="ex-res">' + (history ? "分析履歴に記録がありません。STEP 04 で集計を追加してください。" : "分析履歴を読み込むか、STEP 04 で最初の回を追加してください。") + "</li>";
    } else {
      ul.innerHTML = X.sortEntries(history.entries).map(function (e) {
        var g = e.grade, rt = X.rate(g.taken, g.enrolled);
        return '<li class="ex-res has-result"><b>' + esc(X.noLabel(e.no) || "配信") + "配信</b>" +
          "<span>" + esc(e.examName || "（模試名なし）") + "</span>" +
          "<span>" + esc(e.asOf) + " 時点</span>" +
          "<span>受験 " + g.taken + "／" + g.enrolled + "人（" + (rt == null ? "—" : f1(rt)) + "%）</span>" +
          "<span>学年平均 " + (g.avg == null ? "未集計" : f1(g.avg) + "点") + "</span>" +
          (e.complete ? "" : '<span class="ex-tag ex-tag--gray">未集計のクラスあり</span>') +
          (e.comment ? '<span class="ex-tag">コメントあり</span>' : "") +
          '<button class="t-btn t-btn--sub sa-del" type="button" data-ex-hdel="' + esc(e.delivery) + '">この回を分析履歴から削除</button></li>';
      }).join("");
    }
    $("[data-ex-hsave]").disabled = !history || !history.entries.length;
    $("[data-ex-hclose]").disabled = !history;
  }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function loadHistory(file) {
    if (!file) return;
    var label = String(file.name || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 80);
    if (!/\.json$/i.test(label)) { msg("分析履歴のファイル（" + cohortPrefix() + "共通テスト模試_分析履歴_….json）を選んでください。", true, "hist"); return; }
    if (file.size > 2 * 1024 * 1024) { msg("ファイルが大きすぎます。分析履歴のファイルか確認してください。", true, "hist"); return; }
    var fr = new FileReader();
    fr.onload = function () {
      var obj = null;
      try { obj = JSON.parse(String(fr.result || "")); } catch (e) { obj = null; }
      var h = X.normHistory(obj);
      if (!h) { msg("共通テスト模試の分析履歴ファイル（" + cohortPrefix() + "共通テスト模試_分析履歴_….json）を選んでください。形がちがうため読み込みませんでした。", true, "hist"); return; }
      if (history && history.entries.length && !window.confirm("今の分析履歴（" + history.entries.length + "回分" + (dirty ? "・保存していない変更あり" : "") + "）を、読み込んだファイルの内容（" + h.entries.length + "回分）に置きかえます。よろしいですか？")) return;
      history = h;
      dirty = false;
      changed();
      msg("分析履歴を読み込みました（" + h.entries.length + "回分）。このタブの中だけにあります（この端末には保存していません）。", false, "hist");
    };
    fr.onerror = function () { msg("ファイルを読み込めませんでした。", true, "hist"); };
    fr.readAsText(file);
  }
  function saveHistory() {
    if (!history || !history.entries.length) return;
    history.updated = nowJST().replace("T", " ");
    if (!history.cohort) history.cohort = String(EX.cohort || "");
    var name = historyFileName();
    download(name, JSON.stringify(X.historyOut(history), null, 2), "application/json");
    dirty = false;
    changed();
    msg("分析履歴を保存しました（" + name + "）。教員が管理する場所に保管してください（GitHub・公開するフォルダには置かない）。次の模試の集計のときに、このファイルを読み込みます。", false, "hist");
  }
  function deleteEntry(id) {
    var e = entryOf(id);
    if (!e || !window.confirm(X.noLabel(e.no) + "配信（" + e.examName + "）の記録を、分析履歴から削除します。よろしいですか？\n（保存した分析履歴ファイルは、もう一度保存するまで変わりません）")) return;
    history.entries = history.entries.filter(function (x) { return x.delivery !== id; });
    dirty = true;
    changed();
  }
  function closeHistory() {
    if (!history) return;
    if (dirty && !window.confirm("保存していない分析履歴の変更があります。閉じると、このタブから消えます。よろしいですか？")) return;
    history = null;
    dirty = false;
    changed();
    msg("分析履歴を閉じました（このタブから消しました）。", false, "hist");
  }
  // 分析履歴が変わったら、画面と POSTING PDF（js/teacher-tool.js）を更新
  function changed() {
    renderAll();
    try { document.dispatchEvent(new CustomEvent("tdx:exam-history")); } catch (e) { /* 何もしない */ }
  }

  /* -----------------------------------------------------------
   * 掲示用PDF（POSTING PDF）に渡すデータ：分析履歴の集計を、掲示用に非表示をすませたもの
   * ----------------------------------------------------------- */
  function postingData() {
    if (!history) return null;
    return {
      minCount: MIN,
      questions: CONFIG_Q.map(function (q) { return { label: q.label, full: q.full }; }),
      full: CONFIG_FULL,
      levelupComment: history.levelupComment || "",
      entries: X.sortEntries(history.entries).map(function (e) { return X.forPosting(e, MIN); })
    };
  }
  function entriesBrief() {
    return history ? X.sortEntries(history.entries).map(function (e) {
      return { delivery: e.delivery, no: e.no, examName: e.examName, asOf: e.asOf, comment: e.comment, complete: e.complete };
    }) : [];
  }
  function setComment(id, text) {
    var e = entryOf(id);
    if (!e) return;
    var t = X.cleanComment(text);
    if (t === e.comment) return;
    e.comment = t;
    dirty = true;
    renderHistory();
  }
  function setLevelupComment(text) {
    if (!history) return;
    var t = X.cleanComment(text);
    if (t === history.levelupComment) return;
    history.levelupComment = t;
    dirty = true;
    renderHistory();
  }

  /* -----------------------------------------------------------
   * コピー（Teams に貼り付け）・ダウンロード
   * ----------------------------------------------------------- */
  function copy(text) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
      return ok;
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  function fileBase() {
    var dv = curDelivery();
    return "tdx-unsubmitted-" + (dv ? dv.id : "exam") + "_" + sel.asOf.replace(/[-:]/g, "").replace("T", "-");
  }

  // 個人のデータ・分析履歴を消す（ページを離れる・ログアウト：js/teacher-tool.js から呼ぶ）
  function wipe() {
    clearLoaded(true);
    pvOpen = false;
    history = null;
    dirty = false;
    setLog([]);
    var area = document.querySelector("[data-ex-print-area]");
    if (area) area.innerHTML = "";
    document.body.classList.remove("is-print-unsub");
    msg("", false, "unsub");
    msg("", false, "hist");
    renderAll();
    try { document.dispatchEvent(new CustomEvent("tdx:exam-history")); } catch (e) { /* 何もしない */ }
  }

  /* -----------------------------------------------------------
   * まとめて描画
   * ----------------------------------------------------------- */
  function renderAll() {
    var agg = aggregate();
    renderSetup();
    renderLoad(agg);
    renderUnsub(agg);
    renderAgg(agg);
    renderHistory();
    var st = $("[data-ex-status]");
    st.textContent = agg.loadedCount
      ? "CSV を " + agg.loadedCount + "クラス分 読み込んでいます（このページを離れる・ログアウトで消えます。保存はしていません）。"
      : "CSV はまだ読み込んでいません。";
  }

  function init() {
    // 以前の版の下書き（集計）が残っていたら消す（模試の成績を、この端末に残さないため）
    try { window.localStorage.removeItem(OLD_DRAFT_KEY); } catch (e) { /* 何もしない */ }
    var dvs = deliveries();
    var today = P.today();
    var started = dvs.filter(function (d) { return d.ev.start <= today; });
    sel.delivery = (started.length ? started[started.length - 1] : dvs[0] || { id: "" }).id;
    var dv = curDelivery();
    sel.exam = dv && dv.exam ? dv.exam.id : "";
    sel.asOf = nowJST();
    var mn = $("[data-ex-min]");
    if (mn) mn.textContent = String(MIN);
    renderAll();

    root.addEventListener("change", function (e) {
      var el = e.target;
      if (el.matches("[data-ex-delivery]")) {
        if (Object.keys(loaded).length && !window.confirm("配信を変えると、読み込んだCSVを取り消します。よろしいですか？")) { renderSetup(); return; }
        clearLoaded();
        sel.delivery = el.value;
        var d = curDelivery();
        sel.exam = d && d.exam ? d.exam.id : "";
        renderAll();
      } else if (el.matches("[data-ex-exam]")) {
        var x = el.value ? P.getExam(el.value) : null, g = guessFromFiles();
        if (x && g && (Number(x.year) !== g.year || Number(x.round) !== g.round)) {
          if (!window.confirm("読み込んだファイル（" + g.year + "年度 第" + g.round + "回）と、選んだ模試がちがいます。読み込んだCSVを取り消して、模試を変えますか？")) { renderSetup(); return; }
          clearLoaded();
        }
        sel.exam = el.value;
        renderAll();
      } else if (el.matches("[data-ex-asof]")) {
        sel.asOf = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(el.value) ? el.value.slice(0, 16) : "";
        renderAll();
      } else if (el.matches("[data-ex-files]")) { handleFiles(el.files); el.value = ""; }
      else if (el.matches("[data-ex-move]")) moveClass(el.getAttribute("data-ex-move"), el.value);
      else if (el.matches("[data-ex-snap-load]")) { loadSnapshot(el.files && el.files[0]); el.value = ""; }
      else if (el.matches("[data-ex-hload]")) { loadHistory(el.files && el.files[0]); el.value = ""; }
    });
    root.addEventListener("click", function (e) {
      var b = e.target.closest("button, [data-ex-drop]");
      if (!b || !root.contains(b)) return;
      var agg;
      if (b.matches("[data-ex-now]")) { sel.asOf = nowJST(); renderAll(); }
      else if (b.matches("[data-ex-deadline]")) { var d = curDelivery(); if (d) { sel.asOf = (d.ev.end || d.ev.start) + "T23:59"; renderAll(); } }
      else if (b.matches("[data-ex-use-guess]")) { sel.exam = b.getAttribute("data-ex-use-guess"); renderAll(); }
      else if (b.matches("[data-ex-drop]")) { var inp = $("[data-ex-files]"); if (inp) inp.click(); }
      else if (b.matches("[data-ex-remove]")) { delete loaded[b.getAttribute("data-ex-remove")]; renderAll(); }
      else if (b.matches("[data-ex-clear]")) { if (window.confirm("読み込んだCSVをすべて取り消します。よろしいですか？")) { clearLoaded(); renderAll(); } }
      else if (b.matches("[data-ex-copy]")) {
        agg = aggregate();
        var c = agg.classes.filter(function (k) { return k.id === b.getAttribute("data-ex-copy"); })[0];
        if (c) copy(classText(c, headerLines())).then(function (ok) { msg(ok ? c.name + " の未提出者（4桁の番号）をコピーしました（Teams に貼り付けできます）。" : "コピーできませんでした。", !ok, "unsub"); });
      }
      else if (b.matches("[data-ex-copy-all]")) { copy(allText(aggregate())).then(function (ok) { msg(ok ? "全クラスの未提出者（4桁の番号）をコピーしました（Teams に貼り付けできます）。" : "コピーできませんでした。", !ok, "unsub"); }); }
      else if (b.matches("[data-ex-csv]")) { download(fileBase() + ".csv", csvText(aggregate()), "text/csv"); msg("CSVを保存しました（個人の提出状況をふくみます。GitHub・公開するフォルダに置かないでください）。", false, "unsub"); }
      else if (b.matches("[data-ex-txt]")) { download(fileBase() + ".txt", allText(aggregate()), "text/plain"); msg("TXTを保存しました（個人の提出状況をふくみます。GitHub・公開するフォルダに置かないでください）。", false, "unsub"); }
      else if (b.matches("[data-ex-pv]")) openUnsubPreview();
      else if (b.matches("[data-ex-pv-close]")) { pvOpen = false; renderPreview(aggregate()); }
      else if (b.matches("[data-ex-print]")) printSheet(aggregate());
      else if (b.matches("[data-ex-snap]")) {
        if (!window.confirm("期限時点の未提出者のスナップショット（4けたの番号をふくむ JSON）を、このPCに保存します。\n公開するフォルダ・GitHub には置かず、教員が管理する場所に保存してください。")) return;
        download(fileBase() + ".json", snapshotJSON(aggregate()), "application/json");
        msg("スナップショットを保存しました。", false, "unsub");
      }
      else if (b.matches("[data-ex-add]")) addToHistory();
      else if (b.matches("[data-ex-hsave]")) saveHistory();
      else if (b.matches("[data-ex-hclose]")) closeHistory();
      else if (b.matches("[data-ex-hdel]")) deleteEntry(b.getAttribute("data-ex-hdel"));
    });
    // クラス設定（BATTLE MANAGEMENT の STEP 01）が変わったら
    document.addEventListener("tdx:classes", function () { remapLoaded(); renderAll(); });
    // 保存していない分析履歴があるときは、ページを離れる前に確認する
    window.addEventListener("beforeunload", function (e) {
      if (history && dirty) { e.preventDefault(); e.returnValue = ""; return ""; }
    });

    var drop = $("[data-ex-drop]");
    ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("is-over"); }); });
    ["dragleave", "dragend"].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove("is-over"); }); });
    drop.addEventListener("drop", function (e) { e.preventDefault(); drop.classList.remove("is-over"); handleFiles(e.dataTransfer && e.dataTransfer.files); });
    drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); var inp = $("[data-ex-files]"); if (inp) inp.click(); } });
  }

  // 管理ツール全体（js/teacher-tool.js：ログアウト・POSTING PDF）から使う
  // ※ 外から読めるのは、分析履歴の集計（掲示用に非表示をすませたもの）とコメントだけです（個人のデータを返す関数は出しません）
  window.TDX_EXAM_ADMIN = {
    wipe: wipe,
    isDirty: function () { return !!(history && dirty); },
    hasHistory: function () { return !!history; },
    entries: entriesBrief,
    levelupComment: function () { return history ? history.levelupComment : ""; },
    postingData: postingData,
    setComment: setComment,
    setLevelupComment: setLevelupComment,
    hasCSV: function () { return Object.keys(loaded).length > 0; },
    openUnsubPreview: openUnsubPreview
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
