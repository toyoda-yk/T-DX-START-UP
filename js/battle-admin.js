/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  教員用 管理ツール（pages/teacher-tool.html）  battle-admin.js
 * 「BATTLE MANAGEMENT」（TRAINING BATTLE：AIドリル 学習量ランキングの管理）
 *   ※ 学習状況CSV（個人のデータ）は、このブラウザの中だけで読みます（このページは外部と通信できない設定：CSP）。
 * -------------------------------------------------------------
 * STEP 01 クラスの基本設定（年度・学年・クラス・組の番号・在籍人数・対象）
 *         ＝ CLASS SETTINGS。EXAM MANAGEMENT（共通テスト模試の受験率・未提出者）でも同じクラス・在籍人数を使います。
 *         はじめは js/config.js の classes（2年1組〜5組）から作ります。
 * STEP 02 データの読み込み（CSVを複数まとめて・ドラッグ＆ドロップ・クラスの自動判別・人数の確認／手入力）
 * STEP 03 集計結果の確認（参加率・合計・1人平均・順位・学年全体・エラー・前回との比較）
 * STEP 04 プレビュー（生徒の画面と同じデザイン。下書きはこの端末だけ）
 * STEP 05 公開用ファイル js/battle-data.js の書き出し・掲示用PDF（A4横・白黒）
 * STEP 06 履歴・バックアップ（JSON）・読み込み・公開中のデータにもどす
 *
 * ■ 個人情報の扱い
 *   ・CSV の中身（名前・番号・個人の問題数）は js/battle-csv.js の中で数えるだけで、ここには届きません。
 *   ・この端末に保存する下書き（localStorage：tdx-startup-battle-draft）・バックアップ・公開用ファイルに入るのは、
 *     クラスの設定と、クラスごとの人数・問題数の合計だけです。読み込んだファイル名も保存しません（画面に出すだけ）。
 *   ・外部への送信はしません。ページを離れる・ログアウトで、読み込みの記録（ファイル名）も画面から消します（js/teacher-tool.js）。
 * ============================================================= */
(function () {
  "use strict";

  var T = window.TDX_BATTLE;
  var CSV = window.TDX_BATTLE_CSV;
  var R = window.TDX_BATTLE_REPORT;
  var root = document.querySelector("[data-ba]");
  if (!T || !root) return;

  var C = window.SITE_CONFIG || {};
  var KEY = T.DRAFT_KEY;
  var MAX_CLASSES = 20;
  var MAX_HISTORY = 30;

  var state = null;       // 編集中（設定・今回の集計・履歴）
  var savedAt = "";       // 下書きを保存した日時
  var seq = 0;
  var thumbTimer = 0;

  function $(sel) { return root.querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function uid() { seq += 1; return "c" + Date.now().toString(36) + seq.toString(36); }
  function numOrNull(v) {
    if (v == null || String(v).trim() === "") return null;
    var n = T.toInt(v);
    return isNaN(n) ? null : n;
  }
  function stamp(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
  }
  function signed(n, unit, decimal) {
    if (n == null || isNaN(n)) return "—";
    var v = decimal ? T.r1(n) : n;
    if (v === 0) return "±0" + unit;
    return (v > 0 ? "+" : "−") + (decimal ? Math.abs(v).toFixed(1) : T.int(Math.abs(v))) + unit;
  }
  function safeName(name) { return String(name || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 48); }

  /* -----------------------------------------------------------
   * 1. 編集中のデータ（形をそろえる・保存する）
   * ----------------------------------------------------------- */
  // はじめのクラス：js/config.js の classes（2年1組〜5組と在籍人数）
  function defaultClasses() {
    return (Array.isArray(C.classes) ? C.classes : []).slice(0, MAX_CLASSES).map(function (c) {
      return { id: uid(), no: numOrNull(c.no), name: String(c.name || "").slice(0, 20), enrolled: numOrNull(c.enrolled), target: true };
    }).filter(function (c) { return c.name; });
  }
  function emptyState() {
    return {
      version: 1,
      settings: { year: T.toInt(C.schoolYear) || 2026, grade: 2, periodStart: "", metricLabel: T.METRIC_LABEL, classes: defaultClasses() },
      work: { date: T.today(), classes: {} },
      history: []
    };
  }
  // 公開中のデータ（battle-data.js）から、編集の出発点を作る
  function fromPublic(pub) {
    var st = emptyState();
    st.settings.year = pub.year || st.settings.year;
    st.settings.grade = pub.grade || 2;
    var cur = pub.current;
    if (!cur) return st;
    st.settings.periodStart = cur.period.start;
    st.settings.metricLabel = cur.metricLabel;
    st.settings.classes = cur.classes.map(function (c) {
      var m = /(\d{1,2})組/.exec(c.name);
      return { id: uid(), no: m ? Number(m[1]) : null, name: c.name, enrolled: c.enrolled, target: true };
    });
    st.work.date = cur.date;
    st.settings.classes.forEach(function (c, i) {
      var p = cur.classes[i];
      st.work.classes[c.id] = { source: "published", participants: p.participants, total: p.total, fields: p.fields ? p.fields.slice() : null, csvStudents: null, enrolledOk: null };
    });
    if (pub.previous) st.history.push(T.roundOut(pub.previous));
    st.history.push(T.roundOut(cur));
    return st;
  }
  // 保存していた下書き・バックアップを、決まった形にそろえる（決まった項目以外は捨てる）
  function shape(obj) {
    obj = obj && typeof obj === "object" ? obj : {};
    var s = obj.settings || {}, w = obj.work || {};
    var settings = {
      year: T.toInt(s.year) || T.toInt(C.schoolYear) || 2026,
      grade: T.toInt(s.grade) || 2,
      periodStart: T.isISO(s.periodStart) ? s.periodStart : "",
      metricLabel: String(s.metricLabel == null ? T.METRIC_LABEL : s.metricLabel).slice(0, 120),
      classes: (Array.isArray(s.classes) ? s.classes : []).slice(0, MAX_CLASSES).map(function (c) {
        c = c || {};
        return {
          id: String(c.id || uid()).replace(/[^\w-]/g, "").slice(0, 30) || uid(),
          no: numOrNull(c.no),
          name: String(c.name == null ? "" : c.name).slice(0, 20),
          enrolled: numOrNull(c.enrolled),
          target: c.target !== false
        };
      })
    };
    var classes = {}, src = w.classes || {};
    settings.classes.forEach(function (c) {
      var d = src[c.id];
      if (!d || typeof d !== "object") return;
      var f = Array.isArray(d.fields) && d.fields.length === 6 ? d.fields.map(T.toInt) : null;
      if (f && f.some(isNaN)) f = null;
      classes[c.id] = {
        source: ["csv", "manual", "published"].indexOf(d.source) >= 0 ? d.source : "manual",
        participants: numOrNull(d.participants),
        total: numOrNull(d.total),
        fields: f,
        csvStudents: numOrNull(d.csvStudents),
        enrolledOk: numOrNull(d.enrolledOk)
      };
    });
    var history = (Array.isArray(obj.history) ? obj.history : []).map(T.normRound).filter(Boolean).map(T.roundOut);
    var byDate = {};
    history.forEach(function (h) { byDate[h.date] = h; });
    history = Object.keys(byDate).sort().map(function (k) { return byDate[k]; }).slice(-MAX_HISTORY);
    return {
      version: 1,
      settings: settings,
      work: { date: T.isISO(w.date) ? w.date : "", classes: classes },
      history: history
    };
  }
  function save() {
    savedAt = new Date().toISOString();
    var clean = shape(state);
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ version: 1, savedAt: savedAt, settings: clean.settings, work: clean.work, history: clean.history }));
    } catch (e) {
      message("この端末に下書きを保存できませんでした（ブラウザの設定を確認してください）。", true);
    }
    updateStatus();
    classesChanged();
  }
  function clearDraft() { try { window.localStorage.removeItem(KEY); } catch (e) { /* 何もしない */ } savedAt = ""; classesChanged(); }
  // EXAM MANAGEMENT（exam-admin.js）に、クラス設定が変わったことを知らせる
  function classesChanged() {
    try { document.dispatchEvent(new CustomEvent("tdx:classes")); } catch (e) { /* 古いブラウザでは何もしない */ }
  }

  function targets() { return state.settings.classes.filter(function (c) { return c.target; }); }
  function findClass(id) {
    for (var i = 0; i < state.settings.classes.length; i++) if (state.settings.classes[i].id === id) return state.settings.classes[i];
    return null;
  }
  function needsEnrolledCheck(c, d) {
    if (!d || d.csvStudents == null) return false;
    if (!(c.enrolled > 0)) return true;
    return d.csvStudents !== c.enrolled && d.enrolledOk !== c.enrolled;
  }

  /* -----------------------------------------------------------
   * 2. チェック（エラーは書き出しを止める／注意は止めない）
   * ----------------------------------------------------------- */
  function validate() {
    var E = [], W = [];
    var s = state.settings, w = state.work, tg = targets();
    function err(step, text) { E.push({ step: step, text: text }); }

    if (!(s.year >= 2000 && s.year <= 2100)) err(1, "年度を入力してください。");
    if (!(s.grade >= 1 && s.grade <= 3)) err(1, "学年を 1〜3 で入力してください。");
    if (!tg.length) err(1, "集計の対象にするクラスを1つ以上設定してください。");
    var names = {}, nos = {};
    tg.forEach(function (c) {
      var label = c.name || ("組の番号 " + (c.no == null ? "未入力" : c.no) + " のクラス");
      if (!c.name.trim()) err(1, "クラス名が未入力のクラスがあります。");
      else if (names[c.name]) err(1, "クラス名「" + c.name + "」が2つあります。");
      names[c.name] = true;
      if (c.no == null || c.no < 1 || c.no > 99) err(1, label + "：組の番号を入力してください（CSVのクラスを見分けるのに使います）。");
      else if (nos[c.no]) err(1, "組の番号 " + c.no + " が2つあります。");
      nos[c.no] = true;
      if (!(c.enrolled > 0)) err(1, label + "：在籍人数を入力してください。");
    });

    if (!T.isISO(w.date)) err(2, "集計日（CSVを取り出した日）を入力してください。");
    else if (w.date > T.today()) err(2, "集計日が未来の日付になっています。");
    if (s.periodStart && T.isISO(w.date) && s.periodStart > w.date) err(2, "集計対象期間のはじまりが、集計日よりあとになっています。");
    if (!String(s.metricLabel || "").trim()) err(2, "「問題数の定義」を入力してください。");

    tg.forEach(function (c) {
      var d = w.classes[c.id], label = c.name || "名前が未入力のクラス";
      if (!d) { err(2, label + "：データがまだありません（CSVを読み込むか、手入力してください）。"); return; }
      if (d.participants == null || d.total == null) { err(2, label + "：参加人数と問題数を、0以上の整数で入力してください。"); return; }
      if (needsEnrolledCheck(c, d)) {
        err(2, label + "：CSVの人数（" + d.csvStudents + "人）と在籍人数（" + (c.enrolled > 0 ? c.enrolled + "人" : "未入力") + "）を確認してください（STEP 02 の「在籍人数の確認」）。");
      }
      if (c.enrolled > 0 && d.participants > c.enrolled) err(3, label + "：参加人数（" + d.participants + "人）が在籍人数（" + c.enrolled + "人）より多くなっています。");
      if (d.participants > 0 && d.total < d.participants) err(3, label + "：問題数（" + d.total + "問）が参加人数（" + d.participants + "人）より少なくなっています。参加した人は1問以上解いているはずです。");
      if (d.participants === 0 && d.total > 0) err(3, label + "：参加人数が0人なのに、問題数が " + T.int(d.total) + "問 になっています。");
      if (d.fields) {
        var sum = d.fields.reduce(function (a, b) { return a + b; }, 0);
        if (sum !== d.total) err(3, label + "：6分野の合計（" + T.int(sum) + "問）と問題数（" + T.int(d.total) + "問）が一致しません。");
      }
    });

    if (tg.length && tg.some(function (c) { return w.classes[c.id]; }) && !tg.every(function (c) { return w.classes[c.id] && w.classes[c.id].fields; })) {
      W.push("6分野のデータがないクラス（手入力のクラスなど）があるため、生徒の画面・PDFに分野別ランキング（FIELD BATTLE）は表示されません。");
    }
    var off = s.classes.filter(function (c) { return !c.target && w.classes[c.id]; }).map(function (c) { return c.name; });
    if (off.length) W.push("対象外にしたクラス（" + off.join("・") + "）のデータは、集計に入れていません。");
    if (T.isISO(w.date) && state.history.some(function (h) { return h.date === w.date; })) {
      W.push("集計日 " + T.slash(w.date) + " の履歴があります。書き出すと、その回の履歴を今回の内容で置き換えます。");
    }
    return { errors: E, warnings: W };
  }

  /* -----------------------------------------------------------
   * 3. 画面の表示
   * ----------------------------------------------------------- */
  function message(text, isError, where) {
    var el = $(where === "data" ? "[data-ba-msg2]" : "[data-ba-msg]");
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-error", !!isError);
  }
  function sigOf(pub) { return JSON.stringify([T.roundOut(pub.current), T.roundOut(pub.previous)]); }
  function updateStatus() {
    var el = $("[data-ba-status]");
    if (!el) return;
    var pc = T.published.current;
    var pubText = pc
      ? "公開中のデータ：" + T.slash(pc.date) + " 集計（" + pc.classes.length + "クラス）"
      : "公開中のデータ：まだありません（生徒の画面は「BATTLE START!!」の表示です）";
    if (sigOf(T.buildPublic(state)) === sigOf(T.published)) {
      el.className = "sa-status is-same";
      el.textContent = pubText + "。編集中の集計は、公開中のデータと同じです。";
    } else {
      el.className = "sa-status is-draft";
      el.textContent = pubText + "。編集中の集計（" + (T.isISO(state.work.date) ? T.slash(state.work.date) + " 集計" : "集計日が未入力") + "）は、まだ生徒の画面に反映されていません" +
        (savedAt ? "（この端末に下書きを保存：" + stamp(savedAt) + "）" : "") + "。STEP 05 で書き出して、GitHub の js/battle-data.js を上書きすると反映されます。";
    }
  }

  // STEP 01
  function renderBase() {
    var s = state.settings;
    root.querySelectorAll("[data-ba-set]").forEach(function (el) {
      var k = el.getAttribute("data-ba-set");
      el.value = s[k] == null ? "" : s[k];
    });
    var d = $("[data-ba-work='date']");
    if (d) { d.value = state.work.date || ""; d.max = T.today(); }
    var ps = $("[data-ba-set='periodStart']");
    if (ps) ps.max = T.today();
  }
  function classRow(c) {
    var label = esc(c.name || "このクラス");
    return '<tr data-id="' + esc(c.id) + '"' + (c.target ? "" : ' class="is-off"') + ">" +
      '<td class="ba-c-check"><label class="sa-check"><input type="checkbox" data-k="target"' + (c.target ? " checked" : "") + '><span class="visually-hidden">' + label + "を集計の対象にする</span></label></td>" +
      '<td class="ba-c-no"><input type="number" inputmode="numeric" min="1" max="99" data-k="no" value="' + (c.no == null ? "" : c.no) + '" aria-label="' + label + 'の組の番号"></td>' +
      '<td class="ba-c-name"><input type="text" maxlength="20" data-k="name" value="' + esc(c.name) + '" aria-label="クラス名"></td>' +
      '<td class="ba-c-num"><input type="number" inputmode="numeric" min="1" max="200" data-k="enrolled" value="' + (c.enrolled == null ? "" : c.enrolled) + '" placeholder="未入力" aria-label="' + label + 'の在籍人数"></td>' +
      '<td class="ba-c-del"><button class="t-btn t-btn--sub sa-del" type="button" data-ba-del>削除</button></td>' +
      "</tr>";
  }
  function renderClasses() {
    var tb = $("[data-ba-classes]");
    if (!tb) return;
    tb.innerHTML = state.settings.classes.length
      ? state.settings.classes.map(classRow).join("")
      : '<tr><td colspan="5" class="ba-empty">まだクラスがありません。「＋ クラスを1つ追加」か「まとめて追加」で設定してください。</td></tr>';
    var n = $("[data-ba-count]");
    if (n) n.textContent = "対象 " + targets().length + "クラス／在籍 " + T.int(targets().reduce(function (a, c) { return a + (c.enrolled > 0 ? c.enrolled : 0); }, 0)) + "人";
  }

  // STEP 02
  function sourceTag(d) {
    if (!d) return '<span class="ba-tag ba-tag--none">未登録</span>';
    if (d.source === "csv") return '<span class="ba-tag ba-tag--csv">CSV</span>';
    if (d.source === "published") return '<span class="ba-tag ba-tag--pub">公開中のデータ</span>';
    return '<span class="ba-tag ba-tag--manual">手入力</span>';
  }
  function renderLoad() {
    var tb = $("[data-ba-load]");
    if (!tb) return;
    var tg = targets();
    tb.innerHTML = tg.length ? tg.map(function (c) {
      var d = state.work.classes[c.id];
      var warn = needsEnrolledCheck(c, d);
      return "<tr" + (warn ? ' class="is-warn"' : !d ? ' class="is-none"' : "") + '><th scope="row">' + esc(c.name || "（名前なし）") + "</th>" +
        "<td>" + sourceTag(d) + "</td>" +
        "<td>" + (d && d.csvStudents != null ? d.csvStudents + "人" : "—") + (warn ? ' <span class="ba-ng">確認</span>' : "") + "</td>" +
        "<td>" + (c.enrolled > 0 ? c.enrolled + "人" : '<span class="ba-ng">未入力</span>') + "</td>" +
        "<td>" + (d && d.participants != null ? d.participants + "人" : "—") + "</td>" +
        "<td>" + (d && d.total != null ? T.int(d.total) + "問" : "—") + "</td>" +
        "</tr>";
    }).join("") : '<tr><td colspan="6" class="ba-empty">STEP 01 で対象のクラスを設定してください。</td></tr>';

    var missing = tg.filter(function (c) { return !state.work.classes[c.id]; }).map(function (c) { return c.name || "（名前なし）"; });
    var m = $("[data-ba-missing]");
    if (m) {
      m.hidden = !tg.length;
      m.className = "ba-missing" + (missing.length ? " is-ng" : " is-ok");
      m.textContent = missing.length
        ? "まだデータがないクラス（" + missing.length + "）：" + missing.join("・")
        : "対象の " + tg.length + " クラスすべてのデータがそろっています。";
    }
  }
  function renderMismatch() {
    var box = $("[data-ba-mismatch]");
    if (!box) return;
    var list = targets().filter(function (c) { return needsEnrolledCheck(c, state.work.classes[c.id]); });
    box.hidden = !list.length;
    if (!list.length) { box.innerHTML = ""; return; }
    box.innerHTML = '<p class="ba-mismatch__title">在籍人数の確認が必要です（' + list.length + "クラス）</p>" +
      '<p class="ba-mismatch__lead">CSVに入っている人数と、STEP 01 の在籍人数がちがいます（転出入・休学・テスト用のアカウントなどが考えられます）。どちらを在籍人数（1人平均・参加率の分母）として使うか選んでください。選ぶまで書き出しはできません。</p>' +
      "<ul>" + list.map(function (c) {
        var d = state.work.classes[c.id];
        return '<li data-id="' + esc(c.id) + '"><b>' + esc(c.name) + "</b>" +
          "<span>CSV：" + d.csvStudents + "人／設定：" + (c.enrolled > 0 ? c.enrolled + "人" : "未入力") + "</span>" +
          '<span class="ba-mismatch__btns"><button class="t-btn t-btn--sub" type="button" data-ba-use="csv">CSVの人数（' + d.csvStudents + "人）にする</button>" +
          (c.enrolled > 0 ? '<button class="t-btn t-btn--sub" type="button" data-ba-use="setting">設定の在籍人数（' + c.enrolled + "人）のまま使う</button>" : "") +
          "</span></li>";
      }).join("") + "</ul>";
  }
  function renderManual() {
    var tb = $("[data-ba-manual]");
    if (!tb) return;
    var tg = targets();
    tb.innerHTML = tg.length ? tg.map(function (c) {
      var d = state.work.classes[c.id] || {};
      var label = esc(c.name || "このクラス");
      return '<tr data-id="' + esc(c.id) + '"><th scope="row">' + label + "</th>" +
        "<td>" + (c.enrolled > 0 ? c.enrolled + "人" : '<span class="ba-ng">未入力</span>') + "</td>" +
        '<td><input type="number" inputmode="numeric" min="0" data-m="participants" value="' + (d.participants == null ? "" : d.participants) + '" aria-label="' + label + 'の参加人数"></td>' +
        '<td><input type="number" inputmode="numeric" min="0" data-m="total" value="' + (d.total == null ? "" : d.total) + '" aria-label="' + label + 'の取り組んだ問題数"></td>' +
        "<td>" + sourceTag(state.work.classes[c.id]) + "</td></tr>";
    }).join("") : '<tr><td colspan="5" class="ba-empty">STEP 01 で対象のクラスを設定してください。</td></tr>';
  }

  // STEP 03
  function renderChecks(v) {
    v = v || validate();
    var eb = $("[data-ba-errors]");
    eb.hidden = !v.errors.length;
    eb.innerHTML = v.errors.length
      ? '<p class="sa-errors__title">確認が必要な点（' + v.errors.length + "件）：直すまで書き出しはできません</p><ul>" +
        v.errors.map(function (e) {
          return '<li><button type="button" class="sa-errors__go" data-ba-go="' + e.step + '">STEP 0' + e.step + "</button>" + esc(e.text) + "</li>";
        }).join("") + "</ul>"
      : "";
    var wb = $("[data-ba-warns]");
    wb.hidden = !v.warnings.length;
    wb.innerHTML = v.warnings.length ? "<ul>" + v.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "";
    var bl = $("[data-ba-block]");
    if (bl) {
      bl.hidden = !v.errors.length;
      bl.textContent = "STEP 03 に確認が必要な点が " + v.errors.length + " 件あります。直すと、書き出し・PDFの作成ができます。";
    }
    $$("[data-ba-export], [data-ba-pdf], [data-ba-png]").forEach(function (b) { b.classList.toggle("is-disabled", !!v.errors.length); });

    var cur = T.roundFromState(state);
    var S = cur ? T.stats(cur) : null;
    var prev = T.previousFor(state.history, cur);

    var meta = $("[data-ba-meta]");
    if (meta) {
      meta.innerHTML =
        "<div><dt>集計日</dt><dd>" + (T.isISO(state.work.date) ? esc(T.ymdw(state.work.date)) : '<span class="ba-ng">未入力</span>') + "</dd></div>" +
        "<div><dt>集計対象期間</dt><dd>" + (T.isISO(state.work.date) ? esc(T.periodText({ date: state.work.date, period: { start: state.settings.periodStart, end: state.work.date } })) + (state.settings.periodStart ? "" : "（はじまりは未入力）") : "—") + "</dd></div>" +
        "<div><dt>問題数の定義</dt><dd>" + esc(state.settings.metricLabel || "未入力") + "</dd></div>" +
        "<div><dt>前回との比較</dt><dd>" + esc(cur ? T.compareNote(prev, cur) : "—") + "</dd></div>";
    }

    var by = {};
    if (S) S.classes.forEach(function (c) { by[c.name] = c; });
    var tb = $("[data-ba-result]");
    var tg = targets();
    tb.innerHTML = tg.length ? tg.map(function (c) {
      var x = by[c.name];
      if (!x) return '<tr class="is-none"><th scope="row">' + esc(c.name || "（名前なし）") + '</th><td colspan="8">' + (state.work.classes[c.id] ? "入力内容を確認してください" : "データがありません") + "</td></tr>";
      return '<tr><th scope="row">' + esc(x.name) + "</th>" +
        "<td>" + x.enrolled + "</td><td>" + x.participants + "</td><td>" + T.f1(x.rate) + "%</td>" +
        "<td>" + T.int(x.total) + "</td><td><b>" + T.f1(x.avg) + "</b></td>" +
        '<td class="ba-rk' + (x.rank.avg === 1 ? " is-1" : "") + '">' + x.rank.avg + "位</td>" +
        '<td class="ba-rk' + (x.rank.rate === 1 ? " is-1" : "") + '">' + x.rank.rate + "位</td>" +
        '<td class="ba-rk' + (x.rank.total === 1 ? " is-1" : "") + '">' + x.rank.total + "位</td></tr>";
    }).join("") : '<tr><td colspan="9" class="ba-empty">STEP 01 で対象のクラスを設定してください。</td></tr>';
    var tf = $("[data-ba-grade]");
    tf.innerHTML = S
      ? '<tr><th scope="row">学年全体</th><td>' + T.int(S.grade.enrolled) + "</td><td>" + T.int(S.grade.participants) + "</td><td>" + T.f1(S.grade.rate) + "%</td><td>" + T.int(S.grade.total) + "</td><td><b>" + T.f1(S.grade.avg) + '</b></td><td colspan="3">（' + S.grade.count + "クラス）</td></tr>"
      : "";

    var ft = $("[data-ba-fields]");
    if (ft) {
      if (S && S.hasFields) {
        ft.innerHTML = "<thead><tr><th scope=\"col\">クラス</th>" + cur.fields.map(function (n, k) { return '<th scope="col">' + (k + 1) + ". " + esc(n) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          S.classes.map(function (x) {
            return '<tr><th scope="row">' + esc(x.name) + "</th>" + x.fieldAvgs.map(function (a, k) {
              return '<td class="' + (x.fieldRanks[k] === 1 ? "is-1" : "") + '">' + T.f1(a) + "問<small>" + x.fieldRanks[k] + "位</small></td>";
            }).join("") + "</tr>";
          }).join("") + "</tbody>";
      } else {
        ft.innerHTML = '<tbody><tr><td class="ba-empty">分野別のデータがありません（すべてのクラスをCSVで読み込むと表示されます）。</td></tr></tbody>';
      }
    }

    var cp = $("[data-ba-compare]");
    if (cp) {
      if (S && prev && T.comparable(prev, cur)) {
        var D = T.changes(S, T.stats(prev));
        cp.innerHTML = '<h4 class="ba-h4">前回（' + esc(T.slash(prev.date)) + " 集計）との比較</h4>" +
          '<div class="t-table-wrap ba-table-wrap"><table class="ba-table ba-table--compare"><thead><tr><th scope="col">クラス</th><th scope="col">参加人数</th><th scope="col">参加率</th><th scope="col">問題数</th><th scope="col">1人平均</th><th scope="col">MAIN BATTLE の順位</th></tr></thead><tbody>' +
          S.classes.map(function (x) {
            var ch = D.classes[x.name];
            if (ch.isNew) return '<tr><th scope="row">' + esc(x.name) + '</th><td colspan="5">前回の集計にないクラスです（NEW と表示）</td></tr>';
            var rk = ch.rank.avg > 0 ? "▲" + ch.rank.avg : ch.rank.avg < 0 ? "▼" + (-ch.rank.avg) : "→ 同じ";
            return '<tr><th scope="row">' + esc(x.name) + "</th><td>" + signed(ch.participants, "人") + "</td><td>" + signed(ch.rate, "pt", true) + "</td><td>" + signed(ch.total, "問") + "</td><td>" + signed(ch.avg, "問", true) + "</td><td>" + rk + "</td></tr>";
          }).join("") +
          (D.sameClasses ? '<tr class="ba-total"><th scope="row">学年全体</th><td>' + signed(D.grade.participants, "人") + "</td><td>" + signed(D.grade.rate, "pt", true) + "</td><td>" + signed(D.grade.total, "問") + "</td><td>" + signed(D.grade.avg, "問", true) + "</td><td>—</td></tr>" : "") +
          "</tbody></table></div>" +
          (D.sameClasses ? "" : '<p class="t-note">※ 前回とクラスの組み合わせがちがうため、学年全体の変化は表示しません。</p>');
      } else {
        cp.innerHTML = "";
      }
    }
  }
  function $$(sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  // STEP 05：掲示用の縮小表示
  function renderThumb() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(function () {
      var cv = $("[data-ba-thumb]");
      if (!cv || !R) return;
      var pub = T.buildPublic(state);
      if (!R.draw(cv, pub)) {
        var ctx = cv.getContext("2d");
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = "#F2F2F2";
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = "#777";
        ctx.font = "800 40px 'M PLUS Rounded 1c', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("集計データがありません", cv.width / 2, cv.height / 2);
      }
    }, 250);
  }

  // STEP 06：履歴
  function renderHistory() {
    var ul = $("[data-ba-history]");
    if (!ul) return;
    var cur = T.roundFromState(state);
    var prev = T.previousFor(state.history, cur);
    var usePrev = prev && T.comparable(prev, cur) ? prev.date : "";
    var pubDate = T.published.current ? T.published.current.date : "";
    if (!state.history.length) {
      ul.innerHTML = '<li class="ba-empty">まだ履歴はありません（STEP 05 で書き出すと、その回の集計が残ります）。</li>';
      return;
    }
    ul.innerHTML = state.history.slice().reverse().map(function (h) {
      var r = T.normRound(h);
      var S = r ? T.stats(r) : null;
      return '<li class="ba-hist"><b class="ba-hist__date">' + esc(T.slash(h.date)) + " 集計</b>" +
        '<span class="ba-hist__sum">' + (S ? S.grade.count + "クラス・参加率 " + T.f1(S.grade.rate) + "%・問題数 " + T.int(S.grade.total) + "問・1人平均 " + T.f1(S.grade.avg) + "問" : "") + "</span>" +
        '<span class="ba-hist__flags">' + (h.date === pubDate ? '<span class="sa-flag">公開中</span>' : "") + (h.date === usePrev ? '<span class="sa-flag ba-flag--prev">前回として比較に使用</span>' : "") + "</span>" +
        '<button class="t-btn t-btn--sub sa-del" type="button" data-ba-hdel="' + esc(h.date) + '">削除</button></li>';
    }).join("");
  }

  function refresh(opts) {
    opts = opts || {};
    renderLoad();
    if (opts.manual !== false) renderManual();
    renderMismatch();
    var n = $("[data-ba-count]");
    if (n) n.textContent = "対象 " + targets().length + "クラス／在籍 " + T.int(targets().reduce(function (a, c) { return a + (c.enrolled > 0 ? c.enrolled : 0); }, 0)) + "人";
    renderChecks();
    renderHistory();
    updateStatus();
    renderThumb();
  }
  function renderAll() {
    renderBase();
    renderClasses();
    refresh();
  }

  /* -----------------------------------------------------------
   * 4. 操作
   * ----------------------------------------------------------- */
  // STEP 01：クラス
  function addClass(no) {
    if (state.settings.classes.length >= MAX_CLASSES) { message("クラスは " + MAX_CLASSES + " までです。", true, "data"); return false; }
    var g = state.settings.grade || 2;
    state.settings.classes.push({ id: uid(), no: no == null ? null : no, name: no == null ? "" : g + "年" + no + "組", enrolled: null, target: true });
    return true;
  }
  function onClassInput(el) {
    var tr = el.closest("tr[data-id]");
    var c = tr && findClass(tr.getAttribute("data-id"));
    if (!c) return;
    var k = el.getAttribute("data-k");
    if (k === "target") {
      c.target = el.checked;
      tr.classList.toggle("is-off", !c.target);
    } else if (k === "no") {
      var old = c.no;
      c.no = numOrNull(el.value);
      // クラス名が自動の名前（「2年1組」の形）のままなら、組の番号に合わせて変える
      var g = state.settings.grade || 2;
      if (c.no != null && (!c.name || c.name === g + "年" + old + "組")) {
        c.name = g + "年" + c.no + "組";
        var nameInput = tr.querySelector("[data-k='name']");
        if (nameInput) nameInput.value = c.name;
      }
    } else if (k === "name") {
      c.name = el.value.slice(0, 20);
    } else if (k === "enrolled") {
      c.enrolled = numOrNull(el.value);
    }
    save();
    refresh();
  }
  function deleteClass(btn) {
    var tr = btn.closest("tr[data-id]");
    var c = tr && findClass(tr.getAttribute("data-id"));
    if (!c) return;
    var ok = window.confirm("「" + (c.name || "名前が未入力のクラス") + "」を削除します。\nこのクラスの読み込んだ集計も消えます（履歴は残ります）。よろしいですか？");
    if (!ok) return;
    state.settings.classes = state.settings.classes.filter(function (x) { return x.id !== c.id; });
    delete state.work.classes[c.id];
    save();
    renderAll();
  }
  function bulkAdd() {
    var input = $("[data-ba-bulk-n]");
    var n = numOrNull(input && input.value);
    if (!(n >= 1 && n <= MAX_CLASSES)) { message("「1組から ○ 組まで」の数を 1〜" + MAX_CLASSES + " で入力してください。", true, "data"); input && input.focus(); return; }
    var have = {};
    state.settings.classes.forEach(function (c) { if (c.no != null) have[c.no] = true; });
    var added = 0;
    for (var i = 1; i <= n; i++) {
      if (have[i]) continue;
      if (!addClass(i)) break;
      added++;
    }
    state.settings.classes.sort(function (a, b) { return (a.no == null ? 999 : a.no) - (b.no == null ? 999 : b.no); });
    save();
    renderAll();
    message(added ? added + " クラスを追加しました。在籍人数を入力してください。" : "追加するクラスはありませんでした（同じ組の番号がすでにあります）。", !added, "data");
  }

  // STEP 02：CSV の読み込み
  function setLog(items) {
    var ul = $("[data-ba-log]");
    if (!ul) return;
    ul.hidden = !items.length;
    ul.innerHTML = items.map(function (it) {
      return '<li class="ba-log__' + it.kind + '">' + esc(it.text) + "</li>";
    }).join("");
  }
  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    if (!CSV) { setLog([{ kind: "ng", text: "CSVを読み込む部品（battle-csv.js）が見つかりません。" }]); return; }
    if (!targets().length) { setLog([{ kind: "ng", text: "先に STEP 01 で、集計の対象にするクラスを設定してください。" }]); return; }
    var log = [], seen = {}, loaded = 0;
    setLog([{ kind: "info", text: files.length + " 個のファイルを読み込んでいます…" }]);
    var chain = Promise.resolve();
    files.forEach(function (file, idx) {
      chain = chain.then(function () {
        var name = "「" + safeName(file.name) + "」";
        if (!/\.csv$/i.test(file.name)) {
          log.push({ kind: "ng", text: name + "：CSVファイルではありません。Excel のファイルは「CSV UTF-8（コンマ区切り）」で保存し直してから読み込んでください。" });
          return;
        }
        return CSV.readFile(file).then(function (rows) {
          var res = CSV.analyze(rows, file.name, state.settings);
          rows = null; // 個人の行は、ここで手放す
          res.groups.forEach(function (g) {
            var c = findClass(g.classId);
            if (!c) return;
            if (seen[g.classId]) {
              log.push({ kind: "warn", text: c.name + " のデータが " + seen[g.classId] + " と " + name + " の両方にあります。先に読み込んだ " + seen[g.classId] + " を使いました（ちがうときは、正しいファイルだけをもう一度読み込んでください）。" });
              return;
            }
            seen[g.classId] = name;
            var before = state.work.classes[g.classId];
            // 前に「設定の在籍人数のまま使う」を選んでいて、CSVの人数も同じなら、その選択を引きつぐ
            var keepOk = before && before.csvStudents === g.students && before.enrolledOk === c.enrolled ? before.enrolledOk : null;
            state.work.classes[g.classId] = { source: "csv", participants: g.participants, total: g.total, fields: g.fields.slice(), csvStudents: g.students, enrolledOk: keepOk };
            loaded++;
            log.push({ kind: "ok", text: name + " → " + c.name + "：" + g.students + "人分（参加 " + g.participants + "人・" + T.int(g.total) + "問）" + (before && before.source === "csv" ? "　※読み込み直しました" : "") + (c.target ? "" : "　※このクラスは対象外です") });
          });
          if (res.unknown.length) log.push({ kind: "warn", text: name + "：STEP 01 にないクラス（" + res.unknown.join("・") + "）の行は集計していません。" });
          if (res.unknownRows) log.push({ kind: "warn", text: name + "：クラスを見分けられない行が " + res.unknownRows + " 行ありました（集計していません）。" });
          var diff = [];
          res.fieldNames.forEach(function (n, k) {
            var a = String(n).replace(/\s/g, ""), b = String(T.FIELDS[k] || "").replace(/\s/g, "");
            if (a && b && a.indexOf(b) < 0 && b.indexOf(a) < 0) diff.push((k + 1) + ".");
          });
          if (diff.length) log.push({ kind: "warn", text: name + "：分野名がサイトの設定とちがう列があります（" + diff.join("・") + "）。CSVの「1.」〜「6.」の順番で集計しています。" });
        }).catch(function (e) {
          log.push({ kind: "ng", text: name + "：" + (e && e.message ? e.message : "読み込めませんでした。") });
        });
      });
    });
    chain.then(function () {
      if (loaded) {
        // 集計日が未入力か、すでに書き出した回（公開中・履歴）と同じ日なら、新しい回として今日の日付にする
        var pc = T.published.current;
        var used = (pc && state.work.date === pc.date) || state.history.some(function (h) { return h.date === state.work.date; });
        if ((!T.isISO(state.work.date) || used) && state.work.date !== T.today()) {
          state.work.date = T.today();
          log.push({ kind: "info", text: "集計日を今日（" + T.slash(state.work.date) + "）にしました。CSVを取り出した日がちがうときは、集計日を直してください。" });
        }
      }
      if (!log.length) log.push({ kind: "ng", text: "読み込めるデータがありませんでした。" });
      setLog(log);
      save();
      renderAll();
      var input = $("[data-ba-files]");
      if (input) input.value = "";
    });
  }
  function useEnrolled(btn) {
    var li = btn.closest("li[data-id]");
    var c = li && findClass(li.getAttribute("data-id"));
    var d = c && state.work.classes[c.id];
    if (!d) return;
    if (btn.getAttribute("data-ba-use") === "csv") {
      c.enrolled = d.csvStudents;
      d.enrolledOk = d.csvStudents;
      message(c.name + " の在籍人数を、CSVの人数（" + d.csvStudents + "人）にしました（STEP 01 にも反映）。", false, "data");
    } else {
      d.enrolledOk = c.enrolled;
      message(c.name + " は、設定の在籍人数（" + c.enrolled + "人）のまま使います。", false, "data");
    }
    save();
    renderAll();
  }
  function onManualInput(el) {
    var tr = el.closest("tr[data-id]");
    var id = tr && tr.getAttribute("data-id");
    if (!id) return;
    var d = state.work.classes[id];
    if (!d || d.source !== "manual") {
      if (d && d.source === "csv") setLog([{ kind: "info", text: (findClass(id) || {}).name + " を手入力に切りかえました（このクラスの6分野のデータは使いません）。" }]);
      d = { source: "manual", participants: d ? d.participants : null, total: d ? d.total : null, fields: null, csvStudents: null, enrolledOk: null };
      state.work.classes[id] = d;
    }
    d[el.getAttribute("data-m")] = numOrNull(el.value);
    if (d.participants == null && d.total == null) delete state.work.classes[id];
    var cell = tr.lastElementChild;
    if (cell) cell.innerHTML = sourceTag(state.work.classes[id]);
    save();
    refresh({ manual: false });
  }
  function clearWork() {
    var ok = window.confirm("読み込んだ集計（CSV・手入力）をすべてクリアします。\nクラスの設定と履歴は残ります。よろしいですか？");
    if (!ok) return;
    state.work.classes = {};
    setLog([]);
    save();
    renderAll();
    message("読み込んだ集計をクリアしました。", false, "data");
  }

  // STEP 05：書き出し
  function download(name, text, type) { downloadBlob(name, new Blob([text], { type: type })); }
  function downloadBlob(name, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.parentNode.removeChild(a); }, 1500);
  }
  function blockIfErrors() {
    var v = validate();
    renderChecks(v);
    if (!v.errors.length) return false;
    message("確認が必要な点があるため、止めました（STEP 03 の一覧を確認してください）。", true);
    var box = $("[data-ba-errors]");
    if (box) box.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  }
  function addHistory(round) {
    var out = T.roundOut(round);
    state.history = state.history.filter(function (h) { return h.date !== out.date; });
    state.history.push(out);
    state.history.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    if (state.history.length > MAX_HISTORY) state.history = state.history.slice(-MAX_HISTORY);
  }
  function exportJS() {
    if (blockIfErrors()) return;
    var pub = T.buildPublic(state);
    if (!pub.current) { message("書き出す集計がありません。", true); return; }
    download("battle-data.js", T.toJS(pub), "text/javascript;charset=utf-8");
    addHistory(pub.current);
    save();
    renderHistory();
    message("battle-data.js を書き出しました（" + T.slash(pub.current.date) + " 集計・" + pub.current.classes.length + "クラス" + (pub.previous ? "・前回 " + T.slash(pub.previous.date) + " との比較つき" : "") + "）。「GitHub の js フォルダを開く」ボタンから、このファイルをアップロードして上書きしてください（Commit changes）。この回の集計は STEP 06 の履歴に残しました。");
  }
  function exportReport(kind) {
    if (!R) { message("PDFを作る部品（battle-report.js）が見つかりません。", true); return; }
    if (blockIfErrors()) return;
    var pub = T.buildPublic(state);
    if (!pub.current) { message("PDFにする集計がありません。", true); return; }
    message("作成しています…");
    R.fontsReady().then(function () {
      var name = "battle-ranking_" + pub.current.date + (kind === "png" ? ".png" : ".pdf");
      if (kind === "png") {
        return R.png(pub).then(function (blob) { downloadBlob(name, blob); message(name + " を保存しました。"); });
      }
      downloadBlob(name, R.pdf(pub));
      message(name + " を保存しました（A4横・白黒・1ページ）。印刷するときは「実際のサイズ（100%）」・用紙の向き「横」にしてください。");
    }).catch(function () { message("作成できませんでした。もう一度試してください。", true); });
  }

  // STEP 06：履歴・バックアップ・読み込み・もどす
  function deleteHistory(date) {
    var ok = window.confirm(T.slash(date) + " 集計の履歴を削除します。\n（「前回からの変化」の比較に使えなくなります）よろしいですか？");
    if (!ok) return;
    state.history = state.history.filter(function (h) { return h.date !== date; });
    save();
    refresh();
    message(T.slash(date) + " 集計の履歴を削除しました。", false, "data");
  }
  function wipeHistory() {
    if (!state.history.length) { message("削除する履歴はありません。", false, "data"); return; }
    var ok = window.confirm("履歴（" + state.history.length + "回分）をすべて削除します。\n前回からの変化は、次に書き出す回からまた比べられるようになります。よろしいですか？");
    if (!ok) return;
    state.history = [];
    save();
    refresh();
    message("履歴をすべて削除しました。", false, "data");
  }
  function backup() {
    var clean = shape(state);
    var out = { format: T.BACKUP_FORMAT, version: 1, savedAt: new Date().toISOString(), settings: clean.settings, work: clean.work, history: clean.history };
    download("battle-backup_" + T.today() + ".json", JSON.stringify(out, null, 2), "application/json;charset=utf-8");
    message("バックアップ（クラスの設定・集計・履歴。個人のデータは入っていません）を保存しました。", false, "data");
  }
  function importFile(file) {
    if (!file) return;
    if (file.size > 500000) { message("ファイルが大きすぎます。書き出した battle-data.js か、バックアップのJSONを選んでください。", true, "data"); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var res;
      try { res = T.fromText(String(reader.result || "")); }
      catch (e) { message("読み込めませんでした：" + (e && e.message && e.message.length < 80 ? e.message : "ファイルの形式を確認してください。"), true, "data"); return; }
      var next, what;
      if (res.type === "public") {
        next = fromPublic(res.data);
        what = "公開用ファイル（" + (res.data.current ? T.slash(res.data.current.date) + " 集計" : "集計なし") + "）";
      } else {
        next = shape(res.data);
        what = "バックアップ（クラス " + next.settings.classes.length + "・履歴 " + next.history.length + "回分）";
      }
      var ok = window.confirm("「" + safeName(file.name) + "」の" + what + "で、編集中の設定・集計・履歴を置き換えます。よろしいですか？");
      if (!ok) return;
      state = next;
      setLog([]);
      save();
      renderAll();
      message("「" + safeName(file.name) + "」を読み込みました。STEP 03・04 で確認してください。", false, "data");
    };
    reader.onerror = function () { message("ファイルを読み込めませんでした。", true, "data"); };
    reader.readAsText(file, "utf-8");
  }
  function resetToPublished() {
    var ok = window.confirm("公開中のデータ（js/battle-data.js）にもどします。\nこの端末に保存した下書き（設定・読み込んだ集計・履歴）は消えます。よろしいですか？\n※ 必要なら、先に「バックアップを保存」してください。");
    if (!ok) return;
    clearDraft();
    state = fromPublic(T.published);
    setLog([]);
    renderAll();
    message("公開中のデータにもどしました。", false, "data");
  }

  /* -----------------------------------------------------------
   * はじめに
   * ----------------------------------------------------------- */
  function init() {
    var saved = T.readDraft();
    if (saved) {
      state = shape(saved);
      savedAt = String(saved.savedAt || "");
    } else {
      state = fromPublic(T.published);
    }
    renderAll();

    root.addEventListener("input", function (e) {
      var el = e.target;
      if (el.matches("[data-ba-classes] input:not([type='checkbox'])")) onClassInput(el);
      else if (el.matches("[data-m]")) onManualInput(el);
      else if (el.matches("[data-ba-set]")) {
        var k = el.getAttribute("data-ba-set");
        if (k === "year" || k === "grade") state.settings[k] = numOrNull(el.value);
        else if (k === "periodStart") state.settings.periodStart = T.isISO(el.value) ? el.value : "";
        else if (k === "metricLabel") state.settings.metricLabel = el.value.slice(0, 120);
        save();
        refresh();
      } else if (el.matches("[data-ba-work='date']")) {
        state.work.date = T.isISO(el.value) ? el.value : "";
        save();
        refresh();
      }
    });
    root.addEventListener("change", function (e) {
      var el = e.target;
      if (el.matches("[data-ba-classes] input[type='checkbox']")) onClassInput(el);
      else if (el.matches("[data-ba-files]")) handleFiles(el.files);
      else if (el.matches("[data-ba-import]")) { importFile(el.files && el.files[0]); el.value = ""; }
    });
    root.addEventListener("click", function (e) {
      var b = e.target.closest("button, [data-ba-drop]");
      if (!b || !root.contains(b)) return;
      if (b.matches("[data-ba-add]")) { if (addClass(null)) { save(); renderAll(); var last = root.querySelector("[data-ba-classes] tr:last-child [data-k='no']"); if (last) last.focus(); } }
      else if (b.matches("[data-ba-bulk]")) bulkAdd();
      else if (b.matches("[data-ba-del]")) deleteClass(b);
      else if (b.matches("[data-ba-use]")) useEnrolled(b);
      else if (b.matches("[data-ba-clear]")) clearWork();
      else if (b.matches("[data-ba-go]")) {
        var t = document.getElementById("ba-step" + b.getAttribute("data-ba-go"));
        if (t) t.scrollIntoView({ block: "start", behavior: "smooth" });
      }
      else if (b.matches("[data-ba-frame-load]")) {
        var wrap = $("[data-ba-frame-wrap]"), fr = $("[data-ba-frame]");
        save();
        wrap.hidden = false;
        fr.src = "training-battle.html?battle-preview=1&t=" + Date.now();
        b.textContent = "プレビューを更新";
      }
      else if (b.matches("[data-ba-export]")) exportJS();
      else if (b.matches("[data-ba-pdf]")) exportReport("pdf");
      else if (b.matches("[data-ba-png]")) exportReport("png");
      else if (b.matches("[data-ba-hdel]")) deleteHistory(b.getAttribute("data-ba-hdel"));
      else if (b.matches("[data-ba-wipe]")) wipeHistory();
      else if (b.matches("[data-ba-backup]")) backup();
      else if (b.matches("[data-ba-reset]")) resetToPublished();
      else if (b.matches("[data-ba-drop]")) { var inp = $("[data-ba-files]"); if (inp) inp.click(); }
    });

    // ドラッグ＆ドロップ（ファイルはこのブラウザの中だけで読みます）
    var drop = $("[data-ba-drop]");
    if (drop) {
      ["dragenter", "dragover"].forEach(function (type) {
        drop.addEventListener(type, function (e) { e.preventDefault(); drop.classList.add("is-over"); });
      });
      ["dragleave", "dragend"].forEach(function (type) {
        drop.addEventListener(type, function () { drop.classList.remove("is-over"); });
      });
      drop.addEventListener("drop", function (e) {
        e.preventDefault();
        drop.classList.remove("is-over");
        handleFiles(e.dataTransfer && e.dataTransfer.files);
      });
      drop.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); var inp = $("[data-ba-files]"); if (inp) inp.click(); }
      });
    }
    // ドロップ先をはずしたファイルで、ブラウザがCSVを開いてしまわないように
    ["dragover", "drop"].forEach(function (type) {
      window.addEventListener(type, function (e) {
        if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0 && !(drop && drop.contains(e.target))) e.preventDefault();
      });
    });

    if (R) R.fontsReady().then(renderThumb);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
