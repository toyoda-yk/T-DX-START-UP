/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  teacher.js
 * 教員メニュー（pages/teacher.html）の動き
 * -------------------------------------------------------------
 * 1. かんたんなパスワード画面
 *    ・パスワードは js/config.js の teacher.passcode
 *    ・正しく入れると、このタブの中だけ「開いた」印を残します（タブを閉じると自動でロック）
 *    ※ 誤操作を防ぐための簡易ロックで、本格的な認証ではありません（静的なサイトなので、パスワードはだれでも見られます）。
 *      個人情報・機密情報は置かないでください。教員用 管理ツール（teacher-tool.html）も同じ印を使います。
 * 2. 教員用進行表（js/config.js の presentation.digest から作成。日付は js/schedule-data.js）
 * 3. 配付資料（PDFのダウンロードボタン・プレビュー）
 * 4. GitHub の更新先へのリンク（ページを開くだけ）
 * ※ 日程の管理（SCHEDULE MANAGEMENT）は js/schedule-admin.js
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var T = C.teacher || {};
  var P = C.presentation || {};
  var PLAN = C.plan || {};   // js/plan.js が js/schedule-data.js から作る（学年集会の日など）
  var BASE = window.SITE_BASE || "";
  var KEY = "tdx-startup-teacher";
  var memoryOpen = false; // sessionStorage が使えないときの予備

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  /* -----------------------------------------------------------
   * 日付・時間の表示
   * ----------------------------------------------------------- */
  var WEEK = "日月火水木金土";
  function parseDate(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || ""));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function jpDate(s) {
    var d = parseDate(s);
    if (!d) return "";
    return d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日（" + WEEK.charAt(d.getDay()) + "）";
  }
  function jpTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    if (!m) return s + "秒";
    return m + "分" + (s ? s + "秒" : "");
  }
  function clock(sec) {
    return Math.floor(sec / 60) + ":" + ("0" + (sec % 60)).slice(-2);
  }

  /* -----------------------------------------------------------
   * 1. パスワード画面
   * ----------------------------------------------------------- */
  function isOpen() {
    try { return window.sessionStorage.getItem(KEY) === "1"; } catch (e) { return memoryOpen; }
  }
  function setOpen(open) {
    memoryOpen = open;
    try {
      if (open) window.sessionStorage.setItem(KEY, "1");
      else window.sessionStorage.removeItem(KEY);
    } catch (e) { /* 使えないときは memoryOpen だけで管理 */ }
  }

  function show(open) {
    var login = $('[data-view="login"]');
    var menu = $('[data-view="menu"]');
    if (login) login.hidden = open;
    if (menu) menu.hidden = !open;
    $$("[data-logout]").forEach(function (b) { b.hidden = !open; });
    document.documentElement.classList.toggle("is-teacher-open", open);
    if (open) loadPreview();
  }

  function setupLogin() {
    var form = $(".t-login__card");
    var input = $("#passcode");
    var err = $(".t-login__error");
    if (!form || !input) return;
    var pass = String(T.passcode == null ? "" : T.passcode);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var value = input.value.trim();
      if (pass && value === pass) {
        setOpen(true);
        input.value = "";
        if (err) err.textContent = "";
        show(true);
        window.scrollTo(0, 0);
        var head = $(".t-hero__title");
        if (head) head.focus({ preventScroll: true });
        return;
      }
      if (err) err.textContent = value ? "パスワードがちがいます。" : "パスワードを入力してください。";
      form.classList.remove("is-shake");
      void form.offsetWidth; // アニメーションをもう一度再生するため
      form.classList.add("is-shake");
      input.select();
    });
    input.addEventListener("input", function () { if (err) err.textContent = ""; });

    $$("[data-logout]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setOpen(false);
        show(false);
        window.scrollTo(0, 0);
        input.focus({ preventScroll: true });
      });
    });
  }

  /* -----------------------------------------------------------
   * 2. 教員用進行表
   * ----------------------------------------------------------- */
  // PART の帯の色が濃いときは、文字を白にする
  function isDark(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
    if (!m) return false;
    var n = parseInt(m[1], 16);
    var r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (r * 299 + g * 587 + b * 114) / 1000 < 150;
  }

  // タイトル・メモの {test:md} などを、日程データ（js/schedule-data.js）の値に置きかえる
  function fill(text) {
    var plan = window.TDX_PLAN;
    var t = plan ? plan.tpl(text || "") : null;
    return t == null ? String(text || "").replace(/\{[^}]*\}/g, "") : t;
  }

  function renderRunsheet() {
    var body = $("[data-runsheet]");
    var parts = (P.digest && P.digest.parts) || [];
    if (!body || !parts.length) return;

    var html = "";
    var no = 0;
    var total = 0;
    parts.forEach(function (part) {
      var list = (part.slides || []).map(function (s) { return typeof s === "string" ? { id: s } : (s || {}); });
      var partSec = list.reduce(function (sum, s) { return sum + (Number(s.sec) || 0); }, 0);
      var color = part.color || "#EEF1F8";
      html += '<tr class="t-part ' + (isDark(color) ? "t-part--dark" : "t-part--light") + '">' +
        '<th colspan="5" scope="colgroup" style="--part:' + esc(color) + '">' +
          '<span class="t-part__no">PART ' + esc(part.no) + "</span>" + esc(part.title) +
          '<span class="t-part__time">' + jpTime(partSec) + "</span>" +
        "</th></tr>";
      list.forEach(function (s) {
        no += 1;
        var sec = Number(s.sec) || 0;
        total += sec;
        html += "<tr>" +
          "<td>" + no + "</td>" +
          '<td><a href="presentation.html?mode=digest#' + no + '">' + esc(fill(s.title) || s.id) + "</a></td>" +
          "<td>" + jpTime(sec) + "</td>" +
          "<td>" + clock(total) + "</td>" +
          "<td>" + esc(fill(s.memo)) + "</td>" +
          "</tr>";
      });
    });
    body.innerHTML = html;

    var minutes = Math.max(1, Math.round(total / 60));
    $$("[data-digest-summary]").forEach(function (el) { el.textContent = "全" + no + "枚・約" + minutes + "分"; });
    var totalEl = $("[data-runsheet-total]");
    if (totalEl) totalEl.textContent = "全" + no + "枚／合計 " + jpTime(total) + "（目安）";

    var printBtn = $("[data-print-runsheet]");
    if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
  }

  /* -----------------------------------------------------------
   * 3. 配付資料
   * ----------------------------------------------------------- */
  function disableLink(a) {
    a.removeAttribute("href");
    a.removeAttribute("download");
    a.setAttribute("aria-disabled", "true");
    a.classList.add("is-disabled");
  }

  function setupPdf() {
    var a = $("[data-pdf]");
    var status = $("[data-pdf-status]");
    if (!a) return;
    var src = T.handoutPdf || "";
    var howTo = "「印刷プレビュー」を開いて、印刷画面で「PDFに保存」を選ぶと作れます。";
    if (!src) {
      disableLink(a);
      if (status) status.textContent = "PDFファイルは未設定です。" + howTo;
      return;
    }
    var url = /^(https?:|\/|\.\.\/)/.test(src) ? src : BASE + src;
    a.href = url;
    a.setAttribute("download", "今日やること_" + (PLAN.assemblyDate || "") + ".pdf");

    // サーバーから開いているときだけ、PDFがあるかを確かめる（自分のサイト内だけ。外部には通信しません）
    if (/^https?:$/.test(location.protocol) && window.fetch) {
      fetch(url, { method: "HEAD", cache: "no-store" })
        .then(function (res) { if (!res.ok) throw new Error(String(res.status)); })
        .catch(function () {
          disableLink(a);
          if (status) status.textContent = "PDFファイルが見つかりません（" + src + "）。" + howTo;
        });
    }
  }

  // 配付資料のプレビュー（ログイン後に読み込む）
  var previewLoaded = false;
  function loadPreview() {
    if (previewLoaded) return;
    var frame = $(".t-doc__thumb iframe[data-src]");
    if (!frame) return;
    frame.src = frame.getAttribute("data-src");
    previewLoaded = true;
  }

  /* -----------------------------------------------------------
   * 4. GitHub の更新先（SCHEDULE MANAGEMENT の schedule-data.js）
   *    ページを開くだけです（GitHub のトークン・パスワードは使いません。ログインは GitHub の画面で）。
   *    リポジトリは公開URL（site.url：https://〇〇.github.io/リポジトリ名/）から決めます（js/teacher-tool.js と同じ）。
   *    ※ BATTLE・EXAM の集計（個人のデータを読むもの）は、教員用 管理ツール（pages/teacher-tool.html）にあります。
   * ----------------------------------------------------------- */
  function setupGitHub() {
    var gh = C.github || {};
    var repo = String(gh.repo || "").replace(/\/+$/, "");
    if (!repo) {
      var m = /^https:\/\/([A-Za-z0-9-]+)\.github\.io\/([\w.-]+)\/?$/.exec(String((C.site || {}).url || ""));
      if (m) repo = "https://github.com/" + m[1] + "/" + m[2];
    }
    var branch = String(gh.branch || "main");
    if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo) || !/^[\w.\/-]+$/.test(branch)) return; // HTML に書いた予備のリンクのまま
    $$("[data-gh]").forEach(function (a) {
      var path = a.getAttribute("data-gh-path") || "";
      a.href = repo + "/" + (a.getAttribute("data-gh") === "upload" ? "upload" : "blob") + "/" + branch + (path ? "/" + path : "");
    });
  }

  /* ----------------------------------------------------------- */
  function applyDates() {
    $$("[data-plan-date]").forEach(function (el) {
      var text = jpDate(PLAN[el.getAttribute("data-plan-date")]);
      if (text) el.textContent = text;
    });
  }

  function init() {
    applyDates();
    renderRunsheet();
    setupPdf();
    setupGitHub();
    setupLogin();
    show(isOpen());
    if (!isOpen()) {
      var input = $("#passcode");
      // iPad ではキーボードが勝手に出ないよう、マウス・キーボードの端末だけ自動で入力欄を選ぶ
      if (input && window.matchMedia && window.matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
