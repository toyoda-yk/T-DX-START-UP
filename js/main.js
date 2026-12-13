/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  main.js
 * -------------------------------------------------------------
 * 1. 設定値（年度・期間など）の反映
 * 2. メニューの描画（config.js の menu から）
 *    data-render="gnav"    … ヘッダーのナビ（iPad横・PC）
 *    data-render="cards"   … トップページのメニューカード
 *    data-render="overlay" … スマホ・iPad縦の MENU（先頭に TOP）
 *    data-render="crumb"   … パンくずリスト（TOP ▶ 今のページ）
 *    data-render="footnav" … フッターのメニュー（先頭に TOP）
 *    今のページは <body data-page="guide"> などで判定し、メニューを強調表示します。
 * 3. INFOバー
 * 4. 画像の差し替え（仮デザイン ⇔ 本番画像）
 * 5. 動き（メニュー開閉・準備中のお知らせ・PAGE TOPボタン・出現アニメ）
 * 6. HELP!!（困ったときの質問方法：config.js の help）
 *    <div data-render="help" data-help="full"></div> … くわしいパネル（HELP!! のページ）
 *    <div data-render="help" data-help="mini"></div> … 短い案内（HELP!! のページへリンク）
 * 7. iPad のホーム画面に追加する方法（config.js の homescreen）
 *    <div data-render="homescreen"></div> … 手順（START UP GUIDE・HELP!!）
 * 内容の変更は js/config.js で行います。このファイルは基本的に触らなくてOKです。
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // config.js の画像パスは「サイトの一番上のフォルダ」から書く決まり。
  // pages/ の中のページでは window.SITE_BASE = "../" を先に設定しておくと、自動で直します。
  var BASE = window.SITE_BASE || "";
  function assetURL(src) {
    src = String(src || "");
    return /^(https?:|data:|\/|\.\.\/)/.test(src) ? src : BASE + src;
  }

  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  /* -----------------------------------------------------------
   * 仮アイコン（SVG）… 画像が用意できたら config.js の icon で差し替え
   * ----------------------------------------------------------- */
  var N = "#14298D"; // 濃紺フチ
  var ICONS = {
    // START UP GUIDE：ロケット
    guide:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M40 74Q50 99 60 74Z" fill="#FF9A1F" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M35 56L18 74L36 72Z M65 56L82 74L64 72Z" fill="#EE3445" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M50 8C70 22 74 50 66 74H34C26 50 30 22 50 8Z" fill="#fff" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<circle cx="50" cy="40" r="10" fill="#5ED6F5" stroke="' + N + '" stroke-width="5"/>' +
      '<path d="M41 16Q50 10 59 16" fill="none" stroke="#EE3445" stroke-width="6" stroke-linecap="round"/>' +
      "</svg>",
    // PRESENTATION：スライド
    presentation:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M36 66L27 90M64 66L73 90M50 66V86" stroke="' + N + '" stroke-width="6" stroke-linecap="round"/>' +
      '<rect x="14" y="18" width="72" height="50" rx="7" fill="#fff" stroke="' + N + '" stroke-width="5"/>' +
      '<rect x="9" y="11" width="82" height="11" rx="5.5" fill="#EE3445" stroke="' + N + '" stroke-width="5"/>' +
      '<rect x="26" y="44" width="11" height="14" rx="2" fill="#2F95F2"/>' +
      '<rect x="44" y="36" width="11" height="22" rx="2" fill="#FFC229"/>' +
      '<rect x="62" y="28" width="11" height="30" rx="2" fill="#EE3445"/>' +
      "</svg>",
    // SCHEDULE：カレンダー
    schedule:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<rect x="13" y="20" width="74" height="68" rx="11" fill="#fff" stroke="' + N + '" stroke-width="5"/>' +
      '<path d="M13 42V31Q13 20 24 20H76Q87 20 87 31V42Z" fill="#5ED6F5" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<rect x="29" y="10" width="9" height="20" rx="4.5" fill="#fff" stroke="' + N + '" stroke-width="5"/>' +
      '<rect x="62" y="10" width="9" height="20" rx="4.5" fill="#fff" stroke="' + N + '" stroke-width="5"/>' +
      '<g fill="' + N + '"><circle cx="30" cy="56" r="4"/><circle cx="70" cy="56" r="4"/><circle cx="30" cy="73" r="4"/><circle cx="50" cy="73" r="4"/></g>' +
      '<path d="M57 50L60 59L69 59L62 64L65 73L57 67L49 73L52 64L45 59L54 59Z" transform="translate(-7 -2)" fill="#FFE53B" stroke="' + N + '" stroke-width="3.5" stroke-linejoin="round"/>' +
      "</svg>",
    // LET'S STUDY!：ノートPC
    study:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<rect x="19" y="18" width="62" height="44" rx="7" fill="#fff" stroke="' + N + '" stroke-width="5"/>' +
      '<path d="M39 31L31 40L39 49M61 31L69 40L61 49M54 29L46 51" fill="none" stroke="#2F95F2" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M8 68H92L85 82H15Z" fill="#5ED6F5" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<rect x="40" y="68" width="20" height="5" rx="2.5" fill="' + N + '"/>' +
      "</svg>",
    // BATTLE：トロフィー
    battle:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M30 26H18C18 42 25 49 34 49M70 26H82C82 42 75 49 66 49" fill="none" stroke="' + N + '" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M29 16H71V40C71 55 61 63 50 63C39 63 29 55 29 40Z" fill="#FFE53B" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<rect x="43" y="62" width="14" height="13" fill="#FFC229" stroke="' + N + '" stroke-width="5"/>' +
      '<rect x="28" y="74" width="44" height="14" rx="5" fill="#EE3445" stroke="' + N + '" stroke-width="5"/>' +
      '<path d="M50 25L53 33L61 33L55 38L57 46L50 41L43 46L45 38L39 33L47 33Z" fill="#fff" stroke="' + N + '" stroke-width="3" stroke-linejoin="round"/>' +
      "</svg>",
    // STEP1：虫めがね
    find:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M62 62L84 84" stroke="' + N + '" stroke-width="16" stroke-linecap="round"/>' +
      '<path d="M62 62L84 84" stroke="#EE3445" stroke-width="7" stroke-linecap="round"/>' +
      '<circle cx="42" cy="42" r="26" fill="#BDEFFC" stroke="' + N + '" stroke-width="6"/>' +
      '<path d="M28 36Q32 26 42 24" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>' +
      '<text x="42" y="54" font-family="Titan One, Arial Rounded MT Bold, sans-serif" font-size="32" text-anchor="middle" fill="' + N + '">?</text>' +
      "</svg>",
    // STEP2：電球
    learn:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M50 4V12M18 16L24 22M82 16L76 22M8 46H16M84 46H92" stroke="' + N + '" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M50 18C33 18 23 31 23 45C23 56 30 62 35 68V74H65V68C70 62 77 56 77 45C77 31 67 18 50 18Z" fill="#FFE53B" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M36 40Q38 30 48 28" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>' +
      '<rect x="35" y="74" width="30" height="9" rx="4" fill="#BDEFFC" stroke="' + N + '" stroke-width="5"/>' +
      '<rect x="40" y="83" width="20" height="9" rx="4" fill="#BDEFFC" stroke="' + N + '" stroke-width="5"/>' +
      "</svg>",
    // STEP3：チェック
    check:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="38" fill="#4CCF6A" stroke="' + N + '" stroke-width="6"/>' +
      '<path d="M30 51L44 65L71 37" fill="none" stroke="' + N + '" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M30 51L44 65L71 37" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>' +
      "</svg>",
    // HELP!!：吹き出し＋＠
    help:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M18 22H82Q90 22 90 30V62Q90 70 82 70H46L28 86V70H18Q10 70 10 62V30Q10 22 18 22Z" fill="#fff" stroke="' + N + '" stroke-width="6" stroke-linejoin="round"/>' +
      '<text x="50" y="58" font-family="Titan One, Arial Rounded MT Bold, sans-serif" font-size="34" text-anchor="middle" fill="#6264A7">@</text>' +
      "</svg>",
    // TOP（トップページ）：おうち
    top:
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M22 46V84Q22 88 26 88H74Q78 88 78 84V46" fill="#fff" stroke="' + N + '" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M10 52L50 16L90 52" fill="none" stroke="' + N + '" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M10 52L50 16L90 52" fill="none" stroke="#EE3445" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="40" y="58" width="20" height="30" rx="4" fill="#FFE53B" stroke="' + N + '" stroke-width="5"/>' +
      "</svg>",
  };

  /* -----------------------------------------------------------
   * 仮キャラクター（SVG）… 画像が用意できたら config.js の images で差し替え
   * ----------------------------------------------------------- */
  // 星形（キラキラ目）の座標
  function starPoints(cx, cy, r) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 5 * i - Math.PI / 2;
      var rr = i % 2 ? r * 0.45 : r;
      pts.push((cx + rr * Math.cos(a)).toFixed(1) + "," + (cy + rr * Math.sin(a)).toFixed(1));
    }
    return pts.join(" ");
  }
  function mascotSVG(opt) {
    var body = opt.body, dark = opt.dark, phones = opt.phones;
    var eyeL = '<ellipse cx="98" cy="122" rx="11" ry="15" fill="' + N + '"/><circle cx="102" cy="115" r="4.5" fill="#fff"/>';
    var eyeR = opt.wink
      ? '<path d="M131 124Q142 112 153 124" fill="none" stroke="' + N + '" stroke-width="7" stroke-linecap="round"/>'
      : '<ellipse cx="142" cy="122" rx="11" ry="15" fill="' + N + '"/><circle cx="146" cy="115" r="4.5" fill="#fff"/>';
    var mouth =
      '<path d="M104 146Q120 172 136 146Z" fill="' + N + '" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M112 158Q120 152 128 158Q124 165 120 165Q116 165 112 158Z" fill="#FF6E7B"/>';
    var extra = "";
    if (opt.eyes === "star") {
      // キラキラ目（スライド「楽しみです！」など）
      eyeL = '<polygon points="' + starPoints(98, 122, 17) + '" fill="#FFE53B" stroke="' + N + '" stroke-width="4" stroke-linejoin="round"/>';
      eyeR = '<polygon points="' + starPoints(142, 122, 17) + '" fill="#FFE53B" stroke="' + N + '" stroke-width="4" stroke-linejoin="round"/>';
    } else if (opt.eyes === "dizzy") {
      // ✕の目＋なみなみの口＋汗（スライド「1日897問」など）
      eyeL = '<path d="M88 112L108 132M108 112L88 132" stroke="' + N + '" stroke-width="7" stroke-linecap="round"/>';
      eyeR = '<path d="M132 112L152 132M152 112L132 132" stroke="' + N + '" stroke-width="7" stroke-linecap="round"/>';
      mouth = '<path d="M100 156Q106 146 112 156T124 156T136 156T148 156" fill="none" stroke="' + N + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>';
      extra = '<path d="M214 44Q228 70 214 80Q200 70 214 44Z" fill="#5ED6F5" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>';
    }
    return (
      '<svg class="mascot-svg' + (opt.flip ? " is-flip" : "") + '" viewBox="0 0 240 300" aria-hidden="true">' +
      '<ellipse cx="120" cy="286" rx="74" ry="11" fill="rgba(20,41,141,.16)"/>' +
      // 足
      '<ellipse cx="90" cy="262" rx="24" ry="15" fill="' + dark + '" stroke="' + N + '" stroke-width="6"/>' +
      '<ellipse cx="150" cy="262" rx="24" ry="15" fill="' + dark + '" stroke="' + N + '" stroke-width="6"/>' +
      // 腕（左：手をふる／右：下げる）
      '<path d="M50 178Q30 160 22 132" fill="none" stroke="' + N + '" stroke-width="18" stroke-linecap="round"/>' +
      '<path d="M50 178Q30 160 22 132" fill="none" stroke="' + body + '" stroke-width="8" stroke-linecap="round"/>' +
      '<circle cx="21" cy="124" r="14" fill="#fff" stroke="' + N + '" stroke-width="6"/>' +
      '<path d="M190 182Q210 196 216 216" fill="none" stroke="' + N + '" stroke-width="18" stroke-linecap="round"/>' +
      '<path d="M190 182Q210 196 216 216" fill="none" stroke="' + body + '" stroke-width="8" stroke-linecap="round"/>' +
      '<circle cx="217" cy="222" r="14" fill="#fff" stroke="' + N + '" stroke-width="6"/>' +
      // アンテナ
      '<path d="M120 66L146 26" stroke="' + N + '" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M146 6L152 20L167 21L155 30L159 45L146 37L133 45L137 30L125 21L140 20Z" fill="#FFE53B" stroke="' + N + '" stroke-width="5" stroke-linejoin="round"/>' +
      // ヘッドホンのバンド
      '<path d="M40 128C40 44 200 44 200 128" fill="none" stroke="' + N + '" stroke-width="20" stroke-linecap="round"/>' +
      '<path d="M40 128C40 44 200 44 200 128" fill="none" stroke="' + phones + '" stroke-width="9" stroke-linecap="round"/>' +
      // 本体（モニター）
      '<rect x="44" y="66" width="152" height="176" rx="38" fill="' + body + '" stroke="' + N + '" stroke-width="7"/>' +
      '<path d="M62 96Q64 80 82 80" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="7" stroke-linecap="round"/>' +
      '<rect x="62" y="86" width="116" height="104" rx="24" fill="#fff" stroke="' + N + '" stroke-width="6"/>' +
      // 顔
      eyeL +
      eyeR +
      '<ellipse cx="80" cy="148" rx="10" ry="6" fill="#FF86A8" opacity=".85"/>' +
      '<ellipse cx="160" cy="148" rx="10" ry="6" fill="#FF86A8" opacity=".85"/>' +
      mouth +
      extra +
      // ボタン
      '<circle cx="96" cy="214" r="8" fill="#FFE53B" stroke="' + N + '" stroke-width="4"/>' +
      '<circle cx="120" cy="214" r="8" fill="#4CCF6A" stroke="' + N + '" stroke-width="4"/>' +
      '<circle cx="144" cy="214" r="8" fill="#EE3445" stroke="' + N + '" stroke-width="4"/>' +
      // イヤーパッド
      '<rect x="22" y="104" width="34" height="62" rx="15" fill="' + phones + '" stroke="' + N + '" stroke-width="6"/>' +
      '<rect x="184" y="104" width="34" height="62" rx="15" fill="' + phones + '" stroke="' + N + '" stroke-width="6"/>' +
      "</svg>"
    );
  }
  var PLACEHOLDERS = {
    mascotA: function () { return mascotSVG({ body: "#2F95F2", dark: "#1E6FD0", phones: "#FFE53B" }); },
    mascotB: function () { return mascotSVG({ body: "#FF6E7B", dark: "#E04556", phones: "#5ED6F5", wink: true, flip: true }); },
    // 学年集会スライド用の表情
    mascotHappy: function () { return mascotSVG({ body: "#2F95F2", dark: "#1E6FD0", phones: "#FFE53B", eyes: "star" }); },
    mascotDizzy: function () { return mascotSVG({ body: "#FF6E7B", dark: "#E04556", phones: "#5ED6F5", eyes: "dizzy", flip: true }); },
  };

  /* -----------------------------------------------------------
   * 1. 設定値の反映
   * ----------------------------------------------------------- */
  function formatYM(ym) {
    var p = String(ym || "").split("-");
    return p.length === 2 ? p[0] + "." + p[1] : String(ym || "");
  }
  function applyConfigText() {
    var site = C.site || {};
    var term = C.term || {};
    var values = {
      siteName: site.name,
      subtitle: site.subtitle,
      owner: site.owner,
      target: C.target,
      schoolYear: C.schoolYear ? C.schoolYear + "年度" : "",
      term: term.start && term.end ? formatYM(term.start) + " → " + formatYM(term.end) : "",
      copyrightYear: String(new Date().getFullYear()),
      helpMention: (C.help || {}).mention ? "＠" + C.help.mention : "",
      helpName: (C.help || {}).mention,
      helpWhere: (C.help || {}).where,
      helpTeam: (C.help || {}).team,
      helpChannel: (C.help || {}).channel,
      helpCheer: (C.help || {}).cheer,
      helpExample: (C.help || {}).example,
      siteUrl: site.url,
      homeName: site.homeName,
      // 共通テスト模試の案内（模試の結果はサイトに公開せず、各クラスに掲示する）
      examVolume: ((C.exam || {}).messages || {}).volume,
      examResult: ((C.exam || {}).messages || {}).result,
      examPosted: ((C.exam || {}).messages || {}).posted,
    };
    $$("[data-config]").forEach(function (el) {
      var v = values[el.getAttribute("data-config")];
      if (v) el.textContent = v;
    });
  }

  /* -----------------------------------------------------------
   * 2. メニューの描画
   * ----------------------------------------------------------- */
  // config.js のリンクは「サイトの一番上のフォルダ」から書く決まり。pages/ の中のページでは自動で直します。
  //   "pages/schedule.html"  → pages/ の中では ../pages/schedule.html
  //   "#menu"                → トップページのページ内リンク（pages/ の中では ../index.html#menu）
  function resolveHref(href) {
    href = String(href || "");
    if (/^(https?:|mailto:|\/)/.test(href)) return href;
    if (href.charAt(0) === "#") return BASE ? BASE + "index.html" + href : href;
    return BASE + href;
  }
  // トップページ（パンくず・スマホ用メニュー・フッターの先頭に出す）
  var TOP_ITEM = { id: "top", title: "TOP", sub: "トップページ", href: "index.html", status: "open", color: "red" };
  // 今のページ（<body data-page="…">）
  function pageId() { return document.body.getAttribute("data-page") || ""; }
  function isCurrent(item) { return !!item.id && item.id === pageId(); }

  // 準備中（soon）でも href があれば、準備中のページへのリンクにします
  function linkAttrs(item) {
    if (!item.href) return null;
    var attrs = ' href="' + esc(item.status === "external" ? item.href : resolveHref(item.href)) + '"';
    if (item.status === "external") attrs += ' target="_blank" rel="noopener"';
    if (isCurrent(item)) attrs += ' aria-current="page"';
    return attrs;
  }
  // リンクなら <a>、リンク先のない準備中なら <button>（押すと「準備中」のお知らせ）を返す
  function wrap(item, className, inner) {
    var attrs = linkAttrs(item);
    var current = isCurrent(item) ? " is-current" : "";
    var common = ' class="' + className + current + ' c-' + esc(item.color || "yellow") + '" data-id="' + esc(item.id) + '" data-status="' + esc(item.status) + '"';
    if (attrs) return "<a" + common + attrs + ">" + inner + "</a>";
    return '<button type="button"' + common + ' data-soon="' + esc(item.title) + '">' + inner + "</button>";
  }
  function iconHTML(item) {
    if (item.icon) return '<img src="' + esc(assetURL(item.icon)) + '" alt="" loading="lazy">';
    return ICONS[item.id] || ICONS.guide;
  }
  function statusLabel(item) {
    if (item.status === "soon") return '<span class="go go--soon">準備中' + (item.href ? '<i class="go__arrow" aria-hidden="true"></i>' : "") + "</span>";
    if (item.status === "external") return '<span class="go">OPEN<i class="go__ext" aria-hidden="true"></i></span>';
    return '<span class="go">GO!<i class="go__arrow" aria-hidden="true"></i></span>';
  }
  function stickerHTML(item) {
    // <br> のあとの半角スペースは、1行で表示するとき（トップの横画面）の区切り
    if (item.status === "soon") return '<span class="menu-card__sticker">COMING<br> SOON</span>';
    if (item.status === "external") return '<span class="menu-card__sticker menu-card__sticker--ext">外部サイト</span>';
    if (item.sticker) return '<span class="menu-card__sticker menu-card__sticker--pick">' + esc(item.sticker).replace(/\n/g, "<br>") + "</span>";
    return "";
  }
  function srNote(item) {
    return (item.status === "soon" ? '<span class="visually-hidden">（準備中）</span>' : "") +
      (item.status === "external" ? '<span class="visually-hidden">（外部サイト）</span>' : "") +
      (isCurrent(item) ? '<span class="visually-hidden">（今のページ）</span>' : "");
  }

  function renderMenus() {
    var menu = C.menu || [];

    // ヘッダーナビ（iPad横・PC）
    var gnav = $('[data-render="gnav"]');
    if (gnav) {
      gnav.innerHTML = menu.map(function (item) {
        return "<li>" + wrap(item, "gnav__item",
          '<span class="gnav__dot" aria-hidden="true"></span><span class="gnav__label">' + esc(item.title) + "</span>" + srNote(item)
        ) + "</li>";
      }).join("");
    }

    // トップページのメニューカード
    var cards = $('[data-render="cards"]');
    if (cards) {
      cards.innerHTML = menu.map(function (item, i) {
        var no = ("0" + (i + 1)).slice(-2);
        var inner =
          '<span class="menu-card__frame">' +
            '<span class="menu-card__no">No.' + no + "</span>" + stickerHTML(item) +
            '<span class="menu-card__icon">' + iconHTML(item) + "</span>" +
            '<span class="menu-card__plate">' +
              '<span class="menu-card__title"><span class="pop-text pop-text--card">' + esc(item.title) + "</span></span>" +
              '<span class="menu-card__sub">' + esc(item.sub) + "</span>" +
              '<span class="menu-card__desc">' + esc(item.desc) + "</span>" +
              statusLabel(item) +
            "</span>" +
          "</span>" + srNote(item);
        return wrap(item, "menu-card reveal", inner);
      }).join("");
    }

    // スマホ・iPad縦の MENU（先頭に TOP）
    var overlay = $('[data-render="overlay"]');
    if (overlay) {
      overlay.innerHTML = [TOP_ITEM].concat(menu).map(function (item) {
        return "<li>" + wrap(item, "ov-item" + (item === TOP_ITEM ? " ov-item--top" : ""),
          '<span class="ov-item__icon">' + iconHTML(item) + "</span>" +
          '<span class="ov-item__text"><span class="ov-item__title">' + esc(item.title) + '</span><span class="ov-item__sub">' + esc(item.sub) + "</span></span>" +
          (isCurrent(item) ? '<span class="ov-item__badge ov-item__badge--here">いまここ</span>' : "") +
          (item.status === "soon" ? '<span class="ov-item__badge">準備中</span>' : "") +
          (item.status === "external" ? '<span class="ov-item__badge ov-item__badge--ext">外部</span>' : "") +
          srNote(item)
        ) + "</li>";
      }).join("");
    }

    // パンくずリスト（TOP ▶ 今のページ）
    //   メニューの下のページ（例：BATTLE ▶ TRAINING BATTLE）は <nav data-subpage="TRAINING BATTLE" data-subpage-sub="…"> で
    //   TOP ▶ BATTLE（メニューのページへのリンク）▶ TRAINING BATTLE と表示します
    var crumb = $('[data-render="crumb"]');
    if (crumb) {
      var here = menu.filter(isCurrent)[0];
      var hereTitle = here ? here.title : crumb.getAttribute("data-title") || document.title;
      var hereSub = here ? here.sub : crumb.getAttribute("data-sub") || "";
      var subTitle = crumb.getAttribute("data-subpage");
      var parentHTML = "";
      if (subTitle && here) {
        parentHTML = '<li class="crumb__item"><a class="crumb__top crumb__parent" href="' + esc(resolveHref(here.href)) + '">' + esc(here.title) +
          '<span class="visually-hidden">（' + esc(here.title) + "のページへもどる）</span></a></li>";
        hereTitle = subTitle;
        hereSub = crumb.getAttribute("data-subpage-sub") || "";
      }
      crumb.innerHTML =
        '<ol class="crumb__list">' +
          '<li class="crumb__item"><a class="crumb__top" href="' + esc(resolveHref(TOP_ITEM.href)) + '">' +
            '<span class="crumb__icon">' + ICONS.top + "</span>TOP<span class=\"visually-hidden\">（トップページへもどる）</span></a></li>" +
          parentHTML +
          '<li class="crumb__item crumb__item--here c-' + esc(here ? here.color || "yellow" : "yellow") + '">' +
            '<span class="crumb__here" aria-current="page"><b>' + esc(hereTitle) + "</b>" + (hereSub ? "<small>" + esc(hereSub) + "</small>" : "") + "</span></li>" +
        "</ol>";
    }

    // フッターのメニュー（先頭に TOP）
    var footnav = $('[data-render="footnav"]');
    if (footnav) {
      footnav.innerHTML = [TOP_ITEM].concat(menu).map(function (item) {
        return "<li>" + wrap(item, "fnav__item",
          '<span class="fnav__dot" aria-hidden="true"></span>' + esc(item.title) + srNote(item)
        ) + "</li>";
      }).join("");
    }

    // 学習ステップのアイコン
    $$("[data-icon]").forEach(function (el) {
      var key = el.getAttribute("data-icon");
      if (ICONS[key]) el.innerHTML = ICONS[key];
    });
  }

  // ページの中の「○○のページへ」カード：<a data-menu="schedule"> に config.js の menu の
  // リンク先・色・アイコン・名前を入れます（名前は data-menu-title / data-menu-sub の中、アイコンは data-menu-icon の中）
  function renderMenuLinks() {
    var menu = C.menu || [];
    $$("a[data-menu]").forEach(function (a) {
      var item = menu.filter(function (m) { return m.id === a.getAttribute("data-menu"); })[0];
      if (!item) return;
      // 「schedule.html#pace」のようにページ内の場所まで書いてあるときは、その場所（#pace）を残す
      var hash = String(a.getAttribute("href") || "").split("#")[1];
      if (item.href && item.status !== "external") a.setAttribute("href", resolveHref(item.href) + (hash ? "#" + hash : ""));
      a.classList.add("c-" + (item.color || "yellow"));
      var icon = $("[data-menu-icon]", a);
      if (icon) icon.innerHTML = iconHTML(item);
      var t = $("[data-menu-title]", a);
      if (t) t.textContent = item.title;
      var s = $("[data-menu-sub]", a);
      if (s) s.textContent = item.sub;
    });
  }

  // 外部サイトのリンク先（config.js の presentation.links）：data-link="drillLogin" など
  // data-link-text="lessonLogin" などは、その要素の文字を URL に置きかえる（ログイン先の表示）
  // "site" は START UPサイトの正式URL（config.js の site.url）
  function linkTable() {
    var src = (C.presentation || {}).links || {}, out = {};
    Object.keys(src).forEach(function (k) { out[k] = src[k]; });
    if ((C.site || {}).url) out.site = C.site.url;
    return out;
  }
  function applyLinks() {
    var links = linkTable();
    $$("a[data-link]").forEach(function (a) {
      var url = links[a.getAttribute("data-link")];
      if (url) a.href = url;
    });
    $$("[data-link-text]").forEach(function (el) {
      var url = links[el.getAttribute("data-link-text")];
      if (url) el.textContent = url;
    });
  }

  /* -----------------------------------------------------------
   * 6. HELP!!（困ったときの質問方法）
   *   Teams のチームのURLは載せません（架空のURLは作らない）。
   * ----------------------------------------------------------- */
  var HELP_ICON = ICONS.help;
  function renderHelp() {
    var h = C.help || {};
    if (!h.mention) return;
    var title = esc(h.title || "困ったときはTeamsで質問しよう！").replace("Teams", '<span class="help-teams">Teams</span>');
    var who = esc(h.mention);
    var team = esc(h.team || "情報Ⅰ");
    var channel = esc(h.channel || "");
    var cheer = esc(h.cheer || "一人で悩まず、積極的に質問しよう！！");
    $$('[data-render="help"]').forEach(function (box) {
      if (box.getAttribute("data-help") === "mini") {
        // 短い案内：HELP!! のページへ
        var href = box.hasAttribute("data-help-href") ? box.getAttribute("data-help-href") : resolveHref("pages/help.html");
        box.innerHTML =
          '<a class="help-mini" href="' + esc(href) + '">' +
            '<span class="help-mini__icon">' + HELP_ICON + "</span>" +
            '<span class="help-mini__text"><span class="help-mini__badge">HELP!!</span>' +
              "<b>困ったときはTeamsで質問！</b>" +
              '<span class="help-mini__rule">「' + team + "」の「" + channel + "」に、必ず <em>＠" + who + "</em> を付けて書き込もう</span>" +
            "</span>" +
            '<span class="help-mini__go">質問のしかた</span>' +
          "</a>";
        return;
      }
      box.innerHTML =
        '<div class="help-panel">' +
          '<div class="help-panel__head">' +
            '<p class="help-panel__badge">HELP!!</p>' +
            '<h2 class="help-panel__title" id="help-title">' + title + "</h2>" +
          "</div>" +
          '<div class="help-panel__body">' +
            '<div class="help-panel__text">' +
              '<p class="help-panel__lead">学習を進める中で分からないことや困ったことがあれば、Teamsの<b>「' + team + "」</b>チーム内の<b>「" + channel + "」</b>チャネルに書き込んでください。</p>" +
              '<p class="help-panel__rule"><span class="help-panel__at" aria-hidden="true">@</span><span>必ず<b>＠（メンション機能）</b>で' + who + "を選択してください！</span></p>" +
              '<ol class="help-steps">' +
                '<li><span class="help-steps__no">1</span><span>Teamsの<b>「' + team + "」</b>チームで<b>「" + channel + "」</b>チャネルを開く</span></li>" +
                '<li><span class="help-steps__no">2</span><span>「＠」を入力して<b>' + who + "</b>を選ぶ</span></li>" +
                '<li><span class="help-steps__no">3</span><span>質問内容を書いて<b>送信</b></span></li>' +
              "</ol>" +
            "</div>" +
            '<figure class="help-post">' +
              '<figcaption class="help-post__cap">投稿例</figcaption>' +
              '<div class="help-post__card">' +
                '<p class="help-post__who"><span class="help-post__avatar" aria-hidden="true">あ</span>あなた</p>' +
                '<p class="help-post__body"><span class="help-post__mention">@' + who + "</span><br>" + esc(h.example || "") + "</p>" +
                '<p class="help-post__send" aria-hidden="true">送信 ➤</p>' +
              "</div>" +
              '<p class="help-post__note">' + cheer + "<br><small>学習内容のことも、操作方法のことも。情報Ⅰの質問・連絡・お知らせは、このチームにまとめます。</small></p>" +
            "</figure>" +
          "</div>" +
        "</div>";
    });
  }

  /* -----------------------------------------------------------
   * 7. iPad のホーム画面に追加する方法（config.js の homescreen）
   *   手順の絵は、このサイトで描いた簡単な図です（実際の画面の写真ではありません）。
   *   手順の文の <b>…</b> だけは太字として使えます（ほかのタグは文字として表示）。
   * ----------------------------------------------------------- */
  var HS_ICONS = {
    safari: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="#fff" stroke="currentColor" stroke-width="3.5"/><path d="M6 24h36M24 6c-6 5-8 11-8 18s2 13 8 18M24 6c6 5 8 11 8 18s-2 13-8 18" fill="none" stroke="currentColor" stroke-width="3"/></svg>',
    share: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 19h-5v23h24V19h-5" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"/><path d="M24 31V5M16 13l8-8 8 8" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    add: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="7" width="34" height="34" rx="8" fill="#fff" stroke="currentColor" stroke-width="3.5"/><path d="M24 15v18M15 24h18" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>',
  };
  function hsText(t) {
    return esc(t).replace(/&lt;(\/?)b&gt;/g, "<$1b>");
  }
  // URL を「https://○○.github.io/」と「T-DX-START-UP/」の2つに分けて、途中（- の位置など）で折り返さないようにする
  function urlHTML(url) {
    var m = String(url).match(/^(https?:\/\/[^\/]+\/)(.*)$/);
    if (!m) return '<span class="nw">' + esc(url) + "</span>";
    return '<span class="nw">' + esc(m[1]) + "</span><wbr>" + (m[2] ? '<span class="nw">' + esc(m[2]) + "</span>" : "");
  }
  function renderHomescreen() {
    var h = C.homescreen || {};
    var steps = h.steps || [];
    if (!steps.length) return;
    var site = C.site || {};
    var iconSrc = assetURL("assets/icons/apple-touch-icon.png");
    var name = esc(site.homeName || "情報Ⅰ START UP");
    $$('[data-render="homescreen"]').forEach(function (box) {
      var items = steps.map(function (s, i) {
        var pic;
        if (s.icon === "ok") pic = '<span class="hs-step__btn" aria-hidden="true">追加</span>';
        else if (s.icon === "app") pic = '<img class="hs-step__app" src="' + esc(iconSrc) + '" alt="" width="48" height="48">';
        else pic = HS_ICONS[s.icon] || "";
        return '<li class="hs-step"><span class="hs-step__no">' + (i + 1) + "</span>" +
          '<span class="hs-step__pic">' + pic + "</span>" +
          '<span class="hs-step__text">' + hsText(s.text) + "</span></li>";
      }).join("");
      box.innerHTML =
        '<div class="hs-panel">' +
          '<div class="hs-panel__head">' +
            '<p class="hs-panel__badge">HOME</p>' +
            '<h2 class="hs-panel__title" id="hs-title">' + esc(h.title || "iPadのホーム画面に追加しよう！") + "</h2>" +
          "</div>" +
          (h.lead ? '<p class="hs-panel__lead">' + esc(h.lead) + "</p>" : "") +
          '<div class="hs-panel__body">' +
            '<ol class="hs-steps">' + items + "</ol>" +
            '<figure class="hs-result">' +
              '<figcaption class="hs-result__cap">ホーム画面のアイコン</figcaption>' +
              '<img class="hs-result__icon" src="' + esc(iconSrc) + '" alt="情報Ⅰ START UP のアイコン" width="120" height="120">' +
              '<p class="hs-result__name">' + name + "</p>" +
              (site.url ? '<p class="hs-result__url">サイトのURL<br>' + urlHTML(site.url) + "</p>" : "") +
            "</figure>" +
          "</div>" +
          (h.note ? '<p class="hs-panel__note">※ ' + esc(h.note) + "</p>" : "") +
        "</div>";
    });
  }

  /* -----------------------------------------------------------
   * 3. INFOバー
   * ----------------------------------------------------------- */
  // 日程データ（js/schedule-data.js）から作る自動のお知らせ
  //   1. 近づいている重要な予定（共通テスト模試の配信・受験期限、AIドリルの期限、情報Ⅰ実力考査・共通テスト模試）… いちばん前に出す
  //   2. カウントダウン「NEXT STAGE!! 修了式まで残り○日！！」… countdown.topFrom の日から修了式の日まで（重要な予定のあと）
  //   日付は日本時間の「今日」で計算します（plan.js）
  function autoNews() {
    var P = window.TDX_PLAN;
    var out = { hot: [], cd: [] };
    if (!P) return out;
    var today = P.today();
    var md = function (s) { return P.fmtDate(s, "mdw"); };
    var list = [];
    P.events().forEach(function (e) {
      if (!e.start) return;
      var s = e.start, en = P.endOf(e);
      var before = P.daysBetween(today, s) - 1;   // 始まるまでの日数（当日 0）
      var left = P.daysBetween(today, en) - 1;    // 終わりの日までの日数（当日 0）
      var t = "";
      if (e.type === "mock") {
        if (before > 0 && before <= 14) t = e.title + "は " + md(s) + " 配信、" + md(en) + " まで！";
        else if (before <= 0 && left > 0) t = e.title + " 受験期間中！ 受験期限は " + md(en) + "（あと" + left + "日）";
        else if (left === 0) t = "今日が " + e.title + " の受験期限！";
      } else if (e.type === "drill") {
        if (before > 0 && before <= 14) t = e.title + "まで あと" + before + "日（" + md(s) + "）";
        else if (before === 0) t = "今日が " + e.title + "！";
      } else if (e.type === "test" || e.type === "marks" || e.important) {
        if (before > 0 && before <= 21) t = e.title + "は " + P.when(e) + "！ あと" + before + "日";
        else if (before <= 0 && left >= 0) t = "今日は " + e.title + "！";
      }
      if (t) list.push({ d: before > 0 ? s : en, t: t });
    });
    list.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    out.hot = list.map(function (x) { return x.t; });

    var cd = P.countdown();
    if (cd.target && cd.topFrom && today >= cd.topFrom && today <= cd.target) {
      var n = P.daysLeft(today, cd.target);
      var name = cd.event ? cd.event.title : "";
      out.cd.push(n > 0
        ? cd.title + " " + (cd.sub ? cd.sub + "　" : "") + name + "まで 残り" + n + "日！！"
        : cd.title + " 今日は" + name + "！ 4月からは受験生としてスタート！");
    }
    // 3. 毎週の定期イベント（BATTLE ランキング公開日）… ふつうのお知らせと同じ扱い。「公開予定日」として案内
    out.weekly = [];
    P.recurring().forEach(function (r) {
      var next = P.nextOccurrence(r.id, today);
      if (!next) return;
      out.weekly.push(P.weeklyText(r) + "は " + r.title + "！ " + (next === today ? "今日が公開予定日" : "次の公開予定日は " + md(next)));
    });
    return out;
  }
  function renderTicker() {
    var track = $('[data-render="ticker"]');
    if (!track) return;
    var auto = autoNews();
    var items = auto.hot.map(function (t) { return { t: t, c: "ticker__item ticker__item--hot" }; })
      .concat(auto.cd.map(function (t) { return { t: t, c: "ticker__item ticker__item--cd" }; }))
      .concat((C.news || []).map(function (t) { return { t: t, c: "ticker__item" }; }))
      .concat((auto.weekly || []).map(function (t) { return { t: t, c: "ticker__item" }; }));
    if (!items.length) return;
    var one = items.map(function (x) { return '<span class="' + x.c + '">' + esc(x.t) + "</span>"; }).join("");
    // 1セットが短いとすき間ができるので、2回分を1セットにして、それを2つ並べる
    var set = '<span class="ticker__set">' + one + one + "</span>";
    track.innerHTML = set + set.replace('class="ticker__set"', 'class="ticker__set" aria-hidden="true"');
    // お知らせが増えても速くなりすぎないように、流れる時間をのばす（5件で40秒がめやす）
    if (items.length > 5) track.style.animationDuration = Math.round(items.length * 8) + "s";
  }

  /* -----------------------------------------------------------
   * 4. 画像の差し替え
   * ----------------------------------------------------------- */
  function applyAssets() {
    var images = C.images || {};
    $$("[data-asset]").forEach(function (slot) {
      var key = slot.getAttribute("data-asset");
      var src = images[key];
      if (src) {
        var alt = slot.getAttribute("data-alt") || "";
        slot.innerHTML = '<img src="' + esc(assetURL(src)) + '" alt="' + esc(alt) + '" decoding="async">';
        slot.classList.add("is-custom");
      } else {
        var ph = slot.getAttribute("data-placeholder");
        if (ph && PLACEHOLDERS[ph]) slot.innerHTML = PLACEHOLDERS[ph]();
      }
    });
    if (images.heroBackground) {
      var hero = $(".hero");
      if (hero) {
        hero.style.setProperty("--hero-bg-image", 'url("' + assetURL(images.heroBackground).replace(/"/g, "%22") + '")');
        hero.classList.add("has-bg-image");
      }
    }
  }

  /* -----------------------------------------------------------
   * 仮ロゴの「情報Ⅰ」：A案 / B案の切り替え
   *   config.js の logoVariant が基本。URL に ?logo=A / ?logo=B があればそちらを優先。
   *   B案で images.titleLogoJoho が設定されていれば、ブロックの代わりに画像を表示。
   * ----------------------------------------------------------- */
  var SVG_NS = "http://www.w3.org/2000/svg";
  function applyLogoVariant() {
    var variant = String(C.logoVariant || "A").toUpperCase();
    var m = window.location.search.match(/[?&]logo=([ab])\b/i);
    if (m) variant = m[1].toUpperCase();
    if (variant !== "B") variant = "A";
    // ロゴ全体が画像に差し替え済みなら .title-logo は無い（何もしない）
    $$(".title-logo").forEach(function (svg) { applyLogoVariantTo(svg, variant); });
  }
  function applyLogoVariantTo(svg, variant) {
    svg.setAttribute("data-variant", variant);

    var src = (C.images || {}).titleLogoJoho;
    var groupB = $(".title-logo__joho--b", svg);
    if (variant === "B" && src && groupB) {
      var img = document.createElementNS(SVG_NS, "image");
      img.setAttribute("x", "170");
      img.setAttribute("y", "106");
      img.setAttribute("width", "660");
      img.setAttribute("height", "264");
      img.setAttribute("preserveAspectRatio", "xMidYMid meet");
      img.setAttribute("href", assetURL(src));
      img.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", assetURL(src));
      groupB.appendChild(img);
      groupB.classList.add("has-image");
    }
  }

  /* -----------------------------------------------------------
   * 縁取り文字（.pop-text）の準備：重ね用の文字を data-text にコピー
   * ----------------------------------------------------------- */
  function preparePopText() {
    $$(".pop-text").forEach(function (el) {
      el.setAttribute("data-text", el.textContent.replace(/\s+/g, " ").trim());
    });
  }

  /* -----------------------------------------------------------
   * 5. 動き
   * ----------------------------------------------------------- */
  // 準備中のお知らせ（トースト）
  var toastTimer;
  function showToast(message) {
    var toast = $(".toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("is-show"); }, 2600);
  }

  // スマホ用メニューの開閉
  function setupOverlay() {
    var btn = $(".menu-btn");
    var overlay = $("#menu-overlay");
    if (!btn || !overlay) return;
    var closeBtn = $(".menu-overlay__close", overlay);

    function open() {
      overlay.hidden = false;
      document.body.classList.add("is-menu-open");
      btn.setAttribute("aria-expanded", "true");
      requestAnimationFrame(function () {
        overlay.classList.add("is-open");
        var first = $(".ov-item", overlay);
        if (first) first.focus({ preventScroll: true });
      });
    }
    function close(returnFocus) {
      overlay.classList.remove("is-open");
      document.body.classList.remove("is-menu-open");
      btn.setAttribute("aria-expanded", "false");
      setTimeout(function () { overlay.hidden = true; }, 260);
      if (returnFocus) btn.focus({ preventScroll: true });
    }
    btn.addEventListener("click", open);
    closeBtn.addEventListener("click", function () { close(true); });
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close(true);
      // ページ内リンクを押したら閉じる
      var a = e.target.closest("a.ov-item");
      if (a && a.getAttribute("href").charAt(0) === "#") close(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !overlay.hidden) close(true);
    });
  }

  // 「準備中」ボタン
  function setupSoonButtons() {
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-soon]");
      if (!b) return;
      b.classList.remove("is-shake");
      void b.offsetWidth; // アニメーションをもう一度再生するため
      b.classList.add("is-shake");
      showToast(b.getAttribute("data-soon") + " は じゅんび中！ おたのしみに♪");
    });
  }

  // TOPへ戻るボタン
  function setupToTop() {
    var btn = $(".to-top");
    if (!btn) return;
    var ticking = false;
    function update() {
      btn.classList.toggle("is-show", window.scrollY > 500);
      ticking = false;
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  // スクロールで出現
  function setupReveal() {
    var items = $$(".reveal");
    items.forEach(function (el, i) { el.style.setProperty("--d", (i % 5) * 0.08 + "s"); });
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ----------------------------------------------------------- */
  function init() {
    applyConfigText();
    renderMenus();
    renderMenuLinks();
    renderTicker();
    renderHelp();
    renderHomescreen();
    applyLinks();
    applyAssets();
    applyLogoVariant();
    preparePopText();
    setupOverlay();
    setupSoonButtons();
    setupToTop();
    setupReveal();
    document.documentElement.classList.add("is-ready");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
