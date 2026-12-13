/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  schedule.js（学習カレンダー）
 * -------------------------------------------------------------
 * 予定はすべて js/schedule-data.js（js/plan.js が読み込み）から表示します。
 * このファイルに日付は書きません。
 *   1. NEXT!（これからの予定3つ）
 *   2. カレンダー（月の切り替え・帯・チップ・今日の強調）
 *      ・毎週の定期イベント（BATTLEランキング公開日）は、トロフィーの付いた緑のチップ
 *      ・カウントダウン（NEXT STAGE!!）は、節目の日（残り50日・40日…）と修了式の日だけ小さく表示
 *   3. その月の重要な予定（一覧）… 定期イベントは「毎週水曜日」の1行にまとめる
 *   4. くわしい内容（ダイアログ）
 *   5. 1日に解く問題数（PACE CHECK）… 入力した数は、この端末の localStorage にだけ保存
 * 確認用：?today=2027-01-08 で「今日」を変更、?month=2027-01 で最初に表示する月を指定できます。
 * ※ BATTLE の公開日は「公開予定日」です。ランキングが実際に更新されたかどうかは表示しません。
 * ============================================================= */
(function () {
  "use strict";

  var P = window.TDX_PLAN;
  if (!P) return;
  var C = window.SITE_CONFIG || {};
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  var TODAY = P.today();
  var EVENTS = P.events();          // ふつうの予定
  var ALL = P.allEvents();          // ふつうの予定 ＋ 定期イベント（毎週の BATTLE 公開日など）
  var CD = P.countdown();           // カウントダウン（NEXT STAGE!!）
  var TROPHY = '<svg class="sc-trophy" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="#FFE53B" stroke="#14298D" stroke-width="2" stroke-linejoin="round"/><path d="M7 5H3.5v1.5A3.5 3.5 0 0 0 7 10M17 5h3.5v1.5A3.5 3.5 0 0 1 17 10" fill="none" stroke="#14298D" stroke-width="2"/><path d="M12 13v4M8 21h8l-1-4H9z" fill="#FFE53B" stroke="#14298D" stroke-width="2" stroke-linejoin="round"/></svg>';
  var MONTHS = listMonths(P.data.calendar.start, P.data.calendar.end);
  var MONTH_EN = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
  // 月ごとのテーマ色（12月=赤・1月=青・2月=ピンク・3月=緑）
  var MONTH_COLOR = { 12: "#EE3445", 1: "#2F95F2", 2: "#FF86A8", 3: "#4CCF6A", 4: "#FF9A1F" };
  var DOW = [["SUN", "日"], ["MON", "月"], ["TUE", "火"], ["WED", "水"], ["THU", "木"], ["FRI", "金"], ["SAT", "土"]];
  var SNOW = '<svg class="sc-band__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6" fill="none" stroke="#127FA0" stroke-width="3" stroke-linecap="round"/></svg>';
  var current = initialMonth();

  function listMonths(a, b) {
    var out = [], y = +a.slice(0, 4), m = +a.slice(5);
    while (out.length < 24) {
      var ym = y + "-" + pad(m);
      out.push(ym);
      if (ym >= b) break;
      if (++m > 12) { m = 1; y++; }
    }
    return out;
  }
  function initialMonth() {
    var q = /[?&]month=(\d{4}-\d{2})\b/.exec(location.search);
    if (q && MONTHS.indexOf(q[1]) >= 0) return q[1];
    var ym = TODAY.slice(0, 7);
    if (MONTHS.indexOf(ym) >= 0) return ym;
    return ym < MONTHS[0] ? MONTHS[0] : MONTHS[MONTHS.length - 1];
  }
  function daysIn(ym) { return new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(); }

  /* -----------------------------------------------------------
   * 予定の見かた
   * ----------------------------------------------------------- */
  function covers(e, d) { return !!e.start && d >= e.start && d <= P.endOf(e); }
  function isMulti(e) { return !!(e.start && e.end); }
  function typeLabel(e) { return (P.TYPES[e.type] || P.TYPES.other).label; }
  function nameOf(e) { return e.short || e.title; }
  // その日が予定のどこにあたるか
  function roleOn(e, d) {
    if (!e.start) return "";
    if (e.type === "mock") return d === e.start ? "start" : d === P.endOf(e) ? "due" : "during";
    if (!e.end) return "day";
    return d === e.start ? "first" : d === e.end ? "last" : "during";
  }
  function roleText(e, r) {
    if (e.type === "mock") return { start: "配信日", due: "受験期限", during: "受験期間" }[r] || "";
    if (e.type === "drill") return "目標期限";
    if (e.recurring) return "公開予定日";
    return { first: "はじまり", last: "最終日", during: "期間中" }[r] || "";
  }
  // 「あと○日」など
  function countdown(e) {
    if (!e.start) return e.tbd ? { t: "日程未定", c: "tbd" } : null;
    var s = e.start, en = P.endOf(e);
    // 定期イベント（公開予定日）は、過ぎた日に「終了」「公開済み」などを出さない
    if (e.recurring) {
      if (TODAY < s) return { t: "あと" + (P.daysBetween(TODAY, s) - 1) + "日", c: "soon" };
      return TODAY === s ? { t: "今日が公開予定日", c: "today" } : null;
    }
    if (TODAY < s) {
      var n = P.daysBetween(TODAY, s) - 1;
      return { t: (e.type === "mock" ? "配信まで " : "") + "あと" + n + "日", c: "soon" };
    }
    if (TODAY <= en) {
      if (s === en) return { t: "今日！", c: "today" };
      var r = P.daysBetween(TODAY, en) - 1;
      if (e.type === "mock") return { t: r === 0 ? "今日が受験期限！" : "受験期間中・期限まであと" + r + "日", c: "now" };
      return { t: r === 0 ? "今日まで" : "期間中（あと" + r + "日）", c: "now" };
    }
    return { t: "終了", c: "done" };
  }
  function countHTML(e, cls) {
    var cd = countdown(e);
    return cd ? '<span class="sc-count sc-count--' + cd.c + (cls ? " " + cls : "") + '">' + esc(cd.t) + "</span>" : "";
  }

  /* -----------------------------------------------------------
   * 1. NEXT!（これからの予定）
   * ----------------------------------------------------------- */
  function renderNext() {
    var todayEl = $("[data-sc-today]");
    if (todayEl) todayEl.textContent = P.fmtDate(TODAY, "jmdw");
    var box = $("[data-sc-next]");
    if (!box) return;
    var list = [];
    EVENTS.forEach(function (e) {
      if (!e.start) return;
      if (e.type === "mock") {
        list.push({ d: e.start, e: e, name: nameOf(e) + " 配信" });
        list.push({ d: P.endOf(e), e: e, name: nameOf(e) + " 受験期限" });
      } else if (e.type === "drill") {
        list.push({ d: e.start, e: e, name: nameOf(e) + " 目標期限" });
      } else if (e.type === "break") {
        list.push({ d: e.start, e: e, name: nameOf(e) + " スタート" });
      } else {
        list.push({ d: e.start, e: e, name: e.type === "study" ? nameOf(e) : e.title });
      }
    });
    list = list.filter(function (x) { return x.d >= TODAY; })
      .sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; })
      .slice(0, 3);
    if (!list.length) {
      box.innerHTML = '<li class="sc-next__empty">この先の予定は、カレンダーの一覧で確認しよう！</li>';
      return;
    }
    box.innerHTML = list.map(function (x) {
      var n = P.daysBetween(TODAY, x.d) - 1;
      var cd = n === 0 ? '<span class="sc-count sc-count--today">今日！</span>' : '<span class="sc-count">あと' + n + "日</span>";
      return '<li><button type="button" class="sc-next__item t-' + x.e.type + '" data-event="' + esc(x.e.id) + '">' +
        '<span class="sc-next__date">' + esc(P.fmtDate(x.d, "mdw")) + (x.e.time && x.d === x.e.start ? " " + esc(x.e.time) : "") + "</span>" +
        '<span class="sc-next__name">' + esc(x.name) + "</span>" +
        '<span class="sc-next__count">' + cd + "</span>" +
      "</button></li>";
    }).join("");
  }

  /* -----------------------------------------------------------
   * 2. カレンダー
   * ----------------------------------------------------------- */
  // カウントダウンの節目（残り○日／NEXT STAGE!!）の小さな印
  function cdText(ms) { return ms.left === 0 ? CD.title : "残り" + ms.left + "日"; }
  function cdChipHTML(ms) {
    return '<span class="sc-chip sc-chip--cd' + (ms.left === 0 ? " is-goal" : "") + '">' +
      '<span class="sc-chip__name">' + (ms.left === 0 ? esc(CD.title) : '<b class="sc-chip__role">NEXT</b>' + esc(cdText(ms))) + "</span>" +
      '<span class="sc-chip__mini">' + (ms.left === 0 ? "NEXT!!" : "残" + ms.left) + "</span></span>";
  }
  function chipHTML(e, d) {
    var cls = "sc-chip t-" + e.type, role = "", mini, name = nameOf(e);
    if (e.recurring) {
      return '<span class="' + cls + ' is-recurring">' + TROPHY +
        '<span class="sc-chip__name">' + esc(name) + "</span>" +
        '<span class="sc-chip__mini">' + esc((P.TYPES[e.type] || P.TYPES.other).mini) + "</span></span>";
    }
    if (e.type === "mock") {
      if (d === e.start) { cls += " is-start"; role = "配信"; } else { cls += " is-due"; role = "期限"; }
      mini = role;
    } else if (e.type === "drill") {
      role = "期限"; mini = "ドリル";
    } else {
      mini = name.length <= 4 ? name : (P.TYPES[e.type] || P.TYPES.other).mini;
    }
    if (e.time && e.type !== "mock") name += " " + e.time;
    return '<span class="' + cls + '">' +
      (role ? '<b class="sc-chip__role">' + role + "</b>" : "") +
      '<span class="sc-chip__name">' + esc(name) + "</span>" +
      '<span class="sc-chip__mini">' + esc(mini) + "</span></span>";
  }
  function bandHTML(s) {
    var e = s.e;
    var name = nameOf(e);
    var mini = name.length <= 3 ? name : (P.TYPES[e.type] || P.TYPES.other).mini; // スマホ用の短い名前
    var label = (e.type === "break" ? SNOW : "") + '<span class="sc-band__label">' + esc(name) +
      (e.type === "mock" ? '<span class="sc-band__suffix"> 受験期間</span>' : "") + "</span>" +
      '<span class="sc-band__mini">' + esc(mini) + "</span>";
    return '<span class="sc-band t-' + e.type + (s.cs ? " is-cont-start" : "") + (s.ce ? " is-cont-end" : "") +
      '" style="grid-column:' + (s.c0 + 1) + " / " + (s.c1 + 2) + ";grid-row:" + (s.lane + 2) + '" aria-hidden="true">' + label + "</span>";
  }
  function dayLabel(d, evs) {
    var t = P.fmtDate(d, "jmdw") + (d === TODAY ? "（今日）" : "");
    var names = evs.map(function (e) { var r = roleText(e, roleOn(e, d)); return nameOf(e) + (r ? " " + r : ""); });
    var ms = P.milestoneOn(d);
    if (ms) names.push(ms.left === 0 ? CD.title : CD.title + " 残り" + ms.left + "日");
    return names.length ? t + "：" + names.join("、") : t;
  }

  function renderGrid(ym) {
    var grid = $("[data-sc-grid]");
    if (!grid) return;
    var y = +ym.slice(0, 4), m = +ym.slice(5) - 1;
    var nDays = daysIn(ym);
    var off = new Date(y, m, 1).getDay();
    var nWeeks = Math.ceil((off + nDays) / 7);
    var multi = EVENTS.filter(isMulti);

    var html = '<div class="sc-dow" aria-hidden="true">' + DOW.map(function (w, i) {
      return '<span class="' + (i === 0 ? "is-sun" : i === 6 ? "is-sat" : "") + '">' + w[0] + "<b>" + w[1] + "</b></span>";
    }).join("") + "</div>";

    for (var w = 0; w < nWeeks; w++) {
      var days = [];
      for (var c = 0; c < 7; c++) {
        var dn = w * 7 + c - off + 1;
        days.push(dn >= 1 && dn <= nDays ? y + "-" + pad(m + 1) + "-" + pad(dn) : null);
      }
      // 帯：この週にかかる「期間のある予定」と、重ならない段の割り当て
      var segs = [];
      multi.forEach(function (e) {
        var c0 = -1, c1 = -1;
        for (var k = 0; k < 7; k++) if (days[k] && covers(e, days[k])) { if (c0 < 0) c0 = k; c1 = k; }
        if (c0 >= 0) segs.push({ e: e, c0: c0, c1: c1, cs: days[c0] > e.start, ce: days[c1] < e.end });
      });
      segs.sort(function (a, b) { return a.c0 - b.c0 || (b.c1 - b.c0) - (a.c1 - a.c0); });
      var laneEnd = [];
      segs.forEach(function (s) {
        var l = 0;
        while (laneEnd[l] != null && laneEnd[l] >= s.c0) l++;
        laneEnd[l] = s.c1;
        s.lane = l;
      });
      var nl = laneEnd.length;
      var rows = "var(--num-h)" + new Array(nl + 1).join(" var(--lane-h)") + " minmax(var(--chips-h), auto)";

      html += '<div class="sc-week" style="grid-template-rows:' + rows + '">';
      days.forEach(function (d, k) {
        var col = "grid-column:" + (k + 1);
        if (!d) { html += '<div class="sc-day sc-day--blank" style="' + col + '" aria-hidden="true"></div>'; return; }
        var evs = ALL.filter(function (e) { return covers(e, d); });
        var ms = P.milestoneOn(d);
        var cls = "sc-day" + (k === 0 ? " is-sun" : k === 6 ? " is-sat" : "") +
          (d === TODAY ? " is-today" : d < TODAY ? " is-past" : "") + (evs.length ? " has-events" : "") + (ms ? " has-cd" : "");
        var inner = '<span class="sc-day__num">' + +d.slice(8) + "</span>" + (d === TODAY ? '<span class="sc-day__today">TODAY</span>' : "");
        if (evs.length || ms) {
          html += '<button type="button" class="' + cls + '" style="' + col + '" data-day="' + d + '" aria-label="' + esc(dayLabel(d, evs)) + '"' +
            (d === TODAY ? ' aria-current="date"' : "") + ">" + inner + "</button>";
        } else {
          html += '<div class="' + cls + '" style="' + col + '"' + (d === TODAY ? ' aria-current="date" aria-label="' + esc(dayLabel(d, evs)) + '"' : "") + ">" + inner + "</div>";
        }
      });
      segs.forEach(function (s) { html += bandHTML(s); });
      days.forEach(function (d, k) {
        if (!d) return;
        var chips = ALL.filter(function (e) {
          if (!covers(e, d)) return false;
          if (!e.end) return true;
          return e.type === "mock" && (d === e.start || d === e.end);
        });
        var ms = P.milestoneOn(d);
        if (chips.length || ms) {
          html += '<span class="sc-chips" style="grid-column:' + (k + 1) + ";grid-row:" + (nl + 2) + '" aria-hidden="true">' +
            chips.map(function (e) { return chipHTML(e, d); }).join("") + (ms ? cdChipHTML(ms) : "") + "</span>";
        }
      });
      html += "</div>";
    }
    grid.innerHTML = html;
  }

  function renderNotes(ym) {
    var box = $("[data-sc-notes]");
    if (!box) return;
    box.innerHTML = EVENTS.filter(function (e) { return !e.start && e.month === ym; }).map(function (e) {
      return '<button type="button" class="sc-note t-' + e.type + '" data-event="' + esc(e.id) + '">' +
        "<b>" + esc(e.label || P.monthLabel(e.month)) + "</b>" + esc(e.title) + (e.tbd ? "（日程未定）" : "") + "</button>";
    }).join("");
  }

  function renderLegend() {
    var box = $("[data-sc-legend]");
    if (!box) return;
    var items = [
      ["t-break is-band", "冬休み"],
      ["t-study", "学習スタート・弱点克服"],
      ["t-mock", "Life is Tech 模試 配信日"],
      ["t-mock is-due", "Life is Tech 模試 受験期限"],
      ["t-drill", "AIドリル 課題期限"],
      ["t-test", "情報Ⅰ 実力考査"],
      ["t-marks", "情報Ⅰ 共通テスト模試"],
      ["t-school", "学校行事"]
    ];
    var html = items.map(function (x) { return '<li class="' + x[0] + '"><i aria-hidden="true"></i>' + x[1] + "</li>"; }).join("");
    P.recurring().forEach(function (r) {
      html += '<li class="t-' + esc(r.type) + ' is-recurring">' + TROPHY + esc(r.title) + "（" + esc(P.weeklyText(r)) + "）</li>";
    });
    if (CD.target) html += '<li class="is-cd"><i aria-hidden="true"></i>' + esc(CD.title) + " " + esc(CD.event ? CD.event.short || CD.event.title : "") + "までの節目</li>";
    box.innerHTML = html;
  }

  function renderMonth(ym, focusTab) {
    current = ym;
    var cal = $("[data-sc-cal]");
    var mm = +ym.slice(5);
    if (cal) cal.style.setProperty("--mc", MONTH_COLOR[mm] || "#EE3445");
    var title = $("[data-sc-month]");
    if (title) title.innerHTML = '<span class="jp">' + mm + "月</span><small>" + MONTH_EN[mm - 1] + " " + ym.slice(0, 4) + "</small>";
    var idx = MONTHS.indexOf(ym);
    var prev = $("[data-sc-prev]"), next = $("[data-sc-nextmonth]");
    if (prev) prev.disabled = idx <= 0;
    if (next) next.disabled = idx >= MONTHS.length - 1;
    $$("[data-sc-tabs] .sc-tab").forEach(function (b) {
      var on = b.getAttribute("data-month") === ym;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      if (on && focusTab) b.focus();
    });
    renderNotes(ym);
    renderGrid(ym);
    renderList(ym);
  }

  function renderTabs() {
    var box = $("[data-sc-tabs]");
    if (!box) return;
    box.innerHTML = MONTHS.map(function (ym) {
      return '<button type="button" class="sc-tab" data-month="' + ym + '" aria-pressed="false">' + +ym.slice(5) + "月</button>";
    }).join("");
  }

  function go(step) {
    var i = MONTHS.indexOf(current) + step;
    if (i >= 0 && i < MONTHS.length) renderMonth(MONTHS[i]);
  }

  /* -----------------------------------------------------------
   * 3. その月の重要な予定
   * ----------------------------------------------------------- */
  // 共通テスト模試の配信に、教員が割り当てた模試の正式な名前（未設定なら空）
  function examNameOfEvent(e) {
    if (!e || e.type !== "mock" || !e.exam || !P.getExam) return "";
    var x = P.getExam(e.exam);
    return x && x.name ? x.name : "";
  }
  function itemHTML(e) {
    var date;
    if (e.start) {
      date = '<span class="sc-item__md">' + P.fmtDate(e.start, "md") + "</span>" +
        '<span class="sc-item__w">（' + P.fmtDate(e.start, "w") + "）</span>" +
        (e.end ? '<span class="sc-item__to">〜' + esc(P.fmtDate(e.end, "mdw")) + "</span>" : "");
    } else {
      date = '<span class="sc-item__label">' + esc(e.label || P.monthLabel(e.month)) + "</span>";
    }
    var when;
    if (e.type === "mock" && e.start) {
      when = '<span class="sc-item__flow">' +
        '<span class="sc-flow sc-flow--start"><b>配信</b>' + esc(P.fmtDate(e.start, "mdw")) + "</span>" +
        '<span class="sc-flow__arrow" aria-hidden="true">▶</span>' +
        '<span class="sc-flow sc-flow--due"><b>期限</b>' + esc(P.fmtDate(P.endOf(e), "mdw")) + "まで</span></span>";
    } else {
      when = '<span class="sc-item__when">' + esc(P.when(e)) + "</span>";
    }
    var cd = countdown(e);
    return '<li><button type="button" class="sc-item t-' + e.type + (cd && cd.c === "done" ? " is-done" : "") + '" data-event="' + esc(e.id) + '">' +
      '<span class="sc-item__date">' + date + "</span>" +
      '<span class="sc-item__body">' +
        '<span class="sc-item__type">' + esc(typeLabel(e)) + "</span>" +
        '<span class="sc-item__title">' + esc(e.title) + "</span>" +
        (examNameOfEvent(e) ? '<span class="sc-item__exam">受ける模試：' + esc(examNameOfEvent(e)) + "</span>" : "") +
        when +
        (e.sub ? '<span class="sc-item__sub">' + esc(e.sub) + "</span>" : "") +
      "</span>" +
      (cd ? '<span class="sc-item__count">' + countHTML(e) + "</span>" : "") +
    "</button></li>";
  }
  // 定期イベントの1行（例：毎週水曜日 BATTLEランキング公開日　この月：12/16・23・30）
  function recurringItemHTML(r, dates, ym) {
    var days = dates.map(function (e) { return P.fmtDate(e.start, "d") + (e.moved ? "*" : ""); }).join("・");
    return '<li><button type="button" class="sc-item t-' + esc(r.type) + ' is-recurring" data-recurring="' + esc(r.id) + '" data-month="' + ym + '">' +
      '<span class="sc-item__date"><span class="sc-item__label">' + TROPHY + "</span><span class=\"sc-item__w\">" + esc(P.weeklyText(r)) + "</span></span>" +
      '<span class="sc-item__body">' +
        '<span class="sc-item__type">' + esc((P.TYPES[r.type] || P.TYPES.other).label) + "</span>" +
        '<span class="sc-item__title">' + esc(r.title) + "</span>" +
        '<span class="sc-item__when">この月：' + esc(+ym.slice(5) + "月 " + days + "日") + "</span>" +
        (dates.some(function (e) { return e.moved; }) ? '<span class="sc-item__sub">＊ 日付を変更した日</span>' : "") +
      "</span>" +
    "</button></li>";
  }
  function renderList(ym) {
    var box = $("[data-sc-list]");
    if (!box) return;
    var label = $("[data-sc-list-month]");
    if (label) label.textContent = +ym.slice(5) + "月";
    var mStart = ym + "-01", mEnd = ym + "-" + pad(daysIn(ym));
    var items = EVENTS.filter(function (e) {
      return e.start ? e.start <= mEnd && P.endOf(e) >= mStart : e.month === ym;
    });
    var html = items.length ? items.map(itemHTML).join("") : '<li class="sc-list__empty">この月の予定はありません。</li>';
    // 定期イベント（毎週の BATTLE 公開日など）は、月ごとに1行にまとめる
    P.recurring().forEach(function (r) {
      var dates = ALL.filter(function (e) { return e.rid === r.id && e.start >= mStart && e.start <= mEnd; });
      if (dates.length) html += recurringItemHTML(r, dates, ym);
    });
    // 最後の月には、その先の予定（例：4月 3年生としてスタート）も表示
    if (ym === MONTHS[MONTHS.length - 1]) {
      var later = EVENTS.filter(function (e) { return e.start ? e.start > mEnd : e.month > ym; });
      if (later.length) html += '<li class="sc-list__more" aria-hidden="true">NEXT STAGE</li>' + later.map(itemHTML).join("");
    }
    box.innerHTML = html;
  }

  /* -----------------------------------------------------------
   * 4. くわしい内容（ダイアログ）
   * ----------------------------------------------------------- */
  var modal, panel, lastFocus;
  var BATTLE_HREF = "training-battle.html"; // BATTLEランキング公開日 → TRAINING BATTLE（AIドリル 学習量ランキング）
  // 定期イベント（BATTLE 公開日）の1日分
  function recurringCardHTML(e) {
    var rule = P.getRecurring(e.rid);
    var rows = [["日にち", P.fmtDate(e.start, "ymdw")]];
    if (e.moved) rows.push(["変更", P.fmtDate(e.base, "mdw") + " から変更しました"]);
    rows.push(["くり返し", P.weeklyText(rule)]);
    var cd = countdown(e);
    return '<article class="sc-card t-' + esc(e.type) + ' is-recurring">' +
      '<p><span class="sc-card__type">' + TROPHY + esc(typeLabel(e)) + '</span><span class="sc-card__role">公開予定日</span></p>' +
      '<h3 class="sc-card__title">' + esc(e.title) + "</h3>" +
      '<dl class="sc-card__dl">' + rows.map(function (x) { return "<dt>" + esc(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("") + "</dl>" +
      (e.memo ? '<p class="sc-card__memo">' + esc(e.memo) + (e.note ? "<br>" + esc(e.note) : "") + "</p>" : "") +
      '<p class="sc-card__note">※ 公開の予定日です。最新のランキングと更新日は TRAINING BATTLE のページで確認してね。</p>' +
      (cd ? '<p class="sc-card__count">' + countHTML(e) + "</p>" : "") +
      '<p><a class="sc-card__link" href="' + BATTLE_HREF + '">TRAINING BATTLE を見る ▶</a></p>' +
    "</article>";
  }
  // カウントダウンの節目の日（NEXT STAGE!!）
  function cdCardHTML(ms) {
    var ev = CD.event;
    var name = ev ? ev.title : "";
    var big = ms.left === 0 ? name + "で、" + CD.title : "残り" + ms.left + "日！！";
    return '<article class="sc-card sc-card--cd">' +
      '<p><span class="sc-card__type">' + esc(CD.title) + "</span>" + (CD.sub ? '<span class="sc-card__role">' + esc(CD.sub) + "</span>" : "") + "</p>" +
      '<h3 class="sc-card__title sc-card__title--cd">' + esc(big) + "</h3>" +
      '<dl class="sc-card__dl"><dt>基準の日</dt><dd>' + esc(name + "（" + P.fmtDate(CD.target, "ymdw") + "）") + "</dd></dl>" +
      '<p class="sc-card__memo">' + (ms.left === 0
        ? "2年生としての学習期間の区切り。4月からは3年生、受験生としてスタート！"
        : name + "まで、残り" + ms.left + "日。3年生になる準備を、今日から少しずつ進めよう！") + "</p>" +
    "</article>";
  }
  function cardHTML(e, d) {
    if (e.recurring) return recurringCardHTML(e);
    var r = d ? roleOn(e, d) : "";
    var rt = d ? roleText(e, r) : "";
    var rows = [];
    var days = e.start ? P.daysBetween(e.start, P.endOf(e)) : 0;
    if (e.start) {
      if (e.type === "mock") {
        if (examNameOfEvent(e)) rows.push(["受ける模試", examNameOfEvent(e), "is-exam"]);
        rows.push(["配信日", P.fmtDate(e.start, "ymdw"), "is-start"]);
        rows.push(["受験期限", P.fmtDate(P.endOf(e), "ymdw") + " まで", "is-due"]);
        rows.push(["受験できる期間", days + "日間（期限までに受験しよう）"]);
      } else if (e.end) {
        rows.push(["期間", P.fmtEvent(e, "range-jmdw") + "（" + days + "日間）"]);
      } else {
        rows.push(["日にち", P.fmtDate(e.start, "ymdw")]);
      }
      if (e.time) rows.push(["時間", e.time]);
    } else {
      rows.push(["時期", (e.label || P.monthLabel(e.month)) + (e.tbd ? "（くわしい日程は未定）" : "")]);
    }
    var links = "";
    if (e.type === "drill") links += '<a class="sc-card__link" href="#pace" data-sc-close>1日に解く問題数を計算する ▶</a>';
    var drill = ((C.presentation || {}).links || {}).drillLogin;
    if ((e.type === "mock" || e.type === "drill") && drill) {
      // 共通テスト模試も AIドリル側から受験するので、入口の名前は「AIドリル・共通テスト模試」
      links += ' <a class="sc-card__link" href="' + esc(drill) + '" target="_blank" rel="noopener">AIドリル・共通テスト模試にログイン ↗</a>';
    }
    var memo = e.memo || e.sub;
    return '<article class="sc-card t-' + e.type + '">' +
      '<p><span class="sc-card__type">' + esc(typeLabel(e)) + "</span>" +
        (rt ? '<span class="sc-card__role' + (r === "start" ? " is-start" : r === "due" ? " is-due" : "") + '">この日は ' + esc(rt) + "</span>" : "") + "</p>" +
      '<h3 class="sc-card__title">' + esc(e.title) + "</h3>" +
      '<dl class="sc-card__dl">' + rows.map(function (x) {
        return "<dt>" + esc(x[0]) + '</dt><dd class="' + (x[2] || "") + '">' + esc(x[1]) + "</dd>";
      }).join("") + "</dl>" +
      (memo ? '<p class="sc-card__memo">' + esc(memo).replace(/\n/g, "<br>") + "</p>" : "") +
      '<p class="sc-card__count">' + countHTML(e) + "</p>" +
      (links ? "<p>" + links + "</p>" : "") +
    "</article>";
  }
  function openModal(title, body) {
    if (!modal) return;
    $("[data-sc-modal-title]", modal).textContent = title;
    $("[data-sc-modal-body]", modal).innerHTML = body;
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.style.overflow = "hidden";
    panel.focus();
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.documentElement.style.overflow = "";
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (err) { lastFocus.focus(); } }
  }
  function openDay(d) {
    var evs = ALL.filter(function (e) { return covers(e, d); });
    var ms = P.milestoneOn(d);
    if (!evs.length && !ms) return;
    openModal(P.fmtDate(d, "jmdw") + (d === TODAY ? "（今日）" : "") + "の予定",
      evs.map(function (e) { return cardHTML(e, d); }).join("") + (ms ? cdCardHTML(ms) : ""));
  }
  function openEvent(id) {
    var e = P.get(id);
    if (e) openModal(e.title, cardHTML(e));
  }
  // 一覧の「毎週水曜日」の行：その月の公開予定日をまとめて表示
  function openRecurring(rid, ym) {
    var r = P.getRecurring(rid);
    if (!r) return;
    var list = ALL.filter(function (e) { return e.rid === rid && e.start.slice(0, 7) === ym; });
    var body = '<article class="sc-card t-' + esc(r.type) + ' is-recurring">' +
      '<p><span class="sc-card__type">' + TROPHY + esc((P.TYPES[r.type] || P.TYPES.other).label) + '</span><span class="sc-card__role">' + esc(P.weeklyText(r)) + "</span></p>" +
      '<h3 class="sc-card__title">' + esc(r.title) + "</h3>" +
      '<dl class="sc-card__dl"><dt>' + esc(+ym.slice(5) + "月") + "</dt><dd>" +
        list.map(function (e) { return esc(P.fmtDate(e.start, "mdw")) + (e.moved ? "（" + esc(P.fmtDate(e.base, "md")) + "から変更）" : ""); }).join("<br>") + "</dd></dl>" +
      (r.memo ? '<p class="sc-card__memo">' + esc(r.memo) + "</p>" : "") +
      '<p class="sc-card__note">※ 公開の予定日です。最新のランキングと更新日は TRAINING BATTLE のページで確認してね。</p>' +
      '<p><a class="sc-card__link" href="' + BATTLE_HREF + '">TRAINING BATTLE を見る ▶</a></p>' +
    "</article>";
    openModal(r.title, body);
  }
  function setupModal() {
    modal = $("[data-sc-modal]");
    if (!modal) return;
    panel = $(".sc-modal__panel", modal);
    modal.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-sc-close]")) closeModal();
    });
    document.addEventListener("keydown", function (ev) {
      if (modal.hidden) return;
      if (ev.key === "Escape") { ev.preventDefault(); closeModal(); return; }
      if (ev.key === "Tab") {
        // ダイアログの中だけでフォーカスを回す
        var f = $$('button, a[href], [tabindex]:not([tabindex="-1"])', panel);
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && (document.activeElement === first || document.activeElement === panel)) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
  }

  /* -----------------------------------------------------------
   * 5. 1日に解く問題数（PACE CHECK）
   * ----------------------------------------------------------- */
  var PACE_KEY = "tdx-startup-pace";
  function loadPace() {
    try {
      var o = JSON.parse(window.localStorage.getItem(PACE_KEY) || "null");
      return o && typeof o.done === "number" ? o.done : null;
    } catch (err) { return null; }
  }
  function savePace(done) {
    try {
      if (done == null) window.localStorage.removeItem(PACE_KEY);
      else window.localStorage.setItem(PACE_KEY, JSON.stringify({ done: done, savedAt: new Date().toISOString().slice(0, 10) }));
    } catch (err) { /* 保存できない設定のブラウザでは、計算だけ行う */ }
  }
  // 全角数字・カンマ・空白を直す
  function normalizeNum(s) {
    return String(s || "").replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); }).replace(/[\s,，、]/g, "");
  }
  function setupPace() {
    var box = $("[data-pace]");
    if (!box) return;
    var input = $("#pace-done");
    var total = P.total();
    var deadline = P.deadline();
    var put = function (sel, v) { var el = $(sel, box); if (el) el.textContent = v; };
    var saved = loadPace();
    if (saved != null && saved >= 0 && saved <= total) input.value = String(saved);

    function update() {
      var raw = normalizeNum(input.value);
      if (raw !== input.value) input.value = raw;
      var err = "", done = 0;
      if (raw !== "") {
        if (!/^\d+$/.test(raw)) err = "数字（0以上の整数）で入力してください。";
        else {
          done = parseInt(raw, 10);
          if (done > total) err = "練習問題は全部で" + total + "問です。" + total + "以下の数を入力してください。";
        }
      }
      put("[data-pace-error]", err);
      input.setAttribute("aria-invalid", err ? "true" : "false");
      var main = $(".pace__cell--main", box);
      var msg = $("[data-pace-msg]", box);
      msg.className = "pace__msg";
      main.classList.remove("is-clear");
      if (err) {
        put("[data-pace-rest]", "—"); put("[data-pace-days]", "—"); put("[data-pace-per]", "—");
        msg.textContent = "入力した数を確認してください。";
        msg.classList.add("is-warn");
        return;
      }
      savePace(raw === "" ? null : done);

      var rest = total - done;
      var days = P.daysBetween(TODAY, deadline); // 今日と期限の日をふくむ
      var pct = rest === 0 ? 100 : Math.floor(done / total * 100);
      var bar = $("[data-pace-bar]", box);
      if (bar) bar.style.setProperty("--p", pct + "%");
      put("[data-pace-pct]", pct + "%");
      put("[data-pace-rest]", String(rest));
      put("[data-pace-days]", days > 0 ? String(days) : "0");
      var unit = $("[data-pace-per-unit]", box);
      var dl = P.fmtDate(deadline, "jmdw");

      if (rest === 0) {
        put("[data-pace-per]", "CLEAR!");
        if (unit) unit.textContent = "";
        main.classList.add("is-clear");
        msg.classList.add("is-clear");
        msg.innerHTML = "全" + total + "問 達成！ <b>MISSION 01 CLEAR!!</b><br>まちがえた問題や苦手な分野は、レッスンで復習して弱点を克服しよう！";
        return;
      }
      if (unit) unit.textContent = "問";
      if (days <= 0) {
        put("[data-pace-per]", "—");
        msg.classList.add("is-warn");
        msg.innerHTML = "目標期限の " + esc(dl) + " は過ぎました。残りは <b>" + rest + "問</b>。<br>あきらめずに続けて、3月までに全範囲で弱点を見つけて克服しよう！";
        return;
      }
      var per = Math.ceil(rest / days);
      put("[data-pace-per]", String(per));
      if (days === 1) {
        msg.classList.add("is-today");
        msg.innerHTML = "今日が目標期限！ 残りの <b>" + rest + "問</b> にチャレンジしよう！";
      } else {
        msg.innerHTML = "今日から毎日 <b>" + per + "問</b> ずつ解けば、" + esc(dl) + " に" + total + "問 達成！";
      }
    }
    input.addEventListener("input", update);
    input.addEventListener("change", update);
    var reset = $("[data-pace-reset]", box);
    if (reset) reset.addEventListener("click", function () { input.value = ""; update(); input.focus(); });
    update();
  }

  /* -----------------------------------------------------------
   * 動き（タップ・月の切り替え・スワイプ）
   * ----------------------------------------------------------- */
  function setupEvents() {
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      if (!t.closest) return;
      var day = t.closest("[data-day]");
      if (day) { openDay(day.getAttribute("data-day")); return; }
      var rec = t.closest("[data-recurring]");
      if (rec) { openRecurring(rec.getAttribute("data-recurring"), rec.getAttribute("data-month")); return; }
      var item = t.closest("[data-event]");
      if (item) { openEvent(item.getAttribute("data-event")); return; }
      var tab = t.closest(".sc-tab");
      if (tab) { renderMonth(tab.getAttribute("data-month")); return; }
      if (t.closest("[data-sc-prev]")) { go(-1); return; }
      if (t.closest("[data-sc-nextmonth]")) { go(1); }
    });
    // 左右のスワイプで月を切り替え（タッチ操作）
    var grid = $("[data-sc-grid]"), sx = 0, sy = 0, track = false;
    if (grid) {
      grid.addEventListener("touchstart", function (ev) {
        if (ev.touches.length !== 1) { track = false; return; }
        track = true; sx = ev.touches[0].clientX; sy = ev.touches[0].clientY;
      }, { passive: true });
      grid.addEventListener("touchend", function (ev) {
        if (!track) return;
        track = false;
        var t = ev.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
      }, { passive: true });
    }
  }

  function init() {
    renderNext();
    renderTabs();
    renderLegend();
    renderMonth(current);
    setupModal();
    setupEvents();
    setupPace();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
