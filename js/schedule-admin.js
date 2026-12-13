/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  schedule-admin.js
 * 教員メニュー「SCHEDULE MANAGEMENT（日程の管理）」の動き
 * -------------------------------------------------------------
 * 1. 日程データの読み込み
 *    ・公開中のデータ（js/schedule-data.js）か、この端末に保存した下書きを表示します
 * 2. 予定の追加・変更・削除、問題数・カレンダーの月の変更
 *    ・変更すると、この端末のブラウザ（localStorage）に下書きとして自動保存します
 *    ・スライド・配付資料で使う予定（学年集会・模試・実力考査・修了式など）は削除できません
 *    ・定期イベント（毎週水曜日の BATTLEランキング公開日など）：曜日・はじまり・おわりを変えると日付が自動で作り直され、
 *      日ごとに「中止」「日付を変更」ができます
 *    ・カウントダウン（NEXT STAGE!!）：基準にする予定・節目（残り日数）・トップのお知らせに出しはじめる日
 * 3. まちがいのチェック（日付の入れ忘れ・終わりの日が前になっている など）
 * 4. 書き出し・読み込み
 *    ・「公開用ファイルを書き出す」で schedule-data.js をダウンロード
 *      → サイトの js/schedule-data.js を置き換えて、公開し直すと生徒の画面に反映されます
 *    ・バックアップ（JSON）の保存・読み込み（JSON.parse だけで読み、プログラムとしては実行しません）
 * ※ 静的なサイトなので、ここで変更しただけでは生徒の画面は変わりません。
 * ※ 日程と問題数だけを扱います。個人情報・機密情報は入力しないでください。外部には送信しません。
 * ============================================================= */
(function () {
  "use strict";

  var P = window.TDX_PLAN;
  var root = document.querySelector("[data-sa]");
  if (!P || !root) return;

  var KEY = P.DRAFT_KEY;
  var TYPES = P.TYPES;
  var CORE = P.CORE;
  var CORE_TYPES = P.CORE_TYPES;
  var HANDOUT_MAX = 5; // 配付資料の「今後の予定」に入るめやす

  var published = P.clone(P.published || P.normalize({}));
  var draft = null;     // 編集中のデータ
  var savedAt = "";     // 下書きを保存した日時
  var basedOn = "";     // 下書きを作ったときの公開データの更新日
  var storageOK = true;
  var modes = {};       // 予定ごとの入力方法（date：日にち／month：月だけ）
  var stash = {};       // 入力方法を切りかえたときの、もとの値
  var openIds = {};     // 開いている予定
  var lastErrors = [];

  var $ = function (sel, el) { return (el || root).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); };
  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function isCore(id) { return CORE.indexOf(id) >= 0; }

  /* -----------------------------------------------------------
   * 1. 読み込み・保存
   * ----------------------------------------------------------- */
  // exam … 共通テスト模試（Life is Tech）の配信に割り当てた模試（模試マスターの id）。下の EXAM MASTER で選びます
  var FIELDS = ["id", "type", "title", "short", "sub", "memo", "start", "end", "time", "month", "label", "exam"];
  // 編集用の形にそろえる（入力途中の値を消さないよう、normalize より ゆるく）
  function shapeEvent(e, i) {
    var o = {};
    FIELDS.forEach(function (k) { o[k] = e && e[k] != null ? String(e[k]) : ""; });
    if (!o.id) o.id = "ev-" + i;
    if (CORE_TYPES[o.id]) o.type = CORE_TYPES[o.id];
    if (!TYPES[o.type]) o.type = "other";
    o.tbd = !!(e && e.tbd);
    o.important = !!(e && e.important);
    o.handout = !!(e && e.handout);
    return o;
  }
  // 定期イベント・カウントダウン（入力途中の値を消さないよう、文字のまま持つ）
  function shapeRecurring(r, i) {
    var o = {
      id: String(r && r.id || "rec-" + i),
      type: r && TYPES[r.type] && TYPES[r.type].recurring ? r.type : "battle",
      title: String(r && r.title || ""), short: String(r && r.short || ""), memo: String(r && r.memo || ""),
      weekday: r && r.weekday != null ? String(r.weekday) : "3",
      start: String(r && r.start || ""), end: String(r && r.end || ""),
      handout: !!(r && r.handout),
      changes: []
    };
    (r && Array.isArray(r.changes) ? r.changes : []).forEach(function (c) {
      if (!c || !P.isISO(c.date)) return;
      var ch = { date: String(c.date) };
      if (c.cancel) ch.cancel = true; else if (c.to != null) ch.to = String(c.to);
      if (c.note) ch.note = String(c.note);
      o.changes.push(ch);
    });
    return o;
  }
  function shapeCountdown(c) {
    c = c && typeof c === "object" ? c : {};
    return {
      target: String(c.target || "closing"),
      title: c.title != null ? String(c.title) : "NEXT STAGE!!",
      sub: c.sub != null ? String(c.sub) : "",
      milestones: Array.isArray(c.milestones) ? c.milestones.join(",") : String(c.milestones || ""),
      topFrom: String(c.topFrom || "")
    };
  }
  // 編集用の形 → 設定データの形（チェック・書き出し・比較で使う）
  function toData(d) {
    var o = P.clone(d);
    o.recurring = (o.recurring || []).map(function (r) {
      var x = P.clone(r);
      x.weekday = r.weekday === "" ? -1 : Number(r.weekday);
      x.changes = (r.changes || []).filter(function (c) { return c.cancel || (c.to && c.to !== c.date) || c.note; });
      return x;
    });
    var ms = String(o.countdown.milestones || "").split(/[,、，\s]+/).filter(function (s) { return s !== ""; })
      .map(function (s) { return Number(s.replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })); });
    o.countdown = { target: o.countdown.target, title: o.countdown.title, sub: o.countdown.sub, milestones: ms, topFrom: o.countdown.topFrom };
    return o;
  }
  var droppedLegacy = false;
  function shape(src) {
    var d = P.normalize(src); // 問題数・カレンダーの月を整える
    var raw = src && Array.isArray(src.events) ? src.events : [];
    // 以前のまちがった日程（1/16・17 と 2月の「マーク模試」）は使わない
    if (raw.some(function (e) { return e && P.LEGACY.indexOf(e.id) >= 0; })) droppedLegacy = true;
    raw = raw.filter(function (e) { return e && P.LEGACY.indexOf(e.id) < 0; });
    d.events = raw.filter(function (e) { return e && typeof e === "object"; }).map(shapeEvent);
    d.recurring = (src && Array.isArray(src.recurring) ? src.recurring : published.recurring).map(shapeRecurring);
    d.countdown = shapeCountdown(src && src.countdown && typeof src.countdown === "object" ? src.countdown : published.countdown);
    // 足りない予定（スライド・配付資料で使うもの）は、公開中のデータから補う
    CORE.forEach(function (id) {
      if (d.events.some(function (e) { return e.id === id; })) return;
      var pub = published.events.filter(function (e) { return e.id === id; })[0];
      if (pub) d.events.push(shapeEvent(pub, 0));
    });
    P.sortEvents(d.events);
    return d;
  }
  function readDraft() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      return obj && obj.data && Array.isArray(obj.data.events) ? obj : null;
    } catch (e) { return null; }
  }
  function save() {
    savedAt = new Date().toISOString();
    basedOn = basedOn || published.updated || "";
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ data: draft, savedAt: savedAt, basedOn: basedOn }));
      storageOK = true;
    } catch (e) { storageOK = false; }
    updateStatus();
  }
  function clearDraft() {
    try { window.localStorage.removeItem(KEY); } catch (e) { /* 何もしない */ }
    savedAt = "";
    basedOn = "";
  }
  // 公開中と同じかどうか（更新日は比べない）
  function sig(d) {
    var n = P.normalize(d.countdown && typeof d.countdown.milestones === "string" ? toData(d) : d);
    n.updated = "";
    return P.toJSON(n);
  }
  function stamp(isoText) {
    var d = new Date(isoText);
    if (isNaN(d)) return "";
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + d.getHours() + ":" + ("0" + d.getMinutes()).slice(-2);
  }

  /* -----------------------------------------------------------
   * 状態の表示
   * ----------------------------------------------------------- */
  function updateStatus() {
    var el = $("[data-sa-status]");
    if (!el) return;
    var same = sig(draft) === sig(published);
    var hasDraft = !!readDraft();
    var pubDate = published.updated ? "（" + P.fmtDate(published.updated, "ymd") + " 更新）" : "";
    var text;
    if (same) {
      text = "公開中の日程と同じ内容です" + pubDate + "。変更すると、この端末に下書きとして自動保存されます。";
      el.className = "sa-status is-same";
    } else {
      text = "変更があります" + (hasDraft && savedAt ? "（下書きを保存：" + stamp(savedAt) + "）" : "") +
        "。まだ生徒の画面には反映されていません。「公開用ファイルを書き出す」→ ファイルの置き換え → 公開し直す、で反映されます。";
      if (basedOn && published.updated && basedOn !== published.updated) {
        text += " ※ この下書きは、いま公開中の日程（" + P.fmtDate(published.updated, "ymd") + " 更新）より前に作られたものです。公開中の内容から始めるときは「公開中の日程にもどす」を押してください。";
      }
      el.className = "sa-status is-draft";
    }
    if (!storageOK) text += " ※ このブラウザでは下書きを保存できません（プライベートブラウズなど）。ページを閉じる前に書き出してください。";
    if (droppedLegacy) text += " ※ 以前の日程（1/16・17 と 2月の「マーク模試」）は、訂正前の内容のため読み込みませんでした。";
    el.textContent = text;
  }
  function message(text, isError) {
    var el = $("[data-sa-msg]");
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-error", !!isError);
  }

  /* -----------------------------------------------------------
   * 2. 問題数・カレンダー
   * ----------------------------------------------------------- */
  function renderNumbers() {
    var box = $("[data-sa-nums]");
    if (box) {
      box.innerHTML = Object.keys(P.NUMBERS).map(function (k) {
        var n = P.NUMBERS[k];
        return '<label class="sa-field"><span>' + esc(n.label) + "</span>" +
          '<input type="number" inputmode="numeric" min="' + n.min + '" step="1" data-n="' + k + '" value="' + esc(draft.numbers[k]) + '"></label>';
      }).join("");
    }
    $$("[data-cal]").forEach(function (input) { input.value = draft.calendar[input.getAttribute("data-cal")] || ""; });
    updateCalc();
  }
  function find(id) {
    for (var i = 0; i < draft.events.length; i++) if (draft.events[i].id === id) return draft.events[i];
    return null;
  }
  // 1日あたりの問題数（学年集会から／冬休みから）
  function updateCalc() {
    var el = $("[data-sa-calc]");
    if (!el) return;
    var total = Number(draft.numbers.drillTotal);
    var dl = (find("drill") || {}).start;
    function line(id, name) {
      var e = find(id);
      if (!e || !P.isISO(e.start) || !P.isISO(dl)) return name + "：日付を入力すると計算します";
      var days = P.daysBetween(e.start, dl);
      if (days < 1) return name + "：目標期限が前になっています";
      return name + "（" + P.fmtDate(e.start, "md") + "〜" + P.fmtDate(dl, "md") + "・" + days + "日）1日 " + (total > 0 ? Math.ceil(total / days) : "–") + "問";
    }
    el.textContent = "1日あたりの問題数（小数点以下は切り上げ）：" + line("assembly", "学年集会から") + "／" + line("winter", "冬休みから");
  }

  /* -----------------------------------------------------------
   * 予定の一覧
   * ----------------------------------------------------------- */
  function modeOf(ev) {
    if (modes[ev.id]) return modes[ev.id];
    return !ev.start && ev.month ? "month" : "date";
  }
  function labelsOf(type) {
    if (type === "mock") return { start: "配信日", end: "受験期限（必須）" };
    if (type === "drill") return { start: "課題の期限", end: "" };
    if (type === "break") return { start: "はじまりの日", end: "おわりの日" };
    return { start: "日付（はじまりの日）", end: "終わりの日（2日以上の予定のときだけ）" };
  }
  function whenText(ev) {
    var mode = modeOf(ev);
    if (mode === "month") {
      if (!P.isMonth(ev.month)) return "月が未入力";
      return (ev.label || P.monthLabel(ev.month)) + (ev.tbd ? "（日程未定）" : "");
    }
    if (!P.isISO(ev.start)) return "日付が未入力";
    var e = { start: ev.start, end: P.isISO(ev.end) && ev.end > ev.start ? ev.end : "", time: ev.time, month: "", label: "", tbd: false };
    if (ev.type === "mock" && e.end) return P.fmtDate(e.start, "mdw") + " 配信 → " + P.fmtDate(e.end, "mdw") + " まで";
    return P.when(e);
  }
  function summaryHTML(ev, errs) {
    var t = TYPES[ev.type] || TYPES.other;
    return '<span class="sa-ev__dot" style="--tc:' + t.color + '" aria-hidden="true"></span>' +
      '<span class="sa-ev__type">' + esc(t.label) + "</span>" +
      '<span class="sa-ev__name">' + esc(ev.title || "（名前が未入力）") + "</span>" +
      '<span class="sa-ev__when">' + esc(whenText(ev)) + "</span>" +
      '<span class="sa-ev__flags">' +
        (ev.handout ? '<span class="sa-flag">配付資料</span>' : "") +
        (errs.length ? '<span class="sa-flag sa-flag--err">要確認</span>' : "") +
      "</span>";
  }
  function option(value, label, current) {
    return '<option value="' + esc(value) + '"' + (value === current ? " selected" : "") + ">" + esc(label) + "</option>";
  }
  function field(label, html, cls) {
    return '<label class="sa-field' + (cls ? " " + cls : "") + '"><span>' + label + "</span>" + html + "</label>";
  }
  function input(f, value, attrs) {
    return '<input data-f="' + f + '" value="' + esc(value) + '" ' + (attrs || 'type="text"') + ">";
  }
  function check(f, on, label, disabled) {
    return '<label class="sa-check"><input type="checkbox" data-f="' + f + '"' + (on ? " checked" : "") + (disabled ? " disabled" : "") + "><span>" + label + "</span></label>";
  }

  function eventHTML(ev) {
    var id = ev.id;
    var core = isCore(id);
    var mode = modeOf(ev);
    var lb = labelsOf(ev.type);
    var errs = errorsOf(id);
    var typeOptions = Object.keys(TYPES).filter(function (k) { return !TYPES[k].recurring; })
      .map(function (k) { return option(k, TYPES[k].label, ev.type); }).join("");
    return '<li class="sa-ev' + (errs.length ? " has-error" : "") + '" data-id="' + esc(id) + '">' +
      "<details" + (openIds[id] ? " open" : "") + ">" +
        '<summary class="sa-ev__sum">' + summaryHTML(ev, errs) + "</summary>" +
        '<div class="sa-ev__body">' +
          '<div class="sa-grid">' +
            field("種類" + (core ? "（固定）" : ""), '<select data-f="type"' + (core ? " disabled" : "") + ">" + typeOptions + "</select>") +
            field("名前（必須）", input("title", ev.title, 'type="text" maxlength="40" placeholder="例：情報Ⅰ 実力考査"'), "sa-field--wide") +
            field("短い名前（カレンダー用）", input("short", ev.short, 'type="text" maxlength="16" placeholder="例：実力考査"')) +
          "</div>" +
          '<fieldset class="sa-mode"><legend>日にち</legend>' +
            '<label class="sa-radio"><input type="radio" name="sa-mode-' + esc(id) + '" value="date" data-mode' + (mode === "date" ? " checked" : "") + "><span>日にちが決まっている</span></label>" +
            '<label class="sa-radio"><input type="radio" name="sa-mode-' + esc(id) + '" value="month" data-mode' + (mode === "month" ? " checked" : "") + "><span>月だけ決まっている（日程未定など）</span></label>" +
          "</fieldset>" +
          (mode === "date"
            ? '<div class="sa-grid">' +
                field(lb.start, input("start", ev.start, 'type="date"')) +
                (lb.end ? field(lb.end, input("end", ev.end, 'type="date"')) : "") +
                field("時限・時間（なくてもOK）", input("time", ev.time, 'type="text" maxlength="12" placeholder="例：6限"')) +
              "</div>"
            : '<div class="sa-grid">' +
                field("月", input("month", ev.month, 'type="month" placeholder="2027-02"')) +
                field("表示する文字（なくてもOK）", input("label", ev.label, 'type="text" maxlength="12" placeholder="例：2月／3月まで"')) +
                '<div class="sa-field sa-field--check">' + check("tbd", ev.tbd, "「日程未定」と表示する") + "</div>" +
              "</div>") +
          '<div class="sa-grid">' +
            field("ひとこと（カレンダー・配付資料に表示）", input("sub", ev.sub, 'type="text" maxlength="30" placeholder="例：共通テストと同じ問題構成で出題！"'), "sa-field--wide") +
            field("くわしい説明（カレンダーで日付を押したときに表示）", '<textarea data-f="memo" rows="2" maxlength="200">' + esc(ev.memo) + "</textarea>", "sa-field--full") +
          "</div>" +
          (ev.type === "mock"
            ? '<p class="sa-ev__exam">この配信で受ける模試：<b>' + esc(examLabel(ev.exam)) + '</b><button type="button" class="sa-errors__go" data-go-box="sa-exams">EXAM MASTER で選ぶ</button></p>'
            : "") +
          '<div class="sa-checks">' +
            check("handout", ev.handout, "配付資料の「今後の予定」に載せる") +
            check("important", ev.important, "配付資料で目立たせる（赤い枠）", !ev.handout) +
          "</div>" +
          '<ul class="sa-ev__err" data-ev-err>' + errs.map(function (e) { return "<li>" + esc(e.msg) + "</li>"; }).join("") + "</ul>" +
          '<div class="sa-ev__foot">' +
            '<p class="sa-ev__id">' + (core ? "スライド・配付資料で使う予定のため、削除できません（日付・名前は変更できます）。" : "追加した予定です。") + "</p>" +
            (core ? "" : '<button class="t-btn t-btn--sub sa-del" type="button" data-act="delete">この予定を削除</button>') +
          "</div>" +
        "</div>" +
      "</details></li>";
  }

  function renderEvents() {
    var list = $("[data-sa-events]");
    if (!list) return;
    P.sortEvents(draft.events);
    list.innerHTML = draft.events.map(eventHTML).join("");
    var count = $("[data-sa-count]");
    var handout = draft.events.filter(function (e) { return e.handout; }).length;
    if (count) count.textContent = "全" + draft.events.length + "件（配付資料に載せる予定：" + handout + "件）";
  }
  function refreshEvent(li, ev) {
    var errs = errorsOf(ev.id);
    var sum = li.querySelector(".sa-ev__sum");
    if (sum) sum.innerHTML = summaryHTML(ev, errs);
    li.classList.toggle("has-error", errs.length > 0);
    var box = li.querySelector("[data-ev-err]");
    if (box) box.innerHTML = errs.map(function (e) { return "<li>" + esc(e.msg) + "</li>"; }).join("");
  }
  function refreshAllSummaries() {
    $$(".sa-ev").forEach(function (li) {
      var ev = find(li.getAttribute("data-id"));
      if (ev) refreshEvent(li, ev);
    });
    var count = $("[data-sa-count]");
    var handout = draft.events.filter(function (e) { return e.handout; }).length;
    if (count) count.textContent = "全" + draft.events.length + "件（配付資料に載せる予定：" + handout + "件）";
  }
  function renderAll() {
    validate();
    renderNumbers();
    renderEvents();
    renderRecurring();
    renderCountdown();
    renderExams();
    renderErrors();
    updateStatus();
  }

  /* -----------------------------------------------------------
   * 3. まちがいのチェック
   * ----------------------------------------------------------- */
  function validate() {
    var errs = [];
    // 入力方法に合わせて、チェック用のデータを作る
    var copy = toData(draft);
    copy.events.forEach(function (e) {
      if (modeOf(e) === "month") { e.start = ""; e.end = ""; if (!e.month) e.month = "none"; }
      else { e.month = ""; }
    });
    // 空欄の数（0 とみなさず、入力してもらう）
    Object.keys(P.NUMBERS).forEach(function (k) {
      if (draft.numbers[k] === "" || draft.numbers[k] == null) copy.numbers[k] = NaN;
    });
    P.validate(copy).forEach(function (er) {
      var msg = er.msg.replace("「名前のない予定」", "「名前が未入力の予定」");
      var ev = er.id ? find(er.id) : null;
      if (ev && ev.type === "mock") msg = msg.replace("終わりの日が、はじまりの日より前", "受験期限が、配信日より前");
      errs.push({ id: er.id, msg: msg });
    });
    // 定期イベントで「日付を変更」にしたのに、変更後の日付がない・同じ日のまま
    draft.recurring.forEach(function (r) {
      var dates = ruleDates(r);
      r.changes.forEach(function (c) {
        if (c.cancel || c.to == null || dates.indexOf(c.date) < 0) return;
        if (!P.isISO(c.to) || c.to === c.date) errs.push({ id: "rec:" + r.id, msg: "定期イベント「" + (r.title || "") + "」の " + P.fmtDate(c.date, "mdw") + " を変更する日付を入力してください（もとの日とちがう日）。" });
      });
    });
    // 目標期限が学年集会・冬休みより前になっていないか
    var dl = (find("drill") || {}).start;
    ["assembly", "winter"].forEach(function (id) {
      var e = find(id);
      if (e && P.isISO(e.start) && P.isISO(dl) && P.daysBetween(e.start, dl) < 1) {
        errs.push({ id: "drill", msg: "AIドリルの課題の期限が、「" + e.title + "」より前になっています。" });
      }
    });
    // 時限なのに日付がない などは validate が見つける。配付資料に載せる予定の数（警告だけ）
    var handout = draft.events.filter(function (e) { return e.handout; }).length;
    lastWarn = handout > HANDOUT_MAX ? "配付資料に載せる予定が " + handout + " 件あります。" + HANDOUT_MAX + " 件をこえると、配付資料がA4・1枚に収まらないことがあります（印刷プレビューで確認してください）。" : "";
    lastErrors = errs;
    return errs;
  }
  var lastWarn = "";
  function errorsOf(id) { return lastErrors.filter(function (e) { return e.id === id; }); }
  function renderErrors() {
    var box = $("[data-sa-errors]");
    if (!box) return;
    if (!lastErrors.length && !lastWarn) { box.hidden = true; box.innerHTML = ""; return; }
    var html = "";
    if (lastErrors.length) {
      html += '<p class="sa-errors__title">書き出す前に、次の点を確認してください（' + lastErrors.length + "件）</p><ul>" +
        lastErrors.map(function (e) {
          // 定期イベント・カウントダウンのまちがいは、その設定の場所へ移動するボタン
          if (/^exam:/.test(e.id)) {
            return '<li><button type="button" class="sa-errors__go" data-go-box="sa-exams">模試マスター</button>' + esc(e.msg.replace(/^模試マスターの/, "")) + "</li>";
          }
          if (/^rec:/.test(e.id) || e.id === "countdown") {
            var box = e.id === "countdown" ? "sa-countdown" : "sa-recurring";
            var short = e.msg.replace(/^定期イベント「[^」]*」の\s*/, "").replace(/^カウントダウンの/, "");
            return '<li><button type="button" class="sa-errors__go" data-go-box="' + box + '">' + (e.id === "countdown" ? "カウントダウン" : "定期イベント") + "</button>" + esc(short) + "</li>";
          }
          var ev = e.id ? find(e.id) : null;
          if (!ev) return "<li>" + esc(e.msg) + "</li>";
          var name = ev.title || "名前が未入力の予定";
          // ボタンに予定の名前があるので、文の頭の「○○」の は省く
          var msg = e.msg.replace("「" + name + "」の", "");
          return '<li><button type="button" class="sa-errors__go" data-go="' + esc(e.id) + '">' + esc(name) + "</button>" + esc(msg) + "</li>";
        }).join("") + "</ul>";
    }
    if (lastWarn) html += '<p class="sa-errors__warn">' + esc(lastWarn) + "</p>";
    box.innerHTML = html;
    box.hidden = false;
  }
  function openEvent(id, focusSel) {
    openIds[id] = true;
    var li = root.querySelector('.sa-ev[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (!li) return;
    var det = li.querySelector("details");
    if (det) det.open = true;
    li.scrollIntoView({ block: "center", behavior: "smooth" });
    var target = li.querySelector(focusSel || "[data-f='title']");
    if (target) setTimeout(function () { target.focus({ preventScroll: true }); }, 350);
  }

  /* -----------------------------------------------------------
   * 入力したとき
   * ----------------------------------------------------------- */
  function afterChange(li, ev) {
    validate();
    if (li && ev) refreshEvent(li, ev);
    refreshAllSummaries();
    renderErrors();
    updateCalc();
    refreshRecurringErrors();
    renderCountdownPreview();
    renderDeliveries();
    save();
  }

  /* -----------------------------------------------------------
   * 定期イベント（毎週の予定：BATTLEランキング公開日など）
   *   曜日・はじまり・おわりから日付を自動で作ります（1件ずつ入力しない）。
   *   日ごとに「予定どおり」「中止」「日付を変更」を選べます（冬休み・考査期間も自動ではずしません）。
   * ----------------------------------------------------------- */
  function findRule(id) {
    for (var i = 0; i < draft.recurring.length; i++) if (draft.recurring[i].id === id) return draft.recurring[i];
    return null;
  }
  function ruleDates(r) {
    var n = P.normRecurring(toData({ events: [], recurring: [r], countdown: draft.countdown }).recurring[0], 0);
    return n ? P.baseDates(n) : [];
  }
  function changeOf(r, date) {
    for (var i = 0; i < r.changes.length; i++) if (r.changes[i].date === date) return r.changes[i];
    return null;
  }
  function recRowHTML(r, date) {
    var c = changeOf(r, date) || {};
    var mode = c.cancel ? "cancel" : (c.to != null ? "move" : "plan");
    return '<tr class="sa-rec__row is-' + mode + '" data-date="' + esc(date) + '">' +
      '<th scope="row">' + esc(P.fmtDate(date, "mdw")) + "</th>" +
      '<td><select data-c="mode" aria-label="' + esc(P.fmtDate(date, "mdw")) + 'の扱い">' +
        option("plan", "予定どおり", mode) + option("cancel", "中止", mode) + option("move", "日付を変更", mode) +
      "</select></td>" +
      '<td><input type="date" data-c="to" value="' + esc(mode === "move" ? c.to : "") + '"' + (mode === "move" ? "" : " disabled") + ' aria-label="変更後の日付"></td>' +
      '<td><input type="text" data-c="note" maxlength="40" value="' + esc(c.note || "") + '" placeholder="例：考査のため木曜日に変更" aria-label="ひとこと"></td>' +
    "</tr>";
  }
  function recTableHTML(r) {
    var dates = ruleDates(r);
    if (!dates.length) return '<p class="sa-rec__empty">曜日・はじまりの日・おわりの日を入れると、日付の一覧が自動で作られます。</p>';
    var cancel = 0, move = 0;
    dates.forEach(function (d) { var c = changeOf(r, d); if (c && c.cancel) cancel++; else if (c && c.to && c.to !== d) move++; });
    return '<p class="sa-rec__count">全' + dates.length + "回（中止 " + cancel + "回・日付の変更 " + move + "回）</p>" +
      '<div class="t-table-wrap sa-rec__wrap"><table class="sa-rec__table">' +
        '<thead><tr><th scope="col">日にち</th><th scope="col">扱い</th><th scope="col">変更後の日付</th><th scope="col">ひとこと（カレンダーに表示）</th></tr></thead>' +
        "<tbody>" + dates.map(function (d) { return recRowHTML(r, d); }).join("") + "</tbody>" +
      "</table></div>";
  }
  function ruleHTML(r) {
    var weekOptions = P.WEEK.split("").map(function (w, i) { return option(String(i), w + "曜日", String(r.weekday)); }).join("");
    var errs = errorsOf("rec:" + r.id);
    return '<div class="sa-rec" data-rule="' + esc(r.id) + '">' +
      '<div class="sa-grid">' +
        field("名前（必須）", '<input data-r="title" type="text" maxlength="40" value="' + esc(r.title) + '">', "sa-field--wide") +
        field("短い名前（カレンダー用）", '<input data-r="short" type="text" maxlength="16" value="' + esc(r.short) + '">') +
      "</div>" +
      '<div class="sa-grid">' +
        field("曜日", '<select data-r="weekday">' + weekOptions + "</select>") +
        field("はじまりの日", '<input data-r="start" type="date" value="' + esc(r.start) + '">') +
        field("おわりの日", '<input data-r="end" type="date" value="' + esc(r.end) + '">') +
      "</div>" +
      '<div class="sa-grid">' +
        field("くわしい説明（カレンダーで押したときに表示）", '<textarea data-r="memo" rows="2" maxlength="200">' + esc(r.memo) + "</textarea>", "sa-field--full") +
      "</div>" +
      '<div class="sa-checks"><label class="sa-check"><input type="checkbox" data-r="handout"' + (r.handout ? " checked" : "") + "><span>配付資料の「今後の予定」に「" + esc(P.WEEK.charAt(Number(r.weekday)) || "") + "曜日」として載せる</span></label></div>" +
      '<ul class="sa-ev__err" data-rec-err>' + errs.map(function (e) { return "<li>" + esc(e.msg) + "</li>"; }).join("") + "</ul>" +
      '<div data-rec-table>' + recTableHTML(r) + "</div>" +
    "</div>";
  }
  function renderRecurring() {
    var box = $("[data-sa-recurring]");
    if (!box) return;
    box.innerHTML = draft.recurring.length ? draft.recurring.map(ruleHTML).join("") : '<p class="sa-rec__empty">定期イベントはありません。</p>';
  }
  function refreshRecurringErrors() {
    $$("[data-rule]").forEach(function (el) {
      var errs = errorsOf("rec:" + el.getAttribute("data-rule"));
      var ul = el.querySelector("[data-rec-err]");
      if (ul) ul.innerHTML = errs.map(function (e) { return "<li>" + esc(e.msg) + "</li>"; }).join("");
    });
  }
  function onRecurringInput(e) {
    var t = e.target;
    var wrap = t.closest ? t.closest("[data-rule]") : null;
    if (!wrap) return;
    var r = findRule(wrap.getAttribute("data-rule"));
    if (!r) return;
    var f = t.getAttribute("data-r");
    if (f) {
      if (t.type === "checkbox") r[f] = t.checked; else r[f] = t.value;
      afterChange();
      // 曜日・期間が変わったら、日付の一覧を作り直す（入力が終わったときだけ）
      if ((f === "weekday" || f === "start" || f === "end") && e.type === "change") {
        var tb = wrap.querySelector("[data-rec-table]");
        if (tb) tb.innerHTML = recTableHTML(r);
        if (f === "weekday") {
          var lb = wrap.querySelector("[data-r='handout'] + span");
          if (lb) lb.textContent = "配付資料の「今後の予定」に「" + (P.WEEK.charAt(Number(r.weekday)) || "") + "曜日」として載せる";
        }
      }
      return;
    }
    var c = t.getAttribute("data-c");
    var row = t.closest("[data-date]");
    if (!c || !row) return;
    var date = row.getAttribute("data-date");
    var ch = changeOf(r, date);
    if (!ch) { ch = { date: date }; r.changes.push(ch); }
    if (c === "mode") {
      if (e.type !== "change") return;
      delete ch.cancel; delete ch.to;
      if (t.value === "cancel") ch.cancel = true;
      else if (t.value === "move") ch.to = ""; // 変更後の日付を入れてもらう（入れるまではエラー）
    } else if (c === "to") {
      ch.to = t.value;
    } else if (c === "note") {
      if (t.value.trim()) ch.note = t.value.trim(); else delete ch.note;
    }
    r.changes = r.changes.filter(function (x) { return x.cancel || x.to != null || x.note; });
    afterChange();
    if (c === "mode" || (c === "to" && e.type === "change")) {
      var tb2 = wrap.querySelector("[data-rec-table]");
      if (tb2) tb2.innerHTML = recTableHTML(r);
      if (c === "mode" && t.value === "move") {
        var inp = wrap.querySelector('[data-date="' + date + '"] [data-c="to"]');
        if (inp) inp.focus();
      }
    }
  }

  /* -----------------------------------------------------------
   * カウントダウン（NEXT STAGE!!）
   *   基準の日（例：3学期修了式）までの残り日数。節目の日はカレンダーに小さく表示し、
   *   「トップのお知らせに出しはじめる日」からは、INFOバーに「残り○日！！」を自動で出します。
   * ----------------------------------------------------------- */
  function renderCountdown() {
    var box = $("[data-sa-countdown]");
    if (!box) return;
    var cd = draft.countdown;
    var opts = draft.events.filter(function (e) { return modeOf(e) === "date" && P.isISO(e.start); })
      .map(function (e) { return option(e.id, e.title + "（" + P.fmtDate(e.start, "md") + "）", cd.target); }).join("");
    box.innerHTML =
      '<div class="sa-grid">' +
        field("基準にする予定", '<select data-cd="target">' + opts + "</select>", "sa-field--wide") +
        field("トップのお知らせに出しはじめる日", '<input data-cd="topFrom" type="date" value="' + esc(cd.topFrom) + '">') +
      "</div>" +
      '<div class="sa-grid">' +
        field("見出し", '<input data-cd="title" type="text" maxlength="20" value="' + esc(cd.title) + '">') +
        field("ひとこと", '<input data-cd="sub" type="text" maxlength="30" value="' + esc(cd.sub) + '">') +
        field("カレンダーに出す節目（残り日数・カンマ区切り）", '<input data-cd="milestones" type="text" inputmode="numeric" maxlength="60" value="' + esc(cd.milestones) + '">', "sa-field--wide") +
      "</div>" +
      '<ul class="sa-ev__err" data-cd-err></ul>' +
      '<p class="sa-cd__preview" data-cd-preview></p>';
    renderCountdownPreview();
  }
  function renderCountdownPreview() {
    var el = $("[data-cd-preview]");
    if (!el) return;
    var d = toData(draft);
    var ev = find(d.countdown.target);
    var target = ev && modeOf(ev) === "date" && P.isISO(ev.start) ? ev.start : "";
    var ul = $("[data-cd-err]");
    if (ul) ul.innerHTML = errorsOf("countdown").map(function (e) { return "<li>" + esc(e.msg) + "</li>"; }).join("");
    if (!target) { el.textContent = "基準にする予定を選ぶと、節目の日が表示されます。"; return; }
    var ms = d.countdown.milestones.filter(function (n) { return isFinite(n) && n >= 1; }).sort(function (a, b) { return b - a; });
    el.innerHTML = "<b>基準の日：</b>" + esc(ev.title + " " + P.fmtDate(target, "ymdw")) + "<br><b>カレンダーの節目：</b>" +
      (ms.length ? ms.map(function (n) { return esc(P.fmtDate(P.addDays(target, -n), "mdw") + " 残り" + n + "日"); }).join("、") + "、" : "") +
      esc(P.fmtDate(target, "mdw") + " " + (d.countdown.title || "")) +
      (d.countdown.topFrom ? "<br><b>トップのお知らせ：</b>" + esc(P.fmtDate(d.countdown.topFrom, "mdw") + " から " + P.fmtDate(target, "mdw") + " まで「残り○日！！」を表示") : "<br><b>トップのお知らせ：</b>表示しない（出しはじめる日が空欄）");
  }
  function onCountdownInput(e) {
    var t = e.target;
    var f = t.getAttribute("data-cd");
    if (!f) return;
    draft.countdown[f] = t.value;
    afterChange();
  }

  function onEventInput(e) {
    var t = e.target;
    var li = t.closest ? t.closest(".sa-ev") : null;
    if (!li) return;
    var ev = find(li.getAttribute("data-id"));
    if (!ev) return;

    // 入力方法（日にち／月だけ）の切りかえ
    if (t.hasAttribute("data-mode")) {
      if (e.type !== "change") return;
      var id = ev.id, next = t.value;
      var keep = stash[id] || (stash[id] = {});
      if (next === "month") {
        keep.date = { start: ev.start, end: ev.end, time: ev.time };
        ev.start = ""; ev.end = ""; ev.time = "";
        if (keep.month) { ev.month = keep.month.month; ev.label = keep.month.label; ev.tbd = keep.month.tbd; }
        else if (!ev.month && keep.date.start) ev.month = keep.date.start.slice(0, 7);
      } else {
        keep.month = { month: ev.month, label: ev.label, tbd: ev.tbd };
        ev.month = ""; ev.label = ""; ev.tbd = false;
        if (keep.date) { ev.start = keep.date.start; ev.end = keep.date.end; ev.time = keep.date.time; }
      }
      modes[id] = next;
      openIds[id] = true;
      validate();
      renderEvents();
      renderErrors();
      updateCalc();
      save();
      openEvent(id, "[data-mode][value='" + next + "']");
      return;
    }

    var f = t.getAttribute("data-f");
    if (!f) return;
    if (f === "type") {
      if (e.type !== "change") return;
      ev.type = TYPES[t.value] ? t.value : "other";
      openIds[ev.id] = true;
      validate();
      renderEvents();
      renderErrors();
      save();
      openEvent(ev.id, "[data-f='type']");
      return;
    }
    if (t.type === "checkbox") ev[f] = t.checked;
    else ev[f] = t.value;
    // 「目立たせる」は、配付資料に載せる予定のときだけ選べる
    if (f === "handout") {
      var imp = li.querySelector("[data-f='important']");
      if (imp) imp.disabled = !t.checked;
    }
    afterChange(li, ev);
  }

  function onEventClick(e) {
    var btn = e.target.closest ? e.target.closest("[data-act='delete']") : null;
    if (!btn) return;
    var li = btn.closest(".sa-ev");
    var ev = li ? find(li.getAttribute("data-id")) : null;
    if (!ev || isCore(ev.id)) return;
    var ok = window.confirm("「" + (ev.title || "名前が未入力の予定") + "」を削除します。よろしいですか？\n（公開用ファイルを書き出して置き換えるまで、生徒の画面には反映されません）");
    if (!ok) return;
    draft.events = draft.events.filter(function (x) { return x.id !== ev.id; });
    delete openIds[ev.id];
    renderAll();
    save();
    message("「" + (ev.title || "予定") + "」を削除しました。");
  }

  // 予定を閉じたときに、日付の順に並べ直す
  function onToggle(e) {
    var det = e.target;
    if (!det || det.tagName !== "DETAILS") return;
    var li = det.closest(".sa-ev");
    if (!li) return;
    var id = li.getAttribute("data-id");
    openIds[id] = det.open;
    if (det.open) return;
    var before = draft.events.map(function (x) { return x.id; }).join("|");
    var after = P.sortEvents(draft.events.slice()).map(function (x) { return x.id; }).join("|");
    if (before !== after) renderEvents();
  }

  function addEvent() {
    var id = "ev-" + Date.now().toString(36);
    draft.events.push(shapeEvent({ id: id, type: "other", title: "", start: "" }, 0));
    modes[id] = "date";
    openIds[id] = true;
    renderAll();
    save();
    openEvent(id);
    message("予定を追加しました。名前と日付を入力してください。");
  }

  /* -----------------------------------------------------------
   * 3-2. EXAM MASTER（共通テスト模試の模試マスター・配信への割り当て）
   *   ※ 結果の集計・未提出者の確認は、ローカル教員ツール（_teacher-local）の EXAM MANAGEMENT で行います
   *   ・配信＝種類が「共通テスト模試（Life is Tech）」の予定（配信日〜受験期限）。配信順序は配信日の順に自動で決まります
   *   ・どの配信でどの模試を受けるかは、教員がここで選びます（自動では決めません）
   *   ・このサイトの設定で、Life is Tech Lesson の模試が自動で配信されることはありません（配信は教員が Life is Tech Lesson で行います）
   *   ・結果の登録状況は、公開中の js/exam-results.js（と、この端末にあるローカル教員ツールの下書き）から表示します
   * ----------------------------------------------------------- */
  var DEFAULT_EXAM_IDS = (P.DEFAULT_EXAMS || []).map(function (x) { return x.id; });
  function examList() { return Array.isArray(draft.exams) ? draft.exams : (draft.exams = []); }
  function findExam(id) { return examList().filter(function (x) { return x.id === id; })[0] || null; }
  function examLabel(id) {
    if (!id) return "未設定（まだ選んでいません）";
    var x = findExam(id);
    return x ? (x.name || "（名前が未入力の模試）") + (x.active === false ? "［使用しない］" : "") : "模試マスターにない模試（" + id + "）";
  }
  // 配信の一覧（配信日の順。日付が未入力の配信は最後）
  function deliveryList() {
    var list = draft.events.filter(function (e) { return e.type === "mock"; });
    var dated = list.filter(function (e) { return P.isISO(e.start); }).sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
    var rest = list.filter(function (e) { return !P.isISO(e.start); });
    return dated.map(function (e, i) { return { no: i + 1, ev: e }; }).concat(rest.map(function (e) { return { no: 0, ev: e }; }));
  }
  function usedBy(examId) { return deliveryList().filter(function (d) { return d.ev.exam === examId; }); }
  // 結果の登録状況（集計だけのデータ。個人のデータは使いません）
  function publishedResults() {
    var d = window.EXAM_RESULTS;
    return d && Array.isArray(d.results) ? d.results : [];
  }
  function localDraftResults() {
    try {
      var raw = window.localStorage.getItem("tdx-startup-exam-draft");
      var obj = raw ? JSON.parse(raw) : null;
      return obj && Array.isArray(obj.results) ? obj.results : [];
    } catch (e) { return []; }
  }
  function resultOf(list, id) { return list.filter(function (r) { return r && r.delivery === id; })[0] || null; }
  function resultCell(ev) {
    var pub = resultOf(publishedResults(), ev.id), loc = resultOf(localDraftResults(), ev.id);
    var out = [];
    if (pub) out.push('<span class="sa-tag sa-tag--ok">公開中</span>' + esc((pub.asOf || pub.date || "") + " 時点"));
    if (loc && (!pub || JSON.stringify(loc) !== JSON.stringify(pub))) out.push('<span class="sa-tag sa-tag--draft">下書きあり</span>' + esc((loc.asOf || "") + " 時点（ローカル教員ツール・未公開）"));
    if (!out.length) out.push('<span class="sa-tag">未登録</span>');
    var r = pub || loc;
    if (r && ev.exam && r.exam && r.exam !== ev.exam) out.push('<span class="sa-ev__warn">登録した結果の模試（' + esc(r.examName || r.exam) + "）と、ここで選んだ模試がちがいます</span>");
    return out.join("<br>");
  }
  function statusOf(ev) {
    if (!P.isISO(ev.start)) return "日付が未入力";
    var e = { start: ev.start, end: P.isISO(ev.end) && ev.end > ev.start ? ev.end : "" };
    return P.STATUS_LABEL[P.deliveryStatus(e)] || "";
  }
  function examOptions(current) {
    var list = examList().filter(function (x) { return x.active !== false || x.id === current; });
    return '<option value=""' + (current ? "" : " selected") + ">未設定（あとで選ぶ）</option>" +
      list.map(function (x) {
        var note = x.id !== current && usedBy(x.id).length ? "（別の配信で使用中）" : "";
        return '<option value="' + esc(x.id) + '"' + (x.id === current ? " selected" : "") + ">" + esc((x.name || "（名前が未入力）") + note) + "</option>";
      }).join("") +
      (current && !findExam(current) ? '<option value="' + esc(current) + '" selected>模試マスターにない模試（' + esc(current) + "）</option>" : "");
  }
  function renderDeliveries() {
    var box = $("[data-sa-dv]");
    if (!box || !draft) return;
    var list = deliveryList();
    box.innerHTML = list.length ? list.map(function (d) {
      var ev = d.ev, errs = errorsOf(ev.id).filter(function (er) { return /模試/.test(er.msg) && !/受験期限|日付/.test(er.msg); });
      return '<tr data-dv="' + esc(ev.id) + '"' + (errs.length ? ' class="is-warn"' : "") + ">" +
        '<th scope="row">' + (d.no ? "第" + d.no + "回配信" : "（日付が未入力）") + "<small>" + esc(ev.title || "") + "</small></th>" +
        "<td>" + esc(whenText(ev)) + '<br><button type="button" class="sa-errors__go" data-go="' + esc(ev.id) + '">日付・内容を変える</button></td>' +
        '<td><select data-exam-for="' + esc(ev.id) + '" aria-label="' + esc((d.no ? "第" + d.no + "回配信" : ev.title) + "で受ける模試") + '">' + examOptions(ev.exam) + "</select>" +
          (errs.length ? '<span class="sa-ev__warn">' + esc(errs.map(function (er) { return er.msg; }).join(" ")) + "</span>" : "") + "</td>" +
        "<td>" + esc(statusOf(ev)) + "</td>" +
        "<td>" + resultCell(ev) + "</td></tr>";
    }).join("") : '<tr><td colspan="5">共通テスト模試（Life is Tech）の配信がありません。「＋ 配信を追加」で追加してください。</td></tr>';
  }
  function masterRowHTML(x) {
    var used = usedBy(x.id);
    var inResults = publishedResults().some(function (r) { return r && r.exam === x.id; });
    var canDelete = !used.length && !inResults && DEFAULT_EXAM_IDS.indexOf(x.id) < 0;
    var errs = errorsOf("exam:" + x.id);
    return '<tr data-xid="' + esc(x.id) + '"' + (errs.length ? ' class="is-warn"' : "") + ">" +
      '<td><input type="text" maxlength="60" data-x="name" value="' + esc(x.name) + '" aria-label="正式な名前" placeholder="例：2026年度 第1回 共通テスト模試"></td>' +
      '<td><input type="number" inputmode="numeric" min="2000" max="2100" data-x="year" value="' + esc(x.year) + '" aria-label="年度"></td>' +
      '<td><input type="number" inputmode="numeric" min="1" max="20" data-x="round" value="' + esc(x.round) + '" aria-label="模試回"></td>' +
      '<td><label class="sa-check"><input type="checkbox" data-x="active"' + (x.active !== false ? " checked" : "") + "><span>使う</span></label></td>" +
      '<td data-x-used>' + (used.length ? used.map(function (d) { return d.no ? "第" + d.no + "回配信" : esc(d.ev.title); }).join("・") : "—") + "</td>" +
      "<td>" + (canDelete ? '<button class="t-btn t-btn--sub sa-del" type="button" data-x-del>削除</button>' : "") + "</td></tr>";
  }
  function renderMaster() {
    var box = $("[data-sa-xm]");
    if (!box || !draft) return;
    box.innerHTML = examList().map(masterRowHTML).join("");
  }
  function renderExams() { renderDeliveries(); renderMaster(); }
  function afterExamChange(rerenderMaster) {
    validate();
    renderDeliveries();
    if (rerenderMaster) renderMaster();
    else $$("[data-xid]").forEach(function (tr) {
      var used = usedBy(tr.getAttribute("data-xid"));
      var cell = tr.querySelector("[data-x-used]");
      if (cell) cell.innerHTML = used.length ? used.map(function (d) { return d.no ? "第" + d.no + "回配信" : esc(d.ev.title); }).join("・") : "—";
      tr.classList.toggle("is-warn", errorsOf("exam:" + tr.getAttribute("data-xid")).length > 0);
    });
    refreshAllSummaries();
    renderErrors();
    // 予定の一覧の「この配信で受ける模試」も更新
    $$(".sa-ev").forEach(function (li) {
      var ev = find(li.getAttribute("data-id"));
      var p = li.querySelector(".sa-ev__exam b");
      if (ev && p) p.textContent = examLabel(ev.exam);
    });
    save();
  }
  function onExamInput(e) {
    var t = e.target;
    if (t.hasAttribute("data-exam-for")) {
      var ev = find(t.getAttribute("data-exam-for"));
      if (!ev) return;
      ev.exam = t.value;
      afterExamChange(true);
      var x = findExam(t.value);
      message(x ? "「" + (ev.title || "配信") + "」で受ける模試を「" + x.name + "」にしました。" : "「" + (ev.title || "配信") + "」の模試を未設定にしました。");
      return;
    }
    var tr = t.closest("[data-xid]");
    if (!tr || !t.hasAttribute("data-x")) return;
    var x2 = findExam(tr.getAttribute("data-xid"));
    if (!x2) return;
    var k = t.getAttribute("data-x");
    if (k === "active") { x2.active = t.checked; afterExamChange(false); return; }
    if (k === "name") { x2.name = t.value; afterExamChange(false); return; }
    // 年度・模試回：名前が自動の名前のままなら、名前も合わせて変える
    var autoBefore = !x2.name || x2.name === P.examNameOf(x2.year, x2.round);
    x2[k] = t.value === "" ? "" : Number(t.value);
    if (autoBefore && x2.year && x2.round) {
      x2.name = P.examNameOf(x2.year, x2.round);
      var nameInput = tr.querySelector('[data-x="name"]');
      if (nameInput) nameInput.value = x2.name;
    }
    afterExamChange(false);
  }
  function onExamClick(e) {
    var b = e.target.closest ? e.target.closest("button") : null;
    if (!b) return;
    if (b.hasAttribute("data-x-add")) {
      var ys = examList().map(function (x) { return Number(x.year) || 0; });
      var year = ys.length ? Math.max.apply(null, ys) : new Date().getFullYear();
      var rounds = examList().filter(function (x) { return Number(x.year) === year; }).map(function (x) { return Number(x.round) || 0; });
      var round = (rounds.length ? Math.max.apply(null, rounds) : 0) + 1;
      var id = year + "-" + round, n = 2;
      while (findExam(id)) id = year + "-" + round + "-" + n++;
      examList().push({ id: id, name: P.examNameOf(year, round), year: year, round: round, active: true });
      afterExamChange(true);
      var last = $('[data-xid="' + id + '"] [data-x="name"]');
      if (last) last.focus();
      message("模試マスターに「" + P.examNameOf(year, round) + "」を追加しました。年度・模試回・正式な名前を確認してください。");
    } else if (b.hasAttribute("data-x-del")) {
      var tr = b.closest("[data-xid]");
      var x = tr ? findExam(tr.getAttribute("data-xid")) : null;
      if (!x || !window.confirm("模試マスターから「" + (x.name || x.id) + "」を削除します。よろしいですか？")) return;
      draft.exams = examList().filter(function (k) { return k !== x; });
      afterExamChange(true);
      message("「" + (x.name || x.id) + "」を削除しました。");
    } else if (b.hasAttribute("data-dv-add")) {
      addDelivery();
    }
  }
  function addDelivery() {
    var n = draft.events.filter(function (e) { return e.type === "mock"; }).length + 1;
    var id = "mock" + n;
    while (find(id)) id = "mock" + (++n);
    draft.events.push(shapeEvent({
      id: id, type: "mock", title: "Life is Tech 共通テスト模試 第" + n + "回", short: "模試" + n,
      sub: "受験期限までに受けよう", memo: "配信日から受験期限までのあいだに受けよう。受けたら結果を確認して、弱点は AIドリルへ！",
      start: "", end: "", exam: ""
    }, 0));
    modes[id] = "date";
    openIds[id] = true;
    renderAll();
    save();
    openEvent(id, "[data-f='start']");
    message("配信を追加しました。配信日・受験期限を入力して、EXAM MASTER で受ける模試を選んでください。");
  }

  /* -----------------------------------------------------------
   * 4. 書き出し・読み込み
   * ----------------------------------------------------------- */
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.parentNode.removeChild(a); }, 1500);
  }
  function exportData() {
    var out = P.normalize(toData(draft)); // 余分な空白などを整える
    out.updated = P.today();
    return out;
  }
  function blockIfErrors() {
    validate();
    renderErrors();
    refreshAllSummaries();
    if (!lastErrors.length) return false;
    message("確認が必要な点があるため、書き出しを止めました（上の一覧を確認してください）。", true);
    var box = $("[data-sa-errors]");
    if (box) box.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  }
  function exportJS() {
    if (blockIfErrors()) return;
    download("schedule-data.js", P.toJS(exportData()), "text/javascript;charset=utf-8");
    message("schedule-data.js を書き出しました。サイトのフォルダの js/schedule-data.js を、このファイルで置き換えてから、配付資料のPDFを作り直して公開し直してください。");
  }
  function exportBackup() {
    download("schedule-data_backup_" + P.today() + ".json", P.toJSON(exportData()) + "\n", "application/json;charset=utf-8");
    message("バックアップ（JSON）を保存しました。「ファイルを読み込む」で、この内容にもどせます。");
  }
  function importFile(file) {
    if (!file) return;
    if (file.size > 300000) { message("ファイルが大きすぎます。書き出した schedule-data.js か、バックアップのJSONを選んでください。", true); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var data, text = String(reader.result || "");
      try { data = P.fromText(text); }
      catch (err) { message("読み込めませんでした：" + (err && err.message ? err.message : "ファイルの形式を確認してください。"), true); return; }
      // 以前の形式（定期イベント・カウントダウンがない）のファイル：今回追加した予定と設定を、公開中のデータで補う
      var oldFormat = !/"recurring"\s*:/.test(text);
      var legacy = /"marks-(jan|feb)"/.test(text);
      var ok = window.confirm("「" + file.name + "」の日程（予定 " + data.events.length + " 件）で、編集中の内容を置き換えます。よろしいですか？" +
        (oldFormat ? "\n※ 以前の形式のファイルです。新しく追加した予定（記述模試・学年末考査・修了式など）と定期イベント・カウントダウンは、公開中の設定で補います。" : ""));
      if (!ok) return;
      if (oldFormat) {
        published.events.forEach(function (e) {
          if (!data.events.some(function (x) { return x.id === e.id; })) data.events.push(P.clone(e));
        });
        data.recurring = P.clone(published.recurring);
        data.countdown = P.clone(published.countdown);
      }
      droppedLegacy = legacy;
      draft = shape(data);
      modes = {}; stash = {}; openIds = {};
      basedOn = published.updated || "";
      renderAll();
      save();
      message("「" + file.name + "」を読み込みました。プレビューで確認してから書き出してください。");
    };
    reader.onerror = function () { message("ファイルを読み込めませんでした。", true); };
    reader.readAsText(file, "utf-8");
  }
  function resetToPublished() {
    var ok = window.confirm("公開中の日程（js/schedule-data.js）にもどします。\nこの端末に保存した下書きは消えます。よろしいですか？");
    if (!ok) return;
    clearDraft();
    droppedLegacy = false;
    draft = shape(published);
    modes = {}; stash = {}; openIds = {};
    renderAll();
    message("公開中の日程にもどしました。");
  }

  /* -----------------------------------------------------------
   * はじめに
   * ----------------------------------------------------------- */
  function init() {
    var saved = readDraft();
    if (saved) {
      draft = shape(saved.data);
      savedAt = String(saved.savedAt || "");
      basedOn = String(saved.basedOn || "");
    } else {
      draft = shape(published);
    }
    renderAll();

    var list = $("[data-sa-events]");
    list.addEventListener("input", onEventInput);
    list.addEventListener("change", onEventInput);
    list.addEventListener("click", onEventClick);
    list.addEventListener("toggle", onToggle, true);

    root.addEventListener("input", function (e) {
      var t = e.target;
      if (t.hasAttribute("data-n")) {
        draft.numbers[t.getAttribute("data-n")] = t.value === "" ? "" : Number(t.value);
        afterChange();
      } else if (t.hasAttribute("data-cal")) {
        draft.calendar[t.getAttribute("data-cal")] = t.value;
        afterChange();
      }
    });
    root.addEventListener("click", function (e) {
      var go = e.target.closest ? e.target.closest("[data-go]") : null;
      if (go) openEvent(go.getAttribute("data-go"));
      var goBox = e.target.closest ? e.target.closest("[data-go-box]") : null;
      if (goBox) {
        var box = document.getElementById(goBox.getAttribute("data-go-box"));
        if (box) box.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    });
    var rec = $("[data-sa-recurring]");
    if (rec) { rec.addEventListener("input", onRecurringInput); rec.addEventListener("change", onRecurringInput); }
    var cdBox = $("[data-sa-countdown]");
    if (cdBox) { cdBox.addEventListener("input", onCountdownInput); cdBox.addEventListener("change", onCountdownInput); }
    var add = $("[data-sa-add]");
    if (add) add.addEventListener("click", addEvent);
    var exBox = $("[data-sa-exams]");
    if (exBox) {
      // 文字・数字の欄は input、選ぶ欄・チェックは change で受け取る（二重に処理しない）
      var isPick = function (t) { return t.matches("select, [type=checkbox]"); };
      exBox.addEventListener("input", function (e) { if (!isPick(e.target)) onExamInput(e); });
      exBox.addEventListener("change", function (e) { if (isPick(e.target)) onExamInput(e); });
      exBox.addEventListener("click", onExamClick);
    }
    var ex = $("[data-sa-export]");
    if (ex) ex.addEventListener("click", exportJS);
    var bk = $("[data-sa-backup]");
    if (bk) bk.addEventListener("click", exportBackup);
    var rs = $("[data-sa-reset]");
    if (rs) rs.addEventListener("click", resetToPublished);
    var im = $("[data-sa-import]");
    if (im) im.addEventListener("change", function () { importFile(im.files && im.files[0]); im.value = ""; });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
