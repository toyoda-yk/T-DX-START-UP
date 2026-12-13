/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  handout.js
 * 配付資料「今日やること!!」（pages/handout.html）の動き
 * -------------------------------------------------------------
 * 1. 日付・問題数・予定（js/schedule-data.js。js/plan.js が読み込み）を資料に入れる
 *    ・共通テスト模試の配信日・受験期限などは data-tpl（js/plan.js）で入ります
 *    ・曜日は日付から自動で付けます
 *    ・1日あたりの問題数 ＝ 練習問題の数 ÷ 期限までの日数（始める日と期限の日をふくむ）、小数は切り上げ
 *      例：12/15〜1/6 は 23日 → 897 ÷ 23 = 39問／12/25〜1/6 は 13日 → 897 ÷ 13 = 69問
 * 2. AIドリルのURL・START UPサイトのURLを表示（QRコードは qr.js が作ります）
 * 3. 印刷ボタン（handout.html?print=1 で開くと、自動で印刷画面を出します）
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var PLAN = C.plan || {};
  var LINKS = (C.presentation || {}).links || {};
  var SITE = C.site || {};

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  /* -----------------------------------------------------------
   * 日付
   * ----------------------------------------------------------- */
  var WEEK = "日月火水木金土";
  function parseDate(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || ""));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function w(d) { return "（" + WEEK.charAt(d.getDay()) + "）"; }
  // 2026年12月15日（火）
  function longDate(s) {
    var d = parseDate(s);
    return d ? d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日" + w(d) : "";
  }
  // 1月6日（水）
  function mdDate(s) {
    var d = parseDate(s);
    return d ? (d.getMonth() + 1) + "月" + d.getDate() + "日" + w(d) : "";
  }
  // 1/16（土）・17（日）
  function shortDate(s, s2) {
    var d = parseDate(s);
    if (!d) return "";
    var text = (d.getMonth() + 1) + "/" + d.getDate() + w(d);
    var d2 = parseDate(s2);
    if (d2) {
      text += "・" + (d2.getMonth() === d.getMonth() ? "" : (d2.getMonth() + 1) + "/") + d2.getDate() + w(d2);
    }
    return text;
  }
  // 始める日から期限の日まで（両方ふくむ）の日数
  function daysBetween(from, to) {
    var a = parseDate(from), b = parseDate(to);
    if (!a || !b) return 0;
    return Math.round((b - a) / 86400000) + 1;
  }
  function perDay(startKey) {
    var days = daysBetween(PLAN[startKey], PLAN.drillDeadline);
    var total = Number(PLAN.drillTotal) || 0;
    return days > 0 && total > 0 ? Math.ceil(total / days) : 0;
  }

  /* -----------------------------------------------------------
   * 1. config の値を入れる（値がないときは HTML に書いてある文字のまま）
   * ----------------------------------------------------------- */
  function applyPlan() {
    $$("[data-plan-date]").forEach(function (el) {
      var t = longDate(PLAN[el.getAttribute("data-plan-date")]);
      if (t) el.textContent = t;
    });
    $$("[data-plan-md]").forEach(function (el) {
      var t = mdDate(PLAN[el.getAttribute("data-plan-md")]);
      if (t) el.textContent = t;
    });
    $$("[data-plan-num]").forEach(function (el) {
      var v = PLAN[el.getAttribute("data-plan-num")];
      if (v != null && v !== "") el.textContent = String(v);
    });
    $$("[data-plan-perday]").forEach(function (el) {
      var n = perDay(el.getAttribute("data-plan-perday"));
      if (n) el.textContent = String(n);
    });
  }

  // IMPORTANT（今後の予定＝重要日程の抜粋）：js/schedule-data.js の「配付資料に載せる（handout）」予定
  function renderEvents() {
    var box = $("[data-plan-events]");
    var P = window.TDX_PLAN;
    if (!box || !P) return;
    var list = P.events().filter(function (e) { return e.handout; });
    if (!list.length) return;
    box.innerHTML = list.map(function (e) {
      var when = e.start ? shortDate(e.start, e.end) + (e.time || "") : (e.label || P.monthLabel(e.month));
      // 名前：長いときは短い名前（予定の「短い名前」）
      var title = e.title.length <= 12 ? e.title : (e.short || e.title);
      var note = e.sub || (e.tbd ? "日程未定" : "");
      // 「練習問題897問」のように数＋問で終わる名前は、「897問」の途中で改行しない
      var titleHTML = esc(title).replace(/(\d+問)$/, '<span class="ho-nw">$1</span>');
      // 情報Ⅰ 共通テスト模試（大きな目標）には TARGET!! の印
      var badge = e.type === "marks" ? '<span class="ho-ev__badge">TARGET!!</span>' : "";
      return '<li class="ho-ev' + (e.important ? " is-important" : "") + '">' + badge +
        '<p class="ho-ev__date">' + esc(when) + "</p>" +
        '<p class="ho-ev__title">' + titleHTML + "</p>" +
        (note ? '<p class="ho-ev__note">' + esc(note) + "</p>" : "") +
        "</li>";
    }).join("");
    // 幅：重要な予定（実力考査・共通テスト模試）を広く。6つ以上は文字を少し小さく
    box.style.gridTemplateColumns = list.map(function (e) { return e.important ? "minmax(0, 1.4fr)" : "minmax(0, 1fr)"; }).join(" ");
    box.classList.toggle("is-many", list.length > 5);
  }

  // 毎週の予定（BATTLEランキング公開日など、定期イベントで「配付資料に載せる」もの）は、予定の下に1行で
  function renderWeekly() {
    var el = $("[data-plan-weekly]");
    var P = window.TDX_PLAN;
    if (!el || !P) return;
    var list = P.recurring().filter(function (r) { return r.handout; });
    if (!list.length) { el.hidden = true; return; }
    el.innerHTML = list.map(function (r) {
      return '<span class="ho-weekly__item"><span class="ho-weekly__tag">' + esc(P.weeklyText(r)) + "</span><b>" + esc(r.title) + "</b>" + esc(r.memo || "") + "</span>";
    }).join("");
  }

  // 1枚に収まっていないとき（予定が多すぎる など）は、画面にだけ注意を出す（印刷はされません）
  function checkFit() {
    var sheet = $(".sheet"), foot = $(".ho-foot");
    if (!sheet || !foot) return;
    var zoom = parseFloat(getComputedStyle(sheet).zoom) || 1;
    var pad = parseFloat(getComputedStyle(sheet).paddingBottom) * zoom;
    var over = foot.getBoundingClientRect().bottom > sheet.getBoundingClientRect().bottom - pad + 1;
    var note = $("[data-fit-warn]");
    if (over && !note) {
      note = document.createElement("p");
      note.className = "ho-fit-warn no-print";
      note.setAttribute("data-fit-warn", "");
      note.setAttribute("role", "alert");
      note.textContent = "内容が多く、A4・1枚に収まっていません。日程の管理で「配付資料に載せる」予定を減らすか、文字を短くしてください。";
      var bar = $(".ho-toolbar");
      if (bar) bar.appendChild(note);
    } else if (!over && note) {
      note.parentNode.removeChild(note);
    }
  }

  /* -----------------------------------------------------------
   * 2. URL の表示
   * ----------------------------------------------------------- */
  function applyLinks() {
    $$("[data-link-text]").forEach(function (el) {
      var url = LINKS[el.getAttribute("data-link-text")];
      if (url) el.textContent = url;
    });
    var siteUrl = SITE.url || "";
    if (!siteUrl) return; // 未設定のあいだは、URLの行を出さない（QRコードの欄は「準備中」）
    $$("[data-site-url]").forEach(function (el) { el.textContent = siteUrl; });
    $$("[data-site-url-line]").forEach(function (el) { el.hidden = false; });
  }

  /* -----------------------------------------------------------
   * 3. 印刷
   * ----------------------------------------------------------- */
  function whenFontsReady(fn) {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { setTimeout(fn, 300); });
    } else {
      setTimeout(fn, 800);
    }
  }
  function setupPrint() {
    $$("[data-print]").forEach(function (btn) {
      btn.addEventListener("click", function () { window.print(); });
    });
    if (/[?&]print=1\b/.test(location.search)) whenFontsReady(function () { window.print(); });
  }

  // 画面がせまいときは、用紙を画面の幅に合わせて縮小（印刷には影響しません）
  function fitSheet() {
    if (document.documentElement.classList.contains("is-embed")) return;
    var sheet = $(".sheet");
    if (!sheet) return;
    var A4 = 794; // 210mm を画面のピクセルにした幅
    var room = document.documentElement.clientWidth - 24;
    sheet.style.setProperty("--fit", room < A4 ? (room / A4).toFixed(3) : "1");
  }

  function init() {
    applyPlan();
    renderEvents();
    renderWeekly();
    applyLinks();
    setupPrint();
    fitSheet();
    window.addEventListener("resize", fitSheet);
    if (!document.documentElement.classList.contains("is-embed")) whenFontsReady(checkFit);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
