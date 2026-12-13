/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  battle.js
 * BATTLE（クラス対抗ランキング）の計算と、生徒用ページの表示
 * -------------------------------------------------------------
 * 1. 公開用データ（js/battle-data.js の window.BATTLE_DATA）の読み込み・チェック
 *    ・アドレスに ?battle-preview=1 が付いているときだけ、教員メニューで編集中の下書き（この端末のブラウザ）を表示
 *      （日程のプレビュー ?preview=1 とは別。下書きはこの端末の中だけで、生徒には見えません）
 * 2. 計算（1人平均・参加率・総問題数・分野別・順位・前回との比較）
 *    ・1人平均＝練習問題の合計 ÷ 在籍人数／参加率＝1問以上解いた人数 ÷ 在籍人数 × 100
 *    ・同じ数値（表示している桁：小数第1位まで）は同じ順位。次の順位は人数分とばす（1位・1位・3位）。並びはクラスの順
 *    ・前回との比較は「年度・問題数の定義・集計対象期間のはじまり」が同じで、前回の集計日が前のときだけ
 * 3. 生徒用 TRAINING BATTLE ページ（pages/training-battle.html の [data-bt-root]）の表示
 *    （トップの BATTLE は TRAINING BATTLE に直接つながります。[data-bt-hub-updated] は以前の入口ページ用で、今は使っていません）
 * 4. 教員用 管理ツール（pages/teacher-tool.html の battle-admin.js・掲示用PDF）と共通の道具（書き出し・読み込み）
 * ※ 個人のデータは扱いません。クラスごとの人数・問題数だけです。
 * ※ main.js より前に読み込みます（ここで作った部分に、main.js がアイコン・縁取り文字・動きを付けます）。
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var B = C.battle || {};
  var FORMAT = "tdx-startup-battle";
  var BACKUP_FORMAT = "tdx-startup-battle-backup";
  var DRAFT_KEY = "tdx-startup-battle-draft";
  var METRIC = "practice6"; // 指標の種類（練習問題6分野の取組問題数）
  var DEFAULT_FIELDS = ["情報社会の問題解決", "コミュニケーションと情報デザイン", "コンピュータ", "プログラミング", "情報通信ネットワーク", "データの活用"];
  var FIELDS = (Array.isArray(B.fields) && B.fields.length === 6 ? B.fields : DEFAULT_FIELDS).map(function (s) { return String(s); });
  var METRIC_LABEL = String(B.metricLabel || "練習問題（6分野）の取組問題数の合計（CSV取得日までの累計）");
  var WEEK = "日月火水木金土";

  /* -----------------------------------------------------------
   * 小さな道具
   * ----------------------------------------------------------- */
  function str(v) { return v == null ? "" : String(v).trim(); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
  }
  function isISO(s) { return !!parseISO(s); }
  // 今日（日本時間の日付）
  function today() {
    var d = new Date(Date.now() + 9 * 3600000);
    return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
  }
  // 0 以上の整数だけを数として受け取る（それ以外は NaN）
  function toInt(v) {
    if (typeof v === "number") return isFinite(v) && Math.floor(v) === v && v >= 0 ? v : NaN;
    var s = str(v).replace(/,/g, "");
    return /^\d+$/.test(s) ? Number(s) : NaN;
  }
  function r1(x) { return Math.round(x * 10) / 10; }           // 小数第1位まで（四捨五入）
  function f1(x) { return r1(x).toFixed(1); }
  function int(n) { return Number(n).toLocaleString("ja-JP"); }
  function ymdw(iso) { var d = parseISO(iso); return d ? d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日（" + WEEK.charAt(d.getDay()) + "）" : ""; }
  function mdw(iso) { var d = parseISO(iso); return d ? (d.getMonth() + 1) + "/" + d.getDate() + "（" + WEEK.charAt(d.getDay()) + "）" : ""; }
  function md(iso) { var d = parseISO(iso); return d ? (d.getMonth() + 1) + "/" + d.getDate() : ""; }
  function slash(iso) { return isISO(iso) ? iso.replace(/-/g, "/") : ""; }
  function periodText(r) { return (r.period.start ? md(r.period.start) : "") + "〜" + md(r.period.end || r.date); }

  /* -----------------------------------------------------------
   * 1. データの形をそろえる（まちがった値は使わない）
   * ----------------------------------------------------------- */
  function normClass(c) {
    if (!c || typeof c !== "object") return null;
    var name = str(c.name).slice(0, 20);
    var enrolled = toInt(c.enrolled), participants = toInt(c.participants), total = toInt(c.total);
    if (!name || !(enrolled > 0) || isNaN(participants) || isNaN(total) || participants > enrolled) return null;
    var fields = null;
    if (Array.isArray(c.fields) && c.fields.length === 6) {
      var f = c.fields.map(toInt);
      if (f.every(function (n) { return !isNaN(n); })) fields = f;
    }
    return { name: name, enrolled: enrolled, participants: participants, total: total, fields: fields };
  }
  function normRound(r) {
    if (!r || typeof r !== "object" || !isISO(r.date)) return null;
    var seen = {};
    var classes = (Array.isArray(r.classes) ? r.classes : []).map(normClass).filter(function (c) {
      if (!c || seen[c.name]) return false;
      seen[c.name] = true;
      return true;
    });
    if (!classes.length) return null;
    var p = r.period || {};
    return {
      year: toInt(r.year) || 0,
      date: r.date,
      period: { start: isISO(p.start) ? p.start : "", end: isISO(p.end) ? p.end : r.date },
      metric: str(r.metric) || METRIC,
      metricLabel: str(r.metricLabel) || METRIC_LABEL,
      fields: Array.isArray(r.fields) && r.fields.length === 6 ? r.fields.map(str) : FIELDS.slice(),
      classes: classes
    };
  }
  // 前回と比べてよいか（年度・問題数の定義・集計対象期間のはじまりが同じで、前回の集計日が前）
  function comparable(prev, cur) {
    return !!(prev && cur &&
      prev.metric === cur.metric && prev.metricLabel === cur.metricLabel &&
      prev.period.start === cur.period.start &&
      (!prev.year || !cur.year || prev.year === cur.year) &&
      prev.date < cur.date);
  }
  // 比べられない理由（教員メニューで表示）
  function compareNote(prev, cur) {
    if (!cur) return "";
    if (!prev) return "前回の集計がないため、今回は比較しません（初回）。";
    if (prev.date >= cur.date) return "前回の集計日（" + slash(prev.date) + "）が今回より前ではないため、比較しません。";
    if (prev.year && cur.year && prev.year !== cur.year) return "前回と年度がちがうため、比較しません。";
    if (prev.metric !== cur.metric || prev.metricLabel !== cur.metricLabel) return "前回（" + slash(prev.date) + "）と「問題数の定義」がちがうため、比較しません。";
    if (prev.period.start !== cur.period.start) return "前回（" + slash(prev.date) + "）と「集計対象期間のはじまり」がちがうため、比較しません。";
    return "前回（" + slash(prev.date) + " 集計）と比べて、変化を表示します。";
  }
  function normPublic(obj) {
    obj = obj && typeof obj === "object" ? obj : {};
    var cur = normRound(obj.current), prev = normRound(obj.previous);
    return {
      format: FORMAT,
      version: 1,
      updated: isISO(obj.updated) ? obj.updated : "",
      year: toInt(obj.year) || toInt(C.schoolYear) || 0,
      grade: toInt(obj.grade) || 2,
      current: cur,
      previous: comparable(prev, cur) ? prev : null
    };
  }

  /* -----------------------------------------------------------
   * 2. 計算
   * ----------------------------------------------------------- */
  // 順位：自分より大きい数値の数＋1（同じ数値は同じ順位）
  function ranks(list, get) {
    return list.map(function (a) {
      var v = get(a);
      return 1 + list.filter(function (b) { return get(b) > v; }).length;
    });
  }
  function sorted(list, get) {
    return list.slice().sort(function (a, b) { return get(b) - get(a) || a.order - b.order; });
  }
  function sum(list, k) { return list.reduce(function (s, c) { return s + c[k]; }, 0); }

  function stats(round) {
    var list = round.classes.map(function (c, i) {
      return {
        order: i, name: c.name, enrolled: c.enrolled, participants: c.participants, total: c.total,
        rate: r1(100 * c.participants / c.enrolled),
        avg: r1(c.total / c.enrolled),
        fields: c.fields,
        fieldAvgs: c.fields ? c.fields.map(function (n) { return r1(n / c.enrolled); }) : null,
        rank: {}, fieldRanks: []
      };
    });
    var e = sum(list, "enrolled"), p = sum(list, "participants"), t = sum(list, "total");
    ["avg", "rate", "total"].forEach(function (k) {
      var rk = ranks(list, function (c) { return c[k]; });
      list.forEach(function (c, i) { c.rank[k] = rk[i]; });
    });
    var hasFields = list.every(function (c) { return !!c.fieldAvgs; });
    if (hasFields) {
      for (var k = 0; k < 6; k++) {
        var rk = ranks(list, (function (kk) { return function (c) { return c.fieldAvgs[kk]; }; })(k));
        list.forEach(function (c, i) { c.fieldRanks[k] = rk[i]; });
      }
    }
    return {
      round: round,
      classes: list,
      hasFields: hasFields,
      grade: { enrolled: e, participants: p, total: t, rate: r1(100 * p / e), avg: r1(t / e), count: list.length }
    };
  }

  // 前回との変化（同じ名前のクラスどうしで比べる）
  function changes(S, P) {
    if (!S || !P) return null;
    var prevBy = {};
    P.classes.forEach(function (c) { prevBy[c.name] = c; });
    var names = function (X) { return X.classes.map(function (c) { return c.name; }).sort().join("|"); };
    var out = { date: P.round.date, sameClasses: names(S) === names(P), classes: {} };
    out.grade = {
      participants: S.grade.participants - P.grade.participants,
      rate: r1(S.grade.rate - P.grade.rate),
      total: S.grade.total - P.grade.total,
      avg: r1(S.grade.avg - P.grade.avg)
    };
    S.classes.forEach(function (c) {
      var q = prevBy[c.name];
      if (!q) { out.classes[c.name] = { isNew: true }; return; }
      out.classes[c.name] = {
        participants: c.participants - q.participants,
        rate: r1(c.rate - q.rate),
        total: c.total - q.total,
        avg: r1(c.avg - q.avg),
        rank: { avg: q.rank.avg - c.rank.avg, rate: q.rank.rate - c.rank.rate, total: q.rank.total - c.rank.total }
      };
    });
    return out;
  }

  /* -----------------------------------------------------------
   * 4. 教員メニューと共通：下書きから公開用データを作る・書き出す・読み込む
   * ----------------------------------------------------------- */
  // 下書き（設定＋作業中の集計）から、今回の集計（クラスごとの人数・問題数）を作る
  function roundFromState(state) {
    var s = state && state.settings, w = state && state.work;
    if (!s || !w || !isISO(w.date)) return null;
    var classes = (s.classes || []).filter(function (c) { return c && c.target; }).map(function (c) {
      var d = (w.classes || {})[c.id];
      if (!d) return null;
      return { name: c.name, enrolled: c.enrolled, participants: d.participants, total: d.total, fields: d.fields || null };
    }).filter(Boolean);
    return normRound({
      year: s.year, date: w.date, period: { start: s.periodStart, end: w.date },
      metric: METRIC, metricLabel: s.metricLabel, fields: FIELDS, classes: classes
    });
  }
  // 履歴の中から、今回より前の一番新しい集計
  function previousFor(history, cur) {
    if (!cur) return null;
    var best = null;
    (history || []).forEach(function (h) {
      var r = normRound(h);
      if (r && r.date < cur.date && (!best || r.date > best.date)) best = r;
    });
    return best;
  }
  function buildPublic(state) {
    var cur = roundFromState(state);
    var prev = previousFor(state && state.history, cur);
    var s = (state && state.settings) || {};
    return normPublic({
      updated: today(), year: s.year, grade: s.grade,
      current: cur, previous: comparable(prev, cur) ? prev : null
    });
  }
  // 書き出す項目を、ここで1つずつ決める（これ以外の項目は公開用ファイルに入りません）
  function roundOut(r) {
    if (!r) return null;
    return {
      year: r.year,
      date: r.date,
      period: { start: r.period.start, end: r.period.end },
      metric: r.metric,
      metricLabel: r.metricLabel,
      fields: r.fields.slice(),
      classes: r.classes.map(function (c) {
        var o = { name: c.name, enrolled: c.enrolled, participants: c.participants, total: c.total };
        if (c.fields) o.fields = c.fields.slice();
        return o;
      })
    };
  }
  function toJSON(pub) {
    var p = normPublic(pub);
    return JSON.stringify({
      format: FORMAT, version: 1, updated: p.updated, year: p.year, grade: p.grade,
      current: roundOut(p.current), previous: roundOut(p.previous)
    }, null, 2);
  }
  function toJS(pub) {
    return [
      "/* =============================================================",
      " * T-DX Lab｜情報Ⅰ START UP  BATTLE（クラス対抗ランキング）の公開用データ",
      " * -------------------------------------------------------------",
      " * 生徒用の TRAINING BATTLE（pages/training-battle.html）は、このファイルのデータを表示します。",
      " * 入っているのは「クラスごとの人数・問題数」と「学年全体の集計」だけです。",
      " * 生徒の名前・番号・ID・個人の成績は入れません。",
      " *",
      " * ■ 更新のしかた（JavaScript を直接書きかえる必要はありません）",
      " *   1. TEACHER MENU →「教員用 管理ツール」の「BATTLE MANAGEMENT」で CSV を読み込み、集計を確認",
      " *   2. 「公開用ファイルを書き出す」で battle-data.js を保存",
      " *   3. GitHub の js フォルダに、保存したファイルをアップロードして上書きする（Commit changes）",
      " *   4. 1〜数分後に、生徒の BATTLE に反映されます",
      " *",
      " * ※ current が null のあいだは、生徒の画面に「BATTLE START!!」（初回発表前）の表示が出ます。",
      " * ============================================================= */",
      "window.BATTLE_DATA =",
      toJSON(pub) + ";",
      ""
    ].join("\n");
  }
  // 読み込み：battle-data.js（公開用）でも、バックアップの JSON でもOK（JSON として読むだけで、プログラムとしては実行しません）
  function fromText(text) {
    text = String(text || "");
    var a = text.indexOf("{"), b = text.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("BATTLE のデータが見つかりません。");
    var obj = JSON.parse(text.slice(a, b + 1));
    if (obj && obj.format === FORMAT) return { type: "public", data: normPublic(obj) };
    if (obj && obj.format === BACKUP_FORMAT) return { type: "backup", data: obj };
    throw new Error("このサイトの BATTLE のデータではありません。");
  }
  function readDraft() {
    try {
      var raw = window.localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      return obj && obj.settings && obj.work ? obj : null;
    } catch (e) { return null; }
  }

  /* -----------------------------------------------------------
   * 3. 生徒用ページの表示
   * ----------------------------------------------------------- */
  var CROWN = '<svg viewBox="0 0 100 70" aria-hidden="true"><path d="M8 62L4 14L30 36L50 6L70 36L96 14L92 62Z" fill="#FFE53B" stroke="#14298D" stroke-width="7" stroke-linejoin="round"/><circle cx="50" cy="40" r="7" fill="#EE3445" stroke="#14298D" stroke-width="4"/><circle cx="24" cy="47" r="5" fill="#5ED6F5" stroke="#14298D" stroke-width="3.5"/><circle cx="76" cy="47" r="5" fill="#5ED6F5" stroke="#14298D" stroke-width="3.5"/></svg>';
  var FIELD_COLORS = ["c-yellow", "c-red", "c-cyan", "c-blue", "c-green", "c-orange"];

  // 前回との変化のシール（下がったときも、ことばは使わず数字だけ）
  function chip(n, unit, opts) {
    opts = opts || {};
    if (n == null || isNaN(n)) return "";
    var v = opts.decimal ? r1(n) : n;
    var text = v > 0 ? "+" + (opts.decimal ? v.toFixed(1) : int(v)) : v < 0 ? "−" + (opts.decimal ? (-v).toFixed(1) : int(-v)) : "±0";
    var cls = v > 0 ? "is-up" : v < 0 ? "is-down" : "is-keep";
    return '<span class="bt-chg ' + cls + '"><small>前回から</small>' + text + unit + "</span>";
  }
  function rankChip(ch, key) {
    if (!ch) return "";
    if (ch.isNew) return '<span class="bt-chg is-new">NEW</span>';
    var n = ch.rank[key];
    if (n > 0) return '<span class="bt-chg is-up"><span class="visually-hidden">前回から順位が</span>▲' + n + " UP!</span>";
    if (n < 0) return '<span class="bt-chg is-down"><span class="visually-hidden">前回から順位が</span>▼' + (-n) + "</span>";
    return '<span class="bt-chg is-keep"><span class="visually-hidden">前回から順位は</span>→ キープ</span>';
  }
  function pct(v, max) { return max > 0 ? Math.max(3, Math.round(v / max * 1000) / 10) : 0; }

  function teamHTML(S, D, pub) {
    var g = S.grade, dg = D && D.sameClasses ? D.grade : null;
    function stat(color, name, num, unit, sub, ch) {
      return '<li class="bt-stat ' + color + '">' +
        '<span class="bt-stat__name">' + name + "</span>" +
        '<span class="bt-stat__num"><b>' + num + "</b>" + unit + "</span>" +
        '<span class="bt-stat__sub">' + sub + "</span>" + (ch || "") +
        "</li>";
    }
    return '<section class="section bt-sec bt-sec--team" aria-labelledby="bt-team-title"><div class="section__inner">' +
      '<h2 id="bt-team-title" class="pg-h"><span class="pg-h__en">TEAM ' + esc(pub.grade) + '年生</span>学年全体の取り組み状況</h2>' +
      '<div class="bt-board reveal">' +
        '<p class="bt-board__tag" aria-hidden="true">SCORE BOARD</p>' +
        '<ul class="bt-board__list">' +
          stat("c-green", "学習参加人数", int(g.participants), "人", "在籍 " + int(g.enrolled) + "人", dg && chip(dg.participants, "人")) +
          stat("c-cyan", "学習参加率", f1(g.rate), "%", "1問以上取り組んだ人の割合", dg && chip(dg.rate, "pt", { decimal: true })) +
          stat("c-red", "取り組んだ問題数", int(g.total), "問", "学年全体の合計", dg && chip(dg.total, "問")) +
          stat("c-yellow", "1人あたりの平均", f1(g.avg), "問", "問題数 ÷ 在籍人数", dg && chip(dg.avg, "問", { decimal: true })) +
        "</ul>" +
        '<p class="bt-board__date"><span>最終更新日</span><b>' + esc(ymdw(S.round.date)) + "</b>集計</p>" +
        (D ? '<p class="bt-board__vs">前回（' + esc(mdw(D.date)) + " 集計）からの変化も表示しています</p>" : "") +
      "</div>" +
      "</div></section>";
  }

  function mainHTML(S, D) {
    var list = sorted(S.classes, function (c) { return c.avg; });
    var max = list.length ? list[0].avg : 0;
    var rows = list.map(function (c) {
      var r = c.rank.avg, ch = D ? D.classes[c.name] : null;
      return '<li class="bt-mrow' + (r === 1 ? " is-champ" : r <= 3 ? " is-r" + r : "") + ' reveal">' +
        '<span class="bt-mrow__rank">' + (r === 1 ? '<span class="bt-crown">' + CROWN + "</span>" : "") + "<b>" + r + "</b><small>位</small></span>" +
        '<span class="bt-mrow__name">' + esc(c.name) +
          (r === 1 ? '<span class="bt-mrow__champ"><span class="bt-mrow__trophy" data-icon="battle" aria-hidden="true"></span>CHAMPION</span>' : "") + "</span>" +
        '<span class="bt-mrow__meter" aria-hidden="true"><i style="width:' + pct(c.avg, max) + '%"></i></span>' +
        '<span class="bt-mrow__val"><b>' + f1(c.avg) + "</b><small>問</small></span>" +
        '<span class="bt-mrow__info">参加率 ' + f1(c.rate) + "%" + (ch && !ch.isNew ? chip(ch.total, "問") : "") + "</span>" +
        '<span class="bt-mrow__chg">' + rankChip(ch, "avg") + "</span>" +
        "</li>";
    }).join("");
    return '<section class="section bt-sec bt-sec--main" aria-labelledby="bt-main-title"><div class="section__inner">' +
      '<header class="bt-head c-yellow">' +
        '<p class="bt-head__tag">MAIN BATTLE</p>' +
        '<h2 id="bt-main-title" class="bt-head__title">1人平均取組問題数ランキング</h2>' +
        '<p class="bt-head__desc">クラスの練習問題数 ÷ 在籍人数。人数がちがっても、同じ条件で勝負！</p>' +
      "</header>" +
      '<ol class="bt-main">' + rows + "</ol>" +
      "</div></section>";
  }

  function powerList(S, D, key, valueHTML, subText, meterMax) {
    var list = sorted(S.classes, function (c) { return c[key]; });
    var max = meterMax != null ? meterMax : (list.length ? list[0][key] : 0);
    return '<ol class="bt-list">' + list.map(function (c) {
      var r = c.rank[key], ch = D ? D.classes[c.name] : null;
      var extra = "";
      if (ch && !ch.isNew) extra = key === "rate" ? chip(ch.participants, "人") : chip(ch.total, "問");
      return '<li class="bt-lrow' + (r === 1 ? " is-champ" : r <= 3 ? " is-r" + r : "") + '">' +
        '<span class="bt-lrow__rank">' + (r === 1 ? '<span class="bt-crown">' + CROWN + "</span>" : "") + "<b>" + r + "</b><small>位</small></span>" +
        '<span class="bt-lrow__name">' + esc(c.name) + "</span>" +
        '<span class="bt-lrow__val">' + valueHTML(c) + "</span>" +
        '<span class="bt-lrow__sub">' + subText(c) + extra + "</span>" +
        '<span class="bt-lrow__meter" aria-hidden="true"><i style="width:' + pct(c[key], max) + '%"></i></span>' +
        '<span class="bt-lrow__chg">' + rankChip(ch, key) + "</span>" +
        "</li>";
    }).join("") + "</ol>";
  }
  function powerHTML(S, D) {
    return '<section class="section bt-sec bt-sec--power" aria-label="TEAM POWER と TOTAL POWER"><div class="section__inner"><div class="bt-powers">' +
      '<article class="bt-power c-cyan reveal" aria-labelledby="bt-team-power">' +
        '<header class="bt-power__head"><p class="bt-head__tag">TEAM POWER</p><h2 id="bt-team-power" class="bt-power__title">参加率ランキング</h2>' +
        '<p class="bt-power__desc">練習問題を1問以上解いた人数 ÷ 在籍人数 × 100</p></header>' +
        powerList(S, D, "rate",
          function (c) { return "<b>" + f1(c.rate) + "</b><small>%</small>"; },
          function (c) { return int(c.participants) + " / " + int(c.enrolled) + "人"; }, 100) +
      "</article>" +
      '<article class="bt-power c-red reveal" aria-labelledby="bt-total-power">' +
        '<header class="bt-power__head"><p class="bt-head__tag">TOTAL POWER</p><h2 id="bt-total-power" class="bt-power__title">総取組問題数ランキング</h2>' +
        '<p class="bt-power__desc">クラス全員の練習問題数の合計</p></header>' +
        powerList(S, D, "total",
          function (c) { return "<b>" + int(c.total) + "</b><small>問</small>"; },
          function (c) { return "1人平均 " + f1(c.avg) + "問（参考）"; }) +
      "</article>" +
      "</div></div></section>";
  }

  function fieldHTML(S) {
    var names = S.round.fields;
    var cards = names.map(function (name, k) {
      var get = function (c) { return c.fieldAvgs[k]; };
      var list = sorted(S.classes, get);
      var max = list.length ? get(list[0]) : 0;
      var champs = list.filter(function (c) { return c.fieldRanks[k] === 1; }).map(function (c) { return esc(c.name); });
      return '<article class="bt-field ' + FIELD_COLORS[k] + ' reveal">' +
        '<p class="bt-field__no">FIELD 0' + (k + 1) + "</p>" +
        '<h3 class="bt-field__name">' + esc(name) + "</h3>" +
        '<p class="bt-field__champ"><span class="bt-crown">' + CROWN + "</span>" + champs.join("・") + "</p>" +
        '<ol class="bt-flist">' + list.map(function (c) {
          var r = c.fieldRanks[k];
          return '<li class="' + (r === 1 ? "is-champ" : "") + '"><span class="bt-flist__rank">' + r + '<small>位</small></span>' +
            '<span class="bt-flist__name">' + esc(c.name) + "</span>" +
            '<span class="bt-flist__meter" aria-hidden="true"><i style="width:' + pct(get(c), max) + '%"></i></span>' +
            '<span class="bt-flist__val">' + f1(get(c)) + "<small>問</small></span></li>";
        }).join("") + "</ol>" +
        "</article>";
    }).join("");
    return '<section class="section bt-sec bt-sec--field" aria-labelledby="bt-field-title"><div class="section__inner">' +
      '<header class="bt-head c-green">' +
        '<p class="bt-head__tag">FIELD BATTLE</p>' +
        '<h2 id="bt-field-title" class="bt-head__title">6分野別ランキング</h2>' +
        '<p class="bt-head__desc">分野ごとの1人平均取組問題数（分野の問題数 ÷ 在籍人数）</p>' +
      "</header>" +
      '<div class="bt-fields">' + cards + "</div>" +
      "</div></section>";
  }

  function cheerHTML() {
    return '<section class="section bt-cheer"><div class="section__inner">' +
      '<p class="bt-cheer__text reveal">ランキングは、みんなの<b>「1問」</b>の積み重ね。<br>どのクラスも、次の集計で順位を動かせる！</p>' +
      "</div></section>";
  }

  function render(root, pub) {
    var cur = pub && pub.current;
    if (!root || !cur) return false; // データがないときは、HTML の「BATTLE START!!」のまま
    var S = stats(cur);
    var P = pub.previous ? stats(pub.previous) : null;
    var D = changes(S, P);
    root.innerHTML = teamHTML(S, D, pub) + mainHTML(S, D) + powerHTML(S, D) + (S.hasFields ? fieldHTML(S) : "") + cheerHTML();
    return true;
  }

  // 生徒用ページ：最終更新日・問題数の定義などの文字
  function applyInfo(pub) {
    var cur = pub && pub.current;
    function set(sel, text) {
      Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) { el.textContent = text; });
    }
    if (cur) {
      set("[data-bt-updated]", ymdw(cur.date) + " 集計");
      set("[data-bt-define]", cur.metricLabel);
      set("[data-bt-period]", periodText(cur) + "（" + slash(cur.date) + " 集計）");
      Array.prototype.forEach.call(document.querySelectorAll("[data-bt-when]"), function (el) { el.hidden = false; });
    }
  }
  function previewBar(text) {
    var bar = document.createElement("p");
    bar.className = "plan-preview";
    bar.setAttribute("role", "status");
    bar.textContent = text;
    document.body.appendChild(bar);
  }

  var published = normPublic(window.BATTLE_DATA);

  // 毎週の BATTLEランキング公開日（js/schedule-data.js の定期イベント）。「公開予定日」として案内するだけで、
  // 実際に更新されたかどうかは、公開用データの集計日（最終更新）で示します
  function applyWeekly() {
    var P = window.TDX_PLAN;
    var els = document.querySelectorAll("[data-bt-weekly]");
    if (!P || !els.length) return;
    var r = P.getRecurring("battle");
    if (!r) return;
    var next = P.nextOccurrence("battle", P.today());
    var head = P.weeklyText(r) + "（予定）";
    var tail = next ? "次の公開予定日：" + P.fmtDate(next, "mdw") : "";
    Array.prototype.forEach.call(els, function (el) {
      // data-bt-weekly="br" のときは、次の公開予定日を2行目に
      if (el.getAttribute("data-bt-weekly") === "br") el.innerHTML = esc(head) + (tail ? "<br>" + esc(tail) : "");
      else el.textContent = head + (tail ? "　" + tail : "");
      var box = el.closest("[hidden]");
      if (box) box.hidden = false;
    });
  }

  function initPage() {
    applyWeekly();
    var hub = document.querySelectorAll("[data-bt-hub-updated]");
    if (hub.length) {
      Array.prototype.forEach.call(hub, function (el) {
        el.textContent = published.current ? "最終更新：" + ymdw(published.current.date) + " 集計" : "初回の発表をお楽しみに！";
      });
    }
    var root = document.querySelector("[data-bt-root]");
    if (!root) return;
    var data = published;
    if (/[?&]battle-preview=1\b/.test(location.search)) {
      var draft = readDraft();
      if (draft) {
        data = buildPublic(draft);
        previewBar(data.current
          ? "プレビュー：管理ツールで編集中の集計です（まだ公開されていません）"
          : "プレビュー：集計が未登録のため、「BATTLE START!!」の表示です（まだ公開されていません）");
      } else {
        previewBar("プレビュー：編集中の下書きがないため、公開中のデータを表示しています");
      }
    }
    render(root, data);
    applyInfo(data);
  }

  window.TDX_BATTLE = {
    FORMAT: FORMAT,
    BACKUP_FORMAT: BACKUP_FORMAT,
    DRAFT_KEY: DRAFT_KEY,
    METRIC: METRIC,
    METRIC_LABEL: METRIC_LABEL,
    FIELDS: FIELDS,
    published: published,
    isISO: isISO,
    today: today,
    toInt: toInt,
    r1: r1,
    f1: f1,
    int: int,
    ymdw: ymdw,
    md: md,
    slash: slash,
    periodText: periodText,
    normRound: normRound,
    normPublic: normPublic,
    comparable: comparable,
    compareNote: compareNote,
    stats: stats,
    sorted: sorted,
    changes: changes,
    roundFromState: roundFromState,
    previousFor: previousFor,
    buildPublic: buildPublic,
    roundOut: roundOut,
    toJSON: toJSON,
    toJS: toJS,
    fromText: fromText,
    readDraft: readDraft,
    render: render
  };

  initPage();
})();
