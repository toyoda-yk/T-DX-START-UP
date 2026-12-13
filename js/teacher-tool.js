/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  teacher-tool.js
 * 教員用 管理ツール（pages/teacher-tool.html）の全体の動き
 * -------------------------------------------------------------
 * 1. 簡易ロック（TEACHER MENU と同じパスワード・同じ印。このタブの中だけ）とログアウト
 *    ※ 誤操作を防ぐためのもので、本格的な認証ではありません（パスワードは js/config.js の teacher.passcode）。
 * 2. 個人のデータ・模試の成績の破棄
 *    ページを離れる・タブを閉じる・再読み込み（pagehide）、ログアウトのときに、
 *    読み込んだCSVの中身・4けたの番号・未提出者の一覧・模試の分析履歴（メモリと画面）を消します。
 *    このタブから開いた印刷プレビュー（PDF 02・03）も閉じます。
 *    （BATTLE の CSV は、クラスごとの合計を数えた時点で個人の行を手放しています：js/battle-admin.js）
 * 3. どこで開いているかの表示
 * 4. GitHub の更新先へのリンク（js/config.js の github。トークン・パスワードは使いません）
 * 5. POSTING PDF の選択
 *      PDF 01〜03 → teacher-print.html を新しいタブで開く
 *        teacher-print.html?doc=training|result|levelup&mode=color|mono(&source=draft|published)(&delivery=配信のid&qmode=grade|class)
 *        PDF 02・03 の集計は、URL・この端末には入れず、開いたタブから「準備できた」の合図が来たら、
 *        このタブから直接（同じサイトのページだけに）渡します（掲示用に非表示をすませた、クラスごと・学年全体の集計だけ）。
 *      PDF 04 未提出者一覧（教員用）→ EXAM MANAGEMENT の STEP 03 のプレビューへ
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var T = C.teacher || {};
  var X = window.TDX_EXAM;
  var B = window.TDX_BATTLE;
  var A = window.TDX_EXAM_ADMIN;
  var printWins = []; // このタブから開いた印刷プレビュー（集計を渡す相手）
  var KEY = "tdx-startup-teacher"; // TEACHER MENU（js/teacher.js）と同じ印（"1" だけ。個人のデータは入れません）
  var memoryOpen = false;

  function $(s, root) { return (root || document).querySelector(s); }
  function $$(s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  /* -----------------------------------------------------------
   * 1. 簡易ロック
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
    document.documentElement.classList.toggle("is-locked", !open);
    var login = $("[data-tt-login]"), app = $("[data-tt-app]");
    if (login) login.hidden = open;
    if (app) app.hidden = !open;
    $$("[data-tt-logout]").forEach(function (b) { b.hidden = !open; });
  }
  function setupLogin() {
    var form = $("[data-tt-login-form]");
    var input = $("#tt-passcode");
    var err = $("[data-tt-login-error]");
    var pass = String(T.passcode == null ? "" : T.passcode);
    if (form && input) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var value = input.value.trim();
        input.value = "";
        if (pass && value === pass) {
          setOpen(true);
          if (err) err.textContent = "";
          show(true);
          window.scrollTo(0, 0);
          var head = $(".t-hero__title");
          if (head) head.focus({ preventScroll: true });
          return;
        }
        if (err) err.textContent = value ? "パスワードがちがいます。" : "パスワードを入力してください。";
        form.classList.remove("is-shake");
        void form.offsetWidth;
        form.classList.add("is-shake");
        input.focus();
      });
      input.addEventListener("input", function () { if (err) err.textContent = ""; });
    }
    $$("[data-tt-logout]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (A && A.isDirty && A.isDirty() && !window.confirm("保存していない分析履歴（共通テスト模試の集計）があります。ログアウトすると消えます。よろしいですか？\n（残すときは「キャンセル」→ EXAM MANAGEMENT の STEP 05「分析履歴を保存」）")) return;
        wipe();
        setOpen(false);
        show(false);
        window.scrollTo(0, 0);
        toast("ログアウトしました。読み込んだCSVの内容・未提出者の一覧・分析履歴は消去しました。");
        if (input) input.focus({ preventScroll: true });
      });
    });
  }
  function toast(text) {
    var el = $(".toast");
    if (!el) return;
    el.textContent = text;
    el.classList.add("is-show");
    setTimeout(function () { el.classList.remove("is-show"); }, 3200);
  }

  /* -----------------------------------------------------------
   * 2. 個人のデータの破棄
   * ----------------------------------------------------------- */
  function wipe() {
    // EXAM MANAGEMENT：読み込んだCSV（出席番号・得点・解答）・4けたの番号・未提出者の一覧・スナップショット・分析履歴
    try { if (A && A.wipe) A.wipe(); } catch (e) { /* 続けて画面を消す */ }
    // 印刷用の部分・プレビュー
    $$("[data-ex-print-area], [data-ex-pv-paper], [data-ex-unsub], [data-ex-check], [data-ex-compare]").forEach(function (el) { el.innerHTML = ""; });
    // 読み込みの記録（ファイル名）・選んだファイル・コメントの入力欄
    $$("[data-ba-log], [data-ex-log]").forEach(function (el) { el.innerHTML = ""; el.hidden = true; });
    $$('input[type="file"]').forEach(function (inp) { try { inp.value = ""; } catch (e) { /* 何もしない */ } });
    $$("[data-lc-comment]").forEach(function (ta) { ta.value = ""; });
    // このタブから開いた印刷プレビュー（PDF 02・03 の集計を表示しているタブ）を閉じる
    printWins.forEach(function (w) {
      try { if (!w.closed) { w.postMessage({ type: "tdx-print-wipe" }, "/"); w.close(); } } catch (e) { /* 何もしない */ }
    });
    printWins = [];
  }
  // ページを離れる・タブを閉じる・再読み込み（戻るボタン用の保存より前に消す）
  window.addEventListener("pagehide", wipe);
  // 「戻る」で表示されたとき：ロックの状態を確かめ直す（データはすでに消えています）
  window.addEventListener("pageshow", function (e) { if (e.persisted) { wipe(); show(isOpen()); } });

  /* -----------------------------------------------------------
   * 3. どこで開いているか
   * ----------------------------------------------------------- */
  function setupWhere() {
    var where = $("[data-lc-where]");
    if (!where) return;
    if (location.protocol === "file:") {
      where.textContent = "このPCのファイルとして開いています。集計の下書きは、公開サイトで開いたときとは別の場所に保存されます。ふだんは TEACHER MENU（公開サイト）から開いてください。";
      where.classList.add("is-warn");
    } else {
      where.textContent = "開いている場所：" + location.host + "　読み込んだデータは、このタブの中にしかありません（サーバーには届きません）。";
    }
  }

  /* -----------------------------------------------------------
   * 4. GitHub の更新先（ページを開くだけ。トークン・パスワードは使いません）
   *    リポジトリは公開URL（js/config.js の site.url：https://〇〇.github.io/リポジトリ名/）から決めます。
   *    別のリポジトリにするときだけ、config.js に github: { repo: "https://github.com/…", branch: "main" } を書きます。
   * ----------------------------------------------------------- */
  function githubRepo() {
    var gh = C.github || {};
    var repo = String(gh.repo || "").replace(/\/+$/, "");
    if (!repo) {
      var m = /^https:\/\/([A-Za-z0-9-]+)\.github\.io\/([\w.-]+)\/?$/.exec(String((C.site || {}).url || ""));
      if (m) repo = "https://github.com/" + m[1] + "/" + m[2];
    }
    return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo) ? repo : "";
  }
  function setupGitHub() {
    var repo = githubRepo();
    var branch = String((C.github || {}).branch || "main");
    if (!repo || !/^[\w.\/-]+$/.test(branch)) return; // HTML に書いた予備のリンクのまま
    $$("[data-gh]").forEach(function (a) {
      var path = a.getAttribute("data-gh-path") || "";
      a.href = repo + "/" + (a.getAttribute("data-gh") === "upload" ? "upload" : "blob") + "/" + branch + (path ? "/" + path : "");
    });
  }

  /* -----------------------------------------------------------
   * 5. POSTING PDF
   * ----------------------------------------------------------- */
  function setupPosting() {
    var box = $("[data-lc-post]");
    if (!box || !B || !X) return;
    function q(s) { return box.querySelector(s); }
    function doc() { var r = box.querySelector('input[name="lc-doc"]:checked'); return r ? r.value : "training"; }
    function src() { return q("[data-lc-src]").value; }
    function hint(text, ng) {
      var el = q("[data-lc-hint]");
      if (!el) return;
      el.textContent = text || "";
      el.classList.toggle("is-ng", !!ng);
    }
    // PDF 01 で使うデータ（AIドリルのクラスごとの集計だけ）
    function battleData(s) {
      if (s === "draft") {
        var st = B.readDraft();
        if (st) return B.buildPublic(st);
      }
      return B.published;
    }
    function entries() { return A && A.entries ? A.entries() : []; }
    function refresh() {
      var s = src(), d = doc();
      var bt = battleData(s);
      var list = entries();
      var hasHist = !!(A && A.hasHistory && A.hasHistory());
      // PDF 02 の回（分析履歴から）
      var sel = q("[data-lc-delivery]"), cur = sel.value;
      sel.innerHTML = list.length ? list.map(function (e) {
        return '<option value="' + esc(e.delivery) + '">' + esc((X.noLabel(e.no) || "") + "配信　" + (e.examName || "") + "（" + e.asOf + " 時点）") + "</option>";
      }).join("") : '<option value="">分析履歴に記録がありません</option>';
      sel.value = list.some(function (e) { return e.delivery === cur; }) ? cur : (list.length ? list[list.length - 1].delivery : "");
      sel.disabled = !list.length;
      // 先生からのコメント（入力中の欄は書きかえない）
      var cur2 = list.filter(function (e) { return e.delivery === sel.value; })[0];
      var tr = q('[data-lc-comment="result"]'), tl = q('[data-lc-comment="levelup"]');
      if (document.activeElement !== tr) tr.value = cur2 ? cur2.comment || "" : "";
      tr.disabled = !cur2;
      if (document.activeElement !== tl) tl.value = hasHist && A.levelupComment ? A.levelupComment() || "" : "";
      tl.disabled = !list.length;
      // 選んだPDFに関係する欄だけを出す
      $$("[data-lc-only]", box).forEach(function (el) { el.hidden = el.getAttribute("data-lc-only").split(" ").indexOf(d) < 0; });
      var noHist = hasHist ? "分析履歴に記録がありません（EXAM MANAGEMENT の STEP 04 で追加）" : "分析履歴がありません（EXAM MANAGEMENT で読み込む・追加する）";
      var state = {
        training: bt.current ? ["集計あり：" + B.slash(bt.current.date) + " 集計" + (bt.previous ? "（前回 " + B.slash(bt.previous.date) + " と比較）" : "（前回との比較なし）"), true] : ["集計がありません（BATTLE MANAGEMENT で集計してから）", false],
        result: list.length ? ["分析履歴：" + list.length + "回分", true] : [noHist, false],
        levelup: list.length >= 2 ? ["分析履歴：" + list.length + "回分の推移", true] : list.length === 1 ? ["分析履歴が1回分だけです（推移の線は2回目から。1回分でも作れます）", true] : [noHist, false],
        unsub: A && A.hasCSV && A.hasCSV() ? ["模試のCSVを読み込み済み（STEP 03 でプレビュー・PDF保存）", true] : ["模試のCSVを読み込んでいません（EXAM MANAGEMENT の STEP 02）", false]
      };
      Object.keys(state).forEach(function (k) {
        var el = box.querySelector('[data-lc-state="' + k + '"]');
        if (!el) return;
        el.textContent = state[k][0];
        el.classList.toggle("is-ng", !state[k][1]);
      });
      var btn = q("[data-lc-open]");
      btn.disabled = !state[d][1];
      btn.textContent = d === "unsub" ? "未提出者一覧のプレビューへ（EXAM MANAGEMENT の STEP 03）" : "印刷プレビューを開く（新しいタブ）";
      hint(d === "unsub" ? "PDF 04 は教員用です。掲示・配付・公開はしないでください。" : "", false);
    }
    function open() {
      var d = doc();
      if (d === "unsub") {
        if (!(A && A.openUnsubPreview && A.openUnsubPreview())) hint("模試のCSVを読み込んでから開いてください（EXAM MANAGEMENT の STEP 02）。", true);
        return;
      }
      var query = "doc=" + d + "&mode=" + encodeURIComponent(q("[data-lc-mode]").value);
      if (d === "training") query += "&source=" + encodeURIComponent(src());
      if (d === "result") query += "&delivery=" + encodeURIComponent(q("[data-lc-delivery]").value);
      if (d === "levelup") query += "&qmode=" + encodeURIComponent(q("[data-lc-qmode]").value);
      // PDF 02・03 は、開いたタブに集計を渡すため、opener（このタブ）とのつながりを残して開く（同じサイトのページだけ）
      var w = d === "training" ? window.open("teacher-print.html?" + query, "_blank", "noopener") : window.open("teacher-print.html?" + query, "_blank");
      if (d !== "training") {
        if (w) { printWins = printWins.filter(function (x) { return !x.closed; }); printWins.push(w); }
        else hint("新しいタブを開けませんでした。ブラウザのポップアップの設定を確認してください。", true);
      }
    }
    // 開いているプレビューに、最新の集計（掲示用に非表示をすませたもの）を送る
    function examPayload() { return { type: "tdx-print-data", exam: A && A.postingData ? A.postingData() : null }; }
    function pushAll() {
      printWins = printWins.filter(function (w) { return !w.closed; });
      printWins.forEach(function (w) { try { w.postMessage(examPayload(), "/"); } catch (e) { /* 何もしない */ } });
    }
    // 印刷プレビューのタブからの「準備できた」の合図（同じサイトで、このタブから開いたタブだけに返す）
    window.addEventListener("message", function (e) {
      if (e.origin !== location.origin) return;
      var m = e.data;
      if (!m || m.type !== "tdx-print-ready") return;
      if (printWins.indexOf(e.source) < 0) return;
      try { e.source.postMessage(examPayload(), "/"); } catch (err) { /* 何もしない */ }
    });
    // 先生からのコメント → 分析履歴に入れる（開いているプレビューにも反映）
    var timer = 0;
    box.addEventListener("input", function (e) {
      var ta = e.target.closest ? e.target.closest("[data-lc-comment]") : null;
      if (!ta || !A) return;
      if (ta.getAttribute("data-lc-comment") === "result") A.setComment(q("[data-lc-delivery]").value, ta.value);
      else A.setLevelupComment(ta.value);
      clearTimeout(timer);
      timer = setTimeout(pushAll, 400);
    });
    box.addEventListener("change", function (e) { if (!(e.target.closest && e.target.closest("[data-lc-comment]"))) refresh(); });
    q("[data-lc-open]").addEventListener("click", open);
    window.addEventListener("storage", refresh);
    document.addEventListener("tdx:classes", refresh);
    document.addEventListener("tdx:exam-history", function () { refresh(); pushAll(); });
    box.addEventListener("focusin", function (e) { if (!(e.target.closest && e.target.closest("[data-lc-comment]"))) refresh(); });
    refresh();
  }

  function init() {
    setupLogin();
    show(isOpen());
    setupWhere();
    setupGitHub();
    setupPosting();
    if (!isOpen()) {
      var input = $("#tt-passcode");
      if (input && window.matchMedia && window.matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
