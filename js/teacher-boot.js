/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  teacher-boot.js
 * 教員用 管理ツール（pages/teacher-tool.html）と掲示用PDF（pages/teacher-print.html）で、いちばん最初に読むファイル
 * -------------------------------------------------------------
 * この2つのページは、安全のため「ページの中に直接書いたスクリプトは動かさない」設定（CSP）にしています。
 * ほかのページでは <script> に直接書いている次の設定を、このファイルに分けて書いています。
 *   ・JavaScript が動くことの印（class="js"）
 *   ・pages/ の中のページなので、サイトのトップは1つ上（window.SITE_BASE = "../"）
 *   ・掲示用PDF の白黒（?mode=mono）
 *   ・簡易ロック：TEACHER MENU でパスワードを入れた印（このタブの中だけ）がなければ、ツールを隠す（js/teacher-tool.js）
 * ============================================================= */
(function () {
  "use strict";
  var html = document.documentElement;
  html.classList.add("js");
  window.SITE_BASE = "../";
  if (/[?&]mode=mono\b/.test(location.search)) html.classList.add("is-mono");
  var open = false;
  try { open = window.sessionStorage.getItem("tdx-startup-teacher") === "1"; } catch (e) { open = false; }
  html.classList.toggle("is-locked", !open);
})();
