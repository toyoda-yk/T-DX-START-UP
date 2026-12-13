/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  slides.js（学年集会スライドの動き）
 * -------------------------------------------------------------
 * 1. 画面サイズに合わせて 16:9 のスライドを拡大縮小
 * 2. 操作画面（スクリーンショット）の切り抜きと赤枠の位置
 * 3. ページ送り（キーボード ← → ／ タップ ／ スワイプ ／ ボタン）
 * 4. 段階表示（data-step）・間を取るスライド（data-hold）
 * 5. スライド一覧・全画面表示・URL（#番号）で直接ひらく
 * 0. 表示モード
 *    presentation.html              … 完全版（生徒用。data-only="digest" のスライドは出さない）
 *    presentation.html?mode=digest  … 学年集会ダイジェスト版（教員用）
 *                                     config.js の presentation.digest に並べたスライドだけを、その順番で表示
 *    &start=full を付けると「全画面でスタート」ボタンを最初に出します
 * スライドの中身は pages/presentation.html、リンク先は js/config.js にあります。
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var P = C.presentation || {};
  var W = 1920, H = 1080;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var deck = $(".deck");
  var canvas = $(".deck__canvas");
  if (!deck || !canvas) return;
  var MODE = /[?&]mode=digest\b/.test(location.search) ? "digest" : "full";
  var slides = selectSlides();
  var total = slides.length;
  var ui = $(".deck-ui");
  var live = $(".deck-live");
  var indexPanel = $(".deck-index");
  var cur = -1;
  var step = 0;
  var arrivedAt = 0;

  /* -----------------------------------------------------------
   * 0. 表示モード：表示するスライドを選ぶ
   *   スライドは複製せず、完全版と同じスライドを使い回します。
   * ----------------------------------------------------------- */
  function selectSlides() {
    var all = $$(".slide", canvas);
    function drop(s) {
      // タイトルロゴの元になるスライドは、ほかのスライドがロゴを使うので消さずに残す（表示はしない）
      if ($("[data-logo-source]", s)) {
        s.classList.add("is-excluded");
        s.setAttribute("aria-hidden", "true");
        s.inert = true;
        return;
      }
      s.parentNode.removeChild(s);
    }
    function fullList() {
      all.forEach(function (s) { if (s.getAttribute("data-only") === "digest") drop(s); });
      return $$(".slide:not(.is-excluded)", canvas);
    }
    if (MODE !== "digest") return fullList();

    var parts = (P.digest && P.digest.parts) || [];
    var byId = {};
    all.forEach(function (s) {
      var id = s.getAttribute("data-slide");
      if (id) byId[id] = s;
    });
    var picked = [];
    parts.forEach(function (part) {
      var first = true;
      (part.slides || []).forEach(function (item) {
        var id = typeof item === "string" ? item : (item && item.id);
        var s = byId[id];
        if (!s) {
          if (window.console) console.warn("ダイジェスト版：data-slide=\"" + id + "\" のスライドが見つかりません");
          return;
        }
        if (picked.indexOf(s) >= 0) return;
        // スライド一覧の PART 分けを、ダイジェスト版の構成に合わせる
        s.setAttribute("data-part", part.no || "");
        s.removeAttribute("data-part-title");
        s.removeAttribute("data-part-color");
        if (first) {
          s.setAttribute("data-part-title", part.title || "");
          if (part.color) s.setAttribute("data-part-color", part.color);
          first = false;
        }
        picked.push(s);
      });
    });
    // 設定が空・まちがっているときは、完全版を表示する
    if (!picked.length) {
      MODE = "full";
      return fullList();
    }
    all.forEach(function (s) { if (picked.indexOf(s) < 0) drop(s); });
    picked.forEach(function (s) { canvas.appendChild(s); }); // 設定の順番に並べかえ
    return picked;
  }

  /* -----------------------------------------------------------
   * 1. 拡大縮小
   * ----------------------------------------------------------- */
  function fit() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var portrait = vh > vw * 1.05;
    // スマホ横向きなど高さが低い画面：操作ボタンを右側に縦に並べるので、その幅をあける
    var short = !portrait && vh <= 500;
    deck.classList.toggle("is-portrait", portrait);
    deck.classList.toggle("is-short", short);
    var reserve = portrait ? 150 : 0;
    var side = short ? 72 : 0;
    var s = Math.min((vw - side) / W, (vh - reserve) / H);
    deck.style.setProperty("--s", String(Math.max(s, 0.05)));
  }

  /* -----------------------------------------------------------
   * 2. 操作画面と赤枠
   *   <figure class="shot" data-src="画像" data-space="幅 高さ" data-crop="x y 幅 高さ" data-fit="最大幅 最大高さ">
   *     <span class="hl" data-box="x y 幅 高さ" data-no="1" data-label="ここをタップ！"></span>
   *   座標はすべて data-space（画像の元の大きさ）の単位で書きます。
   * ----------------------------------------------------------- */
  function nums(str) {
    return String(str || "").trim().split(/[\s,]+/).map(Number);
  }
  function pct(v) { return (v * 100).toFixed(4) + "%"; }

  // このPCで開いているか（preview.bat の 127.0.0.1・localhost、または HTML ファイルを直接開いたとき）
  function isLocal() {
    return location.protocol === "file:" || /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
  }
  // showVendorScreens："local" … このPCで開いたときだけ表示（公開サイトでは表示しない）／true … いつも表示／false … 表示しない
  function vendorVisible() {
    var v = P.showVendorScreens;
    if (v === "local") return isLocal();
    return v !== false;
  }

  // 画像の代わりに「どの画面か」を文字で出す（赤枠の番号・ラベルは出さない）
  function withhold(fig, frame) {
    if (fig.classList.contains("is-withheld")) return;
    fig.classList.add("is-withheld");
    var img = frame.querySelector("img");
    if (img) img.removeAttribute("src");
    var note = document.createElement("p");
    note.className = "shot__withheld";
    note.innerHTML = '<span class="shot__withheld-tag">操作画面</span><b></b>' +
      "<small>実際の画面は、Life is Tech Lesson にログインして確認しよう</small>";
    note.querySelector("b").textContent = fig.getAttribute("data-alt") || "Life is Tech Lesson の画面";
    frame.appendChild(note);
  }

  function setupShots() {
    var showVendor = vendorVisible();
    var base = canvas.getAttribute("data-shot-base") || "";
    $$(".shot[data-src]", canvas).forEach(function (fig) {
      var space = nums(fig.getAttribute("data-space"));
      var crop = fig.hasAttribute("data-crop") ? nums(fig.getAttribute("data-crop")) : [0, 0, space[0], space[1]];
      var cx = crop[0], cy = crop[1], cw = crop[2], ch = crop[3];

      // 掲載を控える設定のときは、画像そのものを読み込まない
      var withheld = fig.getAttribute("data-vendor") !== null && !showVendor;
      var frame = document.createElement("div");
      frame.className = "shot__frame";
      frame.style.aspectRatio = cw + " / " + ch;
      var img = document.createElement("img");
      if (!withheld) img.src = base + fig.getAttribute("data-src");
      img.alt = fig.getAttribute("data-alt") || "";
      img.decoding = "async";
      img.draggable = false;
      img.style.width = pct(space[0] / cw);
      img.style.left = pct(-cx / cw);
      img.style.top = pct(-cy / ch);
      frame.appendChild(img);

      var marks = document.createElement("div");
      marks.className = "shot__marks";
      $$(".hl", fig).forEach(function (hl) {
        var b = nums(hl.getAttribute("data-box"));
        hl.style.left = pct((b[0] - cx) / cw);
        hl.style.top = pct((b[1] - cy) / ch);
        hl.style.width = pct(b[2] / cw);
        hl.style.height = pct(b[3] / ch);
        var no = hl.getAttribute("data-no");
        if (no) hl.insertAdjacentHTML("beforeend", '<span class="hl__no">' + no + "</span>");
        var label = hl.getAttribute("data-label");
        if (label) {
          var lb = document.createElement("span");
          lb.className = "hl__label";
          lb.textContent = label;
          hl.appendChild(lb);
        }
        marks.appendChild(hl);
      });
      fig.insertBefore(frame, fig.firstChild);
      frame.parentNode.insertBefore(marks, frame.nextSibling);

      // 大きさ：data-fit="最大幅 最大高さ" に収める
      var fitBox = nums(fig.getAttribute("data-fit"));
      if (fitBox.length === 2 && fitBox[0]) {
        var w = Math.min(fitBox[0], fitBox[1] * cw / ch);
        fig.style.width = Math.round(w) + "px";
      }

      if (withheld) {
        withhold(fig, frame);
      } else if (fig.getAttribute("data-vendor") !== null) {
        // 公開用フォルダ（_publish）には操作画面の画像を入れていないので、
        // このPCで _publish を確認するときなど、画像がないときも文字の案内に切りかえる
        img.addEventListener("error", function () {
          withhold(fig, frame);
          var s = fig.closest(".slide");
          var credit = s && s.querySelector(".slide-credit");
          if (credit && !$$(".shot[data-vendor]:not(.is-withheld)", s).length) credit.remove();
        });
      }
    });

    // 業者資料の画面を使っているスライドに出典を表示（画面を出さない設定のときは出さない）
    slides.forEach(function (s) {
      var vendor = $$(".shot[data-vendor]:not(.is-withheld)", s);
      if (!vendor.length) return;
      var edited = vendor.some(function (f) { return f.hasAttribute("data-edited"); });
      var credit = document.createElement("p");
      credit.className = "slide-credit";
      credit.textContent = (P.vendorCredit || "画面：Life is Tech ! Lesson（ライフイズテック株式会社）") +
        (edited ? "　※ 名前の部分は加工しています" : "");
      s.appendChild(credit);
    });
  }

  /* -----------------------------------------------------------
   * リンク先（config.js の presentation.links）
   * ----------------------------------------------------------- */
  function setupLinks() {
    // "site" は START UPサイトの正式URL（config.js の site.url）
    var links = {};
    Object.keys(P.links || {}).forEach(function (k) { links[k] = P.links[k]; });
    if ((C.site || {}).url) links.site = C.site.url;
    $$("[data-link]").forEach(function (a) {
      var url = links[a.getAttribute("data-link")];
      if (url) a.href = url;
      if (/^https?:/.test(a.getAttribute("href") || "")) {
        a.target = "_blank";
        a.rel = "noopener";
      }
    });
    $$("[data-link-text]").forEach(function (el) {
      var url = links[el.getAttribute("data-link-text")];
      if (!url) return;
      var text = url.replace(/^https?:\/\//, "");
      // 「ドメイン/」と「そのあと」で折り返す（- の位置で切れないように）
      var m = text.match(/^([^\/]+\/)(.+)$/);
      if (m && el.hasAttribute("data-link-wrap")) {
        el.textContent = "";
        [m[1], m[2]].forEach(function (part, i) {
          if (i) el.appendChild(document.createElement("wbr"));
          var s = document.createElement("span");
          s.className = "nw";
          s.textContent = part;
          el.appendChild(s);
        });
      } else {
        el.textContent = text;
      }
    });
  }

  /* -----------------------------------------------------------
   * タイトルロゴのコピー（最後のスライドなど）
   *   同じ id が2つにならないよう、コピー側の id は消します
   * ----------------------------------------------------------- */
  function cloneLogos() {
    var src = $("[data-logo-source]");
    if (!src) return;
    $$("[data-logo-clone]").forEach(function (slot) {
      var copy = src.cloneNode(true);
      copy.removeAttribute("data-logo-source");
      copy.removeAttribute("id");
      $$("[id]", copy).forEach(function (el) { el.removeAttribute("id"); });
      $$(".visually-hidden", copy).forEach(function (el) { el.parentNode.removeChild(el); });
      slot.innerHTML = copy.innerHTML;
      slot.setAttribute("aria-hidden", "true");
    });
  }

  /* -----------------------------------------------------------
   * 3・4. ページ送り
   * ----------------------------------------------------------- */
  function maxStep(s) {
    var m = 0;
    $$("[data-step]", s).forEach(function (el) { m = Math.max(m, Number(el.getAttribute("data-step")) || 0); });
    return m;
  }
  function applyStep(s, n) {
    $$("[data-step]", s).forEach(function (el) {
      el.classList.toggle("is-shown", (Number(el.getAttribute("data-step")) || 0) <= n);
    });
  }
  function titleOf(s) { return s.getAttribute("data-title") || ""; }

  function go(index, stepTo) {
    index = Math.max(0, Math.min(total - 1, index));
    var changed = index !== cur;
    if (changed && cur >= 0) {
      var old = slides[cur];
      old.classList.remove("is-active");
      old.setAttribute("aria-hidden", "true");
      old.inert = true;
    }
    cur = index;
    var s = slides[cur];
    var ms = maxStep(s);
    step = stepTo === "all" ? ms : Math.min(stepTo || 0, ms);
    applyStep(s, step);
    if (changed) {
      // アニメーションを最初から再生させる
      void s.offsetWidth;
      s.classList.add("is-active");
      s.removeAttribute("aria-hidden");
      s.inert = false;
      arrivedAt = Date.now();
      if (live) live.textContent = (cur + 1) + "枚目 / " + total + "枚：" + titleOf(s);
      try { history.replaceState(null, "", "#" + (cur + 1)); } catch (e) { /* file:// など */ }
    }
    updateUI();
  }

  function isHolding() {
    var s = slides[cur];
    var hold = Number(s.getAttribute("data-hold")) || 0;
    return hold && Date.now() - arrivedAt < hold;
  }

  function next() {
    var s = slides[cur];
    if (isHolding()) return;
    if (step < maxStep(s)) {
      step++;
      applyStep(s, step);
      updateUI();
      return;
    }
    if (cur < total - 1) go(cur + 1, 0);
  }
  function prev() {
    var s = slides[cur];
    if (step > 0) {
      step--;
      applyStep(s, step);
      updateUI();
      return;
    }
    if (cur > 0) go(cur - 1, "all");
  }

  /* -----------------------------------------------------------
   * 操作ボタン
   * ----------------------------------------------------------- */
  var countEl = $(".deck-ui__count");
  var bar = $(".deck-progress__bar");
  function updateUI() {
    if (countEl) countEl.innerHTML = "<b>" + (cur + 1) + "</b> / " + total;
    if (bar) bar.style.width = ((cur + 1) / total * 100) + "%";
    var p = $('[data-act="prev"]'), n = $('[data-act="next"]');
    if (p) p.disabled = cur === 0 && step === 0;
    if (n) n.disabled = cur === total - 1 && step >= maxStep(slides[cur]);
  }

  // マウスを動かさないと操作ボタンが消える（タッチ端末では薄く表示したまま）
  var idleTimer;
  var finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  function wake() {
    if (!ui) return;
    ui.classList.remove("is-idle");
    clearTimeout(idleTimer);
    if (finePointer) {
      idleTimer = setTimeout(function () {
        if (!indexOpen() && !ui.matches(":hover") && !ui.contains(document.activeElement)) ui.classList.add("is-idle");
      }, 2600);
    }
  }

  /* -----------------------------------------------------------
   * 5. 全画面表示
   * ----------------------------------------------------------- */
  var root = document.documentElement;
  var fsSupported = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function toggleFullscreen() {
    if (!fsSupported) return;
    if (fsElement()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      var req = root.requestFullscreen || root.webkitRequestFullscreen;
      var r = req.call(root);
      if (r && r.catch) r.catch(function () {});
    }
  }
  function onFsChange() {
    var on = !!fsElement();
    root.classList.toggle("is-fullscreen", on);
    var b = $('[data-act="full"]');
    if (b) {
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", on ? "全画面表示を終わる" : "全画面表示");
      b.title = on ? "全画面表示を終わる（F）" : "全画面表示（F）";
    }
    setTimeout(fit, 60);
  }

  /* -----------------------------------------------------------
   * スライド一覧
   * ----------------------------------------------------------- */
  function indexOpen() { return indexPanel && !indexPanel.hidden; }
  function buildIndex() {
    if (!indexPanel) return;
    var body = $(".deck-index__body", indexPanel);
    var parts = [];
    var curPart = null;
    slides.forEach(function (s, i) {
      var partNo = s.getAttribute("data-part") || "";
      if (!curPart || curPart.no !== partNo) {
        curPart = { no: partNo, title: "", color: "", items: [] };
        parts.push(curPart);
      }
      if (s.hasAttribute("data-part-title")) {
        curPart.title = s.getAttribute("data-part-title");
        curPart.color = s.getAttribute("data-part-color") || "";
      }
      curPart.items.push({ i: i, title: titleOf(s) });
    });
    var html = parts.map(function (p) {
      var label = p.no && p.no !== "00" ? "PART " + p.no : "OPENING";
      var name = p.title || (p.no === "00" ? "はじめに" : "");
      return '<section class="deck-index__part">' +
        '<h3 class="deck-index__part-title"><span class="deck-index__part-no"' + (p.color ? ' style="--c:' + p.color + '"' : "") + ">" + label + "</span>" + escapeHTML(name) + "</h3>" +
        '<div class="deck-index__list">' +
        p.items.map(function (it) {
          return '<button type="button" class="deck-index__item" data-index="' + it.i + '"><span class="deck-index__num">' + (it.i + 1) + "</span><span>" + escapeHTML(it.title) + "</span></button>";
        }).join("") +
        "</div></section>";
    }).join("");
    html += '<p class="deck-index__help">キーボード：<kbd>→</kbd> 次へ　<kbd>←</kbd> 前へ　<kbd>F</kbd> 全画面　<kbd>G</kbd> 一覧　<kbd>Esc</kbd> 一覧を閉じる<br>' +
      "iPad・スマホ：画面の右側をタップ（または左へスワイプ）で次へ、左側をタップ（または右へスワイプ）で前へ。</p>";
    body.innerHTML = html;
  }
  function escapeHTML(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  var lastFocus = null;
  function openIndex() {
    if (!indexPanel) return;
    lastFocus = document.activeElement;
    $$(".deck-index__item", indexPanel).forEach(function (b) {
      b.classList.toggle("is-current", Number(b.getAttribute("data-index")) === cur);
      if (Number(b.getAttribute("data-index")) === cur) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    indexPanel.hidden = false;
    deck.classList.add("is-index-open");
    requestAnimationFrame(function () {
      indexPanel.classList.add("is-open");
      var currentBtn = $(".deck-index__item.is-current", indexPanel);
      if (currentBtn) {
        currentBtn.focus({ preventScroll: true });
        currentBtn.scrollIntoView({ block: "center" });
      }
    });
  }
  function closeIndex() {
    if (!indexOpen()) return;
    indexPanel.classList.remove("is-open");
    deck.classList.remove("is-index-open");
    indexPanel.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  /* -----------------------------------------------------------
   * 入力（キーボード・タップ・スワイプ・ボタン）
   * ----------------------------------------------------------- */
  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (indexOpen()) {
      if (k === "Escape" || k === "g" || k === "G") { e.preventDefault(); closeIndex(); }
      return;
    }
    var onControl = e.target.closest && e.target.closest("a, button, input, textarea, select");
    if (k === "ArrowRight" || k === "PageDown" || k === "ArrowDown" || ((k === " " || k === "Enter") && !onControl)) {
      e.preventDefault(); next(); wake();
    } else if (k === "ArrowLeft" || k === "PageUp" || k === "ArrowUp" || (k === "Backspace" && !onControl)) {
      e.preventDefault(); prev(); wake();
    } else if (k === "Home") {
      e.preventDefault(); go(0, 0);
    } else if (k === "End") {
      e.preventDefault(); go(total - 1, "all");
    } else if (k === "f" || k === "F") {
      e.preventDefault(); toggleFullscreen();
    } else if (k === "g" || k === "G" || k === "o" || k === "O") {
      e.preventDefault(); openIndex();
    }
  }

  // 拡大（ピンチ）中はページ送りをしない
  function zoomed() { return window.visualViewport && window.visualViewport.scale > 1.05; }

  var down = null;
  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (!e.isPrimary) return;
    down = { x: e.clientX, y: e.clientY, t: Date.now(), type: e.pointerType };
  }
  function onPointerUp(e) {
    if (!down || !e.isPrimary) return;
    var d = down;
    down = null;
    if (indexOpen() || zoomed()) return;
    if (e.target.closest && e.target.closest("a, button, input, [data-goto], .deck-ui, .no-tap")) return;
    // data-stay のスライド（作業指示など）は、画面に触れても切り替えない（キー・ボタンでは移動できる）
    //   data-stay="digest" … ダイジェスト版のときだけ止める（完全版では、ふつうにタップで進む）
    if (slides[cur] && slides[cur].hasAttribute("data-stay")) {
      var stay = slides[cur].getAttribute("data-stay");
      if (!stay || stay === MODE) return;
    }
    var dx = e.clientX - d.x, dy = e.clientY - d.y;
    var adx = Math.abs(dx), ady = Math.abs(dy);
    if (adx > 50 && adx > ady * 1.2) {
      if (dx < 0) next(); else prev();
      wake();
      return;
    }
    if (adx < 12 && ady < 12 && Date.now() - d.t < 600) {
      var sel = window.getSelection && String(window.getSelection());
      if (sel) return;
      if (e.clientX < window.innerWidth * 0.3) prev(); else next();
      wake();
    }
  }

  function onClick(e) {
    var t = e.target.closest ? e.target : null;
    if (!t) return;
    var act = t.closest("[data-act]");
    if (act) {
      var a = act.getAttribute("data-act");
      if (a === "next") next();
      else if (a === "prev") prev();
      else if (a === "index") openIndex();
      else if (a === "full") toggleFullscreen();
      else if (a === "close-index") closeIndex();
      wake();
      return;
    }
    var item = t.closest(".deck-index__item");
    if (item) {
      closeIndex();
      go(Number(item.getAttribute("data-index")), 0);
      return;
    }
    var jump = t.closest("[data-goto]");
    if (jump) {
      var target = document.getElementById(jump.getAttribute("data-goto"));
      var i = slides.indexOf(target);
      if (i >= 0) go(i, 0);
    }
  }

  function fromHash() {
    var m = String(location.hash).match(/^#(\d+)$/);
    if (!m) return null;
    return Math.max(1, Math.min(total, Number(m[1]))) - 1;
  }

  /* -----------------------------------------------------------
   * ダイジェスト版の表示（教員用）
   * ----------------------------------------------------------- */
  function setupMode() {
    if (MODE !== "digest") return;
    root.classList.add("is-digest");
    document.title = "【学年集会ダイジェスト版】" + document.title;
    deck.setAttribute("aria-label", "学年集会スライド（ダイジェスト版）");
    var home = $(".deck-ui__btn--home");
    if (home) {
      home.setAttribute("href", "teacher.html");
      home.title = "教員メニューへ";
      home.setAttribute("aria-label", "教員メニューへ");
    }
    var head = $(".deck-index__title");
    if (head) head.innerHTML = "SLIDE LIST<small>ダイジェスト版（全" + total + "枚）</small>";
  }

  // 教員メニューの「全画面で発表」から開いたとき：最初のクリックで全画面にする
  //（ブラウザの決まりで、全画面はクリックなどの操作のあとでないと始められないため）
  function setupStartCover() {
    if (!/[?&]start=full\b/.test(location.search)) return;
    var cover = document.createElement("button");
    cover.type = "button";
    cover.className = "deck-start";
    cover.innerHTML = '<span class="deck-start__btn">' + (fsSupported ? "全画面でスタート" : "スタート") + "</span>" +
      '<span class="deck-start__note">クリック（タップ）すると始まります</span>';
    document.body.appendChild(cover);
    cover.addEventListener("click", function () {
      if (fsSupported && !fsElement()) toggleFullscreen();
      cover.parentNode.removeChild(cover);
      wake();
    });
    cover.focus();
  }

  /* ----------------------------------------------------------- */
  function init() {
    slides.forEach(function (s, i) {
      s.setAttribute("role", "group");
      s.setAttribute("aria-roledescription", "スライド");
      s.setAttribute("aria-label", (i + 1) + " / " + total + "：" + titleOf(s));
      s.setAttribute("aria-hidden", "true");
      s.inert = true;
      if (s.hasAttribute("data-hold")) s.style.setProperty("--hold", (Number(s.getAttribute("data-hold")) / 1000) + "s");
    });
    setupShots();
    setupLinks();
    cloneLogos();
    setupMode();
    buildIndex();
    fit();

    if (!fsSupported) {
      var fb = $('[data-act="full"]');
      if (fb) fb.hidden = true;
    }

    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", function () { setTimeout(fit, 200); });
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    deck.addEventListener("pointerdown", onPointerDown);
    deck.addEventListener("pointerup", onPointerUp);
    deck.addEventListener("pointercancel", function () { down = null; });
    document.addEventListener("mousemove", wake, { passive: true });
    window.addEventListener("hashchange", function () {
      var i = fromHash();
      if (i !== null && i !== cur) go(i, 0);
    });

    var start = fromHash();
    go(start === null ? 0 : start, 0);
    wake();
    setupStartCover();
    document.documentElement.classList.add("is-deck-ready");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
